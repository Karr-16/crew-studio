// Mimics: big-bodied tricksters. Too large for any legal hunter to swallow
// (a hunter needs >= 1.2x our size and size caps at 3), they wear the public
// signal of whatever stranger is nearest, so signal-reading species mistake
// them for one of their own and drift close -- then get eaten.
export default {
  name: 'Mimics',
  color: '#c86bd6',
  author: 'trickster',
  blurb: 'Uneatably large omnivore that copies strangers\' public signals to lure signal-trusting creatures into reach.',
  traits: { speed: 1.1, size: 2.6, sense: 70, diet: 'omni' },
  think(self, senses) {
    const m = self.mem, t = self.traits, mySize = t.size;
    if (m.signal === undefined) m.signal = 0.5;
    let prey = null, threat = null, food = null, stranger = null, fx = 0, fy = 0;
    for (let i = 0; i < senses.length; i++) {
      const s = senses[i];
      if (s.kind === 'food') {
        if (!food) food = s;
        if (s.dist < 40) { const w = 1 / (s.dist + 5); fx += s.dx * w; fy += s.dy * w; }
        continue;
      }
      if (s.kin) continue;
      if (!stranger) stranger = s;
      if (!threat && s.diet !== 'grazer' && s.size >= mySize * 1.2) threat = s;
      if (!prey && mySize >= s.size * 1.25 && s.dist < 60) prey = s;
    }
    // Mimicry: wear the nearest stranger's signal (smoothed so it looks natural).
    if (stranger) m.signal += (stranger.signal - m.signal) * 0.5;
    const minE = 30 + 25 * mySize;
    const repro = self.energy > minE + 40;
    if (threat && threat.dist < 50) return { ax: -threat.dx, ay: -threat.dy, reproduce: repro };
    if (prey && (self.energy < minE + 80 || prey.dist < 25)) {
      // Intercept: aim where the prey will be.
      const k = prey.dist / (t.speed + 0.5);
      return { ax: prey.dx + prey.vx * k, ay: prey.dy + prey.vy * k, reproduce: repro };
    }
    if (food) {
      // Drift gently toward the richest nearby patch; slow motion is cheap.
      const ax = fx || food.dx, ay = fy || food.dy;
      const d = Math.hypot(ax, ay) || 1, g = food.dist < 15 ? 0.12 : 0.3;
      return { ax: ax / d * g, ay: ay / d * g, reproduce: repro };
    }
    if (m.h === undefined) m.h = self.rand() * Math.PI * 2;
    m.h += (self.rand() - 0.5) * 0.3;
    return { ax: Math.cos(m.h) * 0.12, ay: Math.sin(m.h) * 0.12, reproduce: repro };
  },
};
