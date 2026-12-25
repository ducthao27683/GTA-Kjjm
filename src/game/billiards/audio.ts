/**
 * Procedural WebAudio Physical Synthesis for Tournament 8-Ball Billiards:
 * - Leather tip cue strike (varies with power & off-center spin)
 * - Cast phenolic resin ball-to-ball clack (dual-modal resonance + stereo pan)
 * - Worsted rubber cushion thud
 * - Slate bounce clack (when jumped cue ball lands back on slate bed)
 * - Pocket drop rattle & leather/brass basket thump
 */

class BilliardsAudioManager {
  private ctx: AudioContext | null = null;
  private lastBallClackMs = 0;

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playCueStrike(powerNorm: number, offCenterNorm = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gainVal = Math.min(0.75, 0.14 + powerNorm * 0.56);

    // Crisp leather tip impact transient
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 320 + powerNorm * 240 + offCenterNorm * 180;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.048);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playBallCollision(relSpeed: number, panX = 0): void {
    const nowMs = performance.now();
    if (relSpeed < 0.08) return;
    if (nowMs - this.lastBallClackMs < 9 && relSpeed < 1.8) return;
    this.lastBallClackMs = nowMs;

    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.72, Math.pow(Math.min(relSpeed / 6.5, 1), 0.72) * 0.68);
    if (vol < 0.015) return;

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, panX / 1.3)), now);
      panner.connect(ctx.destination);
    }
    const out: AudioNode = panner ?? ctx.destination;

    // Phenolic resin primary & secondary modal frequencies (~2420 Hz & ~4360 Hz)
    const freqs = [2380 + Math.random() * 110, 4320 + Math.random() * 160];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.032);
      g.gain.setValueAtTime(vol * (idx === 0 ? 0.85 : 0.45), now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + (idx === 0 ? 0.038 : 0.022));
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.042);
    });
  }

  playCushionBounce(normalSpeed: number, panX = 0): void {
    if (normalSpeed < 0.12) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.46, Math.min(normalSpeed / 5.5, 1) * 0.42);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148 + Math.min(60, normalSpeed * 10), now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.075);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.082);

    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, panX / 1.3)), now);
      osc.connect(g);
      g.connect(p);
      p.connect(ctx.destination);
    } else {
      osc.connect(g);
      g.connect(ctx.destination);
    }
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playSlateBounce(impactVy: number): void {
    if (impactVy < 0.18) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.55, (impactVy / 3.0) * 0.48);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playPocketDrop(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Leather jaw graze + basket drop thump
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now + 0.03);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.19);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);

    // 2. Collector rail click
    const click = ctx.createOscillator();
    const cg = ctx.createGain();
    click.type = 'sine';
    click.frequency.setValueAtTime(1640, now + 0.16);
    click.frequency.exponentialRampToValueAtTime(980, now + 0.21);
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.setValueAtTime(0.18, now + 0.16);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    click.connect(cg);
    cg.connect(ctx.destination);
    click.start(now + 0.15);
    click.stop(now + 0.23);
  }

  playFoulTone(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(155, now + 0.26);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playVictoryFanfare(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.22, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.34);
    });
  }

  /** Polite opponent hand-clapping applause burst when the player pockets a ball! */
  playNpcApplause(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clapTimes = [0.04, 0.31, 0.58, 0.85, 1.12, 1.39];
    for (const dt of clapTimes) {
      const t0 = now + dt + (Math.random() - 0.5) * 0.018;
      const dur = 0.048;
      const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp(-i / (len * 0.24));
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1180 + Math.random() * 220, t0);
      bp.Q.setValueAtTime(1.8, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + dur + 0.005);
    }
  }
}

export const billiardsAudio = new BilliardsAudioManager();
