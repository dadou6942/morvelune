// The screen where a life is lived: scenery, story, character sheet, chronicle, menu.

import { effectiveStat, healthCap, pallorStage, statInfo } from '../engine/stats.js';
import { currentEvent, eventText, listActions, listChoices, previewAction, previewUpkeep, tell } from '../engine/life.js';
import { heirsOf, yearOf } from '../engine/lineage.js';
import { changeList, gauge, h, signed } from './dom.js';
import { raceName, statRows } from './creation.js';
import { shareEffects } from './effects.js';
import { fightStory, fightVerdict, foeLines, gearPanel, openingWords, smithShop } from './fight-panel.js';
import { familyPanel, generationOf, heirChoice, lineageEnd, personLines, years } from './family-panel.js';

const TABS = [['life', 'Vie'], ['family', 'Famille'], ['sheet', 'Fiche'], ['chronicle', 'Chronique'], ['menu', 'Menu']];
const DOUBLE_TAP_GUARD = 250;
const ENDINGS = { won: 'Victoire', calmed: 'Victoire', fled: 'Tu t’échappes', yielded: 'Fin du combat' };

export function createLifeScreen({ content, canvas, scene, handlers }) {
  const top = h('header', { class: 'life-top' });
  const story = h('section', { class: 'panel story', tabindex: -1, 'aria-label': 'Vie' });
  const sheet = h('section', { class: 'panel sheet', 'aria-label': 'Fiche' });
  const chronicle = h('section', { class: 'panel chronicle', 'aria-label': 'Chronique' });
  const menu = h('section', { class: 'panel menu', 'aria-label': 'Menu' });
  const family = h('section', { class: 'panel family', 'aria-label': 'Famille' });
  const main = h('main', { class: 'life-main' }, canvas, story, h('div', { class: 'aside' }, family, chronicle), sheet, menu);
  const tabs = TABS.map(([id, label]) => h('button', { class: 'tab', onclick: () => openPanel(id) }, label));
  const vitals = ['health', 'sanity', 'corruption'].map((id) => createVital(id));
  const root = h('div', { class: 'life' }, top, main,
    h('footer', { class: 'life-bottom' },
      h('div', { class: 'vitals' }, vitals.map((vital) => vital.element)),
      h('nav', { class: 'tabs', 'aria-label': 'Écrans' }, tabs)));

  let life = null;
  let shownAt = 0;

  function openPanel(id) {
    root.dataset.panel = id;
    TABS.forEach(([tab], index) => tabs[index].setAttribute('aria-current', String(tab === id)));
    main.scrollTop = 0;
  }

  // Ignores the second half of a double tap, which would hit the next screen.
  const guarded = (action) => () => {
    if (performance.now() - shownAt > DOUBLE_TAP_GUARD) action();
  };

  function createVital(id) {
    const info = statInfo(content, id);
    const value = h('b', {});
    const bar = gauge(0, 100, id === 'corruption' ? 'is-pallor' : '');
    const element = h('div', { class: 'vital' },
      h('p', { class: 'vital-line' }, h('span', {}, info.short ?? info.name), value), bar);
    return {
      element,
      update(number) {
        value.textContent = number;
        bar.firstChild.style.setProperty('--share', `${number}%`);
        const low = id !== 'corruption' && number <= 20;
        element.classList.toggle('is-low', low);
        bar.classList.toggle('is-low', low);
      },
    };
  }

  // ---------- story ----------

  function branchLine(branch) {
    const names = { success: 'Réussite', failure: 'Échec' };
    if (branch.foe) {
      return branch.kind === 'certain' ? foeLines(content, branch.foe)
        : h('span', { class: 'branch' }, h('span', { class: 'branch-name' }, names[branch.kind]), openingWords(branch.foe));
    }
    return h('span', { class: 'branch' },
      names[branch.kind] && h('span', { class: 'branch-name' }, names[branch.kind]),
      (branch.changes.length > 0 || branch.notes.length > 0 || !branch.shared) && changeList(content, branch.changes, { notes: branch.notes }),
      ENDINGS[branch.ending] && life.fight.stage === 'round' && h('span', { class: 'fight-end' }, ENDINGS[branch.ending]),
      branch.fatal && h('span', { class: 'end-mark' }, 'Mortel'),
      branch.sequel && h('span', { class: 'sequel' }, ' Aura des suites'));
  }

  function specialTag(id) {
    const race = content.races.find((item) => item.id === id);
    return race ? raceName(race, life.character.gender) : [...content.origins, ...content.schools].find((item) => item.id === id).tag;
  }

  function choiceButton(option) {
    const { seized } = life.current;
    const lost = life.phase === 'event' && seized !== null && seized !== option.index;
    return h('li', {}, h('button', {
      class: `choice ${lost ? 'is-lost' : ''}`,
      'data-choice': '',
      disabled: lost || !option.enabled,
      onclick: guarded(() => (life.phase === 'fight' ? handlers.onFight : handlers.onOption)(option.index)),
    },
    h('span', { class: 'choice-name' }, option.text),
    option.person && personLines(life, content, option.person),
    option.special && h('span', { class: 'choice-note' }, `Réservé : ${specialTag(option.special)}`),
    option.needsGold > 0 && h('span', { class: 'choice-note' }, `Il te faut ${option.needsGold} or`),
    option.check && [
      h('span', { class: 'odds' }, [option.check.stat && statInfo(content, option.check.stat).name,
        `${option.check.chance} %${life.phase === 'fight' ? '' : ' de chances'}`].filter(Boolean).join(', ')),
      gauge(option.check.chance),
    ],
    option.branches.map(branchLine)));
  }

  function notices(list) {
    return list.map(({ title, text, stage }) => {
      const info = content.balance.pallorStages.find((item) => item.at === stage);
      return h('div', { class: 'stage-notice' },
        h('h3', {}, title), h('p', {}, text),
        info && h('p', {}, pallorRules(info)));
    });
  }

  function pallorRules(stage) {
    const list = Object.entries(stage.modifiers).map(([stat, delta]) => ({ stat, delta }));
    return [changeList(content, list),
      stage.yearly?.sanity && h('span', { class: 'change is-bad' }, `Santé mentale ${signed(stage.yearly.sanity)} par an`)];
  }

  function mainButton(label, action) {
    return h('button', { class: 'button is-main', 'data-continue': '', onclick: guarded(action) }, label);
  }

  // What happened to relatives since last year.
  function newsList() {
    if (!life.news.length) return null;
    return h('div', { class: 'news' }, life.news.map(({ text, changes }) =>
      h('p', {}, text, ' ', changes.length > 0 && changeList(content, changes))));
  }

  function birthStory() {
    const heir = life.lineage.generation > 1;
    return [
      h('h2', {}, heir ? content.familyStories.succession.title : content.narration.birthTitle),
      life.result.lines.map((line) => h('p', {}, line)),
      mainButton('Grandir', handlers.onContinue),
    ];
  }

  function actionsStory() {
    const { result } = life;
    const upkeep = previewUpkeep(life, content);
    // Two lines tell a year without an event: what one did, then what the year was like.
    const lastYear = result?.lines.length > 1 && years(life.age - 1);
    return [
      result && h('div', { class: 'before' },
        lastYear && h('h3', {}, `L'année de tes ${lastYear}`),
        result.lines.map((line) => h('p', {}, line))),
      newsList(),
      result && notices(result.notices),
      h('h2', {}, years(life.age)),
      h('p', { class: 'upkeep' }, 'Cette année, quoi que tu fasses :', changeList(content, upkeep.changes, { empty: 'rien ne change' })),
      upkeep.hungry && h('p', { class: 'upkeep is-hungry' }, "Tu n'as pas de quoi manger. Sans travail, tu auras faim."),
      h('ul', { class: 'action-grid' }, listActions(life, content).map((action) => {
        const preview = previewAction(life, content, action);
        return h('li', {}, h('button', {
          class: 'choice', 'data-choice': '', onclick: guarded(() => handlers.onAction(action.id)),
        },
        h('span', { class: 'choice-name' }, action.name),
        changeList(content, preview.changes, { notes: preview.notes }),
        action.hint && h('span', { class: 'choice-note' }, action.hint),
        preview.fatal && h('span', { class: 'end-mark' }, 'Mortel')));
      })),
      smithShop(life, content, (id) => guarded(() => handlers.onBuy(id))()),
    ];
  }

  function eventStory() {
    const event = currentEvent(life, content);
    const { prelude, seized } = life.current;
    const { shared, options } = shareEffects(listChoices(life, content, event));
    return [
      life.age < content.balance.adultAge && newsList(),
      prelude && h('div', { class: 'before' }, h('p', {}, prelude.text)),
      prelude && notices(prelude.notices),
      h('h2', {}, tell(life, content, event.title)),
      h('p', {}, eventText(life, content)),
      seized !== null && h('p', { class: 'sequel' }, "Tu n'as plus toute ta tête. Cette fois, tu ne contrôles pas ce que tu fais."),
      (shared.changes.length > 0 || shared.notes.length > 0)
        && h('p', { class: 'upkeep' }, 'Quel que soit ton choix :', changeList(content, shared.changes, { notes: shared.notes })),
      h('ul', { class: 'choice-list' }, options.map(choiceButton)),
    ];
  }

  function outcomeStory() {
    const { title, choice, kind, check, rounds, lines, changes, notes, notices: found, fatal } = life.result;
    const verdict = check ? { success: [`Réussite (${check.chance} % de chances)`, 'is-good'], failure: [`Échec (${check.chance} % de chances)`, 'is-bad'] }[kind]
      : fightVerdict(life.result);
    // A certain choice already showed its effects on its button. A roll or a fight did not say which would happen.
    const known = choice && !check && !rounds && !fatal;
    const label = fatal ? 'Fermer les yeux'
      : life.age < content.balance.adultAge ? 'Grandir' : 'Année suivante';
    return [
      h('h2', {}, title),
      choice && h('p', { class: 'story-choice' }, choice),
      verdict && h('p', { class: `verdict ${verdict[1]}` }, verdict[0]),
      lines.map((line) => h('p', {}, line)),
      !known && h('p', { class: 'story-changes' }, rounds && h('span', { class: 'fight-total' }, 'Sur tout le combat'), changeList(content, changes, { notes })),
      notices(found),
      mainButton(label, handlers.onContinue),
    ];
  }

  function epitaphStory() {
    const { age, epitaph, remarks } = life.death;
    const { gold } = life.stats;
    return h('div', { class: 'epitaph' },
      h('h2', {}, life.character.name),
      h('p', {}, `A tenu ${years(age)}`),
      h('p', { class: 'cause', style: { 'margin-top': '1rem' } }, epitaph),
      h('div', { class: 'remarks', style: { 'margin-top': '1rem' } }, remarks.map((text) => h('p', {}, text))),
      h('p', { style: { 'margin-top': '1rem' } },
        `Or ${gold}, réputation ${signed(effectiveStat(life, content, 'reputation'))}, Pâleur ${life.stats.corruption}`),
      heirsOf(life).length
        ? h('button', { class: 'button is-main', 'data-continue': '', onclick: guarded(showHeirs) }, 'Choisir ton héritier')
        : [lineageEnd(life), h('button', { class: 'button is-main', onclick: guarded(handlers.onNewLife) }, 'Commencer une nouvelle vie')],
      h('button', { class: 'button', style: { 'margin-top': '0.6rem' }, onclick: () => openPanel('chronicle') }, 'Relire cette vie'));
  }

  function showHeirs() {
    shownAt = performance.now();
    fillStory(heirChoice(life, content, (id) => guarded(() => handlers.onHeir(id))()));
  }

  // Buying something changes the numbers on the page, not the place one is reading.
  function fillStory(parts, keepPlace = false) {
    const place = keepPlace ? [main.scrollTop, story.scrollTop] : [0, 0];
    story.replaceChildren(...[parts].flat(Infinity).filter(Boolean));
    [main.scrollTop, story.scrollTop] = place;
    story.focus({ preventScroll: true });
  }

  const STORIES = {
    birth: birthStory, actions: actionsStory, event: eventStory, fight: () => fightStory(life, content, { choiceButton }), outcome: outcomeStory, dead: epitaphStory,
  };

  // ---------- other panels ----------

  function renderSheet() {
    const { race, origin, quality, flaw, gender, name, school } = life.character;
    const find = (list, id) => list.find((item) => item.id === id);
    const schoolInfo = find(content.schools, school);
    const stage = pallorStage(life, content);
    const shown = Object.fromEntries(content.stats.map(({ id }) => [id, effectiveStat(life, content, id)]));
    const cap = healthCap(life.age, content);
    const raceInfo = find(content.races, race);
    sheet.replaceChildren(...[
      h('h2', {}, name),
      h('div', { class: 'identity' },
        h('p', {}, `${raceName(raceInfo, gender)}. ${find(content.origins, origin).name}.${schoolInfo ? ` ${schoolInfo.name}.` : ''}`),
        h('p', { class: 'stat-help' }, `An ${yearOf(life)}, ${generationOf(life)}.`),
        h('p', { class: 'stat-help' }, raceInfo.rule),
        [find(content.qualities, quality), find(content.flaws, flaw)].map((trait) =>
          h('p', {}, h('strong', {}, `${trait.name}. `), trait.rule ?? trait.text))),
      stage && h('div', { class: 'stage-notice' }, h('h3', {}, stage.name), h('p', {}, stage.summary), h('p', {}, pallorRules(stage))),
      life.age >= content.combat.minAge && gearPanel(life, content),
      h('div', {}, statRows(content, shown, (info) => [
        info.id === 'health' && cap < 100 && h('p', { class: 'stat-help' }, `À ton âge, ta santé ne dépasse plus ${cap}.`),
        h('p', { class: 'stat-help' }, info.help),
      ])),
    ].filter(Boolean));
  }

  function renderChronicle() {
    const byAge = new Map();
    for (const entry of life.log) byAge.set(entry.age, [...(byAge.get(entry.age) ?? []), entry]);
    const groups = [...byAge.entries()];
    if (life.phase !== 'dead') groups.reverse();
    chronicle.replaceChildren(
      h('h2', {}, 'Chronique'),
      h('div', {}, groups.map(([age, entries]) => h('div', { class: 'year' },
        h('h3', { class: 'year-age' }, age > 0 ? years(age) : life.lineage.generation > 1 ? 'Première année' : 'Naissance'),
        entries.map(({ title, text }) => h('p', {}, title && title !== content.narration.birthTitle && h('strong', {}, `${title}. `), text))))));
  }

  function renderMenu() {
    menu.replaceChildren(
      h('h2', {}, 'Menu'),
      h('ul', {},
        h('li', { class: 'only-wide' }, h('button', { class: 'button is-main', onclick: () => openPanel('life') }, 'Revenir à la vie')),
        h('li', {}, h('button', { class: 'button', onclick: handlers.onExport }, 'Exporter cette vie', h('small', {}, 'Un fichier à garder ou à ouvrir sur un autre appareil'))),
        h('li', {}, h('button', { class: 'button', onclick: handlers.onImport }, 'Importer une vie', h('small', {}, 'Elle remplacera celle-ci'))),
        h('li', {}, h('button', { class: 'button', onclick: handlers.onNewLife }, 'Commencer une nouvelle vie')),
        h('li', {}, h('button', { class: 'button', onclick: handlers.onTitle }, "Revenir à l'écran titre"))),
      h('p', { class: 'small' }, 'La partie est enregistrée dans ce navigateur après chaque choix. Au clavier, les touches 1 à 9 choisissent.'),
      credits());
  }

  // ---------- public ----------

  function update(next, panel, { keepPlace } = {}) {
    life = next;
    shownAt = performance.now();
    top.replaceChildren(
      h('p', { class: 'life-who' },
        h('span', { class: 'life-name' }, life.character.name), ' ',
        life.age > 0 && h('span', { class: 'life-age' }, years(life.age))),
      h('div', { class: 'life-side' },
        h('p', { class: 'life-gold' }, `${life.stats.gold} or`),
        h('button', { class: 'link only-wide', onclick: () => openPanel(root.dataset.panel === 'menu' ? 'life' : 'menu') }, 'Menu')));
    ['health', 'sanity', 'corruption'].forEach((id, index) => vitals[index].update(life.stats[id]));
    family.replaceChildren(...familyPanel(life, content, handlers).filter(Boolean));
    renderSheet();
    renderChronicle();
    renderMenu();
    const place = main.scrollTop;
    root.dataset.phase = life.phase;
    openPanel(panel);
    if (keepPlace) main.scrollTop = place;
    fillStory(STORIES[life.phase](), keepPlace);
    scene.show(sceneFor(life, content));
  }

  root.addEventListener('app-key', ({ detail }) => {
    if (root.dataset.panel === 'menu') return;
    const target = detail === 1 ? story.querySelector('[data-continue]') : null;
    (target ?? story.querySelectorAll('[data-choice]')[detail - 1])?.click();
  });

  return { element: root, update };
}

export function credits() {
  return h('div', { class: 'small' },
    h('p', {}, 'Décor en pixel art original, dessiné par le code du jeu.'),
    h('p', {}, 'Polices sous licence libre OFL : Grenze Gotisch (Omnibus-Type) et Alegreya Sans (Juan Pablo del Peral, Huerta Tipográfica).'));
}

export function sceneFor(life, content) {
  const { age, phase } = life;
  let figure = age < content.balance.adultAge ? 'child' : age < 50 ? 'adult' : 'elder';
  if (phase === 'birth') figure = null;
  if (phase === 'dead' && !life.death.pallor) figure = 'grave';
  return { decay: 0.3 + (Math.min(age, 75) / 75) * 0.6, pallor: life.stats.corruption, figure };
}
