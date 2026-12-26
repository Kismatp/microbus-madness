// The city: road, footpaths, buildings, wires, flags, hills. Built once, in chunks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LENGTH, HALF, PATH, STOPS, STOP_HALF, centre, height, heading, pitch, rng } from './route.js';
import { Paint, matte, drawing, lettering } from './paint.js';
import { personPaint } from './models.js';

const START = -70;
const END = LENGTH + 330;
const CHUNK = 60;
const FRONT = HALF + PATH + 0.1; // where the buildings begin

/** Places local axes (x right, z towards you) at a point on the route, turned to follow it. */
export function place(target, s, d, y = 0, turn = 0) {
  target.position.set(centre(s) + d, height(s) + y, -s);
  target.rotation.set(0, heading(s) + turn, 0);
  return target;
}
const dummy = new THREE.Object3D();
const matrixAt = (s, d, y = 0, turn = 0) => { place(dummy, s, d, y, turn).updateMatrix(); return dummy.matrix.clone(); };

const SIGNS = [
  ['मोमो पसल', '#b3261e', '#fff'], ['किराना पसल', '#f2c14e', '#7a1f14'], ['फोटोकपी', '#f1ede2', '#1f4e8c'], ['चिया पसल', '#1f6b45', '#ffe9a8'],
  ['औषधि पसल', '#f1ede2', '#1f7a3a'], ['मोबाइल सेन्टर', '#1f4e8c', '#fff'], ['हेयर कटिङ', '#c2426b', '#fff'], ['फेन्सी स्टोर', '#6b2f7a', '#ffd9ef'],
  ['सुनचाँदी पसल', '#7a1f14', '#ffd54a'], ['पुस्तक पसल', '#123f63', '#ffd54a'], ['तरकारी पसल', '#2f8f4e', '#fff'], ['मिठाई पसल', '#e2571e', '#fff'],
  ['जुत्ता पसल', '#2b2a2b', '#f2c14e'], ['हार्डवेयर', '#d8a21c', '#2b2a2b'], ['टेलर्स', '#f1ede2', '#b3261e'], ['खाजा घर', '#0f7277', '#fff'],
];

function noiseRoad() {
  const r = rng(11);
  return drawing(1024, 2048, (c, w, h) => { // 14 m wide, 28 m long
    c.fillStyle = '#5b585a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { // stains and worn patches
      const x = r.range(0, w), y = r.range(0, h), a = r.range(20, 150);
      for (const dy of [-h, 0, h]) {
        const g = c.createRadialGradient(x, y + dy, 0, x, y + dy, a);
        const tone = r.next() < 0.5 ? '40,38,40' : '130,122,112';
        g.addColorStop(0, `rgba(${tone},.09)`); g.addColorStop(1, `rgba(${tone},0)`);
        c.fillStyle = g; c.fillRect(x - a, y + dy - a, a * 2, a * 2);
      }
    }
    for (let i = 0; i < 26000; i++) { c.fillStyle = r.next() < 0.5 ? 'rgba(20,18,20,.2)' : 'rgba(215,208,196,.16)'; c.fillRect(r.range(0, w), r.range(0, h), r.range(1, 3), r.range(1, 3)); }
    for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(38,36,39,.2)'; c.fillRect(r.range(60, w - 260), r.range(40, h - 320), r.range(90, 220), r.range(90, 280)); }
    c.strokeStyle = 'rgba(28,26,28,.55)'; c.lineWidth = 2.5;
    for (let i = 0; i < 14; i++) { let x = r.range(0, w), y = r.range(100, h - 300); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 7; k++) c.lineTo(x += r.range(-26, 26), y += r.range(8, 34)); c.stroke(); }
    for (const side of [0, 1]) { // dust along the edges
      const g = c.createLinearGradient(side ? w : 0, 0, side ? w - 130 : 130, 0);
      g.addColorStop(0, 'rgba(176,156,124,.75)'); g.addColorStop(1, 'rgba(176,156,124,0)');
      c.fillStyle = g; c.fillRect(side ? w - 130 : 0, 0, 130, h);
    }
    c.fillStyle = 'rgba(240,234,220,.86)';
    for (let i = 0; i < 4; i++) c.fillRect(w / 2 - 5, i * 512 + 100, 11, 280);
  });
}

function strip(from, to, d0, d1, y, uv) {
  const n = Math.ceil((to - from) / 3);
  const pos = [], nor = [], tex = [], index = [];
  for (let i = 0; i <= n; i++) {
    const s = from + ((to - from) * i) / n;
    for (const d of [d0, d1]) {
      pos.push(centre(s) + d, height(s) + y, -s);
      nor.push(0, 1, 0);
      tex.push((d + HALF) / (HALF * 2), s / (uv || 28));
    }
    if (i) { const a = i * 2; index.push(a - 2, a - 1, a, a - 1, a + 1, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  g.setIndex(index);
  return g;
}

const WALLS = ['#b4523a', '#a8482f', '#c06a4a', '#e6cf9f', '#dba9a0', '#a9cbbd', '#eadfca', '#9fb9cf', '#e3b46a', '#c9c2b4'];

function building(p, r, w, addSign) {
  const floors = Math.floor(r.range(2, 5.4));
  const wall = r.pick(WALLS);
  const brick = WALLS.indexOf(wall) < 3;
  const trim = brick ? '#5a3423' : r.pick(['#f4efe2', '#8a5a3a', '#7b8a8a']);
  const H = 3.4 + (floors - 1) * 3;
  const deep = 9;
  p.box(wall, w, H, deep, 0, H / 2, -deep / 2, { shade: 0.22 });
  // ground floor: shutters and shops
  const doors = Math.max(1, Math.round(w / 3.1));
  const dw = w / doors;
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + dw * (i + 0.5);
    const open = r.next() < 0.6;
    p.box('#6d675f', dw * 0.86, 2.5, 0.12, x, 1.3, 0.01);
    if (open) {
      p.box('#2a201b', dw * 0.76, 2.2, 0.08, x, 1.25, 0.05);
      for (let k = 0; k < 7; k++) p.box(r.pick(['#d9682a', '#e8e0cc', '#c3352b', '#3f8f63', '#e8a72c', '#2f6fa8']), dw * 0.09, r.range(0.18, 0.42), 0.12, x + dw * r.range(-0.32, 0.32), r.pick([0.65, 1.2, 1.75]), 0.09);
      if (r.next() < 0.6) p.box(r.pick(['#8a5a33', '#6d675f']), dw * 0.6, 0.8, 0.6, x, 0.4, 0.45).ball(r.pick(['#d9682a', '#3f8f63', '#c3352b']), 0.3, x - 0.3, 0.86, 0.45, { size: [1.3, 0.55, 0.8] }).ball(r.pick(['#e8a72c', '#7aa83c']), 0.3, x + 0.35, 0.86, 0.45, { size: [1.1, 0.5, 0.8] });
    } else {
      const c = r.pick(['#5f8f94', '#4c7a5a', '#7c8790', '#94694a']);
      p.box(c, dw * 0.76, 2.2, 0.08, x, 1.25, 0.05);
      for (let y = 0.35; y < 2.3; y += 0.28) p.box('#3d4a4e', dw * 0.76, 0.03, 0.03, x, y, 0.1);
    }
    if (r.next() < 0.85) addSign(Math.floor(r.next() * SIGNS.length), Math.min(dw * 0.94, 3.4), x, 3.02, 0.2);
    if (open && r.next() < 0.55) p.box(r.pick(['#c3352b', '#2f6fa8', '#3f8f63', '#e8a72c']), dw * 0.92, 0.05, 1.2, x, 2.52, 0.66, { turn: [0.22, 0, 0] });
  }
  // floors above
  const cols = Math.max(2, Math.round(w / 2.3));
  const balcony = Math.floor(r.range(1, floors + 2));
  for (let f = 1; f < floors; f++) {
    const y = 3.4 + (f - 1) * 3;
    p.box(trim, w + 0.14, 0.16, 0.2, 0, y + 0.02, 0.04);
    for (let i = 0; i < cols; i++) {
      const x = -w / 2 + (w / cols) * (i + 0.5);
      p.box(trim, 1.2, 1.5, 0.12, x, y + 1.55, 0.02);
      p.box(r.next() < 0.14 ? '#d9b36a' : '#33454d', 0.96, 1.26, 0.06, x, y + 1.55, 0.07);
      p.box(trim, 0.07, 1.26, 0.06, x, y + 1.55, 0.1);
      if (brick) p.box(trim, 1.6, 0.12, 0.24, x, y + 0.76, 0.08).box(trim, 1.5, 0.12, 0.2, x, y + 2.36, 0.06);
      else p.box(trim, 1.4, 0.1, 0.4, x, y + 2.42, 0.16);
    }
    if (f === balcony) {
      p.box('#b9b1a2', w * 0.94, 0.14, 1.1, 0, y + 0.08, 0.5).box(trim, w * 0.94, 0.07, 0.07, 0, y + 1.05, 1.0);
      for (let x = -w * 0.46; x <= w * 0.46; x += 0.42) p.box(trim, 0.04, 0.95, 0.04, x, y + 0.56, 1.0);
      if (r.next() < 0.7) for (let k = 0; k < 4; k++) p.box(r.pick(['#c3352b', '#f1ede2', '#2f6fa8', '#e8a72c', '#d1628a']), 0.5, 0.7, 0.03, -w * 0.3 + k * 0.75, y + 0.82, 1.07);
    }
  }
  // the roof: parapet, water tank, unfinished pillars
  p.box(trim, w + 0.1, 0.5, 0.18, 0, H + 0.2, -0.05).box(trim, 0.16, 0.5, deep, -w / 2, H + 0.2, -deep / 2).box(trim, 0.16, 0.5, deep, w / 2, H + 0.2, -deep / 2);
  if (r.next() < 0.75) {
    const x = r.range(-w * 0.28, w * 0.28);
    p.box('#8f887c', 1.5, 0.9, 1.5, x, H + 0.45, -2.4).tube('#1c1b1d', 0.68, 1.35, x, H + 1.55, -2.4, {}, 0.68, 12).tube('#1c1b1d', 0.68, 0.25, x, H + 2.33, -2.4, {}, 0.25, 12);
  }
  if (r.next() < 0.5) for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) {
    p.box('#a9a295', 0.34, 1.1, 0.34, x, H + 0.55, -0.5);
    for (const k of [-0.1, 0.1]) p.box('#7a4a33', 0.03, 0.8, 0.03, x + k, H + 1.4, -0.5);
  }
}

function tree(p, r) {
  const k = r.range(0.85, 1.25);
  p.tube('#6b4a35', 0.2 * k, 3 * k, 0, 1.5 * k, 0, {}, 0.12 * k, 7);
  for (let i = 0; i < 6; i++) p.ball(r.pick(['#4f7a3a', '#5f8c42', '#436b34']), 1.25 * k, r.range(-0.9, 0.9) * k, r.range(3.1, 4.6) * k, r.range(-0.9, 0.9) * k, { size: [1, 0.8, 1] });
}

function dharahara() { // the white tower beside Ratna Park
  const p = new Paint();
  const W = '#f7f3ea';
  p.tube('#d9d1c0', 10, 2.4, 0, 1.2, 0, {}, 9.4, 24).tube(W, 5.4, 6, 0, 5.2, 0, {}, 4.9, 20);
  p.tube(W, 4.4, 44, 0, 30, 0, { shade: 0.12 }, 3.1, 20);
  for (let i = 0; i < 9; i++) {
    const y = 10 + i * 4.6;
    p.tube('#d9cfba', 4.45 - i * 0.13, 0.4, 0, y, 0, {}, 4.4 - i * 0.13, 20);
    for (let a = 0; a < 6; a++) { const t = (a / 6) * 6.283 + i * 0.35, q = 4.05 - i * 0.135; p.box('#46565c', 0.6, 1.5, 0.5, Math.sin(t) * q, y + 2.2, Math.cos(t) * q, { turn: [0, t, 0] }); }
  }
  p.tube('#d9cfba', 4.5, 0.7, 0, 52.2, 0, {}, 4.7, 20).tube(W, 2.7, 5.5, 0, 55.2, 0, {}, 2.4, 16);
  p.ball('#d8a21c', 2.6, 0, 57.8, 0, { size: [1, 0.9, 1] }).tube('#d8a21c', 0.35, 7, 0, 62.5, 0, {}, 0.05, 8);
  return p;
}

export function buildWorld(scene) {
  const road = new THREE.MeshStandardMaterial({ map: noiseRoad(), roughness: 0.95 });
  road.map.wrapS = road.map.wrapT = THREE.RepeatWrapping;
  const signs = new THREE.MeshStandardMaterial({
    roughness: 0.7,
    map: drawing(2048, 1024, (c) => SIGNS.forEach(([text, bg, ink], i) => {
      const x = (i % 4) * 512, y = Math.floor(i / 4) * 256;
      c.fillStyle = bg; c.fillRect(x, y, 512, 256);
      c.strokeStyle = ink; c.lineWidth = 9; c.strokeRect(x + 15, y + 15, 482, 226);
      lettering(c, text, x + 256, y + 142, 420, 140, ink, i % 3 ? 'Mukta' : '"Yatra One"', i % 3 ? 800 : 400);
    })),
  });

  const plain = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 1 });
  const paving = plain('#a79d8c');
  const ground = plain('#8d8a68');
  const yellow = new THREE.MeshStandardMaterial({ color: '#f0b429', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const r = rng(77);
  let into = scene;
  const chunks = [];
  const floor = (g, m) => { const x = new THREE.Mesh(g, m); x.receiveShadow = true; into.add(x); };

  for (let from = START; from < END; from += CHUNK) {
    const to = from + CHUNK;
    into = new THREE.Group();
    into.userData = { from, to };
    chunks.push(into);
    scene.add(into);
    floor(strip(from, to, -HALF, HALF, 0), road);
    floor(mergeGeometries([strip(from, to, -HALF - PATH - 0.2, -HALF, 0.17), strip(from, to, HALF, HALF + PATH + 0.2, 0.17)]), paving);
    floor(mergeGeometries([strip(from, to, -160, -HALF - PATH - 0.1, 0.1), strip(from, to, HALF + PATH + 0.1, 160, 0.1)]), ground);

    const p = new Paint();
    const boards = [];
    const sign = (base) => (i, w, x, y, z) => {
      const g = new THREE.PlaneGeometry(w, Math.min(0.95, w * 0.4));
      const uv = g.attributes.uv;
      for (let k = 0; k < 4; k++) uv.setXY(k, ((i % 4) + uv.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(k)) / 4);
      boards.push(g.translate(x, y, z).applyMatrix4(base));
      p.box('#3a3431', w + 0.1, Math.min(1.05, w * 0.4 + 0.1), 0.1, x, y, z - 0.07);
    };
    for (let s = from; s < to; s += 2) for (const side of [-1, 1]) { // black and yellow kerb
      p.base.copy(matrixAt(s + 1, side * (HALF + 0.11)));
      p.box(Math.round(s / 2) % 2 ? '#e9b32e' : '#2b2a2b', 0.24, 0.24, 2.02, 0, 0.09, 0);
    }
    for (const side of [-1, 1]) {
      let s = from;
      while (s < to - 0.5) {
        const w = Math.min(to - s, r.range(6.5, 10.5));
        const width = to - s - w < 5 ? to - s : w;
        const mid = s + width / 2;
        const park = mid > LENGTH - 10;
        p.base.copy(matrixAt(mid, side * FRONT, 0.1, side < 0 ? Math.PI / 2 : -Math.PI / 2));
        if (park && (side > 0 || r.next() < 0.5)) {
          for (let x = -width / 2; x <= width / 2; x += 0.5) p.box('#2f6b4a', 0.06, 1.3, 0.06, x, 0.75, 0);
          p.box('#2f6b4a', width, 0.08, 0.08, 0, 1.35, 0).box('#c9c2b4', width, 0.4, 0.3, 0, 0.2, 0);
          const at = p.base.clone();
          for (let k = 0; k < 2; k++) { p.base.copy(at).multiply(new THREE.Matrix4().makeTranslation(r.range(-width / 2, width / 2), 0, -r.range(3, 12))); tree(p, r); }
        } else if (r.next() < 0.11) {
          p.base.multiply(new THREE.Matrix4().makeTranslation(0, 0, -2.5));
          tree(p, r);
        } else building(p, r, width - r.pick([0, 0, 0.5]), sign(p.base.clone()));
        s += width;
      }
      for (let k = 0; k < 4; k++) { // life on the footpath
        const at = from + r.range(2, CHUNK - 2);
        if (STOPS.some((q) => Math.abs(q.s - at) < 14)) continue;
        p.base.copy(matrixAt(at, side * (HALF + r.range(1, 2)), 0.17));
        personPaint(p, Math.floor(r.next() * 18), 'stand', 0, 0, r.next() * 6.28);
      }
    }
    // poles, a mess of wire, and sometimes prayer flags across the road
    for (let s = from + 10; s < to; s += 30) {
      p.base.copy(matrixAt(s, -HALF - 0.65));
      p.tube('#8f8a80', 0.13, 8.6, 0, 4.3, 0, {}, 0.1, 8).box('#5b4a3c', 1.5, 0.12, 0.12, 0, 7.9, 0).box('#5b4a3c', 1.1, 0.12, 0.12, 0, 7.2, 0);
      if (r.next() < 0.5) p.box('#6f7a7c', 0.5, 0.75, 0.42, 0.35, 6.3, 0);
      p.ball('#1f1d1e', 0.28, 0.1, 7.45, 0, { size: [1, 0.8, 1.6] });
    }
    if (Math.round((from - START) / CHUNK) % 3 === 1) for (const off of [0, 9]) {
      const s = from + 26 + off;
      const n = 46;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const sag = 7.4 + (2 * t - 1) ** 2 * 2.4 + (off ? 0.4 : 0);
        p.base.copy(matrixAt(s + t * 7, -FRONT + t * 2 * FRONT));
        p.box('#efe9db', 0.46, 0.02, 0.02, 0, sag, 0);
        p.box(['#2f6fa8', '#f4efe2', '#c3352b', '#3f8f63', '#f0c030'][k % 5], 0.34, 0.4, 0.015, 0, sag - 0.22, 0, { turn: [0.2 * Math.sin(k), 0, 0] });
      }
    }
    into.add(p.mesh(matte));
    if (boards.length) floor(mergeGeometries(boards), signs);
  }
  into = scene;

  // wires, sagging from pole to pole
  const lines = [];
  for (let s = START + 10; s < END - 30; s += 30) for (const [x, y] of [[-0.65, 7.95], [-0.25, 7.95], [0.3, 7.95], [0.65, 7.95], [-0.45, 7.25], [0.1, 7.2], [0.45, 7.1]]) {
    const sag = 0.7 + ((s * 7 + x * 90 + y * 31) % 1 + 1) % 1 + Math.abs(x);
    for (let k = 0; k < 8; k++) for (const t of [k / 8, (k + 1) / 8]) {
      const q = s + t * 30;
      lines.push(centre(q) - HALF - 0.65 + x, height(q) + y - sag * 4 * t * (1 - t), -q);
    }
  }
  const wire = new THREE.BufferGeometry();
  wire.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  scene.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: '#2b282a' })));

  // the stops
  const rings = STOPS.map((stop) => {
    const lane = -HALF + 0.35;
    const box = [strip(stop.s - STOP_HALF, stop.s + STOP_HALF, lane, lane + 0.16, 0.02), strip(stop.s - STOP_HALF, stop.s + STOP_HALF, -3.45, -3.29, 0.02),
      strip(stop.s - STOP_HALF, stop.s - STOP_HALF + 0.2, lane, -3.3, 0.02), strip(stop.s + STOP_HALF - 0.2, stop.s + STOP_HALF, lane, -3.3, 0.02)];
    floor(mergeGeometries(box), yellow);
    const glow = new THREE.Mesh(strip(stop.s - STOP_HALF, stop.s + STOP_HALF, lane, -3.3, 0.015), new THREE.MeshBasicMaterial({ color: '#ffc23a', transparent: true, opacity: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    scene.add(glow);

    const p = new Paint();
    p.base.copy(matrixAt(stop.s + STOP_HALF, -HALF - 0.5, 0.17));
    p.tube('#d9d4c8', 0.06, 3.6, 0, 1.8, 0).box('#1f4e8c', 2.3, 0.92, 0.09, -0.1, 3.5, 0);
    scene.add(p.mesh(matte));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 0.86), new THREE.MeshBasicMaterial({ map: drawing(512, 196, (c, w, h) => { c.fillStyle = '#1f4e8c'; c.fillRect(0, 0, w, h); lettering(c, stop.name, w / 2, h / 2 + 8, w - 40, 128, '#fff'); }) }));
    place(board, stop.s + STOP_HALF, -HALF - 0.6, 3.67);
    board.translateZ(0.06);
    scene.add(board);
    return glow;
  });

  // the finish: a gate over the road, and the tower
  const gate = new Paint();
  gate.base.copy(matrixAt(LENGTH + 18, 0));
  for (const x of [-7.9, 7.9]) gate.box('#a8482f', 1.1, 7.4, 1.1, x, 3.7, 0, { shade: 0.2 }).box('#f1ede2', 1.4, 0.4, 1.4, x, 7.3, 0).box('#f1ede2', 1.4, 0.7, 1.4, x, 0.35, 0);
  gate.box('#a8482f', 17, 1.9, 0.9, 0, 8.3, 0).box('#5a3423', 18.4, 0.25, 2.2, 0, 9.4, 0).box('#c06a4a', 14, 0.8, 1.4, 0, 9.9, 0).box('#5a3423', 9, 0.22, 1.9, 0, 10.6, 0).tube('#d8a21c', 0.35, 1.5, 0, 11.4, 0, {}, 0.05, 8);
  scene.add(gate.mesh(matte));
  const name = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.6), new THREE.MeshBasicMaterial({ map: drawing(1024, 182, (c, w, h) => { c.fillStyle = '#a8482f'; c.fillRect(0, 0, w, h); lettering(c, 'रत्नपार्क', w / 2, h / 2 + 10, w, 160, '#ffd54a', '"Yatra One"', 400); }) }));
  place(name, LENGTH + 18, 0, 8.3);
  name.translateZ(0.47);
  scene.add(name);
  const tower = dharahara();
  const hazy = matte.clone();
  hazy.fog = false;
  const t = tower.mesh(hazy, false);
  place(t, LENGTH + 120, 50);
  scene.add(t);

  return { rings, chunks };
}

/** Sky, hills and mountains. They follow the camera, so they never get closer. */
export function buildSky(scene) {
  const far = new THREE.Group();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { low: { value: new THREE.Vector3() }, mid: { value: new THREE.Vector3() }, high: { value: new THREE.Vector3() } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying float h; uniform vec3 low, mid, high; void main(){ vec3 c = mix(low, mid, smoothstep(-.02,.22,h)); c = mix(c, high, smoothstep(.2,.85,h)); gl_FragColor = vec4(pow(c, vec3(2.2)),1.); \n#include <colorspace_fragment>\n }',
  }));
  far.add(sky);
  const r = rng(5);
  const hills = [];
  far.userData = { sky: sky.material.uniforms, hills };
  const ridge = (radius, base, rise, steps, low, high, rough) => {
    const pos = [], col = [], c = new THREE.Color(), a = new THREE.Color(low), b = new THREE.Color(high);
    const tops = Array.from({ length: steps }, (_, i) => base + rise * (0.45 + 0.3 * Math.sin(i * 0.21 * (110 / steps) + radius) + 0.25 * Math.sin(i * 0.53 * (110 / steps) + 2)) + r.range(-1, 1) * rough);
    // Four rows of points, nudged about, so the slopes break into sunlit and shaded faces.
    const rows = [-0.3, 0.3, 0.68, 1].map((k) => tops.map((h, i) => {
      const t = ((i + (k > 0 && k < 1 ? r.range(-0.45, 0.45) : 0)) / steps) * 6.283;
      return { x: Math.sin(t) * radius, y: h * (k + (k > 0 && k < 1 ? r.range(-0.1, 0.1) : 0)), z: Math.cos(t) * radius, k: Math.max(0, k) };
    }));
    const face = (...pts) => {
      const lit = 0.8 + 0.3 * THREE.MathUtils.clamp(0.5 + (pts[1].y - pts[2].y) / (rough * 3 + 6), 0, 1);
      for (const p of pts) { pos.push(p.x, p.y, p.z); c.copy(a).lerp(b, p.k).multiplyScalar(1 + (lit - 1) * p.k); col.push(c.r, c.g, c.b); }
    };
    for (let j = 0; j < 3; j++) for (let i = 0; i < steps; i++) {
      const n = (i + 1) % steps;
      face(rows[j][i], rows[j + 1][i], rows[j + 1][n]);
      face(rows[j][i], rows[j + 1][n], rows[j][n]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false });
    hills.push(m);
    far.add(new THREE.Mesh(g, m));
  };
  ridge(800, 70, 120, 170, '#b9c9cf', '#fbfaf5', 20);
  ridge(700, 28, 70, 90, '#d5cbae', '#8fa9ae', 5);
  ridge(600, 10, 48, 80, '#d9caa2', '#86a08a', 3);
  scene.add(far);
  return far;
}
export { pitch };
