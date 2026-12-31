// A close-up eye. Fibres are drawn once into a texture; each frame only lights and places them.

import { FULL, openGL, program, compiled, sizer, card, lite } from '../core/gl.js';

const TW = lite ? 2048 : 4096;     // sharp even when the pupil fills the screen
const TH = lite ? 512 : 1024;

// x = around the iris, y = pupil edge (0) to outer edge (1). rgb = pigment, a = height
const BAKE = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  float x0 = mod(i.x, per), x1 = mod(i.x + 1., per);
  return mix(mix(h1(vec2(x0, i.y)), h1(vec2(x1, i.y)), f.x), mix(h1(vec2(x0, i.y + 1.)), h1(vec2(x1, i.y + 1.)), f.x), f.y);
}
float fbm(vec2 p, float per) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n2(p, per); p = p * 2. + vec2(0., 7.3); per *= 2.; a *= .5; } return s; }
float ridge(vec2 p, float per) { return 1. - abs(2. * n2(p, per) - 1.); }
void main() {
  float a = v.x, r = v.y;
  float out_ = smoothstep(0., .6, r);
  float A = a + (n2(vec2(a * 11., r * 1.2), 11.) - .5) * .034 * out_ + (n2(vec2(a * 52., r * 2.4 + 3.), 52.) - .5) * .0085 * (.3 + out_);
  float B = a - (n2(vec2(a * 17., r * 1.5 + 5.), 17.) - .5) * .030 * out_;

  // the zig-zag ring where the inner and outer fibres meet
  float ring = .27 + (n2(vec2(a * 26., 1.5), 26.) - .5) * .11 + (n2(vec2(a * 9., 5.5), 9.) - .5) * .07;
  float outer = smoothstep(ring - .03, ring + .05, r);

  float broad = ridge(vec2(A * 58., r * .7 + 2.), 58.);
  float mid = max(ridge(vec2(A * 128., r * 1.1 + 9.), 128.), .82 * ridge(vec2(B * 104., r * .9 + 4.), 104.));
  float fine = ridge(vec2(A * 300., r * 1.8 + 4.), 300.);
  float hair = ridge(vec2(B * 620., r * 2.6 + 1.), 620.) * .7 + ridge(vec2(A * 1240., r * 3.4 + 6.), 1240.) * .3;
  float fib = pow(broad, 3.) * .34 + pow(mid, 3.2) * .52 + pow(fine, 2.4) * .30 + pow(hair, 2.) * .12;
  float inner = pow(ridge(vec2(a * 170., r * 3.), 170.), 1.8) * .5 + pow(ridge(vec2(a * 330., r * 5. + 2.), 330.), 1.6) * .35;
  float f = mix(inner, fib, outer);

  // crypts: long lens-shaped openings where the front layer of fibres parts, following the fibres
  float gap1 = n2(vec2(A * 46. + .5 * n2(vec2(a * 30., r * 4.), 30.), r * 2.1 + 1.3), 46.), gap2 = n2(vec2(B * 92., r * 3.6 + 2.), 92.);
  float pits = smoothstep(.70, .93, gap1) * smoothstep(ring + .02, ring + .13, r) * (1. - smoothstep(.46, .72, r));
  float small = smoothstep(.76, .95, gap2) * outer * (1. - smoothstep(.62, .92, r)) * .5;
  float hole = max(pits, small) * (.55 + .45 * (1. - fib));

  float lip = exp(-pow((r - ring) / .042, 2.));
  float folds = (sin((r + fbm(vec2(a * 14., 3.), 14.) * .06) * 78.) * .5 + .5) * smoothstep(.58, .9, r);

  vec3 gold = vec3(1., .60, .16), copper = vec3(.74, .27, .055), umber = vec3(.21, .062, .018), olive = vec3(.34, .24, .07);
  vec3 c = mix(gold * .82, copper, smoothstep(ring - .06, ring + .30, r));
  c = mix(c, olive, .34 * smoothstep(.40, .74, r) * fbm(vec2(a * 7., r * 3.), 7.));
  c = mix(c, umber, smoothstep(.46, .97, r) * .93);
  c = mix(c, umber * .55, (1. - smoothstep(0., .10, r)) * .9);
  c *= .10 + 1.45 * f;
  c += gold * lip * (.20 + .5 * f);
  c *= 1. - .84 * hole;
  c *= 1. - .07 * folds;
  c *= .82 + .36 * fbm(vec2(a * 5., r * 2. + 6.), 5.);
  for (int i = 0; i < 4; i++) {                                    // a few small freckles
    vec2 at = vec2(h1(vec2(float(i), 3.1)), .50 + .40 * h1(vec2(float(i), 8.7)));
    vec2 d = vec2(fract(a - at.x + .5) - .5, r - at.y) * vec2(15., 5.);
    c = mix(c, umber * .7, .5 * smoothstep(.14, .02, length(d) + (n2(vec2(a * 200., r * 40.), 200.) - .5) * .09));
  }
  float height = f * .55 + lip * .42 - hole * .6 - folds * .02 + .24;
  o = vec4(sqrt(clamp(c, 0., 1.)), clamp(height, 0., 1.));
}`;

const SHOW = `#version 300 es
precision highp float;
uniform sampler2D uIris;
uniform vec2 uRes, uC, uGaze, uLidC, uDot;
uniform vec3 uLid, uKey, uSun;
uniform vec4 uFrame;
uniform float uPx, uRound, uR, uPupil, uHole, uTint, uLidInk, uTime, uBlur, uDim, uFlare;
out vec4 o;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  float aa = 1. / uPx;
  float inside = 1. - smoothstep(-aa * .5, aa * .5, box(px - uFrame.xy - uFrame.zw * .5, uFrame.zw * .5, uRound));
  vec2 e = (px - uLidC) / uLid.xy;
  float arch = pow(max(0., 1. - e.x * e.x), uLid.z);
  float lidGap = (arch - abs(e.y)) * uLid.y;                       // css px to the nearest lid
  float open = abs(e.x) < 1. ? smoothstep(-aa, aa, lidGap) : 0.;
  float hole = uHole > 0. ? smoothstep(uHole - aa, uHole + aa, length(px - uC)) : 1.;
  float alpha = inside * hole * mix(open, 1., uLidInk);
  if (alpha < .002) { o = vec4(0.); return; }

  vec2 p = (px - uC) / uR, raw = p;
  float turn = length(uGaze);
  vec2 dir = uGaze / max(turn, 1e-4);
  p += dir * dot(p, dir) * (1. / cos(min(turn, 1.)) - 1.);         // the disc narrows as it turns away
  float d = length(p);
  vec2 rd = p / max(d, 1e-4), tg = vec2(-rd.y, rd.x);
  float a = atan(rd.y, rd.x) / 6.2831853 + .5;
  float r = (d - uPupil) / (1. - uPupil);
  float lod = max(0., log2(${TW}. / (6.2831853 * max(d, .04) * uR * uPx))) + uBlur + smoothstep(.62, 1.08, d) * 1.1;

  float sink = (.62 - textureLod(uIris, vec2(a, r), lod + 1.).a) * .085;   // parallax: deep places slide as the eye turns
  vec2 slip = (uGaze * .9 + vec2(.16, .20)) * sink;
  a -= dot(slip, tg) / (6.2831853 * max(d, .1)); r -= dot(slip, rd);
  vec4 t = textureLod(uIris, vec2(a, r), lod);
  float da = exp2(lod) * 1.4 / ${TW}., dr = exp2(lod) * 1.4 / ${TH}.;
  float ha = textureLod(uIris, vec2(a + da, r), lod).a - textureLod(uIris, vec2(a - da, r), lod).a;
  float hr = textureLod(uIris, vec2(a, r + dr), lod).a - textureLod(uIris, vec2(a, r - dr), lod).a;
  vec3 L = normalize(uSun);
  vec2 away = -normalize(uSun.xy + 1e-4);
  vec3 n = normalize(vec3(-(tg * ha * 2.6 + rd * hr * 1.9) + rd * .16, 1.));
  float lit = max(dot(n, L), 0.);
  vec3 pig = t.rgb * t.rgb;

  vec3 col = pig * uKey * (.035 + 1.18 * pow(lit, 2.1));
  float far = pow(max(dot(rd, away), 0.), 1.6) * smoothstep(.12, .75, r);
  col += pig * uKey * far * .72 * (.35 + lit);                    // light gathers on the far side of a cornea
  float arc = exp(-pow((d - .70 - .05 * dot(rd, tg.yx)) / .13, 2.)) * pow(max(dot(rd, away), 0.), 5.);
  col += pig * vec3(1., .80, .52) * uKey * arc * 1.35;              // and is bent into a bright crescent
  float under = textureLod(uIris, vec2(a + da * 7., r + dr * 9.), lod + 1.).a - t.a;
  col *= 1. - .55 * clamp(under * 1.8, 0., 1.);                    // raised fibres shade the ones beside them
  col += vec3(1., .72, .4) * pow(lit, 18.) * t.a * .10;
  col *= mix(.22, 1., smoothstep(-1.02, -.22, p.y));               // shade of the upper lid
  col *= smoothstep(-.012, .05, r);                                // pupil
  float rim = .985 + .012 * (n2(vec2(a * 40., 1.)) - .5);
  col *= 1. - .80 * exp(-pow((d - rim) / (d < rim ? .085 : .045), 2.)); // dark outer ring, soft towards the iris
  float white = smoothstep(.93, 1.05, d);
  vec2 vp = vec2(atan(p.y, p.x) * 6., (d - 1.) * 2.2); vp += (vec2(n2(vp * 2.3), n2(vp * 2.3 + 7.)) - .5) * .9;
  float vein = smoothstep(.030, .0, abs(n2(vp * vec2(3.2, .55) + 3.) - .5)) * .13 * smoothstep(.45, .75, n2(vp * 1.1 + 5.)) + smoothstep(.040, .0, abs(n2(vp * vec2(8., 1.1) + 11.) - .5)) * .09;
  vec3 sclera = mix(vec3(.70, .66, .64), vec3(.50, .20, .16), vein) * uKey * .105 * (.72 + .5 * n2(p * 2.3)) * exp(-max(d - 1., 0.) * 2.1) * mix(.2, 1., smoothstep(-1.4, .4, p.y));
  col = mix(col, sclera, white);

  // the screen it is looking at: this page, with the visitor's cursor on it
  vec2 q = p - vec2(-.30, -.315) + uGaze * .46;
  float bow = dot(p, p);
  q *= 1. + .42 * bow;
  q = mat2(.9945, -.1045, .1045, .9945) * q;
  q.y += .55 * q.x * q.x; q.x += .30 * q.y * q.y;                  // straight edges bend on a sphere
  vec2 hs = vec2(.172, .112);
  float s = box(q, hs, .020);
  vec2 uv = q / hs;
  float soft = .0050 + .0035 * exp2(uBlur);
  vec3 page = vec3(.90, .95, 1.) * (1.12 - .34 * dot(uv, uv) * .5);
  page *= mix(1., .70, 1. - smoothstep(-.10, .12, box(uv - vec2(.0, -.30), vec2(.80, .42), .05)));
  page *= 1. - .20 * step(.38, uv.y) * step(uv.y, .80) * step(abs(uv.x + .40), .42) * smoothstep(.40, .60, abs(fract(uv.y * 5.2) - .5) * 2.);
  page = mix(page, vec3(.02, .26, 2.4), 1. - smoothstep(.055, .10, length((uv - uDot) * vec2(hs.x / hs.y, 1.))));
  float glass = 1. - smoothstep(.72, .98, d);
  float sheen = (1. - smoothstep(-soft, soft, s)) * mix(.62, .20, smoothstep(-1., 1., uv.y)) * (.86 + .28 * n2(uv * 1.7 + 3.));
  sheen *= 1. - .82 * smoothstep(.030, .012, abs(uv.x - .02)) - .82 * smoothstep(.040, .016, abs(uv.y + .12)) * step(.030, abs(uv.x - .02));   // the bars of a window
  col += page * vec3(.93, .97, 1.05) * max(sheen, 0.) * glass;
  col += vec3(.75, .86, 1.) * exp(-max(s, 0.) * 15.) * .035 * glass;
  vec2 fl = raw - vec2(-.30, -.315) + uGaze * .46;                 // anamorphic streak off the reflection, always level
  col += (vec3(.10, .24, 1.) * exp(-pow(fl.y * 34., 2.)) * exp(-abs(fl.x) * 1.5) * 1.1 + vec3(.5, .7, 1.) * exp(-pow(fl.y * 120., 2.)) * exp(-abs(fl.x) * 2.6) * .7) * uFlare;
  vec2 g2 = p - vec2(.44, .40) + uGaze * .5; g2 = mat2(.8, .6, -.6, .8) * g2;
  col += uKey * vec3(1., .86, .70) * exp(-pow(g2.x / .030, 2.) - pow(g2.y / .16, 2.)) * .085 * glass;
  col += uKey * vec3(.55, .66, .85) * pow(clamp((d - .55) * 2.2, 0., 1.), 3.) * smoothstep(1.05, .95, d) * .030 * (.4 + n2(p * 3. + uGaze * 2.));   // the wet edge of the cornea catches the room
  col += uKey * vec3(1., .82, .6) * smoothstep(.05, .0, abs(d - .89)) * pow(max(dot(rd, vec2(.55, .83)), 0.), 6.) * .045;

  vec2 fr = (px - uFrame.xy) / uFrame.zw - .5;
  col *= mix(.16, 1., smoothstep(.80, .20, length(fr * vec2(.98, .92))));
  col *= smoothstep(0., 46., lidGap) * .85 + .15;                  // lids cast a soft edge
  col = mix(vec3(.0003), col, open);
  col *= uDim;
  col = 1. - exp(-col * 2.6);
  col = pow(col, vec3(1. / 2.2));
  col += (hash(gl_FragCoord.xy + fract(uTime) * 57.) - .5) * .026;
  col = mix(col, vec3(0., .251, 1.), uTint * open);
  o = vec4(clamp(col, 0., 1.) * alpha, alpha);
}`;

export const KEY_LIGHT = {
  morning: [1.06, 0.93, 0.78],
  afternoon: [1.05, 1.02, 0.98],
  evening: [1.14, 0.84, 0.6],
  night: [0.92, 0.88, 0.92],
};

export async function createEye(canvas) {
  const gl = openGL(canvas, { alpha: true });
  if (!gl) return null;
  const size = sizer(canvas, 1.5);
  let show;
  let tex;

  async function build() {
    const bake = program(gl, FULL, BAKE);
    const next = program(gl, FULL, SHOW);
    await compiled(gl, [bake, next]);
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.log2(TH), gl.RGBA8, TW, TH);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, TW, TH);
    bake.use();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.generateMipmap(gl.TEXTURE_2D);
    next.use();
    show = next;
  }
  await build();

  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { gl.vao = gl.createVertexArray(); gl.bindVertexArray(gl.vao); show = null; build(); });

  return {
    size,
    // The eye that opens the page also closes it. Phones allow only eight 3D canvases on a page, so this one is
    // carried to whichever end of the page is being looked at.
    goTo(place, name) { if (canvas.parentElement !== place) { canvas.className = name; place.prepend(canvas); size.again(); } },
    // s: everything in css pixels, relative to the canvas
    draw(s, dt = 0) {
      const { w, h, W, H, dpr } = size.fit(dt);
      if (card.busy || gl.isContextLost()) return { w, h };
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (s && show) {
        show.use({
          uIris: 0, uRes: [W, H], uPx: dpr,
          uFrame: s.frame, uRound: s.round ?? 0,
          uC: s.c, uR: s.r, uPupil: s.pupil, uGaze: s.gaze ?? [0, 0],
          uHole: s.hole ?? 0, uTint: s.tint ?? 0,
          uLid: s.lid ?? [1e5, 1e5, 1], uLidC: s.lidC ?? s.c, uLidInk: s.lidInk ?? 1,
          uDot: s.dot ?? [0, 0], uKey: s.key ?? KEY_LIGHT.afternoon,
          uTime: s.time ?? 0, uBlur: s.blur ?? 0, uDim: s.dim ?? 1, uSun: s.sun ?? [-0.58, -0.60, 0.56], uFlare: s.flare ?? 0,
        });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      return { w, h };
    },
  };
}
