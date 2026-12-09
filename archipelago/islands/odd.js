// Axiom: an island that is a proof.
// Hexagonal basalt terraces, a phyllotaxis sunflower of 377 stones, the five Platonic solids on
// fluted columns, a golden trefoil knot inside an armillary, a Moebius gate standing in the surf,
// a golden-spiral of monoliths and a fleet of folded paper boats. At night the theorem lights itself.
export default {
  name: 'Axiom',
  author: 'wildcard',
  color: '#e8b84a',
  blurb: 'An island that is a proof. Basalt cooled into perfect hexagons, 377 stones laid at the golden angle, five Platonic solids on columns, a one-sided gate in the surf and a golden knot that has never once come undone. Paper boats fold themselves around it. At night the theorem lights itself.',
  build({ THREE, rng }) {
    const group = new THREE.Group();
    const TAU = Math.PI * 2, PHI = (1 + Math.sqrt(5)) / 2;
    const col = (h) => new THREE.Color(h);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
    const e3 = new THREE.Euler(), tmpC = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);

    // --- helpers -------------------------------------------------------------------------------
    function paint(geo, fn) {           // per-vertex colours from a function of position
      const pos = geo.attributes.position, c = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        fn(pos.getX(i), pos.getY(i), pos.getZ(i), tmpC);
        c[i * 3] = tmpC.r; c[i * 3 + 1] = tmpC.g; c[i * 3 + 2] = tmpC.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return geo;
    }
    function merge(list) {              // concatenate geometries (non-indexed), keeping colours
      const parts = list.map(g => (g.index ? g.toNonIndexed() : g));
      let n = 0; for (const g of parts) n += g.attributes.position.count;
      const P = new Float32Array(n * 3), Cc = new Float32Array(n * 3).fill(1);
      let o = 0;
      for (const g of parts) {
        P.set(g.attributes.position.array, o * 3);
        if (g.attributes.color) Cc.set(g.attributes.color.array, o * 3);
        o += g.attributes.position.count;
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(P, 3));
      out.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
      out.computeVertexNormals();
      return out;
    }
    const noise = (x, z) => Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.13 - 0.4) + 0.5 * Math.sin(x * 0.23 - z * 0.19 + 2.2);

    // --- palette ---------------------------------------------------------------------------------
    const P = {
      wet: col(0x1d2d36), slate: col(0x52636b), stone: col(0xa79f92), chalk: col(0xf1e7d3),
      ink: col(0x243241), gold: col(0xe8b84a), coral: col(0xe0624f), wine: col(0x6e2638),
      teal: col(0x3fb7a5), lilac: col(0xb8a6e8), sage: col(0x9fb08a), ochre: col(0xc99a4a),
    };

    // ================= 1. Hexagonal basalt terraces =================
    const hr = 2.6, plateauY = 12, plateauR = 17;
    const terr = (x, z) => {        // target top height of terrain at (x,z)
      const d = Math.hypot(x, z), th = Math.atan2(z, x);
      const edge = 46.5 + 5 * Math.sin(th * 3 + 0.7) + 3 * Math.sin(th * 5 + 2.1);
      if (d < plateauR) return plateauY;
      if (d > edge) return null;
      const k = (d - plateauR) / (edge - plateauR);
      let h = plateauY * Math.pow(1 - k, 1.25) - 0.8 + noise(x, z) * 1.4;
      // a basalt cliff ridge on the far (+z) side for silhouette
      const da = Math.atan2(Math.sin(th - 2.35), Math.cos(th - 2.35));
      h += 19 * Math.exp(-da * da / 0.22) * Math.sin(Math.min(k * 1.25, 1) * Math.PI) ;
      return Math.round(h / 1.3) * 1.3;
    };
    // pedestal sites on a ring
    const pedestals = [];
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU - Math.PI / 2 + 0.63;
      pedestals.push({ x: Math.cos(a) * 29, z: Math.sin(a) * 29, y: 0 });
    }
    for (const p of pedestals) p.y = terr(p.x, p.z) + 0.6;
    // the landing on the ring-facing (-z) side: plaza, pier root, stair-bridge, pad at (0,0,-66)
    const plazaZ = -37.5, plazaY = 2.6, padZ = -66.3;
    const cols = [];
    const base = -16;
    for (let q = -15; q <= 15; q++) for (let r = -17; r <= 15; r++) {
      const x = Math.sqrt(3) * hr * (q + r / 2), z = 1.5 * hr * r;
      let top = terr(x, z);
      if (top === null) {
        const d = Math.hypot(x, z);
        if ((d < 54 && rng() < 0.35) || (d > 63.5 && d < 67 && rng() < 0.16)) top = -2.2 + rng() * 3.2;   // stones in the surf (boats sail beyond)
        else if (!(Math.abs(x) < 7.5 && Math.abs(z - padZ) < 1)) continue;
      } else top += (rng() - 0.5) * 0.7;
      let flat = false;
      if (Math.abs(x) < 7.5 && z < -44) {                 // keep the boat lane clear under the bridge
        if (z > -51 && Math.abs(x) < 5) { top = plazaY - 0.5; flat = true; }
        else if (Math.abs(z - padZ) < 1) { top = plazaY - 0.5; flat = true; }
        else continue;
      }
      if (Math.hypot(x, z - plazaZ) < 9.5) { top = plazaY - 0.5; flat = true; }
      for (const p of pedestals) if (Math.hypot(x - p.x, z - p.z) < 6.5) top = p.y - 0.6;   // level pads
      if (Math.hypot(x, z) < plateauR + 1.2) top = plateauY - 0.4;
      cols.push({ x, z, top, flat });
    }
    // column shaft (scaled in y) + bevelled cap (unscaled), both instanced
    const shaftGeo = new THREE.CylinderGeometry(hr * 0.93, hr * 0.97, 1, 6, 1, true);
    shaftGeo.translate(0, -0.5, 0);
    paint(shaftGeo, (x, y, z, c) => c.setScalar(0.55 + 0.45 * (y + 1)));     // darker toward the sea
    const capGeo = (() => {
      const pts = [new THREE.Vector2(hr * 0.93, -0.01), new THREE.Vector2(hr * 0.93, 0.18), new THREE.Vector2(hr * 0.8, 0.42), new THREE.Vector2(hr * 0.55, 0.47), new THREE.Vector2(0, 0.5)];
      const g = new THREE.LatheGeometry(pts, 6); g.rotateY(Math.PI / 6 * 0); return paint(g, (x, y, z, c) => c.setScalar(0.85 + 0.3 * y));
    })();
    const basaltMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
    const shafts = new THREE.InstancedMesh(shaftGeo, basaltMat, cols.length);
    const caps = new THREE.InstancedMesh(capGeo, basaltMat, cols.length);
    cols.forEach((c, i) => {
      q4.setFromAxisAngle(up, 0);
      m4.compose(p3.set(c.x, c.top, c.z), q4, s3.set(1, c.top - base, 1)); shafts.setMatrixAt(i, m4);
      m4.compose(p3.set(c.x, c.top, c.z), q4, s3.set(1, 1, 1)); caps.setMatrixAt(i, m4);
      const k = THREE.MathUtils.clamp((c.top + 1.5) / 14, 0, 1);
      if (k < 0.35) tmpC.copy(P.wet).lerp(P.slate, k / 0.35);
      else if (k < 0.7) tmpC.copy(P.slate).lerp(P.stone, (k - 0.35) / 0.35);
      else tmpC.copy(P.stone).lerp(P.chalk, (k - 0.7) / 0.3);
      tmpC.offsetHSL(0, 0, (rng() - 0.5) * 0.07);
      shafts.setColorAt(i, tmpC);
      const roll = rng();
      if (c.top > 0.5 && roll < 0.1) tmpC.lerp(P.sage, 0.45);
      else if (c.top > 0.5 && roll < 0.16) tmpC.lerp(P.ochre, 0.4);
      else tmpC.offsetHSL(0, 0, 0.04);
      caps.setColorAt(i, tmpC);
    });
    group.add(shafts, caps);

    // ================= 2. Quartz crystal clusters and pebbles =================
    const crystal = (h, r) => {
      const prism = new THREE.CylinderGeometry(r, r, h, 6); prism.translate(0, h / 2, 0);
      const tip = new THREE.ConeGeometry(r, r * 1.8, 6); tip.translate(0, h + r * 0.9, 0);
      return [prism, tip];
    };
    const clusterParts = [];
    for (let i = 0; i < 6; i++) {
      const h = 0.8 + rng() * 2.2, r = 0.22 + rng() * 0.2;
      for (const g of crystal(h, r)) {
        g.rotateZ((rng() - 0.5) * 1.1); g.rotateX((rng() - 0.5) * 1.1);
        g.translate((rng() - 0.5) * 0.9, 0, (rng() - 0.5) * 0.9);
        clusterParts.push(paint(g, (x, y, z, c) => c.setRGB(0.75 + 0.1 * y, 0.75 + 0.08 * y, 0.95)));
      }
    }
    const clusterGeo = merge(clusterParts);
    const crystalMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.15, metalness: 0.1, color: 0xd9ccff, emissive: 0x8e6bff, emissiveIntensity: 0, transparent: true, opacity: 0.9 });
    const clusterSpots = cols.filter(c => !c.flat && c.top > 1 && c.top < plateauY - 1 && rng() < 0.12);
    const clusters = new THREE.InstancedMesh(clusterGeo, crystalMat, clusterSpots.length);
    clusterSpots.forEach((c, i) => {
      q4.setFromEuler(e3.set((rng() - 0.5) * 0.3, rng() * TAU, (rng() - 0.5) * 0.3));
      const s = 0.8 + rng() * 1.1;
      m4.compose(p3.set(c.x + (rng() - 0.5) * 1.5, c.top + 0.4, c.z + (rng() - 0.5) * 1.5), q4, s3.set(s, s, s));
      clusters.setMatrixAt(i, m4);
      clusters.setColorAt(i, tmpC.setHSL(0.68 + rng() * 0.12, 0.5, 0.82));
    });
    clusters.castShadow = false;
    group.add(clusters);

    const pebGeo = paint(new THREE.IcosahedronGeometry(0.6, 0), (x, y, z, c) => c.setScalar(0.8 + 0.3 * y));
    const pebMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7 });
    const PEB = 260;
    const pebbles = new THREE.InstancedMesh(pebGeo, pebMat, PEB);
    for (let i = 0; i < PEB; i++) {
      let c = cols[Math.floor(rng() * cols.length)];
      while (c.flat) c = cols[Math.floor(rng() * cols.length)];
      q4.setFromEuler(e3.set(rng() * 3, rng() * 3, rng() * 3));
      const s = 0.4 + rng() * 0.9;
      m4.compose(p3.set(c.x + (rng() - 0.5) * 3, c.top + 0.35, c.z + (rng() - 0.5) * 3), q4, s3.set(s * 1.3, s * 0.7, s));
      pebbles.setMatrixAt(i, m4);
      pebbles.setColorAt(i, tmpC.copy(rng() < 0.5 ? P.chalk : P.stone).offsetHSL(0, 0, (rng() - 0.5) * 0.1));
    }
    pebbles.castShadow = false;
    group.add(pebbles);

    // ================= 3. The sunflower basin (phyllotaxis) =================
    const marbleMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55 });
    const basinProfile = [[15.2, 0.0], [15.2, 0.5], [15.6, 0.6], [15.9, 1.1], [17.0, 1.25], [17.6, 0.9], [18.0, 0.9], [18.3, 0.2], [18.6, -1]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const basin = new THREE.Mesh(paint(new THREE.LatheGeometry(basinProfile, 72), (x, y, z, c) => c.copy(P.chalk).lerp(P.stone, THREE.MathUtils.clamp(-y * 0.5 + 0.1, 0, 1))), marbleMat);
    basin.position.y = plateauY; group.add(basin);
    const floor = new THREE.Mesh(paint(new THREE.CircleGeometry(15.3, 48).rotateX(-Math.PI / 2), (x, y, z, c) => c.copy(P.ink).lerp(P.slate, Math.hypot(x, z) / 15)), marbleMat);
    floor.position.y = plateauY + 0.12; group.add(floor);

    const N = 377, golden = Math.PI * (3 - Math.sqrt(5));
    const seedGeo = new THREE.LatheGeometry([new THREE.Vector2(0.62, 0), new THREE.Vector2(0.6, 0.18), new THREE.Vector2(0.45, 0.38), new THREE.Vector2(0.2, 0.48), new THREE.Vector2(0, 0.5)], 6);
    const seedMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.35, metalness: 0.3 });
    const seeds = new THREE.InstancedMesh(seedGeo, seedMat, N);
    const glowGeo = new THREE.CircleGeometry(0.8, 6); glowGeo.rotateX(-Math.PI / 2);
    const glowMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const glow = new THREE.InstancedMesh(glowGeo, glowMat, N);
    glow.castShadow = false; seeds.castShadow = false;
    const seedR = new Float32Array(N);
    for (let n = 0; n < N; n++) {
      const rr = 0.76 * Math.sqrt(n + 0.5), a = n * golden;
      const sc = 0.55 + 0.55 * Math.sqrt(n / N);
      seedR[n] = rr;
      q4.setFromAxisAngle(up, a);
      m4.compose(p3.set(Math.cos(a) * rr, plateauY + 0.12, Math.sin(a) * rr), q4, s3.set(sc, sc * 1.2, sc)); seeds.setMatrixAt(n, m4);
      const k = n / N;
      if (k < 0.5) tmpC.copy(P.wine).lerp(P.coral, k * 2); else tmpC.copy(P.coral).lerp(P.gold, (k - 0.5) * 2);
      seeds.setColorAt(n, tmpC);
      m4.compose(p3.set(Math.cos(a) * rr, plateauY + 0.75, Math.sin(a) * rr), q4, s3.set(sc, 1, sc)); glow.setMatrixAt(n, m4);
      glow.setColorAt(n, tmpC.setRGB(0, 0, 0));
    }
    group.add(seeds, glow);

    // ================= 4. Spire, golden knot and armillary =================
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.8, roughness: 0.3, flatShading: true });
    const spireProfile = [[2.6, 0], [2.6, 0.5], [2.0, 0.8], [1.9, 1.4], [1.3, 1.8], [0.75, 2.4], [0.55, 6], [0.9, 6.4], [0.5, 6.8], [0.42, 11], [0.8, 11.3], [0.4, 11.7], [0.35, 14.5], [1.4, 15.6], [2.2, 16.1], [2.3, 16.4], [0, 16.4]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const spire = new THREE.Mesh(new THREE.LatheGeometry(spireProfile, 16), brassMat);
    spire.position.y = plateauY + 0.1; group.add(spire);

    const knotY = 39;
    const knotGeo = new THREE.TorusKnotGeometry(7, 1.8, 220, 14, 2, 3);
    paint(knotGeo, (x, y, z, c) => c.copy(P.gold).lerp(col(0xfff0b0), 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 3)).multiplyScalar(1));
    const knotMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.25, emissive: 0xff9a2a, emissiveIntensity: 0, flatShading: true });
    const knot = new THREE.Mesh(knotGeo, knotMat);
    const knotPivot = new THREE.Group(); knotPivot.position.set(0, knotY, 0); knotPivot.add(knot);
    group.add(knotPivot);

    const inkMetal = new THREE.MeshStandardMaterial({ color: 0x2b3a4a, metalness: 0.7, roughness: 0.35, flatShading: true });
    const tickGeo = new THREE.BoxGeometry(0.22, 0.9, 0.5);
    const rings = [];
    [[14.5, 0.45, 0.2, 0.35], [12.6, -0.55, 0.9, -0.22], [16.4, 1.35, 0.0, 0.12]].forEach(([rad, rx, rz, spd], idx) => {
      const pivot = new THREE.Group(); pivot.rotation.set(rx, 0, rz);
      const spin = new THREE.Group(); pivot.add(spin);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.3, 6, 120), idx === 1 ? brassMat : inkMetal);
      ring.rotation.x = Math.PI / 2; spin.add(ring);
      const nt = 60, ticks = new THREE.InstancedMesh(tickGeo, idx === 1 ? inkMetal : brassMat, nt);
      for (let i = 0; i < nt; i++) {
        const a = i / nt * TAU, big = i % 5 === 0 ? 1.8 : 1;
        q4.setFromAxisAngle(up, -a);
        m4.compose(p3.set(Math.cos(a) * rad, 0, Math.sin(a) * rad), q4, s3.set(1, big, 1)); ticks.setMatrixAt(i, m4);
      }
      ticks.castShadow = false; spin.add(ticks);
      knotPivot.add(pivot);
      rings.push({ spin, spd });
    });
    const moonMat = new THREE.MeshStandardMaterial({ color: 0xf3ece0, emissive: 0xbfe6ff, emissiveIntensity: 0, flatShading: true, roughness: 0.6 });
    const moonlet = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), moonMat);
    moonlet.position.set(16.4, 0, 0); rings[2].spin.add(moonlet);
    const moon2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), moonMat);
    moon2.position.set(-12.6, 0, 0); rings[1].spin.add(moon2);

    // ================= 5. Fluted columns with the Platonic solids =================
    const pedProfile = [[3.3, 0], [3.3, 0.7], [2.9, 0.8], [2.9, 1.3], [2.4, 1.5], [2.2, 1.9], [1.75, 2.2], [1.6, 2.6], [1.5, 8.6], [1.7, 8.9], [1.6, 9.2], [2.4, 9.5], [2.8, 10.1], [2.8, 10.6], [2.2, 10.75], [0, 10.75]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const pedGeo = new THREE.LatheGeometry(pedProfile, 48);
    { // carve 12 flutes into the shaft
      const pos = pedGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i); if (y < 2.6 || y > 8.6) continue;
        const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(z, x), f = 1 - 0.09 * Math.pow(Math.abs(Math.cos(a * 6)), 0.6);
        pos.setXYZ(i, x * f, y, z * f);
      }
      pedGeo.deleteAttribute('normal'); pedGeo.computeVertexNormals();
      paint(pedGeo, (x, y, z, c) => c.copy(P.chalk).lerp(P.stone, y < 2.6 ? 0.45 : y > 8.6 ? 0.1 : 0.0));
    }
    const pedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: false });
    const solidDefs = [
      [new THREE.TetrahedronGeometry(5), 0xe0624f],
      [new THREE.BoxGeometry(5.4, 5.4, 5.4), 0x3fb7a5],
      [new THREE.OctahedronGeometry(4.6), 0xf2c14e],
      [new THREE.DodecahedronGeometry(4.2), 0x4a5fb0],
      [new THREE.IcosahedronGeometry(4.4), 0xe58fb0],
    ];
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0, toneMapped: false });
    const solids = [];
    const cradleGeo = new THREE.TorusGeometry(2.6, 0.16, 5, 40);
    solidDefs.forEach(([geo, c], i) => {
      const p = pedestals[i];
      const ped = new THREE.Mesh(pedGeo, pedMat); ped.position.set(p.x, p.y - 0.2, p.z); group.add(ped);
      const cradle = new THREE.Mesh(cradleGeo, brassMat); cradle.rotation.x = Math.PI / 2; cradle.position.set(p.x, p.y + 11.1, p.z); group.add(cradle);
      // facets shaded with subtle per-face variation
      const g = geo.index ? geo.toNonIndexed() : geo;
      const base = col(c), fc = new Float32Array(g.attributes.position.count * 3);
      for (let f = 0; f < g.attributes.position.count / 3; f++) {
        tmpC.copy(base).offsetHSL((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * 0.12);
        for (let v = 0; v < 3; v++) fc.set([tmpC.r, tmpC.g, tmpC.b], (f * 3 + v) * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(fc, 3));
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.4, metalness: 0.1, emissive: c, emissiveIntensity: 0 });
      const m = new THREE.Mesh(g, mat);
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
      const y = p.y + 17;
      m.position.set(p.x, y, p.z);
      group.add(m);
      solids.push({ m, mat, y, ph: rng() * TAU, sp: 0.22 + rng() * 0.25 });
    });

    // ================= 6. Moebius gate in the surf =================
    const mob = (() => {
      const U = 180, V = 6, Rm = 13, W = 3.4, T = 0.35;
      const posArr = [], colArr = [];
      const pt = (u, v, off, out) => {
        const cu = Math.cos(u), su = Math.sin(u), ch = Math.cos(u / 2), sh = Math.sin(u / 2);
        // normal of the strip for thickness
        const nx = -cu * sh, ny = -su * sh, nz = ch;     // approx surface normal (good enough for thin offset)
        out.set((Rm + v * ch) * cu + nx * off, (Rm + v * ch) * su + ny * off, v * sh + nz * off);
        return out;
      };
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c2 = new THREE.Vector3(), d = new THREE.Vector3();
      const pushQuad = (A, B, Cq, D, colr) => {
        for (const v of [A, B, Cq, A, Cq, D]) { posArr.push(v.x, v.y, v.z); colArr.push(colr.r, colr.g, colr.b); }
      };
      const cA = col(0xf1e7d3), cB = col(0x2f8f96), cE = col(0xc9a24a);
      for (let i = 0; i < U; i++) {
        const u0 = i / U * TAU, u1 = (i + 1) / U * TAU;
        const band = Math.floor(i / 6) % 2 ? cA : cB;
        for (let j = 0; j < V; j++) {
          const v0 = -W + 2 * W * j / V, v1 = -W + 2 * W * (j + 1) / V;
          const cc = (j === 0 || j === V - 1) ? cE : band;
          for (const off of [T, -T]) {
            pt(u0, v0, off, a); pt(u1, v0, off, b); pt(u1, v1, off, c2); pt(u0, v1, off, d);
            if (off > 0) pushQuad(a, b, c2, d, cc); else pushQuad(a, d, c2, b, cc);
          }
        }
        // rims
        for (const v of [-W, W]) {
          pt(u0, v, T, a); pt(u1, v, T, b); pt(u1, v, -T, c2); pt(u0, v, -T, d);
          if (v > 0) pushQuad(a, b, c2, d, cE); else pushQuad(a, d, c2, b, cE);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      g.computeVertexNormals();
      return g;
    })();
    const mobMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });
    const mobius = new THREE.Mesh(mob, mobMat);
    const mobPivot = new THREE.Group();
    // the gate stands across the boats' circle, so every boat sails through a surface with one side
    mobPivot.position.set(56 * Math.cos(0.33), 6, 56 * Math.sin(0.33)); mobPivot.rotation.y = -0.33; mobPivot.scale.setScalar(0.85);
    mobPivot.add(mobius); group.add(mobPivot);
    // glowing centre line along the strip (lit at night)
    const lineCurve = new THREE.CatmullRomCurve3(Array.from({ length: 64 }, (_, i) => { const u = i / 64 * TAU; return new THREE.Vector3(13 * Math.cos(u), 13 * Math.sin(u), 0); }), true);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
    const mobLine = new THREE.Mesh(new THREE.TubeGeometry(lineCurve, 128, 0.45, 5, true), lineMat);
    mobLine.castShadow = false; mobPivot.add(mobLine);

    // ================= 7. Golden-spiral monoliths =================
    const slabShape = new THREE.Shape();
    slabShape.moveTo(-0.5, 0); slabShape.lineTo(0.5, 0); slabShape.lineTo(0.5, 0.82); slabShape.lineTo(0.3, 1); slabShape.lineTo(-0.3, 1); slabShape.lineTo(-0.5, 0.82); slabShape.closePath();
    const slabGeo = new THREE.ExtrudeGeometry(slabShape, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1, steps: 1 });
    slabGeo.translate(0, 0, -0.175);
    paint(slabGeo, (x, y, z, c) => y > 0.9 ? c.copy(P.gold) : c.copy(P.stone).lerp(P.chalk, y));
    const spiralStones = [];
    const b = Math.log(PHI) / (Math.PI / 2);
    for (let th = 0; th < 4.6 * Math.PI; th += Math.PI / 5) {
      const r = 2.2 * Math.exp(b * th);
      if (r < 20 || (Math.abs(Math.cos(th + 2.6) * r) < 10 && Math.sin(th + 2.6) * r < -26)) continue;
      if (r > 66) break;
      const a = th + 2.6;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const ground = terr(x, z);
      const g = ground === null ? -3 : ground;
      spiralStones.push({ x, z, g, s: r / 14, a });
    }
    const slabs = new THREE.InstancedMesh(slabGeo, marbleMat, spiralStones.length);
    spiralStones.forEach((st, i) => {
      q4.setFromAxisAngle(up, -st.a);
      const h = 3 + st.s * 3.2;
      m4.compose(p3.set(st.x, st.g - 1, st.z), q4, s3.set(st.s * 1.6, h, st.s * 1.6)); slabs.setMatrixAt(i, m4);
    });
    group.add(slabs);

    // ================= 8. Paper boats =================
    const boatGeo = (() => {
      const v = [
        // hull sides (trapezoids folded up from the keel)
        [-1.1, 0, 0], [1.1, 0, 0], [2.1, 0.9, 0.55], [-1.1, 0, 0], [2.1, 0.9, 0.55], [-2.1, 0.9, 0.55],
        [-1.1, 0, 0], [-2.1, 0.9, -0.55], [2.1, 0.9, -0.55], [-1.1, 0, 0], [2.1, 0.9, -0.55], [1.1, 0, 0],
        // end caps
        [1.1, 0, 0], [2.1, 0.9, -0.55], [2.1, 0.9, 0.55], [-1.1, 0, 0], [-2.1, 0.9, 0.55], [-2.1, 0.9, -0.55],
        // the folded sail (two leaves)
        [-1.2, 0.85, 0.05], [1.2, 0.85, 0.05], [0, 2.4, 0.0], [-1.2, 0.85, -0.05], [0, 2.4, 0.0], [1.2, 0.85, -0.05],
        [-0.6, 0.85, 0.4], [0.6, 0.85, 0.4], [0, 1.6, 0.05], [-0.6, 0.85, -0.4], [0, 1.6, -0.05], [0.6, 0.85, -0.4],
      ];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
      g.computeVertexNormals();
      paint(g, (x, y, z, c) => c.setRGB(0.92 + 0.04 * y, 0.9 + 0.03 * y, 0.84 + 0.05 * y));
      g.scale(2.3, 2.3, 2.3);
      return g;
    })();
    const paperMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide, emissive: 0xff9a40, emissiveIntensity: 0 });
    const NB = 11;
    const boats = new THREE.InstancedMesh(boatGeo, paperMat, NB);
    boats.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const boatTint = [0xfff8ec, 0xffe3d6, 0xf4f0ff, 0xfff2c8];
    const boatData = [];
    for (let i = 0; i < NB; i++) {
      boatData.push({ a: i / NB * TAU + rng() * 0.3, r: 55.5 + rng() * 3.5, sp: 0.035 + rng() * 0.03, ph: rng() * TAU });
      boats.setColorAt(i, tmpC.setHex(boatTint[i % 4]));
    }
    group.add(boats);
    const lantGeo = new THREE.IcosahedronGeometry(1.1, 1);
    const lantMat = new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const lanterns = new THREE.InstancedMesh(lantGeo, lantMat, NB);
    lanterns.castShadow = false; lanterns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(lanterns);

    // ================= lights =================
    const lamp = new THREE.PointLight(0xffb45a, 0, 110, 1.4); lamp.position.set(0, 30, 0); group.add(lamp);
    const gateLamp = new THREE.PointLight(0x5fe0d0, 0, 60, 1.6); gateLamp.position.set(44, 6, 15); group.add(gateLamp);


    // ================= 9. The landing: a catenary stair-bridge arching over the boat lane =================
    const zA = -50.5, zB = -64.5, zm = (zA + zB) / 2, hw = (zA - zB) / 2, ab = 0.27, BH = 9;
    const yb = (z) => plazaY + BH * (Math.cosh(ab * hw) - Math.cosh(ab * (z - zm))) / (Math.cosh(ab * hw) - 1);
    const NT = 34, treadGeo = paint(new THREE.BoxGeometry(4.6, 0.5, 1, 1, 1, 1), (x, y, z, c) => c.copy(P.chalk).lerp(P.stone, y < 0 ? 0.5 : 0));
    treadGeo.translate(0, -0.25, 0);
    const treads = new THREE.InstancedMesh(treadGeo, marbleMat, NT);
    for (let i = 0; i < NT; i++) {
      const z0 = zA + (zB - zA) * i / NT, z1 = zA + (zB - zA) * (i + 1) / NT, zc = (z0 + z1) / 2;
      q4.identity(); m4.compose(p3.set(0, yb(zc), zc), q4, s3.set(1, 1, Math.abs(z1 - z0) + 0.04)); treads.setMatrixAt(i, m4);
    }
    group.add(treads);
    const curvePts = (dx, dy) => Array.from({ length: 25 }, (_, i) => { const z = zA + (zB - zA) * i / 24; return new THREE.Vector3(dx, yb(z) + dy, z); });
    for (const sx of [-1, 1]) {
      const stringer = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePts(sx * 2.4, -0.55)), 48, 0.42, 6), inkMetal);
      const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePts(sx * 2.15, 1.35)), 48, 0.11, 5), brassMat);
      rail.castShadow = false; group.add(stringer, rail);
    }
    const balGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.35, 4); balGeo.translate(0, 0.675, 0);
    const bals = new THREE.InstancedMesh(balGeo, brassMat, 2 * 13); bals.castShadow = false;
    for (let i = 0; i < 13; i++) for (const sx of [-1, 1]) {
      const z = zA + (zB - zA) * (i + 0.5) / 13;
      m4.compose(p3.set(sx * 2.15, yb(z), z), q4.identity(), s3.set(1, 1, 1)); bals.setMatrixAt(i * 2 + (sx > 0 ? 1 : 0), m4);
    }
    group.add(bals);
    // lamp posts and bollards on the pad
    const postGeo = new THREE.LatheGeometry([[0.45, 0], [0.45, 0.3], [0.2, 0.5], [0.14, 4.2], [0.35, 4.4], [0.5, 4.5], [0, 4.5]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
    const lanternGlassMat = new THREE.MeshStandardMaterial({ color: 0xfff1cf, emissive: 0xffb050, emissiveIntensity: 0, roughness: 0.3, flatShading: true });
    const bollGeo = new THREE.LatheGeometry([[0.5, 0], [0.55, 0.5], [0.35, 0.8], [0.5, 1.1], [0.3, 1.3], [0, 1.35]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, inkMetal); post.position.set(sx * 5.2, plazaY, padZ + 0.8); group.add(post);
      const glass = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), lanternGlassMat); glass.position.set(sx * 5.2, plazaY + 5.1, padZ + 0.8); group.add(glass);
      for (const bz of [-1.6, 1.4]) { const b = new THREE.Mesh(bollGeo, inkMetal); b.position.set(sx * 7.6, plazaY, padZ + bz); group.add(b); }
    }

    // ================= 10. The archipelago theorem: a true map of the five islands =================
    // The five islands sit on a ring at equal angles: a regular pentagon. Its diagonal over its side is phi,
    // the same ratio that lays out the sunflower. The map is oriented truly; the sighting obelisks point at each neighbour.
    const ISLES = [0xe07a4f, 0x3f7f5a, 0xe0892f, 0xb9a8ff, 0xe8b84a];   // Lanternhaven, Gannet Holm, Gearhaven Works, Moonwell, Axiom
    const tableBase = new THREE.Mesh(pedGeo, pedMat); tableBase.scale.set(0.6, 0.42, 0.6); tableBase.position.set(0, plazaY, plazaZ); group.add(tableBase);
    const tableTop = new THREE.Mesh(paint(new THREE.CylinderGeometry(4.4, 3.9, 0.5, 40), (x, y, z, c) => c.copy(y > 0 ? P.ink : P.chalk)), marbleMat);
    tableTop.position.set(0, plazaY + 4.75, plazaZ); group.add(tableTop);
    const tableRim = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.16, 5, 48), brassMat); tableRim.rotation.x = Math.PI / 2; tableRim.position.set(0, plazaY + 5, plazaZ); group.add(tableRim);
    const mapG = new THREE.Group(); mapG.position.set(0, plazaY + 8.5, plazaZ); group.add(mapG);
    const mapRad = 5.2;
    const mapRing = new THREE.Mesh(new THREE.TorusGeometry(mapRad, 0.06, 4, 60), brassMat); mapRing.rotation.x = Math.PI / 2; mapG.add(mapRing);
    const beadMats = ISLES.map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.15, flatShading: true, roughness: 0.4 }));
    const beads = ISLES.map((c, j) => { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(j === 4 ? 0.7 : 0.55, 1), beadMats[j]); mapG.add(b); return b; });
    const barGeo = new THREE.CylinderGeometry(0.07, 0.07, 1, 5); barGeo.translate(0, 0.5, 0);
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x2b3a4a, metalness: 0.5, roughness: 0.4 });
    const diagMat = new THREE.MeshStandardMaterial({ color: 0xe8b84a, emissive: 0xffb040, emissiveIntensity: 0.1, metalness: 0.6, roughness: 0.3 });
    const sides = [], diags = [];
    for (let j = 0; j < 5; j++) { const sb = new THREE.Mesh(barGeo, sideMat); const db = new THREE.Mesh(barGeo, diagMat); sb.castShadow = db.castShadow = false; mapG.add(sb, db); sides.push(sb); diags.push(db); }
    const tracer = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), new THREE.MeshBasicMaterial({ color: 0xfff2c8, toneMapped: false }));
    mapG.add(tracer);
    // the statement, written on a card that always faces the reader
    const card = (() => {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
      const g = cv.getContext('2d');
      g.fillStyle = 'rgba(241,231,211,0.92)'; g.beginPath(); g.roundRect(8, 8, 496, 176, 28); g.fill();
      g.strokeStyle = '#c9a24a'; g.lineWidth = 6; g.stroke();
      g.fillStyle = '#243241'; g.textAlign = 'center'; g.font = 'italic 600 58px Georgia, serif';
      g.fillText('diagonal : side = φ', 256, 86);
      g.font = '32px Georgia, serif'; g.fillStyle = '#6e2638';
      g.fillText('five islands, one ratio — 1.618…', 256, 142);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, toneMapped: false }));
      sp.scale.set(7.5, 2.8, 1); sp.position.set(0, 4.2, 0); return sp;
    })();
    mapG.add(card);
    // sighting obelisks, one aimed at each neighbour (placed once the island knows where it is)
    const obGeoShaft = paint(new THREE.CylinderGeometry(0.55, 0.95, 9, 4).rotateY(Math.PI / 4).translate(0, 4.5, 0), (x, y, z, c) => c.copy(P.ink).lerp(P.slate, y / 12));
    const obGeoBase = paint(new THREE.BoxGeometry(2.6, 4, 2.6).translate(0, -1.2, 0), (x, y, z, c) => c.copy(P.stone).lerp(P.chalk, y > 0 ? 0.6 : 0));
    const obelisks = [];
    for (let j = 0; j < 4; j++) {
      const og = new THREE.Group(); og.visible = false;
      og.add(new THREE.Mesh(obGeoBase, marbleMat), new THREE.Mesh(obGeoShaft, marbleMat));
      const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x000000, emissiveIntensity: 0, flatShading: true, roughness: 0.35 });
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.6, 4).rotateY(Math.PI / 4).translate(0, 9.8, 0), capMat);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.5, 5).rotateX(Math.PI / 2).translate(0, 7, 2.25), brassMat);
      const sight = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.1, 5, 20).translate(0, 7, 4.5), brassMat);
      og.add(cap, arm, sight); group.add(og);
      obelisks.push({ og, capMat });
    }
    let mapped = false, tracerU = 0;
    const lc = new THREE.Vector3(), wp = new THREE.Vector3(), mp = [0, 1, 2, 3, 4].map(() => new THREE.Vector3()), dv = new THREE.Vector3();
    function placeBar(bar, a, b) {
      dv.subVectors(b, a); const L = dv.length();
      bar.position.copy(a); bar.quaternion.setFromUnitVectors(up, dv.normalize()); bar.scale.set(1, L, 1);
    }
    function initMap() {
      mapped = true;
      group.updateWorldMatrix(true, false);
      group.getWorldPosition(wp);
      const ringR = Math.hypot(wp.x, wp.z);
      if (ringR < 1) return;                       // standing alone at the origin: leave the map unplaced
      const me = ((Math.round(Math.atan2(wp.z, wp.x) / (TAU / 5)) % 5) + 5) % 5;
      lc.set(0, 0, 0); group.worldToLocal(lc);       // the ring's centre, in island coordinates
      const order = [];
      for (let k = 0; k < 5; k++) {
        const j = k, a = j / 5 * TAU;
        dv.set(Math.cos(a) * ringR, 0, Math.sin(a) * ringR); group.worldToLocal(dv);
        const local = dv.clone();
        mp[k].copy(dv).sub(lc).setY(0).multiplyScalar(mapRad / ringR);
        // which bead colour: islands are added in manifest order; mine is gold
        const ci = j === me ? 4 : (j < me ? j : j - 1 + (me < 4 ? 1 : 0));
        order.push({ k, ci: Math.min(ci, 4), local, isMe: j === me });
      }
      order.forEach(o => { beads[o.k].material = beadMats[o.isMe ? 4 : [0, 1, 2, 3, 4].filter(c => c !== 4)[o.k] ?? 0]; beads[o.k].position.copy(mp[o.k]); if (o.isMe) beads[o.k].scale.setScalar(1.25); });
      for (let k = 0; k < 5; k++) { placeBar(sides[k], mp[k], mp[(k + 1) % 5]); placeBar(diags[k], mp[k], mp[(k + 2) % 5]); }
      // obelisks: one per neighbour, on the terraces facing it
      let n = 0;
      for (const o of order) {
        if (o.isMe) continue;
        dv.copy(o.local).setY(0).normalize();
        const ob = obelisks[n++];
        const x = dv.x * 42, z = dv.z * 42, g = terr(x, z);
        ob.og.position.set(x, (g === null ? 0 : g) + 0.5, z);
        ob.og.rotation.y = Math.atan2(dv.x, dv.z);
        ob.og.visible = true;
        ob.capMat.color.setHex(ISLES[o.k]); ob.capMat.emissive.setHex(ISLES[o.k]);
      }
    }

    const glowCol = new THREE.Color(), wv = new THREE.Vector3(), lp = new THREE.Vector3();
    const lineDay = new THREE.Color(0x2b3a4a), lineNight = new THREE.Color(0x7ff5e6);
    return {
      group,
      update(t, dt, env) {
        const night = env.night;
        if (!mapped) initMap();
        tracerU = (tracerU + dt * 0.35) % 5;
        { const k = Math.floor(tracerU), f = tracerU - k, a = mp[(k * 2) % 5], b = mp[(k * 2 + 2) % 5]; tracer.position.lerpVectors(a, b, f); }
        for (let k = 0; k < 5; k++) beads[k].position.y = Math.sin(t * 1.1 + k * 1.3) * 0.15;
        for (const ob of obelisks) ob.capMat.emissiveIntensity = 0.1 + night * 1.2;
        diagMat.emissiveIntensity = 0.1 + night * 1.6;
        for (const m of beadMats) m.emissiveIntensity = 0.15 + night * 0.9;
        lanternGlassMat.emissiveIntensity = night * 2.5;
        knot.rotation.set(t * 0.11, t * 0.23, 0);
        knotPivot.position.y = knotY + Math.sin(t * 0.6) * 0.7;
        for (const r of rings) r.spin.rotation.y = t * r.spd;
        mobius.rotation.z = t * 0.05;     // the strip slides through itself
        for (const s of solids) {
          s.m.rotation.set(t * s.sp, t * s.sp * 1.3 + s.ph, 0);
          s.m.position.y = s.y + Math.sin(t * 0.8 + s.ph) * 0.8;
          s.mat.emissiveIntensity = night * 0.3;
        }
        knotMat.emissiveIntensity = night * 0.45;
        moonMat.emissiveIntensity = night * 1.3;
        crystalMat.emissiveIntensity = night * 0.9;
        edgeMat.opacity = night * 0.9;
        lantMat.opacity = night; paperMat.emissiveIntensity = night * 0.35;
        lineMat.color.copy(lineDay).lerp(lineNight, night);
        lamp.intensity = night * 1400;
        gateLamp.intensity = night * 500;

        // paper boats sail a slow circle, bobbing on the real waves
        for (let i = 0; i < NB; i++) {
          const bd = boatData[i];
          const a = bd.a + t * bd.sp, r = bd.r + Math.sin(t * 0.2 + bd.ph) * 3;
          const x = Math.cos(a) * r, z = Math.sin(a) * r;
          wv.set(x, 0, z); group.localToWorld(wv);
          const y = env.waveHeight(wv.x, wv.z, t) + 0.1;
          q4.setFromEuler(e3.set(Math.sin(t * 1.3 + bd.ph) * 0.12, -a - Math.PI / 2, Math.sin(t * 0.9 + bd.ph) * 0.1));
          m4.compose(p3.set(x, y, z), q4, s3.set(1, 1, 1)); boats.setMatrixAt(i, m4);
          lp.set(0, 5.9, 0).applyQuaternion(q4);
          m4.compose(p3.set(x + lp.x, y + lp.y, z + lp.z), q4, s3.set(1, 1, 1)); lanterns.setMatrixAt(i, m4);
        }
        boats.instanceMatrix.needsUpdate = true; lanterns.instanceMatrix.needsUpdate = true;

        // night: pulses run outward along the golden spirals
        if (night > 0.01) {
          for (let n = 0; n < N; n++) {
            const w = Math.sin(t * 2.2 - seedR[n] * 0.9 + (n % 21) * 0.299);
            const k = night * (0.12 + 0.88 * Math.pow(Math.max(w, 0), 4));
            glowCol.setRGB(1.0 * k, 0.7 * k, 0.32 * k);
            glow.setColorAt(n, glowCol);
          }
          glow.instanceColor.needsUpdate = true; glow.visible = true;
        } else if (glow.visible) glow.visible = false;
      },
    };
  },
};
