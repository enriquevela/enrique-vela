// The Arabic word for sail, on an Arab sail.

import { tone } from '../stage.js';
import { sail } from '../cloth.js';

const WORD = 'شراع';
export const ready = document.fonts ? document.fonts.load('700 40px Amiri', WORD).catch(() => {}) : null;

export default (p) => sail(p, {
  cloth: {
    grid: [44, 40], pin: (x, y) => Math.min(1, Math.max(0, (x * 0.92 + 0.12 - y) * 2.6)), wind: 1.1, shade: tone('--shade'), deep: tone('--deep'), cut: [0.8, 0.64],
    rest: (x, y) => 0.2 * Math.sin(Math.PI * Math.min(1, x)) * Math.sin(Math.PI * Math.min(1, y * 0.9 + 0.08)),
  },
  art(g, w, h) {
    const A = [w * 0.02, h * 0.8];
    const B = [w * 0.8, h * 0.05];
    const C = [w * 0.95, h * 0.9];
    g.lineCap = 'butt';
    g.strokeStyle = tone('--line');
    g.lineWidth = Math.max(3, w * 0.012);
    g.beginPath();
    g.moveTo(w * 0.4, h * 0.24);
    g.lineTo(w * 0.43, h);
    g.stroke();
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(...A);
    g.lineTo(...B);
    g.quadraticCurveTo(w * 1.02, h * 0.46, ...C);
    g.quadraticCurveTo(w * 0.52, h * 0.975, ...A);
    g.fill();
    g.lineWidth = Math.max(4, w * 0.017);
    g.beginPath();
    g.moveTo(A[0] - w * 0.02, A[1] + h * 0.022);
    g.lineTo(B[0] + w * 0.05, B[1] - h * 0.055);
    g.stroke();
    g.fillStyle = tone('--ink');
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.direction = 'rtl';
    g.font = `700 ${h * 0.4}px Amiri, "Geeza Pro", serif`;
    g.fillText(WORD, w * 0.665, h * 0.66);
  },
  push: 1.3,
});
