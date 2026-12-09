# Archipelago world-wide systems ("extras")

An extra is an ES module in `extras/<file>.js` that adds something to the WHOLE world, not one island:
traffic between islands, weather, creatures of the open sea, etc.

```js
export default {
  name: 'Sea Lanes',
  author: 'your-role',
  build(ctx) { return { group, update(t, dt, env) {} }; },
};
```

`ctx`: { THREE, rng, scene, camera, renderer, islands, RING, waveHeight, lights: { sun, moon, hemi },
fog, sky (sky shader uniforms: uTop, uHorizon, uSunDir, uSunCol), ocean: { material, mesh }, stars }

- `islands`: [{ name, position (Vector3, world coords), angle, radius (70) }]. Islands sit on a ring
  of radius RING (210) around the origin. Each occupies a 70-radius disc. Stay out of those discs
  except right at their edges (e.g. a boat docking at the rim is fine).
- World coordinates: y up, sea level 0, `waveHeight(x, z, t)` gives the wave surface.
- update() runs every frame AFTER the time-of-day palette and all islands, so you may adjust fog,
  sun/moon/hemi intensity and colour, sky uniforms, ocean material colour. If you change something,
  set it every frame from the palette value (multiply, don't accumulate), so day/night still works.
- `env`: { t, dt, phase (0 midnight .25 sunrise .5 noon .75 sunset), night (0..1), sunDir }.

Budgets: ~40k triangles, max 1 light of your own, no per-frame allocations, phone-friendly.
Use InstancedMesh for many things. Something must change at night.

Seeing it: `node preview.cjs --extras <file>.js --phase 0.42 --wait 8000 --out <png>`
(no --only = overview camera of all five islands). Add `--only harbor.js` to fly to one island.
Only create/edit your own file in extras/. Don't edit world.js, index.html, islands or other extras.
