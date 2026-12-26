// Vela, where it really stands over the southern horizon when it is highest.

import { board, calm, clamp, tone } from '../stage.js';
import { DEFAULT, growth, owed } from '../loan.js';

export const ready = document.fonts ? document.fonts.load('500 20px "Alegreya Sans"').catch(() => {}) : null;

// right ascension (hours), declination (degrees), brightness
const S = {
  regor: [8.158, -47.34, 1.8], suhail: [9.133, -43.43, 2.21], psi: [9.512, -40.47, 3.6], q: [10.246, -42.12, 3.85],
  p: [10.622, -48.23, 3.84], mu: [10.779, -49.42, 2.69], phi: [9.948, -54.57, 3.54], markeb: [9.369, -55.01, 2.48],
  alsephina: [8.745, -54.71, 1.96], omicron: [8.671, -52.92, 3.6], n: [9.52, -57.03, 3.13], c: [9.069, -47.1, 3.75],
  b: [8.677, -46.65, 3.8], a: [8.767, -46.04, 3.9], e: [8.627, -42.99, 4.1], d: [8.74, -42.65, 4.05], m: [9.614, -49.36, 4.35],
};
const OUT = ['regor', 'suhail', 'psi', 'q', 'p', 'mu', 'phi', 'markeb', 'alsephina', 'omicron'];
const NAMES = [['suhail', 'Suhail', 0, -1.05], ['alsephina', 'Alsephina', 0, 0.95], ['markeb', 'Markeb', 1, 0.95]];
const MID = 9.42;
const RAD = Math.PI / 180;
const UNDER = 60; // a latitude from which none of it can be seen
const G = growth(DEFAULT.rate, DEFAULT.years);

function place([ra, dec], lat) {
  const H = (MID - ra) * 15 * RAD;
  const D = dec * RAD;
  const P = lat * RAD;
  const alt = Math.asin(Math.sin(P) * Math.sin(D) + Math.cos(P) * Math.cos(D) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(P) - Math.tan(D) * Math.cos(P));
  return [(az * Math.cos(alt)) / RAD, alt / RAD];
}

export default function sky(p) {
  const { memo } = p;
  const buttons = [...document.querySelectorAll('[data-lat]')];
  const goal = () => +(buttons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.lat ?? 25.76);
  const b = board(p);
  const { g } = b;
  const fill = tone('--sail-night');
  const edge = tone('--line-night');
  let t = 0;
  // It is under the horizon until you get here, and then it rises. Without movement, it is there from the start.
  memo.lat ??= calm.matches ? goal() : UNDER;
  // Two of the places see almost the same sky: it sets a little and comes back, so that you notice you have moved.
  let dip = 0;
  let from = goal();
  for (const x of buttons) x.addEventListener('click', () => {
    if (calm.matches) p.run('frame', 0, 0);
    else if (from !== goal() && Math.abs(from - goal()) < 3) dip = 1;
    from = goal();
  }, { signal: p.signal });
  return {
    resize: b.fit,
    frame(dt) {
      const { w, h } = b;
      t += dt;
      memo.up ||= calm.matches || p.box.getBoundingClientRect().bottom < window.innerHeight * 1.2;
      if (memo.up) memo.lat += (goal() - memo.lat) * (calm.matches ? 1 : 1 - Math.exp(-dt * 1.9));
      const k = Math.min(w / 29.5, (h - 22) / 25);
      dip = Math.max(0, dip - dt * 0.9);
      const lat = memo.lat + 8 * Math.sin(Math.PI * dip) ** 2;
      const at = (s) => { const [x, y] = place(s, lat); return [w / 2 + x * k, h - y * k]; };
      g.clearRect(0, 0, w, h);
      g.beginPath();
      OUT.map((n) => at(S[n])).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 1.2;
      g.stroke();
      g.fillStyle = '#fff';
      Object.values(S).forEach((s, i) => {
        const [x, y] = at(s);
        const r = (0.9 + (4.7 - s[2]) * 1.35) * Math.min(1.7, k / 12) * (1 + 0.08 * Math.sin(t * (1.7 + (i % 5) * 0.4) + i));
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      });
      const fs = clamp(k * 1.25, 16, 24);
      g.font = `500 ${fs}px "Alegreya Sans", sans-serif`;
      for (const [n, text, right, side] of NAMES) {
        const [x, y] = at(S[n]);
        g.textAlign = right ? 'right' : 'left';
        g.fillText(text, x + (right ? -fs * 0.6 : fs * 0.6), y + fs * side + (side < 0 ? fs * 0.3 : 0));
      }
      // a sail on the horizon, far away: the same one as on the first screen
      const sh = clamp(k * 1.7, 16, 30);
      const x0 = ((w * 0.1 + t * 3.2) % (w + sh * 2)) - sh;
      g.beginPath();
      g.moveTo(x0, h - 3);
      for (let i = 0; i <= 14; i++) g.lineTo(x0 + (i / 14) * sh * 0.78, h - 3 - sh * owed(i / 14, G));
      g.closePath();
      g.fill();
    },
  };
}
