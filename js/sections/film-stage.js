// A four-question quiz in Quizify's multiple-choice format. The first option listed here is the right one;
// options are shuffled for each visitor.

import { smooth, placeFor } from './films.js';
import { motion } from '../core/motion.js';
import { wake } from '../core/scroll.js';
import { sound } from '../core/sound.js';

const QUIZ = [
  { q: 'What was my first internship in?', a: ['Embedded systems', 'Data science', 'Web design', 'Banking'], say: 'Embedded systems, at Takeoff Edu in 2019.' },
  { q: 'How many tweets did I hold back to test my sentiment model?', a: ['320,000', '32,000', '3,200', 'None'], say: '320,000 of 1.6 million. A model should be tested on data it has never seen.' },
  { q: 'How many failed face scans before FaceLock asks for a password?', a: ['Three', 'One', 'Ten', 'It never asks'], say: 'Three. After that, the camera is no longer good enough proof.' },
  { q: 'I have just built a model. What do I do next?', a: ['Check its work', 'Ship it', 'Give it a name', 'Take a long lunch'], say: 'Check its work. Lunch comes after.' },
];

const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

export function start({ el }) {
  const box = el.querySelector('[data-quiz]');
  const card = make('div', { className: 'quiz__card' });
  box.replaceChildren(card);
  let at = 0;
  let score = 0;
  let mood = '';

  function ask() {
    mood = '';
    const { q, a, say } = QUIZ[at];
    const line = make('p', { className: 'quiz__say' });
    line.setAttribute('aria-live', 'polite');
    const options = a.map((text, i) => ({ text, right: i === 0 })).sort(() => Math.random() - 0.5);
    const buttons = options.map((o) => {
      const b = make('button', { type: 'button' }, o.text);
      b.addEventListener('click', () => {
        if (o.right) score += 1; else b.classList.add('is-wrong');
        mood = o.right ? 'right' : 'wrong';
        sound.play(mood);
        buttons.forEach((x, i) => { x.disabled = true; if (options[i].right) x.classList.add('is-right'); });
        const next = make('button', { type: 'button', className: 'link-button' }, at < QUIZ.length - 1 ? 'Next question' : 'See the score');
        next.addEventListener('click', () => { at += 1; turn(at < QUIZ.length ? ask : end); });
        line.replaceChildren(`${o.right ? 'Right. ' : 'Not quite. '}${say} `, next);
        next.focus({ preventScroll: true });
        wake();
      });
      return b;
    });
    card.replaceChildren(make('p', { className: 'quiz__q' }, q), make('div', { className: 'quiz__options' }, ...buttons), line);
  }

  function end() {
    mood = score === QUIZ.length ? 'right' : '';
    const again = make('button', { type: 'button', className: 'link-button' }, 'Play again');
    again.addEventListener('click', () => { at = 0; score = 0; turn(ask); });
    const line = make('p', { className: 'quiz__say' }, 'Quizify writes one like this on any topic you give it. ', again);
    card.replaceChildren(make('p', { className: 'quiz__q' }, `You got ${score} of ${QUIZ.length}.`), line);
  }

  // cards swap by turning over in depth
  function turn(then) {
    sound.play('page');
    if (!motion.on) { then(); card.querySelector('button')?.focus({ preventScroll: true }); return; }
    card.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateZ(-260px) rotateX(70deg)', opacity: 0 }], { duration: 260, easing: 'ease-in' }).finished.then(() => {
      then();
      card.animate([{ transform: 'translateZ(-420px) rotateX(-70deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.16,.9,.2,1)' });
      card.querySelector('button')?.focus({ preventScroll: true });
    });
    wake();
  }

  // reaching an answer with the keyboard opens the curtain
  let shown = 0;
  box.addEventListener('focusin', () => {
    const y = shown < 1 ? placeFor(el, 1) : null;
    if (y !== null) { scrollTo({ top: y, behavior: 'instant' }); wake(); }
  });

  ask();
  return {
    state: () => ({ mood }),
    frame({ t, on }) {
      const k = on ? smooth(0.74, 0.96, t) : 1;
      shown = k;
      box.style.opacity = k;
      box.style.pointerEvents = k < 0.6 ? 'none' : '';
      box.style.transform = k < 1 ? `translate3d(0, ${(1 - k) * 60}px, 0) scale(${0.7 + 0.3 * k})` : '';
    },
  };
}
