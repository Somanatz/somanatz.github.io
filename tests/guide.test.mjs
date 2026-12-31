// The presenter: his body is sound, his joints reach where they should, and the tour plan fits the recording.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makeBody, BONES, headAt } from '../js/lib/body.js';
import { pack } from '../js/lib/pack.js';
import { createRig, REST, HAND, mix } from '../js/lib/rig.js';
import { createActor, GESTURES } from '../js/lib/actor.js';
import { ACTS, CHAPTERS, acts, captions, chapters, route } from '../js/lib/plan.js';
import { looksFor } from '../js/lib/looks.js';
import { mouthAt } from '../js/lib/speech.js';

const body = makeBody();
test('every surface is complete: real numbers, whole triangles, weights that add up', () => {
  for (const [name, pieces] of Object.entries(body)) for (const p of pieces) {
    const n = p.pos.length / 3; assert.ok(p.pos.every(Number.isFinite), name); assert.ok(p.idx.every((i) => i >= 0 && i < n), name); assert.equal(p.w.length, n, name);
    for (const w of p.w) { const sum = w.reduce((s, [, v]) => s + v, 0); assert.ok(Math.abs(sum - 1) < 1e-6 && w.length <= 4, `${name} weights ${sum}`); }
  }
});
test('his face is the same on both sides', () => { for (const y of [-0.15, -0.05, 0, 0.05, 0.12]) for (const a of [0.2, 0.6, 1.1]) { const l = headAt(y, a), r = headAt(y, -a); assert.ok(Math.abs(l[0] + r[0]) < 1e-9 && Math.abs(l[2] - r[2]) < 1e-9); } });
test('normals point somewhere', () => { const g = pack(body.face); for (let i = 0; i < g.nor.length; i += 3) assert.ok(Math.hypot(g.nor[i], g.nor[i + 1], g.nor[i + 2]) > 0.99); });

const rig = createRig(BONES); const id = Object.fromEntries(BONES.map(([n], i) => [n, i]));
test('hands arrive where they are sent', () => {
  for (const at of [[0.2, 0.1, 0.17], [0.07, -0.21, 0.28], [-0.1, -0.1, 0.17], [0.3, 0.03, 0.2]]) { rig.solve({ ...REST, L: { ...HAND, at }, R: HAND }); const a = rig.P[id.armL], h = rig.P[id.handL]; const d = Math.hypot(h[0] - a[0] - at[0], h[1] - a[1] - at[1], h[2] - a[2] - at[2]); assert.ok(d < 0.02, `off by ${d.toFixed(3)} m`); }
});
test('every gesture keeps his joints intact and his feet on the floor', () => {
  for (const name of Object.keys(GESTURES)) { const actor = createActor({ random: () => 0.4 }); for (let i = 0; i < 30; i++) actor.update(1 / 60); actor.act(name); for (let i = 0; i < GESTURES[name].secs * 60; i++) { const p = actor.update(1 / 60); const m = rig.solve(p); assert.ok(m.every(Number.isFinite), name); assert.ok(p.lids.every((v) => v >= -0.01 && v < 1.4), name); for (const f of ['footL', 'footR']) assert.ok(rig.P[id[f]][1] > 0.06 && rig.P[id[f]][1] < 0.16, `${name}: foot at ${rig.P[id[f]][1]}`); } }
});
test('walking moves him forward and lifts his feet in turn', () => { const a = createActor({ random: () => 0.4 }); let l = 0, r = 0; for (let i = 0; i < 180; i++) { const p = a.update(1 / 60, { walk: 1 }); l = Math.max(l, p.footL[1]); r = Math.max(r, p.footR[1]); } assert.ok(a.x > 2 && a.x < 3.2); assert.ok(l > 0.03 && r > 0.03); });
test('poses can be mixed', () => { assert.deepEqual(mix({ a: 0, b: [0, 2] }, { a: 1, b: [2, 4] }, 0.5), { a: 0.5, b: [1, 3] }); });
test('there is light for every chapter and time of day', () => { for (const part of ['morning', 'afternoon', 'evening', 'night']) { const l = looksFor(part); for (const c of Object.values(CHAPTERS)) assert.ok(l[c.light], c.light); } });
test('every gesture in the plan exists', () => { for (const [, , act] of ACTS) assert.ok(GESTURES[act], act); });

const file = new URL('../data/tour.json', import.meta.url);
test('the plan fits the recording', { skip: !existsSync(file) }, () => {
  const d = JSON.parse(readFileSync(file, 'utf8')); const list = acts(d); assert.equal(list.length, ACTS.length); assert.ok(list.every((a) => a.t < d.secs));
  assert.deepEqual(chapters(d).map((c) => c.id), Object.keys(CHAPTERS));
  const c = captions(d); assert.equal(c.map((x) => x.text).join(' '), d.lines.map((l) => l.words.map(([w]) => w).join(' ')).join(' ')); assert.ok(c.every((x) => x.text.length <= 70 && x.end > x.t), 'caption too long'); for (let i = 1; i < c.length; i++) assert.ok(c[i].t >= c[i - 1].end - 0.06, `captions overlap at ${c[i].text}`);
  let last = 0; for (const l of d.lines) { assert.ok(l.start >= last && l.end > l.start); last = l.end; }
  const n = Buffer.from(d.mouth, 'base64').length / 5; assert.ok(Math.abs(n / d.fps - d.secs) < 0.2);
  const place = { top: () => 0, roles: () => 1000, work: () => 1800, film: (f, t) => ({ 'ai-finance': 2000, shl: 6000, facelock: 10000, quizify: 14000 }[f] + t * 3000), home: (f) => ({ 'ai-finance': 5400, shl: 9400, facelock: 13400, quizify: 17400 }[f]), more: () => 18000, tin: (i, how) => 18200 + i * 300 + how * 200, review: () => 19000, job: (j) => 20000 + (j ? ['shift', 'annotation', 't-machine', 'soul-ai', 'staragile', 'degree', 'takeoff', 'diploma'].indexOf(j) + 1 : 0) * 900, credits: (k) => 28500 + k * 2000, contact: () => 31500 };
  const r = route(d, place); let y = -1; for (let t = 0; t <= d.secs; t += 0.1) { const v = r.y(t); assert.ok(v >= y - 1e-6, `goes back at ${t}`); y = v; } assert.equal(Math.round(y), 31500);
});
test('a closed mouth between words', () => { const t = { fps: 30, open: [99, 0, 0, 0], wide: [0, 0, 0, 0], teeth: [0, 0, 0, 0], loud: [99, 0, 0, 0], stress: [0, 0, 0, 0] }; assert.equal(mouthAt(t, 0.05).mouth[0], 0); assert.deepEqual(mouthAt(t, 99).mouth, [0, 0, 0]); });
test('the play button says how long the tour really is', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), { secs } = JSON.parse(readFileSync(new URL('../data/tour.json', import.meta.url), 'utf8'));
  const said = html.match(/<small>(\d+)(½?) minutes, with sound<\/small>/); assert.ok(said, 'the length is on the button'); assert.ok(Math.abs((+said[1] + (said[2] ? 0.5 : 0)) * 60 - secs) < 20, `it lasts ${secs} seconds`);
});
