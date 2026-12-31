// A fight, one round at a time. The foe announces its next blow, the character
// answers, and every number is known beforehand: the preview and the real round
// both come from `resolve`.
//
//   life.fight: { index, kind, vigor, max, round, moves, momentum, stage, lines, changes, notes, spent }
//
// `index` and `kind` tell which choice of the event led here. `moves` holds the blow
// announced and the one after it. `stage` is 'round', then 'mercy' when a beaten foe
// asks for its life. `spent` is everything the fight has cost or brought so far.

import { pick, pickWeighted, tryLuck } from './rng.js';
import { applyEffects, chanceOf, clamp, CHANCE_MAX, CHANCE_MIN, effectiveStat, isFatal, mergeChanges } from './stats.js';
import { findPerson } from './family.js';
import { armourOf, gearBonus, isBetterWeapon, loseWeapon, weaponOf } from './gear.js';
import { perkOf } from './jobs.js';
import { applyOutcome, promise, sketch } from './outcomes.js';

const byId = (list, id) => list.find((item) => item.id === id);
const note = (text, delta = null, good = true) => ({ text, delta, good });

// ---------------------------------------------------------------- who is in front

// The part of the event that describes the fight: { foe, win, fled, yielded, weakened, momentum }.
export function fightSpec(event, { index, kind }) {
  const choice = event.choices[index];
  return (kind === 'certain' ? choice?.outcome : choice?.[kind])?.fight;
}

// A relative fights with their own talents.
export function foeInfo(life, content, id) {
  const foe = byId(content.foes, id);
  const person = foe.relative ? findPerson(life, life.current?.cast[foe.relative]) : null;
  if (!person) return foe;
  const { strength, cunning } = person.stats;
  return {
    ...foe,
    name: person.name,
    noun: person.name,
    gender: person.gender,
    vigor: foe.vigor + Math.round(strength / 5),
    skill: foe.skill + Math.round(Math.max(strength, cunning) / 6),
  };
}

export function currentFoe(life, content, event) {
  return foeInfo(life, content, fightSpec(event, life.fight).foe);
}

// What a blow does to this character. The armour takes its part first.
function blowEffects(life, content, move, share) {
  if (!move.harm) return {};
  const part = (value) => Math.trunc(value * share);
  const others = Object.fromEntries(Object.entries(move.effects ?? {}).map(([stat, value]) => [stat, part(value)]));
  return { ...others, health: -Math.max(1, Math.round(move.harm * share) - (armourOf(life, content)?.protect ?? 0)) };
}

// Measured on someone in good health, or the last blow would look like a small one.
function blowChanges(life, content, move) {
  const copy = sketch(life);
  copy.stats.health = 100;
  return applyEffects(copy, content, blowEffects(life, content, move, 1));
}

export function strikePower(life, content, foe) {
  const weapon = weaponOf(life, content);
  return weapon.damage + (weapon.versus?.[foe.kind] ?? 0) + (perkOf(life, content).versus?.[foe.kind] ?? 0)
    + Math.floor(effectiveStat(life, content, 'strength') / content.combat.strengthPerPoint);
}

// What one should know before starting: how many blows each side can take.
export function describeFoe(life, content, { foe: id, weakened = 0, momentum = 0, win }) {
  const foe = foeInfo(life, content, id);
  const vigor = startingVigor(foe, weakened);
  const worst = Math.max(...foe.moves.map((move) =>
    -(blowChanges(life, content, move).find(({ stat }) => stat === 'health')?.delta ?? 0)));
  return {
    name: foe.name,
    vigor,
    max: foe.vigor,
    momentum,
    worst,
    blowsToWin: Math.ceil(vigor / strikePower(life, content, foe)),
    blowsToDie: Math.ceil(life.stats.health / worst),
    yields: foe.ransom !== undefined,
    prize: applyOutcome(sketch(life), content, win),
  };
}

const startingVigor = (foe, weakened = 0) => Math.round(foe.vigor * (1 - weakened));

// Never the same blow twice in a row, or the same answer would do.
function drawMove(life, foe, last) {
  const open = foe.moves.map((_, index) => index).filter((index) => index !== last);
  return pickWeighted(life, open, (index) => foe.moves[index].weight ?? 10);
}

export function startFight(life, content, event, { index, kind, line }) {
  const { foe: id, weakened, momentum = 0 } = fightSpec(event, { index, kind });
  const foe = foeInfo(life, content, id);
  const first = drawMove(life, foe, null);
  life.battles.fought += 1;
  life.phase = 'fight';
  life.fight = {
    index,
    kind,
    vigor: startingVigor(foe, weakened),
    max: foe.vigor,
    round: 1,
    moves: [first, drawMove(life, foe, first)],
    momentum,
    stage: 'round',
    lines: [line],
    changes: [],
    notes: [],
    spent: [],
  };
}

// ---------------------------------------------------------------- the round

function chanceFor(life, content, foe, move, way) {
  const { stat, shift = 0, direct } = content.combat.ways[way];
  const bonus = shift + (move[way] ?? 0) + gearBonus(life, content, way) + (direct ? life.fight.momentum : 0)
    + (perkOf(life, content).fight ?? 0);
  // Running away depends on who is behind, not on any talent.
  if (!stat) return clamp(foe.flee + bonus, CHANCE_MIN, CHANCE_MAX);
  return chanceOf(life, content, { stat, difficulty: foe.skill - bonus });
}

function waysOpen(life, content, foe) {
  return Object.keys(content.combat.ways).filter((way) => {
    if (way === 'calm') return foe.kind === 'dead' && life.character.school === 'temple';
    return way !== 'yield' || foe.ransom !== undefined;
  });
}

// Giving up costs gold. Without enough of it, the weapon, and without a weapon, a beating.
function payRansom(life, content, foe) {
  const { effects, beating } = content.combat.yielded;
  const price = life.character.school === 'trade' ? Math.ceil(foe.ransom / 2) : foe.ransom;
  const short = life.stats.gold < price;
  const bare = short && !life.gear.weapon;
  const paid = applyOutcome(life, content, {
    effects: { ...effects, ...(price && { gold: -price }), ...(bare && { health: -beating }) },
  });
  if (short && !bare) paid.notes.push(loseWeapon(life, content));
  return paid;
}

// One answer and what comes of it. `ending` stays null while the fight goes on.
function resolve(life, content, event, way, success) {
  const { fight } = life;
  const spec = fightSpec(event, fight);
  const foe = currentFoe(life, content, event);
  const move = foe.moves[fight.moves[0]];
  const { parryBonus, feintPower, fled } = content.combat;
  const changes = [];
  const notes = [];
  let ending = null;
  const add = (part) => {
    changes.push(...part.changes);
    notes.push(...part.notes);
  };
  const suffer = (share) => changes.push(...applyEffects(life, content, blowEffects(life, content, move, share)));
  const wound = (power) => {
    const dealt = Math.min(fight.vigor, Math.round(power));
    fight.vigor -= dealt;
    notes.push(note('Ennemi', -dealt));
    if (fight.vigor === 0) ending = 'won';
  };

  fight.momentum = 0;
  if (way === 'strike') {
    // Hitting hard means standing close, unless the foe falls first.
    if (success) wound(strikePower(life, content, foe));
    if (!ending) suffer(success ? 0.5 : 1);
  } else if (way === 'feint') {
    if (success) wound(strikePower(life, content, foe) * feintPower);
    else suffer(1);
  } else if (way === 'parry') {
    if (success) {
      fight.momentum = parryBonus;
      notes.push(note(`Prochain coup +${parryBonus} %`));
    } else suffer(0.5);
  } else if (way === 'calm') {
    if (success) ending = 'calmed';
    else suffer(1);
  } else if (way === 'flee') {
    if (success) {
      ending = 'fled';
      add(applyOutcome(life, content, spec.fled ?? fled));
    } else suffer(1);
  } else {
    ending = 'yielded';
    add(spec.yielded ? applyOutcome(life, content, spec.yielded) : payRansom(life, content, foe));
  }
  if (isFatal(life)) ending = 'lost';
  if (ending === 'won' || ending === 'calmed') add(applyOutcome(life, content, spec.win));
  return { changes: mergeChanges(content, changes), notes, ending };
}

function roundOptions(life, content, event) {
  const foe = currentFoe(life, content, event);
  const move = foe.moves[life.fight.moves[0]];
  return waysOpen(life, content, foe).map((way, index) => {
    const { name, waiting, stat = null } = content.combat.ways[way];
    const free = way === 'parry' && !move.harm; // nothing to parry: one simply gets ready
    const sure = free || way === 'yield';
    const branch = (kind) => {
      const { changes, notes, ending } = resolve(sketch(life), content, event, way, kind !== 'failure');
      return { kind, changes, notes, ending, fatal: ending === 'lost', sequel: false };
    };
    return {
      index,
      way,
      text: free ? waiting : name,
      enabled: true,
      check: sure ? null : { stat, chance: chanceFor(life, content, foe, move, way) },
      branches: sure ? [branch('certain')] : [branch('success'), branch('failure')],
    };
  });
}

// ---------------------------------------------------------------- the foe asks for mercy

// What may be done to a beaten foe, with its own purse and weapon filled in.
function mercyChoices(life, content, event) {
  const foe = currentFoe(life, content, event);
  return content.combat.mercy[foe.mercy].choices
    .filter(({ takes }) => !takes || (foe.weapon && isBetterWeapon(life, content, foe.weapon)))
    .map(({ robs, takes, outcome, ...choice }) => ({
      ...choice,
      outcome: {
        ...outcome,
        ...(robs && { effects: { ...outcome.effects, gold: foe.purse } }),
        ...(takes && { gear: foe.weapon }),
      },
    }));
}

function mercyOptions(life, content, event, tell) {
  return mercyChoices(life, content, event).map(({ text, outcome }, index) => {
    const copy = sketch(life);
    const { changes, notes } = applyOutcome(copy, content, outcome);
    return {
      index,
      way: 'mercy',
      text: tell(life, content, text),
      enabled: true,
      check: null,
      branches: [{ kind: 'certain', changes, notes, ending: 'won', fatal: false, sequel: Boolean(outcome.schedule) }],
    };
  });
}

export function listFightOptions(life, content, event, tell) {
  return life.fight.stage === 'mercy' ? mercyOptions(life, content, event, tell) : roundOptions(life, content, event);
}

// ---------------------------------------------------------------- playing

function roundLines(life, content, foe, move, way, success, { changes, ending }, tell) {
  if (way === 'yield') return [];
  const { [way]: { lines }, graze } = content.combat.telling;
  const say = (list) => tell(life, content, pick(life, list));
  const hurt = changes.some(({ stat, delta }) => stat === 'health' && delta < 0);
  const kind = !success ? 'failure' : 'success';
  const told = [say(!move.harm && lines[`${kind}Idle`] ? lines[`${kind}Idle`] : lines[kind])];
  if (hurt && ending !== 'lost') told.push(say(success || way === 'parry' ? graze : foe.hits));
  return told;
}

// The kill belongs to whoever held the weapon.
function countKill(life) {
  if (life.gear.weapon) life.gear.weapon.kills += 1;
}

// Plays one option on `life`. Returns null while the fight goes on, or { ending, lines, story }:
// `lines` for the screen, which has shown the rest, and `story` for the chronicle.
// `spared` tells what became of a foe who begged for mercy.
export function playFightOption(life, content, event, index, tell) {
  const { fight } = life;
  const foe = currentFoe(life, content, event);
  const spec = fightSpec(event, fight);
  const report = ({ changes, notes }) => {
    fight.changes = changes;
    fight.notes = notes;
    fight.spent = mergeChanges(content, fight.spent, changes);
  };

  if (fight.stage === 'mercy') {
    const { outcome, kills } = mercyChoices(life, content, event)[index];
    report(applyOutcome(life, content, outcome));
    promise(life, outcome);
    if (kills) countKill(life);
    const lines = [tell(life, content, outcome.text), tell(life, content, spec.win.text)];
    return { ending: 'won', spared: !kills, lines, story: [tell(life, content, foe.fall), ...lines] };
  }

  const { way, check } = roundOptions(life, content, event)[index];
  const success = !check || tryLuck(life, check.chance);
  const move = foe.moves[fight.moves[0]];
  const played = resolve(life, content, event, way, success);
  report(played);
  const { ending } = played;
  fight.lines = roundLines(life, content, foe, move, way, success, played, tell);
  if (!ending) {
    fight.round += 1;
    fight.moves = [fight.moves[1], drawMove(life, foe, fight.moves[1])];
    return null;
  }

  const end = (...texts) => {
    const story = texts.map((text) => tell(life, content, text));
    return { ending, lines: [...fight.lines, ...story], story };
  };
  if (ending === 'lost') return end(foe.death.text);
  if (ending === 'fled') return end((spec.fled ?? content.combat.fled).text);
  if (ending === 'yielded') return end((spec.yielded ?? foe.yielded ?? content.combat.yielded).text);
  life.battles.won += 1;
  promise(life, spec.win);
  if (ending === 'calmed') return end(spec.win.text);
  if (foe.mercy) {
    fight.stage = 'mercy';
    fight.lines.push(tell(life, content, foe.fall));
    return null;
  }
  countKill(life);
  return end(foe.fall, spec.win.text);
}

// What one sees of the fight right now, for the screen.
export function fightView(life, content, event, tell) {
  const { fight } = life;
  const foe = currentFoe(life, content, event);
  const [now, next] = fight.moves.map((index) => ({
    text: tell(life, content, foe.moves[index].text),
    changes: blowChanges(life, content, foe.moves[index]),
  }));
  const { vigor, max, round, stage, momentum } = fight;
  return {
    name: foe.name,
    vigor,
    max,
    round,
    momentum,
    blow: stage === 'round' ? now : null,
    // A fighter by trade reads the blow after this one.
    next: stage === 'round' && life.character.school === 'arms' ? next : null,
    plea: stage === 'mercy' ? tell(life, content, content.combat.mercy[foe.mercy].plea) : null,
    yields: foe.ransom !== undefined,
    refusal: foe.ransom === undefined ? tell(life, content, foe.refusal) : null,
  };
}
