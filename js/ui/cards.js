// Pale cards shown one after the other, each closed by its own button:
// what happened is read first, what to do next comes after.

import { h } from './dom.js';
import { createFitter } from './fit.js';
import { icon } from './icons.js';

const DOUBLE_TAP_GUARD = 250;

// card: { art: icon name or element, over, title, body: [nodes], button }
export function showCards(cards) {
  if (!cards.length) return Promise.resolve();
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'card on-pale', 'aria-labelledby': 'card-title' });
    let index = 0;
    let shownAt = 0;
    const next = () => {
      if (performance.now() - shownAt < DOUBLE_TAP_GUARD) return;
      index += 1;
      if (index < cards.length) show();
      else {
        dialog.close();
        dialog.remove();
        resolve();
      }
    };
    function show() {
      const { art, over, title, body, button = 'OK' } = cards[index];
      const ok = h('button', { class: 'button is-dark', type: 'button', onclick: next }, button);
      shownAt = performance.now();
      dialog.replaceChildren(
        ...[art && h('div', { class: 'card-art' }, typeof art === 'string' ? icon(art) : art)].filter(Boolean),
        h('div', { class: 'card-body' },
          h('div', {}, over && h('p', { class: 'card-over' }, over), h('h2', { id: 'card-title' }, title)),
          body, ok));
      ok.focus({ preventScroll: true });
    }
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); next(); });
    dialog.addEventListener('keydown', (event) => { if (event.key === '1' && !event.repeat) next(); });
    document.body.append(dialog);
    dialog.showModal();
    show();
  });
}

// A panel over the page, closed when one is done with it. `aside` stands next to the title.
// `fitted` tightens it until it shows whole. `fill` may be called again with new contents.
export function openPanelDialog({ title, aside, content, close = 'Fermer', fitted = false, onClose }) {
  const heading = h('h2', {}, title);
  const side = h('div', {}, aside);
  const body = h('div', { class: 'pop-body' }, content);
  const dialog = h('dialog', { class: 'pop', 'aria-label': title },
    h('div', { class: 'pop-head' }, heading, side),
    body,
    h('button', { class: 'button is-main', type: 'button', onclick: () => dialog.close() }, close));
  const openedAt = performance.now();
  // The second half of a double tap must not choose something in what it has just opened.
  dialog.addEventListener('click', (event) => {
    if (performance.now() - openedAt < DOUBLE_TAP_GUARD) event.stopPropagation();
  }, true);
  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose?.();
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
  const fit = fitted ? createFitter(dialog, [body]) : () => {};
  fit();
  return {
    fill(next) {
      heading.replaceChildren(next.title);
      side.replaceChildren(...[next.aside].flat(Infinity).filter(Boolean));
      body.replaceChildren(...[next.content].flat(Infinity).filter(Boolean));
      fit();
    },
    close: () => dialog.close(),
  };
}
