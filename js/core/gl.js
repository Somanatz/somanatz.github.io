// A small WebGL2 toolkit: programs, matrices, sizing, and a film finish (anti-aliasing, glow, vignette).

export const FULL = `#version 300 es
out vec2 v;
void main() { v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0., 1.); }`;

export function openGL(canvas, { alpha = false } = {}) {
  if (new URLSearchParams(location.search).has('nogl')) return null; // for testing the still-image version
  const gl = canvas.getContext('webgl2', { alpha, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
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

// ---------------------------------------------------------------- film finish
const DOWN = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform float uCut;
void main() {
  vec3 c = texture(uTex, v + uStep * vec2(-1, -1)).rgb + texture(uTex, v + uStep * vec2(1, -1)).rgb
         + texture(uTex, v + uStep * vec2(-1, 1)).rgb + texture(uTex, v + uStep).rgb;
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
const PRINT = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D uTex, uGlow; uniform float uBloom, uExpose, uVig, uTime, uFade; uniform vec2 uRes;
float h(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract(p.x * p.y); }
void main() {
  vec2 c = v - .5;
  float off = dot(c, c) * .0035;                       // a breath of lens fringing at the edges
  vec3 s = vec3(texture(uTex, v + c * off).r, texture(uTex, v).g, texture(uTex, v - c * off).b);
  s += texture(uGlow, v).rgb * uBloom;
  s *= uExpose * mix(1., smoothstep(1.02, .22, length(c * vec2(1.05, 1.15))), uVig);
  s = (s * (2.51 * s + .03)) / (s * (2.43 * s + .59) + .14); // filmic curve
  s = pow(clamp(s, 0., 1.), vec3(1. / 2.2));
  s += (h(gl_FragCoord.xy + fract(uTime) * 91.7) - .5) * .022;
  o = vec4(s * uFade, 1.);
}`;

export function filmFinish(gl) {
  const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const fmt = hdr ? gl.RGBA16F : gl.RGBA8;
  const samples = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES)?.[0] ?? 0);
  const down = program(gl, FULL, DOWN);
  const up = program(gl, FULL, UP);
  const print = program(gl, FULL, PRINT);
  const scene = gl.createFramebuffer();
  const color = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  const flat = target();
  const mips = [target(), target(), target(), target(), target()];

  function target() {
    const tex = gl.createTexture();
    const fb = gl.createFramebuffer();
    return { tex, fb, w: 0, h: 0 };
  }
  function sizeTarget(t, w, h) {
    t.w = Math.max(1, w); t.h = Math.max(1, h);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt, t.w, t.h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  }

  let W = 0;
  let H = 0;
  return {
    programs: [down, up, print],
    begin(w, h, clear = [0, 0, 0]) {
      if (w !== W || h !== H) {
        W = w; H = h;
        gl.bindRenderbuffer(gl.RENDERBUFFER, color);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
        sizeTarget(flat, w, h);
        mips.forEach((m, i) => sizeTarget(m, w >> (i + 1), h >> (i + 1)));
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
      gl.viewport(0, 0, w, h);
      gl.clearColor(...clear, 1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    end({ bloom = 0.7, cut = 0.55, expose = 1, vignette = 0.75, time = 0, fade = 1 } = {}) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat.fb);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.activeTexture(gl.TEXTURE0);
      let from = flat;
      mips.forEach((m, i) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb);
        gl.viewport(0, 0, m.w, m.h);
        gl.bindTexture(gl.TEXTURE_2D, from.tex);
        down.use({ uTex: 0, uStep: [0.5 / from.w * 1.0, 0.5 / from.h * 1.0].map((x) => x * 2), uCut: i ? -0.6 : cut });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        from = m;
      });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = mips.length - 1; i > 0; i--) {
        const to = mips[i - 1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
        gl.viewport(0, 0, to.w, to.h);
        gl.bindTexture(gl.TEXTURE_2D, mips[i].tex);
        up.use({ uTex: 0, uStep: [1 / mips[i].w, 1 / mips[i].h], uGain: 0.82 });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.bindTexture(gl.TEXTURE_2D, flat.tex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, mips[0].tex);
      print.use({ uTex: 0, uGlow: 1, uBloom: bloom * 0.35, uExpose: expose, uVig: vignette, uTime: time, uFade: fade, uRes: [W, H] });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
    },
  };
}
