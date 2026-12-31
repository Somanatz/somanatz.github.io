import { motion } from './core/motion.js';
import { sound } from './core/sound.js';
import { startPen } from './core/pen.js';
import { arrivals } from './core/scroll.js';
import { greetingFor } from './lib/greeting.js';
import { roleFromSearch } from './lib/roles.js';
import { goTo, startLinks } from './core/cut.js';
import { startWheel } from './core/wheel.js';
import { createEye } from './scenes/eye.js';
import { startHero } from './sections/hero.js';
import { startRoles } from './sections/roles.js';
import { startFilms } from './sections/films.js';
import { startTins } from './sections/tins.js';
import { startReview } from './sections/review.js';
import { startRewind } from './sections/rewind.js';
import { startContact } from './sections/contact.js';
import { startDaylight } from './core/daylight.js';
import { startGuide } from './sections/guide.js';

const root = document.documentElement;
const role = roleFromSearch(location.search);

// ---------------------------------------------------------------- greeting
let returning = false;
try {
  returning = sessionStorage.getItem('met') === 'yes';
  sessionStorage.setItem('met', 'yes');
} catch { /* storage can be blocked: everyone gets the full opening */ }

// a fixed hour for testing: ?hour=21
const hour = new URLSearchParams(location.search).get('hour');
const now = new Date();
if (hour !== null && +hour >= 0 && +hour < 24) now.setHours(+hour, 0);

const greeting = greetingFor(now, { returning, role });
sound.daypart(greeting.part);
sound.restore();

const play = root.classList.contains('opening');
setTimeout(() => import('./scenes/presenter.js').then((m) => m.prepare()).catch(() => {}), 60);       // the presenter gets ready while there is only the dot to see
const [eye] = await Promise.all([
  createEye(document.querySelector('.hero__eye')).catch((err) => { console.warn('Eye scene unavailable:', err.message); return null; }),
  document.fonts?.load('560 80px "Anek Latin"').catch(() => {}),
]);
const hero = startHero({ eye, greeting, play, returning });

const roles = startRoles({ role, onChoose: () => hero.blink() });
const built = startFilms({ gl: hero.gl, ready: hero.ready });
startTins({ gl: hero.gl, after: built });
startReview();
startRewind({ gl: hero.gl, after: built });
startContact({ eye: hero.gl ? eye : null, greeting });
startPen();
globalThis.guide = startGuide({ gl: hero.gl, ready: hero.ready, after: built, greeting, returning, roles });
if (hero.gl) startDaylight(greeting.part).catch(() => {});
arrivals('.depth, .depth-sheet, .credits__roll > div, .more li, .notes dl > div', (el, p) => { if (motion.on) sound.arrive(el, p); });
startLinks();
startWheel();

if (location.hash) {
  // the browser makes its own jump to the hash while loading, so land again once it is done
  const land = () => goTo(location.hash, { instant: true });
  land();
  if (document.readyState !== 'complete') addEventListener('load', () => requestAnimationFrame(land), { once: true });
}

// hide the bar while reading down the page, bring it back on the way up
let lastY = scrollY;
addEventListener('scroll', () => {
  const y = scrollY;
  if (Math.abs(y - lastY) < 8) return;
  const jump = Math.abs(y - lastY) > innerHeight;
  if (jump) sound.hush();
  root.classList.toggle('is-reading', !jump && y > lastY && y > innerHeight * 0.6);
  lastY = y;
}, { passive: true });
