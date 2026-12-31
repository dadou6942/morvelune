// The things a scene is about: a coffin, a cart, a cow, a piece of the moon. Each one is
// painted with its middle at `x` and its foot at `y`. Original artwork made for this game.

import { COLORS, dither } from '../pixels.js';
import { barrel, FIRE, flames, LINEN, line, NIGHT, sack, SNOW, STONE, WOOD } from './brushes.js';
import { BEAST_POSES, makeBeast } from './beast.js';
import { paintFigure } from './figure.js';

const thing = (wide, paint) => ({ wide, paint });

function beast(kind, wide, mirror = true) {
  const draw = makeBeast(kind);
  return thing(wide, (px, x, y, t) => {
    const nod = Math.sin(t * 0.7 + wide) > 0.7 ? 2 : 0;
    paintFigure(px.ctx, draw({ ...BEAST_POSES.guard, neck: nod }, { mirror, time: t }), x, y);
  });
}

function box(px, x, y, wide, high, tones = [WOOD[1], WOOD[2], WOOD[4]]) {
  px(x, y - high, NIGHT, wide, high);
  px(x + 1, y - high + 1, tones[1], wide - 2, high - 2);
  px(x + 1, y - high + 1, tones[2], wide - 2);
  px(x + 1, y - high + 1, tones[0], 1, high - 2);
}

function coffin(px, x, y) {
  for (let i = -15; i <= 15; i += 1) {
    const cut = i < -10 ? (-10 - i) * 0.4 : i > -6 ? (i + 6) * 0.07 : 0;
    px(x + i, y - 9 + cut, NIGHT, 1, 9 - cut * 1.6);
    if (Math.abs(i) < 15) px(x + i, y - 8 + cut, (i + 15) % 8 === 0 ? WOOD[1] : WOOD[2], 1, 7 - cut * 1.6);
    if (Math.abs(i) < 15) px(x + i, y - 8 + cut, WOOD[4]);
  }
  px(x - 7, y - 7, STONE[4], 1, 5);
  px(x - 9, y - 6, STONE[4], 5);
}

function wheel(px, x, y, radius) {
  for (let a = 0; a < 6.28; a += 0.12) px(x + Math.cos(a) * radius, y + Math.sin(a) * radius, WOOD[1]);
  for (let a = 0; a < 6.28; a += 0.785) line(px, x, y, x + Math.cos(a) * (radius - 1), y + Math.sin(a) * (radius - 1), WOOD[3]);
  px(x - 1, y - 1, NIGHT, 2, 2);
}

function cart(px, x, y, tilt = 0, load = true) {
  if (load) {
    sack(px, x - 13, y - 11 - tilt);
    sack(px, x - 4, y - 11, '#a89c82');
    barrel(px, x + 5, y - 10 + tilt);
  }
  for (let i = -17; i <= 17; i += 1) {
    const slope = Math.round((i / 17) * tilt);
    px(x + i, y - 14 + slope, WOOD[4]);
    px(x + i, y - 13 + slope, i % 7 === 0 ? WOOD[1] : WOOD[2], 1, 7);
    px(x + i, y - 6 + slope, NIGHT);
  }
  for (let i = 0; i < 12; i += 1) px(x + 17 + i, y - 8 + tilt + i * 0.35, WOOD[3], 1, 2);
  wheel(px, x - 9, y - 5, 5);
  if (!tilt) wheel(px, x + 8, y - 5, 5);
  else { px(x + 7, y - 2, WOOD[1], 12, 2); px(x + 10, y - 3, WOOD[3], 6); }
}

function stone(px, x, y) {
  px(x - 7, y - 17, NIGHT, 15, 17);
  px(x - 6, y - 16, STONE[2], 13, 16);
  px(x - 5, y - 18, STONE[2], 11, 2);
  px(x + 6, y - 16, STONE[4], 1, 16);
  px(x - 6, y - 16, STONE[1], 1, 16);
  px(x - 5, y - 19, COLORS.dust, 11, 2);
  px(x, y - 14, STONE[0], 1, 6);
  px(x - 2, y - 12, STONE[0], 5);
  px(x - 4, y - 6, STONE[0], 9);
  px(x - 3, y - 4, STONE[0], 7);
  px(x - 8, y - 1, COLORS.dust, 17, 2);
}

function gallows(px, x, y) {
  px(x - 17, y - 5, WOOD[1], 35, 5);
  px(x - 17, y - 6, WOOD[4], 35);
  for (const i of [-15, 13]) { px(x + i, y - 38, WOOD[1], 3, 33); px(x + i + 2, y - 38, WOOD[3], 1, 33); }
  px(x - 17, y - 40, WOOD[2], 35, 3);
  px(x - 17, y - 41, COLORS.dust, 35);
  for (const i of [-8, 0, 8]) {
    px(x + i, y - 37, LINEN, 1, 6);
    for (const [a, b] of [[-1, 0], [-1, 1], [1, 0], [1, 1], [0, 2], [0, -1], [-1, 2], [1, 2]]) px(x + i + a, y - 30 + b, LINEN);
  }
}

function well(px, x, y) {
  for (let j = 0; j < 10; j += 1) for (let i = -9; i <= 9; i += 1) px(x + i, y - 10 + j, j % 4 === 0 || (i + (j >> 2) * 3 + 20) % 6 === 0 ? STONE[0] : i > 6 ? STONE[3] : STONE[2]);
  px(x - 8, y - 11, '#0c1115', 17, 2);
  px(x - 10, y - 12, COLORS.dust, 21);
  for (const i of [-9, 8]) px(x + i, y - 27, WOOD[1], 2, 16);
  for (let j = 0; j < 7; j += 1) px(x - 4 - j * 1.4, y - 34 + j, j < 2 ? COLORS.dust : WOOD[2], 9 + j * 2.8);
  px(x - 8, y - 23, WOOD[3], 17, 2);
  px(x, y - 21, LINEN, 1, 7);
  px(x - 2, y - 14, WOOD[2], 5, 4);
}

function shard(px, x, y, t) {
  const beat = Math.max(0, Math.sin(t * 2.4)) ** 6;
  const rows = [5, 9, 12, 15, 17, 18, 19, 19, 18, 18, 17, 15];
  rows.forEach((wide, j) => {
    for (let i = 0; i < wide; i += 1) {
      const at = Math.round(x - wide * 0.45 + i);
      const light = i / wide - j * 0.03 + (dither(at, j) - 0.5) * 0.4 + beat * 0.25;
      px(at, y - 12 + j, i === 0 ? '#54636d' : light > 0.62 ? '#f3f1e4' : light > 0.32 ? '#d3d8d3' : '#8a969b');
    }
  });
  for (const [i, j] of [[-3, 6], [-2, 7], [3, 4], [4, 4], [1, 9]]) px(x + i, y - 12 + j, '#73828a');
}

function openShard(px, x, y) {
  for (const [side, cut] of [[-1, 0], [1, 2]]) {
    for (let j = 0; j < 10; j += 1) for (let i = 0; i < 9 - Math.abs(j - 6) * 0.7; i += 1) px(x + side * (4 + i), y - 10 + cut * 0.5 + j, i < 1 ? '#3b4853' : i < 3 && j > 2 ? '#54636d' : '#d3d8d3');
  }
}

function tracks(px, x, y) {
  for (let i = 0; i < 6; i += 1) {
    const at = x - 19 + i * 7;
    const up = i % 2 ? 3 : 0;
    px(at, y - up, '#f8f7ee', 3, 1);
    px(at + 3, y - up - 1, '#f8f7ee', 1, 1);
    px(at + 1, y - up + 1, SNOW[1], 2, 1);
  }
}

function ladder(px, x, y) {
  for (let j = 0; j < y + 2; j += 1) {
    const at = x + j * 0.1;
    const dust = j > y * 0.55 && dither(Math.round(at), j) < (j / y - 0.55) * 1.7;
    if (!dust) { px(at - 5, y - j, WOOD[3], 2); px(at + 5, y - j, WOOD[4], 2); }
    if (j % 5 === 3 && !dust) { px(at - 4, y - j, WOOD[4], 10); px(at - 4, y - j + 1, WOOD[1], 10); }
  }
  px(x - 8, y - 1, COLORS.dust, 18, 2);
}

function hole(px, x, y) {
  for (let j = -3; j <= 3; j += 1) {
    const half = Math.round(Math.sqrt(1 - (j / 4) ** 2) * 13 + ((j * 5) % 3));
    px(x - half - 1, y - 2 + j, SNOW[4], half * 2 + 2);
    px(x - half + 1, y - 2 + j, j < -1 ? '#1b2a35' : '#0f1a22', half * 2 - 2);
  }
  for (const [a, b] of [[-16, -9], [17, -7], [14, 5], [-17, 4]]) line(px, x + Math.sign(a) * 10, y - 2, x + a * 1.3, y - 2 + b * 0.6, SNOW[4]);
}

function dustMan(px, x, y) {
  const ball = (cy, radius) => { for (let j = -radius; j <= radius; j += 1) for (let i = -radius; i <= radius; i += 1) if (i * i + j * j <= radius * radius + 1) px(x + i, cy + j, i * i + j * j > (radius - 1) ** 2 && i < 0 ? SNOW[1] : i + j * -1 > radius * 0.5 ? '#f3f1e4' : dither(x + i, cy + j) < 0.3 ? SNOW[3] : SNOW[4]); };
  ball(y - 7, 8);
  ball(y - 19, 6);
  ball(y - 28, 4);
  px(x - 3, y - 29, NIGHT);
  px(x, y - 29, NIGHT);
  px(x - 5, y - 27, '#e07a4a', 3);
  px(x - 5, y - 33, WOOD[1], 10);
  px(x - 3, y - 36, WOOD[1], 6, 3);
  line(px, x - 6, y - 20, x - 13, y - 25, WOOD[1]);
  line(px, x + 6, y - 20, x + 13, y - 23, WOOD[1]);
}

function linen(px, x, y, t) {
  for (const i of [-19, 18]) px(x + i, y - 27, WOOD[2], 2, 27);
  for (let i = -18; i < 19; i += 1) px(x + i, y - 26 + (1 - (i / 18) ** 2) * 3, LINEN);
  for (const [at, wide, high, color] of [[-14, 10, 13, '#d3d8d3'], [-1, 7, 9, '#a8655a'], [9, 7, 12, '#cbb894']]) {
    for (let i = 0; i < wide; i += 1) {
      const wave = Math.sin(t * 2 + i * 0.7 + at) * 0.8;
      px(x + at + i, y - 24 + (1 - ((at + i) / 18) ** 2) * 2, color, 1, high + wave);
      if (i % 3 === 0) px(x + at + i, y - 22, SNOW[2], 1, high - 3);
    }
  }
}

function blaze(px, x, y, t) {
  for (const [i, wide] of [[-15, 11], [-5, 15], [8, 11]]) flames(x + i, y, wide)(px, t + i);
  for (let i = 0; i < 7; i += 1) { const up = (t * 9 + i * 6) % 34; px(x - 12 + i * 4 + Math.sin(t * 2 + i) * 3, y - 8 - up, FIRE[up > 20 ? 1 : 3]); }
}

function barrier(px, x, y) {
  px(x - 14, y - 16, WOOD[1], 3, 16);
  px(x + 12, y - 16, WOOD[1], 3, 16);
  for (let i = -16; i < 18; i += 1) px(x + i, y - 13, Math.floor((i + 20) / 5) % 2 ? '#8a4a44' : LINEN, 1, 3);
  px(x - 14, y - 17, COLORS.dust, 3);
  px(x + 12, y - 17, COLORS.dust, 3);
}

function table(px, x, y, laid = true) {
  px(x - 14, y - 11, WOOD[4], 29);
  px(x - 14, y - 10, WOOD[2], 29, 2);
  px(x - 12, y - 8, WOOD[1], 2, 8);
  px(x + 11, y - 8, WOOD[1], 2, 8);
  if (!laid) return;
  px(x - 10, y - 13, STONE[4], 6, 2);
  px(x - 8, y - 14, '#8a5f4c', 3);
  px(x - 1, y - 15, '#a8655a', 2, 4);
  px(x + 5, y - 13, '#cbb894', 6, 2);
  px(x + 6, y - 14, '#e3bd70', 4);
}

export const PROPS = {
  // for the dead
  coffin: thing(32, coffin),
  coffins: thing(34, (px, x, y) => { coffin(px, x + 3, y - 9); coffin(px, x - 1, y); }),
  bier: thing(34, (px, x, y) => {
    table(px, x, y, false);
    for (let i = -13; i <= 13; i += 1) px(x + i, y - 15 - (i < -8 ? 2 : i > 9 ? 1.5 : Math.sin((i + 13) / 6) * 0.8), dither(x + i, 1) < 0.3 ? COLORS.moon[2] : COLORS.dust, 1, 7);
  }),
  stone: thing(18, stone),
  mound: thing(30, (px, x, y) => { stone(px, x - 6, y - 3); for (let i = -13; i <= 13; i += 1) { const high = Math.cos(i / 9) * 5; px(x + i, y - high, dither(x + i, 2) < 0.4 ? WOOD[2] : WOOD[1], 1, high + 1); if (i % 3 === 0) px(x + i, y - high, COLORS.dust); } }),
  pit: thing(38, (px, x, y) => { px(x - 18, y - 4, COLORS.dust, 37); px(x - 17, y - 3, '#0c1115', 35, 5); px(x - 15, y + 2, '#0c1115', 31); for (let i = 0; i < 12; i += 1) px(x + 13 + i, y - 4 - Math.sin(i / 3.8) * 5, WOOD[2], 1, Math.sin(i / 3.8) * 5 + 2); }),
  // on the road
  cart: thing(44, (px, x, y) => cart(px, x, y)),
  broken_cart: thing(44, (px, x, y) => cart(px, x, y, 4)),
  horse: beast('horse', 34),
  barrier: thing(34, barrier),
  bags: thing(22, (px, x, y) => { box(px, x - 11, y, 13, 9, ['#4a392c', '#7a4d3e', '#a8655a']); px(x - 7, y - 11, WOOD[1], 5, 2); sack(px, x + 3, y); }),
  // animals
  cow: beast('cow', 32),
  goats: thing(30, (px, x, y, t) => { PROPS.goat.paint(px, x + 7, y - 3, t); PROPS.goat.paint(px, x - 5, y, t); }),
  goat: beast('goat', 20),
  sheep: beast('sheep', 20),
  pig: beast('pig', 22),
  white_dog: beast('white_dog', 22),
  dogs: thing(34, (px, x, y, t) => { PROPS.white_dog.paint(px, x + 8, y - 3, t); PROPS.white_dog.paint(px, x - 6, y, t + 2); }),
  hens: thing(26, (px, x, y, t) => { for (const [i, j, color] of [[-10, 0, '#cbb894'], [-1, -2, '#a8655a'], [8, 0, '#8a5f4c']]) { const peck = Math.sin(t * 2 + i) > 0.4 ? 2 : 0; px(x + i, y - 5 + j, color, 6, 4); px(x + i - 1, y - 7 + j + peck, color, 2, 3); px(x + i - 1, y - 8 + j + peck, '#9c4a3c'); px(x + i - 2, y - 6 + j + peck, '#e3bd70'); px(x + i + 6, y - 7 + j, color, 1, 3); px(x + i + 2, y - 1 + j, '#e3bd70', 1, 1); } }),
  // from the moon
  shard: thing(24, shard),
  open_shard: thing(26, openShard),
  tracks: thing(40, tracks),
  dust_man: thing(26, dustMan),
  ladder: thing(20, ladder),
  // in the village
  well: thing(24, well),
  bell: thing(24, (px, x, y) => { for (let j = 0; j < 17; j += 1) { const half = j < 2 ? 3 : j < 12 ? 6 : 6 + (j - 11) * 0.8; for (let i = -half; i <= half; i += 1) px(x + i, y - 18 + j, i > half - 3 ? '#f0c36a' : i < -half + 2 ? '#6d5230' : j === 12 ? '#6d5230' : '#b98f4c'); } px(x - 1, y - 21, STONE[1], 3, 3); px(x - 1, y - 2, STONE[1], 3, 2); }),
  gallows: thing(38, gallows),
  block: thing(20, (px, x, y) => { px(x - 7, y - 9, WOOD[1], 15, 9); px(x - 7, y - 10, WOOD[4], 15, 2); px(x - 3, y - 10, WOOD[1], 6, 2); px(x + 5, y - 8, WOOD[3], 2, 8); px(x - 9, y - 1, '#6d2a26', 9, 2); }),
  linen: thing(40, linen),
  bench: thing(24, (px, x, y) => { px(x - 11, y - 7, WOOD[4], 23, 2); px(x - 11, y - 5, WOOD[1], 23); px(x - 9, y - 4, WOOD[1], 2, 4); px(x + 8, y - 4, WOOD[1], 2, 4); }),
  fire: thing(18, (px, x, y, t) => { px(x - 8, y - 1, WOOD[1], 17, 2); flames(x - 6, y - 2, 13)(px, t); }),
  blaze: thing(38, blaze),
  hole: thing(34, hole),
  turnips: thing(30, (px, x, y) => { table(px, x, y, false); for (const [i, size] of [[-9, 3], [0, 5], [9, 2]]) { for (let j = -size; j <= size; j += 1) for (let k = -size; k <= size; k += 1) if (j * j + k * k <= size * size) px(x + i + k, y - 12 - size + j, j < 0 ? '#8a6a8e' : '#e3e6de'); px(x + i - 1, y - 13 - size * 2, '#7c9a86', 3, 2); } }),
  // at home
  table: thing(30, (px, x, y) => table(px, x, y)),
  bones: thing(30, (px, x, y) => { table(px, x, y, false); for (let i = -12; i < 12; i += 4) { px(x + i, y - 13, '#e3e6de', 3); px(x + i, y - 14, '#e3e6de'); px(x + i + 2, y - 12, '#e3e6de'); } }),
  chest: thing(24, (px, x, y) => { box(px, x - 10, y, 21, 9); box(px, x - 10, y - 8, 21, 6, [WOOD[1], WOOD[3], WOOD[4]]); px(x - 1, y - 10, '#e3bd70', 3, 4); for (const i of [-7, 6]) px(x + i, y - 13, STONE[2], 2, 13); }),
  crate: thing(24, (px, x, y, t) => { box(px, x - 10, y, 21, 12); for (const i of [-5, 2]) px(x + i, y - 11, WOOD[1], 1, 10); px(x - 9, y - 6, WOOD[1], 19); for (let i = -8; i < 9; i += 1) if (dither(x + i, 3) < 0.6 + Math.sin(t * 2) * 0.2) px(x + i, y - 13 - (i % 3 === 0 ? 1 : 0), '#f3f1e4'); }),
  frame: thing(20, (px, x, y) => { px(x - 8, y - 32, '#e3bd70', 17, 21); px(x - 7, y - 31, '#46586b', 15, 19); px(x - 3, y - 27, '#d0a98c', 7, 7); px(x - 3, y - 28, '#e3bd70', 7, 2); px(x - 1, y - 25, NIGHT); px(x + 2, y - 25, NIGHT); px(x - 2, y - 23, WOOD[1], 5); px(x - 5, y - 19, '#8a4a44', 11, 7); }),
  chair: thing(16, (px, x, y) => { px(x + 4, y - 22, WOOD[2], 3, 22); px(x + 4, y - 22, WOOD[4], 3); px(x - 5, y - 9, WOOD[3], 10, 3); px(x - 5, y - 6, WOOD[1], 2, 6); px(x + 3, y - 6, WOOD[1], 2, 6); }),
  bed: thing(34, (px, x, y) => { px(x - 16, y - 13, WOOD[1], 2, 13); px(x - 14, y - 6, WOOD[2], 30, 4); px(x - 14, y - 10, COLORS.dust, 9, 4); px(x - 5, y - 11, '#8a5a52', 21, 5); px(x + 14, y - 11, WOOD[1], 2, 11); }),
};
