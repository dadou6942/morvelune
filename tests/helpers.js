import { readFile } from 'node:fs/promises';
import { loadContent } from '../js/content.js';
import { createLife, withEvent } from '../js/engine/life.js';
import { makeChild } from '../js/engine/family.js';

const dataFolder = new URL('../data/', import.meta.url);

export const content = await loadContent(
  async (file) => JSON.parse(await readFile(new URL(file, dataFolder), 'utf8')),
);

export const someone = {
  name: 'Aldric Morne', gender: 'male', race: 'human', origin: 'peasant', quality: 'tongue', flaw: 'frail',
};

export function newLife(overrides = {}, seed = 1) {
  return createLife(content, { ...someone, ...overrides }, seed);
}

export function adult(overrides = {}, seed = 1) {
  const life = newLife(overrides, seed);
  return { ...life, phase: 'actions', age: 20, childhoodAges: [], result: null };
}

// The trade, the shop, the journey or the brotherhood an event is about.
export const situation = ({ stage, requires = {} }) => ({
  job: requires.job ? { id: requires.job.id, grade: requires.job.grade ?? 0, years: 3 } : null,
  shop: requires.shop ? { level: requires.shop, founder: 'Aldric' } : null,
  journey: stage === 'road' ? { id: content.trade.deals[0].id, sale: 21 } : null,
  guild: requires.guild ? { rank: requires.guild.rank ?? 0, missions: 0, refusals: 0 } : null,
});

export function inEvent(life, eventId, extra = {}) {
  return { ...withEvent(life, content, eventId), ...extra };
}

// Someone with a spouse, one child per given age, a sister, a dead spouse and a son who left.
export function withFamily(life, childAges = [4]) {
  const copy = structuredClone(life);
  const { family } = copy;
  const someoneElse = { race: 'orc', quality: 'mule', flaw: 'clumsy' };
  const parents = [{ ...copy.character, stats: copy.stats }, someoneElse];
  const person = (details) => makeChild(copy, content, parents, details);
  family.spouse = { ...person({ gender: 'female', age: 22, bond: 50 }), stats: null, income: 2 };
  family.people = childAges.map((age) => person({ age, bond: 50 }));
  family.siblings = [person({ gender: 'female', age: 25, bond: 20 })];
  return copy;
}

const FRAME = 30;

// Runs what `play` starts, frame after frame, and says how long it took.
export async function run(motion, play) {
  let over = false;
  let time = 0;
  const done = play().then(() => { over = true; });
  while (!over && time < 20000) {
    motion.step(time, 40);
    time += FRAME;
    await new Promise(setImmediate);
  }
  await done;
  return time;
}
