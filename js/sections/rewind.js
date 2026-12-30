// Experience as a flight back through time. Distance is real: one month is always the same length.

import { track, wake, lerp, clamp } from '../core/scroll.js';
import { motion } from '../core/motion.js';
import { whereIs } from '../core/cut.js';

const MONTH = 150;             // px of depth per month
const LENS = 1000;             // matches `perspective` in sections.css
const roomy = matchMedia('(min-height: 561px)');
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const stamp = (s) => {                         // 'YYYY-MM' or 'now', as a running count of months
  if (s === 'now') { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); }
  const [y, m] = s.split('-').map(Number);
  return y * 12 + m - 1;
};

export function startRewind() {
  const root = document.documentElement;
  const section = document.querySelector('.rewind');
  const date = section.querySelector('.rewind__date');
  const canvas = section.querySelector('.rewind__floor');
  const ctx = canvas.getContext('2d');
  const cards = [...section.querySelectorAll('.rewind__world > li')];
  const jobs = cards.map((el) => ({
    el,
    from: stamp(el.dataset.from),
    to: stamp(el.dataset.to),
    stop: stamp(el.dataset.stop ?? el.dataset.to),
    study: /B\.Tech|Diploma/.test(el.querySelector('h3').textContent),
  }));
  const now = jobs[0].stop;
  for (const j of jobs) j.z = (now - j.stop) * MONTH;
  const last = jobs.length - 1;

  const setMode = () => {
    root.classList.toggle('is-flying', motion.on && roomy.matches);
    if (!root.classList.contains('is-flying')) for (const { el } of jobs) { el.style.transform = ''; el.style.opacity = ''; el.classList.remove('is-near'); }
    wake();
  };
  motion.onChange(setMode);
  roomy.addEventListener('change', setMode);
  setMode();

  // scroll 0..1 > place among the stops, resting a while at each
  const spot = (p) => clamp((p * (last + 0.5) - 0.25) / last) * last;
  const scrollFor = (i) => (i + 0.25) / (last + 0.5);

  whereIs((el) => {
    const i = cards.indexOf(el);
    if (i < 0 || !root.classList.contains('is-flying')) return null;
    return section.offsetTop + scrollFor(i) * (section.offsetHeight - innerHeight);
  });

  let W = 0;
  let H = 0;
  let shown = '';
  track(section, ({ p, dt }) => {
    if (!root.classList.contains('is-flying')) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (w !== W || h !== H || canvas.width !== Math.round(w * dpr)) { W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }

    const s = spot(p);
    const i = Math.min(last - 1, Math.floor(s));
    const u = s - i;
    const rest = 0.2;
    const x = clamp((u - rest) / (1 - rest * 2));
    const v = x * x * x * (x * (x * 6 - 15) + 10);
    const cam = lerp(jobs[i].z, jobs[i + 1].z, v);
    const narrow = W < 800;
    const side = narrow ? 0 : Math.min(W * 0.17, 270);

    jobs.forEach((j, k) => {
      const d = cam - j.z;                                   // >0 once the camera has passed it
      let show = 0;
      if (k === i) show = 1 - clamp(v / 0.3);
      else if (k === i + 1) show = clamp((v - 0.45) / 0.45);
      const near = show > 0.5;
      j.el.classList.toggle('is-near', near);
      j.el.style.opacity = show;
      if (!show) return;
      const dir = k % 2 ? 1 : -1;
      const swing = clamp(Math.abs(d) / 1400);
      j.el.style.transform = `translate3d(calc(-50% + ${dir * side}px), -50%, ${Math.min(d, LENS * 0.86)}px) rotateY(${dir * -26 * swing}deg)`;
    });

    const m = Math.round(now - cam / MONTH);
    const text = `${NAMES[((m % 12) + 12) % 12]} ${Math.floor(m / 12)}`;
    if (text !== shown) date.textContent = shown = text;
    floor(cam, dpr, Math.abs(cam - (floor.was ?? cam)) / Math.max(dt, 0.008));
    floor.was = cam;
  }, { ease: 8 });

  // ---- the ground: month lines, year frames, and one bar per job at its true length
  function floor(cam, dpr, speed) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H * 0.46;                                     // vanishing point, matches perspective-origin
    const drop = H * 0.40;
    const FAR = 9000;
    const at = (z, X, Y) => { const k = LENS / (LENS + z); return [cx + X * k, cy + Y * k, k]; };
    const fade = (z) => clamp(1 - z / FAR) ** 1.6;
    const half = W < 800 ? W * 0.56 : Math.max(W * 0.62, 420);

    // months ahead of the camera (z grows into the past)
    const first = Math.ceil((cam - LENS * 0.8) / MONTH);
    const end = Math.min((now - stamp('2017-01')), Math.floor((cam + FAR) / MONTH));
    for (let n = end; n >= Math.max(0, first); n--) {
      const z = n * MONTH - cam;
      const month = now - n;
      const isYear = ((month % 12) + 12) % 12 === 0;
      const [x0, y0, k] = at(z, -half, drop);
      const [x1] = at(z, half, drop);
      ctx.strokeStyle = `rgba(11,11,13,${(isYear ? 0.62 : 0.20) * fade(z)})`;
      ctx.lineWidth = isYear ? Math.min(2.4, 1.6 * k + 0.4) : 1;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
      if (isYear) {
        const [, top] = at(z, 0, -H * 0.66);
        ctx.strokeStyle = `rgba(11,11,13,${0.30 * fade(z)})`;
        ctx.strokeRect(x0, top, x1 - x0, y0 - top);
        const size = 150 * k;
        if (size > 9 && size < 520) {
          ctx.fillStyle = `rgba(11,11,13,${0.85 * fade(z) * clamp((LENS * 0.8 + z) / 500)})`;
          ctx.font = `640 ${size}px "Anek Latin", sans-serif`;
          if ('fontStretch' in ctx) ctx.fontStretch = 'expanded';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(String(Math.floor(month / 12)), x0 + 16 * k, y0 - 14 * k);
        }
      }
    }
    // work in blue on the right lane, study in black on the left
    for (const j of [...jobs].reverse()) {
      const a = (now - j.to) * MONTH - cam - (j === jobs[0] ? 0 : MONTH * 0.5);
      const b = (now - j.from) * MONTH - cam + MONTH * 0.42;
      const z0 = Math.max(a, -LENS * 0.72);
      const z1 = Math.min(b, FAR);
      if (z1 <= z0) continue;
      const lane = j.study ? -150 : 34;
      const wide = 116;
      const p0 = at(z0, lane, drop), p1 = at(z0, lane + wide, drop), p2 = at(z1, lane + wide, drop), p3 = at(z1, lane, drop);
      const g = ctx.createLinearGradient(0, p0[1], 0, p2[1]);
      const c = j.study ? '11,11,13' : '0,64,255';
      g.addColorStop(0, `rgba(${c},${0.95 * fade(Math.max(0, z0))})`);
      g.addColorStop(1, `rgba(${c},${0.95 * fade(z1)})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath(); ctx.fill();
    }
    // clear the ground under the date, so the type always sits on paper
    ctx.globalCompositeOperation = 'destination-out';
    const clear = ctx.createLinearGradient(0, H * 0.70, 0, H * (W < 800 ? 0.84 : 0.82));
    clear.addColorStop(0, 'rgba(0,0,0,0)');
    clear.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = clear;
    ctx.fillRect(0, H * 0.70, W, H * 0.30);
    ctx.globalCompositeOperation = 'source-over';
    // the faster the rewind, the longer the streaks
    const rush = clamp(speed / 9000);
    if (rush > 0.04) {
      ctx.lineWidth = 1;
      for (let n = 0; n < 34; n++) {
        const a = n * 2.39996;
        const R = 260 + ((n * 97) % 420);
        const z = (((n * 613 - cam * 1.0) % 3200) + 3200) % 3200 - 500;
        const X = Math.cos(a) * R * 1.7, Y = Math.sin(a) * R * 0.8 - H * 0.08;
        const [ax, ay] = at(z, X, Y), [bx, by] = at(z + 60 + 700 * rush, X, Y);
        ctx.strokeStyle = `rgba(11,11,13,${0.42 * rush * fade(z)})`;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
    }
  }
}
