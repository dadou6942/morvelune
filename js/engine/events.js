// Which events may happen, and which one does.

import { nextRandom, pickWeighted } from './rng.js';
import { effectiveStat } from './stats.js';

function inRange(value, { min = -Infinity, max = Infinity }) {
  return value >= min && value <= max;
}

export function meetsConditions(life, content, conditions) {
  if (!conditions) return true;
  const { age, stats = {}, race, origin, flags = {} } = conditions;
  if (age && !inRange(life.age, { min: age[0], max: age[1] })) return false;
  if (race && !race.includes(life.character.race)) return false;
  if (origin && !origin.includes(life.character.origin)) return false;
  if (flags.all && !flags.all.every((flag) => life.flags[flag])) return false;
  if (flags.none && flags.none.some((flag) => life.flags[flag])) return false;
  return Object.entries(stats).every(([stat, range]) => inRange(effectiveStat(life, content, stat), range));
}

function offCooldown(life, event) {
  const last = life.seen[event.id];
  if (last === undefined) return true;
  return event.repeat !== undefined && life.age - last >= event.repeat;
}

export function findEvent(content, id) {
  return content.events.find((event) => event.id === id);
}

export function eligibleEvents(life, content, stage) {
  return content.events.filter(
    (event) =>
      event.stage === stage &&
      !event.sequel &&
      offCooldown(life, event) &&
      meetsConditions(life, content, event.requires),
  );
}

// Sequels promised by an earlier choice come before anything random.
function takeDueSequel(life, content) {
  const index = life.queue.findIndex((item) => item.age <= life.age);
  if (index === -1) return null;
  const [item] = life.queue.splice(index, 1);
  return findEvent(content, item.event) ?? null;
}

export function drawEvent(life, content, stage) {
  const sequel = takeDueSequel(life, content);
  if (sequel) return sequel;

  if (stage === 'adult') {
    const { eventChance, maxQuietYears } = content.balance;
    const roll = nextRandom(life);
    if (life.quietStreak < maxQuietYears && roll >= eventChance) return null;
  }
  const candidates = eligibleEvents(life, content, stage);
  if (!candidates.length) return null;
  return pickWeighted(life, candidates, (event) => event.weight ?? 10);
}
