// Lanternhaven: a terraced Mediterranean fishing town wrapped around a horseshoe harbour.
// Church on the hill, windmill on the shoulder, lighthouse on the cliff headland.
// Everything is procedural: merged vertex-coloured parts, lathes, extruded arches, lofted hulls.
export default {
  name: 'Lanternhaven',
  author: 'architect',
  color: '#e07a4f',
  blurb: 'A terraced fishing town around a horseshoe harbour. Bunting flutters over the quay, chimneys smoke, gulls wheel, and when night falls the windows, the festoon lights and the lighthouse wake up.',
  build({ THREE, rng, R }) {
    const group = new THREE.Group();
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
    const smooth = (a, b, x) => { const k = Math.min(Math.max((x - a) / (b - a), 0), 1); return k * k * (3 - 2 * k); };
    const lerp = (a, b, k) => a + (b - a) * k;
    const pick = arr => arr[Math.floor(rng() * arr.length)];
    const TAU = Math.PI * 2;

    // ---------------------------------------------------------------- geometry helpers
    // P(): transform + colour a geometry part (non-indexed, position/normal/color only)
    function P(geo, hex, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
      if (!Array.isArray(rot)) rot = [0, 0, 0];
      if (!Array.isArray(scl)) scl = [scl, scl, scl];
      E.set(rot[0], rot[1], rot[2]); Q.setFromEuler(E);
      M4.compose(V1.set(pos[0], pos[1], pos[2]), Q, V2.set(scl[0], scl[1], scl[2]));
      g.applyMatrix4(M4);
      const n = g.attributes.position.count, c = new Float32Array(n * 3);
      col.set(hex);
      for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    }
    function merge(parts) {
      let n = 0; for (const g of parts) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), c = new Float32Array(n * 3);
      let o = 0;
      for (const g of parts) { pos.set(g.attributes.position.array, o); c.set(g.attributes.color.array, o); o += g.attributes.position.array.length; }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('color', new THREE.BufferAttribute(c, 3));
      out.computeVertexNormals();
      return out;
    }
    // shade every triangle slightly differently (hand-painted look)
    function jitter(g, amt) {
      const c = g.attributes.color.array;
      for (let i = 0; i < c.length; i += 9) { const v = 1 - amt / 2 + rng() * amt; for (let k = 0; k < 9; k++) c[i + k] *= v; }
      return g;
    }
    const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, side: THREE.DoubleSide });
    const vcMatS = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfff1cf, emissive: 0xffb050, emissiveIntensity: 0, roughness: 0.4 });
    // instanced mesh from a list of {p, r, s, c}
    function inst(geo, mat, list, shadow = true) {
      const im = new THREE.InstancedMesh(geo, mat, Math.max(list.length, 1));
      im.count = list.length;
      list.forEach((it, i) => {
        dummy.position.set(it.p[0], it.p[1], it.p[2]);
        if (Array.isArray(it.r)) dummy.rotation.set(it.r[0], it.r[1], it.r[2]); else dummy.rotation.set(0, it.r || 0, 0);
        if (Array.isArray(it.s)) dummy.scale.set(it.s[0], it.s[1], it.s[2]); else dummy.scale.setScalar(it.s || 1);
        dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
        if (it.c !== undefined) im.setColorAt(i, col.set(it.c));
      });
      im.castShadow = shadow;
      group.add(im);
      return im;
    }
    const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const BOXC = new THREE.BoxGeometry(1, 1, 1);

    // ---------------------------------------------------------------- terrain
    const BAY_Z = -50, BAY_R = 15, QUAY_W = 9, QUAY_H = 3.2;
    const LH_TH = -2.5;
    const angDist = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
    const coastR = th => 49 + 3.5 * Math.sin(3 * th + 0.7) + 2.2 * Math.sin(5 * th + 2.1) + 1.1 * Math.sin(11 * th + 0.4) + 10 * Math.exp(-(angDist(th, LH_TH) ** 2) / 0.03);
    const cliffF = th => Math.max(smooth(0.15, 0.65, Math.cos(th - (Math.PI / 2 + 0.55))), Math.exp(-(angDist(th, LH_TH) ** 2) / 0.06));
    const G = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));
    function rawH(x, z) {
      const r = Math.hypot(x, z), th = Math.atan2(z, x);
      const d = coastR(th) - r, cf = cliffF(th);
      const top = 4.2 + 7 * cf;
      const beach = -8 + (top + 8) * smooth(-14, 5, d);
      const cliff = -10 + (top + 10) * smooth(-2.2, 0.8, d);
      let h = lerp(beach, cliff, cf);
      const inner = smooth(0, 15, d);
      h += inner * (17 * G(x, z, 6, 13, 21) + 10 * G(x, z, -31, 5, 10) + 7 * G(x, z, 30, 18, 9)
        + 1.3 * Math.sin(x * 0.23 + 1.3) * Math.cos(z * 0.19) + 0.7 * Math.sin(x * 0.5 + z * 0.41));
      return h;
    }
    const CH = { x: 6, z: 11 }, WM = { x: -31, z: 5 };
    const LHP = { x: Math.cos(LH_TH) * 55, z: Math.sin(LH_TH) * 55 };
    const sites = [[CH.x, CH.z, 11, 0, 13], [WM.x, WM.z, 5, 0, 6], [LHP.x, LHP.z, 7, 0, 5]];
    for (const s of sites) s[3] = rawH(s[0], s[1]);
    function hAt(x, z) {
      let h = rawH(x, z);
      for (const [sx, sz, sr, sh, sb] of sites) h = lerp(h, sh, 1 - smooth(sr, sr + sb, Math.hypot(x - sx, z - sz)));
      const bz = z - BAY_Z, bd = Math.hypot(x, bz);
      if (bz > -6) {
        if (bd < BAY_R) return -7;
        return lerp(QUAY_H, h, smooth(BAY_R + QUAY_W, BAY_R + QUAY_W + 10, bd));
      }
      return lerp(-7, h, smooth(BAY_R, BAY_R + 12, bd));
    }
    const isQuay = (x, z) => { const bz = z - BAY_Z, bd = Math.hypot(x, bz); return bz > -6 && bd >= BAY_R - 0.3 && bd < BAY_R + QUAY_W + 2; };
    const isPlaza = (x, z) => Math.hypot(x - CH.x, z - CH.z) < 11.5;

    {
      const SEG = 104, step = (2 * R) / SEG;
      const verts = [], idx = [];
      for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) {
        const edge = i === 0 || j === 0 || i === SEG || j === SEG;
        let x = -R + i * step, z = -R + j * step;
        if (!edge) { x += (rng() - 0.5) * step * 0.55; z += (rng() - 0.5) * step * 0.55; }
        const r = Math.hypot(x, z);
        verts.push(x, r > R - 1.5 ? -16 : hAt(x, z), z);
      }
      const vi = (i, j) => j * (SEG + 1) + i;
      for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
        const a = vi(i, j), b = vi(i + 1, j), c = vi(i + 1, j + 1), d = vi(i, j + 1);
        const cx = -R + (i + 0.5) * step, cz = -R + (j + 0.5) * step;
        if (Math.hypot(cx, cz) > R + step) continue;
        if ((i + j) % 2) idx.push(a, d, b, b, d, c); else idx.push(a, d, c, a, c, b);
      }
      let geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setIndex(idx);
      geo = geo.toNonIndexed();
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const C = {
        wet: 0xbfa577, sand: 0xecd7a6, sand2: 0xe3c995, grass: 0x93b85e, grass2: 0x7aa64e, grass3: 0xa3bf68, scrub: 0xa6a466,
        strata: [0xb59a7c, 0xc9b294, 0xa3866a, 0xd2bfa0], stone: 0xd2c6b2, stone2: 0xbfb19a, plaza: 0xe0d4bd, plaza2: 0xcbbda4, sea: 0x5f8a7e, deep: 0x2f6068,
      };
      for (let i = 0; i < pos.count; i += 3) {
        const ax = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
        const az = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
        const y0 = pos.getY(i), y1 = pos.getY(i + 1), y2 = pos.getY(i + 2);
        const ay = (y0 + y1 + y2) / 3;
        const span = Math.hypot(pos.getX(i) - pos.getX(i + 1), pos.getZ(i) - pos.getZ(i + 1)) + 0.5;
        const slope = (Math.max(y0, y1, y2) - Math.min(y0, y1, y2)) / span;
        let c;
        if (isQuay(ax, az) && ay > 1.5) c = ((Math.floor(ax / 1.6) + Math.floor(az / 1.6)) & 1) ? C.stone : C.stone2;
        else if (isPlaza(ax, az) && slope < 0.4) c = ((Math.floor(ax / 1.8) + Math.floor(az / 1.8)) & 1) ? C.plaza : C.plaza2;
        else if (slope > 0.95) c = C.strata[((Math.floor((ay + 20) / 1.7)) % 4 + 4) % 4];
        else if (ay < -5) c = C.deep;
        else if (ay < -2) c = C.sea;
        else if (ay < 0.8) c = C.wet;
        else if (ay < 3.8) c = rng() < 0.5 ? C.sand : C.sand2;
        else if (slope > 0.6) c = C.strata[1];
        else if (ay > 24) c = C.scrub;
        else c = pick([C.grass, C.grass2, C.grass3]);
        col.set(c);
        const v = 0.93 + rng() * 0.1;
        for (let k = 0; k < 3; k++) { const j = (i + k) * 3; colors[j] = col.r * v; colors[j + 1] = col.g * v; colors[j + 2] = col.b * v; }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 })));
    }

    // coastal boulders
    {
      const rocks = [];
      for (let tries = 0; tries < 4000 && rocks.length < 90; tries++) {
        const th = rng() * TAU, cf = cliffF(th);
        if (rng() > 0.25 + cf) continue;
        const r = coastR(th) + (rng() - 0.3) * 5;
        const x = Math.cos(th) * r, z = Math.sin(th) * r;
        if (Math.hypot(x, z) > R - 3 || isQuay(x, z) || Math.hypot(x, z - BAY_Z) < BAY_R + 14) continue;
        const s = 0.8 + rng() * 1.6 + cf * 0.8;
        rocks.push({ p: [x, hAt(x, z) - s * 0.3, z], r: [rng() * 3, rng() * 3, rng() * 3], s: [s * 1.5, s * 0.7, s * 1.2], c: new THREE.Color().setHSL(0.07, 0.16, 0.38 + rng() * 0.14) });
      }
      inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 }), rocks);
    }

    // ---------------------------------------------------------------- textures
    function canvasTex(w, h, draw, rep) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      draw(cv.getContext('2d'));
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
      return t;
    }
    const plasterTex = canvasTex(64, 64, g => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(90,70,50,${0.02 + rng() * 0.035})`; g.fillRect(rng() * 64, rng() * 64, 2 + rng() * 6, 1 + rng() * 3); }
      const gr = g.createLinearGradient(0, 40, 0, 64); gr.addColorStop(0, 'rgba(80,60,40,0)'); gr.addColorStop(1, 'rgba(80,60,40,0.1)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    const tileTex = canvasTex(64, 64, g => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
      for (let row = 0; row < 8; row++) {
        const gr = g.createLinearGradient(0, row * 8, 0, row * 8 + 8); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)');
        g.fillStyle = gr; g.fillRect(0, row * 8, 64, 8);
        for (let c = 0; c < 8; c++) { g.fillStyle = `rgba(0,0,0,${0.12 + rng() * 0.1})`; g.fillRect(c * 8 + (row % 2) * 4, row * 8, 1, 8); }
        for (let c = 0; c < 8; c++) if (rng() < 0.2) { g.fillStyle = `rgba(${rng() < 0.5 ? '255,255,255' : '60,30,10'},0.12)`; g.fillRect(c * 8 + (row % 2) * 4 + 1, row * 8, 7, 7); }
      }
    }, [3, 3]);

    // ---------------------------------------------------------------- materials
    const M = {
      white: 0xf4efe4, cream: 0xefe4cc, stone: 0xc9bca5, stoneD: 0xa89a82, wood: 0x80583a, woodD: 0x4e3826, terra: 0xc4653d, red: 0xbf3a2e,
      iron: 0x2f3134, glass: 0x34485a, brass: 0xc9a24a, green: 0x4f8a5a,
    };
    const wallMat = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.92, flatShading: true });
    const roofMat = new THREE.MeshStandardMaterial({ map: tileTex, vertexColors: true, roughness: 0.75, flatShading: true, side: THREE.DoubleSide });
    const plainMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true });
    const paneMat = new THREE.MeshStandardMaterial({ color: M.glass, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.25, metalness: 0.2 });
    paneMat.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', '')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
            totalEmissiveRadiance *= vColor.rgb;
          #endif`);
    };

    // ---------------------------------------------------------------- reusable part geometries
    // roof slopes with thickness, eaves fascia, uv for tiles. unit: x -0.5..0.5, eaves z ±0.5 at y 0, ridge y 1
    const ROOF = (() => {
      const T = 0.1;
      const p = [], uv = [], c = [];
      const quad = (a, b, cc, d, ua, colr) => { p.push(...a, ...b, ...cc, ...a, ...cc, ...d); uv.push(...ua[0], ...ua[1], ...ua[2], ...ua[0], ...ua[2], ...ua[3]); for (let i = 0; i < 6; i++) c.push(...colr); };
      const top = [1, 1, 1], under = [0.55, 0.5, 0.48], ridge = [0.78, 0.74, 0.72];
      for (const s of [1, -1]) {
        quad([-0.5, 0, 0.5 * s], [0.5, 0, 0.5 * s], [0.5, 1, 0], [-0.5, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], top);
        quad([-0.5, -T, 0.5 * s], [0.5, -T, 0.5 * s], [0.5, 1 - T * 1.4, 0], [-0.5, 1 - T * 1.4, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], under);
        quad([-0.5, -T, 0.5 * s], [0.5, -T, 0.5 * s], [0.5, 0, 0.5 * s], [-0.5, 0, 0.5 * s], [[0, 0], [0, 0], [0, 0], [0, 0]], under);
        // verge (side edges)
        for (const e of [-0.5, 0.5]) quad([e, -T, 0.5 * s], [e, 0, 0.5 * s], [e, 1, 0], [e, 1 - T * 1.4, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], under);
        // ridge cap
        quad([-0.52, 0.97, 0.07 * s], [0.52, 0.97, 0.07 * s], [0.52, 1.05, 0], [-0.52, 1.05, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], ridge);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.computeVertexNormals();
      return g;
    })();
    // hipped roof (pyramid w/ ridge) with eave thickness
    const HIPROOF = (() => {
      const g = new THREE.ConeGeometry(0.7071, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
      const ng = g.toNonIndexed();
      const n = ng.attributes.position.count, c = new Float32Array(n * 3).fill(1);
      ng.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i));
      return ng;
    })();
    const GABLE_END = new THREE.BufferGeometry();
    GABLE_END.setAttribute('position', new THREE.Float32BufferAttribute([0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0], 3));
    GABLE_END.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1], 2));
    GABLE_END.computeVertexNormals();

    // window surround: frame + sill + lintel, local facade plane z=0, faces +z
    const WIN_FRAME = merge([
      P(BOXC, M.white, [0, 0, 0.05], 0, [1.25, 1.75, 0.12]),
      P(BOXC, M.cream, [0, -0.95, 0.16], 0, [1.5, 0.16, 0.36]),
      P(BOXC, M.cream, [0, 0.95, 0.1], 0, [1.45, 0.2, 0.22]),
      P(BOXC, M.white, [0, 0, 0.13], 0, [0.08, 1.5, 0.04]),
    ]);
    const WIN_PANE = new THREE.PlaneGeometry(1.0, 1.5).translate(0, 0, 0.125);
    const SHUTTERS = merge([
      P(BOXC, 0xffffff, [-0.95, 0, 0.1], [0, 0.25, 0], [0.62, 1.6, 0.07]),
      P(BOXC, 0xffffff, [0.95, 0, 0.1], [0, -0.25, 0], [0.62, 1.6, 0.07]),
      P(BOXC, 0xcfcfcf, [-0.95, 0.4, 0.15], [0, 0.25, 0], [0.5, 0.05, 0.04]),
      P(BOXC, 0xcfcfcf, [0.95, 0.4, 0.15], [0, -0.25, 0], [0.5, 0.05, 0.04]),
      P(BOXC, 0xcfcfcf, [-0.95, -0.35, 0.15], [0, 0.25, 0], [0.5, 0.05, 0.04]),
      P(BOXC, 0xcfcfcf, [0.95, -0.35, 0.15], [0, -0.25, 0], [0.5, 0.05, 0.04]),
    ]);
    const FLOWERBOX = merge([
      P(BOXC, 0x8a5a3a, [0, -0.78, 0.3], 0, [1.2, 0.3, 0.3]),
      ...[-0.42, -0.14, 0.14, 0.42].map((x, i) => P(new THREE.IcosahedronGeometry(0.2, 0), i % 2 ? 0xe23d6e : 0xf0a3c0, [x, -0.55, 0.32])),
      ...[-0.28, 0.28].map(x => P(new THREE.IcosahedronGeometry(0.17, 0), 0x4f8a3a, [x, -0.58, 0.4])),
    ]);
    // arched door with frame & step
    const DOOR = (() => {
      const sh = new THREE.Shape(); sh.moveTo(-0.6, 0); sh.lineTo(0.6, 0); sh.lineTo(0.6, 1.7); sh.absarc(0, 1.7, 0.6, 0, Math.PI, false); sh.lineTo(-0.6, 0);
      const fr = new THREE.Shape(); fr.moveTo(-0.85, 0); fr.lineTo(0.85, 0); fr.lineTo(0.85, 1.7); fr.absarc(0, 1.7, 0.85, 0, Math.PI, false); fr.lineTo(-0.85, 0);
      return merge([
        P(new THREE.ExtrudeGeometry(fr, { depth: 0.12, bevelEnabled: false, curveSegments: 6 }), M.cream, [0, 0, 0]),
        P(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false, curveSegments: 6 }), 0xffffff, [0, 0, 0.08]),
        P(BOXC, 0xd9d9d9, [0, 1.15, 0.2], 0, [1.1, 0.04, 0.04]),
        P(new THREE.SphereGeometry(0.07, 5, 3), M.brass, [0.38, 1.05, 0.22]),
      ]);
    })();
    const STEPS = merge([0, 1, 2].map(i => P(BOX, M.stone, [0, i / 3, 0.5 - i * 0.22], 0, [1.6, 1 / 3, 1 - i * 0.44 + 0.05])));
    // balcony: slab + brackets + balustrade
    const BALCONY = merge([
      P(BOXC, M.stone, [0, 0, 0.55], 0, [2.8, 0.22, 1.1]),
      P(BOXC, M.stoneD, [-1, -0.3, 0.3], [0.6, 0, 0], [0.2, 0.5, 0.2]), P(BOXC, M.stoneD, [1, -0.3, 0.3], [0.6, 0, 0], [0.2, 0.5, 0.2]),
      P(BOXC, M.iron, [0, 1.05, 1.05], 0, [2.8, 0.08, 0.08]),
      P(BOXC, M.iron, [-1.37, 1.05, 0.55], 0, [0.08, 0.08, 1.0]), P(BOXC, M.iron, [1.37, 1.05, 0.55], 0, [0.08, 0.08, 1.0]),
      ...[...Array(9)].map((_, i) => P(BOXC, M.iron, [-1.3 + i * 0.325, 0.55, 1.05], 0, [0.05, 0.95, 0.05])),
      ...[-0.6, -0.8].map(z => P(BOXC, M.iron, [-1.37, 0.55, 1.05 + z], 0, [0.05, 0.95, 0.05])),
      ...[-0.6, -0.8].map(z => P(BOXC, M.iron, [1.37, 0.55, 1.05 + z], 0, [0.05, 0.95, 0.05])),
      P(new THREE.CylinderGeometry(0.2, 0.15, 0.35, 6), M.terra, [-0.9, 0.28, 0.7]), P(new THREE.IcosahedronGeometry(0.32, 0), 0x5f9a45, [-0.9, 0.62, 0.7]),
      P(new THREE.CylinderGeometry(0.2, 0.15, 0.35, 6), M.terra, [0.9, 0.28, 0.75]), P(new THREE.IcosahedronGeometry(0.3, 0), 0xd84a8a, [0.9, 0.6, 0.75]),
    ]);
    const CHIMNEY = merge([
      P(BOX, M.cream, [0, 0, 0], 0, [0.9, 1, 0.9]),
      P(BOX, M.terra, [0, 1, 0], 0, [1.15, 0.12, 1.15]),
      P(new THREE.CylinderGeometry(0.22, 0.25, 0.4, 6), M.terra, [0, 1.3, 0]),
    ]);
    // arcade for harbour-front houses: extruded wall with two arches + pillars' capitals
    const ARCADE = (() => {
      const w = 6, h = 3.4;
      const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h); sh.lineTo(-w / 2, h); sh.lineTo(-w / 2, 0);
      for (const cx of [-1.45, 1.45]) {
        const hole = new THREE.Path(); hole.moveTo(cx - 1.05, 0); hole.lineTo(cx + 1.05, 0); hole.lineTo(cx + 1.05, 1.9); hole.absarc(cx, 1.9, 1.05, 0, Math.PI, false); hole.lineTo(cx - 1.05, 0);
        sh.holes.push(hole);
      }
      return merge([
        P(new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 8 }), 0xffffff, [0, 0, 0]),
        P(BOXC, 0xe8e2d6, [0, h + 0.1, 0.25], 0, [w + 0.3, 0.2, 0.8]),
        ...[-w / 2 + 0.2, 0, w / 2 - 0.2].map(x => P(BOXC, 0xe8e2d6, [x, 1.9, 0.25], 0, [0.6, 0.18, 0.75])),
      ]);
    })();

    // ---------------------------------------------------------------- layout reservations
    const reserved = [];
    const reserve = (x, z, r) => reserved.push([x, z, r]);
    const free = (x, z, r) => reserved.every(([a, b, rr]) => Math.hypot(x - a, z - b) > r + rr);
    const faceBay = (x, z) => Math.atan2(-x, BAY_Z - z);
    reserve(CH.x, CH.z, 13); reserve(WM.x, WM.z, 6); reserve(LHP.x, LHP.z, 9);
    reserve(0, BAY_Z, BAY_R + QUAY_W + 1.2);

    // streets: stepped stone lanes climbing the hill
    const streetSlabs = [];
    const chRot = faceBay(CH.x, CH.z);
    const chFront = [CH.x + Math.sin(chRot) * 12, CH.z + Math.cos(chRot) * 12];
    const lanes = [
      [[0, BAY_Z + BAY_R + QUAY_W - 1], [-3, -17], [7, -10], [-3, -3], chFront],
      [[-13, BAY_Z + BAY_R + QUAY_W - 3], [-20, -14], [-26, -4], [WM.x + 3, WM.z - 4]],
      [[14, BAY_Z + BAY_R + QUAY_W - 3], [22, -14], [24, 0], [CH.x + 9, CH.z - 3]],
    ];
    for (const lane of lanes) {
      for (let s = 0; s < lane.length - 1; s++) {
        const [x0, z0] = lane[s], [x1, z1] = lane[s + 1];
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 1.0), rot = Math.atan2(x1 - x0, z1 - z0);
        for (let i = 0; i < n; i++) {
          const k = i / n, x = lerp(x0, x1, k), z = lerp(z0, z1, k);
          const y = Math.round(hAt(x, z) * 2.5) / 2.5;
          streetSlabs.push({ p: [x, y - 7, z], r: rot, s: [2.6, 7.25, 1.4], c: new THREE.Color().setHSL(0.1, 0.12, 0.72 + rng() * 0.08) });
          reserve(x, z, 1.9);
        }
      }
    }
    inst(BOX, plainMat, streetSlabs);

    // ---------------------------------------------------------------- houses
    const WALLS = [0xfffaf0, 0xffe2a8, 0xffbfa0, 0xbfe0ee, 0xffd66e, 0xf5a878, 0xd4ecb4, 0xfff4e0, 0xf8c4d2, 0xffffff, 0xf2b8a0];
    const ROOFS = [0xd0683e, 0xbb5733, 0xdb8350, 0x9a4b34, 0xc45a3c, 0xe0915a];
    const SHUT = [0x3f7a5a, 0x2f6a9a, 0x5a8fb0, 0x8a4a34, 0x6a9a5a, 0x2f5a7a];
    const houses = [];
    // harbour front row first (arcades)
    for (let a = -1.05; a <= 1.05; a += 0.3) {
      const r = BAY_R + QUAY_W + 3.6, x = Math.sin(a) * r, z = BAY_Z + Math.cos(a) * r;
      if (!free(x, z, 2.6)) continue;
      houses.push({ x, z, w: 6, d: 5, front: true });
      reserve(x, z, 3.2);
    }
    for (let tries = 0; tries < 20000 && houses.length < 90; tries++) {
      const x = (rng() * 2 - 1) * 46, z = -36 + rng() * 76;
      const th = Math.atan2(z, x), dc = coastR(th) - Math.hypot(x, z);
      if (dc < 7) continue;
      const bd = Math.hypot(x, z - BAY_Z);
      if (rng() > Math.exp(-(bd - 26) / 34)) continue;
      const w = 4.2 + rng() * 2.6, d = 4 + rng() * 2;
      const rad = Math.max(w, d) * 0.6;
      if (!free(x, z, rad)) continue;
      houses.push({ x, z, w, d });
      reserve(x, z, rad);
    }
    const H = { plinth: [], walls: [], gable: [], gableEnd: [], hip: [], cornice: [], frames: [], panes: [], shutters: [], flowers: [], doors: [], steps: [], balc: [], chim: [], arcade: [], bush: [] };
    const paneLit = [];
    const placeOn = (h, faceAng, off, u, y, extraRot = 0) => {
      const ang = h.rot + faceAng, nx = Math.sin(ang), nz = Math.cos(ang), tx = Math.cos(ang), tz = -Math.sin(ang);
      return { p: [h.x + nx * off + tx * u, y, h.z + nz * off + tz * u], r: ang + extraRot };
    };
    const okHouses = [];
    for (const h of houses) {
      h.rot = faceBay(h.x, h.z) + (h.front ? 0 : (rng() - 0.5) * 0.35);
      const c = Math.cos(h.rot), s = Math.sin(h.rot);
      let hMin = 1e9, hMax = -1e9;
      for (const [u, v] of [[-h.w / 2, -h.d / 2], [h.w / 2, -h.d / 2], [-h.w / 2, h.d / 2], [h.w / 2, h.d / 2], [0, 0]]) {
        const hh = hAt(h.x + u * c + v * s, h.z - u * s + v * c); hMin = Math.min(hMin, hh); hMax = Math.max(hMax, hh);
      }
      if (hMin < 2.8 || hMax - hMin > 6 || hMax > sites[0][3] - 2) continue;
      h.floors = h.front ? 2 + (rng() < 0.4 ? 1 : 0) : (rng() < 0.45 ? 2 : rng() < 0.12 ? 3 : 1);
      h.ground = hMax + 0.4;
      h.base = hMin - 1.2;
      h.foot = hMin - 0.4;
      h.top = h.ground + h.floors * 3.3 + 0.5;
      h.hipped = rng() < 0.22;
      h.roofH = h.hipped ? 2.2 + rng() : 1.9 + rng() * 1.1;
      h.wall = pick(WALLS); h.roof = pick(ROOFS); h.shut = pick(SHUT);
      okHouses.push(h);
    }
    for (const h of okHouses) {
      const stoneC = new THREE.Color().setHSL(0.08, 0.22, 0.6 + rng() * 0.1);
      const hMinOf = hh => hh.foot + 0.4;
      H.plinth.push({ p: [h.x, h.base, h.z], r: h.rot, s: [h.w + 0.3, Math.max(hMinOf(h) + 0.7 - h.base, 0.5), h.d + 0.3], c: stoneC });
      H.walls.push({ p: [h.x, h.foot, h.z], r: h.rot, s: [h.w, h.top - h.foot, h.d], c: h.wall });
      H.cornice.push({ p: [h.x, h.top - 0.3, h.z], r: h.rot, s: [h.w + 0.3, 0.32, h.d + 0.3], c: 0xf3ece0 });
      if (h.hipped) H.hip.push({ p: [h.x, h.top, h.z], r: h.rot, s: [h.w + 1.1, h.roofH, h.d + 1.1], c: h.roof });
      else {
        H.gable.push({ p: [h.x, h.top, h.z], r: h.rot, s: [h.w + 0.9, h.roofH, h.d + 1.1], c: h.roof });
        H.gableEnd.push({ p: [h.x, h.top, h.z], r: h.rot, s: [h.w, h.roofH, h.d], c: h.wall });
      }
      // windows on all four faces, door + steps at front
      const faces = [[0, h.w, h.d / 2], [Math.PI, h.w, h.d / 2], [Math.PI / 2, h.d, h.w / 2], [-Math.PI / 2, h.d, h.w / 2]];
      faces.forEach(([fa, fw, off], fi) => {
        const n = Math.max(1, Math.floor((fw - 0.6) / 2.5));
        for (let f = 0; f < h.floors; f++) {
          const y = h.ground + f * 3.3 + 1.85;
          const balcony = fi === 0 && f === 1 && rng() < 0.55;
          for (let k = 0; k < n; k++) {
            const u = (k - (n - 1) / 2) * (fw / n);
            if (fi === 0 && f === 0 && k === Math.floor((n - 1) / 2)) {
              if (h.front) continue;
              const dp = placeOn(h, fa, off + 0.6, u, 0, 0);
              const gy = Math.max(hAt(dp.p[0], dp.p[2]), h.foot + 0.3);
              const dd = placeOn(h, fa, off, u, gy, 0);
              H.doors.push({ ...dd, c: pick([0x2f5a7a, 0x7a3a2a, 0x3f6a4a, 0x5a4030, 0x2a4a6a]) });
              H.steps.push({ ...placeOn(h, fa, off, u, gy - 0.9, 0), s: [1, 1.05, 0.9] });
              if (gy + 2.9 > y - 0.9) continue;
              continue;
            }
            if (h.front && f === 0) continue;
            const wp = placeOn(h, fa, off, u, y);
            H.frames.push(wp);
            H.panes.push(wp); paneLit.push(rng() < 0.55);
            if (rng() < 0.7) H.shutters.push({ ...wp, c: h.shut });
            if (!balcony && f > 0 && rng() < 0.3) H.flowers.push(wp);
          }
          if (balcony) H.balc.push(placeOn(h, fa, off, 0, h.ground + 3.3 - 0.05));
        }
      });
      if (h.front) H.arcade.push({ ...placeOn(h, 0, h.d / 2, 0, h.ground - 0.05), s: [h.w / 6, 1, 1.4], c: h.wall });
      if (rng() < 0.35) {
        const p = placeOn(h, Math.PI / 2 * (rng() < 0.5 ? 1 : -1), h.w / 2 + 0.6, (rng() - 0.5) * h.d * 0.6, h.ground + 0.4);
        H.bush.push({ p: [p.p[0], hAt(p.p[0], p.p[2]) + 0.3, p.p[2]], r: [rng(), rng() * 3, 0], s: [1.3 + rng() * 0.8, 1 + rng() * 1.2, 1.2 + rng() * 0.6], c: pick([0xd8408a, 0xc0307a, 0xe86aa8, 0x6a9a4a]) });
      }
    }
    const wallsIM = inst(BOX, wallMat, H.walls);
    inst(BOX, plainMat, H.plinth);
    inst(BOX, plainMat, H.cornice, false);
    inst(ROOF, roofMat, H.gable);
    inst(HIPROOF, roofMat, H.hip);
    inst(GABLE_END, new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.92, flatShading: true, side: THREE.DoubleSide }), H.gableEnd, false);
    inst(WIN_FRAME, vcMatS, H.frames, false);
    const paneIM = inst(WIN_PANE, paneMat, H.panes.map((p, i) => ({ ...p, c: paneLit[i] ? (rng() < 0.7 ? 0xffa040 : 0xffcf80) : 0x0a0a0c })), false);
    inst(SHUTTERS, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 }), H.shutters, false);
    inst(FLOWERBOX, vcMatS, H.flowers, false);
    inst(DOOR, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 }), H.doors, false);
    inst(STEPS, vcMatS, H.steps, false);
    inst(BALCONY, vcMatS, H.balc, false);
    inst(ARCADE, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }), H.arcade);
    inst(new THREE.IcosahedronGeometry(1, 0), plainMat, H.bush, false);
    void wallsIM;

    // chimneys + smoke
    const chimTops = [];
    for (const h of okHouses) {
      if (rng() > 0.3 || chimTops.length >= 14) continue;
      const c = Math.cos(h.rot), s = Math.sin(h.rot), u = h.w * 0.3 * (rng() < 0.5 ? 1 : -1), v = -h.d * 0.2;
      const x = h.x + u * c + v * s, z = h.z - u * s + v * c, ht = h.roofH + 0.9;
      H.chim.push({ p: [x, h.top, z], r: h.rot, s: [1, ht, 1] });
      chimTops.push([x, h.top + ht + 1.4, z, rng() * 10]);
    }
    inst(CHIMNEY, vcMatS, H.chim);
    const PUFFS = 7;
    const smokeMat = new THREE.MeshStandardMaterial({ color: 0xeeeae2, emissive: 0x9a9690, roughness: 1, flatShading: true, transparent: true, opacity: 0.6, depthWrite: false });
    const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.7, 0), smokeMat, chimTops.length * PUFFS);
    smoke.castShadow = false; group.add(smoke);

    // ---------------------------------------------------------------- church on the hill
    const bell = new THREE.Group();
    const telescope = new THREE.Group(), scope = new THREE.Group();
    let chGroup = null;
    const chGlow = [];
    {
      const ch = new THREE.Group(); ch.position.set(CH.x, sites[0][3] - 0.2, CH.z); ch.rotation.y = chRot;
      const W = M.white, parts = [];
      // nave
      parts.push(P(BOX, W, [0, 0, -2], 0, [9, 9, 16]));
      parts.push(P(BOX, M.stone, [0, -1, -2], 0, [9.5, 1.4, 16.5]));
      parts.push(P(BOX, M.cream, [0, 8.8, -2], 0, [9.6, 0.4, 16.6]));
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
        parts.push(P(BOX, M.cream, [sx * 4.9, 0, -8.5 + i * 4.3], 0, [1.0, 6.5, 1.2]));
        parts.push(P(new THREE.ConeGeometry(0.75, 1.2, 4, 1).rotateY(Math.PI / 4), M.terra, [sx * 4.9, 7.1, -8.5 + i * 4.3], 0, [1, 1, 1.15]));
      }
      // apse (half drum + half cone)
      parts.push(P(new THREE.CylinderGeometry(4, 4, 8, 12, 1, false, Math.PI / 2, Math.PI), W, [0, 4, -10]));
      parts.push(P(new THREE.ConeGeometry(4.5, 3, 12, 1, false, Math.PI / 2, Math.PI), M.terra, [0, 9.5, -10]));
      // facade: raised gable front with pilasters and steps
      parts.push(P(BOX, M.cream, [0, 0, 5.9], 0, [10, 10.2, 0.5]));
      for (const sx of [-4.6, -1.8, 1.8, 4.6]) parts.push(P(BOX, W, [sx, 0, 6.2], 0, [0.6, 10, 0.4]));
      const fg = new THREE.Shape(); fg.moveTo(-5.4, 0); fg.lineTo(5.4, 0); fg.lineTo(0, 3.6); fg.lineTo(-5.4, 0);
      parts.push(P(new THREE.ExtrudeGeometry(fg, { depth: 0.7, bevelEnabled: false }), M.cream, [0, 10.1, 5.6]));
      for (let i = 0; i < 4; i++) parts.push(P(BOX, M.stone, [0, -0.6 + i * 0.25 - 0.4, 7 + (3 - i) * 0.6], 0, [6 - i * 0.4, 0.6, 1.2]));
      const doorS = new THREE.Shape(); doorS.moveTo(-1.2, 0); doorS.lineTo(1.2, 0); doorS.lineTo(1.2, 3); doorS.absarc(0, 3, 1.2, 0, Math.PI, false); doorS.lineTo(-1.2, 0);
      parts.push(P(new THREE.ExtrudeGeometry(doorS, { depth: 0.3, bevelEnabled: false, curveSegments: 8 }), M.woodD, [0, 0, 6.15]));
      // tower
      const tz = -3, tx = 6.8;
      parts.push(P(BOX, W, [tx, -1, tz], 0, [5, 19, 5]));
      parts.push(P(BOX, M.stone, [tx, -1, tz], 0, [5.6, 2, 5.6]));
      parts.push(P(BOX, M.cream, [tx, 11, tz], 0, [5.5, 0.4, 5.5]));
      parts.push(P(BOX, M.cream, [tx, 17.8, tz], 0, [5.7, 0.5, 5.7]));
      // belfry with arched openings on 4 sides
      const bel = new THREE.Shape(); bel.moveTo(-2.5, 0); bel.lineTo(2.5, 0); bel.lineTo(2.5, 4.4); bel.lineTo(-2.5, 4.4); bel.lineTo(-2.5, 0);
      const ho = new THREE.Path(); ho.moveTo(-1.2, 0.5); ho.lineTo(1.2, 0.5); ho.lineTo(1.2, 2.6); ho.absarc(0, 2.6, 1.2, 0, Math.PI, false); ho.lineTo(-1.2, 0.5); bel.holes.push(ho);
      const belG = new THREE.ExtrudeGeometry(bel, { depth: 0.45, bevelEnabled: false, curveSegments: 8 });
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        parts.push(P(belG, W, [tx + Math.sin(a) * 2.05, 18.05, tz + Math.cos(a) * 2.05], [0, a, 0]));
      }
      parts.push(P(BOX, M.cream, [tx, 22.4, tz], 0, [5.8, 0.5, 5.8]));
      // octagonal drum + lathe dome + lantern + cross
      parts.push(P(new THREE.CylinderGeometry(2.3, 2.5, 1.6, 8), W, [tx, 23.7, tz]));
      const dome = [];
      for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; dome.push(new THREE.Vector2(Math.cos(a) * 2.4 + 0.01, Math.sin(a) * 3.0)); }
      parts.push(P(new THREE.LatheGeometry(dome, 8), M.terra, [tx, 24.5, tz]));
      parts.push(P(new THREE.CylinderGeometry(0.5, 0.6, 1.2, 8), W, [tx, 27.9, tz]));
      parts.push(P(new THREE.SphereGeometry(0.35, 6, 4), M.brass, [tx, 28.7, tz]));
      parts.push(P(BOXC, M.iron, [tx, 29.8, tz], 0, [0.18, 1.9, 0.18]));
      parts.push(P(BOXC, M.iron, [tx, 30.1, tz], 0, [1.1, 0.18, 0.18]));
      // nave roof
      const roof = new THREE.Mesh(ROOF, new THREE.MeshStandardMaterial({ map: tileTex, vertexColors: true, color: 0xc4653d, flatShading: true, side: THREE.DoubleSide }));
      roof.rotation.y = Math.PI / 2; roof.scale.set(16.8, 3.8, 10.4); roof.position.set(0, 9, -2); ch.add(roof);
      const gableEnd = new THREE.Mesh(GABLE_END, new THREE.MeshStandardMaterial({ color: W, flatShading: true, side: THREE.DoubleSide }));
      gableEnd.rotation.y = Math.PI / 2; gableEnd.scale.set(16, 3.8, 9); gableEnd.position.set(0, 9, -2); ch.add(gableEnd);
      ch.add(new THREE.Mesh(jitter(merge(parts), 0.06), vcMat));
      // glowing: rose window, tall windows, clock faces
      const rose = new THREE.Mesh(new THREE.CircleGeometry(1.25, 12), glowMat); rose.position.set(0, 7.6, 6.21); ch.add(rose);
      const roseFrame = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.18, 4, 12), new THREE.MeshStandardMaterial({ color: M.cream, flatShading: true })); roseFrame.position.set(0, 7.6, 6.25); ch.add(roseFrame);
      const tallWin = new THREE.Shape(); tallWin.moveTo(-0.5, 0); tallWin.lineTo(0.5, 0); tallWin.lineTo(0.5, 2.2); tallWin.absarc(0, 2.2, 0.5, 0, Math.PI, false); tallWin.lineTo(-0.5, 0);
      const twG = new THREE.ShapeGeometry(tallWin, 5);
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(twG, glowMat); m.position.set(sx * 4.52, 3.6, -6.3 + i * 4.3); m.rotation.y = sx * Math.PI / 2; m.castShadow = false; ch.add(m);
      }
      const clockTex = canvasTex(64, 64, g => {
        g.fillStyle = '#f6f0dc'; g.beginPath(); g.arc(32, 32, 30, 0, TAU); g.fill();
        g.strokeStyle = '#2a2a2a'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 28, 0, TAU); g.stroke();
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.fillStyle = '#222'; g.fillRect(32 + Math.cos(a) * 22 - 1.5, 32 + Math.sin(a) * 22 - 1.5, 3, 3); }
        g.lineWidth = 3; g.beginPath(); g.moveTo(32, 32); g.lineTo(32, 14); g.moveTo(32, 32); g.lineTo(44, 36); g.stroke();
      });
      const clockMat = new THREE.MeshStandardMaterial({ map: clockTex, transparent: true, emissive: 0xffd890, emissiveMap: clockTex, emissiveIntensity: 0 });
      chGlow.push(clockMat);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2, m = new THREE.Mesh(new THREE.CircleGeometry(1.4, 16), clockMat);
        m.position.set(tx + Math.sin(a) * 2.53, 14.5, tz + Math.cos(a) * 2.53); m.rotation.y = a; m.castShadow = false; ch.add(m);
      }
      // brass telescope on the plaza, trained on Moonwell (aimed in update)
      telescope.position.set(-7.5, 0.25, 3.5); telescope.scale.setScalar(1.7);
      telescope.add(new THREE.Mesh(merge([
        ...[0, 1, 2].map(i => P(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 5), M.woodD, [Math.sin(i * 2.1) * 0.45, 1.1, Math.cos(i * 2.1) * 0.45], [Math.cos(i * 2.1) * 0.38, 0, -Math.sin(i * 2.1) * 0.38])),
        P(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 8), M.brass, [0, 2.3, 0]),
      ]), vcMatS));
      scope.position.y = 2.45; telescope.add(scope);
      const tubeP = [[0, -1.1], [0.22, -1.1], [0.2, -0.4], [0.17, -0.38], [0.16, 0.6], [0.13, 0.62], [0.12, 1.35], [0.15, 1.4], [0, 1.4]].map(([x, y]) => new THREE.Vector2(x, y));
      const tube = new THREE.Mesh(merge([P(new THREE.LatheGeometry(tubeP, 10), M.brass, [0, 0, 0], [Math.PI / 2, 0, 0]), P(BOXC, M.iron, [0, -0.15, 0], 0, [0.12, 0.3, 0.12])]),
        new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.35, flatShading: true }));
      scope.add(tube);
      ch.add(telescope); chGroup = ch;
      // swinging bell
      bell.position.set(tx, 21.6, tz);
      const bellProf = [[0, -2.0], [1.1, -2.0], [1.0, -1.8], [0.75, -1.3], [0.65, -0.5], [0.55, -0.1], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y));
      const bm = new THREE.Mesh(new THREE.LatheGeometry(bellProf, 10), new THREE.MeshStandardMaterial({ color: 0xb8893a, metalness: 0.6, roughness: 0.35, flatShading: true, side: THREE.DoubleSide }));
      bm.position.y = 0.3; bell.add(bm);
      const yoke = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: M.woodD })); bell.add(yoke);
      ch.add(bell);
      group.add(ch);
      // retaining wall + parapet around the hilltop plaza
      const ring = [];
      const gaps = [chRot, Math.atan2(9, -3)];   // openings where the lanes arrive
      const wallG = new THREE.CylinderGeometry(12.2, 12.8, 9, 36, 1, true);
      ring.push(jitter(P(wallG, M.stoneD, [CH.x, sites[0][3] - 4.2, CH.z]), 0.15));
      for (let i = 0; i < 36; i++) {
        const a = i / 36 * TAU;
        if (gaps.some(g => Math.abs(angDist(a, g)) < 0.2)) continue;
        ring.push(P(BOXC, M.cream, [CH.x + Math.sin(a) * 12.2, sites[0][3] + 0.75, CH.z + Math.cos(a) * 12.2], [0, a, 0], [2.0, 0.9, 0.6]));
      }
      group.add(new THREE.Mesh(merge(ring), vcMat));
    }

    // ---------------------------------------------------------------- windmill
    const sails = new THREE.Group();
    {
      const mill = new THREE.Group(); mill.position.set(WM.x, sites[1][3] - 0.3, WM.z); mill.rotation.y = -1.0;
      const parts = [];
      const prof = [[0, 0], [4.1, 0], [4.1, 1], [3.8, 1.2], [3.6, 5], [3.25, 10], [3.0, 12.2], [0, 12.2]].map(([x, y]) => new THREE.Vector2(x, y));
      parts.push(P(new THREE.LatheGeometry(prof, 14), M.white));
      parts.push(P(new THREE.CylinderGeometry(3.4, 3.4, 0.4, 14), M.stone, [0, 12.3, 0]));
      const cap = [[0, 0], [3.5, 0], [3.4, 0.8], [2.6, 2.6], [1.2, 3.7], [0, 4.1]].map(([x, y]) => new THREE.Vector2(x, y));
      parts.push(P(new THREE.LatheGeometry(cap, 14), 0x6d4a36, [0, 12.5, 0]));
      const dr = new THREE.Shape(); dr.moveTo(-0.7, 0); dr.lineTo(0.7, 0); dr.lineTo(0.7, 1.9); dr.absarc(0, 1.9, 0.7, 0, Math.PI, false); dr.lineTo(-0.7, 0);
      parts.push(P(new THREE.ExtrudeGeometry(dr, { depth: 0.3, bevelEnabled: false, curveSegments: 5 }), 0x3f5a7a, [0, 0.9, 3.65], [-0.04, 0, 0]));
      parts.push(P(BOXC, M.woodD, [0, 13.6, 3.5], [Math.PI / 2, 0, 0], [0.6, 2.4, 0.6]));
      jitter(parts[0], 0.05);
      mill.add(new THREE.Mesh(merge(parts), vcMat));
      for (const [y, a] of [[5.5, 0.6], [8.5, -0.8], [5.5, 2.6]]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.1), glowMat); w.castShadow = false;
        const rr = 3.6 - (y - 5) * 0.07; w.position.set(Math.sin(a) * (rr + 0.02), y, Math.cos(a) * (rr + 0.02)); w.rotation.y = a; mill.add(w);
      }
      sails.position.set(0, 13.6, 4.8); mill.add(sails);
      const sp = [P(new THREE.CylinderGeometry(0.55, 0.55, 1, 8), M.woodD, [0, 0, 0], [Math.PI / 2, 0, 0])];
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2, rot = [0, 0, a], cs = Math.cos(a), sn = Math.sin(a);
        const at = (x, y) => [x * cs - y * sn, x * sn + y * cs, 0];
        sp.push(P(BOXC, M.woodD, at(0, 5.3), rot, [0.32, 10.5, 0.25]));
        for (let k = 0; k < 7; k++) sp.push(P(BOXC, M.wood, at(0.95, 2.4 + k * 1.2), rot, [1.9, 0.12, 0.1]));
        sp.push(P(BOXC, M.wood, at(1.9, 6), rot, [0.12, 7.4, 0.1]));
        sp.push(P(BOXC, 0xf3ead2, at(0.98, 6.2), rot, [1.75, 6.2, 0.04]));
      }
      sails.add(new THREE.Mesh(merge(sp), vcMat));
      group.add(mill);
    }

    // ---------------------------------------------------------------- lighthouse on the headland + keeper's cottage
    const beam = new THREE.Group();
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffd27a, emissiveIntensity: 0.1, roughness: 0.2, transparent: true, opacity: 0.85 });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe6a0, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    let lhLight;
    {
      const lh = new THREE.Group(); lh.position.set(LHP.x, sites[2][3] - 0.3, LHP.z);
      lh.rotation.y = Math.atan2(-LHP.x, -LHP.z);
      const prof = [[0, 0], [4.2, 0], [4.2, 1.4], [3.4, 1.8], [3.1, 4], [2.6, 14], [2.4, 19], [3.3, 19.3], [3.3, 19.9], [0, 19.9]].map(([x, y]) => new THREE.Vector2(x, y));
      const tower = new THREE.LatheGeometry(prof, 16).toNonIndexed();
      // paint stripes by height
      const tp = tower.attributes.position, tc = new Float32Array(tp.count * 3), red = new THREE.Color(M.red), wht = new THREE.Color(M.white), stn = new THREE.Color(M.stone);
      for (let i = 0; i < tp.count; i += 3) {
        const y = (tp.getY(i) + tp.getY(i + 1) + tp.getY(i + 2)) / 3;
        const c = y < 1.9 ? stn : y > 18.9 ? stn : (Math.floor((y - 2) / 3.4) % 2 ? red : wht);
        for (let k = 0; k < 3; k++) { tc[(i + k) * 3] = c.r; tc[(i + k) * 3 + 1] = c.g; tc[(i + k) * 3 + 2] = c.b; }
      }
      tower.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tower.deleteAttribute('uv');
      const parts = [tower];
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; parts.push(P(BOXC, M.iron, [Math.cos(a) * 3.15, 20.5, Math.sin(a) * 3.15], 0, [0.1, 1.2, 0.1])); }
      parts.push(P(new THREE.TorusGeometry(3.15, 0.07, 3, 20), M.iron, [0, 21.1, 0], [Math.PI / 2, 0, 0]));
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; parts.push(P(BOXC, M.iron, [Math.cos(a) * 1.75, 21.6, Math.sin(a) * 1.75], 0, [0.12, 3.4, 0.12])); }
      const capP = [[0, 0], [2.3, 0], [2.0, 0.5], [1.2, 1.6], [0.3, 2.2], [0, 2.3]].map(([x, y]) => new THREE.Vector2(x, y));
      parts.push(P(new THREE.LatheGeometry(capP, 10), M.red, [0, 23.3, 0]));
      parts.push(P(new THREE.SphereGeometry(0.35, 6, 4), M.brass, [0, 25.7, 0]));
      parts.push(P(BOXC, M.iron, [0, 26.5, 0], 0, [0.08, 1.4, 0.08]));
      // door + small windows
      parts.push(P(BOXC, M.woodD, [0, 1.9, 3.2], [-0.08, 0, 0], [1.2, 2.2, 0.3]));
      lh.add(new THREE.Mesh(merge(parts), vcMat));
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 3.3, 8), lanternMat); lantern.position.y = 21.6; lantern.castShadow = false; lh.add(lantern);
      for (const y of [7, 12]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.1), glowMat); w.position.set(0, y, 3.0 - (y - 4) * 0.05 + 0.08); w.rotation.x = -0.05; lh.add(w); }
      beam.position.y = 21.6; lh.add(beam);
      const cone = new THREE.ConeGeometry(7, 70, 20, 1, true); cone.translate(0, -35, 0); cone.rotateZ(Math.PI / 2);
      { const cp = cone.attributes.position, cc = new Float32Array(cp.count * 3);
        for (let i = 0; i < cp.count; i++) { const f = Math.pow(Math.max(0, 1 - Math.abs(cp.getX(i)) / 70), 1.6); cc[i * 3] = cc[i * 3 + 1] = cc[i * 3 + 2] = f; }
        cone.setAttribute('color', new THREE.BufferAttribute(cc, 3)); }
      for (const s of [0, Math.PI]) { const m = new THREE.Mesh(cone, beamMat); m.rotation.y = s; m.castShadow = false; m.receiveShadow = false; beam.add(m); }
      lhLight = new THREE.PointLight(0xffd890, 0, 80, 1.5); lhLight.position.y = 21.6; lh.add(lhLight);
      group.add(lh);
      // keeper's cottage
      const kc = { x: LHP.x + 6.5, z: LHP.z + 3.5, w: 5, d: 4, rot: lh.rotation.y + 0.3 };
      const ky = hAt(kc.x, kc.z);
      const k = new THREE.Group(); k.position.set(kc.x, ky - 1, kc.z); k.rotation.y = kc.rot;
      k.add(new THREE.Mesh(merge([P(BOX, M.white, [0, 0, 0], 0, [5, 4.4, 4]), P(BOX, M.stone, [0, 0, 0], 0, [5.3, 1.3, 4.3]), P(CHIMNEY, M.white, [1.6, 5, -0.5], 0, [1, 1.6, 1])]), vcMat));
      const kr = new THREE.Mesh(ROOF, new THREE.MeshStandardMaterial({ map: tileTex, vertexColors: true, color: 0x5d6f86, flatShading: true, side: THREE.DoubleSide }));
      kr.position.y = 4.4; kr.scale.set(5.8, 2, 5); k.add(kr);
      const kge = new THREE.Mesh(GABLE_END, new THREE.MeshStandardMaterial({ color: M.white, flatShading: true, side: THREE.DoubleSide })); kge.position.y = 4.4; kge.scale.set(5, 2, 4); k.add(kge);
      for (const x of [-1.3, 1.3]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), glowMat); w.position.set(x, 3, 2.02); k.add(w); }
      group.add(k);
      chimTops.length < 16 && chimTops.push([kc.x + Math.cos(kc.rot) * 1.6 + Math.sin(kc.rot) * -0.5, ky - 1 + 7.3, kc.z - Math.sin(kc.rot) * 1.6 + Math.cos(kc.rot) * -0.5, 3.3]);
    }
    // rebuild smoke with the cottage chimney included
    group.remove(smoke);
    const smokeIM = new THREE.InstancedMesh(smoke.geometry, smokeMat, chimTops.length * PUFFS); smokeIM.castShadow = false; group.add(smokeIM);

    // ---------------------------------------------------------------- breakwaters with beacons
    const beaconMats = [];
    {
      const rocks = [], tops = [];
      for (const s of [-1, 1]) {
        const a = [s * (BAY_R + 4.5), BAY_Z - 5], b = [s * 6.5, -60];
        const rot = Math.atan2(b[0] - a[0], b[1] - a[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let i = 0; i <= 10; i++) {
          const k = i / 10, x = lerp(a[0], b[0], k), z = lerp(a[1], b[1], k);
          tops.push({ p: [x, -5, z], r: rot, s: [2.8, 7.9, L / 10 - 0.08], c: new THREE.Color().setHSL(0.08, 0.1, 0.6 + (i % 2) * 0.06) });
          for (const side of [-1, 1]) {
            const ox = Math.cos(rot) * side * (2.4 + rng()), oz = -Math.sin(rot) * side * (2.4 + rng());
            const sc = 1.2 + rng() * 1.1;
            rocks.push({ p: [x + ox, 0.3 + rng() * 0.6, z + oz], r: [rng() * 3, rng() * 3, rng() * 3], s: [sc * 1.3, sc, sc], c: new THREE.Color().setHSL(0.08, 0.08, 0.45 + rng() * 0.15) });
          }
        }
        // beacon tower at the tip
        const bc = s < 0 ? 0x2fa15a : 0xd23a30;
        const bm = new THREE.MeshStandardMaterial({ color: bc, emissive: bc, emissiveIntensity: 0, flatShading: true });
        beaconMats.push(bm);
        const bt = new THREE.Group(); bt.position.set(b[0], 2.9, b[1]);
        bt.add(new THREE.Mesh(merge([
          P(new THREE.CylinderGeometry(1.1, 1.4, 4, 8), M.white, [0, 2, 0]),
          P(new THREE.CylinderGeometry(1.25, 1.25, 0.8, 8), bc, [0, 2.6, 0]),
          P(new THREE.CylinderGeometry(1.3, 1.3, 0.2, 8), M.iron, [0, 4.1, 0]),
          P(new THREE.ConeGeometry(0.8, 0.9, 8), M.iron, [0, 5.4, 0]),
        ]), vcMat));
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 8), bm); lamp.position.y = 4.6; lamp.castShadow = false; bt.add(lamp);
        group.add(bt);
      }
      inst(BOX, plainMat, tops);
      inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 }), rocks);
    }

    // ---------------------------------------------------------------- visitors' landing: a slip between two finger jetties at the
    // harbour mouth, facing the ring's centre (local -z). Boats from the other islands berth at (0, -66).
    const signArms = [];
    {
      const parts = [], DY = 2.5;
      for (const sx of [-4.3, 4.3]) {
        const z0 = -61.2, z1 = -68.2, n = 12;
        for (let i = 0; i < n; i++) parts.push(P(BOXC, i % 3 ? M.wood : 0x8a6442, [sx, DY, lerp(z0, z1, (i + 0.5) / n)], [0, 0, (rng() - 0.5) * 0.03], [1.8, 0.16, (z0 - z1) / n - 0.05]));
        parts.push(P(BOXC, M.woodD, [sx - Math.sign(sx) * 0.95, DY + 0.05, (z0 + z1) / 2], 0, [0.14, 0.22, z0 - z1]));
        for (let i = 0; i < 4; i++) for (const ox of [-0.8, 0.8]) {
          const z = lerp(z0, z1, i / 3);
          parts.push(P(new THREE.CylinderGeometry(0.17, 0.2, 9, 6), M.woodD, [sx + ox, DY - 4.3, z]));
          parts.push(P(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 6), 0xd8d0c0, [sx + ox, DY + 0.25, z]));
        }
        // rope rail on the outer edge + lifebuoy + lantern post at the seaward end
        for (let i = 0; i < 3; i++) parts.push(P(BOXC, 0xc9b28a, [sx + Math.sign(sx) * 0.8, DY + 0.9, lerp(z0, z1, (i + 0.5) / 3)], 0, [0.05, 0.05, (z0 - z1) / 3]));
        for (let i = 0; i <= 3; i++) parts.push(P(BOXC, M.woodD, [sx + Math.sign(sx) * 0.8, DY + 0.5, lerp(z0, z1, i / 3)], 0, [0.12, 0.9, 0.12]));
        parts.push(P(new THREE.TorusGeometry(0.42, 0.13, 4, 10), 0xe8502e, [sx + Math.sign(sx) * 0.86, DY + 0.75, -64.5], [0, Math.PI / 2, 0]));
        parts.push(P(new THREE.CylinderGeometry(0.1, 0.13, 3.2, 6), M.iron, [sx, DY + 1.6, z1 + 0.3]));
        parts.push(P(new THREE.ConeGeometry(0.4, 0.4, 6), M.iron, [sx, DY + 3.9, z1 + 0.3]));
      }
      // Gearhaven trade crates (orange, brass-banded) and an Axiom paper boat waiting on the jetty
      for (const [x, z, y, r] of [[4.2, -62.4, 0, 0.1], [4.0, -63.6, 0, -0.2], [4.2, -63.0, 1, 0.4]]) {
        parts.push(P(BOX, 0xe0892f, [x, DY + 0.08 + y, z], [0, r, 0], [1, 1, 1]));
        parts.push(P(BOX, M.brass, [x, DY + 0.08 + y + 0.42, z], [0, r, 0], [1.04, 0.14, 1.04]));
      }
      parts.push(P(new THREE.ConeGeometry(0.4, 0.5, 4), 0xf6efdc, [-4.3, DY + 0.33, -63.3], [0, 0.6, 0], [1.6, 1, 0.7]));
      group.add(new THREE.Mesh(merge(parts), vcMatS));
      inst(new THREE.CylinderGeometry(0.28, 0.2, 0.6, 6), glowMat, [{ p: [-4.3, DY + 3.5, -67.9] }, { p: [4.3, DY + 3.5, -67.9] }], false);

      // signpost at the head of the pier, one arm per neighbour (aimed in update once the island's place on the ring is known)
      const NB = [['GANNET HOLM', '#3f7f5a', '#f4f1ea'], ['GEARHAVEN', '#e0892f', '#2a1a0a'], ['MOONWELL', '#b9a8ff', '#1e1840'], ['AXIOM', '#e8b84a', '#2a1a0a']];
      const post = new THREE.Group(); post.position.set(-3.2, QUAY_H, BAY_Z + BAY_R + 2.6);
      post.add(new THREE.Mesh(merge([
        P(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 6), M.woodD, [0, 2.6, 0]),
        P(new THREE.ConeGeometry(0.26, 0.4, 6), M.terra, [0, 5.4, 0]),
        P(new THREE.CylinderGeometry(0.45, 0.5, 0.3, 6), M.stone, [0, 0.15, 0]),
      ]), vcMatS));
      NB.forEach(([name, bg, fg], i) => {
        const tex = canvasTex(256, 48, g => {
          g.fillStyle = bg; g.fillRect(0, 0, 256, 48);
          g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 3; g.strokeRect(3, 3, 250, 42);
          g.fillStyle = fg; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 120, 26);
        });
        const arm = new THREE.Group(); arm.position.y = 4.6 - i * 0.62;
        const sh = new THREE.Shape(); sh.moveTo(0.1, -0.24); sh.lineTo(2.3, -0.24); sh.lineTo(2.65, 0); sh.lineTo(2.3, 0.24); sh.lineTo(0.1, 0.24); sh.lineTo(0.1, -0.24);
        const board = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: bg, flatShading: true }));
        board.position.z = -0.035; arm.add(board);
        const lm = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0, roughness: 0.8 });
        for (const side of [1, -1]) {
          const label = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.4), lm);
          label.position.set(1.22, 0, side * 0.045); if (side < 0) label.rotation.y = Math.PI; label.castShadow = false; arm.add(label);
        }
        chGlow.push(lm);
        post.add(arm); signArms.push(arm);
      });
      group.add(post);
    }

    // ---------------------------------------------------------------- quay: wall, bollards, lamps, bunting with festoon bulbs, stalls, pier, props
    const QA = 1.28;   // quay arc half-angle
    {
      // stone quay face with coping
      const wall = new THREE.CylinderGeometry(BAY_R - 0.2, BAY_R - 0.2, 10, 40, 2, true, -QA - 0.06, 2 * QA + 0.12);
      const wg = P(wall, M.stoneD, [0, QUAY_H - 5, BAY_Z]); jitter(wg, 0.12);
      const coping = P(new THREE.CylinderGeometry(BAY_R + 0.4, BAY_R + 0.4, 0.4, 40, 1, true, -QA - 0.06, 2 * QA + 0.12), M.cream, [0, QUAY_H + 0.1, BAY_Z]);
      group.add(new THREE.Mesh(merge([wg, coping]), vcMat));
      const bol = [];
      for (let a = -QA + 0.08; a <= QA; a += 0.2) bol.push({ p: [Math.sin(a) * (BAY_R + 0.9), QUAY_H, BAY_Z + Math.cos(a) * (BAY_R + 0.9)] });
      const bp = [[0, 0], [0.35, 0], [0.3, 0.5], [0.22, 0.6], [0.3, 0.8], [0.32, 0.9], [0, 0.95]].map(([x, y]) => new THREE.Vector2(x, y));
      inst(new THREE.LatheGeometry(bp, 7), new THREE.MeshStandardMaterial({ color: 0x2f3134, roughness: 0.6, flatShading: true }), bol, false);
    }
    const lampSpots = [];
    for (let a = -QA + 0.04; a <= QA - 0.03; a += (2 * QA - 0.07) / 12) { const r = BAY_R + 2.2; lampSpots.push([Math.sin(a) * r, BAY_Z + Math.cos(a) * r]); }
    {
      const lp = [[0, 0], [0.32, 0], [0.32, 0.3], [0.16, 0.5], [0.1, 0.6], [0.09, 3.6], [0.16, 3.7], [0, 3.75]].map(([x, y]) => new THREE.Vector2(x, y));
      const post = merge([
        P(new THREE.LatheGeometry(lp, 6), M.iron),
        P(new THREE.CylinderGeometry(0.42, 0.22, 0.25, 6), M.iron, [0, 3.85, 0]),
        P(new THREE.ConeGeometry(0.5, 0.45, 6), M.iron, [0, 4.85, 0]),
        ...[0, 1, 2, 3, 4, 5].map(i => P(BOXC, M.iron, [Math.cos(i / 6 * TAU) * 0.34, 4.3, Math.sin(i / 6 * TAU) * 0.34], 0, [0.05, 0.8, 0.05])),
      ]);
      inst(post, vcMatS, lampSpots.map(([x, z]) => ({ p: [x, QUAY_H, z] })), false);
      inst(new THREE.CylinderGeometry(0.3, 0.22, 0.8, 6), glowMat, lampSpots.map(([x, z]) => ({ p: [x, QUAY_H + 4.3, z] })), false);
    }
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.42, 0, 0, 0.42, 0, 0, 0, -0.85, 0], 3)); flagGeo.computeVertexNormals();
    const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
    const flagData = [], bulbs = [], stringPts = [];
    const FLAGCOL = [0xe04a3a, 0xf2c14e, 0x3a7fc2, 0xf4f1ea, 0x4aa36a];
    const SAG = 1.2, TOPY = QUAY_H + 4.6;
    for (let s = 0; s < lampSpots.length - 1; s++) {
      const [x0, z0] = lampSpots[s], [x1, z1] = lampSpots[s + 1];
      const yAt = k => TOPY - Math.sin(k * Math.PI) * SAG;
      for (let i = 0; i < 8; i++) {
        const k0 = i / 8, k1 = (i + 1) / 8;
        stringPts.push(new THREE.Vector3(lerp(x0, x1, k0), yAt(k0), lerp(z0, z1, k0)), new THREE.Vector3(lerp(x0, x1, k1), yAt(k1), lerp(z0, z1, k1)));
      }
      for (let i = 1; i <= 5; i++) { const k = i / 6; flagData.push({ x: lerp(x0, x1, k), z: lerp(z0, z1, k), y: yAt(k), r: Math.atan2(z1 - z0, -(x1 - x0)) + Math.PI / 2 - Math.PI / 2, ph: rng() * TAU }); }
      for (let i = 0; i < 6; i++) { const k = (i + 0.5) / 6; bulbs.push({ p: [lerp(x0, x1, k), yAt(k) - 0.15, lerp(z0, z1, k)], s: 0.16 }); }
    }
    for (const f of flagData) f.r = Math.atan2(-(f.z - BAY_Z), f.x) * 0 + Math.atan2(f.x, f.z - BAY_Z) + Math.PI / 2;
    const flags = new THREE.InstancedMesh(flagGeo, flagMat, flagData.length);
    flagData.forEach((f, i) => flags.setColorAt(i, col.set(FLAGCOL[i % FLAGCOL.length])));
    flags.castShadow = false; group.add(flags);
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(stringPts), new THREE.LineBasicMaterial({ color: 0x3a3030 })));
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffc060, emissiveIntensity: 0 });
    inst(new THREE.IcosahedronGeometry(1, 0), bulbMat, bulbs, false);

    // market stalls
    {
      const stripeTex = canvasTex(32, 8, g => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#cfcfcf'; g.fillRect(i * 4, 0, 4, 8); } });
      stripeTex.magFilter = THREE.NearestFilter;
      const AWN = [0xd9483b, 0x2f7fb8, 0x3c9a5a, 0xe0a030, 0x8a4fb0, 0xd9483b];
      const GOODS = [[0xe8a33a, 0xf2d04a], [0x9ac04a, 0x6aa03a], [0xd85a4a, 0xe88a5a], [0x8fb7d8, 0xc0d8e8], [0xf0e0c0, 0xd8a060]];
      [-1.0, -0.62, -0.25, 0.25, 0.62, 1.0].forEach((a, i) => {
        const r = BAY_R + 6.2, x = Math.sin(a) * r, z = BAY_Z + Math.cos(a) * r;
        const st = new THREE.Group(); st.position.set(x, QUAY_H, z); st.rotation.y = a + Math.PI;
        const [g1, g2] = GOODS[i % GOODS.length];
        const parts = [P(BOX, M.wood, [0, 0, 0], 0, [3.4, 1.1, 1.6]), P(BOX, M.woodD, [0, 1.1, 0], 0, [3.5, 0.1, 1.7])];
        for (let k = 0; k < 9; k++) parts.push(P(new THREE.IcosahedronGeometry(0.22, 0), k % 2 ? g1 : g2, [-1.3 + (k % 5) * 0.65, 1.35 + Math.floor(k / 5) * 0.2, -0.3 + Math.floor(k / 5) * 0.45]));
        parts.push(P(new THREE.CylinderGeometry(0.4, 0.35, 0.5, 6), M.wood, [1.9, 0.25, 0.4]));
        for (const sx of [-1.65, 1.65]) for (const sz of [-0.75, 0.75]) parts.push(P(BOX, M.woodD, [sx, 0, sz], 0, [0.12, sz < 0 ? 3.1 : 2.6, 0.12]));
        st.add(new THREE.Mesh(merge(parts), vcMatS));
        const awn = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.0, 4, 1), new THREE.MeshStandardMaterial({ map: stripeTex, color: AWN[i], side: THREE.DoubleSide, flatShading: true }));
        awn.rotation.x = -Math.PI / 2 + 0.25; awn.position.set(0, 2.9, 0.05); st.add(awn);
        group.add(st);
      });
    }

    // pier + small props
    {
      const parts = [];
      const z0 = BAY_Z + BAY_R + 0.3, len = 12;
      for (let i = 0; i < 18; i++) parts.push(P(BOXC, i % 3 ? M.wood : 0x8a6442, [0, QUAY_H - 0.35, z0 - i * len / 18 - 0.33], 0, [3, 0.18, len / 18 - 0.06]));
      for (let i = 0; i < 5; i++) for (const sx of [-1.5, 1.5]) parts.push(P(new THREE.CylinderGeometry(0.2, 0.22, 7.5, 6), M.woodD, [sx, QUAY_H - 3.2, z0 - 0.5 - i * 2.8]));
      for (let i = 0; i < 5; i++) for (const sx of [-1.5, 1.5]) parts.push(P(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 6), 0xd8d0c0, [sx, QUAY_H + 0.2, z0 - 0.5 - i * 2.8]));
      group.add(new THREE.Mesh(merge(parts), vcMatS));
      const props = [], barrels = [], pots = [], benches = [];
      const barrelP = [[0, 0], [0.42, 0], [0.5, 0.35], [0.52, 0.6], [0.5, 0.85], [0.42, 1.2], [0, 1.2]].map(([x, y]) => new THREE.Vector2(x, y));
      for (let i = 0; i < 40; i++) {
        const a = (rng() - 0.5) * 2 * QA, r = BAY_R + 1.4 + rng() * 2.8;
        const x = Math.sin(a) * r, z = BAY_Z + Math.cos(a) * r;
        if (Math.abs(x) < 2.6) continue;
        const k = rng();
        if (k < 0.4) { const s = 0.7 + rng() * 0.5; props.push({ p: [x, QUAY_H, z], r: rng() * 3, s, c: new THREE.Color().setHSL(0.08, 0.4, 0.35 + rng() * 0.15) }); if (rng() < 0.4) props.push({ p: [x, QUAY_H + s, z], r: rng() * 3, s: s * 0.8, c: new THREE.Color().setHSL(0.08, 0.4, 0.4 + rng() * 0.1) }); }
        else if (k < 0.7) barrels.push({ p: [x, QUAY_H, z], r: rng() * 3 });
        else pots.push({ p: [x, QUAY_H, z], r: rng() * 3, s: [1, 0.8 + rng() * 0.5, 1], c: pick([0x3a6a8a, 0x8a3a2a, 0x5a7a4a]) });
      }
      for (let a = -0.85; a <= 0.85; a += 0.34) { if (Math.abs(a) < 0.1) continue; const r = BAY_R + QUAY_W - 0.6; benches.push({ p: [Math.sin(a) * r, QUAY_H, BAY_Z + Math.cos(a) * r], r: a + Math.PI }); }
      const crateG = merge([P(BOX, 0xffffff, [0, 0, 0], 0, [1, 1, 1]), P(BOXC, 0xc0c0c0, [0, 0.5, 0.51], [0, 0, 0.78], [1.3, 0.12, 0.03]), P(BOXC, 0xc0c0c0, [0, 0.5, -0.51], [0, 0, -0.78], [1.3, 0.12, 0.03])]);
      inst(crateG, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), props, false);
      inst(merge([P(new THREE.LatheGeometry(barrelP, 8), M.wood), P(new THREE.TorusGeometry(0.5, 0.04, 3, 8), M.iron, [0, 0.3, 0], [Math.PI / 2, 0, 0]), P(new THREE.TorusGeometry(0.5, 0.04, 3, 8), M.iron, [0, 0.9, 0], [Math.PI / 2, 0, 0])]), vcMatS, barrels, false);
      // lobster pots
      inst(merge([P(new THREE.CylinderGeometry(0.5, 0.55, 0.7, 7, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), 0xffffff, [0, 0.35, 0]), P(BOXC, 0xffffff, [0, 0.03, 0], 0, [0.75, 0.06, 1.1])]), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), pots, false);
      const bench = merge([P(BOX, M.wood, [0, 0.45, 0], 0, [2.2, 0.12, 0.6]), P(BOX, M.wood, [0, 0.75, -0.28], [-0.15, 0, 0], [2.2, 0.5, 0.08]), P(BOX, M.iron, [-0.9, 0, 0], 0, [0.1, 0.45, 0.55]), P(BOX, M.iron, [0.9, 0, 0], 0, [0.1, 0.45, 0.55])]);
      inst(bench, vcMatS, benches, false);
    }

    // ---------------------------------------------------------------- vegetation
    {
      const cyp = [], olives = [], palms = [];
      const CYP = merge([
        P(new THREE.CylinderGeometry(0.15, 0.2, 1, 5), M.woodD, [0, 0.5, 0]),
        P(new THREE.ConeGeometry(0.75, 3.2, 7), 0x2f5a34, [0, 2.4, 0]),
        P(new THREE.ConeGeometry(0.6, 3.0, 7), 0x376a3c, [0, 4.4, 0]),
        P(new THREE.ConeGeometry(0.4, 2.4, 7), 0x3f7442, [0, 6.1, 0]),
      ]);
      const OLIVE = merge([
        P(new THREE.CylinderGeometry(0.22, 0.35, 2.2, 5), 0x6a5a48, [0, 1.1, 0], [0, 0, 0.15]),
        P(new THREE.CylinderGeometry(0.15, 0.2, 1.4, 5), 0x6a5a48, [0.45, 2.2, 0], [0, 0, -0.6]),
        P(new THREE.IcosahedronGeometry(1.4, 0), 0x8a9a5a, [0.2, 2.9, 0], 0, [1.2, 0.8, 1.1]),
        P(new THREE.IcosahedronGeometry(1.1, 0), 0x7a8f52, [1.3, 2.6, 0.4], 0, [1.1, 0.75, 1]),
        P(new THREE.IcosahedronGeometry(1.0, 0), 0x96a668, [-0.6, 2.5, -0.5], 0, [1.1, 0.8, 1]),
      ]);
      const palmParts = [];
      for (let i = 0; i < 6; i++) palmParts.push(P(new THREE.CylinderGeometry(0.26 - i * 0.02, 0.3 - i * 0.02, 1.3, 6), i % 2 ? 0x8a6a48 : 0x7a5a3a, [i * i * 0.04, 0.65 + i * 1.25, 0], [0, 0, -i * 0.04]));
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU, f = new THREE.PlaneGeometry(1.5, 4.2, 2, 4);
        const fp = f.attributes.position; for (let k = 0; k < fp.count; k++) { const y = fp.getY(k) + 2.1; fp.setY(k, y); fp.setZ(k, -0.1 * y * y + Math.abs(fp.getX(k)) * 0.5); fp.setX(k, fp.getX(k) * Math.sin(Math.min(y / 4.2, 1) * Math.PI) * 1.1); }
        palmParts.push(P(f, i % 2 ? 0x4f8f3a : 0x5fa046, [1.0 + Math.cos(a) * 0.3, 8.1, Math.sin(a) * 0.3], [-Math.PI / 2 + 0.5, -a + Math.PI / 2, 0], [1, 1, 1]));
      }
      for (let tries = 0; tries < 4000 && cyp.length + olives.length < 70; tries++) {
        const x = (rng() * 2 - 1) * 58, z = (rng() * 2 - 1) * 58;
        const th = Math.atan2(z, x), dc = coastR(th) - Math.hypot(x, z);
        if (dc < 3) continue;
        const h = hAt(x, z);
        if (h < 3.8 || !free(x, z, 1.5)) continue;
        const nearCh = Math.hypot(x - CH.x, z - CH.z) < 18;
        if (nearCh || rng() < 0.4) cyp.push({ p: [x, h - 0.3, z], r: rng() * 3, s: [1, 0.85 + rng() * 0.5, 1] });
        else olives.push({ p: [x, h - 0.2, z], r: rng() * 6, s: 0.8 + rng() * 0.5 });
        reserve(x, z, 1.4);
      }
      for (const a of [-1.15, -0.45, 0.45, 1.15]) { const r = BAY_R + QUAY_W - 1.2; palms.push({ p: [Math.sin(a) * r, QUAY_H, BAY_Z + Math.cos(a) * r], r: rng() * 6, s: 0.75 + rng() * 0.15 }); }
      // vineyard terraces on the quiet back slope
      const vines = [], posts = [];
      for (let row = 0; row < 9; row++) for (let k = 0; k < 16; k++) {
        const x = -18 + k * 2.1 + (row % 2) * 0.6, z = 30 + row * 2.6;
        const th = Math.atan2(z, x);
        if (coastR(th) - Math.hypot(x, z) < 5 || !free(x, z, 0.6)) continue;
        const h = hAt(x, z);
        if (h < 4) continue;
        vines.push({ p: [x, h + 0.55, z], r: [rng(), rng() * 3, 0], s: [0.85, 0.75, 0.6], c: new THREE.Color().setHSL(0.24 + rng() * 0.05, 0.45, 0.32 + rng() * 0.08) });
        if (k % 3 === 0) posts.push({ p: [x + 1, h - 0.2, z], s: [0.12, 1.5, 0.12] });
      }
      inst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 }), vines, false);
      inst(BOX, new THREE.MeshStandardMaterial({ color: M.woodD }), posts, false);
      inst(CYP, vcMatS, cyp);
      inst(OLIVE, vcMatS, olives);
      inst(merge(palmParts), vcMat, palms);
    }

    // ---------------------------------------------------------------- laundry lines between neighbouring houses
    const clothes = [];
    {
      const pts = [];
      const multi = okHouses.filter(h => h.floors >= 2);
      let lines = 0;
      for (let i = 0; i < multi.length && lines < 6; i++) for (let j = i + 1; j < multi.length && lines < 6; j++) {
        const a = multi[i], b = multi[j], d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < 6.5 || d > 10) continue;
        const y = Math.min(a.top, b.top) - 1.4;
        if (y < Math.max(a.ground, b.ground) + 2.5) continue;
        pts.push(new THREE.Vector3(a.x, y, a.z), new THREE.Vector3(b.x, y, b.z));
        for (let k = 0; k < 4; k++) {
          const t = 0.36 + k * 0.095;
          clothes.push({ x: lerp(a.x, b.x, t), y: y - 0.05, z: lerp(a.z, b.z, t), r: Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, ph: rng() * TAU, w: 0.6 + rng() * 0.5, h: 0.7 + rng() * 0.6 });
        }
        lines++;
      }
      group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x555050 })));
    }
    const clothGeo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
    const clothIM = new THREE.InstancedMesh(clothGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }), Math.max(clothes.length, 1));
    clothIM.count = clothes.length; clothIM.castShadow = false;
    clothes.forEach((c, i) => clothIM.setColorAt(i, col.set(pick([0xffffff, 0xf2e6c8, 0x8fb7e0, 0xe86a5a, 0xf5d36a, 0xffffff]))));
    group.add(clothIM);

    // ---------------------------------------------------------------- boats
    function hullGeo(L, W, D, paint) {
      const N = 10, st = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, z = -L / 2 + t * L;
        const hw = W / 2 * (t < 0.55 ? 0.8 + 0.2 * Math.sin(t / 0.55 * Math.PI / 2) : Math.max(Math.cos((t - 0.55) / 0.45 * Math.PI / 2), 0.03));
        const deck = 0.55 + 0.55 * t * t * t, keel = -D * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(t * 1.15, 1)));
        st.push([[-hw, deck, z], [-hw * 0.88, keel * 0.3, z], [0, keel, z], [hw * 0.88, keel * 0.3, z], [hw, deck, z]]);
      }
      const p = [], c = [];
      const cPaint = new THREE.Color(paint), cAnti = new THREE.Color(0x8a2a22), cStripe = new THREE.Color(0xf4f0e6), cDeck = new THREE.Color(0x9a7450);
      const tri = (a, b, d, cc) => { p.push(...a, ...b, ...d); for (let k = 0; k < 3; k++) c.push(cc.r, cc.g, cc.b); };
      for (let i = 0; i < N; i++) {
        for (let k = 0; k < 4; k++) {
          const a = st[i][k], b = st[i][k + 1], d = st[i + 1][k + 1], e = st[i + 1][k];
          const ay = (a[1] + b[1] + d[1] + e[1]) / 4;
          const cc = ay < -0.15 ? cAnti : (k === 0 || k === 3) && ay > 0.25 ? cStripe : cPaint;
          tri(a, b, d, cc); tri(a, d, e, cc);
        }
        const l0 = st[i][0], r0 = st[i][4], l1 = st[i + 1][0], r1 = st[i + 1][4];
        tri([l0[0], l0[1] - 0.12, l0[2]], [r0[0], r0[1] - 0.12, r0[2]], [r1[0], r1[1] - 0.12, r1[2]], cDeck);
        tri([l0[0], l0[1] - 0.12, l0[2]], [r1[0], r1[1] - 0.12, r1[2]], [l1[0], l1[1] - 0.12, l1[2]], cDeck);
      }
      const s0 = st[0];
      for (let k = 1; k < 4; k++) tri(s0[0], s0[k], s0[k + 1], cPaint);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.computeVertexNormals();
      return g;
    }
    function sailGeo(Hs, B, bulge) {
      const g = new THREE.PlaneGeometry(1, 1, 4, 5);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i) + 0.5, b = p.getY(i) + 0.5;
        p.setXYZ(i, bulge * Math.sin(Math.PI * a) * (1 - b) * (1 - 0.3 * a), Hs * b, -B * a * (1 - b));
      }
      g.computeVertexNormals();
      return g;
    }
    function makeBoat(kind, paint, sailC) {
      const b = new THREE.Group();
      const parts = [];
      if (kind === 'fish') {
        parts.push(hullGeo(7, 2.6, 1.1, paint));
        parts.push(P(BOX, M.white, [0, 0.5, -1.3], 0, [1.6, 1.5, 1.8]));
        parts.push(P(BOX, paint, [0, 2.0, -1.3], 0, [1.9, 0.15, 2.1]));
        parts.push(P(BOXC, M.glass, [0, 1.6, -0.38], 0, [1.3, 0.5, 0.05]));
        parts.push(P(new THREE.CylinderGeometry(0.07, 0.09, 4.5, 5), M.woodD, [0, 2.6, 0.9]));
        parts.push(P(BOXC, M.woodD, [0, 3.0, 1.9], [Math.PI / 2 - 0.4, 0, 0], [0.06, 2.4, 0.06]));
        parts.push(P(new THREE.IcosahedronGeometry(0.5, 0), 0x6a8a6a, [0.4, 0.9, 2.0], 0, [1.2, 0.5, 1]));
        parts.push(P(new THREE.SphereGeometry(0.18, 5, 3), 0xe06a30, [0.9, 0.9, 1.2]));
        parts.push(P(new THREE.SphereGeometry(0.18, 5, 3), 0xe06a30, [-0.85, 0.9, 1.6]));
      } else if (kind === 'sail') {
        parts.push(hullGeo(7.5, 2.4, 1.0, paint));
        parts.push(P(BOX, M.white, [0, 0.55, -1.0], 0, [1.3, 0.5, 2.0]));
        parts.push(P(new THREE.CylinderGeometry(0.07, 0.1, 9, 5), 0xdedede, [0, 5, 0.9]));
        parts.push(P(BOXC, 0xdedede, [0, 1.6, -0.9], [Math.PI / 2, 0, 0], [0.08, 3.6, 0.08]));
        if (!sailC) parts.push(P(new THREE.CylinderGeometry(0.25, 0.25, 3.3, 6), 0x2f5a8a, [0, 1.85, -0.9], [Math.PI / 2, 0, 0]));
      } else {
        parts.push(hullGeo(3.6, 1.5, 0.5, paint));
        parts.push(P(BOX, M.wood, [0, 0.35, 0.2], 0, [1.3, 0.08, 0.35]));
        parts.push(P(BOXC, M.wood, [0.5, 0.55, 0], [0, 0.3, 1.2], [0.06, 2.2, 0.12]));
      }
      b.add(new THREE.Mesh(merge(parts), vcMat));
      if (kind === 'sail' && sailC) {
        const sm = new THREE.MeshStandardMaterial({ color: sailC, side: THREE.DoubleSide, roughness: 1, flatShading: true });
        const main = new THREE.Mesh(sailGeo(7.5, 3.6, 0.6), sm); main.position.set(0, 1.65, 0.85); b.add(main);
        const jib = new THREE.Mesh(sailGeo(6.6, 3.0, 0.4), sm); jib.position.set(0, 1.4, 3.7); jib.rotation.y = 0.2; b.add(jib);
        b.userData.sails = [main, jib];
      }
      // stern lantern for night
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 4), glowMat); lamp.position.set(0, kind === 'row' ? 0.6 : 2.3, kind === 'fish' ? -1.3 : -2.6); b.add(lamp);
      return b;
    }
    const moored = [];
    const moorSpots = [
      ['fish', 0x2f6fa8, -4.6, -37.8, 0.15], ['fish', 0xc23a30, 4.8, -38, -0.12], ['sail', 0xf2efe6, -9.8, -42.5, 0.75],
      ['fish', 0x3a8a5a, 10.5, -43, -0.8], ['row', 0xe0b040, -5.2, -44.5, 2.2], ['sail', 0x2f4a6a, 7, -53, 1.5], ['row', 0x3a7fc2, 12.6, -47.8, -1.3], ['fish', 0xe0b040, -8.5, -54, 2.8],
    ];
    for (const [kind, c, x, z, r] of moorSpots) {
      const b = makeBoat(kind, c, null); b.position.set(x, 0, z); b.rotation.y = r; group.add(b);
      moored.push({ b, x, z, r, ph: rng() * TAU });
    }
    const traveller = makeBoat('sail', 0x2f4a6a, 0xd2553c);
    group.add(traveller);
    const route = new THREE.CatmullRomCurve3([
      [1.2, -60], [3, -53], [0, -49.5], [-3, -53], [-1.2, -60], [-1.8, -67], [-16, -65.5], [-38, -58], [-64, -16], [-63, 22], [-44, 52], [-6, 64], [32, 56], [60, 26], [63, -14], [40, -54], [16, -65.5], [1.8, -67],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    const routeLen = route.getLength();

    // ---------------------------------------------------------------- townsfolk strolling the quay
    const FOLK = 14;
    const folk = [];
    const bodyG = merge([
      P(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 4), 0x3a3a48, [-0.13, 0.4, 0]), P(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 4), 0x3a3a48, [0.13, 0.4, 0]),
      P(new THREE.CylinderGeometry(0.3, 0.38, 0.95, 6), 0xffffff, [0, 1.25, 0]),
    ]);
    const headG = merge([P(new THREE.IcosahedronGeometry(0.24, 0), 0xe8b890, [0, 1.95, 0]), P(new THREE.CylinderGeometry(0.2, 0.3, 0.12, 6), 0xffffff, [0, 2.15, 0])]);
    const folkBody = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), FOLK);
    const folkHead = new THREE.InstancedMesh(headG, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), FOLK);
    for (let i = 0; i < FOLK; i++) {
      folk.push({ a0: (rng() - 0.5) * 2, amp: 0.2 + rng() * 0.6, sp: 0.04 + rng() * 0.06, r: BAY_R + 3.2 + rng() * 4, ph: rng() * TAU });
      folkBody.setColorAt(i, col.set(pick([0xd8483b, 0x3a7fc2, 0xf2d04a, 0xf4f1ea, 0x4aa36a, 0x8a4fb0, 0xe08a3a])));
      folkHead.setColorAt(i, col.set(0xffffff));
    }
    folkBody.castShadow = false; folkHead.castShadow = false;
    group.add(folkBody, folkHead);

    // ---------------------------------------------------------------- gulls
    const GULLS = 9;
    const gullG = (() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 0.5, -1.4, 0.35, -0.1, 0, 0, -0.3,
        0, 0, 0.5, 0, 0, -0.3, 1.4, 0.35, -0.1,
        0, 0.05, 0.7, -0.12, 0, -0.6, 0.12, 0, -0.6,
      ], 3));
      g.computeVertexNormals(); return g;
    })();
    const gulls = new THREE.InstancedMesh(gullG, new THREE.MeshStandardMaterial({ color: 0xf8f8f4, side: THREE.DoubleSide, flatShading: true }), GULLS);
    gulls.castShadow = false; group.add(gulls);
    const gullData = [...Array(GULLS)].map(() => ({ cx: (rng() - 0.5) * 30, cz: -38 + (rng() - 0.5) * 30, r: 10 + rng() * 22, y: 22 + rng() * 14, sp: (0.25 + rng() * 0.2) * (rng() < 0.3 ? -1 : 1), ph: rng() * TAU }));

    // two lights: lighthouse (above) + a warm glow over the quay
    const quayLight = new THREE.PointLight(0xffa850, 0, 60, 1.3);
    quayLight.position.set(0, 12, BAY_Z + BAY_R + 5); group.add(quayLight);

    // ---------------------------------------------------------------- animation
    const tmp = new THREE.Vector3(), tan = new THREE.Vector3(), wp = new THREE.Vector3();
    let ox = 0, oz = 0, haveOrigin = false;
    // The ring: islands sit at RING radius, evenly spaced, in manifest order (Lanternhaven first). Work out where the
    // neighbours are from our own world position, then turn the signpost arms and the telescope toward them.
    function aimAtNeighbours() {
      const ringR = Math.hypot(ox, oz), my = Math.atan2(oz, ox), N = 5;
      if (ringR < 1) return;
      const v = new THREE.Vector3(), o = new THREE.Vector3();
      const post = signArms[0].parent; post.getWorldPosition(o); group.worldToLocal(o);
      signArms.forEach((arm, k) => {
        const a = my + (k + 1) / N * TAU;
        v.set(Math.cos(a) * ringR, 0, Math.sin(a) * ringR); group.worldToLocal(v);
        arm.rotation.y = Math.atan2(-(v.z - o.z), v.x - o.x);
      });
      if (chGroup) {
        const a = my + 3 / N * TAU;   // Moonwell
        v.set(Math.cos(a) * ringR, 40, Math.sin(a) * ringR);
        chGroup.updateWorldMatrix(true, false); chGroup.worldToLocal(v);
        telescope.rotation.y = Math.atan2(v.x - telescope.position.x, v.z - telescope.position.z);
        scopePitch = -Math.atan2(v.y - 4.4, Math.hypot(v.x - telescope.position.x, v.z - telescope.position.z));
      }
    }
    let scopePitch = -0.1;
    let nextFlip = 0, seed = 12345;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const nPanes = H.panes.length;
    let curEnv = null, curT = 0;
    const wave = (x, z) => curEnv.waveHeight(ox + x, oz + z, curT);   // approximation (ignores island rotation)

    return {
      group,
      update(t, dt, env) {
        if (!haveOrigin) { group.updateWorldMatrix(true, false); group.getWorldPosition(wp); ox = wp.x; oz = wp.z; haveOrigin = true; aimAtNeighbours(); }
        curEnv = env; curT = t;
        const n = env.night;

        // windows: one shared intensity, individual panes switch on/off through the night
        paneMat.emissiveIntensity = n * 1.9;
        if (t > nextFlip && nPanes) {
          nextFlip = t + 0.35;
          const i = Math.floor(rand() * nPanes);
          paneLit[i] = !paneLit[i];
          paneIM.setColorAt(i, col.set(paneLit[i] ? (rand() < 0.7 ? 0xffa040 : 0xffcf80) : 0x0a0a0c));
          paneIM.instanceColor.needsUpdate = true;
        }
        glowMat.emissiveIntensity = n * 2.4;
        bulbMat.emissiveIntensity = n * (2.6 + 0.3 * Math.sin(t * 3));
        for (const m of chGlow) m.emissiveIntensity = n * 0.9;
        lanternMat.emissiveIntensity = 0.2 + n * 3.2;
        beamMat.opacity = n * 0.26;
        beam.rotation.y = t * 0.8;
        lhLight.intensity = n * 300;
        quayLight.intensity = n * 380;
        beaconMats[0].emissiveIntensity = (0.3 + n * 3) * (Math.sin(t * 2.2) > 0.3 ? 1 : 0.15);
        beaconMats[1].emissiveIntensity = (0.3 + n * 3) * (Math.sin(t * 2.2 + 2) > 0.3 ? 1 : 0.15);

        sails.rotation.z = -t * 0.7;
        scope.rotation.x = scopePitch + Math.sin(t * 0.23) * 0.025;
        bell.rotation.x = Math.sin(t * 2.2) * 0.35 * Math.max(0, Math.sin(t * 0.15));

        for (let i = 0; i < flagData.length; i++) {
          const f = flagData[i];
          dummy.position.set(f.x, f.y, f.z); dummy.rotation.set(Math.sin(t * 3.4 + f.ph) * 0.5, f.r, 0); dummy.scale.set(1, 1, 1);
          dummy.updateMatrix(); flags.setMatrixAt(i, dummy.matrix);
        }
        flags.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < clothes.length; i++) {
          const c = clothes[i];
          dummy.position.set(c.x, c.y, c.z); dummy.rotation.set(Math.sin(t * 2.6 + c.ph) * 0.35 + 0.15, c.r, 0); dummy.scale.set(c.w, c.h, 1);
          dummy.updateMatrix(); clothIM.setMatrixAt(i, dummy.matrix);
        }
        clothIM.instanceMatrix.needsUpdate = true;

        for (let c = 0; c < chimTops.length; c++) {
          const ct = chimTops[c];
          for (let p = 0; p < PUFFS; p++) {
            const k = (t * 0.16 + p / PUFFS + ct[3]) % 1;
            const fade = k < 0.8 ? 1 : (1 - k) / 0.2;
            dummy.position.set(ct[0] + k * 4 + Math.sin(t * 0.7 + p) * 0.3, ct[1] + k * 10, ct[2] + k * 1.8);
            dummy.rotation.set(p, t * 0.2 + p, 0); dummy.scale.setScalar((0.3 + k * 1.5) * fade);
            dummy.updateMatrix(); smokeIM.setMatrixAt(c * PUFFS + p, dummy.matrix);
          }
        }
        smokeIM.instanceMatrix.needsUpdate = true;
        smokeMat.color.setRGB(0.93 - n * 0.65, 0.91 - n * 0.65, 0.88 - n * 0.62);
        smokeMat.emissive.setRGB(0.6 * (1 - n) + 0.08, 0.58 * (1 - n) + 0.06, 0.55 * (1 - n) + 0.05);

        for (const m of moored) {
          m.b.position.y = wave(m.x, m.z) * 0.6 + 0.05;
          m.b.rotation.set(Math.sin(t * 1.3 + m.ph) * 0.05, m.r + Math.sin(t * 0.3 + m.ph) * 0.07, Math.sin(t * 1.1 + m.ph) * 0.08);
        }
        const u = ((t * 4.5) / routeLen) % 1;
        route.getPointAt(u, tmp); route.getTangentAt(u, tan);
        traveller.position.set(tmp.x, wave(tmp.x, tmp.z) * 0.85 + 0.05, tmp.z);
        traveller.rotation.set(Math.sin(t * 1.4) * 0.05, Math.atan2(tan.x, tan.z), -0.12 + Math.sin(t * 1.1) * 0.06);

        for (let i = 0; i < FOLK; i++) {
          const f = folk[i];
          const s = Math.sin(t * f.sp * 4 + f.ph), a = f.a0 + f.amp * s;
          const dir = Math.cos(t * f.sp * 4 + f.ph) >= 0 ? 1 : -1;
          const x = Math.sin(a) * f.r, z = BAY_Z + Math.cos(a) * f.r;
          dummy.position.set(x, QUAY_H + Math.abs(Math.sin(t * 6 + f.ph)) * 0.08, z);
          dummy.rotation.set(0, a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2), Math.sin(t * 6 + f.ph) * 0.04); dummy.scale.setScalar(1);
          dummy.updateMatrix(); folkBody.setMatrixAt(i, dummy.matrix); folkHead.setMatrixAt(i, dummy.matrix);
        }
        folkBody.instanceMatrix.needsUpdate = true; folkHead.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < GULLS; i++) {
          const g = gullData[i], a = t * g.sp + g.ph;
          dummy.position.set(g.cx + Math.cos(a) * g.r, g.y + Math.sin(a * 2) * 1.5, g.cz + Math.sin(a) * g.r);
          dummy.rotation.set(0, -a + (g.sp > 0 ? Math.PI : 0), (g.sp > 0 ? 0.3 : -0.3));
          dummy.scale.set(1, Math.sin(t * 7 + g.ph * 3) * 1.4, 1);
          dummy.updateMatrix(); gulls.setMatrixAt(i, dummy.matrix);
        }
        gulls.instanceMatrix.needsUpdate = true;
      },
    };
  },
};
