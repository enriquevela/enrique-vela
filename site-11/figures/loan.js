// The loan as a sail. Its length is the years, its edge what is still owed,
// and the cloth has two colours: what each payment pays back, and what goes in interest.

import { calm, tone } from '../stage.js';
import { belly, held, sail } from '../cloth.js';
import { growth, outline, owed, principal } from '../loan.js';
import { trace } from '../lettering.js';

const rate = document.querySelector('[data-in="rate"]');
const years = document.querySelector('[data-in="years"]');

export default function loan(p) {
  const MOST = +years.max;
  const s = sail(p, {
    cloth: {
      grid: [56, 40], rest: belly, shade: tone('--shade'), deep: tone('--deep'), cut: [0.7, 0.5], pin: held,
    },
    full: true,
    art(g, w, h) {
      const G = growth(rate.value / 100, +years.value);
      const W = (w - 4) * (years.value / MOST);
      for (const [color, f] of [[tone('--interest'), (t) => owed(t, G)], ['#fff', (t) => owed(t, G) * principal(t, G)]]) {
        g.fillStyle = color;
        g.beginPath();
        trace(g, outline(f, W, h - 14, 14));
        g.fill();
      }
    },
    push: 1.2,
  });
  let due = 0;
  const change = () => {
    cancelAnimationFrame(due);
    due = requestAnimationFrame(() => {
      p.run('redraw');
      if (calm.matches) p.run('frame', 0, 0);
    });
  };
  for (const i of [rate, years]) i.addEventListener('input', change, { signal: p.signal });
  s.stop = () => cancelAnimationFrame(due);
  return s;
}
