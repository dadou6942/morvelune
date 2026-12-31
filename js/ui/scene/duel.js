// A round of a fight, played in the picture: the stance one takes, the blow given,
// the blow received, and whoever falls. Less than two seconds, and one can skip it.

import { FOES } from './foes.js';

const SWUNG = ['cudgel', 'spade', 'axe', 'scythe', 'hammer', 'stool', 'tree', 'poker', 'sceptre'];
const REACH = { spear: 34, fork: 31, scythe: 29, sword: 28, ice_sword: 28, rusty_sword: 28, rapier: 29, spade: 29, axe: 28, hammer: 28, plough: 27, tree: 32 };
const BLOOD = ['#9c3c34', '#c25a43', '#6d2a26'];
const DUST = ['#e6e7dc', '#bcc3bc', '#8a969b'];
const SPARKS = ['#fbeab0', '#f0c36a', '#e6e7dc'];
const CLOSE = 24; // between two bodies, with bare hands
const LARGER = 8; // a body wider than this keeps others further away
const WALK = ['walkA', 'walkB', 'walkC', 'walkD'];

const STANCES = { strike: 'raised', feint: 'dodge', parry: 'parry', calm: 'hands', flee: 'guard' };

// `tell({ side, text, harm })` is called when a blow lands: 'you' or 'foe', the words
// that rise above them, and what they lose.
export function createDuel(stage, tell) {
  const away = (from, to, weapon) => Math.max(0, Math.abs(to.x + to.dx - from.x) - (REACH[weapon] ?? CLOSE) - (from.half + to.half - 2 * LARGER));
  const chest = (actor) => [actor.x + actor.dx, stage.scenery.floor - 17];
  const { motion } = stage;

  // Taken while the cursor of the draw is still running.
  function ready(way) {
    const { hero } = stage;
    if (hero && STANCES[way]) stage.move(hero, [{ to: { pose: STANCES[way], dx: way === 'strike' ? -3 : 0 }, ms: 170 }]);
  }

  function stagger(actor, colors, back) {
    const [x, y] = chest(actor);
    motion.burst(x - Math.sign(back) * 4, y, colors, 16, { speed: 34, up: 20 });
    motion.shake(2);
    return stage.move(actor, [
      { to: { flash: 1 }, ms: 1 },
      { to: { pose: 'hurt', dx: actor.dx + back }, ms: 90 },
      { to: { flash: 0, dx: actor.dx + back * 0.4 }, ms: 160 },
    ]);
  }

  const missed = (actor, back) => stage.move(actor, [{ to: { pose: 'dodge', dx: actor.dx + back }, ms: 130 }, { to: {}, ms: 90 }]);

  async function yourBlow({ hit, dealt, blood, quick }) {
    const { hero, foe } = stage;
    const pose = SWUNG.includes(hero.weapon) && !quick ? 'strike' : 'thrust';
    await stage.move(hero, [
      { to: quick ? { pose: 'dodge', dx: -8 } : { pose: 'raised', dx: -3 }, ms: 90 },
      { to: { pose, dx: away(hero, foe, hero.weapon) - (hit ? 0 : 4) }, ms: 120, by: 'in' },
    ]);
    if (!hit) {
      tell({ side: 'foe', text: 'Raté' });
      await missed(foe, 12);
      return;
    }
    tell({ side: 'foe', text: `−${dealt}`, harm: dealt });
    await stagger(foe, blood, 7);
  }

  // On someone who had given up.
  async function lastBlow({ blood }) {
    const { hero, foe } = stage;
    await stage.move(hero, [{ to: { pose: 'raised', dx: 0 }, ms: 260 }, { to: { pose: 'strike', dx: away(hero, foe, hero.weapon) }, ms: 130, by: 'in' }]);
    motion.burst(...chest(foe), blood, 20, { speed: 30, up: 16 });
    motion.shake(2);
    await stage.move(foe, [{ to: { pose: 'fall' }, ms: 280, by: 'in' }]);
  }

  async function thrown(from, to, colors) {
    const [x, y] = chest(from);
    const stone = { x: x - 8, y: y - 12 };
    const paint = (px) => {
      px(stone.x, stone.y, colors[0], 4, 3);
      px(stone.x + 1, stone.y + 1, colors.at(-1), 3, 2);
    };
    stage.extras.add(paint);
    await motion.move(stone, [{ to: { x: chest(to)[0] + 2, y: y - 2 }, ms: 220, by: 'line' }]);
    stage.extras.delete(paint);
    motion.burst(stone.x, stone.y, colors, 12, { speed: 30 });
  }

  async function itsBlow(move, { harm, parried }) {
    const { hero, foe } = stage;
    foe.turned = false;
    if (move.throws) await thrown(foe, hero, move.throws);
    if (move.breathes) {
      const [x, y] = chest(foe);
      motion.burst(x - foe.half, y - 10, move.breathes, 70, { speed: 40, up: -2, weight: 6, life: 1, wind: -46 });
      await stage.move(foe, [{ to: { pose: move.blow }, ms: 300 }]);
    } else {
      await stage.move(foe, [{ to: { pose: move.blow, dx: -away(foe, hero, foe.weapon) }, ms: 150, by: 'in' }]);
    }
    if (parried) {
      const [x, y] = chest(hero);
      motion.burst(x + 10, y - 4, SPARKS, 14, { speed: 46, up: 10, life: 0.35 });
      motion.shake(1);
      tell({ side: 'you', text: 'Paré' });
      await stage.move(foe, [{ to: { dx: foe.dx + 9 }, ms: 160 }]);
      return;
    }
    tell({ side: 'you', text: harm ? `−${harm}` : 'Sans effet', harm });
    await (harm ? stagger(hero, BLOOD, -7) : missed(hero, -6));
  }

  async function falls(actor, pose, { heavy, crumbles, blood } = {}) {
    await stage.move(actor, [{ to: { pose: actor.poses.kneel ? 'kneel' : 'rest', weapon: 'fists' }, ms: 240 }]);
    if (pose !== 'kneel') await stage.move(actor, [{ to: { pose, dy: 0 }, ms: 260, by: 'in' }]);
    motion.shake(heavy ? 4 : 2);
    if (!crumbles) {
      motion.burst(actor.x + actor.dx, stage.scenery.floor - 2, DUST, 14, { speed: 26, up: 8, life: 0.5 });
      return;
    }
    motion.burst(actor.x + actor.dx, stage.scenery.floor - 18, blood, 90, { speed: 50, up: 14, life: 1.1 });
    await stage.move(actor, [{ to: { fade: 1 }, ms: 650, by: 'line' }]);
  }

  async function runsAway(hero, far, steps = 5) {
    hero.turned = true;
    const from = hero.dx;
    for (let i = 1; i <= steps; i += 1) await stage.move(hero, [{ to: { pose: WALK[i % 4], dx: from - (far * i) / steps }, ms: 80, by: 'line' }]);
  }

  // round: what was chosen (`way`), whether it worked, what each side lost, and how the
  // fight ends, or null. `move` is the blow that was announced, `next` the picture to come.
  async function play({ way, success, dealt = 0, harm = 0, ending, move: at, next }) {
    const { hero, foe } = stage;
    if (!hero || !foe || !stage.scenery) return;
    const looks = FOES[foe.id];
    const move = looks.moves[at];
    const attacks = move?.blow && (ending === null || ending === 'lost');

    if (way === 'strike') {
      await yourBlow({ hit: success, dealt, blood: looks.blood });
      if (attacks) await itsBlow(move, { harm });
    } else if (way === 'feint') {
      await yourBlow({ hit: success, dealt, blood: looks.blood, quick: true });
      if (attacks && !success) await itsBlow(move, { harm });
    } else if (way === 'parry') {
      if (attacks) await itsBlow(move, { harm, parried: success });
    } else if (way === 'flee') {
      if (ending === 'fled') await runsAway(hero, hero.x + 12);
      else {
        await runsAway(hero, 10, 2);
        if (attacks) await itsBlow(move, { harm });
        hero.turned = false;
      }
    } else if (way === 'calm') {
      if (attacks && !success) await itsBlow(move, { harm });
    } else if (way === 'yield') {
      await stage.move(hero, [{ to: { pose: 'beg', weapon: 'fists' }, ms: 300 }]);
    } else if (next.others[0]?.pose === 'fall') await lastBlow(looks);

    // Everyone takes the place they have in the picture to come.
    const [it] = next.others;
    if (it) foe.turned = it.turned;
    const down = way !== 'mercy' && (ending === 'won' || ending === 'calmed');
    if (ending === 'lost') await falls(hero, 'fall');
    if (down) await falls(foe, looks.down, looks);
    await Promise.all([
      ending !== 'fled' && ending !== 'lost' && stage.move(hero, [{ to: { pose: next.hero.pose, dx: 0, dy: 0 }, ms: 200 }]),
      it && !down && stage.move(foe, [{ to: { pose: it.pose, weapon: it.weapon, dx: 0, dy: 0 }, ms: 220 }]),
      it && down && stage.move(foe, [{ to: { dx: 0 }, ms: 200 }]),
    ]);
  }

  return { ready, play };
}
