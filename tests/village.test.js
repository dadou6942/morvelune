// What one does in the village: a trade, a journey, a shop.

import test from 'node:test';
import assert from 'node:assert/strict';
import { adult, content, inEvent, withFamily } from './helpers.js';
import {
  chooseAction, chooseJob, chooseOption, currentEvent, listActions, listChoices, openDeals, openShop, previewAction, previewJourney, previewUpkeep,
  proceed, startJourney, succeed,
} from '../js/engine/life.js';
import { examDue, jobOf, listJobs, yearsLeft } from '../js/engine/jobs.js';
import { shopIncome, shopOffer } from '../js/engine/trade.js';
import { passFamilyYear } from '../js/engine/family.js';
import { smithOffers } from '../js/engine/gear.js';
import { strikePower } from '../js/engine/combat.js';
import { parseSave, serializeLife } from '../js/engine/save.js';

const rich = (overrides = {}, seed = 1) => {
  const life = adult(overrides, seed);
  Object.assign(life.stats, { gold: 90, strength: 50, cunning: 50, will: 50 });
  return life;
};
const working = (id, { grade = 0, years = 0, seed = 1 } = {}) => ({ ...rich({}, seed), job: { id, grade, years } });
const work = (life) => listActions(life, content).find((action) => action.id === 'work');
const deltaOf = (changes, stat) => changes.find((change) => change.stat === stat)?.delta ?? 0;

test('without a trade, working stays what it was', () => {
  assert.deepEqual(work(rich()), content.actions.find((action) => action.id === 'work'));
});

test('a trade asks for a talent, and becomes the work of every year', () => {
  const weak = rich();
  weak.stats.strength = 20;
  assert.equal(listJobs(weak, content).find(({ job }) => job.id === 'smith').enabled, false);
  assert.equal(chooseJob(weak, content, 'smith'), weak);
  assert.ok(listJobs(weak, content).find(({ job }) => job.id === 'farmer').enabled, 'someone always hires');

  const life = chooseJob(rich(), content, 'smith');
  assert.deepEqual(life.job, { id: 'smith', grade: 0, years: 0 });
  assert.equal(work(life).name, jobOf(life, content).work);
  assert.equal(deltaOf(previewAction(life, content, work(life)).changes, 'gold'), jobOf(life, content).grades[0].effects.gold);
  assert.equal(life.age, 20, 'being hired takes no time');
  assert.equal(chooseJob(life, content, 'smith'), life);
});

test('a school or a birth in the trade saves a year', () => {
  assert.equal(chooseJob(rich({ school: 'arms' }), content, 'smith').job.years, 1);
  assert.equal(chooseJob(rich({ origin: 'gravedigger' }), content, 'gravedigger').job.years, 1);
});

test('enough years of work bring an exam, and success a better grade', () => {
  let life = working('smith', { years: 1 });
  assert.equal(yearsLeft(life, content), 2);
  assert.ok(!work(life).opens);
  life = working('smith', { years: 2 });
  assert.ok(examDue(life, content) && work(life).opens === 'exam');
  const exam = chooseAction(life, content, 'work');
  const event = content.events.find(({ id }) => id === exam.current.eventId);
  assert.deepEqual([event.stage, event.requires.job], ['exam', { id: 'smith', grade: 0 }]);
  const promoted = chooseOption(exam, content, event.choices.findIndex((choice) => choice.needsGold));
  assert.deepEqual(promoted.job, { id: 'smith', grade: 1, years: 0 });
  assert.ok(promoted.result.notes.some(({ text }) => /compagnon/.test(text)));
});

test('a failed exam comes back after one more year of work', () => {
  for (const [grade, years] of [[0, 3], [1, 5]]) {
    const event = content.events.find(({ stage, requires }) => stage === 'exam' && requires.job.id === 'scribe' && requires.job.grade === grade);
    let life = working('scribe', { grade, years });
    for (let seed = 1; ; seed += 1) {
      const after = chooseOption(inEvent({ ...life, rng: seed }, event.id), content, 0);
      if (after.result.kind === 'failure') { life = after; break; }
    }
    assert.equal(life.job.grade, grade);
    assert.equal(examDue(life, content), false);
    assert.equal(examDue({ ...life, job: { ...life.job, years: life.job.years + 1 } }, content), true);
  }
});

test('the last grade has no exam, and another trade starts from the bottom', () => {
  const life = working('healer', { grade: 2, years: 30 });
  assert.equal(yearsLeft(life, content), null);
  assert.ok(!work(life).opens);
  assert.deepEqual(chooseJob(life, content, 'soldier').job, { id: 'soldier', grade: 0, years: 0 });
});

test('every trade helps outside of work', () => {
  const plain = rich();
  const poor = (job) => { const life = { ...rich(), job }; life.stats.gold = 0; return previewUpkeep(life, content).hungry; };
  assert.ok(poor(null) && !poor({ id: 'farmer', grade: 0, years: 0 }), 'a farmer eats');

  const priceOf = (life) => Object.fromEntries(smithOffers(life, content).map(({ item, price }) => [item.id, price]));
  const [full, cheap] = [priceOf(plain), priceOf(working('smith'))];
  for (const id of Object.keys(full)) assert.equal(cheap[id], Math.round(full[id] * 0.75), id);

  const dead = content.foes.find((foe) => foe.kind === 'dead');
  const beast = content.foes.find((foe) => foe.kind === 'beast');
  assert.equal(strikePower(working('gravedigger'), content, dead) - strikePower(plain, content, dead), 4);
  assert.equal(strikePower(working('gravedigger'), content, beast), strikePower(plain, content, beast));
  assert.equal(openDeals(working('scribe'), content).length, openDeals(plain, content).length + 1);
});

test('relatives of a healer die half as often', () => {
  const deaths = (job) => {
    let dead = 0;
    for (let seed = 1; seed <= 500; seed += 1) {
      const life = { ...withFamily(rich({}, seed * 31), [4, 6, 9]), job };
      life.family.siblings = [];
      life.family.people.forEach((person) => { person.age = 70; });
      passFamilyYear(life, content);
      dead += life.family.people.filter((person) => person.state === 'dead').length;
    }
    return dead;
  };
  const [without, withHealer] = [deaths(null), deaths({ id: 'healer', grade: 0, years: 0 })];
  assert.ok(withHealer / without > 0.35 && withHealer / without < 0.65, `${withHealer} / ${without}`);
});

test('the market keeps its goods all year, and changes them the next', () => {
  const life = rich();
  const names = (person) => openDeals(person, content).map(({ deal, sale, road }) => [deal.id, sale, road.id]);
  assert.deepEqual(names(life), names({ ...life, rng: 99 }));
  const years = new Set(Array.from({ length: 12 }, (_, i) => names({ ...life, age: 20 + i }).join()));
  assert.ok(years.size > 8, String(years.size));
  assert.equal(openDeals({ ...life, age: 15 }, content).length, 0);
});

test('one only leaves with enough left for bread', () => {
  const life = rich();
  life.stats.gold = Math.min(...openDeals(life, content).map(({ needs }) => needs)) - 1;
  const offers = openDeals(life, content);
  assert.ok(offers.every(({ enabled, missing }) => !enabled && missing > 0));
  assert.equal(startJourney(life, content, offers[0].deal.id), life);
});

test('a journey takes the year, and what is announced is what happens', () => {
  let [arrived, troubled, met] = [0, 0, 0];
  let expected = 0;
  for (let seed = 1; seed <= 900; seed += 1) {
    const life = rich({}, seed * 7919);
    const offer = openDeals(life, content)[seed % 3];
    const { leaving, arriving } = previewJourney(life, content, offer);
    const after = startJourney(life, content, offer.deal.id);
    expected += offer.safe / 100;
    const upkeep = previewUpkeep(life, content).changes;
    if (currentEvent(after, content)?.stage === 'town') {
      met += 1;
      assert.equal(after.journey, null);
      assert.equal(after.stats.gold, 90 - offer.cost + offer.sale + deltaOf(upkeep, 'gold'), 'the goods are sold first');
      assert.equal(deltaOf(after.current.prelude.changes, 'gold'), after.stats.gold - 90);
    } else if (after.phase === 'event') {
      troubled += 1;
      assert.equal(after.current.eventId, offer.road.id);
      assert.equal(after.journey.sale, offer.sale);
      assert.equal(after.stats.gold, 90 + deltaOf(leaving, 'gold') + deltaOf(upkeep, 'gold'));
      const done = chooseOption(after, content, listChoices(after, content, offer.road).find((option) => !option.branches[0].foe).index);
      assert.equal(done.journey, null);
    } else {
      arrived += 1;
      assert.equal(after.result.kind, 'arrived');
      assert.deepEqual(after.result.changes, arriving);
      assert.equal(after.result.check.chance, offer.safe);
      assert.equal(after.stats.gold, 90 - offer.cost + offer.sale + deltaOf(upkeep, 'gold'));
      assert.equal(proceed(after, content).age, life.age + 1);
    }
  }
  assert.ok(Math.abs(met / (met + arrived) - content.trade.journeys.townChance) < 0.08, `${met} people met in town`);
  assert.ok(Math.abs(arrived + met - expected) < 45, `${arrived + met} arrived, ${Math.round(expected)} announced, ${troubled} in trouble`);
});

test('losing half of the goods, or all of them, is said and counted', () => {
  const life = { ...inEvent(rich(), 'snow_pass'), journey: { id: 'salt', sale: 21 } };
  const gold = (index) => chooseOption(life, content, index);
  assert.equal(gold(1).stats.gold, 90 + 11);
  assert.ok(gold(1).result.notes.some(({ text }) => /une partie de la marchandise/.test(text)));
  assert.equal(gold(2).stats.gold, 90);
  assert.ok(gold(2).result.notes.some(({ text }) => /toute la marchandise/.test(text)));
});

test('a shop grows, pays every year, and stays in the family', () => {
  let life = withFamily(rich(), [20]);
  life.stats.gold = 500;
  const before = deltaOf(previewUpkeep({ ...life, stats: { ...life.stats, gold: 90 } }, content).changes, 'gold');
  for (const { price, income } of content.trade.shop) {
    const { gold } = life.stats;
    life = openShop(life, content);
    assert.equal(life.stats.gold, gold - price);
    assert.equal(shopIncome(life, content), income);
  }
  assert.equal(openShop(life, content), life);
  assert.equal(shopOffer(life, content).next, null);
  assert.equal(life.shop.founder, 'Aldric');
  const after = deltaOf(previewUpkeep({ ...life, stats: { ...life.stats, gold: 90 } }, content).changes, 'gold');
  assert.equal(after - before, content.trade.shop.at(-1).income);

  life.job = { id: 'smith', grade: 2, years: 4 };
  const heir = succeed({ ...life, phase: 'dead', death: { epitaph: 'Mort.', pallor: false } }, content, life.family.people[0].id);
  assert.deepEqual(heir.shop, { level: 3, founder: 'Aldric' });
  assert.equal(heir.job, null);
  assert.deepEqual(heir.lineage.ancestors.at(-1).job, { id: 'smith', grade: 2, years: 4 });
});

test('a fire takes one level, and the last one takes the shop', () => {
  const event = content.events.find(({ id }) => id === 'shop_fire');
  const burnt = (level) => {
    for (let seed = 1; ; seed += 1) {
      const life = { ...rich({}, seed), shop: { level, founder: 'Aldric' } };
      const after = chooseOption(inEvent(life, event.id), content, 1);
      if (after.result.kind === 'failure') return after;
    }
  };
  assert.deepEqual(burnt(3).shop, { level: 2, founder: 'Aldric' });
  assert.equal(burnt(1).shop, null);
});

test('the bailiff only taxes the rich', () => {
  const taxOf = (gold) => { const life = rich(); life.stats.gold = gold; return previewUpkeep(life, content).tax; };
  assert.deepEqual([taxOf(0), taxOf(100), taxOf(300) > 20], [0, 0, true]);
});

test('trades, shops and journeys survive a save, and doctored ones are refused', () => {
  const life = {
    ...inEvent(working('soldier', { grade: 1, years: 2 }), 'snow_pass'), shop: { level: 2, founder: 'Aldric' }, journey: { id: 'salt', sale: 21 },
  };
  const parse = (change) => {
    const data = JSON.parse(serializeLife(life));
    change(data.life);
    return parseSave(JSON.stringify(data), content);
  };
  assert.deepEqual(parse(() => {}).life, life);
  const changes = [
    (l) => { l.job.id = 'king'; },
    (l) => { l.job.grade = 3; },
    (l) => { l.job.years = -1; },
    (l) => { delete l.job; },
    (l) => { l.shop.level = 9; },
    (l) => { l.shop.founder = { html: '<b>' }; },
    (l) => { l.journey.id = 'moon'; },
    (l) => { l.journey.sale = 1e9; },
    (l) => { l.journey = null; },
  ];
  for (const change of changes) assert.equal(parse(change).error, 'invalid', String(change));
});
