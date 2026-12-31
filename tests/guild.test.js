// The brotherhood of gravediggers: joining, missions, orders, ranks and registers.

import test from 'node:test';
import assert from 'node:assert/strict';
import { adult, content, inEvent, withFamily } from './helpers.js';
import {
  chooseAction, chooseOption, currentEvent, enterGuild, listChoices, startMission, startReading, succeed, tell,
} from '../js/engine/life.js';
import { huntPay, joinGuild, joinOffer, missionFor, missionsLeft, registerFor } from '../js/engine/guild.js';

const { ranks } = content.guild;

const member = (rank = 0, seed = 1, extra = {}) => {
  const life = adult({}, seed);
  Object.assign(life.stats, { gold: 40, strength: 60, cunning: 60, will: 60, sanity: 90 });
  return { ...life, guild: { rank, missions: 0, refusals: 0, ...extra } };
};
const deltaOf = (changes, stat) => changes.find((change) => change.stat === stat)?.delta ?? 0;
const choiceThat = (life, wanted) => listChoices(life, content, currentEvent(life, content))
  .find(({ index }) => wanted(currentEvent(life, content).choices[index]));

// Plays the order again until the wished outcome comes.
function answer(life, eventId, kind) {
  for (let rng = 1; ; rng += 1) {
    const event = inEvent({ ...life, rng }, eventId);
    const option = choiceThat(event, ({ outcome, success }) => (outcome ?? success).guild === kind);
    const after = chooseOption(event, content, option.index);
    if (after.result.kind !== 'failure') return after;
  }
}

test('one joins at sixteen, with enough will, and only once', () => {
  const life = adult();
  life.stats.will = 24;
  assert.equal(joinOffer(life, content).enabled, false);
  assert.equal(enterGuild(life, content), life);
  life.stats.will = 25;
  assert.equal(joinOffer({ ...life, age: 15 }, content).enabled, false);

  const joined = enterGuild(life, content);
  assert.deepEqual(joined.guild, { rank: 0, missions: 0, refusals: 0 });
  assert.equal(joined.stats.reputation, life.stats.reputation + content.guild.joining.reputation);
  assert.equal(joined.age, life.age, 'joining does not take the year');
  assert.ok(joined.log.length > life.log.length);
  assert.equal(enterGuild(joined, content), joined);
  assert.equal(life.guild, null, 'the life given is left alone');
});

test('gravediggers and children of members save a mission', () => {
  const digger = { ...adult(), job: { id: 'gravedigger', grade: 0, years: 0 } };
  digger.stats.will = 40;
  assert.equal(joinGuild(digger, content, tell).guild.missions, 1);

  const dead = { ...withFamily(member(2), [20]), phase: 'dead', death: { age: 50, epitaph: '…', pallor: false, remarks: [] } };
  const heir = succeed(dead, content, dead.family.people[0].id);
  assert.equal(heir.guild, null, 'nobody is born in the brotherhood');
  assert.equal(heir.lineage.ancestors.at(-1).guild, 2);
  heir.stats.will = 40;
  assert.equal(joinOffer(heir, content).headStart, 1);
});

test('one mission a year, the same all year, never above one\'s rank', () => {
  const seen = new Set();
  for (let rank = 0; rank < ranks.length; rank += 1) {
    for (let seed = 1; seed <= 60; seed += 1) {
      const life = { ...member(rank, seed), age: 18 + (seed % 30) };
      const mission = missionFor(life, content);
      assert.equal(missionFor(life, content), mission);
      assert.ok(mission.requires.guild.rank <= rank);
      seen.add(mission.id);
      const later = { ...life, seen: Object.fromEntries(content.events.map(({ id }) => [id, life.age - 2])) };
      assert.equal(missionFor(later, content), null, 'the same mission does not come back at once');
    }
  }
  assert.equal(seen.size, content.events.filter(({ stage }) => stage === 'mission').length);
  assert.equal(missionFor(adult(), content), null);
});

test('a mission takes the year and pays what was said', () => {
  const life = member(1, 3);
  const mission = missionFor(life, content);
  const started = startMission(life, content);
  assert.equal(started.phase, 'event');
  assert.equal(started.current.eventId, mission.id);
  assert.ok(started.current.prelude.changes.length, 'bread and dust as every year');
  assert.equal(startMission(adult(), content).phase, 'actions');

  const event = inEvent(member(1), 'mission_army_pit');
  const digging = choiceThat(event, ({ outcome }) => outcome?.guild === 'done');
  const { result, stats, guild } = chooseOption(event, content, digging.index);
  const { pay } = content.events.find(({ id }) => id === 'mission_army_pit');
  assert.equal(deltaOf(result.changes, 'gold'), pay);
  assert.equal(stats.gold, 40 + pay);
  assert.equal(guild.missions, 1);
});

test('missions raise, two refusals lower, and the lowest are thrown out', () => {
  for (let rank = 0; rank < ranks.length - 1; rank += 1) {
    const almost = member(rank, 1, { missions: ranks[rank].missions - 1, refusals: 1 });
    assert.equal(missionsLeft(almost, content), 1);
    const risen = answer(almost, 'order_burn_page', 'done');
    assert.deepEqual(risen.guild, { rank: rank + 1, missions: 0, refusals: 0 });
    assert.ok(risen.result.notes.some(({ text, good }) => good && text.startsWith('Tu deviens')));
  }
  assert.equal(missionsLeft(member(3), content), null);

  const once = answer(member(2, 1, { missions: 1 }), 'order_baker_son', 'refused');
  assert.deepEqual(once.guild, { rank: 2, missions: 1, refusals: 1 });
  const twice = answer({ ...once, phase: 'actions' }, 'order_miller', 'refused');
  assert.deepEqual(twice.guild, { rank: 1, missions: 0, refusals: 0 });
  assert.equal(answer(member(0, 1, { refusals: 1 }), 'order_baker_son', 'refused').guild, null);
});

test('members are paid more for the same dead, and only for that', () => {
  assert.equal(huntPay(adult(), content, 20), 20);
  ranks.forEach(({ hunts }, rank) => assert.equal(huntPay(member(rank), content, 20), 20 * (1 + hunts / 100)));
  const prize = (life) => {
    const event = inEvent(life, 'hunt_drowned');
    return deltaOf(listChoices(event, content, currentEvent(event, content))[0].branches[0].foe.prize.changes, 'gold');
  };
  assert.deepEqual([prize(adult()), prize(member(1)), prize(member(3))], [11, 17, 22]);
  const work = (life) => deltaOf(chooseAction(life, content, 'work').current?.prelude.changes ?? chooseAction(life, content, 'work').result.changes, 'gold');
  assert.equal(work(member(3)), work({ ...member(3), guild: null }));
});

test('old registers are for high ranks, as long as they have something to say', () => {
  for (const rank of [0, 1]) assert.equal(registerFor(member(rank), content), null);
  assert.equal(startReading(member(1), content).phase, 'actions');
  const life = member(2);
  assert.equal(registerFor(life, content).stage, 'archive');
  assert.equal(startReading(life, content).current.eventId, registerFor(life, content).id);

  life.lineage.notebook.clues = content.quest.clues.map(({ id }) => ({ id, by: 'Aldric', year: 320 }));
  assert.equal(registerFor(life, content), null);
});
