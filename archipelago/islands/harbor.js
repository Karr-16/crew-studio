// Lanternhaven: a terraced harbour town climbing a hill, with a church on top,
// a windmill, a lighthouse on the breakwater, boats in the bay, smoke and bunting.
export default {
  name: 'Lanternhaven',
  author: 'architect',
  color: '#e07a4f',
  blurb: 'A terraced fishing town around a horseshoe harbour. Bunting flutters over the quay, chimneys smoke, and when night falls every window and the lighthouse wake up.',
  build({ THREE, rng, R, H }) {
    const group = new THREE.Group();
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const smooth = (a, b, x) => { const k = Math.min(Math.max((x - a) / (b - a), 0), 1); return k * k * (3 - 2 * k); };
    const lerp = (a, b, k) => a + (b - a) * k;
    const pick = arr => arr[Math.floor(rng() * arr.length)];

    // ---------- terrain ----------
    const BAY_Z = -50, BAY_R = 16, QUAY_W = 8;   // bay centre (0, BAY_Z)
    const HILL = [6, 14];
    function baseH(x, z) {
      const r = Math.hypot(x, z * 1.04);
      const land = 1 - smooth(44, 64, r);
      let h = -9 + land * 13;
      const inner = 1 - smooth(36, 60, r);
      h += 30 * Math.exp(-((x - HILL[0]) ** 2 + (z - HILL[1]) ** 2) / (2 * 19 * 19)) * inner;
      h += 13 * Math.exp(-((x + 31) ** 2 + (z - 6) ** 2) / (2 * 11 * 11)) * inner;
      h += 9 * Math.exp(-((x - 32) ** 2 + (z - 20) ** 2) / (2 * 10 * 10)) * inner;
      h += 1.1 * Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17) * inner;
      return h;
    }
    function hAt(x, z) {
      let h = baseH(x, z);
      const bz = z - BAY_Z, bd = Math.hypot(x, bz);
      if (bz > -6) {
        if (bd < BAY_R) return -6;
        const quayTop = 3;
        h = lerp(quayTop, Math.max(h, quayTop), smooth(BAY_R + QUAY_W, BAY_R + QUAY_W + 12, bd));
        return h;
      }
      return lerp(-6, h, smooth(BAY_R, BAY_R + 12, bd));
    }
    const isQuay = (x, z) => { const bz = z - BAY_Z, bd = Math.hypot(x, bz); return bz > -6 && bd >= BAY_R - 0.5 && bd < BAY_R + QUAY_W + 3; };

    {
      const SIZE = 2 * R - 2, SEG = 64;
      let geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
      geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        const r = Math.hypot(x, z);
        p.setY(i, r > R - 1 ? -12 : hAt(x, z));
      }
      geo = geo.toNonIndexed();
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const C = {
        deep: new THREE.Color(0x6f8f7a), sand: new THREE.Color(0xe9d3a0), wet: new THREE.Color(0xc7ad7a),
        grass: new THREE.Color(0x8db35a), grass2: new THREE.Color(0x6e9b48), scrub: new THREE.Color(0x9a9a5a),
        rock: new THREE.Color(0xa89a86), stone: new THREE.Color(0xc9bfae), stone2: new THREE.Color(0xb3a894),
      };
      for (let i = 0; i < pos.count; i += 3) {
        const ax = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
        const az = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
        const ys = [pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)];
        const ay = (ys[0] + ys[1] + ys[2]) / 3;
        const slope = Math.max(...ys) - Math.min(...ys);
        let c;
        if (isQuay(ax, az) && ay > 1.5) c = ((Math.floor(ax / 2) + Math.floor(az / 2)) & 1) ? C.stone : C.stone2;
        else if (ay < -1.5) c = C.wet;
        else if (ay < 3.6) c = C.sand;
        else if (slope > 3.2 || ay > 30) c = C.rock;
        else if (ay > 22) c = C.scrub;
        else c = rng() < 0.5 ? C.grass : C.grass2;
        for (let k = 0; k < 3; k++) {
          const j = (i + k) * 3, v = 0.94 + rng() * 0.08;
          colors[j] = c.r * v; colors[j + 1] = c.g * v; colors[j + 2] = c.b * v;
        }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
      group.add(terrain);
    }

    // ---------- shared materials / textures ----------
    function wallTexture(litChance, seed) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const g = cv.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + rng() * 0.04})`; g.fillRect(rng() * 64, rng() * 64, 3, 2); }
      const em = document.createElement('canvas'); em.width = em.height = 64;
      const e = em.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, 64, 64);
      const wins = [[12, 14], [38, 14], [12, 38], [38, 38]];
      wins.forEach(([x, y], i) => {
        g.fillStyle = '#2e3a44'; g.fillRect(x, y, 14, 15);
        g.fillStyle = 'rgba(60,110,90,0.9)'; g.fillRect(x - 4, y, 4, 15); g.fillRect(x + 14, y, 4, 15);
        g.fillStyle = '#e6e0d4'; g.fillRect(x - 1, y + 15, 16, 2);
        if (((seed * 7 + i * 13) % 10) / 10 < litChance) {
          e.fillStyle = i % 3 ? '#ffb24a' : '#ffd27a'; e.fillRect(x, y, 14, 15);
          e.fillStyle = 'rgba(0,0,0,0.55)'; e.fillRect(x + 6, y, 2, 15); e.fillRect(x, y + 7, 14, 1);
        }
      });
      const t1 = new THREE.CanvasTexture(cv), t2 = new THREE.CanvasTexture(em);
      t1.colorSpace = THREE.SRGBColorSpace; t2.colorSpace = THREE.SRGBColorSpace;
      return [t1, t2];
    }
    const wallMats = [0.75, 0.45, 0.2].map((lc, i) => {
      const [map, emissiveMap] = wallTexture(lc, i + 1);
      return new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.9, flatShading: true });
    });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbdb2a0, roughness: 0.95, flatShading: true });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.85, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.9, flatShading: true });
    const darkWood = new THREE.MeshStandardMaterial({ color: 0x4f3826, roughness: 0.9, flatShading: true });
    const terracotta = new THREE.MeshStandardMaterial({ color: 0xc8643c, roughness: 0.8, flatShading: true });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffb04a, emissiveIntensity: 0, roughness: 0.5 });

    // gable roof prism: base 1x1 at y=0, ridge along x at y=1
    function gableGeo() {
      const v = [
        // slopes
        -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0,
        0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 0, -0.5, -0.5, 1, 0, 0.5, 1, 0,
        // gables
        0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0,
        -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0,
        // underside
        -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, -0.5,
      ];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      return g;
    }
    const GABLE = gableGeo();
    const HIP = new THREE.ConeGeometry(0.71, 1, 4, 1); HIP.rotateY(Math.PI / 4); HIP.translate(0, 0.5, 0);
    const BOX = new THREE.BoxGeometry(1, 1, 1); BOX.translate(0, 0.5, 0);

    // ---------- landmarks first (so houses avoid them) ----------
    const reserved = [];   // [x, z, radius]
    const reserve = (x, z, r) => reserved.push([x, z, r]);
    const free = (x, z, r) => reserved.every(([a, b, rr]) => Math.hypot(x - a, z - b) > r + rr);

    const faceBay = (x, z) => Math.atan2(-x, BAY_Z - z) + Math.PI;   // +z of object looks toward bay

    // Church on the hilltop
    const church = new THREE.Group();
    {
      const cx = HILL[0], cz = HILL[1] - 2, cy = hAt(cx, cz) - 1;
      church.position.set(cx, cy, cz);
      church.rotation.y = faceBay(cx, cz);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(18, 3, 22), stoneMat); plinth.position.y = 0.5; church.add(plinth);
      const nave = new THREE.Mesh(BOX, whiteMat); nave.scale.set(8, 9, 14); nave.position.set(0, 2, -1); church.add(nave);
      const roof = new THREE.Mesh(GABLE, terracotta); roof.rotation.y = Math.PI / 2; roof.scale.set(15, 4, 9); roof.position.set(0, 11, -1); church.add(roof);
      const tower = new THREE.Mesh(BOX, whiteMat); tower.scale.set(4.6, 19, 4.6); tower.position.set(0, 2, 7.5); church.add(tower);
      const belfry = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.8, 5.4), stoneMat); belfry.position.set(0, 21.2, 7.5); church.add(belfry);
      const spire = new THREE.Mesh(HIP, terracotta); spire.scale.set(6, 8, 6); spire.position.set(0, 21.6, 7.5); church.add(spire);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.4, 0.35), darkWood); crossV.position.set(0, 30.6, 7.5); church.add(crossV);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.35), darkWood); crossH.position.set(0, 31, 7.5); church.add(crossH);
      // bell openings & clock (emissive at night)
      const clock = new THREE.Mesh(new THREE.CircleGeometry(1.3, 16), glowMat); clock.position.set(0, 16, 9.85); church.add(clock);
      for (const s of [-1, 1]) {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 0.2), new THREE.MeshStandardMaterial({ color: 0x2a2a30 }));
        arch.position.set(0, 19.2, 7.5 + s * 2.35); church.add(arch);
      }
      const door = new THREE.Mesh(new THREE.BoxGeometry(2, 3.2, 0.3), darkWood); door.position.set(0, 3.6, 9.85); church.add(door);
      const rose = new THREE.Mesh(new THREE.CircleGeometry(1.1, 12), glowMat); rose.position.set(0, 8, 5.95); church.add(rose);
      group.add(church);
      reserve(cx, cz, 13);
    }

    // Windmill on the western shoulder
    const sails = new THREE.Group();
    {
      const wx = -31, wz = 6, wy = hAt(wx, wz) - 0.5;
      const mill = new THREE.Group(); mill.position.set(wx, wy, wz); mill.rotation.y = -0.9;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 12, 10), whiteMat); body.position.y = 6; mill.add(body);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.6, 10), new THREE.MeshStandardMaterial({ color: 0x8a5a3a, flatShading: true })); cap.position.y = 13.8; mill.add(cap);
      const win = new THREE.Mesh(new THREE.BoxGeometry(1, 1.4, 0.3), glowMat); win.position.set(0, 7, 3.2); mill.add(win);
      sails.position.set(0, 12.5, 3.4); mill.add(sails);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 8), darkWood); hub.rotation.x = Math.PI / 2; sails.add(hub);
      const canvasMat = new THREE.MeshStandardMaterial({ color: 0xf1e7cf, side: THREE.DoubleSide, roughness: 1 });
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; sails.add(arm);
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 9, 0.3), darkWood); spar.position.y = 4.5; arm.add(spar);
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 6.5), canvasMat); cloth.position.set(1.25, 5.5, 0.1); cloth.castShadow = false; arm.add(cloth);
      }
      group.add(mill);
      reserve(wx, wz, 8);
    }

    // ---------- breakwaters & lighthouse ----------
    const LH = [7.5, -63];
    {
      const blocks = [];
      for (const s of [-1, 1]) {
        const a = [s * 21, BAY_Z - 5], b = [s * 7.5, -63];
        for (let i = 0; i <= 12; i++) {
          const k = i / 12;
          blocks.push([lerp(a[0], b[0], k) + (rng() - 0.5) * 0.6, lerp(a[1], b[1], k) + (rng() - 0.5) * 0.6, Math.atan2(b[0] - a[0], b[1] - a[1])]);
        }
      }
      const bw = new THREE.InstancedMesh(BOX, stoneMat, blocks.length);
      blocks.forEach(([x, z, r], i) => {
        dummy.position.set(x, -6, z); dummy.rotation.set(0, r + (rng() - 0.5) * 0.3, 0);
        dummy.scale.set(4.5 + rng(), 9.2 + rng() * 0.4, 2.4); dummy.updateMatrix(); bw.setMatrixAt(i, dummy.matrix);
        bw.setColorAt(i, col.setHSL(0.09, 0.12, 0.62 + rng() * 0.12));
      });
      group.add(bw);
      // a round tip on the west arm
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.4, 10, 10), stoneMat); tip.position.set(-LH[0], -6.6 + 5, LH[1]); group.add(tip);
    }
    const lighthouse = new THREE.Group();
    const beam = new THREE.Group();
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffd27a, emissiveIntensity: 0.1, roughness: 0.3 });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    let lhLight;
    {
      lighthouse.position.set(LH[0], 0, LH[1]);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4, 10, 12), stoneMat); base.position.y = -1.5; lighthouse.add(base);
      const stripes = 5, th = 3.2;
      for (let i = 0; i < stripes; i++) {
        const r0 = 2.6 - i * 0.18, r1 = 2.6 - (i + 1) * 0.18;
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, th, 12), i % 2 ? whiteMat : new THREE.MeshStandardMaterial({ color: 0xc23a30, flatShading: true }));
        seg.position.y = 3.5 + th * (i + 0.5); lighthouse.add(seg);
      }
      const topY = 3.5 + th * stripes;
      const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.5, 12), darkWood); gallery.position.y = topY + 0.25; lighthouse.add(gallery);
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 2.4, 8), lanternMat); lantern.position.y = topY + 1.7; lighthouse.add(lantern);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2, 8), new THREE.MeshStandardMaterial({ color: 0xc23a30, flatShading: true })); cap.position.y = topY + 3.9; lighthouse.add(cap);
      beam.position.y = topY + 1.7; lighthouse.add(beam);
      const cone = new THREE.ConeGeometry(5, 46, 16, 1, true); cone.translate(0, -23, 0); cone.rotateZ(Math.PI / 2);
      for (const s of [0, Math.PI]) {
        const m = new THREE.Mesh(cone, beamMat); m.rotation.y = s; m.castShadow = false; m.receiveShadow = false; beam.add(m);
      }
      lhLight = new THREE.PointLight(0xffd890, 0, 70, 1.6); lhLight.position.y = topY + 1.7; lighthouse.add(lhLight);
      group.add(lighthouse);
    }

    // ---------- quay furniture: lamps, bunting, stalls, pier ----------
    const lampSpots = [];
    for (let a = -1.25; a <= 1.25 + 1e-6; a += 2.5 / 12) {
      const r = BAY_R + 2.2; lampSpots.push([Math.sin(a) * r, BAY_Z + Math.cos(a) * r]);
    }
    {
      const n = lampSpots.length;
      const posts = new InstancedOf(new THREE.CylinderGeometry(0.15, 0.2, 4.2, 5), darkWood, n);
      const globes = new InstancedOf(new THREE.IcosahedronGeometry(0.45, 0), glowMat, n);
      lampSpots.forEach(([x, z], i) => {
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
        dummy.position.set(x, 5.1, z); dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, 7.4, z); dummy.updateMatrix(); globes.setMatrixAt(i, dummy.matrix);
      });
      posts.castShadow = false; globes.castShadow = false;
      group.add(posts, globes);
    }
    function InstancedOf(geo, mat, n) { return new THREE.InstancedMesh(geo, mat, n); }

    // bunting between lamp posts
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.45, 0, 0, 0.45, 0, 0, 0, -0.9, 0], 3));
    flagGeo.computeVertexNormals();
    const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, emissive: 0x000000 });
    const flagData = [];
    const FLAGCOL = [0xe04a3a, 0xf2c14e, 0x3a7fc2, 0xf4f1ea, 0x4aa36a];
    for (let s = 0; s < lampSpots.length - 1; s++) {
      const [x0, z0] = lampSpots[s], [x1, z1] = lampSpots[s + 1];
      const per = 5;
      for (let i = 1; i <= per; i++) {
        const k = i / (per + 1);
        flagData.push({ x: lerp(x0, x1, k), z: lerp(z0, z1, k), y: 7.2 - Math.sin(k * Math.PI) * 1.1, r: Math.atan2(z1 - z0, -(x1 - x0)), ph: rng() * 6.28 });
      }
    }
    const flags = new THREE.InstancedMesh(flagGeo, flagMat, flagData.length);
    flagData.forEach((f, i) => flags.setColorAt(i, col.setHex(FLAGCOL[i % FLAGCOL.length])));
    flags.castShadow = false;
    group.add(flags);
    // the string itself
    {
      const pts = [];
      for (let s = 0; s < lampSpots.length - 1; s++) {
        const [x0, z0] = lampSpots[s], [x1, z1] = lampSpots[s + 1];
        for (let i = 0; i < 6; i++) {
          const k0 = i / 6, k1 = (i + 1) / 6;
          pts.push(new THREE.Vector3(lerp(x0, x1, k0), 7.25 - Math.sin(k0 * Math.PI) * 1.1, lerp(z0, z1, k0)));
          pts.push(new THREE.Vector3(lerp(x0, x1, k1), 7.25 - Math.sin(k1 * Math.PI) * 1.1, lerp(z0, z1, k1)));
        }
      }
      group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3a3030 })));
    }

    // market stalls with striped awnings
    {
      const cv = document.createElement('canvas'); cv.width = 32; cv.height = 8;
      const g = cv.getContext('2d');
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#d8d8d8'; g.fillRect(i * 4, 0, 4, 8); }
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
      const awnMat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, flatShading: true });
      const AWN = [0xd9483b, 0x2f7fb8, 0x3c9a5a, 0xe0a030, 0x8a4fb0];
      const stallAngles = [-0.95, -0.55, 0.55, 0.95, 0.2];
      stallAngles.forEach((a, i) => {
        const r = BAY_R + 5.5, x = Math.sin(a) * r, z = BAY_Z + Math.cos(a) * r;
        const st = new THREE.Group(); st.position.set(x, 3, z); st.rotation.y = a + Math.PI;
        const table = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 1.6), woodMat); table.position.y = 0.55; st.add(table);
        const goods = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 1.2), new THREE.MeshStandardMaterial({ color: pick([0xe8a33a, 0x9ac04a, 0xd85a4a, 0x8fb7d8]), flatShading: true })); goods.position.y = 1.3; st.add(goods);
        for (const sx of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3, 0.15), darkWood); p.position.set(sx, 1.5, -0.7); p.castShadow = false; st.add(p); }
        const awn = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.4), awnMat.clone()); awn.material.color.setHex(AWN[i % AWN.length]);
        awn.rotation.x = -Math.PI / 2 + 0.45; awn.position.set(0, 3, 0); st.add(awn);
        group.add(st);
      });
    }

    // wooden pier into the bay + crates/barrels
    {
      const pier = new THREE.Group();
      const plank = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 11), woodMat); plank.position.set(0, 2.6, BAY_Z + BAY_R - 5.2); pier.add(plank);
      const piles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.22, 6, 5), darkWood, 8);
      for (let i = 0; i < 8; i++) {
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
        dummy.position.set(i % 2 ? 1.6 : -1.6, -0.2, BAY_Z + BAY_R - 0.5 - Math.floor(i / 2) * 3.2); dummy.updateMatrix(); piles.setMatrixAt(i, dummy.matrix);
      }
      piles.castShadow = false; pier.add(piles);
      group.add(pier);
      const props = [];
      for (let i = 0; i < 22; i++) {
        const a = (rng() - 0.5) * 2.4, r = BAY_R + 1 + rng() * 6.5;
        props.push([Math.sin(a) * r, BAY_Z + Math.cos(a) * r, rng()]);
      }
      const crates = new THREE.InstancedMesh(BOX, woodMat, props.length);
      const barrels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 7), darkWood, props.length);
      let nc = 0, nb = 0;
      props.forEach(([x, z, k]) => {
        if (Math.abs(x) < 2.2 && z < BAY_Z + BAY_R + 2) return;
        dummy.rotation.set(0, rng() * 3, 0);
        if (k < 0.5) { const s = 0.8 + rng() * 0.5; dummy.scale.set(s, s, s); dummy.position.set(x, 3, z); dummy.updateMatrix(); crates.setMatrixAt(nc++, dummy.matrix); }
        else { dummy.scale.set(1, 1, 1); dummy.position.set(x, 3.6, z); dummy.updateMatrix(); barrels.setMatrixAt(nb++, dummy.matrix); }
      });
      crates.count = nc; barrels.count = nb; crates.castShadow = false; barrels.castShadow = false;
      group.add(crates, barrels);
    }
    reserve(0, BAY_Z, BAY_R + QUAY_W + 1.5);

    // ---------- houses ----------
    const WALLS = [0xfaf5ea, 0xf6e7c8, 0xf2c9b8, 0xcfe1e6, 0xf3d98a, 0xe9b98f, 0xd9e6c4, 0xf7f0e0];
    const ROOFS = [0xc8643c, 0xb65532, 0xd77a4a, 0x8f4a36, 0x5d6f86, 0xa8553a];
    const houses = [];
    for (let tries = 0; tries < 6000 && houses.length < 78; tries++) {
      const x = (rng() * 2 - 1) * 52, z = -38 + rng() * 80;
      const r = Math.hypot(x, z);
      if (r > 50) continue;
      // denser close to the harbour, thinning uphill and to the back
      const bd = Math.hypot(x, z - BAY_Z);
      if (rng() > Math.exp(-(bd - 24) / 30)) continue;
      const w = 4 + rng() * 2.6, d = 4 + rng() * 2;
      const rad = Math.max(w, d) * 0.62;
      if (!free(x, z, rad)) continue;
      const rot = faceBay(x, z);
      const c = Math.cos(rot), s = Math.sin(rot);
      let hMin = 1e9, hMax = -1e9;
      for (const [u, v] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, 0]]) {
        const hh = hAt(x + u * c + v * s, z - u * s + v * c); hMin = Math.min(hMin, hh); hMax = Math.max(hMax, hh);
      }
      if (hMin < 3.2 || hMax - hMin > 7 || hMax > 30) continue;
      const floors = rng() < 0.35 ? 2 : rng() < 0.15 ? 3 : 1;
      const wallH = 3.4 * floors + 1.2;
      houses.push({ x, z, w, d, rot, base: hMin - 0.6, top: hMax + wallH, hip: rng() < 0.25, roofH: 1.8 + rng() * 1.2, mat: Math.floor(rng() * 3) });
      reserve(x, z, rad);
    }
    {
      const byMat = [[], [], []];
      houses.forEach(h => byMat[h.mat].push(h));
      byMat.forEach((list, mi) => {
        const im = new THREE.InstancedMesh(BOX, wallMats[mi], list.length);
        list.forEach((h, i) => {
          dummy.position.set(h.x, h.base, h.z); dummy.rotation.set(0, h.rot, 0); dummy.scale.set(h.w, h.top - h.base, h.d); dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, col.setHex(pick(WALLS)));
        });
        group.add(im);
      });
      const gable = houses.filter(h => !h.hip), hip = houses.filter(h => h.hip);
      for (const [list, geo] of [[gable, GABLE], [hip, HIP]]) {
        const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), list.length);
        list.forEach((h, i) => {
          dummy.position.set(h.x, h.top, h.z); dummy.rotation.set(0, h.rot, 0);
          dummy.scale.set(h.w + 0.8, h.roofH, h.d + 0.8); dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, col.setHex(pick(ROOFS)));
        });
        group.add(im);
      }
      // doors facing the bay
      const doors = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 2, 0.2), darkWood, houses.length);
      houses.forEach((h, i) => {
        const c = Math.cos(h.rot), s = Math.sin(h.rot), off = h.d / 2 + 0.02;
        const gy = hAt(h.x + s * (off + 0.5), h.z + c * (off + 0.5));
        dummy.position.set(h.x + s * off, Math.max(gy, h.base) + 1, h.z + c * off); dummy.rotation.set(0, h.rot, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        doors.setMatrixAt(i, dummy.matrix);
      });
      doors.castShadow = false; group.add(doors);
    }

    // chimneys + smoke
    const chimneyHouses = houses.filter(() => rng() < 0.22).slice(0, 12);
    const PUFFS = 6;
    const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.7, 0), new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 1, flatShading: true, transparent: true, opacity: 0.8 }), chimneyHouses.length * PUFFS);
    smoke.castShadow = false;
    const chimTops = [];
    {
      const ch = new THREE.InstancedMesh(BOX, terracotta, chimneyHouses.length);
      chimneyHouses.forEach((h, i) => {
        const c = Math.cos(h.rot), s = Math.sin(h.rot), u = h.w * 0.28, v = -h.d * 0.18;
        const x = h.x + u * c + v * s, z = h.z - u * s + v * c;
        dummy.position.set(x, h.top, z); dummy.rotation.set(0, h.rot, 0); dummy.scale.set(0.8, h.roofH + 1.2, 0.8); dummy.updateMatrix();
        ch.setMatrixAt(i, dummy.matrix);
        chimTops.push([x, h.top + h.roofH + 1.2, z, rng() * 10]);
      });
      group.add(ch, smoke);
    }

    // ---------- vegetation ----------
    {
      const cyp = [], round = [];
      for (let tries = 0; tries < 3000 && cyp.length + round.length < 80; tries++) {
        const x = (rng() * 2 - 1) * 56, z = (rng() * 2 - 1) * 56;
        if (Math.hypot(x, z) > 54) continue;
        const h = hAt(x, z);
        if (h < 3.8 || !free(x, z, 1.6)) continue;
        if (rng() < 0.45) cyp.push([x, h, z]); else round.push([x, h, z]);
        reserve(x, z, 1.2);
      }
      const cm = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x2f5a34, flatShading: true }), cyp.length);
      cyp.forEach(([x, y, z], i) => {
        const s = 0.9 + rng() * 0.6; dummy.position.set(x, y - 0.5, z); dummy.rotation.set(0, rng() * 3, 0); dummy.scale.set(1.3 * s, 7 * s, 1.3 * s); dummy.updateMatrix();
        cm.setMatrixAt(i, dummy.matrix); cm.setColorAt(i, col.setHSL(0.33, 0.35, 0.22 + rng() * 0.08));
      });
      const rm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x7a9a4a, flatShading: true }), round.length);
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 5).translate(0, 0.5, 0), woodMat, round.length);
      round.forEach(([x, y, z], i) => {
        const s = 1.4 + rng() * 1.2;
        dummy.position.set(x, y - 0.3, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1.6 * s, 1); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, y + 1.6 * s + 0.6, z); dummy.rotation.set(rng(), rng() * 3, 0); dummy.scale.set(s * 1.3, s, s * 1.3); dummy.updateMatrix();
        rm.setMatrixAt(i, dummy.matrix); rm.setColorAt(i, col.setHSL(0.2 + rng() * 0.08, 0.35, 0.38 + rng() * 0.1));
      });
      trunks.castShadow = false;
      group.add(cm, rm, trunks);
    }

    // ---------- boats ----------
    function hullGeo() {
      const g = new THREE.BoxGeometry(2.2, 1.2, 6, 1, 1, 4);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i); const y = p.getY(i), z = p.getZ(i);
        const bow = Math.max(0, z / 3); x *= 1 - bow * bow * 0.95;
        if (y < 0) x *= 0.55;
        p.setX(i, x); p.setY(i, y + (bow * bow * 0.5) * (y > 0 ? 1 : 0.3));
      }
      g.computeVertexNormals();
      return g;
    }
    const HULL = hullGeo();
    const sailGeo = new THREE.BufferGeometry();
    sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 6, 0, 0, 0, -3.6], 3)); sailGeo.computeVertexNormals();
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xf6efe0, side: THREE.DoubleSide, roughness: 1 });
    function makeBoat(hullColor, withSail, sailColor) {
      const b = new THREE.Group();
      const hull = new THREE.Mesh(HULL, new THREE.MeshStandardMaterial({ color: hullColor, flatShading: true, roughness: 0.7 })); b.add(hull);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 4), woodMat); deck.position.y = 0.6; b.add(deck);
      if (withSail) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 5), darkWood); mast.position.set(0, 4, 0.6); b.add(mast);
        const sail = new THREE.Mesh(sailGeo, sailColor ? new THREE.MeshStandardMaterial({ color: sailColor, side: THREE.DoubleSide }) : sailMat);
        sail.position.set(0, 1.2, 0.5); sail.rotation.y = 0.35; b.add(sail);
      } else {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.6), whiteMat); cab.position.set(0, 1.2, -1); b.add(cab);
      }
      return b;
    }
    const HULLC = [0x2f6fa8, 0xc23a30, 0x3a8a5a, 0xe0b040, 0xf2efe6, 0x2f4a6a];
    const moored = [];
    const moorSpots = [[-4.5, -38, 0.1], [4.6, -38.5, -0.1], [-10, -42, 0.7], [10.5, -42.5, -0.8], [-6, -52, 1.6], [6.5, -55, 1.4], [-2, -58, 3.0]];
    moorSpots.forEach(([x, z, r], i) => {
      const b = makeBoat(HULLC[i % HULLC.length], i % 3 === 0, null);
      b.position.set(x, 0, z); b.rotation.y = r; group.add(b);
      moored.push({ b, x, z, r, ph: rng() * 6.28 });
    });
    // a red-sailed boat that tours the island and slips into the harbour
    const traveller = makeBoat(0x2f4a6a, true, 0xd2553c);
    group.add(traveller);
    const route = new THREE.CatmullRomCurve3([
      [0, -47], [0, -60], [-14, -66], [-40, -52], [-61, -20], [-62, 18], [-44, 48], [-6, 63], [32, 55], [58, 26], [62, -12], [42, -50], [18, -66], [3, -64], [0, -55],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    const routeLen = route.getLength();

    // two lights: lighthouse (above) + a warm glow over the quay
    const quayLight = new THREE.PointLight(0xffa850, 0, 55, 1.4);
    quayLight.position.set(0, 11, BAY_Z + BAY_R + 4); group.add(quayLight);

    // ---------- animation ----------
    const wpos = new THREE.Vector3(), tmp = new THREE.Vector3(), tan = new THREE.Vector3();
    let origin = null;
    const wave = (env, x, z, t) => env.waveHeight(origin.x + x, origin.z + z, t);   // approx (ignores rotation for small offsets)
    const flick = [0.3, 1.7, 2.9];

    return {
      group,
      update(t, dt, env) {
        if (!origin) { group.updateWorldMatrix(true, false); origin = group.getWorldPosition(wpos).clone(); }
        const n = env.night;
        // windows: staggered on/off with dusk, gentle flicker
        for (let i = 0; i < 3; i++) {
          const on = THREE.MathUtils.clamp((n - i * 0.12) * 2.2, 0, 1);
          wallMats[i].emissiveIntensity = on * (1.3 + 0.12 * Math.sin(t * (1.1 + i * 0.7) + flick[i]));
        }
        glowMat.emissiveIntensity = n * 2.2;
        lanternMat.emissiveIntensity = 0.15 + n * 3;
        beamMat.opacity = n * 0.22;
        beam.rotation.y = t * 0.9;
        lhLight.intensity = n * 260;
        quayLight.intensity = n * 320;
        flagMat.emissive.setRGB(n * 0.05, n * 0.035, n * 0.02);

        sails.rotation.z = -t * 0.8;

        for (let i = 0; i < flagData.length; i++) {
          const f = flagData[i];
          dummy.position.set(f.x, f.y, f.z);
          dummy.rotation.set(Math.sin(t * 3.2 + f.ph) * 0.45, f.r, 0);
          dummy.scale.set(1, 1, 1); dummy.updateMatrix(); flags.setMatrixAt(i, dummy.matrix);
        }
        flags.instanceMatrix.needsUpdate = true;

        for (let c = 0; c < chimTops.length; c++) {
          const [x, y, z, ph] = chimTops[c];
          for (let p = 0; p < PUFFS; p++) {
            const k = ((t * 0.18 + p / PUFFS + ph) % 1);
            const s = 0.4 + k * 1.6;
            dummy.position.set(x + k * 3.5 + Math.sin(t + p) * 0.3, y + 0.4 + k * 9, z + k * 1.5);
            dummy.rotation.set(p, t * 0.2 + p, 0);
            const fade = k < 0.85 ? 1 : (1 - k) / 0.15;
            dummy.scale.setScalar(s * fade); dummy.updateMatrix(); smoke.setMatrixAt(c * PUFFS + p, dummy.matrix);
          }
        }
        smoke.instanceMatrix.needsUpdate = true;
        smoke.material.color.setRGB(0.91 - n * 0.6, 0.89 - n * 0.6, 0.86 - n * 0.58);

        for (const m of moored) {
          const h = wave(env, m.x, m.z, t) * 0.55;
          m.b.position.y = h + 0.1;
          m.b.rotation.set(Math.sin(t * 1.3 + m.ph) * 0.06, m.r + Math.sin(t * 0.3 + m.ph) * 0.08, Math.sin(t * 1.1 + m.ph) * 0.08);
        }

        const u = ((t * 4.2) / routeLen) % 1;
        route.getPointAt(u, tmp); route.getTangentAt(u, tan);
        traveller.position.set(tmp.x, wave(env, tmp.x, tmp.z, t) * 0.8 + 0.1, tmp.z);
        traveller.rotation.set(Math.sin(t * 1.4) * 0.05, Math.atan2(tan.x, tan.z), Math.sin(t * 1.1) * 0.12);
      },
    };
  },
};
