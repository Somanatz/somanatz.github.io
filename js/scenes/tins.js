// From my GitHub: every repository is a film tin that rolls in over the page, stops, and opens.
// The film inside is wound as thick as the repository has commits. There is no backdrop: the tins stand on the
// page itself, so the only other thing drawn is their shadow, traced ray by ray from a real-sized window.

import { openGL, program, compiled, attr, sizer, perspective, lookAt, mul } from '../core/gl.js';
import { lerp, smooth, clamp } from '../core/scroll.js';

const DEEP = 0.34;               // thickness of a tin. Its radius is 1
const LEAN = 0.27;               // the path runs a little towards the lens, so a leaving tin grows
const X = [Math.cos(LEAN), 0, -Math.sin(LEAN)];
const Z = [Math.sin(LEAN), 0, Math.cos(LEAN)];
const FOV = 0.46;
const FAR = 9.4;
const TURNS = 176;

const ROOM = `
const float PI = 3.14159265;
uniform vec3 uEye, uX, uZ; uniform vec4 uBody[2], uLid; uniform vec2 uLook;       // xyz centre, w how much of it is there
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float box(vec2 p, vec2 b, float s) { vec2 e = smoothstep(b + s, b - s, abs(p)); return e.x * e.y; }
// the studio: white paper below, a tall window to the left, a soft panel overhead, dark flags that give metal its edges
vec3 studio(vec3 d, float s) {
  d.xz = mat2(cos(uLook.x), -sin(uLook.x), sin(uLook.x), cos(uLook.x)) * d.xz;
  float y = d.y, az = atan(d.x, d.z);
  vec3 c = mix(vec3(.60, .59, .575), vec3(.20, .21, .225), smoothstep(-.10 - s, .30 + s, y));
  c = mix(c, vec3(.045, .047, .052), box(vec2(az - 1.05, y - .28), vec2(.46, .62), .10 + s) * .92);
  c = mix(c, vec3(.060, .062, .068), box(vec2(az + 2.0, y - .2), vec2(.50, .60), .10 + s) * .85);
  float bars = 1. - .75 * smoothstep(.20, .02, s) * max(smoothstep(.030, .012, abs(az + .62)), smoothstep(.030, .012, abs(y - .42)));
  c += vec3(4.3, 4.15, 3.95) * box(vec2(az + .62, y - .42), vec2(.30, .36), .012 + s * .8) * bars;
  c += vec3(2.5, 2.5, 2.55) * box(vec2(d.x, d.z - .15) / max(y, .08), vec2(.75, .30), .06 + s) * step(.05, y);
  c += vec3(1.3, 1.33, 1.4) * box(vec2(az - 2.5, y - .3), vec2(.16, .60), .03 + s);
  c += vec3(5.2, 5.1, 4.9) * box(vec2(az - .16, y - .60), vec2(.13, .30), .02 + s * .6);      // a narrow lamp over the camera: it draws the fan on turned metal
  return c;
}
float hit(vec3 p, vec3 d, vec3 c, float r, float h) {              // does this ray meet this tin?
  vec3 o = p - c; float oz = dot(o, uZ), dz = dot(d, uZ); vec3 a = o - uZ * oz, b = d - uZ * dz;
  float A = dot(b, b) + 1e-6, B = dot(a, b), C = dot(a, a) - r * r, q = B * B - A * C; if (q < 0.) return 0.;
  q = sqrt(q); float t0 = (-B - q) / A, t1 = (-B + q) / A; float iz = 1. / (abs(dz) < 1e-5 ? 1e-5 : dz), s0 = (-h - oz) * iz, s1 = (h - oz) * iz;
  return step(max(max(t0, min(s0, s1)), .004), min(t1, max(s0, s1)));
}
const vec3 LAMP = vec3(-4.6, 6.4, 4.6);
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float blocked(vec3 p, vec3 d, int skip) {
  float k = 0.;
  if (skip != 0) k = max(k, hit(p, d, uBody[0].xyz, 1., ${(DEEP / 2).toFixed(3)}) * uBody[0].w);
  if (skip != 1) k = max(k, hit(p, d, uBody[1].xyz, 1., ${(DEEP / 2).toFixed(3)}) * uBody[1].w);
  if (skip != 2) k = max(k, hit(p, d, uLid.xyz, 1.02, .085) * uLid.w);
  return k;
}`;

const TIN_VS = `#version 300 es
in vec2 aAt, aNor; in float aTurn;                                 // (radius, depth), and its normal
uniform mat4 uVP; uniform vec3 uX, uZ, uC; uniform float uRoll, uWound; out vec3 vW, vN, vR; out vec3 vL;
void main() {
  float a = aTurn * 6.2831853; vec2 d = vec2(cos(a), sin(a)); float r = uWound > 0. && aAt.x > .5 ? aAt.x - 1. + uWound : aAt.x;
  float c = cos(uRoll), s = sin(uRoll); vec2 w = mat2(c, -s, s, c) * d;                // rolling left: anticlockwise
  vec3 out_ = uX * w.x + vec3(0., w.y, 0.);
  vW = uC + out_ * r + uZ * aAt.y; vN = out_ * aNor.x + uZ * aNor.y; vR = out_; vL = vec3(d * r, aAt.y);
  gl_Position = uVP * vec4(vW, 1.);
}`;
const TIN_FS = `#version 300 es
precision highp float;
in vec3 vW, vN, vR; in vec3 vL; uniform int uKind, uSelf; uniform vec4 uPaint; uniform float uSeed, uShown; uniform sampler2D uLabel; out vec4 o;
${ROOM}
void main() {
  vec3 v = normalize(uEye - vW), n = normalize(vN); if (dot(n, v) < 0.) n = -n;
  vec3 rad = normalize(vR), face = abs(dot(n, uZ)) > .75 ? vec3(1.) : vec3(0.);
  float r = length(vL.xy), px = max(length(fwidth(vL.xy)), 1e-4);
  // light from the window, through eight rays
  float jit = ign(gl_FragCoord.xy), key = 0.; vec3 L = normalize(LAMP - vW);
  for (int i = 0; i < 8; i++) { float a = (float(i) + jit) * 2.39996, q = sqrt((float(i) + .5) / 8.) * 1.7; vec3 l = normalize(LAMP + vec3(cos(a) * q * .8, sin(a) * q, sin(a) * q * -.3) - vW); key += 1. - blocked(vW + n * .012, l, uSelf); }
  key /= 8.; float open_ = 1.;
  if (uKind == 2 || uKind == 3) {                                  // down in the tin: the wall keeps some of the light out
    float up = max(0., ${(DEEP / 2).toFixed(3)} - vL.z); vec3 lc = vec3(dot(L, uX), L.y, dot(L, uZ)); vec3 lp = vec3(dot(vW - uBody[uSelf].xyz, uX), vW.y - 1., 0.);
    vec2 out2 = lp.xy + lc.xy / max(lc.z, .1) * up; key *= smoothstep(1.04, .86, length(out2)); open_ = .42 + .58 * smoothstep(.97, .97 - up * 1.5 - .02, r);
  }
  vec3 base, sum = vec3(0.); float rough, metal = 1.;
  float fine = smoothstep(.0085, .0014, px);
  float ring = (n2(vec2(r * 260., uSeed)) - .5) * .7 + (n2(vec2(r * 620., uSeed + 4.)) - .5) * .5 * fine;
  float ang = atan(vL.y, vL.x);
  // scuffs: short arcs where tins have rubbed in a stack
  float scuff = smoothstep(.80, .95, n2(vec2(ang * 9. + uSeed, r * 60.)) * .6 + n2(vec2(ang * 3.1, r * 11. + uSeed)) * .5);
  if (uKind == 2) { base = vec3(.030, .021, .017); rough = .20; metal = 0.; }
  else if (uKind == 3) { base = vec3(.74, .73, .69); rough = .35; metal = 0.; }
  else { base = uPaint.rgb * (1. + ring * .10); rough = uPaint.w; }

  // turned metal and wound film shine across their grooves, which is what draws the bright fan
  vec3 over = mix(uZ, rad, face.x);
  float wide = uKind == 3 ? .04 : mix(.16, uKind == 2 ? .95 : .80, face.x), all = 0.;
  for (int i = 0; i < 15; i++) { float t = (float(i) - 7. + (jit - .5)) / 7., k = exp(-t * t * 3.2); vec3 m = normalize(n + over * (t * wide + ring * .07)); sum += studio(reflect(-v, m), rough * .45 + .02) * k; all += k; }
  sum /= all;
  float nv = max(dot(n, v), 0.); vec3 soft = mix(vec3(.62, .60, .58), vec3(.95, .96, 1.), n.y * .5 + .5) * .52 * open_;
  vec3 dif = soft + vec3(1.95, 1.88, 1.78) * max(dot(n, L), 0.) * key;
  // paper bounces light up; whatever stands on it gets darker towards the contact
  float foot = smoothstep(0., .55, vW.y), amb = (.45 + .55 * foot) * open_;
  vec3 c;
  if (metal > .5) {
    vec3 F = base + (1. - base) * pow(1. - nv, 5.);
    c = sum * F * amb * mix(.62, 1., key) + base * dif * .10;
    c = mix(c, c * .80 + vec3(.05) * dif, scuff * .5 * fine);
    if (uKind == 1 && face.x > .5) {                                // the label: paper, a little uneven, with a shadow line all round
      vec2 b = vec2(.70, .405); vec2 e = abs(vL.xy) - b; float edge = max(e.x, e.y) + (n2(vL.xy * 70.) - .5) * .004, on = smoothstep(px, -px, edge) * step(0., vL.z);
      c *= 1. - .38 * smoothstep(.030, .0, edge) * step(0., edge);
      vec3 ink = pow(texture(uLabel, vL.xy / b * vec2(.5, -.5) + .5).rgb, vec3(2.2));
      ink *= .96 + .06 * n2(vL.xy * 34.) - .05 * fine * n2(vL.xy * 260.); ink *= 1. - .10 * smoothstep(-.10, 0., edge);
      c = mix(c, ink * dif * .80, on);
    }
  } else if (uKind == 2) {                                          // a wound reel: hundreds of turns, each catching the light a bit differently
    float turn = r * 150., f = fwidth(turn), gap = mix(1., smoothstep(.0, .35, abs(fract(turn) - .5) * 2.), smoothstep(1.1, .35, f));
    float band = .62 + .75 * n2(vec2(r * 46., uSeed + 2.)) * n2(vec2(r * 13., uSeed + 8.));
    c = base * dif * gap * .8 + sum * vec3(1., .93, .86) * (.075 + .55 * pow(1. - nv, 4.)) * band * gap * amb * (.35 + .65 * key);
  } else {
    float third = abs(fract(ang / 2.0943951 + .25) - .5) * 2.0943951, slot = smoothstep(.0, px, r - .068) * smoothstep(px, .0, abs(third * r) - .011) * step(r, .125);
    c = base * dif * .55 * (1. - .75 * slot) * mix(1., .55, smoothstep(.128, .120, r) * step(.066, r)) * mix(1., .16, smoothstep(px, -px, r - .062)) + sum * .05 * amb;
  }
  c *= 1.04; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c += (hash(gl_FragCoord.xy) - .5) * .012;
  o = vec4(c, 1.) * uShown;
}`;
const FLOOR_VS = `#version 300 es
uniform mat4 uVP; out vec3 vW; void main() { vec2 q = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); vW = vec3(q.x * 13., 0., q.y * 5.); gl_Position = uVP * vec4(vW, 1.); }`;
const FLOOR_FS = `#version 300 es
precision highp float;
in vec3 vW; uniform float uShown; out vec4 o;
${ROOM}
void main() {
  float near = 9.; for (int i = 0; i < 2; i++) near = min(near, uBody[i].w > 0. ? length(vW - vec3(uBody[i].x, 0., uBody[i].z)) : 9.); near = min(near, uLid.w > 0. ? length(vW - vec3(uLid.x, 0., uLid.z)) : 9.);
  if (near > 4.6) discard;
  float jit = ign(gl_FragCoord.xy), key = 0., amb = 0.;
  for (int i = 0; i < 20; i++) {
    float a = (float(i) + jit) * 2.39996, q = sqrt((float(i) + fract(jit * 7.)) / 20.);
    vec3 l = normalize(LAMP + vec3(cos(a) * .8, sin(a), -sin(a) * .3) * q * 1.9 - vW); key += blocked(vW, l, 9);
    if (i < 14) { float h = sqrt((float(i) + fract(jit * 3.)) / 14.) * .985; vec3 d = vec3(cos(a) * h, sqrt(1. - h * h), sin(a) * h); amb += blocked(vW, d, 9); }
  }
  float k = key / 20. * .40 + amb / 14. * .62; k *= smoothstep(4.6, 3., near);
  o = vec4(vec3(.055, .060, .080) * k, k * .92) * uShown;
}`;

// ---------------------------------------------------------------- shapes are turned on a lathe: a line, with its corners rounded off
function lathe(points, turns = TURNS) {
  const P = []; const N = [];
  const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const push = (p, d) => { P.push(p); N.push([d[1], -d[0]]); };
  points.forEach(([r, z, round = 0], i) => {
    const before = points[i - 1]; const after = points[i + 1];
    if (!before) return push([r, z], dir(points[0], after));
    if (!after) return push([r, z], dir(before, points[i]));
    const a = dir(before, points[i]); const b = dir(points[i], after);
    const room = Math.min(round, Math.hypot(r - before[0], z - before[1]) * 0.49, Math.hypot(after[0] - r, after[1] - z) * 0.49);
    if (!room) { push([r, z], a); push([r, z], b); return; }
    for (let k = 0; k <= 5; k++) {                                 // a quarter turn from one direction into the next
      const t = k / 5; const from = [r - a[0] * room, z - a[1] * room]; const to = [r + b[0] * room, z + b[1] * room];
      const at = [0, 1].map((j) => (1 - t) ** 2 * from[j] + 2 * t * (1 - t) * [r, z][j] + t * t * to[j]);
      push(at, dir([0, 0], [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]));
    }
  });
  const m = P.length; const at = []; const nor = []; const turn = []; const index = [];
  for (let s = 0; s <= turns; s++) for (let i = 0; i < m; i++) { at.push(...P[i]); nor.push(...N[i]); turn.push(s / turns); }
  for (let s = 0; s < turns; s++) for (let i = 0; i < m - 1; i++) { const a = s * m + i; index.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
  return { at: new Float32Array(at), nor: new Float32Array(nor), turn: new Float32Array(turn), index: new Uint32Array(index) };
}
const H = DEEP / 2;
const BODY = [[0, -H], [1, -H, 0.05], [1, 0.045, 0.012], [0.985, 0.045, 0.006], [0.985, H - 0.012, 0.02], [0.962, H - 0.012, 0.02], [0.962, -H + 0.03, 0.03], [0, -H + 0.03]];
const LID = [[1.0, -0.075], [1.02, -0.075, 0.012], [1.02, 0.085, 0.045], [0.925, 0.085, 0.02], [0.905, 0.062, 0.02], [0.875, 0.062, 0.02], [0.855, 0.085, 0.02], [0.845, 0.085, 0.01], [0.830, 0.073, 0.012], [0, 0.073]];
const PACK = [[0.17, -0.10], [0.17, 0.092, 0.004], [1, 0.092, 0.012], [1, -0.10]].reverse();
const CORE = [[0.17, -0.10], [0.17, 0.097, 0.01], [0.128, 0.097, 0.01], [0.128, 0.0, 0.004], [0.0, 0.0]];

// tins: [{ name, tools, dates, commits, paint: [r, g, b, roughness] }]
export async function create(canvas, tins, { keep = false } = {}) {
  const gl = openGL(canvas, { alpha: true, smooth: true });
  if (!gl) return null;
  const size = sizer(canvas, keep ? 2 : 1.5);
  const tin = program(gl, TIN_VS, TIN_FS);
  const floor = program(gl, FLOOR_VS, FLOOR_FS);
  await compiled(gl, [tin, floor]);
  const shape = (points) => {
    const g = lathe(points); const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    attr(gl, tin, 'aAt', g.at, 2); attr(gl, tin, 'aNor', g.nor, 2); attr(gl, tin, 'aTurn', g.turn, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null); return { vao, count: g.index.length };
  };
  const parts = { body: shape(BODY), lid: shape(LID), pack: shape(PACK), core: shape(CORE) };
  const plain = gl.createVertexArray();
  await document.fonts.load('700 100px "Anek Latin"').catch(() => {});
  const labels = tins.map((t) => print(gl, t));
  const most = Math.max(...tins.map((t) => t.commits));

  let mouse = [0, 0];
  return {
    most,
    // at: which tin (whole numbers are stops). open: how far the lid has rolled off. spot: where on the screen a tin stops, 0..1
    frame({ at, open, spot = 0.68, pointer = [0, 0], dt = 0, now = 0, high = 0.56, sway = 1 }) {
      const { w, h, W, H: HH } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      mouse = mouse.map((m, i) => m + (pointer[i] - m) * (dt ? 1 - Math.exp(-dt * 3) : 1));
      const aspect = w / h;
      const tall = 2 * Math.tan(FOV / 2);
      const dist = 2 / (high * tall);                               // far enough back that a tin fills this much of the height
      const halfW = (tall / 2) * aspect * dist;
      const S = (spot * 2 - 1) * halfW;
      const eye = [mouse[0] * 0.5 * sway, 1.55 - mouse[1] * 0.35 * sway, dist];
      const look = [mouse[0] * 0.10 * sway, 0.90, 0];
      const VP = mul(perspective(FOV, aspect, 0.5, 60), lookAt(eye, look));
      const run = halfW + Math.abs(S) + 3.2;                        // how far a tin rolls between two stops
      const i = Math.floor(at + 1e-6); const u = at - i;
      const place = (k) => { const go = (at - k) * run; return [S - X[0] * go, 1, -X[2] * go]; };
      const here = u < 0.5 ? i : i + 1;                             // the tin whose lid may be off
      const show = (k) => (k >= 0 && k < tins.length && Math.abs(at - k) < 1 ? 1 : 0);
      const a = place(i); const b = place(i + 1);
      const lift = smooth(0, 0.16, open); const away = smooth(0.14, 1, open);
      const from = here === i ? a : b;
      const shift = away * 1.32;
      const lid = from.map((c, k) => c + X[k] * shift + Z[k] * (0.085 + lift * 0.24 + away * 0.03)); lid[1] = 1.02 - (1 - lift) * 0.02;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, HH);
      gl.clearColor(0, 0, 0, 0);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const bodies = new Float32Array([...a, show(i), ...b, show(i + 1)]);
      const base = { uVP: VP, uEye: eye, uX: X, uZ: Z, uBody: bodies, uLid: [...lid, show(here)], uLook: [mouse[0] * 0.22 + Math.sin(now * 0.21) * 0.05, 0], uShown: 1, uLabel: 0 };
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(plain);
      floor.use(base);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      const draw = (part, more) => { gl.bindVertexArray(part.vao); tin.use({ ...base, ...more }); gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0); };
      [[i, a, 0], [i + 1, b, 1]].forEach(([k, c, self]) => {
        if (!show(k)) return;
        const t = tins[k]; const roll = -(at - k) * run;           // it turns exactly as far as it travels
        const same = { uC: c, uRoll: roll, uWound: 0, uPaint: t.paint, uSeed: k * 3.7 + 1, uSelf: self };
        draw(parts.body, { ...same, uKind: 0 });
        if (k === here && open > 0.001) {
          const wound = Math.sqrt(0.17 ** 2 + (0.93 ** 2 - 0.17 ** 2) * (0.05 + 0.95 * (t.commits / most)));       // equal lengths of film add equal areas
          draw(parts.pack, { ...same, uKind: 2, uWound: wound });
          draw(parts.core, { ...same, uKind: 3 });
        }
        const off = k === here ? lid : c.map((v, j) => v + Z[j] * 0.085);
        gl.bindTexture(gl.TEXTURE_2D, labels[k]);
        draw(parts.lid, { ...same, uKind: 1, uC: off, uRoll: roll + (k === here ? shift / 1.02 : 0), uSelf: 2 });
      });
      gl.bindVertexArray(null);
      // where the tin that is leaving stands on the screen, 0..1: it wipes the page as it goes
      const px = (c) => { const cw = VP[3] * c[0] + VP[7] * c[1] + VP[11] * c[2] + VP[15]; return ((VP[0] * c[0] + VP[4] * c[1] + VP[8] * c[2] + VP[12]) / cw) * 0.5 + 0.5; };
      return { x: px(a), next: px(b), speed: run, w, h };
    },
  };
}

function print(gl, { name, tools, dates, commits }) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 592;
  const x = c.getContext('2d');
  x.fillStyle = '#efeadd'; x.fillRect(0, 0, 1024, 592);
  x.strokeStyle = '#1b1b1e'; x.lineWidth = 5; x.strokeRect(26, 26, 972, 540);
  x.lineWidth = 3; for (const y of [392, 478]) { x.beginPath(); x.moveTo(26, y); x.lineTo(998, y); x.stroke(); }
  x.beginPath(); x.moveTo(640, 478); x.lineTo(640, 566); x.stroke();
  x.fillStyle = '#121214'; x.textBaseline = 'alphabetic';
  if ('fontStretch' in x) x.fontStretch = 'expanded';
  let px = 150; const words = name.split('\n');
  do { px -= 4; x.font = `680 ${px}px "Anek Latin", sans-serif`; } while (Math.max(...words.map((l) => x.measureText(l).width)) > 890 || px * words.length > 262);
  if ('letterSpacing' in x) x.letterSpacing = `${-px * 0.03}px`;
  const top = 214 + px * 0.33 - (words.length - 1) * px * 0.47;
  words.forEach((l, i) => x.fillText(l, 60, top + i * px * 0.94));
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  if ('fontStretch' in x) x.fontStretch = 'normal';
  x.font = '520 44px "Anek Latin", sans-serif';
  x.fillText(tools, 60, 450); x.fillText(dates, 60, 536);
  x.fillStyle = '#0a37c8'; x.fillText(`${commits} commits`, 668, 536);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const ani = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ani) gl.texParameterf(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return tex;
}
