// A mouse wheel moves a page in jumps. Here each notch only moves the goal, and the page glides after it on a spring.
// Trackpads, touch, the keyboard and the scroll bar are left exactly as the browser does them.

import { motion } from './motion.js';
import { spring } from './scroll.js';

// Is this a notched wheel? Trackpads send many small steps, often with fractions or sideways movement.
export function notched(e) {
  if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey || e.deltaX) return false;
  if (e.deltaMode === 1) return true;                             // Firefox counts lines
  const legacy = Math.abs(e.wheelDeltaY ?? 0);
  return Math.abs(e.deltaY) >= 50 && (legacy === 0 || legacy % 120 === 0);
}

// does something under the pointer scroll by itself?
function inner(el) {
  for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
    if (el.tagName === 'SELECT') return true;
  }
  return false;
}

export function startWheel() {
  if (!matchMedia('(pointer: fine)').matches) return;
  const root = document.documentElement;
  let goal = 0; let at = 0; let speed = 0; let going = false; let last = 0; let put = 0;
  const stop = () => { going = false; speed = 0; };
  addEventListener('wheel', (e) => {
    if (!motion.on || e.defaultPrevented || !notched(e) || root.classList.contains('opening') && !root.classList.contains('is-settled') || root.classList.contains('is-touring') || inner(e.target)) { stop(); return; }
    e.preventDefault();
    if (!going) { at = goal = scrollY; speed = 0; }
    goal = Math.max(0, Math.min(root.scrollHeight - innerHeight, goal + (e.deltaMode === 1 ? e.deltaY * 34 : e.deltaY)));
    if (!going) { going = true; last = performance.now(); put = scrollY; requestAnimationFrame(step); }
  }, { passive: false });
  for (const type of ['keydown', 'pointerdown', 'touchstart']) addEventListener(type, stop, { passive: true });
  function step(now) {
    if (!going) return;
    if (Math.abs(scrollY - put) > 3) { stop(); return; }          // something else has moved the page: let it
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    [at, speed] = spring(at, goal, speed, 11, dt);
    if (Math.abs(goal - at) < 0.4 && Math.abs(speed) < 8) at = goal;
    scrollTo({ top: at, behavior: 'instant' }); put = scrollY;
    if (at === goal) stop(); else requestAnimationFrame(step);
  }
}
