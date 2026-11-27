/**
 * All sound is synthesized with WebAudio: no samples to download.
 * Fuse notes climb a major pentatonic scale with each cascade step.
 */

const PENTATONIC = [0, 2, 4, 7, 9];
const BASE_HZ = 392; // G4

/** Frequency of the n-th degree of the pentatonic scale above the base note. */
export function scaleHz(degree: number): number {
  const octave = Math.floor(degree / PENTATONIC.length);
  const semitones = PENTATONIC[degree % PENTATONIC.length] + 12 * octave;
  return BASE_HZ * Math.pow(2, semitones / 12);
}

export class Sfx {
  enabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  /** Browsers only allow audio after a user gesture; call this from the first touch. */
  unlock(): void {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctor();
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.ratio.value = 8;
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(limiter).connect(this.ctx.destination);
        const length = this.ctx.sampleRate * 0.5;
        this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null; // No audio available: stay silent.
    }
  }

  /** 'none' before the first gesture, then the AudioContext state. */
  get state(): string {
    return this.ctx?.state ?? 'none';
  }

  private get ready(): boolean {
    return this.enabled && this.ctx !== null && this.master !== null && this.ctx.state === 'running';
  }

  private tone(o: {
    type?: OscillatorType;
    from: number;
    to?: number;
    at?: number;
    dur: number;
    gain: number;
    attack?: number;
  }): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (o.at ?? 0);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.from, t0);
    if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + o.dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(o.gain, t0 + (o.attack ?? 0.005));
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(amp).connect(this.master!);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.02);
  }

  private noise(o: { at?: number; dur: number; gain: number; freq: number; q?: number; type?: BiquadFilterType }): void {
    if (!this.ready || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type ?? 'bandpass';
    filter.frequency.value = o.freq;
    filter.Q.value = o.q ?? 1;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(o.gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(filter).connect(amp).connect(this.master!);
    src.start(t0, Math.random() * 0.3, o.dur + 0.02);
  }

  /** Ratchet click while a slice is dragged. */
  tick(): void {
    this.noise({ dur: 0.025, gain: 0.12, freq: 2600, q: 4 });
  }

  /** A twist locks in. */
  snap(): void {
    this.tone({ from: 190, to: 70, dur: 0.11, gain: 0.5 });
    this.noise({ dur: 0.04, gain: 0.2, freq: 1800, q: 1.5 });
  }

  /** A drag was released early and the slice springs back. */
  cancel(): void {
    this.tone({ from: 300, to: 180, dur: 0.09, gain: 0.14, type: 'triangle' });
  }

  /** Blobs land after falling. */
  land(count: number): void {
    const gain = Math.min(0.4, 0.14 + 0.04 * count);
    this.tone({ from: 120, to: 55, dur: 0.12, gain });
    this.noise({ dur: 0.05, gain: gain * 0.4, freq: 500, q: 0.8, type: 'lowpass' });
  }

  /** A fuse at cascade step `step` (1-based) popping `count` blobs. Pitch climbs with the step. */
  pop(step: number, count: number): void {
    const degree = Math.min(step - 1, 14);
    const hz = scaleHz(degree);
    // The note: a soft pluck, with a fifth on bigger groups and an octave on deep cascades.
    this.tone({ type: 'triangle', from: hz, dur: 0.38, gain: 0.34 });
    this.tone({ type: 'sine', from: hz * 2, dur: 0.22, gain: 0.12 });
    if (count >= 5) this.tone({ type: 'triangle', from: scaleHz(degree + 3), dur: 0.34, gain: 0.2, at: 0.03 });
    if (step >= 3) this.tone({ type: 'sine', from: hz * 4, dur: 0.3, gain: 0.07, at: 0.02 });
    // The melt: one rising bubble per blob.
    const bubbles = Math.min(count, 8);
    for (let i = 0; i < bubbles; i++) {
      const f = hz * (0.5 + 0.06 * i);
      this.tone({ from: f, to: f * 1.9, dur: 0.07, gain: 0.16, at: 0.012 * i });
    }
    this.noise({ dur: 0.09, gain: 0.1 + 0.02 * Math.min(step, 5), freq: 3200, q: 0.7 });
  }

  /** The preview shows that this twist would strand a colour. */
  warn(): void {
    this.tone({ type: 'square', from: 196, dur: 0.12, gain: 0.07 });
    this.tone({ type: 'square', from: 185, dur: 0.14, gain: 0.07, at: 0.02 });
  }

  /** A colour has been stranded. */
  dead(): void {
    this.tone({ type: 'triangle', from: 294, to: 277, dur: 0.22, gain: 0.22 });
    this.tone({ type: 'triangle', from: 220, to: 196, dur: 0.4, gain: 0.22, at: 0.18 });
  }

  /** The Core cracks. */
  win(stars: number): void {
    for (let i = 0; i < 6; i++) {
      this.tone({ type: 'triangle', from: scaleHz(i + 2), dur: 0.5, gain: 0.24, at: 0.07 * i });
    }
    const top = 0.07 * 6;
    for (const d of [5, 7, 9]) this.tone({ type: 'sine', from: scaleHz(d), dur: 1.1, gain: 0.16, at: top });
    for (let s = 0; s < stars; s++) this.tone({ from: scaleHz(10 + s), dur: 0.3, gain: 0.14, at: top + 0.25 + 0.14 * s });
    this.noise({ dur: 0.9, gain: 0.08, freq: 6000, q: 0.5, at: top, type: 'highpass' });
  }

  /** The shell breaks and the next one forms. */
  shell(): void {
    for (let i = 0; i < 4; i++) this.tone({ type: 'triangle', from: scaleHz(i * 2), dur: 0.3, gain: 0.2, at: 0.06 * i });
  }

  hint(): void {
    this.tone({ type: 'sine', from: scaleHz(7), dur: 0.5, gain: 0.16 });
    this.tone({ type: 'sine', from: scaleHz(9), dur: 0.6, gain: 0.12, at: 0.1 });
  }

  ui(): void {
    this.tone({ type: 'triangle', from: 660, dur: 0.05, gain: 0.1 });
  }

  rewind(): void {
    this.tone({ type: 'triangle', from: 520, to: 330, dur: 0.1, gain: 0.12 });
  }
}

/** Vibration where the device supports it (Android browsers; iOS Safari has no vibration API). */
export class Haptics {
  enabled = true;

  private buzz(pattern: number | number[]): void {
    if (!this.enabled) return;
    try {
      if ('vibrate' in navigator) navigator.vibrate(pattern);
    } catch {
      // Unsupported or blocked: ignore.
    }
  }

  tick(): void {
    this.buzz(4);
  }
  snap(): void {
    this.buzz(12);
  }
  land(): void {
    this.buzz(6);
  }
  pop(step: number): void {
    this.buzz(Math.min(60, 14 + 10 * step));
  }
  dead(): void {
    this.buzz([30, 60, 30]);
  }
  win(): void {
    this.buzz([20, 40, 20, 40, 60]);
  }
}
