// Everything numeric: effective values, effects, chances of success.
// Players are shown numbers before they choose, so previews and real changes
// must come from the same function: `applyEffects`, run on a copy or for real.

export const CHANCE_MIN = 5;
export const CHANCE_MAX = 95;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function statInfo(content, stat) {
  return content.stats.find((item) => item.id === stat);
}

// Race, quality and flaw all carry the same optional rule fields.
function ruleSources(life, content) {
  const { race, quality, flaw } = life.character;
  return [
    content.races.find((item) => item.id === race),
    content.qualities.find((item) => item.id === quality),
    content.flaws.find((item) => item.id === flaw),
  ].filter(Boolean);
}

export function healthCap(age, content) {
  const { startAge, capLossPerYear } = content.balance.oldAge;
  return clamp(100 - Math.max(0, age - startAge) * capLossPerYear, 20, 100);
}

export function statMax(life, content, stat) {
  return stat === 'health' ? healthCap(life.age, content) : statInfo(content, stat).max;
}

export function pallorStage(life, content) {
  const reached = content.balance.pallorStages.filter((stage) => life.stats.corruption >= stage.at);
  return reached.length ? reached[reached.length - 1] : null;
}

// Value used for tests and conditions: base value plus what the Pallor lends or takes.
export function effectiveStat(life, content, stat) {
  const bonus = pallorStage(life, content)?.modifiers?.[stat] ?? 0;
  const { min, max } = statInfo(content, stat);
  return clamp(life.stats[stat] + bonus, min, max);
}

export function yearlyRule(life, content, stat) {
  const fromRules = ruleSources(life, content).reduce((sum, rule) => sum + (rule.yearly?.[stat] ?? 0), 0);
  return fromRules + (pallorStage(life, content)?.yearly?.[stat] ?? 0);
}

export function agingScale(life, content) {
  return ruleSources(life, content).reduce((scale, rule) => scale * (rule.agingScale ?? 1), 1);
}

// A check with a fixed `chance` depends on nobody's talent.
export function chanceOf(life, content, check) {
  if (check.chance !== undefined) return check.chance;
  const bonus = ruleSources(life, content).reduce((sum, rule) => sum + (rule.checkBonus ?? 0), 0);
  const chance = 50 + effectiveStat(life, content, check.stat) - check.difficulty + bonus;
  return clamp(Math.round(chance), CHANCE_MIN, CHANCE_MAX);
}

function scaleDelta(life, content, stat, delta) {
  const side = delta > 0 ? 'gain' : 'loss';
  const factor = ruleSources(life, content).reduce((f, rule) => f * (rule.scale?.[stat]?.[side] ?? 1), 1);
  if (factor === 1) return delta;
  return Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta) * factor));
}

// The better you already are, the less a year of practice teaches you.
function trainedDelta(life, stat, delta) {
  return Math.max(1, Math.round(delta * (1 - life.stats[stat] / 100) * 1.4));
}

// Applies effects to `life` and returns what really changed, in stat order.
export function applyEffects(life, content, effects = {}, { trained = [] } = {}) {
  const changes = [];
  for (const { id: stat, min } of content.stats) {
    const wanted = effects[stat];
    if (!wanted) continue;
    const delta = trained.includes(stat)
      ? trainedDelta(life, stat, wanted)
      : scaleDelta(life, content, stat, wanted);
    const before = life.stats[stat];
    // Never let an ageing cap turn a gain into a loss.
    const max = Math.max(statMax(life, content, stat), delta > 0 ? before : min);
    life.stats[stat] = clamp(before + delta, min, max);
    if (life.stats[stat] !== before) changes.push({ stat, delta: life.stats[stat] - before });
  }
  return changes;
}

export function mergeChanges(content, ...lists) {
  const totals = {};
  for (const { stat, delta } of lists.flat()) totals[stat] = (totals[stat] ?? 0) + delta;
  return content.stats
    .filter(({ id }) => totals[id])
    .map(({ id }) => ({ stat: id, delta: totals[id] }));
}

export function isFatal(life) {
  return life.stats.health <= 0 || life.stats.corruption >= 100;
}
