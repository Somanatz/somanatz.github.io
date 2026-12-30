// Light on the presenter, so he belongs to whatever is behind him.
const paper = { key: [-0.62, 1.02, 0.80], keyC: [1, 0.955, 0.89], keyI: 2.9, rim: [0.8, 0.5, -0.8], rimC: [0.86, 0.93, 1], rimI: 1.2, env: 0.84, exposure: 1.10, shadow: 0.30, contact: 0.5 };
const PART = { morning: {}, afternoon: { keyC: [1, 0.975, 0.94] }, evening: { keyC: [1, 0.80, 0.60], env: 0.66, rimC: [0.70, 0.80, 1] }, night: { keyC: [0.78, 0.86, 1], keyI: 2.3, env: 0.60, rimC: [1, 0.86, 0.66] } };
export const looksFor = (part) => ({
  paper: { ...paper, ...PART[part] },
  eye: { ...paper, keyC: [1, 0.93, 0.84], keyI: 2.7, env: 0.62, rimC: [1, 0.74, 0.42], rimI: 2.8, shadow: 0, contact: 0.30 },
  city: { ...paper, key: [-0.5, 0.9, 0.7], keyC: [1, 0.80, 0.60], keyI: 2.6, rim: [0.8, 0.35, -0.7], rimC: [0.26, 0.46, 1], rimI: 4.6, env: 0.46, shadow: 0, contact: 0 },
  library: { ...paper, key: [-0.7, 1.15, 0.45], keyC: [1, 0.80, 0.54], keyI: 3.0, rim: [0.7, 0.3, -0.8], rimC: [0.50, 0.62, 1], rimI: 1.6, env: 0.42, shadow: 0, contact: 0 },
  face: { ...paper, key: [-0.8, 0.5, 0.8], keyC: [0.42, 0.66, 1], keyI: 2.6, rim: [0.7, 0.5, -0.7], rimC: [0.22, 0.52, 1], rimI: 4.4, env: 0.30, shadow: 0, contact: 0 },
  stage: { ...paper, key: [0.35, 1.2, 0.75], keyC: [1, 0.86, 0.64], keyI: 3.2, rim: [-0.8, 0.5, -0.6], rimC: [1, 0.30, 0.20], rimI: 3.2, env: 0.42, shadow: 0, contact: 0 },
  tunnel: { ...paper, key: [-0.5, 0.8, 0.9], keyC: [0.88, 0.93, 1], keyI: 2.6, rim: [-0.5, 0.5, -1], rimC: [0.28, 0.48, 1], rimI: 5.0, env: 0.42, shadow: 0, contact: 0 },
  dark: { ...paper, keyC: [1, 0.95, 0.88], keyI: 2.5, rimC: [0.42, 0.58, 1], rimI: 2.6, env: 0.52, shadow: 0, contact: 0 },
});
export const blend = (a, b, t) => { const o = {}; for (const k in b) o[k] = Array.isArray(b[k]) ? b[k].map((v, i) => a[k][i] + (v - a[k][i]) * t) : a[k] + (b[k] - a[k]) * t; return o; };
