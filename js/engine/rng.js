// Seeded random numbers. The generator's position lives in the life itself,
// so it is saved with it: reloading the page never gives a second roll.

export function nextRandom(life) {
  life.rng = (life.rng + 0x6d2b79f5) >>> 0;
  let t = life.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Draws against a chance in percent. The number drawn is kept for the screen to show.
export function tryLuck(life, chance) {
  const drawn = nextRandom(life) * 100;
  life.roll = { chance, drawn };
  return drawn < chance;
}

export function randomInt(life, min, max) {
  return min + Math.floor(nextRandom(life) * (max - min + 1));
}

export function pick(life, list) {
  return list[Math.floor(nextRandom(life) * list.length)];
}

export function pickWeighted(life, list, weightOf) {
  const total = list.reduce((sum, item) => sum + weightOf(item), 0);
  let target = nextRandom(life) * total;
  for (const item of list) {
    target -= weightOf(item);
    if (target < 0) return item;
  }
  return list[list.length - 1];
}
