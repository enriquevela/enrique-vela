// Second Brain: one light going round, over 1,324 notes.

import { board, hand, intact, sheet, tone } from '../stage.js';
import { load, size } from '../network.js';

const net = load(new URL('../notes.json', import.meta.url).href);
net.catch(() => {});
export const ready = net;
let notes;
net.then((n) => { notes = n; }, () => {});

const HALF = 0.3;
const TAU = Math.PI * 2;

// The two drawings: the notes in the dark, and the notes with their links under the light.
export function layers(p, { w, h }) {
  const R = (Math.min(w, h) / 2 - 1) * 0.955;
  const unit = R / 190;
  const x = (i) => w / 2 + notes.x[i] * R;
  const y = (i) => h / 2 + notes.y[i] * R;
  const dots = (g, color) => {
    g.fillStyle = color;
    for (let i = 0; i < notes.total; i++) {
      g.beginPath();
      g.arc(x(i), y(i), size(notes.d[i]) * Math.min(1.9, unit), 0, 7);
      g.fill();
    }
  };
  const ink = tone('--sky');
  const dark = sheet(w, h, undefined, p);
  dots(dark.g, tone('--notes'));
  const light = sheet(w, h, undefined, p);
  light.g.globalAlpha = 0.42;
  light.g.strokeStyle = ink;
  light.g.lineWidth = 0.7 * Math.min(1.5, unit);
  light.g.beginPath();
  for (let i = 0; i < notes.links.length; i += 2) {
    light.g.moveTo(x(notes.links[i]), y(notes.links[i]));
    light.g.lineTo(x(notes.links[i + 1]), y(notes.links[i + 1]));
  }
  light.g.stroke();
  light.g.globalAlpha = 1;
  dots(light.g, ink);
  // the best connected note is a big dot in both drawings: if it is not there, they have been lost
  const top = notes.d.indexOf(Math.max(...notes.d));
  let next = 0;
  const lost = (now) => {
    if (now < next) return false;
    next = now + 2000;
    return !intact(dark, x(top), y(top)) || !intact(light, x(top), y(top));
  };
  return { notes, dark, light, lost, free() { dark.free(); light.free(); } };
}

export default function watch(p) {
  const { memo } = p;
  memo.angle ??= -2.2;
  const b = board(p);
  const { g } = b;
  const light = tone('--light');
  let art = p.hold(layers(p, b));
  let aim = null;
  let idle = 0;
  hand(p, (x, y) => { aim = Math.atan2((y - 0.5) * -b.h, (x - 0.5) * b.w); idle = 1.4; });
  return {
    resize() { b.fit(); art.free(); art = p.hold(layers(p, b)); },
    frame(dt) {
      const { w, h } = b;
      if (art.lost(performance.now())) throw new Error('the drawings were lost');
      if (aim !== null) {
        const d = Math.atan2(Math.sin(aim - memo.angle), Math.cos(aim - memo.angle));
        memo.angle += d * (1 - Math.exp(-dt * 7));
        idle -= dt;
        if (idle < 0) aim = null;
      } else memo.angle = (memo.angle + dt * 0.36) % TAU;
      g.clearRect(0, 0, w, h);
      g.drawImage(art.dark.c, 0, 0, w, h);
      g.save();
      g.beginPath();
      g.moveTo(w / 2, h / 2);
      g.arc(w / 2, h / 2, Math.min(w, h) / 2 - 1, memo.angle - HALF, memo.angle + HALF);
      g.closePath();
      g.fillStyle = light;
      g.fill();
      g.clip();
      g.drawImage(art.light.c, 0, 0, w, h);
      g.restore();
      g.fillStyle = light;
      g.beginPath();
      g.arc(w / 2, h / 2, Math.max(6, w * 0.008), 0, 7);
      g.fill();
    },
  };
}
