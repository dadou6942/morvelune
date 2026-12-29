// The scenery: a dead moon that crumbles as the character ages, over a village
// that slowly fills with dust. Drawn entirely by code, one low-resolution pixel
// at a time. Original artwork made for this game.

const COLORS = {
  sky: ['#17212a', '#1f2c37', '#2c3c49', '#41535f', '#61727a'],
  moon: ['#5b6a74', '#8a969b', '#bcc3bc', '#e6e7dc'],
  far: '#33444f',
  near: '#1f2a33',
  shape: '#121a21',
  dust: '#e6e7dc',
  window: '#e3bd70',
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

const SPRITES = {
  child: ['.#.', '###', '.#.', '#.#'],
  adult: ['.##.', '.##.', '####', '####', '.##.', '.##.', '#..#'],
  elder: ['.##..', '.##.#', '###.#', '#####', '###.#', '.##.#', '#.#.#'],
  grave: ['.###.', '##.##', '#...#', '##.##', '#####', '#####'],
  tree: ['#...#..#.', '.#.#..#..', '..##.#..#', '#..##..#.', '.#.#.##..', '..###....', '...##....', '...#.....', '...##....', '...##....', '..###....'],
  church: ['....#......', '...###.....', '....#......', '....#......', '...##......', '...###.....', '..####.....', '..#####....', '..#####....', '..#o###....', '..########.', '..#########', '..####o##o#', '..#########', '..#########'],
  house: ['...#....', '..###.#.', '.######.', '########', '.#o####.', '.####o#.', '.######.'],
};

function randomFrom(seed) {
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

export class MoonScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = { decay: 0.4, pallor: 0, figure: null, quiet: 0 };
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
  // quiet: how much of the width stays free of falling dust, at the top left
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
    if (this.moonRadius !== radius) {
      this.moon = buildMoon(radius);
      this.moonRadius = radius;
    }
    const cx = Math.round(w * 0.68);
    const cy = Math.round(height * 0.38);
    const { decay } = this.state;
    for (const { x, y, block, light } of this.moon.pixels) {
      const { breaksAt, drift, spin } = this.moon.seeds[block];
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
    for (const speck of this.specks) {
      const y = (speck.y + seconds * speck.fall) % height;
      const x = (speck.x + Math.sin(seconds * 0.4 + speck.sway) * 2 + w) % w;
      if (x < w * this.state.quiet && y < 21) continue; // a name is written there
      ctx.fillStyle = COLORS.moon[speck.bright ? 2 : 1];
      ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    }
    this.painted = true;
  }
}
