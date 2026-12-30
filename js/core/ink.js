// Hand-drawn marks. Shapes wobble a little, and every mark draws itself on.

const NS = 'http://www.w3.org/2000/svg';
const rnd = (a) => (Math.random() - 0.5) * 2 * a;

// A pen circle around a box: overshoots its own start, like a real one
export function circlePath({ x, y, w, h }) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2 + 12;
  const ry = h / 2 + 5;
  const from = -2.5 + rnd(0.15);
  const turn = Math.PI * 2 + 0.42;
  const n = 14;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = from + (turn * i) / n;
    const drift = 1 + (i / n) * 0.045;
    pts.push([cx + Math.cos(a) * (rx * drift + rnd(2.2)), cy + Math.sin(a) * (ry * drift + rnd(1.6))]);
  }
  return through(pts);
}

export function boxPath({ x, y, w, h }, j = 1.6) {
  const c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => [a + rnd(j), b + rnd(j)]);
  const over = 7;
  return `M${c[0][0] - over} ${c[0][1]}L${c[1][0] + over * 0.4} ${c[1][1]}M${c[1][0]} ${c[1][1] - over}L${c[2][0]} ${c[2][1] + over * 0.5}M${c[2][0] + over} ${c[2][1]}L${c[3][0] - over * 0.4} ${c[3][1]}M${c[3][0]} ${c[3][1] + over}L${c[0][0]} ${c[0][1] - over * 0.6}`;
}

function through(p) {
  let d = `M${p[0].map((v) => v.toFixed(1)).join(' ')}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
    d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return d;
}

export function draw(svg, d, { ms = 520, delay = 0 } = {}) {
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  const len = path.getTotalLength();
  if (document.documentElement.dataset.motion === 'on') {
    path.style.strokeDasharray = len;
    path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: ms, delay, easing: 'cubic-bezier(.4,.1,.2,1)', fill: 'both' });
  }
  return path;
}

// Circle an inline element, one loop per line it wraps onto
export function circleText(svg, el) {
  const base = svg.getBoundingClientRect();
  return [...el.getClientRects()].filter((r) => r.width > 4).map((r, i) =>
    draw(svg, circlePath({ x: r.left - base.left, y: r.top - base.top + r.height * 0.1, w: r.width, h: r.height * 0.86 }), { delay: i * 260 }));
}
