// Idealista: the flame on the candle that is still open. It is lit when the other two have been told.

import { board, clamp, hand } from '../stage.js';
import { Flame, halo } from '../flame.js';

const LIT = 1685; // ms after the story starts, the same as in the style sheet

export default function flame(p) {
  const chart = p.box.parentElement;
  const b = board(p);
  const { g } = b;
  const f = new Flame(1);
  let push = 0;
  hand(p, (x, y, k, dx) => { push += dx * 5 * k; });
  const size = () => {
    if (chart.dataset.state === 'wait') return 0;
    const k = chart.dataset.state ? clamp((performance.now() - chart.dataset.since - LIT) / 465) : 1;
    return 1 - (1 - k) ** 3;
  };
  return {
    resize: b.fit,
    empty: () => size() === 0, // before it is lit there is nothing to see, and that is right
    frame(dt, wind = 0) {
      f.step(dt, clamp(wind * 1.5 + push, -1.4, 1.4));
      push *= 0.86;
      const r = b.w / 2;
      const h = r / 1.62;
      const s = size();
      g.clearRect(0, 0, b.w, b.h);
      if (!s) return;
      halo(g, [[r, r]], r * 0.97 * s, f.t);
      f.draw(g, r, r + h * 0.36, h, s);
    },
  };
}
