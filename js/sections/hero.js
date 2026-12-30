// Opening, hero and the dive through the pupil. One canvas draws all three.

import { KEY_LIGHT } from '../scenes/eye.js';
import { track, wake, lerp, smooth, clamp } from '../core/scroll.js';
import { motion } from '../core/motion.js';
import { sound } from '../core/sound.js';

const root = document.documentElement;
const roomy = matchMedia('(min-height: 561px)'); // matches the pinned hero in sections.css
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t) => 1 - (1 - t) ** 4;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const mix4 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

// seconds. A reload gets the short cut.
const FIRST = { hold: 0.3, line: 0.9, open: 2.5, title: 1.6, subs: [2.5, 3.8], settle: 5.4, done: 6.8 };
const AGAIN = { hold: 0.12, line: 0.45, open: 1.4, title: 0.8, subs: [1.25], settle: 2.8, done: 3.9 };

// Where the eye looks, and when it blinks. Shared with the contact section.
export function createGaze() {
  const pointer = { x: 0, y: 0, at: -1e9 };
  addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.at = performance.now() / 1000; }, { passive: true });
  const g = [0, 0];
  let aim = [0, 0];
  let hop = 0;
  let blinkAt = 3;
  return {
    pointer,
    blink(now) { blinkAt = now; },
    step(dt, now, cx, cy, reach) {
      const watching = now - pointer.at < 6;
      if (watching) aim = [Math.atan((pointer.x - cx) / reach), Math.atan((pointer.y - cy) / reach)];
      else if (now > hop) {                       // nobody moving a mouse: glance around like a person
        hop = now + 0.9 + Math.random() * 2.3;
        aim = Math.random() < 0.35 ? [0, 0] : [(Math.random() - 0.5) * 0.62, (Math.random() - 0.5) * 0.34];
      }
      const k = 1 - Math.exp(-dt * (watching ? 10 : 22));
      for (const i of [0, 1]) g[i] += (clamp((aim[i] / 0.46 + 1) / 2) * 0.92 - 0.46 - g[i]) * k;
      return g;
    },
    lids(now) {
      if (now > blinkAt + 0.3) blinkAt = now + 2.6 + Math.random() * 5;
      const t = now - blinkAt;
      if (t < 0) return 1;
      return t < 0.09 ? 1 - t / 0.09 : t < 0.12 ? 0 : clamp((t - 0.12) / 0.16);
    },
    dot() { return [(pointer.x / innerWidth) * 2 - 1, (pointer.y / innerHeight) * 2 - 1]; },
  };
}

export function startHero({ eye, greeting, play, returning }) {
  const hero = document.querySelector('.hero');
  const stage = hero.querySelector('.hero__stage');
  const slot = hero.querySelector('.hero__frame');
  const text = hero.querySelector('.hero__text');
  const note = hero.querySelector('.hero__note');
  const extras = [note, ...hero.querySelectorAll('.hero__sound, .hero__play')];     // what lies on the picture
  const roles = document.querySelector('.roles');
  const rolesInner = roles.querySelector('.roles__inner');
  const canvas = hero.querySelector('.hero__eye');

  if (!eye) { reveal(); return { gl: false, ready: Promise.resolve(), blink() {} }; }
  hero.classList.add('has-gl');

  const lock = document.createElement('div');
  lock.className = 'hero__lock';
  lock.setAttribute('aria-hidden', 'true');
  const tag = lock.appendChild(document.createElement('b'));
  stage.append(lock);

  const gaze = createGaze();
  const title = opening(greeting);
  const cut = returning ? AGAIN : FIRST;
  const speak = sound.opening(cut);
  const key = KEY_LIGHT[greeting.part];
  let t = play ? 0 : Infinity;
  const hold = +(new URLSearchParams(location.search).get('freeze') ?? NaN); // testing: ?freeze=1.6 stops the opening there
  let slotRect = null;
  let lastTag = 0;
  const lampAt = [-0.72, -0.66];

  const measure = () => {
    const a = stage.getBoundingClientRect();
    const b = slot.getBoundingClientRect();
    slotRect = [b.left - a.left, b.top - a.top, b.width, b.height];
  };
  new ResizeObserver(measure).observe(slot);
  measure();

  if (play && motion.on) {
    root.classList.add('is-playing');
    const ways = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    const skip = (e) => {
      if (e.target.closest?.('[data-sound-toggle]')) return;          // asking for sound is not asking to skip
      for (const type of ways) removeEventListener(type, skip);
      if (t >= cut.settle) return;
      t = cut.settle;
      title.leave();
      if (e.type === 'keydown' && [' ', 'PageDown', 'ArrowDown'].includes(e.key)) e.preventDefault();
    };
    for (const type of ways) addEventListener(type, skip, { passive: type !== 'keydown' });
  } else if (play) {
    quietHello(greeting);      // reduced motion: the greeting still appears, nothing flies
    t = Infinity;
  } else reveal();

  track(hero, ({ p, raw, dt, real, now }) => {
    eye.goTo(stage, 'hero__eye');
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;      // stays put when a phone's address bar slides away
    const live = motion.on;

    // ---- opening clock
    if (t < cut.done) {
      t = t + real > hold ? hold : t + real;
      title.at(t, cut);
      speak(t);
      if (t >= lerp(cut.line, cut.open, 0.4)) root.classList.add('is-awake');      // the lids have cleared the corners
      if (t >= cut.settle) settle();
      if (t >= cut.done) { t = Infinity; reveal(); }
    }
    const k = t === Infinity ? 1 : inOut(seg(t, cut.settle, cut.done));

    // ---- resting hero pose, from the slot in the layout
    const [x, y, w, h] = slotRect;
    const wide = w / h > 1.25;
    const home = {
      frame: slotRect,
      c: wide ? [x + w * 0.655, y + h * 0.53] : [x + w * 0.52, y + h * 0.42],
      r: wide ? Math.max(h * 0.88, w * 0.3) : Math.max(h * 0.74, w * 0.6),
      pupil: lerp(0.4, 0.255, greeting.sun),
    };

    // ---- opening pose: the greeting sits in the dark of the pupil
    const pupilPx = Math.min(0.335 * Math.max(H, 0.62 * W), 0.41 * W);
    const s = { round: 5 * k, key, time: now, lidInk: 1 };
    s.frame = mix4([0, 0, W, H], home.frame, k);
    s.c = [lerp(W / 2, home.c[0], k), lerp(H / 2, home.c[1], k)];
    const pull = t === Infinity ? 0 : 1 - out(seg(t, cut.line, cut.open + 0.5));
    s.r = Math.exp(lerp(Math.log((pupilPx / 0.43) * (1 + pull * 2.2)), Math.log(home.r), k));
    s.pupil = lerp(0.43, home.pupil, t === Infinity ? 1 : out(seg(t, cut.settle + 0.1, cut.done)));

    // ---- the dive
    const dive = live && roomy.matches;
    const go = dive ? p : 0;
    sound.scene('eye', go > 0 ? Math.max(0.001, smooth(0, 0.08, go) * (1 - smooth(0.88, 0.99, go))) : 0, go);
    if (go > 0) {
      const a = smooth(0, 0.26, go);
      s.frame = mix4(s.frame, [0, 0, W, H], a);
      s.round *= 1 - a;
      s.c = [lerp(s.c[0], W / 2, a), lerp(s.c[1], H / 2, a)];
      s.r *= Math.pow(8.5, smooth(0.08, 0.86, go));
      s.pupil = lerp(s.pupil, 0.43, a);
      s.hole = s.r * s.pupil * 0.985 * smooth(0.36, 0.78, go);
      if (go < 0.36) s.hole = 0;
    }

    // ---- gaze
    const calm = live ? k * (1 - smooth(0.02, 0.3, go)) : 0;
    const g = gaze.step(dt, now, s.c[0], s.c[1] + stage.getBoundingClientRect().top, s.r * 1.25);
    s.gaze = [g[0] * calm, g[1] * calm];
    s.c = [s.c[0] + s.gaze[0] * s.r * 0.5, s.c[1] + s.gaze[1] * s.r * 0.5];
    s.dot = gaze.dot();
    // focus pull as the eye opens, then the light follows the visitor's cursor and picks out the fibres
    const early = t === Infinity ? 1 : smooth(cut.line, cut.open + 0.7, t);
    s.blur = lerp(4.2, 0, early) + lerp(0, 1.2, smooth(0.1, 0.5, go));
    const lampTo = live && now - gaze.pointer.at < 6 ? [clamp((gaze.pointer.x - s.c[0]) / s.r / 2 + 0.5) * 2 - 1, clamp((gaze.pointer.y - s.c[1]) / s.r / 2 + 0.5) * 2 - 1] : [-0.72 + 0.3 * Math.sin(now * 0.23), -0.66 + 0.2 * Math.sin(now * 0.31 + 1)];
    for (const i of [0, 1]) lampAt[i] += (lampTo[i] - lampAt[i]) * (1 - Math.exp(-dt * 2.6));
    const sweep = (1 - early) * 3.4;                                 // during the opening it travels right round the iris
    const angle = Math.atan2(lampAt[1], lampAt[0]) - sweep;
    const lean = Math.min(1.05, 0.45 + Math.hypot(...lampAt) * 0.55);
    s.sun = live ? [Math.cos(angle) * lean, Math.sin(angle) * lean, 0.58] : undefined;
    s.flare = live ? (0.10 + 0.95 * Math.exp(-(((early - 0.62) / 0.24) ** 2)) * (t === Infinity ? 0 : 1)) * (1 - smooth(0.02, 0.3, go)) : 0;

    // ---- lids
    if (t < cut.settle) {
      const line = inOut(seg(t, cut.hold, cut.line));
      const open = inOut(seg(t, cut.line, cut.open));
      s.lidInk = 0;
      s.lidC = [W / 2, H / 2];
      s.lid = [lerp(lerp(5, W * 0.3, line), W * 2.6, open ** 1.5), lerp(lerp(5, 1.3, line), H * 1.9, open), lerp(0.5, 1, line)];
      s.tint = 1 - smooth(0.02, 0.2, open);
    } else if (live && go < 0.05) {
      const lid = gaze.lids(now);
      if (lid < 1) s.lid = [s.r * 2.4, Math.max(0.5, s.r * 1.25 * lid), 0.8];
    }

    const through = go >= 0.8;
    eye.draw(through ? null : s, dt);
    hero.classList.toggle('is-through', go > 0.4);

    // ---- the label box on the pupil
    const show = live && k === 1 && go < 0.04;
    lock.style.opacity = show ? 1 : 0;
    if (show) {
      const half = s.r * s.pupil * 1.06;
      lock.style.transform = `translate3d(${s.c[0] - half}px, ${s.c[1] - half}px, 0)`;
      lock.style.width = lock.style.height = `${half * 2}px`;
      if (now - lastTag > 0.12) {
        lastTag = now;
        const deg = (v, a, b) => `${Math.abs(Math.round((v * 180) / Math.PI))}\u00b0 ${v < 0 ? a : b}`;
        const still = Math.hypot(g[0], g[1]) < 0.02;
        tag.textContent = still ? 'pupil, looking at you' : `pupil, ${deg(g[0], 'left', 'right')}, ${deg(g[1], 'up', 'down')}`;
      }
    }

    // ---- page text leaves, the next section arrives inside the pupil
    if (dive && t === Infinity) {
      const away = smooth(0.0, 0.2, go);
      text.style.opacity = away ? 1 - away : '';
      text.style.transform = away ? `translate3d(0, ${away * -46}px, 0)` : '';
      for (const el of extras) { el.style.opacity = away ? 1 - away : ''; el.style.pointerEvents = away > 0.6 ? 'none' : ''; }
      const top = roles.getBoundingClientRect().top;
      const held = top > 0 && top < H;
      rolesInner.style.transform = held ? `translate3d(0, ${-top}px, 0) scale(${lerp(0.62, 1, smooth(0.34, 1, raw.p))})` : '';
    } else if (!dive) {
      for (const el of [text, ...extras]) { el.style.opacity = ''; el.style.transform = ''; }
      rolesInner.style.transform = '';
    }
  }, { ease: 7.5, onHide: () => sound.scene('eye', 0) });

  motion.onChange(() => wake());

  // reaching a link here with the keyboard, half way into the eye, comes back out to it
  stage.addEventListener('focusin', (e) => {
    if (!motion.on || scrollY < innerHeight * 0.06 || !e.target.matches(':focus-visible')) return;
    sound.hush();
    scrollTo({ top: 0, behavior: 'instant' });
    wake();
  });

  function settle() {
    root.classList.add('is-settled');
  }
  return { gl: true, ready: over, blink: () => gaze.blink(performance.now() / 1000) };
}

let finished;
const over = new Promise((r) => { finished = r; });    // resolves when the opening has made way for the page
function reveal() {
  root.classList.add('is-settled');
  root.classList.remove('opening', 'is-playing');
  finished();
}

// ---------------------------------------------------------------- greeting type
function opening(greeting) {
  const hello = document.querySelector('.opening-title__hello');
  const sub = document.querySelector('.opening-title__sub');
  const lines = greeting.title.endsWith(' again')
    ? [greeting.title.slice(0, -6), 'again']
    : greeting.title.length > 10 ? [greeting.title.split(' ')[0], greeting.title.split(' ').slice(1).join(' ')] : [greeting.title];
  hello.replaceChildren(...lines.flatMap((line, i) => {
    const letters = [...line].map((c) => Object.assign(document.createElement('span'), { textContent: c === ' ' ? '\u00a0' : c }));
    return i ? [document.createElement('br'), ...letters] : letters;
  }));
  const spans = [...hello.querySelectorAll('span')];
  let shown = false;
  let left = false;
  let line = -1;

  function fit() {
    // as large as the pupil allows
    const W = innerWidth;
    const pupil = Math.min(0.335 * Math.max(innerHeight, 0.62 * W), 0.41 * W);
    hello.style.fontSize = '100px';
    const widest = Math.max(...lineWidths(hello));
    hello.style.fontSize = `${Math.min(pupil * 0.4, (pupil * 1.62 * 100) / widest)}px`;
  }
  return {
    at(t, cut) {
      if (!shown && t >= cut.title) {
        shown = true;
        fit();
        spans.forEach((el, i) => el.animate(
          [{ opacity: 0, transform: `translate3d(${(i - spans.length / 2) * 14}px, 26px, -720px) rotateY(48deg)` }, { opacity: 1, transform: 'none' }],
          { duration: 1050, delay: i * 26, easing: 'cubic-bezier(.16,.9,.2,1)', fill: 'forwards' },
        ));
      }
      const next = cut.subs.filter((s) => t >= s).length - 1;
      if (next !== line && t < cut.settle) {
        line = next;
        sub.style.opacity = 0;
        setTimeout(() => { if (!left) { sub.textContent = greeting.lines[line]; sub.style.opacity = 1; } }, line ? 260 : 0);
      }
      if (t >= cut.settle) this.leave();
    },
    leave() {
      if (left) return;
      left = true;
      sub.style.opacity = 0;
      spans.forEach((el, i) => el.animate(
        [{ opacity: getComputedStyle(el).opacity, transform: 'none' }, { opacity: 0, transform: `translate3d(${(i - spans.length / 2) * 22}px, 0, 420px)` }],
        { duration: 520, delay: (i % 5) * 18, easing: 'cubic-bezier(.6,0,.8,.3)', fill: 'forwards' },
      ));
    },
  };
}

function lineWidths(el) {
  const widths = [0];
  for (const n of el.children) {
    if (n.tagName === 'BR') widths.push(0);
    else widths[widths.length - 1] += n.offsetWidth;
  }
  return widths;
}

function quietHello(greeting) {
  const card = Object.assign(document.createElement('p'), { className: 'quiet-hello', textContent: `${greeting.title}. ${greeting.lines.join(' ')}` });
  card.setAttribute('aria-hidden', 'true');
  document.body.append(card);
  setTimeout(reveal, 1500);
  setTimeout(() => card.classList.add('is-gone'), 1500);
  setTimeout(() => card.remove(), 2300);
}
