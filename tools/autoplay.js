// Plays whole lives without a page. Used by the balance report and by the tests.

import {
  chooseAction, chooseInFight, chooseJob, chooseOption, createLife, currentEvent, fightOptions, listActions, listChoices, openDeals, openShop,
  previewAction, previewJourney, previewUpkeep, proceed, startJourney, succeed,
} from '../js/engine/life.js';
import { birthChanceWith, household } from '../js/engine/family.js';
import { buyGear, smithOffers } from '../js/engine/gear.js';
import { listJobs } from '../js/engine/jobs.js';
import { shopOffer } from '../js/engine/trade.js';
import { heirsOf, heirStats } from '../js/engine/lineage.js';

const pickFrom = (list, random) => list[Math.floor(random() * list.length)];

export function randomCharacter(content, random) {
  const gender = pickFrom(['male', 'female'], random);
  return {
    name: pickFrom(content.names[gender], random),
    gender,
    race: pickFrom(content.races, random).id,
    origin: pickFrom(content.origins.filter((origin) => !origin.heirOnly), random).id,
    quality: pickFrom(content.qualities, random).id,
    flaw: pickFrom(content.flaws, random).id,
  };
}

const WORTH = { health: 1, sanity: 0.5, corruption: -0.8, reputation: 0.3, gold: 0.7, strength: 0.6, cunning: 0.6, will: 0.6 };

// A careful person does not trade a relative for a few coins.
const familyWorth = (notes) => notes.reduce((total, { delta, good }) => total + (delta ?? (good ? 20 : -120)) * 0.4, 0);

function branchValue(branch, life) {
  const worth = { ...WORTH, health: life.stats.health < 35 ? 2.5 : 1, sanity: life.stats.sanity < 25 ? 1.5 : 0.5 };
  const sum = branch.changes.reduce((total, { stat, delta }) => total + delta * worth[stat], 0);
  return branch.fatal ? -400 : sum + familyWorth(branch.notes) + (branch.foe ? fightWorth(branch.foe, life) : 0);
}

// Is this fight worth it? A guess, from what the game says before it starts.
function fightWorth({ blowsToWin, worst, prize }, life) {
  const cost = blowsToWin * worst * 0.8;
  return cost > life.stats.health * 0.7 ? -150 : prize.changes.reduce((sum, { stat, delta }) => sum + delta * WORTH[stat], 0) - cost;
}

// One round, played with common sense: wound the foe, stay alive, leave in time.
function roundValue({ check, branches }, life) {
  const valueOf = ({ changes, notes, ending, fatal }) => {
    if (fatal) return -400;
    const health = changes.find(({ stat }) => stat === 'health')?.delta ?? 0;
    const wound = notes.filter(({ delta }) => delta < 0).reduce((sum, { delta }) => sum - delta, 0);
    const end = { won: 40, calmed: 60, fled: -45, yielded: -50 }[ending] ?? 0;
    const ready = notes.some(({ text, delta }) => delta === null && text.startsWith('Prochain')) ? 9 : 0;
    return end + health + 2.3 * wound + ready;
  };
  if (!check) return valueOf(branches[0]);
  const p = check.chance / 100;
  return p * valueOf(branches[0]) + (1 - p) * valueOf(branches[1]);
}

function fightWell(life, options, random) {
  if (life.fight.stage === 'mercy') return pickFrom(options, random);
  return best(options, (option) => roundValue(option, life));
}

// A better weapon or armour, as long as there is enough left to eat.
function buyWell(life, content) {
  const offer = smithOffers(life, content)
    .filter(({ enabled, item, old, cost }) => enabled && item.price > (old?.price ?? 0) && life.stats.gold - cost >= 8)
    .sort((a, b) => b.item.price - a.item.price)[0];
  return offer?.item.id ?? null;
}

// Any trade one is fit for, and the fields when nothing better comes.
function findJob(life, content, random) {
  if (life.job) return null;
  const open = listJobs(life, content).filter(({ enabled }) => enabled);
  const chosen = open.filter(({ job }) => job.needs || life.age >= 18);
  return chosen.length ? pickFrom(chosen, random).job.id : null;
}

// What a journey should bring, when half of the goods are saved from most troubles.
const journeyWorth = ({ sale, cost, safe }) => sale * (safe + 0.5 * (100 - safe)) / 100 - cost;

function bestJourney(life, content, share = 0.5) {
  const offers = openDeals(life, content)
    .filter((offer) => offer.enabled && offer.cost <= life.stats.gold * share && !previewJourney(life, content, offer).fatal);
  return offers.length ? best(offers, journeyWorth) : null;
}

function optionValue(option, life) {
  if (!option.check) return branchValue(option.branches[0], life);
  const p = option.check.chance / 100;
  return p * branchValue(option.branches[0], life) + (1 - p) * branchValue(option.branches[1], life);
}

const best = (list, valueOf) => list.reduce((a, b) => (valueOf(b) > valueOf(a) ? b : a));

// Three ways to play: fully at random; reading every number; or looking after
// oneself but picking event choices out of curiosity, which is closest to a person.
export const players = {
  random: {
    action: (life, content, random) => pickFrom(listActions(life, content), random).id,
    option: (life, options, random) => pickFrom(options, random),
    fight: (life, options, random) => pickFrom(options, random),
    buy: (life, content, random) => (random() < 0.2 ? pickFrom(smithOffers(life, content).filter((offer) => offer.enabled), random)?.item.id : null),
    job: (life, content, random) => (random() < 0.1 ? pickFrom(listJobs(life, content).filter(({ enabled }) => enabled), random)?.job.id : null),
    shop: (life, content, random) => random() < 0.5,
    journey: (life, content, random) => (random() < 0.15 ? pickFrom(openDeals(life, content).filter(({ enabled }) => enabled), random)?.deal.id : null),
    heir: (heirs, random) => pickFrom(heirs, random),
  },
  careful: {
    action(life, content, random) {
      const { stats } = life;
      const can = (id) => !previewAction(life, content, listActions(life, content).find((a) => a.id === id)).fatal;
      const drain = previewUpkeep(life, content).changes.find((c) => c.stat === 'health')?.delta ?? 0;
      if (stats.gold < 4 && can('work')) return 'work';
      if (stats.health + drain < 30) return 'rest';
      if (stats.sanity < 20) return stats.gold > 8 ? 'tavern' : 'pray';
      const kin = household(life);
      if (life.age >= 19 && life.age < 40 && !life.family.spouse) return 'match';
      if (kin.some((person) => person.bond < 32)) return 'kin';
      if (life.gear.weapon && life.age >= content.combat.minAge && stats.health > 55 && random() < 0.15) return 'hunt';
      if (stats.gold < 16) return 'work';
      return pickFrom(['train', 'study', 'pray', 'work'], random);
    },
    option(life, options, random, content) {
      const suitors = options.filter((option) => option.person && option.branches[0].kind === 'certain');
      if (suitors.length > 1) return best(suitors, ({ person }) => birthChanceWith(life, content, person) + person.bond / 5 + person.dowry);
      return best(options, (option) => optionValue(option, life));
    },
    fight: fightWell,
    buy: buyWell,
    job: findJob,
    shop: (life, content) => life.stats.gold - shopOffer(life, content).next.price >= 12,
    journey(life, content, random) {
      const { health, sanity } = life.stats;
      const offer = health > 50 && sanity > 30 && random() < 0.3 ? bestJourney(life, content) : null;
      return offer && journeyWorth(offer) > 8 ? offer.deal.id : null;
    },
    heir: (heirs, random, statsOf) => best(heirs, (heir) => (heir.state === 'home' ? 30 : 0) - Math.abs(heir.age - 22) + statsOf(heir).gold),
  },
};

players.curious = { ...players.careful, option: players.random.option };

// Two people who only want gold: they show whether the rules let anyone get rich too fast.
const greedy = (earn) => ({
  ...players.careful,
  action(life, content, random) {
    const wanted = players.careful.action(life, content, random);
    return ['train', 'study', 'pray', 'hunt'].includes(wanted) ? 'work' : wanted;
  },
  journey(life, content, random) {
    if (earn === 'work' || ['match', 'kin', 'rest', 'tavern'].includes(players.careful.action(life, content, random))) return null;
    return bestJourney(life, content, 0.8)?.deal.id;
  },
});
players.worker = greedy('work');
players.merchant = greedy('trade');

// What one does in the village before the year begins.
function shopAround(before, content, player, random) {
  let life = before;
  const job = player.job(life, content, random);
  if (job) life = chooseJob(life, content, job);
  const wanted = life.age >= content.combat.minAge ? player.buy(life, content, random) : null;
  if (wanted) life = buyGear(life, content, wanted);
  if (shopOffer(life, content).enabled && player.shop(life, content, random)) life = openShop(life, content);
  return life;
}

export function playLife(content, { player = players.random, random = Math.random, character, start, onStep } = {}) {
  let life = start ?? createLife(content, character ?? randomCharacter(content, random), Math.floor(random() * 2 ** 32));
  for (let step = 0; life.phase !== 'dead'; step += 1) {
    if (step > 2000) throw new Error('This life never ends');
    onStep?.(life);
    const before = life;
    if (life.phase === 'actions') {
      life = shopAround(life, content, player, random);
      const journey = player.journey(life, content, random);
      life = journey ? startJourney(life, content, journey) : chooseAction(life, content, player.action(life, content, random));
    } else if (life.phase === 'event') {
      const options = listChoices(life, content, currentEvent(life, content))
        .filter((option) => option.enabled && (life.current.seized === null || life.current.seized === option.index));
      life = chooseOption(life, content, player.option(life, options, random, content).index);
    } else if (life.phase === 'fight') {
      const options = fightOptions(life, content);
      life = chooseInFight(life, content, player.fight(life, options, random).index);
    } else {
      life = proceed(life, content);
    }
    if (life === before) throw new Error(`Stuck in phase ${life.phase}`);
  }
  onStep?.(life);
  return life;
}

// A whole lineage: life after life until nobody is left. Returns every finished life.
export function playLineage(content, { maxGenerations = 40, ...options } = {}) {
  const { player = players.random, random = Math.random } = options;
  const lives = [playLife(content, options)];
  while (lives.length < maxGenerations) {
    const dead = lives.at(-1);
    const heirs = heirsOf(dead);
    if (!heirs.length) break;
    const heir = player.heir(heirs, random, (person) => heirStats(dead, content, person));
    lives.push(playLife(content, { ...options, start: succeed(dead, content, heir.id) }));
  }
  return lives;
}
