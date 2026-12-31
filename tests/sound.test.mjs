// Every sound the page asks for must exist, be in the mix, and be used somewhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const engine = read('js/core/sound.js');
const files = readdirSync(new URL('assets/audio/', root)).map((f) => f.replace(/\.mp3$/, '')).sort();

const table = (name) => {
  const text = engine.slice(engine.indexOf(`const ${name} = {`));
  return Object.fromEntries([...text.slice(0, text.indexOf('};')).matchAll(/(\w+): ([\d.]+)/g)].map(([, k, v]) => [k, +v]));
};
const LEVEL = table('LEVEL');
const LOOP = table('LOOP');

const scripts = ['js/main.js', ...['js/core/', 'js/sections/'].flatMap((d) => readdirSync(new URL(d, root)).map((f) => d + f))].map(read).join('\n');
const asked = new Set([...scripts.matchAll(/(?:shoot|bed|sound\.play)\('(\w+)'/g)].map((m) => m[1]));
for (const [, name] of engine.matchAll(/^\s+\[[^[\]]*, '(\w+)'[,\]]/gm)) asked.add(name);     // the opening's list
for (const name of ['right', 'wrong', 'day', 'night']) asked.add(name);                       // chosen while the page runs

test('the mix and the audio folder list the same sounds', () => {
  assert.deepEqual(Object.keys(LEVEL).sort(), files);
});

test('every sound asked for exists', () => {
  for (const name of asked) assert.ok(files.includes(name), `no file for ${name}`);
});

test('every sound in the folder is used', () => {
  for (const name of files) assert.ok(asked.has(name), `${name} is never played`);
});

test('sounds needed first are real ones', () => {
  const first = [...engine.match(/const FIRST = \[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.ok(first.length > 5);
  for (const name of first) assert.ok(files.includes(name), name);
});

test('beds loop, everything else does not', () => {
  const beds = new Set([...engine.matchAll(/bed\('(\w+)'/g)].map((m) => m[1]).concat('day', 'night'));
  assert.deepEqual(Object.keys(LOOP).sort(), [...beds].sort());
});

test('all sound together stays small', () => {
  const total = files.reduce((sum, f) => sum + statSync(new URL(`assets/audio/${f}.mp3`, root)).size, 0);
  assert.ok(total < 1.3e6, `${total} bytes`);
});

test('every scene the page reports has a chord and a list of cues', () => {
  const scenes = new Set([...scripts.matchAll(/sound\.scene\('(\w+)'/g)].map((m) => m[1]).concat([...read('index.html').matchAll(/data-film="(\w+)"/g)].map((m) => m[1])));
  const chords = engine.slice(engine.indexOf('const CHORDS = {'), engine.indexOf('CHORDS.contact')) + ' contact: ';
  const cues = engine.slice(engine.indexOf('const SCENES = {'));
  assert.ok(scenes.size >= 9);
  for (const name of scenes) { assert.match(chords, new RegExp(`\\b${name}: `), `${name} has no chord`); assert.match(cues, new RegExp(`\\n  ${name}: \\{`), `${name} has no cues`); }
});
