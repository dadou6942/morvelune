// Balance report: node tools/simulate.js [number of lives] [player name]
// Without a player name, every player is simulated.

import { content } from '../tests/helpers.js';
import { players, playLife } from './autoplay.js';

const count = Number(process.argv[2] ?? 1000);
const only = process.argv[3];
const quantile = (sorted, q) => sorted[Math.floor(q * (sorted.length - 1))];
const percent = (n) => `${(100 * n / count).toFixed(1)} %`.padStart(7);

for (const [name, player] of Object.entries(players)) {
  if (only && only !== name) continue;
  const ages = [];
  const byRace = {};
  const causes = {};
  const seen = {};
  const totals = { taps: 0, events: 0 };
  const finals = {};
  const stats = { 20: [], 35: [], 50: [] };
  let seized = 0;
  for (let i = 0; i < count; i += 1) {
    const life = playLife(content, { player, onStep: (step) => {
      totals.taps += 1;
      if (step.phase === 'event' && step.current.seized !== null) seized += 1;
      if (step.phase === 'actions' && stats[step.age]) stats[step.age].push(step.stats);
    } });
    ages.push(life.age);
    (byRace[life.character.race] ??= []).push(life.age);
    causes[life.death.epitaph] = (causes[life.death.epitaph] ?? 0) + 1;
    for (const id of Object.keys(life.seen)) seen[id] = (seen[id] ?? 0) + 1;
    totals.events += life.log.filter((entry) => entry.title && entry.age > 0).length;
  }
  ages.sort((a, b) => a - b);
  console.log(`\n=== ${name} player, ${count} lives`);
  console.log('age at death  10%:', quantile(ages, 0.1), ' 25%:', quantile(ages, 0.25), ' median:', quantile(ages, 0.5),
    ' 75%:', quantile(ages, 0.75), ' 90%:', quantile(ages, 0.9), ' max:', ages.at(-1));
  for (const [race, list] of Object.entries(byRace)) {
    list.sort((a, b) => a - b);
    console.log(`  ${race.padEnd(6)} median ${quantile(list, 0.5)}`);
  }
  console.log('taps per life:', Math.round(totals.taps / count), ' titled entries per life:', (totals.events / count).toFixed(1),
    ' seized choices per life:', (seized / count).toFixed(2));
  for (const [age, list] of Object.entries(stats)) {
    if (!list.length) continue;
    const mean = (id) => Math.round(list.reduce((sum, s) => sum + s[id], 0) / list.length);
    console.log(`  at ${age}:`, content.stats.map(({ id }) => `${id} ${mean(id)}`).join('  '));
  }
  console.log('causes:');
  for (const [cause, n] of Object.entries(causes).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(' ', percent(n), cause);
  console.log('events seen in a life:');
  for (const event of content.events) console.log(' ', percent(seen[event.id] ?? 0), event.stage.padEnd(9), event.id);
}
