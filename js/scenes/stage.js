// Quizify: a theatre. The curtain opens as you scroll, and the lights react to the answers.

import { FULL, openGL, program, compiled, sizer } from '../core/gl.js';
import { lerp, smooth, clamp } from '../core/scroll.js';

const FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform vec2 uRes, uMouse; uniform float uTime, uOpen, uRight, uWrong, uFade;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= .5; } return s; }

const float FLOOR = -.52;

// light from a lamp above, spreading into a cone through haze
float cone(vec2 p, vec2 from, vec2 to, float r0, float r1) {
  vec2 d = to - from; float t = clamp(dot(p - from, d) / dot(d, d), 0., 1.2);
  float w = mix(r0, r1, t), x = length(p - from - d * t);
  return exp(-pow(x / w, 2.) * 1.7) * mix(1., .34, t) * smoothstep(1.18, .95, t);
}
void main() {
  float A = uRes.x / uRes.y;
  vec2 p = (v * 2. - 1.) * vec2(A, 1.);
  float tall = smoothstep(1.2, .7, A);
  float mood = 1. - .72 * uWrong;
  vec3 lamp = mix(vec3(1., .80, .56), vec3(.36, .54, 1.), uRight) * mood;
  vec2 pool = vec2(uMouse.x * .10, FLOOR - .20);
  float half_ = min(A * .78, 1.05);

  // back wall and floor
  vec3 c = vec3(.010, .0075, .010);
  float haze = .55 + .9 * fbm(p * 1.4 + vec2(uTime * .035, -uTime * .02));
  c += lamp * .055 * exp(-pow(length((p - vec2(0., .1)) * vec2(.8 / half_, 1.)), 2.) * 1.3) * uOpen;
  if (p.y < FLOOR) {
    float z = .42 / (FLOOR - p.y + .10);
    vec2 f = vec2(p.x * z, z * 2.4);
    float board = floor(f.x * 4.5);
    float grain = fbm(vec2(f.x * 34. + board * 9., f.y * 2.6 + board)) * .5 + .5 * n2(vec2(f.x * 90., f.y * 6. + board * 3.));
    float gap = smoothstep(.0, .05, abs(fract(f.x * 4.5) - .5) - .455);
    vec3 wood = mix(vec3(.13, .062, .030), vec3(.27, .145, .072), grain) * (1. - .75 * gap);
    float d = length((p - pool) / vec2(half_, .26));
    float lit = exp(-d * d * 1.5) * 1.5 + .05;
    c = wood * lamp * lit * uOpen;
    c += lamp * .05 * exp(-d * d * .8) * uOpen;
  }

  // curtain: two halves that bunch up as they part
  float side = p.x < 0. ? -1. : 1.;
  float edge = mix(0., A * mix(.80, .93, tall), uOpen);
  float sway = (sin(uTime * .55 + p.y * 1.7 + side) * .006 + sin(uTime * .9 + p.y * 3.1) * .003) * (1. - p.y * .5);
  float drape = edge + sway + uOpen * .06 * pow(max(0., .25 - p.y * .5), 1.5);
  float across = (abs(p.x) - drape) / max(A - drape, .02);
  if (across > 0.) {
    float s = across * 11.5 + side * .35 + fbm(vec2(across * 3., p.y * .5)) * .55;
    float ph = s * 6.2831853;
    float hgt = sin(ph) + .34 * sin(ph * 2.31 + 1.1) + .10 * sin(ph * 5.2);
    float slope = cos(ph) + .78 * cos(ph * 2.31 + 1.1) + .5 * cos(ph * 5.2);
    vec3 n = normalize(vec3(-slope * .82 * side, .05, 1.));
    vec3 L1 = normalize(vec3(-p.x * .9, .85, .75)), L2 = normalize(vec3(side * -.95, -.35, .45));
    float dif = pow(max(dot(n, L1), 0.), 1.4), foot = max(dot(n, L2), 0.);
    float sheen = pow(1. - abs(n.z), 2.) * .55;
    float ao = smoothstep(-1.5, 1.1, hgt);
    vec3 velvet = mix(vec3(.20, .006, .012), vec3(.62, .030, .034), .5 + .5 * n2(vec2(p.y * 160., s * 30.)) * .5);
    float fall = mix(.32, 1., smoothstep(-1.05, 1., p.y)) * mix(1., .72, uOpen);
    vec3 k = velvet * (dif * 1.0 + sheen * .7) * ao * fall * mix(vec3(1., .86, .72), lamp, .55) * 1.55;
    k += velvet * foot * ao * lamp * exp(-pow((p.y - FLOOR) / .55, 2.)) * .85 * uOpen;
    float hem = FLOOR - .30 + .012 * sin(ph);
    float gold = smoothstep(hem + .085, hem + .078, p.y) * smoothstep(hem, hem + .006, p.y);
    k = mix(k, vec3(.92, .60, .20) * (.10 + .95 * dif * ao) * (.7 + .3 * sin(ph * 9.)), gold);
    float on = smoothstep(hem - .004, hem + .002, p.y);
    c = mix(c, k, on * smoothstep(0., .006, across * (A - drape)));
    c *= mix(1., .35 + .65 * smoothstep(0., .02, across), on);
  } else {
    c *= mix(1., smoothstep(0., .22, -across * max(A - drape, .02)), .75 * step(FLOOR - .1, p.y));  // the curtain's shadow on the wall
  }

  // beams
  float b = cone(p, vec2(-.62 * half_, 1.55), pool + vec2(.06, 0.), .05, .40 * half_) + cone(p, vec2(.62 * half_, 1.55), pool - vec2(.06, 0.), .05, .40 * half_) + cone(p, vec2(0., 1.75), pool, .08, .62 * half_) * .8;
  c += lamp * b * haze * .125 * uOpen;
  vec2 q = p * 22. + vec2(uTime * .16, uTime * .10);
  float mote = step(.986, hash(floor(q))) * smoothstep(.16, .0, length(fract(q) - .3 - .4 * hash(floor(q) + 3.)));
  c += lamp * mote * b * .55 * (.5 + .5 * sin(uTime * 2. + hash(floor(q)) * 40.)) * uOpen;

  c *= mix(1., smoothstep(1.55, .35, length(p / vec2(A, 1.))), .75);
  c *= 1.75;
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .026;
  o = vec4(c * uFade, 1.);
}`;

export async function create(canvas) {
  const gl = openGL(canvas);
  if (!gl) return null;
  const size = sizer(canvas, 1.25);
  const prog = program(gl, FULL, FS);
  await compiled(gl, [prog]);
  let mouse = [0, 0];
  let right = 0;
  let wrong = 0;
  return {
    frame({ t, pointer, dt, now, mood = '', fade = 1 }) {
      const { w, W, H } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      mouse = mouse.map((v, i) => v + (pointer[i] - v) * (1 - Math.exp(-dt * 3)));
      const k = dt ? 1 - Math.exp(-dt * 5) : 1;
      right = lerp(right, mood === 'right' ? 1 : 0, k);
      wrong = lerp(wrong, mood === 'wrong' ? 1 : 0, k);
      const open = smooth(0.02, 0.42, t);
      gl.viewport(0, 0, W, H);
      prog.use({ uRes: [W, H], uMouse: mouse, uTime: now, uOpen: open, uRight: right, uWrong: clamp(wrong), uFade: fade });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return { open };
    },
  };
}
