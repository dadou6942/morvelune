import { h } from './dom.js';

// A group of things to touch, sharing one box where the last one touched is explained.
// `onChange` is called when the box has got a new text, and so maybe a new size.
export function explainer(first, { className = '', onChange } = {}) {
  const box = h('div', { class: `explain ${className}`, 'aria-live': 'polite' });
  let current = null;
  const show = (button, { title, body }) => {
    current?.setAttribute('aria-pressed', 'false');
    current = button;
    button?.setAttribute('aria-pressed', 'true');
    box.replaceChildren(...[title && h('h3', {}, title), body].flat(Infinity).filter(Boolean)
      .map((part) => (part instanceof Node ? part : h('p', {}, part))));
  };
  const ask = (className_, told, ...children) => {
    const button = h('button', { class: `ask ${className_}`, type: 'button', 'aria-pressed': 'false' }, children);
    button.addEventListener('click', () => {
      show(button, told());
      onChange?.();
    });
    return button;
  };
  show(null, first);
  return { box, ask, show };
}
