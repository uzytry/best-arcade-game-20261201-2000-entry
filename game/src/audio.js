// Sound, synthesised live with WebAudio: no audio files, nothing to load.
// Short oscillator blips for game events plus a quiet bass pulse while a run is live.
// Everything is guarded: if the browser has no AudioContext (or no gesture yet), calls no-op.

const BASS_LINE = [55, 55, 82.4, 55, 65.4, 55, 98, 73.4]; // A1 pattern, Hz

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.musicOn = false;
    this.nextNoteAt = 0;
    this.noteIndex = 0;
  }

  /** Create the context on the first user gesture; safe to call repeatedly. */
  unlock() {
    if (this.ctx !== null) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, seconds, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  noise(seconds, { gain = 0.25, from = 1200, to = 120, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + seconds);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    src.connect(filter).connect(amp).connect(this.master);
    src.start(t0);
  }

  absorb(combo) {
    const step = Math.min(16, combo);
    this.tone(440 * Math.pow(2, step / 12), 0.12, { type: 'triangle', gain: 0.22 });
    this.tone(880 * Math.pow(2, step / 12), 0.07, { type: 'sine', gain: 0.1, delay: 0.015 });
  }

  closeCall() {
    this.tone(1318, 0.1, { type: 'square', gain: 0.07 });
    this.tone(1760, 0.14, { type: 'square', gain: 0.06, delay: 0.05 });
  }

  deflect() {
    this.tone(210, 0.09, { type: 'square', gain: 0.12, slideTo: 90 });
    this.noise(0.08, { gain: 0.08, from: 2600, to: 500 });
  }

  clank() {
    this.tone(140, 0.16, { type: 'square', gain: 0.16, slideTo: 70 });
    this.tone(523, 0.08, { type: 'triangle', gain: 0.08 });
  }

  breach() {
    this.noise(0.5, { gain: 0.4, from: 1800, to: 60 });
    this.tone(96, 0.45, { type: 'sine', gain: 0.42, slideTo: 38 });
  }

  nova() {
    this.tone(180, 0.55, { type: 'sawtooth', gain: 0.16, slideTo: 1400 });
    this.noise(0.5, { gain: 0.22, from: 400, to: 5200 });
    this.tone(1568, 0.3, { type: 'triangle', gain: 0.12, delay: 0.08 });
  }

  waveClear() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, { type: 'triangle', gain: 0.16, delay: i * 0.07 }));
  }

  extraLife() {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, { type: 'square', gain: 0.07, delay: i * 0.06 }));
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', gain: 0.2, delay: i * 0.16 }));
    this.noise(0.8, { gain: 0.2, from: 900, to: 50, delay: 0.1 });
  }

  start() {
    [262, 392, 523].forEach((f, i) => this.tone(f, 0.1, { type: 'triangle', gain: 0.16, delay: i * 0.05 }));
  }

  /** Start or stop the bass pulse; call every frame while playing. */
  setMusic(on) {
    this.musicOn = on;
    if (on && this.ctx) this.nextNoteAt = Math.max(this.nextNoteAt, this.ctx.currentTime + 0.05);
  }

  updateMusic() {
    if (!this.ctx || !this.musicOn || this.muted) return;
    const beat = 60 / 116 / 2; // eighth notes at 116 bpm
    while (this.nextNoteAt < this.ctx.currentTime + 0.18) {
      const freq = BASS_LINE[this.noteIndex % BASS_LINE.length];
      const delay = Math.max(0, this.nextNoteAt - this.ctx.currentTime);
      this.tone(freq, beat * 0.92, { type: 'triangle', gain: 0.16, delay });
      if (this.noteIndex % 4 === 2) this.tone(freq * 4, 0.06, { type: 'sine', gain: 0.045, delay });
      this.nextNoteAt += beat;
      this.noteIndex += 1;
    }
  }
}
