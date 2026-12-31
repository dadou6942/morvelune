// The screen where a life is lived: scenery, health, story, and the other panels.

import { effectiveStat, statInfo } from '../engine/stats.js';
import { currentEvent, eventText, listActions, listChoices, previewAction, previewUpkeep, tell } from '../engine/life.js';
import { heirsOf, yearOf } from '../engine/lineage.js';
import { changeList, deadlyMark, h, oddsBar, signed } from './dom.js';
import { icon } from './icons.js';
import { movesAllowed, rollBar, runRoll } from './roll.js';
import { showCards } from './cards.js';
import { createFitter } from './fit.js';
import { raceName } from './creation.js';
import { shareEffects } from './effects.js';
import { createPlates, fightStory, fightVerdict, foeLines, openingWords, roundBranches, roundOf, viewFight } from './fight-panel.js';
import { createFamilyPanel, heirChoice, lineageEnd, personLines, years } from './family-panel.js';
import { portrait } from './portrait.js';
import { pallorRules, sheetPanel } from './sheet-panel.js';
import { createVillagePanel } from './village-panel.js';
import { isSearchOpen, notebookPages, pageCards } from './notebook.js';
import { sceneFor } from './scene/cast.js';
import { createDuel } from './scene/duel.js';
import { createMoments, momentOf } from './scene/moments.js';

// The game itself stands in the middle, under the thumb.
const TABS = [
  ['family', 'Famille', 'people'], ['sheet', 'Fiche', 'person'], ['life', 'Vie', 'hourglass'],
  ['chronicle', 'Chronique', 'book'], ['menu', 'Menu', 'bars'],
];
const HUD = ['health', 'sanity', 'corruption', 'gold'];
const DOUBLE_TAP_GUARD = 250;
const ROLL_TIME = 1500;
const FIGHT_ROLL_TIME = 700;
const LONGEST_PLAY = 5000; // a page in the background gets no frames
const ENDINGS = { won: 'Victoire', calmed: 'Victoire', fled: 'Tu t’échappes', yielded: 'Fin du combat' };
const BRANCH_NAMES = { success: 'Réussite', failure: 'Échec' };
const BRANCH_MARKS = { success: 'tick', failure: 'cross' }; // when there is no room for these names

export function createLifeScreen({ content, canvas, scene, handlers }) {
  const who = h('header', { class: 'life-top' });
  const stage = h('div', { class: 'stage' }, canvas, who);
  const plates = createPlates();
  const story = h('section', { class: 'story', tabindex: -1, 'aria-label': 'Vie' });
  const family = createFamilyPanel({ content, handlers, onResize: () => fit() });
  const village = createVillagePanel({ content, handlers, onLeave: () => openPanel('life') });
  const panels = {
    family: family.element,
    sheet: h('section', { class: 'panel sheet', 'aria-label': 'Fiche' }),
    chronicle: h('section', { class: 'panel chronicle', 'aria-label': 'Chronique' }),
    menu: h('section', { class: 'panel menu', 'aria-label': 'Menu' }),
  };
  const vitals = HUD.map(createVital);
  const main = h('main', { class: 'life-main' },
    stage, h('div', { class: 'hud' }, vitals.map((vital) => vital.element)), story);
  const tabs = TABS.map(([id, label, image]) => h('button', { class: `tab ${id === 'life' ? 'is-life' : ''}`, onclick: () => openPanel(id) },
    icon(image), h('span', {}, label)));
  const root = h('div', { class: 'life' }, main, Object.values(panels), village.element, h('nav', { class: 'tabs', 'aria-label': 'Écrans' }, tabs));
  // The chronicle is as long as the life, but its notebook is one page.
  const notebookBox = {
    get scrollHeight() { return chronicleView === 'notebook' && root.dataset.panel === 'chronicle' ? panels.chronicle.scrollHeight : 0; },
    get clientHeight() { return panels.chronicle.clientHeight; },
  };
  const fit = createFitter(root, [main, story, panels.family, panels.sheet, notebookBox]);

  let life = null;
  let chronicleView = 'life'; // or 'notebook'
  let shownAt = 0;
  let toldFor = null; // the moment whose cards have been read
  let skipRoll = null; // ends at once what is being played
  let playedAt = 0;
  const duel = createDuel(scene, showHit);
  const moments = createMoments(scene);

  function openPanel(id) {
    root.dataset.panel = id;
    TABS.forEach(([tab], index) => tabs[index].setAttribute('aria-current', String(tab === (id === 'village' ? 'life' : id))));
    shownAt = performance.now();
    main.scrollTop = 0;
    if (panels[id]) panels[id].scrollTop = 0;
    if (id === 'village') village.arrive();
    fit();
  }

  // Ignores the second half of a double tap, which would hit the next screen.
  const guarded = (action) => () => {
    if (performance.now() - Math.max(shownAt, skipRoll ? playedAt : 0) <= DOUBLE_TAP_GUARD) return;
    if (skipRoll) skipRoll();
    else action();
  };

  // While something is played, one touch or one key calls `skip`. Answers what to call at the end.
  function playing(skip) {
    skipRoll = skip;
    playedAt = performance.now();
    const guard = setTimeout(skip, LONGEST_PLAY);
    return () => {
      clearTimeout(guard);
      if (skipRoll === skip) skipRoll = null;
    };
  }

  function createVital(id) {
    const info = statInfo(content, id);
    const value = h('b', {});
    const fill = h('span', { class: 'blocks-fill' });
    const element = h('div', { class: `vital is-${id}` },
      h('p', { class: 'vital-line' }, icon(info.icon), value),
      h('p', { class: 'vital-name' }, info.short ?? info.name),
      id !== 'gold' && h('span', { class: 'blocks', 'aria-hidden': 'true' }, fill));
    return {
      update(number) {
        value.textContent = number;
        fill.style.setProperty('--share', `${number}%`);
        element.classList.toggle('is-low', ['health', 'sanity'].includes(id) && number <= 20);
      },
      element,
    };
  }

  // ---------- choices ----------

  function branchLine(branch) {
    const name = branch.name ?? BRANCH_NAMES[branch.kind];
    if (branch.foe) {
      return branch.kind === 'certain' ? foeLines(content, branch.foe)
        : h('span', { class: 'branch is-named' }, h('span', { class: 'branch-name' }, name), openingWords(branch.foe));
    }
    const shown = [
      branch.words,
      ENDINGS[branch.ending] && life.fight.stage === 'round' && h('span', { class: 'fight-end' }, ENDINGS[branch.ending]),
      (branch.changes.length > 0 || branch.notes.length > 0 || (!branch.words && !branch.shared && !branch.fatal && !branch.sequel && !ENDINGS[branch.ending]))
        && changeList(content, branch.changes, { notes: branch.notes }),
      branch.fatal && deadlyMark(),
      branch.sequel && h('span', { class: 'sequel' }, 'Aura des suites'),
    ].filter(Boolean);
    if (!name && !shown.length) return null;
    const mark = life.phase === 'fight' && BRANCH_MARKS[branch.kind];
    return h('span', { class: `branch ${name ? 'is-named' : ''} is-${branch.kind}` },
      mark && icon(mark, 'branch-mark'),
      name && h('span', { class: 'branch-name' }, name),
      h('span', { class: 'branch-body' }, shown.length ? shown : changeList(content, [])));
  }

  function specialTag(id) {
    if (id === 'guild') return 'confrérie';
    const job = content.jobs.find((item) => item.id === id);
    if (job) return tell(life, content, job.name).toLowerCase();
    const race = content.races.find((item) => item.id === id);
    return race ? raceName(race, life.character.gender) : [...content.origins, ...content.schools].find((item) => item.id === id).tag;
  }

  function odds({ stat, chance }) {
    const info = stat && statInfo(content, stat);
    return h('span', { class: 'odds', title: info ? `${info.name}, ${chance} % de chances` : `${chance} % de chances` },
      oddsBar(chance), info && icon(info.icon), h('b', {}, `${chance} %`));
  }

  // "Épouser Ulric", next to a portrait: no need to add that it is a wedding with Ulric.
  function withoutObvious(option) {
    if (life.phase === 'fight' && life.fight.stage === 'round') return roundBranches(option);
    if (!option.person || option.check) return option.branches;
    const told = ({ text, delta }) => delta === null && text.includes(option.person.name);
    return option.branches.map((branch) => ({ ...branch, notes: branch.notes.filter((item) => !told(item)) }));
  }

  function choiceButton(option) {
    const { seized } = life.current;
    const lost = life.phase === 'event' && seized !== null && seized !== option.index;
    return h('li', {}, h('button', {
      class: `choice ${lost ? 'is-lost' : ''} ${option.person ? 'has-face' : ''}`,
      'data-choice': '',
      disabled: lost || !option.enabled,
      onclick: guarded(() => (life.phase === 'fight' ? handlers.onFight : handlers.onOption)(option)),
    },
    option.person && portrait(option.person),
    h('span', { class: 'choice-body' },
      h('span', { class: 'choice-head' }, h('span', { class: 'choice-name' }, option.text), option.check && odds(option.check)),
      option.person && personLines(life, content, option.person),
      option.special && h('span', { class: 'choice-note' }, `Réservé : ${specialTag(option.special)}`),
      option.needsGold > 0 && h('span', { class: 'choice-note is-bad' }, `Il te faut ${option.needsGold} or`),
      withoutObvious(option).map(branchLine))));
  }

  const mainButton = (label, action) =>
    h('button', { class: 'button is-main', 'data-continue': '', onclick: guarded(action) }, label);

  // ---------- what has just happened, one card at a time ----------

  function pallorCards(notices) {
    return notices.map(({ title, text, stage: at }) => {
      const info = content.balance.pallorStages.find((item) => item.at === at);
      return {
        art: info?.icon ?? 'crescent',
        over: `Ta Pâleur a passé ${at}`,
        title,
        body: [h('p', {}, text), info && h('div', { class: 'card-rules' }, h('h3', {}, 'Ce qui change pour toi'), pallorRules(content, info))],
      };
    });
  }

  function newsCard() {
    return life.news.length > 0 && {
      art: 'people',
      title: 'Des nouvelles de ta famille',
      body: life.news.map(({ text, changes }) => h('div', {}, h('p', {}, text), changes.length > 0 && changeList(content, changes))),
    };
  }

  // The past is told apart from what one has to decide now.
  function cardsToTell() {
    const { phase, result, current, age } = life;
    const lines = (list) => list.map((text) => h('p', {}, text));
    if (phase === 'event') {
      return [age < content.balance.adultAge && newsCard(), ...pallorCards(current.prelude?.notices ?? [])].filter(Boolean);
    }
    if (phase !== 'actions') return [];
    const done = result?.action && content.actions.find((action) => action.id === result.action);
    return [
      result?.lines.length === 1 && { art: portraitNow(), title: years(age), body: lines(result.lines) },
      result?.lines.length > 1 && {
        art: done?.icon ?? 'hourglass',
        over: `L'année de tes ${years(age - 1)}`,
        title: done?.name ?? 'Une année de plus',
        body: lines(result.lines),
        button: 'Année suivante',
      },
      newsCard(),
      ...pallorCards(result?.notices ?? []),
    ].filter(Boolean);
  }

  const portraitNow = () => portrait({ ...life.character, age: life.age, pallor: life.stats.corruption });

  async function tellCards() {
    const moment = [life.lineage.generation, life.age, life.phase, life.rng].join(' ');
    if (moment === toldFor) return;
    toldFor = moment;
    const cards = cardsToTell();
    if (!cards.length) return;
    await showCards(cards);
    shownAt = performance.now();
    story.focus({ preventScroll: true });
  }

  // ---------- story ----------

  function birthStory() {
    const heir = life.lineage.generation > 1;
    return [
      h('h2', {}, heir ? content.familyStories.succession.title : content.narration.birthTitle),
      life.result.lines.map((line) => h('p', {}, line)),
      mainButton('Grandir', handlers.onContinue),
    ];
  }

  // `doomed`: nothing one can do with this year would keep one alive. Said once, for all choices.
  function upkeepLine({ changes, hungry, tax }, doomed) {
    const costly = changes.every(({ stat, delta }) => (delta > 0) !== (statInfo(content, stat).good === 'up'));
    if (!changes.length) return null;
    return h('div', { class: 'upkeep' },
      h('p', {}, costly ? 'Quel que soit ton choix, cette année te coûte :' : 'Quel que soit ton choix, tu auras aussi cette année :'),
      h('div', { class: 'upkeep-list' }, changeList(content, changes), doomed && deadlyMark()),
      hungry && h('p', { class: 'is-bad' }, "Tu n'as pas de quoi manger. Sans travail, tu auras faim."),
      tax > 0 && h('p', { class: 'soft' }, `Dont ${tax} or d'impôt, sur ce qui dépasse ${content.balance.upkeep.tax.above} or.`));
  }

  function actionsStory() {
    const actions = listActions(life, content).map((action) => ({ action, preview: previewAction(life, content, action) }));
    const doomed = actions.every(({ preview }) => preview.fatal);
    return [
      h('h2', {}, `Que fais-tu à ${years(life.age)} ?`),
      upkeepLine(previewUpkeep(life, content), doomed),
      h('ul', { class: 'action-grid' },
        actions.map(({ action, preview }) =>
          h('li', {}, h('button', { class: 'choice', 'data-choice': '', onclick: guarded(() => handlers.onAction(action.id)) },
            h('span', { class: 'choice-head' }, icon(action.icon), h('span', { class: 'choice-name' }, action.name)),
            h('span', { class: 'branch' },
              (!action.hint || preview.changes.length > 0) && changeList(content, preview.changes, { notes: preview.notes }),
              action.hint && h('span', { class: 'choice-note' }, action.hint),
              action.opens === 'exam' && h('span', { class: 'exam-mark' }, 'Année d\'épreuve'),
              preview.fatal && !doomed && deadlyMark())))),
        h('li', { class: 'to-village' }, h('button', { class: 'choice', 'data-village': '', onclick: guarded(() => openPanel('village')) },
          icon('house'), h('span', {}, h('span', { class: 'choice-name' }, 'Aller au village'), h('span', { class: 'choice-note' }, "Cela ne prend pas l'année"))))),
    ];
  }

  function eventStory() {
    const event = currentEvent(life, content);
    const { prelude, seized } = life.current;
    const { shared, options } = shareEffects(listChoices(life, content, event));
    const brief = options.length > 1 && options.every(({ person, special, check, needsGold, branches, text }) =>
      !person && !special && !check && !needsGold && text.length < 16
      && branches.every((branch) => !branch.foe && !branch.fatal && !branch.sequel && !branch.changes.length && !branch.notes.length));
    return [
      prelude && h('p', { class: 'before' }, prelude.text, prelude.sale && [' ', changeList(content, prelude.sale)]),
      h('h2', {}, tell(life, content, event.title)),
      h('p', { class: 'told' }, eventText(life, content)),
      seized !== null && h('p', { class: 'sequel' }, "Tu n'as plus toute ta tête. Cette fois, tu ne contrôles pas ce que tu fais."),
      (shared.changes.length > 0 || shared.notes.length > 0) && h('div', { class: 'upkeep' },
        h('p', {}, 'Quel que soit ton choix :'), changeList(content, shared.changes, { notes: shared.notes })),
      h('ul', { class: brief ? 'choice-list is-brief' : 'choice-list' }, options.map(choiceButton)),
    ];
  }

  function outcomeStory() {
    const { title, choice, kind, check, rounds, lines, changes, notes, notices, fatal } = life.result;
    const verdict = check ? { success: ['Réussi', 'is-good'], arrived: ['Voyage réussi', 'is-good'], failure: ['Raté', 'is-bad'] }[kind] : fightVerdict(life.result);
    // A certain choice already showed its effects on its button. A roll or a fight did not say which would happen.
    const known = choice && !check && !rounds && !fatal;
    const label = fatal ? 'Fermer les yeux' : life.age < content.balance.adultAge ? 'Grandir' : 'Année suivante';
    const goOn = async () => {
      await showCards([...pageCards(life, content), ...(fatal ? [] : pallorCards(notices))]);
      handlers.onContinue();
    };
    return [
      check ? rollHead(choice, check) : h('h2', {}, title),
      check && Number.isFinite(check.drawn) && rollBar(check.chance, check.drawn),
      !check && choice && h('p', { class: 'story-choice' }, choice),
      verdict && h('p', { class: `verdict ${verdict[1]}` }, verdict[0]),
      lines.map((line) => h('p', { class: 'told' }, line)),
      !known && h('div', { class: 'story-changes' }, rounds && h('p', {}, 'Sur tout le combat'), changeList(content, changes, { notes })),
      mainButton(label, goOn),
    ];
  }

  function epitaphStory() {
    const { age, epitaph, remarks } = life.death;
    const facts = [['coin', 'Or', life.stats.gold], ['crown', 'Réputation', signed(effectiveStat(life, content, 'reputation'))], ['crescent', 'Pâleur', life.stats.corruption]];
    return h('div', { class: 'epitaph' },
      h('h2', {}, life.character.name),
      h('p', {}, `A tenu ${years(age)}`),
      h('p', { class: 'cause' }, epitaph),
      h('div', { class: 'remarks' }, remarks.map((text) => h('p', {}, text))),
      h('p', { class: 'epitaph-facts' }, facts.map(([image, name, value]) =>
        h('span', { class: 'change' }, icon(image), h('span', {}, name), ' ', h('b', {}, value), ' '))),
      heirsOf(life).length
        ? h('button', { class: 'button is-main', 'data-continue': '', onclick: guarded(showHeirs) }, 'Choisir ton héritier')
        : [lineageEnd(life, content), h('button', { class: 'button is-main', onclick: guarded(handlers.onNewLife) }, 'Commencer une nouvelle vie')],
      h('button', { class: 'button reread', onclick: () => openPanel('chronicle') }, 'Relire cette vie'));
  }

  function showHeirs() {
    shownAt = performance.now();
    root.dataset.phase = 'heirs';
    fillStory(heirChoice(life, content, (id) => guarded(() => handlers.onHeir(id))(), () => fit()));
  }

  function fillStory(parts) {
    story.replaceChildren(...[parts].flat(Infinity).filter(Boolean));
    main.scrollTop = 0;
    story.scrollTop = 0;
    story.focus({ preventScroll: true });
    fit();
  }

  const STORIES = {
    birth: birthStory,
    actions: actionsStory,
    event: eventStory,
    fight: () => fightStory(life, content, { choiceButton }),
    outcome: outcomeStory,
    dead: epitaphStory,
  };

  // ---------- the draw ----------

  // Words that rise above whoever has just been hit, or missed.
  function showHit({ side, text, harm = 0 }) {
    plates.lose(side, harm);
    const { left, top } = scene.spotOf(side === 'you' ? scene.hero : scene.foe);
    const hit = h('span', { class: `hit is-${side}`, 'aria-hidden': 'true', style: { left: `${left * 100}%`, top: `${Math.max(0.2, top) * 100}%` } }, text);
    stage.append(hit);
    setTimeout(() => hit.remove(), 900);
  }

  // The new year, over the night that goes by, and the new age.
  function markYear() {
    who.classList.add('is-new');
    const mark = h('p', { class: 'year-mark', 'aria-hidden': 'true' }, `An ${yearOf(life)}`);
    stage.append(mark);
    setTimeout(() => mark.remove(), 900);
    return mark;
  }

  // Shows the next moment of the life. What deserves it is played in the picture, while the
  // words are already there to be read; then come the cards. One touch goes to the end.
  async function arrive(next, { panel = 'life', moves = true } = {}) {
    const moment = moves && panel === 'life' && movesAllowed() ? momentOf(life, next) : null;
    if (!moment) {
      update(next, panel);
      tellCards();
      return;
    }
    let hurried = false;
    const over = playing(() => {
      hurried = true;
      scene.motion.skip();
    });
    if (life && root.dataset.panel === 'life') await moments.nightFalls(moment);
    update(next, panel);
    const mark = moment === 'year' && markYear();
    if (hurried) scene.clear();
    else await moments.play(moment, next);
    over();
    if (hurried && mark) mark.remove();
    if (life === next) tellCards();
  }

  // The cursor, then the blows. One touch skips both.
  async function playRound(option, next) {
    if (!movesAllowed()) return;
    let hurried = false;
    if (option.check) {
      duel.ready(option.way);
      await playRoll(option, next.roll, () => { hurried = true; });
    }
    if (hurried) return;
    const over = playing(() => scene.motion.skip());
    for (const button of story.querySelectorAll('.choice')) button.disabled = true;
    await duel.play({ ...roundOf(life, option, next), next: sceneFor(next, content) });
    over();
  }

  const rollHead = (choice, { chance }) => h('div', { class: 'roll-head' }, h('h2', {}, choice), h('b', {}, `${chance} %`));

  // Shows the number drawn before what comes of it. `option` is what was chosen on the current screen.
  async function playRoll(option, { chance, drawn }, onSkip = () => {}) {
    if (!movesAllowed()) return;
    if (root.dataset.panel !== 'life') openPanel('life');
    const bar = rollBar(chance, 0);
    const fighting = life.phase === 'fight';
    const list = story.querySelector('.choice-list');
    const head = rollHead(option.text, { chance });
    if (fighting) { // what is at stake has just been read, and the picture must keep its size
      const { height } = list.getBoundingClientRect();
      list.replaceWith(h('div', { class: 'roll-place', style: { height: `${height}px` } }, head, bar));
    } else fillStory([head, bar, h('div', { class: 'roll-stakes' }, option.branches.map(branchLine))]);
    const { done, finish } = runRoll(bar, drawn, fighting ? FIGHT_ROLL_TIME : ROLL_TIME);
    const over = playing(() => {
      onSkip();
      finish();
    });
    await done;
    over();
  }
  root.addEventListener('pointerdown', () => {
    if (skipRoll && performance.now() - playedAt > DOUBLE_TAP_GUARD) skipRoll();
  });

  // ---------- other panels ----------

  function renderChronicle() {
    const byAge = new Map();
    for (const entry of life.log) byAge.set(entry.age, [...(byAge.get(entry.age) ?? []), entry]);
    const groups = [...byAge.entries()];
    if (life.phase !== 'dead') groups.reverse();
    const search = isSearchOpen(life, content);
    tabs[TABS.findIndex(([id]) => id === 'chronicle')].classList.toggle('has-news', search);
    const view = (id, label, news) => h('button', {
      class: news ? 'has-news' : '', type: 'button', 'aria-pressed': String(chronicleView === id), 'data-view': id,
      onclick: () => { chronicleView = id; renderChronicle(); fit(); },
    }, label, news && h('span', { class: 'unseen' }, ', une suite t\'attend'));
    const views = h('div', { class: 'segments' }, view('life', 'Cette vie'), view('notebook', 'Le carnet', search));
    panels.chronicle.classList.toggle('is-notebook', chronicleView === 'notebook');
    panels.chronicle.scrollTop = 0;
    if (chronicleView === 'notebook') {
      panels.chronicle.replaceChildren(...[views, notebookPages(life, content, { onSearch: guarded(handlers.onSearch), onResize: () => fit() })].flat(Infinity).filter(Boolean));
      return;
    }
    panels.chronicle.replaceChildren(
      views,
      h('h2', {}, 'Chronique'),
      h('div', {}, groups.map(([age, entries]) => h('div', { class: 'year' },
        h('h3', { class: 'year-age' }, age > 0 ? years(age) : life.lineage.generation > 1 ? 'Première année' : 'Naissance'),
        entries.map(({ title, text }) => h('p', {}, title && title !== content.narration.birthTitle && h('strong', {}, `${title}. `), text))))));
  }

  function renderMenu() {
    panels.menu.replaceChildren(
      h('h2', {}, 'Menu'),
      h('ul', {},
        h('li', {}, h('button', { class: 'button', onclick: handlers.onExport }, 'Exporter cette vie', h('small', {}, 'Un fichier à garder ou à ouvrir sur un autre appareil'))),
        h('li', {}, h('button', { class: 'button', onclick: handlers.onImport }, 'Importer une vie', h('small', {}, 'Elle remplacera celle-ci'))),
        h('li', {}, h('button', { class: 'button', onclick: handlers.onNewLife }, 'Commencer une nouvelle vie')),
        h('li', {}, h('button', { class: 'button', onclick: handlers.onTitle }, "Revenir à l'écran titre"))),
      h('p', { class: 'small' }, 'La partie est enregistrée dans ce navigateur après chaque choix. Au clavier, les touches 1 à 9 choisissent.'),
      credits());
  }

  // ---------- public ----------

  function update(next, panel) {
    life = next;
    who.classList.remove('is-new');
    shownAt = performance.now();
    if (life.phase === 'fight') {
      plates.show(life, viewFight(life, content));
      who.replaceChildren(plates.element);
    } else {
      who.replaceChildren(
        h('p', { class: 'life-name' }, life.character.name), ' ',
        h('p', { class: 'life-age' }, life.age > 0 && years(life.age)));
    }
    HUD.forEach((id, index) => vitals[index].update(life.stats[id]));
    family.update(life);
    panels.sheet.replaceChildren(...sheetPanel(life, content, fit));
    renderChronicle();
    renderMenu();
    root.dataset.phase = life.phase;
    const scenery = sceneFor(life, content);
    village.update(life, scenery);
    fillStory(STORIES[life.phase]());
    openPanel(panel);
    scene.show({ ...scenery, quiet: 0.5 });
  }

  root.addEventListener('app-key', ({ detail }) => {
    if (skipRoll) { skipRoll(); return; }
    if (root.dataset.panel === 'village') village.element.querySelectorAll('[data-place]')[detail - 1]?.click();
    if (root.dataset.panel !== 'life') return;
    const target = detail === 1 ? story.querySelector('[data-continue]') : null;
    (target ?? story.querySelectorAll('[data-choice]')[detail - 1])?.click();
  });

  return { element: root, stage, arrive, playRoll, playRound };
}

function credits() {
  return h('div', { class: 'small' },
    h('p', {}, 'Lieux, personnages, icônes et portraits en pixel art original, dessinés par le code du jeu.'),
    h('p', {}, 'Polices sous licence libre OFL : Grenze Gotisch (Omnibus-Type) et Alegreya Sans (Juan Pablo del Peral, Huerta Tipográfica).'));
}
