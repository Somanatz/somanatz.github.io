// Project films. Each starts as a print on the page, grows to fill the screen, plays as you scroll,
// then shrinks back beside its facts. Scroll position is the film's clock.

import { track, pinned, smooth, lerp, clamp, wake, idle } from '../core/scroll.js';
import { motion } from '../core/motion.js';
import { whereIs } from '../core/cut.js';
import { sound } from '../core/sound.js';

export const small = matchMedia('(max-width: 800px), (max-height: 560px)');
const pointer = [0, 0];
const CENTRE = [0, 0];
let moved = -9;
addEventListener('pointermove', (e) => { pointer[0] = (e.clientX / innerWidth) * 2 - 1; pointer[1] = (e.clientY / innerHeight) * 2 - 1; moved = performance.now() / 1000; }, { passive: true });
const aim = (now) => (now - moved < 1.6 ? pointer : CENTRE);      // a resting cursor stops steering, so a parked mouse never spoils a scene

const json = (name) => fetch(new URL(`../../data/${name}.json`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${name}.json ${r.status}`); return r.json(); });

// still: the scene time shown when motion is off. play: the stretch of scroll in which the scene runs.
const FILMS = {
  city: { scene: () => import('../scenes/city.js'), data: () => json('finance'), ui: () => import('./film-city.js'), still: 0.42, play: [0.03, 0.88] },
  library: { scene: () => import('../scenes/library.js'), data: () => json('library'), ui: () => import('./film-library.js'), still: 0.95, play: [0.03, 0.86] },
  face: { scene: () => import('../scenes/face.js'), data: () => null, ui: () => import('./film-face.js'), still: 0.72, play: [0.03, 0.86] },
  stage: { scene: () => import('../scenes/stage.js'), data: () => null, ui: () => import('./film-stage.js'), still: 0.9, play: [0.03, 0.56] },
};
const OPEN = [0.012, 0.115];
const CLOSE = [0.875, 0.975];
const HOME = 0.99;               // where links land: picture back on the page, facts beside it

// On small screens the frame pins by itself and the facts slide up over it
function measure(rect, vh, el) {
  if (!small.matches) return pinned(rect, vh);
  const frame = el.querySelector('.film__frame').offsetHeight;
  const room = el.querySelector('.film__card').offsetTop - frame;
  return { p: clamp(-rect.top / Math.max(1, room)), enter: clamp(1 - rect.top / vh), exit: clamp((-rect.top - room) / frame) };
}

// Scroll position at which a film reaches scene time t (or its resting place), or null when it is not pinned
export function placeFor(el, t = null) {
  if (!motion.on || !el.classList.contains('has-gl')) return null;
  const [a, b] = FILMS[el.dataset.film].play;
  if (small.matches) {
    const card = el.querySelector('.film__card');
    const room = card.offsetTop - el.querySelector('.film__frame').offsetHeight;
    return el.offsetTop + (t === null ? room + innerHeight * 0.55 : room * t);
  }
  return el.offsetTop + (el.offsetHeight - innerHeight) * (t === null ? HOME : a + (b - a) * t);
}
whereIs((el) => (el.dataset?.film ? placeFor(el) : null));

export function startFilms({ gl, ready }) {
  const waiting = [];
  for (const el of document.querySelectorAll('[data-film]')) {
    if (gl) el.classList.add('has-gl');                 // decided once, before anyone scrolls, so the page never jumps
    const spec = FILMS[el.dataset.film];
    const film = dress(el, spec, gl);                   // words and controls work straight away
    if (!gl) continue;
    let going = null;
    const start = () => (going ??= shoot(el, spec, film).catch((err) => { console.warn(`${el.id}:`, err); el.classList.add('is-still'); }));
    waiting.push(start);
    // needed now: someone has jumped or scrolled close
    const close = new IntersectionObserver(([e]) => { if (e.isIntersecting) { close.disconnect(); start(); } }, { rootMargin: '60% 0px' });
    close.observe(el);
  }
  // otherwise build them one by one in quiet moments after the opening, so the scroll itself stays smooth
  return ready.then(async () => { for (const start of waiting) { await idle(); await start(); } });
}

// Subtitles, sliders, search, quiz. `film.scene` is filled in later by shoot().
async function dress(el, spec, gl) {
  const film = { scene: null, screen: gl ? makeScreen(el) : null };
  const [data, ui] = await Promise.all([spec.data(), spec.ui()]);
  film.data = data;
  Object.assign(film, ui.start({ el, data, film, say: subtitles(el.querySelector('.film__sub')) }));
  return film;
}

// ---------------------------------------------------------------- the screen: a layer that is either inside
// the frame (phones, motion off) or spread over the whole stage and clipped down to the frame
function makeScreen(el) {
  const stage = el.querySelector('.film__stage');
  const frame = el.querySelector('.film__frame');
  const card = el.querySelector('.film__card');
  const sheet = el.querySelector('.film__sheet');
  const layer = document.createElement('div');
  layer.className = 'film__screen';
  layer.append(...[...frame.children].filter((n) => !n.matches('.still')));
  const bars = [document.createElement('i'), document.createElement('i')];
  for (const b of bars) { b.className = 'film__bar'; b.setAttribute('aria-hidden', 'true'); layer.append(b); }
  layer.setAttribute('data-guides', '');
  frame.removeAttribute('data-guides');

  const s = { layer, wide: false, open: 0, view: null, slot: { x: 0, y: 0, w: 1, h: 1 } };
  const settle = () => {
    s.wide = motion.on && !small.matches;
    const home = s.wide ? stage : frame;
    if (layer.parentNode !== home) home.append(layer);
    layer.classList.toggle('is-wide', s.wide);
    for (const n of [layer, sheet, frame, card]) { n.style.transform = ''; n.style.opacity = ''; }
    layer.style.clipPath = '';
    measureSlot();
  };
  const measureSlot = () => { s.slot = { x: frame.offsetLeft, y: frame.offsetTop, w: frame.offsetWidth, h: frame.offsetHeight }; };
  new ResizeObserver(measureSlot).observe(frame);
  new ResizeObserver(measureSlot).observe(stage);
  motion.onChange(settle);
  small.addEventListener('change', settle);
  settle();
  layer.guideRect = () => { const r = layer.getBoundingClientRect(); const v = s.view ?? { x: 0, y: 0, w: r.width, h: r.height }; return { left: r.left + v.x, top: r.top + v.y, right: r.left + v.x + v.w, bottom: r.top + v.y + v.h, width: v.w, height: v.h }; };

  // reaching a covered control with the keyboard brings the page back
  card.addEventListener('focusin', () => {
    if (!s.wide) return;
    requestAnimationFrame(() => {                       // after the browser's own scroll to the control
      const p = (scrollY - el.offsetTop) / (el.offsetHeight - innerHeight);
      if (p <= OPEN[0] * 1.5 || p >= CLOSE[1] - 0.004) return;
      scrollTo({ top: placeFor(el), behavior: 'instant' });
      wake();
    });
  });

  s.arrange = (p, enter, exit) => {
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    if (s.wide) {
      s.open = smooth(...OPEN, p) * (1 - smooth(...CLOSE, p));
      const k = s.open;
      const { x, y, w, h } = s.slot;
      s.view = { x: lerp(x, 0, k), y: lerp(y, 0, k), w: lerp(w, W, k), h: lerp(h, H, k) };
      const v = s.view;
      layer.style.clipPath = k === 1 ? '' : `inset(${v.y.toFixed(1)}px ${(W - v.x - v.w).toFixed(1)}px ${(H - v.y - v.h).toFixed(1)}px ${v.x.toFixed(1)}px round ${(5 * (1 - k)).toFixed(1)}px)`;
      const facts = 1 - smooth(0.02, 0.34, k);
      card.style.opacity = facts === 1 ? '' : facts;
      layer.style.setProperty('--left', `${v.x.toFixed(1)}px`);
      layer.style.setProperty('--mid', `${(v.x + v.w / 2).toFixed(1)}px`);
      layer.style.setProperty('--across', `${v.w.toFixed(0)}px`);
      layer.style.setProperty('--below', `${(H - v.y - v.h).toFixed(1)}px`);
    } else {
      s.open = motion.on ? 1 : 0;
      s.view = null;
      layer.style.setProperty('--left', '0px');
      layer.style.setProperty('--mid', '50%');
      layer.style.setProperty('--across', '100%');
      layer.style.setProperty('--below', '0px');
    }
    layer.style.setProperty('--open', s.open.toFixed(3));
    tilt(s, sheet, frame, enter, exit);
  };
  return s;
}

// Sheets swing up out of depth as they arrive and lean away as they leave
function tilt(s, sheet, frame, enter, exit) {
  const targets = s.wide ? [sheet, s.layer] : [frame];
  const still = !motion.on || (enter === 1 && exit === 0);
  let move = '';
  if (!still) {
    const e = 1 - (1 - enter) ** 2.2;
    const lens = s.wide ? '' : 'perspective(1100px) ';
    move = `${lens}translate3d(0, ${((1 - e) * -90).toFixed(2)}px, ${(-(1 - e) * 760 - exit * 420).toFixed(1)}px) rotateX(${(-(1 - e) * 40 + exit * 26).toFixed(2)}deg)`;
  }
  for (const n of targets) if (n.style.transform !== move) n.style.transform = move;
}

// ---------------------------------------------------------------- the 3D scene. The still stays up until the first real frame is ready.
async function shoot(el, spec, dressed) {
  const film = await dressed;
  const { screen } = film;
  const canvas = screen.layer.querySelector('canvas');
  const [a, b] = spec.play;
  const clock = (p) => (small.matches ? p : clamp((p - a) / (b - a)));
  const move = (p, enter, exit) => {
    screen.arrange(p, enter, exit);
    if (motion.on) sound.print(el.dataset.film, enter, screen.open, exit);
  };
  track(el, ({ p, enter, exit }) => move(p, enter, exit), { measure });                    // depth, and its paper, do not wait for the scene

  const scene = await (await spec.scene()).create(canvas, film.data);
  if (!scene) { el.classList.add('is-still'); return; }
  canvas.addEventListener('webglcontextlost', () => el.classList.add('is-still'));
  film.scene = scene;
  await idle();
  scene.frame({ t: spec.still, pointer: [0, 0], dt: 0, now: 0, bare: true });               // one unseen frame, so the first visible one is quick
  el.classList.add('is-live');

  track(el, ({ p, enter, exit, dt, now }) => {
    const on = motion.on;
    const t = on ? clock(p) : spec.still;
    move(p, enter, exit);
    const info = scene.frame({ t, view: screen.view, rest: screen.slot.w / screen.slot.h, pointer: on ? aim(now) : CENTRE, dt: on ? dt : 0, now: on ? now : 0, bare: !on, ...film.state?.({ t, dt, now }) });
    film.frame?.({ t, info, on, open: screen.open });
    sound.scene(el.dataset.film, on ? enter * (1 - exit) * (0.25 + 0.75 * screen.open) : 0, t, info);
  }, { measure, onHide: () => sound.scene(el.dataset.film, 0) });
  motion.onChange(wake);
}

// Film subtitles: a list of [from, text], swapped with a short dip
function subtitles(node) {
  let current = '';
  let timer = 0;
  if (node) node.style.transition = 'opacity .22s';
  return (text) => {
    if (!node || text === current) return;
    current = text;
    clearTimeout(timer);
    node.style.opacity = 0;
    timer = setTimeout(() => { node.textContent = text; node.style.opacity = text ? 1 : 0; }, node.textContent ? 200 : 0);
  };
}

export function lineAt(lines, t) {
  let out = '';
  for (const [from, text] of lines) if (t >= from) out = text;
  return out;
}

export { smooth };
