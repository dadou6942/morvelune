// The writing is data, so a typo in it is a bug: these tests read every text.

import test from 'node:test';
import assert from 'node:assert/strict';
import { content } from './helpers.js';
import { fillText } from '../js/engine/text.js';
import { hasIcon } from '../js/ui/icons.js';

const statIds = new Set(content.stats.map((stat) => stat.id));
const ROLES = ['foe', 'spouse', 'late', 'child', 'away', 'grandchild', 'sibling', 'suitor', 'suitorA', 'suitorB', 'suitorC', 'foundling', 'newborn'];
const tokens = {
  name: 'Nom', founder: 'Aldric', weapon: 'ta hache', age: 9, guardian: 'le tuteur', elder: 'la doyenne', parent: 'ton père', name1: 'Un', name2: 'Deux', name3: 'Trois',
};
for (const role of ROLES) Object.assign(tokens, { [role]: 'Ondine', [`${role}Age`]: '9 ans', [`${role}Partner`]: 'Odon' });
const gendersOf = (gender) => Object.fromEntries([...ROLES, 'parent'].map((role) => [role, gender]));

// Texts of an event may only name the people it calls.
function* namedIn(value) {
  for (const [, text] of everyText(value)) {
    for (const [, inside] of text.matchAll(/\{([^{}]*)\}/g)) {
      const role = inside.match(/^(\w+):/)?.[1] ?? (inside.includes('|') ? null : inside.replace(/^(de|que) /, ''));
      if (role) yield [role.charAt(0).toLowerCase() + role.slice(1), text];
    }
  }
}

function outcomesOf(choice) {
  return choice.check ? [choice.success, choice.failure] : [choice.outcome];
}

// A fight has its own outcomes, and so has a beaten foe.
const fightsOf = (event) => event.choices.flatMap(outcomesOf).map((outcome) => outcome.fight).filter(Boolean);
const fightOutcomes = ({ win, fled, yielded }) => [win, fled, yielded].filter(Boolean);
const mercies = Object.values(content.combat.mercy).flatMap(({ choices }) => choices);

function* everyText(value, path = '') {
  if (typeof value === 'string') yield [path, value];
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) yield* everyText(item, `${path}/${key}`);
  }
}

function assertEffects(effects = {}, where) {
  for (const [stat, delta] of Object.entries(effects)) {
    assert.ok(statIds.has(stat), `${where}: unknown stat ${stat}`);
    assert.ok(Number.isInteger(delta) && delta !== 0, `${where}: bad value for ${stat}`);
  }
}

test('identifiers are unique', () => {
  for (const list of [content.events, content.races, content.origins, content.qualities, content.flaws, content.actions, content.quietYears, content.schools,
    content.foes, content.weapons, content.armours, content.jobs, content.trade.deals, content.quest.clues, content.quest.steps, content.quest.endings]) {
    const ids = list.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('there are at least 20 events and 40 quiet years', () => {
  assert.ok(content.events.length >= 20, String(content.events.length));
  assert.ok(content.quietYears.length >= 40, String(content.quietYears.length));
});

test('every text resolves for both genders', () => {
  for (const [path, text] of everyText(content)) {
    for (const gender of ['male', 'female']) {
      const filled = fillText(text, gender, tokens, gendersOf(gender));
      assert.ok(!/[{}|]/.test(filled), `${path}: ${filled}`);
      assert.ok(!/ {2}|\bde le\b|\bà le\b|\bde [AEIOUYÉ]|\bque [AEIOUYÉ]/.test(filled), `${path}: ${filled}`);
    }
    assert.ok(!/(\bde|\bà) \{(guardian|elder)\}/.test(text), `${path}: contraction needed`);
  }
});

test('texts shown before birth do not depend on gender', () => {
  const shownRaw = [...content.races, ...content.origins, ...content.qualities, ...content.flaws]
    .flatMap(({ text, rule = '' }) => [text, rule])
    .concat(content.balance.pallorStages.flatMap(({ name, summary }) => [name, summary]));
  for (const text of shownRaw) assert.ok(!text.includes('{'), text);
});

test('every event is complete', () => {
  const ids = new Set(content.events.map((event) => event.id));
  const gearIds = new Set([...content.weapons, ...content.armours].map((item) => item.id));
  for (const event of content.events) {
    assert.ok(event.title && (event.text || event.texts.length >= 3), event.id);
    assert.ok(event.choices.length >= 2, event.id);
    assert.ok(event.choices.some((choice) => !choice.requires && !choice.needsGold), `${event.id}: could be a dead end`);
    for (const choice of event.choices) {
      const where = `${event.id} / ${choice.text}`;
      assert.ok(choice.text && !/[.!]$/.test(choice.text), where);
      if (choice.check) {
        const { stat, difficulty, chance } = choice.check;
        assert.ok(chance === undefined ? statIds.has(stat) && Number.isInteger(difficulty) : chance >= 5 && chance <= 95, where);
      }
      for (const outcome of outcomesOf(choice)) {
        assert.ok(outcome?.text || outcome?.texts.length > 1, where);
        assertEffects(outcome.effects, where);
        const canKill = (outcome.effects?.health ?? 0) < 0;
        assert.equal(Boolean(outcome.death?.text && outcome.death?.epitaph), canKill, `${where}: death text`);
        if (outcome.effects?.gold < 0 && !choice.check) {
          // A price must be affordable; a flight or a loss may simply empty the purse.
          assert.ok(choice.needsGold === undefined || choice.needsGold >= -outcome.effects.gold, where);
        }
        if (outcome.schedule) assert.ok(ids.has(outcome.schedule.event), where);
        if (outcome.gear) assert.ok(gearIds.has(outcome.gear), where);
        if (outcome.fight) assert.equal(outcome.effects, undefined, `${where}: the fight comes first`);
      }
    }
  }
});

test('family events only name people they call, and only act on them', () => {
  const common = new Set(['weapon', 'name', 'age', 'guardian', 'elder', 'name1', 'name2', 'name3']);
  const operations = new Set(['bond', 'marry', 'dies', 'leaves', 'returns', 'teach', 'school', 'adopt', 'birth', 'weds']);
  for (const event of content.events) {
    const roles = Object.keys(event.cast ?? {});
    const known = new Set([...common, ...roles, ...roles.map((role) => `${role}Age`)]);
    if (event.requires?.heir) known.add('parent');
    const { heirText, ...own } = event;
    for (const [role, text] of namedIn(own)) assert.ok(known.has(role), `${event.id}: ${role} in ${text}`);
    for (const [role, text] of namedIn(heirText ?? '')) assert.ok(role === 'parent' || known.has(role), text);
    for (const { family = {} } of [...event.choices.flatMap(outcomesOf), ...fightsOf(event).flatMap(fightOutcomes)]) {
      for (const [operation, value] of Object.entries(family)) {
        assert.ok(operations.has(operation), `${event.id}: ${operation}`);
        const targets = typeof value === 'string' ? [value] : typeof value === 'object' ? Object.keys(value) : [];
        assert.ok(targets.every((role) => role === 'everyone' || roles.includes(role)), `${event.id}: ${targets}`);
      }
    }
  }
});

test('a child in danger always has several ways out, one of them free, and there is an event for every age', () => {
  const dangers = content.events.filter((event) => event.stage === 'danger');
  for (const event of dangers) {
    assert.ok(event.choices.every((choice) => choice.check), event.id);
    assert.ok(event.choices.some((choice) => !choice.needsGold), event.id);
  }
  const [from, to] = content.balance.family.dangerAges;
  for (let age = from; age <= to; age += 1) {
    assert.ok(dangers.some(({ cast }) => age >= cast.child.age[0] && age <= cast.child.age[1]), String(age));
  }
});

test('nobody marries before eighteen', () => {
  assert.ok(content.balance.family.marriage.minAge >= 18);
  assert.ok(content.actions.find((action) => action.id === 'match').requires.age[0] >= 18);
  for (const event of content.events) {
    if (Object.keys(event.cast ?? {}).includes('suitor')) assert.ok(event.requires.age[0] >= 18, event.id);
    if (event.choices.flatMap(outcomesOf).some((outcome) => outcome.family?.weds)) assert.ok(event.cast.child.age[0] >= 18, event.id);
  }
});

test('the family stories cover all the news', () => {
  for (const { texts, effects } of Object.values(content.familyStories.news)) {
    assert.ok(texts.length >= 2);
    assertEffects(effects, 'news');
    assert.ok(!effects.health && !effects.corruption, 'news cannot kill');
  }
});

test('every sequel is promised by some choice', () => {
  const promised = new Set(
    [...content.events.flatMap((event) => event.choices.flatMap(outcomesOf)), ...mercies.map((choice) => choice.outcome)]
      .map((outcome) => outcome.schedule?.event),
  );
  for (const event of content.events.filter((item) => item.sequel)) assert.ok(promised.has(event.id), event.id);
});

test('every childhood year has enough events to choose from', () => {
  for (const [from, to] of content.balance.childhoodSlots) {
    for (let age = from; age <= to; age += 1) {
      const open = content.events.filter(
        ({ stage, requires }) => stage === 'childhood' && age >= requires.age[0] && age <= requires.age[1],
      );
      assert.ok(open.length >= 3, `age ${age}: ${open.length}`);
    }
  }
});

test('actions and traits only use known stats', () => {
  for (const action of content.actions) {
    assertEffects(action.effects, action.id);
    assert.ok(action.texts.length >= 5, action.id);
  }
  for (const item of [...content.races, ...content.origins, ...content.qualities, ...content.flaws]) {
    assertEffects(item.start, item.id);
    assertEffects(item.yearly, item.id);
  }
});

test('every fight is against someone, from sixteen on, and only the fight itself can kill', () => {
  for (const event of content.events) {
    for (const fight of fightsOf(event)) {
      const foe = content.foes.find((item) => item.id === fight.foe);
      assert.ok(foe, `${event.id}: ${fight.foe}`);
      assert.ok(event.sequel || ['hunt', 'road', 'mission', 'quest'].includes(event.stage) || event.requires.age[0] >= content.combat.minAge, event.id);
      assert.ok(fight.win, event.id);
      if (foe.relative) assert.ok(event.cast[foe.relative].age[0] >= content.combat.minAge, event.id);
      for (const outcome of fightOutcomes(fight)) {
        assert.ok(outcome.text, event.id);
        assertEffects(outcome.effects, event.id);
        assert.ok((outcome.effects?.health ?? 0) >= 0 && (outcome.effects?.corruption ?? 0) <= 0, event.id);
      }
    }
  }
  const used = new Set(content.events.flatMap(fightsOf).map((fight) => fight.foe));
  assert.deepEqual(content.foes.map((foe) => foe.id).filter((id) => !used.has(id)), []);
});

test('every foe is complete', () => {
  const weapons = new Set(content.weapons.map((weapon) => weapon.id));
  for (const foe of content.foes) {
    assert.ok(foe.name && foe.noun && foe.fall && foe.death.text && foe.death.epitaph, foe.id);
    assert.ok(['male', 'female'].includes(foe.gender) && ['dead', 'beast', 'human'].includes(foe.kind), foe.id);
    assert.ok(foe.moves.length >= 3 && foe.hits.length >= 2, foe.id);
    assert.ok(foe.moves.filter((move) => move.harm).length >= 2, `${foe.id}: always the same blow`);
    // Either there is a price for giving up, or the reason why there is none.
    assert.ok((foe.ransom === undefined) === Boolean(foe.refusal), foe.id);
    if (foe.mercy) assert.ok(content.combat.mercy[foe.mercy], foe.id);
    if (foe.weapon) assert.ok(weapons.has(foe.weapon), foe.id);
    for (const { text, choices } of foe.mercy ? [content.combat.mercy[foe.mercy]] : []) {
      if (choices.some((choice) => choice.robs)) assert.ok(foe.purse > 0, `${foe.id}: ${text}`);
    }
  }
});

test('only relatives are treated as relatives', () => {
  for (const [kind, { choices }] of Object.entries(content.combat.mercy)) {
    const foes = content.foes.filter((foe) => foe.mercy === kind);
    assert.ok(foes.length, kind);
    for (const { text, outcome } of choices) {
      assert.ok(text && outcome.text, kind);
      assertEffects(outcome.effects, kind);
      assert.ok(!outcome.effects?.health && !outcome.effects?.corruption, kind);
      if (outcome.family) assert.ok(foes.every((foe) => foe.relative === 'sibling'), kind);
    }
  }
});

test('the smith has something for every purse', () => {
  const forSale = (list) => list.filter((item) => item.price && !item.found);
  assert.ok(forSale(content.weapons).length >= 8 && forSale(content.armours).length >= 4);
  assert.equal(content.weapons.filter((weapon) => weapon.bare).length, 1);
  assert.ok(content.weapons.every((weapon) => weapon.bare || weapon.price), 'every weapon has a value');
});

const JOB_CHANGES = ['promoted', 'failed', 'lost'];

test('every trade can be learned, risen in and lost, and always has something to tell', () => {
  const schools = new Set([...content.origins, ...content.schools].map(({ id }) => id));
  for (const job of content.jobs) {
    assert.equal(job.grades.length, 3, job.id);
    job.grades.forEach(({ effects }, grade) => {
      assertEffects(effects, job.id);
      assert.ok(grade === 0 || effects.gold > job.grades[grade - 1].effects.gold, `${job.id}: a rise must pay`);
    });
    assert.ok(job.texts.length >= 5 && job.hired && job.perkText, job.id);
    assert.ok(!job.needs || ['strength', 'cunning', 'will'].includes(job.needs.stat), job.id);
    for (const id of job.helps) assert.ok(schools.has(id), `${job.id}: ${id}`);
    const about = (stage) => content.events.filter((event) => event.stage === stage && event.requires.job?.id === job.id);
    assert.ok(about('job').length >= 3, job.id);
    for (const grade of [0, 1]) {
      const exams = about('exam').filter((event) => event.requires.job.grade === grade);
      assert.ok(exams.length, `${job.id}: no exam after grade ${grade}`);
      for (const outcome of exams.flatMap((event) => event.choices.flatMap(outcomesOf))) {
        assert.ok(['promoted', 'failed'].includes(outcome.job), `${job.id}: an exam is passed or failed`);
      }
    }
  }
});

test('trades, shops and goods are only touched by those who have them', () => {
  for (const event of content.events) {
    for (const outcome of [...event.choices.flatMap(outcomesOf), ...fightsOf(event).flatMap(fightOutcomes)]) {
      if (outcome.job) assert.ok(JOB_CHANGES.includes(outcome.job) && event.requires.job, event.id);
      if (outcome.job === 'promoted') assert.equal(event.stage, 'exam', event.id);
      if (outcome.shop) assert.ok(outcome.shop === 'damaged' && event.requires.shop, event.id);
      // A road always says what is left of the goods, unless a fight decides.
      assert.equal(outcome.cargo !== undefined, event.stage === 'road' && !outcome.fight, event.id);
      if (outcome.cargo !== undefined) assert.ok([0, 0.5, 1].includes(outcome.cargo), event.id);
    }
  }
});

test('the market always has three journeys, each with a danger that exists', () => {
  const { deals, shop } = content.trade;
  for (const size of ['small', 'middle', 'large']) assert.ok(deals.filter((deal) => deal.size === size).length >= 3, size);
  const roads = content.events.filter((event) => event.stage === 'road');
  for (const deal of deals) {
    assert.ok(deal.sale > deal.cost && deal.safe > 0 && deal.leaving && deal.arrival, deal.id);
    assert.ok(deal.roads.length >= 2 && deal.roads.every((id) => roads.some((road) => road.id === id)), deal.id);
  }
  const used = new Set(deals.flatMap((deal) => deal.roads));
  for (const road of roads) assert.ok(road.peril && used.has(road.id), road.id);
  shop.forEach(({ income }, level) => assert.ok(income > (shop[level - 1]?.income ?? 0)));
});

test('every number, action, trade, journey and stage of the Pallor has its icon', () => {
  const { stats, actions, jobs, trade, balance, quest } = content;
  for (const { id, name, icon } of [...stats, ...actions, ...jobs, ...trade.deals, ...balance.pallorStages,
    ...quest.clues, ...quest.steps, ...quest.endings]) {
    assert.ok(hasIcon(icon), `${id ?? name}: no icon named ${icon}`);
  }
});

test('small scenes stay small, and cover every adult life', () => {
  const scenes = content.events.filter((event) => event.stage === 'scene');
  assert.ok(scenes.length >= 30, String(scenes.length));
  assert.ok(scenes.filter((event) => !event.requires && !event.cast).length >= 20);
  for (const event of scenes) {
    for (const outcome of event.choices.flatMap(outcomesOf)) {
      assert.ok(!outcome.fight && !outcome.schedule && !outcome.death, event.id);
      assert.ok(outcome.effects || outcome.family, event.id);
      for (const [stat, delta] of Object.entries(outcome.effects ?? {})) assert.ok(Math.abs(delta) <= 5, `${event.id}: ${stat}`);
    }
  }
});

const everyOutcome = (event) => [...event.choices.flatMap(outcomesOf), ...fightsOf(event).flatMap(fightOutcomes)];
const inStage = (stage) => content.events.filter((event) => event.stage === stage);

test('the brotherhood always has work, orders and registers to give', () => {
  const { ranks } = content.guild;
  assert.equal(ranks.length, 4);
  ranks.forEach(({ name, perk, hunts, missions }, rank) => {
    assert.ok(name && perk && hunts > (ranks[rank - 1]?.hunts ?? 0), name);
    assert.equal(missions > 0, rank < ranks.length - 1, name);
    const open = inStage('mission').filter((event) => event.requires.guild.rank <= rank);
    assert.ok(open.length >= ranks.slice(0, rank + 1).reduce((sum, item) => sum + item.missions, 0), `${name}: not enough missions`);
  });
  for (const mission of inStage('mission')) {
    assert.ok(mission.brief && mission.pay > 0 && Number.isInteger(mission.requires.guild.rank), mission.id);
    assert.ok(everyOutcome(mission).filter(({ guild }) => guild === 'done').length >= 2, mission.id);
    assert.ok(everyOutcome(mission).every(({ guild }) => guild === undefined || guild === 'done'), mission.id);
  }
  assert.ok(inStage('order').length >= 5);
  for (const order of inStage('order')) {
    for (const kind of ['done', 'refused']) assert.ok(everyOutcome(order).some(({ guild }) => guild === kind), `${order.id}: ${kind}`);
  }
  for (const event of content.events) {
    if (everyOutcome(event).some(({ guild }) => guild)) assert.ok(event.requires.guild, `${event.id}: not for everybody`);
  }
});

test('every clue can be found in several places, and enough of them by anyone', () => {
  const { clues, steps } = content.quest;
  assert.equal(clues.length, 12);
  const sources = (id, stages) => content.events.filter((event) => event.clues.includes(id) && (!stages || stages.includes(event.stage)));
  for (const { id, name, text, hint } of clues) {
    assert.ok(name && text && hint, id);
    assert.ok(sources(id).length >= 1, `${id}: nowhere`);
  }
  assert.ok(clues.filter(({ id }) => sources(id).length >= 2).length >= 6);
  const forAnyone = clues.filter(({ id }) => sources(id, ['scene']).length);
  assert.ok(forAnyone.length >= steps.at(-1).needs, `${forAnyone.length} clues without leaving the village`);
  for (const event of content.events) event.clues.forEach((id) => assert.ok(clues.some((clue) => clue.id === id), `${event.id}: ${id}`));
  assert.ok(inStage('town').every((event) => event.clues.length), 'a town is only worth telling for its clues');
  assert.ok(inStage('archive').every((event) => event.clues.length));
});

test('every step of the long quest leads to the next, and the last one to an ending', () => {
  const { steps, endings } = content.quest;
  assert.equal(inStage('quest').length, steps.length);
  steps.forEach(({ event: id, needs, found, known, leaving, text }, index) => {
    const event = content.events.find((item) => item.id === id);
    const last = index === steps.length - 1;
    assert.equal(event.stage, 'quest', id);
    assert.ok(text && leaving && needs >= (steps[index - 1]?.needs ?? 1), id);
    assert.equal(Boolean(found && known), !last, id);
    assert.equal(everyOutcome(event).filter(({ quest }) => quest === 'advance').length >= 3, !last, id);
    // One may always come out of it alive, without paying nor deciding anything.
    assert.ok(event.choices.some((choice) => !choice.requires && !choice.needsGold
      && outcomesOf(choice).every((outcome) => !outcome.ending && !outcome.fight && !outcome.death)), id);
  });
  const reached = everyOutcome(content.events.find(({ id }) => id === steps.at(-1).event)).map(({ ending }) => ending).filter(Boolean);
  assert.deepEqual(reached.sort(), endings.map(({ id }) => id).sort());
  for (const { name, mark, text, yearly, income } of endings) assert.ok(name && mark && text && (yearly || income), name);
  for (const { id, stage, choices } of content.events) {
    if (stage !== 'quest') assert.ok(choices.flatMap(outcomesOf).every((outcome) => !outcome.quest && !outcome.ending), id);
  }
});
