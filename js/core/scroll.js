// The 4D driver: every tracked section gets its place in the scroll as numbers it can turn
// into depth and time. Scrolling itself stays native; only the motion inside is eased.
//
//   p      0 > 1  progress through the pinned stretch (scene time)
//   enter  0 > 1  rising from the bottom edge to the top
//   exit   0 > 1  leaving past the top

const items = new Set();
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
let last = 0;
let running = false;

const seen = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const item = e.target.__track;
    if (!item) continue;
    item.near = e.isIntersecting;
    if (!item.near) { item.fresh = true; item.onHide?.(); }
  }
  wake();
}, { rootMargin: '35% 0px 35% 0px' });

export function track(el, onFrame, { measure = pinned, onHide, ease = 9 } = {}) {
  const item = { el, onFrame, measure, onHide, ease, near: false, fresh: true, p: 0, enter: 0, exit: 0, v: { p: 0, enter: 0, exit: 0 } };
  if (el.__track) { item.near = el.__track.near; item.fresh = el.__track.fresh; for (const k of ['p', 'enter', 'exit']) item[k] = el.__track[k]; items.delete(el.__track); }
  el.__track = item;
  items.add(item);
  seen.observe(el);
  wake();
  return () => { items.delete(item); seen.unobserve(el); };
}

// default: the section is taller than the screen and its stage is sticky
export function pinned(rect, vh) {
  const room = rect.height - vh;
  return {
    p: room > 1 ? clamp(-rect.top / room) : clamp(1 - rect.bottom / (vh + rect.height)),
    enter: clamp(1 - rect.top / vh),
    exit: clamp(1 - rect.bottom / vh),
  };
}

// A critically damped spring: it gathers speed and settles without a jolt or an overshoot. Exact for any frame time.
export function spring(x, to, v, w, dt) {
  const off = x - to;
  const c = v + w * off;
  const e = Math.exp(-w * dt);
  const next = to + (off + c * dt) * e;
  const speed = (v - w * c * dt) * e;
  return Math.abs(next - to) < 5e-5 && Math.abs(speed) < 5e-4 ? [to, 0] : [next, speed];
}

export function wake() {
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(loop);
}

function loop(now) {
  const real = Math.min(0.4, (now - last) / 1000); // wall clock, for things that must finish on time
  const dt = Math.min(0.05, real);                // calm steps, for things that ease
  last = now;
  const vh = innerHeight;
  let busy = false;
  // read everything first, then let sections write
  const reads = [];
  for (const item of items) if (item.near) reads.push([item, item.measure(item.el.getBoundingClientRect(), vh, item.el)]);
  for (const [item, to] of reads) {
    busy = true;
    for (const key of ['p', 'enter', 'exit']) {
      if (item.fresh) { item[key] = to[key]; item.v[key] = 0; } else [item[key], item.v[key]] = spring(item[key], to[key], item.v[key], item.ease * 1.7, dt);
    }
    item.fresh = false;
    item.raw = to;
    item.onFrame({ p: item.p, enter: item.enter, exit: item.exit, raw: to, dt, real, now: now / 1000, vh });
  }
  if (busy && !document.hidden) requestAnimationFrame(loop);
  else running = false;
}

document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
addEventListener('scroll', wake, { passive: true });
addEventListener('resize', wake);

// Small arrivals for headings and sheets: writes --in from 0 to 1 as they come up the screen
export function arrivals(selector, onMove) {
  for (const el of document.querySelectorAll(selector)) {
    let was = -1;
    track(el, ({ raw }) => {
      if (raw.p !== was) { was = raw.p; el.style.setProperty('--in', raw.p.toFixed(4)); onMove?.(el, raw.p); }
    }, {
      measure(rect, vh, node) {
        // measure the untransformed box, otherwise the effect would feed back into itself
        const top = node.offsetParent ? offsetTop(node) - scrollY : rect.top;
        const t = clamp((vh * 1.02 - top) / (vh * 0.52));
        const eased = 1 - (1 - t) ** 3;
        return { p: eased, enter: eased, exit: 0 };
      },
    });
  }
}

function offsetTop(el) {
  let y = 0;
  for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
  return y;
}

// Lets the page breathe between pieces of heavy work
export const idle = () => new Promise((r) => { (globalThis.requestIdleCallback ?? ((fn) => setTimeout(fn, 40)))(r, { timeout: 1500 }); });

export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export { clamp };
