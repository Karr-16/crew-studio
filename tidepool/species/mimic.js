// Mimics: an eavesdropping kleptoparasite in a giant's body.
// Round 2: rivals went big omni to eat everyone; at size 3 nothing can eat Mimics,
// and as a pure grazer they get full plankton value while omni giants get 0.6x.
// Runts (size <= 2.7) never breed, so the lineage stays uneatable.
// Rivals only trust their own kin's signals -- but they still SHOUT them in public.
// Several species broadcast "how rich is my patch" beacons; Mimics read every
// stranger's beacon, follow the loudest one to the plankton, and graze it out
// from under them. Mimics themselves broadcast a constant, meaningless 0 so
// nobody can eavesdrop back. Threats are judged by size/diet only, and Mimics
// also flee from strangers screaming a max-level alarm (free early warning).
const TAU = Math.PI * 2;
export default {
  name: 'Mimics',
  color: '#c86bd6',
  author: 'trickster',
  blurb: 'Eavesdropper that decodes rivals\' public food beacons and alarm calls, steals their patches, and broadcasts nothing.',
  traits: { speed: 1.2, size: 3, sense: 80, diet: 'grazer' },
  think(self, senses) {
    const m = self.mem, t = self.traits, my = t.size;
    m.signal = 0;
    let fx = 0, fy = 0, best = null, nFood = 0, tx = 0, ty = 0, threat = false;
    let kx = 0, ky = 0, kinN = 0, tip = null, tipV = 0.12;
    for (let i = 0; i < senses.length; i++) {
      const s = senses[i];
      if (s.kind === 'food') {
        nFood++;
        if (!best) best = s;
        const w = 1 / (s.dist + 6);
        fx += s.dx * w; fy += s.dy * w;
        continue;
      }
      if (s.kin) {
        kinN++;
        if (s.dist < 22) { kx -= s.dx / (s.dist + 1); ky -= s.dy / (s.dist + 1); }
        continue;
      }
      if (s.diet !== 'grazer' && s.size >= my * 1.18) {
        threat = true; tx -= s.dx / (s.dist + 1); ty -= s.dy / (s.dist + 1);
      } else if (s.signal >= 0.97 && s.size < my * 1.5 && s.dist < 50) {
        // A stranger's top-level scream: probably a predator behind it.
        tx -= s.dx / (s.dist + 1) * 0.3; ty -= s.dy / (s.dist + 1) * 0.3;
      } else if (s.diet === 'grazer' && s.signal > tipV && s.signal < 0.55 && s.dist > 20) {
        // Mid-range public value from a grazer = "food here" beacon. Steal the tip.
        tipV = s.signal; tip = s;
      }
    }
    const minE = 30 + 25 * my;
    const season = Math.sin(self.tick / 1500 * TAU), trend = Math.cos(self.tick / 1500 * TAU);
    const good = season > -0.4 || trend > 0.5;
    const repro = self.energy > minE + (good ? 20 : 60) && kinN <= 5 && my > 2.7;
    if (threat) return { ax: tx * 10, ay: ty * 10, reproduce: false };
    if (best) {
      const ax = best.dx / (best.dist + 1) + fx * 0.6 + kx * 0.5 + tx;
      const ay = best.dy / (best.dist + 1) + fy * 0.6 + ky * 0.5 + ty;
      const g = good ? 0.35 : 0.22;
      return { ax: ax * g, ay: ay * g, reproduce: repro };
    }
    if (tip) return { ax: tip.dx * 0.02 + kx * 0.5 + tx, ay: tip.dy * 0.02 + ky * 0.5 + ty, reproduce: false };
    if (m.h === undefined) m.h = self.rand() * TAU;
    m.h += (self.rand() - 0.5) * 0.3;
    const g = good ? 0.15 : 0.08;
    return { ax: Math.cos(m.h) * g + kx * 0.5 + tx, ay: Math.sin(m.h) * g + ky * 0.5 + ty, reproduce: false };
  },
};
