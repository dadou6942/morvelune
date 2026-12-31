// Animals on four legs, drawn like people: pieces lit from the upper right, held in a pose.
// Original artwork made for this game.

import { mix } from './figure.js';

const LINE = '#10171d';
const KINDS = {
  sow: { long: 11, tall: 6.4, leg: 5, head: 5, snout: 3, skin: '#c99a8c', dark: '#8f5f58', ear: 'flop', thick: 3, tail: 3 },
  pig: { long: 7, tall: 4, leg: 3, head: 3.4, snout: 2, skin: '#c99a8c', dark: '#8f5f58', ear: 'flop', thick: 2, tail: 2 },
  stray_dog: { long: 8.5, tall: 3.6, leg: 7, head: 3.4, snout: 3, skin: '#6b5a4c', dark: '#3a302b', ear: 'up', thick: 2, tail: 7 },
  white_dog: { long: 6.5, tall: 2.8, leg: 6, head: 3, snout: 2.4, skin: '#cfd4cc', dark: '#8a969b', ear: 'up', thick: 2, tail: 6, eye: '#9cc7d8' },
  cow: { long: 11, tall: 5.6, leg: 8, head: 3.6, snout: 2.4, skin: '#a9b0ac', dark: '#54636d', ear: 'horn', thick: 3, tail: 8, spots: true, droop: true },
  goat: { long: 6, tall: 3, leg: 6, head: 2.6, snout: 2, skin: '#cbb894', dark: '#86694f', ear: 'horn', thick: 2, tail: 2, raise: 3 },
  sheep: { long: 6.5, tall: 4, leg: 4, head: 2.4, snout: 1.6, skin: '#d3d8d3', dark: '#3f4a52', ear: 'flop', thick: 2, tail: 2, face: '#54636d' },
  horse: { long: 10.5, tall: 4.6, leg: 11, head: 3.2, snout: 3.4, skin: '#6d5140', dark: '#33281f', ear: 'up', thick: 3, tail: 10, raise: 8, droop: true },
};
KINDS.sow.spots = true;
export const BEAST_POSES = {
  guard: { dip: 0, neck: 0, step: 0, x: 0, y: 0, turn: 0, jaw: 0 },
  charge: { dip: 3, neck: 5, step: 0.8, x: -2, y: 1, turn: 0, jaw: 0 },
  prowl: { dip: 1, neck: 3, step: 0.5, x: 0, y: 0, turn: 0, jaw: 1 },
  strike: { dip: -2, neck: 1, step: -1, x: 14, y: -2, turn: 0, jaw: 1 },
  hurt: { dip: -3, neck: -3, step: 0.4, x: -6, y: 0, turn: 0, jaw: 1 },
  rest: { dip: 1, neck: 8, step: 0.1, x: 0, y: 0, turn: 0, jaw: 0 },
  fall: { dip: 0, neck: 2, step: 0.2, x: 0, y: 2, turn: 1, jaw: 1 },
};

export function makeBeast(kind) {
  const b = KINDS[kind];
  const shades = [mix(b.skin, '#1a2028', 0.36), b.skin, mix(b.skin, '#ffffff', 0.22)];
  return (at, { mirror = false, flash = false, breath = 0, time = 0 } = {}) => {
    const cells = new Map();
    const piece = (tones, paint) => {
      const mask = new Map();
      paint((x, y) => { const px = Math.round(x) * (mirror ? -1 : 1); const py = Math.round(y) * (at.turn > 0.5 ? 1 : 1); mask.set(`${px},${py}`, [px, py]); });
      for (const [x, y] of mask.values()) {
        const has = (a, c) => mask.has(`${a},${c}`);
        const shade = typeof tones === 'string' ? null : !has(x - 1, y) || !has(x, y + 1) ? 0 : !has(x + 1, y) || !has(x, y - 1) ? 2 : 1;
        cells.set(`${x},${y}`, [x, y, shade === null ? tones : tones[shade]]);
      }
    };
    const oval = (set, cx, cy, rx, ry) => { for (let y = -Math.ceil(ry); y <= ry; y += 1) for (let x = -Math.ceil(rx); x <= rx; x += 1) if ((x / rx) ** 2 + (y / ry) ** 2 <= 1.02) set(cx + x, cy + y); };
    const down = at.turn;
    const middle = -b.leg - b.tall + 1 + at.y + down * (b.leg + 1);
    const legs = (side, tone) => {
      for (const [i, home] of [[-1, -b.long * 0.62], [1, b.long * 0.62]]) {
        const swing = Math.sin(at.step * Math.PI * i + side) * 4 * Math.abs(at.step) + side * 1.6;
        piece(tone, (set) => {
          const top = middle + b.tall * 0.4;
          const long = down ? b.leg * 1.2 : -top;
          for (let k = 0; k <= long; k += 1) for (let j = 0; j < b.thick; j += 1) set(at.x + home + (down ? k * 0.9 : (swing * k) / long) + j - 1, down ? top + 2 + k * 0.15 : top + k);
        });
      }
    };
    legs(1, shades.map((c) => mix(c, '#141b22', 0.35)));
    piece(shades, (set) => { oval(set, at.x, middle, b.long, b.tall + breath); oval(set, at.x + b.long * 0.45, middle + at.dip * 0.5, b.long * 0.52, b.tall * 0.95); });
    if (b.spots) for (const [x, y] of [[-6, -2], [-3, 1], [2, -3]]) piece(b.dark, (set) => oval(set, at.x + x, middle + y, 1.6, 1.1));
    for (let i = 0; i < b.tail; i += 1) piece(b.dark, (set) => set(at.x - b.long - i * 0.7, middle - 1 - (b.ear === 'flop' ? Math.sin(i * 2) * 1.2 : (b.droop ? i * -0.9 : i * 0.7) + Math.sin(time * 5) * i * 0.2)));
    legs(0, shades);
    const hx = at.x + b.long + b.head * 0.35;
    const hy = middle - b.tall * 0.35 + at.neck + at.dip * 0.4 + (down ? 3 : 0) - (b.raise ?? 0) * (1 - down);
    if (b.raise) piece(shades, (set) => { for (let k = 0; k <= 1; k += 0.08) oval(set, at.x + b.long * 0.7 + (hx - at.x - b.long * 0.7) * k, middle + (hy - middle) * k, 2.4, 2.4); });
    if (b.raise > 5) piece(b.dark, (set) => { for (let k = 0; k <= 1; k += 0.05) set(at.x + b.long * 0.7 + (hx - at.x - b.long * 0.7) * k - 2.4, middle - 2 + (hy - middle) * k); });
    const face = b.face ? [mix(b.face, '#1a2028', 0.36), b.face, mix(b.face, '#ffffff', 0.22)] : shades;
    piece(face, (set) => { oval(set, hx, hy, b.head, b.head * 0.86); oval(set, hx + b.head * 0.8 + b.snout * 0.4, hy + 1, b.snout, b.head * 0.45); });
    if (b.ear === 'flop') { piece(b.dark, (set) => { for (let j = -1; j <= 2; j += 1) set(hx + b.head + b.snout + 0.4, hy + j); }); piece(b.dark, (set) => { for (let j = 0; j < 4; j += 1) for (let i = 0; i < 3 - (j > 2 ? 1 : 0); i += 1) set(hx - 2 + i, hy - 4 + j); }); }
    else if (b.ear === 'horn') piece('#e3e6de', (set) => { for (let j = 0; j < 4; j += 1) { set(hx - 1 - (j > 2 ? 1 : 0), hy - b.head - j); set(hx + 1.6 + (j > 2 ? 1 : 0), hy - b.head - j); } });
    else piece(b.dark, (set) => { for (let j = 0; j < 4; j += 1) for (let i = 0; i <= j / 2; i += 1) set(hx - 2 + i, hy - 6 + j); });
    if (at.jaw) piece('#5a2f28', (set) => { for (let i = 0; i < 3; i += 1) set(hx + b.head + i, hy + 3); });
    piece(b.eye ?? LINE, (set) => { set(hx + 1.4, hy - 1); });
    const out = [];
    for (const [x, y, color] of cells.values()) {
      out.push([x, y, flash ? '#f3f1e4' : color]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cells.has(`${x + dx},${y + dy}`)) out.unshift([x + dx, y + dy, LINE]);
    }
    return { pixels: out, top: Math.min(...out.map(([, y]) => y)) };
  };
}
