// One drawing behind the whole page of the second brain. The same 1,324 notes change shape as you go down:
// 0 the network on watch, 1 a brain, 2 the horizon with every link, 3 six watches, 4 a current, 5 a sail, tied at random.
// Yellow is only for what gives light, as everywhere else on the site.

import { board, calm, clamp, intact, sheet, tone } from '../stage.js';
import { AREAS, load, size } from '../network.js';
import { DEFAULT, growth, owed } from '../loan.js';
import { trace } from '../lettering.js';

const net = load(new URL('../notes.json', import.meta.url).href);
net.catch(() => {});
export const ready = net;
let notes;
net.then((n) => { notes = n; }, () => {});

const TAU = Math.PI * 2;
const HALF = 0.3; // half the opening of a beam
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const span = (t, a, b) => ease(clamp((t - a) / (b - a)));

/* The brain, in a box of 400 by 320. The lamp is at (200, 124). */
const CEREBRUM = 'M58 194C34 180 22 150 30 122C32 98 48 78 68 68C82 44 112 28 142 30C166 14 204 12 228 24C258 20 290 32 308 52C338 62 360 88 362 116C378 138 376 170 358 188C350 206 326 218 304 214C290 222 274 220 264 214C250 236 218 248 190 242C160 252 124 244 108 224C90 222 70 210 58 194Z';
const CEREBELLUM = 'M272 224C296 230 326 226 346 210C358 226 352 252 330 264C306 276 276 268 264 248C260 238 264 228 272 224Z';
const STEM = 'M222 246C234 262 240 284 240 308M264 250C262 268 262 288 266 306';
const FOLDS = 'M96 208C120 200 134 184 160 180C190 176 204 160 232 158C248 156 258 146 262 132M206 20C200 42 216 58 208 80C200 100 214 118 206 142M240 24C240 44 254 56 246 78C240 98 254 112 248 132M168 24C164 44 178 58 170 80C164 98 176 112 168 134C166 146 172 156 168 166M130 34C132 54 118 64 124 84C130 100 118 114 124 132C128 146 120 158 126 176M88 58C96 74 84 88 90 104C96 120 82 130 88 148C92 162 84 172 90 188M54 86C64 96 58 112 64 124C68 138 56 148 62 164M282 38C276 56 292 68 284 88C278 104 292 116 286 134C284 150 296 160 290 178M318 60C310 78 326 90 318 108C312 124 328 134 320 152C316 168 326 178 320 194M350 98C342 112 354 126 346 142C342 154 350 166 346 178M124 216C146 212 158 222 180 216C204 210 214 198 238 200C250 200 258 206 264 212M150 200C172 200 186 190 208 188C224 186 236 180 246 178M276 236C298 242 324 238 346 226M274 250C296 256 322 252 344 242';
// the lamp: the crystal where the notes are kept, in the tones of the flames
const CRYSTAL = [
  [[[54, 2], [75, 17], [79, 45], [53, 51], [45, 30]], '#ffe2a0'],
  [[[54, 2], [45, 30], [25, 39], [29, 18]], '#ffffff'],
  [[[25, 39], [45, 30], [53, 51], [40, 67], [15, 85], [8, 61]], '#ffc21f'],
  [[[53, 51], [79, 45], [91, 66], [73, 98], [57, 73]], '#ef8a00'],
  [[[40, 67], [53, 51], [57, 73], [73, 98], [44, 91], [15, 85]], '#ffd05c'],
];

function rng(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// What does not depend on the window: a place inside the brain for every note, who is linked to whom, a little chance.
let known = null;
function learn() {
  if (known) return known;
  const N = notes.total;
  const rand = rng(7);
  const g = document.createElement('canvas').getContext('2d');
  const shapes = [new Path2D(CEREBRUM), new Path2D(CEREBELLUM)];
  const pts = [];
  while (pts.length < N) {
    let best = null;
    let far = -1;
    for (let t = 0; t < 4; t++) {
      const x = 20 + rand() * 360;
      const y = 12 + rand() * 260;
      if (Math.hypot(x - 200, y - 124) < 50 || !shapes.some((s) => g.isPointInPath(s, x, y))) continue;
      let d = 1e9;
      for (let k = Math.max(0, pts.length - 260); k < pts.length; k++) d = Math.min(d, (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2);
      if (d > far) { far = d; best = [x, y]; }
    }
    if (best) pts.push(best);
  }
  // each area has its own lobe
  const seeds = [[90, 120], [150, 60], [170, 225], [300, 90], [250, 60], [305, 250]];
  const free = new Set(pts.keys());
  const brain = new Float32Array(N * 2);
  let start = 0;
  notes.n.map((count, a) => { const j = { a, count, start }; start += count; return j; })
    .sort((p, q) => p.count - q.count)
    .forEach(({ a, count, start: s0 }) => {
      const d = (k) => Math.hypot(pts[k][0] - seeds[a][0], pts[k][1] - seeds[a][1]);
      [...free].sort((p, q) => d(p) - d(q)).slice(0, count).sort((p, q) => pts[p][0] - pts[q][0]).forEach((k, i) => {
        free.delete(k);
        brain[2 * (s0 + i)] = pts[k][0];
        brain[2 * (s0 + i) + 1] = pts[k][1];
      });
    });
  const links = Array.from({ length: N }, () => []);
  const touch = notes.n.map(() => 0);
  for (let i = 0; i < notes.links.length; i += 2) {
    const a = notes.links[i];
    const b = notes.links[i + 1];
    links[a].push(b);
    links[b].push(a);
    touch[notes.area[a]]++;
    if (notes.area[a] !== notes.area[b]) touch[notes.area[b]]++;
  }
  const by = rng(21);
  const noise = Float32Array.from({ length: N * 3 }, () => by());
  const cerebrum = new Path2D(CEREBRUM);
  const both = new Path2D(CEREBRUM);
  both.addPath(new Path2D(CEREBELLUM));
  known = { N, brain, links, touch, noise, paths: { cerebrum, cerebellum: new Path2D(CEREBELLUM), both, stem: new Path2D(STEM), folds: new Path2D(FOLDS) }, top: notes.d.indexOf(Math.max(...notes.d)) };
  return known;
}

/* Where everything goes in a given window. */
function layout(W, H, dom) {
  const { N, brain: at, noise } = learn();
  const phone = W < 900; // the same limit as in the style sheet
  const pad = parseFloat(getComputedStyle(dom.screens[0].firstElementChild).paddingLeft) || 20;
  const inner = W - pad * 2;
  const col = W * 0.05;
  const left = phone ? pad : pad + ((inner - col) * 5) / 12 + col;
  const right = W - pad - (phone ? 0 : 20);
  const mid = (left + right) / 2;
  const wide = right - left;
  const inside = (el) => { // where an element is in its own screen, whatever the scroll is doing to it
    let x = 0;
    let y = 0;
    for (let e = el; e && !e.matches('.hold'); e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  const end = dom.words.map((w) => { const q = inside(w); return q.y + q.h; }); // on a phone each drawing takes what the words leave
  const pos = Array.from({ length: 6 }, () => new Float32Array(N * 2));
  const rad = Array.from({ length: 6 }, () => new Float32Array(N));

  // 0: the disc of the first page
  const disc = { x: mid, y: H * 0.5, R: Math.min(wide / 2, H * 0.44) };
  if (phone) {
    const from = inside(dom.hint);
    const room = H - from.y - from.h - 10;
    disc.x = W / 2;
    disc.R = Math.min(W * 0.46, Math.max(room / 2, W * 0.36));
    disc.y = from.y + from.h + 14 + disc.R;
  }
  const r0 = disc.R * 0.955;
  const u0 = Math.min(1.9, r0 / 190);

  // 1: the brain, with room around it for the tools
  const label = 30 + 2.5 * parseFloat(getComputedStyle(dom.tools).fontSize); // an icon and its two lines
  const s1 = Math.max(0.3, Math.min((W * 0.84) / 400, (H - end[1] - 2 * label - 74) / 275));
  const brain = phone
    ? { x: W / 2, y: (end[1] + H) / 2 + 6, s: s1 }
    : { x: mid, y: H * 0.52, s: Math.min((wide - 180) / 400, (H * 0.62) / 320) };
  const lamp = { x: brain.x, y: brain.y - 26 * brain.s };

  // 2: every note on one line, as on a horizon
  const names = dom.areas[0].parentNode.offsetHeight;
  const line = { y: Math.round(phone ? Math.min(H - names - 34, end[2] + W * 0.62) : H * 0.775), x0: pad, x1: W - pad - (phone ? 0 : 14), spans: [] };
  const gap = phone ? 5 : 16;
  const step = (line.x1 - line.x0 - gap * 5) / (N - 1);
  // 3: one coordinator and five teams
  const R = phone ? Math.min(W * 0.088, H * 0.047) : Math.min(wide * 0.1, H * 0.082);
  const rx = phone ? W * 0.3 : Math.min(wide * 0.4, H * 0.46);
  const ry = phone ? Math.min(H * 0.15, W * 0.27) : H * 0.3;
  const hub = phone ? { x: W / 2, y: (end[3] + H + ry * 0.14) / 2 } : { x: mid, y: H * 0.52 };
  const teams = [{ ...hub, r: R * 1.4 }];
  for (const [u, v] of phone ? [[0, -1], [1, -0.5], [1, 0.86], [-1, 0.86], [-1, -0.5]] : [[0, -1], [0.96, -0.3], [0.62, 0.84], [-0.62, 0.84], [-0.96, -0.3]]) teams.push({ x: hub.x + u * rx, y: hub.y + v * ry, r: R, over: u === 0 && v < 0 });
  const per = Math.ceil(N / 6);

  let x = line.x0;
  let from = x;
  for (let i = 0; i < N; i++) {
    const hubness = Math.sqrt(notes.d[i]);
    pos[0][2 * i] = disc.x + notes.x[i] * r0;
    pos[0][2 * i + 1] = disc.y + notes.y[i] * r0;
    rad[0][i] = size(notes.d[i]) * u0;

    pos[1][2 * i] = brain.x + (at[2 * i] - 200) * brain.s;
    pos[1][2 * i + 1] = brain.y + (at[2 * i + 1] - 150) * brain.s;
    rad[1][i] = (phone ? 0.75 : 1.1) * (0.9 + 0.14 * Math.min(12, hubness));

    if (i && notes.area[i] !== notes.area[i - 1]) {
      line.spans.push([from, x - step]);
      x += gap;
      from = x;
    }
    pos[2][2 * i] = x;
    pos[2][2 * i + 1] = line.y;
    rad[2][i] = (phone ? 0.7 : 1) * (0.9 + 0.34 * Math.min(12, hubness));
    x += step;

    const t = Math.min(5, Math.floor(i / per));
    const k = i - t * per;
    const q = teams[t].r * 0.93 * Math.sqrt((k + 0.5) / per);
    pos[3][2 * i] = teams[t].x + q * Math.cos(k * 2.399963);
    pos[3][2 * i + 1] = teams[t].y + q * Math.sin(k * 2.399963);
    rad[3][i] = (teams[t].r / 67) * (phone ? 1.35 : 1.5);
    rad[4][i] = (phone ? 0.7 : 1) * (0.8 + 1.7 * noise[3 * i + 2] ** 3);
  }
  line.spans.push([from, x - step]);
  let far = 1;
  for (let i = 0; i < notes.links.length; i += 2) far = Math.max(far, Math.abs(pos[2][2 * notes.links[i + 1]] - pos[2][2 * notes.links[i]]));
  line.flat = Math.min(phone ? 1.25 : 0.78, (line.y - (phone ? end[2] + 12 : H * 0.3)) / (far / 2));

  // 4: a current that runs through the steps of a job
  const steps = [...dom.steps.children].map(inside);
  const flow = phone
    ? { up: true, at: Math.min(9, pad * 0.45), from: 0, to: H, gates: steps.map((s) => s.y + 11), wide: Math.min(5, pad * 0.24) }
    : { up: false, at: steps[0].y, from: -30, to: W + 30, gates: steps.map((s) => s.x + 7), wide: 13 };

  // 5: a sail made of net
  const S = phone
    ? { x0: pad + 4, w: inner * 0.94, foot: H - 26, h: Math.max(H * 0.2, Math.min(H - end[5] - 48, inner * 0.86)) }
    : { x0: left + wide * 0.06, w: wide * 0.88, foot: 0, h: Math.min(H * 0.74, wide * 0.86) };
  if (!phone) S.foot = H * 0.5 + S.h / 2;
  const cloth = net5(S.w / S.h, N);
  const u5 = Math.min(phone ? 0.8 : 1.35, S.w / 470);
  for (let i = 0; i < N; i++) {
    const [u, v] = cloth.at[i];
    pos[5][2 * i] = S.x0 + u * S.w;
    pos[5][2 * i + 1] = S.foot - v * S.h;
    rad[5][i] = size(notes.d[i]) * u5;
  }

  // the tools, around the brain
  const bx = 200 * brain.s;
  const by = 160 * brain.s;
  const tools = (phone
    ? [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]].map(([u, v]) => ({ x: W / 2 + u * W * 0.31, y: brain.y - 6 * brain.s + v * (137 * brain.s + 30), over: v < 0 }))
    : [[-1, -0.96], [-1.14, 0], [-1, 0.96], [1, -0.96], [1.14, 0], [1, 0.96]].map(([u, v]) => ({ x: brain.x + u * (bx + 36), y: brain.y + v * Math.max(by * 0.9, 118), over: v < 0 })));
  tools.forEach((q) => { q.a = Math.atan2(q.y - lamp.y, q.x - lamp.x); });

  // the notes by area: everything of one colour is painted at once
  const groups = notes.n.map(() => []);
  for (let i = 0; i < N; i++) groups[notes.area[i]].push(i);
  return { W, H, phone, disc, brain, lamp, line, teams, per, flow, tools, S, pos, rad, cloth, groups, noise };
}

// The sail of the last screen, in a box of 1 by 1: a rope all round it, the notes thrown on it at random
// and each one tied to a few of those it fell next to. It only depends on the shape of the sail.
let woven = null;
function net5(shape, N) {
  const key = Math.round(shape * 20);
  if (woven?.key === key) return woven;
  const rand = rng(11);
  const G = growth(DEFAULT.rate, DEFAULT.years);
  const far = (p, q) => Math.hypot((p[0] - q[0]) * shape, p[1] - q[1]);
  const step = Math.sqrt((0.642 * shape) / N);
  // the rope: down the free edge, along the foot and up the mast
  const rope = [];
  const walk = (from, to, f) => {
    let last = f(from);
    rope.push(last);
    for (let i = 1; i < 900; i++) {
      const p = f(lerp(from, to, i / 900));
      if (far(p, last) >= step * 1.15) { rope.push(p); last = p; }
    }
  };
  walk(0, 1, (t) => [t, owed(t, G)]);
  walk(1, 0, (t) => [t, 0]);
  walk(0, 1, (t) => [0, t]);
  const at = rope.map((p) => [...p, 1]);
  const cells = new Map();
  const cell = (p) => `${Math.floor((p[0] * shape) / step / 2)},${Math.floor(p[1] / step / 2)}`;
  const put = (p) => { const k = cell(p); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); };
  const near = (p, reach = 1) => {
    const [cx, cy] = cell(p).split(',').map(Number);
    const all = [];
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) all.push(...(cells.get(`${cx + i},${cy + j}`) || []));
    return all;
  };
  at.forEach(put);
  while (at.length < N) {
    let best = null;
    let room = -1;
    for (let k = 0; k < 4; k++) {
      const p = [rand(), rand(), 0];
      if (p[1] > owed(p[0], G) - 0.012) { k--; continue; }
      const d = near(p).reduce((m, q) => Math.min(m, far(p, q)), 1);
      if (d > room) { room = d; best = p; }
    }
    at.push(best);
    put(best);
  }
  const round = new Map(rope.map((p, i) => [at[i], i]));
  // roughly from the mast outwards, as the current brings them, and otherwise dealt at random: no area ends up in a row
  const turn = new Map(at.map((p) => [p, p[0] + rand() * 0.9]));
  at.sort((p, q) => turn.get(p) - turn.get(q));
  const id = new Map(at.map((p, i) => [p, i]));
  const ties = Array.from({ length: N }, () => new Set());
  const tie = (i, j) => { if (i !== j) { ties[i].add(j); ties[j].add(i); } };
  const loop = [...round.keys()];
  const outer = loop.flatMap((p, i) => [id.get(p), id.get(loop[(i + 1) % loop.length])]);
  at.forEach((p, i) => {
    const close = near(p, 2).filter((q) => q !== p && !(round.has(p) && round.has(q))).sort((q, r) => far(p, q) - far(p, r)).slice(0, 8);
    const n = 1 + (rand() < 0.6) + (rand() < 0.25);
    for (let k = 0; k < n && close.length; k++) tie(i, id.get(close.splice(Math.floor(rand() * close.length), 1)[0]));
  });
  const inner = [];
  ties.forEach((set, i) => set.forEach((j) => { if (j > i) inner.push(i, j); }));
  for (let i = 0; i < outer.length; i += 2) tie(outer[i], outer[i + 1]);
  woven = { key, at, ties: ties.map((set) => [...set]), inner, outer };
  return woven;
}

//             0     1     2     3     4     5
const CLOTH = [1, 0.92, 0.9, 0.95, 0.62, 1]; // how bright the notes are
const REACH = { 0: 18, 1: 14, 5: 20 }; // the screens where the notes answer to the hand, and from how far

export default function brain(p) {
  const { memo, box, signal } = p;
  const $ = (s) => document.querySelector(s);
  const dom = { screens: [...document.querySelectorAll('.scr')], words: [...document.querySelectorAll('.scr .words')], hint: $('[data-hint]'), steps: $('[data-steps]'), tools: $('[data-tools]'), teams: $('[data-teams]'), areas: [...document.querySelectorAll('[data-area]')], now: $('[data-now]') };
  const b = board(p);
  const { g } = b;
  const { N, links, touch, noise, paths, top } = learn();
  const C = Object.fromEntries(['sky', 'notes', 'light', 'line-night', 'sail-night'].map((k) => [k, tone(`--${k}`)]));
  let L = null;
  const cur = new Float32Array(N * 2);
  const rcur = new Float32Array(N);
  memo.angle ??= -2.1;
  memo.flow ??= 0;
  memo.sweep ??= 0.1;
  let t = 0;
  let jam = 0;
  let hand = null; // where the pointer is on the horizon
  let handLeft = 0;
  let shown = null; // what the sheet of one area shows
  const lit = new Map(); // the notes the hand is on or has just left: how far their links have grown, how much light is left
  let note = -1; // the one it is on
  let rest = 0; // seconds until the beam comes back
  let open = 1; // how open the beam is: it closes while the hand is on a note
  const sheets = [];

  const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const fan = (c, x, y, r, a, half) => { c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, a - half, a + half); c.closePath(); };
  const area = () => +(dom.areas.find((x) => x.getAttribute('aria-pressed') === 'true')?.dataset.area ?? -1);

  function place() {
    b.fit();
    sheets.splice(0).forEach((s) => s?.free());
    shown?.free();
    shown = null;
    L = layout(b.w, b.h, dom);
    memo.p ??= goal();
    [...dom.tools.children].forEach((li, i) => { Object.assign(li.style, { left: `${L.tools[i].x}px`, top: `${L.tools[i].y}px` }); li.classList.toggle('over', L.tools[i].over); });
    [...dom.teams.children].forEach((li, i) => { // the name goes under each one, or over it if a line leaves from below
      const k = L.teams[i];
      Object.assign(li.style, { left: `${k.x}px`, top: `${k.over ? k.y - k.r - 9 : k.y + k.r + 9}px` });
      li.classList.toggle('over', k.over === true);
    });
    // the names of the areas go under their own stretch of the horizon, and make room for each other
    dom.areas[0].parentNode.style.top = `${L.line.y + (L.phone ? 16 : 26)}px`;
    if (L.phone) dom.areas.forEach((el) => { el.style.left = ''; });
    else {
      const w = dom.areas.map((el) => el.offsetWidth);
      const c = L.line.spans.map(([a, z]) => (a + z) / 2);
      for (let k = 0; k < 40; k++) for (let i = 1; i < c.length; i++) {
        const miss = (w[i - 1] + w[i]) / 2 + 20 - (c[i] - c[i - 1]);
        if (miss > 0.1) { c[i - 1] -= miss / 2; c[i] += miss / 2; }
      }
      const over = Math.max(0, c[5] + w[5] / 2 - L.line.x1);
      dom.areas.forEach((el, i) => { el.style.left = `${c[i] - (i === 5 ? over : 0)}px`; });
    }
  }

  // Which screen we are at, with decimals while going from one to the next.
  function goal() {
    const y = window.scrollY;
    const tops = dom.screens.map((s) => s.offsetTop);
    for (let i = 0; i < tops.length - 1; i++) if (y < tops[i + 1]) return i + clamp((y - tops[i]) / (tops[i + 1] - tops[i]));
    return tops.length - 1;
  }

  /* The drawings kept aside: what each screen shows under the light. */
  const make = [
    () => { // the notes of the disc and their links, in dark
      const { x, y, R } = L.disc;
      return under(x - R, y - R, 2 * R, 2 * R, 0, 0.42, 0.7 * Math.min(1.5, R / 200));
    },
    () => {
      const { x, y, s } = L.brain;
      return under(x - 180 * s, y - 145 * s, 365 * s, 275 * s, 1, 0.34, 0.6);
    },
    () => { // every link, over the horizon
      const s = sheet(L.W, L.line.y + 2, undefined, p);
      s.x = s.y = 0;
      s.w = L.W;
      s.h = L.line.y + 2;
      s.g.strokeStyle = C.notes;
      s.g.lineWidth = L.phone ? 0.5 : 0.7;
      s.g.globalAlpha = L.phone ? 0.2 : 0.17;
      arcs(s.g, notes.links);
      return s;
    },
    () => {
      const q = L.teams;
      const x0 = Math.min(...q.map((z) => z.x - z.r));
      const y0 = Math.min(...q.map((z) => z.y - z.r));
      return under(x0, y0, Math.max(...q.map((z) => z.x + z.r)) - x0, Math.max(...q.map((z) => z.y + z.r)) - y0, 3, 0.5, 0.6, (i, j) => Math.floor(i / L.per) === Math.floor(j / L.per));
    },
  ];
  function under(x, y, w, h, k, alpha, thin, only) {
    const s = sheet(w, h, undefined, p);
    Object.assign(s, { x, y, w, h, probe: [L.pos[k][2 * top] - x, L.pos[k][2 * top + 1] - y] });
    s.g.translate(-x, -y);
    const q = L.pos[k];
    s.g.strokeStyle = s.g.fillStyle = C.sky;
    s.g.globalAlpha = alpha;
    s.g.lineWidth = thin;
    s.g.beginPath();
    for (let i = 0; i < notes.links.length; i += 2) {
      const a = notes.links[i];
      const z = notes.links[i + 1];
      if (only && !only(a, z)) continue;
      s.g.moveTo(q[2 * a], q[2 * a + 1]);
      s.g.lineTo(q[2 * z], q[2 * z + 1]);
    }
    s.g.stroke();
    s.g.globalAlpha = 1;
    s.g.beginPath();
    for (let i = 0; i < N; i++) { const r = L.rad[k][i]; s.g.moveTo(q[2 * i] + r, q[2 * i + 1]); s.g.arc(q[2 * i], q[2 * i + 1], r, 0, 7); }
    s.g.fill();
    return s;
  }
  function arcs(c, list, only) {
    const q = L.pos[2];
    c.beginPath();
    for (let i = 0; i < list.length; i += 2) {
      if (only && !only(list[i], list[i + 1])) continue;
      const x1 = q[2 * list[i]];
      const x2 = q[2 * list[i + 1]];
      const up = Math.abs(x2 - x1) * 0.6667 * L.line.flat;
      c.moveTo(x1, L.line.y);
      c.bezierCurveTo(x1, L.line.y - up, x2, L.line.y - up, x2, L.line.y);
      if (i % 800 === 798) { c.stroke(); c.beginPath(); }
    }
    c.stroke();
  }
  const kept = (k) => (sheets[k] ??= p.hold(make[k]()));
  const show = (s) => g.drawImage(s.c, s.x, s.y, s.w, s.h);

  // Only the drawings of this screen and the next ones are kept.
  function tidy(at) {
    for (let k = 0; k < make.length; k++) {
      if (sheets[k] && Math.abs(at - k) > 1.6) { sheets[k].free(); sheets[k] = null; }
      if (sheets[k]?.probe && performance.now() > (sheets[k].next || 0)) {
        if (sheets[k].next && !intact(sheets[k], ...sheets[k].probe)) throw new Error('a drawing was lost');
        sheets[k].next = performance.now() + 2000;
      }
    }
    if (at % 1 === 0) for (const k of [at, at + 1, at - 1]) if (make[k] && !sheets[k]) { kept(k); break; }
  }

  // Where note i is on the current, and whether the light has stopped it.
  const held = new Uint8Array(N);
  function current(i, stop, slip) {
    const f = L.flow;
    const u = (i / N + memo.flow) % 1;
    let s = lerp(f.from, f.to, u);
    const lane = noise[3 * i] - 0.5;
    let off = lane * 2 * f.wide + Math.sin(s / 90 + t * 0.9) * f.wide * 0.35;
    held[i] = 0;
    if (jam > 0 && stop !== undefined) {
      if (s > stop - 4) {
        held[i] = 1;
        const k = noise[3 * i + 1] ** 0.7;
        s = lerp(s, stop - 12 - k * (f.up ? 46 : 92), jam);
        off = lerp(off, lane * 2 * (f.up ? 7 : 9 + 27 * k), jam);
      } else if (s > slip) off *= 1 + 0.8 * jam;
    }
    return f.up ? [f.at + off, s] : [s, f.at + off];
  }

  function paint(dt, wind) {
    const { W, H, pos, rad, groups, phone } = L;
    const at = memo.p;
    const i0 = clamp(Math.floor(at), 0, 4);
    const q = clamp(at - i0);
    const into = i0 === 1; // going into the brain
    const zoom = into ? 1 + 5.5 * span(q, 0, 0.9) ** 1.5 : 1;
    const on = (k) => clamp(1 - Math.abs(at - k) * 5);
    const a = pos[i0];
    const z = pos[i0 + 1];
    const wrong = dom.steps.dataset.wrong;
    const stop = wrong === undefined ? undefined : L.flow.gates[+wrong + 1];
    const slip = wrong === undefined ? undefined : L.flow.gates[+wrong];

    // where every note is now
    const belly = i0 === 4 ? q : 0;
    for (let n = 0; n < N; n++) {
      const lag = noise[3 * n] * 0.28;
      const k = into ? span(q, 0.3 + lag * 0.6, 0.82 + lag * 0.6) : span(q, lag, 0.72 + lag);
      let ax = a[2 * n];
      let ay = a[2 * n + 1];
      let bx = z[2 * n];
      let by = z[2 * n + 1];
      if (into) { ax = L.lamp.x + (ax - L.lamp.x) * zoom; ay = L.lamp.y + (ay - L.lamp.y) * zoom; }
      if (i0 === 4) [ax, ay] = current(n, stop, slip);
      if (i0 === 3 && q > 0) [bx, by] = current(n, stop, slip);
      let r = lerp(rad[i0][n], rad[i0 + 1][n], k);
      if (belly) {
        const [sx, sy] = L.cloth.at[n];
        const free = Math.min(1, sx * 2.6) * Math.min(1, sy * 2.2) * belly;
        const puff = calm.matches ? 0 : 0.62 * Math.sin(9 * sx + 3.1 * sy - 1.9 * t) + 0.38 * Math.sin(15 * sx - 5 * sy - 3.1 * t);
        bx += free * puff * (phone ? 3 : 6.5);
        by += free * puff * (phone ? 1 : 2.4);
        r *= 1 + 0.17 * free * puff;
      }
      cur[2 * n] = lerp(ax, bx, k);
      cur[2 * n + 1] = lerp(ay, by, k);
      rcur[n] = r;
    }

    g.fillStyle = C.sky;
    g.fillRect(0, 0, W, H);

    // the brain and its tools
    const body = i0 === 0 ? span(q, 0.45, 1) : into ? 1 - span(q, 0.3, 0.75) : 0;
    const tools = i0 === 0 ? span(q, 0.65, 1) : into ? 1 - span(q, 0, 0.3) : 0;
    dom.tools.style.opacity = tools;
    if (tools) {
      dom.tools.style.transformOrigin = `${L.lamp.x}px ${L.lamp.y}px`;
      dom.tools.style.transform = zoom > 1 ? `scale(${zoom})` : '';
      g.globalAlpha = tools;
      L.tools.forEach((k, i) => {
        // the light goes down the wire when it points at a tool
        const off = Math.abs(Math.atan2(Math.sin(k.a - memo.angle), Math.cos(k.a - memo.angle)));
        const lit = off < HALF + 0.04 && on(1) > 0.5 && open > 0.5;
        dom.tools.children[i].classList.toggle('lit', lit);
        const x = L.lamp.x + (k.x - L.lamp.x) * zoom;
        const y = L.lamp.y + (k.y - L.lamp.y) * zoom;
        const e = 1 - (phone ? 26 : 32) / Math.hypot(x - L.lamp.x, y - L.lamp.y);
        g.strokeStyle = lit ? C.light : C['line-night'];
        g.lineWidth = lit ? 2 : 1;
        g.beginPath();
        g.moveTo(L.lamp.x, L.lamp.y);
        g.lineTo(lerp(L.lamp.x, x, e), lerp(L.lamp.y, y, e));
        g.stroke();
      });
      g.globalAlpha = 1;
    }
    if (body > 0.004) {
      const s = L.brain.s * zoom * (i0 === 0 ? 0.9 + 0.1 * q : 1);
      const put = () => { g.translate(L.lamp.x, L.lamp.y); g.scale(s, s); g.translate(-200, -124); };
      g.save();
      put();
      g.lineCap = g.lineJoin = 'round';
      g.globalAlpha = body;
      g.fillStyle = C['sail-night'];
      g.fill(paths.both);
      g.strokeStyle = C['line-night'];
      g.lineWidth = 1.3 / Math.sqrt(zoom) / Math.max(0.8, L.brain.s);
      g.stroke(paths.cerebrum);
      g.stroke(paths.cerebellum);
      g.stroke(paths.stem);
      g.globalAlpha = body * 0.4;
      g.stroke(paths.folds);
      g.restore();
    }

    // the horizon and the links over it
    const sky = into ? span(q, 0.74, 1) : i0 === 2 ? 1 - span(q, 0, 0.22) : 0;
    const chosen = sky ? area() : -1;
    if (sky > 0.004) {
      g.globalAlpha = sky * (chosen < 0 ? 1 : 0.28);
      show(kept(2));
      g.globalAlpha = 1;
      if (chosen >= 0) {
        if (shown?.area !== chosen) {
          shown?.free();
          shown = p.hold(sheet(W, L.line.y + 2, undefined, p));
          shown.area = chosen;
          shown.g.strokeStyle = C.light;
          shown.g.lineWidth = phone ? 0.5 : 0.7;
          shown.g.globalAlpha = 0.34;
          arcs(shown.g, notes.links, (i, j) => notes.area[i] === chosen || notes.area[j] === chosen);
        }
        g.globalAlpha = sky;
        g.drawImage(shown.c, 0, 0, W, L.line.y + 2);
        g.globalAlpha = 1;
      }
    }

    // the lines of the team
    const team = i0 === 2 ? span(q, 0.65, 1) : i0 === 3 ? 1 - span(q, 0, 0.3) : 0;
    dom.teams.style.opacity = team;
    if (team) {
      const [h] = L.teams;
      g.globalAlpha = team;
      g.strokeStyle = C['line-night'];
      g.lineWidth = 1;
      g.beginPath();
      for (const k of L.teams.slice(1)) {
        const d = Math.hypot(k.x - h.x, k.y - h.y);
        const [ux, uy] = [(k.x - h.x) / d, (k.y - h.y) / d];
        g.moveTo(h.x + ux * h.r, h.y + uy * h.r);
        g.lineTo(k.x - ux * k.r, k.y - uy * k.r);
      }
      g.stroke();
      g.globalAlpha = 1;
    }

    // the light that stops the current
    const guard = clamp(i0 === 3 ? q * 4 - 3 : i0 === 4 ? 1 - q * 4 : 0) * jam;
    if (guard > 0 && stop !== undefined) {
      const [gx, gy] = L.flow.up ? [L.flow.at, stop] : [stop, L.flow.at];
      fan(g, gx, gy, (L.flow.up ? 66 : 122) * guard, L.flow.up ? -Math.PI / 2 : Math.PI, L.flow.up ? 0.13 : 0.36);
      g.fillStyle = C.light;
      g.fill();
    }

    // the threads of the sail, once the notes are in their place
    const net = i0 === 4 ? span(q, 0.82, 1) : 0;
    if (net > 0.004) {
      g.strokeStyle = C.notes;
      for (const [list, alpha, thick] of [[L.cloth.inner, 0.42, 0.7], [L.cloth.outer, 0.95, phone ? 1.1 : 1.5]]) {
        g.globalAlpha = alpha * net;
        g.lineWidth = thick;
        g.beginPath();
        for (let i = 0; i < list.length; i += 2) {
          g.moveTo(cur[2 * list[i]], cur[2 * list[i] + 1]);
          g.lineTo(cur[2 * list[i + 1]], cur[2 * list[i + 1] + 1]);
        }
        g.stroke();
      }
    }

    // the notes
    const base = lerp(CLOTH[i0], CLOTH[i0 + 1], ease(q));
    for (let k = 0; k < 6; k++) {
      g.globalAlpha = base * (chosen >= 0 && chosen !== k ? lerp(1, 0.3, sky) : 1);
      g.fillStyle = chosen === k ? C.light : C.notes;
      g.beginPath();
      for (const n of groups[k]) {
        if (guard > 0 && held[n]) continue;
        const r = rcur[n];
        g.moveTo(cur[2 * n] + r, cur[2 * n + 1]);
        g.arc(cur[2 * n], cur[2 * n + 1], r, 0, 7);
      }
      g.fill();
    }
    if (guard > 0) {
      g.globalAlpha = 1;
      g.fillStyle = C.sky;
      g.beginPath();
      for (let n = 0; n < N; n++) if (held[n]) { g.moveTo(cur[2 * n] + rcur[n], cur[2 * n + 1]); g.arc(cur[2 * n], cur[2 * n + 1], rcur[n], 0, 7); }
      g.fill();
    }
    g.globalAlpha = 1;

    // the lights
    if (on(0)) {
      const { x, y, R } = L.disc;
      g.save();
      fan(g, x, y, R, memo.angle, HALF * on(0) * open);
      g.fillStyle = C.light;
      g.fill();
      g.clip();
      show(kept(0));
      g.restore();
      disc(x, y, Math.max(5, R * 0.016) * on(0) * (0.4 + 0.6 * open), C.light);
    }
    if (body > 0.004) {
      const s = L.brain.s * zoom;
      if (on(1)) {
        g.save();
        g.translate(L.lamp.x, L.lamp.y);
        g.scale(s, s);
        g.translate(-200, -124);
        g.clip(paths.both);
        g.translate(200, 124);
        g.scale(1 / s, 1 / s);
        g.translate(-L.lamp.x, -L.lamp.y);
        fan(g, L.lamp.x, L.lamp.y, 400 * s, memo.angle, HALF * on(1) * open);
        g.fillStyle = C.light;
        g.fill();
        g.clip();
        show(kept(1));
        g.restore();
      }
      const gem = i0 === 0 ? span(q, 0.6, 1) : 1 - span(q, 0.25, 0.6);
      if (gem > 0.004) {
        g.save();
        g.globalAlpha = gem;
        g.translate(L.lamp.x, L.lamp.y);
        g.scale(s * 0.78, s * 0.78);
        g.translate(-51, -54);
        g.lineJoin = 'round';
        for (const [pts, c] of CRYSTAL) {
          g.beginPath();
          trace(g, pts);
          g.fillStyle = g.strokeStyle = c;
          g.lineWidth = 0.8;
          g.fill();
          g.stroke();
        }
        g.restore();
      }
    }
    touched(at);
    if (on(2) && chosen < 0) {
      // the light goes along the horizon, or to where the hand is
      const i = hand === null ? Math.round(memo.sweep * (N - 1)) : hand;
      const reach = hand === null ? 13 : 2;
      g.globalAlpha = on(2) * (hand === null ? 0.62 : 0.85);
      g.strokeStyle = C.light;
      g.lineWidth = phone ? 0.8 : 1;
      const list = [];
      const lit = new Set();
      for (let k = Math.max(0, i - reach); k <= Math.min(N - 1, i + reach); k++) { lit.add(k); for (const j of links[k]) { list.push(k, j); lit.add(j); } }
      arcs(g, list);
      g.globalAlpha = on(2);
      g.fillStyle = C.light;
      g.beginPath();
      for (const k of lit) { const r = rad[2][k] + 0.7; g.moveTo(cur[2 * k] + r, cur[2 * k + 1]); g.arc(cur[2 * k], cur[2 * k + 1], r, 0, 7); }
      g.fill();
      g.globalAlpha = 1;
    }
    if (on(3)) {
      const s = kept(3);
      const [h] = L.teams;
      L.teams.forEach((k, i) => {
        g.save();
        fan(g, k.x, k.y, k.r, memo.angle * (i ? 1 : -1) + i * 1.24, HALF * 1.15 * on(3));
        g.fillStyle = C.light;
        g.fill();
        g.clip();
        show(s);
        g.restore();
        disc(k.x, k.y, (i ? 3 : 4.4) * on(3) * (phone ? 0.8 : 1), C.light);
        if (!i || calm.matches) return;
        // what they tell each other
        const d = Math.hypot(k.x - h.x, k.y - h.y);
        const u = (t * (0.24 + 0.03 * i) + i * 0.37) % 2;
        const v = lerp(h.r + 5, d - k.r - 5, u < 1 ? ease(u) : ease(2 - u)) / d;
        g.globalAlpha = on(3);
        disc(lerp(h.x, k.x, v), lerp(h.y, k.y, v), 2.8, C.light);
        g.globalAlpha = 1;
      });
    }
    // the four gates of the current
    const gates = clamp(i0 === 3 ? q * 4 - 3 : i0 === 4 ? 1 - q * 4 : 0);
    if (gates) {
      L.flow.gates.forEach((s, i) => {
        const [x, y] = L.flow.up ? [L.flow.at, s] : [s, L.flow.at];
        const lit = wrong !== undefined && i === +wrong + 1;
        const off = wrong !== undefined && i > +wrong + 1;
        disc(x, y, (phone ? 5 : 7) * gates * (lit ? 1 + 0.35 * jam : 1), C.sky);
        disc(x, y, (phone ? 4 : 5.5) * gates * (lit ? 1 + 0.45 * jam : 1), lit ? C.light : off ? C['line-night'] : '#fff');
      });
    }
  }

  // What lights up from note n, step by step: what it is linked to and, on the sail, where every note is tied to
  // its neighbours, what those are tied to as well.
  function spread(n, sail) {
    if (!sail) return [links[n].flatMap((j) => [n, j])];
    const seen = new Set([n]);
    const steps = [];
    let edge = [n];
    for (let k = 0; k < 9; k++) {
      const list = [];
      const next = [];
      for (const i of edge) for (const j of L.cloth.ties[i]) if (!seen.has(j)) { seen.add(j); list.push(i, j); next.push(j); }
      steps.push(list);
      edge = next;
    }
    return steps;
  }

  // The note under the hand and everything that lights up with it. The ones it has just left take a moment to go out.
  function touched(at) {
    const k = Math.round(at);
    const here = clamp(1 - Math.abs(at - k) * 5);
    if (!lit.size || !REACH[k] || !here) return;
    const fine = L.phone || k === 5;
    g.strokeStyle = C.light;
    g.lineWidth = L.phone ? 1.1 : k === 5 ? 1.5 : 1.3;
    for (const [n, q] of lit) {
      q.steps ??= spread(n, k === 5);
      const s = q.steps.length;
      q.steps.forEach((list, d) => {
        const e = ease(clamp(q.grown * (1 + (s - 1) * 0.6) - d * 0.6));
        if (!e) return;
        g.globalAlpha = q.left * here * (1 - d / s) ** 0.9;
        g.beginPath();
        for (let i = 0; i < list.length; i += 2) {
          const x = cur[2 * list[i]];
          const y = cur[2 * list[i] + 1];
          g.moveTo(x, y);
          g.lineTo(lerp(x, cur[2 * list[i + 1]], e), lerp(y, cur[2 * list[i + 1] + 1], e));
        }
        g.stroke();
        const swell = span(e, 0.6, 1);
        if (!swell) return;
        g.fillStyle = '#fff';
        g.beginPath();
        for (let i = 1; i < list.length; i += 2) { const j = list[i]; const r = rcur[j] + (s > 1 ? 0.9 : 1.6) * swell; g.moveTo(cur[2 * j] + r, cur[2 * j + 1]); g.arc(cur[2 * j], cur[2 * j + 1], r, 0, 7); }
        g.fill();
      });
      g.globalAlpha = q.left * here;
      disc(cur[2 * n], cur[2 * n + 1], rcur[n] + (fine ? 2.8 : 4), C.light);
    }
    g.globalAlpha = 1;
  }

  function say(text) { if (dom.now && dom.now.textContent !== text) dom.now.textContent = text; }
  function words() {
    if (Math.abs(memo.p - 2) > 0.4) return;
    const a = area();
    if (a >= 0) say(`${AREAS[a]}: ${notes.n[a]} notes and ${touch[a].toLocaleString('en-US')} links.`);
    else say(`${matchMedia('(hover: hover)').matches ? 'Point at' : 'Touch'} the line, or choose an area.`);
  }

  // The hand on the horizon. Among the notes under the finger, the best connected one.
  const o = { passive: true, signal };
  const over = (x, y, touch = 0) => {
    const at = Math.round(memo.p);
    if (REACH[at] && Math.abs(memo.p - at) < 0.03) { // a net: the nearest note, if there is one near enough
      let found = -1;
      let near = (REACH[at] + touch) ** 2;
      for (let i = 0; i < N; i++) { const d = (cur[2 * i] - x) ** 2 + (cur[2 * i + 1] - y) ** 2; if (d < near) { near = d; found = i; } }
      if (found < 0) rest = Math.min(rest, calm.matches ? 0 : 0.45);
      else rest = touch ? 2.6 : 6;
      if (found === note || (found < 0 && !calm.matches)) return;
      note = found;
      if (note >= 0 && !lit.has(note)) lit.set(note, { grown: 0, left: 0 });
      if (calm.matches) p.run('frame', 0, 0);
      return;
    }
    if (Math.abs(memo.p - 2) > 0.3 || y < L.H * 0.3 || y > L.line.y + 24 || x < L.line.x0 - 6 || x > L.line.x1 + 6) { if (handLeft <= 0) hand = null; return; }
    let best = 0;
    for (let i = 1; i < N; i++) if (Math.abs(L.pos[2][2 * i] - x) < Math.abs(L.pos[2][2 * best] - x)) best = i;
    let k = best;
    for (let i = Math.max(0, best - 3); i <= Math.min(N - 1, best + 3); i++) if (notes.d[i] > notes.d[k]) k = i;
    hand = k;
    memo.sweep = k / (N - 1);
    dom.areas.forEach((el) => el.setAttribute('aria-pressed', 'false'));
    if (calm.matches) p.run('frame', 0, 0);
  };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { handLeft = 0; over(e.clientX, e.clientY); } }, o);
  document.documentElement.addEventListener('pointerleave', () => { hand = null; rest = Math.min(rest, 0.3); }, o);
  for (const kind of ['touchstart', 'touchmove']) addEventListener(kind, (e) => { handLeft = 3.5; over(e.touches[0].clientX, e.touches[0].clientY, 12); }, o);
  dom.areas.forEach((el) => el.addEventListener('click', () => { hand = null; handLeft = 0; if (calm.matches) p.run('frame', 0, 0); }, { signal }));
  // another job, or something goes wrong: the steps may have moved
  box.addEventListener('steps', () => { if (L) { L.flow = layout(b.w, b.h, dom).flow; if (calm.matches) p.run('frame', 0, 0); } }, { signal });

  place();
  return {
    resize: place,
    stop() { // the lists go back to being lists
      for (const el of [dom.tools, dom.teams, dom.areas[0].parentNode]) for (const x of [el, ...el.children]) x.removeAttribute('style');
    },
    frame(dt, wind) {
      t += dt;
      const to = goal();
      if (calm.matches) memo.p = Math.round(to);
      else if (dt) {
        // it follows the page, but never faster than the eye can
        const most = (memo.p > 1 && to > 1 && memo.p < 2 ? 0.66 : 0.88) * Math.max(1, Math.abs(to - memo.p)) * dt;
        memo.p += clamp((to - memo.p) * (1 - Math.exp(-dt * 5)), -most, most);
        if (Math.abs(to - memo.p) < 0.0008) memo.p = to;
      }
      if (note >= 0 && !calm.matches && ((rest -= dt) <= 0 || Math.abs(memo.p - Math.round(memo.p)) > 0.1)) note = -1;
      for (const [n, k] of lit) {
        if (calm.matches) { k.grown = k.left = 1; if (n !== note) lit.delete(n); continue; }
        k.grown = Math.min(1, k.grown + dt * (k.steps?.length > 1 ? 1.05 : 4));
        k.left = n === note ? Math.min(1, k.left + dt * 10) : k.left - dt * 1.7;
        if (k.left <= 0) lit.delete(n);
      }
      open = lerp(open, note < 0 ? 1 : 0, calm.matches ? 1 : 1 - Math.exp(-dt * 8));
      memo.angle = (memo.angle + dt * 0.36 * open) % (TAU * 60);
      if (handLeft > 0 && (handLeft -= dt) <= 0) hand = null;
      if (Math.abs(memo.p - 2) < 0.2) memo.sweep = (memo.sweep + dt / 26) % 1;
      if (memo.p === 4) memo.flow = (memo.flow + dt / 46) % 1; // it only runs while you look at it
      const want = dom.steps.dataset.wrong === undefined ? 0 : 1;
      jam = calm.matches ? want : clamp(jam + Math.sign(want - jam) * dt * 1.5);
      if (Math.abs(want - jam) < 0.02) jam = want;
      tidy(memo.p);
      paint(dt, wind);
      words();
    },
  };
}
