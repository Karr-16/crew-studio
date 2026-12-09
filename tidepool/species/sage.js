// Sages: slow, armoured grazers that ration themselves to the seasons.
const TAU = Math.PI * 2;
export default {
  name: 'Sages',
  color: '#6b8f3a',
  author: 'ecologist',
  blurb: 'Big, slow, predator-proof grazers that only breed in good seasons and when the local meadow is not crowded.',
  traits: { speed: 0.7, size: 2.6, sense: 55, diet: 'grazer' },
  think(self, senses) {
    const m = self.mem, t = self.traits;
    // Season the engine uses: food = 1 + 0.5 sin(2*pi*tick/1500).
    const ph = self.tick / 1500 * TAU;
    const season = Math.sin(ph), trend = Math.cos(ph);
    let food = 0, kin = 0, fx = 0, fy = 0, best = null, bestScore = -1;
    let threatX = 0, threatY = 0, threat = false, kx = 0, ky = 0;
    for (const s of senses) {
      if (s.kind === 'food') {
        food++;
        const w = 1 / (s.dist + 4);
        fx += s.dx * w; fy += s.dy * w;
        if (!best) best = s;
      } else if (s.kin) {
        kin++;
        if (s.dist < 18) { kx -= s.dx / (s.dist + 1); ky -= s.dy / (s.dist + 1); }
      } else if (s.diet !== 'grazer' && s.size >= t.size * 1.15) {
        threat = true; threatX -= s.dx / (s.dist + 1); threatY -= s.dy / (s.dist + 1);
      }
    }
    m.signal = Math.min(1, food / 12);
    const minE = 30 + 25 * t.size;
    // Breed only with a real surplus, in a rising/good season, with food nearby and few kin competing.
    const good = season > -0.3 || trend > 0.6;
    const reproduce = !threat && good && self.energy > minE + (globalThis.SAGE_EXTRA ?? 45) && food >= 3 && kin <= 3 && self.age > 150;
    if (threat) return { ax: threatX * 10, ay: threatY * 10, reproduce: false };
    if (best) {
      // Move toward the nearest pellet, biased to the dense side, gently spread from kin.
      const ax = best.dx / (best.dist + 1) + fx * 0.6 + kx * 0.8;
      const ay = best.dy / (best.dist + 1) + fy * 0.6 + ky * 0.8;
      return { ax: ax * 0.3, ay: ay * 0.3, reproduce };
    }
    // Nothing seen: drift. In famine wander slowly (moving costs), otherwise roam.
    if (m.h === undefined) m.h = self.rand() * TAU;
    m.h += (self.rand() - 0.5) * 0.25;
    const g = season < -0.4 ? 0.06 : 0.15;
    return { ax: Math.cos(m.h) * g + kx, ay: Math.sin(m.h) * g + ky, reproduce: false };
  },
};
