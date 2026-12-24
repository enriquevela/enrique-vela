/* The scale model: supplier, road, warehouse, belt and shop. It only shows what the simulation says. */
import * as THREE from 'three';

const PAPER = 0xf3eee4;
const WHITE = 0xfbf8f2;
const INK = 0x1b1917;
const BLUE = 0x3d5a74;
const RED = 0x730f17;
const KRAFT = '#d3b078';

const CRATE = 0.5;
const STEP = 0.535;
const NX = 8;
const NZ = 5;
const LAYERS = 6;
export const SLOTS = NX * NZ * LAYERS;
const FLOOR = 0.12;
const ROAD_Z = 0.5;
const ROAD_A = -9.1;
const ROAD_B = -3.55;
const GATE = -4.35;
const BELT_A = 2.95;
const BELT_B = 8.15;
const TRUCK_MAX = 9;
const LOAD = 12;

function crateTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = KRAFT;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(92, 62, 24, 0.75)';
  g.lineWidth = 5;
  g.strokeRect(2, 2, 124, 124);
  g.fillStyle = 'rgba(255, 246, 226, 0.4)';
  g.fillRect(54, 4, 20, 120);
  g.strokeStyle = 'rgba(92, 62, 24, 0.25)';
  g.lineWidth = 2;
  g.strokeRect(54, 4, 20, 120);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createStage(canvas, labels) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 2, 1, 200);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6ddcf, 2.1));
  const sun = new THREE.DirectionalLight(0xfffaf0, 1.7);
  sun.position.set(-7, 15, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  const paper = mat(PAPER);
  const white = mat(WHITE);
  const blue = mat(BLUE);
  const red = mat(RED);
  const dark = mat(0x4a433b);
  const pen = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.42 });

  const add = (geo, m, x, y, z, { edges = true, parent = scene, cast = true } = {}) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = cast;
    o.receiveShadow = true;
    if (edges) o.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), pen));
    parent.add(o);
    return o;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  /* ground: only the shadows, so the model stands on the page itself */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), new THREE.ShadowMaterial({ color: 0x3b2a18, opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  /* road */
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_B - ROAD_A + 1.7, 1.5), new THREE.MeshLambertMaterial({ color: 0xe3ded6 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set((ROAD_A + ROAD_B) / 2 - 0.1, 0.006, ROAD_Z);
  road.receiveShadow = true;
  scene.add(road);
  for (let x = ROAD_A - 0.4; x < ROAD_B + 0.4; x += 0.75) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.045), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, 0.012, ROAD_Z);
    scene.add(dash);
  }

  /* supplier: a small factory with a saw-tooth roof */
  const fx = -11.3;
  add(box(3, 1.5, 2.7), white, fx, 0.75, 0.1);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1, 0), new THREE.Vector2(0, 0.62)]);
    add(new THREE.ExtrudeGeometry(s, { depth: 2.7, bevelEnabled: false }), i === 1 ? blue : white, fx - 1.5 + i, 1.5, -1.25);
  }
  add(new THREE.CylinderGeometry(0.15, 0.2, 2.2, 20), white, fx - 0.95, 2.4, -0.7, { edges: false });
  add(new THREE.CylinderGeometry(0.156, 0.16, 0.22, 20), red, fx - 0.95, 3.2, -0.7, { edges: false });
  add(box(0.06, 0.95, 1.1), dark, fx + 1.5, 0.48, ROAD_Z, { cast: false });
  for (let i = 0; i < 3; i++) add(box(0.6, 0.38, 0.05), blue, fx - 0.95 + i * 0.95, 0.88, 1.46, { cast: false });

  /* warehouse: floor, back wall and a frame, open to the visitor */
  const W = NX * STEP + 0.95;
  const D = NZ * STEP + 0.8;
  const H = LAYERS * STEP + 0.55;
  const wx = 0;
  add(box(W, FLOOR, D), white, wx, FLOOR / 2, 0);
  add(box(W, H, 0.1), paper, wx, H / 2, -D / 2 - 0.05);
  const post = box(0.09, H, 0.09);
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b]) => add(post, dark, wx + (a * W) / 2, H / 2, (b * D) / 2, { edges: false }));
  const beamX = box(W + 0.09, 0.09, 0.09);
  const beamZ = box(0.09, 0.09, D);
  [-1, 1].forEach((b) => add(beamX, dark, wx, H, (b * D) / 2, { edges: false }));
  for (let i = 0; i <= 4; i++) add(beamZ, dark, wx - W / 2 + (i * W) / 4, H, 0, { edges: false });

  /* the reorder line, painted on the back wall and carried around the stock */
  const level = new THREE.Group();
  const lineMat = new THREE.MeshBasicMaterial({ color: BLUE });
  const strip = (w, d, x, z) => {
    const m = new THREE.Mesh(box(w, 0.035, d), lineMat);
    m.position.set(x, 0, z);
    level.add(m);
  };
  strip(W, 0.03, wx, -D / 2 + 0.02);
  strip(0.03, D, wx - W / 2, 0);
  strip(0.03, D, wx + W / 2, 0);
  scene.add(level);

  /* crates in stock */
  const tex = crateTexture();
  const crateMat = new THREE.MeshLambertMaterial({ map: tex });
  const stock = new THREE.InstancedMesh(box(CRATE, CRATE, CRATE), crateMat, SLOTS);
  stock.castShadow = stock.receiveShadow = true;
  stock.frustumCulled = false;
  const home = [];
  const tint = new THREE.Color();
  for (let k = 0; k < SLOTS; k++) {
    const layer = Math.floor(k / (NX * NZ));
    const i = k % (NX * NZ);
    const row = Math.floor(i / NX);
    const col = i % NX;
    const j = Math.sin(k * 12.9898) * 43758.5453;
    const r = j - Math.floor(j);
    home.push([wx + (col - (NX - 1) / 2) * STEP, FLOOR + CRATE / 2 + layer * (CRATE + 0.012), (row - (NZ - 1) / 2) * STEP, (r - 0.5) * 0.07]);
    stock.setColorAt(k, tint.setScalar(0.93 + 0.1 * r));
  }
  scene.add(stock);
  const shown = new Float32Array(SLOTS);

  /* trucks */
  const trucks = Array.from({ length: TRUCK_MAX }, () => {
    const g = new THREE.Group();
    const opt = { parent: g };
    add(box(1.12, 0.07, 0.72), dark, -0.16, 0.26, 0, { ...opt, edges: false });
    add(box(0.38, 0.56, 0.7), blue, 0.62, 0.5, 0, opt);
    add(box(0.02, 0.2, 0.56), white, 0.815, 0.6, 0, { ...opt, edges: false, cast: false });
    const wheel = new THREE.CylinderGeometry(0.13, 0.13, 0.09, 18);
    wheel.rotateX(Math.PI / 2);
    [-0.52, -0.2, 0.62].forEach((x) => [-0.33, 0.33].forEach((z) => add(wheel, dark, x, 0.13, z, { ...opt, edges: false })));
    const load = new THREE.InstancedMesh(box(0.255, 0.255, 0.31), crateMat, LOAD);
    load.castShadow = true;
    const m = new THREE.Matrix4();
    for (let k = 0; k < LOAD; k++) {
      const l = Math.floor(k / 8);
      const i = k % 8;
      m.setPosition(-0.57 + (i % 4) * 0.27 + (l ? 0.135 : 0), 0.43 + l * 0.262, (i < 4 ? -1 : 1) * 0.165);
      load.setMatrixAt(k, m);
    }
    load.frustumCulled = false;
    g.add(load);
    g.position.z = ROAD_Z;
    g.visible = false;
    g.userData.load = load;
    scene.add(g);
    return g;
  });

  /* the gate that closes the route */
  add(box(0.14, 0.75, 0.14), dark, GATE, 0.375, ROAD_Z - 0.95, { edges: false });
  const arm = new THREE.Group();
  arm.position.set(GATE, 0.62, ROAD_Z - 0.95);
  for (let i = 0; i < 6; i++) add(box(0.07, 0.09, 0.33), i % 2 ? white : red, 0, 0, 0.17 + i * 0.33, { edges: false, parent: arm });
  scene.add(arm);

  /* belt */
  const len = BELT_B - BELT_A;
  add(box(len, 0.08, 0.72), dark, (BELT_A + BELT_B) / 2, 0.5, ROAD_Z, { edges: false });
  for (let x = BELT_A + 0.3; x < BELT_B; x += 1.15) [-0.3, 0.3].forEach((z) => add(box(0.06, 0.48, 0.06), dark, x, 0.24, ROAD_Z + z, { edges: false }));
  const MAXP = 16;
  const parcel = box(0.34, 0.34, 0.34);
  const sold = new THREE.InstancedMesh(parcel, crateMat, MAXP);
  sold.castShadow = true;
  sold.frustumCulled = false;
  scene.add(sold);
  const hollowEdges = new THREE.EdgesGeometry(parcel);
  const hollowPen = new THREE.LineBasicMaterial({ color: RED });
  const hollow = Array.from({ length: MAXP }, () => {
    const l = new THREE.LineSegments(hollowEdges, hollowPen);
    l.visible = false;
    scene.add(l);
    return l;
  });
  let parcels = [];
  let gap = 0;

  /* shop */
  const sx = 9.85;
  add(box(3, 1.75, 2.3), white, sx, 0.875, 0.1);
  add(box(3.1, 0.12, 2.4), paper, sx, 1.81, 0.1);
  add(box(0.55, 1.05, 0.05), dark, sx + 0.85, 0.525, 1.27, { cast: false });
  add(box(1.45, 0.72, 0.05), blue, sx - 0.45, 0.78, 1.27, { cast: false });
  add(box(0.05, 0.62, 0.95), dark, sx - 1.5, 0.76, ROAD_Z, { cast: false });
  for (let i = 0; i < 10; i++) {
    const s = add(box(0.3, 0.03, 0.78), i % 2 ? white : red, sx - 1.35 + i * 0.3, 1.43, 1.56, { edges: false });
    s.rotation.x = 0.42;
  }

  /* trees, for scale */
  [[-8.3, -1.7, 1], [-6.6, -2.2, 0.8], [-5.1, -1.6, 1.1], [5, -1.7, 1], [6.8, -2, 0.85], [12.3, 0.6, 1.05], [-13.6, 0.9, 0.9]].forEach(([x, z, s]) => {
    add(new THREE.CylinderGeometry(0.035, 0.045, 0.7 * s, 8), dark, x, 0.35 * s, z, { edges: false });
    add(new THREE.SphereGeometry(0.42 * s, 24, 18), mat(0xb9c0a4), x, 0.98 * s, z, { edges: false });
  });

  /* camera: drag to look around */
  const view = { yaw: 0.36, pitch: 0.44, ty: 0.44, tw: 0.36 };
  let drag = null;
  let dirty = true;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, yaw: view.tw, pitch: view.ty };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    view.tw = Math.max(-0.75, Math.min(0.95, drag.yaw - (e.clientX - drag.x) * 0.004));
    if (e.pointerType === 'mouse') view.ty = Math.max(0.14, Math.min(1.1, drag.pitch + (e.clientY - drag.y) * 0.004));
    dirty = true;
  });
  const drop = () => (drag = null);
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);

  let width = 0;
  let height = 0;
  function place() {
    const small = width < 640;
    const across = small ? 13.4 : 29.6; // how much of the model fits side to side
    const half = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const dist = Math.max(across / 2 / half, small ? 0 : 5.6 / 2 / Math.tan((camera.fov * Math.PI) / 360));
    const cx = small ? 0.1 : 0.15;
    camera.position.set(cx + Math.sin(view.yaw) * Math.cos(view.pitch) * dist, 1.2 + Math.sin(view.pitch) * dist, Math.cos(view.yaw) * Math.cos(view.pitch) * dist);
    camera.lookAt(cx, small ? 1.35 : 0.72, 0);
  }
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w;
    height = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  new ResizeObserver(resize).observe(canvas);

  const anchors = {
    supplier: new THREE.Vector3(fx, 0, 2.1),
    road: new THREE.Vector3((ROAD_A + ROAD_B) / 2, 0, 2.1),
    stock: new THREE.Vector3(wx, 0, D / 2 + 0.55),
    shop: new THREE.Vector3(sx, 0, 2.3),
    level: new THREE.Vector3(wx + W / 2, 0, -D / 2),
  };
  const v = new THREE.Vector3();
  function moveLabels() {
    for (const [k, el] of Object.entries(labels)) {
      if (!el) continue;
      v.copy(anchors[k]);
      if (k === 'level') v.y = level.position.y;
      v.project(camera);
      const x = ((v.x + 1) / 2) * width;
      const y = ((1 - v.y) / 2) * height;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.visibility = x < 30 || x > width - 30 ? 'hidden' : 'visible';
    }
  }

  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  let gateAt = 0;

  /* s = { crates, line, trucks: [{ at, load, held }], rate, lost, closed, moving } */
  function frame(dt, s) {
    resize();
    let busy = false;

    const n = Math.min(SLOTS, s.crates);
    for (let k = 0; k < SLOTS; k++) {
      const want = k < n ? 1 : 0;
      if (shown[k] !== want) {
        const go = dt * (want ? 5.5 : 9);
        shown[k] = want ? Math.min(1, shown[k] + go) : Math.max(0, shown[k] - go);
        busy = true;
      }
      const e = shown[k];
      const h = home[k];
      pos.set(h[0], h[1] + (1 - e) * (1 - e) * 1.1, h[2]);
      const size = e === 0 ? 0 : 0.55 + 0.45 * e;
      m4.compose(pos, q4.setFromAxisAngle(up, h[3]), scl.setScalar(size));
      stock.setMatrixAt(k, m4);
    }
    stock.instanceMatrix.needsUpdate = true;

    const y = FLOOR + Math.min(LAYERS + 0.4, s.line / (NX * NZ)) * (CRATE + 0.012);
    if (Math.abs(level.position.y - y) > 0.002) {
      level.position.y += (y - level.position.y) * Math.min(1, dt * 10);
      busy = true;
    }

    // trucks: the first in line is the closest to the warehouse, the rest keep their distance
    let front = Infinity;
    let used = 0;
    for (const t of s.trucks) {
      let x = ROAD_A + (ROAD_B - ROAD_A) * t.at;
      if (s.closed) x = Math.min(x, GATE - 1.05);
      if (x > front - 1.62) {
        if (!s.closed) continue; // too close to draw: the label still counts it
        x = front - 1.62;
      }
      if (x < ROAD_A - 0.6 || used === TRUCK_MAX) continue;
      const g = trucks[used++];
      g.visible = true;
      g.position.x = x;
      g.userData.load.count = Math.max(1, Math.round(LOAD * t.load));
      front = x;
    }
    for (let k = used; k < TRUCK_MAX; k++) trucks[k].visible = false;

    const gate = s.closed ? 0 : 1;
    if (Math.abs(gateAt - gate) > 0.004) {
      gateAt += (gate - gateAt) * Math.min(1, dt * 7);
      busy = true;
    }
    arm.rotation.x = -gateAt * 1.35;

    if (s.moving) {
      const go = Math.min(dt, 0.05) * 1.7;
      parcels.forEach((p) => (p.x += go));
      parcels = parcels.filter((p) => p.x < BELT_B - 0.1);
      gap -= go;
      if (gap <= 0 && s.rate > 0.02) {
        parcels.push({ x: BELT_A + 0.12, lost: Math.random() < s.lost });
        gap = 0.42 / Math.max(0.12, s.rate);
      }
      busy = true;
    }
    let a = 0;
    hollow.forEach((l) => (l.visible = false));
    parcels.slice(0, MAXP).forEach((p, i) => {
      if (p.lost) {
        hollow[i].visible = true;
        hollow[i].position.set(p.x, 0.72, ROAD_Z);
      } else sold.setMatrixAt(a++, m4.makeTranslation(p.x, 0.72, ROAD_Z));
    });
    sold.count = a;
    sold.instanceMatrix.needsUpdate = true;

    if (Math.abs(view.yaw - view.tw) + Math.abs(view.pitch - view.ty) > 0.0005) {
      const k = Math.min(1, dt * 9);
      view.yaw += (view.tw - view.yaw) * k;
      view.pitch += (view.ty - view.pitch) * k;
      busy = true;
    }
    if (busy || dirty || s.moved) {
      place();
      renderer.render(scene, camera);
      moveLabels();
      dirty = false;
    }
    return busy;
  }
  return { frame, touch: () => (dirty = true) };
}
