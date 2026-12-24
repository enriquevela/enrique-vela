/* Drawings on canvas: timeline, theory curves, policy map, weekly charts and futures. */
import { DAYS, WEEKS, CLOSED, RUSH, clamp, phi } from './model.js';

export const C = {
  ink: '#1b1917', soft: '#44403c', muted: '#78716c', line: '#e4ded4', strong: '#cfc7ba', paper: '#faf8f4',
  red: '#730f17', gold: '#b8893a', kraft: '#dfc496', blue: '#3d5a74', green: '#6c8461',
};
const MONO = '11px ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace';
const SANS = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const money = (n) => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
export const short = (n) => {
  const a = Math.abs(n);
  const s = n < 0 ? '−$' : '$';
  if (a >= 1e6) return `${s}${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `${s}${Math.round(a / 1e3)}k`;
  if (a >= 1e3) return `${s}${(a / 1e3).toFixed(1)}k`;
  return s + Math.round(a);
};
export const num = (n) => Math.round(n).toLocaleString('en-US');

export function fit(cv) {
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  return { g, W, H };
}

function ticks(max, n = 4, min = 0) {
  const span = max - min || 1;
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw);
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(v);
  return out;
}

function text(g, s, x, y, { align = 'left', color = C.muted, font = MONO, halo = false } = {}) {
  g.font = font;
  g.textAlign = align;
  if (halo) {
    g.strokeStyle = 'rgba(250, 248, 244, 0.9)';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.strokeText(s, x, y);
  }
  g.fillStyle = color;
  g.fillText(s, x, y);
}

function yAxis(g, W, y, values, fmt, padL, padR) {
  values.forEach((v) => {
    g.strokeStyle = v === 0 ? C.strong : C.line;
    g.lineWidth = 1;
    const yy = Math.round(y(v)) + 0.5;
    g.beginPath();
    g.moveTo(padL, yy);
    g.lineTo(W - padR, yy);
    g.stroke();
    text(g, fmt(v), padL - 9, yy + 4, { align: 'right' });
  });
}

function line(g, xs, ys, color, width, dash = []) {
  g.beginPath();
  for (let i = 0; i < xs.length; i++) g.lineTo(xs[i], ys[i]);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.setLineDash(dash);
  g.stroke();
  g.setLineDash([]);
}

export const PAD = { l: 54, r: 14 };

/* shaded weeks where something happened */
function events(g, p, x, top, bottom, labels) {
  const band = (from, days, color, name) => {
    if (from === null) return;
    const a = x(from);
    const b = x(Math.min(DAYS, from + days));
    if (b < PAD.l || a > x(DAYS)) return;
    g.fillStyle = color;
    g.fillRect(Math.max(PAD.l, a), top, b - Math.max(PAD.l, a), bottom - top);
    if (labels) text(g, name, Math.max(PAD.l, a) + 4, top + 12, { color: C.soft, font: SANS, halo: true });
  };
  band(p.closed, CLOSED, 'rgba(61, 90, 116, 0.16)', 'Route closed');
  band(p.rush, RUSH, 'rgba(115, 15, 23, 0.1)', 'Double demand');
}

/* ── stock, day by day ── */
export function timeline(cv, sim, p, info, hidden, win) {
  const { g, W, H } = fit(cv);
  const { rec } = sim;
  const top = 10;
  const bottom = H - 24;
  const [a, b] = win;
  const x = (d) => PAD.l + ((d - a) / (b - a)) * (W - PAD.l - PAD.r);
  let max = 1;
  for (let t = Math.floor(a); t < b; t++) max = Math.max(max, hidden.has('on') ? 0 : rec.inv[t], hidden.has('position') ? 0 : rec.ip[t]);
  if (!hidden.has('level')) max = Math.max(max, info.level);
  max *= 1.04;
  const y = (v) => bottom - (v / max) * (bottom - top);
  events(g, p, x, top, bottom, true);
  yAxis(g, W, y, ticks(max, 4), num, PAD.l, PAD.r);
  const span = (b - a) / 7;
  const every = span > 60 ? (W < 560 ? 26 : 13) : 4;
  for (let w = Math.ceil(a / 7 / every) * every; w <= b / 7; w += every) {
    if (x(w * 7) > W - 26) break;
    text(g, w === 0 ? 'week 1' : String(w + 1), x(w * 7), H - 6, { align: w === 0 ? 'left' : 'center' });
  }

  g.save();
  g.beginPath();
  g.rect(PAD.l, 0, W - PAD.l - PAD.r, H);
  g.clip();
  const days = [];
  const inv = [];
  const ip = [];
  for (let t = Math.max(0, Math.floor(a) - 1); t < Math.min(DAYS, b + 1); t++) {
    days.push(x(t + 1));
    inv.push(y(rec.inv[t]));
    ip.push(y(rec.ip[t]));
  }
  if (!hidden.has('on')) {
    g.beginPath();
    g.moveTo(days[0], y(0));
    days.forEach((d, i) => g.lineTo(d, inv[i]));
    g.lineTo(days.at(-1), y(0));
    g.fillStyle = 'rgba(211, 176, 120, 0.42)';
    g.fill();
  }
  if (!hidden.has('position')) line(g, days, ip, 'rgba(61, 90, 116, 0.45)', 1);
  if (!hidden.has('on')) line(g, days, inv, C.ink, 1.3);
  const flat = (v, color, dash) => line(g, [PAD.l, W - PAD.r], [y(v), y(v)], color, 1.3, dash);
  if (!hidden.has('average')) flat(sim.avgInventory, C.gold, [6, 4]);
  if (!hidden.has('safety')) flat(info.safety, C.muted, [2, 3]);
  if (!hidden.has('level')) flat(info.level, C.blue, [6, 4]);
  if (!hidden.has('out')) {
    g.fillStyle = C.red;
    const w = Math.max(1.2, (W - PAD.l - PAD.r) / (b - a));
    for (let t = Math.floor(a); t < b; t++) if (rec.lost[t] > 0) g.fillRect(x(t), bottom - 5, w + 0.3, 5);
  }
  g.restore();
  return { x, day: (px) => clamp(a + ((px - PAD.l) / (W - PAD.l - PAD.r)) * (b - a), 0, DAYS - 0.01) };
}

/* ── theory: how much ── */
export function costCurve(cv, a, q, unit) {
  const { g, W, H } = fit(cv);
  const top = 14;
  const bottom = H - 34;
  const L = 50;
  const R = 12;
  const qMax = Math.max(a.eoq * 3.4, q * 1.15);
  const total = (v) => (a.K * a.D) / v + (a.hA * v) / 2;
  const min = total(a.eoq);
  const max = min * 2.6;
  const x = (v) => L + (v / qMax) * (W - L - R);
  const y = (v) => bottom - (v / max) * (bottom - top);
  yAxis(g, W, y, ticks(max, 4), short, L, R);
  ticks(qMax, W < 420 ? 4 : 6).forEach((v) => text(g, num(v), x(v), bottom + 17, { align: 'center' }));
  text(g, unit, W - R, H - 3, { align: 'right', font: SANS });
  g.save();
  g.beginPath();
  g.rect(L, top - 6, W - L - R, bottom - top + 6);
  g.clip();
  const xs = [];
  const A = [];
  const B = [];
  const T = [];
  for (let px = L + 1; px <= W - R; px += 2) {
    const v = ((px - L) / (W - L - R)) * qMax;
    xs.push(px);
    A.push(y((a.K * a.D) / v));
    B.push(y((a.hA * v) / 2));
    T.push(y(total(v)));
  }
  line(g, xs, A, C.blue, 1.5);
  line(g, xs, B, C.gold, 1.5);
  line(g, xs, T, C.ink, 2.2);
  g.restore();
  line(g, [x(a.eoq), x(a.eoq)], [y(min), bottom], C.muted, 1, [2, 3]);
  text(g, `Q* ${num(a.eoq)}`, x(a.eoq) + 6, bottom - 8, { color: C.soft, halo: true });
  const lx = W - R - 4;
  const lab = (f, s, c, dy) => text(g, s, lx, clamp(y(f((lx / W) * qMax)), top + 10, bottom - 8) + dy, { align: 'right', color: c, font: SANS, halo: true });
  lab(() => (a.K * a.D) / qMax, 'Ordering', C.blue, -7);
  lab(() => (a.hA * qMax) / 2, 'Holding', C.gold, 16);
  lab(() => total(qMax), 'Total', C.ink, -8);
  const yy = Math.max(top, y(total(q)));
  g.fillStyle = C.red;
  g.beginPath();
  g.arc(x(q), yy, 6, 0, 7);
  g.fill();
  line(g, [x(q), x(q)], [yy + 6, bottom], C.red, 1.2);
  text(g, 'You', x(q) + 10, yy - 8, { color: C.red, font: SANS, halo: true });
  return { value: (px) => ((px - L) / (W - L - R)) * qMax, total, min };
}

/* ── theory: when ── */
export function bell(cv, mean, sig, level, target, unit) {
  const { g, W, H } = fit(cv);
  const top = 18;
  const bottom = H - 34;
  const L = 12;
  const R = 12;
  const s = Math.max(sig, mean * 0.015, 0.8);
  const lo = Math.max(0, Math.min(mean - 4 * s, level - 0.6 * s, target - s));
  const hi = Math.max(mean + 4.2 * s, level + 0.8 * s, target + s);
  const x = (v) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  const y = (d) => bottom - (d / 0.42) * (bottom - top - 14);
  const area = (from, to, color) => {
    if (to <= from) return;
    g.beginPath();
    g.moveTo(x(from), bottom);
    for (let i = 0; i <= 120; i++) {
      const v = from + ((to - from) * i) / 120;
      g.lineTo(x(v), y(phi((v - mean) / s)));
    }
    g.lineTo(x(to), bottom);
    g.fillStyle = color;
    g.fill();
  };
  area(lo, Math.min(hi, Math.max(lo, level)), 'rgba(211, 176, 120, 0.5)');
  area(Math.min(hi, Math.max(lo, level)), hi, 'rgba(115, 15, 23, 0.8)');
  const xs = [];
  const ys = [];
  for (let i = 0; i <= 200; i++) {
    const v = lo + ((hi - lo) * i) / 200;
    xs.push(x(v));
    ys.push(y(phi((v - mean) / s)));
  }
  line(g, xs, ys, C.ink, 1.6);
  line(g, [L, W - R], [bottom + 0.5, bottom + 0.5], C.strong, 1);
  ticks(hi, W < 420 ? 4 : 6, lo).forEach((v) => text(g, num(v), clamp(x(v), 16, W - 20), bottom + 17, { align: 'center' }));
  text(g, unit, W - R, H - 3, { align: 'right', font: SANS });
  line(g, [x(target), x(target)], [top + 16, bottom], C.muted, 1, [2, 3]);
  const near = Math.abs(x(target) - x(level)) < 74;
  text(g, `Textbook ${num(target)}`, x(target) + (x(target) > W - 100 ? -6 : 6), top + (near ? 34 : 24), { color: C.soft, halo: true, align: x(target) > W - 100 ? 'right' : 'left' });
  line(g, [x(level), x(level)], [top, bottom], C.red, 1.4);
  g.fillStyle = C.red;
  g.beginPath();
  g.arc(x(level), top, 6, 0, 7);
  g.fill();
  const right = x(level) > W - 80;
  text(g, `You ${num(level)}`, x(level) + (right ? -11 : 11), top + 4, { color: C.red, halo: true, align: right ? 'right' : 'left' });
  return { value: (px) => lo + ((px - L) / (W - L - R)) * (hi - lo) };
}

/* ── the map of every policy ── */
const RAMP = [[247, 243, 234], [240, 229, 206], [226, 204, 160], [202, 166, 104], [160, 118, 58]];
function ramp(t) {
  const u = clamp(t, 0, 1) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(u));
  return RAMP[i].map((v, k) => v + (RAMP[i + 1][k] - v) * (u - i));
}
const shade = (share) => clamp(share, 0, 1) ** 3.2;
export const LEVELS = [0.5, 0.75, 0.9, 0.95, 0.98];

let raster = null;
function paintRaster(L) {
  if (raster && raster.of === L) return raster.cv;
  const w = 330;
  const h = 210;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  const im = g.createImageData(w, h);
  const top = Math.max(1, Math.abs(L.best.v));
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const v = sample(L, px / (w - 1), 1 - py / (h - 1));
      const c = v < 0 ? ((px + py) % 6 < 2 ? [196, 201, 203] : [226, 227, 224]) : ramp(shade(L.best.v > 0 ? v / top : 0));
      const k = (py * w + px) * 4;
      im.data[k] = c[0];
      im.data[k + 1] = c[1];
      im.data[k + 2] = c[2];
      im.data[k + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  raster = { of: L, cv };
  return cv;
}
function sample(L, fx, fy) {
  const nx = L.xs.length;
  const ny = L.ys.length;
  const u = clamp(fx, 0, 1) * (nx - 1);
  const v = clamp(fy, 0, 1) * (ny - 1);
  const i = Math.min(nx - 2, Math.floor(u));
  const j = Math.min(ny - 2, Math.floor(v));
  const a = u - i;
  const b = v - j;
  const z = L.val;
  return (z[j][i] * (1 - a) + z[j][i + 1] * a) * (1 - b) + (z[j + 1][i] * (1 - a) + z[j + 1][i + 1] * a) * b;
}

function contour(g, L, level, X, Y) {
  const NX = 132;
  const NY = 96;
  if (!L.fine) {
    L.fine = [];
    for (let j = 0; j <= NY; j++) {
      const row = new Float64Array(NX + 1);
      for (let i = 0; i <= NX; i++) row[i] = sample(L, i / NX, j / NY);
      L.fine.push(row);
    }
  }
  const z = L.fine;
  g.beginPath();
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      const c = [z[j][i], z[j][i + 1], z[j + 1][i + 1], z[j + 1][i]];
      const pts = [];
      const cut = (a, b, xa, ya, xb, yb) => {
        if (a < level === b < level) return;
        const t = (level - a) / (b - a);
        pts.push([X((i + xa + (xb - xa) * t) / NX), Y((j + ya + (yb - ya) * t) / NY)]);
      };
      cut(c[0], c[1], 0, 0, 1, 0);
      cut(c[1], c[2], 1, 0, 1, 1);
      cut(c[2], c[3], 1, 1, 0, 1);
      cut(c[3], c[0], 0, 1, 0, 0);
      for (let k = 0; k + 1 < pts.length; k += 2) {
        g.moveTo(...pts[k]);
        g.lineTo(...pts[k + 1]);
      }
    }
  }
  g.stroke();
}

export function policyMap(cv, L, cur, names) {
  const { g, W, H } = fit(cv);
  const l = 50;
  const r = 10;
  const t = 8;
  const b = 42;
  const pw = W - l - r;
  const ph = H - t - b;
  const X = (f) => l + f * pw;
  const Y = (f) => t + (1 - f) * ph;
  g.imageSmoothingEnabled = true;
  g.drawImage(paintRaster(L), l, t, pw, ph);
  if (L.best.v > 0) {
    LEVELS.forEach((k) => {
      g.strokeStyle = `rgba(27, 25, 23, ${k >= 0.95 ? 0.6 : 0.32})`;
      g.lineWidth = k >= 0.95 ? 1.1 : 0.9;
      contour(g, L, L.best.v * k, X, Y);
    });
    g.strokeStyle = 'rgba(61, 90, 116, 0.8)';
    g.lineWidth = 1.2;
    contour(g, L, 0, X, Y);
  }
  const x0 = L.xs[0];
  const x1 = L.xs.at(-1);
  const y0 = L.ys[0];
  const y1 = L.ys.at(-1);
  ticks(x1, 6, x0).forEach((v) => text(g, num(v), X((v - x0) / (x1 - x0)), t + ph + 17, { align: 'center' }));
  ticks(y1, 5, y0).forEach((v) => text(g, num(v), l - 8, Y((v - y0) / (y1 - y0)) + 4, { align: 'right' }));
  text(g, names[0], l + pw, H - 6, { align: 'right', font: SANS });
  g.save();
  g.translate(12, t);
  g.rotate(-Math.PI / 2);
  text(g, names[1], 0, 0, { align: 'right', font: SANS });
  g.restore();
  g.strokeStyle = C.strong;
  g.lineWidth = 1;
  g.strokeRect(l + 0.5, t + 0.5, pw - 1, ph - 1);

  const at = (x, y) => [X(clamp((x - x0) / (x1 - x0), 0, 1)), Y(clamp((y - y0) / (y1 - y0), 0, 1))];
  // the best result is a summit, the textbook a diamond, the visitor a dot
  const B = at(L.best.x, L.best.y);
  const T = at(L.a.type === 'sQ' ? L.a.q : L.a.r, L.a.type === 'sQ' ? L.a.s : L.a.S);
  const U = at(cur[0], cur[1]);
  g.fillStyle = C.ink;
  g.beginPath();
  g.moveTo(B[0], B[1] - 8);
  g.lineTo(B[0] + 7.5, B[1] + 5);
  g.lineTo(B[0] - 7.5, B[1] + 5);
  g.fill();
  g.save();
  g.translate(...T);
  g.rotate(Math.PI / 4);
  g.fillStyle = C.blue;
  g.fillRect(-4.6, -4.6, 9.2, 9.2);
  g.restore();
  g.beginPath();
  g.arc(U[0], U[1], 6.5, 0, 7);
  g.fillStyle = C.red;
  g.fill();
  g.strokeStyle = C.paper;
  g.lineWidth = 2;
  g.stroke();
  const tag = (p, s, c, dy) => {
    const right = p[0] > W - 110;
    text(g, s, p[0] + (right ? -13 : 13), p[1] + dy, { color: c, font: SANS, halo: true, align: right ? 'right' : 'left' });
  };
  const close = (p, q) => Math.abs(p[0] - q[0]) < 84 && Math.abs(p[1] - q[1]) < 15;
  tag(B, 'Best', C.ink, close(B, T) && B[1] <= T[1] ? -5 : close(B, T) ? 12 : 4);
  tag(T, 'Textbook', C.blue, close(B, T) && B[1] <= T[1] ? 13 : 4);
  if (!close(U, B) && !close(U, T)) tag(U, 'You', C.red, 4);
  return {
    cell: (px, py) => {
      const i = Math.round(((px - l) / pw) * (L.xs.length - 1));
      const j = Math.round((1 - (py - t) / ph) * (L.ys.length - 1));
      return i < 0 || j < 0 || i >= L.xs.length || j >= L.ys.length ? null : { i, j };
    },
    keep: (px, py) => ({ i: clamp(Math.round(((px - l) / pw) * (L.xs.length - 1)), 0, L.xs.length - 1), j: clamp(Math.round((1 - (py - t) / ph) * (L.ys.length - 1)), 0, L.ys.length - 1) }),
  };
}

/* ── weekly charts, one x axis for the three ── */
export function weekly(cv, p, spec, hidden, last) {
  const { g, W, H } = fit(cv);
  const top = 8;
  const bottom = H - (last ? 22 : 6);
  const x = (w) => PAD.l + (w / WEEKS) * (W - PAD.l - PAD.r);
  let max = 0;
  let min = 0;
  const live = spec.series.filter((s) => !hidden.has(s.key));
  const bars = live.filter((s) => s.bar);
  for (let w = 0; w < WEEKS; w++) {
    let sum = 0;
    bars.forEach((s) => (sum += s.data[w]));
    max = Math.max(max, sum);
    live.forEach((s) => {
      if (s.bar) return;
      max = Math.max(max, s.data[w]);
      min = Math.min(min, s.data[w]);
    });
  }
  max = max * 1.05 || 1;
  const y = (v) => bottom - ((v - min) / (max - min)) * (bottom - top);
  events(g, p, (d) => x(d / 7), top, bottom, false);
  yAxis(g, W, y, ticks(max, 3, min), spec.fmt, PAD.l, PAD.r);
  if (last) {
    const every = W < 560 ? 26 : 13;
    for (let w = 0; w < WEEKS; w += every) text(g, w === 0 ? 'week 1' : String(w + 1), x(w), H - 5, { align: w === 0 ? 'left' : 'center' });
  }
  const bw = (W - PAD.l - PAD.r) / WEEKS;
  for (let w = 0; w < WEEKS && bars.length; w++) {
    let base = 0;
    for (const s of bars) {
      const h = s.data[w];
      if (h > 0) {
        g.fillStyle = s.color;
        g.fillRect(x(w) + bw * 0.12, y(base + h), bw * 0.76, y(base) - y(base + h));
      }
      base += h;
    }
  }
  live.forEach((s) => {
    if (s.bar) return;
    const xs = Array.from({ length: WEEKS }, (_, w) => x(w + 0.5));
    const ys = Array.from(s.data, y);
    if (s.area) {
      g.beginPath();
      g.moveTo(xs[0], y(0));
      xs.forEach((q, i) => g.lineTo(q, ys[i]));
      g.lineTo(xs.at(-1), y(0));
      g.fillStyle = s.area;
      g.fill();
    }
    line(g, xs, ys, s.color, s.width || 1.5);
  });
  return { x: (w) => x(w + 0.5), week: (px) => clamp(Math.floor(((px - PAD.l) / (W - PAD.l - PAD.r)) * WEEKS), 0, WEEKS - 1) };
}

/* ── five hundred futures: how far each one runs from the typical result ── */
export function futures(cv, runs, grow, q) {
  const { g, W, H } = fit(cv);
  const top = 14;
  const bottom = H - 24;
  const side = Math.min(200, W * 0.27);
  const x = (w) => PAD.l + (w / WEEKS) * (W - PAD.l - side);
  const { mid } = q;
  let max = 1;
  runs.forEach((r) => {
    for (let w = 0; w < WEEKS; w += 3) max = Math.max(max, Math.abs(r.path[w] - mid[w]));
    max = Math.max(max, Math.abs(r.profit - mid[WEEKS - 1]));
  });
  max *= 1.04;
  const y = (v) => (top + bottom) / 2 - (v / max) * ((bottom - top) / 2);
  const half = ticks(max, 2).filter((v) => v > 0);
  yAxis(g, W, y, [...half.map((v) => -v), 0, ...half], (v) => (v > 0 ? '+' : '') + short(v), PAD.l, side);
  const every = W < 560 ? 52 : 26;
  for (let w = 0; w < WEEKS; w += every) text(g, w === 0 ? 'week 1' : String(w + 1), x(w), H - 6, { align: w === 0 ? 'left' : 'center' });
  const to = Math.max(1, Math.round(grow * WEEKS));
  g.lineWidth = 0.9;
  g.lineJoin = 'round';
  runs.forEach((r) => {
    g.strokeStyle = r.profit < q.p5 ? 'rgba(115, 15, 23, 0.34)' : r.profit > q.p95 ? 'rgba(184, 137, 58, 0.42)' : 'rgba(61, 90, 116, 0.13)';
    g.beginPath();
    g.moveTo(x(0), y(0));
    for (let w = 0; w < to; w++) g.lineTo(x(w + 1), y(r.path[w] - mid[w]));
    g.stroke();
  });
  if (grow < 1) return;
  const last = mid[WEEKS - 1];
  const lo = q.sorted[0];
  const hi = q.sorted.at(-1);
  const bins = 30;
  const step = (hi - lo) / bins || 1;
  const count = new Array(bins).fill(0);
  q.sorted.forEach((v) => count[clamp(Math.floor((v - lo) / step), 0, bins - 1)]++);
  const most = Math.max(...count);
  const x0 = x(WEEKS) + 8;
  const room = side - 84;
  count.forEach((c, i) => {
    const a = lo + i * step - last;
    const m = a + last + step / 2;
    g.fillStyle = m < q.p5 ? C.red : m > q.p95 ? C.gold : C.blue;
    g.fillRect(x0, y(a + step) + 0.5, Math.max(c ? 1 : 0, (c / most) * room), Math.max(1, y(a) - y(a + step) - 1));
  });
  [[q.p95, 'best 5%'], [q.p50, 'median'], [q.p5, 'worst 5%']].forEach(([v, s]) => {
    text(g, short(v), W, y(v - last) + 1, { align: 'right', color: C.ink, halo: true });
    text(g, s, W, y(v - last) + 14, { align: 'right', font: SANS, halo: true });
  });
}
