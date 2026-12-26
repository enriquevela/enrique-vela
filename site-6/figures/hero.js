// The first screen: two sails filling with wind on their mast. Their foot is the page that follows.

import { calm, tone } from '../stage.js';
import { belly, sail } from '../cloth.js';
import { growth, DEFAULT } from '../loan.js';
import { paintVela } from '../lettering.js';
import { paint, rig } from '../rig.js';

const G = growth(DEFAULT.rate, DEFAULT.years);
// The first version had the name written on the sail. It can still be seen, to compare: add ?letters to the address.
const letters = new URLSearchParams(window.location.search).has('letters');

export default function hero(p) {
  const css = getComputedStyle(p.box);
  const get = (k) => parseFloat(css.getPropertyValue(k));
  const mast = get('--mast');
  const wide = get('--wide');
  const s = sail(p, {
    cloth: {
      pin: (x, y) => Math.min(1, x < mast ? Math.min(x, mast - x) * 9 : (x - mast) * 4) * Math.min(1, y * 2.4), // the edge of the window holds it too
      rest: (x, y) => (x < mast ? 0.055 * Math.sin((Math.PI * (mast - x)) / mast) * Math.sin(Math.PI * Math.min(1, y * 0.9)) : belly((x - mast) / wide, y)),
      shade: tone('--shade'), deep: tone('--deep'), cut: [0.7, 0.5], foot: 0.1,
    },
    full: true,
    art(g, w, h) {
      const head = p.box.offsetTop > 20 ? 14 : h * (1 - get('--high'));
      const list = rig(w, h, { mast, wide, head });
      paint(g, letters ? list.slice(0, 7) : list);
      if (letters) paintVela(g, { x0: w * mast, w: w * wide, head, foot: h, G }, { seam: null, ink: tone('--ink'), cloth: '#ffffff' });
    },
    push: 1.1,
  });
  s.enter = () => {
    if (!p.memo.up && !calm.matches) s.cloth.gust = 1.6;
    p.memo.up = true;
  };
  return s;
}
