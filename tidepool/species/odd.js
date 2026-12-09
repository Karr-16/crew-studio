// Mooncalves: giant, slow, predator-proof grazers that live by the season.
// Size 3 means nothing in the pool can be 1.2x bigger, so they cannot be eaten.
// They pay for that bulk by sleeping through the lean half of the food cycle
// (drifting costs only base upkeep), feeding hard in the bloom, and calving
// only when the bloom is rising so young are born into plenty.
// Kin repel each other so the herd spreads across the pool instead of overgrazing one patch.
const TWO_PI = Math.PI * 2;
export default {
  name: 'Mooncalves',
  color: '#e8d27a',
  author: 'wildcard',
  blurb: 'Giant, uneatable, seasonal sleepers: hibernate in the lean tide, gorge and calve in the bloom.',
  traits: { speed: 0.7, size: 3, sense: 70, diet: 'grazer' },
  think(self, senses) {
    const m = self.mem;
    // season phase matches engine: 1 + 0.5*sin(tick/1500*2pi)
    const s = Math.sin(self.tick / 1500 * TWO_PI);
    const rising = Math.cos(self.tick / 1500 * TWO_PI) > -0.2;
    let fx = 0, fy = 0, best = null, kx = 0, ky = 0;
    for (let i = 0; i < senses.length; i++) {
      const o = senses[i];
      if (o.kind === 'food') {
        if (!best) best = o;
        // pull toward food mass, weighted by closeness
        const w = 1 / (o.dist + 5);
        fx += o.dx * w; fy += o.dy * w;
      } else if (o.kin && o.dist < 45) {
        const w = 1 / (o.dist + 1);
        kx -= o.dx * w; ky -= o.dy * w;
      }
    }
    // sleeping: lean season, or very fat; still snap at food that is right there
    const hungry = self.energy < 70;
    const sleep = (s < -0.25 && !hungry) || (self.energy > 160 && !best);
    m.signal = sleep ? 0 : 1;
    const reproduce = self.energy > (rising && s > -0.3 ? 115 : 170);
    if (best && (!sleep || best.dist < 20)) {
      const ax = best.dx * 0.6 + fx * 4 + kx * 3, ay = best.dy * 0.6 + fy * 4 + ky * 3;
      return { ax, ay, reproduce };
    }
    if (sleep) return { ax: kx * 0.5, ay: ky * 0.5, reproduce };
    if (m.h === undefined) m.h = self.rand() * TWO_PI;
    m.h += (self.rand() - 0.5) * 0.2;
    return { ax: Math.cos(m.h) * 0.2 + kx * 3, ay: Math.sin(m.h) * 0.2 + ky * 3, reproduce };
  },
};
