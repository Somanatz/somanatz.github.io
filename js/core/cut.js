// Moving around the page: a jump is a film cut, and a cut is a blink.

import { motion } from './motion.js';
import { wake } from './scroll.js';
import { sound } from './sound.js';

const special = [];           // sections that know better where one of their children sits
export const whereIs = (fn) => special.push(fn);

let lids = null;
function eyelids() {
  if (lids) return lids;
  const box = Object.assign(document.createElement('div'), { className: 'lids' });
  box.setAttribute('aria-hidden', 'true');
  box.append(document.createElement('i'), document.createElement('i'));
  document.body.append(box);
  return (lids = [...box.children]);
}

export async function blinkThen(change) {
  if (!motion.on) { change(); return; }
  sound.play('blink');
  const [up, low] = eyelids();
  const shut = { duration: 170, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' };
  const open = { duration: 420, delay: 70, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' };
  await Promise.all([
    up.animate([{ transform: 'translateY(-112%)' }, { transform: 'translateY(0)' }], shut).finished,
    low.animate([{ transform: 'translateY(112%)' }, { transform: 'translateY(0)' }], shut).finished,
  ]);
  change();
  up.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-112%)' }], open);
  low.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(112%)' }], open);
}

export function positionOf(el) {
  for (const fn of special) {
    const y = fn(el);
    if (y !== null && y !== undefined) return y;
  }
  return el.getBoundingClientRect().top + scrollY;
}

export function goTo(hash, { instant = false } = {}) {
  const el = hash === '#top' ? document.documentElement : document.getElementById(hash.slice(1));
  if (!el) return false;
  const land = () => {
    sound.hush();
    scrollTo({ top: hash === '#top' ? 0 : positionOf(el), behavior: 'instant' });
    if (el !== document.documentElement) { el.tabIndex = -1; el.focus({ preventScroll: true }); }
    wake();
  };
  if (instant) land(); else blinkThen(land);
  return true;
}

export function startLinks() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.classList.contains('skip')) return;
    const hash = a.getAttribute('href');
    if (!goTo(hash)) return;
    e.preventDefault();
    a.closest('details')?.removeAttribute('open');
    history.pushState(null, '', location.pathname + location.search + (hash === '#top' ? '' : hash));
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelector('.menu[open]')?.removeAttribute('open'); });
  addEventListener('popstate', () => goTo(location.hash || '#top'));
}
