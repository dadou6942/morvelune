import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adult, content, newLife, run, withFamily } from './helpers.js';
import { chooseOption, proceed, succeed, withEvent } from '../js/engine/life.js';
import { heirsOf } from '../js/engine/lineage.js';
import { parseSave, serializeLife } from '../js/engine/save.js';
import { heroOf, sceneFor } from '../js/ui/scene/cast.js';
import { createMoments, momentOf } from '../js/ui/scene/moments.js';
import { Motion } from '../js/ui/scene/motion.js';

const LONGEST = 3100;

const parent = (ages = [19, 9]) => {
  const life = withFamily(adult({ race: 'elf' }), ages);
  Object.assign(life.stats, { health: 70, gold: 80 });
  life.gear = { weapon: { id: 'axe', kills: 0, bearers: ['Aldric'] }, armour: { id: 'leather' } };
  return life;
};
const after = (life, id, index) => {
  const met = withEvent(life, content, id);
  return [met, chooseOption(met, content, index)];
};
const dying = (life, { pallor = false } = {}) => {
  const result = { title: 'Le froid', lines: ['Tu tombes.'], changes: [], notes: [], notices: [], fatal: { epitaph: 'Le froid.', pallor } };
  return { ...structuredClone(life), phase: 'outcome', result };
};
const buried = (life, how) => {
  const last = dying(life, how);
  return [last, proceed(last, content)];
};
const inherited = (life, how) => {
  const [, dead] = buried(life, how);
  return [dead, succeed(dead, content, heirsOf(dead)[0].id)];
};
const single = () => {
  const life = parent([]);
  life.family.spouse = null;
  return life;
};
const childless = () => {
  const life = parent([]);
  life.family.people = [];
  return life;
};

// What happens, and the moment it should be.
const TURNS = {
  'a birth': [[null, newLife()], 'birth'],
  'a year': [after(parent(), 'dust_tax', 0).slice(1).map((life) => [life, proceed(life, content)])[0], 'year'],
  'a wedding': [after(single(), 'matchmaking', 1), 'wedding'],
  'a child who weds': [after(parent([19]), 'child_in_love', 1), 'child_wedding'],
  'a child who is born': [after(parent(), 'birth', 0), 'newborn'],
  'a death by cold': [[parent(), dying(parent())], 'collapse'],
  'a grave': [buried(parent()), 'death'],
  'one taken by the dust': [buried(parent(), { pallor: true }), 'death'],
  'the last of a lineage': [buried(childless()), 'death'],
  'an heir who is grown up': [inherited(parent([19])), 'heir'],
  'an heir who is a child': [inherited(parent([9])), 'heir'],
  'an heir with no grave to visit': [inherited(parent([19]), { pallor: true }), 'heir'],
};

// A picture without a canvas: poses are kept by name.
function fakeStage({ hero, others, couple = null, dusk = 0 }) {
  const motion = new Motion();
  const make = ({ id, hero: isHero = false, pose, weapon = null, slung = false }, x) => ({
    id, isHero, stance: pose, weapon, slung, x, dx: 0, dy: 0, flash: 0, fade: 0, rise: 1, hidden: false, poseOf: (name) => name,
  });
  const actors = [...others, hero].filter(Boolean).map((actor, index) => make(actor, 30 + index * 20));
  const stage = {
    motion, actors, dusk, shown: 1, guests: [], canvas: { width: 131, height: 90 }, scenery: { floor: 70 }, veil: { dark: 0, wind: 0 },
    hero: actors.find(({ isHero }) => isHero),
    couple: couple?.map((name) => actors.find(({ id, isHero }) => (name === 'hero' ? isHero : id === name))),
    prepare() {},
    clear() { Object.assign(this.veil, { dark: 0, wind: 0 }); },
    enter(look, more) {
      const guest = Object.assign(make(look, 0), more);
      stage.guests.push(guest);
      return guest;
    },
    move: (who, steps) => motion.move(who, steps.map(({ to: { pose, ...to }, ...step }) => ({ to: pose ? { ...to, stance: pose } : to, ...step }))),
  };
  return stage;
}
const looks = ({ actors, dusk, veil }) => JSON.stringify([actors, dusk, veil]);

test('each great moment is recognised, and nothing else is played', () => {
  for (const [name, [[before, next], moment]] of Object.entries(TURNS)) assert.equal(momentOf(before, next), moment, name);
  const [met, told] = after(parent(), 'dust_tax', 0);
  assert.deepEqual([momentOf(parent(), met), momentOf(met, told)], [null, null]);
  assert.equal(momentOf(null, parent()), null, 'nothing has gone by when a life is only shown');
});

test('a moment ends on the picture that stays, soon enough, and can be skipped', async () => {
  for (const [name, [[, next], moment]] of Object.entries(TURNS)) {
    for (const hurried of [false, true]) {
      const stage = fakeStage(sceneFor(next, content));
      const expected = looks(stage);
      const { nightFalls, play } = createMoments(stage);
      const all = async () => {
        await nightFalls(moment);
        await play(moment, next);
      };
      if (hurried) {
        const done = all();
        stage.motion.skip();
        await done;
      } else {
        const time = await run(stage.motion, all);
        assert.ok(time > 300 && time < LONGEST, `${name}: ${time} ms`);
      }
      assert.equal(looks(stage), expected, name);
      assert.ok(stage.guests.every(({ fade }) => fade === 1), `${name}: someone is still there`);
    }
  }
});

test('a moment stops when another picture is shown', async () => {
  const [[, next], moment] = TURNS['a grave'];
  const stage = fakeStage(sceneFor(next, content));
  const done = createMoments(stage).play(moment, next);
  stage.shown += 1;
  stage.motion.skip();
  await done;
  assert.equal(stage.guests[0].fade, 0);
});

test('the dead are where the story says, and an heir begins there', () => {
  const seen = (name) => {
    const { place, others, dusk } = sceneFor(TURNS[name][0][1], content);
    return [place, others.map(({ id }) => id).join(' '), dusk > 0];
  };
  assert.deepEqual(seen('a grave'), ['graveyard', 'mound', false]);
  assert.deepEqual(seen('one taken by the dust'), ['hill', 'tracks', false]);
  assert.deepEqual(seen('the last of a lineage'), ['graveyard', 'mound', true]);
  assert.deepEqual(seen('an heir who is grown up'), ['graveyard', 'mound', false]);
  assert.deepEqual(seen('an heir with no grave to visit'), ['hill', 'tracks', false]);

  // The last of three: only those who were buried have a stone.
  const [, second] = inherited(parent([19]), { pallor: true });
  const [, third] = inherited(withFamily(second, [18]));
  third.family.people = [];
  assert.equal(sceneFor(buried(third)[1], content).others.map(({ id }) => id).join(' '), 'mound stone');
});

test('a wedding brings two together, and a newborn is held', () => {
  const scene = (name) => sceneFor(TURNS[name][0][1], content);
  assert.deepEqual([scene('a wedding').place, scene('a wedding').couple], ['chapel', ['hero', 'spouse']]);
  assert.deepEqual(scene('a child who weds').couple, ['child', 'partner']);
  assert.equal(scene('a child who is born').hero.weapon, 'bundle');
  assert.equal(heroOf(TURNS['a child who is born'][0][1]).weapon, 'axe');
});

test('a save keeps the moment of an outcome, and a wrong one is refused', () => {
  for (const [name, [[, next]]] of Object.entries(TURNS)) assert.equal(parseSave(serializeLife(next), content).error, undefined, name);
  const [, wedded] = TURNS['a wedding'][0];
  const old = structuredClone(wedded);
  delete old.result.from.moment;
  assert.equal(parseSave(serializeLife(old), content).error, undefined);
  wedded.result.from.moment = 'coronation';
  assert.ok(parseSave(serializeLife(wedded), content).error);
});
