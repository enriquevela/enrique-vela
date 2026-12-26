// The name, drawn for this site: V E L A cut to the curve of a loan.
// Everything is returned as polygons, so the same drawing serves the cloth, the static fallback and the icons.

import { owed } from './loan.js';

const lerp = (a, b, t) => a + (b - a) * t;

// Points of the leech (the curved edge), and the same line moved inwards by d.
function leech({ x0, w, head, foot, G }, n = 160) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([x0 + t * w, foot - (foot - head) * owed(t, G)]);
  }
  return pts;
}
function inset(pts, d) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    out.push([pts[i][0] - (dy / l) * d, pts[i][1] + (dx / l) * d]);
  }
  return out;
}
function yAt(pts, x) {
  if (x <= pts[0][0]) {
    const [a, b] = pts;
    return a[1] + ((x - a[0]) * (b[1] - a[1])) / (b[0] - a[0] || 1);
  }
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][0] >= x) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      return ay + ((x - ax) * (by - ay)) / (bx - ax || 1);
    }
  }
  return pts[pts.length - 1][1];
}
function xAt(pts, y) {
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][1] >= y) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      return ax + ((y - ay) * (bx - ax)) / (by - ay || 1);
    }
  }
  return pts[pts.length - 1][0];
}

/* box: { x0, w, head, foot, G }. Returns { sail, letters: [{ outer, holes }], T, bot } */
export function vela(box, opts = {}) {
  const { x0, w, foot, head } = box;
  const h = foot - head;
  const m = opts.margin ?? Math.max(11, Math.min(w * 0.026, h * 0.03));
  const gap = opts.gap ?? Math.max(6, w * 0.017);
  const edge = leech(box);
  const cut = inset(edge, m);
  const bot = foot - m;
  const T = (x) => Math.min(bot, yAt(cut, x));
  const run = (a, b, f = (x) => T(x), n = 26) => Array.from({ length: n + 1 }, (_, i) => { const x = lerp(a, b, i / n); return [x, f(x)]; });

  const left = x0 + m;
  const right = xAt(cut, bot);
  const usable = right - left - gap * 3;
  const share = opts.widths ?? [0.274, 0.232, 0.196, 0.298];
  const letters = [];
  let x = left;

  // V: two strokes and one deep, narrow notch
  {
    const lw = share[0] * usable;
    const k = lw * 0.425;
    const b = lw * 0.245;
    const c = x + lw / 2;
    letters.push({
      outer: [...run(x, x + k), [c, lerp(T(c), bot, 0.8)], ...run(x + lw - k, x + lw), [c + b, bot], [c - b, bot]],
      holes: [],
    });
    x += lw + gap;
  }

  const bar = h * (opts.bar ?? 0.118);

  // E: the top arm follows the curve, the middle one follows half of it
  {
    const lw = share[1] * usable;
    const s = lw * 0.47;
    const mid = (X) => lerp(T(X), bot, 0.47);
    const e = x + lw;
    const e2 = x + lw * 0.9;
    letters.push({
      outer: [
        ...run(x, e),
        ...run(e, x + s, (X) => Math.min(bot - bar * 2.2, T(X) + bar)),
        ...run(x + s, e2, mid),
        ...run(e2, x + s, (X) => mid(X) + bar * 0.92),
        [x + s, bot - bar], [e, bot - bar], [e, bot], [x, bot],
      ],
      holes: [],
    });
    x += lw + gap;
  }

  // L
  {
    const lw = share[2] * usable;
    const s = lw * 0.52;
    letters.push({ outer: [...run(x, x + s), [x + s, bot - bar], [x + lw, bot - bar], [x + lw, bot], [x, bot]], holes: [] });
    x += lw + gap;
  }

  // A: its right side is the leech itself
  {
    const lw = right - x;
    const ax = x + lw * 0.3;
    const b = lw * 0.115;
    const top = T(ax);
    const th = Math.min(lw * 0.3, (bot - top) * 0.31);
    const L0 = [x, bot];
    const L1 = [ax - b, T(ax - b)];
    const ll = Math.hypot(L1[0] - L0[0], L1[1] - L0[1]);
    const nx = -(L1[1] - L0[1]) / ll;
    const ny = (L1[0] - L0[0]) / ll;
    const inL = (y) => { const px = L0[0] + nx * th; const py = L0[1] + ny * th; return px + ((y - py) * (L1[0] - L0[0])) / (L1[1] - L0[1]); };
    const inner = inset(edge, m + th * 0.92);
    const inR = (y) => xAt(inner, y);
    // where the two inner lines meet
    let y0 = top;
    for (let i = 0; i <= 400; i++) { const y = lerp(top, bot, i / 400); if (inR(y) - inL(y) > 0.5) { y0 = y; break; } }
    const span = bot - y0;
    const c0 = y0 + span * 0.53;
    const c1 = y0 + span * 0.8;
    const hole = (ya, yb) => {
      const n = 14;
      const a = Array.from({ length: n + 1 }, (_, i) => { const y = lerp(ya, yb, i / n); return [inL(y), y]; });
      const z = Array.from({ length: n + 1 }, (_, i) => { const y = lerp(yb, ya, i / n); return [Math.max(inL(y), inR(y)), y]; });
      return [...a, ...z];
    };
    letters.push({ outer: [L0, ...run(ax - b, right, T, 60)], holes: [hole(y0, c0), hole(c1, bot)] });
  }

  return { sail: [[x0, foot], ...edge], edge, letters, bot, T, m, h };
}

export function trace(g, pts) {
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

// Paints the sail and the name on a 2D context, in CSS pixels.
export function paintVela(g, box, { ink = '#0b0b0c', cloth = '#fff', seam = 'rgba(0,0,0,.09)', ...opts } = {}) {
  const v = vela(box, opts);
  g.fillStyle = cloth;
  g.beginPath();
  trace(g, v.sail);
  g.fill();
  if (seam) {
    g.save();
    g.beginPath();
    trace(g, v.sail);
    g.clip();
    g.strokeStyle = seam;
    seams(g, box, v.edge);
    g.restore();
  }
  g.fillStyle = ink;
  for (const l of v.letters) {
    g.beginPath();
    trace(g, l.outer);
    l.holes.forEach((p) => trace(g, p));
    g.fill('evenodd');
  }
  return v;
}

// Cross-cut panels: each seam leaves the leech at a right angle, as a sailmaker would lay them.
function seams(g, { x0, w, head, foot }, edge) {
  const h = foot - head;
  const slope = Math.min(0.42, (w / h) * 0.42);
  const n = 8;
  g.lineWidth = Math.max(1, w * 0.0018);
  for (let i = 1; i < n; i++) {
    const p = edge[Math.round((i / n) * (edge.length - 1) * 0.98)];
    g.beginPath();
    g.moveTo(p[0] + 60, p[1] - 60 * slope);
    g.lineTo(x0 - 10, p[1] + (p[0] - x0 + 10) * slope);
    g.stroke();
  }
}

export const toPath = (pts, d = 1) => 'M' + pts.map(([x, y]) => `${+x.toFixed(d)} ${+y.toFixed(d)}`).join('L') + 'Z';
