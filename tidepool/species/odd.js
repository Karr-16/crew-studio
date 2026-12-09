// Mooncalves: giant, predator-proof omnivores that live by the season.
// Round 2: everyone else sits at size 1.2-2.1, so a size-3 omni can eat them all
// (needs >=1.2x). They graze by default and lunge at nearby smaller strangers.
// Size 3 means nothing in the pool can be 1.2x bigger, so they cannot be eaten.
// They go torpid at the deepest ebb of the plankton season (drifting is cheap),
// and refuse to calve once mutation shrinks them, so the lineage stays uneatable.
// Kin repel each other so the herd spreads across the pool instead of overgrazing one patch.
const TWO_PI = Math.PI * 2;
export default {
  name: 'Mooncalves',
  color: '#e8d27a',
  author: 'wildcard',
  blurb: 'Max-size, uneatable omnivores: graze, swallow nearby smaller strangers, sleep through the plankton ebb, cull runts from breeding.',
  traits: { speed: 1.6, size: 3, sense: 70, diet: 'omni' },
  think(self, senses) {
    const m = self.mem;
    // season phase matches engine: 1 + 0.5*sin(tick/1500*2pi)
    const s = Math.sin(self.tick / 1500 * TWO_PI);
    let fx = 0, fy = 0, best = null, kx = 0, ky = 0, prey = null;
    const reach = self.traits.size / 1.2;
    for (let i = 0; i < senses.length; i++) {
      const o = senses[i];
      if (o.kind === 'food') {
        if (!best) best = o;
        // pull toward food mass, weighted by closeness
        const w = 1 / (o.dist + 5);
        fx += o.dx * w; fy += o.dy * w;
      } else if (!o.kin) {
        if (!prey && o.size <= reach) prey = o;
      } else if (o.dist < 45) {
        const w = 1 / (o.dist + 1);
        kx -= o.dx * w; ky -= o.dy * w;
      }
    }
    // torpor: deepest ebb of the plankton tide (if fed), or when gorged; still snap at food that is right there
    const sleep = (s < -0.7 && self.energy > 90) || (self.energy > 160 && !best);
    m.signal = sleep ? 0 : 1;
    // lineage discipline: runts (size drifted below 2.75) never calve, keeping the herd too big to eat
    const reproduce = self.energy > 110 && self.traits.size > 2.75;
    if (prey && self.energy < 150 && (prey.dist < 45 || !best)) {
      const ax = prey.dx + prey.vx * 6, ay = prey.dy + prey.vy * 6;
      return { ax, ay, reproduce };
    }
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
