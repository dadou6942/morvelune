// The people around the character: spouse, descendants, brothers and sisters.
//
// A person is always the same shape, wherever they stand:
//   { id, name, gender, race, quality, flaw, age, bond, state, parent, school,
//     adopted, stats, partner, income, dowry }
// `state` is 'home', 'away' (left after a quarrel) or 'dead'. `parent` is null for
// the character's own children, or the id of the descendant they were born to.

import { nextRandom, pick, randomInt } from './rng.js';
import { applyEffects, clamp } from './stats.js';
import { perkOf } from './jobs.js';

export const TALENTS = ['strength', 'cunning', 'will'];
export const NO_SCHOOL = 'home';
const BOND_MAX = 100;

const byId = (list, id) => list.find((item) => item.id === id);
const alive = (person) => person.state !== 'dead';
const roll = (life, percent) => nextRandom(life) * 100 < percent;

export function newFamily(character) {
  return {
    nextId: 1,
    seeks: character.gender === 'male' ? 'female' : 'male',
    wish: true,
    spouse: null,
    late: null,
    people: [],
    siblings: [],
  };
}

export const livingChildren = (life) => life.family.people.filter((p) => p.parent === null && alive(p));
export const childrenAtHome = (life) => livingChildren(life).filter((p) => p.state === 'home');
export const childrenOf = (life, id) => life.family.people.filter((p) => p.parent === id && alive(p));

export function household(life) {
  return [life.family.spouse, ...childrenAtHome(life)].filter(Boolean);
}

export function findPerson(life, id) {
  const { spouse, late, people, siblings } = life.family;
  return [spouse, late, ...people, ...siblings, ...(life.current?.strangers ?? [])].find((p) => p?.id === id) ?? null;
}

// ---------------------------------------------------------------- making people

function freeName(life, content, gender, taken = []) {
  const { spouse, people, siblings } = life.family;
  const used = new Set([life.character.name.split(' ')[0], ...taken,
    ...[spouse, ...people, ...siblings].filter((p) => p && alive(p)).map((p) => p.name)]);
  const free = content.names[gender].filter((name) => !used.has(name));
  return pick(life, free.length ? free : content.names[gender]);
}

// Race, quality and flaw may all raise or lower what a child starts with.
function startOf(content, person, stat) {
  return [byId(content.races, person.race), byId(content.qualities, person.quality), byId(content.flaws, person.flaw)]
    .reduce((sum, source) => sum + (source.start?.[stat] ?? 0), 0);
}

function makePerson(life, content, details) {
  const person = {
    id: life.family.nextId,
    name: '',
    gender: 'male',
    race: 'human',
    quality: pick(life, content.qualities).id,
    flaw: pick(life, content.flaws).id,
    age: 0,
    bond: 60,
    state: 'home',
    parent: null,
    school: null,
    adopted: false,
    stats: null,
    partner: null,
    income: 0,
    dowry: 0,
    ...details,
  };
  life.family.nextId += 1;
  person.name ||= freeName(life, content, person.gender);
  return person;
}

// `parents` are the two people a child takes after. Only the character has
// practised talents, so only the character passes some of them on.
export function makeChild(life, content, parents, details = {}) {
  const { inheritTrait, talentBase } = content.balance.family;
  const inherit = (field, list) => (roll(life, inheritTrait) ? pick(life, parents)[field] : pick(life, list).id);
  const person = makePerson(life, content, {
    gender: pick(life, ['male', 'female']),
    race: pick(life, parents).race,
    quality: inherit('quality', content.qualities),
    flaw: inherit('flaw', content.flaws),
    ...details,
  });
  const taught = parents.find((parent) => parent.stats)?.stats;
  person.stats = Object.fromEntries(TALENTS.map((stat) => {
    const gift = taught ? clamp(Math.round((taught[stat] - 35) * 0.2), -4, 8) : 0;
    return [stat, clamp(talentBase + gift + startOf(content, person, stat), 5, 60)];
  }));
  return person;
}

export function characterAsParent(life) {
  return { ...life.character, stats: life.stats };
}

function makeSuitor(life, content, profile = {}) {
  const { seeks } = life.family;
  const gender = seeks === 'any' ? pick(life, ['male', 'female']) : seeks;
  const { minAge } = content.balance.family.marriage;
  const [younger, older] = profile.ages ?? [-6, 6];
  const reputation = life.stats.reputation;
  const between = ([min, max]) => randomInt(life, min, max);
  return makePerson(life, content, {
    gender,
    race: roll(life, 50) ? life.character.race : pick(life, content.races).id,
    age: clamp(life.age + randomInt(life, younger, older), minAge, 62),
    bond: clamp(between(profile.bond ?? [45, 60]) + Math.round(reputation / 10), 10, 90),
    income: between(profile.income ?? [0, 2]),
    dowry: Math.max(0, between(profile.dowry ?? [0, 8]) + Math.round(reputation / 12)),
  });
}

// ---------------------------------------------------------------- casting

const inRange = (value, { min = -Infinity, max = Infinity } = {}) => value >= min && value <= max;

function fits(person, { age, bond, gender, single }) {
  return (!age || inRange(person.age, { min: age[0], max: age[1] }))
    && inRange(person.bond, bond)
    && (!gender || person.gender === gender)
    && (!single || person.partner === null);
}

function actors(life, role) {
  const { spouse, late, people, siblings } = life.family;
  const groups = {
    spouse: [spouse],
    late: [late],
    child: childrenAtHome(life),
    away: people.filter((p) => p.parent === null && p.state === 'away'),
    grandchild: people.filter((p) => p.parent !== null && alive(p)),
    sibling: siblings.filter(alive),
  };
  return groups[role].filter(Boolean);
}

const isStranger = (role) => role.startsWith('suitor') || role === 'foundling' || role === 'newborn';

function mayMarry(life, content) {
  return !life.family.spouse && life.age >= content.balance.family.marriage.minAge;
}

export function canCast(life, content, wanted = {}) {
  return Object.entries(wanted).every(([role, spec]) => {
    if (role.startsWith('suitor')) return mayMarry(life, content);
    return isStranger(role) || actors(life, role).some((person) => fits(person, spec));
  });
}

// Chooses who plays each part. `given` imposes some of them.
export function castParts(life, content, wanted = {}, given = {}) {
  const cast = { ...given };
  const strangers = [];
  for (const [role, spec] of Object.entries(wanted)) {
    if (cast[role] !== undefined) continue;
    if (isStranger(role)) {
      const taken = strangers.map((person) => person.name);
      const person = role === 'foundling' ? makeFoundling(life, content)
        : role === 'newborn' ? makeChild(life, content, [characterAsParent(life), life.family.spouse])
          : makeSuitor(life, content, spec);
      while (taken.includes(person.name)) person.name = freeName(life, content, person.gender, taken);
      strangers.push(person);
      cast[role] = person.id;
    } else {
      cast[role] = pick(life, actors(life, role).filter((person) => fits(person, spec))).id;
    }
  }
  return { cast, strangers };
}

function makeFoundling(life, content) {
  const nobody = { race: pick(life, content.races).id, quality: pick(life, content.qualities).id, flaw: pick(life, content.flaws).id };
  return makeChild(life, content, [nobody], { age: randomInt(life, 1, 5), adopted: true, bond: 50 });
}

// Three names for a newborn; the last one is an ancestor's, when there is one.
export function proposeNames(life, content, gender) {
  const first = freeName(life, content, gender);
  const second = freeName(life, content, gender, [first]);
  const known = new Set([first, second, life.character.name.split(' ')[0], ...livingChildren(life).map((p) => p.name)]);
  const ancestors = life.lineage.ancestors
    .filter((ancestor) => ancestor.gender === gender)
    .map((ancestor) => ancestor.name.split(' ')[0])
    .filter((name) => !known.has(name));
  return [first, second, ancestors.at(-1)].filter(Boolean);
}

// ---------------------------------------------------------------- births

function coupleBirthChance(content, a, b) {
  if (!a || !b || a.gender === b.gender) return 0;
  const [mother, father] = a.gender === 'female' ? [a, b] : [b, a];
  const { birthByAge, fatherMaxAge } = content.balance.family;
  if (father.age > fatherMaxAge) return 0;
  return birthByAge.find(([limit]) => mother.age <= limit)?.[1] ?? 0;
}

export function birthChanceWith(life, content, spouse) {
  const { coldBond } = content.balance.family;
  const chance = coupleBirthChance(content, { gender: life.character.gender, age: life.age }, spouse);
  return spouse && spouse.bond < coldBond ? Math.floor(chance / 2) : chance;
}

export function birthChance(life, content) {
  return life.family.wish ? birthChanceWith(life, content, life.family.spouse) : 0;
}

// Events the family brings by itself, before anything random.
export function dueFamilyEvent(life, content) {
  const { schoolAge, dangerChance, dangerAges } = content.balance.family;
  const { care = 1 } = perkOf(life, content);
  if (roll(life, birthChance(life, content))) return { stage: 'birth' };
  const pupil = childrenAtHome(life).find((p) => p.school === null && p.age >= schoolAge);
  if (pupil) return { stage: 'school', cast: { child: pupil.id }, person: { child: pupil } };
  const exposed = childrenAtHome(life).filter((p) => p.age >= dangerAges[0] && p.age <= dangerAges[1]);
  for (const child of exposed) {
    if (roll(life, dangerChance * care)) return { stage: 'danger', cast: { child: child.id }, person: { child } };
  }
  return null;
}

// ---------------------------------------------------------------- effects of a choice

const note = (text, delta = null, good = true) => ({ text, delta, good });

function changeBond(person, delta) {
  const before = person.bond;
  person.bond = clamp(before + delta, 0, BOND_MAX);
  return person.bond - before;
}

function bury(life, person) {
  person.state = 'dead';
  if (person === life.family.spouse) {
    life.family.late = person;
    life.family.spouse = null;
  }
}

function welcomeSpouse(life, person) {
  life.family.spouse = { ...person };
  life.family.wish = true;
}

// Applies the `family` part of an outcome. Like applyEffects, it serves both
// the preview (on a copy) and the real thing, and tells what it did.
export function applyFamily(life, content, family = {}, cast = {}) {
  const notes = [];
  const changes = [];
  const who = (role) => findPerson(life, cast[role]);

  if (family.marry) {
    const person = who(family.marry);
    welcomeSpouse(life, person);
    notes.push(note(`Mariage avec ${person.name}`));
    changes.push(...applyEffects(life, content, { gold: person.dowry }));
  }
  if (family.birth !== undefined) {
    const child = { ...who('newborn'), name: life.current.names[family.birth] };
    life.family.people.push(child);
    notes.push(note(child.gender === 'male' ? 'Un fils' : 'Une fille'));
  }
  if (family.adopt) {
    const child = { ...who(family.adopt) };
    life.family.people.push(child);
    notes.push(note(`${child.name} entre dans la famille`));
  }
  for (const [role, school] of Object.entries(family.school ?? {})) {
    const child = who(role);
    child.school = school;
    const info = byId(content.schools, school);
    if (info) notes.push(note(`${child.name}, ${statName(content, info.stat)} par an`, content.balance.family.growth.school));
  }
  for (const [role, gains] of Object.entries(family.teach ?? {})) {
    const child = who(role);
    for (const [stat, delta] of Object.entries(gains)) {
      const before = child.stats[stat];
      child.stats[stat] = clamp(before + delta, 0, 100);
      notes.push(note(`${child.name}, ${statName(content, stat)}`, child.stats[stat] - before, delta > 0));
    }
  }
  for (const [role, delta] of Object.entries(family.bond ?? {})) {
    if (role === 'everyone') {
      const real = household(life).map((person) => changeBond(person, delta));
      if (real.some(Boolean)) notes.push(note('Entente avec les tiens', delta, delta > 0));
    } else {
      const person = who(role);
      const real = changeBond(person, delta);
      if (real) notes.push(note(`Entente avec ${person.name}`, real, delta > 0));
    }
  }
  if (family.leaves) {
    const person = who(family.leaves);
    if (person === life.family.spouse) {
      life.family.spouse = null;
      life.current.strangers.push(person); // the rest of the text still names them
    } else person.state = 'away';
    notes.push(note(`${person.name} s'en va`, null, false));
  }
  if (family.returns) {
    const person = who(family.returns);
    person.state = 'home';
    notes.push(note(`${person.name} revient`));
  }
  if (family.weds) {
    const child = who(family.weds);
    child.partner = makePartner(life, content, child);
    notes.push(note(`${child.name} se marie`));
  }
  if (family.dies) {
    const person = who(family.dies);
    bury(life, person);
    notes.push(note(`${person.name} meurt`, null, false));
  }
  return { changes, notes };
}

function statName(content, stat) {
  return byId(content.stats, stat).name.toLowerCase();
}

// ---------------------------------------------------------------- the year of the others

// Yearly risk, in percent, of dying away from the character's eyes.
export function mortality(content, age) {
  const { young, adult, old } = content.balance.family.mortality;
  if (age < content.balance.adultAge) return young;
  return age < old.from ? adult : old.base + (age - old.from) * old.perYear;
}

function grow(content, person) {
  const { from, until, school, others } = content.balance.family.growth;
  const favourite = byId(content.schools, person.school)?.stat;
  for (const stat of TALENTS) {
    let gain = 0;
    if (person.age >= from && person.age <= until) gain = stat === favourite ? school : others;
    else if (person.age > until && person.age % 2 === 0) gain = 1;
    person.stats[stat] = Math.min(80, person.stats[stat] + gain);
  }
}

function makePartner(life, content, child) {
  const { minAge } = content.balance.family.marriage;
  return makePerson(life, content, {
    gender: child.gender === 'male' ? 'female' : 'male',
    race: roll(life, 50) ? child.race : pick(life, content.races).id,
    age: clamp(child.age + randomInt(life, -4, 4), minAge, 60),
    income: randomInt(life, 0, 2),
  });
}

function drift(content, person) {
  const { minAge } = content.balance.family.marriage;
  const { near, grown } = content.balance.family.bondDrift;
  changeBond(person, person.parent === null && person.stats && person.age >= minAge ? grown : near);
}

// Brothers and sisters, whom a child heir also has while growing up.
function ageSiblings(life, content, news) {
  for (const sibling of life.family.siblings.filter(alive)) {
    sibling.age += 1;
    if (roll(life, mortality(content, sibling.age))) {
      sibling.state = 'dead';
      news.push({ kind: 'siblingDeath', cast: { sibling: sibling.id } });
    }
  }
}

function descendantYear(life, content, person, news, care) {
  const rules = content.balance.family;
  const own = person.parent === null;
  const close = own || findPerson(life, person.parent)?.parent === null;
  person.age += 1;
  if (person.partner) person.partner.age += 1;
  if (!own && person.school === null && person.age >= rules.schoolAge) person.school = pick(life, content.schools).id;
  grow(content, person);
  if (own) drift(content, person);

  // The character's own young children only die in events, where something can be done.
  const watched = own && person.age < content.balance.adultAge;
  if (!watched && roll(life, mortality(content, person.age) * care)) {
    person.state = 'dead';
    if (close) news.push({ kind: own ? 'childDeath' : 'grandchildDeath', cast: { [own ? 'child' : 'grandchild']: person.id } });
    return;
  }
  const { minAge, childrenChance, childrenMaxAge } = rules.marriage;
  if (!person.partner) {
    if (person.age >= minAge && person.age <= childrenMaxAge && roll(life, childrenChance)) {
      person.partner = makePartner(life, content, person);
      if (own) news.push({ kind: 'childWedding', cast: { child: person.id } });
    }
  } else if (childrenOf(life, person.id).length < rules.grandchildrenMax
    && roll(life, coupleBirthChance(content, person, person.partner))) {
    const baby = makeChild(life, content, [person, person.partner], { parent: person.id });
    life.family.people.push(baby);
    if (own) news.push({ kind: 'grandchildBirth', cast: { child: person.id, grandchild: baby.id } });
  }
}

// One year for everyone but the character. Returns what the character hears of.
export function passFamilyYear(life, content) {
  const news = [];
  const { spouse } = life.family;
  const { care = 1 } = perkOf(life, content); // a healer in the house
  if (spouse) {
    spouse.age += 1;
    drift(content, spouse);
    if (roll(life, mortality(content, spouse.age) * care)) {
      bury(life, spouse);
      news.push({ kind: 'spouseDeath', cast: { late: spouse.id } });
    }
  }
  for (const person of life.family.people.filter(alive)) descendantYear(life, content, person, news, care);
  ageSiblings(life, content, news);
  return news;
}

// ---------------------------------------------------------------- money

// What the family costs (negative) or brings (positive) each year.
export function familyGold(life, content) {
  const young = childrenAtHome(life).filter((p) => p.age < content.balance.adultAge).length;
  return (life.family.spouse?.income ?? 0) - young * content.balance.family.childCost;
}
