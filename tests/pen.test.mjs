// The blue dot is the visitor's cursor, so it has to be exactly where they point.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/base.css', import.meta.url), 'utf8');
const js = readFileSync(new URL('../js/core/pen.js', import.meta.url), 'utf8');

test('growing over a button cannot move the dot', () => {
  // CSS applies `scale` to whatever `transform` has moved, so a dot placed with transform flies off when it grows.
  // `translate` is applied before `scale`, so a dot placed with translate stays put.
  assert.match(css, /\.pen-dot\.is-over\s*\{[^}]*\bscale:/);
  assert.match(js, /dot\.style\.translate\s*=/);
  assert.doesNotMatch(js, /dot\.style\.transform/);
  assert.doesNotMatch(css, /\.pen-dot[^{]*\{[^}]*\btransform:/);
});
test('the visitor can always see their cursor over the tour controls', () => {
  assert.doesNotMatch(css + readFileSync(new URL('../css/guide.css', import.meta.url), 'utf8'), /\.is-touring :is\(\.pen-dot/);
});
