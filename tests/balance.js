import { play, PLAYERS } from './bots.js';
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const only = process.argv[2]; // `node tests/balance.js careful` runs one, so several can run side by side
for (const [name, player] of Object.entries(PLAYERS)) {
  if (only && only !== name) continue;
  const runs = Array.from({ length: 12 }, (_, i) => play(player, i + 1).sim);
  const col = (f) => mean(runs.map(f)).toFixed(1).padStart(7);
  console.log(name.padEnd(10), 'money', col((s) => s.money), 'secs', col((s) => s.clock), 'carried', col((s) => s.carried), 'fell', col((s) => s.fallen), 'crashes', col((s) => s.crashes), 'late%', col((s) => s.late * 100));
}
