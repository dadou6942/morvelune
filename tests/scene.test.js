import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adult, content, newLife, withFamily } from './helpers.js';
import { chooseInFight, chooseOption, currentEvent, fightOptions, listChoices, withEvent } from '../js/engine/life.js';
import { parseSave, serializeLife } from '../js/engine/save.js';
import { isKnown, PLACES, sceneFor } from '../js/ui/scene/cast.js';
import { FOES } from '../js/ui/scene/foes.js';
import { FOLK } from '../js/ui/scene/folk.js';
import { BEAST_POSES } from '../js/ui/scene/beast.js';
import { makeFigure, POSES, WEAPONS } from '../js/ui/scene/figure.js';
import { OUTDOORS } from '../js/ui/scene/outdoors.js';
import { INDOORS } from '../js/ui/scene/indoors.js';

const armed = () => {
  const life = withFamily(adult({ race: 'elf' }), [9]);
  life.stats.gold = 100;
  life.gear = { weapon: { id: 'axe', kills: 0, bearers: ['Aldric'] }, armour: { id: 'leather' } };
  return life;
};

test('every place has a name and someone to paint it', () => {
  assert.deepEqual(Object.keys({ ...OUTDOORS, ...INDOORS }).sort(), Object.keys(PLACES).sort());
});

test('every event takes place somewhere, among people and things that are drawn', () => {
  for (const event of content.events) {
    assert.ok(PLACES[event.place], `${event.id}: ${event.place}`);
    assert.ok((event.with ?? []).length <= 3, `${event.id} has room for three`);
    for (const id of event.with ?? []) {
      assert.ok(isKnown(id, event), `${event.id}: ${id}`);
      assert.ok(!id.includes(':') || POSES[id.split(':')[1]], `${event.id}: ${id}`);
    }
  }
});

test('every foe, weapon and armour of the game is drawn', () => {
  for (const { id } of content.foes) assert.ok(FOES[id], id);
  for (const { id } of content.weapons) assert.ok(id in WEAPONS, id);
  for (const { who, pose, weapon, beast } of [...Object.values(FOLK), ...Object.values(FOES)]) {
    if (beast) continue;
    assert.ok(pose in POSES && weapon in WEAPONS, who.name);
    assert.ok(makeFigure(who)(POSES[pose], { weapon }).pixels.length > 100, who.name);
  }
  const plain = makeFigure({ name: 'Aldric' })(POSES.stand).pixels;
  for (const { id } of content.armours) {
    assert.notDeepEqual(makeFigure({ name: 'Aldric', armour: id })(POSES.stand).pixels, plain, id);
  }
});

test('every blow of a foe is drawn before it lands, and what does no harm has no blow', () => {
  for (const { id, moves } of content.foes) {
    const { beast, down, moves: drawn } = FOES[id];
    const poses = beast ? BEAST_POSES : POSES;
    assert.equal(drawn.length, moves.length, id);
    assert.ok(down in poses, id);
    drawn.forEach(({ pose, blow, weapon = 'fists' }, index) => {
      assert.ok(pose in poses && weapon in WEAPONS, `${id} ${index}: ${pose}`);
      assert.equal(blow in poses, moves[index].harm > 0, `${id} ${index}: ${blow}`);
    });
  }
});

test('the character is shown as they are, and keeps their weapon away until a fight', () => {
  const life = armed();
  const { place, hero, others } = sceneFor(life, content);
  assert.equal(place, 'hill');
  assert.deepEqual([hero.who.race, hero.who.age, hero.who.armour, hero.weapon, hero.slung], ['elf', 20, 'leather', 'axe', true]);
  assert.deepEqual(others, []);
});

test('a birth, an heir and a death have their own picture', () => {
  assert.deepEqual([sceneFor(newLife(), content)].map(({ place, hero }) => [place, hero]), [['home', null]]);
  const dead = { ...armed(), phase: 'dead', death: { pallor: false } };
  assert.deepEqual([sceneFor(dead, content).place, sceneFor(dead, content).hero], ['graveyard', null]);
  assert.equal(sceneFor({ ...dead, death: { pallor: true } }, content).place, 'hill');
});

test('an outcome stays where its event took place, even once saved', () => {
  const event = content.events.find(({ id }) => id === 'dust_tax');
  const before = withEvent(armed(), content, event.id);
  assert.deepEqual(sceneFor(before, content).others.map(({ id }) => id), event.with);
  const after = chooseOption(before, content, 0);
  const { life } = parseSave(serializeLife(after), content);
  assert.equal(sceneFor(life, content).place, event.place);
  assert.deepEqual(sceneFor(life, content).others.map(({ id }) => id), event.with);

  const older = structuredClone(after);
  delete older.result.from;
  assert.equal(sceneFor(parseSave(serializeLife(older), content).life, content).place, 'market');
  for (const from of [{ eventId: 'nowhere', cast: {}, foe: null }, { eventId: event.id, cast: {}, foe: 'nobody' }]) {
    const broken = structuredClone(after);
    broken.result.from = from;
    assert.equal(parseSave(serializeLife(broken), content).error, 'invalid');
  }
});

test('a fight shows its foe, with the weapon in hand', () => {
  let life = withEvent(armed(), content, 'hanged_wood');
  life = chooseOption(life, content, listChoices(life, content, currentEvent(life, content)).find(({ branches }) => branches[0].foe).index);
  for (let round = 0; life.phase === 'fight' && round < 200; round += 1) {
    const { place, hero, others } = sceneFor(life, content);
    assert.deepEqual([place, hero.slung, others.map(({ id }) => id)], ['wood', false, ['bandit']]);
    const { stage, moves } = life.fight;
    assert.equal(others[0].pose, stage === 'round' ? FOES.bandit.moves[moves[0]].pose : FOES.bandit.down);
    life.stats.health = 100;
    life = chooseInFight(life, content, 0);
  }
  assert.equal(life.phase, 'outcome');
  assert.equal(sceneFor(life, content).place, 'wood');
});

test('mercy is seen in the picture, and stays so once saved', () => {
  let life = withEvent(armed(), content, 'hanged_wood');
  life = chooseOption(life, content, listChoices(life, content, currentEvent(life, content)).find(({ branches }) => branches[0].foe).index);
  for (let round = 0; life.fight.stage === 'round' && round < 200; round += 1) {
    life.stats.health = 100;
    life = chooseInFight(life, content, 0);
  }
  assert.equal(life.fight.stage, 'mercy');
  const seen = fightOptions(life, content).map(({ index }) => {
    const after = parseSave(serializeLife(chooseInFight(life, content, index)), content).life;
    return `${after.gear.weapon.kills > life.gear.weapon.kills ? 'killed' : 'spared'}: ${sceneFor(after, content).others[0].pose}`;
  });
  assert.deepEqual([...new Set(seen)].sort(), ['killed: fall', 'spared: weary']);

  const broken = chooseInFight(life, content, 0);
  broken.result.from.spared = 'maybe';
  assert.equal(parseSave(serializeLife(broken), content).error, 'invalid');
});

test('relatives are drawn from the family, whatever part they play', () => {
  const life = armed();
  const { spouse, siblings, people: [child] } = life.family;
  const parts = { spouse, sibling: siblings[0] };
  for (const event of content.events.filter(({ cast }) => cast)) {
    const cast = Object.fromEntries(Object.keys(event.cast).map((role) => [role, (parts[role] ?? child).id]));
    const { others } = sceneFor({ ...life, phase: 'event', current: { eventId: event.id, cast } }, content);
    assert.equal(others.length, event.with.length, event.id);
    for (const { id, who } of others) if (cast[id]) assert.equal(who.name, (parts[id] ?? child).name, event.id);
  }
});
