// Everything that shows fights and gear: the foe, the round, the smith, what one carries.

import { currentEvent, fightOptions, tell } from '../engine/life.js';
import { fightView } from '../engine/combat.js';
import { armourOf, smithOffers, weaponOf } from '../engine/gear.js';
import { changeList, h } from './dom.js';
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

// Over the picture: who fights, and what each side has left.
export function createPlates() {
  const plate = (className, unit) => {
    const name = h('b', {});
    const value = h('span', { class: 'plate-value' });
    const fill = h('span', { class: 'blocks-fill' });
    const state = { left: 0, max: 1 };
    const set = (left, max = state.max) => {
      Object.assign(state, { left: Math.max(0, left), max });
      value.replaceChildren(h('span', { class: 'unseen' }, `, ${unit} `), String(state.left));
      fill.style.setProperty('--share', `${(100 * state.left) / max}%`);
    };
    return {
      element: h('div', { class: `plate ${className}` }, h('p', {}, name, value), h('span', { class: 'blocks', 'aria-hidden': 'true' }, fill)),
      show(text, left, max) {
        name.textContent = text;
        set(left, max);
      },
      lose: (harm) => set(state.left - harm),
    };
  };
  const you = plate('is-you', 'santé');
  const foe = plate('is-foe', 'vigueur');
  return {
    element: h('div', { class: 'plates' }, you.element, foe.element),
    show(life, view) {
      you.show(life.character.name.split(' ')[0], life.stats.health, 100);
      foe.show(view.name, view.vigor, view.max);
    },
    lose: (side, harm) => (side === 'you' ? you : foe).lose(harm),
  };
}

export const viewFight = (life, content) => fightView(life, content, currentEvent(life, content), tell);

export function fightStory(life, content, { choiceButton }) {
  const view = viewFight(life, content);
  const { lines, changes, notes } = life.fight;
  const options = fightOptions(life, content);
  return [
    h('h2', { class: 'unseen' }, tell(life, content, currentEvent(life, content).title)),
    h('div', { class: 'fight-told', role: 'status' }, lines.map((text) => h('p', {}, text)),
      (changes.length > 0 || notes.length > 0) && changeList(content, changes, { notes })),
    h('div', { class: view.blow?.changes.length ? 'threat' : 'threat is-calm' },
      view.plea && h('p', { class: 'foe-blow' }, view.plea),
      view.blow && h('p', { class: 'foe-blow' }, view.blow.text),
      view.blow && h('p', { class: 'foe-harm' }, view.blow.changes.length
        ? ['Si le coup te touche : ', changeList(content, view.blow.changes)]
        : h('span', { class: 'is-good' }, "Pas d'attaque à ce tour : c'est le moment de frapper.")),
      view.blow && prizeLine(content, options),
      view.next && h('p', { class: 'foe-next' }, 'Au tour suivant : ', view.next.text)),
    view.momentum < 0 && h('p', { class: 'fight-tip is-bad' }, `Mauvais départ : −${-view.momentum} % pour frapper ou feinter.`),
    h('ul', { class: view.plea ? 'choice-list' : 'choice-list fight-grid' }, options.map(choiceButton)),
    view.refusal && !view.plea && h('p', { class: 'fight-tip fight-refusal' }, `Tu ne peux pas te rendre. ${view.refusal}`),
  ];
}

// What the picture has to show of a round: `option` is what was chosen, `next` the life after it.
export function roundOf(life, option, next) {
  const success = !option.check || next.roll.drawn < option.check.chance;
  const { changes, notes, ending } = option.branches.find(({ kind }) => kind === (option.check ? (success ? 'success' : 'failure') : 'certain'));
  const lost = changes.find(({ stat }) => stat === 'health')?.delta ?? 0;
  return {
    way: option.way,
    success,
    ending,
    dealt: Math.abs(notes.find(({ text }) => text === 'Ennemi')?.delta ?? 0),
    // Past the end of a fight, health changes for other reasons than blows.
    harm: ending === null || ending === 'lost' ? Math.max(0, -lost) : 0,
    move: life.fight.moves[0],
  };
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
