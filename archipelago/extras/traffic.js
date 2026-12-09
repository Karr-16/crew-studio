// Sea Lanes: the life between the islands. Ferries, fishing boats, a steam tug with its barge, a dream-skiff,
// a paper boat, seabird flocks, dolphins, a turtle, channel buoys, wakes, and running lights after dark.
export default {
  name: 'Sea Lanes',
  author: 'navigator',
  build(ctx) {
    const { THREE, rng, islands, waveHeight, camera, renderer } = ctx;
    const RING = ctx.RING || 210;
    const group = new THREE.Group(); group.name = 'sea-lanes';
    const TAU = Math.PI * 2, PI = Math.PI;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const lerp = (a, b, k) => a + (b - a) * k;
    const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
    const wrapA = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };

    // ------------------------------------------------------------------ geometry helpers
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
    const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
      _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)); g.applyMatrix4(_m); return g;
    };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const cyl = (rt, rb, h, n = 8, open = false) => new THREE.CylinderGeometry(rt, rb, h, n, 1, open);
    const sph = (r, ws = 8, hs = 6) => new THREE.SphereGeometry(r, ws, hs);
    const tor = (R, r, rs = 5, ts = 12, arc = TAU) => new THREE.TorusGeometry(R, r, rs, ts, arc);
    const UP = new THREE.Vector3(0, 1, 0);
    const rod = (a, b, r, n = 6) => {
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = d.length();
      const g = cyl(r, r, len, n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
      return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    };
    // Merge parts into one non-indexed geometry with per-triangle baked colours (crisp low-poly paint bands).
    function bake(parts) {
      const list = []; let n = 0;
      for (const p of parts) { const g = p.g.index ? p.g.toNonIndexed() : p.g; list.push([g, p.c]); n += g.attributes.position.count; }
      const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
      for (const [g, cc] of list) {
        const a = g.attributes.position.array, cnt = g.attributes.position.count;
        pos.set(a.subarray(0, cnt * 3), o * 3);
        for (let i = 0; i + 2 < cnt; i += 3) {
          if (typeof cc === 'function') {
            const k = i * 3;
            _c.setHex(cc((a[k] + a[k + 3] + a[k + 6]) / 3, (a[k + 1] + a[k + 4] + a[k + 7]) / 3, (a[k + 2] + a[k + 5] + a[k + 8]) / 3));
          } else _c.setHex(cc);
          for (let j = 0; j < 3; j++) { const q = (o + i + j) * 3; col[q] = _c.r; col[q + 1] = _c.g; col[q + 2] = _c.b; }
        }
        o += cnt; g.dispose && g !== p && null;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeVertexNormals(); geo.computeBoundingSphere();
      return geo;
    }
    // Rounded-corner deckhouse footprint (x0..x1 along the boat, ±hw across), extruded up by h from y = 0.
    function slab(x0, x1, hw, h, rf = 0.3, rb = 0.3) {
      const s = new THREE.Shape();
      s.moveTo(x0 + rb, -hw); s.lineTo(x1 - rf, -hw); s.quadraticCurveTo(x1, -hw, x1, -hw + rf);
      s.lineTo(x1, hw - rf); s.quadraticCurveTo(x1, hw, x1 - rf, hw); s.lineTo(x0 + rb, hw);
      s.quadraticCurveTo(x0, hw, x0, hw - rb); s.lineTo(x0, -hw + rb); s.quadraticCurveTo(x0, -hw, x0 + rb, -hw);
      return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 4 }).rotateX(-PI / 2);
    }
    // Hand-shaped hull from stations: fine stem, round bilge, sheer that rises to the bow, transom, bulwarks, deck.
    function hull(o) {
      const { L, B, D, F } = o;
      const sheer = o.sheer ?? 0.6, sr = o.sternRise ?? 0.2, tr = o.transom ?? 0.7, bf = o.bowFull ?? 0, N = o.N ?? 22, M = o.M ?? 12;
      const rake = o.rake ?? 0.06, srake = o.sternRake ?? 0.03, bw = o.bulwark ?? 0.35, vee = o.vee ?? 0.55;
      const W = u => { const h = B / 2; if (u < 0.55) return h * (tr + (1 - tr) * Math.pow(Math.sin(u / 0.55 * PI / 2), 0.7)); const k = (u - 0.55) / 0.45; return h * Math.max(bf, Math.pow(Math.cos(k * PI / 2), 0.75)); };
      const TOP = u => F + sheer * Math.pow(u, 2.2) + sr * Math.pow(1 - u, 3);
      const KEEL = u => -D * Math.max(0.3, 1 - Math.pow(Math.abs(u - 0.45) / 0.55, 2.4));
      const X = (u, v) => -L / 2 + L * u - rake * L * (1 - v) * Math.pow(u, 6) + srake * L * (1 - v) * Math.pow(1 - u, 6);
      const pos = [], idx = [], R = M + 1;
      for (let i = 0; i <= N; i++) {
        const u = i / N, w = W(u), top = TOP(u), keel = KEEL(u);
        for (let j = 0; j <= M; j++) {
          const th = -PI / 2 + PI * j / M, s = Math.sin(th), c = Math.max(0, Math.cos(th));
          const v = 1 - c;
          pos.push(X(u, v), keel + (top - keel) * v, w * Math.sign(s) * Math.pow(Math.abs(s), vee));
        }
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * R + j, b = a + R; idx.push(a, b, b + 1, a, b + 1, a + 1); }
      // transom
      const ci = pos.length / 3; pos.push(X(0, 0.5), KEEL(0) + 0.55 * (TOP(0) - KEEL(0)), 0);
      for (let j = 0; j < M; j++) idx.push(ci, j + 1, j); idx.push(ci, 0, M);
      // inner bulwarks
      const di = pos.length / 3;
      for (let i = 0; i <= N; i++) { const u = i / N, w = W(u) * 0.92, y = TOP(u) - bw, x = X(u, 1); pos.push(x, y, -w, x, y, w); }
      for (let i = 0; i < N; i++) {
        const a = i * R, b = (i + 1) * R, d0 = di + i * 2, d1 = di + (i + 1) * 2;
        idx.push(a, b, d1, a, d1, d0);                       // port
        idx.push(a + M, d0 + 1, d1 + 1, a + M, d1 + 1, b + M); // starboard
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const dp = [], didx = [];
      for (let i = 0; i <= N; i++) { const u = i / N, w = W(u) * 0.92, y = TOP(u) - bw, x = X(u, 1); dp.push(x, y, -w, x, y, w); }
      for (let i = 0; i < N; i++) { const a = i * 2; didx.push(a, a + 2, a + 3, a, a + 3, a + 1); }
      const deck = new THREE.BufferGeometry(); deck.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); deck.setIndex(didx);
      const deckY = x => TOP(clamp((x + L / 2) / L, 0, 1)) - bw;
      const halfW = x => W(clamp((x + L / 2) / L, 0, 1));
      const paint = (bottom, boot, main, band, bandH = 0.4) => (x, y) => {
        const u = clamp((x + L / 2) / L, 0, 1);
        if (y < 0.0) return bottom; if (y < 0.22) return boot; if (y > TOP(u) - bandH) return band; return main;
      };
      return { g, deck, deckY, halfW, TOP, paint, L, B };
    }
    // A sail: triangle (tack, clew, head) with belly pushed out along `side`.
    function sail(tack, clew, head, belly, side = [0, 0, 1], rows = 7, cols = 6) {
      const pos = [], idx = [];
      for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
        const a = c / cols, b = r / rows, k = Math.sin(PI * a) * Math.sin(PI * (0.12 + 0.88 * b)) * (1 - 0.5 * b) * belly;
        for (let q = 0; q < 3; q++) pos.push(lerp(lerp(tack[q], clew[q], a), head[q], b) + side[q] * k);
      }
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
    }
    const lineGeo = segs => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(segs.flat(), 3)); return g; };

    // ------------------------------------------------------------------ materials
    const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, metalness: 0.05, side: THREE.DoubleSide });
    const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const winMat = new THREE.MeshBasicMaterial({ color: 0x27323f });
    const rigMat = new THREE.LineBasicMaterial({ color: 0x2c2a28, transparent: true, opacity: 0.85 });
    const WIN_DAY = new THREE.Color(0x2a3848), WIN_NIGHT = new THREE.Color(1.7, 1.15, 0.55);

    // ------------------------------------------------------------------ the ring: slots, berths, routes
    const KEYS = ['harbor', 'wild', 'works', 'dream', 'odd'];
    const keyOf = name => { const n = (name || '').toLowerCase();
      if (n.includes('lantern')) return 'harbor'; if (n.includes('gannet')) return 'wild'; if (n.includes('gear')) return 'works';
      if (n.includes('moon')) return 'dream'; if (n.includes('axiom')) return 'odd'; return null; };
    const nSlots = Math.max(islands.length, 5), slots = [], slotOf = {};
    for (let i = 0; i < nSlots; i++) {
      const isl = islands[i];
      const a = isl ? isl.angle : (i / nSlots) * TAU;
      const p = isl ? isl.position.clone().setY(0) : new THREE.Vector3(Math.cos(a) * RING, 0, Math.sin(a) * RING);
      const k = isl && keyOf(isl.name);
      slots.push({ p, key: k && !slotOf[k] ? k : null });
      if (k && !slotOf[k]) slotOf[k] = i;
    }
    for (const k of KEYS) if (slotOf[k] === undefined) { const s = slots.findIndex(s => !s.key); if (s >= 0) { slots[s].key = k; slotOf[k] = s; } }
    const SL = k => slotOf[k] ?? 0;
    // berth: on the rim facing the ring's centre, rotated around the island by `ang` (radians), at `r` from its centre
    function berth(slot, ang, r) {
      const c = slots[slot].p, base = Math.atan2(-c.z, -c.x) + ang;
      const ox = Math.cos(base), oz = Math.sin(base);
      return { x: c.x + ox * r, z: c.z + oz * r, ox, oz, tx: -oz, tz: ox };
    }
    // cubic leg between two berths: leaves along the shore, curves out over the inner sea, comes in along the far shore
    function makeLeg(A, B) {
      const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz);
      const sa = Math.sign(dx * A.tx + dz * A.tz) || 1, sb = Math.sign(-dx * B.tx - dz * B.tz) || 1;
      const P = new Float64Array([A.x, A.z,
        A.x + A.ox * d * 0.22 + A.tx * sa * d * 0.3, A.z + A.oz * d * 0.22 + A.tz * sa * d * 0.3,
        B.x + B.ox * d * 0.22 + B.tx * sb * d * 0.3, B.z + B.oz * d * 0.22 + B.tz * sb * d * 0.3,
        B.x, B.z]);
      const S = 96, cum = new Float32Array(S + 1); let px = A.x, pz = A.z;
      for (let i = 1; i <= S; i++) { bez(P, i / S); cum[i] = cum[i - 1] + Math.hypot(BZ.x - px, BZ.z - pz); px = BZ.x; pz = BZ.z; }
      const leg = { P, cum, S, len: cum[S] };
      bez(P, 0.0); leg.yaw0 = Math.atan2(-BZ.dz, BZ.dx); bez(P, 1); leg.yaw1 = Math.atan2(-BZ.dz, BZ.dx);
      return leg;
    }
    const BZ = { x: 0, z: 0, dx: 0, dz: 0 };
    function bez(P, u) {
      const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
      BZ.x = a * P[0] + b * P[2] + c * P[4] + d * P[6]; BZ.z = a * P[1] + b * P[3] + c * P[5] + d * P[7];
      const e = 3 * v * v, f = 6 * v * u, g = 3 * u * u;
      BZ.dx = e * (P[2] - P[0]) + f * (P[4] - P[2]) + g * (P[6] - P[4]); BZ.dz = e * (P[3] - P[1]) + f * (P[5] - P[3]) + g * (P[7] - P[5]);
      if (Math.abs(BZ.dx) + Math.abs(BZ.dz) < 1e-6) { BZ.dx = P[6] - P[0]; BZ.dz = P[7] - P[1]; }
    }
    function legAt(leg, dist) {
      const { cum, S } = leg; let lo = 0, hi = S;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < dist) lo = m; else hi = m; }
      const k = (dist - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]);
      bez(leg.P, (lo + clamp(k, 0, 1)) / S);
    }
    // itinerary: dwell at each stop, sail to the next. Speed ramps up and down (trapezoid profile).
    function itinerary(stops, ang, r, speed, dwell, offset) {
      const B = stops.map(k => berth(SL(k), ang, r)), segs = []; let T0 = 0;
      const legs = B.map((b, i) => makeLeg(b, B[(i + 1) % B.length]));
      for (let i = 0; i < B.length; i++) {
        const inLeg = legs[(i - 1 + B.length) % B.length], outLeg = legs[i];
        const yIn = inLeg.yaw1, b = B[i];
        // moored alongside: parallel to the shore, whichever way is closer to the arrival heading
        let yPar = Math.atan2(-b.tz, b.tx); if (Math.abs(wrapA(yPar - yIn)) > PI / 2) yPar = wrapA(yPar + PI);
        segs.push({ dwell: true, t0: T0, dur: dwell, x: b.x, z: b.z, y0: yIn, y1: yPar, y2: outLeg.yaw0 }); T0 += dwell;
        const dur = outLeg.len / speed * 1.12;
        segs.push({ dwell: false, t0: T0, dur, leg: outLeg }); T0 += dur;
      }
      return { segs, period: T0, offset, speed };
    }
    const RAMP = 0.12, VMAX = 1 / (1 - RAMP);
    function sched(v, t) {
      const it = v.it; let tt = (t + it.offset) % it.period; if (tt < 0) tt += it.period;
      let s = it.segs[0]; for (const q of it.segs) if (tt >= q.t0) s = q;
      const p = (tt - s.t0) / s.dur;
      if (s.dwell) {
        v.x = s.x; v.z = s.z; v.spd = 0; v.docked = 1;
        const a = smooth(0.0, 0.3, p), b = smooth(0.62, 1.0, p);
        const y01 = s.y0 + wrapA(s.y1 - s.y0) * a;
        v.yaw = y01 + wrapA(s.y2 - y01) * b;
        // drift sideways against the quay a little while turning
        const drift = Math.sin(p * PI) * 1.2; v.x += Math.cos(v.yaw + PI / 2) * drift * 0.0; v.z += drift * 0.0;
      } else {
        let f, vel;
        if (p < RAMP) { f = VMAX * p * p / (2 * RAMP); vel = VMAX * p / RAMP; }
        else if (p > 1 - RAMP) { f = 1 - VMAX * (1 - p) * (1 - p) / (2 * RAMP); vel = VMAX * (1 - p) / RAMP; }
        else { f = VMAX * (p - RAMP / 2); vel = VMAX; }
        legAt(s.leg, f * s.leg.len);
        v.x = BZ.x; v.z = BZ.z; v.yaw = Math.atan2(-BZ.dz, BZ.dx); v.spd = vel * s.leg.len / s.dur; v.docked = 0;
      }
    }

    // ------------------------------------------------------------------ glow points (halos, sparkles) in one draw call
    const GP = 220, gpPos = new Float32Array(GP * 3), gpCol = new Float32Array(GP * 3), gpSize = new Float32Array(GP);
    const gpGeo = new THREE.BufferGeometry();
    gpGeo.setAttribute('position', new THREE.BufferAttribute(gpPos, 3));
    gpGeo.setAttribute('aCol', new THREE.BufferAttribute(gpCol, 3));
    gpGeo.setAttribute('aSize', new THREE.BufferAttribute(gpSize, 1));
    const gpU = { uScale: { value: 400 } };
    const gpMat = new THREE.ShaderMaterial({
      uniforms: gpU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uScale; varying vec3 vC;
        void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(aSize * uScale / -mv.z, 0.0, 96.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard;
        float a = exp(-r * r * 4.5) + 0.6 * exp(-r * r * 40.0); gl_FragColor = vec4(vC * a, 1.0); }`,
    });
    const glowPts = new THREE.Points(gpGeo, gpMat); glowPts.frustumCulled = false; glowPts.renderOrder = 5; group.add(glowPts);
    let gpN = 0;
    const halos = []; // { obj, lx, ly, lz, r, g, b, size, mode, i }
    function halo(obj, x, y, z, hex, size, mode = 0) {
      _c.setHex(hex); const h = { obj, lx: x, ly: y, lz: z, r: _c.r, g: _c.g, b: _c.b, size, mode, i: gpN++, ph: rng() * TAU }; halos.push(h); return h;
    }

    // ------------------------------------------------------------------ wakes
    const wakes = [];
    function makeWake(v, o) {
      const N = o.N ?? 46, K = 5;
      const pos = new Float32Array(N * K * 3), col = new Float32Array(N * K * 4), idx = [];
      for (let i = 0; i < N - 1; i++) for (let k = 0; k < K - 1; k++) { const a = i * K + k, b = a + K; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 1; group.add(mesh);
      const w = { v, N, K, pos, col, g, mat, hx: new Float32Array(N), hz: new Float32Array(N), ht: new Float32Array(N), head: 0, count: 0,
        w0: o.w0, spread: o.spread ?? 0.7, life: o.life ?? 9, alpha: o.alpha ?? 0.75, step: o.step ?? 1.6, back: o.back,
        day: new THREE.Color(o.day ?? 0xffffff), night: new THREE.Color(...(o.night ?? [0.45, 1.1, 1.2])), hover: o.hover ?? 0 };
      wakes.push(w); return w;
    }
    const AC = [0, 1, 0.5, 1, 0], OF = [-1.35, -1, 0, 1, 1.35];
    function updateWake(w, t, night) {
      const v = w.v, fx = Math.cos(v.yaw), fz = -Math.sin(v.yaw);
      const sx = v.x - fx * w.back, sz = v.z - fz * w.back;
      const lx = w.count ? w.hx[w.head] : 1e9, lz = w.count ? w.hz[w.head] : 1e9;
      if (v.spd > 0.4 && Math.hypot(sx - lx, sz - lz) > w.step) {
        w.head = (w.head + 1) % w.N; w.hx[w.head] = sx; w.hz[w.head] = sz; w.ht[w.head] = t; w.count = Math.min(w.count + 1, w.N - 1);
      }
      const { pos, col, K, N } = w; let px = sx, pz = sz;
      for (let i = 0; i < N; i++) {
        let x, z, age;
        if (i === 0) { x = sx; z = sz; age = 0; }
        else if (i <= w.count) { const h = (w.head - (i - 1) + N) % N; x = w.hx[h]; z = w.hz[h]; age = t - w.ht[h]; }
        else { x = px; z = pz; age = 1e3; }
        // direction to the next older point
        let dx, dz;
        if (i < w.count) { const h = (w.head - i + N) % N; dx = x - w.hx[h]; dz = z - w.hz[h]; } else { dx = x - px; dz = z - pz; }
        let l = Math.hypot(dx, dz); if (l < 0.3) { dx = fx; dz = fz; l = 1; }
        const nx = -dz / l, nz = dx / l;
        const k = Math.max(0, 1 - age / w.life), a0 = w.alpha * Math.pow(k, 1.4) * (i === 0 ? clamp(v.spd / 3, 0, 1) : 1);
        const wd = w.w0 + w.spread * age, y = waveHeight(x, z, t) + 0.2 + w.hover;
        const churn = 0.25 + 0.75 * Math.max(0, 1 - age / (w.life * 0.35));
        for (let q = 0; q < K; q++) {
          const o = (i * K + q) * 3, oc = (i * K + q) * 4;
          pos[o] = x + nx * OF[q] * wd; pos[o + 1] = y; pos[o + 2] = z + nz * OF[q] * wd;
          col[oc] = col[oc + 1] = col[oc + 2] = 1; col[oc + 3] = a0 * (q === 2 ? AC[q] * churn : AC[q]);
        }
        px = x; pz = z;
      }
      w.g.attributes.position.needsUpdate = true; w.g.attributes.color.needsUpdate = true;
      w.mat.color.copy(w.day).lerp(w.night, night);
    }

    // ------------------------------------------------------------------ vessels
    const vessels = [];
    function vessel(cfg) {
      const obj = new THREE.Group(); obj.rotation.order = 'YZX'; group.add(obj);
      const v = Object.assign({ obj, x: 0, z: 0, yaw: 0, spd: 0, pitch: 0, roll: 0, y: 0, docked: 0, heel: 0, hover: 0, bob: 1, extra: null }, cfg);
      v.it = itinerary(cfg.stops, cfg.berthAng, cfg.berthR, cfg.speed, cfg.dwell, cfg.offset);
      vessels.push(v); return v;
    }
    function addBody(v, parts, cast = true) { const m = new THREE.Mesh(bake(parts), bodyMat); m.castShadow = cast; m.receiveShadow = true; v.obj.add(m); return m; }
    function addLamps(v, parts) { if (!parts.length) return; const m = new THREE.Mesh(bake(parts), lampMat); m.castShadow = false; v.obj.add(m); return m; }
    function addWins(v, geos) { if (!geos.length) return; const m = new THREE.Mesh(bake(geos.map(g => ({ g, c: 0xffffff }))), winMat); m.castShadow = false; v.obj.add(m); return m; }
    function addRig(v, segs, mat = rigMat) { const l = new THREE.LineSegments(lineGeo(segs), mat); v.obj.add(l); return l; }
    // a row of window panes along both sides of a deckhouse
    function winRow(out, x0, x1, n, y, h, hw, ww, sides = [-1, 1]) {
      for (const s of sides) for (let i = 0; i < n; i++) out.push(T(box(ww, h, 0.07), lerp(x0, x1, n === 1 ? 0.5 : i / (n - 1)), y, s * (hw + 0.02)));
    }
    const runningLights = (v, port, stbd, mast, stern) => {
      halo(v.obj, ...port, 0xff3020, 2.6); halo(v.obj, ...stbd, 0x30ff60, 2.6);
      if (mast) halo(v.obj, ...mast, 0xfff4dd, 3.0); if (stern) halo(v.obj, ...stern, 0xfff4dd, 2.2);
    };
    const lampBulb = (out, x, y, z, hex, r = 0.16) => out.push({ g: T(sph(r, 6, 4), x, y, z), c: hex });

    // ============ 1. Archipelago ferry: calls at all five islands in turn. Funnel striped in the five island colours.
    {
      const v = vessel({ name: 'ferry', L: 28, B: 7.6, stops: ['harbor', 'wild', 'works', 'dream', 'odd'], berthAng: 0, berthR: 75.5, speed: 9, dwell: 16, offset: 2, bob: 0.7 });
      const H = hull({ L: 28, B: 7.6, D: 1.5, F: 2.3, sheer: 1.3, sternRise: 0.15, transom: 0.84, rake: 0.07, bulwark: 0.6, N: 26, M: 12 });
      const P = [], Lm = [], Wn = [];
      P.push({ g: H.g, c: H.paint(0x9b2f26, 0xf2efe6, 0x1d3c63, 0xf2efe6, 0.55) }, { g: H.deck, c: 0x8d6e4f });
      const dy = H.deckY(0) + 0.02, white = 0xf4f1ea, roofC = 0xd9d3c4;
      P.push({ g: T(slab(-12.2, 5.2, 3.2, 2.4, 2.4, 0.5), 0, dy, 0), c: white });
      winRow(Wn, -11.2, 3.2, 12, dy + 1.4, 0.85, 3.2, 0.9);
      P.push({ g: T(slab(-12.8, 5.7, 3.5, 0.18, 2.6, 0.6), 0, dy + 2.4, 0), c: roofC });
      const d2 = dy + 2.58;
      P.push({ g: T(slab(-8.6, 2.6, 2.6, 2.0, 0.4, 0.6), 0, d2, 0), c: white });
      winRow(Wn, -7.8, 1.6, 8, d2 + 1.1, 0.75, 2.6, 0.85);
      P.push({ g: T(slab(2.4, 5.4, 3.85, 1.9, 1.1, 0.2), 0, d2, 0), c: white });
      for (let i = 0; i < 5; i++) Wn.push(T(box(0.07, 0.75, 0.95), 5.42, d2 + 1.2, -2.2 + i * 1.1));
      winRow(Wn, 3.1, 4.4, 2, d2 + 1.2, 0.7, 3.85, 0.7);
      P.push({ g: T(slab(-8.9, 5.8, 2.85, 0.16, 0.5, 0.5), 0, d2 + 2.0, 0), c: roofC });
      P.push({ g: T(slab(2.2, 5.8, 4.0, 0.16, 1.2, 0.2), 0, d2 + 1.9, 0), c: roofC });
      P.push({ g: T(box(16.5, 0.25, 0.08), -3.6, dy + 0.35, 3.24), c: 0x1d3c63 }, { g: T(box(16.5, 0.25, 0.08), -3.6, dy + 0.35, -3.24), c: 0x1d3c63 });
      // funnel with five island bands
      const top2 = d2 + 2.16, fun = [];
      fun.push({ g: T(cyl(0.82, 1.0, 3.6, 14), 0, 1.8, 0), c: 0xf1e6cf });
      [0xe07a4f, 0x3f7f5a, 0xe0892f, 0xb9a8ff, 0xe8b84a].forEach((c, i) => fun.push({ g: T(cyl(0.87, 0.875, 0.26, 14, true), 0, 2.05 + i * 0.27, 0), c }));
      fun.push({ g: T(cyl(0.86, 0.84, 0.25, 14), 0, 3.45, 0), c: 0x1e1e22 }, { g: T(cyl(0.5, 0.5, 0.2, 8), 0, 3.6, 0), c: 0x111111 });
      for (const f of fun) { T(f.g, 0, 0, 0, 0, 0, 0.12); T(f.g, -4.8, top2, 0); P.push(f); }
      // mast, yard, radar mount
      P.push({ g: rod([4.4, d2 + 2.05, 0], [4.1, d2 + 7.2, 0], 0.11), c: 0xe9e6df }, { g: rod([4.25, d2 + 5.6, -1.4], [4.25, d2 + 5.6, 1.4], 0.06), c: 0xe9e6df });
      P.push({ g: T(cyl(0.2, 0.25, 0.4, 8), 4.3, d2 + 4.3, 0), c: 0x777777 });
      // lifeboats on davits
      for (const x of [-6.6, -2.4]) for (const s of [-1, 1]) {
        const lb = hull({ L: 3.4, B: 1.3, D: 0.45, F: 0.45, sheer: 0.25, sternRise: 0.25, transom: 0.35, rake: 0.1, bulwark: 0.1, N: 10, M: 6 });
        const y = d2 + 0.95, z = s * 3.1;
        P.push({ g: T(lb.g, x, y, z), c: lb.paint(0xf08a24, 0xf08a24, 0xf08a24, 0xf4f1ea, 0.2) });
        P.push({ g: T(slab(-1.3, 1.2, 0.55, 0.35, 0.5, 0.5), x, y + 0.42, z), c: 0xf08a24 });
        for (const dx of [-1.2, 1.2]) P.push({ g: rod([x + dx, d2, s * 2.6], [x + dx, d2 + 1.9, z], 0.06), c: 0xdedede });
      }
      // life rings, bollards, windlass, bow hatch
      for (const x of [-10.6, 3.6]) for (const s of [-1, 1]) P.push({ g: T(tor(0.32, 0.09, 4, 10), x, dy + 0.9, s * 3.25, 0, 0, 0), c: 0xef6a3a });
      for (const x of [7.5, 10.2, -12.8]) for (const s of [-1, 1]) P.push({ g: T(cyl(0.18, 0.2, 0.5, 6), x, H.deckY(x) + 0.25, s * 1.9), c: 0x2a2a2a });
      P.push({ g: T(box(1.0, 0.6, 1.4), 9.0, H.deckY(9) + 0.3, 0), c: 0x5b5f66 }, { g: T(box(2.2, 0.3, 2.0), 6.6, H.deckY(6.6) + 0.15, 0), c: 0x3a5a7a });
      // stern flag pole
      P.push({ g: rod([-13.6, H.deckY(-13.6), 0], [-13.6, H.deckY(-13.6) + 3.0, 0], 0.05), c: 0xdddddd });
      // lamps
      const mt = [4.1, d2 + 7.35, 0];
      lampBulb(Lm, ...mt, 0xfff4dd, 0.2); lampBulb(Lm, 5.3, d2 + 1.6, -3.95, 0xff3020, 0.18); lampBulb(Lm, 5.3, d2 + 1.6, 3.95, 0x30ff60, 0.18);
      lampBulb(Lm, -13.9, H.deckY(-13.9) + 0.9, 0, 0xfff4dd, 0.15);
      runningLights(v, [5.3, d2 + 1.6, -3.95], [5.3, d2 + 1.6, 3.95], mt, [-13.9, H.deckY(-13.9) + 0.9, 0]);
      // festoon of bulbs from the masthead down to bow and stern
      const fest = [], bowT = [13.8, H.deckY(13.8) + 0.8, 0], stT = [-13.6, H.deckY(-13.6) + 3.0, 0], fc = [0xffd27a, 0xff8a5a, 0x9fe0ff, 0xb9a8ff, 0xfff1b0];
      for (const end of [bowT, stT]) for (let i = 1; i < 9; i++) {
        const k = i / 9, sag = Math.sin(k * PI) * 0.8;
        const p = [lerp(mt[0], end[0], k), lerp(mt[1], end[1], k) - sag, 0];
        lampBulb(Lm, ...p, fc[i % 5], 0.12); halo(v.obj, ...p, fc[i % 5], 1.1, 0);
      }
      for (const end of [bowT, stT]) { let q = mt; for (let i = 1; i <= 9; i++) { const k = i / 9, sag = Math.sin(k * PI) * 0.8; const p = [lerp(mt[0], end[0], k), lerp(mt[1], end[1], k) - sag, 0]; fest.push(q, p); q = p; } }
      // railings on the promenade deck
      const rails = [], ry = dy + 2.58 + 0.9;
      for (const s of [-1, 1]) { rails.push([-12.6, ry, s * 3.4], [4.0, ry, s * 3.4]); for (let x = -12.6; x <= 4.1; x += 1.2) rails.push([x, dy + 2.58, s * 3.4], [x, ry, s * 3.4]); }
      rails.push([-12.6, ry, -3.4], [-12.6, ry, 3.4]);
      addBody(v, P); addLamps(v, Lm); addWins(v, Wn); addRig(v, rails); addRig(v, fest);
      // radar scanner and flag animate
      const radar = new THREE.Mesh(bake([{ g: box(2.2, 0.16, 0.28), c: 0xf0f0f0 }, { g: T(cyl(0.08, 0.08, 0.3, 6), 0, -0.2, 0), c: 0x777777 }]), bodyMat);
      radar.position.set(4.3, d2 + 4.75, 0); v.obj.add(radar);
      const flag = new THREE.Mesh(bake([0xe07a4f, 0x3f7f5a, 0xe0892f, 0xb9a8ff, 0xe8b84a].map((c, i) => ({ g: T(new THREE.PlaneGeometry(1.6, 0.2), -0.8, -0.1 - i * 0.2, 0), c }))), bodyMat);
      flag.position.set(-13.6, H.deckY(-13.6) + 3.0, 0); v.obj.add(flag);
      v.extra = (t) => { radar.rotation.y = t * 2.2; flag.rotation.y = Math.sin(t * 3.1) * 0.35 + 0.15; };
      v.wake = makeWake(v, { w0: 2.6, spread: 0.85, life: 10, alpha: 0.8, back: 13 });
    }

    // ============ 2. Lanternhaven trawler: out to the Gannet Holm grounds and home, gulls in tow.
    let trawler;
    {
      const v = trawler = vessel({ name: 'trawler', L: 13, B: 4.6, stops: ['harbor', 'wild'], berthAng: -0.28, berthR: 73.5, speed: 7, dwell: 9, offset: 40 });
      const H = hull({ L: 13, B: 4.6, D: 1.4, F: 1.8, sheer: 1.5, sternRise: 0.25, transom: 0.72, rake: 0.09, bulwark: 0.55, N: 22, M: 12 });
      const P = [], Lm = [], Wn = [];
      P.push({ g: H.g, c: H.paint(0x7a2a22, 0xf4ecd8, 0xd8643c, 0xf4ecd8, 0.35) }, { g: H.deck, c: 0x9c7a55 });
      const dy = H.deckY(0);
      // wheelhouse
      P.push({ g: T(slab(-1.4, 1.9, 1.45, 2.1, 0.5, 0.15), 0, dy, 0), c: 0xf1e6cf });
      P.push({ g: T(slab(-1.65, 2.15, 1.65, 0.16, 0.6, 0.2), 0, dy + 2.1, 0), c: 0xc4452c });
      for (let i = 0; i < 3; i++) Wn.push(T(box(0.07, 0.6, 0.7), 1.92, dy + 1.45, -0.85 + i * 0.85));
      winRow(Wn, -0.6, 0.9, 2, dy + 1.45, 0.6, 1.45, 0.65);
      P.push({ g: T(box(0.7, 1.4, 0.07), -1.0, dy + 0.75, -1.47), c: 0x2f5e86 }); // door
      P.push({ g: T(cyl(0.16, 0.16, 1.3, 8), -1.0, dy + 2.8, 0.7), c: 0x222222 }, { g: T(cyl(0.2, 0.18, 0.15, 8), -1.0, dy + 3.5, 0.7), c: 0x111111 });
      // foremast with crosstree and derrick boom
      const mx = 3.7, my = H.deckY(mx);
      P.push({ g: rod([mx, my, 0], [mx, my + 6.6, 0], 0.11), c: 0xe8e2d4 }, { g: rod([mx, my + 5.0, -0.9], [mx, my + 5.0, 0.9], 0.05), c: 0xe8e2d4 });
      P.push({ g: rod([mx, my + 1.0, 0], [0.4, my + 4.0, 0], 0.08), c: 0x8a6a45 });
      // A-frame gantry, net drum, crates, buoys
      const gx = -5.8, gy = H.deckY(gx);
      for (const s of [-1, 1]) P.push({ g: rod([gx, gy, s * 1.7], [gx - 0.5, gy + 3.6, s * 1.2], 0.12), c: 0xe8b33a });
      P.push({ g: rod([gx - 0.5, gy + 3.6, -1.3], [gx - 0.5, gy + 3.6, 1.3], 0.12), c: 0xe8b33a });
      P.push({ g: T(cyl(0.65, 0.65, 2.4, 12), -4.2, H.deckY(-4.2) + 0.8, 0, PI / 2), c: 0x3e7a55 });
      for (const s of [-1, 1]) P.push({ g: T(cyl(0.9, 0.9, 0.08, 12), -4.2, H.deckY(-4.2) + 0.8, s * 1.22, PI / 2), c: 0x2d2d2d });
      [[-2.6, -1.3, 0, 0x2f6fb0], [-2.6, -1.3, 1, 0xe8b33a], [-2.5, 1.3, 0, 0x2f6fb0], [-3.3, 1.2, 0, 0xd94f3a]].forEach(([x, z, k, c]) =>
        P.push({ g: T(box(0.8, 0.45, 0.6), x, H.deckY(x) + 0.23 + k * 0.45, z, 0, rng() * 0.3), c }));
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) P.push({ g: T(sph(0.24, 6, 4), -3.5 + i * 1.6, H.deckY(0) + 0.1, s * 2.35), c: 0xf08a24 });
      P.push({ g: T(tor(0.3, 0.08, 4, 10), 0.4, dy + 1.0, 1.47), c: 0xf4ecd8 });
      const Lmt = [mx, my + 6.75, 0];
      lampBulb(Lm, ...Lmt, 0xfff4dd, 0.18); lampBulb(Lm, 1.0, dy + 2.35, -1.7, 0xff3020); lampBulb(Lm, 1.0, dy + 2.35, 1.7, 0x30ff60);
      lampBulb(Lm, gx - 0.5, gy + 3.85, 0, 0xffc070, 0.2);
      runningLights(v, [1.0, dy + 2.35, -1.7], [1.0, dy + 2.35, 1.7], Lmt, null);
      halo(v.obj, gx - 0.5, gy + 3.85, 0, 0xffb060, 3.6); // work lamp
      halo(v.obj, mx, my + 5.4, 0, 0x30ff60, 2.0); // fishing light (green over white)
      // rigging
      addRig(v, [[mx, my + 6.6, 0], [6.4, H.deckY(6.4) + 0.3, 0], [mx, my + 6.6, 0], [-1.0, dy + 2.3, 0], [mx, my + 5, -0.9], [mx - 0.4, my, -2.0], [mx, my + 5, 0.9], [mx - 0.4, my, 2.0],
        [0.4, my + 4.0, 0], [mx, my + 6.2, 0], [0.4, my + 4.0, 0], [0.4, dy + 2.3, 0], [gx - 0.5, gy + 3.6, 0], [-4.2, H.deckY(-4.2) + 1.4, 0]]);
      addBody(v, P); addLamps(v, Lm); addWins(v, Wn);
      v.wake = makeWake(v, { w0: 1.5, spread: 0.7, life: 8, alpha: 0.75, back: 6.4 });
    }

    // ============ 3. Lanternhaven sloop: a long reach across the inner sea to Axiom and Moonwell.
    {
      const v = vessel({ name: 'sloop', L: 11, B: 3.6, stops: ['harbor', 'odd', 'dream'], berthAng: 0.29, berthR: 72.5, speed: 7.5, dwell: 10, offset: 20, heel: 0.13 });
      const H = hull({ L: 11, B: 3.6, D: 0.8, F: 1.15, sheer: 0.55, sternRise: 0.35, transom: 0.62, rake: 0.14, sternRake: -0.05, bulwark: 0.12, N: 22, M: 12, vee: 0.75 });
      const P = [], Lm = [], Wn = [];
      P.push({ g: H.g, c: H.paint(0x24405e, 0xc4452c, 0xf6f4ee, 0x2a9d8f, 0.22) }, { g: H.deck, c: 0xb08a5e });
      const dy = H.deckY(0);
      // fin keel + rudder
      const fin = new THREE.Shape(); fin.moveTo(1.2, 0); fin.lineTo(-0.6, 0); fin.lineTo(-0.9, -1.9); fin.lineTo(0.3, -1.9); fin.closePath();
      P.push({ g: T(new THREE.ExtrudeGeometry(fin, { depth: 0.18, bevelEnabled: false }), 0.2, -0.45, -0.09), c: 0x24405e });
      P.push({ g: T(box(0.7, 1.3, 0.1), -4.7, -0.5, 0), c: 0x24405e }, { g: T(sph(0.38, 8, 5), -0.3, -2.35, 0, 0, 0, 0, 1.8, 0.6, 0.6), c: 0x333333 });
      // cabin trunk, cockpit coaming, hatch, tiller
      P.push({ g: T(slab(-1.6, 2.6, 0.95, 0.55, 0.9, 0.2), 0, dy, 0), c: 0xf6f4ee });
      winRow(Wn, -1.0, 1.6, 3, dy + 0.33, 0.22, 0.95, 0.45);
      P.push({ g: T(box(0.8, 0.1, 0.9), 0.8, dy + 0.6, 0), c: 0xb08a5e });
      for (const s of [-1, 1]) P.push({ g: T(box(2.8, 0.3, 0.08), -3.1, dy + 0.15, s * 1.05), c: 0xb08a5e });
      P.push({ g: rod([-5.2, dy + 0.3, 0], [-3.9, dy + 0.55, 0], 0.05), c: 0x8a6a45 });
      // mast + spreaders
      const mx = 1.2, mTop = dy + 14.2;
      P.push({ g: rod([mx, dy, 0], [mx, mTop, 0], 0.09), c: 0xd9d9d9 }, { g: rod([mx, dy + 8, -1.2], [mx, dy + 8, 1.2], 0.04), c: 0xd9d9d9 });
      // jib (fixed, sheeted to leeward)
      const jib = sail([5.3, dy + 0.55, 0], [-0.1, dy + 1.1, 1.35], [mx + 0.15, dy + 12.6, 0], 0.6, [0, 0, 1]);
      P.push({ g: jib, c: 0xf3ecd9 });
      P.push({ g: rod([mx, mTop, 0], [mx + 0.4, mTop + 0.6, 0], 0.03), c: 0xe63946 }); // pennant staff
      const mt = [mx, mTop + 0.1, 0];
      lampBulb(Lm, ...mt, 0xfff4dd, 0.15); lampBulb(Lm, 4.6, dy + 0.25, -1.05, 0xff3020, 0.12); lampBulb(Lm, 4.6, dy + 0.25, 1.05, 0x30ff60, 0.12);
      lampBulb(Lm, -5.4, dy + 0.4, 0, 0xfff4dd, 0.12); lampBulb(Lm, -3.4, dy + 1.6, 0, 0xffc070, 0.14);
      runningLights(v, [4.6, dy + 0.25, -1.05], [4.6, dy + 0.25, 1.05], mt, [-5.4, dy + 0.4, 0]);
      halo(v.obj, -3.4, dy + 1.6, 0, 0xffb060, 2.4); // cockpit lantern
      addRig(v, [[mx, mTop, 0], [5.4, dy + 0.5, 0], [mx, mTop, 0], [-5.4, dy + 0.4, 0], [mx, mTop - 0.5, 0], [mx, dy + 8, -1.2], [mx, dy + 8, -1.2], [mx - 0.2, dy, -1.6],
        [mx, mTop - 0.5, 0], [mx, dy + 8, 1.2], [mx, dy + 8, 1.2], [mx - 0.2, dy, 1.6], [-0.1, dy + 1.1, 1.35], [-1.0, dy + 0.2, 1.4], [-3.0, dy + 1.0, 0], [-3.4, dy + 0.3, 0]]);
      // lantern hanging from the boom-end topping lift
      addRig(v, [[-3.4, dy + 1.6, 0], [-3.4, dy + 1.9, 0]]);
      addBody(v, P); addLamps(v, Lm); addWins(v, Wn);
      // boom + mainsail swing as one
      const boomG = new THREE.Group(); boomG.position.set(mx, dy + 1.25, 0); v.obj.add(boomG);
      const ms = sail([0.05, 0.05, 0], [-5.0, 0.05, 0], [0.05, mTop - dy - 1.6, 0], 0.75, [0, 0, 1], 9, 6);
      const mm = new THREE.Mesh(bake([{ g: ms, c: 0xf8f3e6 }, { g: rod([0, 0, 0], [-5.2, 0, 0], 0.07), c: 0xd9d9d9 },
        { g: T(box(0.06, 0.06, 0.06), -5.2, 0, 0), c: 0x333333 },
        ...[0.3, 0.5, 0.7].map(k => ({ g: rod([-5.0 * (1 - k) + 0.05 * k, (mTop - dy - 1.6) * k, 0.02], [0.05, (mTop - dy - 1.6) * k, 0.02], 0.025), c: 0xdcd2bd })) // battens
      ]), bodyMat);
      mm.castShadow = true; boomG.add(mm);
      boomG.rotation.y = 0.38;
      v.extra = (t, dt) => { const k = v.docked ? 0.05 : 0.38 + Math.sin(t * 0.7) * 0.04; boomG.rotation.y += (k - boomG.rotation.y) * Math.min(1, dt * 1.5); v.heelNow = v.docked ? 0 : v.heel; };
      v.wake = makeWake(v, { w0: 1.0, spread: 0.6, life: 8, alpha: 0.7, back: 5.2 });
    }

    // ============ 4. Gearhaven steam tug, towing a barge of crates, barrels and a brass gearwheel.
    let tug, barge, towLine, smoke;
    {
      const v = tug = vessel({ name: 'tug', L: 12, B: 5, stops: ['works', 'harbor'], berthAng: 0.55, berthR: 74, speed: 6, dwell: 12, offset: 25, bob: 0.9 });
      const H = hull({ L: 12, B: 5, D: 1.6, F: 1.5, sheer: 0.9, sternRise: 0.1, transom: 0.9, rake: 0.05, bulwark: 0.45, N: 22, M: 12 });
      const P = [], Lm = [], Wn = [];
      P.push({ g: H.g, c: H.paint(0x8e2a20, 0xd8b45a, 0x23262b, 0x8e2a20, 0.35) }, { g: H.deck, c: 0x6b5b4b });
      const dy = H.deckY(0);
      P.push({ g: T(slab(-3.2, 2.6, 1.7, 1.45, 0.6, 0.6), 0, dy, 0), c: 0xd9c7a0 });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const x = -2.5 + i * 1.3;
        P.push({ g: T(tor(0.2, 0.05, 4, 10), x, dy + 0.85, s * 1.72, 0, 0, 0), c: 0xc9a227 });
        Wn.push(T(cyl(0.17, 0.17, 0.05, 8), x, dy + 0.85, s * 1.71, PI / 2));
      }
      P.push({ g: T(slab(0.0, 2.5, 1.55, 1.65, 0.4, 0.1), 0, dy + 1.45, 0), c: 0xb3392a });
      P.push({ g: T(slab(-0.2, 2.75, 1.7, 0.14, 0.5, 0.1), 0, dy + 3.1, 0), c: 0x3a2f28 });
      for (let i = 0; i < 3; i++) Wn.push(T(box(0.07, 0.65, 0.75), 2.52, dy + 2.4, -0.9 + i * 0.9));
      winRow(Wn, 0.6, 1.8, 2, dy + 2.4, 0.6, 1.55, 0.5);
      P.push({ g: T(slab(-3.4, 0.0, 1.85, 0.14, 0.6, 0.6), 0, dy + 1.45, 0), c: 0x3a2f28 });
      // tall raked funnel with red band and brass rim, steam whistle
      const fun = [{ g: T(cyl(0.72, 0.8, 3.8, 14), 0, 1.9, 0), c: 0x1e1e1e }, { g: T(cyl(0.75, 0.76, 0.55, 14, true), 0, 2.9, 0), c: 0xb3392a },
        { g: T(tor(0.72, 0.09, 5, 14), 0, 3.8, 0, PI / 2), c: 0xc9a227 }, { g: T(cyl(0.12, 0.1, 0.7, 6), 0.75, 2.6, 0), c: 0xc9a227 }];
      for (const f of fun) { T(f.g, 0, 0, 0, 0, 0, 0.1); T(f.g, -1.5, dy + 1.55, 0); P.push(f); }
      // fenders: bow pudding and tyres
      P.push({ g: T(tor(1.1, 0.38, 6, 12, PI), 5.4, H.deckY(5.6) - 0.6, 0, PI / 2, 0, -PI / 2), c: 0x3b2f26 });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) P.push({ g: T(tor(0.38, 0.15, 5, 10), -4 + i * 2.2, H.deckY(0) - 0.6, s * (H.halfW(-4 + i * 2.2) + 0.1), 0, 0, 0), c: 0x1c1c1c });
      P.push({ g: T(tor(1.5, 0.3, 5, 12, PI), -5.9, 1.1, 0, PI / 2, 0, PI / 2), c: 0x1c1c1c });
      // towing bitt, mast with two towing lights
      const bx = -4.4, by = H.deckY(bx);
      for (const s of [-1, 1]) P.push({ g: T(cyl(0.22, 0.25, 0.8, 8), bx, by + 0.4, s * 0.5), c: 0x2a2a2a });
      P.push({ g: rod([bx, by + 0.6, -0.7], [bx, by + 0.6, 0.7], 0.1), c: 0x2a2a2a });
      P.push({ g: rod([1.6, dy + 3.2, 0], [1.6, dy + 6.4, 0], 0.08), c: 0xd9c7a0 }, { g: rod([1.6, dy + 5.4, -0.6], [1.6, dy + 5.4, 0.6], 0.04), c: 0xd9c7a0 });
      P.push({ g: T(tor(0.3, 0.08, 4, 10), -2.0, dy + 1.0, 1.72), c: 0xf4ecd8 });
      lampBulb(Lm, 1.6, dy + 6.5, 0, 0xfff4dd, 0.16); lampBulb(Lm, 1.6, dy + 5.9, 0, 0xfff4dd, 0.16);
      lampBulb(Lm, 2.0, dy + 2.9, -1.65, 0xff3020); lampBulb(Lm, 2.0, dy + 2.9, 1.65, 0x30ff60); lampBulb(Lm, -5.8, H.deckY(-5.8) + 0.6, 0, 0xffd040, 0.14);
      runningLights(v, [2.0, dy + 2.9, -1.65], [2.0, dy + 2.9, 1.65], [1.6, dy + 6.5, 0], [-5.8, H.deckY(-5.8) + 0.6, 0]);
      halo(v.obj, 1.6, dy + 5.9, 0, 0xfff4dd, 2.6); halo(v.obj, -1.88, dy + 5.4, 0, 0xff7a30, 2.8, 3); // firebox glow at the funnel mouth
      addRig(v, [[1.6, dy + 6.4, 0], [5.8, H.deckY(5.8), 0], [1.6, dy + 6.4, 0], [-1.6, dy + 4.8, 0]]);
      addBody(v, P); addLamps(v, Lm); addWins(v, Wn);
      v.smokeAt = [-1.88, dy + 5.45, 0];
      v.wake = makeWake(v, { w0: 1.8, spread: 0.75, life: 9, alpha: 0.85, back: 5.8 });

      // barge (a separate floating body, pulled on a rope)
      const bH = hull({ L: 14, B: 5.6, D: 1.0, F: 1.0, sheer: 0.35, sternRise: 0.3, transom: 0.95, bowFull: 0.78, rake: 0.16, bulwark: 0.3, N: 14, M: 10, vee: 0.35 });
      const BP = [], BL = [];
      BP.push({ g: bH.g, c: bH.paint(0x5a2a1e, 0x2f2f2f, 0x7a4a32, 0x2f2f2f, 0.3) }, { g: bH.deck, c: 0x5e5246 });
      const bdy = bH.deckY(0);
      [[-4.5, -1.3, 0, 0xe0892f], [-4.5, 1.2, 0, 0x3d5c80], [-4.4, -1.2, 1, 0xe0892f], [-2.6, -1.4, 0, 0x5f7f3a], [-2.7, 1.3, 0, 0xe0892f], [-2.6, 1.25, 1, 0xb5651d]].forEach(([x, z, k, c]) => {
        const r = rng() * 0.3 - 0.15; BP.push({ g: T(box(1.7, 1.2, 1.7), x, bdy + 0.6 + k * 1.2, z, 0, r), c }, { g: T(box(1.74, 0.16, 1.74), x, bdy + 1.05 + k * 1.2, z, 0, r), c: 0xc9a227 });
      });
      for (let i = 0; i < 5; i++) BP.push({ g: T(cyl(0.42, 0.42, 1.1, 10), 0.2 + (i % 3) * 0.9, bdy + 0.55, -1.6 + Math.floor(i / 3) * 0.95), c: 0x6b4a2b }, { g: T(cyl(0.44, 0.44, 0.1, 10), 0.2 + (i % 3) * 0.9, bdy + 0.8, -1.6 + Math.floor(i / 3) * 0.95), c: 0x2a2a2a });
      BP.push({ g: T(new THREE.ConeGeometry(1.6, 1.3, 7), 3.6, bdy + 0.65, 0.2), c: 0x252528 });
      // a big brass gearwheel on a cradle
      const gear = new THREE.Shape(), teeth = 14, ro = 1.55, ri = 1.25;
      for (let i = 0; i < teeth * 4; i++) { const a = i / (teeth * 4) * TAU, r = (i % 4 < 2) ? ro : ri; i ? gear.lineTo(Math.cos(a) * r, Math.sin(a) * r) : gear.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const hole = new THREE.Path(); hole.absarc(0, 0, 0.35, 0, TAU, true); gear.holes.push(hole);
      BP.push({ g: T(new THREE.ExtrudeGeometry(gear, { depth: 0.35, bevelEnabled: false, curveSegments: 6 }), 1.3, bdy + 1.6, 1.1, 0, 0.25, 0), c: 0xc9a227 });
      BP.push({ g: T(box(2.4, 0.3, 0.8), 1.4, bdy + 0.15, 1.3), c: 0x6b4a2b });
      BP.push({ g: rod([6.4, bdy, 0], [6.4, bdy + 2.2, 0], 0.06), c: 0x2a2a2a }, { g: rod([-6.6, bdy, 0], [-6.6, bdy + 1.6, 0], 0.06), c: 0x2a2a2a });
      lampBulb(BL, 6.4, bdy + 2.3, 0, 0xfff4dd, 0.15); lampBulb(BL, -6.6, bdy + 1.7, 0, 0xffd040, 0.15);
      const bo = new THREE.Group(); bo.rotation.order = 'YZX'; group.add(bo);
      const bm = new THREE.Mesh(bake(BP), bodyMat); bm.castShadow = true; bm.receiveShadow = true; bo.add(bm);
      bo.add(new THREE.Mesh(bake(BL), lampMat));
      halo(bo, 6.4, bdy + 2.3, 0, 0xfff4dd, 2.2); halo(bo, -6.6, bdy + 1.7, 0, 0xffd040, 2.2);
      barge = { obj: bo, x: 0, z: 0, yaw: 0, spd: 0, L: 14, B: 5.6, pitch: 0, roll: 0, bob: 0.8, init: false };
      barge.wake = makeWake(barge, { w0: 2.4, spread: 0.6, life: 6, alpha: 0.45, back: 6.6, N: 30 });
      // tow rope with a sag
      const tp = new Float32Array(12 * 3), tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
      towLine = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0x3a2c1c })); towLine.frustumCulled = false; group.add(towLine);
      // smoke puffs
      const SP = 16, sGeo = new THREE.IcosahedronGeometry(1, 0);
      smoke = { mesh: new THREE.InstancedMesh(sGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1, transparent: true, opacity: 0.82, depthWrite: false }), SP),
        bx: new Float32Array(SP), by: new Float32Array(SP), bz: new Float32Array(SP), bt: new Float32Array(SP).fill(-100), n: SP, next: 0, life: 4.5 };
      smoke.mesh.castShadow = false; smoke.mesh.frustumCulled = false; group.add(smoke.mesh);
      for (let i = 0; i < SP; i++) smoke.mesh.setColorAt(i, _c.setRGB(0.5, 0.5, 0.5));
    }

    // ============ 5. Moonwell dream-skiff: a crescent gondola that lifts off the water at night under a crescent sail.
    let skiff, skiffLight;
    const sparkle = { n: 44, x: new Float32Array(44), y: new Float32Array(44), z: new Float32Array(44), t: new Float32Array(44).fill(-100), next: 0, acc: 0, i0: 0 };
    {
      const v = skiff = vessel({ name: 'skiff', L: 9, B: 2.8, stops: ['dream', 'wild', 'odd'], berthAng: -0.55, berthR: 72.5, speed: 6.5, dwell: 11, offset: 60, bob: 0.6 });
      const H = hull({ L: 9, B: 2.8, D: 0.6, F: 0.8, sheer: 2.4, sternRise: 2.1, transom: 0.06, rake: 0.0, sternRake: 0, bulwark: 0.25, N: 24, M: 10, vee: 0.7 });
      const P = [], Lm = [];
      P.push({ g: H.g, c: H.paint(0x2e2a5e, 0x8b78d8, 0xe9e4f7, 0xd9b8ff, 0.25) }, { g: H.deck, c: 0x5d4f9a });
      const dy = H.deckY(0);
      // curled prow and stern scrolls (gold)
      const curl = (x0, y0, dir, s) => { const pts = []; for (let i = 0; i <= 14; i++) { const k = i / 14, a = k * 1.7 * PI, r = (1 - k * 0.75) * s; pts.push(new THREE.Vector3(x0 + dir * (Math.sin(a) * r), y0 + (1 - Math.cos(a)) * r * 0.9 + k * 0.3, 0)); }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 26, 0.1, 5, false); };
      P.push({ g: curl(4.45, H.TOP(1) - 0.1, -1, 0.75), c: 0xe7c873 }, { g: curl(-4.45, H.TOP(0) - 0.1, 1, 0.6), c: 0xe7c873 });
      // benches, cushions
      P.push({ g: T(box(0.5, 0.12, 2.2), -1.6, dy + 0.4, 0), c: 0x8b78d8 }, { g: T(box(0.5, 0.12, 2.0), 1.9, dy + 0.4, 0), c: 0x8b78d8 }, { g: T(sph(0.35, 8, 5), -1.6, dy + 0.55, 0.5, 0, 0, 0, 1, 0.5, 1), c: 0xd9b8ff });
      // silver mast and crescent sail
      const mx = 0.2, mH = 7.2;
      P.push({ g: rod([mx, dy, 0], [mx, dy + mH, 0], 0.07), c: 0xd8dbe8 });
      const cres = new THREE.Shape(); cres.absarc(0, 0, 2.6, -PI / 2, PI / 2, false); cres.absarc(-1.1, 0, 2.85, Math.asin(2.6 / 2.85) * 0 + 1.15, -1.15, true);
      const cg = new THREE.ShapeGeometry(cres, 12); T(cg, mx + 0.1, dy + 3.9, 0, 0, 0, 0, -1, 1.05, 1);
      const sailMesh = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0xd9ccff, emissive: 0x8a70ff, emissiveIntensity: 0.15, transparent: true, opacity: 0.78, side: THREE.DoubleSide, roughness: 0.6 }));
      sailMesh.castShadow = true; v.obj.add(sailMesh); v.sailMat = sailMesh.material;
      // star at the masthead, orb lantern hanging off the prow scroll, festoon of tiny stars
      const star = new THREE.OctahedronGeometry(0.32, 0); T(star, mx, dy + mH + 0.35, 0, 0, 0, 0, 1, 1.4, 1);
      Lm.push({ g: star, c: 0xfff3b0 });
      const orb = [4.0, H.TOP(1) + 0.6, 0];
      Lm.push({ g: T(sph(0.32, 10, 7), orb[0], orb[1] - 0.5, 0), c: 0xb9d4ff });
      halo(v.obj, mx, dy + mH + 0.35, 0, 0xfff3b0, 3.2, 2); halo(v.obj, orb[0], orb[1] - 0.5, 0, 0x9fc4ff, 4.2, 2);
      const fl = [];
      for (const end of [[4.2, H.TOP(1) + 0.4, 0], [-4.2, H.TOP(0) + 0.3, 0]]) for (let i = 1; i < 6; i++) {
        const k = i / 6, p = [lerp(mx, end[0], k), lerp(dy + mH, end[1], k) - Math.sin(k * PI) * 0.5, 0];
        Lm.push({ g: T(new THREE.OctahedronGeometry(0.1, 0), ...p), c: 0xfff3b0 }); halo(v.obj, ...p, i % 2 ? 0xd9b8ff : 0xfff3b0, 1.0, 2);
      }
      for (const end of [[4.2, H.TOP(1) + 0.4, 0], [-4.2, H.TOP(0) + 0.3, 0]]) { let q = [mx, dy + mH, 0]; for (let i = 1; i <= 6; i++) { const k = i / 6, p = [lerp(mx, end[0], k), lerp(dy + mH, end[1], k) - Math.sin(k * PI) * 0.5, 0]; fl.push(q, p); q = p; } }
      fl.push([orb[0], orb[1], 0], [orb[0], orb[1] - 0.25, 0]);
      addBody(v, P); addLamps(v, Lm); addRig(v, fl, new THREE.LineBasicMaterial({ color: 0xcfc4ff, transparent: true, opacity: 0.7 }));
      skiffLight = new THREE.PointLight(0xb9a8ff, 0, 46, 1.6); skiffLight.position.set(1, dy + 3, 0); v.obj.add(skiffLight);
      v.wake = makeWake(v, { w0: 0.9, spread: 0.5, life: 7, alpha: 0.5, back: 4.2, day: 0xe6dcff, night: [0.7, 0.55, 1.6] });
      sparkle.i0 = gpN; gpN += sparkle.n;
    }

    // ============ 6. Axiom paper boat: a folded sheet of graph paper with workings on it. A candle inside at night.
    let paperMat;
    {
      const v = vessel({ name: 'paper', L: 7, B: 3, stops: ['odd', 'works'], berthAng: 0.8, berthR: 72, speed: 4.2, dwell: 12, offset: 75, bob: 1.1 });
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g2 = cv.getContext('2d');
      g2.fillStyle = '#f7f3e8'; g2.fillRect(0, 0, 256, 256);
      g2.strokeStyle = 'rgba(70,120,200,0.35)'; g2.lineWidth = 1;
      for (let i = 0; i <= 256; i += 12) { g2.beginPath(); g2.moveTo(i, 0); g2.lineTo(i, 256); g2.stroke(); g2.beginPath(); g2.moveTo(0, i); g2.lineTo(256, i); g2.stroke(); }
      g2.strokeStyle = 'rgba(210,60,60,0.6)'; g2.beginPath(); g2.moveTo(30, 0); g2.lineTo(30, 256); g2.stroke();
      g2.fillStyle = 'rgba(30,40,90,0.85)'; g2.font = 'italic 17px serif';
      ['e^iπ + 1 = 0', 'φ = (1+√5)/2', 'Σ 1/n² = π²/6', 'a² + b² = c²', 'V − E + F = 2', '∫ e^-x² = √π'].forEach((s, i) => g2.fillText(s, 40 + (i % 2) * 18, 30 + i * 38));
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      paperMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffb050, emissiveIntensity: 0, side: THREE.DoubleSide, roughness: 0.95, flatShading: true });
      // folded geometry: two trapezoid sides meeting at a keel, pointed ends, a double-leaf sail in the middle
      const pos = [], uv = [];
      const tri = (a, b, c) => { for (const p of [a, b, c]) { pos.push(...p); uv.push((p[0] + 3.6) / 7.2, (p[1] + 0.7) / 4.6 + (p[2] > 0 ? 0 : 0.02)); } };
      for (const s of [-1, 1]) {
        const K0 = [-1.9, -0.6, 0], K1 = [1.9, -0.6, 0], T1 = [3.6, 1.35, 0], T0 = [-3.6, 1.35, 0], Mf = [1.25, 0.95, s * 1.45], Ma = [-1.25, 0.95, s * 1.45], C = [0, 0.3, s * 0.9];
        tri(K0, K1, C); tri(K1, T1, C); tri(T1, Mf, C); tri(Mf, Ma, C); tri(Ma, T0, C); tri(T0, K0, C);
        // the folded-down cuff inside the rim
        tri(Ma, Mf, [0, 0.6, s * 1.05]); tri(Mf, T1, [1.6, 0.75, s * 0.5]); tri(T0, Ma, [-1.6, 0.75, s * 0.5]);
        // sail leaves
        tri([-1.45, 0.75, s * 0.1], [1.45, 0.75, s * 0.1], [0, 3.6, 0]);
        tri([-1.45, 0.75, s * 0.1], [0, 0.75, s * 0.55], [0, 3.6, 0]); tri([0, 0.75, s * 0.55], [1.45, 0.75, s * 0.1], [0, 3.6, 0]);
      }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.computeVertexNormals();
      const pm = new THREE.Mesh(pg, paperMat); pm.castShadow = true; pm.receiveShadow = true; v.obj.add(pm);
      halo(v.obj, 0, 0.9, 0, 0xffb050, 5.0, 3);
      v.wake = makeWake(v, { w0: 0.7, spread: 0.45, life: 6, alpha: 0.55, back: 3.2, N: 30 });
    }

    // ------------------------------------------------------------------ channel buoys (red/green), blinking after dark
    const buoys = [];
    {
      const prof = [[0, -1.1], [0.55, -1.1], [0.72, -0.3], [0.72, 0.55], [0.6, 0.95], [0.18, 1.05], [0.16, 2.3], [0.34, 2.35], [0.3, 2.6], [0, 2.7]].map(([x, y]) => new THREE.Vector2(x, y));
      const bg = bake([{ g: new THREE.LatheGeometry(prof, 10), c: (x, y) => y < -0.15 ? 0x3a3a3a : (y > 1.0 ? 0x4a4a4a : (y > 0.25 && y < 0.45 ? 0xf2f2f2 : 0xffffff)) },
        { g: T(cyl(0.05, 0.05, 1.1, 4), 0.26, 1.6, 0), c: 0x4a4a4a }, { g: T(cyl(0.05, 0.05, 1.1, 4), -0.26, 1.6, 0), c: 0x4a4a4a }]);
      const spots = [];
      for (let i = 0; i < 5; i++) { const a = slots[i].p, b = slots[(i + 1) % 5].p; const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, l = Math.hypot(mx, mz); spots.push([mx / l * 158, mz / l * 158, i % 2]); }
      for (let i = 0; i < 5; i++) { const b = berth(i, i % 2 ? 0.95 : -0.95, 82); spots.push([b.x, b.z, i % 2 ? 0 : 1]); }
      const im = new THREE.InstancedMesh(bg, bodyMat, spots.length); im.castShadow = true; im.receiveShadow = true; group.add(im);
      spots.forEach(([x, z, red], i) => { im.setColorAt(i, _c.setHex(red ? 0xd23a30 : 0x2fa15a)); buoys.push({ x, z, red, ph: rng() * 4, h: null }); });
      const lampG = new THREE.InstancedMesh(T(sph(0.2, 6, 4), 0, 2.45, 0), lampMat.clone(), spots.length); lampG.material.vertexColors = false;
      lampG.castShadow = false; group.add(lampG);
      spots.forEach(([x, z, red], i) => lampG.setColorAt(i, _c.setHex(red ? 0xff4030 : 0x40ff70)));
      const dummy = new THREE.Object3D();
      buoys.im = im; buoys.lamp = lampG; buoys.dummy = dummy;
      for (const b of buoys) { b.obj = new THREE.Object3D(); b.obj.rotation.order = 'YZX'; b.h = halo(b.obj, 0, 2.45, 0, b.red ? 0xff4030 : 0x40ff70, 3.4, 1); }
    }

    // ------------------------------------------------------------------ seabirds (instanced gulls with a flapping vertex shader)
    const birdU = { uT: { value: 0 } };
    const birdMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, side: THREE.DoubleSide });
    birdMat.onBeforeCompile = sh => {
      sh.uniforms.uT = birdU.uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; attribute float aPh;')
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
          float span = abs(position.z);
          float glide = smoothstep(-0.2, 0.7, sin(uT * 0.37 + aPh * 5.0));
          float fl = sin(uT * 8.5 + aPh * 6.2831);
          transformed.y += mix(fl * 0.55, 0.12, glide) * pow(span, 1.3);
          transformed.x -= (1.0 - glide) * max(fl, 0.0) * 0.12 * span;`);
    };
    birdMat.customProgramCacheKey = () => 'sea-lanes-gull';
    const birdGeo = (() => {
      const p = [];
      const tri = (a, b, c) => p.push(...a, ...b, ...c);
      const N = [0.85, 0.02, 0], TL = [-0.75, 0.04, 0], Tp = [0.05, 0.17, 0], Bt = [0.05, -0.15, 0], Lf = [0.05, 0, -0.17], Rt = [0.05, 0, 0.17];
      tri(N, Tp, Lf); tri(N, Rt, Tp); tri(N, Lf, Bt); tri(N, Bt, Rt); tri(TL, Lf, Tp); tri(TL, Tp, Rt); tri(TL, Bt, Lf); tri(TL, Rt, Bt);
      tri([-0.55, 0.04, 0], [-1.0, 0.04, -0.3], [-1.0, 0.04, 0.3]);
      for (const s of [-1, 1]) {
        const r0 = [0.3, 0.02, 0.1 * s], r1 = [-0.2, 0.02, 0.1 * s], e0 = [0.18, 0.07, 0.95 * s], e1 = [-0.3, 0.05, 0.9 * s], tip = [-0.45, 0.0, 1.75 * s], m0 = [-0.05, 0.03, 1.35 * s];
        tri(r0, e0, r1); tri(r1, e0, e1); tri(e0, m0, e1); tri(m0, tip, e1);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      return bake([{ g, c: (x, y, z) => Math.abs(z) > 1.2 ? 0x2a2a2e : (Math.abs(z) > 0.25 ? 0xb9c0c8 : 0xf5f5f2) }]);
    })();
    const flocks = [];
    const mkFlock = (pts, n, speed, y0) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z, y]) => new THREE.Vector3(x, y ?? y0, z)), true, 'centripetal');
      const len = curve.getLength(), f = { curve, len, n, speed, off: [], u: rng() };
      for (let i = 0; i < n; i++) { const row = Math.ceil(i / 2), side = i === 0 ? 0 : (i % 2 ? 1 : -1); f.off.push({ back: row * 2.6 + rng() * 1.2, side: side * row * 2.4 + (rng() - 0.5), up: (rng() - 0.5) * 2.2 + row * 0.3, ph: rng() * TAU, w: 0.6 + rng() * 0.8 }); }
      flocks.push(f); return f;
    };
    {
      const S = k => slots[SL(k)].p, D = (k, r = 76) => { const p = S(k), l = p.length(); return [p.x - p.x / l * r, p.z - p.z / l * r]; };
      const mid = (a, b, k = 0.62) => { const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; return [x * k, z * k]; };
      const H1 = D('harbor', 40), W1 = D('wild', 40), K1 = D('works', 40), M1 = D('dream', 40), O1 = D('odd', 40);
      mkFlock([[...H1, 46], [...mid(H1, W1, 0.9), 36], [...W1, 50], [...D('wild', 95), 32], [0, 0, 40], [...D('harbor', 100), 34]], 11, 13, 40);
      mkFlock([[...K1, 44], [...mid(K1, M1, 0.85), 34], [...M1, 48], [...D('dream', 110), 30], [...D('works', 105), 36]], 9, 12, 40);
      mkFlock([[...O1, 50], [...mid(O1, H1, 0.8), 38], [...D('harbor', 110), 34], [-20, 30, 44], [...D('odd', 100), 36]], 9, 14, 40);
    }
    const NB = flocks.reduce((a, f) => a + f.n, 0) + 5;
    const birds = new THREE.InstancedMesh(birdGeo, birdMat, NB); birds.castShadow = false; birds.frustumCulled = false; group.add(birds);
    const aPh = new Float32Array(NB); for (let i = 0; i < NB; i++) aPh[i] = rng();
    birdGeo.setAttribute('aPh', new THREE.InstancedBufferAttribute(aPh, 1));
    const BIRD_S = 1.35;

    // ------------------------------------------------------------------ dolphins (a pod leaping in the open water) and a sea turtle
    const dolGeo = (() => {
      const N = 18, M = 10, pos = [], idx = [];
      const r = u => u < 0.6 ? 0.07 + 0.38 * Math.pow(Math.sin(u / 0.6 * PI / 2), 1.3) : u < 0.86 ? 0.45 - 0.2 * Math.pow((u - 0.6) / 0.26, 1.6) : u < 0.9 ? 0.25 - 2.6 * (u - 0.86) : Math.max(0.02, 0.15 - 1.4 * (u - 0.9));
      for (let i = 0; i <= N; i++) { const u = i / N, x = -1.7 + 3.4 * u, rr = r(u), cy = (u > 0.88 ? -0.08 : 0) + 0.05 * Math.sin(u * PI);
        for (let j = 0; j < M; j++) { const a = j / M * TAU; pos.push(x, cy + Math.cos(a) * rr * 1.1, Math.sin(a) * rr * 0.92); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = a + M, a1 = i * M + (j + 1) % M, b1 = a1 + M; idx.push(a, b, b1, a, b1, a1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const fin = new THREE.Shape(); fin.moveTo(0.35, 0); fin.quadraticCurveTo(0.0, 0.25, -0.35, 0.62); fin.quadraticCurveTo(-0.25, 0.25, -0.35, 0); fin.closePath();
      const fluke = new THREE.Shape(); fluke.moveTo(0.1, 0); fluke.quadraticCurveTo(-0.2, 0.3, -0.45, 0.65); fluke.quadraticCurveTo(-0.3, 0.2, -0.38, 0); fluke.quadraticCurveTo(-0.3, -0.2, -0.45, -0.65); fluke.quadraticCurveTo(-0.2, -0.3, 0.1, 0);
      const flip = new THREE.Shape(); flip.moveTo(0.12, 0); flip.quadraticCurveTo(0, 0.1, -0.3, 0.42); flip.quadraticCurveTo(-0.12, 0.1, -0.12, 0); flip.closePath();
      const ex = s => new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 4 });
      const bg = 0x5d6f80, belly = 0xcfd6dc;
      return bake([{ g, c: (x, y) => y > -0.06 ? bg : belly }, { g: T(ex(fin), -0.05, 0.42, -0.03), c: bg }, { g: T(ex(fluke), -1.62, 0, -0.03, PI / 2), c: bg },
        { g: T(ex(flip), 0.55, -0.22, 0.32, -0.5, 0.3), c: bg }, { g: T(ex(flip), 0.55, -0.22, -0.32, 0.5, -0.3), c: bg },
        { g: T(sph(0.045, 4, 3), 1.15, 0.12, 0.22), c: 0x111111 }, { g: T(sph(0.045, 4, 3), 1.15, 0.12, -0.22), c: 0x111111 }]);
    })();
    const pod = [];
    const podC = (() => { const a = slots[SL('harbor')].p, b = slots[SL('wild')].p; return { x: (a.x + b.x) * 0.34, z: (a.z + b.z) * 0.34 }; })();
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(dolGeo, bodyMat); m.rotation.order = 'YZX'; m.scale.setScalar(i === 3 ? 0.7 : 1.15); m.castShadow = true; group.add(m);
      pod.push({ m, lat: (i - 1.5) * 3.2 + (rng() - 0.5), lag: i * 2.2 + rng() * 1.5, ph: rng() * 3, per: 2.6 + rng() * 0.6, wasUp: false });
    }
    const crownGeo = (() => { const p = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = (i + 0.5) / 10 * TAU, c = (i + 1) / 10 * TAU;
      p.push(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6, Math.cos(b) * 1.0, 1.0, Math.sin(b) * 1.0, Math.cos(c) * 0.6, 0, Math.sin(c) * 0.6); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; })();
    const SPL = 10, splash = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, flatShading: true, depthWrite: false }), SPL);
    splash.castShadow = false; splash.frustumCulled = false; group.add(splash);
    const spl = { x: new Float32Array(SPL), z: new Float32Array(SPL), t: new Float32Array(SPL).fill(-100), next: 0 };
    const addSplash = (x, z, t) => { const i = spl.next; spl.next = (i + 1) % SPL; spl.x[i] = x; spl.z[i] = z; spl.t[i] = t; };

    // turtle
    const turtle = new THREE.Group(); turtle.rotation.order = 'YZX'; group.add(turtle);
    const flippers = [];
    {
      const sh = new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, PI / 2); T(sh, 0, 0, 0, 0, 0, 0, 1.55, 0.62, 1.2);
      const pl = new THREE.CircleGeometry(1, 12); T(pl, 0, 0.0, 0, PI / 2, 0, 0, 1.5, 1.15, 1);
      const hash = (x, z) => { const k = Math.sin(Math.floor(x * 2.2) * 12.9898 + Math.floor(z * 2.2) * 78.233) * 43758.5; return k - Math.floor(k); };
      const body = bake([{ g: sh, c: (x, y, z) => y < 0.12 ? 0xc9b27a : (hash(x, z) > 0.5 ? 0x5b6b33 : 0x74813e) }, { g: pl, c: 0xd7c58e },
        { g: T(sph(0.38, 8, 6), 1.75, 0.08, 0, 0, 0, 0, 1.25, 0.8, 0.9), c: 0x8a9a5b }, { g: T(sph(0.05, 4, 3), 2.08, 0.2, 0.2), c: 0x111111 }, { g: T(sph(0.05, 4, 3), 2.08, 0.2, -0.2), c: 0x111111 },
        { g: T(new THREE.ConeGeometry(0.2, 0.6, 5), -1.65, 0, 0, 0, 0, PI / 2), c: 0x8a9a5b }]);
      const bm = new THREE.Mesh(body, bodyMat); bm.castShadow = true; turtle.add(bm);
      const fg = bake([{ g: T(sph(0.5, 8, 4), 0, 0, 0.55, 0, 0, 0, 0.55, 0.1, 1.15), c: 0x8a9a5b }]);
      const fgB = bake([{ g: T(sph(0.3, 6, 4), 0, 0, 0.3, 0, 0, 0, 0.6, 0.1, 1.0), c: 0x8a9a5b }]);
      for (const [x, s, front] of [[0.85, 1, 1], [0.85, -1, 1], [-1.0, 1, 0], [-1.0, -1, 0]]) {
        const p = new THREE.Group(); p.position.set(x, 0.0, s * 0.9); const f = new THREE.Mesh(front ? fg : fgB, bodyMat); if (s < 0) f.scale.z = -1; p.add(f); turtle.add(p); flippers.push({ p, s, front });
      }
      turtle.scale.setScalar(1.25);
    }
    const turtleC = (() => { const b = berth(SL('wild'), 0, 98); return { x: b.x, z: b.z }; })();

    // ------------------------------------------------------------------ per-frame
    const scratch = new THREE.Vector3();
    function floatOn(v, t, dt, L, B, follow) {
      const fx = Math.cos(v.yaw), fz = -Math.sin(v.yaw), sx = -fz, sz = fx; // local +z (starboard) in world = (sin yaw, cos yaw)
      const hb = waveHeight(v.x + fx * L * 0.4, v.z + fz * L * 0.4, t), hs = waveHeight(v.x - fx * L * 0.4, v.z - fz * L * 0.4, t);
      const hp = waveHeight(v.x - sx * B * 0.5, v.z - sz * B * 0.5, t), hst = waveHeight(v.x + sx * B * 0.5, v.z + sz * B * 0.5, t);
      const yT = (hb + hs + hp + hst) * 0.25, pT = Math.atan2(hb - hs, L * 0.8) * v.bob, rT = -Math.atan2(hst - hp, B) * v.bob;
      const k = Math.min(1, dt * (follow ?? 5));
      v.y += (yT - v.y) * k; v.pitch += (pT - v.pitch) * k; v.roll += (rT - v.roll) * k;
    }

    function update(t, dt, env) {
      const night = env.night;
      dt = Math.min(dt || 0.016, 0.1);
      winMat.color.copy(WIN_DAY).lerp(WIN_NIGHT, night);
      lampMat.color.setScalar(0.45 + 1.6 * night);
      gpU.uScale.value = (renderer.domElement.height || 760) / (2 * Math.tan(camera.fov * PI / 360));
      birdU.uT.value = t;

      // vessels
      for (const v of vessels) {
        sched(v, t);
        floatOn(v, t, dt, v.L, v.B);
        if (v.extra) v.extra(t, dt, env);
        const o = v.obj;
        let hov = 0;
        if (v === skiff) { hov = 0.15 + 1.1 * night + Math.sin(t * 1.3) * 0.15 * (0.3 + night); }
        o.position.set(v.x, v.y * (v === skiff ? 1 - 0.6 * night : 1) + hov - (v.spd > 0 ? 0 : 0), v.z);
        // squat a little at speed, bow lifts
        o.rotation.set(v.roll + (v.heelNow || 0), v.yaw, v.pitch * (v === skiff ? 1 - 0.6 * night : 1) + Math.min(v.spd, 9) * 0.006);
        o.updateMatrix(); o.matrixWorldNeedsUpdate = true;
      }
      if (skiff) {
        skiffLight.intensity = night * 90;
        skiff.sailMat.emissiveIntensity = 0.15 + 1.6 * night;
        skiff.wake.hover = 0;
      }
      if (paperMat) paperMat.emissiveIntensity = night * (0.55 + 0.08 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23));

      // barge on a tow rope behind the tug
      if (tug && barge) {
        const fx = Math.cos(tug.yaw), fz = -Math.sin(tug.yaw), hx = tug.x - fx * 5.2, hz = tug.z - fz * 5.2, ROPE = 9 + 7;
        if (!barge.init) { barge.x = hx - fx * ROPE; barge.z = hz - fz * ROPE; barge.yaw = tug.yaw; barge.init = true; barge.y = 0; }
        let dx = barge.x - hx, dz = barge.z - hz, l = Math.hypot(dx, dz);
        const px = barge.x, pz = barge.z;
        if (l > ROPE) { barge.x = hx + dx / l * ROPE; barge.z = hz + dz / l * ROPE; }
        barge.spd = Math.hypot(barge.x - px, barge.z - pz) / dt;
        dx = hx - barge.x; dz = hz - barge.z;
        const want = Math.atan2(-dz, dx); if (l > ROPE * 0.9) barge.yaw += wrapA(want - barge.yaw) * Math.min(1, dt * 1.2);
        floatOn(barge, t, dt, barge.L, barge.B, 4);
        const bo = barge.obj; bo.position.set(barge.x, barge.y - 0.05, barge.z); bo.rotation.set(barge.roll, barge.yaw, barge.pitch); bo.updateMatrix();
        // rope from tug bitt to barge bow
        const ax = hx, ay = tug.y + 1.9, az = hz;
        const bfx = Math.cos(barge.yaw), bfz = -Math.sin(barge.yaw), bx = barge.x + bfx * 6.6, bz = barge.z + bfz * 6.6, by = barge.y + 1.2;
        const span = Math.hypot(bx - ax, bz - az), slack = Math.max(0, ROPE + 1.6 - span) * 0.8 + 0.3;
        const tp = towLine.geometry.attributes.position.array;
        for (let i = 0; i < 12; i++) { const k = i / 11; tp[i * 3] = lerp(ax, bx, k); tp[i * 3 + 1] = Math.max(lerp(ay, by, k) - Math.sin(k * PI) * slack, waveHeight(lerp(ax, bx, k), lerp(az, bz, k), t) + 0.05); tp[i * 3 + 2] = lerp(az, bz, k); }
        towLine.geometry.attributes.position.needsUpdate = true;
      }
      // tug smoke
      if (tug && smoke) {
        scratch.set(...tug.smokeAt).applyMatrix4(tug.obj.matrix);
        const rate = tug.docked ? 0.55 : 0.26;
        if (t - smoke.bt[(smoke.next - 1 + smoke.n) % smoke.n] > rate || smoke.bt[(smoke.next - 1 + smoke.n) % smoke.n] > t) {
          const i = smoke.next; smoke.next = (i + 1) % smoke.n; smoke.bx[i] = scratch.x; smoke.by[i] = scratch.y; smoke.bz[i] = scratch.z; smoke.bt[i] = t;
        }
        const d = buoys.dummy;
        for (let i = 0; i < smoke.n; i++) {
          const a = t - smoke.bt[i];
          if (a < 0 || a > smoke.life) { d.scale.setScalar(0.0001); d.position.set(0, -50, 0); }
          else {
            const k = a / smoke.life;
            d.position.set(smoke.bx[i] + a * 1.1, smoke.by[i] + a * 1.7, smoke.bz[i] + a * 0.5);
            d.scale.setScalar((0.45 + a * 0.55) * (k > 0.75 ? 1 - (k - 0.75) / 0.25 * 0.7 : 1));
            d.rotation.set(i, a * 0.4, i * 2);
            smoke.mesh.setColorAt(i, _c.setScalar(lerp(0.32, 0.78, Math.min(1, a * 0.6)) * (1 - 0.75 * night)));
          }
          d.updateMatrix(); smoke.mesh.setMatrixAt(i, d.matrix);
        }
        smoke.mesh.instanceMatrix.needsUpdate = true; smoke.mesh.instanceColor.needsUpdate = true;
      }

      // wakes
      for (const w of wakes) updateWake(w, t, night);

      // buoys
      {
        const d = buoys.dummy;
        buoys.forEach((b, i) => {
          const h = waveHeight(b.x, b.z, t), hx = waveHeight(b.x + 1, b.z, t), hz = waveHeight(b.x, b.z + 1, t);
          b.obj.position.set(b.x, h - 0.1, b.z); b.obj.rotation.set((hz - h) * 0.8 + Math.sin(t * 1.3 + i) * 0.06, i, -(hx - h) * 0.8); b.obj.updateMatrix();
          buoys.im.setMatrixAt(i, b.obj.matrix); buoys.lamp.setMatrixAt(i, b.obj.matrix);
          const on = ((t + b.ph) % 4) < (b.red ? 0.6 : 1.2) ? 1 : 0.08;
          b.blink = on; buoys.lamp.setColorAt(i, _c.setHex(b.red ? 0xff4030 : 0x40ff70).multiplyScalar(0.25 + on * 1.4 * night));
        });
        buoys.im.instanceMatrix.needsUpdate = true; buoys.lamp.instanceMatrix.needsUpdate = true; buoys.lamp.instanceColor.needsUpdate = true;
      }

      // birds
      {
        const d = buoys.dummy; let bi = 0;
        for (const f of flocks) {
          const u0 = ((t * f.speed / f.len + f.u) % 1 + 1) % 1;
          for (const o of f.off) {
            const u = ((u0 - o.back / f.len) % 1 + 1) % 1;
            f.curve.getPointAt(u, scratch); const x0 = scratch.x, y0 = scratch.y, z0 = scratch.z;
            f.curve.getPointAt((u + 0.002) % 1, scratch);
            let tx = scratch.x - x0, tz = scratch.z - z0; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
            const wob = Math.sin(t * o.w + o.ph);
            d.position.set(x0 - tz * (o.side + wob * 0.8), y0 + o.up + Math.sin(t * 0.9 + o.ph) * 0.8, z0 + tx * (o.side + wob * 0.8));
            d.rotation.set(Math.cos(t * o.w + o.ph) * 0.25, Math.atan2(-tz, tx), (scratch.y - y0) * 2);
            d.rotation.order = 'YZX'; d.scale.setScalar(BIRD_S); d.updateMatrix(); birds.setMatrixAt(bi++, d.matrix);
          }
        }
        // gulls hanging around the trawler
        for (let i = 0; i < 5; i++) {
          const a = t * (0.35 + i * 0.04) + i * 1.3, r = 6 + i * 1.6;
          d.position.set(trawler.x + Math.cos(a) * r - Math.cos(trawler.yaw) * 4, 11 + i * 1.3 + Math.sin(t + i) * 1.2, trawler.z + Math.sin(a) * r + Math.sin(trawler.yaw) * 4);
          d.rotation.set(-0.35, -a - PI, 0); d.updateMatrix(); birds.setMatrixAt(bi++, d.matrix);
        }
        birds.instanceMatrix.needsUpdate = true;
      }

      // dolphins: the pod swims a long loop, each one arcing out of the water on its own rhythm
      {
        for (const p of pod) {
          const s = t * 0.05 - p.lag * 0.012, R = 34;
          const cx = podC.x + Math.cos(s * TAU) * R * 1.4, cz = podC.z + Math.sin(s * TAU) * R;
          const tx = -Math.sin(s * TAU) * R * 1.4, tz = Math.cos(s * TAU) * R, tl = Math.hypot(tx, tz);
          const x = cx - tz / tl * p.lat, z = cz + tx / tl * p.lat;
          const ph = ((t + p.ph) % p.per) / p.per, leap = ph < 0.42 ? Math.sin(ph / 0.42 * PI) : 0;
          const yy = -1.6 + leap * 3.6, dy = ph < 0.42 ? Math.cos(ph / 0.42 * PI) : 0;
          p.m.position.set(x, yy + waveHeight(x, z, t) * 0.6, z);
          p.m.rotation.set(0, Math.atan2(-tz, tx), Math.atan2(dy * 3.6 * PI / 0.42, 9) * 0.55 + (ph >= 0.42 ? Math.sin((ph - 0.42) / 0.58 * TAU) * 0.08 : 0));
          const up = yy > -0.2;
          if (up !== p.wasUp) addSplash(x, z, t);
          p.wasUp = up;
        }
        const d = buoys.dummy;
        for (let i = 0; i < SPL; i++) {
          const a = t - spl.t[i];
          if (a < 0 || a > 0.9) d.scale.setScalar(0.0001); else { const k = a / 0.9; d.scale.set(0.6 + k * 1.6, (1 - k) * 1.6 * Math.sin(Math.min(1, k * 3) * PI / 2), 0.6 + k * 1.6); }
          d.position.set(spl.x[i], waveHeight(spl.x[i], spl.z[i], t) - 0.1, spl.z[i]); d.rotation.set(0, i, 0); d.updateMatrix(); splash.setMatrixAt(i, d.matrix);
        }
        splash.instanceMatrix.needsUpdate = true;
      }
      // turtle: paddles a slow circle near Gannet Holm, surfacing to breathe
      {
        const a = t * 0.045, R = 13, x = turtleC.x + Math.cos(a) * R, z = turtleC.z + Math.sin(a) * R;
        const yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
        const surf = smooth(0.2, 0.5, Math.sin(t * 0.12) * 0.5 + 0.5);
        turtle.position.set(x, waveHeight(x, z, t) - 1.1 + surf * 0.85, z); turtle.rotation.set(Math.sin(t * 0.7) * 0.05, yaw, Math.sin(t * 0.9) * 0.05 + (1 - surf) * -0.05);
        for (const f of flippers) { const s = Math.sin(t * 1.6 + (f.front ? 0 : 1.2)); f.p.rotation.set(f.s * (f.front ? 0.5 * s : 0.25 * s), f.front ? -0.35 + 0.35 * s : 0.3, 0); }
      }

      // sparkles behind the dream-skiff
      if (skiff) {
        sparkle.acc += dt * (skiff.spd > 0.5 ? 14 : 4);
        const fx = Math.cos(skiff.yaw), fz = -Math.sin(skiff.yaw);
        while (sparkle.acc > 1) { sparkle.acc -= 1; const i = sparkle.next; sparkle.next = (i + 1) % sparkle.n;
          sparkle.x[i] = skiff.x - fx * 4 + (rng() - 0.5) * 2; sparkle.z[i] = skiff.z - fz * 4 + (rng() - 0.5) * 2; sparkle.y[i] = skiff.obj.position.y + 0.3 + rng() * 1.5; sparkle.t[i] = t; }
        for (let i = 0; i < sparkle.n; i++) {
          const a = t - sparkle.t[i], k = clamp(1 - a / 3.2, 0, 1), g = sparkle.i0 + i, tw = 0.6 + 0.4 * Math.sin(t * 13 + i * 2.1);
          gpPos[g * 3] = sparkle.x[i]; gpPos[g * 3 + 1] = sparkle.y[i] + a * 0.7; gpPos[g * 3 + 2] = sparkle.z[i];
          const br = k * tw * (0.35 + 0.9 * night);
          gpCol[g * 3] = 0.8 * br; gpCol[g * 3 + 1] = 0.7 * br; gpCol[g * 3 + 2] = 1.0 * br; gpSize[g] = 0.9;
        }
      }
      // halos follow their lights
      for (const h of halos) {
        scratch.set(h.lx, h.ly, h.lz).applyMatrix4(h.obj.matrix);
        const g = h.i; gpPos[g * 3] = scratch.x; gpPos[g * 3 + 1] = scratch.y; gpPos[g * 3 + 2] = scratch.z;
        let k = night;
        if (h.mode === 1) k = night * (h.obj && buoysBlink(h));
        else if (h.mode === 2) k = 0.12 + 0.95 * night;
        else if (h.mode === 3) k = night * (0.75 + 0.15 * Math.sin(t * 11 + h.ph) + 0.1 * Math.sin(t * 27 + h.ph));
        gpCol[g * 3] = h.r * k; gpCol[g * 3 + 1] = h.g * k; gpCol[g * 3 + 2] = h.b * k; gpSize[g] = h.size;
      }
      gpGeo.attributes.position.needsUpdate = true; gpGeo.attributes.aCol.needsUpdate = true; gpGeo.attributes.aSize.needsUpdate = true;
      gpGeo.setDrawRange(0, gpN);
    }
    const blinkMap = new Map(); for (const b of buoys) blinkMap.set(b.h, b);
    function buoysBlink(h) { const b = blinkMap.get(h); return b ? b.blink : 1; }

    // warm-up so everything is in place on the first frame
    for (const v of vessels) { sched(v, 0); v.obj.position.set(v.x, 0, v.z); v.obj.rotation.y = v.yaw; v.obj.updateMatrix(); }
    return { group, update };
  },
};
