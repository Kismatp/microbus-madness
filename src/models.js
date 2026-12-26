// The microbus, the traffic, the people and the cows. Forward is -z, the ground is y = 0.
import * as THREE from 'three';
import { Paint, matte, gloss, drawing, lettering } from './paint.js';
import { RIVALS } from './sim.js';

const GLASS = '#26343b';
const TYRE = '#1d1b1c';
const WHITE = '#f3efe4';
const TEAL = '#0f7277';
const GOLD = '#f2a51d';

const wheelShape = new Map();
function wheel(r, w = 0.24) {
  const key = `${r},${w}`;
  if (!wheelShape.has(key)) {
    const p = new Paint();
    const lie = { turn: [0, 0, Math.PI / 2] };
    p.tube(TYRE, r, w, 0, 0, 0, lie, r, 18);
    p.tube('#a9a59c', r * 0.58, w + 0.02, 0, 0, 0, lie, r * 0.58, 8);
    p.box('#6c6862', w + 0.03, r * 0.9, 0.05, 0, 0, 0);
    wheelShape.set(key, p.geometry());
  }
  const m = new THREE.Mesh(wheelShape.get(key), matte);
  m.castShadow = true;
  m.userData.r = r;
  return m;
}
/** Paint plus wheels: `axles` are z positions, `x` is how far out they sit. */
function vehicle(p, axles, r, x, width) {
  const g = new THREE.Group();
  g.add(p.mesh(gloss));
  g.userData.wheels = [];
  for (const z of axles) for (const side of x ? [-1, 1] : [0]) {
    const w = wheel(r, width);
    w.position.set(side * x, r, z);
    g.userData.wheels.push(w);
    g.add(w);
  }
  return g;
}
const plane = (texture, w, h, x, y, z, turnY = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6 }));
  m.position.set(x, y, z);
  m.rotation.y = turnY;
  return m;
};

/** Our bus, or the rival's in his own colours. */
export function microbus({ body = WHITE, stripe = TEAL, band = GOLD, motto = 'फेरि भेटौँला', sign = ['#b3261e', '#ffd54a'], plateText = 'बा २ ख ६०२६', luggage = true } = {}) {
  const p = new Paint();
  p.side(body, [[-2.42, 0.38], [-2.44, 1.2], [-2.36, 1.98], [1.2, 2.04], [2.02, 1.3], [2.42, 1.05], [2.46, 0.38]], 1.8, 0.1);
  p.side('#2b2a2b', [[-2.4, 0.26], [-2.4, 0.42], [2.44, 0.42], [2.44, 0.26]], 1.74, 0.02);
  // glass
  p.side(GLASS, [[-2.22, 1.22], [-2.18, 1.78], [1.02, 1.82], [1.62, 1.24]], 1.83, 0.015);
  for (const f of [-1.15, -0.05, 0.98]) p.box(body, 1.845, 0.62, 0.08, 0, 1.51, -f);
  p.box(GLASS, 1.42, 0.6, 0.05, 0, 1.5, 2.415, { turn: [-0.09, 0, 0] });
  p.box(GLASS, 1.5, 1.02, 0.04, 0, 1.7, -1.68, { turn: [-0.84, 0, 0] });
  // painted stripes, the way every micro has them
  p.box(stripe, 1.835, 0.2, 4.5, 0, 0.98, 0);
  p.box(band, 1.84, 0.055, 4.5, 0, 1.125, 0);
  p.box(stripe, 1.6, 0.2, 0.03, 0, 0.98, 2.44);
  p.box(band, 1.6, 0.055, 0.035, 0, 1.125, 2.44);
  // rear: bumper, lights, handle, wiper
  p.box('#4a4848', 1.78, 0.2, 0.16, 0, 0.42, 2.46);
  for (const x of [-0.8, 0.8]) {
    p.box('#c4261d', 0.16, 0.4, 0.05, x, 0.93, 2.45);
    p.box('#f08a1c', 0.16, 0.13, 0.055, x, 1.14, 2.45);
    p.box('#fff3cf', 0.3, 0.17, 0.05, x * 0.86, 0.82, -2.46);
    p.box('#2b2a2b', 0.06, 0.2, 0.12, x * 1.24, 1.42, -1.75);
  }
  p.box('#8d8a85', 0.5, 0.05, 0.06, 0, 1.17, 2.47);
  p.box('#2b2a2b', 1.1, 0.16, 0.05, 0, 0.8, -2.47);
  // the open door on the left, with the door slid back
  p.box('#1a1718', 0.05, 1.42, 0.98, -0.905, 1.12, -0.52);
  p.box('#5b3a35', 0.06, 0.34, 0.5, -0.9, 0.88, -0.36);
  p.box('#8d8a85', 0.34, 0.06, 0.95, -1.0, 0.34, -0.52);
  p.box(body, 0.06, 1.4, 1.02, -0.965, 1.14, 0.55);
  p.box(GLASS, 0.07, 0.48, 0.8, -0.965, 1.5, 0.55);
  p.box(stripe, 0.07, 0.2, 1.02, -0.967, 0.98, 0.55);
  p.box(band, 0.075, 0.055, 1.02, -0.967, 1.125, 0.55);
  p.box('#c9c4b8', 0.04, 0.04, 1.2, -0.97, 1.86, -0.5);
  // roof rack and what people brought with them
  for (const x of [-0.72, 0.72]) p.box('#575350', 0.05, 0.05, 2.9, x, 2.26, 0.6);
  for (const z of [-0.8, 0.15, 1.1, 2.0]) {
    p.box('#575350', 1.46, 0.045, 0.05, 0, 2.2, z);
    for (const x of [-0.72, 0.72]) p.box('#575350', 0.045, 0.2, 0.045, x, 2.14, z);
  }
  if (luggage) {
  p.pill('#d9c79b', 0.24, 0.5, -0.35, 2.45, 1.55, { turn: [0, 0.3, Math.PI / 2] });
  p.pill('#c8b183', 0.22, 0.45, 0.3, 2.44, 1.1, { turn: [0, -0.4, Math.PI / 2] });
  p.pill('#d9c79b', 0.22, 0.4, -0.05, 2.76, 1.35, { turn: [0, 0.8, Math.PI / 2] });
  p.tube('#c3352b', 0.17, 0.5, 0.45, 2.45, 0.35);
  p.tube('#8d8a85', 0.07, 0.1, 0.45, 2.75, 0.35);
  p.box('#2f6fa8', 0.55, 0.3, 0.75, -0.3, 2.38, 0.35, { turn: [0, 0.12, 0] });
  p.box('#8a5a33', 0.5, 0.24, 0.4, 0.2, 2.35, -0.45, { turn: [0, -0.2, 0] });
  }

  const g = vehicle(p, [-1.45, 1.4], 0.35, 0.8, 0.24);
  const plate = drawing(256, 72, (c, w, h) => {
    c.fillStyle = '#141414'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#eee'; c.lineWidth = 4; c.strokeRect(5, 5, w - 10, h - 10);
    lettering(c, plateText, w / 2, h / 2 + 5, w - 30, 44, '#fff');
  });
  g.add(plane(plate, 0.6, 0.17, 0, 0.66, 2.55));
  const banner = drawing(512, 96, (c, w, h) => {
    c.fillStyle = sign[0]; c.fillRect(0, 0, w, h);
    lettering(c, motto, w / 2, h / 2 + 6, w - 40, 72, sign[1], '"Yatra One"', 400);
  });
  g.add(plane(banner, 1.25, 0.23, 0, 1.915, 2.42));
  const board = drawing(512, 96, (c, w, h) => {
    c.fillStyle = '#ffd54a'; c.fillRect(0, 0, w, h);
    lettering(c, 'कलंकी - रत्नपार्क', w / 2, h / 2 + 8, w - 30, 66, '#b3261e');
  });
  const front = plane(board, 1.1, 0.21, 0, 2.17, -1.1, Math.PI);
  g.add(front);
  return g;
}

export function taxi(look) {
  const p = new Paint();
  const c = look % 5 ? WHITE : '#c4382c';
  p.side(c, [[-1.62, 0.3], [-1.66, 0.85], [-1.45, 1.38], [0.35, 1.4], [0.95, 0.92], [1.68, 0.8], [1.7, 0.3]], 1.45, 0.09);
  p.side(GLASS, [[-1.4, 0.9], [-1.28, 1.27], [0.3, 1.3], [0.76, 0.93]], 1.47, 0.012);
  p.box(c, 1.49, 0.5, 0.07, 0, 1.1, 0.35);
  p.box(GLASS, 1.15, 0.36, 0.04, 0, 1.13, 1.565, { turn: [-0.38, 0, 0] });
  p.box(GLASS, 1.2, 0.62, 0.04, 0, 1.14, -0.72, { turn: [-0.9, 0, 0] });
  for (const x of [-0.6, 0.6]) { p.box('#c4261d', 0.18, 0.2, 0.05, x, 0.74, 1.64); p.box('#fff3cf', 0.24, 0.15, 0.05, x * 0.9, 0.66, -1.68); }
  p.box('#3a3838', 1.44, 0.13, 0.12, 0, 0.36, 1.66).box('#3a3838', 1.44, 0.13, 0.12, 0, 0.36, -1.68);
  if (look % 5) { p.box(GOLD, 0.5, 0.17, 0.2, 0, 1.5, 0.3); p.box('#1f1d1e', 1.47, 0.07, 2.6, 0, 0.62, 0); }
  p.box('#e8e4da', 0.4, 0.12, 0.02, 0, 0.52, 1.7);
  return vehicle(p, [-1.05, 1.02], 0.27, 0.64, 0.18);
}

/** Safa tempo: the electric three-wheeler. */
export function tempo() {
  const p = new Paint();
  p.side('#f1ede2', [[-1.55, 0.35], [-1.55, 1.75], [0.7, 1.82], [1.2, 1.1], [1.42, 0.9], [1.4, 0.35]], 1.4, 0.1);
  p.box('#2f8f4e', 1.42, 0.5, 2.7, 0, 0.62, 0.12);
  p.side(GLASS, [[-1.35, 1.0], [-1.35, 1.6], [0.6, 1.64], [0.95, 1.05]], 1.42, 0.012);
  for (const z of [0.45, -0.45]) p.box('#f1ede2', 1.44, 0.7, 0.08, 0, 1.3, z);
  p.box('#1a1718', 0.8, 1.1, 0.05, 0, 1.05, 1.53);
  p.box('#8d8a85', 0.8, 0.06, 0.25, 0, 0.36, 1.62);
  p.box('#2f8f4e', 1.3, 0.1, 2.2, 0, 1.85, 0.35);
  for (const x of [-0.58, 0.58]) p.box('#c4261d', 0.13, 0.16, 0.05, x, 0.95, 1.54);
  const g = vehicle(p, [1.05], 0.27, 0.6, 0.16);
  const f = wheel(0.27, 0.16);
  f.position.set(0, 0.27, -1.2);
  g.userData.wheels.push(f);
  g.add(f);
  return g;
}

export function cityBus(look) {
  const p = new Paint();
  const [c, band] = [['#2e8b57', '#f1ede2'], ['#2f6fa8', '#f1ede2'], ['#d98a1f', '#8c1f1f']][look % 3];
  p.side(c, [[-4.35, 0.45], [-4.35, 2.95], [4.2, 2.95], [4.35, 1.6], [4.38, 0.45]], 2.3, 0.12);
  p.side(GLASS, [[-3.95, 1.55], [-3.95, 2.45], [3.7, 2.45], [3.7, 1.55]], 2.33, 0.01);
  for (let z = -3.2; z < 4; z += 1.2) p.box(c, 2.35, 0.95, 0.12, 0, 2, z);
  p.box(band, 2.34, 0.28, 8.5, 0, 1.2, 0).box(band, 2.0, 0.28, 0.03, 0, 1.2, 4.36);
  p.box(GLASS, 1.8, 0.75, 0.04, 0, 2.15, 4.36).box(GLASS, 2.0, 1.15, 0.04, 0, 1.95, -4.35);
  for (const x of [-0.95, 0.95]) { p.box('#c4261d', 0.2, 0.32, 0.05, x, 0.85, 4.37); p.box('#fff3cf', 0.28, 0.2, 0.05, x * 0.9, 0.8, -4.4); }
  p.box('#3a3838', 2.28, 0.22, 0.2, 0, 0.5, 4.38).box('#3a3838', 2.28, 0.22, 0.2, 0, 0.5, -4.42);
  return vehicle(p, [-2.9, 2.6], 0.48, 1.0, 0.3);
}

export function truck(look) {
  const p = new Paint();
  const c = ['#e2571e', '#d8a21c', '#2c7a8c'][look % 3];
  p.side(c, [[1.55, 0.7], [1.55, 2.45], [3.2, 2.45], [3.5, 1.5], [3.55, 0.7]], 2.2, 0.1);
  p.box(GLASS, 1.95, 0.75, 0.05, 0, 1.95, -3.33, { turn: [-0.28, 0, 0] }).box(GLASS, 2.22, 0.6, 0.8, 0, 1.95, -2.5);
  p.box('#f1ede2', 2.0, 0.34, 0.5, 0, 2.6, -2.9);
  p.box('#34302f', 1.1, 0.3, 6.6, 0, 0.72, 0.2);
  p.box(c, 2.35, 1.15, 4.6, 0, 1.5, 1.15, { shade: 0.2 });
  for (let z = -1; z <= 3.4; z += 0.73) p.box('#f2c14e', 2.4, 1.15, 0.09, 0, 1.5, z);
  p.box('#8c1f1f', 2.38, 0.2, 4.62, 0, 1.02, 1.15);
  p.ball('#b79a6c', 1.05, 0, 1.95, 0.3, { size: [1, 0.55, 1.1] }).ball('#a88b5e', 1.05, 0, 1.95, 2, { size: [1, 0.5, 1.2] });
  for (const x of [-0.95, 0.95]) { p.box('#c4261d', 0.2, 0.2, 0.05, x, 0.82, 3.52); p.box('#fff3cf', 0.26, 0.2, 0.05, x * 0.85, 1.0, -3.58); }
  const g = vehicle(p, [-2.5, 1.7, 2.75], 0.5, 0.98, 0.32);
  const horn = drawing(512, 128, (x, w, h) => { x.fillStyle = '#123f63'; x.fillRect(0, 0, w, h); lettering(x, 'हर्न दिनुहोस्', w / 2, h / 2 + 8, w - 40, 90, '#ffd54a', '"Yatra One"', 400); });
  g.add(plane(horn, 1.9, 0.48, 0, 1.6, 3.51));
  return g;
}

export function motorbike(look) {
  const p = new Paint();
  const c = ['#b3261e', '#1f1d1e', '#2452a0'][look % 3];
  p.box('#2b2a2b', 0.16, 0.2, 0.9, 0, 0.5, 0.05).ball(c, 0.2, 0, 0.8, -0.2, { size: [0.8, 0.75, 1.4] });
  p.box('#1f1d1e', 0.24, 0.09, 0.72, 0, 0.8, 0.42).box(c, 0.18, 0.12, 0.4, 0, 0.78, 0.78);
  p.box('#8d8a85', 0.08, 0.08, 0.7, 0.16, 0.36, 0.5).box('#c4261d', 0.13, 0.08, 0.04, 0, 0.83, 0.99);
  p.tube('#8d8a85', 0.03, 0.75, 0, 0.66, -0.58, { turn: [0.42, 0, 0] }).box('#2b2a2b', 0.66, 0.05, 0.05, 0, 1.0, -0.44);
  p.ball('#fff3cf', 0.1, 0, 0.88, -0.6);
  rider(p, 0, 0.12, ['#38547a', '#6b4a2f', '#5a6b3a', '#3a3a3f'][look % 4], ['#b3261e', '#f1ede2', '#1f1d1e'][look % 3]);
  if (look % 2) rider(p, 0, 0.55, ['#c2426b', '#d98a1f', '#3f8f86'][look % 3], '#1f1d1e');
  return vehicle(p, [-0.72, 0.68], 0.3, 0, 0.11);
}
function rider(p, x, z, shirt, helmet) {
  p.pill(shirt, 0.17, 0.32, x, 1.16, z, { turn: [-0.16, 0, 0] }).ball(helmet, 0.165, x, 1.62, z - 0.08);
  p.box('#26343b', 0.22, 0.09, 0.08, x, 1.61, z - 0.21);
  for (const side of [-1, 1]) {
    p.pill(shirt, 0.055, 0.42, x + side * 0.23, 1.16, z - 0.24, { turn: [1.05, 0, 0] });
    p.pill('#2c3440', 0.08, 0.32, x + side * 0.17, 0.82, z - 0.14, { turn: [1.35, 0, 0] });
    p.pill('#2c3440', 0.065, 0.3, x + side * 0.18, 0.56, z - 0.28, { turn: [-0.3, 0, 0] });
  }
}

const SKIN = ['#b9835a', '#a26d47', '#c99468', '#8d5c3b'];
const SHIRTS = ['#c3352b', '#2f6fa8', '#e8a72c', '#3f8f63', '#7a4d8c', '#e9e2d2', '#d1628a', '#2f8f92', '#d9682a'];
const TROUSERS = ['#2c3440', '#4c4136', '#5b6470', '#23303f'];

/** Poses: stand, wave, hang (off the door), fall. Woman in kurta when look is odd. */
export function personPaint(p, look, pose, x = 0, z = 0, turnY = 0, police = false) {
  const skin = SKIN[look % 4];
  const shirt = police ? '#5b87b8' : SHIRTS[(look * 7) % 9];
  const legs = police ? '#1f2a44' : TROUSERS[(look * 3) % 4];
  const kurta = look % 2 === 1;
  const keep = p.base.clone();
  p.base.multiply(new THREE.Matrix4().makeRotationY(turnY).setPosition(x, 0, z));
  if (pose === 'fall') p.base.multiply(new THREE.Matrix4().makeRotationX(-0.25));
  const spread = pose === 'hang' || pose === 'fall' ? 0.28 : 0.06;
  for (const s of [-1, 1]) {
    p.pill(kurta ? '#efe6d3' : legs, 0.082, 0.56, s * 0.1, 0.42, 0, { turn: [pose === 'fall' ? s * 0.6 : 0, 0, s * spread] });
    p.box('#2b2523', 0.11, 0.08, 0.24, s * (0.1 + spread * 0.45), 0.05, -0.04);
  }
  if (kurta) p.tube(shirt, 0.27, 0.78, 0, 0.9, 0, { shade: 0.2 }, 0.17, 12);
  else p.pill(shirt, 0.185, 0.36, 0, 1.06, 0, { size: [1.12, 1, 0.82], shade: 0.2 });
  p.tube(skin, 0.06, 0.12, 0, 1.38, 0);
  p.ball(skin, 0.145, 0, 1.53, 0, { size: [0.94, 1.08, 1] });
  const hair = look % 7 === 6 ? '#8f8a86' : '#1c1718';
  p.ball(hair, 0.152, 0, 1.575, 0.028, { size: [1, 0.95, 0.98] });
  if (kurta) p.pill(hair, 0.06, 0.26, 0, 1.36, 0.15).pill('#f2c14e', 0.05, 0.42, 0, 1.36, 0.03, { turn: [0, 0, Math.PI / 2] });
  for (const s of [-1, 1]) p.ball('#17120f', 0.019, s * 0.055, 1.54, -0.137);
  if (police) p.tube('#1f2a44', 0.15, 0.1, 0, 1.69, 0, {}, 0.18, 12).box('#1f2a44', 0.2, 0.02, 0.12, 0, 1.64, -0.17);
  else if (look % 4 === 2) { // a Dhaka topi
    p.tube('#a5313a', 0.15, 0.13, 0, 1.68, 0, { turn: [0, 0, 0.08] }, 0.12, 12).tube('#f1ede2', 0.153, 0.035, 0, 1.66, 0, { turn: [0, 0, 0.08] }, 0.148, 12);
  }
  if (look % 5 === 3) p.box('#3a4a63', 0.3, 0.42, 0.18, 0, 1.1, 0.24);
  const arm = (s, up, out) => { // up: 0 hangs down, PI is straight up
    const a = [Math.sin(out) * s, -Math.cos(up)];
    p.add(new THREE.CapsuleGeometry(0.055, 0.4, 3, 8).translate(0, -0.24, 0), kurta && up > 1 ? skin : shirt, { at: [s * 0.23, 1.28, 0], turn: [up, 0, s * out] });
    p.add(new THREE.SphereGeometry(0.062, 8, 6).translate(0, -0.52, 0), skin, { at: [s * 0.23, 1.28, 0], turn: [up, 0, s * out] });
    return a;
  };
  if (pose === 'wave') { arm(1, 0, 0.14); arm(-1, 2.6, 0.3); }
  else if (pose === 'hang') { arm(1, 2.2, 0.75); arm(-1, 1.4, -0.4); }
  else if (pose === 'fall') { arm(1, 2.4, 0.7); arm(-1, 2.6, 0.7); }
  else { arm(1, 0.1, 0.13); arm(-1, look % 3 ? 0 : 0.9, 0.13); }
  p.base.copy(keep);
}
const people = new Map();
export function person(look, pose) {
  look %= 18;
  const key = `${look}${pose}`;
  if (!people.has(key)) {
    const p = new Paint();
    personPaint(p, look, pose);
    people.set(key, p.geometry());
  }
  const m = new THREE.Mesh(people.get(key), matte);
  m.castShadow = true;
  return m;
}

export function cow(look) {
  const p = new Paint();
  const c = ['#efe8da', '#8a5534', '#efe8da', '#3a3230'][look % 4];
  const dark = '#3a2f2a';
  p.pill(c, 0.36, 0.95, 0, 1.0, 0.05, { turn: [Math.PI / 2, 0, 0], size: [0.95, 1, 1.05] });
  p.ball(c, 0.3, 0, 1.33, -0.42, { size: [0.8, 0.8, 1] });
  if (look % 2 === 0) p.ball('#8a5534', 0.33, 0.13, 1.08, 0.32, { size: [0.85, 0.85, 0.9] });
  p.pill(c, 0.17, 0.4, 0, 1.25, -0.82, { turn: [-0.95, 0, 0] });
  p.ball(c, 0.2, 0, 1.46, -1.08, { size: [0.85, 0.9, 1.35] }).ball('#d9a890', 0.13, 0, 1.38, -1.31);
  for (const s of [-1, 1]) {
    p.tube('#e0d3b4', 0.035, 0.26, s * 0.14, 1.72, -1.02, { turn: [0, 0, -s * 0.35] }, 0.01, 6);
    p.ball(c, 0.1, s * 0.25, 1.52, -0.98, { size: [1.3, 0.55, 0.6] }).ball('#17120f', 0.03, s * 0.15, 1.52, -1.2);
    for (const z of [-0.5, 0.55]) p.tube(c, 0.075, 0.75, s * 0.21, 0.42, z).tube(dark, 0.085, 0.12, s * 0.21, 0.06, z);
  }
  p.tube(c, 0.03, 0.75, 0, 0.85, 0.88, { turn: [-0.12, 0, 0] }).ball(dark, 0.07, 0, 0.46, 0.92);
  p.tube('#e8a72c', 0.19, 0.05, 0, 1.3, -0.72, { turn: [-0.95, 0, 0] }, 0.19, 12).ball('#d9a21c', 0.055, 0, 1.02, -0.86);
  return p.mesh(matte);
}

/** Where each extra passenger holds on: [x, y, z, lean] beside the open door. */
export const GRIPS = [[-1.22, 0.36, -0.3, 0.3], [-1.3, 0.36, -0.95, 0.42], [-1.55, 0.42, -0.55, 0.55], [-1.18, 0.5, 0.42, 0.34], [-1.24, 0.5, 1.15, 0.38], [-0.55, 0.45, 2.78, 0]];
export function rivalBus(look) {
  const r = RIVALS[look % RIVALS.length];
  const g = microbus({ body: r.colour, stripe: r.band, band: '#f1ede2', motto: r.name, sign: [r.band, '#1c1512'], plateText: `बा १ ज ${['४२०', '७८६', '९९९', '१००', '१'][look % 5]}`, luggage: false });
  const boss = person(8, 'wave');
  boss.position.set(-1.12, 0.38, -0.72);
  g.add(boss);
  g.userData.grips = GRIPS.slice(0, 5).map(([x, y, z, lean], i) => {
    const m = person([3, 10, 5, 12, 1][i], 'hang');
    m.position.set(x, y, z);
    m.rotation.y = -Math.PI / 2 + 0.3;
    m.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), lean);
    g.add(m);
    return m;
  });
  return g;
}
/** A police officer beside the road, with a barrier. */
export function checkpoint() {
  const p = new Paint();
  personPaint(p, 0, 'wave', 0.6, 0, Math.PI, true);
  personPaint(p, 4, 'stand', -0.6, 0.9, 2.2, true);
  for (const x of [-1.3, 0.7]) p.box('#d9d4c8', 0.1, 1.2, 0.5, x, 0.6, -1.5);
  for (let i = 0; i < 6; i++) p.box(i % 2 ? '#f4efe2' : '#c8231b', 0.44, 0.34, 0.1, -1.4 + i * 0.44, 1.05, -1.5);
  // The board hangs out over the kerb, above the shop signs, so it shows from far off.
  p.tube('#d9d4c8', 0.09, 5.6, -1.3, 2.8, -0.4).box('#f4efe2', 4.5, 1.7, 0.1, 0.6, 5, -0.4).box('#c8231b', 0.5, 0.3, 0.3, 0.1, 6, -0.4).box('#2456c8', 0.5, 0.3, 0.3, 1.1, 6, -0.4);
  const g = new THREE.Group();
  g.add(p.mesh(matte));
  const text = drawing(768, 272, (c, w, h) => { c.fillStyle = '#17349c'; c.fillRect(0, 0, w, h); lettering(c, 'प्रहरी चेक', w / 2, h / 2 + 10, w - 60, 190, '#fff'); });
  g.add(plane(text, 4.3, 1.5, 0.6, 5, -0.34));
  return g;
}

export const makeTraffic = { taxi, tempo, bus: cityBus, truck, bike: motorbike, rival: rivalBus };
