// Moves between the title, the creation of a character and the life itself,
// and keeps the saved life up to date.

import {
  chooseAction, chooseInFight, chooseJob, chooseOption, createLife, enterGuild, openShop, proceed, setWish, startJourney, startMission,
  startReading, startSearch, succeed,
} from '../engine/life.js';
import { heirsOf } from '../engine/lineage.js';
import { buyGear } from '../engine/gear.js';
import { parseSave, serializeLife } from '../engine/save.js';
import { readSaved, writeSaved } from '../storage.js';
import { confirmDialog, h, toast } from './dom.js';
import { createCreationScreen } from './creation.js';
import { generationOf, years } from './family-panel.js';
import { createLifeScreen } from './life-screen.js';
import { sceneFor } from './scene/cast.js';
import { Stage } from './scene/stage.js';

const IMPORT_ERRORS = {
  unreadable: "Ce fichier n'est pas une vie de Morvelune. Choisis un fichier créé avec « Exporter cette vie ».",
  newer: 'Cette vie vient d’une version plus récente du jeu. Recharge la page, puis réessaie.',
  invalid: 'Ce fichier est abîmé et ne peut pas être repris. Exporte la vie à nouveau si tu le peux.',
};

export function startApp(root, content) {
  const canvas = h('canvas', { class: 'scene', role: 'img' });
  const scene = new Stage(canvas);
  let life = null;
  let storageWarned = false;

  const lifeScreen = createLifeScreen({
    content,
    canvas,
    scene,
    handlers: {
      onAction: (id) => commit(chooseAction(life, content, id)),
      onOption: (option) => commitDraw(chooseOption(life, content, option.index), option),
      onFight: (option) => commitRound(chooseInFight(life, content, option.index), option),
      onBuy: (id) => commit(buyGear(life, content, id), { panel: 'village' }),
      onJob: (id) => commit(chooseJob(life, content, id), { panel: 'village' }),
      onShop: () => commit(openShop(life, content), { panel: 'village' }),
      onGuild: () => commit(enterGuild(life, content), { panel: 'village' }),
      onMission: () => commit(startMission(life, content)),
      onReading: () => commit(startReading(life, content)),
      onSearch: () => commit(startSearch(life, content)),
      onJourney: leaveOnJourney,
      onContinue: () => commit(proceed(life, content)),
      onHeir: (id) => commit(succeed(life, content, id)),
      onWish: (wishes) => commit(setWish(life, wishes), { panel: 'family' }),
      onExport: exportLife,
      onImport: importLife,
      onNewLife: startCreation,
      onTitle: showTitle,
    },
  });

  function keep(next) {
    life = next;
    if (!writeSaved(serializeLife(life)) && !storageWarned) {
      storageWarned = true;
      toast('Ce navigateur refuse d’enregistrer la partie. Exporte ta vie depuis le menu avant de fermer la page.');
    }
  }

  function commit(next, options) {
    if (next === life) return;
    keep(next);
    showLife(options);
  }

  // What was drawn is saved before the cursor runs: reloading the page changes nothing.
  async function commitDraw(next, option) {
    if (next === life) return;
    keep(next);
    if (option.check) await lifeScreen.playRoll(option, next.roll);
    showLife();
  }

  async function commitRound(next, option) {
    if (next === life) return;
    keep(next);
    await lifeScreen.playRound(option, next);
    showLife();
  }

  // Nothing is drawn when the year itself kills before the end of the road.
  function leaveOnJourney(id, option) {
    const next = startJourney(life, content, id);
    const drawn = next.phase === 'event' || next.result?.check;
    commitDraw(next, drawn ? option : { ...option, check: null });
  }

  function showLife(options) {
    if (!lifeScreen.element.isConnected) {
      lifeScreen.stage.prepend(canvas);
      root.replaceChildren(lifeScreen.element);
    }
    lifeScreen.arrive(life, options);
  }

  function describeLife() {
    const { name } = life.character;
    const line = life.phase === 'dead' ? `${name}, a tenu ${years(life.age)}`
      : life.age === 0 ? `${name}, vient de naître` : `${name}, ${years(life.age)}`;
    return life.lineage.generation > 1 ? `${line}, ${generationOf(life)}` : line;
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
          life && h('button', { class: 'button is-main', onclick: () => showLife({ moves: false }) },
            life.phase !== 'dead' ? 'Reprendre cette vie' : isOver() ? 'Relire cette vie' : 'Choisir un héritier', h('small', {}, describeLife())),
          h('button', { class: `button ${life ? '' : 'is-main'}`, onclick: startCreation }, 'Commencer une nouvelle vie'),
          h('button', { class: 'button', onclick: importLife }, 'Importer une vie')))));
    const { decay, pallor, sky } = life ? sceneFor(life, content) : { decay: 0.5, pallor: 20, sky: null };
    scene.show({ place: 'hill', decay, pallor, sky });
  }

  // A dead character with descendants still has a story to go on with.
  const isOver = () => life.phase === 'dead' && !heirsOf(life).length;

  async function mayReplaceLife(title, confirm) {
    if (!life || isOver()) return true;
    const lost = life.phase === 'dead' || life.lineage.generation > 1 ? 'Toute la lignée sera perdue' : 'Cette vie sera perdue';
    return confirmDialog({
      title,
      text: `${describeLife()}. ${lost}. Pour la garder, exporte-la d’abord depuis le menu.`,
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
      if (await mayReplaceLife('Remplacer cette vie ?', 'Remplacer')) commit(result.life, { moves: false });
    });
    input.click();
  }

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return;
    if (/^[1-9]$/.test(event.key) && lifeScreen.element.isConnected) {
      lifeScreen.element.dispatchEvent(new CustomEvent('app-key', { detail: Number(event.key) }));
    }
  });

  const saved = readSaved();
  const loaded = saved === null ? null : parseSave(saved, content);
  life = loaded?.life ?? null;
  showTitle({ broken: Boolean(loaded?.error) });
}
