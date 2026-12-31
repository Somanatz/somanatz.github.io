// AI Finance: a year of payments as a city on a wet night.
// One tower per payment. Street = kind of spending, height = amount, distance = date, blue = budget over half gone.

import { FULL, FOCUS, openGL, program, compiled, attr, sizer, perspective, lookAt, mul, lens, project, handheld, filmFinish, lite } from '../core/gl.js';
import { titleProgram, createTitle } from '../core/title.js';
import { lerp, smooth, clamp } from '../core/scroll.js';

const DAY = 0.62;                 // world units per day
const LONG = 365 * DAY;
const MONTHS = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366];
const FOV = 1.02;

const SKY = `
uniform float uFlash;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
vec3 sky(vec3 d) {
  float up = max(d.y, 0.);
  vec3 c = mix(vec3(.030, .026, .040), vec3(.0032, .0056, .015), smoothstep(0., .34, up));
  c += vec3(.135, .062, .026) * exp(-up * 13.) * (.42 + .58 * smoothstep(-.2, -1., d.z));
  float cloud = n2(d.xz / max(.16, d.y + .14) * 1.3) * .6 + n2(d.xz / max(.16, d.y + .14) * 3.1) * .4;
  c += vec3(.020, .018, .026) * smoothstep(.35, .9, cloud) * smoothstep(.02, .30, up);
  c += vec3(.34, .42, .72) * uFlash * (.25 + 1.5 * smoothstep(.35, .95, cloud)) * smoothstep(-.02, .25, up + .06);
  return c;
}`;

const TOWER_VS = `#version 300 es
in vec3 aPos, aNor; in vec4 iA, iB;
uniform mat4 uVP; uniform float uDay, uFlip, uChart;
out vec3 vW, vN; out vec2 vUV; flat out vec4 vI; out float vH;
void main() {
  float g = clamp((uDay - iB.y) / 26., 0., 1.);
  g = 1. - pow(1. - g, 3.);
  float h = iB.x * g * (1. + uChart * 2.3);
  vec3 p = vec3(iA.x + aPos.x * iA.z, aPos.y * h, iA.y + aPos.z * iA.w);
  vUV = abs(aNor.x) > .5 ? vec2(aPos.z * iA.w + 9., aPos.y * h) : vec2(aPos.x * iA.z + 9., aPos.y * h);
  vW = p; vN = aNor; vI = iB; vH = h;
  gl_Position = uVP * vec4(p.x, p.y * uFlip, p.z, 1.);
  if (g <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`;
const TOWER_FS = `#version 300 es
precision highp float;
in vec3 vW, vN; in vec2 vUV; flat in vec4 vI; in float vH;
uniform vec3 uEye; uniform float uFog, uTime, uChart;
out vec4 o;
${SKY}
${FOCUS}
void main() {
  float flag = vI.z, seed = vI.w;
  vec3 warm = mix(vec3(1., .40, .11), vec3(1., .72, .40), hash(vec2(seed, 3.)));
  vec3 blue = vec3(.012, .085, 1.);
  vec3 tint = mix(warm, blue, flag);
  float roof = step(.5, vN.y);
  vec2 cell = vUV / vec2(.155, .215);
  vec2 id = floor(cell), f = fract(cell);
  float rnd = hash(id + seed * 71.);
  float on = step(.50 - flag * .16, rnd);
  on *= 1. - step(.985, hash(id + floor(uTime * .35 + seed * 9.) * 3.7));      // now and then someone switches off a light
  float pane = smoothstep(.12, .20, f.x) * smoothstep(.90, .82, f.x) * smoothstep(.20, .28, f.y) * smoothstep(.86, .78, f.y);
  float px = max(fwidth(cell.x), fwidth(cell.y));
  float near = smoothstep(1.1, .30, px);
  float glow = mix(.165 + flag * .06, pane * on * (.25 + 1.0 * hash(id * 1.7 + seed)), near);
  float side = abs(vN.x) > .5 ? 1. : .55;
  vec3 c = vec3(.0085, .010, .017) * (1. + side);
  c += mix(tint, vec3(1., .93, .82), .22 * rnd * (1. - flag)) * glow * (1.8 + flag * 1.6) * side * (1. - roof);
  c += tint * smoothstep(.16, .0, vH - vW.y) * (1. - roof) * (.10 + flag * 1.15);
  c += tint * roof * (.020 + flag * .30);
  c += vec3(.26, .32, .52) * uFlash * (roof * .9 + (1. - roof) * side * .30);    // the storm lights every edge at once
  vec3 plain = mix(vec3(.90, .50, .20), vec3(.015, .11, 1.), flag) * (.30 + .55 * roof + .22 * step(.5, vN.x)) * (1. + flag * .7);
  c = mix(c, plain, uChart);
  float d = length(vW - uEye);
  float fog = 1. - exp(-pow(d * uFog, 1.45));
  vec3 dir = normalize(vW - uEye);
  vec3 air = sky(vec3(dir.x, max(dir.y, .015), dir.z));
  c = mix(c, air + vec3(.030, .017, .012) * exp(-vW.y * .55), fog);
  c += vec3(.018, .014, .016) * exp(-vW.y * .9) * smoothstep(2., 22., d) * (1. - uChart);  // spray hanging over the street
  o = vec4(c, coc(d));
}`;

const GROUND_VS = `#version 300 es
uniform mat4 uVP; uniform vec3 uEye; out vec3 vW;
void main() { vec2 q = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); vW = vec3(q.x * 1400., 0., q.y * 1400. + uEye.z); gl_Position = uVP * vec4(vW, 1.); }`;
const GROUND_FS = `#version 300 es
precision highp float;
in vec3 vW; uniform sampler2D uMirror; uniform vec2 uRes; uniform vec3 uEye; uniform float uFog, uTime, uChart, uRain, uMonths[13]; out vec4 o;
${SKY}
${FOCUS}
vec2 rings(vec2 p, float t) {                                      // drops landing in the water
  vec2 cell = floor(p), f = fract(p) - .5;
  float r = hash(cell), k = fract(t * (.7 + r * .6) + r * 7.);
  vec2 at = (vec2(hash(cell + 3.1), hash(cell + 7.7)) - .5) * .5;
  float d = length(f - at), w = k * .46;
  return normalize(f - at + 1e-4) * sin((d - w) * 62.) * exp(-pow((d - w) * 24., 2.)) * (1. - k) * step(.35, r);
}
void main() {
  vec3 to = vW - uEye; float d = length(to); vec3 dir = to / d;
  float far = smoothstep(60., 8., d);
  float puddle = smoothstep(.40, .62, n2(vW.xz * vec2(.55, .30)) * .65 + n2(vW.xz * vec2(1.7, .9)) * .35);
  float grit = n2(vW.xz * 21.) * .5 + n2(vW.xz * 47.) * .5;
  vec2 rip = (vec2(n2(vW.xz * 3.4 + uTime * .5), n2(vW.xz * 3.4 + 19. - uTime * .4)) - .5) * .55;
  rip += (rings(vW.xz * 1.9, uTime) + rings(vW.xz * 2.7 + 5.3, uTime * 1.1)) * 1.7 * uRain * far;
  rip += (vec2(grit, n2(vW.xz * 33. + 4.)) - .5) * (1. - puddle) * 1.5 * far;
  vec2 uv = gl_FragCoord.xy / uRes + rip * vec2(.010, .022) / (1. + d * .035);
  vec3 m = vec3(0.); float n = 0.;
  float smear = mix(.0125, .0050, puddle) * (1. + 6. / (d + 2.));
  for (int i = -4; i <= 4; i++) { float w = exp(-float(i * i) * .10); m += min(texture(uMirror, uv + vec2(0., float(i) * smear)).rgb, 6.) * w; n += w; }
  m /= n;
  float fres = .10 + .90 * pow(1. - max(-dir.y, 0.), 3.2);
  vec3 c = vec3(.0040, .0046, .0068) * (.6 + .8 * grit);
  c += m * mix(.30, .92, puddle) * fres * (1. - uChart);
  float edge = 0.;
  for (int i = 0; i < 13; i++) { float z = -uMonths[i] * ${DAY}; edge += smoothstep(.055 + fwidth(vW.z), .0, abs(vW.z - z)); }
  float city = step(-${(LONG + 0.6).toFixed(1)}, vW.z) * step(vW.z, .6);
  c += vec3(.55, .60, .75) * edge * city * step(abs(vW.x), 15.6) * mix(.045, .30, uChart);
  float fog = 1. - exp(-pow(d * uFog, 1.45));
  c = mix(c, sky(vec3(dir.x, .015, dir.z)) + vec3(.030, .017, .012), fog) * (1. - uChart * .94);
  o = vec4(c, coc(d));
}`;
const SKY_FS = `#version 300 es
precision highp float;
in vec2 v; uniform vec3 uRight, uUp, uFwd; uniform vec4 uTan; uniform float uChart; out vec4 o;
${SKY}
${FOCUS}
void main() {
  vec2 p = v * 2. - 1.;
  vec3 d = normalize(uFwd + uRight * (p.x - uTan.z) * uTan.x + uUp * (p.y - uTan.w) * uTan.y);
  o = vec4(sky(d) * (1. - uChart * .94), coc(170.));
}`;

const RAIN_VS = `#version 300 es
in vec2 aPos; in vec4 iR; uniform mat4 uVP; uniform vec3 uEye; uniform float uTime, uRain; out vec2 vQ; out float vA;
void main() {
  vec3 box = vec3(21., 15., 24.), wind = vec3(2.1, 0., .8);
  float sp = 15. + iR.w * 9.;
  vec3 p = iR.xyz * box + vec3(0., -uTime * sp, 0.) + wind * uTime;
  p = mod(p - uEye + box * .5, box) - box * .5 + uEye;
  vec3 fall = normalize(vec3(wind.x, -sp, wind.z)), to = p - uEye;
  float d = length(to);
  vec3 side = normalize(cross(fall, to / d));
  vec3 q = p + fall * aPos.y * (.42 + .50 * iR.w) + side * aPos.x * (.0030 + d * .0014);
  vQ = aPos; vA = (.20 + .44 * iR.w) * smoothstep(.5, 2.2, d) * smoothstep(12., 5., d) * step(0., p.y) * uRain;
  gl_Position = uVP * vec4(q, 1.);
}`;
const RAIN_FS = `#version 300 es
precision highp float; in vec2 vQ; in float vA; uniform float uFlash; out vec4 o;
void main() { o = vec4(vec3(.42, .52, .72) * vA * (1. - abs(vQ.x) * 2.) * (1. - abs(vQ.y) * 1.7) * (1. + uFlash * 5.), 0.); }`;

const LAMP_VS = `#version 300 es
in vec2 aPos; in vec4 iAt, iInk; uniform mat4 uVP; uniform vec3 uR, uU; uniform float uFlip; out vec2 vQ; out vec3 vC;
void main() { vQ = aPos * 2.; vC = iInk.rgb * iInk.a; vec3 p = iAt.xyz * vec3(1., uFlip, 1.) + (uR * aPos.x + uU * aPos.y) * iAt.w; gl_Position = uVP * vec4(p, 1.); }`;
const LAMP_FS = `#version 300 es
precision highp float; in vec2 vQ; in vec3 vC; out vec4 o;
void main() { float d = length(vQ); o = vec4(vC * (smoothstep(.17, .05, d) * 7. + exp(-d * d * 9.) * .42) * smoothstep(1., .6, d), 0.); }`;

export async function create(canvas, { payments }) {
  const gl = openGL(canvas);
  if (!gl) return null;
  const size = sizer(canvas, 1.5);
  const film = filmFinish(gl, { soften: true });
  const tower = program(gl, TOWER_VS, TOWER_FS);
  const ground = program(gl, GROUND_VS, GROUND_FS);
  const heaven = program(gl, FULL, SKY_FS);
  const rain = program(gl, RAIN_VS, RAIN_FS);
  const lamp = program(gl, LAMP_VS, LAMP_FS);
  const ink = titleProgram(gl);
  await compiled(gl, [...film.programs, tower, ground, heaven, rain, lamp, ink]);
  const name = await createTitle(gl, ink, 'AI Finance');

  // ---- one box, drawn a thousand times
  const P = [];
  const N = [];
  const face = (n, a, b, c, d) => { for (const v of [a, b, c, a, c, d]) { P.push(...v); N.push(...n); } };
  const [l, r] = [-0.5, 0.5];
  face([0, 0, 1], [l, 0, r], [r, 0, r], [r, 1, r], [l, 1, r]);
  face([0, 0, -1], [r, 0, l], [l, 0, l], [l, 1, l], [r, 1, l]);
  face([1, 0, 0], [r, 0, r], [r, 0, l], [r, 1, l], [r, 1, r]);
  face([-1, 0, 0], [l, 0, l], [l, 0, r], [l, 1, r], [l, 1, l]);
  face([0, 1, 0], [l, 1, r], [r, 1, r], [r, 1, l], [l, 1, l]);

  const n = payments.length;
  const A = new Float32Array(n * 4);
  const B = new Float32Array(n * 4);
  const taken = new Map();
  payments.forEach(([day, cat, amount, flag], i) => {
    const s = ((i * 0.61803) % 1);
    const k = `${day}:${cat}`;
    const twin = taken.get(k) ?? 0;
    taken.set(k, twin + 1);
    const lane = cat < 4 ? -(3.1 + (3 - cat) * 3.35) : 3.1 + (cat - 4) * 3.35;
    A.set([lane + (twin % 2 ? 1.05 : -0.35) + (s - 0.5) * 0.5, -day * DAY - (twin >> 1) * 0.5, 1.25 + s * 0.75, 0.62 + ((s * 7) % 1) * 0.62], i * 4);
    B.set([0.45 + (amount / 500) * 9.2, day, flag, s], i * 4);
  });
  const quad = new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]);
  const vao = () => { const v = gl.createVertexArray(); gl.bindVertexArray(v); return v; };
  const towerVAO = vao();
  attr(gl, tower, 'aPos', new Float32Array(P), 3);
  attr(gl, tower, 'aNor', new Float32Array(N), 3);
  attr(gl, tower, 'iA', A, 4, { each: 1 });
  attr(gl, tower, 'iB', B, 4, { each: 1 });
  const DROPS = lite ? 420 : 1500;
  const rainVAO = vao();
  attr(gl, rain, 'aPos', quad, 2);
  attr(gl, rain, 'iR', Float32Array.from({ length: DROPS * 4 }, Math.random), 4, { each: 1 });
  const CARS = 9;
  const lampVAO = vao();
  attr(gl, lamp, 'aPos', quad, 2);
  const lampAt = new Float32Array(CARS * 8);
  const lampInk = new Float32Array(CARS * 8);
  const lampAtBuf = attr(gl, lamp, 'iAt', lampAt, 4, { each: 1, usage: gl.DYNAMIC_DRAW });
  const lampInkBuf = attr(gl, lamp, 'iInk', lampInk, 4, { each: 1, usage: gl.DYNAMIC_DRAW });
  const plain = vao();
  gl.bindVertexArray(null);

  // ---- the street's reflection is a second, upside-down picture of the city
  const mirror = { tex: gl.createTexture(), fb: gl.createFramebuffer(), depth: gl.createRenderbuffer(), w: 0, h: 0 };
  function sizeMirror(w, h) {
    if (mirror.w === w && mirror.h === h) return;
    mirror.w = w; mirror.h = h;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mirror.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, film.fmt, w, h, 0, gl.RGBA, film.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, mirror.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mirror.tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, mirror.depth);
  }

  // ---- camera: under the name, down the avenue, up over the roofs, back down, then round to see the year as a chart
  const START = 18.5;
  const SIGN = 1.8;
  function camera(t, aspect, mouse, shake, word) {
    const f = clamp((t - 0.02) / 0.72);
    const go = f * f * (3 - 2 * f) * 0.55 + f * 0.45;
    const z = lerp(START, -198, go);
    const past = clamp((START - z) / (START - SIGN));             // 0 at the start, 1 level with the name
    const sway = Math.sin(go * 10.5) * smooth(0.9, 1.6, (START - z) / (START - SIGN));
    const climb = Math.exp(-(((go - 0.50) / 0.125) ** 2));
    const x = lerp(word.x, 0, smooth(0.05, 0.92, past)) + sway * 1.0 + mouse[0] * 0.6 + shake[0] * 0.10;
    const y = lerp(2.5, word.y, smooth(0.1, 0.9, past)) * (1 - smooth(1.0, 1.9, (START - z) / (START - SIGN))) + smooth(1.0, 1.9, (START - z) / (START - SIGN)) * (1.35 + 12.2 * climb + 0.9 * Math.sin(go * 9) ** 2) - mouse[1] * 0.45 + shake[1] * 0.08;
    const low = [x, y, z];
    const lowAt = [lerp(word.x, Math.sin(go * 10.5 + 0.7) * 1.3, smooth(0.5, 1.4, past)), lerp(word.y, Math.max(0.8, y * (0.62 - 0.12 * climb) + 0.7), smooth(0.35, 1.2, past)), z - 13];
    const o = smooth(0.75, 0.95, t);
    const away = (LONG * 0.60) / (Math.tan(0.33) * aspect) + 24;  // far enough back that all twelve months fit
    const upright = aspect < 1;
    const high = upright ? [mouse[0] * 6, 74, 52] : [away * 0.90 + mouse[0] * 9, away * 0.42 - mouse[1] * 9, -LONG / 2 + 6 + shake[0] * 3];
    const highAt = upright ? [0, -8, -72] : [0, 8, -LONG / 2];
    const lift = [38, 92, z - 8];
    return {
      eye: low.map((v, i) => (1 - o) ** 2 * v + 2 * o * (1 - o) * lift[i] + o * o * high[i]),
      at: lowAt.map((v, i) => lerp(v, highAt[i], smooth(0, 0.8, o))),
      roll: (Math.cos(go * 10.5) * 0.085 * smooth(0.9, 1.6, (START - z) / (START - SIGN)) + shake[2] * 0.006) * (1 - o),
      day: -z / DAY, o, go, past, gone: (START - z) / (START - SIGN) > 1.5,
      fov: lerp(FOV, 0.66, o) * (upright ? 1.25 : 1),
    };
  }

  let mouse = [0, 0];
  let storm = -99;
  let before = 0;
  const gaps = new Array(CARS).fill(-1);        // how far each car still is from the lens
  return {
    // t: scene time 0..1. view: where the picture sits in the canvas, css px. bare: no title (for stills)
    frame({ t, view, pointer, dt, now, fade = 1, bare = false }) {
      const { w, h, W, H } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      const v = view ?? { x: 0, y: 0, w, h };
      const aspect = v.w / v.h;
      const clock = now % 900;
      mouse = mouse.map((m, i) => m + (pointer[i] - m) * (1 - Math.exp(-dt * 3)));

      // the storm breaks once, as the camera clears the roofs
      if (dt && before < 0.36 && t >= 0.36 && now - storm > 9) storm = now;
      before = t;
      const s = now - storm;
      const flash = s < 1.4 ? Math.exp(-(((s - 0.05) / 0.045) ** 2)) * 0.8 + (s > 0.16 ? Math.exp(-(s - 0.16) * 5.5) : 0) : 0;

      const half = Math.tan((FOV * (aspect < 1 ? 1.25 : 1)) / 2);
      const letter = Math.min(3.3, (0.80 * 2 * half * aspect * (START - SIGN)) / name.width);
      const word = { x: -name.gap * letter, y: 4.1, z: SIGN };
      const cam = camera(t, aspect, mouse, dt ? handheld(clock) : [0, 0, 0], word);
      const P0 = perspective(cam.fov, aspect, 0.08, 620);
      const P_ = lens(P0, v, w, h);
      const V = lookAt(cam.eye, cam.at, cam.roll);
      const VP = mul(P_, V);
      const chart = smooth(0.45, 1, cam.o);
      const focus = chart > 0.02 ? [100, 1e4, 1e4] : [lerp(START - SIGN, 13, smooth(0.4, 1.3, cam.past)), 15, 120];
      const fogK = lerp(0.0150, 0.0012, smooth(0, 0.55, cam.o));
      const common = { uVP: VP, uEye: cam.eye, uFog: fogK, uTime: clock, uChart: chart, uMonths: MONTHS, uFlash: flash, uFocus: focus, uRain: 1 - smooth(0, 0.4, cam.o) };
      const day = Math.max(cam.day + lerp(80, 420, smooth(0, 0.4, cam.o)), 135);
      const R = [V[0], V[4], V[8]];
      const U = [V[1], V[5], V[9]];

      // cars: white lamps towards us, red ones away
      let passing = null;                         // sides on which a car is about to go by: -1 left, 1 right
      for (let i = 0; i < CARS; i++) {
        const toward = i % 2 === 0;
        const span = 96;
        const run = (((i * 23.7 + clock * (toward ? 9.5 : -4.2)) % span) + span) % span;
        const z = cam.eye[2] - 74 + run;
        const gap = toward ? 74 - run : run - 74;
        const soon = (toward ? 9.5 : 4.2) * 1.6;  // its sound swells for 1.6 s before it is level with you
        if (dt && gaps[i] > soon && gap <= soon && gap > 0 && cam.eye[2] < -6 && cam.o < 0.05) (passing ??= []).push(toward ? -1 : 1);
        gaps[i] = gap;
        const vis = smooth(4, -10, z) * (1 - smooth(0, 0.3, cam.o)) * smooth(-LONG - 4, -LONG + 10, z);
        for (const k of [0, 1]) {
          lampAt.set([(toward ? -0.62 : 0.62) + (k ? 0.13 : -0.13), 0.17, z, toward ? 1.5 : 0.85], (i * 2 + k) * 4);
          lampInk.set(toward ? [1, 0.88, 0.68, vis * 1.0] : [1, 0.06, 0.02, vis * 0.8], (i * 2 + k) * 4);
        }
      }
      lampAtBuf.set(lampAt);
      lampInkBuf.set(lampInk);
      const lamps = (flip) => {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        gl.depthMask(false);
        gl.bindVertexArray(lampVAO);
        lamp.use({ uVP: VP, uR: R, uU: U, uFlip: flip });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, CARS * 2);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      };
      const sign = (flip, slices) => name.draw({
        VP, eye: cam.eye, at: [word.x, word.y - letter * 0.12, SIGN], size: letter, show: bare || cam.gone ? 0 : 1, flip, slices, focus,
        ink: [0.74 + flash, 0.72 + flash, 0.70 + flash], side: [0.085, 0.08, 0.10], fog: [0.02, 0.016, 0.02], haze: fogK, thick: 0.42,
      });

      // ---- reflection
      if (chart < 0.98) {
        sizeMirror(Math.max(2, W >> 1), Math.max(2, H >> 1));
        gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.fb);
        gl.viewport(0, 0, mirror.w, mirror.h);
        gl.colorMask(true, true, true, true);
        gl.depthMask(true);
        gl.clearColor(0.014, 0.012, 0.018, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.bindVertexArray(towerVAO);
        tower.use({ ...common, uDay: day, uFlip: -1 });
        gl.drawArraysInstanced(gl.TRIANGLES, 0, P.length / 3, n);
        sign(-1, 0);
        lamps(-1);
      }

      // ---- picture
      film.begin(W, H, [0, 0, 0], 1);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(plain);
      heaven.use({ ...common, uRight: R, uUp: U, uFwd: [-V[2], -V[6], -V[10]], uTan: [1 / P_[0], 1 / P_[5], -P_[8], -P_[9]] });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      gl.bindVertexArray(towerVAO);
      tower.use({ ...common, uDay: day, uFlip: 1 });
      gl.drawArraysInstanced(gl.TRIANGLES, 0, P.length / 3, n);
      gl.bindVertexArray(plain);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, mirror.tex);
      ground.use({ ...common, uMirror: 0, uRes: [W, H] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      sign(1, 9);
      lamps(1);
      if (common.uRain > 0.01 && dt) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        gl.depthMask(false);
        gl.bindVertexArray(rainVAO);
        rain.use(common);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DROPS);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(plain);
      film.end({
        view: v, w, h, time: now, fade, weave: dt ? 1 : 0,
        bloom: lerp(1.15, 0.5, chart), cut: 0.72, flare: lerp(0.62, 0, chart), blur: lerp(10, 0, smooth(0, 0.2, cam.o)),
        expose: lerp(1.10, 1.0, chart), vignette: lerp(0.85, 0.35, chart), lift: [0.004, 0.006, 0.020], gain: [1.03, 0.995, 0.975],
      });

      return {
        date: cam.day, chart, flash: s < 0.4, past: (START - cam.eye[2]) / (START - SIGN), passing, height: cam.eye[1],
        months: chart > 0.02 ? MONTHS.slice(0, 12).map((m) => project(VP, [aspect < 1 ? 0 : 17.5, 0, -(m + 15) * DAY], w, h)) : null,
      };
    },
  };
}
