// The rules, with no drawing or sound, so they can be tested in Node.
import { LENGTH, HALF, STOPS, STOP_HALF, rng } from './route.js';

export const RULES = {
  time: 125, // seconds to reach Ratnapark
  seats: 12,
  door: 6, // how many more can hang on at the door
  fare: 25,
  lateFare: 10,
  early: 5, // rupees per second left
  close: 5, // rupees for squeezing past
  topSpeed: 17.5,
  gas: 6,
  brake: 15,
  win: 200, // for beating the rival
  bump: 50, // for knocking someone off his door
  policeSpeed: 8, // slower than this and the people on the door can duck
  fine: 150,
};
/** The drivers you race, in order. After the last one they come back faster. */
export const RIVALS = [
  { name: 'काले दाइ', colour: '#2b2a2b', band: '#f2c14e' },
  { name: 'फुच्चे', colour: '#d9447f', band: '#fff0c9' },
  { name: 'तुफान दिदी', colour: '#2f6fa8', band: '#ff8238' },
  { name: 'बुलेट काका', colour: '#b3261e', band: '#f1ede2' },
  { name: 'माइक्रो राजा', colour: '#6b2f8a', band: '#ffd54a' },
];
export const BUS = { hw: 0.95, hl: 2.5 };
export const KINDS = {
  bike: { hw: 0.4, hl: 1, speed: [9, 12] },
  taxi: { hw: 0.8, hl: 1.8, speed: [8, 10.5] },
  tempo: { hw: 0.75, hl: 1.6, speed: [6, 8] },
  bus: { hw: 1.2, hl: 4.4, speed: [7, 9] },
  truck: { hw: 1.2, hl: 3.6, speed: [6, 8] },
  rival: { hw: 0.95, hl: 2.5 },
};
const COW = { hw: 0.75, hl: 1.05 };
const LANES = [-1.95, -5.1]; // for our side; the oncoming side is a mirror image
const SIGHT = 245; // traffic is created out here, where the haze hides it
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class Sim {
  constructor(seed = 1, level = 0) {
    this.r = rng(seed);
    this.level = level;
    this.s = 0;
    this.d = -5;
    this.v = 0;
    this.latV = 0;
    this.time = RULES.time;
    this.clock = 0;
    this.money = 0;
    this.aboard = 0;
    this.carried = 0;
    this.fallen = 0;
    this.crashes = 0;
    this.grip = 1; // how well the people at the door are holding on
    this.safe = 0; // seconds until the next crash can count
    this.board = 0;
    this.done = false;
    this.late = false;
    this.nextId = 1;
    this.traffic = [];
    this.events = [];
    this.stops = STOPS.map((stop, i) => ({ ...stop, i, waiting: stop.crowd, leaving: i ? 3 : 0, visited: false }));

    const r = this.r;
    const clear = (s) => this.stops.every((p) => Math.abs(p.s - s) > 32);
    this.cows = [];
    for (let s = 210; s < LENGTH - 60; s += r.range(85, 130)) {
      if (clear(s)) this.cows.push({ id: this.nextId++, s, d: r.range(-5.4, -1), walk: 0, honks: 0, turn: r.next() * 6.28 });
    }
    this.holes = [];
    for (let s = 70; s < LENGTH - 30; s += r.range(26, 52)) {
      if (clear(s)) this.holes.push({ s, d: r.range(-5.8, 0), size: r.range(0.7, 1.05), hit: false });
    }
    for (let s = 45; s < SIGHT; s += r.range(30, 42)) this.#spawn(1, s);
    for (let s = 60; s < SIGHT; s += r.range(32, 45)) this.#spawn(-1, s);
    this.police = { s: this.r.pick([265, 555, 850]), done: false };
    this.combo = 0;
    this.comboFor = 0;
    this.boost = 0;
    this.shoves = 0;
    this.won = null;
    this.lead = 0; // 1 when we are in front, -1 when he is
    const k = KINDS.rival;
    this.rival = { id: this.nextId++, kind: 'rival', rival: true, dir: 1, s: 0.5, d: LANES[0], ps: 0.5, pd: LANES[0], goal: LANES[0], hw: k.hw, hl: k.hl, cruise: 14, v: 0, latV: 0, look: level % RIVALS.length, think: 0, hold: 0, stun: 0, waited: 0, yieldFor: 0, passed: true, hit: false, load: 0, took: 0, stop: 0, board: 0, sore: 0 };
    this.traffic.push(this.rival);
    this.#remember();
  }

  get hanging() { return Math.max(0, this.aboard - RULES.seats); }
  get full() { return this.aboard >= RULES.seats + RULES.door; }
  /** The next stop that still has people waiting. */
  get nextStop() { return this.stops.find((p) => p.s + STOP_HALF > this.s && !p.visited); }
  /** The stop the bus is standing in, if it has pulled in properly. */
  get atStop() { return this.stops.find((p) => Math.abs(p.s - this.s) < STOP_HALF && this.d < -3.3); }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  step(dt, input) {
    this.#remember();
    this.clock += dt;
    this.safe = Math.max(0, this.safe - dt);
    if (!this.done) {
      this.time -= dt;
      if (this.time <= 0 && !this.late) { this.late = true; this.emit('late'); }
      this.time = Math.max(0, this.time);
    }
    this.#drive(dt, this.done ? { steer: 0, brake: this.s > LENGTH + 14, horn: false } : input);
    this.comboFor -= dt;
    if (this.comboFor <= 0) this.combo = 0;
    this.boost = Math.max(0, this.boost - dt);
    this.#moveTraffic(dt);
    this.#race();
    this.#moveCows(dt);
    if (input.horn && !this.done) this.#horn();
    this.#bumps(dt);
    if (!this.done) {
      this.#crowd(dt);
      if (this.s >= LENGTH) this.#finish();
    }
  }

  /** Where everything was one step ago, so the view can draw smoothly between steps. */
  #remember() {
    for (const o of [this, ...this.traffic, ...this.cows]) { o.ps = o.s; o.pd = o.d; }
  }

  #drive(dt, { steer, brake }) {
    const top = RULES.topSpeed - this.aboard * 0.05 + (this.boost > 0 ? 5 : 0);
    const speed = this.v;
    if (this.v < 0) this.v = Math.min(0, this.v + 14 * dt); // rolling back after a crash
    else if (brake) this.v = Math.max(0, this.v - RULES.brake * dt);
    else if (this.v > top) this.v -= 6 * dt; // a boost fades, it does not stop dead
    else this.v = Math.min(top, this.v + RULES.gas * (1.15 - this.v / top) * dt * 1.3);

    const want = clamp(steer, -1, 1) * Math.min(7, Math.max(Math.abs(this.v) * 0.75, this.stuck > 0 ? 2.6 : 0)); // nose to nose, shuffle sideways
    this.stuck = Math.max(0, (this.stuck ?? 0) - dt);
    const before = this.latV;
    this.latV += (want - this.latV) * Math.min(1, 7 * dt);
    this.pull = (this.latV - before) / dt; // sideways and forward acceleration, for leaning
    this.push = (this.v - speed) / dt;
    const edge = HALF - BUS.hw;
    this.d = clamp(this.d + this.latV * dt, -edge, edge);
    this.s += this.v * dt;

    // Every change of direction tugs at the people on the door. Weaving hurts, one smooth move does not.
    this.grip = Math.min(1, this.grip + 0.2 * dt);
    if (this.hanging) this.#tug(Math.abs(this.latV - before) * 0.05 * Math.min(1, this.v / 12));
  }

  #tug(amount) {
    this.grip -= amount;
    if (this.grip > 0 || !this.hanging) return;
    this.grip = 0.55;
    this.#drop(1);
  }

  #drop(n) {
    const lost = Math.min(n, this.hanging);
    if (!lost) return;
    this.aboard -= lost;
    this.fallen += lost;
    this.emit('fall', { n: lost });
  }

  #spawn(dir, s) {
    const r = this.r;
    const kind = r.pick(['bike', 'bike', 'taxi', 'taxi', 'tempo', 'bus', 'truck']);
    const k = KINDS[kind];
    const goal = dir * r.pick(LANES);
    if (this.traffic.some((t) => Math.abs(t.s - s) < t.hl + k.hl + 7 && t.dir === dir) || this.cows.some((c) => Math.abs(c.s - s) < k.hl + 9)) return;
    const cruise = r.range(...k.speed) + (dir < 0 ? 2 : 0);
    this.traffic.push({ id: this.nextId++, kind, dir, s, d: goal, ps: s, pd: goal, goal, hw: k.hw, hl: k.hl, cruise, v: cruise, latV: 0, look: Math.floor(r.next() * 1000), think: r.next() * 0.4, hold: 0, stun: 0, waited: 0, yieldFor: 0, passed: false, hit: false });
  }

  #moveTraffic(dt) {
    this.traffic = this.traffic.filter((t) => t.rival || t.s > this.s - 48 && t.s < this.s + SIGHT + 50);
    const ahead = (dir) => this.traffic.filter((t) => t.dir === dir && t.s > this.s).length;
    if (ahead(1) < 7) this.#spawn(1, this.s + this.r.range(SIGHT, SIGHT + 25));
    if (ahead(-1) < 6) this.#spawn(-1, this.s + this.r.range(SIGHT, SIGHT + 25));
    // While we stand at a stop, traffic keeps coming from behind.
    this.behind = (this.behind ?? 3) - dt;
    if (this.behind < 0) { this.behind = this.r.range(2.5, 5); if (this.v < 3 && this.clock > 3) this.#spawn(1, this.s - 44); }

    const me = { s: this.s, d: this.d, goal: this.d, v: this.v, hw: BUS.hw, hl: BUS.hl, dir: 1, me: true };
    const cows = this.cows.map((c) => ({ s: c.s, d: c.d, goal: c.walk > 0 ? Math.max(-HALF, c.d - 2) : c.d, v: 0, hw: COW.hw, hl: COW.hl, dir: 0, cow: c }));
    const all = [me, ...cows, ...this.traffic];
    this.#planRival(this.rival, dt);
    for (const t of this.traffic) this.#steerTraffic(t, all.filter((o) => Math.abs(o.s - t.s) < 60), dt); // nobody reacts to anything further off
  }

  /** The rival wants the same passengers. He speeds up when behind and eases off when far ahead. */
  #planRival(t, dt) {
    const gap = t.s - this.s;
    t.sore = Math.max(0, t.sore - dt);
    t.cruise = 15.8 + Math.min(this.level, 9) * 0.35 - clamp(gap * 0.06, -2.6, 5) - (t.sore > 0 ? 7 : 0);
    t.limit = Infinity;
    if (t.s > LENGTH + 6) { t.goal = LANES[1]; t.limit = Math.max(0, (LENGTH + 34 - t.s) * 0.8); return; }
    const stop = this.stops[t.stop];
    if (!stop) return;
    const share = Math.min(stop.crowd - 1, 4 + Math.floor(this.level / 2));
    const togo = stop.s + 5 - t.s;
    // No room at the kerb, or standing about for nothing: drive on.
    const missed = togo < 9 && t.d > -3.3;
    t.idle = t.v < 0.5 && togo < 40 ? (t.idle ?? 0) + dt : 0;
    if (togo < -6 || missed || t.idle > 5 || !stop.waiting || t.took >= share) { t.stop++; t.took = 0; t.idle = 0; return; }
    if (togo > 55) return;
    if (t.hold <= 0) t.goal = LANES[1];
    t.limit = Math.sqrt(Math.max(0, togo) * 13);
    if (Math.abs(t.s - stop.s) > STOP_HALF || t.v > 0.8 || t.d > -3.3) return;
    t.board -= dt;
    if (t.board > 0) return;
    t.board = 0.5;
    t.took++;
    t.load++;
    stop.waiting--;
    this.emit('stolen', { stop, left: stop.waiting });
  }

  #race() {
    const t = this.rival;
    const gap = this.s - t.s;
    if (!this.done && this.won === null && t.s >= LENGTH) { this.won = false; this.emit('beaten'); }
    if (this.done || this.clock < 3) return;
    if (gap > 5 && this.lead !== 1) { if (this.lead) this.emit('ahead'); this.lead = 1; }
    if (gap < -5 && this.lead !== -1) { if (this.lead) this.emit('behind'); this.lead = -1; }
  }

  /** Metres of road between t and o, measured the way t is going. */
  #gap(t, o) { return (o.s - t.s) * t.dir - t.hl - o.hl; }

  #laneFree(t, lane, all) {
    return !all.some((o) => {
      if (o === t || (Math.abs(o.d - lane) > t.hw + o.hw + 0.3 && Math.abs(o.goal - lane) > t.hw + o.hw + 0.3)) return false;
      const gap = this.#gap(t, o);
      const behind = -gap - 2 * (t.hl + o.hl);
      return gap > 0 ? gap < 13 : behind < (o.dir === t.dir ? 5 + Math.max(0, o.v - t.v) * 2 : 1);
    });
  }

  #steerTraffic(t, all, dt) {
    t.yieldFor = Math.max(0, t.yieldFor - dt);
    t.hold -= dt;
    t.think -= dt;
    t.stun = Math.max(0, t.stun - dt);

    // Who is in the way? Look along the whole strip between here and the lane we want.
    let speed = t.stun ? 0 : Math.min(t.cruise, t.limit ?? Infinity);
    let blocker = null;
    let nearest = Infinity;
    let beast = null; // a cow that has us standing still
    const lo = Math.min(t.d, t.goal) - t.hw - 0.2;
    const hi = Math.max(t.d, t.goal) + t.hw + 0.2;
    for (const o of all) {
      if (o === t) continue;
      if (o.me && t.dir < 0 && this.v > 3 && !t.hit) continue; // oncoming drivers expect you to move
      if (Math.max(o.d, o.goal) + o.hw < lo || Math.min(o.d, o.goal) - o.hw > hi) continue;
      const gap = this.#gap(t, o);
      if (gap < -Math.min(t.hl, o.hl) || gap > 40) continue;
      const lead = o.dir === t.dir ? Math.max(0, o.v) : 0;
      let limit = Math.max(0, lead + (gap - (o.cow ? 4.5 : 2.5)) * 0.8);
      const inLane = Math.abs(o.goal - t.goal) < t.hw + o.hw + 0.1;
      if (!inLane && lead < 1 && gap > 1) limit = Math.max(limit, 2.4); // already turning past it: creep
      speed = Math.min(speed, limit);
      if (o.cow && limit < 0.5) beast = o.cow;
      if (gap < nearest && inLane && lead < t.cruise - 1) { nearest = gap; blocker = o; }
      if (t.rival && inLane && o.think !== undefined && gap < 24 && o.yieldFor <= 0) { o.yieldFor = 2; o.yieldTo = t.goal; o.hold = 0; } // he leans on the horn
    }

    // Decide about lanes a few times a second, then stick with the choice.
    if (t.think <= 0) {
      t.think = t.rival ? 0.15 : 0.35;
      const other = t.dir * LANES[Math.abs(t.goal) < 3.5 ? 1 : 0];
      const wants = (blocker && nearest < 10 + t.v) || (t.yieldFor > 0 && Math.abs((t.yieldTo ?? this.d) - t.goal) < 2);
      if (wants && t.hold <= 0 && this.#laneFree(t, other, all)) { t.goal = other; t.hold = t.rival ? 1.2 : 2.5; }
    }
    // Nobody waits behind a cow for ever.
    t.waited = t.v < 0.3 && !t.stun ? t.waited + dt : 0;
    if (t.waited > 1.5 && beast && beast.walk <= 0) this.#shoo(beast);
    // A lane change that is going nowhere is given up, so two of them cannot block each other.
    if (t.waited > 3 && Math.abs(t.goal - t.d) > 1.7) { t.goal = t.dir * LANES[Math.abs(t.d) < 3.5 ? 0 : 1]; t.waited = 0; }

    // After a head-on the other driver backs up to let you out.
    if (t.stun && !all.some((o) => o !== t && !o.me && (o.s - t.s) * t.dir < 0 && Math.abs(o.s - t.s) < t.hl + o.hl + 1 && Math.abs(o.d - t.d) < t.hw + o.hw)) { t.s -= t.dir * 2.6 * dt; return; }

    t.v = Math.max(0, t.v + clamp(speed - t.v, -13 * dt, (t.rival ? 6.5 : 3.5) * dt));
    // Wheels only move a vehicle sideways while it rolls forwards.
    const reach = Math.min(t.rival ? 3.4 : 2.3, t.v * 0.85);
    t.latV += clamp(clamp((t.goal - t.d) * 1.5, -reach, reach) - t.latV, -6 * dt, 6 * dt);
    for (const o of all) { // ease off before touching whoever is alongside
      if (o === t || Math.abs(o.s - t.s) > t.hl + o.hl + 1 || Math.sign(o.d - t.d) !== Math.sign(t.latV)) continue;
      const room = Math.max(0, Math.abs(o.d - t.d) - t.hw - o.hw - 0.14) * 4;
      if (Math.abs(t.latV) > room) t.latV = Math.sign(t.latV) * Math.max(room, Math.abs(t.latV) - (t.rival ? 20 : 9) * dt);
    }
    let d = t.d + t.latV * dt;
    let s = t.s + t.v * t.dir * dt;
    for (const o of all) {
      if (o === t) continue;
      const wide = t.hw + o.hw + 0.12;
      const long = t.hl + o.hl;
      if (Math.abs(o.s - s) < long && Math.abs(o.d - d) < wide && Math.abs(o.d - d) < Math.abs(o.d - t.d)) { d = t.d; t.latV *= 0.8; }
      if (o.me && t.dir < 0) continue;
      const gap = this.#gap(t, o);
      if (Math.abs(o.d - d) < wide - 0.1 && gap >= -0.6 && (o.s - s) * t.dir < long + 0.2) { s = t.s; t.v = Math.min(t.v, Math.max(0, o.dir === t.dir ? o.v : 0)); }
    }
    t.d = d;
    t.s = s;
  }

  #moveCows(dt) {
    for (const c of this.cows) {
      if (c.walk <= 0) continue;
      const near = (o) => Math.abs(o.s - c.s) < o.hl + COW.hl + 0.4 && o.d < c.d && c.d - o.d < o.hw + COW.hw + 0.5;
      if (this.traffic.some(near) || near({ s: this.s, d: this.d, hw: BUS.hw, hl: BUS.hl })) { c.s += 3 * dt; c.turn = 0; continue; } // trot ahead until there is room to cross
      c.turn = Math.PI / 2;
      c.d -= 1.9 * dt;
      if (c.d < -HALF - 1.3) c.walk = 0;
    }
  }

  #shoo(cow) {
    cow.walk = 1; // always to the footpath on our side
    cow.turn = Math.PI / 2;
  }

  #horn() {
    this.emit('horn');
    for (const t of this.traffic) {
      const gap = t.s - this.s;
      if (t.dir > 0 && gap > 0 && gap < 32 && Math.abs(t.d - this.d) < 2.4) { t.yieldFor = 3.5; t.yieldTo = this.d; t.hold = 0; }
    }
    for (const c of this.cows) {
      const gap = c.s - this.s;
      if (gap < 0 || gap > 30 || c.walk > 0) continue;
      // Cows do not care. By the third honk they are bored enough to leave.
      if (++c.honks >= 3) { c.honks = 0; this.#shoo(c); } else this.emit('ignored', { cow: c });
    }
  }

  #bumps() {
    if (!this.police.done && this.s > this.police.s) {
      this.police.done = true;
      if (this.hanging && this.v > RULES.policeSpeed) {
        const amount = Math.min(this.money, RULES.fine);
        this.money -= amount;
        this.fined = amount;
        this.emit('fine', { amount });
      } else if (this.hanging) this.emit('ducked');
    }
    for (const h of this.holes) {
      if (h.hit || Math.abs(h.s - this.s) > 1.6 || Math.abs(h.d - this.d) > BUS.hw + h.size * 0.35 || this.v < 5) continue;
      h.hit = true;
      this.v *= 0.86;
      this.emit('pothole');
      this.#tug(0.5);
    }
    for (const c of this.cows) {
      if (Math.abs(c.s - this.s) > BUS.hl + COW.hl || Math.abs(c.d - this.d) > BUS.hw + COW.hw - 0.1) continue;
      if (c.s < this.s) continue;
      if (!c.hit) { this.#crash('cow', c.s, c.d); this.v = -7; }
      c.hit = true; // one bump each, after that we just wait behind it
      this.#shoo(c);
      this.v = Math.min(this.v, 2);
      this.stuck = 0.4;
      this.s = Math.min(this.s, c.s - BUS.hl - COW.hl);
    }
    for (const t of this.traffic) {
      const gs = Math.abs(t.s - this.s) - BUS.hl - t.hl;
      const gd = Math.abs(t.d - this.d) - BUS.hw - t.hw;
      if (gs < 0 && gd < 0.6 && !t.passed && !t.hit && gd > 0 && Math.abs(this.v - t.v * t.dir) > 6 && this.v > 9) {
        t.passed = true;
        if (!this.done) {
          // Each one in a row is worth more, and every third gives a burst of speed.
          this.combo++;
          this.comboFor = 6;
          const amount = RULES.close * Math.min(5, this.combo);
          this.money += amount;
          this.emit('close', { amount, combo: this.combo });
          if (this.combo % 3 === 0) { this.boost = 3; this.emit('boost'); }
        }
      }
      if (gs > 0 || gd > 0) continue;
      const away = Math.sign(this.d - t.d) || -1;
      const rammed = t.s < this.s && t.dir > 0; // they ran into us: no harm done
      const swipe = gd > -0.55 || -gd < -gs;
      if (t.rival) {
        // Rubbing against the rival shakes people off both doors. Only a real shove counts.
        if (swipe && !t.sore && !this.done && this.latV * -away > 1.5) {
          t.sore = 2.2;
          this.shoves++;
          const fell = t.load > 0;
          if (fell) { t.load--; this.money += RULES.bump; }
          this.latV = away * 2.5;
          this.emit('bump', { fell, amount: RULES.bump });
          this.#tug(0.35);
        }
      } else if (!rammed && !this.safe && !this.done && !t.hit && gd < -0.04) { // each vehicle only counts once
        t.hit = true;
        this.#crash(t.kind, t.s, t.d);
        if (swipe) { this.latV = away * 4; this.v *= 0.6; } else { this.v = t.dir > 0 ? Math.min(this.v, t.v) * 0.3 : -6; t.stun = t.dir > 0 ? 0 : 1.6; }
        if (t.dir < 0 && !swipe) t.v = 0;
      }
      // Never leave two vehicles inside each other.
      if (rammed && !swipe) { t.s += gs; t.v = Math.min(t.v, Math.max(0, this.v)); }
      else if (swipe) {
        const edge = HALF - BUS.hw;
        const to = clamp(this.d - away * gd, -edge, edge);
        // Caught between two vehicles there is no room sideways, so slide out backwards.
        if (t.dir > 0 && t.s > this.s && this.traffic.some((o) => o !== t && Math.abs(o.s - this.s) < o.hl + BUS.hl && Math.abs(o.d - to) < o.hw + BUS.hw)) {
          this.v = Math.min(this.v, t.v * 0.7);
          this.s -= Math.min(-gs, 0.15);
          continue;
        }
        const left = Math.abs(gd) - Math.abs(to - this.d);
        this.d = to;
        t.d -= away * Math.max(0, left);
        if (Math.sign(this.latV) === -away) this.latV = 0;
        if (Math.sign(t.latV) === away) t.latV = 0;
      } else { this.stuck = 0.4; this.s += this.s < t.s ? gs : -gs; this.v = Math.min(this.v, Math.max(0, t.v * t.dir)); }
    }
  }

  #crash(what, s, d) {
    this.safe = 1.3;
    this.combo = 0;
    this.boost = 0;
    this.crashes++;
    this.emit('crash', { what, s, d, speed: this.v });
    this.#drop(2);
    this.grip = Math.max(0.4, this.grip - 0.3);
  }

  #crowd(dt) {
    const stop = this.atStop;
    if (!stop || Math.abs(this.v) > 0.8) { this.board = 0.15; return; }
    if (!stop.visited) { stop.visited = true; this.emit('pulledIn', { stop }); }
    this.board -= dt;
    if (this.board > 0) return;
    if (stop.leaving && this.aboard) {
      stop.leaving--;
      this.aboard--;
      this.carried++;
      this.#pay(1, stop);
      this.board = 0.3;
    } else if (stop.waiting && !this.full) {
      stop.waiting--;
      this.aboard++;
      this.board = 0.36;
      this.emit('board', { stop, left: stop.waiting, hanging: this.hanging > 0 });
      if (!stop.waiting || this.full) this.emit('ready', { full: this.full });
    }
  }

  #pay(n, stop) {
    const amount = n * (this.late ? RULES.lateFare : RULES.fare);
    this.money += amount;
    this.emit('paid', { amount, n, stop });
  }

  #finish() {
    this.done = true;
    if (this.won === null) this.won = true;
    if (this.won) this.money += RULES.win;
    const n = this.aboard;
    const bonus = this.late || !(this.carried + n) ? 0 : Math.floor(this.time) * RULES.early;
    const fares = n * (this.late ? RULES.lateFare : RULES.fare);
    this.carried += n;
    this.money += fares + bonus;
    this.emit('finish', { n, fares, bonus, won: this.won });
  }
}
