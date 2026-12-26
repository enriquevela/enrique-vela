// The sails of the first screen: a foresail and a mainsail on their mast, with no letters on them.
// It comes out as a list of shapes, so that the same drawing serves the cloth and its still picture.
// The curved edge of the mainsail is, like every sail here, what is still owed on a loan.

import { growth, owed, DEFAULT } from './loan.js';

const G = growth(DEFAULT.rate, DEFAULT.years);
const lerp = (a, b, t) => a + (b - a) * t;
const curve = (a, c, b, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * c[k] + t * t * b[k]); });

/* w, h: the box. mast: where it stands, wide: how far the mainsail reaches, both as a share of the width. head: how low it starts. */
export function rig(w, h, { mast, wide, head }) {
  const x0 = w * mast;
  const W = w * wide;
  const H = h - head;
  const edge = Array.from({ length: 161 }, (_, i) => [x0 + (i / 160) * W, h - H * owed(i / 160, G)]);
  const at = (f) => edge[Math.round((160 * Math.log(1 + f * (G - 1))) / Math.log(G))]; // f: how far down the edge, from its head to its foot
  const fine = Math.max(1.1, w * 0.001);
  const seam = 'rgba(15, 65, 97, .17)';
  const batten = '#7f9db3';
  const slope = Math.min(0.3, (W / H) * 0.2);
  const list = [];

  // the foresail: its front edge runs straight from the top of the mast to a bow that is off the screen
  const top = [x0 - 3, head + H * 0.035];
  const bow = [x0 - Math.max(W * 0.46, x0 * 1.55), h];
  const clew = [x0 - Math.max(8, w * 0.009), h];
  const back = curve(top, [x0 - w * 0.032, lerp(head, h, 0.55)], clew);
  const front = (y) => lerp(top[0], bow[0], (y - top[1]) / (h - top[1]));
  list.push({ fill: '#d3dfe7', pts: [bow, top, ...back] });
  for (const k of [0.24, 0.4, 0.55, 0.69, 0.82, 0.94]) {
    const y = lerp(top[1], h, k);
    const x = back[Math.round(k * 40)][0];
    const l = x - front(y);
    list.push({ line: seam, width: fine, pts: [[x, y], [x - l * 1.04, y - l * slope * 0.9]] });
  }

  // the mainsail, sewn in panels square to its free edge, and the battens that hold it open
  list.push({ fill: '#ffffff', pts: [[x0, h], ...edge] });
  for (const f of [0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82, 0.94]) {
    const [x, y] = at(f);
    list.push({ line: seam, width: fine, pts: [[x, y], [x0, y + (x - x0) * slope]] });
  }
  for (const f of [0.16, 0.4, 0.64, 0.88]) {
    const [x, y] = at(f);
    const l = (x - x0) * 0.3;
    list.push({ line: batten, width: Math.max(2, w * 0.0024), pts: [[x - 1, y], [x - l, y + l * slope]] });
  }
  return list;
}

export function paint(g, list) {
  for (const { fill, line, width, pts } of list) {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); } else { g.strokeStyle = line; g.lineWidth = width; g.stroke(); }
  }
}

export const toSvg = (list, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${list.map(({ fill, line, width, pts }) => `<path d="M${pts.map((p) => p.map((v) => +v.toFixed(1)).join(' ')).join('L')}${fill ? 'Z' : ''}" ${fill ? `fill="${fill}"` : `fill="none" stroke="${line}" stroke-width="${+width.toFixed(2)}"`}/>`).join('')}</svg>`;
