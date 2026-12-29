import assert from 'node:assert/strict';
import test from 'node:test';
import { shareEffects } from '../js/ui/effects.js';
import { currentEvent, listChoices, withEvent } from '../js/engine/life.js';
import { adult, content, withFamily } from './helpers.js';

const branch = (changes, notes = []) => ({ kind: 'certain', changes, notes });
const gold = { stat: 'gold', delta: -2 };
const joy = { stat: 'sanity', delta: 8 };

test('what every choice does is told once', () => {
  const { shared, options } = shareEffects([{ branches: [branch([gold, joy])] }, { branches: [branch([joy, gold]), branch([gold])] }]);
  assert.deepEqual(shared.changes, [gold]);
  assert.deepEqual(options.map((option) => option.branches.map((b) => b.changes)), [[[joy]], [[joy], []]]);
});

test('different amounts, a single choice or a fight stay on their buttons', () => {
  const different = [{ branches: [branch([gold])] }, { branches: [branch([{ ...gold, delta: -3 }])] }];
  assert.equal(shareEffects(different).options, different);
  const single = [{ branches: [branch([gold])] }];
  assert.equal(shareEffects(single).options, single);
  const fight = [{ branches: [branch([gold])] }, { branches: [{ ...branch([gold]), foe: { name: 'Le bandit' } }] }];
  assert.equal(shareEffects(fight).options, fight);
});

test('the names of a newborn do not repeat the price of the birth', () => {
  const life = withEvent(withFamily(adult()), content, 'birth');
  const choices = listChoices(life, content, currentEvent(life, content));
  const { shared, options } = shareEffects(choices);
  assert.ok(shared.changes.some(({ stat }) => stat === 'gold'));
  assert.ok(options.every((option) => option.branches.every((b) => b.changes.length === 0)));
});
