import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { forward } from '../js/lib/network.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));

test('finance: 1,000 payments across one year and eight categories', () => {
  const { payments, categories } = load('finance');
  assert.equal(payments.length, 1000);
  assert.equal(categories.length, 8);
  for (const [day, cat, amount, flagged] of payments) {
    assert.ok(day >= 0 && day <= 365);
    assert.ok(cat >= 0 && cat < 8);
    assert.ok(amount > 0);
    assert.ok(flagged === 0 || flagged === 1);
  }
  assert.ok(payments.every((p, i) => i === 0 || p[0] >= payments[i - 1][0]), 'sorted by day');
});

test('finance: the ported network has the shape of the trained model and matches it', () => {
  const { model, check } = load('finance');
  assert.deepEqual(model.layers.map((l) => [l.w.length, l.w[0].length]), [[5, 64], [64, 32], [32, 1]]);
  assert.ok(check.length >= 20);
  for (const { x, p } of check) {
    assert.ok(Math.abs(forward(model, x).p - p) < 2e-3, `JS ${forward(model, x).p} vs reference ${p}`);
  }
});

test('library: 518 assessments placed in space, ten ranked results per query', () => {
  const { kinds, items, queries } = load('library');
  assert.equal(items.length, 518);
  for (const [title, kind, x, y, z] of items) {
    assert.ok(title.length > 1);
    assert.doesNotMatch(title, /\ufffd/, 'no broken characters');
    assert.ok(kind >= 0 && kind < kinds.length);
    for (const v of [x, y, z]) assert.ok(Number.isFinite(v) && Math.abs(v) <= 1.0001);
  }
  assert.ok(queries.length >= 5);
  for (const q of queries) {
    assert.equal(q.top.length, 10);
    assert.equal(new Set(q.top.map((t) => t[0])).size, 10);
    for (let i = 1; i < 10; i++) assert.ok(q.top[i][1] <= q.top[i - 1][1]);
    for (const m of q.misses) assert.ok(m >= 0 && m < 10);
    assert.equal(q.misses.length > 0, q.why.length > 0, 'every miss is explained');
  }
});
