// People in pixel art, drawn from who they are: a jointed body, a head, clothes,
// a weapon, held in a pose. Nothing is an image: any pose can be shown, for anyone.
// Original artwork made for this game.

import { dither } from '../pixels.js';

const LINE = '#10171d';
const DUST = [230, 231, 220];
const SKIN = {
  human: ['#d0a98c', '#dfc2a6', '#b98a6a', '#8f6448'], elf: ['#d8c6b4', '#cbb9b4', '#e2cfc0', '#b9a59a'],
  dwarf: ['#cfa78a', '#bd8f70', '#d9b198', '#a67a5c'], orc: ['#8fa083', '#7b8f7c', '#9aa379', '#6f8272'],
};
const HAIR = {
  human: ['#7a4a36', '#3d2f2c', '#a86a42', '#c69a5a'], elf: ['#cdbb94', '#8b6f55', '#5d5563', '#b7a7a0'],
  dwarf: ['#b06a3c', '#7d4326', '#5a4238', '#c08a4a'], orc: ['#2c2f33', '#453a35', '#54463a', '#33403c'],
};
const CLOTH = ['#5b6a74', '#7a6248', '#4e6a63', '#8a5a52', '#6a5a78', '#46586b'];
const STEEL = ['#61727a', '#93a0a3', '#d3d8d3'];
const TONE = { W: '#86694f', w: '#5d4836', H: '#4a392c', G: '#e3bd70', L: '#e3e6de', S: '#93a0a3', s: '#61727a', K: '#2a353e', R: '#9c4a3c', I: '#cfe4ea', i: '#9cc7d8', B: '#cbb894', f: '#f0c36a', F: '#e07a4a' };

const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
export const mix = (hex, other, share) => {
  const to = typeof other === 'string' ? rgb(other) : other;
  return `#${rgb(hex).map((v, i) => Math.round(v + (to[i] - v) * share).toString(16).padStart(2, '0')).join('')}`;
};
const tones = (hex, depth = 0.34) => [mix(hex, '#1a2028', depth), hex, mix(hex, '#ffffff', depth * 0.55)];

// ---------------------------------------------------------------- weapons: pointing right, held at `grip`

export const WEAPONS = {
  fists: null,
  knife: { grip: 1, rows: ['..G.....', 'HHGLLLL.', '..G.SS..'] },
  cudgel: { grip: 1, rows: ['.......L..L.', '......WWWWWW', 'wwWWWWWWWWWWL', '......wwwwww', '........L..'] },
  spade: { grip: 5, rows: ['w............SSS..', 'w............SSSL.', 'wWWWWWWWWWWWWSSSLL', 'w............SSSL.', 'w............sss..'] },
  spear: { grip: 8, rows: ['....................SL..', 'wwWWWWWWWWWWWWWWWWWWSLLLL', '....................sS..'] },
  axe: { grip: 2, rows: ['............S....', 'wwWWWWWWWWWWWWW..', '...........SSSS..', '..........SSSSSL.', '..........LLLLL..'] },
  scythe: { grip: 6, rows: ['wwWWWWWWWWWWWWWWWWS', '......W..........SSL', '................SSL.', '...............SSL..', '.............SSLL...', '..........LLLL......'] },
  sword: { grip: 1, rows: ['..G............', 'HHGLLLLLLLLLLL.', 'HHGSSSSSSSSSSLL', '..G............'] },
  rapier: { grip: 1, rows: ['.GG.............', 'HHGLLLLLLLLLLLLL', '.GG.............'] },
  hammer: { grip: 2, rows: ['...........SSSL', '...........SSSL', 'wwWWWWWWWWWSSSL', '...........SSSL', '...........ssss'] },
  rusty_sword: { grip: 1, rows: ['..w............', 'HHwRSRRSRRRSR..', 'HHwwwRwwwRww...', '..w............'] },
  ice_sword: { grip: 1, rows: ['..i............', 'HHiIIIIIIIIIIII', 'HHiiiiiiiiiiiI.', '..i............'] },
  cleaver: { grip: 1, rows: ['HHHSSSSL', 'HHHSSSSL', '...SSSSL'] },
  tree: { grip: 7, rows: ['..................s..s...', '....w..........s..s..s..s', '..w..w.......w..ww..ww.s.', 'HHHHHHHHHHHHHHHHHHHHHwwww', 'HHHHHHHHHHHHHHHHHHwww..s.', '..w...........w..w..ww..s', '................s..s..s..'] },
  bundle: { grip: 3, rows: ['.BBBBB..', 'BBLBBBf.', 'BBBLBBB.', '.BBBBB..'], hangs: true },
  torch: { grip: 2, rows: ['........FFf.', 'wwWWWWWWFfffF', '........FFf.'] },
  crook: { grip: 11, rows: ['................WW.', '.................WW', 'wwWWWWWWWWWWWWWWWW.'] },
  fork: { grip: 9, rows: ['................SSSS.', '................S....', 'wwWWWWWWWWWWWWWWSSSSL', '................S....', '................SSSS.'] },
  poker: { grip: 1, rows: ['...........s', 'ssssssssssss'] },
  sceptre: { grip: 4, rows: ['............LGL', 'wGGGGGGGGGGGGLL', '............LGL'] },
  stool: { grip: 1, rows: ['..WWWWWWW.', 'wwWwwwwwW.', '..W....wW.', 'wwWwwwwwW.', '..WWWWWWW.'] },
  paper: { grip: 1, rows: ['LLLLL', 'LSSSL', 'LLLLL', 'LSSLL'] },
  book: { grip: 1, rows: ['RRRRR', 'RLLLR', 'RRRRR'] },
  bread: { grip: 1, rows: ['.WWWW.', 'WBWBWB', 'wWWWWw'] },
  bottle: { grip: 1, rows: ['.sss.', 'KRRss', '.sss.'] },
  purse: { grip: 0, rows: ['.W.', 'WGW', 'WWW'], hangs: true },
  plough: { grip: 1, rows: ['wW............', '.WWW..........', '...WWWWWWWWsS.', '.......WW.sSSL', '........WWSSSL', '..........sSS.'] },
  mug: { grip: 0, rows: ['BBB', 'WWW', 'WWW'] },
  lantern: { grip: 0, rows: ['.G.', 'KKK', 'KfK', 'KfK', 'KKK'], hangs: true },
};

// ---------------------------------------------------------------- poses
// Angles in degrees. Limbs: 0 hangs down, 90 points forward. Weapon: 0 points forward, -90 up.
// `sink` is the share of the legs that no longer holds one up.

const pose = (o) => ({ lean: 3, head: 0, armF: [18, 62], armB: [4, 40], weapon: -58, legF: [16, -2], legB: [-14, -24], x: 0, y: 0, sink: 0, turn: 0, ...o });
export const POSES = {
  stand: pose({ lean: 0, armF: [4, 14], armB: [-6, 4], weapon: 62, legF: [7, 2], legB: [-7, -8] }),
  hold: pose({ lean: 0, armF: [24, 92], armB: [-6, 4], weapon: 0, legF: [7, 2], legB: [-7, -8] }),
  guard: pose({}),
  raised: pose({ lean: -7, armF: [138, 168], armB: [120, 158], weapon: -128, legF: [20, 2], legB: [-16, -26] }),
  wide: pose({ lean: -4, armF: [-40, -10], armB: [40, 80], weapon: 196, legF: [22, 0], legB: [-18, -28] }),
  rush: pose({ lean: 24, armF: [36, 84], armB: [-30, 10], weapon: -6, legF: [40, 6], legB: [-34, -58] }),
  reach: pose({ lean: 10, armF: [78, 88], armB: [70, 92], weapon: 30, legF: [24, 0], legB: [-20, -32] }),
  rest: pose({ lean: 34, head: 12, armF: [22, 12], armB: [26, 18], weapon: 80, legF: [18, -6], legB: [-4, -22], y: 1 }),
  point: pose({ lean: -3, head: -10, armF: [96, 98], armB: [0, 30], weapon: 60, legF: [14, 0], legB: [-10, -16] }),
  throwing: pose({ lean: -10, armF: [150, 176], armB: [70, 90], weapon: 0, legF: [30, 6], legB: [-20, -30] }),
  stomp: pose({ lean: -8, armF: [50, 90], armB: [-40, -10], legF: [78, 4], legB: [-6, -12] }),
  breathe: pose({ lean: -12, head: -8, armF: [60, 110], armB: [-60, -90], legF: [14, 0], legB: [-14, -20] }),
  stuck: pose({ lean: 30, head: 14, armF: [34, 30], armB: [40, 36], weapon: 62, legF: [30, 0], legB: [-20, -34] }),
  bear: pose({ lean: 0, armF: [20, 80], armB: [-6, 4], weapon: -90, legF: [7, 2], legB: [-7, -8] }),
  sit: pose({ lean: 4, head: 4, armF: [22, 72], armB: [14, 60], weapon: 0, legF: [84, 2], legB: [70, -6], y: 4 }),
  weary: pose({ lean: 14, head: 14, armF: [8, 12], armB: [0, 8], weapon: 74, legF: [10, 0], legB: [-8, -14] }),
  cheer: pose({ lean: -4, head: -8, armF: [150, 168], armB: [140, 160], weapon: -90, legF: [10, 2], legB: [-9, -12] }),
  hands: pose({ lean: -4, head: -6, armF: [70, 150], armB: [60, 140], weapon: 40, legF: [10, 2], legB: [-9, -12] }),
  cradle: pose({ lean: 2, head: 14, armF: [22, 98], armB: [26, 92], weapon: 0, legF: [5, 2], legB: [-5, -6] }),
  strike: pose({ lean: 22, armF: [86, 84], armB: [40, 70], weapon: 14, legF: [42, 4], legB: [-36, -46], x: 9 }),
  thrust: pose({ lean: 20, armF: [92, 90], armB: [-30, 0], weapon: 0, legF: [46, 4], legB: [-38, -46], x: 10 }),
  sweep: pose({ lean: 26, armF: [60, 50], armB: [50, 40], weapon: 42, legF: [38, 4], legB: [-30, -42], x: 8 }),
  parry: pose({ lean: -5, armF: [66, 128], armB: [44, 110], weapon: -100, legF: [22, 2], legB: [-22, -30], x: -2 }),
  dodge: pose({ lean: -22, armF: [10, 70], armB: [-20, 20], weapon: -40, legF: [30, 10], legB: [-6, -40], x: -6 }),
  hurt: pose({ lean: -20, head: -16, armF: [-10, 26], armB: [30, 60], weapon: 30, legF: [22, 14], legB: [-10, -28], x: -5 }),
  kneel: pose({ lean: 16, head: 18, armF: [6, 10], armB: [0, 8], weapon: 70, legF: [74, -6], legB: [-6, -84], y: 5 }),
  fall: pose({ lean: 0, head: 0, armF: [10, 30], armB: [-10, 6], weapon: 50, legF: [6, 2], legB: [-8, -10], turn: -88, y: 1 }),
  // threats
  aim: pose({ lean: -4, armF: [84, 90], armB: [-30, 0], weapon: -4, legF: [26, 2], legB: [-22, -30] }),
  open: pose({ lean: 4, armF: [104, 118], armB: [-74, -104], legF: [18, 0], legB: [-16, -26] }),
  low: pose({ lean: 48, head: -14, armF: [34, 60], armB: [24, 50], weapon: 24, legF: [58, -24], legB: [6, -62], y: 2 }),
  claws: pose({ lean: 20, armF: [84, 106], armB: [72, 100], weapon: 0, legF: [40, 6], legB: [-34, -58] }),
  boxer: pose({ lean: 4, armF: [52, 128], armB: [38, 118], legF: [18, -2], legB: [-16, -26] }),
  shove: pose({ lean: 14, armF: [-26, 10], armB: [62, 94], weapon: 56, legF: [32, 2], legB: [-26, -40] }),
  scoop: pose({ lean: 26, armF: [30, 60], armB: [44, 72], weapon: 30, legF: [34, -4], legB: [-14, -36] }),
  push: pose({ lean: 28, armF: [36, 66], armB: [30, 60], weapon: 14, legF: [30, 0], legB: [-34, -52] }),
  // moments when nothing threatens
  inspect: pose({ lean: 4, head: 18, armF: [26, 100], armB: [16, 88], weapon: 0, legF: [7, 2], legB: [-7, -8] }),
  lookup: pose({ lean: -7, head: -22, armF: [20, 80], armB: [-6, 4], weapon: -90, legF: [7, 2], legB: [-7, -8] }),
  present: pose({ lean: -4, head: -10, armF: [70, 122], armB: [66, 118], weapon: 0, legF: [5, 2], legB: [-5, -6] }),
  together: pose({ lean: 2, head: 4, armF: [58, 82], armB: [-6, 4], weapon: 62, legF: [7, 2], legB: [-7, -8] }),
  // blows, at the moment they land
  grab: pose({ lean: 20, armF: [84, 92], armB: [76, 98], weapon: 20, legF: [40, 4], legB: [-32, -44], x: 8 }),
  bash: pose({ lean: 30, armF: [16, 60], armB: [40, 80], weapon: 40, legF: [44, 4], legB: [-38, -52], x: 10 }),
  // defeats
  beg: pose({ lean: 4, head: 12, armF: [116, 236], armB: [104, 224], legF: [74, -6], legB: [-6, -84], y: 5 }),
  ground: pose({ lean: -6, head: 14, armF: [10, 26], armB: [-24, -12], weapon: 84, legF: [84, 80], legB: [76, 84], sink: 0.8 }),
  slump: pose({ lean: 46, head: 26, armF: [40, 70], armB: [34, 60], weapon: 60, legF: [84, 2], legB: [70, -6], y: 4 }),
  prone: pose({ lean: 0, head: 0, armF: [150, 170], armB: [130, 160], weapon: 0, legF: [4, 2], legB: [-6, -8], turn: 88, y: 1 }),
  walkA: pose({ lean: 5, armF: [-14, 6], armB: [18, 34], weapon: 76, legF: [22, 6], legB: [-16, -34] }),
  walkB: pose({ lean: 5, armF: [4, 16], armB: [0, 12], weapon: 72, legF: [2, -4], legB: [6, -26] }),
  walkC: pose({ lean: 5, armF: [18, 32], armB: [-14, 6], weapon: 68, legF: [-16, -34], legB: [22, 6] }),
  walkD: pose({ lean: 5, armF: [2, 14], armB: [6, 18], weapon: 72, legF: [6, -26], legB: [2, -4] }),
};
const lerp = (a, b, t) => a + (b - a) * t;
export function between(a, b, t) {
  const out = {};
  for (const key of Object.keys(a)) out[key] = Array.isArray(a[key]) ? a[key].map((v, i) => lerp(v, b[key][i], t)) : lerp(a[key], b[key], t);
  return out;
}

// ---------------------------------------------------------------- the sheet a figure is drawn on

const SIDE = 112;
const OX = 56;
const OY = 92; // the ground
class Sheet {
  constructor(mirror) {
    this.cells = new Array(SIDE * SIDE).fill(null);
    this.mirror = mirror;
  }
  // paint(set) marks the pixels of one piece; its edges are lit from the upper right, like the moon.
  piece(shades, paint, pattern) {
    const mask = new Uint8Array(SIDE * SIDE);
    const cells = [];
    paint((x, y) => {
      let px = Math.round(x) + OX;
      const py = Math.round(y) + OY;
      if (this.mirror) px = 2 * OX - px;
      if (px < 1 || py < 1 || px >= SIDE - 1 || py >= SIDE - 1 || mask[py * SIDE + px]) return;
      mask[py * SIDE + px] = 1;
      cells.push([px, py]);
    });
    for (const [x, y] of cells) {
      const at = y * SIDE + x;
      let shade = 1;
      if (!mask[at - 1] || !mask[at + SIDE]) shade = 0;
      if (!mask[at + 1] || !mask[at - SIDE]) shade = mask[at - 1] || mask[at + 1] ? 2 : 1;
      let color = typeof shades === 'string' ? shades : shades[shade];
      if (pattern) color = pattern(this.mirror ? 2 * OX - x - OX : x - OX, y - OY, color, shade) ?? color;
      if (color !== 'none') this.cells[at] = color;
    }
  }
  dot(x, y, color) { this.piece(color, (set) => set(x, y)); }
}

const rad = (deg) => (deg * Math.PI) / 180;
const along = ([x, y], angle, length) => [x + Math.sin(rad(angle)) * length, y + Math.cos(rad(angle)) * length];
function stroke(set, [x0, y0], [x1, y1], thick) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
  const low = -Math.floor((thick - 1) / 2);
  for (let i = 0; i <= steps; i += 1) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    for (let dx = 0; dx < thick; dx += 1) for (let dy = 0; dy < thick; dy += 1) {
      if (thick > 3 && (dx === 0 || dx === thick - 1) && (dy === 0 || dy === thick - 1)) continue;
      set(x + low + dx, y + low + dy);
    }
  }
}
// A shape with four corners: two at the top, two at the bottom. Drawn by half pixels,
// or those who lean would have holes.
function quad(set, topL, topR, botL, botR) {
  const rows = 2 * Math.max(1, Math.round(Math.max(botL[1] - topL[1], botR[1] - topR[1])));
  for (let i = 0; i <= rows; i += 1) {
    const t = i / rows;
    const a = lerp(topL[0], botL[0], t);
    const b = lerp(topR[0], botR[0], t);
    const y = lerp(topL[1], botL[1], t);
    const y2 = lerp(topR[1], botR[1], t);
    const wide = Math.max(1, Math.round(b - a));
    for (let j = 0; j <= wide; j += 0.5) set(a + j, lerp(y, y2, j / wide));
  }
}

function drawTool(sheet, name, [hx, hy], angle) {
  const tool = WEAPONS[name];
  if (!tool) return;
  const { rows, grip } = tool;
  const middle = tool.hangs ? 0 : Math.floor(rows.length / 2) - (['axe', 'scythe'].includes(name) ? (name === 'axe' ? 1 : 3) : 0);
  const turn = rad(tool.hangs ? 0 : angle);
  const reach = 30;
  for (let y = -reach; y <= reach; y += 1) {
    for (let x = -reach; x <= reach; x += 1) {
      const u = Math.round(x * Math.cos(turn) + y * Math.sin(turn)) + (tool.hangs ? 1 : grip);
      const v = Math.round(-x * Math.sin(turn) + y * Math.cos(turn)) + middle;
      const key = rows[v]?.[u];
      if (key && key !== '.') sheet.dot(hx + x, hy + y, TONE[key]);
    }
  }
}

// ---------------------------------------------------------------- who

const BUILD = {
  human: { leg: 11, torso: 10, wide: 6, limb: 3, arm: 5.5, head: 7 },
  elf: { leg: 12.5, torso: 10.5, wide: 5, limb: 2, arm: 6, head: 7 },
  dwarf: { leg: 6.5, torso: 9, wide: 9, limb: 3, arm: 4.5, head: 8 },
  orc: { leg: 10.5, torso: 11.5, wide: 9, limb: 4, arm: 6.5, head: 8 },
  king: { leg: 13, torso: 15, wide: 10, limb: 4, arm: 8, head: 9 },
  ogre: { leg: 12, torso: 14, wide: 13, limb: 5, arm: 8, head: 9 },
  giant: { leg: 15, torso: 17, wide: 17, limb: 7, arm: 10, head: 11 },
};
const ARMOUR = {
  padded: { color: '#a08c6c', pattern: (x, y, c) => ((x + y) % 4 === 0 || (x - y + 40) % 4 === 0 ? mix(c, '#4a392c', 0.35) : c) },
  leather: { color: '#5c4034', pattern: (x, y, c) => (y % 5 === 0 ? (x % 2 ? '#a08c6c' : mix(c, '#2a1c14', 0.4)) : c), pads: '#77543f' },
  mail: { color: '#7f8c90', pattern: (x, y, c) => ((x + y) % 2 ? mix(c, '#2a353e', 0.45) : c), hood: true },
  old_mail: { color: '#8a7462', pattern: (x, y, c) => ((x + y) % 2 ? mix(c, '#3b2a22', 0.5) : c) },
  plate: { color: '#a9b4b4', pads: '#c2cbca', legs: true, helm: true },
  frozen: { color: '#8fb6c6', pads: '#cfe4ea', legs: true, helm: true },
};
// How a weapon is carried when nobody has to be hit: blades at the belt, the rest on the back.
const AT_BELT = ['knife', 'sword', 'rapier', 'rusty_sword', 'ice_sword', 'cleaver'];
const numberFrom = (text) => [...text].reduce((n, letter) => (Math.imul(n, 31) + letter.codePointAt(0)) >>> 0, 7);

// { name, race, gender, age, pallor, armour, weapon, dead, look } -> a function that draws one pose.
const light = (color) => [1, 3, 5].reduce((sum, at, i) => sum + parseInt(color.slice(at, at + 2), 16) * [0.3, 0.59, 0.11][i], 0);
export function makeFigure(who) {
  const { name = 'Aldric', race = 'human', gender = 'male', age = 30, pallor = 0, dead = false, look = {} } = who;
  const seed = numberFrom(name.split(' ')[0]);
  const of = (list, shift) => list[(seed >>> shift) % list.length];
  const white = dead ? 0.55 : Math.min(0.7, pallor / 130);
  const base = BUILD[look.build ?? race];
  const grown = age < 14 ? 0.52 + (Math.max(4, age) / 14) * 0.34 : age >= 60 ? 0.95 : 1;
  const body = Object.fromEntries(Object.entries(base).map(([key, v]) => [key, key === 'head' ? (age < 14 ? 6 : v) : key === 'limb' ? (grown < 0.8 ? 2 : v) : v * grown]));
  const skin = tones(mix(look.skin ?? of(SKIN[race], 0), dead ? '#8fa19c' : DUST, white));
  // Hair too close to the skin would hide the face: the next shade is taken instead.
  const face = light(skin[1]);
  const locks = HAIR[race].map((_, i) => HAIR[race][((seed >>> 3) + i) % HAIR[race].length]);
  const young = locks.find((color) => Math.abs(light(color) - face) > 48) ?? locks[0];
  const hairColor = mix(look.hair ?? (age >= 60 ? '#9aa3a5' : age >= 45 && seed % 3 ? '#7d7672' : young), DUST, white * 0.7);
  const hair = tones(hairColor);
  const plate = ARMOUR[who.armour];
  const cloth = tones(look.cloth ?? of(CLOTH, 6));
  const chest = plate ? tones(plate.color) : cloth;
  const trousers = tones(plate?.legs ? plate.color : look.trousers ?? '#3f4a52');
  const boots = tones(look.boots ?? (plate?.legs ? '#7f8c90' : '#4a392c'));
  const woman = gender === 'female';
  const stoop = age >= 60 ? 12 : race === 'orc' ? 6 : 0;
  // Holes in the clothes of the dead.
  const torn = dead ? (x, y, c, shade) => (dither(x * 3 + seed, y * 5) < 0.1 ? skin[0] : dither(x + 1, y * 3) < 0.07 ? '#2a3238' : null) : null;
  const powder = look.dusty ? (x, y, c) => (dither(x * 5 + 1, y * 3) < 0.3 ? mix(c, '#ffffff', 0.25) : dither(x, y * 7) < 0.18 ? mix(c, '#33444f', 0.4) : null) : null;

  return function draw(at, { mirror = false, weapon = who.weapon ?? 'fists', flash = false, breath = 0, slung = false } = {}) {
    const sheet = new Sheet(mirror);
    const lean = at.lean + stoop;
    const hip = [at.x, -body.leg * (1 - at.sink) + at.y];
    const up = (length, side = 0) => [hip[0] + Math.sin(rad(lean)) * length + Math.cos(rad(lean)) * side, hip[1] - Math.cos(rad(lean)) * length + Math.sin(rad(lean)) * side];
    const half = body.wide / 2;
    const thick = Math.round(body.limb);
    const arm = ([a, b], side, back) => {
      const shoulder = up(body.torso - 1.5 - breath, side);
      const elbow = along(shoulder, a + (stoop && 6), body.arm);
      const hand = along(elbow, b + (stoop && 6), body.arm * 0.92);
      const sleeve = back ? chest.map((c) => mix(c, '#141b22', 0.3)) : chest;
      const width = Math.max(2, thick - (thick > 2 ? 1 : 0));
      return {
        hand,
        paint() {
          sheet.piece(sleeve, (set) => { stroke(set, shoulder, elbow, width); stroke(set, elbow, along(elbow, b, body.arm * 0.6), width); }, powder ?? torn ?? plate?.pattern);
          sheet.piece(back ? skin.map((c) => mix(c, '#141b22', 0.25)) : skin, (set) => stroke(set, along(elbow, b, body.arm * 0.72), hand, width), powder);
          if (plate?.pads && !back) sheet.piece(tones(plate.pads), (set) => { for (let i = -2; i <= 2; i += 1) for (let j = -2; j <= 1; j += 1) if (Math.abs(i) + Math.abs(j) < 4) set(shoulder[0] + i, shoulder[1] + j); });
        },
      };
    };
    const leg = ([a, b], side, back) => {
      const top = [hip[0] + side, hip[1]];
      const knee = along(top, a, body.leg / 2);
      const heel = along(knee, b, body.leg / 2 - 1);
      const dim = (list) => (back ? list.map((c) => mix(c, '#141b22', 0.32)) : list);
      sheet.piece(dim(trousers), (set) => { stroke(set, top, knee, thick); stroke(set, knee, heel, thick); }, powder ?? torn);
      const boot = Math.max(2, Math.round(body.leg * 0.3));
      sheet.piece(dim(boots), (set) => {
        stroke(set, along(knee, b, body.leg / 2 - boot), heel, thick);
        for (let i = 0; i < thick + Math.ceil(thick / 3); i += 1) set(heel[0] - Math.floor((thick - 1) / 2) + i, heel[1] + Math.ceil(thick / 2));
      }, powder);
    };

    const front = arm(at.armF, half * 0.55, false);
    const behind = arm(at.armB, -half * 0.55, true);
    if (look.cloak) {
      sheet.piece(tones(look.cloak), (set) => quad(set, up(body.torso, -half - 1), up(body.torso, half * 0.4), [hip[0] - half - 4 - lean * 0.14, -4], [hip[0] + 1, -4]), dead ? (x, y) => (y > -9 && dither(x * 3, 1) < (y + 9) / 6 ? 'none' : null) : null);
    }
    if (slung && weapon !== 'fists') drawTool(sheet, weapon, AT_BELT.includes(weapon) ? up(1.5, -half * 0.4) : up(body.torso * 0.3, -half - 0.5), AT_BELT.includes(weapon) ? 146 : -106);
    behind.paint();
    if (look.shield) shield(sheet, behind.hand);
    leg(at.legB, -half * 0.35, true);
    leg(at.legF, half * 0.35, false);

    // The coat falls below the belt.
    const hem = look.long ? body.leg * 0.72 : body.leg * (woman ? 0.5 : 0.3);
    sheet.piece(chest, (set) => {
      quad(set, up(body.torso, -half), up(body.torso, half), up(0, -half + 0.5), up(0, half - 0.5));
      if (!plate?.legs) quad(set, [hip[0] - half + 0.5, hip[1]], [hip[0] + half - 0.5, hip[1]], [hip[0] - half - (woman ? 1.4 : 0.4) + at.legB[0] * 0.03, hip[1] + hem], [hip[0] + half + (woman ? 1.2 : 0.4) + at.legF[0] * 0.04, hip[1] + hem]);
    }, powder ?? torn ?? plate?.pattern);
    if (look.apron) sheet.piece(tones(look.apron), (set) => quad(set, up(body.torso - 3, 0), up(body.torso - 3, half), [hip[0], hip[1] + hem + 1], [hip[0] + half + 1, hip[1] + hem + 1]));
    if (!look.dusty) {
      sheet.piece('#2f2620', (set) => stroke(set, up(0.4, -half + 0.5), up(0.4, half - 0.5), 1));
      if (!dead) sheet.dot(...up(0.4, half * 0.35), TONE.G);
    }
    if (look.ribs) for (const i of [2, 4]) sheet.piece('#c9cfc4', (set) => stroke(set, up(body.torso - 1 - i, 0), up(body.torso - 1 - i, half - 1), 1));
    if (look.arrow) sheet.piece(TONE.W, (set) => stroke(set, up(4, 1), up(6, half + 6), 1));

    head(sheet, up(body.torso + 0.5, 0.6 + (stoop ? 1.5 : 0)), at.head);
    if (weapon !== 'fists' && !slung) drawTool(sheet, weapon, front.hand, at.weapon);
    front.paint();
    return finish(sheet, at.turn, flash);
  };

  function shield(sheet, [x, y]) {
    sheet.piece(tones(look.shield), (set) => { for (let j = -6; j <= 6; j += 1) for (let i = -4; i <= 4; i += 1) if (j < 1 || Math.abs(i) < 5 - j * 0.7) set(x + i + 1, y + j); }, (i, j, c) => (Math.round(i) === Math.round(x + 1) || Math.round(j) === Math.round(y - 2) ? '#e3e6de' : c));
  }

  function head(sheet, [nx, ny], tilt) {
    const size = body.head;
    const x0 = Math.round(nx - size / 2 + tilt * 0.06);
    const y0 = Math.round(ny - size + Math.abs(tilt) * 0.03);
    const box = (set, a, b, c, d, cut = false) => {
      for (let y = b; y <= d; y += 1) for (let x = a; x <= c; x += 1) if (!cut || !((x === a || x === c) && (y === b || y === d))) set(x0 + x, y0 + y);
    };
    const last = size - 1;
    const helm = look.helm ?? (plate?.helm ? 'plate' : null);
    const metal = who.armour === 'frozen' ? '#9cc7d8' : '#a9b4b4';
    const beard = look.beard ?? (!woman && age >= 18 && (race === 'dwarf' || seed % 5 < 2));
    const child = age < 14;
    if (look.dusty) {
      sheet.piece(skin, (set) => box(set, 0, 0, last, last, true), powder);
      sheet.piece('#54636d', (set) => { box(set, 4, 3, last, 3); box(set, 2, 7, 4, 9); });
      sheet.piece('#10171d', (set) => { box(set, 4, 4, 5, 5); box(set, 8, 4, 9, 5); box(set, 5, 8, last - 1, 8); });
      sheet.dot(x0 + 5, y0 + 4, '#cfe4ea'); sheet.dot(x0 + 9, y0 + 4, '#cfe4ea');
      sheet.piece('#93a0a3', (set) => { set(x0 + 1, y0 + 2); set(x0 + 2, y0 + 3); set(x0 + 2, y0 + 4); set(x0 + 7, y0 + 1); set(x0 + 6, y0 + 2); });
      return;
    }
    if ((woman && !look.short) || look.longHair) sheet.piece(hair, (set) => box(set, -1, 1, 2, size + (child ? 0 : 3)));
    sheet.piece(mix(chest[0], '#10171d', 0.45), (set) => box(set, 1, size, last - 1, size + 1));
    sheet.piece(skin, (set) => { box(set, 1, 1, last, last, true); box(set, 2, last, last - 1, size); });
    if (race === 'orc') sheet.dot(x0 + last + 1, y0 + size - 3, skin[1]);
    const bald = look.bald ?? (!woman && age >= 40 && seed % 4 === 1);
    if (!bald) sheet.piece(hair, (set) => { box(set, 1, 0, last - 1, 1); box(set, 0, 1, 1, race === 'elf' ? 2 : Math.min(4, last - 2)); if (seed % 2) box(set, last - 1, 1, last, 1); });
    else sheet.piece(hair, (set) => box(set, 0, 2, 1, 4));
    if (race === 'elf') for (const [dx, dy, c] of [[2, 4, 1], [1, 4, 1], [1, 3, 2], [0, 3, 1], [-1, 2, 1], [-2, 1, 0], [0, 4, 0]]) sheet.dot(x0 + dx, y0 + dy, skin[c]);
    const eye = 3;
    sheet.dot(x0 + last - 1, y0 + eye, dead ? '#f3efcf' : LINE);
    sheet.dot(x0 + last - 3, y0 + eye, dead ? '#f3efcf' : LINE);
    if (dead) { sheet.dot(x0 + last - 1, y0 + eye + 1, skin[0]); sheet.dot(x0 + last - 3, y0 + eye + 1, skin[0]); }
    if (beard) sheet.piece(hair, (set) => { box(set, race === 'dwarf' ? 1 : 2, last - 1, last, size + (race === 'dwarf' ? 5 : 1)); if (race === 'dwarf') box(set, 2, size + 6, last - 2, size + 7); });
    else sheet.dot(x0 + last - 1, y0 + last - 1, skin[0]);
    if (race === 'dwarf' && beard) sheet.piece(TONE.G, (set) => box(set, 3, size + 4, 4, size + 4));
    if (race === 'orc') { sheet.dot(x0 + last - 3, y0 + last - 1, '#f0efe2'); sheet.dot(x0 + last, y0 + last - 1, '#f0efe2'); }
    if (helm === 'plate') {
      sheet.piece(tones(metal), (set) => { box(set, 0, -1, last, 2, true); box(set, 0, 1, 1, last); box(set, last - 1, last - 2, last, last); });
      if (look.plume !== null) sheet.piece(look.plume ?? '#8a4a44', (set) => box(set, 1, -3, 3, -2));
    }
    if (plate?.hood && !helm) sheet.piece(tones('#7f8c90'), (set) => { box(set, 0, -1, last - 1, 1, true); box(set, 0, 0, 1, size); }, plate.pattern);
    if (helm === 'hood') sheet.piece(tones(look.hood), (set) => { box(set, 0, -1, last, 1, true); box(set, -1, 0, 1, size); box(set, 0, size - 1, 2, size + 1); });
    if (helm === 'hat') sheet.piece(tones(look.hood ?? '#3f4a52'), (set) => { box(set, -1, 1, last + 2, 1); box(set, 1, -1, last - 1, 0); });
    if (helm === 'kettle') sheet.piece(tones('#8a969b'), (set) => { box(set, 1, -2, last - 1, 0, true); box(set, -1, 1, last + 1, 1); });
    if (helm === 'topper') { sheet.piece(tones(look.hood ?? '#2a353e'), (set) => { box(set, -1, 1, last + 2, 1); box(set, 1, -4, last - 1, 0); }); sheet.piece('#8a4a44', (set) => box(set, 1, 0, last - 1, 0)); }
    if (helm === 'feather') { sheet.piece(tones(look.hood ?? '#2a353e'), (set) => { box(set, -2, 1, last + 2, 1); box(set, 0, -1, last - 1, 0); }); sheet.piece('#e3e6de', (set) => { for (let i = 0; i < 6; i += 1) set(x0 - i, y0 - 2 - (i < 4 ? i : 3)); }); }
    if (helm === 'crown') sheet.piece(tones(TONE.G), (set) => { box(set, 0, -1, last, 0); for (let i = 0; i <= last; i += 2) set(x0 + i, y0 - 2); });
    if (helm === 'veil') sheet.piece(tones('#e3e6de'), (set) => { box(set, 0, -1, last - 1, 0, true); box(set, -2, 0, 0, size + 6); });
    if (helm === 'sack') sheet.piece(tones('#4a4038'), (set) => { box(set, 0, 0, last, last, true); box(set, 1, -1, last - 2, -1); });
    if (helm === 'sack') { sheet.dot(x0 + last - 1, y0 + eye, '#f3efcf'); sheet.dot(x0 + last - 3, y0 + eye, '#f3efcf'); }
  }
}

// Outline, then a turn around the feet for those who fall.
function finish(sheet, turn, flash) {
  let { cells } = sheet;
  if (turn) {
    const angle = rad(sheet.mirror ? -turn : turn);
    const turned = new Array(cells.length).fill(null);
    for (let y = 0; y < SIDE; y += 1) for (let x = 0; x < SIDE; x += 1) {
      const dx = x - OX;
      const dy = y - (OY - 3);
      const sx = Math.round(dx * Math.cos(angle) + dy * Math.sin(angle)) + OX;
      const sy = Math.round(-dx * Math.sin(angle) + dy * Math.cos(angle)) + OY - 3;
      if (sx >= 0 && sy >= 0 && sx < SIDE && sy < SIDE) turned[y * SIDE + x] = cells[sy * SIDE + sx];
    }
    cells = turned;
  }
  const out = [];
  let top = SIDE;
  for (let y = 1; y < SIDE - 1; y += 1) for (let x = 1; x < SIDE - 1; x += 1) {
    const at = y * SIDE + x;
    if (cells[at]) { out.push([x - OX, y - OY, flash ? '#f3f1e4' : cells[at]]); top = Math.min(top, y); }
    else if (cells[at - 1] || cells[at + 1] || cells[at - SIDE] || cells[at + SIDE]) out.push([x - OX, y - OY, LINE]);
  }
  return { pixels: out, top: top - OY };
}

export function paintFigure(ctx, { pixels }, x, y, { fade = 0 } = {}) {
  for (const [dx, dy, color] of pixels) {
    if (fade && dither(dx + 7, dy * 3) < fade) continue;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x) + dx, Math.round(y) + dy, 1, 1);
  }
}
