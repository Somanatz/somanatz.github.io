// He walks where he is going: the foot on the floor stays put, the other one swings forward, and he faces that way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BONES } from '../js/lib/body.js';
import { createRig } from '../js/lib/rig.js';
import { createActor } from '../js/lib/actor.js';

const rig = createRig(BONES); const id = Object.fromEntries(BONES.map(([n], i) => [n, i])); const DT = 1 / 60;
const frame = (a, o) => { const p = a.update(DT, o); rig.solve(p); return { x: p.at[0], yaw: p.yaw, L: [...rig.P[id.footL]], R: [...rig.P[id.footR]], hips: rig.P[id.hips][1] }; };
const walk = (speed, secs = 4, skip = 1) => { const a = createActor({ random: () => 0.4 }); const f = []; for (let i = 0; i < secs / DT; i++) { const p = frame(a, { walk: speed }); if (i > skip / DT) f.push(p); } return f; };

for (const speed of [1.25, -1.25, 0.5, -0.5, 2.1, -2.1]) {
  test(`at ${speed} m/s the foot on the floor does not slide`, () => {
    const f = walk(speed); let slide = 0, n = 0, swing = 0, m = 0;
    for (let i = 1; i < f.length; i++) {
      const [lo, hi] = f[i].L[1] <= f[i].R[1] ? ['L', 'R'] : ['R', 'L']; if (f[i][hi][1] - f[i][lo][1] < 0.012) continue;      // both down: nothing to tell apart
      slide += Math.abs(f[i][lo][0] - f[i - 1][lo][0]) / DT; n++; swing += (f[i][hi][0] - f[i - 1][hi][0]) / DT * Math.sign(speed); m++;
    }
    assert.ok(n > 60, 'he lifts his feet'); assert.ok(slide / n < 0.14 * Math.abs(speed), `the standing foot slides at ${(slide / n).toFixed(2)} m/s`); assert.ok(swing / m > Math.abs(speed), `the lifted foot moves at ${(swing / m).toFixed(2)} m/s`);
  });
  test(`at ${speed} m/s he faces where he goes`, () => { for (const p of walk(speed)) assert.ok(Math.sin(p.yaw) * Math.sign(speed) > 0.85, `yaw ${p.yaw}`); });
}
test('when he stops, both feet come to rest under him and he faces you', () => {
  const a = createActor({ random: () => 0.4 }); for (let i = 0; i < 150; i++) frame(a, { walk: 1.2 }); let p; for (let i = 0; i < 150; i++) p = frame(a, { walk: 0 });
  for (const s of ['L', 'R']) assert.ok(Math.abs(p[s][0] - p.x - (s === 'L' ? 1 : -1) * 0.106) < 0.05 && Math.abs(p[s][2]) < 0.09, `${s} ${p[s]} ${p.x}`); assert.ok(Math.abs(p.yaw) < 0.12);
});
test('stopping, his legs are uncrossed again within half a second', () => {
  for (const v of [1.2, -1.2, 0.3, -0.3]) { const a = createActor({ random: () => 0.4 }); for (let i = 0; i < 150; i++) frame(a, { walk: v }); let p; for (let i = 0; i < 32; i++) p = frame(a, { walk: 0 }); assert.ok(p.L[0] - p.R[0] > 0.08, `at ${v} m/s: ${(p.L[0] - p.R[0]).toFixed(2)}`); }
});
test('his feet never jump: starting, turning round and stopping are all steps', () => {
  const a = createActor({ random: () => 0.4 }); let was = null, wasV = null; const plan = [[0, 40], [1.3, 90], [-1.3, 100], [0.4, 60], [0, 90], [-2, 80], [0, 90]]; let fastest = 0, jolt = 0;
  for (const [walkAt, frames] of plan) for (let i = 0; i < frames; i++) { const p = frame(a, { walk: walkAt }); if (was) { const v = {}; for (const s of ['L', 'R']) { v[s] = p[s].map((x, k) => (x - was[s][k]) / DT); fastest = Math.max(fastest, Math.hypot(...v[s])); if (wasV) jolt = Math.max(jolt, Math.hypot(...v[s].map((x, k) => x - wasV[s][k]))); } wasV = v; } was = p; }
  assert.ok(fastest < 2 * 4.3, `a foot moved at ${fastest.toFixed(1)} m/s`);            // a swinging foot moves about four times as fast as the walker
  assert.ok(jolt < 2.6, `a foot changed speed by ${jolt.toFixed(1)} m/s in one frame`);
});
