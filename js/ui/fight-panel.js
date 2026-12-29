// Everything that shows fights and gear: the foe, the round, the smith, what one carries.

import { currentEvent, fightOptions, tell } from '../engine/life.js';
import { fightView } from '../engine/combat.js';
import { armourOf, smithOffers, weaponOf } from '../engine/gear.js';

import { changeList, gauge, h } from './dom.js';

const WAYS = { strike: 'frapper', parry: 'parer', feint: 'feinter', flee: 'fuir' };
const plural = (count, one, many = `${one}s`) => `${count}\u00a0${count > 1 ? many : one}`;
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const small = (...text) => h('p', { class: 'stat-help' }, ...text);
const line = (...text) => h('span', { class: 'choice-note' }, ...text);

// ---------------------------------------------------------------- before the fight

const atBlow = (count) => (count > 1 ? `au ${count}e coup reçu` : 'au premier coup reçu');

// What a choice leading to a fight should say: who, how hard, what for.
export function foeLines(content, { name, vigor, worst, blowsToWin, blowsToDie, yields, prize }) {
  return [
    h('span', { class: 'fight-mark' }, `Combat : ${lower(name)}`),
    line(`Vigueur ${vigor}, jusqu'à ${worst} dégâts par coup.`),
    line(`Tu gagnes en ${plural(blowsToWin, 'coup réussi', 'coups réussis')}, tu meurs ${atBlow(blowsToDie)}.`),
    !yields && line('Tu ne pourras pas te rendre.'),
    h('span', { class: 'branch' }, h('span', { class: 'branch-name' }, 'Victoire'), changeList(content, prize.changes, { notes: prize.notes })),
  ];
}

// The same fight, begun well or badly.
export function openingWords({ vigor, max, momentum }) {
  if (vigor < max) return `Combat, l'ennemi commence à ${vigor} de vigueur sur ${max}`;
  return momentum < 0 ? `Combat, −${-momentum} % à ton premier coup` : 'Combat';
}

// ---------------------------------------------------------------- the round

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
      gauge(view.vigor, view.max, 'is-foe'),
      view.plea && h('p', { class: 'foe-blow' }, view.plea),
      view.blow && h('p', { class: 'foe-blow' }, view.blow.text),
      view.blow && h('p', {}, view.blow.changes.length
        ? ["Si le coup te touche : ", changeList(content, view.blow.changes)]
        : h('span', { class: 'is-good' }, "Pas d'attaque à ce tour : c'est le moment de frapper.")),
      view.next && h('p', { class: 'foe-next' }, 'Au tour suivant : ', view.next.text)),
    view.momentum < 0 && h('p', { class: 'fight-tip is-bad' }, `Tu as mal commencé : −${-view.momentum} % pour frapper ou feinter à ce tour.`),
    h('ul', { class: view.plea ? 'choice-list' : 'choice-list fight-grid' }, options.map(choiceButton)),
    view.refusal && !view.plea && h('p', { class: 'fight-tip' }, `Tu ne peux pas te rendre. ${view.refusal}`),
  ];
}

// "Victoire en 4 tours"
export function fightVerdict({ kind, rounds }) {
  const words = { won: ['Victoire', 'is-good'], calmed: ['Victoire', 'is-good'], fled: ['Fuite', 'is-bad'], yielded: ['Reddition', 'is-bad'], lost: ['Défaite', 'is-bad'] }[kind];
  return words && [`${words[0]} en ${plural(rounds, 'tour')}`, words[1]];
}

// ---------------------------------------------------------------- gear

const bonusWords = (bonus = {}) => Object.entries(bonus).map(([way, value]) => `${value > 0 ? '+' : '−'}${Math.abs(value)} % pour ${WAYS[way]}`);

function rules(item) {
  return [
    item.damage && `${item.damage} dégâts`,
    item.versus && `${item.damage + item.versus.dead} contre les morts`,
    item.protect && `−${plural(item.protect, 'dégât')} par coup reçu`,
    ...bonusWords(item.bonus),
  ].filter(Boolean).join(', ');
}

function history({ kills, bearers }) {
  const parts = [];
  if (bearers.length > 1) parts.push(`Avant toi : ${bearers.slice(0, -1).join(', puis ')}.`);
  if (kills) parts.push(`Ennemis tués : ${kills}.`);
  return parts.join(' ');
}

export function gearPanel(life, content) {
  const weapon = weaponOf(life, content);
  const armour = armourOf(life, content);
  const told = life.gear.weapon && history(life.gear.weapon);
  return h('div', { class: 'gear' },
    h('h3', {}, 'Équipement'),
    h('p', {}, h('strong', {}, `${weapon.name}. `), `${rules(weapon)}.`),
    told && small(told),
    h('p', {}, armour ? [h('strong', {}, `${armour.name}. `), `${rules(armour)}.`] : "Tu n'as pas d'armure."),
    small('Ta force ajoute 1 dégât tous les 10 points.'));
}

// What the heir will find in the house.
export function gearLeft(life, content) {
  const left = [life.gear.weapon && weaponOf(life, content), armourOf(life, content)].filter(Boolean).map((item) => lower(item.name));
  return left.length > 0 && h('p', {}, `Qui te succède recevra aussi : ${left.join(', ')}.`);
}

export function smithShop(life, content, onBuy) {
  const offers = smithOffers(life, content);
  if (!offers.length) return null;
  const weapon = weaponOf(life, content);
  const armour = armourOf(life, content);
  return h('section', { class: 'smith' },
    h('h3', {}, 'Chez le forgeron'),
    small(`Acheter ne prend pas l'année. Tu te bats avec : ${lower(weapon.name)} (${rules(weapon)})${armour ? `, ${lower(armour.name)} (${rules(armour)})` : ', sans armure'}.`),
    h('ul', { class: 'action-grid' }, offers.map(({ item, owned, old, takenBack, cost, enabled }) =>
      h('li', {}, h('button', { class: 'choice', disabled: !enabled, onclick: () => onBuy(item.id) },
        h('span', { class: 'choice-name' }, item.name),
        line(rules(item)),
        h('span', { class: owned ? 'choice-note' : 'price' }, owned ? 'Tu as déjà la même' : cost ? `${cost}\u00a0or` : 'Échange gratuit'),
        !owned && takenBack > 0 && line(`Il reprend : ${lower(old.name)}`))))));
}

