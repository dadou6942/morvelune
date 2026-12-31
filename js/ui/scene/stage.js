// Shows a scene on a canvas: a place, the people and things in it, the character.
// What stays still is painted once; the flames, the dust and those who breathe are
// painted again about ten times a second, and more often when someone moves.

import { BEAST_POSES, makeBeast } from './beast.js';
import { FOLK } from './folk.js';
import { makeFigure, paintFigure, POSES } from './figure.js';
import { INDOORS } from './indoors.js';
import { OUTDOORS } from './outdoors.js';
import { PLACES } from './cast.js';
import { Motion } from './motion.js';
import { PROPS } from './props.js';
import { penOf, WOOD } from './brushes.js';
import { dither } from '../pixels.js';

const PAINTERS = { ...OUTDOORS, ...INDOORS };
const SHADOW = '#1a242c';
const HALF = 8; // half of the room a person takes
const STILL = 95; // milliseconds between two frames when nobody moves
const MOVING = 30;
const DUEL_GAP = 64; // the most there is between two who fight
const COUPLE = 8; // from the middle of the picture to each of two who are together
const VEIL = '#10171d';
const WIND = ['#e6e7dc', '#8a969b', '#8a969b'];
const LEVELS = 16;

// Pixels are as large as they can be, as long as a person and some sky fit in the height.
function scaleFor(width, height) {
  if (width > 560 && height / 4 >= 50) return 4;
  return height / 3 >= 44 ? 3 : 2;
}

// Two who fight are seen from closer, when there is room for their weapons. The words
// below change with each round, and the height with them: the scale moves as little as it can.
function duelScale(width, height, { tall, last }) {
  const fits = (scale, need) => width / scale >= 96 && height / scale >= need;
  if (last && fits(last, tall - 12) && !fits(last + 1, tall + 10)) return last;
  return [4, 3].find((scale) => fits(scale, tall)) ?? 2;
}

// Darkness by dots, from 0 (nothing) to 16 (everything), as patterns to fill the picture with.
const shades = [];
function shadeOf(ctx, level) {
  if (!shades[level]) {
    const tile = document.createElement('canvas');
    tile.width = 4;
    tile.height = 4;
    const px = penOf(tile.getContext('2d'));
    for (let i = 0; i < LEVELS; i += 1) if (dither(i % 4, i >> 2) < level / LEVELS) px(i % 4, i >> 2, VEIL);
    shades[level] = ctx.createPattern(tile, 'repeat');
  }
  return shades[level];
}

// How much room the larger ones take, and how high the picture must be to show them whole.
const BUILDS = { giant: 14, ogre: 11, king: 10 };
const HEIGHTS = { giant: 72, king: 62 };

// Someone or something in the picture. x is their place, dx and dy how far they are from it.
// The last drawings are kept: someone who only breathes has two of them.
class Actor {
  constructor({ who, beast, prop, pose, weapon = 'fists', slung = false, turned = false, hero = false, foe = false, id }) {
    Object.assign(this, { id, hero, foe, weapon, slung, turned, dx: 0, dy: 0, flash: 0, fade: 0, rise: 1, hidden: false });
    if (prop) Object.assign(this, { half: PROPS[id].wide / 2, prop: PROPS[id].paint });
    else {
      this.poses = beast ? BEAST_POSES : POSES;
      this.draw = beast ? makeBeast(beast) : makeFigure(who);
      this.half = beast ? 14 : BUILDS[who.look?.build] ?? HALF;
      this.tall = HEIGHTS[who?.look?.build] ?? 54;
      this.stance = this.poseOf(pose);
    }
  }

  poseOf(name) { return this.poses[name] ?? this.poses.guard; }

  get seated() { return this.stance === POSES.sit || this.stance === POSES.slump; }

  sprite(breath) {
    const { stance, weapon, slung, flash } = this;
    const mirror = this.mirror !== this.turned;
    const key = [mirror, weapon, slung, flash > 0.5].join();
    if (stance !== this.drawnStance || key !== this.drawnKey) Object.assign(this, { drawn: new Map(), drawnStance: stance, drawnKey: key });
    if (!this.drawn.has(breath)) this.drawn.set(breath, this.draw(stance, { mirror, weapon, slung, breath, flash: flash > 0.5 }));
    return this.drawn.get(breath);
  }
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.passers = new Map();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.motion = new Motion();
    this.extras = new Set(); // what flies through the picture: functions that paint
    this.veil = { dark: 0, wind: 0 }; // a night that goes by, from one scene to the next
    this.shown = 0;
    this.lastFrame = 0;
    const loop = (time) => {
      if (!canvas.isConnected) this.lastFrame = 0;
      else if (time - this.lastFrame > (this.motion.busy ? MOVING : STILL) && !(this.still.matches && this.painted && !this.motion.busy)) {
        this.lastFrame = time;
        this.motion.step(time, this.scenery?.floor ?? 0);
        this.paint(time / 1000);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // place: one of PLACES; decay: 0 (whole moon) to 1 (gone); pallor: 0 to 100;
  // sky: how the long quest ended, or null; hero and others: see cast.js;
  // quiet: how much of the width stays free of falling dust, at the top left;
  // duel: the character and a foe, face to face; couple: the names of two who stand
  // together; dusk: 0 to 1, how dark it is for good
  show({ hero = null, others = [], quiet = 0, duel = false, couple = null, dusk = 0, ...state }) {
    this.shown += 1;
    this.motion.settle();
    this.motion.hurry = false;
    this.extras.clear();
    const same = this.backdrop && JSON.stringify({ ...state, quiet }) === JSON.stringify(this.state) && duel === this.duel;
    this.state = { ...state, quiet };
    this.duel = duel;
    this.dusk = dusk;
    this.actors = [...others, hero].filter(Boolean).map((actor) => new Actor(actor));
    this.couple = couple?.map((name) => (name === 'hero' ? this.hero : this.actors.find(({ id }) => id === name)));
    if (same) this.arrange(this.canvas.width);
    else this.backdrop = null;
    this.painted = false;
    this.resize();
    this.canvas.setAttribute('aria-label', PLACES[state.place]);
  }

  // Finds everyone's place now, before the first frame.
  prepare() { if (!this.backdrop) this.paint(performance.now() / 1000); }

  // Lets the day come back at once, whatever was going on.
  clear() { Object.assign(this.veil, { dark: 0, wind: 0 }); }

  // Someone who is only passing: they are not in the scene that was asked for.
  enter(look, { x, ...more }) {
    const actor = Object.assign(new Actor(look), { mirror: false, guest: x / this.canvas.width, x, ...more });
    this.actors.push(actor);
    return actor;
  }

  get hero() { return this.actors.find(({ hero }) => hero); }

  get foe() { return this.actors.find(({ foe }) => foe); }

  // Moves someone. Poses are given by name.
  move(actor, steps) {
    return this.motion.move(actor, steps.map(({ to: { pose, ...to }, ...step }) => ({ ...step, to: pose ? { ...to, stance: actor.poseOf(pose) } : to })));
  }

  // Where someone's head is, as shares of the picture.
  spotOf(actor) {
    const { width, height } = this.canvas;
    const { floor = height } = this.scenery ?? {};
    return { left: (actor.x + actor.dx) / width, top: (floor + actor.dy + (actor.draw ? actor.sprite(0).top : -20)) / height };
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = this.duel ? duelScale(width, height, { tall: this.foe?.tall ?? 54, last: this.duelScale }) : scaleFor(width, height);
    this.duelScale = this.duel ? scale : null;
    const w = Math.ceil(width / scale);
    const h = Math.ceil(height / scale);
    if (w === this.canvas.width && h === this.canvas.height) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.backdrop = null;
    this.paint(performance.now() / 1000); // resizing empties a canvas
  }

  // The character on the left, the others in front of them, and whoever finds no room behind.
  arrange(w) {
    for (const actor of this.actors) if (actor.guest !== undefined) actor.x = actor.guest * w;
    if (this.couple) {
      const [left, right] = this.couple;
      Object.assign(left, { x: w / 2 - COUPLE, mirror: false });
      Object.assign(right, { x: w / 2 + COUPLE, mirror: true });
      const { hero } = this;
      if (hero !== left) Object.assign(hero, { x: Math.max(HALF, w * 0.22), mirror: false });
      const [witness] = this.actors.filter((actor) => actor !== hero && !this.couple.includes(actor));
      if (witness) Object.assign(witness, { x: w * 0.78, mirror: true });
      return;
    }
    if (this.duel) {
      const { hero, foe } = this;
      const gap = Math.min(DUEL_GAP, w * 0.44) + (foe ? foe.half - HALF : 0);
      Object.assign(hero, { x: (w - gap) / 2, mirror: false });
      if (foe) Object.assign(foe, { x: (w + gap) / 2, mirror: true });
      return;
    }
    const [first, ...rest] = this.scenery.spots.map((share) => share * w);
    const [behind] = rest.splice(-1);
    const { hero } = this;
    if (hero) Object.assign(hero, { x: first, mirror: false });
    let edge = first + (hero ? HALF : -HALF * 2);
    let behindTaken = false;
    this.actors.filter((actor) => actor !== hero && actor.guest === undefined).forEach((actor, index) => {
      const x = Math.max(rest[index] ?? 0, edge + actor.half + 1);
      const fits = x + actor.half * 0.6 < w;
      if (fits || behindTaken) Object.assign(actor, { x: Math.min(x, w - actor.half * 0.6), mirror: true });
      else {
        Object.assign(actor, { x: Math.min(behind, first - HALF - actor.half), mirror: false });
        behindTaken = true;
      }
      if (fits) edge = x + actor.half;
    });
  }

  // Some places come with someone in them: the innkeeper behind his counter.
  passer(id) {
    if (!this.passers.has(id)) this.passers.set(id, Object.assign(new Actor(FOLK[id]), { mirror: false }));
    return this.passers.get(id);
  }

  paint(time) {
    const { width: w, height: h } = this.canvas;
    if (!this.state || !this.canvas.getBoundingClientRect().height) return;
    if (!this.backdrop) {
      this.backdrop = document.createElement('canvas');
      this.backdrop.width = w;
      this.backdrop.height = h;
      this.scenery = PAINTERS[this.state.place](this.backdrop.getContext('2d', { willReadFrequently: true }), w, h, this.state);
      this.arrange(w);
    }
    const ctx = this.canvas.getContext('2d');
    const { shaking, specks } = this.motion;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (shaking) ctx.translate(Math.round((Math.random() - 0.5) * 2 * shaking.force), Math.round((Math.random() - 0.5) * shaking.force));
    ctx.drawImage(this.backdrop, 0, 0);
    const px = penOf(ctx);
    px.person = (id, x, y) => paintFigure(ctx, this.passer(id).sprite(0), x, y);
    const clock = this.still.matches ? 2.2 : time;
    const { floor, moving } = this.scenery;
    for (const move of moving) move(px, clock);
    this.actors.forEach((actor, index) => {
      if (actor.hidden || actor.fade >= 1) return;
      if (actor.prop) { this.paintThing(ctx, px, actor, clock); return; }
      this.paintActor(ctx, px, actor, Math.sin(clock * 2.4 + index * 1.7) > 0.3 ? 0.7 : 0);
    });
    for (const extra of this.extras) extra(px);
    for (const { x, y, color } of specks) px(x, y, color);
    this.paintVeil(ctx, px, clock);
    this.painted = true;
  }

  // Something may come out of the ground: what is still below it is not painted.
  paintThing(ctx, px, { prop, x, rise }, clock) {
    const { floor } = this.scenery;
    if (rise >= 1) { prop(px, Math.round(x), floor, clock); return; }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.canvas.width, floor + 1);
    ctx.clip();
    prop(px, Math.round(x), floor + Math.round((1 - rise) * 26), clock);
    ctx.restore();
  }

  paintVeil(ctx, px, clock) {
    const { width: w, height: h } = this.canvas;
    const { dark, wind } = this.veil;
    const level = Math.round(Math.max(dark, this.dusk) * LEVELS);
    if (level) {
      ctx.fillStyle = shadeOf(ctx, level);
      ctx.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 90 * wind; i += 1) px(w - ((i * 37 + clock * 150) % w), (i * 53 + clock * 210) % h, WIND[i % 3], i % 4 ? 1 : 2);
  }

  paintActor(ctx, px, actor, breath) {
    const { floor } = this.scenery;
    const x = actor.x + actor.dx;
    if (!actor.fade) for (let i = -9; i <= 9; i += 1) if (i % 2 || Math.abs(i) < 6) px(x + (i * actor.half) / HALF, floor + 1, SHADOW, actor.half > HALF ? 2 : 1);
    if (actor.seated) {
      px(x - 4, floor - 5, WOOD[3], 8, 2);
      px(x - 3, floor - 3, WOOD[1], 2, 4);
      px(x + 2, floor - 3, WOOD[1], 2, 4);
    }
    paintFigure(ctx, actor.sprite(breath), x, floor + actor.dy, { fade: actor.fade });
  }
}
