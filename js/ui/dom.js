import { typeset } from '../engine/text.js';
import { icon } from './icons.js';

// Builds an element. Text always goes through text nodes, never through HTML,
// so names and imported saves cannot inject markup.
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') element.className = value;
    else if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
    else if (key === 'style') for (const [name, v] of Object.entries(value)) element.style.setProperty(name, v);
    else element.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    element.append(child instanceof Node ? child : document.createTextNode(typeset(String(child))));
  }
  return element;
}

export function signed(value) {
  return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0';
}

// "Or −6", with its icon, coloured by whether it is good news.
// `notes` are what happens to relatives, already in words.
export function changeList(content, changes, { empty = 'aucun effet', notes = [] } = {}) {
  if (!changes.length && !notes.length) return h('span', { class: 'changes' }, h('span', { class: 'change' }, empty));
  return h('span', { class: 'changes' }, changes.map(({ stat, delta }) => {
    const info = content.stats.find((item) => item.id === stat);
    const good = (delta > 0) === (info.good === 'up');
    return h('span', { class: `change ${good ? 'is-good' : 'is-bad'}`, title: info.name },
      icon(info.icon), h('span', { class: 'change-name' }, info.short ?? info.name), ' ', h('b', {}, signed(delta)), ' ');
  }), notes.map(({ text, delta, good }) =>
    h('span', { class: `change is-note ${good ? 'is-good' : 'is-bad'}` }, text, delta !== null && ['\u00a0', h('b', {}, signed(delta))], ' ')));
}

// A row of small blocks, filled up to `value`.
export function blocks(value, max = 100, className = '') {
  const share = Math.max(0, Math.min(100, (100 * value) / max));
  return h('span', { class: `blocks ${className}`, 'aria-hidden': 'true' },
    h('span', { class: 'blocks-fill', style: { '--share': `${share}%` } }));
}

// Green for what succeeds, red for what does not.
export const oddsBar = (chance) => h('span', { class: 'odds-bar', 'aria-hidden': 'true', style: { '--share': `${chance}%` } });

export const deadlyMark = () => h('span', { class: 'end-mark' }, icon('skull'), h('span', {}, 'Mortel'));

export function confirmDialog({ title, text, confirm, cancel = 'Annuler' }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'dialog', 'aria-labelledby': 'dialog-title' },
      h('form', { method: 'dialog' },
        h('h2', { id: 'dialog-title' }, title),
        h('p', {}, text),
        h('div', { class: 'dialog-buttons' },
          h('button', { class: 'button', value: 'no' }, cancel),
          h('button', { class: 'button is-main', value: 'yes' }, confirm))));
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

let toastTimer = 0;
export function toast(text) {
  const box = document.getElementById('toast');
  box.replaceChildren(h('p', {}, text));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.replaceChildren(), 6000);
}
