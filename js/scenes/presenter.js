// The presenter, rendered with three.js. The body comes from js/lib/body.js (curves, no model files); this file gives it
// skin, cloth, hair and light. Eyes, brows, beard and mouth are drawn on the head by the shader, so they move freely.
// Everything finer than a pixel fades out before it can turn into grain.

import * as THREE from '../vendor/three.module.min.js';
import { BONES, HEAD, HS, EYE, eyeDepth } from '../lib/body.js';
import { card } from '../core/gl.js';

// ---------------------------------------------------------------- the room he is lit by: a tall window on the left, white paper all round.
// Written twice, once for the shader and once for here, where its soft light is summed up into nine numbers.
const PANES = [[[-7, 4.2, 6.5], 0.2205, 0.2397, [9, 8.73, 8.28]], [[9, 2, -3.5], 0.152, 0.456, [2.39, 2.50, 2.60]], [[0, 6.5, -7], 0.366, 0.131, [1.8, 1.8, 1.8]], [[7.5, 2, 7], 0.191, 0.287, [0.95, 0.95, 0.95]]].map(([at, w, h, c]) => { const l = Math.hypot(...at), L = at.map((v) => v / l), k = Math.hypot(L[0], L[2]), R = [L[2] / k, 0, -L[0] / k], U = [L[1] * R[2] - L[2] * R[1], L[2] * R[0] - L[0] * R[2], L[0] * R[1] - L[1] * R[0]]; return { L, R, U, w, h, c }; });
const v3 = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(', ')})`;
const ROOM = /* glsl */`
uniform float uEnv; uniform vec3 uSH[9];
float span(float x, float h, float s) { return smoothstep(-s, s, x + h) - smoothstep(-s, s, x - h); }
vec3 pane(vec3 d, vec3 L, vec3 R, vec3 U, vec2 h, float s, vec3 c) { float k = dot(d, L); vec2 p = vec2(dot(d, R), dot(d, U)) / max(k, .10); return c * span(p.x, h.x, s) * span(p.y, h.y, s) * smoothstep(-.05, .15, k); }
vec3 room(vec3 d, float rough) {
  float s = .010 + rough * rough, y = d.y; vec3 c = mix(vec3(.62, .60, .575), mix(vec3(.50, .52, .55), vec3(.36, .40, .46), smoothstep(0., .9, y)), smoothstep(-.12 - s, .16 + s, y));
  vec3 win = pane(d, ${v3(PANES[0].L)}, ${v3(PANES[0].R)}, ${v3(PANES[0].U)}, vec2(${PANES[0].w}, ${PANES[0].h}), s, ${v3(PANES[0].c)}); float k = max(dot(d, ${v3(PANES[0].L)}), .1); vec2 p = vec2(dot(d, ${v3(PANES[0].R)}), dot(d, ${v3(PANES[0].U)})) / k; float bar = smoothstep(.10, .0, s); win *= 1. - bar * max(1. - smoothstep(.012, .012 + 2. * s, abs(p.x)), 1. - smoothstep(.012, .012 + 2. * s, abs(p.y)));
  c += win; ${PANES.slice(1).map((q) => `c += pane(d, ${v3(q.L)}, ${v3(q.R)}, ${v3(q.U)}, vec2(${q.w}, ${q.h}), s, ${v3(q.c)});`).join(' ')} return c;
}
vec3 soft(vec3 n) { float x = n.x, y = n.y, z = n.z; vec3 r = uSH[0] * .886227; r += uSH[1] * 1.023328 * y + uSH[2] * 1.023328 * z + uSH[3] * 1.023328 * x; r += uSH[4] * .858086 * x * y + uSH[5] * .858086 * y * z + uSH[6] * (.743125 * z * z - .247708) + uSH[7] * .858086 * x * z + uSH[8] * .429043 * (x * x - y * y); return max(r, 0.); }`;
function roomLight() {
  const st = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const sh = Array.from({ length: 9 }, () => new THREE.Vector3()); const N = 5000;
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963; const d = [Math.cos(a) * r, y, Math.sin(a) * r]; const up = st(0, 0.9, y), hz = st(-0.13, 0.17, y); const c = [[0.62, 0.50, 0.36], [0.60, 0.52, 0.40], [0.575, 0.55, 0.46]].map(([g, m, t]) => g + (m + (t - m) * up - g) * hz);
    for (const p of PANES) { const k = dot(d, p.L); if (k <= 0.1) continue; if (Math.abs(dot(d, p.R) / k) < p.w && Math.abs(dot(d, p.U) / k) < p.h) p.c.forEach((v, j) => { c[j] += v * (p === PANES[0] ? 0.84 : 1); }); }
    const [x, , z] = d; [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)].forEach((b, j) => { const w = b * 4 * Math.PI / N; sh[j].x += c[0] * w; sh[j].y += c[1] * w; sh[j].z += c[2] * w; });
  }
  return sh;
}

// ---------------------------------------------------------------- the face, in head space
const FACE = /* glsl */`
varying vec3 vH; varying vec3 vR;
uniform vec3 uEyeH; uniform vec4 uMouth, uBrow; uniform vec3 uLids; uniform vec2 uGaze; uniform mat3 uHeadToView;
const float EX = ${EYE.x.toFixed(4)}, EY = ${EYE.y.toFixed(4)}, ER = ${EYE.r.toFixed(4)}; uniform float uEZ; float pix;
uniform sampler2D uNoise;                // one small tile; its green is its red moved over, so two layers come with one look
float fNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 g = textureLod(uNoise, (i.xy + vec2(37., 17.) * i.z + f.xy + .5) / 128., 0.).yx; return mix(g.x, g.y, f.z); }
float fGrain(vec3 p, float f) { return mix(.5, fNoise(p * f), 1. - smoothstep(.16, .42, f * pix)); }      // grain only while it is larger than a pixel
float fBand(float d, float w) { return 1. - smoothstep(w - pix, w + pix, abs(d)); }
float fCover(float d) { float a = pix * .8; return smoothstep(-a, a, d); }
float fDot(vec2 q) { return exp(-dot(q, q)); }
float fMin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
const vec3 INK = vec3(.0150, .0110, .0105);

// c: colour, rough: roughness, n: normal in head space, occ: how much light reaches in, own: 1 = eye or inside of the mouth
void face(inout vec3 c, inout float rough, inout vec3 n, inout float occ, inout float own) {
  vec3 h = vH, r = vR, rd = normalize(h - uEyeH); float ax = abs(h.x), side = sign(h.x); vec2 q2 = vec2(ax, r.y); pix = max(max(length(dFdx(vR)), length(dFdy(vR))), 1e-5);
  // skin: warmer cheeks and nose, a little deeper round the eyes, never one flat colour
  c = mix(c, c * vec3(1.10, .86, .81), .45 * fDot((q2 - vec2(.074, -.040)) / vec2(.040, .032))); c *= mix(vec3(1.), vec3(1.05, .89, .86), .45 * fDot(vec2(r.x, r.y + .048) / vec2(.024, .019)) * step(0., r.z));
  c *= 1. - .15 * fDot((q2 - vec2(EX, EY)) / vec2(.040, .026)) * step(0., r.z); c *= .965 + .055 * fGrain(r, 60.) + .025 * fGrain(r, 240.);
  c *= 1. - .48 * fDot((q2 - vec2(.0112, -.0665)) / vec2(.0066, .0040)) * step(.05, r.z);                              // nostrils
  c *= 1. - .12 * fDot(vec2(ax - .0320 - .35 * max(0., -.060 - r.y), 0.) / vec2(.0060, 1.)) * smoothstep(-.050, -.064, r.y) * smoothstep(-.100, -.084, r.y) * step(0., r.z);     // the fold beside the mouth

  // beard and moustache, as he wears them: light stubble along the jaw, fuller on the chin, open cheeks, soft edges
  float ed = (fGrain(r, 190.) - .5) * .0085 + (fGrain(r, 520.) - .5) * .0050; float t = clamp((ax - .044) / .078, 0., 1.), line = -.104 + .112 * pow(t, 2.0);
  float jaw = smoothstep(.010, -.024, r.y + ed - line) * smoothstep(.032, .060, ax + ed) * smoothstep(-.058, -.012, r.z);
  float chin = smoothstep(-.1240, -.1430, r.y + ed + .010 * smoothstep(.02, .045, ax)) * (1. - smoothstep(.040, .064, ax) * smoothstep(line - .01, line + .01, r.y)) * smoothstep(-.07, -.05, r.z);
  float soul = smoothstep(.0125, .0030, ax + ed * .6) * smoothstep(-.143, -.133, r.y) * smoothstep(-.1235, -.1290, r.y);
  float link = smoothstep(.0085, .0015, abs(ax - .0455 - .06 * (r.y + .10)) + ed * .5) * smoothstep(-.140, -.125, r.y) * smoothstep(-.084, -.096, r.y) * step(0., r.z);
  float under = 1. - .60 * smoothstep(-.30, -.85, n.y) * smoothstep(-.150, -.182, r.y);
  float mo = r.y + .0872 + (.0150 - .0125 * uMouth.w) * pow(ax / .048, 2.6), stache = smoothstep(.0112, .0016, abs(mo + ed * .5) - .0026 + .0042 * smoothstep(.024, .052, ax) + .0012 * smoothstep(.006, .0, ax)) * smoothstep(.063, .046, ax + ed) * (.58 + .42 * smoothstep(.0004, .0080, ax)) * step(.02, r.z);
  float hairy = max(max(max(jaw * .84, chin), max(soul * .80, link * .42)) * under, stache * .98); float grain = .78 + .44 * (fGrain(vec3(r.x, r.y * .45, r.z), 620.) - .5) + .10 * (fGrain(r, 1300.) - .5);
  c = mix(c, INK * 1.7, clamp(hairy * grain * 1.04, 0., .93)); rough = mix(rough, .66, hairy);

  // short hair fades into the skin at the temples; sideburns run down to the beard
  float g = max(max(r.y - (.1235 + .0030 * sin(r.x * 88. + .8) + .0024 * sin(r.x * 37. - 1.1) - 1.9 * pow(max(0., ax - .045), 1.5)), fMin(r.y - (.030 - 1.05 * max(0., -.012 - r.z)), .030 + .48 * max(0., r.y) - r.z, .040) + .006), min(r.y + .108, -.030 - r.z));
  float bz = r.z + ed * 1.4 + .30 * max(0., .030 - r.y); float burn = smoothstep(.062, .036, bz) * smoothstep(-.012, .012, r.z + ed) * smoothstep(-.070, .012, r.y + ed) * smoothstep(.070, .034, r.y) * smoothstep(.080, .102, ax); float fade = max(smoothstep(-.022, .006, g + ed * .8), burn * .95);
  c = mix(c, INK * 1.15, fade * (.88 + .12 * grain) * .97); rough = mix(rough, .70, fade); own = max(own, max(fade, hairy * .7) * .85);

  // brows
  float lift = side > 0. ? uBrow.y : uBrow.x, tilt = side > 0. ? uBrow.w : uBrow.z; float bu = ax - .0580; float by = r.y - (.0455 + lift * .0110 + tilt * bu * .30 + .0044 * cos((bu - .010) * 38.) - .0026);
  float bt = .0074 * smoothstep(-.0420, -.0240, bu) * (1. - .70 * smoothstep(.000, .040, bu)); float be = (fGrain(vec3(bu - by * .9, by, .005), 400.) - .5) * .0026;
  float brow = smoothstep(.0020, -.0020, abs(by) - bt + be) * smoothstep(.044, .032, bu) * smoothstep(-.0400, -.0310, bu) * step(.02, r.z); c = mix(c, INK * 1.5, brow * .94); rough = mix(rough, .6, brow);

  // eyes: an almond opening, and behind it a real ball that turns
  float u = (h.x - side * EX) * side, y = h.y - EY - u * .050, w = u < 0. ? .0280 : .0306, k = max(0., 1. - (u / w) * (u / w)); float open = side > 0. ? uLids.y : uLids.x, sq = max(uLids.z, uMouth.w * .30);
  float hu = .0156 * pow(k, .58) * (1. + u * 4.6), hl = .0100 * pow(k, .76), meet = -hl * .62, up = mix(meet, hu, open), lo = mix(meet, -hl * (1. - sq * .55), clamp(open * 1.6, 0., 1.)); float slit = min(up - y, y - lo), inEye = fCover(slit) * step(abs(u), w) * step(.03, h.z);
  float crease = (1. - smoothstep(.0, .0034, abs(y - hu - .0058 + .0018 * (1. - open)))) * smoothstep(0., .5, k) * step(.02, h.z); c *= 1. - .34 * crease * mix(.35, 1., open); c *= 1. - .10 * (1. - smoothstep(.0, .0050, abs(y + hl + .0068))) * smoothstep(.15, .7, k) * step(.02, h.z);
  if (inEye > .001) {
    vec3 ce = vec3(side * EX, EY, uEZ), oc = uEyeH - ce; float b = dot(oc, rd), q = b * b - dot(oc, oc) + ER * ER; vec3 en = normalize(oc + rd * (-b - sqrt(max(q, 0.))));
    vec3 gz = normalize(normalize(vec3(sin(uGaze.x), sin(uGaze.y), cos(uGaze.x) * cos(uGaze.y))) + vec3(-side * .030, 0., 0.)); float a = acos(clamp(dot(en, gz), -1., 1.)) * ER, aa = pix * .8; vec3 tx = normalize(cross(vec3(0, 1, 0), gz)), ty = cross(gz, tx); vec2 ep = vec2(dot(en, tx), dot(en, ty)) * ER; float th = atan(ep.y, ep.x);
    vec3 white = vec3(.80, .775, .745) * (1. - .16 * smoothstep(.013, .034, a)); float fib = 1. - smoothstep(.0006, .0020, pix); vec3 iris = mix(vec3(.062, .026, .011), vec3(.020, .009, .005), smoothstep(.004, .0150, a)) * mix(1.02, .75 + .55 * fNoise(vec3(th * 9., a * 260., 3.)), fib); iris += vec3(.120, .050, .018) * smoothstep(.20, -.9, ep.y * 90.) * smoothstep(.0155, .0085, a) * smoothstep(.0055, .0095, a);
    vec3 ec = mix(iris, white, smoothstep(.0152 - aa, .0158 + aa, a)); ec = mix(vec3(.003), ec, smoothstep(.0068 - aa, .0072 + aa, a)); ec *= 1. - .50 * (1. - smoothstep(.0008, .0014 + aa, abs(a - .0152))); occ = mix(occ, (smoothstep(-.001, .0110, up - y) * .72 + .28) * (.72 + .28 * smoothstep(0., .004, y - lo)), inEye);
    float glint = 1. - smoothstep(max(.0033, pix * .7) - aa, max(.0033, pix * .7) + aa, length((ep - vec2(-.0060, .0062)) * vec2(1., .86))), spark = 1. - smoothstep(.0014 - aa, .0014 + aa, length(ep - vec2(.0052, -.0056))); ec = mix(ec, vec3(2.1), glint); ec += vec3(.35) * spark;
    c = mix(c, ec, inEye); float rim = smoothstep(.62, .20, dot(en, -rd)); n = normalize(mix(n, en, inEye)); rough = mix(rough, .09 + .45 * rim, inEye); occ *= 1. - .55 * rim * inEye; own = max(own, inEye);
  }
  float lash = fBand(y - up, .0019 + .0013 * smoothstep(-.02, .03, u)) * smoothstep(0., .06, k) * step(.02, h.z); c = mix(c, INK * .8, lash * .96); rough = mix(rough, .6, lash); own *= 1. - lash; c = mix(c, c * .52, fBand(y - lo + .0003, .0007) * smoothstep(.1, .5, k) * step(.02, h.z) * .6);

  // mouth. x open, y wide (- round), z upper lip raised, w smile
  float op = uMouth.x, wide = uMouth.y, my = -.1085, W = .0315 + .0080 * wide + .0090 * uMouth.w, mx = h.x / W, mk = max(0., 1. - mx * mx), front = step(.05, h.z);
  float corner = (uMouth.w * .0125 - .0012) * mx * mx, drop = op * .0255, yu = my + corner + (.0012 + .0050 * op + .0040 * uMouth.z) * pow(mk, .75), yl = my + corner - drop * pow(mk, .52); float inside = fCover(min(yu - h.y, h.y - yl) - .0004) * step(abs(mx), 1.) * front * smoothstep(.02, .09, op + uMouth.z * .3);
  float Wl = W * 1.04, lk = max(0., 1. - (h.x / Wl) * (h.x / Wl)), puck = 1. - .35 * wide, tu = .0084 * puck * pow(lk, .62) * (1. - .22 * exp(-pow(h.x / .0056, 2.))), tl = .0118 * puck * pow(lk, .56);
  float la = max(.0016, pix), upLip = smoothstep(-la, la, min(h.y - yu + .0016, yu + tu - h.y)), loLip = smoothstep(-la, la, min(yl + .0016 - h.y, h.y - yl + tl)), lips = max(upLip, loLip) * front * step(abs(h.x), Wl);
  c = mix(c, vec3(.235, .088, .074), lips * .62); rough = mix(rough, .36, lips); float bulge = (loLip * ((h.y - yl) / max(tl, .001) + .5) + upLip * ((h.y - yu) / max(tu, .001) - .5)) * lips; n = normalize(n + vec3(0., bulge * .75 * smoothstep(0., .35, lk), 0.));
  c = mix(c, c * .26, (1. - smoothstep(.0003, .0012 + pix * .6, abs(h.y - (my + corner + .0004)))) * smoothstep(1.06, .92, abs(mx)) * (1. - inside) * front * smoothstep(.10, .03, op) * .9); c *= 1. - .20 * fDot((vec2(ax, h.y) - vec2(W + .0025, my + uMouth.w * .0078)) / vec2(.0052, .0060)) * front;
  if (inside > .001) {
    vec2 q = h.xy - rd.xy / min(rd.z, -.2) * -.0090; vec3 ic = vec3(.050, .009, .009) * (.5 + .5 * smoothstep(-.03, 0., h.y - my)); float edge = yu - .0084 - .0022 * mx * mx, ta = max(.0006, pix * .7), teeth = smoothstep(-ta, ta, q.y - edge - .0070 * smoothstep(-.10, -.75, wide)) * smoothstep(W * .92, W * .74, abs(q.x));
    ic = mix(ic, vec3(.74, .71, .66) * (1. - .14 * (1. - smoothstep(.0002, .0008, pix)) * (1. - smoothstep(.0, .0007, abs(fract(q.x / .0086 + .5) - .5) * .0086))) * smoothstep(yu + .001, yu - .0055, h.y), teeth); float ton = smoothstep(.02, -.02, length((q - vec2(0., yl - .002)) / vec2(W * .70, .0105 + .003 * op)) - 1.); ic = mix(ic, vec3(.38, .11, .10) * (.55 + .45 * smoothstep(yl - .002, yl + .010, h.y)), ton * (1. - teeth));
    c = mix(c, ic, inside); rough = mix(rough, .35, inside); own = max(own, inside * .8); occ = mix(occ, .75, inside);
  }
}`;

const JAW = /* glsl */`
vec3 fh = (transformed - uHead) / uHS; vR = fh;
{ float m = smoothstep(-.070, -.120, fh.y) * smoothstep(-.050, .020, fh.z); float a = uMouth.x * .19 * m; vec2 c0 = vec2(-.045, -.012), q = fh.yz - c0; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; fh.yz = q + c0;
  vec2 e = vec2(abs(fh.x) - .046, fh.y + .098) / vec2(.024, .026); fh += vec3(sign(fh.x) * .0055, .0072, .0028) * exp(-dot(e, e)) * step(0., fh.z) * uMouth.w; }
vH = fh; transformed = fh * uHS + uHead;`;

// light that sinks into skin comes back warm where the shadow starts
const SKIN = /* glsl */`{ float nl = dot(normal, directionalLights[0].direction); float edge = smoothstep(-.45, .02, nl) * smoothstep(.52, -.02, nl); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * edge * vec3(.046, .013, .006) * soak; }`;
// the room, instead of an environment picture
const LIT = /* glsl */`{ vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix), wr = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); iblIrradiance += soft(wn) * uEnv; radiance += room(normalize(mix(wr, wn, material.roughness * material.roughness * .6)), material.roughness) * uEnv; }`;

// ---------------------------------------------------------------- everything but the face. Colour, then: roughness, soft edge light of cloth, skin, shine
const LOOKS = {
  skin: [[0.348, 0.190, 0.128], [0.58, 0, 1, 0.58]], hair: [[0.0190, 0.0155, 0.0170], [0.50, 0, 0, 0.55]], shirt: [[0.300, 0.378, 0.468], [0.84, 0.30, 0, 0.45]], button: [[0.72, 0.76, 0.80], [0.30, 0, 0, 1]], trousers: [[0.031, 0.039, 0.060], [0.88, 0.16, 0, 0.45]],
  shoe: [[0.74, 0.735, 0.72], [0.52, 0, 0, 0.8]], sole: [[0.80, 0.795, 0.78], [0.66, 0, 0, 0.7]], lace: [[0.84, 0.83, 0.81], [0.82, 0.1, 0, 0.5]], strap: [[0.0103, 0.0110, 0.0130], [0.55, 0, 0, 0.8]], glass: [[0.0016, 0.0016, 0.0019], [0.08, 0, 0, 1.4]],
};
const BODY = /* glsl */`
flat varying float vKind; varying float vTint; varying vec3 vAlong; uniform vec3 uTone[${Object.keys(LOOKS).length}]; uniform vec4 uLook[${Object.keys(LOOKS).length}];`;
// hair shines in a band across the locks, not in spots
const HAIR = /* glsl */`
if (kind == 1) {
  vec3 along = normalize(vAlong - normal * dot(vAlong, normal) + 1e-5);
  vec3 H = normalize(directionalLights[0].direction + geometryViewDir); float a1 = dot(normalize(along + normal * .16), H), a2 = dot(normalize(along - normal * .10), H), wrap = clamp(dot(normal, directionalLights[0].direction) * .6 + .4, 0., 1.);
  reflectedLight.directSpecular += directionalLights[0].color * wrap * vTint * vTint * (vec3(.0125, .0130, .0155) * pow(max(0., 1. - a1 * a1), 26.) + vec3(.0085, .0065, .0055) * pow(max(0., 1. - a2 * a2), 7.));
}`;

function geometry({ pos, nor, along, si, sw, look, idx }) {
  const g = new THREE.BufferGeometry(); for (const [name, list, n] of [['position', pos, 3], ['normal', nor, 3], ['along', along, 3], ['look', look, 2], ['skinIndex', si, 4], ['skinWeight', sw, 4]]) g.setAttribute(name, new THREE.BufferAttribute(list, n));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
// the body is drawn in a worker; if a browser cannot do that, here instead
function drawBody() {
  const here = async () => { const [{ makeBody }, { packBody }] = await Promise.all([import('../lib/body.js'), import('../lib/pack.js')]); return packBody(makeBody()); };
  return new Promise((done) => { let w; const fallBack = () => { w?.terminate(); done(here()); }; try { w = new Worker(new URL('../lib/body-worker.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => { done(e.data); w.terminate(); }; w.onerror = fallBack; } catch { fallBack(); } });
}
function noiseTile(n = 128) { let s = 7; const v = Array.from({ length: n * n }, () => { s = (s * 16807) % 2147483647; return s & 255; }); const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; d[k] = v[y * n + x]; d[k + 1] = v[((y - 17 + n) % n) * n + (x - 37 + n) % n]; d[k + 3] = 255; } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
const swap = (s, pairs) => { for (const [a, b] of pairs) { if (!s.includes(a)) throw new Error(`shader has no ${a}`); s = s.replace(a, b); } return s; };

let body3d = null; export const prepare = () => (body3d ??= drawBody());        // can be asked for early, long before he is needed

// still: resolves when nothing on the page moves; browsers that cannot compile on the side wait for it
export async function create(canvas, { shadow = 512, dpr = 2, still = null } = {}) {
  const drawing = prepare();
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch { return null; }
  const gl = renderer.getContext(); renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('check');       // asking makes the page wait
  renderer.setClearColor(0, 0); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);

  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.castShadow = true; key.shadow.mapSize.set(shadow, shadow); key.shadow.bias = -0.0020; key.shadow.normalBias = 0.022; Object.assign(key.shadow.camera, { left: -1.15, right: 1.15, top: 1.15, bottom: -1.15, near: 0.5, far: 9 }); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xffffff, 1); scene.add(rim, rim.target);

  // ---- two materials for all of him
  const lit = { uEnv: { value: 1 }, uSH: { value: roomLight() } };
  const shared = { ...lit, uHead: { value: new THREE.Vector3(...HEAD) }, uHS: { value: HS }, uEyeH: { value: new THREE.Vector3() }, uMouth: { value: new THREE.Vector4() }, uBrow: { value: new THREE.Vector4() }, uLids: { value: new THREE.Vector3(1, 1, 0) }, uGaze: { value: new THREE.Vector2() }, uHeadToView: { value: new THREE.Matrix3() }, uEZ: { value: eyeDepth() - EYE.r + 0.0010 } };
  shared.uNoise = { value: noiseTile() };
  const parts = Object.values(LOOKS); const table = { ...lit, uTone: { value: parts.map(([c]) => new THREE.Vector3(...c)) }, uLook: { value: parts.map(([, l]) => new THREE.Vector4(...l)) } };
  const face = new THREE.MeshStandardMaterial({ color: new THREE.Color(...LOOKS.skin[0]), roughness: LOOKS.skin[1][0] }); face.customProgramCacheKey = () => 'face';
  face.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared); s.vertexShader = swap(s.vertexShader, [['#include <common>', '#include <common>\nvarying vec3 vH; varying vec3 vR; uniform vec3 uHead; uniform float uHS; uniform vec4 uMouth;'], ['#include <begin_vertex>', `#include <begin_vertex>\n${JAW}`]]);
    s.fragmentShader = swap(s.fragmentShader, [['#include <common>', `#include <common>\n${ROOM}\n${FACE}`], ['#include <normal_fragment_maps>', 'vec3 nHead = normalize(transpose(uHeadToView) * normal); float occ = 1., own = 0.; face(diffuseColor.rgb, roughnessFactor, nHead, occ, own); diffuseColor.rgb *= occ; normal = normalize(uHeadToView * nHead); float soak = 1. - own;'], ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= mix(1., .58, soak);'], ['#include <lights_fragment_maps>', LIT], ['#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKIN}`]]);
  };
  const body = new THREE.MeshStandardMaterial(); body.customProgramCacheKey = () => 'body';
  body.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, table); s.vertexShader = swap(s.vertexShader, [['#include <common>', '#include <common>\nattribute vec2 look; attribute vec3 along; flat varying float vKind; varying float vTint; varying vec3 vAlong;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvKind = look.x; vTint = look.y; vAlong = normalMatrix * (skinMatrix * vec4(along, 0.)).xyz;']]);
    s.fragmentShader = swap(s.fragmentShader, [['#include <common>', `#include <common>\n${ROOM}\n${BODY}`], ['#include <color_fragment>', 'int kind = int(vKind + .5); vec4 look = uLook[kind]; diffuseColor.rgb = uTone[kind] * vTint; float soak = look.z;'], ['#include <roughnessmap_fragment>', 'float roughnessFactor = look.x;'], ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= look.w;'], ['#include <lights_fragment_maps>', `${LIT} radiance *= vTint;`],
      ['#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKIN}\n{ float edge = 1. - clamp(dot(normal, geometryViewDir), 0., 1.); reflectedLight.indirectDiffuse += look.y * edge * edge * sqrt(edge) * vTint * iblIrradiance * RECIPROCAL_PI * vec3(.80, .88, 1.) * (diffuseColor.rgb * .5 + .12); }\n${HAIR}`]]);
  };

  // ---- one skeleton for everything
  const bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; }); const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); const I = new THREE.Matrix4();
  const drawn = await drawing; const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); const skinned = (g, m) => { const o = new THREE.SkinnedMesh(g, m); o.bind(skeleton, I); o.frustumCulled = false; o.matrixAutoUpdate = false; return o; };
  const meshes = [['face', face], ['body', body]].map(([k, m]) => { const o = skinned(geometry(drawn[k]), m); o.castShadow = true; o.receiveShadow = true; o.customDepthMaterial = depth; o.name = k; scene.add(o); return o; });

  // ---- the floor he stands on: his shadow, softer the further it falls, and the dark right under his shoes
  const ground = { uStand: { value: new THREE.Vector2() }, uSole: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uCast: { value: 0.3 } };
  const floorLook = new THREE.ShadowMaterial({ color: 0x10131c, opacity: 1 }); floorLook.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, ground); s.vertexShader = swap(s.vertexShader, [['#include <common>', '#include <common>\nvarying vec3 vGround;'], ['#include <project_vertex>', '#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.)).xyz;']]);
    s.fragmentShader = swap(s.fragmentShader, [['void main() {', `varying vec3 vGround; uniform vec2 uStand; uniform vec4 uSole[2]; uniform float uCast;
float fall(float far) { vec4 q = vDirectionalShadowCoord[0]; vec3 p = q.xyz / q.w; if (p.z > 1. || p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) return 0.; float s = 0., R = (.006 + .050 * far); for (int i = 0; i < 28; i++) { float f = float(i) + .5; vec2 o = vec2(cos(f * 2.39996), sin(f * 2.39996)) * sqrt(f / 28.) * R; float d = unpackRGBAToDepth(texture2D(directionalShadowMap[0], p.xy + o)); s += smoothstep(-.001, .004, p.z - d); } return s / 28.; }
float sole(vec4 f) { vec2 q = vGround.xz - f.xy; q = vec2(q.x * cos(f.z) - q.y * sin(f.z), q.x * sin(f.z) + q.y * cos(f.z)) / vec2(.082, .165); return f.w * exp(-dot(q, q) * 1.5); }
void main() {`], ['opacity * ( 1.0 - getShadowMask() )', 'max(uCast > .01 ? uCast * fall(clamp(length(vGround.xz - uStand) / 1.4, 0., 1.)) * smoothstep(1.35, .10, length(vGround.xz - uStand)) : 0., max(sole(uSole[0]), sole(uSole[1])))']]);
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), floorLook); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // ---- get everything ready before he is seen, without making the page wait: compile, let the card finish, then load one mesh at a time
  const holder = new THREE.Scene(); holder.add(skinned(meshes[1].geometry, depth)); const target = new THREE.WebGLRenderTarget(4, 4); const frame = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 120); });
  const finished = () => new Promise((done) => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const t0 = performance.now(); const look = () => { const k = s && !gl.isContextLost() ? gl.clientWaitSync(s, 0, 0) : gl.CONDITION_SATISFIED; if (k === gl.TIMEOUT_EXPIRED && performance.now() - t0 < 9000) setTimeout(look, 20); else { gl.deleteSync(s); done(); } }; setTimeout(look, 20); });
  async function ready() {
    const parallel = gl.getExtension('KHR_parallel_shader_compile'); if (!parallel) await still; const step = async (what, from) => { const p = renderer.compileAsync(what, camera, scene); if (from) renderer.setRenderTarget(null); if (!parallel) { card.busy = true; try { await finished(); } finally { card.busy = false; } } await p; };
    for (const m of [...meshes, floor]) { const one = new THREE.Scene(); const at = m.parent; one.add(m); await step(one); at.add(m); await frame(); }
    renderer.setRenderTarget(target); await step(holder, true); holder.clear(); target.dispose();
  }

  const hb = BONES.findIndex(([n]) => n === 'head'), feet = ['footR', 'footL'].map((f) => BONES.findIndex(([n]) => n === f)); const eyeAt = new THREE.Vector3(), m3 = new THREE.Matrix3(), inv = new THREE.Matrix4();
  const DAY = { key: [-0.62, 1.02, 0.80], keyC: [1, 0.955, 0.89], keyI: 2.9, rim: [0.8, 0.5, -0.8], rimC: [0.86, 0.93, 1], rimI: 1.2, env: 0.78, exposure: 1.0, shadow: 0.30, contact: 0.5 };
  let tick = 0;
  const me = {
    renderer, scene, camera, meshes, looks: table, DAY,
    size(w, h, ratio = dpr) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; },
    draw(palette, pose, { eye, at, fov = 24, shift = [0, 0], light = DAY }) {
      for (let b = 0; b < bones.length; b++) { const o = b * 12, e = bones[b].matrixWorld.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = palette[o + r * 4 + c]; }
      camera.fov = fov; camera.position.set(...eye); camera.up.set(0, 1, 0); camera.lookAt(...at); camera.updateProjectionMatrix(); if (shift[0] || shift[1]) { camera.projectionMatrix.elements[8] += shift[0]; camera.projectionMatrix.elements[9] += shift[1]; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); } camera.updateMatrixWorld();
      const L = { ...DAY, ...light }; const X = pose.at[0]; key.position.set(X + L.key[0] * 3.4, 0.85 + L.key[1] * 3.4, L.key[2] * 3.4); key.target.position.set(X, 0.85, 0); key.color.setRGB(...L.keyC); key.intensity = L.keyI; rim.position.set(X + L.rim[0] * 3, 1 + L.rim[1] * 3, L.rim[2] * 3); rim.target.position.set(X, 1, 0); rim.color.setRGB(...L.rimC); rim.intensity = L.rimI; lit.uEnv.value = L.env; renderer.toneMappingExposure = L.exposure;
      ground.uStand.value.set(X, 0); ground.uCast.value = L.shadow; floor.position.x = X; floor.visible = L.shadow > 0.01 || L.contact > 0.01;
      feet.forEach((f, i) => { const e = bones[f].matrixWorld.elements, q = BONES[f]; const x = e[0] * q[2] + e[4] * q[3] + e[8] * q[4] + e[12], y = e[1] * q[2] + e[5] * q[3] + e[9] * q[4] + e[13], z = e[2] * q[2] + e[6] * q[3] + e[10] * q[4] + e[14], a = Math.atan2(e[8], e[10]); ground.uSole.value[i].set(x + Math.sin(a) * 0.040, z + Math.cos(a) * 0.040, a, L.contact * Math.max(0, 1 - Math.max(0, y - 0.10) / 0.10)); });
      const h = bones[hb].matrixWorld; inv.copy(h).invert(); eyeAt.copy(camera.position).applyMatrix4(inv); shared.uEyeH.value.set((eyeAt.x - HEAD[0]) / HS, (eyeAt.y - HEAD[1]) / HS, (eyeAt.z - HEAD[2]) / HS); m3.setFromMatrix4(h); shared.uHeadToView.value.setFromMatrix4(camera.matrixWorldInverse).multiply(m3);
      shared.uMouth.value.set(...pose.mouth); shared.uBrow.value.set(...pose.brow); shared.uLids.value.set(pose.lids[0], pose.lids[1], 0); shared.uGaze.value.set(...pose.gaze);
      tick += 1; if (L.shadow > 0.02 || tick % 2) renderer.shadowMap.needsUpdate = true;                 // where no shadow falls on the floor, every other picture is plenty
      renderer.render(scene, camera);
    },
    dispose() { renderer.dispose(); },
  };
  await ready(); return me;
}
