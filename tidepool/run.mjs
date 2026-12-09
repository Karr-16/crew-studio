// Headless runner. node run.mjs [--ticks N] [--seed S] [--seeds K] [--only file.js] [--json out.json]
import { readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { World } from './engine.js';

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));
const ticks = +(args.ticks || 6000), seeds = +(args.seeds || 1), seed0 = +(args.seed || 1);

let files = readdirSync(join(here, 'species')).filter(f => f.endsWith('.js'));
if (args.only) files = files.filter(f => f === args.only || f === '_driftlings.js');
else if (!args.baseline) files = files.filter(f => !f.startsWith('_') || files.filter(g => !g.startsWith('_')).length < 2);
const species = [];
for (const f of files) species.push((await import(pathToFileURL(join(here, 'species', f)))).default);

const summary = {};
for (const sp of species) summary[sp.name] = { survived: 0, finalPop: 0, kills: 0, peak: 0 };
const runs = [];
for (let k = 0; k < seeds; k++) {
  const w = new World(species, { seed: seed0 + k });
  for (let t = 0; t < ticks; t++) w.step();
  const counts = w.counts();
  for (const sp of species) {
    const s = summary[sp.name], st = w.stats[sp.name];
    if (counts[sp.name] > 0) s.survived++;
    s.finalPop += counts[sp.name] / seeds; s.kills += st.kills / seeds; s.peak += st.peak / seeds;
  }
  runs.push({ seed: seed0 + k, counts, stats: w.stats, traits: Object.fromEntries(species.map(s => [s.name, w.meanTraits(s.name)])), events: w.events, history: w.history });
  console.log(`seed ${seed0 + k}:`, JSON.stringify(counts), w.events.map(e => `[t${e.tick}] ${e.text}`).join('; '));
}
console.log(`\n${ticks} ticks x ${seeds} seeds`);
console.table(Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, { survived: `${v.survived}/${seeds}`, avgFinal: +v.finalPop.toFixed(1), avgPeak: +v.peak.toFixed(1), avgKills: +v.kills.toFixed(1) }])));
if (args.json) writeFileSync(args.json, JSON.stringify({ ticks, seeds, summary, runs }, null, 1));
