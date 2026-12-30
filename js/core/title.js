// A project's name standing inside its own scene: solid letters the camera can fly through.

import { program, lite } from './gl.js';

const VS = `#version 300 es
in vec2 aPos; in vec4 iG;                                          // glyph: centre, width, u0, u1
uniform mat4 uVP; uniform vec3 uAt, uR, uU, uN, uEye; uniform float uSize, uTall, uBack, uIn, uFlip;
out vec2 vUV; out vec3 vW; out float vA;
void main() {
  float k = float(gl_InstanceID);
  float rnd = fract(sin(k * 91.7 + 3.1) * 4375.85);
  float g = clamp(uIn * 1.9 - rnd * .9, 0., 1.); g = 1. - pow(1. - g, 3.);
  vec3 p = uAt + uR * (iG.x + aPos.x * iG.y) * uSize + uU * aPos.y * uTall * uSize - uN * (uBack + (1. - g) * (4. + rnd * 9.));
  vW = p; vUV = vec2(mix(iG.z, iG.w, aPos.x + .5), .5 - aPos.y);
  vA = g * smoothstep(uSize * .22, uSize * .95, length(p - uEye));                 // letters soften away as they brush the lens
  gl_Position = uVP * vec4(p.x, p.y * uFlip, p.z, 1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vW; in float vA; uniform sampler2D uWord; uniform vec3 uInk, uFog, uEye; uniform float uHaze, uLines, uCoc; uniform vec3 uFocus; out vec4 o;
void main() {
  float t = texture(uWord, vUV).r, e = clamp(fwidth(t) * .8, .06, .45);
  float a = smoothstep(.5 - e, .5 + e, t) * vA;
  float d = length(vW - uEye);
  if (uCoc > .5) { if (a < .10) discard; o = vec4(0., 0., 0., clamp(.5 + .5 * (d < uFocus.x ? -(uFocus.x - d) / uFocus.y : (d - uFocus.x) / uFocus.z), 0., 1.)); return; }
  if (uLines > 0.) { float l = vUV.y * uLines, w = fwidth(l); a *= 1. - smoothstep(.62 - w, .62 + w, abs(fract(l) - .5) * 2.); }
  float fog = 1. - exp(-pow(d * uHaze, 1.45));
  o = vec4(mix(uInk, uFog, fog), a);
}`;

export function titleProgram(gl) { return program(gl, VS, FS); }

export async function createTitle(gl, prog, text) {
  const PX = lite ? 260 : Math.min(560, Math.floor(5400 / text.length));   // sharp even when a letter fills the screen
  const font = `720 ${PX}px "Anek Latin", "Helvetica Neue", Arial, sans-serif`;
  await document.fonts.load(font).catch(() => {});
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  const setup = () => { x.font = font; if ('fontStretch' in x) x.fontStretch = 'expanded'; x.textBaseline = 'alphabetic'; };
  setup();
  const track = -0.028 * PX;
  const pad = Math.round(PX * 0.09);
  const cells = [];
  let atlas = pad;
  [...text].forEach((ch, i) => {
    const w = x.measureText(ch).width;
    const left = x.measureText(text.slice(0, i + 1)).width - w + track * i;
    if (ch !== ' ') { cells.push({ ch, left, w, u: atlas }); atlas += w + pad * 2; }
  });
  const total = x.measureText(text).width + track * (text.length - 1);
  c.width = Math.ceil(atlas); c.height = Math.ceil(PX * 1.32);
  setup();
  x.fillStyle = '#fff';
  for (const g of cells) x.fillText(g.ch, g.u, PX * 0.98);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  // one unit = the height of a capital letter
  const unit = PX * 0.64;
  const glyphs = new Float32Array(cells.flatMap((g) => [(g.left + g.w / 2 - total / 2) / unit, (g.w + pad * 1.6) / unit, (g.u - pad * 0.8) / c.width, (g.u + g.w + pad * 0.8) / c.width]));
  const space = text.indexOf(' ');
  const cut = space > 0 ? cells.findIndex((g) => g.left > x.measureText(text.slice(0, space)).width) : Math.round(cells.length / 2);
  const gap = ((cells[cut - 1].left + cells[cut - 1].w + cells[cut].left) / 2 - total / 2) / unit;

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const bind = (name, data, size, each) => { const at = gl.getAttribLocation(prog.id, name); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); if (at >= 0) { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); if (each) gl.vertexAttribDivisor(at, 1); } };
  bind('aPos', new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), 2);
  bind('iG', glyphs, 4, true);
  gl.bindVertexArray(null);

  return {
    width: total / unit,
    gap,                                                           // where the camera can pass, measured from the middle
    // slices: how many layers make up the thickness. ink: colour of the face, side: colour of the edge
    draw({ VP, eye, at, right = [1, 0, 0], up = [0, 1, 0], normal = [0, 0, 1], size, show = 1, ink, side = ink.map((v) => v * 0.16), slices = 9, thick = 0.34, fog = [0, 0, 0], haze = 0, lines = 0, focus = [10, 8, 60], flip = 1 }) {
      if (show <= 0) return;
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      const base = { uVP: VP, uAt: at, uR: right, uU: up, uN: normal, uEye: eye, uSize: size, uTall: c.height / unit, uIn: show, uFlip: flip, uWord: 0, uFog: fog, uHaze: haze, uFocus: focus };
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      for (let i = slices; i >= 0; i--) {
        const f = i / Math.max(1, slices);
        prog.use({ ...base, uBack: f * thick * size, uCoc: 0, uLines: i ? 0 : lines, uInk: i ? side.map((v) => v * (1 - 0.55 * f)) : ink });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cells.length);
      }
      gl.disable(gl.BLEND);
      gl.colorMask(false, false, false, true);                     // then tell the lens how far away the letters are
      prog.use({ ...base, uBack: 0, uCoc: 1 });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cells.length);
      gl.colorMask(true, true, true, true);
      gl.depthMask(true);
    },
  };
}
