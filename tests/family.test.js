import test from 'node:test';
import assert from 'node:assert/strict';
import { adult, content, inEvent, withFamily } from './helpers.js';
import {
  chooseAction, chooseOption, currentEvent, eventText, listActions, listChoices, previewUpkeep, proceed, setWish, succeed,
} from '../js/engine/life.js';
import {
  birthChance, birthChanceWith, childrenAtHome, familyGold, findPerson, livingChildren, passFamilyYear,
} from '../js/engine/family.js';
import { heirsOf, heirStats } from '../js/engine/lineage.js';

const ids = (list) => list.map((item) => item.id);

function dead(life, { pallor = false } = {}) {
  return { ...structuredClone(life), phase: 'dead', current: null, result: null, death: { age: life.age, epitaph: 'Mort.', pallor, remarks: [] } };
}

test('looking for a match needs eighteen years and no spouse', () => {
  const young = { ...adult(), age: 17 };
  assert.ok(!ids(listActions(young, content)).includes('match'));
  assert.ok(ids(listActions(adult(), content)).includes('match'));
  const married = withFamily(adult());
  assert.ok(!ids(listActions(married, content)).includes('match'));
  assert.ok(ids(listActions(married, content)).includes('kin'));
  assert.ok(!ids(listActions(adult(), content)).includes('kin'));
  assert.equal(chooseAction(young, content, 'match'), young);
});

test('three different matches, shown before choosing, and the chosen one is the one married', () => {
  const life = chooseAction(adult({}, 5), content, 'match');
  assert.equal(currentEvent(life, content).id, 'matchmaking');
  const options = listChoices(life, content, currentEvent(life, content));
  const people = options.map((option) => option.person).filter(Boolean);
  assert.equal(new Set(people.map((person) => person.name)).size, 3);
  assert.ok(people.every((person) => person.age >= 18 && person.gender === 'female'));
  const after = chooseOption(life, content, 0);
  assert.equal(after.family.spouse.name, people[0].name);
  assert.deepEqual(after.result.changes.find((change) => change.stat === 'gold')?.delta, people[0].dowry);
});

test('one may look for anyone', () => {
  const life = setWish(adult({}, 3), { seeks: 'male' });
  const event = chooseAction(life, content, 'match');
  assert.ok(event.current.strangers.every((person) => person.gender === 'male'));
  assert.equal(birthChanceWith(event, content, event.current.strangers[0]), 0);
});

test('births follow age, affection and the wish of the couple', () => {
  const life = withFamily(adult());
  assert.equal(birthChance(life, content), 22);
  assert.equal(birthChance(setWish(life, { wish: false }), content), 0);
  life.family.spouse.bond = 10;
  assert.equal(birthChance(life, content), 11);
  life.family.spouse.age = 50;
  assert.equal(birthChance(life, content), 0);
});

test('announced births are the real births', () => {
  let births = 0;
  const tries = 1500;
  for (let seed = 0; seed < tries; seed += 1) {
    const after = chooseAction(withFamily(adult({}, seed * 977), []), content, 'work');
    if (after.current?.eventId === 'birth') births += 1;
  }
  assert.ok(Math.abs((100 * births) / tries - 22) < 4, `${(100 * births) / tries} %`);
});

test('a newborn gets the chosen name and takes after its parents', () => {
  const life = inEvent(withFamily(adult({}, 8), []), 'birth');
  const [first] = life.current.names;
  const after = chooseOption(life, content, 0);
  const [child] = livingChildren(after);
  assert.equal(child.name, first);
  assert.equal(child.age, 0);
  assert.ok([life.character.race, 'orc'].includes(child.race));
  assert.match(after.result.lines[0], new RegExp(first));
});

test('children cost gold until they are grown, a spouse may bring some', () => {
  assert.equal(familyGold(withFamily(adult(), [3, 8, 20]), content), 0);
  const gold = (life) => previewUpkeep({ ...life, stats: { ...life.stats, gold: 30 } }, content).changes.find((c) => c.stat === 'gold')?.delta;
  assert.equal(gold(withFamily(adult(), [3, 8, 9, 10])), gold(adult()) - 2);
});

test('at seven, a child goes to school, and learns there', () => {
  let life = withFamily(adult({}, 2), [7]);
  life.family.wish = false;
  life = chooseAction(life, content, 'rest');
  assert.equal(currentEvent(life, content).id, 'school');
  life = proceed(chooseOption(life, content, 2), content);
  const [child] = life.family.people;
  assert.equal(child.school, 'temple');
  const before = { ...child.stats };
  passFamilyYear(life, content);
  assert.equal(child.stats.will - before.will, 3);
  assert.equal(child.stats.strength - before.strength, 1);
});

test('a young child only dies in an event, never behind the scenes', () => {
  for (let seed = 0; seed < 300; seed += 1) {
    const life = withFamily(adult({}, seed), [1, 3, 5]);
    for (let year = 0; year < 7; year += 1) passFamilyYear(life, content);
    assert.equal(childrenAtHome(life).length, 3);
  }
});

test('a child who dies stays in the story of that year, then only in the family tree', () => {
  let life = inEvent(withFamily(adult({}, 4), [3]), 'child_fever');
  for (let rng = 0; ; rng += 1) {
    const after = chooseOption({ ...life, rng }, content, 2);
    if (after.result.kind !== 'failure') continue;
    life = after;
    break;
  }
  const [child] = life.family.people;
  assert.equal(child.state, 'dead');
  assert.match(life.result.lines[0], new RegExp(child.name));
  assert.equal(livingChildren(life).length, 0);
  assert.deepEqual(heirsOf(life), []);
});

test('a spouse who leaves is gone but still named', () => {
  const unhappy = withFamily(adult());
  unhappy.family.spouse.bond = 10;
  const life = inEvent(unhappy, 'spouse_leaving');
  const { name } = life.family.spouse;
  const after = chooseOption(life, content, 2);
  assert.equal(after.family.spouse, null);
  assert.equal(after.family.late, null);
  assert.match(after.result.lines[0], new RegExp(name));
});

test('heirs: children first, even those who left; grandchildren only without them', () => {
  const life = withFamily(adult(), [3, 20]);
  const [small, grown] = life.family.people;
  const grandchild = { ...small, id: 77, name: 'Petit', parent: grown.id };
  life.family.people.push(grandchild);
  assert.deepEqual(ids(heirsOf(life)), [grown.id, small.id]);
  grown.state = 'away';
  assert.equal(heirsOf(life).length, 2);
  assert.equal(heirStats(life, content, grown).gold, content.balance.inheritance.savings);
  grown.state = small.state = 'dead';
  assert.deepEqual(ids(heirsOf(life)), [77]);
});

test('an heir receives the good and the bad', () => {
  const life = { ...withFamily(adult(), [3, 20]), age: 45 };
  life.stats = { ...life.stats, gold: 50, reputation: 40, corruption: 60 };
  life.queue = [{ event: 'buyer_returns', age: 48, inherited: false }, { event: 'own_funeral', age: 46, inherited: false }];
  const [, grown] = life.family.people;
  const shown = heirStats(life, content, grown);
  const heir = succeed(dead(life), content, grown.id);
  assert.deepEqual(heir.stats, shown);
  assert.equal(shown.gold, 20 + content.balance.inheritance.savings);
  assert.equal(heir.age, 20);
  assert.equal(heir.phase, 'actions');
  assert.equal(heir.born, life.born + 25);
  assert.equal(heir.character.name, `${grown.name} Morne`);
  assert.deepEqual(heir.queue, [{ event: 'buyer_returns', age: 23, inherited: true }]);
  assert.equal(heir.family.siblings.length, 1);
  assert.equal(heir.lineage.generation, 2);
  assert.equal(heir.lineage.ancestors[0].name, 'Aldric Morne');
});

test('an inherited trouble tells whose fault it is', () => {
  const life = { ...withFamily(adult(), [20]), age: 45, queue: [{ event: 'shard_opens', age: 46, inherited: false }] };
  let heir = succeed(dead(life), content, life.family.people[0].id);
  heir = { ...heir, age: 21, stats: { ...heir.stats, gold: 60 } };
  heir = chooseAction(heir, content, 'rest');
  assert.equal(currentEvent(heir, content).id, 'shard_opens');
  assert.match(eventText(heir, content), /ton père gardait près du feu/);
});

test('a child heir lives the rest of childhood', () => {
  const life = { ...withFamily(adult({}, 6), [8, 2]), age: 40 };
  let heir = succeed(dead(life), content, life.family.people[0].id);
  assert.equal(heir.phase, 'birth');
  assert.ok(heir.childhoodAges.every((age) => age > 8 && age <= 13) && heir.childhoodAges.length === 2);
  while (heir.phase !== 'actions') heir = heir.phase === 'event' ? chooseOption(heir, content, 0) : proceed(heir, content);
  assert.equal(heir.age, 14);
  assert.equal(heir.family.siblings[0].age, 8);
});

test('a married heir keeps spouse and children', () => {
  const life = { ...withFamily(adult(), [28]), age: 50 };
  const [grown] = life.family.people;
  grown.partner = { ...life.family.spouse, id: 60, name: 'Lioba', age: 27, partner: null };
  life.family.people.push({ ...grown, id: 61, name: 'Odon', age: 3, parent: grown.id, partner: null });
  const heir = succeed(dead(life), content, grown.id);
  assert.equal(heir.family.spouse.name, 'Lioba');
  assert.deepEqual(livingChildren(heir).map((p) => p.name), ['Odon']);
  assert.ok(findPerson(heir, 61));
});

test('founders cannot pass on being an orphan or a bastard, but trades run in the family', () => {
  const heirOf = (origin) => {
    const life = { ...withFamily(adult({ origin }), [20]), age: 45 };
    return succeed(dead(life), content, life.family.people[0].id).character.origin;
  };
  assert.equal(heirOf('orphan'), 'settled');
  assert.equal(heirOf('gravedigger'), 'gravedigger');
});

test('only the dead are succeeded, and only by an heir', () => {
  const life = withFamily(adult());
  assert.equal(succeed(life, content, life.family.people[0].id), life);
  const over = dead(life);
  assert.equal(succeed(over, content, 12345), over);
});
