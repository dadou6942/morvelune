// Everything that shows relatives: the family tree, the matches, the heirs, the lineage.

import { birthChance, birthChanceWith, childrenOf, familyGold, TALENTS } from '../engine/family.js';
import { describeHeir, heirsOf, inheritedTroubles, yearOf } from '../engine/lineage.js';
import { statInfo } from '../engine/stats.js';
import { blocks, h, signed } from './dom.js';
import { icon } from './icons.js';
import { portrait } from './portrait.js';
import { talentsRow } from './talents.js';
import { openPanelDialog } from './cards.js';
import { explainer } from './explainer.js';
import { gearLeft } from './fight-panel.js';
import { gradeName } from '../engine/jobs.js';
import { rankName } from '../engine/guild.js';

const LOW_BOND = 30;
const MOODS = [[75, 'très bonne'], [50, 'bonne'], [LOW_BOND, 'correcte'], [-1, 'mauvaise']];

export const years = (age) => (age === 1 ? '1 an' : `${age} ans`);
const ordinal = (n) => (n === 1 ? '1re' : `${n}e`);
export const generationOf = (life) => `${ordinal(life.lineage.generation)} génération`;

const find = (list, id) => list.find((item) => item.id === id);
const raceOf = (content, person) => find(content.races, person.race).name[person.gender].toLowerCase();
const byGender = (person, male, female) => (person.gender === 'male' ? male : female);
const ageOf = (person) => (person.age === 0 ? "moins d'un an" : years(person.age));
const traitsOf = (content, person) => [find(content.qualities, person.quality), find(content.flaws, person.flaw)];
const sentence = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
const line = (...text) => h('span', { class: 'choice-note' }, text);

// What one should know before marrying someone, or taking a child in.
export function personLines(life, content, person) {
  const traits = traitsOf(content, person).map(({ name }) => name.toLowerCase()).join(', ');
  if (person.adopted) {
    const talents = TALENTS.map((stat) => `${statInfo(content, stat).name.toLowerCase()} ${person.stats[stat]}`).join(', ');
    return [line(sentence(`${raceOf(content, person)}, ${talents}`)), line(sentence(traits))];
  }
  const chance = birthChanceWith(life, content, person);
  return [
    line(`${years(person.age)}, ${raceOf(content, person)}. ${person.income > 0 ? `Gagne ${person.income}\u00a0or par an.` : 'Ne gagne rien.'}`),
    line(`Entente ${person.bond}. ${chance ? `Naissances : ${chance} % par an.` : 'Pas de naissance possible.'}`),
    line([h('span', { class: 'if-room' }, 'Peut transmettre : '), h('span', { class: 'sentence' }, `${traits}.`)]),
  ];
}

// ---------------------------------------------------------------- the family tab

const traitLines = (content, person) => traitsOf(content, person).map(({ name, rule, text }) =>
  h('p', { class: 'trait' }, h('b', {}, `${name}. `), rule ?? text));

function bondBar({ bond }) {
  return h('div', { class: 'bond' },
    h('p', {}, h('span', {}, 'Entente : ', h('b', {}, MOODS.find(([from]) => bond > from)[1])), h('b', {}, bond)),
    blocks(bond, 100, bond <= LOW_BOND ? 'is-low' : ''));
}

function choiceOf(legend, name, current, options, change) {
  return h('fieldset', { class: 'field wish' }, h('legend', {}, legend),
    h('div', { class: 'wish-row' }, options.map(([value, label]) => h('label', { class: 'radio' },
      h('input', { type: 'radio', name, checked: current === value, onchange: () => change(value) }),
      h('span', {}, label)))));
}

function lifeSpan({ born, age }) {
  return `an ${born} à an ${born + age}`;
}

// ", forgeronne, veilleuse de la confrérie"
const standing = (content, { job, guild, gender }) => [
  job && gradeName(content, job, gender).toLowerCase(),
  guild !== null && `${rankName(content, guild, gender).toLowerCase()} de la confrérie`,
].filter(Boolean).map((word) => `, ${word}`).join('');

function ancestorCard(content, ancestor, index) {
  const others = ancestor.children.map((child) =>
    `${child.name}${child.heir ? ` (${byGender(child, 'héritier', 'héritière')})` : child.state === 'dead' ? ` (${byGender(child, 'mort', 'morte')} à ${ageOf(child)})` : ''}`);
  return h('li', {}, h('h3', {}, `${index + 1}. ${ancestor.name}`),
    h('p', {}, `${sentence(lifeSpan(ancestor) + standing(content, ancestor))} ${ancestor.epitaph}`),
    others.length > 0 && h('p', { class: 'soft' }, `Enfants : ${others.join(', ')}.`));
}

function lineageList(life, content) {
  const { ancestors, generation } = life.lineage;
  const { name, gender } = life.character;
  const current = life.phase === 'dead' && {
    name, gender, born: life.born, age: life.age, epitaph: life.death.epitaph, job: life.job, guild: life.guild?.rank ?? null,
    children: life.family.people.filter((p) => p.parent === null),
  };
  return h('ol', { class: 'lineage' },
    ancestors.map((ancestor, index) => ancestorCard(content, ancestor, index)),
    current ? ancestorCard(content, current, generation - 1)
      : h('li', {}, h('h3', {}, `${generation}. ${name}`), h('p', {}, `${byGender({ gender }, 'Né', 'Née')} en l'an ${life.born}.`)));
}

const lineageButton = (life, content) => h('button', {
  class: 'button', type: 'button', onclick: () => openPanelDialog({ title: 'Ta lignée', content: lineageList(life, content) }),
}, 'Voir ta lignée');

// A face to touch, with its name. The crown marks who may inherit.
const faceButton = (ask, person, told, { className = '', label = person.name, crowned = false } = {}) =>
  ask(`relative ${className}`, told, portrait(person), crowned && icon('crown', 'crown'), h('span', { class: 'relative-name' }, label));

export function createFamilyPanel({ content, handlers, onResize }) {
  const element = h('section', { class: 'panel family', 'aria-label': 'Famille' });
  let life = null;
  let picked = null; // the relative looked at, or null for whoever comes first

  const heirWord = (heirs) => {
    if (!heirs.length) return 'Personne ne peut prendre ta suite.';
    return heirs.length === 1 ? `${heirs[0].name} prendra ta suite.` : `${heirs.length} personnes peuvent prendre ta suite.`;
  };

  function aboutSelf() {
    const { spouse, seeks } = life.family;
    const grown = life.age >= content.balance.family.marriage.minAge;
    return {
      title: life.character.name,
      body: [
        h('p', {}, `Toi, ${ageOf(life)}, ${raceOf(content, life.character)}.`),
        !spouse && life.phase !== 'dead' && h('p', {}, grown
          ? "Pour te marier, choisis « Chercher un parti » au début d'une année : tu rencontreras trois personnes."
          : 'Tu pourras te marier à partir de 18 ans.'),
        !spouse && life.phase !== 'dead' && grown && choiceOf('Tu cherches', 'seeks', seeks,
          [['female', 'Une femme'], ['male', 'Un homme'], ['any', 'Peu importe']], (value) => handlers.onWish({ seeks: value })),
        spouse && traitLines(content, life.character),
      ],
    };
  }

  function aboutSpouse(person) {
    const chance = birthChance(life, content);
    return {
      title: person.name,
      body: [
        h('p', {}, `${byGender(person, 'Ton mari', 'Ta femme')}, ${ageOf(person)}, ${raceOf(content, person)}. ${person.income ? `Gagne ${person.income}\u00a0or par an.` : 'Ne gagne rien.'}`),
        bondBar(person),
        traitLines(content, person),
        life.phase !== 'dead' && h('p', {}, chance ? `Chance de naissance cette année : ${chance} %.` : 'Pas de naissance possible cette année.'),
        life.phase !== 'dead' && choiceOf('Vouloir un enfant', 'wish', life.family.wish, [[true, 'Oui'], [false, 'Non']], (value) => handlers.onWish({ wish: value })),
      ],
    };
  }

  function aboutChild(person, link) {
    const school = find(content.schools, person.school);
    const brood = childrenOf(life, person.id);
    const heir = heirsOf(life).includes(person);
    if (person.state === 'dead') return { title: person.name, body: [`${link}. ${byGender(person, 'Mort', 'Morte')} à ${ageOf(person)}.`] };
    return {
      title: person.name,
      body: [
        h('p', {}, `${link}, ${ageOf(person)}, ${raceOf(content, person)}${school ? `, ${school.name.toLowerCase()}` : ''}. ${heir ? 'Peut prendre ta suite.' : ''}`),
        person.state === 'away' ? h('p', { class: 'is-bad' }, `${byGender(person, 'Parti fâché', 'Partie fâchée')} : ne recevra rien de ton or.`) : bondBar(person),
        talentsRow(content, person.stats),
        traitLines(content, person),
        (person.partner || brood.length > 0) && h('p', {}, sentence([
          person.partner && `en couple avec ${person.partner.name}`,
          brood.length > 0 && `${brood.length > 1 ? 'enfants' : 'enfant'} : ${brood.map((p) => `${p.name}, ${ageOf(p)}`).join(' ; ')}`,
        ].filter(Boolean).join('. '))),
      ],
    };
  }

  const aboutSibling = (person) => ({
    title: person.name,
    body: [h('p', {}, `${byGender(person, 'Ton frère', 'Ta sœur')}, ${ageOf(person)}, ${raceOf(content, person)}.`), bondBar(person), traitLines(content, person)],
  });

  function render() {
    const { spouse, late, people, siblings } = life.family;
    const heirs = heirsOf(life);
    const gold = familyGold(life, content);
    const { box, ask, show } = explainer({ title: null, body: null }, { onChange: onResize });
    const faces = [];
    const face = (person, told, options) => {
      const id = person.id ?? 0;
      const button = faceButton(ask, person, () => { picked = id; return told(); }, options);
      faces.push({ id, button, told });
      return button;
    };

    const self = face({ ...life.character, id: 0, age: life.age, pallor: life.stats.corruption, state: life.phase === 'dead' ? 'dead' : 'home' }, aboutSelf, { label: 'Toi' });
    const partner = spouse ? face(spouse, () => aboutSpouse(spouse))
      : late && face(late, () => ({ title: late.name, body: [`${byGender(late, 'Ton mari, mort', 'Ta femme, morte')} à ${ageOf(late)}.`] }));
    const kin = siblings.filter((p) => p.state !== 'dead').map((p) => face(p, () => aboutSibling(p), { className: 'is-small' }));
    const half = Math.ceil(kin.length / 2);
    const children = people.filter((p) => p.parent === null).map((p) =>
      face(p, () => aboutChild(p, `${p.adopted ? byGender(p, 'Ton fils adoptif', 'Ta fille adoptive') : byGender(p, 'Ton fils', 'Ta fille')}`), { crowned: heirs.includes(p) }));
    const younger = people.filter((p) => p.parent !== null && p.state !== 'dead').map((p) =>
      face(p, () => aboutChild(p, byGender(p, 'Ton petit-fils', 'Ta petite-fille')), { className: 'is-small', crowned: heirs.includes(p) }));

    element.replaceChildren(...[
      h('div', { class: 'family-head' },
        h('h2', {}, 'Famille'),
        h('p', {}, icon('crown'), heirWord(heirs)),
        gold !== 0 && h('p', {}, icon('coin'), gold > 0 ? `Ta famille rapporte ${gold}\u00a0or par an.` : `Ta famille te coûte ${-gold}\u00a0or par an.`)),
      h('div', { class: `tree ${children.length > 5 ? 'is-large' : ''}` },
        h('div', { class: 'tree-row' },
          h('div', { class: 'kin' }, kin.slice(0, half)),
          h('div', { class: `couple ${partner ? 'is-two' : ''} ${children.length ? 'has-brood' : ''}` }, self, partner),
          h('div', { class: 'kin is-right' }, kin.slice(half))),
        children.length > 0 && h('div', { class: 'brood' }, children),
        younger.length > 0 && h('div', { class: 'younger' }, younger)),
      box,
      life.lineage.ancestors.length > 0 && lineageButton(life, content),
    ].filter(Boolean));

    const first = faces.find(({ id }) => id === picked) ?? faces.find(({ id }) => id === spouse?.id) ?? faces[0];
    show(first.button, first.told());
  }

  return {
    element,
    update(next) {
      if (life && next.lineage.generation !== life.lineage.generation) picked = null;
      life = next;
      render();
    },
  };
}

// ---------------------------------------------------------------- after death

function aboutHeir(life, content, heir) {
  const { person, stats, children, grandchild } = describeHeir(life, content, heir);
  const school = find(content.schools, person.school);
  const link = grandchild ? byGender(person, 'Descendant', 'Descendante') : byGender(person, 'Ton fils', 'Ta fille');
  const family = [person.partner && `en couple avec ${person.partner.name}`, children && `${children} enfant${children > 1 ? 's' : ''}`].filter(Boolean);
  const starts = ['health', 'corruption', 'reputation', 'gold'].map((stat) => {
    const info = statInfo(content, stat);
    return h('span', { class: 'change' }, icon(info.icon), h('span', {}, info.short ?? info.name), ' ', h('b', {}, stat === 'reputation' ? signed(stats[stat]) : stats[stat]), ' ');
  });
  return {
    title: `${person.name}, ${ageOf(person)}`,
    body: [
      h('p', {}, `${link}, ${raceOf(content, person)}${school ? `, ${school.name.toLowerCase()}` : ''}${family.length ? `, ${family.join(', ')}` : ''}.`),
      h('p', { class: 'changes' }, starts),
      talentsRow(content, stats),
      traitLines(content, person),
      school && h('p', { class: 'trait' }, h('b', {}, `${school.name}. `), school.perk),
      person.state === 'away' && h('p', { class: 'is-bad' }, `${byGender(person, 'Parti fâché', 'Partie fâchée')} : ne reçoit rien de ton or.`),
      person.age < content.balance.adultAge && h('p', { class: 'sequel' }, 'Tu joueras le reste de son enfance.'),
    ],
  };
}

export function heirChoice(life, content, onHeir, onResize) {
  const heirs = heirsOf(life);
  const troubles = inheritedTroubles(life, content).length;
  const { box, ask, show } = explainer({ title: null, body: null }, { onChange: onResize });
  let chosen = null;
  const go = h('button', { class: 'button is-main', 'data-continue': '', onclick: () => onHeir(chosen.id) });
  const pick = (heir) => () => {
    chosen = heir;
    go.textContent = `Continuer avec ${heir.name}`;
    return aboutHeir(life, content, heir);
  };
  const faces = heirs.map((heir) => faceButton(ask, heir, pick(heir), { crowned: true }));
  show(faces[0], pick(heirs[0])());
  return [
    h('h2', {}, 'Qui te succède ?'),
    h('p', {}, heirs.length > 1
      ? "Choisis bien : les autres deviendront ses frères et sœurs, et l'aîné supporte mal d'être écarté."
      : "Il n'y a qu'une personne pour reprendre la maison."),
    h('div', { class: 'heirs' }, faces),
    box,
    gearLeft(life, content),
    troubles > 0 && h('p', { class: 'sequel' }, troubles > 1 ? `Tu laisses aussi ${troubles} ennuis en cours.` : 'Tu laisses aussi un ennui en cours.'),
    go,
  ];
}

export function lineageEnd(life, content) {
  const { ancestors, generation } = life.lineage;
  if (generation === 1) {
    return h('p', { class: 'lineage-end' }, 'Il ne reste personne pour porter ton nom. Ta lignée s\'arrête avec toi.');
  }
  return h('div', { class: 'lineage-end' },
    h('h3', {}, 'La lignée s\'éteint'),
    h('p', {}, `Elle a duré ${generation} générations et ${yearOf(life) - ancestors[0].born} ans. Il ne reste personne pour porter ton nom.`),
    lineageButton(life, content));
}
