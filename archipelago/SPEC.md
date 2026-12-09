# Archipelago island spec

You build ONE island as an ES module in `islands/<file>.js`. Other agents build the other islands
at the same time; you will not see theirs. All islands sit on a ring in one shared 3D ocean with a
day/night cycle (see `world.js`). People fly a camera around and tap islands to visit them.

## Module shape

```js
export default {
  name: 'Short Name',
  author: 'your-role',
  color: '#hex',                 // swatch on the island button
  blurb: 'One or two sentences a visitor reads when they fly in.',
  build({ THREE, rng, R, H, waveHeight }) {
    const group = new THREE.Group();
    // ...build meshes into group...
    return { group, update(t, dt, env) { /* animate */ } };
  },
};
```

- Local coordinates: island centre at (0,0,0), y up, sea level y=0 (waves move about ±3).
  Stay inside radius `R` (70) on x/z and below height `H` (60). Things may sit under water.
- The camera arrives looking at the island from the ring's centre side (local -z side faces
  the centre... roughly; make it look good from all sides).
- `rng()` is seeded: use it instead of Math.random so the island is the same every visit.
- `env`: { t, dt, phase (0..1 time of day: 0 midnight, .25 sunrise, .5 noon, .75 sunset),
  night (0..1), sunDir (Vector3), waveHeight(x, z, t) }. Note waveHeight takes WORLD coords;
  for bobbing local things, an approximation is fine.
- `THREE` is three.js r169. Only core THREE is available (no addons, no loaders, no external files).
  Procedural everything: geometry, CanvasTexture, vertex colors, custom shaders are all fine.

## Budgets (the whole world runs on phones)
- Max ~60k triangles. Use InstancedMesh for repeated things.
- Max 2 lights of your own (PointLight/SpotLight), no shadow-casting lights of your own.
  For glowing windows etc. use emissive materials driven by env.night.
- update() must be cheap: no allocations per frame, no geometry rebuilds.
- Every mesh casts and receives shadows automatically (set castShadow=false on tiny/many things).

## Make it great
- It should be delightful up close AND readable from far away (a strong silhouette).
- Something should move. Something should change at night.
- Low-poly with flatShading looks good here; choose a palette with intent.

## Seeing your work
`node preview.cjs --only <file>.js --out /tmp/claude-0/s/583578681745/scratchpad/<file>-day.png --phase 0.42`
then `--phase 0.85` for night. Read the PNGs to look at them. Iterate until you're proud of it.
Console errors are printed; fix them. Only create/edit your own file in islands/.
Don't edit world.js, index.html, preview.cjs, or other islands.
