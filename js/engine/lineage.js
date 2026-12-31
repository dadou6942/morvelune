// What passes from one life to the next: who may inherit, what they receive,
// and the first page of the heir's own life.

import { pick, randomInt } from './rng.js';
import { clamp, healthCap } from './stats.js';
import { inheritGear } from './gear.js';
import { endingOf, newNotebook } from './quest.js';
import { childrenOf, findPerson, livingChildren, newFamily, TALENTS } from './family.js';

const byId = (list, id) => list.find((item) => item.id === id);
const NAME_MAX = 40;

export function newLineage() {
  return { generation: 1, ancestors: [], seen: {}, notebook: newNotebook() };
}

export const yearOf = (life) => life.born + life.age;

// Children first, even those who left; grandchildren only when no child is left.
export function heirsOf(life) {
  const children = livingChildren(life);
  const heirs = children.length ? children : life.family.people.filter((p) => p.state !== 'dead');
  return [...heirs].sort((a, b) => b.age - a.age);
}

function goldShare(life, content, heir) {
  if (heir.state === 'away') return 0;
  const { goldShare: share, goldPerRival, goldMin } = content.balance.inheritance;
  const rivals = heirsOf(life).filter((p) => p !== heir && p.state === 'home').length;
  return Math.floor((life.stats.gold * Math.max(goldMin, share - goldPerRival * rivals)) / 100);
}

// The heir's statistics on the first day of their reign.
export function heirStats(life, content, heir) {
  const { startingStats, adultAge, inheritance } = content.balance;
  const sources = [byId(content.races, heir.race), byId(content.qualities, heir.quality), byId(content.flaws, heir.flaw),
    endingOf(life, content)].filter(Boolean);
  const stats = {};
  for (const { id, min, max } of content.stats) {
    const own = TALENTS.includes(id) ? heir.stats[id]
      : sources.reduce((sum, source) => sum + (source.start?.[id] ?? 0), id === 'gold' ? 0 : startingStats[id]);
    stats[id] = clamp(own, min, max);
  }
  stats.gold = goldShare(life, content, heir) + (heir.age >= adultAge ? inheritance.savings : 0);
  stats.reputation = clamp(stats.reputation + Math.round((life.stats.reputation * inheritance.reputationShare) / 100), -100, 100);
  stats.corruption = Math.min(60, stats.corruption + Math.floor(heir.age * inheritance.corruptionPerYear)
    + Math.floor((life.stats.corruption * inheritance.corruptionShare) / 100));
  stats.health = Math.min(stats.health, healthCap(heir.age, content));
  return stats;
}

// Promises made by the dead that still hold. Some concern nobody else.
export function inheritedTroubles(life, content) {
  return life.queue.filter((item) => content.events.find((event) => event.id === item.event)?.heirText);
}

export function describeHeir(life, content, heir) {
  return {
    person: heir,
    stats: heirStats(life, content, heir),
    children: childrenOf(life, heir.id).length,
    grandchild: heir.parent !== null,
  };
}

function fullName(life, heir) {
  const surname = life.character.name.split(' ').slice(1).join(' ');
  return `${heir.name} ${surname}`.trim().slice(0, NAME_MAX).trim();
}

function parentWord(life, heir) {
  const male = life.character.gender === 'male';
  if (heir.parent === null) return male ? 'ton père' : 'ta mère';
  if (findPerson(life, heir.parent)?.parent === null) return male ? 'ton grand-père' : 'ta grand-mère';
  return male ? 'ton aïeul' : 'ton aïeule';
}

// Who raises a child heir, and which old woman lives (or lived) in the house.
function homeOf(life, heir) {
  const { spouse } = life.family;
  const parent = parentWord(life, heir);
  const female = life.character.gender === 'female';
  return {
    guardian: heir.parent === null && spouse?.gender === 'male' ? 'ton père' : 'ton oncle',
    elder: female ? parent : 'ta grand-mère',
    parent,
    parentGender: life.character.gender,
  };
}

function familyOf(life, content, heir) {
  const { people } = life.family;
  const brood = new Set([heir.id]);
  for (const person of people) if (brood.has(person.parent)) brood.add(person.id);
  brood.delete(heir.id);

  const { siblingBond, eldestGrudge } = content.balance.inheritance;
  const rivals = people.filter((p) => p.parent === heir.parent && p !== heir && p.state !== 'dead');
  const eldest = heirsOf(life)[0];
  return {
    ...newFamily(heir),
    nextId: life.family.nextId,
    spouse: heir.partner && { ...heir.partner, bond: randomInt(life, 45, 70) },
    people: people.filter((p) => brood.has(p.id)).map((p) => ({
      ...p,
      parent: p.parent === heir.id ? null : p.parent,
      bond: p.parent === heir.id ? randomInt(life, 50, 75) : p.bond,
    })),
    siblings: rivals.map((p) => ({
      ...p,
      state: 'home',
      partner: null,
      bond: Math.max(0, randomInt(life, siblingBond[0], siblingBond[1]) - (p === eldest ? eldestGrudge : 0)),
    })),
  };
}

function remember(life, heir) {
  const { name, gender, race } = life.character;
  return {
    name, gender, race, born: life.born, age: life.age, epitaph: life.death.epitaph, job: life.job, guild: life.guild?.rank ?? null,
    ...(life.death.pallor && { taken: true }), // by the dust, so there is no grave
    children: life.family.people.filter((p) => p.parent === null)
      .map((p) => ({ name: p.name, gender: p.gender, age: p.age, state: p.state, heir: p === heir })),
  };
}

// Starts the heir's life. `tell` fills texts; it comes from life.js.
export function startHeirLife(previous, content, heirId, tell) {
  const dead = structuredClone(previous);
  const heir = heirsOf(dead).find((person) => person.id === heirId);
  if (!heir) return previous;

  const { adultAge, childhoodSlots } = content.balance;
  const origin = byId(content.origins, dead.character.origin);
  const { generation, ancestors, seen, notebook } = dead.lineage;
  const life = {
    ...dead,
    phase: heir.age < adultAge ? 'birth' : 'actions',
    age: heir.age,
    born: yearOf(dead) - heir.age,
    character: {
      name: fullName(dead, heir),
      gender: heir.gender,
      race: heir.race,
      origin: origin.hereditary ? origin.id : content.origins.find((item) => item.heirOnly).id,
      quality: heir.quality,
      flaw: heir.flaw,
      school: heir.school,
    },
    stats: heirStats(dead, content, heir),
    flags: {},
    seen: {},
    queue: inheritedTroubles(dead, content).map((item) => ({
      event: item.event,
      age: Math.max(adultAge + 1, heir.age + Math.max(1, item.age - dead.age)),
      inherited: true,
    })),
    quietStreak: 0,
    emptyYear: false,
    childhoodAges: [],
    current: null,
    log: [],
    news: [],
    death: null,
    home: homeOf(dead, heir),
    gear: inheritGear(dead.gear, heir),
    battles: { fought: 0, won: 0 },
    fight: null,
    job: null,
    guild: null,
    journey: null,
    family: familyOf(dead, content, heir),
    lineage: {
      generation: generation + 1,
      ancestors: [...ancestors, remember(dead, heir)],
      seen: { ...seen, ...Object.fromEntries(Object.keys(dead.seen).map((id) => [id, generation])) },
      notebook,
    },
  };
  if (heir.age < adultAge) {
    life.childhoodAges = childhoodSlots
      .filter(([, to]) => to > heir.age)
      .map(([from, to]) => randomInt(life, Math.max(from, heir.age + 1), to));
  }
  const { succession } = content.familyStories;
  const pallor = dead.death.pallor ? 'pallor' : 'burial';
  const text = tell(life, content, pick(life, succession[pallor]));
  const next = tell(life, content, succession[heir.age < adultAge ? 'child' : 'adult']);
  life.result = { title: null, lines: [text, next], changes: [], notes: [], notices: [], fatal: null };
  life.log.push({ age: life.age, title: succession.title, text });
  return life;
}
