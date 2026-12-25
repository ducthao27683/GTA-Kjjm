// Procedural Web Audio API SFX + Local-Cached MP3 Game Soundtrack + Vietnamese Voice Engine
import { fetchBinaryWithLocalCache } from '../scene/staticModelLocalCache';

export const GAME_BGM_TRACK_URL = '/assets/Tang1/aistudio/Morning_on_the_Veranda_15a4a5d6.mp3';

type VoiceArchetype =
  | 'child_boy'
  | 'child_girl'
  | 'young_female'
  | 'elder_female'
  | 'young_male'
  | 'elder_male';

type VoiceMood = 'bump' | 'angry' | 'pain_light' | 'pain_heavy' | 'panic' | 'staff_cry';

class MallSoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private bgmBusGain: GainNode | null = null;
  private bgmDryGain: GainNode | null = null;
  private bgmDelayNode: DelayNode | null = null;
  private bgmDelayFeedback: GainNode | null = null;
  private bgmDelayFilter: BiquadFilterNode | null = null;
  private bgmRunning = false;
  private bgmNextStepTime = 0;
  private bgmStepIndex = 0;
  private bgmCycleIndex = 0;
  private bgmAudioEl: HTMLAudioElement | null = null;
  private bgmBlobUrl: string | null = null;
  private bgmPreloadPromise: Promise<void> | null = null;
  private bgmDuckTimer: number | null = null;
  private readonly bgmNormalVolume = 0.34;
  private noiseBuffer: AudioBuffer | null = null;
  private crashNoiseBuffer: AudioBuffer | null = null;
  private whooshBuffer: AudioBuffer | null = null;
  private shakerBuffer: AudioBuffer | null = null;
  private bgmTimer: number | null = null;
  private sfxCounter = 0;

  private muted = false;
  private unlocked = false;
  private voicesLoaded = false;

  private massageHumGain: GainNode | null = null;
  private massageHumOscA: OscillatorNode | null = null;
  private massageHumOscB: OscillatorNode | null = null;
  private massageHumLfo: OscillatorNode | null = null;
  private massageHumActive = false;

  private carEngineGain: GainNode | null = null;
  private carEngineOscA: OscillatorNode | null = null;
  private carEngineOscB: OscillatorNode | null = null;
  private carEngineFilter: BiquadFilterNode | null = null;
  private carEngineRunning = false;
  private carRevStartedAtMs = 0;
  private carWasRevving = false;

  private carHornGain: GainNode | null = null;
  private carHornOscA: OscillatorNode | null = null;
  private carHornOscB: OscillatorNode | null = null;
  private carHornActive = false;

  private rollingNoiseBuffer: AudioBuffer | null = null;
  private sportGearActive: 'patin' | 'kick_scooter' | null = null;
  private sportRollSource: AudioBufferSourceNode | null = null;
  private sportRollFilter: BiquadFilterNode | null = null;
  private sportRollGain: GainNode | null = null;
  private sportBearingOsc: OscillatorNode | null = null;
  private sportBearingGain: GainNode | null = null;
  private sportLastStrideIdx = -1;
  private sportLastCarveMs = 0;
  private sportLastKickPushMs = 0;

  public initAutoUnlock(): void {
    if (typeof window === 'undefined') return;

    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        const list = window.speechSynthesis.getVoices();
        if (list.length > 0) this.voicesLoaded = true;
      };
      loadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    }

    const unlock = () => {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const tryStart = () => {
        if (this.ctx && this.ctx.state === 'running') {
          this.unlocked = true;
          if (!this.muted) {
            this.startRandomSupermarketBgm();
          }
        }
      };

      if (ctx.state === 'suspended') {
        void ctx.resume().then(tryStart).catch(() => {});
      } else {
        tryStart();
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    // Pause BGM scheduling gracefully while browser tab is hidden to save battery & prevent burst catch-up
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.pauseBgmScheduler();
      } else if (this.unlocked && !this.muted) {
        this.startRandomSupermarketBgm();
      }
    });
  }

  /**
   * Downloads the attached game soundtrack MP3 into local IndexedDB cache on initial game load
   * and binds it to a local Blob URL so background playback never hits the network again.
   */
  public preloadBgmToLocalCache(): Promise<void> {
    if (typeof window === 'undefined') return Promise.resolve();
    if (this.bgmPreloadPromise) return this.bgmPreloadPromise;
    this.bgmPreloadPromise = (async () => {
      try {
        const cached = await fetchBinaryWithLocalCache(GAME_BGM_TRACK_URL);
        if (cached && cached.buffer && cached.buffer.byteLength > 0) {
          const blob = new Blob([cached.buffer], { type: 'audio/mpeg' });
          this.bgmBlobUrl = URL.createObjectURL(blob);
          this.ensureBgmAudioElement();
        }
      } catch {
        // Fallback to direct local static asset path if cache fails
        this.ensureBgmAudioElement();
      }
    })();
    return this.bgmPreloadPromise;
  }

  private ensureBgmAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.bgmAudioEl) {
      const el = new Audio(this.bgmBlobUrl || GAME_BGM_TRACK_URL);
      el.loop = true;
      el.preload = 'auto';
      el.volume = this.muted ? 0 : this.bgmNormalVolume;
      this.bgmAudioEl = el;
    } else if (this.bgmBlobUrl && this.bgmAudioEl.src !== this.bgmBlobUrl) {
      const wasPlaying = !this.bgmAudioEl.paused;
      this.bgmAudioEl.src = this.bgmBlobUrl;
      if (wasPlaying && !this.muted) {
        void this.bgmAudioEl.play().catch(() => {});
      }
    }
    return this.bgmAudioEl;
  }

  /** Safe public entry point invoked when the 3D mall world finishes loading */
  public ensureBgmStarted(): void {
    const ctx = this.ensureContext();
    if (this.muted) return;
    if (ctx && ctx.state === 'running') {
      this.unlocked = true;
      this.startRandomSupermarketBgm();
    } else if (ctx && ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (this.ctx?.state === 'running') {
            this.unlocked = true;
            if (!this.muted) this.startRandomSupermarketBgm();
          }
        })
        .catch(() => {});
    } else {
      this.startRandomSupermarketBgm();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();

      // Master dynamics compressor so loud combat hits, crashes & voices punch hard without harsh clipping
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -13;
      this.compressor.knee.value = 14;
      this.compressor.ratio.value = 4.5;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.14;
      this.compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1.15;
      this.masterGain.connect(this.compressor);

      // Dedicated multi-instrument BGM submix bus with subtle warm hall echo send
      this.bgmBusGain = this.ctx.createGain();
      this.bgmBusGain.gain.value = 0.24;
      this.bgmDryGain = this.ctx.createGain();
      this.bgmDryGain.gain.value = 0.92;
      this.bgmBusGain.connect(this.bgmDryGain);
      this.bgmDryGain.connect(this.masterGain);

      this.bgmDelayNode = this.ctx.createDelay(0.6);
      this.bgmDelayNode.delayTime.value = 0.283; // dotted-eighth / eighth groove slapback at 106 BPM
      this.bgmDelayFilter = this.ctx.createBiquadFilter();
      this.bgmDelayFilter.type = 'lowpass';
      this.bgmDelayFilter.frequency.value = 2150;
      this.bgmDelayFeedback = this.ctx.createGain();
      this.bgmDelayFeedback.gain.value = 0.24;
      const bgmWetGain = this.ctx.createGain();
      bgmWetGain.gain.value = 0.22;

      this.bgmBusGain.connect(this.bgmDelayNode);
      this.bgmDelayNode.connect(this.bgmDelayFilter);
      this.bgmDelayFilter.connect(this.bgmDelayFeedback);
      this.bgmDelayFeedback.connect(this.bgmDelayNode);
      this.bgmDelayFilter.connect(bgmWetGain);
      bgmWetGain.connect(this.masterGain);

      const sr = this.ctx.sampleRate;

      // 1. Pre-build 140ms crisp transient noise buffer (punches, slaps, footsteps, sharp cracks)
      const len = Math.floor(sr * 0.14);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.032));
      }
      this.noiseBuffer = buf;

      // 2. Pre-build 750ms rich full-spectrum debris/crash noise buffer (car impacts, shelves toppling, shattering)
      const cLen = Math.floor(sr * 0.75);
      const cBuf = this.ctx.createBuffer(1, cLen, sr);
      const cData = cBuf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < cLen; i++) {
        const white = Math.random() * 2 - 1;
        prev = prev * 0.42 + white * 0.58;
        const crackle = Math.random() < 0.035 ? (Math.random() * 2 - 1) * 1.45 : 0;
        const env = Math.exp(-i / (sr * 0.28));
        cData[i] = Math.max(-1, Math.min(1, (white * 0.55 + prev * 0.45 + crackle) * env));
      }
      this.crashNoiseBuffer = cBuf;

      // 3. Pre-build 280ms smooth pink-ish air whoosh buffer (punches, kicks, shoves, flying props)
      const wLen = Math.floor(sr * 0.28);
      const wBuf = this.ctx.createBuffer(1, wLen, sr);
      const wData = wBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < wLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        const pink = (b0 + b1 + b2 + white * 0.14) * 1.8;
        const tNorm = i / wLen;
        const bell = Math.sin(tNorm * Math.PI);
        wData[i] = Math.max(-1, Math.min(1, pink * bell));
      }
      this.whooshBuffer = wBuf;

      // 4. Pre-build 45ms short crisp brush buffer
      const sLen = Math.floor(sr * 0.045);
      const sBuf = this.ctx.createBuffer(1, sLen, sr);
      const sData = sBuf.getChannelData(0);
      for (let i = 0; i < sLen; i++) {
        sData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.011));
      }
      this.shakerBuffer = sBuf;

      // 5. Pre-build 2.2s seamless looping urethane-wheel-on-marble rolling noise buffer (Patin & Kick Scooter)
      const rLen = Math.floor(sr * 2.2);
      const rBuf = this.ctx.createBuffer(1, rLen, sr);
      const rData = rBuf.getChannelData(0);
      let rb0 = 0;
      let rb1 = 0;
      let rb2 = 0;
      for (let i = 0; i < rLen; i++) {
        const white = Math.random() * 2 - 1;
        rb0 = 0.996 * rb0 + white * 0.035;
        rb1 = 0.978 * rb1 + white * 0.055;
        rb2 = 0.910 * rb2 + white * 0.090;
        // Subtle mall marble tile seam micro-modulation every ~0.36s
        const seamWave = 1 + 0.14 * Math.pow(Math.abs(Math.sin((i / sr) * Math.PI * 2.8)), 10);
        const raw = (rb0 + rb1 * 0.85 + rb2 * 0.55 + white * 0.18) * 1.15 * seamWave;
        rData[i] = Math.max(-1, Math.min(1, raw));
      }
      // Crossfade last 80ms into first 80ms for click-free infinite loop
      const fadeLen = Math.floor(sr * 0.08);
      for (let i = 0; i < fadeLen; i++) {
        const t = i / fadeLen;
        const tailIdx = rLen - fadeLen + i;
        rData[tailIdx] = rData[tailIdx] * (1 - t) + rData[i] * t;
      }
      this.rollingNoiseBuffer = rBuf;
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    const ctx = this.ensureContext();
    if (ctx && this.masterGain) {
      if (!muted && ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          if (this.ctx?.state === 'running') {
            this.unlocked = true;
            this.startRandomSupermarketBgm();
          }
        });
      }
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1.15, ctx.currentTime, 0.04);
    }
    if (muted) {
      this.pauseBgmScheduler();
      this.stopSportGearSound();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } else if (this.unlocked) {
      this.startRandomSupermarketBgm();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Gently dips BGM level during speech or heavy impacts so voices/SFX stay crystal-clear */
  private duckBgm(holdSec = 0.45, targetLevel = 0.14): void {
    if (this.muted) return;
    const el = this.bgmAudioEl;
    if (!el) return;
    try {
      el.volume = Math.max(0.05, Math.min(this.bgmNormalVolume, targetLevel));
      if (this.bgmDuckTimer !== null) {
        window.clearTimeout(this.bgmDuckTimer);
      }
      this.bgmDuckTimer = window.setTimeout(() => {
        if (this.bgmAudioEl && !this.muted) {
          this.bgmAudioEl.volume = this.bgmNormalVolume;
        }
        this.bgmDuckTimer = null;
      }, Math.round(holdSec * 1000) + 220);
    } catch {
      // ignore volume adjustment errors
    }
  }

  private pauseBgmScheduler(): void {
    this.bgmRunning = false;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.bgmAudioEl && !this.bgmAudioEl.paused) {
      try {
        this.bgmAudioEl.pause();
      } catch {
        // ignore pause errors
      }
    }
  }

  /**
   * Plays the locally cached game background music ("Morning on the Veranda") continuously
   * across the entire mall (old synth BGM and showroom PG remix tracks are completely removed).
   */
  private startRandomSupermarketBgm(): void {
    if (this.muted) return;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    const el = this.ensureBgmAudioElement();
    if (!el) return;
    el.loop = true;
    el.volume = this.bgmNormalVolume;
    if (!el.paused && this.bgmRunning) return;
    this.bgmRunning = true;
    void el.play().catch(() => {
      // Browser autoplay gate will re-trigger cleanly on first pointer/key gesture
      this.bgmRunning = false;
    });
  }

  private midiToHz(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private scheduleBgmStep(step: number, t: number, stepDur: number): void {
    const ctx = this.ctx;
    const bus = this.bgmBusGain;
    if (!ctx || !bus) return;

    const bar = Math.floor(step / 8); // 0..15 (16 bars total: 8-bar Section A + 8-bar Section B)
    const beat8 = step % 8; // 0..7 eighth-note grid inside bar

    // 16-bar cosmopolitan major-7 / minor-9 jazz-pop progression in F Major
    const progression: ReadonlyArray<{ bass: number; walk: number; chord: readonly number[] }> = [
      // Section A (Bars 0..7)
      { bass: 41, walk: 45, chord: [57, 60, 64, 67] }, // Fmaj9
      { bass: 38, walk: 41, chord: [57, 60, 64, 65] }, // Dm9
      { bass: 43, walk: 46, chord: [58, 62, 65, 69] }, // Gm9
      { bass: 48, walk: 43, chord: [58, 62, 64, 69] }, // C13
      { bass: 45, walk: 48, chord: [60, 64, 67, 71] }, // Am9
      { bass: 38, walk: 42, chord: [57, 60, 63, 66] }, // D7b9
      { bass: 43, walk: 45, chord: [58, 62, 65, 69] }, // Gm9
      { bass: 48, walk: 46, chord: [58, 60, 65, 67] }, // C9sus4
      // Section B (Bars 8..15 - uplifting retail plaza chorus)
      { bass: 46, walk: 50, chord: [62, 65, 69, 72] }, // Bbmaj9
      { bass: 48, walk: 46, chord: [60, 64, 67, 70] }, // C7/Bb warmth
      { bass: 45, walk: 43, chord: [60, 64, 67, 72] }, // Am7
      { bass: 38, walk: 41, chord: [57, 60, 64, 69] }, // Dm9
      { bass: 43, walk: 46, chord: [58, 62, 65, 69] }, // Gm9
      { bass: 48, walk: 52, chord: [58, 62, 64, 69] }, // C13
      { bass: 41, walk: 45, chord: [57, 60, 64, 69] }, // Fmaj7/6
      { bass: 41, walk: 48, chord: [57, 62, 64, 67] }  // F6/9 turnaround
    ];

    const h = progression[bar];
    const variation = this.bgmCycleIndex % 3;

    // ── LAYER 1: WARM RHODES ELECTRIC PIANO CHORDS (Bossa-lounge comping) ──
    if (beat8 === 0 || beat8 === 3 || beat8 === 6) {
      const vel = beat8 === 0 ? 0.145 : beat8 === 3 ? 0.115 : 0.095;
      const dur = beat8 === 0 ? stepDur * 2.7 : stepDur * 1.9;
      for (let i = 0; i < h.chord.length; i++) {
        this.playBgmRhodesNote(h.chord[i], t + i * 0.011, dur, vel / h.chord.length);
      }
    }

    // ── LAYER 2: NYLON ACOUSTIC GUITAR SYNCOPATED ARPEGGIO ──
    const guitarPattern = [0, -1, 2, 1, 3, -1, 2, 0];
    const gIdx = guitarPattern[beat8];
    if (gIdx >= 0) {
      const note = h.chord[gIdx % h.chord.length] + (beat8 === 4 ? 12 : 0);
      this.playBgmNylonPluck(note, t, stepDur * 1.35, beat8 === 0 ? 0.068 : 0.052);
    }

    // ── LAYER 3: WARM UPRIGHT / ELECTRIC WALKING BASS ──
    if (beat8 === 0) {
      this.playBgmBassNote(h.bass, t, stepDur * 2.8, 0.21);
    } else if (beat8 === 3) {
      this.playBgmBassNote(h.bass + 7, t, stepDur * 1.7, 0.155);
    } else if (beat8 === 6) {
      this.playBgmBassNote(h.walk, t, stepDur * 1.75, 0.165);
    }

    // ── LAYER 4: LUSH SILKY ORCHESTRAL STRING PAD (Sustained 2-bar breathing swell) ──
    if (beat8 === 0 && bar % 2 === 0) {
      const padNotes = [h.chord[1] + 12, h.chord[3] + 12];
      const padDur = stepDur * 15.6;
      for (const midi of padNotes) {
        this.playBgmStringPad(midi, t, padDur, 0.042);
      }
    }

    // ── LAYER 5: SPARKLING VIBRAPHONE / MARIMBA MELODY ──
    // Curated melodic motifs across 16 bars (MIDI notes, 0 = rest)
    const melodyA: readonly number[] = [
      76, 0, 79, 81, 0, 79, 76, 72, // Bar 0 Fmaj9
      74, 0, 72, 69, 0, 0, 72, 74,  // Bar 1 Dm9
      77, 0, 76, 74, 0, 72, 74, 76, // Bar 2 Gm9
      79, 0, 76, 72, 0, 0, 74, 76,  // Bar 3 C13
      81, 0, 79, 76, 0, 74, 72, 76, // Bar 4 Am9
      75, 0, 74, 72, 0, 69, 72, 74, // Bar 5 D7b9
      77, 0, 76, 74, 0, 76, 79, 76, // Bar 6 Gm9
      74, 0, 72, 0, 0, 0, 72, 74    // Bar 7 C9sus4
    ];
    const melodyB: readonly number[] = [
      81, 0, 84, 86, 0, 84, 81, 77, // Bar 8 Bbmaj9
      79, 0, 76, 79, 0, 76, 74, 72, // Bar 9 C7
      76, 0, 79, 81, 0, 79, 76, 72, // Bar 10 Am7
      74, 0, 72, 69, 0, 72, 74, 77, // Bar 11 Dm9
      79, 0, 77, 74, 0, 76, 79, 81, // Bar 12 Gm9
      84, 0, 81, 79, 0, 76, 74, 72, // Bar 13 C13
      77, 0, 76, 72, 0, 74, 76, 79, // Bar 14 Fmaj7
      77, 0, 0, 0, 0, 0, 0, 0       // Bar 15 F6/9 breathe
    ];

    const melIdx = step % 64;
    const rawMel = bar < 8 ? melodyA[melIdx] : melodyB[melIdx];
    // On variation 1 play warm octave-down marimba feel on Section A; variation 2 adds gentle grace shimmer
    if (rawMel > 0) {
      const note = variation === 1 && bar < 8 ? rawMel - 12 : rawMel;
      const melVol = bar >= 8 ? 0.082 : 0.072;
      this.playBgmVibeNote(note, t, stepDur * 2.2, melVol, variation === 2);
    }

    // ── LAYER 6: SOFT BRUSHED JAZZ PERCUSSION & SHAKER GROOVE ──
    // Warm soft kick on bossa beats 0, 3, 4
    if (beat8 === 0 || beat8 === 3 || (beat8 === 4 && bar % 2 === 1)) {
      this.playBgmSoftKick(t, beat8 === 0 ? 0.135 : 0.085);
    }
    // Delicate brushed snare / rim click on syncopated bossa beats 2 & 6
    if (beat8 === 2 || beat8 === 6) {
      this.playBgmBrushRim(t, beat8 === 2 ? 0.055 : 0.042);
    }
    // Airy 8th-note shaker pulse
    this.playBgmShaker(t, beat8 % 2 === 0 ? 0.028 : 0.017);
  }

  private playBgmRhodesNote(midi: number, t: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    const bus = this.bgmBusGain;
    if (!ctx || !bus) return;
    const freq = this.midiToHz(midi);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    // Subtle metallic Rhodes tine harmonic (2x freq decaying softly)
    const tine = ctx.createOscillator();
    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 2, t);
    const tineGain = ctx.createGain();
    tineGain.gain.setValueAtTime(vol * 0.28, t);
    tineGain.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.28, dur * 0.45));

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.018);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.35), t + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(env);
    tine.connect(tineGain);
    tineGain.connect(env);
    env.connect(bus);

    osc.start(t);
    tine.start(t);
    osc.stop(t + dur + 0.03);
    tine.stop(t + Math.min(0.32, dur));
  }

  private playBgmNylonPluck(midi: number, t: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    const bus = this.bgmBusGain;
    if (!ctx || !bus) return;
    const freq = this.midiToHz(midi);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 4.2, t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.4), t + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp);
    lp.connect(env);
    env.connect(bus);

    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playBgmBassNote(midi: number, t: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    const bus = this.bgmBusGain;
    if (!ctx || !bus) return;
    const freq = this.midiToHz(midi);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, t);
    lp.Q.value = 0.9;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.016);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.45), t + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp);
    lp.connect(env);
    env.connect(bus);

    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private playBgmStringPad(midi: number, t: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    const bus = this.bgmBusGain;
    if (!ctx || !bus) return;
    const freq = this.midiToHz(midi);

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    oscA.frequency.setValueAtTime(freq * 0.997, t);
    oscB.frequency.setValueAtTime(freq * 1.003, t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1180, t);
    lp.Q.value = 0.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.85);
    env.gain.setValueAtTime(vol * 0.92, t + dur - 0.8);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    oscA.connect(lp);
    oscB.connect(lp);
    lp.connect(env);
    env.connect(bus);

    oscA.start(t);
    oscB.start(t);
    oscA.stop(t + dur + 0.05);
    oscB.stop(t + dur + 0.05);
  }

  private playBgmVibeNote(midi: number, t: number, dur: number, vol: number, shimmer: boolean): void {
    const ctx = this.ctx;
    const bus = this.bgmBusGain;
    if (!ctx || !bus) return;
    const freq = this.midiToHz(midi);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * (shimmer ? 4 : 3), t);
    const otGain = ctx.createGain();
    otGain.gain.setValueAtTime(vol * 0.16, t);
    otGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.007);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(env);
    overtone.connect(otGain);
    otGain.connect(env);
    env.connect(bus);

    osc.start(t);
    overtone.start(t);
    osc.stop(t + dur + 0.02);
    overtone.stop(t + 0.21);
  }

  private playBgmSoftKick(t: number, vol: number): void {
    const ctx = this.ctx;
    const bus = this.bgmBusGain;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(108, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.09);

    const env = ctx.createGain();
    env.gain.setValueAtTime(vol, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

    osc.connect(env);
    env.connect(bus);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  private playBgmBrushRim(t: number, vol: number): void {
    const ctx = this.ctx;
    const bus = this.bgmBusGain;
    if (!ctx || !bus || !this.shakerBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.shakerBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, t);
    bp.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(vol, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

    src.connect(bp);
    bp.connect(env);
    env.connect(bus);
    src.start(t);
  }

  private playBgmShaker(t: number, vol: number): void {
    const ctx = this.ctx;
    const bus = this.bgmBusGain;
    if (!ctx || !bus || !this.shakerBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.shakerBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5600, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(vol, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);

    src.connect(hp);
    hp.connect(env);
    env.connect(bus);
    src.start(t);
  }

  /**
   * Resolves a diverse age + gender voice archetype so NPC reactions across the mall sound
   * vividly varied: children (boys/girls), young adults (men/women), and elders (old men/women).
   */
  private resolveVoiceArchetype(isMale: boolean, seed: number, isChild = false): VoiceArchetype {
    if (isChild) {
      return isMale ? 'child_boy' : 'child_girl';
    }
    const h = Math.abs(Math.floor(seed)) % 10;
    // ~30% elderly voices, ~70% young/adult voices for lively age diversity
    const isElder = h === 2 || h === 5 || h === 8;
    if (isMale) {
      return isElder ? 'elder_male' : 'young_male';
    }
    return isElder ? 'elder_female' : 'young_female';
  }

  /**
   * Dual-formant procedural human vocalizer tailored to each age/gender archetype:
   * - child_boy / child_girl: high bright soaring pitch & crisp formants
   * - young_female / young_male: expressive clear vocal glides
   * - elder_female / elder_male: aged vibrato tremor LFO + raspy warm lower formants
   */
  private playFormantVocal(archetype: VoiceArchetype, mood: VoiceMood, seed: number): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    this.duckBgm(0.55, 0.12);
    const now = ctx.currentTime;
    const jitter = ((Math.abs(seed * 37) % 100) / 100 - 0.5) * 0.14;

    const specs: Record<
      VoiceArchetype,
      { f0: number; f1: number; f2: number; vibratoHz: number; vibratoDepth: number; gain: number; rasp: number }
    > = {
      child_boy: { f0: 410, f1: 980, f2: 2350, vibratoHz: 0, vibratoDepth: 0, gain: 0.28, rasp: 0.04 },
      child_girl: { f0: 490, f1: 1080, f2: 2620, vibratoHz: 0, vibratoDepth: 0, gain: 0.29, rasp: 0.03 },
      young_female: { f0: 315, f1: 820, f2: 2050, vibratoHz: 4.5, vibratoDepth: 4, gain: 0.26, rasp: 0.04 },
      elder_female: { f0: 218, f1: 680, f2: 1680, vibratoHz: 6.4, vibratoDepth: 11, gain: 0.27, rasp: 0.11 },
      young_male: { f0: 148, f1: 580, f2: 1340, vibratoHz: 3.5, vibratoDepth: 3, gain: 0.30, rasp: 0.07 },
      elder_male: { f0: 104, f1: 490, f2: 1120, vibratoHz: 5.6, vibratoDepth: 8.5, gain: 0.31, rasp: 0.16 }
    };

    const sp = specs[archetype];
    const baseF0 = sp.f0 * (1 + jitter);
    const dur =
      mood === 'pain_heavy'
        ? 0.58
        : mood === 'panic'
          ? 0.44
          : mood === 'angry'
            ? 0.36
            : mood === 'pain_light'
              ? 0.34
              : 0.28;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';

    // Expressive pitch contour per emotion
    if (mood === 'panic' || mood === 'staff_cry') {
      osc1.frequency.setValueAtTime(baseF0 * 1.05, now);
      osc1.frequency.exponentialRampToValueAtTime(baseF0 * 1.62, now + dur * 0.28);
      osc1.frequency.exponentialRampToValueAtTime(baseF0 * 1.12, now + dur);
      osc2.frequency.setValueAtTime(baseF0 * 2.08, now);
      osc2.frequency.exponentialRampToValueAtTime(baseF0 * 3.15, now + dur * 0.28);
      osc2.frequency.exponentialRampToValueAtTime(baseF0 * 2.15, now + dur);
    } else if (mood === 'pain_heavy') {
      osc1.frequency.setValueAtTime(baseF0 * 1.48, now);
      osc1.frequency.exponentialRampToValueAtTime(baseF0 * 1.22, now + dur * 0.22);
      osc1.frequency.exponentialRampToValueAtTime(baseF0 * 0.68, now + dur);
      osc2.frequency.setValueAtTime(baseF0 * 0.74, now);
      osc2.frequency.exponentialRampToValueAtTime(baseF0 * 0.44, now + dur);
    } else if (mood === 'pain_light') {
      osc1.frequency.setValueAtTime(baseF0 * 1.32, now);
      osc1.frequency.exponentialRampToValueAtTime(baseF0 * 0.82, now + dur);
      osc2.frequency.setValueAtTime(baseF0 * 0.66, now);
      osc2.frequency.exponentialRampToValueAtTime(baseF0 * 0.48, now + dur);
    } else if (mood === 'angry') {
      osc1.frequency.setValueAtTime(baseF0 * 1.02, now);
      osc1.frequency.exponentialRampToValueAtTime(baseF0 * 1.34, now + dur * 0.3);
      osc1.frequency.exponentialRampToValueAtTime(baseF0 * 0.84, now + dur);
      osc2.frequency.setValueAtTime(baseF0 * 0.51, now);
      osc2.frequency.exponentialRampToValueAtTime(baseF0 * 0.42, now + dur);
    } else {
      // bump / startled exclamation
      osc1.frequency.setValueAtTime(baseF0 * 0.96, now);
      osc1.frequency.exponentialRampToValueAtTime(baseF0 * 1.38, now + dur * 0.35);
      osc1.frequency.exponentialRampToValueAtTime(baseF0 * 0.92, now + dur);
      osc2.frequency.setValueAtTime(baseF0 * 1.92, now);
      osc2.frequency.exponentialRampToValueAtTime(baseF0 * 2.55, now + dur * 0.35);
    }

    // Elder / expressive vibrato tremor LFO
    let lfo: OscillatorNode | null = null;
    if (sp.vibratoHz > 0 && sp.vibratoDepth > 0) {
      lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(sp.vibratoHz, now);
      lfoGain.gain.setValueAtTime(sp.vibratoDepth, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);
      lfo.start(now);
      lfo.stop(now + dur + 0.04);
    }

    // Dual vocal tract formants (F1 + F2)
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(sp.f1 * (mood === 'panic' ? 1.15 : 1.0), now);
    f1.Q.setValueAtTime(3.2, now);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(sp.f2, now);
    f2.Q.setValueAtTime(4.2, now);

    const f1Gain = ctx.createGain();
    f1Gain.gain.value = 0.78;
    const f2Gain = ctx.createGain();
    f2Gain.gain.value = 0.48;

    const env = ctx.createGain();
    const peakAmp =
      sp.gain *
      (mood === 'pain_heavy'
        ? 1.28
        : mood === 'panic'
          ? 1.22
          : mood === 'angry'
            ? 1.15
            : mood === 'staff_cry'
              ? 0.82
              : 0.95);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(peakAmp, now + 0.022);
    env.gain.setValueAtTime(peakAmp * 0.85, now + dur * 0.45);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    const osc2Mix = ctx.createGain();
    osc2Mix.gain.value = 0.36;

    osc1.connect(f1);
    osc1.connect(f2);
    osc2.connect(osc2Mix);
    osc2Mix.connect(f1);
    osc2Mix.connect(f2);

    // Optional breathy / gravelly aspiration for elder or shout voices
    if (this.whooshBuffer && sp.rasp > 0.03) {
      const raspSrc = ctx.createBufferSource();
      raspSrc.buffer = this.whooshBuffer;
      const raspG = ctx.createGain();
      raspG.gain.value = sp.rasp * (mood === 'angry' || mood === 'pain_heavy' ? 1.5 : 1.0);
      raspSrc.connect(raspG);
      raspG.connect(f2);
      raspSrc.start(now);
      raspSrc.stop(now + Math.min(dur, 0.27));
    }

    f1.connect(f1Gain);
    f2.connect(f2Gain);
    f1Gain.connect(env);
    f2Gain.connect(env);
    env.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.03);
    osc2.stop(now + dur + 0.03);
  }

  /**
   * Speaks rich Vietnamese exclamations matched to exact age & gender archetype
   * (young/elder, male/female, child boy/girl).
   */
  private speakArchetypeVietnamese(
    archetype: VoiceArchetype,
    mood: VoiceMood,
    seed: number,
    forceInterrupt = false
  ): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (forceInterrupt && synth.speaking) {
        synth.cancel();
      } else if (synth.speaking) {
        return;
      }

      const phraseBanks: Record<VoiceArchetype, Record<VoiceMood, string[]>> = {
        child_boy: {
          bump: ['Á! Chị ơi đụng con rồi!', 'Ối! Suýt ngã cháu rồi!', 'Ui da! Cẩn thận chút chị ơi!'],
          angry: ['Này! Sao lại đẩy cháu thế?!', 'Mẹ ơi bạn này bắt nạt con!'],
          pain_light: ['Ui da! Đau cháu quá!', 'Á! Đau quá đi!'],
          pain_heavy: ['Huhu! Đau quá mẹ ơi!', 'Á á! Mẹ ơi cứu con với!'],
          panic: ['Á á! Mẹ ơi chạy mau lên!', 'Ối giời ơi! Xe đâm kìa mẹ ơi!', 'Huhu con sợ quá!'],
          staff_cry: ['Á! Sợ quá!', 'Ối trời ơi!']
        },
        child_girl: {
          bump: ['Á! Chị ơi đụng vào em rồi!', 'Ối! Ngã con bây giờ!', 'Ui da! Đau tay con rồi!'],
          angry: ['Hứ! Sao lại đẩy em thế!', 'Mẹ ơi có người đụng con kìa!'],
          pain_light: ['Á! Đau quá đi mất!', 'Huhu! Đau em quá!'],
          pain_heavy: ['Huhu! Mẹ ơi con đau quá!', 'Á á! Đừng đánh con nữa!'],
          panic: ['Á á! Mẹ ơi cứu con!', 'Ối! Chạy thôi sợ quá đi!', 'Huhu tránh ra mau!'],
          staff_cry: ['Á á! Sợ quá!', 'Ối!']
        },
        young_female: {
          bump: [
            'Á! Ôi trời ơi, đi đứng cẩn thận chút chứ!',
            'Ui da! Đụng vào người ta rồi kìa!',
            'Ối! Nhìn đường đi chị ơi!',
            'Ái chà! Suýt rơi đồ của tôi rồi!'
          ],
          angry: [
            'Này! Đi đứng kiểu gì thế hả?!',
            'Ê! Đụng vào người ta mà không xin lỗi à?!',
            'Trời ơi! Vô duyên vừa thôi chứ!'
          ],
          pain_light: ['Á! Đau quá trời ơi!', 'Ui da! Sao lại đánh tôi?!', 'Ối! Đau mặt quá!'],
          pain_heavy: ['Á á! Đau quá, tha cho tôi!', 'Trời đất ơi! Cứu tôi với!', 'Huhu đau quá không chịu nổi!'],
          panic: ['Á á á! Chạy mau lên!', 'Ôi trời ơi! Xe điên kìa!', 'Ối! Nguy hiểm quá tránh ra!', 'Á! Cứu với!'],
          staff_cry: ['Á á! Đổ hết đồ của shop rồi!', 'Ối trời ơi! Cẩn thận ạ!', 'Trời đất ơi! Kệ hàng vỡ hết rồi!', 'Á! Chị ơi dừng lại đi ạ!']
        },
        elder_female: {
          bump: [
            'Ối giời ơi! Cẩn thận kẻo ngã bà đấy cháu ơi!',
            'Ái dà! Đụng đau cái vai già này rồi!',
            'Trời đất ơi! Thanh niên đi đứng vội vàng thế!',
            'Úi chà! Suýt ngã lăn ra sàn rồi cháu ơi!'
          ],
          angry: [
            'Ới cái cô kia! Đi đứng không nhìn người già à?!',
            'Trời đất ơi! Bọn trẻ bây giờ hỗn hào thật đấy!',
            'Này! Đụng ngã bà rồi còn đứng đấy à?!'
          ],
          pain_light: ['Ái dà! Đau cái lưng tôi quá trời ơi!', 'Ối giời ơi! Đau xương quá cháu ơi!'],
          pain_heavy: ['Ối làng nước ơi! Đau quá cứu bà với!', 'Trời ơi! Tha cho thân già này với!'],
          panic: [
            'Ối làng nước ơi! Chạy mau kẻo chết bây giờ!',
            'Trời đất ơi! Cứu tôi với chân già chạy không kịp!',
            'Ối giời ơi! Xe đâm vào siêu thị kìa!'
          ],
          staff_cry: ['Ối giời ơi! Đổ hết cả tủ hàng rồi!', 'Trời đất ơi! Cẩn thận với!']
        },
        young_male: {
          bump: [
            'Ái chà! Cẩn thận chút nhé!',
            'Ê! Nhìn đường đi chứ bạn ơi!',
            'Ui da! Va mạnh thế!',
            'Ối! Đi kiểu gì đấy!'
          ],
          angry: [
            'Ê! Đi kiểu gì thế hả?!',
            'Đứng lại! Muốn ăn đòn à?!',
            'Này! Đụng vào tao hả?!',
            'Mày đứng lại ngay! Tới công chuyện rồi!'
          ],
          pain_light: [
            'Á! Đau đầu quá!',
            'Ui da! Đau bụng quá trời ơi!',
            'Ái chà! Mạnh tay thế ông nội!',
            'Hự! Đau quá!'
          ],
          pain_heavy: [
            'Á á! Đau quá trời ơi! Chịu thua rồi!',
            'Ôi mặt tôi! Đau gãy xương rồi!',
            'Úi giời ơi! Tha cho tôi đi mà!',
            'Hự á! Không thở nổi nữa rồi!'
          ],
          panic: [
            'Á á! Tránh ra mau!',
            'Ôi trời ơi! Xe tông kìa chạy ngay!',
            'Ối! Nguy hiểm quá lùi lại!',
            'Chạy mau mọi người ơi!'
          ],
          staff_cry: ['Á! Dừng xe lại ngay!', 'Ối trời ơi! Vỡ hết đồ rồi!']
        },
        elder_male: {
          bump: [
            'Ới giời ơi! Đi đứng phải nhìn người già chứ cháu!',
            'Ái chà chà! Va vào lưng lão đau điếng!',
            'Úi giời! Suýt nữa thì ngã ông già rồi!',
            'Chậm chậm thôi cháu ơi, đụng đau quá!'
          ],
          angry: [
            'Này cái cô kia! Hỗn hào vừa thôi nhé!',
            'Đứng lại! Đụng vào ông già này mà bỏ đi à?!',
            'Á à! Dám xô lão này à, đứng yên đấy!'
          ],
          pain_light: [
            'Ái chà! Đau cái xương sườn lão quá!',
            'Hự! Đau lưng quá trời ơi!',
            'Ối giời ơi! Đánh người già thế à!'
          ],
          pain_heavy: [
            'Úi giời ơi! Tha cho ông già này với!',
            'Á á! Gãy cái lưng già tôi rồi!',
            'Ối làng nước ơi! Đau quá không đứng dậy nổi!'
          ],
          panic: [
            'Trời đất ơi! Chạy nhanh kẻo nó đâm bây giờ!',
            'Ối giời ơi! Cứu ông già với!',
            'Chạy mau! Xe điên lao vào sảnh rồi!'
          ],
          staff_cry: ['Ối giời ơi! Hỏng hết cửa hàng rồi!', 'Trời đất ơi! Dừng lại ngay!']
        }
      };

      const pool = phraseBanks[archetype][mood];
      const phrase = pool[Math.abs(Math.floor(seed)) % pool.length];

      const utter = new SpeechSynthesisUtterance(phrase);
      utter.lang = 'vi-VN';

      const varPitch = (((Math.abs(seed * 29) % 100) / 100) - 0.5) * 0.12;
      const isMaleVoice = archetype === 'young_male' || archetype === 'elder_male';

      if (archetype === 'child_boy') {
        utter.pitch = 1.62 + varPitch;
        utter.rate = mood === 'panic' ? 1.32 : 1.2;
      } else if (archetype === 'child_girl') {
        utter.pitch = 1.76 + varPitch;
        utter.rate = mood === 'panic' ? 1.35 : 1.24;
      } else if (archetype === 'young_female') {
        utter.pitch = (mood === 'panic' || mood === 'staff_cry' ? 1.44 : 1.28) + varPitch;
        utter.rate = mood === 'panic' ? 1.32 : 1.16;
      } else if (archetype === 'elder_female') {
        utter.pitch = (mood === 'panic' ? 1.06 : 0.96) + varPitch * 0.7;
        utter.rate = mood === 'panic' ? 1.04 : 0.92;
      } else if (archetype === 'young_male') {
        utter.pitch = (mood === 'pain_heavy' || mood === 'panic' ? 0.96 : 0.82) + varPitch;
        utter.rate = mood === 'panic' ? 1.32 : 1.2;
      } else {
        // elder_male
        utter.pitch = (mood === 'pain_heavy' || mood === 'panic' ? 0.72 : 0.60) + varPitch * 0.6;
        utter.rate = mood === 'panic' ? 1.02 : 0.90;
      }

      utter.pitch = Math.max(0.48, Math.min(1.98, utter.pitch));
      utter.volume = mood === 'staff_cry' ? 0.76 : 0.98;

      const voices = synth.getVoices();
      if (voices.length > 0 || this.voicesLoaded) {
        const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
        if (viVoices.length > 0) {
          const picked = isMaleVoice
            ? viVoices.find((v) => /namminh|\bnam\b|\bmale\b/i.test(v.name)) ?? viVoices[0]
            : viVoices.find(
                (v) => /hoaimy|linh|nu|female|google/i.test(v.name) && !/namminh|\bmale\b/i.test(v.name)
              ) ?? viVoices[0];
          if (picked) utter.voice = picked;
        }
      }
      synth.speak(utter);
    } catch {
      // Ignore speechSynthesis errors on restricted browsers
    }
  }

  /**
   * Plays a crisp, natural platform-sole footstep on polished mall marble tile,
   * alternating left/right subtle timbre so walking feels grounded and physical.
   */
  private lastFootstepMs = 0;
  private lastCarCrashMs = 0;
  private lastPropSmashMs = 0;
  private lastCarEngineUpdateMs = 0;
  private lastCarEngineSpeed = -1;
  private lastCarEngineRevving = false;

  public playFootstep(isLeftFoot: boolean, isBoot = false): void {
    if (this.muted || (typeof document !== 'undefined' && document.hidden)) return;
    const nowMs = performance.now();
    if (nowMs - this.lastFootstepMs < 115) return;
    this.lastFootstepMs = nowMs;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (ctx.state !== 'running') return;
    if (!this.unlocked) {
      this.unlocked = true;
    }

    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;

    // 1. Grounded heel-strike low thud on polished mall tile (clear & physical under BGM)
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    const baseHz = (isLeftFoot ? 128 : 138) * (isBoot ? 0.92 : 1.0) * jitter;
    thudOsc.frequency.setValueAtTime(baseHz, now);
    thudOsc.frequency.exponentialRampToValueAtTime(52, now + 0.058);

    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(isBoot ? 0.24 : 0.19, now + 0.005);
    thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.068);

    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.072);

    // 2. Crisp marble-tile shoe sole tap & high-frequency heel click
    if (this.noiseBuffer) {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isLeftFoot ? 920 : 1040) * jitter, now);
      bp.Q.setValueAtTime(2.0, now);

      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(isBoot ? 0.18 : 0.145, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

      noiseSrc.connect(bp);
      bp.connect(clickGain);
      clickGain.connect(this.masterGain);
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.055);

      // Subtle crisp high-end heel tap (especially audible for leather boots / hard soles)
      const tapSrc = ctx.createBufferSource();
      tapSrc.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime((isBoot ? 2250 : 1850) * jitter, now);
      hp.Q.setValueAtTime(3.0, now);

      const tapGain = ctx.createGain();
      tapGain.gain.setValueAtTime(isBoot ? 0.125 : 0.085, now);
      tapGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);

      tapSrc.connect(hp);
      hp.connect(tapGain);
      tapGain.connect(this.masterGain);
      tapSrc.start(now);
      tapSrc.stop(now + 0.032);
    }
  }

  /**
   * Speaks a warm female Vietnamese sales greeting when tapping a shop staff NPC,
   * paired with a polite boutique welcome chime.
   */
  public speakFemaleStaffGreeting(npcName: string, greeting?: string): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && this.masterGain) {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      if (!this.unlocked && ctx.state === 'running') {
        this.unlocked = true;
      }
      if (ctx.state === 'running') {
        const now = ctx.currentTime;

        // Gentle 2-note boutique chime (E5 -> A5)
        [659.25, 880.0].forEach((hz, idx) => {
          const st = now + idx * 0.09;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(hz, st);
          g.gain.setValueAtTime(0.0005, st);
          g.gain.linearRampToValueAtTime(0.055, st + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0008, st + 0.36);
          osc.connect(g);
          g.connect(this.masterGain!);
          osc.start(st);
          osc.stop(st + 0.38);
        });
      }
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const spokenText =
        greeting && greeting.trim().length > 0
          ? greeting.trim()
          : `Dạ em ${npcName} xin chào chị ạ! Mời chị xem và thử đồ mới của shop em nhé!`;

      const utter = new SpeechSynthesisUtterance(spokenText);
      utter.lang = 'vi-VN';
      utter.pitch = 1.22; // Youthful, warm feminine voice tone
      utter.rate = 1.04;
      utter.volume = 0.95;

      const voices = synth.getVoices();
      if (voices.length > 0 || this.voicesLoaded) {
        const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
        const preferredFemaleVi =
          viVoices.find((v) => /hoaimy|linh|nu|female|google/i.test(v.name) && !/namminh|male/i.test(v.name)) ??
          viVoices.find((v) => !/namminh|\bmale\b/i.test(v.name)) ??
          viVoices[0];

        if (preferredFemaleVi) {
          utter.voice = preferredFemaleVi;
        }
      }

      synth.speak(utter);
    } catch {
      // Ignore speechSynthesis errors on restricted headless browsers
    }
  }

  private lastNpcBumpAudioAt = 0;

  /**
   * Audio reaction when the player bumps into an NPC shopper:
   * solid physical shoulder-bump thud + cloth brush + rich young/elder/child male/female vocal reaction.
   */
  public playNpcBumpReaction(isMale: boolean, variantSeed = 0, isChild = false): void {
    if (this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastNpcBumpAudioAt < 1100) return;
    this.lastNpcBumpAudioAt = nowMs;

    const archetype = this.resolveVoiceArchetype(isMale, variantSeed, isChild);
    const ctx = this.getReadyAudioContext();
    if (ctx && this.masterGain) {
      const now = ctx.currentTime;

      // 1. Solid physical shoulder-bump thud (132 Hz -> 42 Hz)
      const thudOsc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thudOsc.type = 'sine';
      thudOsc.frequency.setValueAtTime(132, now);
      thudOsc.frequency.exponentialRampToValueAtTime(42, now + 0.10);
      thudGain.gain.setValueAtTime(0.001, now);
      thudGain.gain.linearRampToValueAtTime(0.32, now + 0.008);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
      thudOsc.connect(thudGain);
      thudGain.connect(this.masterGain);
      thudOsc.start(now);
      thudOsc.stop(now + 0.13);

      // 2. Crisp fabric & bag jostle burst
      if (this.noiseBuffer) {
        const brushSrc = ctx.createBufferSource();
        brushSrc.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(640, now);
        bp.Q.setValueAtTime(1.0, now);
        const bGain = ctx.createGain();
        bGain.gain.setValueAtTime(0.18, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        brushSrc.connect(bp);
        bp.connect(bGain);
        bGain.connect(this.masterGain);
        brushSrc.start(now);
        brushSrc.stop(now + 0.11);
      }
    }

    // 3. Age- & gender-specific formant vocal inflection + Vietnamese exclamation
    this.playFormantVocal(archetype, 'bump', variantSeed);
    this.speakArchetypeVietnamese(archetype, 'bump', variantSeed, false);
  }

  private getReadyAudioContext(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (!this.unlocked && ctx.state === 'running') {
      this.unlocked = true;
    }
    return ctx.state === 'running' ? ctx : null;
  }

  private duckBgmBriefly(_durationMs = 1000, _level = 0.024): void {
    // Background music is disabled — intentionally a no-op
  }

  /** Crisp paper-bill feeder sound + pleasant chime when inserting 50k/100k/200k into massage chair */
  public playMoneyInsert(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Crisp bill-acceptor feed rustle
    if (this.noiseBuffer) {
      const bSrc = ctx.createBufferSource();
      bSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100, now);
      bp.frequency.exponentialRampToValueAtTime(2800, now + 0.09);
      bp.Q.setValueAtTime(1.8, now);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.linearRampToValueAtTime(0.24, now + 0.02);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      bSrc.connect(bp);
      bp.connect(bGain);
      bGain.connect(this.masterGain);
      bSrc.start(now);
      bSrc.stop(now + 0.12);
    }

    // 2. Clean 2-note vending acceptance chime (B5 -> E6)
    [987.77, 1318.51].forEach((hz, idx) => {
      const st = now + 0.08 + idx * 0.09;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.16, st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(st);
      osc.stop(st + 0.36);
    });
  }

  /** Gentle low-frequency pulsing shiatsu massage chair roller hum */
  public setMassageHumActive(active: boolean): void {
    if (active === this.massageHumActive) return;
    this.massageHumActive = active;

    if (!active) {
      const ctx = this.ctx;
      const g = this.massageHumGain;
      const oscA = this.massageHumOscA;
      const oscB = this.massageHumOscB;
      const lfo = this.massageHumLfo;
      this.massageHumGain = null;
      this.massageHumOscA = null;
      this.massageHumOscB = null;
      this.massageHumLfo = null;
      if (ctx && g) {
        const now = ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, 0.06);
        window.setTimeout(() => {
          try {
            oscA?.stop();
            oscB?.stop();
            lfo?.stop();
            oscA?.disconnect();
            oscB?.disconnect();
            lfo?.disconnect();
            g.disconnect();
          } catch {
            // Ignore already-stopped nodes
          }
        }, 260);
      }
      return;
    }

    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) {
      this.massageHumActive = false;
      return;
    }

    const now = ctx.currentTime;
    const humOut = ctx.createGain();
    humOut.gain.setValueAtTime(0.0005, now);
    humOut.gain.linearRampToValueAtTime(0.055, now + 0.35);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(54, now);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(108, now);
    const oscBGain = ctx.createGain();
    oscBGain.gain.setValueAtTime(0.28, now);

    // Subtle pulsing LFO matching the rhythmic massage vibration
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(2.6, now);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0.014, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(humOut.gain);

    oscA.connect(lp);
    oscB.connect(oscBGain);
    oscBGain.connect(lp);
    lp.connect(humOut);
    humOut.connect(this.masterGain);

    oscA.start(now);
    oscB.start(now);
    lfo.start(now);

    this.massageHumGain = humOut;
    this.massageHumOscA = oscA;
    this.massageHumOscB = oscB;
    this.massageHumLfo = lfo;
  }

  /** Heavy body-to-body collision slam when player rams into an NPC */
  public playCollisionImpact(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const v = this.sfxCounter++ % 3;

    // 1. Deep chest/shoulder slam sub-boom
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175 + v * 14, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.21);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.88, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);

    // 2. Heavy jacket/torso thwack
    if (this.crashNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.crashNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(680 + v * 120, now);
      bp.Q.setValueAtTime(0.8, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.68, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.21);
    }

    // 3. Sneaker rubber scuff on marble tiles
    if (this.noiseBuffer) {
      const scuff = ctx.createBufferSource();
      scuff.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2150, now + 0.04);
      hp.frequency.exponentialRampToValueAtTime(1350, now + 0.15);
      hp.Q.setValueAtTime(3.2, now + 0.04);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.001, now + 0.04);
      sg.gain.linearRampToValueAtTime(0.28, now + 0.06);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      scuff.connect(hp);
      hp.connect(sg);
      sg.connect(this.masterGain);
      scuff.start(now + 0.04);
      scuff.stop(now + 0.17);
    }
  }

  /** Rich, cinematic multi-variant punch impact ("Đấm"): air whip + double meaty crack + jaw snap + deep rib thump */
  public playPunchHit(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const variant = this.sfxCounter++ % 3; // 0: crisp jab, 1: heavy cross hook, 2: thunderous uppercut
    const impactAt = now + (variant === 0 ? 0.036 : variant === 1 ? 0.046 : 0.052);

    // 1. Realistic pink-noise fist swing whoosh
    if (this.whooshBuffer) {
      const wSrc = ctx.createBufferSource();
      wSrc.buffer = this.whooshBuffer;
      const wFilt = ctx.createBiquadFilter();
      wFilt.type = 'bandpass';
      wFilt.frequency.setValueAtTime(380 + variant * 70, now);
      wFilt.frequency.exponentialRampToValueAtTime(2200 + variant * 220, now + 0.065);
      wFilt.Q.setValueAtTime(1.5, now);
      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.001, now);
      wGain.gain.linearRampToValueAtTime(0.48, now + 0.024);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      wSrc.connect(wFilt);
      wFilt.connect(wGain);
      wGain.connect(this.masterGain);
      wSrc.start(now);
      wSrc.stop(now + 0.10);
    }

    // 2. Heavy leather/flesh smack crunch ("BỐP!")
    if (this.crashNoiseBuffer) {
      const sSrc = ctx.createBufferSource();
      sSrc.buffer = this.crashNoiseBuffer;
      const sFilt = ctx.createBiquadFilter();
      sFilt.type = 'bandpass';
      sFilt.frequency.setValueAtTime(1450 + variant * 240, impactAt);
      sFilt.frequency.exponentialRampToValueAtTime(620, impactAt + 0.14);
      sFilt.Q.setValueAtTime(0.65, impactAt);
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.001, impactAt);
      sGain.gain.linearRampToValueAtTime(1.05, impactAt + 0.005);
      sGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.21);
      sSrc.connect(sFilt);
      sFilt.connect(sGain);
      sGain.connect(this.masterGain);
      sSrc.start(impactAt);
      sSrc.stop(impactAt + 0.23);
    }

    // 3. Razor-sharp jaw/cheek transient crack
    if (this.noiseBuffer) {
      const snapSrc = ctx.createBufferSource();
      snapSrc.buffer = this.noiseBuffer;
      const snapHp = ctx.createBiquadFilter();
      snapHp.type = 'highpass';
      snapHp.frequency.setValueAtTime(2100 + variant * 320, impactAt);
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.001, impactAt);
      snapGain.gain.linearRampToValueAtTime(0.76, impactAt + 0.003);
      snapGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.085);
      snapSrc.connect(snapHp);
      snapHp.connect(snapGain);
      snapGain.connect(this.masterGain);
      snapSrc.start(impactAt);
      snapSrc.stop(impactAt + 0.095);
    }

    // 4. Dual-layer body impact punch (mid-punch triangle + deep sub-bass sine)
    const midOsc = ctx.createOscillator();
    const midGain = ctx.createGain();
    midOsc.type = 'triangle';
    midOsc.frequency.setValueAtTime(270 + variant * 25, impactAt);
    midOsc.frequency.exponentialRampToValueAtTime(52, impactAt + 0.15);
    midGain.gain.setValueAtTime(0.001, impactAt);
    midGain.gain.linearRampToValueAtTime(0.85, impactAt + 0.005);
    midGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.17);
    midOsc.connect(midGain);
    midGain.connect(this.masterGain);
    midOsc.start(impactAt);
    midOsc.stop(impactAt + 0.19);

    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(145 - variant * 10, impactAt);
    subOsc.frequency.exponentialRampToValueAtTime(34, impactAt + 0.24);
    subGain.gain.setValueAtTime(0.001, impactAt);
    subGain.gain.linearRampToValueAtTime(0.95, impactAt + 0.007);
    subGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.27);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(impactAt);
    subOsc.stop(impactAt + 0.29);
  }

  /** Thunderous multi-variant kick impact ("Đá"): sweeping leg whoosh + explosive shin-to-chest crack + deep boom */
  public playKickHit(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const variant = this.sfxCounter++ % 3;
    const impactAt = now + 0.056;

    // 1. Wide sweeping leg whoosh
    if (this.whooshBuffer) {
      const wSrc = ctx.createBufferSource();
      wSrc.buffer = this.whooshBuffer;
      const wFilt = ctx.createBiquadFilter();
      wFilt.type = 'bandpass';
      wFilt.frequency.setValueAtTime(260, now);
      wFilt.frequency.exponentialRampToValueAtTime(1950 + variant * 180, now + 0.08);
      wFilt.Q.setValueAtTime(1.1, now);
      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.001, now);
      wGain.gain.linearRampToValueAtTime(0.56, now + 0.032);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
      wSrc.connect(wFilt);
      wFilt.connect(wGain);
      wGain.connect(this.masterGain);
      wSrc.start(now);
      wSrc.stop(now + 0.13);
    }

    // 2. Heavy boot/shin impact blast ("BỤP!")
    if (this.crashNoiseBuffer) {
      const cSrc = ctx.createBufferSource();
      cSrc.buffer = this.crashNoiseBuffer;
      const cFilt = ctx.createBiquadFilter();
      cFilt.type = 'bandpass';
      cFilt.frequency.setValueAtTime(1180 + variant * 190, impactAt);
      cFilt.frequency.exponentialRampToValueAtTime(380, impactAt + 0.24);
      cFilt.Q.setValueAtTime(0.62, impactAt);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.001, impactAt);
      cGain.gain.linearRampToValueAtTime(1.15, impactAt + 0.006);
      cGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.28);
      cSrc.connect(cFilt);
      cFilt.connect(cGain);
      cGain.connect(this.masterGain);
      cSrc.start(impactAt);
      cSrc.stop(impactAt + 0.30);
    }

    // 3. Sharp high-impact shoe-to-body snap + trailing cloth flap
    if (this.noiseBuffer) {
      const snapSrc = ctx.createBufferSource();
      snapSrc.buffer = this.noiseBuffer;
      const snapHp = ctx.createBiquadFilter();
      snapHp.type = 'highpass';
      snapHp.frequency.setValueAtTime(1850, impactAt);
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.001, impactAt);
      snapGain.gain.linearRampToValueAtTime(0.82, impactAt + 0.004);
      snapGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.12);
      snapSrc.connect(snapHp);
      snapHp.connect(snapGain);
      snapGain.connect(this.masterGain);
      snapSrc.start(impactAt);
      snapSrc.stop(impactAt + 0.13);
    }

    // 4. Massive chest/stomach kick sub-boom (205 Hz -> 28 Hz)
    const kOsc = ctx.createOscillator();
    const kGain = ctx.createGain();
    kOsc.type = 'sine';
    kOsc.frequency.setValueAtTime(205 - variant * 15, impactAt);
    kOsc.frequency.exponentialRampToValueAtTime(28, impactAt + 0.34);
    kGain.gain.setValueAtTime(0.001, impactAt);
    kGain.gain.linearRampToValueAtTime(1.15, impactAt + 0.007);
    kGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.38);
    kOsc.connect(kGain);
    kGain.connect(this.masterGain);
    kOsc.start(impactAt);
    kOsc.stop(impactAt + 0.40);

    // 5. Mid-punch resonant knock
    const knock = ctx.createOscillator();
    const knGain = ctx.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(310, impactAt);
    knock.frequency.exponentialRampToValueAtTime(64, impactAt + 0.14);
    knGain.gain.setValueAtTime(0.001, impactAt);
    knGain.gain.linearRampToValueAtTime(0.68, impactAt + 0.004);
    knGain.gain.exponentialRampToValueAtTime(0.001, impactAt + 0.16);
    knock.connect(knGain);
    knGain.connect(this.masterGain);
    knock.start(impactAt);
    knock.stop(impactAt + 0.18);
  }

  /** Razor-sharp echoing open-palm face slap ("Tát" — "CHÁT!") with mall atrium slapback echo */
  public playSlapHit(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const variant = this.sfxCounter++ % 3;
    const hitAt = now + 0.04;

    // 1. Whip-fast hand air-slice
    if (this.whooshBuffer) {
      const whip = ctx.createBufferSource();
      whip.buffer = this.whooshBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1250, now);
      bp.frequency.exponentialRampToValueAtTime(3800, hitAt + 0.01);
      bp.Q.setValueAtTime(1.4, now);
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.001, now);
      wg.gain.linearRampToValueAtTime(0.42, now + 0.022);
      wg.gain.exponentialRampToValueAtTime(0.001, hitAt + 0.02);
      whip.connect(bp);
      bp.connect(wg);
      wg.connect(this.masterGain);
      whip.start(now);
      whip.stop(hitAt + 0.03);
    }

    // 2. Stinging double-transient palm crack + mall atrium echo tail ("CHÁT... chát")
    if (this.noiseBuffer) {
      [
        { off: 0, freq: 2350 + variant * 280, amp: 1.25, dur: 0.13 },
        { off: 0.011, freq: 3400 + variant * 220, amp: 0.85, dur: 0.095 },
        { off: 0.072, freq: 1950, amp: 0.34, dur: 0.11 } // crisp mall hall slapback echo!
      ].forEach(({ off, freq, amp, dur }) => {
        const crack = ctx.createBufferSource();
        crack.buffer = this.noiseBuffer!;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(freq, hitAt + off);
        bp.Q.setValueAtTime(0.85, hitAt + off);
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(0.001, hitAt + off);
        cg.gain.linearRampToValueAtTime(amp, hitAt + off + 0.003);
        cg.gain.exponentialRampToValueAtTime(0.001, hitAt + off + dur);
        crack.connect(bp);
        bp.connect(cg);
        cg.connect(this.masterGain!);
        crack.start(hitAt + off);
        crack.stop(hitAt + off + dur + 0.015);
      });
    }

    // 3. Cheek resonance pop
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480 + variant * 40, hitAt);
    osc.frequency.exponentialRampToValueAtTime(110, hitAt + 0.10);
    g.gain.setValueAtTime(0.001, hitAt);
    g.gain.linearRampToValueAtTime(0.68, hitAt + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, hitAt + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(hitAt);
    osc.stop(hitAt + 0.13);
  }

  /** Devastating upward knee strike to stomach/ribs ("Lên gối") with sub-bass gut boom & bone crunch */
  public playKneeStrike(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const hitAt = now + 0.042;

    // 1. Short heavy knee drive whoosh
    if (this.whooshBuffer) {
      const w = ctx.createBufferSource();
      w.buffer = this.whooshBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(1100, hitAt);
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.001, now);
      wg.gain.linearRampToValueAtTime(0.45, now + 0.02);
      wg.gain.exponentialRampToValueAtTime(0.001, hitAt + 0.04);
      w.connect(bp);
      bp.connect(wg);
      wg.connect(this.masterGain);
      w.start(now);
      w.stop(hitAt + 0.05);
    }

    // 2. Massive gut/solar-plexus sub-bass boom (180Hz -> 24Hz)
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(180, hitAt);
    sub.frequency.exponentialRampToValueAtTime(24, hitAt + 0.42);
    sg.gain.setValueAtTime(0.001, hitAt);
    sg.gain.linearRampToValueAtTime(1.22, hitAt + 0.008);
    sg.gain.exponentialRampToValueAtTime(0.001, hitAt + 0.45);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(hitAt);
    sub.stop(hitAt + 0.48);

    // 3. Heavy hollow rib/body crunch + breath-knocked-out burst
    if (this.crashNoiseBuffer) {
      const crunch = ctx.createBufferSource();
      crunch.buffer = this.crashNoiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(620, hitAt);
      lp.frequency.exponentialRampToValueAtTime(240, hitAt + 0.24);
      lp.Q.setValueAtTime(0.95, hitAt);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, hitAt);
      cg.gain.linearRampToValueAtTime(0.98, hitAt + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.001, hitAt + 0.28);
      crunch.connect(lp);
      lp.connect(cg);
      cg.connect(this.masterGain);
      crunch.start(hitAt);
      crunch.stop(hitAt + 0.30);
    }

    // 4. Crisp belt/clothing snap
    if (this.noiseBuffer) {
      const snap = ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1900, hitAt);
      const snG = ctx.createGain();
      snG.gain.setValueAtTime(0.62, hitAt);
      snG.gain.exponentialRampToValueAtTime(0.001, hitAt + 0.09);
      snap.connect(hp);
      hp.connect(snG);
      snG.connect(this.masterGain);
      snap.start(hitAt);
      snap.stop(hitAt + 0.10);
    }
  }

  /** Heavy two-hand chest shove ("Xô đẩy") with cloth grab & tile skid */
  public playShoveImpact(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Chest shove thump
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.22);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.86, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);

    // 2. Heavy cloth slap + push rush
    if (this.crashNoiseBuffer) {
      const cloth = ctx.createBufferSource();
      cloth.buffer = this.crashNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(880, now);
      bp.Q.setValueAtTime(0.85, now);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.64, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      cloth.connect(bp);
      bp.connect(cg);
      cg.connect(this.masterGain);
      cloth.start(now);
      cloth.stop(now + 0.24);
    }

    // 3. Sliding shoe scuff across mall floor
    if (this.whooshBuffer) {
      const skid = ctx.createBufferSource();
      skid.buffer = this.whooshBuffer;
      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.setValueAtTime(1750, now + 0.05);
      bp2.frequency.exponentialRampToValueAtTime(980, now + 0.24);
      bp2.Q.setValueAtTime(2.6, now + 0.05);
      const skG = ctx.createGain();
      skG.gain.setValueAtTime(0.001, now + 0.05);
      skG.gain.linearRampToValueAtTime(0.32, now + 0.09);
      skG.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      skid.connect(bp2);
      bp2.connect(skG);
      skG.connect(this.masterGain);
      skid.start(now + 0.05);
      skid.stop(now + 0.28);
    }
  }

  /** Grabbing and throwing an NPC out of a massage chair ("Lôi ra") */
  public playChairYankWhoosh(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const srcBuf = this.whooshBuffer ?? this.noiseBuffer;
    if (srcBuf) {
      const src = ctx.createBufferSource();
      src.buffer = srcBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.exponentialRampToValueAtTime(1850, now + 0.14);
      bp.frequency.exponentialRampToValueAtTime(380, now + 0.26);
      bp.Q.setValueAtTime(1.5, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.68, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.30);
    }
  }

  /** Shop staff shout when catching a shoplifter with unpaid bags */
  public playShopStaffStopShout(): void {
    this.speakFemaleStaffGreeting(
      'Nhân viên cửa hàng',
      'Chị ơi dừng lại! Đồ trong túi chưa thanh toán, vui lòng trả lại cho shop ạ!'
    );
  }

  /** Heavy 3-stage body crashing & tumbling onto the tiled mall floor ("ngã rầm ra sàn") */
  public playFloorFall(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Three-stage body slam (hip/back slam + secondary shoulder bounce + final settle thud)
    [
      { offset: 0, startHz: 142, endHz: 26, amp: 1.05, dur: 0.28 },
      { offset: 0.145, startHz: 105, endHz: 30, amp: 0.56, dur: 0.20 },
      { offset: 0.28, startHz: 78, endHz: 28, amp: 0.28, dur: 0.15 }
    ].forEach(({ offset, startHz, endHz, amp, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startHz, now + offset);
      osc.frequency.exponentialRampToValueAtTime(endHz, now + offset + dur);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(amp, now + offset + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur + 0.03);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.04);
    });

    // 2. Heavy cloth & body slide across marble tiles
    if (this.crashNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.crashNoiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, now);
      lp.frequency.exponentialRampToValueAtTime(340, now + 0.38);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.76, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      src.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.44);
    }
  }

  /** Angry confrontation shout — supports young/elder male/female & child voices */
  public playMaleAngryShout(seed = 0, isMale = true, isChild = false): void {
    if (this.muted) return;
    const archetype = this.resolveVoiceArchetype(isMale, seed, isChild);
    this.playFormantVocal(archetype, 'angry', seed);
    this.speakArchetypeVietnamese(archetype, 'angry', seed, false);
  }

  /** Pained groan/scream when punched, kicked, slapped, or knocked down — young/elder/child male/female */
  public playMalePainCry(seed = 0, heavy = false, isMale = true, isChild = false): void {
    if (this.muted) return;
    const archetype = this.resolveVoiceArchetype(isMale, seed, isChild);
    const mood: VoiceMood = heavy ? 'pain_heavy' : 'pain_light';
    this.playFormantVocal(archetype, mood, seed);
    this.speakArchetypeVietnamese(archetype, mood, seed, true);
  }

  /** Crisp car door handle unlatch + hinge swing click */
  public playCarDoorOpen(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.075);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Solid luxury SUV car door closing thump */
  public playCarDoorClose(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.46, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /**
   * Authentic multi-stage 1.6T SUV automotive starter ignition ("tiếng nổ đề xe như thật"):
   *  1) Key-on relay click + brief fuel-pump prime whine
   *  2) 5 rhythmic 12V starter-motor cranking pulses (metallic pinion whir + deep cylinder compression chugs + valve air chuff)
   *  3) Crisp combustion catch & lively cold-start RPM flare settling smoothly into idle purr
   */
  public playCarEngineStart(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Crisp ignition push-button / solenoid relay click
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(1650, now);
    clickOsc.frequency.exponentialRampToValueAtTime(340, now + 0.022);
    clickGain.gain.setValueAtTime(0.001, now);
    clickGain.gain.linearRampToValueAtTime(0.16, now + 0.004);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.03);

    // 2. Five authentic 12V starter motor compression-crank cycles ("xè-xè-xè-xè-xè")
    const crankCount = 5;
    const crankPeriod = 0.118;
    const crankStart = now + 0.038;
    for (let i = 0; i < crankCount; i++) {
      const st = crankStart + i * crankPeriod;
      const accelBoost = i * 9;

      // 2a. Deep cylinder compression chug (fundamental + 2nd harmonic)
      const compOsc = ctx.createOscillator();
      const compSub = ctx.createOscillator();
      const compLp = ctx.createBiquadFilter();
      const compGain = ctx.createGain();
      compOsc.type = 'sawtooth';
      compSub.type = 'triangle';
      compOsc.frequency.setValueAtTime(76 + accelBoost * 0.5, st);
      compOsc.frequency.linearRampToValueAtTime(114 + accelBoost, st + 0.042);
      compOsc.frequency.exponentialRampToValueAtTime(60 + accelBoost * 0.4, st + 0.106);
      compSub.frequency.setValueAtTime(38, st);
      compSub.frequency.linearRampToValueAtTime(56, st + 0.042);
      compSub.frequency.exponentialRampToValueAtTime(32, st + 0.106);

      compLp.type = 'lowpass';
      compLp.frequency.setValueAtTime(480, st);
      compLp.Q.value = 1.6;

      compGain.gain.setValueAtTime(0.001, st);
      compGain.gain.linearRampToValueAtTime(0.28, st + 0.024);
      compGain.gain.exponentialRampToValueAtTime(0.015, st + 0.108);

      compOsc.connect(compLp);
      compSub.connect(compLp);
      compLp.connect(compGain);
      compGain.connect(this.masterGain);
      compOsc.start(st);
      compSub.start(st);
      compOsc.stop(st + 0.114);
      compSub.stop(st + 0.114);

      // 2b. High-torque 12V electric starter pinion gear metallic whir
      const whirOsc = ctx.createOscillator();
      const whirBp = ctx.createBiquadFilter();
      const whirGain = ctx.createGain();
      whirOsc.type = 'sawtooth';
      whirOsc.frequency.setValueAtTime(310 + accelBoost * 2.2, st);
      whirOsc.frequency.linearRampToValueAtTime(435 + accelBoost * 2.8, st + 0.045);
      whirOsc.frequency.exponentialRampToValueAtTime(265 + accelBoost * 1.8, st + 0.108);
      whirBp.type = 'bandpass';
      whirBp.frequency.setValueAtTime(860, st);
      whirBp.Q.value = 2.4;
      whirGain.gain.setValueAtTime(0.001, st);
      whirGain.gain.linearRampToValueAtTime(0.11, st + 0.025);
      whirGain.gain.exponentialRampToValueAtTime(0.005, st + 0.11);
      whirOsc.connect(whirBp);
      whirBp.connect(whirGain);
      whirGain.connect(this.masterGain);
      whirOsc.start(st);
      whirOsc.stop(st + 0.114);

      // 2c. Intake/belt mechanical chuff transient
      if (this.noiseBuffer) {
        const chuff = ctx.createBufferSource();
        chuff.buffer = this.noiseBuffer;
        const chuffBp = ctx.createBiquadFilter();
        chuffBp.type = 'bandpass';
        chuffBp.frequency.setValueAtTime(1150, st);
        chuffBp.Q.value = 1.4;
        const chuffGain = ctx.createGain();
        chuffGain.gain.setValueAtTime(0.095, st + 0.01);
        chuffGain.gain.exponentialRampToValueAtTime(0.001, st + 0.082);
        chuff.connect(chuffBp);
        chuffBp.connect(chuffGain);
        chuffGain.connect(this.masterGain);
        chuff.start(st + 0.01);
        chuff.stop(st + 0.088);
      }
    }

    // 3. Crisp 4-cylinder combustion catch & cold-start RPM flare ("VROOOM!" -> settles into smooth idle)
    const catchT = crankStart + crankCount * crankPeriod - 0.03;
    const revOscA = ctx.createOscillator();
    const revOscB = ctx.createOscillator();
    const revSub = ctx.createOscillator();
    const revFilt = ctx.createBiquadFilter();
    const revGain = ctx.createGain();

    revOscA.type = 'sawtooth';
    revOscB.type = 'sawtooth';
    revSub.type = 'triangle';

    // Crisp cold-start jump to ~1850 RPM then smooth 0.78s settle down to 800 RPM idle
    revOscA.frequency.setValueAtTime(72, catchT);
    revOscA.frequency.exponentialRampToValueAtTime(174, catchT + 0.15);
    revOscA.frequency.exponentialRampToValueAtTime(132, catchT + 0.34);
    revOscA.frequency.exponentialRampToValueAtTime(58, catchT + 0.92);

    revOscB.frequency.setValueAtTime(145, catchT);
    revOscB.frequency.exponentialRampToValueAtTime(346, catchT + 0.15);
    revOscB.frequency.exponentialRampToValueAtTime(262, catchT + 0.34);
    revOscB.frequency.exponentialRampToValueAtTime(116, catchT + 0.92);

    revSub.frequency.setValueAtTime(42, catchT);
    revSub.frequency.exponentialRampToValueAtTime(88, catchT + 0.15);
    revSub.frequency.exponentialRampToValueAtTime(34, catchT + 0.92);

    revFilt.type = 'lowpass';
    revFilt.frequency.setValueAtTime(320, catchT);
    revFilt.frequency.exponentialRampToValueAtTime(1180, catchT + 0.14);
    revFilt.frequency.exponentialRampToValueAtTime(270, catchT + 0.90);
    revFilt.Q.value = 1.4;

    revGain.gain.setValueAtTime(0.001, catchT);
    revGain.gain.linearRampToValueAtTime(0.34, catchT + 0.085);
    revGain.gain.linearRampToValueAtTime(0.22, catchT + 0.32);
    revGain.gain.exponentialRampToValueAtTime(0.002, catchT + 0.96);

    revOscA.connect(revFilt);
    revOscB.connect(revFilt);
    revSub.connect(revFilt);
    revFilt.connect(revGain);
    revGain.connect(this.masterGain);

    revOscA.start(catchT);
    revOscB.start(catchT);
    revSub.start(catchT);
    revOscA.stop(catchT + 0.98);
    revOscB.stop(catchT + 0.98);
    revSub.stop(catchT + 0.98);

    // Exhaust bark air-rush transient right at combustion ignition
    const rushLen = Math.floor(ctx.sampleRate * 0.32);
    const rushBuf = ctx.createBuffer(1, rushLen, ctx.sampleRate);
    const rData = rushBuf.getChannelData(0);
    for (let i = 0; i < rushLen; i++) {
      rData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.12));
    }
    const rushSrc = ctx.createBufferSource();
    rushSrc.buffer = rushBuf;
    const rushLp = ctx.createBiquadFilter();
    rushLp.type = 'bandpass';
    rushLp.frequency.setValueAtTime(280, catchT);
    rushLp.Q.value = 0.85;
    const rushGain = ctx.createGain();
    rushGain.gain.setValueAtTime(0.26, catchT);
    rushGain.gain.exponentialRampToValueAtTime(0.001, catchT + 0.31);
    rushSrc.connect(rushLp);
    rushLp.connect(rushGain);
    rushGain.connect(this.masterGain);
    rushSrc.start(catchT);
    rushSrc.stop(catchT + 0.32);
  }

  /** Continuous smooth SUV engine idle & dynamic RPM pitch modulation while driving */
  public setCarEngineState(running: boolean, speedAbs: number, revving: boolean): void {
    if (!running) {
      if (this.carEngineRunning) {
        this.carEngineRunning = false;
        try {
          if (this.carEngineGain && this.ctx) {
            this.carEngineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
          }
          window.setTimeout(() => {
            if (!this.carEngineRunning) {
              try {
                this.carEngineOscA?.stop();
                this.carEngineOscB?.stop();
              } catch {
                // ignore
              }
              this.carEngineOscA = null;
              this.carEngineOscB = null;
              this.carEngineGain = null;
              this.carEngineFilter = null;
            }
          }, 260);
        } catch {
          // ignore
        }
      }
      return;
    }

    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (!this.carEngineRunning || !this.carEngineOscA || !this.carEngineGain || !this.carEngineFilter) {
      this.carEngineRunning = true;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(54, now);
      oscB.frequency.setValueAtTime(108, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(240, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.35);

      oscA.connect(filt);
      oscB.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      oscA.start(now);
      oscB.start(now);

      this.carEngineOscA = oscA;
      this.carEngineOscB = oscB;
      this.carEngineFilter = filt;
      this.carEngineGain = gain;
    }

    const nowMs = performance.now();
    if (revving && !this.carWasRevving) {
      // Fresh throttle press -> start brief lively initial rev burst!
      this.carRevStartedAtMs = nowMs;
    }
    this.carWasRevving = revving;

    // Initial rev burst peaks right on press, then decays smoothly to 0 when held continuously
    const revElapsedSec = revving ? Math.max(0, (nowMs - this.carRevStartedAtMs) / 1000) : 99;
    const revBurst =
      revving && revElapsedSec < 2.2
        ? Math.min(1, revElapsedSec / 0.14) * Math.exp(-Math.max(0, revElapsedSec - 0.30) * 2.35)
        : 0;

    if (this.carEngineRunning) {
      if (
        nowMs - this.lastCarEngineUpdateMs < 55 &&
        Math.abs(speedAbs - this.lastCarEngineSpeed) < 0.12 &&
        revving === this.lastCarEngineRevving &&
        revBurst < 0.02
      ) {
        return;
      }
      this.lastCarEngineUpdateMs = nowMs;
      this.lastCarEngineSpeed = speedAbs;
      this.lastCarEngineRevving = revving;
    }

    // Calm steady cruising pitch/volume when holding throttle; lively rev surge ONLY right after pressing!
    const steadyCruisePitch = Math.min(20, speedAbs * 3.8);
    const rpmBase = 52 + steadyCruisePitch + revBurst * 26;
    const filterFreq = 205 + Math.min(115, speedAbs * 22) + revBurst * 230;
    const targetGain = 0.064 + Math.min(0.022, speedAbs * 0.004) + revBurst * 0.052;

    this.carEngineOscA.frequency.setTargetAtTime(rpmBase, now, 0.09);
    this.carEngineOscB?.frequency.setTargetAtTime(rpmBase * 2.02, now, 0.09);
    this.carEngineFilter.frequency.setTargetAtTime(filterFreq, now, 0.09);
    this.carEngineGain.gain.setTargetAtTime(targetGain, now, 0.10);
  }

  /** Authentic dual-tone Hyundai klaxon horn (410 Hz + 510 Hz) */
  public setCarHornActive(active: boolean): void {
    if (!active) {
      if (this.carHornActive) {
        this.carHornActive = false;
        try {
          if (this.carHornGain && this.ctx) {
            this.carHornGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
          }
          window.setTimeout(() => {
            if (!this.carHornActive) {
              try {
                this.carHornOscA?.stop();
                this.carHornOscB?.stop();
              } catch {
                // ignore
              }
              this.carHornOscA = null;
              this.carHornOscB = null;
              this.carHornGain = null;
            }
          }, 120);
        } catch {
          // ignore
        }
      }
      return;
    }

    if (this.carHornActive) return;
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    this.carHornActive = true;
    const now = ctx.currentTime;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    oscA.frequency.setValueAtTime(410, now);
    oscB.frequency.setValueAtTime(512, now);
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(980, now);
    filt.Q.setValueAtTime(1.1, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.02);

    oscA.connect(filt);
    oscB.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    oscA.start(now);
    oscB.start(now);

    this.carHornOscA = oscA;
    this.carHornOscB = oscB;
    this.carHornGain = gain;
  }

  /** Massive car-to-wall / column / fixture crash crunch ("RẦM!"): chassis boom + metal crunch + debris avalanche */
  public playCarCrash(intensity = 0.85): void {
    const nowMs = performance.now();
    if (nowMs - this.lastCarCrashMs < 150) return;
    this.lastCarCrashMs = nowMs;
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.45, Math.min(1.0, intensity));
    const v = this.sfxCounter++ % 3;

    // 1. Massive chassis sub-bass boom (155 Hz -> 22 Hz)
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(155, now);
    boom.frequency.exponentialRampToValueAtTime(22, now + 0.44);
    boomGain.gain.setValueAtTime(0.001, now);
    boomGain.gain.linearRampToValueAtTime(1.22 * amp, now + 0.008);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    boom.connect(boomGain);
    boomGain.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.52);

    // 2. Dissonant metallic sheet-metal crumple cluster
    [215, 317, 468, 692].forEach((baseHz, i) => {
      const mOsc = ctx.createOscillator();
      const mFilt = ctx.createBiquadFilter();
      const mGain = ctx.createGain();
      mOsc.type = i % 2 === 0 ? 'sawtooth' : 'square';
      mOsc.frequency.setValueAtTime(baseHz * (1 + v * 0.06), now);
      mOsc.frequency.exponentialRampToValueAtTime(baseHz * 0.36, now + 0.36);
      mFilt.type = 'bandpass';
      mFilt.frequency.setValueAtTime(980 + i * 320, now);
      mFilt.Q.setValueAtTime(2.0, now);
      mGain.gain.setValueAtTime(0.001, now);
      mGain.gain.linearRampToValueAtTime(0.28 * amp, now + 0.008);
      mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      mOsc.connect(mFilt);
      mFilt.connect(mGain);
      mGain.connect(this.masterGain!);
      mOsc.start(now);
      mOsc.stop(now + 0.42);
    });

    // 3. Long full-spectrum debris & bumper smash roar (750ms crashNoiseBuffer!)
    if (this.crashNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.crashNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.62);
      bp.Q.setValueAtTime(0.65, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(1.18 * amp, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.68);

      // Sharp high-frequency headlight/grit scatter
      const crack = ctx.createBufferSource();
      crack.buffer = this.crashNoiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2600, now + 0.015);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.84 * amp, now + 0.015);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      crack.connect(hp);
      hp.connect(cGain);
      cGain.connect(this.masterGain);
      crack.start(now + 0.015);
      crack.stop(now + 0.48);
    }

    // 4. Rolling/bouncing detached bumper & debris clatters across tiles
    for (let i = 0; i < 6; i++) {
      const off = 0.09 + i * 0.085 + ((i * 17) % 5) * 0.008;
      const freq = 920 + ((i * 541 + v * 211) % 2100);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + off);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.48, now + off + 0.11);
      g.gain.setValueAtTime(0.001, now + off);
      g.gain.linearRampToValueAtTime((0.34 - i * 0.04) * amp, now + off + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + off);
      osc.stop(now + off + 0.13);
    }
  }

  /**
   * Rich 4-material knock-over crash ("húc đổ đồ đạc"):
   * randomly alternates between ceramic planter smash, metal rack clang, wood splinter topple,
   * and stacked merchandise avalanche with cascading marble floor bounces!
   */
  public playPropSmash(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastPropSmashMs < 95) return;
    this.lastPropSmashMs = nowMs;
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const profile = this.sfxCounter++ % 4; // 0: ceramic, 1: metal rack, 2: wood table/bench, 3: merchandise pile

    // 1. Heavy knock-over impact thud
    const thud = ctx.createOscillator();
    const thudG = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(profile === 2 ? 150 : 188, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.28);
    thudG.gain.setValueAtTime(0.001, now);
    thudG.gain.linearRampToValueAtTime(1.02, now + 0.007);
    thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    thud.connect(thudG);
    thudG.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.32);

    // 2. Material-specific main crash roar (using 750ms crashNoiseBuffer)
    if (this.crashNoiseBuffer) {
      const crunch = ctx.createBufferSource();
      crunch.buffer = this.crashNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = profile === 0 ? 'highpass' : 'bandpass';
      bp.frequency.setValueAtTime(
        profile === 0 ? 1950 : profile === 1 ? 2450 : profile === 2 ? 780 : 1420,
        now
      );
      bp.Q.setValueAtTime(profile === 1 ? 1.8 : 0.78, now);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(1.05, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      crunch.connect(bp);
      bp.connect(cg);
      cg.connect(this.masterGain);
      crunch.start(now);
      crunch.stop(now + 0.50);
    }

    // 3. Secondary material signature + cascading tumbling floor bounces
    if (profile === 1) {
      // Metallic pole/rack inharmonic clang ringing + rattling floor bounce
      [540, 815, 1290, 1980].forEach((hz, idx) => {
        const m = ctx.createOscillator();
        const mg = ctx.createGain();
        m.type = idx % 2 === 0 ? 'triangle' : 'sawtooth';
        m.frequency.setValueAtTime(hz, now + 0.01);
        mg.gain.setValueAtTime(0.24 / (1 + idx * 0.25), now + 0.01);
        mg.gain.exponentialRampToValueAtTime(0.001, now + 0.56 - idx * 0.07);
        m.connect(mg);
        mg.connect(this.masterGain!);
        m.start(now + 0.01);
        m.stop(now + 0.58);
      });
    }

    const bounceCount = profile === 3 ? 10 : 8;
    for (let idx = 0; idx < bounceCount; idx++) {
      const off = 0.03 + idx * 0.062 + ((idx * 19 + profile * 7) % 5) * 0.007;
      const t0 = now + off;
      const baseFreq =
        profile === 0
          ? 2400 + ((idx * 613) % 2400) // bright ceramic shards
          : profile === 1
            ? 1450 + ((idx * 487) % 1600) // rattling metal tubes
            : profile === 2
              ? 360 + ((idx * 137) % 380) // heavy wooden clunking
              : 780 + ((idx * 359) % 1450); // tumbling retail goods

      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = profile === 2 ? 'triangle' : idx % 2 === 0 ? 'triangle' : 'sawtooth';
      over.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (profile === 2 ? 0.35 : 0.72), t0 + 0.11);
      over.frequency.setValueAtTime(baseFreq * 1.57, t0);

      const peak = Math.max(0.08, 0.48 - idx * 0.042);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.125);

      osc.connect(gain);
      over.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      over.start(t0);
      osc.stop(t0 + 0.14);
      over.stop(t0 + 0.14);
    }
  }

  /**
   * Shattering tempered mall entrance glass doors ("thủy tinh cửa kính vỡ rơi loảng xoảng"):
   * huge crystalline explosion + 32 cascading tinkling/clattering glass shards hitting marble tiles.
   */
  public playGlassShatter(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Explosive tempered-glass burst (using long crashNoiseBuffer)
    const burstBuf = this.crashNoiseBuffer ?? this.noiseBuffer;
    if (burstBuf) {
      const burst = ctx.createBufferSource();
      burst.buffer = burstBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200, now);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(1.18, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      burst.connect(hp);
      hp.connect(bGain);
      bGain.connect(this.masterGain);
      burst.start(now);
      burst.stop(now + 0.60);
    }

    // 2. Heavy aluminum/glass frame slam thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(175, now);
    thud.frequency.exponentialRampToValueAtTime(30, now + 0.28);
    thudGain.gain.setValueAtTime(0.88, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.32);

    // 3. 32 cascading crystalline clattering glass shards bouncing onto marble ("loảng xoảng")
    for (let i = 0; i < 32; i++) {
      const delay = 0.02 + Math.pow(i / 31, 1.42) * 1.62 + ((i * 37) % 11) * 0.006;
      const t0 = now + delay;
      const freq = 2300 + ((i * 733) % 3900);
      const decay = 0.05 + ((i * 19) % 7) * 0.015;
      const vol = (0.28 - (i / 32) * 0.14) * (0.78 + ((i * 13) % 5) * 0.09);

      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      overtone.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.90, t0 + decay);
      overtone.frequency.setValueAtTime(freq * 1.63, t0);

      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.035, vol), t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + decay);

      osc.connect(g);
      overtone.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      overtone.start(t0);
      osc.stop(t0 + decay + 0.012);
      overtone.stop(t0 + decay + 0.012);
    }
  }

  private lastFixtureCrashAt = 0;
  private lastStaffScreamAt = 0;

  /**
   * Heavy retail display cabinet / shelf / glass showcase collapse & merchandise avalanche
   * ("húc đổ tủ kệ cửa hàng"): deep cabinet slam + splintering wood + shattering glass + 14 tumbling hits!
   */
  public playShopFixtureCrash(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastFixtureCrashAt < 130) return;
    this.lastFixtureCrashAt = nowMs;

    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const v = this.sfxCounter++ % 3;

    // 1. Heavy wood/metal display cabinet slam (dual-stage topple)
    [
      { off: 0, hz: 210, amp: 1.08, dur: 0.34 },
      { off: 0.14, hz: 145, amp: 0.64, dur: 0.26 }
    ].forEach(({ off, hz, amp, dur }) => {
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(hz, now + off);
      body.frequency.exponentialRampToValueAtTime(34, now + off + dur);
      bodyGain.gain.setValueAtTime(0.001, now + off);
      bodyGain.gain.linearRampToValueAtTime(amp, now + off + 0.008);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + off + dur + 0.03);
      body.connect(bodyGain);
      bodyGain.connect(this.masterGain!);
      body.start(now + off);
      body.stop(now + off + dur + 0.04);
    });

    // 2. Splintering wood / shelf collapse + shattering showcase glass roar
    const buf = this.crashNoiseBuffer ?? this.noiseBuffer;
    if (buf) {
      const woodSrc = ctx.createBufferSource();
      woodSrc.buffer = buf;
      const woodBp = ctx.createBiquadFilter();
      woodBp.type = 'bandpass';
      woodBp.frequency.setValueAtTime(960 + v * 150, now);
      woodBp.frequency.exponentialRampToValueAtTime(340, now + 0.56);
      woodBp.Q.setValueAtTime(0.75, now);
      const woodGain = ctx.createGain();
      woodGain.gain.setValueAtTime(1.05, now);
      woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.60);
      woodSrc.connect(woodBp);
      woodBp.connect(woodGain);
      woodGain.connect(this.masterGain);
      woodSrc.start(now);
      woodSrc.stop(now + 0.62);

      const glassSrc = ctx.createBufferSource();
      glassSrc.buffer = buf;
      const glassHp = ctx.createBiquadFilter();
      glassHp.type = 'highpass';
      glassHp.frequency.setValueAtTime(2600, now + 0.03);
      const glassGain = ctx.createGain();
      glassGain.gain.setValueAtTime(0.76, now + 0.03);
      glassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      glassSrc.connect(glassHp);
      glassHp.connect(glassGain);
      glassGain.connect(this.masterGain);
      glassSrc.start(now + 0.03);
      glassSrc.stop(now + 0.50);
    }

    // 3. 14 cascading shattering display-glass, metal hanger, porcelain cup & merchandise clatters
    for (let i = 0; i < 14; i++) {
      const off = 0.03 + i * 0.052 + ((i * 23 + v * 11) % 7) * 0.005;
      const freq = 1480 + ((i * 677 + v * 419) % 2800);
      const decay = 0.07 + ((i * 13) % 5) * 0.015;
      const amp = Math.max(0.09, 0.34 - i * 0.018);

      const t0 = now + off;
      const cl = ctx.createOscillator();
      const ot = ctx.createOscillator();
      const cg = ctx.createGain();
      cl.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
      ot.type = 'sine';
      cl.frequency.setValueAtTime(freq, t0);
      cl.frequency.exponentialRampToValueAtTime(freq * 0.78, t0 + decay);
      ot.frequency.setValueAtTime(freq * 1.54, t0);
      cg.gain.setValueAtTime(0.001, t0);
      cg.gain.linearRampToValueAtTime(amp, t0 + 0.004);
      cg.gain.exponentialRampToValueAtTime(0.0008, t0 + decay);
      cl.connect(cg);
      ot.connect(cg);
      cg.connect(this.masterGain);
      cl.start(t0);
      ot.start(t0);
      cl.stop(t0 + decay + 0.015);
      ot.stop(t0 + decay + 0.015);
    }
  }

  /**
   * Startled yelp / scream of shop sales staff when displays are crashed into.
   */
  public playStaffSmallScream(seed = 0, isMale = false): void {
    if (this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastStaffScreamAt < 950) return;
    this.lastStaffScreamAt = nowMs;

    const archetype = this.resolveVoiceArchetype(isMale, seed, false);
    this.playFormantVocal(archetype, 'staff_cry', seed);
    this.speakArchetypeVietnamese(archetype, 'staff_cry', seed, false);
  }

  private lastCrowdScreamAt = 0;

  /**
   * Diverse panicked crowd shrieks across children (boy/girl), young adults (male/female),
   * and elderly shoppers (old man/old woman)!
   */
  public playCrowdPanicScream(isMale: boolean, seed = 0, isChild = false): void {
    if (this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCrowdScreamAt < 950) return;
    this.lastCrowdScreamAt = nowMs;

    const archetype = this.resolveVoiceArchetype(isMale, seed, isChild);
    this.playFormantVocal(archetype, 'panic', seed);
    this.speakArchetypeVietnamese(archetype, 'panic', seed, false);
  }

  /** Metallic car key fob clatter & keyring jingle when knocked out of an NPC onto the marble floor */
  public playKeyDrop(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const hits = [
      { off: 0.00, freq: 3850, amp: 0.24, decay: 0.14 },
      { off: 0.045, freq: 5120, amp: 0.20, decay: 0.12 },
      { off: 0.14, freq: 4280, amp: 0.18, decay: 0.11 },
      { off: 0.20, freq: 5640, amp: 0.14, decay: 0.10 },
      { off: 0.30, freq: 4620, amp: 0.10, decay: 0.09 }
    ];
    hits.forEach(({ off, freq, amp, decay }) => {
      const t0 = now + off;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq, t0);
      o2.frequency.setValueAtTime(freq * 1.41, t0);
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0006, t0 + decay);
      o1.connect(g);
      o2.connect(g);
      g.connect(this.masterGain!);
      o1.start(t0);
      o2.start(t0);
      o1.stop(t0 + decay + 0.015);
      o2.stop(t0 + decay + 0.015);
    });
  }

  /** Crisp bright chime + key jingle when player picks up the Hyundai Tucson car key */
  public playKeyPickup(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    [
      { off: 0, freq: 880 },
      { off: 0.065, freq: 1174.66 },
      { off: 0.13, freq: 1567.98 }
    ].forEach(({ off, freq }) => {
      const t0 = now + off;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.22, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.24);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  // =========================================================================
  // SHOWROOM MUSIC DISABLED (no background music anywhere in the mall)
  // =========================================================================
  public setShowroomMusicProximity(_level01: number): void {
    // Background music intentionally disabled
  }

  // =========================================================================
  // VINFAST ELECTRIC SCOOTER SFX (Smart-Key Unlock, Plate Roll, Horn, Hub Motor)
  // =========================================================================
  private scooterHornOsc1: OscillatorNode | null = null;
  private scooterHornOsc2: OscillatorNode | null = null;
  private scooterHornGain: GainNode | null = null;
  private scooterMotorOsc: OscillatorNode | null = null;
  private scooterMotorOsc2: OscillatorNode | null = null;
  private scooterMotorGain: GainNode | null = null;

  /** Crisp high-tech smart-key double-chirp when pressing "Mở khóa" on the VinFast scooter */
  public playScooterUnlockBeep(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [0, 0.14].forEach((off, idx) => {
      const t0 = now + off;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 2580 : 3080, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.22, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.085);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.095);
    });
  }

  /** Roulette click tick while rolling a random 29A-XXXXX license plate */
  public playPlateRollTick(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180 + Math.random() * 240, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Celebratory chord chime when the random 29A-XXXXX license plate locks in */
  public playPlateRollWin(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t0 = now + i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  /** Authentic bright Vietnamese electric motorbike horn ("bíp bíp") while holding Còi */
  public setScooterHornActive(active: boolean): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (active) {
      if (!this.scooterHornGain) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1120, now);
        bp.Q.setValueAtTime(1.8, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        bp.connect(g);
        g.connect(this.masterGain);

        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        o1.type = 'sawtooth';
        o2.type = 'square';
        o1.frequency.setValueAtTime(518, now);
        o2.frequency.setValueAtTime(1036, now);
        o1.connect(bp);
        o2.connect(bp);
        o1.start(now);
        o2.start(now);

        this.scooterHornOsc1 = o1;
        this.scooterHornOsc2 = o2;
        this.scooterHornGain = g;
      }
      this.scooterHornGain.gain.setTargetAtTime(0.24, now, 0.015);
    } else if (this.scooterHornGain) {
      this.scooterHornGain.gain.setTargetAtTime(0.0001, now, 0.02);
    }
  }

  private lastScooterMotorUpdateMs = 0;
  private lastScooterMotorSpeed = -1;
  private lastScooterMotorActive = false;

  /** Smooth futuristic electric hub-motor whir scaling cleanly with scooter speed */
  public updateScooterMotorSound(active: boolean, speedAbs: number): void {
    const nowMs = performance.now();
    if (
      active === this.lastScooterMotorActive &&
      (!active ||
        (nowMs - this.lastScooterMotorUpdateMs < 55 && Math.abs(speedAbs - this.lastScooterMotorSpeed) < 0.08))
    ) {
      return;
    }
    this.lastScooterMotorUpdateMs = nowMs;
    this.lastScooterMotorActive = active;
    this.lastScooterMotorSpeed = speedAbs;

    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (active && !this.muted) {
      if (!this.scooterMotorGain) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(460, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        lp.connect(g);
        g.connect(this.masterGain);

        // Whisper-soft, silky dual-sine EV hub-motor hum ("tiếng xe máy êm dịu hơn")
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        o1.type = 'sine';
        o2.type = 'sine';
        o1.frequency.setValueAtTime(112, now);
        o2.frequency.setValueAtTime(168, now);
        o1.connect(lp);
        o2.connect(lp);
        o1.start(now);
        o2.start(now);

        this.scooterMotorOsc = o1;
        this.scooterMotorOsc2 = o2;
        this.scooterMotorGain = g;
      }
      const sp01 = Math.min(1, speedAbs / 7.2);
      const baseHz = 112 + sp01 * 168;
      this.scooterMotorOsc?.frequency.setTargetAtTime(baseHz, now, 0.09);
      this.scooterMotorOsc2?.frequency.setTargetAtTime(baseHz * 1.5, now, 0.09);
      const targetVol = speedAbs > 0.08 ? 0.014 + sp01 * 0.036 : 0.001;
      this.scooterMotorGain.gain.setTargetAtTime(targetVol, now, 0.10);
    } else if (this.scooterMotorGain) {
      this.scooterMotorGain.gain.setTargetAtTime(0.0001, now, 0.10);
    }
  }

  private shopAlarmTimer: number | null = null;
  private shopAlarmStep = 0;

  /** Authentic retail EAS anti-theft siren wail ("đèn nhấp nháy cảnh báo hú ở dưới biển ngang Shop") */
  public setShopAlarmSirenActive(active: boolean): void {
    if (!active) {
      if (this.shopAlarmTimer !== null) {
        window.clearInterval(this.shopAlarmTimer);
        this.shopAlarmTimer = null;
      }
      return;
    }
    if (this.shopAlarmTimer !== null) return;
    this.shopAlarmStep = 0;
    const pulseBeep = () => {
      if (this.muted) return;
      const ctx = this.getReadyAudioContext();
      if (!ctx || !this.masterGain) return;
      const now = ctx.currentTime;
      const high = this.shopAlarmStep % 2 === 0;
      this.shopAlarmStep += 1;

      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc2.type = 'square';
      const fStart = high ? 1320 : 880;
      const fEnd = high ? 1760 : 660;
      osc.frequency.setValueAtTime(fStart, now);
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + 0.24);
      osc2.frequency.setValueAtTime(fStart * 1.5, now);
      osc2.frequency.exponentialRampToValueAtTime(fEnd * 1.5, now + 0.24);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.Q.setValueAtTime(1.4, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.025);
      gain.gain.setValueAtTime(0.19, now + 0.20);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.30);
      osc2.stop(now + 0.30);
    };
    pulseBeep();
    this.shopAlarmTimer = window.setInterval(pulseBeep, 310);
  }

  /** Soft natural drink-sipping sound when sipping coffee/juice/milk tea at a café table */
  public playSipDrink(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Gentle filtered straw/liquid sip sweep
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(750, now);
      bp.frequency.exponentialRampToValueAtTime(2150, now + 0.34);
      bp.frequency.exponentialRampToValueAtTime(1100, now + 0.56);
      bp.Q.setValueAtTime(3.2, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.08);
      g.gain.setValueAtTime(0.09, now + 0.38);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.64);
    }
    // Subtle pleasant refresh swallow pop
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now + 0.48);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.58);
    og.gain.setValueAtTime(0.001, now + 0.48);
    og.gain.linearRampToValueAtTime(0.045, now + 0.51);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.61);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now + 0.48);
    osc.stop(now + 0.62);
  }

  /** Crisp wooden café tabletop clink when setting drink cup / plate onto table */
  public playPlaceCup(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.075);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.10);
  }

  /** Crisp supermarket laser barcode scanner beep ("bíp") */
  public playBarcodeBeep(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2480, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.008);
    g.gain.setValueAtTime(0.15, now + 0.085);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.125);
  }

  /** Friendly dual-tone POS contactless/chip bank card approval beep */
  public playPosCardSwipe(): void {
    const ctx = this.getReadyAudioContext();
    const master = this.masterGain;
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const freqs = [1568, 2093];
    freqs.forEach((f, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.14, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.10);
      osc.connect(g);
      g.connect(master);
      osc.start(start);
      osc.stop(start + 0.11);
    });
  }

  /** Soft thermal receipt printer feed sound */
  public playReceiptPrint(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.Q.setValueAtTime(2.6, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.04);
      g.gain.setValueAtTime(0.075, now + 0.42);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.58);
    }
  }

  /** Gentle running faucet water stream + porcelain basin shimmer for hand-washing (3 seconds) */
  public playFaucetWater(durationSec = 3.0): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain || !this.whooshBuffer) return;
    const now = ctx.currentTime;
    const dur = Math.max(0.6, durationSec);

    // 1. Soft aerated tap water stream
    const src = ctx.createBufferSource();
    src.buffer = this.whooshBuffer;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.Q.setValueAtTime(0.9, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.095, now + 0.16);
    g.gain.setValueAtTime(0.085, now + dur - 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.05);

    // 2. Subtle splashing droplets on hands & porcelain
    if (this.noiseBuffer) {
      const sp = ctx.createBufferSource();
      sp.buffer = this.noiseBuffer;
      sp.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3200, now);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.linearRampToValueAtTime(0.036, now + 0.18);
      sg.gain.setValueAtTime(0.030, now + dur - 0.25);
      sg.gain.exponentialRampToValueAtTime(0.001, now + dur);
      sp.connect(hp);
      hp.connect(sg);
      sg.connect(this.masterGain);
      sp.start(now);
      sp.stop(now + dur + 0.05);
    }
  }

  /** Soft flush lever click + gentle swirling porcelain toilet flush whoosh */
  public playToiletFlush(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Chrome lever metallic click
    const clickOsc = ctx.createOscillator();
    const clickG = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(860, now);
    clickOsc.frequency.exponentialRampToValueAtTime(320, now + 0.055);
    clickG.gain.setValueAtTime(0.095, now);
    clickG.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    clickOsc.connect(clickG);
    clickG.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.07);

    // 2. Gentle swirling flush water (1.35s)
    if (this.whooshBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.whooshBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(880, now + 0.06);
      bp.frequency.exponentialRampToValueAtTime(320, now + 1.32);
      bp.Q.setValueAtTime(0.95, now + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + 0.05);
      g.gain.linearRampToValueAtTime(0.125, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.38);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now + 0.05);
      src.stop(now + 1.42);
    }
  }

  /** Explosive door-kick smash: heavy boot impact + splintering oak laminate door + clattering hinges */
  public playDoorKickSmash(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Deep seismic door-frame slam boom
    const boom = ctx.createOscillator();
    const bG = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(165, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.34);
    bG.gain.setValueAtTime(0.001, now);
    bG.gain.linearRampToValueAtTime(1.18, now + 0.008);
    bG.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    boom.connect(bG);
    bG.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.40);

    // 2. Loud cracking & splintering wood burst
    if (this.crashNoiseBuffer) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.crashNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1120, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.48);
      bp.Q.setValueAtTime(0.75, now);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(1.12, now + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
      crack.connect(bp);
      bp.connect(cg);
      cg.connect(this.masterGain);
      crack.start(now);
      crack.stop(now + 0.58);
    }

    // 3. Secondary clatter when door slams onto ceramic tiles (~0.32s later)
    if (this.noiseBuffer) {
      [0.28, 0.40].forEach((offset, i) => {
        const hit = ctx.createBufferSource();
        hit.buffer = this.noiseBuffer!;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(i === 0 ? 780 : 1240, now + offset);
        bp.Q.setValueAtTime(1.4, now + offset);
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(0.001, now + offset);
        hg.gain.linearRampToValueAtTime(i === 0 ? 0.62 : 0.36, now + offset + 0.006);
        hg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
        hit.connect(bp);
        bp.connect(hg);
        hg.connect(this.masterGain!);
        hit.start(now + offset);
        hit.stop(now + offset + 0.16);
      });
    }
  }

  /** Startled scream from occupied restroom stall NPC when their door is kicked down! */
  public playRestroomPanicScream(isMale: boolean, seed = 1): void {
    if (this.muted) return;
    const archetype: VoiceArchetype = isMale ? 'young_male' : 'young_female';
    this.playFormantVocal(archetype, 'panic', seed);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking) synth.cancel();

      const maleLines = [
        'Á á á! Ai đạp cửa thế?! Đang đi vệ sinh mà, ra ngoài ngay!',
        'Trời đất ơi! Đóng cửa lại ngay! Kinh quá đi mất!'
      ];
      const femaleLines = [
        'Á á á á! Biến thái à?! Đóng cửa lại ngay lập tức!',
        'Trời ơi cứu tôi với! Ai đạp cửa thế?! Ra ngoài ngay!'
      ];
      const pool = isMale ? maleLines : femaleLines;
      const line = pool[Math.abs(seed) % pool.length];

      const utter = new SpeechSynthesisUtterance(line);
      utter.lang = 'vi-VN';
      utter.pitch = isMale ? 1.02 : 1.54;
      utter.rate = 1.28;
      utter.volume = 1.0;

      const voices = synth.getVoices();
      if (voices.length > 0 || this.voicesLoaded) {
        const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
        if (viVoices.length > 0) {
          const picked = isMale
            ? viVoices.find((v) => /namminh|\bnam\b|\bmale\b/i.test(v.name)) ?? viVoices[0]
            : viVoices.find(
                (v) => /hoaimy|linh|nu|female|google/i.test(v.name) && !/namminh|\bmale\b/i.test(v.name)
              ) ?? viVoices[0];
          if (picked) utter.voice = picked;
        }
      }
      synth.speak(utter);
    } catch {
      // Ignore speechSynthesis errors
    }
  }

  /** Plays a soft urethane blade push-swish during intermittent Patin skating pushes */
  private playPatinStrideSwish(speedNorm: number): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain || !this.whooshBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.whooshBuffer;
    src.playbackRate.setValueAtTime(1.05 + speedNorm * 0.25 + (Math.random() - 0.5) * 0.08, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(760 + speedNorm * 460, now);
    bp.frequency.exponentialRampToValueAtTime(1320 + speedNorm * 380, now + 0.14);
    bp.Q.setValueAtTime(1.6, now);

    const g = ctx.createGain();
    const peak = 0.022 + speedNorm * 0.026;
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.028);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.18);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.2);
  }

  /** Plays a subtle wheel-edge carving whisper when turning sharply on Patin or Kick Scooter */
  private playSportCarveScrape(isScooter: boolean, intensity: number): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.setValueAtTime(isScooter ? 1.02 : 0.88, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isScooter ? 1680 : 1240, now);
    bp.frequency.exponentialRampToValueAtTime(isScooter ? 1050 : 780, now + 0.13);
    bp.Q.setValueAtTime(isScooter ? 2.4 : 1.8, now);

    const g = ctx.createGain();
    const peak = Math.min(0.045, (isScooter ? 0.024 : 0.032) * intensity);
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.016);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.15);
  }

  /** Plays a gentle shoe-push scuff + soft aluminum deck tap when pushing a Kick Scooter forward */
  private playScooterKickPush(speedNorm: number): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // 1. Sneaker sole scuff against marble floor
    const scuff = ctx.createBufferSource();
    scuff.buffer = this.noiseBuffer;
    scuff.playbackRate.setValueAtTime(0.84 + speedNorm * 0.22, now);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680, now);
    bp.frequency.exponentialRampToValueAtTime(1180, now + 0.1);
    bp.Q.setValueAtTime(1.4, now);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0005, now);
    sg.gain.linearRampToValueAtTime(0.042 + speedNorm * 0.02, now + 0.018);
    sg.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);
    scuff.connect(bp);
    bp.connect(sg);
    sg.connect(this.masterGain);
    scuff.start(now);
    scuff.stop(now + 0.13);

    // 2. Soft hollow aluminum scooter deck micro-thump as foot lifts back onto deck
    const tap = ctx.createOscillator();
    tap.type = 'triangle';
    tap.frequency.setValueAtTime(230, now + 0.04);
    tap.frequency.exponentialRampToValueAtTime(112, now + 0.11);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0005, now + 0.04);
    tg.gain.linearRampToValueAtTime(0.028, now + 0.048);
    tg.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);
    tap.connect(tg);
    tg.connect(this.masterGain);
    tap.start(now + 0.04);
    tap.stop(now + 0.13);
  }

  /**
   * Quiet, refined continuous audio engine for Patin rollerblading & small Kick Scooter riding.
   * Keeps urethane wheel rolling and bearing resonance soft and unobtrusive while syncing
   * intermittent alternating Patin leg pushes and Kick-Scooter floor pushes.
   */
  public updateSportGearSound(
    gear: 'patin' | 'kick_scooter',
    speed: number,
    turnRate: number,
    stridePhase: number,
    pushing: boolean,
    kickPushTriggered = false,
    patinPushTriggered = false
  ): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain || !this.rollingNoiseBuffer || this.muted) {
      if (this.sportGearActive) this.stopSportGearSound();
      return;
    }

    const now = ctx.currentTime;
    const isScooter = gear === 'kick_scooter';
    const maxSpeed = 3.56;
    const speedNorm = Math.max(0, Math.min(1.15, speed / maxSpeed));

    if (speed < 0.08) {
      if (this.sportRollGain) {
        this.sportRollGain.gain.setTargetAtTime(0.0001, now, 0.055);
      }
      if (this.sportBearingGain) {
        this.sportBearingGain.gain.setTargetAtTime(0.0001, now, 0.055);
      }
      return;
    }

    // Lazily spin up continuous looping rolling + bearing graph once while riding
    if (!this.sportRollSource || this.sportGearActive !== gear) {
      this.stopSportGearSound();

      const rollSrc = ctx.createBufferSource();
      rollSrc.buffer = this.rollingNoiseBuffer;
      rollSrc.loop = true;

      const rollFilter = ctx.createBiquadFilter();
      rollFilter.type = 'bandpass';
      rollFilter.frequency.setValueAtTime(isScooter ? 560 : 440, now);
      rollFilter.Q.setValueAtTime(isScooter ? 1.25 : 0.95, now);

      const rollGain = ctx.createGain();
      rollGain.gain.setValueAtTime(0.0001, now);

      rollSrc.connect(rollFilter);
      rollFilter.connect(rollGain);
      rollGain.connect(this.masterGain);
      rollSrc.start(now);

      // Whisper-quiet ABEC wheel bearing + deck resonance tone
      const bearingOsc = ctx.createOscillator();
      bearingOsc.type = 'sine';
      bearingOsc.frequency.setValueAtTime(isScooter ? 175 : 230, now);

      const bearingGain = ctx.createGain();
      bearingGain.gain.setValueAtTime(0.0001, now);

      bearingOsc.connect(bearingGain);
      bearingGain.connect(this.masterGain);
      bearingOsc.start(now);

      this.sportRollSource = rollSrc;
      this.sportRollFilter = rollFilter;
      this.sportRollGain = rollGain;
      this.sportBearingOsc = bearingOsc;
      this.sportBearingGain = bearingGain;
      this.sportGearActive = gear;
      this.sportLastStrideIdx = Math.floor(stridePhase / Math.PI);
    }

    // Low-noise smooth urethane wheel glide (~80% quieter than before)
    const rollFreq = isScooter
      ? 520 + speedNorm * 640 + Math.abs(turnRate) * 140
      : 410 + speedNorm * 560 + Math.abs(turnRate) * 160;
    const rollVol = isScooter
      ? Math.min(0.044, 0.005 + speedNorm * 0.032)
      : Math.min(0.046, 0.006 + speedNorm * 0.034);
    const rollRate = isScooter ? 0.82 + speedNorm * 0.48 : 0.76 + speedNorm * 0.44;

    this.sportRollFilter?.frequency.setTargetAtTime(rollFreq, now, 0.06);
    this.sportRollGain?.gain.setTargetAtTime(rollVol, now, 0.065);
    this.sportRollSource?.playbackRate.setTargetAtTime(rollRate, now, 0.065);

    const bearingFreq = isScooter
      ? 165 + speedNorm * 210
      : 225 + speedNorm * 260;
    const bearingVol = isScooter
      ? Math.min(0.009, speedNorm * 0.0075)
      : Math.min(0.008, speedNorm * 0.0065);

    this.sportBearingOsc?.frequency.setTargetAtTime(bearingFreq, now, 0.06);
    this.sportBearingGain?.gain.setTargetAtTime(bearingVol, now, 0.065);

    const nowMs = performance.now();

    // Patin: soft blade push swish ONLY on intermittent alternating leg push
    if (!isScooter && pushing && patinPushTriggered && speed > 0.35) {
      this.playPatinStrideSwish(speedNorm);
    }

    // Kick Scooter: gentle shoe floor kick push sound synced to kick animation
    if (isScooter && kickPushTriggered && nowMs - this.sportLastKickPushMs > 680) {
      this.sportLastKickPushMs = nowMs;
      this.playScooterKickPush(speedNorm);
    }

    // Subtle carving whisper on sharp high-speed turns
    if (Math.abs(turnRate) > 0.55 && speed > 1.8 && nowMs - this.sportLastCarveMs > 380) {
      this.sportLastCarveMs = nowMs;
      this.playSportCarveScrape(isScooter, Math.min(1.0, Math.abs(turnRate) * speedNorm));
    }
  }

  /** Cleanly stops Patin / Kick Scooter rolling & bearing audio nodes when dismounted or idle */
  public stopSportGearSound(): void {
    const ctx = this.ctx;
    const now = ctx ? ctx.currentTime : 0;
    try {
      if (this.sportRollGain && ctx) {
        this.sportRollGain.gain.cancelScheduledValues(now);
        this.sportRollGain.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      if (this.sportBearingGain && ctx) {
        this.sportBearingGain.gain.cancelScheduledValues(now);
        this.sportBearingGain.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      const src = this.sportRollSource;
      const osc = this.sportBearingOsc;
      if (src) {
        try {
          src.stop(now + 0.09);
        } catch {
          // already stopped
        }
      }
      if (osc) {
        try {
          osc.stop(now + 0.09);
        } catch {
          // already stopped
        }
      }
    } catch {
      // ignore audio node teardown edge cases
    }
    this.sportRollSource = null;
    this.sportRollFilter = null;
    this.sportRollGain = null;
    this.sportBearingOsc = null;
    this.sportBearingGain = null;
    this.sportGearActive = null;
  }

  /** Crisp metallic barber scissor snip-snip sound for Hair Salon cutting */
  public playScissorSnip(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const dur = 0.085;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const env = Math.sin(Math.min(1, t * 2.5) * Math.PI) * (1 - t);
      data[i] = (Math.random() * 2 - 1) * env * 0.55;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3400, now);
    hp.frequency.exponentialRampToValueAtTime(5200, now + dur);
    hp.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain ?? ctx.destination);
    src.start(now);
    src.stop(now + dur);
  }

  /** Soft warm handheld shower hose spray for Hair Salon shampoo room */
  public playWaterSpray(durationSec = 1.6): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const fade = Math.min(1, u * 8) * Math.min(1, (1 - u) * 5);
      data[i] = (Math.random() * 2 - 1) * fade * 0.35;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, now);
    bp.Q.value = 0.85;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain ?? ctx.destination);
    src.start(now);
    src.stop(now + durationSec);
  }

  /** Smooth warm salon blow-dryer airflow whoosh */
  public playHairDryerWhoosh(durationSec = 1.8): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const fade = Math.min(1, u * 6) * Math.min(1, (1 - u) * 5);
      data[i] = (Math.random() * 2 - 1) * fade * 0.45;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(860, now);
    lp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain ?? ctx.destination);
    src.start(now);
    src.stop(now + durationSec);
  }

  /** Warm luxury spa bell chime when a Beauty Salon treatment completes */
  public playSalonCompleteChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      g.gain.setValueAtTime(0.001, now + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.11, now + idx * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.55);
      osc.connect(g);
      g.connect(this.masterGain ?? ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.56);
    });
  }

  /** Crisp cast-iron Olympic weight plate & barbell sleeve clank for Sport Pavilion workouts */
  public playGymBarbellClank(intensity = 0.7): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const vol = Math.min(1, Math.max(0.25, intensity));

    // Metallic plate ring partials
    const partials = [420, 915, 1640];
    partials.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * (0.97 + Math.random() * 0.06), now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.055 * vol / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16 + idx * 0.04);
      osc.connect(g);
      g.connect(this.masterGain ?? ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    });

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09 * vol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain ?? ctx.destination);
      src.start(now);
    }
  }

  /** Cushioned rubber treadmill running deck footstep thump */
  public playTreadmillStep(speedKmh = 9): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const energy = Math.min(1, Math.max(0.35, speedKmh / 14));

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118 + energy * 24, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.055);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.085 * energy, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(g);
    g.connect(this.masterGain ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);

    if (this.shakerBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.shakerBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(920, now);
      lp.Q.value = 1.1;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.045 * energy, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(this.masterGain ?? ctx.destination);
      src.start(now);
    }
  }

  /** Subtle steel cable & pulley bearing glide sound for lat-pulldown reps */
  public playCablePulleyWhir(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (!this.whooshBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.whooshBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.linearRampToValueAtTime(1920, now + 0.14);
    bp.frequency.linearRampToValueAtTime(1250, now + 0.28);
    bp.Q.value = 3.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.052, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain ?? ctx.destination);
    src.start(now);
  }
}

export const soundManager = new MallSoundManager();
