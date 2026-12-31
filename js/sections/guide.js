// The presenter on the page. When you arrive he walks in and follows your cursor; press play and he tells the whole
// story while the page plays itself, like a film. Scroll, click or press a key and he stops and hands it back to you.

import { motion } from '../core/motion.js';
import { sound } from '../core/sound.js';
import { positionOf, blinkThen } from '../core/cut.js';
import { wake } from '../core/scroll.js';
import { placeFor } from './films.js';
import { tinPlace } from './tins.js';
import { mouthAt } from '../lib/speech.js';
import { createActor } from '../lib/actor.js';
import { createRig, clamp } from '../lib/rig.js';
import { CHAPTERS, WINK, acts, captions, chapters, chapterAt, route, maybe } from '../lib/plan.js';
import { looksFor, blend } from '../lib/looks.js';

const root = document.documentElement;
const TALL = 1.80;                               // metres from the floor to the top of his hair
const small = matchMedia('(max-width: 800px)');
const $ = (s, el = document) => el.querySelector(s);

export function startGuide({ gl, ready, after, greeting, returning, roles }) {
  const layer = $('.guide'); let canvas = $('canvas', layer); const cinema = $('.cinema'); const words = $('.cinema__words'); const chapter = $('.cinema__chapter'); const line = $('.cinema__line i'); const pause = $('[data-tour-pause]'); const close = $('[data-tour-close]'); const resume = $('.guide__resume');
  const frame = $('.hero__frame'); const plays = document.querySelectorAll('[data-tour-play]'); const looks = looksFor(greeting.part);
  for (const b of plays) b.hidden = false;

  // ---------------------------------------------------------------- him
  let me = null; let rig = null; let making = null; const actor = createActor();
  const at = { x: -1, floor: 0, px: 180, goal: 0, came: false, waved: false, show: 0, light: { ...looks.eye } }; let mx = innerWidth * 0.6, my = innerHeight * 0.35, moved = -9;
  addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; moved = performance.now() / 1000; }, { passive: true });
  // say hello to him with the cursor and he answers; click him and he jumps
  const onHim = (x, y) => me && at.show > 0.6 && Math.abs(x - at.x) < at.px * 0.26 && y < at.floor && y > at.floor - at.px * 1.8; let greeted = -9;
  addEventListener('pointermove', (e) => { const now = performance.now() / 1000; if (!tour.on && motion.on && at.waved && now - greeted > 7 && onHim(e.clientX, e.clientY)) { greeted = now; if (!actor.busy) actor.act(Math.random() < 0.5 ? 'hello' : 'thumb'); } }, { passive: true });
  addEventListener('click', (e) => { if (!tour.on && motion.on && onHim(e.clientX, e.clientY) && !e.target.closest('a, button, select, input, summary')) { actor.hop(1.7); if (!actor.busy) actor.act('wide'); sound.play('lay', { gain: 0.8, wait: 0.42 }); } });
  const make = () => (making ??= gl ? build() : Promise.resolve());
  async function build() {
    listen(canvas);
    try {
      const [m, { BONES }] = await Promise.all([import('../scenes/presenter.js'), import('../lib/body.js')]); rig ??= createRig(BONES);
      const p = await m.create(canvas, { still });
      if (p && !p.renderer.getContext().isContextLost()) { me = p; size = ''; layer.classList.add('is-live'); wakeUp(); return; }
    } catch (err) { console.warn('Presenter unavailable:', err.message); }
    again();
  }
  // a busy or small device can take the graphics card away from a page; then he is made afresh on a new canvas
  let tries = 0; const listen = (c) => { for (const k of ['webglcontextlost', 'webglcontextrestored']) c.addEventListener(k, (e) => { e.stopImmediatePropagation(); if (k === 'webglcontextlost' && me && c === canvas) again(); }); };
  function again() {
    me = null; at.show = 0; layer.classList.remove('is-live'); if (tries++ >= 3) return;
    const fresh = canvas.cloneNode(false); canvas.replaceWith(fresh); canvas = fresh; making = new Promise((r) => setTimeout(r, 1500 * tries)).then(build);
  }
  // made while the greeting stands still, so he can walk in as soon as it is over
  const opening = root.classList.contains('is-playing'); const still = new Promise((r) => { if (opening) setTimeout(r, returning ? 1500 : 4100); ready.then(r); });      // when the greeting has formed and before it leaves
  if (opening) setTimeout(make, returning ? 900 : 2300); ready.then(() => setTimeout(make, 100));

  // however early he is made, he only comes in when the opening is over
  let welcome = !opening; ready.then(() => { welcome = true; wakeUp(); });
  let running = false; let last = 0; let size = ''; let fine = 1, slow = 0;
  // drawn larger than the screen and scaled down, which smooths what edge smoothing alone cannot reach; less so where frames would drag
  const ratio = (w, h) => { const d = devicePixelRatio || 1; const want = d * (d < 1.4 ? 2 : d < 1.9 ? 1.5 : d < 2.6 ? 1.2 : 0.85); return Math.max(Math.min(d, 1.25), Math.min(want, Math.sqrt((small.matches ? 1.25e6 : 2.6e6) / (w * h)))) * fine; };
  const wakeUp = () => { if (!running && me) { running = true; last = performance.now(); requestAnimationFrame(loop); } };
  addEventListener('scroll', wakeUp, { passive: true }); addEventListener('resize', wakeUp); motion.onChange(wakeUp);

  function loop(now) {
    if (!me) { running = false; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000; const W = innerWidth, H = innerHeight; const box = frame.getBoundingClientRect(); const touring = tour.on && !tour.held; const live = motion.on;
    // ---- where he belongs just now
    const home = !touring && !tour.held; let want = 0, floor, tall, goal, look = 'eye';
    if (home) { want = welcome && box.bottom > 60 && box.top > -box.height * 0.5 && scrollY < H * 0.22 ? 1 : 0; tall = Math.min(box.height * (small.matches ? 0.74 : 0.86), 420); floor = box.bottom - 5; goal = box.left + box.width * (small.matches ? 0.24 : 0.235); }
    else { const c = CHAPTERS[tour.spot?.id ?? tour.chapter?.id ?? 'hero']; const bar = tour.bar(), topBar = tour.topBar(); const room = H - bar - topBar; look = c.light; tall = room * (small.matches ? c.phone?.[1] ?? 0.46 : c.tall) * (tour.held ? 0.72 : 1); floor = H - bar * tour.shut + 3; goal = W * (small.matches ? c.phone?.[0] ?? (c.x < 0.5 ? 0.20 : 0.80) : tour.held ? 0.88 : c.x); want = tour.leaving ? 0 : 1; if (c === CHAPTERS.contact && !tour.held) { const ledge = $('.contact__mail').getBoundingClientRect(); if (ledge.top < H - bar) floor = ledge.top + ledge.height * 0.16; } }
    const px = tall / TALL; if (!at.came) { at.px = px; at.floor = floor; at.x = live ? -px * 0.5 : goal; if (want && (home || touring)) at.came = true; }
    const glide = live ? 1 - Math.exp(-dt * 4.5) : 1; at.px += (px - at.px) * glide; if (Math.abs(px - at.px) < 0.02) at.px = px; at.floor += (floor - at.floor) * (home ? 1 : glide); at.show += (want - at.show) * (live ? 1 - Math.exp(-dt * (want ? 9 : 7)) : 1);
    at.light = blend(at.light, looks[look], live ? 1 - Math.exp(-dt * 2.6) : 1);

    // ---- walk there, or walk on the spot, towards the scene, while the page moves past
    const gap = (goal - at.x) / at.px; let walk = 0; if (live && Math.abs(gap) > 0.035) walk = Math.sign(gap) * Math.min(Math.abs(gap) > 2.2 ? 2.1 : 1.25, 0.22 + Math.abs(gap) * 1.7); else if (!live) at.x = goal;
    const stroll = touring && live && !walk ? tour.stroll * (at.x > W / 2 ? -1 : 1) : 0; const from = actor.x;
    if (home && want && !walk && !at.waved && at.came) { at.waved = true; if (live) { actor.act('wave', { at: 0.1 }); actor.act('play', { at: 2.7 }); at.nudge = t + 14; } }
    if (home && want && live && at.waved && t > at.nudge) { at.nudge = t + 16 + Math.random() * 10; actor.act(['play', 'hello', 'nod', 'think', 'shrug', 'play'][Math.floor(Math.random() * 6)]); }

    // ---- who he looks at: you, your cursor, or what he is showing
    const headY = at.floor - at.px * 1.52, reach = at.px * 2.3; const cursor = [Math.atan((mx - at.x) / reach), Math.atan((headY - my) / reach)]; let eyes = [Math.atan((W / 2 - at.x) / (at.px * 9)), 0.02]; if (home && t - moved < 5) eyes = [clamp(cursor[0], -0.72, 0.72), clamp(cursor[1], -0.40, 0.34)]; else if (tour.held && t - moved < 5) eyes = [clamp(cursor[0], -0.60, 0.60), clamp(cursor[1], -0.3, 0.4)]; else if (touring && tour.glance) eyes = [(at.x > W / 2 ? -1 : 1) * 0.52, 0.10];
    const pose = actor.update(live ? dt : 0.0001, { walk: walk || stroll, look: eyes, talk: tour.talk(), calm: !live }); if (walk) at.x += (actor.x - from) * at.px;
    if (!live) { const k = tour.talk(); if (k) pose.mouth = [...k.mouth, 0.5]; }

    // ---- draw
    // one picture of a fixed size that follows him about; the camera steps closer or further instead
    if (dt > 0.026) slow += dt > 0.045 ? 2 : 1; else if (slow > 0) slow -= 0.5; if (slow > 40 && fine > 0.5) { fine *= 0.8; slow = 0; }
    const hh = Math.round(home && at.px === px ? Math.ceil(px * 2.36 / 16) * 16 : H * (small.matches ? 0.62 : 0.86)), ww = Math.min(W, Math.round(hh * 1.02)), key = `${ww}x${hh}x${fine}`; if (key !== size) { size = key; canvas.style.width = `${ww}px`; canvas.style.height = `${hh}px`; me.size(ww, hh, ratio(ww, hh)); }
    const seen = hh / at.px, sole = 0.17, left = 0.44; canvas.style.transform = `translate3d(${(at.x - ww * left).toFixed(1)}px, ${(at.floor - hh + sole * at.px).toFixed(1)}px, 0)`; layer.style.opacity = at.show.toFixed(3);
    if (at.show > 0.01) { const eyeY = 1.22, mid = seen / 2 - sole, dist = (seen / 2) / Math.tan(10 * Math.PI / 180); me.draw(rig.solve(pose), pose, { eye: [pose.at[0], eyeY, dist], at: [pose.at[0], mid, 0], fov: 20, shift: [1 - 2 * left, 0], light: at.light }); }
    if ((at.show > 0.01 || want) && !document.hidden && (live || tour.on)) requestAnimationFrame(loop); else running = false;
  }
  document.addEventListener('visibilitychange', wakeUp);

  // ---------------------------------------------------------------- the tour
  const tour = {
    on: false, held: false, leaving: false, chapter: null, spot: null, shut: 0, stroll: 0, glance: false,
    bar: () => (small.matches ? Math.max(118, innerHeight * 0.17) : Math.max(92, innerHeight * 0.135)), topBar: () => (small.matches ? 50 : 58),
    talk() { return data && this.on && !this.held && !voice.paused ? mouthAt(data.mouth, clock) : null; },
  };
  const roleNames = ['analyst', 'engineer', 'auditor', 'developer', 'tester', 'cyber'];
  let data = null, voice = null, clock = 0, plan = null, road = null, said = -1, done = 0, before = false, tick = 0, lastTick = 0;

  async function load() {
    if (data) return; const r = await fetch(new URL('../../data/tour.json', import.meta.url)); if (!r.ok) throw new Error(`tour.json ${r.status}`); const d = await r.json();
    const raw = Uint8Array.from(atob(d.mouth), (c) => c.charCodeAt(0)); const n = raw.length / 5; const list = (k) => Array.from(raw.subarray(k * n, (k + 1) * n), k === 1 ? (v) => v - 100 : (v) => v); d.mouth = { fps: d.fps, open: list(0), wide: list(1), teeth: list(2), loud: list(3), stress: list(4) };
    plan = { acts: acts(d), captions: captions(d), chapters: chapters(d), wink: maybe(d, ...WINK), roles: roleNames.map((w) => maybe(d, '04', w)) }; data = d;
  }
  const middle = (el) => { const b = el.getBoundingClientRect(); const free = innerHeight - tour.bar() - tour.topBar(); return b.top + scrollY - tour.topBar() - Math.max(14, (free - b.height) / 2); };
  const survey = () => {                                              // the places on this screen, measured once per size
    const film = (id, t) => placeFor(document.getElementById(id), t) ?? middle($(`#${id} .film__frame`)); const end = root.scrollHeight - innerHeight; const pinnedEnd = (el) => el.offsetTop + el.offsetHeight - innerHeight; const hero = $('.hero');
    const c = $('.credits'); const creditsAt = (k) => c.offsetTop - innerHeight * 0.55 + (c.offsetHeight + innerHeight * 0.1) * k; const roleY = motion.on && gl && hero.offsetHeight > innerHeight * 1.5 ? pinnedEnd(hero) + 2 : $('.roles').offsetTop - tour.topBar();
    return route(data, { top: () => 0, roles: (k) => roleY + k * Math.max(0, $('.roles__list').getBoundingClientRect().height + 150 + $('#roles-title').offsetHeight - (innerHeight - tour.bar())), work: () => middle($('#work-title')), film, home: (id) => placeFor(document.getElementById(id)) ?? middle($(`#${id} .film__card`)), more: () => middle($('.more')), tin: (i, how) => tinPlace(i, how) ?? middle($(i ? '#tin-detector' : '#tin-stepwise')), review: () => middle($('.review__sheet')), job: (id) => (id ? positionOf(document.getElementById(id)) : root.classList.contains('is-flying') ? $('.rewind').offsetTop + 4 : middle($('.rewind__head'))), credits: creditsAt, contact: () => end });
  };

  function step(now) {
    if (!tour.on || tour.held) return; const dt = Math.min(0.1, (now - lastTick) / 1000); lastTick = now; requestAnimationFrame(step);
    // our own steady clock, kept true to the voice
    const heard = voice.currentTime; clock += voice.paused || voice.seeking ? 0 : dt; const off = heard - clock; clock += Math.abs(off) > 0.25 ? off : off * 0.12;
    const t = clock; const c = chapterAt(plan.chapters, t); tour.spot = chapterAt(plan.chapters, t, 1.75); if (c !== tour.chapter) { tour.chapter = c; chapter.textContent = CHAPTERS[c.id].name; if (!motion.on) blinkThen(() => { scrollTo({ top: road.y(Math.min(data.secs, c.t + 2.5)), behavior: 'instant' }); wake(); }); }
    const y = road.y(t), y2 = road.y(t + 0.35); if (motion.on) { scrollTo({ top: y, behavior: 'instant' }); wake(); }
    const pace = Math.abs(y2 - y) / 0.35 / innerHeight; const between = t < c.t + 1.3 || (c.id === 'career' && pace > 0.12); tour.stroll = c.id === 'career' ? clamp((pace - 0.10) * 2.2, 0, 1.15) : 0; tour.glance = !between && Math.sin(t * 0.9) > 0.35 && c.id !== 'hero' && c.id !== 'contact';
    while (done < plan.acts.length && t >= plan.acts[done].t) { const a = plan.acts[done++]; if (motion.on && t - a.t < 0.5) actor.act(a.act); }
    if (tick < 1 && t >= plan.wink) { tick = 1; actor.wink(); } if (c.id === 'roles') { const i = plan.roles.filter((s) => t >= s - 0.1).length - 1; roles?.preview(t < data.lines[4].start + 2.2 ? i : -1); } else if (tour.role) roles?.preview(-1); tour.role = c.id === 'roles';
    if (tick < 2 && t >= data.lines[2].end - 0.05) { tick = Math.max(tick, 2); if (motion.on) actor.hop(1.55); }
    let i = plan.captions.findIndex((x) => t >= x.t - 0.05 && t < x.end); if (i !== said) { said = i; words.textContent = i < 0 ? '' : plan.captions[i].text; }
    line.style.transform = `scaleX(${(t / data.secs).toFixed(4)})`; if (voice.ended || t >= data.secs - 0.02) finish(false);
  }

  // while the film plays, only its own controls can be reached with the keyboard
  const aside = (on) => { for (const el of document.querySelectorAll('body > .skip, body > .bar, body > .menu, body > main, body > footer')) el.inert = on; };
  let starting = false;
  async function play(fromStart = true) {
    if (starting || (tour.on && !tour.held)) return; starting = true; root.classList.add('is-loading-tour'); try { await begin(fromStart); } finally { starting = false; root.classList.remove('is-loading-tour'); }
  }
  async function begin(fromStart) {
     const again = tour.held;
    if (!voice) { voice = new Audio(new URL('../../assets/voice/tour.mp3', import.meta.url)); voice.preload = 'auto'; voice.addEventListener('pause', () => { if (tour.on && !tour.held && !voice.ended) hold(); }); }
    if (!again && fromStart) { voice.currentTime = 0; clock = 0; done = 0; said = -1; tick = 0; }
    const speaking = voice.play();                                    // inside the click, or the browser would refuse
    before = again ? before : sound.on; sound.set(true, { again: true }); sound.duck(0.42); make();
    try { await Promise.all([load(), speaking]); } catch (err) { console.warn('The tour could not start:', err.message); voice.pause(); sound.duck(1); if (!before) sound.set(false); return; }
    clock = voice.currentTime; plan.acts.forEach((a, i) => { if (a.t < clock - 0.2) done = Math.max(done, i + 1); }); road = survey(); tour.leaving = false; cinema.hidden = false; cinema.inert = false; resume.hidden = true; void cinema.offsetWidth; root.classList.add('is-touring'); root.classList.remove('is-held'); const slide = () => { tour.on = true; tour.held = false; aside(true); actor.still(); lastTick = performance.now(); animateBar(1); requestAnimationFrame(step); wakeUp(); pause.focus({ preventScroll: true }); };
    if (again && Math.abs(road.y(clock) - scrollY) > innerHeight * 0.6) blinkThen(() => { scrollTo({ top: road.y(clock), behavior: 'instant' }); wake(); slide(); }); else slide();
  }
  let barGoal = 0, barOn = false; function animateBar(to) { barGoal = to; if (barOn) return; barOn = true; let l = performance.now(); requestAnimationFrame(function f(n) { const dt = Math.min(0.05, (n - l) / 1000); l = n; tour.shut += (barGoal - tour.shut) * (motion.on ? 1 - Math.exp(-dt * 6) : 1); if (Math.abs(barGoal - tour.shut) < 0.002) { tour.shut = barGoal; barOn = false; } root.style.setProperty('--shut', tour.shut.toFixed(4)); if (barOn) requestAnimationFrame(f); }); }
  function hold() { if (!tour.on || tour.held) return; tour.held = true; aside(false); voice.pause(); sound.duck(1); root.classList.add('is-held'); root.classList.remove('is-touring'); words.textContent = ''; said = -1; roles?.preview(-1); animateBar(0); resume.hidden = false; if (cinema.contains(document.activeElement)) resume.querySelector('button').focus({ preventScroll: true }); cinema.inert = true; actor.still(); actor.act('hello'); wakeUp(); }
  function finish(early) {
    if (!tour.on) return; tour.on = false; tour.held = false; aside(false); voice.pause(); sound.duck(1); if (!before) sound.set(false); root.classList.remove('is-touring', 'is-held'); words.textContent = ''; said = -1; roles?.preview(-1); animateBar(0); if (cinema.contains(document.activeElement) || resume.contains(document.activeElement)) { const h = document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('section, header, main'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } cinema.inert = true; resume.hidden = true; setTimeout(() => { if (!tour.on) cinema.hidden = true; }, 900); tour.chapter = null; tour.spot = null; at.show = early ? at.show : 1; at.waved = true; at.came = false; at.nudge = performance.now() / 1000 + 20; wakeUp();
    for (const b of plays) if (b.dataset.again) (b.querySelector('[data-label]') ?? b).textContent = b.dataset.again;
  }
  for (const b of plays) b.addEventListener('click', () => { document.querySelector('.menu[open]')?.removeAttribute('open'); const go = () => play(true); if (tour.held) finish(true); if (scrollY > innerHeight * 0.3) { scrollTo({ top: 0, behavior: 'instant' }); wake(); } go(); });
  pause.addEventListener('click', hold); close.addEventListener('click', () => finish(true)); resume.querySelector('[data-tour-resume]').addEventListener('click', () => play(false)); resume.querySelector('[data-tour-end]').addEventListener('click', () => finish(true));
  // the visitor takes over: scrolling, touching the page or a key stops the film where it is
  const taking = (e) => { if (!tour.on || tour.held || e.target.closest?.('.cinema, .guide__resume')) return; if (e.type === 'keydown') { if (e.key === 'Escape') { finish(true); return; } if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return; if (e.key === ' ') e.preventDefault(); } hold(); };
  addEventListener('wheel', taking, { passive: true }); addEventListener('touchmove', taking, { passive: true }); addEventListener('pointerdown', taking); addEventListener('keydown', taking);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && tour.on) finish(true); });
  let sized = 0; addEventListener('resize', () => { clearTimeout(sized); sized = setTimeout(() => { if (tour.on && data) road = survey(); }, 160); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && tour.on && !tour.held) hold(); });
  return { play, get tour() { return tour; }, get clock() { return clock; }, seek(t) { if (voice && plan) { voice.currentTime = t; clock = t; done = plan.acts.filter((a) => a.t < t).length; } } };
}
