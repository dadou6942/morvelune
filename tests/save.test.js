import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adult, content, newLife, withFamily } from './helpers.js';
import { parseSave, SAVE_VERSION, serializeLife } from '../js/engine/save.js';
import { chooseAction, chooseOption, currentEvent, listActions, listChoices, proceed } from '../js/engine/life.js';

const edited = (change) => {
  const data = JSON.parse(serializeLife(newLife()));
  change(data);
  return parseSave(JSON.stringify(data), content);
};

test('reloading does not give a second roll', () => {
  let life = newLife({}, 77);
  while (life.phase !== 'event') life = proceed(life, content);
  const reloaded = parseSave(serializeLife(life), content).life;
  for (const { index } of listChoices(life, content, currentEvent(life, content))) {
    assert.deepEqual(chooseOption(life, content, index), chooseOption(reloaded, content, index));
  }
});

test('files that are not saves are refused', () => {
  for (const text of ['', 'bonjour', '[]', 'null', '{}', '{"game":"other","version":1}']) {
    assert.equal(parseSave(text, content).error, 'unreadable', text);
  }
});

test('a save from a newer game is refused with its own message', () => {
  assert.equal(edited((data) => { data.version = SAVE_VERSION + 1; }).error, 'newer');
});

test('damaged or doctored lives are refused', () => {
  const changes = [
    (data) => { delete data.life; },
    (data) => { data.life.stats.health = 'beaucoup'; },
    (data) => { data.life.stats.will = 4000; },
    (data) => { data.life.character.race = 'dragon'; },
    (data) => { data.life.character.name = 'x'.repeat(500); },
    (data) => { data.life.log = [{ age: 1, title: null, text: { html: '<b>' } }]; },
    (data) => { data.life.phase = 'event'; },
    (data) => { data.life.phase = 'dead'; },
    (data) => { data.life.result.changes = [{ stat: 'luck', delta: 3 }]; },
  ];
  for (const change of changes) assert.equal(edited(change).error, 'invalid', String(change));
});

test('lives begun before families existed go on, and may marry', () => {
  const old = JSON.parse(readFileSync(new URL('./v1-saves.json', import.meta.url), 'utf8'));
  for (const save of old) {
    const { life, error } = parseSave(JSON.stringify(save), content);
    assert.equal(error, undefined, save.life.phase);
    assert.equal(life.character.name, save.life.character.name);
    assert.deepEqual(life.stats, save.life.stats);
    if (life.phase !== 'actions') continue;
    assert.ok(listActions({ ...life, age: 20 }, content).some((action) => action.id === 'match'));
    assert.ok(chooseAction(life, content, 'rest').age >= life.age);
  }
});

test('damaged or doctored families are refused', () => {
  const life = withFamily(adult(), [4, 20]);
  const parse = (change) => {
    const data = JSON.parse(serializeLife(life));
    change(data.life);
    return parseSave(JSON.stringify(data), content);
  };
  assert.deepEqual(parse(() => {}).life, life);
  const changes = [
    (l) => { delete l.family; },
    (l) => { delete l.lineage; },
    (l) => { l.family.spouse.bond = 'fort'; },
    (l) => { l.family.people[0].race = 'dragon'; },
    (l) => { l.family.people[0].stats = null; },
    (l) => { l.family.people[0].name = { html: '<b>' }; },
    (l) => { l.family.people = Array(500).fill(l.family.people[0]); },
    (l) => { l.lineage.generation = 7; },
    (l) => { l.home = { guardian: 3 }; },
    (l) => { l.news = [{ text: 'Rien', changes: [{ stat: 'luck', delta: 1 }] }]; },
  ];
  for (const change of changes) assert.equal(parse(change).error, 'invalid', String(change));
});
