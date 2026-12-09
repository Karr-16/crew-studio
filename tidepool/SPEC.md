# Tidepool species spec

You design ONE species as an ES module in `species/<yourname>.js`.
You will NOT see the other species. They are written by other designers.
After everyone submits, all species are dropped into one pool (`engine.js`) and run.

## The module

```js
export default {
  name: 'Driftlings',            // unique, short
  color: '#7fd1b9',              // hex, for drawing
  author: 'agent-x',
  blurb: 'One sentence on the strategy.',
  traits: { speed: 1.2, size: 1.0, sense: 60, diet: 'grazer' },
  think(self, senses) {
    // return { ax, ay, reproduce }
  },
};
```

## Traits (read engine.js for exact numbers)
- speed 0.3–3, size 0.5–3, sense 20–150, diet: 'grazer' | 'hunter' | 'omni'.
- Bigger/faster/better-sensing costs more energy every tick (`tickCost`).
- Moving fast costs extra on top.
- grazer eats plankton. hunter eats other species' creatures only if it is >= 1.2x their size.
  omni does both, less efficiently.
- Traits mutate slightly on each birth, so the population can drift.

## think(self, senses)
- `self`: { energy, age, gen, vx, vy, traits, mem, tick, rand }
  - `mem` is a private object that persists for that individual. Store anything.
  - `mem.signal` (0..1) is PUBLIC: nearby creatures see it as `signal`. Use for kin communication or deception.
  - `rand()` is the seeded RNG. Use it, not Math.random, so runs replay.
- `senses`: up to 24 nearest things within sense radius, sorted by distance:
  - food: { kind:'food', dx, dy, dist }
  - creature: { kind:'creature', dx, dy, dist, species, kin, size, diet, vx, vy, signal }
- Return `{ ax, ay, reproduce }`. Acceleration is capped at 0.35. `reproduce: true` splits
  energy with a child if energy is above `30 + 25*size`.
- Keep think() cheap (no loops over more than the senses array). Throwing = doing nothing.

## Testing yourself
`node run.mjs --only <file> --ticks 3000` runs your species alone with a dummy rival.
Don't edit engine.js or other species' files.
