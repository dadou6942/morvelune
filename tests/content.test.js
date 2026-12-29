// The writing is data, so a typo in it is a bug: these tests read every text.

import test from 'node:test';
import assert from 'node:assert/strict';
import { content } from './helpers.js';
import { fillText } from '../js/engine/text.js';

const statIds = new Set(content.stats.map((stat) => stat.id));
const tokens = { name: 'Nom', age: 9, guardian: 'le tuteur', elder: 'la doyenne' };

function outcomesOf(choice) {
  return choice.check ? [choice.success, choice.failure] : [choice.outcome];
}

function* everyText(value, path = '') {
  if (typeof value === 'string') yield [path, value];
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) yield* everyText(item, `${path}/${key}`);
  }
}

function assertEffects(effects = {}, where) {
  for (const [stat, delta] of Object.entries(effects)) {
    assert.ok(statIds.has(stat), `${where}: unknown stat ${stat}`);
    assert.ok(Number.isInteger(delta) && delta !== 0, `${where}: bad value for ${stat}`);
  }
}

test('identifiers are unique', () => {
  for (const list of [content.events, content.races, content.origins, content.qualities, content.flaws, content.actions, content.quietYears]) {
    const ids = list.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('there are at least 20 events and 40 quiet years', () => {
  assert.ok(content.events.length >= 20, String(content.events.length));
  assert.ok(content.quietYears.length >= 40, String(content.quietYears.length));
});

test('every text resolves for both genders', () => {
  for (const [path, text] of everyText(content)) {
    for (const gender of ['male', 'female']) {
      const filled = fillText(text, gender, tokens);
      assert.ok(!/[{}|]/.test(filled), `${path}: ${filled}`);
      assert.ok(!/ {2}|\bde le\b|\bà le\b/.test(filled), `${path}: ${filled}`);
    }
    assert.ok(!/(\bde|\bà) \{(guardian|elder)\}/.test(text), `${path}: contraction needed`);
  }
});

test('texts shown before birth do not depend on gender', () => {
  const shownRaw = [...content.races, ...content.origins, ...content.qualities, ...content.flaws]
    .flatMap(({ text, rule = '' }) => [text, rule])
    .concat(content.balance.pallorStages.flatMap(({ name, summary }) => [name, summary]));
  for (const text of shownRaw) assert.ok(!text.includes('{'), text);
});

test('every event is complete', () => {
  const ids = new Set(content.events.map((event) => event.id));
  for (const event of content.events) {
    assert.ok(event.title && event.text, event.id);
    assert.ok(event.choices.length >= 2, event.id);
    assert.ok(event.choices.some((choice) => !choice.requires && !choice.needsGold), `${event.id}: could be a dead end`);
    for (const choice of event.choices) {
      const where = `${event.id} / ${choice.text}`;
      assert.ok(choice.text && !/[.!]$/.test(choice.text), where);
      if (choice.check) {
        assert.ok(statIds.has(choice.check.stat) && Number.isInteger(choice.check.difficulty), where);
      }
      for (const outcome of outcomesOf(choice)) {
        assert.ok(outcome?.text, where);
        assertEffects(outcome.effects, where);
        const canKill = (outcome.effects?.health ?? 0) < 0;
        assert.equal(Boolean(outcome.death?.text && outcome.death?.epitaph), canKill, `${where}: death text`);
        if (outcome.effects?.gold < 0 && !choice.check) {
          // A price must be affordable; a flight or a loss may simply empty the purse.
          assert.ok(choice.needsGold === undefined || choice.needsGold >= -outcome.effects.gold, where);
        }
        if (outcome.schedule) assert.ok(ids.has(outcome.schedule.event), where);
      }
    }
  }
});

test('every sequel is promised by some choice', () => {
  const promised = new Set(
    content.events.flatMap((event) => event.choices.flatMap(outcomesOf)).map((outcome) => outcome.schedule?.event),
  );
  for (const event of content.events.filter((item) => item.sequel)) assert.ok(promised.has(event.id), event.id);
});

test('every childhood year has enough events to choose from', () => {
  for (const [from, to] of content.balance.childhoodSlots) {
    for (let age = from; age <= to; age += 1) {
      const open = content.events.filter(
        ({ stage, requires }) => stage === 'childhood' && age >= requires.age[0] && age <= requires.age[1],
      );
      assert.ok(open.length >= 3, `age ${age}: ${open.length}`);
    }
  }
});

test('actions and traits only use known stats', () => {
  for (const action of content.actions) {
    assertEffects(action.effects, action.id);
    assert.ok(action.texts.length >= 5, action.id);
  }
  for (const item of [...content.races, ...content.origins, ...content.qualities, ...content.flaws]) {
    assertEffects(item.start, item.id);
    assertEffects(item.yearly, item.id);
  }
});
