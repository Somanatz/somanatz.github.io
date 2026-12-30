// How the presenter behaves: breathing, weight, walking, looking, gestures, talking. Turns intentions into poses for rig.js.
// Nothing here touches the page, so every move can be tested on its own.

import { REST, HAND, mix, clamp, lerp, ease } from './rig.js';
import { createSteps } from './steps.js';

const { sin, PI, max, min, abs } = Math;
const hand = (o) => ({ ...HAND, ...o });
const OPEN = [0.10, 0.12, 0.16, 0.20, 0.10], FLAT = [0, 0.02, 0.04, 0.06, 0.05], POINT = [0.02, 1, 1, 1, 0.75], FIST = [1, 1, 1, 1, 0.85], EASY = [0.28, 0.34, 0.40, 0.46, 0.28];
const wob = (t, a, b, c) => sin(t * a) * 0.5 + sin(t * b + 1.7) * 0.3 + sin(t * c + 4.1) * 0.2;

// Every gesture: secs = how long it takes, then a function of time (seconds) that returns the parts it moves.
// R is his right hand (on the viewer's left), L his left. Anything not mentioned carries on as it was.
export const GESTURES = {
  wave: { secs: 2.3, play: (t) => ({ R: hand({ at: [0.215 + 0.034 * sin(t * 9.4), 0.100, 0.165], out: 0.5, drop: 0.8, roll: -0.42, side: 0.30 * sin(t * 9.4 + 0.5), bend: -0.06, curl: FLAT, spread: 1 }), chest: [0, 0, 0.05], head: [0.02, -0.04, 0.10], brow: [0.7, 0.7, 0, 0], mouth: [0, 0, 0, 0.95] }) },
  hello: { secs: 1.5, play: (t) => ({ R: hand({ at: [0.165, 0.040, 0.200], out: 0.35, drop: 0.95, roll: -0.75, side: 0.20 * sin(t * 10), bend: -0.06, curl: FLAT, spread: 0.8 }), head: [0, 0.05, 0.06], brow: [0.6, 0.6, 0, 0], mouth: [0, 0, 0, 0.8] }) },
  explain: { secs: 2.2, play: (t) => { const k = 0.030 * sin(t * 3.4); return { L: hand({ at: [0.075 + k, -0.205 + k * 0.6, 0.285], out: 0.35, roll: -1.12, curl: OPEN, spread: 0.6 }), R: hand({ at: [0.070 + k, -0.215 - k * 0.5, 0.275], out: 0.35, roll: -1.05, curl: OPEN, spread: 0.6 }) }; } },
  offerL: { secs: 2.0, play: (t) => ({ L: hand({ at: [0.165 + 0.02 * sin(t * 3), -0.150, 0.285], out: 0.45, roll: -1.25, curl: OPEN, spread: 0.7 }), chest: [0.10, 0, 0], head: [0.10, 0, -0.03] }) },
  offerR: { secs: 2.0, play: (t) => ({ R: hand({ at: [0.165 + 0.02 * sin(t * 3), -0.150, 0.285], out: 0.45, roll: -1.25, curl: OPEN, spread: 0.7 }), chest: [-0.10, 0, 0], head: [-0.10, 0, 0.03] }) },
  beatR: { secs: 1.1, play: (t) => ({ R: hand({ at: [0.050, -0.165 - 0.045 * sin(t * 8.2), 0.280], out: 0.3, roll: -0.25, curl: [0.25, 0.30, 0.36, 0.42, 0.2] }) }) },
  beatL: { secs: 1.1, play: (t) => ({ L: hand({ at: [0.050, -0.165 - 0.045 * sin(t * 8.2), 0.280], out: 0.3, roll: -0.25, curl: [0.25, 0.30, 0.36, 0.42, 0.2] }) }) },
  pointR: { secs: 2.0, play: (t) => ({ R: hand({ at: [0.335 + 0.012 * sin(t * 7), 0.035, 0.215], out: 0.75, roll: 1.10, curl: POINT }), chest: [-0.16, 0, 0], head: [-0.30, -0.03, 0.02], gaze: [-0.35, 0.05] }) },
  pointL: { secs: 2.0, play: (t) => ({ L: hand({ at: [0.335 + 0.012 * sin(t * 7), 0.035, 0.215], out: 0.75, roll: 1.10, curl: POINT }), chest: [0.16, 0, 0], head: [0.30, -0.03, -0.02], gaze: [0.35, 0.05] }) },
  pointUpR: { secs: 2.0, play: (t) => ({ R: hand({ at: [0.230, 0.240 + 0.010 * sin(t * 6), 0.200], out: 0.8, roll: 0.70, curl: POINT }), chest: [-0.10, -0.04, 0], head: [-0.22, -0.20, 0.03], gaze: [-0.22, 0.28] }) },
  pointUpL: { secs: 2.0, play: (t) => ({ L: hand({ at: [0.230, 0.240 + 0.010 * sin(t * 6), 0.200], out: 0.8, roll: 0.70, curl: POINT }), chest: [0.10, -0.04, 0], head: [0.22, -0.20, -0.03], gaze: [0.22, 0.28] }) },
  tell: { secs: 1.7, play: (t) => ({ R: hand({ at: [0.095, 0.015 + 0.018 * sin(t * 6), 0.225], out: 0.25, drop: 1, roll: -0.95, curl: POINT }), head: [0, 0.03, 0.04], brow: [0.6, 0.6, 0, 0] }) },
  one: { secs: 1.2, play: () => ({ R: hand({ at: [0.110, 0.030, 0.220], out: 0.25, drop: 1, roll: -1.20, curl: [0, 1, 1, 1, 0.9], spread: 0.4 }) }) },
  two: { secs: 1.2, play: () => ({ R: hand({ at: [0.110, 0.030, 0.220], out: 0.25, drop: 1, roll: -1.20, curl: [0, 0, 1, 1, 0.9], spread: 1 }) }) },
  three: { secs: 1.2, play: () => ({ R: hand({ at: [0.110, 0.030, 0.220], out: 0.25, drop: 1, roll: -1.20, curl: [0, 0, 0, 1, 0.9], spread: 1 }) }) },
  four: { secs: 1.2, play: () => ({ R: hand({ at: [0.110, 0.030, 0.220], out: 0.25, drop: 1, roll: -1.20, curl: [0, 0, 0, 0, 0.9], spread: 1 }) }) },
  heart: { secs: 1.9, play: () => ({ R: hand({ at: [-0.105, -0.115, 0.165], out: 0.55, roll: 0.35, bend: 0.35, curl: [0.10, 0.12, 0.14, 0.18, 0.1], spread: 0.3 }), head: [0, 0.06, 0.06], mouth: [0, 0, 0, 0.7] }) },
  think: { secs: 2.4, play: (t) => ({ R: hand({ at: [-0.075, 0.050 + 0.006 * sin(t * 4), 0.205], out: 0.15, roll: -0.75, bend: 0.75, curl: [0.45, 0.85, 0.9, 0.95, 0.15] }), L: hand({ at: [-0.075, -0.215, 0.185], out: 0.2, roll: 1.2, curl: EASY }), head: [0.10, 0.05, -0.07], gaze: [0.22, 0.22], brow: [0.5, 0.1, 0, 0] }) },
  shrug: { secs: 1.6, play: () => ({ L: hand({ at: [0.170, -0.165, 0.215], out: 0.5, roll: -1.45, curl: OPEN, spread: 0.8 }), R: hand({ at: [0.170, -0.165, 0.215], out: 0.5, roll: -1.45, curl: OPEN, spread: 0.8 }), shrug: [1, 1], head: [0, 0, 0.13], brow: [0.8, 0.8, 0, 0], mouth: [0, 0, 0, 0.1] }) },
  rain: { secs: 2.8, play: (t) => ({ L: hand({ at: [0.150, -0.080, 0.310], out: 0.4, roll: -1.50, curl: FLAT, spread: 0.6 }), chest: [0.06, -0.05, 0], head: [0.12, -0.30, -0.04], gaze: [0.05, 0.30], brow: [0.6, 0.6, 0, 0], mouth: [0, 0, 0, 0.7] }) },
  cross: { secs: 1.5, play: (t) => { const k = clamp((t - 0.35) / 0.40); return { R: hand({ at: [0.210 - 0.270 * ease(k), 0.080 - 0.085 * ease(k), 0.275], out: 0.6, roll: 0.55, curl: POINT }), head: [-0.12 + 0.18 * k, 0, 0.04], brow: [-0.2, 0.4, 0, 0] }; } },
  stay: { secs: 3.0, play: () => ({ L: HAND, R: HAND, head: [0, -0.02, 0], brow: [0.35, 0.35, 0, 0], mouth: [0, 0, 0, 0.15] }) },
  small: { secs: 1.8, play: (t) => ({ R: hand({ at: [0.085, -0.010, 0.235], out: 0.25, drop: 1, roll: -0.80, curl: [0.62, 0.95, 1, 1, 0.55 + 0.05 * sin(t * 6)] }), head: [-0.06, 0.05, 0.07], gaze: [-0.12, -0.06], brow: [0.1, 0.6, 0, 0] }) },
  wide: { secs: 1.8, play: (t) => { const k = ease(t / 0.7); return { L: hand({ at: [0.080 + 0.190 * k, -0.045, 0.260], out: 0.6, roll: -0.35, curl: OPEN, spread: 1 }), R: hand({ at: [0.080 + 0.190 * k, -0.045, 0.260], out: 0.6, roll: -0.35, curl: OPEN, spread: 1 }), brow: [0.6, 0.6, 0, 0] }; } },
  narrow: { secs: 1.6, play: (t) => { const k = ease(t / 0.6); return { L: hand({ at: [0.140 - 0.165 * k, -0.050, 0.270], out: 0.4, roll: -0.10, curl: FLAT }), R: hand({ at: [0.140 - 0.165 * k, -0.050, 0.270], out: 0.4, roll: -0.10, curl: FLAT }), brow: [-0.3, -0.3, 0.2, 0.2] }; } },
  thumb: { secs: 1.6, play: () => ({ R: hand({ at: [0.070, -0.120, 0.295], out: 0.30, roll: 0.00, curl: [1, 1, 1, 1, -0.35] }), head: [0, 0.03, 0.06], mouth: [0, 0, 0, 1], brow: [0.6, 0.6, 0, 0] }) },
  call: { secs: 1.9, play: () => ({ L: hand({ at: [0.045, 0.150, 0.110], out: 0.9, drop: 0.5, roll: 0.25, bend: 0.25, curl: [1, 1, 1, 0, -0.2] }), head: [0.03, 0.02, -0.12], mouth: [0, 0, 0, 0.9], brow: [0.6, 0.6, 0, 0] }) },
  back: { secs: 1.8, play: (t) => ({ R: hand({ at: [0.100, 0.120, 0.050 - 0.060 * abs(sin(t * 4.2))], out: 1.1, roll: 0.10, bend: -0.2, curl: [0.7, 0.8, 0.85, 0.9, -0.3] }), head: [-0.12, -0.03, 0.05], gaze: [-0.25, 0.05] }) },
  bow: { secs: 1.8, play: (t) => { const k = sin(clamp(t / 1.7) * PI); return { bend: [0, 0.42 * k, 0], chest: [0, 0.22 * k, 0], head: [0, 0.28 * k, 0], hips: [0, -0.01 * k, -0.07 * k], R: hand({ at: [-0.120, -0.200, 0.150], out: 0.5, roll: 0.6, curl: OPEN }), L: hand({ at: [0.190, -0.330, -0.060], out: 0.4, roll: 0.4, curl: EASY }), mouth: [0, 0, 0, 0.8], lids: [lerp(1, 0.35, k), lerp(1, 0.35, k)] }; } },
  pointDown: { secs: 2.2, play: (t) => ({ R: hand({ at: [0.110 + 0.010 * sin(t * 7), -0.330 + 0.014 * sin(t * 7), 0.225], out: 0.5, roll: 0.9, curl: POINT }), head: [-0.08, 0.20, 0.04], gaze: [-0.08, -0.30], chest: [-0.05, 0.05, 0], brow: [0.6, 0.6, 0, 0] }) },
  namaste: { secs: 2.3, play: (t) => { const k = ease(t / 0.55); const both = (s) => hand({ at: [lerp(-0.02, -0.166, k), -0.060, 0.215], out: 0.55, drop: 0.55, roll: 0.62, bend: 0.10 * s * 0, curl: [0, 0, 0, 0, 0.05], spread: 0 }); return { L: both(1), R: both(-1), head: [0, 0.20 * k, 0], bend: [0, 0.07 * k, 0], mouth: [0, 0, 0, 1], lids: [lerp(1, 0.45, k), lerp(1, 0.45, k)] }; } },
  nod: { secs: 0.9, play: (t) => ({ head: [0, 0.16 * abs(sin(t * 7)), 0] }) },
  play: { secs: 2.4, play: (t) => ({ L: hand({ at: [0.310 + 0.016 * sin(t * 8), -0.070, 0.225], out: 0.6, roll: 0.95, curl: POINT }), chest: [0.14, 0, 0], head: [0.20, 0.06, -0.05], gaze: [0.34, -0.12], brow: [0.7, 0.7, 0, 0], mouth: [0, 0, 0, 0.95] }) },
};

// flat list of the controls that move with a spring, and how quick each one is
const LINES = [['hips', 3, 5], ['hipTurn', 3, 5], ['bend', 3, 6], ['chest', 3, 7], ['neck', 3, 9], ['head', 3, 9.5], ['shrug', 2, 8], ['brow', 4, 15]];
const ARM = [['at', 3, 10.5], ['out', 1, 9], ['drop', 1, 9], ['roll', 1, 10], ['bend', 1, 12], ['side', 1, 16], ['curl', 5, 14], ['spread', 1, 12]];

export function createActor({ random = Math.random } = {}) {
  let now = 0; const memory = new Map();
  const spring = (key, goal, w, dt) => { let m = memory.get(key); if (!m) { m = { x: goal, v: 0 }; memory.set(key, m); return goal; } const f = 1 + 2 * dt * w, oo = w * w, hoo = dt * oo, hhoo = dt * hoo, det = 1 / (f + hhoo); const x = (f * m.x + dt * m.v + hhoo * goal) * det; m.v = (m.v + hoo * (goal - m.x)) * det; m.x = x; return x; };
  const soft = (key, goal, w, dt) => (Array.isArray(goal) ? goal.map((g, i) => spring(`${key}${i}`, g, w, dt)) : spring(key, goal, w, dt));

  const acts = [];                                   // gestures under way
  let blinkAt = 1.2; let glance = [0, 0]; let glanceAt = 0; let lean = 1; let leanAt = 3; const steps = createSteps(); let going = 0; let face = 0; let x = 0; let hop = 0; let vy = 0; let yy = 0; let winkAt = -9;
  const feel = { smile: 0.85, brow: 0.22 };

  return {
    get x() { return x; }, set x(v) { x = v; steps.land(v, face); }, feel, acts, steps,
    get busy() { return acts.length > 0; },
    act(name, { at = 0, secs, power = 1 } = {}) { const g = GESTURES[name]; if (!g) throw new Error(`no gesture called ${name}`); acts.push({ g, t: -at, secs: secs ?? g.secs, power }); },
    still() { acts.length = 0; },
    blink() { blinkAt = now; },
    // walk: metres a second along the page (+ to the viewer's right). look: [yaw, pitch] he wants to face, radians. talk: { mouth, loud, stress } or null
    update(dt, { walk = 0, face: facing = 0, look = null, talk = null, calm = false } = {}) {
      now += dt; const t = now; const speed = abs(going);
      going = spring('going', walk, 5.5, dt); x += going * dt; const moving = clamp(speed / 0.55);
      const want = moving > 0.12 && abs(walk) > 0.05 ? Math.sign(going) * lerp(0.95, 1.30, clamp(speed / 0.5)) : facing; face = spring('face', want, 7, dt); const gait = steps.update(dt, { x, v: going, yaw: face, to: facing, wants: walk });

      // ---- standing: breath, weight from one leg to the other
      const breath = sin(t * 1.75); if (t > leanAt) { lean = -lean * (0.7 + random() * 0.6); lean = clamp(lean, -1.2, 1.2); leanAt = t + 4.5 + random() * 5; }
      const w = (1 - moving) * (calm ? 0.4 : 1); const stand = { hips: [lean * 0.020 * w + wob(t, 0.5, 1.1, 1.9) * 0.004 * w, -0.004 * abs(lean) * w - 0.0025 * breath, 0], hipTurn: [lean * 0.05 * w, 0, -lean * 0.030 * w], bend: [-lean * 0.02 * w, 0.012, lean * 0.040 * w], chest: [wob(t, 0.37, 0.83, 1.3) * 0.030 * w, -0.012 + 0.008 * breath, lean * 0.012 * w] };
      const hang = (s) => hand({ at: [0.052 + 0.006 * wob(t + s * 9, 0.7, 1.3, 2.1), -0.417 - 0.003 * breath, 0.045 + 0.012 * wob(t + s * 5, 0.5, 1.2, 1.7)], curl: EASY.map((c, i) => c + 0.05 * wob(t + i + s * 3, 0.6, 1.1, 1.9)) });
      let pose = { ...REST, ...stand, breath, L: hang(1), R: hang(2), head: [wob(t, 0.41, 0.97, 1.6) * 0.045, wob(t + 7, 0.53, 1.13, 1.9) * 0.022, wob(t + 3, 0.33, 0.71, 1.4) * 0.035 - lean * 0.02 * w], brow: [feel.brow, feel.brow, 0, 0], mouth: [0, 0, 0, feel.smile] };

      // ---- talking: small nods and hands that keep time, before any big gesture
      if (talk) { const e = talk.stress ?? 0, l = talk.loud ?? 0; pose.head = [pose.head[0] + 0.05 * wob(t, 1.3, 2.7, 4.3) * l, pose.head[1] + 0.085 * e - 0.02 * l, pose.head[2] + 0.04 * wob(t + 2, 1.1, 2.3, 3.7) * l]; pose.brow = [feel.brow + 0.55 * e, feel.brow + 0.48 * e, 0, 0]; pose.chest = [pose.chest[0], pose.chest[1] + 0.02 * e, pose.chest[2]]; }

      // ---- gestures, each easing in and out over what is underneath
      for (let i = acts.length - 1; i >= 0; i--) { acts[i].t += dt; if (acts[i].t > acts[i].secs + 0.05) acts.splice(i, 1); }
      const free = { L: 1, R: 1 };
      for (const a of acts) { if (a.t < 0) continue; const k = ease(a.t / 0.30) * ease((a.secs - a.t) / 0.42) * a.power; if (k <= 0) continue; const p = a.g.play(a.t); for (const s of ['L', 'R']) if (p[s]) free[s] = min(free[s], 1 - k); for (const key in p) pose[key] = key === 'mouth' ? pose.mouth.map((v, i) => (i === 3 ? lerp(v, p.mouth[3], k) : v)) : key === 'head' || key === 'chest' ? pose[key].map((v, i) => v + p[key][i] * k) : mix(pose[key], p[key], k); }

      // ---- springs give everything weight; hands overlap the body
      for (const [key, , sp] of LINES) pose[key] = soft(key, pose[key], sp, dt);
      for (const s of ['L', 'R']) { const h = {}; for (const [key, , sp] of ARM) h[key] = soft(s + key, pose[s][key], sp, dt); pose[s] = h; }

      // ---- the walk itself keeps exact time, so it goes on top: hips, shoulders against hips, arms against legs
      pose.footL = gait.L; pose.footR = gait.R; for (const key of ['hips', 'hipTurn', 'bend', 'chest']) pose[key] = pose[key].map((v, i) => v + gait[key][i]); pose.hips[1] = min(pose.hips[1], gait.reach);
      for (const [s, way] of [['L', -1], ['R', 1]]) { const h = pose[s], k = free[s] * gait.k, w = way * gait.swing; pose[s] = { ...h, at: [h.at[0] + (0.012 - 0.05 * max(0, w)) * k, h.at[1] + (0.006 + gait.fold + 0.12 * max(0, w)) * k, h.at[2] + (w - 0.012) * k], roll: h.roll - (0.35 + 4.0 * max(0, w)) * k, bend: h.bend + 0.10 * k }; }

      // ---- eyes go first, the head follows, now and then a glance away
      const to = look ?? [0, 0]; if (t > glanceAt) { const away = random() < (talk ? 0.45 : 0.30); glance = away ? [(random() - 0.5) * 0.42, (random() - 0.6) * 0.20] : [(random() - 0.5) * 0.05, (random() - 0.5) * 0.03]; glanceAt = t + (away ? 0.5 + random() * 0.7 : 1.4 + random() * 2.4); if (abs(glance[0]) > 0.12 && random() < 0.6) blinkAt = t; }
      const body = face + pose.chest[0] + pose.bend[0] + pose.hipTurn[0]; const wantYaw = clamp(to[0] - body, -1.05, 1.05), wantPitch = clamp(-to[1], -0.5, 0.5); const hy = spring('hy', wantYaw * 0.78, 7.5, dt), hp = spring('hp', wantPitch * 0.62, 7.5, dt);
      const own = pose.gaze; pose.neck = [hy * 0.38, hp * 0.35, 0]; pose.head = [pose.head[0] + hy * 0.62, pose.head[1] + hp * 0.65, pose.head[2] - hy * 0.05];
      pose.gaze = [spring('gx', clamp(wantYaw - hy + glance[0] + own[0], -0.55, 0.55), 34, dt), spring('gy', clamp(-(wantPitch - hp) + glance[1] + own[1], -0.38, 0.38), 34, dt)];
      if (t > blinkAt + 0.26) blinkAt = t + 1.6 + random() * 3.6; const b = t - blinkAt; const lid = b < 0 ? 1 : b < 0.07 ? 1 - b / 0.07 : b < 0.10 ? 0 : clamp((b - 0.10) / 0.13); const heavy = 1 - 0.22 * max(0, pose.gaze[1] < 0 ? -pose.gaze[1] / 0.38 : 0) + 0.10 * max(0, pose.gaze[1] / 0.38); pose.lids = pose.lids.map((v) => min(v, 1.12) * lid * heavy + 0.05 * clamp(pose.brow[0]) * lid);
      const wk = t - winkAt; if (wk < 0.62) { const shut = ease(wk / 0.10) * ease((0.62 - wk) / 0.16); pose.lids[1] *= 1 - shut; pose.brow[1] -= 0.55 * shut; pose.mouth = pose.mouth.map((v, i) => (i === 3 ? v + 0.25 * shut : v)); }

      // ---- mouth: the shapes come with the voice, the smile stays underneath
      const m = talk?.mouth ?? [0, 0, 0]; pose.mouth = [spring('m0', m[0], 38, dt), spring('m1', m[1], 30, dt), spring('m2', m[2] ?? 0, 30, dt), spring('m3', pose.mouth[3] * (talk ? 0.72 : 1), 8, dt)];

      // ---- a small hop, when something delights him
      if (hop) { vy = hop; hop = 0; } if (vy || yy > 0) { yy += vy * dt; vy -= 7.5 * dt; if (yy <= 0) { yy = 0; vy = 0; } }
      pose.at = [x, yy, 0]; pose.yaw = face; pose.x = x; return pose;
    },
    hop(v = 1.3) { if (!yy) hop = v; },
    wink() { winkAt = now; },
  };
}
