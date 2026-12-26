import test from 'node:test';
import assert from 'node:assert/strict';
import { play, PLAYERS } from './bots.js';

test('no trip gets stuck, whoever is driving', () => {
  for (const [p, seed] of [['careful', 2], ['careful', 7], ['careful', 10], ['average', 2]]) {
    const { sim } = play(PLAYERS[p], seed);
    assert.ok(sim.clock < 145, `${p} ${seed} took ${sim.clock.toFixed(0)} s`);
  }
});
