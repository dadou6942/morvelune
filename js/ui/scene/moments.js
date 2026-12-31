// The great moments of a life, played in the picture that will stay on the screen: a year
// that goes by, a birth, a wedding, a death, an heir who takes over, the end of a lineage.
// The words are already there to be read, and one touch goes to the end.

import { heroOf } from './cast.js';

const WALK = ['walkA', 'walkB', 'walkC', 'walkD'];
const DUST = ['#e6e7dc', '#bcc3bc', '#8a969b'];
const GOLD = ['#fbeab0', '#f0c36a', '#e6e7dc'];
const PETALS = ['#e6e7dc', '#d8b45c', '#c25a43', '#cbb894'];
const EARTH = ['#e6e7dc', '#5d4836', '#86694f'];
const NIGHT = 0.92;

// What there is to play between two states of the game, or null. `before` is null when
// nothing was on the screen.
export function momentOf(before, { phase, age, result, lineage }) {
  if (before && lineage.generation > before.lineage.generation) return 'heir';
  if (phase === 'birth') return 'birth';
  if (phase === 'dead') return 'death';
  if (phase === 'outcome') {
    // Those who fall in a fight have already been seen falling.
    if (result.fatal) return result.fatal.pallor || result.from?.foe ? null : 'collapse';
    return result.from?.moment ?? null;
  }
  return before && age > before.age ? 'year' : null;
}

// Night falls on the picture before these, and the next one is found behind it.
const AFTER_NIGHT = ['year', 'death', 'heir', 'wedding', 'child_wedding'];

export function createMoments(stage) {
  const { motion, veil } = stage;
  const walk = (actor, from, to, steps, ms) => stage.move(actor, Array.from({ length: steps }, (_, i) =>
    ({ to: { pose: WALK[i % 4], dx: from + ((to - from) * (i + 1)) / steps }, ms, by: 'line' })));
  const chest = (actor) => [actor.x + actor.dx, stage.scenery.floor - 20];
  const lift = (ms, to = 0) => motion.move(veil, [{ to: { dark: to }, ms }]);
  const calm = (ms) => motion.move(veil, [{ to: { wind: 0 }, ms }]);

  // Resolves when it is dark.
  function nightFalls(moment) {
    if (!AFTER_NIGHT.includes(moment)) return Promise.resolve();
    return Promise.all([
      motion.move(veil, [{ to: { dark: NIGHT }, ms: 240, by: 'in' }]),
      moment === 'year' && motion.move(veil, [{ to: { wind: 1 }, ms: 240 }]),
    ]);
  }

  const cradle = (parent, others = []) => [
    () => {
      Object.assign(parent, { weapon: 'fists', stance: parent.poseOf('stand') });
      return motion.wait(140);
    },
    () => {
      motion.burst(...chest(parent), GOLD, 36, { speed: 32, up: 14, weight: 14, life: 1.1 });
      return Promise.all([
        lift(420),
        stage.move(parent, [{ to: { weapon: 'bundle' }, ms: 1 }, { to: { pose: 'present' }, ms: 260 }, { to: {}, ms: 420 }, { to: { pose: 'cradle' }, ms: 300 }]),
        ...others.map((actor) => stage.move(actor, [{ to: {}, ms: 200 }, { to: { pose: 'cheer' }, ms: 240 }, { to: {}, ms: 360 }, { to: { pose: 'stand' }, ms: 240 }])),
      ]);
    },
  ];

  const wedding = () => {
    const [left, right] = stage.couple;
    const petals = () => { for (const share of [0.3, 0.45, 0.6, 0.72]) motion.burst(stage.canvas.width * share, stage.scenery.floor - 44, PETALS, 12, { speed: 18, up: 0, weight: 12, life: 1.6 }); };
    Object.assign(left, { dx: -22 });
    Object.assign(right, { dx: 22 });
    return [
      () => Promise.all([lift(320), walk(left, -22, 0, 6, 80), walk(right, 22, 0, 6, 80)]),
      () => {
        petals();
        return Promise.all([left, right].map((actor) => stage.move(actor, [{ to: { pose: 'together' }, ms: 220 }, { to: {}, ms: 500 }])));
      },
    ];
  };

  // The body goes to dust, the stone comes out of the ground. When nobody is left to
  // light it, the graveyard stays in the dark.
  const grave = ({ life }) => {
    const { dusk } = stage;
    const [stone] = stage.actors;
    const body = stage.enter(heroOf(life, { pose: 'fall' }), { x: stone.x + 4, weapon: 'fists' });
    Object.assign(stone, { rise: 0 });
    stage.dusk = 0;
    return [
      () => lift(300),
      () => {
        motion.burst(body.x, stage.scenery.floor - 4, DUST, 46, { speed: 24, up: 14, weight: 20, life: 1.1, wind: 16 });
        return stage.move(body, [{ to: { fade: 1 }, ms: 620, by: 'line' }]);
      },
      () => stage.move(stone, [{ to: { rise: 1 }, ms: 460, by: 'in' }]),
      () => {
        motion.shake(1);
        motion.burst(stone.x, stage.scenery.floor - 2, EARTH, 16, { speed: 24, up: 8, life: 0.5 });
        return dusk ? motion.move(stage, [{ to: { dusk }, ms: 900 }]) : motion.wait(120);
      },
    ];
  };

  // Those whom the dust takes walk away and are gone.
  const takenAway = ({ life }) => {
    const [tracks] = stage.actors;
    const gone = stage.enter(heroOf(life), { x: tracks.x - 14, weapon: 'fists' });
    tracks.hidden = true;
    veil.wind = 0.6;
    return [
      () => lift(300),
      () => {
        tracks.hidden = false;
        motion.burst(gone.x + 14, stage.scenery.floor - 16, DUST, 60, { speed: 22, up: 8, weight: 6, life: 1.6, wind: 26 });
        return Promise.all([walk(gone, 0, 34, 10, 120), stage.move(gone, [{ to: {}, ms: 300 }, { to: { fade: 1 }, ms: 900, by: 'line' }])]);
      },
      () => calm(400),
    ];
  };

  // Along the path to the grave, a moment there, then what was left there is theirs.
  const heir = () => {
    const { hero } = stage;
    const { weapon, slung } = hero;
    const start = -hero.x - 12;
    Object.assign(hero, { dx: start, weapon: 'fists' });
    const inherits = weapon !== 'fists';
    return [
      () => Promise.all([lift(320), walk(hero, start, 0, 8, 90)]),
      () => stage.move(hero, [{ to: { pose: inherits ? 'scoop' : 'weary' }, ms: 240 }, { to: {}, ms: 240 }]),
      () => stage.move(hero, inherits
        ? [{ to: { weapon, slung: false, pose: 'raised' }, ms: 260 }, { to: {}, ms: 260 }, { to: { pose: 'stand', slung }, ms: 200 }]
        : [{ to: { pose: 'stand' }, ms: 260 }]),
    ];
  };

  const collapse = () => {
    const { hero } = stage;
    Object.assign(hero, { stance: hero.poseOf('weary') });
    return [
      () => stage.move(hero, [{ to: {}, ms: 200 }, { to: { pose: 'kneel' }, ms: 280 }, { to: {}, ms: 160 }, { to: { pose: 'fall' }, ms: 260, by: 'in' }]),
      () => {
        motion.shake(2);
        motion.burst(hero.x, stage.scenery.floor - 2, DUST, 16, { speed: 26, up: 8, life: 0.5 });
        return motion.wait(200);
      },
    ];
  };

  const SCRIPTS = {
    year: () => [() => motion.wait(280), () => Promise.all([lift(380), calm(380)])],
    birth: () => {
      const [parent] = stage.actors;
      return cradle(parent);
    },
    newborn: () => cradle(stage.hero, stage.actors.filter(({ id }) => id === 'spouse')),
    wedding,
    child_wedding: wedding,
    death: (told) => (told.life.death.pallor ? takenAway(told) : grave(told)),
    heir,
    collapse,
  };

  // Plays `moment` on the scene that has just been shown, and stops if another one comes.
  async function play(moment, life) {
    const { shown } = stage;
    stage.prepare();
    if (moment === 'birth') veil.dark = NIGHT;
    for (const step of SCRIPTS[moment]({ life })) {
      await step();
      if (stage.shown !== shown) break;
    }
    stage.clear();
  }

  return { nightFalls, play };
}
