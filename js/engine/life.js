// The course of a life. Every function takes a life and returns a new one;
// nothing here knows about the page or about storage.
//
// Phases: birth -> (event -> outcome)* for childhood
//         -> actions -> [event -> outcome] each adult year -> dead

import { nextRandom, randomInt, pick } from './rng.js';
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
import { drawEvent, findEvent, meetsConditions } from './events.js';

const byId = (list, id) => list.find((item) => item.id === id);

export function storyTokens(life, content) {
  const origin = byId(content.origins, life.character.origin);
  return {
    name: life.character.name,
    age: life.age,
    guardian: origin.guardian,
    elder: origin.elder,
  };
}

function tell(life, content, text) {
  return fillText(text, life.character.gender, storyTokens(life, content));
}

function record(life, text, title = null) {
  life.log.push({ age: life.age, title, text });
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
    phase: 'birth',
    age: 0,
    character: { ...character },
    stats: startingStats(content, character),
    flags: {},
    seen: {},
    queue: [],
    quietStreak: 0,
    usedQuiet: [],
    childhoodAges: [],
    current: null,
    result: null,
    log: [],
    death: null,
  };
  life.childhoodAges = content.balance.childhoodSlots.map(([from, to]) => randomInt(life, from, to));
  const birth = [
    byId(content.origins, character.origin).birth,
    byId(content.races, character.race).birth,
  ].map((text) => tell(life, content, text));
  life.result = { title: null, lines: birth, changes: [], notices: [], fatal: null };
  record(life, birth.join(' '), content.narration.birthTitle);
  return life;
}

// ---------------------------------------------------------------- the year

// Bread, dust, sorrow and age. Returns what changed, and what killed, if anything did.
function runUpkeep(life, content) {
  const { upkeep, oldAge } = content.balance;
  const changes = [];
  let cause = null;
  const step = (effects, causeIfFatal) => {
    changes.push(...applyEffects(life, content, effects));
    if (!cause && isFatal(life)) cause = life.stats.corruption >= 100 ? 'pallor' : causeIfFatal;
  };

  const cost = Math.max(0, upkeep.gold - yearlyRule(life, content, 'gold'));
  const hungry = life.stats.gold < cost;
  step({ gold: -cost }, 'hunger');
  if (hungry) step({ health: -upkeep.hunger }, 'hunger');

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

  return { changes: mergeChanges(content, changes), hungry, cause };
}

export function previewUpkeep(life, content) {
  const { changes, hungry } = runUpkeep(structuredClone(life), content);
  return { changes, hungry };
}

export function previewAction(life, content, action) {
  const copy = structuredClone(life);
  const changes = applyEffects(copy, content, action.effects, action);
  const fatal = isFatal(copy) || runUpkeep(copy, content).cause !== null;
  return { changes, fatal };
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
    (line) => !life.usedQuiet.includes(line.id) && meetsConditions(life, content, line.requires),
  );
  if (!open.length) {
    life.usedQuiet = [];
    return pickQuietLine(life, content);
  }
  // Lines tied to the character's situation are rarer, so they go first half of the time.
  const special = open.filter((line) => line.requires);
  const line = special.length && nextRandom(life) < 0.5 ? pick(life, special) : pick(life, open);
  life.usedQuiet.push(line.id);
  return tell(life, content, line.text);
}

export function chooseAction(previous, content, actionId) {
  if (previous.phase !== 'actions') return previous;
  const action = byId(content.actions, actionId);
  if (!action) return previous;

  const life = structuredClone(previous);
  const stageBefore = pallorStage(life, content);
  const actionText = tell(life, content, pick(life, action.texts));
  const actionChanges = applyEffects(life, content, action.effects, action);
  const fatalAction = isFatal(life);
  const year = runUpkeep(life, content);
  const changes = mergeChanges(content, actionChanges, year.changes);
  const notices = stageNotice(life, content, stageBefore);
  record(life, actionText);

  if (isFatal(life)) {
    const cause = fatalAction ? 'exhaustion' : year.cause ?? 'exhaustion';
    const death = content.narration.deaths[cause];
    const text = tell(life, content, pick(life, death.texts));
    record(life, text);
    life.result = {
      title: death.title,
      lines: [actionText, text],
      changes,
      notices,
      fatal: { epitaph: tell(life, content, pick(life, death.epitaphs)), pallor: cause === 'pallor' },
    };
    life.phase = 'outcome';
    return life;
  }

  const event = drawEvent(life, content, 'adult');
  if (event) {
    life.quietStreak = 0;
    openEvent(life, content, event, { text: actionText, changes, notices });
    return life;
  }

  life.quietStreak += 1;
  const quiet = pickQuietLine(life, content);
  record(life, quiet);
  life.result = { title: null, lines: [actionText, quiet], changes, notices, fatal: null };
  life.age += 1;
  return life;
}

// ---------------------------------------------------------------- events

function openEvent(life, content, event, prelude = null) {
  life.phase = 'event';
  life.seen[event.id] = life.age;
  life.result = null;
  life.current = { eventId: event.id, prelude, seized: null };
  if (effectiveStat(life, content, 'sanity') <= 0 && nextRandom(life) < content.balance.seizeChance) {
    const open = listChoices(life, content, event).filter((choice) => choice.enabled);
    life.current.seized = pick(life, open).index;
  }
}

function previewBranch(life, content, outcome) {
  const copy = structuredClone(life);
  const changes = applyEffects(copy, content, outcome.effects);
  return { changes, fatal: isFatal(copy), sequel: Boolean(outcome.schedule) };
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
        special: choice.requires?.race?.[0] ?? choice.requires?.origin?.[0] ?? null,
        needsGold: missingGold ? choice.needsGold : 0,
        enabled: missingGold === 0,
        check: null,
        branches: [],
      };
      if (choice.check) {
        option.check = { stat: choice.check.stat, chance: chanceOf(life, content, choice.check) };
        option.branches = [
          { kind: 'success', ...previewBranch(life, content, choice.success) },
          { kind: 'failure', ...previewBranch(life, content, choice.failure) },
        ];
      } else {
        option.branches = [{ kind: 'certain', ...previewBranch(life, content, choice.outcome) }];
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
  const { seized } = previous.current;
  if (seized !== null && seized !== index) return previous;

  const life = structuredClone(previous);
  const choice = event.choices[index];
  const stageBefore = pallorStage(life, content);
  let kind = 'certain';
  if (option.check) kind = nextRandom(life) * 100 < option.check.chance ? 'success' : 'failure';
  const outcome = kind === 'certain' ? choice.outcome : choice[kind];

  const changes = applyEffects(life, content, outcome.effects);
  for (const flag of outcome.setFlags ?? []) life.flags[flag] = true;
  if (outcome.schedule) {
    const { event: eventId, years } = outcome.schedule;
    life.queue.push({ event: eventId, age: life.age + randomInt(life, years[0], years[1]) });
  }

  // A choice that kills has its own words: they replace the usual ones.
  const pallor = life.stats.corruption >= 100;
  const killed = !pallor && isFatal(life);
  const lines = [tell(life, content, killed ? outcome.death.text : outcome.text)];
  record(life, `${option.text}. ${lines[0]}`, tell(life, content, event.title));
  let fatal = null;
  if (killed) fatal = { epitaph: tell(life, content, outcome.death.epitaph), pallor };
  if (pallor) {
    const { texts, epitaphs } = content.narration.deaths.pallor;
    lines.push(tell(life, content, pick(life, texts)));
    record(life, lines[1]);
    fatal = { epitaph: tell(life, content, pick(life, epitaphs)), pallor };
  }
  life.result = {
    title: tell(life, content, event.title),
    choice: option.text,
    kind,
    check: option.check,
    lines,
    changes,
    notices: stageNotice(life, content, stageBefore),
    fatal,
  };
  life.current = null;
  life.phase = 'outcome';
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
  if (nextAge !== undefined) {
    life.age = nextAge;
    const event = drawEvent(life, content, 'childhood');
    if (event) return openEvent(life, content, event);
    return nextChildhoodStep(life, content);
  }
  life.age = content.balance.adultAge;
  const text = tell(life, content, content.narration.adulthood);
  record(life, text);
  return beginAdultYear(life, { title: null, lines: [text], changes: [], notices: [], fatal: null });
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
    life.age += 1;
    beginAdultYear(life);
  }
  return life;
}
