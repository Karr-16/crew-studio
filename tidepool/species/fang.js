// Fang: a patient omni-hunter. Grazes to idle cheaply, strikes with lead pursuit
// when hungry, spaces out from kin, and breeds only when prey is plentiful.
export default {
  name: 'Fang',
  color: '#d1495b',
  author: 'predator',
  blurb: 'Lead-pursuit omni hunter that grazes between kills, rests when full, and breeds only when prey is plentiful.',
  traits: { speed: 1.45, size: 1.4, sense: 95, diet: 'omni' },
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
    // Remember local prey abundance (smoothed) for breeding decisions.
    m.pd = (m.pd || 0) * 0.98 + preyN * 0.02;
    m.signal = prey ? 1 : 0;
    // Prey management: only hunt freely in herds; lone prey is spared unless starving.
    const hungry = (E < minE * 1.1 && preyN >= 3) || E < minE * 0.7;
    const repro = E > minE + 40 && (m.pd > 1.2 + kinN * 0.5 || (E > minE + 70 && kinN < 3));
    if (threat && threat.dist < 70) return { ax: -threat.dx, ay: -threat.dy, reproduce: false };
    if (prey && (hungry || (prey.dist < 20 && preyN >= 3 && E < minE * 1.5))) {
      // Lead pursuit: aim where prey will be.
      const t = Math.min(prey.dist / 1.4, 25);
      return { ax: prey.dx + prey.vx * t - self.vx * 3, ay: prey.dy + prey.vy * t - self.vy * 3, reproduce: repro };
    }
    // Contact always kills, so a sated Fang sidesteps prey to leave breeding stock.
    if (prey && prey.dist < 22) { kx -= prey.dx / prey.dist * 2; ky -= prey.dy / prey.dist * 2; }
    if (food && food.dist < 60) return { ax: food.dx + kx * 20, ay: food.dy + ky * 20, reproduce: repro };
    // Follow kin that signal prey, otherwise slow cruise.
    for (const s of senses) if (s.kind === 'creature' && s.kin && s.signal > 0.5 && s.dist > 30) {
      return { ax: s.dx * 0.3, ay: s.dy * 0.3, reproduce: repro };
    }
    if (m.h === undefined) m.h = self.rand() * 6.283;
    m.h += (self.rand() - 0.5) * 0.25;
    return { ax: Math.cos(m.h) * 0.12 + kx * 0.2, ay: Math.sin(m.h) * 0.12 + ky * 0.2, reproduce: repro };
  },
};
