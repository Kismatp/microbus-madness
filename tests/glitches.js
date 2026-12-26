// Counts the things a player would call a glitch.
import { play, PLAYERS } from './bots.js';
import { Sim, BUS } from '../src/sim.js';

export function glitches(player, seed) {
  const n = { overlap: 0, throughBus: 0, throughCow: 0, wobble: 0, jerk: 0, popIn: 0, vehicles: 0, seconds: 0 };
  const was = new Map();
  const step = Sim.prototype.step;
  Sim.prototype.step = function (dt, input) {
    step.call(this, dt, input);
    n.seconds += dt;
    const list = this.traffic;
    const hits = (a, b, bw, bl) => Math.abs(a.s - b.s) < a.hl + bl - 0.15 && Math.abs(a.d - b.d) < a.hw + bw - 0.1;
    list.forEach((t, i) => {
      for (let j = i + 1; j < list.length; j++) if (hits(t, list[j], list[j].hw, list[j].hl)) n.overlap += dt;
      if (hits(t, this, BUS.hw, BUS.hl)) n.throughBus += dt;
      for (const c of this.cows) if (hits(t, c, 0.75, 1.05)) n.throughCow += dt;
      const p = was.get(t.id);
      if (!p) { n.vehicles++; if (this.clock > 0.1 && t.s - this.s > -20 && t.s - this.s < 235) n.popIn++; }
      else {
        const lat = (t.d - p.d) / dt;
        const v = (t.s - p.s) / dt;
        // Being pushed by the bus is meant to move a vehicle suddenly; anything else is a twitch.
        const pushed = t.sore > 0 || (Math.abs(t.s - this.s) < t.hl + BUS.hl + 0.4 && Math.abs(t.d - this.d) < t.hw + BUS.hw + 0.3);
        if (!t.hit && !pushed && Math.abs(lat - p.lat) > 0.8 && p.lat !== undefined) n.wobble++;
        if (p.v !== undefined && !pushed && Math.abs(v - p.v) > 1.2) n.jerk++;
        p.lat = lat; p.v = v;
      }
      was.set(t.id, { d: t.d, s: t.s, lat: p?.lat, v: p?.v });
    });
  };
  play(player, seed);
  Sim.prototype.step = step;
  return n;
}
if (process.argv[1]?.endsWith('glitches.js')) {
  const sum = {};
  for (let seed = 1; seed <= 5; seed++) for (const [k, v] of Object.entries(glitches(PLAYERS.average, seed))) sum[k] = (sum[k] ?? 0) + v;
  for (const k in sum) sum[k] = +(sum[k] / 5).toFixed(2);
  console.log('per trip:', sum);
}
