import {
  DAYS, WEEKS, CLOSED, DEFAULTS, clamp, genDemand, simulate, policyOf, analytic, searchPolicies, future, Phi, sigma,
} from './model.js';
import { C, PAD, money, short, num, timeline, costCurve, bell, policyMap, weekly, futures } from './charts.js';

const $ = (id) => document.getElementById(id);
const pct = (v) => `${v.toFixed(1)}%`;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────── state ───────── */

let state = { ...DEFAULTS };
let sim = null; // the two years being shown
let demand = { key: '', data: null };
let search = null; // every policy, for the current parameters
let before = null; // results before the last policy change made from the map or the answers
let day = 0;
let playing = !calm;
let fast = false;
let follow = false; // timeline: whole two years, or the half year around the playhead
let batch = 0;
let unit = 2; // units in one crate

const WHAT = ['demandType', 'avgDemand', 'variability', 'seasonalAmp', 'seasonalPeriod', 'trendGrowth', 'seed', 'rush'];
const demandKey = (p) => JSON.stringify(WHAT.map((k) => p[k]));
const problemKey = (p) => demandKey(p) + JSON.stringify(['policy', 'lt', 'costS', 'costH', 'costC', 'price', 'penalty', 'closed'].map((k) => p[k]));
const steady = (p) =>
  !((p.demandType === 'seasonal' && p.seasonalAmp > 0) || (p.demandType === 'trend' && p.trendGrowth !== 0) || p.closed !== null || p.rush !== null);

/* ───────── controls ───────── */

const GROUPS = [
  ['Demand', [
    ['avgDemand', 'Average demand', 'units/week', 10, 500, 5],
    ['variability', 'Variability (σ)', 'units/week', 0, 100, 1],
    ['seasonalAmp', 'Seasonal swing', '% of avg', 0, 100, 1, (p) => p.demandType === 'seasonal'],
    ['seasonalPeriod', 'Season length', 'weeks', 4, 104, 1, (p) => p.demandType === 'seasonal'],
    ['trendGrowth', 'Growth', '% a year', -20, 50, 0.5, (p) => p.demandType === 'trend'],
  ]],
  ['Policy', [
    ['q', 'Order quantity (Q)', 'units', 10, 2000, 10, (p) => p.policy === 'sQ'],
    ['rop', 'Reorder point (s)', 'units', 0, 1000, 5, (p) => p.policy === 'sQ'],
    ['r', 'Review period (R)', 'weeks', 1, 12, 1, (p) => p.policy === 'RS'],
    ['sLevel', 'Order up to (S)', 'units', 0, 3000, 10, (p) => p.policy === 'RS'],
    ['lt', 'Lead time (L)', 'weeks', 0, 12, 0.5],
  ]],
  ['Costs', [
    ['costS', 'Ordering cost (K)', '$/order', 10, 1000, 10],
    ['costH', 'Holding cost (h)', '$/unit/wk', 0.1, 10, 0.1],
    ['costC', 'Unit cost (c)', '$/unit', 1, 500, 1],
    ['price', 'Selling price (p)', '$/unit', 1, 1000, 1],
    ['penalty', 'Stockout penalty (π)', '$/unit lost', 0, 50, 0.5],
  ]],
];
const CHOICES = {
  Demand: ['demandType', [['deterministic', 'Constant'], ['seasonal', 'Seasonal'], ['trend', 'Trend'], ['stochastic', 'Random']]],
  Policy: ['policy', [['sQ', 'Continuous (s, Q)'], ['RS', 'Periodic (R, S)']]],
};
const PRESETS = [
  ['toys at Christmas', { avgDemand: 120, variability: 25, seasonalAmp: 85, lt: 6, costS: 300, costH: 0.5, costC: 12, price: 30, penalty: 5, q: 500, rop: 750 }],
  ['fresh bread', { demandType: 'stochastic', avgDemand: 400, variability: 60, lt: 0.5, costS: 20, costH: 3, costC: 1, price: 3, penalty: 1, q: 200, rop: 200 }],
  ['machine parts', { demandType: 'stochastic', avgDemand: 10, variability: 6, lt: 8, costS: 120, costH: 1.5, costC: 200, price: 320, penalty: 50, q: 60, rop: 80 }],
  ['a growing brand', { demandType: 'trend', trendGrowth: 40, avgDemand: 150, variability: 30, lt: 4, costS: 400, costH: 0.6, costC: 15, price: 45, penalty: 10, q: 600, rop: 620 }],
];

const rows = {};
function buildControls() {
  const root = $('controls');
  const narrow = window.matchMedia('(max-width: 960px)').matches;
  GROUPS.forEach(([name, list]) => {
    const box = document.createElement('details');
    box.open = !narrow || name === 'Policy';
    box.innerHTML = `<summary>${name}</summary>`;
    if (CHOICES[name]) {
      const [key, options] = CHOICES[name];
      const c = document.createElement('div');
      c.className = 'choice';
      options.forEach(([v, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.dataset.key = key;
        b.dataset.value = v;
        b.addEventListener('click', () => change({ [key]: v }));
        c.append(b);
      });
      box.append(c);
      if (name === 'Policy') box.insertAdjacentHTML('beforeend', '<p class="hint" id="hint"></p>');
    }
    list.forEach(([key, label, units, min, max, step, when]) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<label for="n-${key}">${label}</label><span><input type="number" id="n-${key}" min="${min}" max="${max}" step="${step}"><em>${units}</em></span><input type="range" min="${min}" max="${max}" step="${step}" aria-label="${label}, ${units}">`;
      const n = row.querySelector('[type=number]');
      const r = row.querySelector('[type=range]');
      const set = (raw) => {
        const v = parseFloat(raw);
        if (!Number.isFinite(v)) return sync();
        change({ [key]: clamp(step >= 1 ? Math.round(v) : v, min, Math.max(max, +r.max)) });
      };
      r.addEventListener('input', () => set(r.value));
      n.addEventListener('change', () => set(n.value));
      rows[key] = { row, n, r, when, max, step };
      box.append(row);
    });
    root.append(box);
  });
  $('presets').append(
    ...PRESETS.flatMap(([name, p], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.addEventListener('click', () => restart({ ...DEFAULTS, ...p }));
      return [b, i === PRESETS.length - 1 ? '' : i === PRESETS.length - 2 ? ' or ' : ', '];
    })
  );
}

function sync() {
  Object.entries(rows).forEach(([key, { row, n, r, when, max, step }]) => {
    row.hidden = when ? !when(state) : false;
    row.classList.toggle('idle', key === 'variability' && state.demandType === 'deterministic');
    const v = state[key];
    r.max = Math.max(max, v); // the optimum may live beyond the slider
    r.value = v;
    n.max = r.max;
    if (document.activeElement !== n || +n.value !== v) n.value = step < 0.5 ? v.toFixed(2) : v;
    r.style.setProperty('--p', `${(100 * (v - r.min)) / (r.max - r.min)}%`);
  });
  document.querySelectorAll('.choice button').forEach((b) => b.setAttribute('aria-pressed', String(state[b.dataset.key] === b.dataset.value)));
  $('hint').textContent = state.policy === 'sQ'
    ? 'Order a fixed quantity Q whenever the inventory position falls to s.'
    : 'Every R weeks, order enough to bring the inventory position back to S.';
  $('ev-closed').textContent = state.closed === null ? 'Close the route for 4 weeks' : 'Reopen the route';
  $('ev-closed').classList.toggle('on', state.closed !== null);
  $('ev-rush').textContent = state.rush === null ? 'Double demand for 4 weeks' : 'Back to normal demand';
  $('ev-rush').classList.toggle('on', state.rush !== null);
}

/* ───────── every change goes through here ───────── */

function change(patch, { compare = false } = {}) {
  before = compare ? before || (sim && { ...sim, rec: null }) : null;
  Object.assign(state, patch);
  sync();
  run();
}
function restart(next) {
  state = { ...next };
  day = 0;
  change({});
}

const level = (p) => (p.policy === 'sQ' ? p.rop : p.sLevel);
const span = (p) => (p.policy === 'sQ' ? p.lt : p.r + p.lt); // weeks the stock must cover on its own

function run() {
  const key = demandKey(state);
  if (demand.key !== key) demand = { key, data: genDemand(state, state.seed) };
  sim = simulate(state, policyOf(state), demand.data, true);
  sim.at = sim.rec.list.reduce((m, o) => {
    if (o.at < DAYS) m.set(o.at, (m.get(o.at) || 0) + o.qty);
    return m;
  }, new Map());
  sim.big = Math.max(1, ...sim.rec.list.map((o) => o.qty));
  sim.busy = Math.max(1, ...sim.rec.wDemand);
  const most = Math.max(sim.rec.start, ...sim.rec.inv);
  unit = [1, 2, 5, 10, 20, 50, 100, 200].find((u) => most / u <= 232) || 500;
  moved = true;
  if (!search || search.key !== problemKey(state)) {
    clearTimeout(run.wait);
    run.wait = setTimeout(survey, search ? 70 : 0);
  }
  clearTimeout(run.fan);
  run.fan = setTimeout(cast, 220);
  paint();
}
function survey() {
  search = searchPolicies({ ...state });
  search.key = problemKey(state);
  drawMap();
}

/* ───────── drawing ───────── */

const hidden = { stock: new Set(), demand: new Set(), costs: new Set(), profit: new Set() };
let axis = null; // timeline scale
let moved = true;

function windowOf() {
  if (!follow) return [0, DAYS];
  const a = clamp(day - 60, 0, DAYS - 182);
  return [a, a + 182];
}
function paintTimeline() {
  const p = state;
  const safety = Math.max(0, level(p) - p.avgDemand * span(p));
  axis = timeline($('cv-stock'), sim, p, { level: level(p), safety }, hidden.stock, windowOf());
}
function paint() {
  paintTimeline();
  paintKpis();
  paintTheory();
  paintWeeks();
  if (search && search.key === problemKey(state)) drawMap();
}

const KPIS = [
  ['profit', 'Profit in two years', money, 'profit', short, true],
  ['serviceLevel', 'Cycle service level', pct, 'serviceLevel', (v) => `${v.toFixed(1)} pts`, true],
  ['fillRate', 'Fill rate', pct, 'fillRate', (v) => `${v.toFixed(1)} pts`, true],
  ['avgInventory', 'Average stock, units', num, 'avgInventory', num, null],
  ['orders', 'Orders placed', num, 'orders', num, false],
  ['turns', 'Stock turns a year', (v) => v.toFixed(1), 'turns', (v) => v.toFixed(1), true],
];
function buildKpis() {
  $('kpis').innerHTML = KPIS.map(([k, label]) => `<div><dd id="k-${k}"></dd><dt>${label}</dt><small id="d-${k}"></small></div>`).join('');
  $('risk').innerHTML = [['p5', 'Profit, worst 5%'], ['p50', 'Median profit'], ['p95', 'Profit, best 5%'], ['loss', 'Chance of a loss'], ['f5', 'Fill rate, worst 5%'], ['f50', 'Median fill rate']]
    .map(([k, l]) => `<div><dd id="r-${k}">&nbsp;</dd><dt>${l}</dt></div>`).join('');
}
function paintKpis() {
  KPIS.forEach(([k, , f, , df, good]) => {
    const v = sim[k];
    $(`k-${k}`).textContent = f(v);
    $(`k-${k}`).className = (k === 'profit' && v < 0) || ((k === 'fillRate' || k === 'serviceLevel') && v < 85) ? 'bad' : '';
    const el = $(`d-${k}`);
    const d = before ? v - before[k] : 0;
    el.textContent = Math.abs(d) < 1e-6 || df(Math.abs(d)).match(/^\$?0(\.0)?( pts)?$/) ? '' : `${d > 0 ? '+' : '−'}${df(Math.abs(d))} vs before`;
    el.className = good !== null && d > 0 !== good ? 'worse' : '';
  });
}

let grabCost = null;
let grabBell = null;
const wk = (n) => `${n} week${n === 1 ? '' : 's'}`;
function paintTheory() {
  const p = state;
  const a = analytic(p);
  const sQ = p.policy === 'sQ';
  const q = sQ ? p.q : p.avgDemand * p.r;
  grabCost = costCurve($('cv-cost'), a, q, sQ ? 'Order quantity Q, units' : 'Units per order (demand × R)');
  const extra = grabCost.total(q) / grabCost.min - 1;
  $('tx-much').innerHTML = `Every order costs ${money(p.costS)}, so you want few of them. Every unit on the shelf costs $${p.costH.toFixed(2)} a week, so you want them small. The two pull against each other, and the yearly bill is lowest at Q* = ${num(a.eoq)}${sQ ? '' : `, about ${a.r === 1 ? 'one week' : `${a.r} weeks`} of demand`}. Drag the red dot.`;
  $('vd-much').textContent = extra < 0.01
    ? `Ordering ${num(q)} at a time is as cheap as it gets: ${money(grabCost.total(q))} a year.`
    : `Ordering ${num(q)} at a time costs ${Math.round(extra * 100)}% more than the minimum, ${money(grabCost.total(q) - grabCost.min)} a year.`;

  const mean = p.avgDemand * span(p);
  const sig = sigma(p) * Math.sqrt(span(p));
  const you = level(p);
  const target = sQ ? a.s : a.S;
  grabBell = bell($('cv-bell'), mean, sig, you, target, sQ ? 'Demand while the truck is on its way, units' : 'Demand until the next delivery you control, units');
  const risk = sig > 0 ? 1 - Phi((you - mean) / sig) : you >= mean ? 0 : 1;
  $('tx-when').innerHTML = sQ
    ? `The truck takes ${wk(p.lt)}. Meanwhile customers ask for ${num(mean)} units on average, with a standard deviation of ${num(sig)}. The reorder point has to cover that, and whatever it holds above the average is safety stock. Drag the red line.`
    : `You look every ${wk(p.r)} and the truck takes ${p.lt}. Your stock has to last ${wk(span(p))}: ${num(mean)} units on average, with a standard deviation of ${num(sig)}. Whatever S holds above the average is safety stock. Drag the red line.`;
  const share = risk > 0.995 ? 'in almost every cycle' : risk < 0.005 ? 'almost never' : `in ${Math.round(risk * 100)}% of the cycles`;
  $('vd-when').textContent = `${sQ ? 'Reordering at' : 'Ordering up to'} ${num(you)}, you run out ${share}.${steady(p) ? '' : ' That is for average demand: the peaks are worse.'}`;
}

/* ── the map ── */
let grabMap = null;
const RS = () => state.policy === 'RS';
function patchOf(x, y) {
  return RS() ? { r: x, sLevel: y } : { q: x, rop: y };
}
function drawMap() {
  const L = search;
  const cur = RS() ? [state.r, state.sLevel] : [state.q, state.rop];
  grabMap = policyMap($('cv-map'), L, cur, RS() ? ['Review period R, weeks', 'Order up to S, units'] : ['Order quantity Q, units', 'Reorder point s, units']);
  $('tx-map').innerHTML = `${num(L.count)} policies, each one tried against the same ${L.paths} demand paths. Darker is more profit. Drag across the map and the whole page follows.`;
  $('key-max').textContent = `${short(L.best.v)} in two years`;
  const gap = Math.max(0, L.best.v - L.score(policyOf(state)));
  const fine = gap < Math.abs(L.best.v) * 0.02;
  $('gap').textContent = money(gap);
  $('gap').className = fine ? 'fine' : '';
  $('gap-text').textContent = fine ? 'left on the table in two years. You are at the top.' : 'left on the table in two years, against the best policy on the map.';

  const b = L.best;
  const dl = (list) => `<dl>${list.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const won = b.v - L.textbook;
  $('ans-sim').className = $('ans-book').className = 'ans';
  $('ans-sim').innerHTML = `<h3>What the simulation says</h3>${dl([
    [RS() ? 'Review period R' : 'Order quantity Q', RS() ? wk(b.x) : num(b.x)],
    [RS() ? 'Order up to S' : 'Reorder point s', num(b.y)],
    ['Expected profit', money(b.v)],
    ['Expected fill rate', pct(b.f)],
  ])}<p>${won > 0 ? `${money(won)} better than the textbook on the same demand.` : 'No better than the textbook here.'}</p>`;
  $('ans-sim').append(walk('Walk to the top', patchOf(b.x, b.y)));

  const a = analytic(state);
  const s = state;
  const codeQ = `√(2 × ${a.D.toFixed(0)} × ${a.K} / ${a.hA.toFixed(1)}) = ${a.eoq.toFixed(1)}`;
  const body = a.type === 'sQ'
    ? `${dl([['Order quantity Q*', num(a.q)]])}<code>${codeQ}</code>${dl([['Reorder point s*', num(a.s)]])}<code>P(SO) = ${(a.pSO * 100).toFixed(2)}%, z = ${a.z.toFixed(2)}\n${s.avgDemand} × ${s.lt} + ${a.z.toFixed(2)} × ${sigma(s)} × √${s.lt} = ${a.s}</code>`
    : `${dl([['Review period R*', wk(a.r)]])}<code>${codeQ}\n${a.eoq.toFixed(1)} / ${s.avgDemand} ≈ ${a.r}</code>${dl([['Order up to S*', num(a.S)]])}<code>CR = ${(a.cr * 100).toFixed(1)}%, z = ${a.z.toFixed(2)}\n${s.avgDemand} × (${a.r} + ${s.lt}) + ${a.z.toFixed(2)} × ${sigma(s)} × √${a.r + s.lt} = ${a.S}</code>`;
  $('ans-book').innerHTML = `<h3>What the textbook says</h3>${body}${dl([['Expected yearly cost', money(a.tc)], ['Profit in the simulation', money(L.textbook)]])}<p>${steady(s) ? 'Demand is steady here, so the formulas should land close.' : 'The formulas only see average demand. They miss peaks, trends and surprises.'}</p>`;
  $('ans-book').append(walk('Use the textbook values', a.type === 'sQ' ? { q: a.q, rop: a.s } : { r: a.r, sLevel: a.S }));
}
// moves the policy step by step, so everything else can be seen reacting
let walking = 0;
function walk(label, to) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', () => {
    cancelAnimationFrame(walking);
    const from = Object.fromEntries(Object.keys(to).map((k) => [k, state[k]]));
    before = { ...sim, rec: null };
    const t0 = performance.now();
    const step = (now) => {
      const t = calm ? 1 : Math.min(1, (now - t0) / 1300);
      const e = t * t * (3 - 2 * t);
      change(t === 1 ? to : Object.fromEntries(Object.entries(to).map(([k, v]) => [k, Math.round(from[k] + (v - from[k]) * e)])), { compare: true });
      if (t < 1) walking = requestAnimationFrame(step);
    };
    walking = requestAnimationFrame(step);
  });
  return b;
}

/* ── weekly charts ── */
const SPECS = {
  demand: { cv: 'cv-demand', title: 'Units a week', fmt: num, value: num },
  costs: { cv: 'cv-costs', title: 'Margin and costs, $ a week', fmt: short, value: money },
  profit: { cv: 'cv-profit', title: 'Profit so far', fmt: short, value: money },
};
let weekAxis = null;
function seriesOf(name) {
  const r = sim.rec;
  if (name === 'demand')
    return [
      { key: 'demand', label: 'Demand', data: r.wDemand, color: C.ink },
      { key: 'served', label: 'Served', data: r.wSat, color: C.gold, width: 2 },
      { key: 'lost', label: 'Lost', data: r.wLost, color: C.red, area: 'rgba(115, 15, 23, 0.16)' },
    ];
  if (name === 'costs')
    return [
      { key: 'hold', label: 'Holding', data: r.wHold, color: C.kraft, bar: true },
      { key: 'order', label: 'Ordering', data: r.wOrd, color: C.blue, bar: true },
      { key: 'out', label: 'Stockout penalty', data: r.wLostC, color: C.red, bar: true },
      { key: 'margin', label: 'Gross margin', data: r.wRev.map((v, i) => v - r.wCogs[i]), color: C.ink },
    ];
  return [{ key: 'cum', label: 'Cumulative profit', data: r.wCum, color: C.ink, area: 'rgba(211, 176, 120, 0.3)' }];
}
function paintWeeks() {
  Object.entries(SPECS).forEach(([name, spec]) => {
    spec.series = seriesOf(name);
    weekAxis = weekly($(spec.cv), state, spec, hidden[name], name === 'profit');
  });
}

/* ── legends: click to hide a line, as in any good chart ── */
const swatch = (color, kind) =>
  `<svg width="16" height="9" aria-hidden="true">${kind === 'bar' ? `<rect x="3" width="9" height="9" fill="${color}"/>` : `<path d="M0 4.5h16" stroke="${color}" stroke-width="2" ${kind === 'dash' ? 'stroke-dasharray="4 3"' : ''}/>`}</svg>`;
function legend(id, title, items, set, redraw) {
  const root = $(id);
  root.innerHTML = `<h3>${title}</h3>`;
  items.forEach(([key, label, color, kind]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = key;
    b.setAttribute('aria-pressed', 'true');
    b.innerHTML = `${swatch(color, kind)}<span>${label}</span><output></output>`;
    b.addEventListener('click', () => {
      if (set.has(key)) set.delete(key);
      else set.add(key);
      b.classList.toggle('off', set.has(key));
      b.setAttribute('aria-pressed', String(!set.has(key)));
      redraw();
    });
    root.append(b);
  });
  return root;
}
function buildLegends() {
  const root = legend('lg-stock', 'Stock, units', [
    ['on', 'On hand', C.ink], ['position', 'On hand + on order', C.blue], ['average', 'Average', C.gold, 'dash'],
    ['safety', 'Safety stock', C.muted, 'dash'], ['level', '', C.blue, 'dash'], ['out', 'Days without stock', C.red, 'bar'],
  ], hidden.stock, paintTimeline);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'win';
  b.textContent = 'Zoom to 6 months';
  b.addEventListener('click', () => {
    follow = !follow;
    b.textContent = follow ? 'Show the two years' : 'Zoom to 6 months';
    paintTimeline();
    moved = true;
  });
  root.append(b);
  Object.entries(SPECS).forEach(([name, spec]) =>
    legend(`lg-${name}`, spec.title, seriesOf(name).map((s) => [s.key, s.label, s.color, s.bar ? 'bar' : '']), hidden[name], paintWeeks));
}

/* ── futures ── */
let runs = [];
let quant = null;
let fanSeen = false;
let fanRaf = 0;
function cast(anim) {
  if (!fanSeen) return;
  cancelAnimationFrame(fanRaf);
  runs = Array.from({ length: 500 }, (_, k) => future(state, k + batch * 500));
  const sorted = runs.map((r) => r.profit).sort((a, b) => a - b);
  const fills = runs.map((r) => r.fill).sort((a, b) => a - b);
  const at = (list, x) => list[Math.min(list.length - 1, Math.floor(x * list.length))];
  const mid = Array.from({ length: WEEKS }, (_, w) => at(runs.map((r) => r.path[w]).sort((a, b) => a - b), 0.5));
  quant = { mid, sorted, p5: at(sorted, 0.05), p50: at(sorted, 0.5), p95: at(sorted, 0.95) };
  $('r-p5').textContent = short(quant.p5);
  $('r-p50').textContent = short(quant.p50);
  $('r-p95').textContent = short(quant.p95);
  const loss = (100 * sorted.filter((v) => v < 0).length) / sorted.length;
  $('r-loss').textContent = pct(loss);
  $('r-loss').className = loss > 5 ? 'bad' : '';
  $('r-f5').textContent = pct(at(fills, 0.05));
  $('r-f50').textContent = pct(at(fills, 0.5));
  if (anim !== true || calm) return futures($('cv-fan'), runs, 1, quant);
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / 1500);
    futures($('cv-fan'), runs, t * (2 - t), quant);
    if (t < 1) fanRaf = requestAnimationFrame(step);
  };
  fanRaf = requestAnimationFrame(step);
}

/* ───────── playing the two years ───────── */

let stage = null;
let onScreen = true;
const tag = Object.fromEntries(['supplier', 'road', 'stock', 'shop', 'level'].map((k) => [k, $(`tag-${k}`)]));
const head = document.querySelector('.time .head');
const put = (el, s) => {
  if (el.textContent !== s) el.textContent = s;
};

function now() {
  const r = sim.rec;
  const t = Math.min(DAYS - 1, Math.floor(day));
  const f = day - t;
  const start = (t ? r.inv[t - 1] : r.start) + (sim.at.get(t) || 0);
  const left = start + (r.inv[t] - start) * f;
  const trucks = [];
  let road = 0;
  for (const o of r.list) {
    if (o.t > day) break;
    if (o.at <= day) continue;
    road += o.qty;
    trucks.push({ at: clamp((day - o.t) / Math.max(1, o.due - o.t), 0, 1), load: o.qty / sim.big });
  }
  trucks.sort((a, b) => b.at - a.at);
  const w = Math.min(WEEKS - 1, Math.floor(day / 7));
  const asked = demand.data[t];
  return { t, left, trucks, road, week: w, asked, lost: r.lost[t], share: asked ? r.lost[t] / asked : 0, rate: r.wDemand[w] / sim.busy };
}

function show(dt, moving) {
  const s = now();
  const closed = state.closed !== null && day >= state.closed && day < state.closed + CLOSED;
  put($('clock'), `Week ${s.week + 1}, day ${(s.t % 7) + 1}`);
  put(tag.road.lastChild, closed ? `${num(s.road)} units, stuck` : `${num(s.road)} units, ${s.trucks.length} order${s.trucks.length === 1 ? '' : 's'}`);
  put(tag.stock.lastChild, `${num(s.left)} units`);
  put(tag.shop.lastChild, s.lost > 0 ? `want ${num(s.asked)} today, ${num(s.lost)} lost` : `want ${num(s.asked)} today`);
  put(tag.level, `${state.policy === 'sQ' ? 'Reorder at' : 'Fill up to'} ${num(level(state))}`);
  put($('stage-note'), `One crate is ${unit === 1 ? 'one unit' : `${unit} units`}. Empty red frames are lost sales. Drag to look around.`);
  const lv = document.querySelector('#lg-stock [data-key=level] span');
  if (lv) put(lv, state.policy === 'sQ' ? 'Reorder point' : 'Order up to');
  if (follow) paintTimeline();
  head.style.transform = `translateX(${axis.x(day).toFixed(1)}px)`;
  const busy = stage ? stage.frame(dt, { crates: Math.round(s.left / unit), line: level(state) / unit, trucks: s.trucks, rate: s.rate, lost: s.share, closed, moving, moved }) : false;
  moved = false;
  return busy;
}

let last = 0;
function loop(t) {
  const dt = Math.min(0.1, (t - last) / 1000 || 0.016);
  last = t;
  if (onScreen) {
    if (playing && !scrub) {
      day += dt * (fast ? 14 : 3.4);
      if (day >= DAYS) day = 0;
    }
    show(dt, playing && !scrub);
  }
  requestAnimationFrame(loop);
}

/* ───────── hands ───────── */

let scrub = false;
// with a finger, a sideways drag or a tap moves things and a vertical swipe still scrolls the page
function dragOn(el, fn) {
  let on = false;
  let wait = null;
  const px = (e) => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const begin = (e, at) => {
    on = true;
    wait = null;
    el.setPointerCapture(e.pointerId);
    fn(...at, 'start');
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    if (e.pointerType === 'touch') wait = px(e);
    else {
      begin(e, px(e));
      e.preventDefault();
    }
  });
  el.addEventListener('pointermove', (e) => {
    if (wait && Math.abs(px(e)[0] - wait[0]) > 6) begin(e, wait);
    if (on) fn(...px(e), 'move');
  });
  el.addEventListener('pointerup', (e) => {
    if (wait) begin(e, wait);
    if (on) fn(...px(e), 'end');
    on = false;
  });
  el.addEventListener('pointercancel', (e) => {
    if (on) fn(...px(e), 'end');
    on = false;
    wait = null;
  });
}

function hands() {
  dragOn($('cv-stock'), (x, _, phase) => {
    scrub = phase !== 'end';
    if (phase !== 'end') day = axis.day(x);
    moved = true;
  });
  const setQ = (v) => (RS() ? change({ r: clamp(Math.round(v / state.avgDemand), 1, 12) }) : change({ q: clamp(Math.round(v), 10, 6000) }));
  let scale = null; // the scale stays put while the hand moves
  dragOn($('cv-cost'), (x, _, phase) => {
    if (phase === 'start') scale = grabCost.value;
    if (phase !== 'end') setQ(scale(x));
  });
  dragOn($('cv-bell'), (x, _, phase) => {
    if (phase === 'start') scale = grabBell.value;
    if (phase !== 'end') change({ [RS() ? 'sLevel' : 'rop']: Math.max(0, Math.round(scale(x))) });
  });

  const map = $('cv-map');
  const tip = $('tip');
  dragOn(map, (x, y, phase) => {
    if (!grabMap || phase === 'end') return;
    if (phase === 'start') before = { ...sim, rec: null };
    const c = phase === 'start' ? grabMap.cell(x, y) : grabMap.keep(x, y);
    if (c) change(patchOf(search.xs[c.i], search.ys[c.j]), { compare: true });
  });
  map.addEventListener('pointermove', (e) => {
    const r = map.getBoundingClientRect();
    const c = grabMap && grabMap.cell(e.clientX - r.left, e.clientY - r.top);
    tip.style.display = c ? 'block' : 'none';
    if (!c) return;
    const L = search;
    tip.innerHTML = `${RS() ? 'R' : 'Q'} ${num(L.xs[c.i])}, ${RS() ? 'S' : 's'} ${num(L.ys[c.j])}<br>${money(L.val[c.j][c.i])} profit<br>${pct(L.fill[c.j][c.i])} fill rate`;
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    tip.style.transform = `translate(${x > r.width - 170 ? x - 150 : x + 16}px, ${y > r.height - 90 ? y - 76 : y + 16}px)`;
  });
  map.addEventListener('pointerleave', () => (tip.style.display = 'none'));

  const weeks = $('weeks');
  const wh = $('week-head');
  const outs = (w) =>
    Object.entries(SPECS).forEach(([name, spec]) =>
      spec.series.forEach((s) => put(document.querySelector(`#lg-${name} [data-key=${s.key}] output`), w === null ? '' : spec.value(s.data[w]))));
  weeks.addEventListener('pointermove', (e) => {
    const r = weeks.getBoundingClientRect();
    const w = weekAxis.week(e.clientX - r.left);
    wh.style.visibility = 'visible';
    wh.style.transform = `translateX(${weekAxis.x(w)}px)`;
    outs(w);
  });
  weeks.addEventListener('pointerleave', () => {
    wh.style.visibility = 'hidden';
    outs(null);
  });
  const tl = $('cv-stock');
  tl.addEventListener('pointermove', (e) => {
    const t = Math.floor(axis.day(e.clientX - tl.getBoundingClientRect().left));
    const o = (k, v) => put(document.querySelector(`#lg-stock [data-key=${k}] output`), v);
    o('on', num(sim.rec.inv[t]));
    o('position', num(sim.rec.ip[t]));
    o('average', num(sim.avgInventory));
  });
  tl.addEventListener('pointerleave', () => document.querySelectorAll('#lg-stock output').forEach((o) => put(o, '')));

  const setPlay = (on) => {
    playing = on;
    $('play').textContent = on ? 'Pause' : 'Play';
  };
  setPlay(playing);
  $('play').addEventListener('click', () => setPlay(!playing));
  $('speed').addEventListener('click', () => {
    fast = !fast;
    $('speed').textContent = fast ? 'Slower' : 'Faster';
  });
  const event = (key) => () => change({ [key]: state[key] === null ? Math.min(DAYS - CLOSED, Math.floor(day) + 1) : null });
  $('ev-closed').addEventListener('click', event('closed'));
  $('ev-rush').addEventListener('click', event('rush'));
  $('reseed').addEventListener('click', () => change({ seed: (Math.random() * 2 ** 31) | 0 }));
  $('reset').addEventListener('click', () => restart(DEFAULTS));
  $('futures').addEventListener('click', () => {
    batch++;
    cast(true);
  });
}

/* ───────── start ───────── */

buildControls();
buildKpis();
sync();
run();
buildLegends();
hands();

new IntersectionObserver(([e]) => (onScreen = e.isIntersecting)).observe(document.querySelector('.first'));
new IntersectionObserver(([e], io) => {
  if (!e.isIntersecting) return;
  io.disconnect();
  fanSeen = true;
  cast(true);
}, { threshold: 0.25 }).observe($('cv-fan'));

let width = 0;
new ResizeObserver(() => {
  const w = document.documentElement.clientWidth;
  if (w === width) return;
  width = w;
  moved = true;
  paint();
  if (quant) futures($('cv-fan'), runs, 1, quant);
}).observe(document.body);

import('./scene.js')
  .then((m) => {
    stage = m.createStage($('scene'), tag);
    moved = true;
  })
  .catch(() => document.querySelector('.stage').classList.add('flat')); // no 3D: the charts still tell the story

requestAnimationFrame(loop);
