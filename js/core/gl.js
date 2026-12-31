// A small WebGL2 toolkit: programs, matrices, sizing, and a film finish (anti-aliasing, glow, vignette).

export const FULL = `#version 300 es
out vec2 v;
void main() { v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0., 1.); }`;

// Some browsers put all drawing in one queue. While a big shader is compiling there, asking for another picture would make
// the page itself wait, so scenes hold the picture they have until the card is free again.
export const card = { busy: false };

export function openGL(canvas, { alpha = false, smooth = false } = {}) {
  if (new URLSearchParams(location.search).has('nogl')) return null; // for testing the still-image version
  const gl = canvas.getContext('webgl2', { alpha, antialias: smooth, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  gl.vao = gl.createVertexArray();
  gl.bindVertexArray(gl.vao);
  return gl;
}

// Compiling is slow, and asking for the result too early freezes the page until it is done.
// So: start every program first, `await compiled(...)`, and only then use them.
export function program(gl, vs, fs) {
  const p = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);

  let set = null;
  function uniforms() {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(shaders.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
    }
    set = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type, size } = gl.getActiveUniform(p, i);
      const at = gl.getUniformLocation(p, name);
      set[name.replace('[0]', '')] = {
        [gl.FLOAT]: (v) => (size > 1 ? gl.uniform1fv(at, v) : gl.uniform1f(at, v)),
        [gl.FLOAT_VEC2]: (v) => gl.uniform2fv(at, v),
        [gl.FLOAT_VEC3]: (v) => gl.uniform3fv(at, v),
        [gl.FLOAT_VEC4]: (v) => gl.uniform4fv(at, v),
        [gl.FLOAT_MAT4]: (v) => gl.uniformMatrix4fv(at, false, v),
        [gl.INT]: (v) => gl.uniform1i(at, v),
        [gl.SAMPLER_2D]: (v) => gl.uniform1i(at, v),
      }[type];
    }
  }
  return {
    id: p,
    use(values) {
      if (!set) uniforms();
      gl.useProgram(p);
      for (const k in values) set[k]?.(values[k]);
      return this;
    },
  };
}

export async function compiled(gl, programs) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  if (!ext) return;
  const until = performance.now() + 8000;
  while (!gl.isContextLost() && performance.now() < until && !programs.every(({ id }) => gl.getProgramParameter(id, ext.COMPLETION_STATUS_KHR))) {
    await new Promise((r) => { setTimeout(r, 12); });
  }
}

// Per-vertex or per-instance data: attr(prog, 'aPos', Float32Array, 3, { each: 1 })
export function attr(gl, prog, name, data, size, { each = 0, usage = gl.STATIC_DRAW } = {}) {
  const at = gl.getAttribLocation(prog.id, name);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  if (at >= 0) {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    if (each) gl.vertexAttribDivisor(at, each);
  }
  return {
    set(next) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, next); },
  };
}

// Keeps a canvas at screen size, and lowers its resolution if frames start to drag
export function sizer(canvas, maxDpr = 1.5) {
  let scale = 1;
  let slow = 0;
  let w = 0;
  let h = 0;
  const watch = new ResizeObserver(([e]) => { w = e.contentRect.width; h = e.contentRect.height; });
  watch.observe(canvas);
  return {
    again() { w = 0; },                                // the canvas has moved somewhere else: measure it afresh
    fit(dt) {
      if (!w) { const r = canvas.getBoundingClientRect(); w = canvas.clientWidth || r.width; h = canvas.clientHeight || r.height; }
      if (dt > 0.026) slow += dt > 0.045 ? 2 : 1; else if (slow > 0) slow -= 0.5;
      if (slow > 36 && scale > 0.4) { scale *= 0.82; slow = 0; }
      const dpr = Math.min(devicePixelRatio || 1, maxDpr) * scale;
      const W = Math.max(2, Math.round(w * dpr));
      const H = Math.max(2, Math.round(h * dpr));
      const changed = canvas.width !== W || canvas.height !== H;
      if (changed) { canvas.width = W; canvas.height = H; }
      return { w, h, W, H, dpr, changed, scale };
    },
  };
}

// ---------------------------------------------------------------- matrices (column-major)
export function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}

export function lookAt(eye, at, roll = 0) {
  let z = norm(sub(eye, at));
  let up = [Math.sin(roll), Math.cos(roll), 0];
  if (Math.abs(z[1]) > 0.999) up = [0, 0, -1];
  const x = norm(cross(up, z));
  const y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}

export function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

export function project(m, [x, y, z], w, h) {
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  return {
    x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw * 0.5 + 0.5) * w,
    y: (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / cw * 0.5) * h,
    w: cw,
  };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Aim a projection at a window inside the canvas. The picture carries on past the window's edges,
// so a small print on the page can grow to full screen without the shot changing.
export function lens(P, view, w, h) {
  const ox = (2 * (view.x + view.w / 2)) / w - 1;
  const oy = 1 - (2 * (view.y + view.h / 2)) / h;
  return mul(new Float32Array([view.w / w, 0, 0, 0, 0, view.h / h, 0, 0, 0, 0, 1, 0, ox, oy, 0, 1]), P);
}

// A hand-held camera: slow, small, never repeating
export function handheld(now, amount = 1) {
  const n = (a, b, c) => Math.sin(now * a) * 0.5 + Math.sin(now * b + 1.7) * 0.3 + Math.sin(now * c + 4.1) * 0.2;
  return [n(0.61, 1.37, 2.9) * amount, n(0.73, 1.61, 3.3) * amount, n(0.47, 1.13, 2.3) * amount];
}

// Phones and small machines skip the most expensive glass
export const lite = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4;

// Blur amount for a distance, packed so 0.5 is sharp, 0 is fully blurred in front, 1 fully blurred behind
export const FOCUS = `
uniform vec3 uFocus;                                               // distance in focus, softness in front, softness behind
float coc(float d) { return clamp(.5 + .5 * (d < uFocus.x ? -(uFocus.x - d) / uFocus.y : (d - uFocus.x) / uFocus.z), 0., 1.); }`;

// ---------------------------------------------------------------- film finish
const DOWN = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform float uCut;
void main() {
  vec3 c = min(texture(uTex, v + uStep * vec2(-1, -1)).rgb, 24.) + min(texture(uTex, v + uStep * vec2(1, -1)).rgb, 24.)
         + min(texture(uTex, v + uStep * vec2(-1, 1)).rgb, 24.) + min(texture(uTex, v + uStep).rgb, 24.);
  c *= .25;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(uCut, uCut + .5, l + 1e-4), 1.);
}`;
const UP = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform float uGain;
void main() {
  vec3 c = texture(uTex, v).rgb * 4.;
  c += (texture(uTex, v + uStep * vec2(1, 0)).rgb + texture(uTex, v - uStep * vec2(1, 0)).rgb + texture(uTex, v + uStep * vec2(0, 1)).rgb + texture(uTex, v - uStep * vec2(0, 1)).rgb) * 2.;
  c += texture(uTex, v + uStep).rgb + texture(uTex, v - uStep).rgb + texture(uTex, v + uStep * vec2(1, -1)).rgb + texture(uTex, v + uStep * vec2(-1, 1)).rgb;
  o = vec4(c / 16. * uGain, 1.);
}`;
// lens blur: every sample spreads over its own disc, near things over sharp ones, far things only among themselves
const SOFT = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D uTex; uniform vec2 uDisc;
void main() {
  vec4 c0 = texture(uTex, v);
  float a0 = c0.a * 2. - 1., back0 = max(a0, 0.);
  vec3 sum = c0.rgb; float n = 1., near = max(-a0, 0.);
  for (int i = 0; i < 30; i++) {
    float r = sqrt((float(i) + .5) / 30.), th = float(i) * 2.39996323;
    vec4 s = texture(uTex, v + vec2(cos(th), sin(th)) * r * uDisc);
    float a = s.a * 2. - 1.;
    float w = smoothstep(r - .14, r + .10, max(-a, 0.)) + smoothstep(r - .14, r + .10, min(max(a, 0.), back0 * 1.1));
    float hot = 1. + smoothstep(.9, 3., max(s.r, max(s.g, s.b))) * 1.6;   // bright points hold their shape as discs
    sum += s.rgb * w * hot; n += w * hot; near += w * step(a, 0.) / 14.;
  }
  o = vec4(sum / n, max(back0, min(near, 1.)));
}`;
// anamorphic glass: highlights smear sideways
const STREAK = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D uTex; uniform float uStride, uCut;
void main() {
  vec3 c = vec3(0.); float n = 0.;
  for (int i = -6; i <= 6; i++) { float w = exp(-float(i * i) * .055); vec3 s = texture(uTex, v + vec2(float(i) * uStride, 0.)).rgb; float l = max(s.r, max(s.g, s.b)); c += s * smoothstep(uCut, uCut * 2.4 + .01, l) * w; n += w; }
  o = vec4(c / n, 1.);
}`;
const PRINT = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D uTex, uGlow, uSoft, uStreak;
uniform float uBloom, uFlare, uExpose, uVig, uTime, uFade, uBlur, uSat; uniform vec4 uView; uniform vec3 uLift, uGain; uniform vec2 uWeave;
float h(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract(p.x * p.y); }
vec3 pick(vec2 p) { vec3 f = texture(uTex, p).rgb; if (uBlur <= 0.) return f; vec4 s = texture(uSoft, p); return mix(f, s.rgb, smoothstep(.03, .26, s.a)); }
void main() {
  vec2 q = v + uWeave;
  vec2 c = (q - uView.xy) / uView.zw - .5;                         // -.5 to .5 across the picture
  float off = min(dot(c, c), .6) * .0052;
  vec3 s = vec3(pick(q + c * off).r, pick(q).g, pick(q - c * off).b);
  vec3 g = texture(uGlow, q).rgb;
  s += g * uBloom;
  s += vec3(1., .20, .05) * min(g.r, g.g * 1.6) * uBloom * .10;     // film stock glows red around bright, warm things
  s += texture(uStreak, q).rgb * vec3(.24, .44, 1.) * uFlare;
  s *= uExpose * mix(1., smoothstep(1.02, .20, length(c * vec2(1.02, 1.12))), uVig);
  float top = max(s.r, max(s.g, s.b));                             // very bright colours burn towards white, as they do on film
  s = mix(s, vec3(dot(s, vec3(.27, .60, .13))) + top * .22, smoothstep(1.1, 9., top) * .62);
  s = (s * (2.51 * s + .03)) / (s * (2.43 * s + .59) + .14);       // filmic curve
  s = pow(clamp(s, 0., 1.), vec3(1. / 2.2));
  s = s * uGain + uLift * (1. - s);
  s = mix(vec3(dot(s, vec3(.3, .59, .11))), s, uSat);
  s += (h(gl_FragCoord.xy + fract(uTime) * 91.7) - .5) * .030 * (1.1 - .5 * s);
  o = vec4(clamp(s, 0., 1.) * uFade, 1.);
}`;

export function filmFinish(gl, { depth: useDepth = true, soften = false } = {}) {
  const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  const fmt = hdr ? gl.RGBA16F : gl.RGBA8;
  const samples = useDepth ? Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES)?.[0] ?? 0) : 0;
  const down = program(gl, FULL, DOWN);
  const up = program(gl, FULL, UP);
  const soft = soften && !lite ? program(gl, FULL, SOFT) : null;
  const streak = program(gl, FULL, STREAK);
  const print = program(gl, FULL, PRINT);
  const scene = gl.createFramebuffer();
  const color = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  const flat = target();
  const blurred = target();
  const smear = [target(), target()];
  const mips = [target(), target(), target(), target(), target()];

  function target() { return { tex: gl.createTexture(), fb: gl.createFramebuffer(), w: 0, h: 0 }; }
  function sizeTarget(t, w, h) {
    t.w = Math.max(1, w | 0); t.h = Math.max(1, h | 0);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt, t.w, t.h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  }
  function pass(to, from) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null);
    gl.viewport(0, 0, to ? to.w : W, to ? to.h : H);
    if (from) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.tex); }
  }
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  let W = 0;
  let H = 0;
  return {
    programs: [down, up, streak, print, ...(soft ? [soft] : [])],
    fmt, hdr,
    // alpha of the clear colour is the focus of whatever is behind everything
    begin(w, h, clear = [0, 0, 0], focus = 0.5) {
      if (w !== W || h !== H) {
        W = w; H = h;
        gl.bindRenderbuffer(gl.RENDERBUFFER, color);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
        if (useDepth) {
          gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
        }
        sizeTarget(flat, w, h);
        if (soft) sizeTarget(blurred, w / 2, h / 2);
        for (const s of smear) sizeTarget(s, w / 4, h / 4);
        mips.forEach((m, i) => sizeTarget(m, w >> (i + 1), h >> (i + 1)));
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
      gl.viewport(0, 0, w, h);
      gl.clearColor(...clear, focus);
      gl.depthMask(true);
      gl.colorMask(true, true, true, true);
      gl.clear(gl.COLOR_BUFFER_BIT | (useDepth ? gl.DEPTH_BUFFER_BIT : 0));
    },
    // view: the picture inside the canvas, in css px of a w x h canvas
    end({ view, w = 1, h = 1, bloom = 0.7, cut = 0.55, flare = 0.5, expose = 1, vignette = 0.75, blur = 0, lift = [0, 0, 0], gain = [1, 1, 1], sat = 1, weave = 0, time = 0, fade = 1 } = {}) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat.fb);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.SCISSOR_TEST);
      let from = flat;
      mips.forEach((m, i) => { pass(m, from); down.use({ uTex: 0, uStep: [1 / from.w, 1 / from.h], uCut: i ? -0.6 : cut }); tri(); from = m; });
      if (flare > 0) {
        pass(smear[0], mips[2]); streak.use({ uTex: 0, uStride: 1.6 / smear[0].w, uCut: 1.5 }); tri();   // only real light sources smear, not every lit window
        pass(smear[1], smear[0]); streak.use({ uTex: 0, uStride: 6 / smear[0].w, uCut: 0 }); tri();
        pass(smear[0], smear[1]); streak.use({ uTex: 0, uStride: 19 / smear[0].w, uCut: 0 }); tri();
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = mips.length - 1; i > 0; i--) { pass(mips[i - 1], mips[i]); up.use({ uTex: 0, uStep: [1 / mips[i].w, 1 / mips[i].h], uGain: 0.82 }); tri(); }
      gl.disable(gl.BLEND);
      const max = soft ? blur * (H / 900) : 0;
      if (max > 0.5) { pass(blurred, flat); soft.use({ uTex: 0, uDisc: [max / W, max / H] }); tri(); }
      pass(null, flat);
      for (const [unit, t] of [[1, mips[0]], [2, max > 0.5 ? blurred : flat], [3, smear[0]]]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t.tex); }
      const v = view ?? { x: 0, y: 0, w, h };
      const jump = Math.floor(time * 12);
      const wob = (k) => ((Math.sin(jump * 12.9898 + k * 78.233) * 43758.5453) % 1) * 0.0005 * weave;
      print.use({
        uTex: 0, uGlow: 1, uSoft: 2, uStreak: 3, uBloom: bloom * 0.35, uFlare: flare, uExpose: expose, uVig: vignette, uBlur: max > 0.5 ? 1 : 0,
        uView: [v.x / w, 1 - (v.y + v.h) / h, v.w / w, v.h / h], uLift: lift, uGain: gain, uSat: sat, uWeave: [wob(1), wob(2)], uTime: time, uFade: fade,
      });
      tri();
      gl.activeTexture(gl.TEXTURE0);
    },
  };
}
