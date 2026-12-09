// Weather over the archipelago: drifting low-poly cumulus, a dawn fog bank, an afternoon rain
// squall followed by a rainbow, and a night thunderstorm with lightning.
// The schedule follows the time of day (a day lasts 4 minutes). If time is paused, the weather
// keeps cycling on its own clock. Force a state with ?weather=clear|fog|rain|rainbow|storm
// (or ?weather=0.55 to pin the weather clock to a schedule position).

const STATES = {            // target weights: cover, fog, rain, storm, rainbow
  clear:   [0.55, 0, 0, 0, 0],
  fog:     [0.2, 1, 0, 0, 0],
  rain:    [1, 0.15, 1, 0, 0],
  rainbow: [0.5, 0, 0, 0, 1],
  storm:   [1, 0.25, 0.9, 1, 0],
};

export default {
  name: 'Weather',
  author: 'meteorologist',
  build(ctx) {
    const { THREE, rng, scene, camera, islands, lights, fog, sky, ocean, stars } = ctx;
    const group = new THREE.Group();
    group.name = 'weather';
    const ss = (a, b, x) => { const k = Math.min(Math.max((x - a) / (b - a), 0), 1); return k * k * (3 - 2 * k); };
    const bump = (c, a, b, r) => ss(a, a + r, c) * (1 - ss(b - r, b, c));
    const nearIsland = (x, z, m) => islands.some(i => Math.hypot(x - i.position.x, z - i.position.z) < i.radius + m);

    // ---------- forced state ----------
    let forced = null, pinned = null;
    try {
      const w = new URLSearchParams(location.search).get('weather');
      if (w && STATES[w]) forced = STATES[w];
      else if (w && !isNaN(parseFloat(w))) pinned = ((parseFloat(w) % 1) + 1) % 1;
    } catch (e) { /* no location (tests) */ }

    // ---------- soft alpha textures (built once) ----------
    function softTexture(lumpy) {
      const N = 64, d = new Uint8Array(N * N * 4);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / (N - 1) * 2 - 1, v = y / (N - 1) * 2 - 1, ang = Math.atan2(v, u);
        const edge = lumpy ? 0.78 + 0.1 * Math.sin(ang * 3 + 1) + 0.07 * Math.sin(ang * 7 + 2) : 0.92;
        const r = Math.hypot(u, v) / edge;
        const a = (1 - ss(lumpy ? 0.15 : 0.45, 1, r)) * 255;
        d.set([a, a, a, 255], (y * N + x) * 4);   // alphaMap reads the green channel
      }
      const tex = new THREE.DataTexture(d, N, N);
      tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
      return tex;
    }
    const flatPlane = new THREE.PlaneGeometry(1, 1); flatPlane.rotateX(-Math.PI / 2);

    // ---------- cumulus clouds ----------
    // Each variant is a hand-arranged cluster of jittered icosahedra with a flattened base and
    // vertex colours that darken toward the belly, so the low-poly shapes read as volumes.
    const hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
    function cloudGeometry() {
      const blobs = [];
      const n = 4 + Math.floor(rng() * 3), L = 46 + rng() * 40;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        blobs.push([-L / 2 + L * u + (rng() - 0.5) * 6, 2, (rng() - 0.5) * 12, 11 + 11 * Math.sin(Math.PI * u) + rng() * 4]);
      }
      const tops = 1 + Math.floor(rng() * 3);
      for (let i = 0; i < tops; i++) blobs.push([(rng() - 0.5) * L * 0.45, 13 + rng() * 9, (rng() - 0.5) * 8, 14 + rng() * 7]);
      blobs.push([(rng() - 0.5) * L * 0.5, 4, 13 + rng() * 4, 9 + rng() * 4]);
      blobs.push([(rng() - 0.5) * L * 0.5, 4, -13 - rng() * 4, 9 + rng() * 4]);
      const pos = [], col = [];
      for (const [bx, by, bz, r] of blobs) {
        const g = new THREE.IcosahedronGeometry(r, 1);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          const j = 1 + (hash(Math.round(x * 100) + bx, Math.round(y * 100) + by, Math.round(z * 100) + bz) - 0.5) * 0.22;
          let wx = bx + x * j * 1.12, wy = by + y * j * 0.9, wz = bz + z * j;
          if (wy < 0) wy *= 0.18;                       // flat cumulus base
          pos.push(wx, wy, wz);
          const k = ss(-2, 34, wy);
          col.push(0.70 + 0.30 * k, 0.74 + 0.26 * k, 0.84 + 0.16 * k);
        }
        g.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();   // non-indexed -> faceted
      geo.computeBoundingBox();
      return geo;
    }
    const cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, color: 0xffffff, emissive: 0x000000 });
    const VARIANTS = 6, PER = 8, SPAN = 800;
    const clouds = [];
    const cloudMeshes = [];
    // soft shadows on the sea under each cloud (real shadow-map shadows read as black holes)
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x0a2232, alphaMap: softTexture(false), transparent: true, opacity: 0.3, depthWrite: false });
    const shadowMesh = new THREE.InstancedMesh(flatPlane, shadowMat, VARIANTS * PER);
    shadowMesh.castShadow = false; shadowMesh.receiveShadow = false; shadowMesh.frustumCulled = false; shadowMesh.renderOrder = 1;
    group.add(shadowMesh);
    let cloudTris = 0;
    for (let v = 0; v < VARIANTS; v++) {
      const geo = cloudGeometry();
      cloudTris += geo.attributes.position.count / 3 * PER;
      const im = new THREE.InstancedMesh(geo, cloudMat, PER);
      im.castShadow = false; im.receiveShadow = false;
      const bb = geo.boundingBox, fx = (bb.max.x - bb.min.x) * 1.15, fz = (bb.max.z - bb.min.z) * 1.25; im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(im); cloudMeshes.push(im);
      for (let i = 0; i < PER; i++) {
        clouds.push({ im, i, x: (rng() * 2 - 1) * SPAN, z: (rng() * 2 - 1) * SPAN, y: 125 + rng() * 55,
          s: 0.8 + rng() * 0.6, rot: rng() * Math.PI * 2, th: rng() * 0.9, sp: 0.8 + rng() * 0.4, fx, fz, o: 1 });
      }
    }
    // a few fixed clouds sit where the overview always sees them, the rest drift freely
    clouds.sort((a, b) => a.th - b.th);

    // ---------- fog wisps: low flattened banks between the islands ----------
    const WISPS = 44;
    const wispMat = new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: softTexture(true), transparent: true, opacity: 0, depthWrite: false });
    const wispMesh = new THREE.InstancedMesh(flatPlane, wispMat, WISPS);
    wispMesh.castShadow = false; wispMesh.receiveShadow = false; wispMesh.frustumCulled = false;
    wispMesh.renderOrder = 2;
    group.add(wispMesh);
    const wisps = [];
    for (let tries = 0; wisps.length < WISPS && tries < 2000; tries++) {
      const a = rng() * Math.PI * 2, r = rng() < 0.25 ? rng() * 120 : 140 + rng() * 420;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, sx = 90 + rng() * 110;
      if (nearIsland(x, z, sx * 0.28)) continue;
      wisps.push({ a, r, y: 3.5 + (wisps.length % 4) * 4.5, sx, sz: sx * (0.45 + rng() * 0.3), ph: rng() * 6.28, rot: rng() * Math.PI });
    }

    // ---------- rain: streaks that wrap around a box in front of the camera ----------
    const DROPS = 2600, RW = 520, RH = 240;
    const rpos = new Float32Array(DROPS * 6), rend = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) {
      const x = rng() * RW, y = rng() * RH, z = rng() * RW;
      rpos.set([x, y, z, x, y, z], i * 6); rend[i * 2] = 0; rend[i * 2 + 1] = 1;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
    rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rend, 1));
    const rainU = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(6, 2) },
      uOpacity: { value: 0 }, uColor: { value: new THREE.Color(0xc8d6e4) } };
    const rainMat = new THREE.ShaderMaterial({
      uniforms: rainU, transparent: true, depthWrite: false, fog: false,
      vertexShader: `uniform float uTime; uniform vec3 uCenter; uniform vec2 uWind; attribute float aEnd; varying float vA;
        void main(){
          vec3 p = position;
          float fall = 190.0;
          p.y = mod(p.y - uTime * fall, ${RH.toFixed(1)});
          p.x = mod(p.x - uCenter.x + ${(RW / 2).toFixed(1)} + uWind.x * (${RH.toFixed(1)} - p.y) * 0.03, ${RW.toFixed(1)}) + uCenter.x - ${(RW / 2).toFixed(1)};
          p.z = mod(p.z - uCenter.z + ${(RW / 2).toFixed(1)} + uWind.y * (${RH.toFixed(1)} - p.y) * 0.03, ${RW.toFixed(1)}) + uCenter.z - ${(RW / 2).toFixed(1)};
          p += aEnd * vec3(uWind.x * 0.06, 7.0, uWind.y * 0.06);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          vA = (0.35 + 0.65 * aEnd) * smoothstep(8.0, 40.0, d) * (1.0 - smoothstep(380.0, 620.0, d)) * smoothstep(0.0, 25.0, p.y);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying float vA;
        void main(){ gl_FragColor = vec4(uColor, uOpacity * vA); }`,
    });
    const rain = new THREE.LineSegments(rainGeo, rainMat);
    rain.frustumCulled = false; rain.renderOrder = 3; rain.castShadow = false;
    group.add(rain);

    // ---------- lightning: a jagged ribbon bolt plus one point light ----------
    const BOLT = 16, BRANCH = 7, QUADS = (BOLT - 1) + (BRANCH - 1);
    const boltPos = new Float32Array(QUADS * 6 * 3);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3));
    const boltMat = new THREE.MeshBasicMaterial({ color: 0xe8e4ff, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const bolt = new THREE.Mesh(boltGeo, boltMat);
    bolt.frustumCulled = false; bolt.castShadow = false; bolt.visible = false;
    group.add(bolt);
    const flashLight = new THREE.PointLight(0xc4ccff, 0, 900, 1);
    group.add(flashLight);
    const pts = []; for (let i = 0; i < BOLT + BRANCH; i++) pts.push(new THREE.Vector3());
    const right = new THREE.Vector3(), fwd = new THREE.Vector3(), tmpV = new THREE.Vector3();
    function writeRibbon(off, a, b, w) {
      // quad from a to b, widened along `right`
      const ax0 = a.x - right.x * w, az0 = a.z - right.z * w, ax1 = a.x + right.x * w, az1 = a.z + right.z * w;
      const bw = w * 0.85;
      const bx0 = b.x - right.x * bw, bz0 = b.z - right.z * bw, bx1 = b.x + right.x * bw, bz1 = b.z + right.z * bw;
      boltPos.set([ax0, a.y, az0, ax1, a.y, az1, bx1, b.y, bz1, ax0, a.y, az0, bx1, b.y, bz1, bx0, b.y, bz0], off);
    }
    function strike() {
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      let x = 0, z = 0;
      for (let k = 0; k < 12; k++) {
        const ang = Math.atan2(fwd.z, fwd.x) + (rng() - 0.5) * 1.1, d = 280 + rng() * 420;
        x = camera.position.x + Math.cos(ang) * d; z = camera.position.z + Math.sin(ang) * d;
        if (!nearIsland(x, z, 15)) break;
      }
      right.set(-fwd.z, 0, fwd.x);
      const top = 150 + rng() * 25;
      for (let i = 0; i < BOLT; i++) {
        const u = i / (BOLT - 1);
        const j = i === 0 || i === BOLT - 1 ? 0 : 1;
        pts[i].set(x + (rng() - 0.5) * 16 * j + right.x * Math.sin(u * 5) * 6, top * (1 - u), z + (rng() - 0.5) * 16 * j + right.z * Math.sin(u * 5) * 6);
      }
      let off = 0;
      for (let i = 0; i < BOLT - 1; i++) { writeRibbon(off, pts[i], pts[i + 1], 1.4); off += 18; }
      const root = pts[4 + Math.floor(rng() * 4)], dir = rng() < 0.5 ? -1 : 1;
      pts[BOLT].copy(root);
      for (let i = 1; i < BRANCH; i++) {
        pts[BOLT + i].copy(pts[BOLT + i - 1]);
        pts[BOLT + i].x += right.x * dir * (7 + rng() * 6) + (rng() - 0.5) * 6;
        pts[BOLT + i].z += right.z * dir * (7 + rng() * 6) + (rng() - 0.5) * 6;
        pts[BOLT + i].y -= 9 + rng() * 6;
      }
      for (let i = 0; i < BRANCH - 1; i++) { writeRibbon(off, pts[BOLT + i], pts[BOLT + i + 1], 0.8 * (1 - i / BRANCH)); off += 18; }
      boltGeo.attributes.position.needsUpdate = true;
      flashLight.position.set(x, 110, z);
    }

    // ---------- rainbow ----------
    const RB_IN = 300, RB_OUT = 336;
    const rbGeo = new THREE.RingGeometry(RB_IN, RB_OUT, 96, 1, 0, Math.PI);
    const rbU = { uOpacity: { value: 0 } };
    const rbMat = new THREE.ShaderMaterial({
      uniforms: rbU, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uOpacity; varying vec2 vP;
        vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        void main(){
          float t = (length(vP) - ${RB_IN.toFixed(1)}) / ${(RB_OUT - RB_IN).toFixed(1)};
          vec3 c = hue((1.0 - t) * 0.78);
          float a = pow(sin(3.14159 * t), 0.7) * (0.5 + 0.5 * smoothstep(120.0, 290.0, vP.y));
          gl_FragColor = vec4(c * a * uOpacity, 1.0); }`,
    });
    const rainbow = new THREE.Mesh(rbGeo, rbMat);
    rainbow.castShadow = false; rainbow.frustumCulled = false; rainbow.visible = false; rainbow.renderOrder = -1;
    group.add(rainbow);

    // ---------- state ----------
    const W = [0, 0, 0, 0, 0];           // smoothed weights: cover, fog, rain, storm, rainbow
    const T = [0, 0, 0, 0, 0];
    let clock = 0, lastPhase = -1, first = true, nextStrike = 3, flash = 0, flashT = 9, pulses = 0;
    const base = { near: fog.near, far: fog.far };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0);
    const cA = new THREE.Color(), cB = new THREE.Color();
    const slate = new THREE.Color(0x58626e), stormSlate = new THREE.Color(0x2a3140), flashCol = new THREE.Color(0xd8dcff);
    const pearl = new THREE.Color(0xe4e9ec), rainSea = new THREE.Color(0x2d5866), white = new THREE.Color(1, 1, 1);
    const cloudGrey = new THREE.Color(0x7e8896), cloudStorm = new THREE.Color(0x4b5363);
    let windA = 0.6;
    // overcast-mix a colour toward a grey of similar brightness, then darken
    function overcast(c, target, k, dark) {
      const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
      cA.copy(target).multiplyScalar(0.6 + l * 0.9);
      c.lerp(cA, k).multiplyScalar(1 - dark);
    }

    function schedule(c) {
      const cs = c < 0.3 ? c + 1 : c;
      const fogW = bump(c, 0.19, 0.36, 0.06);
      const rainW = bump(c, 0.47, 0.60, 0.045);
      const rbW = bump(c, 0.585, 0.70, 0.035);
      const stW = bump(cs, 0.84, 1.07, 0.05);
      T[0] = Math.min(1, 0.52 + 0.48 * rainW + 0.66 * stW + 0.15 * rbW - 0.15 * fogW);
      T[1] = Math.max(fogW, 0.25 * stW, 0.12 * rainW);
      T[2] = Math.max(rainW, 0.9 * stW);
      T[3] = stW;
      T[4] = rbW;
    }

    return {
      group,
      update(t, dt, env) {
        // ----- which weather? -----
        if (forced) for (let i = 0; i < 5; i++) T[i] = forced[i];
        else {
          if (pinned !== null) clock = pinned;
          else if (Math.abs(env.phase - lastPhase) > 1e-6 || first) clock = env.phase;   // time is running (or slider moved)
          else clock = (clock + dt / 240) % 1;                                              // paused: keep cycling
          lastPhase = env.phase;
          schedule(clock);
        }
        const k = first ? 1 : Math.min(1, dt * 0.6);
        for (let i = 0; i < 5; i++) W[i] += (T[i] - W[i]) * k;
        first = false;
        const [cover, fogW, rainW, stormW, rbW] = W;
        const night = env.night, day = 1 - night;
        const heavy = Math.max(rainW, stormW);

        // ----- lightning -----
        flashT += dt;
        if (stormW > 0.3) {
          nextStrike -= dt * stormW;
          if (nextStrike <= 0) { strike(); flashT = 0; pulses = 1 + Math.floor(rng() * 3); nextStrike = 1.5 + rng() * 4.5; }
        }
        flash = 0;
        for (let p = 0; p < pulses; p++) { const s = flashT - p * 0.13; if (s >= 0) flash = Math.max(flash, Math.exp(-s * 14) * (1 - p * 0.2)); }
        flash *= Math.min(1, stormW * 1.5);
        bolt.visible = flash > 0.04;
        boltMat.opacity = Math.min(1, flash * 1.6);
        flashLight.intensity = flash * 900;

        // ----- sky, fog, lights, ocean (all scaled from this frame's palette values) -----
        const top = sky.uTop.value, hor = sky.uHorizon.value;
        overcast(top, stormW > rainW ? stormSlate : slate, heavy * 0.75, heavy * 0.18 * day);
        overcast(hor, slate, heavy * 0.6, heavy * 0.12 * day);
        // fog: pale pearl that keeps the time-of-day tint (peach at dawn)
        cB.copy(hor).lerp(pearl, 0.5 * day).multiplyScalar(0.95 + 0.2 * day);
        top.lerp(cB, fogW * 0.55);
        hor.lerp(cB, fogW * 0.85);
        top.lerp(flashCol, flash * 0.45); hor.lerp(flashCol, flash * 0.3);
        sky.uSunCol.value.multiplyScalar(1 - 0.85 * heavy - 0.4 * fogW);
        fog.color.copy(hor);
        fog.near = base.near * (1 - 0.72 * fogW - 0.35 * heavy);
        fog.far = base.far * (1 - 0.32 * fogW - 0.25 * heavy);
        stars.material.opacity *= 1 - Math.min(1, heavy * 1.1 + fogW * 0.5);
        lights.sun.intensity *= 1 - 0.62 * heavy - 0.25 * fogW;
        lights.moon.intensity *= 1 - 0.5 * heavy;
        lights.hemi.intensity *= 1 - 0.12 * heavy;
        lights.hemi.intensity += flash * 1.2;
        lights.hemi.color.lerp(flashCol, flash);
        overcast(ocean.material.color, rainSea, heavy * 0.5, heavy * 0.1);
        ocean.material.color.lerp(cB, fogW * 0.4);
        lights.hemi.intensity *= 1 + 0.35 * fogW;

        // ----- clouds -----
        windA += dt * 0.004;
        const wx = Math.cos(windA) * 5, wz = Math.sin(windA) * 5;
        cloudMat.color.copy(white).lerp(cloudGrey, rainW * 0.85).lerp(cloudStorm, stormW * 0.9);
        cloudMat.emissive.copy(hor).multiplyScalar(0.32 * (1 - 0.5 * heavy) + 0.15 * night);
        cloudMat.emissive.r += 0.025 * night; cloudMat.emissive.g += 0.03 * night; cloudMat.emissive.b += 0.05 * night;
        cloudMat.emissive.lerp(flashCol, flash * 0.6);
        const sd = env.sunDir, sy = Math.max(sd.y, 0.35);
        shadowMat.opacity = 0.3 * day * (1 - 0.75 * heavy) * (1 - fogW);
        let si = 0;
        const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
        for (const c of clouds) {
          c.x += wx * c.sp * dt * (1 + heavy); c.z += wz * c.sp * dt * (1 + heavy);
          if (c.x > SPAN) c.x -= 2 * SPAN; else if (c.x < -SPAN) c.x += 2 * SPAN;
          if (c.z > SPAN) c.z -= 2 * SPAN; else if (c.z < -SPAN) c.z += 2 * SPAN;
          const edge = 1 - ss(SPAN * 0.78, SPAN, Math.max(Math.abs(c.x), Math.abs(c.z)));
          const show = ss(c.th, c.th + 0.12, cover);
          const dist = Math.hypot(c.x - cx, c.y - cy, c.z - cz);
          const near = ss(150, 320, dist);
          // keep the islands readable: clouds between the camera and an island shrink away
          let clearView = 1;
          for (const isl of islands) {
            const px = isl.position.x - cx, py = 25 - cy, pz = isl.position.z - cz;
            const qx = c.x - cx, qy = c.y - cy, qz = c.z - cz;
            const u = Math.min(1, Math.max(0, (qx * px + qy * py + qz * pz) / (px * px + py * py + pz * pz)));
            const ddx = qx - px * u, ddy = qy - py * u, ddz = qz - pz * u;
            clearView = Math.min(clearView, ss(28, 80, Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz)));
          }
          c.o += (clearView - c.o) * Math.min(1, dt * 1.5);
          const s = c.s * edge * show * near * c.o * (1 + 0.35 * heavy);
          sc.set(s * (1 + 0.15 * heavy), s * (0.95 + 0.04 * Math.sin(t * 0.2 + c.rot)), s);
          q.setFromAxisAngle(yAxis, c.rot);
          pv.set(c.x, c.y - 15 * heavy, c.z);
          m4.compose(pv, q, s < 0.001 ? sc.set(0, 0, 0) : sc);
          c.im.setMatrixAt(c.i, m4);
          const ss2 = s < 0.001 ? 0 : s;
          pv.set(c.x - sd.x * c.y / sy, 3.3, c.z - sd.z * c.y / sy);
          sc.set(c.fx * ss2, 1, c.fz * ss2);
          m4.compose(pv, q, sc);
          shadowMesh.setMatrixAt(si++, m4);
        }
        shadowMesh.instanceMatrix.needsUpdate = true;
        shadowMesh.visible = shadowMat.opacity > 0.01;
        for (const im of cloudMeshes) im.instanceMatrix.needsUpdate = true;

        // ----- fog wisps -----
        wispMesh.visible = fogW > 0.01;
        if (wispMesh.visible) {
          wispMat.opacity = 0.5 * fogW;
          wispMat.color.copy(cB).multiplyScalar(1.08);
          const roll = 1 + 0.9 * (1 - fogW);
          for (let i = 0; i < wisps.length; i++) {
            const w = wisps[i];
            const a = w.a + Math.sin(t * 0.05 + w.ph) * 0.04;
            pv.set(Math.cos(a) * w.r * roll, w.y, Math.sin(a) * w.r * roll);
            const g = 0.3 + 0.7 * fogW;
            sc.set(w.sx * g * (1 + 0.08 * Math.sin(t * 0.3 + w.ph)), 1, w.sz * g);
            q.setFromAxisAngle(yAxis, w.rot + a);
            m4.compose(pv, q, sc);
            wispMesh.setMatrixAt(i, m4);
          }
          wispMesh.instanceMatrix.needsUpdate = true;
        }

        // ----- rain -----
        rain.visible = rainW > 0.02;
        if (rain.visible) {
          camera.getWorldDirection(tmpV); tmpV.y = 0; tmpV.normalize();
          rainU.uCenter.value.set(cx + tmpV.x * 200, 0, cz + tmpV.z * 200);
          rainU.uTime.value = t;
          rainU.uWind.value.set(wx * (1 + stormW), wz * (1 + stormW));
          rainU.uOpacity.value = rainW * (0.32 + 0.25 * day) + flash * 0.4;
          rainU.uColor.value.setRGB(0.78, 0.84, 0.9).multiplyScalar(0.55 + 0.45 * day);
        }

        // ----- rainbow, opposite the sun -----
        rainbow.visible = rbW > 0.01 && env.sunDir.y > -0.05;
        if (rainbow.visible) {
          tmpV.set(-env.sunDir.x, 0, -env.sunDir.z).normalize();
          rainbow.position.set(tmpV.x * 560, -140, tmpV.z * 560);
          rainbow.lookAt(cx, -140, cz);
          rbU.uOpacity.value = rbW * 0.42 * day;
        }
      },
      triangles: () => Math.round(cloudTris + WISPS * 80 + QUADS * 2 + 192),
    };
  },
};
