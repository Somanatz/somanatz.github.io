// FaceLock: a head drawn only in light, the way a banknote engraves a portrait.
// The head is a formula, not a scan of anyone.

import { openGL, program, compiled, attr, sizer, perspective, lookAt, mul, project, filmFinish } from '../core/gl.js';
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
in vec3 vP, vN, vW; uniform vec3 uEye; uniform float uScan, uMatch, uLines, uTime; out vec4 o;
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
  o = vec4(c, 1.);
}`;

export async function create(canvas) {
  const gl = openGL(canvas);
  if (!gl) return null;
  const size = sizer(canvas, 2);
  const film = filmFinish(gl);
  const prog = program(gl, VS, FS);
  await compiled(gl, [...film.programs, prog]);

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
  gl.bindVertexArray(null);
  const plain = gl.createVertexArray();

  const marks = POINTS.map(([phi, y]) => { const R = radius(phi, y) + 0.004; return [Math.sin(phi) * R, y, Math.cos(phi) * R]; });
  const hull = [];
  for (let y = -0.98; y <= 0.62; y += 0.2) for (const p of [-1.15, -0.6, 0, 0.6, 1.15]) { const R = radius(p, y); hull.push([Math.sin(p) * R, y, Math.cos(p) * R]); }

  let turn = [0, 0];
  let match = 0;
  return {
    frame({ t, pointer, dt, now, fade = 1 }) {
      const { w, h, W, H, dpr } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      turn = turn.map((v, i) => v + (pointer[i] - v) * (1 - Math.exp(-dt * 5)));

      const face = smooth(0.30, 0.60, t);                               // comes round to face the camera
      const yaw = lerp(-1.12, 0, face) + turn[0] * lerp(0.25, 0.95, face) + Math.sin(now * 0.5) * 0.02;
      const pitch = lerp(0.10, 0, face) + turn[1] * 0.24;
      const scan = lerp(-2.0, 1.25, smooth(0.0, 0.40, t));
      const aligned = Math.abs(yaw) < 0.42;
      const goal = t > 0.74 && aligned ? 1 : 0;
      match += (goal - match) * (dt ? 1 - Math.exp(-dt * (goal ? 2.0 : 5)) : 1);
      if (Math.abs(goal - match) < 0.002) match = goal;

      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const M = new Float32Array([cy, sy * sp, -sy * cp, 0, 0, cp, sp, 0, sy, -cy * sp, cy * cp, 0, 0, 0, 0, 1]);
      const aspect = W / H;
      const far = lerp(5.1, 4.7, smooth(0.2, 0.7, t)) * Math.max(1, 0.86 / aspect);
      const eye = [0, 0.02, far];
      const VP = mul(perspective(0.60, aspect, 0.1, 30), lookAt(eye, [0, -0.17, 0]));

      film.begin(W, H, [0.004, 0.0045, 0.006]);
      gl.enable(gl.DEPTH_TEST);
      gl.bindVertexArray(vao);
      const spacing = Math.min(7.4, Math.max(5, h / 96));                        // css px between lines, so phones stay legible
      const perUnit = h / (2 * Math.tan(0.30) * far);
      prog.use({ uVP: VP, uM: M, uEye: eye, uScan: scan, uMatch: match, uLines: perUnit / spacing, uTime: now });
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(plain);
      film.end({ bloom: 0.75, cut: 0.7, expose: 1.1, vignette: 0.55, time: now, fade });

      const spin = ([x, y, z]) => [cy * x + sy * z, sy * sp * x + cp * y - cy * sp * z, -sy * cp * x + sp * y + cy * cp * z];
      const flat = (p) => project(VP, spin(p), w, h);
      const xs = hull.map(flat);
      return {
        aligned, match, w, h, dpr,
        points: marks.map((m) => ({ ...flat(m), front: spin(m)[2] > 0.12 })),
        box: { x: Math.min(...xs.map((p) => p.x)), y: Math.min(...xs.map((p) => p.y)), r: Math.max(...xs.map((p) => p.x)), b: Math.max(...xs.map((p) => p.y)) },
      };
    },
  };
}
