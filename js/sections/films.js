// Pinned project films. Scroll position is each film's clock; the sheet itself swings through depth.

import { track, pinned, smooth, clamp, wake, idle } from '../core/scroll.js';
import { motion } from '../core/motion.js';
import { whereIs } from '../core/cut.js';

const small = matchMedia('(max-width: 800px), (max-height: 560px)');
const pointer = [0, 0];
addEventListener('pointermove', (e) => { pointer[0] = (e.clientX / innerWidth) * 2 - 1; pointer[1] = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

const json = (name) => fetch(new URL(`../../data/${name}.json`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${name}.json ${r.status}`); return r.json(); });

// still: the moment shown when motion is off. land: the moment a link jumps to.
const FILMS = {
  city: { scene: () => import('../scenes/city.js'), data: () => json('finance'), ui: () => import('./film-city.js'), still: 0.5, land: 0.12 },
  library: { scene: () => import('../scenes/library.js'), data: () => json('library'), ui: () => import('./film-library.js'), still: 0.9, land: 0.9 },
  face: { scene: () => import('../scenes/face.js'), data: () => null, ui: () => import('./film-face.js'), still: 0.7, land: 0.6 },
  stage: { scene: () => import('../scenes/stage.js'), data: () => null, ui: () => import('./film-stage.js'), still: 0.8, land: 0.6 },
};

// On small screens the frame pins by itself and the facts slide up over it
function measure(rect, vh, el) {
  if (!small.matches) return pinned(rect, vh);
  const frame = el.querySelector('.film__frame').offsetHeight;
  const room = el.querySelector('.film__card').offsetTop - frame;
  return { p: clamp(-rect.top / Math.max(1, room)), enter: clamp(1 - rect.top / vh), exit: clamp((-rect.top - room) / frame) };
}

// Scroll position at which a film reaches time t, or null when it is not pinned
export function placeFor(el, t) {
  if (!motion.on || !el.classList.contains('has-gl')) return null;
  const room = small.matches ? el.querySelector('.film__card').offsetTop - el.querySelector('.film__frame').offsetHeight : el.offsetHeight - innerHeight;
  return el.offsetTop + room * t;
}
whereIs((el) => (el.dataset?.film ? placeFor(el, FILMS[el.dataset.film].land) : null));

export function startFilms({ gl, ready }) {
  const waiting = [];
  for (const el of document.querySelectorAll('[data-film]')) {
    if (gl) el.classList.add('has-gl');                 // decided once, before anyone scrolls, so the page never jumps
    const spec = FILMS[el.dataset.film];
    const film = dress(el, spec);                       // words and controls work straight away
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
async function dress(el, spec) {
  const [data, ui] = await Promise.all([spec.data(), spec.ui()]);
  const film = { data, scene: null };
  Object.assign(film, ui.start({ el, data, film, say: subtitles(el.querySelector('.film__sub')) }));
  return film;
}

// The 3D scene. The still picture stays up until the first real frame is ready.
async function shoot(el, spec, dressed) {
  const canvas = el.querySelector('canvas');
  const sheet = el.querySelector('.film__sheet');
  const frame = el.querySelector('.film__frame');
  track(el, ({ enter, exit }) => tilt(motion.on, sheet, frame, enter, exit), { measure });   // depth does not wait either

  const [film, made] = await Promise.all([dressed, spec.scene()]);
  const scene = await made.create(canvas, film.data);
  if (!scene) { el.classList.add('is-still'); return; }
  canvas.addEventListener('webglcontextlost', () => el.classList.add('is-still'));
  film.scene = scene;
  await idle();
  scene.frame({ t: spec.still, pointer: [0, 0], dt: 0, now: 0 });     // one unseen frame, so the first visible one is quick
  el.classList.add('is-live');

  track(el, ({ p, enter, exit, dt, now }) => {
    const on = motion.on;
    const t = on ? p : spec.still;
    tilt(on, sheet, frame, enter, exit);
    const info = scene.frame({ t, pointer: on ? pointer : [0, 0], dt, now: on ? now : 0, ...film.state?.({ t, dt, now }) });
    film.frame?.({ t, info, on, enter, exit });
  }, { measure });
  motion.onChange(wake);
}

function tilt(on, sheet, frame, enter, exit) {
  const target = small.matches ? frame : sheet;
  const other = small.matches ? sheet : frame;
  if (other.style.transform) other.style.transform = '';
  if (!on || (enter === 1 && exit === 0)) { if (target.style.transform) target.style.transform = ''; return; }
  const e = 1 - (1 - enter) ** 2.2;
  const lens = small.matches ? 'perspective(1100px) ' : '';
  const back = -(1 - e) * 760 - exit * 420;
  const lean = -(1 - e) * 40 + exit * 26;
  target.style.transform = `${lens}translate3d(0, ${(1 - e) * -90}px, ${back}px) rotateX(${lean}deg)`;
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
