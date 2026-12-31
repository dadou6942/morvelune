// The brotherhood of gravediggers: its four ranks, the mission it keeps ready each year,
// the orders one may refuse twice, and the old registers that only high ranks may read.
//
//   life.guild: { rank, missions, refusals } | null
//
// `missions` counts those done since the last rank, `refusals` the orders refused.

import { fillText } from './text.js';
import { applyEffects, effectiveStat } from './stats.js';
import { meetsConditions } from './events.js';
import { bringsClue } from './quest.js';
import { pickWeighted } from './rng.js';
import { yearLuck } from './gear.js';

const note = (text, good) => ({ text, delta: null, good });

export const rankName = (content, rank, gender) => fillText(content.guild.ranks[rank].name, gender);

export const topRank = (content) => content.guild.ranks.length - 1;

// Missions left before the next rank, or null at the top.
export function missionsLeft(life, content) {
  const { rank, missions } = life.guild;
  return rank === topRank(content) ? null : content.guild.ranks[rank].missions - missions;
}

// ---------------------------------------------------------------- joining

// Those who already bury the dead for a living, or whose parent did it here, save a mission.
const isKnown = (life, { helps }) => helps.includes(life.job?.id) || Number.isInteger(life.lineage.ancestors.at(-1)?.guild);

export function joinOffer(life, content) {
  const { minAge, needs, headStart } = content.guild;
  const has = effectiveStat(life, content, needs.stat);
  return {
    needs,
    has,
    headStart: isKnown(life, content.guild) ? headStart : 0,
    enabled: life.phase === 'actions' && !life.guild && life.age >= minAge && has >= needs.value,
  };
}

export function joinGuild(previous, content, tell) {
  const { enabled, headStart } = joinOffer(previous, content);
  if (!enabled) return previous;
  const life = structuredClone(previous);
  life.guild = { rank: 0, missions: headStart, refusals: 0 };
  applyEffects(life, content, content.guild.joining);
  life.log.push({ age: life.age, title: null, text: tell(life, content, content.guild.joined) });
  return life;
}

// ---------------------------------------------------------------- what waits in the chapel

const openTo = (life, content, stage) => (life.phase === 'actions' && life.guild
  ? content.events.filter((event) => event.stage === stage && meetsConditions(life, content, event.requires)) : []);

// The same mission all year long, worthy of one's rank if possible, or null when there is none.
export function missionFor(life, content) {
  const { weights, repeatAfter } = content.guild;
  const open = openTo(life, content, 'mission').filter(({ id }) => !(id in life.seen) || life.age - life.seen[id] >= repeatAfter);
  if (!open.length) return null;
  return pickWeighted(yearLuck(life, 13), open, ({ id, requires }) =>
    (requires.guild.rank === life.guild.rank ? weights.ownRank : 1) * (id in life.lineage.seen || id in life.seen ? weights.seenBefore : 1));
}

// Who one may have to fight in a mission, or null.
export function foeOf(mission, content) {
  const fight = mission.choices.flatMap(({ outcome, success, failure }) => [outcome, success, failure]).find((outcome) => outcome?.fight)?.fight;
  return content.foes.find(({ id }) => id === fight?.foe) ?? null;
}

// The next register worth opening, from the most secret down, or null.
export const registerFor = (life, content) => openTo(life, content, 'archive')
  .filter((event) => bringsClue(life, event))
  .sort((a, b) => b.requires.guild.rank - a.requires.guild.rank)[0] ?? null;

// ---------------------------------------------------------------- what events do to it

// 'done': a mission carried out, or an order obeyed. 'refused': an order that was not.
export function changeGuild(life, content, change) {
  const { guild } = life;
  const name = () => rankName(content, guild.rank, life.character.gender).toLowerCase();
  if (change === 'done') {
    guild.missions += 1;
    guild.refusals = 0;
    if (missionsLeft(life, content) !== 0) return note('Mission accomplie', true);
    guild.rank += 1;
    guild.missions = 0;
    return note(`Tu deviens ${name()} de la confrérie`, true);
  }
  guild.refusals += 1;
  if (guild.refusals < content.guild.maxRefusals) return note('Premier refus', false);
  if (guild.rank === 0) {
    life.guild = null;
    return note('La confrérie te chasse', false);
  }
  Object.assign(guild, { rank: guild.rank - 1, missions: 0, refusals: 0 });
  return note(`Tu redeviens ${name()}`, false);
}

// The brotherhood knows who pays well for a dead who walks.
export function huntPay(life, content, gold) {
  return life.guild ? Math.round(gold * (1 + content.guild.ranks[life.guild.rank].hunts / 100)) : gold;
}
