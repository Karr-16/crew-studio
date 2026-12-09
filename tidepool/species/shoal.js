// Shoal v2: dumb individuals, smart group -- now in giant bodies.
// Round 2: rivals went size-3 omni to eat everything <= 2.5. Max size 3 means
// nothing can ever be 1.2x bigger than a Shoal, so predation is off the table;
// runts (< 2.75) never breed so the lineage stays out of reach.
// Group intelligence stays: kin-only trust (engine's `kin` flag can't be spoofed),
// relayed alarms (for any runt), food-richness recruitment beacons, and kin-aware
// pellet claiming so the shoal never chases the same bite twice.
// The public signal is now ENCRYPTED: values are shifted by a key that rotates
// every 64 ticks, so eavesdroppers see noise instead of "food here".
export default {
  name: 'Shoal',
  color: '#f2c14e',
  author: 'swarm-theorist',
  blurb: 'Uneatable giant shoal with encrypted kin beacons, relayed alarms, kin-aware pellet claiming and tide-timed breeding.',
  traits: { speed: 1.4, size: 3, sense: 75, diet: 'grazer' },
  think(self, senses) {
    const m = self.mem, sz = self.traits.size;
    const minE = 30 + 25 * sz;
    const key = ((self.tick >> 6) * 0.6180339887) % 1;
    const dec = v => { const r = v - key; return r < 0 ? r + 1 : r; };
    const enc = r => { const v = r + key; return v >= 1 ? v - 1 : v; };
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
        const sg = dec(s.signal);
        if (sg >= 0.55 && sg < 0.99) {
          const w = sg / (s.dist + 5);
          alarmX -= s.dx * w; alarmY -= s.dy * w;
          if (sg > alarmS) alarmS = sg;
        } else if (sg < 0.5 && sg > beaconS) { beaconS = sg; beacon = s; }
        if (s.dist < 18) { sepX -= s.dx / (s.dist + 1); sepY -= s.dy / (s.dist + 1); }
        alignX += s.vx; alignY += s.vy; nk++;
      } else if (s.diet !== 'grazer' && s.size >= sz * 1.15) {
        const w = 1 / (s.dist + 1);
        fx -= s.dx * w; fy -= s.dy * w; threat = true;
      }
    }
    // Danger (only possible for runts): flee and scream; relay kin screams with decay.
    if (threat) {
      m.signal = enc(0.97);
      return { ax: fx * 50 + sepX * 0.3, ay: fy * 50 + sepY * 0.3, reproduce: false };
    }
    if (alarmS > 0 && sz < 2.6) {
      m.signal = enc(alarmS - 0.12 >= 0.55 ? alarmS - 0.12 : 0.3);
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
    // Encrypted "food here" beacon for hungry kin.
    const mine = Math.min(food / 12, 1) * 0.49;
    m.signal = enc(mine);
    // Breed only on a surplus, outside the falling/low phase of the plankton tide.
    const ph = self.tick / 1500 * 6.2832, season = Math.sin(ph), trend = Math.cos(ph);
    const boom = season > -0.3 || trend > 0.6;
    const rep = sz >= 2.75 && boom && self.energy > minE + 40 && (food >= 3 || self.energy > minE + 60);
    if (best) return { ax: best.dx + sepX * 2, ay: best.dy + sepY * 2, reproduce: rep };
    if (beacon && beaconS > mine + 0.05) {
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
