// Joins the pieces of the body into flat lists the graphics card can read, with smooth normals.
export const KINDS = ['skin', 'hair', 'shirt', 'button', 'trousers', 'shoe', 'sole', 'lace', 'strap', 'glass'];

export function pack(pieces) {
  let nv = 0, ni = 0; for (const p of pieces) { nv += p.pos.length / 3; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), along = new Float32Array(nv * 3), si = new Float32Array(nv * 4), sw = new Float32Array(nv * 4), look = new Float32Array(nv * 2), idx = new Uint32Array(ni); let v = 0, i = 0;
  for (const p of pieces) {
    const n = p.pos.length / 3, P = p.pos; pos.set(P, v * 3); along.set(p.along, v * 3); const N = new Float32Array(n * 3);
    for (let t = 0; t < p.idx.length; t += 3) {
      const a = p.idx[t] * 3, b = p.idx[t + 1] * 3, c = p.idx[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
      for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; }
    }
    for (let k = 0; k < n; k++) {
      const l = Math.hypot(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]) || 1; for (let c = 0; c < 3; c++) nor[(v + k) * 3 + c] = N[k * 3 + c] / l;
      look[(v + k) * 2] = p.kind ?? 0; look[(v + k) * 2 + 1] = p.tint?.[k] ?? 1; const w = p.w[k]; for (let c = 0; c < Math.min(4, w.length); c++) { si[(v + k) * 4 + c] = w[c][0]; sw[(v + k) * 4 + c] = Math.max(0, w[c][1]); }
    }
    for (let t = 0; t < p.idx.length; t++) idx[i++] = p.idx[t] + v; v += n;
  }
  return { pos, nor, along, si, sw, look, idx };
}

// two meshes are enough for all of him: the face, which has its own shader, and everything else
export const packBody = (body) => ({ face: pack(body.face), body: pack(KINDS.flatMap((k, kind) => body[k].map((p) => ({ ...p, kind })))) });
