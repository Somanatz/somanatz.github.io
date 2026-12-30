// Be the reviewer: find what is wrong with a model's answer, then compare notes.

import { circleText } from '../core/ink.js';
import { sound } from '../core/sound.js';

// Each piece is [text] or [text, { miss | ok, say }]
const ANSWER = [
  ['Chandrayaan-3 landed on '],
  ['23 August 2023', { ok: true, say: 'That date is right. Leave it in.' }],
  [', near the Moon\u2019s '],
  ['north pole', { miss: 'Accuracy', say: 'It came down near the south pole.' }],
  ['. It made India '],
  ['the first country to land on the Moon', { miss: 'Accuracy', say: 'India was the fourth to land softly there, and the first near the south pole.' }],
  ['. '],
  ['The mission was run by ISRO.', { miss: 'Instructions', say: 'True, but it is a third sentence. The limit was two.' }],
];

const VERDICT = [
  ['Accuracy', 'Fail', 'South pole, not north. Fourth country to land, not first.'],
  ['Relevance', 'Pass', 'It answers the question that was asked.'],
  ['Consistency', 'Pass', 'Nothing in it contradicts itself.'],
  ['Instructions', 'Fail', 'Three sentences where two were asked for.'],
];

const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

export function startReview() {
  const task = document.querySelector('[data-review]');
  const answer = task.querySelector('[data-answer]');
  const label = answer.querySelector('b');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'review__ink');
  svg.setAttribute('aria-hidden', 'true');

  const found = new Set();
  const total = ANSWER.filter(([, k]) => k?.miss).length;
  const say = make('p');
  say.setAttribute('aria-live', 'polite');
  const reveal = make('button', { type: 'button', className: 'link-button' }, 'Show me all three');
  const status = make('div', { className: 'review__status' }, say, make('p', {}, reveal));

  const buttons = [];
  answer.replaceChildren(label, ...ANSWER.map(([text, key]) => {
    if (!key) return document.createTextNode(text);
    const b = make('span', { tabIndex: 0 }, text);            // a real <button> cannot wrap across lines
    b.setAttribute('role', 'button');
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => flag(b, key));
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flag(b, key); } });
    buttons.push([b, key]);
    return b;
  }), svg);
  task.append(status);
  count();

  function count() {
    say.textContent = found.size ? '' : `There are ${total === 3 ? 'three' : total} things to send back.`;
  }

  function flag(b, key, quiet = false) {
    b.setAttribute('aria-pressed', 'true');
    if (key.ok) { b.classList.add('is-ok'); say.textContent = key.say; sound.play('tap'); return; }
    if (!found.has(b)) { found.add(b); circleText(svg, b); sound.pen({ cut: 0.55 }); }
    if (quiet) return;
    const left = total - found.size;
    say.replaceChildren(make('b', {}, `${key.miss}. `), key.say, left ? ` ${left === 1 ? 'One' : 'Two'} to go.` : '');
    if (!left) verdict();
  }

  function verdict() {
    if (task.querySelector('.review__verdict')) return;
    reveal.remove();
    sound.play('stamp', { wait: 0.65 });
    const dl = make('dl', { className: 'review__verdict' }, ...VERDICT.flatMap(([name, mark, why]) => [
      make('dt', {}, name), make('dd', { className: mark === 'Fail' ? 'is-fail' : '' }, mark), make('dd', {}, why)]));
    status.after(make('p', { className: 'review__write' }, 'How I would write it up:'), dl);
  }

  reveal.addEventListener('click', () => {
    for (const [b, key] of buttons) if (key.miss) flag(b, key, true);
    say.textContent = 'Two facts wrong, one instruction missed.';
    verdict();
  });

  // circles follow their words when the text reflows
  let width = 0;
  new ResizeObserver(([e]) => {
    if (Math.abs(e.contentRect.width - width) < 1) return;
    width = e.contentRect.width;
    svg.replaceChildren();
    const motion = document.documentElement.dataset.motion;
    document.documentElement.dataset.motion = 'off';       // redraw at once, no pen movement
    for (const b of found) circleText(svg, b);
    document.documentElement.dataset.motion = motion;
  }).observe(answer);
}
