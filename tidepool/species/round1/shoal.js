// Shoal: dumb individuals, smart group. Kin-only trust (engine's `kin` flag can't be spoofed).
// Public signal: >=0.55 = alarm (relayed with decay), <0.5 = "food here" recruitment strength.
export default {
  name: 'Shoal',
  color: '#f2c14e',
  author: 'swarm-theorist',
  blurb: 'Relayed kin alarm calls, food-rich recruitment beacons, and kin-aware pellet claiming so the shoal never chases the same bite twice.',
  traits: { speed: 1.1, size: 1.3, sense: 75, diet: 'grazer' },
  think(self, senses) {
    const m = self.mem, sz = self.traits.size;
    const minE = 30 + 25 * sz;
    let fx = 0, fy = 0, threat = false;
    let alarmX = 0, alarmY = 0, alarmS = 0;
    let beacon = null, beaconS = 0.08;
    let sepX = 0, sepY = 0, alignX = 0, alignY = 0, nk = 0;
    let food = 0, best = null, bestD = 1e9;
    const kin = [];
    for (const s of senses) {
      if (s.kind === 'food') { food++; continue; }
      if (s.kin) {
        kin.push(s);
        if (s.signal >= 0.55) {
          const w = s.signal / (s.dist + 5);
          alarmX -= s.dx * w; alarmY -= s.dy * w;
          if (s.signal > alarmS) alarmS = s.signal;
        } else if (s.signal > beaconS) { beaconS = s.signal; beacon = s; }
        if (s.dist < 18) { sepX -= s.dx / (s.dist + 1); sepY -= s.dy / (s.dist + 1); }
        alignX += s.vx; alignY += s.vy; nk++;
      } else if (s.diet !== 'grazer' && s.size >= sz * 1.15) {
        const w = 1 / (s.dist + 1);
        fx -= s.dx * w; fy -= s.dy * w; threat = true;
      }
    }
    // Danger: flee and scream; relay others' screams with decay.
    if (threat) {
      m.signal = 1; m.calm = 0;
      return { ax: fx * 50 + sepX * 0.3, ay: fy * 50 + sepY * 0.3, reproduce: false };
    }
    if (alarmS > 0) {
      m.signal = alarmS - 0.12 >= 0.55 ? alarmS - 0.12 : 0.3;
      return { ax: alarmX * 20 + sepX * 0.3, ay: alarmY * 20 + sepY * 0.3, reproduce: false };
    }
    // Pick a pellet no kin is closer to (implicit division of labour).
    for (const s of senses) {
      if (s.kind !== 'food' || s.dist >= bestD) continue;
      let claimed = false;
      for (let i = 0; i < kin.length && i < 6; i++) {
        const k = kin[i];
        if (k.dist > s.dist * 2) break;
        const ddx = s.dx - k.dx, ddy = s.dy - k.dy;
        if (ddx * ddx + ddy * ddy < s.dist * s.dist * 0.8) { claimed = true; break; }
      }
      if (!claimed) { best = s; bestD = s.dist; }
    }
    // Broadcast food richness so hungry kin can find patches.
    m.signal = Math.min(food / 12, 1) * 0.5;
    const rich = food >= 3;
    const rep = self.energy > minE + 25 && (rich || self.energy > minE + 60);
    if (best) return { ax: best.dx + sepX * 2, ay: best.dy + sepY * 2, reproduce: rep };
    if (beacon && beaconS > m.signal + 0.05) {
      return { ax: beacon.dx + sepX * 3, ay: beacon.dy + sepY * 3, reproduce: rep };
    }
    // Loose flocking wander when nothing is known.
    if (m.h === undefined) m.h = self.rand() * 6.283;
    m.h += (self.rand() - 0.5) * 0.4;
    let ax = Math.cos(m.h) * 0.15 + sepX * 0.5, ay = Math.sin(m.h) * 0.15 + sepY * 0.5;
    if (nk) { ax += alignX / nk * 0.05; ay += alignY / nk * 0.05; }
    return { ax, ay, reproduce: rep };
  },
};
