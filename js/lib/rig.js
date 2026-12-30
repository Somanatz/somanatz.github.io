// The presenter's skeleton. A pose is a plain object of comfortable controls (where a hand is, how a head turns);
// this file turns it into one matrix per bone. No graphics here, so it can be tested on its own.

const { sin, cos, hypot, max } = Math;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mulS = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// 3x3 rotations as nine numbers, row by row
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mm = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; };
const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const tr = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
export const turn = ([x, y, z], a) => { const c = cos(a), s = sin(a), t = 1 - c; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
const cols = (a, b, c) => [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
// yaw: + turns him to the viewer's right. pitch: + nods down. roll: + tips to the viewer's left
const ypr = (yaw = 0, pitch = 0, roll = 0) => mm(turn(Y, yaw), mm(turn(X, pitch), turn(Z, roll)));

// ---------------------------------------------------------------- controls at rest
// Hands are given from the shoulder, as if for his left arm: x outwards, y up, z forwards, in metres.
// out: elbow away from the body. drop: elbow straight down, so the forearm stands up.
// roll: 0 palm to the body, 1.57 palm down, -1.57 palm up. bend: wrist towards the palm. fingers: curl of index..little, thumb
export const HAND = { at: [0.050, -0.418, 0.045], out: 0.20, drop: 0, roll: 0.30, bend: 0.06, side: 0, curl: [0.32, 0.38, 0.44, 0.50, 0.30], spread: 0.2 };
export const REST = {
  at: [0, 0, 0], yaw: 0, hips: [0, 0, 0], hipTurn: [0, 0, 0], bend: [0, 0.01, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], shrug: [0, 0], breath: 0, size: 1,
  L: HAND, R: HAND, footL: [0.010, 0, 0.012, 0.16, 0], footR: [0.010, 0, -0.012, 0.16, 0],     // out, up, forward, toes out, heel up
  mouth: [0, 0, 0, 0.45], brow: [0, 0, 0, 0], lids: [1, 1], gaze: [0, 0],
};

export function createRig(bones) {
  const N = bones.length; const id = Object.fromEntries(bones.map(([n], i) => [n, i])); const rest = bones.map(([, , x, y, z]) => [x, y, z]); const up = bones.map(([, p]) => p);
  const out = new Float32Array(N * 12); const R = new Array(N).fill(I3); const P = rest.map((p) => [...p]); const S = new Array(N).fill(1);
  const place = (b, rot, scale = 1) => { const p = up[b]; if (p < 0) return; P[b] = add(P[p], mulS(mv(R[p], sub(rest[b], rest[p])), S[p])); R[b] = rot; S[b] = S[p] * scale; };
  const follow = (name, local = I3, scale = 1) => { const b = id[name]; place(b, mm(R[up[b]], local), scale); };

  // two bones reaching for a point. s: side, e0: which way the joint points when it folds, in the rest pose
  function reach(aName, bName, cName, goal, pole, e0, sign) {
    const a = id[aName], b = id[bName], c = id[cName]; const A = P[a]; const la = hypot(...sub(rest[b], rest[a])), lb = hypot(...sub(rest[c], rest[b])); let d = sub(goal, A); let l = hypot(...d); const most = (la + lb) * 0.9985; if (l > most) { d = mulS(d, most / l); l = most; } l = max(l, Math.abs(la - lb) + 0.02);
    const dir = unit(d); const e = unit(sub(pole, mulS(dir, dot(pole, dir)))); const x = (la * la - lb * lb + l * l) / (2 * l), y = Math.sqrt(max(0, la * la - x * x)); const E = add(A, add(mulS(dir, x), mulS(e, y))); const u = unit(sub(E, A)), f = unit(sub(add(A, mulS(dir, l)), E)); const h = mulS(cross(e, dir), sign);
    const d0 = unit(sub(rest[b], rest[a])), f0 = unit(sub(rest[c], rest[b])); const h0 = mulS(unit(cross(e0, d0)), sign); const f0f = unit(sub(f0, mulS(h0, dot(f0, h0))));
    const frame = (p, q) => cols(p, q, cross(p, q)); R[a] = mm(frame(u, h), tr(frame(d0, h0))); P[b] = E; R[b] = mm(frame(f, h), tr(frame(f0f, h0))); S[b] = S[a]; return { f, f0: f0f, h0 };
  }

  return {
    id, P, R, N,
    solve(p) {
      const size = p.size ?? 1;
      P[0] = [p.at[0], p.at[1], p.at[2]]; R[0] = turn(Y, p.yaw); S[0] = 1;
      const hip = id.hips; P[hip] = add(P[0], mv(R[0], add(rest[hip], p.hips))); R[hip] = mm(R[0], ypr(...p.hipTurn)); S[hip] = 1;
      follow('spine', ypr(...p.bend)); follow('chest', mm(ypr(...p.chest), turn(X, -0.02 * p.breath))); follow('neck', ypr(...p.neck)); follow('head', ypr(...p.head), size);
      const B = mm(R[0], ypr(p.hipTurn[0] * 0.5 + p.bend[0] + p.chest[0], (p.bend[1] + p.chest[1]) * 0.6, p.bend[2] * 0.6));     // the space hands are aimed in: turns with the chest, but steadier

      for (const s of [1, -1]) {
        const n = s > 0 ? 'L' : 'R'; const a = p[n]; const sh = p.shrug[s > 0 ? 0 : 1];
        follow(`clav${n}`, mm(turn(Z, s * (sh * 0.34 + clamp(a.at[1] + 0.12, 0, 0.5) * 0.55)), turn(Y, -s * clamp(a.at[2] - 0.12, 0, 0.4) * 0.45)));
        const arm = id[`arm${n}`]; P[arm] = add(P[up[arm]], mv(R[up[arm]], sub(rest[arm], rest[up[arm]]))); S[arm] = 1;
        const goal = add(P[arm], mv(B, [s * a.at[0], a.at[1], a.at[2]])); const k = a.drop ?? 0; const pole = mv(B, unit([lerp(s * sin(a.out), s * (0.10 + 0.5 * a.out), k), lerp(-cos(a.out) * 0.62, -1, k), lerp(-0.78 + 0.5 * clamp(a.at[1] + 0.05, 0, 0.4) * 2, -0.10, k)]));
        const { f } = reach(`arm${n}`, `fore${n}`, `hand${n}`, goal, pole, [0, 0, -1], s);
        const fore = id[`fore${n}`], hand = id[`hand${n}`]; const roll = -s * a.roll; const whole = mm(turn(f, roll), R[fore]); R[fore] = mm(turn(f, roll * 0.45), R[fore]);
        P[hand] = add(P[fore], mv(R[fore], sub(rest[hand], rest[fore]))); S[hand] = 1;
        const ax = unit(sub(rest[id[`mi1${n}`]], rest[hand])); const pn = unit(mulS(cross(ax, Z), -s)); const th = Z;             // palm, and the side of the thumb, at rest
        R[hand] = mm(whole, mm(turn(th, s * -a.bend), turn(pn, s * a.side)));
        ['in', 'mi', 'ri', 'pi'].forEach((k, i) => { const c = a.curl[i]; const fan = (1.4 - i) * 0.12 * a.spread * (1 - c); follow(`${k}1${n}`, mm(turn(pn, s * -fan), turn(th, -s * c * 1.45))); follow(`${k}2${n}`, turn(th, -s * c * 1.75)); });
        const t = a.curl[4]; const tb = id[`th1${n}`]; const tx = unit(sub(rest[id[`th2${n}`]], rest[tb])); const hinge = unit(cross(tx, pn)); follow(`th1${n}`, mm(turn(ax, s * t * 0.75), turn(hinge, t * 0.45))); follow(`th2${n}`, turn(hinge, t * 0.95));

        // legs
        const g = p[`foot${n}`]; const leg = id[`leg${n}`]; P[leg] = add(P[hip], mv(R[hip], sub(rest[leg], rest[hip]))); S[leg] = 1; const foot = id[`foot${n}`]; const heel = g[4];
        const ankle = add(add(P[0], mv(R[0], add(rest[foot], [s * g[0], g[1] + sin(max(0, heel)) * 0.085, g[2] + (1 - cos(heel)) * 0.05]))), [0, 0, 0]);
        reach(`leg${n}`, `shin${n}`, `foot${n}`, ankle, mv(R[0], unit([s * 0.16, 0, 1])), [0, 0, 1], 1); P[foot] = add(P[id[`shin${n}`]], mv(R[id[`shin${n}`]], sub(rest[foot], rest[id[`shin${n}`]]))); S[foot] = 1; R[foot] = mm(R[0], mm(turn(Y, s * g[3]), turn(X, heel)));
      }
      for (let b = 0; b < N; b++) { const r = R[b], s = S[b], q = rest[b], o = b * 12; const k = mv(r, q); for (let i = 0; i < 3; i++) { out[o + i * 4] = r[i * 3] * s; out[o + i * 4 + 1] = r[i * 3 + 1] * s; out[o + i * 4 + 2] = r[i * 3 + 2] * s; out[o + i * 4 + 3] = P[b][i] - k[i] * s; } }
      return out;
    },
  };
}

// mixes any two poses, numbers and lists alike
export function mix(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  if (typeof a === 'number') return a + (b - a) * t;
  if (Array.isArray(a)) return a.map((v, i) => v + ((b[i] ?? v) - v) * t);
  const o = { ...a }; for (const k in b) o[k] = k in a ? mix(a[k], b[k], t) : b[k]; return o;
}
