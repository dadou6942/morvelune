import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adult, content, situation, withFamily } from './helpers.js';
import { chooseInFight, chooseOption, currentEvent, fightOptions, listChoices, withEvent } from '../js/engine/life.js';
import { roundOf } from '../js/ui/fight-panel.js';
import { sceneFor } from '../js/ui/scene/cast.js';
import { createDuel } from '../js/ui/scene/duel.js';
import { FOES } from '../js/ui/scene/foes.js';
import { Motion } from '../js/ui/scene/motion.js';

const FRAME = 30;

// Runs what `play` starts, frame after frame, and says how long it took.
async function run(motion, play) {
  let over = false;
  let time = 0;
  const done = play().then(() => { over = true; });
  while (!over && time < 20000) {
    motion.step(time, 40);
    time += FRAME;
    await new Promise(setImmediate);
  }
  await done;
  return time;
}

// Two who fight, without a canvas: poses are kept by name.
function fakeStage({ hero, others: [foe] }) {
  const motion = new Motion();
  const actor = ({ id, pose, weapon, turned = false }, x) => ({ id, pose, weapon, turned, x, dx: 0, dy: 0, flash: 0, fade: 0, half: 8, poses: { kneel: {} } });
  return { motion, extras: new Set(), scenery: { floor: 40 }, hero: actor(hero, 20), foe: actor(foe, 84), move: (who, steps) => motion.move(who, steps) };
}

// The start of a fight against `id`, or null when nobody meets them without a family story.
function fightWith(id, seed) {
  const event = content.events.find((item) => !item.cast && JSON.stringify(item).includes(`"foe":"${id}"`));
  if (!event) return null;
  const life = withFamily(adult({ race: 'orc' }), [9]);
  Object.assign(life.stats, { health: 100, gold: 100 });
  Object.assign(life, situation(event), { rng: seed });
  const met = withEvent(life, content, event.id);
  const { index } = listChoices(met, content, currentEvent(met, content)).find(({ branches }) => branches.some(({ foe }) => foe));
  const next = chooseOption(met, content, index);
  return next.phase === 'fight' ? next : null;
}

test('a move ends exactly where it goes, step after step, and can be skipped', async () => {
  const motion = new Motion();
  const thing = { x: 0, name: 'a' };
  const time = await run(motion, () => motion.move(thing, [{ to: { x: 10 }, ms: 100 }, { to: { x: 4, name: 'b' }, ms: 100 }]));
  assert.deepEqual([thing, motion.busy], [{ x: 4, name: 'b' }, false]);
  assert.ok(time >= 200 && time < 400, `${time} ms`);

  const skipped = motion.move(thing, [{ to: { x: 50 }, ms: 1e6 }]);
  motion.burst(0, 0, ['#fff'], 5);
  motion.skip();
  await skipped;
  await motion.move(thing, [{ to: { x: 60 }, ms: 1e6 }]);
  assert.deepEqual([thing.x, motion.busy], [60, false]);
});

test('each round is played in less than two seconds and ends on the picture to come', async () => {
  const seen = new Set();
  const foes = content.foes.map(({ id }) => id).filter((id) => fightWith(id, 7));
  assert.ok(foes.length >= 20, `${foes.length} foes`);
  for (const id of foes) {
    for (const [seed, brave] of [[7, false], [19, false], [31, true]]) {
      let life = fightWith(id, seed);
      if (brave) life.stats.strength = 95;
      for (let turn = 0; life?.phase === 'fight' && turn < 30; turn += 1) {
        const options = fightOptions(life, content);
        const option = options[brave ? turn % 2 && life.fight.stage === 'mercy' ? 1 : 0 : (turn * 3 + seed) % options.length];
        if (brave) life.stats.health = 100;
        const after = chooseInFight(life, content, option.index);
        if (after === life) continue;
        const told = [];
        const stage = fakeStage(sceneFor(life, content));
        const duel = createDuel(stage, (blow) => told.push(blow));
        const round = roundOf(life, option, after);
        const next = sceneFor(after, content);
        const words = `${id}, ${round.way}, ${round.success ? 'done' : 'failed'}, ${round.ending}`;
        duel.ready(round.way);
        const time = await run(stage.motion, () => duel.play({ ...round, next }));
        assert.ok(time <= 2000, `${words}: ${time} ms`);

        // What both sides lose in the picture is what the rules say.
        const lost = (side) => told.filter((blow) => blow.side === side).reduce((sum, { harm = 0 }) => sum + harm, 0);
        assert.deepEqual([lost('foe'), lost('you')], [round.success ? round.dealt : 0, round.harm], words);
        const [foe] = next.others;
        if (foe) assert.deepEqual([stage.foe.pose, stage.foe.turned, stage.foe.dx], [foe.pose, foe.turned, 0], words);
        if (round.ending !== 'fled') assert.equal(stage.hero.pose, next.hero.pose, words);
        seen.add(`${round.way} ${round.ending}`);
        life = after;
      }
    }
  }
  for (const way of ['strike', 'feint', 'parry', 'flee', 'yield', 'mercy']) assert.ok([...seen].some((name) => name.startsWith(way)), `${way}: ${[...seen]}`);
});

test('a foe who looks away is not about to strike', () => {
  const turned = Object.entries(FOES).filter(([, { moves }]) => moves.some((move) => move.turned));
  assert.ok(turned.length > 5);
  for (const [id, { moves }] of turned) assert.ok(moves.every((move) => !move.turned || !move.blow), id);
});
