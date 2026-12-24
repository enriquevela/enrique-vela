/* Inventory theory and simulation. No page code here, so it can be tested on its own. */

export const DAYS = 728;
export const WEEKS = 104;
export const CLOSED = 28; // days the route stays closed
export const RUSH = 28; // days of double demand
const PATHS = 4; // demand paths every policy faces in the search

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const DEFAULTS = {
  demandType: 'seasonal', avgDemand: 100, variability: 15, seasonalAmp: 40, seasonalPeriod: 52, trendGrowth: 0,
  policy: 'sQ', q: 200, rop: 180, r: 2, sLevel: 450, lt: 2,
  costS: 150, costH: 2, costC: 10, price: 25, penalty: 8,
  seed: 20260101, closed: null, rush: null,
};

/* ── random numbers: same seed, same demand, so changes are comparable ── */
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rng) {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/* ── normal distribution ── */
export const phi = (z) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
export function Phi(z) {
  const t = 1 / (1 + (0.3275911 * Math.abs(z)) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp((-z * z) / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
export function invPhi(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) return -invPhi(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
export const G = (z) => phi(z) - z * (1 - Phi(z)); // expected units short, for one standard deviation

/* ── demand ── */
export function genDemand(p, seed) {
  const rng = mulberry32(seed);
  const out = new Float64Array(DAYS);
  const avg = p.avgDemand / 7;
  const dev = p.variability / Math.sqrt(7);
  const period = p.seasonalPeriod * 7;
  for (let t = 0; t < DAYS; t++) {
    const noise = gauss(rng) * dev; // always drawn, so the paths stay aligned across demand types
    let d;
    if (p.demandType === 'deterministic') d = avg;
    else if (p.demandType === 'seasonal') d = avg * (1 + (p.seasonalAmp / 100) * Math.sin((2 * Math.PI * (t + 1)) / period)) + noise;
    else if (p.demandType === 'trend') d = avg * (1 + ((p.trendGrowth / 100) * (t + 1)) / 364) + noise;
    else d = avg + noise;
    if (p.rush !== null && t >= p.rush && t < p.rush + RUSH) d *= 2;
    out[t] = Math.max(0, Math.round(d));
  }
  return out;
}

/* ── the simulation, day by day ──
   pol = { type: 'sQ', q, s } or { type: 'RS', r (weeks), S }
   Decisions use the inventory position: on hand plus on order. */
export function simulate(p, pol, demand, record) {
  const lead = Math.max(1, Math.round(p.lt * 7));
  const hDay = p.costH / 7;
  let onHand = pol.type === 'sQ' ? pol.s + pol.q : pol.S;
  const pipeQ = [];
  const pipeDay = [];
  let head = 0;
  let onOrder = 0;
  let orders = 0;
  let cycles = 0;
  let clean = 0;
  let short = false;
  let totD = 0;
  let totSat = 0;
  let invSum = 0;
  let profit = 0;
  let cogsTot = 0;
  const R = pol.type === 'RS' ? Math.max(1, Math.round(pol.r)) * 7 : 0;
  const c0 = p.closed ?? -1;
  const c1 = p.closed === null || p.closed === undefined ? -1 : p.closed + CLOSED;
  const due = (t) => {
    const a = t + lead;
    return a >= c0 && a < c1 ? c1 : a; // nothing gets through while the route is closed
  };

  const w = () => new Float64Array(WEEKS);
  const rec = record
    ? {
        inv: new Float64Array(DAYS), ip: new Float64Array(DAYS), lost: new Float64Array(DAYS), start: onHand,
        wDemand: w(), wSat: w(), wLost: w(), wRev: w(), wCogs: w(), wHold: w(), wOrd: w(), wLostC: w(), wCum: w(),
        list: [],
      }
    : null;
  const send = (t, qty) => {
    const a = due(t);
    pipeQ.push(qty);
    pipeDay.push(a);
    onOrder += qty;
    orders++;
    if (rec) rec.list.push({ t, due: t + lead, at: a, qty });
  };

  for (let t = 0; t < DAYS; t++) {
    // 1. arrivals
    while (head < pipeDay.length && pipeDay[head] <= t) {
      onHand += pipeQ[head];
      onOrder -= pipeQ[head];
      head++;
      if (pol.type === 'sQ') {
        cycles++;
        if (!short) clean++;
        short = false;
      }
    }
    // 2. demand
    const d = demand[t];
    let sat = d;
    let lost = 0;
    if (onHand >= d) onHand -= d;
    else {
      sat = onHand;
      lost = d - onHand;
      onHand = 0;
      short = true;
    }
    // 3. review and order
    const before = orders;
    const ip = onHand + onOrder;
    if (pol.type === 'sQ') {
      for (let pos = ip, n = 0; pos <= pol.s && n < 50; n++) {
        send(t, pol.q);
        pos += pol.q;
      }
    } else if (t % R === 0) {
      if (t > 0) {
        cycles++;
        if (!short) clean++;
        short = false;
      }
      if (pol.S - ip > 0) send(t, pol.S - ip);
    }
    const ordCost = (orders - before) * p.costS;
    // 4. money
    const rev = sat * p.price;
    const cogs = sat * p.costC;
    const hold = onHand * hDay;
    const lostC = lost * p.penalty;
    profit += rev - cogs - hold - ordCost - lostC;
    cogsTot += cogs;
    totD += d;
    totSat += sat;
    invSum += onHand;
    if (rec) {
      const k = (t / 7) | 0;
      rec.inv[t] = onHand;
      rec.ip[t] = onHand + onOrder;
      rec.lost[t] = lost;
      rec.wDemand[k] += d;
      rec.wSat[k] += sat;
      rec.wLost[k] += lost;
      rec.wRev[k] += rev;
      rec.wCogs[k] += cogs;
      rec.wHold[k] += hold;
      rec.wOrd[k] += ordCost;
      rec.wLostC[k] += lostC;
      rec.wCum[k] = profit;
    }
  }
  if (cycles === 0) {
    cycles = 1;
    clean = short ? 0 : 1;
  }
  const avgInventory = invSum / DAYS;
  return {
    rec, profit, orders, avgInventory,
    serviceLevel: (100 * clean) / cycles,
    fillRate: totD > 0 ? (100 * totSat) / totD : 100,
    turns: avgInventory > 0 ? cogsTot / 2 / (avgInventory * p.costC) : 0,
  };
}

export const policyOf = (p) => (p.policy === 'sQ' ? { type: 'sQ', q: p.q, s: p.rop } : { type: 'RS', r: p.r, S: p.sLevel });

/* ── the textbook answer ── */
export const sigma = (p) => (p.demandType === 'deterministic' ? 0 : p.variability); // constant demand has no spread

export function analytic(p) {
  const D = p.avgDemand * 52;
  const hA = p.costH * 52;
  const K = p.costS;
  const under = Math.max(0.01, p.price - p.costC + p.penalty); // what a lost unit costs
  const eoq = Math.sqrt((2 * D * K) / hA);
  if (p.policy === 'sQ') {
    const q = Math.max(10, Math.round(eoq));
    const pSO = clamp((hA * q) / (hA * q + under * D), 0.0005, 0.5);
    const z = invPhi(1 - pSO);
    const sig = sigma(p) * Math.sqrt(p.lt);
    const ss = z * sig;
    const s = Math.max(0, Math.round(p.avgDemand * p.lt + ss));
    const tc = (K * D) / q + hA * (q / 2 + Math.max(0, ss)) + under * (D / q) * sig * G(z);
    return { type: 'sQ', q, s, z, pSO, ss, tc, eoq, D, hA, K, under };
  }
  const r = clamp(Math.round(eoq / p.avgDemand), 1, 12);
  const cr = clamp(under / (under + p.costH * r), 0.5, 0.9995);
  const z = invPhi(cr);
  const sig = sigma(p) * Math.sqrt(r + p.lt);
  const ss = z * sig;
  const S = Math.max(0, Math.round(p.avgDemand * (r + p.lt) + ss));
  const tc = (K * 52) / r + hA * ((p.avgDemand * r) / 2 + Math.max(0, ss)) + under * (52 / r) * sig * G(z);
  return { type: 'RS', r, S, z, cr, ss, tc, eoq, D, hA, K, under };
}

/* ── every policy on a grid, each against the same demand paths ── */
function lin(a, b, n, step) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(Math.round((a + ((b - a) * i) / (n - 1)) / step) * step);
  return [...new Set(out)];
}
function axes(p, a) {
  const lead = p.avgDemand * p.lt;
  const sig = p.variability * Math.sqrt(Math.max(p.lt, 0.5));
  let peak = 1;
  if (p.demandType === 'seasonal') peak = 1 + p.seasonalAmp / 100;
  if (p.demandType === 'trend') peak = 1 + (Math.max(0, p.trendGrowth) / 100) * 2;
  if (p.policy === 'sQ') {
    const qMax = clamp(Math.ceil(Math.max(a.eoq * 3.2, p.avgDemand * 4) / 10) * 10, 100, 6000);
    const sMax = clamp(Math.ceil(((lead * peak + 4 * sig + p.avgDemand) * 1.35) / 5) * 5, 60, 6000);
    return { xs: lin(10, qMax, 34, 10), ys: lin(0, sMax, 30, 5) };
  }
  const sMax = clamp(Math.ceil((p.avgDemand * (12 + p.lt) * peak + 4 * sig) / 10) * 10, 100, 9000);
  return { xs: lin(1, 12, 12, 1), ys: lin(0, sMax, 34, 10) };
}
export const pathSeed = (p, i) => p.seed + 7919 * (i + 1);

export function searchPolicies(p) {
  const a = analytic(p);
  const { xs, ys } = axes(p, a);
  const demands = Array.from({ length: PATHS }, (_, i) => genDemand(p, pathSeed(p, i)));
  const pol = (x, y) => (p.policy === 'sQ' ? { type: 'sQ', q: x, s: y } : { type: 'RS', r: x, S: y });
  const val = [];
  const fill = [];
  let best = { v: -Infinity };
  ys.forEach((y, j) => {
    val.push([]);
    fill.push([]);
    xs.forEach((x, i) => {
      let v = 0;
      let f = 0;
      for (const d of demands) {
        const r = simulate(p, pol(x, y), d, false);
        v += r.profit;
        f += r.fillRate;
      }
      v /= PATHS;
      f /= PATHS;
      val[j].push(v);
      fill[j].push(f);
      if (v > best.v) best = { v, f, i, j, x, y };
    });
  });
  const score = (q) => demands.reduce((s, d) => s + simulate(p, q, d, false).profit, 0) / PATHS;
  const textbook = p.policy === 'sQ' ? pol(a.q, a.s) : pol(a.r, a.S);
  return { p, a, xs, ys, val, fill, best, score, textbook: score(textbook), count: xs.length * ys.length, paths: PATHS };
}

/* ── one possible future: weekly cumulative profit, final profit and fill rate ── */
export function future(p, k) {
  const r = simulate(p, policyOf(p), genDemand(p, 1000003 + k * 104729), true);
  return { path: r.rec.wCum, profit: r.profit, fill: r.fillRate };
}
