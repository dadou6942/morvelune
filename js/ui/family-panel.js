// Everything that shows relatives: the family tab, the matches, the heirs, the lineage.

import { birthChance, birthChanceWith, childrenOf, familyGold, TALENTS } from '../engine/family.js';
import { describeHeir, heirsOf, inheritedTroubles, yearOf } from '../engine/lineage.js';
import { statInfo } from '../engine/stats.js';
import { gauge, h, signed } from './dom.js';
import { gearLeft } from './fight-panel.js';

const LOW_BOND = 30;

export const years = (age) => (age === 1 ? '1 an' : `${age} ans`);
export const ordinal = (n) => (n === 1 ? '1re' : `${n}e`);
export const generationOf = (life) => `${ordinal(life.lineage.generation)} génération`;

const find = (list, id) => list.find((item) => item.id === id);
const raceOf = (content, person) => find(content.races, person.race).name[person.gender].toLowerCase();
const byGender = (person, male, female) => (person.gender === 'male' ? male : female);
const ageOf = (person) => (person.age === 0 ? "moins d'un an" : years(person.age));
const identity = (content, person) => `${person.name}, ${ageOf(person)}, ${raceOf(content, person)}`;

function traits(content, person) {
  return `${find(content.qualities, person.quality).name}, ${find(content.flaws, person.flaw).name.toLowerCase()}`;
}

function talents(content, stats) {
  return TALENTS.map((stat) => `${statInfo(content, stat).name.toLowerCase()} ${stats[stat]}`).join(', ');
}

const sentence = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
const line = (text) => h('span', { class: 'choice-note' }, text);

// What one should know before marrying someone, or taking a child in.
export function personLines(life, content, person) {
  if (person.adopted) return [line(sentence(`${raceOf(content, person)}, ${talents(content, person.stats)}`)), line(sentence(traits(content, person)))];
  const chance = birthChanceWith(life, content, person);
  const brings = [
    person.dowry > 0 ? `dot de ${person.dowry}\u00a0or` : 'pas de dot',
    person.income > 0 ? `gagne ${person.income}\u00a0or par an` : 'ne gagne rien',
  ].join(', ');
  return [
    line(sentence(`${years(person.age)}, ${raceOf(content, person)}`)),
    line(sentence(brings)),
    line(`Entente ${person.bond}. ${chance ? `Naissances : ${chance} % par an.` : 'Pas de naissance possible.'}`),
    line(`Peut transmettre : ${traits(content, person).toLowerCase()}.`),
  ];
}

function bond(person) {
  return [
    h('p', { class: 'stat-line' }, h('span', {}, 'Entente'), h('span', {}, person.bond)),
    gauge(person.bond, 100, person.bond <= LOW_BOND ? 'is-low' : ''),
  ];
}

function card(title, ...body) {
  return h('div', { class: 'relative' }, h('h4', {}, title), body);
}

const small = (...text) => h('p', { class: 'stat-help' }, ...text);

function wishes(life, handlers) {
  const { spouse, seeks, wish } = life.family;
  const choice = (name, current, options, change) => options.map(([value, label]) => h('label', { class: 'radio' },
    h('input', { type: 'radio', name, checked: current === value, onchange: () => change(value) }),
    h('span', {}, label)));
  if (spouse) {
    return h('fieldset', { class: 'field' }, h('legend', {}, 'Vouloir un enfant'),
      h('div', { class: 'pair' }, choice('wish', wish, [[true, 'Oui'], [false, 'Non']], (value) => handlers.onWish({ wish: value }))));
  }
  return h('fieldset', { class: 'field' }, h('legend', {}, 'Tu cherches'),
    h('div', { class: 'triple' }, choice('seeks', seeks, [['female', 'Une femme'], ['male', 'Un homme'], ['any', 'Peu importe']],
      (value) => handlers.onWish({ seeks: value }))));
}

function spouseCard(life, content) {
  const { spouse } = life.family;
  const chance = birthChance(life, content);
  return card(identity(content, spouse),
    small(spouse.income ? `Gagne ${spouse.income}\u00a0or par an.` : 'Ne gagne rien.', ` ${sentence(traits(content, spouse))}`),
    small(chance ? `Chance de naissance cette année : ${chance} %.` : 'Pas de naissance possible cette année.'),
    bond(spouse));
}

function childCard(life, content, person) {
  const school = find(content.schools, person.school);
  const brood = childrenOf(life, person.id);
  return card(identity(content, person),
    small(`${person.adopted ? byGender(person, 'Fils adoptif', 'Fille adoptive') : byGender(person, 'Fils', 'Fille')}${school ? `, ${school.name.toLowerCase()}` : ''}. ${sentence(talents(content, person.stats))}`),
    small(sentence(traits(content, person))),
    person.partner && small(`En couple avec ${person.partner.name}.`),
    brood.length > 0 && small(`${brood.length > 1 ? 'Ses enfants' : 'Son enfant'} : ${brood.map((p) => `${p.name}, ${ageOf(p)}`).join(' ; ')}.`),
    person.state === 'away' ? h('p', { class: 'stat-help is-bad' }, byGender(person, 'Parti fâché.', 'Partie fâchée.')) : bond(person));
}

function lifeSpan({ born, age }) {
  return `an ${born} à an ${born + age}`;
}

function ancestorCard(ancestor, index) {
  const others = ancestor.children.map((child) =>
    `${child.name}${child.heir ? ` (${byGender(child, 'héritier', 'héritière')})` : child.state === 'dead' ? ` (${byGender(child, 'mort', 'morte')} à ${ageOf(child)})` : ''}`);
  return h('li', {}, h('h4', {}, `${index + 1}. ${ancestor.name}`),
    small(`${sentence(lifeSpan(ancestor))} ${ancestor.epitaph}`),
    others.length > 0 && small(`Enfants : ${others.join(', ')}.`));
}

export function lineageList(life) {
  const { ancestors, generation } = life.lineage;
  const { name, gender } = life.character;
  const current = life.phase === 'dead' && {
    name, gender, born: life.born, age: life.age, epitaph: life.death.epitaph,
    children: life.family.people.filter((p) => p.parent === null),
  };
  return h('ol', { class: 'lineage' },
    ancestors.map(ancestorCard),
    current ? ancestorCard(current, generation - 1)
      : h('li', {}, h('h4', {}, `${generation}. ${name}`), small(`${byGender({ gender }, 'Né', 'Née')} en l'an ${life.born}.`)));
}

export function familyPanel(life, content, handlers) {
  const { spouse, people, siblings } = life.family;
  const children = people.filter((p) => p.parent === null);
  const living = children.filter((p) => p.state !== 'dead');
  const buried = children.filter((p) => p.state === 'dead');
  const kin = siblings.filter((p) => p.state !== 'dead');
  const gold = familyGold(life, content);
  const grown = life.age >= content.balance.family.marriage.minAge;
  const section = (title, ...body) => h('section', {}, h('h3', {}, title), body);
  const word = (list, one, many) => (list.length > 1 ? many : one);

  return [
    h('h2', {}, 'Famille'),
    gold !== 0 && small(gold > 0 ? `Ta famille rapporte ${gold}\u00a0or par an.` : `Ta famille te coûte ${-gold}\u00a0or par an.`),
    spouse && section(byGender(spouse, 'Ton mari', 'Ta femme'), spouseCard(life, content), life.phase !== 'dead' && wishes(life, handlers)),
    !spouse && life.phase !== 'dead' && section('Mariage',
      small(grown ? 'Pour rencontrer trois partis, choisis « Chercher un parti » au début d\'une année.' : 'Tu pourras te marier à partir de 18 ans.'),
      grown && wishes(life, handlers)),
    living.length > 0 && section(word(living, 'Ton enfant', 'Tes enfants'), living.map((person) => childCard(life, content, person))),
    buried.length > 0 && section(word(buried, 'Ton enfant mort', 'Tes enfants morts'),
      small(`${buried.map((p) => `${p.name}, à ${ageOf(p)}`).join(' ; ')}.`)),
    kin.length > 0 && section(kin.every((p) => p.gender === 'male') ? word(kin, 'Ton frère', 'Tes frères')
      : kin.every((p) => p.gender === 'female') ? word(kin, 'Ta sœur', 'Tes sœurs') : 'Tes frères et sœurs',
    kin.map((person) => card(identity(content, person), bond(person)))),
    section('Lignée', small(`An ${yearOf(life)}, ${generationOf(life)}.`),
      life.lineage.ancestors.length > 0 && h('details', { class: 'ancestors' }, h('summary', {}, 'Voir tes ancêtres'), lineageList(life))),
  ];
}

// ---------------------------------------------------------------- after death

function heirButton(life, content, heir, onHeir) {
  const { person, stats, children, grandchild } = describeHeir(life, content, heir);
  const school = find(content.schools, person.school);
  const link = grandchild ? byGender(person, 'Descendant', 'Descendante') : byGender(person, 'Fils', 'Fille');
  const family = [person.partner && `en couple avec ${person.partner.name}`, children && `${children} enfant${children > 1 ? 's' : ''}`].filter(Boolean);
  return h('li', {}, h('button', { class: 'choice', 'data-choice': '', onclick: () => onHeir(person.id) },
    h('span', { class: 'choice-name' }, identity(content, person)),
    line(`${link}${school ? `, ${school.name.toLowerCase()}` : ''}${family.length ? `, ${family.join(', ')}` : ''}.`),
    h('span', { class: 'choice-note is-rule' }, sentence(talents(content, stats))),
    h('span', { class: 'choice-note is-rule' },
      `Santé ${stats.health}, Pâleur ${stats.corruption}, réputation ${signed(stats.reputation)}, ${stats.gold}\u00a0or.`),
    line(sentence(traits(content, person))),
    school && line(school.perk),
    person.state === 'away' && h('span', { class: 'choice-note is-bad' }, `${byGender(person, 'Parti fâché', 'Partie fâchée')} : ne reçoit rien de ton or.`),
    person.age < content.balance.adultAge && h('span', { class: 'sequel' }, 'Tu joueras le reste de son enfance.')));
}

export function heirChoice(life, content, onHeir) {
  const heirs = heirsOf(life);
  const troubles = inheritedTroubles(life, content).length;
  return [
    h('h2', {}, 'Qui te succède ?'),
    h('p', {}, heirs.length > 1
      ? "Choisis bien : les autres deviendront ses frères et sœurs, et l'aîné supporte mal d'être écarté."
      : "Il n'y a qu'une personne pour reprendre la maison."),
    gearLeft(life, content),
    troubles > 0 && h('p', { class: 'sequel' }, troubles > 1 ? `Tu laisses aussi ${troubles} ennuis en cours.` : 'Tu laisses aussi un ennui en cours.'),
    h('ul', { class: 'choice-list' }, heirs.map((heir) => heirButton(life, content, heir, onHeir))),
  ];
}

export function lineageEnd(life) {
  const { ancestors, generation } = life.lineage;
  if (generation === 1) {
    return h('p', { class: 'lineage-end' }, 'Il ne reste personne pour porter ton nom. Ta lignée s\'arrête avec toi.');
  }
  return h('div', { class: 'lineage-end' },
    h('h3', {}, 'La lignée s\'éteint'),
    h('p', {}, `Elle a duré ${generation} générations et ${yearOf(life) - ancestors[0].born} ans. Il ne reste personne pour porter ton nom.`),
    lineageList(life));
}
