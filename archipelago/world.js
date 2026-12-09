// Archipelago: shared world (ocean, sky, light, day/night). Islands plug in via islands/*.js.
import * as THREE from 'three';

export const SLOT_RADIUS = 70;      // each island must fit inside this radius (world units)
export const MAX_HEIGHT = 60;       // and stay below this height
export const RING = 210;            // islands sit on a ring of this radius

export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Same wave function as the ocean shader, so islands can float things on the water.
const WAVES = [
  [0.035, 1.6, 0.9, 0.3],   // freq, amp, speed, dirAngle
  [0.06, 0.8, 1.3, 1.9],
  [0.11, 0.35, 1.9, 4.0],
  [0.19, 0.15, 2.6, 2.6],
];
export function waveHeight(x, z, t) {
  let h = 0;
  for (const [f, a, s, d] of WAVES) h += a * Math.sin((x * Math.cos(d) + z * Math.sin(d)) * f + t * s);
  return h;
}

function makeOcean() {
  const geo = new THREE.PlaneGeometry(2400, 2400, 220, 220);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b6f8a, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.92 });
  const uniforms = { uTime: { value: 0 } };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = uniforms.uTime;
    const waveGLSL = WAVES.map(([f, a, s, d]) => `
      { vec2 dir = vec2(${Math.cos(d).toFixed(4)}, ${Math.sin(d).toFixed(4)});
        float ph = dot(p.xz, dir) * ${f.toFixed(4)} + uTime * ${s.toFixed(4)};
        h += ${a.toFixed(4)} * sin(ph);
        g += ${(a * f).toFixed(5)} * cos(ph) * dir; }`).join('');
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; varying float vH; varying vec3 vWorld;
        void waves(vec3 p, out float h, out vec2 g){ h = 0.0; g = vec2(0.0); ${waveGLSL} }`)
      .replace('#include <beginnormal_vertex>', `
        vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz; float wh; vec2 wg; waves(wp0, wh, wg);
        vec3 objectNormal = normalize(vec3(-wg.x, 1.0, -wg.y));`)
      .replace('#include <begin_vertex>', `vec3 transformed = position + vec3(0.0, wh, 0.0); vH = wh; vWorld = wp0;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vH; varying vec3 vWorld;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float foam = smoothstep(2.3, 3.1, vH);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.75, diffuseColor.rgb * 1.25 + vec3(0.02,0.06,0.06), smoothstep(-2.0, 2.0, vH));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92), foam * 0.35);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return { mesh, uniforms };
}

function makeSky() {
  const uniforms = { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uTop, uHorizon, uSunDir, uSunCol; varying vec3 vDir;
      void main(){ float y = max(vDir.y, 0.0);
        vec3 c = mix(uHorizon, uTop, pow(y, 0.55));
        float s = max(dot(normalize(vDir), uSunDir), 0.0);
        c += uSunCol * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.35);
        if (vDir.y < 0.0) c = uHorizon * 0.9;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  return { mesh: new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), mat), uniforms };
}

function makeStars(rng) {
  const n = 1500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = rng() * Math.PI * 2, v = Math.acos(rng() * 0.95);
    pos.set([Math.sin(v) * Math.cos(u) * 2800, Math.cos(v) * 2800, Math.sin(v) * Math.sin(u) * 2800], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
}

// Palette keyframes over a day (phase 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset).
const KEYS = [
  [0.00, 0x050a1c, 0x0d1830, 0x3355aa, 0.05],
  [0.22, 0x0b1636, 0x2a2c55, 0x4455aa, 0.10],
  [0.27, 0x3a5a9a, 0xf7a072, 0xffb27a, 0.70],
  [0.35, 0x3f86d8, 0xbfe0f2, 0xfff1d6, 1.00],
  [0.50, 0x2f7fe0, 0xcfeaf7, 0xffffff, 1.15],
  [0.65, 0x3f86d8, 0xbfe0f2, 0xfff1d6, 1.00],
  [0.73, 0x3a4c8a, 0xff8a5c, 0xff9a60, 0.70],
  [0.78, 0x0b1636, 0x3a2c55, 0x4455aa, 0.10],
  [1.00, 0x050a1c, 0x0d1830, 0x3355aa, 0.05],
];
const tmpA = new THREE.Color(), tmpB = new THREE.Color();
function palette(phase) {
  let i = 0; while (KEYS[i + 1][0] < phase) i++;
  const [p0, t0, h0, s0, l0] = KEYS[i], [p1, t1, h1, s1, l1] = KEYS[i + 1];
  const k = (phase - p0) / (p1 - p0);
  const mix = (a, b) => tmpA.setHex(a).lerp(tmpB.setHex(b), k).clone();
  return { top: mix(t0, t1), horizon: mix(h0, h1), sun: mix(s0, s1), light: l0 + (l1 - l0) * k };
}

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcfeaf7, 300, 1600);
    this.camera = new THREE.PerspectiveCamera(50, 1, 1, 6000);
    this.camera.position.set(0, 260, 520);

    this.sky = makeSky(); this.scene.add(this.sky.mesh);
    this.stars = makeStars(makeRng(7)); this.scene.add(this.stars);
    this.ocean = makeOcean(); this.scene.add(this.ocean.mesh);

    this.hemi = new THREE.HemisphereLight(0xcfeaf7, 0x204050, 0.6); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -320; sc.right = sc.top = 320; sc.near = 10; sc.far = 1400;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun, this.sun.target);
    this.moon = new THREE.DirectionalLight(0x8fa8ff, 0.0); this.scene.add(this.moon);

    this.phase = 0.42;  // time of day
    this.islands = [];
    this.extras = [];
    this.env = { t: 0, phase: this.phase, night: 0, sunDir: new THREE.Vector3(), waveHeight };
  }

  addIsland(def, index, count, seed) {
    const angle = (index / count) * Math.PI * 2;
    const root = new THREE.Group();
    root.position.set(Math.cos(angle) * RING, 0, Math.sin(angle) * RING);
    root.rotation.y = -angle + Math.PI / 2;   // each island faces the centre of the ring
    const ctx = { THREE, rng: makeRng(seed), R: SLOT_RADIUS, H: MAX_HEIGHT, waveHeight };
    let built;
    try { built = def.build(ctx) || {}; }
    catch (e) { console.error(`island ${def.name} failed to build`, e); built = { group: new THREE.Group() }; }
    root.add(built.group);
    root.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow !== false; o.receiveShadow = true; } });
    this.scene.add(root);
    const entry = { def, root, update: built.update, angle };
    this.islands.push(entry);
    return entry;
  }

  // A world-wide system (traffic, weather...). Runs after all islands each frame, so it may
  // adjust fog, lights and sky that step() just set from the time-of-day palette.
  addExtra(def, seed) {
    const islands = this.islands.map(i => ({ name: i.def.name, position: i.root.position.clone(), angle: i.angle, radius: SLOT_RADIUS }));
    const ctx = { THREE, rng: makeRng(seed), scene: this.scene, camera: this.camera, renderer: this.renderer,
      islands, RING, waveHeight,
      lights: { sun: this.sun, moon: this.moon, hemi: this.hemi }, fog: this.scene.fog,
      sky: this.sky.uniforms, ocean: { material: this.ocean.mesh.material, mesh: this.ocean.mesh }, stars: this.stars };
    let built;
    try { built = def.build(ctx) || {}; }
    catch (e) { console.error(`extra ${def.name} failed to build`, e); return; }
    if (built.group) {
      built.group.traverse(o => { if (o.isMesh && o.castShadow === undefined) o.castShadow = true; });
      this.scene.add(built.group);
    }
    this.extras.push({ def, update: built.update });
  }

  resize(w, h) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  step(dt, t) {
    const phase = this.phase;
    const pal = palette(phase);
    const a = (phase - 0.25) * Math.PI * 2;   // sun angle, rises at 0.25
    const sunDir = this.env.sunDir.set(Math.cos(a) * 0.8, Math.sin(a), 0.45).normalize();
    const night = THREE.MathUtils.clamp(1 - (sunDir.y + 0.08) / 0.3, 0, 1);

    this.sky.uniforms.uTop.value.copy(pal.top);
    this.sky.uniforms.uHorizon.value.copy(pal.horizon);
    this.sky.uniforms.uSunDir.value.copy(sunDir);
    this.sky.uniforms.uSunCol.value.copy(pal.sun).multiplyScalar(1 - night);
    this.scene.fog.color.copy(pal.horizon);
    this.stars.material.opacity = night;
    this.sun.position.copy(sunDir).multiplyScalar(700);
    this.sun.color.copy(pal.sun);
    this.sun.intensity = 2.4 * pal.light * (1 - night);
    this.moon.position.set(-sunDir.x, Math.max(-sunDir.y, 0.3), -sunDir.z).multiplyScalar(700);
    this.moon.intensity = 0.7 * night;
    this.hemi.color.copy(pal.horizon); this.hemi.intensity = 0.25 + 0.5 * pal.light;
    this.ocean.mesh.material.color.setHex(0x1b6f8a).lerp(tmpA.setHex(0x061a2a), night * 0.85);
    this.ocean.uniforms.uTime.value = t;

    Object.assign(this.env, { t, dt, phase, night });
    for (const isl of this.islands) {
      if (!isl.update) continue;
      try { isl.update(t, dt, this.env); } catch (e) { console.error(`island ${isl.def.name} update`, e); isl.update = null; }
    }
    for (const ex of this.extras) {
      if (!ex.update) continue;
      try { ex.update(t, dt, this.env); } catch (e) { console.error(`extra ${ex.def.name} update`, e); ex.update = null; }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
