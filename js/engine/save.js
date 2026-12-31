// Turning a life into text and back. Imported files are not trusted:
// anything that does not match the current game content is refused.

import { findEvent } from './events.js';
import { findPerson, newFamily, NO_SCHOOL, TALENTS } from './family.js';
import { newLineage } from './lineage.js';
import { newGear } from './gear.js';
import { currentFoe, fightSpec } from './combat.js';
import { newNotebook } from './quest.js';

export const SAVE_VERSION = 5;
const PHASES = ['birth', 'actions', 'event', 'fight', 'outcome', 'dead'];

// One function per version jump, for example `1: (life) => upgradedLife`.
const MIGRATIONS = {
  // Version 2 brought families: a life begun before can still marry and found one.
  1: (life) => ({
    ...life,
    born: 300,
    character: { school: null, ...life.character },
    news: [],
    home: null,
    family: newFamily(life.character),
    lineage: newLineage(),
    queue: life.queue.map((item) => ({ ...item, inherited: false })),
    result: life.result && { ...life.result, notes: [] },
    current: life.current && {
      ...life.current,
      prelude: life.current.prelude && { ...life.current.prelude, notes: [] },
      cast: {},
      strangers: [],
      names: [],
      variant: 0,
      inherited: false,
    },
  }),
  // Version 3 brought fights: everyone starts with bare hands.
  2: (life) => ({ ...life, gear: newGear(), battles: { fought: 0, won: 0 }, fight: null }),
  // Version 4 brought trades, journeys and shops.
  3: (life) => ({
    ...life,
    job: null,
    shop: null,
    journey: null,
    lineage: { ...life.lineage, ancestors: life.lineage.ancestors.map((ancestor) => ({ ...ancestor, job: null })) },
  }),
  // Version 5 brought the brotherhood and the notebook of the long quest.
  4: (life) => ({
    ...life,
    guild: null,
    lineage: {
      ...life.lineage,
      ancestors: life.lineage.ancestors.map((ancestor) => ({ ...ancestor, guild: null })),
      notebook: newNotebook(),
    },
  }),
};

export function serializeLife(life) {
  return JSON.stringify({ game: 'morvelune', version: SAVE_VERSION, life });
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string';
const hasId = (list, id) => list.some((item) => item.id === id);
const isTextList = (value) => Array.isArray(value) && value.every(isText);

function isChangeList(value, content) {
  return Array.isArray(value)
    && value.every((change) => isObject(change) && hasId(content.stats, change.stat) && Number.isFinite(change.delta));
}

function isNoteList(value) {
  return Array.isArray(value)
    && value.every((note) => isObject(note) && isText(note.text) && (note.delta === null || Number.isFinite(note.delta)));
}

function isNoticeList(value) {
  return Array.isArray(value) && value.every((notice) => isObject(notice) && isText(notice.title) && isText(notice.text));
}

function isFatalNote(value) {
  return value === null || (isObject(value) && isText(value.epitaph));
}

// Lives saved before the pictures came do not say where an outcome took place.
const isOrigin = (value, content) => value === undefined
  || (isObject(value) && hasId(content.events, value.eventId) && isObject(value.cast) && (value.foe === null || hasId(content.foes, value.foe))
    && ['undefined', 'boolean'].includes(typeof value.spared)
    && [undefined, 'wedding', 'child_wedding', 'newborn'].includes(value.moment));

function isResult(value, content) {
  return isObject(value)
    && isTextList(value.lines)
    && isChangeList(value.changes, content)
    && isNoteList(value.notes)
    && isNoticeList(value.notices)
    && isFatalNote(value.fatal)
    && isPages(value.pages, content)
    && isOrigin(value.from, content);
}

const isGender = (value) => ['male', 'female'].includes(value);
const isAge = (value) => Number.isInteger(value) && value >= 0 && value < 200;
const isSchool = (value, content) => value === null || value === NO_SCHOOL || hasId(content.schools, value);
const isCount = (value) => Number.isInteger(value) && value >= 0;
const isListOf = (value, isItem) => Array.isArray(value) && value.length <= 200 && value.every(isItem);

function isPerson(value, content) {
  return isObject(value)
    && Number.isInteger(value.id)
    && isText(value.name) && value.name.length > 0 && value.name.length <= 40
    && isGender(value.gender)
    && isAge(value.age)
    && hasId(content.races, value.race)
    && hasId(content.qualities, value.quality)
    && hasId(content.flaws, value.flaw)
    && isSchool(value.school, content)
    && ['home', 'away', 'dead'].includes(value.state)
    && Number.isFinite(value.bond) && value.bond >= 0 && value.bond <= 100
    && Number.isFinite(value.income) && Number.isFinite(value.dowry)
    && (value.parent === null || Number.isInteger(value.parent))
    && (value.stats === null || (isObject(value.stats) && TALENTS.every((stat) => Number.isFinite(value.stats[stat]))))
    && (value.partner === null || isPerson(value.partner, content));
}

function isFamily(value, content) {
  const isOne = (person) => isPerson(person, content);
  const isDescendant = (person) => isOne(person) && person.stats !== null;
  return isObject(value)
    && Number.isInteger(value.nextId)
    && ['male', 'female', 'any'].includes(value.seeks)
    && typeof value.wish === 'boolean'
    && [value.spouse, value.late].every((person) => person === null || isOne(person))
    && isListOf(value.people, isDescendant)
    && isListOf(value.siblings, isDescendant);
}

function isJob(value, content) {
  return value === null || (isObject(value) && hasId(content.jobs, value.id)
    && [0, 1, 2].includes(value.grade) && isCount(value.years));
}

const isShop = (value, content) => value === null
  || (isObject(value) && isCount(value.level) && value.level >= 1 && value.level <= content.trade.shop.length && isText(value.founder));

const isJourney = (value, content) => value === null
  || (isObject(value) && hasId(content.trade.deals, value.id) && isCount(value.sale) && value.sale < 1000);

const isGuild = (value, content) => value === null
  || (isObject(value) && isRank(value.rank, content) && isCount(value.missions) && isCount(value.refusals));

const isRank = (value, content) => isCount(value) && value < content.guild.ranks.length;

const isSigned = (value) => isObject(value) && isText(value.by) && Number.isInteger(value.year);

function isNotebook(value, content) {
  if (!isObject(value)) return false;
  const { clues, step, ending } = value;
  return Array.isArray(clues) && clues.every((clue) => isSigned(clue) && hasId(content.quest.clues, clue.id))
    && new Set(clues.map((clue) => clue.id)).size === clues.length
    && isCount(step) && step < content.quest.steps.length
    && (ending === null || (isSigned(ending) && hasId(content.quest.endings, ending.id)));
}

const isPages = (value, content) => value === undefined || value === null
  || (isObject(value) && (value.clue === null || hasId(content.quest.clues, value.clue))
    && (value.step === null || Boolean(content.quest.steps[value.step - 1])) && typeof value.ending === 'boolean');

// A road without goods, or an order without a brotherhood, would lead nowhere.
function isInPlace(life, { stage, requires = {} }) {
  return (stage !== 'road' || life.journey !== null)
    && (!requires.guild || life.guild !== null)
    && (!requires.job || life.job?.id === requires.job.id)
    && (!requires.shop || life.shop !== null);
}

function isAncestor(value, content) {
  return isObject(value)
    && isText(value.name) && isGender(value.gender) && hasId(content.races, value.race)
    && Number.isInteger(value.born) && isAge(value.age) && isText(value.epitaph) && isJob(value.job, content)
    && (value.guild === null || isRank(value.guild, content)) && [undefined, true].includes(value.taken)
    && isListOf(value.children, (child) => isObject(child) && isText(child.name) && isGender(child.gender)
      && isAge(child.age) && isText(child.state));
}

function isLineage(value, content) {
  return isObject(value)
    && Array.isArray(value.ancestors) && value.ancestors.every((item) => isAncestor(item, content))
    && value.generation === value.ancestors.length + 1
    && isObject(value.seen) && Object.values(value.seen).every(Number.isInteger)
    && isNotebook(value.notebook, content);
}

function isHome(value) {
  return value === null
    || (isObject(value) && [value.guardian, value.elder, value.parent].every(isText) && isGender(value.parentGender));
}

function isCharacter(value, content) {
  return isObject(value)
    && isText(value.name) && value.name.length > 0 && value.name.length <= 40
    && isGender(value.gender)
    && hasId(content.races, value.race)
    && hasId(content.origins, value.origin)
    && hasId(content.qualities, value.quality)
    && hasId(content.flaws, value.flaw)
    && isSchool(value.school, content);
}

function isCurrent(life, content) {
  const { current } = life;
  if (!isObject(current)) return false;
  const event = findEvent(content, current.eventId);
  if (!event || !isInPlace(life, event)) return false;
  if (current.seized !== null && !event.choices[current.seized]) return false;
  const { prelude, cast, strangers, names, variant } = current;
  if (!isObject(cast) || !isListOf(strangers, (person) => isPerson(person, content)) || !isTextList(names)) return false;
  // Every part of the event must be played by someone.
  if (!Object.keys(event.cast ?? {}).every((role) => findPerson(life, cast[role]))) return false;
  if (!Number.isInteger(variant) || variant < 0) return false;
  return prelude === null
    || (isObject(prelude) && isText(prelude.text) && isChangeList(prelude.changes, content)
      && isNoteList(prelude.notes) && isNoticeList(prelude.notices)
      && (prelude.sale === undefined || isChangeList(prelude.sale, content)));
}

function isGear(value, content) {
  if (!isObject(value)) return false;
  const { weapon, armour } = value;
  return (weapon === null || (isObject(weapon) && content.weapons.some((item) => item.id === weapon.id && !item.bare)
      && isCount(weapon.kills) && isTextList(weapon.bearers) && weapon.bearers.length > 0))
    && (armour === null || (isObject(armour) && hasId(content.armours, armour.id)));
}

function isFight(life, content) {
  const { fight } = life;
  if (!isObject(fight) || !isCurrent(life, content)) return false;
  const event = findEvent(content, life.current.eventId);
  if (!fightSpec(event, fight)) return false;
  const { moves, mercy } = currentFoe(life, content, event);
  const asking = fight.stage === 'mercy';
  return (asking ? Boolean(mercy) : fight.stage === 'round')
    && Array.isArray(fight.moves) && fight.moves.length === 2 && fight.moves.every((index) => isObject(moves[index]))
    && isCount(fight.vigor) && isCount(fight.max) && fight.vigor <= fight.max && asking === (fight.vigor === 0)
    && isCount(fight.round) && Number.isFinite(fight.momentum)
    && isTextList(fight.lines)
    && isChangeList(fight.changes, content) && isNoteList(fight.notes) && isChangeList(fight.spent, content);
}

function isLife(life, content) {
  return isObject(life)
    && PHASES.includes(life.phase)
    && Number.isInteger(life.rng)
    && isAge(life.age)
    && Number.isInteger(life.born)
    && Number.isInteger(life.quietStreak)
    && isCharacter(life.character, content)
    && isObject(life.stats)
    && content.stats.every(({ id, min, max }) =>
      Number.isFinite(life.stats[id]) && life.stats[id] >= min && life.stats[id] <= max)
    && isFamily(life.family, content)
    && isLineage(life.lineage, content)
    && isHome(life.home)
    && isGear(life.gear, content)
    && isJob(life.job, content) && isShop(life.shop, content) && isJourney(life.journey, content)
    && isGuild(life.guild, content)
    && isObject(life.battles) && isCount(life.battles.fought) && isCount(life.battles.won)
    && Array.isArray(life.news)
    && life.news.every((item) => isObject(item) && isText(item.text) && isChangeList(item.changes, content))
    && isObject(life.flags)
    && isObject(life.seen)
    && Array.isArray(life.queue)
    && life.queue.every((item) => isObject(item) && isText(item.event) && Number.isInteger(item.age))
    && isTextList(life.usedQuiet)
    && Array.isArray(life.childhoodAges) && life.childhoodAges.every(Number.isInteger)
    && Array.isArray(life.log)
    && life.log.every((entry) =>
      isObject(entry) && Number.isInteger(entry.age) && isText(entry.text) && (entry.title === null || isText(entry.title)))
    && (life.phase !== 'event' || isCurrent(life, content))
    && (life.phase === 'fight' ? isFight(life, content) : life.fight === null)
    && (!['birth', 'outcome'].includes(life.phase) || isResult(life.result, content))
    && (life.phase !== 'actions' || life.result === null || isResult(life.result, content))
    && (life.phase !== 'dead' || (isObject(life.death) && isText(life.death.epitaph) && isTextList(life.death.remarks)));
}

// Returns { life } or { error }, where error is 'unreadable', 'newer' or 'invalid'.
export function parseSave(text, content) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'unreadable' };
  }
  if (!isObject(data) || data.game !== 'morvelune' || !Number.isInteger(data.version)) {
    return { error: 'unreadable' };
  }
  if (data.version > SAVE_VERSION) return { error: 'newer' };
  let { life } = data;
  try {
    for (let version = data.version; version < SAVE_VERSION; version += 1) life = MIGRATIONS[version](life);
    return isLife(life, content) ? { life } : { error: 'invalid' };
  } catch {
    return { error: 'invalid' };
  }
}
