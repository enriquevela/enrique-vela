// Spotify's note of 2016, month by month: a row of candles, each as tall as what the lenders
// would collect if the company listed that month. The flame stands on the date you choose.

import { calm, clamp, guard } from './stage.js';
import { $, $$, drag, el, lamp, lit, mover, num, pct, relight, sized, stillFlame, yearly } from './cases.js';

/* In millions of dollars, from 1 April 2016 (month 0) to maturity, April 2021 (month 60).
   The coupon steps come from the case; the dates of the discount steps, from Spotify's F-1. */
const END = 60;
const FIRST = 6;
const REAL = 24;
const coupon = (t) => (t < 30 ? 5 : Math.min(10, 6 + Math.floor((t - 30) / 6)));
const discount = (t) => (t < 12 ? 20 : 22.5 + 2.5 * Math.floor((t - 12) / 6));
const owed = [1000];
for (let t = 0; t < END; t++) owed.push(owed[t] * (1 + coupon(t) / 100) ** (1 / 12));
const CASH = 1000 * 1.1 ** 5; // with no listing, the money back and 10% a year
const worth = (t) => (t === END ? CASH : owed[t] / (1 - discount(t) / 100));
const debt = (t) => (t === END ? CASH : owed[t]);
const TOP = Math.max(...owed.map((_, t) => worth(t)));
const FLAT = 1000 / (8530 + 1000); // $1B of new shares at the $8.53B of June 2015
const V = [4000, 60000];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const date = (t) => `${MONTHS[(3 + t) % 12]} ${2016 + Math.floor((3 + t) / 12)}`;

const state = { t: REAL, v: 26500, playing: false };
const view = { t: calm.matches ? REAL : 0, v: state.v };

/* ---- the months ---- */
const plot = $('[data-plot="months"]');
const chart = $('svg', plot);
const grip = $('[data-grip]');
const torch = $('.torch', plot);
let G = null;
let flame = null;

function build(w, h) {
  const phone = w < 560;
  const font = phone ? 15 : 18;
  const y0 = h - font * 4.3;
  const step = w / (END + 1);
  const tall = clamp(step * 7, 54, 96); // the flame
  const bar = Math.max(3, Math.round(step * 0.66));
  G = { w, h, phone, font, y0, step, bar, tall, ky: (y0 - tall * 1.08 - 6) / TOP };
  const X = (t) => (t + 0.5) * step;
  chart.textContent = '';
  chart.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const g = el('g', { 'font-size': font, fill: '#fff' }, chart);
  G.months = owed.map((_, t) => {
    const m = el('g', { class: 'month' }, g);
    let y = y0;
    for (const [part, much] of [['lent', 1000], ['interest', debt(t) - 1000], ['gain', worth(t) - debt(t)]]) {
      if (much < 0.01) continue;
      const tall = much * G.ky;
      el('rect', { class: part, x: (X(t) - bar / 2).toFixed(1), y: (y - tall).toFixed(1), width: bar, height: (tall + (part === 'lent' ? 0 : 0.4)).toFixed(1) }, m);
      y -= tall;
    }
    return m;
  });
  el('path', { d: `M0 ${y0}H${w}`, stroke: '#fff', 'stroke-width': 2 }, g);
  for (let y = 0; y <= 5; y++) {
    const at = y === 0 ? { x: 0 } : y === 5 ? { x: w, 'text-anchor': 'end' } : { x: X(y * 12), 'text-anchor': 'middle' };
    el('text', { ...at, y: y0 + font * 1.35, 'fill-opacity': 0.8 }, g, phone ? `${2016 + y}` : `April ${2016 + y}`);
  }
  // what really happened, under the years
  const y = y0 + font * 1.95;
  const [a, b] = [X(20) - step / 2, X(21) + step / 2];
  el('path', { d: `M${a.toFixed(1)} ${y}v6H${b.toFixed(1)}v-6M${X(REAL).toFixed(1)} ${y}v6`, fill: 'none', stroke: '#fff', 'stroke-width': 1.5 }, g);
  el('text', { x: b, y: y + font * 1.45, 'text-anchor': 'end', 'font-weight': 700 }, g, w < 800 ? 'swapped for shares' : 'Spotify swaps the note for shares');
  el('text', { x: X(REAL) - 1, y: y + font * 1.45, 'font-weight': 700 }, g, 'and lists');
  G.label = el('g', {}, g);
  G.still = el('g', {}, chart);
}

function draw() {
  if (!G) return;
  const { t } = view;
  G.months.forEach((m, i) => m.classList.toggle('lit', i <= t + 0.5));
  const i = Math.min(END - 1, Math.floor(t));
  const height = worth(i) + (worth(i + 1) - worth(i)) * (t - i);
  const x = (t + 0.5) * G.step;
  const y = G.y0 - height * G.ky;
  const over = state.t === END && t > END - 0.5;
  flame = { x, y, h: G.tall, size: over ? 0 : 1, smoke: G.tall * 0.8 };
  G.still.textContent = '';
  if (!lit(torch)) stillFlame(G.still, x, y, G.tall, flame.size);
  // the date, on the side where the candles are still low
  const now = Math.round(t);
  const big = G.phone ? 20 : 29;
  const left = x > (G.phone ? 164 : 250);
  const tx = left ? x - G.tall * 0.24 - 10 : x + G.tall * 0.24 + 10;
  const ty = Math.min(y - G.tall * 0.62, G.y0 - worth(i) * G.ky - G.font * 1.2 - 16); // over the candles behind it
  G.label.textContent = '';
  G.label.setAttribute('text-anchor', left ? 'end' : 'start');
  el('text', { x: tx.toFixed(1), y: ty.toFixed(1), 'font-size': big, 'font-weight': 700, 'letter-spacing': '-.02em' }, G.label, date(now));
  el('text', { x: tx.toFixed(1), y: (ty + G.font * 1.2).toFixed(1) }, G.label, now ? `$${num(worth(now))}M${now === END ? ' in cash' : G.phone ? '' : ' to the lenders'}` : '$1B lent');
  Object.assign(grip.style, { left: `${x}px`, top: `${y - G.tall * 0.45}px`, height: `${G.tall + 40}px` });
}

/* ---- the company, as one candle: what has burned is what the lenders take ---- */
const whole = $('[data-plot="company"]');
const wax = $('svg', whole);
const end = $('.torch', whole);
let C = null;
let small = null;

function company() {
  if (!C) return;
  const { w, h } = C;
  const phone = w < 560;
  const font = phone ? 15 : 18;
  const big = phone ? 20 : 29;
  const thick = clamp(w * 0.07, 32, 54);
  const y = h - font * 2.5 - thick; // top of the wax
  const inset = thick * 0.42;
  const L = w - inset;
  const paid = state.t === END;
  const share = paid ? 0 : worth(state.t) / view.v;
  const x = inset + L * share;
  wax.textContent = '';
  wax.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const g = el('g', { 'font-size': font, fill: '#fff' }, wax);
  el('path', { d: `M${inset} ${y + 1}H${x.toFixed(1)}M${inset} ${y + thick - 1}H${x.toFixed(1)}M${inset} ${y}V${y + thick}`, stroke: 'var(--line-night)', 'stroke-width': 2, 'stroke-dasharray': '7 6' }, g);
  el('rect', { x: x.toFixed(1), y, width: Math.max(0, w - x).toFixed(1), height: thick }, g);
  const reach = thick * 0.3;
  const tip = y - thick * 0.16;
  el('path', { d: `M${x} ${y + thick / 2}Q${x - reach} ${y + thick / 2} ${x - reach} ${tip}`, fill: 'none', stroke: '#fff', 'stroke-width': 3 }, g);
  const tall = clamp(y - 4, 40, thick * 1.7);
  small = { x: x - reach, y: tip, h: tall / 1.1, size: paid ? 0 : 1, smoke: tall * 0.8 };
  if (!lit(end)) stillFlame(el('g', {}, wax), small.x, small.y, small.h, small.size);
  const left = x > w * 0.46;
  const says = el('text', { x: (left ? x - reach - tall * 0.3 - 8 : x + 10).toFixed(1), y: y - 12, 'text-anchor': left ? 'end' : 'start' }, g);
  const strong = { 'font-size': big, 'font-weight': 700, 'letter-spacing': '-.02em' };
  says.append(el('tspan', strong, null, paid ? 'Nothing' : pct1(share)), ' to the lenders');
  // the round it did not do
  const f = inset + L * FLAT;
  const base = y + thick + 5;
  el('path', { d: `M${inset} ${base}v6H${f.toFixed(1)}v-6`, fill: 'none', stroke: '#fff', 'stroke-width': 1.5 }, g);
  el('text', { x: inset, y: base + 6 + font * 1.2 }, g, phone ? `${pct1(FLAT)}, had it sold shares in 2016` : `${pct1(FLAT)}, had it sold $1B of shares in 2016 at the last valuation`);
}
const pct1 = (n) => `${num(100 * n, 1)}%`;

/* ---- time ---- */
const step = (dt) => {
  if (state.playing) {
    view.t = Math.min(END, view.t + 3 * dt);
    const t = Math.min(END, Math.max(FIRST, Math.floor(view.t + 0.5)));
    if (t !== state.t) { state.t = t; words(); }
    if (view.t >= END) play(false);
  } else {
    const way = state.t - view.t;
    view.t += clamp(way * (1 - Math.exp(-dt * 13)), -70 * dt, 70 * dt);
    if (Math.abs(way) < 0.01) view.t = state.t;
  }
  const gap = Math.log(state.v / view.v);
  view.v *= Math.exp(gap * (1 - Math.exp(-dt * 13)));
  if (Math.abs(gap) < 0.0005) view.v = state.v;
  draw();
  company();
  if (calm.matches) { relight(torch); relight(end); }
  return !state.playing && view.t === state.t && view.v === state.v;
};
const move = mover(step);

const button = $('[data-play]');
let clock = 0;
function play(on) {
  state.playing = on && !calm.matches;
  clearInterval(clock);
  button.textContent = on ? 'Pause' : 'Play the five years';
  if (!on) return;
  if (state.t >= END) { set({ t: FIRST }); view.t = FIRST; }
  // with reduced motion the months still go by, one by one and without gliding
  if (calm.matches) clock = setInterval(() => { set({ t: state.t + 1 }); if (state.t >= END) play(false); }, 400);
  else move();
}

/* ---- words ---- */
const out = (k, t) => { const n = $(`[data-out="${k}"]`); if (n.textContent !== t) n.textContent = t; };
const m = (n) => `$${num(n)}M`;
function words() {
  const { t, v } = state;
  const paid = t === END;
  const w = worth(t);
  out('date', date(t));
  out('title', paid ? 'No listing by April 2021' : `Listed in ${date(t)}`);
  out('irr', pct(yearly(w / 1000, t / 12)));
  out('what', paid ? 'paid to them in cash' : 'value of their shares');
  out('worth', m(w));
  out('owed', m(debt(t)));
  out('discount', paid ? 'none' : `${num(discount(t), discount(t) % 1 ? 1 : 0)}%`);
  out('waiting', paid
    ? 'Without a listing the note falls due: the $1B plus 10% a year, in cash.'
    : t + 6 >= END
      ? 'The note falls due in April 2021: list, or find the cash.'
      : t < 12
        ? 'In the first year the discount stays at 20%: only the interest runs.'
        : `Six more months would hand the lenders another ${m(worth(t + 6) - w)}.`);
  const flat = FLAT * v;
  out('v', `$${num(v / 1000, 1)}B`);
  out('versus', paid
    ? 'Paid in cash, the lenders own nothing of the company.'
    : `The lenders collect ${m(w)} whatever the price: a lower one only means more shares. Had Spotify sold $1B of shares in 2016 instead, they would be worth ${m(flat)} here: the note ${flat > w ? `saved the other shareholders ${m(flat - w)}` : `cost the other shareholders ${m(w - flat)} more`}.`);
  const when = $('[data-in="t"]');
  when.value = t;
  when.setAttribute('aria-valuetext', `${date(t)}, month ${t}`);
  const price = $('[data-in="v"]');
  price.value = (1000 * Math.log(v / V[0])) / Math.log(V[1] / V[0]);
  price.setAttribute('aria-valuetext', `$${num(v / 1000, 1)} billion`);
}
function set(change) {
  if (change.t !== undefined) state.t = clamp(change.t, FIRST, END);
  if (change.v !== undefined) state.v = clamp(change.v, ...V);
  words();
  move();
}

words();
guard('dates', () => {
  $('[data-in="t"]').addEventListener('input', (e) => { play(false); set({ t: +e.target.value }); });
  button.addEventListener('click', () => play(!(state.playing || button.textContent === 'Pause')));
  $$('[data-t]').forEach((b) => b.addEventListener('click', () => { play(false); set({ t: +b.dataset.t }); }));
  let at = 0;
  drag(grip, {
    start() { play(false); at = state.t; grip.classList.add('held'); },
    move(e, dx) { at = clamp(at + dx / G.step, FIRST, END); set({ t: Math.round(at) }); },
    end() { grip.classList.remove('held'); },
  });
  // a click on any candle takes the flame there
  plot.addEventListener('click', (e) => {
    if (e.target.closest('[data-grip]')) return;
    const r = plot.getBoundingClientRect();
    if (e.clientY - r.top > G.y0 + 8) return;
    play(false);
    set({ t: Math.round((e.clientX - r.left) / G.step - 0.5) });
  });
});
guard('price', () => {
  $('[data-in="v"]').addEventListener('input', (e) => set({ v: Math.round((V[0] * (V[1] / V[0]) ** (e.target.value / 1000)) / 100) * 100 }));
  $$('[data-v]').forEach((b) => b.addEventListener('click', () => set({ v: +b.dataset.v })));
});
guard('months', () => sized(plot, (w, h) => { build(w, h); draw(); relight(torch); }));
guard('company', () => sized(whole, (w, h) => { C = { w, h }; company(); relight(end); }));
move();
guard('flames', () => {
  lamp(torch, () => flame, draw);
  lamp(end, () => small, company);
});
