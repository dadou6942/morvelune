// Pale cards shown one after the other, each closed by its own button:
// what happened is read first, what to do next comes after.

import { h } from './dom.js';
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

// A panel over the page, closed when one is done with it. `fill` may be called again later.
export function openPanelDialog({ title, content, close = 'Fermer', onClose }) {
  const body = h('div', { class: 'pop-body' }, content);
  const dialog = h('dialog', { class: 'pop', 'aria-label': title },
    h('div', { class: 'pop-head' }, h('h2', {}, title)),
    body,
    h('button', { class: 'button is-main', type: 'button', onclick: () => dialog.close() }, close));
  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose?.();
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
  return { fill: (...parts) => body.replaceChildren(...parts.flat(Infinity).filter(Boolean)), close: () => dialog.close() };
}
