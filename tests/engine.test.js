import test from 'node:test';
import assert from 'node:assert/strict';
import { adult, content, inEvent, withFamily } from './helpers.js';
import { nextRandom, tryLuck } from '../js/engine/rng.js';
import { fillText, typeset } from '../js/engine/text.js';
import { applyEffects, chanceOf, effectiveStat, healthCap } from '../js/engine/stats.js';
import {
  chooseAction, chooseOption, currentEvent, listActions, listChoices, previewAction, previewUpkeep, proceed,
} from '../js/engine/life.js';

test('the same seed always gives the same numbers', () => {
  const a = { rng: 42 };
  const b = { rng: 42 };
  const drawn = Array.from({ length: 50 }, () => nextRandom(a));
  assert.deepEqual(drawn, Array.from({ length: 50 }, () => nextRandom(b)));
  assert.ok(drawn.every((n) => n >= 0 && n < 1));
});

test('text follows gender and tokens', () => {
  assert.equal(fillText('{Mort|Morte} à {age} ans', 'male', { age: 3 }), 'Mort à 3 ans');
  assert.equal(fillText('{Mort|Morte}, petit{|e}', 'female'), 'Morte, petite');
  assert.equal(fillText('{child:Un|Une} {child}', 'male', { child: 'Douce' }, { child: 'female' }), 'Une Douce');
  assert.equal(fillText('la chaise {de child}, {que child}', 'male', { child: 'Isabeau' }), "la chaise d'Isabeau, qu'Isabeau");
  assert.equal(fillText('la chaise {de child}', 'male', { child: 'Radegonde' }), 'la chaise de Radegonde');
  assert.equal(fillText('{Guardian} part avec {guardian}.', 'male', { guardian: 'le frère' }), 'Le frère part avec le frère.');
});

test('French spacing cannot break before punctuation', () => {
  assert.equal(typeset("« L'os ? »"), '«\u00a0L’os\u00a0?\u00a0»');
});

test('chance is 50 + stat - difficulty, kept between 5 and 95', () => {
  const life = adult();
  life.stats.strength = 40;
  assert.equal(chanceOf(life, content, { stat: 'strength', difficulty: 30 }), 60);
  assert.equal(chanceOf(life, content, { stat: 'strength', difficulty: 200 }), 5);
  assert.equal(chanceOf(life, content, { stat: 'strength', difficulty: -200 }), 95);
});

test('traits change chances and effects', () => {
  const lucky = adult({ quality: 'lucky' });
  const plain = adult();
  lucky.stats.will = plain.stats.will = 40;
  const check = { stat: 'will', difficulty: 40 };
  assert.equal(chanceOf(lucky, content, check) - chanceOf(plain, content, check), 6);
  const dwarf = adult({ race: 'dwarf' });
  assert.deepEqual(applyEffects(dwarf, content, { corruption: 10 }), [{ stat: 'corruption', delta: 6 }]);
});

test('the Pallor lends strength and takes reputation', () => {
  const life = adult();
  life.stats = { ...life.stats, strength: 30, reputation: 0, corruption: 49 };
  assert.equal(effectiveStat(life, content, 'strength'), 30);
  life.stats.corruption = 50;
  assert.equal(effectiveStat(life, content, 'strength'), 42);
  assert.equal(effectiveStat(life, content, 'reputation'), -15);
});

test('gold never goes below zero and the change says what was really lost', () => {
  const life = adult();
  life.stats.gold = 5;
  assert.deepEqual(applyEffects(life, content, { gold: -12 }), [{ stat: 'gold', delta: -5 }]);
  assert.equal(life.stats.gold, 0);
});

test('health is capped by age', () => {
  assert.equal(healthCap(39, content), 100);
  assert.ok(healthCap(60, content) < healthCap(50, content));
});

test('an old body does not lose health by resting', () => {
  const life = adult();
  life.age = 60;
  life.stats.health = 90;
  assert.deepEqual(applyEffects(life, content, { health: 8 }), []);
  assert.equal(life.stats.health, 90);
});

test('the yearly preview is what the year really does', () => {
  for (const action of listActions(adult(), content)) {
    const life = adult({}, 9);
    const { changes } = previewAction(life, content, action);
    const after = chooseAction(life, content, action.id);
    const total = Object.fromEntries((after.result ?? after.current.prelude).changes.map((c) => [c.stat, c.delta]));
    const copy = structuredClone(life);
    applyEffects(copy, content, action.effects, action);
    const upkeep = previewUpkeep(copy, content).changes;
    for (const { id } of content.stats) {
      const expected = [...changes, ...upkeep].filter((c) => c.stat === id).reduce((sum, c) => sum + c.delta, 0);
      assert.equal(total[id] ?? 0, expected, `${action.id} / ${id}`);
    }
  }
});

// The trade, the shop or the journey an event is about.
const working = ({ stage, requires = {} }) => ({
  job: requires.job ? { id: requires.job.id, grade: requires.job.grade ?? 0, years: 3 } : null,
  shop: requires.shop ? { level: requires.shop, founder: 'Aldric' } : null,
  journey: stage === 'road' ? { id: content.trade.deals[0].id, sale: 21 } : null,
});

// A life in which the event can happen: with the relatives it calls for, or as an heir.
function playable(event, seed) {
  const cast = event.cast ?? {};
  const kin = withFamily(adult({}, seed), [cast.child?.age?.[0] ?? 8]);
  const [child] = kin.family.people;
  const { spouse, siblings } = kin.family;
  for (const [person, spec] of [[spouse, cast.spouse], [child, cast.child], [siblings[0], cast.sibling]]) {
    if (spec?.bond) person.bond = spec.bond.max;
  }
  if (cast.away) child.state = 'away';
  if (cast.grandchild) kin.family.people.push({ ...child, id: 98, parent: child.id });
  if (cast.late) kin.family.late = { ...kin.family.spouse, id: 99 };
  if (event.requires?.family?.married === false || Object.keys(cast).some((role) => role.startsWith('suitor'))) kin.family.spouse = null;
  Object.assign(kin, working(event));
  if (event.requires?.heir) kin.home = { guardian: 'ton oncle', elder: 'ta mère', parent: 'ta mère', parentGender: 'female' };
  return kin;
}

test('choice previews match the real outcome, for every choice of every event', () => {
  for (const event of content.events) {
    for (let seed = 1; seed <= 6; seed += 1) {
      const life = inEvent(playable(event, seed), event.id);
      life.stats.gold = 30;
      for (const option of listChoices(life, content, event)) {
        const after = chooseOption(life, content, option.index);
        if (after.phase === 'fight') {
          assert.ok(option.branches.find((item) => item.kind === after.fight.kind).foe, event.id);
          continue;
        }
        const branch = option.branches.find((item) => item.kind === after.result.kind);
        assert.deepEqual(after.result.changes, branch.changes, `${event.id} / ${option.text}`);
        assert.deepEqual(after.result.notes, branch.notes, `${event.id} / ${option.text}`);
        assert.ok(![...after.result.lines, after.result.title].some((text) => /[{}|]/.test(text)), after.result.lines.join(' '));
        assert.equal(Boolean(after.result.fatal), branch.fatal);
        assert.equal(after.queue.length > 0, branch.sequel);
      }
    }
  }
});

test('announced chances are the real chances', () => {
  const event = content.events.find((item) => item.id === 'new_bell');
  let wins = 0;
  const tries = 4000;
  let chance;
  for (let seed = 0; seed < tries; seed += 1) {
    const life = inEvent(adult({}, seed * 7919), event.id);
    life.stats.strength = 60;
    chance = listChoices(life, content, event)[0].check.chance;
    if (chooseOption(life, content, 0).result.kind === 'success') wins += 1;
  }
  assert.ok(Math.abs((100 * wins) / tries - chance) < 3, `${(100 * wins) / tries} % for ${chance} % announced`);
});

test('a choice you cannot afford is refused', () => {
  const life = inEvent(adult(), 'dust_tax');
  life.stats.gold = 2;
  const option = listChoices(life, content, currentEvent(life, content))[0];
  assert.equal(option.enabled, false);
  assert.equal(option.needsGold, 6);
  assert.equal(chooseOption(life, content, 0), life);
});

test('choices reserved for a race or an origin stay hidden from others', () => {
  const tax = content.events.find((item) => item.id === 'dust_tax');
  assert.equal(listChoices(adult({ race: 'human' }), content, tax).length, 3);
  assert.equal(listChoices(adult({ race: 'orc' }), content, tax).length, 4);
});

test('a seized hand allows only one choice', () => {
  const life = inEvent(adult(), 'new_bell');
  life.current.seized = 1;
  assert.equal(chooseOption(life, content, 0), life);
  assert.equal(chooseOption(life, content, 1).phase, 'outcome');
});

test('without sanity, the hand is sometimes seized', () => {
  let seized = 0;
  let events = 0;
  for (let seed = 0; seed < 300; seed += 1) {
    const life = adult({}, seed);
    life.stats.sanity = 0;
    const after = chooseAction(life, content, 'train');
    if (after.phase !== 'event') continue;
    events += 1;
    if (after.current.seized !== null) seized += 1;
  }
  assert.ok(seized > events * 0.3 && seized < events * 0.7, `${seized} / ${events}`);
});

test('a promised sequel arrives when its year comes', () => {
  let life = inEvent(adult({}, 3), 'moon_shard');
  life = chooseOption(life, content, 0);
  const [{ event, age }] = life.queue;
  assert.equal(event, 'shard_opens');
  assert.ok(age >= 24 && age <= 28);
  life = { ...proceed(life, content), age };
  life.stats = { ...life.stats, health: 90, gold: 50 };
  assert.equal(chooseAction(life, content, 'rest').current.eventId, 'shard_opens');
});

test('starving kills, and says so before the choice', () => {
  const life = adult();
  life.stats = { ...life.stats, health: 5, gold: 0 };
  const action = (id) => content.actions.find((item) => item.id === id);
  assert.equal(previewAction(life, content, action('train')).fatal, true);
  assert.equal(previewAction(life, content, action('rest')).fatal, false);
  const dying = chooseAction(life, content, 'train');
  assert.equal(dying.phase, 'outcome');
  const dead = proceed(dying, content);
  assert.equal(dead.phase, 'dead');
  assert.match(dead.death.epitaph, /faim/);
  assert.equal(proceed(dead, content), dead);
});

test('a full Pallor ends the life', () => {
  const life = inEvent(adult(), 'dust_tax');
  life.stats.corruption = 95;
  const option = listChoices(life, content, currentEvent(life, content))[2];
  assert.equal(option.branches[0].fatal, true);
  const after = chooseOption(life, content, 2);
  assert.equal(after.result.fatal.pallor, true);
});

test('playing never changes the life it was given', () => {
  const life = adult();
  const before = JSON.stringify(life);
  chooseAction(life, content, 'work');
  assert.equal(JSON.stringify(life), before);
});

test('a draw keeps the number drawn, and wins below the chance only', () => {
  const life = { rng: 7 };
  for (let i = 0; i < 500; i += 1) {
    const won = tryLuck(life, 40);
    assert.equal(life.roll.chance, 40);
    assert.ok(life.roll.drawn >= 0 && life.roll.drawn < 100);
    assert.equal(won, life.roll.drawn < 40);
  }
});

test('the cursor always stops on the side of what really happened', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const life = inEvent(adult({}, seed), 'hanged_wood');
    for (const { index, check, enabled } of listChoices(life, content, currentEvent(life, content))) {
      if (!check || !enabled) continue;
      const next = chooseOption(life, content, index);
      assert.equal(next.roll.chance, check.chance);
      if (next.result?.check) assert.equal(next.result.check.drawn, next.roll.drawn);
      if (next.result?.kind) assert.equal(next.result.kind === 'success', next.roll.drawn < check.chance);
    }
  }
});

test('nothing at all never happens two years in a row, and a big event comes at least every third year', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    let life = adult({}, seed);
    let empty = 0;
    let small = 0;
    while (life.phase === 'actions' && life.age < 45) {
      life = { ...life, stats: { ...life.stats, health: 80, gold: 50, corruption: 5, sanity: 60 } };
      const next = chooseAction(life, content, 'rest');
      const event = next.phase === 'event' && currentEvent(next, content);
      empty = event ? 0 : empty + 1;
      small = event && event.stage !== 'scene' ? 0 : small + 1;
      assert.ok(empty <= 1, `seed ${seed}, ${life.age}: two empty years`);
      assert.ok(small <= 2, `seed ${seed}, ${life.age}: nothing big for three years`);
      // The event is left aside: only what comes each year matters here.
      life = { ...next, phase: 'actions', age: life.age + 1, current: null };
    }
  }
});
