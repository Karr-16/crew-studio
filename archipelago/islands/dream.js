// Moonwell: a pale twisted tree cradles a captured moon; the sea falls upward to fill it.
export default {
  name: 'Moonwell',
  author: 'dreamer',
  color: '#b9a8ff',
  blurb: 'A pale tree has caught the moon in its branches, and the sea falls upward to fill it. Come at night, when the crystals wake and the fireflies come out.',
  build({ THREE, rng, R, H }) {
    const group = new THREE.Group();
    const U = { uTime: { value: 0 }, uNight: { value: 0 } };
    const TAU = Math.PI * 2;
    const MOON_Y = 41, MOON_R = 8;

    // ---------- helpers ----------
    const p1 = rng() * TAU, p2 = rng() * TAU, p3 = rng() * TAU;
    const noise = (x, z) => Math.sin(x * 0.15 + p1) * Math.sin(z * 0.13 + p2) * 1.2 + Math.sin((x + z) * 0.31 + p3) * 0.5;
    const hill = r => 6 * Math.exp(-((r / 13) ** 2)) + 7 * (1 - Math.min(1, (r / 44)) ** 2.2) - 1.5;

    function taperTube(curve, segs, radial, rFn) {
      const frames = curve.computeFrenetFrames(segs, false);
      const pos = [], uv = [], idx = [];
      const P = new THREE.Vector3();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs; curve.getPointAt(u, P);
        const N = frames.normals[i], B = frames.binormals[i], r = rFn(u);
        for (let j = 0; j <= radial; j++) {
          const v = (j / radial) * TAU, c = Math.cos(v), s = Math.sin(v);
          pos.push(P.x + (N.x * c + B.x * s) * r, P.y + (N.y * c + B.y * s) * r, P.z + (N.z * c + B.z * s) * r);
          uv.push(u, j / radial);
        }
      }
      for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
        const a = i * (radial + 1) + j, b = a + radial + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }

    function glowTexture(inner, outer) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, inner); g.addColorStop(0.25, inner); g.addColorStop(1, outer);
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }

    // Emissive tinted by instance colour + iridescent rim shimmer (per-instance glow).
    function shimmerize(mat, rimAmt) {
      mat.onBeforeCompile = sh => {
        sh.uniforms.uTime = U.uTime; sh.uniforms.uNight = U.uNight;
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uNight;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            #if defined(USE_INSTANCING_COLOR) || defined(USE_COLOR)
              totalEmissiveRadiance *= vColor;
            #endif
            float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
            vec3 irid = 0.5 + 0.5 * cos(6.2831 * (fr * 1.3 + uTime * 0.07 + vViewPosition.y * 0.02 + vec3(0.0, 0.33, 0.67)));
            totalEmissiveRadiance += irid * fr * (${rimAmt.toFixed(2)} + 0.9 * uNight);`);
      };
      return mat;
    }

    // ---------- the island ----------
    {
      const g = new THREE.IcosahedronGeometry(1, 4);
      const p = g.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i) * 44, y = p.getY(i), z = p.getZ(i) * 44;
        const r = Math.hypot(x, z);
        if (y >= 0) {
          const fade = Math.min(1, Math.max(0, (r - 7) / 8)) * Math.min(1, Math.max(0, (46 - r) / 10));
          y = hill(r) + noise(x, z) * fade * 1.4;
        } else {
          x *= 1 + y * 0.25; z *= 1 + y * 0.25;
          y = -1.5 + y * 16 + noise(z, x) * 1.5;
        }
        p.setXYZ(i, x, y, z);
      }
      const cS = new THREE.Color(), tmp = new THREE.Color();
      for (let f = 0; f < p.count; f += 3) {
        const cx = (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3, cy = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3, cz = (p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3;
        const r = Math.hypot(cx, cz), n = noise(cx * 2.1, cz * 1.7);
        if (cy < -1.2) cS.setHex(0x34506a);
        else if (cy < 1.4) cS.setHex(0xe3d8ee);
        else if (n > 0.95 && r > 12) cS.setHex(0x9a94bd);
        else { cS.setHex(0x3f8f8c).lerp(tmp.setHex(0x7d8fe0), Math.min(1, Math.max(0, (cy - 2) / 8))); }
        cS.offsetHSL(0, 0, (rng() - 0.5) * 0.05);
        for (let k = 0; k < 3; k++) col.push(cS.r, cS.g, cS.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const land = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
      group.add(land);
    }

    // ---------- the moon-holding tree ----------
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xe6e0f2, roughness: 0.65, flatShading: true, emissive: 0x6f7cff, emissiveIntensity: 0 });
    const strandCurves = [];
    {
      const N = 7;
      for (let k = 0; k < N; k++) {
        const a0 = (k / N) * TAU + rng() * 0.2, over = k % 2 === 0;
        const spec = [[13, hill(13) - 0.8], [8, hill(8) + 1.2], [2.6, 15], [2.2, 21], [3.6, 27], [8.5, 32.5], [10.6, 38], [10.8, 44]];
        if (over) spec.push([8.2, 49.5], [3.5, 53.5], [0.8, 54.5]);
        else spec.push([12.5, 48.5], [16, 50], [18, 48.5]);
        const pts = spec.map(([r, y]) => { const a = a0 + y * 0.05; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
        const curve = new THREE.CatmullRomCurve3(pts);
        strandCurves.push({ curve, over });
        const g = taperTube(curve, 48, 6, u => (u < 0.12 ? 1.7 - u * 3 : 1.35 - u * 1.0));
        group.add(new THREE.Mesh(g, woodMat));
      }
      const core = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.2, 20, 7), woodMat);
      core.position.y = 15; group.add(core);
    }

    // blossoms along the cage and drooping tips (instanced, glow at night)
    const blossomMat = shimmerize(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.1 }), 0.15);
    const blossoms = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.85, 0), blossomMat, 170);
    blossoms.castShadow = false;
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), P = new THREE.Vector3(), c = new THREE.Color();
      const pal = [0xffb6e1, 0xd7b8ff, 0xfff0fa, 0xa6e8ff];
      for (let i = 0; i < 170; i++) {
        const { curve, over } = strandCurves[i % strandCurves.length];
        const u = over ? 0.55 + rng() * 0.4 : 0.6 + rng() * 0.4;
        curve.getPointAt(u, P);
        P.x += (rng() - 0.5) * 2.4; P.y += (rng() - 0.5) * 2 - 0.4; P.z += (rng() - 0.5) * 2.4;
        if (P.distanceTo(new THREE.Vector3(0, MOON_Y, 0)) < MOON_R + 0.8) P.multiplyScalar(1.15);
        q.setFromEuler(new THREE.Euler(rng() * 3, rng() * 3, rng() * 3));
        const sc = 0.6 + rng() * 0.9; s.set(sc, sc, sc);
        blossoms.setMatrixAt(i, m.compose(P, q, s));
        blossoms.setColorAt(i, c.setHex(pal[Math.floor(rng() * pal.length)]));
      }
    }
    group.add(blossoms);

    // ---------- the captured moon ----------
    const moonTex = (() => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d');
      x.fillStyle = '#eef0fa'; x.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 26; i++) {
        const cx = rng() * 512, cy = 30 + rng() * 196, r = 8 + rng() * 34;
        x.fillStyle = `rgba(150,160,205,${0.18 + rng() * 0.25})`;
        x.beginPath(); x.ellipse(cx, cy, r, r * 0.8, 0, 0, TAU); x.fill();
      }
      for (let i = 0; i < 90; i++) {
        const cx = rng() * 512, cy = 20 + rng() * 216, r = 2 + rng() * 7;
        x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 1.5;
        x.fillStyle = 'rgba(140,150,200,0.35)';
        x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); x.stroke();
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const moonMat = new THREE.MeshStandardMaterial({ map: moonTex, emissive: 0xdfe6ff, emissiveMap: moonTex, emissiveIntensity: 0.35, roughness: 0.9 });
    const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(MOON_R, 4), moonMat);
    moon.position.y = MOON_Y; moon.castShadow = false; group.add(moon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(220,230,255,0.9)', 'rgba(120,140,255,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.2 }));
    halo.scale.set(44, 44, 1); halo.position.y = MOON_Y; group.add(halo);
    const moonLight = new THREE.PointLight(0xc8d4ff, 0, 140, 1.6); moonLight.position.y = MOON_Y; group.add(moonLight);

    // ---------- the upward waterfall ----------
    const streamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(30, -3, -30), new THREE.Vector3(29, 6, -29), new THREE.Vector3(24, 19, -23),
      new THREE.Vector3(15, 31, -14), new THREE.Vector3(7, 38.5, -6.5), new THREE.Vector3(0, MOON_Y, 0),
    ]);
    const streamUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uNight: { value: 0 } }]);
    const streamMat = new THREE.ShaderMaterial({
      uniforms: streamUniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        #include <fog_pars_vertex>
        void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = -mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uTime; uniform float uNight; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        #include <fog_pars_fragment>
        void main(){
          float a = vUv.y * 6.2831;
          float flow = vUv.x * 30.0 - uTime * 2.2;
          float streak = smoothstep(0.55, 1.0, sin(a * 4.0 + sin(flow * 0.35 + a) * 1.6) * 0.5 + 0.5);
          float ripple = sin(flow + sin(a * 3.0) * 2.0) * 0.5 + 0.5;
          float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
          vec3 day = mix(vec3(0.10, 0.55, 0.62), vec3(0.80, 0.97, 1.0), smoothstep(0.2, 1.0, vUv.x));
          vec3 night = mix(vec3(0.15, 0.55, 1.2), vec3(1.2, 1.25, 1.5), smoothstep(0.3, 1.0, vUv.x));
          vec3 col = mix(day, night, uNight) + streak * (0.35 + 0.5 * uNight) + ripple * 0.12 + fr * vec3(0.5, 0.7, 0.9);
          float alpha = clamp(0.38 + fr * 0.45 + streak * 0.35 + ripple * 0.1, 0.0, 0.95);
          alpha *= smoothstep(0.0, 0.06, vUv.x);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const stream = new THREE.Mesh(taperTube(streamCurve, 80, 12, u => 4.2 * (1 - u) ** 1.4 + 0.9 + (u < 0.08 ? (0.08 - u) * 40 : 0)), streamMat);
    stream.castShadow = false; stream.renderOrder = 2; group.add(stream);
    // foam ring where the sea lifts off
    const foam = new THREE.Mesh(new THREE.TorusGeometry(6.5, 1.0, 6, 24), streamMat);
    foam.rotation.x = -Math.PI / 2; foam.position.set(30, 0.6, -30); foam.castShadow = false; group.add(foam);
    const wellLight = new THREE.PointLight(0x66d9ff, 0, 70, 1.6); wellLight.position.set(26, 8, -26); group.add(wellLight);

    // rising droplets along the stream
    const DROPS = 90, SAMPLES = 200;
    const samp = new Float32Array((SAMPLES + 1) * 3);
    { const P = new THREE.Vector3(); for (let i = 0; i <= SAMPLES; i++) { streamCurve.getPointAt(i / SAMPLES, P); samp.set([P.x, P.y, P.z], i * 3); } }
    const dropK = new Float32Array(DROPS), dropOff = new Float32Array(DROPS * 3), dropSpd = new Float32Array(DROPS);
    for (let i = 0; i < DROPS; i++) {
      dropK[i] = rng(); dropSpd[i] = 0.05 + rng() * 0.05;
      const a = rng() * TAU, r = 2 + rng() * 4;
      dropOff.set([Math.cos(a) * r, (rng() - 0.5) * 2, Math.sin(a) * r], i * 3);
    }
    const dropGeo = new THREE.BufferGeometry();
    const dropPos = new Float32Array(DROPS * 3);
    dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
    const sparkTex = glowTexture('rgba(255,255,255,1)', 'rgba(150,200,255,0)');
    const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ map: sparkTex, color: 0xd8f4ff, size: 1.3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
    drops.frustumCulled = false; group.add(drops);

    // ---------- crystal spires ----------
    const crystalGeo = new THREE.LatheGeometry([new THREE.Vector2(0, -1), new THREE.Vector2(0.55, -1), new THREE.Vector2(0.6, 0.55), new THREE.Vector2(0, 1)], 6);
    const crystalMat = shimmerize(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.15, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.12, transparent: true, opacity: 0.9 }), 0.35);
    const CRY = 64;
    const crystals = new THREE.InstancedMesh(crystalGeo, crystalMat, CRY);
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), P = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
      const pal = [0xa98bff, 0x7fd8ff, 0xff9ee0, 0xc9b6ff];
      // clusters: a few tall sentinels for the silhouette, then smaller groups
      const clusters = [[34, 1.1, 1.0], [30, 2.9, 0.9], [36, 4.4, 1.0], [27, 5.6, 0.8], [22, 0.2, 0.6], [24, 3.6, 0.6], [16, 2.0, 0.5]];
      let i = 0;
      for (const [cr, ca, big] of clusters) {
        const cx = Math.cos(ca) * cr, cz = Math.sin(ca) * cr, n = Math.floor(CRY / clusters.length);
        for (let j = 0; j < n && i < CRY; j++, i++) {
          const lead = j === 0;
          const h = lead ? (12 + rng() * 9) * big : (2.5 + rng() * 7) * big;
          const a = rng() * TAU, d = lead ? 0 : 1.5 + rng() * 4.5;
          P.set(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d);
          P.y = hill(Math.hypot(P.x, P.z)) + h * 0.75 - 1.0;
          const lean = lead ? 0.12 : 0.25 + rng() * 0.45;
          e.set(Math.sin(a) * lean, rng() * TAU, -Math.cos(a) * lean); q.setFromEuler(e);
          const w = h * (lead ? 0.17 : 0.24);
          s.set(w, h, w);
          crystals.setMatrixAt(i, m.compose(P, q, s));
          crystals.setColorAt(i, c.setHex(pal[Math.floor(rng() * pal.length)]));
        }
      }
      crystals.count = i;
    }
    crystals.castShadow = false;
    group.add(crystals);

    // ---------- floating rocks orbiting the moon-tree ----------
    const rocks = [];
    const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
    const shardMat = crystalMat;
    for (let i = 0; i < 9; i++) {
      const rad = 3 + rng() * 4, hgt = rad * (1.6 + rng() * 0.8);
      const g = new THREE.ConeGeometry(rad, hgt, 7, 3).toNonIndexed();
      g.rotateX(Math.PI);
      const p = g.attributes.position, col = [], cc = new THREE.Color();
      const jit = new Map();
      for (let v = 0; v < p.count; v++) {
        const key = `${p.getX(v).toFixed(2)},${p.getY(v).toFixed(2)},${p.getZ(v).toFixed(2)}`;
        if (!jit.has(key)) jit.set(key, [(rng() - 0.5) * rad * 0.35, (rng() - 0.5) * 0.6, (rng() - 0.5) * rad * 0.35]);
        const [jx, jy, jz] = jit.get(key);
        const top = p.getY(v) > hgt / 2 - 0.01;
        p.setXYZ(v, p.getX(v) + (top ? jx * 0.3 : jx), p.getY(v) + (top ? jy * 0.4 : jy), p.getZ(v) + (top ? jz * 0.3 : jz));
      }
      for (let f = 0; f < p.count; f += 3) {
        const cy = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3;
        if (cy > hgt / 2 - 0.4) cc.setHex(0x52a59c); else cc.setHex(0x8a83ad).lerp(new THREE.Color(0x4a4670), 1 - (cy + hgt / 2) / hgt);
        cc.offsetHSL(0, 0, (rng() - 0.5) * 0.06);
        for (let k = 0; k < 3; k++) col.push(cc.r, cc.g, cc.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, rockMat);
      const holder = new THREE.Group(); holder.add(mesh);
      if (rng() < 0.7) {
        const sh = new THREE.Mesh(crystalGeo, shardMat);
        const sz = 1 + rng() * 1.6; sh.scale.set(sz * 0.3, sz * 1.4, sz * 0.3);
        sh.position.set((rng() - 0.5) * rad * 0.6, hgt / 2 + sz * 0.9, (rng() - 0.5) * rad * 0.6);
        sh.castShadow = false; holder.add(sh);
      }
      group.add(holder);
      const orbitR = 36 + rng() * 22, a0 = (i / 9) * TAU + rng() * 0.4;
      rocks.push({ holder, orbitR, a0, y: 14 + rng() * 26, spd: 0.02 + rng() * 0.02, bob: rng() * TAU, spin: (rng() - 0.5) * 0.3 });
    }
    // keep within budget: clamp orbits so the rock never pokes outside R
    for (const r of rocks) r.orbitR = Math.min(r.orbitR, R - 10);

    // ---------- fireflies ----------
    const FF = 160;
    const ffGeo = new THREE.BufferGeometry(), ffPos = new Float32Array(FF * 3);
    for (let i = 0; i < FF; i++) {
      const a = rng() * TAU, r = 6 + Math.sqrt(rng()) * 36;
      ffPos.set([Math.cos(a) * r, hill(r) + 1.5 + rng() * (r < 14 ? 40 : 14), Math.sin(a) * r], i * 3);
    }
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const ffMat = new THREE.PointsMaterial({ map: glowTexture('rgba(255,255,230,1)', 'rgba(180,255,200,0)'), color: 0xd4ffb0, size: 1.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const fireflies = new THREE.Points(ffGeo, ffMat);
    group.add(fireflies);

    // ---------- animation ----------
    return {
      group,
      update(t, dt, env) {
        const n = env.night;
        U.uTime.value = t; U.uNight.value = n;
        streamUniforms.uTime.value = t; streamUniforms.uNight.value = n;

        moon.rotation.y = t * 0.05;
        moon.position.y = MOON_Y + Math.sin(t * 0.4) * 0.35;
        moonMat.emissiveIntensity = 0.3 + n * 1.6 + Math.sin(t * 0.7) * 0.05 * n;
        halo.material.opacity = 0.18 + n * 0.75;
        const hs = 40 + n * 22 + Math.sin(t * 0.7) * 2 * n; halo.scale.set(hs, hs, 1);
        moonLight.intensity = n * 2600;
        wellLight.intensity = n * 900;
        woodMat.emissiveIntensity = n * 0.18;
        blossomMat.emissiveIntensity = 0.12 + n * (1.1 + Math.sin(t * 1.3) * 0.2);
        crystalMat.emissiveIntensity = 0.12 + n * (0.8 + Math.sin(t * 0.9) * 0.25);

        foam.scale.setScalar(1 + Math.sin(t * 1.5) * 0.08);
        foam.position.y = 0.6 + Math.sin(t * 0.9) * 0.6;

        for (let i = 0; i < DROPS; i++) {
          const u = (dropK[i] + t * dropSpd[i]) % 1;
          const f = u * SAMPLES, i0 = Math.floor(f), k = f - i0, i1 = Math.min(i0 + 1, SAMPLES);
          const spread = 1.3 - u;
          dropPos[i * 3] = samp[i0 * 3] + (samp[i1 * 3] - samp[i0 * 3]) * k + dropOff[i * 3] * spread;
          dropPos[i * 3 + 1] = samp[i0 * 3 + 1] + (samp[i1 * 3 + 1] - samp[i0 * 3 + 1]) * k + dropOff[i * 3 + 1];
          dropPos[i * 3 + 2] = samp[i0 * 3 + 2] + (samp[i1 * 3 + 2] - samp[i0 * 3 + 2]) * k + dropOff[i * 3 + 2] * spread;
        }
        dropGeo.attributes.position.needsUpdate = true;
        drops.material.opacity = 0.45 + n * 0.5;

        for (const r of rocks) {
          const a = r.a0 + t * r.spd;
          r.holder.position.set(Math.cos(a) * r.orbitR, r.y + Math.sin(t * 0.6 + r.bob) * 1.4, Math.sin(a) * r.orbitR);
          r.holder.rotation.y = t * r.spin;
        }

        ffMat.opacity = Math.max(0, n - 0.15) * 1.1;
        fireflies.rotation.y = t * 0.03;
        fireflies.position.y = Math.sin(t * 0.8) * 0.8;
      },
    };
  },
};
