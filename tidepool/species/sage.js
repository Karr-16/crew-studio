// Sages: patient grazers that ration breeding to the seasons and the local meadow.
const TAU = Math.PI * 2;
export default {
  name: 'Sages',
  color: '#6b8f3a',
  author: 'ecologist',
  blurb: 'Breed only with a fat surplus, in a good or rising season, on an uncrowded meadow; coast through famines; tell kin where the grass is.',
  traits: { speed: 1.6, size: 1.2, sense: 80, diet: 'grazer' },
  think(self, senses) {
    const m = self.mem, t = self.traits;
    // Engine season: food rate = 1 + 0.5 sin(2*pi*tick/1500).
    const ph = self.tick / 1500 * TAU;
    const season = Math.sin(ph), trend = Math.cos(ph);
    let food = 0, kin = 0, best = null, bestD = 1e9, fx = 0, fy = 0;
    let tx = 0, ty = 0, threat = false, alarm = false, kx = 0, ky = 0, rich = null;
    for (const s of senses) {
      if (s.kind === 'food') {
        food++;
        const w = 1 / (s.dist + 6);
        fx += s.dx * w; fy += s.dy * w;
        if (s.dist < bestD) { bestD = s.dist; best = s; }
      } else if (s.kin) {
        kin++;
        if (s.dist < 20) { kx -= s.dx / (s.dist + 1); ky -= s.dy / (s.dist + 1); }
        if (s.signal > 0.95) { alarm = true; tx -= s.dx / (s.dist + 1); ty -= s.dy / (s.dist + 1); }
        else if (!rich && s.signal > 0.4 && s.dist > 25) rich = s;
      } else if (s.diet !== 'grazer' && s.size >= t.size * 1.15) {
        threat = true; tx -= s.dx / (s.dist + 1); ty -= s.dy / (s.dist + 1);
      }
    }
    // Public signal: 0..0.9 = how rich my patch is; 1 = predator alarm.
    m.signal = threat ? 1 : Math.min(0.9, food / 11);
    if (threat || alarm) return { ax: tx * 10, ay: ty * 10, reproduce: false };

    const minE = 30 + 25 * t.size;
    const good = season > -0.3 || trend > 0.6;      // plenty, or famine ending
    const famine = season < -0.3 && trend <= 0.6;
    const reproduce = good && self.energy > minE + 25 && food >= 2 && kin <= 4 && self.age > 100;

    if (best) {
      const ax = best.dx / (best.dist + 1) + fx * 0.5 + kx * 0.6;
      const ay = best.dy / (best.dist + 1) + fy * 0.5 + ky * 0.6;
      // In famine, approach food gently: momentum costs energy.
      const g = famine ? 0.18 : 0.35;
      return { ax: ax * g, ay: ay * g, reproduce };
    }
    if (rich) return { ax: rich.dx * 0.01 + kx, ay: rich.dy * 0.01 + ky, reproduce: false };
    if (m.h === undefined) m.h = self.rand() * TAU;
    m.h += (self.rand() - 0.5) * 0.25;
    const g = famine ? 0.07 : 0.15;
    return { ax: Math.cos(m.h) * g + kx, ay: Math.sin(m.h) * g + ky, reproduce: false };
  },
};
