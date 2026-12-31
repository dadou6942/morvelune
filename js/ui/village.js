// The village square, seen from its near end: chapel and hall far away, shop and market
// in the middle, forge and well close by. Drawn by code, one low-resolution pixel at a
// time, like the scenery of a life. Original artwork made for this game.

import { COLORS, dither, paintLittleMoon, paintMoon, paintPalace, randomFrom } from './pixels.js';

const WALL = ['#2b3843', '#34434f', '#40515e'];
const STONE = ['#2a353e', '#3b4853', '#54636d', '#73828a'];
const WOOD = ['#33281f', '#4a392c', '#665040', '#86694f'];
const ROOF = ['#1a242c', '#24313b'];
const SNOW = [[0.86, '#a9b4b4'], [0.6, '#93a0a3'], [0.4, '#7f8e94'], [0.2, '#5b6a74'], [-9, '#51606a']];
const SHADOW = '#3c4a54';
const SKIN = '#cfa78a';
const FIRE = { bright: '#f0c36a', warm: '#e07a4a', ember: '#c25a43', dark: '#5a2f28', black: '#1a1615' };
const SMOKE = ['#8a969b', '#61727a'];

// The ground under each row of houses, from the far one to the near one, as shares of the
// height. The names of the places in css/style.css (.place) are laid just under them.
const ROWS = [0.389, 0.655, 0.911];
const FRONT = 20; // pixels kept free at the bottom, for the names of the near places

// Paints the still part on `ctx`, and returns what moves: { chimneys, fire }.
function paintStill(ctx, w, height, { shop, decay, sky }) {
  const px = (x, y, color, wide = 1, high = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), wide, high);
  };
  const [far, middle, near] = ROWS.map((share) => Math.round(Math.min(share * height, height - FRONT)));
  const moving = { chimneys: [], fire: null };

  // ---------- pieces of houses; `y` is always the ground they stand on

  const shadow = (x, y, wide) => {
    for (let i = 0; i < wide; i += 1) {
      for (let j = 0; j < 3; j += 1) if (dither(x + i, y + j) > j * 0.3) px(x + i, y + j, SHADOW);
    }
  };
  const wall = (x, y, wide, high, tones = WALL) => {
    for (let j = 0; j < high; j += 1) {
      for (let i = 0; i < wide; i += 1) {
        const dark = i < 2 || dither(x + i, j) < 0.12;
        px(x + i, y - high + j, dark ? tones[0] : i > wide - 4 ? tones[2] : tones[1]);
      }
    }
  };
  const beams = (x, y, wide, high, every) => {
    for (let i = 0; i <= wide; i += every) px(x + Math.min(i, wide - 1), y - high, WOOD[0], 1, high);
    px(x, y - high, WOOD[0], wide);
    px(x, y - Math.ceil(high / 2), WOOD[0], wide);
  };
  const tiles = (i, j, every) => ROOF[(j + (i % every === 0 ? 1 : 0)) % 3 === 0 ? 0 : 1];
  const gable = (x, y, wide, high) => {
    const center = x + wide / 2;
    for (let j = 0; j < high; j += 1) {
      const half = Math.round((wide / 2) * ((j + 1) / high));
      for (let i = -half; i < half; i += 1) {
        const edge = Math.min(i + half, half - 1 - i);
        const snow = edge === 0 || dither(center + i, j) < 0.8 ? COLORS.dust : COLORS.moon[2];
        px(center + i, y - high + j, edge < 2 ? snow : tiles(i & 3, j, 4));
      }
    }
    px(x, y, COLORS.shape, wide);
  };
  const slope = (x, y, wide, high, lean) => {
    for (let j = 0; j < high; j += 1) {
      const cut = Math.round(lean * (1 - j / high));
      for (let i = cut; i < wide - cut; i += 1) {
        const snow = j === 2 && dither(x + i, j) > 0.5 ? COLORS.moon[2] : COLORS.dust;
        px(x + i, y - high + j, j < (i % 7 === 0 ? 2 : 3) ? snow : tiles(i, j, 5));
      }
    }
    px(x, y, COLORS.shape, wide);
  };
  const door = (x, y, wide = 5, high = 9) => {
    px(x - 1, y - high - 1, WOOD[0], wide + 2, high + 1);
    px(x, y - high, WOOD[1], wide, high);
    for (let i = 1; i < wide; i += 2) px(x + i, y - high, WOOD[0], 1, high);
    px(x + wide - 2, y - 5, COLORS.window);
  };
  const lit = (x, y, wide = 4, high = 4) => {
    px(x - 1, y - 1, WOOD[0], wide + 2, high + 2);
    px(x, y, COLORS.window, wide, high);
    px(x + Math.floor(wide / 2), y, WOOD[1], 1, high);
    px(x, y, FIRE.bright);
  };
  const chimney = (x, y, high) => {
    px(x, y - high, STONE[1], 4, high);
    px(x + 3, y - high, STONE[2], 1, high);
    px(x, y - high - 1, COLORS.dust, 4);
    moving.chimneys.push([Math.round(x) + 1, y - high - 2]);
  };
  const drift = (x, y, wide) => {
    for (let i = 0; i < wide; i += 1) {
      const up = Math.round(Math.sin((i / wide) * Math.PI) * 2);
      px(x + i, y - up, COLORS.dust, 1, up + 1);
    }
  };
  const person = (x, y, cloak) => {
    px(x + 1, y - 9, SKIN, 2, 2);
    px(x, y - 10, COLORS.shape, 4);
    px(x, y - 7, cloak, 4, 5);
    px(x + 3, y - 7, COLORS.shape, 1, 5);
    px(x, y - 2, COLORS.shape, 1, 2);
    px(x + 3, y - 2, COLORS.shape, 1, 2);
  };

  // ---------- the sky, the hills, the trodden snow

  for (let y = 0; y < height; y += 1) {
    const depth = Math.min(1, y / (height * 0.34)) ** 1.4 * 4;
    for (let x = 0; x < w; x += 1) px(x, y, COLORS.sky[Math.min(4, Math.floor(depth + dither(x, y)))]);
  }
  const radius = Math.round(Math.min(w * 0.13, height * 0.09));
  paintMoon(ctx, { radius, cx: Math.round(w * 0.5), cy: Math.round(far * 0.42), decay });
  if (sky === 'freed') paintLittleMoon(ctx, { cx: Math.round(w * 0.79), cy: Math.round(far * 0.4), radius: Math.max(3, Math.round(radius / 3)) });
  if (sky === 'sold') paintPalace(ctx, Math.round(w * 0.45), Math.round(far - height * 0.09) + 2);
  for (let x = 0; x < w; x += 1) {
    const top = Math.round(far - height * 0.094 + Math.sin(x / 14) * 3 + Math.sin(x / 5.1 + 1) * 1.2);
    px(x, top, COLORS.far, 1, height - top);
    if (dither(x, top) < 0.5) px(x, top, COLORS.moon[1]);
  }
  const start = far - 5;
  for (let y = start; y < height; y += 1) {
    const depth = (y - start) / (height - start);
    const center = w * 0.5 + Math.sin(depth * 5.2 + 0.4) * w * 0.07;
    const half = 3 + depth * 12 + Math.sin(y / 3) * 0.8;
    for (let x = 0; x < w; x += 1) {
      if (y < start + Math.sin(x / 11 + 2) * 2 + Math.sin(x / 4.7) * 0.8) continue;
      const light = (Math.abs(x - center) < half ? 0.16 : 0.8)
        + Math.sin(x / 17 + y / 9) * 0.12 - depth * 0.2 + (dither(x, y) - 0.5) * 0.2;
      px(x, y, SNOW.find(([from]) => light > from)[1]);
    }
  }

  // ---------- the gravediggers' chapel and its graves

  const chapel = (x, y) => {
    shadow(x - 1, y, 36);
    wall(x + 9, y, 24, 14, STONE);
    slope(x + 7, y - 13, 28, 8, 3);
    wall(x, y, 11, 25, STONE);
    for (let j = 0; j < 13; j += 1) {
      const half = Math.max(1, Math.round(0.5 * (j + 1)));
      for (let i = -half; i < half; i += 1) px(x + 5.5 + i, y - 37 + j, i <= 1 - half ? COLORS.dust : ROOF[j % 3 === 0 ? 0 : 1]);
    }
    px(x + 5, y - 42, COLORS.shape, 1, 6);
    px(x + 3, y - 40, COLORS.shape, 5);
    lit(x + 4, y - 20, 3, 5);
    door(x + 3, y);
    for (const i of [15, 21, 27]) lit(x + i, y - 10, 2, 5);
    for (const [dx, dy] of [[37, 1], [43, -3], [44, 5]]) {
      px(x + dx, y + dy - 6, STONE[2], 5, 6);
      px(x + dx + 1, y + dy - 7, STONE[2], 3);
      px(x + dx, y + dy - 6, STONE[3], 1, 6);
      px(x + dx + 1, y + dy - 8, COLORS.dust, 3);
      px(x + dx + 2, y + dy - 5, STONE[0], 1, 3);
      px(x + dx - 1, y + dy, COLORS.dust, 7);
    }
  };

  // ---------- the hall, with its notice board

  const hall = (x, y) => {
    shadow(x - 1, y, 44);
    chimney(x + 30, y - 21, 6);
    wall(x, y, 40, 15);
    beams(x, y, 40, 15, 8);
    slope(x - 2, y - 14, 44, 11, 5);
    lit(x + 3, y - 11);
    lit(x + 11, y - 11);
    door(x + 19, y, 6, 10);
    px(x + 28, y - 11, WOOD[0], 11, 8);
    px(x + 29, y - 10, WOOD[2], 9, 6);
    px(x + 30, y - 9, COLORS.dust, 2, 3);
    px(x + 33, y - 10, COLORS.moon[2], 2, 4);
    px(x + 36, y - 9, COLORS.dust, 1, 3);
    drift(x - 4, y, 9);
  };

  // ---------- the shop: lit and full, or boarded up

  const store = (x, y) => {
    shadow(x - 1, y, 44);
    if (shop) chimney(x + 6, y - 20, 9);
    wall(x, y, 38, 17);
    beams(x, y, 38, 17, 38);
    gable(x - 3, y - 16, 44, 16);
    px(x + 16, y - 25, WOOD[0], 6, 6);
    px(x + 17, y - 24, shop ? COLORS.window : COLORS.shape, 4, 4);
    px(x + 19, y - 24, WOOD[1], 1, 4);
    px(x + 3, y - 12, WOOD[0], 15, 9);
    if (shop) {
      px(x + 4, y - 11, COLORS.window, 13, 7);
      for (const [i, color, high] of [[5, '#a8655a', 3], [8, '#7c9a86', 4], [11, '#8a5f4c', 2], [14, '#9cc7d8', 3]]) px(x + i, y - 4 - high, color, 2, high);
      px(x + 3, y - 3, WOOD[2], 15);
    } else {
      for (let i = 0; i < 5; i += 1) px(x + 4 + i * 3, y - 11, WOOD[2], 2, 7);
    }
    door(x + 24, y, 6, 11);
    px(x + 32, y - 16, COLORS.shape, 9);
    px(x + 34, y - 15, WOOD[2], 7, 5);
    px(x + 36, y - 14, COLORS.window, 3, 3);
    drift(x + 32, y, 10);
  };

  // ---------- the market

  const stall = (x, y, dark, pale, goods) => {
    shadow(x, y, 22);
    px(x + 1, y - 15, WOOD[1], 1, 15);
    px(x + 19, y - 15, WOOD[1], 1, 15);
    for (let i = 0; i < 21; i += 1) {
      const odd = Math.floor(i / 3) % 2 === 1;
      px(x + i, y - 18, odd ? dark : pale, 1, odd ? 6 : 7);
      if (dither(x + i, 1) < 0.75) px(x + i, y - 19, COLORS.dust);
    }
    px(x + 1, y - 7, WOOD[3], 19);
    px(x + 1, y - 6, WOOD[2], 19, 5);
    for (let i = 4; i < 19; i += 5) px(x + i, y - 6, WOOD[1], 1, 5);
    for (const [i, color, wide, high] of goods) px(x + i, y - 7 - high, color, wide, high);
  };
  const market = (x, y) => {
    stall(x + 26, y - 8, '#4e6a63', '#cbb894', [[3, '#b9c1bd', 3, 2], [8, '#a8655a', 2, 3], [13, '#b9c1bd', 4, 2]]);
    stall(x, y, '#8a4a44', '#d8cbb0', [[3, '#e6e7dc', 4, 3], [9, '#e3bd70', 3, 2], [14, '#7c9a86', 3, 3]]);
    px(x + 25, y - 5, WOOD[1], 7, 6);
    px(x + 25, y - 5, WOOD[3], 7);
    px(x + 26, y - 7, COLORS.moon[2], 5, 2);
    person(x + 36, y + 3, '#5b6a74');
  };

  // ---------- the forge, open on the square

  const forge = (x, y) => {
    shadow(x - 1, y, 52);
    chimney(x + 34, y - 24, 12);
    wall(x, y, 46, 19, STONE);
    slope(x - 3, y - 18, 52, 13, 6);
    px(x + 4, y - 14, WOOD[0], 26, 14);
    px(x + 5, y - 13, FIRE.black, 24, 13);
    for (let i = 0; i < 24; i += 1) {
      for (let j = 0; j < 13; j += 1) {
        const glow = 1 - Math.hypot(i - 7, (j - 9) * 1.3) / 13;
        if (dither(x + i, y + j) < glow * 0.9) px(x + 5 + i, y - 13 + j, glow > 0.72 ? FIRE.ember : FIRE.dark);
      }
    }
    px(x + 7, y - 4, STONE[1], 10, 4);
    px(x + 7, y - 5, FIRE.warm, 10);
    moving.fire = [x + 8, y - 5];
    px(x + 21, y - 6, COLORS.shape, 7, 2);
    px(x + 20, y - 6, COLORS.shape);
    px(x + 23, y - 4, COLORS.shape, 3, 2);
    px(x + 22, y - 2, WOOD[1], 5, 2);
    door(x + 35, y, 6, 11);
    for (const [i, high] of [[47, 9], [49, 11], [51, 8]]) px(x + i, y - high, STONE[3], 1, high);
    drift(x - 5, y, 9);
  };

  const well = (x, y) => {
    shadow(x - 2, y, 18);
    px(x, y - 6, STONE[1], 14, 6);
    px(x, y - 6, STONE[3], 14);
    for (let i = 1; i < 14; i += 4) px(x + i, y - 4, STONE[2], 2);
    px(x + 1, y - 15, WOOD[1], 1, 9);
    px(x + 12, y - 15, WOOD[1], 1, 9);
    slope(x - 2, y - 14, 18, 6, 5);
    px(x + 6, y - 14, COLORS.moon[1], 1, 6);
    px(x + 5, y - 8, WOOD[2], 3, 2);
  };

  chapel(Math.round(w * 0.08), far);
  hall(Math.round(w * 0.62), far);
  store(Math.round(w * 0.06), middle);
  market(Math.round(w * 0.6), middle);
  forge(Math.round(w * 0.07), near);
  well(Math.round(w * 0.8), near - 2);
  person(w * 0.555, near + 1, '#8a5a52');
  return moving;
}

export class VillageScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = { shop: false, decay: 0.5, sky: null };
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.lastFrame = 0;
    // Nothing is painted while the square is out of sight.
    this.visible = false;
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  // shop: whether the family owns one; decay: 0 (a whole moon) to 1 (gone); sky: how the long quest ended, or null
  show(state) {
    if (Object.entries(state).every(([key, value]) => this.state[key] === value)) return;
    this.state = state;
    this.backdrop = null;
    if (this.visible) this.paint(performance.now());
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    const seen = this.visible;
    this.visible = width > 0 && height > 0;
    if (!this.visible) return;
    // Pixels as large as possible, as long as both sides of the square stay apart.
    const scale = Math.max(2, Math.floor(Math.min(width / 128, height / 188) * 2) / 2);
    const w = Math.ceil(width / scale);
    const h = Math.ceil(height / scale);
    if (w !== this.canvas.width || h !== this.canvas.height) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.backdrop = null;
      const random = randomFrom(7);
      this.specks = Array.from({ length: Math.round((w * h) / 260) }, () => ({
        x: random() * w, y: random() * h, fall: 2 + random() * 3, sway: random() * 6.28, bright: random() > 0.5,
      }));
    }
    this.paint(performance.now()); // resizing empties a canvas
    if (!seen) requestAnimationFrame((time) => this.run(time));
  }

  run(time) {
    if (!this.visible) return;
    if (time - this.lastFrame > 90 && !this.still.matches) {
      this.lastFrame = time;
      this.paint(time);
    }
    requestAnimationFrame((next) => this.run(next));
  }

  paint(time) {
    const { width: w, height: h } = this.canvas;
    if (!this.backdrop) {
      this.backdrop = document.createElement('canvas');
      this.backdrop.width = w;
      this.backdrop.height = h;
      this.moving = paintStill(this.backdrop.getContext('2d'), w, h, this.state);
    }
    const ctx = this.canvas.getContext('2d');
    ctx.drawImage(this.backdrop, 0, 0);
    const seconds = time / 1000;
    const px = (x, y, color, wide = 1, high = 1) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), wide, high);
    };
    for (const [x, y] of this.moving.chimneys) {
      for (let i = 0; i < 9; i += 1) {
        const up = (i + seconds * 1.5) % 9;
        if (dither(x + i, i * 3) > 0.35) px(x + Math.sin((up + seconds) / 1.6) * 1.6 + up * 0.35, y - up * 1.3, SMOKE[up > 5 ? 1 : 0], 2);
      }
    }
    const [x, y] = this.moving.fire;
    const flicker = Math.floor(seconds * 4) % 2;
    [2, 5 - flicker, 4 + flicker, 3].forEach((high, index) => {
      px(x + index * 2, y - high, FIRE.bright, 2, high);
      px(x + index * 2, y - 1 - high, FIRE.warm);
    });
    if (this.state.sky === 'stopped') return; // nothing falls any more
    for (const speck of this.specks) {
      px((speck.x + Math.sin(seconds * 0.4 + speck.sway) * 2 + w) % w, (speck.y + seconds * speck.fall) % h, COLORS.moon[speck.bright ? 3 : 2]);
    }
  }
}
