// Experience: a dark tunnel through time. Distance is real, one month is always the same length.
// Gates of light mark the years, small lamps the months, glowing strips on the floor the jobs.

import { FULL, openGL, program, compiled, attr, sizer, perspective, lookAt, mul, lens, handheld, project, filmFinish } from '../core/gl.js';
import { lerp, smooth, clamp } from '../core/scroll.js';

const MONTH = 3.0;               // world units per month
const WIDE = 5.4;                // half width of a gate
const TALL = 6.4;
const FLOOR = -1.75;             // the camera flies at 0
const FOV = 0.93;

const AIR = `
uniform vec3 uEye; uniform float uTime, uRush;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float air(float d) { return exp(-pow(d * .0125, 1.5)); }`;

// bars of light: gates, month lamps, job strips. iA = centre, iB = half size, iC = colour and glow
const BAR_VS = `#version 300 es
in vec3 aPos; in vec3 iA, iB; in vec4 iC; uniform mat4 uVP; uniform float uFlip; uniform vec3 uEye; uniform float uRush; out vec3 vL, vW; out vec4 vC;
void main() { vL = aPos * 2.; vec3 p = iA + aPos * 2. * iB; vW = p; vC = iC; if (uFlip < 0.) p.y = 2. * ${FLOOR.toFixed(2)} - p.y; gl_Position = uVP * vec4(p, 1.); }`;
const BAR_FS = `#version 300 es
precision highp float;
in vec3 vL, vW; in vec4 vC; uniform float uDim; out vec4 o;
${AIR}
void main() {
  float d = length(vW - uEye);
  float flick = 1. - .10 * step(.93, hash(vec2(floor(uTime * 11.), floor(vW.z * .1)))) ;
  o = vec4(vC.rgb * vC.a * flick * air(d) * smoothstep(.2, 2.6, d) * uDim, 1.);
}`;
// a soft skin of light around every tube, always facing the camera
const HALO_VS = `#version 300 es
in vec2 aPos; in vec3 iA, iB; in vec4 iC; uniform mat4 uVP; uniform vec3 uEye; uniform float uFlip; out vec2 vQ; out vec3 vW; out vec4 vC; out float vEnd;
void main() {
  vec3 axis = iB.x > iB.y && iB.x > iB.z ? vec3(1, 0, 0) : iB.y > iB.z ? vec3(0, 1, 0) : vec3(0, 0, 1);
  float len = dot(iB, axis), w = .34 + .16 * min(iC.a, 2.);
  vec3 a = iA; float s = uFlip;
  if (s < 0.) a.y = 2. * ${FLOOR.toFixed(2)} - a.y;
  vec3 side = normalize(cross(axis, uEye - a));
  vec3 p = a + axis * aPos.y * 2. * (len + w * .5) + side * aPos.x * 2. * w;
  vQ = aPos * 2.; vW = p; vC = iC; vEnd = len + w * .5; gl_Position = uVP * vec4(p, 1.);
}`;
const HALO_FS = `#version 300 es
precision highp float;
in vec2 vQ; in vec3 vW; in vec4 vC; in float vEnd; uniform float uDim; out vec4 o;
${AIR}
void main() { float d = length(vW - uEye); o = vec4(vC.rgb * vC.a * exp(-vQ.x * vQ.x * 6.) * smoothstep(0., min(6., vEnd * .5), (1. - abs(vQ.y)) * vEnd) * smoothstep(1., .5, abs(vQ.x)) * .115 * air(d) * smoothstep(.8, 5., d) * uDim, 0.); }`;
const FLOOR_VS = `#version 300 es
uniform mat4 uVP; uniform vec3 uEye; out vec3 vW; void main() { vec2 q = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); vW = vec3(q.x * 60., ${FLOOR.toFixed(2)}, q.y * 170. + uEye.z - 120.); gl_Position = uVP * vec4(vW, 1.); }`;
const FLOOR_FS = `#version 300 es
precision highp float;
in vec3 vW; uniform sampler2D uMirror; uniform vec2 uRes; out vec4 o;
${AIR}
void main() {
  vec3 to = vW - uEye; float d = length(to);
  float rough = n2(vW.xz * vec2(1.4, .5)) * .6 + n2(vW.xz * vec2(5., 2.)) * .4;
  vec2 rip = (vec2(n2(vW.xz * 2.4), n2(vW.xz * 2.4 + 9.)) - .5) * vec2(.010, .020) / (1. + d * .05);
  vec3 m = vec3(0.); float n = 0.;
  for (int i = -4; i <= 4; i++) { float w = exp(-float(i * i) * .11); m += min(texture(uMirror, gl_FragCoord.xy / uRes + rip + vec2(0., float(i) * .0060 * (.5 + rough))).rgb, 5.) * w; n += w; }
  float fres = .10 + .90 * pow(1. - max(-to.y / d, 0.), 3.6);
  vec2 j = abs(fract(vW.xz / vec2(2.7, ${MONTH.toFixed(1)}) + vec2(.5, 0.)) - .5) * vec2(2.7, ${MONTH.toFixed(1)}); float joint = smoothstep(.03, .008, .5 * 2.7 - j.x) + smoothstep(.03, .008, .5 * ${MONTH.toFixed(1)} - j.y);
  float near = smoothstep(30., 5., d), grain = n2(vW.xz * 26.);
  vec3 lamp = vec3(0.); float z0 = floor(vW.z / ${MONTH.toFixed(1)} + .5) * ${MONTH.toFixed(1)};
  for (int i = -1; i <= 1; i++) for (int s = 0; s < 2; s++) { vec3 L = vec3(s == 0 ? -${WIDE.toFixed(1)} : ${WIDE.toFixed(1)}, ${(FLOOR + 0.16).toFixed(2)}, z0 + float(i) * ${MONTH.toFixed(1)}) - vW; float d2 = dot(L, L); lamp += vec3(1., .60, .27) * max(L.y / sqrt(d2), 0.) / (d2 + .10) * .30; }
  vec3 stone = vec3(.095, .097, .104) * (.55 + .65 * rough) * (1. - .16 * grain * near) * (1. - .7 * min(joint, 1.) * near);
  o = vec4((m / n * fres * (.50 + .55 * rough) * (1. - .5 * min(joint, 1.) * near) + stone * (lamp + vec3(.012, .016, .032))) * mix(.35, 1., air(d)), 1.);
}`;
const HAZE_FS = `#version 300 es
precision highp float;
in vec2 v; uniform vec4 uTan; uniform vec3 uRight, uUp, uFwd; uniform float uGain; out vec4 o;
${AIR}
void main() {
  vec2 p = v * 2. - 1.;
  vec3 d = normalize(uFwd + uRight * (p.x - uTan.z) * uTan.x + uUp * (p.y - uTan.w) * uTan.y);
  float a = atan(d.y, d.x), r = length(d.xy) / max(.05, -d.z);
  float smoke = n2(vec2(a * 1.9, r * 2. - uTime * .1 + uEye.z * .02)) * .6 + n2(vec2(a * 5.7, r * 5. - uTime * .16)) * .4;
  vec3 c = vec3(.020, .045, .125) * exp(-r * 2.6) * 1.9 + vec3(.075, .10, .17) * exp(-r * 13.) * 1.4;
  c *= .55 + .9 * smoke;
  // speed: thin rays pulled out of the vanishing point
  float ray = hash(vec2(floor(a * 90.), 3.)), run = fract(r * .35 - uTime * (.6 + ray) - ray * 7.);
  c += vec3(.35, .50, .95) * step(.86, ray) * smoothstep(.0, .5, run) * smoothstep(1., .6, run) * smoothstep(.10, .9, r) * uRush * .55;
  o = vec4(c * uGain, 1.);
}`;
// Cast concrete walls and roof, lit by the lamps and the gates themselves
const HALL = 6.5;
const ROOF = FLOOR + TALL + 0.85;
const WALL_VS = `#version 300 es
uniform mat4 uVP; uniform vec3 uEye; uniform float uFlip; out vec3 vW; flat out vec3 vN; out vec2 vS;
void main() {
  int side = gl_VertexID / 6, k = gl_VertexID % 6; vec2 q = vec2(k == 1 || k == 2 || k == 4 ? 1. : 0., k == 2 || k == 4 || k == 5 ? 1. : 0.);
  float z = uEye.z + 6. - q.x * 190.;
  float lo = ${FLOOR.toFixed(2)}, hi = ${ROOF.toFixed(2)};
  vec3 p = side == 0 ? vec3(-${HALL.toFixed(1)}, mix(lo, hi, q.y), z) : side == 1 ? vec3(${HALL.toFixed(1)}, mix(lo, hi, q.y), z) : vec3(mix(-${HALL.toFixed(1)}, ${HALL.toFixed(1)}, q.y), hi, z);
  vN = side == 0 ? vec3(1, 0, 0) : side == 1 ? vec3(-1, 0, 0) : vec3(0, -1, 0);
  vS = side == 2 ? p.zx : p.zy; vW = p; if (uFlip < 0.) p.y = 2. * lo - p.y; gl_Position = uVP * vec4(p, 1.);
}`;
const WALL_FS = `#version 300 es
precision highp float;
in vec3 vW; flat in vec3 vN; in vec2 vS; uniform float uDim, uGate; out vec4 o;
${AIR}
float fbm(vec2 p) { return n2(p) * .5 + n2(p * 2.1 + 3.) * .28 + n2(p * 4.3 + 7.) * .22; }
void main() {
  vec3 to = vW - uEye; float d = length(to); float fine = smoothstep(34., 7., d);
  // panels as they came out of the mould: seams, four tie holes each, board marks, damp running down from the joints
  vec2 panel = vec2(${MONTH.toFixed(1)}, 2.42), c = vS / panel, id = floor(c), f = fract(c), px = fwidth(c) + 1e-4;
  vec2 e = min(f, 1. - f) * panel; float seam = smoothstep(.045 + px.x * panel.x, .012, min(e.x, e.y));
  vec2 hole = abs(abs(f - .5) - vec2(.27, .24)) * panel; float tie = smoothstep(.070, .050, length(hole)) * fine;
  float tone = .78 + .34 * hash(id + 2.) , rough = fbm(vS * vec2(.9, 1.6)) , grain = n2(vS * vec2(3., 34.)) * .5 + n2(vS * 17.) * .5;
  float damp = smoothstep(.52, .80, n2(vec2(vS.x * 1.7, vS.y * .22)) * .75 + .35 * smoothstep(.5, 0., f.y)) * step(abs(vN.y), .5);
  vec3 stone = vec3(.170, .172, .180) * tone * (.62 + .62 * rough) * (1. - .13 * grain * fine) * (1. - .62 * seam) * (1. - .75 * tie) * (1. - .45 * damp);
  vec3 n = normalize(vN + (vec3(n2(vS * 6.), n2(vS * 6. + 5.), n2(vS * 6. + 9.)) - .5) * .28 * fine);
  // month lamps: warm pools, one pair every month, except where a gate stands
  vec3 light = vec3(.010, .014, .030);
  float z0 = (floor(vW.z / ${MONTH.toFixed(1)} + .5)) * ${MONTH.toFixed(1)};
  for (int i = -1; i <= 1; i++) { vec3 L = vec3(vW.x > 0. ? ${WIDE.toFixed(1)} : -${WIDE.toFixed(1)}, ${(FLOOR + 0.10).toFixed(2)}, z0 + float(i) * ${MONTH.toFixed(1)}) - vW; float d2 = dot(L, L); light += vec3(1., .60, .27) * max(dot(n, L) / sqrt(d2), 0.) / (d2 + .30) * .95; }
  // gates: long tubes of cold light, one frame every twelve months
  float g0 = uGate + floor((vW.z - uGate) / ${(MONTH * 12).toFixed(1)} + .5) * ${(MONTH * 12).toFixed(1)};
  for (int i = -1; i <= 1; i++) {
    float gz = g0 + float(i) * ${(MONTH * 12).toFixed(1)}; float on = step(gz, .5);
    for (int s = 0; s < 3; s++) {                                   // two posts and the beam: nearest point on each tube, softened by its length
      vec3 q = s == 2 ? vec3(clamp(vW.x, -${WIDE.toFixed(1)}, ${WIDE.toFixed(1)}), ${(FLOOR + TALL).toFixed(2)}, gz) : vec3(s == 0 ? -${WIDE.toFixed(1)} : ${WIDE.toFixed(1)}, clamp(vW.y, ${FLOOR.toFixed(2)}, ${(FLOOR + TALL).toFixed(2)}), gz);
      vec3 L = q - vW; float r = length(L); light += vec3(.62, .78, 1.) * max(dot(n, L) / r, 0.) / (r + .25) / (1. + r * .10) * .55 * on;
    }
  }
  // the blue strip on the floor colours everything low down
  light += vec3(.02, .10, .75) * exp(-(vW.y - ${FLOOR.toFixed(2)}) * .8) * .16;
  vec3 v = -to / d, r = reflect(-v, n); float wet = damp * .5 + .06;
  vec3 col = stone * light * 1.5 + light * wet * pow(1. - max(dot(v, n), 0.), 4.) * .5;
  col = mix(vec3(.0035, .0055, .014), col, air(d));
  o = vec4(col * uDim, 1.);
}`;
const YEAR_VS = `#version 300 es
in vec2 aPos; uniform mat4 uVP; uniform vec3 uAt; uniform vec2 uSize; uniform vec4 uCell; uniform float uFlip; out vec2 vUV; out vec3 vW;
void main() { vec3 p = uAt + vec3((aPos.x + .5) * uSize.x, (aPos.y + .5) * uSize.y, 0.); vW = p; if (uFlip < 0.) p.y = 2. * ${FLOOR.toFixed(2)} - p.y; vUV = vec2(mix(uCell.x, uCell.z, aPos.x + .5), mix(uCell.y, uCell.w, .5 - aPos.y)); gl_Position = uVP * vec4(p, 1.); }`;
const YEAR_FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vW; uniform sampler2D uYears; uniform float uDim; out vec4 o;
${AIR}
void main() { float d = length(vW - uEye), t = texture(uYears, vUV).r; float a = smoothstep(.35, .65, t); o = vec4(vec3(.86, .92, 1.) * (a * 1.15 + smoothstep(.0, .5, t) * .05) * air(d) * smoothstep(1., 5., d) * uDim, 0.); }`;

// jobs: [{ from, to, study }] in months. now: month count today
export async function create(canvas, { jobs, now: today }) {
  const gl = openGL(canvas);
  if (!gl) return null;
  const size = sizer(canvas, 1.5);
  const film = filmFinish(gl);
  const bar = program(gl, BAR_VS, BAR_FS);
  const halo = program(gl, HALO_VS, HALO_FS);
  const ground = program(gl, FLOOR_VS, FLOOR_FS);
  const haze = program(gl, FULL, HAZE_FS);
  const year = program(gl, YEAR_VS, YEAR_FS);
  const hall = program(gl, WALL_VS, WALL_FS);
  await compiled(gl, [...film.programs, bar, halo, ground, haze, year, hall]);

  const first = Math.min(...jobs.map((j) => j.from)) - 4;
  const span = today - first;
  const zOf = (m) => -(today - m) * MONTH;                         // the past lies ahead of the camera

  // ---- everything that glows
  const A = []; const B = []; const C = [];
  const add = (at, half, colour) => { A.push(...at); B.push(...half); C.push(...colour); };
  const T = 0.035;
  const years = [];
  for (let m = 0; m <= span; m++) {
    const month = today - m;
    const z = zOf(month);
    if (((month % 12) + 12) % 12 === 0) {                          // 1 January: a full gate
      const c = [0.72, 0.84, 1.0, 3.1];
      add([-WIDE, FLOOR + TALL / 2, z], [T, TALL / 2, T], c);
      add([WIDE, FLOOR + TALL / 2, z], [T, TALL / 2, T], c);
      add([0, FLOOR + TALL, z], [WIDE, T, T], c);
      add([0, FLOOR + 0.02, z], [WIDE, 0.012, 0.03], [0.72, 0.84, 1.0, 1.1]);
      years.push({ label: String(Math.floor(month / 12)), z });
    } else {                                                       // other months: a pair of runway lamps
      for (const s of [-1, 1]) add([s * WIDE, FLOOR + 0.05, z], [0.16, 0.022, 0.03], [1.0, 0.70, 0.40, 1.5]);
    }
  }
  for (const j of jobs) {
    const a = zOf(j.to) + (j.to === today ? 0 : -0.35);
    const b = zOf(j.from) + 0.35 - MONTH * 0.6;
    const x = j.study ? -1.55 : 1.55;
    add([x, FLOOR + 0.03, (a + b) / 2], [0.40, 0.014, Math.abs(a - b) / 2], j.study ? [0.95, 0.90, 0.80, 0.62] : [0.02, 0.13, 1.0, 2.3]);
  }
  const count = A.length / 3;
  const cube = [];
  for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const o = [0, 1, 2].filter((i) => i !== ax);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0]; p[ax] = s * 0.5; p[o[0]] = u * 0.5; p[o[1]] = v * 0.5; cube.push(...p); }
  }
  const quad = new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]);
  const vao = () => { const v = gl.createVertexArray(); gl.bindVertexArray(v); return v; };
  const load = (p, shape, dim) => { const v = vao(); attr(gl, p, 'aPos', shape, dim); attr(gl, p, 'iA', new Float32Array(A), 3, { each: 1 }); attr(gl, p, 'iB', new Float32Array(B), 3, { each: 1 }); attr(gl, p, 'iC', new Float32Array(C), 4, { each: 1 }); return v; };
  const barVAO = load(bar, new Float32Array(cube), 3);
  const haloVAO = load(halo, quad, 2);
  const yearVAO = vao();
  attr(gl, year, 'aPos', quad, 2);
  const plain = vao();
  gl.bindVertexArray(null);

  // ---- year numbers, one strip of neon each
  await document.fonts.load('640 160px "Anek Latin"').catch(() => {});
  const c = document.createElement('canvas');
  c.width = 640; c.height = 200 * years.length;
  const x = c.getContext('2d');
  if ('fontStretch' in x) x.fontStretch = 'expanded';
  x.font = '660 176px "Anek Latin", sans-serif';
  x.fillStyle = '#fff';
  if ('letterSpacing' in x) x.letterSpacing = '-6px';
  years.forEach((y, i) => { x.fillText(y.label, 16, 200 * i + 158); y.w = (x.measureText(y.label).width + 32) / 640; y.i = i; });
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  const mirror = { tex: gl.createTexture(), fb: gl.createFramebuffer(), w: 0, h: 0 };
  function sizeMirror(w, h) {
    if (mirror.w === w && mirror.h === h) return;
    mirror.w = w; mirror.h = h;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mirror.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, film.fmt, w, h, 0, gl.RGBA, film.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mirror.tex, 0);
  }

  let mouse = [0, 0];
  let rush = 0;
  let was = null;
  return {
    // month: where we are in time (fractional). far: month of the next stop, for a hint of where we are heading
    frame({ month, view, pointer, dt, now, fade = 1 }) {
      const { w, h, W, H } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      const v = view ?? { x: 0, y: 0, w, h };
      const aspect = v.w / v.h;
      const clock = now % 900;
      mouse = mouse.map((m, i) => m + (pointer[i] - m) * (1 - Math.exp(-dt * 3)));
      const z = zOf(month) + 6.2;
      if (was !== null && dt) rush += (clamp(Math.abs(z - was) / Math.max(dt, 0.008) / 95) - rush) * (1 - Math.exp(-dt * 6));
      was = z;
      const shake = dt ? handheld(clock, 1 + rush * 5) : [0, 0, 0];

      const fov = (FOV + rush * 0.34) * (aspect < 1 ? 1.16 : 1);   // the lens widens as time speeds up
      const eye = [mouse[0] * 0.45 + shake[0] * 0.05, 0.25 - mouse[1] * 0.25 + shake[1] * 0.04, z];
      const look = [mouse[0] * 0.9, 0.12, z - 14];
      const V = lookAt(eye, look, shake[2] * 0.006 + mouse[0] * -0.012);
      const P_ = lens(perspective(fov, aspect, 0.08, 420), v, w, h);
      const VP = mul(P_, V);
      const base = { uVP: VP, uEye: eye, uTime: clock, uRush: rush };
      const walls = (flip, dim) => { gl.bindVertexArray(plain); hall.use({ ...base, uFlip: flip, uDim: dim, uGate: years[0].z }); gl.drawArrays(gl.TRIANGLES, 0, 18); };

      const glowing = (flip, dim) => {
        gl.bindVertexArray(barVAO);
        bar.use({ ...base, uFlip: flip, uDim: dim });
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        gl.depthMask(false);
        gl.bindVertexArray(haloVAO);
        halo.use({ ...base, uFlip: flip, uDim: dim });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
        gl.bindVertexArray(yearVAO);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        for (const y of years) {
          if (y.z > z - 1 || y.z < z - 190) continue;
          const tall = 1.75; const wide = tall * 3.2 * y.w;
          year.use({ ...base, uFlip: flip, uDim: dim, uYears: 0, uAt: [-WIDE + 0.32, FLOOR + TALL - tall - 0.30, y.z], uSize: [wide, tall], uCell: [0, y.i / years.length, y.w, (y.i + 1) / years.length] });
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      };

      sizeMirror(Math.max(2, W >> 1), Math.max(2, H >> 1));
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.fb);
      gl.viewport(0, 0, mirror.w, mirror.h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      walls(-1, 0.9);
      glowing(-1, 0.9);

      film.begin(W, H);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(plain);
      haze.use({ ...base, uRight: [V[0], V[4], V[8]], uUp: [V[1], V[5], V[9]], uFwd: [-V[2], -V[6], -V[10]], uTan: [1 / P_[0], 1 / P_[5], -P_[8], -P_[9]], uGain: 0.5 });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, mirror.tex);
      ground.use({ ...base, uMirror: 0, uRes: [W, H] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      walls(1, 1);
      glowing(1, 1);
      gl.bindVertexArray(plain);
      film.end({ view: v, w, h, bloom: 1.25, cut: 0.6, flare: 0.42 + rush * 0.5, expose: 1.05, vignette: 0.7, time: now, fade, weave: dt ? 1 : 0, lift: [0.002, 0.004, 0.016] });
      return { rush, at: (m, px, py) => project(VP, [px, py, zOf(m)], w, h) };
    },
  };
}
