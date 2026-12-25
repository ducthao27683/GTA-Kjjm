/**
 * Procedural Web Audio synthesizer for realistic interior interactions, culinary foley & recognizable melodies.
 * Zero external MP3 dependencies.
 */

interface MelodyNote {
  /** Frequency in Hz (0 = rest) */
  f: number;
  /** Beat duration in step units */
  d: number;
  /** Optional bass/chord root frequency in Hz */
  b?: number;
}

interface MusicTrackDef {
  title: string;
  subtitle: string;
  stepMs: number;
  wave: OscillatorType;
  notes: MelodyNote[];
}

const N: Record<string, number> = {
  C3: 130.81,
  Cs3: 138.59,
  D3: 146.83,
  Ds3: 155.56,
  E3: 164.81,
  F3: 174.61,
  Fs3: 185.0,
  G3: 196.0,
  Gs3: 207.65,
  A3: 220.0,
  As3: 233.08,
  B3: 246.94,
  C4: 261.63,
  Cs4: 277.18,
  D4: 293.66,
  Ds4: 311.13,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
  G4: 392.0,
  Gs4: 415.3,
  A4: 440.0,
  As4: 466.16,
  B4: 493.88,
  C5: 523.25,
  Cs5: 554.37,
  D5: 587.33,
  Ds5: 622.25,
  E5: 659.25,
  F5: 698.46,
  Fs5: 739.99,
  G5: 783.99,
};

const MUSIC_TRACKS: MusicTrackDef[] = [
  {
    title: 'Romance',
    subtitle: 'Spanish Guitar · Jeux Interdits',
    stepMs: 320,
    wave: 'triangle',
    notes: [
      { f: N.B4, d: 1, b: N.E3 },
      { f: N.B4, d: 1 },
      { f: N.B4, d: 1 },
      { f: N.B4, d: 1, b: N.E3 },
      { f: N.A4, d: 1 },
      { f: N.G4, d: 1 },
      { f: N.G4, d: 1, b: N.E3 },
      { f: N.Fs4, d: 1 },
      { f: N.E4, d: 1 },
      { f: N.E4, d: 1, b: N.E3 },
      { f: N.G4, d: 1 },
      { f: N.B4, d: 1 },
      { f: N.E5, d: 1, b: N.E3 },
      { f: N.E5, d: 1 },
      { f: N.E5, d: 1 },
      { f: N.E5, d: 1, b: N.E3 },
      { f: N.D5, d: 1 },
      { f: N.C5, d: 1 },
      { f: N.C5, d: 1, b: N.A3 },
      { f: N.B4, d: 1 },
      { f: N.A4, d: 1 },
      { f: N.A4, d: 1, b: N.A3 },
      { f: N.B4, d: 1 },
      { f: N.C5, d: 1 },
      { f: N.B4, d: 1, b: N.B3 },
      { f: N.B4, d: 1 },
      { f: N.B4, d: 1 },
      { f: N.B4, d: 1, b: N.B3 },
      { f: N.C5, d: 1 },
      { f: N.B4, d: 1 },
      { f: N.A4, d: 1, b: N.B3 },
      { f: N.G4, d: 1 },
      { f: N.Fs4, d: 1 },
      { f: N.E4, d: 3, b: N.E3 },
    ],
  },
  {
    title: 'Faded',
    subtitle: 'Alan Walker · Piano Lounge',
    stepMs: 300,
    wave: 'sine',
    notes: [
      { f: N.Fs4, d: 1, b: N.Ds3 },
      { f: N.Fs4, d: 1 },
      { f: N.Fs4, d: 1 },
      { f: N.As4, d: 1 },
      { f: N.Ds5, d: 1, b: N.B3 },
      { f: N.Ds5, d: 1 },
      { f: N.Ds5, d: 1 },
      { f: N.Cs5, d: 1 },
      { f: N.As4, d: 1, b: N.Fs3 },
      { f: N.As4, d: 1 },
      { f: N.As4, d: 1 },
      { f: N.As4, d: 1 },
      { f: N.F4, d: 1, b: N.Cs3 },
      { f: N.F4, d: 1 },
      { f: N.F4, d: 1 },
      { f: N.Ds4, d: 1 },
    ],
  },
  {
    title: 'A Time For Us',
    subtitle: 'Nino Rota · Romeo & Juliet',
    stepMs: 340,
    wave: 'triangle',
    notes: [
      { f: N.A4, d: 2, b: N.A3 },
      { f: N.C5, d: 1 },
      { f: N.B4, d: 2, b: N.G3 },
      { f: N.G4, d: 1 },
      { f: N.A4, d: 2, b: N.F3 },
      { f: N.B4, d: 1 },
      { f: N.C5, d: 2, b: N.A3 },
      { f: N.A4, d: 1 },
      { f: N.G4, d: 2, b: N.E3 },
      { f: N.E4, d: 2 },
      { f: N.G4, d: 1 },
      { f: N.F4, d: 2, b: N.D3 },
      { f: N.D4, d: 1 },
      { f: N.E4, d: 2, b: N.E3 },
      { f: N.C5, d: 1 },
      { f: N.B4, d: 2, b: N.E3 },
      { f: N.Gs4, d: 1 },
      { f: N.A4, d: 3, b: N.A3 },
    ],
  },
  {
    title: 'Titanic',
    subtitle: 'My Heart Will Go On · Instrumental',
    stepMs: 310,
    wave: 'sine',
    notes: [
      { f: N.F4, d: 1.5, b: N.F3 },
      { f: N.F4, d: 0.5 },
      { f: N.F4, d: 1 },
      { f: N.F4, d: 1 },
      { f: N.E4, d: 1, b: N.C3 },
      { f: N.F4, d: 2 },
      { f: N.E4, d: 1 },
      { f: N.F4, d: 1.5, b: N.As3 },
      { f: N.G4, d: 1.5 },
      { f: N.A4, d: 2, b: N.C3 },
      { f: N.G4, d: 2 },
      { f: N.F4, d: 1.5, b: N.F3 },
      { f: N.F4, d: 0.5 },
      { f: N.F4, d: 1 },
      { f: N.F4, d: 1 },
      { f: N.E4, d: 1, b: N.C3 },
      { f: N.F4, d: 2 },
      { f: N.F4, d: 1 },
      { f: N.C4, d: 3, b: N.C3 },
    ],
  },
  {
    title: 'River Flows in You',
    subtitle: 'Yiruma · Solo Piano',
    stepMs: 240,
    wave: 'triangle',
    notes: [
      { f: N.A4, d: 1, b: N.Fs3 },
      { f: N.Gs4, d: 1 },
      { f: N.A4, d: 1 },
      { f: N.Gs4, d: 1 },
      { f: N.A4, d: 1, b: N.D3 },
      { f: N.E4, d: 1 },
      { f: N.A4, d: 1 },
      { f: N.D4, d: 2 },
      { f: N.A3, d: 1, b: N.A3 },
      { f: N.Cs4, d: 1 },
      { f: N.E4, d: 1 },
      { f: N.A4, d: 1 },
      { f: N.Gs4, d: 1, b: N.E3 },
      { f: N.A4, d: 1 },
      { f: N.E4, d: 1 },
      { f: N.Gs4, d: 1 },
      { f: N.E4, d: 3, b: N.E3 },
    ],
  },
];

export class VillaAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;

  // Cached procedural noise buffers for crisp zero-allocation foley
  private noiseBufShort: AudioBuffer | null = null;
  private noiseBufLong: AudioBuffer | null = null;
  private stepParity = 0;

  // Continuous ambient & music sources
  private musicTimer: number | null = null;
  private musicPlaying = false;
  private currentTrackIdx = 0;
  private currentNoteIdx = 0;

  private waterGain: GainNode | null = null;
  private waterSource: AudioBufferSourceNode | null = null;
  private activeWaterCount = 0;

  // Electric kettle boiling loop
  private kettleSource: AudioBufferSourceNode | null = null;
  private kettleGain: GainNode | null = null;
  private kettleBubbleTimer: number | null = null;

  // Microwave / oven cooking hum loop
  private cookOsc: OscillatorNode | null = null;
  private cookGain: GainNode | null = null;
  private activeCookCount = 0;

  // Induction pan/pot frying sizzle loop
  private sizzleSource: AudioBufferSourceNode | null = null;
  private sizzleGain: GainNode | null = null;
  private sizzlePopTimer: number | null = null;
  private activeSizzleCount = 0;

  // Washing machine tumble & water slosh loop
  private washerOsc: OscillatorNode | null = null;
  private washerGain: GainNode | null = null;
  private washerSloshTimer: number | null = null;
  private washerActive = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private getNoiseBuffer(long = false): AudioBuffer | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (long) {
      if (!this.noiseBufLong) {
        const len = Math.floor(ctx.sampleRate * 2.0);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBufLong = buf;
      }
      return this.noiseBufLong;
    }
    if (!this.noiseBufShort) {
      const len = Math.floor(ctx.sampleRate * 0.35);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBufShort = buf;
    }
    return this.noiseBufShort;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Crisp layered indoor/outdoor footsteps (granite marble click, wood resonance, bath tile, grass) */
  public playFootstep(surface: 'marble' | 'wood' | 'grass' | 'stone'): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(false);
    if (!ctx || !this.masterGain || !nBuf || this.muted) return;
    const now = ctx.currentTime;
    this.stepParity = 1 - this.stepParity;
    const pitchJitter = (this.stepParity === 0 ? 1.0 : 0.93) + (Math.random() - 0.5) * 0.06;

    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const nFilter = ctx.createBiquadFilter();
    const nGain = ctx.createGain();

    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();

    if (surface === 'marble') {
      nFilter.type = 'bandpass';
      nFilter.frequency.value = 1650 * pitchJitter;
      nFilter.Q.value = 1.6;
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(240 * pitchJitter, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(92, now + 0.05);
      bodyGain.gain.setValueAtTime(0.16, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    } else if (surface === 'wood') {
      nFilter.type = 'bandpass';
      nFilter.frequency.value = 820 * pitchJitter;
      nFilter.Q.value = 1.1;
      nGain.gain.setValueAtTime(0.2, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      bodyOsc.type = 'sine';
      bodyOsc.frequency.setValueAtTime(148 * pitchJitter, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(58, now + 0.085);
      bodyGain.gain.setValueAtTime(0.24, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    } else if (surface === 'stone') {
      nFilter.type = 'bandpass';
      nFilter.frequency.value = 2150 * pitchJitter;
      nFilter.Q.value = 2.0;
      nGain.gain.setValueAtTime(0.23, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(310 * pitchJitter, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(115, now + 0.045);
      bodyGain.gain.setValueAtTime(0.14, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    } else {
      nFilter.type = 'lowpass';
      nFilter.frequency.value = 650 * pitchJitter;
      nGain.gain.setValueAtTime(0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      bodyOsc.type = 'sine';
      bodyOsc.frequency.setValueAtTime(95 * pitchJitter, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(42, now + 0.065);
      bodyGain.gain.setValueAtTime(0.09, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    }

    nSrc.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.masterGain);
    nSrc.start(now);
    nSrc.stop(now + 0.11);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.11);
  }

  /** Realistic wooden door open/close: brass latch click + swing air/creak + solid closing thump */
  public playDoor(opening: boolean): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(false);
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    const latch = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(opening ? 880 : 620, now);
    latch.frequency.exponentialRampToValueAtTime(220, now + 0.045);
    latchGain.gain.setValueAtTime(0.2, now);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    latch.connect(latchGain);
    latchGain.connect(this.masterGain);
    latch.start(now);
    latch.stop(now + 0.06);

    if (nBuf) {
      const swSrc = ctx.createBufferSource();
      swSrc.buffer = nBuf;
      const swFlt = ctx.createBiquadFilter();
      swFlt.type = 'bandpass';
      swFlt.frequency.setValueAtTime(opening ? 340 : 480, now + 0.03);
      swFlt.frequency.linearRampToValueAtTime(opening ? 520 : 260, now + 0.28);
      swFlt.Q.value = 1.4;
      const swGain = ctx.createGain();
      swGain.gain.setValueAtTime(0.001, now + 0.03);
      swGain.gain.linearRampToValueAtTime(0.14, now + 0.12);
      swGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      swSrc.connect(swFlt);
      swFlt.connect(swGain);
      swGain.connect(this.masterGain);
      swSrc.start(now + 0.03);
      swSrc.stop(now + 0.32);
    }

    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    if (opening) {
      body.type = 'sawtooth';
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 460;
      f.Q.value = 6.0;
      body.frequency.setValueAtTime(195, now + 0.06);
      body.frequency.linearRampToValueAtTime(265, now + 0.25);
      bodyGain.gain.setValueAtTime(0.001, now + 0.06);
      bodyGain.gain.linearRampToValueAtTime(0.06, now + 0.14);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      body.connect(f);
      f.connect(bodyGain);
      bodyGain.connect(this.masterGain);
      body.start(now + 0.06);
      body.stop(now + 0.3);
    } else {
      body.type = 'sine';
      body.frequency.setValueAtTime(132, now + 0.18);
      body.frequency.exponentialRampToValueAtTime(46, now + 0.29);
      bodyGain.gain.setValueAtTime(0.3, now + 0.18);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
      body.connect(bodyGain);
      bodyGain.connect(this.masterGain);
      body.start(now + 0.18);
      body.stop(now + 0.32);
    }
  }

  /** Realistic cabinet / wardrobe / fridge door open & soft-close bump */
  public playCabinet(opening: boolean): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(false);
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 440 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 190 : 95, now + 0.085);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);

    if (nBuf) {
      const sSrc = ctx.createBufferSource();
      sSrc.buffer = nBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = opening ? 950 : 620;
      flt.Q.value = 1.5;
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.12, now + 0.04);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      sSrc.connect(flt);
      flt.connect(sGain);
      sGain.connect(this.masterGain);
      sSrc.start(now);
      sSrc.stop(now + 0.2);
    }

    if (!opening) {
      const thud = ctx.createOscillator();
      const tGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(165, now + 0.12);
      thud.frequency.exponentialRampToValueAtTime(62, now + 0.2);
      tGain.gain.setValueAtTime(0.22, now + 0.12);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      thud.connect(tGain);
      tGain.connect(this.masterGain);
      thud.start(now + 0.12);
      thud.stop(now + 0.23);
    }
  }

  /** Realistic curtain pull: heavy fabric rustle + gliding brass rings clinking along the rod */
  public playCurtain(drawing: boolean): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain || !nBuf || this.muted) return;
    const now = ctx.currentTime;

    const cloth = ctx.createBufferSource();
    cloth.buffer = nBuf;
    const cFilter = ctx.createBiquadFilter();
    cFilter.type = 'bandpass';
    cFilter.frequency.setValueAtTime(drawing ? 1200 : 1850, now);
    cFilter.frequency.linearRampToValueAtTime(drawing ? 2100 : 1050, now + 0.42);
    cFilter.Q.value = 0.9;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.001, now);
    cGain.gain.linearRampToValueAtTime(0.17, now + 0.08);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    cloth.connect(cFilter);
    cFilter.connect(cGain);
    cGain.connect(this.masterGain);
    cloth.start(now);
    cloth.stop(now + 0.48);

    for (let i = 0; i < 4; i++) {
      const t = now + 0.04 + i * 0.075;
      const ring = ctx.createOscillator();
      const rGain = ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(2400 + i * 260 + Math.random() * 140, t);
      rGain.gain.setValueAtTime(0.032, t);
      rGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.05);
      ring.connect(rGain);
      rGain.connect(this.masterGain);
      ring.start(t);
      ring.stop(t + 0.055);
    }
  }

  /** Soft woven cotton/linen fabric rustle when picking up or loading laundry clothes */
  public playClothRustle(): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain || !nBuf || this.muted) return;
    const now = ctx.currentTime;

    const cloth = ctx.createBufferSource();
    cloth.buffer = nBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(780, now);
    filter.frequency.linearRampToValueAtTime(1450, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.32);
    filter.Q.value = 1.05;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    cloth.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    cloth.start(now);
    cloth.stop(now + 0.36);
  }

  /** Realistic toilet flush: chrome lever click + rushing swirl vortex + cistern refill hiss */
  public playToiletFlush(): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain || !nBuf || this.muted) return;
    const now = ctx.currentTime;

    const btn = ctx.createOscillator();
    const btnGain = ctx.createGain();
    btn.type = 'triangle';
    btn.frequency.setValueAtTime(920, now);
    btn.frequency.exponentialRampToValueAtTime(280, now + 0.04);
    btnGain.gain.setValueAtTime(0.16, now);
    btnGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    btn.connect(btnGain);
    btnGain.connect(this.masterGain);
    btn.start(now);
    btn.stop(now + 0.05);

    const rush = ctx.createBufferSource();
    rush.buffer = nBuf;
    rush.loop = true;
    const rFilter = ctx.createBiquadFilter();
    rFilter.type = 'bandpass';
    rFilter.frequency.setValueAtTime(700, now + 0.05);
    rFilter.frequency.linearRampToValueAtTime(1650, now + 0.45);
    rFilter.frequency.exponentialRampToValueAtTime(340, now + 2.0);
    rFilter.Q.value = 1.25;
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.001, now + 0.04);
    rGain.gain.linearRampToValueAtTime(0.32, now + 0.3);
    rGain.gain.setValueAtTime(0.26, now + 1.15);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
    rush.connect(rFilter);
    rFilter.connect(rGain);
    rGain.connect(this.masterGain);
    rush.start(now + 0.04);
    rush.stop(now + 2.4);

    const refill = ctx.createBufferSource();
    refill.buffer = nBuf;
    refill.loop = true;
    const hFilter = ctx.createBiquadFilter();
    hFilter.type = 'highpass';
    hFilter.frequency.value = 2600;
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.001, now + 1.3);
    hGain.gain.linearRampToValueAtTime(0.065, now + 1.8);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 3.4);
    refill.connect(hFilter);
    hFilter.connect(hGain);
    hGain.connect(this.masterGain);
    refill.start(now + 1.3);
    refill.stop(now + 3.45);
  }

  /** Crisp porcelain/wood placement clink when putting an object down on a table, counter, or rack */
  public playPlaceOnTable(): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(false);
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    const knock = ctx.createOscillator();
    const kGain = ctx.createGain();
    knock.type = 'sine';
    knock.frequency.setValueAtTime(210, now);
    knock.frequency.exponentialRampToValueAtTime(78, now + 0.065);
    kGain.gain.setValueAtTime(0.24, now);
    kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    knock.connect(kGain);
    kGain.connect(this.masterGain);
    knock.start(now);
    knock.stop(now + 0.08);

    const clink = ctx.createOscillator();
    const cGain = ctx.createGain();
    clink.type = 'triangle';
    clink.frequency.setValueAtTime(1480 + Math.random() * 180, now);
    clink.frequency.exponentialRampToValueAtTime(920, now + 0.032);
    cGain.gain.setValueAtTime(0.14, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    clink.connect(cGain);
    cGain.connect(this.masterGain);
    clink.start(now);
    clink.stop(now + 0.045);

    if (nBuf) {
      const tap = ctx.createBufferSource();
      tap.buffer = nBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      tap.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      tap.start(now);
      tap.stop(now + 0.04);
    }
  }

  /** Dry cascading coffee beans or tea leaves pouring into hopper / teapot */
  public playBeanPour(): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(false);
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    if (nBuf) {
      const bag = ctx.createBufferSource();
      bag.buffer = nBuf;
      const bf = ctx.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.value = 1550;
      bf.Q.value = 1.1;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.linearRampToValueAtTime(0.09, now + 0.08);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      bag.connect(bf);
      bf.connect(bg);
      bg.connect(this.masterGain);
      bag.start(now);
      bag.stop(now + 0.35);
    }

    for (let i = 0; i < 14; i++) {
      const t = now + 0.03 + i * 0.032 + Math.random() * 0.015;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const freq = 1450 + Math.random() * 980;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.022);
      g.gain.setValueAtTime(0.065, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.03);
    }
  }

  /** Realistic conical burr coffee grinder motor + roasted bean crunch */
  public playCoffeeGrind(): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const dur = 1.55;

    const motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(118, now);
    motor.frequency.linearRampToValueAtTime(168, now + 0.14);
    motor.frequency.setValueAtTime(162, now + dur - 0.2);
    motor.frequency.exponentialRampToValueAtTime(75, now + dur);

    const mFilter = ctx.createBiquadFilter();
    mFilter.type = 'lowpass';
    mFilter.frequency.value = 540;
    const mGain = ctx.createGain();
    mGain.gain.setValueAtTime(0.001, now);
    mGain.gain.linearRampToValueAtTime(0.14, now + 0.1);
    mGain.gain.setValueAtTime(0.12, now + dur - 0.2);
    mGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    motor.connect(mFilter);
    mFilter.connect(mGain);
    mGain.connect(this.masterGain);
    motor.start(now);
    motor.stop(now + dur + 0.04);

    if (nBuf) {
      const crunch = ctx.createBufferSource();
      crunch.buffer = nBuf;
      const cf = ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.setValueAtTime(1850, now);
      cf.frequency.linearRampToValueAtTime(1250, now + dur);
      cf.Q.value = 1.3;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(0.16, now + 0.14);
      cg.gain.setValueAtTime(0.13, now + dur - 0.22);
      cg.gain.exponentialRampToValueAtTime(0.001, now + dur);
      crunch.connect(cf);
      cf.connect(cg);
      cg.connect(this.masterGain);
      crunch.start(now);
      crunch.stop(now + dur + 0.02);
    }
  }

  /** Warm pitch-rising liquid pour (hot espresso, boiling kettle water, or steeped tea into porcelain cup) */
  public playLiquidPour(durationSec = 1.15): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain || !nBuf || this.muted) return;
    const now = ctx.currentTime;

    const stream = ctx.createBufferSource();
    stream.buffer = nBuf;
    stream.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1320, now + durationSec * 0.92);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.12);
    gain.gain.setValueAtTime(0.14, now + durationSec * 0.82);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    stream.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    stream.start(now);
    stream.stop(now + durationSec + 0.03);

    for (let i = 0; i < 6; i++) {
      const t = now + 0.1 + i * (durationSec / 7);
      const drop = ctx.createOscillator();
      const dg = ctx.createGain();
      drop.type = 'sine';
      const f0 = 560 + i * 110 + Math.random() * 60;
      drop.frequency.setValueAtTime(f0, t);
      drop.frequency.exponentialRampToValueAtTime(f0 * 1.48, t + 0.055);
      dg.gain.setValueAtTime(0.035, t);
      dg.gain.exponentialRampToValueAtTime(0.0008, t + 0.065);
      drop.connect(dg);
      dg.connect(this.masterGain);
      drop.start(t);
      drop.stop(t + 0.07);
    }
  }

  /** Crisp 3-stroke chef knife chopping food on a solid hardwood cutting board */
  public playKnifeChop(): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(false);
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    [0, 0.15, 0.31].forEach((offset, idx) => {
      const t = now + offset;
      // Hardwood cutting board resonant thud
      const board = ctx.createOscillator();
      const bg = ctx.createGain();
      board.type = 'sine';
      board.frequency.setValueAtTime(215 - idx * 12, t);
      board.frequency.exponentialRampToValueAtTime(72, t + 0.055);
      bg.gain.setValueAtTime(0.26, t);
      bg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      board.connect(bg);
      bg.connect(this.masterGain!);
      board.start(t);
      board.stop(t + 0.07);

      // Steel blade slice + crisp food sever
      if (nBuf) {
        const slice = ctx.createBufferSource();
        slice.buffer = nBuf;
        const sf = ctx.createBiquadFilter();
        sf.type = 'bandpass';
        sf.frequency.value = 2450 + idx * 150;
        sf.Q.value = 1.8;
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.15, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        slice.connect(sf);
        sf.connect(sg);
        sg.connect(this.masterGain!);
        slice.start(t);
        slice.stop(t + 0.05);
      }
    });
  }

  /** Fine porcelain bowl / plate / chopsticks clink */
  public playDishClink(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    [1860, 2790].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq + (Math.random() - 0.5) * 90, now);
      g.gain.setValueAtTime(i === 0 ? 0.14 : 0.06, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.17);
    });
  }

  /** Pleasant chopsticks/spoon tap against ceramic bowl + warm savory bite foley */
  public playEatUtensil(): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(false);
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    this.playDishClink();

    if (nBuf) {
      [0.12, 0.3].forEach((off) => {
        const t = now + off;
        const chew = ctx.createBufferSource();
        chew.buffer = nBuf;
        const cf = ctx.createBiquadFilter();
        cf.type = 'bandpass';
        cf.frequency.value = 920;
        cf.Q.value = 1.4;
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(0.09, t);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        chew.connect(cf);
        cf.connect(cg);
        cg.connect(this.masterGain!);
        chew.start(t);
        chew.stop(t + 0.09);
      });
    }
  }

  /** Dish soap squeeze squirt + effervescent frothy foam scrub */
  public playSoapFoam(): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain || !nBuf || this.muted) return;
    const now = ctx.currentTime;

    // Bottle squeeze squirt
    const squirt = ctx.createBufferSource();
    squirt.buffer = nBuf;
    const sqF = ctx.createBiquadFilter();
    sqF.type = 'bandpass';
    sqF.frequency.setValueAtTime(750, now);
    sqF.frequency.exponentialRampToValueAtTime(2200, now + 0.22);
    sqF.Q.value = 2.4;
    const sqG = ctx.createGain();
    sqG.gain.setValueAtTime(0.001, now);
    sqG.gain.linearRampToValueAtTime(0.16, now + 0.05);
    sqG.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    squirt.connect(sqF);
    sqF.connect(sqG);
    sqG.connect(this.masterGain);
    squirt.start(now);
    squirt.stop(now + 0.26);

    // Bubbly foam lather pops
    for (let i = 0; i < 12; i++) {
      const t = now + 0.16 + i * 0.055;
      const b = ctx.createOscillator();
      const bg = ctx.createGain();
      b.type = 'sine';
      const f = 680 + Math.random() * 920;
      b.frequency.setValueAtTime(f, t);
      b.frequency.exponentialRampToValueAtTime(f * 1.75, t + 0.04);
      bg.gain.setValueAtTime(0.032, t);
      bg.gain.exponentialRampToValueAtTime(0.0008, t + 0.045);
      b.connect(bg);
      bg.connect(this.masterGain);
      b.start(t);
      b.stop(t + 0.05);
    }
  }

  /** Pedal trash bin metallic flip lid sound */
  public playTrashLid(opening: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 520 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 760 : 120, now + 0.09);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Realistic oil & food frying sizzle loop on the 2-zone induction cooktop */
  public setPanSizzle(delta: number): void {
    this.activeSizzleCount = Math.max(0, this.activeSizzleCount + delta);
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain) return;

    if (this.activeSizzleCount > 0 && !this.sizzleSource && nBuf) {
      const src = ctx.createBufferSource();
      src.buffer = nBuf;
      src.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1850;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3600;
      bp.Q.value = 0.75;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.11, ctx.currentTime + 0.35);

      src.connect(hp);
      hp.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      src.start();

      this.sizzleSource = src;
      this.sizzleGain = gain;

      this.sizzlePopTimer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || this.muted) return;
        const t = this.ctx.currentTime;
        const pop = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        pop.type = 'triangle';
        const f = 1400 + Math.random() * 2200;
        pop.frequency.setValueAtTime(f, t);
        pop.frequency.exponentialRampToValueAtTime(420, t + 0.018);
        pg.gain.setValueAtTime(0.038, t);
        pg.gain.exponentialRampToValueAtTime(0.0008, t + 0.022);
        pop.connect(pg);
        pg.connect(this.masterGain);
        pop.start(t);
        pop.stop(t + 0.025);
      }, 120);
    } else if (this.activeSizzleCount === 0 && this.sizzleSource && this.sizzleGain) {
      const s = this.sizzleSource;
      const g = this.sizzleGain;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      window.setTimeout(() => {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // ignore
        }
      }, 240);
      this.sizzleSource = null;
      this.sizzleGain = null;
      if (this.sizzlePopTimer !== null) {
        window.clearInterval(this.sizzlePopTimer);
        this.sizzlePopTimer = null;
      }
    }
  }

  /** Realistic washing machine drum motor spin & soapy water slosh loop */
  public setWasherCycle(active: boolean): void {
    if (active === this.washerActive) return;
    this.washerActive = active;
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain) return;

    if (active && !this.washerOsc) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 92;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 230;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.075, ctx.currentTime + 0.35);

      osc.connect(flt);
      flt.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      this.washerOsc = osc;
      this.washerGain = gain;

      let dir = 1;
      this.washerSloshTimer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || this.muted || !this.washerOsc) return;
        const now = this.ctx.currentTime;
        dir = -dir;
        this.washerOsc.frequency.setTargetAtTime(dir > 0 ? 124 : 86, now, 0.22);

        if (nBuf) {
          const slosh = this.ctx.createBufferSource();
          slosh.buffer = nBuf;
          const sf = this.ctx.createBiquadFilter();
          sf.type = 'bandpass';
          sf.frequency.setValueAtTime(480, now);
          sf.frequency.linearRampToValueAtTime(860, now + 0.32);
          sf.Q.value = 1.3;
          const sg = this.ctx.createGain();
          sg.gain.setValueAtTime(0.001, now);
          sg.gain.linearRampToValueAtTime(0.11, now + 0.16);
          sg.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
          slosh.connect(sf);
          sf.connect(sg);
          sg.connect(this.masterGain);
          slosh.start(now);
          slosh.stop(now + 0.58);
        }
      }, 780);
    } else if (!active && this.washerOsc && this.washerGain) {
      const o = this.washerOsc;
      const g = this.washerGain;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      window.setTimeout(() => {
        try {
          o.stop();
          o.disconnect();
        } catch {
          // ignore
        }
      }, 240);
      this.washerOsc = null;
      this.washerGain = null;
      if (this.washerSloshTimer !== null) {
        window.clearInterval(this.washerSloshTimer);
        this.washerSloshTimer = null;
      }
    }
  }

  /** Continuous bubbling boil sound for the electric kettle */
  public setKettleBoiling(boiling: boolean): void {
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain) return;

    if (boiling && !this.kettleSource && nBuf) {
      const src = ctx.createBufferSource();
      src.buffer = nBuf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 880;
      filter.Q.value = 0.75;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 0.6);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start();

      this.kettleSource = src;
      this.kettleGain = gain;

      this.kettleBubbleTimer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || this.muted) return;
        const t = this.ctx.currentTime;
        const b = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        b.type = 'sine';
        const base = 340 + Math.random() * 420;
        b.frequency.setValueAtTime(base, t);
        b.frequency.exponentialRampToValueAtTime(base * 1.9, t + 0.045);
        bg.gain.setValueAtTime(0.035, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        b.connect(bg);
        bg.connect(this.masterGain);
        b.start(t);
        b.stop(t + 0.06);
      }, 135);
    } else if (!boiling && this.kettleSource && this.kettleGain) {
      const s = this.kettleSource;
      const g = this.kettleGain;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.09);
      window.setTimeout(() => {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // ignore
        }
      }, 260);
      this.kettleSource = null;
      this.kettleGain = null;
      if (this.kettleBubbleTimer !== null) {
        window.clearInterval(this.kettleBubbleTimer);
        this.kettleBubbleTimer = null;
      }
    }
  }

  /** Subtle warm hum while microwave or convection oven is actively cooking */
  public setCookingHum(delta: number): void {
    this.activeCookCount = Math.max(0, this.activeCookCount + delta);
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (this.activeCookCount > 0 && !this.cookOsc) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 108;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.075, ctx.currentTime + 0.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      this.cookOsc = osc;
      this.cookGain = gain;
    } else if (this.activeCookCount === 0 && this.cookOsc && this.cookGain) {
      const o = this.cookOsc;
      const g = this.cookGain;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      window.setTimeout(() => {
        try {
          o.stop();
          o.disconnect();
        } catch {
          // ignore
        }
      }, 220);
      this.cookOsc = null;
      this.cookGain = null;
    }
  }

  /** Crisp oven / microwave / washer completion chime */
  public playCookingDoneDing(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    [1567.98, 3135.96].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(i === 0 ? 0.22 : 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 1.0);
    });
  }

  public playSwitch(on: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1400 : 950, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 650 : 420, now + 0.025);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playApplianceChime(on: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    const notes = on ? [523.25, 659.25, 783.99] : [659.25, 440];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      gain.gain.setValueAtTime(0.001, now + idx * 0.075);
      gain.gain.linearRampToValueAtTime(0.09, now + idx * 0.075 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.26);
    });
  }

  public playCoffeeBrew(): void {
    this.playLiquidPour(1.25);
  }

  public playSeat(sitting: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(sitting ? 150 : 115, now);
    osc.frequency.exponentialRampToValueAtTime(sitting ? 82 : 175, now + 0.16);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public setWaterFlow(delta: number): void {
    this.activeWaterCount = Math.max(0, this.activeWaterCount + delta);
    const ctx = this.ensureContext();
    const nBuf = this.getNoiseBuffer(true);
    if (!ctx || !this.masterGain) return;

    if (this.activeWaterCount > 0 && !this.waterSource && nBuf) {
      const src = ctx.createBufferSource();
      src.buffer = nBuf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1520;
      filter.Q.value = 0.85;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.11, ctx.currentTime + 0.2);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start();

      this.waterSource = src;
      this.waterGain = gain;
    } else if (this.activeWaterCount === 0 && this.waterSource && this.waterGain) {
      const g = this.waterGain;
      const s = this.waterSource;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      window.setTimeout(() => {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // ignore
        }
      }, 250);
      this.waterSource = null;
      this.waterGain = null;
    }
  }

  public isMusicPlaying(): boolean {
    return this.musicPlaying;
  }

  public getCurrentTrackTitle(): string {
    return MUSIC_TRACKS[this.currentTrackIdx]?.title ?? 'Romance';
  }

  public getCurrentTrackSubtitle(): string {
    return MUSIC_TRACKS[this.currentTrackIdx]?.subtitle ?? 'Hi-Fi Stereo';
  }

  /** Starts playing a random recognizable melody (Romance, Faded, A Time For Us, Titanic, River Flows in You) */
  public startRandomMusicTrack(avoidCurrent = false): string {
    this.stopMusic();
    let idx = Math.floor(Math.random() * MUSIC_TRACKS.length);
    if (avoidCurrent && MUSIC_TRACKS.length > 1 && idx === this.currentTrackIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (MUSIC_TRACKS.length - 1))) % MUSIC_TRACKS.length;
    }
    this.currentTrackIdx = idx;
    this.currentNoteIdx = 0;
    this.musicPlaying = true;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return this.getCurrentTrackTitle();

    const scheduleNextNote = () => {
      if (!this.musicPlaying || !this.ctx || !this.masterGain) return;
      const track = MUSIC_TRACKS[this.currentTrackIdx];
      const note = track.notes[this.currentNoteIdx % track.notes.length];
      this.currentNoteIdx++;

      const durSec = (note.d * track.stepMs) / 1000;
      if (!this.muted && note.f > 0) {
        const now = this.ctx.currentTime;

        // Lead melody voice (warm acoustic guitar / felt piano envelope)
        const lead = this.ctx.createOscillator();
        const leadHarm = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        lead.type = track.wave;
        lead.frequency.setValueAtTime(note.f, now);
        leadHarm.type = 'sine';
        leadHarm.frequency.setValueAtTime(note.f * 2, now);

        const harmGain = this.ctx.createGain();
        harmGain.gain.value = 0.22;

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2200, now);
        filter.frequency.exponentialRampToValueAtTime(950, now + Math.max(0.18, durSec * 0.9));

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.085, now + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0009, now + Math.max(0.24, durSec * 1.15));

        lead.connect(filter);
        leadHarm.connect(harmGain);
        harmGain.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        lead.start(now);
        leadHarm.start(now);
        lead.stop(now + durSec * 1.2 + 0.05);
        leadHarm.stop(now + durSec * 1.2 + 0.05);

        // Warm bass + fifth accompaniment note when chord changes
        if (note.b) {
          [note.b, note.b * 1.5].forEach((bf, bi) => {
            const bass = this.ctx!.createOscillator();
            const bg = this.ctx!.createGain();
            bass.type = 'sine';
            bass.frequency.setValueAtTime(bf, now + bi * 0.05);
            bg.gain.setValueAtTime(0.001, now + bi * 0.05);
            bg.gain.linearRampToValueAtTime(bi === 0 ? 0.068 : 0.038, now + bi * 0.05 + 0.03);
            bg.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);
            bass.connect(bg);
            bg.connect(this.masterGain!);
            bass.start(now + bi * 0.05);
            bass.stop(now + 1.0);
          });
        }
      }

      this.musicTimer = window.setTimeout(scheduleNextNote, Math.max(110, note.d * track.stepMs));
    };

    scheduleNextNote();
    return this.getCurrentTrackTitle();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public setVinylMusic(playing: boolean): void {
    if (playing === this.musicPlaying) return;
    if (playing) {
      this.startRandomMusicTrack(false);
    } else {
      this.stopMusic();
    }
  }

  /** Immediately stops continuous loops (water, kettle, cooking, sizzle, washer, music) when switching apartments */
  public stopAllLoops(): void {
    this.stopMusic();
    this.setKettleBoiling(false);
    this.setWasherCycle(false);
    this.activeCookCount = 0;
    this.activeWaterCount = 0;
    this.activeSizzleCount = 0;
    if (this.cookOsc) {
      try {
        this.cookOsc.stop();
        this.cookOsc.disconnect();
      } catch {
        // ignore
      }
      this.cookOsc = null;
      this.cookGain = null;
    }
    if (this.waterSource) {
      try {
        this.waterSource.stop();
        this.waterSource.disconnect();
      } catch {
        // ignore
      }
      this.waterSource = null;
      this.waterGain = null;
    }
    if (this.sizzleSource) {
      try {
        this.sizzleSource.stop();
        this.sizzleSource.disconnect();
      } catch {
        // ignore
      }
      this.sizzleSource = null;
      this.sizzleGain = null;
    }
    if (this.sizzlePopTimer !== null) {
      window.clearInterval(this.sizzlePopTimer);
      this.sizzlePopTimer = null;
    }
  }

  public dispose(): void {
    this.stopAllLoops();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
