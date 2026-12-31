// The places under a roof. Same contract as in outdoors.js: each one paints what stays
// still, and returns { floor, moving, spots }. Original artwork made for this game.

import { COLORS, dither, randomFrom } from '../pixels.js';
import {
  barrel, books, candle, counter, flagstones, flames, floorOf, glow, hearth, lantern, LINEN, line, loft, moonbeam, NIGHT, pane, penOf, plankFloor, plankWall, post, sack, shelf, sparks, STONE, stoneWall, WOOD,
} from './brushes.js';

const roomOf = (h, tall = 58) => {
  const floor = floorOf(h) - 1;
  return { floor, ceiling: floor - tall };
};

function home(ctx, w, h, state) {
  const px = penOf(ctx);
  const { floor, ceiling } = roomOf(h);
  const moving = [];
  plankWall(px, w, floor, { upright: true });
  loft(px, w, ceiling);
  plankFloor(px, w, h, floor);
  for (const [share, long] of [[0.33, 7], [0.37, 9], [0.41, 6]]) { // herbs drying
    px(w * share, ceiling + 5, WOOD[4], 1, 4);
    px(w * share - 1, ceiling + 9, '#4e6a63', 3, long);
    px(w * share, ceiling + 10, '#7c9a86', 1, long - 2);
  }
  pane(ctx, Math.round(w * 0.52), floor - 40, 20, 18, state, moving);
  const fire = hearth(px, -3, floor, 28, ceiling, moving, { chimney: 'left' });
  px(3, floor - 38, LINEN, 3, 3);
  px(9, floor - 39, '#7c9a86', 2, 4);
  px(16, floor - 37, STONE[4], 4, 2);
  // The bed, under its red blanket.
  const bed = Math.round(w * 0.76);
  px(bed, floor - 20, WOOD[1], 3, 21);
  px(bed + 2, floor - 20, WOOD[3], 1, 21);
  px(bed, floor - 21, WOOD[4], 3);
  px(bed + 3, floor - 11, LINEN, w, 4);
  px(bed + 4, floor - 14, COLORS.dust, 9, 3);
  px(bed + 4, floor - 12, COLORS.moon[2], 9);
  for (let x = bed + 12; x < w; x += 1) for (let y = floor - 13; y < floor - 3; y += 1) px(x, y, (x + y) % 7 === 0 ? '#6d3f3a' : dither(x, y) < 0.3 ? '#7a4741' : '#8a5a52');
  px(bed + 3, floor - 7, WOOD[2], w, 4);
  px(bed + 3, floor - 3, WOOD[0], w);
  glow(ctx, w, h, fire, floor - 6, 84, '#f0a058', 0.6);
  return { floor: floor + 3, moving, spots: [0.4, 0.62, 0.74, 0.27] };
}

function tavern(ctx, w, h, state) {
  const px = penOf(ctx);
  const { floor, ceiling } = roomOf(h, 60);
  const moving = [];
  plankWall(px, w, floor);
  loft(px, w, ceiling);
  plankFloor(px, w, h, floor);
  for (const share of [0.3, 0.7]) post(px, Math.round(w * share), ceiling + 5, floor);
  pane(ctx, Math.round(w * 0.42), floor - 41, 22, 18, state, moving);
  const wide = Math.round(w * 0.25);
  shelf(px, 2, floor - 38, wide - 4, 0);
  shelf(px, 2, floor - 28, wide - 4, 1);
  moving.push((p) => p.person('innkeeper', wide * 0.42, floor - 5), counter(0, floor, wide));
  const fire = hearth(px, w - 28, floor, 30, ceiling, moving);
  const table = Math.round(w * 0.6);
  moving.push((p) => {
    p(table - 5, floor - 10, WOOD[4], 19);
    p(table - 5, floor - 9, WOOD[2], 19);
    p(table - 2, floor - 8, WOOD[1], 2, 9);
    p(table + 9, floor - 8, WOOD[1], 2, 9);
    p(table + 9, floor - 12, LINEN, 2, 2);
  }, candle(table + 4, floor - 10));
  glow(ctx, w, h, fire, floor - 8, 74, '#f0a058', 0.62);
  glow(ctx, w, h, table + 4, floor - 12, 26, '#f0c36a', 0.35);
  glow(ctx, w, h, wide * 0.7, floor - 30, 30, '#f0c36a', 0.26);
  return { floor: floor + 4, moving, spots: [0.4, 0.72, 0.84, 0.53] };
}

function forge(ctx, w, h, state) {
  const px = penOf(ctx);
  const { floor, ceiling } = roomOf(h);
  const moving = [];
  stoneWall(px, 0, 0, w, floor, { every: 5, tones: ['#211d1c', '#302a28', '#3b3431'] });
  loft(px, w, ceiling);
  flagstones(px, w, h, floor, ['#211d1c', '#302a28', '#403835', '#4d4440']);
  pane(ctx, Math.round(w * 0.24), floor - 40, 16, 14, state, moving);
  // Tools on the wall: tongs, hammer, horseshoes, a blade.
  const rail = Math.round(w * 0.45);
  px(rail, floor - 40, WOOD[3], 32);
  for (const [i, paint] of [[2, (x) => { px(x, floor - 39, STONE[3], 1, 10); px(x + 3, floor - 39, STONE[3], 1, 10); px(x + 1, floor - 33, STONE[3], 2); }],
    [9, (x) => { px(x + 1, floor - 39, WOOD[4], 1, 9); px(x - 1, floor - 31, STONE[4], 5, 3); }],
    [16, (x) => { px(x, floor - 39, STONE[2], 1, 5); px(x + 4, floor - 39, STONE[2], 1, 5); px(x + 1, floor - 35, STONE[2], 3); }],
    [24, (x) => { px(x, floor - 39, WOOD[4], 2, 3); px(x - 1, floor - 36, STONE[3], 4); px(x, floor - 35, STONE[4], 2, 11); }]]) paint(rail + i);
  // The furnace under its hood, and the bellows.
  const fx = w - 34;
  stoneWall(px, fx, floor - 17, 36, 17);
  for (let j = 0; j < 22; j += 1) px(fx + 4 + j * 0.3, floor - 18 - j, j % 5 === 0 ? '#33281f' : '#4a392c', 28 - Math.round(j * 0.6));
  if (floor > 61) stoneWall(px, fx + 11, 0, 15, floor - 39);
  px(fx + 3, floor - 18, '#14100f', 26, 3);
  px(fx - 1, floor - 17, STONE[3], 37);
  px(fx - 9, floor - 13, WOOD[3], 9, 2);
  px(fx - 11, floor - 11, '#6d3f3a', 11, 5);
  px(fx - 9, floor - 6, WOOD[2], 9, 2);
  moving.push(flames(fx + 8, floor - 18, 13), sparks(fx + 14, floor - 23, 26, 6));
  // The anvil, on its block.
  const ax = Math.round(w * 0.55);
  moving.push((p) => {
    p(ax - 5, floor - 7, WOOD[2], 10, 9);
    p(ax + 3, floor - 7, WOOD[3], 2, 9);
    p(ax - 5, floor - 11, STONE[2], 10, 2);
    p(ax - 3, floor - 9, STONE[1], 6, 2);
    p(ax - 9, floor - 13, STONE[3], 17, 2);
    p(ax - 9, floor - 14, STONE[4], 15);
  });
  barrel(px, 4, floor);
  px(17, floor - 5, STONE[1], 9, 5);
  for (const i of [18, 21, 24]) px(i, floor - 7, '#14100f', 2, 2);
  glow(ctx, w, h, fx + 14, floor - 20, 88, '#f09050', 0.75);
  return { floor: floor + 4, moving, spots: [0.36, 0.68, 0.8, 0.22] };
}

function chapel(ctx, w, h, state) {
  const px = penOf(ctx);
  const floor = floorOf(h) - 1;
  const moving = [];
  stoneWall(px, 0, 0, w, floor, { every: 6, tones: ['#222c35', '#2f3b46', '#374551'] });
  flagstones(px, w, h, floor);
  // Tall windows, one of them broken, and the light that falls from them.
  const high = Math.min(52, Math.max(18, floor - 26));
  for (const [n, share] of [0.16, 0.42, 0.68].entries()) {
    const x = Math.round(w * share);
    const y = Math.max(3, floor - 22 - high);
    for (let j = 0; j < high; j += 1) {
      const cut = j < 5 ? Math.round(5 - Math.sqrt(25 - (5 - j) ** 2)) : 0;
      px(x - 1 + cut, y + j, STONE[3], 13 - cut * 2);
      for (let i = cut; i < 11 - cut; i += 1) {
        const lead = i === 5 || j % 9 === 8;
        const hole = n === 1 && Math.hypot(i - 6, j - 14) < 5;
        px(x + i, y + j, lead && !hole ? NIGHT : hole ? COLORS.sky[2] : dither(x + i, y + j) < 0.4 ? '#7f93a8' : ['#5d6f8c', '#6a5a78', '#4e6a7c'][(Math.floor(j / 9) + n) % 3]);
      }
    }
    px(x - 2, y + high, COLORS.dust, 15, 2);
    moonbeam(px, x, y + high, 11, Math.max(8, floor - y - high + 6));
  }
  if (h > 84) for (const share of [0.33, 0.6]) { px(w * share, 0, STONE[1], 6, floor); px(w * share + 5, 0, STONE[3], 1, floor); px(w * share, 0, STONE[0], 1, floor); }
  // The altar, its cloth, its candles, and the sign of the moon.
  const ax = w - 30;
  px(ax - 5, floor - 2, STONE[3], 36, 3);
  px(ax, floor - 14, STONE[2], 26, 12);
  px(ax - 2, floor - 16, COLORS.dust, 30, 3);
  for (let i = 0; i < 30; i += 3) px(ax - 2 + i, floor - 13, COLORS.moon[2], 2, 2 + (i % 2));
  const [mx, my] = [ax + 13, floor - 33];
  for (let y = -8; y <= 8; y += 1) for (let x = -8; x <= 8; x += 1) if (Math.hypot(x, y) < 8.4 && Math.hypot(x - 3.4, y + 2) > 6.4) px(mx + x, my + y, x + y < -4 ? '#f0c36a' : '#b98f4c');
  px(mx, my + 8, '#86694f', 1, 9);
  for (const i of [1, 5, 20, 24]) moving.push(candle(ax + i, floor - 16, 4 + (i % 3)));
  glow(ctx, w, h, ax + 13, floor - 22, 42, '#f0c36a', 0.5);
  // Pews.
  moving.push((p) => { for (const x of [Math.round(w * 0.03), Math.round(w * 0.2)]) { p(x, floor - 11, WOOD[1], 2, 13); p(x, floor - 11, WOOD[3], 1, 13); p(x, floor - 5, WOOD[3], 13, 2); p(x + 11, floor - 3, WOOD[1], 2, 5); } });
  return { floor: floor + 4, moving, spots: [0.44, 0.64, 0.74, 0.3] };
}

function palace(ctx, w, h) {
  const px = penOf(ctx);
  const floor = floorOf(h) - 1;
  const moving = [];
  stoneWall(px, 0, 0, w, floor, { every: 8, tones: ['#2b2a35', '#38364a', '#413f55'] });
  flagstones(px, w, h, floor, ['#2b2a35', '#413f55', '#5a586e', '#6e6c82']);
  // The carpet, the columns, the banners with their moon struck out.
  for (let y = floor + 1; y < h; y += 1) { const half = w * 0.2 + (y - floor) * 2; px(w * 0.52 - half, y, dither(y, 1) < 0.5 ? '#7a3f3c' : '#8a4a44', Math.round(half * 2)); px(w * 0.52 - half, y, '#e3bd70'); px(w * 0.52 + half, y, '#e3bd70'); }
  for (const share of [0.33, 0.62]) {
    const x = Math.round(w * share);
    const top = Math.max(-2, floor - 74);
    px(x, top, '#8a4a44', 14, 38);
    for (let i = 0; i < 14; i += 1) px(x + i, top + 38, '#8a4a44', 1, 5 - Math.abs(i - 6.5) * 0.7);
    px(x, top, '#6d3f3a', 2, 38);
    for (let a = 0; a < 6.28; a += 0.12) px(x + 6.5 + Math.cos(a) * 4, top + 20 + Math.sin(a) * 4, COLORS.dust);
    line(px, x + 3, top + 25, x + 11, top + 15, COLORS.dust);
  }
  for (const share of [0.02, 0.26, 0.52, 0.76, 0.95]) {
    const x = Math.round(w * share) - 2;
    for (let i = 0; i < 8; i += 1) px(x + i, 0, ['#38364a', '#4c4a61', '#5a586e', '#5a586e', '#6e6c82', '#6e6c82', '#8583a0', '#4c4a61'][i], 1, floor);
    px(x - 2, floor - 5, '#6e6c82', 12, 5);
    px(x - 2, floor - 5, '#8583a0', 12);
  }
  // The high seat, empty more often than not.
  const seat = w - 26;
  moving.push((p) => {
    p(seat - 4, floor - 1, '#8583a0', 30, 4);
    p(seat, floor - 33, WOOD[1], 15, 32);
    p(seat + 2, floor - 31, '#8a4a44', 11, 22);
    p(seat - 1, floor - 12, WOOD[3], 17, 3);
    p(seat, floor - 9, WOOD[1], 15, 8);
    p(seat + 1, floor - 36, '#e3bd70', 2, 4);
    p(seat + 12, floor - 36, '#e3bd70', 2, 4);
    p(seat + 5, floor - 35, '#e3bd70', 5, 2);
  });
  for (const share of [0.14, 0.43, 0.7]) { const x = Math.round(w * share); px(x, floor - 31, WOOD[1], 2, 6); moving.push(flames(x - 1, floor - 32, 4)); glow(ctx, w, h, x + 1, floor - 33, 30, '#f0b060', 0.5); }
  return { floor: floor + 4, moving, spots: [0.36, 0.62, 0.74, 0.22] };
}

function archive(ctx, w, h) {
  const px = penOf(ctx);
  const floor = floorOf(h) - 1;
  const moving = [];
  px(0, 0, '#1d1916', w, floor);
  plankFloor(px, w, h, floor);
  // Shelves, as high as one can see.
  for (let y = floor - 3, row = 0; y > -14; y -= 14, row += 1) {
    for (let x = -4, n = 0; x < w; x += 27, n += 1) {
      books(px, x, y, 25, 12, row * 7 + n);
      px(x + 25, y - 14, WOOD[2], 2, 16);
      px(x + 26, y - 14, WOOD[3], 1, 16);
    }
  }
  px(0, floor - 2, WOOD[1], w, 2);
  const lx = Math.round(w * 0.2);
  for (let y = 0; y < floor; y += 1) { const x = lx + (floor - y) * 0.12; px(x, y, WOOD[4]); px(x + 8, y, WOOD[4]); if (y % 6 === 0) px(x, y, WOOD[4], 9); }
  // The desk, the ink, the great book on its chain.
  const dx = Math.round(w * 0.74);
  moving.push((p) => {
    p(dx - 9, floor - 13, WOOD[4], 34, 2);
    p(dx - 8, floor - 11, WOOD[2], 32, 12);
    for (const i of [0, 11, 22]) { p(dx - 7 + i, floor - 9, WOOD[1], 9, 8); p(dx - 6 + i, floor - 8, WOOD[2], 7, 6); }
    p(dx, floor - 16, COLORS.dust, 7, 3); p(dx + 8, floor - 16, COLORS.dust, 7, 3); p(dx + 7, floor - 15, WOOD[1], 1, 2);
    p(dx + 1, floor - 15, STONE[3], 5); p(dx + 9, floor - 15, STONE[3], 5);
    for (let i = 0; i < 5; i += 1) p(dx - 2 - i, floor - 13 + i * 1.6, STONE[4]);
    p(dx + 20, floor - 16, '#46586b', 2, 3); p(dx + 21, floor - 20, COLORS.dust, 1, 4);
  }, candle(dx + 17, floor - 13, 4));
  glow(ctx, w, h, dx + 17, floor - 18, 48, '#f0c36a', 0.62);
  glow(ctx, w, h, w * 0.1, floor - 26, 40, '#f0a860', 0.3);
  return { floor: floor + 4, moving, spots: [0.44, 0.62, 0.8, 0.28] };
}

function crypt(ctx, w, h) {
  const px = penOf(ctx);
  const floor = floorOf(h) - 1;
  const moving = [];
  stoneWall(px, 0, 0, w, floor, { every: 5, tones: ['#1a2027', '#27303a', '#303b46'] });
  flagstones(px, w, h, floor, ['#1a2027', '#27303a', '#3b4853', '#465560']);
  // Niches in the wall: a coffin in each, and one that is empty.
  for (let row = 0; row < Math.ceil(floor / 21); row += 1) {
    for (let n = 0; n * 38 < w; n += 1) {
      const x = 5 + n * 38 + (row % 2) * 12;
      const y = floor - 8 - row * 21;
      px(x, y - 11, '#10161b', 27, 11);
      px(x + 1, y - 12, '#10161b', 25);
      px(x - 1, y, STONE[2], 29);
      if ((n + row * 2) % 5 === 3) continue;
      px(x + 3, y - 6, WOOD[1], 21, 6);
      px(x + 3, y - 6, WOOD[2], 21);
      px(x + 10, y - 4, WOOD[3], 1, 3);
      if ((n + row) % 3 === 1) for (const [i, j] of [[5, 7], [6, 8], [7, 7], [14, 7], [15, 7], [16, 7]]) px(x + i, y - j, '#c9cfc4');
    }
  }
  // An arch over the stairs that go down.
  const ax = w - 38;
  for (let y = -26; y <= 0; y += 1) for (let x = -14; x <= 14; x += 1) { const d = Math.hypot(x, Math.min(0, y + 13)); if (d < 14.4) px(ax + 14 + x, floor + y, d > 11.4 || Math.abs(x) > 11 ? STONE[2 + ((x + y) & 1)] : '#0c1115'); }
  for (let i = 0; i < 4; i += 1) px(ax + 4 + i, floor - 2 - i * 3, STONE[1], 20 - i * 2, 2);
  const random = randomFrom(3);
  for (let i = 0; i < 6; i += 1) { const x = w * (0.05 + random() * 0.5); px(x, floor + 2 + (i % 3), '#c9cfc4', 3); }
  const lamp = Math.round(w * 0.52);
  if (floor > 40) { line(px, lamp + 2, 0, lamp + 2, floor - 40, STONE[2]); moving.push(lantern(lamp, floor - 38)); }
  for (const x of [Math.round(w * 0.08), Math.round(w * 0.11), Math.round(w * 0.32)]) moving.push(candle(x, floor + 1, 3));
  glow(ctx, w, h, lamp + 2, floor - 34, 52, '#f0b060', 0.66);
  glow(ctx, w, h, w * 0.1, floor - 4, 24, '#f0c36a', 0.5);
  return { floor: floor + 4, moving, spots: [0.42, 0.64, 0.8, 0.24] };
}

function shop(ctx, w, h, state) {
  const px = penOf(ctx);
  const { floor, ceiling } = roomOf(h);
  const moving = [];
  plankWall(px, w, floor);
  loft(px, w, ceiling);
  plankFloor(px, w, h, floor);
  pane(ctx, Math.round(w * 0.08), floor - 39, 26, 20, state, moving);
  const sx = Math.round(w * 0.42);
  for (const [n, up] of [43, 33, 23].entries()) shelf(px, sx, floor - up, w - sx - 4, n);
  // Hams, a rope of garlic, a lantern.
  for (const [share, color] of [[0.36, '#8a4a44'], [0.47, '#7a3f3c'], [0.86, '#8a4a44']]) { const x = Math.round(w * share); px(x + 1, ceiling + 5, WOOD[4], 1, 4); px(x, ceiling + 9, color, 4, 8); px(x + 1, ceiling + 17, LINEN, 2, 2); }
  const from = Math.round(w * 0.56);
  moving.push(counter(from, floor + 1, w - from));
  const bx = Math.round(w * 0.78);
  moving.push((p, t) => { // the scales, never quite even
    const tip = Math.round(Math.sin(t * 0.9) * 0.8);
    p(bx, floor - 24, '#e3bd70', 1, 10); p(bx - 2, floor - 15, '#b98f4c', 5);
    p(bx - 6, floor - 24, '#e3bd70', 13);
    p(bx - 8, floor - 20 + tip, '#e3bd70', 5); p(bx + 4, floor - 20 - tip, '#e3bd70', 5);
    p(bx - 6, floor - 23, '#b98f4c', 1, 3 + tip); p(bx + 6, floor - 23, '#b98f4c', 1, 3 - tip);
  });
  sack(px, Math.round(w * 0.06), floor + 1);
  sack(px, Math.round(w * 0.12), floor + 2, '#a89c82');
  barrel(px, Math.round(w * 0.22), floor + 1);
  const lamp = Math.round(w * 0.64);
  moving.push(lantern(lamp, ceiling + 11));
  px(lamp + 1, ceiling + 5, NIGHT, 1, 5);
  glow(ctx, w, h, lamp + 2, ceiling + 15, 66, '#f0b060', 0.62);
  return { floor: floor + 4, moving, spots: [0.42, 0.68, 0.84, 0.3] };
}

export const INDOORS = { home, tavern, forge, chapel, palace, archive, crypt, shop };
