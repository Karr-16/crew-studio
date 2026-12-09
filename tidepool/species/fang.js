// Fang v2 (round 2). Round 1: Fang (1.4) could eat nothing, since every rival was >= 1.2.
// Now: size 1.7 reaches anything <= ~1.4 (Shoal/Sages-class grazers), while speed 1.8 and
// sense 100 let it spot and outrun the size-3 omnivores that could swallow it. It grazes
// economically between kills (plankton is the backstop when prey runs out), hunts only when
// hungry or a herd is in view, sidesteps prey when sated (contact kills), and runts that
// drift below 1.55 don't breed, so the lineage keeps its bite.
const MINSZ = 1.55, HUNGER = 1.0, HERD = 2, KIN = 5, THREAT_D = 50, GRAZE = 0.25;
export default {
  name: 'Fang',
  color: '#d1495b',
  author: 'predator',
  blurb: 'Fast mid-size omni: outruns giants, grazes cheaply, hunts small grazers only when hungry or in herds, and culls runts from breeding.',
  traits: { speed: 1.8, size: 1.7, sense: 100, diet: 'omni' },
  think(self, senses) {
    const m = self.mem, my = self.traits.size, E = self.energy;
    const minE = 30 + 25 * my;
    let prey = null, threat = null, food = null, kinN = 0, preyN = 0, kx = 0, ky = 0;
    for (const s of senses) {
      if (s.kind === 'food') { if (!food) food = s; continue; }
      if (s.kin) { kinN++; if (s.dist < 40) { kx -= s.dx / (s.dist + 1); ky -= s.dy / (s.dist + 1); } continue; }
      if (s.size * 1.2 <= my) { preyN++; if (!prey) prey = s; }
      else if (!threat && s.dist < THREAT_D && s.diet !== 'grazer' && my * 1.2 <= s.size) threat = s;
    }
    m.signal = prey ? 1 : 0;
    const hunt = prey && ((E < minE * HUNGER && preyN >= HERD) || E < minE * 0.45);
    const repro = my >= MINSZ && E > minE && kinN < KIN;
    if (threat) {
      // Flee, leading away from where the threat is heading.
      const d = threat.dist || 1;
      return { ax: -threat.dx / d - threat.vx * 0.3 + kx * 0.2, ay: -threat.dy / d - threat.vy * 0.3 + ky * 0.2, reproduce: false };
    }
    if (hunt) {
      // Lead pursuit: aim where the prey will be.
      const t = Math.min(prey.dist / 1.5, 30);
      return { ax: prey.dx + prey.vx * t - self.vx * 2, ay: prey.dy + prey.vy * t - self.vy * 2, reproduce: repro };
    }
    // Sated: sidestep prey so the herd survives to feed us later.
    if (prey && prey.dist < 30) { kx -= prey.dx / prey.dist * 2; ky -= prey.dy / prey.dist * 2; }
    if (food) {
      // Graze economically: gentle thrust, coast in (speed costs energy).
      const g = food.dist < 10 ? 0.12 : GRAZE, d = food.dist || 1;
      return { ax: food.dx / d * g + kx * 0.3, ay: food.dy / d * g + ky * 0.3, reproduce: repro };
    }
    for (const s of senses) if (s.kind === 'creature' && s.kin && s.signal > 0.5 && s.dist > 30) {
      return { ax: s.dx * 0.3, ay: s.dy * 0.3, reproduce: repro };
    }
    if (m.h === undefined) m.h = self.rand() * 6.283;
    m.h += (self.rand() - 0.5) * 0.25;
    return { ax: Math.cos(m.h) * 0.12 + kx * 0.2, ay: Math.sin(m.h) * 0.12 + ky * 0.2, reproduce: repro };
  },
};
