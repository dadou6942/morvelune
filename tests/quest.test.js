// The notebook and the long quest: clues, steps, endings and what they change for good.

import test from 'node:test';
import assert from 'node:assert/strict';
import { adult, content, inEvent, withFamily } from './helpers.js';
import {
  chooseOption, currentEvent, listChoices, previewUpkeep, startSearch, succeed,
} from '../js/engine/life.js';
import { bringsClue, endingOf, nextStep } from '../js/engine/quest.js';
import { eligibleEvents } from '../js/engine/events.js';
import { heirStats } from '../js/engine/lineage.js';
import { nextRandom } from '../js/engine/rng.js';
import { players, playLineage } from '../tools/autoplay.js';

const { clues, steps, endings } = content.quest;
const event = (id) => content.events.find((item) => item.id === id);
const signed = (id) => ({ id, by: 'Aldric', year: 320 });

const searcher = (known = 0, step = 0, seed = 1) => {
  const life = adult({}, seed);
  Object.assign(life.stats, { gold: 90, strength: 60, cunning: 60, will: 60, sanity: 90, health: 90 });
  life.lineage.notebook = { clues: clues.slice(0, known).map(({ id }) => signed(id)), step, ending: null };
  return life;
};
const dead = (life) => ({ ...life, phase: 'dead', current: null, death: { age: 50, epitaph: '…', pallor: false, remarks: [] } });
const optionWith = (life, wanted) => listChoices(life, content, currentEvent(life, content))
  .find(({ index }) => wanted(currentEvent(life, content).choices[index].outcome ?? {}));

test('a clue is written once, signed, announced, and stays in the family', () => {
  const life = inEvent(withFamily(searcher(), [20]), 'orc_bench');
  const [listen] = listChoices(life, content, currentEvent(life, content));
  assert.ok(listen.branches[0].notes.some(({ text }) => /indice/.test(text)));
  const after = chooseOption(life, content, listen.index);
  assert.deepEqual(after.lineage.notebook.clues, [{ id: 'sack', by: 'Aldric', year: life.born + life.age }]);
  assert.deepEqual(after.result.pages, { clue: 'sack', step: null, ending: false });

  const again = inEvent({ ...after, phase: 'actions' }, 'orc_bench');
  assert.ok(!listChoices(again, content, currentEvent(again, content))[0].branches[0].notes.length);
  assert.equal(chooseOption(again, content, 0).result.pages, null);

  const heir = succeed(dead(after), content, after.family.people[0].id);
  assert.deepEqual(heir.lineage.notebook, after.lineage.notebook);
});

test('a missing clue comes more often, and no more once the story is over', () => {
  const life = searcher();
  assert.ok(bringsClue(life, event('orc_bench')) && !bringsClue(life, event('new_bell')));
  life.lineage.notebook.clues.push(signed('sack'));
  assert.ok(!bringsClue(life, event('orc_bench')));
  const scenes = (one) => eligibleEvents(one, content, 'scene').map(({ id }) => id);
  life.stats.sanity = 40;
  for (const id of ['blind_man', 'ladder_dream', 'midwife_song']) assert.ok(scenes(life).includes(id), id);
  life.lineage.notebook.ending = signed('stopped');
  for (const id of ['blind_man', 'ladder_dream', 'midwife_song']) assert.ok(!scenes(life).includes(id), id);
  assert.ok(content.events.every((item) => !bringsClue(life, item)));
});

test('steps open one after the other, with enough clues and from eighteen on', () => {
  steps.forEach(({ needs, event: id }, step) => {
    assert.equal(nextStep(searcher(needs - 1, step), content).missing, 1);
    assert.equal(startSearch(searcher(needs - 1, step), content).phase, 'actions');
    const ready = searcher(needs, step);
    assert.equal(nextStep({ ...ready, age: 17 }, content).enabled, false);
    const started = startSearch(ready, content);
    assert.equal(started.current.eventId, id);
    assert.equal(started.current.seized, null);
    assert.ok(started.current.prelude.changes.length, 'it takes the year');
  });
});

test('a step moves on when it is won, and waits when it is not', () => {
  for (const [step, { event: id }] of steps.slice(0, 3).entries()) {
    const kinds = new Set();
    for (let rng = 1; rng < 60; rng += 1) {
      const life = inEvent({ ...searcher(steps[step].needs, step), rng }, id);
      for (const { index, check } of listChoices(life, content, currentEvent(life, content))) {
        const after = chooseOption(life, content, index);
        if (after.phase === 'fight') continue;
        const moved = after.lineage.notebook.step > step;
        if (check) assert.equal(moved, after.result.kind === 'success', id);
        assert.equal(after.result.pages?.step ?? null, moved ? step + 1 : null);
        if (!moved) assert.equal(nextStep({ ...after, phase: 'actions' }, content).id, steps[step].id);
        kinds.add(moved);
      }
    }
    assert.equal(kinds.size, 2, id);
  }
});

test('the last choice marks every life after it, as announced', () => {
  const upkeep = (life) => Object.fromEntries(previewUpkeep(life, content).changes.map(({ stat, delta }) => [stat, delta]));
  for (const { id, mark, yearly = {}, income = 0, start = {} } of endings) {
    const before = withFamily(searcher(9, 3), [20]);
    const life = inEvent(before, 'quest_choice');
    const option = optionWith(life, ({ ending }) => ending === id);
    assert.deepEqual(option.branches[0].notes.map(({ text }) => text), [mark]);
    const after = chooseOption(life, content, option.index);
    assert.equal(endingOf(after, content).id, id);
    assert.equal(after.result.pages.ending, true);
    assert.equal(nextStep(after, content), null);

    const [plain, marked] = [before, { ...before, lineage: after.lineage }].map((one) => upkeep({ ...one, stats: { ...before.stats, gold: 40, corruption: 20 } }));
    assert.equal((marked.sanity ?? 0) - (plain.sanity ?? 0), yearly.sanity ?? 0, id);
    assert.equal((marked.corruption ?? 0) - (plain.corruption ?? 0), yearly.corruption ?? 0, id);
    assert.equal((marked.gold ?? 0) - (plain.gold ?? 0), income, id);

    const child = after.family.people[0];
    const inherited = (one) => heirStats(one, content, child).reputation;
    const same = { ...after, lineage: { ...after.lineage, notebook: before.lineage.notebook } };
    assert.equal(inherited(after) - inherited(same), start.reputation ?? 0, id);
    const heir = succeed(dead(after), content, child.id);
    assert.equal(endingOf(heir, content).id, id, 'for good');
  }
});

test('one may leave the chapel without deciding anything', () => {
  const life = inEvent(searcher(9, 3), 'quest_choice');
  const wait = optionWith(life, ({ ending }) => !ending);
  const after = chooseOption(life, content, wait.index);
  assert.equal(after.lineage.notebook.ending, null);
  assert.equal(nextStep({ ...after, phase: 'actions' }, content).enabled, true);
});

test('a curious family knows everything after three or four lives', () => {
  const source = { rng: 21 };
  const ends = [];
  for (let i = 0; i < 24; i += 1) {
    const lives = playLineage(content, { player: players.seeker, random: () => nextRandom(source), maxGenerations: 9 });
    const last = lives.findIndex((life) => life.lineage.notebook.ending);
    if (last >= 0) ends.push(last + 1);
  }
  ends.sort((a, b) => a - b);
  const median = ends[Math.floor(ends.length / 2)];
  assert.ok(ends.length >= 10 && median >= 3 && median <= 4, `median ${median}, ${ends.join(' ')}`);
});
