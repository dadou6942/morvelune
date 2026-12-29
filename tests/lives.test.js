// Whole lives, played by machines: nobody gets stuck, saves always reload,
// and people die at about the age the game promises.

import test from 'node:test';
import assert from 'node:assert/strict';
import { content } from './helpers.js';
import { parseSave, serializeLife } from '../js/engine/save.js';
import { nextRandom } from '../js/engine/rng.js';
import { players, playLife } from '../tools/autoplay.js';

function seeded(seed) {
  const source = { rng: seed };
  return () => nextRandom(source);
}

function playMany(count, player, seed, onStep) {
  const random = seeded(seed);
  return Array.from({ length: count }, () => playLife(content, { player, random, onStep }));
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

test('every event happens to someone', () => {
  const seen = new Set();
  for (const life of playMany(400, players.random, 11)) Object.keys(life.seen).forEach((id) => seen.add(id));
  assert.deepEqual(content.events.map((event) => event.id).filter((id) => !seen.has(id)), []);
});

test('stats stay within their limits and every step survives a save', () => {
  playMany(25, players.random, 12, (life) => {
    for (const { id, min, max } of content.stats) {
      assert.ok(life.stats[id] >= min && life.stats[id] <= max, `${id} = ${life.stats[id]}`);
    }
    assert.deepEqual(parseSave(serializeLife(life), content).life, life);
  });
});

test('someone who looks after themselves dies around 45 to 55', () => {
  const age = median(playMany(400, players.curious, 13).map((life) => life.age));
  assert.ok(age >= 45 && age <= 55, `median ${age}`);
});

test('reading every number helps, but nobody lives forever', () => {
  const ages = playMany(200, players.careful, 14).map((life) => life.age);
  assert.ok(median(ages) >= 52 && median(ages) <= 62, `median ${median(ages)}`);
  assert.ok(Math.max(...ages) < 90);
});

test('a quiet life does not repeat its quiet years', () => {
  for (const life of playMany(60, players.careful, 15)) {
    const quiet = life.usedQuiet;
    assert.equal(new Set(quiet).size, quiet.length);
  }
});
