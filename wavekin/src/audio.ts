/** Everything you hear is synthesised: an adaptive tune in layers, plus effects tuned to its chords. */
const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);
interface Tune { root: number; scale: number[]; chords: number[][]; arp: number[]; wave: OscillatorType }
const TUNES: Tune[] = [
  { root: 62, scale: [0, 2, 4, 7, 9], chords: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], arp: [0, 2, 1, 3, 2, 4, 3, 1], wave: 'triangle' },
  { root: 60, scale: [0, 3, 5, 7, 10], chords: [[0, 3, 7, 10], [8, 12, 15, 19], [3, 7, 10, 14], [10, 14, 17, 20]], arp: [0, 3, 2, 4, 1, 3, 2, 0], wave: 'triangle' },
  { root: 57, scale: [0, 2, 3, 7, 10], chords: [[0, 3, 7, 14], [5, 8, 12, 19], [8, 12, 15, 22], [3, 7, 10, 17]], arp: [0, 1, 3, 2, 4, 2, 3, 1], wave: 'sine' },
  { root: 64, scale: [0, 2, 4, 7, 11], chords: [[0, 4, 7, 14], [4, 7, 11, 16], [5, 9, 12, 16], [2, 5, 9, 12]], arp: [0, 4, 2, 3, 1, 4, 3, 2], wave: 'sine' },
];
const BPM = 118, STEP = 60 / BPM / 4;

export class Sound {
  private c: AudioContext | null = null;
  private master!: GainNode; private music!: GainNode; private sfx!: GainNode; private wet!: GainNode; private filter!: BiquadFilterNode; private noise!: AudioBuffer;
  private step = 0; private next = 0; private timer = 0;
  tune = 0; heat = 0; rush = false; soundOn = true; musicOn = true;

  /** Must be called from a touch or key press. */
  unlock(): void {
    if (this.c) { if (this.c.state === 'suspended') void this.c.resume(); return; }
    const A = window.AudioContext; if (!A) return;
    const c = (this.c = new A());
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = 0.85; this.master.connect(comp);
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 16000; this.filter.Q.value = 0.8; this.filter.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = this.musicOn ? 0.5 : 0; this.music.connect(this.filter);
    this.sfx = c.createGain(); this.sfx.gain.value = this.soundOn ? 0.75 : 0; this.sfx.connect(this.master);
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 3.2; }
    const rv = c.createConvolver(); rv.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.28; this.wet.connect(rv); rv.connect(this.filter);
    this.next = c.currentTime + 0.08; this.timer = window.setInterval(() => this.schedule(), 40);
  }
  apply(sound: boolean, music: boolean): void { this.soundOn = sound; this.musicOn = music; if (!this.c) return; this.sfx.gain.setTargetAtTime(sound ? 0.75 : 0, this.c.currentTime, 0.05); this.music.gain.setTargetAtTime(music ? 0.5 : 0, this.c.currentTime, 0.1); }
  suspend(on: boolean): void { if (!this.c) return; if (on) void this.c.suspend(); else void this.c.resume(); }
  /** Muffles the music under water and opens it up in the air. */
  depth(y: number): void { if (!this.c) return; const f = y >= 0 ? 16000 : 420 + 2600 * Math.exp(y * 0.55); this.filter.frequency.setTargetAtTime(f, this.c.currentTime, y >= 0 ? 0.03 : 0.09); }

  private tone(f: number, t: number, len: number, vol: number, type: OscillatorType = 'sine', out: AudioNode = this.sfx, o: { to?: number; a?: number; wet?: number; det?: number; lp?: number } = {}): void {
    const c = this.c; if (!c) return; const s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (o.det) s.detune.value = o.det; if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + len * 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.a ?? 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + len); let last: AudioNode = s; if (o.lp) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; s.connect(l); last = l; }
    last.connect(g); g.connect(out); if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(this.wet); } s.start(t); s.stop(t + len + 0.03);
  }
  private hiss(t: number, len: number, vol: number, f0: number, f1: number, q = 0.8, out: AudioNode = this.sfx, type: BiquadFilterType = 'bandpass', a = 0.01): void {
    const c = this.c; if (!c) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + len + 0.02);
  }
  private chord(): { T: Tune; ch: number[] } { const T = TUNES[this.tune % 4]!; return { T, ch: T.chords[Math.floor(this.step / 16) % 4]! }; }

  private schedule(): void {
    const c = this.c; if (!c || c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.14) {
      const t = this.next, i = this.step % 16, bar = Math.floor(this.step / 16), { T, ch } = this.chord(), h = this.heat, M = this.music;
      if (i === 0) for (const n of ch) for (const det of [-7, 7]) this.tone(midi(T.root + n), t, STEP * 17, 0.028, 'sawtooth', M, { a: 0.35, det, lp: 900 + 900 * h, wet: 0.5 });
      if (i % 2 === 0 || (h > 0.5 && i % 4 === 3)) { const k = T.arp[(i / 2 + bar * 3) % 8 | 0]!, n = ch[k % 4]! + (k > 3 ? 12 : 0) + 12; this.tone(midi(T.root + n), t, 0.42, 0.10 + 0.03 * h, T.wave, M, { wet: 0.55 }); this.tone(midi(T.root + n + 12), t, 0.16, 0.03, 'sine', M); }
      if ([0, 3, 6, 10, 12].includes(i) && (h > 0.12 || i === 0)) this.tone(midi(T.root + ch[0]! - 24 + (i === 10 ? 12 : 0)), t, STEP * 2.6, 0.20, 'triangle', M, { lp: 520 });
      if (h > 0.2 && i % 4 === 0) { this.tone(150, t, 0.20, 0.42, 'sine', M, { to: 44 }); }
      if (h > 0.35 && (i === 4 || i === 12)) { this.hiss(t, 0.16, 0.16, 1900, 1300, 0.7, M); this.tone(210, t, 0.09, 0.10, 'triangle', M, { to: 150 }); }
      if (h > 0.15) this.hiss(t, i % 4 === 2 ? 0.09 : 0.035, i % 2 ? 0.022 : 0.045, 8000, 9500, 0.8, M, 'highpass', 0.002);
      if (this.rush) { const n = T.scale[(this.step * 3) % 5]! + 24 + 12 * (this.step % 3 === 0 ? 1 : 0); this.tone(midi(T.root + n), t, 0.13, 0.065, 'square', M, { lp: 4200, wet: 0.4 }); }
      this.step++; this.next += STEP;
    }
  }
  private now(): number { return this.c ? this.c.currentTime : 0; }
  pearl(chain: number): void { const { T } = this.chord(), k = Math.min(chain - 1, 19), n = T.scale[k % 5]! + 12 * Math.floor(k / 5), f = midi(T.root + 12 + n), t = this.now(); this.tone(f, t, 0.28, 0.17, 'sine', this.sfx, { wet: 0.4 }); this.tone(f * 2.756, t, 0.08, 0.06, 'sine'); }
  ring(): void { const { T, ch } = this.chord(), t = this.now(); ch.forEach((n, i) => this.tone(midi(T.root + 24 + n), t + i * 0.045, 0.6, 0.12, 'triangle', this.sfx, { wet: 0.6 })); this.hiss(t, 0.35, 0.10, 2500, 7000); }
  rescue(): void { const t = this.now(); for (let i = 0; i < 3; i++) this.tone(620 + i * 210, t + i * 0.085, 0.13, 0.20, 'sine', this.sfx, { to: 1050 + i * 330, wet: 0.4 }); this.ring(); }
  trick(n: number): void { const { T } = this.chord(), t = this.now(), f = midi(T.root + 12 + T.scale[Math.min(4, n)]!); this.tone(f, t, 0.18, 0.12, 'triangle', this.sfx, { to: f * 2, wet: 0.4 }); this.hiss(t, 0.18, 0.12, 1200, 5000, 1.2); }
  whirl(n: number): void { const { T } = this.chord(), k = Math.min(n - 1, 14), f = midi(T.root + T.scale[k % 5]! + 12 * Math.floor(k / 5)), t = this.now(); this.tone(f, t, 0.32, 0.15, 'triangle', this.sfx, { wet: 0.6 }); this.hiss(t, 0.28, 0.10, 500, 2400, 1.5); }
  /** One more step kept to in a slipstream: a run of notes that climbs for as long as you hold on. */
  flow(n: number): void { const { T } = this.chord(), k = Math.min(n - 1, 24), f = midi(T.root + T.scale[k % 5]! + 12 * Math.floor(k / 5) - (k > 14 ? 12 : 0)), t = this.now(); this.tone(f, t, 0.24, 0.075, 'triangle', this.sfx, { wet: 0.7 }); this.tone(f * 2, t + 0.02, 0.16, 0.03, 'sine', this.sfx, { wet: 0.7 }); this.hiss(t, 0.2, 0.05, 900 + k * 90, 2600 + k * 160, 1.6); }
  ride(): void { const { T, ch } = this.chord(), t = this.now(); [ch[0]!, ch[1]!, ch[2]!, ch[0]! + 12, ch[1]! + 12].forEach((n, i) => this.tone(midi(T.root + 12 + n), t + i * 0.055, 0.9, 0.13, 'triangle', this.sfx, { wet: 0.8 })); this.hiss(t, 0.8, 0.22, 600, 9000, 0.7); }
  geyser(): void { const t = this.now(); this.hiss(t, 1.3, 0.45, 260, 5200, 0.6); this.tone(60, t, 0.7, 0.45, 'sine', this.sfx, { to: 190 }); this.ring(); }
  bell(n: number): void { const { T } = this.chord(), t = this.now(), f = midi(T.root + 12 + [0, 7, 12, 16, 19][Math.min(4, n - 1)]!); for (const [m, v, l] of [[1, 0.24, 1.5], [2.01, 0.12, 1.1], [2.98, 0.07, 0.8], [4.2, 0.04, 0.5]] as const) this.tone(f * m, t, l, v, 'sine', this.sfx, { wet: 0.8 }); this.tone(f / 2, t, 0.25, 0.2, 'sine', this.sfx, { to: f }); }
  crack(): void { const t = this.now(); this.hiss(t, 0.12, 0.45, 5200, 1800, 0.7); for (let i = 0; i < 7; i++) this.tone(2200 + Math.random() * 3800, t + 0.02 + i * 0.028, 0.16, 0.05, 'sine', this.sfx, { wet: 0.7 }); this.tone(170, t, 0.12, 0.3, 'triangle', this.sfx, { to: 70 }); }
  boon(): void { const { T, ch } = this.chord(), t = this.now(); [...ch, ch[0]! + 24].forEach((n, i) => { this.tone(midi(T.root + 12 + n), t + i * 0.07, 1.4, 0.13, 'triangle', this.sfx, { wet: 0.9 }); this.tone(midi(T.root + 24 + n), t + i * 0.07, 0.8, 0.05, 'sine', this.sfx, { wet: 0.9 }); }); this.hiss(t, 1, 0.14, 500, 9000); }
  shield(): void { const t = this.now(); this.tone(900, t, 0.5, 0.2, 'sine', this.sfx, { to: 340, wet: 0.7 }); this.hiss(t, 0.3, 0.3, 4000, 900); }
  star(n: number): void { const { T } = this.chord(), t = this.now(), b = T.root + 12 + T.scale[Math.min(4, n - 1)]!; [0, 7, 12, 19].forEach((k, i) => this.tone(midi(b + k), t + i * 0.05, 0.9, 0.13, 'triangle', this.sfx, { wet: 0.8 })); }
  gift(): void { const { T, ch } = this.chord(), t = this.now(); [0, 2, 1, 3].forEach((k, i) => this.tone(midi(T.root + 24 + ch[k]!), t + i * 0.055, 0.35, 0.13, 'triangle', this.sfx, { wet: 0.6 })); this.hiss(t, 0.12, 0.12, 1200, 5000, 2); }
  use(tool: 'dash' | 'magnet' | 'storm' | 'bubble'): void {
    const t = this.now();
    if (tool === 'dash') { this.hiss(t, 1.1, 0.5, 300, 6000, 0.7); this.tone(90, t, 0.8, 0.4, 'sawtooth', this.sfx, { to: 420, lp: 1400 }); }
    else if (tool === 'magnet') for (let i = 0; i < 6; i++) this.tone(300 + i * 90, t + i * 0.06, 0.3, 0.12, 'square', this.sfx, { lp: 1800, wet: 0.5, to: 500 + i * 120 });
    else if (tool === 'storm') { this.hiss(t, 0.1, 0.6, 7000, 3000, 0.5); this.hiss(t + 0.06, 1.8, 0.6, 900, 70, 0.6); this.tone(70, t + 0.05, 1.2, 0.5, 'sine', this.sfx, { to: 34 }); this.ring(); }
    else { this.tone(240, t, 0.5, 0.25, 'sine', this.sfx, { to: 760, wet: 0.8 }); this.tone(480, t + 0.08, 0.4, 0.12, 'sine', this.sfx, { to: 1200, wet: 0.8 }); }
  }
  barrel(): void { const t = this.now(); this.hiss(t, 0.16, 0.45, 1500, 500, 0.8); this.tone(190, t, 0.13, 0.4, 'triangle', this.sfx, { to: 90 }); for (let i = 0; i < 4; i++) this.tone(1400 + i * 260, t + 0.05 + i * 0.045, 0.12, 0.07, 'sine', this.sfx, { wet: 0.4 }); }
  chest(): void { this.boon(); const t = this.now(); this.tone(130, t, 0.3, 0.35, 'triangle', this.sfx, { to: 70 }); for (let i = 0; i < 12; i++) this.tone(1500 + Math.random() * 1800, t + 0.1 + i * 0.05, 0.14, 0.055, 'sine', this.sfx, { wet: 0.5 }); }
  roar(): void { const t = this.now(); for (const [f, d] of [[58, 0], [87, 9], [116, -11]] as const) this.tone(f, t, 2.2, 0.26, 'sawtooth', this.sfx, { to: f * 1.45, a: 0.35, det: d, lp: 520, wet: 0.9 }); this.hiss(t, 1.8, 0.22, 200, 900, 0.7, this.sfx, 'bandpass', 0.4); this.tone(420, t + 0.3, 1.6, 0.09, 'sine', this.sfx, { to: 760, a: 0.3, wet: 1 }); }
  near(): void { this.hiss(this.now(), 0.22, 0.22, 900, 5200, 1.4); }
  smash(): void { const t = this.now(); this.hiss(t, 0.35, 0.4, 2600, 300); this.tone(130, t, 0.22, 0.4, 'sine', this.sfx, { to: 45 }); this.ring(); }
  perfect(k: number): void { const { T } = this.chord(), t = this.now(); this.tone(70, t, 0.35, 0.5, 'sine', this.sfx, { to: 38 }); [0, 7, 12, 16].forEach((n, i) => this.tone(midi(T.root + 12 + n + Math.min(k - 1, 5) * 2), t + i * 0.03, 0.7, 0.12, 'sine', this.sfx, { wet: 0.7 })); this.hiss(t, 0.5, 0.2, 600, 6000); }
  out(k: number): void { this.hiss(this.now(), 0.5, 0.26 * k, 700, 3800, 0.6); }
  splash(k: number): void { const t = this.now(); this.hiss(t, 0.65, 0.34 * k, 3200, 380, 0.5); this.tone(180, t, 0.2, 0.22 * k, 'sine', this.sfx, { to: 60 }); }
  hit(): void { const t = this.now(); this.tone(160, t, 0.4, 0.6, 'square', this.sfx, { to: 38, lp: 700 }); this.hiss(t, 0.3, 0.4, 900, 160); [660, 520, 392].forEach((f, i) => this.tone(f, t + 0.06 + i * 0.09, 0.14, 0.13, 'triangle', this.sfx, { to: f * 0.8 })); }
  rushStart(): void { const { T } = this.chord(), t = this.now(); for (let i = 0; i < 10; i++) this.tone(midi(T.root + 12 + T.scale[i % 5]! + 12 * Math.floor(i / 5)), t + i * 0.035, 0.5, 0.11, 'sawtooth', this.sfx, { lp: 5000, wet: 0.6 }); this.hiss(t, 0.9, 0.3, 400, 9000, 0.6); }
  over(): void { const { T } = this.chord(), t = this.now(); [12, 7, 3, 0].forEach((n, i) => this.tone(midi(T.root + n), t + i * 0.16, 0.7, 0.17, 'triangle', this.sfx, { wet: 0.7 })); }
  prize(n: number): void { this.star(n + 1); const t = this.now(); this.tone(2093, t + 0.12, 0.9, 0.09, 'sine', this.sfx, { wet: 0.9 }); this.hiss(t, 0.5, 0.10, 3000, 9000); }
  orb(): void { const { T, ch } = this.chord(), t = this.now(); this.tone(midi(T.root + 24 + ch[0]!), t, 0.5, 0.16, 'triangle', this.sfx, { to: midi(T.root + 24 + ch[2]!), wet: 0.8 }); this.tone(midi(T.root + 36 + ch[1]!), t + 0.05, 0.4, 0.07, 'sine', this.sfx, { wet: 0.8 }); }
  strike(): void { const t = this.now(); this.hiss(t, 0.5, 0.6, 6000, 300, 0.5); this.tone(120, t, 0.8, 0.6, 'sawtooth', this.sfx, { to: 36, lp: 900, wet: 0.4 }); this.roar(); }
  goal(): void { const { T, ch } = this.chord(), t = this.now(); [ch[0]!, ch[1]!, ch[2]!, ch[0]! + 12].forEach((n, i) => this.tone(midi(T.root + 12 + n), t + i * 0.09, 0.7, 0.15, 'triangle', this.sfx, { wet: 0.7 })); }
  won(): void { const { T } = this.chord(), t = this.now(); [[0, 0], [4, 0.13], [7, 0.26], [12, 0.39], [7, 0.58], [12, 0.71], [16, 0.84]].forEach(([n, d]) => { for (const o of [0, 12]) this.tone(midi(T.root + 12 + n! + o), t + d!, o ? 0.5 : 0.8, o ? 0.06 : 0.16, 'triangle', this.sfx, { wet: 0.7 }); }); for (let i = 0; i < 5; i++) this.hiss(t + 0.3 + i * 0.35, 0.8, 0.22, 1200 + i * 500, 6000, 0.6); }
  thunder(k = 1): void { const t = this.now() + 0.05; this.hiss(t, 1.8, 0.4 * k, 900, 70, 0.4); this.tone(62, t, 1.3, 0.35 * k, 'sine', this.sfx, { to: 30 }); }
  /** A surge: a sharp intake, then the thump of water being shoved aside. */
  surge(): void { const t = this.now(); this.hiss(t, 0.55, 0.5, 500, 7500, 0.8); this.tone(120, t, 0.45, 0.45, 'sawtooth', this.sfx, { to: 520, lp: 1700 }); this.tone(64, t, 0.35, 0.6, 'sine', this.sfx, { to: 36 }); }
  /** One more surge in hand. */
  full(n: number): void { const { T } = this.chord(), t = this.now(); [0, 7].forEach((k, i) => this.tone(midi(T.root + 19 + T.scale[Math.min(4, n)]! + k), t + i * 0.06, 0.4, 0.12, 'triangle', this.sfx, { wet: 0.5 })); }
  clink(): void { const t = this.now(); for (const [f, d] of [[2637, 0], [3951, 0.03], [3136, 0.07]] as const) this.tone(f, t + d, 0.35, 0.10, 'sine', this.sfx, { wet: 0.7 }); }
  /** The last act: a drum, a breath, and the ground giving way. */
  finale(): void { const { T, ch } = this.chord(), t = this.now(); for (const d of [0, 0.22, 0.44]) this.tone(72, t + d, 0.5, 0.6, 'sine', this.sfx, { to: 34, wet: 0.3 }); [ch[0]! - 12, ch[0]!, ch[1]!, ch[2]!].forEach((n) => this.tone(midi(T.root + 12 + n), t + 0.44, 1.8, 0.10, 'sawtooth', this.sfx, { a: 0.25, lp: 1500, wet: 0.7 })); this.hiss(t, 1.6, 0.22, 90, 700, 0.5); }
  /** Something vast on the move; `near` is how many metres off. */
  great(what: 'fall' | 'land' | 'wave' | 'grind' | 'whale', near: number): void {
    const t = this.now(), k = Math.max(0.35, 1 - near / 140);
    if (what === 'fall') { this.hiss(t, 0.18, 0.4 * k, 2600, 500, 1.2); for (let i = 0; i < 4; i++) this.tone(150 - i * 18, t + i * 0.09, 0.16, 0.28 * k, 'square', this.sfx, { to: 60, lp: 480 }); this.tone(92, t + 0.1, 1.1, 0.3 * k, 'sawtooth', this.sfx, { to: 48, lp: 340 }); }
    else if (what === 'land') { this.hiss(t, 0.9, 0.55 * k, 2200, 160, 0.5); this.tone(66, t, 0.7, 0.7 * k, 'sine', this.sfx, { to: 28 }); }
    else if (what === 'wave') { this.hiss(t, 3.6, 0.5, 120, 2600, 0.5); this.tone(48, t, 3, 0.35, 'sine', this.sfx, { to: 66, a: 1.2 }); }
    else if (what === 'grind') { this.hiss(t, 1.2, 0.2, 180, 420, 2.2); for (let i = 0; i < 5; i++) this.tone(58 + (i % 2) * 9, t + i * 0.2, 0.18, 0.24, 'sawtooth', this.sfx, { lp: 260 }); }
    else { this.hiss(t, 1.5, 0.45, 2400, 200, 0.5); this.tone(196, t, 1.6, 0.14, 'sine', this.sfx, { to: 330, a: 0.3, wet: 1 }); this.tone(294, t + 0.5, 1.4, 0.10, 'sine', this.sfx, { to: 220, a: 0.3, wet: 1 }); }
  }
  /** A heartbeat that quickens as something closes in. */
  thump(k: number): void { const t = this.now(); this.tone(74, t, 0.2, 0.55 * k, 'sine', this.sfx, { to: 40 }); this.tone(68, t + 0.16, 0.2, 0.42 * k, 'sine', this.sfx, { to: 38 }); }
  click(): void { this.tone(700, this.now(), 0.09, 0.14, 'sine', this.sfx, { to: 1100 }); }
  coin(): void { const t = this.now(); this.tone(1320, t, 0.12, 0.1); this.tone(1760, t + 0.06, 0.2, 0.1, 'sine', this.sfx, { wet: 0.3 }); }
  dispose(): void { clearInterval(this.timer); }
}
export function buzz(on: boolean, p: number | number[]): void { if (on && 'vibrate' in navigator) try { navigator.vibrate(p); } catch { /* not allowed here */ } }
