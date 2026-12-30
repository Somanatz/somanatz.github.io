// FaceLock: a head drawn only in light, the way a banknote engraves a portrait.
// The head is a formula, not a scan of anyone.

import { openGL, program, compiled, attr, sizer, perspective, lookAt, mul, lens, handheld, project, filmFinish } from '../core/gl.js';
import { titleProgram, createTitle } from '../core/title.js';
import { lerp, smooth, clamp, idle } from '../core/scroll.js';

// ---------------------------------------------------------------- the head, as distance from its axis
const curve = (pts) => (y) => {               // smooth line through [y, value] points
  let i = 0;
  while (i < pts.length - 2 && y > pts[i + 1][0]) i++;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
  const t = clamp((y - p1[0]) / (p2[0] - p1[0]));
  const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0] || 1) * (p2[0] - p1[0]);
  const m2 = (p3[1] - p1[1]) / (p3[0] - p1[0] || 1) * (p2[0] - p1[0]);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
};
const wide = curve([[-1.9, 0.62], [-1.7, 0.46], [-1.4, 0.405], [-1.12, 0.42], [-0.98, 0.45], [-0.84, 0.50], [-0.66, 0.575], [-0.45, 0.632], [-0.2, 0.672], [0.05, 0.70], [0.3, 0.722], [0.5, 0.70], [0.7, 0.615], [0.86, 0.47], [0.98, 0.29], [1.05, 0.13], [1.08, 0.01]]);
const front = curve([[-1.9, 0.46], [-1.6, 0.36], [-1.3, 0.33], [-1.12, 0.37], [-1.04, 0.50], [-0.97, 0.645], [-0.86, 0.715], [-0.75, 0.70], [-0.6, 0.735], [-0.45, 0.735], [-0.3, 0.745], [-0.1, 0.755], [0.05, 0.752], [0.18, 0.79], [0.3, 0.805], [0.5, 0.765], [0.7, 0.645], [0.86, 0.475], [0.98, 0.29], [1.05, 0.13], [1.08, 0.01]]);
const back = curve([[-1.9, 0.60], [-1.6, 0.50], [-1.3, 0.48], [-1.0, 0.52], [-0.75, 0.60], [-0.45, 0.76], [-0.1, 0.90], [0.25, 0.945], [0.5, 0.88], [0.7, 0.735], [0.86, 0.535], [0.98, 0.32], [1.05, 0.14], [1.08, 0.01]]);
const nose = curve([[-0.44, 0], [-0.395, 0.03], [-0.35, 0.155], [-0.30, 0.212], [-0.24, 0.198], [-0.15, 0.150], [-0.05, 0.100], [0.06, 0.056], [0.15, 0.030], [0.26, 0]]);
const g = (v, s) => Math.exp(-(v * v) / (s * s));

function radius(phi, y) {
  const c = Math.cos(phi), s = Math.abs(Math.sin(phi)), a = Math.abs(phi);
  const deep = c > 0 ? front(y) : back(y);
  const n = c > 0 ? 2.25 : 2.05;
  let r = 1 / ((s / wide(y)) ** n + (Math.abs(c) / deep) ** n) ** (1 / n);
  if (y > -1.02 && y < 0.6 && c > -0.35) {
    const tip = g(y + 0.31, 0.10);
    if (y > -0.44 && y < 0.26) r += nose(y) * (0.80 * g(phi, 0.085 + tip * 0.045) + 0.20 * g(phi, 0.17 + tip * 0.05));
    r += 0.050 * g(a - 0.165, 0.055) * g(y + 0.345, 0.045);                 // nostril wings
    r -= 0.088 * g(a - 0.42, 0.185) * g(y - 0.045, 0.105);                  // sockets
    r += 0.052 * g(a - 0.42, 0.125) * g(y - 0.030, 0.052);                  // lids over the eyes
    r -= 0.013 * g(a - 0.42, 0.150) * g(y - 0.088, 0.013);                  // lid crease
    r -= 0.012 * g(a - 0.42, 0.120) * g(y - 0.012, 0.010);                  // closed lash line
    r += 0.034 * g(a - 0.34, 0.22) * g(y - 0.185 + a * 0.05, 0.048);        // brow
    r += 0.038 * g(a - 0.70, 0.26) * g(y + 0.13, 0.13);                     // cheekbones
    r -= 0.026 * g(a - 0.72, 0.24) * g(y + 0.50, 0.14);                     // hollows
    r += 0.034 * g(phi, 0.185) * g(y + 0.572, 0.034) - 0.006 * g(phi, 0.03) * g(y + 0.545, 0.02);
    r += 0.040 * g(phi, 0.165) * g(y + 0.662, 0.036);
    r -= 0.036 * g(phi, 0.235) * g(y + 0.616, 0.0125);                      // where the lips meet
    r -= 0.016 * g(a - 0.255, 0.05) * g(y + 0.618, 0.032);
    r -= 0.011 * g(phi, 0.034) * g(y + 0.49, 0.05);                         // groove under the nose
    r -= 0.020 * g(phi, 0.17) * g(y + 0.752, 0.032);
    r += 0.030 * g(phi, 0.17) * g(y + 0.868, 0.065);                        // chin
    r += 0.105 * g(a - 1.66, 0.082) * Math.exp(-(((y + 0.02 + (a - 1.66) * 0.25) / 0.175) ** 4)) - 0.045 * g(a - 1.60, 0.045) * g(y + 0.02, 0.095); // ears
  }
  return Math.max(0.004, r);
}

const POINTS = [[0.42, 0.03], [-0.42, 0.03], [0, -0.30], [0.255, -0.618], [-0.255, -0.618]]; // eyes, nose, mouth corners

const VS = `#version 300 es
in vec3 aPos, aNor; uniform mat4 uVP, uM; out vec3 vP, vN, vW;
void main() { vec4 w = uM * vec4(aPos, 1.); vW = w.xyz; vP = aPos; vN = mat3(uM) * aNor; gl_Position = uVP * w; }`;
const FS = `#version 300 es
precision highp float;
in vec3 vP, vN, vW; uniform vec3 uEye; uniform float uScan, uMatch, uLines, uTime, uSeen; out vec4 o;
void main() {
  vec3 n = normalize(vN), to = normalize(uEye - vW);
  if (dot(n, to) < 0.) n = -n;
  float key = max(dot(n, normalize(vec3(-.62, .66, .58))), 0.);
  float fill = max(dot(n, normalize(vec3(.85, -.05, .35))), 0.);
  float rim = pow(1. - max(dot(n, to), 0.), 3.4);
  float lum = .045 + .92 * pow(key, 1.35) + .13 * fill + .36 * rim * smoothstep(-.2, .7, n.x + .25);
  lum *= smoothstep(-1.92, -1.25, vP.y);

  // engraved lines: slices leaning through the head, thicker where light falls
  float L = (vP.y + vP.z * .30 - vP.x * vP.x * .08) * uLines;
  float aa = fwidth(L);
  float d = abs(fract(L) - .5) * 2.;
  float w = clamp(lum, .04, .90);
  float cut = 1. - smoothstep(w - aa * 1.3, w + aa * 1.3, d);
  float cover = mix(cut, lum, smoothstep(.55, 1.1, aa));

  float seen = smoothstep(.02, -.02, vP.y - uScan);
  float beam = exp(-pow((vP.y - uScan) / .014, 2.)) + .30 * exp(-max(uScan - vP.y, 0.) * 11.) * step(vP.y, uScan);
  vec3 white = vec3(.93, .94, .97), blue = vec3(.012, .095, 1.);
  float wave = uMatch * 3.4 - length(vec3(vP.x, vP.y + .15, vP.z - .75));
  float turned = smoothstep(0., .35, wave);
  vec3 ink = mix(white, blue * 1.35, turned);
  vec3 c = ink * cover * (.16 + 1.0 * lum) * seen;
  c += blue * 2.6 * exp(-pow(wave / .055, 2.)) * step(.001, uMatch) * step(uMatch, .999) * (.25 + lum);
  c += blue * beam * 2.1 * step(uScan, 1.1) * (.35 + .65 * lum + .3 * rim);
  c += vec3(.030, .036, .05) * (1. - seen) * (cut * .55 + rim * .5);
  o = vec4(c * uSeen, 1.);
}`;

// Banknote lacework: every line is one swing of a cosine around a ring, drawn at many phases
const ROSE_VS = `#version 300 es
in vec2 aPos; uniform mat4 uVP; uniform vec3 uAt; uniform float uSize; out vec2 vP;
void main() { vP = aPos * 2. * uSize; gl_Position = uVP * vec4(uAt + vec3(vP, 0.), 1.); }`;
const ROSE_FS = `#version 300 es
precision highp float;
in vec2 vP; uniform float uTime, uShow, uDoor, uSpin; out vec4 o;
const float TAU = 6.2831853;
float strand(float x, float xb) { float w = min(fwidth(x), fwidth(xb)); return (1. - smoothstep(.07 + w * .3, .07 + w * 1.7, abs(fract(x) - .5))) * smoothstep(1.1, .35, w); }
float ring(float r, float th, float tb, float r0, float r1, float n, float k, float spin) {
  float s = (2. * (r - r0) / (r1 - r0) - 1.) / .965;
  if (abs(s) > 1.) return 0.;
  float a = acos(s), c = k / TAU;
  return strand((a - n * th + spin) * c, (a - n * tb + spin) * c) + strand((-a - n * th + spin) * c, (-a - n * tb + spin) * c);
}
void main() {
  float r = length(vP), th = atan(vP.y, vP.x), tb = atan(-vP.y, -vP.x) + TAU * .5;
  float open = uDoor * uDoor * (3. - 2. * uDoor);
  float q = r / (1. + open * .62);                                 // the rings slide outwards like a vault's bolts
  float a = ring(q, th, tb, .92, 1.27, 12., 15., uSpin * 1.0);
  float b = ring(q, th, tb, 1.31, 1.72, 20., 11., -uSpin * .7);
  float c = ring(q, th, tb, 1.76, 2.42, 9., 34., uSpin * .45);
  float sweep = smoothstep(0., .22, uShow * 1.24 - abs(atan(vP.x, vP.y)) / 3.1415927);   // drawn from the top, down both sides
  float ink = (a + b * .85 + c * .7) * sweep;
  float rim = 0.;
  for (int i = 0; i < 4; i++) { float R = i == 0 ? .90 : i == 1 ? 1.29 : i == 2 ? 1.74 : 2.45; rim += 1. - smoothstep(0., fwidth(q) * 1.6, abs(q - R) - .004); }
  vec3 silver = vec3(.30, .33, .40), blue = vec3(.012, .10, 1.);
  vec3 col = mix(silver, blue * 1.9, uDoor) * (ink * .95 + rim * sweep * .8) * (.72 + .55 * uDoor);
  col += blue * exp(-r * r * .55) * (.024 * uShow + .50 * open);   // light behind the door
  col += vec3(.5, .7, 1.) * exp(-r * r * 1.6) * open * .42;
  o = vec4(col * smoothstep(3.1, 2.0, r), 0.);
}`;
const SHEET_VS = `#version 300 es
in vec2 aPos; uniform mat4 uVP; uniform float uY; out vec2 vP; void main() { vP = aPos * 7.; gl_Position = uVP * vec4(vP.x, uY, vP.y, 1.); }`;
const SHEET_FS = `#version 300 es
precision highp float;
in vec2 vP; uniform float uTime, uGain; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main() {
  vec2 from = vP - vec2(-3.0, 1.9);                                // the scanner stands to the left, fanning light across
  float d = length(from), a = atan(from.y, from.x);
  float fan = smoothstep(.62, .40, abs(a + .52));
  float smoke = n2(vP * 1.7 + uTime * vec2(.16, .10)) * .6 + n2(vP * 4.6 - uTime * vec2(.22, .05)) * .4;
  float rays = .75 + .25 * sin(a * 150.);
  o = vec4(vec3(.02, .13, 1.) * fan * exp(-d * .34) * (.22 + 1.15 * smoke * smoke * 1.6) * rays * uGain, 0.);
}`;

export async function create(canvas) {
  const gl = openGL(canvas);
  if (!gl) return null;
  const size = sizer(canvas, 1.75);
  const film = filmFinish(gl);
  const prog = program(gl, VS, FS);
  const rose = program(gl, ROSE_VS, ROSE_FS);
  const sheet = program(gl, SHEET_VS, SHEET_FS);
  const ink = titleProgram(gl);
  await compiled(gl, [...film.programs, prog, rose, sheet, ink]);
  const name = await createTitle(gl, ink, 'FaceLock');

  // ---- mesh: more columns around the face than behind it
  const cols = 300;
  const rows = 320;
  const pos = new Float32Array((cols + 1) * (rows + 1) * 3);
  const nor = new Float32Array(pos.length);
  const at = (c, r) => (r * (cols + 1) + c) * 3;
  for (let r = 0; r <= rows; r++) {
    if (r % 24 === 23) await idle();          // 96,000 points: a slice at a time, so scrolling never stalls
    const y = -1.9 + (2.98 * r) / rows;
    for (let c = 0; c <= cols; c++) {
      const s = (c / cols) * 2 - 1;
      const phi = Math.PI * (0.5 * s + 0.5 * s ** 3);
      const R = radius(phi, y);
      pos.set([Math.sin(phi) * R, y, Math.cos(phi) * R], at(c, r));
    }
  }
  for (let r = 0; r <= rows; r++) {
    if (r % 80 === 79) await idle();
    for (let c = 0; c <= cols; c++) {
      const a = at(c === 0 ? cols - 1 : c - 1, r), b = at(c === cols ? 1 : c + 1, r), d = at(c, Math.max(0, r - 1)), e = at(c, Math.min(rows, r + 1));
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[e] - pos[d], vy = pos[e + 1] - pos[d + 1], vz = pos[e + 2] - pos[d + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nor.set([nx / l, ny / l, nz / l], at(c, r));
    }
  }
  const idx = new Uint32Array(cols * rows * 6);
  for (let r = 0, k = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1;
    idx.set([a, b, e, a, e, d], k); k += 6;
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  attr(gl, prog, 'aPos', pos, 3);
  attr(gl, prog, 'aNor', nor, 3);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  const quad = new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]);
  const flatVAO = (p) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); attr(gl, p, 'aPos', quad, 2); return v; };
  const roseVAO = flatVAO(rose);
  const sheetVAO = flatVAO(sheet);
  gl.bindVertexArray(null);
  const plain = gl.createVertexArray();

  const marks = POINTS.map(([phi, y]) => { const R = radius(phi, y) + 0.004; return [Math.sin(phi) * R, y, Math.cos(phi) * R]; });
  const hull = [];
  for (let y = -0.98; y <= 0.62; y += 0.2) for (const p of [-1.15, -0.6, 0, 0.6, 1.15]) { const R = radius(p, y); hull.push([Math.sin(p) * R, y, Math.cos(p) * R]); }

  let turn = [0, 0];
  let match = 0;
  let spin = 0;
  return {
    frame({ t, view, pointer, dt, now, fade = 1, bare = false }) {
      const { w, h, W, H } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      const v = view ?? { x: 0, y: 0, w, h };
      const aspect = v.w / v.h;
      const clock = now % 900;
      turn = turn.map((m, i) => m + (pointer[i] - m) * (1 - Math.exp(-dt * 5)));
      const shake = dt ? handheld(clock) : [0, 0, 0];

      const face = smooth(0.46, 0.68, t);                              // comes round to face the camera
      const yaw = lerp(-1.18, 0, face) + turn[0] * lerp(0.22, 0.95, face) + Math.sin(clock * 0.5) * 0.02;
      const pitch = lerp(0.12, 0, face) + turn[1] * 0.24;
      const scan = lerp(-2.0, 1.32, smooth(0.20, 0.54, t));
      const aligned = Math.abs(yaw) < 0.42;
      const goal = t > 0.80 && aligned ? 1 : 0;
      match += (goal - match) * (dt ? 1 - Math.exp(-dt * (goal ? 1.9 : 5)) : 1);
      if (Math.abs(goal - match) < 0.002) match = goal;
      spin += dt * (0.10 + 5.5 * match * (1 - match) * 4);             // the lock whirls as it lets go

      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const M = new Float32Array([cy, sy * sp, -sy * cp, 0, 0, cp, sp, 0, sy, -cy * sp, cy * cp, 0, 0, 0, 0, 1]);

      // through the name, then a slow orbit while the light climbs, then in close for the match
      const rest = 4.75 * Math.max(1, 0.86 / aspect);
      const SIGN = rest + 1.85;                                     // the name always hangs between the start and the face
      const FAR = SIGN + 4.9;
      const s = clamp(t / 0.34);
      const dist = lerp(FAR, rest + 0.35, 1 - (1 - s * s * (3 - 2 * s)) ** 1.6) - 0.42 * smooth(0.80, 1, t);
      const past = (FAR - dist) / (FAR - SIGN);
      const letter = Math.min(1.35, (0.80 * 2 * 0.3093 * aspect * (FAR - SIGN)) / name.width);
      const orbit = lerp(0.42, 0, smooth(0.30, 0.72, t));
      const lift = lerp(0.55, 0.02, smooth(0.42, 0.74, t));
      const slide = lerp(-name.gap * letter, 0, smooth(0.05, 0.9, past));
      const eye = [Math.sin(orbit * smooth(1, 1.4, past)) * dist + slide + shake[0] * 0.018, lift * smooth(1, 1.4, past) + shake[1] * 0.014, Math.cos(orbit * smooth(1, 1.4, past)) * dist];
      const look = [slide * (1 - smooth(0.9, 1.3, past)), lerp(0, -0.17, smooth(0.9, 1.4, past)), 0];
      const VP = mul(lens(perspective(0.60, aspect, 0.1, 40), v, w, h), lookAt(eye, look, shake[2] * 0.004));
      const seen = lerp(0.62, 1, smooth(0.8, 1.2, past));

      film.begin(W, H, [0.0028, 0.0034, 0.0062]);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(roseVAO);
      rose.use({ uVP: VP, uAt: [0, -0.12, -1.15], uSize: 3.2, uTime: clock, uShow: bare ? 1 : smooth(0.20, 0.58, t), uDoor: match, uSpin: spin });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);

      gl.enable(gl.DEPTH_TEST);
      if (seen > 0 || bare) {
        gl.bindVertexArray(vao);
        const spacing = Math.min(7.4, Math.max(5, v.h / 96));          // css px between lines, so phones stay legible
        const perUnit = v.h / (2 * Math.tan(0.30) * dist);
        prog.use({ uVP: VP, uM: M, uEye: eye, uScan: scan, uMatch: match, uLines: perUnit / spacing, uTime: clock, uSeen: bare ? 1 : seen });
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
      }
      // the sheet of light, cut by the head
      const sheetOn = smooth(-1.98, -1.75, scan) * (1 - smooth(1.12, 1.31, scan));
      if (sheetOn > 0.01) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        gl.depthMask(false);
        gl.bindVertexArray(sheetVAO);
        sheet.use({ uVP: VP, uY: scan, uTime: clock, uGain: 0.62 * sheetOn });
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      name.draw({ VP, eye, at: [-name.gap * letter, -letter * 0.10, SIGN], size: letter, show: bare || past > 1.5 ? 0 : 1, ink: [0.80, 0.83, 0.90], side: [0.05, 0.06, 0.09], lines: 21, thick: 0.20, slices: 7 });
      gl.bindVertexArray(plain);
      film.end({ view: v, w, h, bloom: 0.95, cut: 0.68, flare: 0.30 + 0.55 * sheetOn + 0.4 * match * (1 - match) * 4, expose: 1.1, vignette: 0.6, time: now, fade, weave: dt ? 1 : 0, lift: [0.002, 0.005, 0.018] });

      const turnTo = ([x, y, z]) => [cy * x + sy * z, sy * sp * x + cp * y - cy * sp * z, -sy * cp * x + sp * y + cy * cp * z];
      const flat = (p) => project(VP, turnTo(p), w, h);
      const xs = hull.map(flat);
      return {
        aligned, match, w, h, scan, sheet: sheetOn, past,
        points: marks.map((m) => ({ ...flat(m), front: turnTo(m)[2] > 0.12 })),
        box: { x: Math.min(...xs.map((p) => p.x)), y: Math.min(...xs.map((p) => p.y)), r: Math.max(...xs.map((p) => p.x)), b: Math.max(...xs.map((p) => p.y)) },
      };
    },
  };
}
