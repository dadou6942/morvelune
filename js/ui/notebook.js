// The notebook of the long quest: twelve clues, what the family has understood,
// and the next step, which takes a year. Also the cards that announce all of it.

import { isLastYear } from '../engine/life.js';
import { endingOf, hasClue, nextStep } from '../engine/quest.js';
import { deadlyMark, h } from './dom.js';
import { icon } from './icons.js';
import { explainer } from './explainer.js';

const clueCount = (n) => `${n}\u00a0indice${n > 1 ? 's' : ''}`;
const paragraph = (text) => h('p', {}, text);

const stillMissing = (missing) => `Encore ${clueCount(missing)} avant la suite de l'enquête.`;

// Whether the notebook has something to do with this very year.
export const isSearchOpen = (life, content) => Boolean(nextStep(life, content)?.enabled);

// ---------------------------------------------------------------- the cards

// What an outcome has just added: a clue, a discovery, or the end of the story.
export function pageCards(life, content) {
  const { pages } = life.result;
  if (!pages) return [];
  const { clues, step } = life.lineage.notebook;
  const { quest } = content;
  const cards = [];
  if (pages.clue) {
    const { icon: art, name, text } = quest.clues.find(({ id }) => id === pages.clue);
    const { missing } = nextStep(life, content);
    cards.push({
      art, title: name, over: `Un indice pour le carnet, le ${clues.length === 1 ? '1er' : `${clues.length}e`} sur ${quest.clues.length}`,
      body: [paragraph(text), h('p', { class: 'soft' }, missing ? stillMissing(missing) : "Tu peux poursuivre l'enquête : ouvre le carnet, dans la Chronique.")],
    });
  }
  if (pages.step) {
    const { icon: art, name, found, known } = quest.steps[pages.step - 1];
    cards.push({ art, over: 'Ta découverte', title: name, body: [paragraph(found)] });
    if (step === quest.steps.length - 1) cards.push({ art: 'moon', over: 'Ta famille comprend enfin', title: quest.title, body: [paragraph(known)] });
  }
  if (pages.ending) {
    const { icon: art, name, text, mark } = endingOf(life, content);
    cards.push({ art, over: "La fin de l'enquête", title: name, body: [paragraph(text), h('p', { class: 'lasting' }, `${mark}.`)] });
  }
  return cards;
}

// ---------------------------------------------------------------- the pages

export function notebookPages(life, content, { onSearch, onResize }) {
  const { quest } = content;
  const { clues, step, ending } = life.lineage.notebook;
  const { generation } = life.lineage;
  // The last discovery tells the whole story again: the first ones need not.
  const known = step === quest.steps.length - 1 ? [quest.steps[step - 1].known] : quest.steps.slice(0, step).map((item) => item.known);
  const summary = { title: null, body: known };
  const { box, ask, show } = explainer(
    { title: null, body: clues.length ? 'Touche un indice pour le relire, ou une case vide pour savoir où chercher.' : 'Touche une case vide pour savoir où chercher.' },
    { onChange: onResize },
  );
  const recall = known.length > 0 && ask('mark is-plain', () => summary, h('span', {}, 'Ce que ta famille a compris'));
  if (recall) show(recall, summary);

  const tile = ({ id, icon: art, name, text, hint }) => {
    const found = hasClue(life, id) && clues.find((clue) => clue.id === id);
    return ask(`clue ${found ? 'is-found' : ''}`, () => (found
      ? { title: name, body: [text, h('p', { class: 'soft' }, `Trouvé par ${found.by}, en l'an ${found.year}.`)] }
      : { title: 'Un indice manque ici', body: hint }),
    found ? icon(art) : h('span', { class: 'clue-gap', 'aria-hidden': 'true' }, '?'),
    h('span', { class: 'unseen' }, found ? name : 'Indice à trouver'));
  };

  return [
    h('h2', {}, quest.title),
    h('p', { class: 'soft' }, clues.length
      ? `Ta famille a trouvé ${clueCount(clues.length)} sur ${quest.clues.length}${generation > 1 ? `, en ${generation} générations` : ''}.`
      : `Ta famille n'a encore trouvé aucun des ${quest.clues.length} indices.`),
    h('div', { class: 'clues' }, quest.clues.map(tile)),
    recall,
    box,
    ending ? theEnd(life, content) : nextPage(life, content, onSearch),
  ];
}

function nextPage(life, content, onSearch) {
  const { icon: art, name, text, missing, tooYoung, enabled } = nextStep(life, content);
  if (missing) return h('div', { class: 'next-step is-far' }, h('p', {}, stillMissing(missing)));
  const why = tooYoung ? `À partir de ${content.quest.minAge} ans.` : !enabled && "Tu pourras t'en occuper au début d'une année.";
  return h('div', { class: 'next-step' },
    h('h3', {}, icon(art), name),
    paragraph(text),
    h('button', { class: 'button is-main', type: 'button', disabled: !enabled, 'data-search': '', onclick: onSearch },
      "Y consacrer l'année", enabled && isLastYear(life, content) && deadlyMark()),
    why && h('p', { class: 'soft' }, why));
}

function theEnd(life, content) {
  const { icon: art, name, text, mark } = endingOf(life, content);
  const { by, year } = life.lineage.notebook.ending;
  return h('div', { class: 'next-step' },
    h('h3', {}, icon(art), name),
    paragraph(text),
    h('p', { class: 'lasting' }, `${mark}.`),
    h('p', { class: 'soft' }, `Le choix de ${by}, en l'an ${year}.`));
}
