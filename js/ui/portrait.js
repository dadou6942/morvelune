// A small pixel portrait for anyone, drawn from who they are: people, gender, age,
// and a number made from their name, so that a face never changes.

import { h } from './dom.js';

const SIDE = 20;
const WALL = ['#2c3c49', '#33444f'];
const NIGHT = '#1f2a33';
const DUST = [230, 231, 220];
const GOLD = '#e3bd70';
const SKIN = {
  human: ['#dfc2a6', '#d0a98c', '#b98a6a', '#8f6448'],
  elf: ['#e2cfc0', '#cbb9b4', '#d8c2a4', '#b9a59a'],
  dwarf: ['#cfa78a', '#bd8f70', '#d9b198', '#a67a5c'],
  orc: ['#8fa083', '#7b8f7c', '#9aa379', '#6f8272'],
};
const HAIR = {
  human: ['#7a4a36', '#3d2f2c', '#a86a42', '#c69a5a'],
  elf: ['#cdbb94', '#8b6f55', '#5d5563', '#b7a7a0'],
  dwarf: ['#b06a3c', '#7d4326', '#5a4238', '#c08a4a'],
  orc: ['#2c2f33', '#453a35', '#54463a', '#33403c'],
};
const CLOTH = ['#5b6a74', '#6b5a48', '#4e6a63', '#8a5a52', '#6a5a78', '#46586b'];
const GREY = '#9aa3a5';

const toRgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const mix = (hex, other, share) => `rgb(${toRgb(hex).map((value, i) => Math.round(value + (other[i] - value) * share)).join(' ')})`;

function numberFrom(text) {
  let number = 7;
  for (const letter of text) number = (Math.imul(number, 31) + letter.codePointAt(0)) >>> 0;
  return number;
}

function grave(box) {
  box(0, 0, 19, 19, WALL[0]);
  box(0, 16, 19, 19, NIGHT);
  box(6, 5, 13, 16, '#8a969b');
  box(7, 4, 12, 4, '#8a969b');
  box(6, 5, 7, 16, '#6d7a81');
  box(9, 7, 10, 12, NIGHT);
  box(8, 8, 11, 9, NIGHT);
  box(3, 16, 16, 16, '#bcc3bc');
}

function draw(box, { name, race, gender, age, pallor = 0 }) {
  const seed = numberFrom(name.split(' ')[0]);
  const of = (list, shift) => list[(seed >>> shift) % list.length];
  const white = Math.min(0.75, pallor / 125);
  const skin = mix(of(SKIN[race], 0), DUST, white);
  const shade = mix(of(SKIN[race], 0), [40, 34, 40], 0.32 * (1 - white));
  const hairColour = mix(age >= 60 ? GREY : age >= 45 && seed % 3 ? '#7d7672' : of(HAIR[race], 3), DUST, white);
  const cloth = of(CLOTH, 6);
  const woman = gender === 'female';
  const baby = age < 3;
  const child = age < 14;
  const grownMan = !woman && age >= 18;
  const beard = grownMan && (race === 'dwarf' || seed % 5 < 2);
  const wide = race === 'dwarf' || (race === 'orc' && !child);

  box(0, 0, 19, 19, WALL[0]);
  for (let y = 9; y < SIDE; y += 1) for (let x = y % 2; x < SIDE; x += 2) box(x, y, x, y, WALL[1]);

  const top = child ? 7 : 5;
  const chin = child ? 15 : 14;
  const left = wide ? 4 : 5;
  const right = SIDE - 1 - left;
  if (baby) {
    box(3, 5, 16, 19, cloth);
    box(4, 4, 15, 4, cloth);
  } else {
    if (woman && seed % 4 !== 3) box(left - 1, top - 1, right + 1, chin + (seed % 4 ? 2 : 0), hairColour);
    box(child ? 5 : 2, chin + 3, child ? 14 : 17, 19, cloth);
    box(child ? 6 : 3, chin + 2, child ? 13 : 16, chin + 2, cloth);
    box(8, chin, 11, chin + 2, shade);
  }
  if (race === 'elf' && !baby) {
    box(left - 2, top + 3, left - 1, top + 4, shade);
    box(right + 1, top + 3, right + 2, top + 4, skin);
    box(left - 3, top + 2, left - 3, top + 2, shade);
    box(right + 3, top + 2, right + 3, top + 2, skin);
  }
  box(left, top, right, chin - 1, skin);
  box(left + 1, chin, right - 1, chin, skin);
  box(left, top, left + 1, chin - 1, shade);

  const bald = grownMan && age >= 40 && seed % 4 === 1;
  if (baby) box(8, top, 11, top, hairColour);
  else if (bald) {
    box(left - 1, top + 1, left, top + 4, hairColour);
    box(right, top + 1, right + 1, top + 4, hairColour);
    box(left + 1, top - 1, right - 1, top - 1, skin);
  } else {
    box(left, top - 3, right, top, hairColour);
    box(left + 1, top - 4, right - 1, top - 4, hairColour);
    box(left - 1, top - 2, left, top + 3, hairColour);
    box(right, top - 2, right + 1, top + 3, hairColour);
    if (seed % 2) box(right - 4, top + 1, right - 1, top + 1, hairColour);
    else box(left + 1, top + 1, left + 4, top + 1, hairColour);
    if (woman && seed % 4 === 2) { // braids
      box(left - 2, top + 4, left - 1, chin + 4, hairColour);
      box(right + 1, top + 4, right + 2, chin + 4, hairColour);
      box(left - 2, chin + 2, left - 1, chin + 2, GOLD);
      box(right + 1, chin + 2, right + 2, chin + 2, GOLD);
    }
  }

  const eyes = top + 4;
  box(left + 2, eyes, left + 3, eyes, '#e6e7dc');
  box(right - 3, eyes, right - 2, eyes, '#e6e7dc');
  box(left + 3, eyes, left + 3, eyes, white > 0.55 ? '#aebabe' : NIGHT);
  box(right - 3, eyes, right - 3, eyes, white > 0.55 ? '#aebabe' : NIGHT);
  box(9, eyes + 1, 10, eyes + 2, shade);
  if (age >= 60) box(right - 2, eyes + 2, right - 1, eyes + 2, shade);
  if (beard) {
    box(left, eyes + 3, right, chin, hairColour);
    box(left + 1, chin + 1, right - 1, chin + (race === 'dwarf' ? 4 : 1), hairColour);
    if (race === 'dwarf') box(9, chin + 4, 10, 19, GOLD);
  }
  box(8, eyes + 4, 11, eyes + 4, beard ? NIGHT : shade);
  if (race === 'orc' && !baby) {
    box(7, eyes + 3, 7, eyes + 4, '#e6e7dc');
    box(12, eyes + 3, 12, eyes + 4, '#e6e7dc');
  }
}

export function portrait(person, className = '') {
  const canvas = h('canvas', { class: `face ${className}`, width: SIDE, height: SIDE, 'aria-hidden': 'true' });
  const pen = canvas.getContext('2d');
  const box = (x0, y0, x1, y1, colour) => {
    pen.fillStyle = colour;
    pen.fillRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  };
  if (person.state === 'dead') grave(box);
  else draw(box, person);
  return canvas;
}
