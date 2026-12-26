// Dev only: drives the running page with simple rules until the clock says `at` seconds.
import { BUS, RULES } from '../src/sim.js';
export function drive(game, at) {
  const { sim, view, tick, keys } = game;
  const draw = view.gl.render;
  view.gl.render = () => {};
  while (sim.clock < at && !sim.done) {
    const stop = sim.stops.find((p) => p.s + 9 > sim.s && !(p.visited && (!p.waiting || sim.full)));
    const pulling = stop && !sim.full && stop.s - sim.s < 45;
    let target = -5.4;
    if (!pulling) {
      const cost = (d) => {
        let c = Math.abs(d - sim.d) * 0.6 + (d > -0.5 ? 6 + d * 2 : 0);
        for (const o of [...sim.traffic, ...sim.cows.map((x) => ({ ...x, hw: 0.75, dir: 1 }))]) {
          const gap = o.s - sim.s;
          if (gap > -4 && gap < (o.dir < 0 ? 60 : 38) && Math.abs(o.d - d) - o.hw - BUS.hw < 0.35) c += 60 / (1 + Math.max(0, gap) / 12);
        }
        return c;
      };
      for (let d = -6; d <= 5; d += 0.5) if (cost(d) < cost(target)) target = d;
    }
    keys.clear();
    if (Math.abs(target - sim.d) > 0.4) keys.add(target > sim.d ? 'ArrowRight' : 'ArrowLeft');
    if (pulling && (stop.s - 1 - sim.s < (sim.v * sim.v) / (2 * RULES.brake) + 1 || (Math.abs(stop.s - sim.s) < 9 && sim.v < 1)) && !(sim.d > -3.4 && sim.v < 2)) keys.add('ArrowDown');
    tick(1 / 60);
  }
  view.gl.render = draw;
  tick(1 / 60);
  return { s: Math.round(sim.s), d: +sim.d.toFixed(1), v: +sim.v.toFixed(1), aboard: sim.aboard, money: sim.money, crashes: sim.crashes, fell: sim.fallen, calls: view.gl.info.render.calls, tris: view.gl.info.render.triangles };
}
