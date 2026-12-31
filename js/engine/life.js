// The course of a life. Every function takes a life and returns a new one;
// nothing here knows about the page or about storage.
//
// Phases: birth -> (event -> outcome)* for childhood
//         -> actions -> [event -> outcome] each adult year -> dead
// A choice may lead to a fight, which stands between the event and its outcome.
// A dead life with descendants goes on through `succeed`, which starts the heir's.

import { nextRandom, randomInt, pick, tryLuck } from './rng.js';
import { fillText } from './text.js';
import {
  agingScale,
  applyEffects,
  chanceOf,
  effectiveStat,
  isFatal,
  mergeChanges,
  pallorStage,
  yearlyRule,
} from './stats.js';
import { drawEvent, drawInTown, drawOf, findEvent, meetsConditions } from './events.js';
import {
  applyFamily, canCast, castParts, familyGold, findPerson, newFamily, passFamilyYear, proposeNames,
} from './family.js';
import { newLineage, startHeirLife } from './lineage.js';
import { joinGuild, missionFor, registerFor } from './guild.js';
import { endingOf, newPages, nextStep } from './quest.js';
import { newGear, weaponOf } from './gear.js';
import { applyOutcome, promise, sketch } from './outcomes.js';
import { atWork, countWork, perkOf, takeJob } from './jobs.js';
import { buyShop, listDeals, shopIncome } from './trade.js';
import { currentFoe, describeFoe, listFightOptions, playFightOption, startFight } from './combat.js';

const byId = (list, id) => list.find((item) => item.id === id);

// Names, ages and genders that a text may use. `cast` says who plays each part.
function storyContext(life, content, cast) {
  const origin = byId(content.origins, life.character.origin);
  const home = life.home ?? { guardian: origin.guardian, elder: origin.elder };
  const tokens = { name: life.character.name, age: life.age, guardian: home.guardian, elder: home.elder };
  const genders = {};
  if (home.parent) {
    tokens.parent = home.parent;
    genders.parent = home.parentGender;
  }
  for (const [role, id] of Object.entries(cast)) {
    const person = findPerson(life, id);
    if (!person) continue;
    tokens[role] = person.name;
    tokens[`${role}Age`] = person.age === 1 ? '1 an' : `${person.age} ans`;
    genders[role] = person.gender;
    if (person.partner) tokens[`${role}Partner`] = person.partner.name;
  }
  (life.current?.names ?? []).forEach((name, index) => { tokens[`name${index + 1}`] = name; });
  tokens.weapon = weaponOf(life, content).noun;
  if (life.shop) tokens.founder = life.shop.founder;
  if (life.fight) {
    const foe = currentFoe(life, content, currentEvent(life, content));
    tokens.foe = foe.noun;
    genders.foe = foe.gender;
  }
  return { tokens, genders };
}

export function tell(life, content, text, cast = life.current?.cast ?? {}) {
  const { tokens, genders } = storyContext(life, content, cast);
  return fillText(text, life.character.gender, tokens, genders);
}

function record(life, text, title = null) {
  life.log.push({ age: life.age, title, text });
}

function plainResult(lines) {
  return { title: null, lines, changes: [], notes: [], notices: [], fatal: null };
}

export function startingStats(content, character) {
  const stats = { ...content.balance.startingStats };
  const sources = [
    byId(content.races, character.race),
    byId(content.origins, character.origin),
    byId(content.qualities, character.quality),
    byId(content.flaws, character.flaw),
  ].filter(Boolean);
  for (const { id, min, max } of content.stats) {
    for (const source of sources) stats[id] += source.start?.[id] ?? 0;
    stats[id] = Math.min(max, Math.max(min, stats[id]));
  }
  return stats;
}

export function createLife(content, character, seed) {
  const life = {
    rng: seed >>> 0,
    roll: null, // the last draw against a chance: { chance, drawn }
    phase: 'birth',
    age: 0,
    born: content.balance.firstYear,
    character: { school: null, ...character },
    stats: startingStats(content, character),
    flags: {},
    seen: {},
    queue: [],
    quietStreak: 0,
    emptyYear: false,
    usedQuiet: [],
    childhoodAges: [],
    current: null,
    result: null,
    log: [],
    news: [],
    death: null,
    home: null,
    gear: newGear(),
    battles: { fought: 0, won: 0 },
    fight: null,
    job: null,
    shop: null,
    journey: null,
    guild: null,
    family: newFamily(character),
    lineage: newLineage(),
  };
  life.childhoodAges = content.balance.childhoodSlots.map(([from, to]) => randomInt(life, from, to));
  const birth = [
    byId(content.origins, character.origin).birth,
    byId(content.races, character.race).birth,
  ].map((text) => tell(life, content, text));
  life.result = plainResult(birth);
  record(life, birth.join(' '), content.narration.birthTitle);
  return life;
}

// ---------------------------------------------------------------- the year

// What a year costs in gold, once the family, the shop and an old secret have brought their share.
// Below zero, it pays.
function breadCost(life, content) {
  return Math.max(0, content.balance.upkeep.gold - yearlyRule(life, content, 'gold'))
    - familyGold(life, content) - shopIncome(life, content) - (endingOf(life, content)?.income ?? 0);
}

// Bread, family, taxes, dust, sorrow and age. Returns what changed, and what killed, if anything did.
function runUpkeep(life, content) {
  const { upkeep, oldAge } = content.balance;
  const changes = [];
  let cause = null;
  const step = (effects, causeIfFatal) => {
    changes.push(...applyEffects(life, content, effects));
    if (!cause && isFatal(life)) cause = life.stats.corruption >= 100 ? 'pallor' : causeIfFatal;
  };

  const cost = breadCost(life, content);
  const hungry = cost > 0 && life.stats.gold < cost && !perkOf(life, content).neverHungry;
  step({ gold: -cost }, 'hunger');
  if (hungry) step({ health: -upkeep.hunger }, 'hunger');
  const tax = Math.floor(Math.max(0, life.stats.gold - upkeep.tax.above) * upkeep.tax.share / 100);
  step({ gold: -tax }, 'hunger');

  if (life.age >= oldAge.startAge) {
    const drain = oldAge.baseDrain + (life.age - oldAge.startAge) * oldAge.drainPerYear;
    step({ health: -Math.max(1, Math.round(drain * agingScale(life, content))) }, 'oldAge');
  } else if (!hungry) {
    step({ health: upkeep.youthRecovery }, 'exhaustion');
  }
  step({
    sanity: upkeep.sanity + yearlyRule(life, content, 'sanity'),
    corruption: upkeep.corruption + yearlyRule(life, content, 'corruption'),
  }, 'exhaustion');
  // Apart from the rest, so that nobody's traits change what the family was told.
  step(endingOf(life, content)?.yearly, 'exhaustion');

  return { changes: mergeChanges(content, changes), hungry, tax, cause };
}

export function previewUpkeep(life, content) {
  const { changes, hungry, tax } = runUpkeep(sketch(life), content);
  return { changes, hungry, tax };
}

export function listActions(life, content) {
  return content.actions.filter((action) => meetsConditions(life, content, action.requires))
    .map((action) => (action.id === 'work' ? atWork(life, content, action) : action));
}

export function previewAction(life, content, action) {
  const copy = sketch(life);
  const changes = applyEffects(copy, content, action.effects, action);
  const { notes } = applyFamily(copy, content, action.family);
  const fatal = isFatal(copy) || runUpkeep(copy, content).cause !== null;
  return { changes, notes, fatal };
}

// Time passes for the family too. What the character hears of becomes this year's news.
function turnYear(life, content) {
  life.age += 1;
  life.news = passFamilyYear(life, content).map(({ kind, cast }) => {
    const { texts, effects } = content.familyStories.news[kind];
    const text = tell(life, content, pick(life, texts), cast);
    record(life, text);
    return { text, changes: applyEffects(life, content, effects) };
  });
}

function stageNotice(life, content, stageBefore) {
  const stage = pallorStage(life, content);
  if (!stage || (stageBefore && stageBefore.at >= stage.at) || isFatal(life)) return [];
  const text = tell(life, content, stage.text);
  record(life, text, stage.name);
  return [{ title: stage.name, text, stage: stage.at }];
}

function pickQuietLine(life, content) {
  const open = content.quietYears.filter(
    (line) => !life.usedQuiet.includes(line.id) && meetsConditions(life, content, line.requires)
      && canCast(life, content, line.cast),
  );
  if (!open.length) {
    life.usedQuiet = [];
    return pickQuietLine(life, content);
  }
  // Lines tied to the character's situation are rarer, so they go first half of the time.
  const special = open.filter((line) => line.requires || line.cast);
  const line = special.length && nextRandom(life) < 0.5 ? pick(life, special) : pick(life, open);
  life.usedQuiet.push(line.id);
  return tell(life, content, line.text, castParts(life, content, line.cast).cast);
}

// A year goes by: what one did with it, then bread, dust and age. Returns what the next
// screen has to tell, or null when the year was the last one.
function liveYear(life, content, action, text) {
  const stageBefore = pallorStage(life, content);
  const actionChanges = applyEffects(life, content, action.effects, action);
  const { notes } = applyFamily(life, content, action.family);
  const fatalAction = isFatal(life);
  const year = runUpkeep(life, content);
  const changes = mergeChanges(content, actionChanges, year.changes);
  const notices = stageNotice(life, content, stageBefore);
  record(life, text);
  if (!isFatal(life)) return { action: action.id, text, changes, notes, notices };

  const cause = fatalAction ? 'exhaustion' : year.cause ?? 'exhaustion';
  const death = content.narration.deaths[cause];
  const last = tell(life, content, pick(life, death.texts));
  record(life, last);
  life.result = {
    title: death.title,
    lines: [text, last],
    changes,
    notes,
    notices,
    fatal: { epitaph: tell(life, content, pick(life, death.epitaphs)), pallor: cause === 'pallor' },
  };
  life.phase = 'outcome';
  return null;
}

export function chooseAction(previous, content, actionId) {
  if (previous.phase !== 'actions') return previous;
  const action = byId(listActions(previous, content), actionId);
  if (!action) return previous;

  const life = structuredClone(previous);
  const working = action.id === 'work';
  const prelude = liveYear(life, content, action, tell(life, content, pick(life, action.texts)));
  if (!prelude) return life;
  if (working) countWork(life);

  const drawn = action.opens ? drawOf(life, content, action.opens) : drawEvent(life, content, 'adult', { working });
  // Counts the years since the last real event: small scenes do not put it off.
  life.quietStreak = drawn && !drawn.small ? 0 : life.quietStreak + 1;
  life.emptyYear = !drawn;
  if (drawn) {
    openEvent(life, content, drawn, prelude);
    return life;
  }

  const quiet = pickQuietLine(life, content);
  record(life, quiet);
  const { text, ...rest } = prelude;
  life.result = { ...plainResult([text, quiet]), ...rest };
  turnYear(life, content);
  return life;
}

// A whole year for one thing, chosen outside of the year's list, and the event it opens.
function devoteYear(previous, content, { id, texts }, event) {
  if (!event) return previous;
  const life = structuredClone(previous);
  const prelude = liveYear(life, content, { id }, tell(life, content, pick(life, texts)));
  if (!prelude) return life;
  life.quietStreak = 0;
  life.emptyYear = false;
  openEvent(life, content, { event }, prelude);
  return life;
}

export const startMission = (life, content) =>
  devoteYear(life, content, { id: 'mission', texts: content.guild.serving }, missionFor(life, content));

export const startReading = (life, content) =>
  devoteYear(life, content, { id: 'reading', texts: content.guild.reading }, registerFor(life, content));

// The next step of the long quest, once the notebook holds enough.
export function startSearch(life, content) {
  const step = nextStep(life, content);
  return step?.enabled
    ? devoteYear(life, content, { id: 'search', texts: [step.leaving] }, findEvent(content, step.event)) : life;
}

// Whether the year itself would kill, whatever one does with it.
export const isLastYear = (life, content) => runUpkeep(sketch(life), content).cause !== null;

// ---------------------------------------------------------------- the village

export const openDeals = (life, content) => listDeals(life, content, breadCost(life, content));

const journeyEffects = ({ cost }, content) => ({ ...content.trade.journeys.effects, gold: -cost });

// What leaving costs, what arriving brings, and whether the year itself would kill.
export function previewJourney(life, content, offer) {
  const copy = sketch(life);
  const leaving = applyEffects(copy, content, journeyEffects(offer, content));
  const fatal = isFatal(copy) || runUpkeep(copy, content).cause !== null;
  const paid = sketch(life);
  paid.journey = { id: offer.deal.id, sale: offer.sale };
  return { leaving, arriving: applyOutcome(paid, content, { cargo: 1 }).changes, fatal };
}

// One pays, one leaves, and either the road is kind or something happens on it.
export function startJourney(previous, content, dealId) {
  const offer = openDeals(previous, content).find(({ deal }) => deal.id === dealId);
  if (!offer?.enabled) return previous;
  const { deal, sale, safe } = offer;
  const life = structuredClone(previous);
  const prelude = liveYear(life, content, { id: 'journey', effects: journeyEffects(offer, content) }, tell(life, content, deal.leaving));
  if (!prelude) return life;
  life.quietStreak = 0;
  life.emptyYear = false;
  life.journey = { id: deal.id, sale };
  if (!tryLuck(life, safe)) {
    openEvent(life, content, { event: offer.road }, prelude);
    return life;
  }
  const { changes, notes } = applyOutcome(life, content, { cargo: 1 });
  const text = tell(life, content, deal.arrival);
  record(life, text, deal.name);
  life.journey = null;
  const met = drawInTown(life, content);
  if (met) {
    openEvent(life, content, { event: met }, { ...prelude, text, changes: mergeChanges(content, prelude.changes, changes), sale: changes });
    return life;
  }
  life.result = {
    ...plainResult([text]),
    title: deal.name,
    choice: deal.name,
    kind: 'arrived',
    check: { stat: null, chance: safe, drawn: life.roll.drawn },
    changes,
    notes,
    notices: prelude.notices,
  };
  life.phase = 'outcome';
  return life;
}

export const chooseJob = (life, content, id) => takeJob(life, content, id, tell);
export const openShop = (life, content) => buyShop(life, content, tell);
export const enterGuild = (life, content) => joinGuild(life, content, tell);

// ---------------------------------------------------------------- events

function openEvent(life, content, { event, cast: given = {}, inherited = false }, prelude = null) {
  life.phase = 'event';
  life.seen[event.id] = life.age;
  life.result = null;
  life.current = { eventId: event.id, prelude, seized: null, cast: {}, strangers: [], names: [], variant: 0, inherited };
  Object.assign(life.current, castParts(life, content, event.cast, given));
  life.current.variant = randomInt(life, 0, 11);
  const newborn = findPerson(life, life.current.cast.newborn);
  if (newborn) life.current.names = proposeNames(life, content, newborn.gender);
  // The long quest waits for someone who knows what they are doing.
  if (event.stage !== 'quest' && effectiveStat(life, content, 'sanity') <= 0 && nextRandom(life) < content.balance.seizeChance) {
    const open = listChoices(life, content, event).filter((choice) => choice.enabled);
    life.current.seized = pick(life, open).index;
  }
}

// Opens a given event on a copy of the life, for the tests and the tools.
export function withEvent(life, content, eventId, options = {}) {
  const copy = structuredClone(life);
  openEvent(copy, content, { event: findEvent(content, eventId), ...options });
  return copy;
}

// Things that come back often have several wordings.
const wording = ({ text, texts }, variant) => text ?? texts[variant % texts.length];

export function eventText(life, content) {
  const event = currentEvent(life, content);
  const { inherited, variant } = life.current;
  return tell(life, content, (inherited && event.heirText) || wording(event, variant));
}

function previewBranch(life, content, outcome, needsGold = 0) {
  const copy = sketch(life);
  copy.stats.gold = Math.max(copy.stats.gold, needsGold); // a choice still too expensive shows its full price
  const { changes, notes } = applyOutcome(copy, content, outcome);
  return {
    changes,
    notes,
    fatal: isFatal(copy),
    sequel: Boolean(outcome.schedule),
    foe: outcome.fight ? describeFoe(life, content, outcome.fight) : null,
  };
}

// What opens a reserved choice to this character: a race, an origin, a school, a trade or the brotherhood.
function specialOf(life, { race = [], origin = [], job, guild } = {}) {
  const { character } = life;
  return race.find((id) => id === character.race)
    ?? origin.find((id) => id === character.origin || id === character.school)
    ?? job?.id ?? (guild ? 'guild' : null);
}

export function listChoices(life, content, event) {
  return event.choices
    .map((choice, index) => ({ choice, index }))
    .filter(({ choice }) => meetsConditions(life, content, choice.requires))
    .map(({ choice, index }) => {
      const missingGold = Math.max(0, (choice.needsGold ?? 0) - life.stats.gold);
      const option = {
        index,
        text: tell(life, content, choice.text),
        special: specialOf(life, choice.requires),
        person: findPerson(life, life.current?.cast[choice.shows]),
        needsGold: missingGold ? choice.needsGold : 0,
        enabled: missingGold === 0,
        check: null,
        branches: [],
      };
      if (choice.check) {
        option.check = { stat: choice.check.stat ?? null, chance: chanceOf(life, content, choice.check) };
        option.branches = [
          { kind: 'success', ...previewBranch(life, content, choice.success, choice.needsGold) },
          { kind: 'failure', ...previewBranch(life, content, choice.failure, choice.needsGold) },
        ];
      } else {
        option.branches = [{ kind: 'certain', ...previewBranch(life, content, choice.outcome, choice.needsGold) }];
      }
      return option;
    });
}

export function currentEvent(life, content) {
  return life.current ? findEvent(content, life.current.eventId) : null;
}

export function chooseOption(previous, content, index) {
  if (previous.phase !== 'event') return previous;
  const event = currentEvent(previous, content);
  const option = listChoices(previous, content, event).find((item) => item.index === index);
  if (!option?.enabled) return previous;
  const { seized, variant } = previous.current;
  if (seized !== null && seized !== index) return previous;

  const life = structuredClone(previous);
  const choice = event.choices[index];
  const stageBefore = pallorStage(life, content);
  let kind = 'certain';
  if (option.check) kind = tryLuck(life, option.check.chance) ? 'success' : 'failure';
  const outcome = kind === 'certain' ? choice.outcome : choice[kind];

  const { changes, notes } = applyOutcome(life, content, outcome);
  promise(life, outcome);
  if (outcome.fight) {
    startFight(life, content, event, { index, kind, line: tell(life, content, wording(outcome, variant)) });
    return life;
  }
  // A choice that kills has its own words: they replace the usual ones.
  const killed = life.stats.corruption < 100 && isFatal(life);
  finish(life, content, {
    choice: option.text,
    kind,
    check: option.check && { ...option.check, drawn: life.roll.drawn },
    lines: [tell(life, content, killed ? outcome.death.text : wording(outcome, variant))],
    changes,
    notes,
  }, { death: outcome.death, stageBefore, moment: momentIn(outcome) });
  life.result.pages = newPages(previous, life);
  return life;
}

// The great days of a family have a picture of their own.
function momentIn({ family = {} }) {
  if (family.marry) return 'wedding';
  if (family.weds) return 'child_wedding';
  return family.birth !== undefined ? 'newborn' : undefined;
}

// Closes an event: writes the result, the chronicle, and the death if there is one.
function finish(life, content, result, { death, stageBefore, story = result.lines, spared, moment }) {
  const title = tell(life, content, currentEvent(life, content).title);
  const pallor = life.stats.corruption >= 100;
  record(life, `${result.choice}. ${story.join(' ')}`, title);
  let fatal = null;
  if (pallor) {
    const { texts, epitaphs } = content.narration.deaths.pallor;
    const last = tell(life, content, pick(life, texts));
    result.lines.push(last);
    record(life, last);
    fatal = { epitaph: tell(life, content, pick(life, epitaphs)), pallor };
  } else if (isFatal(life)) {
    fatal = { epitaph: tell(life, content, death.epitaph), pallor };
  }
  // Where this happened and with whom, for the picture that goes with the outcome.
  const from = {
    eventId: life.current.eventId,
    cast: life.current.cast,
    foe: life.fight && currentFoe(life, content, currentEvent(life, content)).id,
    ...(spared !== undefined && { spared }),
    ...(moment && !fatal && { moment }),
  };
  life.result = { title, ...result, notices: stageNotice(life, content, stageBefore), fatal, from };
  life.current = null;
  life.fight = null;
  life.journey = null;
  life.phase = 'outcome';
}

// ---------------------------------------------------------------- fights

export function fightOptions(life, content) {
  return listFightOptions(life, content, currentEvent(life, content), tell);
}

export function chooseInFight(previous, content, index) {
  if (previous.phase !== 'fight' || !fightOptions(previous, content)[index]) return previous;
  const life = structuredClone(previous);
  const event = currentEvent(life, content);
  const over = playFightOption(life, content, event, index, tell);
  if (!over) return life;

  const { spent, notes, index: choiceIndex, round } = life.fight;
  const breathed = spent.find(({ stat }) => stat === 'corruption')?.delta ?? 0;
  const before = { ...life, stats: { ...life.stats, corruption: life.stats.corruption - breathed } };
  finish(life, content, {
    choice: tell(life, content, event.choices[choiceIndex].text),
    kind: over.ending,
    check: null,
    rounds: round,
    lines: over.lines,
    changes: spent,
    notes: notes.filter(({ delta }) => delta === null),
  }, { death: currentFoe(life, content, event).death, stageBefore: pallorStage(before, content), story: over.story, spared: over.spared });
  life.result.pages = newPages(previous, life);
  return life;
}

// ---------------------------------------------------------------- moving on

function beginAdultYear(life, result = null) {
  life.phase = 'actions';
  life.current = null;
  life.result = result;
}

function nextChildhoodStep(life, content) {
  const nextAge = life.childhoodAges.shift();
  const news = [];
  const growTo = (age) => {
    while (life.age < age) {
      turnYear(life, content);
      news.push(...life.news);
    }
    life.news = news;
  };
  if (nextAge !== undefined) {
    growTo(nextAge);
    const drawn = drawEvent(life, content, 'childhood');
    if (drawn) return openEvent(life, content, drawn);
    return nextChildhoodStep(life, content);
  }
  growTo(content.balance.adultAge);
  const text = tell(life, content, content.narration.adulthood);
  record(life, text);
  return beginAdultYear(life, plainResult([text]));
}

function die(life, content) {
  const { epitaph, pallor } = life.result.fatal;
  // The Pallor leaves nobody to bury.
  const remarks = content.epitaphs.filter(
    (remark) => !(pallor && remark.burial) && meetsConditions(life, content, remark.requires),
  );
  const chosen = [];
  while (chosen.length < 2 && remarks.length) {
    const remark = pick(life, remarks);
    remarks.splice(remarks.indexOf(remark), 1);
    chosen.push(tell(life, content, remark.text));
  }
  life.death = { age: life.age, epitaph, pallor, remarks: chosen };
  life.phase = 'dead';
  life.result = null;
}

export function proceed(previous, content) {
  if (previous.phase !== 'birth' && previous.phase !== 'outcome') return previous;
  const life = structuredClone(previous);
  if (life.phase === 'outcome' && life.result.fatal) {
    die(life, content);
  } else if (life.age < content.balance.adultAge) {
    nextChildhoodStep(life, content);
  } else {
    turnYear(life, content);
    beginAdultYear(life);
  }
  return life;
}

// ---------------------------------------------------------------- after death

export function succeed(previous, content, heirId) {
  if (previous.phase !== 'dead') return previous;
  return startHeirLife(previous, content, heirId, tell);
}

// Standing wishes of the character, which cost no time: having children, whom to look for.
export function setWish(previous, wishes) {
  if (previous.phase === 'dead') return previous;
  const life = structuredClone(previous);
  Object.assign(life.family, wishes);
  return life;
}
