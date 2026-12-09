// Mimics: a cheap, lean grazer that lies with its public signal.
// Big enough (2.1) that only a near-max-size hunter (>=2.52) can swallow it.
// It wears the signal of nearby strangers -- preferring the signal of strangers
// that are fleeing (likely an alarm code) -- so species that coordinate through
// `signal` mistake Mimics for kin or panic off food patches the Mimics then eat.
// It trusts nothing it hears: threats are judged only by size and diet, and it
// leads its escape by the predator's velocity.
export default {
  name: 'Mimics',
  color: '#c86bd6',
  author: 'trickster',
  blurb: 'Lean grazer that copies strangers\' signals (alarm calls first) to spook rivals off food and pass as kin.',
  traits: { speed: 1.1, size: 2.1, sense: 60, diet: 'grazer' },
  think(self, senses) {
    const m = self.mem, t = self.traits, my = t.size;
    if (m.signal === undefined) { m.signal = 0.5; m.alarm = -1; }
    let food = null, threat = null, near = null, kin = null, rival = 0;
    for (let i = 0; i < senses.length; i++) {
      const s = senses[i];
      if (s.kind === 'food') { if (!food) food = s; continue; }
      if (s.kin) { if (!kin) kin = s; continue; }
      if (!near) near = s;
      if (!threat && s.diet !== 'grazer' && s.size >= my * 1.18) threat = s;
      // A stranger moving fast away from something is probably calling alarm.
      const sp2 = s.vx * s.vx + s.vy * s.vy;
      if (sp2 > 0.5 && s.signal !== undefined) m.alarm = s.signal;
      if (s.diet !== 'hunter' && s.dist < 45) rival++;
    }
    const minE = 30 + 25 * my;
    const repro = self.energy > minE + 25;
    if (threat) {
      // Copy the panic call ourselves -- rivals flee with us and dilute the hunter's attention.
      if (m.alarm >= 0) m.signal = m.alarm;
      const k = 4;
      const px = threat.dx + threat.vx * k, py = threat.dy + threat.vy * k;
      const d = Math.hypot(px, py) || 1;
      return { ax: -px / d, ay: -py / d, reproduce: false };
    }
    // Rivals around our food: broadcast their alarm to scatter them; else mimic the nearest stranger.
    if (rival && m.alarm >= 0 && food && food.dist < 40) m.signal = m.alarm;
    else if (near) m.signal += (near.signal - m.signal) * 0.5;
    if (food) {
      const d = food.dist || 1;
      const g = food.dist < 8 ? 0.15 : 0.35;
      return { ax: food.dx / d * g, ay: food.dy / d * g, reproduce: repro };
    }
    // No food in sight: spread away from kin, wander otherwise.
    if (m.h === undefined) m.h = self.rand() * Math.PI * 2;
    m.h += (self.rand() - 0.5) * 0.4;
    let ax = Math.cos(m.h) * 0.2, ay = Math.sin(m.h) * 0.2;
    if (kin && kin.dist < 25) { ax -= kin.dx / (kin.dist + 1) * 0.15; ay -= kin.dy / (kin.dist + 1) * 0.15; }
    return { ax, ay, reproduce: repro };
  },
};
