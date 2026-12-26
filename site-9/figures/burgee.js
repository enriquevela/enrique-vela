// The club's flag, in the colours of its logo: purple on white. The mast is the edge of the screen.

import { tone } from '../stage.js';
import { sail } from '../cloth.js';
import { trace } from '../lettering.js';

const mark = new Image();
mark.src = new URL('../../img/club-mark-white.png', import.meta.url).href;
export const ready = mark.decode();

// the emblem comes in white: it is dyed once
let dyed = null;
function emblem() {
  if (dyed) return dyed;
  dyed = document.createElement('canvas');
  dyed.width = mark.naturalWidth;
  dyed.height = mark.naturalHeight;
  const g = dyed.getContext('2d');
  g.drawImage(mark, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = tone('--club');
  g.fillRect(0, 0, dyed.width, dyed.height);
  return dyed;
}

export default (p) => sail(p, {
  cloth: {
    grid: [56, 26], pin: (x) => Math.min(1, x * 1.6), wind: 0.8, view: [0.02, 0.3],
    rest: (x, y, t) => Math.pow(x, 1.15) * (0.15 * Math.sin(7.6 * x - 3.1 * t + 0.9 * y) + 0.045 * Math.sin(15 * x - 5.3 * t - 1.4 * y)),
    cut: [0.79, 0.5], shade: '#d2c6d3', deep: '#a08fa2',
  },
  art(g, w, h) {
    const a = h * 0.09;
    const tip = w * 0.975;
    g.fillStyle = '#fff';
    g.beginPath();
    trace(g, [[-2, a], [tip, h / 2], [-2, h - a]]);
    g.fill();
    const x = w * 0.235;
    const room = (h - 2 * a) * (1 - x / tip);
    const mh = room * 0.74;
    const mw = (mh * mark.naturalWidth) / mark.naturalHeight;
    g.drawImage(emblem(), x - mw / 2, h / 2 - mh / 2, mw, mh);
  },
  push: 1.4,
});
