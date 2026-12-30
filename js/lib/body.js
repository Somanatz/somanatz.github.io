// The presenter's body, made entirely in code: every part is a surface drawn from curves, no model files.
// Head outline and proportions are measured from Somanath's photo. Units are metres; x = viewer's right, y = up, z = forwards.

import { curve, clamp } from './curve.js';

const { sin, cos, abs, min, max, hypot, exp, PI, sign, atan2, pow } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
export const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const bell = (v, w) => exp(-(v / w) * (v / w));
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function randomiser(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- skeleton. Rest pose: arms 38 degrees out
export const HEAD = [0, 1.526, 0.012]; export const HS = 1.13;      // middle of the head, and its size
const A = 38 * PI / 180; const J = { root: [0, 0, 0], hips: [0, 0.84, 0], spine: [0, 0.95, 0], chest: [0, 1.08, -0.004], neck: [0, 1.258, -0.016], head: [0, 1.330, -0.012] };
const UP = { hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' };
for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
  const d = [s * sin(A), -cos(A), 0], pn = [-s * cos(A), -sin(A), 0]; const sh = [s * 0.181, 1.184, -0.008], el = add(sh, d, 0.240), wr = add(el, unit([d[0], d[1], 0.06]), 0.216), d2 = unit([d[0], d[1], 0.04]);
  J[`clav${n}`] = [s * 0.035, 1.215, -0.002]; J[`arm${n}`] = sh; J[`fore${n}`] = el; J[`hand${n}`] = wr; Object.assign(UP, { [`clav${n}`]: 'chest', [`arm${n}`]: `clav${n}`, [`fore${n}`]: `arm${n}`, [`hand${n}`]: `fore${n}` });
  const tb = add(add(add(wr, d2, 0.022), [0, 0, 1], 0.026), pn, 0.004), td = unit(add(add([d2[0] * 0.66, d2[1] * 0.66, d2[2] * 0.66], [0, 0, 1], 0.68), pn, 0.30)); J[`th1${n}`] = tb; J[`th2${n}`] = add(tb, td, 0.036); J[`_th3${n}`] = add(tb, td, 0.068); UP[`th1${n}`] = `hand${n}`; UP[`th2${n}`] = `th1${n}`;
  for (const [f, off, le, k] of [['in', 0.0285, 0.068, 0.086], ['mi', 0.0095, 0.076, 0.090], ['ri', -0.0095, 0.070, 0.088], ['pi', -0.0275, 0.054, 0.082]]) { const b = add(add(wr, d2, k), [0, 0, 1], off), fd = unit(add(d2, [0, 0, 1], off * 0.9)); J[f + 1 + n] = b; J[f + 2 + n] = add(b, fd, le * 0.5); J[`_${f}3${n}`] = add(b, fd, le); UP[f + 1 + n] = `hand${n}`; UP[f + 2 + n] = f + 1 + n; }
  J[`leg${n}`] = [s * 0.080, 0.80, 0]; J[`shin${n}`] = [s * 0.090, 0.445, 0.006]; J[`foot${n}`] = [s * 0.096, 0.10, -0.018]; Object.assign(UP, { [`leg${n}`]: 'hips', [`shin${n}`]: `leg${n}`, [`foot${n}`]: `shin${n}` });
}
const names = Object.keys(J).filter((b) => b[0] !== '_'); const ID = Object.fromEntries(names.map((b, i) => [b, i]));
export const BONES = names.map((b) => [b, UP[b] ? ID[UP[b]] : -1, ...J[b]]);

// ---------------------------------------------------------------- surfaces
// grid(rows, cols, at, weights): at(i / rows, j / cols) => point. closed: the last column joins the first
export function grid(rows, cols, at, { closed = true, capA = false, capB = false, weights, flip = false, shade, tones, way } = {}) {
  const pos = [], along = [], idx = [], w = [], own = []; const C = closed ? cols : cols + 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j < C; j++) { const p = at(i / rows, j / cols, i, j); pos.push(...p); along.push(...(way ? way(i / rows, j / cols, i, j) : [0, 0, 0])); w.push(weights(p, i / rows, j / cols)); if (tones) own.push(tones(i / rows, j / cols, i, j)); }
  const q = (a, b, c) => (flip ? idx.push(a, c, b) : idx.push(a, b, c));
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * C + j, b = i * C + (j + 1) % C, c = a + C, d = b + C; q(a, b, c); q(b, d, c); }
  const cap = (i, back) => { let m = [0, 0, 0]; for (let j = 0; j < C; j++) m = add(m, pos.slice((i * C + j) * 3, (i * C + j) * 3 + 3), 1 / C); const k = pos.length / 3; pos.push(...m); along.push(...(way ? way(i / rows, 0, i, 0) : [0, 0, 0])); w.push(weights(m, i / rows, 0)); for (let j = 0; j < cols; j++) { const a = i * C + j, b = i * C + (j + 1) % C; if (back) q(b, a, k); else q(a, b, k); } };
  if (capA) cap(0, true); if (capB) cap(rows, false);
  const tint = []; for (let k = 0; k < pos.length; k += 3) tint.push(tones ? own[min(k / 3, own.length - 1)] : shade ? clamp(shade([pos[k], pos[k + 1], pos[k + 2]]), 0.05, 1) : 1);
  return { pos, along, idx, w, tint };
}
// drops the points that nothing needs, and the triangles between them
export function trim({ pos, along, idx, w, tint }, keep) {
  const to = new Map(); const out = { pos: [], along: [], idx: [], w: [], tint: [] }; const take = (k) => { if (!to.has(k)) { to.set(k, out.w.length); out.pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); out.along.push(along[k * 3], along[k * 3 + 1], along[k * 3 + 2]); out.w.push(w[k]); out.tint.push(tint[k]); } return to.get(k); };
  for (let t = 0; t < idx.length; t += 3) if (keep(idx[t]) || keep(idx[t + 1]) || keep(idx[t + 2])) out.idx.push(take(idx[t]), take(idx[t + 1]), take(idx[t + 2])); return out;
}
// a tube along points, radius per point; round ends if asked
export function tube(points, radii, sides, weights, { side = [0, 0, 1], shape, endA = false, endB = false, shade } = {}) {
  const pts = [], rad = []; const n = points.length; const T = points.map((p, i) => unit(sub(points[min(n - 1, i + 1)], points[max(0, i - 1)])));
  if (endA) for (const a of [80, 55, 28]) { const k = a * PI / 180; pts.push([add(points[0], T[0], -radii[0] * sin(k)), T[0]]); rad.push(radii[0] * cos(k)); }
  points.forEach((p, i) => { pts.push([p, T[i]]); rad.push(radii[i]); });
  if (endB) for (const a of [25, 50, 72, 86]) { const k = a * PI / 180; pts.push([add(points[n - 1], T[n - 1], radii[n - 1] * sin(k)), T[n - 1]]); rad.push(radii[n - 1] * cos(k)); }
  const rows = pts.length - 1; return grid(rows, sides, (u, v, i) => { const [p, t] = pts[i]; const b = unit(cross(t, side)), s = unit(cross(b, t)); const a = v * PI * 2; const [kx, ky, bump] = shape ? shape(u, a, i) : [1, 1, 0]; const r = rad[i] + (bump ?? 0); return add(add(p, s, cos(a) * r * kx), b, sin(a) * r * ky); }, { capA: true, capB: true, weights, shade });
}
export const spline = (P, n) => { const out = []; for (let i = 0; i <= n; i++) { const f = (i / n) * (P.length - 1), k = min(P.length - 2, Math.floor(f)), t = f - k; const p0 = P[max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[min(P.length - 1, k + 2)]; out.push([0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t))); } return out; };

// ---------------------------------------------------------------- weights: [[bone, share], ...]
const rigid = (b) => () => [[ID[b], 1]];
function limb(chain, soft) { return (p) => { const out = []; let left = 1; for (let i = chain.length - 1; i > 0; i--) { const [b, j] = chain[i], prev = chain[i - 1][1], next = chain[i + 1]?.[1] ?? add(j, sub(j, prev)); const ax = unit(add(unit(sub(j, prev)), unit(sub(next, j)))); const s = soft[i - 1]; const w = step(-s, s, dot(sub(p, j), ax)) * left; if (w > 0) out.push([ID[b], w]); left -= w; } if (left > 0) out.push([ID[chain[0][0]], left]); return out; }; }
const trouserShade = (p) => (1 - 0.60 * step(0.735, 0.778, p[1])) * (1 - 0.45 * step(0.045, 0.0, abs(p[0])) * step(0.64, 0.74, p[1]));
const trunk = (p) => { const c = step(0.985, 1.085, p[1]), s = step(0.86, 0.97, p[1]) * (1 - c); return [[ID.chest, c], [ID.spine, s], [ID.hips, 1 - c - s]]; };

// ---------------------------------------------------------------- head
// y: front, back, half width of the face, half width of the skull behind it
const SHAPE = curve([[-0.2000, 0.078, 0.078, 0, 0], [-0.1975, 0.0990, 0.056, 0.0180, 0.016], [-0.1900, 0.1160, 0.038, 0.0370, 0.033], [-0.1740, 0.1270, 0.012, 0.0560, 0.052], [-0.1500, 0.1290, -0.018, 0.0740, 0.072], [-0.1250, 0.1290, -0.052, 0.0885, 0.089], [-0.1000, 0.1320, -0.090, 0.0990, 0.102], [-0.0750, 0.1315, -0.124, 0.1070, 0.114], [-0.0450, 0.1290, -0.152, 0.1125, 0.125], [-0.0150, 0.1260, -0.170, 0.1150, 0.132], [0.0150, 0.1245, -0.180, 0.1150, 0.136], [0.0450, 0.1275, -0.183, 0.1140, 0.136], [0.0750, 0.1245, -0.181, 0.1125, 0.134], [0.1100, 0.1160, -0.172, 0.1090, 0.127], [0.1400, 0.1020, -0.157, 0.1020, 0.114], [0.1650, 0.0800, -0.135, 0.0880, 0.095], [0.1820, 0.0520, -0.108, 0.0690, 0.072], [0.1920, 0.0200, -0.078, 0.0440, 0.046], [0.1970, -0.030, -0.030, 0, 0]]);
const NOSE = curve([[-0.0790, 0, 0.0200], [-0.0720, 0.0035, 0.0200], [-0.0655, 0.0165, 0.0194], [-0.0565, 0.0295, 0.0184], [-0.0470, 0.0325, 0.0168], [-0.0300, 0.0255, 0.0140], [-0.0100, 0.0175, 0.0122], [0.0100, 0.0112, 0.0114], [0.0280, 0.0060, 0.0112], [0.0420, 0.0018, 0.0112], [0.0560, 0, 0.0120]]);
export const EYE = { x: 0.0545, y: 0.004, r: 0.0345 };
const pw = (v, e) => sign(v) * pow(abs(v), e);
export function headAt(y, th) {                    // th: 0 = front. Head units, before HS
  const [f, b, wf, wb] = SHAPE(y); const c = cos(th), s = sin(th); const back = step(-0.15, 0.75, -c); const w = lerp(wf, wb, back), mid = lerp(0.012, -0.030, step(-0.16, -0.02, y)) + (y < -0.15 ? (f + b) / 2 * step(-0.15, -0.20, y) : 0); const m = y < -0.17 ? lerp(mid, (f + b) / 2, step(-0.17, -0.197, y)) : mid;
  const n = c > 0 ? 2 / 2.18 : 2 / 2.05; let x = w * pw(s, n), z = m + (c > 0 ? f - m : m - b) * pw(c, n); if (c <= -0.05) return [x, y, z];
  const ax = abs(x), on = step(-0.02, 0.05, z); const [nh, nw] = NOSE(y); let dz = nh * exp(-pow(ax / nw, 2.3)) * (y > -0.079 && y < 0.056 ? 1 : 0);
  dz += 0.0124 * bell(ax - 0.0225, 0.0088) * bell(y + 0.0560, 0.0084);                                          // wings of the nose
  dz += 0.0042 * bell(y - 0.0500, 0.0115) * step(0.004, 0.026, ax) * step(0.100, 0.075, ax);                       // brow
  dz -= 0.0125 * bell(ax - 0.0470, 0.0235) * bell(y - 0.0135, 0.0160);                                             // sockets
  dz += 0.0098 * bell(ax - EYE.x, 0.0205) * bell(y - EYE.y, 0.0150);                                               // lids over the eyeball
  dz += 0.0072 * bell(x, 0.0320) * bell(y + 0.1040, 0.0190) - 0.0052 * bell(x, 0.0240) * bell(y + 0.1325, 0.0072) + 0.0058 * bell(x, 0.0260) * bell(y + 0.1680, 0.0160);   // mouth, dip, chin
  const ch = 0.0060 * bell(ax - 0.0720, 0.0240) * bell(y + 0.0360, 0.0200); return [x + sign(x) * ch * 0.6 * on, y, z + (dz + ch * 0.8) * on];
}
const toBody = (p) => [HEAD[0] + p[0] * HS, HEAD[1] + p[1] * HS, HEAD[2] + p[2] * HS];
function makeHead() {
  const wrap = (v) => { const a = (v * 2 - 1) * PI; return a - 0.46 * sin(a); };                                 // more points on the face than behind
  return grid(104, 136, (u, v) => toBody(headAt(lerp(-0.2, 0.197, 0.5 - 0.5 * cos(PI * (0.004 + 0.992 * u))), wrap(v))), { capA: true, capB: true, weights: rigid('head') });
}
function makeEar(s) {
  return grid(22, 36, (r, v) => { const a = v * PI * 2, up = sin(a), fr = cos(a); const y = 0.0325 * (1 + 0.12 * up) * r * up - 0.012, z = 0.0185 * (1 + 0.20 * up) * r * fr - 0.012 - 0.18 * 0.0325 * r * up; const helix = 0.0046 * bell(r - 0.86, 0.12) * step(-0.90, 0.0, up + 0.35 * fr) , bowl = -0.0085 * bell(r - 0.30, 0.30) * step(-0.75, 0.15, up), ridge = 0.0030 * bell(r - 0.60, 0.10) * step(0.2, -0.5, fr), edge = -0.0110 * step(0.90, 1, r); const stand = 0.1195 + 0.0060 + 0.42 * max(0, 0.004 - z); return toBody([s * (stand + helix + bowl + ridge + edge), y, z]); }, { capA: true, weights: rigid('head'), flip: s < 0 });
}
function makeNeck() {
  const R = curve([[1.10, 0.120, 0.094, 0.050], [1.17, 0.118, 0.097, 0.052], [1.205, 0.100, 0.083, 0.055], [1.235, 0.086, 0.071, 0.064], [1.262, 0.0785, 0.0660, 0.070], [1.30, 0.0760, 0.0650, 0.071], [1.36, 0.0765, 0.0660, 0.071], [1.43, 0.078, 0.068, 0.071]]);
  return grid(40, 48, (u, v) => { const y = lerp(1.10, 1.43, u), a = v * PI * 2; const [w, f, b] = R(y); const c = cos(a), s = sin(a); const lift = 0.0050 * bell(abs(s * w) - lerp(0.018, 0.050, step(1.22, 1.38, y)), 0.012) * step(1.19, 1.24, y) * step(1.40, 1.34, y) * (c > 0 ? 1 : 0); return [w * s, y, -0.014 + (c > 0 ? f : b) * c + lift + 0.10 * max(0, y - 1.30) * 0.25]; }, { weights: (p) => { const h = step(1.315, 1.395, p[1]), c = step(1.275, 1.205, p[1]); return [[ID.head, h], [ID.chest, c * (1 - h)], [ID.neck, (1 - h) * (1 - c)]]; }, shade: (p) => (1 - 0.34 * step(1.285, 1.335, p[1])) * (1 - 0.40 * step(1.275, 1.245, p[1]) * step(0.05, -0.02, p[2])) });
}

// ---------------------------------------------------------------- hair: one soft, sculpted mass swept to the side, as in the photo,
// with a handful of full locks lying on it. No thin strands: smaller than a pixel they could only glitter.
const PART = [-0.122, 0.070, 0.090], AX = unit([0.10, 0.42, 0.90]), AU = unit(add([1, 0, 0], AX, -AX[0])), AV = cross(AX, AU), BEND = 7.5;      // where it is parted, and how it curves from there
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return b * (1 - h) + a * h - k * h * (1 - h); };
export const HAIRLINE = (x, y, z) => { const ax = abs(x); const front = y - (0.1235 + 0.0030 * sin(x * 88 + 0.8) + 0.0024 * sin(x * 37 - 1.1) - 1.9 * pow(max(0, ax - 0.045), 1.5)); const side = smin(y - (0.030 - 1.05 * max(0, -0.012 - z)), 0.030 + 0.48 * max(0, y) - z, 0.040) + 0.006; const nape = min(y + 0.108, -0.030 - z); return max(front, side, nape); };      // the shader paints the same line on the skin
const chance = (i) => { const v = sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
const O = [0, 0.055, -0.020];
// how far out the skull lies in any direction
const skull = (d) => { let lo = 0, hi = 0.30; for (let i = 0; i < 22; i++) { const r = (lo + hi) / 2, p = add(O, d, r); const y = clamp(p[1], -0.1999, 0.1969); const [f, b, wf, wb] = SHAPE(y); const z0 = -0.02, zz = p[2] - z0, dz = zz > 0 ? f - z0 : z0 - b, w = lerp(wf, wb, step(-0.004, -0.140, p[2])); const inside = p[1] < 0.197 && p[1] > -0.2 && pow(abs(p[0]) / max(w, 1e-4), 2.1) + pow(abs(zz) / max(dz, 1e-4), 2.1) < 1; if (inside) lo = r; else hi = r; } return lo; };
// how thick the hair is over a point of the skull, measured from the photo: full on top, close at the sides
function depthAt([x, y, z]) {
  const ax = abs(x); let t = lerp(0.0050, 0.0095, step(0.020, 0.085, y)) + 0.0135 * step(0.060, 0.155, y) * (1 - 0.70 * step(0.080, 0.122, ax));
  t += 0.0255 * exp(-(((x - 0.034) / 0.080) ** 2) - (((z - 0.072) / 0.058) ** 2)) * step(0.085, 0.135, y);          // the wave over the forehead
  t += 0.0105 * bell(x - 0.112, 0.036) * bell(y - 0.118, 0.040) * step(-0.090, 0.030, z);                            // where it falls, on his left
  t += 0.0085 * bell(x + 0.114, 0.034) * bell(y - 0.120, 0.036) * step(-0.090, 0.020, z);                            // and rises again beside the parting
  t += 0.0060 * step(-0.030, -0.120, z) * step(0.020, 0.100, y); return t * lerp(1, 0.45, step(0.00, -0.100, y));
}
// which lock a point belongs to, and how far along it is: [across, along, the same for the hair falling at the back, its share]
function lockAt(q) {
  const r = sub(q, PART), a = dot(r, AU), b = dot(r, AV), l = hypot(a, b); const down = max(step(-0.010, -0.100, q[2]), step(0.095, 0.040, q[1]));
  return [atan2(b, a) + BEND * l * l, l, atan2(q[0], -q[2] - 0.02), 0.20 - q[1], down];
}
const dome = (c, along, n, sway) => { const f = c * n + sway * sin(along * 21 + c * 2.3), i = Math.floor(f), t = f - i; const d = pow(sin(PI * t), 1.15); return d * (0.66 + 0.34 * chance(i)) + 0.15 * d * cos(t * PI * 6 + chance(i + 9) * 6); };
const relief = (q) => { const [c, l, c2, l2, down] = lockAt(q); return lerp(dome(c, l, 2.7, 0.30) * step(0.005, 0.070, l), 0.42 + 0.30 * sin(c2 * 7.5 + 3.2 * sin(l2 * 17 + c2 * 1.7)) * sin(l2 * 26 + 2.1 * sin(c2 * 3.1)) * step(-0.05, 0.07, q[1]) * step(0.215, 0.150, q[1]), down); };
function hairAt(d) {
  const s = skull(d), p = add(O, d, s), g = HAIRLINE(...p); if (g < -0.014) return [s * 0.90, 0.35, p];
  const front = step(0.045, 0.085, p[2]) * step(0.075, 0.105, p[1]); const rise = lerp(step(-0.004, 0.050, g), 1 - exp(-max(0, g + 0.001) / 0.0150), front); const t = depthAt(p) * rise, k = relief(add(p, d, t));
  return [s - 0.0045 * (1 - step(0, 0.012, g)) + t + (k - 0.42) * lerp(0.0030, 0.0090, step(0.05, 0.13, p[1])) * step(0.004, 0.045, g), lerp(0.62, 0.40 + 0.60 * clamp(k * 1.05), step(0.03, 0.09, p[1])), p];
}
// which way it is combed: over from the parting, then falling back and down
const flow = (q) => { const r = sub(q, PART), a = dot(r, AU), b = dot(r, AV), l = hypot(a, b) + 1e-6; const er = add([AU[0] * a / l, AU[1] * a / l, AU[2] * a / l], AV, b / l), ep = add([-AU[0] * b / l, -AU[1] * b / l, -AU[2] * b / l], AV, a / l); const c = unit(add(er, ep, -2 * BEND * l * l)); const k = max(step(0.000, -0.095, q[2]), step(0.095, 0.045, q[1]) * step(0.070, 0.030, q[2])); const down = unit([q[0] * 1.2 + 0.05, -0.55 - 1.2 * step(0.14, 0.02, q[1]), -0.75 * step(-0.16, -0.05, q[2]) - 0.08]); return unit([0, 1, 2].map((i) => lerp(c[i], down[i], k))); };
// a full lock lying on the mass, thick in the middle and drawn to a soft point
function lock(path, normals, width, thick, tone) {
  const n = path.length - 1, T = path.map((p, i) => unit(sub(path[min(n, i + 1)], path[max(0, i - 1)])));
  return grid(n, 12, (u, v, i) => { const N = normals[i], B = unit(cross(T[i], N)), a = v * PI * 2; const body = pow(sin(PI * pow(clamp(lerp(0.035, 0.995, u)), 0.72)), 0.72); const c = cos(a), q = sin(a); return toBody(add(add(path[i], B, c * width * body), N, (q > 0 ? q : q * 0.7) * thick * body)); }, { capA: true, capB: true, weights: rigid('head'), tones: (u, v) => tone * lerp(0.62, 1, clamp(sin(v * PI * 2) * 0.6 + 0.5)) * lerp(0.75, 1, step(0, 0.3, u)), way: (u, v, i) => T[i] });
}
function makeHair(rnd) {
  const parts = []; const ROWS = 118, COLS = 208; const memo = new Map(); const at = (i, j) => { const key = i * 1000 + (j % COLS); let m = memo.get(key); if (!m) { const u = i / ROWS, la = lerp(-1.02, PI / 2 - 0.004, u), lo = (j / COLS) * PI * 2 + PI; const d = [cos(la) * sin(lo), sin(la), cos(la) * cos(lo)]; const [r, tone, p] = hairAt(d); m = { d, r, tone, p }; memo.set(key, m); } return m; };
  const mass = grid(ROWS, COLS, (u, v, i, j) => { const m = at(i, j); return toBody(add(O, m.d, m.r)); }, { capB: true, weights: rigid('head'), tones: (u, v, i, j) => at(i, j).tone, way: (u, v, i, j) => { const m = at(i, j); return flow(add(O, m.d, m.r)); } });
  parts.push(trim(mass, (k) => { const i = Math.floor(k / COLS), j = k % COLS; if (k >= (ROWS + 1) * COLS) return true; const m = at(i, j); return HAIRLINE(...m.p) > -0.018; }));
  const outer = (d) => hairAt(d)[0];
  const lay = (q0, L, lift, w, h, { stray = 0, wave = 0, flick = 0, tone = 1 } = {}) => {
    const n = 18; let q = q0; const path = [], nor = []; for (let i = 0; i <= n; i++) { const u = i / n; let d = unit(sub(q, O)); const N = d; path.push(add(O, d, outer(d) + lift * step(0, 0.35, u) - h * 0.55 * step(0.25, 0, u) - h * 0.45 * step(0.70, 1, u) + flick * pow(max(0, u - 0.55) / 0.45, 2))); nor.push(N); let t = flow(q); t = unit(add(t, N, -dot(t, N))); const B = cross(t, N); t = unit(add(t, B, stray + wave * sin(u * 5.5 + stray * 40))); q = add(q, t, L / n); d = unit(sub(q, O)); q = add(O, d, outer(d)); }
    const N2 = path.map((p, i) => { const a = path[max(0, i - 1)], b = path[min(n, i + 1)], T = unit(sub(b, a)); return unit(add(nor[i], T, -dot(nor[i], T))); }); parts.push(lock(path, N2, w, h, tone));
  };
  const start = (psi, r0) => { const a = psi - BEND * r0 * r0; const q = add(add(PART, AU, cos(a) * r0), AV, sin(a) * r0); const d = unit(sub(q, O)); return add(O, d, outer(d)); };
  // the wave over the forehead and the top: broad locks in rows, each row starting under the one before
  for (const [r0, count, L, w] of [[0.030, 7, 0.150, 0.0150], [0.075, 9, 0.150, 0.0165], [0.125, 9, 0.130, 0.0160], [0.175, 6, 0.105, 0.0145]]) for (let i = 0; i < count; i++) { const q = start(lerp(-0.05, 2.45, (i + 0.35 + 0.3 * rnd()) / count), r0 + (rnd() - 0.5) * 0.02); if (HAIRLINE(...q) > 0.016 && q[1] > 0.085 && q[2] > -0.085) lay(q, L * lerp(0.88, 1.15, rnd()), 0.0006 + rnd() * 0.0020, w * lerp(0.82, 1.2, rnd()), 0.0062 * lerp(0.85, 1.25, rnd()), { stray: (rnd() - 0.5) * 0.10, wave: (rnd() - 0.5) * 0.16, flick: 0.002 + rnd() * 0.006, tone: lerp(0.86, 1, rnd()) }); }
  // the crown and the back of the head, falling in two rows, and a few close ones above the ears
  for (const [la0, count, L, w, h] of [[1.02, 9, 0.105, 0.0175, 0.0052], [0.62, 11, 0.105, 0.0180, 0.0050], [0.24, 11, 0.090, 0.0165, 0.0038]]) for (let i = 0; i < count; i++) { const lo = PI + lerp(-1.30, 1.30, (i + 0.5) / count) + (rnd() - 0.5) * 0.12, la = la0 + (rnd() - 0.5) * 0.16; const d = [cos(la) * sin(lo), sin(la), cos(la) * cos(lo)]; lay(add(O, d, outer(d)), L * lerp(0.85, 1.15, rnd()), 0.0002 + rnd() * 0.0010, w * lerp(0.85, 1.2, rnd()), h * lerp(0.85, 1.2, rnd()), { stray: (rnd() - 0.5) * 0.30, wave: (rnd() - 0.5) * 0.24, tone: lerp(0.80, 0.96, rnd()) }); }
  return parts;
}

// ---------------------------------------------------------------- clothes
const TORSO = curve([[0.770, 0.169, 0.108, 0.107], [0.83, 0.168, 0.112, 0.109], [0.90, 0.161, 0.111, 0.104], [0.97, 0.157, 0.110, 0.100], [1.04, 0.163, 0.113, 0.100], [1.10, 0.172, 0.117, 0.104], [1.15, 0.182, 0.115, 0.106], [1.185, 0.187, 0.107, 0.103], [1.210, 0.180, 0.095, 0.096], [1.230, 0.152, 0.083, 0.087], [1.248, 0.116, 0.074, 0.080], [1.268, 0.090, 0.069, 0.076]]);
const folds = (x, y, z) => { const a = atan2(x, z); return 0.0030 * sin(y * 58 + 2.3 * sin(a * 1.5 + 0.7)) * step(1.05, 0.93, y) * step(0.775, 0.85, y) * (0.35 + 0.65 * abs(sin(a))) + 0.0022 * sin(a * 7 + y * 31) * step(0.90, 0.78, y) + 0.0026 * sin((abs(x) * 1.2 - y) * 74) * step(0.06, 0.14, abs(x)) * step(1.00, 1.10, y) * step(1.20, 1.13, y); };
export function torsoAt(y, a, out = 0) { const [w, f, b] = TORSO(y); const c = cos(a), s = sin(a), n = 2 / 2.35; const x = (w + out) * pw(s, n), z = -0.002 + ((c > 0 ? f : b) + out) * pw(c, n); const k = folds(x, y, z), l = hypot(s, c); return [x + k * s / l, y, z + k * c / l]; }
const opening = (y) => 0.60 * max(0, y - 1.148);       // the open collar: half its width at this height
function makeShirt() {
  const parts = []; const edge = (y) => { const [w] = TORSO(y); return Math.asin(clamp(pow(clamp(opening(y) / w), 2.35 / 2), 0, 0.98)) + 0.0005; };
  const hem = (a) => 0.774 + 0.0065 * cos(a * 2);
  const EDGE = curve([[0.415, 1.176], [0.60, 1.196], [0.90, 1.2215], [1.35, 1.236], [2.05, 1.245], [PI, 1.249]]);
  const under = (p) => { const t = abs(atan2(p[0], p[2] + 0.002)), below = EDGE(max(0.415, t))[0] - p[1]; const near = step(0.44, 0.66, t) * step(0.026, -0.002, below); const pit = 0.34 * step(0.120, 0.165, abs(p[0])) * step(1.02, 1.08, p[1]) * step(1.17, 1.12, p[1]); return (1 - 0.40 * near) * (1 - pit); };
  const wall = (inn) => grid(inn < 0 ? 36 : 84, inn < 0 ? 56 : 100, (u, v) => { const a0 = 0; let y = lerp(0.774, 1.268, u); const e = edge(y) + a0, a = lerp(e, PI * 2 - e, v); y = max(y, lerp(hem(a), y, step(0, 0.06, u))); return torsoAt(y, a, inn); }, { closed: false, weights: trunk, flip: inn < 0, shade: inn < 0 ? () => 0.35 : under });
  parts.push(wall(0), wall(-0.0035));
  parts.push(grid(3, 110, (u, v) => torsoAt(hem(v * PI * 2), v * PI * 2, lerp(-0.0035, 0, u) ), { weights: trunk, flip: true }));
  // button band, laid over the front
  parts.push(grid(70, 8, (u, v) => { const y = lerp(hem(0) - 0.0005, 1.151, u), s = v * 2 - 1, x = s * 0.0135; const [w, f] = TORSO(y); const z = -0.002 + f * pow(max(0, 1 - pow(abs(x) / w, 2.35)), 1 / 2.35) + folds(x, y, 1); return [x, y, z + 0.0034 * pow(max(0, 1 - pow(abs(s), 10)), 0.5) - 0.0004]; }, { closed: false, weights: trunk }));
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const a = J[`arm${n}`], b = J[`fore${n}`], c = J[`hand${n}`], u = unit(sub(b, a)), v = unit(sub(c, b)); const at = (t) => (t < 0.240 ? add(a, u, t) : add(b, v, t - 0.240)); const R = curve([[-0.040, 0.026], [-0.012, 0.0400], [0.025, 0.0530], [0.080, 0.0565], [0.160, 0.0535], [0.220, 0.0515], [0.260, 0.0510], [0.292, 0.0505]]); const pts = [], rad = []; for (let i = 0; i <= 46; i++) { const t = lerp(-0.040, 0.292, i / 46); pts.push(at(t)); rad.push(R(t)[0]); }
    const W = limb([[`clav${n}`, add(a, u, -0.10)], [`arm${n}`, add(a, u, -0.022)], [`fore${n}`, b]], [0.030, 0.036]);
    parts.push(tube(pts, rad, 40, W, { endA: true, shape: (uu, an, i) => { const t = lerp(-0.040, 0.292, clamp((i - 3) / 46)); return [1.04, 1, (0.0026 * sin(t * 74 + 2.4 * sin(an + s) + 1.1 * cos(an * 2)) * step(0.15, 0.22, t) * step(0.292, 0.262, t) + 0.0013 * sin(t * 44 + 2.6 * cos(an)) * step(0.03, 0.07, t) * step(0.17, 0.12, t)) * (0.45 + 0.55 * step(-0.3, 0.7, cos(an - 0.6)))]; } }));
    // rolled cuff: two turns of cloth
    const cuff = []; for (let i = 0; i <= 26; i++) { const k = i / 26, turnA = k * PI * 2; cuff.push([0.2790 + 0.0170 * -cos(turnA) , 0.0515 + 0.0046 * max(-0.4, sin(turnA)) + 0.0036]); }
    parts.push(grid(26, 40, (uu, vv, i) => { const [t, r] = cuff[i]; const p = at(t), bb = unit(cross(v, [0, 0, 1])), ss = unit(cross(bb, v)), an = vv * PI * 2; const rr = r + 0.0011 * sin(an * 3 + s); return add(add(p, ss, cos(an) * rr * 1.04), bb, sin(an) * rr); }, { weights: rigid(`fore${n}`), flip: false }));
  }
  // collar: folds over at the neck and lies open on the shirt, as in his photo
  const nu = 110, nv = 12, FROM = 0.60, LIE = curve([[0.60, 0.415, 1.176], [0.78, 0.600, 1.196], [1.05, 0.900, 1.2215], [1.45, 1.350, 1.2360], [2.10, 2.050, 1.2450], [PI, PI, 1.2490]]);
  const sheet = (side) => grid(nu, nv, (u, v) => { const th = lerp(FROM, PI * 2 - FROM, u), tt = min(th, PI * 2 - th), sd = th < PI ? 1 : -1, x = sin(th), z = cos(th), f = (1 + z) / 2; const fold = [0.0870 * x, 1.295 - 0.040 * pow(f, 1.2), -0.014 + 0.0815 * z]; const [la, ly] = LIE(tt), end = torsoAt(ly, sd * la, 0.0085); const up = unit([x, 1.3, z]); let p = add(fold, sub(end, fold), v); p = add(p, up, 0.0115 * sin(PI * pow(v, 0.72))); return add(p, unit([x, 0.6, z]), side * 0.0021); }, { closed: false, weights: rigid('chest'), flip: side < 0, shade: () => (side < 0 ? 0.45 : 1) });
  parts.push(sheet(1), sheet(-1)); const outA = sheet(1), rim = []; const at = (g, i, j) => g.pos.slice((i * (nv + 1) + j) * 3, (i * (nv + 1) + j) * 3 + 3); const inA = sheet(-1); for (let i = 0; i <= nu; i++) rim.push([at(outA, i, nv), at(inA, i, nv)]); for (const i of [0, nu]) { const r = []; for (let j = 0; j <= nv; j++) r.push([at(outA, i, j), at(inA, i, j)]); parts.push(grid(nv, 2, (u, v, a, b) => add(r[a][0], sub(r[a][1], r[a][0]), b / 2), { closed: false, weights: rigid('chest'), flip: i === 0 })); } parts.push(grid(nu, 2, (u, v, a, b) => add(rim[a][0], sub(rim[a][1], rim[a][0]), b / 2), { closed: false, weights: rigid('chest'), flip: true }));
  return parts;
}
const buttonSpots = () => [1.122, 1.046, 0.970, 0.894, 0.822].map((y) => { const p = torsoAt(y, 0, 0.0038), q = torsoAt(y + 0.01, 0, 0.0038), r = torsoAt(y - 0.01, 0, 0.0038); const t = unit(sub(q, r)); return [p, unit([0, -t[2], t[1]])]; });
const makeButtons = () => buttonSpots().map(([p, n]) => { const ux = [1, 0, 0], uy = cross(n, ux); const prof = [[0, 0.0016], [0.0030, 0.0015], [0.0046, 0.0021], [0.0060, 0.0018], [0.0064, 0.0006], [0.0064, -0.001]]; return grid(5, 20, (u, v, i) => { const [r, h] = prof[i], a = v * PI * 2; return add(add(add(p, n, h), ux, cos(a) * r), uy, sin(a) * r); }, { weights: trunk, flip: true }); });
function makeTrousers() {
  const parts = []; const R = curve([[0.70, 0.085, 0.030, 0.036], [0.725, 0.125, 0.060, 0.068], [0.755, 0.148, 0.078, 0.086], [0.79, 0.154, 0.088, 0.095], [0.83, 0.152, 0.092, 0.098], [0.90, 0.142, 0.090, 0.092]]);
  parts.push(grid(16, 60, (u, v) => { const y = lerp(0.705, 0.90, u), a = v * PI * 2, [w, f, b] = R(y); return [w * pw(sin(a), 0.9), y, (cos(a) > 0 ? f : b) * pw(cos(a), 0.9)]; }, { capA: true, capB: true, weights: (p) => { const k = step(0.80, 0.70, p[1]) * step(0.02, 0.09, abs(p[0])) * 0.85; return [[ID.hips, 1 - k], [ID[p[0] > 0 ? 'legL' : 'legR'], k]]; }, shade: trouserShade }));
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const a = J[`leg${n}`], b = J[`shin${n}`], c = J[`foot${n}`]; const P = spline([add(a, [0, 1, 0], 0.03), lerp3(a, b, 0.35), lerp3(a, b, 0.7), b, lerp3(b, c, 0.4), lerp3(b, c, 0.8), [c[0], 0.082, c[2] + 0.010]], 64); const RR = curve([[0, 0.0740], [0.12, 0.0765], [0.30, 0.0710], [0.50, 0.0600], [0.62, 0.0575], [0.80, 0.0540], [1, 0.0560]]); const W = limb([['hips', [s * 0.08, 0.97, 0]], [`leg${n}`, add(a, [0, -1, 0], 0.012)], [`shin${n}`, b], [`foot${n}`, c]], [0.050, 0.045, 0.020]);
    parts.push(tube(P, P.map((p, i) => RR(i / 64)[0]), 44, W, { shape: (u, an, i) => { const t = clamp(i / 64); return [1.05, 1, 0.0034 * sin(t * 92 + 2.0 * sin(an + s * 1.3)) * step(0.80, 0.93, t) + 0.0022 * sin(t * 70 + 1.6 * sin(an)) * step(0.46, 0.53, t) * step(0.66, 0.58, t) + 0.0014 * pow(max(0, cos(an)), 24)]; }, shade: trouserShade }));
  }
  return parts;
}
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function makeShoes() {
  const upper = [], sole = [], lace = [];
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const turnY = s * 0.12, c0 = [s * 0.099, 0, 0.026]; const put = ([x, y, z]) => [c0[0] + x * cos(turnY) + z * sin(turnY), y, c0[2] - x * sin(turnY) + z * cos(turnY)]; const W = rigid(`foot${n}`);
    const S = curve([[-0.088, 0.006, 0.030], [-0.082, 0.026, 0.060], [-0.066, 0.0375, 0.086], [-0.040, 0.0400, 0.096], [-0.010, 0.0405, 0.092], [0.020, 0.0430, 0.076], [0.050, 0.0460, 0.062], [0.080, 0.0470, 0.053], [0.104, 0.0430, 0.046], [0.122, 0.0320, 0.038], [0.132, 0.0180, 0.030], [0.137, 0.0040, 0.020]]);
    upper.push(grid(60, 30, (u, v) => { const z = lerp(-0.088, 0.137, 0.5 - 0.5 * cos(PI * u)), [w, h] = S(z), a = v * PI * 2; const c = cos(a), q = sin(a); const y = 0.020 + (q > 0 ? h - 0.020 : 0.012) * pw(q, 0.82), x = (w + s * 0.004 * step(-0.02, 0.10, z) * 0) * pw(c, 0.86) * (1 - 0.10 * step(0.4, 1, q)) + s * 0.004 * step(0.02, 0.11, z) * -1; const seam = 0.0010 * (1 - step(0, 0.0022, abs(z - 0.083 + 0.02 * q))); return put([x * (1 - seam * 20), y, z]); }, { capA: true, capB: true, weights: W, flip: true }));
    const O = (a) => { const z = cos(a), x = sin(a); const zz = 0.0245 + 0.1185 * pw(z, 0.95), w = 0.0500 * (1 - 0.13 * step(0.1, -0.5, z)) * (1 - 0.16 * bell(zz + 0.012, 0.034)); return [w * pw(x, 0.72) - s * 0.004 * step(0.02, 0.11, zz), zz]; }; const prof = [[0.90, 0.0010], [0.985, 0.0020], [1.0, 0.0065], [1.0, 0.0180], [0.985, 0.0235], [0.93, 0.0250]];
    sole.push(grid(5, 60, (u, v, i) => { const [k, y] = prof[i], [x, z] = O(v * PI * 2); return put([x * k, y + 0.004 * step(0.10, 0.14, z), 0.0245 + (z - 0.0245) * lerp(k, 1, 0.55)]); }, { capA: true, capB: true, weights: W, flip: false }));
    for (let k = 0; k < 5; k++) { const z = -0.004 + k * 0.0165, [, h] = S(z); const pts = []; for (let i = 0; i <= 8; i++) { const x = lerp(-0.021, 0.021, i / 8); pts.push(put([x, h + 0.0014 - 9 * x * x * 0.9, z + 0.0018 * (k % 2 ? 1 : -1) * (x / 0.02)])); } lace.push(tube(pts, pts.map(() => 0.0030), 8, W, { endA: true, endB: true, side: [0, 1, 0] })); }
  }
  return { upper, sole, lace };
}

// ---------------------------------------------------------------- arms and hands
function makeHand(s, n) {
  const parts = []; const el = J[`fore${n}`], wr = J[`hand${n}`], u = unit(sub(wr, el)); const ax = unit(sub(J[`mi1${n}`], wr)), Z = [0, 0, 1]; let pn = unit(cross(ax, Z)); if (s > 0) pn = [-pn[0], -pn[1], -pn[2]]; const W = limb([[`fore${n}`, el], [`hand${n}`, wr]], [0.020]);
  const arm = []; const RA = curve([[0, 0.0400], [0.22, 0.0405], [0.55, 0.0350], [0.80, 0.0282], [0.93, 0.0252], [1, 0.0225]]); for (let i = 0; i <= 22; i++) arm.push(i < 20 ? add(el, u, 0.216 * i / 20) : add(wr, ax, 0.009 * (i - 20))); parts.push(tube(arm, arm.map((p, i) => RA(i / 22)[0]), 28, W, { shape: (t) => [1.05, lerp(1, 0.84, step(0.55, 0.92, t)), 0] }));
  // palm: wide and flat, with a cushion under the thumb
  const S = curve([[-0.016, 0.0215, 0.0175], [0.002, 0.0255, 0.0200], [0.030, 0.0350, 0.0195], [0.055, 0.0400, 0.0180], [0.078, 0.0405, 0.0160], [0.092, 0.0375, 0.0130], [0.099, 0.0300, 0.0085]]);
  parts.push(grid(26, 30, (t, v) => { const d = lerp(-0.016, 0.099, t), [w, h] = S(d), a = v * PI * 2; const c = pw(cos(a), 0.80), q = pw(sin(a), 0.88); const pad = 0.0095 * bell(d - 0.034, 0.024) * bell(c * w - 0.024, 0.017) * (q > 0 ? 1 : 0.15) + 0.0045 * bell(d - 0.040, 0.030) * bell(c * w + 0.024, 0.014) * (q > 0 ? 1 : 0); return add(add(add(wr, ax, d - 0.10 * abs(c) * 0.10 * step(0.07, 0.099, d)), Z, c * w), pn, q * h + pad); }, { capA: true, capB: true, weights: W, flip: s < 0 }));
  const finger = (k, r0, r1, back) => { const a = J[`${k}1${n}`], b = J[`${k}2${n}`], c = J[`_${k}3${n}`]; const start = add(a, sub(a, b), back); const P = []; for (let i = 0; i <= 7; i++) P.push(lerp3(start, b, i / 7)); for (let i = 1; i <= 7; i++) P.push(lerp3(b, c, i / 7)); const ab = unit(sub(b, a)), bc = unit(sub(c, b)); parts.push(tube(P, P.map((p, i) => lerp(r0, r1, i / 14) * (1 + 0.035 * bell(i - 7, 1.2) - 0.02 * bell(i - 11, 1.5))), 16, (p) => { const on = k === 'th' ? 1 : step(-0.012, 0.010, dot(sub(p, a), ab)), two = step(-0.007, 0.007, dot(sub(p, b), bc)); return [[ID[`hand${n}`], 1 - on], [ID[`${k}1${n}`], on * (1 - two)], [ID[`${k}2${n}`], on * two]]; }, { endA: true, endB: true, side: pn, shape: () => [0.94, 1.03, 0] })); };
  finger('in', 0.0112, 0.0092, 0.62); finger('mi', 0.0116, 0.0095, 0.60); finger('ri', 0.0112, 0.0091, 0.62); finger('pi', 0.0100, 0.0080, 0.70); finger('th', 0.0150, 0.0112, 0.45); return parts;
}
function makeWatch() {
  const wr = J.handL, el = J.foreL, u = unit(sub(wr, el)), c = add(wr, u, -0.030), B = unit(cross(u, [0, 0, 1])), S = unit(cross(B, u)); const back = B[0] * 1 + B[1] * 0.3 > 0 ? B : [-B[0], -B[1], -B[2]]; const W = rigid('foreL');
  const strap = grid(8, 40, (t, v, i) => { const prof = [[-0.0085, 0.0278], [-0.0085, 0.0312], [-0.005, 0.0322], [0, 0.0324], [0.005, 0.0322], [0.0085, 0.0312], [0.0085, 0.0278], [0, 0.0276], [-0.0085, 0.0278]][i]; const a = v * PI * 2; return add(add(add(c, u, prof[0]), S, cos(a) * prof[1] * 1.05), B, sin(a) * prof[1] * 0.93); }, { weights: W });
  const f = add(c, back, 0.0305), side = unit(cross(back, u)); const face = grid(6, 40, (t, v, i) => { const prof = [[0, 0.0052], [0.72, 0.0052], [0.92, 0.0046], [1, 0.0028], [1, -0.003], [0.9, -0.005], [0, -0.005]][i]; const a = v * PI * 2; return add(add(add(f, u, pw(cos(a), 0.42) * 0.0165 * prof[0]), side, pw(sin(a), 0.42) * 0.0145 * prof[0]), back, prof[1]); }, { weights: W }); return { strap: [strap], face: [face] };
}

// everything, by material
export function makeBody() {
  const rnd = randomiser(21); const shoes = makeShoes(), watch = makeWatch();
  return { face: [makeHead()], skin: [makeEar(1), makeEar(-1), makeNeck(), ...makeHand(1, 'L'), ...makeHand(-1, 'R')], hair: makeHair(rnd), shirt: makeShirt(), button: makeButtons(), trousers: makeTrousers(), shoe: shoes.upper, sole: shoes.sole, lace: shoes.lace, strap: watch.strap, glass: watch.face };
}
export const eyeDepth = () => { let best = 9, z = 0; for (let i = 0; i < 400; i++) { const p = headAt(EYE.y, (i / 400) * 1.2); if (abs(p[0] - EYE.x) < best) { best = abs(p[0] - EYE.x); z = p[2]; } } return z; };
