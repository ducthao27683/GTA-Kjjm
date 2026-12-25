import {
  FLOOR2_DECK_Y,
  FLOOR2_WALKABLE_RECTS,
  isPointOnFloor2Walkable
} from './verticalTransportState';

export type Floor2MountKind = 'none' | 'phoenix' | 'helicopter';
export type Floor2MountPhase =
  | 'parked'
  | 'mounting'
  | 'mounted'
  | 'starting'
  | 'flying'
  | 'landing'
  | 'returning';

export const PHOENIX_HOME = {
  // Default perch right behind the Floor 2 Glass Elevator on the spacious West deck
  x: -26.5,
  y: FLOOR2_DECK_Y,
  z: 0.0,
  rotY: Math.PI / 2,
  dismountX: -23.5,
  dismountZ: 1.8
} as const;

export const HELICOPTER_HOME = {
  // Positioned cleanly on the East Floor 2 deck, nose pointing outward toward the Escalator (-X)
  x: 42.6,
  y: FLOOR2_DECK_Y,
  z: 0.0,
  rotY: -Math.PI / 2,
  dismountX: 39.6,
  dismountZ: 2.2
} as const;

export interface Floor2FlightAndWeaponLiveState {
  activeMount: Floor2MountKind;
  mountPhase: Floor2MountPhase;
  mountProgress: number;
  mountStartX: number;
  mountStartY: number;
  mountStartZ: number;
  heliRotorRpm: number;
  heliStartupProgress: number;
  heliLightsOn: boolean;
  /** Exact local-space cockpit pilot seat offset computed from loaded MB_TrucThang.glb at 1x scale */
  heliSeatLocal: { x: number; y: number; z: number };
  nearbyMount: Floor2MountKind;
  canLandHere: boolean;
  pendingDismountPos: { x: number; y: number; z: number } | null;

  phoenix: {
    x: number;
    y: number;
    z: number;
    rotY: number;
    pitch: number;
    roll: number;
  };
  helicopter: {
    x: number;
    y: number;
    z: number;
    rotY: number;
    pitch: number;
    roll: number;
  };

  // AK-47 drop, pickup & shooting state
  ak47Dropped: boolean;
  ak47DropX: number;
  ak47DropY: number;
  ak47DropZ: number;
  ak47Nearby: boolean;
  ak47Equipped: boolean;
  ak47FireSeq: number;
  ak47LastFireMs: number;

  // Subscribers notified when UI-relevant buttons change
  uiVersion: number;
}

export const liveFloor2State: Floor2FlightAndWeaponLiveState = {
  activeMount: 'none',
  mountPhase: 'parked',
  mountProgress: 0,
  mountStartX: 0,
  mountStartY: FLOOR2_DECK_Y,
  mountStartZ: 0,
  heliRotorRpm: 0,
  heliStartupProgress: 0,
  heliLightsOn: false,
  heliSeatLocal: { x: 0, y: 1.85, z: 3.30 },
  nearbyMount: 'none',
  canLandHere: true,
  pendingDismountPos: null,

  phoenix: {
    x: PHOENIX_HOME.x,
    y: PHOENIX_HOME.y,
    z: PHOENIX_HOME.z,
    rotY: PHOENIX_HOME.rotY,
    pitch: 0,
    roll: 0
  },
  helicopter: {
    x: HELICOPTER_HOME.x,
    y: HELICOPTER_HOME.y,
    z: HELICOPTER_HOME.z,
    rotY: HELICOPTER_HOME.rotY,
    pitch: 0,
    roll: 0
  },

  ak47Dropped: false,
  ak47DropX: 36.2,
  ak47DropY: FLOOR2_DECK_Y + 0.14,
  ak47DropZ: 0.0,
  ak47Nearby: false,
  ak47Equipped: false,
  ak47FireSeq: 0,
  ak47LastFireMs: 0,

  uiVersion: 0
};

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeFloor2State(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyFloor2State(): void {
  liveFloor2State.uiVersion += 1;
  listeners.forEach((fn) => fn());
}

export function mountFloor2Ride(kind: 'phoenix' | 'helicopter'): void {
  liveFloor2State.activeMount = kind;
  liveFloor2State.mountPhase = 'mounting';
  liveFloor2State.mountProgress = 0;
  if (kind === 'helicopter') {
    // Sitting inside cockpit turns on instrument/nav lights, engine starts when Fly button is pressed!
    liveFloor2State.heliLightsOn = true;
    liveFloor2State.heliStartupProgress = 0;
  }
  notifyFloor2State();
}

/**
 * Multi-stage realistic helicopter turbine ignition SFX ("tiếng nổ máy trực thăng"):
 * 1) Electric starter relay click + turbine starter spool whine
 * 2) Deep combustion catch thump & warm low-end turbine roar
 */
export function playHelicopterEngineStartSfx(): void {
  try {
    const ctx = getSharedFloor2AudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Starter relay click
    const clickOsc = ctx.createOscillator();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(920, now);
    clickOsc.frequency.exponentialRampToValueAtTime(180, now + 0.035);
    const clickG = ctx.createGain();
    clickG.gain.setValueAtTime(0.14, now);
    clickG.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    clickOsc.connect(clickG).connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.045);

    // 2. Rising turbine spool whine (65 Hz -> 420 Hz over 1.6s)
    const whine = ctx.createOscillator();
    whine.type = 'sawtooth';
    whine.frequency.setValueAtTime(68, now + 0.04);
    whine.frequency.exponentialRampToValueAtTime(420, now + 1.65);
    const wFilt = ctx.createBiquadFilter();
    wFilt.type = 'bandpass';
    wFilt.frequency.setValueAtTime(320, now + 0.04);
    wFilt.frequency.exponentialRampToValueAtTime(1250, now + 1.65);
    wFilt.Q.setValueAtTime(2.2, now);
    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.005, now + 0.04);
    wGain.gain.linearRampToValueAtTime(0.15, now + 0.45);
    wGain.gain.linearRampToValueAtTime(0.11, now + 1.35);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
    whine.connect(wFilt).connect(wGain).connect(ctx.destination);
    whine.start(now + 0.04);
    whine.stop(now + 1.9);

    // 3. Deep turbine ignition combustion catch ("BÙM-ÙÙÙÙ!") at t = 0.35s
    const catchT = now + 0.35;
    const roarLen = Math.floor(ctx.sampleRate * 1.45);
    const roarBuf = ctx.createBuffer(1, roarLen, ctx.sampleRate);
    const rData = roarBuf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < roarLen; i++) {
      const u = i / roarLen;
      const env = Math.min(1, u / 0.12) * Math.pow(1 - u, 0.7);
      lp = lp * 0.88 + (Math.random() * 2 - 1) * 0.12;
      rData[i] = lp * env * 2.8;
    }
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = roarBuf;
    const roarFilt = ctx.createBiquadFilter();
    roarFilt.type = 'lowpass';
    roarFilt.frequency.setValueAtTime(280, catchT);
    roarFilt.frequency.exponentialRampToValueAtTime(520, catchT + 0.7);
    const roarG = ctx.createGain();
    roarG.gain.setValueAtTime(0.28, catchT);
    roarG.gain.exponentialRampToValueAtTime(0.001, catchT + 1.45);
    roarSrc.connect(roarFilt).connect(roarG).connect(ctx.destination);
    roarSrc.start(catchT);

    // 4. Low piston/combustion sub-thump
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(92, catchT);
    sub.frequency.exponentialRampToValueAtTime(46, catchT + 0.45);
    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0.24, catchT);
    subG.gain.exponentialRampToValueAtTime(0.001, catchT + 0.55);
    sub.connect(subG).connect(ctx.destination);
    sub.start(catchT);
    sub.stop(catchT + 0.58);
  } catch {
    // ignore autoplay errors
  }
}

/**
 * Continuous procedural helicopter rotor blade-slap ("phạch-phạch-phạch") & turbine hum loop
 * whose pulse speed & intensity dynamically scale with `rpm` (0..1)!
 */
let _heliAudioNodes: {
  noiseSrc: AudioBufferSourceNode;
  bladeLfo: OscillatorNode;
  bladeLfoGain: GainNode;
  bladeGain: GainNode;
  turbineOsc: OscillatorNode;
  turbineGain: GainNode;
  masterGain: GainNode;
  filter: BiquadFilterNode;
} | null = null;

export function setHelicopterRotorAudio(active: boolean, rpm: number): void {
  try {
    const ctx = getSharedFloor2AudioCtx();
    if (!ctx) return;
    const clampedRpm = Math.max(0, Math.min(1, rpm));

    if (!active || clampedRpm < 0.025) {
      if (_heliAudioNodes) {
        const nodes = _heliAudioNodes;
        _heliAudioNodes = null;
        const now = ctx.currentTime;
        nodes.masterGain.gain.setTargetAtTime(0.0001, now, 0.14);
        window.setTimeout(() => {
          try {
            nodes.noiseSrc.stop();
            nodes.bladeLfo.stop();
            nodes.turbineOsc.stop();
            nodes.masterGain.disconnect();
          } catch {
            // ignore
          }
        }, 420);
      }
      return;
    }

    const now = ctx.currentTime;
    if (!_heliAudioNodes) {
      // 2-second seamless looping warm pink noise for aerodynamic rotor blade whoosh
      const len = Math.floor(ctx.sampleRate * 2.0);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = last * 0.84 + (Math.random() * 2 - 1) * 0.16;
        d[i] = last * 2.4;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buf;
      noiseSrc.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(160, now);
      filter.Q.setValueAtTime(0.95, now);

      // Blade-slap amplitude modulation LFO ("phạch-phạch-phạch" speeding up with RPM!)
      const bladeGain = ctx.createGain();
      bladeGain.gain.setValueAtTime(0.55, now);

      const bladeLfo = ctx.createOscillator();
      bladeLfo.type = 'sine';
      bladeLfo.frequency.setValueAtTime(3.0, now);
      const bladeLfoGain = ctx.createGain();
      bladeLfoGain.gain.setValueAtTime(0.45, now);
      bladeLfo.connect(bladeLfoGain).connect(bladeGain.gain);

      // Turbine continuous whine/hum undertone
      const turbineOsc = ctx.createOscillator();
      turbineOsc.type = 'sawtooth';
      turbineOsc.frequency.setValueAtTime(110, now);
      const tFilt = ctx.createBiquadFilter();
      tFilt.type = 'lowpass';
      tFilt.frequency.setValueAtTime(360, now);
      const turbineGain = ctx.createGain();
      turbineGain.gain.setValueAtTime(0.06, now);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, now);

      noiseSrc.connect(filter).connect(bladeGain).connect(masterGain);
      turbineOsc.connect(tFilt).connect(turbineGain).connect(masterGain);
      masterGain.connect(ctx.destination);

      noiseSrc.start(now);
      bladeLfo.start(now);
      turbineOsc.start(now);

      _heliAudioNodes = {
        noiseSrc,
        bladeLfo,
        bladeLfoGain,
        bladeGain,
        turbineOsc,
        turbineGain,
        masterGain,
        filter
      };
    }

    const n = _heliAudioNodes;
    // Rotor chop speed ramps from 2.2 Hz (slow startup) -> 13.5 Hz (full hover/flight)
    const chopHz = 2.2 + clampedRpm * 11.3;
    n.bladeLfo.frequency.setTargetAtTime(chopHz, now, 0.08);
    n.filter.frequency.setTargetAtTime(125 + clampedRpm * 145, now, 0.08);
    n.turbineOsc.frequency.setTargetAtTime(85 + clampedRpm * 135, now, 0.08);
    n.turbineGain.gain.setTargetAtTime(0.03 + clampedRpm * 0.055, now, 0.1);
    n.masterGain.gain.setTargetAtTime(0.04 + clampedRpm * 0.22, now, 0.1);
  } catch {
    // ignore
  }
}

/**
 * Shared deterministic vertical hover/bobbing offset for the Phoenix so both
 * `Floor2SkyAndGuards` and `PlayerCharacter` move in 100% locked unison (zero phase lag!).
 */
export function computePhoenixBobY(
  t: number,
  activeMount: Floor2MountKind,
  mountPhase: Floor2MountPhase,
  y: number
): number {
  if (activeMount === 'phoenix' && mountPhase === 'flying') {
    return Math.sin(t * 4.2) * 0.045;
  }
  if (activeMount === 'phoenix' && mountPhase === 'landing') {
    const altRatio = Math.max(0, Math.min(1, (y - FLOOR2_DECK_Y) / 1.6));
    return Math.sin(t * 4.2) * 0.045 * altRatio;
  }
  return Math.sin(t * 1.8) * 0.018;
}

/**
 * Resolves 3D obstacle collision for the flying Phoenix on Floor 2 so it smoothly slides
 * around solid structures (Glass Elevator Shaft, Helicopter, Guards, Escalator canopy, Outer Walls)
 * and NEVER clips or flies through them!
 */
export function resolvePhoenixFlightCollision(x: number, y: number, z: number): [number, number] {
  let rx = Math.max(-58.5, Math.min(58.5, x));
  let rz = Math.max(-58.5, Math.min(58.5, z));

  const pushOutAABB = (minX: number, maxX: number, minZ: number, maxZ: number, pad: number) => {
    const cx = Math.max(minX, Math.min(rx, maxX));
    const cz = Math.max(minZ, Math.min(rz, maxZ));
    const dx = rx - cx;
    const dz = rz - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < pad * pad) {
      if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = pad - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      } else {
        // Inside AABB: push out along nearest edge
        const toLeft = rx - minX;
        const toRight = maxX - rx;
        const toTop = rz - minZ;
        const toBottom = maxZ - rz;
        const m = Math.min(toLeft, toRight, toTop, toBottom);
        if (m === toLeft) rx = minX - pad;
        else if (m === toRight) rx = maxX + pad;
        else if (m === toTop) rz = minZ - pad;
        else rz = maxZ + pad;
      }
    }
  };

  const pushOutCircle = (cx: number, cz: number, minDist: number) => {
    const dx = rx - cx;
    const dz = rz - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDist * minDist) {
      if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = minDist - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      } else {
        rx += minDist;
      }
    }
  };

  // 1. Twin Glass Elevator Shaft (full building height — solid at ALL flight altitudes!)
  pushOutAABB(-20.95, -16.05, -2.65, 2.65, 1.95);

  // 2. Parked Helicopter (solid when flying below rotor top)
  if (y < FLOOR2_DECK_Y + 2.8) {
    pushOutCircle(liveFloor2State.helicopter.x, liveFloor2State.helicopter.z, 2.55);
  }

  // 3. Two Floor 2 Soldier Guards (solid at low flight altitude)
  if (y < FLOOR2_DECK_Y + 2.4) {
    pushOutCircle(35.4, -2.6, 1.65);
    pushOutCircle(35.4, 2.6, 1.65);
  }

  // 4. Escalator balustrade / canopy at low altitude
  if (y < FLOOR2_DECK_Y + 1.85) {
    pushOutAABB(18.8, 30.8, -2.6, 2.6, 1.55);
  }

  // Re-clamp inside outer mall walls
  rx = Math.max(-58.5, Math.min(58.5, rx));
  rz = Math.max(-58.5, Math.min(58.5, rz));
  return [rx, rz];
}

/**
 * Checks whether (x, z) sits over a wide, clear, unobstructed Floor 2 deck area
 * (away from atrium void edges, balustrades, elevator shaft, escalator opening, helicopter & guards).
 */
export function canPhoenixLandAt(x: number, z: number): boolean {
  const margin = 1.15;
  let onOpenDeck = false;
  for (let i = 0; i < FLOOR2_WALKABLE_RECTS.length; i++) {
    const r = FLOOR2_WALKABLE_RECTS[i];
    if (
      x >= r.minX + margin &&
      x <= r.maxX - margin &&
      z >= r.minZ + margin &&
      z <= r.maxZ - margin
    ) {
      onOpenDeck = true;
      break;
    }
  }
  if (!onOpenDeck) return false;
  // Clear of West Glass Elevator shaft
  if (Math.hypot(x - -18.5, z) < 3.45) return false;
  // Clear of East Escalator opening & top track
  if (x >= 18.0 && x <= 32.2 && z >= -3.6 && z <= 3.6) return false;
  // Clear of Helicopter pad / hull
  if (Math.hypot(x - liveFloor2State.helicopter.x, z - liveFloor2State.helicopter.z) < 4.2) {
    return false;
  }
  // Clear of the 2 Floor 2 soldier guards
  if (Math.hypot(x - 35.4, z - -2.6) < 2.0 || Math.hypot(x - 35.4, z - 2.6) < 2.0) {
    return false;
  }
  return true;
}

/**
 * Finds a clean, unobstructed Floor 2 standing spot right beside the Phoenix when dismounting.
 */
export function findSafePhoenixDismountPos(x: number, z: number, rotY: number): [number, number] {
  const rightX = Math.cos(rotY);
  const rightZ = -Math.sin(rotY);
  const fwdX = Math.sin(rotY);
  const fwdZ = Math.cos(rotY);
  const candidates: Array<[number, number]> = [
    [x + rightX * 2.1, z + rightZ * 2.1],
    [x - rightX * 2.1, z - rightZ * 2.1],
    [x - fwdX * 2.2, z - fwdZ * 2.2],
    [x + fwdX * 2.2, z + fwdZ * 2.2],
    [x + rightX * 1.45, z + rightZ * 1.45],
    [x - rightX * 1.45, z - rightZ * 1.45],
    [x, z]
  ];
  for (const [cx, cz] of candidates) {
    if (
      isPointOnFloor2Walkable(cx, cz, false) &&
      Math.hypot(cx - -18.5, cz) > 2.95 &&
      Math.hypot(cx - liveFloor2State.helicopter.x, cz - liveFloor2State.helicopter.z) > 3.2
    ) {
      return [cx, cz];
    }
  }
  return [x, z];
}

/**
 * Resolves 3D obstacle collision for the flying Helicopter on Floor 2 so it smoothly slides
 * around solid structures (Glass Elevator Shaft, Phoenix, Guards, Escalator canopy, Outer Walls)
 * and NEVER clips into them!
 */
export function resolveHelicopterFlightCollision(x: number, y: number, z: number): [number, number] {
  let rx = Math.max(-55.5, Math.min(55.5, x));
  let rz = Math.max(-55.5, Math.min(55.5, z));

  const pushOutAABB = (minX: number, maxX: number, minZ: number, maxZ: number, pad: number) => {
    const cx = Math.max(minX, Math.min(rx, maxX));
    const cz = Math.max(minZ, Math.min(rz, maxZ));
    const dx = rx - cx;
    const dz = rz - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < pad * pad) {
      if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = pad - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      } else {
        rx = maxX + pad;
      }
    }
  };

  const pushOutCircle = (cx: number, cz: number, minDist: number) => {
    const dx = rx - cx;
    const dz = rz - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDist * minDist) {
      if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = minDist - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      } else {
        rx += minDist;
      }
    }
  };

  // 1. Twin Glass Elevator Shaft (solid at all altitudes)
  pushOutAABB(-20.95, -16.05, -2.65, 2.65, 3.6);
  // 2. Perched Phoenix
  if (y < FLOOR2_DECK_Y + 3.2) {
    pushOutCircle(liveFloor2State.phoenix.x, liveFloor2State.phoenix.z, 4.4);
  }
  // 3. Two Floor 2 Soldier Guards
  if (y < FLOOR2_DECK_Y + 2.6) {
    pushOutCircle(35.2, -3.4, 2.8);
    pushOutCircle(35.2, 3.4, 2.8);
  }
  // 4. Escalator balustrade at low altitude
  if (y < FLOOR2_DECK_Y + 2.2) {
    pushOutAABB(18.8, 30.8, -2.6, 2.6, 2.8);
  }

  rx = Math.max(-55.5, Math.min(55.5, rx));
  rz = Math.max(-55.5, Math.min(55.5, rz));
  return [rx, rz];
}

/**
 * Checks whether (x, z) sits over a wide, clear, unobstructed Floor 2 deck area
 * suitable for safely landing the 2x Helicopter anywhere on Floor 2 without colliding with obstacles.
 */
export function canHelicopterLandAt(x: number, z: number): boolean {
  const margin = 1.55;
  let onOpenDeck = false;
  for (let i = 0; i < FLOOR2_WALKABLE_RECTS.length; i++) {
    const r = FLOOR2_WALKABLE_RECTS[i];
    if (
      x >= r.minX + margin &&
      x <= r.maxX - margin &&
      z >= r.minZ + margin &&
      z <= r.maxZ - margin
    ) {
      onOpenDeck = true;
      break;
    }
  }
  if (!onOpenDeck) return false;
  // Clear of West Glass Elevator shaft
  if (Math.hypot(x - -18.5, z) < 3.8) return false;
  // Clear of East Escalator opening & top track
  if (x >= 18.0 && x <= 32.0 && z >= -3.6 && z <= 3.6) return false;
  // Clear of perched Phoenix
  if (Math.hypot(x - liveFloor2State.phoenix.x, z - liveFloor2State.phoenix.z) < 3.4) {
    return false;
  }
  // Clear of the 2 Floor 2 soldier guards
  if (Math.hypot(x - 35.2, z - -3.4) < 2.4 || Math.hypot(x - 35.2, z - 3.4) < 2.4) {
    return false;
  }
  return true;
}

/**
 * Finds a clean, unobstructed Floor 2 standing spot right beside the Helicopter cockpit door when dismounting.
 */
export function findSafeHelicopterDismountPos(x: number, z: number, rotY: number): [number, number] {
  const rightX = Math.cos(rotY);
  const rightZ = -Math.sin(rotY);
  const fwdX = Math.sin(rotY);
  const fwdZ = Math.cos(rotY);
  const candidates: Array<[number, number]> = [
    [x + rightX * 2.35, z + rightZ * 2.35],
    [x - rightX * 2.35, z - rightZ * 2.35],
    [x + fwdX * 3.1, z + fwdZ * 3.1],
    [x + rightX * 1.9, z + rightZ * 1.9],
    [x - rightX * 1.9, z - rightZ * 1.9],
    [x, z]
  ];
  for (const [cx, cz] of candidates) {
    if (
      isPointOnFloor2Walkable(cx, cz, false) &&
      Math.hypot(cx - -18.5, cz) > 3.2
    ) {
      return [cx, cz];
    }
  }
  return [x, z];
}

export function startFloor2Flight(): void {
  if (liveFloor2State.activeMount === 'none') return;
  if (liveFloor2State.activeMount === 'helicopter') {
    // Realistic multi-stage helicopter startup: ignite turbine -> spool up rotors -> lift off smoothly!
    liveFloor2State.mountPhase = 'starting';
    liveFloor2State.heliStartupProgress = 0;
    liveFloor2State.heliLightsOn = true;
    playHelicopterEngineStartSfx();
    notifyFloor2State();
    return;
  }
  liveFloor2State.mountPhase = 'flying';
  liveFloor2State.canLandHere = canPhoenixLandAt(liveFloor2State.phoenix.x, liveFloor2State.phoenix.z);
  notifyFloor2State();
}

export function requestFloor2Dismount(): void {
  if (liveFloor2State.activeMount === 'none') return;
  if (liveFloor2State.activeMount === 'phoenix') {
    if (liveFloor2State.mountPhase === 'mounted' || liveFloor2State.mountPhase === 'mounting') {
      const [dx, dz] = findSafePhoenixDismountPos(
        liveFloor2State.phoenix.x,
        liveFloor2State.phoenix.z,
        liveFloor2State.phoenix.rotY
      );
      liveFloor2State.pendingDismountPos = { x: dx, y: FLOOR2_DECK_Y, z: dz };
      liveFloor2State.activeMount = 'none';
      liveFloor2State.mountPhase = 'parked';
      notifyFloor2State();
    } else if (
      liveFloor2State.mountPhase === 'flying' &&
      canPhoenixLandAt(liveFloor2State.phoenix.x, liveFloor2State.phoenix.z)
    ) {
      // Land straight down right at the current clear Floor 2 spot (no auto-return home!)
      liveFloor2State.mountPhase = 'landing';
      notifyFloor2State();
    }
    return;
  }

  // Helicopter: step out immediately if parked/mounted, OR land straight down anywhere clear on Floor 2!
  if (
    liveFloor2State.mountPhase === 'mounted' ||
    liveFloor2State.mountPhase === 'mounting' ||
    liveFloor2State.mountPhase === 'starting'
  ) {
    const [dx, dz] = findSafeHelicopterDismountPos(
      liveFloor2State.helicopter.x,
      liveFloor2State.helicopter.z,
      liveFloor2State.helicopter.rotY
    );
    liveFloor2State.pendingDismountPos = { x: dx, y: FLOOR2_DECK_Y, z: dz };
    liveFloor2State.activeMount = 'none';
    liveFloor2State.mountPhase = 'parked';
    liveFloor2State.heliLightsOn = false;
    liveFloor2State.heliStartupProgress = 0;
    setHelicopterRotorAudio(false, 0);
    notifyFloor2State();
  } else if (
    liveFloor2State.mountPhase === 'flying' &&
    canHelicopterLandAt(liveFloor2State.helicopter.x, liveFloor2State.helicopter.z)
  ) {
    liveFloor2State.mountPhase = 'landing';
    notifyFloor2State();
  }
}

export function dropAk47At(x: number, y: number, z: number): void {
  if (liveFloor2State.ak47Equipped || liveFloor2State.ak47Dropped) return;
  liveFloor2State.ak47Dropped = true;
  liveFloor2State.ak47DropX = x;
  liveFloor2State.ak47DropY = y + 0.14;
  liveFloor2State.ak47DropZ = z;
  notifyFloor2State();
}

export function pickupAk47(): void {
  if (!liveFloor2State.ak47Dropped) return;
  liveFloor2State.ak47Dropped = false;
  liveFloor2State.ak47Nearby = false;
  liveFloor2State.ak47Equipped = true;
  notifyFloor2State();
}

export function toggleHolsterAk47(): void {
  liveFloor2State.ak47Equipped = false;
  notifyFloor2State();
}

export function fireAk47Shot(): void {
  if (!liveFloor2State.ak47Equipped) return;
  const now = performance.now();
  if (now - liveFloor2State.ak47LastFireMs < 110) return;
  liveFloor2State.ak47LastFireMs = now;
  liveFloor2State.ak47FireSeq += 1;
  notifyFloor2State();
}

/**
 * Synthesizes a punchy realistic AK-47 rifle shot via Web Audio API (zero external audio files needed!).
 */
let _akAudioCtx: AudioContext | null = null;
export function playAk47GunshotSfx(): void {
  try {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!_akAudioCtx) _akAudioCtx = new AudioCtor();
    if (_akAudioCtx.state === 'suspended') {
      void _akAudioCtx.resume();
    }
    const ctx = _akAudioCtx;
    const now = ctx.currentTime;

    // 1. Crack noise burst
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.028));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.Q.setValueAtTime(0.8, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);

    // 2. Low punch thump
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.36, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(og).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  } catch {
    // Ignore autoplay restrictions
  }
}

function getSharedFloor2AudioCtx(): AudioContext | null {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!_akAudioCtx) _akAudioCtx = new AudioCtor();
    if (_akAudioCtx.state === 'suspended') {
      void _akAudioCtx.resume();
    }
    return _akAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Rich, layered Phoenix wing-flap whoosh SFX (deep air displacement + soft feather sweep).
 */
export function playPhoenixWingFlapSfx(intensity = 1.0): void {
  try {
    const ctx = getSharedFloor2AudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.42;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      // Smooth bell-shaped aerodynamic downstroke envelope
      const env = Math.sin(u * Math.PI) * Math.pow(1 - u, 0.45);
      // Warm pink-ish filtered noise
      const white = Math.random() * 2 - 1;
      last = last * 0.86 + white * 0.14;
      data[i] = last * env * 2.2;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(92, now + dur);
    filter.Q.setValueAtTime(1.15, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26 * intensity, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);

    // Subtle deep air-thump body on strong downstroke
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(76, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.24);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.14 * intensity, now + 0.05);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(og).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  } catch {
    // Ignore autoplay restrictions
  }
}

/**
 * Ethereal soaring Phoenix cry with multi-tap echoing atrium reverb ("tiếng phượng hoàng hú kêu dài vọng").
 */
export function playPhoenixCrySfx(): void {
  try {
    const ctx = getSharedFloor2AudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 2.15;

    // Master output + echoing feedback delay for grand hall resonance
    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(0.16, now);
    dryGain.connect(ctx.destination);

    const delay = ctx.createDelay(1.2);
    delay.delayTime.setValueAtTime(0.34, now);
    const fbGain = ctx.createGain();
    fbGain.gain.setValueAtTime(0.46, now);
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(1650, now);
    delay.connect(echoFilter).connect(fbGain).connect(delay);
    echoFilter.connect(ctx.destination);

    // Expressive vibrato LFO
    const vib = ctx.createOscillator();
    vib.frequency.setValueAtTime(6.2, now);
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(22, now);
    vib.connect(vibGain);

    // Dual harmonic voices (fundamental + soaring 5th/octave shimmer)
    const freqs: Array<[number, number, number, number, OscillatorType, number]> = [
      [580, 1240, 960, 640, 'triangle', 0.62],
      [870, 1860, 1440, 960, 'sine', 0.34]
    ];

    for (const [f0, fPeak, fMid, fEnd, type, vol] of freqs) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(fPeak, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(fMid, now + 1.15);
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
      vibGain.connect(osc.frequency);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.Q.setValueAtTime(1.6, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0008, now);
      env.gain.linearRampToValueAtTime(vol, now + 0.22);
      env.gain.setValueAtTime(vol * 0.82, now + 0.95);
      env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      osc.connect(bp).connect(env);
      env.connect(dryGain);
      env.connect(delay);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }

    vib.start(now);
    vib.stop(now + dur + 0.05);
  } catch {
    // Ignore autoplay restrictions
  }
}
