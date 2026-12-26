// Two wheels through a hairpin, with the app's default car at full lock.
// One mark for every full turn of a wheel: side by side on the straight, out of step after the corner.

import { board, calm, tone } from '../stage.js';

const car = { base: 2.7, track: 1.6, radius: 0.32, steer: (35 * Math.PI) / 180 };
const R = car.base / Math.tan(car.steer);
const wheels = [R + car.track / 2, R - car.track / 2];
const lap = 2 * Math.PI * car.radius;
export const ready = document.fonts ? document.fonts.load('700 20px "Alegreya Sans"').catch(() => {}) : null;

export default function wake(p) {
  const b = board(p);
  const { g } = b;
  const line = tone('--line');
  const road_ = tone('--road');
  p.memo.t ??= 1.9; // already on the move
  const paint = (u) => {
    const { w, h } = b;
    g.clearRect(0, 0, w, h);
    const fs = Math.max(19, Math.min(28, w * 0.062));
    const px = Math.min((w / 2 - fs * 2.7) / wheels[0], (h * 0.72 - fs * 1.7) / wheels[0]);
    const cx = w / 2;
    const cy = fs * 1.7 + wheels[0] * px;
    const road = (h - cy) / px;
    // where the middle of the axle is: up the road, round the corner, back down
    const from = 0.7;
    const S = u * (2 * (road - from) + Math.PI * R);
    const up = Math.min(road, from + S);
    const turn = Math.max(0, Math.min(Math.PI, (S - (road - from)) / R));
    const down = Math.max(0, S - (road - from) - Math.PI * R);
    const at = (r) => (down > 0 ? [cx + r * px, cy + down * px] : [cx - Math.cos(turn) * r * px, cy + (road - up) * px - Math.sin(turn) * r * px]);
    const path = (r, all) => {
      g.beginPath();
      g.moveTo(cx - r * px, h);
      g.lineTo(cx - r * px, all ? cy : cy + (road - up) * px);
      if (all || turn > 0) g.arc(cx, cy, r * px, Math.PI, Math.PI + (all ? Math.PI : turn));
      if (all || down > 0) g.lineTo(cx + r * px, all ? h : cy + down * px);
      g.stroke();
    };
    g.lineWidth = 0.36 * px;
    const gap = 0.12 * px;
    for (const r of wheels) {
      g.strokeStyle = road_;
      g.setLineDash([]);
      path(r, true);
      g.strokeStyle = '#fff';
      g.setLineDash([lap * px - gap, gap]);
      path(r, false);
    }
    g.setLineDash([]);
    g.strokeStyle = g.fillStyle = line;
    g.lineWidth = Math.max(3, 0.12 * px);
    g.beginPath();
    g.moveTo(...at(wheels[0]));
    g.lineTo(...at(wheels[1]));
    g.stroke();
    for (const r of wheels) {
      const [x, y] = at(r);
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.fillRect(-0.27 * px, -car.radius * 1.2 * px, 0.54 * px, car.radius * 2.4 * px);
      g.restore();
    }
    const [mx, my] = at(R);
    g.beginPath();
    g.arc(mx, my, 0.27 * px, 0, 7);
    g.fill();
    g.fillStyle = '#fff';
    g.font = `700 ${fs}px "Alegreya Sans", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    wheels.forEach((r, k) => {
      const [x, y] = at(r);
      const label = ((up + turn * r + down) / lap).toFixed(1);
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const away = (0.27 * px + fs * 0.32 + (Math.abs(c) * g.measureText(label).width) / 2 + s * fs * 0.36) * (k ? -1 : 1);
      g.fillText(label, x - c * away, Math.min(h - fs * 0.6, y - s * away));
    });
  };
  return {
    resize: b.fit,
    frame(dt) {
      p.memo.t += dt;
      const T = 6.4;
      const u = calm.matches ? 1 : Math.min(1, (p.memo.t % (T + 2)) / T);
      paint(u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));
    },
  };
}
