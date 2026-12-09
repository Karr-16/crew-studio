// Gearhaven Works — an engineer's island of brick, brass and moving iron.
export default {
  name: 'Gearhaven Works',
  author: 'engineer',
  color: '#e0892f',
  blurb: 'A working island of brick and brass. The tide turns a great wheel that drives a gear train, a governor and the harbour clock; windmills grind, a little locomotive circles the observatory, the crane swings cargo — and now and then the rocket lifts off and lands again.',
  build({ THREE, rng }) {
    const group = new THREE.Group();
    const TAU = Math.PI * 2;
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
    const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const lerp = (a, b, k) => a + (b - a) * k;

    // ------------------------------------------------------------------ materials
    const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.82, metalness: 0, ...o });
    const mat = {
      brick: M(0xa04f38), brickDark: M(0x6f3527), stone: M(0xd6cbb2), stoneDark: M(0x8f8676),
      iron: M(0x4c535b, { metalness: 0.45, roughness: 0.5 }), steel: M(0x838c94, { metalness: 0.45, roughness: 0.5 }),
      brass: M(0xd9a845, { metalness: 0.7, roughness: 0.35 }), copper: M(0x63b5a2, { roughness: 0.6, metalness: 0.15 }),
      rust: M(0xb5582c), cream: M(0xeee4cd), white: M(0xf4f2ec), red: M(0xc93a2c), yellow: M(0xf2b22e),
      wood: M(0x8c6644), woodDark: M(0x5b4130), concrete: M(0xb4aea2), slate: M(0x4b5866),
      canvas: M(0xeee3c8, { side: THREE.DoubleSide }), dark: M(0x24282d), green: M(0x2f6a4c),
      vcol: M(0xffffff, { vertexColors: true }), rubber: M(0x1d1f22), leaf: M(0x3d7a45), ore: M(0x4a4038),
    };
    const glowMats = [];
    const glow = (color, emissive, day, night, o = {}) => { const m = M(color, { emissive, emissiveIntensity: day, ...o }); glowMats.push([m, day, night]); return m; };
    const winMat = glow(0x3b3631, 0xffb45a, 0.0, 2.0);
    const lampMat = glow(0xfff1d0, 0xffd590, 0.1, 3.5);
    const obsGlow = glow(0x2a1210, 0xff5a3a, 0.1, 2.4, { side: THREE.BackSide });
    const lanternMat = glow(0xfff6d8, 0xffd27a, 0.3, 4.5);
    const blinkMat = M(0x5a0d08, { emissive: 0xff2a14, emissiveIntensity: 0.5 });
    const greenMat = M(0x0b4a1a, { emissive: 0x30ff60, emissiveIntensity: 0.5 });

    // ------------------------------------------------------------------ helpers
    const _c = new THREE.Color();
    function paint(geo, fn) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      const p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i += 3) {
        const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
        const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
        const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
        _c.set(fn(cx, cy, cz, i / 3));
        for (let k = 0; k < 3; k++) { col[(i + k) * 3] = _c.r; col[(i + k) * 3 + 1] = _c.g; col[(i + k) * 3 + 2] = _c.b; }
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g;
    }
    function mesh(geo, m, parent = group, x = 0, y = 0, z = 0, cast = true) {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
    }
    const lathe = (pts, seg = 12) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const cyl = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);

    const unitBox = box(1, 1, 1), unitCyl = cyl(0.5, 0.5, 1, 6);
    const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
    const _q = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _m4 = new THREE.Matrix4(), _e = new THREE.Euler();
    // Beams: a batch of struts between point pairs, built as one InstancedMesh.
    function Beams(parent, m, geo = unitBox, cast = true) {
      const L = [];
      const api = {
        seg(ax, ay, az, bx, by, bz, w, d = w) { L.push([ax, ay, az, bx, by, bz, w, d]); return api; },
        done() {
          if (!L.length) return null;
          const im = new THREE.InstancedMesh(geo, m, L.length);
          L.forEach((b, i) => {
            _d.set(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
            const len = _d.length() || 1e-4;
            _q.setFromUnitVectors(_up, _d.multiplyScalar(1 / len));
            _p.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); _s.set(b[6], len, b[7]);
            im.setMatrixAt(i, _m4.compose(_p, _q, _s));
          });
          im.castShadow = cast; im.receiveShadow = true; parent.add(im); return im;
        },
      };
      return api;
    }
    // Inst: a batch of placed copies (pos, scale, euler, optional color).
    function Inst(parent, geo, m, cast = true) {
      const L = [];
      return {
        add(x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, color) { L.push([x, y, z, sx, sy, sz, rx, ry, rz, color]); },
        done() {
          if (!L.length) return null;
          const im = new THREE.InstancedMesh(geo, m, L.length);
          L.forEach((a, i) => {
            _p.set(a[0], a[1], a[2]); _q.setFromEuler(_e.set(a[6], a[7], a[8])); _s.set(a[3], a[4], a[5]);
            im.setMatrixAt(i, _m4.compose(_p, _q, _s));
            if (a[9] !== undefined) im.setColorAt(i, _c.set(a[9]));
          });
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          im.castShadow = cast; im.receiveShadow = true; parent.add(im); return im;
        },
      };
    }
    function latticeTower(bs, cx, cz, y0, y1, s0, s1, step, th) {
      const n = Math.max(1, Math.round((y1 - y0) / step));
      const C = (k, y) => { const s = lerp(s0, s1, (y - y0) / (y1 - y0)) / 2; return [cx + ((k === 0 || k === 3) ? -s : s), y, cz + (k < 2 ? -s : s)]; };
      for (let k = 0; k < 4; k++) bs.seg(...C(k, y0), ...C(k, y1), th * 1.6);
      for (let i = 0; i <= n; i++) {
        const ya = y0 + (y1 - y0) * i / n, yb = y0 + (y1 - y0) * (i + 1) / n;
        for (let k = 0; k < 4; k++) {
          bs.seg(...C(k, ya), ...C((k + 1) % 4, ya), th);
          if (i < n) { if ((i + k) % 2) bs.seg(...C(k, ya), ...C((k + 1) % 4, yb), th * 0.8); else bs.seg(...C((k + 1) % 4, ya), ...C(k, yb), th * 0.8); }
        }
      }
    }
    function railingCircle(bs, cx, y, cz, r, n, h = 1.1, th = 0.09, a0 = 0, a1 = TAU) {
      const full = a1 - a0 >= TAU - 1e-6;
      for (let i = 0; i < n + (full ? 0 : 1); i++) {
        const aa = a0 + (a1 - a0) * i / n, ab = a0 + (a1 - a0) * (i + 1) / n;
        const x0 = cx + Math.cos(aa) * r, z0 = cz + Math.sin(aa) * r, x1 = cx + Math.cos(ab) * r, z1 = cz + Math.sin(ab) * r;
        bs.seg(x0, y, z0, x0, y + h, z0, th);
        if (i < n) { bs.seg(x0, y + h, z0, x1, y + h, z1, th); bs.seg(x0, y + h * 0.5, z0, x1, y + h * 0.5, z1, th * 0.7); }
      }
    }
    function railingLine(bs, ax, az, bx, bz, y, h = 1.1, spacing = 1.3, th = 0.09) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / spacing));
      for (let i = 0; i <= n; i++) { const k = i / n; bs.seg(lerp(ax, bx, k), y, lerp(az, bz, k), lerp(ax, bx, k), y + h, lerp(az, bz, k), th); }
      bs.seg(ax, y + h, az, bx, y + h, bz, th); bs.seg(ax, y + h * 0.5, az, bx, y + h * 0.5, bz, th * 0.7);
    }
    function ladder(bs, x, z, y0, y1, lx, lz, w = 0.8) {
      const hx = lx * w / 2, hz = lz * w / 2;
      bs.seg(x - hx, y0, z - hz, x - hx, y1, z - hz, 0.08); bs.seg(x + hx, y0, z + hz, x + hx, y1, z + hz, 0.08);
      for (let y = y0 + 0.3; y < y1; y += 0.45) bs.seg(x - hx, y, z - hz, x + hx, y, z + hz, 0.06);
    }
    // arched window: a thin extruded arch (unit: 1 wide, 2 tall, origin at sill centre)
    const archGeo = (() => {
      const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.5, 1.5); s.absarc(0, 1.5, 0.5, 0, Math.PI, false); s.lineTo(-0.5, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -0.1); return g;
    })();
    const winSets = new Map();
    // window on a wall: (x,y,z) sill centre in parent space, facing angle ry (0 => faces +z)
    function win(x, y, z, ry, w = 1, h = 1, parent = group) {
      let s = winSets.get(parent);
      if (!s) { s = [Inst(parent, archGeo, winMat, false), Inst(parent, unitBox, mat.stone, false)]; winSets.set(parent, s); }
      s[0].add(x, y, z, w, h, 1, 0, ry, 0);
      s[1].add(x + Math.sin(ry) * 0.12, y - 0.08, z + Math.cos(ry) * 0.12, w * 1.35, 0.16, 0.35, 0, ry, 0);
    }
    const blinkers = Inst(group, new THREE.IcosahedronGeometry(0.32, 0), blinkMat, false);
    const lamps = Inst(group, new THREE.IcosahedronGeometry(0.38, 0), lampMat, false);
    const lampPoles = Beams(group, mat.iron, unitCyl);
    const poolTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,200,120,1)'); gr.addColorStop(0.45, 'rgba(255,170,80,0.45)'); gr.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const pools = Inst(group, new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), poolMat, false);
    function lampPost(x, z, y = ground(x, z), h = 4.2) {
      pools.add(x + 0.6, y + 0.12, z, 5.5, 1, 5.5);
      lampPoles.seg(x, y - 0.3, z, x, y + h, z, 0.18);
      lampPoles.seg(x, y + h, z, x + 0.7, y + h + 0.2, z, 0.1);
      lamps.add(x + 0.75, y + h - 0.05, z, 1, 0.8, 1);
    }

    // ------------------------------------------------------------------ terrain
    const mkNoise = terms => { const ph = terms.map(() => rng() * TAU); return a => { let s = 0; for (let i = 0; i < terms.length; i++) s += terms[i][1] * Math.sin(terms[i][0] * a + ph[i]); return s; }; };
    const coastN = mkNoise([[2, 0.05], [3, 0.04], [5, 0.03], [9, 0.02], [14, 0.012]]);
    const platN = mkNoise([[2, 0.05], [3, 0.05], [6, 0.03], [11, 0.02], [17, 0.01]]);
    const rockN = mkNoise([[3, 0.12], [5, 0.08], [8, 0.05]]);
    const PC = [0, 8], PR = 27, PH = 12.5, LH = [-38, 22];
    function ground(x, z) {
      const d = Math.hypot(x, z), th = Math.atan2(z, x), rc = 45 * (1 + coastN(th)), k = d / rc;
      const bump = Math.sin(x * 0.31 + 1.3) * Math.cos(z * 0.27) * 0.45 + Math.sin(x * 0.11 - z * 0.13) * 0.6;
      let h = k < 1 ? 2.0 + (1 - k) * 3.5 + bump * ss(1, 0.85, k) : 2.0 - (d - rc) * 1.25;
      h = Math.max(h, -10 + bump);
      const pd = Math.hypot(x - PC[0], z - PC[1]), pr = PR * (1 + platN(Math.atan2(z - PC[1], x - PC[0])));
      h = lerp(h, PH + bump * 0.15, ss(pr + 3.5, pr, pd));
      const ld = Math.hypot(x - LH[0], z - LH[1]), lr = 9 * (1 + rockN(Math.atan2(z - LH[1], x - LH[0])));
      h = Math.max(h, lerp(h, 12.5, ss(lr + 4.5, lr - 1, ld)));
      if (x < -26 && x > -52 && z < -48) h = Math.min(h, lerp(h, -9, ss(-48, -51, z)));
      return h;
    }
    const roads = [[46, -6, 26, -4], [26, -4, 28, 24], [26, -4, 10, -28], [10, -28, -4, -38], [10, -28, 4, -20], [-4, -38, 7.5, -39]];
    function roadD(x, z) {
      let m = 1e9;
      for (const [ax, az, bx, bz] of roads) {
        const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
        m = Math.min(m, Math.hypot(x - ax - vx * t, z - az - vz * t));
      }
      return m;
    }
    const OBS = [2, 12], RAIL_R = 9.2;
    {
      const RINGS = 50, SEG = 128, RMAX = 66, grid = [];
      for (let i = 0; i <= RINGS; i++) {
        const row = [], r = RMAX * Math.pow(i / RINGS, 0.92);
        for (let j = 0; j < SEG; j++) {
          const a = (j + (rng() - 0.5) * (i ? 0.35 : 0)) / SEG * TAU, rr = i ? r + (rng() - 0.5) * 0.5 : 0;
          const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
          row.push([x, ground(x, z), z]);
        }
        grid.push(row);
      }
      const tris = [];
      for (let j = 0; j < SEG; j++) tris.push([grid[0][0], grid[1][j], grid[1][(j + 1) % SEG]]);
      for (let i = 1; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
        const j1 = (j + 1) % SEG, a = grid[i][j], b = grid[i][j1], c = grid[i + 1][j1], d = grid[i + 1][j];
        if ((i + j) % 2) { tris.push([a, b, c], [a, c, d]); } else { tris.push([a, b, d], [b, c, d]); }
      }
      const pos = new Float32Array(tris.length * 9), col = new Float32Array(tris.length * 9);
      const pal = {
        grass: [0x7b9a4a, 0x6f8f43, 0x86a352, 0x789445], plat: [0x6c8d45, 0x77984b, 0x82a050],
        sand: [0xdcc48e, 0xd3b983, 0xe2cb97], wet: [0x8f7f60, 0x9a8a68], rock: [0x7d6b5c, 0x6a5a4e, 0x8a7866, 0x74655a],
        cliff: [0x9a8170, 0x8a6f5f, 0xa68c78], gravel: [0x9d958a, 0x8f877c, 0xa59d90],
      };
      const pick = arr => arr[(rng() * arr.length) | 0];
      const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
      tris.forEach((t, n) => {
        let [A, B, C] = t;
        e1.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); e2.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]);
        e1.cross(e2); if (e1.y < 0) { [B, C] = [C, B]; e1.negate(); }
        const ny = e1.normalize().y, cx = (A[0] + B[0] + C[0]) / 3, cy = (A[1] + B[1] + C[1]) / 3, cz = (A[2] + B[2] + C[2]) / 3;
        const d = Math.hypot(cx, cz), od = Math.abs(Math.hypot(cx - OBS[0], cz - OBS[1]) - RAIL_R);
        let c;
        if (cy < -2.5) c = pick(pal.wet);
        else if (ny < 0.62) c = pick(cy > 7 ? pal.cliff : pal.rock);
        else if (cy > 11 && od < 1.4) c = pick(pal.gravel);
        else if (roadD(cx, cz) < 1.7 && cy < 7) c = pick(pal.gravel);
        else if (cy < 3.4 && d > 35) c = pick(pal.sand);
        else c = pick(cy > 10 ? pal.plat : pal.grass);
        _c.set(c);
        [A, B, C].forEach((P, k) => { pos.set(P, n * 9 + k * 3); col.set([_c.r, _c.g, _c.b], n * 9 + k * 3); });
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      const terr = mesh(g, mat.vcol); terr.castShadow = true;
    }

    // scatter: rocks, trees, bushes
    {
      const rockG = paint(new THREE.DodecahedronGeometry(1, 0), () => [0x7d6b5c, 0x6a5a4e, 0x8f7d6c][(rng() * 3) | 0]);
      const rk = Inst(group, rockG, mat.vcol);
      for (let i = 0; i < 70; i++) {
        const a = rng() * TAU, r = 41 + rng() * 9, x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (x > 34 && z > -24 && z < 8) continue;           // quay
        if (z < -36 && x > -50 && x < 18) continue;           // tide house
        const s = 0.8 + rng() * 2.2;
        rk.add(x, ground(x, z) + s * 0.2, z, s * (0.8 + rng() * 0.5), s * (0.5 + rng() * 0.4), s * (0.8 + rng() * 0.5), rng(), rng() * 6, rng());
      }
      rk.done();
      const trunks = Inst(group, cyl(0.18, 0.28, 1, 5), mat.woodDark);
      const pines = Inst(group, paint(new THREE.ConeGeometry(1, 1, 7), () => [0x2f6b3e, 0x386f40, 0x2a5f39][(rng() * 3) | 0]), mat.vcol);
      const spots = [[-10, -14], [-22, 2], [-20, -2], [8, 30], [-12, 30], [20, 6], [22, 12], [-4, -16], [-40, 28], [-43, 16], [-31, 27], [16, -2], [-8, 4]];
      for (const [x, z] of spots) {
        const y = ground(x, z), h = 3 + rng() * 2.5;
        trunks.add(x, y + 0.8, z, 1, 1.6, 1);
        pines.add(x, y + 1.4 + h * 0.5, z, h * 0.42, h, h * 0.42, 0, rng() * 6, 0);
        pines.add(x, y + 1.4 + h * 0.95, z, h * 0.3, h * 0.7, h * 0.3, 0, rng() * 6, 0);
      }
      trunks.done(); pines.done();
      const bush = Inst(group, paint(new THREE.IcosahedronGeometry(1, 0), () => [0x4f8a44, 0x5d9a4a, 0x467a3c][(rng() * 3) | 0]), mat.vcol);
      for (let i = 0; i < 46; i++) {
        const a = rng() * TAU, r = 6 + rng() * 36, x = Math.cos(a) * r, z = Math.sin(a) * r, y = ground(x, z);
        if (roadD(x, z) < 3 || Math.abs(Math.hypot(x - OBS[0], z - OBS[1]) - RAIL_R) < 2.5 || Math.hypot(x - OBS[0], z - OBS[1]) < RAIL_R) continue;
        if (x > 34 && z > -24 && z < 8) continue;
        if (Math.hypot(x - 28, z - 26) < 9 || z < -38) continue;
        const s = 0.6 + rng() * 0.9;
        bush.add(x, y + s * 0.4, z, s * 1.3, s, s * 1.3, 0, rng() * 6, 0);
      }
      bush.done();
    }

    // ------------------------------------------------------------------ TIDE ENGINE HOUSE + gear train + clock
    const anim = {};
    {
      const tg = new THREE.Group(); group.add(tg);
      const brickG = paint(box(32, 22, 9), (x, y, z) => (Math.abs(y - 6.5) < 0.6 || y > 10.6 ? 0xd6cbb2 : [0xb85a3e, 0xad5236, 0xc0654a][(rng() * 3) | 0]));
      mesh(brickG, mat.vcol, tg, -14, 3, -45.5);              // x -30..2, y -8..14, z -50..-41
      mesh(box(33, 0.8, 10), mat.stone, tg, -14, 14.2, -45.5);  // cornice
      // gable roof along x
      const rs = new THREE.Shape(); rs.moveTo(-5.2, 0); rs.lineTo(5.2, 0); rs.lineTo(0, 4.2); rs.lineTo(-5.2, 0);
      const roofG = new THREE.ExtrudeGeometry(rs, { depth: 33, bevelEnabled: false }); roofG.rotateY(-Math.PI / 2); roofG.translate(2.5, 0, 0);
      const roof = mesh(roofG, mat.slate, tg, 0, 14.6, -45.5);
      // stone pier behind the wheel
      mesh(box(16, 10, 6), mat.stoneDark, tg, -38, -3, -47);
      // quoins (corner stones)
      const quo = Inst(tg, unitBox, mat.stone);
      for (let y = -7; y < 14; y += 1.4) for (const x of [-30, 2]) quo.add(x, y, -50, 1.4 + ((y * 10) % 2 ? 0.4 : 0), 0.7, 1.4);
      quo.done();
      // windows: front right section, side and back
      for (const x of [-5.5, -1.5]) { win(x, 0.5, -50.05, Math.PI, 1.6, 1.6); win(x, 7.2, -50.05, Math.PI, 1.6, 1.4); }
      for (const z of [-48, -43.5]) { win(2.05, 0.5, z, Math.PI / 2, 1.6, 1.6); win(2.05, 7.2, z, Math.PI / 2, 1.6, 1.4); }
      for (let x = -27; x < 0; x += 4.5) win(x, 7.2, -40.95, 0, 1.6, 1.4);
      // pilasters, drainpipes and a painted sign board
      const pil = Inst(tg, unitBox, mat.stone);
      for (const x of [-29.3, -22, -14.5, -8, 1.3]) { pil.add(x, 3, -50.25, 1.3, 22, 0.5); pil.add(x, -7.2, -50.4, 1.8, 1.6, 0.8); }
      pil.done();
      for (const x of [-26, -3.4]) mesh(cyl(0.18, 0.18, 20, 6), mat.iron, tg, x, 4, -50.4, false);
      {
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const g = cv.getContext('2d');
        g.fillStyle = '#23352e'; g.fillRect(0, 0, 512, 64); g.strokeStyle = '#d9a845'; g.lineWidth = 5; g.strokeRect(5, 5, 502, 54);
        g.fillStyle = '#f0d58a'; g.font = 'bold 36px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GEARHAVEN  TIDE  WORKS', 256, 34);
        const st = new THREE.CanvasTexture(cv); st.colorSpace = THREE.SRGBColorSpace;
        const sm = glow(0xffffff, 0xffffff, 0.0, 0.5, { map: st, emissiveMap: st, flatShading: false });
        const sign = mesh(new THREE.PlaneGeometry(13, 1.6), sm, tg, -19, 12.1, -50.55, false); sign.rotation.y = Math.PI;
      }
      // ladder down to the water and a mooring ring
      const tb = Beams(tg, mat.iron);
      ladder(tb, 1.2, -50.3, -6, 14.6, 1, 0);

      // clock tower
      const ctG = paint(box(8, 16, 7), (x, y) => (Math.abs(y + 1.5) < 0.5 || y > 7.2 ? 0xd6cbb2 : [0xb85a3e, 0xad5236, 0xc0654a][(rng() * 3) | 0]));
      mesh(ctG, mat.vcol, tg, -6, 22, -47);                    // y 14..30, z -50.5..-43.5
      mesh(box(9, 0.8, 8), mat.stone, tg, -6, 30.2, -47);
      const spire = mesh(new THREE.ConeGeometry(6, 5.5, 4), mat.copper, tg, -6, 33.3, -47); spire.rotation.y = Math.PI / 4;
      mesh(cyl(0.08, 0.08, 3, 4), mat.iron, tg, -6, 37.3, -47);
      blinkers.add(-6, 38.9, -47);
      const vane = new THREE.Group(); vane.position.set(-6, 37.6, -47); tg.add(vane);
      mesh(box(2.4, 0.08, 0.08), mat.iron, vane); const vt = mesh(new THREE.ConeGeometry(0.3, 0.7, 4), mat.iron, vane, 1.3, 0, 0); vt.rotation.z = -Math.PI / 2;
      mesh(box(0.6, 0.5, 0.05), mat.iron, vane, -1.1, 0.1, 0);
      anim.vane = vane;
      win(-6, 15.5, -50.55, Math.PI, 1.2, 1.2); win(-6, 15.5, -43.45, 0, 1.2, 1.2);
      // clock face
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g2 = cv.getContext('2d');
      g2.fillStyle = '#f5e9c8'; g2.beginPath(); g2.arc(128, 128, 124, 0, TAU); g2.fill();
      g2.lineWidth = 10; g2.strokeStyle = '#3a2a1a'; g2.stroke();
      g2.fillStyle = '#2a1f14';
      for (let i = 0; i < 60; i++) { g2.save(); g2.translate(128, 128); g2.rotate(i / 60 * TAU); const big = i % 5 === 0; g2.fillRect(big ? -4 : -1.5, -114, big ? 8 : 3, big ? 18 : 8); g2.restore(); }
      g2.font = 'bold 24px serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
      ['XII', 'III', 'VI', 'IX'].forEach((s, i) => { const a = i / 4 * TAU - Math.PI / 2; g2.fillText(s, 128 + Math.cos(a) * 76, 128 + Math.sin(a) * 76); });
      g2.font = 'italic bold 15px serif'; g2.fillText('TIDE WORKS', 128, 168);
      const ctex = new THREE.CanvasTexture(cv); ctex.colorSpace = THREE.SRGBColorSpace;
      const clockMat = glow(0xffffff, 0xffe2a8, 0.0, 1.0, { map: ctex, emissiveMap: ctex, flatShading: false });
      for (const [z, ry] of [[-50.56, Math.PI], [-43.44, 0]]) {
        const f = mesh(new THREE.CircleGeometry(3, 32), clockMat, tg, -6, 24.5, z, false); f.rotation.y = ry;
        const rim = mesh(new THREE.TorusGeometry(3.05, 0.22, 4, 32), mat.brass, tg, -6, 24.5, z, false); rim.rotation.y = ry;
      }
      const hands = [];
      for (const [z, dir] of [[-50.75, 1], [-43.25, -1]]) {
        const hh = new THREE.Group(), mm = new THREE.Group(); hh.position.set(-6, 24.5, z); mm.position.set(-6, 24.5, z);
        tg.add(hh, mm);
        mesh(box(0.32, 1.7, 0.06), mat.dark, hh, 0, 0.75, 0, false);
        mesh(box(0.2, 2.5, 0.06), mat.dark, mm, 0, 1.15, z < -47 ? -0.05 : 0.05, false);
        mesh(cyl(0.22, 0.22, 0.2, 8).rotateX(Math.PI / 2), mat.brass, tg, -6, 24.5, z - 0.02 * dir, false);
        hands.push([hh, mm, dir]);
      }
      anim.hands = hands;

      // water wheel
      const W = new THREE.Group(); W.position.set(-38, 0.5, -52.5); tg.add(W);
      for (const z of [-1.1, 1.1]) mesh(new THREE.TorusGeometry(6.2, 0.28, 4, 40), mat.woodDark, W, 0, 0, z);
      for (const z of [-1.1, 1.1]) mesh(new THREE.TorusGeometry(3.2, 0.2, 4, 24), mat.woodDark, W, 0, 0, z);
      const wb = Beams(W, mat.wood);
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * TAU, c = Math.cos(a), s = Math.sin(a);
        for (const z of [-1.1, 1.1]) wb.seg(c * 0.8, s * 0.8, z, c * 6.1, s * 6.1, z, 0.3, 0.22);
      }
      for (let i = 0; i < 20; i++) {           // paddles
        const a = (i + 0.5) / 20 * TAU, c = Math.cos(a), s = Math.sin(a);
        wb.seg(c * 4.6, s * 4.6, 0, c * 6.9, s * 6.9, 0, 0.16, 2.6);
      }
      wb.done();
      mesh(cyl(0.9, 0.9, 3.0, 10).rotateX(Math.PI / 2), mat.iron, W);
      const wr = Inst(W, new THREE.OctahedronGeometry(0.12, 0), mat.iron, false);
      for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; for (const z of [-1.4, 1.4]) wr.add(Math.cos(a) * 6.2, Math.sin(a) * 6.2, z); }
      wr.done();
      mesh(cyl(0.45, 0.45, 6, 8).rotateX(Math.PI / 2), mat.steel, tg, -38, 0.5, -51.2);   // axle into pier
      anim.wheel = W;

      // gear train (pitch-matched teeth that really mesh)
      const PITCH = 1.3;
      function gearGeo(n, th) {
        const r = n * PITCH / TAU, ri = r - 0.5, ro = r + 0.5, st = TAU / n;
        const s = new THREE.Shape();
        for (let i = 0; i < n; i++) {
          const a = i * st;
          [[ri, -0.3], [ro, -0.12], [ro, 0.12], [ri, 0.3]].forEach(([rr, f], k) => {
            const x = rr * Math.cos(a + f * st), y = rr * Math.sin(a + f * st);
            if (i === 0 && k === 0) s.moveTo(x, y); else s.lineTo(x, y);
          });
        }
        s.closePath();
        const hub = 0.95, rim = ri - 0.55;
        const hp = new THREE.Path(); hp.absarc(0, 0, 0.4, 0, TAU, true); s.holes.push(hp);
        let nh = 0, hr = 0, rm = 0;
        if (rim - hub > 1.3) {
          nh = n >= 24 ? 6 : 5; rm = (hub + rim) / 2;
          hr = Math.min((rim - hub) / 2 - 0.12, rm * Math.sin(Math.PI / nh) - 0.3);
          for (let k = 0; k < nh; k++) { const a = k / nh * TAU; const p = new THREE.Path(); p.absarc(rm * Math.cos(a), rm * Math.sin(a), hr, 0, TAU, true); s.holes.push(p); }
        }
        const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 1, curveSegments: 7 });
        g.translate(0, 0, -th / 2);
        return { g, r, rim, nh, rm, hr };
      }
      const gears = [];
      const gb = Beams(tg, mat.iron, unitCyl);
      function addGear(n, x, y, z, ratio, off, gm) {
        const G = gearGeo(n, 0.7);
        const o = new THREE.Group(); o.position.set(x, y, z); tg.add(o);
        mesh(G.g, gm, o);
        mesh(cyl(0.95, 0.95, 1.1, 10).rotateX(Math.PI / 2), mat.iron, o);
        mesh(cyl(0.55, 0.55, 1.3, 6).rotateX(Math.PI / 2), mat.brass, o, 0, 0, 0, false);
        if (G.rim > 2) {   // rivet ring on the rim
          const rv = Inst(o, new THREE.OctahedronGeometry(0.11, 0), mat.iron, false);
          const nr = Math.round(TAU * (G.rim - 0.3) / 1.0);
          for (let k = 0; k < nr; k++) { const a = k / nr * TAU; rv.add(Math.cos(a) * (G.rim - 0.3), Math.sin(a) * (G.rim - 0.3), -0.42); }
          rv.done();
        }
        gb.seg(x, y, z, x, y, -50, 0.45);   // shaft back to the wall
        const gear = { o, n, r: G.r, x, y, z, ratio, off };
        gears.push(gear);
        return gear;
      }
      const mesh2 = (A, n, deg, z, gm) => {
        const al = deg * Math.PI / 180, rB = n * PITCH / TAU, dist = A.r + rB;
        const x = A.x + Math.cos(al) * dist, y = A.y + Math.sin(al) * dist;
        const ratio = -A.ratio * A.n / n, off = al + Math.PI + (al - A.off) * A.n / n - Math.PI / n;
        return addGear(n, x, y, z, ratio, off, gm);
      };
      const coax = (A, n, z, gm) => addGear(n, A.x, A.y, z, A.ratio, A.off, gm);
      const G1 = addGear(18, -38, 0.5, -54.5, 1, 0, mat.brass);
      const G2 = mesh2(G1, 10, 30, -54.5, mat.iron);
      const G3 = coax(G2, 24, -55.6, mat.brass);
      const G4 = mesh2(G3, 10, -12, -55.6, mat.iron);
      const G5 = coax(G4, 20, -51.0, mat.brass);
      const G6 = mesh2(G5, 12, 42, -51.0, mat.iron);
      const G7 = coax(G6, 14, -52.2, mat.brass);
      const G8 = mesh2(G7, 14, -25, -52.2, mat.iron);
      gb.done();
      anim.gears = gears;
      // bearing plates on the wall
      const bp = Inst(tg, unitBox, mat.iron);
      for (const g of gears) if (g.x > -30) bp.add(g.x, g.y, -50.15, 1.8, 1.8, 0.3);
      bp.done();
      // flyball governor on a bracket above G8
      const gov = new THREE.Group(); gov.position.set(G8.x, 14.9, -52.6); tg.add(gov);
      const gvb = Beams(tg, mat.iron);
      gvb.seg(G8.x - 1.2, 14.6, -50, G8.x - 1.2, 14.6, -53.6, 0.25); gvb.seg(G8.x + 1.2, 14.6, -50, G8.x + 1.2, 14.6, -53.6, 0.25);
      gvb.seg(G8.x - 1.4, 14.6, -53.4, G8.x + 1.4, 14.6, -53.4, 0.25);
      gvb.seg(G8.x, 14.6, -52.6, G8.x, G8.y, -52.6, 0.2);            // drive rod from G8
      gvb.done();
      mesh(cyl(0.08, 0.08, 3.6, 6), mat.steel, gov, 0, 1.8, 0);
      mesh(cyl(0.3, 0.3, 0.3, 8), mat.brass, gov, 0, 3.6, 0);
      const arms = [];
      for (const s of [1, -1]) {
        const arm = new THREE.Group(); arm.position.set(0, 3.5, 0); gov.add(arm);
        mesh(cyl(0.05, 0.05, 1.9, 4), mat.steel, arm, 0, -0.95, 0, false);
        mesh(new THREE.IcosahedronGeometry(0.42, 1), mat.brass, arm, 0, -1.9, 0);
        arms.push([arm, s]);
      }
      const collar = mesh(cyl(0.25, 0.25, 0.3, 8), mat.brass, gov, 0, 1.6, 0);
      anim.gov = { gov, arms, collar, G8 };
      // pipes from the engine house up to the works
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const k = i / 14, x = lerp(-26, -23, k), z = lerp(-41, 11, k);
        pts.push(new THREE.Vector3(x, Math.max(ground(x, z) + 1.4, lerp(13.5, 14, k) * (k < 0.12 ? 1 : 0)), z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      for (const dx of [0, 1.1]) {
        const tube = new THREE.TubeGeometry(curve, 60, 0.32, 6, false); tube.translate(dx, 0, 0);
        mesh(tube, dx ? mat.rust : mat.copper, group);
      }
      const ps = Beams(group, mat.iron);
      for (let i = 1; i < 14; i += 2) { const p = pts[i], gy = ground(p.x, p.z); if (p.y - gy > 0.6) { ps.seg(p.x - 0.5, gy - 0.3, p.z, p.x - 0.5, p.y, p.z, 0.22); ps.seg(p.x + 1.6, gy - 0.3, p.z, p.x + 1.6, p.y, p.z, 0.22); ps.seg(p.x - 0.6, p.y - 0.35, p.z, p.x + 1.7, p.y - 0.35, p.z, 0.2); } }
      ps.done();
      tb.done();
    }

    // ------------------------------------------------------------------ WINDMILLS
    const mills = [];
    function windmill(x, z, ry, speed) {
      const h0 = ground(x, z);
      const g = new THREE.Group(); g.position.set(x, h0, z); g.rotation.y = ry; group.add(g);
      mesh(paint(cyl(4.0, 4.5, 3.4, 8), () => [0xb85a3e, 0xad5236, 0xc0654a][(rng() * 3) | 0]), mat.vcol, g, 0, 0.9, 0);
      mesh(cyl(5.2, 5.2, 0.35, 16), mat.woodDark, g, 0, 2.75, 0);
      const bs = Beams(g, mat.woodDark);
      railingCircle(bs, 0, 2.9, 0, 5.05, 22, 1.0, 0.1);
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; bs.seg(Math.cos(a) * 4.1, 0.9, Math.sin(a) * 4.1, Math.cos(a) * 5.0, 2.6, Math.sin(a) * 5.0, 0.16); }
      mesh(paint(cyl(2.3, 3.6, 10, 8, 12), (cx, cy) => ((Math.floor((cy + 20) * 1.2) % 2) ? 0xf1ebdc : 0xddd2bb)), mat.vcol, g, 0, 7.6, 0);
      // windows / door
      win(0, 3.0, -3.45, Math.PI, 1.2, 1.3, g);
      for (const [y, a] of [[6.5, 0.9], [9.5, -0.6], [6.5, 3.6], [10.5, 2.4]]) { const rr = lerp(3.6, 2.3, (y - 2.6) / 10) - 0.05; win(Math.sin(a + Math.PI) * rr, y, Math.cos(a + Math.PI) * rr, a + Math.PI, 0.8, 0.8, g); }
      // cap
      const cap = mesh(lathe([[2.75, 0], [2.85, 0.35], [2.45, 1.5], [1.5, 2.35], [0.45, 2.75], [0, 2.8]], 10), mat.rust, g, 0, 12.6, 0);
      cap.scale.set(1, 1, 1.25);
      mesh(cyl(0.4, 0.4, 3.0, 8).rotateX(Math.PI / 2), mat.iron, g, 0, 13.7, -2.6);
      const sails = new THREE.Group(); sails.position.set(0, 13.7, -4.1); g.add(sails);
      mesh(cyl(0.75, 0.75, 1.0, 8).rotateX(Math.PI / 2), mat.iron, sails);
      mesh(new THREE.ConeGeometry(0.75, 0.8, 8).rotateX(-Math.PI / 2), mat.brass, sails, 0, 0, -0.9);
      const sb = Beams(sails, mat.wood);
      const cloth = Inst(sails, unitBox, mat.canvas);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.3, dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
        sb.seg(0, 0, -0.1, dx * 9.4, dy * 9.4, -0.1, 0.36);
        for (const l of [0.35, 1.95]) sb.seg(dx * 1.6 + px * l, dy * 1.6 + py * l, -0.15, dx * 9.2 + px * l, dy * 9.2 + py * l, -0.15, 0.12);
        for (let r = 1.6; r <= 9.25; r += 0.76) sb.seg(dx * r - px * 0.25, dy * r - py * 0.25, -0.2, dx * r + px * 2.05, dy * r + py * 2.05, -0.2, 0.09);
        const len = k % 2 ? 4.6 : 7.4, rc = 1.8 + len / 2;
        cloth.add(dx * rc + px * 1.15, dy * rc + py * 1.15, -0.05, 1.6, len, 0.05, 0, 0, a - Math.PI / 2);
      }
      sb.done(); cloth.done();
      // fantail at the back of the cap
      const fan = new THREE.Group(); fan.position.set(0, 13.6, 4.3); g.add(fan);
      const fb = Beams(g, mat.woodDark);
      fb.seg(0, 13.2, 2.4, 0, 13.6, 4.3, 0.15); fb.seg(-0.8, 12.7, 2.5, 0, 13.6, 4.3, 0.12); fb.seg(0.8, 12.7, 2.5, 0, 13.6, 4.3, 0.12); fb.done();
      const fbl = Inst(fan, unitBox, mat.white);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; fbl.add(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0, 0.5, 1.4, 0.05, 0.3, 0, a - Math.PI / 2); }
      fbl.done();
      bs.done();
      mills.push({ sails, fan, speed, ph: rng() * 6 });
    }
    windmill(-15, -6, 0.25, 0.55);
    windmill(14, -11, -0.3, 0.42);

    // ------------------------------------------------------------------ OBSERVATORY + rail loop + locomotive
    {
      const [ox, oz] = OBS, y0 = PH - 0.4;
      const og = new THREE.Group(); og.position.set(ox, y0, oz); group.add(og);
      const prof = [[0, 0], [6.3, 0], [6.3, 1.3], [5.7, 1.5], [5.1, 12], [5.8, 12.3], [5.8, 13.1], [5.2, 13.2], [5.2, 17], [0, 17]];
      mesh(paint(lathe(prof, 16), (x, y) => (y < 1.4 || (y > 11.9 && y < 13.3) ? 0xc9bea6 : ((Math.floor(y * 0.9) % 2) ? 0xeee4cd : 0xe5d9bf))), mat.vcol, og);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; for (const [y, rr] of [[4, 5.5], [8.5, 5.22]]) win(Math.sin(a) * rr, y, Math.cos(a) * rr, a, 0.9, 1.1, og); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; win(Math.sin(a) * 5.25, 14.2, Math.cos(a) * 5.25, a, 0.8, 0.8, og); }
      // door with steps
      mesh(box(2, 3.2, 0.4), mat.woodDark, og, 0, 2.6, -5.6);
      for (let k = 0; k < 3; k++) mesh(box(3, 0.4, 1), mat.stoneDark, og, 0, 0.2 + k * 0.4, -6.8 + k * 0.4);
      const ob = Beams(og, mat.iron);
      railingCircle(ob, 0, 13.1, 0, 5.7, 28, 1.0, 0.09);
      for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; ob.seg(Math.cos(a) * 5.0, 11.2, Math.sin(a) * 5.0, Math.cos(a) * 5.75, 12.4, Math.sin(a) * 5.75, 0.18); }
      ladder(ob, 5.0 * Math.cos(2.2), 5.0 * Math.sin(2.2), 13.2, 17.4, -Math.sin(2.2), Math.cos(2.2), 0.7);
      ob.done();
      // dome with a real slit
      const dome = new THREE.Group(); dome.position.y = 17; og.add(dome);
      mesh(new THREE.SphereGeometry(5.4, 24, 10, 0.32, TAU - 0.64, 0, Math.PI / 2), M(0x63b5a2, { side: THREE.DoubleSide, roughness: 0.55, metalness: 0.2 }), dome);
      mesh(new THREE.SphereGeometry(5.2, 16, 8, 0, TAU, 0, Math.PI / 2), obsGlow, dome, 0, 0, 0, false);
      mesh(new THREE.TorusGeometry(5.42, 0.22, 4, 32).rotateX(Math.PI / 2), mat.brass, dome, 0, 0.1, 0);
      for (let k = 0; k < 10; k++) {
        const a = 0.32 + k / 9 * (TAU - 0.64);
        const rib = mesh(new THREE.TorusGeometry(5.45, 0.09, 3, 14, Math.PI / 2), k === 0 || k === 9 ? mat.iron : mat.brass, dome, 0, 0, 0, false);
        rib.rotation.y = Math.PI + a;
        if (k === 0 || k === 9) rib.scale.set(1, 1, 3);
      }
      mesh(lathe([[0.5, 0], [0.4, 0.5], [0.15, 1.2], [0.05, 2.6], [0, 2.7]], 6), mat.brass, dome, 0, 5.3, 0);
      blinkers.add(ox, y0 + 17 + 8.15, oz);
      // telescope
      const tel = new THREE.Group(); tel.position.set(0, 1.2, 0); dome.add(tel);
      mesh(box(0.4, 1.8, 2.4), mat.iron, dome, -0.0, 0.3, 0);
      mesh(lathe([[0.75, -2.6], [0.8, 2.8], [0.95, 3.0], [0.95, 4.3], [0.85, 4.35], [0.85, 3.2], [0.55, -2.4], [0.0, -2.8]], 10), mat.white, tel);
      mesh(cyl(0.98, 0.98, 0.4, 10), mat.brass, tel, 0, 0.5, 0);
      mesh(cyl(0.25, 0.25, 1.6, 6), mat.brass, tel, 0.8, 1.2, 0).rotation.z = 0.1;
      anim.dome = dome; anim.tel = tel;

      // radio dish
      const dg = new THREE.Group(); dg.position.set(14, ground(14, 21), 21); group.add(dg);
      const db = Beams(dg, mat.steel);
      latticeTower(db, 0, 0, 0, 5, 2.6, 1.2, 1.25, 0.12); db.done();
      const pan = new THREE.Group(); pan.position.y = 5.3; dg.add(pan);
      mesh(cyl(0.5, 0.6, 0.6, 8), mat.iron, pan);
      const tilt = new THREE.Group(); tilt.position.y = 0.6; pan.add(tilt);
      const dpts = []; for (let i = 0; i <= 8; i++) { const r = i / 8 * 3.4; dpts.push([r, r * r * 0.09]); }
      mesh(lathe(dpts, 18), M(0xf2f0ea, { side: THREE.DoubleSide }), tilt, 0, 0.3, 0);
      const fdb = Beams(tilt, mat.steel);
      for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; fdb.seg(Math.cos(a) * 3.2, 1.25, Math.sin(a) * 3.2, 0, 3.2, 0, 0.07); }
      fdb.done();
      mesh(cyl(0.25, 0.12, 0.6, 6), mat.iron, tilt, 0, 3.3, 0);
      tilt.rotation.x = -0.8;
      anim.dish = { pan, tilt };

      // rail loop
      const ry = PH + 0.12;
      for (const r of [RAIL_R - 0.45, RAIL_R + 0.45]) mesh(new THREE.TorusGeometry(r, 0.08, 3, 72).rotateX(Math.PI / 2), mat.steel, group, ox, ry + 0.22, oz, false);
      const sl = Inst(group, unitBox, mat.woodDark, false);
      for (let i = 0; i < 64; i++) { const a = i / 64 * TAU; sl.add(ox + Math.cos(a) * RAIL_R, ry, oz + Math.sin(a) * RAIL_R, 1.6, 0.2, 0.4, 0, -a, 0); }
      sl.done();
      // locomotive (built facing +x)
      const train = [];
      const loco = new THREE.Group(); group.add(loco);
      mesh(box(3.6, 0.45, 1.3), mat.dark, loco, 0, 0.7, 0);
      mesh(cyl(0.58, 0.58, 2.2, 10).rotateZ(Math.PI / 2), mat.green, loco, 0.4, 1.5, 0);
      for (const x of [-0.4, 0.5, 1.3]) mesh(cyl(0.62, 0.62, 0.12, 10).rotateZ(Math.PI / 2), mat.brass, loco, x, 1.5, 0, false);
      mesh(lathe([[0.2, 0], [0.2, 0.6], [0.38, 0.95], [0.3, 1.0]], 8), mat.dark, loco, 1.1, 2.0, 0);
      mesh(new THREE.SphereGeometry(0.3, 8, 4, 0, TAU, 0, Math.PI / 2), mat.brass, loco, 0.1, 2.05, 0);
      mesh(box(1.2, 1.5, 1.4), mat.green, loco, -1.2, 1.65, 0);
      mesh(box(1.5, 0.12, 1.6), mat.dark, loco, -1.2, 2.45, 0);
      mesh(new THREE.ConeGeometry(0.6, 0.6, 4).rotateZ(-Math.PI / 2).rotateX(Math.PI / 4), mat.red, loco, 1.95, 0.75, 0);
      const headlamp = mesh(new THREE.IcosahedronGeometry(0.2, 0), lampMat, loco, 1.6, 1.6, 0, false);
      const lw = Inst(loco, cyl(0.38, 0.38, 0.15, 10).rotateX(Math.PI / 2), mat.red);
      for (const x of [-1.1, 0.1, 1.2]) for (const z of [-0.55, 0.55]) lw.add(x, 0.45, z);
      lw.done();
      win(-1.2, 1.55, 0.71, 0, 0.6, 0.45, loco); win(-1.2, 1.55, -0.71, Math.PI, 0.6, 0.45, loco);
      train.push([loco, 0]);
      for (let c = 1; c <= 2; c++) {
        const cart = new THREE.Group(); group.add(cart);
        mesh(box(2.4, 0.3, 1.1), mat.dark, cart, 0, 0.65, 0);
        mesh(lathe([[0.55, 0], [0.95, 1.0], [0.95, 1.05], [0, 1.05]], 4).scale(1.5, 1, 0.95).rotateY(Math.PI / 4), mat.rust, cart, 0, 0.8, 0).rotation.y = 0;
        mesh(new THREE.DodecahedronGeometry(0.75, 0), mat.ore, cart, 0, 1.85, 0).scale.set(1.3, 0.5, 0.9);
        const cw = Inst(cart, cyl(0.3, 0.3, 0.12, 8).rotateX(Math.PI / 2), mat.iron);
        for (const x of [-0.75, 0.75]) for (const z of [-0.5, 0.5]) cw.add(x, 0.4, z);
        cw.done();
        train.push([cart, c]);
      }
      anim.train = { train, ox, oz, y: ry + 0.1 };
      // railway water tower
      {
        const wx = 11.5, wz = -1, wy = ground(wx, wz);
        const wg = new THREE.Group(); wg.position.set(wx, wy, wz); group.add(wg);
        const wbm = Beams(wg, mat.woodDark);
        latticeTower(wbm, 0, 0, 0, 6, 3.4, 2.8, 2, 0.16); wbm.done();
        mesh(paint(cyl(2.2, 2.2, 2.8, 14, 4), (x, y) => (Math.abs(y) > 1.05 || Math.abs(y) < 0.1 ? 0x3a3f45 : 0x8c6644)), mat.vcol, wg, 0, 7.4, 0);
        mesh(new THREE.ConeGeometry(2.6, 1.5, 14), mat.slate, wg, 0, 9.55, 0);
        const sp = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.9, 7, -0.5), new THREE.Vector3(-3.4, 6.6, -1.5), new THREE.Vector3(-3.8, 5.2, -2.2)]);
        mesh(new THREE.TubeGeometry(sp, 8, 0.2, 6, false), mat.iron, wg);
        const lb2 = Beams(wg, mat.iron); ladder(lb2, 1.75, -1.2, 0, 6.2, 0.6, -0.8, 0.6); lb2.done();
      }
      // semaphore signal that drops as the train approaches
      {
        const sa = 3.75, sx = ox + Math.cos(sa) * (RAIL_R + 1.6), sz = oz + Math.sin(sa) * (RAIL_R + 1.6), sy = ground(sx, sz);
        mesh(cyl(0.12, 0.16, 5.2, 6), mat.white, group, sx, sy + 2.6, sz);
        const armG = new THREE.Group(); armG.position.set(sx, sy + 4.7, sz); armG.rotation.y = -sa; group.add(armG);
        const sarm = new THREE.Group(); armG.add(sarm);
        mesh(paint(box(0.15, 0.3, 1.8), (x, y, z) => (z > 0.5 ? 0xf4f2ec : 0xc93a2c)), mat.vcol, sarm, 0.2, 0, 0.8, false);
        lamps.add(sx, sy + 5.35, sz, 0.5);
        anim.signal = { sarm, sa };
      }
      anim.headlamp = headlamp;
    }

    // ------------------------------------------------------------------ FACTORY: sawtooth shed, chimneys, tanks
    const chimneyTops = [];
    {
      const fx = -17, fz = 17, fy = ground(fx, fz);
      const fg = new THREE.Group(); fg.position.set(fx, fy, fz); group.add(fg);
      mesh(box(15, 1.2, 10), mat.stoneDark, fg, 0, -0.2, 0);
      mesh(paint(box(14, 4.4, 9), (x, y) => (y > 1.8 ? 0xd6cbb2 : [0xb85a3e, 0xad5236, 0xc0654a][(rng() * 3) | 0])), mat.vcol, fg, 0, 2.6, 0);
      // sawtooth roof extruded along x
      const s = new THREE.Shape(); s.moveTo(-4.5, 0);
      for (let i = 0; i < 3; i++) { const z0 = -4.5 + i * 3; s.lineTo(z0, 2.2); s.lineTo(z0 + 3, 0); }
      s.lineTo(-4.5, 0);
      const rg = new THREE.ExtrudeGeometry(s, { depth: 14, bevelEnabled: false }); rg.rotateY(-Math.PI / 2); rg.translate(7, 0, 0);
      mesh(rg, mat.slate, fg, 0, 4.8, 0);
      for (let i = 0; i < 3; i++) { const g = mesh(box(13.6, 2.0, 0.12), winMat, fg, 0, 5.85, -4.5 + i * 3 + 0.06, false); g.castShadow = false; }
      for (let x = -5.5; x <= 5.5; x += 2.75) { win(x, 1.6, -4.55, Math.PI, 1.2, 1.2, fg); win(x, 1.6, 4.55, 0, 1.2, 1.2, fg); }
      mesh(box(3, 3.2, 0.3), mat.woodDark, fg, 7.05, 1.6, 0).rotation.y = Math.PI / 2;
      // chimneys
      for (const [cx, cz, h] of [[-3, 5.5, 16], [3, 6, 12.5]]) {
        const p = [[1.7, 0], [1.7, 2.4], [1.35, 2.6], [0.95, h], [1.25, h + 0.25], [1.25, h + 1.0], [0.85, h + 1.05], [0.85, h + 0.6]];
        mesh(paint(lathe(p, 10), (x, y) => (y > h - 2.2 && y < h - 1.2 ? 0xf2efe6 : y > h - 0.2 ? 0x2b2b2b : [0x9c4632, 0xa85640, 0x8f3f2d][(rng() * 3) | 0])), mat.vcol, fg, cx, 0, cz);
        const cb = Beams(fg, mat.iron); ladder(cb, cx, cz - 1.3, 2.6, h, 1, 0, 0.5); cb.done();
        blinkers.add(fx + cx + 1.3, fy + h + 0.6, fz + cz);
        chimneyTops.push([fx + cx, fy + h + 1.3, fz + cz]);
      }
      // storage tanks with ladders and railings
      for (const [tx, tz, r, h, c] of [[9, 7, 2.6, 6, mat.rust], [12.5, 10, 2.0, 5, mat.cream]]) {
        const tgp = new THREE.Group(); tgp.position.set(tx, 0, tz); fg.add(tgp);
        mesh(lathe([[r + 0.3, -0.5], [r + 0.3, 0.4], [r, 0.5], [r, h], [r * 0.8, h + 0.7], [r * 0.4, h + 1.0], [0, h + 1.1]], 14), c, tgp);
        for (let y = 1.5; y < h; y += 1.6) mesh(new THREE.TorusGeometry(r + 0.02, 0.08, 3, 20).rotateX(Math.PI / 2), mat.iron, tgp, 0, y, 0, false);
        const tbm = Beams(tgp, mat.iron);
        ladder(tbm, -r - 0.25, 0, 0, h + 0.4, 0, 1, 0.6);
        railingCircle(tbm, 0, h + 0.55, 0, r * 0.82, 12, 0.8, 0.07, Math.PI * 0.6, Math.PI * 1.4);
        tbm.done();
      }
      // pipe from tanks into shed
      const tc = new THREE.CatmullRomCurve3([new THREE.Vector3(7.5, 3.4, 6), new THREE.Vector3(5, 5.2, 5.2), new THREE.Vector3(2, 6.2, 4.6), new THREE.Vector3(0, 6.5, 3)]);
      mesh(new THREE.TubeGeometry(tc, 16, 0.28, 6, false), mat.copper, fg);
      // barrels & crates in the yard
      const barrels = Inst(group, paint(cyl(0.5, 0.5, 1.2, 8), (x, y) => (Math.abs(y) > 0.35 && Math.abs(y) < 0.45 ? 0x333333 : 0xffffff)), mat.vcol);
      const crates = Inst(group, unitBox, mat.wood);
      for (let i = 0; i < 9; i++) { const x = fx - 6 + (i % 3) * 1.1, z = fz - 6.5 - Math.floor(i / 3) * 1.1; barrels.add(x, ground(x, z) + 0.6, z, 1, 1, 1, 0, 0, 0, [0x2f6fa8, 0xc0452f, 0x3f8f5a][i % 3]); }
      for (let i = 0; i < 7; i++) { const x = 40 + (i % 4) * 1.3, z = -2 + Math.floor(i / 4) * 1.4; crates.add(x, 3.55, z, 1.1, 1.1, 1.1, 0, rng() * 0.4, 0); }
      barrels.done(); crates.done();
      anim.barrels = barrels; anim.crates = crates;
    }

    // ------------------------------------------------------------------ LIGHTHOUSE on the headland
    {
      const [lx, lz] = LH, ly = 12.2;
      const lg = new THREE.Group(); lg.position.set(lx, ly, lz); group.add(lg);
      mesh(paint(cyl(4.4, 4.8, 1.6, 12), () => 0x9a9182), mat.vcol, lg, 0, 0.3, 0);
      mesh(paint(lathe([[3.6, 0], [2.5, 19.5], [3.3, 20.2], [3.3, 20.8], [0, 20.8]], 14), (x, y) => (y > 19.4 ? 0x3a3f45 : (Math.floor(y / 3.9) % 2 ? 0xc93a2c : 0xf4f2ec))), mat.vcol, lg, 0, 1.0, 0);
      for (let i = 0; i < 5; i++) { const y = 3 + i * 3.4, a = i * 1.4, r = lerp(3.6, 2.5, (y - 1) / 19.5) - 0.02; win(Math.sin(a) * r, y, Math.cos(a) * r, a, 0.6, 0.6, lg); }
      mesh(box(1.4, 2.4, 0.6), mat.woodDark, lg, 0, 2.3, -3.4);
      const lb = Beams(lg, mat.dark);
      railingCircle(lb, 0, 21.8, 0, 3.15, 20, 1.0, 0.08);
      for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; lb.seg(Math.cos(a) * 1.95, 21.8, Math.sin(a) * 1.95, Math.cos(a) * 1.95, 24.7, Math.sin(a) * 1.95, 0.12); }
      lb.done();
      mesh(cyl(1.9, 1.9, 2.9, 10, 1), lanternMat, lg, 0, 23.25, 0, false);
      mesh(cyl(2.1, 2.1, 0.3, 10), mat.dark, lg, 0, 21.95, 0);
      mesh(lathe([[2.4, 0], [2.2, 0.5], [1.2, 1.6], [0.35, 2.3], [0.2, 3.0], [0, 3.1]], 10), mat.red, lg, 0, 24.7, 0);
      mesh(new THREE.IcosahedronGeometry(0.35, 0), mat.dark, lg, 0, 28.0, 0);
      // rotating beams
      const beam = new THREE.Group(); beam.position.set(0, 23.3, 0); lg.add(beam);
      const bm = new THREE.ShaderMaterial({
        uniforms: { opacity: { value: 0 }, color: { value: new THREE.Color(0xfff0c0) } },
        vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float opacity; uniform vec3 color; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float a = opacity * pow(vUv.y, 1.8) * edge; gl_FragColor = vec4(color * a, a); }',
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      bm.opacity = 0;
      const bg = new THREE.ConeGeometry(4.5, 28, 16, 1, true); bg.translate(0, -14, 0); bg.rotateZ(Math.PI / 2);
      for (const ry of [0, Math.PI]) { const b = new THREE.Mesh(bg, bm); b.rotation.y = ry; b.castShadow = false; b.receiveShadow = false; beam.add(b); }
      mesh(new THREE.IcosahedronGeometry(0.7, 1), lanternMat, beam, 0, 0, 0, false);
      anim.beam = beam; anim.beamMat = bm;
      // keeper's cottage
      const kg = new THREE.Group(); kg.position.set(lx + 6, ground(lx + 6, lz - 4), lz - 4); kg.rotation.y = 0.4; group.add(kg);
      mesh(box(5, 3, 4), mat.white, kg, 0, 1.3, 0);
      const krs = new THREE.Shape(); krs.moveTo(-2.4, 0); krs.lineTo(2.4, 0); krs.lineTo(0, 1.9); krs.lineTo(-2.4, 0);
      const kr = new THREE.ExtrudeGeometry(krs, { depth: 5.6, bevelEnabled: false }); kr.rotateY(Math.PI / 2); kr.translate(-2.8, 0, 0);
      mesh(kr, mat.red, kg, 0, 2.8, 0);
      mesh(box(0.8, 2, 0.8), mat.brick, kg, 1.5, 4, 0.8);
      win(-1, 0.6, -2.02, Math.PI, 0.8, 0.8, kg); win(1, 0.6, -2.02, Math.PI, 0.8, 0.8, kg);
      lampPost(lx + 2, lz - 8);
    }

    // ------------------------------------------------------------------ QUAY, containers, crane, tug
    const Q = { x0: 37, x1: 59, z0: -22, z1: 4, y: 3.0 };
    {
      const qx = (Q.x0 + Q.x1) / 2, qz = (Q.z0 + Q.z1) / 2;
      mesh(paint(new THREE.BoxGeometry(Q.x1 - Q.x0, 1.2, Q.z1 - Q.z0, 22, 1, 1), (x, y) => (y > 0.5 ? ((Math.floor(x + 30) % 2) ? 0x9a7652 : 0x8c6a48) : 0x6b5038)), mat.vcol, group, qx, Q.y - 0.6, qz);
      const piles = Inst(group, cyl(0.45, 0.5, 1, 6), mat.woodDark);
      for (let x = Q.x0 + 1; x <= Q.x1; x += 3) for (const z of [Q.z0 + 0.4, Q.z1 - 0.4]) piles.add(x, -3.5, z, 1, 13, 1);
      for (let z = Q.z0 + 3; z < Q.z1; z += 3) piles.add(Q.x1 - 0.4, -3.5, z, 1, 13, 1);
      piles.done();
      const boll = Inst(group, lathe([[0.45, 0], [0.4, 0.5], [0.3, 0.7], [0.55, 0.9], [0.55, 1.05], [0, 1.1]], 8), mat.iron);
      for (let z = Q.z0 + 2; z < Q.z1; z += 4.5) boll.add(Q.x1 - 1.0, Q.y, z);
      boll.done();
      const tyres = Inst(group, new THREE.TorusGeometry(0.55, 0.22, 4, 10), mat.rubber);
      for (let z = Q.z0 + 4; z < Q.z1; z += 4.5) tyres.add(Q.x1 + 0.15, Q.y - 1.1, z, 1, 1, 1, 0, Math.PI / 2, 0);
      tyres.done();
      const qb = Beams(group, mat.iron); ladder(qb, Q.x1 + 0.1, Q.z0 + 6.2, -3, Q.y + 0.6, 0, 1, 0.7); qb.done();
      // containers with corrugated texture
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 16; const g = cv.getContext('2d');
      for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#b8b8b8' : '#f2f2f2'; g.fillRect(i * 4, 0, 4, 16); }
      g.fillStyle = '#888'; g.fillRect(0, 0, 64, 1.5); g.fillRect(0, 14.5, 64, 1.5);
      const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
      const contMat = M(0xffffff, { map: ct });
      const cont = Inst(group, box(6, 2.6, 2.5), contMat);
      const ccol = [0xc0452f, 0x2f6fa8, 0x2f8f6a, 0xe0a030, 0x8a4a8a, 0xd8d0c0, 0x2a7c8c];
      for (let row = 0; row < 3; row++) for (let st = 0; st < 3 - (row === 2 ? 1 : 0); st++) {
        cont.add(Q.x0 + 6 + row * 0.2, Q.y + 1.3 + st * 2.6, Q.z0 + 3 + row * 2.6, 1, 1, 1, 0, 0, 0, ccol[(row * 3 + st * 2) % ccol.length]);
      }
      for (let st = 0; st < 2; st++) cont.add(Q.x0 + 13.5, Q.y + 1.3 + st * 2.6, Q.z1 - 3, 1, 1, 1, 0, Math.PI / 2, 0, ccol[(st + 4) % 7]);
      cont.done();
      anim.contMat = contMat;
      for (const [x, z] of [[Q.x0 + 2, Q.z1 - 1], [Q.x1 - 2, Q.z1 - 1], [Q.x1 - 2, Q.z0 + 1], [Q.x0 + 2, Q.z0 + 1]]) lampPost(x, z, Q.y);

      // crane
      const cx = 49, cz = -9, top = 27;
      const cg = new THREE.Group(); group.add(cg);
      mesh(box(4, 1.2, 4), mat.concrete, cg, cx, Q.y + 0.6, cz);
      const cb = Beams(cg, mat.yellow);
      latticeTower(cb, cx, cz, Q.y + 1.2, top, 2.4, 2.0, 2.0, 0.14);
      ladder(cb, cx, cz, Q.y + 1.2, top, 1, 0, 0.6);
      cb.done();
      const slew = new THREE.Group(); slew.position.set(cx, top, cz); cg.add(slew);
      mesh(cyl(1.6, 1.6, 0.8, 12), mat.dark, slew, 0, 0.4, 0);
      mesh(box(2.4, 2.2, 2.2), mat.yellow, slew, 0.6, 1.9, 1.7);
      win(0.6, 1.5, 2.82, 0, 1.4, 0.7, slew); win(1.82, 1.5, 1.7, Math.PI / 2, 1.2, 0.7, slew);
      const jb = Beams(slew, mat.yellow);
      const JL = 19, CJ = 8;
      // jib: triangular truss along +x
      for (const z of [-0.8, 0.8]) jb.seg(-0.5, 0.9, z, JL, 0.9, z, 0.18);
      jb.seg(-0.5, 2.3, 0, JL, 1.5, 0, 0.18);
      for (let x = 0; x < JL; x += 1.2) {
        const yt = lerp(2.3, 1.5, x / JL), yt2 = lerp(2.3, 1.5, (x + 1.2) / JL);
        jb.seg(x, 0.9, -0.8, x, 0.9, 0.8, 0.1);
        jb.seg(x, 0.9, -0.8, x + 1.2, yt2, 0, 0.09); jb.seg(x, 0.9, 0.8, x + 1.2, yt2, 0, 0.09);
        jb.seg(x + 1.2, 0.9, -0.8, x + 1.2, yt2, 0, 0.09); jb.seg(x + 1.2, 0.9, 0.8, x + 1.2, yt2, 0, 0.09);
        void yt;
      }
      // counter-jib
      for (const z of [-0.9, 0.9]) jb.seg(0, 0.9, z, -CJ, 0.9, z, 0.2);
      for (let x = 0; x > -CJ; x -= 1.6) { jb.seg(x, 0.9, -0.9, x, 0.9, 0.9, 0.1); jb.seg(x, 0.9, -0.9, x - 1.6, 0.9, 0.9, 0.08); }
      // A-frame apex and tie bars
      jb.seg(-0.6, 0.9, -0.8, 0, 6, 0, 0.18); jb.seg(-0.6, 0.9, 0.8, 0, 6, 0, 0.18);
      jb.seg(0.6, 0.9, -0.8, 0, 6, 0, 0.18); jb.seg(0.6, 0.9, 0.8, 0, 6, 0, 0.18);
      jb.done();
      const ties = Beams(slew, mat.steel, unitCyl);
      ties.seg(0, 6, 0, 13, 1.75, 0, 0.07); ties.seg(0, 6, 0, -CJ + 0.8, 1.0, 0.5, 0.07); ties.seg(0, 6, 0, -CJ + 0.8, 1.0, -0.5, 0.07); ties.done();
      mesh(paint(box(2.2, 2.2, 2.6, 4, 1, 1), (x) => ((Math.floor((x + 5) * 1.8) % 2) ? 0xf2b22e : 0x222222)), mat.vcol, slew, -CJ + 1.2, 0.1, 0);
      mesh(box(2.2, 1.0, 2.6), mat.concrete, slew, -CJ + 3.5, 0.3, 0);
      const tipB = mesh(new THREE.IcosahedronGeometry(0.3, 0), blinkMat, slew, JL, 1.9, 0, false);
      const apB = mesh(new THREE.IcosahedronGeometry(0.3, 0), blinkMat, slew, 0, 6.35, 0, false);
      void tipB; void apB;
      const trolley = new THREE.Group(); trolley.position.set(10, 0.6, 0); slew.add(trolley);
      mesh(box(1.4, 0.5, 2.0), mat.dark, trolley);
      const cable = mesh(cyl(0.05, 0.05, 1, 4), mat.dark, trolley, 0, -0.5, 0, false);
      const hook = new THREE.Group(); trolley.add(hook);
      mesh(lathe([[0.25, -0.6], [0.55, -0.4], [0.55, 0.35], [0.25, 0.55]], 8), mat.yellow, hook);
      mesh(box(4.8, 0.25, 0.3), mat.dark, hook, 0, -1.0, 0);
      const hb = Beams(hook, mat.dark); hb.seg(0, -0.6, 0, -2.2, -2.5, 0, 0.05); hb.seg(0, -0.6, 0, 2.2, -2.5, 0, 0.05); hb.done();
      const box1 = mesh(box(6, 2.6, 2.5), contMat, hook, 0, -3.9, 0);
      box1.material = M(0xffffff, { map: ct, color: 0x2f8f6a });
      anim.crane = { slew, trolley, cable, hook };
      blinkers.add(cx, top + 0.1, cz);

      // tug boat
      const tug = new THREE.Group(); group.add(tug);
      const hs = new THREE.Shape(); hs.moveTo(-3.2, -1.4); hs.lineTo(2.2, -1.4); hs.quadraticCurveTo(4.2, -1.2, 4.6, 0); hs.quadraticCurveTo(4.2, 1.2, 2.2, 1.4); hs.lineTo(-3.2, 1.4); hs.quadraticCurveTo(-3.8, 0, -3.2, -1.4);
      const hg = new THREE.ExtrudeGeometry(hs, { depth: 1.8, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 1, curveSegments: 5 });
      hg.rotateX(-Math.PI / 2); hg.translate(0, -1.0, 0);
      mesh(paint(hg, (x, y) => (y > 0.5 ? 0x8c6a48 : y > -0.2 ? 0x22262b : 0xc93a2c)), mat.vcol, tug);
      mesh(box(2.6, 1.6, 2.0), mat.white, tug, -0.6, 1.6, 0);
      mesh(box(1.6, 1.1, 1.7), mat.white, tug, 0.0, 2.95, 0);
      mesh(box(1.8, 0.12, 1.9), mat.dark, tug, 0.0, 3.55, 0);
      win(0.82, 2.7, 0, Math.PI / 2, 1.1, 0.4, tug); win(-0.5, 1.3, 1.02, 0, 0.6, 0.5, tug); win(-1.3, 1.3, 1.02, 0, 0.6, 0.5, tug);
      mesh(paint(lathe([[0.45, 0], [0.45, 1.6], [0.5, 1.65], [0.5, 1.9], [0, 1.9]], 10), (x, y) => (y > 1.3 ? 0x222222 : y > 0.9 ? 0xf2b22e : 0xc93a2c)), mat.vcol, tug, -1.6, 2.4, 0);
      mesh(cyl(0.06, 0.06, 2.5, 4), mat.dark, tug, 0.3, 4.6, 0);
      const tugLamp = mesh(new THREE.IcosahedronGeometry(0.18, 0), greenMat, tug, 0.3, 5.9, 0, false);
      void tugLamp;
      const tt = Inst(tug, new THREE.TorusGeometry(0.4, 0.17, 4, 8), mat.rubber);
      for (const x of [-2, 0, 2]) for (const z of [-1.55, 1.55]) tt.add(x, 0.3, z, 1, 1, 1, 0, 0, 0);
      tt.add(4.6, 0.2, 0, 1, 1, 1, 0, Math.PI / 2, 0);
      tt.done();
      tug.position.set(60, 0, 12); tug.rotation.y = -0.5;
      anim.tug = { tug, x: 60, z: 12, wx: null, wz: null, ry: -0.5 };
    }

    // ------------------------------------------------------------------ ROCKET PAD with a launch & landing cycle
    {
      const px = 27, pz = 27, py = 3.4;
      const pg = new THREE.Group(); pg.position.set(px, 0, pz); group.add(pg);
      mesh(paint(new THREE.CylinderGeometry(7.2, 8.2, 3.2, 24, 1), (x, y, z) => (y > 1.4 && Math.hypot(x, z) > 6.0 ? ((Math.floor((Math.atan2(z, x) + 4) * 6) % 2) ? 0xf2b22e : 0x23262a) : 0xb0aa9e)), mat.vcol, pg, 0, py - 1.6, 0);
      mesh(new THREE.RingGeometry(2.0, 2.6, 20).rotateX(-Math.PI / 2), mat.dark, pg, 0, py + 0.02, 0, false);
      // flame trench
      mesh(box(3.0, 0.2, 9), mat.dark, pg, 0, py + 0.01, -4.5, false);
      // gantry tower
      const gx = 5.2;
      const gb = Beams(pg, mat.red);
      latticeTower(gb, gx, 0, py, py + 22, 2.6, 2.6, 2.2, 0.15);
      gb.done();
      const gw = Beams(pg, mat.iron);
      ladder(gw, gx + 1.35, 0, py, py + 22, 0, 1, 0.7);
      for (const y of [7, 13, 19]) { mesh(box(3.4, 0.2, 3.4), mat.iron, pg, gx, py + y, 0); railingLine(gw, gx + 1.7, -1.7, gx + 1.7, 1.7, py + y, 0.9, 1.2, 0.07); }
      gw.done();
      blinkers.add(px + gx, py + 22.5, pz);
      mesh(cyl(0.12, 0.12, 4, 4), mat.iron, pg, gx, py + 24, 0);
      blinkers.add(px + gx, py + 26.1, pz);
      // swing arm
      const arm = new THREE.Group(); arm.position.set(gx - 1.3, py + 13, 0); pg.add(arm);
      const ab = Beams(arm, mat.iron);
      for (const z of [-0.4, 0.4]) for (const y of [0, 0.8]) ab.seg(0, y, z, -2.4, y, z, 0.1);
      for (let x = 0; x > -2.4; x -= 0.6) { ab.seg(x, 0, -0.4, x - 0.6, 0.8, -0.4, 0.06); ab.seg(x, 0, 0.4, x - 0.6, 0.8, 0.4, 0.06); ab.seg(x, 0, -0.4, x, 0, 0.4, 0.06); }
      ab.done();
      // rocket
      const rk = new THREE.Group(); pg.add(rk);
      const body = [[0, 0], [1.0, 0], [1.25, 0.5], [1.25, 10.5], [1.2, 12.0], [0.95, 13.6], [0.55, 14.9], [0.15, 15.6], [0, 15.7]];
      mesh(paint(lathe(body, 16), (x, y, z) => (y > 2.6 && y < 3.6 ? 0x23262a : y > 8.6 && y < 9.0 ? 0xc93a2c : (y > 4 && y < 8 && Math.abs(Math.atan2(z, x) + 1.57) < 0.25 ? 0x23262a : 0xf4f2ec))), mat.vcol, rk);
      mesh(lathe([[0.45, 0], [0.9, -1.3], [0.95, -1.4], [0.5, -0.1]], 12), mat.iron, rk);
      win(0, 11.2, -1.22, Math.PI, 0.45, 0.35, rk);
      const rb = Beams(rk, mat.dark);
      for (let k = 0; k < 4; k++) {
        const a = k / 4 * TAU + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
        rb.seg(c * 1.2, 3.2, s * 1.2, c * 3.0, -1.5, s * 3.0, 0.2);
        rb.seg(c * 1.2, 0.6, s * 1.2, c * 2.5, -0.3, s * 2.5, 0.14);
      }
      rb.done();
      const legFeet = Inst(rk, cyl(0.5, 0.6, 0.2, 6), mat.dark);
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4; legFeet.add(Math.cos(a) * 3.05, -1.5, Math.sin(a) * 3.05); }
      legFeet.done();
      const finsG = Inst(rk, unitBox, mat.dark);
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; finsG.add(Math.cos(a) * 1.4, 12.2, Math.sin(a) * 1.4, 0.9, 0.9, 0.1, 0, -a, 0); }
      finsG.done();
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const flame = new THREE.Group(); flame.position.y = -1.3; rk.add(flame);
      const f1 = new THREE.Mesh(lathe([[0.85, 0], [1.1, -1.5], [0.8, -4.5], [0.3, -7.5], [0, -8.5]], 12), flameMat);
      const f2 = new THREE.Mesh(lathe([[0.55, 0], [0.6, -1.2], [0.3, -3.6], [0, -4.6]], 10), coreMat);
      for (const f of [f1, f2]) { f.castShadow = false; flame.add(f); }
      flame.visible = false;
      const rocketBase = py + 1.5;
      rk.position.set(0, rocketBase, 0);
      anim.rocket = { rk, flame, arm, base: rocketBase, flameMat, px, pz, py };
      lampPost(px - 8, pz - 6); lampPost(px + 6, pz - 8);
    }

    // ------------------------------------------------------------------ STEAMER JETTY facing the ring centre (pier head at local z -66)
    {
      const dy = 2.7;
      mesh(paint(new THREE.BoxGeometry(5, 0.5, 22, 1, 1, 22), (x, y, z) => (y > 0.2 ? ((Math.floor(z + 50) % 2) ? 0x9a7652 : 0x8c6a48) : 0x6b5038)), mat.vcol, group, 7.5, dy - 0.25, -50);
      mesh(paint(new THREE.BoxGeometry(20, 0.5, 6, 20, 1, 1), (x, y) => (y > 0.2 ? ((Math.floor(x + 30) % 2) ? 0x9a7652 : 0x8c6a48) : 0x6b5038)), mat.vcol, group, 4, dy - 0.25, -63);
      const jp = Inst(group, cyl(0.38, 0.45, 1, 6), mat.woodDark);
      for (let z = -41; z > -60; z -= 3) for (const x of [5.3, 9.7]) jp.add(x, (dy - 8.5) / 2, z, 1, dy + 8.5, 1);
      for (let x = -5.6; x <= 13.7; x += 2.4) for (const z of [-65.6, -60.4]) jp.add(x, (dy - 8.5) / 2, z, 1, dy + 8.5, 1);
      jp.done();
      const jb = Inst(group, lathe([[0.42, 0], [0.36, 0.45], [0.28, 0.65], [0.5, 0.82], [0.5, 0.95], [0, 1.0]], 8), mat.iron);
      for (const x of [-4.5, 1, 7, 12.8]) jb.add(x, dy, -65.3);
      jb.done();
      const jt = Inst(group, new THREE.TorusGeometry(0.55, 0.22, 4, 10), mat.rubber);
      for (const x of [-3, 3, 9]) jt.add(x, dy - 1.0, -66.15);
      jt.done();
      const jr = Beams(group, mat.woodDark);
      railingLine(jr, 9.9, -40, 9.9, -60, dy, 1.0, 1.4, 0.1);
      ladder(jr, 5.5, -66.2, -3, dy + 0.8, 1, 0, 0.7);
      jr.done();
      lampPost(9.6, -47, dy); lampPost(-5.4, -61, dy); lampPost(13.6, -61, dy);
      // tide office on the pier head
      const ho = new THREE.Group(); ho.position.set(11.6, dy, -61.8); group.add(ho);
      mesh(box(3.6, 2.8, 2.6), mat.cream, ho, 0, 1.4, 0);
      mesh(new THREE.ConeGeometry(2.9, 1.5, 4).rotateY(Math.PI / 4), mat.green, ho, 0, 3.55, 0).scale.set(1.05, 1, 0.8);
      win(-0.7, 0.9, -1.32, Math.PI, 0.8, 0.8, ho); win(1.82, 0.9, 0, Math.PI / 2, 0.8, 0.8, ho);
      mesh(box(1, 2, 0.12), mat.woodDark, ho, 0.8, 1.0, -1.33);
      // harbour light on the end post
      mesh(cyl(0.15, 0.2, 3.4, 6), mat.white, group, -5.7, dy + 1.7, -65.6);
      const nl = mesh(new THREE.IcosahedronGeometry(0.32, 0), greenMat, group, -5.7, dy + 3.6, -65.6, false); void nl;
      // moored rowing boat
      const rb = new THREE.Group(); group.add(rb);
      const hullG = new THREE.BoxGeometry(1.5, 0.7, 4.2, 2, 1, 4); const hp = hullG.attributes.position;
      for (let i = 0; i < hp.count; i++) { const z = hp.getZ(i), y = hp.getY(i); const k = 1 - Math.pow(Math.abs(z) / 2.1, 2) * 0.85; hp.setX(i, hp.getX(i) * k * (y < 0 ? 0.6 : 1)); if (z > 1.5) hp.setY(i, y + 0.15); }
      hullG.computeVertexNormals();
      mesh(paint(hullG, (x, y) => (y > 0.2 ? 0xf4f2ec : 0x2f6fa8)), mat.vcol, rb, 0, 0.3, 0);
      for (const z of [-0.8, 0.6]) mesh(box(1.2, 0.08, 0.35), mat.wood, rb, 0, 0.55, z);
      const oar = Beams(rb, mat.wood); oar.seg(-0.6, 0.6, -0.2, -1.9, 0.1, 1.4, 0.08); oar.seg(0.6, 0.6, -0.2, 1.7, 0.2, 1.6, 0.08); oar.done();
      anim.row = { rb, x: -1.8, z: -68.2, wx: null, wz: null };
    }

    // ------------------------------------------------------------------ MOONWELL LIFT-GAUGE
    // A neighbourly instrument: it samples the sea that Moonwell makes fall upward. Moonwater rises
    // up a glass column and hangs from the top; a dial and a drum recorder log it, and a brass
    // theodolite on top keeps its eye on the moon caught in Moonwell's tree.
    {
      const gx = -34, gz = -24, gy = ground(gx, gz) - 0.2;
      const G = new THREE.Group(); G.position.set(gx, gy, gz); group.add(G);
      mesh(cyl(4.4, 5.0, 1.8, 8), mat.concrete, G, 0, 0.2, 0);
      mesh(lathe([[2.7, 0], [2.9, 0.2], [2.9, 1.0], [2.55, 1.1], [2.45, 0.3], [0, 0.3]], 18), mat.stone, G, 0, 1.1, 0);
      const moonWater = glow(0x7c70c8, 0xb8a8ff, 0.2, 1.7);
      mesh(new THREE.CircleGeometry(2.45, 18).rotateX(-Math.PI / 2), moonWater, G, 0, 1.95, 0, false);
      const tw = Beams(G, mat.brass);
      latticeTower(tw, 0, 0, 1.1, 24, 6.2, 2.6, 2.3, 0.13);
      tw.done();
      const tl = Beams(G, mat.iron);
      ladder(tl, 0, 2.1, 1.1, 24.2, 1, 0, 0.6);
      railingCircle(tl, 0, 24.4, 0, 2.3, 14, 0.9, 0.07);
      tl.done();
      mesh(cyl(2.4, 2.4, 0.3, 14), mat.iron, G, 0, 24.25, 0);
      const glass = M(0xd8ecff, { transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.1, depthWrite: false, flatShading: false });
      mesh(new THREE.CylinderGeometry(0.95, 0.95, 21.6, 16, 1, true), glass, G, 0, 13.2, 0, false);
      for (let y = 2.6; y < 24; y += 3.6) mesh(new THREE.TorusGeometry(1.0, 0.13, 4, 16).rotateX(Math.PI / 2), mat.brass, G, 0, y, 0, false);
      mesh(new THREE.LatheGeometry([new THREE.Vector2(0.95, 0), new THREE.Vector2(2.1, -1.1)], 16), M(0xd9a845, { metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }), G, 0, 2.6, 0);
      const colMat = glow(0x9a90e8, 0xb4a6ff, 0.3, 3.2, { transparent: true, opacity: 0.85 });
      const column = mesh(new THREE.CylinderGeometry(0.8, 0.8, 1, 14), colMat, G, 0, 23, 0, false);
      const NDROP = 26;
      const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 0), colMat, NDROP);
      drops.frustumCulled = false; drops.castShadow = false; G.add(drops);
      const dropSeed = new Float32Array(NDROP * 2); for (let i = 0; i < dropSeed.length; i++) dropSeed[i] = rng();
      // dial on the front
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
      g.fillStyle = '#f4ead0'; g.beginPath(); g.arc(128, 128, 122, 0, TAU); g.fill(); g.lineWidth = 9; g.strokeStyle = '#3a2a1a'; g.stroke();
      g.strokeStyle = '#2a1f14';
      for (let i = 0; i <= 20; i++) { const a = -Math.PI * 1.25 + i / 20 * Math.PI * 1.5; g.lineWidth = i % 5 ? 2 : 5; g.beginPath(); g.moveTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); g.lineTo(128 + Math.cos(a) * (i % 5 ? 96 : 86), 128 + Math.sin(a) * (i % 5 ? 96 : 86)); g.stroke(); }
      g.strokeStyle = '#8a6fe0'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 102, -Math.PI * 0.05, Math.PI * 0.25); g.stroke();
      g.fillStyle = '#2a1f14'; g.font = 'bold 20px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('MOONWELL', 128, 160); g.font = 'italic 15px serif'; g.fillText('upward fall', 128, 182);
      const dtex = new THREE.CanvasTexture(cv); dtex.colorSpace = THREE.SRGBColorSpace;
      const dialMat = glow(0xffffff, 0xffe8c0, 0.0, 0.9, { map: dtex, emissiveMap: dtex, flatShading: false });
      const dial = mesh(new THREE.CircleGeometry(2.0, 28), dialMat, G, 0, 9.5, -2.75, false); dial.rotation.y = Math.PI;
      mesh(new THREE.TorusGeometry(2.05, 0.18, 4, 28), mat.brass, G, 0, 9.5, -2.76, false);
      const needle = new THREE.Group(); needle.position.set(0, 9.5, -2.9); G.add(needle);
      mesh(box(0.14, 1.7, 0.05), mat.red, needle, 0, 0.7, 0, false);
      mesh(cyl(0.18, 0.18, 0.1, 8).rotateX(Math.PI / 2), mat.brass, G, 0, 9.5, -2.95, false);
      // drum chart recorder
      const dcv = document.createElement('canvas'); dcv.width = 256; dcv.height = 64; const dg = dcv.getContext('2d');
      dg.fillStyle = '#f4efe2'; dg.fillRect(0, 0, 256, 64); dg.strokeStyle = '#c8bca0'; dg.lineWidth = 1;
      for (let x = 0; x < 256; x += 16) { dg.beginPath(); dg.moveTo(x, 0); dg.lineTo(x, 64); dg.stroke(); }
      dg.strokeStyle = '#6a4fd0'; dg.lineWidth = 2.5; dg.beginPath();
      for (let x = 0; x <= 256; x += 2) { const k = (x / 256 * 3) % 1, v = k < 0.8 ? k / 0.8 : (1 - k) / 0.2; const y = 54 - v * 44; if (x) dg.lineTo(x, y); else dg.moveTo(x, y); }
      dg.stroke();
      const drt = new THREE.CanvasTexture(dcv); drt.colorSpace = THREE.SRGBColorSpace;
      const drum = mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 20), M(0xffffff, { map: drt, flatShading: false }), G, 3.2, 2.0, -2.4);
      mesh(box(2.2, 0.9, 1.6), mat.green, G, 3.2, 0.95, -2.4);
      mesh(cyl(0.8, 0.8, 0.12, 20), mat.brass, G, 3.2, 2.7, -2.4, false);
      // theodolite on top, tracking Moonwell's moon
      const yaw = new THREE.Group(); yaw.position.set(0, 24.4, 0); G.add(yaw);
      mesh(cyl(0.7, 0.9, 0.6, 10), mat.iron, yaw, 0, 0.3, 0);
      for (const x of [-0.6, 0.6]) mesh(box(0.18, 1.6, 0.5), mat.brass, yaw, x, 1.2, 0);
      const pitch = new THREE.Group(); pitch.position.set(0, 1.7, 0); yaw.add(pitch);
      mesh(lathe([[0.32, -1.6], [0.36, 1.4], [0.5, 1.5], [0.5, 2.2], [0.42, 2.25], [0.0, -1.7]], 12).rotateX(Math.PI / 2), mat.brass, pitch);
      mesh(new THREE.CircleGeometry(0.4, 12), glow(0x2a2440, 0xc8b8ff, 0.3, 3.0, { flatShading: false }), pitch, 0, 0, 2.27, false);
      mesh(cyl(0.12, 0.12, 1.3, 6).rotateZ(Math.PI / 2), mat.iron, pitch);
      const sigMat = M(0x2a2440, { emissive: 0xb8a8ff, emissiveIntensity: 0.3 });
      mesh(new THREE.IcosahedronGeometry(0.4, 1), sigMat, G, 0, 27.6, 0, false);
      mesh(cyl(0.07, 0.07, 1.4, 4), mat.iron, G, 0, 26.7, 0, false);
      anim.gauge = { G, column, drops, dropSeed, NDROP, needle, drum, yaw, pitch, sigMat, gx, gy, gz, ready: false };
      lampPost(gx + 5.5, gz - 4);
    }

    // a few more lamp posts along the roads
    lampPost(30, -2); lampPost(18, -16); lampPost(4, -33); lampPost(-6, 1.5); lampPost(9, 1);

    // ------------------------------------------------------------------ gulls circling the headland
    const gullGeo = new THREE.BufferGeometry();
    gullGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, -1.1, 0.25, -0.1, 0, 0, -0.2, 0, 0, 0.3, 0, 0, -0.2, 1.1, 0.25, -0.1], 3));
    gullGeo.computeVertexNormals();
    const gulls = new THREE.InstancedMesh(gullGeo, M(0xf7f7f2, { side: THREE.DoubleSide }), 7);
    gulls.frustumCulled = false; gulls.castShadow = false; group.add(gulls);
    const gullP = []; for (let i = 0; i < 7; i++) gullP.push([8 + rng() * 14, 18 + rng() * 14, 0.25 + rng() * 0.2, rng() * TAU, rng() < 0.5 ? -1 : 1, rng() * 10]);
    const _gs = new THREE.Vector3(1, 1, 1);

    // ------------------------------------------------------------------ smoke / steam / spray particles
    const NCH = 14, NRK = 24, NLO = 10, NSP = 12, NP = NCH * 2 + NRK + NLO + NSP;
    const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), M(0xe8e4dc, { transparent: true, opacity: 0.82 }), NP);
    puffs.frustumCulled = false; puffs.castShadow = false; group.add(puffs);
    const seeds = new Float32Array(NP * 3); for (let i = 0; i < seeds.length; i++) seeds[i] = rng();

    // finalize batched instancers
    for (const [a, b] of winSets.values()) { a.done(); b.done(); }
    blinkers.done(); lamps.done(); lampPoles.done(); pools.done();

    // ------------------------------------------------------------------ lights (2)
    const engineLight = new THREE.PointLight(0xffb868, 0, 60, 1.6); engineLight.position.set(-20, 21, -60); group.add(engineLight);
    const padLight = new THREE.PointLight(0xffa050, 0, 70, 1.5); group.add(padLight);

    // ------------------------------------------------------------------ animation
    let W = 0, wheelSpeed = 0.25;
    const tmpV = new THREE.Vector3(), moonLocal = new THREE.Vector3();
    const TRAIN_SPD = 0.22;
    const P = 64;  // rocket cycle seconds
    const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    let fire = 0;

    function setPuff(i, x, y, z, s) { _p.set(x, y, z); _s.set(s, s, s); puffs.setMatrixAt(i, _m4.compose(_p, _q0, _s)); }

    return {
      group,
      update(t, dt, env) {
        const night = env.night;
        // emissives
        for (let i = 0; i < glowMats.length; i++) { const g = glowMats[i]; g[0].emissiveIntensity = g[1] + (g[2] - g[1]) * night; }
        const blink = (Math.sin(t * 3.2) > 0.55 ? 1 : 0.12) * (0.6 + night * 3);
        blinkMat.emissiveIntensity = blink;
        greenMat.emissiveIntensity = (Math.sin(t * 2.1 + 1) > 0.3 ? 1 : 0.15) * (0.6 + night * 3);
        engineLight.intensity = night * 550;

        // tide engine
        wheelSpeed = 0.26 + 0.12 * Math.sin(t * 0.13);
        W += wheelSpeed * dt;
        anim.wheel.rotation.z = W;
        const gs = anim.gears;
        for (let i = 0; i < gs.length; i++) gs[i].o.rotation.z = gs[i].off + gs[i].ratio * W;
        const gv = anim.gov, gw = Math.abs(gv.G8.ratio * wheelSpeed);
        gv.gov.rotation.y = gv.G8.ratio * W;
        const spread = 0.3 + clamp((gw - 1.2) * 0.5, 0, 0.6);
        for (let i = 0; i < gv.arms.length; i++) gv.arms[i][0].rotation.z = gv.arms[i][1] * spread;
        gv.collar.position.y = 3.5 - Math.cos(spread) * 1.9 + 0.1;
        for (let i = 0; i < anim.hands.length; i++) { const [hh, mm, dir] = anim.hands[i]; mm.rotation.z = dir * W * 0.6; hh.rotation.z = dir * W * 0.05; }
        anim.vane.rotation.y = 0.4 + Math.sin(t * 0.3) * 0.25 + Math.sin(t * 1.7) * 0.05;

        // windmills
        const gust = 0.8 + 0.25 * Math.sin(t * 0.21) + 0.1 * Math.sin(t * 0.77);
        for (let i = 0; i < mills.length; i++) { const m = mills[i]; m.sails.rotation.z = m.ph - t * m.speed * gust; m.fan.rotation.z = t * 2.0 + m.ph; }

        // observatory
        const ga = anim.gauge, nk = ss(0.3, 0.85, night);
        if (!ga.ready) {
          // where is Moonwell? islands sit on a ring of 210 and Moonwell is the next one round (+72 degrees)
          group.updateWorldMatrix(true, false); tmpV.setFromMatrixPosition(group.matrixWorld);
          const ang = Math.atan2(tmpV.z, tmpV.x) + TAU / 5, rr = Math.hypot(tmpV.x, tmpV.z) || 210;
          moonLocal.set(Math.cos(ang) * rr, 41, Math.sin(ang) * rr); group.worldToLocal(moonLocal);
          const dx = moonLocal.x - ga.gx, dz = moonLocal.z - ga.gz, dyy = moonLocal.y - (ga.gy + 26.1);
          ga.yawT = Math.atan2(dx, dz); ga.pitchT = Math.atan2(dyy, Math.hypot(dx, dz));
          const ox2 = moonLocal.x - OBS[0], oz2 = moonLocal.z - OBS[1], hd = Math.hypot(ox2, oz2) || 1;
          ga.domeT = Math.atan2(oz2 / hd, -ox2 / hd);
          ga.telT = Math.PI / 2 - Math.max(0.12, Math.atan2(moonLocal.y - PH - 18, hd));
          ga.ready = true;
        }
        let dsc = (t * 0.06) % TAU, dd = ga.domeT - dsc; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
        anim.dome.rotation.y = dsc + dd * nk;
        anim.tel.rotation.z = lerp(0.75 + 0.25 * Math.sin(t * 0.11), ga.telT, nk);
        // lift-gauge: moonwater rises up the tube and hangs from the top, then lets go
        {
          const cyc = (t % 30) / 30, L = cyc < 0.8 ? 0.6 + 18 * ss(0, 0.8, cyc) : 18.6 * (1 - ss(0.8, 1, cyc)) + 0.6;
          ga.column.scale.y = L; ga.column.position.y = 23.8 - L / 2;
          const bottom = 23.8 - L;
          for (let i = 0; i < ga.NDROP; i++) {
            const k = (t * (0.18 + ga.dropSeed[i * 2] * 0.12) + ga.dropSeed[i * 2 + 1]) % 1, y = 1.6 + k * (bottom - 1.6);
            const a = ga.dropSeed[i * 2] * TAU + t * 0.7, r = 0.45 * ga.dropSeed[i * 2 + 1];
            _p.set(Math.cos(a) * r, y, Math.sin(a) * r); const sc = 0.6 + 0.6 * Math.sin(k * Math.PI); _s.set(sc * 0.8, sc * 1.4, sc * 0.8);
            ga.drops.setMatrixAt(i, _m4.compose(_p, _q0, _s));
          }
          ga.drops.instanceMatrix.needsUpdate = true;
          ga.needle.rotation.z = 2.36 - (L / 18.6) * 4.71;
          ga.drum.rotation.y = -t * 0.21;
          ga.yaw.rotation.y = ga.yawT + Math.sin(t * 0.5) * 0.02 * (1 - nk) + (1 - nk) * Math.sin(t * 0.07) * 0.6;
          ga.pitch.rotation.x = -(ga.pitchT + (1 - nk) * 0.25);
          ga.sigMat.emissiveIntensity = (0.3 + night * 2.5) * (0.55 + 0.45 * Math.sin(t * 1.3));
        }
        anim.dish.pan.rotation.y = Math.sin(t * 0.09) * 1.6;
        anim.dish.tilt.rotation.x = -0.6 - 0.35 * Math.sin(t * 0.13);

        // train
        const tr = anim.train, a0 = t * TRAIN_SPD;
        for (let i = 0; i < tr.train.length; i++) {
          const [o, idx] = tr.train[i], a = a0 - idx * 0.38;
          o.position.set(tr.ox + Math.cos(a) * RAIL_R, tr.y, tr.oz + Math.sin(a) * RAIL_R);
          o.rotation.y = -a - Math.PI / 2;
        }

        {
          const sg = anim.signal; let da = (sg.sa - a0) % TAU; if (da < 0) da += TAU;
          sg.sarm.rotation.x = -0.7 * ss(2.2, 1.2, da) * ss(-0.1, 0.25, da);
        }
        // lighthouse
        anim.beam.rotation.y = t * 0.7;
        anim.beamMat.uniforms.opacity.value = 0.55 * night;

        // crane
        const c = anim.crane;
        c.slew.rotation.y = 2.35 + 0.85 * Math.sin(t * 0.12);
        c.trolley.position.x = 10.5 + 5 * Math.sin(t * 0.19 + 1);
        const drop = 10 + 5 * Math.sin(t * 0.16 + 2);
        c.cable.scale.y = drop; c.cable.position.y = -drop / 2;
        c.hook.position.y = -drop - 0.6;
        c.hook.rotation.z = Math.sin(t * 0.9) * 0.04; c.hook.rotation.y = Math.sin(t * 0.37) * 0.3;

        // rowing boat at the jetty
        {
          const ro = anim.row;
          if (ro.wx === null) { group.updateWorldMatrix(true, false); tmpV.set(ro.x, 0, ro.z).applyMatrix4(group.matrixWorld); ro.wx = tmpV.x; ro.wz = tmpV.z; }
          ro.rb.position.set(ro.x + Math.sin(t * 0.3) * 0.4, env.waveHeight(ro.wx, ro.wz, t) * 0.9 - 0.05, ro.z);
          ro.rb.rotation.set((env.waveHeight(ro.wx, ro.wz + 1.5, t) - env.waveHeight(ro.wx, ro.wz - 1.5, t)) * 0.12, Math.PI / 2 + Math.sin(t * 0.25) * 0.15, (env.waveHeight(ro.wx + 1, ro.wz, t) - env.waveHeight(ro.wx - 1, ro.wz, t)) * 0.15);
        }
        // tug bobbing on real waves
        const tg = anim.tug;
        if (tg.wx === null) { group.updateWorldMatrix(true, false); tmpV.set(tg.x, 0, tg.z).applyMatrix4(group.matrixWorld); tg.wx = tmpV.x; tg.wz = tmpV.z; }
        const wh = env.waveHeight(tg.wx, tg.wz, t);
        tg.tug.position.y = wh * 0.9 + 0.1;
        tg.tug.rotation.z = (env.waveHeight(tg.wx + 3, tg.wz, t) - env.waveHeight(tg.wx - 3, tg.wz, t)) * 0.08;
        tg.tug.rotation.x = (env.waveHeight(tg.wx, tg.wz + 2, t) - env.waveHeight(tg.wx, tg.wz - 2, t)) * 0.08;

        // rocket: idle, arm swings away, ignition, ascent, hover, powered landing, arm returns
        const R0 = anim.rocket, ct = (t + 20) % P;
        let lift = 0; fire = 0;
        const armOut = ss(30, 33, ct) * (1 - ss(58, 61, ct));
        R0.arm.rotation.y = -armOut * 1.5;
        if (ct > 33 && ct < 56) {
          fire = ss(33, 34, ct) * (1 - ss(54.5, 56, ct));
          if (ct > 35 && ct < 44) lift = 33 * ease((ct - 35) / 9);
          else if (ct >= 44 && ct < 46) lift = 33 + Math.sin((ct - 44) * Math.PI) * 0.4;
          else if (ct >= 46 && ct < 55) lift = 33 * (1 - ease((ct - 46) / 9));
          if (ct >= 46 && ct < 55) fire *= 0.75 + 0.25 * Math.sin(t * 9);
        }
        R0.rk.position.y = R0.base + lift;
        R0.rk.rotation.z = lift > 0 ? Math.sin(t * 1.3) * 0.015 : 0;
        R0.flame.visible = fire > 0.01;
        const fl = fire * (0.85 + 0.15 * Math.sin(t * 37) + 0.08 * Math.sin(t * 23));
        R0.flame.scale.set(0.7 + fl * 0.35, Math.max(0.01, fl * (lift > 0 && lift < 32 ? 1.25 : 0.9)), 0.7 + fl * 0.35);
        R0.flameMat.opacity = 0.9 * fire;
        if (fire > 0.01) padLight.position.set(R0.px, R0.base + lift - 3, R0.pz); else padLight.position.set(R0.px - 5, R0.py + 7, R0.pz - 6);
        padLight.intensity = fire * 3500 + night * 260 * (1 - fire);
        poolMat.opacity = night * 0.9;

        // particles
        let pi = 0;
        for (let k = 0; k < 2; k++) {
          const [cx, cy, cz] = chimneyTops[k];
          for (let i = 0; i < NCH; i++, pi++) {
            const age = (t * 0.14 + i / NCH + k * 0.37) % 1, sd = seeds[pi * 3];
            setPuff(pi, cx + age * 9 + Math.sin(age * 6 + sd * 6) * 0.6, cy + age * 11, cz - age * 3 + (seeds[pi * 3 + 1] - 0.5) * 2 * age, (0.5 + age * 2.2) * (1 - Math.pow(age, 5)) * (0.8 + sd * 0.4));
          }
        }
        for (let i = 0; i < NRK; i++, pi++) {
          const age = (t * 0.45 + i / NRK) % 1, a = seeds[pi * 3] * TAU, sp = 6 + seeds[pi * 3 + 1] * 7;
          const near = 1 - ss(3, 12, lift);
          const s = fire * lerp((0.5 + age * 1.8) * (1 - age), (1 + age * 2.8) * (1 - age * age), near);
          setPuff(pi, R0.px + Math.cos(a) * age * lerp(1.6, sp, near), Math.max(R0.py + 0.6, lerp(R0.base + lift - 3 - age * 14, R0.py + 0.6 + age * 3.5, near)), R0.pz + Math.sin(a) * age * lerp(1.6, sp, near) - age * 3 * near, Math.max(s, 0.0001));
        }
        {
          const tr0 = anim.train;
          for (let i = 0; i < NLO; i++, pi++) {
            const age = (t * 0.5 + i / NLO) % 1, ae = a0 - age * 2 * TRAIN_SPD + 0.12;
            const r = RAIL_R + 0.0;
            setPuff(pi, tr0.ox + Math.cos(ae) * r, tr0.y + 3.2 + age * 3.5, tr0.oz + Math.sin(ae) * r, (0.3 + age * 0.9) * (1 - age * age));
          }
        }
        const wsp = 0.5 + wheelSpeed;
        for (let i = 0; i < NSP; i++, pi++) {
          const age = (t * 0.9 * wsp + i / NSP) % 1, sx = (seeds[pi * 3] - 0.5) * 7;
          setPuff(pi, -38 + sx + age * 2.5, -0.5 + age * 2.5 - age * age * 3 + 0.5 * Math.sin(t * 0.7), -52.5 + (seeds[pi * 3 + 1] - 0.5) * 3 - age * 1.5, (0.4 + age * 0.6) * (1 - age));
        }
        puffs.instanceMatrix.needsUpdate = true;

        // gulls: flap = scale wings in y
        for (let i = 0; i < gullP.length; i++) {
          const [r, h, sp, ph, dir, fp] = gullP[i], a = ph + t * sp * dir;
          _p.set(LH[0] + 6 + Math.cos(a) * r, h + Math.sin(t * 0.4 + ph) * 2, LH[1] - 10 + Math.sin(a) * r);
          _e.set(0, -a * 1 + (dir > 0 ? Math.PI : 0), dir * 0.35); _q.setFromEuler(_e);
          const fl = Math.sin(t * 7 + fp); _gs.set(1, 0.2 + 1.2 * fl, 1);
          gulls.setMatrixAt(i, _m4.compose(_p, _q, _gs));
        }
        gulls.instanceMatrix.needsUpdate = true;
      },
    };
  },
};
