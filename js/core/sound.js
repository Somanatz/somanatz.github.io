// Sound, only if the visitor asks for it. Nothing is downloaded or created until a sound button is pressed.
//
// Every move on the page has a sound that suits it:
//   recordings   paper for the prints, a curtain, a vault, rain. All of them are listed in LEVEL.
//   air          follows the speed of whatever is flying
//   score        one quiet chord for each place, played live by a few oscillators

import { clamp, smooth, lerp } from './scroll.js';

// The mix: how loud each recording plays. The files are not equally loud, so compare a number only with itself.
const LEVEL = {
  // paper and hands
  sheet: 0.322, lay: 0.287, card: 0.257, page: 0.407, pen: 0.339, tap: 0.306, stamp: 0.754, blink: 0.298,
  // the camera and the eye
  open: 0.433, close: 0.325, pass: 0.364, swish: 0.425, lens: 0.378, heart: 0.668, drop: 1.062,
  // the scenes
  thunder: 0.739, car: 0.24, gust: 0.398, blocks: 0.392, cards: 0.43, latch: 0.323, ratchet: 0.367, vault: 0.497, curtain: 1.361, lamp: 0.776, right: 0.548, wrong: 0.677, tinopen: 0.52, tinshut: 0.46,
  // beds
  rain: 0.367, projector: 0.054, murmur: 0.145, tape: 0.199, day: 0.055, night: 0.075, roll: 0.42,
};
// Beds repeat for as long as they are needed. Their files are cut so that exactly this many seconds join up.
const LOOP = { tape: 1.576, projector: 2.563, murmur: 11.6, rain: 12.4, day: 12.4, night: 12.4, roll: 3.6 };
let share = 1;                             // turned down while someone is speaking over it
const VOLUME = 0.48;                       // everything together. The limiter adds about 6 dB of its own
const AIR = 0.34;
const HUM = 0.055;

const FIRST = ['tap', 'lens', 'pen', 'open', 'cards', 'close', 'lay', 'sheet', 'heart', 'pass', 'blink'];   // needed soonest

// One slow chord for each place, as frequencies. All from the same family of notes, so any order of scenes works.
const chord = (...semitones) => semitones.map((s) => 73.42 * 2 ** (s / 12));   // counted up from a low D
const CHORDS = {
  page: chord(0, 7, 14, 17, 24),       // D A E G D: open, unresolved
  eye: chord(0, 7, 12, 15, 22),        // D A D F C: inside
  city: chord(0, 7, 10, 15, 22),       // D A C F C: darker
  library: chord(3, 10, 14, 17, 26),   // F C E G E: warm
  face: chord(0, 1, 7, 12, 19),        // D Eb A D A: a held breath
  stage: chord(-4, 3, 10, 14, 19),     // Bb F C E A: bright
  tins: chord(0, 7, 12, 16, 26),       // D A D F# E: daylight, wood and metal
  tunnel: chord(-7, 5, 10, 14, 21),    // G G C E B: moving
  credits: chord(0, 7, 14, 16, 21),    // D A E F# B: home
};
CHORDS.contact = CHORDS.credits;

const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
let ctx = null;
let out = null;
let room = null;
const buffers = {};
let started = -9;                          // when it was last switched on: the browser needs a moment to get going
let woken = -9;                            // when a click last woke sound the browser had been holding back
const GESTURES = ['mousedown', 'pointerup', 'touchend', 'keydown'];      // what browsers count as the visitor doing something
const clock = () => performance.now() / 1000;

const aims = new WeakMap();
function glide(param, to, secs) {          // move there smoothly; says nothing if it is already on its way
  const was = aims.get(param);
  if (was !== undefined && Math.abs(was - to) <= Math.abs(to) * 0.004 + 1e-5) return;
  aims.set(param, to);
  param.setTargetAtTime(to, ctx.currentTime, secs / 3);
}
const gain = (value, ...to) => { const g = ctx.createGain(); g.gain.value = value; for (const n of to) g.connect(n); return g; };
function tone(type, frequency, ...to) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = frequency; for (const n of to) o.connect(n); o.start(); return o; }
function filter(type, frequency, q, ...to) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; for (const n of to) f.connect(n); return f; }
// noise, plain or fading like the echo of a hall. Made in short turns, so pressing the button never holds up the picture.
async function noise(channels, seconds, echo) {
  const n = ctx.createBuffer(channels, ctx.sampleRate * seconds, ctx.sampleRate);
  for (let c = 0; c < channels; c++) {
    const d = n.getChannelData(c);
    for (let from = 0; from < d.length; from += 40_000) {
      for (let i = from, end = Math.min(d.length, from + 40_000); i < end; i++) { const left = 1 - i / d.length; d[i] = (Math.random() * 2 - 1) * (echo ? left * left * left : 1); }
      await new Promise((r) => { setTimeout(r); });
    }
  }
  return n;
}

function build() {
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -12; limit.knee.value = 6; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.25;
  limit.connect(ctx.destination);
  out = gain(0, limit);
  room = ctx.createConvolver();
  room.connect(gain(0.42, out));
  noise(2, 3.6, true).then((echo) => { room.buffer = echo; });
  score();
  hum();
  wind();
  ctx.onstatechange = label;
}

// ---------------------------------------------------------------- score
let voices = [];
function score() {
  const all = gain(0.8, out, room);
  const soft = filter('lowpass', 680, 0.4, all);
  tone('sine', 0.045, gain(280, soft.frequency));                     // the whole chord slowly opens and closes
  voices = CHORDS.page.map((f, i) => {
    const loud = [0.040, 0.026, 0.022, 0.021, 0.015][i];
    const level = gain(loud, soft);
    tone('sine', 0.05 + i * 0.017, gain(loud * 0.45, level.gain));    // each voice breathes at its own pace
    // [shape, times the note, cents off, share]. The higher partials are what a small speaker can play.
    const parts = i === 0 ? [['sine', 1, 0, 0.8], ['triangle', 2, 5, 0.42], ['sine', 4, -3, 0.16]] : [['sawtooth', 1, -4 + i, 0.35], ['triangle', 1, 5 + i, 0.8], ['sine', i < 3 ? 4 : 2, 3, 0.22]];
    return parts.map(([type, times, cents, share]) => { const o = tone(type, f * times, gain(share, level)); o.detune.value = cents; return [o, times]; });
  });
}
let playing = 'page';
function harmony(name) {
  if (name === playing) return;
  playing = name;
  CHORDS[name].forEach((f, i) => { for (const [o, times] of voices[i]) glide(o.frequency, f * times, 2.6 + i * 0.4); });
}

// ---------------------------------------------------------------- sounds that follow the picture: the scanner, and speed
const SCANNER = [82, 164.6, 247, 494];
let humGain = null;
let humTones = [];
function hum() {
  humGain = gain(0, out, room);
  humTones = SCANNER.map((f, i) => tone(i ? 'sine' : 'triangle', f, gain([0.5, 0.35, 0.22, 0.10][i], humGain)));
}
let windGain = null;
let windTone = null;
const blowing = {};
function wind() {
  windGain = gain(0, out, room);
  windTone = filter('bandpass', 160, 0.7, windGain);
  noise(1, 5, false).then((rush) => {
    const s = ctx.createBufferSource();
    s.buffer = rush;
    s.loop = true;
    s.connect(windTone);
    s.start();
  });
}
function air(name, strength) {
  blowing[name] = strength;
  const most = Math.max(...Object.values(blowing));
  glide(windGain.gain, AIR * most, most > 0.1 ? 0.18 : 0.6);
  glide(windTone.frequency, 220 + 1150 * most, 0.25);
}

// ---------------------------------------------------------------- recordings
async function load(names) {
  await Promise.all(names.map(async (name) => {
    if (buffers[name]) return;
    try {
      const r = await fetch(new URL(`../../assets/audio/${name}.mp3`, import.meta.url));
      if (!r.ok) throw new Error(String(r.status));
      buffers[name] = await ctx.decodeAudioData(await r.arrayBuffer());
    } catch (err) { console.warn('Sound unavailable:', name, err.message); }
  }));
}

// options: gain, rate (speed and pitch), pan -1..1, from and cut (seconds: play only a piece), wait (seconds),
// gap (seconds before the same sound may play again, so it never piles up)
const lastShot = {};
function shoot(name, { gain: loud = 1, rate = 1, pan = 0, from = 0, cut = 0, wait = 0, gap = 0.05 } = {}) {
  const buffer = buffers[name];
  if (!buffer || !sound.on || ctx.state !== 'running') return;
  const at = ctx.currentTime + wait;
  if (Math.abs(at - (lastShot[name] ?? -9)) < gap) return;
  lastShot[name] = at;
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.playbackRate.value = rate;
  const g = gain(LEVEL[name] * loud);
  let end = g;
  if (pan && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = pan; g.connect(end); }
  end.connect(out);
  end.connect(room);
  s.connect(g);
  s.start(at, from);
  if (cut) { g.gain.setTargetAtTime(0, at + cut, 0.05); s.stop(at + cut + 0.35); }
}
const some = (spread) => 1 + (Math.random() - 0.5) * spread;          // no two takes quite alike
const scribble = () => ({ from: [0.09, 0.62, 1.1, 1.48, 2.05][Math.floor(Math.random() * 5)], rate: some(0.16) });

const beds = {};
function bed(name, loud, secs = 0.6, rate = 1) {
  if (!beds[name]) {
    if (loud < 0.002 || !buffers[name]) return;                       // not needed yet, or still on its way
    const g = gain(0, out);
    const s = ctx.createBufferSource();
    s.buffer = buffers[name];
    s.loop = true; s.loopStart = 0.1; s.loopEnd = 0.1 + LOOP[name];
    s.connect(g);
    s.start(0, 0.1 + Math.random() * LOOP[name]);
    beds[name] = { level: g.gain, rate: s.playbackRate };
  }
  glide(beds[name].level, LEVEL[name] * loud, secs);
  if (rate !== 1 || aims.has(beds[name].rate)) glide(beds[name].rate, rate, 0.2);
}

// ---------------------------------------------------------------- cues
// A cue plays once, as a value crosses its mark. A leap means the visitor jumped there, and what they skipped stays silent.
const seen = new Map();
let quiet = false;                         // picking a scene up again: take note of where it is, play nothing
let hushed = 0;                            // the same for the whole page, until this moment
function crossed(key, value, mark, up, leap) {
  const was = seen.get(key);
  seen.set(key, value);
  if (was === undefined || quiet || clock() < hushed || Math.abs(value - was) > leap) return false;
  return up ? was < mark && value >= mark : was >= mark && value < mark;
}
const rose = (key, value, mark, leap = 0.35) => crossed(`${key} up`, value, mark, true, leap);
const fell = (key, value, mark, leap = 0.35) => crossed(`${key} down`, value, mark, false, leap);
function changed(key, value) {
  const was = seen.get(key);
  seen.set(key, value);
  return was !== undefined && was !== value && !quiet && clock() >= hushed;
}

// Each scene: air = how much wind its speed makes. beds and cues are called every frame it is on screen;
// t is its own time 0..1, info is what the picture reported about itself, amount is how much of the screen it has.
let beat = 0;
const SCENES = {
  // the dive through the pupil: a heart that quickens as you go in
  eye: {
    air: 1.5,
    cues(go) {
      if (rose('eye opens out', go, 0.04)) shoot('open');
      if (fell('eye comes back', go, 0.13)) shoot('close');
      if (fell('eye is laid down', go, 0.025)) shoot('lay');
      const inside = smooth(0.06, 0.30, go) * (1 - smooth(0.66, 0.82, go));
      if (inside > 0.04 && !quiet && clock() - beat > lerp(1.06, 0.66, clamp(go / 0.7))) { beat = clock(); shoot('heart', { gain: 0.35 + 0.65 * inside, rate: lerp(0.97, 1.06, go) }); }
      if (rose('eye through', go, 0.72)) shoot('pass');
      if (fell('eye back in', go, 0.80)) shoot('close', { rate: 0.85 });
    },
  },
  city: {
    air: 1.8,
    beds(amount, t) { bed('rain', amount * (1 - smooth(0.74, 0.86, t))); },
    cues(t, { past, flash, passing, height }) {
      if (rose('city name', past, 0.8, 0.9)) shoot('pass');
      if (fell('city name', past, 1.2, 0.9)) shoot('pass', { rate: 0.9 });
      if (rose('city climb', t, 0.285)) shoot('gust');
      if (rose('city flash', flash ? 1 : 0, 0.5, 2)) shoot('thunder', { wait: 0.35 });      // light first, then the sound
      for (const side of passing ?? []) shoot('car', { pan: side * 0.7, rate: some(0.14), gain: clamp(1.25 - height / 11), gap: 3.4 });
      if (rose('city from above', t, 0.765)) shoot('open', { rate: 0.82 });
      if (fell('city from above', t, 0.90)) shoot('close', { rate: 0.82 });
      if (rose('city bars', t, 0.845)) shoot('blocks');
    },
  },
  library: {
    air: 1.6,
    cues(t, { past, come, misses }) {
      if (rose('library name', past, 0.8, 0.9)) shoot('pass', { rate: 0.95 });
      if (fell('library name', past, 1.2, 0.9)) shoot('pass', { rate: 0.88 });
      if (rose('library search', t, 0.42)) shoot('swish');
      if (rose('library lands', t, 0.545)) shoot('tap', { rate: 0.7, gain: 1.7 });
      if (rose('library set off', come, 0.04)) shoot('sheet', { rate: 1.1 });
      for (let k = 0; k < 10; k++) if (rose(`library card ${k}`, come, 0.60 + k * 0.034)) shoot('card', { rate: some(0.22), pan: ((k * 7) % 5 - 2) / 2.6, gap: 0.03 });
      if (fell('library back', come, 0.6)) shoot('cards', { rate: 1.15, gain: 0.8 });
      if (rose('library marked', come, 0.985)) for (let k = 0; k < misses; k++) shoot('pen', { ...scribble(), wait: 0.3 + k * 0.42, cut: 0.34, gap: 0.1 });
    },
  },
  face: {
    air: 1.0,
    beds(amount, t, { sheet = 0, scan }) {
      glide(humGain.gain, sheet * amount * HUM, 0.25);
      if (scan !== undefined) humTones.forEach((o, i) => glide(o.frequency, SCANNER[i] * (1 + 0.16 * (scan + 2)), 0.2));
    },
    cues(t, { past, sheet, match }) {
      if (rose('face name', past, 0.8, 0.9)) shoot('pass', { rate: 0.9 });
      if (fell('face name', past, 1.2, 0.9)) shoot('pass', { rate: 0.84 });
      if (rose('face light', sheet, 0.1, 2)) shoot('latch', { rate: 0.8 });
      if (rose('face box', t, 0.53)) for (const wait of [0, 0.42]) shoot('pen', { ...scribble(), wait, cut: 0.34 });
      for (let k = 0; k < 5; k++) if (rose(`face point ${k}`, t, 0.590 + k * 0.020)) shoot('tap', { rate: 1 + k * 0.10, pan: [0.3, -0.3, 0, 0.25, -0.25][k], gap: 0.02 });
      if (rose('face match', match, 0.04, 2)) { shoot('ratchet'); shoot('vault', { wait: 0.35 }); shoot('drop', { wait: 0.85 }); }
      if (fell('face lost', match, 0.55, 2)) shoot('latch');
    },
  },
  stage: {
    air: 0.6,
    beds(amount, t) {
      bed('projector', amount * smooth(-0.03, 0.05, t) * (1 - smooth(0.34, 0.42, t)));                // the name is thrown on the curtain
      bed('murmur', amount * smooth(0.42, 0.62, t) * (1 - 0.6 * smooth(0.80, 0.96, t)), 1.2);         // the house hushes for the quiz
    },
    cues(t) {
      if (rose('stage name off', t, 0.355)) shoot('latch', { rate: 0.85 });
      if (rose('stage curtain', t, 0.375)) shoot('curtain');
      if (fell('stage curtain', t, 0.80)) shoot('curtain', { rate: 1.06, gain: 0.85 });
      [[0.505, -0.6, 0.98], [0.585, 0.6, 1.03], [0.685, 0, 1.08]].forEach(([at, pan, rate], k) => { if (rose(`stage lamp ${k}`, t, at)) shoot('lamp', { rate, pan, cut: 1.3, gap: 0.02 }); });
      if (rose('stage card', t, 0.80)) shoot('page');
    },
  },
  // film tins on paper. t counts tins: whole numbers are stops. A tin rumbles as fast as it rolls
  tins: {
    beds(amount, t, { speed = 0 }) { bed('roll', amount * smooth(0.02, 0.7, speed), 0.14, 0.82 + 0.4 * clamp(speed)); },
    cues(t, { open }) {
      if (rose('tin lid', open, 0.03)) shoot('tinopen', { rate: some(0.08) });
      if (fell('tin lid back', open, 0.10)) shoot('tinshut', { rate: some(0.08) });
    },
  },
  // years going by: a film reel rewinding, faster when you scroll faster
  tunnel: {
    air: ({ rush = 0 }) => 0.08 + rush,
    beds(amount, t, { rush = 0 }) { bed('tape', smooth(0.05, 0.5, rush * amount), 0.18, 0.6 + rush); },
    cues(t, { rush = 0, year, near }) {
      if (changed('tunnel year', year)) shoot('pass', { rate: 1.2, gain: 0.45 + 0.5 * rush, gap: 0.25 });
      if (changed('tunnel job', near)) { if (near >= 0) shoot('lay', { gain: lerp(1, 0.5, rush) }); else if (rush < 0.5) shoot('sheet', { rate: 1.15, gain: 0.8 }); }
    },
  },
  credits: {
    beds(amount) { bed('projector', amount * 0.8, 1.6); },
    cues(t, info, amount) { if (rose('credits on', amount, 0.25)) shoot('latch', { rate: 0.7 }); },
  },
  // the last frame. t is how far open the eye is
  contact: {
    cues(t) {
      if (fell('contact shuts', t, 0.55, 2)) shoot('blink', { rate: 0.62, gain: 1.2 });
      if (fell('contact dark', t, 0.05, 2)) shoot('heart', { wait: 0.7, gain: 0.8 });                // one last beat
      if (rose('contact wakes', t, 0.3, 2)) shoot('lens');
    },
  },
};

const presence = {};                       // how much of the screen each scene has
const spots = {};                          // where each scene was a frame ago
let outside = 'day';
function atmosphere() {                    // the white page has a window: birds by day, crickets at night
  bed(outside, clamp(1 - 1.25 * Object.values(presence).reduce((a, b) => a + b, 0)), 1.8);
}

export const sound = {
  on: false,

  async set(on, { again = false } = {}) {
    if (!Context) return;
    this.on = on;
    if (on) started = clock();
    if (on && !voices.length) { ctx ??= new Context(); build(); }
    try { sessionStorage.setItem('sound', on ? 'on' : 'off'); } catch { /* storage can be blocked */ }
    if (!on) {
      if (!out) return;
      glide(out.gain, 0, 0.4);
      setTimeout(() => { if (!this.on) ctx.suspend(); }, 800);
      label();
      return;
    }
    seen.clear();                                                     // nothing from before is caught up on
    for (const name in spots) delete spots[name];
    ctx.resume();
    glide(out.gain, VOLUME * share, 0.9);
    label();
    await load(FIRST);
    if (this.on && !again) shoot(document.documentElement.classList.contains('is-playing') ? 'tap' : 'lens');     // an answer straight away: yes, it is on
    await load(Object.keys(LEVEL).filter((n) => n !== (outside === 'day' ? 'night' : 'day')));
    if (this.on) atmosphere();
  },
  // Turned on earlier in this visit: carry on after a reload. Most browsers hold sound back on a fresh page until the
  // visitor does something, so ask once, and otherwise start with their first click or key.
  restore() {
    let was = null;
    try { was = sessionStorage.getItem('sound'); } catch { /* fine */ }
    if (was !== 'on' || !Context) return;
    ctx = new Context();
    const start = (e) => {
      if (e && navigator.userActivation && !navigator.userActivation.isActive) return;
      if (!e && ctx.state !== 'running') return;
      for (const type of GESTURES) removeEventListener(type, start, true);
      if (this.on) return;
      if (e) woken = clock();
      this.set(true, { again: true });
    };
    ctx.onstatechange = () => start();
    for (const type of GESTURES) addEventListener(type, start, true);
  },
  duck(to) { share = to; if (out && this.on) glide(out.gain, VOLUME * share, 0.7); },
  daypart(part) { outside = part === 'evening' || part === 'night' ? 'night' : 'day'; },
  hush(seconds = 0.9) { hushed = clock() + seconds; },                // after a jump, scenes catch up in silence

  play(name, options) { shoot(name, options); },
  pen(options) { shoot('pen', { ...scribble(), cut: 0.4, gap: 0.12, ...options }); },

  // the greeting: called with the opening's own clock
  opening(cut) {
    const plan = [
      [0.02, 'tap', { rate: 0.7, gain: 1.4 }],                        // a blue dot
      [cut.hold, 'pen', { cut: cut.line - cut.hold, gain: 0.8 }],     // draws itself out into a line
      [cut.line, 'lens'],
      [cut.line + 0.08, 'open', { rate: 0.8 }],                       // the lids part
      [cut.title + 0.12, 'cards', { rate: 1.3, gain: 1.2 }],          // letters fly in
      [cut.settle, 'close', { rate: 0.8 }],                           // the picture draws back on to the page
      [cut.done - 0.1, 'lay'],
    ];
    let n = 0;
    return (t) => { for (; n < plan.length && t >= plan[n][0]; n++) if (t - plan[n][0] < 0.25) shoot(plan[n][1], plan[n][2]); };
  },

  // a picture swinging up, opening to the full screen, closing and leaving
  print(id, enter, open, exit) {
    if (!this.on || !ctx) return;
    if (rose(`${id} swings up`, enter, 0.30)) shoot('sheet', { rate: 0.85 * some(0.08) });
    if (rose(`${id} is laid down`, enter, 0.985)) shoot('lay');
    if (rose(`${id} opens`, open, 0.16)) shoot('open');
    if (fell(`${id} closes`, open, 0.80)) shoot('close');
    if (fell(`${id} is back`, open, 0.03)) shoot('lay', { gain: 0.8, rate: 1.08 });
    if (rose(`${id} leaves`, exit, 0.22)) shoot('sheet', { rate: 1.05 * some(0.08), gain: 0.7 });
  },
  // headings, sheets and rows that come up out of the page. p: 0..1
  arrive(el, p) {
    if (!sound.on || !ctx) return;
    const id = (el.dataset.cue ??= String(Math.random()));
    if (el.matches('.depth-sheet')) {
      if (rose(id, p, 0.15, 0.9)) shoot('sheet', { rate: 0.78 });
      if (rose(`${id} down`, p, 0.95, 0.9)) shoot('lay', { rate: 0.94 });
    } else if (el.matches('li')) {
      if (rose(id, p, 0.45, 0.9)) shoot('card', { rate: some(0.2), pan: some(1) - 1, gap: 0.09 });
    } else if (el.matches('.depth') && rose(id, p, 0.15, 0.9)) shoot('sheet', { rate: 1.25, gain: 0.5 });
  },

  // called every frame by whatever is on screen, with amount 0 when it leaves
  scene(name, amount, t = 0, info = null) {
    presence[name] = amount;
    if (!this.on || !ctx) return;
    atmosphere();
    const lead = Object.keys(presence).reduce((a, b) => (presence[b] > presence[a] ? b : a));
    harmony(presence[lead] > 0.45 ? lead : 'page');
    const s = SCENES[name];
    if (!amount) { delete spots[name]; blowing[name] = 0; air(name, 0); s.beds?.(0, t, {}); return; }
    const told = info ?? {};
    const now = clock();
    const was = spots[name];
    const secs = was ? Math.max(0.008, now - was.now) : 1;
    const speed = was ? Math.abs(t - was.t) / secs : 0;
    spots[name] = { t, now };
    quiet = !was || Math.abs(t - was.t) > 0.25;
    const blow = (typeof s.air === 'function' ? s.air(told) : clamp(speed * (s.air ?? 0))) * amount;
    air(name, lerp(blowing[name] ?? 0, quiet ? 0 : blow, 1 - Math.exp(-secs * 7)));
    s.beds?.(amount, t, told);
    s.cues?.(t, told, amount);
    quiet = false;
  },
};

// ---------------------------------------------------------------- the buttons
function label() {
  if (!Context) return;                                               // no sound here: the buttons stay hidden
  const heard = sound.on && (ctx.state === 'running' || clock() - started < 0.5);
  for (const b of document.querySelectorAll('[data-sound-toggle]')) {
    b.hidden = false;
    (b.querySelector('span') ?? b).textContent = heard ? b.dataset.whenOn ?? 'Sound on' : b.dataset.whenOff ?? 'Sound off';
    b.setAttribute('aria-pressed', String(heard));
  }
}
label();

const wakeUp = () => { if (sound.on && ctx && ctx.state !== 'running') { woken = clock(); ctx.resume(); } };
for (const type of GESTURES) addEventListener(type, wakeUp, { passive: true, capture: true });

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-sound-toggle]')) {
    if (sound.on && clock() - woken < 0.7) return;                    // this very click has just woken it: leave it on
    sound.set(!sound.on);
  } else if (e.target.closest('a, summary, .link-button, [data-motion-toggle]')) shoot('tap');
});
document.addEventListener('visibilitychange', () => { if (ctx && sound.on) { if (document.hidden) ctx.suspend(); else ctx.resume(); } });
