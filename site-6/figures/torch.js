// The one flame of a case. It stands where the page says (box.torch), leans when it is moved,
// and goes out, with its smoke, when there is nothing left to burn.

import { board, clamp, tone } from '../stage.js';
import { Flame, halo } from '../flame.js';

export default function torch(p) {
  const { box, memo } = p;
  const b = board(p);
  const { g } = b;
  const f = new Flame(1);
  const grey = tone('--line-night');
  let push = 0;
  let last = null;
  return {
    resize: b.fit,
    frame(dt, wind = 0) {
      const at = box.torch?.();
      g.clearRect(0, 0, b.w, b.h);
      g.fillStyle = 'rgba(0, 0, 0, .024)'; // nothing you can see: it says that this canvas is alive
      g.fillRect(0, 0, b.w, b.h);
      if (!at) return;
      const { x, y, h, smoke = h } = at;
      memo.size ??= at.size;
      memo.size += (at.size - memo.size) * (dt ? 1 - Math.exp(-dt * 6) : 1);
      const size = memo.size;
      if (last !== null && dt) push -= clamp((x - last) * 0.035, -1.2, 1.2);
      last = x;
      f.step(dt, clamp(wind * 1.5 + push, -1.4, 1.4));
      push *= 0.86;
      if (size > 0.03) {
        halo(g, [[x, y - h * 0.36 * size]], h * (0.55 + 1.15 * size), f.t);
        f.draw(g, x, y, h, size);
      }
      const out = clamp(1 - size / 0.12);
      if (!out) return;
      g.globalAlpha = out;
      g.strokeStyle = grey;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y - h * 0.12);
      const up = Math.min(h, smoke) - h * 0.12;
      for (let i = 1; i <= 26; i++) { const s = i / 26; g.lineTo(x + s * up * 0.17 * Math.sin(5.4 * s - 1.7 * f.t) + f.lean * s * s * up * 0.4, y - h * 0.12 - up * s); }
      g.stroke();
      g.globalAlpha = 1;
    },
  };
}
