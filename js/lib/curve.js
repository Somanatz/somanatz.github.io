export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

// a smooth curve through points [[x, y, y2, ...], ...] that never overshoots; returns x => [y, y2, ...]
export function curve(points) {
  const n = points.length, k = points[0].length - 1; const P = points[0][0] < points[n - 1][0] ? points : [...points].reverse(); const M = [];
  for (let c = 1; c <= k; c++) { const d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][c] - P[i][c]) / (P[i + 1][0] - P[i][0])); m.push(d[0]); for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); m.push(d[n - 2]); M.push(m); }
  return (x) => { let i = 0; while (i < n - 2 && x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = clamp((x - P[i][0]) / h), t2 = t * t, t3 = t2 * t; const out = []; for (let c = 0; c < k; c++) out.push((2 * t3 - 3 * t2 + 1) * P[i][c + 1] + (t3 - 2 * t2 + t) * h * M[c][i] + (-2 * t3 + 3 * t2) * P[i + 1][c + 1] + (t3 - t2) * h * M[c][i + 1]); return out; };
}
