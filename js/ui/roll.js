// The cursor that runs along the odds and stops on the number really drawn.

import { h } from './dom.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
export const movesAllowed = () => !still.matches;

export function rollBar(chance, value) {
  return h('div', { class: 'roll', role: 'img', 'aria-label': `${chance} % de chances de réussir` },
    h('div', { class: 'roll-bar', style: { '--share': `${chance}%` } }),
    h('div', { class: 'roll-mark', style: { '--at': `${value}%` } }),
    h('p', { class: 'roll-ends', 'aria-hidden': 'true' }, h('span', {}, 'Réussite'), h('span', {}, 'Échec')));
}

// Runs back and forth, slower and slower. Returns { done, finish }: a promise, and a way to end now.
export function runRoll(bar, value, duration) {
  const mark = bar.querySelector('.roll-mark');
  const travel = 200 + value;
  const place = (at) => mark.style.setProperty('--at', `${at}%`);
  let finish;
  const done = new Promise((resolve) => {
    let stopped = false;
    finish = () => {
      if (stopped) return;
      stopped = true;
      place(value);
      resolve();
    };
    const start = performance.now();
    const move = (now) => {
      if (stopped) return;
      const part = Math.min(1, Math.max(0, now - start) / duration);
      if (part === 1) {
        finish();
        return;
      }
      const run = ((1 - (1 - part) ** 3) * travel) % 200;
      place(run > 100 ? 200 - run : run);
      requestAnimationFrame(move);
    };
    requestAnimationFrame(move);
    setTimeout(finish, duration + 400); // a page in the background gets no frames
  });
  return { done, finish };
}
