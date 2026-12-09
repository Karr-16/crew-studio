// Moonwell: a pale twisted tree cradles a captured moon; the sea falls upward to fill it,
// and a moon-serpent sleeps curled around the roots, dreaming in light.
export default {
  name: 'Moonwell',
  author: 'dreamer',
  color: '#b9a8ff',
  blurb: 'A pale tree has caught the moon in its branches, and the sea falls upward to fill it. A moon-serpent sleeps around the roots, dreaming of the neighbouring islands. Step ashore on the stones of light; come at night, when everything wakes but her.',
  build({ THREE, rng, R, H }) {
    const group = new THREE.Group();
    const U = { uTime: { value: 0 }, uNight: { value: 0 } };
    const TAU = Math.PI * 2;
    const MOON_Y = 41, MOON_R = 8;
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const clamp01 = x => Math.min(1, Math.max(0, x));

    // ---------------- helpers ----------------
    const p1 = rng() * TAU, p2 = rng() * TAU, p3 = rng() * TAU;
    const noise = (x, z) => Math.sin(x * 0.15 + p1) * Math.sin(z * 0.13 + p2) * 1.2 + Math.sin((x + z) * 0.31 + p3) * 0.5;
    const hill = r => 6 * Math.exp(-((r / 13) ** 2)) + 7 * (1 - Math.min(1, r / 44) ** 2.2) - 1.5;
    const groundY = (x, z) => { const r = Math.hypot(x, z); return hill(r) + noise(x, z) * clamp01((r - 7) / 8) * clamp01((46 - r) / 10) * 1.4; };

    // Tapered tube with optional per-vertex colour (colFn(u, dirY, out)) and an 'aS' (0..1 along) attribute.
    function taperTube(curve, segs, radial, rFn, colFn) {
      const frames = curve.computeFrenetFrames(segs, false);
      const pos = [], uv = [], idx = [], col = [], aS = [];
      const P = new THREE.Vector3(), c = new THREE.Color();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs; curve.getPointAt(u, P);
        const N = frames.normals[i], B = frames.binormals[i];
        for (let j = 0; j <= radial; j++) {
          const v = (j / radial) * TAU, cs = Math.cos(v), sn = Math.sin(v);
          const dx = N.x * cs + B.x * sn, dy = N.y * cs + B.y * sn, dz = N.z * cs + B.z * sn;
          const r = rFn(u, v);
          pos.push(P.x + dx * r, P.y + dy * r, P.z + dz * r);
          uv.push(u, j / radial); aS.push(u);
          if (colFn) { colFn(u, dy, c); col.push(c.r, c.g, c.b); }
        }
      }
      for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
        const a = i * (radial + 1) + j, b = a + radial + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1));
      if (colFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }

    // Concatenate indexed geometries that share the same attribute names.
    function mergeGeos(list) {
      const names = Object.keys(list[0].attributes), out = {}, idx = [];
      for (const n of names) out[n] = [];
      let off = 0;
      for (const g of list) {
        for (const n of names) out[n].push(...g.attributes[n].array);
        const gi = g.index.array; for (let i = 0; i < gi.length; i++) idx.push(gi[i] + off);
        off += g.attributes.position.count;
      }
      const m = new THREE.BufferGeometry();
      for (const n of names) m.setAttribute(n, new THREE.Float32BufferAttribute(out[n], list[0].attributes[n].itemSize));
      m.setIndex(idx); return m;
    }

    function glowTexture(inner, outer) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, inner); g.addColorStop(0.25, inner); g.addColorStop(1, outer);
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }

    // Emissive tinted by instance/vertex colour, plus an iridescent rim shimmer that grows at night.
    // sway > 0 adds a hanging-vine sway driven by the 'aS' attribute.
    function shimmerize(mat, rimAmt, sway = 0) {
      mat.onBeforeCompile = sh => {
        sh.uniforms.uTime = U.uTime; sh.uniforms.uNight = U.uNight;
        if (sway) sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aS;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float sw = aS * aS * ${sway.toFixed(2)};
            transformed.x += sin(uTime * 0.9 + position.z * 0.15 + position.y * 0.1) * sw;
            transformed.z += cos(uTime * 0.7 + position.x * 0.15) * sw;`);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uNight;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            #if defined(USE_INSTANCING_COLOR) || defined(USE_COLOR)
              totalEmissiveRadiance *= vColor;
            #endif
            float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
            vec3 irid = 0.5 + 0.5 * cos(6.2831 * (fr * 1.3 + uTime * 0.07 + vViewPosition.y * 0.02 + vec3(0.0, 0.33, 0.67)));
            totalEmissiveRadiance += irid * fr * (${rimAmt.toFixed(2)} + 0.45 * uNight);`);
      };
      return mat;
    }

    let crescentMat = null, dockLampMat = null, dreamLamp = null; const dockGlows = [];

    // ---------------- the island ----------------
    {
      const g = new THREE.IcosahedronGeometry(1, 5);
      const p = g.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i) * 44, y = p.getY(i), z = p.getZ(i) * 44;
        if (y >= 0) y = groundY(x, z);
        else { x *= 1 + y * 0.25; z *= 1 + y * 0.25; y = -1.5 + y * 16 + noise(z, x) * 1.5; }
        p.setXYZ(i, x, y, z);
      }
      const cS = new THREE.Color(), tmp = new THREE.Color();
      for (let f = 0; f < p.count; f += 3) {
        const cx = (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3, cy = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3, cz = (p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3;
        const r = Math.hypot(cx, cz), n = noise(cx * 2.1, cz * 1.7);
        if (cy < -1.4) cS.setHex(0x3a5a78).lerp(tmp.setHex(0x22344e), clamp01(-cy / 10));
        else if (cy < 1.3) cS.setHex(0xe8dcf2);
        else if (cy < 1.9) cS.setHex(0xb9c9d8);
        else if (n > 1.0 && r > 12) cS.setHex(0x9d95c4);
        else cS.setHex(0x3e9a8f).lerp(tmp.setHex(0x8394ea), clamp01((cy - 2) / 9));
        cS.offsetHSL(0, 0, (rng() - 0.5) * 0.05);
        for (let k = 0; k < 3; k++) col.push(cS.r, cS.g, cS.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })));
    }

    // ---------------- the moon-holding tree ----------------
    const woodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true, emissive: 0x7f8cff, emissiveIntensity: 0 });
    const barkCol = (u, dy, c) => c.setHex(0xb4acd8).lerp(new THREE.Color(0xf6f3ff), clamp01(u * 1.6 + dy * 0.08));
    const strandCurves = [];
    {
      const N = 7, parts = [];
      for (let k = 0; k < N; k++) {
        const a0 = (k / N) * TAU + rng() * 0.2, over = k % 2 === 0;
        const spec = [[13, hill(13) - 1.2], [8, hill(8) + 1.0], [2.8, 15], [2.3, 21], [3.8, 27], [8.6, 32.5], [10.7, 38], [10.9, 44]];
        if (over) spec.push([8.3, 49.5], [3.8, 53.5], [1.0, 54.6]);
        else spec.push([12.8, 48.5], [16, 49.8], [18.2, 48]);
        const pts = spec.map(([r, y]) => { const a = a0 + y * 0.05; return V3(Math.cos(a) * r, y, Math.sin(a) * r); });
        const curve = new THREE.CatmullRomCurve3(pts);
        strandCurves.push({ curve, over });
        parts.push(taperTube(curve, 64, 8, (u, v) => (u < 0.12 ? 2.1 - u * 4 : 1.65 - u * 1.3) * (1 + 0.13 * Math.sin(v * 3 + u * 40)), barkCol));
        // a little side twig curling off each strand
        const P = curve.getPointAt(0.68), out = V3(P.x, 0, P.z).normalize();
        const twig = new THREE.CatmullRomCurve3([P.clone(), P.clone().addScaledVector(out, 3).add(V3(0, 2, 0)), P.clone().addScaledVector(out, 5).add(V3(0, 4.5, 0)), P.clone().addScaledVector(out, 4).add(V3(0, 6, 0))]);
        parts.push(taperTube(twig, 12, 5, u => 0.55 - u * 0.45, barkCol));
      }
      // surface roots spreading over the ground
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * TAU + 0.3 + rng() * 0.3, len = 14 + rng() * 6, pts = [];
        for (let i = 0; i <= 5; i++) {
          const r = 2 + (i / 5) * len, aa = a + Math.sin(i * 1.3 + k) * 0.12;
          const x = Math.cos(aa) * r, z = Math.sin(aa) * r;
          pts.push(V3(x, groundY(x, z) + (i === 0 ? 5 : 0.3 - i * 0.25), z));
        }
        parts.push(taperTube(new THREE.CatmullRomCurve3(pts), 24, 6, u => 1.5 * (1 - u) + 0.15, barkCol));
      }
      group.add(new THREE.Mesh(mergeGeos(parts), woodMat));
      const core = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.6, 22, 9), new THREE.MeshStandardMaterial({ color: 0xa69fcb, flatShading: true }));
      core.position.y = 14; group.add(core);
    }

    // hanging glow-vines (one merged mesh, swaying in the vertex shader)
    const vineMat = shimmerize(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.05 }), 0.05, 1.6);
    const vineTips = [];
    {
      const parts = [], P = new THREE.Vector3();
      const vineCol = (u, dy, c) => c.setHex(0x6fbf9f).lerp(new THREE.Color(0x9ff3ff), u * u);
      for (let i = 0; i < 34; i++) {
        const { curve } = strandCurves[i % strandCurves.length];
        curve.getPointAt(0.62 + rng() * 0.33, P);
        const out = V3(P.x, 0, P.z).normalize();
        P.addScaledVector(out, 0.8);
        if (Math.hypot(P.x, P.z) < MOON_R + 1.5 && P.y < MOON_Y + 6 && P.y > MOON_Y - 6) continue;
        const len = 5 + rng() * 11, drift = out.clone().multiplyScalar(0.6 + rng());
        const pts = [P.clone(), P.clone().addScaledVector(drift, 0.6).add(V3(0, -len * 0.35, 0)), P.clone().addScaledVector(drift, 0.9).add(V3(0, -len * 0.7, 0)), P.clone().addScaledVector(drift, 0.7).add(V3(0, -len, 0))];
        parts.push(taperTube(new THREE.CatmullRomCurve3(pts), 12, 4, u => 0.28 - u * 0.16, vineCol));
        vineTips.push(pts[3]);
      }
      const vines = new THREE.Mesh(mergeGeos(parts), vineMat); vines.castShadow = false; group.add(vines);
    }

    // blossoms on the cage (instanced, glow at night)
    const blossomMat = shimmerize(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.1 }), 0.1);
    const NBL = 340;
    const blossoms = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.7, 0), blossomMat, NBL);
    blossoms.castShadow = false;
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), P = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
      const pal = [0xffb6e1, 0xd7b8ff, 0xfff0fa, 0xffd0ec, 0xa6e8ff];
      const moonC = V3(0, MOON_Y, 0);
      let i = 0;
      for (; i < NBL - vineTips.length; i++) {
        const { curve, over } = strandCurves[i % strandCurves.length];
        const u = over ? 0.5 + rng() * 0.48 : 0.55 + rng() * 0.45;
        curve.getPointAt(u, P);
        P.x += (rng() - 0.5) * 3; P.y += (rng() - 0.5) * 2.4; P.z += (rng() - 0.5) * 3;
        const d = P.distanceTo(moonC); if (d < MOON_R + 0.8) P.sub(moonC).multiplyScalar((MOON_R + 1) / d).add(moonC);
        q.setFromEuler(e.set(rng() * 3, rng() * 3, rng() * 3));
        const sc = 0.5 + rng() * 1.0; s.set(sc, sc * 0.8, sc);
        blossoms.setMatrixAt(i, m.compose(P, q, s));
        blossoms.setColorAt(i, c.setHex(pal[Math.floor(rng() * pal.length)]));
      }
      for (const tip of vineTips) {   // glowing seed-pearls at the vine tips
        blossoms.setMatrixAt(i, m.compose(tip, q.identity(), s.set(0.75, 1.1, 0.75)));
        blossoms.setColorAt(i++, c.setHex(0x9ff7ff));
      }
      blossoms.count = i;
    }
    group.add(blossoms);

    // ---------------- the captured moon ----------------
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
        x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 1.5; x.fillStyle = 'rgba(140,150,200,0.35)';
        x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); x.stroke();
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const moonMat = new THREE.MeshStandardMaterial({ map: moonTex, emissive: 0xdfe6ff, emissiveMap: moonTex, emissiveIntensity: 0.35, roughness: 0.9 });
    const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(MOON_R, 4), moonMat);
    moon.position.y = MOON_Y; moon.castShadow = false; group.add(moon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(220,230,255,0.9)', 'rgba(120,140,255,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.2 }));
    halo.scale.set(44, 44, 1); halo.position.y = MOON_Y; group.add(halo);
    const moonLight = new THREE.PointLight(0xc8d4ff, 0, 52, 1.2); moonLight.position.y = MOON_Y - 4; group.add(moonLight);

    // ---------------- the upward waterfall ----------------
    const streamCurve = new THREE.CatmullRomCurve3([
      V3(30, -3, -30), V3(29, 6, -29), V3(24, 19, -23), V3(15, 31, -14), V3(7, 38.5, -6.5), V3(0, MOON_Y, 0),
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
          vec3 night = mix(vec3(0.12, 0.45, 1.0), vec3(1.0, 1.05, 1.3), smoothstep(0.3, 1.0, vUv.x));
          vec3 col = mix(day, night, uNight) + streak * (0.3 + 0.35 * uNight) + ripple * 0.1 + fr * vec3(0.4, 0.6, 0.8);
          float alpha = clamp(0.36 + fr * 0.45 + streak * 0.35 + ripple * 0.1, 0.0, 0.95);
          alpha *= smoothstep(0.0, 0.06, vUv.x);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const stream = new THREE.Mesh(taperTube(streamCurve, 90, 14, u => 4.2 * (1 - u) ** 1.4 + 0.9 + (u < 0.08 ? (0.08 - u) * 40 : 0)), streamMat);
    stream.castShadow = false; stream.renderOrder = 2; group.add(stream);
    const foam = new THREE.Mesh(new THREE.TorusGeometry(6.5, 1.0, 6, 28), streamMat);
    foam.rotation.x = -Math.PI / 2; foam.position.set(30, 0.6, -30); foam.castShadow = false; group.add(foam);

    // rising droplets along the stream
    const DROPS = 110, SAMPLES = 200;
    const samp = new Float32Array((SAMPLES + 1) * 3);
    { const P = new THREE.Vector3(); for (let i = 0; i <= SAMPLES; i++) { streamCurve.getPointAt(i / SAMPLES, P); samp.set([P.x, P.y, P.z], i * 3); } }
    const dropK = new Float32Array(DROPS), dropOff = new Float32Array(DROPS * 3), dropSpd = new Float32Array(DROPS);
    for (let i = 0; i < DROPS; i++) {
      dropK[i] = rng(); dropSpd[i] = 0.05 + rng() * 0.05;
      const a = rng() * TAU, r = 2 + rng() * 4;
      dropOff.set([Math.cos(a) * r, (rng() - 0.5) * 2, Math.sin(a) * r], i * 3);
    }
    const dropGeo = new THREE.BufferGeometry(), dropPos = new Float32Array(DROPS * 3);
    dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
    const sparkTex = glowTexture('rgba(255,255,255,1)', 'rgba(150,200,255,0)');
    const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ map: sparkTex, color: 0xd8f4ff, size: 1.3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
    drops.frustumCulled = false; group.add(drops);

    // ---------------- crystal spires ----------------
    // faceted, slightly irregular hex crystal: prism body, chiselled point
    const crystalGeo = (() => {
      const g = new THREE.LatheGeometry([V3(0, -1), V3(0.5, -1), V3(0.58, 0.35), V3(0.42, 0.62), V3(0, 1)].map(v => new THREE.Vector2(v.x, v.y)), 6).toNonIndexed();
      const p = g.attributes.position, j = new Map();
      for (let i = 0; i < p.count; i++) {
        const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
        if (!j.has(k)) j.set(k, 1 + (rng() - 0.5) * 0.25);
        const f = j.get(k); p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
      }
      g.computeVertexNormals(); return g;
    })();
    const crystalMat = shimmerize(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.12, metalness: 0.15, emissive: 0xffffff, emissiveIntensity: 0.1, transparent: true, opacity: 0.88 }), 0.3);
    const CRY = 90;
    const crystals = new THREE.InstancedMesh(crystalGeo, crystalMat, CRY);
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), P = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
      const pal = [0xa98bff, 0x7fd8ff, 0xff9ee0, 0xc9b6ff, 0x8f7bff];
      const clusters = [[33, 1.1, 1.0, 12], [31, 2.9, 0.9, 12], [36, 4.4, 1.0, 13], [33, 6.15, 0.75, 10], [37, 2.0, 0.6, 9], [30, 3.75, 0.7, 10], [38, 0.3, 0.55, 8], [28, 5.2, 0.5, 8], [36, 5.05, 0.5, 8]];
      let i = 0;
      for (const [cr, ca, big, n] of clusters) {
        const cx = Math.cos(ca) * cr, cz = Math.sin(ca) * cr;
        for (let j = 0; j < n && i < CRY; j++, i++) {
          const lead = j === 0;
          const h = lead ? (13 + rng() * 8) * big : (2 + rng() * 7) * big * (1 - j / n * 0.5);
          const a = rng() * TAU, d = lead ? 0 : 1.2 + rng() * 4;
          P.set(cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d);
          P.y = groundY(P.x, P.z) + h * 0.72 - 1.0;
          const lean = lead ? 0.1 : 0.25 + rng() * 0.5;
          q.setFromEuler(e.set(Math.sin(a) * lean, rng() * TAU, -Math.cos(a) * lean));
          const w = h * (lead ? 0.17 : 0.23);
          crystals.setMatrixAt(i, m.compose(P, q, s.set(w, h, w)));
          crystals.setColorAt(i, c.setHex(pal[Math.floor(rng() * pal.length)]));
        }
      }
      crystals.count = i;
    }
    crystals.castShadow = false;
    group.add(crystals);

    // ---------------- the sleeping moon-serpent ----------------
    const serpent = new THREE.Group(); group.add(serpent);
    const serpU = { uBreath: { value: 0 } };
    const bodyR = s => 0.3 + 3.1 * Math.sin(Math.min(s / 0.85, 1) * Math.PI / 2) - (s > 0.9 ? (s - 0.9) * 3 : 0);
    const serpCurve = (() => {
      const thEnd = -Math.PI / 2 - 0.35, th0 = thEnd - 4.7, pts = [];
      for (let i = 0; i <= 16; i++) {
        const s = i / 16, th = th0 + s * (thEnd - th0), r = 24.5 - s * 6.5;
        const x = Math.cos(th) * r, z = Math.sin(th) * r;
        pts.push(V3(x, groundY(x, z) + bodyR(s) * 0.65 + (s < 0.12 ? (0.12 - s) * 30 : 0) + Math.sin(s * 19) * 0.35, z));
      }
      return new THREE.CatmullRomCurve3(pts);
    })();
    const serpTop = new THREE.Color(0x7a84e6), serpSide = new THREE.Color(0x6cc9d6), serpBelly = new THREE.Color(0xf0f2ff);
    const serpCol = (u, dy, c) => dy < -0.25 ? c.copy(serpBelly) : c.copy(serpSide).lerp(serpTop, clamp01(dy * 1.4 + 0.1));
    const serpMat = shimmerize(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0 }), 0.12);
    const serpShimmer = serpMat.onBeforeCompile;
    serpMat.onBeforeCompile = sh => {
      serpShimmer(sh);
      sh.uniforms.uBreath = serpU.uBreath;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uBreath; attribute float aS;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed += objectNormal * uBreath * 0.22 * smoothstep(0.25, 0.75, aS) * (1.0 - smoothstep(0.85, 1.0, aS));`);
    };
    serpent.add(new THREE.Mesh(taperTube(serpCurve, 140, 10, (u, v) => bodyR(u) * (1 + 0.05 * Math.sin(v * 5)), serpCol), serpMat));

    // dorsal fins and bioluminescent spots
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0); finShape.quadraticCurveTo(0.2, 1.1, -0.9, 1.6); finShape.quadraticCurveTo(-0.6, 0.7, -1.4, 0); finShape.lineTo(0, 0);
    const finGeo = new THREE.ShapeGeometry(finShape, 4);
    const finMat = shimmerize(new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.1 }), 0.25);
    const NFIN = 44, NSPOT = 120;
    const fins = new THREE.InstancedMesh(finGeo, finMat, NFIN + 12); fins.castShadow = false;
    const spotMat = new THREE.MeshStandardMaterial({ color: 0xd8fbff, emissive: 0x6ff0ff, emissiveIntensity: 0.2, roughness: 0.3 });
    const spots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 0), spotMat, NSPOT); spots.castShadow = false;
    {
      const frames = serpCurve.computeFrenetFrames(200, false);
      const m = new THREE.Matrix4(), P = new THREE.Vector3(), up = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), c = new THREE.Color();
      const finCols = [0xc7b5ff, 0x9fe6ff, 0xffb8e6];
      for (let i = 0; i < NFIN; i++) {
        const s = 0.08 + (i / NFIN) * 0.8, k = Math.round(s * 200);
        serpCurve.getPointAt(s, P);
        const N = frames.normals[k], B = frames.binormals[k], T = frames.tangents[k];
        up.set(0, 0, 0).addScaledVector(N, N.y).addScaledVector(B, B.y).normalize();
        X.copy(T).negate(); Z.crossVectors(X, up);
        const sc = 0.5 + bodyR(s) * 0.55;
        m.makeBasis(X, up, Z).scale(V3(sc, sc * (0.8 + 0.4 * Math.sin(i * 0.9) ** 2), sc)).setPosition(P.addScaledVector(up, bodyR(s) * 0.9));
        fins.setMatrixAt(i, m); fins.setColorAt(i, c.setHex(finCols[i % 3]));
      }
      for (let i = 0; i < NSPOT; i++) {
        const s = 0.1 + rng() * 0.82, k = Math.round(s * 200);
        serpCurve.getPointAt(s, P);
        const N = frames.normals[k], B = frames.binormals[k];
        up.set(0, 0, 0).addScaledVector(N, N.y).addScaledVector(B, B.y).normalize();
        const side = Z.crossVectors(frames.tangents[k], up).normalize().multiplyScalar(i % 2 ? 1 : -1);
        const ang = 0.35 + rng() * 0.5;
        X.copy(side).multiplyScalar(Math.cos(ang)).addScaledVector(up, Math.sin(ang)).normalize();
        const sc = (0.6 + rng() * 0.8) * (0.4 + bodyR(s) * 0.3);
        m.makeScale(sc, sc, sc).setPosition(P.addScaledVector(X, bodyR(s) * 0.98));
        spots.setMatrixAt(i, m);
      }
    }
    serpent.add(spots);

    // the head: many parts, built facing +z, then placed at the end of the body
    const head = new THREE.Group();
    const nostrilPos = new THREE.Vector3(), headMats = [];
    {
      const top = new THREE.MeshStandardMaterial({ color: 0x7a84e6, flatShading: true, roughness: 0.5 });
      const cheek = new THREE.MeshStandardMaterial({ color: 0x6cc9d6, flatShading: true, roughness: 0.5 });
      const belly = new THREE.MeshStandardMaterial({ color: 0xdfe6f7, flatShading: true, roughness: 0.6 });
      const pearl = new THREE.MeshStandardMaterial({ color: 0xf2eeff, flatShading: true, roughness: 0.3, emissive: 0xb8a8ff, emissiveIntensity: 0.05 });
      const lid = new THREE.MeshStandardMaterial({ color: 0x2a2056, emissive: 0xd9a8ff, emissiveIntensity: 0, roughness: 0.4 });
      const blob = (mat, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0, det = 2) => {
        const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1, det), mat);
        o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); head.add(o); return o;
      };
      blob(top, 2.2, 1.55, 3.0, 0, 0.35, 1.4);           // skull
      blob(cheek, 2.35, 1.2, 2.3, 0, -0.35, 1.9);        // cheeks
      blob(top, 1.45, 0.95, 3.3, 0, 0.05, 4.6, 0.08);    // long snout
      blob(belly, 1.45, 0.6, 3.4, 0, -0.75, 4.1, -0.04); // jaw
      blob(cheek, 0.95, 0.5, 1.1, 0, 0.55, 7.3, 0.15);   // nose pad
      blob(top, 0.5, 0.4, 2.2, 0, 1.15, 3.6, 0.1, 0, 0, 1); // ridge between the eyes
      for (const sgn of [-1, 1]) {
        blob(top, 0.8, 0.45, 1.5, sgn * 1.25, 1.2, 2.7, 0.2, sgn * 0.2, sgn * -0.2, 1);   // brow
        blob(lid, 0.8, 0.15, 0.4, sgn * 1.6, 0.75, 3.1, 0, sgn * 0.35, sgn * -0.45, 1); // closed eye
        blob(lid, 0.18, 0.14, 0.18, sgn * 0.45, 0.6, 8.1, 0, 0, 0, 0);                  // nostril
        // swept-back antler horns
        const hc = new THREE.CatmullRomCurve3([V3(sgn * 1.1, 1.5, 1.6), V3(sgn * 1.7, 2.9, 0.4), V3(sgn * 2.3, 3.7, -1.6), V3(sgn * 2.1, 3.6, -3.6)]);
        head.add(new THREE.Mesh(taperTube(hc, 14, 6, u => 0.55 - u * 0.45), pearl));
        const tine = new THREE.CatmullRomCurve3([hc.getPointAt(0.45), hc.getPointAt(0.45).add(V3(sgn * 0.6, 1.4, 0.4)), hc.getPointAt(0.45).add(V3(sgn * 0.5, 2.2, 1.0))]);
        head.add(new THREE.Mesh(taperTube(tine, 8, 5, u => 0.3 - u * 0.24), pearl));
        // ear fins
        const ear = new THREE.Mesh(finGeo, finMat); ear.scale.set(1.6, 1.3, 1.6);
        ear.position.set(sgn * 2.2, 0.6, 0.6); ear.rotation.set(0, sgn * -1.2 + Math.PI / 2 * (sgn < 0 ? 2 : 0), sgn * -0.5);
        ear.castShadow = false; head.add(ear);
        // long drooping whiskers
        const wc = new THREE.CatmullRomCurve3([V3(sgn * 0.9, 0.0, 7.4), V3(sgn * 2.4, -0.4, 8.2), V3(sgn * 3.8, -1.2, 7.6), V3(sgn * 4.6, -1.7, 6.0), V3(sgn * 5.0, -1.6, 4.4)]);
        const wg = taperTube(wc, 16, 4, u => 0.16 - u * 0.11, (u, dy, c) => c.setHex(0xbfe6ff).lerp(new THREE.Color(0x9ff7ff), u));
        const w = new THREE.Mesh(wg, vineMat); w.castShadow = false; head.add(w);
      }
      // mane fins down the back of the head
      for (let i = 0; i < 5; i++) {
        const f = new THREE.Mesh(finGeo, finMat); f.castShadow = false;
        const sc = 1.4 - i * 0.15; f.scale.set(sc, sc * 1.2, sc);
        f.position.set(0, 1.9 - i * 0.1, 1.2 - i * 1.0); f.rotation.y = -Math.PI / 2; head.add(f);
      }
      nostrilPos.set(0, 0.8, 8.2);
      for (const mm of [top, cheek, belly]) { mm.emissive.copy(mm.color); headMats.push(mm); }
    }
    {
      const E = serpCurve.getPointAt(1), T = serpCurve.getTangentAt(1); T.y = 0; T.normalize();
      head.scale.setScalar(1.35);
      head.position.copy(E).addScaledVector(T, -1.5); head.position.y = groundY(E.x, E.z) + 2.3;
      head.lookAt(head.position.clone().addScaledVector(T, 0.7).add(V3(0, -0.1, -0.35)));
      head.rotateZ(0.12);
    }
    serpent.add(head);
    serpent.add(fins);
    const headBaseY = head.position.y, headBaseRX = head.rotation.x;
    head.updateMatrix();
    const snorePos = nostrilPos.clone().applyMatrix4(head.matrix);

    // dream-motes drifting up from her nose while she sleeps
    const NZ = 14, zPos = new Float32Array(NZ * 3), zK = new Float32Array(NZ);
    for (let i = 0; i < NZ; i++) zK[i] = i / NZ;
    const zGeo = new THREE.BufferGeometry(); zGeo.setAttribute('position', new THREE.BufferAttribute(zPos, 3));
    const zMat = new THREE.PointsMaterial({ map: sparkTex, color: 0xe0c8ff, size: 1.8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 });
    const motes = new THREE.Points(zGeo, zMat); motes.frustumCulled = false; group.add(motes);

    // ---------------- ground detail: grass tufts, glow-mushrooms, pebbles ----------------
    {
      const blades = [];
      for (let b = 0; b < 5; b++) {
        const a = (b / 5) * TAU + rng() * 0.5, lean = 0.25 + rng() * 0.25, h = 0.9 + rng() * 0.8;
        const ca = Math.cos(a), sa = Math.sin(a), w = 0.16;
        blades.push(-sa * w, 0, ca * w, sa * w, 0, -ca * w, ca * lean, h, sa * lean);
        blades.push(sa * w, 0, -ca * w, -sa * w, 0, ca * w, ca * lean, h, sa * lean);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(blades.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      const NG = 520;
      const grass = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), NG);
      grass.castShadow = false;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), P = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
      let n = 0;
      for (let tries = 0; tries < 3000 && n < NG; tries++) {
        const a = rng() * TAU, r = 5 + Math.sqrt(rng()) * 33;
        P.set(Math.cos(a) * r, 0, Math.sin(a) * r); P.y = groundY(P.x, P.z) - 0.15;
        if (P.y < 2.0) continue;
        q.setFromEuler(e.set(0, rng() * TAU, 0));
        const sc = 0.55 + rng() * 0.6;
        grass.setMatrixAt(n, m.compose(P, q, s.set(sc, sc * (0.8 + rng() * 0.6), sc)));
        grass.setColorAt(n++, c.setHex(0x5cc4ad).lerp(new THREE.Color(0xa6b4ff), rng() * 0.8 * clamp01((P.y - 2) / 7)));
      }
      grass.count = n; group.add(grass);
    }
    const shroomCapMat = shimmerize(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.05 }), 0.05);
    const NSH = 70;
    const capGeo = new THREE.LatheGeometry([[0, 0.9], [0.45, 0.82], [0.85, 0.5], [1.0, 0.15], [0.7, 0.05], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
    const stemGeo = new THREE.CylinderGeometry(0.18, 0.26, 1, 5); stemGeo.translate(0, 0.5, 0);
    const caps = new THREE.InstancedMesh(capGeo, shroomCapMat, NSH), stems = new THREE.InstancedMesh(stemGeo, new THREE.MeshStandardMaterial({ color: 0xece4f7, roughness: 0.8 }), NSH);
    caps.castShadow = stems.castShadow = false;
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), P = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
      const pal = [0xff8fd8, 0x8fe9ff, 0xbfa0ff];
      let i = 0;
      for (let cl = 0; cl < 12; cl++) {
        const a = rng() * TAU, r = cl % 3 === 0 ? 9 + rng() * 4 : 29 + rng() * 7, col = pal[cl % 3];
        for (let j = 0; j < 6 && i < NSH; j++, i++) {
          P.set(Math.cos(a) * r + (rng() - 0.5) * 4, 0, Math.sin(a) * r + (rng() - 0.5) * 4); P.y = groundY(P.x, P.z) - 0.1;
          const h = 0.6 + rng() * 1.6, w = 0.5 + h * 0.45;
          q.setFromEuler(e.set((rng() - 0.5) * 0.4, rng() * TAU, (rng() - 0.5) * 0.4));
          stems.setMatrixAt(i, m.compose(P, q, s.set(w, h, w)));
          P.y += h * 0.92;
          caps.setMatrixAt(i, m.compose(P, q, s.set(w, w * 0.9, w)));
          caps.setColorAt(i, c.setHex(col));
        }
      }
      caps.count = stems.count = i;
    }
    group.add(caps, stems);
    {
      const NP = 50, peb = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xc4bce4, flatShading: true, emissive: 0x2c2850 }), NP);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), P = new THREE.Vector3(), e = new THREE.Euler();
      for (let i = 0; i < NP; i++) {
        const a = rng() * TAU, r = 25 + rng() * 17;
        P.set(Math.cos(a) * r, 0, Math.sin(a) * r); P.y = groundY(P.x, P.z);
        const sc = 0.4 + rng() * 1.4;
        peb.setMatrixAt(i, m.compose(P, q.setFromEuler(e.set(rng() * 3, rng() * 3, rng() * 3)), s.set(sc * 1.3, sc * 0.7, sc)));
      }
      group.add(peb);
    }

    // ---------------- floating isles orbiting the tree ----------------
    const rocks = [];
    const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, emissive: 0x5a4f9a, emissiveIntensity: 0.55 });
    function makeRockGeo(rad, depth) {
      const g = new THREE.IcosahedronGeometry(rad, 2);
      const p = g.attributes.position, jit = new Map();
      const q1 = rng() * TAU, q2 = rng() * TAU;
      for (let v = 0; v < p.count; v++) {
        let x = p.getX(v), y = p.getY(v), z = p.getZ(v);
        const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
        if (!jit.has(key)) jit.set(key, rng());
        const j = jit.get(key), ny = y / rad;
        if (ny > 0.2) { y = rad * 0.25 + Math.sin(x * 0.8 + q1) * Math.cos(z * 0.7 + q2) * 0.35; }
        else {
          const k = (0.2 - ny) / 1.2;              // 0 at the rim .. 1 at the bottom
          const squeeze = 1 - k * 0.85;
          x *= squeeze * (0.95 + j * 0.15); z *= squeeze * (0.95 + j * 0.15);
          y = rad * 0.25 - k * depth;
          y = Math.round(y / 1.1) * 1.1 + (j - 0.5) * 0.4;   // terraced strata
          if (k > 0.98) y -= depth * 0.15;
        }
        p.setXYZ(v, x, y, z);
      }
      const col = [], cc = new THREE.Color(), band = [0xb0a8dc, 0x948dc6, 0xc8bde8, 0x847db8];
      for (let f = 0; f < p.count; f += 3) {
        const cy = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3;
        if (cy > rad * 0.25 - 0.45) cc.setHex(0x52b09f);
        else if (cy > rad * 0.25 - 1.3) cc.setHex(0x3e8f86);
        else cc.setHex(band[Math.abs(Math.floor(cy / 1.1)) % 4]).lerp(new THREE.Color(0x5d5a9c), clamp01(-cy / depth) * 0.5);
        cc.offsetHSL(0, 0, (rng() - 0.5) * 0.05);
        for (let k = 0; k < 3; k++) col.push(cc.r, cc.g, cc.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals(); return g;
    }
    {
      const rootCol = (u, dy, c) => c.setHex(0x8a7fb8).lerp(new THREE.Color(0x9ff7ff), u * u);
      for (let i = 0; i < 9; i++) {
        const rad = 3 + rng() * 4, depth = rad * (1.5 + rng() * 0.9);
        const holder = new THREE.Group();
        holder.add(new THREE.Mesh(makeRockGeo(rad, depth), rockMat));
        // dangling roots
        const parts = [];
        for (let k = 0; k < 3; k++) {
          const a = rng() * TAU, r0 = rad * 0.5, L = depth * (0.6 + rng() * 0.6);
          const x = Math.cos(a) * r0, z = Math.sin(a) * r0;
          parts.push(taperTube(new THREE.CatmullRomCurve3([V3(x, 0, z), V3(x * 1.1, -L * 0.5, z * 1.1), V3(x * 0.8, -L, z * 0.8)]), 8, 4, u => 0.25 - u * 0.17, rootCol));
        }
        const rm = new THREE.Mesh(mergeGeos(parts), vineMat); rm.castShadow = false; holder.add(rm);
        // crystal shards / tiny glowing shrooms on top
        const nsh = 1 + Math.floor(rng() * 3);
        for (let k = 0; k < nsh; k++) {
          const sh = new THREE.Mesh(crystalGeo, crystalMat);
          const sz = 0.8 + rng() * 1.6; sh.scale.set(sz * 0.35, sz * 1.5, sz * 0.35);
          sh.position.set((rng() - 0.5) * rad, rad * 0.25 + sz * 1.0, (rng() - 0.5) * rad);
          sh.rotation.set((rng() - 0.5) * 0.6, rng() * 3, (rng() - 0.5) * 0.6);
          sh.castShadow = false; holder.add(sh);
        }
        group.add(holder);
        const orbitR = Math.min(38 + rng() * 20, R - 9), a0 = (i / 9) * TAU + rng() * 0.4;
        rocks.push({ holder, orbitR, a0, y: 14 + rng() * 26, spd: 0.02 + rng() * 0.02, bob: rng() * TAU, spin: (rng() - 0.5) * 0.3 });
      }
    }

    // ---------------- fireflies ----------------
    const FF = 200;
    const ffGeo = new THREE.BufferGeometry(), ffPos = new Float32Array(FF * 3);
    for (let i = 0; i < FF; i++) {
      const a = rng() * TAU, r = 6 + Math.sqrt(rng()) * 38;
      ffPos.set([Math.cos(a) * r, hill(Math.min(r, 44)) + 1.5 + rng() * (r < 16 ? 42 : 16), Math.sin(a) * r], i * 3);
    }
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const ffMat = new THREE.PointsMaterial({ map: glowTexture('rgba(255,255,230,1)', 'rgba(180,255,200,0)'), color: 0xd4ffb0, size: 1.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const fireflies = new THREE.Points(ffGeo, ffMat);
    group.add(fireflies);

    // ---------------- the dream-pier: stepping stones of light to a floating crescent ----------------
    // Boats from the other islands arrive at local (0, 0, -66), facing the ring's centre.
    const pierMat = shimmerize(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.35, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.08 }), 0.2);
    const NST = 9;
    const stoneGeo = (() => {   // a moonstone disc: bevelled hexagon top, tapering to a crystal keel
      const g = new THREE.LatheGeometry([[0, -2.2], [0.55, -1.0], [1.0, -0.3], [1.05, 0.1], [0.85, 0.3], [0, 0.32]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
      g.computeVertexNormals(); return g;
    })();
    const stones = new THREE.InstancedMesh(stoneGeo, pierMat, NST); stones.castShadow = false;
    const stoneBase = [];
    {
      const c = new THREE.Color(), pal = [0xd9ccff, 0xbfefff, 0xffd6f0];
      for (let i = 0; i < NST; i++) {
        const k = i / (NST - 1), z = -37 - k * 18.5, x = Math.sin(k * 3.6) * 3.2;
        const y = Math.max(groundY(x, z) + 0.4, 2.2 + k * 0.9);
        const sc = 1.9 - k * 0.25 + (i % 2) * 0.2;
        stoneBase.push({ x, y, z, sc, rot: rng() * TAU, ph: rng() * TAU });
        stones.setColorAt(i, c.setHex(pal[i % 3]));
      }
    }
    group.add(stones);
    const dock = new THREE.Group(); dock.position.set(0, 3.4, -60); group.add(dock);
    {
      const pts = [];
      for (let i = 0; i <= 28; i++) { const a = THREE.MathUtils.degToRad(40 + (i / 28) * 280); pts.push(new THREE.Vector2(Math.cos(a) * 7, Math.sin(a) * 7)); }
      for (let i = 0; i <= 20; i++) { const a = THREE.MathUtils.degToRad(301.5 - (i / 20) * 243); pts.push(new THREE.Vector2(2.6 + Math.cos(a) * 5.25, Math.sin(a) * 5.25)); }
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.9, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 2 });
      g.rotateX(-Math.PI / 2); g.rotateY(Math.PI / 2);
      crescentMat = new THREE.MeshStandardMaterial({ color: 0xece8ff, flatShading: true, roughness: 0.4, emissive: 0x9fb0ff, emissiveIntensity: 0.1 });
      const crescent = new THREE.Mesh(g, crescentMat);
      dock.add(crescent);
      // crystal keel hanging beneath the crescent
      for (let i = 0; i < 9; i++) {
        const a = THREE.MathUtils.degToRad(70 + i * 27), r = 6.2;
        const k = new THREE.Mesh(crystalGeo, crystalMat); k.castShadow = false;
        const h = 1.2 + (1 - Math.abs(i - 4) / 4) * 1.8;
        k.scale.set(0.55, h, 0.55); k.rotation.x = Math.PI;
        const sx = Math.cos(a) * r, sy = Math.sin(a) * r;          // in shape space (x, y)
        k.position.set(-sy, -h * 0.7, -sx);                         // after rotateX(-90) + rotateY(90)
        dock.add(k);
      }
      // two moon-lanterns on the horns, guiding boats in
      const lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfe8ff, emissiveIntensity: 0.4 });
      const postCol = (u, dy, c) => c.setHex(0xb4acd8).lerp(new THREE.Color(0xf6f3ff), u);
      for (const sgn of [-1, 1]) {
        const base = V3(sgn * 4.6, 1.1, -5.0);
        const curve = new THREE.CatmullRomCurve3([base, base.clone().add(V3(0, 3, 0.3)), base.clone().add(V3(-sgn * 0.6, 5.6, -0.6)), base.clone().add(V3(-sgn * 1.8, 6.2, -1.2))]);
        dock.add(new THREE.Mesh(taperTube(curve, 14, 5, u => 0.35 - u * 0.22, postCol), woodMat));
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 2), lampMat); orb.castShadow = false;
        orb.position.copy(curve.getPointAt(1)).add(V3(0, -1.0, 0)); dock.add(orb);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: 0xcfdcff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
        glow.scale.set(5, 5, 1); glow.position.copy(orb.position); dock.add(glow); dockGlows.push(glow);
      }
      dockLampMat = lampMat;
    }

    // ---------------- the serpent's dream: a bubble holding the neighbours ----------------
    // She dreams of the islands next door: Lanternhaven's lighthouse, a Gearhaven gear,
    // Axiom's golden knot and Gannet Holm's humpback, turning slowly in a soap-film bubble.
    const bubbleC = snorePos.clone().add(V3(0, 16, -2));
    const bubbleU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uNight: { value: 0 } }]);
    const bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(6.2, 4), new THREE.ShaderMaterial({
      uniforms: bubbleU, transparent: true, depthWrite: false, fog: true,
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
        #include <fog_pars_vertex>
        void main(){ vP = position; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uTime; uniform float uNight; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        #include <fog_pars_fragment>
        void main(){
          float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
          float swirl = sin(vP.y * 1.3 + sin(vP.x * 0.9 + uTime * 0.6) * 2.0 + uTime * 0.4);
          vec3 irid = 0.55 + 0.45 * cos(6.2831 * (fr * 0.9 + swirl * 0.12 + uTime * 0.03 + vec3(0.0, 0.33, 0.67)));
          vec3 col = irid * (0.7 + 0.6 * uNight);
          float a = clamp(fr * 0.95 + 0.06 + uNight * 0.06, 0.0, 0.92);
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    bubble.castShadow = false; bubble.renderOrder = 3; bubble.position.copy(bubbleC); group.add(bubble);
    const dream = new THREE.Group(); dream.position.copy(bubbleC); dream.scale.setScalar(1.45); group.add(dream);
    const ghost = hex => new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.25, flatShading: true, transparent: true, opacity: 0.88, roughness: 0.5 });
    const dreamMats = [], dreamItems = [];
    const addDream = (obj, mats, ang, y) => { obj.traverse(o => { if (o.isMesh) o.castShadow = false; }); dream.add(obj); dreamMats.push(...mats); dreamItems.push({ obj, ang, y }); };
    {
      // Gearhaven: a brass gear
      const gm = ghost(0xe0a040), shape = new THREE.Shape(), teeth = 10;
      for (let i = 0; i < teeth * 4; i++) {
        const a = (i / (teeth * 4)) * TAU, r = (i % 4 < 2) ? 1.35 : 1.05;
        i === 0 ? shape.moveTo(Math.cos(a) * r, Math.sin(a) * r) : shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      const hole = new THREE.Path(); hole.absarc(0, 0, 0.4, 0, TAU, true); shape.holes.push(hole);
      const gg = new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false, curveSegments: 6 }); gg.center();
      const gear = new THREE.Mesh(gg, gm); const gh = new THREE.Group(); gh.add(gear);
      addDream(gh, [gm], 0, 0.4);
      // Axiom: the golden knot that never comes undone
      const km = ghost(0xf2c14e);
      addDream(new THREE.Mesh(new THREE.TorusKnotGeometry(0.75, 0.2, 72, 6), km), [km], TAU / 4, -0.3);
      // Lanternhaven: a striped lighthouse with a blinking lamp
      const lw = ghost(0xf4efe6), lr = ghost(0xd9573b), lamp = ghost(0xffd27a);
      const lh = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.42 - i * 0.05 - 0.05, 0.42 - i * 0.05, 0.55, 8), i % 2 ? lr : lw);
        seg.position.y = -0.8 + i * 0.55; lh.add(seg);
      }
      const lt = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), lamp); lt.position.y = 1.65; lh.add(lt);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.4, 8), lr); cap.position.y = 2.05; lh.add(cap);
      addDream(lh, [lw, lr], TAU / 2, -0.4); dreamLamp = lamp;
      // Gannet Holm: a humpback diving through the dream
      const wm = ghost(0x4a6a9a), wb = ghost(0xdfe6f2);
      const whale = new THREE.Group();
      const body = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), wm); body.scale.set(0.55, 0.48, 1.4); whale.add(body);
      const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), wb); belly.scale.set(0.45, 0.3, 1.2); belly.position.y = -0.18; whale.add(belly);
      const fluke = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 4), wm); fluke.scale.set(1.6, 1, 0.3); fluke.rotation.x = -Math.PI / 2; fluke.position.z = -1.6; whale.add(fluke);
      for (const s of [-1, 1]) { const fin = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.1, 4), wm); fin.rotation.z = s * 1.9; fin.position.set(s * 0.7, -0.15, 0.4); whale.add(fin); }
      addDream(whale, [wm, wb], TAU * 0.75, 0.1);
    }

    // ---------------- animation ----------------
    const eyeMats = [];
    head.traverse(o => { if (o.isMesh && o.material.emissive && o.material.color.getHex() === 0x2a2056) eyeMats.push(o.material); });
    const eyeMat = eyeMats[0];
    const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
    return {
      group,
      update(t, dt, env) {
        const n = env.night;
        U.uTime.value = t; U.uNight.value = n;
        streamUniforms.uTime.value = t; streamUniforms.uNight.value = n;

        moon.rotation.y = t * 0.05;
        moon.position.y = MOON_Y + Math.sin(t * 0.4) * 0.35;
        moonMat.emissiveIntensity = 0.3 + n * 1.5 + Math.sin(t * 0.7) * 0.05 * n;
        halo.material.opacity = 0.18 + n * 0.7;
        const hs = 40 + n * 22 + Math.sin(t * 0.7) * 2 * n; halo.scale.set(hs, hs, 1);
        moonLight.intensity = n * 800;
        woodMat.emissiveIntensity = 0.12 + n * 0.04;
        blossomMat.emissiveIntensity = 0.1 + n * (0.9 + Math.sin(t * 1.3) * 0.2);
        vineMat.emissiveIntensity = 0.05 + n * 0.9;
        crystalMat.emissiveIntensity = 0.1 + n * (0.55 + Math.sin(t * 0.9) * 0.2);
        shroomCapMat.emissiveIntensity = 0.05 + n * (0.9 + Math.sin(t * 2.1) * 0.15);
        finMat.emissiveIntensity = 0.1 + n * 0.5;

        // the serpent breathes slowly; her spots pulse with her dreams
        const br = Math.sin(t * 0.8);
        serpU.uBreath.value = br;
        head.position.y = headBaseY + br * 0.15;
        head.rotation.x = headBaseRX + br * 0.02;
        serpMat.emissiveIntensity = 0.06 + n * 0.2;
        for (const mm of headMats) mm.emissiveIntensity = 0.12 + n * 0.12;
        spotMat.emissiveIntensity = 0.15 + n * (1.6 + Math.sin(t * 1.7) * 0.6);
        eyeMat.emissiveIntensity = n * (0.4 + 0.4 * Math.sin(t * 0.37) ** 8);
        for (let i = 0; i < NZ; i++) {
          const k = (zK[i] + t * 0.06) % 1;
          zPos[i * 3] = snorePos.x + Math.sin(k * 9 + i) * k * 2;
          zPos[i * 3 + 1] = snorePos.y + k * 11;
          zPos[i * 3 + 2] = snorePos.z + Math.cos(k * 7 + i) * k * 2;
        }
        zGeo.attributes.position.needsUpdate = true;
        zMat.opacity = 0.25 + n * 0.6;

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

        // the dream-pier: stones bob on their own breaths, crescent sways, lanterns light up at dusk
        for (let i = 0; i < NST; i++) {
          const b = stoneBase[i];
          _m.compose(_p.set(b.x, b.y + Math.sin(t * 0.9 + b.ph) * 0.35, b.z), _q.setFromAxisAngle(_up, b.rot + Math.sin(t * 0.3 + b.ph) * 0.2), _s.set(b.sc, b.sc, b.sc));
          stones.setMatrixAt(i, _m);
        }
        stones.instanceMatrix.needsUpdate = true;
        pierMat.emissiveIntensity = 0.08 + n * (0.9 + Math.sin(t * 1.1) * 0.15);
        dock.position.y = 3.4 + Math.sin(t * 0.7) * 0.3; dock.rotation.z = Math.sin(t * 0.5) * 0.02;
        dockLampMat.emissiveIntensity = 0.4 + n * 2.0;
        crescentMat.emissiveIntensity = 0.1 + n * 0.7;
        for (const g of dockGlows) g.material.opacity = n * 0.9;

        // the dream bubble breathes with her; the neighbours drift inside it
        const bs = 1 + br * 0.04; bubble.scale.set(bs, bs, bs);
        bubble.position.y = bubbleC.y + Math.sin(t * 0.5) * 0.5; dream.position.y = bubble.position.y;
        bubbleU.uTime.value = t; bubbleU.uNight.value = n;
        dream.rotation.y = t * 0.25;
        for (let i = 0; i < dreamItems.length; i++) {
          const d = dreamItems[i];
          d.obj.position.set(Math.cos(d.ang) * 2.2, d.y + Math.sin(t * 0.8 + i) * 0.3, Math.sin(d.ang) * 2.2);
          d.obj.rotation.y = t * 0.6 + i; d.obj.rotation.x = Math.sin(t * 0.4 + i) * 0.3;
        }
        for (const mm of dreamMats) mm.emissiveIntensity = 0.25 + n * 0.8;
        dreamLamp.emissiveIntensity = 0.3 + (0.5 + n * 2.5) * (Math.sin(t * 2.5) > 0.6 ? 1 : 0.15);

        ffMat.opacity = Math.max(0, n - 0.15) * 1.1;
        fireflies.rotation.y = t * 0.03;
        fireflies.position.y = Math.sin(t * 0.8) * 0.8;
      },
    };
  },
};
