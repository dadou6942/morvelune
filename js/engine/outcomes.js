// What an outcome does to a life, wherever it comes from: an event, a fight, a
// beaten foe. The same functions serve the preview, on a sketch, and the real thing.

import { randomInt } from './rng.js';
import { applyEffects, mergeChanges } from './stats.js';
import { applyFamily } from './family.js';
import { equip, loseWeapon } from './gear.js';
import { changeJob } from './jobs.js';
import { damageShop, sellCargo } from './trade.js';

// A copy to try things on. Previews never read the past, which is most of a life's weight.
export function sketch(life) {
  return structuredClone({ ...life, log: [], lineage: null, result: null });
}

export function applyOutcome(life, content, outcome) {
  const own = applyEffects(life, content, outcome.effects);
  const { changes, notes } = applyFamily(life, content, outcome.family, life.current?.cast);
  const all = [own, changes];
  if (outcome.loses) notes.push(loseWeapon(life, content));
  if (outcome.gear) notes.push(equip(life, content, outcome.gear));
  if (outcome.job) notes.push(changeJob(life, content, outcome.job));
  if (outcome.shop === 'damaged') notes.push(damageShop(life, content));
  if (outcome.cargo !== undefined) {
    const sold = sellCargo(life, content, outcome.cargo);
    all.push(sold.changes);
    notes.push(...sold.notes);
  }
  return { changes: mergeChanges(content, ...all), notes };
}

// What an outcome leaves for later: a flag, or a sequel, never twice the same at once.
export function promise(life, { setFlags = [], schedule }) {
  for (const flag of setFlags) life.flags[flag] = true;
  if (!schedule || life.queue.some((item) => item.event === schedule.event)) return;
  const { event, years } = schedule;
  life.queue.push({ event, age: life.age + randomInt(life, years[0], years[1]) });
}
