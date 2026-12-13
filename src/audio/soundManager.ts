// Procedural Web Audio API + Randomized Supermarket PA Background Music + Vietnamese Female Speech Synthesizer
// Zero external audio asset dependencies (0 network 404s), mobile gesture auto-unlocked.

interface MallBgmTrack {
  id: string;
  stepMs: number;
  stepsPerTrack: number;
  bass: number[];
  chords: number[][];
  melody: (number | null)[];
  leadWave: OscillatorType;
  chordWave: OscillatorType;
  shakerPattern: boolean[];
}

// MIDI-like note helper -> Hz
const N = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

const SUPERMARKET_TRACKS: MallBgmTrack[] = [
  // 1. Sunny AEON Bossa Market (cheerful upbeat supermarket bossa nova)
  {
    id: 'sunny-bossa-market',
    stepMs: 310,
    stepsPerTrack: 64,
    leadWave: 'sine',
    chordWave: 'triangle',
    shakerPattern: [true, false, true, true, false, true, true, false],
    bass: [
      N(48), 0, N(48), N(55), N(45), 0, N(45), N(52),
      N(50), 0, N(50), N(57), N(43), 0, N(43), N(50)
    ],
    chords: [
      [N(60), N(64), N(67), N(71)], // Cmaj7
      [N(57), N(60), N(64), N(67)], // Am7
      [N(62), N(65), N(69), N(72)], // Dm7
      [N(59), N(62), N(65), N(69)]  // G9
    ],
    melody: [
      N(76), null, N(79), N(76), N(74), null, N(72), null,
      N(72), N(74), N(76), null, N(72), null, N(69), null,
      N(74), null, N(77), N(74), N(72), null, N(69), N(72),
      N(74), null, N(79), null, N(76), null, null, null
    ]
  },
  // 2. Tokyo Supermarket Pop Chime (lively department store celesta & marimba jingle)
  {
    id: 'tokyo-supermarket-chime',
    stepMs: 270,
    stepsPerTrack: 64,
    leadWave: 'triangle',
    chordWave: 'sine',
    shakerPattern: [true, false, true, false, true, false, true, true],
    bass: [
      N(53), 0, N(60), 0, N(55), 0, N(62), 0,
      N(52), 0, N(59), 0, N(57), 0, N(53), N(55)
    ],
    chords: [
      [N(65), N(69), N(72)], // F
      [N(67), N(71), N(74)], // G
      [N(64), N(67), N(71)], // Em
      [N(69), N(72), N(76)]  // Am
    ],
    melody: [
      N(77), N(79), N(81), null, N(84), null, N(81), null,
      N(79), N(81), N(79), N(76), N(74), null, null, null,
      N(76), N(79), N(81), null, N(84), N(86), N(84), null,
      N(81), null, N(79), N(77), N(77), null, null, null
    ]
  },
  // 3. Promenade Afternoon Waltz (gentle 3/4 shopping atrium acoustic pluck & bell)
  {
    id: 'promenade-waltz',
    stepMs: 350,
    stepsPerTrack: 60,
    leadWave: 'sine',
    chordWave: 'sine',
    shakerPattern: [true, false, false, true, false, false],
    bass: [
      N(50), 0, 0, N(47), 0, 0,
      N(52), 0, 0, N(45), 0, 0
    ],
    chords: [
      [N(62), N(66), N(69), N(73)], // Dmaj7
      [N(59), N(62), N(66), N(69)], // Bm7
      [N(64), N(67), N(71), N(74)], // Em7
      [N(61), N(64), N(67), N(71)]  // A7
    ],
    melody: [
      N(78), null, N(74), N(76), null, N(73),
      N(74), null, N(71), N(69), null, null,
      N(71), null, N(74), N(78), null, N(81),
      N(79), null, N(76), N(74), null, null
    ]
  },
  // 4. Breezy Concourse Lounge (warm vibraphone & electric piano stroll)
  {
    id: 'breezy-concourse-lounge',
    stepMs: 330,
    stepsPerTrack: 64,
    leadWave: 'sine',
    chordWave: 'triangle',
    shakerPattern: [false, true, false, true, false, true, false, true],
    bass: [
      N(51), 0, N(58), 0, N(48), 0, N(55), 0,
      N(53), 0, N(60), 0, N(46), 0, N(53), 0
    ],
    chords: [
      [N(63), N(67), N(70), N(74)], // Ebmaj7
      [N(60), N(63), N(67), N(70)], // Cm7
      [N(65), N(68), N(72), N(75)], // Fm7
      [N(62), N(65), N(68), N(72)]  // Bb9
    ],
    melody: [
      N(75), null, N(79), null, N(77), N(75), N(72), null,
      N(75), null, N(74), null, N(70), null, null, null,
      N(72), N(75), N(77), null, N(80), null, N(79), N(75),
      N(77), null, N(74), null, N(75), null, null, null
    ]
  }
];

class MallSoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmBus: AudioNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private shakerBuffer: AudioBuffer | null = null;
  private bgmTimer: number | null = null;
  private duckRestoreTimer: number | null = null;

  private trackQueue: number[] = [];
  private activeTrackIdx = 0;
  private stepInTrack = 0;

  private muted = false;
  private unlocked = false;
  private voicesLoaded = false;
  private readonly normalBgmLevel = 0.095;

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

  private carHornGain: GainNode | null = null;
  private carHornOscA: OscillatorNode | null = null;
  private carHornOscB: OscillatorNode | null = null;
  private carHornActive = false;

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
        if (!this.unlocked && this.ctx && this.ctx.state === 'running') {
          this.unlocked = true;
          this.startRandomSupermarketBgm();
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
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      // Supermarket ceiling speaker acoustic chain (warm overhead PA EQ + soft atrium echo)
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.normalBgmLevel;
      this.bgmGain.connect(this.masterGain);

      const paHighpass = this.ctx.createBiquadFilter();
      paHighpass.type = 'highpass';
      paHighpass.frequency.value = 155;

      const paLowpass = this.ctx.createBiquadFilter();
      paLowpass.type = 'lowpass';
      paLowpass.frequency.value = 3400;
      paLowpass.Q.value = 0.7;

      const atriumDelay = this.ctx.createDelay(0.5);
      atriumDelay.delayTime.value = 0.165;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.22;
      const delayWet = this.ctx.createGain();
      delayWet.gain.value = 0.18;

      paHighpass.connect(paLowpass);
      paLowpass.connect(this.bgmGain);

      // Subtle mall atrium spatial reflection
      paLowpass.connect(atriumDelay);
      atriumDelay.connect(delayFeedback);
      delayFeedback.connect(atriumDelay);
      atriumDelay.connect(delayWet);
      delayWet.connect(this.bgmGain);

      this.bgmBus = paHighpass;

      // Pre-build 80ms soft noise buffer for realistic tile footstep transients
      const len = Math.floor(this.ctx.sampleRate * 0.08);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.018));
      }
      this.noiseBuffer = buf;

      // Pre-build 45ms light brush/shaker buffer for supermarket BGM groove
      const sLen = Math.floor(this.ctx.sampleRate * 0.045);
      const sBuf = this.ctx.createBuffer(1, sLen, this.ctx.sampleRate);
      const sData = sBuf.getChannelData(0);
      for (let i = 0; i < sLen; i++) {
        sData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.011));
      }
      this.shakerBuffer = sBuf;
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    const ctx = this.ensureContext();
    if (ctx && this.masterGain) {
      if (!muted && ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          if (!this.unlocked && this.ctx?.state === 'running') {
            this.unlocked = true;
            this.startRandomSupermarketBgm();
          }
        });
      }
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04);
    }
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private pickNextRandomTrackIndex(): number {
    if (this.trackQueue.length === 0) {
      const indices = SUPERMARKET_TRACKS.map((_, i) => i);
      // Fisher-Yates shuffle
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = indices[i];
        indices[i] = indices[j];
        indices[j] = tmp;
      }
      // Avoid immediate back-to-back repeat across shuffle boundaries
      if (indices.length > 1 && indices[0] === this.activeTrackIdx) {
        const swap = indices[0];
        indices[0] = indices[1];
        indices[1] = swap;
      }
      this.trackQueue = indices;
    }
    return this.trackQueue.shift() ?? 0;
  }

  private startRandomSupermarketBgm(): void {
    if (this.bgmTimer !== null) return;
    this.activeTrackIdx = this.pickNextRandomTrackIndex();
    this.stepInTrack = 0;
    this.scheduleNextBgmStep(120);
  }

  private scheduleNextBgmStep(delayMs: number): void {
    if (this.bgmTimer !== null) {
      window.clearTimeout(this.bgmTimer);
    }
    this.bgmTimer = window.setTimeout(() => {
      const track = SUPERMARKET_TRACKS[this.activeTrackIdx];
      this.playTrackStep(track, this.stepInTrack);
      this.stepInTrack++;

      if (this.stepInTrack >= track.stepsPerTrack) {
        // Switch randomly to another supermarket track after a brief natural radio pause
        this.activeTrackIdx = this.pickNextRandomTrackIndex();
        this.stepInTrack = 0;
        const radioGapMs = 1100 + Math.floor(Math.random() * 900);
        this.scheduleNextBgmStep(radioGapMs);
      } else {
        this.scheduleNextBgmStep(track.stepMs);
      }
    }, delayMs);
  }

  private playTrackStep(track: MallBgmTrack, step: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running' || !this.bgmBus) return;

    const now = ctx.currentTime;
    const stepSec = track.stepMs / 1000;

    // 1. Warm walking bassline
    const bassFreq = track.bass[step % track.bass.length];
    if (bassFreq > 0) {
      const bOsc = ctx.createOscillator();
      const bGain = ctx.createGain();
      bOsc.type = 'triangle';
      bOsc.frequency.setValueAtTime(bassFreq, now);

      bGain.gain.setValueAtTime(0.0005, now);
      bGain.gain.linearRampToValueAtTime(0.24, now + 0.018);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 1.45);

      bOsc.connect(bGain);
      bGain.connect(this.bgmBus);
      bOsc.start(now);
      bOsc.stop(now + stepSec * 1.5);
    }

    // 2. Syncopated supermarket lounge / pop chord comping (every 4 steps + light off-beat stab)
    const isMainChordBeat = step % 4 === 0;
    const isSyncopatedStab = track.id !== 'promenade-waltz' ? step % 8 === 6 : step % 3 === 1;
    if (isMainChordBeat || isSyncopatedStab) {
      const chordIdx = Math.floor(step / 4) % track.chords.length;
      const chord = track.chords[chordIdx];
      const dur = isMainChordBeat ? stepSec * 2.6 : stepSec * 1.1;
      const peak = isMainChordBeat ? 0.115 : 0.07;

      chord.forEach((freq, idx) => {
        const st = now + idx * 0.018;
        const cOsc = ctx.createOscillator();
        const cGain = ctx.createGain();
        cOsc.type = track.chordWave;
        cOsc.frequency.setValueAtTime(freq, st);

        cGain.gain.setValueAtTime(0.0004, st);
        cGain.gain.linearRampToValueAtTime(peak, st + 0.022);
        cGain.gain.exponentialRampToValueAtTime(0.0008, st + dur);

        cOsc.connect(cGain);
        cGain.connect(this.bgmBus!);
        cOsc.start(st);
        cOsc.stop(st + dur + 0.03);
      });
    }

    // 3. Cheerful celesta / marimba / vibraphone lead melody
    const melFreq = track.melody[step % track.melody.length];
    if (melFreq !== null && melFreq > 0) {
      const mOsc = ctx.createOscillator();
      const harmonicOsc = ctx.createOscillator();
      const mGain = ctx.createGain();
      const hGain = ctx.createGain();

      mOsc.type = track.leadWave;
      mOsc.frequency.setValueAtTime(melFreq, now);

      // Soft bell/marimba 2nd harmonic ping
      harmonicOsc.type = 'sine';
      harmonicOsc.frequency.setValueAtTime(melFreq * 2, now);
      hGain.gain.setValueAtTime(0.06, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      const mDur = stepSec * 1.75;
      mGain.gain.setValueAtTime(0.0005, now);
      mGain.gain.linearRampToValueAtTime(0.21, now + 0.012);
      mGain.gain.exponentialRampToValueAtTime(0.001, now + mDur);

      mOsc.connect(mGain);
      harmonicOsc.connect(hGain);
      hGain.connect(mGain);
      mGain.connect(this.bgmBus);

      mOsc.start(now);
      harmonicOsc.start(now);
      mOsc.stop(now + mDur + 0.03);
      harmonicOsc.stop(now + 0.16);
    }

    // 4. Light brushed shaker rhythm
    if (this.shakerBuffer && track.shakerPattern[step % track.shakerPattern.length]) {
      const sSrc = ctx.createBufferSource();
      sSrc.buffer = this.shakerBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4200, now);

      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.042, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

      sSrc.connect(hp);
      hp.connect(sGain);
      sGain.connect(this.bgmBus);
      sSrc.start(now);
      sSrc.stop(now + 0.045);
    }
  }

  /**
   * Plays a crisp, natural platform-sole footstep on polished mall marble tile,
   * alternating left/right subtle timbre so walking feels grounded and physical.
   */
  public playFootstep(isLeftFoot: boolean): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (ctx.state !== 'running') return;
    if (!this.unlocked) {
      this.unlocked = true;
      this.startRandomSupermarketBgm();
    }

    const now = ctx.currentTime;

    // 1. Soft platform foam heel thud (135 Hz -> 58 Hz)
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    const baseHz = isLeftFoot ? 132 : 140;
    thudOsc.frequency.setValueAtTime(baseHz, now);
    thudOsc.frequency.exponentialRampToValueAtTime(56, now + 0.052);

    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.115, now + 0.005);
    thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.058);

    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.065);

    // 2. Subtle tile contact click transient
    if (this.noiseBuffer) {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isLeftFoot ? 880 : 960, now);
      bp.Q.setValueAtTime(2.2, now);

      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.068, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

      noiseSrc.connect(bp);
      bp.connect(clickGain);
      clickGain.connect(this.masterGain);
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.05);
    }
  }

  /**
   * Speaks a warm female Vietnamese sales greeting when tapping a shop staff NPC,
   * paired with a polite boutique welcome chime while gently ducking the mall BGM.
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
        this.startRandomSupermarketBgm();
      }
      if (ctx.state === 'running') {
        const now = ctx.currentTime;

        // Gently duck supermarket BGM so spoken Vietnamese greeting is crystal clear
        if (this.bgmGain) {
          this.bgmGain.gain.setTargetAtTime(0.028, now, 0.08);
          if (this.duckRestoreTimer !== null) {
            window.clearTimeout(this.duckRestoreTimer);
          }
          this.duckRestoreTimer = window.setTimeout(() => {
            if (this.ctx && this.bgmGain) {
              this.bgmGain.gain.setTargetAtTime(this.normalBgmLevel, this.ctx.currentTime, 0.35);
            }
          }, 3800);
        }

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
   * Audio-only reaction when the player bumps into an NPC shopper (replaces overhead scolding text):
   * plays a soft physical shoulder-bump thud + cloth brush + short natural vocal exclamation.
   */
  public playNpcBumpReaction(isMale: boolean, variantSeed = 0): void {
    if (this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastNpcBumpAudioAt < 1400) return;
    this.lastNpcBumpAudioAt = nowMs;

    const ctx = this.ensureContext();
    if (ctx && this.masterGain) {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      if (!this.unlocked && ctx.state === 'running') {
        this.unlocked = true;
        this.startRandomSupermarketBgm();
      }
      if (ctx.state === 'running') {
        const now = ctx.currentTime;

        // 1. Soft physical shoulder-bump thud (115 Hz -> 48 Hz)
        const thudOsc = ctx.createOscillator();
        const thudGain = ctx.createGain();
        thudOsc.type = 'sine';
        thudOsc.frequency.setValueAtTime(118, now);
        thudOsc.frequency.exponentialRampToValueAtTime(46, now + 0.085);
        thudGain.gain.setValueAtTime(0.001, now);
        thudGain.gain.linearRampToValueAtTime(0.18, now + 0.008);
        thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);
        thudOsc.connect(thudGain);
        thudGain.connect(this.masterGain);
        thudOsc.start(now);
        thudOsc.stop(now + 0.11);

        // 2. Brief fabric brush noise burst
        if (this.noiseBuffer) {
          const brushSrc = ctx.createBufferSource();
          brushSrc.buffer = this.noiseBuffer;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(520, now);
          bp.Q.setValueAtTime(1.1, now);
          const bGain = ctx.createGain();
          bGain.gain.setValueAtTime(0.095, now);
          bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
          brushSrc.connect(bp);
          bp.connect(bGain);
          bGain.connect(this.masterGain);
          brushSrc.start(now);
          brushSrc.stop(now + 0.08);
        }

        // 3. Subtle reactive vocal inflection tone (instant audio feedback even if TTS voices are unavailable)
        const vOsc = ctx.createOscillator();
        const vGain = ctx.createGain();
        const vFilt = ctx.createBiquadFilter();
        vOsc.type = 'triangle';
        const fStart = isMale ? 175 : 340;
        const fPeak = isMale ? 225 : 440;
        vOsc.frequency.setValueAtTime(fStart, now + 0.04);
        vOsc.frequency.exponentialRampToValueAtTime(fPeak, now + 0.11);
        vOsc.frequency.exponentialRampToValueAtTime(fStart * 0.88, now + 0.24);
        vFilt.type = 'bandpass';
        vFilt.frequency.setValueAtTime(isMale ? 680 : 1220, now + 0.04);
        vFilt.Q.setValueAtTime(2.4, now + 0.04);
        vGain.gain.setValueAtTime(0.0005, now + 0.04);
        vGain.gain.linearRampToValueAtTime(0.08, now + 0.07);
        vGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.25);
        vOsc.connect(vFilt);
        vFilt.connect(vGain);
        vGain.connect(this.masterGain);
        vOsc.start(now + 0.04);
        vOsc.stop(now + 0.26);

        // Briefly duck BGM during spoken exclamation
        if (this.bgmGain) {
          this.bgmGain.gain.setTargetAtTime(0.036, now, 0.06);
          if (this.duckRestoreTimer !== null) window.clearTimeout(this.duckRestoreTimer);
          this.duckRestoreTimer = window.setTimeout(() => {
            if (this.ctx && this.bgmGain) {
              this.bgmGain.gain.setTargetAtTime(this.normalBgmLevel, this.ctx.currentTime, 0.35);
            }
          }, 1900);
        }
      }
    }

    // 4. Short natural Vietnamese spoken exclamation (audio only, zero on-screen text)
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking) return; // Don't cut off a staff greeting mid-sentence

      const maleExclamations = ['Ái chà!', 'Ối, cẩn thận chút nhé!', 'Ui da!', 'Ê, nhìn đường đi chứ!'];
      const femaleExclamations = ['Á!', 'Ôi trời ơi!', 'Ui da, cẩn thận chút ạ!', 'Ối, đi đứng cẩn thận chứ!'];
      const pool = isMale ? maleExclamations : femaleExclamations;
      const phrase = pool[Math.abs(variantSeed) % pool.length];

      const utter = new SpeechSynthesisUtterance(phrase);
      utter.lang = 'vi-VN';
      utter.pitch = isMale ? 0.84 : 1.28;
      utter.rate = 1.15;
      utter.volume = 0.88;

      const voices = synth.getVoices();
      if (voices.length > 0 || this.voicesLoaded) {
        const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
        const picked = isMale
          ? viVoices.find((v) => /namminh|\bmale\b/i.test(v.name)) ?? viVoices[0]
          : viVoices.find((v) => /hoaimy|linh|nu|female|google/i.test(v.name) && !/namminh|\bmale\b/i.test(v.name)) ?? viVoices[0];
        if (picked) utter.voice = picked;
      }
      synth.speak(utter);
    } catch {
      // Ignore speechSynthesis errors on restricted browsers
    }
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
      this.startRandomSupermarketBgm();
    }
    return ctx.state === 'running' ? ctx : null;
  }

  private speakMaleVietnamese(phrase: string, pitch = 0.80, rate = 1.18, forceInterrupt = false): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (forceInterrupt && synth.speaking) {
        synth.cancel();
      } else if (synth.speaking) {
        return;
      }
      const utter = new SpeechSynthesisUtterance(phrase);
      utter.lang = 'vi-VN';
      utter.pitch = pitch;
      utter.rate = rate;
      utter.volume = 0.94;
      const voices = synth.getVoices();
      if (voices.length > 0 || this.voicesLoaded) {
        const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
        const picked = viVoices.find((v) => /namminh|\bmale\b/i.test(v.name)) ?? viVoices[0];
        if (picked) utter.voice = picked;
      }
      synth.speak(utter);
    } catch {
      // Ignore speechSynthesis restrictions
    }
  }

  private duckBgmBriefly(durationMs = 1000, level = 0.024): void {
    if (!this.ctx || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    this.bgmGain.gain.setTargetAtTime(level, now, 0.03);
    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
    }
    this.duckRestoreTimer = window.setTimeout(() => {
      if (this.ctx && this.bgmGain) {
        this.bgmGain.gain.setTargetAtTime(this.normalBgmLevel, this.ctx.currentTime, 0.28);
      }
    }, durationMs);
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

  /** Heavy body-to-body collision thump when player collides with a male NPC */
  public playCollisionImpact(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.duckBgmBriefly(900);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(162, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.56, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(840, now);
      lp.Q.setValueAtTime(0.85, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.36, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(lp);
      lp.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.13);
    }
  }

  /** Crisp fast whoosh + clear, meaty punch smack ("Đấm") */
  public playPunchHit(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.duckBgmBriefly(950);

    if (this.noiseBuffer) {
      // 1. Crisp air whoosh
      const wSrc = ctx.createBufferSource();
      wSrc.buffer = this.noiseBuffer;
      const wFilt = ctx.createBiquadFilter();
      wFilt.type = 'bandpass';
      wFilt.frequency.setValueAtTime(480, now);
      wFilt.frequency.exponentialRampToValueAtTime(1950, now + 0.06);
      wFilt.Q.setValueAtTime(1.4, now);
      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.001, now);
      wGain.gain.linearRampToValueAtTime(0.28, now + 0.025);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.078);
      wSrc.connect(wFilt);
      wFilt.connect(wGain);
      wGain.connect(this.masterGain);
      wSrc.start(now);
      wSrc.stop(now + 0.085);

      // 2. Loud, unmistakable fist-to-face smack crack at t + 0.045s
      const sSrc = ctx.createBufferSource();
      sSrc.buffer = this.noiseBuffer;
      const sFilt = ctx.createBiquadFilter();
      sFilt.type = 'bandpass';
      sFilt.frequency.setValueAtTime(1650, now + 0.045);
      sFilt.Q.setValueAtTime(0.68, now + 0.045);
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.001, now + 0.045);
      sGain.gain.linearRampToValueAtTime(0.70, now + 0.052);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      sSrc.connect(sFilt);
      sFilt.connect(sGain);
      sGain.connect(this.masterGain);
      sSrc.start(now + 0.045);
      sSrc.stop(now + 0.18);

      // 3. Sharp high-frequency impact snap transient for crystal clarity on mobile speakers
      const snapSrc = ctx.createBufferSource();
      snapSrc.buffer = this.noiseBuffer;
      const snapHp = ctx.createBiquadFilter();
      snapHp.type = 'highpass';
      snapHp.frequency.setValueAtTime(2200, now + 0.046);
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.001, now + 0.046);
      snapGain.gain.linearRampToValueAtTime(0.42, now + 0.050);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      snapSrc.connect(snapHp);
      snapHp.connect(snapGain);
      snapGain.connect(this.masterGain);
      snapSrc.start(now + 0.046);
      snapSrc.stop(now + 0.105);
    }

    // 4. Punchy mid-low body thump (220 Hz -> 48 Hz)
    const pOsc = ctx.createOscillator();
    const pGain = ctx.createGain();
    pOsc.type = 'triangle';
    pOsc.frequency.setValueAtTime(220, now + 0.045);
    pOsc.frequency.exponentialRampToValueAtTime(48, now + 0.21);
    pGain.gain.setValueAtTime(0.001, now + 0.045);
    pGain.gain.linearRampToValueAtTime(0.66, now + 0.052);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    pOsc.connect(pGain);
    pGain.connect(this.masterGain);
    pOsc.start(now + 0.045);
    pOsc.stop(now + 0.23);
  }

  /** Heavy, crystal-clear front/roundhouse kick impact ("Đá") */
  public playKickHit(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.duckBgmBriefly(1150);

    if (this.noiseBuffer) {
      // 1. Fast sweeping leg whoosh
      const wSrc = ctx.createBufferSource();
      wSrc.buffer = this.noiseBuffer;
      const wFilt = ctx.createBiquadFilter();
      wFilt.type = 'bandpass';
      wFilt.frequency.setValueAtTime(340, now);
      wFilt.frequency.exponentialRampToValueAtTime(1650, now + 0.075);
      wFilt.Q.setValueAtTime(1.15, now);
      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.001, now);
      wGain.gain.linearRampToValueAtTime(0.32, now + 0.035);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      wSrc.connect(wFilt);
      wFilt.connect(wGain);
      wGain.connect(this.masterGain);
      wSrc.start(now);
      wSrc.stop(now + 0.105);

      // 2. Heavy kick impact crack
      const cSrc = ctx.createBufferSource();
      cSrc.buffer = this.noiseBuffer;
      const cFilt = ctx.createBiquadFilter();
      cFilt.type = 'bandpass';
      cFilt.frequency.setValueAtTime(1280, now + 0.055);
      cFilt.Q.setValueAtTime(0.65, now + 0.055);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.001, now + 0.055);
      cGain.gain.linearRampToValueAtTime(0.76, now + 0.062);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      cSrc.connect(cFilt);
      cFilt.connect(cGain);
      cGain.connect(this.masterGain);
      cSrc.start(now + 0.055);
      cSrc.stop(now + 0.23);

      // 3. High snap accent for unmistakable kick clarity
      const snapSrc = ctx.createBufferSource();
      snapSrc.buffer = this.noiseBuffer;
      const snapHp = ctx.createBiquadFilter();
      snapHp.type = 'highpass';
      snapHp.frequency.setValueAtTime(2000, now + 0.056);
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.001, now + 0.056);
      snapGain.gain.linearRampToValueAtTime(0.46, now + 0.061);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
      snapSrc.connect(snapHp);
      snapHp.connect(snapGain);
      snapGain.connect(this.masterGain);
      snapSrc.start(now + 0.056);
      snapSrc.stop(now + 0.125);
    }

    // 4. Deep resonant chest/stomach kick boom (175 Hz -> 34 Hz)
    const kOsc = ctx.createOscillator();
    const kGain = ctx.createGain();
    kOsc.type = 'sine';
    kOsc.frequency.setValueAtTime(175, now + 0.055);
    kOsc.frequency.exponentialRampToValueAtTime(34, now + 0.30);
    kGain.gain.setValueAtTime(0.001, now + 0.055);
    kGain.gain.linearRampToValueAtTime(0.80, now + 0.062);
    kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
    kOsc.connect(kGain);
    kGain.connect(this.masterGain);
    kOsc.start(now + 0.055);
    kOsc.stop(now + 0.32);
  }

  /** Heavy body crashing onto the tiled mall floor ("ngã ra sàn") */
  public playFloorFall(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.duckBgmBriefly(1200);

    // Two-stage body thud (hip/shoulder hit + secondary bounce)
    [0, 0.13].forEach((offset, i) => {
      const amp = i === 0 ? 0.64 : 0.32;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 124 : 90, now + offset);
      osc.frequency.exponentialRampToValueAtTime(30, now + offset + 0.20);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(amp, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.23);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.24);
    });

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(760, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.42, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      src.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.27);
    }
  }

  /** Male NPC angry confrontation shout when charging after collision */
  public playMaleAngryShout(seed = 0): void {
    const ctx = this.getReadyAudioContext();
    if (ctx && this.masterGain) {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(152, now);
      osc.frequency.exponentialRampToValueAtTime(198, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(124, now + 0.28);
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(680, now);
      filt.Q.setValueAtTime(2.4, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.32);
    }

    const shouts = [
      'Ê! Đi kiểu gì thế hả?!',
      'Đứng lại! Muốn ăn đòn à?!',
      'Này! Đụng vào tao hả?!',
      'Mày đứng lại ngay!'
    ];
    this.speakMaleVietnamese(shouts[Math.abs(seed) % shouts.length], 0.78, 1.22, false);
  }

  /** Male NPC pained groan/scream when punched, kicked, or curled up on the floor */
  public playMalePainCry(seed = 0, heavy = false): void {
    const ctx = this.getReadyAudioContext();
    if (ctx && this.masterGain) {
      const now = ctx.currentTime;
      const dur = heavy ? 0.52 : 0.34;
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(heavy ? 255 : 215, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 122 : 142, now + dur);
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(heavy ? 820 : 720, now);
      filt.Q.setValueAtTime(2.7, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(heavy ? 0.24 : 0.19, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    const cries = heavy
      ? ['Á á! Đau quá trời ơi!', 'Ôi mặt tôi! Đau quá!', 'Úi giời ơi! Tha cho tôi!']
      : ['Á! Đau đầu quá!', 'Ui da! Đau bụng quá!', 'Ái chà! Mạnh tay thế!'];
    this.speakMaleVietnamese(cries[Math.abs(seed) % cries.length], heavy ? 0.94 : 0.86, 1.16, true);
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

    const rpmBase = 52 + speedAbs * 11.5 + (revving ? 14 : 0);
    this.carEngineOscA.frequency.setTargetAtTime(rpmBase, now, 0.08);
    this.carEngineOscB?.frequency.setTargetAtTime(rpmBase * 2.02, now, 0.08);
    this.carEngineFilter.frequency.setTargetAtTime(210 + speedAbs * 72 + (revving ? 120 : 0), now, 0.08);
    this.carEngineGain.gain.setTargetAtTime(0.068 + Math.min(0.085, speedAbs * 0.015 + (revving ? 0.025 : 0)), now, 0.09);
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

  /** Heavy car-to-wall / column / massage-chair crash crunch + concrete thud */
  public playCarCrash(intensity = 0.85): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.35, Math.min(1.0, intensity));
    this.duckBgmBriefly(1400);

    // 1. Deep heavy chassis impact thud
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(140, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.34);
    boomGain.gain.setValueAtTime(0.001, now);
    boomGain.gain.linearRampToValueAtTime(0.85 * amp, now + 0.01);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    boom.connect(boomGain);
    boomGain.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.40);

    // 2. Metallic crumple + glass crunch burst
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.Q.setValueAtTime(0.85, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.68 * amp, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.36);
    }
  }

  /** Ceramic pot / light showroom stand knock-over clatter */
  public playPropSmash(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    [0, 0.075, 0.16].forEach((off, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(360 - idx * 70, now + off);
      osc.frequency.exponentialRampToValueAtTime(95, now + off + 0.10);
      gain.gain.setValueAtTime(0.001, now + off);
      gain.gain.linearRampToValueAtTime(0.32 - idx * 0.08, now + off + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + off + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + off);
      osc.stop(now + off + 0.13);
    });
  }

  /**
   * Shattering tempered mall entrance glass doors ("thủy tinh cửa kính vỡ rơi loảng xoảng"):
   * sharp crystalline burst + 26 cascading tinkling/clattering glass shards hitting marble tiles.
   */
  public playGlassShatter(): void {
    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.duckBgmBriefly(2200);

    // 1. Initial sharp tempered-glass explosion crack (high-pass bright noise burst)
    if (this.noiseBuffer) {
      const burst = ctx.createBufferSource();
      burst.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.88, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      burst.connect(hp);
      hp.connect(bGain);
      bGain.connect(this.masterGain);
      burst.start(now);
      burst.stop(now + 0.44);
    }

    // 2. Heavy glass frame slam thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(165, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    thudGain.gain.setValueAtTime(0.62, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.28);

    // 3. Cascading metallic/crystalline clattering glass shards bouncing onto marble ("loảng xoảng")
    for (let i = 0; i < 26; i++) {
      const delay = 0.03 + Math.pow(i / 25, 1.45) * 1.48 + ((i * 37) % 11) * 0.006;
      const t0 = now + delay;
      const freq = 2400 + ((i * 733) % 3600);
      const decay = 0.045 + ((i * 19) % 7) * 0.014;
      const vol = (0.20 - (i / 26) * 0.11) * (0.75 + ((i * 13) % 5) * 0.09);

      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      overtone.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, t0 + decay);
      overtone.frequency.setValueAtTime(freq * 1.63, t0);

      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.025, vol), t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + decay);

      osc.connect(g);
      overtone.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      overtone.start(t0);
      osc.stop(t0 + decay + 0.01);
      overtone.stop(t0 + decay + 0.01);
    }
  }

  private lastFixtureCrashAt = 0;
  private lastStaffScreamAt = 0;

  /**
   * Heavy retail display cabinet / shelf / glass showcase tumble & merchandise crash
   * ("Khi đâm đổ các shop cần có âm thanh đổ vỡ"): layered cabinet thud, splintering wood,
   * shattering display-glass chimes, and tumbling merchandise clatter.
   */
  public playShopFixtureCrash(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastFixtureCrashAt < 160) return;
    this.lastFixtureCrashAt = nowMs;

    const ctx = this.getReadyAudioContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.duckBgmBriefly(1200);

    // 1. Heavy wood/metal display cabinet impact thud
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(215, now);
    body.frequency.exponentialRampToValueAtTime(42, now + 0.28);
    bodyGain.gain.setValueAtTime(0.68, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    body.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    body.start(now);
    body.stop(now + 0.32);

    // 2. Splintering wood / snapping shelf & tumbling merchandise crunch burst
    if (this.noiseBuffer) {
      const woodSrc = ctx.createBufferSource();
      woodSrc.buffer = this.noiseBuffer;
      const woodBp = ctx.createBiquadFilter();
      woodBp.type = 'bandpass';
      woodBp.frequency.setValueAtTime(1080, now);
      woodBp.Q.setValueAtTime(0.85, now);
      const woodGain = ctx.createGain();
      woodGain.gain.setValueAtTime(0.58, now);
      woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      woodSrc.connect(woodBp);
      woodBp.connect(woodGain);
      woodGain.connect(this.masterGain);
      woodSrc.start(now);
      woodSrc.stop(now + 0.40);

      // Sharp glass showcase crack burst
      const glassSrc = ctx.createBufferSource();
      glassSrc.buffer = this.noiseBuffer;
      const glassHp = ctx.createBiquadFilter();
      glassHp.type = 'highpass';
      glassHp.frequency.setValueAtTime(2800, now + 0.03);
      const glassGain = ctx.createGain();
      glassGain.gain.setValueAtTime(0.42, now + 0.03);
      glassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      glassSrc.connect(glassHp);
      glassHp.connect(glassGain);
      glassGain.connect(this.masterGain);
      glassSrc.start(now + 0.03);
      glassSrc.stop(now + 0.36);
    }

    // 3. Cascading shattering display-glass & tumbling metal rack / porcelain cup clatters
    const clatters = [
      { off: 0.04, freq: 3150, decay: 0.09, amp: 0.22 },
      { off: 0.09, freq: 2420, decay: 0.11, amp: 0.20 },
      { off: 0.15, freq: 3880, decay: 0.08, amp: 0.18 },
      { off: 0.22, freq: 1860, decay: 0.12, amp: 0.19 },
      { off: 0.30, freq: 2940, decay: 0.09, amp: 0.15 },
      { off: 0.41, freq: 2180, decay: 0.11, amp: 0.13 },
      { off: 0.54, freq: 3420, decay: 0.08, amp: 0.10 }
    ];
    clatters.forEach(({ off, freq, decay, amp }) => {
      const t0 = now + off;
      const cl = ctx.createOscillator();
      const ot = ctx.createOscillator();
      const cg = ctx.createGain();
      cl.type = 'triangle';
      ot.type = 'sine';
      cl.frequency.setValueAtTime(freq, t0);
      cl.frequency.exponentialRampToValueAtTime(freq * 0.82, t0 + decay);
      ot.frequency.setValueAtTime(freq * 1.54, t0);
      cg.gain.setValueAtTime(0.001, t0);
      cg.gain.linearRampToValueAtTime(amp, t0 + 0.004);
      cg.gain.exponentialRampToValueAtTime(0.0008, t0 + decay);
      cl.connect(cg);
      ot.connect(cg);
      cg.connect(this.masterGain!);
      cl.start(t0);
      ot.start(t0);
      cl.stop(t0 + decay + 0.015);
      ot.stop(t0 + decay + 0.015);
    });
  }

  /**
   * Soft startled yelp / small scream of shop sales staff when displays are crashed into
   * ("và tiếng kêu la nhỏ của nhân viên bán hàng"). Gently volume-balanced so it feels natural.
   */
  public playStaffSmallScream(seed = 0): void {
    if (this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastStaffScreamAt < 1150) return;
    this.lastStaffScreamAt = nowMs;

    const ctx = this.getReadyAudioContext();
    if (ctx && this.masterGain) {
      const now = ctx.currentTime;
      const pitch = 610 + (Math.abs(seed) % 4) * 58;

      // Soft startled breathy female "Á!" / "Ối!" formant chirp
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const formant = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(pitch * 0.90, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.32, now + 0.075);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.96, now + 0.25);

      osc2.frequency.setValueAtTime(pitch * 1.82, now);
      osc2.frequency.exponentialRampToValueAtTime(pitch * 2.55, now + 0.08);
      osc2.frequency.exponentialRampToValueAtTime(pitch * 1.85, now + 0.25);

      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(1720 + (Math.abs(seed) % 3) * 140, now);
      formant.Q.setValueAtTime(3.6, now);

      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(0.145, now + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.29);

      osc.connect(formant);
      osc2.connect(formant);
      formant.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.31);
      osc2.stop(now + 0.31);
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking) return;
      const softCries = [
        'Á á!',
        'Ối trời ơi!',
        'Ôi!',
        'Trời ơi!'
      ];
      const utter = new SpeechSynthesisUtterance(softCries[Math.abs(seed) % softCries.length]);
      utter.lang = 'vi-VN';
      utter.pitch = 1.44;
      utter.rate = 1.32;
      utter.volume = 0.45;
      const voices = synth.getVoices();
      const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
      if (viVoices.length > 0) {
        const picked =
          viVoices.find((v) => /hoaimy|linh|nu|female|google/i.test(v.name) && !/namminh|male/i.test(v.name)) ??
          viVoices[0];
        if (picked) utter.voice = picked;
      }
      synth.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
  }

  private lastCrowdScreamAt = 0;

  /**
   * Panicked crowd shrieks & brief startled exclamations ("Á á!", "Ôi!", "Trời ơi!")
   * when the Tucson approaches — no spoken sentences. Rate-limited cleanly to avoid audio clipping.
   */
  public playCrowdPanicScream(isMale: boolean, seed = 0): void {
    if (this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCrowdScreamAt < 1350) return;
    this.lastCrowdScreamAt = nowMs;

    const ctx = this.getReadyAudioContext();
    if (ctx && this.masterGain) {
      const now = ctx.currentTime;
      const basePitch = isMale ? 305 + (seed % 3) * 38 : 665 + (seed % 4) * 75;

      // Sharp startled vocal shriek formant glide ("Á á!")
      const osc = ctx.createOscillator();
      const formant = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(basePitch * 0.90, now);
      osc.frequency.exponentialRampToValueAtTime(basePitch * 1.44, now + 0.085);
      osc.frequency.exponentialRampToValueAtTime(basePitch * 0.84, now + 0.34);

      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(isMale ? 960 : 1920, now);
      formant.Q.setValueAtTime(3.4, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.26, now + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.40);
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking) return;
      const cries = isMale
        ? ['Á á!', 'Ôi!', 'Trời ơi!', 'Ối!']
        : ['Á á á!', 'Ối!', 'Ôi trời ơi!', 'Trời ơi!', 'Á!'];
      const utter = new SpeechSynthesisUtterance(cries[Math.abs(seed) % cries.length]);
      utter.lang = 'vi-VN';
      utter.pitch = isMale ? 1.06 : 1.52;
      utter.rate = 1.38;
      utter.volume = 0.94;
      const voices = synth.getVoices();
      const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
      if (viVoices.length > 0) {
        const picked = isMale
          ? viVoices.find((v) => /nam|male/i.test(v.name)) ?? viVoices[0]
          : viVoices.find((v) => /hoaimy|linh|nu|female|google/i.test(v.name) && !/namminh|male/i.test(v.name)) ?? viVoices[0];
        if (picked) utter.voice = picked;
      }
      synth.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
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
}

export const soundManager = new MallSoundManager();
