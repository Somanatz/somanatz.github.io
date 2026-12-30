// "What are you hiring for?" Choosing a role lists the proof and underlines it across the page.

import { ROLES, searchForRole } from '../lib/roles.js';
import { sound } from '../core/sound.js';

const DEFAULT = 'The same habits carry across all six: read carefully, question the data, write down what you find.';
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

// keep "T-Machine" in one piece at line ends
const whole = (text) => text.split(/(T-Machine)/).map((t) => (t === 'T-Machine' ? el('span', { className: 'whole' }, t) : t));

export function startRoles({ role: initial, onChoose }) {
  const mount = document.querySelector('[data-roles]');
  const heroPitch = document.querySelector('[data-pitch]');
  const plainPitch = heroPitch.textContent;
  let chosen = null;

  const list = el('div', { className: 'roles__list', role: 'group' });
  list.setAttribute('aria-label', 'Roles');
  const buttons = ROLES.map((r) => {
    const b = el('button', { type: 'button' }, el('span', {}, r.name));
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => choose(chosen === r ? null : r));
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !chosen) show(r); });
    return b;
  });
  list.append(...buttons);
  list.addEventListener('pointerleave', () => { if (!chosen) show(null); });

  const panel = el('div', { className: 'roles__case' });
  panel.setAttribute('aria-live', 'polite');
  mount.replaceChildren(list, panel);

  // a mark is drawn when its phrase is on screen, so the visitor sees the pen move
  const marker = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-marked'); marker.unobserve(e.target); sound.pen({ gain: 0.75 }); }
  }, { rootMargin: '0px 0px -12% 0px' });

  let shown;
  function show(r) {
    if (shown === r) return;
    shown = r;
    const pitch = el('p', { className: 'roles__pitch' }, r ? r.pitch : DEFAULT);
    if (!r) { panel.replaceChildren(pitch); return; }
    const proof = el('ul', { className: 'roles__proof' }, ...r.proof.map((p) => el('li', {}, el('a', { href: p.href }, ...whole(p.text)))));
    const parts = [pitch, proof];
    if (r.next) parts.push(el('p', { className: 'roles__next' }, r.next));
    if (r === chosen) parts.push(tools(r));
    panel.replaceChildren(...parts);
  }

  function tools(r) {
    const copy = el('button', { type: 'button', className: 'link-button' }, 'Copy a link to this view');
    copy.addEventListener('click', async () => {
      const url = `${location.origin}${location.pathname}${searchForRole('', r)}`;
      try { await navigator.clipboard.writeText(url); copy.textContent = 'Link copied'; } catch { copy.textContent = url; }
      setTimeout(() => { copy.textContent = 'Copy a link to this view'; }, 2400);
    });
    const clear = el('button', { type: 'button', className: 'link-button' }, 'Clear the marks');
    clear.addEventListener('click', () => { choose(null); buttons[ROLES.indexOf(r)].focus(); });
    return el('p', { className: 'roles__tools' }, copy, clear);
  }

  function choose(r, { quiet = false } = {}) {
    chosen = r;
    shown = undefined;
    show(r);
    list.classList.toggle('has-choice', !!r);
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(ROLES[i] === r)));
    heroPitch.textContent = r ? r.pitch : plainPitch;
    marker.disconnect();
    for (const m of document.querySelectorAll('[data-m]')) {
      m.classList.remove('is-marked');
      if (r && m.dataset.m.split(' ').includes(r.key)) marker.observe(m);
    }
    if (!quiet) {
      history.replaceState(null, '', location.pathname + searchForRole(location.search, r) + location.hash);
      if (r) sound.pen({ cut: 0.6 });
      onChoose?.(r);
    }
  }

  choose(initial, { quiet: true });
  // the tour points at roles one by one without choosing any
  return { preview(i) { buttons.forEach((b, k) => b.classList.toggle('is-named', k === i)); if (!chosen) show(i >= 0 ? ROLES[i] : null); } };
}
