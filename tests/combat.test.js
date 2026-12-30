import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { adult, content, inEvent, withFamily } from './helpers.js';
import {
  chooseAction, chooseInFight, chooseOption, currentEvent, fightOptions, listActions, listChoices, proceed, succeed, tell,
} from '../js/engine/life.js';
import { fightSpec, fightView } from '../js/engine/combat.js';
import { armourOf, buyGear, smithOffers, weaponOf } from '../js/engine/gear.js';
import { parseSave, serializeLife } from '../js/engine/save.js';

const axe = (kills = 0) => ({ id: 'axe', kills, bearers: ['Aldric'] });
const view = (life) => fightView(life, content, currentEvent(life, content), tell);
const option = (life, way) => fightOptions(life, content).find((item) => item.way === way);
const play = (life, way) => chooseInFight(life, content, option(life, way).index);
const reload = (life) => parseSave(serializeLife(life), content).life;

// An event and a choice that lead to each foe.
const fights = content.events.flatMap((event) => event.choices.flatMap((choice, index) =>
  ['certain', 'success', 'failure'].map((kind) => ({ event, index, kind, spec: fightSpec(event, { index, kind }) })))).filter(({ spec }) => spec);
const fightWith = (foe) => fights.find(({ spec }) => spec.foe === foe);

// Someone standing in front of this foe, whatever the dice said before.
function facing(foe, { seed = 1, gear, stats, ...character } = {}) {
  const { event, index } = fightWith(foe);
  const life = withFamily(adult(character, seed), [8]);
  if (event.cast?.suitor) life.family.spouse = null;
  life.stats = { ...life.stats, strength: 45, cunning: 45, will: 45, gold: 40, ...stats };
  life.gear.weapon = axe();
  if (event.stage === 'road') life.journey = { id: content.trade.deals[0].id, sale: 20 };
  if (event.requires?.job) life.job = { id: event.requires.job.id, grade: 0, years: 1 };
  Object.assign(life.gear, gear);
  for (let copy = life; ; copy = { ...copy, rng: copy.rng + 1 }) {
    const after = chooseOption(inEvent(copy, event.id), content, index);
    if (after.phase === 'fight') return after;
  }
}

// Goes on until the fight is over, one way after the other.
function finish(life, ways) {
  let step = 0;
  while (life.phase === 'fight') {
    const way = ways[step % ways.length];
    life = chooseInFight(life, content, (option(life, way) ?? fightOptions(life, content)[0]).index);
    step += 1;
  }
  return life;
}

test('what is announced is what happens, for every foe, every answer and every plea', () => {
  const seen = new Set();
  for (const { id } of content.foes) {
    for (let seed = 1; seed <= 12; seed += 1) {
      let life = facing(id, { seed, school: seed % 2 ? 'temple' : 'arms', stats: { health: 20 + seed * 6 } });
      for (let step = 0; life.phase === 'fight' && step < 30; step += 1) {
        const options = fightOptions(life, content);
        const { blow } = view(life);
        assert.ok(!blow || !/[{}|]/.test(blow.text), blow?.text);
        const chosen = options[(seed + step) % options.length];
        const after = chooseInFight(life, content, chosen.index);
        const reached = after.phase === 'fight' ? after.fight : after.result;
        const health = after.stats.health - life.stats.health;
        const match = chosen.branches.find((branch) => (after.phase === 'fight'
          ? isDeepStrictEqual([branch.changes, branch.notes], [after.fight.changes, after.fight.notes])
          : branch.ending === after.result.kind && branch.fatal === Boolean(after.result.fatal)
            && (branch.changes.find(({ stat }) => stat === 'health')?.delta ?? 0) === health));
        assert.ok(match, `${id}, ${chosen.text}`);
        assert.ok(reached.lines.length && !reached.lines.some((text) => /[{}|]/.test(text)), reached.lines.join(' '));
        seen.add(chosen.way).add(after.result?.kind);
        life = after;
      }
    }
  }
  for (const way of ['strike', 'parry', 'feint', 'calm', 'flee', 'yield', 'mercy', 'won', 'fled', 'yielded', 'lost', 'calmed']) assert.ok(seen.has(way), way);
});

test('announced chances are the real chances', () => {
  for (const way of ['strike', 'parry', 'feint', 'flee']) {
    const life = facing('headsman');
    const { check } = option(life, way);
    let wins = 0;
    for (let seed = 0; seed < 3000; seed += 1) {
      const after = play({ ...life, rng: seed * 7919 }, way);
      if (after.stats.health > life.stats.health - option(life, way).branches[1].changes.reduce((sum, c) => sum - c.delta, 0)) wins += 1;
    }
    assert.ok(Math.abs(wins / 30 - check.chance) < 3, `${way}: ${wins / 30} % for ${check.chance} % announced`);
  }
});

test('reloading the page never gives a second try', () => {
  let life = facing('bandit', { seed: 4 });
  while (life.phase === 'fight') {
    assert.deepEqual(reload(life), life);
    for (const { index } of fightOptions(life, content)) {
      assert.deepEqual(chooseInFight(reload(life), content, index), chooseInFight(life, content, index));
    }
    life = chooseInFight(life, content, 0);
  }
});

test('the school of arms shows the next blow, and it does come', () => {
  let life = facing('dead_shovel', { school: 'arms', stats: { health: 100 } });
  for (let round = 0; round < 4 && life.phase === 'fight'; round += 1) {
    const { next, blow } = view(life);
    assert.notEqual(next.text, blow.text);
    life = play(life, 'parry');
    if (life.phase === 'fight') assert.equal(view(life).blow.text, next.text);
  }
  assert.equal(view(facing('dead_shovel')).next, null);
});

test('a good parry prepares the next blow, and only that one', () => {
  for (let seed = 1; ; seed += 1) {
    const life = facing('duellist', { seed });
    const after = play(life, 'parry');
    if (!after.fight?.momentum) continue;
    const { momentum } = after.fight;
    assert.equal(momentum, content.combat.parryBonus);
    const plain = { ...after, fight: { ...after.fight, momentum: 0 } };
    assert.equal(option(after, 'strike').check.chance, Math.min(95, option(plain, 'strike').check.chance + momentum));
    assert.equal(option(after, 'flee').check.chance, option(plain, 'flee').check.chance);
    const later = play(after, 'parry');
    assert.ok(later.phase !== 'fight' || later.fight.momentum <= momentum);
    return;
  }
});

test('weapons and armours change the numbers', () => {
  const wound = (life) => -option(life, 'strike').branches[0].notes[0].delta;
  const harm = (life) => -option(life, 'strike').branches[1].changes.find((c) => c.stat === 'health').delta;
  const bare = facing('headsman', { gear: { weapon: null } });
  const armed = facing('headsman');
  const armoured = facing('headsman', { gear: { armour: { id: 'plate' } } });
  assert.ok(wound(armed) > wound(bare));
  assert.equal(weaponOf(bare, content).bare, true);
  assert.equal(armourOf(bare, content), null);
  const spade = { weapon: { ...axe(), id: 'spade' } };
  const more = content.weapons.find((weapon) => weapon.id === 'spade').versus.dead;
  assert.equal(wound(facing('dead_bride', { gear: spade })) - wound(facing('duellist', { gear: spade })), more);
  if (armoured.fight.moves[0] === armed.fight.moves[0]) assert.equal(harm(armed) - harm(armoured), 6);
});

test('surrender costs gold, half of it for a trader, then the weapon, then a beating', () => {
  const { ransom } = content.foes.find((foe) => foe.id === 'bandit');
  const paid = (options) => play(facing('bandit', options), 'yield');
  assert.equal(paid({}).stats.gold, 40 - ransom);
  assert.equal(paid({ school: 'trade' }).stats.gold, 40 - ransom / 2);
  const poor = paid({ stats: { gold: 3 } });
  assert.equal(poor.stats.gold, 0);
  assert.equal(poor.gear.weapon, null);
  assert.ok(poor.result.notes.some((note) => note.text === 'Tu perds : hache de bûcheron'));
  const nothing = { stats: { gold: 3, health: 60 }, gear: { weapon: null } };
  assert.ok(paid(nothing).stats.health < 60);
  assert.equal(option(facing('bandit', { ...nothing, stats: { gold: 0, health: 5 } }), 'yield').branches[0].fatal, true);
});

test('the dead cannot be bribed, but the temple teaches how to put them to sleep', () => {
  const life = facing('drowned');
  assert.equal(option(life, 'yield'), undefined);
  assert.ok(view(life).refusal);
  assert.equal(option(life, 'calm'), undefined);
  assert.ok(option(facing('drowned', { school: 'temple' }), 'calm'));
  assert.equal(option(facing('bandit', { school: 'temple' }), 'calm'), undefined);
});

test('killing someone who gives up brings a daughter, sometimes to the heir', () => {
  let life = facing('bandit', { seed: 3, stats: { strength: 95, health: 100 } });
  while (life.phase === 'fight' && life.fight.stage === 'round') life = play(life, 'strike');
  const { plea } = view(life);
  assert.ok(plea);
  const kill = fightOptions(life, content).find((item) => item.text === "L'achever");
  assert.equal(kill.branches[0].sequel, true);
  life = chooseInFight(life, content, kill.index);
  assert.equal(life.gear.weapon.kills, 1);
  assert.equal(life.queue.length, 1);
  assert.equal(life.queue[0].event, 'avenger');

  life.family.people[0].age = 25;
  life.phase = 'dead';
  life.death = { age: life.age, epitaph: 'Mort.', pallor: false, remarks: [] };
  const [heir] = life.family.people;
  const next = succeed(life, content, heir.id);
  assert.deepEqual(next.gear.weapon, { id: 'axe', kills: 1, bearers: ['Aldric', heir.name] });
  assert.equal(next.queue[0].event, 'avenger');
  assert.deepEqual(next.battles, { fought: 0, won: 0 });
  assert.deepEqual(reload(next), next);
});

test('a lost fight is a death with its own words', () => {
  let life = facing('ice_knight', { stats: { health: 8, strength: 5, cunning: 5, will: 5 } });
  assert.ok(fightOptions(life, content).some((item) => item.branches.some((branch) => branch.fatal)));
  life = finish(life, ['strike']);
  assert.equal(life.result.kind, 'lost');
  assert.equal(life.result.fatal.epitaph, 'Tué par un chevalier mort depuis des siècles.');
  assert.equal(proceed(life, content).phase, 'dead');
});

test('a brother or a sister fights with their own strength, and stays in the family', () => {
  const weak = facing('sibling');
  const { event } = fightWith('sibling');
  const strong = structuredClone(weak);
  strong.family.siblings[0].stats.strength = 80;
  assert.ok(option(strong, 'strike').check.chance < option(weak, 'strike').check.chance);
  assert.equal(view(weak).name, weak.family.siblings[0].name);
  let life = { ...weak, stats: { ...weak.stats, strength: 95, health: 100 } };
  while (life.phase === 'fight' && life.fight.stage === 'round') life = play(life, 'strike');
  if (life.phase !== 'fight') return;
  const [forgive] = fightOptions(life, content);
  const after = chooseInFight(life, content, forgive.index);
  assert.ok(after.family.siblings[0].bond > life.family.siblings[0].bond, event.id);
});

test('hunting starts at sixteen, takes the year, and shows the foe before anything', () => {
  const young = { ...adult(), age: 15 };
  assert.ok(!listActions(young, content).some((action) => action.id === 'hunt'));
  const hunt = chooseAction(adult({}, 9), content, 'hunt');
  assert.equal(hunt.phase, 'event');
  const event = currentEvent(hunt, content);
  assert.equal(event.stage, 'hunt');
  const options = listChoices(hunt, content, event);
  const { foe } = options.flatMap((item) => item.branches).find((branch) => branch.foe);
  assert.ok(foe.name && foe.worst > 0 && foe.blowsToWin > 0 && foe.blowsToDie > 0 && foe.prize.changes.length);
  assert.ok(options.some((item) => item.enabled && item.branches.every((branch) => !branch.foe)), 'one may go home');
});

test('the smith shows the same goods all year, and buying takes no time', () => {
  const life = adult();
  life.stats.gold = 100;
  const offers = smithOffers(life, content);
  assert.deepEqual(offers.map(({ slot }) => slot), ['weapon', 'weapon', 'armour']);
  assert.notEqual(offers[0].item.id, offers[1].item.id);
  const bought = buyGear(life, content, offers[0].item.id);
  assert.equal(bought.gear.weapon.id, offers[0].item.id);
  assert.equal(bought.stats.gold, 100 - offers[0].cost);
  assert.equal(bought.age, life.age);
  assert.equal(bought.rng, life.rng);
  const again = smithOffers(bought, content);
  assert.deepEqual(again.map(({ item }) => item.id), offers.map(({ item }) => item.id));
  assert.equal(again[0].owned, true);
  assert.equal(buyGear(bought, content, offers[0].item.id), bought);
  // The old weapon pays for a part of the new one.
  assert.equal(again[1].cost, Math.max(0, offers[1].item.price - again[1].takenBack));
  assert.ok(again[1].takenBack > 0);
  const poor = { ...life, stats: { ...life.stats, gold: 0 } };
  assert.ok(smithOffers(poor, content).every((offer) => !offer.enabled));
  assert.equal(buyGear(poor, content, offers[0].item.id), poor);
  assert.deepEqual(smithOffers({ ...life, age: 15 }, content), []);
  const years = new Set(Array.from({ length: 12 }, (_, year) => smithOffers({ ...life, age: 20 + year }, content)[0].item.id));
  assert.ok(years.size > 3, 'the goods change with the years');
});
