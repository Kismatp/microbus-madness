import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, RULES } from '../src/sim.js';
import { LENGTH, STOPS } from '../src/route.js';
import { play, PLAYERS } from './bots.js';

const go = (sim, seconds, input = {}) => { for (let i = 0; i < seconds * 60; i++) sim.step(1 / 60, { steer: 0, brake: false, horn: false, ...(typeof input === 'function' ? input(i / 60) : input) }); };
const empty = () => { const s = new Sim(3); s.traffic = []; s.cows = []; s.holes = []; return s; };
const parked = (i = 0) => { const s = empty(); s.s = STOPS[i].s; s.d = -5; return s; };

test('the same seed and driving give the same trip', () => {
  const [a, b] = [play(PLAYERS.average, 5).sim, play(PLAYERS.average, 5).sim];
  assert.deepEqual([a.money, a.clock, a.fallen], [b.money, b.clock, b.fallen]);
});
test('people board only when the bus has stopped inside the box on the left', () => {
  const s = parked(); go(s, 4, { brake: true }); assert.equal(s.aboard, STOPS[0].crowd);
  const wrong = parked(); wrong.d = 2; go(wrong, 4, { brake: true }); assert.equal(wrong.aboard, 0);
});
test('the bus never takes more than seats plus door', () => {
  const s = parked(1); s.aboard = 17; s.stops[1].leaving = 0;
  go(s, 6, { brake: true }); assert.equal(s.aboard, RULES.seats + RULES.door); assert.ok(s.full);
});
test('people getting off pay the fare', () => {
  const s = parked(1); s.aboard = 5; s.stops[1].waiting = 0;
  go(s, 3, { brake: true }); assert.equal(s.aboard, 2); assert.equal(s.money, 3 * RULES.fare);
});
test('weaving throws people off the door, and one lane change does not', () => {
  const weave = empty(); weave.aboard = 18; weave.v = 16;
  go(weave, 5, (t) => ({ steer: Math.floor(t / 0.6) % 2 ? 1 : -1 })); assert.ok(weave.fallen >= 2, `${weave.fallen}`);
  const once = empty(); once.aboard = 18; once.v = 16;
  go(once, 5, (t) => ({ steer: t < 0.5 ? 0.8 : 0 })); assert.equal(once.fallen, 0);
});
test('people in seats never fall', () => {
  const s = empty(); s.aboard = 12; s.v = 16;
  go(s, 8, (t) => ({ steer: Math.floor(t / 0.5) % 2 ? 1 : -1 })); assert.equal(s.aboard, 12);
});
test('hitting a cow costs time, and the cow walks away', () => {
  const s = empty(); s.d = -3; s.v = 15; s.cows = [{ id: 1, s: 20, d: -3, walk: 0, honks: 0, turn: 0 }];
  go(s, 1.2); assert.equal(s.crashes, 1); go(s, 6); assert.equal(s.crashes, 1); assert.ok(s.s > 40);
});
test('a cow ignores two honks and leaves on the third', () => {
  const s = empty(); s.cows = [{ id: 1, s: 20, d: -3, walk: 0, honks: 0, turn: 0 }];
  s.step(1 / 60, { horn: true }); s.step(1 / 60, { horn: true }); assert.equal(s.cows[0].walk, 0);
  s.step(1 / 60, { horn: true }); assert.ok(s.cows[0].walk > 0);
});
test('arriving late cuts the fare and the bonus', () => {
  const trip = (time) => { const s = empty(); s.aboard = 10; s.s = LENGTH - 5; s.v = 10; s.time = time; s.rival.s = LENGTH + 1; go(s, 2); return s.money; };
  assert.equal(trip(0.01), 10 * RULES.lateFare);
  assert.ok(trip(30) >= 10 * RULES.fare + 25 * RULES.early);
});
test('the rival reaches a stop first and takes passengers you could have had', () => {
  const s = new Sim(3); s.cows = []; s.holes = []; s.traffic = [s.rival];
  const crowd = s.stops[0].waiting;
  s.d = 6; s.s = -60;
  for (let i = 0; i < 60 * 30; i++) { s.s = -60; s.v = 0; s.step(1 / 60, { steer: 0, brake: true, horn: false }); }
  assert.ok(s.rival.load > 0 && s.stops[0].waiting < crowd, `${s.rival.load} ${s.stops[0].waiting}`);
});
test('whoever is ahead at the end wins, and only the winner gets the bonus', () => {
  const end = (gap) => { const s = empty(); s.rival.s = LENGTH - 6 - gap; s.s = LENGTH - 5; s.v = 15; s.time = 0.01; go(s, 1); return s; };
  const [won, lost] = [end(80), end(-20)];
  assert.ok(won.won && !lost.won);
  assert.equal(won.money - lost.money, RULES.win);
});
test('shoving the rival can knock a passenger off his door, and it only pays when one falls', () => {
  for (const load of [3, 0]) {
    const s = empty();
    const r = s.rival;
    s.traffic = [r]; s.s = 60; s.d = 0; s.v = 14; r.s = 60; r.d = -3; r.goal = -3; r.v = 14; r.load = load;
    const log = [];
    for (let i = 0; i < 60; i++) { s.step(1 / 60, { steer: -1, brake: false, horn: false }); log.push(...s.events.splice(0)); }
    const hit = log.find((e) => e.type === 'bump');
    assert.ok(hit, 'no bump');
    assert.equal(hit.fell, load > 0);
    assert.equal(s.money, load ? RULES.bump : 0);
  }
});
test('the police fine a fast bus with people on the door, and nobody else', () => {
  const past = (aboard, v) => { const s = empty(); s.aboard = aboard; s.money = 500; s.s = s.police.s - 1; s.v = v; go(s, 0.5, { brake: v < 9 }); return s.money; };
  assert.equal(past(15, 15), 500 - RULES.fine);
  assert.equal(past(15, 7), 500);
  assert.equal(past(12, 15), 500);
});
test('three close calls in a row give a burst of speed', () => {
  const s = empty();
  s.s = 40; s.d = 0; s.v = 16;
  s.traffic = [1, 2, 3].map((i) => ({ ...s.rival, id: 900 + i, kind: 'taxi', rival: false, passed: false, dir: 1, s: 40 + i * 14, d: 2.1, goal: 2.1, v: 0, cruise: 0, hw: 0.8, hl: 2 }));
  const log = [];
  for (let i = 0; i < 60 * 5; i++) { s.step(1 / 60, { steer: 0, brake: false, horn: false }); log.push(...s.events.splice(0)); }
  const close = log.filter((e) => e.type === 'close');
  assert.deepEqual(close.map((e) => e.combo), [1, 2, 3], JSON.stringify(log.map((e) => e.type)));
  assert.equal(log.filter((e) => e.type === 'boost').length, 1);
});
