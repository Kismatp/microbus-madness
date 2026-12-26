import '@fontsource/yatra-one';
import '@fontsource/mukta/500.css';
import '@fontsource/mukta/800.css';
import './style.css';
import { Sim, RULES, RIVALS } from './sim.js';
import { LENGTH, STOPS } from './route.js';
import { View } from './view.js';
import { Sound } from './audio.js';
import { openRecorder } from './recorder.js';
import { all } from './own.js';

const $ = (id) => document.getElementById(id);
const sound = new Sound();
const input = { steer: 0, brake: false, horn: false };
const keys = new Set();
let sim, view, state = 'loading', wheel = 0, freeze = 0, seed = 7, touchBrake = false, drag = null, honkAt = 0;
let best = 0;
let level = 0; // how many rivals have been beaten
try { best = Number(localStorage.getItem('microbus-best')) || 0; level = Number(localStorage.getItem('microbus-level')) || 0; } catch { /* private window */ }
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* fine */ } };
const rival = () => RIVALS[level % RIVALS.length];

const show = (name) => { state = name; document.body.dataset.screen = name; };

// ---- on-screen words ----
let shoutTimer;
function shout(text, time = 1500) {
  const el = $('shout');
  el.textContent = text;
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(shoutTimer);
  shoutTimer = setTimeout(() => el.classList.remove('on'), time);
}
function pop(text, kind, x = 2.6, y = 1.8) {
  const el = document.createElement('b');
  el.className = `pop ${kind}`;
  el.textContent = text;
  const [px, py] = view.screen(x, y, 0);
  el.style.left = `${Math.min(innerWidth - 70, Math.max(70, px))}px`;
  el.style.top = `${py}px`;
  $('pops').append(el);
  setTimeout(() => el.remove(), 900);
}

const FUNNY = new Set(['squeeze', 'chat', 'moo', 'ahead', 'crash']);
let talkAt = 0; // when to fill a silence
function say(key, chance = 1) {
  if (Math.random() > chance) return;
  const line = sound.say(key);
  if (!line) return;
  talkAt = sim.clock + 9 + Math.random() * 6;
  // The passengers find some of it funny.
  if (FUNNY.has(key) && sim.aboard > 2 && Math.random() < 0.45) setTimeout(() => { if (state === 'play') sound.laugh(); }, line.length * 1000 + 80);
  if (line.text) shout(line.text, Math.max(1300, line.length * 1000 + 200));
}

const REACT = {
  horn: () => sound.horn(),
  ignored: ({ cow }) => { sound.moo(); if (cow.honks === 1) setTimeout(() => say('moo'), 700); },
  pulledIn: () => say('stop'),
  board: ({ hanging }) => { sound.hop(); if (hanging) say('squeeze', 0.6); },
  ready: () => { sound.slap(); say('go'); },
  stolen: ({ left, stop }) => { if (left === stop.crowd - 1 && !sim.atStop) pop(`${rival().name} is taking your passengers!`, 'bad', 0, 3.6); },
  paid: ({ amount }) => { sound.coin(); pop(`+रू${amount}`, 'good'); say('paid', 0.35); },
  close: ({ amount, combo }) => { sound.beep(); pop(combo > 1 ? `Close ×${combo} +रू${amount}` : `Close +रू${amount}`, 'good'); say('close', 0.3); },
  boost: () => { pop('Speed boost!', 'boost', 0, 3.4); sound.slap(); },
  bump: ({ amount, fell }) => { sound.thud(); sound.laugh(); pop(fell ? `One of his fell off! +रू${amount}` : 'Bump!', 'good', 0, 3.4); },
  ahead: () => say('ahead'),
  behind: () => { sound.beep(); say('behind'); },
  ducked: () => { pop('They ducked. No fine!', 'good', 0, 3.4); sound.laugh(); },
  fine: ({ amount }) => { say('fine'); pop(`Police fine −रू${amount}`, 'bad', 0, 3.4); },
  beaten: () => { pop(`${rival().name} got there first`, 'bad', 0, 3.6); },
  fall: ({ n }) => { pop(n > 1 ? `${n} fell off` : 'One fell off', 'bad', -2.2, 1.2); say('fall'); if (Math.random() < 0.5) setTimeout(() => sound.laugh(), 900); },
  pothole: () => { sound.thud(); if (sim.aboard) say('pothole', 0.6); },
  crash: ({ what }) => { sound.crash(); freeze = 0.06; if (what === 'cow') sound.moo(); setTimeout(() => say(what === 'cow' ? 'cow' : 'crash'), what === 'cow' ? 900 : 350); },
  late: () => say('late'),
  finish: ({ bonus, won }) => { say(won ? 'win' : 'lose'); if (won) sound.clap(); ending = { at: sim.clock + 3, bonus }; },
};

let policeWarned = false;
function newGame() {
  sim = new Sim(seed, level);
  policeWarned = false;
  view.reset(sim);
  wheel = 0;
  ending = null;
  document.documentElement.style.setProperty('--rival', rival().colour);
  document.documentElement.style.setProperty('--rival-band', rival().band);
  $('m-rival').textContent = rival().name;
  $('m-count').textContent = level ? `Rivals beaten: ${level}` : 'Your first rival';
  $('stops').replaceChildren(...STOPS.map((s) => { const i = document.createElement('i'); i.style.left = `${(s.s / LENGTH) * 100}%`; return i; }));
}
function start() {
  const first = !sound.ctx;
  sound.unlock();
  if (first) all().then((clips) => sound.setOwn(clips));
  if (state !== 'menu') { seed = 1 + Math.floor(Math.random() * 1e6); newGame(); }
  show('play');
  sound.ready?.then(() => { if (state === 'play') sound.slap(); });
  talkAt = 12;
  // The clips need a moment to load after the first tap.
  setTimeout(() => { if (state === 'play') say('start'); }, 700);
}
let ending = null; // counted on the game's own clock, so pausing here cannot lose the result
function results(bonus) {
  ending = null;
  const record = sim.money > best;
  if (record) { best = sim.money; keep('microbus-best', best); }
  const loser = rival().name;
  if (sim.won) { level++; keep('microbus-level', level); }
  $('r-title').textContent = sim.won ? `You beat ${loser}!` : `${loser} got there first`;
  $('r-money').textContent = `रू${sim.money}`;
  $('r-best').textContent = record ? 'Your best yet' : `Your best is रू${best}`;
  $('r-win').textContent = `रू${sim.won ? RULES.win : 0}`;
  $('r-carried').textContent = sim.carried;
  $('r-fallen').textContent = sim.fallen;
  $('r-bonus').textContent = `रू${bonus}`;
  $('again').textContent = sim.won ? `Race ${rival().name} next` : 'Race him again';
  $('ladder').replaceChildren(...RIVALS.map((x, i) => { const e = document.createElement('i'); const at = level % RIVALS.length; e.textContent = x.name; e.className = level >= RIVALS.length || i < at ? 'beaten' : ''; if (i === at) e.className = 'next'; return e; }));
  show('over');
  $('over').scrollTop = 0;
  $('again').focus({ preventScroll: true });
}
function pause(on) {
  if (on && state === 'play') { show('pause'); sound.suspend(true); $('resume').focus(); }
  else if (!on && state === 'pause') { show('play'); sound.suspend(false); }
}

// ---- heads-up display ----
const last = {};
const put = (id, text) => { if (last[id] !== text) { last[id] = text; $(id).textContent = text; } };
$('seats').replaceChildren(...Array.from({ length: RULES.seats + RULES.door }, (_, i) => { const e = document.createElement('i'); if (i >= RULES.seats) e.className = 'door'; return e; }));
function hud() {
  const t = Math.ceil(sim.time);
  put('time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
  $('time').classList.toggle('low', t <= 15);
  put('money', `रू${sim.money}`);
  if (last.aboard !== sim.aboard) { last.aboard = sim.aboard; [...$('seats').children].forEach((e, i) => e.classList.toggle('on', i < sim.aboard)); }
  const gap = Math.round(sim.s - sim.rival.s);
  put('place', sim.done ? (sim.won ? '1st' : '2nd') : gap >= 0 ? `1st +${gap} m` : `2nd −${-gap} m`);
  $('place').classList.toggle('first', gap >= 0);
  $('him').style.left = `${Math.max(0, Math.min(100, (sim.rival.s / LENGTH) * 100))}%`;
  $('marker').style.left = `${Math.min(100, (sim.s / LENGTH) * 100)}%`;
  $('grip').classList.toggle('on', sim.hanging > 0);
  $('grip-bar').style.transform = `scaleX(${Math.max(0, sim.grip)})`;
  $('grip').classList.toggle('low', sim.grip < 0.45);

  const stop = sim.nextStop;
  const here = sim.atStop;
  const police = sim.police.s - sim.s;
  if (!sim.police.done && sim.hanging && police < 40 && !policeWarned) { policeWarned = true; say('police'); }
  let tip = '';
  if (sim.done) tip = '';
  else if (!sim.police.done && sim.hanging && police < 75) tip = sim.v > RULES.policeSpeed ? 'Police! Brake so they can duck' : 'Slowly past the police';
  else if (sim.clock < 5) tip = `Beat ${rival().name} to the passengers!`;
  else if (here && here.waiting && !sim.full && Math.abs(sim.v) < 1) tip = sim.aboard >= RULES.seats ? 'Seats are full. Squeeze more onto the door, or go' : 'Hold the brake while they get on';
  else if (here && (sim.full || !here.waiting) && Math.abs(sim.v) < 1 && !here.leaving) tip = 'Let go of the brake!';
  else if (here && !here.waiting && !here.leaving && Math.abs(sim.v) < 1) tip = 'Nobody left here. Go!';
  else if (stop && stop.s - sim.s < 85) tip = stop.s - sim.s > 26 ? `${stop.name} in ${Math.round((stop.s - sim.s) / 10) * 10} m. Keep left` : 'Brake inside the yellow box';
  put('tip', tip);
  $('tip').classList.toggle('on', !!tip);
}

// ---- input ----
const STEER = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const BRAKE = ['ArrowDown', 'KeyS'];
function honk() { if (state === 'play' && performance.now() > honkAt) { honkAt = performance.now() + 500; input.horn = true; } }
addEventListener('keydown', (e) => {
  if (state === 'play' && (e.code in STEER || BRAKE.includes(e.code) || e.code === 'Space' || e.code === 'ArrowUp')) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') honk();
  if (e.code === 'Escape' || e.code === 'KeyP') pause(state === 'play');
  if (e.code === 'KeyM') mute();
  if (e.code === 'KeyR' && ['play', 'pause', 'over'].includes(state)) { sound.suspend(false); start(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); drag = null; touchBrake = false; pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// Touch or mouse: drag anywhere on the road to steer.
$('stage').addEventListener('pointerdown', (e) => { if (state === 'play') { drag = { id: e.pointerId, x: e.clientX, steer: 0 }; $('stage').setPointerCapture(e.pointerId); } });
$('stage').addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId) return;
  const reach = Math.min(90, innerWidth * 0.16);
  drag.steer = Math.max(-1, Math.min(1, (e.clientX - drag.x) / reach));
  if (Math.abs(e.clientX - drag.x) > reach) drag.x = e.clientX - Math.sign(e.clientX - drag.x) * reach; // the thumb never runs out of room
});
for (const type of ['pointerup', 'pointercancel']) $('stage').addEventListener(type, (e) => { if (drag?.id === e.pointerId) drag = null; });
const hold = (el, on) => { touchBrake = on; el.classList.toggle('down', on); };
$('brake').addEventListener('pointerdown', (e) => { e.preventDefault(); $('brake').setPointerCapture(e.pointerId); hold($('brake'), true); });
for (const type of ['pointerup', 'pointercancel']) $('brake').addEventListener(type, () => hold($('brake'), false));
$('horn').addEventListener('pointerdown', (e) => { e.preventDefault(); honk(); });
addEventListener('contextmenu', (e) => { if (state === 'play') e.preventDefault(); });

function mute() {
  sound.setMuted(!sound.muted);
  $('mute').setAttribute('aria-pressed', sound.muted);
  $('mute').setAttribute('aria-label', sound.muted ? 'Turn sound on' : 'Turn sound off');
}
$('mute').onclick = mute;
$('pause').onclick = () => pause(true);
$('resume').onclick = () => pause(false);
$('restart').onclick = () => { sound.suspend(false); start(); };
$('start').onclick = start;
$('again').onclick = start;
$('voices').onclick = () => { sound.unlock(); show('record'); openRecorder($('recorder'), sound, () => { show('menu'); $('voices').focus(); }); };

// ---- loop ----
const STEP = 1 / 60;
let then = 0;
let owed = 0;
export function tick(dt) {
  if (state === 'play') {
    const side = [...keys].reduce((a, k) => a + (STEER[k] ?? 0), 0);
    // Keys ease in like a real wheel; a drag already has its own travel.
    wheel += Math.max(-dt * 6, Math.min(dt * 6, Math.sign(side) - wheel));
    input.steer = drag ? drag.steer : wheel;
    input.brake = touchBrake || BRAKE.some((k) => keys.has(k));
    if (freeze > 0) freeze -= dt;
    else for (owed += dt; owed >= STEP; owed -= STEP) { sim.step(STEP, input); input.horn = false; }
    for (const e of sim.events.splice(0)) { view.react(e); REACT[e.type]?.(e); }
    hud();
    if (sim.hanging && sim.grip < 0.42 && !sim.done) say('grip', 0.05);
    if (sim.clock > talkAt && sim.aboard && sim.v > 6 && !sim.done) say('chat');
    if (ending && sim.clock >= ending.at) results(ending.bonus);
  }
  sound.motor(Math.abs(sim.v), state === 'play', sim.boost > 0);
  if (state !== 'pause') view.update(dt, state === 'menu' || state === 'record', state === 'play' ? owed / STEP : 1);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - then) / 1000 || 0);
  then = now;
  if (!window.__hold) tick(dt);
}
addEventListener('resize', () => { view?.resize(); if (state === 'pause') view.update(0, false); });

(async () => {
  // Signs are painted with these fonts, so they must be ready first.
  await Promise.all(['400 40px "Yatra One"', '800 40px Mukta', '500 40px Mukta'].flatMap((f) => [document.fonts.load(f, 'क'), document.fonts.load(f, 'a')]));
  view = new View($('stage'));
  newGame();
  show('menu');
  requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.game = { tick, input, keys, get sim() { return sim; }, get view() { return view; }, get state() { return state; } };
})();
