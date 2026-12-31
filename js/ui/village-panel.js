// The village, as a picture: every place one can go to without spending the year.
// The forge, the market, the hall where trades are chosen, the family shop and the gravediggers' chapel.

import { isLastYear, listActions, openDeals, previewAction, previewJourney, tell } from '../engine/life.js';
import { effectiveStat, statInfo } from '../engine/stats.js';
import { smithOffers } from '../engine/gear.js';
import { gradeName, jobOf, listJobs, perkOf, yearsLeft } from '../engine/jobs.js';
import { shopIncome, shopOffer } from '../engine/trade.js';
import { foeOf, joinOffer, missionFor, missionsLeft, rankName, registerFor } from '../engine/guild.js';
import { fillText } from '../engine/text.js';
import { openPanelDialog, showCards } from './cards.js';
import { changeList, deadlyMark, h, oddsBar, signed } from './dom.js';
import { smithShop } from './fight-panel.js';
import { icon } from './icons.js';
import { VillageScene } from './village.js';

const GUARD = 250;
const say = (...text) => h('p', { class: 'say' }, ...text);
const gold = (amount) => `${amount}\u00a0or`;

// What is left to do before the next grade.
export function examWords(life, content) {
  const left = yearsLeft(life, content);
  if (left === null) return 'Tu as le plus haut grade.';
  const next = gradeName(content, { ...life.job, grade: life.job.grade + 1 }, life.character.gender).toLowerCase();
  return left === 1 ? `Ta prochaine année de travail sera une épreuve pour devenir ${next}.`
    : `Encore ${left - 1}\u00a0an${left > 2 ? 's' : ''} de travail avant l'épreuve pour devenir ${next}.`;
}

// What is left to do before the next rank, and what it brings.
export function rankWords(life, content) {
  const left = missionsLeft(life, content);
  if (left === null) return 'Personne n\'est au-dessus de toi.';
  const next = rankName(content, life.guild.rank + 1, life.character.gender).toLowerCase();
  return `Encore ${left}\u00a0mission${left > 1 ? 's' : ''} avant de devenir ${next}.`;
}

export function createVillagePanel({ content, handlers, onLeave }) {
  const canvas = h('canvas', {
    class: 'scene', role: 'img',
    'aria-label': 'La place du village sous la poussière : une chapelle et ses tombes, la maison commune, une boutique, le marché et la forge',
  });
  const scene = new VillageScene(canvas);
  const owned = h('div', {});
  const places = h('ul', { class: 'places' });
  const element = h('section', { class: 'village', tabindex: -1, 'aria-label': 'Le village' },
    canvas, h('div', { class: 'village-top' }, h('h2', {}, 'Le village'), owned), places);

  let life = null;
  let shownAt = 0;
  let visit = null; // the place one is in: { dialog, view }
  let picked = null; // the trade one is reading about

  // Ignores the second half of a double tap, which would hit what has just appeared.
  const guarded = (action) => () => { if (performance.now() - shownAt > GUARD) action(); };
  const purse = () => h('p', { class: 'purse' }, icon('coin'), h('b', {}, gold(life.stats.gold)));

  // `view` gives { title, content } and is called again whenever something was bought.
  function enter(view) {
    const { title, content: parts } = view();
    const dialog = openPanelDialog({
      title, aside: purse(), content: parts, close: 'Revenir sur la place', fitted: true,
      onClose: () => { visit = null; shownAt = performance.now(); },
    });
    visit = { dialog, view };
  }

  // ---------- the hall: six trades, one of them explained

  // What a year of this trade would really bring, with one's own qualities and flaws.
  function yearOf(job, grade) {
    const trial = { ...life, job: { id: job.id, grade, years: 0 } };
    return previewAction(trial, content, listActions(trial, content).find(({ id }) => id === 'work')).changes;
  }
  const payOf = (job, grade) => yearOf(job, grade).find(({ stat }) => stat === 'gold')?.delta ?? 0;

  function trade(offer) {
    const { job, current, has, enabled, headStart } = offer;
    const { gender } = life.character;
    const name = tell(life, content, job.name);
    const need = job.needs && statInfo(content, job.needs.stat).name;
    const short = job.needs && has < job.needs.value;
    return [
      h('div', { class: 'about' },
        h('h3', {}, name),
        h('p', {}, tell(life, content, job.perkText)),
        h('ul', { class: 'grades' }, job.grades.map(({ name: grade }, index) =>
          h('li', { class: current && life.job.grade === index ? 'is-now' : '' },
            h('span', {}, fillText(grade, gender)), h('b', {}, `+${gold(payOf(job, index))}`)))),
        current ? h('p', {}, examWords(life, content)) : [
          job.needs && h('p', { class: short ? 'is-bad' : '' }, `Demande ${job.needs.value} en ${need}. Tu as ${has}.`),
          headStart > 0 && h('p', { class: 'is-good' }, "Ton passé t'aide : la première épreuve viendra un an plus tôt."),
        ]),
      !current && h('button', { class: 'button is-main', type: 'button', disabled: !enabled, onclick: () => take(job.id) }, `Devenir ${name.toLowerCase()}`),
      !current && enabled && life.job && h('p', { class: 'say is-bad' },
        fillText("Tu perds ton grade {de grade}. Tu recommences au premier.", gender, { grade: gradeName(content, life.job, gender).toLowerCase() })),
    ];
  }

  function hall() {
    const offers = listJobs(life, content);
    const shown = offers.find(({ job }) => job.id === picked)
      ?? offers.find(({ current }) => current) ?? offers.find(({ enabled }) => enabled) ?? offers[0];
    const tile = (offer) => {
      const { job, current, has } = offer;
      const short = job.needs && has < job.needs.value;
      return h('li', {}, h('button', {
        class: `trade ${current ? 'is-current' : ''}`, type: 'button', 'aria-pressed': String(offer === shown),
        onclick: () => { picked = job.id; refresh(job.id); },
        'data-trade': job.id,
      },
      h('span', { class: 'trade-name' }, icon(job.icon), h('b', {}, tell(life, content, job.name))),
      current ? h('span', {}, 'Ton métier')
        : short ? h('span', {}, `${statInfo(content, job.needs.stat).name} ${job.needs.value} demandée`)
          : changeList(content, yearOf(job, 0))));
    };
    return {
      title: 'Maison commune',
      content: [
        say('Un métier remplace « Travailler ». Il paie mieux à chaque épreuve réussie.'),
        h('ul', { class: 'trades' }, offers.map(tile)),
        trade(shown),
      ],
    };
  }

  async function take(id) {
    handlers.onJob(id);
    if (life.job?.id !== id) return;
    const job = jobOf(life, content);
    await showCards([{
      art: job.icon, over: 'Ton nouveau métier', title: gradeName(content, life.job, life.character.gender),
      body: [h('p', {}, life.log.at(-1).text), h('p', {}, `Chaque année, tu peux maintenant choisir « ${job.work} ».`)],
    }]);
  }

  // ---------- the market

  function journey(offer) {
    const { deal, road, sale, safe, needs, cost, missing, enabled } = offer;
    const { leaving, arriving, fatal } = previewJourney(life, content, offer);
    const fact = (name, className, ...told) => h('span', { class: `fact ${className}` }, h('span', {}, name), h('span', {}, ...told));
    const option = {
      text: deal.name,
      check: { stat: null, chance: safe },
      branches: [
        { name: 'Tu arrives', changes: arriving, notes: [] },
        { name: 'Sinon', changes: [], notes: [], words: road.peril },
      ],
    };
    return h('li', {}, h('button', {
      class: 'choice deal', type: 'button', disabled: !enabled,
      onclick: () => {
        visit.dialog.close();
        handlers.onJourney(deal.id, option);
      },
    },
    h('span', { class: 'choice-head' }, icon(deal.icon), h('span', { class: 'choice-name' }, deal.name)),
    h('span', { class: 'facts' },
      h('span', { class: 'odds' }, h('b', {}, `${safe} %`), oddsBar(safe)),
      fact('Au départ', '', changeList(content, enabled ? leaving.filter(({ stat }) => stat === 'gold') : [{ stat: 'gold', delta: -cost }])),
      fact('Tu arrives', '', changeList(content, arriving.length ? arriving : [{ stat: 'gold', delta: sale }])),
      fact('Sinon', 'is-wide', road.peril)),
    missing > 0 && h('span', { class: 'choice-note is-bad' }, `Il te faut ${gold(needs)}${needs > cost ? `, dont ${needs - cost} pour manger cette année` : ''}`),
    fatal && deadlyMark()));
  }

  function market() {
    const offers = openDeals(life, content);
    const cunning = effectiveStat(life, content, 'cunning');
    const help = offers[0].safe - offers[0].deal.safe;
    return {
      title: 'Le marché',
      content: [
        h('p', { class: 'say' }, 'Tu achètes ici et tu vends là-bas. Un voyage prend toute ton année et te coûte : ',
          changeList(content, previewJourney(life, content, offers[0]).leaving.filter(({ stat }) => stat !== 'gold'))),
        h('ul', { class: 'choice-list deals' }, offers.map(journey)),
        help !== 0 && say(help > 0 ? `Ta ruse de ${cunning} te donne ${signed(help)} % de chances d'arriver.`
          : `Ta ruse n'est que de ${cunning} : ${signed(help)} % de chances d'arriver.`),
      ],
    };
  }

  // ---------- the shop

  const shopName = () => (life.shop ? `Chez ${life.shop.founder}` : 'La boutique');

  function store() {
    const { next, missing, enabled } = shopOffer(life, content);
    const now = life.shop?.level ?? 0;
    const level = ({ name, price, income }, index) => {
      const rank = index + 1;
      const word = rank === now ? "Ce que tu as aujourd'hui"
        : rank === now + 1 ? `${now ? 'Agrandir' : 'Acheter'} pour ${gold(price)}` : `Ensuite, pour ${gold(price)}`;
      const inside = [
        h('span', { class: 'choice-body' }, h('span', { class: 'choice-name' }, name), h('span', { class: 'choice-note' }, word),
          rank === now + 1 && missing > 0 && h('span', { class: 'choice-note is-bad' }, `Il te manque ${gold(missing)}`)),
        h('b', { class: 'price' }, `+${gold(income)} par an`),
      ];
      return h('li', {}, content.trade.shop[index] === next
        ? h('button', { class: 'choice level', type: 'button', disabled: !enabled, onclick: buy }, inside)
        : h('div', { class: `choice level ${rank === now ? 'is-now' : 'is-later'}` }, inside));
    };
    return {
      title: shopName(),
      content: [
        say('Une boutique rapporte chaque année, même quand tu fais autre chose. Elle passera à ton héritier.'),
        h('ul', { class: 'choice-list' }, content.trade.shop.map(level).slice(Math.max(0, now - 1))),
        say('Un incendie peut te faire perdre un niveau.'),
      ],
    };
  }

  async function buy() {
    const before = life.shop?.level ?? 0;
    handlers.onShop();
    if ((life.shop?.level ?? 0) === before) return;
    const { name, income } = content.trade.shop[before];
    await showCards([{ art: 'shop', over: name, title: shopName(), body: [h('p', {}, life.log.at(-1).text), h('p', {}, `Elle rapporte ${gold(income)} par an.`)] }]);
  }

  // ---------- the chapel, where the brotherhood meets

  function rankBar() {
    const { ranks } = content.guild;
    return h('ol', { class: 'ranks' }, ranks.map((_, index) =>
      h('li', { class: !life.guild || index > life.guild.rank ? '' : index === life.guild.rank ? 'is-now' : 'is-past' }, rankName(content, index, life.character.gender))));
  }

  function outside() {
    const { needs, has, headStart, enabled } = joinOffer(life, content);
    const need = statInfo(content, needs.stat).name;
    return [
      say(content.guild.about),
      rankBar(),
      h('div', { class: 'about' },
        h('h3', {}, 'Ce que tu y gagnes'),
        h('p', {}, content.guild.ranks[0].perk),
        h('p', {}, 'Chaque année, une mission payée. Avec les grades, de meilleures missions et les vieux registres.'),
        h('p', { class: has < needs.value ? 'is-bad' : '' }, `Demande ${needs.value} en ${need}. Tu as ${has}.`),
        headStart > 0 && h('p', { class: 'is-good' }, 'On te connaît déjà : tu entres avec une mission d\'avance.')),
      h('button', { class: 'button is-main', type: 'button', disabled: !enabled, 'data-join': '', onclick: join },
        'Entrer dans la confrérie', changeList(content, [{ stat: 'reputation', delta: content.guild.joining.reputation }])),
      say(`Tu gardes ton métier. La confrérie donne aussi des ordres : après ${content.guild.maxRefusals} refus, tu perds un grade.`),
    ];
  }

  // A year given to the brotherhood is started from the chapel, and lived outside of it.
  const leaveFor = (handler) => () => {
    visit.dialog.close();
    handler();
  };
  const fatalYear = () => isLastYear(life, content) && deadlyMark();

  function missionCard(mission) {
    if (!mission) return h('div', { class: 'about' }, h('p', {}, "La confrérie n'a pas de mission pour toi cette année. Les morts se tiennent tranquilles."));
    const foe = foeOf(mission, content);
    return h('div', { class: 'mission on-pale' },
      h('h3', {}, mission.title),
      h('p', {}, mission.brief),
      h('p', { class: 'mission-facts' },
        h('span', {}, 'Payé ', changeList(content, [{ stat: 'gold', delta: mission.pay }])),
        foe && h('span', {}, 'Ennemi possible : ', h('b', {}, foe.name.charAt(0).toLowerCase() + foe.name.slice(1)))),
      h('button', { class: 'button is-dark', type: 'button', 'data-mission': '', onclick: leaveFor(handlers.onMission) }, 'Accepter la mission', fatalYear()));
  }

  function inside() {
    const register = registerFor(life, content);
    const { rank, refusals } = life.guild;
    return [
      rankBar(),
      say(rankWords(life, content), ' ', content.guild.ranks[rank].perk),
      refusals > 0 && h('p', { class: 'say is-bad' }, 'Tu as déjà refusé un ordre. Au prochain refus, tu perds un grade.'),
      missionCard(missionFor(life, content)),
      register && h('button', { class: 'button', type: 'button', 'data-register': '', onclick: leaveFor(handlers.onReading) },
        'Lire les vieux registres', h('small', {}, `Ils parlent de l'année où la lune est morte`), fatalYear()),
      say(register ? "Une mission ou une lecture prend toute l'année." : "Une mission prend toute l'année."),
    ];
  }

  const chapel = () => ({ title: 'La confrérie', content: (life.guild ? inside() : outside()).filter(Boolean) });

  async function join() {
    handlers.onGuild();
    if (!life.guild) return;
    await showCards([{
      art: 'shovel', over: 'La confrérie des fossoyeurs', title: rankName(content, life.guild.rank, life.character.gender),
      body: [h('p', {}, life.log.at(-1).text), h('p', {}, rankWords(life, content))],
    }]);
  }

  // ---------- the forge

  const forge = () => {
    const { discount } = perkOf(life, content);
    return {
      title: 'La forge',
      content: [discount && say(`Tu es du métier : tout est ${discount} % moins cher.`), smithShop(life, content, handlers.onBuy)].filter(Boolean),
    };
  };

  // ---------- the square

  function listPlaces() {
    const job = jobOf(life, content);
    const goods = smithOffers(life, content);
    const deals = openDeals(life, content);
    const { discount } = perkOf(life, content);
    const cheapest = Math.min(...deals.map(({ needs }) => needs));
    const tooYoung = `À partir de ${content.combat.minAge} ans`;
    const { minAge } = content.guild;
    return [
      { id: 'chapel', name: 'La chapelle', view: life.age >= minAge && chapel,
        note: life.age < minAge ? `À partir de ${minAge} ans` : life.guild ? rankName(content, life.guild.rank, life.character.gender) : 'La confrérie' },
      { id: 'hall', name: 'Maison commune', note: job ? gradeName(content, life.job, life.character.gender) : 'Choisir un métier', view: hall },
      { id: 'shop', name: shopName(), note: life.shop ? `+${gold(shopIncome(life, content))} par an` : `À vendre, ${gold(content.trade.shop[0].price)}`, view: store },
      { id: 'market', name: 'Le marché', view: deals.length > 0 && market,
        note: !deals.length ? tooYoung : cheapest > life.stats.gold ? `Il te faut ${gold(cheapest)}` : `${deals.length} voyages` },
      { id: 'forge', name: 'La forge', view: goods.length > 0 && forge,
        note: !goods.length ? tooYoung : discount ? `${goods.length} objets, −${discount} %` : `${goods.length} objets à vendre` },
    ];
  }

  function refresh(focused) {
    if (!visit) return;
    visit.dialog.fill({ ...visit.view(), aside: purse() });
    if (focused) document.querySelector(`[data-trade="${focused}"]`)?.focus({ preventScroll: true });
  }

  return {
    element,
    update(next, { decay, sky }) {
      life = next;
      if (life.phase !== 'actions') {
        visit?.dialog.close();
        places.replaceChildren();
        return;
      }
      scene.show({ shop: Boolean(life.shop), decay, sky });
      owned.replaceChildren(purse());
      places.replaceChildren(
        ...listPlaces().map(({ id, name, note, view }) => h('li', { class: `place is-${id}` },
          h('button', { type: 'button', 'data-place': '', disabled: !view, onclick: guarded(() => { picked = null; enter(view); }) },
            h('span', { class: 'sign' }, h('b', {}, name), h('span', {}, note))))),
        h('li', { class: 'place is-home' }, h('button', { type: 'button', 'data-place': '', onclick: guarded(onLeave) }, h('span', { class: 'sign' }, h('b', {}, 'Rentrer')))));
      refresh();
    },
    arrive() {
      shownAt = performance.now();
      element.focus({ preventScroll: true });
    },
  };
}
