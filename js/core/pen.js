// The cursor: a blue dot with a tapering tail, and guide lines (like a labelling tool) over film frames.

import { motion } from './motion.js';

const TAIL_MS = 130;      // how much of the recent path the tail covers
const HEAD = 4.6;         // half-width of the tail where it meets the dot
const CONTROLS = 'a, button, summary, select, input, label, [role=button]';

export function startPen() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const root = document.documentElement;
  const dot = Object.assign(document.createElement('div'), { className: 'pen-dot' });
  const gx = Object.assign(document.createElement('div'), { className: 'pen-guide' });
  const gy = Object.assign(document.createElement('div'), { className: 'pen-guide' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'pen-tail');
  const tail = svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
  for (const el of [svg, gx, gy, dot]) { el.setAttribute('aria-hidden', 'true'); document.body.append(el); }

  let trail = [];
  let drawing = false;
  let frame = null;
  let rest = 0;
  let x = 0;
  let y = 0;

  function move(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    // coalesced events give the tail its true curve on fast moves
    const steps = e.getCoalescedEvents?.() ?? [];
    for (const s of steps.length ? steps : [e]) trail.push([s.clientX, s.clientY, s.timeStamp]);
    x = e.clientX; y = e.clientY;
    if (!root.classList.contains('pen')) root.classList.add('pen');
    dot.classList.add('is-on');
    dot.style.translate = `${x}px ${y}px`;     // not transform: the dot grows over buttons, and scale would move it too
    root.classList.remove('pen-rests'); clearTimeout(rest); rest = setTimeout(() => root.classList.add('pen-rests'), 1800);
    guides();
    paint();                                  // same moment as the dot, so the two never part
    if (!drawing) { drawing = true; requestAnimationFrame(draw); }
  }

  function paint() {
    const now = performance.now();
    trail = trail.filter((p) => now - p[2] < TAIL_MS);
    tail.setAttribute('d', motion.on && trail.length > 1 ? ribbon([...trail, [x, y, now]], now) : '');
  }

  function draw() {
    paint();
    if (trail.length) requestAnimationFrame(draw); else drawing = false;
  }

  function guides() {
    const r = frame?.guideRect?.() ?? frame?.getBoundingClientRect();
    const on = !!r && x > r.left && x < r.right && y > r.top && y < r.bottom;
    gx.classList.toggle('is-on', on);
    gy.classList.toggle('is-on', on);
    if (!on) return;
    gx.style.cssText = `left:${r.left}px;top:${y}px;width:${r.width}px;height:1px`;
    gy.style.cssText = `left:${x}px;top:${r.top}px;width:1px;height:${r.height}px`;
  }

  addEventListener('pointermove', move, { passive: true });
  addEventListener('scroll', guides, { passive: true });
  addEventListener('pointerover', (e) => {
    dot.classList.toggle('is-over', !!e.target.closest?.(CONTROLS));
    frame = e.target.closest?.('[data-guides]') ?? null;
    guides();
  });
  addEventListener('pointerdown', () => dot.classList.add('is-down'));
  addEventListener('pointerup', () => dot.classList.remove('is-down'));
  document.addEventListener('mouseleave', () => { dot.classList.remove('is-on'); trail = []; frame = null; guides(); });
}

// Outline of a stroke that is widest at the dot and thins to nothing at its oldest point
function ribbon(points, now) {
  const left = [];
  const right = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const w = HEAD * Math.max(0, 1 - (now - points[i][2]) / TAIL_MS) ** 1.35;
    left.push([points[i][0] - (dy / len) * w, points[i][1] + (dx / len) * w]);
    right.push([points[i][0] + (dy / len) * w, points[i][1] - (dx / len) * w]);
  }
  return `${curve(left, 'M')}${curve(right.reverse(), 'L')}Z`;
}

function curve(pts, start) {
  let d = `${start}${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += `Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const z = pts[pts.length - 1];
  return `${d}L${z[0].toFixed(1)} ${z[1].toFixed(1)}`;
}
