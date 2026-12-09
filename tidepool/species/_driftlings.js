// Example species (house baseline). Files starting with _ are baselines.
export default {
  name: 'Driftlings',
  color: '#8a96a8',
  author: 'house',
  blurb: 'Drift toward the nearest plankton, flee anything hunting.',
  traits: { speed: 1.0, size: 1.0, sense: 60, diet: 'grazer' },
  think(self, senses) {
    for (const s of senses) {
      if (s.kind === 'creature' && !s.kin && s.diet !== 'grazer' && s.size >= self.traits.size * 1.2) {
        return { ax: -s.dx, ay: -s.dy, reproduce: false };
      }
    }
    const f = senses.find(s => s.kind === 'food');
    if (f) return { ax: f.dx, ay: f.dy, reproduce: self.energy > 80 };
    if (!self.mem.h) self.mem.h = self.rand() * Math.PI * 2;
    self.mem.h += (self.rand() - 0.5) * 0.3;
    return { ax: Math.cos(self.mem.h) * 0.1, ay: Math.sin(self.mem.h) * 0.1, reproduce: self.energy > 80 };
  },
};
