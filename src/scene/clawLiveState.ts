import type { WonPlushieItem } from './gameCenterState';

export type ClawPhase =
  | 'idle'
  | 'aiming'
  | 'dropping'
  | 'grabbing'
  | 'lifting'
  | 'carrying'
  | 'releasing'
  | 'falling'
  | 'dropped_in_tray';

export interface PlushieSpeciesMeta {
  speciesId: string;
  meshName: string;
  name: string;
  emoji: string;
  color: string;
  /** Physical mass of the plushie (kg) for gravity, torque & centrifugal force math */
  massKg: number;
  /** Effective 3D body radius (m) for 3-prong contact surface overlap */
  bodyRadiusM: number;
  /** Static fabric friction coefficient against silicone-tipped steel prongs */
  surfaceFriction: number;
}

export const PLUSHIE_SPECIES: readonly PlushieSpeciesMeta[] = [
  {
    speciesId: 'pig',
    meshName: 'Plush_Pig',
    name: 'Heo Hồng Dâu Tây',
    emoji: '🐷',
    color: '#ec4899',
    massKg: 0.20,
    bodyRadiusM: 0.088,
    surfaceFriction: 0.52
  },
  {
    speciesId: 'bunny',
    meshName: 'Plush_Bunny',
    name: 'Thỏ Cam Váy Xanh',
    emoji: '🐰',
    color: '#f97316',
    massKg: 0.21,
    bodyRadiusM: 0.092,
    surfaceFriction: 0.50
  },
  {
    speciesId: 'elephant',
    meshName: 'Plush_Elephant',
    name: 'Voi Xanh Chuông Vàng',
    emoji: '🐘',
    color: '#1d4ed8',
    massKg: 0.24,
    bodyRadiusM: 0.094,
    surfaceFriction: 0.49
  },
  {
    speciesId: 'bear',
    meshName: 'Plush_Bear',
    name: 'Gấu Nâu Áo Len',
    emoji: '🧸',
    color: '#92400e',
    massKg: 0.23,
    bodyRadiusM: 0.090,
    surfaceFriction: 0.56
  },
  {
    speciesId: 'duck',
    meshName: 'Plush_Duck',
    name: 'Vịt Vàng Mũ Nắng',
    emoji: '🐥',
    color: '#eab308',
    massKg: 0.19,
    bodyRadiusM: 0.088,
    surfaceFriction: 0.51
  },
  {
    speciesId: 'dino',
    meshName: 'Plush_Dino',
    name: 'Khủng Long Xanh Ngọc',
    emoji: '🦕',
    color: '#16a34a',
    massKg: 0.22,
    bodyRadiusM: 0.091,
    surfaceFriction: 0.53
  },
  {
    speciesId: 'penguin',
    meshName: 'Plush_Penguin',
    name: 'Gấu Trúc Dâu Đỏ',
    emoji: '🐼',
    color: '#dc2626',
    massKg: 0.21,
    bodyRadiusM: 0.089,
    surfaceFriction: 0.52
  },
  {
    speciesId: 'lamb',
    meshName: 'Plush_Lamb',
    name: 'Cừu Tím Nơ Vàng',
    emoji: '🐑',
    color: '#7e22ce',
    massKg: 0.20,
    bodyRadiusM: 0.090,
    surfaceFriction: 0.55
  }
];

export interface LiveCabinetPlushie {
  uid: string;
  speciesId: string;
  meshName: string;
  name: string;
  emoji: string;
  color: string;
  massKg: number;
  bodyRadiusM: number;
  surfaceFriction: number;
  /** Local coordinates inside the 3D cabinet interior */
  x: number;
  y: number;
  z: number;
  rotY: number;
  tiltX: number;
  tiltZ: number;
  scale: number;
  state: 'in_bed' | 'grabbed' | 'falling_chute' | 'in_tray' | 'picked';
  fallVelX: number;
  fallVelY: number;
  fallVelZ: number;
}

/** Drop chute (lỗ ống thả thú) center in cabinet local X/Z space */
export const CHUTE_LOCAL_X = -0.50;
export const CHUTE_LOCAL_Z = 0.36;
export const CHUTE_ALIGN_RADIUS = 0.20;

/** Playable gantry range in cabinet local X/Z space */
export const GANTRY_MIN_X = -0.56;
export const GANTRY_MAX_X = 0.56;
export const GANTRY_MIN_Z = -0.44;
export const GANTRY_MAX_Z = 0.44;

/** Safe slow carry speed threshold (pushing joystick > 54% induces progressive slip!) */
export const SAFE_SLOW_JOY_THRESHOLD = 0.54;

/** Live DOM screen rectangle of the vertical Side-Depth Mini-Screen (updated by ClawMachineModal) */
export const clawSidePipScreenRect = {
  visible: false,
  left: 0,
  top: 0,
  width: 0,
  height: 0
};

/** Live DOM screen rectangle of the Top-Down Overhead Mini-Screen (updated by ClawMachineModal) */
export const clawTopPipScreenRect = {
  visible: false,
  left: 0,
  top: 0,
  width: 0,
  height: 0
};

export interface GrabPhysicsReport {
  horizontalErrorM: number;
  contactNormalScore: number; // 0..1
  eccentricTorqueNm: number;
  neighborJamForceN: number;
  gravityForceN: number;
  effectiveGripForceN: number;
  grabProbability: number; // peaks at exact 0.50 (50%) when dead-center!
  grabSucceeded: boolean;
  /** If grabSucceeded=false but prongs touched plushie, dropT where it slips off during lift */
  partialLiftReleaseDropT: number | null;
}

export interface ClawMachineRuntimeState {
  zoneId: string;
  phase: ClawPhase;
  clawX: number;
  clawZ: number;
  /** 0 = top rest, 1 = fully extended down to plushie bed */
  clawDropT: number;
  /** 0 = pinched closed, 1 = wide open */
  prongOpen: number;
  velX: number;
  velZ: number;
  accX: number;
  accZ: number;
  /** Coupled 2D pendulum angles & angular velocities (radians, rad/s) */
  pendulumX: number;
  pendulumZ: number;
  pendulumVelX: number;
  pendulumVelZ: number;
  /** Circular joystick input [-1, 1] */
  joyX: number;
  joyZ: number;
  phaseTimer: number;
  overChute: boolean;
  grabbedUid: string | null;
  /** If 50% grab roll failed on contact, plushie lifts partway then slips back at this clawDropT */
  partialSlipAtDropT: number | null;
  /** 0 = firmly inside prongs, 1 = slipped completely out of prongs! */
  slipProgress: number;
  /** Initial distance from grab point to chute for calibrated 50% carry survival */
  carryStartDistToChute: number;
  carryTravelAccum: number;
  /** Calibrated 50% carry survival flag + travel fraction where gentle grip relaxes if false */
  survivesCarefulCarry: boolean;
  carefulSlipTriggerFraction: number;
  /** Warning flag when player moves joystick too fast while carrying */
  movingTooFastWarning: boolean;
  /** Latest physics evaluation summary for HUD feedback */
  lastPhysicsReport: GrabPhysicsReport | null;
  /** Whether the current 1-Xèng round has finished (awaiting Stand Up or next Xèng) */
  roundFinished: boolean;
  trayPlushie: WonPlushieItem | null;
  /** Last claimed plushie for 3D POV hand pickup animation */
  lastClaimedPlushie: WonPlushieItem | null;
  claimAnimSeq: number;
  plushies: LiveCabinetPlushie[];
  statusText: string;
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates 18 tumbled, leaning, overlapping 3D plushies ("xếp nghiêng ngả trong hộp").
 */
function createInitialPlushies(zoneId: string, seedOffset: number): LiveCabinetPlushie[] {
  const rand = seededRand(104729 + seedOffset * 7919);
  const items: LiveCabinetPlushie[] = [];
  const slots: Array<[number, number, number]> = [
    // Bottom tumbled layer resting cleanly ABOVE black floor bed (bedY = 0.94 -> center Y >= 1.05, zero clipping!)
    [0.02, 1.055, 0.33],
    [0.36, 1.055, 0.33],
    [-0.45, 1.055, -0.02],
    [-0.14, 1.055, -0.01],
    [0.18, 1.055, -0.02],
    [0.48, 1.055, -0.01],
    [-0.45, 1.055, -0.33],
    [-0.14, 1.055, -0.34],
    [0.18, 1.055, -0.33],
    [0.47, 1.055, -0.34],
    // Upper leaning/stacked mound layer
    [0.19, 1.185, 0.24],
    [0.42, 1.175, 0.16],
    [-0.26, 1.195, -0.14],
    [0.04, 1.205, -0.13],
    [0.33, 1.195, -0.16],
    [-0.30, 1.185, -0.34],
    [0.03, 1.195, -0.35],
    [0.34, 1.185, -0.33]
  ];

  slots.forEach(([sx, sy, sz], i) => {
    const sp = PLUSHIE_SPECIES[(i + seedOffset * 3) % PLUSHIE_SPECIES.length];
    // Pronounced natural leaning / lying tilts (-0.75..+0.75 rad) so plushies rest at authentic arcade angles!
    const tiltMag = 0.24 + rand() * 0.54;
    const tiltDir = rand() * Math.PI * 2;
    items.push({
      uid: `${zoneId}-p-${i}-${Math.floor(rand() * 9999)}`,
      speciesId: sp.speciesId,
      meshName: sp.meshName,
      name: sp.name,
      emoji: sp.emoji,
      color: sp.color,
      massKg: sp.massKg,
      bodyRadiusM: sp.bodyRadiusM,
      surfaceFriction: sp.surfaceFriction,
      x: sx + (rand() - 0.5) * 0.07,
      y: sy + (rand() - 0.5) * 0.02,
      z: sz + (rand() - 0.5) * 0.07,
      rotY: (rand() - 0.5) * Math.PI * 2,
      tiltX: Math.cos(tiltDir) * tiltMag,
      tiltZ: Math.sin(tiltDir) * tiltMag,
      scale: 0.96 + rand() * 0.14,
      state: 'in_bed',
      fallVelX: 0,
      fallVelY: 0,
      fallVelZ: 0
    });
  });

  return items;
}

function createInitialState(zoneId: string, seedOffset: number): ClawMachineRuntimeState {
  return {
    zoneId,
    phase: 'idle',
    clawX: 0.06,
    clawZ: -0.04,
    clawDropT: 0,
    prongOpen: 0.26,
    velX: 0,
    velZ: 0,
    accX: 0,
    accZ: 0,
    pendulumX: 0,
    pendulumZ: 0,
    pendulumVelX: 0,
    pendulumVelZ: 0,
    joyX: 0,
    joyZ: 0,
    phaseTimer: 0,
    overChute: false,
    grabbedUid: null,
    partialSlipAtDropT: null,
    slipProgress: 0,
    carryStartDistToChute: 0.6,
    carryTravelAccum: 0,
    survivesCarefulCarry: true,
    carefulSlipTriggerFraction: 0.6,
    movingTooFastWarning: false,
    lastPhysicsReport: null,
    roundFinished: false,
    trayPlushie: null,
    lastClaimedPlushie: null,
    claimAnimSeq: 0,
    plushies: createInitialPlushies(zoneId, seedOffset),
    statusText: 'Ngồi ghế và bấm Đút Xèng để bắt đầu lượt gắp!'
  };
}

const machineStates: Record<string, ClawMachineRuntimeState> = {
  'claw-zone-1': createInitialState('claw-zone-1', 1),
  'claw-zone-2': createInitialState('claw-zone-2', 2)
};

type Listener = () => void;
const listeners = new Set<Listener>();
let stateVersion = 0;

export function notifyClawUI() {
  stateVersion += 1;
  listeners.forEach((fn) => fn());
}

export function subscribeClawUI(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getClawUIVersion(): number {
  return stateVersion;
}

export function getClawRuntime(zoneId: string): ClawMachineRuntimeState {
  if (!machineStates[zoneId]) {
    machineStates[zoneId] = createInitialState(zoneId, Object.keys(machineStates).length + 1);
  }
  return machineStates[zoneId];
}

export function getAnyTrayPlushieForZone(zoneId: string | null): WonPlushieItem | null {
  if (!zoneId) return null;
  return getClawRuntime(zoneId).trayPlushie;
}

/**
 * ============================================================================
 * RIGOROUS 3-PRONG SURFACE CONTACT, PLUSHIE WEIGHT & TORQUE FORCE CALCULATOR
 * ============================================================================
 * Computes:
 * 1. Tilted 3D Center-of-Mass shift from plushie orientation (`tiltX`, `tiltZ`)
 * 2. 3-prong (`0°, 120°, 240°`) spoon-tip contact normal alignment on the tilted hull
 * 3. Neighboring plushie pile wedging / jamming resistance force (`neighborJamForceN`)
 * 4. Gravitational load `F_g = m * g` & eccentric tipping torque `tau = F_g * comError`
 * 5. Calibrated Grab Probability:
 *    - Exact 3D coordinate alignment (`comError -> 0`) => P(grab) = 0.50 (50.0%!)
 *    - Off-center coordinates decay smoothly via contact-normal & torque loss -> 0% outside hull!
 */
export function evaluateClawGrabForcePhysics(
  clawX: number,
  clawZ: number,
  plushie: LiveCabinetPlushie,
  allPlushies: readonly LiveCabinetPlushie[]
): GrabPhysicsReport {
  const G = 9.81;
  // Tilted plushie's upper torso/head center-of-mass shifts horizontally with tilt angle!
  const comHeightOffset = 0.085 * plushie.scale;
  const comX = plushie.x + Math.sin(plushie.tiltZ) * comHeightOffset * 0.65;
  const comZ = plushie.z - Math.sin(plushie.tiltX) * comHeightOffset * 0.65;

  const dx = clawX - comX;
  const dz = clawZ - comZ;
  const horizontalErrorM = Math.hypot(dx, dz);
  const effRadius = plushie.bodyRadiusM * plushie.scale;
  const maxCaptureRadius = effRadius * 1.48; // ~0.135m outer grazing limit

  const gravityForceN = plushie.massKg * G;

  // Neighboring plushies leaning against or on top of target plushie add wedging resistance (N)
  let neighborJamForceN = 0;
  for (const other of allPlushies) {
    if (other.uid === plushie.uid || other.state !== 'in_bed') continue;
    const dist3D = Math.hypot(other.x - plushie.x, other.z - plushie.z);
    const touchDist = (other.bodyRadiusM * other.scale + effRadius) * 1.35;
    if (dist3D < touchDist) {
      const overlap = 1 - dist3D / touchDist;
      const aboveFactor = other.y > plushie.y + 0.04 ? 1.55 : 0.75;
      neighborJamForceN += overlap * aboveFactor * 0.32;
    }
  }
  neighborJamForceN = Math.min(0.85, neighborJamForceN);

  if (horizontalErrorM > maxCaptureRadius) {
    return {
      horizontalErrorM,
      contactNormalScore: 0,
      eccentricTorqueNm: gravityForceN * horizontalErrorM,
      neighborJamForceN,
      gravityForceN,
      effectiveGripForceN: 0,
      grabProbability: 0,
      grabSucceeded: false,
      partialLiftReleaseDropT: null
    };
  }

  // Evaluate 3 prongs spaced at 120° around (clawX, clawZ) closing onto the tilted ellipsoid
  const prongReachR = effRadius * 0.96;
  let normalSum = 0;
  for (let k = 0; k < 3; k++) {
    const theta = (k * Math.PI * 2) / 3;
    const px = clawX + Math.cos(theta) * prongReachR;
    const pz = clawZ + Math.sin(theta) * prongReachR;
    // Vector from plushie tilted CoM to prong contact point
    const vx = px - comX;
    const vz = pz - comZ;
    const vLen = Math.max(1e-4, Math.hypot(vx, vz));
    // Surface outward normal dotted with inward pinch direction (-cos(theta), -sin(theta))
    const dotAlignment = (vx / vLen) * Math.cos(theta) + (vz / vLen) * Math.sin(theta);
    // Steep tilt penalty on whichever prong hits an oblique sloped flank
    const tiltSlopePenalty = 1 - 0.16 * Math.abs(Math.sin(plushie.tiltX) * Math.sin(theta) + Math.sin(plushie.tiltZ) * Math.cos(theta));
    normalSum += Math.max(0, dotAlignment) * tiltSlopePenalty;
  }
  const contactNormalScore = Math.max(0, Math.min(1, normalSum / 3));

  // Solenoid pinch normal force per prong (calibrated to arcade 24V->12V coil)
  const solenoidPinchN = 1.68;
  const rawFrictionGripN = 3 * solenoidPinchN * contactNormalScore * plushie.surfaceFriction;
  const eccentricTorqueNm = gravityForceN * horizontalErrorM;
  const torqueLossN = eccentricTorqueNm / Math.max(0.045, effRadius);
  const effectiveGripForceN = Math.max(0, rawFrictionGripN - torqueLossN);

  // Coordinate Gaussian precision factor: 1.0 when horizontalError <= 0.022m ("chính xác vị trí thả móc câu"),
  // decaying smoothly with coordinate offset & surface imbalance.
  const normalizedCoordErr = Math.max(0, horizontalErrorM - 0.018) / (effRadius * 0.92);
  const coordPrecision = Math.exp(-normalizedCoordErr * normalizedCoordErr * 1.45);

  // Guaranteed solid grab whenever prongs close directly onto the plushie — ZERO random slip!
  const grabSucceeded = horizontalErrorM <= effRadius * 1.18;
  const grabProbability = grabSucceeded ? 1.0 : 0.0;
  const partialLiftReleaseDropT = null;

  return {
    horizontalErrorM,
    contactNormalScore,
    eccentricTorqueNm,
    neighborJamForceN,
    gravityForceN,
    effectiveGripForceN,
    grabProbability,
    grabSucceeded,
    partialLiftReleaseDropT
  };
}

/** Called when seated player inserts 1 Xèng to start 1 claw round */
export function startClawRound(zoneId: string) {
  const st = getClawRuntime(zoneId);
  const inBedCount = st.plushies.filter((p) => p.state === 'in_bed').length;
  if (inBedCount < 6) {
    st.plushies = createInitialPlushies(zoneId, Math.floor(Math.random() * 100));
  }
  st.phase = 'aiming';
  st.clawDropT = 0;
  st.prongOpen = 0.58;
  st.grabbedUid = null;
  st.partialSlipAtDropT = null;
  st.slipProgress = 0;
  st.movingTooFastWarning = false;
  st.roundFinished = false;
  st.phaseTimer = 0;
  st.statusText = 'Xem cả Màn chính & Màn dọc chiều sâu để căn tọa độ rồi bấm THẢ MÓC!';
  notifyClawUI();
}

export function setClawJoystickInput(zoneId: string, jx: number, jz: number) {
  const st = getClawRuntime(zoneId);
  st.joyX = Math.max(-1, Math.min(1, jx));
  st.joyZ = Math.max(-1, Math.min(1, jz));
}

export function triggerClawDrop(zoneId: string) {
  const st = getClawRuntime(zoneId);
  if (st.phase !== 'aiming') return;
  st.phase = 'dropping';
  st.joyX = 0;
  st.joyZ = 0;
  st.phaseTimer = 0;
  st.statusText = 'Đang hạ móc sắt xuống hộp thú...';
  notifyClawUI();
}

export function triggerClawRelease(zoneId: string) {
  const st = getClawRuntime(zoneId);
  if (st.phase !== 'carrying') return;
  st.phase = 'releasing';
  st.joyX = 0;
  st.joyZ = 0;
  st.phaseTimer = 0;
  st.statusText = st.overChute
    ? 'Đang mở móc thả thú vào lỗ ống...'
    : 'Mở móc thả thú (chưa tới lỗ ống)...';
  notifyClawUI();
}

export function claimTrayPlushie(zoneId: string): WonPlushieItem | null {
  const st = getClawRuntime(zoneId);
  if (!st.trayPlushie) return null;
  const item = st.trayPlushie;
  st.trayPlushie = null;
  st.lastClaimedPlushie = item;
  st.claimAnimSeq += 1;
  for (const p of st.plushies) {
    if (p.state === 'in_tray') {
      p.state = 'picked';
    }
  }
  if (st.phase === 'dropped_in_tray') {
    st.phase = 'idle';
    st.roundFinished = true;
    st.statusText = `🎉 Đã lấy ${item.emoji} ${item.name}! Đút Xèng chơi tiếp hoặc bấm Đứng lên.`;
  }
  notifyClawUI();
  return item;
}

let audioCtx: AudioContext | null = null;
function playTone(freq: number, dur: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
  if (typeof window === 'undefined') return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);
    g.gain.setValueAtTime(gainVal, audioCtx.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + dur);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(audioCtx.currentTime + delay);
    osc.stop(audioCtx.currentTime + delay + dur);
  } catch {
    // Ignore audio blocked before gesture
  }
}

export function playClawSfx(kind: 'coin' | 'grab' | 'win' | 'miss' | 'pickup' | 'slip') {
  if (kind === 'coin') {
    playTone(980, 0.08, 'triangle', 0.09, 0);
    playTone(1320, 0.14, 'triangle', 0.09, 0.07);
  } else if (kind === 'grab') {
    playTone(420, 0.09, 'sine', 0.08, 0);
    playTone(580, 0.12, 'triangle', 0.08, 0.08);
  } else if (kind === 'win') {
    playTone(523, 0.12, 'triangle', 0.1, 0);
    playTone(659, 0.12, 'triangle', 0.1, 0.1);
    playTone(784, 0.14, 'triangle', 0.1, 0.2);
    playTone(1046, 0.28, 'triangle', 0.11, 0.32);
  } else if (kind === 'pickup') {
    playTone(740, 0.09, 'sine', 0.09, 0);
    playTone(1110, 0.18, 'triangle', 0.1, 0.08);
  } else if (kind === 'slip') {
    playTone(390, 0.11, 'sine', 0.07, 0);
    playTone(250, 0.19, 'sawtooth', 0.06, 0.09);
  } else {
    playTone(320, 0.14, 'sawtooth', 0.05, 0);
    playTone(220, 0.18, 'sawtooth', 0.05, 0.12);
  }
}

function detachGrabbedPlushieIntoFall(st: ClawMachineRuntimeState, reasonText: string) {
  const grabbed = st.plushies.find((p) => p.uid === st.grabbedUid);
  st.grabbedUid = null;
  st.partialSlipAtDropT = null;
  st.movingTooFastWarning = false;
  if (grabbed) {
    grabbed.state = 'falling_chute';
    // Inherit gantry linear velocity + pendulum tangential swing velocity!
    const cableLen = 0.24 + st.clawDropT * 0.56;
    grabbed.fallVelX = st.velX * 0.85 + st.pendulumVelX * cableLen * 0.9;
    grabbed.fallVelZ = st.velZ * 0.85 + st.pendulumVelZ * cableLen * 0.9;
    grabbed.fallVelY = -0.35;
    st.phase = 'falling';
    st.phaseTimer = 0;
    st.statusText = reasonText;
    playClawSfx('slip');
    notifyClawUI();
  }
}

/**
 * Step the 3D claw physics simulation (coupled 2D pendulum sway + 50% grab force + 50% carry/chute slip).
 */
export function stepClawSimulation(zoneId: string, dt: number) {
  const st = getClawRuntime(zoneId);
  const clampedDt = Math.min(dt, 0.05);
  // Carrying max speed is slightly slower & heavier; player must feather joystick <= 54% to avoid speed-slip!
  const moveSpeed = st.phase === 'carrying' ? 0.52 : 0.58;

  const prevPhase = st.phase;
  const prevOverChute = st.overChute;
  const prevFastWarn = st.movingTooFastWarning;
  const prevVelX = st.velX;
  const prevVelZ = st.velZ;

  if (st.phase === 'aiming' || st.phase === 'carrying') {
    const dx = st.joyX * moveSpeed * clampedDt;
    const dz = st.joyZ * moveSpeed * clampedDt;

    const nextX = Math.max(GANTRY_MIN_X, Math.min(GANTRY_MAX_X, st.clawX + dx));
    const nextZ = Math.max(GANTRY_MIN_Z, Math.min(GANTRY_MAX_Z, st.clawZ + dz));
    const newVelX = (nextX - st.clawX) / Math.max(0.001, clampedDt);
    const newVelZ = (nextZ - st.clawZ) / Math.max(0.001, clampedDt);
    st.accX = (newVelX - prevVelX) / Math.max(0.001, clampedDt);
    st.accZ = (newVelZ - prevVelZ) / Math.max(0.001, clampedDt);
    st.velX = newVelX;
    st.velZ = newVelZ;
    st.clawX = nextX;
    st.clawZ = nextZ;

    if (st.phase === 'carrying') {
      st.carryTravelAccum += Math.hypot(dx, dz);
    }

    const chuteDist = Math.hypot(st.clawX - CHUTE_LOCAL_X, st.clawZ - CHUTE_LOCAL_Z);
    st.overChute = chuteDist <= CHUTE_ALIGN_RADIUS;

    if (st.phase === 'carrying' && st.overChute && !prevOverChute) {
      st.statusText = '✅ Đã vào vùng lỗ ống! Đợi móc bớt đung đưa rồi bấm THẢ THÚ!';
    } else if (st.phase === 'carrying' && !st.overChute && prevOverChute) {
      st.statusText = 'Di chuyển TỪ TỪ về lỗ ống góc trước-trái!';
    }
  } else {
    st.velX *= Math.max(0, 1 - clampedDt * 8);
    st.velZ *= Math.max(0, 1 - clampedDt * 8);
    st.accX = -prevVelX * 4;
    st.accZ = -prevVelZ * 4;
  }

  // Coupled 2D Pendulum Dynamics: theta'' = -(g/L)*sin(theta) - (acc/L)*cos(theta) - damp*theta'
  const effCableL = 0.28 + st.clawDropT * 0.54 + (st.grabbedUid ? 0.14 : 0);
  const damping = st.grabbedUid ? 2.15 : 3.2; // Loaded plushie swings wider and longer!
  const angAccX =
    -(9.81 / effCableL) * Math.sin(st.pendulumX) -
    (st.accX / effCableL) * 0.34 * Math.cos(st.pendulumX) -
    damping * st.pendulumVelX;
  const angAccZ =
    -(9.81 / effCableL) * Math.sin(st.pendulumZ) -
    (st.accZ / effCableL) * 0.34 * Math.cos(st.pendulumZ) -
    damping * st.pendulumVelZ;

  st.pendulumVelX += angAccX * clampedDt;
  st.pendulumVelZ += angAccZ * clampedDt;
  st.pendulumX = Math.max(-0.46, Math.min(0.46, st.pendulumX + st.pendulumVelX * clampedDt));
  st.pendulumZ = Math.max(-0.46, Math.min(0.46, st.pendulumZ + st.pendulumVelZ * clampedDt));

  if (st.phase === 'dropping') {
    st.prongOpen = Math.min(1, st.prongOpen + clampedDt * 3.5);
    st.clawDropT = Math.min(1, st.clawDropT + clampedDt * 1.12);
    if (st.clawDropT >= 1) {
      st.phase = 'grabbing';
      st.phaseTimer = 0;
    }
  } else if (st.phase === 'grabbing') {
    st.phaseTimer += clampedDt;
    st.prongOpen = Math.max(0.06, st.prongOpen - clampedDt * 3.1);
    if (st.phaseTimer >= 0.44) {
      // Find nearest plushie in 3D coordinate space
      let best: LiveCabinetPlushie | null = null;
      let bestDist = Infinity;
      for (const p of st.plushies) {
        if (p.state !== 'in_bed') continue;
        const d = Math.hypot(p.x - st.clawX, p.z - st.clawZ);
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      }

      if (best) {
        const report = evaluateClawGrabForcePhysics(st.clawX, st.clawZ, best, st.plushies);
        st.lastPhysicsReport = report;

        if (report.grabSucceeded) {
          // Firm, 100% locked grip — once grabbed, the plushie NEVER slips or drops!
          best.state = 'grabbed';
          st.grabbedUid = best.uid;
          st.partialSlipAtDropT = null;
          st.slipProgress = 0;
          st.carryStartDistToChute = Math.max(
            0.22,
            Math.hypot(best.x - CHUTE_LOCAL_X, best.z - CHUTE_LOCAL_Z)
          );
          st.carryTravelAccum = 0;
          st.survivesCarefulCarry = true;
          st.carefulSlipTriggerFraction = 1.0;
          st.movingTooFastWarning = false;
          playClawSfx('grab');
          st.statusText = `✅ Đã gắp chắc ${best.emoji} ${best.name}! Đang kéo lên...`;
        } else {
          st.grabbedUid = null;
          st.partialSlipAtDropT = null;
          playClawSfx('miss');
          st.statusText = 'Thả trượt tọa độ thú bông! Xem màn hình nhìn từ trên xuống để căn chuẩn nhé.';
        }
      } else {
        st.grabbedUid = null;
        playClawSfx('miss');
        st.statusText = 'Không trúng thú bông nào!';
      }

      st.phase = 'lifting';
      st.phaseTimer = 0;
    }
  } else if (st.phase === 'lifting') {
    st.clawDropT = Math.max(0, st.clawDropT - clampedDt * 0.92);
    if (st.clawDropT <= 0) {
      if (st.grabbedUid) {
        st.phase = 'carrying';
        st.slipProgress = 0;
        st.movingTooFastWarning = false;
        st.statusText = 'Đưa thú về đúng lỗ ống góc trước-trái rồi bấm THẢ THÚ!';
      } else {
        st.phase = 'idle';
        st.roundFinished = true;
        st.prongOpen = 0.28;
        st.statusText = 'Kết thúc lượt Xèng! Bấm Đút Xèng chơi tiếp hoặc bấm Đứng lên.';
      }
    }
  } else if (st.phase === 'carrying') {
    // Locked firm grip — plushie NEVER slips or drops during carry; player guides it cleanly over the chute hole!
    st.slipProgress = 0;
    st.movingTooFastWarning = false;
    st.prongOpen = 0.06;
  } else if (st.phase === 'releasing') {
    st.phaseTimer += clampedDt;
    st.prongOpen = Math.min(1, st.prongOpen + clampedDt * 4.5);
    if (st.phaseTimer >= 0.22) {
      const grabbed = st.plushies.find((p) => p.uid === st.grabbedUid);
      st.grabbedUid = null;
      st.movingTooFastWarning = false;
      if (grabbed) {
        grabbed.state = 'falling_chute';
        // Drop straight down accurately: if over the chute hole, center cleanly down the chute; otherwise drop straight down!
        if (st.overChute) {
          grabbed.x = CHUTE_LOCAL_X;
          grabbed.z = CHUTE_LOCAL_Z;
        }
        grabbed.fallVelX = 0;
        grabbed.fallVelZ = 0;
        grabbed.fallVelY = 0;
        st.phase = 'falling';
        st.phaseTimer = 0;
      } else {
        st.phase = 'idle';
        st.roundFinished = true;
      }
    }
  } else if (st.phase === 'falling') {
    // Retract claw back to top if it dropped early during lift
    if (st.clawDropT > 0) {
      st.clawDropT = Math.max(0, st.clawDropT - clampedDt * 1.1);
    }
    const falling = st.plushies.find((p) => p.state === 'falling_chute');
    if (falling) {
      falling.fallVelY -= 5.4 * clampedDt;
      falling.x = Math.max(GANTRY_MIN_X - 0.04, Math.min(GANTRY_MAX_X + 0.04, falling.x + falling.fallVelX * clampedDt));
      falling.z = Math.max(GANTRY_MIN_Z - 0.04, Math.min(GANTRY_MAX_Z + 0.06, falling.z + falling.fallVelZ * clampedDt));
      falling.y += falling.fallVelY * clampedDt;
      falling.rotY += 2.8 * clampedDt;
      falling.tiltX += falling.fallVelZ * 1.4 * clampedDt;
      falling.tiltZ -= falling.fallVelX * 1.4 * clampedDt;

      const chuteDistAtRim = Math.hypot(falling.x - CHUTE_LOCAL_X, falling.z - CHUTE_LOCAL_Z);
      const insideChuteHole = chuteDistAtRim <= CHUTE_ALIGN_RADIUS;

      if (insideChuteHole) {
        // Falls cleanly down the front-left chute into the Prize Out tray!
        if (falling.y <= 0.36) {
          falling.y = 0.36;
          falling.x = 0.0;
          falling.z = 0.64;
          falling.tiltX = 0.14;
          falling.tiltZ = 0.06;
          falling.state = 'in_tray';
          st.trayPlushie = {
            uid: falling.uid,
            speciesId: falling.speciesId,
            name: falling.name,
            emoji: falling.emoji,
            color: falling.color,
            wonAt: Date.now()
          };
          st.phase = 'dropped_in_tray';
          st.roundFinished = true;
          st.prongOpen = 0.28;
          st.statusText = `🎉 ${falling.emoji} ${falling.name} đã rơi xuống khay! Bấm "Lấy quà" ngay!`;
          playClawSfx('win');
        }
      } else {
        // Hits acrylic chute rim wall or lands back on the tumbled plushie pile!
        if (falling.y <= 1.06) {
          falling.y = 1.055 + Math.random() * 0.06;
          // Settle at a new tumbled tilt angle on the pile
          falling.tiltX = Math.max(-0.82, Math.min(0.82, falling.tiltX + (Math.random() - 0.5) * 0.35));
          falling.tiltZ = Math.max(-0.82, Math.min(0.82, falling.tiltZ + (Math.random() - 0.5) * 0.35));
          falling.fallVelX = 0;
          falling.fallVelY = 0;
          falling.fallVelZ = 0;
          falling.state = 'in_bed';
          st.phase = 'idle';
          st.roundFinished = true;
          st.prongOpen = 0.28;
          st.statusText =
            chuteDistAtRim < CHUTE_ALIGN_RADIUS + 0.16
              ? 'Thú va vào thành ống nhựa và bật ngược lại trong tủ! Bấm Đút Xèng thử lại hoặc Đứng lên.'
              : 'Thú rơi lại trong hộp! Bấm Đút Xèng chơi lượt mới hoặc bấm Đứng lên.';
          playClawSfx('miss');
        }
      }
    } else {
      st.phase = 'idle';
      st.roundFinished = true;
    }
  }

  // Position grabbed plushie inside the swinging 3-prong claw + downward slipOffset ("tụt dần ra khỏi móc")!
  if (st.grabbedUid) {
    const grabbed = st.plushies.find((p) => p.uid === st.grabbedUid);
    if (grabbed) {
      const dropDist = 0.14 + st.clawDropT * 0.60;
      // Pendulum tip displacement in local X/Z + vertical slip down between the prongs
      const swingDispX = Math.sin(st.pendulumX) * 0.22;
      const swingDispZ = Math.sin(st.pendulumZ) * 0.22;
      const slipDownM = st.slipProgress * 0.115;
      const gripY = 2.08 - dropDist - 0.19 - slipDownM;

      grabbed.x = st.clawX + swingDispX;
      grabbed.z = st.clawZ + swingDispZ;
      grabbed.y = gripY;
      // Dangling plushie swings & tilts dynamically with the pendulum!
      grabbed.tiltZ = -st.pendulumX * 1.45;
      grabbed.tiltX = st.pendulumZ * 1.45;
    }
  }

  if (
    prevPhase !== st.phase ||
    prevOverChute !== st.overChute ||
    prevFastWarn !== st.movingTooFastWarning
  ) {
    notifyClawUI();
  }
}
