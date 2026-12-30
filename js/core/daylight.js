// Window light on the page: panes and leaves thrown across the paper from wherever the sun is for this visitor.
// Drawn tiny and stretched, which is also what makes the shadows soft.

import { FULL, openGL, program, compiled } from './gl.js';
import { motion } from './motion.js';

const FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform float uAspect, uTime, uScroll, uTilt, uGain; uniform vec3 uShade, uGlow;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float pane(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * smoothstep(b + s, b - s, x); }
float window_(vec2 q) {
  float s = .030 + .022 * (q.y + 1.);                              // softer the further it has travelled
  float x = 0., y = 0.;
  for (int i = 0; i < 3; i++) x += pane(q.x, -1. + float(i) * .70, -.42 + float(i) * .70, s);
  for (int i = 0; i < 4; i++) y += pane(q.y, -1.5 + float(i) * .78, -.80 + float(i) * .78, s);
  return min(x, 1.) * min(y, 1.);
}
void main() {
  vec2 p = (v - .5) * vec2(uAspect, 1.);
  float c = cos(uTilt), s = sin(uTilt);
  vec2 q = mat2(c, -s, s, c) * p;
  q.x += q.y * uTilt * 1.15;
  q = q * vec2(1.55, 1.75) + vec2(-.34 * sign(uTilt), uScroll);
  vec2 sway = vec2(sin(uTime * .33) * .035 + sin(uTime * .81) * .012, sin(uTime * .27 + 1.) * .02);
  float light = window_(q) + window_(q * vec2(1., 1.) + vec2(2.35 * sign(uTilt), .35)) * .75;
  float leaf = n2(q * 2.3 + sway * 3.) * .55 + n2(q * 5.1 + sway * 7. + 4.) * .30 + n2(q * 11. + sway * 12.) * .15;
  light *= 1. - .82 * smoothstep(.47, .66, leaf + .10 * q.x);
  float shade = (1. - clamp(light, 0., 1.)) * uGain;
  vec3 col = uShade * shade + uGlow * light * uGain * .42;
  o = vec4(col, shade + light * uGain * .42);
}`;

const HOURS = {
  morning: { tilt: 0.52, gain: 0.085, shade: [0.20, 0.17, 0.30], glow: [1.0, 0.80, 0.50] },
  afternoon: { tilt: 0.26, gain: 0.070, shade: [0.16, 0.17, 0.22], glow: [1.0, 0.95, 0.84] },
  evening: { tilt: -0.60, gain: 0.105, shade: [0.24, 0.14, 0.26], glow: [1.0, 0.62, 0.32] },
  night: { tilt: -0.36, gain: 0.115, shade: [0.07, 0.09, 0.20], glow: [0.74, 0.84, 1.0] },
};

export async function startDaylight(part) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'daylight' });
  canvas.setAttribute('aria-hidden', 'true');
  const gl = openGL(canvas, { alpha: true });
  if (!gl) return;
  const prog = program(gl, FULL, FS);
  await compiled(gl, [prog]);
  document.body.prepend(canvas);
  const { tilt, gain, shade, glow } = HOURS[part];
  let last = -1;
  let y = scrollY;
  let ease = 0;
  function draw(ms) {
    if (gl.isContextLost()) return;
    if (motion.on) requestAnimationFrame(draw);
    if (ms - last < 40 || document.hidden) return;                 // 25 frames a second is plenty for a shadow
    const dt = last < 0 ? 0 : (ms - last) / 1000;
    last = ms;
    const w = 300;
    const h = Math.max(2, Math.round((w * innerHeight) / innerWidth));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    y += (scrollY - y) * (1 - Math.exp(-dt * 5));
    ease = Math.min(1, ease + dt / 2.2);
    gl.viewport(0, 0, w, h);
    prog.use({ uAspect: w / h, uTime: motion.on ? ms / 1000 : 0, uScroll: ((y / innerHeight) * 0.13) % 0.78 - 0.2, uTilt: tilt, uGain: gain * (motion.on ? ease * ease * (3 - 2 * ease) : 1), uShade: shade, uGlow: glow });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(draw);
  motion.onChange(() => requestAnimationFrame(draw));
  addEventListener('resize', () => { if (!motion.on) requestAnimationFrame(draw); });
}
