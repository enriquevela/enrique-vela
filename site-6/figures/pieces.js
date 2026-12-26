// One fund, cut for 20 investors or for 1,500: every piece has exactly the same area.

import { calm, tone } from '../stage.js';
import { belly, sail } from '../cloth.js';
import { growth, owed, areaTo, DEFAULT } from '../loan.js';
import { trace } from '../lettering.js';

const G = growth(DEFAULT.rate, DEFAULT.years);
const HEAD = 6;
const many = document.querySelector('[data-cut="1500"]');
const wanted = () => (many?.getAttribute('aria-pressed') === 'false' ? 0 : 1);

export default function pieces(p) {
  const { memo } = p;
  const side = p.box.parentElement;
  memo.k ??= calm.matches ? 1 : 0;
  let hold = memo.seen ? 0 : 0.7;
  const size = () => {
    const e = memo.k * memo.k * (3 - 2 * memo.k);
    return { e, cols: Math.round(4 * Math.pow(30 / 4, e)), rows: Math.round(5 * Math.pow(50 / 5, e)) };
  };
  const cut = () => {
    const { e, cols, rows } = size();
    s.cloth.cells = { box: { x0: 0, w: 1, head: 1, foot: 0 }, cells: { cols, rows, G, gap: (4 - 2.7 * e) * s.scale }, tilt: 0.12 + 0.42 * e };
  };
  const s = sail(p, {
    cloth: { pin: (x, y) => Math.min(1, x * 3) * Math.min(1, y * 2.2), rest: belly, shade: tone('--shade'), deep: tone('--deep'), cut: [0.7, 0.5] },
    full: true,
    art(g, w, h) {
      g.fillStyle = '#fff';
      g.beginPath();
      const pts = [[0, h]];
      for (let i = 0; i <= 160; i++) pts.push([(i / 160) * w, h - (h - HEAD) * owed(i / 160, G)]);
      trace(g, pts);
      g.fill();
    },
    // without WebGL the cuts are drawn by hand
    flat(g, w, h) {
      const { e, cols, rows } = size();
      g.globalCompositeOperation = 'destination-out';
      g.lineWidth = 4 - 2.7 * e;
      g.beginPath();
      for (let c = 1; c < cols; c++) {
        let a = 0;
        let b = 1;
        for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (areaTo(m, G) < c / cols) a = m; else b = m; }
        g.moveTo(a * w, 0);
        g.lineTo(a * w, h);
      }
      for (let r = 1; r < rows; r++) for (let i = 0; i <= 80; i++) {
        const y = h - ((h - HEAD) * owed(i / 80, G) * r) / rows;
        if (i) g.lineTo((i / 80) * w, y); else g.moveTo(0, y);
      }
      g.stroke();
      g.globalCompositeOperation = 'source-over';
    },
    before(dt) {
      if (!memo.seen) {
        if (side.dataset.state === 'wait') return; // not in front of you yet
        memo.seen = true;
      }
      if (hold > 0) { hold -= dt; return; }
      const goal = wanted();
      if (memo.k === goal) return;
      const d = dt / 1.5;
      memo.k = calm.matches || s.plain ? goal : goal > memo.k ? Math.min(goal, memo.k + d) : Math.max(goal, memo.k - d);
      if (s.plain) s.redraw(); else cut();
    },
    push: 1.3,
    flip: true,
  });
  const resize = s.resize;
  s.resize = () => { resize(); cut(); };
  document.querySelectorAll('[data-cut]').forEach((b) => b.addEventListener('click', () => { memo.seen = true; hold = 0; if (calm.matches) { p.run('frame', 0, 0); } }, { signal: p.signal }));
  cut();
  return s;
}
