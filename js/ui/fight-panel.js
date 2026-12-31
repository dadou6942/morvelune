// Everything that shows fights and gear: the foe, the round, the smith, what one carries.

import { currentEvent, fightOptions, tell } from '../engine/life.js';
import { fightView } from '../engine/combat.js';
import { armourOf, smithOffers, weaponOf } from '../engine/gear.js';
import { blocks, changeList, h } from './dom.js';
import { icon } from './icons.js';

const WAYS = { strike: 'frapper', parry: 'parer', feint: 'feinter', flee: 'fuir' };
const plural = (count, one, many = `${one}s`) => `${count}\u00a0${count > 1 ? many : one}`;
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const line = (...text) => h('span', { class: 'choice-note' }, ...text);

// ---------------------------------------------------------------- before the fight

const atBlow = (count) => (count > 1 ? `au ${count}e coup reçu` : 'au premier coup reçu');

// What a choice leading to a fight should say: who, how hard, what for.
export function foeLines(content, { name, vigor, worst, blowsToWin, blowsToDie, yields, prize }) {
  return [
    h('span', { class: 'fight-mark' }, icon('sword'), `Combat : ${lower(name)}`),
    line(`Vigueur ${vigor}, jusqu'à ${worst} dégâts par coup. Tu gagnes en ${plural(blowsToWin, 'coup réussi', 'coups réussis')}, tu meurs ${atBlow(blowsToDie)}.${yields ? '' : ' Tu ne pourras pas te rendre.'}`),
    h('span', { class: 'branch is-named' }, h('span', { class: 'branch-name' }, 'Victoire'),
      h('span', { class: 'branch-body' }, changeList(content, prize.changes, { notes: prize.notes }))),
  ];
}

// The same fight, begun well or badly.
export function openingWords({ vigor, max, momentum }) {
  if (vigor < max) return `Combat, l'ennemi commence à ${vigor} de vigueur sur ${max}`;
  return momentum < 0 ? `Combat, −${-momentum} % à ton premier coup` : 'Combat';
}

// ---------------------------------------------------------------- the round

const WINS = ['won', 'calmed'];

// What victory brings is written once, next to the foe, and death needs no figures.
export const roundBranches = ({ branches }) => branches.map((branch) =>
  (branch.fatal || WINS.includes(branch.ending) ? { ...branch, changes: [], notes: [] } : branch));

function prizeLine(content, options) {
  const win = options.flatMap(({ branches }) => branches).find(({ ending }) => WINS.includes(ending));
  const notes = win?.notes.filter(({ text }) => text !== 'Ennemi') ?? [];
  return win && (win.changes.length > 0 || notes.length > 0)
    && h('p', { class: 'foe-harm' }, 'Si tu gagnes : ', changeList(content, win.changes, { notes }));
}

export function fightStory(life, content, { choiceButton }) {
  const event = currentEvent(life, content);
  const view = fightView(life, content, event, tell);
  const { lines, changes, notes } = life.fight;
  const options = fightOptions(life, content);
  return [
    h('h2', {}, tell(life, content, event.title)),
    h('div', { class: 'fight-told', role: 'status' }, lines.map((text) => h('p', {}, text)),
      (changes.length > 0 || notes.length > 0) && changeList(content, changes, { notes })),
    h('div', { class: 'foe' },
      h('p', { class: 'foe-line' }, h('strong', {}, view.name), h('span', {}, `Vigueur ${view.vigor} / ${view.max}`)),
      blocks(view.vigor, view.max, 'is-foe'),
      view.plea && h('p', { class: 'foe-blow' }, view.plea),
      view.blow && h('p', { class: 'foe-blow' }, view.blow.text),
      view.blow && h('p', { class: 'foe-harm' }, view.blow.changes.length
        ? ["Si le coup te touche : ", changeList(content, view.blow.changes)]
        : h('span', { class: 'is-good' }, "Pas d'attaque à ce tour : c'est le moment de frapper.")),
      view.blow && prizeLine(content, options),
      view.next && h('p', { class: 'foe-next' }, 'Au tour suivant : ', view.next.text)),
    view.momentum < 0 && h('p', { class: 'fight-tip is-bad' }, `Mauvais départ : −${-view.momentum} % pour frapper ou feinter.`),
    h('ul', { class: view.plea ? 'choice-list' : 'choice-list fight-grid' }, options.map(choiceButton)),
    view.refusal && !view.plea && h('p', { class: 'fight-tip fight-refusal' }, `Tu ne peux pas te rendre. ${view.refusal}`),
  ];
}

// "Victoire en 4 tours"
export function fightVerdict({ kind, rounds }) {
  const words = { won: ['Victoire', 'is-good'], calmed: ['Victoire', 'is-good'], fled: ['Fuite', 'is-bad'], yielded: ['Reddition', 'is-bad'], lost: ['Défaite', 'is-bad'] }[kind];
  return words && [`${words[0]} en ${plural(rounds, 'tour')}`, words[1]];
}

// ---------------------------------------------------------------- gear

const bonusWords = (bonus = {}) => Object.entries(bonus).map(([way, value]) => `${value > 0 ? '+' : '−'}${Math.abs(value)} % pour ${WAYS[way]}`);

export function gearRules(item, { short = false } = {}) {
  return [
    item.damage && `${item.damage} dégâts`,
    item.versus && `${item.damage + item.versus.dead} contre les morts`,
    item.protect && `−${plural(item.protect, 'dégât')} par coup${short ? '' : ' reçu'}`,
    ...(short ? [] : bonusWords(item.bonus)),
  ].filter(Boolean).join(', ');
}

export function gearHistory({ kills, bearers }) {
  const parts = [];
  if (bearers.length > 1) parts.push(`Avant toi : ${bearers.slice(0, -1).join(', puis ')}.`);
  if (kills) parts.push(`Ennemis tués : ${kills}.`);
  return parts.join(' ');
}

// What the heir will find in the house, and on the square.
export function gearLeft(life, content) {
  const left = [life.gear.weapon && weaponOf(life, content), armourOf(life, content)].filter(Boolean).map((item) => lower(item.name));
  if (life.shop) left.push(`la boutique « Chez ${life.shop.founder} »`);
  const { clues } = life.lineage.notebook;
  if (clues.length) left.push(`le carnet et ses ${clues.length} indices`.replace('ses 1 indices', 'son indice'));
  return left.length > 0 && h('p', { class: 'soft' }, `Qui te succède recevra aussi : ${left.join(', ')}.`);
}

export function smithShop(life, content, onBuy) {
  const weapon = weaponOf(life, content);
  const armour = armourOf(life, content);
  return [
    h('p', { class: 'say' }, `Tu te bats avec : ${lower(weapon.name)} (${gearRules(weapon)})${armour ? `, ${lower(armour.name)} (${gearRules(armour)})` : ', sans armure'}.`),
    h('ul', { class: 'choice-list smith' }, smithOffers(life, content).map(({ item, slot, owned, old, takenBack, cost, enabled }) =>
      h('li', {}, h('button', { class: 'choice', disabled: !enabled, onclick: () => onBuy(item.id) },
        h('span', { class: 'choice-head' }, icon(slot === 'weapon' ? 'sword' : 'shield'), h('span', { class: 'choice-name' }, item.name),
          h('b', { class: 'price' }, owned ? 'À toi' : cost ? `${cost}\u00a0or` : 'Échange gratuit')),
        line(`${gearRules(item)}.${!owned && takenBack > 0 ? ` Il reprend : ${lower(old.name)}.` : ''}`))))),
  ];
}
