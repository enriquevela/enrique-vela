// What the two cases you can play with have in common.

import { Flame } from './flame.js';
import { calm, clamp, picture } from './stage.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);

export const num = (n, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (n) => `${num(100 * n)}%`;
// 235 → 235M, 1320 → 1.32B
export const short = (m) => (m >= 995 ? `${+(m / 1000).toFixed(2)}B` : `${num(m)}M`);
export const yearly = (ratio, years) => ratio ** (1 / years) - 1;

const NS = 'http://www.w3.org/2000/svg';
export function el(name, set, parent, text) {
  const n = document.createElementNS(NS, name);
  for (const k in set) if (set[k] !== undefined) n.setAttribute(k, set[k]);
  if (text !== undefined) n.textContent = text;
  parent?.append(n);
  return n;
}

// The same flame, standing still, as shapes: what is there if the living one cannot be.
export function stillFlame(parent, x, y, h, size) {
  let d = '';
  const f = (v) => v.toFixed(1);
  new Flame(1).draw({
    beginPath() { d = ''; },
    moveTo(a, b) { d += `M${f(a)} ${f(b)}`; },
    lineTo(a, b) { d += `L${f(a)} ${f(b)}`; },
    quadraticCurveTo(a, b, c, e) { d += `Q${f(a)} ${f(b)} ${f(c)} ${f(e)}`; },
    closePath() { d += 'Z'; },
    fill() { el('path', { d, fill: this.fillStyle, class: 'unlit' }, parent); },
    stroke() { el('path', { d, fill: 'none', stroke: this.strokeStyle, 'stroke-width': this.lineWidth, class: 'unlit' }, parent); },
  }, x, y, h, size);
}

// Tells the size of a box now, and every time it changes.
export function sized(box, run) {
  let was = '';
  const look = () => {
    const now = `${box.clientWidth}x${box.clientHeight}`;
    if (now === was || !box.clientWidth) return;
    was = now;
    run(box.clientWidth, box.clientHeight);
  };
  if ('ResizeObserver' in window) new ResizeObserver(look).observe(box);
  addEventListener('resize', look);
  document.fonts?.ready.then(() => { was = ''; look(); });
  look();
}

// Follows a finger or the mouse from the moment it takes hold of something until it lets go.
export function drag(handle, { start, move, end }) {
  handle.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const more = start?.(e);
    if (more === false) return;
    e.preventDefault();
    try { handle.setPointerCapture(e.pointerId); } catch { /* it still works while the finger is on it */ }
    let x = e.clientX;
    let y = e.clientY;
    const go = (q) => { move(q, q.clientX - x, q.clientY - y); x = q.clientX; y = q.clientY; };
    const off = () => {
      handle.removeEventListener('pointermove', go);
      for (const k of ['pointerup', 'pointercancel']) handle.removeEventListener(k, off);
      end?.();
    };
    handle.addEventListener('pointermove', go);
    for (const k of ['pointerup', 'pointercancel']) handle.addEventListener(k, off);
  });
}

// Runs step(seconds) frame by frame until it says that everything is in its place.
// With reduced motion it is asked once, for the end of the way.
export function mover(step) {
  let raf = 0;
  let last = 0;
  const tick = (now) => {
    raf = 0;
    const dt = clamp((now - last) / 1000, 0, 0.3); // a slow computer sees fewer frames, not a slower story
    last = now;
    if (!step(dt)) go();
  };
  function go() {
    if (calm.matches) { step(Infinity); return; }
    if (raf) return;
    last = Math.max(last, performance.now() - 16);
    raf = requestAnimationFrame(tick);
  }
  return go;
}

// The flame of a chart. where() says where it stands now, in the chart's own measure; it burns on a canvas
// larger than the chart, so that its light is never cut. redraw() is called when it comes or goes.
const ROOM = 150;
export function lamp(box, where, redraw) {
  box.torch = () => { const f = where(); return f && { ...f, x: f.x + ROOM, y: f.y + ROOM }; };
  picture(box, (n) => import(`./figures/torch.js${n ? `?again=${n}` : ''}`));
  new MutationObserver(redraw).observe(box, { attributes: true, attributeFilter: ['class'] });
}
export const lit = (box) => box.classList.contains('live');
export const relight = (box) => box.__picture?.run('frame', 0, 0);
