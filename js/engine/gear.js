// Weapons and armours: what they change in a fight, where they come from,
// and the memory a weapon keeps of the hands that held it.
//
//   gear: { weapon: { id, kills, bearers } | null, armour: { id } | null }

import { pick } from './rng.js';
import { perkOf } from './jobs.js';

const byId = (list, id) => list.find((item) => item.id === id);
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);

export const newGear = () => ({ weapon: null, armour: null });

// Bare hands are a weapon like any other, except that nobody can take them away.
export function weaponOf(life, content) {
  return byId(content.weapons, life.gear.weapon?.id) ?? content.weapons.find((weapon) => weapon.bare);
}

export function armourOf(life, content) {
  return byId(content.armours, life.gear.armour?.id) ?? null;
}

const slotOf = (content, id) => (byId(content.weapons, id) ? 'weapon' : 'armour');

function itemIn(life, content, slot) {
  return byId(slot === 'weapon' ? content.weapons : content.armours, life.gear[slot]?.id) ?? null;
}

// What the gear adds to the chance of one way of fighting.
export function gearBonus(life, content, way) {
  return [weaponOf(life, content), armourOf(life, content)].reduce((sum, item) => sum + (item?.bonus?.[way] ?? 0), 0);
}

const firstName = (character) => character.name.split(' ')[0];

// Takes the thing in hand, and says so.
export function equip(life, content, id) {
  const slot = slotOf(content, id);
  const before = itemIn(life, content, slot);
  life.gear[slot] = slot === 'weapon' ? { id, kills: 0, bearers: [firstName(life.character)] } : { id };
  const { name } = byId(content[slot === 'weapon' ? 'weapons' : 'armours'], id);
  return { text: before ? `${name}, à la place de : ${lower(before.name)}` : name, delta: null, good: true };
}

export function loseWeapon(life, content) {
  const { name } = weaponOf(life, content);
  life.gear.weapon = null;
  return { text: `Tu perds : ${lower(name)}`, delta: null, good: false };
}

// Nobody picks up a weapon worth less than their own.
export function isBetterWeapon(life, content, id) {
  return byId(content.weapons, id).price > (weaponOf(life, content).price ?? 0);
}

// ---------------------------------------------------------------- the smith

// The same goods all year long, without spending any of the life's own luck.
export function yearLuck(life, salt = 0) {
  let seed = life.born + life.age + salt;
  for (const letter of life.character.name) seed = (Math.imul(seed, 31) + letter.charCodeAt(0)) >>> 0;
  return { rng: seed };
}

export function smithOffers(life, content) {
  if (life.phase !== 'actions' || life.age < content.combat.minAge) return [];
  const luck = yearLuck(life);
  const { discount = 0 } = perkOf(life, content);
  const goods = (list) => list.filter((item) => item.price && !item.found);
  const first = pick(luck, goods(content.weapons));
  const second = pick(luck, goods(content.weapons).filter((item) => item !== first));
  return [first, second, pick(luck, goods(content.armours))].map((item) => {
    const slot = slotOf(content, item.id);
    const old = itemIn(life, content, slot);
    const takenBack = Math.floor((old?.price ?? 0) * content.combat.tradeIn);
    const price = Math.round(item.price * (1 - discount / 100));
    const cost = Math.max(0, price - takenBack);
    const owned = old === item;
    return { item, slot, old, owned, takenBack, price, cost, enabled: !owned && life.stats.gold >= cost };
  });
}

export function buyGear(previous, content, id) {
  const offer = smithOffers(previous, content).find(({ item }) => item.id === id);
  if (!offer?.enabled) return previous;
  const life = structuredClone(previous);
  life.stats.gold -= offer.cost;
  equip(life, content, id);
  return life;
}

// ---------------------------------------------------------------- from one life to the next

export function inheritGear({ weapon, armour }, heir) {
  return { weapon: weapon && { ...weapon, bearers: [...weapon.bearers, firstName(heir)] }, armour };
}
