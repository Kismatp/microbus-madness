// Draws the simulation: meshes, camera, passengers hopping on and falling off.
import * as THREE from 'three';
import { LENGTH, HALF, STOPS, centre, height, heading, pitch } from './route.js';
import { buildWorld, buildSky, place } from './world.js';
import { microbus, makeTraffic, person, cow, checkpoint, GRIPS } from './models.js';

// One time of day for each rival. Colours: sky low, middle and high, haze, sun, fill light, hills.
const DAYS = [
  { sky: ['#edcc9e', '#9ec9db', '#4587ba'], haze: '#e3cda6', sun: '#ffdfae', power: 3.3, fill: '#d5e6f2', soft: 1.75, hills: '#ffffff' },
  { sky: ['#d3e4e6', '#8fc4e0', '#2f7fc0'], haze: '#cfdcda', sun: '#fff4dc', power: 3.6, fill: '#dcecf7', soft: 1.9, hills: '#f2f8ff' },
  { sky: ['#ff9a5c', '#e7a08c', '#5a6aa6'], haze: '#eda67a', sun: '#ff9c52', power: 3.5, fill: '#c3b4d6', soft: 1.6, hills: '#ffc9ac' },
  { sky: ['#f4c7c3', '#c9b8dc', '#6f86bd'], haze: '#e6c6c4', sun: '#ffd0b8', power: 2.9, fill: '#dccfee', soft: 1.9, hills: '#ffe3ea' },
  { sky: ['#e08a6a', '#5f6a9c', '#1e2b56'], haze: '#8d7390', sun: '#ff9f74', power: 2.2, fill: '#8ea0d8', soft: 1.9, hills: '#a59cc8' },
];
const ease = (t) => 1 - (1 - t) ** 3;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class View {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#e3cda6', 55, 235);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.5, 1400);

    this.fill = new THREE.HemisphereLight('#d5e6f2', '#a98a66', 1.75);
    this.scene.add(this.fill);
    this.sun = new THREE.DirectionalLight('#ffdfae', 3.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -38, right: 38, top: 48, bottom: -30, near: 1, far: 130 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);

    this.far = buildSky(this.scene);
    this.world = buildWorld(this.scene);
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.bus = new THREE.Group();
    this.body = microbus();
    this.bus.add(this.body);
    this.scene.add(this.bus);
    // the khalasi, always half out of the door
    this.khalasi = person(4, 'wave');
    this.khalasi.position.set(-1.12, 0.38, -0.72);
    this.body.add(this.khalasi);
    this.grips = GRIPS.map((g, i) => {
      const m = person([7, 2, 13, 6, 9, 14][i], 'hang');
      m.visible = false;
      this.body.add(m);
      return m;
    });
    this.holeMesh = new THREE.CircleGeometry(1, 11);
    this.moving = new Map();
    this.loose = [];
    this.temp = [];
    this.trauma = 0;
    this.eye = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.#puffs();
    this.resize();
  }

  resize() {
    const w = innerWidth;
    const h = innerHeight;
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.tall = Math.min(1, Math.max(0, (1.25 - w / h) / 0.75)); // 1 on a phone held upright
    this.camera.updateProjectionMatrix();
  }

  #puffs() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c);
    this.puffs = Array.from({ length: 36 }, () => {
      const p = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
      p.life = 0;
      p.vel = new THREE.Vector3();
      this.scene.add(p);
      return p;
    });
    this.puffAt = 0;
  }
  puff(s, d, y, hex, size, speed = 1) {
    const p = this.puffs[this.puffAt++ % this.puffs.length];
    p.position.set(centre(s) + d, height(s) + y, -s);
    p.vel.set((Math.random() - 0.5) * 2 * speed, Math.random() * 1.5 * speed, (Math.random() - 0.5) * 2 * speed);
    p.material.color.set(hex);
    p.life = p.span = 0.5 + Math.random() * 0.5;
    p.size = size;
  }

  #light(day) {
    const c = new THREE.Color();
    const { sky, hills } = this.far.userData;
    ['low', 'mid', 'high'].forEach((k, i) => { c.set(day.sky[i]).convertLinearToSRGB(); sky[k].value.set(c.r, c.g, c.b); });
    for (const m of hills) m.color.set(day.hills);
    this.scene.fog.color.set(day.haze);
    this.sun.color.set(day.sun);
    this.sun.intensity = day.power;
    this.fill.color.set(day.fill);
    this.fill.intensity = day.soft;
  }

  reset(sim) {
    this.sim = sim;
    this.#light(DAYS[sim.level % DAYS.length]);
    for (const m of [...this.moving.values(), ...this.temp]) this.scene.remove(m);
    for (const l of this.loose) this.scene.remove(l.mesh);
    this.moving.clear();
    this.loose = [];
    this.temp = [];
    this.trauma = 0;
    this.roll = 0;
    this.started = false;
    const hole = new THREE.MeshStandardMaterial({ color: '#3a322c', roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const rim = new THREE.MeshStandardMaterial({ color: '#8f7a5e', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const h of sim.holes) for (const [k, mat, y] of [[1.3, rim, 0.012], [1, hole, 0.018]]) {
      const m = new THREE.Mesh(this.holeMesh, mat);
      place(m, h.s, h.d, y);
      m.rotateX(-Math.PI / 2 + pitch(h.s));
      m.rotateZ(h.s);
      m.scale.set(h.size * k, h.size * k * 0.82, 1);
      m.receiveShadow = true;
      this.scene.add(m);
      this.temp.push(m);
    }
    const post = place(checkpoint(), sim.police.s, -HALF - 1.1, 0.17);
    this.scene.add(post);
    this.temp.push(post);
    // Strips across our side of the road, so you know where to be slow.
    const strip = new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    for (const back of [13, 11.5, 10, 4, 2.5, 1]) {
      const m = place(new THREE.Mesh(this.stripMesh ??= new THREE.PlaneGeometry(6.3, 0.45), strip), sim.police.s - back, -HALF / 2 - 0.1, 0.02);
      m.rotateX(-Math.PI / 2 + pitch(sim.police.s - back));
      m.receiveShadow = true;
      this.scene.add(m);
      this.temp.push(m);
    }
    this.queues = STOPS.map((stop, i) => Array.from({ length: stop.crowd }, (_, k) => {
      const m = person(i * 5 + k * 3 + 1, k % 3 ? 'stand' : 'wave');
      m.home = { s: stop.s + 4.5 - (k % 5) * 1.5 - (k > 4 ? 0.7 : 0), d: -HALF - 0.75 - (k > 4 ? 0.85 : 0), hop: k };
      place(m, m.home.s, m.home.d, 0.17, -Math.PI / 2);
      this.scene.add(m);
      this.temp.push(m);
      return m;
    }));
  }

  /** A person flying from one road position to another. */
  #toss(mesh, from, to, { time = 0.36, high = 1, after = 0, spin = 0, turn = 0 }) {
    this.loose.push({ mesh, from, to, time, high, after, spin, turn, t: 0 });
  }

  /** Reacts to things the rules report. */
  react(e) {
    const sim = this.sim;
    if (e.type === 'stolen') {
      const m = this.queues[e.stop.i].pop();
      const t = sim.rival;
      if (m) this.#toss(m, m.home, { s: () => t.s + 0.5, d: () => t.d - 1, y: 0.45 }, { high: 0.7, turn: Math.PI / 2 });
    } else if (e.type === 'bump') {
      this.trauma = Math.max(this.trauma, 0.6);
      const t = sim.rival;
      const m = person(Math.floor(Math.random() * 18), 'fall');
      this.scene.add(m);
      this.#toss(m, { s: t.s, d: t.d - 1.2, y: 0.5 }, { s: t.s + 4, d: Math.max(-HALF - 1.6, t.d - 4) }, { time: 0.75, high: 1.7, after: 6, spin: 1 });
      for (let i = 0; i < 7; i++) this.puff((t.s + sim.s) / 2, (t.d + sim.d) / 2, 0.9, i % 2 ? '#ffd54a' : '#ffffff', 0.8, 2);
    } else if (e.type === 'board') {
      const m = this.queues[e.stop.i].shift();
      if (m) this.#toss(m, m.home, { s: () => this.at.s + 0.5, d: () => this.at.d - 1, y: 0.45 }, { high: 0.7, turn: Math.PI / 2 });
      this.squash = 1;
      const line = this.queues[e.stop.i];
      line.forEach((p) => { p.excited = 1; });
    } else if (e.type === 'paid') {
      const m = person(Math.floor(Math.random() * 18), 'stand');
      this.scene.add(m);
      this.#toss(m, { s: sim.s + 0.5, d: sim.d - 1, y: 0.3 }, { s: sim.s - 2 - Math.random() * 3, d: -HALF - 1.4 }, { time: 0.6, high: 0.5, after: 9, turn: 2 });
    } else if (e.type === 'fall') {
      for (let i = 0; i < e.n; i++) {
        const m = person(Math.floor(Math.random() * 18), 'fall');
        this.scene.add(m);
        this.#toss(m, { s: sim.s, d: sim.d - 1.2, y: 0.5 }, { s: sim.s + Math.max(0, sim.v) * 0.45 - i * 1.4, d: Math.max(-HALF - 1.6, sim.d - 3 - i) }, { time: 0.75, high: 1.5, after: 6, spin: 1 });
      }
    } else if (e.type === 'crash') {
      this.trauma = 1;
      for (let i = 0; i < 12; i++) this.puff((e.s + sim.s) / 2, (e.d + sim.d) / 2, 0.8, i % 3 ? '#d9c9a8' : '#ffffff', 1.4, 2.4);
    } else if (e.type === 'pothole') {
      this.trauma = Math.max(this.trauma, 0.55);
      this.bounce = 0.3;
      for (let i = 0; i < 6; i++) this.puff(sim.s - 1, sim.d, 0.2, '#b59b74', 1.1, 1.3);
    }
  }

  /** `blend` is how far we are between the last two steps of the rules, 0 to 1. */
  update(dt, menu, blend = 1) {
    const { sim } = this;
    const between = (o) => ({ s: o.ps + (o.s - o.ps) * blend, d: o.pd + (o.d - o.pd) * blend });
    this.between = between;
    const at = (this.at = between(sim));
    const time = performance.now() / 1000;
    const lat = sim.latV;
    const yaw = Math.atan2(-lat, Math.max(7, Math.abs(sim.v))) * 0.85;
    place(this.bus, at.s, at.d, 0, yaw);
    this.bus.rotation.order = 'YXZ';
    this.bus.rotation.x = pitch(at.s);
    this.roll = damp(this.roll ?? 0, THREE.MathUtils.clamp((sim.pull ?? 0) * 0.0045 + lat * 0.008, -0.13, 0.13), 7, dt);
    this.nod = damp(this.nod ?? 0, THREE.MathUtils.clamp((sim.push ?? 0) * 0.004, -0.06, 0.04), 8, dt);
    this.bounce = damp(this.bounce ?? 0, 0, 7, dt);
    this.squash = damp(this.squash ?? 0, 0, 12, dt);
    // Extra people pull the whole bus down on the door side.
    const sag = sim.hanging * 0.011;
    this.body.rotation.set(this.nod, 0, this.roll + sag);
    this.body.position.y = Math.sin(time * 31) * 0.006 + this.bounce * Math.abs(Math.sin(time * 19)) - this.squash * 0.06;
    for (const w of this.body.userData.wheels) w.rotation.x -= (sim.v * dt) / w.userData.r;
    this.khalasi.rotation.set(0, 0.35, 0.22 + Math.sin(time * 5) * 0.06 + this.roll);
    const slip = 1 - sim.grip;
    const hide = !sim.police.done && sim.police.s - sim.s < 16 && sim.v < 8;
    this.duck = damp(this.duck ?? 0, hide ? 1 : 0, 9, dt);
    this.grips.forEach((m, i) => {
      m.visible = i < sim.hanging;
      const [x, y, z, lean] = GRIPS[i];
      m.position.set(x + this.duck * 0.25, y, z);
      m.scale.y = 1 - this.duck * 0.45;
      const flap = (this.calm ? 0.02 : 0.05) + slip * 0.28;
      m.rotation.set(Math.sin(time * 7 + i * 2) * flap * 0.5, i === 5 ? 0 : -Math.PI / 2 + 0.3, 0);
      m.rotateX(0);
      m.rotation.z = 0;
      m.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), lean + slip * 0.45 + Math.sin(time * 9 + i) * flap * 0.5);
    });

    // Past the haze there is nothing to see, so do not draw it.
    for (const c of this.world.chunks) c.visible = c.userData.to > sim.s - 32 && c.userData.from < sim.s + 275;
    this.#syncTraffic(dt, time);
    this.#syncPeople(dt, time);
    for (const [i, ring] of this.world.rings.entries()) {
      const stop = sim.stops[i];
      ring.visible = stop.waiting > 0 && !(stop.visited && sim.atStop !== stop);
      ring.material.opacity = 0.2 + 0.14 * Math.sin(time * 5);
    }
    if (sim.boost > 0) for (const x of [-0.7, 0.7]) if (Math.random() < dt * 30) this.puff(sim.s - 2.7, sim.d + x, 0.35, '#ffb52e', 0.7, 0.4);
    if (sim.v > 6 && Math.random() < dt * 9) this.puff(sim.s - 2.6, sim.d + (Math.random() - 0.5) * 1.4, 0.15, '#cdb893', 0.8, 0.5);
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const t = Math.max(0, p.life / p.span);
      p.position.addScaledVector(p.vel, dt);
      p.scale.setScalar(p.size * (1.7 - t));
      p.material.opacity = t * 0.55;
    }
    this.#aim(dt, menu, time);
    this.gl.render(this.scene, this.camera);
  }

  #syncTraffic(dt, time) {
    const seen = new Set();
    for (const t of this.sim.traffic) {
      seen.add(t.id);
      let m = this.moving.get(t.id);
      if (!m) { m = makeTraffic[t.kind](t.look); m.rotation.order = 'YXZ'; this.moving.set(t.id, m); this.scene.add(m); }
      const lean = t.latV ?? 0;
      const p = this.between(t);
      place(m, p.s, p.d, 0, (t.dir < 0 ? Math.PI : 0) - Math.atan2(lean, Math.max(5, t.v)) * t.dir);
      m.rotation.x = pitch(p.s) * t.dir;
      m.rotation.z = t.kind === 'bike' ? -lean * 0.11 * t.dir : Math.sin(time * 14 + t.id) * 0.004;
      for (const w of m.userData.wheels) w.rotation.x -= (t.v * dt) / w.userData.r;
      m.userData.grips?.forEach((g, i) => { g.visible = i < Math.ceil(t.load / 3); });
    }
    for (const c of this.sim.cows) {
      if (c.s < this.sim.s - 40 || c.s > this.sim.s + 220) continue;
      seen.add(c.id);
      let m = this.moving.get(c.id);
      if (!m) { m = cow(c.id); m.face = c.turn; this.moving.set(c.id, m); this.scene.add(m); }
      let gap = c.turn - m.face;
      gap = Math.atan2(Math.sin(gap), Math.cos(gap));
      m.face += gap * Math.min(1, dt * 4);
      const p = this.between(c);
      place(m, p.s, p.d, Math.max(0, Math.min(1, (Math.abs(c.d) - HALF + 0.3) / 0.4)) * 0.17 + (c.walk > 0 ? Math.abs(Math.sin(time * 7)) * 0.05 : 0), m.face);
      m.rotation.z = c.walk > 0 ? Math.sin(time * 7) * 0.03 : 0;
    }
    for (const [id, m] of this.moving) if (!seen.has(id)) { this.scene.remove(m); this.moving.delete(id); }
  }

  #syncPeople(dt, time) {
    for (const line of this.queues) for (const m of line) {
      const near = Math.abs(m.home.s - this.sim.s) < 70;
      m.position.y = height(m.home.s) + 0.17 + (near ? Math.abs(Math.sin(time * 6 + m.home.hop)) * 0.12 : 0);
    }
    const at = (v) => (typeof v === 'function' ? v() : v);
    this.loose = this.loose.filter((l) => {
      l.t += dt;
      const k = Math.min(1, l.t / l.time);
      const s = THREE.MathUtils.lerp(at(l.from.s), at(l.to.s), ease(k));
      const d = THREE.MathUtils.lerp(at(l.from.d), at(l.to.d), ease(k));
      const floor = Math.abs(d) > HALF ? 0.17 : 0;
      const y = THREE.MathUtils.lerp(l.from.y ?? 0.17, l.to.y ?? floor, k) + Math.sin(k * Math.PI) * l.high;
      place(l.mesh, s, d, y, l.turn);
      if (l.spin) {
        // Tumble, sit up, then stand and wave a fist. Nobody is ever hurt.
        const down = l.t - l.time;
        l.mesh.rotateX(k < 1 ? -k * 6.28 : down < 0.9 ? 1.35 * (1 - ease(down / 0.9)) : 0);
        if (down > 0.9) l.mesh.position.y += Math.abs(Math.sin(l.t * 9)) * 0.16;
      }
      if (l.t < l.time + l.after) return true;
      this.scene.remove(l.mesh);
      return false;
    });
  }

  #aim(dt, menu, time) {
    const { camera, tall } = this;
    const sim = { s: this.at.s, d: this.at.d, v: this.sim.v, boost: this.sim.boost };
    const snap = !this.started;
    this.started = true;
    let wantEye, wantLook, fov;
    if (menu) {
      // Low and close on the door side, so the title shares the screen with the bus.
      const a = this.calm ? 0 : Math.sin(time * 0.25) * 0.5;
      const s = sim.s, wide = 1 - tall;
      wantEye = [centre(s) + sim.d - 2.1 - a * 0.3, height(s) + 1.7 + tall * 0.9, -s + 7.2 + tall * 1.6];
      wantLook = [centre(s) + sim.d - 2.1 * wide, height(s) + 1.5 - tall * 2.6, -s - 2];
      fov = 50 + tall * 12;
    } else {
      const back = 8.6 + tall * 2.2 + sim.v * 0.07;
      const s = sim.s - back;
      const d = sim.d * 0.78 - 0.55;
      wantEye = [centre(s) + d, height(s) + 4.3 + tall * 1.5, -s];
      const q = sim.s + 13;
      wantLook = [centre(q) + sim.d * 0.6, height(q) + 0.5 + tall * 0.4, -q];
      fov = 54 + tall * 10 + Math.max(0, sim.v) * 0.55 + (sim.boost > 0 ? 6 : 0);
    }
    const k = menu ? 3 : 9;
    if (snap) { this.eye.set(...wantEye); this.look.set(...wantLook); camera.fov = fov; }
    else {
      const step = 1 - Math.exp(-k * dt);
      this.eye.lerp(new THREE.Vector3(...wantEye), step);
      if (!menu) this.eye.z = damp(this.eye.z, wantEye[2], 16, dt);
      this.look.lerp(new THREE.Vector3(...wantLook), step);
      camera.fov = damp(camera.fov, fov, 4, dt);
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const shake = this.trauma ** 2 * (this.calm ? 0.12 : 0.42);
    camera.position.copy(this.eye).add(new THREE.Vector3(Math.sin(time * 61) * shake, Math.sin(time * 73 + 1) * shake, 0));
    camera.lookAt(this.look);
    camera.updateProjectionMatrix();
    this.far.position.set(camera.position.x, 0, camera.position.z);

    const [x, y, z] = [centre(sim.s) + sim.d, height(sim.s), -sim.s - 12];
    this.sun.position.set(x + 34, y + 44, z + 22);
    this.sun.target.position.set(x, y, z);
  }

  /** Screen position of a point beside the bus, for shouts and money. */
  screen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.bus.matrixWorld).project(this.camera);
    return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight];
  }
}
