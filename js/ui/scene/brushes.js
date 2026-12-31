// What the places share: walls, light, snow, fire and fog, one low-resolution pixel at a
// time. Original artwork made for this game.

import { COLORS, dither, paintLittleMoon, paintMoon, randomFrom } from '../pixels.js';

export const WOOD = ['#241c18', '#33281f', '#4a392c', '#665040', '#86694f'];
export const WALL = ['#2a2422', '#352d29', '#403631'];
export const STONE = ['#2a353e', '#3b4853', '#54636d', '#73828a', '#93a0a3'];
export const SNOW = ['#51606a', '#5b6a74', '#7f8e94', '#a9b4b4', '#d3d8d3'];
export const FIRE = ['#5a2f28', '#c25a43', '#e07a4a', '#f0c36a', '#fbeab0'];
export const NIGHT = '#141c23';
export const LINEN = '#cbb894';
export const ROOF = ['#1a242c', '#24313b'];

// px(x, y, color, wide, high): `px.ctx` is the canvas it paints on.
export function penOf(ctx) {
  const px = (x, y, color, wide = 1, high = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), wide, high);
  };
  px.ctx = ctx;
  return px;
}

// Where feet stand: low in a thin strip, higher in a tall picture.
export const floorOf = (h) => h - (h < 44 ? 4 : Math.max(7, Math.round(h * 0.12)));

export function line(px, x0, y0, x1, y1, color, thick = 1) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= steps; i += 1) px(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color, thick, thick > 1 ? 2 : 1);
}

// ---------------------------------------------------------------- light

// Warm light around a flame, in rings with a grainy edge.
export function glow(ctx, w, h, cx, cy, reach, color = '#f0a860', strength = 0.42) {
  const x0 = Math.max(0, Math.floor(cx - reach));
  const y0 = Math.max(0, Math.floor(cy - reach));
  const wide = Math.min(w, Math.ceil(cx + reach)) - x0;
  const high = Math.min(h, Math.ceil(cy + reach)) - y0;
  if (wide <= 0 || high <= 0) return;
  const image = ctx.getImageData(x0, y0, wide, high);
  const { data } = image;
  const to = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  for (let y = 0; y < high; y += 1) {
    for (let x = 0; x < wide; x += 1) {
      const near = 1 - Math.hypot(x + x0 - cx, (y + y0 - cy) * 1.15) / reach;
      if (near <= 0) continue;
      const share = (Math.floor(near * 4 + dither(x + x0, y + y0)) / 4) * strength;
      const at = (y * wide + x) * 4;
      for (let i = 0; i < 3; i += 1) data[at + i] = Math.min(255, data[at + i] * (1 + share * 1.1) + (to[i] - data[at + i]) * share * 0.55);
    }
  }
  ctx.putImageData(image, x0, y0);
}

// A pale beam that falls from a high window, to the lower left.
export function moonbeam(px, x, y, wide, long) {
  for (let j = 0; j < long; j += 1) {
    for (let i = 0; i < wide + j * 0.2; i += 1) {
      const at = x + i - j * 0.55;
      if (dither(Math.round(at), Math.round(y + j)) < 0.3 * (1 - j / long)) px(at, y + j, SNOW[2]);
    }
  }
}

export const flames = (x, y, wide) => (px, t) => {
  for (let i = 0; i < wide; i += 1) {
    const middle = 1 - Math.abs(i - (wide - 1) / 2) / (wide / 2 + 0.6);
    const high = Math.max(1, Math.round(middle * wide * 0.85 + Math.sin(t * 9 + i * 1.7) * 1.2 + Math.sin(t * 5.3 + i) * 0.9));
    for (let j = 0; j < high; j += 1) px(x + i, y - j, FIRE[j < high * 0.3 ? 4 : j < high * 0.6 ? 3 : j < high - 1 ? 2 : 1]);
  }
};

export const sparks = (x, y, reach, amount = 4) => (px, t) => {
  for (let i = 0; i < amount; i += 1) {
    const up = (t * 7 + i * 5) % reach;
    px(x + Math.sin(t * 3 + i * 2) * 4, y - up, FIRE[up > reach * 0.6 ? 1 : 3]);
  }
};

export const candle = (x, y, high = 3) => (px, t) => {
  px(x, y - high, '#d8cbb0', 1, high);
  px(x + (Math.sin(t * 7 + x) > 0.8 ? 1 : 0), y - high - 2, FIRE[Math.sin(t * 9 + x) > 0 ? 4 : 3], 1, 2);
};

export const lantern = (x, y) => (px, t) => {
  const s = Math.round(Math.sin(t * 1.3 + x) * 0.7);
  px(x + 1 + s, y - 2, NIGHT, 1, 2);
  px(x + s, y, NIGHT, 4, 6);
  px(x + 1 + s, y + 1, FIRE[Math.sin(t * 8 + x) > -0.4 ? 4 : 3], 2, 4);
};

// ---------------------------------------------------------------- weather

// `area` keeps the dust behind a window; `quiet` leaves the top left to the name written there.
export function falling(w, h, { amount = Math.round((w * h) / 200), area = [0, 0, w, h], sky = null, quiet = 0 } = {}) {
  if (sky === 'stopped') return () => {}; // nothing falls any more
  const random = randomFrom(11 + Math.round(area[0]));
  const [x0, y0, x1, y1] = area;
  const wide = x1 - x0;
  const high = y1 - y0;
  const specks = Array.from({ length: amount }, () => [random(), random(), 1.4 + random() * 2.8, random() * 6.28, random() > 0.6]);
  return (px, t) => {
    for (const [sx, sy, fall, sway, bright] of specks) {
      const x = x0 + ((sx * wide + Math.sin(t * 0.5 + sway) * 2 + wide) % wide);
      const y = y0 + ((sy * high + t * fall) % high);
      if (x < w * quiet && y < 21) continue;
      px(Math.floor(x), Math.floor(y), COLORS.moon[bright ? 3 : 1]);
    }
  };
}

export const fog = (w, y, rows, seed) => (px, t) => {
  for (let j = 0; j < rows; j += 1) {
    for (let x = 0; x < w; x += 1) {
      const thick = Math.sin((x + t * 2.2 + seed) / 17 + j * 0.7) * 0.5 + Math.sin((x - t * 1.3) / 7.3 + seed) * 0.25 - (Math.abs(j - rows / 2) / rows) * 1.1;
      if (thick > 0.16 && dither(x + Math.floor(t * 2), y + j) < thick * 0.62) px(x, y + j, SNOW[3]);
    }
  }
};

export const smoke = (x, y, reach = 14) => (px, t) => {
  for (let i = 0; i < 5; i += 1) {
    const up = (t * 2.4 + i * (reach / 5)) % reach;
    if (dither(i * 3, Math.floor(up)) > up / reach) px(x + Math.sin(up * 0.5 + i) * 1.4 + up * 0.25, y - up, SNOW[up < reach / 2 ? 2 : 1], up > reach / 3 ? 2 : 1);
  }
};

// ---------------------------------------------------------------- out of doors

export function paintSky(ctx, w, h, horizon, { decay, sky }, { moon = 0.68, small = false } = {}) {
  const px = penOf(ctx);
  for (let y = 0; y < h; y += 1) {
    const depth = Math.min(1, y / Math.max(1, horizon)) ** 1.5 * 4;
    for (let x = 0; x < w; x += 1) px(x, y, COLORS.sky[Math.min(4, Math.floor(depth + dither(x, y)))]);
  }
  const radius = small ? Math.max(5, Math.round(Math.min(w, h) * 0.36)) : Math.max(9, Math.round(Math.min(horizon * 0.36, w * 0.2, 30)));
  const cy = small ? Math.round(h * 0.45) : Math.round(Math.max(radius * 0.72, horizon * 0.42));
  paintMoon(ctx, { radius, cx: Math.round(w * moon), cy, decay });
  if (sky === 'freed') paintLittleMoon(ctx, { cx: Math.round(w * moon + radius * 1.5), cy: Math.round(cy - radius * 0.5), radius: Math.max(2, Math.round(radius / 4)) });
}

// Hills far away, powdered with dust.
export function hills(px, w, h, height, { bend = 15, high = 3, color = COLORS.far, seed = 0 } = {}) {
  const top = (x) => Math.round(height + Math.sin(x / bend + seed) * high + Math.sin(x / (bend * 0.36) + seed) * high * 0.3);
  for (let x = 0; x < w; x += 1) {
    px(x, top(x), color, 1, h - top(x));
    if (dither(x, top(x)) < 0.5) px(x, top(x), COLORS.moon[1]);
  }
  return top;
}

// Trodden snow: `path` is where people walk, as a share of the width.
export function snowGround(px, w, h, floor, { from = 0, path = null, lean = 0 } = {}) {
  for (let x = 0; x < w; x += 1) {
    const top = Math.round(floor - 3 + Math.sin(x / 17 + from) * 1.6 + Math.sin(x / 6.1) * 0.6);
    for (let y = top; y < h; y += 1) {
      const depth = (y - top) / Math.max(12, h - top);
      let light = 0.86 - depth * 0.45 + Math.sin(x / 13 + y / 4) * 0.08 + (dither(x, y) - 0.5) * 0.3;
      if (path !== null && Math.abs(x - path * w - lean * (y - top)) < 5 + (y - top) * 1.1) light -= 0.22;
      px(x, y, SNOW[light > 0.9 ? 4 : light > 0.68 ? 3 : light > 0.44 ? 2 : light > 0.26 ? 1 : 0]);
    }
    px(x, top, COLORS.dust);
  }
}

export function deadTree(px, x, base, high, seed = 1) {
  const random = randomFrom(seed);
  const branch = (x0, y0, angle, long, thick) => {
    const x1 = x0 + Math.sin(angle) * long;
    const y1 = y0 - Math.cos(angle) * long;
    const steps = Math.ceil(long);
    for (let i = 0; i <= steps; i += 1) {
      const at = x0 + ((x1 - x0) * i) / steps;
      const up = y0 + ((y1 - y0) * i) / steps;
      px(at, up, NIGHT, thick, thick > 1 ? 2 : 1);
      if (Math.abs(angle) > 0.5 && i % 2) px(at, up - 1, COLORS.moon[2]);
    }
    if (long < 5) return;
    for (const side of [-1, 1]) if (random() < 0.92) branch(x1 - (x1 - x0) * random() * 0.35, y1 - (y1 - y0) * random() * 0.35, angle + side * (0.45 + random() * 0.5), long * (0.5 + random() * 0.22), Math.max(1, thick - 1));
  };
  branch(x, base, (random() - 0.5) * 0.2, high * 0.5, Math.max(2, Math.round(high / 13)));
}

// A house of the village seen from the front: its walls, its roof under the snow, its lit windows.
export function house(px, x, y, wide, high, { roof = 10, door = true, windows = 2, wood = false, moving = null } = {}) {
  const tones = wood ? WOOD : ['#2b3843', '#34434f', '#40515e'];
  for (let j = 0; j < high; j += 1) {
    for (let i = 0; i < wide; i += 1) {
      const dark = i < 2 || dither(x + i, j) < 0.12;
      px(x + i, y - high + j, wood && (high - j) % 5 === 0 ? WOOD[0] : dark ? tones[0] : i > wide - 4 ? tones[2] : tones[1]);
    }
  }
  for (let i = 0; i <= wide; i += 9) px(x + Math.min(i, wide - 1), y - high, WOOD[0], 1, high);
  px(x, y - high, WOOD[0], wide);
  if (high > 20) px(x, y - Math.round(high / 2), WOOD[0], wide);
  for (let j = 0; j < roof; j += 1) {
    const cut = Math.round((1 - j / roof) * roof * 0.6);
    for (let i = cut - 2; i < wide + 2 - cut; i += 1) px(x + i, y - high - roof + j, j < 2 || (j < 4 && dither(x + i, j) < 0.5) ? COLORS.dust : ROOF[(j + (i % 5 === 0 ? 1 : 0)) % 3 === 0 ? 0 : 1]);
  }
  px(x - 2, y - high, NIGHT, wide + 4);
  px(x + wide - 9, y - high - roof - 4, STONE[1], 4, 6);
  px(x + wide - 9, y - high - roof - 5, COLORS.dust, 4);
  moving?.push(smoke(x + wide - 8, y - high - roof - 6));
  const lit = (at, up) => {
    px(at - 1, up - 1, WOOD[0], 6, 7);
    px(at, up, COLORS.window, 4, 5);
    px(at + 2, up, WOOD[1], 1, 5);
    px(at - 1, up + 6, COLORS.dust, 6);
  };
  for (let i = 0; i < windows; i += 1) lit(x + 4 + i * (door ? wide - 12 : 10), y - Math.min(high - 5, 14));
  if (door) {
    const at = Math.round(x + wide / 2 - 3);
    px(at - 1, y - 14, WOOD[0], 8, 14);
    px(at, y - 13, WOOD[2], 6, 13);
    for (let i = 1; i < 6; i += 2) px(at + i, y - 13, WOOD[1], 1, 13);
    px(at + 4, y - 7, COLORS.window);
  }
}

// ---------------------------------------------------------------- indoors

export function plankWall(px, w, floor, { upright = false } = {}) {
  for (let y = 0; y < floor; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const along = upright ? y : x;
      const across = upright ? x + 3 : floor - y;
      const every = upright ? 11 : 8;
      const grain = Math.sin(along / (upright ? 7 : 9) + Math.floor(across / every) * 2.1) * 0.2 + dither(x, y) * 0.7;
      px(x, y, across % every === 0 ? WALL[0] : grain > 0.55 ? WALL[2] : WALL[1]);
    }
  }
}

export function stoneWall(px, x0, y0, wide, high, { every = 4, tones = [STONE[0], STONE[1], STONE[2]] } = {}) {
  for (let y = 0; y < high; y += 1) {
    for (let x = 0; x < wide; x += 1) {
      const row = Math.floor((high - y) / every);
      const joint = (high - y) % every === 0 || (x + (row % 2) * every) % (every * 2) === 0;
      const block = Math.floor((x + (row % 2) * every) / (every * 2));
      px(x0 + x, y0 + y, joint ? tones[0] : dither(block * 3 + row, row * 5 + block) < 0.35 ? tones[2] : tones[1]);
    }
  }
}

export function plankFloor(px, w, h, floor, tones = [WOOD[4], WOOD[1], WOOD[2], WOOD[3]]) {
  for (let y = floor; y < h; y += 1) {
    const d = y - floor;
    for (let x = 0; x < w; x += 1) {
      const seam = Math.abs(((x - w / 2 + 6500) / (1 + d * 0.05)) % 13) < 0.9;
      px(x, y, d === 0 ? tones[0] : seam ? tones[1] : dither(x, y) < 0.3 ? tones[2] : tones[3]);
    }
  }
}

export function flagstones(px, w, h, floor, tones = STONE) {
  for (let y = floor; y < h; y += 1) {
    const d = y - floor;
    const row = Math.floor(Math.sqrt(d * 2.4));
    const edge = d === 0 || Math.floor(Math.sqrt((d - 1) * 2.4)) !== row;
    for (let x = 0; x < w; x += 1) {
      const seam = Math.abs(((x - w / 2 + 6500 + (row % 2) * 9) / (1 + d * 0.045)) % 18) < 1;
      px(x, y, edge || seam ? tones[1] : dither(x, y) < 0.25 ? tones[2] : dither(row * 7, Math.floor(x / 17)) < 0.4 ? tones[2] : tones[3]);
    }
  }
}

// The beam that bears the ceiling and, in a tall picture, the dark of the roof above it.
export function loft(px, w, ceiling) {
  for (let y = 0; y < ceiling; y += 1) for (let x = 0; x < w; x += 1) px(x, y, (x + Math.round(y * 0.2)) % 9 === 0 ? '#1a1412' : dither(x, y) < 0.18 ? '#2a201b' : '#211916');
  for (let up = 30; up < ceiling + 8; up += 34) {
    px(0, ceiling - up, WOOD[1], w, 4);
    px(0, ceiling - up, WOOD[2], w);
  }
  for (let x = w * 0.5 - 200; x < w + 60; x += 40) {
    line(px, x, ceiling, x + 26, 0, WOOD[1], 3);
    line(px, x + 3, ceiling, x + 29, 0, WOOD[0]);
    line(px, x + 26, ceiling, x, 0, WOOD[1], 3);
  }
  px(0, ceiling, WOOD[3], w);
  px(0, ceiling + 1, WOOD[2], w, 4);
  px(0, ceiling + 5, WOOD[0], w);
}

export function post(px, x, top, floor) {
  px(x, top, WOOD[1], 5, floor - top);
  px(x + 4, top, WOOD[3], 1, floor - top);
  px(x, top, WOOD[0], 1, floor - top);
  for (let i = 0; i < 9; i += 1) {
    px(x + 5 + i, top + 12 - i, WOOD[2], 2, 2);
    px(x - 2 - i, top + 12 - i, WOOD[2], 2, 2);
  }
}

// A window, and what is left of the moon behind it.
export function pane(ctx, x, y, wide, high, state, moving) {
  const px = penOf(ctx);
  const buffer = document.createElement('canvas');
  [buffer.width, buffer.height] = [wide, high];
  paintSky(buffer.getContext('2d'), wide, high, high * 1.4, state, { moon: 0.58, small: true });
  px(x - 2, y - 2, WOOD[3], wide + 4, high + 4);
  px(x - 1, y - 1, WOOD[0], wide + 2, high + 2);
  ctx.drawImage(buffer, x, y);
  px(x - 3, y + high + 2, COLORS.dust, wide + 6);
  const dust = falling(wide, high, { amount: 9, area: [x, y, x + wide, y + high], sky: state.sky });
  moving.push((pen, t) => {
    dust(pen, t);
    pen(x + Math.floor(wide / 2) - 1, y, WOOD[2], 2, high);
    pen(x, y + Math.floor(high / 2) - 1, WOOD[2], wide, 1);
  });
}

export function shelf(px, x, y, wide, seed = 0) {
  px(x, y, WOOD[3], wide);
  px(x, y + 1, WOOD[0], wide);
  const colors = ['#7c9a86', '#a8655a', '#9cc7d8', '#e3bd70', '#8a969b'];
  for (let i = 2; i < wide - 2; i += 4) {
    const color = colors[(i + seed * 3) % 5];
    const high = 3 + ((i * 7 + seed) % 3);
    px(x + i, y - high, WOOD[1], 2, high);
    px(x + i + 1, y - high, color, 1, high);
    px(x + i, y - high - 1, WOOD[4]);
  }
}

export function books(px, x, y, wide, high, seed = 0) {
  px(x, y - high, NIGHT, wide, high);
  const colors = ['#6d3f3a', '#4e6a63', '#5d5563', '#86694f', '#46586b', '#8a5a52', '#cbb894'];
  const random = randomFrom(seed + 5);
  for (let i = 1; i < wide - 1;) {
    const thick = random() > 0.7 ? 2 : 1;
    const tall = Math.round(high * (0.62 + random() * 0.32));
    if (random() > 0.1) px(x + i, y - tall, colors[Math.floor(random() * colors.length)], thick, tall);
    i += thick + (random() > 0.86 ? 1 : 0);
  }
  px(x, y, WOOD[3], wide);
  px(x, y + 1, WOOD[0], wide);
}

export function barrel(px, x, y) {
  px(x + 1, y - 11, WOOD[2], 8, 11);
  px(x, y - 9, WOOD[2], 10, 7);
  for (const i of [2, 5, 8]) px(x + i, y - 11, WOOD[1], 1, 11);
  px(x + 8, y - 10, WOOD[3], 1, 9);
  px(x, y - 9, STONE[1], 10);
  px(x, y - 3, STONE[1], 10);
  px(x + 1, y - 11, WOOD[4], 8);
}

export function sack(px, x, y, color = LINEN) {
  px(x + 1, y - 8, color, 6, 8);
  px(x, y - 6, color, 8, 6);
  px(x, y - 6, WOOD[4], 1, 6);
  px(x + 2, y - 9, WOOD[3], 4);
  px(x + 2, y - 10, color, 4);
}

// A counter seen from the front, from `x` over `wide` pixels.
export const counter = (x, floor, wide) => (px) => {
  px(x, floor - 15, WOOD[4], wide + 2, 2);
  px(x, floor - 13, WOOD[1], wide + 1);
  for (let i = 0; i < wide; i += 1) px(x + i, floor - 12, i % 9 === 0 ? WOOD[0] : i % 9 === 8 ? WOOD[3] : WOOD[2], 1, 12);
};

export function hearth(px, x, floor, wide, ceiling, moving, { chimney = 'right', lit = true } = {}) {
  stoneWall(px, x, floor - 34, wide, 34);
  if (ceiling > -40) stoneWall(px, chimney === 'right' ? x + 5 : x, 0, wide - 5, floor - 34);
  px(x - 1, floor - 35, WOOD[4], wide + 2, 2);
  px(x - 1, floor - 33, WOOD[1], wide + 2);
  const mouth = x + Math.round((wide - 20) / 2);
  px(mouth, floor - 19, '#14100f', 20, 19);
  px(mouth + 1, floor - 20, '#14100f', 18);
  px(mouth + 1, floor - 3, WOOD[2], 18, 2);
  px(mouth + 3, floor - 4, WOOD[3], 13);
  if (lit) moving.push(flames(mouth + 3, floor - 4, 14), sparks(mouth + 9, floor - 8, 15));
  return mouth + 10;
}
