import { calm, clamp, guard, picture } from './stage.js';
import { growth, interest, outline, owed, principal } from './loan.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;

// Every picture is a file of its own. The second time one is asked for after a failure, it is asked for again from scratch.
const again = (n) => (n ? `?again=${n}` : '');
const PICTURES = {
  hero: (n) => import(`./figures/hero.js${again(n)}`),
  burgee: (n) => import(`./figures/burgee.js${again(n)}`),
  pieces: (n) => import(`./figures/pieces.js${again(n)}`),
  flame: (n) => import(`./figures/flame.js${again(n)}`),
  candle: (n) => import(`./figures/candle.js${again(n)}`),
  watch: (n) => import(`./figures/watch.js${again(n)}`),
  loan: (n) => import(`./figures/loan.js${again(n)}`),
  fleet: (n) => import(`./figures/fleet.js${again(n)}`),
  wake: (n) => import(`./figures/wake.js${again(n)}`),
  lateen: (n) => import(`./figures/lateen.js${again(n)}`),
  sky: (n) => import(`./figures/sky.js${again(n)}`),
};
for (const box of $$('[data-figure]')) guard(box.dataset.figure, () => picture(box, PICTURES[box.dataset.figure]));
// Once the page is up, the rest of the files come in advance: whoever jumps to the end finds its picture already alive.
addEventListener('load', () => setTimeout(() => Object.values(PICTURES).forEach((get) => get(0).catch(() => {})), 1500));

// The first sail goes up as soon as it is ready, or after a moment with its still picture.
guard('hoist', () => {
  const box = $('[data-figure="hero"]');
  const up = () => root.classList.add('up');
  new MutationObserver((_, me) => { if (box.classList.contains('live')) { me.disconnect(); requestAnimationFrame(() => requestAnimationFrame(up)); } }).observe(box, { attributes: true, attributeFilter: ['class'] });
  setTimeout(up, 1200);
});

// Buttons that choose one thing out of a few.
const choose = (all) => all.forEach((b) => b.addEventListener('click', () => all.forEach((x) => x.setAttribute('aria-pressed', String(x === b)))));
guard('cut', () => choose($$('[data-cut]')));
guard('latitude', () => choose($$('[data-lat]')));

// The still pictures answer to the same controls, so that everything works even where nothing can move.
guard('stills', () => {
  const swap = (figure, buttons, file) => {
    const img = $(`[data-figure="${figure}"] .still`);
    const show = () => {
      const src = new URL(`./still/${file($$(buttons).find((x) => x.getAttribute('aria-pressed') === 'true'))}`, import.meta.url).href;
      if (img.src !== src) img.src = src;
    };
    $$(buttons).forEach((b) => b.addEventListener('click', show));
    show();
  };
  swap('pieces', '[data-cut]', (b) => (b.dataset.cut === '20' ? 'pieces-20.svg' : 'pieces.svg'));
  swap('sky', '[data-lat]', (b) => (b.dataset.lat > 35 ? 'sky-madrid.webp' : 'sky.webp'));
});

// The loan, in words and as a still sail. Neither depends on the living one.
function stillLoan() {
  const make = (name, set) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const k in set) el.setAttribute(k, set[k]);
    return el;
  };
  const svg = make('svg', { class: 'still', viewBox: '0 0 760 400', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const paths = [make('path', { style: 'fill: var(--interest)' }), make('path', { fill: '#fff' })];
  svg.append(...paths);
  $('[data-figure="loan"] .still').replaceWith(svg);
  return paths;
}
guard('loan', () => {
  const rate = $('[data-in="rate"]');
  const years = $('[data-in="years"]');
  const paths = stillLoan();
  const show = () => {
    const r = rate.value / 100;
    const y = +years.value;
    const G = growth(r, y);
    [(t) => owed(t, G), (t) => owed(t, G) * principal(t, G)].forEach((f, i) => {
      paths[i].setAttribute('d', `M${outline(f, (756 * y) / years.max, 386, 14).map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`);
    });
    const rates = `${+(+rate.value).toFixed(2)}%`;
    $('[data-out="rate"]').textContent = rates;
    $('[data-out="years"]').textContent = y;
    $('[data-owed]').textContent = `${(100 * owed(0.5, G)).toFixed(1)}%`;
    $('[data-interest]').textContent = `${(100 * interest(r, y)).toFixed(1)}%`;
    rate.setAttribute('aria-valuetext', rates);
    years.setAttribute('aria-valuetext', `${y} years`);
  };
  rate.addEventListener('input', show);
  years.addEventListener('input', show);
  addEventListener('pageshow', show);
  show();
});

// What is told in time waits until you are in front of it: the whole of it on the screen, and either in the middle or the page at rest.
// If you go away and come back, it is told again. Without this, or without movement, everything is simply there as it ends.
guard('told', () => {
  if (calm.matches) return;
  const all = $$('[data-told]');
  let moved = 0;
  let later = 0;
  const wait = (box) => { box.dataset.state = 'wait'; };
  const go = (box) => { box.dataset.state = 'go'; box.dataset.since = performance.now(); };
  const look = () => {
    const vh = innerHeight;
    const still = performance.now() - moved > 380;
    for (const box of all) {
      const r = box.getBoundingClientRect();
      const off = (r.top + r.bottom) / 2 / vh - 0.5;
      if (box.dataset.state === 'wait') {
        const whole = r.top > vh * -0.03 && r.bottom < vh * 1.03;
        if ((whole && (still || Math.abs(off) < 0.12)) || (r.height > vh * 0.9 && Math.abs(off) < 0.12)) go(box);
      } else if (box.dataset.told !== 'once' && (r.bottom < 0 || r.top > vh)) wait(box);
    }
  };
  all.forEach(wait);
  addEventListener('scroll', () => { moved = performance.now(); clearTimeout(later); later = setTimeout(() => guard('told', look), 400); guard('told', look); }, { passive: true });
  addEventListener('resize', look);
  addEventListener('load', look);
  setTimeout(look, 600);
});

// Night falls while you read the projects, and the browser's own bar goes with it.
guard('light', () => {
  const projects = $('#projects');
  const dusk = $('.dusk', projects);
  const from = $('#idealista');
  const to = $('#spotify');
  const bar = $('meta[name="theme-color"]');
  const blocks = $$('[data-ground]');
  let shown = -1;
  const light = () => {
    const vh = innerHeight;
    const a = from.getBoundingClientRect().top - vh * 0.9;
    const b = to.getBoundingClientRect().top - vh * 0.35;
    const k = Math.round(clamp(-a / (b - a)) * 60) / 60;
    if (k !== shown) dusk.style.opacity = shown = k;
    const top = blocks.filter((x) => { const r = x.getBoundingClientRect(); return r.top <= 1 && r.bottom > 1; }).pop(); // the club is a block inside another
    const tint = top === projects && k > 0.5 ? getComputedStyle(dusk).backgroundColor : top && getComputedStyle(top).backgroundColor;
    if (tint && bar.content !== tint) bar.content = tint;
  };
  let due = 0;
  const ask = () => { if (!due) due = requestAnimationFrame(() => { due = 0; guard('light', light); }); };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  addEventListener('pageshow', ask);
  light();
});

// What the name means: a sheet over the page, from the last button or from the small number of each meaning. It closes with its button, with Esc or by pressing outside it.
guard('meaning', () => {
  const sheet = $('#meaning');
  const doors = $$('[data-meaning]');
  if (!sheet.showModal) { doors.forEach((d) => { d.hidden = true; }); return; }
  const outside = (e) => { const r = sheet.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  let out = false;
  doors.forEach((d) => d.addEventListener('click', () => {
    sheet.showModal();
    sheet.focus({ preventScroll: true });
    sheet.scrollTop = 0;
    if (d.dataset.meaning) $$('li', sheet)[d.dataset.meaning - 1].scrollIntoView({ block: 'nearest', behavior: 'instant' }); // only moves if it did not fit
  }));
  $('.shut button', sheet).addEventListener('click', () => sheet.close());
  sheet.addEventListener('pointerdown', (e) => { out = outside(e); }); // selecting text and letting go outside is not a way out
  sheet.addEventListener('click', (e) => { if (out && e.target === sheet && outside(e)) sheet.close(); });
});

import('./line.js').then(({ line }) => line($('.line'))).catch((e) => {
  console.warn('line:', e);
  $('.line').classList.remove('mast');
});
