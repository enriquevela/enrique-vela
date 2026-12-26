// Idealista as a candlestick chart drawn to scale: time across, price up, in millions of euros.
// Each stop leaves the flame on the candle that is open at that moment. The last candle is closed by the reader.

import { calm, clamp, guard, tone } from './stage.js';
import { $, $$, drag, ease, el, lamp, lerp, lit, mover, num, pct, relight, short, sized, stillFlame, yearly } from './cases.js';

/* Everything here comes from the case. */
const APAX = { year: 2015.5, price: 235, e: 235 / 12.5, m: 12.5 }; // 10–15x: drawn at the middle
const EQT = { year: 2020.7, price: 1320, e: 50, m: 1320 / 50 };
const CINVEN = { year: 2024.95, price: 2900, e: 94.1, m: 2900 / 94.1, debt: 415 };
const SOLD = { oakley: 1600, apax: 1470 }; // what EQT's two sales of 2021 valued the company at
const EQUITY = CINVEN.price - CINVEN.debt;
const LEVER = CINVEN.debt / CINVEN.e; // 4.4 times
const MEDIAN = 12.7;
const AGAIN = 5; // the years the next buyer gives itself

const FROM = 2015.4;
const SHOW = [[2025.6, 1900], [2025.6, 1900], [2025.6, 2150], [2030.6, 3900], [2038.3, 9500]]; // last year and highest price in sight
const BODY = 0.4; // a candle is this wide, compared with the time it stands for
const LIMIT = { e: [50, 270], m: [8, 40], years: [3, 8] };

const minus = (t) => t.replace('-', '−');
const part = (k, a, b) => ease(clamp((k - a) / (b - a)));
const plot = $('[data-plot]');
const svg = $('svg', plot);
const grip = $('[data-grip]');
const torch = $('[data-figure="torch"]');
const tabs = $$('.stops [data-go]');
const C = Object.fromEntries(['interest', 'line-night', 'night'].map((k) => [k, tone(`--${k}`)]));

const state = { stop: 4, e: 150, m: CINVEN.m, years: 5 };
const view = { s: calm.matches ? 4 : 0, e: state.e, m: state.m, years: state.years };
let W = 0;
let H = 0;
let G = null; // the scale it was last drawn with
let flame = null;

/* What came from profit and what from the multiple, between two moments. */
const gain = (a, b) => ({ profit: (b.e - a.e) * a.m, multiple: (b.m - a.m) * b.e });
const GAINS = [gain(APAX, EQT), gain(EQT, CINVEN)];

/* What the reader's sale means. */
function deal({ e, m, years }) {
  const price = e * m;
  const moic = (price - CINVEN.debt) / EQUITY;
  const need = (2 * (m - LEVER) + LEVER); // the multiple of today's profit at which the next buyer doubles its money
  return { price, moic, irr: moic > 0 ? yearly(moic, years) : -1, growth: yearly(e / CINVEN.e, years), need: Math.max(0, need * e), then: (exit) => yearly(need / exit, AGAIN), can: m > LEVER + 1 };
}

/* The chart at any moment of the story, stops and what is in between. */
function pose(s) {
  const i = Math.min(3, Math.floor(s));
  const k = s - i;
  const v = { close1: EQT.price, two: 1, close2: EQT.price, high: EQT.price, three: 0, grow: 0, next: 0, oakley: 0, back: 0, on: 1, step: 0 };
  if (i === 0) Object.assign(v, { close1: lerp(APAX.price, EQT.price, part(k, 0, 0.6)), two: part(k, 0.5, 0.75), on: 0, step: part(k, 0.6, 1) });
  if (i === 1) {
    v.high = lerp(EQT.price, SOLD.oakley, part(k, 0, 0.5));
    v.close2 = k < 0.5 ? v.high : lerp(SOLD.oakley, SOLD.apax, part(k, 0.55, 1));
    v.oakley = part(k, 0.35, 0.6);
    v.back = part(k, 0.75, 1);
  }
  if (i === 2) {
    v.close2 = lerp(SOLD.apax, CINVEN.price, part(k, 0, 0.6));
    v.high = Math.max(SOLD.oakley, v.close2);
    v.oakley = v.back = 1 - part(k, 0, 0.25);
    v.three = part(k, 0.5, 0.75);
    v.step = part(k, 0.6, 1);
  }
  if (i === 3) Object.assign(v, { close2: CINVEN.price, high: CINVEN.price, three: 1, on: 2, grow: part(k, 0, 0.7), next: part(k, 0.6, 1) });
  const [a, b] = [SHOW[i], SHOW[i + 1]];
  v.last = lerp(a[0], b[0], ease(k));
  v.top = lerp(a[1], b[1], ease(k));
  return v;
}

function draw() {
  if (!W) return;
  const v = pose(view.s);
  const sale = deal(view);
  const phone = W < 560;
  const font = phone ? 15 : 18;
  const big = phone ? 20 : 29;
  const top = 10;
  const y0 = H - (phone ? 62 : 82);
  const kx = W / (v.last - FROM);
  const closing = CINVEN.price + v.grow * (sale.price - CINVEN.price);
  const h = clamp(BODY * view.years * kx * (phone ? 1.9 : 1.45), phone ? 50 : 74, phone ? 74 : 118); // the flame
  const size = v.grow ? lerp(1, sale.irr <= 0 ? 0 : clamp(0.42 + sale.irr * 3.4, 0.42, 1.3), v.grow) : 1;
  const ky = Math.min((y0 - top) / v.top, v.grow ? (y0 - top - h * size) / closing : Infinity); // nothing leaves by the top, not even the flame
  const X = (year) => (year - FROM) * kx;
  const Y = (price) => y0 - price * ky;
  G = { kx, ky };
  const spans = [[APAX.year, EQT.year], [EQT.year, CINVEN.year], [CINVEN.year, CINVEN.year + view.years], [CINVEN.year + view.years, CINVEN.year + view.years + AGAIN]];
  const candle = spans.map(([a, b]) => ({ x: X((a + b) / 2), w: Math.max(9, BODY * (b - a) * kx) }));

  svg.textContent = '';
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const g = el('g', { 'font-size': font, fill: '#fff' }, svg);
  const layer = (o, set) => el('g', { opacity: o < 1 ? o.toFixed(3) : undefined, ...set }, g);
  const block = (c, from, to, fill, more, into = g) => el('rect', { x: (c.x - c.w / 2).toFixed(1), y: Y(Math.max(from, to)).toFixed(1), width: c.w.toFixed(1), height: Math.max(0, Math.abs(to - from) * ky).toFixed(1), fill, ...more }, into);
  const opening = (c, price, into = g) => el('rect', { x: (c.x - c.w / 2).toFixed(1), y: (Y(price) - 2).toFixed(1), width: c.w.toFixed(1), height: 4, fill: '#fff' }, into);
  const text = (x, y, t, set, into = g) => el('text', { x: x.toFixed(1), y: y.toFixed(1), ...set }, into, t);

  // the floor, and the lines the last candle is measured against
  el('path', { d: `M0 ${y0}H${W}`, stroke: C['line-night'], 'stroke-width': 1 }, g);
  if (v.next) {
    const lines = layer(v.next);
    for (const [name, price] of [['money back', CINVEN.price], ['doubled', 2 * EQUITY + CINVEN.debt], ['tripled', 3 * EQUITY + CINVEN.debt]]) {
      el('path', { d: `M0 ${Y(price).toFixed(1)}H${W}`, stroke: C['line-night'], 'stroke-width': 1, 'stroke-opacity': 0.75 }, lines);
      text(0, Y(price) - 7, name, { 'fill-opacity': 0.8 }, lines);
    }
  }

  // the two candles that are closed: what profit added, and on top of it what the multiple added
  [[candle[0], APAX.price, v.close1, GAINS[0], 1], [candle[1], EQT.price, v.close2, GAINS[1], v.two]].forEach(([c, open, close, { profit }, o], i) => {
    if (!o) return;
    const into = layer(o);
    const all = close - open;
    // while it is still open there is no telling them apart
    const told = i ? view.s >= 2 && view.s < 3 ? part(view.s - 2, 0.05, 0.3) : view.s >= 3 ? 1 : 0 : 1;
    block(c, open, open + (told ? Math.min(all, profit) : all), '#fff', {}, into);
    if (told && all > profit) block(c, open + profit, close, C.interest, {}, into);
    if (all * ky < 4) opening(c, open, into);
    if (i && v.high > close + 1) el('path', { d: `M${c.x} ${Y(close)}V${Y(v.high)}`, stroke: '#fff', 'stroke-width': 3 }, into);
  });

  // what each part is worth, beside the candle that has just closed
  const beside = (c, from, to, value, name, o, fill) => {
    if (o <= 0 || Math.abs(to - from) * ky < font * 2.1) return;
    const into = layer(o, { fill });
    const mid = Y((from + to) / 2);
    text(c.x + c.w / 2 + (phone ? 6 : 12), mid - 2, value, { 'font-weight': 700 }, into);
    text(c.x + c.w / 2 + (phone ? 6 : 12), mid + font * 1.02, name, {}, into);
  };
  const near = (at) => 1 - part(Math.abs(view.s - at), 0.05, 0.3);
  const said = (n) => minus(n < 0 ? `-€${num(-n)}M` : `€${num(n)}M`);
  if (view.s > 0.7 && view.s < 1.4) {
    beside(candle[0], APAX.price, APAX.price + GAINS[0].profit, said(GAINS[0].profit), 'profit', near(1));
    beside(candle[0], APAX.price + GAINS[0].profit, EQT.price, said(GAINS[0].multiple), 'multiple', near(1), C.interest);
  }
  if (view.s > 2.7 && view.s < 3.4) {
    beside(candle[1], EQT.price, EQT.price + GAINS[1].profit, said(GAINS[1].profit), 'profit', near(3));
    beside(candle[1], EQT.price + GAINS[1].profit, CINVEN.price, said(GAINS[1].multiple), 'multiple', near(3), C.interest);
  }

  // the last one
  const [, , c3, c4] = candle;
  const { profit, multiple } = gain(CINVEN, view);
  const dashed = { fill: 'none', stroke: C['line-night'], 'stroke-width': 2, 'stroke-dasharray': '7 6' };
  if (v.three) {
    const into = layer(v.three);
    const grown = CINVEN.price + v.grow * profit;
    if (closing >= CINVEN.price) {
      const white = multiple > 0 ? Math.max(CINVEN.price, Math.min(closing, grown)) : closing;
      block(c3, CINVEN.price, white, '#fff', {}, into);
      block(c3, white, closing, C.interest, {}, into);
    } else block(c3, CINVEN.price, closing, 'none', { stroke: C['line-night'], 'stroke-width': 2 }, into); // it closes lower than it opened
    if (grown > Math.max(closing, CINVEN.price) + 1) block(c3, Math.max(closing, CINVEN.price), grown, 'none', dashed, into); // what a lower multiple took away
    opening(c3, CINVEN.price, into);
    if (!phone && v.next) {
      if (profit > 0) beside(c3, CINVEN.price, Math.min(grown, Math.max(closing, CINVEN.price)), said(profit), 'profit', v.next);
      if (multiple > 0) beside(c3, Math.max(grown, CINVEN.price), closing, said(multiple), 'multiple', v.next, C.interest);
      else if (profit > 0) beside(c3, Math.max(closing, CINVEN.price), grown, said(multiple), 'multiple', v.next, C.interest);
    }
  }

  // and the one after that: how long it has to burn for whoever buys from you
  if (v.next && sale.can) {
    const into = layer(v.next);
    const peak = Y(sale.need);
    const [l, r] = [c4.x - c4.w / 2, c4.x + c4.w / 2];
    const foot = Y(sale.price);
    if (peak > 30) {
      el('path', { d: `M${l} ${foot}V${peak}H${r}V${foot}`, ...dashed }, into);
      text(c4.x, peak - 12, `€${short(sale.need)}`, { 'text-anchor': 'middle', 'font-weight': 700 }, into);
    } else {
      el('path', { d: `M${l} ${foot}V34M${r} ${foot}V34`, ...dashed }, into);
      text(c4.x, 20, `€${short(sale.need)}`, { 'text-anchor': 'middle', 'font-weight': 700 }, into);
    }
    el('path', { d: `M${l} ${foot}H${r}`, stroke: '#fff', 'stroke-width': 4 }, into);
  }

  // who opened each one, when and at what price
  const label = (c, price, lines, o, over = false) => {
    if (o <= 0) return;
    const into = layer(o);
    const x = c.x - c.w / 2;
    const y = over ? Y(price) - 32 - font * 1.18 * (lines.length - 1) - big * 0.1 : (c === candle[0] ? y0 : Y(price)) + big * 0.98; // the first one, under the floor
    lines.forEach((t, i) => {
      const at = y + i * font * 1.18;
      if (i && c !== candle[0] && at > y0 - 5) return; // it would fall on the floor
      text(x, at, t, i ? {} : { 'font-size': big, 'font-weight': 700, 'letter-spacing': '-.02em' }, into);
    });
  };
  const brief = phone && view.s > 3.5;
  label(candle[0], APAX.price, [`€${short(APAX.price)}`, 'Apax, 2015', phone ? '10–15x' : '10–15x EBITDA'], 1);
  label(candle[1], EQT.price, [`€${short(EQT.price)}`, 'EQT, 2020', phone ? '26.4x' : '26.4x EBITDA'], v.two);
  label(c3, CINVEN.price, [`€${short(CINVEN.price)}`, brief ? 'Cinven' : 'Cinven, 2024', phone ? '30.8x' : '30.8x EBITDA'], v.three, v.grow > 0.3 && closing < CINVEN.price - 1);
  if (v.next) label(c4, sale.price, [`€${short(sale.price)}`, `${phone ? 'Next' : 'Next buyer'}, ${Math.floor(CINVEN.year + Math.round(view.years))}`, `${num(view.m, 1)}x`], v.next);
  const side = phone ? -1 : 1; // on a phone there is only room on the left
  const by = candle[1].x + side * (candle[1].w / 2 + 12);
  const anchor = phone ? 'end' : 'start';
  if (v.oakley > 0) text(by, Y(SOLD.oakley) + (phone ? 0 : 3), `Oakley, €${short(SOLD.oakley)}`, { opacity: v.oakley, 'text-anchor': anchor });
  if (v.back > 0) text(by, Y(SOLD.apax) + (phone ? 10 : 9), `Apax, €${short(SOLD.apax)}`, { opacity: v.back, 'text-anchor': anchor });

  // the flame, on the candle that is open
  const on = v.on;
  const x = lerp(candle[on].x, candle[Math.min(2, on + 1)].x, v.step);
  const price = on === 0 ? v.close1 : on === 1 ? v.high : closing;
  const wick = on === 1 && v.high > v.close2 + 1 ? 0 : 2;
  flame = { x, y: Y(price) - wick, h, size, smoke: Y(closing) - Y(CINVEN.price) + 18 };
  if (!lit(torch)) stillFlame(el('g', {}, svg), x, flame.y, h, size);

  // what it means, next to it
  if (v.next) {
    const into = layer(v.next, { 'text-anchor': 'end' });
    const tx = c3.x - Math.max(c3.w / 2, h * 0.24) - (phone ? 6 : 14);
    const ty = Math.max(big, Math.min(flame.y - h * 0.5, Y(CINVEN.price) - font * 1.2 - 14));
    text(tx, ty, sale.moic > 0 ? minus(`${pct(sale.irr)} a year`) : 'all lost', { 'font-size': big, 'font-weight': 700, 'letter-spacing': '-.02em' }, into);
    text(tx, ty + font * 1.2, `${num(Math.max(0, sale.moic), 1)}x in ${Math.round(view.years)} years`, {}, into);
  }
  grip.hidden = view.s < 3.95;
  Object.assign(grip.style, { left: `${x}px`, top: `${flame.y - h * 0.45}px`, height: `${h + 40}px` });
}

/* ---- time ---- */
let leap = 1;
const move = mover((dt) => {
  const speed = leap > 1 ? 1.5 : 0.7;
  view.s += clamp(state.stop - view.s, -speed * dt, speed * dt);
  let still = view.s === state.stop;
  for (const q of ['e', 'm', 'years']) {
    view[q] += (state[q] - view[q]) * (1 - Math.exp(-dt * 15));
    if (Math.abs(view[q] - state[q]) < 0.004) view[q] = state[q];
    else still = false;
  }
  draw();
  if (calm.matches) relight(torch);
  return still;
});

/* ---- words ---- */
const out = (k, t) => { const n = $(`[data-out="${k}"]`); if (n.textContent !== t) n.textContent = t; };
function words() {
  const d = deal(state);
  out('irr', d.moic > 0 ? minus(pct(d.irr)) : 'all lost');
  out('moic', `${num(Math.max(0, d.moic), 1)}x`);
  out('growth', minus(pct(d.growth)));
  out('e', `€${num(state.e)}M`);
  out('m', `${num(state.m, 1)}x`);
  out('years', `${state.years}`);
  out('next', d.can ? `The dashed candle is your buyer’s. To double its money in five years with the same debt, it needs profit to grow ${minus(pct(d.then(state.m)))} a year, or ${pct(d.then(MEDIAN))} if it sells at ${MEDIAN}x, the median.` : '');
  for (const k of ['e', 'm', 'years']) $(`[data-in="${k}"]`).value = state[k];
  $('[data-in="e"]').setAttribute('aria-valuetext', `€${num(state.e)} million`);
  $('[data-in="m"]').setAttribute('aria-valuetext', `${num(state.m, 1)} times`);
  $('[data-in="years"]').setAttribute('aria-valuetext', `${state.years} years`);
  grip.setAttribute('aria-valuenow', Math.round(state.e));
  grip.setAttribute('aria-valuetext', `Sold for €${short(d.price)} after ${state.years} years, ${d.moic > 0 ? minus(pct(d.irr)) : 'all lost'} a year`);
}
function set(change) {
  for (const k in change) state[k] = clamp(change[k], ...LIMIT[k]);
  words();
  move();
}
function go(i, focus) {
  leap = Math.abs(i - view.s);
  state.stop = i;
  $$('[data-stop]').forEach((s) => { s.hidden = +s.dataset.stop !== i; });
  $('[data-cap]').hidden = i !== 4;
  tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
  if (focus) tabs[i].focus();
  move();
}

guard('stops', () => {
  $$('[data-go]').forEach((b) => b.addEventListener('click', () => {
    go(+b.dataset.go);
    // from below the chart on a phone: back to it, to see what happens
    if (!tabs.includes(b) && plot.getBoundingClientRect().top < 0) $('.board').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
  }));
  $('.stops').addEventListener('keydown', (e) => {
    const to = { ArrowRight: state.stop + 1, ArrowLeft: state.stop - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(clamp(to, 0, tabs.length - 1), true);
  });
});
guard('dials', () => $$('[data-in]').forEach((i) => i.addEventListener('input', () => set({ [i.dataset.in]: +i.value }))));
guard('grip', () => {
  let years = 0;
  drag(grip, {
    start() { years = state.years; grip.dataset.by = 'hand'; grip.classList.add('held'); grip.focus({ preventScroll: true }); },
    move(e, dx, dy) {
      years = clamp(years + (2 * dx) / G.kx, ...LIMIT.years);
      set({ e: state.e - dy / G.ky / state.m, years: Math.round(years) });
    },
    end() { grip.classList.remove('held'); },
  });
  grip.addEventListener('blur', () => { delete grip.dataset.by; });
  grip.addEventListener('keydown', (e) => {
    delete grip.dataset.by;
    const by = { ArrowUp: { e: state.e + 3 }, ArrowDown: { e: state.e - 3 }, ArrowRight: { years: state.years + 1 }, ArrowLeft: { years: state.years - 1 } }[e.key];
    if (!by) return;
    e.preventDefault();
    set(by);
  });
});

words();
go(4);
guard('chart', () => sized(plot, (w, h) => { W = w; H = h; draw(); relight(torch); }));
guard('torch', () => lamp(torch, () => flame, draw));
