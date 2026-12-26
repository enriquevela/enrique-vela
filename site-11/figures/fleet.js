// Two years of stock, computed by the simulator's own model with its default policy.
// Every order that comes in is a sail; the days go by and it is used up.

import { tone } from '../stage.js';
import { sail } from '../cloth.js';
import { trace } from '../lettering.js';
import { DEFAULTS, genDemand, simulate, policyOf } from '../../supply-chain/model.js';

const p0 = { ...DEFAULTS };
const { rec } = simulate(p0, policyOf(p0), genDemand(p0, p0.seed), true);
const { inv } = rec;
const days = inv.length;
const jump = new Map();
for (const o of rec.list) if (o.at < days) jump.set(o.at, (jump.get(o.at) || 0) + o.qty);
const ROWS = 4;
const TOP = 400;

export default (p) => sail(p, {
  cloth: {
    grid: [72, 40], view: [0.05, 0.05], wind: 1.6, cut: [0.8, 0.6], shade: tone('--shade'), deep: tone('--deep'),
    pin: (x, y) => { const q = (y * ROWS) % 1; return q < 0.1 ? 0 : Math.min(1, (q - 0.1) * 1.6); },
  },
  art(g, w, h) {
    const span = days / ROWS;
    const rh = h / ROWS;
    for (let r = 0; r < ROWS; r++) {
      const base = (r + 1) * rh - rh * 0.1;
      const X = (d) => ((d - r * span) / span) * w;
      const Y = (v) => base - (v / TOP) * rh * 0.88;
      const from = Math.round(r * span);
      const to = Math.round((r + 1) * span);
      g.fillStyle = '#fff';
      let v = from ? inv[from - 1] : rec.start;
      let pts = [[X(from), base], [X(from), Y(v)]];
      const close = (d) => { if (pts && pts.length > 1) { pts.push([X(d), base]); g.beginPath(); trace(g, pts); g.fill(); } pts = null; };
      for (let d = from; d < to; d++) {
        if (jump.has(d)) {
          close(d - 0.35);
          v += jump.get(d);
          pts = [[X(d), base], [X(d), Y(v)]];
        }
        v = inv[d];
        if (pts) { pts.push([X(d + 1), Y(v)]); if (v <= 0) close(d + 1); }
      }
      close(to);
      g.fillStyle = tone('--line');
      g.fillRect(0, base, w, Math.max(1.5, rh * 0.022));
    }
  },
  push: 1.6,
  reach: 0.07,
});
