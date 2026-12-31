// What changes from one frame to the next: moves with a beginning and an end,
// flying specks, a picture that shakes. Knows nothing of what is drawn.

import { randomFrom } from '../pixels.js';
import { between } from './figure.js';

const EASE = { out: (t) => 1 - (1 - t) ** 3, in: (t) => t * t, line: (t) => t };
const isStance = (value) => typeof value === 'object' && value !== null;

export class Motion {
  constructor() {
    this.tracks = [];
    this.specks = [];
    this.shaking = null;
    this.hurry = false; // someone asked to go straight to the end
    this.random = randomFrom(99);
  }

  get busy() { return this.tracks.length > 0 || this.specks.length > 0 || Boolean(this.shaking); }

  // Changes `target` step by step: { to: {…}, ms, by }. Resolves once it is done.
  move(target, steps) {
    return new Promise((done) => {
      if (this.hurry) {
        for (const { to } of steps) Object.assign(target, to);
        done();
      } else this.tracks.push({ target, steps: [...steps], done, from: null, start: null });
    });
  }

  wait(ms) { return this.move({}, [{ to: {}, ms }]); }

  // Every move ends now, and those to come will not take any time.
  skip() {
    this.hurry = true;
    this.settle();
  }

  settle() {
    this.specks = [];
    this.shaking = null;
    for (const { target, steps, done } of this.tracks.splice(0)) {
      for (const { to } of steps) Object.assign(target, to);
      done();
    }
  }

  burst(x, y, colors, count, { speed = 26, up = 18, weight = 60, life = 0.7, wind = 0 } = {}) {
    if (this.hurry) return;
    for (let i = 0; i < count; i += 1) {
      const angle = this.random() * Math.PI * 2;
      const force = (0.3 + this.random() * 0.7) * speed;
      this.specks.push({
        x, y, weight,
        vx: Math.cos(angle) * force + wind, vy: Math.sin(angle) * force - up,
        life: life * (0.6 + this.random() * 0.6), color: colors[Math.floor(this.random() * colors.length)],
      });
    }
  }

  shake(force = 2) { if (!this.hurry) this.shaking = { force, left: 0.16 }; }

  // Moves everything to `time`, in milliseconds. `floor` is where specks fall.
  step(time, floor) {
    const past = Math.min(0.1, (time - (this.last ?? time)) / 1000);
    this.last = time;
    for (const track of [...this.tracks]) this.advance(track, time);
    for (const speck of this.specks) {
      speck.life -= past;
      speck.vy += speck.weight * past;
      speck.x += speck.vx * past;
      speck.y = Math.min(floor, speck.y + speck.vy * past);
      if (speck.y >= floor) speck.vx *= 0.7;
    }
    this.specks = this.specks.filter(({ life }) => life > 0);
    if (this.shaking && (this.shaking.left -= past) <= 0) this.shaking = null;
  }

  advance(track, time) {
    const [now] = track.steps;
    track.start ??= time;
    track.from ??= Object.fromEntries(Object.keys(now.to).map((key) => [key, track.target[key]]));
    const share = Math.min(1, (time - track.start) / now.ms);
    const eased = EASE[now.by ?? 'out'](share);
    for (const [key, end] of Object.entries(now.to)) {
      const from = track.from[key];
      track.target[key] = share === 1 ? end : isStance(end) ? between(from, end, eased) : typeof end === 'number' ? from + (end - from) * eased : end;
    }
    if (share < 1) return;
    track.steps.shift();
    track.start = time;
    track.from = null;
    if (track.steps.length) return;
    this.tracks.splice(this.tracks.indexOf(track), 1);
    track.done();
  }
}
