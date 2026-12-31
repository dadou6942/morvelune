// Those one fights: how they look, how they hold themselves before each of their blows,
// and how they end up. The moves follow the order of data/foes.json.
// Original artwork made for this game.

import { BLACK, man, person, woman } from './folk.js';

const RED = ['#9c3c34', '#c25a43', '#6d2a26'];
const DRY = ['#cbb894', '#8a969b', '#6b6354'];
const WATER = ['#6f9cae', '#9cc7d8', '#35525c'];
const ICE = ['#cfe4ea', '#9cc7d8', '#e6e7dc'];
const CHALK = ['#e6e7dc', '#bcc3bc', '#8a969b'];
const EARTH = ['#5d4836', '#86694f', '#3d2f2c'];
const HAY = ['#d8b45c', '#a8935c', '#f0d68a'];

// How one threatens, then how the blow lands. Without a blow, one leaves an opening.
// weapon: what is held this time; turned: looks the other way; throws, breathes: colours.
const move = (pose, blow = null, more = {}) => ({ pose, blow, ...more });
const EMPTY = { weapon: 'fists' };

const foe = (look, moves, down, { pose = 'guard', weapon, ...more } = {}) => ({ ...person(look, pose, weapon), moves, down, blood: look.dead ? DRY : RED, ...more });
const beast = (kind, moves, more = {}) => ({ beast: kind, pose: 'guard', moves, down: 'fall', blood: RED, ...more });

export const FOES = {
  // beasts
  stray_dog: beast('stray_dog', [move('charge', 'strike'), move('prowl', 'strike'), move('rest')]),
  sow: beast('sow', [move('charge', 'strike'), move('prowl', 'strike'), move('rest', null, { turned: true })], { heavy: true }),
  chalk_giant: foe({ name: 'Geant', look: { build: 'giant', dusty: true, short: true, skin: '#c3c9c1', cloth: '#b5bcb6', trousers: '#a3aca9', boots: '#8a969b' } },
    [move('stomp', 'strike'), move('breathe', 'breathe', { breathes: CHALK }), move('raised', 'strike', { weapon: 'tree' }), move('rest')],
    'kneel', { blood: CHALK, heavy: true, crumbles: true }),

  // the dead
  old_baudry: foe(man('Baudry', 64, { cloth: '#7a6248', beard: true, build: 'orc', skin: '#c9b8a4' }, { dead: true }),
    [move('raised', 'strike'), move('claws', 'grab', EMPTY), move('sit', null, EMPTY)], 'slump', { weapon: 'stool' }),
  dead_shovel: foe(man('Mort', 44, { ribs: true, bald: true, cloth: '#6b6354', trousers: '#4f4b44' }, { dead: true }),
    [move('raised', 'strike'), move('wide', 'sweep'), move('reach', 'grab', EMPTY), move('stuck')], 'prone', { weapon: 'spade' }),
  dead_bride: foe(woman('Blanche', 24, { cloth: '#d8d4c6', long: true, helm: 'veil', hair: '#5a4238' }, { dead: true }),
    [move('open', 'grab'), move('claws', 'grab'), move('inspect')], 'ground', { pose: 'reach' }),
  drowned: foe(man('Noel', 41, { skin: '#6f8f94', cloth: '#35525c', trousers: '#2a3f47', longHair: true, hair: '#2f463f', wet: true }, { dead: true }),
    [move('raised', 'bash'), move('low', 'sweep'), move('breathe', 'breathe', { breathes: WATER }), move('rest')], 'prone', { blood: WATER }),
  headsman: foe(man('Bourreau', 45, { cloth: '#4a3a36', helm: 'sack', build: 'orc', trousers: BLACK }, { dead: true }),
    [move('raised', 'strike'), move('wide', 'sweep'), move('reach', 'grab', EMPTY), move('point')], 'kneel', { weapon: 'axe' }),
  ice_knight: foe(man('Chevalier', 38, { plume: '#cfe4ea', shield: '#46586b' }, { dead: true, armour: 'frozen' }),
    [move('rush', 'thrust'), move('raised', 'strike'), move('shove', 'bash'), move('weary')], 'kneel', { weapon: 'ice_sword', blood: ICE }),

  // the living
  bandit: foe(man('Bandit', 32, { helm: 'hood', hood: '#6a5a46', cloth: '#7a4d3e', cloak: '#54463a', beard: true, hair: '#3d2f2c', skin: '#d0a98c' }),
    [move('raised', 'strike'), move('point', 'strike'), move('throwing', 'bash', { ...EMPTY, throws: ['#93a0a3'] }), move('rest')], 'beg', { weapon: 'cudgel' }),
  servant: foe(man('Valet', 30, { plume: '#6a5a78' }, { armour: 'plate' }),
    [move('raised', 'strike'), move('aim', 'thrust'), move('shove', 'bash'), move('hands')], 'fall', { weapon: 'sword' }),
  butcher: foe(man('Boucher', 46, { build: 'orc', apron: '#c9b0a0', cloth: '#8a4a44', bald: true, beard: true, hair: '#3d2f2c' }),
    [move('raised', 'strike'), move('claws', 'grab', EMPTY), move('throwing', 'strike', { weapon: 'stool', throws: ['#86694f', '#5d4836'] }), move('hands', null, { ...EMPTY, turned: true })], 'fall', { weapon: 'cleaver' }),
  brother: foe(man('Aine', 27, { cloth: '#a89c82', trousers: '#5d4836', hair: '#c69a5a' }),
    [move('boxer', 'thrust'), move('throwing', 'bash', { throws: HAY }), move('reach', 'grab')], 'ground'),
  wrestler: foe(man('Lutteur', 35, { build: 'orc', cloth: '#d0a98c', skin: '#d0a98c', trousers: '#8a4a44', bald: true, beard: true, hair: '#3d2f2c' }),
    [move('open', 'grab'), move('low', 'sweep'), move('raised', 'bash'), move('cheer', null, { turned: true })], 'prone'),
  duellist: foe(man('Duelliste', 44, { cloth: BLACK, cloak: '#54415c', helm: 'feather', beard: true, hair: '#3d2f2c' }),
    [move('aim', 'thrust'), move('stand', 'thrust'), move('guard', 'thrust'), move('inspect', null, { weapon: 'book' })], 'inspect', { weapon: 'rapier' }),
  avenger: foe(woman('Vengeresse', 23, { cloth: '#8a5a52', short: true, hair: '#a86a42' }),
    [move('raised', 'strike'), move('wide', 'sweep'), move('rush', 'strike'), move('weary')], 'inspect', { weapon: 'axe' }),
  sibling: foe(man('Frere', 35),
    [move('bear', 'strike', { weapon: 'poker' }), move('claws', 'grab'), move('throwing', 'strike', { weapon: 'bottle', throws: ['#e3e6de', '#cbb894'] }), move('stand')], 'ground'),
  highwayman: foe(man('Chef', 43, { cloth: '#54483c', cloak: '#6b6354', helm: 'feather', hood: '#8a4a44', beard: true, build: 'orc', hair: '#3d2f2c' }),
    [move('raised', 'strike'), move('guard', 'strike', { weapon: 'torch' }), move('point', 'strike'), move('rest')], 'ground', { weapon: 'cudgel' }),
  pikeman: foe(man('Piquier', 29, { helm: 'kettle' }, { armour: 'padded' }),
    [move('rush', 'thrust'), move('aim', 'sweep'), move('guard', 'thrust', { weapon: 'knife' }), move('hands', null, EMPTY)], 'beg', { weapon: 'spear' }),

  // more of the dead
  fallen_soldier: foe(man('Soldat', 26, { arrow: true, helm: 'kettle' }, { dead: true, armour: 'old_mail' }),
    [move('raised', 'strike'), move('walkA', 'strike'), move('reach', 'grab', EMPTY), move('stand', null, { turned: true })], 'fall', { weapon: 'rusty_sword' }),
  barefoot_tanner: foe(man('Tanneur', 49, { apron: '#5d4836', cloth: '#8a806b', boots: '#93a59f', bald: true }, { dead: true }),
    [move('raised', 'strike'), move('low', 'grab', EMPTY), move('rush', 'bash'), move('weary')], 'ground', { weapon: 'knife' }),
  dead_sergeant: foe(man('Sergent', 51, { cloth: '#8a4a44', helm: 'kettle', beard: true, shield: '#54636d' }, { dead: true }),
    [move('raised', 'strike'), move('aim', 'thrust'), move('reach', 'grab', EMPTY), move('point', null, { turned: true })], 'fall', { weapon: 'sword' }),
  dead_dean: foe(man('Doyen', 82, { cloth: BLACK, long: true, helm: 'hat', hood: '#1f272d', beard: true, hair: '#cfd4cc' }, { dead: true }),
    [move('raised', 'strike'), move('scoop', 'strike', { throws: EARTH }), move('wide', 'sweep'), move('inspect', null, { weapon: 'book' })], 'fall', { weapon: 'spade' }),
  dead_ploughman: foe(man('Laboureur', 48, { cloth: '#86795a', helm: 'hat', hood: '#a8935c' }, { dead: true }),
    [move('raised', 'strike'), move('push', 'bash', { weapon: 'plough' }), move('open', 'grab', EMPTY), move('lookup')], 'fall', { weapon: 'fork' }),
  old_king: foe(man('Roi', 78, { build: 'king', cloth: '#6a4a72', long: true, cloak: '#8a4a44', helm: 'crown', beard: true, hair: '#e3e6de' }, { dead: true }),
    [move('raised', 'strike'), move('reach', 'grab', EMPTY), move('wide', 'sweep'), move('weary', null, { turned: true })], 'kneel', { weapon: 'sceptre' }),
  hill_sentinel: foe(woman('Sentinelle', 28, { helm: 'kettle', cloak: '#46586b' }, { dead: true, armour: 'mail' }),
    [move('aim', 'thrust'), move('wide', 'sweep'), move('claws', 'grab', EMPTY), move('lookup')], 'ground', { weapon: 'spear' }),
  first_digger: foe(man('Fossoyeur', 57, { cloth: '#3f4a52', long: true, helm: 'hood', hood: '#2f3e49', ribs: true }, { dead: true }),
    [move('raised', 'strike'), move('parry', 'bash'), move('guard', 'strike'), move('stand', null, { turned: true })], 'ground', { weapon: 'spade' }),
};
