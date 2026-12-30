// Buying and selling: journeys, which take the year and may go wrong, and the shop,
// which pays every year and stays in the family.
//
//   life.journey: { id, sale } | null, while the road is not over
//   life.shop: { level, founder } | null

import { applyEffects, clamp, effectiveStat } from './stats.js';
import { pick } from './rng.js';
import { perkOf } from './jobs.js';
import { yearLuck } from './gear.js';

const byId = (list, id) => list.find((item) => item.id === id);
const note = (text, good) => ({ text, delta: null, good });

// ---------------------------------------------------------------- the market

function drawDeals(life, content) {
  const luck = yearLuck(life, 7);
  const { deals, prices } = content.trade;
  const drawn = [];
  const extra = perkOf(life, content).deals ?? 0;
  for (const size of ['small', 'middle', 'large', ...['middle', 'large'].slice(0, extra)]) {
    const deal = pick(luck, deals.filter((item) => item.size === size && !drawn.some((other) => other.deal === item)));
    drawn.push({
      deal,
      sale: Math.round(deal.sale * pick(luck, prices)),
      road: byId(content.events, pick(luck, deal.roads)),
    });
  }
  return drawn;
}

// This year's goods. The price is known before leaving, and so is what may go wrong:
// `road` is the event that waits for those who are not lucky.
export function listDeals(life, content, breadCost = 0) {
  const { minAge, cunning, safest, riskiest } = content.trade.journeys;
  if (life.phase !== 'actions' || life.age < minAge) return [];
  const talent = Math.round((effectiveStat(life, content, 'cunning') - cunning.from) * cunning.share);
  return drawDeals(life, content).map(({ deal, sale, road }) => {
    const needs = deal.cost + Math.max(0, breadCost);
    return {
      deal,
      road,
      cost: deal.cost,
      sale,
      safe: clamp(deal.safe + talent, riskiest, safest),
      needs,
      missing: Math.max(0, needs - life.stats.gold),
      enabled: life.stats.gold >= needs,
    };
  });
}

// What reaches the market in the end: all of it, half, or nothing.
export function sellCargo(life, content, share) {
  const changes = applyEffects(life, content, { gold: Math.round(life.journey.sale * share) });
  const notes = share === 1 ? [] : [note(share ? 'Tu perds une partie de la marchandise' : 'Tu perds toute la marchandise', false)];
  return { changes, notes };
}

// ---------------------------------------------------------------- the shop

export const shopLevel = (life, content) => content.trade.shop[(life.shop?.level ?? 0) - 1] ?? null;
export const shopIncome = (life, content) => shopLevel(life, content)?.income ?? 0;

export function shopOffer(life, content) {
  const next = content.trade.shop[life.shop?.level ?? 0] ?? null;
  return {
    current: shopLevel(life, content),
    next,
    missing: next ? Math.max(0, next.price - life.stats.gold) : 0,
    enabled: life.phase === 'actions' && Boolean(next) && life.stats.gold >= next.price,
  };
}

export function buyShop(previous, content, tell) {
  const { next, enabled } = shopOffer(previous, content);
  if (!enabled) return previous;
  const life = structuredClone(previous);
  life.stats.gold -= next.price;
  life.shop = { founder: life.character.name.split(' ')[0], ...life.shop, level: (life.shop?.level ?? 0) + 1 };
  life.log.push({ age: life.age, title: null, text: tell(life, content, next.bought) });
  return life;
}

// Fire, thieves and the bailiff take one level at a time.
export function damageShop(life, content) {
  const level = life.shop.level - 1;
  life.shop = level ? { ...life.shop, level } : null;
  return note(level ? `Ta boutique redevient : ${shopLevel(life, content).name.toLowerCase()}` : 'Tu perds ta boutique', false);
}

