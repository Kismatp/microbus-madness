import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYERS } from './bots.js';
import { glitches } from './glitches.js';

test('vehicles do not drive through each other, twitch, or appear out of nowhere', () => {
  for (const seed of [2, 9]) {
    const g = glitches(PLAYERS.average, seed);
    assert.ok(g.overlap < 0.2 && g.throughBus < 0.2 && g.throughCow < 0.2, JSON.stringify(g));
    assert.ok(g.wobble === 0 && g.popIn === 0, JSON.stringify(g));
  }
});
