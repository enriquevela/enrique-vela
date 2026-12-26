// The line on the right: a mast with one stretch for every section and a small sail that says where you are.
// Mouse: point at a stretch to read its name, press to go. Keyboard: one Tab stop, arrows to choose, Enter to go.
// Touch: it only shows where you are; press the edge of the screen (or "Index") and it opens as a list.

import { calm, clamp, guard, pace, pixels } from './stage.js';
import { owed, growth } from './loan.js';

const G = growth(0.06, 30);

// `jump(i)`: another way of getting there, for the pages that move one screen at a time. If it answers false, the usual one.
export function line(nav, { jump } = {}) {
  nav.classList.add('mast');
  const root = document.documentElement;
  const all = [...nav.querySelectorAll('a')];
  const links = all.filter((a) => !a.classList.contains('only')); // the ones with a stretch of their own
  const names = new Map(all.map((a) => [a, a.textContent.trim()]));
  const stops = links.map((a) => ({ a, el: document.querySelector(a.getAttribute('href')), group: a.dataset.group || a.textContent }));
  const grounds = [...document.querySelectorAll('[data-ground]')].map((el) => ({ el }));
  const opener = nav.querySelector('button');
  const c = document.createElement('canvas');
  c.setAttribute('aria-hidden', 'true');
  nav.prepend(c);
  const g = c.getContext('2d');
  let W = 0; let H = 0; let s = 1;
  let hot = -1;
  let here = 0;
  let lean = 0;
  let raf = 0;
  let last = 0;

  const touch = () => getComputedStyle(nav).getPropertyValue('--touch').trim() === '1';
  const light = (el) => {
    const [r, gg, b] = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || [255, 255, 255]).map(Number);
    return r * 0.3 + gg * 0.59 + b * 0.11 > 140;
  };

  // Where the page stops when you jump to a section: the margin is in the style sheet.
  const landing = (el) => el.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);

  // Where each section starts on the page, and where its stretch falls on the line.
  function measure() {
    const y = window.scrollY;
    const tall = root.scrollHeight;
    const most = Math.max(1, tall - window.innerHeight);
    W = c.clientWidth;
    H = c.clientHeight;
    s = pixels();
    c.width = Math.round(W * s);
    c.height = Math.round(H * s);
    for (const x of grounds) {
      const r = x.el.getBoundingClientRect();
      x.top = r.top + y;
      x.bottom = r.bottom + y;
      x.light = light(x.el);
    }
    for (const x of stops) {
      x.top = landing(x.el);
      // three projects side by side are one stretch; on a phone each has its own place in the list
      if (x.a.dataset.row) {
        const name = touch() ? names.get(x.a) : x.a.dataset.row;
        if (x.a.textContent !== name) { x.a.firstElementChild.textContent = name; x.a.setAttribute('aria-label', name); }
      }
    }
    stops[0].top = 0;
    // a little air between stretches, more between one kind of thing and the next
    const gap = (i) => (i ? (stops[i].group === stops[i - 1].group ? 5 : 15) : 0);
    const air = stops.reduce((n, _, i) => n + gap(i), 0);
    const top = 0;
    let at = top;
    stops.forEach((x, i) => {
      const end = stops[i + 1]?.top ?? tall;
      at += gap(i);
      x.a0 = at;
      at += ((H - air) * (end - x.top)) / tall;
      x.a1 = at;
      x.from = Math.min(x.top, most - (stops.length - 1 - i));
      if (!touch()) Object.assign(x.a.style, { top: `${x.a0 - gap(i) / 2}px`, height: `${x.a1 - x.a0 + (gap(i) + gap(i + 1 < stops.length ? i + 1 : 0)) / 2}px` });
      else x.a.style.top = x.a.style.height = '';
    });
    stops.most = most;
    paint();
  }

  function paint() {
    raf = 0;
    const y = window.scrollY;
    let i = 0;
    while (i < stops.length - 1 && y >= stops[i + 1].from - 2) i++;
    const x = stops[i];
    const end = stops[i + 1]?.from ?? stops.most;
    const m = x.a0 + (x.a1 - x.a0) * clamp((y - x.from) / Math.max(1, end - x.from));
    if (!nav.classList.contains('open') && (i !== here || !x.a.hasAttribute('aria-current'))) mark(x.a);
    here = i;
    const now = performance.now();
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    const want = calm.matches ? 0 : clamp(pace.now / 5);
    lean += (want - lean) * (1 - Math.exp(-dt * 9));

    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, W, H);
    const box = c.getBoundingClientRect();
    const mast = W - 1.5;
    const small = touch();
    const w = small ? 10 : 17;
    const h = small ? 14 : 23;
    for (const q of grounds) {
      const a = q.top - y - box.top;
      const b = q.bottom - y - box.top;
      if (b < 0 || a > H) continue;
      g.save();
      g.beginPath();
      g.rect(0, a, W, b - a);
      g.clip();
      g.clearRect(0, a, W, b - a); // a block inside another (the club) has its own ink
      const ink = q.light ? '11, 20, 28' : '255, 255, 255';
      stops.forEach((z, k) => {
        const thick = k === hot ? 6 : small ? 2 : 2.5;
        g.fillStyle = `rgba(${ink}, ${k === hot ? 1 : 0.38})`;
        g.fillRect(mast - thick + 1.5, z.a0, thick, z.a1 - z.a0);
        g.fillStyle = `rgb(${ink})`;
        const done = Math.min(z.a1, m) - z.a0;
        if (done > 0) g.fillRect(mast - thick + 1.5, z.a0, thick, done);
      });
      // the sail: the same curve as all the others
      g.fillStyle = `rgb(${ink})`;
      g.beginPath();
      const foot = clamp(m, h, H);
      g.moveTo(mast - 1, foot);
      for (let t = 0; t <= 12; t++) {
        const u = t / 12;
        g.lineTo(mast - 1 - u * w * (1 + 0.25 * lean * Math.sin(Math.PI * u)), foot - h * owed(u, G) * (1 + 0.12 * lean * Math.sin(now / 70 + u * 5)));
      }
      g.closePath();
      g.fill();
      g.restore();
    }
    pace.now *= 0.9;
    if (lean > 0.02) ask();
  }
  const mark = (a) => {
    all.forEach((b) => b.removeAttribute('aria-current'));
    a.setAttribute('aria-current', 'true');
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(() => guard('line', paint)); };

  const heat = (i) => {
    if (hot === i) return;
    links[hot]?.classList.remove('hot');
    hot = i;
    const a = links[i];
    if (a) {
      a.classList.add('hot');
      const mid = c.getBoundingClientRect().top + (stops[i].a0 + stops[i].a1) / 2 + window.scrollY;
      a.classList.toggle('on-light', !!grounds.filter((q) => mid >= q.top && mid < q.bottom).pop()?.light);
    }
    ask();
  };

  function go(i, e, el = stops[i].el) {
    e?.preventDefault();
    close();
    const top = i ? landing(el) : 0;
    if (!jump || jump(i) === false) window.scrollTo({ top, behavior: calm.matches ? 'auto' : 'smooth' });
    guard('address', () => history.replaceState(null, '', i ? `#${el.id}` : window.location.pathname + window.location.search));
  }

  links.forEach((a, i) => {
    a.tabIndex = -1;
    a.setAttribute('aria-label', a.textContent.trim()); // the name is hidden until you point at it
    a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') heat(i); });
    a.addEventListener('focus', () => heat(i));
    a.addEventListener('click', (e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) go(i, e); });
  });
  for (const a of all) {
    if (links.includes(a)) continue;
    a.tabIndex = -1;
    a.addEventListener('click', (e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) go(-1, e, document.querySelector(a.getAttribute('href'))); });
  }
  nav.addEventListener('pointerleave', () => { if (!nav.contains(document.activeElement)) heat(-1); });
  nav.addEventListener('focusout', (e) => { if (!nav.contains(e.relatedTarget)) { heat(-1); if (nav.classList.contains('open') && e.relatedTarget) close(); } });

  // One stop for the Tab key. Safari skips links unless told otherwise, so the stop is the line itself.
  nav.tabIndex = 0;
  nav.addEventListener('focus', () => { if (nav.matches(':focus-visible')) heat(here); });
  nav.addEventListener('keydown', (e) => {
    const opened = nav.classList.contains('open');
    const row = opened ? all : links;
    const at = opened ? Math.max(0, all.indexOf(document.activeElement)) : hot < 0 ? here : hot;
    const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: row.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      row[clamp(to, 0, row.length - 1)].focus({ preventScroll: !opened });
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target === nav) go(at, e);
    else if (e.key === ' ' && all.includes(e.target)) { e.preventDefault(); e.target.click(); }
    else if (e.key === 'Escape') { close(); nav.blur(); document.activeElement?.blur?.(); }
  });

  // On a phone it opens as a list.
  let before = null;
  function open() {
    before = document.activeElement;
    nav.classList.add('open');
    opener.setAttribute('aria-expanded', 'true');
    // the place you are at, among everything on the list
    let now = all[0];
    for (const a of all.slice(1)) if (landing(document.querySelector(a.getAttribute('href'))) <= window.scrollY + 2) now = a;
    if (stops[here] === stops[stops.length - 1]) now = stops[here].a; // the last one may never reach the top
    mark(now);
    now.focus({ preventScroll: true });
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }
  function close() {
    if (!nav.classList.contains('open')) return;
    nav.classList.remove('open');
    opener.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    heat(-1);
    before?.focus?.({ preventScroll: true });
    before = null;
    ask();
  }
  function outside(e) { if (!nav.contains(e.target)) { e.preventDefault(); close(); } }
  opener.addEventListener('click', () => (nav.classList.contains('open') ? close() : open()));
  document.querySelectorAll('[data-index]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); open(); }));

  addEventListener('scroll', ask, { passive: true });

  let rt = 0;
  const again = () => { clearTimeout(rt); rt = setTimeout(() => guard('line', measure), 90); };
  if ('ResizeObserver' in window) new ResizeObserver(again).observe(document.body);
  addEventListener('resize', again);
  addEventListener('load', again);
  addEventListener('pageshow', again);
  document.fonts?.ready.then(again);
  measure();
}
