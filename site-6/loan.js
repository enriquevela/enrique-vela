// The one curve every sail on the site is cut to: what is still owed on a loan.
// t runs from 0 (signed) to 1 (last payment). Monthly payments, fixed rate.

export const growth = (rate, years) => Math.pow(1 + rate / 12, years * 12);
const flat = (G) => Math.abs(G - 1) < 1e-6;

export const owed = (t, G) => {
  if (t <= 0) return 1;
  if (t >= 1) return 0;
  return flat(G) ? 1 - t : (G - Math.pow(G, t)) / (G - 1);
};

// Area under the curve from 0 to t, as a share of the whole.
export const areaTo = (t, G) => {
  const a = (x) => (flat(G) ? x - (x * x) / 2 : (G * x - (Math.pow(G, x) - 1) / Math.log(G)) / (G - 1));
  return a(t) / a(1);
};

// The part of the payment made at t that pays back the loan. The rest is interest.
export const principal = (t, G) => Math.pow(G, t - 1);

// All the interest, from the first payment to the last, as a share of the loan.
export const interest = (rate, years) => {
  const n = years * 12;
  const r = rate / 12;
  return r ? (n * r) / (1 - Math.pow(1 + r, -n)) - 1 : 0;
};

// The loan drawn as a sail: w wide, h high, with its head at `top`. f says how high the edge is at each moment.
export const outline = (f, w, h, top = 0, n = 120) => [[0, top + h], ...Array.from({ length: n + 1 }, (_, i) => [(i / n) * w, top + h * (1 - f(i / n))])];

export const DEFAULT = { rate: 0.06, years: 30 };
