// The places under the moon. Each one paints what stays still on `ctx`, and returns
// { floor, moving, spots }: where feet stand, what is painted again at each frame, and
// where the character and the others stand, as shares of the width.
// Original artwork made for this game.

import { COLORS, dither, paintPalace, randomFrom } from '../pixels.js';
import {
  barrel, deadTree, falling, FIRE, flames, floorOf, fog, glow, hills, house, lantern, line, NIGHT, paintSky, penOf, ROOF, sack, smoke, SNOW, snowGround, sparks, STONE, WOOD,
} from './brushes.js';
import { makeFigure, mix, paintFigure, POSES } from './figure.js';

const CHURCH = ['....#......', '...###.....', '....#......', '....#......', '...##......', '...###.....', '..####.....', '..#####....', '..#####....', '..#o###....', '..########.', '..#########', '..####o##o#', '..#########', '..#########'];
const COTTAGE = ['...#....', '..###.#.', '.######.', '########', '.#o####.', '.####o#.', '.######.'];

function outline(px, rows, x, bottom, pallor) {
  rows.forEach((row, dy) => [...row].forEach((cell, dx) => {
    if (cell === '.') return;
    const y = bottom - rows.length + dy;
    const covered = cell === '#' && (rows[dy - 1]?.[dx] ?? '.') === '.' && dither(x + dx, y) < pallor / 130 + 0.3;
    px(x + dx, y, covered ? COLORS.dust : cell === 'o' ? COLORS.window : COLORS.shape);
  }));
}

// The village seen from the hill: here the year begins, and here one looks at the moon.
function hill(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h);
  const horizon = floor - Math.round(h * 0.09) - 4;
  paintSky(ctx, w, h, horizon, state);
  hills(px, w, h, horizon - 6, { bend: 23, high: 4, color: '#2c3c49', seed: 1 });
  if (state.sky === 'sold') paintPalace(ctx, Math.round(w * 0.44), horizon - 6);
  const top = hills(px, w, h, horizon, { bend: 19, high: 2.6, seed: 4 });
  outline(px, CHURCH, Math.round(w * 0.08), top(Math.round(w * 0.08) + 5) + 2, state.pallor);
  for (const [shift, lower] of [[14, 2], [25, 3], [37, 2]]) {
    const x = Math.round(w * 0.08) + shift;
    outline(px, COTTAGE, x, top(x + 4) + lower, state.pallor);
  }
  snowGround(px, w, h, floor - 2, { from: 0.6, path: 0.3, lean: 0.8 });
  deadTree(px, Math.round(w * 0.9), floor + 1, Math.min(34, h * 0.42), 9);
  for (const [share, wide] of [[0.13, 6], [0.72, 5]]) {
    px(w * share, floor + 1, STONE[1], wide, 3);
    px(w * share + 1, floor, COLORS.dust, wide - 2);
  }
  return { floor: floor + 1, moving: [falling(w, h, state)], spots: [0.57, 0.73, 0.85, 0.36] };
}

function road(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h);
  const horizon = floor - 11;
  paintSky(ctx, w, h, horizon, state, { moon: 0.78 });
  // The mountains, and the pass between them.
  for (let x = 0; x < w; x += 1) {
    const peak = Math.min(Math.abs(x - w * 0.66) * 0.9, Math.abs(x - w * 1.02) * 0.75, Math.abs(x - w * 0.08) * 0.8);
    const top = Math.round(horizon - 26 + Math.min(24, peak) + Math.sin(x / 3) * 0.9);
    px(x, top, '#26343f', 1, h - top);
    for (let j = 0; j < 9 - peak * 0.25; j += 1) if (dither(x, top + j) < 0.95 - j * 0.1) px(x, top + j, COLORS.moon[j < 2 ? 2 : 1]);
  }
  hills(px, w, h, horizon - 1, { bend: 17, high: 1.8, seed: 3 });
  snowGround(px, w, h, floor - 5, { from: 2.2 });
  // The road comes from the pass and widens towards us; its ruts are frozen.
  for (let y = horizon - 1; y < h; y += 1) {
    const d = y - horizon + 1;
    const middle = w * 0.6 - d * 0.35 + Math.sin(d / 5) * 3;
    const half = 1 + d * (d < 8 ? 0.7 : 1.5);
    for (let x = Math.round(middle - half); x <= middle + half; x += 1) {
      const rut = Math.abs(Math.abs(x - middle) - half * 0.55) < 1 + d * 0.05;
      px(x, y, rut ? SNOW[0] : dither(x, y) < 0.42 ? SNOW[1] : SNOW[2]);
    }
  }
  // A milestone and a sign that points both ways.
  px(w * 0.88, floor - 9, STONE[2], 6, 10);
  px(w * 0.88 + 5, floor - 8, STONE[4], 1, 9);
  px(w * 0.88, floor - 10, COLORS.dust, 6);
  px(w * 0.88 + 2, floor - 6, STONE[0], 2, 4);
  const sign = Math.round(w * 0.14);
  px(sign, floor - 27, WOOD[1], 2, 28);
  px(sign + 1, floor - 27, WOOD[3], 1, 28);
  px(sign - 3, floor - 25, WOOD[3], 14, 4);
  px(sign + 11, floor - 24, WOOD[3], 1, 2);
  px(sign - 1, floor - 24, WOOD[1], 9);
  px(sign - 9, floor - 18, WOOD[2], 14, 4);
  px(sign - 10, floor - 17, WOOD[2], 1, 2);
  px(sign - 3, floor - 26, COLORS.dust, 14);
  px(sign - 9, floor - 19, COLORS.dust, 9);
  deadTree(px, Math.round(w * 0.97), floor - 5, Math.min(26, h * 0.3), 3);
  return { floor: floor + 2, moving: [falling(w, h, state)], spots: [0.36, 0.64, 0.78, 0.5] };
}

function field(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h);
  const horizon = floor - 9;
  const moving = [];
  paintSky(ctx, w, h, horizon, state, { moon: 0.6 });
  hills(px, w, h, horizon - 4, { bend: 21 });
  // The mill, and its torn sails.
  const mx = Math.round(w * 0.82);
  const base = horizon + 4;
  for (let j = 0; j < 30; j += 1) {
    const half = Math.round(6 + j * 0.16);
    for (let i = -half; i <= half; i += 1) px(mx + i, base - 30 + j, i > half - 2 ? STONE[3] : dither(mx + i, j) < 0.25 || i < 1 - half ? STONE[0] : STONE[1]);
  }
  for (let j = 0; j < 8; j += 1) {
    const half = Math.round(1 + j * 0.85);
    px(mx - half, base - 38 + j, ROOF[0], half * 2 + 1);
    px(mx - half, base - 38 + j, COLORS.dust, 2);
  }
  px(mx - 2, base - 24, COLORS.window, 3, 4);
  px(mx - 3, base - 9, WOOD[1], 6, 9);
  px(mx - 1, base - 9, WOOD[2], 1, 9);
  moving.push((p, t) => {
    for (let s = 0; s < 4; s += 1) {
      const a = t * 0.35 + (s * Math.PI) / 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      for (let i = 0; i < 21; i += 1) {
        p(mx + cos * i, base - 30 + sin * i, WOOD[4]);
        if (i > 5 && !(s === 2 && i > 13)) for (let k = 1; k < 4; k += 1) p(mx + cos * i - sin * k, base - 30 + sin * i + cos * k, (i + k) % 3 ? '#a9a48f' : '#7d7966');
      }
    }
    p(mx - 1, base - 31, WOOD[0], 3, 3);
  });
  snowGround(px, w, h, floor - 3, { from: 2.6 });
  for (let row = floor + 1; row < h; row += 4) for (let x = 0; x < w; x += 1) if (dither(x, row) < 0.34) px(x, row + Math.sin(x / 9) * 0.8, SNOW[1]);
  // A fence with a plank missing, and a haystack.
  for (let x = -4; x < w * 0.62; x += 13) {
    px(x, floor - 12, WOOD[1], 3, 11);
    px(x + 2, floor - 12, WOOD[3], 1, 11);
    px(x, floor - 13, COLORS.dust, 3);
    if (Math.round(x / 13) !== 2) {
      px(x + 3, floor - 10, WOOD[2], 10, 2);
      px(x + 3, floor - 11, COLORS.dust, 10);
    }
    px(x + 3, floor - 5, WOOD[2], 10, 2);
  }
  const hay = Math.round(w * 0.96);
  for (let j = 0; j < 15; j += 1) {
    const half = Math.round(Math.sqrt(j / 15) * 12);
    for (let i = -half; i <= half; i += 1) px(hay + i, floor - 14 + j, j < 2 || (j < 4 && dither(i + 40, j) < 0.6) ? COLORS.dust : dither(i + 40, j * 3) < 0.4 ? '#8b7a4e' : '#a8935c');
  }
  moving.push(falling(w, h, state));
  return { floor: floor + 2, moving, spots: [0.36, 0.62, 0.76, 0.5] };
}

function wood(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h);
  const moving = [];
  paintSky(ctx, w, h, floor + 4, state, { moon: 0.6 });
  const trunks = (seed, count, colors, wide, base, sway) => {
    const random = randomFrom(seed);
    for (let n = 0; n < count; n += 1) {
      const x = ((n + 0.2 + random() * 0.6) / count) * w;
      const thick = wide + Math.round(random() * wide * 0.6);
      const lean = (random() - 0.5) * sway;
      for (let y = 0; y < base; y += 1) {
        const at = x + ((base - y) / base) * lean + Math.sin(y / 9 + n) * 0.6;
        const grow = y > base - 5 ? Math.round((y - base + 5) * 0.4) : 0;
        px(at - grow, y, colors[1], thick + grow * 2);
        px(at - grow, y, colors[0], Math.max(1, Math.round(thick * 0.3)));
        px(at + thick + grow - 1, y, colors[2]);
      }
      for (let b = 0; b < 4 + base / 40; b += 1) {
        const y0 = base * (0.05 + random() * 0.6);
        const side = random() > 0.5 ? 1 : -1;
        const long = 5 + random() * wide * 3;
        for (let i = 0; i < long; i += 1) {
          const y = y0 - i * 0.55 + Math.sin(i / 3) * 0.8;
          const at = x + (side > 0 ? thick : 0) + side * i;
          px(at, y, colors[1], 1, i < long / 2 && wide > 3 ? 2 : 1);
          if (i % 3 && dither(i, Math.round(y) & 3) < 0.6) px(at, y - 1, colors[2]);
        }
      }
    }
  };
  trunks(5, Math.round(w / 9), ['#41535f', '#4a5c68', '#5b6a74'], 2, floor - 5, 4);
  for (let y = 0; y < floor; y += 1) for (let x = 0; x < w; x += 1) if (dither(x, y) < (y / floor) * 0.34) px(x, y, COLORS.sky[4]);
  trunks(23, Math.round(w / 21), ['#26323b', '#2f3e49', '#4a5c68'], 4, floor - 4, 6);
  snowGround(px, w, h, floor - 1, { from: 4 });

  // The hanged, on their bough.
  const bough = Math.round(floor - 47);
  for (let x = 6; x < w * 0.68; x += 1) {
    const y = Math.round(bough + Math.sin(x / 14) * 2 - x * 0.02);
    const thick = x < w * 0.25 ? 5 : x < w * 0.5 ? 4 : x < w * 0.62 ? 3 : 1;
    px(x, y, NIGHT, 1, thick);
    px(x, y + thick - 1, '#26323b');
    if (dither(x, 2) < 0.85) px(x, y - 1, COLORS.moon[2]);
  }
  const hanged = [
    [0.12, 17, 0, makeFigure({ name: 'Gaspard', age: 40, dead: true, look: { cloth: '#4a4640', bald: true, ribs: true } })],
    [0.5, 12, 2.1, makeFigure({ name: 'Mathilde', gender: 'female', age: 30, dead: true, look: { cloth: '#5d5563', long: true } })],
  ];
  for (const [share, rope, shift, draw] of hanged) {
    moving.push((p, t) => {
      const swing = Math.sin(t * 0.8 + shift);
      const x = w * share + swing * 1.6;
      for (let i = 0; i < rope; i += 1) p(w * share + swing * 1.6 * (i / rope), bough + 2 + i, '#86694f');
      const { pixels, top } = draw({ ...POSES.stand, lean: swing * 2, head: 22, armF: [2, 4], armB: [-3, 0], legF: [3, 6], legB: [-2, 2] }, { weapon: 'fists' });
      paintFigure(p.ctx, { pixels: pixels.map(([a, b, color]) => [a, b, mix(color, '#2c3c49', 0.45)]) }, x, bough + rope - top + 1);
    });
  }

  // Two great trunks close to us, and stones under the snow.
  for (const [x, wide] of [[-3, 11], [w - 9, 13]]) {
    const foot = Math.min(h, floor + 7);
    for (let y = 0; y < foot; y += 1) {
      const grow = y > foot - 9 ? Math.round(((y - foot + 9) / 9) ** 2 * 6) : 0;
      for (let i = -grow; i < wide + grow; i += 1) {
        const bark = Math.sin(i * 1.9 + Math.sin(y / 6 + i) * 0.7);
        px(x + i, y, i >= wide + grow - 2 ? '#54636d' : i <= -grow + 1 ? '#10171d' : bark > 0.55 ? '#33434f' : bark < -0.6 ? NIGHT : '#222d36');
      }
      if (y > foot - 9 && dither(x + 9, y) < 0.7) px(x + wide + grow - 1, y, COLORS.dust);
    }
  }
  for (const [share, wide] of [[0.2, 6], [0.86, 5]]) {
    px(w * share, floor - 1, STONE[1], wide, 3);
    px(w * share + 1, floor - 2, COLORS.dust, wide - 2);
    px(w * share + wide - 1, floor - 1, STONE[3], 1, 3);
  }
  moving.push(fog(w, floor - 9, 8, 21), falling(w, h, state));
  return { floor: floor + 2, moving, spots: [0.36, 0.72, 0.62, 0.24] };
}

export function tombstone(px, x, y, wide, high) {
  for (let j = 0; j < 3; j += 1) for (let i = -1; i < wide + 5; i += 1) if (dither(Math.round(x) + i, Math.round(y) + j) > 0.35 + j * 0.2) px(x + i - 3, y + j, SNOW[0]);
  px(x, y - high + 1, STONE[2], wide, high - 1);
  px(x + 1, y - high, STONE[2], wide - 2);
  px(x, y - high + 1, STONE[1], 1, high - 1);
  px(x + wide - 1, y - high + 1, STONE[4], 1, high - 1);
  px(x + 1, y - high - 1, COLORS.dust, wide - 2);
  if (wide > 5) {
    px(x + 2, y - high + 3, STONE[0], wide - 4);
    px(x + 2, y - high + 5, STONE[0], wide - 5);
  }
  px(x - 1, y - 1, COLORS.dust, wide + 2);
}

function woodenCross(px, x, y, high) {
  px(x + 2, y - high, WOOD[1], 2, high);
  px(x + 3, y - high, WOOD[3], 1, high);
  px(x, y - high + 3, WOOD[2], 6, 2);
  px(x, y - high + 2, COLORS.dust, 6);
  px(x + 2, y - high - 1, COLORS.dust, 2);
}

function graveyard(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h);
  const horizon = floor - 12;
  const moving = [];
  paintSky(ctx, w, h, horizon, state, { moon: 0.7 });
  hills(px, w, h, horizon - 5, { seed: 2 });
  if (state.sky === 'sold') paintPalace(ctx, Math.round(w * 0.42), horizon - 4);
  // The chapel, behind the fence.
  const cx = Math.round(w * 0.06);
  px(cx, horizon - 20, '#26323b', 10, 22);
  for (let j = 0; j < 12; j += 1) {
    const half = Math.max(1, Math.round((j + 1) * 0.46));
    px(cx + 5 - half, horizon - 32 + j, ROOF[0], half * 2);
    px(cx + 5 - half, horizon - 32 + j, COLORS.moon[2]);
  }
  px(cx + 5, horizon - 36, ROOF[0], 1, 5);
  px(cx + 3, horizon - 35, ROOF[0], 5);
  px(cx + 9, horizon - 11, '#26323b', 20, 13);
  for (let j = 0; j < 6; j += 1) px(cx + 9 - (j > 3 ? 1 : 0), horizon - 16 + j, j < 2 ? COLORS.dust : ROOF[0], 21 + (j > 3 ? 1 : 0));
  px(cx + 4, horizon - 15, COLORS.window, 2, 4);
  for (const i of [14, 20, 25]) px(cx + i, horizon - 7, COLORS.window, 2, 4);
  for (let x = 0; x < w; x += 5) {
    px(x, horizon - 4, ROOF[0], 1, 11);
    px(x, horizon - 5, STONE[3]);
  }
  px(0, horizon - 2, ROOF[0], w);
  px(0, horizon + 3, ROOF[0], w);
  snowGround(px, w, h, floor - 5, { from: 1.2 });
  for (const [share, y, wide, high] of [[0.3, 7, 5, 6], [0.55, 7, 5, 7], [0.8, 7, 5, 6]]) tombstone(px, w * share, floor - y, wide, high);
  woodenCross(px, w * 0.44, floor - 8, 8);
  woodenCross(px, w * 0.9, floor - 6, 9);
  tombstone(px, w * 0.05, floor - 1, 8, 11);
  woodenCross(px, w * 0.2, floor - 2, 12);
  tombstone(px, w * 0.92, floor + 2, 9, 13);
  // The open grave, the earth beside it, a spade.
  const gx = Math.round(w * 0.6);
  px(gx, floor - 1, '#0f151a', 24, 5);
  px(gx - 1, floor, '#0f151a', 26, 3);
  px(gx, floor - 2, COLORS.dust, 24);
  for (let i = 0; i < 15; i += 1) {
    const high = Math.round(Math.sin((i / 14) * Math.PI) * 6 + (i % 3 === 0 ? 1 : 0));
    px(gx + 25 + i, floor + 1 - high, i > 9 ? WOOD[3] : WOOD[2], 1, high + 1);
    if (i % 2) px(gx + 25 + i, floor + 1 - high, WOOD[4]);
  }
  px(gx + 33, floor - 17, WOOD[4], 1, 13);
  px(gx + 31, floor - 18, WOOD[4], 5);
  // A dead tree, and the crow that waits.
  const tree = Math.round(w * 0.86);
  const branch = (x0, y0, x1, y1, thick) => {
    line(px, tree + x0, floor - y0, tree + x1, floor - y1, NIGHT, thick);
    if (Math.abs(x1 - x0) > 3) for (let i = 0; i < 1; i += 0.12) px(tree + x0 + (x1 - x0) * i, floor - y0 + (y0 - y1) * i - 1, COLORS.moon[2]);
  };
  for (const part of [[0, 8, -1, 30, 3], [-1, 24, -13, 36, 2], [-8, 31, -9, 41, 1], [0, 29, 9, 42, 2], [5, 36, 13, 38, 1], [0, 30, -2, 46, 1], [-12, 35, -19, 34, 1]]) branch(...part);
  moving.push((p, t) => {
    const look = Math.sin(t * 0.9) > 0.6;
    const x = tree - 17;
    const y = floor - 38;
    p(x, y, '#0c1116', 4, 3);
    p(x - 1, y + 2, '#0c1116', 2);
    p(x + (look ? 1 : 3), y - 2, '#0c1116', 2, 2);
    p(x + (look ? 0 : 5), y - 1, WOOD[4]);
  });
  // A lantern on its post.
  const post = Math.round(w * 0.37);
  px(post, floor - 24, WOOD[1], 2, 24);
  px(post + 1, floor - 24, WOOD[3], 1, 24);
  px(post, floor - 25, WOOD[2], 8);
  px(post, floor - 26, COLORS.dust, 8);
  glow(ctx, w, h, post + 7, floor - 17, 34, '#f0b060', 0.72);
  moving.push(lantern(post + 5, floor - 22), fog(w, floor - 11, 7, 3), falling(w, h, state));
  return { floor: floor + 2, moving, spots: [0.47, 0.72, 0.84, 0.26] };
}

function river(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h);
  const bank = floor - 6;
  const horizon = floor - 17;
  paintSky(ctx, w, h, horizon, state, { moon: 0.74 });
  hills(px, w, h, horizon, { bend: 18, high: 2.6, seed: 5 });
  // The ice, and the moon in it.
  for (let y = horizon + 3; y < bank; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const crack = Math.abs(Math.sin(x / 11 + y * 0.9) + Math.sin(x / 5.3 - y * 0.4)) < 0.09;
      const shine = Math.abs(x - w * 0.3 + Math.sin(y * 1.3) * 3) < 9 - (y - horizon) * 0.3 && dither(x, y) < 0.55;
      px(x, y, crack ? SNOW[3] : shine ? SNOW[3] : dither(x, y * 2) < 0.3 ? '#4a6170' : '#3c5260');
    }
  }
  // The bridge: old stone, two arches, and the snow on its wall.
  const start = Math.round(w * 0.46);
  const deck = horizon - 6;
  const arches = [27, 62, 97, 132];
  for (let x = start; x < w; x += 1) {
    const i = x - start;
    const top = deck + 9 - Math.round(Math.min(9, i * 0.4));
    for (let y = top; y <= bank; y += 1) {
      const near = Math.min(...arches.map((middle) => Math.hypot((i - middle) / 13, Math.min(0, y - bank + 2) / 15)));
      if (near < 1) continue;
      const row = (y - top) >> 2;
      const joint = (y - top) % 4 === 0 || (i + (row % 2) * 4) % 8 === 0;
      px(x, y, near < 1.16 ? STONE[3] : joint ? STONE[0] : dither(i >> 3, row) < 0.4 ? STONE[2] : STONE[1]);
    }
    px(x, top - 1, i % 8 === 0 ? STONE[0] : STONE[2], 1, 2);
    px(x, top - 2, COLORS.dust);
  }
  snowGround(px, w, h, floor - 3, { from: 5 });
  // Reeds.
  for (const share of [0.05, 0.08, 0.1, 0.42, 0.45, 0.93, 0.96]) {
    const high = 8 + ((share * 100) % 5);
    line(px, w * share, bank + 3, w * share + 2, bank + 3 - high, '#86795a');
    px(w * share + 2, bank + 1 - high, WOOD[2], 1, 4);
  }
  return { floor: floor + 2, moving: [fog(w, horizon + 4, 6, 40), falling(w, h, state)], spots: [0.34, 0.6, 0.76, 0.18] };
}

function market(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h);
  const base = floor - 7;
  const moving = [];
  paintSky(ctx, w, h, base - 14, state, { moon: 0.76 });
  hills(px, w, h, base - 18, { bend: 20 });
  house(px, -8, base, 36, 24, { roof: 13, moving });
  house(px, Math.round(w * 0.24), base - 1, 27, 17, { roof: 11, windows: 1, door: false });
  house(px, w - 32, base, 40, 26, { roof: 14, moving });
  // The bell tower, over the roofs.
  const tower = Math.round(w * 0.62);
  px(tower, base - 34, '#26323b', 12, 34);
  px(tower + 10, base - 34, '#3b4d5a', 2, 34);
  for (let j = 0; j < 11; j += 1) {
    const half = Math.round((j + 1) * 0.68);
    px(tower + 6 - half, base - 45 + j, ROOF[j % 3 ? 1 : 0], half * 2);
    px(tower + 6 - half, base - 45 + j, COLORS.dust, 2);
  }
  px(tower + 3, base - 31, NIGHT, 6, 7);
  px(tower + 5, base - 29, '#e3bd70', 3, 3);
  snowGround(px, w, h, floor - 5, { from: 3.3 });
  for (let y = floor - 5; y < h; y += 3) for (let x = (y * 5) % 7; x < w; x += 7) if (dither(x, y) < 0.45) px(x, y, SNOW[1], 3);
  // Two stalls under their cloths.
  const stall = (x, colors) => {
    px(x, floor - 24, WOOD[1], 1, 22);
    px(x + 25, floor - 24, WOOD[1], 1, 22);
    for (let i = -2; i < 28; i += 1) px(x + i, floor - 27 + Math.abs(i - 13) * 0.12, colors[Math.floor((i + 2) / 5) % 2], 1, 6 + (Math.floor((i + 2) / 2.5) % 2));
    px(x - 2, floor - 28, COLORS.dust, 30, 2);
    px(x - 1, floor - 11, WOOD[4], 28, 2);
    px(x, floor - 9, WOOD[2], 26, 7);
    for (let i = 0; i < 5; i += 1) {
      const color = ['#a8655a', '#e3bd70', '#7c9a86', '#cbb894', '#8a5f4c'][(i + x) % 5];
      px(x + 1 + i * 5, floor - 13, color, 4, 2);
      px(x + 2 + i * 5, floor - 14, color, 2);
    }
    moving.push(lantern(x + 11, floor - 20));
    glow(ctx, w, h, x + 13, floor - 16, 22, '#f0b060', 0.5);
  };
  stall(Math.round(w * 0.06), ['#8a4a44', '#cbb894']);
  stall(Math.round(w * 0.74), ['#46586b', '#cbb894']);
  barrel(px, Math.round(w * 0.7) - 4, floor - 1);
  sack(px, Math.round(w * 0.28), floor - 1);
  moving.push(falling(w, h, state));
  return { floor: floor + 3, moving, spots: [0.38, 0.6, 0.74, 0.22] };
}

// In front of one's own door.
function doorstep(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h);
  const base = floor - 1;
  const moving = [];
  paintSky(ctx, w, h, base - 14, state, { moon: 0.74 });
  hills(px, w, h, base - 16, { bend: 18, seed: 6 });
  house(px, Math.round(w * 0.78), base - 7, 26, 15, { roof: 10, windows: 1, door: false, moving });
  deadTree(px, Math.round(w * 0.71), base - 5, Math.min(26, h * 0.35), 14);
  snowGround(px, w, h, floor - 6, { from: 0.4 });
  // The wall, up to the eaves; the roof goes on above the picture.
  const wide = Math.round(w * 0.47);
  const eaves = base - 41;
  for (let y = eaves; y < base; y += 1) {
    for (let x = 0; x < wide; x += 1) px(x, y, dither(x, y) < 0.14 ? '#4a4540' : x > wide - 3 ? '#7d7466' : dither(x >> 2, y >> 2) < 0.3 ? '#5d564c' : '#655d52');
  }
  for (const x of [0, Math.round(wide * 0.36), Math.round(wide * 0.72), wide - 3]) {
    px(x, eaves, WOOD[1], 3, base - eaves);
    px(x + 2, eaves, WOOD[3], 1, base - eaves);
  }
  px(0, eaves + 17, WOOD[1], wide, 3);
  px(0, eaves + 17, WOOD[3], wide);
  for (let y = Math.max(0, eaves - 22); y < eaves + 3; y += 1) {
    const reach = wide + 7 - Math.round((eaves + 3 - y) * 0.55);
    for (let x = 0; x < reach; x += 1) px(x, y, y > eaves ? WOOD[0] : dither(x, y) < (y - eaves + 24) / 34 ? ROOF[(y + (x % 6 === 0 ? 1 : 0)) % 4 === 0 ? 0 : 1] : COLORS.dust);
    px(reach - 2, y, COLORS.dust, 3);
  }
  // The door, the lit window, the lamp, the bench.
  const door = Math.round(wide * 0.72) + 3;
  const leaf = Math.max(8, wide - door - 4);
  px(door, base - 22, WOOD[0], leaf + 1, 22);
  for (let i = 0; i < leaf; i += 1) px(door + i, base - 21, i % 3 === 0 ? WOOD[1] : WOOD[2], 1, 21);
  px(door, base - 17, STONE[1], leaf - 2);
  px(door, base - 6, STONE[1], leaf - 2);
  px(door + leaf - 3, base - 11, COLORS.window, 1, 2);
  px(door - 2, base, STONE[3], leaf + 5, 2);
  const win = Math.round(wide * 0.36) + 6;
  px(win - 1, base - 20, WOOD[0], 14, 12);
  px(win, base - 19, COLORS.window, 12, 10);
  px(win + 5, base - 19, WOOD[1], 2, 10);
  px(win, base - 15, WOOD[1], 12);
  px(win - 2, base - 8, COLORS.dust, 16);
  px(2, base - 7, WOOD[3], 13, 2);
  px(3, base - 5, WOOD[1], 2, 5);
  px(12, base - 5, WOOD[1], 2, 5);
  px(2, base - 8, COLORS.dust, 13);
  glow(ctx, w, h, win + 6, base - 14, 27, '#f0b060', 0.42);
  glow(ctx, w, h, wide + 5, base - 24, 25, '#f0b060', 0.5);
  px(wide, base - 30, WOOD[2], 6);
  moving.push(lantern(wide + 3, base - 28), falling(w, h, state));
  return { floor: floor + 3, moving, spots: [0.44, 0.68, 0.82, 0.24] };
}

function camp(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h);
  const moving = [];
  paintSky(ctx, w, h, floor - 14, state, { moon: 0.72 });
  const top = hills(px, w, h, floor - 19, { bend: 25, high: 5, seed: 2 });
  // The fires of the others, on the hill across.
  moving.push((p, t) => { for (let i = 0; i < 9; i += 1) { const x = Math.round(w * (0.42 + i * 0.065)); if (Math.sin(t * 3 + i * 2) > -0.7) p(x, top(x) + 4 + (i % 3) * 2, FIRE[i % 2 ? 3 : 2]); } });
  for (let x = 0; x < w; x += 4) {
    const high = 17 + ((x * 7) % 4);
    px(x, floor - 5 - high, WOOD[1], 3, high);
    px(x + 2, floor - 5 - high, WOOD[2], 1, high);
    px(x + 1, floor - 6 - high, COLORS.dust);
  }
  px(0, floor - 15, WOOD[0], w);
  snowGround(px, w, h, floor - 4, { from: 1.9 });
  const tent = (x, high, colors) => {
    for (let j = 0; j < high; j += 1) {
      const half = Math.round(j * 0.72) + 1;
      for (let i = -half; i <= half; i += 1) px(x + i, floor - 2 - high + j, i > half - 2 ? colors[2] : i < -half * 0.4 ? colors[0] : colors[1]);
      if (dither(x, j) < 0.7) px(x - half, floor - 2 - high + j, COLORS.dust, 2);
      if (j > high * 0.35) px(x - Math.round((j - high * 0.35) * 0.22), floor - 2 - high + j, NIGHT, Math.max(1, Math.round((j - high * 0.35) * 0.44)));
    }
    px(x, floor - 5 - high, WOOD[3], 1, 4);
  };
  tent(Math.round(w * 0.14), 25, ['#6b6354', '#8a806b', '#a89c82']);
  tent(Math.round(w * 0.9), 22, ['#5d4a44', '#7a5f55', '#977a6c']);
  const flag = Math.round(w * 0.3);
  px(flag, floor - 40, WOOD[3], 1, 39);
  moving.push((p, t) => { for (let i = 0; i < 13; i += 1) p(flag + 1 + i, floor - 39 + Math.sin(t * 4 + i * 0.6) * (i * 0.12), i % 5 === 2 ? '#e6e7dc' : '#8a4a44', 1, 8); });
  const fire = Math.round(w * 0.53);
  px(fire - 7, floor, WOOD[1], 15, 2);
  px(fire - 5, floor - 1, WOOD[2], 11);
  glow(ctx, w, h, fire, floor - 6, 48, '#f0a058', 0.6);
  moving.push(flames(fire - 5, floor - 1, 11), sparks(fire, floor - 9, 24, 5), smoke(fire, floor - 16, 20), falling(w, h, state));
  return { floor: floor + 3, moving, spots: [0.37, 0.7, 0.83, 0.24] };
}

export const OUTDOORS = { hill, road, field, wood, graveyard, river, market, doorstep, camp };
