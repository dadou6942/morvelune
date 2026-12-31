import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adult, content, newLife, withFamily } from './helpers.js';
import { parseSave, SAVE_VERSION, serializeLife } from '../js/engine/save.js';
import { chooseAction, chooseJob, chooseOption, currentEvent, listActions, listChoices, proceed, withEvent } from '../js/engine/life.js';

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

test('lives begun before fights existed go on, with bare hands', () => {
  const old = JSON.parse(readFileSync(new URL('./v2-saves.json', import.meta.url), 'utf8'));
  for (const save of old) {
    const { life, error } = parseSave(JSON.stringify(save), content);
    assert.equal(error, undefined, save.life.phase);
    assert.deepEqual(life.stats, save.life.stats);
    assert.deepEqual(life.gear, { weapon: null, armour: null });
    assert.deepEqual(parseSave(serializeLife(life), content).life, life);
    if (life.phase === 'event') {
      const options = listChoices(life, content, currentEvent(life, content));
      const fight = options.find((option) => option.branches.some((branch) => branch.foe));
      if (fight) assert.equal(chooseOption(life, content, fight.index).phase, 'fight');
    }
  }
});

test('lives begun before trades existed go on, free to choose one', () => {
  const old = JSON.parse(readFileSync(new URL('./v3-saves.json', import.meta.url), 'utf8'));
  for (const save of old) {
    const { life, error } = parseSave(JSON.stringify(save), content);
    assert.equal(error, undefined, save.life.phase);
    assert.deepEqual([life.stats, life.log], [save.life.stats, save.life.log]);
    assert.deepEqual([life.job, life.shop, life.journey], [null, null, null]);
    assert.ok(life.lineage.ancestors.every(({ job }) => job === null));
    assert.deepEqual(parseSave(serializeLife(life), content).life, life);
    if (life.phase === 'actions') assert.equal(chooseJob(life, content, 'farmer').job.id, 'farmer');
  }
});

test('lives begun before the brotherhood existed go on, with an empty notebook', () => {
  const old = JSON.parse(readFileSync(new URL('./v4-saves.json', import.meta.url), 'utf8'));
  for (const save of old) {
    const { life, error } = parseSave(JSON.stringify(save), content);
    assert.equal(error, undefined, save.life.phase);
    for (const key of ['stats', 'log', 'job', 'shop', 'journey']) assert.deepEqual(life[key], save.life[key], key);
    assert.equal(life.guild, null);
    assert.deepEqual(life.lineage.notebook, { clues: [], step: 0, ending: null });
    assert.ok(life.lineage.ancestors.every(({ guild }) => guild === null));
    assert.deepEqual(parseSave(serializeLife(life), content).life, life);
    if (life.phase === 'actions') assert.ok(chooseAction(life, content, 'rest').log.length > life.log.length);
  }
});

test('doctored ranks and notebooks are refused', () => {
  const parse = (change) => edited((data) => {
    data.life.guild = { rank: 1, missions: 1, refusals: 0 };
    data.life.lineage.notebook = { clues: [{ id: 'saw', by: 'Aldric', year: 331 }], step: 1, ending: null };
    change(data.life);
  }).error;
  assert.equal(parse(() => {}), undefined);
  for (const change of [
    (life) => { life.guild.rank = 9; },
    (life) => { life.guild.missions = -1; },
    (life) => { delete life.guild; },
    (life) => { life.lineage.notebook.clues[0].id = 'butter'; },
    (life) => { life.lineage.notebook.clues.push(life.lineage.notebook.clues[0]); },
    (life) => { life.lineage.notebook.clues[0].by = null; },
    (life) => { life.lineage.notebook.step = 12; },
    (life) => { life.lineage.notebook.ending = { id: 'happy', by: 'Aldric', year: 331 }; },
    (life) => { delete life.lineage.notebook; },
  ]) assert.equal(parse(change), 'invalid', String(change));
});

test('doctored fights and weapons are refused', () => {
  let life = adult();
  life.gear = { weapon: { id: 'axe', kills: 2, bearers: ['Aldric'] }, armour: { id: 'leather' } };
  life = chooseOption(withEvent(life, content, 'hanged_wood'), content, 1);
  const parse = (change) => {
    const data = JSON.parse(serializeLife(life));
    change(data.life);
    return parseSave(JSON.stringify(data), content);
  };
  assert.equal(life.phase, 'fight');
  assert.deepEqual(parse(() => {}).life, life);
  const changes = [
    (l) => { l.fight = null; },
    (l) => { l.fight.moves = [0, 99]; },
    (l) => { l.fight.vigor = 9999; },
    (l) => { l.fight.vigor = 0; },
    (l) => { l.fight.stage = 'mercy'; },
    (l) => { l.fight.stage = 'nap'; },
    (l) => { l.fight.index = 0; },
    (l) => { l.fight.lines = [{}]; },
    (l) => { l.current = null; },
    (l) => { l.phase = 'actions'; l.result = null; },
    (l) => { l.gear.weapon.id = 'fists'; },
    (l) => { l.gear.weapon.id = 'lightsaber'; },
    (l) => { l.gear.weapon.bearers = []; },
    (l) => { l.gear.armour = 'leather'; },
    (l) => { delete l.gear; },
    (l) => { l.battles.won = -1; },
  ];
  for (const change of changes) assert.equal(parse(change).error, 'invalid', String(change));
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
