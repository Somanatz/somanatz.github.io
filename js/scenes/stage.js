// Quizify: a theatre. The name is thrown onto the closed curtain, the curtain opens as you scroll,
// the lamps strike one after another, and the lights react to the answers.

import { FULL, openGL, program, compiled, sizer, handheld, filmFinish } from '../core/gl.js';
import { lerp, smooth, clamp } from '../core/scroll.js';

const FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform vec4 uView; uniform vec2 uMouse, uSway; uniform float uAspect, uTime, uOpen, uRight, uWrong, uPush, uName, uNameW; uniform vec4 uLamp; uniform sampler2D uWord;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
const float FLOOR = -.52;

// light from a lamp above, spreading into a cone through haze
float cone(vec2 p, vec2 from, vec2 to, float r0, float r1) {
  vec2 d = to - from; float t = clamp(dot(p - from, d) / dot(d, d), 0., 1.2);
  float w = mix(r0, r1, t), x = length(p - from - d * t);
  return exp(-pow(x / w, 2.) * 1.7) * mix(1., .30, t) * smoothstep(1.18, .95, t);
}
float word(vec2 p) {                                               // the project's name as a lantern slide
  vec2 uv = p / vec2(uNameW, uNameW * .1535) * .5 + .5;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return 0.;
  return texture(uWord, vec2(uv.x, 1. - uv.y)).r;
}
void main() {
  float A = uAspect;
  vec2 p = ((v - uView.xy) / uView.zw * 2. - 1.) * vec2(A, 1.);
  p = (p + uSway) / uPush;                                         // the camera leans in
  float tall = smoothstep(1.2, .7, A);
  float mood = 1. - .72 * uWrong;
  vec3 lamp = mix(vec3(1., .78, .52), vec3(.30, .48, 1.), uRight) * mood;
  vec2 pool = vec2(uMouse.x * .16, FLOOR - .20);
  float half_ = min(A * .78, 1.05);
  float lit3 = (uLamp.x + uLamp.y + uLamp.z) / 3.;

  // back wall and floor
  vec3 c = vec3(.0055, .0040, .0060);
  float haze = .45 + 1.05 * fbm(p * 1.4 + vec2(uTime * .035, -uTime * .02));
  float brick = .82 + .18 * n2(p * vec2(9., 22.));
  c += lamp * .050 * brick * exp(-pow(length((p - vec2(0., .1)) * vec2(.8 / half_, 1.)), 2.) * 1.3) * lit3;
  if (p.y < FLOOR) {
    float z = .42 / (FLOOR - p.y + .10);
    vec2 f = vec2(p.x * z, z * 2.4);
    float board = floor(f.x * 4.5);
    float grain = fbm(vec2(f.x * 34. + board * 9., f.y * 2.6 + board)) * .5 + .5 * n2(vec2(f.x * 90., f.y * 6. + board * 3.));
    float gap = smoothstep(.0, .05, abs(fract(f.x * 4.5) - .5) - .455);
    vec3 wood = mix(vec3(.105, .046, .021), vec3(.25, .125, .058), grain) * (1. - .78 * gap);
    float d = length((p - pool) / vec2(half_, .26));
    float lit = exp(-d * d * 1.5) * 1.75 + .03;
    c = wood * lamp * lit * lit3;
    c += lamp * .075 * exp(-d * d * .8) * lit3 * (.6 + .6 * grain); // varnish shine
    // the front of the stage, with a row of footlights along it and the dark pit below
    float foot = abs(fract(p.x * 3.2) - .5), front = -.775, row = step(abs(p.x), min(A, 2.0) * .9);
    c *= smoothstep(front - .035, front - .015, p.y);
    vec2 fl = vec2(foot / 3.2, p.y - front);
    c += vec3(1., .46, .14) * row * uLamp.w * mood * (exp(-dot(fl, fl) * 900.) * 5. + exp(-pow((p.y - front - .02) / .10, 2.)) * exp(-pow(foot / .30, 2.)) * .42);
  }

  // curtain: two halves that bunch up as they part
  float side = p.x < 0. ? -1. : 1.;
  float edge = mix(-.012, A * mix(.84, .95, tall), uOpen);
  float sway = (sin(uTime * .55 + p.y * 1.7 + side) * .006 + sin(uTime * .9 + p.y * 3.1) * .003) * (1. - p.y * .5) * smoothstep(0., .06, uOpen + .04);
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
    vec3 velvet = mix(vec3(.16, .004, .009), vec3(.52, .020, .026), .5 + .5 * n2(vec2(p.y * 160., s * 30.)) * .5);
    float fall = mix(.22, 1., smoothstep(-1.05, 1., p.y)) * mix(.62, .66, uOpen);
    vec3 k = velvet * (dif + sheen * .7) * ao * fall * mix(vec3(1., .84, .68), lamp, .55) * 1.5;
    k += velvet * foot * ao * lamp * exp(-pow((p.y - FLOOR) / .55, 2.)) * .95 * lit3;
    k += velvet * vec3(1., .62, .34) * ao * exp(-(p.y + .78) * 2.6) * 1.1 * uLamp.w * mood;   // footlights from below
    // the lantern slide bends over the folds and catches their edges
    float slide = word(p * vec2(1., 1.) + vec2(hgt * .0055 * side, hgt * .004) + vec2(0., -.02));
    float halo = word(p * .985) * .0;
    float beam_ = exp(-pow(length(p * vec2(.62 / max(uNameW, .1) * .9, 1.5)), 2.) * 1.2);
    k += (velvet * 1.6 + vec3(.34, .28, .22)) * (slide * (.42 + .9 * dif) * ao + halo) * 2.0 * uName;
    k += velvet * beam_ * (.25 + dif) * ao * .75 * uName;
    float hem = FLOOR - .30 + .012 * sin(ph);
    float gold = smoothstep(hem + .085, hem + .078, p.y) * smoothstep(hem, hem + .006, p.y);
    k = mix(k, vec3(.92, .56, .17) * (.08 + .95 * dif * ao + .5 * uLamp.w) * (.7 + .3 * sin(ph * 9.)), gold);
    float on = smoothstep(hem - .004, hem + .002, p.y);
    c = mix(c, k, on * smoothstep(0., .006, across * (A - drape)));
    c *= mix(1., .35 + .65 * smoothstep(0., .02, across), on);
  } else {
    c *= mix(1., smoothstep(0., .22, -across * max(A - drape, .02)), .75 * step(FLOOR - .1, p.y));
  }

  // beams, each on its own switch
  float b = cone(p, vec2(-.66 * half_, 1.55), pool + vec2(.06, 0.), .05, .40 * half_) * uLamp.x
          + cone(p, vec2(.66 * half_, 1.55), pool - vec2(.06, 0.), .05, .40 * half_) * uLamp.y
          + cone(p, vec2(0., 1.75), pool, .08, .62 * half_) * .85 * uLamp.z;
  c += lamp * b * haze * .150;
  c += vec3(1., .86, .66) * cone(p, vec2(0., 3.2), vec2(0., -.02), .02, uNameW * .75) * (.35 + .5 * haze) * .045 * uName; // lantern beam
  vec2 q = p * 22. + vec2(uTime * .16, uTime * .10);
  float mote = step(.984, hash(floor(q))) * smoothstep(.16, .0, length(fract(q) - .3 - .4 * hash(floor(q) + 3.)));
  c += lamp * mote * (b + uName * .3) * .9 * (.5 + .5 * sin(uTime * 2. + hash(floor(q)) * 40.));
  // the lamps themselves, hanging just inside the picture
  for (int i = 0; i < 3; i++) { vec2 at = vec2((i == 0 ? -.66 : i == 1 ? .66 : 0.) * half_, i == 2 ? 1.02 : .93); float on = i == 0 ? uLamp.x : i == 1 ? uLamp.y : uLamp.z; float d = length((p - at) * vec2(1., 1.5)); c += lamp * on * (smoothstep(.030, .012, d) * 6. + exp(-d * 17.) * .55); }
  // gold leaf falls for a right answer
  vec2 g = vec2(p.x * 7. + sin(p.y * 3. + uTime) * .3, p.y * 7. + uTime * 2.1); vec2 gi = floor(g);
  float leaf = step(.90, hash(gi + 11.)) * smoothstep(.20, .10, length((fract(g) - .5 - (hash(gi) - .5) * .4) * vec2(1., .5 + 1.5 * abs(sin(uTime * 5. + hash(gi) * 30.)))));
  c += vec3(1.6, .95, .28) * leaf * uRight * smoothstep(-.9, .2, p.y + .5) * .8;
  o = vec4(max(c, 0.) * 1.35, 1.);
}`;

export async function create(canvas) {
  const gl = openGL(canvas);
  if (!gl) return null;
  const size = sizer(canvas, 1.25);
  const film = filmFinish(gl, { depth: false });
  const prog = program(gl, FULL, FS);
  await compiled(gl, [...film.programs, prog]);

  // the lantern slide
  await document.fonts.load('720 200px "Anek Latin"').catch(() => {});
  const c = document.createElement('canvas');
  c.width = 1400; c.height = 215;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  if ('fontStretch' in x) x.fontStretch = 'expanded';
  if ('letterSpacing' in x) x.letterSpacing = '-7px';
  x.font = '720 250px "Anek Latin", sans-serif';
  const fit = Math.min(1, 1340 / x.measureText('Quizify').width);
  x.font = `720 ${Math.floor(Math.min(250 * fit, 232))}px "Anek Latin", sans-serif`;
  x.fillText('Quizify', c.width / 2, 164);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  let mouse = [0, 0];
  let right = 0;
  let wrong = 0;
  const strike = (t, at) => { const k = clamp((t - at) / 0.05); return k <= 0 ? 0 : k >= 1 ? 1 : k < 0.35 ? 1.5 * k / 0.35 : 1.5 - 0.5 * ((k - 0.35) / 0.65); }; // a lamp flares, then settles
  return {
    frame({ t, view, pointer, dt, now, mood = '', fade = 1, bare = false }) {
      const { w, h, W, H } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      const v = view ?? { x: 0, y: 0, w, h };
      const aspect = v.w / v.h;
      const clock = now % 900;
      mouse = mouse.map((m, i) => m + (pointer[i] - m) * (1 - Math.exp(-dt * 3)));
      const k = dt ? 1 - Math.exp(-dt * 5) : 1;
      right = lerp(right, mood === 'right' ? 1 : 0, k);
      wrong = lerp(wrong, mood === 'wrong' ? 1 : 0, k);
      const open = smooth(0.36, 0.86, t);
      const shake = dt ? handheld(clock) : [0, 0, 0];
      film.begin(W, H);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      prog.use({
        uView: [v.x / w, 1 - (v.y + v.h) / h, v.w / w, v.h / h], uAspect: aspect, uMouse: mouse, uSway: [shake[0] * 0.004 + mouse[0] * 0.012, shake[1] * 0.003],
        uTime: clock, uOpen: open, uRight: right, uWrong: clamp(wrong), uPush: lerp(1.0, 1.09, smooth(0, 1, t)), uWord: 0,
        uName: bare ? 0 : smooth(0.0, 0.10, t + 0.04) * (1 - smooth(0.33, 0.46, t)), uNameW: Math.min(aspect * 0.80, 1.55),
        uLamp: bare ? [1, 1, 1, 1] : [strike(t, 0.50), strike(t, 0.58), strike(t, 0.68), smooth(0.40, 0.55, t)],
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      film.end({ view: v, w, h, bloom: 1.0, cut: 0.75, flare: 0.5, expose: 1.05, vignette: 0.8, time: now, fade, weave: dt ? 1 : 0, lift: [0.010, 0.003, 0.008], gain: [1.03, 0.99, 0.96] });
      return { open, lamps: [0.50, 0.58, 0.68].filter((x) => t > x).length };
    },
  };
}
