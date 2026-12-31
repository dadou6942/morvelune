// Shows a scene on a canvas: a place, the people and things in it, the character.
// What stays still is painted once; the flames, the dust and those who breathe are
// painted again about ten times a second.

import { BEAST_POSES, makeBeast } from './beast.js';
import { FOLK } from './folk.js';
import { makeFigure, paintFigure, POSES } from './figure.js';
import { INDOORS } from './indoors.js';
import { OUTDOORS } from './outdoors.js';
import { PLACES } from './cast.js';
import { PROPS } from './props.js';
import { penOf, WOOD } from './brushes.js';

const PAINTERS = { ...OUTDOORS, ...INDOORS };
const SHADOW = '#1a242c';
const HALF = 8; // half of the room a person takes

// Pixels are as large as they can be, as long as a person and some sky fit in the height.
function scaleFor(width, height) {
  if (width > 560 && height / 4 >= 50) return 4;
  return height / 3 >= 44 ? 3 : 2;
}

// Remembers its last drawings: someone who only breathes has two of them.
function makeActor({ who, beast, prop, pose, weapon = 'fists', slung = false, hero = false, id }) {
  if (prop) return { half: PROPS[id].wide / 2, prop: PROPS[id].paint };
  const draw = beast ? makeBeast(beast) : makeFigure(who);
  const stance = beast ? BEAST_POSES[pose] ?? BEAST_POSES.guard : POSES[pose];
  const drawn = new Map();
  return {
    hero,
    half: beast ? 14 : who.look?.build === 'giant' ? 14 : who.look?.build === 'ogre' ? 11 : HALF,
    seated: pose === 'sit',
    sprite(mirror, breath) {
      const key = `${mirror}${breath}`;
      if (!drawn.has(key)) drawn.set(key, draw(stance, { mirror, weapon, slung, breath }));
      return drawn.get(key);
    },
  };
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.passers = new Map();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.lastFrame = 0;
    const loop = (time) => {
      if (!canvas.isConnected) this.lastFrame = 0;
      else if (time - this.lastFrame > 95 && !(this.still.matches && this.painted)) {
        this.lastFrame = time;
        this.paint(time / 1000);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // place: one of PLACES; decay: 0 (whole moon) to 1 (gone); pallor: 0 to 100;
  // sky: how the long quest ended, or null; hero and others: see cast.js;
  // quiet: how much of the width stays free of falling dust, at the top left
  show({ hero = null, others = [], quiet = 0, ...state }) {
    this.state = { ...state, quiet };
    this.actors = [...others, hero].filter(Boolean).map(makeActor);
    this.backdrop = null;
    this.painted = false;
    this.canvas.setAttribute('aria-label', PLACES[state.place]);
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = scaleFor(width, height);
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
    const [first, ...rest] = this.scenery.spots.map((share) => share * w);
    const [behind] = rest.splice(-1);
    const hero = this.actors.find((actor) => actor.hero);
    if (hero) Object.assign(hero, { x: first, mirror: false });
    let edge = first + (hero ? HALF : -HALF * 2);
    let behindTaken = false;
    this.actors.filter((actor) => actor !== hero).forEach((actor, index) => {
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
    if (!this.passers.has(id)) this.passers.set(id, makeActor(FOLK[id]));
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
    ctx.drawImage(this.backdrop, 0, 0);
    const px = penOf(ctx);
    px.person = (id, x, y) => paintFigure(ctx, this.passer(id).sprite(false, 0), x, y);
    const clock = this.still.matches ? 2.2 : time;
    const { floor, moving } = this.scenery;
    for (const move of moving) move(px, clock);
    this.actors.forEach((actor, index) => {
      if (actor.prop) { actor.prop(px, Math.round(actor.x), floor, clock); return; }
      const breath = Math.sin(clock * 2.4 + index * 1.7) > 0.3 ? 0.7 : 0;
      for (let i = -9; i <= 9; i += 1) if (i % 2 || Math.abs(i) < 6) px(actor.x + (i * actor.half) / HALF, floor + 1, SHADOW, actor.half > HALF ? 2 : 1);
      if (actor.seated) {
        px(actor.x - 4, floor - 5, WOOD[3], 8, 2);
        px(actor.x - 3, floor - 3, WOOD[1], 2, 4);
        px(actor.x + 2, floor - 3, WOOD[1], 2, 4);
      }
      paintFigure(ctx, actor.sprite(actor.mirror, breath), actor.x, floor);
    });
    this.painted = true;
  }
}
