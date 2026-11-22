import * as THREE from "three";
import { OrbitControls } from "../vendor/three/addons/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "../vendor/three/addons/CSS2DRenderer.js";
import {
  pickConversation, SeenTracker, isInstructionLike, fillSlots, lineKey, opsKey, tierFor,
} from "./convo-engine.js?v=public1";

// Performance notes:
// - no shadow maps, no point lights: one HemisphereLight + one warm DirectionalLight, everything else glows
//   via unlit (MeshBasic) / emissive materials and additive "light pool" decals.
// - repeated props are InstancedMesh batches (one draw call per primitive type, colour per instance).
// - canvas textures (work screens, clock, whiteboard) only redraw when their content changes.
// - CSS2D labels + stems only re-layout when the camera moved; render loop capped at 30fps when idle.

const TZ = "America/New_York";

// Static build: every URL resolves against this module, so the site works at a domain root
// or under a GitHub Pages subpath (e.g. /crew-studio/).
const SITE_ROOT = new URL("../../", import.meta.url); // site root from static/js/studio.js
const asset = (p) => new URL(p, SITE_ROOT).href;

// Public idle roster (no tasks, notes or feed in the static snapshot).
const ROSTER = [
  ["command", "Command", "Crew lead"],
  ["help", "Help", "Support / life"],
  ["housing", "Housing", "Housing"],
  ["steam", "Steam", "Steam / games"],
  ["investment", "Investment", "Investments"],
  ["trading", "Trading", "Trading"],
  ["arts", "Arts!", "Art / taste"],
  ["optimizer", "Optimizer", "Usage / efficiency"],
  ["tech", "Tech", "Tech / learning"],
  ["vela", "Vela", "Companion (Steam)"],
].map(([id, name, lane]) => ({
  id, name, lane, avatar: asset(`static/avatars/${id}.png`),
  active: false, status: "idle", doing: [], waiting: [], done: [], notes: [],
}));

const ROOM_W = 27, ROOM_D = 21, WALL_H = 4.0;
const WX = ROOM_W / 2, DZ = ROOM_D / 2;
const CAM_BOX = {
  xMin: -WX + 0.55, xMax: WX - 0.55,
  yMin: 0.62, yMax: WALL_H - 0.32,
  zMin: -DZ + 0.55, zMax: DZ - 0.55,
};
const TGT_BOX = {
  xMin: -11.2, xMax: 11.2,
  yMin: 0.7, yMax: 2.55,
  zMin: -8.8, zMax: 8.4,
};

const STATIONS = [
  // Face the default camera (+z). Positions are ~1.5x the original spacing.
  { id: "help",       x: -9.0, z: -6.3, rot: Math.PI },
  { id: "housing",    x: -4.5, z: -6.3, rot: Math.PI },
  { id: "steam",      x:  0.0, z: -6.3, rot: Math.PI },
  { id: "investment", x:  4.5, z: -6.3, rot: Math.PI },
  { id: "trading",    x:  9.0, z: -6.3, rot: Math.PI },
  { id: "arts",       x: -8.1, z: -1.95, rot: Math.PI - 0.15 },
  { id: "optimizer",  x:  8.1, z: -1.95, rot: Math.PI + 0.15 },
  { id: "tech",       x: -4.8, z:  2.4, rot: Math.PI - 0.15 },
  { id: "vela",       x:  4.8, z:  2.4, rot: Math.PI + 0.15 },
  { id: "command",    x:  0.0, z:  3.6, rot: Math.PI },
];

const BACK_ROW = new Set(["help", "housing", "steam", "investment", "trading"]);
// Compact name-tag offsets (local to the orb). Task text lives on the wall board.
const LABEL_X = {
  help: -0.18, housing: 0.18, steam: -0.1, investment: 0.16, trading: 0.2,
  arts: 0.14, optimizer: 0.14, tech: -0.12, vela: 0.12, command: 0,
};

const wrap = document.getElementById("canvas-wrap");
const loading = document.getElementById("loading");
const live = document.getElementById("live");
const liveText = document.getElementById("live-text");
const updatedEl = document.getElementById("updated");

const coarse = window.matchMedia ? window.matchMedia("(pointer: coarse)").matches : false;
const isMobile = () => coarse || wrap.clientWidth < 700;
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, isMobile() ? 1 : 1.5);

const renderer = new THREE.WebGLRenderer({
  antialias: !isMobile() && (window.devicePixelRatio || 1) < 2,
  alpha: false,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(pixelRatio());
renderer.setSize(wrap.clientWidth, wrap.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = false;
wrap.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(wrap.clientWidth, wrap.clientHeight);
labelRenderer.domElement.className = "labels";
wrap.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e14);
scene.fog = new THREE.Fog(0x0b0e14, 22, 46);

const camera = new THREE.PerspectiveCamera(52, wrap.clientWidth / Math.max(wrap.clientHeight, 1), 0.1, 80);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.1;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.rotateSpeed = coarse ? 0.7 : 0.85;
controls.zoomSpeed = coarse ? 0.65 : 0.9;
controls.panSpeed = coarse ? 0.5 : 0.7;
controls.minDistance = 2.4;
controls.maxDistance = 13.5;
controls.minPolarAngle = 0.34;
controls.maxPolarAngle = Math.PI / 2 - 0.14;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.45;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

function isNarrow() {
  const w = wrap.clientWidth, h = Math.max(wrap.clientHeight, 1);
  return w < 700 || w / h < 0.85;
}
function clampBox(v, box) {
  v.x = THREE.MathUtils.clamp(v.x, box.xMin, box.xMax);
  v.y = THREE.MathUtils.clamp(v.y, box.yMin, box.yMax);
  v.z = THREE.MathUtils.clamp(v.z, box.zMin, box.zMax);
  return v;
}
function insideBox(v, box) {
  return v.x >= box.xMin && v.x <= box.xMax && v.y >= box.yMin && v.y <= box.yMax && v.z >= box.zMin && v.z <= box.zMax;
}
const _camOff = new THREE.Vector3();
function clampCameraRig() {
  clampBox(controls.target, TGT_BOX);
  _camOff.copy(camera.position).sub(controls.target);
  let d = _camOff.length();
  if (d < 1e-4) {
    camera.position.set(controls.target.x, controls.target.y + 1.2, controls.target.z + 4);
    _camOff.copy(camera.position).sub(controls.target);
    d = _camOff.length();
  }
  _camOff.multiplyScalar(1 / d);
  let dist = THREE.MathUtils.clamp(d, controls.minDistance, controls.maxDistance);
  for (let i = 0; i < 10; i++) {
    camera.position.copy(controls.target).addScaledVector(_camOff, dist);
    if (insideBox(camera.position, CAM_BOX)) break;
    dist *= 0.82;
    if (dist < controls.minDistance) break;
  }
  clampBox(camera.position, CAM_BOX);
}

function frameCamera() {
  const w = wrap.clientWidth, h = Math.max(wrap.clientHeight, 1);
  const narrow = isNarrow();
  camera.fov = narrow ? 60 : 52;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (narrow) {
    camera.position.set(0.2, 2.9, 8.55);
    controls.target.set(0, 1.12, -1.4);
  } else {
    camera.position.set(0.25, 3.05, 9.15);
    controls.target.set(0, 1.15, -1.9);
  }
  clampCameraRig();
  controls.update();
  clampCameraRig();
}
frameCamera();

// ---------- lighting: two lights total ----------
const hemi = new THREE.HemisphereLight(0xffe4c8, 0x2a2430, 2.5);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xffcf9e, 2.1);
let dayPart = "";
key.position.set(3, 9, 6);
scene.add(key);

// ---------- small helpers ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}
function canvasTex(c, mips = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const SANS = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";

// Compose a local transform. Rotation order YXZ: heading, then tilt.
const _o = new THREE.Object3D();
_o.rotation.order = "YXZ";
function M(x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
  _o.position.set(x, y, z);
  _o.rotation.set(rx, ry, rz);
  _o.scale.set(sx, sy, sz);
  _o.updateMatrix();
  return _o.matrix.clone();
}
const IDENT = new THREE.Matrix4();

// ---------- instanced batches ----------
class Batch {
  constructor(geo, mat, order = 0) { this.geo = geo; this.mat = mat; this.ms = []; this.cs = []; this.order = order; this.mesh = null; }
  add(frame, color, x, y, z, sx, sy, sz, ry, rx, rz) {
    const local = M(x, y, z, sx, sy, sz, ry, rx, rz);
    this.ms.push(frame ? frame.clone().multiply(local) : local);
    this.cs.push(new THREE.Color(color));
    return this.ms.length - 1;
  }
  build() {
    const n = Math.max(this.ms.length, 1);
    const im = new THREE.InstancedMesh(this.geo, this.mat, n);
    im.count = this.ms.length;
    for (let i = 0; i < this.ms.length; i++) { im.setMatrixAt(i, this.ms[i]); im.setColorAt(i, this.cs[i]); }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.matrixAutoUpdate = false;
    im.renderOrder = this.order;
    scene.add(im);
    this.mesh = im;
    return im;
  }
  setColor(i, c) {
    if (!this.mesh) { this.cs[i].copy(c); return; }
    this.mesh.setColorAt(i, c);
    this.mesh.instanceColor.needsUpdate = true;
  }
}

const lit = (opts = {}) => new THREE.MeshLambertMaterial({ color: 0xffffff, ...opts });
const glowMat = (opts = {}) => new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, ...opts });

const potGeo = new THREE.CylinderGeometry(0.5, 0.38, 1, 8);
const pyrGeo = new THREE.ConeGeometry(0.7071, 1, 4); pyrGeo.rotateY(Math.PI / 4);
const flatGeo = new THREE.PlaneGeometry(1, 1); flatGeo.rotateX(-Math.PI / 2); // faces +y

// soft radial gradient used by blob shadows and additive light pools
const radialTex = (() => {
  const c = makeCanvas(64, 64), g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.45, "rgba(255,255,255,.55)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
})();

const B = {
  box:  new Batch(new THREE.BoxGeometry(1, 1, 1), lit()),
  cyl:  new Batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), lit()),
  pot:  new Batch(potGeo, lit()),
  sph:  new Batch(new THREE.SphereGeometry(0.5, 10, 8), lit()),
  ico:  new Batch(new THREE.IcosahedronGeometry(0.5, 0), lit({ flatShading: true })),
  cone: new Batch(new THREE.ConeGeometry(0.5, 1, 8), lit()),
  pyr:  new Batch(pyrGeo, lit({ flatShading: true })),
  keys: null, // merged keycap geometry, built below
  gbox: new Batch(new THREE.BoxGeometry(1, 1, 1), glowMat()),
  gsph: new Batch(new THREE.SphereGeometry(0.5, 8, 6), glowMat()),
  gcyl: new Batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), glowMat()),
  gcone: new Batch(new THREE.ConeGeometry(0.5, 1, 8, 1, true), glowMat({ side: THREE.DoubleSide })),
  blob: new Batch(flatGeo, new THREE.MeshBasicMaterial({
    color: 0x000000, alphaMap: radialTex, transparent: true, opacity: 0.55, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }), -2),
  pool: new Batch(flatGeo, new THREE.MeshBasicMaterial({
    color: 0xffffff, map: radialTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }), -1),
};

// merged keyboard keycaps (one geometry shared by every desk)
function mergeGeos(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, vo * 3);
    nor.set(g.attributes.normal.array, vo * 3);
    uv.set(g.attributes.uv.array, vo * 2);
    const gi = g.index.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
    vo += g.attributes.position.count; io += gi.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
const keycapGeo = (() => {
  const caps = [];
  const cap = (x, z, w, d = 0.022, h = 0.009) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, h / 2, z);
    caps.push(g);
  };
  const pitch = 0.0325;
  for (let r = 0; r < 4; r++) {
    const z = -0.055 + r * 0.0275;
    for (let i = 0; i < 12; i++) cap(-0.179 + i * pitch, z, r === 0 ? 0.026 : 0.027, r === 0 ? 0.018 : 0.022, r === 0 ? 0.007 : 0.009);
  }
  const z = 0.055;
  cap(-0.179, z, 0.027); cap(-0.1465, z, 0.027); cap(-0.114, z, 0.027);
  cap(0.0, z, 0.17);
  cap(0.114, z, 0.027); cap(0.1465, z, 0.027); cap(0.179, z, 0.027);
  return mergeGeos(caps);
})();
B.keys = new Batch(keycapGeo, lit());

// ---------- canvas textures for the room ----------
function floorTexture() {
  const c = makeCanvas(256, 256), g = c.getContext("2d");
  const r = mulberry(7);
  g.fillStyle = "#2a2018"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    let y = 0;
    while (y < 256) {
      const len = 70 + r() * 120;
      const l = 14 + r() * 7;
      g.fillStyle = `hsl(28, ${30 + r() * 12}%, ${l}%)`;
      g.fillRect(i * 32 + 1, y + 1, 30, len - 2);
      y += len;
    }
  }
  g.fillStyle = "rgba(0,0,0,.35)";
  for (let i = 0; i <= 8; i++) g.fillRect(i * 32, 0, 1.2, 256);
  const t = canvasTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(13, 10);
  return t;
}
function rugTexture() {
  const c = makeCanvas(256, 192), g = c.getContext("2d");
  g.fillStyle = "#6b3a2a"; g.fillRect(0, 0, 256, 192);
  g.strokeStyle = "#d9b98a"; g.lineWidth = 5; g.strokeRect(10, 10, 236, 172);
  g.strokeStyle = "#2c3a44"; g.lineWidth = 8; g.strokeRect(22, 22, 212, 148);
  g.fillStyle = "#8a4b33"; g.fillRect(30, 30, 196, 132);
  g.fillStyle = "#c99a5e";
  for (let i = 0; i < 5; i++) {
    const cx = 52 + i * 38, cy = 96;
    g.beginPath(); g.moveTo(cx, cy - 22); g.lineTo(cx + 14, cy); g.lineTo(cx, cy + 22); g.lineTo(cx - 14, cy); g.closePath(); g.fill();
  }
  g.fillStyle = "#2c3a44";
  for (let i = 0; i < 5; i++) { const cx = 52 + i * 38; g.fillRect(cx - 4, 92, 8, 8); }
  g.fillStyle = "rgba(255,240,220,.06)";
  const r = mulberry(3);
  for (let i = 0; i < 400; i++) g.fillRect(r() * 256, r() * 192, 1, 1);
  return canvasTex(c);
}
let cityCanvas, cityCtx, cityTex, cityMat, cityWins = [];
function cityTexture() {
  const c = makeCanvas(512, 96), g = c.getContext("2d");
  cityCanvas = c; cityCtx = g;
  const r = mulberry(11);
  const grd = g.createLinearGradient(0, 0, 0, 96);
  grd.addColorStop(0, "#0b1424"); grd.addColorStop(1, "#22304a");
  g.fillStyle = grd; g.fillRect(0, 0, 512, 96);
  g.fillStyle = "rgba(255,255,255,.7)";
  for (let i = 0; i < 40; i++) g.fillRect(r() * 512, r() * 30, 1, 1);
  for (let layer = 0; layer < 2; layer++) {
    g.fillStyle = layer ? "#0c1320" : "#141d2e";
    for (let i = 0; i < 26; i++) {
      const w = 12 + r() * 30, h = 20 + r() * (layer ? 60 : 45);
      g.fillRect(r() * 512, 96 - h, w, h);
    }
  }
  cityWins = [];
  for (let i = 0; i < 150; i++) {
    const col = r() < 0.8 ? "rgba(255, 205, 130, .9)" : "rgba(160, 200, 255, .8)";
    const a = 0.3 + r() * 0.7;
    const x = r() * 512, y = 40 + r() * 54;
    g.fillStyle = col; g.globalAlpha = a;
    g.fillRect(x, y, 1.5, 2);
    cityWins.push({ x, y, col, base: a, on: true });
  }
  g.globalAlpha = 1;
  cityTex = canvasTex(c);
  return cityTex;
}
function neonTexture() {
  const c = makeCanvas(512, 96), g = c.getContext("2d");
  g.font = `700 54px ${SANS}`;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.lineJoin = "round";
  for (const [blur, alpha] of [[22, 0.9], [10, 1]]) {
    g.shadowColor = `rgba(255, 120, 170, ${alpha})`;
    g.shadowBlur = blur;
    g.strokeStyle = "#ff7fb0"; g.lineWidth = 6;
    g.strokeText("CREW STUDIO", 256, 50);
  }
  g.shadowBlur = 4; g.shadowColor = "#ffd0e2";
  g.strokeStyle = "#fff0f6"; g.lineWidth = 2;
  g.strokeText("CREW STUDIO", 256, 50);
  return canvasTex(c);
}
function posterTexture(kind) {
  const c = makeCanvas(128, 160), g = c.getContext("2d");
  const r = mulberry(100 + kind);
  if (kind === 0) { // sunset
    const grd = g.createLinearGradient(0, 0, 0, 160);
    grd.addColorStop(0, "#2b2350"); grd.addColorStop(0.6, "#e0705a"); grd.addColorStop(1, "#f2c27a");
    g.fillStyle = grd; g.fillRect(0, 0, 128, 160);
    g.fillStyle = "#ffdf9e"; g.beginPath(); g.arc(64, 98, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#3a2a3e";
    g.beginPath(); g.moveTo(0, 160); g.lineTo(0, 118); g.lineTo(40, 96); g.lineTo(76, 124); g.lineTo(104, 104); g.lineTo(128, 120); g.lineTo(128, 160); g.fill();
  } else if (kind === 1) { // bauhaus shapes
    g.fillStyle = "#ece2cf"; g.fillRect(0, 0, 128, 160);
    g.fillStyle = "#d04e36"; g.beginPath(); g.arc(44, 54, 30, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#2f5d8a"; g.fillRect(58, 72, 52, 52);
    g.fillStyle = "#e6b33a"; g.beginPath(); g.moveTo(16, 140); g.lineTo(60, 140); g.lineTo(38, 100); g.fill();
    g.fillStyle = "#1e1e24"; g.fillRect(14, 20, 100, 4);
  } else if (kind === 2) { // waves
    g.fillStyle = "#14303c"; g.fillRect(0, 0, 128, 160);
    const cols = ["#7fc8c0", "#e8b26a", "#e07a5f", "#f2e3c6"];
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = cols[i % 4]; g.lineWidth = 5;
      g.beginPath();
      for (let x = 0; x <= 128; x += 8) {
        const y = 22 + i * 14 + Math.sin(x / 18 + i * 0.8) * 6;
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
  } else { // botanical blobs
    g.fillStyle = "#e9dcc4"; g.fillRect(0, 0, 128, 160);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = ["#476b4e", "#7a9a5e", "#c98a4a", "#355045"][i % 4];
      g.beginPath();
      g.ellipse(30 + r() * 68, 30 + r() * 100, 10 + r() * 16, 18 + r() * 22, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#2a2a2a"; g.font = `600 10px ${SANS}`; g.textAlign = "center"; g.fillText("STUDIO GREENS", 64, 150);
  }
  return canvasTex(c);
}

// ---------- room shell ----------
const matWall = new THREE.MeshLambertMaterial({ color: 0x24222a });
function wallBox(w, h, d, x, y, z, mat = matWall) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.matrixAutoUpdate = false; m.updateMatrix();
  scene.add(m);
  return m;
}
function plane(w, h, mat, x, y, z, ry = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0, "YXZ");
  m.matrixAutoUpdate = false; m.updateMatrix();
  scene.add(m);
  return m;
}

plane(ROOM_W, ROOM_D, new THREE.MeshLambertMaterial({ map: floorTexture() }), 0, 0, 0, 0, -Math.PI / 2);
plane(9.6, 6.3, new THREE.MeshLambertMaterial({ map: rugTexture() }), 0, 0.005, 0.35, 0, -Math.PI / 2);
plane(ROOM_W, ROOM_D, new THREE.MeshBasicMaterial({ color: 0x6a6056 }), 0, WALL_H, 0, 0, Math.PI / 2);
// shallow beams so the ceiling reads as a surface, not a void
for (const z of [-7.2, -2.4, 2.2, 6.8]) B.box.add(null, 0x3a2e24, 0, WALL_H - 0.04, z, ROOM_W - 0.4, 0.08, 0.16);
for (const x of [-8.5, 0, 8.5]) B.box.add(null, 0x3a2e24, x, WALL_H - 0.05, 0, 0.14, 0.06, ROOM_D - 0.6);
wallBox(ROOM_W, WALL_H, 0.18, 0, WALL_H / 2, -(DZ - 0.045));
wallBox(ROOM_W, WALL_H, 0.18, 0, WALL_H / 2, (DZ - 0.045));
wallBox(0.18, WALL_H, ROOM_D, -(WX - 0.045), WALL_H / 2, 0);
wallBox(0.18, WALL_H, ROOM_D, (WX - 0.045), WALL_H / 2, 0);

const C = {
  wood: 0x4a3524, woodDark: 0x2e2117, black: 0x15171c, chair: 0x23262e, metal: 0x8a8782,
  trim: 0x3a2e24, keycap: 0x262931, kbBase: 0x16181d, cream: 0xe9dfc8,
};

// baseboards
B.box.add(null, C.trim, 0, 0.06, -(DZ - 0.16), ROOM_W - 0.3, 0.12, 0.05);
B.box.add(null, C.trim, 0, 0.06, (DZ - 0.16), ROOM_W - 0.3, 0.12, 0.05);
B.box.add(null, C.trim, -(WX - 0.16), 0.06, 0, 0.05, 0.12, ROOM_D - 0.3);
B.box.add(null, C.trim, (WX - 0.16), 0.06, 0, 0.05, 0.12, ROOM_D - 0.3);

// window on the right of the back wall, leaving the left for the crew board
const WIN = { x: 4.0, y: 1.95, h: 1.85, w: 14.2, z: -(DZ - 0.15) };
cityMat = new THREE.MeshBasicMaterial({ map: cityTexture() });
plane(WIN.w, WIN.h, cityMat, WIN.x, WIN.y, WIN.z);
B.box.add(null, C.trim, WIN.x, WIN.y + WIN.h / 2 + 0.04, WIN.z + 0.03, WIN.w + 0.2, 0.08, 0.08);
B.box.add(null, C.trim, WIN.x, WIN.y - WIN.h / 2 - 0.04, WIN.z + 0.05, WIN.w + 0.3, 0.08, 0.16);
for (const x of [-WIN.w / 2 - 0.05, -WIN.w / 4, 0, WIN.w / 4, WIN.w / 2 + 0.05]) {
  B.box.add(null, C.trim, WIN.x + x, WIN.y, WIN.z + 0.03, 0.07, WIN.h, 0.07);
}

// festoon string lights along the top of the window (emissive only)
{
  const n = 44, warm = [0xffd27a, 0xffb35c, 0xfff0c8];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const f = (u * 4) % 1;
    const y = WIN.y + WIN.h / 2 + 0.01 - 0.13 * (1 - (2 * f - 1) ** 2);
    B.gsph.add(null, warm[i % 3], WIN.x - WIN.w / 2 + u * WIN.w, y, WIN.z + 0.11, 0.045, 0.06, 0.045);
  }
}

// neon "CREW STUDIO" sign above the window (left of centre so back-row bubbles don't cover it)
const NEON = { x: 3.0, y: 3.48 };
B.box.add(null, 0x121318, NEON.x, NEON.y, WIN.z - 0.01, 2.75, 0.5, 0.025);
B.pool.add(null, new THREE.Color(0xff5c9a).multiplyScalar(0.28), NEON.x, NEON.y, WIN.z + 0.02, 3.6, 1, 1.1, 0, Math.PI / 2);
plane(2.6, 0.49, new THREE.MeshBasicMaterial({ map: neonTexture(), transparent: true, depthWrite: false, toneMapped: false }),
  NEON.x, NEON.y, WIN.z + 0.025).renderOrder = 1;

// wall clock (real America/New_York time, redrawn once a minute)
const clockCanvas = makeCanvas(128, 128);
const clockTex = canvasTex(clockCanvas);
B.cyl.add(null, C.woodDark, 11.55, 3.25, WIN.z - 0.01, 0.58, 0.03, 0.58, 0, Math.PI / 2);
plane(0.52, 0.52, new THREE.MeshLambertMaterial({ map: clockTex, emissive: 0x403020, emissiveMap: clockTex }), 11.55, 3.25, WIN.z + 0.02);
let clockKey = "";
function drawClock() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour").value) % 24;
  const m = Number(parts.find((p) => p.type === "minute").value);
  const k = `${h}:${m}`;
  if (k === clockKey) return;
  clockKey = k;
  const g = clockCanvas.getContext("2d");
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = "#efe6d6"; g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#3a3028";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r0 = i % 3 ? 50 : 44;
    g.save(); g.translate(64, 64); g.rotate(a);
    g.fillRect(-1.5, -56, 3, 56 - r0);
    g.restore();
  }
  const hand = (ang, len, w, col) => {
    g.save(); g.translate(64, 64); g.rotate(ang);
    g.fillStyle = col; g.fillRect(-w / 2, -len, w, len + 8);
    g.restore();
  };
  hand(((h % 12) + m / 60) / 12 * Math.PI * 2, 30, 5, "#2a221c");
  hand(m / 60 * Math.PI * 2, 46, 3, "#2a221c");
  g.fillStyle = "#c0583a"; g.beginPath(); g.arc(64, 64, 4, 0, Math.PI * 2); g.fill();
  g.font = `600 9px ${SANS}`; g.textAlign = "center"; g.fillStyle = "#7a6a5a"; g.fillText("ET", 64, 92);
  clockTex.needsUpdate = true;
  applyDaypart(true);
}
drawClock();
setInterval(drawClock, 15000);

// crew board: big kanban on the back-left wall (task text lives here, not in orb bubbles)
const WB = { x: -8.0, y: 2.25, z: -(DZ - 0.16), w: 7.2, h: 2.45 };
const BOARD_W = 1728, BOARD_H = 588;
const boardCanvas = makeCanvas(BOARD_W, BOARD_H);
const boardTex = canvasTex(boardCanvas);
const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false });
const boardMesh = plane(WB.w, WB.h, boardMat, WB.x, WB.y, WB.z);
const boardHits = [boardMesh];
B.box.add(null, 0x2a2620, WB.x, WB.y, WB.z - 0.025, WB.w + 0.16, WB.h + 0.16, 0.04);
B.box.add(null, 0xc4b8a4, WB.x, WB.y + WB.h / 2 + 0.04, WB.z - 0.01, WB.w + 0.2, 0.06, 0.06);
B.box.add(null, 0xc4b8a4, WB.x, WB.y - WB.h / 2 - 0.04, WB.z - 0.01, WB.w + 0.2, 0.06, 0.06);
B.box.add(null, 0xc4b8a4, WB.x - WB.w / 2 - 0.05, WB.y, WB.z - 0.01, 0.06, WB.h + 0.16, 0.06);
B.box.add(null, 0xc4b8a4, WB.x + WB.w / 2 + 0.05, WB.y, WB.z - 0.01, 0.06, WB.h + 0.16, 0.06);
let boardKey = "";
function shortTitle(text, n = 6) {
  const words = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length <= n) return words.join(" ");
  return words.slice(0, n).join(" ") + "…";
}
function isTodayET(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const a = d.toLocaleDateString("en-US", { timeZone: TZ });
  const b = new Date().toLocaleDateString("en-US", { timeZone: TZ });
  return a === b;
}
function collectBoard(ready) {
  const cols = { next: [], doing: [], waiting: [], done: [] };
  if (!ready) return cols;
  for (const st of Object.values(stations)) {
    const b = st.bot;
    if (!b) continue;
    const doing = b.doing || [], waiting = b.waiting || [], done = b.done || [];
    if (doing[0]) cols.doing.push({ id: b.id, name: b.name, text: doing[0].text, tint: st.tintHex });
    for (const row of doing.slice(1)) cols.next.push({ id: b.id, name: b.name, text: row.text, tint: st.tintHex });
    for (const row of waiting) cols.waiting.push({ id: b.id, name: b.name, text: row.text, tint: st.tintHex });
    for (const row of done) {
      if (isTodayET(row.time) || isTodayET(row.done_at) || isTodayET(row.when)) {
        cols.done.push({ id: b.id, name: b.name, text: row.text, tint: st.tintHex });
      }
    }
  }
  return cols;
}
let usageState = { percent: null, tier: "calm", derived: false, as_of: null, source: null, bots: {} };

function botShare(id) {
  const b = usageState && usageState.bots && usageState.bots[id];
  if (b == null) return null;
  const s = (typeof b === "number") ? b : b.share;
  return (typeof s === "number") ? s : null;
}
function weekText() {
  return (typeof usageState.percent === "number") ? ("Week " + usageState.percent + "% used") : "";
}
function shareText(id) {
  const s = botShare(id);
  return (s == null) ? "" : (s + "% of crew");
}
function fillPanelUsage(id) {
  const pusage = panel && panel.querySelector(".pusage");
  if (!pusage) return;
  const bits = [];
  const share = id ? shareText(id) : "";
  const week = weekText();
  if (share) bits.push(share);
  if (week) bits.push(week);
  if (week && usageState.as_of) bits.push("snapshot " + fmtSnapshot(usageState.as_of));
  pusage.textContent = bits.join(" · ");
  pusage.hidden = !bits.length;
}

function drawCrewBoard(ready) {
  const cols = collectBoard(!!ready);
  const useKey = (typeof usageState.percent === "number" ? usageState.percent : "") + ":" + JSON.stringify(usageState.bots || {});
  const key = useKey + "/" + ["next", "doing", "waiting", "done"].map((k) => cols[k].map((c) => c.id + ":" + c.text).join("|")).join("/");
  if (key === boardKey) { paintKanban(cols); return; }
  boardKey = key;
  const g = boardCanvas.getContext("2d");
  const W = BOARD_W, H = BOARD_H;
  g.fillStyle = "#efe8dc"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#2c2824";
  g.font = `700 28px ${SANS}`;
  g.textAlign = "left"; g.textBaseline = "alphabetic";
  g.fillText("CREW BOARD", 28, 42);
  g.font = `500 16px ${SANS}`; g.fillStyle = "#6a645c";
  g.fillText("Up next  ·  Doing  ·  Waiting  ·  Done today", 250, 40);
  const week = weekText();
  if (week) {
    g.textAlign = "right";
    g.font = `600 16px ${SANS}`;
    g.fillText(week, W - 28, 40);
    g.textAlign = "left";
  }
  const labels = [
    ["Up next", cols.next, "#5a6a80"],
    ["Doing", cols.doing, "#2f7a58"],
    ["Waiting", cols.waiting, "#a06828"],
    ["Done today", cols.done, "#4a4a55"],
  ];
  const pad = 20, top = 58, gap = 14;
  const cw = (W - pad * 2 - gap * 3) / 4;
  const ch = H - top - 18;
  labels.forEach(([title, cards, ink], i) => {
    const x = pad + i * (cw + gap), y = top;
    g.fillStyle = "rgba(255,255,255,.55)";
    g.fillRect(x, y, cw, ch);
    g.strokeStyle = "rgba(40,36,32,.12)"; g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
    g.font = `700 18px ${SANS}`; g.fillStyle = ink; g.textAlign = "left";
    g.fillText(title.toUpperCase(), x + 12, y + 26);
    g.font = `650 16px ${SANS}`; g.fillStyle = "#2c2824";
    g.textAlign = "right"; g.fillText(String(cards.length), x + cw - 12, y + 26);
    const cap = 8;
    let yy = y + 40;
    cards.slice(0, cap).forEach((c) => {
      const cardH = 54;
      g.fillStyle = "#fffdf8";
      g.fillRect(x + 8, yy, cw - 16, cardH);
      g.strokeStyle = "rgba(40,36,32,.08)"; g.strokeRect(x + 8.5, yy + 0.5, cw - 17, cardH - 1);
      g.fillStyle = c.tint || "#7a6ea3";
      g.beginPath(); g.arc(x + 26, yy + 27, 9, 0, Math.PI * 2); g.fill();
      g.font = `650 12px ${SANS}`; g.fillStyle = "#6a645c"; g.textAlign = "left";
      g.fillText(c.name || c.id, x + 42, yy + 18);
      const share = shareText(c.id);
      if (share) {
        g.textAlign = "right";
        g.font = `550 11px ${SANS}`;
        g.fillText(share, x + cw - 16, yy + 18);
        g.textAlign = "left";
      }
      g.font = `600 15px ${SANS}`; g.fillStyle = "#1c1a18";
      g.fillText(shortTitle(c.text, 6), x + 42, yy + 38);
      yy += cardH + 8;
    });
    if (cards.length > cap) {
      g.font = `600 13px ${SANS}`; g.fillStyle = "#6a645c"; g.textAlign = "left";
      g.fillText("+" + (cards.length - cap) + " more  ·  tap to open", x + 14, yy + 14);
    }
  });
  boardTex.needsUpdate = true;
  paintKanban(cols);
}
function paintKanban(cols) {
  const root = document.getElementById("kanban");
  if (!root) return;
  const order = [
    ["next", "Up next"],
    ["doing", "Doing"],
    ["waiting", "Waiting"],
    ["done", "Done today"],
  ];
  const src = cols || collectBoard(true);
  root.replaceChildren(...order.map(([key, title]) => {
    const col = document.createElement("div");
    col.className = "col";
    const h = document.createElement("h3");
    h.innerHTML = `${title} <b>${src[key].length}</b>`;
    col.appendChild(h);
    src[key].forEach((c) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "kcard";
      card.style.setProperty("--who", c.tint || "#ddd");
      card.dataset.bot = c.id;
      const ku = shareText(c.id);
      card.innerHTML = `<img src="${asset(`static/avatars/${c.id}.png`)}" alt=""><span class="kn">${c.name || c.id}</span>${ku ? `<span class="ku">${ku}</span>` : ""}<span class="kt">${shortTitle(c.text, 10)}</span>`;
      col.appendChild(card);
    });
    return col;
  }));
}
drawCrewBoard(false);


// framed posters (4 total, tiny canvases)
const POSTERS = [
  { x: -(WX - 0.165), y: 2.1, z: 3.8, ry: Math.PI / 2, w: 0.72, h: 0.92, kind: 0 },
  { x: -(WX - 0.165), y: 2.1, z: -7.0, ry: Math.PI / 2, w: 0.7, h: 0.88, kind: 1 },
  { x: (WX - 0.165), y: 2.1, z: 1.2, ry: -Math.PI / 2, w: 0.72, h: 0.9, kind: 2 },
  { x: -4.6, y: 2.1, z: (DZ - 0.165), ry: Math.PI, w: 0.7, h: 0.88, kind: 3 },
];
for (const p of POSTERS) {
  const frame = M(p.x, p.y, p.z, 1, 1, 1, p.ry);
  B.box.add(frame, 0x1d1813, 0, 0, -0.012, p.w + 0.07, p.h + 0.07, 0.025);
  B.box.add(frame, 0xe8e0d0, 0, 0, -0.004, p.w + 0.02, p.h + 0.02, 0.012);
  const m = plane(p.w - 0.06, p.h - 0.06, new THREE.MeshLambertMaterial({ map: posterTexture(p.kind) }), 0, 0, 0);
  m.matrix.copy(frame).multiply(M(0, 0, 0.004)); // already static; set composed matrix directly
}

// pendants (glowing shades + warm pools, no lights)
function pendant(x, z, poolY) {
  B.cyl.add(null, C.metal, x, WALL_H - 0.35, z, 0.024, 0.7, 0.024);
  B.gcone.add(null, 0xffd6a0, x, WALL_H - 0.78, z, 0.5, 0.22, 0.5);
  B.gsph.add(null, 0xfff1d8, x, WALL_H - 0.86, z, 0.1, 0.1, 0.1);
  B.pool.add(null, new THREE.Color(0xffb870).multiplyScalar(0.32), x, poolY, z, 2.6, 1, 2.6);
}
pendant(0, 0.3, 0.565);
pendant(-5.5, -4.0, 0.014);
pendant(5.5, -4.0, 0.014);

// island table + a few things on it
B.box.add(null, C.woodDark, 0, 0.52, 0.15, 2.2, 0.08, 1.1);
B.box.add(null, C.woodDark, 0, 0.25, 0.15, 2.0, 0.5, 0.15);
B.box.add(null, C.woodDark, -0.95, 0.25, 0.15, 0.12, 0.5, 0.9);
B.box.add(null, C.woodDark, 0.95, 0.25, 0.15, 0.12, 0.5, 0.9);
B.blob.add(null, 0, 0, 0.012, 0.15, 2.8, 1, 1.7);
B.box.add(null, 0x2f4b5a, -0.55, 0.575, 0.25, 0.3, 0.03, 0.22, 0.2);
B.box.add(null, 0xa0773a, -0.55, 0.6, 0.25, 0.27, 0.025, 0.2, 0.05);
B.box.add(null, 0x7a3b2e, -0.55, 0.62, 0.25, 0.25, 0.02, 0.18, 0.3);
B.cyl.add(null, 0xd9cbb4, 0.25, 0.605, 0.0, 0.08, 0.09, 0.08);

// ---------- plants (instanced pots + low-poly leaf clusters) ----------
const GREENS = [0x2f5a3a, 0x3d6e44, 0x264a33, 0x4a7a46, 0x355f3c];
function plant(x, z, s = 1, y0 = 0, seed = 1) {
  const r = mulberry(seed * 977 + 13);
  const potCol = [0x8a4b33, 0xc9b49a, 0x3a3540, 0xa86a45][seed % 4];
  B.pot.add(null, potCol, x, y0 + 0.13 * s, z, 0.3 * s, 0.26 * s, 0.3 * s);
  B.cyl.add(null, 0x2a1d14, x, y0 + 0.255 * s, z, 0.26 * s, 0.02 * s, 0.26 * s);
  const tall = s > 1.25;
  B.ico.add(null, GREENS[seed % 5], x, y0 + (tall ? 0.75 : 0.5) * s, z, 0.42 * s, (tall ? 0.85 : 0.5) * s, 0.42 * s, r() * 3);
  const n = tall ? 6 : 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r();
    const rr = (0.12 + r() * 0.08) * s;
    const ls = (0.2 + r() * 0.12) * s;
    B.ico.add(null, GREENS[(seed + i) % 5], x + Math.cos(a) * rr, y0 + (0.38 + r() * (tall ? 0.7 : 0.3)) * s, z + Math.sin(a) * rr,
      ls, ls * 1.3, ls, r() * 3, r() - 0.5);
  }
  if (y0 < 0.05) B.blob.add(null, 0, x, 0.012, z, 0.75 * s, 1, 0.75 * s);
}
plant(-12.6, -9.7, 1.25, 0, 1);
plant(12.6, -9.7, 1.5, 0, 2);
plant(-12.55, 2.4, 0.95, 0, 3);
plant(12.4, 3.8, 1.7, 0, 4);
plant(-12.5, 9.4, 1.1, 0, 5);
plant(12.5, 9.4, 1.0, 0, 6);
plant(-1.55, 0.3, 0.7, 0, 7);
plant(1.55, 0.3, 0.6, 0, 8);
plant(0.7, 0.3, 0.38, 0.56, 9);

// ---------- bookcases with instanced books ----------
const BOOK_COLS = [0x7a3b2e, 0x2f4b5a, 0xa0773a, 0x4d5a3a, 0x5a3a52, 0xc9b48a, 0x2b2f3a, 0x8a4a2a];
function bookcase(x, zc, facing, seed) {
  // facing = +1: against the left wall, opens toward +x; -1: right wall, opens toward -x
  const back = x - facing * 0.15;
  for (const y of [0.15, 0.7, 1.25, 1.8, 2.1]) B.box.add(null, C.trim, x, y, zc, 0.32, 0.04, 1.8);
  B.box.add(null, C.trim, x, 1.1, zc - 0.9, 0.32, 2.0, 0.05);
  B.box.add(null, C.trim, x, 1.1, zc + 0.9, 0.32, 2.0, 0.05);
  B.box.add(null, 0x221b15, back, 1.1, zc, 0.02, 2.0, 1.8);
  B.blob.add(null, 0, x + facing * 0.1, 0.012, zc, 0.8, 1, 2.3);
  const r = mulberry(seed);
  for (const y of [0.17, 0.72, 1.27]) {
    let z = zc - 0.85;
    while (z < zc + 0.8) {
      if (r() < 0.1) { z += 0.08 + r() * 0.1; continue; }
      if (r() < 0.08) { // lying stack
        const d = 0.2;
        for (let k = 0; k < 3; k++) {
          B.box.add(null, BOOK_COLS[(r() * 8) | 0], back + facing * (0.02 + d / 2), y + 0.012 + k * 0.025, z + 0.1, d, 0.024, 0.17, r() * 0.2 - 0.1);
        }
        z += 0.22; continue;
      }
      const t = 0.025 + r() * 0.035, h = 0.17 + r() * 0.13, d = 0.16 + r() * 0.07;
      const lean = r() < 0.08 ? facing * 0.18 : 0;
      B.box.add(null, BOOK_COLS[(r() * 8) | 0], back + facing * (0.02 + d / 2), y + h / 2, z + t / 2, d, h, t, 0, lean);
      z += t + 0.004;
    }
  }
  plant(x, zc - 0.45, 0.4, 1.82, seed % 7);
  B.box.add(null, 0xc9b48a, x, 1.9, zc + 0.35, 0.18, 0.16, 0.12); // keepsake box
}
bookcase(-(WX - 0.6), -5.2, 1, 21);
bookcase((WX - 0.6), -4.8, -1, 37);

// ---------- lounge corner: couch + coffee table ----------
{
  const cx = -12.55, cz = 0.2, couch = 0x3b5552, cushion = 0x45625e;
  B.box.add(null, couch, cx, 0.24, cz, 0.85, 0.36, 1.95);
  B.box.add(null, couch, cx - 0.33, 0.62, cz, 0.2, 0.52, 1.95);
  for (const s of [-1, 1]) {
    B.box.add(null, couch, cx + 0.02, 0.36, cz + s * 0.99, 0.85, 0.5, 0.16);
    B.box.add(null, cushion, cx + 0.05, 0.48, cz + s * 0.45, 0.62, 0.12, 0.88);
    B.box.add(null, cushion, cx - 0.17, 0.72, cz + s * 0.45, 0.14, 0.36, 0.86, 0, 0, 0.18);
    B.box.add(null, C.black, cx + 0.3, 0.03, cz + s * 0.9, 0.05, 0.06, 0.05);
    B.box.add(null, C.black, cx - 0.3, 0.03, cz + s * 0.9, 0.05, 0.06, 0.05);
  }
  B.box.add(null, 0xc89a3e, cx - 0.05, 0.66, cz - 0.62, 0.12, 0.3, 0.3, 0.3, 0, 0.25);
  B.box.add(null, 0xa5543a, cx - 0.05, 0.66, cz + 0.66, 0.12, 0.28, 0.28, -0.25, 0, 0.2);
  B.blob.add(null, 0, cx + 0.05, 0.012, cz, 1.4, 1, 2.6);
  // round coffee table
  const tx = cx + 1.05;
  B.cyl.add(null, C.wood, tx, 0.42, cz, 0.7, 0.04, 0.7);
  B.cyl.add(null, C.woodDark, tx, 0.2, cz, 0.07, 0.4, 0.07);
  B.cyl.add(null, C.woodDark, tx, 0.01, cz, 0.4, 0.02, 0.4);
  B.cyl.add(null, 0xd06a4a, tx + 0.1, 0.48, cz - 0.1, 0.075, 0.08, 0.075);
  B.box.add(null, 0x2f4b5a, tx - 0.1, 0.45, cz + 0.12, 0.22, 0.025, 0.16, 0.5);
  B.blob.add(null, 0, tx, 0.012, cz, 0.95, 1, 0.95);
}

// ---------- coffee station (back-left corner) ----------
{
  const x = -8.6, z = -9.7;
  B.box.add(null, 0x2c2620, x, 0.42, z, 1.5, 0.84, 0.52);
  B.box.add(null, 0xb9ad98, x, 0.86, z + 0.01, 1.56, 0.04, 0.56);
  B.box.add(null, C.metal, x - 0.37, 0.62, z + 0.265, 0.12, 0.015, 0.01);
  B.box.add(null, C.metal, x + 0.37, 0.62, z + 0.265, 0.12, 0.015, 0.01);
  // espresso machine
  B.box.add(null, 0x7c7f86, x - 0.35, 1.06, z - 0.02, 0.34, 0.36, 0.28);
  B.box.add(null, 0x2a2c30, x - 0.35, 1.25, z - 0.02, 0.36, 0.03, 0.3);
  B.box.add(null, 0x2a2c30, x - 0.35, 0.96, z + 0.13, 0.12, 0.05, 0.06);
  B.gbox.add(null, 0xff5040, x - 0.24, 1.17, z + 0.121, 0.02, 0.02, 0.005);
  B.gbox.add(null, 0x60ff90, x - 0.2, 1.17, z + 0.121, 0.02, 0.02, 0.005);
  B.cyl.add(null, 0xf0e8dc, x - 0.35, 0.92, z + 0.13, 0.06, 0.06, 0.06);
  // kettle with a warm base light
  B.cyl.add(null, 0xd8d2c6, x + 0.25, 0.99, z, 0.15, 0.2, 0.15);
  B.cyl.add(null, 0x2a2c30, x + 0.25, 1.1, z, 0.1, 0.02, 0.1);
  B.box.add(null, 0x2a2c30, x + 0.34, 1.0, z, 0.03, 0.12, 0.03);
  B.gcyl.add(null, 0xffa040, x + 0.25, 0.885, z, 0.17, 0.014, 0.17);
  B.pool.add(null, new THREE.Color(0xffa040).multiplyScalar(0.35), x + 0.25, 0.882, z + 0.02, 0.5, 1, 0.4);
  // mugs + bean jar
  [[0.0, 0xc0603a], [0.09, 0x4f8a8b], [0.5, 0xe6d6bc]].forEach(([dx, col]) => B.cyl.add(null, col, x + dx, 0.92, z + 0.12, 0.07, 0.08, 0.07));
  B.cyl.add(null, 0x5a3a22, x + 0.55, 0.96, z - 0.08, 0.1, 0.16, 0.1);
  B.blob.add(null, 0, x, 0.012, z + 0.05, 1.9, 1, 0.9);
}

// tiny game screen by the couch, for Vela (and anyone) to play at
const GAME = { x: -11.35, y: 0.78, z: 0.2 };
const COFFEE_POS = new THREE.Vector3(-8.6, 1.38, -9.25);
const BOARD_POS = new THREE.Vector3(-8.0, 1.7, WB.z + 1.2);
const GAME_POS = new THREE.Vector3(-7.15, 1.15, -0.35);
{
  const x = GAME.x, y = GAME.y, z = GAME.z;
  B.box.add(null, 0x2a2c32, x, y - 0.08, z, 0.1, 0.7, 0.82);
  B.box.add(null, 0x16181e, x + 0.06, y + 0.02, z, 0.02, 0.5, 0.64);
  const gc = makeCanvas(128, 96), gg = gc.getContext("2d");
  function paintGame(t) {
    gg.fillStyle = "#0b1020"; gg.fillRect(0, 0, 128, 96);
    for (let i = 0; i < 8; i++) {
      gg.fillStyle = `hsl(${(i * 47 + (t || 0) * 20) % 360},70%,60%)`;
      const px = 8 + (i * 17 + Math.floor((t || 0) * 9)) % 112;
      const py = 10 + (i * 11) % 70;
      gg.fillRect(px, py, 10, 8);
    }
    gg.fillStyle = "#e8d6ff"; gg.fillRect(4, 84, 40, 4);
    gg.fillStyle = "#6ad0a0"; gg.fillRect(80, 84, 24, 4);
  }
  paintGame(0);
  const gameTex = canvasTex(gc);
  const gameScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.45),
    new THREE.MeshBasicMaterial({ map: gameTex, toneMapped: false }),
  );
  gameScreen.position.set(x + 0.075, y + 0.02, z);
  gameScreen.rotation.y = Math.PI / 2;
  scene.add(gameScreen);
  window.__gamePaint = { paintGame, gameTex, t: 0 };
}

// ---------- orbs ----------
// One glowing translucent orb per bot, hovering over its chair at seated head height
// (desk-local; the chair sits at z = 0.66). The avatar face inside is billboarded.
const ORB_Y = 1.2, ORB_Z = 0.66, ORB_R = 0.17;
const FALLBACK_TINT = new THREE.Color().setHSL(0.6, 0.18, 0.55, THREE.SRGBColorSpace);
const orbGeo = new THREE.SphereGeometry(ORB_R, 12, 10);
const faceGeo = new THREE.CircleGeometry(ORB_R * 0.74, 20);
const ringGeo = new THREE.TorusGeometry(ORB_R * 1.45, 0.005, 3, 40);
const N_SPARKS = 6;
const orbHits = []; // shell meshes for raycasting (userData.id = bot id)

// all orb glow shells = one instanced draw; all sparks = one Points draw
const glowShell = new THREE.InstancedMesh(
  new THREE.SphereGeometry(ORB_R * 1.28, 12, 8),
  new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  STATIONS.length,
);
glowShell.renderOrder = 3;
glowShell.frustumCulled = false;
glowShell.matrixAutoUpdate = false;
scene.add(glowShell);
const sparkPos = new Float32Array(STATIONS.length * N_SPARKS * 3);
const sparkCol = new Float32Array(STATIONS.length * N_SPARKS * 3);
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute("color", new THREE.BufferAttribute(sparkCol, 3));
const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
  size: 0.028, sizeAttenuation: true, vertexColors: true, transparent: true,
  blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
}));
sparks.frustumCulled = false;
sparks.renderOrder = 3;
sparks.matrixAutoUpdate = false;
scene.add(sparks);

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

// Dominant saturated mid-tone of an avatar (ignores transparent, near-black, near-white, greys).
function dominantColor(img) {
  const n = 48;
  const c = makeCanvas(n, n);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, n, n);
  let px;
  try { px = ctx.getImageData(0, 0, n, n).data; } catch { return null; }
  const bins = Array.from({ length: 12 }, () => ({ w: 0, h: 0, s: 0, l: 0 }));
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 200) continue;
    const [h, s, l] = rgbToHsl(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255);
    if (l < 0.14 || l > 0.88 || s < 0.22) continue;
    const w = s * (1 - Math.abs(l - 0.5) * 1.4);
    const bin = bins[Math.floor(h * 12) % 12];
    bin.w += w; bin.h += h * w; bin.s += s * w; bin.l += l * w;
  }
  const best = bins.reduce((m, b) => (b.w > m.w ? b : m), bins[0]);
  if (best.w < 0.5) return null;
  return { h: best.h / best.w, s: best.s / best.w, l: best.l / best.w };
}

// Circle-cropped avatar (cover-fit, soft dark rim). Used ONLY inside the orbs.
function circleFaceTexture(img) {
  const n = 128;
  const c = makeCanvas(n, n);
  const ctx = c.getContext("2d");
  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = ((img.naturalWidth || img.width) - side) / 2, sy = ((img.naturalHeight || img.height) - side) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(n / 2, n / 2, n / 2 - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#d9b394";
  ctx.fillRect(0, 0, n, n);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, n, n);
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(30, 24, 20, 0.55)";
  ctx.beginPath();
  ctx.arc(n / 2, n / 2, n / 2 - 2, 0, Math.PI * 2);
  ctx.stroke();
  return canvasTex(c);
}

function makeOrb(st) {
  const tint = FALLBACK_TINT.clone();
  const group = new THREE.Group();
  group.position.set(0, ORB_Y, ORB_Z);

  // Face first (renderOrder 1) so the translucent shell blends over it.
  const faceMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.renderOrder = 1;
  face.visible = false;
  group.add(face);

  const shellMat = new THREE.MeshPhongMaterial({
    color: tint.clone(), emissive: tint.clone(), emissiveIntensity: 0.35, specular: 0x777777, shininess: 90,
    transparent: true, opacity: 0.34, depthWrite: false,
  });
  const shell = new THREE.Mesh(orbGeo, shellMat);
  shell.renderOrder = 2;
  shell.userData.id = st.id;
  group.add(shell);
  orbHits.push(shell);

  const ringMat = new THREE.MeshBasicMaterial({
    color: tint.clone(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2 - 0.35;
  ring.renderOrder = 3;
  ring.visible = false;
  group.add(ring);

  const sayEl = document.createElement("div");
  sayEl.className = "say";
  sayEl.hidden = true;
  const say = new CSS2DObject(sayEl);
  say.center.set(0.5, 1);
  say.position.set(0.34, ORB_R + 0.3, 0);
  group.add(say);

  const popEl = document.createElement("div");
  popEl.className = "done-pop";
  popEl.textContent = "done!";
  popEl.hidden = true;
  const pop = new CSS2DObject(popEl);
  pop.center.set(0.5, 1);
  pop.position.set(0, ORB_R + 0.46, 0);
  group.add(pop);

  const orb = { group, shell, shellMat, ring, ringMat, face, faceMat, tint, glow: 0, say, sayEl, pop, popEl };

  const img = new Image();
  img.onload = () => {
    try {
      const hsl = dominantColor(img);
      if (hsl) {
        const s = Math.min(Math.max(hsl.s, 0.4), 0.85), l = Math.min(Math.max(hsl.l, 0.45), 0.62);
        setTint(st, new THREE.Color().setHSL(hsl.h, s, l, THREE.SRGBColorSpace));
      }
      faceMat.map = circleFaceTexture(img);
      faceMat.opacity = 1;
      faceMat.needsUpdate = true;
      face.visible = true;
      labelsDirty = true; // re-billboard the newly visible face
    } catch (err) {
      console.warn("avatar", st.id, err); // leave a softly lit empty orb
    }
  };
  img.onerror = () => { /* empty orb, fallback tint */ };
  img.src = asset(`static/avatars/${st.id}.png`);
  return orb;
}

function setTint(st, c) {
  const o = st.orb;
  o.tint.copy(c);
  o.shellMat.color.copy(c);
  o.shellMat.emissive.copy(c);
  o.ringMat.color.copy(c);
  st.tintHex = "#" + c.getHexString();
  applyDeskGlow(st);
  updateScreen(st);
}

const _tmpC = new THREE.Color();
const _tmpM = new THREE.Matrix4();

function animateOrb(st, i, t, dt) {
  const o = st.orb;
  const ph = st.phase;
  const kind = st.act && st.act.kind;
  const acting = kind && kind !== "doze";
  const doze = kind === "doze";
  const busy = (st.active || acting) && !doze;
  o.glow += ((busy ? 1 : 0) - o.glow) * Math.min(1, dt * 1.5);
  const a = o.glow;
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + ph);

  const speed = THREE.MathUtils.lerp(0.9, 1.6, a);
  const amp = THREE.MathUtils.lerp(0.018, doze ? 0.01 : 0.03, a);
  let bob = Math.sin(t * (doze ? 0.6 : speed) + ph) * amp + (kind === "play" ? Math.sin(t * 5 + ph) * 0.04 : 0);
  const mood = (st.id === "optimizer") ? (usageState.tier || "calm") : "";
  if (mood === "twitchy") bob += Math.sin(t * 8 + ph) * 0.006;
  if (mood === "frantic") bob += Math.sin(t * 13 + ph) * 0.014;
  if (mood === "meltdown") bob += Math.sin(t * 18 + ph) * 0.02;

  stepAct(st, t);
  let px = st.nowPos.x, py = st.nowPos.y + bob, pz = st.nowPos.z;
  if (mood === "twitchy") { px += Math.sin(t * 9 + ph) * 0.008; }
  if (mood === "frantic") { px += Math.sin(t * 14 + ph) * 0.02; pz += Math.cos(t * 11 + ph) * 0.016; }
  if (mood === "meltdown") { px += Math.sin(t * 18 + ph) * 0.03; pz += Math.cos(t * 16 + ph) * 0.03; }
  o.group.position.set(px, py, pz);

  const actSpin = (kind === "stretch" || kind === "spin") && st.act;
  if (actSpin) {
    const u = Math.sin((t - st.act.t0) * (kind === "spin" ? 4 : 2.4));
    o.group.scale.set(1 + 0.06 * u, 1 + 0.12 * u, 1 + 0.06 * u);
    o.shell.rotation.y = (t - st.act.t0) * (kind === "spin" ? 5 : 1.6);
  } else if (mood === "meltdown") {
    o.group.scale.set(1, 1, 1);
    o.shell.rotation.y += dt * 7;
  } else if (mood === "frantic") {
    o.group.scale.set(1, 1, 1);
    o.shell.rotation.y += dt * 1.4;
  } else {
    o.group.scale.set(1, 1, 1);
    o.shell.rotation.y *= 0.85;
  }

  if (mood === "meltdown") {
    o.shellMat.emissive.set(0xc62828);
    o.shellMat.emissiveIntensity = 0.9 + pulse * 0.35;
  } else {
    o.shellMat.emissive.copy(o.tint);
    o.shellMat.emissiveIntensity = THREE.MathUtils.lerp(doze ? 0.12 : 0.25, 0.6 + pulse * 0.35, a);
  }
  o.shellMat.opacity = THREE.MathUtils.lerp(doze ? 0.24 : 0.32, 0.42, a);

  _tmpM.makeTranslation(px, py, pz);
  glowShell.setMatrixAt(i, _tmpM);
  if (mood === "meltdown") {
    glowShell.setColorAt(i, _tmpC.set(0xc62828).multiplyScalar(0.45 + pulse * 0.15));
  } else {
    glowShell.setColorAt(i, _tmpC.copy(o.tint).multiplyScalar(THREE.MathUtils.lerp(0.05, 0.12 + pulse * 0.07, a)));
  }

  o.ring.visible = a > 0.02;
  if (o.ring.visible) {
    o.ringMat.opacity = 0.55 * a;
    o.ring.rotation.z = t * 0.9 + ph;
    o.ring.rotation.y = Math.sin(t * 0.4 + ph) * 0.25;
  }

  const base = i * N_SPARKS * 3;
  const sa = 0.85 * a;
  for (let k = 0; k < N_SPARKS; k++) {
    const j = base + k * 3;
    if (sa < 0.01) { sparkCol[j] = sparkCol[j + 1] = sparkCol[j + 2] = 0; continue; }
    const ang = t * (0.6 + k * 0.07) + ph + (k / N_SPARKS) * Math.PI * 2;
    const r = ORB_R * (1.35 + 0.12 * Math.sin(t * 1.3 + k));
    sparkPos[j] = px + Math.cos(ang) * r;
    sparkPos[j + 1] = py + Math.sin(t * 0.8 + k * 1.7 + ph) * ORB_R * 0.7;
    sparkPos[j + 2] = pz + Math.sin(ang) * r;
    sparkCol[j] = o.tint.r * sa; sparkCol[j + 1] = o.tint.g * sa; sparkCol[j + 2] = o.tint.b * sa;
  }

  // typing ripple on the keyboard when a busy bot is actually at its desk
  if (st.kbGlow && st.active && !doze && st.nowPos.distanceToSquared(st.orbBase) < 0.16) {
    const k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 9 + ph));
    const [batch, idx, mult] = st.kbGlow;
    batch.setColor(idx, _tmpC.copy(o.tint).multiplyScalar(mult * k));
    if (st.msGlow && (t * 6 + ph) % 1.8 < 0.12) {
      const [mb, mi, mm] = st.msGlow;
      mb.setColor(mi, _tmpC.copy(o.tint).multiplyScalar(mm * 1.3));
    }
  }

  if (st.screenMesh && st.active) {
    const flick = 0.92 + 0.08 * Math.sin(t * 3.1 + ph);
    st.screenMesh.material.color.setScalar(flick);
  }
}

// ---------- work screens (canvas, redrawn only when the top doing text changes) ----------
const SCR_W = 256, SCR_H = 160;

function wrapLines(g, text, maxW, maxLines) {
  const words = String(text).replace(/\s+/g, " ").trim().split(" ");
  const lines = [];
  let cur = "";
  for (let w of words) {
    while (g.measureText(w).width > maxW) { // hard-break very long tokens
      let k = w.length - 1;
      while (k > 1 && g.measureText(w.slice(0, k)).width > maxW) k--;
      if (cur) { lines.push(cur); cur = ""; }
      lines.push(w.slice(0, k));
      w = w.slice(k);
    }
    const test = cur ? cur + " " + w : w;
    if (g.measureText(test).width <= maxW) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && g.measureText(last + "…").width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = last + "…";
  }
  return lines;
}

function chrome(g, W, H, title, accent, bg = "#0e1117") {
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = "#1b2029"; g.fillRect(0, 0, W, 17);
  [["#e8685a", 9], ["#e6b84a", 19], ["#5fbf6a", 29]].forEach(([c, x]) => {
    g.fillStyle = c; g.beginPath(); g.arc(x, 8.5, 3, 0, Math.PI * 2); g.fill();
  });
  g.fillStyle = "#a3abba"; g.font = `600 9px ${SANS}`; g.textBaseline = "middle"; g.textAlign = "left";
  g.fillText(title, 40, 9);
  g.fillStyle = accent; g.globalAlpha = 0.85; g.fillRect(0, 17, W, 1.5); g.globalAlpha = 1;
  g.textBaseline = "alphabetic";
}

function drawDoing(g, W, H, name, text, accent) {
  chrome(g, W, H, `${name.toLowerCase().replace(/[^a-z0-9]+/g, "")} — doing.md`, accent);
  g.fillStyle = "#12161e"; g.fillRect(0, 18.5, 22, H - 32);
  g.font = `10.5px ${MONO}`;
  const lines = wrapLines(g, text, W - 34, 8);
  const step = 13;
  let y = 33;
  const rows = [["# Doing", accent, true], ...lines.map((l) => [l, "#ebe6dd", false])];
  rows.forEach(([txt, col, bold], i) => {
    g.fillStyle = "#4c5566"; g.font = `9px ${MONO}`; g.textAlign = "right";
    g.fillText(String(i + 1), 17, y);
    g.textAlign = "left";
    g.font = `${bold ? "700 " : ""}10.5px ${MONO}`;
    g.fillStyle = col;
    g.fillText(txt, 28, y);
    if (i === rows.length - 1) {
      const w = g.measureText(txt).width;
      g.fillStyle = accent; g.fillRect(29 + w + 2, y - 9, 6, 11);
    }
    y += step;
  });
  const r = mulberry(hashStr(text));
  let n = rows.length + 1;
  while (y < H - 18) {
    g.fillStyle = "#4c5566"; g.font = `9px ${MONO}`; g.textAlign = "right"; g.fillText(String(n++), 17, y);
    let x = 28 + (r() < 0.5 ? 0 : 12);
    const parts = 1 + ((r() * 3) | 0);
    for (let p = 0; p < parts; p++) {
      const w = 14 + r() * 48;
      g.fillStyle = ["#3d4a5e", "#4a3d5e", "#2f4f4a"][(r() * 3) | 0];
      g.fillRect(x, y - 7, w, 6);
      x += w + 6;
    }
    y += step;
  }
  g.textAlign = "left";
  g.fillStyle = "#161b24"; g.fillRect(0, H - 14, W, 14);
  g.fillStyle = accent; g.beginPath(); g.arc(9, H - 7, 3, 0, Math.PI * 2); g.fill();
  g.font = `600 8.5px ${SANS}`; g.fillStyle = "#c9ced8"; g.fillText("working", 16, H - 4);
  g.fillStyle = "#6a7384"; g.textAlign = "right"; g.fillText(`Ln ${lines.length + 1}  UTF-8`, W - 6, H - 4);
  g.textAlign = "left";
}

const IDLE = {
  trading(g, W, H, a, r) {
    chrome(g, W, H, "Markets", a);
    g.strokeStyle = "rgba(255,255,255,.06)"; g.lineWidth = 1;
    for (let y = 36; y < H - 8; y += 22) { g.beginPath(); g.moveTo(8, y); g.lineTo(W - 8, y); g.stroke(); }
    const pts = []; let v = 0.5;
    for (let x = 10; x <= W - 10; x += 8) { v = Math.min(0.92, Math.max(0.1, v + (r() - 0.45) * 0.14)); pts.push([x, 30 + (1 - v) * (H - 46)]); }
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.lineTo(W - 10, H - 10); g.lineTo(10, H - 10); g.closePath();
    g.fillStyle = "rgba(95, 200, 140, .14)"; g.fill();
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = "#5fd08c"; g.lineWidth = 2; g.stroke();
    g.font = `700 10px ${MONO}`; g.fillStyle = "#5fd08c"; g.fillText("▲ +0.8%", 10, 32);
  },
  investment(g, W, H, a, r) {
    chrome(g, W, H, "Portfolio", a);
    const cols = ["#6aa8e8", "#e8b26a", "#7fc8a0", "#c88ae0", "#e07a6a"];
    const bw = 26;
    for (let i = 0; i < 5; i++) {
      const h = 24 + r() * 70;
      g.fillStyle = cols[i]; g.fillRect(18 + i * (bw + 10), H - 14 - h, bw, h);
    }
    g.beginPath(); let v = 0.3;
    for (let x = 12; x <= W - 12; x += 10) { v += r() * 0.05; const y = H - 20 - v * 110; x > 12 ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.strokeStyle = "#f2efe9"; g.lineWidth = 1.5; g.stroke();
    g.font = `600 9px ${SANS}`; g.fillStyle = "#a3abba"; g.fillText("Allocation · long term", 12, 32);
  },
  steam(g, W, H, a, r) {
    chrome(g, W, H, "Library", a, "#151c26");
    const cols = ["#3a6ea8", "#a84a3a", "#4a8a5a", "#8a5aa8", "#c8963a", "#3a8a8a", "#a83a6e", "#5a6aa8"];
    for (let i = 0; i < 8; i++) {
      const x = 12 + (i % 4) * 60, y = 26 + Math.floor(i / 4) * 64;
      g.fillStyle = cols[(i + ((r() * 8) | 0)) % 8]; g.fillRect(x, y, 50, 52);
      g.fillStyle = "rgba(255,255,255,.75)";
      g.beginPath(); g.arc(x + 25, y + 22, 9 + r() * 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(x, y + 42, 50, 10);
      g.fillStyle = "#e8e8e8"; g.fillRect(x + 4, y + 45.5, 20 + r() * 20, 3);
    }
  },
  arts(g, W, H, a, r) {
    chrome(g, W, H, "Canvas", a, "#2a2a30");
    g.fillStyle = "#f3eee4"; g.fillRect(28, 24, W - 40, H - 34);
    const cols = ["#e07a5f", "#3d6e9e", "#f2cc5f", "#81b29a", "#9a5fa8"];
    g.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = cols[i % 5]; g.lineWidth = 4 + r() * 8; g.globalAlpha = 0.85;
      g.beginPath();
      g.moveTo(36 + r() * 180, 32 + r() * 100);
      g.bezierCurveTo(36 + r() * 180, 32 + r() * 100, 36 + r() * 180, 32 + r() * 100, 36 + r() * 180, 32 + r() * 100);
      g.stroke();
    }
    g.globalAlpha = 1;
    cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(6, 26 + i * 22, 16, 16); });
  },
  housing(g, W, H, a, r) {
    chrome(g, W, H, "Floor plan", a, "#0f2236");
    g.strokeStyle = "#cfe3ff"; g.lineWidth = 2;
    g.strokeRect(12, 28, 150, 120);
    g.beginPath(); g.moveTo(82, 28); g.lineTo(82, 98); g.moveTo(12, 98); g.lineTo(122, 98); g.moveTo(122, 98); g.lineTo(122, 148); g.stroke();
    g.lineWidth = 1; g.strokeStyle = "rgba(207,227,255,.5)";
    g.beginPath(); g.arc(82, 80, 16, -Math.PI / 2, 0); g.stroke();
    g.font = `8px ${SANS}`; g.fillStyle = "#9fc0e8"; g.fillText("living", 30, 66); g.fillText("bed", 104, 60); g.fillText("kitchen", 40, 126);
    const items = ["viewing", "budget", "move date", "utilities"];
    items.forEach((t, i) => {
      const y = 40 + i * 24;
      g.strokeStyle = "#cfe3ff"; g.strokeRect(174, y - 8, 9, 9);
      if (i < 2) { g.strokeStyle = "#7fe0a0"; g.beginPath(); g.moveTo(175, y - 4); g.lineTo(178, y); g.lineTo(184, y - 9); g.stroke(); }
      g.fillStyle = "#cfe3ff"; g.font = `9px ${SANS}`; g.fillText(t, 188, y);
    });
  },
  tech(g, W, H, a) {
    chrome(g, W, H, "terminal", a, "#07090c");
    g.font = `10px ${MONO}`;
    const ln = [["$ uptime", "#9fe6a0"], ["  load average: 0.12 0.08", "#7d8796"], ["$ git status", "#9fe6a0"],
      ["  nothing to commit", "#7d8796"], ["$ ./check-phone.sh", "#9fe6a0"], ["  storage ok · cache cleared", "#7d8796"], ["$ ", "#9fe6a0"]];
    ln.forEach(([t, c], i) => { g.fillStyle = c; g.fillText(t, 8, 32 + i * 15); });
    g.fillStyle = "#9fe6a0"; g.fillRect(22, 32 + 6 * 15 - 9, 6, 11);
  },
  optimizer(g, W, H, a) {
    chrome(g, W, H, "Usage", a);
    const cx = 128, cy = 118, R = 62;
    g.lineWidth = 14; g.lineCap = "butt";
    [["#5fd08c", Math.PI, Math.PI * 1.45], ["#e6b84a", Math.PI * 1.45, Math.PI * 1.75], ["#e8685a", Math.PI * 1.75, Math.PI * 2]].forEach(([c, s, e]) => {
      g.strokeStyle = c; g.beginPath(); g.arc(cx, cy, R, s, e); g.stroke();
    });
    const v = 0.42, ang = Math.PI + v * Math.PI;
    g.strokeStyle = "#f2efe9"; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(ang) * (R - 8), cy + Math.sin(ang) * (R - 8)); g.stroke();
    g.fillStyle = "#f2efe9"; g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
    g.font = `700 16px ${SANS}`; g.textAlign = "center"; g.fillText("42%", cx, cy + 26 > H - 4 ? H - 6 : cy + 22); g.textAlign = "left";
    g.font = `600 9px ${SANS}`; g.fillStyle = "#a3abba"; g.fillText("weekly budget", 10, 32);
  },
  help(g, W, H, a, r) {
    chrome(g, W, H, "Chat", a);
    let y = 28;
    for (let i = 0; i < 5 && y < H - 22; i++) {
      const right = i % 2 === 1;
      const w = 70 + r() * 90, h = 16 + ((r() * 2) | 0) * 10;
      const x = right ? W - 10 - w : 10;
      g.fillStyle = right ? a : "#2a303c"; g.globalAlpha = right ? 0.85 : 1;
      g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 7) : g.rect(x, y, w, h); g.fill();
      g.globalAlpha = 1;
      g.fillStyle = right ? "rgba(10,12,16,.55)" : "rgba(255,255,255,.35)";
      for (let k = 0; k < h / 10 - 0.5; k++) g.fillRect(x + 7, y + 6 + k * 10, w - 14 - r() * 20, 3.5);
      y += h + 7;
    }
  },
  command(g, W, H, a) {
    chrome(g, W, H, "Crew board", a);
    g.font = `9.5px ${SANS}`;
    STATIONS.filter((s) => s.id !== "command").forEach((s, i) => {
      const col = i < 5 ? 0 : 1, row = i % 5;
      const x = 12 + col * 122, y = 36 + row * 23;
      const on = stations[s.id] && stations[s.id].active;
      g.fillStyle = on ? "#5fd08c" : "#4c5566"; g.beginPath(); g.arc(x + 4, y - 3, 3.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#d6d2ca"; g.fillText(s.id[0].toUpperCase() + s.id.slice(1), x + 13, y);
    });
  },
  vela(g, W, H, a, r) {
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, "#3a5fbf"); grd.addColorStop(1, "#8ac0f0");
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(255,255,255,.8)";
    for (let i = 0; i < 3; i++) { const x = 20 + r() * 200, y = 16 + r() * 30; g.fillRect(x, y, 34, 8); g.fillRect(x + 8, y - 6, 18, 6); }
    g.fillStyle = "#5a3a22"; g.fillRect(0, H - 22, W, 22);
    g.fillStyle = "#4caf50"; g.fillRect(0, H - 26, W, 6);
    g.fillStyle = "#c8863a"; g.fillRect(140, 88, 60, 10); g.fillRect(60, 64, 44, 10);
    g.fillStyle = "#ffd54a";
    [[150, 76], [170, 76], [72, 52], [90, 52]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = a; g.fillRect(36, H - 42, 14, 16);
    g.fillStyle = "#fff"; g.fillRect(44, H - 38, 3, 3);
    g.font = `700 11px ${MONO}`; g.fillStyle = "#fff"; g.fillText("★ 12", 8, 16);
  },
};

function updateScreen(st) {
  const bot = st.bot;
  const top = (bot && bot.doing && bot.doing[0] && bot.doing[0].text) || "";
  let k = (top ? "d:" + top : "idle") + "|" + st.tintHex;
  if (!top && st.id === "command") k += "|" + STATIONS.map((s) => (stations[s.id] && stations[s.id].active ? 1 : 0)).join("");
  if (k === st.screenKey) return;
  st.screenKey = k;
  const g = st.screenCanvas.getContext("2d");
  g.save();
  if (top) drawDoing(g, SCR_W, SCR_H, (bot && bot.name) || st.id, top, st.tintHex);
  else (IDLE[st.id] || IDLE.tech)(g, SCR_W, SCR_H, st.tintHex, mulberry(hashStr(st.id)));
  g.restore();
  st.screenTex.needsUpdate = true;
}

function drawMiniChart(c) {
  const g = c.getContext("2d"), W = c.width, H = c.height, r = mulberry(5);
  g.fillStyle = "#0e1117"; g.fillRect(0, 0, W, H);
  let o = 40;
  for (let i = 0; i < 14; i++) {
    const cl = o + (r() - 0.48) * 14, hi = Math.max(o, cl) + r() * 5, lo = Math.min(o, cl) - r() * 5;
    const x = 6 + i * 8.5, up = cl >= o;
    g.fillStyle = up ? "#5fd08c" : "#e8685a";
    g.fillRect(x + 2.5, H - hi, 1, hi - lo);
    g.fillRect(x, H - Math.max(o, cl), 6, Math.max(1.5, Math.abs(cl - o)));
    o = cl;
  }
  g.font = `700 9px ${MONO}`; g.fillStyle = "#a3abba"; g.fillText("1D", 4, 11);
}

// ---------- desks ----------
const stations = {};
const _q = new THREE.Quaternion();

// per-desk personal props, built from shared instanced primitives (desk-local frame `f`)
const PROPS = {
  steam(f) {
    B.box.add(f, 0x2a2d36, 0, 0.016, 0, 0.15, 0.026, 0.065, 0.3);
    const g = f.clone().multiply(M(0, 0, 0, 1, 1, 1, 0.3));
    B.sph.add(g, 0x2a2d36, -0.065, 0.016, 0.02, 0.05, 0.03, 0.075);
    B.sph.add(g, 0x2a2d36, 0.065, 0.016, 0.02, 0.05, 0.03, 0.075);
    [[0.04, -0.008, 0xe8685a], [0.052, 0.004, 0x5fbf6a], [0.028, 0.004, 0x5f8ae8], [0.04, 0.016, 0xe6b84a]].forEach(([x, z, c]) =>
      B.gsph.add(g, c, x, 0.031, z, 0.011, 0.006, 0.011));
    B.box.add(g, 0x15171c, -0.04, 0.03, 0.004, 0.03, 0.004, 0.01);
    B.box.add(g, 0x15171c, -0.04, 0.03, 0.004, 0.01, 0.004, 0.03);
  },
  arts(f) {
    B.box.add(f, 0x7a2e2e, 0.02, 0.004, 0.05, 0.215, 0.008, 0.155, 0.25);
    B.box.add(f, C.cream, 0.02, 0.011, 0.05, 0.205, 0.008, 0.148, 0.25);
    B.box.add(f, 0x3a3028, 0.0, 0.0155, 0.04, 0.12, 0.001, 0.004, 0.25);
    B.cyl.add(f, 0xc0603a, -0.02, 0.045, -0.12, 0.07, 0.09, 0.07);
    [[-0.035, 0.12, 0xe6b84a], [-0.01, -0.1, 0x3d6e9e], [-0.02, 0.0, 0xe07aa0]].forEach(([dx, rz, c]) =>
      B.box.add(f, c, dx, 0.12, -0.12, 0.008, 0.15, 0.008, 0, 0, rz));
  },
  trading(f, st) {
    const g = f.clone().multiply(M(0, 0, -0.06, 1, 1, 1, 0.5));
    B.box.add(g, 0x8a8782, 0, 0.005, 0, 0.12, 0.01, 0.08);
    B.box.add(g, 0x8a8782, 0, 0.07, -0.01, 0.03, 0.12, 0.02);
    B.box.add(g, C.black, 0, 0.22, 0, 0.3, 0.2, 0.02);
    const c = makeCanvas(128, 80);
    drawMiniChart(c);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.175), new THREE.MeshBasicMaterial({ map: canvasTex(c), toneMapped: false }));
    m.matrixAutoUpdate = false;
    m.matrix.copy(g).multiply(M(0, 0.22, 0.0115));
    scene.add(m);
    st.miniScreen = m;
  },
  investment(f) {
    B.cyl.add(f, 0x9fbcc4, 0.02, 0.06, -0.02, 0.09, 0.12, 0.09);
    B.cyl.add(f, 0xa07a3a, 0.02, 0.127, -0.02, 0.095, 0.015, 0.095);
    [[0.1, 0.02, 0.02], [0.1, 0.07, 0.035], [0.075, 0.12, 0.05]].forEach(([x, z, h]) => B.cyl.add(f, 0xd4a23a, x, h / 2, z, 0.035, h, 0.035));
    B.pot.add(f, 0xc9b49a, -0.07, 0.03, 0.06, 0.06, 0.06, 0.06);
    B.ico.add(f, 0x4a7a46, -0.07, 0.09, 0.06, 0.08, 0.09, 0.08, 0.5);
  },
  housing(f) {
    B.box.add(f, 0x4d6a3a, 0, 0.005, 0, 0.18, 0.01, 0.15, 0.2);
    B.box.add(f, 0xe6d6bc, 0, 0.055, 0, 0.12, 0.09, 0.1, 0.2);
    B.pyr.add(f, 0xa5543a, 0, 0.135, 0, 0.15, 0.07, 0.13, 0.2);
    const g = f.clone().multiply(M(0, 0, 0, 1, 1, 1, 0.2));
    B.box.add(g, 0x3a2a1d, -0.02, 0.03, 0.051, 0.025, 0.04, 0.004);
    B.gbox.add(g, 0xffd27a, 0.03, 0.065, 0.051, 0.025, 0.022, 0.004);
  },
  tech(f) {
    B.box.add(f, 0x1c1f26, 0, 0.11, -0.03, 0.12, 0.22, 0.2, 0.1);
    const g = f.clone().multiply(M(0, 0, -0.03, 1, 1, 1, 0.1));
    for (let i = 0; i < 4; i++) B.box.add(g, 0x2c313b, -0.01, 0.05 + i * 0.035, 0.101, 0.08, 0.012, 0.003);
    [0x5fe08c, 0x5fe08c, 0x5f9ae8, 0xe6b84a].forEach((c, i) => B.gbox.add(g, c, 0.042, 0.05 + i * 0.035, 0.102, 0.01, 0.01, 0.003));
  },
  help(f) {
    B.cyl.add(f, 0x4f8a8b, 0, 0.045, 0, 0.08, 0.09, 0.08);
    B.cyl.add(f, 0x3a2416, 0, 0.088, 0, 0.068, 0.004, 0.068);
    B.box.add(f, 0x4f8a8b, 0.048, 0.048, 0, 0.016, 0.05, 0.016);
    B.box.add(f, 0xe6b84a, -0.02, 0.003, 0.11, 0.08, 0.004, 0.08, 0.3);
  },
  optimizer(f) {
    B.cyl.add(f, C.wood, 0, 0.006, 0, 0.1, 0.012, 0.1);
    B.cyl.add(f, C.wood, 0, 0.174, 0, 0.1, 0.012, 0.1);
    B.cone.add(f, 0xd8b26a, 0, 0.052, 0, 0.078, 0.08, 0.078);
    B.cone.add(f, 0xe8dcc4, 0, 0.128, 0, 0.078, 0.08, 0.078, 0, Math.PI);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      B.cyl.add(f, C.woodDark, Math.cos(a) * 0.045, 0.09, Math.sin(a) * 0.045, 0.008, 0.16, 0.008);
    }
  },
  command(f, st) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 5, 12, Math.PI), new THREE.MeshLambertMaterial({ color: 0x23262e }));
    band.matrixAutoUpdate = false;
    band.matrix.copy(f).multiply(M(0, 0.035, 0, 1, 1, 1, 0.4));
    scene.add(band);
    const g = f.clone().multiply(M(0, 0, 0, 1, 1, 1, 0.4));
    B.cyl.add(g, 0x23262e, -0.07, 0.03, 0, 0.065, 0.03, 0.065, 0, 0, Math.PI / 2);
    B.cyl.add(g, 0x23262e, 0.07, 0.03, 0, 0.065, 0.03, 0.065, 0, 0, Math.PI / 2);
    B.box.add(g, 0x15171c, -0.06, 0.02, 0.05, 0.006, 0.006, 0.08, 0.3);
    st.glowRefs.push([B.gcyl, B.gcyl.add(g, 0xffffff, 0.087, 0.03, 0, 0.05, 0.004, 0.05, 0, 0, Math.PI / 2), 0.9]);
  },
  vela(f, st) {
    const g = f.clone().multiply(M(0, 0, 0, 1, 1, 1, -0.3));
    B.box.add(g, 0xe9e4dc, 0, 0.01, 0, 0.14, 0.018, 0.07);
    st.glowRefs.push([B.gbox, B.gbox.add(g, 0xffffff, 0, 0.0195, 0, 0.06, 0.003, 0.042), 0.9]);
    B.box.add(g, 0x3a3d45, -0.047, 0.0195, 0, 0.018, 0.003, 0.006);
    B.box.add(g, 0x3a3d45, -0.047, 0.0195, 0, 0.006, 0.003, 0.018);
    B.gsph.add(g, 0xe8685a, 0.045, 0.02, -0.008, 0.012, 0.006, 0.012);
    B.gsph.add(g, 0x5f8ae8, 0.055, 0.02, 0.008, 0.012, 0.006, 0.012);
  },
};

function makeDesk(spec) {
  const deskM = M(spec.x, 0, spec.z, 1, 1, 1, spec.rot);
  const root = new THREE.Group();
  root.position.set(spec.x, 0, spec.z);
  root.rotation.y = spec.rot;
  root.updateMatrix();
  scene.add(root);

  const isLead = spec.id === "command";
  const deskW = isLead ? 1.7 : 1.35;
  const st = {
    id: spec.id, root, glowRefs: [], lampRefs: [], tintHex: "#" + FALLBACK_TINT.getHexString(),
    phase: Math.random() * Math.PI * 2, active: false, bot: null, screenKey: "",
  };

  // desk
  B.box.add(deskM, C.wood, 0, 0.74, 0, deskW, 0.06, 0.72);
  const legX = deskW / 2 - 0.06;
  for (const lx of [-legX, legX]) for (const lz of [-0.3, 0.3]) B.box.add(deskM, C.woodDark, lx, 0.36, lz, 0.06, 0.72, 0.06);
  B.box.add(deskM, C.woodDark, 0, 0.62, 0.02, deskW - 0.1, 0.08, 0.5);
  B.blob.add(deskM, 0, 0, 0.012, 0.15, deskW + 0.45, 1, 1.35);

  // chair
  const ch = deskM.clone().multiply(M(0, 0, 0.66));
  B.box.add(ch, C.chair, 0, 0.42, 0, 0.42, 0.06, 0.42);
  B.box.add(ch, C.chair, 0, 0.66, 0.18, 0.42, 0.46, 0.06);
  for (const [lx, lz] of [[-0.16, -0.14], [0.16, -0.14], [-0.16, 0.14], [0.16, 0.14]]) B.box.add(ch, C.black, lx, 0.21, lz, 0.05, 0.42, 0.05);
  B.blob.add(ch, 0, 0, 0.013, 0, 0.75, 1, 0.75); // contact shadow under the chair/orb

  // monitor (bezel + stand instanced; screen is a per-desk canvas)
  const mon = deskM.clone().multiply(M(0, 0.77, -0.18));
  B.box.add(mon, C.black, 0, 0.34, 0, 0.56, 0.40, 0.036);
  B.box.add(mon, C.metal, 0, 0.08, -0.01, 0.08, 0.16, 0.04);
  B.box.add(mon, C.metal, 0, 0.01, 0.02, 0.22, 0.02, 0.12);
  // Camera sees the monitor backs from the default angle. A tinted plate + logo
  // sit on the back (local -z) so they aren't a blank black slab.
  B.box.add(mon, 0x16181e, 0, 0.34, -0.022, 0.38, 0.20, 0.008);
  st.glowRefs.push([B.gbox, B.gbox.add(mon, 0xffffff, 0, 0.352, -0.027, 0.11, 0.04, 0.004), 0.75]);
  st.glowRefs.push([B.gbox, B.gbox.add(mon, 0xffffff, 0, 0.322, -0.027, 0.20, 0.007, 0.003), 0.4]);
  st.screenCanvas = makeCanvas(SCR_W, SCR_H);
  st.screenTex = canvasTex(st.screenCanvas);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), new THREE.MeshBasicMaterial({ map: st.screenTex, toneMapped: false }));
  // Default plane normal is +Z, which faces the orb/chair (local +z). Sit just
  // in front of the bezel on that side. Keyboard is already between them.
  screen.position.set(0, 0.77 + 0.34, -0.18 + 0.026);
  root.add(screen);
  st.screenMesh = screen;

  // keyboard: dark base, tinted backlight plate showing between the keycaps
  const kb = deskM.clone().multiply(M(0, 0.77, 0.11, 1, 1, 1, 0, 0.06));
  B.box.add(kb, C.kbBase, 0, 0.008, 0, 0.44, 0.016, 0.155);
  st.glowRefs.push([B.gbox, B.gbox.add(kb, 0xffffff, 0, 0.0168, 0, 0.428, 0.002, 0.145), 1.0]);
  st.kbGlow = st.glowRefs[st.glowRefs.length - 1];
  B.keys.add(kb, C.keycap, 0, 0.0172, 0);

  // mouse + pad
  B.box.add(deskM, 0x1c1e24, 0.33, 0.772, 0.12, 0.2, 0.004, 0.17);
  B.sph.add(deskM, 0x2a2d35, 0.33, 0.785, 0.125, 0.058, 0.028, 0.092);
  st.glowRefs.push([B.gbox, B.gbox.add(deskM, 0xffffff, 0.33, 0.7985, 0.105, 0.005, 0.002, 0.026), 1.0]);
  st.msGlow = st.glowRefs[st.glowRefs.length - 1];

  // desk lamp (emissive shade + additive pool on the desk, no light)
  const lx = deskW / 2 - 0.15;
  B.cyl.add(deskM, C.metal, lx, 0.78, -0.22, 0.1, 0.02, 0.1);
  B.cyl.add(deskM, C.metal, lx, 0.97, -0.22, 0.02, 0.38, 0.02);
  B.box.add(deskM, C.metal, lx, 1.155, -0.17, 0.018, 0.018, 0.11);
  st.lampRefs.push([B.gcone, B.gcone.add(deskM, 0xffffff, lx, 1.13, -0.11, 0.17, 0.1, 0.17, 0, -0.45), 0xffd6a0]);
  st.lampRefs.push([B.gsph, B.gsph.add(deskM, 0xffffff, lx, 1.095, -0.1, 0.045, 0.045, 0.045), 0xfff1d8]);
  st.lampRefs.push([B.pool, B.pool.add(deskM, 0xffffff, lx - 0.1, 0.773, 0.0, 0.6, 1, 0.6), new THREE.Color(0xffb870).multiplyScalar(0.4)]);

  // personal touch on the other side of the desk
  const propF = deskM.clone().multiply(M(-(deskW / 2 - 0.2), 0.77, -0.04));
  (PROPS[spec.id] || (() => {}))(propF, st);

  // floating orb over the chair
  st.orb = makeOrb(st);
  st.orbBase = new THREE.Vector3(0, ORB_Y, ORB_Z).applyMatrix4(deskM);
  st.orb.group.position.copy(st.orbBase);
  scene.add(st.orb.group);
  st.nowPos = st.orbBase.clone();
  st.act = null;
  root.getWorldQuaternion(_q);
  st.invRootQuat = _q.clone().invert();

  // compact name tag (task text lives on the crew board)
  const tag = document.createElement("div");
  tag.className = "tag idle" + (BACK_ROW.has(spec.id) ? " back" : "");
  tag.innerHTML = `<div class="nametag"><span class="dot"></span><span class="name"></span><span class="usage" hidden></span></div><div class="stem"></div>`;
  const label = new CSS2DObject(tag);
  label.center.set(0.5, 1);
  label.position.set(LABEL_X[spec.id] || 0, 0.5, 0);
  st.orb.group.add(label);
  Object.assign(st, {
    tag, label,
    stem: tag.querySelector(".stem"), stemKey: "",
    nameEl: tag.querySelector(".name"),
    usageEl: tag.querySelector(".usage"),
    labelWorld: new THREE.Vector3(),
  });
  stations[spec.id] = st;
  return st;
}

function applyDeskGlow(st) {
  const k = st.active ? 1 : 0.45;
  for (const [batch, i, mult] of st.glowRefs) batch.setColor(i, _tmpC.copy(st.orb.tint).multiplyScalar(mult * k));
  const lk = st.active ? 1 : 0.5;
  for (const [batch, i, col] of st.lampRefs) batch.setColor(i, _tmpC.set(col).multiplyScalar(lk));
}

STATIONS.forEach((s) => makeDesk(s));
for (const b of Object.values(B)) b.build();
scene.updateMatrixWorld(true);
const stList = Object.values(stations);
for (const st of stList) {
  applyDeskGlow(st);
  updateScreen(st);
  st.label.position.set(LABEL_X[st.id] || 0, 0.5, 0);
  st.doneKey = "";
  st.busySince = 0;
  st.wantCoffee = false;
  st.lastSig = "";
}

// ---------- state / HUD ----------
function fmtTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ }) + " ET";
}

function clipText(s, n) {
  s = (s || "").trim();
  if (s.length <= n) return s;
  return s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";
}

function bubbleText(bot) {
  const top = (bot.doing && bot.doing[0]) || (bot.waiting && bot.waiting[0]);
  if (top) return (bot.status && bot.status !== "idle") ? bot.status : clipText(top.text, 90);
  return (bot.status && bot.status !== "idle") ? bot.status : "idle";
}

function applyBot(bot) {
  const st = stations[bot.id];
  if (!st) return;
  const wasActive = st.active;
  st.bot = bot;
  st.active = !!bot.active;
  if (st.nameEl.textContent !== bot.name) st.nameEl.textContent = bot.name;
  const hasDoing = !!(bot.doing && bot.doing.length);
  const hasWait = !!(bot.waiting && bot.waiting.length);
  st.tag.classList.toggle("idle", !hasDoing && !hasWait);
  st.tag.classList.toggle("busy", hasDoing);
  st.tag.classList.toggle("wait", !hasDoing && hasWait);
  if (wasActive !== st.active || !st.glowInit) { st.glowInit = true; applyDeskGlow(st); }
  if (st.active && !st.busySince) st.busySince = performance.now() / 1000;
  if (!st.active) st.busySince = 0;
  updateScreen(st);
  const nextDone = ((bot.done || []).map((d) => d.text || "")).join("\0");
  if (st.doneKey && nextDone !== st.doneKey) {
    const prev = new Set(st.doneKey.split("\0"));
    const added = (bot.done || []).find((d) => d.text && !prev.has(d.text));
    if (added) {
      burstDone(st);
      st.wantCoffee = true;
      enqueueAct({ kind: "coffee", from: st.id, to: "crew", reason: "coffee after finishing", snippet: added.text });
      enqueueAct({ kind: "board", from: st.id, to: "crew", reason: "moving a card to Done today", snippet: added.text });
      nudgeChat();
    }
  }
  st.doneKey = nextDone;
  const sig = ((bot.doing || []).map((d) => d.text).join("|")) + "/" + ((bot.waiting || []).map((d) => d.text).join("|"));
  if (st.lastSig && st.lastSig !== sig) {
    const row = (bot.doing && bot.doing[0]) || (bot.waiting && bot.waiting[0]);
    enqueueAct({ kind: "board", from: st.id, to: "crew", reason: "moving a card", snippet: row && row.text });
    nudgeChat();
  }
  st.lastSig = sig;
  if (st._status && bot.status && bot.status !== st._status) {
    enqueueAct({ kind: "board", from: st.id, to: "crew", reason: "status changed", snippet: bot.status });
    nudgeChat();
  }
  st._status = bot.status || "";
  if (panelId === bot.id) renderPanel(bot);
}

// ---------- detail panel ----------
const panel = document.getElementById("panel");
const scrim = document.getElementById("scrim");
const panelBody = panel.querySelector(".pbody");
let panelId = null;

function fmtWhen(iso) {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("en-US", { timeZone: TZ });
  const today = new Date().toLocaleDateString("en-US", { timeZone: TZ });
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: TZ });
  const hm = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  if (hm === "12:00 AM") return day === today ? "Today" : date; // date-only source rows
  return day === today ? hm : `${date}, ${hm}`;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function section(title, items, row) {
  const sec = el("section", "psec");
  const h = el("h3", null, title);
  if (items.length) h.appendChild(el("span", "pcount", String(items.length)));
  sec.appendChild(h);
  if (!items.length) {
    sec.appendChild(el("p", "pnone", "None"));
    return sec;
  }
  const ul = el("ul", "plist");
  for (const it of items) {
    const li = el("li");
    li.appendChild(el("div", "pt", it.text || ""));
    const meta = row(it).filter(Boolean);
    if (meta.length) {
      const m = el("div", "pmeta");
      for (const [cls, txt] of meta) m.appendChild(el("span", cls, txt));
      li.appendChild(m);
    }
    ul.appendChild(li);
  }
  sec.appendChild(ul);
  return sec;
}

function dueChip(t) {
  if (t.due_text) return ["due", "Due " + t.due_text];
  if (t.due) return ["due", "Due " + fmtWhen(t.due)];
  return null;
}

function renderPanel(bot) {
  panel.querySelector(".pname").textContent = bot.name;
  panel.querySelector(".plane").textContent = bot.lane || "";
  const img = panel.querySelector(".pava img");
  const mono = panel.querySelector(".pava span");
  mono.textContent = (bot.name || "?").slice(0, 1);
  img.onload = () => { img.hidden = false; mono.hidden = true; };
  img.onerror = () => { img.hidden = true; mono.hidden = false; };
  if (!img.src.endsWith(bot.avatar)) img.src = bot.avatar;
  panel.classList.toggle("active", !!bot.active);
  fillPanelUsage(bot.id);

  const doing = bot.doing || [], waiting = bot.waiting || [], done = bot.done || [], notes = bot.notes || [];
  const frag = document.createDocumentFragment();
  if (!doing.length && !waiting.length) {
    frag.appendChild(el("p", "pidle", (bot.status && bot.status !== "idle") ? bot.status : "Idle"));
  }
  frag.appendChild(section("Doing", doing, (t) => [dueChip(t), t.updated && ["when", fmtWhen(t.updated)]]));
  frag.appendChild(section("Waiting on", waiting, (t) => [
    t.reason && ["reason", t.reason === "due" ? "not due yet" : t.reason], dueChip(t), t.updated && ["when", fmtWhen(t.updated)],
  ]));
  frag.appendChild(section("Done", done, (t) => [t.time && ["when", fmtWhen(t.time)]]));
  if (notes.length) frag.appendChild(section("Notes", notes, (t) => [t.time && ["when", fmtWhen(t.time)]]));
  panelBody.replaceChildren(frag);
}

function openPanel(id) {
  const st = stations[id];
  if (!st || !st.bot) return;
  closeChat();
  closeBoard();
  const switching = panelId && panelId !== id;
  panelId = id;
  renderPanel(st.bot);
  if (switching) panelBody.scrollTop = 0;
  panel.hidden = false;
  panel.classList.remove("tall");
  requestAnimationFrame(() => { panel.classList.add("open"); syncSheetLock(); });
}

function closePanel() {
  if (panel.hidden && !panelId) return;
  panelId = null;
  panel.classList.remove("open", "tall");
  setTimeout(() => { if (!panelId) { panel.hidden = true; syncSheetLock(); } }, 260);
  syncSheetLock();
}

panel.querySelector(".pclose").addEventListener("click", closePanel);
scrim.addEventListener("click", closeAllSheets);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAllSheets(); });

for (const st of Object.values(stations)) {
  st.tag.addEventListener("click", (e) => { e.stopPropagation(); openPanel(st.id); });
}

// orb picking: click (not drag) opens; hover shows a pointer
const raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
function pickOrb(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  _ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(_ndc, camera);
  const hit = raycaster.intersectObjects(orbHits, false)[0];
  return hit ? hit.object.userData.id : null;
}
function pickBoard(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  _ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(_ndc, camera);
  return !!raycaster.intersectObjects(boardHits, false)[0];
}
let downAt = null, lastTap = null;
renderer.domElement.addEventListener("pointerdown", (e) => {
  downAt = { x: e.clientX, y: e.clientY };
  noteInput();
});
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!downAt) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
  downAt = null;
  if (moved > 5) return;
  if (pickBoard(e)) {
    if (isPhoneSheet()) openBoard();
    else { flyToBoard(); openBoard(); }
    return;
  }
  const id = pickOrb(e);
  if (id) {
    const now = performance.now();
    if (lastTap && lastTap.id === id && now - lastTap.t < 420) flyToBot(id);
    lastTap = { id, t: now };
    openPanel(id);
  } else closeAllSheets();
});
let hoverPending = null;
renderer.domElement.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || e.buttons) return;
  if (hoverPending) { hoverPending = e; return; } // throttle picking to once per frame
  hoverPending = e;
  requestAnimationFrame(() => {
    const ev = hoverPending; hoverPending = null;
    renderer.domElement.style.cursor = pickOrb(ev) ? "pointer" : "";
  });
});
renderer.domElement.addEventListener("wheel", () => noteInput(), { passive: true });
controls.addEventListener("start", noteInput);

function fmtSnapshot(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ }) + " ET";
}

// One-shot load of the static usage snapshot (no server, no polling).
async function loadSnapshot() {
  try {
    const res = await fetch(asset("usage.json") + "?t=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    const usage = await res.json();
    for (const bot of ROSTER) applyBot(bot);
    if (stations.command) updateScreen(stations.command);
    applyUsage(usage);
    drawCrewBoard(true);
    ingestCrewEvents({ feed: [] });
    ingestNewLinks();
    const when = fmtSnapshot(usage.as_of);
    updatedEl.textContent = when || "unknown";
    updatedEl.dateTime = usage.as_of || "";
    live.classList.remove("live", "stale");
    live.classList.add("snapshot");
    live.title = when ? "Usage snapshot as of " + when + " (not live)" : "Usage snapshot (not live)";
    liveText.textContent = "Snapshot";
    loading.classList.add("hide");
  } catch (err) {
    for (const bot of ROSTER) applyBot(bot);
    live.classList.remove("live", "snapshot");
    live.classList.add("stale");
    liveText.textContent = "Snapshot unavailable";
    console.warn("usage snapshot", err);
  }
}

// ---------- loop ----------
// 30fps when idle (the orbs still bob), 60fps for a short burst after orbit/zoom/pointer activity.
let boostUntil = 0;
function boost(ms) { boostUntil = Math.max(boostUntil, performance.now() + ms); }
controls.addEventListener("start", () => boost(1000));
controls.addEventListener("change", () => boost(500));

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) drawClock();
});

// Thin leader from each bubble down to its orb. Only recomputed when the camera moved.
const _lp = new THREE.Vector3(), _hp = new THREE.Vector3();
function updateStems() {
  const hw = wrap.clientWidth / 2, hh = wrap.clientHeight / 2;
  for (const st of Object.values(stations)) {
    st.label.getWorldPosition(st.labelWorld);
    _lp.copy(st.labelWorld).project(camera);
    _hp.copy(st.orb.group.position); _hp.y += ORB_R + 0.02;
    _hp.project(camera);
    const dx = (_hp.x - _lp.x) * hw, dy = (_lp.y - _hp.y) * hh;
    const len = dy > 0 ? Math.max(0, Math.hypot(dx, dy) - 3) : 0;
    const ang = Math.atan2(-dx, dy);
    const key = `${len.toFixed(0)}|${ang.toFixed(2)}`;
    if (key === st.stemKey) continue;
    st.stemKey = key;
    st.stem.style.setProperty("--stem", `${len.toFixed(0)}px`);
    st.stem.style.setProperty("--ang", `${ang.toFixed(3)}rad`);
  }
}


// ---------- liveliness (cheap, no new lights or shadows) ----------
const _from = new THREE.Vector3(), _to = new THREE.Vector3(), _mid = new THREE.Vector3();
let orbsMoved = false, talking = false, lastTwinkle = 0, lastGame = 0, lastDayCheck = 0;
let convoLib = [];
const convoSeen = new SeenTracker();
const chatter = { earliest: 10 + Math.random() * 12, i: -1, lines: null, until: 0, who: null, ex: null, want: false };
let scarePeak = false, lastCallTier = null;
const quiet = { active: false, until: 0, level: 0 };
const shushed = new Set();
const grumbled = new Set();

const BOT_NAME_RX = /\b(command|help|housing|steam|investment|trading|arts!?|optimizer|tech|vela)\b/gi;
const ID_OF = { "arts!": "arts", arts: "arts", command: "command", help: "help", housing: "housing", steam: "steam", investment: "investment", trading: "trading", optimizer: "optimizer", tech: "tech", vela: "vela" };

const N_DUST = 48, N_STEAM = 16, N_FX = N_DUST + N_STEAM;
const fxPos = new Float32Array(N_FX * 3);
const fxCol = new Float32Array(N_FX * 3);
(function seedFx() {
  for (let i = 0; i < N_DUST; i++) {
    const j = i * 3;
    fxPos[j] = -5.6 + Math.random() * 11.2;
    fxPos[j + 1] = 1.15 + Math.random() * 1.8;
    fxPos[j + 2] = -10.1 + Math.random() * 4.2;
    const k = 0.35 + Math.random() * 0.4;
    fxCol[j] = 1 * k; fxCol[j + 1] = 0.92 * k; fxCol[j + 2] = 0.78 * k;
  }
  for (let i = 0; i < N_STEAM; i++) {
    const j = (N_DUST + i) * 3;
    fxPos[j] = -8.6 + (i % 3) * 0.22 + (Math.random() - 0.5) * 0.04;
    fxPos[j + 1] = 1.0 + Math.random() * 0.45;
    fxPos[j + 2] = -9.58 + (Math.random() - 0.5) * 0.06;
    fxCol[j] = fxCol[j + 1] = fxCol[j + 2] = 0.45;
  }
})();
const fxGeo = new THREE.BufferGeometry();
fxGeo.setAttribute("position", new THREE.BufferAttribute(fxPos, 3));
fxGeo.setAttribute("color", new THREE.BufferAttribute(fxCol, 3));
const fxPts = new THREE.Points(fxGeo, new THREE.PointsMaterial({
  size: 0.022, sizeAttenuation: true, vertexColors: true, transparent: true,
  opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
}));
fxPts.frustumCulled = false;
fxPts.renderOrder = 4;
scene.add(fxPts);

const N_BURST = 28;
const burstPos = new Float32Array(N_BURST * 3);
const burstCol = new Float32Array(N_BURST * 3);
const burstVel = [];
for (let i = 0; i < N_BURST; i++) burstVel.push(new THREE.Vector3());
let burstLife = 0;
const burstGeo = new THREE.BufferGeometry();
burstGeo.setAttribute("position", new THREE.BufferAttribute(burstPos, 3));
burstGeo.setAttribute("color", new THREE.BufferAttribute(burstCol, 3));
const burstPts = new THREE.Points(burstGeo, new THREE.PointsMaterial({
  size: 0.045, sizeAttenuation: true, vertexColors: true, transparent: true,
  blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
}));
burstPts.visible = false;
burstPts.frustumCulled = false;
burstPts.renderOrder = 5;
scene.add(burstPts);

const packets = [0, 1].map(() => {
  const m = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.055, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, toneMapped: false }),
  );
  m.visible = false;
  scene.add(m);
  return m;
});

function applyDaypart(force) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour").value) % 24;
  const m = Number(parts.find((p) => p.type === "minute").value);
  const hf = h + m / 60;
  let part = "night";
  if (hf >= 5 && hf < 7.5) part = "dawn";
  else if (hf >= 7.5 && hf < 17) part = "day";
  else if (hf >= 17 && hf < 19.5) part = "dusk";
  if (!force && part === dayPart) return;
  dayPart = part;
  const look = {
    night: { hc: 0xffe4c8, hg: 0x2a2430, hi: 2.5, kc: 0xffcf9e, ki: 2.1, bg: 0x0b0e14, city: 0xffffff },
    dawn: { hc: 0xffc8a8, hg: 0x3a2830, hi: 2.15, kc: 0xffb08a, ki: 1.7, bg: 0x140e14, city: 0xffd8c0 },
    day: { hc: 0xe8f0ff, hg: 0x5a5550, hi: 3.0, kc: 0xfff4e0, ki: 2.55, bg: 0x151c28, city: 0xc8d4ea },
    dusk: { hc: 0xffb090, hg: 0x3a2430, hi: 2.25, kc: 0xff9966, ki: 1.9, bg: 0x140c12, city: 0xffc8a0 },
  }[part];
  hemi.color.setHex(look.hc);
  hemi.groundColor.setHex(look.hg);
  hemi.intensity = look.hi;
  key.color.setHex(look.kc);
  key.intensity = look.ki;
  scene.background.setHex(look.bg);
  scene.fog.color.setHex(look.bg);
  if (cityMat) cityMat.color.setHex(look.city);
}

function twinkleCity(t) {
  if (!cityCtx || !cityWins.length) return;
  if (t - lastTwinkle < 0.4) return;
  lastTwinkle = t;
  const g = cityCtx;
  for (let n = 0; n < 8; n++) {
    const w = cityWins[(Math.random() * cityWins.length) | 0];
    w.on = !w.on;
    g.globalAlpha = w.on ? w.base : 1;
    g.fillStyle = w.on ? w.col : "#141d2e";
    g.fillRect(w.x, w.y, 1.5, 2);
  }
  g.globalAlpha = 1;
  cityTex.needsUpdate = true;
}

function tickFx(t, dt) {
  for (let i = 0; i < N_DUST; i++) {
    const j = i * 3;
    fxPos[j] += Math.sin(t * 0.13 + i) * dt * 0.04;
    fxPos[j + 1] += dt * 0.03;
    fxPos[j + 2] += Math.cos(t * 0.11 + i * 0.7) * dt * 0.025;
    if (fxPos[j + 1] > 3.1) fxPos[j + 1] = 1.15;
    if (fxPos[j] > 5.8) fxPos[j] = -5.6;
    if (fxPos[j] < -5.8) fxPos[j] = 5.6;
    if (fxPos[j + 2] > -5.8) fxPos[j + 2] = -10.1;
    if (fxPos[j + 2] < -10.2) fxPos[j + 2] = -5.9;
  }
  for (let i = 0; i < N_STEAM; i++) {
    const j = (N_DUST + i) * 3;
    fxPos[j] += Math.sin(t * 1.4 + i) * dt * 0.03;
    fxPos[j + 1] += dt * 0.18;
    const fade = Math.max(0, 1 - (fxPos[j + 1] - 1.0) / 0.55);
    fxCol[j] = fxCol[j + 1] = fxCol[j + 2] = 0.5 * fade;
    if (fxPos[j + 1] > 1.55) {
      fxPos[j] = -8.6 + (i % 3) * 0.22;
      fxPos[j + 1] = 1.0;
      fxPos[j + 2] = -9.58;
    }
  }
  fxGeo.attributes.position.needsUpdate = true;
  fxGeo.attributes.color.needsUpdate = true;

  if (burstLife > 0) {
    burstLife -= dt;
    for (let i = 0; i < N_BURST; i++) {
      const j = i * 3;
      burstPos[j] += burstVel[i].x * dt;
      burstPos[j + 1] += burstVel[i].y * dt;
      burstPos[j + 2] += burstVel[i].z * dt;
      burstVel[i].y -= 1.8 * dt;
      const fade = Math.max(0, burstLife / 1.15);
      burstCol[j] *= 0.5 + 0.5 * fade;
      burstCol[j + 1] *= 0.5 + 0.5 * fade;
      burstCol[j + 2] *= 0.5 + 0.5 * fade;
    }
    burstGeo.attributes.position.needsUpdate = true;
    burstGeo.attributes.color.needsUpdate = true;
    burstPts.material.opacity = Math.max(0, burstLife / 1.15);
    burstPts.visible = burstLife > 0;
  }
}

function burstDone(st) {
  const p = st.orb.group.position;
  for (let i = 0; i < N_BURST; i++) {
    const j = i * 3;
    burstPos[j] = p.x; burstPos[j + 1] = p.y; burstPos[j + 2] = p.z;
    const ang = Math.random() * Math.PI * 2, el = Math.random() * 0.9;
    const sp = 0.6 + Math.random() * 0.9;
    burstVel[i].set(Math.cos(ang) * sp, 0.6 + el, Math.sin(ang) * sp);
    const useTint = Math.random() < 0.55;
    burstCol[j] = useTint ? st.orb.tint.r : 1;
    burstCol[j + 1] = useTint ? st.orb.tint.g : 0.9;
    burstCol[j + 2] = useTint ? st.orb.tint.b : 0.65;
  }
  burstLife = 1.15;
  burstPts.visible = true;
  burstGeo.attributes.position.needsUpdate = true;
  burstGeo.attributes.color.needsUpdate = true;
  const el = st.orb.popEl;
  el.hidden = false;
  clearTimeout(st._popT);
  st._popT = setTimeout(() => { el.hidden = true; labelsDirty = true; }, 1400);
  labelsDirty = true;
}

function handoffTarget(st) {
  const bot = st.bot;
  if (!bot) return null;
  const blob = []
    .concat(bot.doing || [], bot.waiting || [], bot.notes || [])
    .map((r) => (typeof r === "string" ? r : (r.text || r.body || "")))
    .join(" ");
  if (!blob) return null;
  let found = null;
  blob.replace(BOT_NAME_RX, (m) => {
    const id = ID_OF[m.toLowerCase()];
    if (id && id !== st.id && stations[id] && !found) found = stations[id];
    return m;
  });
  return found;
}

function easeU(u) {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
}

function slotOffset(kind, slot) {
  const s = (slot % 3) - 1;
  if (kind === "coffee") return new THREE.Vector3(s * 0.38, 0, 0.15 * s);
  if (kind === "board") return new THREE.Vector3(s * 0.32, s * 0.06, 0.12);
  if (kind === "play") return new THREE.Vector3(0.1, 0.08 * s, s * 0.28);
  return new THREE.Vector3(s * 0.4, 0, 0);
}

function destFor(kind, st, other, slot) {
  const off = slotOffset(kind, slot);
  if (kind === "coffee") return COFFEE_POS.clone().add(off);
  if (kind === "board") return BOARD_POS.clone().add(off);
  if (kind === "play") return GAME_POS.clone().add(off);
  if ((kind === "visit" || kind === "carry") && other) {
    const p = other.orbBase.clone();
    p.x += (st.orbBase.x < other.orbBase.x ? -0.48 : 0.48);
    p.y += 0.05;
    return p;
  }
  return st.orbBase.clone();
}

function startAct(st, t, forced) {
  if (st.act && st.act.kind !== "doze") return;
  hideZz(st);
  const slot = (stList.filter((s) => s.act && s.act.kind !== "doze").length);
  const target = handoffTarget(st);
  let kind = forced;
  if (!kind) {
    const roll = Math.random();
    if (st.id === "vela" && Math.random() < 0.55) kind = "play";
    else if (target && Math.random() < 0.7) kind = Math.random() < 0.45 ? "carry" : "visit";
    else if (roll < 0.2) kind = "coffee";
    else if (roll < 0.36) kind = "board";
    else if (roll < 0.5) kind = "stretch";
    else if (roll < 0.62) kind = "spin";
    else if (roll < 0.74 && st.id === "vela") kind = "play";
    else if (roll < 0.86) kind = "visit";
    else kind = "carry";
  }
  if ((kind === "visit" || kind === "carry") && !target) {
    const others = stList.filter((s) => s.id !== st.id);
    const other = others[(Math.random() * others.length) | 0];
    return beginTravel(st, t, kind, other, slot);
  }
  if (kind === "visit" || kind === "carry") return beginTravel(st, t, kind, target, slot);
  if (kind === "coffee" || kind === "board" || kind === "play") return beginTravel(st, t, kind, null, slot);
  const dur = kind === "spin" ? 3.2 + Math.random() * 1.4 : 2.6 + Math.random() * 1.6;
  st.act = { kind, t0: t, t1: t + dur, phase: "stay", from: st.orbBase.clone(), to: st.orbBase.clone(), other: null };
  st._lastAct = t + dur;
}

function beginTravel(st, t, kind, other, slot) {
  const to = destFor(kind, st, other, slot);
  const go = 1.8 + Math.random() * 1.1 + to.distanceTo(st.nowPos) * 0.12;
  const stay = 3.2 + Math.random() * 2.6;
  st.act = {
    kind, t0: t, t1: t + go, midEnd: t + go + stay, phase: "go",
    from: st.nowPos.clone(), to, other: other ? other.id : null, slot,
  };
  st._lastAct = t + go + stay + go;
  if (kind === "carry") assignPacket(st, true);
}

function assignPacket(st, on) {
  let p = packets.find((m) => m.userData.owner === st.id);
  if (!p && on) p = packets.find((m) => !m.visible);
  if (!p) return;
  p.userData.owner = on ? st.id : null;
  p.visible = !!on;
  if (on) p.material.color.copy(st.orb.tint);
}

function stepAct(st, t) {
  const act = st.act;
  if (!act) {
    st.nowPos.copy(st.orbBase);
    if (st._lean) {
      st.nowPos.lerpVectors(st.orbBase, st._lean, st._leanU || 0);
    }
    return;
  }
  if (act.kind === "stretch" || act.kind === "spin" || act.kind === "doze") {
    st.nowPos.copy(st.orbBase);
    if (t >= act.t1) { endAct(st); }
    return;
  }
  const from = act.from, to = act.to;
  if (act.phase === "go") {
    const u = easeU((t - act.t0) / Math.max(0.2, act.t1 - act.t0));
    st.nowPos.lerpVectors(from, to, u);
    st.nowPos.y += Math.sin(u * Math.PI) * 0.55;
    if (t >= act.t1) { act.phase = "stay"; act.t0 = t; act.t1 = act.midEnd; st.nowPos.copy(to); }
  } else if (act.phase === "stay") {
    st.nowPos.copy(to);
    if (act.kind === "play") {
      st.nowPos.x += Math.sin(t * 1.3) * 0.08;
      st.nowPos.z += Math.cos(t * 1.1) * 0.08;
    }
    if (t >= act.t1) {
      act.phase = "back";
      act.from = st.nowPos.clone();
      act.to = st.orbBase.clone();
      const go = 1.7 + st.nowPos.distanceTo(st.orbBase) * 0.12;
      act.t0 = t; act.t1 = t + go;
    }
  } else if (act.phase === "back") {
    const u = easeU((t - act.t0) / Math.max(0.2, act.t1 - act.t0));
    st.nowPos.lerpVectors(from, act.to, u);
    st.nowPos.y += Math.sin(u * Math.PI) * 0.45;
    if (t >= act.t1) endAct(st);
  }
}

function endAct(st) {
  if (st.act && st.act.kind === "carry") assignPacket(st, false);
  st.act = null;
  st.nowPos.copy(st.orbBase);
  st.orb.group.scale.set(1, 1, 1);
}

function hideZz(st) {
  if (st.orb.sayEl.classList.contains("zz")) {
    st.orb.sayEl.hidden = true;
    st.orb.sayEl.classList.remove("zz");
    st.orb.sayEl.textContent = "";
  }
}

function ensureActs(t) {
  const busy = stList.filter((s) => s.act && s.act.kind !== "doze");
  const need = 3 - busy.length;
  if (need <= 0) return;
  const free = stList.filter((s) => !s.act || s.act.kind === "doze")
    .sort((a, b) => (a._lastAct || 0) - (b._lastAct || 0));
  for (let i = 0; i < need && i < free.length; i++) startAct(free[i], t);
}

function maybeDoze(t) {
  const busyN = stList.filter((s) => s.act && s.act.kind !== "doze").length;
  if (busyN < 3) return;
  for (const st of stList) {
    if (st.act || st.active) continue;
    if (t - (st._lastDoze || 0) < 18) continue;
    if (Math.random() < 0.008) {
      st.act = { kind: "doze", t0: t, t1: t + 4 + Math.random() * 3, phase: "stay", from: st.orbBase.clone(), to: st.orbBase.clone() };
      st._lastDoze = t;
      const el = st.orb.sayEl;
      if (el.hidden || el.classList.contains("zz")) {
        el.textContent = "zz";
        el.classList.add("zz");
        el.hidden = false;
        labelsDirty = true;
      }
    }
  }
}

function tickPackets(t) {
  for (const p of packets) {
    if (!p.visible) continue;
    const st = stations[p.userData.owner];
    if (!st) { p.visible = false; continue; }
    p.position.copy(st.orb.group.position);
    p.position.y += 0.12;
    p.position.x += 0.14;
    p.rotation.y = t * 2.2;
    p.rotation.x = t * 1.4;
  }
}

fetch(asset("static/js/conversations.json"), { cache: "no-store" })
  .then((r) => r.ok ? r.json() : null)
  .then((data) => {
    const list = data && (data.conversations || data);
    if (Array.isArray(list)) convoLib = list;
  })
  .catch((err) => console.warn("conversations", err));
try {
  const raw = JSON.parse(localStorage.getItem("crewStudio.seen.orbs10") || "null");
  if (raw) convoSeen.merge(raw);
} catch (err) { /* ignore */ }

// No-repeat state is browser-local only (no server).
function persistSeen() {
  try { localStorage.setItem("crewStudio.seen.orbs10", JSON.stringify(convoSeen.toJSON())); } catch (err) { /* quota */ }
}

function nudgeChat() {
  const t = performance.now() / 1000;
  chatter.want = true;
  chatter.earliest = Math.min(chatter.earliest || (t + 99), t + 2 + Math.random() * 6);
}

function applyUsage(u) {
  if (!u || typeof u !== "object") return;
  const percent = (typeof u.percent === "number") ? u.percent : null;
  const tier = u.tier || tierFor(percent);
  const prev = usageState.tier || "calm";
  const bots = (u.bots && typeof u.bots === "object") ? u.bots : {};
  usageState = {
    percent, tier, bots,
    derived: !!u.derived,
    as_of: u.as_of || null,
    source: u.source || null,
    reset_at: u.reset_at || null,
  };
  if (tier === "twitchy" || tier === "frantic" || tier === "meltdown") scarePeak = true;
  if (prev !== "calm" && tier === "calm") lastCallTier = null;
  if (tier !== lastCallTier && tier === "calm") { /* keep lastCallTier until after_scare can play */ }
  renderWeekChip();
  for (const st of Object.values(stations)) {
    if (!st || !st.usageEl) continue;
    const share = shareText(st.id);
    const bits = [];
    if (share) bits.push(share);
    // Optimizer also keeps the weekly limit + tier that used to live on this tag.
    if (st.id === "optimizer") {
      if (typeof percent === "number") bits.push("Week " + percent + "%");
      if (tier) bits.push(tier);
    }
    if (bits.length) {
      st.usageEl.hidden = false;
      st.usageEl.textContent = bits.join(" · ");
    } else {
      st.usageEl.hidden = true;
      st.usageEl.textContent = "";
    }
  }
  const st = stations.optimizer;
  if (st && st.tag) {
    st.tag.classList.remove("mood-calm", "mood-twitchy", "mood-frantic", "mood-meltdown");
    st.tag.classList.add("mood-" + tier);
  }
  if (panelId && stations[panelId] && stations[panelId].bot) fillPanelUsage(panelId);
}

// Week chip. When the "as of" line is hidden (phones/tablets), the chip carries a compact snapshot date.
function renderWeekChip() {
  const weekEl = document.getElementById("usage-week");
  if (!weekEl) return;
  const week = weekText();
  const percent = usageState.percent;
  const mq = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
  const narrow = mq("(max-width: 560px)");
  const compact = mq("(max-width: 768px)");
  const d = usageState.as_of ? new Date(usageState.as_of) : null;
  const day = (d && !Number.isNaN(d.getTime())) ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: TZ }) : "";
  let txt = (narrow && typeof percent === "number") ? ("Wk " + percent + "%") : week;
  if (txt && compact && day && !mq("(max-width: 430px)")) txt += " · " + day;
  weekEl.textContent = week ? txt : "";
  weekEl.title = week ? (week + (usageState.as_of ? " · snapshot as of " + fmtSnapshot(usageState.as_of) : " · snapshot")) : "";
  weekEl.hidden = !week;
}
window.addEventListener("resize", () => { if (usageState.percent != null) renderWeekChip(); });

function needQuietCall() {
  const tier = usageState.tier || "calm";
  return tier !== "calm" && lastCallTier !== tier;
}

function beginQuiet(spec) {
  const t = performance.now() / 1000;
  const level = (spec && spec.level) || 0.7;
  const secs = (spec && spec.secs) || 120;
  quiet.active = true;
  quiet.level = level;
  quiet.until = t + secs;
  lastCallTier = usageState.tier || lastCallTier;
  shushed.clear();
  for (const id of ["optimizer", "steam", "arts", "tech", "vela"]) {
    if (id !== "command") shushed.add(id);
  }
}

function syncQuiet(t) {
  if (quiet.active && t >= quiet.until) {
    quiet.active = false;
    quiet.level = 0;
    shushed.clear();
  }
}

function makeChatCtx() {
  const present = new Set(stList.map((s) => s.id));
  const now = new Date();
  const time = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  let task = "";
  for (const s of stList) {
    const row = s.bot && ((s.bot.doing && s.bot.doing[0]) || (s.bot.waiting && s.bot.waiting[0]));
    if (row && row.text) { task = shortTitle(row.text, 6); break; }
  }
  const t = performance.now() / 1000;
  syncQuiet(t);
  const percent = usageState.percent;
  return {
    tier: usageState.tier || "calm",
    present,
    quiet: { active: quiet.active, level: quiet.level },
    shushed,
    scarePeak,
    grumbled,
    needCall: needQuietCall(),
    slots: {
      usage_pct: (percent == null) ? "" : String(percent),
      tier: usageState.tier || "calm",
      time,
      task: task || "",
    },
    canGroup: (ids) => groupSpan(ids) <= 11.5,
  };
}

function distXZ(a, b) {
  const dx = a.x - b.x, dz = a.z - b.z;
  return Math.hypot(dx, dz);
}
function groupSpan(ids) {
  let m = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const A = stations[ids[i]], B = stations[ids[j]];
      if (A && B) m = Math.max(m, distXZ(A.nowPos, B.nowPos));
    }
  }
  return m;
}
function hideSay(st) {
  if (!st) return;
  const el = st.orb.sayEl;
  el.classList.remove("on", "zz");
  clearTimeout(st._sayHide);
  st._sayHide = setTimeout(() => { el.hidden = true; el.textContent = ""; }, 360);
}
function showSay(st, text, zz, opts) {
  if (!st) return;
  const silent = opts && opts.silent;
  if (!zz && text && isInstructionLike(text)) {
    if (!silent) appendChat({ from: st.id, to: (opts && opts.to) || "crew", text, kind: "ops" });
    return;
  }
  const el = st.orb.sayEl;
  clearTimeout(st._sayHide);
  el.textContent = text;
  el.classList.toggle("zz", !!zz);
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add("on"));
  labelsDirty = true;
  if (!zz && text && !silent) {
    const others = ((chatter.ex && chatter.ex.speakers) || []).filter((id) => id !== st.id);
    appendChat({ from: st.id, to: others.length === 1 ? others[0] : (others.length ? others : "crew"), text, kind: "chat" });
  }
}
function endChatter(t) {
  if (chatter.who) hideSay(stations[chatter.who]);
  for (const st of stList) st._lean = null, st._leanU = 0;
  chatter.lines = null;
  chatter.who = null;
  chatter.i = -1;
  chatter.ex = null;
  talking = false;
  const extra = quiet.active ? (40 + quiet.level * 40) : 0;
  chatter.earliest = t + 18 + Math.random() * 50 + extra;
  chatter.want = false;
}
function playTurn(i) {
  const [id, raw] = chatter.lines[i];
  const st = stations[id];
  if (!st) return;
  const filled = fillSlots(raw, makeChatCtx());
  if (filled == null) { endChatter(performance.now() / 1000); return; }
  showSay(st, filled);
  chatter.who = id;
  chatter.until = (performance.now() / 1000) + 3.3 + Math.random() * 1.1;
  talking = true;
}
function startPickedConvo(convo, t) {
  const turns = [];
  const ctx = makeChatCtx();
  for (const [id, raw] of convo.turns) {
    const filled = fillSlots(raw, ctx);
    if (filled == null) return false;
    turns.push([id, filled]);
  }
  chatter.ex = { id: convo.id, speakers: convo.speakers, tags: convo.tags || [], quiet: convo.quiet || null };
  chatter.lines = turns;
  chatter.i = 0;
  convoSeen.mark(convo);
  persistSeen(true);
  if ((convo.tags || []).includes("quiet_call")) beginQuiet(convo.quiet);
  if ((convo.tags || []).includes("grumble")) {
    for (const id of convo.speakers) grumbled.add(id);
  }
  // Sometimes wander over to the other speaker, once, logged to Ops.
  if (convo.speakers.length === 2 && Math.random() < 0.55) {
    const [a, b] = convo.speakers;
    const A = stations[a], B = stations[b];
    if (A && B && distXZ(A.nowPos, B.nowPos) > 2.2 && !isBusy(A)) {
      enqueueAct({ kind: "visit", from: a, to: b, reason: "wandering over to talk", ephemeral: true });
    }
  }
  const [id, text] = turns[0];
  showSay(stations[id], text);
  chatter.who = id;
  chatter.until = t + 3.4 + Math.random() * 1.0;
  talking = true;
  return true;
}
function tickChatter(t) {
  syncQuiet(t);
  talking = !!(chatter.lines && chatter.who);
  if (chatter.lines) {
    if (t >= chatter.until) {
      if (chatter.who) hideSay(stations[chatter.who]);
      chatter.i += 1;
      if (chatter.i >= chatter.lines.length) { endChatter(t); return; }
      playTurn(chatter.i);
    }
    if (chatter.ex) {
      const ids = chatter.ex.speakers;
      _mid.set(0, 0, 0);
      let n = 0;
      for (const id of ids) {
        const st = stations[id];
        if (!st) continue;
        _mid.add(st.orbBase);
        n += 1;
      }
      if (n) _mid.multiplyScalar(1 / n);
      for (const id of ids) {
        const st = stations[id];
        if (!st || st.act) continue;
        if (!st._lean) st._lean = st.orbBase.clone().lerp(_mid, 0.18);
        st._leanU = Math.min(1, (st._leanU || 0) + 0.04);
      }
    }
    return;
  }
  if (!convoLib.length) return;
  if (t < chatter.earliest) return;
  const picked = pickConversation(convoLib, makeChatCtx(), convoSeen);
  const convo = picked && picked.convo;
  chatter.want = false;
  if (!convo) {
    chatter.earliest = t + 8 + Math.random() * 16;
    return;
  }
  if (!startPickedConvo(convo, t)) {
    chatter.earliest = t + 4;
  }
}

// ---------- crew chat, fly-to, sheets, deliberate actions ----------
const DISPLAY = {
  command: "Command", help: "Help", housing: "Housing", steam: "Steam",
  investment: "Investment", trading: "Trading", arts: "Arts!",
  optimizer: "Optimizer", tech: "Tech", vela: "Vela", crew: "crew",
};
const CHAT_KEY = "crewStudio.chatLog.orbs10", OPS_KEY = "crewStudio.opsLog.orbs10", CHAT_MAX = 100;
try { localStorage.removeItem("crewStudio.chatLog.v1"); } catch (err) { /* ignore */ }
let chatLog = [];
let opsLog = [];
const opsKeys = new Set();
// The old mixed v1 log is dropped above; the orbs10 logs persist across reloads like before.
try {
  const raw = JSON.parse(localStorage.getItem(CHAT_KEY) || "[]");
  if (Array.isArray(raw)) chatLog = raw.filter((r) => r && !isOpsRow(r)).slice(-CHAT_MAX);
} catch (err) { chatLog = []; }
try {
  const raw = JSON.parse(localStorage.getItem(OPS_KEY) || "[]");
  if (Array.isArray(raw)) opsLog = raw.filter((r) => r && typeof r === "object").slice(-CHAT_MAX);
  for (const r of opsLog) opsKeys.add(opsKey(r));
} catch (err) { opsLog = []; }

const chatEl = document.getElementById("crew-chat");
const chatLogEl = document.getElementById("chat-log");
const opsLogEl = document.getElementById("ops-log");
const chatBtn = document.getElementById("chat-btn");
const chatTabBtn = document.getElementById("tab-chat");
const opsTabBtn = document.getElementById("tab-ops");
let chatChannel = "chat";
function activeLogEl() { return (chatChannel === "ops") ? opsLogEl : chatLogEl; }
function setChannel(which) {
  chatChannel = (which === "ops") ? "ops" : "chat";
  if (chatLogEl) chatLogEl.hidden = chatChannel !== "chat";
  if (opsLogEl) opsLogEl.hidden = chatChannel !== "ops";
  if (chatTabBtn) {
    chatTabBtn.setAttribute("aria-selected", chatChannel === "chat" ? "true" : "false");
    chatTabBtn.tabIndex = chatChannel === "chat" ? 0 : -1;
  }
  if (opsTabBtn) {
    opsTabBtn.setAttribute("aria-selected", chatChannel === "ops" ? "true" : "false");
    opsTabBtn.tabIndex = chatChannel === "ops" ? 0 : -1;
  }
  const el = activeLogEl();
  if (el) el.scrollTop = el.scrollHeight;
}
const boardEl = document.getElementById("board-overlay");
function isPhoneSheet() { return window.matchMedia("(max-width: 768px)").matches; }
function anySheetOpen() { return (panel && !panel.hidden && panel.classList.contains("open")) || (chatEl && !chatEl.hidden && chatEl.classList.contains("open")) || (boardEl && !boardEl.hidden && boardEl.classList.contains("open")); }
function syncSheetLock() {
  const on = anySheetOpen();
  document.body.classList.toggle("sheet-open", on);
  controls.enabled = !on;
  if (on) { controls.autoRotate = false; lastInputAt = performance.now(); }
  if (scrim) {
    scrim.classList.toggle("open", on);
    scrim.hidden = !on;
  }
}
function closeChat() {
  if (!chatEl || chatEl.hidden) return;
  chatEl.classList.remove("open", "tall");
  chatBtn && chatBtn.setAttribute("aria-expanded", "false");
  setTimeout(() => { if (!chatEl.classList.contains("open")) chatEl.hidden = true; syncSheetLock(); }, 260);
  syncSheetLock();
}
function openChat() {
  closePanel(); closeBoard();
  chatEl.hidden = false;
  chatEl.classList.remove("tall");
  chatBtn && chatBtn.setAttribute("aria-expanded", "true");
  requestAnimationFrame(() => {
    chatEl.classList.add("open");
    const el = activeLogEl();
    if (el) el.scrollTop = el.scrollHeight;
    syncSheetLock();
  });
}
function closeBoard() {
  if (!boardEl || boardEl.hidden) return;
  boardEl.classList.remove("open", "tall");
  setTimeout(() => { if (!boardEl.classList.contains("open")) boardEl.hidden = true; syncSheetLock(); }, 260);
  syncSheetLock();
}
function openBoard() {
  closePanel(); closeChat();
  drawCrewBoard(true);
  boardEl.hidden = false;
  boardEl.classList.remove("tall");
  requestAnimationFrame(() => { boardEl.classList.add("open"); syncSheetLock(); });
}
function closeAllSheets() { closePanel(); closeChat(); closeBoard(); }

chatBtn && chatBtn.addEventListener("click", () => {
  if (chatEl.classList.contains("open")) closeChat(); else openChat();
});
document.getElementById("chat-close")?.addEventListener("click", closeChat);
document.getElementById("board-close")?.addEventListener("click", closeBoard);
boardEl && boardEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-bot]");
  if (btn && btn.dataset.bot) { e.preventDefault(); flyToBot(btn.dataset.bot); }
});
function onLogClick(e) {
  const btn = e.target.closest("[data-bot]");
  if (btn && btn.dataset.bot) { e.preventDefault(); flyToBot(btn.dataset.bot); }
}
chatLogEl && chatLogEl.addEventListener("click", onLogClick);
opsLogEl && opsLogEl.addEventListener("click", onLogClick);
chatTabBtn && chatTabBtn.addEventListener("click", () => setChannel("chat"));
opsTabBtn && opsTabBtn.addEventListener("click", () => setChannel("ops"));
chatTabBtn && chatTabBtn.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setChannel("ops"); opsTabBtn && opsTabBtn.focus(); }
});
opsTabBtn && opsTabBtn.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setChannel("chat"); chatTabBtn && chatTabBtn.focus(); }
});

function bindSheet(el, closer, scrollEl) {
  if (!el) return;
  const handle = el.querySelector(".sheet-handle") || el.querySelector("header");
  let drag = null;
  const onDown = (e) => {
    if (!isPhoneSheet() || !el.classList.contains("open")) return;
    const sy = e.clientY, onHandle = handle && handle.contains(e.target);
    const sc = (typeof scrollEl === "function") ? scrollEl() : scrollEl;
    const atTop = !sc || sc.scrollTop <= 0;
    if (!onHandle && !atTop) return;
    if (!onHandle && e.target.closest("button,a,input")) return;
    drag = { sy, lastY: sy, t: performance.now(), base: 0, armed: onHandle };
    if (onHandle) { el.style.transition = "none"; e.preventDefault(); }
  };
  const onMove = (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.sy;
    if (!drag.armed) {
      if (dy > 8) { drag.armed = true; el.style.transition = "none"; }
      else if (dy < -8) { drag = null; return; }
      else return;
    }
    drag.lastY = e.clientY;
    el.style.transform = `translateY(${Math.max(0, dy)}px)`;
  };
  const onUp = (e) => {
    if (!drag) return;
    const dy = (e.clientY || drag.lastY) - drag.sy;
    const dt = Math.max(1, performance.now() - drag.t);
    const vel = dy / dt;
    el.style.transition = "";
    el.style.transform = "";
    drag = null;
    if (dy > 80 || vel > 0.6) closer();
    else if (dy < -50) el.classList.add("tall");
  };
  handle && handle.addEventListener("pointerdown", onDown);
  el.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}
bindSheet(panel, closePanel, panelBody);
bindSheet(chatEl, closeChat, activeLogEl);
bindSheet(boardEl, closeBoard, document.getElementById("kanban"));

function isOpsRow(row) {
  if (!row) return true;
  if (row.kind && row.kind !== "chat") return true;
  if (isInstructionLike(row.text)) return true;
  return false;
}
function appendChat(row) {
  if (isOpsRow(row)) return appendOps(row);
  row.id = row.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  row.ts = row.ts || Date.now();
  row.kind = "chat";
  chatLog.push(row);
  if (chatLog.length > CHAT_MAX) chatLog = chatLog.slice(-CHAT_MAX);
  try { localStorage.setItem(CHAT_KEY, JSON.stringify(chatLog)); } catch (err) { /* quota */ }
  paintChatLine(row, true, chatLogEl);
}
function appendOps(row) {
  row.id = row.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  row.ts = row.ts || Date.now();
  if (!row.kind || row.kind === "chat") row.kind = "ops";
  const k = opsKey(row);
  if (opsKeys.has(k)) return;
  opsKeys.add(k);
  opsLog.push(row);
  if (opsLog.length > CHAT_MAX) opsLog = opsLog.slice(-CHAT_MAX);
  try { localStorage.setItem(OPS_KEY, JSON.stringify(opsLog)); } catch (err) { /* quota */ }
  paintChatLine(row, true, opsLogEl);
}
function fmtChatTime(ts) {
  return new Date(ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
}
function paintChatLine(row, stick, into) {
  const box = into || (isOpsRow(row) ? opsLogEl : chatLogEl);
  if (!box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  const el = document.createElement("div");
  el.className = "clog-line" + (row.kind === "system" ? " sys" : row.kind === "action" ? " act" : "");
  const fromId = row.from || "command";
  const st = stations[fromId];
  if (st && st.tintHex) el.style.setProperty("--who", st.tintHex);
  const img = document.createElement("img");
  img.className = "face";
  img.src = asset(`static/avatars/${fromId}.png`);
  img.alt = "";
  const meta = document.createElement("div");
  meta.className = "meta";
  const when = document.createElement("span");
  when.className = "when";
  when.textContent = fmtChatTime(row.ts);
  meta.appendChild(when);
  const mkWho = (id) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "who";
    const key = Array.isArray(id) ? "" : id;
    b.dataset.bot = (key && key !== "crew") ? key : "";
    if (Array.isArray(id)) b.textContent = id.map((x) => DISPLAY[x] || x).join(", ");
    else b.textContent = DISPLAY[id] || id;
    return b;
  };
  meta.appendChild(mkWho(fromId));
  const arrow = document.createElement("span");
  arrow.className = "arrow";
  arrow.textContent = "→";
  meta.appendChild(arrow);
  meta.appendChild(mkWho(row.to || "crew"));
  const body = document.createElement("div");
  body.className = "body";
  body.textContent = row.text || "";
  el.append(img, meta, body);
  box.appendChild(el);
  while (box.childElementCount > CHAT_MAX) box.firstElementChild.remove();
  if (stick !== false && nearBottom) box.scrollTop = box.scrollHeight;
}
function renderChatLog() {
  if (chatLogEl) {
    chatLogEl.replaceChildren();
    chatLog.forEach((row) => paintChatLine(row, false, chatLogEl));
    chatLogEl.scrollTop = chatLogEl.scrollHeight;
  }
  if (opsLogEl) {
    opsLogEl.replaceChildren();
    opsLog.forEach((row) => paintChatLine(row, false, opsLogEl));
    opsLogEl.scrollTop = opsLogEl.scrollHeight;
  }
}
renderChatLog();
setChannel("chat");

let feedSeeded = false;
const seenFeed = new Set();
function feedKey(item) {
  return [item.time || "", item.bot || "", item.kind || "", item.text || ""].join("\0");
}
function ingestCrewEvents(state) {
  const feed = state.feed || [];
  if (!feedSeeded) {
    feedSeeded = true;
    const empty = opsLog.length === 0;
    feed.slice(0, 8).reverse().forEach((item) => {
      seenFeed.add(feedKey(item));
      if (!empty) return;
      appendOps({
        from: "command", to: "crew", kind: "system",
        ts: item.time ? Date.parse(item.time) || Date.now() : Date.now(),
        text: (item.owner ? item.owner + ": " : "") + (item.text || ""),
      });
    });
    return;
  }
  feed.slice().reverse().forEach((item) => {
    const k = feedKey(item);
    if (seenFeed.has(k)) return;
    seenFeed.add(k);
    appendOps({
      from: "command", to: "crew", kind: "system",
      ts: item.time ? Date.parse(item.time) || Date.now() : Date.now(),
      text: (item.owner ? item.owner + ": " : "") + (item.text || ""),
    });
  });
}

let fly = null, lastInputAt = 0;
function noteInput() {
  lastInputAt = performance.now();
  if (controls.autoRotate) controls.autoRotate = false;
  boost(900);
}
function flyToPoint(toPos, toT, dur) {
  noteInput();
  fly = {
    t0: performance.now() / 1000, dur: dur || 0.95,
    fromPos: camera.position.clone(), fromT: controls.target.clone(),
    toPos, toT,
  };
}
function flyToBot(id) {
  const st = stations[id];
  if (!st) return;
  if (isPhoneSheet()) closeAllSheets();
  const t = (st.nowPos || st.orbBase).clone();
  t.y = Math.max(1.05, t.y);
  const pos = t.clone().add(new THREE.Vector3(0.55, 1.2, 2.7));
  clampBox(pos, CAM_BOX); clampBox(t, TGT_BOX);
  flyToPoint(pos, t, 0.9);
}
function flyToBoard() {
  const t = new THREE.Vector3(WB.x, WB.y, WB.z + 0.15);
  const pos = new THREE.Vector3(WB.x, Math.min(WB.y + 0.1, CAM_BOX.yMax), WB.z + 3.5);
  clampBox(pos, CAM_BOX); clampBox(t, TGT_BOX);
  flyToPoint(pos, t, 1.05);
}
function tickCamera(now) {
  if (fly) {
    const t = now / 1000;
    const u = easeU((t - fly.t0) / fly.dur);
    camera.position.lerpVectors(fly.fromPos, fly.toPos, u);
    controls.target.lerpVectors(fly.fromT, fly.toT, u);
    clampCameraRig();
    if (u >= 1) fly = null;
    return;
  }
  if (!lastInputAt) lastInputAt = now;
  const allowSpin = !document.body.classList.contains("sheet-open") && (now - lastInputAt > 20000);
  controls.autoRotate = allowSpin;
  controls.update();
  clampCameraRig();
}

const actQueue = [];
const seenLinkKeys = new Set();
let actStaggerUntil = 0;
function enqueueAct(plan) {
  if (!plan || !plan.from) return;
  const sig = lineKey(plan.snippet || plan.reason || "");
  const key = [plan.kind, plan.from, plan.to || "", sig].join("|");
  if (!plan.ephemeral && seenLinkKeys.has(key)) return;
  if (actQueue.some((p) => p.key === key)) return;
  plan.key = key;
  actQueue.push(plan);
}
function ingestNewLinks() {
  for (const l of findLinks()) enqueueAct(l);
}
function isBusy(st) { return !!(st && st.act && st.act.kind !== "doze"); }
function freeId(id) { const st = stations[id]; return st && !isBusy(st); }
function openCount() {
  return stList.reduce((n, s) => n + ((s.bot && s.bot.doing) || []).length + ((s.bot && s.bot.waiting) || []).length, 0);
}
function findLinks() {
  const links = [];
  const push = (row) => { if (row.from && row.to && row.from !== row.to) links.push(row); };
  for (const st of stList) {
    const rows = [...((st.bot && st.bot.doing) || []), ...((st.bot && st.bot.waiting) || [])];
    for (const row of rows) {
      const text = row.text || "";
      const handTo = text.match(/handed to\s+(command|help|housing|steam|investment|trading|arts!?|optimizer|tech|vela)/i);
      if (handTo) push({ kind: "carry", from: st.id, to: ID_OF[handTo[1].toLowerCase()], reason: "handing this off", snippet: text, pri: 10 });
      const handFrom = text.match(/handed from\s+(command|help|housing|steam|investment|trading|arts!?|optimizer|tech|vela)/i);
      if (handFrom) push({ kind: "carry", from: ID_OF[handFrom[1].toLowerCase()], to: st.id, reason: "picking up a handoff", snippet: text, pri: 10 });
      const owner = text.match(/owner:\s*(command|help|housing|steam|investment|trading|arts!?|optimizer|tech|vela)/i);
      if (owner) push({ kind: "visit", from: st.id, to: ID_OF[owner[1].toLowerCase()], reason: "checking with the owner", snippet: text, pri: 7 });
      text.replace(BOT_NAME_RX, (raw) => {
        const id = ID_OF[raw.toLowerCase()];
        if (id && id !== st.id) push({ kind: "visit", from: st.id, to: id, reason: "following up", snippet: text, pri: 6 });
        return raw;
      });
      if (/\bvela\b|crispy|short hike|steam level/i.test(text)) {
        if (st.id !== "steam") push({ kind: "visit", from: st.id, to: "steam", reason: "Vela work", snippet: text, pri: 5 });
        if (st.id !== "command" && st.id !== "steam") push({ kind: "visit", from: st.id, to: "command", reason: "Vela work", snippet: text, pri: 4 });
      }
      if (/fidelity|roth|invest|portfolio|deposit|\$|sgov|alpaca|webull|trade\b/i.test(text) && st.id !== "investment" && st.id !== "trading") {
        const to = /trade|sgov|alpaca|webull|fill/i.test(text) ? "trading" : "investment";
        push({ kind: "visit", from: st.id, to, reason: "money question", snippet: text, pri: 5 });
      }
      if (/hous(e|ing)|shelter|cityfheps|hra|apd|reside|lease|rent/i.test(text) && st.id !== "housing" && st.id !== "help") {
        push({ kind: "visit", from: st.id, to: "housing", reason: "housing item", snippet: text, pri: 5 });
      }
    }
  }
  const best = new Map();
  for (const l of links) {
    const k = l.kind + l.from + l.to;
    if (!best.has(k) || best.get(k).pri < l.pri) best.set(k, l);
  }
  return [...best.values()].sort((a, b) => b.pri - a.pri);
}
function pickDeliberate(t) {
  if (actQueue.length) return actQueue.shift();
  ingestNewLinks();
  if (actQueue.length) return actQueue.shift();
  const coffee = stList.find((s) => s.wantCoffee && !isBusy(s));
  if (coffee) {
    coffee.wantCoffee = false;
    return { kind: "coffee", from: coffee.id, to: "crew", reason: "coffee after finishing", ephemeral: true };
  }
  return null;
}
function startDeliberate(plan, t) {
  const st = stations[plan.from];
  if (!st) return false;
  if (isBusy(st)) return false;
  hideZz(st);
  const other = plan.to && stations[plan.to] ? stations[plan.to] : null;
  if (plan.kind === "board") {
    const goers = [st, ...((plan.also || []).map((id) => stations[id]).filter(Boolean))].slice(0, 3);
    goers.forEach((s, i) => beginTravel(s, t, "board", null, i));
  } else if (plan.kind === "coffee" || plan.kind === "play" || plan.kind === "visit" || plan.kind === "carry") {
    beginTravel(st, t, plan.kind, other, 0);
  } else return false;
  const snip = plan.snippet ? shortTitle(plan.snippet, 8) : "";
  const text = snip ? (plan.reason + " (" + snip + ")") : plan.reason;
  appendOps({ from: plan.from, to: plan.to || "crew", text, kind: "action", sig: plan.key || "" });
  if (!plan.ephemeral && plan.key) seenLinkKeys.add(plan.key);
  return true;
}
function tickActs(t) {
  if (t < actStaggerUntil) return;
  const plan = pickDeliberate(t);
  if (!plan) return;
  if (isBusy(stations[plan.from])) {
    actQueue.unshift(plan);
    actStaggerUntil = t + 1.2;
    return;
  }
  if (startDeliberate(plan, t)) {
    actStaggerUntil = t + 3 + Math.random() * 10;
  }
}
function tickPace(t) {
  const st = stations.optimizer;
  const tier = usageState.tier || "calm";
  if (!st || (tier !== "frantic" && tier !== "meltdown")) return;
  if (isBusy(st) || (talking && chatter.who === "optimizer")) return;
  if (t - (st._lastPace || 0) < 28 + Math.random() * 36) return;
  const others = stList.filter((s) => s.id !== "optimizer" && !isBusy(s));
  if (!others.length) return;
  const to = others[(Math.random() * others.length) | 0];
  st._lastPace = t;
  enqueueAct({ kind: "visit", from: "optimizer", to: to.id, reason: "pacing the room", ephemeral: true });
}
function maybeDozeIdle(t) {
  for (const st of stList) {
    if (isBusy(st) || st.active) continue;
    if (st.bot && ((st.bot.doing || []).length || (st.bot.waiting || []).length)) continue;
    if (t - (st._lastDoze || 0) < 40) continue;
    if (Math.random() < 0.004) {
      st.act = { kind: "doze", t0: t, t1: t + 5 + Math.random() * 4, phase: "stay", from: st.orbBase.clone(), to: st.orbBase.clone() };
      st._lastDoze = t;
    }
  }
}

function tickLive(t, dt) {
  orbsMoved = false;
  tickActs(t);
  tickPace(t);
  maybeDozeIdle(t);
  tickChatter(t);
  tickPackets(t);
  tickFx(t, dt);
  twinkleCity(t);
  if (t - lastDayCheck > 30) { lastDayCheck = t; applyDaypart(); }
  if (t - lastGame > 0.8 && window.__gamePaint) {
    lastGame = t;
    window.__gamePaint.paintGame(t);
    window.__gamePaint.gameTex.needsUpdate = true;
  }
  for (const st of stList) {
    if (st.act && st.act.kind !== "doze" && st.act.kind !== "stretch" && st.act.kind !== "spin") orbsMoved = true;
    else if (st._leanU) orbsMoved = true;
  }
}

applyDaypart(true);

let labelsDirty = true;
const lastCamPos = new THREE.Vector3(Infinity, 0, 0);
const lastCamQuat = new THREE.Quaternion();
const IDLE_FRAME_MS = 1000 / 30;
let lastFrame = 0, prevT = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const minGap = now < boostUntil ? 0 : IDLE_FRAME_MS - 2;
  if (now - lastFrame < minGap) return;
  lastFrame = now;
  const t = now / 1000;
  const dt = Math.min(Math.max(t - prevT, 0), 0.1);
  prevT = t;

  tickCamera(now);
  const camMoved = labelsDirty || fly || !camera.position.equals(lastCamPos) || !camera.quaternion.equals(lastCamQuat);
  if (camMoved) {
    lastCamPos.copy(camera.position);
    lastCamQuat.copy(camera.quaternion);
    // orbs live in world space, so a camera quaternion is enough to billboard the face
    for (const st of stList) st.orb.face.quaternion.copy(camera.quaternion);
  }

  tickLive(t, dt);
  for (let i = 0; i < stList.length; i++) animateOrb(stList[i], i, t, dt);
  glowShell.instanceMatrix.needsUpdate = true;
  if (glowShell.instanceColor) glowShell.instanceColor.needsUpdate = true;
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;

  renderer.render(scene, camera);
  const labelsNow = camMoved || orbsMoved || talking;
  if (labelsNow) {
    labelsDirty = false;
    updateStems();
    labelRenderer.render(scene, camera);
  }
}
requestAnimationFrame(frame);

function onResize() {
  const w = wrap.clientWidth, h = Math.max(wrap.clientHeight, 1);
  camera.fov = isNarrow() ? 60 : 52;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(w, h);
  labelRenderer.setSize(w, h);
  labelsDirty = true;
  boost(300);
}
window.addEventListener("resize", onResize);

loadSnapshot();

// hide loader once first frame + textures have a moment
requestAnimationFrame(() => {
  setTimeout(() => loading.classList.add("hide"), 400);
});
