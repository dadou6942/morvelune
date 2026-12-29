import { TALENTS } from '../engine/family.js';
import { statInfo } from '../engine/stats.js';
import { h } from './dom.js';
import { icon } from './icons.js';

// Strength, cunning and will, side by side.
export const talentsRow = (content, stats) => h('div', { class: 'talents' }, TALENTS.map((stat) => {
  const info = statInfo(content, stat);
  return h('span', { class: 'talent' },
    h('span', { class: 'talent-line' }, icon(info.icon), h('b', {}, stats[stat])),
    h('span', {}, info.name));
}));
