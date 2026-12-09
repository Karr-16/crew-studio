// Sages: patient grazers that time their breeding to the plankton tide.
// Breed hard in the boom (food piles up), stop and fatten as the tide turns,
// sit still through the famine (motion costs energy), and spread out from kin.
const TAU = Math.PI * 2;
const P = globalThis.SAGE_P || {};
const SURPLUS = P.surplus ?? 10, KINMAX = P.kinmax ?? 8, LEAN = P.lean ?? 70;
export default {
  name: 'Sages',
  color: '#6b8f3a',
  author: 'ecologist',
  blurb: 'Breed in the boom, fatten as the tide turns, idle through famine, never crowd kin.',
  traits: { speed: P.speed ?? 1.2, size: P.size ?? 1.2, sense: P.sense ?? 70, diet: 'grazer' },
  think(self, senses) {
    const m = self.mem, t = self.traits;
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
        if (s.dist < 25) { kx -= s.dx / (s.dist + 1); ky -= s.dy / (s.dist + 1); }
        if (s.signal > 0.95) { alarm = true; tx -= s.dx / (s.dist + 1); ty -= s.dy / (s.dist + 1); }
        else if (!rich && s.signal > 0.4 && s.dist > 25) rich = s;
      } else if (s.diet !== 'grazer' && s.size >= t.size * 1.15) {
        threat = true; tx -= s.dx / (s.dist + 1); ty -= s.dy / (s.dist + 1);
      }
    }
    m.signal = threat ? 1 : Math.min(0.9, food / 11);
    if (threat || alarm) return { ax: tx * 10, ay: ty * 10, reproduce: false };

    const minE = 30 + 25 * t.size;
    // Boom = plankton rising or high. Once it starts to fall, a parent needs reserves to last the ebb.
    const boom = trend > -0.2 || season > 0.5;
    const famine = season < -0.2;
    const need = boom ? SURPLUS : LEAN;
    let others = 0; for (const s of senses) if (s.kind === 'creature' && s.diet !== 'hunter') others++;
    const reproduce = t.size >= (P.cull ?? 0) && self.energy > (P.hoard ?? 0) && self.energy > minE + need && kin <= KINMAX && food >= (P.ratio ?? 0) * others && (boom || food >= 4);

    if (best) {
      const ax = best.dx / (best.dist + 1) + fx * 0.5 + kx * 0.6;
      const ay = best.dy / (best.dist + 1) + fy * 0.5 + ky * 0.6;
      const g = famine && best.dist > 15 ? 0.15 : 0.35;
      return { ax: ax * g, ay: ay * g, reproduce };
    }
    if (rich) return { ax: rich.dx * 0.01 + kx, ay: rich.dy * 0.01 + ky, reproduce: false };
    if (m.h === undefined) m.h = self.rand() * TAU;
    m.h += (self.rand() - 0.5) * 0.25;
    const g = famine ? 0.05 : 0.12;
    return { ax: Math.cos(m.h) * g + kx, ay: Math.sin(m.h) * g + ky, reproduce: false };
  },
};
