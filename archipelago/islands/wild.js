// Wild island: no people. A basalt plateau of temperate rainforest with a waterfall, sea stacks
// full of gannets, a hauled-out seal colony, a fringing reef, and a humpback that keeps surfacing.
// At night: fireflies in the forest, glowing reef, bioluminescent surf, and a glowing whale blow.
export default {
  name: 'Gannet Holm',
  author: 'naturalist',
  color: '#3f7f5a',
  blurb: 'An untouched basalt island: rainforest on the plateau, a waterfall into a fern gully, gannets wheeling over the sea stacks and a humpback that surfaces in the bay. Stay for dark: the surf turns blue and the forest fills with fireflies.',
  build({ THREE, rng, R, H }) {
    const group = new THREE.Group();
    const C = (h) => new THREE.Color(h);
    const tmpC = new THREE.Color();
    const seedI = Math.floor(rng() * 100000);

    // ---------- noise ----------
    function hash2(i, j) {
      let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seedI, 1442695041)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    }
    function vnoise(x, z) {
      const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
      const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
      const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    function fbm(x, z, o = 4) {
      let s = 0, a = 0.5, f = 1, n = 0;
      for (let k = 0; k < o; k++) { s += a * vnoise(x * f, z * f); n += a; a *= 0.5; f *= 2.03; }
      return s / n;
    }
    const angN = (th, k, off) => fbm(Math.cos(th) * k + off, Math.sin(th) * k + off, 3);
    const sstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
    const segDist = (px, pz, ax, az, bx, bz) => {
      const dx = bx - ax, dz = bz - az; let t = ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz);
      t = Math.min(Math.max(t, 0), 1); const ex = ax + dx * t - px, ez = az + dz * t - pz;
      return [Math.sqrt(ex * ex + ez * ez), t];
    };
    const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

    // ---------- landform ----------
    const PC = { x: 4, z: 9 };                      // plateau centre
    const BAY = Math.atan2(-1, -0.42);              // bay direction (front-left, faces the ring centre)
    const rbAt = (th) => 21 + 9 * (angN(th, 1.4, 11) - 0.5);
    const rcAt = (th) => {
      let r = 55 + 16 * (angN(th, 1.7, 37) - 0.5);
      r -= 17 * Math.exp(-Math.pow(angDiff(th, Math.PI / 2 + 0.25) / 0.7, 2));   // back: cliffs straight into the sea
      r -= 15 * Math.exp(-Math.pow(angDiff(th, BAY) / 0.28, 2));                 // the bay
      r += 6 * Math.exp(-Math.pow(angDiff(th, BAY + 0.62) / 0.22, 2));           // headland closing the bay
      r += 12 * Math.exp(-Math.pow(angDiff(th, -Math.PI / 2) / 0.12, 2));        // shingle spit: the landing, facing the ring centre
      return Math.min(r, 63);
    };
    // waterfall geometry: river on the plateau -> lip -> pool -> stream -> bay
    const WD = Math.atan2(-1, -0.55);                   // plateau direction of the falls
    const rbL = rbAt(WD);
    const dirX = Math.cos(WD), dirZ = Math.sin(WD);
    const SPR = { x: PC.x + dirX * 3, z: PC.z + dirZ * 3 };
    const LIP = { x: PC.x + dirX * (rbL - 1.9), z: PC.z + dirZ * (rbL - 1.9) };
    const POOL = { x: PC.x + dirX * (rbL + 5.5), z: PC.z + dirZ * (rbL + 5.5) };
    const rcB = rcAt(BAY);
    const MOUTH = { x: Math.cos(BAY) * (rcB + 2), z: Math.sin(BAY) * (rcB + 2) };
    const PEAK = { x: 13, z: 19 };

    function heightRaw(x, z) {
      const r = Math.sqrt(x * x + z * z), th = Math.atan2(z, x);
      const rc = rcAt(th), s = r / rc;
      let h;
      if (s < 1.02) h = -1.2 + 3.8 * sstep(1.02, 0.9, s) + 8.5 * sstep(0.88, 0.25, s);
      else h = -1.2 - (s - 1.02) * rc * 0.75;
      h += (fbm(x * 0.07, z * 0.07) - 0.5) * 7 * sstep(0.95, 0.6, s);
      // plateau
      const px = x - PC.x, pz = z - PC.z, pd = Math.sqrt(px * px + pz * pz), pth = Math.atan2(pz, px);
      const rb = rbAt(pth);
      const m = sstep(rb + 1.4, rb - 1.4, pd);
      const ledge = sstep(rb + 4.2, rb + 2.6, pd) * (1 - m) * 3.2 * (0.6 + 0.8 * vnoise(pth * 4, 3.3));
      let top = 18 + 6 * sstep(-10, 20, pz) + (fbm(x * 0.11 + 5, z * 0.11) - 0.5) * 5;
      h += m * top + ledge;
      // crag & ridge
      const dk = (x - PEAK.x) ** 2 + (z - PEAK.z) ** 2;
      let crag = 25 * Math.exp(-dk / (2 * 6.5 * 6.5));
      crag += 9 * Math.exp(-(segDist(x, z, PEAK.x, PEAK.z, -12, 18)[0] ** 2) / (2 * 4 * 4));
      crag += 7 * Math.exp(-(segDist(x, z, PEAK.x, PEAK.z, 24, 4)[0] ** 2) / (2 * 3.5 * 3.5));
      crag *= 0.75 + 0.5 * fbm(x * 0.2, z * 0.2);
      h += crag * m;
      // stream channels
      const [dr] = segDist(x, z, SPR.x, SPR.z, LIP.x + dirX * 3, LIP.z + dirZ * 3);
      h -= 2.0 * sstep(2.6, 0.6, dr) * m;
      const [ds, ts] = segDist(x, z, POOL.x, POOL.z, MOUTH.x, MOUTH.z);
      h -= 1.6 * sstep(3.0, 0.8, ds) * (1 - m) * (1 - ts * 0.3);
      const dp = Math.sqrt((x - POOL.x) ** 2 + (z - POOL.z) ** 2);
      h -= 2.6 * sstep(5.5, 2.5, dp) * (1 - m);
      return Math.min(h, 56);
    }
    const height = heightRaw;
    const slopeAt = (x, z) => {
      const e = 0.6; const hx = height(x + e, z) - height(x - e, z), hz = height(x, z + e) - height(x, z - e);
      return Math.sqrt(hx * hx + hz * hz) / (2 * e);
    };

    // ---------- shared materials ----------
    const matFlat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0 });
    const swayU = { uTime: { value: 0 } };
    function swayMat(opts, amp) {
      const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, flatShading: true, roughness: 0.85 }, opts));
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = swayU.uTime;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float swh = max(position.y - 1.0, 0.0);
            float swp = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
            transformed.x += sin(uTime * 1.3 + swp) * ${amp.toFixed(3)} * swh;
            transformed.z += cos(uTime * 1.05 + swp * 1.3) * ${(amp * 0.7).toFixed(3)} * swh;
          #endif`);
      };
      return m;
    }

    // ---------- geometry helpers ----------
    // merge parts [{ g, m (Matrix4), c (hex | fn(x,y,z)->Color), jit }] into one non-indexed geometry with vertex colors
    function merge(parts) {
      const P = [], Cc = [];
      const v = new THREE.Vector3();
      for (const p of parts) {
        let g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
        if (p.m) g.applyMatrix4(p.m);
        const a = g.attributes.position.array;
        const ca = p.c === undefined ? g.attributes.color.array : null;
        const fc = ca || typeof p.c === 'function' ? null : C(p.c);
        for (let i = 0; i < a.length; i += 3) {
          v.set(a[i], a[i + 1], a[i + 2]);
          P.push(v.x, v.y, v.z);
          if (ca) { Cc.push(ca[i], ca[i + 1], ca[i + 2]); continue; }
          const col = fc ? fc : p.c(v.x, v.y, v.z);
          Cc.push(col.r, col.g, col.b);
        }
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      out.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
      out.computeVertexNormals();
      return out;
    }
    // per-face colouring (flat) by a function of the face centroid
    function faceColor(geo, fn) {
      const a = geo.attributes.position.array, col = new Float32Array(a.length);
      for (let i = 0; i < a.length; i += 9) {
        const c = fn((a[i] + a[i + 3] + a[i + 6]) / 3, (a[i + 1] + a[i + 4] + a[i + 7]) / 3, (a[i + 2] + a[i + 5] + a[i + 8]) / 3);
        for (let k = 0; k < 9; k += 3) { col[i + k] = c.r; col[i + k + 1] = c.g; col[i + k + 2] = c.b; }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return geo;
    }
    function jitter(g, amt) {
      const a = g.attributes.position.array; const map = new Map();
      for (let i = 0; i < a.length; i += 3) {
        const k = a[i].toFixed(3) + ',' + a[i + 1].toFixed(3) + ',' + a[i + 2].toFixed(3);
        let d = map.get(k); if (!d) { d = [(rng() - 0.5) * amt, (rng() - 0.5) * amt, (rng() - 0.5) * amt]; map.set(k, d); }
        a[i] += d[0]; a[i + 1] += d[1]; a[i + 2] += d[2];
      }
      g.attributes.position.needsUpdate = true; return g;
    }
    const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    const lerpCol = (a, b, k) => C(a).lerp(C(b), Math.min(Math.max(k, 0), 1));
    const vary = (c, amt) => { const k = 1 + (rng() - 0.5) * amt; return c.clone().multiplyScalar(k); };

    // =====================================================================================
    // TERRAIN
    // =====================================================================================
    {
      const N = 128, S = 140, st = S / N;
      const hs = new Float32Array((N + 1) * (N + 1));
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) hs[j * (N + 1) + i] = height(-S / 2 + i * st, -S / 2 + j * st);
      const pos = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x0 = -S / 2 + i * st, z0 = -S / 2 + j * st, x1 = x0 + st, z1 = z0 + st;
        const cx = x0 + st / 2, cz = z0 + st / 2;
        if (cx * cx + cz * cz > 68.5 * 68.5) continue;
        const a = hs[j * (N + 1) + i], b = hs[j * (N + 1) + i + 1], c = hs[(j + 1) * (N + 1) + i], d = hs[(j + 1) * (N + 1) + i + 1];
        if (Math.max(a, b, c, d) < -11) continue;
        // split each quad along its flatter diagonal
        if (Math.abs(a - d) > Math.abs(b - c)) pos.push(x0, a, z0, x0, c, z1, x1, b, z0, x1, b, z0, x0, c, z1, x1, d, z1);
        else pos.push(x0, a, z0, x0, c, z1, x1, d, z1, x0, a, z0, x1, d, z1, x1, b, z0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      const strata = [C(0x4b4746), C(0x6b6159), C(0x56504d), C(0x7d7062), C(0x3f3d42), C(0x8a7a66)];
      const sandC = C(0xe6d3a1), wetC = C(0xb8a477), floorC = C(0x4f8c86), grassA = C(0x4a7f35), grassB = C(0x6e9c3f),
        meadow = C(0x86a64c), heath = C(0x7b6a74), moss = C(0x5d7a3a), lichen = C(0x9b9a86);
      const nrm = g.attributes.normal.array;
      let fi = 0;
      faceColor(g, (x, y, z) => {
        const ny = nrm[fi * 9 + 1]; fi++;
        const n = fbm(x * 0.15, z * 0.15, 2), j = 0.92 + rng() * 0.16;
        let c;
        if (y < -1.5) c = tmpC.copy(wetC).lerp(floorC, sstep(-1.5, -8, y));
        else if (ny < 0.62) {
          const band = strata[Math.abs(Math.floor(y / 1.7 + n * 1.5)) % strata.length];
          c = tmpC.copy(band);
          if (y < 3.2) c.copy(wetC).lerp(C(0x6b6455), 0.4);                  // tide-darkened base
          if (ny > 0.42 && y > 3) c.lerp(moss, 0.35);
          if (y > 20 && ny < 0.3 && n > 0.55) c.lerp(C(0xe8e6dc), 0.45);   // guano streaks below nests
        } else if (y < 2.6) c = tmpC.copy(sandC).lerp(wetC, sstep(1.8, 0.2, y));
        else if (y > 44) c = tmpC.copy(lichen).lerp(C(0x6b6a60), n);
        else if (y > 19) c = tmpC.copy(meadow).lerp(heath, sstep(0.45, 0.75, n)).lerp(grassA, sstep(0.75, 0.95, ny) * 0.3);
        else c = tmpC.copy(grassA).lerp(grassB, n).lerp(C(0x3b6b2e), sstep(0.9, 1.0, ny) * 0.3);
        if (y >= 2.6 && y < 4 && ny >= 0.62) c.lerp(C(0xb9b07a), 0.5);      // dune grass edge
        return c.multiplyScalar(j);
      });
      const terrain = new THREE.Mesh(g, matFlat);
      group.add(terrain);
    }

    // =====================================================================================
    // SEA STACKS (layered basalt columns)
    // =====================================================================================
    const stacks = [
      { x: 44, z: 40, h: 34, r: 6.5 },
      { x: 57, z: 17, h: 22, r: 4.8 },
      { x: 33, z: 55, h: 15, r: 4.0 },
      { x: -55, z: 27, h: 19, r: 4.5 },
      { x: 50, z: -33, h: 13, r: 3.6, bunting: true },   // faces Lanternhaven: its gannets line their nests with stolen bunting
    ];
    const nestSpots = [];
    {
      const parts = [];
      const stackCols = [C(0x6f6459), C(0x8c7d6a), C(0x5a524e), C(0x9c8b74), C(0x74695f)];
      for (const s of stacks) {
        const hs = Math.ceil((s.h + 12) / 1.4), rs = 10;
        const g = new THREE.CylinderGeometry(1, 1, s.h + 12, rs, hs, true);
        const a = g.attributes.position.array, off = rng() * 10;
        for (let i = 0; i < a.length; i += 3) {
          const yy = a[i + 1] + (s.h - 12) / 2, th = Math.atan2(a[i + 2], a[i]);
          const k = Math.max(yy, 0) / s.h;
          let r = s.r * (1.35 - 0.5 * k) * (1 + 0.5 * sstep(2, -6, yy));
          r *= 0.82 + 0.36 * fbm(Math.cos(th) * 1.5 + off, Math.sin(th) * 1.5 + yy * 0.12, 3);
          if (((yy + off) / 3.3) % 1 < 0.22) r *= 0.9;          // weathered ledges between strata
          a[i] = Math.cos(th) * r; a[i + 2] = Math.sin(th) * r;
        }
        const g2 = g.toNonIndexed(); g2.translate(s.x, (s.h - 12) / 2, s.z); g2.computeVertexNormals();
        faceColor(g2, (x, y, z) => {
          const c = tmpC.copy(stackCols[Math.abs(Math.floor((y + off) / 3.3)) % stackCols.length]);
          if (y < 2.5) c.lerp(C(0x2e3a33), 0.5);
          else if (y > s.h - 5 && fbm(x * 0.8, z * 0.8 + y * 0.3, 2) > 0.5) c.lerp(C(0xeeeadc), 0.6);   // guano
          return c.multiplyScalar(0.9 + rng() * 0.18);
        });
        parts.push({ g: g2 });
        const r = s.r * 0.85;
        // grassy, guano-white cap
        const cap = new THREE.CylinderGeometry(r * 0.95, r * 1.05, 1.0, 7);
        jitter(cap, 0.35);
        parts.push({ g: cap, m: M(s.x, s.h + 0.3, s.z), c: (px, py) => py > s.h + 0.5 ? C(rng() < 0.4 ? 0xe9e6d8 : 0x7e9c47) : C(0x8f8a7a) });
        if (s.bunting) s.n0 = nestSpots.length;
        for (let i = 0; i < Math.round(s.r * 3.4); i++) {
          const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * r * 0.8;
          nestSpots.push([s.x + Math.cos(a) * rr, s.h + 0.85, s.z + Math.sin(a) * rr]);
        }
      }
      group.add(new THREE.Mesh(merge(parts), matFlat));
    }
    // ---------- the stack facing Lanternhaven: gannets have woven its bunting into their nests
    const BS = stacks.find((q) => q.bunting);
    const FLAGCOL = [0xe04a3a, 0xf2c14e, 0x3a7fc2, 0xf4f1ea, 0x4aa36a];   // Lanternhaven's bunting colours
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.4, 0, 0, 0.4, 0, 0, 0, -0.8, 0], 3)); flagGeo.computeVertexNormals();
    const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, flatShading: true });
    const flagList = [];
    {
      const nn = Math.round(BS.r * 3.4);
      for (let i = BS.n0; i < BS.n0 + nn; i++) {
        const p = nestSpots[i];
        for (let k = 0; k < 3; k++) { const a = rng() * 6.28; flagList.push({ x: p[0] + Math.cos(a) * 0.55, y: p[1] - 0.25, z: p[2] + Math.sin(a) * 0.55, ry: a + Math.PI / 2, rx: -1.1 - rng() * 0.4, amp: 0.12, ph: rng() * 6.28, s: 0.9 }); }
      }
      // a torn length snagged on the summit, draped down the face toward Lanternhaven
      const dL = Math.atan2(-0.59, 0.81), pts = [];
      for (let k = 0; k <= 14; k++) {
        const t = k / 14, a = dL - 0.8 + t * 1.5, y = BS.h + 0.9 - t * 6.5 - Math.sin(Math.PI * t) * 1.6;
        const rr = BS.r * (0.95 + t * 0.35) + 0.35;
        pts.push(new THREE.Vector3(BS.x + Math.cos(a) * rr, y, BS.z + Math.sin(a) * rr));
        if (k > 0 && k < 14) flagList.push({ x: pts[k].x, y: pts[k].y, z: pts[k].z, ry: -a + Math.PI / 2, rx: 0, amp: 0.45, ph: k * 0.7, s: 1.5 });
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3a332c }));
      group.add(line);
    }
    const flags = new THREE.InstancedMesh(flagGeo, flagMat, flagList.length);
    flagList.forEach((f, i) => flags.setColorAt(i, tmpC.setHex(FLAGCOL[i % FLAGCOL.length])));
    flags.castShadow = false; group.add(flags);

    // ---------- the landing: a shingle spit ending in flat, wave-washed basalt shelves (facing the ring centre)
    const LAND = { x: 0, z: -63 }, tidePools = [];
    {
      const parts = [];
      const slabs = [[0, -63.6, 3.3, 1.35], [-3.4, -61.0, 2.5, 1.0], [3.3, -60.6, 2.3, 1.6], [1.4, -66.6, 1.9, 0.55], [-2.2, -65.8, 1.5, 0.3]];
      for (const [x, z, r, top] of slabs) {
        const g = new THREE.CylinderGeometry(r, r * 1.2, top + 5, 8, 2); jitter(g, 0.35);
        const a = g.attributes.position.array;
        for (let i = 0; i < a.length; i += 3) if (a[i + 1] > (top + 5) / 2 - 0.01) a[i + 1] = (top + 5) / 2 + (rng() - 0.5) * 0.12;   // flat, walkable tops
        parts.push({ g, m: M(x, top - (top + 5) / 2, z, 0, rng() * 6, 0), c: (px, py, pz) => {
          if (py > top - 0.15) return vary(C(rng() < 0.2 ? 0x8a9460 : 0x9a928a), 0.12);
          if (py < 0.6) return vary(C(rng() < 0.25 ? 0xd8d4c8 : 0x4f5e3f), 0.15);   // algae and barnacles at the tide line
          return vary(C(0x6e6760), 0.12);
        } });
      }
      // driftwood log washed up on the spit
      const lx = -4.5, lz = -57.5, ly = height(lx, lz);
      parts.push({ g: new THREE.CylinderGeometry(0.32, 0.42, 6.5, 6), m: M(lx, ly + 0.25, lz, 0, 0.5, Math.PI / 2 - 0.05), c: (px, py) => vary(C(0xcdc2b0), 0.1) });
      parts.push({ g: new THREE.CylinderGeometry(0.08, 0.2, 1.8, 4), m: M(lx + 1.6, ly + 0.9, lz - 0.6, 0.3, 0, -0.6), c: 0xbdb2a0 });
      parts.push({ g: new THREE.CylinderGeometry(0.42, 0.42, 0.06, 6), m: M(lx - 2.75, ly + 0.43, lz + 1.58, 0, 0.5, Math.PI / 2 - 0.05), c: 0x9a8a70 });
      // starfish and urchins in the tide pools
      const star = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, rr = i % 2 ? 0.14 : 0.42; i ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(rr, 0); }
      const starG = new THREE.ExtrudeGeometry(star, { depth: 0.08, bevelEnabled: false }); starG.rotateX(-Math.PI / 2);
      const pools = [[0.6, -63.2, 1.35, 1.1], [-3.1, -61.2, 1.0, 0.8], [3.0, -60.9, 1.6, 0.7]];
      for (const [x, z, y, r] of pools) {
        tidePools.push([x, y, z, r]);
        for (let k = 0; k < 2; k++) parts.push({ g: starG, m: M(x + (rng() - 0.5) * r, y + 0.07, z + (rng() - 0.5) * r, 0, rng() * 6, 0), c: [0xe8742c, 0x9a3fa8, 0xd8b04a][Math.floor(rng() * 3)] });
        const u = new THREE.IcosahedronGeometry(0.2, 0); jitter(u, 0.12);
        parts.push({ g: u, m: M(x + (rng() - 0.5) * r, y + 0.1, z + (rng() - 0.5) * r), c: 0x3a1f4a });
      }
      group.add(new THREE.Mesh(merge(parts), matFlat));
    }

    // ledge nests on the plateau rim
    for (let i = 0; i < 900 && nestSpots.length < 170; i++) {
      const th = rng() * Math.PI * 2, rb = rbAt(th);
      const d = rb - 0.9 - rng() * 1.2;
      const x = PC.x + Math.cos(th) * d, z = PC.z + Math.sin(th) * d;
      if (Math.cos(th - WD) > 0.95) continue;
      const h = height(x, z);
      if (h > 15 && slopeAt(x, z) < 1.2) nestSpots.push([x, h + 0.25, z]);
    }

    // =====================================================================================
    // VEGETATION
    // =====================================================================================
    const avoid = (x, z) => {
      if (segDist(x, z, POOL.x, POOL.z, MOUTH.x, MOUTH.z)[0] < 3.2) return true;
      if (segDist(x, z, SPR.x, SPR.z, LIP.x, LIP.z)[0] < 2.8) return true;
      if ((x - POOL.x) ** 2 + (z - POOL.z) ** 2 < 36) return true;
      return false;
    };
    const spots = { spruce: [], broad: [], fern: [], shrub: [], tuft: [], snag: [], rock: [] };
    for (let i = 0; i < 9000; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 64;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const h = height(x, z); if (h < 2.0) continue;
      const sl = slopeAt(x, z);
      const nearPool = Math.sqrt((x - POOL.x) ** 2 + (z - POOL.z) ** 2);
      const forest = fbm(x * 0.05 + 9, z * 0.05);
      if (sl > 1.1) { if (rng() < 0.04 && h > 4 && h < 30) spots.rock.push([x, h, z, sl]); continue; }
      if (avoid(x, z)) { if (rng() < 0.3 && h > 2.4) spots.tuft.push([x, h, z]); continue; }
      if (h < 3.3) { if (rng() < 0.25) spots.tuft.push([x, h, z]); else if (rng() < 0.04) spots.rock.push([x, h, z, sl]); continue; }
      if (nearPool < 15 && h < 16 && rng() < 0.5) { spots.fern.push([x, h, z]); continue; }
      if (h > 46) { if (rng() < 0.2) spots.tuft.push([x, h, z]); continue; }
      if (h > 17) {
        if (forest > 0.5 && rng() < 0.55) spots.spruce.push([x, h, z]);
        else if (rng() < 0.35) spots.shrub.push([x, h, z, 1]);
        else if (rng() < 0.3) spots.tuft.push([x, h, z]);
        else if (rng() < 0.012) spots.snag.push([x, h, z]);
      } else {
        if (h < 5.5) { if (rng() < 0.5) spots.shrub.push([x, h, z, 0]); else spots.tuft.push([x, h, z]); continue; }
        if (forest > 0.38 && rng() < 0.6) (rng() < 0.55 ? spots.broad : spots.spruce).push([x, h, z]);
        else if (rng() < 0.45) spots.shrub.push([x, h, z, 0]);
        else spots.tuft.push([x, h, z]);
      }
    }
    const cap = (arr, n) => { if (arr.length > n) arr.length = n; return arr; };
    // keep spacing for big trees
    const thin = (arr, d) => { const out = []; for (const p of arr) { if (out.every(q => (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2 > d * d)) out.push(p); } return out; };
    spots.spruce = thin(spots.spruce, 2.1); spots.broad = thin(spots.broad, 3.2);
    cap(spots.spruce, 240); cap(spots.broad, 110); cap(spots.fern, 60); cap(spots.shrub, 330); cap(spots.tuft, 650); cap(spots.snag, 10); cap(spots.rock, 70);

    const dummy = new THREE.Object3D();
    function instance(geo, mat, list, place, castShadow = true) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((p, i) => {
        const col = place(dummy, p, i);
        dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
        if (col) im.setColorAt(i, col);
      });
      im.castShadow = castShadow;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      group.add(im); return im;
    }

    // --- Sitka spruce: trunk + 5 drooping jittered tiers
    const spruceGeo = (() => {
      const parts = [{ g: new THREE.CylinderGeometry(0.22, 0.42, 3.2, 5, 1, true), m: M(0, 1.4, 0), c: 0x5a3f2b }];
      const tiers = [[1.9, 2.9, 2.4], [3.3, 2.45, 2.3], [4.6, 2.0, 2.2], [5.8, 1.5, 2.0], [6.9, 0.95, 1.8], [7.8, 0.5, 1.4]];
      tiers.forEach(([y, r, h], k) => {
        const g = new THREE.ConeGeometry(r, h, k < 4 ? 8 : 6, 1, true); jitter(g, 0.28);
        parts.push({ g, m: M(0, y + h / 2, 0, 0, k * 0.7, 0), c: (x, yy, z) => lerpCol(0x1f4a35, 0x3f7a4a, (yy - y) / h * 0.9 + k * 0.05) });
      });
      return merge(parts);
    })();
    instance(spruceGeo, swayMat({}, 0.018), spots.spruce, (d, p) => {
      const s = 0.8 + rng() * 0.75 * (p[1] > 17 ? 0.8 : 1);
      d.position.set(p[0], p[1] - 0.3, p[2]); d.rotation.set((rng() - 0.5) * 0.08, rng() * 6.28, (rng() - 0.5) * 0.08); d.scale.set(s, s * (0.9 + rng() * 0.3), s);
      return tmpC.setHSL(0.36 + (rng() - 0.5) * 0.05, 0.25 + rng() * 0.2, 0.42 + rng() * 0.16).multiplyScalar(2.1);
    });

    // --- broadleaf (alder/maple): leaning trunk, two limbs, five canopy lobes
    const broadGeo = (() => {
      const bark = 0x6b5a48;
      const parts = [
        { g: new THREE.CylinderGeometry(0.28, 0.5, 4.2, 6, 1, true), m: M(0, 2.0, 0, 0, 0, 0.08), c: bark },
        { g: new THREE.CylinderGeometry(0.12, 0.22, 2.6, 4, 1, true), m: M(0.7, 4.3, 0.2, 0.2, 0, -0.75), c: bark },
        { g: new THREE.CylinderGeometry(0.12, 0.22, 2.4, 4, 1, true), m: M(-0.6, 4.4, -0.3, -0.3, 0, 0.7), c: bark },
      ];
      const lobes = [[0, 6.6, 0, 2.5], [1.7, 5.6, 0.6, 1.9], [-1.6, 5.8, -0.7, 2.0], [0.4, 5.3, -1.6, 1.7], [-0.5, 5.4, 1.6, 1.8], [0.6, 7.6, 0.3, 1.5]];
      for (const [x, y, z, r] of lobes) {
        const g = new THREE.IcosahedronGeometry(r, 0); jitter(g, 0.35);
        parts.push({ g, m: M(x, y, z, rng(), rng(), rng(), 1, 0.82, 1), c: (vx, vy) => lerpCol(0x3a6e2c, 0x8fb850, (vy - 4.6) / 4.2) });
      }
      return merge(parts);
    })();
    const broadTints = [0xffffff, 0xf2ffe0, 0xdff0c8, 0xfff2c8, 0xe8f8e8];
    instance(broadGeo, swayMat({}, 0.03), spots.broad, (d, p) => {
      const s = 0.8 + rng() * 0.6;
      d.position.set(p[0], p[1] - 0.3, p[2]); d.rotation.set(0, rng() * 6.28, 0); d.scale.set(s, s * (0.85 + rng() * 0.3), s);
      return vary(C(broadTints[Math.floor(rng() * broadTints.length)]), 0.18);
    });

    // --- tree ferns around the plunge pool: curved trunk + 10 arching fronds
    const fernGeo = (() => {
      const parts = [
        { g: new THREE.CylinderGeometry(0.22, 0.3, 2.0, 6), m: M(0, 1.0, 0, 0.05, 0, 0), c: 0x4a3626 },
        { g: new THREE.CylinderGeometry(0.2, 0.22, 1.8, 6), m: M(0.05, 2.8, 0.1, 0.12, 0, 0), c: 0x3f2e22 },
      ];
      // frond: strip of 4 segments arching out & down, with leaflet notches
      const fp = [];
      const segs = 4;
      for (let k = 0; k < segs; k++) {
        const t0 = k / segs, t1 = (k + 1) / segs;
        const pt = (t) => [t * 3.4, 3.7 + Math.sin(t * 2.6) * 1.1 - t * t * 1.6];
        const w = (t) => 0.55 * Math.sin(Math.PI * Math.min(t * 1.15 + 0.08, 1));
        const [x0, y0] = pt(t0), [x1, y1] = pt(t1);
        const w0 = w(t0), w1 = w(t1);
        fp.push(x0, y0, -w0, x1, y1, -w1, x0, y0, 0, x0, y0, 0, x1, y1, -w1, x1, y1, 0);
        fp.push(x0, y0, 0, x1, y1, 0, x0, y0, w0, x0, y0, w0, x1, y1, 0, x1, y1, w1);
      }
      const frond = new THREE.BufferGeometry(); frond.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
      for (let i = 0; i < 10; i++) parts.push({ g: frond, m: M(0, 0, 0, 0, (i / 10) * Math.PI * 2 + rng() * 0.3, 0, 0.85 + rng() * 0.3), c: (x, y) => lerpCol(0x3d7a2a, 0x9ccf55, x / 3.4) });
      return merge(parts);
    })();
    instance(fernGeo, swayMat({ side: THREE.DoubleSide }, 0.03), spots.fern, (d, p) => {
      const s = 0.8 + rng() * 0.5; d.position.set(p[0], p[1] - 0.2, p[2]); d.rotation.set((rng() - 0.5) * 0.25, rng() * 6.28, (rng() - 0.5) * 0.25); d.scale.setScalar(s);
      return vary(C(0xffffff), 0.2);
    });

    // --- dead snags (perches) on the plateau
    const snagGeo = merge([
      { g: new THREE.CylinderGeometry(0.15, 0.4, 6, 5), m: M(0, 3, 0, 0, 0, 0.05), c: 0xb8ad9c },
      { g: new THREE.CylinderGeometry(0.06, 0.14, 2.4, 4), m: M(0.7, 4.2, 0, 0, 0, -0.9), c: 0xa89e8e },
      { g: new THREE.CylinderGeometry(0.05, 0.12, 1.8, 4), m: M(-0.5, 5.0, 0.2, 0.3, 0, 0.8), c: 0xa89e8e },
    ]);
    instance(snagGeo, matFlat, spots.snag, (d, p) => { d.position.set(p[0], p[1] - 0.2, p[2]); d.rotation.set(0, rng() * 6, 0); d.scale.setScalar(0.9 + rng() * 0.5); });

    // --- shrubs (salal lowland / flowering heather on the plateau)
    const shrubGeo = (() => {
      const parts = [];
      for (let i = 0; i < 2; i++) {
        const g = new THREE.IcosahedronGeometry(0.85 + rng() * 0.4, 0); jitter(g, 0.25);
        parts.push({ g, m: M((rng() - 0.5) * 1.3, 0.55 + rng() * 0.3, (rng() - 0.5) * 1.3, rng(), rng(), 0, 1, 0.7, 1), c: (x, y) => lerpCol(0x3e6b2c, 0x7aa644, y / 1.4) });
      }
      return merge(parts);
    })();
    instance(shrubGeo, swayMat({}, 0.05), spots.shrub, (d, p) => {
      const s = 0.7 + rng() * 0.8; d.position.set(p[0], p[1] - 0.25, p[2]); d.rotation.set(0, rng() * 6.28, 0); d.scale.set(s, s * (0.7 + rng() * 0.5), s);
      if (p[3] && rng() < 0.6) return tmpC.setHex(rng() < 0.5 ? 0xd8a0d8 : 0xc58ab8).multiplyScalar(1.2);
      return vary(C(rng() < 0.15 ? 0xe8e0a0 : 0xffffff), 0.25);
    });

    // --- grass / fern tufts
    const tuftGeo = (() => {
      const P = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rng() * 0.4, l = 0.9 + rng() * 0.6, ox = Math.cos(a), oz = Math.sin(a);
        P.push(-oz * 0.12, 0, ox * 0.12, oz * 0.12, 0, -ox * 0.12, ox * l * 0.6, l, oz * l * 0.6);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      return merge([{ g, c: (x, y) => lerpCol(0x4f7a2e, 0xc6c873, y) }]);
    })();
    instance(tuftGeo, swayMat({ side: THREE.DoubleSide }, 0.12), spots.tuft, (d, p) => {
      const s = 0.7 + rng() * 0.9; d.position.set(p[0], p[1] - 0.1, p[2]); d.rotation.set(0, rng() * 6.28, 0); d.scale.set(s, s * (0.7 + rng() * 0.6), s);
      return p[1] < 4 ? tmpC.setHex(0xe8dca0) : vary(C(0xffffff), 0.3);
    }, false);

    // --- boulders (noise-displaced)
    const rockGeo = (() => {
      const g = new THREE.IcosahedronGeometry(1, 1);
      const a = g.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) {
        const k = 1 + (vnoise(a[i] * 2 + 7, a[i + 2] * 2 + a[i + 1] * 1.7) - 0.5) * 0.55;
        a[i] *= k; a[i + 1] *= k * 0.75; a[i + 2] *= k;
      }
      const g2 = g.index ? g.toNonIndexed() : g; g2.computeVertexNormals();
      return faceColor(g2, (x, y) => tmpC.setHex(y > 0.45 ? 0x7d8466 : 0x6a6460).multiplyScalar(0.85 + rng() * 0.3));
    })();
    // extra boulders on the shore & in the shallows
    for (let i = 0; i < 55; i++) {
      const th = rng() * Math.PI * 2, rr = rcAt(th) + (rng() - 0.6) * 7;
      const x = Math.cos(th) * rr, z = Math.sin(th) * rr; spots.rock.push([x, height(x, z), z, 0]);
    }
    // seal haul-out rocks on the headland side of the bay
    spots.rock = spots.rock.filter((p) => (p[0] - LAND.x) ** 2 + (p[2] - LAND.z) ** 2 > 64);
    const SEAL_ROCK = { x: Math.cos(BAY - 0.55) * (rcAt(BAY - 0.55) + 6), z: Math.sin(BAY - 0.55) * (rcAt(BAY - 0.55) + 6) };
    instance(rockGeo, matFlat, spots.rock.concat([[SEAL_ROCK.x, -1.5, SEAL_ROCK.z, -1], [SEAL_ROCK.x + 3.5, -1.8, SEAL_ROCK.z + 2, -2]]), (d, p) => {
      let s = 0.6 + rng() * 1.6;
      if (p[3] === -1) s = 5.2; if (p[3] === -2) s = 3.6;
      d.position.set(p[0], p[1] - s * 0.15, p[2]); d.rotation.set(rng(), rng() * 6, rng() * 0.3); d.scale.set(s * (1 + rng() * 0.3), s * (p[3] < 0 ? 0.75 : 1), s);
    });

    // =====================================================================================
    // WATER: waterfall, plunge pool, stream
    // =====================================================================================
    const waterTex = (() => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
      const x = cv.getContext('2d');
      x.fillStyle = '#7fc6d8'; x.fillRect(0, 0, 64, 256);
      for (let i = 0; i < 140; i++) {
        const px = rng() * 64, py = rng() * 256, l = 20 + rng() * 70;
        x.fillStyle = `rgba(255,255,255,${0.25 + rng() * 0.6})`; x.fillRect(px, py, 1 + rng() * 3, l);
        if (py + l > 256) x.fillRect(px, py - 256, 3, l);
      }
      const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const fallMat = new THREE.MeshStandardMaterial({ map: waterTex, transparent: true, opacity: 0.9, roughness: 0.3, emissive: 0x2a6070, emissiveIntensity: 0.0, side: THREE.DoubleSide });
    const lipH = height(LIP.x, LIP.z) + 0.6;
    const poolH = height(POOL.x, POOL.z) + 1.9;
    {
      // falls ribbon: arcs out from the lip and drops to the pool
      const W = 3.2, segV = 14, P = [], UV = [];
      const px = -dirZ, pz = dirX;
      const at = (v) => {
        const out = 1.2 + 4.6 * Math.sqrt(v) + 0.5 * v;
        return [LIP.x + dirX * out, lipH - (lipH - poolH) * Math.pow(v, 1.15), LIP.z + dirZ * out];
      };
      for (let k = 0; k < segV; k++) {
        const a = at(k / segV), b = at((k + 1) / segV), w0 = W * (1 + 0.25 * k / segV), w1 = W * (1 + 0.25 * (k + 1) / segV);
        const q = [[a[0] - px * w0 / 2, a[1], a[2] - pz * w0 / 2], [a[0] + px * w0 / 2, a[1], a[2] + pz * w0 / 2], [b[0] - px * w1 / 2, b[1], b[2] - pz * w1 / 2], [b[0] + px * w1 / 2, b[1], b[2] + pz * w1 / 2]];
        P.push(...q[0], ...q[2], ...q[1], ...q[1], ...q[2], ...q[3]);
        const v0 = k / segV * 2, v1 = (k + 1) / segV * 2;
        UV.push(0, v0, 0, v1, 1, v0, 1, v0, 0, v1, 1, v1);
      }
      // upper river (on the plateau) feeding the lip
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.computeVertexNormals();
      const fall = new THREE.Mesh(g, fallMat); fall.castShadow = false; group.add(fall);
    }
    // ribbons for river on plateau and stream to the bay (sampled along their beds)
    const streamTex = waterTex.clone(); streamTex.needsUpdate = true; streamTex.repeat.set(1, 6);
    const streamMat = new THREE.MeshStandardMaterial({ map: streamTex, transparent: true, opacity: 0.85, roughness: 0.2, color: 0x9ad4e0, emissive: 0x2a6070, emissiveIntensity: 0 });
    function ribbon(ax, az, bx, bz, w, yOff, minY) {
      const n = 24, P = [], UV = []; const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
      const pts = [];
      for (let k = 0; k <= n; k++) { const t = k / n, x = ax + dx * t, z = az + dz * t; pts.push([x, Math.max(height(x, z) + yOff, minY), z]); }
      for (let k = 1; k <= n; k++) pts[k][1] = Math.min(pts[k][1], pts[k - 1][1]);   // water runs downhill
      for (let k = 0; k < n; k++) {
        const a = pts[k], b = pts[k + 1];
        const q = [[a[0] - nx * w, a[1], a[2] - nz * w], [a[0] + nx * w, a[1], a[2] + nz * w], [b[0] - nx * w, b[1], b[2] - nz * w], [b[0] + nx * w, b[1], b[2] + nz * w]];
        P.push(...q[0], ...q[2], ...q[1], ...q[1], ...q[2], ...q[3]);
        UV.push(0, k / n, 0, (k + 1) / n, 1, k / n, 1, k / n, 0, (k + 1) / n, 1, (k + 1) / n);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, streamMat); m.castShadow = false; group.add(m); return m;
    }
    ribbon(SPR.x, SPR.z, LIP.x + dirX * 1.3, LIP.z + dirZ * 1.3, 1.3, 1.25, lipH - 0.6);
    const sx0 = POOL.x + dirX * 3.5, sz0 = POOL.z + dirZ * 3.5;
    ribbon(sx0, sz0, MOUTH.x, MOUTH.z, 1.4, 1.1, -0.5);
    {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(5.6, 18), streamMat);
      pool.rotation.x = -Math.PI / 2; pool.position.set(POOL.x, poolH - 0.4, POOL.z); pool.castShadow = false; group.add(pool);
    }
    for (const [x, y, z, r] of tidePools) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 10), streamMat); pool.rotation.x = -Math.PI / 2; pool.position.set(x, y + 0.04, z); pool.castShadow = false; group.add(pool);
    }
    // spray / mist puffs at the plunge pool
    const mistMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 1, flatShading: true, emissive: 0x6fd8ff, emissiveIntensity: 0 });
    const mistN = 16;
    const mist = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mistMat, mistN); mist.castShadow = false;
    const mistBase = [];
    const fallEnd = { x: LIP.x + dirX * 6.3, z: LIP.z + dirZ * 6.3 };
    for (let i = 0; i < mistN; i++) mistBase.push([fallEnd.x + (rng() - 0.5) * 4, poolH - 0.2 + rng() * 0.6, fallEnd.z + (rng() - 0.5) * 4, rng() * 6.28, 0.6 + rng() * 0.8]);
    group.add(mist);

    // =====================================================================================
    // REEF (fringing coral in the bay and around the headland)
    // =====================================================================================
    const reefU = { uGlow: { value: 0 }, uTime: swayU.uTime };
    const reefMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7 });
    reefMat.onBeforeCompile = (sh) => {
      sh.uniforms.uGlow = reefU.uGlow; sh.uniforms.uTime = reefU.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vPh;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvPh = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;\n#else\nvPh = 0.0;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; uniform float uTime; varying float vPh;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * uGlow * (0.55 + 0.45 * sin(uTime * 1.7 + vPh));');
    };
    const coralSpots = [];
    for (let i = 0; i < 3000 && coralSpots.length < 260; i++) {
      const th = rng() * Math.PI * 2, rr = rcAt(th) + 1 + rng() * 9;
      const x = Math.cos(th) * rr, z = Math.sin(th) * rr; if (x * x + z * z > 67 * 67) continue;
      const h = height(x, z);
      const inBay = Math.abs(angDiff(th, BAY)) < 0.9 ? 1 : 0.25;
      if (h < -3.2 && h > -7 && rng() < inBay) coralSpots.push([x, h, z]);
    }
    const coralKinds = [
      // branching staghorn
      merge(Array.from({ length: 6 }, (_, i) => ({ g: new THREE.ConeGeometry(0.16, 1.6 + rng() * 0.8, 5), m: M((rng() - 0.5) * 0.6, 0.8, (rng() - 0.5) * 0.6, (rng() - 0.5) * 1.1, 0, (rng() - 0.5) * 1.1), c: (x, y) => lerpCol(0x999999, 0xffffff, y / 2) }))),
      // brain coral
      (() => { const g = new THREE.IcosahedronGeometry(0.9, 1); jitter(g, 0.12); return merge([{ g, m: M(0, 0.2, 0, 0, 0, 0, 1, 0.6, 1), c: (x, y, z) => (Math.sin(x * 9 + z * 7) > 0 ? C(0xffffff) : C(0xbbbbbb)) }]); })(),
      // anemone cluster: short stalks with tentacle crowns
      merge(Array.from({ length: 4 }, () => { const x = (rng() - 0.5) * 1.2, z = (rng() - 0.5) * 1.2; return [{ g: new THREE.CylinderGeometry(0.22, 0.28, 0.5, 6, 1, true), m: M(x, 0.25, z), c: 0xbbbbbb }, { g: new THREE.ConeGeometry(0.42, 0.45, 7, 1, true), m: M(x, 0.65, z, Math.PI, 0, 0), c: 0xffffff }]; }).flat()),
      // sea fan
      merge([{ g: new THREE.CircleGeometry(1.1, 7, 0, Math.PI), m: M(0, 0.1, 0), c: (x, y) => lerpCol(0xaaaaaa, 0xffffff, y) }]),
    ];
    const coralCols = [0xff6f91, 0xffa94d, 0xc58cff, 0xfff07a, 0x5ee6c8, 0xff8fd0, 0x6fd3ff];
    const byKind = [[], [], [], []];
    coralSpots.forEach((p) => byKind[Math.floor(rng() * 4)].push(p));
    byKind.forEach((list, k) => {
      const im = instance(coralKinds[k], k === 3 ? (() => { const m2 = reefMat.clone(); m2.side = THREE.DoubleSide; m2.onBeforeCompile = reefMat.onBeforeCompile; return m2; })() : reefMat, list, (d, p) => {
        const s = 0.7 + rng() * 0.9; d.position.set(p[0], p[1] - 0.15, p[2]); d.rotation.set(0, rng() * 6.28, 0); d.scale.setScalar(s);
        return tmpC.setHex(coralCols[Math.floor(rng() * coralCols.length)]);
      }, false);
      im.receiveShadow = false;
    });

    // =====================================================================================
    // BIOLUMINESCENT SURF / day foam ring (rides the shared wave function)
    // =====================================================================================
    const surfU = { uTime: swayU.uTime, uNight: { value: 0 } };
    {
      const NA = 200, offs = [-3.5, -1, 1.2, 3.5, 6.5];
      const P = [], OFF = [], ANG = [];
      const shore = [];
      for (let a = 0; a < NA; a++) {
        const th = (a / NA) * Math.PI * 2;
        let r = 12; while (r < 68 && height(Math.cos(th) * r, Math.sin(th) * r) > -0.3) r += 0.3;
        shore.push(Math.min(r, 66));
      }
      // light smoothing
      const sm = shore.map((r, i) => (shore[(i + NA - 1) % NA] + 2 * r + shore[(i + 1) % NA]) / 4);
      for (let a = 0; a < NA; a++) {
        const a1 = (a + 1) % NA, th0 = (a / NA) * Math.PI * 2, th1 = ((a + 1) / NA) * Math.PI * 2;
        for (let k = 0; k < offs.length - 1; k++) {
          const v = (th, r, o) => { const rr = Math.min(r + o, 68.5); return [Math.cos(th) * rr, 0, Math.sin(th) * rr]; };
          const q = [v(th0, sm[a], offs[k]), v(th1, sm[a1], offs[k]), v(th0, sm[a], offs[k + 1]), v(th1, sm[a1], offs[k + 1])];
          const o = [offs[k], offs[k], offs[k + 1], offs[k + 1]], an = [a, a + 1, a, a + 1];
          for (const idx of [0, 2, 1, 1, 2, 3]) { P.push(...q[idx]); OFF.push(o[idx]); ANG.push(an[idx] / NA * 6.2832); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('aOff', new THREE.Float32BufferAttribute(OFF, 1));
      g.setAttribute('aAng', new THREE.Float32BufferAttribute(ANG, 1));
      const WAVES = [[0.035, 1.6, 0.9, 0.3], [0.06, 0.8, 1.3, 1.9], [0.11, 0.35, 1.9, 4.0], [0.19, 0.15, 2.6, 2.6]];
      const wg = WAVES.map(([f, a, s, d]) => `h += ${a.toFixed(4)} * sin(dot(p, vec2(${Math.cos(d).toFixed(4)}, ${Math.sin(d).toFixed(4)})) * ${f.toFixed(4)} + uTime * ${s.toFixed(4)});`).join('\n');
      const mat = new THREE.ShaderMaterial({
        uniforms: surfU, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
        vertexShader: `uniform float uTime; attribute float aOff; attribute float aAng; varying float vOff; varying float vAng; varying vec2 vW;
          void main(){ vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz; vec2 p = wp.xz; float h = 0.0; ${wg}
            vec3 pos = position; pos.y = h + 0.45; vOff = aOff; vAng = aAng; vW = p;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0); }`,
        fragmentShader: `uniform float uTime; uniform float uNight; varying float vOff; varying float vAng; varying vec2 vW;
          float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main(){
            float wob = sin(vAng * 13.0 + uTime * 0.7) * 0.8 + sin(vAng * 31.0 - uTime * 1.1) * 0.4;
            float lap = sin(vOff * 1.25 - uTime * 1.6 + wob);
            float band = smoothstep(0.55, 0.95, lap) * (1.0 - smoothstep(1.0, 6.5, vOff)) * smoothstep(-3.5, -1.0, vOff);
            band *= 0.5 + 0.5 * sin(vAng * 9.0 + uTime * 0.4 + vOff * 0.6) * sin(vAng * 23.0 - uTime * 0.25);
            float sparkle = step(0.992, hsh(floor(vW * 4.0) + floor(uTime * 3.0))) * (1.0 - smoothstep(0.0, 6.5, vOff));
            vec3 day = vec3(0.96, 0.98, 1.0);
            vec3 nightC = vec3(0.15, 0.85, 1.0) * 1.8;
            vec3 col = mix(day, nightC, uNight);
            float a = band * mix(0.55, 0.95, uNight) + sparkle * uNight * 0.9;
            gl_FragColor = vec4(col + sparkle * uNight, a);
          }`,
      });
      const surf = new THREE.Mesh(g, mat); surf.castShadow = false; surf.receiveShadow = false; surf.renderOrder = 2;
      group.add(surf);
    }

    // =====================================================================================
    // FIREFLIES (GPU-animated points)
    // =====================================================================================
    const flyU = { uTime: swayU.uTime, uNight: { value: 0 } };
    function glowPoints(P, S, k, colA, colB, drift, size, sharp, base) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P.subarray(0, k * 3), 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(S.subarray(0, k * 4), 4));
      const mat = new THREE.ShaderMaterial({
        uniforms: flyU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
        vertexShader: `uniform float uTime; uniform float uNight; attribute vec4 aSeed; varying float vB; varying float vHue;
          void main(){ vec3 p = position;
            p.x += sin(uTime * 0.35 * aSeed.y + aSeed.x) * ${drift.toFixed(2)}; p.z += cos(uTime * 0.3 * aSeed.y + aSeed.z) * ${drift.toFixed(2)};
            p.y += sin(uTime * 0.5 * aSeed.y + aSeed.z) * ${(drift * 0.45).toFixed(2)};
            float blink = pow(max(sin(uTime * aSeed.y * 1.3 + aSeed.x * 3.0), 0.0), ${sharp.toFixed(1)});
            vB = blink * uNight; vHue = aSeed.w;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (0.8 + 1.6 * blink) * ${size.toFixed(1)} / max(-mv.z, 1.0) * uNight;
            gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vB; varying float vHue;
          void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); float a = (1.0 - smoothstep(0.0, 0.5, r));
            vec3 c = mix(vec3(${colA}), vec3(${colB}), vHue);
            gl_FragColor = vec4(c * (a * a * 2.5 + (1.0 - smoothstep(0.0, 0.12, r))) * (${base.toFixed(2)} + vB), 1.0); }`,
      });
      const pts = new THREE.Points(g, mat); pts.frustumCulled = false; group.add(pts);
    }
    {
      // fireflies over the gully and forest
      const n = 420, P = new Float32Array(n * 3), S = new Float32Array(n * 4);
      let k = 0;
      for (let i = 0; i < 6000 && k < n; i++) {
        const nearStream = rng() < 0.55;
        let x, z;
        if (nearStream) { const t = rng(); x = POOL.x + (MOUTH.x - POOL.x) * t + (rng() - 0.5) * 14; z = POOL.z + (MOUTH.z - POOL.z) * t + (rng() - 0.5) * 14; }
        else { const a = rng() * 6.28, r = Math.sqrt(rng()) * 55; x = Math.cos(a) * r; z = Math.sin(a) * r; }
        const h = height(x, z); if (h < 3) continue;
        P.set([x, h + 0.8 + rng() * 5, z], k * 3); S.set([rng() * 6.28, 0.6 + rng() * 1.4, rng() * 6.28, rng()], k * 4); k++;
      }
      glowPoints(P, S, k, '0.75, 1.0, 0.3', '1.0, 0.85, 0.35', 2.2, 700, 6, 0.15);
    }
    {
      // glow-worms: constellations of blue-green threads on the damp plateau cliffs
      const n = 650, P = new Float32Array(n * 3), S = new Float32Array(n * 4);
      let k = 0;
      for (let i = 0; i < 20000 && k < n; i++) {
        const th = WD + (rng() - 0.5) * (rng() < 0.7 ? 1.6 : 6.2), rb = rbAt(th), d = rb + (rng() - 0.3) * 2.4;
        const x = PC.x + Math.cos(th) * d, z = PC.z + Math.sin(th) * d, h = height(x, z);
        if (h < 6 || slopeAt(x, z) < 1.3) continue;
        P.set([x + Math.cos(th) * 0.5, h - rng() * 0.6, z + Math.sin(th) * 0.5], k * 3); S.set([rng() * 6.28, 0.3 + rng() * 0.5, rng() * 6.28, rng()], k * 4); k++;
      }
      glowPoints(P, S, k, '0.2, 0.75, 1.0', '0.35, 1.0, 0.85', 0.0, 260, 2, 0.55);
    }

    // =====================================================================================
    // BIRDS: gannets wheeling over the stacks + nesting colony
    // =====================================================================================
    const birdMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, side: THREE.DoubleSide });
    const birdBody = (() => {
      const lathe = new THREE.LatheGeometry([[0, -1.0], [0.18, -0.7], [0.32, -0.1], [0.3, 0.45], [0.22, 0.8], [0.0, 1.0]].map(([x, y]) => new THREE.Vector2(x, y)), 5);
      lathe.rotateX(Math.PI / 2);   // axis along +z (head forward)
      const beak = new THREE.ConeGeometry(0.07, 0.55, 4); beak.rotateX(Math.PI / 2);
      const tail = new THREE.ConeGeometry(0.2, 0.6, 3); tail.rotateX(-Math.PI / 2);
      return merge([
        { g: lathe, c: (x, y, z) => (z > 0.55 ? C(0xf2d98a) : C(0xf6f6f2)) },
        { g: beak, m: M(0, 0, 1.2), c: 0x9fb0b8 },
        { g: tail, m: M(0, 0, -1.15, 0, 0, 0, 1, 0.3, 1), c: 0xdedede },
      ]);
    })();
    const wingGeo = (side) => {
      // inner arm + outer hand with black primaries; side = +1 right, -1 left
      const s = side;
      const P = [0, 0, 0.35, 0, 0, -0.3, 1.3 * s, 0.05, 0.25,
        0, 0, -0.3, 1.3 * s, 0.05, -0.35, 1.3 * s, 0.05, 0.25,
        1.3 * s, 0.05, 0.25, 1.3 * s, 0.05, -0.35, 2.3 * s, 0.1, 0.0,
        2.3 * s, 0.1, 0.0, 1.3 * s, 0.05, -0.35, 2.7 * s, 0.12, -0.25];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      return merge([{ g, c: (x) => (Math.abs(x) > 1.9 ? C(0x1d1d22) : C(0xf4f4f0)) }]);
    };
    const NB = 44, NCARRY = 3;
    const birdsB = new THREE.InstancedMesh(birdBody, birdMat, NB), birdsR = new THREE.InstancedMesh(wingGeo(1), birdMat, NB), birdsL = new THREE.InstancedMesh(wingGeo(-1), birdMat, NB);
    for (const b of [birdsB, birdsR, birdsL]) { b.castShadow = false; b.frustumCulled = false; group.add(b); }
    const gyres = [
      { x: 44, z: 40, y: 40, r: 14 }, { x: 14, z: 16, y: 58, r: 9 }, { x: 52, z: 22, y: 30, r: 11 }, { x: -20, z: -30, y: 22, r: 16 },
    ];
    const buntGyre = { x: BS.x - 2, z: BS.z + 2, y: BS.h + 9, r: 9 };
    const birds = [];
    for (let i = 0; i < NB; i++) {
      const g = i >= NB - 6 ? buntGyre : gyres[i % gyres.length];
      birds.push({ g, a: rng() * 6.28, sp: (0.25 + rng() * 0.25) * (rng() < 0.5 ? 1 : -1), r: g.r * (0.6 + rng() * 0.7), y: g.y - rng() * 8, ph: rng() * 6.28, s: 0.8 + rng() * 0.4, fl: 7 + rng() * 3 });
    }
    // three of them fly home trailing scraps of bunting
    const pennants = new THREE.InstancedMesh(flagGeo, flagMat, NCARRY * 2);
    for (let i = 0; i < NCARRY * 2; i++) pennants.setColorAt(i, tmpC.setHex(FLAGCOL[(i * 2 + 1) % 3]));
    pennants.castShadow = false; pennants.frustumCulled = false; group.add(pennants);
    const mP = new THREE.Matrix4(), mQ = new THREE.Matrix4();
    // nesting colony (static-ish, heads turn)
    const nestGeo = merge([
      { g: new THREE.OctahedronGeometry(0.42, 0), m: M(0, 0.4, 0, 0.3, 0, 0, 0.9, 1.1, 1.3), c: (x, y, z) => (z < -0.1 ? C(0xbfc3c6) : C(0xf8f8f4)) },
      { g: new THREE.OctahedronGeometry(0.22, 0), m: M(0, 0.85, 0.32), c: 0xf2d98a },
      { g: new THREE.ConeGeometry(0.06, 0.35, 4), m: M(0, 0.82, 0.6, Math.PI / 2, 0, 0), c: 0x9fb0b8 },
    ]);
    const nestN = nestSpots.length;
    const nests = instance(nestGeo, matFlat, nestSpots, (d, p) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, rng() * 6.28, 0); d.scale.setScalar(0.9 + rng() * 0.3); }, false);
    const nestYaw = nestSpots.map(() => rng() * 6.28), nestPh = nestSpots.map(() => rng() * 100);

    // =====================================================================================
    // SEALS on the haul-out rock
    // =====================================================================================
    const sealMat = matFlat;
    const sealBodyGeo = (() => {
      const lathe = new THREE.LatheGeometry([[0, -1.5], [0.25, -1.2], [0.55, -0.6], [0.72, 0.1], [0.62, 0.7], [0.35, 1.0], [0, 1.05]].map(([x, y]) => new THREE.Vector2(x, y)), 7);
      lathe.rotateX(Math.PI / 2);
      const flip = new THREE.ConeGeometry(0.28, 0.9, 3); flip.rotateX(-Math.PI / 2);
      return merge([
        { g: lathe, m: M(0, 0, 0, 0, 0, 0, 1, 0.8, 1), c: (x, y, z) => (y < -0.25 ? C(0xcfc2a6) : (Math.sin(x * 11 + z * 5) * Math.sin(z * 7) > 0.45 ? C(0x5e5650) : C(0x8d847a))) },
        { g: flip, m: M(0.3, -0.2, -1.6, 0, 0.4, 0, 1, 0.25, 1), c: 0x3a3634 },
        { g: flip, m: M(-0.3, -0.2, -1.6, 0, -0.4, 0, 1, 0.25, 1), c: 0x3a3634 },
        { g: flip, m: M(0.6, -0.4, 0.4, 0, 1.3, 0, 0.7, 0.2, 0.7), c: 0x3a3634 },
        { g: flip, m: M(-0.6, -0.4, 0.4, 0, -1.3, 0, 0.7, 0.2, 0.7), c: 0x3a3634 },
      ]);
    })();
    const sealHeadGeo = merge([
      { g: new THREE.IcosahedronGeometry(0.42, 0), m: M(0, 0.1, 0.25, 0, 0, 0, 1, 0.9, 1.25), c: 0x8a8076 },
      { g: new THREE.ConeGeometry(0.2, 0.4, 5), m: M(0, 0.02, 0.72, Math.PI / 2, 0, 0), c: 0x6e655c },
      { g: new THREE.OctahedronGeometry(0.06, 0), m: M(0.2, 0.22, 0.55), c: 0x0b0b0d },
      { g: new THREE.OctahedronGeometry(0.06, 0), m: M(-0.2, 0.22, 0.55), c: 0x0b0b0d },
    ]);
    const seals = [];
    const sealPlaces = [[0, 0, 0.3], [2.2, -0.4, 1.9], [-1.8, 0.6, -0.9], [4.6, 0.9, 1.6], [0.6, 2.0, 2.4]];
    sealPlaces.forEach(([dx, dz, yaw], i) => {
      const rockTop = i === 3 ? 0.9 : 2.2;
      const sg = new THREE.Group();
      const bx = SEAL_ROCK.x + dx, bz = SEAL_ROCK.z + dz;
      sg.position.set(bx, rockTop + 0.45, bz); sg.rotation.y = yaw + rng() * 2;
      const body = new THREE.Mesh(sealBodyGeo, sealMat); sg.add(body);
      const neck = new THREE.Group(); neck.position.set(0, 0.25, 0.9); sg.add(neck);
      const head = new THREE.Mesh(sealHeadGeo, sealMat); neck.add(head);
      sg.scale.setScalar(0.9 + rng() * 0.35);
      group.add(sg);
      seals.push({ neck, ph: rng() * 20, sp: 0.15 + rng() * 0.12 });
    });

    // =====================================================================================
    // HUMPBACK WHALE
    // =====================================================================================
    const whale = new THREE.Group();
    const whaleBody = new THREE.Group(); whale.add(whaleBody);
    {
      const prof = [[0.0, -7.6], [0.35, -7.2], [0.7, -6.0], [1.3, -4.2], [1.95, -2.2], [2.35, 0.0], [2.45, 1.8], [2.3, 3.4], [2.0, 4.8], [1.55, 6.0], [0.95, 7.0], [0.35, 7.7], [0.0, 7.9]];
      const lathe = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 14);
      lathe.rotateX(Math.PI / 2);   // axis -> z, head at +z
      lathe.scale(1.08, 0.8, 1);
      // flatten the head into a broad rostrum above a deep lower jaw
      const headK = (z) => Math.min(Math.max((z - 2.2) / 5.7, 0), 1);
      const la = lathe.attributes.position.array;
      for (let i = 0; i < la.length; i += 3) {
        const z = la[i + 2], k = headK(z);
        if (la[i + 1] > 0) la[i + 1] *= 1 - 0.55 * k; else la[i + 1] *= 1 + 0.08 * k;
        la[i] *= 1 + 0.12 * k;
      }
      const profR = (z) => { for (let i = 1; i < prof.length; i++) if (prof[i][1] >= z) { const [r0, y0] = prof[i - 1], [r1, y1] = prof[i]; return r0 + (r1 - r0) * (z - y0) / (y1 - y0); } return 0; };
      const topY = (z) => profR(z) * 0.8 * (1 - 0.55 * headK(z));
      const parts = [{ g: lathe, c: (x, y, z) => {
        if (y < -0.45) {   // pale ventral pleats on the throat, mottled belly behind
          if (z > 1.2) return (Math.floor(x * 3.2) & 1) ? C(0xe6e3dc) : C(0xaeb0b2);
          return vary(C(0xc9c8c4), 0.15);
        }
        if (y < 0.2 && Math.sin(z * 2.1 + x) > 0.4) return vary(C(0x8a9198), 0.1);   // grey flank mottling
        return vary(C(y > 1.0 ? 0x46505d : 0x58626e), 0.1);
      } }];
      // mouth line along the jaw
      for (const sx of [1, -1]) {
        const g = new THREE.BoxGeometry(0.06, 0.06, 4.6);
        parts.push({ g, m: M(sx * 1.55, -0.15, 5.3, -0.12, sx * -0.33, 0), c: 0x14181d });
      }
      // dorsal hump & small fin
      const dor = new THREE.ConeGeometry(0.45, 1.1, 5); dor.rotateX(-0.6);
      parts.push({ g: dor, m: M(0, topY(-2.6) + 0.2, -2.6, 0, 0, 0, 1, 1, 1.6), c: 0x2a313b });
      // knobbly tubercles on the rostrum
      for (let i = 0; i < 10; i++) { const z = 4.6 + (i >> 1) * 0.65, x = (i & 1 ? 1 : -1) * (0.3 + 0.15 * (i >> 1) % 0.4); parts.push({ g: new THREE.IcosahedronGeometry(0.09, 0), m: M(x, topY(z) - 0.05, z, 0, 0, 0, 1, 0.5, 1), c: 0x56606c }); }
      // eyes
      parts.push({ g: new THREE.OctahedronGeometry(0.14, 0), m: M(1.62, 0.15, 3.7), c: 0x0b0d10 });
      parts.push({ g: new THREE.OctahedronGeometry(0.14, 0), m: M(-1.62, 0.15, 3.7), c: 0x0b0d10 });
      // barnacle patches on the chin
      for (let i = 0; i < 7; i++) parts.push({ g: new THREE.IcosahedronGeometry(0.12 + rng() * 0.1, 0), m: M((rng() - 0.5) * 1.4, -1.15 - rng() * 0.25, 5.4 + rng() * 1.4), c: 0xe8e6de });
      const body = new THREE.Mesh(merge(parts), matFlat); whaleBody.add(body);
    }
    // long white pectoral fins with scalloped leading edge
    const pecGeo = (() => {
      const sh = new THREE.Shape();
      sh.moveTo(0, -0.5); sh.lineTo(0, 0.5);
      for (let i = 1; i <= 6; i++) { const x = i * 0.95; sh.quadraticCurveTo(x - 0.5, 0.62 - i * 0.06, x, 0.5 - i * 0.07); }
      sh.lineTo(6.0, 0.0); sh.quadraticCurveTo(3.5, -0.5, 0, -0.5);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: false, curveSegments: 3 });
      g.translate(0, 0, -0.09); g.rotateX(Math.PI / 2);
      const g2 = g.index ? g.toNonIndexed() : g; g2.computeVertexNormals();
      return faceColor(g2, (x, y) => (y > 0.02 && x < 3.5 ? C(0x3a424d) : C(0xeeece6)));
    })();
    const pecR = new THREE.Mesh(pecGeo, matFlat), pecL = new THREE.Mesh(pecGeo, matFlat);
    const pecRp = new THREE.Group(), pecLp = new THREE.Group();
    pecRp.position.set(2.0, -0.9, 2.7); pecLp.position.set(-2.0, -0.9, 2.7);
    pecR.rotation.set(0, 0.75, -0.35); pecL.rotation.set(0, Math.PI - 0.75, 0.35);
    pecRp.add(pecR); pecLp.add(pecL); whaleBody.add(pecRp, pecLp);
    // flukes on a pivot so they can beat
    const tail = new THREE.Group(); tail.position.set(0, 0, -7.2); whaleBody.add(tail);
    {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0.4);
      sh.quadraticCurveTo(1.8, 0.2, 3.8, -1.6);
      sh.lineTo(3.4, -2.0); sh.quadraticCurveTo(2.6, -1.9, 1.7, -2.15); sh.lineTo(1.2, -2.0); sh.quadraticCurveTo(0.5, -2.1, 0, -1.5);
      sh.quadraticCurveTo(-0.5, -2.1, -1.2, -2.0); sh.lineTo(-1.7, -2.15); sh.quadraticCurveTo(-2.6, -1.9, -3.4, -2.0); sh.lineTo(-3.8, -1.6);
      sh.quadraticCurveTo(-1.8, 0.2, 0, 0.4);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: false, curveSegments: 4 });
      g.translate(0, 0, -0.11); g.rotateX(-Math.PI / 2);   // shape y -> -z (trailing edge behind)
      const g2 = g.index ? g.toNonIndexed() : g; g2.computeVertexNormals();
      // humpback ID pattern: white underside with black blotches, black trailing edge
      const fl = faceColor(g2, (x, y, z) => {
        if (y < 0.0 && z > -1.75 && Math.abs(x) < 3.2) return vary(C(Math.sin(x * 2.3 + z * 3.1) > 0.6 ? 0x2a2f36 : 0xefede6), 0.08);
        return C(0x262c35);
      });
      tail.add(new THREE.Mesh(fl, matFlat));
    }
    const WA = BAY - 0.12, WH = { x: Math.cos(WA) * 56, z: Math.sin(WA) * 56, tx: -Math.sin(WA), tz: Math.cos(WA) };   // swims across the mouth of the bay
    whale.scale.setScalar(1.15);
    whale.position.set(WH.x, -12, WH.z);
    group.add(whale);
    // blow / spout particles
    const spoutU = { uAge: { value: 99 }, uOrigin: { value: new THREE.Vector3() }, uNight: { value: 0 } };
    {
      const n = 140, S = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) S.set([(rng() - 0.5), rng(), (rng() - 0.5), rng()], i * 4);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(S, 4));
      const mat = new THREE.ShaderMaterial({
        uniforms: spoutU, transparent: true, depthWrite: false, fog: false, toneMapped: false,
        vertexShader: `uniform float uAge; uniform vec3 uOrigin; attribute vec4 aSeed; varying float vA;
          void main(){ float age = uAge - aSeed.w * 0.35; float on = step(0.0, age);
            age = max(age, 0.0);
            vec3 v = vec3(aSeed.x * 3.0, 9.0 + aSeed.y * 6.0, aSeed.z * 3.0);
            vec3 p = uOrigin + v * age + vec3(0.0, -6.0 * age * age, 0.0) + vec3(aSeed.x, 0.0, aSeed.z) * age * age * 3.0;
            vA = on * clamp(1.0 - age / 2.2, 0.0, 1.0);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (1.2 + age * 3.0) * 220.0 / max(-mv.z, 1.0) * step(0.001, vA);
            gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uNight; varying float vA;
          void main(){ float r = length(gl_PointCoord - 0.5); float a = (1.0 - smoothstep(0.1, 0.5, r)) * vA * 0.75;
            vec3 c = mix(vec3(0.95, 0.98, 1.0), vec3(0.3, 0.95, 1.0) * 1.6, uNight);
            gl_FragColor = vec4(c, a); }`,
      });
      const pts = new THREE.Points(g, mat); pts.frustumCulled = false; group.add(pts);
    }

    // ---------- lights (2): blue-green glow in the bay, warm firefly glow in the gully
    const bayLight = new THREE.PointLight(0x35d6ff, 0, 55, 1.6);
    bayLight.position.set(MOUTH.x, 3, MOUTH.z); group.add(bayLight);
    const gullyLight = new THREE.PointLight(0xc8ff70, 0, 40, 1.6);
    gullyLight.position.set(POOL.x, poolH + 5, POOL.z); group.add(gullyLight);

    // ---------- animation scratch (no per-frame allocations)
    const mB = new THREE.Matrix4(), mW = new THREE.Matrix4(), mT = new THREE.Matrix4();
    const vWorld = new THREE.Vector3(), vBlow = new THREE.Vector3();
    dummy.rotation.order = 'YXZ';
    const sealHead0 = 0;
    let lastBlow = -99, prevCycle = -1, blows = 0;

    return {
      group,
      update(t, dt, env) {
        const night = env.night;
        swayU.uTime.value = t;
        surfU.uNight.value = night; flyU.uNight.value = night; spoutU.uNight.value = night;
        reefU.uGlow.value = night * 1.4;
        fallMat.emissiveIntensity = 0.15 + night * 0.9; streamMat.emissiveIntensity = night * 0.7; mistMat.emissiveIntensity = night * 0.5;
        waterTex.offset.y = (t * 0.9) % 1; streamTex.offset.y = (t * 0.35) % 1;
        bayLight.intensity = night * 260; gullyLight.intensity = night * 120 * (0.85 + 0.15 * Math.sin(t * 2.3));

        // mist puffs
        for (let i = 0; i < mistN; i++) {
          const b = mistBase[i], k = (t * 0.6 + b[3]) % 1;
          dummy.position.set(b[0], b[1] + k * 2.5, b[2]); dummy.rotation.set(0, b[3] + t * 0.2, 0);
          dummy.scale.setScalar(b[4] * (0.6 + k * 1.2) * (1 - k * k * 0.9));
          dummy.updateMatrix(); mist.setMatrixAt(i, dummy.matrix);
        }
        mist.instanceMatrix.needsUpdate = true;

        // gannets: wheel, bank, flap-and-glide
        for (let i = 0; i < NB; i++) {
          const b = birds[i];
          const a = b.a + t * b.sp;
          const r = b.r * (1 + 0.15 * Math.sin(t * 0.3 + b.ph));
          const x = b.g.x + Math.cos(a) * r, z = b.g.z + Math.sin(a) * r, y = Math.min(b.y + Math.sin(t * 0.4 + b.ph) * 2.5, 59);
          const dir = Math.sign(b.sp);
          dummy.position.set(x, y, z);
          dummy.rotation.set(Math.sin(t * 0.4 + b.ph) * 0.1, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), -0.45 * dir);
          dummy.scale.setScalar(b.s); dummy.updateMatrix();
          birdsB.setMatrixAt(i, dummy.matrix);
          const glide = Math.sin(t * 0.5 + b.ph) > 0.2;
          const f = glide ? 0.08 : Math.sin(t * b.fl + b.ph) * 0.6;
          mW.makeRotationZ(f); mT.multiplyMatrices(dummy.matrix, mW); birdsR.setMatrixAt(i, mT);
          mW.makeRotationZ(-f); mT.multiplyMatrices(dummy.matrix, mW); birdsL.setMatrixAt(i, mT);
          const c = i - (NB - NCARRY);
          if (c >= 0) for (let k = 0; k < 2; k++) {
            // hangs from the beak and streams back beneath the body
            mQ.makeRotationX(-1.25 + Math.sin(t * 9 + k * 1.7 + b.ph) * 0.25); mQ.setPosition(0, -0.15 - k * 0.05, 1.1 - k * 0.75);
            mP.multiplyMatrices(dummy.matrix, mQ); pennants.setMatrixAt(c * 2 + k, mP);
          }
        }
        birdsB.instanceMatrix.needsUpdate = birdsR.instanceMatrix.needsUpdate = birdsL.instanceMatrix.needsUpdate = true;
        pennants.instanceMatrix.needsUpdate = true;
        // bunting: nest scraps stir, the snagged string flutters
        for (let i = 0; i < flagList.length; i++) {
          const f = flagList[i];
          dummy.position.set(f.x, f.y, f.z); dummy.rotation.set(f.rx + Math.sin(t * 3.1 + f.ph) * f.amp, f.ry, 0); dummy.scale.setScalar(f.s);
          dummy.updateMatrix(); flags.setMatrixAt(i, dummy.matrix);
        }
        flags.instanceMatrix.needsUpdate = true;

        // nesting colony: birds turn and preen
        for (let i = 0; i < nestN; i++) {
          const p = nestSpots[i];
          const k = Math.sin(t * 0.7 + nestPh[i]);
          dummy.position.set(p[0], p[1] + Math.max(Math.sin(t * 1.3 + nestPh[i] * 3), 0) * 0.08, p[2]);
          dummy.rotation.set(k > 0.9 ? 0.35 : 0, nestYaw[i] + Math.sin(t * 0.23 + nestPh[i]) * 0.9, 0);
          dummy.scale.setScalar(1); dummy.updateMatrix(); nests.setMatrixAt(i, dummy.matrix);
        }
        nests.instanceMatrix.needsUpdate = true;

        // seals lift their heads and look around
        for (const s of seals) {
          const k = Math.sin(t * s.sp + s.ph);
          const up = k > 0.3 ? Math.min((k - 0.3) * 3, 1) : 0;
          s.neck.rotation.x = -0.15 - up * 0.75 + sealHead0;
          s.neck.rotation.y = Math.sin(t * 0.6 + s.ph) * 0.6 * up;
        }

        // humpback cycle (28s): swim deep -> surface & blow twice -> arch and fluke-up dive
        const T = 28, tw = t + T * 0.3, cyc = Math.floor(tw / T), s = (tw % T) / T;
        if (cyc !== prevCycle) { prevCycle = cyc; blows = 0; }
        const travel = (s - 0.5) * 20;
        let y = -12, pitch = 0, show = true;
        if (s < 0.28) { y = -12; show = false; }
        else if (s < 0.36) { const k = (s - 0.28) / 0.08; y = -12 + (12 - 1.0) * (1 - (1 - k) * (1 - k)); pitch = 0.25 * (1 - k); }
        else if (s < 0.62) { y = -1.0 + Math.sin(s * 60) * 0.25; pitch = Math.sin(s * 40) * 0.04; }
        else if (s < 0.84) { const k = (s - 0.62) / 0.22; pitch = -1.25 * Math.sin(Math.min(k * 1.35, 1) * Math.PI / 2); y = -1.0 - k * k * 13; }
        else { y = -14; show = false; }
        whale.visible = show;
        // ride the swell
        group.updateWorldMatrix(true, false);
        vWorld.set(WH.x + WH.tx * travel, 0, WH.z + WH.tz * travel).applyMatrix4(group.matrixWorld);
        const wv = env.waveHeight(vWorld.x, vWorld.z, t);
        whale.position.set(WH.x + WH.tx * travel, y + (y > -4 ? wv * 0.85 : 0), WH.z + WH.tz * travel);
        whale.rotation.set(0, Math.atan2(WH.tx, WH.tz), 0);
        whaleBody.rotation.x = -pitch;             // + pitch = nose up
        whaleBody.rotation.z = Math.sin(t * 0.5) * 0.05;
        tail.rotation.x = s > 0.62 && s < 0.84 ? 0.35 + Math.sin(t * 1.2) * 0.1 : Math.sin(t * 1.6) * 0.28;
        pecRp.rotation.z = Math.sin(t * 0.9) * 0.15; pecLp.rotation.z = -Math.sin(t * 0.9) * 0.15;
        // blows at s=.39 and .52
        if (blows === 0 && s > 0.39) { blows = 1; lastBlow = t; }
        if (blows === 1 && s > 0.52) { blows = 2; lastBlow = t; }
        spoutU.uAge.value = t - lastBlow;
        vBlow.set(0, 1.3, 4.0); whaleBody.localToWorld(vBlow); group.worldToLocal(vBlow);
        spoutU.uOrigin.value.copy(vBlow);
      },
    };
  },
};
