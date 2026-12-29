// The writing is data, so a typo in it is a bug: these tests read every text.

import test from 'node:test';
import assert from 'node:assert/strict';
import { content } from './helpers.js';
import { fillText } from '../js/engine/text.js';

const statIds = new Set(content.stats.map((stat) => stat.id));
const ROLES = ['spouse', 'late', 'child', 'away', 'grandchild', 'sibling', 'suitor', 'suitorA', 'suitorB', 'suitorC', 'foundling', 'newborn'];
const tokens = {
  name: 'Nom', age: 9, guardian: 'le tuteur', elder: 'la doyenne', parent: 'ton père', name1: 'Un', name2: 'Deux', name3: 'Trois',
};
for (const role of ROLES) Object.assign(tokens, { [role]: 'Ondine', [`${role}Age`]: '9 ans', [`${role}Partner`]: 'Odon' });
const gendersOf = (gender) => Object.fromEntries([...ROLES, 'parent'].map((role) => [role, gender]));

// Texts of an event may only name the people it calls.
function* namedIn(value) {
  for (const [, text] of everyText(value)) {
    for (const [, inside] of text.matchAll(/\{([^{}]*)\}/g)) {
      const role = inside.match(/^(\w+):/)?.[1] ?? (inside.includes('|') ? null : inside.replace(/^(de|que) /, ''));
      if (role) yield [role.charAt(0).toLowerCase() + role.slice(1), text];
    }
  }
}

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
  for (const list of [content.events, content.races, content.origins, content.qualities, content.flaws, content.actions, content.quietYears, content.schools]) {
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
      const filled = fillText(text, gender, tokens, gendersOf(gender));
      assert.ok(!/[{}|]/.test(filled), `${path}: ${filled}`);
      assert.ok(!/ {2}|\bde le\b|\bà le\b|\bde [AEIOUYÉ]|\bque [AEIOUYÉ]/.test(filled), `${path}: ${filled}`);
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
    assert.ok(event.title && (event.text || event.texts.length >= 3), event.id);
    assert.ok(event.choices.length >= 2, event.id);
    assert.ok(event.choices.some((choice) => !choice.requires && !choice.needsGold), `${event.id}: could be a dead end`);
    for (const choice of event.choices) {
      const where = `${event.id} / ${choice.text}`;
      assert.ok(choice.text && !/[.!]$/.test(choice.text), where);
      if (choice.check) {
        const { stat, difficulty, chance } = choice.check;
        assert.ok(chance === undefined ? statIds.has(stat) && Number.isInteger(difficulty) : chance >= 5 && chance <= 95, where);
      }
      for (const outcome of outcomesOf(choice)) {
        assert.ok(outcome?.text || outcome?.texts.length > 1, where);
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

test('family events only name people they call, and only act on them', () => {
  const common = new Set(['name', 'age', 'guardian', 'elder', 'name1', 'name2', 'name3']);
  const operations = new Set(['bond', 'marry', 'dies', 'leaves', 'returns', 'teach', 'school', 'adopt', 'birth', 'weds']);
  for (const event of content.events) {
    const roles = Object.keys(event.cast ?? {});
    const known = new Set([...common, ...roles, ...roles.map((role) => `${role}Age`)]);
    if (event.requires?.heir) known.add('parent');
    const { heirText, ...own } = event;
    for (const [role, text] of namedIn(own)) assert.ok(known.has(role), `${event.id}: ${role} in ${text}`);
    for (const [role, text] of namedIn(heirText ?? '')) assert.ok(role === 'parent' || known.has(role), text);
    for (const { family = {} } of event.choices.flatMap(outcomesOf)) {
      for (const [operation, value] of Object.entries(family)) {
        assert.ok(operations.has(operation), `${event.id}: ${operation}`);
        const targets = typeof value === 'string' ? [value] : typeof value === 'object' ? Object.keys(value) : [];
        assert.ok(targets.every((role) => role === 'everyone' || roles.includes(role)), `${event.id}: ${targets}`);
      }
    }
  }
});

test('a child in danger always has several ways out, one of them free, and there is an event for every age', () => {
  const dangers = content.events.filter((event) => event.stage === 'danger');
  for (const event of dangers) {
    assert.ok(event.choices.every((choice) => choice.check), event.id);
    assert.ok(event.choices.some((choice) => !choice.needsGold), event.id);
  }
  const [from, to] = content.balance.family.dangerAges;
  for (let age = from; age <= to; age += 1) {
    assert.ok(dangers.some(({ cast }) => age >= cast.child.age[0] && age <= cast.child.age[1]), String(age));
  }
});

test('nobody marries before eighteen', () => {
  assert.ok(content.balance.family.marriage.minAge >= 18);
  assert.ok(content.actions.find((action) => action.id === 'match').requires.age[0] >= 18);
  for (const event of content.events) {
    if (Object.keys(event.cast ?? {}).includes('suitor')) assert.ok(event.requires.age[0] >= 18, event.id);
    if (event.choices.flatMap(outcomesOf).some((outcome) => outcome.family?.weds)) assert.ok(event.cast.child.age[0] >= 18, event.id);
  }
});

test('the family stories cover all the news', () => {
  for (const { texts, effects } of Object.values(content.familyStories.news)) {
    assert.ok(texts.length >= 2);
    assertEffects(effects, 'news');
    assert.ok(!effects.health && !effects.corruption, 'news cannot kill');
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
