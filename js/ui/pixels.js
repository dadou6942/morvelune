// What every scenery shares: the palette, the grain of the pixels, and the dead moon.
// Original artwork made for this game.

export const COLORS = {
  sky: ['#17212a', '#1f2c37', '#2c3c49', '#41535f', '#61727a'],
  moon: ['#5b6a74', '#8a969b', '#bcc3bc', '#e6e7dc'],
  far: '#33444f',
  near: '#1f2a33',
  shape: '#121a21',
  dust: '#e6e7dc',
  window: '#e3bd70',
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const dither = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

export function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// The moon is a set of blocks; each has a moment at which it breaks away.
function buildMoon(radius) {
  const random = randomFrom(300);
  const seeds = Array.from({ length: Math.round(radius * 4) }, () => {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * radius;
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    const lean = ((-x + y) / radius / Math.SQRT2 + 1) / 2; // 1 at the lower left edge
    return { x, y, breaksAt: 1.12 - lean * 0.95 + (random() - 0.5) * 0.3, drift: 0.6 + random() * 0.8, spin: random() - 0.5 };
  });
  const craters = [[-0.35, -0.3, 0.24], [0.3, -0.45, 0.15], [0.42, 0.2, 0.28], [-0.1, 0.35, 0.17], [0.05, -0.05, 0.11], [0.68, -0.2, 0.12]];
  const pixels = [];
  for (let y = -radius; y <= radius; y += 1) {
    for (let x = -radius; x <= radius; x += 1) {
      if (x * x + y * y > radius * radius + 1) continue;
      let nearest = 0;
      let best = Infinity;
      let second = Infinity;
      seeds.forEach((seed, index) => {
        const d = (seed.x - x) ** 2 + (seed.y - y) ** 2;
        if (d < best) { second = best; best = d; nearest = index; } else if (d < second) second = d;
      });
      let light = 0.8 + (x - y) / radius * 0.28;
      for (const [cx, cy, r] of craters) {
        const d = Math.hypot(x / radius - cx, y / radius - cy);
        if (d < r) light -= 0.24;
        else if (d < r + 0.05) light += 0.12;
      }
      const edge = Math.sqrt(second) - Math.sqrt(best) < 0.7;
      pixels.push({ x, y, block: nearest, light: edge ? light - 0.16 : light });
    }
  }
  return { seeds, pixels };
}

const moons = new Map(); // by radius: a moon is long to build, and always the same

// `decay` goes from 0 (whole) to 1 (gone): the blocks fall one after the other, to the lower left.
export function paintMoon(ctx, { radius, cx, cy, decay }) {
  if (!moons.has(radius)) moons.set(radius, buildMoon(radius));
  const { seeds, pixels } = moons.get(radius);
  for (const { x, y, block, light } of pixels) {
    const { breaksAt, drift, spin } = seeds[block];
    const loose = (decay - breaksAt) / 0.24;
    let px = cx + x;
    let py = cy + y;
    if (loose > 1) continue;
    if (loose > 0) {
      if (dither(x, y) < loose * 0.75) continue;
      const away = 2 + loose * radius * 0.8 * drift;
      px += Math.round(-away * 0.75 + spin * 3);
      py += Math.round(away * 0.7 + spin * 4);
    }
    const shade = Math.max(0, Math.min(3, Math.floor(light * 3 + dither(px, py) * 0.9)));
    ctx.fillStyle = COLORS.moon[loose > 0 ? Math.max(0, shade - 1) : shade];
    ctx.fillRect(px, py, 1, 1);
  }
}

// The two marks that the end of the long quest may leave on the horizon.

export function paintLittleMoon(ctx, { cx, cy, radius }) {
  for (let y = -radius - 2; y <= radius + 2; y += 1) {
    for (let x = -radius - 2; x <= radius + 2; x += 1) {
      const distance = Math.hypot(x, y);
      if (distance > radius + 0.4) {
        if (distance > radius + 2.4 || dither(cx + x, cy + y) > 0.35) continue;
        ctx.fillStyle = COLORS.moon[1]; // the only light left up there
      } else ctx.fillStyle = COLORS.moon[distance > radius - 1 && x + y > 0 ? 2 : 3];
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
}

const PALACE = ['....#......', '....#......', '...###.....', '...#o#.....', '...#o#...#.', '...###...#.', '...###..###', '.#.###..###', '.#.########', '###########', '###########', '###########', '###########'];

export function paintPalace(ctx, x, bottom) {
  PALACE.forEach((row, dy) => [...row].forEach((cell, dx) => {
    if (cell === '.') return;
    ctx.fillStyle = cell === 'o' ? COLORS.window : COLORS.shape;
    ctx.fillRect(x + dx, bottom - PALACE.length + dy, 1, 1);
  }));
}
