// The effects are real recordings, the voices are acted by tools/make_voices.py; see the
// README in each for where they came from. Browsers only allow sound after a tap.
import LINES from './voices/lines.json';
const named = (files) => Object.entries(files).map(([path, url]) => ({ url, name: path.split('/').pop().replace(/\.\w+$/, '') }));
const MADE = named(import.meta.glob('./voices/*.mp3', { eager: true, query: '?url', import: 'default' }));
const MINE = named(import.meta.glob('./voices/mine/*.{mp3,m4a,ogg,wav,webm}', { eager: true, query: '?url', import: 'default' }));
const EFFECTS = named(import.meta.glob('./sounds/*.mp3', { eager: true, query: '?url', import: 'default' }));
/** Every clip for a moment in the game: { url, text }. Files in voices/mine replace the ones that came with it. */
const CLIPS = Object.fromEntries(Object.entries(LINES).map(([key, lines]) => {
  const own = MINE.filter((f) => f.name.match(/^[a-z]+/i)?.[0].toLowerCase() === key);
  return [key, own.length ? own.map((f) => ({ url: f.url })) : lines.map(({ file, text }) => ({ text, url: MADE.find((f) => f.name === file)?.url }))];
}));
const RANK = { chat: 0, paid: 1, close: 1, moo: 2, stop: 2, squeeze: 2, go: 3, pothole: 3, grip: 3, police: 3, ahead: 3, behind: 3, start: 4, cow: 5, crash: 5, fall: 6, fine: 6, late: 6, lose: 7, win: 7 };

export class Sound {
  ctx = null;
  muted = false;
  fx = {};
  own = {};

  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctx) return;
      const c = (this.ctx = new Ctx());
      this.out = c.createGain();
      this.out.gain.value = this.muted ? 0 : 0.8;
      this.out.connect(c.createDynamicsCompressor()).connect(c.destination);
      this.mouth = c.createGain();
      this.mouth.gain.value = 1.35;
      this.mouth.connect(this.out);
      this.engine = c.createGain();
      this.engine.gain.value = 0;
      this.engine.connect(this.out);
      this.ready = this.#load();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  async #decode(url) { return this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()); }
  async #load() {
    const get = async (item, put) => { try { put(await this.#decode(item.url)); } catch (err) { console.warn('Sound could not be loaded', item.url, err); } };
    await Promise.all([
      ...EFFECTS.map((f) => get(f, (b) => { this.fx[f.name] = b; if (f.name === 'engine') this.#startEngine(b); })),
      ...Object.values(CLIPS).flat().filter((c) => c.url).map((c) => get(c, (b) => { c.audio = b; })),
    ]);
  }
  /** Uses someone's own recordings (key → Blob) in place of ours. */
  async setOwn(blobs) {
    this.own = {};
    for (const [key, blob] of Object.entries(blobs)) {
      try { this.own[key] = { audio: await this.ctx.decodeAudioData(await blob.arrayBuffer()) }; } catch (err) { console.warn('Recording could not be read', key, err); }
    }
  }
  #startEngine(buffer) {
    this.motorSound = this.ctx.createBufferSource();
    this.motorSound.buffer = buffer;
    this.motorSound.loop = true;
    // The file holds a little more than one repeat, so the loop can skip the silence mp3 adds at the ends.
    this.motorSound.loopStart = 0.2;
    this.motorSound.loopEnd = 3.2;
    this.motorSound.connect(this.engine);
    this.motorSound.start();
  }
  setMuted(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02); }
  suspend(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }

  motor(speed, on, boost) {
    if (!this.motorSound) return;
    const t = this.ctx.currentTime;
    const gear = speed < 5 ? speed / 5 : speed < 11 ? (speed - 3) / 8 : (speed - 7) / 11;
    this.motorSound.playbackRate.setTargetAtTime(0.95 + gear * 0.85 + (boost ? 0.3 : 0), t, 0.12);
    // The engine steps back while someone talks.
    this.engine.gain.setTargetAtTime(on ? (0.3 + speed * 0.012) * (t < (this.hush ?? 0) ? 0.4 : 1) : 0, t, 0.12);
  }
  /** Plays an effect. `rate` is its pitch; a small random change keeps repeats from grating. */
  play(name, { gain = 1, rate = 1, at = 0, wander = 0.06, length } = {}) {
    if (!this.fx[name]) return;
    const t = this.ctx.currentTime + at;
    const n = this.ctx.createBufferSource();
    n.buffer = this.fx[name];
    n.playbackRate.value = rate * (1 - wander + Math.random() * wander * 2);
    const g = this.ctx.createGain();
    g.gain.value = gain;
    n.connect(g).connect(this.out);
    n.start(t);
    if (length) { g.gain.setValueAtTime(gain, t + length * 0.8); g.gain.linearRampToValueAtTime(0, t + length); n.stop(t + length); }
  }

  /** Plays the first line for a moment, for the recording screen. */
  async sample(key) {
    await this.ready;
    this.talking?.stop();
    const n = (this.talking = this.ctx.createBufferSource());
    n.buffer = CLIPS[key][0].audio ?? null;
    n.connect(this.mouth);
    n.start();
  }
  /** Says a line for this moment. One voice at a time: only something more important interrupts. */
  say(key) {
    const now = performance.now();
    if (now < (this.quietAt ?? 0) && RANK[key] <= this.rank) return null;
    const list = this.own[key] ? [this.own[key]] : CLIPS[key];
    const fresh = list.length > 1 ? list.filter((c) => c !== this.last) : list;
    const clip = fresh[Math.floor(Math.random() * fresh.length)];
    this.last = clip;
    this.rank = RANK[key];
    const length = clip.audio?.duration ?? 1.4;
    this.quietAt = now + length * 1000 + 400;
    this.talking?.stop();
    this.talking = null;
    if (this.ctx && clip.audio) {
      const n = (this.talking = this.ctx.createBufferSource());
      n.buffer = clip.audio;
      n.connect(this.mouth);
      n.start();
      this.hush = this.ctx.currentTime + length;
    }
    return { text: clip.text, length };
  }

  /** The musical pressure horn: one real horn, played at five pitches. */
  horn() { [1, 1.19, 1.5, 1.19, 1.5].forEach((k, i) => this.play('horn', { rate: k, at: i * 0.11, length: i === 4 ? 0.28 : 0.1, gain: 0.5, wander: 0 })); }
  beep() { const k = 0.8 + Math.random() * 0.5; for (const at of [0, 0.2]) this.play('beep', { rate: k, at, length: 0.15, gain: 0.35, wander: 0 }); }
  slap() { this.play('slap', { gain: 1.2 }); }
  hop() { this.play('step', { gain: 0.7, wander: 0.15 }); }
  coin() { this.play('coin', { gain: 0.5 }); }
  crash() { this.play('thud', { gain: 1.4 }); this.play('glass', { gain: 0.55 }); }
  thud() { this.play('thud', { gain: 1, rate: 1.3 }); }
  moo() { this.play('cow', { gain: 1, wander: 0.12 }); }
  laugh() { this.play('laugh', { gain: 0.6 }); }
  clap() { this.play('clap', { gain: 0.8 }); }
}
