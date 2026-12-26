// One gesture, one screen. A finger uses the browser's own snapping; this is for wheels, trackpads and keys.
// `slow` gives more time to some steps: { 1: 650 } adds 650 ms between the screens 1 and 2.
// `when` says whether the page is paged at all.

import { calm, guard } from './stage.js';

export function paging(selector, { slow = {}, when = () => true } = {}) {
  const root = document.documentElement;
  const screens = [...document.querySelectorAll(selector)];
  const paged = when; // a low window scrolls like any other page
  const tops = () => screens.map((s) => s.offsetTop);
  const nearest = (all, y) => all.reduce((m, t, i) => (Math.abs(t - y) < Math.abs(all[m] - y) ? i : m), 0);
  let target = null;
  let lock = 0;
  let raf = 0;
  let sum = 0;
  let lastT = 0;
  let lastD = 0;

  const stop = () => {
    cancelAnimationFrame(raf);
    root.style.scrollSnapType = '';
    target = null;
  };

  // Its own animation: the browser's smooth scroll can be cut short by the snapping, and it goes too fast.
  function slide(i) {
    const all = tops();
    const to = all[i];
    const from = window.scrollY;
    if (to === undefined || Math.abs(to - from) < 2) return;
    cancelAnimationFrame(raf);
    target = i;
    root.style.scrollSnapType = 'none';
    const here = nearest(all, from);
    const steps = Math.max(1, Math.abs(i - here));
    const ms = calm.matches ? 0 : 1750 + (steps - 1) * 450 + (steps === 1 ? slow[Math.min(i, here)] || 0 : 0);
    const t0 = performance.now();
    lock = t0 + ms * 0.8;
    const tick = (now) => {
      const t = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1;
      window.scrollTo(0, from + (to - from) * t * t * (3 - 2 * t));
      if (t < 1) raf = requestAnimationFrame(tick);
      else stop();
    };
    raf = requestAnimationFrame(tick);
  }

  const go = (dir) => {
    const all = tops();
    const i = target ?? nearest(all, window.scrollY);
    slide(Math.min(all.length - 1, Math.max(0, i + dir)));
  };

  addEventListener('wheel', (e) => {
    if (e.ctrlKey || !paged() || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    const now = performance.now();
    const d = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    const fresh = now - lastT > 160 || Math.sign(d) !== Math.sign(lastD) || Math.abs(d) > Math.abs(lastD) * 1.6 + 6;
    lastT = now;
    lastD = d;
    if (now < lock) return;
    if (!fresh && sum === null) return; // the tail of a trackpad swipe
    sum = (fresh ? 0 : sum) + d;
    if (Math.abs(sum) > 24) {
      go(Math.sign(sum));
      sum = null;
    }
  }, { passive: false });

  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || !paged() || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input')) return;
    const space = e.key === ' ' && !e.target.closest?.('button, a');
    const dir = e.key === 'ArrowDown' || e.key === 'PageDown' || (space && !e.shiftKey) ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' || space ? -1 : 0;
    const end = e.key === 'Home' ? 0 : e.key === 'End' ? screens.length - 1 : -1;
    if (!dir && end < 0) return;
    e.preventDefault();
    if (performance.now() < lock) return;
    if (end >= 0) slide(end);
    else go(dir);
  });

  // Tabbing to something on another screen brings that screen.
  addEventListener('focusin', (e) => {
    const i = screens.findIndex((s) => s.contains(e.target));
    if (paged() && i >= 0 && e.target.matches(':focus-visible')) guard('focus', () => slide(i));
  });
  addEventListener('touchstart', stop, { passive: true });
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    const a = e.target.closest?.('a[href^="#"]');
    const i = a ? screens.findIndex((s) => `#${s.id}` === a.getAttribute('href')) : -1;
    if (i < 0 || !paged()) return;
    e.preventDefault();
    slide(i);
  });
  return { slide, screens };
}
