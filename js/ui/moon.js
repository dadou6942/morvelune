// The scenery: a dead moon that crumbles as the character ages, over a village
// that slowly fills with dust. Drawn entirely by code, one low-resolution pixel
// at a time. Original artwork made for this game.

import { COLORS, dither, paintLittleMoon, paintMoon, paintPalace, randomFrom } from './pixels.js';

const SPRITES = {
  child: ['.#.', '###', '.#.', '#.#'],
  adult: ['.##.', '.##.', '####', '####', '.##.', '.##.', '#..#'],
  elder: ['.##..', '.##.#', '###.#', '#####', '###.#', '.##.#', '#.#.#'],
  grave: ['.###.', '##.##', '#...#', '##.##', '#####', '#####'],
  tree: ['#...#..#.', '.#.#..#..', '..##.#..#', '#..##..#.', '.#.#.##..', '..###....', '...##....', '...#.....', '...##....', '...##....', '..###....'],
  church: ['....#......', '...###.....', '....#......', '....#......', '...##......', '...###.....', '..####.....', '..#####....', '..#####....', '..#o###....', '..########.', '..#########', '..####o##o#', '..#########', '..#########'],
  house: ['...#....', '..###.#.', '.######.', '########', '.#o####.', '.####o#.', '.######.'],
};

export class MoonScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = { decay: 0.4, pallor: 0, figure: null, quiet: 0, sky: null };
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.lastFrame = 0;
    const loop = (time) => {
      if (!this.canvas.isConnected) this.lastFrame = 0;
      else if (time - this.lastFrame > 90 && !(this.still.matches && this.painted)) {
        this.lastFrame = time;
        this.paint(time);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // decay: 0 (whole) to 1 (gone); pallor: 0 to 100; figure: a sprite name or null;
  // quiet: how much of the width stays free of falling dust, at the top left;
  // sky: how the long quest ended, which shows for ever, or null
  show(state) {
    this.state = { ...this.state, ...state };
    this.backdrop = null;
    this.painted = false;
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = width > 560 ? 4 : 3;
    const w = Math.ceil(width / scale);
    const hgt = Math.ceil(height / scale);
    if (w === this.canvas.width && hgt === this.canvas.height) return;
    this.canvas.width = w;
    this.canvas.height = hgt;
    this.backdrop = null;
    this.painted = false;
    const random = randomFrom(7);
    this.specks = Array.from({ length: Math.round((w * hgt) / 190) }, () => ({
      x: random() * w, y: random() * hgt, fall: 1.2 + random() * 2.6, sway: random() * 6.28, bright: random() > 0.6,
    }));
    this.paint(performance.now()); // resizing empties a canvas
  }

  sprite(ctx, name, x, bottom) {
    const rows = SPRITES[name];
    rows.forEach((row, dy) => [...row].forEach((cell, dx) => {
      if (cell === '.') return;
      const px = x + dx;
      const py = bottom - rows.length + dy;
      ctx.fillStyle = cell === 'o' ? COLORS.window : COLORS.shape;
      ctx.fillRect(px, py, 1, 1);
      const covered = dy === 0 || rows[dy - 1][dx] === '.' || rows[dy - 1][dx] === undefined;
      if (covered && cell === '#' && dither(px, py) < this.state.pallor / 130 + 0.12) {
        ctx.fillStyle = COLORS.dust;
        ctx.fillRect(px, py, 1, 1);
      }
    }));
  }

  buildBackdrop() {
    const { width: w, height } = this.canvas;
    const buffer = document.createElement('canvas');
    buffer.width = w;
    buffer.height = height;
    const ctx = buffer.getContext('2d');
    const ridge = (x) => height * 0.74 + Math.sin(x / 13) * height * 0.035 + Math.sin(x / 5.3 + 2) * 1.6 - Math.sin(x / 31 + 1) * height * 0.06;
    const ground = (x) => height * 0.88 + Math.sin(x / 19 + 0.6) * height * 0.025 + Math.sin(x / 47) * height * 0.03;

    for (let y = 0; y < height; y += 1) {
      const depth = Math.min(1, y / (height * 0.84)) ** 1.5 * (COLORS.sky.length - 1);
      for (let x = 0; x < w; x += 1) {
        const band = Math.min(COLORS.sky.length - 1, Math.floor(depth + dither(x, y)));
        ctx.fillStyle = COLORS.sky[band];
        ctx.fillRect(x, y, 1, 1);
      }
    }

    const radius = Math.max(9, Math.round(Math.min(height * 0.31, w * 0.2)));
    paintMoon(ctx, { radius, cx: Math.round(w * 0.68), cy: Math.round(height * 0.38), decay: this.state.decay });

    if (this.state.sky === 'freed') paintLittleMoon(ctx, { cx: Math.round(w * 0.88), cy: Math.round(height * 0.24), radius: Math.max(3, Math.round(radius / 4)) });
    const cover = Math.round(1 + this.state.pallor / 34);
    for (let x = 0; x < w; x += 1) {
      const top = Math.round(ridge(x));
      ctx.fillStyle = COLORS.far;
      ctx.fillRect(x, top, 1, height - top);
      if (dither(x, top) < 0.4) {
        ctx.fillStyle = COLORS.moon[0];
        ctx.fillRect(x, top, 1, 1);
      }
    }
    if (this.state.sky === 'sold') paintPalace(ctx, Math.round(w * 0.44), Math.round(ridge(Math.round(w * 0.44))) + 2);
    const stand = (name, x) => {
      const middle = Math.round(x + SPRITES[name][0].length / 2);
      this.sprite(ctx, name, Math.round(x), Math.round(ground(middle)) + 1);
    };
    stand('church', w * 0.08);
    stand('house', w * 0.08 + 14);
    stand('house', w * 0.08 + 25);
    stand('tree', w * 0.86);
    if (this.state.figure) stand(this.state.figure, w * 0.52);
    const grain = randomFrom(41);
    for (let x = 0; x < w; x += 1) {
      const top = Math.round(ground(x));
      ctx.fillStyle = COLORS.near;
      ctx.fillRect(x, top, 1, height - top);
      for (let i = 0; i < cover; i += 1) {
        if (grain() < 0.8 - i / (cover + 1)) {
          ctx.fillStyle = COLORS.moon[i === 0 ? 2 : 1];
          ctx.fillRect(x, top + i, 1, 1);
        }
      }
    }
    return buffer;
  }

  paint(time) {
    const { width: w, height } = this.canvas;
    if (!this.specks) return;
    this.backdrop ??= this.buildBackdrop();
    const ctx = this.canvas.getContext('2d');
    ctx.drawImage(this.backdrop, 0, 0);
    const seconds = time / 1000;
    this.painted = true;
    if (this.state.sky === 'stopped') return; // nothing falls any more
    for (const speck of this.specks) {
      const y = (speck.y + seconds * speck.fall) % height;
      const x = (speck.x + Math.sin(seconds * 0.4 + speck.sway) * 2 + w) % w;
      if (x < w * this.state.quiet && y < 21) continue; // a name is written there
      ctx.fillStyle = COLORS.moon[speck.bright ? 2 : 1];
      ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    }
  }
}
