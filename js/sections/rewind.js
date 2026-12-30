// Experience as a flight back through time. Distance is real: one month is always the same length.
// It opens like the films, from a print on the page, and the lights stay down afterwards.

import { track, wake, lerp, smooth, clamp } from '../core/scroll.js';
import { motion } from '../core/motion.js';
import { whereIs } from '../core/cut.js';
import { sound } from '../core/sound.js';

const LENS = 1000;             // matches `perspective` in sections.css
const MONTH = 484;             // px of depth per month, so the cards keep pace with the tunnel behind them
const START = 0.055;           // scroll spent opening the picture
const roomy = matchMedia('(min-height: 561px)');
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const stamp = (s) => {                         // 'YYYY-MM' or 'now', as a running count of months
  if (s === 'now') { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); }
  const [y, m] = s.split('-').map(Number);
  return y * 12 + m - 1;
};
const pointer = [0, 0];
addEventListener('pointermove', (e) => { pointer[0] = (e.clientX / innerWidth) * 2 - 1; pointer[1] = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

export function startRewind({ gl, after }) {
  const root = document.documentElement;
  const section = document.querySelector('.rewind');
  const stage = section.querySelector('.rewind__stage');
  const screen = section.querySelector('.rewind__screen');
  const slot = section.querySelector('.rewind__slot');
  const title = section.querySelector('.rewind__head h2');
  const date = section.querySelector('.rewind__date');
  const canvas = section.querySelector('canvas');
  const cards = [...section.querySelectorAll('.rewind__world > li')];
  const jobs = cards.map((el) => ({
    el,
    from: stamp(el.dataset.from),
    to: stamp(el.dataset.to),
    stop: stamp(el.dataset.stop ?? el.dataset.to),
    study: /B\.Tech|Diploma/.test(el.querySelector('h3').textContent),
  }));
  const today = jobs[0].stop;
  const last = jobs.length - 1;

  let scene = null;
  let asked = false;
  const ask = () => {
    if (asked || !gl) return;
    asked = true;
    import('../scenes/tunnel.js').then((m) => m.create(canvas, { jobs, now: today })).then((s) => { s?.frame({ month: today + 3.4, pointer: [0, 0], dt: 0, now: 0 }); scene = s; wake(); }).catch((err) => console.warn('Tunnel scene unavailable:', err.message));
  };
  after.then(ask);

  const setMode = () => {
    root.classList.toggle('is-flying', gl && motion.on && roomy.matches);
    if (!root.classList.contains('is-flying')) {
      for (const { el } of jobs) { el.style.transform = ''; el.style.opacity = ''; el.classList.remove('is-near'); }
      for (const n of [screen, title, date]) { n.style.clipPath = ''; n.style.transform = ''; n.style.opacity = ''; }
    }
    wake();
  };
  motion.onChange(setMode);
  roomy.addEventListener('change', setMode);
  setMode();

  // scroll 0..1 > place among the stops, resting a while at each
  const spot = (p) => clamp((clamp((p - START) / (1 - START)) * (last + 0.5) - 0.22) / last) * last;
  const scrollFor = (i) => START + ((i + 0.22) / (last + 0.5)) * (1 - START);

  whereIs((el) => {
    const i = cards.indexOf(el);
    if (i < 0 || !root.classList.contains('is-flying')) return null;
    return section.offsetTop + scrollFor(i) * (section.offsetHeight - innerHeight);
  });

  let shown = '';
  track(section, ({ p, enter, exit, dt, now }) => {
    if (!root.classList.contains('is-flying')) { sound.scene('tunnel', 0); return; }
    ask();
    const W = stage.clientWidth;
    const H = stage.clientHeight;

    // ---- the print opens
    const open = smooth(0.004, START, p);
    const box = { x: slot.offsetLeft, y: slot.offsetTop, w: slot.offsetWidth, h: slot.offsetHeight };
    const view = { x: lerp(box.x, 0, open), y: lerp(box.y, 0, open), w: lerp(box.w, W, open), h: lerp(box.h, H, open) };
    screen.style.clipPath = open === 1 ? '' : `inset(${view.y.toFixed(1)}px ${(W - view.x - view.w).toFixed(1)}px ${(H - view.y - view.h).toFixed(1)}px ${view.x.toFixed(1)}px round ${(5 * (1 - open)).toFixed(1)}px)`;
    const e = 1 - (1 - enter) ** 2.2;
    const lean = enter === 1 ? '' : `translate3d(0, ${((1 - e) * -70).toFixed(1)}px, ${(-(1 - e) * 700).toFixed(1)}px) rotateX(${(-(1 - e) * 38).toFixed(2)}deg)`;
    screen.style.transform = lean;
    title.style.transform = lean;
    title.style.opacity = 1 - smooth(0, 0.45, open);
    date.style.opacity = smooth(0.5, 1, open);

    // ---- where we are in time
    const s = spot(p);
    const i = Math.min(last - 1, Math.floor(s));
    const u = s - i;
    const rest = 0.2;
    const x = clamp((u - rest) / (1 - rest * 2));
    const v = x * x * x * (x * (x * 6 - 15) + 10);
    const month = lerp(jobs[i].stop, jobs[i + 1].stop, v) + (1 - open) * 3.4;   // starts a little in the future
    const side = W < 800 ? 0 : Math.min(W * 0.17, 290);

    let near = -1;                                                  // the job whose sheet is in front of you
    jobs.forEach((j, k) => {
      let show = 0;
      if (k === i) show = 1 - clamp(v / 0.16);
      else if (k === i + 1) show = clamp((v - 0.62) / 0.34);
      if (k === 0) show *= smooth(0.55, 1, open);
      j.el.classList.toggle('is-near', show > 0.5);
      if (show > 0.5) near = k;
      j.el.style.opacity = show;
      if (!show) return;
      const dir = k % 2 ? 1 : -1;
      const deep = (j.stop - month) * MONTH;                       // > 0 once the camera has passed it
      j.el.style.transform = `translate3d(calc(-50% + ${dir * side}px), -50%, ${Math.min(Math.max(deep, -4200), LENS * 0.88).toFixed(1)}px) rotateY(${(dir * -24 * clamp(Math.abs(deep) / 1600)).toFixed(2)}deg)`;
    });

    const m = Math.min(today, Math.round(month));
    const text = `${NAMES[((m % 12) + 12) % 12]} ${Math.floor(m / 12)}`;
    if (text !== shown) date.textContent = shown = text;
    const info = scene?.frame({ month, view, pointer, dt, now });
    sound.print('career', enter, open, 0);
    sound.scene('tunnel', enter * (1 - exit) * (0.25 + 0.75 * open), p, { rush: info?.rush, year: Math.floor((month + 2.07) / 12), near });     // a gate goes by two months early: it stands ahead of the lens
  }, { ease: 8, onHide: () => sound.scene('tunnel', 0) });
}
