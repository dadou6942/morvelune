// Character creation: one question per screen, then a summary.

import { startingStats } from '../engine/life.js';
import { TALENTS } from '../engine/family.js';
import { blocks, changeList, h, signed } from './dom.js';
import { createFitter } from './fit.js';
import { icon } from './icons.js';
import { portrait } from './portrait.js';
import { talentsRow } from './talents.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function raceName(race, gender) {
  return race.name[gender];
}

const statRows = (content, stats) => h('div', { class: 'stat-rows' }, content.stats.filter(({ id }) => !TALENTS.includes(id)).map(({ id, icon: image, name, min, max }) =>
  h('p', { class: `stat-row is-${id}` }, icon(image), h('span', { class: 'stat-name' }, name),
    id === 'gold' ? h('span') : min < 0
      ? h('span', { class: 'balance', 'aria-hidden': 'true', style: { '--at': `${(100 * (stats[id] - min)) / (max - min)}%` } })
      : blocks(stats[id], max),
    h('b', {}, min < 0 ? signed(stats[id]) : stats[id]))));

export function createCreationScreen({ content, onDone, onLeave }) {
  const root = h('main', { class: 'creation' });
  const origins = content.origins.filter((origin) => !origin.heirOnly);
  const draft = { name: '', gender: pick(['male', 'female']) };
  const randomName = () => `${pick(content.names[draft.gender])} ${pick(content.names.surnames)}`;
  draft.name = randomName();
  let namedByHand = false;
  const fit = createFitter(root, [root]);

  const steps = [
    { title: 'Qui va naître ?', render: identityStep },
    { title: 'De quel peuple ?', render: () => pickStep('race', content.races) },
    { title: 'Dans quelle famille ?', render: () => pickStep('origin', origins) },
    { title: 'Avec quelle qualité ?', render: () => pickStep('quality', content.qualities) },
    { title: 'Et quel défaut ?', render: () => pickStep('flaw', content.flaws) },
    { title: null, render: summaryStep },
  ];
  let step = 0;

  function go(next) {
    if (next < 0) return onLeave();
    step = next;
    return render();
  }

  function identityStep() {
    const input = h('input', {
      id: 'name', type: 'text', maxlength: 30, autocomplete: 'off', spellcheck: 'false',
      oninput: () => { draft.name = input.value; namedByHand = input.value.trim() !== ''; },
    });
    input.value = draft.name;
    const rename = () => { draft.name = randomName(); input.value = draft.name; namedByHand = false; };
    const genderRadio = (value, label) => h('label', { class: 'radio' },
      h('input', {
        type: 'radio', name: 'gender', value, checked: draft.gender === value,
        onchange: () => { draft.gender = value; if (!namedByHand) rename(); },
      }),
      h('span', {}, label));
    return h('form', { class: 'creation-form', onsubmit: (event) => { event.preventDefault(); go(1); } },
      h('fieldset', { class: 'field' },
        h('legend', {}, 'Genre'),
        h('div', { class: 'pair' }, genderRadio('male', 'Homme'), genderRadio('female', 'Femme'))),
      h('div', { class: 'field' },
        h('label', { for: 'name' }, 'Nom'),
        h('div', { class: 'name-row' }, input, h('button', { class: 'button', type: 'button', onclick: rename }, 'Autre nom'))),
      h('button', { class: 'button is-main' }, 'Continuer'),
      h('button', {
        class: 'button', type: 'button',
        onclick: () => {
          draft.race = pick(content.races).id;
          draft.origin = pick(origins).id;
          draft.quality = pick(content.qualities).id;
          draft.flaw = pick(content.flaws).id;
          go(steps.length - 1);
        },
      }, 'Laisser le reste au hasard'));
  }

  function pickStep(field, list) {
    return h('ul', { class: 'choice-list' }, list.map((item) => {
      const effects = content.stats
        .filter(({ id }) => item.start?.[id])
        .map(({ id }) => ({ stat: id, delta: item.start[id] }));
      return h('li', {}, h('button', {
        class: 'choice', 'data-choice': '',
        onclick: () => { draft[field] = item.id; go(step + 1); },
      },
      h('span', { class: 'choice-head' }, h('span', { class: 'choice-name' }, field === 'race' ? raceName(item, draft.gender) : item.name),
        effects.length > 0 && changeList(content, effects)),
      h('span', { class: 'choice-note' }, item.text),
      item.rule && h('span', { class: 'choice-note is-rule' }, item.rule)));
    }));
  }

  function summaryStep() {
    const find = (list, id) => list.find((item) => item.id === id);
    draft.name = draft.name.trim() || randomName();
    const race = find(content.races, draft.race);
    const stats = startingStats(content, draft);
    return h('div', { class: 'summary' },
      h('div', { class: 'sheet-head' },
        portrait({ ...draft, age: 0 }),
        h('p', {}, `${raceName(race, draft.gender)}. ${find(content.origins, draft.origin).name}.`)),
      [find(content.qualities, draft.quality), find(content.flaws, draft.flaw)].map((trait) =>
        h('p', { class: 'trait' }, h('b', {}, `${trait.name}. `), trait.rule ?? trait.text)),
      statRows(content, stats),
      talentsRow(content, stats),
      h('button', { class: 'button is-main', onclick: () => onDone({ ...draft }) }, 'Naître'));
  }

  function render() {
    const { title, render: body } = steps[step];
    const heading = h('h1', { tabindex: -1 }, title ?? draft.name);
    const last = step === steps.length - 1;
    root.replaceChildren(
      h('div', { class: 'creation-top' },
        h('button', { class: 'link', onclick: () => go(last && !draft.race ? 0 : step - 1) }, 'Retour'),
        !last && h('span', {}, `${step + 1} sur ${steps.length - 1}`)),
      heading,
      body());
    if (last) heading.textContent = draft.name;
    root.scrollTop = 0;
    fit();
    if (step > 0) heading.focus({ preventScroll: true });
  }

  render();
  return root;
}
