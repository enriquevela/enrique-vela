// A flat flame in three tones. The wind that moves the sails by day bends it at night.

export class Flame {
  constructor(seed = 0) {
    this.t = seed * 7.3;
    this.lean = 0;
    this.v = 0;
  }

  step(dt, push = 0) {
    this.t += dt;
    this.v += (-46 * this.lean - 5.4 * this.v + push * 70) * dt;
    this.lean = Math.max(-1.3, Math.min(1.3, this.lean + this.v * dt));
  }

  sway(s) {
    const { t } = this;
    return this.lean * s * s * 0.95 + s * (0.05 * Math.sin(5.2 * s - 6.3 * t) + 0.032 * Math.sin(9.4 * s - 10.1 * t + 1));
  }

  // x, y: where the wick leaves the wax. h: height. size: 0 unlit, 1 lit.
  draw(g, x, y, h, size = 1) {
    if (size <= 0.01) return;
    const { t, lean } = this;
    const H = h * size * (1 + 0.045 * Math.sin(3.1 * t) + 0.03 * Math.sin(7.7 * t + 2)) * (1 - 0.2 * Math.min(1, Math.abs(lean)));
    const W = h * 0.2 * Math.sqrt(size);
    for (const [sh, sw, lift, color] of LAYERS) {
      const left = [];
      const right = [];
      for (let i = 0; i <= 30; i++) {
        const s = i / 30;
        const k = lift + s * sh;
        const cx = x + this.sway(k) * H;
        const half = W * sw * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.56)), 1.12);
        left.push([cx - half, y - k * H]);
        right.unshift([cx + half, y - k * H]);
      }
      g.fillStyle = color;
      g.beginPath();
      [...left, ...right].forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
      g.fill();
    }
    g.strokeStyle = '#0b0b0c';
    g.lineWidth = Math.max(2, h * 0.018);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x, y - H * 0.08, x + this.sway(0.16) * H + h * 0.012, y - H * 0.15);
    g.stroke();
  }
}

const LAYERS = [
  [1, 1, 0, '#ef8a00'],
  [0.8, 0.74, 0.02, '#ffc21f'],
  [0.5, 0.44, 0.045, '#ffffff'],
];

// The light it throws, in two flat steps. Lights that meet are one light: no darker lens where they cross.
export function halo(g, at, r, t) {
  const f = 1 + 0.012 * Math.sin(7.7 * t + 2) + 0.01 * Math.sin(3.1 * t);
  g.fillStyle = 'rgba(255, 146, 40, .1)';
  for (const s of [1, 0.6]) {
    g.beginPath();
    for (const [x, y] of at) {
      g.moveTo(x + r * s * f, y);
      g.arc(x, y, Math.max(0, r * s * f), 0, Math.PI * 2);
    }
    g.fill();
  }
}
