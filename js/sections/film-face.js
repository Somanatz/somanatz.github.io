import { smooth } from './films.js';
import { boxPath } from '../core/ink.js';

const NS = 'http://www.w3.org/2000/svg';

export function start({ el, say }) {
  const svg = el.querySelector('.film__ink');
  const box = svg.appendChild(document.createElementNS(NS, 'path'));
  const dots = Array.from({ length: 5 }, () => svg.appendChild(document.createElementNS(NS, 'path')));
  svg.classList.add('face-ink');
  const jitter = boxPath({ x: 0, y: 0, w: 100, h: 100 }, 0.7);     // one hand-drawn square, stretched to fit
  box.setAttribute('d', jitter);
  const mouse = matchMedia('(hover: hover)').matches;

  return {
    frame({ t, info }) {
      if (!info) return;
      const found = smooth(0.52, 0.60, t);
      const marked = smooth(0.58, 0.68, t);
      const { box: b, points } = info;
      const pad = 12;
      box.style.opacity = found;
      box.setAttribute('transform', `translate(${(b.x - pad).toFixed(1)} ${(b.y - pad).toFixed(1)}) scale(${((b.r - b.x + pad * 2) / 100).toFixed(4)} ${((b.b - b.y + pad * 2) / 100).toFixed(4)})`);
      dots.forEach((d, i) => {
        const p = points[i];
        const s = 6;
        d.style.opacity = p.front ? marked : 0;
        d.setAttribute('d', `M${(p.x - s).toFixed(1)} ${p.y.toFixed(1)}h${s * 2}M${p.x.toFixed(1)} ${(p.y - s).toFixed(1)}v${s * 2}`);
      });
      if (t < 0.05) say('');
      else if (t < 0.22) say('Your face is the key.');
      else if (t < 0.52) say('First, find a face.');
      else if (t < 0.68) say('Mark five points: the eyes, the nose, the corners of the mouth.');
      else if (t < 0.80) say('Turn it straight and compare it with the one on file.');
      else if (info.aligned) say(mouse ? 'Match. The door opens. Now move your cursor to turn away.' : 'Match. The door opens.');
      else say('Turned away. No match, no entry.');
    },
  };
}
