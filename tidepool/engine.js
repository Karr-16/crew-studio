// Tidepool engine: a tiny shared world where independently designed species compete.
// Runs in the browser and in Node (ES module, no dependencies).

export const WORLD = { W: 900, H: 600 };

export const RULES = {
  maxCreatures: 600,          // hard cap on total population
  foodPerTick: 1.6,           // average plankton pellets spawned per tick
  maxFood: 900,
  foodEnergy: 6,
  startEnergy: 60,
  baseCost: 0.03,             // energy lost per tick just for existing
  maxAccel: 0.35,
  maxAge: 4000,
  mutation: 0.05,             // trait mutation scale on reproduction
};

// Trait limits. Species pick traits inside these; cost scales with them.
export const TRAITS = {
  speed: [0.3, 3],
  size: [0.5, 3],
  sense: [20, 150],
  diet: ['grazer', 'hunter', 'omni'],
};

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// Mulberry32 seeded RNG so every run can be replayed.
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapDelta(d, size) {
  if (d > size / 2) return d - size;
  if (d < -size / 2) return d + size;
  return d;
}

export function tickCost(t) {
  return RULES.baseCost
    + 0.012 * Math.pow(t.size, 1.5)
    + 0.006 * t.speed * t.speed
    + 0.00025 * t.sense;
}

function sanitizeTraits(t) {
  return {
    speed: clamp(+t.speed || 1, ...TRAITS.speed),
    size: clamp(+t.size || 1, ...TRAITS.size),
    sense: clamp(+t.sense || 60, ...TRAITS.sense),
    diet: TRAITS.diet.includes(t.diet) ? t.diet : 'grazer',
  };
}

export class World {
  constructor(speciesList, { seed = 1, startCount = 20 } = {}) {
    this.rng = makeRng(seed);
    this.tick = 0;
    this.species = speciesList;
    this.food = [];
    this.creatures = [];
    this.nextId = 1;
    this.stats = {};       // per-species counters
    this.history = [];     // population snapshots
    this.events = [];      // notable moments
    for (const sp of speciesList) {
      this.stats[sp.name] = { born: 0, died: 0, starved: 0, eaten: 0, oldAge: 0, kills: 0, peak: 0, extinctAt: null };
      const base = sanitizeTraits(sp.traits);
      for (let i = 0; i < startCount; i++) this.spawn(sp, base, null);
    }
    for (let i = 0; i < 250; i++) this.addFood();
  }

  addFood() {
    if (this.food.length >= RULES.maxFood) return;
    this.food.push({ x: this.rng() * WORLD.W, y: this.rng() * WORLD.H });
  }

  spawn(sp, traits, parent) {
    const c = {
      id: this.nextId++,
      sp,
      traits,
      x: parent ? (parent.x + (this.rng() - 0.5) * 10 + WORLD.W) % WORLD.W : this.rng() * WORLD.W,
      y: parent ? (parent.y + (this.rng() - 0.5) * 10 + WORLD.H) % WORLD.H : this.rng() * WORLD.H,
      vx: 0, vy: 0,
      energy: parent ? 0 : RULES.startEnergy,
      age: 0,
      gen: parent ? parent.gen + 1 : 0,
      mem: {},
      alive: true,
    };
    this.creatures.push(c);
    this.stats[sp.name].born++;
    return c;
  }

  radius(c) { return 3 + c.traits.size * 3; }

  sense(c) {
    const r = c.traits.sense, r2 = r * r;
    const out = [];
    for (const f of this.food) {
      const dx = wrapDelta(f.x - c.x, WORLD.W), dy = wrapDelta(f.y - c.y, WORLD.H);
      const d2 = dx * dx + dy * dy;
      if (d2 < r2) out.push({ kind: 'food', dx, dy, dist: Math.sqrt(d2) });
    }
    for (const o of this.creatures) {
      if (o === c || !o.alive) continue;
      const dx = wrapDelta(o.x - c.x, WORLD.W), dy = wrapDelta(o.y - c.y, WORLD.H);
      const d2 = dx * dx + dy * dy;
      if (d2 < r2) out.push({
        kind: 'creature', dx, dy, dist: Math.sqrt(d2),
        species: o.sp.name, kin: o.sp === c.sp, size: o.traits.size,
        diet: o.traits.diet, vx: o.vx, vy: o.vy,
        signal: o.mem.signal ?? 0,   // public 0..1 value a creature can broadcast
      });
    }
    out.sort((a, b) => a.dist - b.dist);
    return out.slice(0, 24);
  }

  step() {
    this.tick++;
    // Food spawning (slow seasonal swing so the world isn't static).
    const season = 1 + 0.5 * Math.sin(this.tick / 1500 * Math.PI * 2);
    let n = RULES.foodPerTick * season;
    while (n > 0) { if (this.rng() < n) this.addFood(); n -= 1; }

    const born = [];
    for (const c of this.creatures) {
      if (!c.alive) continue;
      const senses = this.sense(c);
      const self = {
        energy: c.energy, age: c.age, gen: c.gen, vx: c.vx, vy: c.vy,
        traits: c.traits, mem: c.mem, tick: this.tick, rand: this.rng,
      };
      let act = {};
      try { act = c.sp.think(self, senses) || {}; } catch (e) { act = {}; }

      let ax = +act.ax || 0, ay = +act.ay || 0;
      const a = Math.hypot(ax, ay);
      if (a > RULES.maxAccel) { ax *= RULES.maxAccel / a; ay *= RULES.maxAccel / a; }
      c.vx = (c.vx + ax) * 0.92; c.vy = (c.vy + ay) * 0.92;
      const v = Math.hypot(c.vx, c.vy);
      if (v > c.traits.speed) { c.vx *= c.traits.speed / v; c.vy *= c.traits.speed / v; }
      c.x = (c.x + c.vx + WORLD.W) % WORLD.W;
      c.y = (c.y + c.vy + WORLD.H) % WORLD.H;
      if (typeof c.mem.signal === 'number') c.mem.signal = clamp(c.mem.signal, 0, 1);

      c.age++;
      c.energy -= tickCost(c.traits) * (1 + v / Math.max(c.traits.speed, 0.1) * 0.5);

      const rad = this.radius(c);
      // Grazing
      if (c.traits.diet !== 'hunter') {
        const eff = c.traits.diet === 'omni' ? 0.6 : 1;
        for (let i = this.food.length - 1; i >= 0; i--) {
          const f = this.food[i];
          const dx = wrapDelta(f.x - c.x, WORLD.W), dy = wrapDelta(f.y - c.y, WORLD.H);
          if (dx * dx + dy * dy < rad * rad) {
            c.energy += RULES.foodEnergy * eff;
            this.food[i] = this.food[this.food.length - 1]; this.food.pop();
          }
        }
      }
      // Hunting: must be meaningfully bigger than prey, and not kin.
      if (c.traits.diet !== 'grazer') {
        const eff = c.traits.diet === 'omni' ? 0.45 : 0.8;
        for (const o of this.creatures) {
          if (!o.alive || o.sp === c.sp || o === c) continue;
          if (c.traits.size < o.traits.size * 1.2) continue;
          const dx = wrapDelta(o.x - c.x, WORLD.W), dy = wrapDelta(o.y - c.y, WORLD.H);
          const rr = rad + this.radius(o) * 0.5;
          if (dx * dx + dy * dy < rr * rr) {
            c.energy += (Math.max(o.energy, 0) + 10 * o.traits.size) * eff;
            o.alive = false; o.cause = 'eaten';
            this.stats[o.sp.name].eaten++; this.stats[c.sp.name].kills++;
          }
        }
      }
      // Reproduction: species decides when, engine enforces a minimum.
      const minE = 30 + 25 * c.traits.size;
      if (act.reproduce && c.energy > minE && this.creatures.length + born.length < RULES.maxCreatures) {
        const t = c.traits, m = RULES.mutation;
        const nt = sanitizeTraits({
          speed: t.speed * (1 + (this.rng() - 0.5) * m),
          size: t.size * (1 + (this.rng() - 0.5) * m),
          sense: t.sense * (1 + (this.rng() - 0.5) * m),
          diet: t.diet,
        });
        const child = { sp: c.sp, nt, parent: c };
        c.energy = c.energy * 0.5 - 4;
        child.energy = c.energy;
        born.push(child);
      }
      if (c.energy <= 0) { c.alive = false; c.cause = 'starved'; }
      else if (c.age > RULES.maxAge) { c.alive = false; c.cause = 'oldAge'; }
    }
    for (const b of born) { const k = this.spawn(b.sp, b.nt, b.parent); k.energy = b.energy; }
    for (const c of this.creatures) if (!c.alive) {
      const s = this.stats[c.sp.name]; s.died++;
      if (c.cause === 'starved') s.starved++;
      if (c.cause === 'oldAge') s.oldAge++;
      if (c.cause !== 'eaten' && this.food.length < RULES.maxFood) this.food.push({ x: c.x, y: c.y }); // bodies feed the pool
    }
    this.creatures = this.creatures.filter(c => c.alive);

    const counts = this.counts();
    for (const sp of this.species) {
      const s = this.stats[sp.name], n = counts[sp.name] || 0;
      if (n > s.peak) s.peak = n;
      if (n === 0 && s.extinctAt === null) { s.extinctAt = this.tick; this.events.push({ tick: this.tick, text: `${sp.name} went extinct` }); }
    }
    if (this.tick % 50 === 0) this.history.push({ tick: this.tick, food: this.food.length, ...counts });
  }

  counts() {
    const out = {};
    for (const sp of this.species) out[sp.name] = 0;
    for (const c of this.creatures) out[c.sp.name]++;
    return out;
  }

  meanTraits(name) {
    const cs = this.creatures.filter(c => c.sp.name === name);
    if (!cs.length) return null;
    const m = { speed: 0, size: 0, sense: 0 };
    for (const c of cs) { m.speed += c.traits.speed; m.size += c.traits.size; m.sense += c.traits.sense; }
    for (const k in m) m[k] = +(m[k] / cs.length).toFixed(2);
    m.maxGen = Math.max(...cs.map(c => c.gen));
    return m;
  }
}
