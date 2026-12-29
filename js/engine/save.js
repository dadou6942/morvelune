// Turning a life into text and back. Imported files are not trusted:
// anything that does not match the current game content is refused.

import { findEvent } from './events.js';

export const SAVE_VERSION = 1;
const PHASES = ['birth', 'actions', 'event', 'outcome', 'dead'];

// One function per version jump, for example `1: (life) => upgradedLife`.
const MIGRATIONS = {};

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

function isNoticeList(value) {
  return Array.isArray(value) && value.every((notice) => isObject(notice) && isText(notice.title) && isText(notice.text));
}

function isFatalNote(value) {
  return value === null || (isObject(value) && isText(value.epitaph));
}

function isResult(value, content) {
  return isObject(value)
    && isTextList(value.lines)
    && isChangeList(value.changes, content)
    && isNoticeList(value.notices)
    && isFatalNote(value.fatal);
}

function isCharacter(value, content) {
  return isObject(value)
    && isText(value.name) && value.name.length > 0 && value.name.length <= 40
    && ['male', 'female'].includes(value.gender)
    && hasId(content.races, value.race)
    && hasId(content.origins, value.origin)
    && hasId(content.qualities, value.quality)
    && hasId(content.flaws, value.flaw);
}

function isCurrent(life, content) {
  const { current } = life;
  if (!isObject(current)) return false;
  const event = findEvent(content, current.eventId);
  if (!event) return false;
  if (current.seized !== null && !event.choices[current.seized]) return false;
  const { prelude } = current;
  return prelude === null
    || (isObject(prelude) && isText(prelude.text) && isChangeList(prelude.changes, content) && isNoticeList(prelude.notices));
}

function isLife(life, content) {
  return isObject(life)
    && PHASES.includes(life.phase)
    && Number.isInteger(life.rng)
    && Number.isInteger(life.age) && life.age >= 0
    && Number.isInteger(life.quietStreak)
    && isCharacter(life.character, content)
    && isObject(life.stats)
    && content.stats.every(({ id, min, max }) =>
      Number.isFinite(life.stats[id]) && life.stats[id] >= min && life.stats[id] <= max)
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
