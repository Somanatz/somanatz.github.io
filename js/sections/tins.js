// From my GitHub. Film tins roll across the page; the one that leaves wipes its text away and uncovers the next.
// Phones and still pages get a list with pictures of the same tins instead.

import { track, wake, idle, smooth, clamp } from '../core/scroll.js';
import { motion } from '../core/motion.js';
import { lite } from '../core/gl.js';
import { whereIs } from '../core/cut.js';
import { sound } from '../core/sound.js';

const roomy = matchMedia('(min-width: 801px) and (min-height: 561px)');
const ROLL = 0.40;                 // share of each tin's scroll spent rolling in
const LAST = 0.72;                 // the last one leaves the stage standing
const pointer = [0, 0];
addEventListener('pointermove', (e) => { pointer[0] = (e.clientX / innerWidth) * 2 - 1; pointer[1] = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

export const readTins = (section) => [...section.querySelectorAll('[data-tin]')].map((el) => ({
  el, name: el.dataset.label.replaceAll('\\n', '\n'), tools: el.dataset.tools, dates: el.dataset.dates, commits: +el.dataset.commits, paint: el.dataset.paint.split(' ').map(Number),
}));

// scroll 0..1 > where the row of tins has got to, and how far the lid is off the one that is standing
export function tinsAt(p, count, enter = 1) {
  if (p <= 0 && enter < 1) return { at: smooth(0.25, 1, enter) - 1, open: 0, i: 0 };        // the first one rolls in as the page comes up
  const s = p * (count - 1 + LAST) ;
  const i = Math.min(count - 1, Math.floor(s + 1 - LAST));
  const u = s - (i - 1 + LAST);                                   // 0..1 through this tin's share (the first one starts at rest)
  const k = i === 0 ? 1 : clamp(u / ROLL);
  const at = i === 0 ? 0 : i - 1 + k * k * (3 - 2 * k);
  const rest = i === 0 ? clamp(s / LAST) : clamp((u - ROLL) / (1 - ROLL));
  const open = smooth(0.06, 0.48, rest) * (i === count - 1 ? 1 : 1 - smooth(0.80, 0.99, rest));
  return { at, open, i };
}
// the scroll position at which tin i stands open
export const placeOf = (i, count) => (i === 0 ? LAST * 0.62 : i - 1 + LAST + ROLL + (1 - ROLL) * 0.62) / (count - 1 + LAST);

// for the tour: tin i with its lid shut (0) or rolled off (1), or null when the tins are only a list
export function tinPlace(i, how) {
  const section = document.querySelector('.tins');
  if (!document.documentElement.classList.contains('is-rolling')) return null;
  const count = section.querySelectorAll('[data-tin]').length;
  const from = i === 0 ? 0 : i - 1 + LAST + ROLL; const rest = i === 0 ? LAST : 1 - ROLL;
  return section.offsetTop + (section.offsetHeight - innerHeight) * ((from + rest * (0.05 + 0.65 * how)) / (count - 1 + LAST));
}

export function startTins({ gl, after }) {
  const root = document.documentElement;
  const section = document.querySelector('.tins');
  const canvas = section.querySelector('canvas');
  const tins = readTins(section);
  const list = section.querySelector('.tins__list');
  const can = gl && !lite;                                        // phones keep their few 3D canvases for the films
  let was = 0; let speed = 0;
  let scene = null;
  let going = null;
  const ask = () => { if (can) going ??= import('../scenes/tins.js').then((m) => m.create(canvas, tins)).then(async (s) => { await idle(); s?.frame({ at: 0, open: 0 }); scene = s; setMode(); }).catch((err) => { console.warn('Tins unavailable:', err.message); failed = true; setMode(); }); };
  let failed = false;
  canvas.addEventListener('webglcontextlost', () => { failed = true; setMode(); });

  const setMode = () => {
    const on = can && !failed && motion.on && roomy.matches;
    if (root.classList.contains('is-rolling') !== on) root.classList.toggle('is-rolling', on);
    if (!on) for (const { el } of tins) { el.classList.remove('is-here'); el.style.clipPath = ''; }
    wake();
  };
  motion.onChange(setMode);
  roomy.addEventListener('change', setMode);
  setMode();
  after.then(ask);

  const scrollFor = (i) => section.offsetTop + (section.offsetHeight - innerHeight) * placeOf(i, tins.length);
  whereIs((el) => {
    if (!root.classList.contains('is-rolling')) return null;
    if (el === section) return section.offsetTop;
    const i = tins.findIndex((t) => t.el === el);
    return i < 0 ? null : scrollFor(i);
  });
  // reaching a link with the keyboard brings its tin round
  section.addEventListener('focusin', (e) => {
    const i = tins.findIndex((t) => t.el.contains(e.target));
    if (i >= 0 && root.classList.contains('is-rolling') && !e.target.matches(':hover')) { scrollTo({ top: scrollFor(i), behavior: 'instant' }); wake(); }
  });

  track(section, ({ p, enter, exit, dt, now }) => {
    if (!root.classList.contains('is-rolling')) { sound.scene('tins', 0); return; }
    ask();
    const { at, open } = tinsAt(p, tins.length, enter);
    const info = scene?.frame({ at, open, pointer, dt, now, spot: 0.71 });
    const i = Math.floor(at + 1e-6); const u = at - i;
    const box = list.offsetWidth; const w = innerWidth;
    // the edge of the wipe is the middle of the tin, as it stands on the screen
    const edge = i < 0 ? 0 : info && u > 0 ? clamp((info.x * w) / box, -0.05, 1.05) * 100 : 100;
    tins.forEach(({ el }, k) => {
      const here = k === i || (k === i + 1 && u > 0);
      el.classList.toggle('is-here', here);
      el.style.clipPath = !here || u === 0 || i < 0 ? '' : k === i ? `inset(0 ${(100 - edge).toFixed(2)}% 0 0)` : `inset(0 0 0 ${edge.toFixed(2)}%)`;
    });
    speed += (Math.abs(at - was) / Math.max(dt, 0.008) - speed) * (1 - Math.exp(-dt * 12)); was = at;
    sound.scene('tins', enter * (1 - exit), at, { open, speed });
  }, { ease: 8, onHide: () => sound.scene('tins', 0) });
}
