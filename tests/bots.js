// Pretend players. `skill` is how far ahead they look and how often they think.
import { Sim, BUS, RULES } from '../src/sim.js';

export const PLAYERS = {
  careful: { look: 45, think: 0.12, stops: true, greed: 18, smooth: 0.45 },
  average: { look: 30, think: 0.25, stops: true, greed: 18, smooth: 0.8 },
  seatsOnly: { look: 30, think: 0.25, stops: true, greed: 12, smooth: 0.8 },
  speeder: { look: 30, think: 0.25, stops: false, greed: 0, smooth: 1 },
  reckless: { look: 12, think: 0.4, stops: true, greed: 18, smooth: 1 },
  asleep: null,
};

export function play(player, seed, level = 0, dt = 1 / 60) {
  const sim = new Sim(seed, level);
  let target = sim.d;
  let next = 0;
  const log = [];
  while (!sim.done && sim.clock < 400) {
    let input = { steer: 0, brake: false, horn: false };
    if (player) {
      const stop = sim.stops.find((p) => p.s + 9 > sim.s && !(p.visited && (!p.waiting || sim.aboard >= player.greed)));
      const pulling = player.stops && stop && sim.aboard < player.greed + 3 && stop.s - sim.s < 45;
      if (sim.clock >= next) {
        next = sim.clock + player.think;
        const cost = (d) => {
          let c = Math.abs(d - sim.d) * 0.6 + (d > -0.5 ? 6 + d * 2 : 0);
          for (const o of [...sim.traffic, ...sim.cows.map((x) => ({ ...x, hw: 0.75, hl: 1.05, v: 0, dir: 1 }))]) {
            const gap = o.s - sim.s;
            if (gap < -4 || gap > player.look * (o.dir < 0 ? 1.6 : 1)) continue;
            const room = Math.abs(o.d - d) - o.hw - BUS.hw;
            if (room < 0.35) c += 60 / (1 + Math.max(0, gap) / 12);
          }
          for (const h of sim.holes) if (!h.hit && h.s > sim.s && h.s - sim.s < player.look * 0.7 && Math.abs(h.d - d) < 1.5) c += 5;
          return c;
        };
        const options = Array.from({ length: 23 }, (_, i) => -6 + i * 0.5);
        target = pulling ? -5.4 : options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      }
      input.steer = Math.max(-player.smooth, Math.min(player.smooth, (target - sim.d) * 0.7));
      if (pulling) {
        const togo = stop.s - 1 - sim.s;
        input.brake = togo < (sim.v * sim.v) / (2 * RULES.brake) + 1 && !(sim.d > -3.4 && sim.v < 2);
        if (Math.abs(stop.s - sim.s) < 9 && sim.v < 1) input.brake = true;
      }
      const block = sim.traffic.find((o) => o.dir > 0 && o.s > sim.s && o.s - sim.s < 9 && Math.abs(o.d - sim.d) < 1.9);
      if (block && sim.v > block.v + 1) input.brake = true;
      if (sim.hanging && !sim.police.done && sim.police.s - sim.s < 14 && sim.v > 7.5 && player.think < 0.3) input.brake = true;
      input.horn = Math.floor(sim.clock * 60) % 50 === 0;
    }
    sim.step(dt, input);
    log.push(...sim.events.splice(0));
  }
  return { sim, log };
}
