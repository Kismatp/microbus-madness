import test from 'node:test';
import assert from 'node:assert/strict';
import { play, PLAYERS } from './bots.js';

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test('packing the bus pays better than seats only, which beats driving empty', () => {
  const pay = (p) => mean(Array.from({ length: 12 }, (_, i) => play(p, i + 20).sim.money));
  const [full, seats, none] = [pay(PLAYERS.average), pay(PLAYERS.seatsOnly), pay(PLAYERS.speeder)];
  assert.ok(full > seats * 1.1 && seats > none * 3, `${full} ${seats} ${none}`);
});
