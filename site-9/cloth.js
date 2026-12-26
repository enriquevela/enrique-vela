// Cloth. A drawing goes in as a texture and comes out as a piece of sail:
// a small wave simulation moves it, and the light falls on it in flat tones, like a screen print.
// If there is no WebGL, or it is lost for good, the same drawing is shown flat.

import { board, clamp, hand, pixels, sheet } from './stage.js';

const VERT = `#version 300 es
in vec2 p;
out vec2 v;
void main() { v = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v;
out vec4 o;
uniform sampler2D uField, uArt;
uniform vec2 uGrid, uView, uCut;
uniform vec3 uLight, uShade, uDeep, uGlow;
uniform vec4 uBox, uCells;
uniform float uTilt, uFoot;

// Smooth (cubic) reading of the coarse height field: 4 fetches.
vec4 field(vec2 uv) {
  vec2 c = clamp(uv, 0.0, 1.0) * (uGrid - 1.0), i = floor(c), f = c - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w2 = (1.0 + 3.0 * f + 3.0 * f * f - 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (i - 0.5 + w1 / g0) / uGrid, b = (i + 1.5 + w3 / g1) / uGrid;
  return g0.y * (g0.x * texture(uField, a) + g1.x * texture(uField, vec2(b.x, a.y)))
       + g1.y * (g0.x * texture(uField, vec2(a.x, b.y)) + g1.x * texture(uField, b));
}
vec2 hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) - 0.5;
}
void main() {
  vec4 h = field(v);
  vec2 q = v - h.x * uView;
  h = field(q);
  q = v - h.x * uView;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) { o = vec4(0.0); return; }
  vec4 art = texture(uArt, vec2(q.x, 1.0 - q.y));
  vec2 slope = h.yz;
  if (uFoot > 0.0) slope *= smoothstep(0.0, uFoot, q.y); // the foot lies flat, so that the page can go on from it

  if (uCells.x > 0.0) {
    // Cut into pieces of exactly the same area: columns by area, rows by share of the height.
    float G = uCells.z, x = clamp((q.x - uBox.x) / uBox.y, 0.0005, 0.9995), y = (q.y - uBox.w) / (uBox.z - uBox.w);
    float P = pow(G, x), H = (G - P) / (G - 1.0);
    float area = (G * x - (P - 1.0) / log(G)) / (G - 1.0), all = (G - (G - 1.0) / log(G)) / (G - 1.0);
    vec2 c = vec2(area / all * uCells.x, clamp(y / H, 0.0, 0.9999) * uCells.y);
    vec2 d = 0.5 - abs(fract(c) - 0.5);
    if (c.x < 0.5) d.x = 1.0; // no cut along the mast
    vec2 px = d / max(vec2(length(vec2(dFdx(c.x), dFdy(c.x))), length(vec2(dFdx(c.y), dFdy(c.y)))), 1e-6);
    float gap = uCells.w * 0.5;
    art *= smoothstep(gap - 0.6, gap + 0.6, min(px.x, px.y));
    slope += hash(floor(c) + 3.0) * uTilt;
  }

  float l = dot(normalize(vec3(-slope, 1.0)), uLight);
  float w = clamp(fwidth(l), 1e-5, 0.02) * 0.8;
  float lit = smoothstep(uCut.x - w, uCut.x + w, l), mid = smoothstep(uCut.y - w, uCut.y + w, l);
  vec3 c = art.a > 0.0 ? art.rgb / art.a : vec3(0.0);
  vec3 tone = mix(uDeep, mix(uShade, vec3(1.0), lit), mid);
  float ink = 1.0 - max(c.r, max(c.g, c.b));
  o = vec4((c * tone + ink * uGlow * lit) * art.a, art.a);
}`;

// How a sail fills, and where it is held: by the mast and by the foot.
export const belly = (x, y) => 0.32 * Math.sin(Math.PI * Math.min(1, x * 0.92)) * Math.sin(Math.PI * Math.min(1, y * 0.86));
export const held = (x, y) => Math.min(1, x * 3.2) * Math.min(1, y * 2.4);

const NAMES = ['uField', 'uArt', 'uGrid', 'uView', 'uCut', 'uLight', 'uShade', 'uDeep', 'uGlow', 'uBox', 'uCells', 'uTilt', 'uFoot'];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/* The loom: one WebGL canvas with everything a cloth needs. There are two or three in all,
   and they go from sail to sail as you move down the page. */
const idle = [];
class Loom {
  constructor() {
    const el = (this.el = document.createElement('canvas'));
    el.setAttribute('aria-hidden', 'true');
    el.width = el.height = 1;
    el.addEventListener('webglcontextlost', () => { this.dead = true; this.lost?.(); });
    const gl = (this.gl = el.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' }));
    if (!gl) throw new Error('no WebGL');
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type);
      if (!s) throw new Error('the WebGL context is lost');
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`shader: ${gl.getProgramInfoLog(p)}`);
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(NAMES.map((k) => [k, gl.getUniformLocation(p, k)]));
    for (const unit of [0, 1]) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }
    gl.uniform1i(this.u.uField, 0);
    gl.uniform1i(this.u.uArt, 1);
    gl.clearColor(0, 0, 0, 0);
  }

  static take() {
    while (idle.length) {
      const l = idle.pop();
      if (!l.dead && !l.gl.isContextLost()) return l;
    }
    return new Loom();
  }

  free() {
    this.lost = null;
    this.el.remove();
    if (this.dead || this.gl.isContextLost()) return;
    this.el.width = this.el.height = 1;
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    if (idle.length < 3) idle.push(this);
    else gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

class Cloth {
  /* pin(x, y): 0 where the cloth is held, 1 where it is free. rest(x, y, t): its shape with no wind.
     x, y run from 0 to 1, y upwards. */
  constructor(o, memo) {
    this.o = {
      grid: [40, 56], pin: (x) => Math.min(1, x * 3), rest: () => 0, wind: 1, speed: 1, stiff: 0.5, damp: 1.5, foot: 0,
      view: [0.05, 0.03], light: [-0.35, 0.45, 0.82], cut: [0.8, 0.66], shade: '#dddddd', deep: '#bbbbbb', glow: [0.07, 0.085, 0.1], ...o,
    };
    [this.nx, this.ny] = this.o.grid;
    const { nx, ny } = this;
    const n = nx * ny;
    this.pin = new Float32Array(n);
    this.base = new Float32Array(n);
    this.out = new Float32Array(n * 4);
    this.hold();
    this.gust = 0;
    this.asp = 1;
    this.belly = 1;
    this.cells = null;
    this.debt = 0;
    // The wind it had when you left is the wind it has when you come back.
    this.memo = memo;
    if (memo.z?.length !== n) Object.assign(memo, { z: new Float32Array(n), vz: new Float32Array(n), t: 0, fresh: true });
    this.z = memo.z;
    this.vz = memo.vz;
    this.t = memo.t;
    if (!this.sane()) this.reset();
  }

  hold() {
    const { nx, ny, pin, o } = this;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) pin[j * nx + i] = o.pin(i / (nx - 1), j / (ny - 1));
  }

  // No number may have run away, not even one: a single one ends up spoiling the whole sail.
  sane() {
    if (!Number.isFinite(this.t)) return false;
    for (const v of this.z) if (!(Math.abs(v) < 6)) return false;
    return true;
  }

  reset() {
    this.z.fill(0);
    this.vz.fill(0);
    this.t = 0;
    this.gust = 0;
    this.memo.fresh = true;
  }

  // Runs the wind for a while, so that the first frame is already a sail.
  settle() {
    if (!this.memo.fresh) return;
    this.memo.fresh = false;
    const h = this.beat();
    for (let i = 0; i < 300; i++) this.tick(h);
    this.memo.t = this.t;
  }

  // The longest step this grid can take without blowing up: it depends on the shape of the box.
  beat() {
    const w = 2 * this.o.stiff * Math.hypot(this.nx - 1, (this.ny - 1) / this.asp);
    return Math.min(1 / 120, 1.1 / w);
  }

  // Always in small equal steps. On a slow machine the wind slows down; it never explodes.
  step(dt) {
    const h = this.beat();
    this.debt = Math.min(this.debt + dt, h * 9);
    while (this.debt >= h) { this.tick(h); this.debt -= h; }
    this.memo.t = this.t;
    if (!this.sane()) { this.reset(); this.settle(); }
  }

  tick(h) {
    const { nx, ny, z, vz, pin, o } = this;
    this.t += h * o.speed;
    const t = this.t;
    const c2 = o.stiff * o.stiff;
    const idx2 = (nx - 1) * (nx - 1);
    const idy2 = ((ny - 1) / this.asp) ** 2;
    const W = o.wind * (1 + this.gust);
    this.gust *= Math.exp(-2.14 * h);
    const slow = 0.55 + 0.45 * Math.sin(0.37 * t);
    const wob = 1.7 * Math.sin(0.6 * t);
    for (let j = 0; j < ny; j++) {
      const y = j / (ny - 1);
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (pin[k] === 0) continue;
        const x = i / (nx - 1);
        const zk = z[k];
        const l = i ? z[k - 1] : zk;
        const r = i < nx - 1 ? z[k + 1] : zk;
        const d = j ? z[k - nx] : zk;
        const u = j < ny - 1 ? z[k + nx] : zk;
        const lap = (l + r - 2 * zk) * idx2 + (d + u - 2 * zk) * idy2;
        const F = W * (1.5 * Math.sin(9 * x + 3.1 * y - 2.4 * t) * slow + 0.9 * Math.sin(15 * x - 5 * y - 3.7 * t + wob) * (0.4 + x));
        vz[k] += h * (c2 * lap - o.damp * vz[k] - 2.2 * zk + F * pin[k]);
      }
    }
    for (let k = 0; k < z.length; k++) if (pin[k] !== 0) z[k] += h * vz[k];
  }

  poke(x, y, force, r = 0.1) {
    const { nx, ny, vz } = this;
    const k = 1 / (r * r);
    for (let j = 0; j < ny; j++) {
      const dy = (j / (ny - 1) - y) * this.asp;
      for (let i = 0; i < nx; i++) {
        const dx = i / (nx - 1) - x;
        const d = (dx * dx + dy * dy) * k;
        if (d < 6) vz[j * nx + i] += force * Math.exp(-d);
      }
    }
  }

  // Puts this cloth on a loom.
  mount(loom) {
    this.loom = loom;
    const { gl, u } = loom;
    const { o } = this;
    const L = Math.hypot(...o.light);
    gl.uniform2f(u.uGrid, this.nx, this.ny);
    gl.uniform2f(u.uView, ...o.view);
    gl.uniform2f(u.uCut, ...o.cut);
    gl.uniform3f(u.uLight, ...o.light.map((x) => x / L));
    gl.uniform3f(u.uShade, ...hex(o.shade));
    gl.uniform3f(u.uDeep, ...hex(o.deep));
    gl.uniform3f(u.uGlow, ...o.glow);
    gl.uniform1f(u.uFoot, o.foot);
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.nx, this.ny, 0, gl.RGBA, gl.FLOAT, null);
  }

  art(source) {
    const { gl } = this.loom;
    gl.activeTexture(gl.TEXTURE1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  draw() {
    const { nx, ny, z, pin, base, out, o, asp, t, belly } = this;
    const { gl, u, el } = this.loom;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      base[k] = z[k] * pin[k] + o.rest(i / (nx - 1), j / (ny - 1), t) * belly;
    }
    const kx = (nx - 1) / 2;
    const ky = (ny - 1) / 2 / asp;
    for (let j = 0; j < ny; j++) {
      const d = j ? -nx : 0;
      const up = j < ny - 1 ? nx : 0;
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const q = k * 4;
        out[q] = base[k];
        out[q + 1] = (base[k + (i < nx - 1 ? 1 : 0)] - base[k - (i ? 1 : 0)]) * kx * (i && i < nx - 1 ? 1 : 2);
        out[q + 2] = (base[k + up] - base[k + d]) * ky * (d && up ? 1 : 2);
      }
    }
    gl.viewport(0, 0, el.width, el.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx, ny, gl.RGBA, gl.FLOAT, out);
    if (this.cells) {
      const { box, cells, tilt } = this.cells;
      gl.uniform4f(u.uBox, box.x0, box.w, box.head, box.foot);
      gl.uniform4f(u.uCells, cells.cols, cells.rows, cells.G, cells.gap);
      gl.uniform1f(u.uTilt, tilt);
    } else gl.uniform4f(u.uCells, 0, 0, 2, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

/* A picture made of cloth.
   art(g, w, h, s): draws the flat sail. flat(g, w, h, s): what has to be added when there is no WebGL to do it. */
export function sail(p, { cloth: o, art, flat, push = 1, reach = 0.12, flip = false, before, full }) {
  const s = { cloth: new Cloth(o, p.memo), scale: 1 };
  let plain = null;
  try {
    s.loom = p.hold(Loom.take());
  } catch (e) {
    console.warn(`"${p.name}" without wind:`, e.message);
    plain = board(p);
  }
  s.plain = !!plain;
  const draw = () => {
    const w = p.box.clientWidth || 1;
    const h = p.box.clientHeight || 1;
    s.scale = pixels();
    s.cloth.asp = h / w;
    if (full) s.cloth.belly = Math.min(1, 0.36 + 0.36 * s.cloth.asp);
    if (plain) {
      plain.fit();
      art(plain.g, w, h, s);
      flat?.(plain.g, w, h, s);
      return;
    }
    s.cloth.settle();
    s.loom.el.width = Math.round(w * s.scale);
    s.loom.el.height = Math.round(h * s.scale);
    const a = sheet(w, h, s.scale);
    art(a.g, w, h, s);
    s.cloth.art(a.c);
    a.free();
  };
  if (!plain) {
    s.loom.lost = () => p.fail(new Error('WebGL context lost'));
    s.cloth.mount(s.loom);
    p.box.append(s.loom.el);
    hand(p, (x, y, f) => s.cloth.poke(flip ? 1 - x : x, y, f * push, reach));
  }
  draw();
  s.redraw = draw;
  s.resize = draw;
  s.frame = (dt, wind = 0) => {
    before?.(dt);
    if (plain) return;
    s.cloth.gust = clamp(s.cloth.gust + wind * 0.9, -3, 3);
    if (dt) s.cloth.step(dt);
    s.cloth.draw();
  };
  return s;
}
