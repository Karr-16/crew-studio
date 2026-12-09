// Fang v2: a big lead-pursuit omni. Round 1 taught that blind designers all went
// size >= 1.2, so Fang now sits at 2.6: big enough to eat anything up to ~2.15
// (Sages, Shoal, Mimics) while grazing plankton between hunts. Runts (size < 2.5)
// do not breed, so mutation can't shrink the lineage out of its prey range.
const MINSZ = +(process?.env?.FM ?? 2.5);
const HUNGER = +(process?.env?.FH ?? 0.8), HERD = +(process?.env?.FN ?? 3), KIN = +(process?.env?.FK ?? 1), RE = +(process?.env?.FR ?? 15), GZ = +(process?.env?.FG ?? 0.3);
export default {
  name: 'Fang',
  color: '#d1495b',
  author: 'predator',
  blurb: 'Big lead-pursuit omni: grazes to idle, hunts anything 1.2x smaller, rations kills, and culls runts from breeding.',
  traits: { speed: +(process?.env?.FS ?? 1.3), size: +(process?.env?.FZ ?? 2.6), sense: +(process?.env?.FE ?? 80), diet: process?.env?.FD ?? 'omni' },
  think(self, senses) {
    const m = self.mem, my = self.traits.size, E = self.energy;
    const minE = 30 + 25 * my;
    let prey = null, threat = null, food = null, kinN = 0, preyN = 0, kx = 0, ky = 0;
    for (const s of senses) {
      if (s.kind === 'food') { if (!food) food = s; continue; }
      if (s.kin) { kinN++; if (s.dist < 40) { kx -= s.dx / (s.dist + 1); ky -= s.dy / (s.dist + 1); } continue; }
      if (s.size * 1.2 <= my) { preyN++; if (!prey) prey = s; }
      else if (!threat && s.diet !== 'grazer' && my * 1.2 <= s.size) threat = s;
    }
    m.pd = (m.pd || 0) * 0.98 + preyN * 0.02;
    m.signal = prey ? 1 : 0;
    // Hunt when not gorged; spare lone prey unless genuinely hungry.
    // Prey management: Fang eats only when hungry and only from herds (3+ in view);
    // a starving Fang takes anything. Sated Fangs sidestep prey, since contact kills.
    const hunt = prey && ((E < minE * HUNGER && preyN >= HERD) || E < minE * 0.45);
    const repro = my >= MINSZ && E > minE + RE && kinN < KIN;
    if (threat) { const d = threat.dist || 1; return { ax: -threat.dx / d - threat.vx * 0.3 + kx * 0.2, ay: -threat.dy / d - threat.vy * 0.3 + ky * 0.2, reproduce: false }; }
    if (hunt) {
      const t = Math.min(prey.dist / 1.5, 30);
      return { ax: prey.dx + prey.vx * t - self.vx * 2, ay: prey.dy + prey.vy * t - self.vy * 2, reproduce: repro };
    }
    if (prey && prey.dist < 30) { kx -= prey.dx / prey.dist * 2; ky -= prey.dy / prey.dist * 2; }
    if (food) {
      // Graze economically: gentle thrust, coast in (speed costs energy).
      const g = food.dist < 10 ? 0.12 : GZ, d = food.dist || 1;
      return { ax: food.dx / d * g + kx * 0.3, ay: food.dy / d * g + ky * 0.3, reproduce: repro };
    }
    // Follow kin that see prey, else slow cruise.
    for (const s of senses) if (s.kind === 'creature' && s.kin && s.signal > 0.5 && s.dist > 30) {
      return { ax: s.dx * 0.3, ay: s.dy * 0.3, reproduce: repro };
    }
    if (m.h === undefined) m.h = self.rand() * 6.283;
    m.h += (self.rand() - 0.5) * 0.25;
    return { ax: Math.cos(m.h) * 0.12 + kx * 0.2, ay: Math.sin(m.h) * 0.12 + ky * 0.2, reproduce: repro };
  },
};
