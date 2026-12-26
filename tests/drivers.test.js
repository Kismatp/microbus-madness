import test from 'node:test';
import assert from 'node:assert/strict';
import { play, PLAYERS } from './bots.js';

test('every kind of driver reaches the end, and never leaves the road', () => {
  for (const p of Object.values(PLAYERS)) for (let seed = 1; seed < 7; seed++) { const { sim } = play(p, seed); assert.ok(sim.done); assert.ok(Math.abs(sim.d) <= 6.06 && Number.isFinite(sim.money)); }
});
