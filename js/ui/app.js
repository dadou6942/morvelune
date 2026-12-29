// Moves between the title, the creation of a character and the life itself,
// and keeps the saved life up to date.

import { chooseAction, chooseOption, createLife, proceed } from '../engine/life.js';
import { parseSave, serializeLife } from '../engine/save.js';
import { readSaved, writeSaved } from '../storage.js';
import { confirmDialog, h, toast } from './dom.js';
import { createCreationScreen } from './creation.js';
import { createLifeScreen, credits, sceneFor, years } from './life-screen.js';
import { MoonScene } from './moon.js';

const IMPORT_ERRORS = {
  unreadable: "Ce fichier n'est pas une vie de Morvelune. Choisis un fichier créé avec « Exporter cette vie ».",
  newer: 'Cette vie vient d’une version plus récente du jeu. Recharge la page, puis réessaie.',
  invalid: 'Ce fichier est abîmé et ne peut pas être repris. Exporte la vie à nouveau si tu le peux.',
};

export function startApp(root, content) {
  const canvas = h('canvas', { class: 'scene', role: 'img', 'aria-label': 'Un village sous une lune qui s’effrite' });
  const scene = new MoonScene(canvas);
  let life = null;
  let storageWarned = false;

  const lifeScreen = createLifeScreen({
    content,
    canvas,
    scene,
    handlers: {
      onAction: (id) => commit(chooseAction(life, content, id)),
      onOption: (index) => commit(chooseOption(life, content, index)),
      onContinue: () => commit(proceed(life, content)),
      onExport: exportLife,
      onImport: importLife,
      onNewLife: startCreation,
      onTitle: showTitle,
    },
  });

  function commit(next) {
    if (next === life) return;
    life = next;
    if (!writeSaved(serializeLife(life)) && !storageWarned) {
      storageWarned = true;
      toast('Ce navigateur refuse d’enregistrer la partie. Exporte ta vie depuis le menu avant de fermer la page.');
    }
    showLife();
  }

  function showLife() {
    if (!lifeScreen.element.isConnected) {
      lifeScreen.element.querySelector('.life-main').prepend(canvas);
      root.replaceChildren(lifeScreen.element);
    }
    lifeScreen.update(life);
  }

  function describeLife() {
    const { name } = life.character;
    return life.phase === 'dead' ? `${name}, a tenu ${years(life.age)}`
      : life.age === 0 ? `${name}, vient de naître` : `${name}, ${years(life.age)}`;
  }

  function showTitle({ broken = false } = {}) {
    const heading = h('h1', { tabindex: -1 }, 'Morvelune');
    root.replaceChildren(h('main', { class: 'title' },
      canvas,
      h('div', { class: 'title-body' },
        heading,
        h('p', { class: 'title-line' }, 'La lune est morte il y a trois cents ans. Depuis, sa poussière tombe sur le royaume.'),
        broken === true && h('p', { class: 'title-line' }, 'La vie enregistrée dans ce navigateur est abîmée. Une nouvelle vie la remplacera.'),
        h('div', { class: 'title-buttons' },
          life && h('button', { class: 'button is-main', onclick: showLife },
            life.phase === 'dead' ? 'Relire cette vie' : 'Reprendre cette vie', h('small', {}, describeLife())),
          h('button', { class: `button ${life ? '' : 'is-main'}`, onclick: startCreation }, 'Commencer une nouvelle vie'),
          h('button', { class: 'button', onclick: importLife }, 'Importer une vie')))));
    scene.show(life ? { ...sceneFor(life, content), figure: null } : { decay: 0.5, pallor: 20, figure: null });
  }

  async function mayReplaceLife(title, confirm) {
    if (!life || life.phase === 'dead') return true;
    return confirmDialog({
      title,
      text: `${describeLife()}. Cette vie sera perdue. Pour la garder, exporte-la d’abord depuis le menu.`,
      confirm,
    });
  }

  async function startCreation() {
    if (!await mayReplaceLife('Abandonner cette vie ?', 'Abandonner')) return;
    root.replaceChildren(createCreationScreen({
      content,
      onLeave: showTitle,
      onDone: (character) => commit(createLife(content, character, crypto.getRandomValues(new Uint32Array(1))[0])),
    }));
  }

  function exportLife() {
    const slug = life.character.name.normalize('NFD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'vie';
    const url = URL.createObjectURL(new Blob([serializeLife(life)], { type: 'application/json' }));
    h('a', { href: url, download: `morvelune-${slug}-${life.age}-ans.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('La vie est exportée dans tes téléchargements.');
  }

  function importLife() {
    const input = h('input', { type: 'file', accept: '.json,application/json' });
    input.addEventListener('change', async () => {
      const [file] = input.files;
      if (!file) return;
      const result = parseSave(await file.text(), content);
      if (result.error) {
        toast(IMPORT_ERRORS[result.error]);
        return;
      }
      if (await mayReplaceLife('Remplacer cette vie ?', 'Remplacer')) commit(result.life);
    });
    input.click();
  }

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return;
    if (/^[1-6]$/.test(event.key) && lifeScreen.element.isConnected) {
      lifeScreen.element.dispatchEvent(new CustomEvent('app-key', { detail: Number(event.key) }));
    }
  });

  const saved = readSaved();
  const loaded = saved === null ? null : parseSave(saved, content);
  life = loaded?.life ?? null;
  showTitle({ broken: Boolean(loaded?.error) });
}
