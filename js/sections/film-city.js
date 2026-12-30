import { lineAt } from './films.js';
import { forward } from '../lib/network.js';
import { sound } from '../core/sound.js';

const LINES = [
  [0, ''],
  [0.05, 'A year of spending, built as a city.'],
  [0.22, 'Every tower is a payment. Taller means larger.'],
  [0.36, 'Blue means over half of that month\u2019s budget was already gone.'],
  [0.58, 'The network\u2019s job is to see the blue ones coming.'],
  [0.80, 'The same year as a chart: 1,000 payments, 501 in blue.'],
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dates = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export function start({ el, data, say }) {
  model(el.querySelector('[data-model]'), data);

  const clock = el.querySelector('.film__clock');
  const axis = document.createElement('div');
  axis.className = 'film__axis';
  axis.setAttribute('aria-hidden', 'true');
  axis.append(...MONTHS.map((m) => Object.assign(document.createElement('span'), { textContent: m })));
  clock.after(axis);

  let shown = '';
  return {
    frame({ t, info }) {
      say(lineAt(LINES, t));
      if (!info) return;
      const day = Math.max(0, Math.min(364, Math.round(info.date)));
      const text = info.chart > 0.35 ? '2024' : dates.format(Date.UTC(2024, 0, 1 + day));
      if (text !== shown) clock.textContent = shown = text;
      axis.style.opacity = info.chart;
      info.months?.forEach((m, i) => { axis.children[i].style.transform = `translate3d(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px, 0) translate(-50%, 0)`; });
    },
  };
}

// Three sliders feed the project's own trained network
function model(form, { model: net, typical }) {
  const out = form.querySelector('[data-model-out]');
  const money = (v) => `$${Number(v).toLocaleString('en-US')}`;
  const show = { ratio: (v) => `${v}%`, left: money, amount: money };
  const run = () => {
    const { ratio, left, amount } = form.elements;
    for (const input of [ratio, left, amount]) input.nextElementSibling.textContent = show[input.name](input.value);
    const { p } = forward(net, [ratio.value / 100, typical[1], typical[2], +amount.value, +left.value]);
    out.textContent = `${Math.round(p * 100)}%`;
  };
  form.addEventListener('input', (e) => {
    run();
    const { value, min, max } = e.target;
    sound.play('tap', { gain: 0.45, rate: 0.8 + 0.55 * ((value - min) / (max - min)), gap: 0.06 });     // the slider clicks along, higher as it goes up
  });
  form.addEventListener('submit', (e) => e.preventDefault());
  run();
}
