// The character sheet: everything in one view, and an explanation for whatever is touched.

import { effectiveStat, healthCap, pallorStage, statInfo } from '../engine/stats.js';
import { yearOf } from '../engine/lineage.js';
import { armourOf, weaponOf } from '../engine/gear.js';
import { TALENTS } from '../engine/family.js';
import { gradeName, jobOf } from '../engine/jobs.js';
import { shopIncome, shopLevel } from '../engine/trade.js';
import { rankName } from '../engine/guild.js';
import { endingOf } from '../engine/quest.js';
import { tell } from '../engine/life.js';
import { blocks, changeList, h, signed } from './dom.js';
import { icon } from './icons.js';
import { portrait } from './portrait.js';
import { explainer } from './explainer.js';
import { raceName } from './creation.js';
import { gearHistory, gearRules } from './fight-panel.js';
import { generationOf, years } from './family-panel.js';
import { examWords, rankWords } from './village-panel.js';

const find = (list, id) => list.find((item) => item.id === id);

export function pallorRules(content, stage) {
  const list = Object.entries(stage.modifiers).map(([stat, delta]) => ({ stat, delta }));
  return [
    changeList(content, list),
    stage.yearly?.sanity && h('p', {}, changeList(content, [{ stat: 'sanity', delta: stage.yearly.sanity }]), 'de plus chaque année'),
  ];
}

export function sheetPanel(life, content, onResize) {
  const { race, origin, quality, flaw, gender, name, school } = life.character;
  const raceInfo = find(content.races, race);
  const originInfo = find(content.origins, origin);
  const schoolInfo = find(content.schools, school);
  const traits = [find(content.qualities, quality), find(content.flaws, flaw)];
  const stage = pallorStage(life, content);
  const cap = healthCap(life.age, content);
  const { box, ask } = explainer({ title: null, body: 'Touche un élément pour savoir à quoi il sert.' }, { onChange: onResize });

  const value = (id) => effectiveStat(life, content, id);
  const lent = (id) => stage?.modifiers[id] && `Dont ${signed(stage.modifiers[id])} à cause de ta Pâleur.`;
  const nextStage = content.balance.pallorStages.find(({ at }) => at > life.stats.corruption);
  const about = (id) => () => {
    const info = statInfo(content, id);
    return { title: info.name, body: [
      info.help,
      id === 'health' && cap < 100 && `À ton âge, ta santé ne dépasse plus ${cap}.`,
      id === 'corruption' && nextStage && `Prochain palier à ${nextStage.at} : ${nextStage.name}.`,
      lent(id),
    ] };
  };

  const bar = (id) => {
    const info = statInfo(content, id);
    if (info.min < 0) return h('span', { class: 'balance', 'aria-hidden': 'true', style: { '--at': `${(100 * (value(id) - info.min)) / (info.max - info.min)}%` } });
    return h('span', { class: `ticks ${id === 'corruption' ? 'has-ticks' : ''}` }, blocks(value(id), info.max));
  };
  const row = (id) => ask(`stat-row is-${id}`, about(id), icon(statInfo(content, id).icon),
    h('span', { class: 'stat-name' }, statInfo(content, id).name), bar(id),
    h('b', {}, statInfo(content, id).min < 0 ? signed(value(id)) : value(id)));
  const talent = (id) => ask('talent', about(id), h('span', { class: 'talent-line' }, icon(statInfo(content, id).icon), h('b', {}, value(id))),
    h('span', {}, statInfo(content, id).name));

  const weapon = weaponOf(life, content);
  const armour = armourOf(life, content);
  const slot = (image, name, note, told) => ask('slot', told, icon(image), h('span', {}, h('b', {}, name), h('small', {}, note)));
  const short = (item) => gearRules(item, { short: true });
  const job = jobOf(life, content);
  const shop = shopLevel(life, content);
  const ending = endingOf(life, content);
  const living = [
    job && slot(job.icon, gradeName(content, life.job, gender), 'Ton métier', () => ({ title: tell(life, content, job.name), body: [tell(life, content, job.perkText), examWords(life, content)] })),
    shop && slot('shop', shop.name, `+${shopIncome(life, content)} or par an`, () => ({ title: `Chez ${life.shop.founder}`, body: 'Ta boutique rapporte chaque année, même quand tu fais autre chose. Elle passera à ton héritier.' })),
    life.guild && slot('shovel', rankName(content, life.guild.rank, gender), 'La confrérie', () => ({ title: 'La confrérie des fossoyeurs', body: [content.guild.ranks[life.guild.rank].perk, rankWords(life, content)] })),
  ].filter(Boolean);
  const mark = (tone, title, body) => ask(`mark is-${tone}`, () => ({ title, body }), h('span', {}, title));

  return [
    h('div', { class: 'sheet-head' },
      portrait({ ...life.character, age: life.age, pallor: life.stats.corruption, state: life.phase === 'dead' ? 'dead' : 'home' }),
      h('div', {},
        h('h2', {}, name),
        h('p', {}, `${life.age > 0 ? `${years(life.age)}, ` : ''}${raceName(raceInfo, gender).toLowerCase()}`),
        h('p', { class: 'soft' }, `An ${yearOf(life)}, ${generationOf(life)}`))),
    h('div', { class: 'stat-rows' }, ['health', 'sanity', 'corruption', 'reputation'].map(row)),
    h('div', { class: 'talents' }, TALENTS.map(talent)),
    life.age >= content.combat.minAge && h('div', { class: 'slots' },
      slot('sword', weapon.name, short(weapon), () => ({ title: weapon.name, body: [`${gearRules(weapon)}. Ta force ajoute 1 dégât tous les 10 points.`, life.gear.weapon && gearHistory(life.gear.weapon)] })),
      slot('shield', armour?.name ?? "Pas d'armure", armour ? short(armour) : 'Rien ne te protège', () => ({ title: armour?.name ?? "Pas d'armure", body: armour ? `${gearRules(armour)}.` : "Le forgeron du village en vend." }))),
    living.length > 0 && h('div', { class: `slots ${living.length > 2 ? 'is-three' : ''}` }, living),
    h('div', { class: 'marks' },
      mark('plain', raceName(raceInfo, gender), [raceInfo.text, raceInfo.rule]),
      mark('plain', originInfo.name, originInfo.text),
      mark('good', traits[0].name, [traits[0].text, traits[0].rule]),
      mark('bad', traits[1].name, [traits[1].text, traits[1].rule]),
      schoolInfo && mark('good', schoolInfo.name, schoolInfo.perk),
      ending && mark('plain', ending.name, [ending.text, `${ending.mark}.`]),
      stage && mark('pallor', stage.name, [stage.summary, pallorRules(content, stage)])),
    box,
  ].filter(Boolean);
}
