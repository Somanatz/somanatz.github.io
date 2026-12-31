// SHL Recommender: 518 assessments hung in the dark where the project's own language model puts them.
// Near each other = similar meaning. A search flies in, and its ten closest cards step into focus.

import { FULL, FOCUS, openGL, program, compiled, attr, sizer, perspective, lookAt, mul, lens, handheld, filmFinish } from '../core/gl.js';
import { titleProgram, createTitle } from '../core/title.js';
import { lerp, smooth, clamp, idle } from '../core/scroll.js';

const SPREAD = [17, 10, 17];
const CARD = [1.5, 0.9];
const FOV = 0.86;

const CARDS_VS = `#version 300 es
in vec2 aPos; in vec3 iAt; in vec4 iTurn; in float iOn; in vec2 iShade;     // iShade: light that reaches it from the lamp, and from the room
uniform mat4 uVP; uniform vec3 uEye; uniform float uTime, uClear;
out vec2 vUV; out vec3 vW, vN; flat out vec2 vS; flat out vec2 vL;
void main() {
  float yaw = iTurn.x + sin(uTime * .23 + iTurn.z * 40.) * .07, pit = iTurn.y + sin(uTime * .19 + iTurn.z * 70.) * .03;
  vec3 r = vec3(cos(yaw), 0., -sin(yaw));
  vec3 n = vec3(sin(yaw) * cos(pit), sin(pit), cos(yaw) * cos(pit));
  vec3 u = cross(n, r);
  vec3 at = iAt + vec3(0., sin(uTime * .31 + iTurn.z * 60.) * .08, 0.);
  float near = smoothstep(uClear, uClear * 1.35 + 1.4, length(at - uEye)); // nothing brushes the lens, or hides the answers
  vec2 q = aPos * vec2(${CARD[0]}, ${CARD[1]}) * iOn * near;
  float curl = (iTurn.z - .35) * .42;                              // no card hangs perfectly flat
  vW = at + r * q.x + u * q.y + n * curl * (aPos.x * aPos.x * 4. - .33) * .30 * iOn * near; vN = normalize(n - r * curl * aPos.x * 1.5); vUV = aPos + .5; vS = iTurn.zw; vL = iShade;
  gl_Position = uVP * vec4(vW, 1.);
}`;
const CARDS_FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vW, vN; flat in vec2 vS; flat in vec2 vL; uniform vec3 uEye, uLamp; uniform float uDim; out vec4 o;
${FOCUS}
float hash(float p) { return fract(sin(p * 127.1) * 43758.5453); }
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
float bar(vec2 a, vec2 b, vec2 p, vec2 w) { vec2 e = smoothstep(a - w, a + w, p) * smoothstep(b + w, b - w, p); return e.x * e.y; }
void main() {
  vec3 to = uEye - vW; float d = length(to); to /= d;
  vec3 n = gl_FrontFacing ? vN : -vN;
  vec2 w = fwidth(vUV) * .7;
  float ink = bar(vec2(.08, .70), vec2(.42 + .42 * hash(vS.x), .82), vUV, w) * .86;
  for (int i = 0; i < 4; i++) { float y = .52 - float(i) * .12; ink += bar(vec2(.08, y), vec2(.55 + .37 * hash(vS.x + float(i) + 1.), y + .042), vUV, w) * .38; }
  ink *= gl_FrontFacing ? 1. : 0.;
  float close_ = smoothstep(.010, .002, max(w.x, w.y));
  vec3 stock = mix(vec3(.80, .79, .76), vec3(.74, .69, .58), hash(vS.x * 3.1) * .8) * (1. + (n2(vUV * vec2(90., 54.) + vS.x * 50.) - .5) * .10 * close_ + (n2(vUV * vec2(5., 3.) + vS.x * 20.) - .5) * .07);
  vec2 rim = min(vUV, 1. - vUV) * vec2(1.5, .9); stock *= 1. - .16 * smoothstep(.05, .0, min(rim.x, rim.y)) * close_;   // handled edges are darker
  vec3 paper = mix(stock, vec3(.05), ink);
  // a tungsten beam comes down from the upper left; everything else is lit by the dark blue of the room
  vec3 L = normalize(uLamp - vW);
  vec3 axis = normalize(vec3(.62, -.70, -.30));
  float cone = smoothstep(.80, .955, dot(-L, axis));
  float face = dot(n, L), key = (face > 0. ? face * .95 + .05 : -face * .20 + .03) * vL.x;     // lit from behind, a card only glows a little
  vec3 c = paper * (vec3(1.62, 1.12, .68) * key * cone * 2.1 + vec3(.040, .055, .095) * (.35 + .8 * abs(dot(n, to))) * vL.y);
  c += paper * vec3(.62, .60, .58) * abs(dot(n, to)) * exp(-d * .17) * .50 * mix(.6, 1., vL.y);
  c *= 1. / (1. + pow(d / 26., 3.));
  o = vec4(c * uDim + vec3(.0035, .0042, .0075), coc(d));
}`;

const BEAM_FS = `#version 300 es
precision highp float;
in vec2 v; uniform vec4 uTan; uniform vec3 uRight, uUp, uFwd, uEye, uLamp; uniform float uTime, uGain; out vec4 o;
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + 1.), f.x), f.y), f.z); }
void main() {
  vec2 p = v * 2. - 1.;
  vec3 dir = normalize(uFwd + uRight * (p.x - uTan.z) * uTan.x + uUp * (p.y - uTan.w) * uTan.y);
  vec3 axis = normalize(vec3(.62, -.70, -.30));
  float sum = 0., jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  for (int i = 0; i < 26; i++) {                                   // walk through the haze and add up what the lamp lights
    vec3 q = uEye + dir * (1.5 + (float(i) + jit) * 1.75);
    vec3 a = q - uLamp; float along = dot(a, axis);
    float r = length(a - axis * along), wide = along * .30 + .4;
    float in_ = smoothstep(wide, wide * .25, r) * step(0., along) * exp(-along * .030);
    if (in_ > .002) sum += in_ * (.35 + 1.1 * n3(q * .32 + vec3(uTime * .10, -uTime * .05, 0.)));
  }
  o = vec4(vec3(1., .70, .40) * sum * uGain, 0.);
}`;

const PICK_VS = `#version 300 es
in vec2 aPos; uniform mat4 uVP; uniform vec3 uAt, uR, uU; uniform vec2 uCell; out vec2 vUV, vC; out vec3 vW;
void main() { vec3 p = uAt + uR * aPos.x + uU * aPos.y; vW = p; vC = aPos + .5; vUV = (uCell + vec2(aPos.x + .5, .5 - aPos.y)) / vec2(2., 5.); gl_Position = uVP * vec4(p, 1.); }`;
const PICK_FS = `#version 300 es
precision highp float;
in vec2 vUV, vC; in vec3 vW; uniform sampler2D uSheet; uniform vec3 uEye; uniform float uLit; out vec4 o;
${FOCUS}
void main() { vec3 c = pow(texture(uSheet, vUV).rgb, vec3(2.2)); vec2 e = vC - vec2(.30, .85); c *= mix(vec3(1.06, 1., .90), vec3(.72, .74, .82), smoothstep(.1, 1.1, length(e))); o = vec4(c * uLit, coc(length(vW - uEye))); }`;

const GLOW_VS = `#version 300 es
in vec2 aPos; in vec4 iAt; uniform mat4 uVP; uniform vec3 uR, uU; out vec2 vC; out float vG;
void main() { vC = aPos * 2.; vG = iAt.w; gl_Position = uVP * vec4(iAt.xyz + (uR * aPos.x + uU * aPos.y) * abs(iAt.w), 1.); }`;
const GLOW_FS = `#version 300 es
precision highp float;
in vec2 vC; in float vG; uniform float uGain; uniform vec3 uInk; out vec4 o;
void main() { float d = length(vC); o = vec4(uInk * (exp(-d * d * 5.) * .9 + smoothstep(.30, .18, d) * 3.4) * uGain * smoothstep(1., .7, d), 0.); }`;
const LINE_VS = `#version 300 es
in vec4 aLine; uniform mat4 uVP; out float vA; void main() { vA = aLine.w; gl_Position = uVP * vec4(aLine.xyz, 1.); }`;
const LINE_FS = `#version 300 es
precision highp float; in float vA; uniform float uGain; out vec4 o; void main() { o = vec4(vec3(.03, .17, 1.) * uGain * vA, 0.); }`;

export async function create(canvas, { items, queries }) {
  const gl = openGL(canvas);
  if (!gl) return null;
  const size = sizer(canvas, 1.5);
  const film = filmFinish(gl, { soften: true });
  const cards = program(gl, CARDS_VS, CARDS_FS);
  const pick = program(gl, PICK_VS, PICK_FS);
  const glow = program(gl, GLOW_VS, GLOW_FS);
  const line = program(gl, LINE_VS, LINE_FS);
  const beam = program(gl, FULL, BEAM_FS);
  const ink = titleProgram(gl);
  await compiled(gl, [...film.programs, cards, pick, glow, line, beam, ink]);
  const name = await createTitle(gl, ink, 'SHL Recommender');

  const n = items.length;
  const home = items.map((it) => [it[2] * SPREAD[0], it[3] * SPREAD[1], it[4] * SPREAD[2]]);
  const rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const quad = new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]);
  const vao = () => { const v = gl.createVertexArray(); gl.bindVertexArray(v); return v; };
  const cardsVAO = vao();
  const STRIP = 8;
  attr(gl, cards, 'aPos', Float32Array.from({ length: (STRIP + 1) * 4 }, (_, k) => (k % 2 ? 0.5 - ((k >> 1) % 2) : (k >> 2) / STRIP - 0.5)), 2);
  attr(gl, cards, 'iAt', new Float32Array(home.flat()), 3, { each: 1 });
  attr(gl, cards, 'iTurn', new Float32Array(items.flatMap((it, i) => [(rnd(i, 1) - 0.5) * 1.3, (rnd(i, 2) - 0.5) * 0.6, rnd(i, 3), it[1]])), 4, { each: 1 });
  // shade: walk from every card towards the lamp and see how many others are in the way
  const LAMP = [-19, 24, 11];
  const shade = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const to = LAMP.map((c, k) => c - home[i][k]); const far = Math.hypot(...to); let lamp = 0; let room = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const a = home[j].map((c, k) => c - home[i][k]); const near = Math.hypot(...a);
      if (near < 2.6) room += (1 - near / 2.6) * 0.34;
      const along = (a[0] * to[0] + a[1] * to[1] + a[2] * to[2]) / far;
      if (along < 0.15) continue;
      const off = Math.sqrt(Math.max(0, near * near - along * along)); const soft = 0.52 + along * 0.05;
      if (off < soft * 1.5) lamp += clamp((soft * 1.5 - off) / soft) * 0.85 / (1 + along * 0.05);
    }
    shade.set([Math.exp(-lamp) * 0.94 + 0.06, Math.exp(-room)], i * 2);
  }
  attr(gl, cards, 'iShade', shade, 2, { each: 1 });
  const on = new Float32Array(n).fill(1);
  const onBuf = attr(gl, cards, 'iOn', on, 1, { each: 1, usage: gl.DYNAMIC_DRAW });
  const pickVAO = vao();
  attr(gl, pick, 'aPos', quad, 2);
  const TAIL = 18;
  const DUST = 130;
  const glowVAO = vao();
  attr(gl, glow, 'aPos', quad, 2);
  const glowAt = new Float32Array(Math.max(TAIL, DUST) * 4);
  const glowBuf = attr(gl, glow, 'iAt', glowAt, 4, { each: 1, usage: gl.DYNAMIC_DRAW });
  const lineVAO = vao();
  const lineBuf = attr(gl, line, 'aLine', new Float32Array(80), 4, { usage: gl.DYNAMIC_DRAW });
  const plain = vao();
  gl.bindVertexArray(null);

  // ---- the ten answers get real titles, printed on a sheet of cards
  const sheets = queries.map(() => null);
  function sheetFor(q) {
    if (sheets[q]) return sheets[q];
    const c = document.createElement('canvas');
    const cw = 600; const ch = 360;
    c.width = cw * 2; c.height = ch * 5;
    const x = c.getContext('2d');
    queries[q].top.forEach(([i, score], k) => {
      const ox = (k % 2) * cw; const oy = Math.floor(k / 2) * ch;
      const miss = queries[q].misses.includes(k);
      x.save(); x.beginPath(); x.rect(ox, oy, cw, ch); x.clip();
      x.fillStyle = '#f4f3f0'; x.fillRect(ox, oy, cw, ch);
      x.fillStyle = '#0b0b0d'; x.textBaseline = 'alphabetic';
      if ('fontStretch' in x) x.fontStretch = 'semi-expanded';
      x.font = '600 60px "Anek Latin", sans-serif'; x.letterSpacing = '-1.4px';
      const lines = wrap(x, items[i][0], cw - 84).slice(0, 3);
      lines.forEach((l, j) => {
        x.fillText(l, ox + 40, oy + 88 + j * 60);
        if (miss) { x.strokeStyle = '#0040ff'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); const y = oy + 70 + j * 60; const w = x.measureText(l).width; x.moveTo(ox + 32, y + 5); x.bezierCurveTo(ox + 32 + w * 0.3, y - 8, ox + 32 + w * 0.7, y + 10, ox + 50 + w, y - 4); x.stroke(); }
      });
      x.letterSpacing = '0px';
      if ('fontStretch' in x) x.fontStretch = 'normal';
      x.font = '500 38px "Anek Latin", sans-serif'; x.fillStyle = miss ? '#0040ff' : '#66666d';
      x.fillText(miss ? 'A miss' : `${k + 1}`, ox + 40, oy + ch - 36);
      x.textAlign = 'right'; x.fillText(score.toFixed(2), ox + cw - 40, oy + ch - 36);
      x.restore();
    });
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const ani = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ani) gl.texParameterf(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return (sheets[q] = tex);
  }
  // print the cards while nothing else is happening, not in the middle of a scroll
  (async () => { await document.fonts.load('600 60px "Anek Latin"').catch(() => {}); for (let k = 0; k < queries.length && !gl.isContextLost(); k++) { await idle(); sheetFor(k); } })();

  let now_ = 0;
  let q = 0;
  let last = -1;
  let since = -10;
  let mouse = [0, 0];

  function place(k, aspect) {
    // rows of cards that suit the shape of the picture at rest: [cards per row]
    const rows = aspect > 1.75 ? [5, 5] : aspect > 0.95 ? [3, 4, 3] : [2, 2, 2, 2, 2];
    let row = 0; let i = k;
    while (i >= rows[row]) i -= rows[row++];
    const most = Math.max(...rows);
    return { x: i - (rows[row] - 1) / 2, y: (rows.length - 1) / 2 - row, most, rows: rows.length };
  }

  const FAR = 42;
  const SIGN = 27;
  const A0 = -0.62;
  return {
    get query() { return q; },
    setQuery(next) { if (next !== q) { last = q; q = next; since = now_; } },
    frame({ t, view, rest = 0, pointer, dt, now, fade = 1, bare = false }) {
      now_ = now;
      const { w, h, W, H } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      const v = view ?? { x: 0, y: 0, w, h };
      const aspect = v.w / v.h;
      const clock = now % 900;
      mouse = mouse.map((m, i) => m + (pointer[i] - m) * (1 - Math.exp(-dt * 3)));
      const shake = dt ? handheld(clock) : [0, 0, 0];
      const fov = FOV * (aspect < 1 ? 1.28 : 1);

      // ---- camera: straight through the name, then round and in towards the search
      const at = queries[q].at.map((c, i) => c * SPREAD[i]);
      const s = clamp(t / 0.62);
      const dist = 15.5 + (FAR - 15.5) * (1 - s * s * (3 - 2 * s)) ** 2;
      const past = (FAR - dist) / (FAR - SIGN);
      const f = smooth(1.0, 1.72, past);
      const letter = Math.min(2.7, (0.84 * 2 * Math.tan(fov / 2) * aspect * (FAR - SIGN)) / name.width);
      const slide = lerp(-name.gap * letter, 0, smooth(0.05, 0.9, past));
      const ang = lerp(A0, 0.42, f) + mouse[0] * 0.09 * f + shake[0] * 0.004;
      const out = [Math.sin(ang), 0, Math.cos(ang)];
      const across = [Math.cos(ang), 0, -Math.sin(ang)];
      const eye = [out[0] * dist + across[0] * slide, lerp(1.7, 1.2, f) - mouse[1] * 0.8 + shake[1] * 0.07, out[2] * dist + across[2] * slide];
      const aim = [at[0] * 0.35, at[1] * 0.35, at[2] * 0.35];
      const ahead = [eye[0] - out[0] * 20, 1.7, eye[2] - out[2] * 20];
      const look = aim.map((c, i) => lerp(ahead[i], c, f));
      const V = lookAt(eye, look, lerp(0.0, 0, f) + shake[2] * 0.005 + Math.sin(f * Math.PI) * 0.09);
      const P_ = lens(perspective(fov, aspect, 0.1, 140), v, w, h);
      const VP = mul(P_, V);
      const R = [V[0], V[4], V[8]]; const U = [V[1], V[5], V[9]]; const F = [-V[2], -V[6], -V[10]];

      const come = smooth(0.60, 0.88, t);
      const swap = dt === 0 || now === 0 ? 1 : clamp((now - since) / 1.25);
      const ease = swap * swap * (3 - 2 * swap);
      const D = 8;
      // focus travels: the name, then the crowd, then the search, then the ten
      const toDot = Math.hypot(...at.map((c, i) => c - eye[i]));
      const focus = [lerp(lerp(lerp(FAR - SIGN, 15, smooth(0.5, 1.2, past)), toDot, smooth(0.36, 0.5, t)), D + 0.2, smooth(0.62, 0.8, t)), lerp(12, 7, come), lerp(26, 9, come)];
      const lampAt = [-19, 24, 11];

      on.fill(1);
      if (come > 0) for (const [i] of queries[q].top) on[i] = 0;
      if (last >= 0 && swap < 1 && come > 0) for (const [i] of queries[last].top) on[i] = 0;
      onBuf.set(on);

      film.begin(W, H, [0.0032, 0.0040, 0.0072], 1);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(cardsVAO);
      cards.use({ uVP: VP, uEye: eye, uLamp: lampAt, uTime: clock, uDim: lerp(1, 0.34, come), uClear: lerp(1.5, 10, come), uFocus: focus });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (STRIP + 1) * 2, n);

      name.draw({
        VP, eye, size: letter, show: bare || past > 1.5 ? 0 : 1, focus, thick: 0.10, slices: 4,
        at: [Math.sin(A0) * SIGN + Math.cos(A0) * -name.gap * letter, 1.62 - letter * 0.1, Math.cos(A0) * SIGN - Math.sin(A0) * -name.gap * letter],
        right: [Math.cos(A0), 0, -Math.sin(A0)], normal: [Math.sin(A0), 0, Math.cos(A0)], ink: [0.84, 0.80, 0.72], side: [0.16, 0.13, 0.10],
      });

      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      gl.depthMask(false);

      // ---- lamp light in the haze, and dust turning in it
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(plain);
      beam.use({ uRight: R, uUp: U, uFwd: F, uTan: [1 / P_[0], 1 / P_[5], -P_[8], -P_[9]], uEye: eye, uLamp: lampAt, uTime: clock, uGain: lerp(0.021, 0.0075, come) });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      if (dt) {
        for (let i = 0; i < DUST; i++) {
          const box = [16, 11, 15];
          const p = [0, 1, 2].map((a) => { const raw = rnd(i, a + 5) * box[a] + clock * (rnd(i, a + 9) - 0.5) * 0.34 - eye[a]; return (((raw % box[a]) + box[a]) % box[a]) - box[a] / 2 + eye[a] + F[a] * 7; });
          glowAt.set([...p, 0.030 + 0.045 * rnd(i, 3)], i * 4);
        }
        glowBuf.set(glowAt);
        gl.bindVertexArray(glowVAO);
        glow.use({ uVP: VP, uR: R, uU: U, uGain: 0.30 * (1 - come * 0.6), uInk: [1, 0.72, 0.44] });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DUST);
      }

      // ---- threads from the search to its ten neighbours
      const threads = smooth(0.53, 0.60, t) * (1 - smooth(0.68, 0.84, t));
      if (threads > 0.01) {
        const L = new Float32Array(80);
        queries[q].top.forEach(([i], k) => { const g = smooth(0.52 + k * 0.006, 0.58 + k * 0.006, t); L.set([...at, 1, ...at.map((c, a) => lerp(c, home[i][a], g)), 0.35], k * 8); });
        lineBuf.set(L);
        gl.bindVertexArray(lineVAO);
        line.use({ uVP: VP, uGain: threads * 2.2 });
        gl.drawArrays(gl.LINES, 0, 20);
      }

      // ---- the search itself: a blue comet, like the visitor's cursor
      const arrive = smooth(0.38, 0.555, t);
      if (arrive > 0 && come < 1) {
        const from = eye.map((c, a) => c + R[a] * 6.5 - U[a] * 3.2 + F[a] * 5);
        const path = (u) => { const c = clamp(u); return from.map((b, a) => { const mid = (b + at[a]) / 2 + U[a] * 3.8; return (1 - c) ** 2 * b + 2 * c * (1 - c) * mid + c * c * at[a]; }); };
        glowAt.fill(0);
        for (let k = 0; k < TAIL; k++) {
          const u = arrive - k * 0.013 * (1 - arrive * 0.6);
          if (u >= 0) glowAt.set([...path(u), k ? 0.85 * (1 - k / TAIL) : 2.3], k * 4);
        }
        glowBuf.set(glowAt);
        gl.bindVertexArray(glowVAO);
        glow.use({ uVP: VP, uR: R, uU: U, uGain: 1.35 * (1 - come), uInk: [0.02, 0.14, 1] });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, TAIL);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      // ---- the ten answers
      if (come > 0) {
        gl.bindVertexArray(pickVAO);
        const show = (set, amount) => {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, sheetFor(set));
          gl.bindVertexArray(pickVAO);
          for (let k = 9; k >= 0; k--) {
            const i = queries[set].top[k][0];
            const g = clamp(amount * 1.5 - k * 0.05);
            const e = g * g * (3 - 2 * g);
            const p = place(k, rest || aspect);
            const halfH = Math.tan(fov / 2) * D;
            const halfW = halfH * aspect;
            const cw = Math.min((halfW * 1.90) / (p.most * 1.07), (halfH * 1.60) / (p.rows * 1.10) / 0.6);
            const px = p.x * cw * 1.07; const py = p.y * cw * 0.6 * 1.12 + halfH * 0.05;
            const bow = D + 0.035 * px * px - Math.sin(e * Math.PI) * 1.8;
            const goal = eye.map((c, a) => c + R[a] * px + U[a] * py + F[a] * bow);
            const wob = Math.sin(now * 0.7 + k) * 0.025 * e;
            const yaw = lerp((rnd(i, 1) - 0.5) * 1.15, -px * 0.05 + mouse[0] * 0.09, e);
            const spin = (1 - e) * (k % 2 ? 1 : -1) * Math.sin(e * Math.PI) * 1.5;
            const sizeK = lerp(CARD[0], cw, e);
            const c = Math.cos(yaw + spin); const sn = Math.sin(yaw + spin);
            const r = R.map((b, a) => (b * c + F[a] * sn) * sizeK);
            const u = U.map((b) => b * sizeK * 0.6);
            pick.use({ uVP: VP, uSheet: 0, uAt: home[i].map((b, a) => lerp(b, goal[a], e) + U[a] * wob), uR: r, uU: u, uCell: [k % 2, Math.floor(k / 2)], uLit: lerp(0.35, 0.82, e), uEye: eye, uFocus: focus });
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
        };
        if (last >= 0 && swap < 1) show(last, come * (1 - ease));
        show(q, come * (last >= 0 ? ease : 1));
      }
      gl.bindVertexArray(plain);
      film.end({
        view: v, w, h, time: now, fade, weave: dt ? 1 : 0, bloom: 0.75, cut: 0.85, flare: lerp(0.5, 0.12, come), blur: lerp(13, 9, come),
        expose: 1.08, vignette: lerp(0.95, 0.5, come), lift: [0.004, 0.006, 0.018], gain: [1.02, 1.0, 0.97],
      });
      return { come, arrive, past };
    },
  };
}

function wrap(x, text, width) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (x.measureText(next).width > width && line) { out.push(line); line = word; } else line = next;
  }
  out.push(line);
  return out;
}
