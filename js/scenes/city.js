// AI Finance: a year of payments as a city at night.
// One tower per payment. Street = kind of spending, height = amount, distance = date, blue = budget over half gone.

import { FULL, openGL, program, compiled, attr, sizer, perspective, lookAt, mul, project, filmFinish } from '../core/gl.js';
import { lerp, smooth, clamp } from '../core/scroll.js';

const DAY = 0.62;                 // world units per day
const LONG = 365 * DAY;
const MONTHS = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366];

const TOWER_VS = `#version 300 es
in vec3 aPos, aNor; in vec4 iA, iB;
uniform mat4 uVP; uniform float uDay, uFlip, uChart;
out vec3 vW, vN; out vec2 vUV; flat out vec4 vI; out float vH;
void main() {
  float g = clamp((uDay - iB.y) / 26., 0., 1.);
  g = 1. - pow(1. - g, 3.);
  float h = iB.x * g * (1. + uChart * 1.15);
  vec3 p = vec3(iA.x + aPos.x * iA.z, aPos.y * h, iA.y + aPos.z * iA.w);
  vUV = abs(aNor.x) > .5 ? vec2(aPos.z * iA.w + 9., aPos.y * h) : vec2(aPos.x * iA.z + 9., aPos.y * h);
  vW = p; vN = aNor; vI = iB; vH = h;
  gl_Position = uVP * vec4(p.x, p.y * uFlip, p.z, 1.);
  if (g <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`;

const SKY = `
vec3 sky(vec3 d) {
  float up = max(d.y, 0.);
  vec3 c = mix(vec3(.036, .026, .036), vec3(.0035, .006, .017), smoothstep(0., .30, up));
  c += vec3(.125, .056, .024) * exp(-up * 15.) * (.45 + .55 * smoothstep(-.2, -1., d.z));
  return c;
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;

const TOWER_FS = `#version 300 es
precision highp float;
in vec3 vW, vN; in vec2 vUV; flat in vec4 vI; in float vH;
uniform vec3 uEye; uniform float uFog, uFlip, uTime, uChart;
out vec4 o;
${SKY}
void main() {
  float flag = vI.z, seed = vI.w;
  vec3 warm = mix(vec3(1., .42, .12), vec3(1., .74, .42), hash(vec2(seed, 3.)));
  vec3 blue = vec3(.012, .085, 1.);
  vec3 tint = mix(warm, blue, flag);
  float roof = step(.5, vN.y);
  vec2 cell = vUV / vec2(.155, .215);
  vec2 id = floor(cell), f = fract(cell);
  float rnd = hash(id + seed * 71.);
  float on = step(.50 - flag * .16, rnd);
  float pane = smoothstep(.12, .20, f.x) * smoothstep(.90, .82, f.x) * smoothstep(.20, .28, f.y) * smoothstep(.86, .78, f.y);
  float px = max(fwidth(cell.x), fwidth(cell.y));
  float near = smoothstep(1.1, .30, px);
  float glow = mix(.165 + flag * .06, pane * on * (.25 + 1.0 * hash(id * 1.7 + seed)), near);
  float side = abs(vN.x) > .5 ? 1. : .55;
  vec3 c = vec3(.010, .012, .019) * (1. + side);
  c += mix(tint, vec3(1., .93, .82), .22 * rnd * (1. - flag)) * glow * (1.7 + flag * 1.5) * side * (1. - roof);
  c += tint * smoothstep(.16, .0, vH - vW.y) * (1. - roof) * (.10 + flag * 1.1);          // lit roof line
  c += tint * roof * (.020 + flag * .30);
  vec3 plain = mix(vec3(.90, .50, .20), vec3(.015, .11, 1.), flag) * (.30 + .55 * roof + .22 * step(.5, vN.x)) * (1. + flag * .7);
  c = mix(c, plain, uChart);
  float d = length(vW - uEye);
  float fog = 1. - exp(-pow(d * uFog, 1.45));
  vec3 dir = normalize(vW - uEye);
  c = mix(c, sky(vec3(dir.x, max(dir.y, .015), dir.z)), fog);
  if (uFlip < 0.) c *= .42 * exp(-vW.y * .20);
  o = vec4(c, 1.);
}`;

const GROUND_VS = `#version 300 es
uniform mat4 uVP; uniform vec3 uEye; out vec3 vW;
void main() { vec2 q = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); vW = vec3(q.x * 1400., 0., q.y * 1400. + uEye.z); gl_Position = uVP * vec4(vW, 1.); }`;
const GROUND_FS = `#version 300 es
precision highp float;
in vec3 vW; uniform vec3 uEye; uniform float uFog, uTime, uChart, uMonths[13]; out vec4 o;
${SKY}
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main() {
  float wet = n2(vW.xz * vec2(.9, .35)) * .6 + n2(vW.xz * vec2(3.1, 1.2)) * .4;
  vec3 c = vec3(.0045, .0055, .010);
  float edge = 0.;
  for (int i = 0; i < 13; i++) { float z = -uMonths[i] * ${DAY}; edge += smoothstep(.055 + fwidth(vW.z), .0, abs(vW.z - z)); }
  float city = step(-${(LONG + 0.6).toFixed(1)}, vW.z) * step(vW.z, .6);
  c += vec3(.55, .60, .75) * edge * city * step(abs(vW.x), 15.6) * mix(.16, .30, uChart);
  for (int s = -1; s <= 1; s += 2) {                                 // headlights and tail lights on the avenue
    float x = float(s) * .62, w = vW.z * .16 + uTime * .42 * float(s) + hash(vec2(float(s), 2.)) * 3.;
    float k = fract(w), id = floor(w);
    float car = step(.42, hash(vec2(id, float(s)))) * smoothstep(.0, .02, k) * smoothstep(s > 0 ? .30 : .24, .03, k);
    c += (s > 0 ? vec3(1., .16, .05) : vec3(1., .86, .62)) * car * exp(-pow((vW.x - x) / .10, 2.)) * 1.5 * city * (1. - uChart);
  }
  vec3 to = vW - uEye; float d = length(to); vec3 dir = to / d;
  float fres = pow(1. - max(-dir.y, 0.), 4.);
  c = mix(c, sky(vec3(dir.x, max(-dir.y, .02), dir.z)), .34 * fres);
  float a = mix(.62 + .30 * wet, .30, fres * .8);
  float fog = 1. - exp(-pow(d * uFog, 1.45));
  c = mix(c, sky(vec3(dir.x, .015, dir.z)), fog) * (1. - uChart * .94);
  o = vec4(c, max(max(a, fog), uChart * .97));
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 v; uniform vec3 uRight, uUp, uFwd; uniform vec2 uTan; uniform float uChart; out vec4 o;
${SKY}
void main() {
  vec2 p = v * 2. - 1.;
  vec3 d = normalize(uFwd + uRight * p.x * uTan.x + uUp * p.y * uTan.y);
  vec3 c = sky(d);
  vec2 g = d.xy / max(.2, -d.z) * 90.;
  float star = step(.9965, hash(floor(g))) * smoothstep(.5, .1, length(fract(g) - .5)) * smoothstep(.10, .45, d.y);
  o = vec4((c + star * .55 * hash(floor(g) + 7.)) * (1. - uChart * .94), 1.);
}`;

export async function create(canvas, { payments }) {
  const gl = openGL(canvas);
  if (!gl) return null;
  const size = sizer(canvas, 1.5);
  const film = filmFinish(gl);
  const tower = program(gl, TOWER_VS, TOWER_FS);
  const ground = program(gl, GROUND_VS, GROUND_FS);
  const heaven = program(gl, FULL, SKY_FS);
  await compiled(gl, [...film.programs, tower, ground, heaven]);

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

  const towerVAO = gl.createVertexArray();
  gl.bindVertexArray(towerVAO);
  attr(gl, tower, 'aPos', new Float32Array(P), 3);
  attr(gl, tower, 'aNor', new Float32Array(N), 3);
  attr(gl, tower, 'iA', A, 4, { each: 1 });
  attr(gl, tower, 'iB', B, 4, { each: 1 });
  gl.bindVertexArray(null);
  const plain = gl.createVertexArray();

  // ---- camera: along the avenue, then up and round to see the year as a chart
  function camera(t, aspect, mouse) {
    const f = clamp(t / 0.74);
    const go = f * f * (3 - 2 * f) * 0.35 + f * 0.65;
    const day = lerp(-24, 318, go);
    const z = -day * DAY;
    const sway = Math.sin(go * 11);
    const low = [sway * 0.95 + mouse[0] * 0.7, 1.35 + 4.4 * Math.sin(go * Math.PI) ** 1.4 + 1.3 * Math.sin(go * 8) ** 2 - mouse[1] * 0.5, z];
    const lowAt = [Math.sin(go * 11 + 0.75) * 1.25, low[1] * 0.60 + 0.9, z - 13];
    const o = smooth(0.74, 0.96, t);
    // far enough back that all twelve months fit the width of the frame
    const away = (LONG * 0.56) / (Math.tan(0.33 * (aspect < 1 ? 1.25 : 1)) * aspect) + 14;
    // on an upright screen the year runs away from you instead of across
    const upright = aspect < 1;
    const high = upright ? [mouse[0] * 6, 74, 52] : [away * 0.86 + mouse[0] * 9, away * 0.51 - mouse[1] * 9, -LONG / 2 + 6];
    const highAt = upright ? [0, -8, -72] : [0, 3, -LONG / 2];
    const lift = [38, 92, z - 8];
    const curve = low.map((v, i) => (1 - o) ** 2 * v + 2 * o * (1 - o) * lift[i] + o * o * high[i]);
    return {
      eye: curve,
      at: lowAt.map((v, i) => lerp(v, highAt[i], smooth(0, 0.8, o))),
      roll: Math.cos(go * 11) * 0.055 * (1 - o) * clamp(go * 6),
      day, o,
      fov: lerp(1.02, 0.66, o),
    };
  }

  let mouse = [0, 0];
  return {
    // t: scroll time 0..1, pointer: -1..1
    frame({ t, pointer, dt, now, fade = 1 }) {
      const { w, h, W, H } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      mouse = mouse.map((v, i) => v + (pointer[i] - v) * (1 - Math.exp(-dt * 3)));
      const cam = camera(t, W / H, mouse);
      const P_ = perspective(cam.fov * (W / H < 1 ? 1.25 : 1), W / H, 0.08, 520);
      const V = lookAt(cam.eye, cam.at, cam.roll);
      const VP = mul(P_, V);
      const chart = smooth(0.45, 1, cam.o);
      const common = { uVP: VP, uEye: cam.eye, uFog: lerp(0.0148, 0.0012, smooth(0, 0.55, cam.o)), uTime: now, uChart: chart, uMonths: MONTHS };

      film.begin(W, H);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(plain);
      heaven.use({ uRight: [V[0], V[4], V[8]], uUp: [V[1], V[5], V[9]], uFwd: [-V[2], -V[6], -V[10]], uTan: [1 / P_[0], 1 / P_[5]], uChart: chart });
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST);
      const day = Math.max(cam.day + lerp(74, 420, smooth(0, 0.4, cam.o)), -1);
      gl.bindVertexArray(towerVAO);
      if (chart < 0.98) {                                              // the city mirrored in wet streets
        tower.use({ ...common, uDay: day, uFlip: -1 });
        gl.drawArraysInstanced(gl.TRIANGLES, 0, P.length / 3, n);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(plain);
      ground.use(common);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(towerVAO);
      tower.use({ ...common, uDay: day, uFlip: 1 });
      gl.drawArraysInstanced(gl.TRIANGLES, 0, P.length / 3, n);
      gl.bindVertexArray(plain);
      film.end({ bloom: lerp(0.95, 0.5, chart), cut: 0.7, expose: lerp(1.12, 1.0, chart), vignette: lerp(0.85, 0.35, chart), time: now, fade });

      return {
        date: cam.day, chart,
        months: chart > 0.02 ? MONTHS.slice(0, 12).map((m) => project(VP, [W < H ? 0 : 17.5, 0, -(m + 15) * DAY], w, h)) : null,
      };
    },
  };
}
