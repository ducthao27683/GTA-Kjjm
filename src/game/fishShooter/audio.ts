import type { AmmoWeaponId, FishTier, SeatIndex } from './types';

interface ParsedMidiNote {
  startSec: number;
  durSec: number;
  freqHz: number;
  velocity: number; // 0..1
  program: number;
}

const MIDI_DIR = '/textures/gameshop/Fishing/audio';

const MIDI_ASSET_KEYS = [
  'shot_normal',
  'shot_mortar',
  'shot_laser',
  'shot_grenade',
  'shot_missile',
  'hit_normal',
  'hit_mortar',
  'hit_laser',
  'hit_grenade',
  'hit_missile',
  'explode_small',
  'explode_medium',
  'explode_large',
  'explode_boss',
  'coin_drop_scatter',
  'coin_flow_account',
  'fanfare_special_fish',
  'fanfare_boss_jackpot'
] as const;

type MidiKey = (typeof MIDI_ASSET_KEYS)[number];

/**
 * Lightweight Standard MIDI File (SMF Format 0/1 `.mid`) binary parser.
 * Parses variable-length delta ticks, tempo meta-events, Program Change, and NoteOn/NoteOff events.
 */
function parseSmfMidiBuffer(buf: ArrayBuffer): ParsedMidiNote[] {
  const bytes = new Uint8Array(buf);
  if (bytes.length < 22) return [];
  if (
    bytes[0] !== 0x4d ||
    bytes[1] !== 0x54 ||
    bytes[2] !== 0x68 ||
    bytes[3] !== 0x64
  ) {
    return [];
  }

  const tpqn = ((bytes[12] << 8) | bytes[13]) || 480;
  let pos = 8 + ((bytes[4] << 24) | (bytes[5] << 16) | (bytes[6] << 8) | bytes[7]);

  const notes: ParsedMidiNote[] = [];

  while (pos + 8 <= bytes.length) {
    const isMTrk =
      bytes[pos] === 0x4d &&
      bytes[pos + 1] === 0x54 &&
      bytes[pos + 2] === 0x72 &&
      bytes[pos + 3] === 0x6b;
    const trkLen =
      (bytes[pos + 4] << 24) |
      (bytes[pos + 5] << 16) |
      (bytes[pos + 6] << 8) |
      bytes[pos + 7];
    pos += 8;
    const trkEnd = Math.min(bytes.length, pos + trkLen);
    if (!isMTrk) {
      pos = trkEnd;
      continue;
    }

    let curSec = 0;
    let usPerQuarter = 500000; // 120 BPM default
    let runningStatus = 0;
    let curProgram = 0;
    const activeNotes = new Map<number, { startSec: number; vel: number; prog: number }>();

    const readVarLen = (): number => {
      let v = 0;
      for (let i = 0; i < 4 && pos < trkEnd; i++) {
        const b = bytes[pos++];
        v = (v << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) break;
      }
      return v;
    };

    while (pos < trkEnd) {
      const deltaTicks = readVarLen();
      curSec += (deltaTicks / tpqn) * (usPerQuarter / 1_000_000);
      if (pos >= trkEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) runningStatus = status;
      }

      const hi = status & 0xf0;
      if (hi === 0x90 || hi === 0x80) {
        const pitch = bytes[pos++] & 0x7f;
        const vel = bytes[pos++] & 0x7f;
        const key = ((status & 0x0f) << 8) | pitch;
        if (hi === 0x90 && vel > 0) {
          activeNotes.set(key, { startSec: curSec, vel: vel / 127, prog: curProgram });
        } else {
          const started = activeNotes.get(key);
          if (started) {
            activeNotes.delete(key);
            const freqHz = 440 * Math.pow(2, (pitch - 69) / 12);
            notes.push({
              startSec: started.startSec,
              durSec: Math.max(0.03, curSec - started.startSec),
              freqHz,
              velocity: started.vel,
              program: started.prog
            });
          }
        }
      } else if (hi === 0xc0 || hi === 0xd0) {
        const val = bytes[pos++] & 0x7f;
        if (hi === 0xc0) curProgram = val;
      } else if (hi === 0xa0 || hi === 0xb0 || hi === 0xe0) {
        pos += 2;
      } else if (status === 0xff) {
        const metaType = bytes[pos++];
        const len = readVarLen();
        if (metaType === 0x51 && len === 3 && pos + 3 <= trkEnd) {
          usPerQuarter = (bytes[pos] << 16) | (bytes[pos + 1] << 8) | bytes[pos + 2];
        }
        pos += len;
      } else if (status === 0xf0 || status === 0xf7) {
        const len = readVarLen();
        pos += len;
      }
    }
  }

  return notes;
}

const midiCache = new Map<MidiKey, ParsedMidiNote[]>();
let midiPreloadStarted = false;

function preloadAllFishingMidis(): void {
  if (midiPreloadStarted || typeof window === 'undefined') return;
  midiPreloadStarted = true;
  for (const key of MIDI_ASSET_KEYS) {
    fetch(`${MIDI_DIR}/${key}.mid`)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => {
        if (buf) {
          const parsed = parseSmfMidiBuffer(buf);
          if (parsed.length > 0) {
            midiCache.set(key, parsed);
          }
        }
      })
      .catch(() => {
        // Fallback synthesizer covers offline edge cases
      });
  }
}

/**
 * Polyphonic MIDI + Web Audio API spatial arcade sound engine:
 * - Loads & plays the 18 real `.mid` files in `/textures/gameshop/Fishing/audio/*.mid`
 * - 5 distinct gun-fire sounds (Normal, Mortar, Laser, Grenade, Missile)
 * - 5 distinct target-impact sounds
 * - 4 distinct fish-size explosion sounds (Small, Medium, Large, Boss)
 * - 2-stage enticing metallic gold coin drop & rapid coin-flow-into-account chimes
 * - Instrumental celebratory jackpot fanfares for Big/Special & Boss fish (strictly zero voice!)
 */
export class FishShooterAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  constructor() {
    preloadAllFishingMidis();
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    preloadAllFishingMidis();
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private connectPanned(ctx: AudioContext, node: AudioNode, pan: number): void {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      node.connect(panner);
      panner.connect(ctx.destination);
    } else {
      node.connect(ctx.destination);
    }
  }

  private playMidiTrack(
    key: MidiKey,
    pan = 0,
    gainScale = 1.0,
    delayOffsetSec = 0,
    metallicShimmer = false
  ): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const track = midiCache.get(key);
    if (!track || track.length === 0) return false;

    const baseNow = ctx.currentTime + delayOffsetSec;
    for (const n of track) {
      const t0 = baseNow + n.startSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      // Map GM Program number to expressive arcade synth waveform
      if (n.program === 9 || n.program === 11 || n.program === 12 || n.program === 98) {
        osc.type = 'sine'; // Glockenspiel / Celesta / Vibraphone / Crystal coin chimes
      } else if (n.program === 61 || n.program === 55 || n.program === 81) {
        osc.type = 'sawtooth'; // Brass Fanfare / Orchestra Hit / Sci-Fi Laser Lead
      } else if (n.program === 47 || n.program === 116) {
        osc.type = 'triangle'; // Timpani / Taiko Drum
      } else {
        osc.type = 'square';
      }

      osc.frequency.setValueAtTime(n.freqHz, t0);
      const peakGain = Math.min(0.22, 0.13 * n.velocity * gainScale);
      const releaseDur = metallicShimmer ? Math.max(n.durSec, 0.16) : n.durSec + 0.04;

      gain.gain.setValueAtTime(0.0008, t0);
      gain.gain.linearRampToValueAtTime(Math.max(0.002, peakGain), t0 + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + releaseDur);

      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(t0);
      osc.stop(t0 + releaseDur + 0.015);

      // Add high metallic overtone bell harmonic for coin chimes!
      if (metallicShimmer) {
        const harm = ctx.createOscillator();
        const hGain = ctx.createGain();
        harm.type = 'triangle';
        harm.frequency.setValueAtTime(n.freqHz * 2.756, t0);
        hGain.gain.setValueAtTime(peakGain * 0.42, t0);
        hGain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.09);
        harm.connect(hGain);
        this.connectPanned(ctx, hGain, pan);
        harm.start(t0);
        harm.stop(t0 + 0.10);
      }
    }
    return true;
  }

  /**
   * 1. Distinct Gun Fire Audio for each of the 5 ammo types (quiet & soft for NPC tablemates!).
   */
  public playWeaponFire(weaponId: AmmoWeaponId, seatIndex: SeatIndex = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const isHuman = seatIndex === 0;
    const pan = seatIndex === 0 ? -0.45 : seatIndex === 1 ? 0.62 : seatIndex === 2 ? -0.70 : 0.70;
    const vol = isHuman ? 1.0 : 0.14; // NPC shots are soft & unobtrusive!

    const keyMap: Record<AmmoWeaponId, MidiKey> = {
      normal: 'shot_normal',
      mortar: 'shot_mortar',
      laser: 'shot_laser',
      grenade: 'shot_grenade',
      missile: 'shot_missile'
    };
    this.playMidiTrack(keyMap[weaponId], pan, vol * 0.85);

    // Layer crisp physical muzzle transient
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (weaponId === 'normal') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(170, now + 0.055);
      gain.gain.setValueAtTime(0.075 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (weaponId === 'laser') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1550, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.21);
      gain.gain.setValueAtTime(0.085 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      const thumpStart = weaponId === 'missile' ? 210 : weaponId === 'grenade' ? 260 : 310;
      const dur = weaponId === 'missile' ? 0.22 : 0.14;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(thumpStart, now);
      osc.frequency.exponentialRampToValueAtTime(46, now + dur);
      gain.gain.setValueAtTime(0.12 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.02);
      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }
  }

  /**
   * 2. Distinct Target Hit / Impact Audio for each of the 5 ammo types!
   */
  public playWeaponImpact(weaponId: AmmoWeaponId, pan = 0, isHuman = true): void {
    const vol = isHuman ? 0.9 : 0.14;
    const keyMap: Record<AmmoWeaponId, MidiKey> = {
      normal: 'hit_normal',
      mortar: 'hit_mortar',
      laser: 'hit_laser',
      grenade: 'hit_grenade',
      missile: 'hit_missile'
    };
    if (!this.playMidiTrack(keyMap[weaponId], pan, vol)) {
      this.playHitFlashPing(pan, vol);
    }
  }

  public playHitFlashPing(pan = 0, vol = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(820, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.055);
    gain.gain.setValueAtTime(0.05 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    this.connectPanned(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /**
   * 3. Distinct Explosion Audio by Fish Size (Small, Medium, Large, Giant/Bomb/Boss)!
   */
  public playFishExplosionByTier(tier: FishTier, pan = 0, isHuman = true): void {
    const vol = isHuman ? 1.0 : 0.16;
    const midiKey: MidiKey =
      tier === 'boss'
        ? 'explode_boss'
        : tier === 'large' || tier === 'giant' || tier === 'bomb'
          ? 'explode_large'
          : tier === 'medium'
            ? 'explode_medium'
            : 'explode_small';
    this.playMidiTrack(midiKey, pan, vol);

    const mag =
      tier === 'boss'
        ? 2.8
        : tier === 'giant' || tier === 'bomb'
          ? 2.0
          : tier === 'large'
            ? 1.4
            : tier === 'medium'
              ? 0.85
              : 0.42;
    this.playScaledExplosion(mag, pan, vol);
  }

  /**
   * 4. Enticing 2-Stage Metallic Gold Coin Audio:
   *    - Stage 1 (0.00s): Coins burst out & clink/bounce onto the table (`coin_drop_scatter.mid`)
   *    - Stage 2 (0.48s): Rapid shimmering coin cascade flowing into the account (`coin_flow_account.mid`)
   */
  public playEnticingCoinDropAndFlow(totalReward: number, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const intensity = Math.min(1.35, 0.75 + Math.log10(1 + totalReward) * 0.22);

    const playedDrop = this.playMidiTrack('coin_drop_scatter', pan, intensity, 0, true);
    const playedFlow = this.playMidiTrack('coin_flow_account', -0.35, intensity, 0.48, true);

    if (!playedDrop || !playedFlow) {
      this.playCoinCascade(Math.min(10, 3 + Math.floor(Math.sqrt(totalReward) * 0.4)), pan);
    }
  }

  public playCoinCascade(count = 4, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const clamped = Math.min(12, Math.max(1, count));
    for (let i = 0; i < clamped; i++) {
      const now = ctx.currentTime + i * 0.036;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = 1380 + (i % 7) * 175;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.setValueAtTime(base * 1.2599, now + 0.026);
      gain.gain.setValueAtTime(0.088, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(now);
      osc.stop(now + 0.16);
    }
  }

  /**
   * 5. Impressive Non-Vocal Celebratory Instrumental Fanfare for Big / Special / Boss Fish!
   */
  public playCelebrationFanfare(isBoss: boolean): void {
    const key: MidiKey = isBoss ? 'fanfare_boss_jackpot' : 'fanfare_special_fish';
    if (!this.playMidiTrack(key, 0, isBoss ? 1.2 : 0.95, 0.06, true)) {
      this.playBossFanfare();
    }
  }

  public playScaledExplosion(magnitude = 1.0, pan = 0, volScale = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = Math.min(0.72, 0.16 + magnitude * 0.14);
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * (0.07 + magnitude * 0.04)));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480 + magnitude * 190, now);
    filter.frequency.exponentialRampToValueAtTime(48, now + dur * 0.92);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.36, (0.11 + magnitude * 0.08) * volScale), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    this.connectPanned(ctx, gain, pan);
    noise.start(now);
  }

  public playBombExplosion(): void {
    this.playScaledExplosion(2.4, 0, 1.0);
  }

  public playBossFanfare(): void {
    if (this.playMidiTrack('fanfare_boss_jackpot', 0, 1.15, 0, true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
