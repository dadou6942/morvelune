// Which events may happen, and which one does.

import { nextRandom, pickWeighted } from './rng.js';
import { effectiveStat } from './stats.js';
import { canCast, dueFamilyEvent, household, livingChildren } from './family.js';
import { bringsClue, hasClue } from './quest.js';

const FRESH = 1;
const SEEN_AGAIN = 0.2;

function inRange(value, { min = -Infinity, max = Infinity }) {
  return value >= min && value <= max;
}

function meetsFamily(life, { married, household: anyone, children, names }) {
  if (married !== undefined && Boolean(life.family.spouse) !== married) return false;
  if (anyone && !household(life).length) return false;
  if (children && !inRange(livingChildren(life).length, { min: children[0], max: children[1] })) return false;
  return !names || (life.current?.names.length ?? 0) >= names;
}

// `true` for anyone with a trade, `false` for the others, or { id, grade }.
function meetsJob({ job }, wanted) {
  if (typeof wanted === 'boolean') return Boolean(job) === wanted;
  return Boolean(job) && wanted.id === job.id && (wanted.grade === undefined || wanted.grade === job.grade);
}

// `true` for any member, `false` for the others, or { rank }: that rank or above.
function meetsGuild({ guild }, wanted) {
  if (typeof wanted === 'boolean') return Boolean(guild) === wanted;
  return Boolean(guild) && guild.rank >= wanted.rank;
}

// `false` while the long quest goes on, or the name of one way it may have ended.
const meetsEnding = ({ lineage }, wanted) => (lineage.notebook.ending?.id ?? false) === wanted;

export function meetsConditions(life, content, conditions) {
  if (!conditions) return true;
  const { age, stats = {}, race, origin, flags = {}, family, heir, armed, won, job, shop, guild, ending, lacksClue } = conditions;
  if (age && !inRange(life.age, { min: age[0], max: age[1] })) return false;
  if (race && !race.includes(life.character.race)) return false;
  // What one learned at school opens the same doors as where one was born.
  if (origin && !origin.includes(life.character.origin) && !origin.includes(life.character.school)) return false;
  if (family && !meetsFamily(life, family)) return false;
  if (heir !== undefined && heir !== life.lineage.generation > 1) return false;
  if (armed !== undefined && armed !== Boolean(life.gear.weapon)) return false;
  if (won !== undefined && life.battles.won < won) return false;
  if (job !== undefined && !meetsJob(life, job)) return false;
  if (shop !== undefined && (life.shop?.level ?? 0) < shop) return false;
  if (guild !== undefined && !meetsGuild(life, guild)) return false;
  if (ending !== undefined && !meetsEnding(life, ending)) return false;
  if (lacksClue !== undefined && (hasClue(life, lacksClue) || life.lineage.notebook.ending)) return false;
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
      meetsConditions(life, content, event.requires) &&
      canCast(life, content, event.cast),
  );
}

// Sequels promised by an earlier choice come before anything random.
function takeDueSequel(life, content) {
  const index = life.queue.findIndex((item) => item.age <= life.age);
  if (index === -1) return null;
  const [item] = life.queue.splice(index, 1);
  const event = findEvent(content, item.event);
  return event ? { event, inherited: Boolean(item.inherited) } : null;
}

// An heir first meets what the family has not lived through yet, and what may fill the notebook.
function weightOf(life, content, event) {
  if (bringsClue(life, event)) return (event.weight ?? 10) * content.quest.clueWeight;
  const last = life.lineage.seen[event.id];
  const { repeatWeights } = content.balance.inheritance;
  const freshness = last === undefined ? FRESH
    : repeatWeights[Math.min(repeatWeights.length, life.lineage.generation - last) - 1];
  return (event.weight ?? 10) * freshness;
}

const drawFrom = (life, content, events) =>
  (events.length ? pickWeighted(life, events, (event) => weightOf(life, content, event)) : null);

// What a year spent on one thing leads to: `stage` names the events of that kind.
// They all may come back, the latest ones less often.
export function drawOf(life, content, stage) {
  const events = content.events.filter((event) => event.stage === stage && meetsConditions(life, content, event.requires));
  const weight = (event) => weightOf(life, content, event) * (event.id in life.seen ? SEEN_AGAIN : FRESH);
  return { event: pickWeighted(life, events, weight) };
}

// In the towns where goods are sold, people sometimes know things.
export function drawInTown(life, content) {
  if (nextRandom(life) >= content.trade.journeys.townChance) return null;
  return drawFrom(life, content, eligibleEvents(life, content, 'town').filter((event) => bringsClue(life, event)));
}

// Something small, when nothing big comes: never two empty years in a row.
function drawScene(life, content) {
  const roll = nextRandom(life);
  if (!life.emptyYear && roll >= content.balance.sceneChance) return null;
  const event = drawFrom(life, content, eligibleEvents(life, content, 'scene'));
  return event && { event, small: true };
}

// Returns { event, cast, inherited, small }, or null for a quiet year.
export function drawEvent(life, content, stage, { working = false } = {}) {
  const sequel = takeDueSequel(life, content);
  if (sequel) return sequel;

  if (stage === 'adult') {
    const due = dueFamilyEvent(life, content);
    if (due) {
      const event = drawFrom(life, content, content.events.filter(
        (item) => item.stage === due.stage && offCooldown(life, item)
          && Object.entries(item.cast ?? {}).every(([role, { age }]) =>
            !age || !due.person || inRange(due.person[role].age, { min: age[0], max: age[1] })),
      ));
      if (event) return { event, cast: due.cast };
    }
    if (working && life.job && nextRandom(life) < content.balance.jobs.eventChance) {
      const event = drawFrom(life, content, eligibleEvents(life, content, 'job'));
      if (event) return { event };
    }
    if (life.guild && nextRandom(life) < content.guild.orderChance) {
      const event = drawFrom(life, content, eligibleEvents(life, content, 'order'));
      if (event) return { event };
    }
    const { eventChance, maxQuietYears } = content.balance;
    const roll = nextRandom(life);
    if (life.quietStreak < maxQuietYears && roll >= eventChance) return drawScene(life, content);
  }
  const event = drawFrom(life, content, eligibleEvents(life, content, stage));
  return event && { event };
}
