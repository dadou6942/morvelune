// Whole lineages, played by machines: heirs follow each other, and one day nobody is left.

import test from 'node:test';
import assert from 'node:assert/strict';
import { content } from './helpers.js';
import { parseSave, serializeLife } from '../js/engine/save.js';
import { nextRandom } from '../js/engine/rng.js';
import { heirsOf } from '../js/engine/lineage.js';
import { players, playLineage } from '../tools/autoplay.js';

function seeded(seed) {
  const source = { rng: seed };
  return () => nextRandom(source);
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

test('every event happens to someone', () => {
  const seen = new Set();
  const random = seeded(11);
  for (let i = 0; i < 110; i += 1) {
    for (const life of playLineage(content, { player: i % 3 ? players.curious : players.seeker, random, maxGenerations: 8 })) Object.keys(life.seen).forEach((id) => seen.add(id));
  }
  assert.deepEqual(content.events.map((event) => event.id).filter((id) => !seen.has(id)), []);
});

test('a lineage goes on for a few lives, and always ends for want of an heir', () => {
  const random = seeded(16);
  const lengths = [];
  for (let i = 0; i < 40; i += 1) {
    const lives = playLineage(content, { player: players.curious, random, maxGenerations: 60 });
    lengths.push(lives.length);
    if (lives.length < 60) assert.equal(heirsOf(lives.at(-1)).length, 0);
    lives.forEach((life, index) => {
      assert.equal(life.lineage.generation, index + 1);
      assert.equal(life.lineage.ancestors.length, index);
      if (index) assert.ok(life.born + life.log[0].age === lives[index - 1].born + lives[index - 1].age, 'time never goes back');
    });
  }
  assert.ok(median(lengths) >= 4 && median(lengths) <= 12, `median ${median(lengths)}`);
});

test('every step of a lineage survives a save', () => {
  const random = seeded(17);
  for (let i = 0; i < 6; i += 1) {
    playLineage(content, { player: players.curious, random, maxGenerations: 5, onStep: (life) => {
      assert.deepEqual(parseSave(serializeLife(life), content).life, life);
    } });
  }
});
