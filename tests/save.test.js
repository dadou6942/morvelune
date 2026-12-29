import test from 'node:test';
import assert from 'node:assert/strict';
import { content, newLife } from './helpers.js';
import { parseSave, SAVE_VERSION, serializeLife } from '../js/engine/save.js';
import { chooseOption, currentEvent, listChoices, proceed } from '../js/engine/life.js';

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
