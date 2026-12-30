import { lineAt } from './films.js';
import { wake } from '../core/scroll.js';

const LINES = [
  [0, '518 hiring tests, hung where a language model puts them.'],
  [0.17, 'Close together means close in meaning.'],
  [0.35, 'A search arrives and lands among its neighbours.'],
  [0.6, ''],
];

const COUNT = ['', 'One', 'Two', 'Three', 'Four'];

export function start({ el, data, film, say }) {
  const { items, queries } = data;
  const box = el.querySelector('[data-search]');
  const pick = box.querySelector('[data-search-pick]');
  const list = box.querySelector('[data-search-results]');
  const note = box.querySelector('[data-search-note]');
  pick.replaceChildren(...queries.map((q, i) => new Option(q.text, i)));

  function show(i) {
    const q = queries[i];
    list.replaceChildren(...q.top.map(([id, score], k) => {
      const li = document.createElement('li');
      if (q.misses.includes(k)) li.className = 'is-miss';
      const cell = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
      li.append(cell('i', k + 1), cell('span', items[id][0]), cell('i', score.toFixed(2)));
      li.children[1].title = items[id][0];
      return li;
    }));
    const n = q.misses.length;
    note.replaceChildren(Object.assign(document.createElement('b'), { textContent: n ? `${COUNT[n]} ${n > 1 ? 'misses' : 'miss'}.` : 'No misses.' }), ` ${n ? q.why : 'All ten fit the job.'}`);
  }
  pick.addEventListener('change', () => { show(+pick.value); film.scene?.setQuery(+pick.value); wake(); });
  show(0);

  return {
    frame({ t }) {
      if (film.scene.query !== +pick.value) film.scene.setQuery(+pick.value);   // chosen before the scene was ready
      say(lineAt(LINES, t));
    },
  };
}
