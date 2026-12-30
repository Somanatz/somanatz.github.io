// SHL Recommender: 518 assessments hung in space where the project's own language model puts them.
// Near each other = similar meaning. A search flies in, and its ten closest cards step forward.

import { openGL, program, compiled, attr, sizer, perspective, lookAt, mul, filmFinish } from '../core/gl.js';
import { lerp, smooth, clamp } from '../core/scroll.js';

const SPREAD = [17, 10, 17];
const CARD = [1.5, 0.9];

const CARDS_VS = `#version 300 es
in vec2 aPos; in vec3 iAt; in vec4 iTurn; in float iOn;
uniform mat4 uVP; uniform vec3 uEye; uniform float uTime, uClear;
out vec2 vUV; out vec3 vW, vN; flat out vec2 vS;
void main() {
  float yaw = iTurn.x + sin(uTime * .23 + iTurn.z * 40.) * .05, pit = iTurn.y;
  vec3 r = vec3(cos(yaw), 0., -sin(yaw));
  vec3 n = vec3(sin(yaw) * cos(pit), sin(pit), cos(yaw) * cos(pit));
  vec3 u = cross(n, r);
  vec3 at = iAt + vec3(0., sin(uTime * .31 + iTurn.z * 60.) * .06, 0.);
  float near = smoothstep(uClear, uClear * 1.35 + 1.4, length(at - uEye)); // nothing brushes the lens, or hides the answers
  vec2 q = aPos * vec2(${CARD[0]}, ${CARD[1]}) * iOn * near;
  vW = at + r * q.x + u * q.y; vN = n; vUV = aPos + .5; vS = iTurn.zw;
  gl_Position = uVP * vec4(vW, 1.);
}`;
const CARDS_FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vW, vN; flat in vec2 vS; uniform vec3 uEye; uniform float uDim; out vec4 o;
float hash(float p) { return fract(sin(p * 127.1) * 43758.5453); }
float bar(vec2 a, vec2 b, vec2 p, vec2 w) { vec2 e = smoothstep(a - w, a + w, p) * smoothstep(b + w, b - w, p); return e.x * e.y; }
void main() {
  vec3 to = uEye - vW; float d = length(to); to /= d;
  vec3 n = gl_FrontFacing ? vN : -vN;
  vec2 w = fwidth(vUV) * .7;
  float ink = bar(vec2(.08, .70), vec2(.42 + .42 * hash(vS.x), .82), vUV, w) * .86;
  for (int i = 0; i < 4; i++) { float y = .52 - float(i) * .12; ink += bar(vec2(.08, y), vec2(.55 + .37 * hash(vS.x + float(i) + 1.), y + .042), vUV, w) * .38; }
  ink *= gl_FrontFacing ? 1. : 0.;
  vec3 c = mix(vec3(.82, .84, .88), vec3(.05), ink);
  float key = max(dot(n, normalize(vec3(-.45, .75, .62))), 0.);
  c *= .10 + .62 * abs(dot(n, to)) + .55 * key;
  c *= 1. / (1. + pow(d / 11.5, 2.6)) * 1.45;
  o = vec4(c * uDim + vec3(.004, .005, .008), 1.);
}`;

const PICK_VS = `#version 300 es
in vec2 aPos; uniform mat4 uVP; uniform vec3 uAt, uR, uU; uniform vec2 uCell; out vec2 vUV; out vec2 vC;
void main() { vec3 p = uAt + uR * aPos.x + uU * aPos.y; vC = aPos + .5; vUV = (uCell + vec2(aPos.x + .5, .5 - aPos.y)) / vec2(2., 5.); gl_Position = uVP * vec4(p, 1.); }`;
const PICK_FS = `#version 300 es
precision highp float;
in vec2 vUV, vC; uniform sampler2D uSheet; uniform float uLit; out vec4 o;
void main() { vec3 c = pow(texture(uSheet, vUV).rgb, vec3(2.2)); vec2 e = abs(vC - .5) * 2.; o = vec4(c * uLit * (1. - .16 * dot(e, e) * .5), 1.); }`;

const GLOW_VS = `#version 300 es
in vec2 aPos; uniform mat4 uVP; uniform vec3 uAt, uR, uU; uniform float uSize; out vec2 vC;
void main() { vC = aPos * 2.; gl_Position = uVP * vec4(uAt + (uR * aPos.x + uU * aPos.y) * uSize, 1.); }`;
const GLOW_FS = `#version 300 es
precision highp float;
in vec2 vC; uniform float uGain; out vec4 o;
void main() { float d = length(vC); float core = smoothstep(.34, .26, d); o = vec4((vec3(.02, .13, 1.) * exp(-d * d * 5.) * 1.1 + vec3(.05, .22, 1.) * core * 1.6) * uGain * smoothstep(1., .7, d), 0.); }`;
const LINE_VS = `#version 300 es
in vec4 aLine; uniform mat4 uVP; out float vA; void main() { vA = aLine.w; gl_Position = uVP * vec4(aLine.xyz, 1.); }`;
const LINE_FS = `#version 300 es
precision highp float; in float vA; uniform float uGain; out vec4 o; void main() { o = vec4(vec3(.05, .22, 1.) * uGain * vA, 0.); }`;

export async function create(canvas, { items, queries }) {
  const gl = openGL(canvas);
  if (!gl) return null;
  const size = sizer(canvas, 1.75);
  const film = filmFinish(gl);
  const cards = program(gl, CARDS_VS, CARDS_FS);
  const pick = program(gl, PICK_VS, PICK_FS);
  const glow = program(gl, GLOW_VS, GLOW_FS);
  const line = program(gl, LINE_VS, LINE_FS);
  await compiled(gl, [...film.programs, cards, pick, glow, line]);
  const n = items.length;
  const home = items.map((it) => [it[2] * SPREAD[0], it[3] * SPREAD[1], it[4] * SPREAD[2]]);
  const rnd = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

  const quad = new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]);
  const cardsVAO = gl.createVertexArray();
  gl.bindVertexArray(cardsVAO);
  attr(gl, cards, 'aPos', quad, 2);
  attr(gl, cards, 'iAt', new Float32Array(home.flat()), 3, { each: 1 });
  attr(gl, cards, 'iTurn', new Float32Array(items.flatMap((it, i) => [(rnd(i, 1) - 0.5) * 1.15, (rnd(i, 2) - 0.5) * 0.5, rnd(i, 3), it[1]])), 4, { each: 1 });
  const on = new Float32Array(n).fill(1);
  const onBuf = attr(gl, cards, 'iOn', on, 1, { each: 1, usage: gl.DYNAMIC_DRAW });

  const pickVAO = gl.createVertexArray();
  gl.bindVertexArray(pickVAO);
  attr(gl, pick, 'aPos', quad, 2);
  const glowVAO = gl.createVertexArray();
  gl.bindVertexArray(glowVAO);
  attr(gl, glow, 'aPos', quad, 2);
  const lineVAO = gl.createVertexArray();
  gl.bindVertexArray(lineVAO);
  const lineBuf = attr(gl, line, 'aLine', new Float32Array(80), 4, { usage: gl.DYNAMIC_DRAW });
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
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const ani = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ani) gl.texParameterf(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return (sheets[q] = tex);
  }

  // print the cards while nothing else is happening, not in the middle of a scroll
  const idle = globalThis.requestIdleCallback ?? ((fn) => setTimeout(fn, 60));
  const printNext = (k) => { if (k < queries.length && !gl.isContextLost()) idle(() => { sheetFor(k); printNext(k + 1); }); };
  document.fonts.load('600 60px "Anek Latin"').finally(() => printNext(0));

  let now_ = 0;
  let q = 0;
  let last = -1;
  let since = -10;
  let mouse = [0, 0];

  function place(k, aspect) {
    // rows of cards that suit the shape of the frame: [cards per row]
    const rows = aspect > 1.75 ? [5, 5] : aspect > 0.95 ? [3, 4, 3] : [2, 2, 2, 2, 2];
    let row = 0; let i = k;
    while (i >= rows[row]) i -= rows[row++];
    const most = Math.max(...rows);
    return { x: i - (rows[row] - 1) / 2, y: (rows.length - 1) / 2 - row, most, rows: rows.length };
  }

  return {
    get query() { return q; },
    setQuery(next) { if (next !== q) { last = q; q = next; since = now_; } },
    frame({ t, pointer, dt, now, fade = 1 }) {
      now_ = now;
      const { w, W, H } = size.fit(dt);
      if (gl.isContextLost() || w < 4) return null;
      mouse = mouse.map((v, i) => v + (pointer[i] - v) * (1 - Math.exp(-dt * 3)));
      const aspect = W / H;

      // ---- camera drifts in through the cards and turns towards the search
      const at = queries[q].at.map((v, i) => v * SPREAD[i]);
      const f = smooth(0, 0.62, t);
      const ang = lerp(-0.95, 0.42, f) + mouse[0] * 0.10;
      const dist = lerp(33, 15.5, f);
      const eye = [Math.sin(ang) * dist, lerp(6.5, 1.2, f) - mouse[1] * 0.9, Math.cos(ang) * dist];
      const look = [lerp(0, at[0] * 0.35, f), lerp(-1, at[1] * 0.35, f), lerp(0, at[2] * 0.35, f)];
      const fov = 0.86 * (aspect < 1 ? 1.28 : 1);
      const V = lookAt(eye, look, lerp(0.10, 0, f));
      const P = perspective(fov, aspect, 0.1, 120);
      const VP = mul(P, V);
      const R = [V[0], V[4], V[8]]; const U = [V[1], V[5], V[9]]; const F = [-V[2], -V[6], -V[10]];

      const come = smooth(0.52, 0.82, t);
      const swap = dt === 0 || now === 0 ? 1 : clamp((now - since) / 1.25);
      const ease = swap * swap * (3 - 2 * swap);

      on.fill(1);
      if (come > 0) for (const [i] of queries[q].top) on[i] = 0;
      if (last >= 0 && swap < 1 && come > 0) for (const [i] of queries[last].top) on[i] = 0;
      onBuf.set(on);

      film.begin(W, H, [0.004, 0.005, 0.008]);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(cardsVAO);
      cards.use({ uVP: VP, uEye: eye, uTime: now, uDim: lerp(1, 0.30, come), uClear: lerp(1.6, 10, come) });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);

      // ---- threads from the search to its ten neighbours
      const arrive = smooth(0.34, 0.5, t);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      const threads = smooth(0.47, 0.54, t) * (1 - smooth(0.62, 0.78, t));
      if (threads > 0.01) {
        const L = new Float32Array(80);
        queries[q].top.forEach(([i], k) => { const g = smooth(0.46 + k * 0.006, 0.52 + k * 0.006, t); L.set([...at, 1, ...at.map((v, a) => lerp(v, home[i][a], g)), 0.35], k * 8); });
        lineBuf.set(L);
        gl.bindVertexArray(lineVAO);
        line.use({ uVP: VP, uGain: threads * 1.3 });
        gl.drawArrays(gl.LINES, 0, 20);
      }

      // ---- the search itself: a blue dot with a tail, like the visitor's cursor
      if (arrive > 0 && come < 1) {
        const from = eye.map((v, a) => v + R[a] * 5.5 - U[a] * 2.8 + F[a] * 5);
        const path = (s) => { const c = clamp(s); return from.map((v, a) => { const mid = (v + at[a]) / 2 + U[a] * 3.2; return (1 - c) ** 2 * v + 2 * c * (1 - c) * mid + c * c * at[a]; }); };
        gl.bindVertexArray(glowVAO);
        for (let s = 16; s >= 0; s--) {
          const u = arrive - s * 0.012 * (1 - arrive * 0.65);
          if (u < 0) continue;
          glow.use({ uVP: VP, uAt: path(u), uR: R, uU: U, uSize: s ? 0.72 * (1 - s / 17) : 1.7, uGain: (s ? 0.35 : 1) * (1 - come) });
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      // ---- the ten answers
      if (come > 0) {
        gl.bindVertexArray(pickVAO);
        const show = (set, amount) => {
          gl.bindTexture(gl.TEXTURE_2D, sheetFor(set));
          for (let k = 9; k >= 0; k--) {
            const i = queries[set].top[k][0];
            const g = clamp(amount * 1.5 - k * 0.05);
            const e = g * g * (3 - 2 * g);
            const s = place(k, aspect);
            const D = 8;
            const halfW = Math.tan(fov / 2) * aspect * D;
            const halfH = Math.tan(fov / 2) * D;
            const cw = Math.min((halfW * 1.93) / (s.most * 1.07), (halfH * 1.62) / (s.rows * 1.10) / 0.6);
            const px = s.x * cw * 1.07; const py = s.y * cw * 0.6 * 1.12 + halfH * 0.05;
            const bow = D + 0.10 * px * px * 0.35 - Math.sin(e * Math.PI) * 1.6;
            const goal = eye.map((v, a) => v + R[a] * px + U[a] * py + F[a] * bow);
            const wob = Math.sin(now * 0.7 + k) * 0.02 * e;
            const yaw = lerp((rnd(i, 1) - 0.5) * 1.15, -px * 0.045 + mouse[0] * 0.07, e);
            const spin = (1 - e) * (k % 2 ? 1 : -1) * Math.sin(e * Math.PI) * 1.5;
            const sizeK = lerp(CARD[0], cw, e);
            const c = Math.cos(yaw + spin); const sn = Math.sin(yaw + spin);
            const r = R.map((v, a) => (v * c + F[a] * sn) * sizeK);
            const u = U.map((v) => v * sizeK * 0.6);
            pick.use({ uVP: VP, uSheet: 0, uAt: home[i].map((v, a) => lerp(v, goal[a], e) + U[a] * wob), uR: r, uU: u, uCell: [k % 2, Math.floor(k / 2)], uLit: lerp(0.35, 0.80, e) });
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
        };
        if (last >= 0 && swap < 1) show(last, come * (1 - ease));
        show(q, come * (last >= 0 ? ease : 1));
      }
      gl.bindVertexArray(pickVAO);
      film.end({ bloom: 0.55, cut: 0.95, expose: 1.05, vignette: lerp(0.95, 0.5, come), time: now, fade });
      return { come };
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
