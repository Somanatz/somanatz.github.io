// The film tins: what is written on them, how the row moves, and the two springs behind smooth scrolling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

for (const name of ['IntersectionObserver', 'ResizeObserver']) globalThis[name] ??= class { observe() {} unobserve() {} disconnect() {} };
globalThis.document ??= { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, documentElement: { dataset: {}, classList: { contains: () => false } } };
globalThis.addEventListener ??= () => {};
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.location ??= { search: '' };
const { tinsAt, placeOf } = await import('../js/sections/tins.js');
const { spring } = await import('../js/core/scroll.js');
const { notched } = await import('../js/core/wheel.js');

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const items = [...html.matchAll(/<li id="tin-(\w+)" data-tin data-label="([^"]+)" data-tools="([^"]+)" data-dates="([^"]+)" data-commits="(\d+)" data-paint="([^"]+)">([\s\S]*?)<\/li>/g)];

test('six tins, each with a label, a picture, a source link and the same facts in the text', () => {
  assert.equal(items.length, 6);
  for (const [, id, label, tools, dates, commits, paint, body] of items) {
    assert.ok(label.length > 3 && tools && dates && +commits > 0, id);
    assert.equal(paint.split(' ').map(Number).filter(Number.isFinite).length, 4, id);
    assert.ok(existsSync(new URL(`../assets/tins/${id}.webp`, import.meta.url)), `${id} has a picture`);
    assert.match(body, /href="https:\/\/github\.com\/Somanatz\//, id);
    assert.ok(body.includes(`${tools}. ${dates}. ${commits} commits.`), `${id}: the text says what the label says`);
  }
});

test('the row only ever moves on, stops whole at every tin, and opens each one', () => {
  const n = 6; let last = -1; const most = Array(n).fill(0); const least = Array(n).fill(1);
  for (let p = 0; p <= 1.00001; p += 0.0005) {
    const { at, open, i } = tinsAt(Math.min(1, p), n);
    assert.ok(at >= last - 1e-9, `goes back at ${p}`); last = at;
    if (open > 0) assert.equal(at, i, `a lid is off while the tins roll at ${p}`);
    most[i] = Math.max(most[i], open); least[i] = Math.min(least[i], open);
  }
  assert.equal(last, n - 1);
  assert.ok(most.every((v) => v > 0.999)); assert.ok(least.every((v) => v < 0.001));
  for (let i = 0; i < n; i++) { const r = tinsAt(placeOf(i, n), n); assert.equal(r.at, i); assert.ok(r.open > 0.99, `link to tin ${i} lands on it open`); }
  assert.equal(tinsAt(0, n, 0).at, -1); assert.equal(tinsAt(0, n, 1).at, 0);
});

test('a spring arrives without overshooting, whatever the frame rate', () => {
  for (const fps of [20, 60, 144]) {
    let x = 0; let v = 0; let top = 0;
    for (let i = 0; i < fps * 2; i++) { [x, v] = spring(x, 1, v, 12, 1 / fps); top = Math.max(top, x); }
    assert.equal(x, 1, `${fps} fps`); assert.ok(top <= 1 + 1e-9);
  }
  const half = [30, 120].map((fps) => { let x = 0; let v = 0; for (let i = 0; i < fps / 4; i++) [x, v] = spring(x, 1, v, 12, 1 / fps); return x; });
  assert.ok(Math.abs(half[0] - half[1]) < 0.03, 'same path at 30 and 120 frames a second');
});

test('only a notched wheel is smoothed; trackpads and zooming are left alone', () => {
  const e = (o) => ({ deltaX: 0, deltaY: 100, deltaMode: 0, wheelDeltaY: -120, ...o });
  assert.ok(notched(e())); assert.ok(notched(e({ deltaMode: 1, deltaY: 3 }))); assert.ok(notched(e({ deltaY: 200, wheelDeltaY: -240 })));
  assert.ok(!notched(e({ deltaY: 7, wheelDeltaY: -21 }))); assert.ok(!notched(e({ ctrlKey: true }))); assert.ok(!notched(e({ deltaX: 4 }))); assert.ok(!notched(e({ deltaY: 53.5, wheelDeltaY: -161 })));
});
