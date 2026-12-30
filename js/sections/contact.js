// The last frame: the eye closes to the blue line it opened from, and opens again if you go to write.

import { KEY_LIGHT } from '../scenes/eye.js';
import { track, wake, lerp, smooth } from '../core/scroll.js';
import { motion } from '../core/motion.js';
import { sound } from '../core/sound.js';
import { overlapHours, clockIn, monthIn } from '../lib/clock.js';
import { createGaze } from './hero.js';

export function startContact({ eye, greeting }) {
  clock(document.querySelector('[data-clock]'));
  const section = document.querySelector('.contact');
  track(document.querySelector('.credits'), ({ enter, exit }) => {
    sound.scene('credits', motion.on ? smooth(0.2, 0.7, enter) * (1 - smooth(0.25, 0.8, exit)) : 0);
  }, { onHide: () => sound.scene('credits', 0) });
  if (!eye) return;
  section.classList.add('has-gl');
  let open = 1;
  let wanted = false;
  const mail = section.querySelector('.contact__mail a');
  for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) {
    mail.addEventListener(on, () => { wanted = true; wake(); });
    mail.addEventListener(off, () => { wanted = false; });
  }
  const gaze = createGaze();

  track(section, ({ raw, dt, now }) => {
    eye.goTo(section, 'contact__eye');
    const W = section.clientWidth;
    const H = section.clientHeight;
    const on = motion.on;
    const goal = !on || wanted ? 1 : 1 - smooth(0.74, 0.985, raw.enter);
    open += (goal - open) * (on ? 1 - Math.exp(-dt * (wanted ? 7 : 11)) : 1);
    sound.scene('contact', on ? smooth(0.2, 0.8, raw.enter) : 0, open);
    const wide = W > H;
    const c = wide ? [W * 0.68, H * 0.31] : [W * 0.5, H * 0.27];
    const r = wide ? Math.min(H * 0.41, W * 0.28) : W * 0.5;
    const top = section.getBoundingClientRect().top;
    const g = gaze.step(dt, now, c[0], c[1] + top, r * 1.6);
    const calm = on ? open : 0;
    const lid = on ? gaze.lids(now) : 1;
    const o = open * (wanted || open > 0.9 ? lid : 1);
    eye.draw({
      frame: [0, 0, W, H], c: [c[0] + g[0] * calm * r * 0.5, c[1] + g[1] * calm * r * 0.5], r,
      pupil: lerp(0.42, 0.26, greeting.sun), gaze: [g[0] * calm, g[1] * calm], dot: gaze.dot(), key: KEY_LIGHT[greeting.part], time: on ? now : 0,
      lidC: [c[0], c[1] + r * 0.04], lidInk: 1,
      lid: [lerp(r * 0.95, r * 1.42, Math.min(1, o * 1.6)), Math.max(1.1, r * 0.98 * o), 1],
      tint: 1 - smooth(0.004, 0.09, o),
    }, dt);
  }, { onHide: () => sound.scene('contact', 0) });
}

function clock(node) {
  const month = document.querySelector('[data-month]');
  const hours = overlapHours(-new Date().getTimezoneOffset());
  const show = () => {
    const now = new Date();
    month.textContent = monthIn(now);
    const same = now.getTimezoneOffset() === -330;
    const shared = hours === 0
      ? 'Our working days don\u2019t overlap, so email works best.'
      : `Our working days share ${hours === 1 ? 'an hour' : `${hours} hours`}.`;
    node.textContent = `It is ${clockIn(now)} in Bengaluru${same ? ', same as where you are.' : `. ${shared}`}`;
  };
  show();
  setInterval(show, 20_000);
}
