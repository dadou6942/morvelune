// Who and what is in the picture. Reads a life, and answers with plain data: the place,
// the sky, the character and those around them. Nothing here touches the page.

import { currentFoe } from '../../engine/combat.js';
import { findPerson } from '../../engine/family.js';
import { FOES, FOLK } from './folk.js';
import { PROPS } from './props.js';

export const PLACES = {
  hill: 'Le village vu de la colline, sous une lune qui s’effrite',
  road: 'Une route enneigée entre deux montagnes',
  field: 'Un champ sous la poussière, avec un moulin',
  wood: 'Le bois des pendus',
  graveyard: 'Le cimetière, une tombe ouverte et une lanterne',
  river: 'La rivière gelée et son vieux pont',
  market: 'La place du marché, le soir',
  doorstep: 'Devant une maison du village',
  camp: 'Un camp de soldats autour d’un feu',
  home: 'Une pièce avec une cheminée et un lit',
  tavern: 'La taverne',
  forge: 'La forge',
  chapel: 'L’intérieur du temple',
  palace: 'Une grande salle, avec un trône',
  archive: 'Une salle pleine de registres',
  crypt: 'Une cave où l’on range les cercueils',
  shop: 'Une boutique, son comptoir et ses étagères',
};

// Family parts that an event may ask for, besides those of its own "cast".
const HOUSEHOLD = ['guardian', 'elder', 'parent'];
const RELATIVES = [...HOUSEHOLD, 'spouse'];
export const isKnown = (id, event = {}) => {
  const [name] = id.split(':');
  return Boolean(FOLK[name] ?? FOES[name] ?? PROPS[name]) || RELATIVES.includes(name) || Boolean(event.cast?.[name]);
};

const picture = ({ name, race, gender, age }, more = {}) => ({ name, race, gender, age, ...more });

// Those of the household have a name but no age of their own in a life: they look the part.
function household(life, content, role) {
  const origin = content.origins.find(({ id }) => id === life.character.origin);
  const { race } = life.character;
  if (role === 'guardian' && !life.home) return { name: origin.guardian, race, gender: /^(ta|la|sa) /.test(origin.guardian) ? 'female' : 'male', age: 38 };
  if (role === 'elder' && !life.home) return { name: origin.elder, race, gender: /^(ton|le|son) /.test(origin.elder) ? 'male' : 'female', age: 72, dead: true };
  const { parent = 'Aldric', parentGender = 'male', guardian = parent, elder = parent } = life.home ?? {};
  if (role === 'guardian') return { name: guardian, race, gender: /^(ta|la|sa) /.test(guardian) ? 'female' : 'male', age: 40 };
  if (role === 'elder') return { name: elder, race, gender: /^(ton|le|son) /.test(elder) ? 'male' : 'female', age: 72, dead: true };
  return { name: parent, race, gender: parentGender, age: 66, dead: true };
}

// "spouse", "priest", "coffin" or "child:fall", as events write it. `cast` says who plays each part.
function figureOf(life, content, id, cast = {}) {
  const [name, pose] = id.split(':');
  if (PROPS[name]) return { id: name, prop: true };
  const known = FOLK[name] ?? FOES[name];
  const relative = findPerson(life, cast[name]) ?? (name === 'spouse' ? life.family.spouse : null);
  const holding = pose === 'cradle' ? { weapon: 'bundle' } : {};
  if (HOUSEHOLD.includes(name)) return { id: name, who: household(life, content, name), pose: pose ?? (name === 'guardian' ? 'stand' : 'sit'), ...holding };
  if (relative) return { id: name, who: picture(relative, { dead: name === 'late' }), pose: pose ?? 'stand', ...holding };
  return known ? { id: name, ...known, pose: pose ?? known.pose, ...holding } : null;
}

export function heroOf(life, { pose = 'stand', slung = true } = {}) {
  return {
    hero: true,
    who: picture({ ...life.character, age: life.age }, { pallor: life.stats.corruption, armour: life.gear.armour?.id ?? null }),
    weapon: life.gear.weapon?.id ?? 'fists',
    pose,
    slung,
  };
}

const lost = (changes, id) => -(changes.find(({ stat }) => stat === id)?.delta ?? 0);

function outcomePose({ fatal, kind, check, changes }) {
  if (fatal) return 'fall';
  if (lost(changes, 'health') >= 10) return 'rest';
  return check && kind === 'failure' ? 'weary' : 'stand';
}

// One's own brother or sister is drawn as they are, not as any foe.
export function foeOf(life, id, cast) {
  const relative = id === 'sibling' && findPerson(life, cast?.sibling);
  return { id, foe: true, ...FOES[id], ...(relative && { who: picture(relative) }) };
}

export function sceneFor(life, content) {
  const { age, phase, result } = life;
  const scene = {
    place: 'hill',
    decay: 0.3 + (Math.min(age, 75) / 75) * 0.6,
    pallor: life.stats.corruption,
    sky: life.lineage.notebook.ending?.id ?? null,
    hero: heroOf(life),
    others: [],
  };
  const draw = (ids, cast) => ids.map((id) => figureOf(life, content, id, cast)).filter(Boolean);

  if (phase === 'birth') {
    return age > 0 ? { ...scene, place: 'graveyard', others: draw(['mound']) }
      : { ...scene, place: 'home', hero: null, others: draw(['guardian:cradle', 'midwife']) };
  }
  if (phase === 'dead') {
    // Those whom the dust takes walk away, and nobody digs a grave for them.
    return life.death.pallor ? { ...scene, hero: heroOf(life, { pose: 'walkA' }) }
      : { ...scene, place: 'graveyard', hero: null, others: draw(['mound']) };
  }
  if (phase === 'actions') return scene;

  const { eventId, cast, foe = null } = life.current ?? result.from ?? {};
  const event = content.events.find(({ id }) => id === eventId);
  if (phase === 'outcome') {
    scene.hero = heroOf(life, { pose: outcomePose(result), slung: !foe });
    // Without an event, one has arrived in a town, or the year itself was the last.
    if (!event) return { ...scene, place: result.fatal?.pallor ? 'hill' : result.fatal ? 'home' : 'market' };
  }
  scene.place = event.place;
  if (phase === 'fight') {
    return { ...scene, hero: heroOf(life, { pose: 'guard', slung: false }), others: [foeOf(life, currentFoe(life, content, event).id, cast)] };
  }
  scene.others = draw(event.with ?? [], cast);
  if (!foe) return scene;
  // After a fight, only the foe is left in front of the character: on the ground, or gone.
  const beaten = { ...foeOf(life, foe, cast), pose: result.kind === 'won' ? 'fall' : 'stand' };
  return { ...scene, others: result.kind === 'fled' ? [] : [beaten] };
}
