// One clock and one wind for every moving picture, and a guard around each of them.
//
// - Each picture lives in its own file and is loaded on its own. If one fails, its still picture
//   stays on the page and the others never notice.
// - Only the pictures near the screen hold memory. The rest are stills until you come back to them.
// - Nothing here trusts a flag that says "running": the clock is asked, every time, whether it still beats.

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const tone = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
export const pixels = () => Math.min(2, window.devicePixelRatio || 1);

/* Whatever goes wrong inside stays inside. */
export function guard(what, run) {
  try { return run(); } catch (e) { console.warn(`${what}:`, e); return undefined; }
}

const pictures = [];
const NEAR = 0.8; // screens away: time to get it ready
const FAR = 1.5; // screens away: its memory goes back
const SLOW = 1200; // ms a picture may keep the others waiting while it loads
let raf = 0;
let asked = 0;
let last = 0;
let lastY = 0;
let flying = 0;
let soon = 0;
let soonAt = 0;

const sizeOf = (box) => `${box.clientWidth}x${box.clientHeight}@${pixels()}`;

class Picture {
  constructor(box, load, { when } = {}) {
    this.box = box;
    this.when = when; // some pictures only live in certain windows
    this.name = box.dataset.figure;
    this.load = load;
    this.memo = {}; // what it remembers between visits
    this.held = []; // what has to be given back
    this.it = null; // the living picture, while there is one
    this.busy = false;
    this.turn = 0;
    this.fails = 0;
    this.rest = 0;
    this.away = Infinity;
    this.visible = false;
  }

  hold(thing) { this.held.push(thing); return thing; }

  async start() {
    if (this.it || this.busy) return;
    this.busy = true;
    this.began = performance.now();
    const turn = this.turn;
    try {
      const { default: make, ready } = await this.load(this.fails);
      await ready;
      if (turn === this.turn) {
        this.off = new AbortController();
        this.signal = this.off.signal;
        const it = make(this);
        it.frame(0, 0);
        if (!it.empty?.() && blank(this.box)) throw new Error('it drew nothing');
        this.it = it;
        this.size = sizeOf(this.box);
        this.since = performance.now();
        this.check = this.since + 1200;
        this.box.classList.add('live');
        if (this.visible) it.enter?.();
      }
    } catch (e) {
      if (turn === this.turn) this.fail(e);
    }
    this.busy = false;
    wake();
    later(0);
  }

  stop() {
    this.turn++;
    const { it } = this;
    this.it = null;
    this.box.classList.remove('live');
    if (it?.stop) guard(this.name, () => it.stop());
    this.off?.abort();
    this.off = null;
    for (const h of this.held.splice(0)) guard(this.name, () => h.free());
  }

  // Back to the still picture, and another try a little later.
  fail(e) {
    console.warn(`"${this.name}" stopped, its still picture stays:`, e);
    this.fails++;
    this.stop();
    const wait = this.fails < 4 ? 400 * this.fails ** 2 : 60000;
    this.rest = performance.now() + wait;
    later(wait + 20);
  }

  run(method, ...a) {
    try { return this.it?.[method]?.(...a); } catch (e) { this.fail(e); return undefined; }
  }
}

export function picture(box, load, more) {
  const p = new Picture(box, load, more);
  box.__picture = p;
  pictures.push(p);
  sizes?.observe(box);
  measure();
  later(0);
  return p;
}

// Is there anything to see? A picture only takes the place of its still one once it has drawn something,
// and it is asked again from time to time. Whatever the reason, there is never a hole on the page.
function blank(box) {
  const el = box.querySelector(':scope > canvas');
  return !!el && !painted(el, 0, 0, el.width, el.height, 32, 24);
}
function painted(el, x, y, w, h, cols, rows) {
  const c = document.createElement('canvas'); // a new one each time: an old one can be lost together with the pictures
  c.width = cols;
  c.height = rows;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return true;
  g.drawImage(el, x, y, w, h, 0, 0, cols, rows);
  const { data } = g.getImageData(0, 0, cols, rows);
  c.width = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 4) return true;
  return false;
}

// Where everything is on the page.
function measure() {
  const y = window.scrollY;
  for (const p of pictures) {
    const r = p.box.getBoundingClientRect();
    p.fixed = getComputedStyle(p.box).position === 'fixed'; // always in front of you
    p.top = r.top + y;
    p.bottom = r.bottom + y;
  }
}

// What is near gets ready, one at a time and the nearest first; what is far gives its memory back.
function look() {
  clearTimeout(soon);
  soon = 0;
  const now = performance.now();
  const y = window.scrollY;
  const vh = window.innerHeight || 1;
  let next = null;
  let busy = 0;
  let due = Infinity;
  for (const p of pictures) {
    p.away = p.when && !p.when() ? Infinity : p.fixed ? 0 : Math.max(0, p.top - (y + vh), y - p.bottom) / vh;
    const seen = p.away < 0.04;
    const enters = seen && !p.visible;
    p.visible = seen;
    if (enters) p.run('enter');
    if (p.busy && now - p.began < SLOW) busy = p.began + SLOW - now;
    if (p.away > FAR) {
      if (p.it || p.busy) p.stop();
    } else if (!p.it && !p.busy && p.away < NEAR) {
      if (now < p.rest) due = Math.min(due, p.rest - now); // it failed a moment ago
      else if (!next || p.away < next.away) next = p;
    }
  }
  if (next && !document.hidden) {
    if (busy) later(busy + 20); // one is getting ready; if it hangs, the others go on without it
    else if (now < flying) later(flying - now + 20); // not while the page flies past
    else next.start(); // and when it is done, it looks again
  } else if (due < Infinity) later(due + 20);
  wake();
}
// Looks again after a while, or before if somebody asks for it sooner.
function later(ms) {
  const at = performance.now() + ms;
  if (soon && soonAt <= at) return;
  clearTimeout(soon);
  soonAt = at;
  soon = setTimeout(look, ms);
}

function loop(now) {
  raf = 0;
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const y = window.scrollY;
  const wind = dt ? clamp((y - lastY) / (window.innerHeight || 1) / dt / 6, -1, 1) : 0;
  lastY = y;
  let any = false;
  for (const p of pictures) {
    if (!p.it || !p.visible) continue;
    any = true;
    if (p.fails && now - p.since > 8000) p.fails = 0;
    if (calm.matches) p.run('frame', 0, 0);
    else p.run('frame', dt, wind);
    if (p.it && now > p.check) {
      p.check = now + 20000;
      if (!p.it.empty?.() && blank(p.box)) p.fail(new Error('it went blank'));
    }
  }
  if (any && !calm.matches && !document.hidden) { asked = performance.now(); raf = requestAnimationFrame(loop); }
}

export function wake() {
  const now = performance.now();
  if (raf && now - asked < 400) return; // a frame is booked and the clock is beating
  cancelAnimationFrame(raf);
  asked = last = now;
  lastY = window.scrollY;
  raf = requestAnimationFrame(loop);
}

// How fast the page is moving, in screens per second.
let at = 0;
let from = 0;
export const pace = { now: 0 };
addEventListener('scroll', () => {
  const now = performance.now();
  const dt = Math.max(8, now - at);
  const v = dt > 200 ? 0 : Math.abs(window.scrollY - from) / (window.innerHeight || 1) / (dt / 1000);
  at = now;
  from = window.scrollY;
  pace.now = v;
  if (v > 2.4) flying = now + 130;
  look();
}, { passive: true });

// A picture is measured again only if its own box changed: on phones the window does it all the time.
let settle = 0;
const sizes = 'ResizeObserver' in window ? new ResizeObserver(resized) : null;
function resized() {
  measure();
  clearTimeout(settle);
  settle = setTimeout(() => {
    measure();
    for (const p of pictures) {
      if (!p.it || p.size === sizeOf(p.box)) continue;
      p.size = sizeOf(p.box);
      p.run('resize');
      p.run('frame', 0, 0);
    }
    look();
  }, 120);
}
sizes?.observe(document.documentElement);
addEventListener('resize', resized);
addEventListener('load', resized);
document.fonts?.ready.then(resized);

// In the background nothing moves, and after a while nothing holds memory either.
let asleep = 0;
function away() {
  cancelAnimationFrame(raf);
  raf = 0;
  clearTimeout(asleep);
  asleep = setTimeout(() => { if (document.hidden) pictures.forEach((p) => p.stop()); }, 12000);
}
function back() {
  clearTimeout(asleep);
  raf = 0;
  measure();
  look();
  wake();
}
document.addEventListener('visibilitychange', () => (document.hidden ? away() : back()));
addEventListener('pagehide', () => pictures.forEach((p) => p.stop()));
addEventListener('pageshow', (e) => { if (e.persisted) back(); });
calm.addEventListener?.('change', back);

// A plain 2D canvas that fills its box. `more()`: how much further than its box it goes on the left, for a light that reaches beyond it.
export function board(p, more = () => 0) {
  const el = document.createElement('canvas');
  el.setAttribute('aria-hidden', 'true');
  const g = el.getContext('2d');
  if (!g) throw new Error('no 2D canvas');
  p.box.append(el);
  watchOver(p, el);
  const b = {
    el,
    g,
    fit() {
      b.scale = pixels();
      b.more = more();
      if (b.more) Object.assign(el.style, { left: `${-b.more}px`, width: `calc(100% + ${b.more}px)`, pointerEvents: 'none' });
      else el.removeAttribute('style');
      b.w = (p.box.clientWidth || 1) + b.more;
      b.h = p.box.clientHeight || 1;
      el.width = Math.round(b.w * b.scale);
      el.height = Math.round(b.h * b.scale);
      g.setTransform(b.scale, 0, 0, b.scale, 0, 0);
      return b;
    },
    free() { el.width = el.height = 0; el.remove(); },
  };
  p.hold(b);
  return b.fit();
}

// If the browser throws a drawing away (its graphics process can die), the picture is made again.
function watchOver(p, el) {
  el.addEventListener('contextlost', () => p.fail(new Error('the canvas was lost')), { signal: p.signal });
}

// Not every browser says so. For what is kept aside, one point that should be painted gives it away.
export const intact = (s, x, y) => painted(s.c, Math.round(x * s.scale), Math.round(y * s.scale), 1, 1, 1, 1);

// A drawing kept aside, to be stamped later.
export function sheet(w, h, scale = pixels(), p = null) {
  const c = document.createElement('canvas');
  if (p) watchOver(p, c);
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const g = c.getContext('2d');
  g.scale(scale, scale);
  return { c, g, scale, free() { c.width = c.height = 0; } };
}

// The hand is wind too: mouse and finger push whatever they pass over. Never blocks scrolling.
export function hand(p, push) {
  const { box, signal } = p;
  let px = null;
  let py = null;
  const to = (x, y) => {
    const r = box.getBoundingClientRect();
    const nx = (x - r.left) / r.width;
    const ny = 1 - (y - r.top) / r.height;
    if (px !== null) {
      const d = Math.hypot((nx - px) * r.width, (ny - py) * r.height);
      if (d > 0.5) push(nx, ny, Math.min(1, d / 26), nx - px, ny - py);
    } else push(nx, ny, 0.35, 0, 0);
    px = nx;
    py = ny;
  };
  const off = () => { px = py = null; };
  const o = { passive: true, signal };
  box.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') to(e.clientX, e.clientY); }, o);
  box.addEventListener('pointerleave', off, o);
  box.addEventListener('touchstart', (e) => { off(); to(e.touches[0].clientX, e.touches[0].clientY); }, o);
  box.addEventListener('touchmove', (e) => to(e.touches[0].clientX, e.touches[0].clientY), o);
  box.addEventListener('touchend', off, o);
}
