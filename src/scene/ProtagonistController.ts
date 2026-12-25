import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useGameStore, type PlayableCharacterId } from '../store/useGameStore';
import { evictSafeGltfCacheMatching, preloadSafeGLTF } from './safeTextureLoader';
import { calibrateMaterialTextureSlots } from './heroAssetAndArchPolish';
import { getSharedGpuMemoryMonitor } from './GpuMemoryMonitor';
import { livePlayerTransform } from './characterRefinement';
import {
  resolveActiveCinematicZone,
  sampleZoneProtagonistRimPalette
} from './ZoneLightingController';
import {
  sampleMallLampShadowAndLight,
  type SampledLampShadowResult
} from './MallCinematicShopLighting';
import { liveOrbitCameraState } from './CinematicOrbitCamera';
import { liveVillaState } from './villaApartmentState';
import { liveFloor2State } from './floor2FlightAndWeaponState';

/**
 * ============================================================================
 * MODULAR PROTAGONIST CONTROLLER (ProtagonistController.ts)
 * ============================================================================
 * 1. Memory-Safe Character Switching:
 *    - Supports switching the active protagonist from a registry of selectable
 *      character `.glb` models (`kjj`, plus extensible custom `.glb` specs).
 *    - Maintains a strict 2-character LRU VRAM cache (`MAX_CACHED_PROTAGONISTS = 2`).
 *      Evicted characters recursively dispose unused geometries, cloned materials,
 *      character-owned textures, and AnimationMixer caches to prevent mobile OOM crashes.
 *    - Automatically normalizes height scale (`1.64m`), centers bottom-foot pivot (`y = 0`),
 *      relaxes bind-pose A/T-pose arms, and binds embedded or synthesized multi-part
 *      `AnimationClip`s (`idle`, `walk`, `run`, `look_around`, `upper_body_gesture`)
 *      to a dedicated `THREE.AnimationMixer` with smooth `crossFadeTo` transitions.
 *
 * 2. Continuous 60-FPS Multi-Part & Procedural Look-At Motion:
 *    - Runs skeletal updates continuously at full 60 FPS priority.
 *    - Smoothly rotates neck & head bones toward nearby Mall Points of Interest
 *      or the live camera look direction within natural human anatomical limits.
 *
 * 3. Protagonist Grounding & 7-Zone Lighting Harmony:
 *    - Attaches a soft radial-gradient blob contact shadow plane directly beneath
 *      the protagonist's feet (`y = deckY + 0.01`) so feet never float on glossy floors.
 *    - Positions a subtle camera-aligned rim light behind the protagonist that smoothly
 *      adapts its color temperature to the active 7-Zone mall lighting palette.
 */

export type ProtagonistAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'look_around'
  | 'upper_body_gesture';

export interface SelectableProtagonistSpec {
  id: string;
  displayName: string;
  subtitle: string;
  modelUrl: string;
  fallbackModelUrl?: string;
  avatarUrl: string;
  targetHeightM: number;
  /**
   * When true inside the main AEON Mall scene, `PlayerCharacter.tsx`'s bespoke
   * studio rig (`CustomGlbCharacter`) renders the base mesh/wardrobe while
   * `ProtagonistController` layers 60-FPS procedural head/neck look-at, LRU
   * tracking, `y = 0.01` blob grounding, and zone-adaptive camera rim lighting.
   */
  usesBespokeStudioRigInMall?: boolean;
}

export const MAX_CACHED_PROTAGONISTS = 2;
const FLOOR2_DECK_Y = 5.0;
const FLOOR4_DECK_Y = 18.2;

/**
 * Zero-GC character-space head/neck procedural glance offset (radians, strictly clamped
 * to subtle anatomical bounds: yaw ±0.36 rad / ±20.6°, pitch ±0.18 rad / ±10.3°).
 * Consumed directly by `PlayerCharacter.tsx` inside `applyCharacterSpaceBoneRotation`
 * so `bone.quaternion.slerp()` NEVER accumulates per-frame `premultiply` feedback!
 */
export const liveProtagonistLookOffset = {
  yaw: 0,
  pitch: 0
};

const PROTAGONIST_REGISTRY = new Map<string, SelectableProtagonistSpec>([
  [
    'kjj',
    {
      id: 'kjj',
      displayName: 'Kjjm',
      subtitle: 'Tiểu Thư · Khách VIP Mall',
      modelUrl: '/models/characters/kjjm/character-studio.glb?v=11',
      fallbackModelUrl: '/models/characters/kjjm/character.glb',
      avatarUrl: '/textures/kjjm-avatar.jpg?v=3',
      targetHeightM: 1.64,
      usesBespokeStudioRigInMall: true
    }
  ]
]);

export function registerSelectableProtagonist(spec: SelectableProtagonistSpec): void {
  PROTAGONIST_REGISTRY.set(spec.id, spec);
}

export function getSelectableProtagonists(): SelectableProtagonistSpec[] {
  return Array.from(PROTAGONIST_REGISTRY.values());
}

export function getProtagonistSpec(id: string): SelectableProtagonistSpec {
  return PROTAGONIST_REGISTRY.get(id) ?? PROTAGONIST_REGISTRY.get('kjj')!;
}

interface MallPointOfInterest {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

/** Curated Points of Interest across all 7 Mall Zones for natural window-shopping & idle head gaze. */
const MALL_POINTS_OF_INTEREST: ReadonlyArray<MallPointOfInterest> = [
  // Zone 1: Automotive & Motorbike Showcases
  { id: 'poi_tucson_showcase', x: -33.5, y: 1.25, z: 0.0, radius: 8.0 },
  { id: 'poi_vinfast_showcase', x: 43.0, y: 1.2, z: 0.0, radius: 7.5 },
  // Zone 2: Central Atrium Fountain, Phoenix & Panoramic Glass Elevator
  { id: 'poi_central_fountain', x: 0.0, y: 1.45, z: 0.0, radius: 8.5 },
  { id: 'poi_glass_elevator', x: 0.0, y: 2.1, z: 14.5, radius: 6.8 },
  // Zone 3: Fashion, Jewelry & Sport Boutiques
  { id: 'poi_uniqlo_window', x: -36.0, y: 1.45, z: 14.5, radius: 6.5 },
  { id: 'poi_canifa_window', x: -20.0, y: 1.45, z: 14.5, radius: 6.5 },
  { id: 'poi_vascara_display', x: -20.5, y: 1.38, z: 39.5, radius: 6.2 },
  { id: 'poi_watch_jewelry', x: 24.0, y: 1.35, z: -15.5, radius: 6.5 },
  { id: 'poi_sport_pavilion', x: 0.0, y: 1.4, z: -41.0, radius: 6.5 },
  // Zone 4: Highlands Coffee & Golden Gate BBQ Hotpot
  { id: 'poi_highlands_bar', x: -45.5, y: 1.35, z: -22.5, radius: 6.8 },
  { id: 'poi_bakery_gelato', x: -22.0, y: 1.3, z: -21.0, radius: 6.5 },
  { id: 'poi_bbq_hotpot', x: -31.5, y: 1.18, z: -45.0, radius: 7.0 },
  // Zone 5: Game Center Jade-Onyx Bar, Tournament Billiards & Claw Machines
  { id: 'poi_jade_onyx_bar', x: 48.2, y: 1.38, z: -45.5, radius: 7.2 },
  { id: 'poi_billiards_table', x: 35.0, y: 1.02, z: -45.5, radius: 7.2 },
  { id: 'poi_claw_arcade', x: 22.0, y: 1.42, z: -46.5, radius: 6.8 },
  // Zone 6: WinMart Fresh Aisles
  { id: 'poi_winmart_fresh', x: 28.0, y: 1.4, z: 26.0, radius: 7.2 },
  // Zone 7: JR Beauty & Nail Salon
  { id: 'poi_beauty_salon', x: -45.0, y: 1.42, z: 45.0, radius: 6.8 }
];

interface RigBoneCalibration {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  parentCharQuat: THREE.Quaternion;
  parentCharQuatInv: THREE.Quaternion;
}

interface PreparedProtagonistEntry {
  id: string;
  spec: SelectableProtagonistSpec;
  container: THREE.Group;
  modelRoot: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<ProtagonistAnimState, THREE.AnimationAction>;
  activeState: ProtagonistAnimState;
  rig: Record<string, RigBoneCalibration>;
  ownedGeometries: Set<THREE.BufferGeometry>;
  ownedMaterials: Set<THREE.Material>;
  ownedTextures: Set<THREE.Texture>;
  lastUsedAt: number;
}

export interface ProtagonistUpdateContext {
  dt: number;
  elapsedTime: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  rotY: number;
  moveSpeed: number;
  isGroundedOnFoot: boolean;
  suppressLookAt: boolean;
  hideContactShadow: boolean;
  insideVilla: boolean;
  /** Optional external live character root when base mesh is hosted by PlayerCharacter (e.g. Kjjm). */
  externalCharacterRoot?: THREE.Object3D | null;
}

const BONE_ALIASES: Record<string, RegExp> = {
  pelvis: /^(pelvis|hips|j_bip_c_hips|mixamorig:?hips)$/i,
  spine_01: /^(spine_01|spine|j_bip_c_spine|mixamorig:?spine)$/i,
  spine_02: /^(spine_02|chest|j_bip_c_chest|mixamorig:?spine1)$/i,
  spine_03: /^(spine_03|upperchest|j_bip_c_upperchest|mixamorig:?spine2)$/i,
  neck_01: /^(neck_01|neck|j_bip_c_neck|mixamorig:?neck)$/i,
  head: /^(head|j_bip_c_head|mixamorig:?head)$/i,
  clavicle_l: /^(clavicle_l|shoulder_l|leftshoulder|j_bip_l_shoulder|mixamorig:?leftshoulder)$/i,
  clavicle_r: /^(clavicle_r|shoulder_r|rightshoulder|j_bip_r_shoulder|mixamorig:?rightshoulder)$/i,
  upperarm_l: /^(upperarm_l|arm_l|leftupperarm|j_bip_l_upperarm|mixamorig:?leftarm)$/i,
  upperarm_r: /^(upperarm_r|arm_r|rightupperarm|j_bip_r_upperarm|mixamorig:?rightarm)$/i,
  lowerarm_l: /^(lowerarm_l|forearm_l|leftlowerarm|j_bip_l_lowerarm|mixamorig:?leftforearm)$/i,
  lowerarm_r: /^(lowerarm_r|forearm_r|rightlowerarm|j_bip_r_lowerarm|mixamorig:?rightforearm)$/i,
  hand_l: /^(hand_l|lefthand|j_bip_l_hand|mixamorig:?lefthand)$/i,
  hand_r: /^(hand_r|righthand|j_bip_r_hand|mixamorig:?righthand)$/i,
  thigh_l: /^(thigh_l|upleg_l|leftupperleg|j_bip_l_upperleg|mixamorig:?leftupleg)$/i,
  thigh_r: /^(thigh_r|upleg_r|rightupperleg|j_bip_r_upperleg|mixamorig:?rightupleg)$/i,
  calf_l: /^(calf_l|leg_l|leftlowerleg|j_bip_l_lowerleg|mixamorig:?leftleg)$/i,
  calf_r: /^(calf_r|leg_r|rightlowerleg|j_bip_r_lowerleg|mixamorig:?rightleg)$/i,
  foot_l: /^(foot_l|leftfoot|j_bip_l_foot|mixamorig:?leftfoot)$/i,
  foot_r: /^(foot_r|rightfoot|j_bip_r_foot|mixamorig:?rightfoot)$/i
};

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap'
] as const;

// Pre-allocated scratch math objects for zero per-frame GC allocations at 60 FPS
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _tmpQuatC = new THREE.Quaternion();
const _tmpQuatD = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpRimColor = new THREE.Color();

function createSoftRadialShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    // Outer soft ambient penumbra spread across glossy/bright floor under overhead lamps
    const outer = ctx.createRadialGradient(half, half, size * 0.05, half, half, half * 0.98);
    outer.addColorStop(0.0, 'rgba(8, 13, 24, 0.56)');
    outer.addColorStop(0.36, 'rgba(10, 16, 29, 0.36)');
    outer.addColorStop(0.68, 'rgba(14, 21, 36, 0.14)');
    outer.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, size, size);

    // Dual soft shoe-sole contact cores directly under left & right feet for crisp grounding
    for (const sx of [half - size * 0.105, half + size * 0.105]) {
      const foot = ctx.createRadialGradient(sx, half, size * 0.015, sx, half, size * 0.19);
      foot.addColorStop(0.0, 'rgba(5, 9, 18, 0.44)');
      foot.addColorStop(0.55, 'rgba(8, 13, 24, 0.18)');
      foot.addColorStop(1.0, 'rgba(8, 13, 24, 0.0)');
      ctx.fillStyle = foot;
      ctx.beginPath();
      ctx.arc(sx, half, size * 0.19, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a character-space Euler rotation delta `(pitchX, yawY, rollZ)` into
 * a bone-local quaternion relative to the bone's calibrated bind pose.
 */
function computeBoneLocalQuatFromCharDelta(
  cal: RigBoneCalibration,
  pitchX: number,
  yawY: number,
  rollZ: number,
  out: THREE.Quaternion
): THREE.Quaternion {
  _tmpEuler.set(pitchX, yawY, rollZ, 'YXZ');
  _tmpQuatA.setFromEuler(_tmpEuler);
  return out
    .copy(cal.parentCharQuatInv)
    .multiply(_tmpQuatA)
    .multiply(cal.parentCharQuat)
    .multiply(cal.restLocalQuat);
}

/**
 * Builds a `THREE.QuaternionKeyframeTrack` for `cal.bone` by sampling a continuous
 * character-space `(pitch, yaw, roll)` curve across `sampleCount` keyframes.
 */
function buildBoneQuatTrack(
  cal: RigBoneCalibration,
  duration: number,
  sampleCount: number,
  evalAngles: (u: number) => [number, number, number]
): THREE.QuaternionKeyframeTrack {
  const times = new Float32Array(sampleCount);
  const values = new Float32Array(sampleCount * 4);
  const q = new THREE.Quaternion();
  for (let i = 0; i < sampleCount; i++) {
    const u = i / (sampleCount - 1);
    times[i] = u * duration;
    const [px, yy, rz] = evalAngles(u);
    computeBoneLocalQuatFromCharDelta(cal, px, yy, rz, q);
    if (i > 0) {
      // Enforce shortest-arc hemisphere continuity across keyframes
      const prevDot =
        values[(i - 1) * 4] * q.x +
        values[(i - 1) * 4 + 1] * q.y +
        values[(i - 1) * 4 + 2] * q.z +
        values[(i - 1) * 4 + 3] * q.w;
      if (prevDot < 0) {
        q.set(-q.x, -q.y, -q.z, -q.w);
      }
    }
    values[i * 4] = q.x;
    values[i * 4 + 1] = q.y;
    values[i * 4 + 2] = q.z;
    values[i * 4 + 3] = q.w;
  }
  return new THREE.QuaternionKeyframeTrack(`${cal.bone.uuid}.quaternion`, times, values);
}

/**
 * Measures bind-pose lateral abduction angle of an upper arm or thigh from vertical `-Y`
 * so A-pose / T-pose `.glb` characters relax cleanly to natural human posture.
 */
function measureLimbRelaxRoll(
  upperCal: RigBoneCalibration | undefined,
  lowerCal: RigBoneCalibration | undefined,
  isLeft: boolean,
  targetFromVerticalRad: number
): number {
  if (!upperCal || !lowerCal) return 0;
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  upperCal.bone.getWorldPosition(p0);
  lowerCal.bone.getWorldPosition(p1);
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return 0;
  // Outward spread from straight-down (-Y): positive when spread away from torso
  const outwardX = isLeft ? dx : -dx;
  const downY = Math.max(0.001, -dy);
  const spreadAngle = Math.atan2(outwardX, downY);
  const excessSpread = Math.max(0, spreadAngle - targetFromVerticalRad);
  // In character space (+X left, +Y up, +Z forward): +rollZ adducts left limb inward, -rollZ adducts right limb inward
  return isLeft ? -excessSpread : excessSpread;
}

/**
 * Synthesizes complete, multi-part `THREE.AnimationClip`s for any `.glb` protagonist
 * missing embedded clips (`idle`, `walk`, `run`, `look_around`, `upper_body_gesture`).
 */
function buildSynthesizedProtagonistClips(
  rig: Record<string, RigBoneCalibration>,
  armRelaxL: number,
  armRelaxR: number,
  legRelaxL: number,
  legRelaxR: number
): Record<ProtagonistAnimState, THREE.AnimationClip> {
  const TAU = Math.PI * 2;

  const makeClip = (
    name: ProtagonistAnimState,
    duration: number,
    samples: number,
    spec: Record<string, (u: number) => [number, number, number]>
  ): THREE.AnimationClip => {
    const tracks: THREE.KeyframeTrack[] = [];
    for (const [boneKey, fn] of Object.entries(spec)) {
      const cal = rig[boneKey];
      if (cal) {
        tracks.push(buildBoneQuatTrack(cal, duration, samples, fn));
      }
    }
    return new THREE.AnimationClip(name, duration, tracks);
  };

  // 1. IDLE: Soft breathing, relaxed contrapposto hip settle, gentle arm micro-sway
  const idle = makeClip('idle', 3.4, 25, {
    pelvis: (u) => [0, Math.sin(u * TAU) * 0.016, Math.sin(u * TAU) * 0.018],
    spine_01: (u) => [Math.sin(u * TAU) * 0.008, 0, -Math.sin(u * TAU) * 0.012],
    spine_02: (u) => [Math.sin(u * TAU - 0.3) * 0.012, 0, 0],
    spine_03: (u) => [Math.sin(u * TAU - 0.5) * 0.014, Math.sin(u * TAU) * 0.012, 0],
    neck_01: (u) => [Math.sin(u * TAU) * 0.008, 0, 0],
    head: (u) => [Math.sin(u * TAU - 0.4) * 0.012, Math.sin(u * TAU * 0.5) * 0.018, 0],
    upperarm_l: (u) => [Math.sin(u * TAU) * 0.018, 0, armRelaxL + Math.cos(u * TAU) * 0.012],
    upperarm_r: (u) => [-Math.sin(u * TAU) * 0.018, 0, armRelaxR - Math.cos(u * TAU) * 0.012],
    lowerarm_l: (u) => [-0.08 + Math.sin(u * TAU) * 0.015, 0, 0],
    lowerarm_r: (u) => [-0.08 - Math.sin(u * TAU) * 0.015, 0, 0],
    thigh_l: () => [-0.012, 0, legRelaxL],
    thigh_r: () => [0.01, 0, legRelaxR],
    calf_l: () => [0.024, 0, 0],
    calf_r: () => [0.012, 0, 0]
  });

  // 2. WALK: Grounded feminine mall stride with counter-rotating shoulders & smooth knee clearance
  const evalWalkLeg = (p: number, sideSign: number, relaxRoll: number) => {
    const s = Math.sin(p);
    const c = Math.cos(p);
    const swingBell = Math.max(0, c);
    const highKnee = Math.pow(Math.max(0, Math.cos(p - 0.3)), 1.35);
    const thighPitch = -(0.46 * s + 0.2 * highKnee) + 0.06;
    const thighRoll = relaxRoll + sideSign * (-0.016 - 0.014 * swingBell);
    const calfPitch =
      Math.pow(Math.max(0, Math.cos(p + 0.08)), 1.18) * 1.08 +
      Math.pow(Math.max(0, Math.sin(p - 0.35) * Math.max(0, -c)), 1.2) * 0.1;
    const footPitch =
      -0.28 * Math.pow(swingBell, 1.08) -
      0.16 * Math.pow(Math.max(0, s), 2.1) +
      0.22 * Math.pow(Math.max(0, -s), 1.8);
    return { thighPitch, thighRoll, calfPitch, footPitch };
  };

  const walk = makeClip('walk', 0.96, 29, {
    pelvis: (u) => {
      const s = Math.sin(u * TAU);
      return [0.015, 0.068 * s, 0.048 * s];
    },
    spine_01: (u) => [0.022, -0.032 * Math.sin(u * TAU), -0.026 * Math.sin(u * TAU)],
    spine_02: (u) => [0.018, -0.038 * Math.sin(u * TAU), -0.02 * Math.sin(u * TAU)],
    spine_03: (u) => [0.015, -0.034 * Math.sin(u * TAU), 0],
    upperarm_l: (u) => [-0.28 * Math.sin(u * TAU + Math.PI - 0.2), 0, armRelaxL],
    upperarm_r: (u) => [-0.28 * Math.sin(u * TAU - 0.2), 0, armRelaxR],
    lowerarm_l: (u) => [-0.12 - 0.18 * Math.max(0, Math.sin(u * TAU + Math.PI - 0.2)), 0, 0],
    lowerarm_r: (u) => [-0.12 - 0.18 * Math.max(0, Math.sin(u * TAU - 0.2)), 0, 0],
    thigh_l: (u) => {
      const k = evalWalkLeg(u * TAU, 1, legRelaxL);
      return [k.thighPitch, 0, k.thighRoll];
    },
    calf_l: (u) => [evalWalkLeg(u * TAU, 1, legRelaxL).calfPitch, 0, 0],
    foot_l: (u) => [evalWalkLeg(u * TAU, 1, legRelaxL).footPitch, 0, 0],
    thigh_r: (u) => {
      const k = evalWalkLeg(u * TAU + Math.PI, -1, legRelaxR);
      return [k.thighPitch, 0, k.thighRoll];
    },
    calf_r: (u) => [evalWalkLeg(u * TAU + Math.PI, -1, legRelaxR).calfPitch, 0, 0],
    foot_r: (u) => [evalWalkLeg(u * TAU + Math.PI, -1, legRelaxR).footPitch, 0, 0]
  });

  // 3. RUN: Athletic forward torso lean, deeper knee drive, bent pumping elbows
  const evalRunLeg = (p: number, sideSign: number, relaxRoll: number) => {
    const s = Math.sin(p);
    const c = Math.cos(p);
    const swingBell = Math.max(0, c);
    const thighPitch = -(0.68 * s + 0.28 * Math.pow(swingBell, 1.25)) + 0.1;
    const thighRoll = relaxRoll + sideSign * (-0.02 * swingBell);
    const calfPitch = Math.pow(Math.max(0, Math.cos(p + 0.12)), 1.1) * 1.48 + 0.12;
    const footPitch = -0.34 * swingBell + 0.32 * Math.max(0, -s);
    return { thighPitch, thighRoll, calfPitch, footPitch };
  };

  const run = makeClip('run', 0.66, 29, {
    pelvis: (u) => [0.055, 0.095 * Math.sin(u * TAU), 0.055 * Math.sin(u * TAU)],
    spine_01: (u) => [0.065, -0.05 * Math.sin(u * TAU), -0.03 * Math.sin(u * TAU)],
    spine_02: (u) => [0.055, -0.055 * Math.sin(u * TAU), 0],
    spine_03: (u) => [0.045, -0.05 * Math.sin(u * TAU), 0],
    neck_01: () => [-0.07, 0, 0],
    head: () => [-0.08, 0, 0],
    upperarm_l: (u) => [-0.54 * Math.sin(u * TAU + Math.PI - 0.15) - 0.08, 0, armRelaxL],
    upperarm_r: (u) => [-0.54 * Math.sin(u * TAU - 0.15) - 0.08, 0, armRelaxR],
    lowerarm_l: (u) => [-0.72 - 0.26 * Math.max(0, Math.sin(u * TAU + Math.PI)), 0, 0],
    lowerarm_r: (u) => [-0.72 - 0.26 * Math.max(0, Math.sin(u * TAU)), 0, 0],
    thigh_l: (u) => {
      const k = evalRunLeg(u * TAU, 1, legRelaxL);
      return [k.thighPitch, 0, k.thighRoll];
    },
    calf_l: (u) => [evalRunLeg(u * TAU, 1, legRelaxL).calfPitch, 0, 0],
    foot_l: (u) => [evalRunLeg(u * TAU, 1, legRelaxL).footPitch, 0, 0],
    thigh_r: (u) => {
      const k = evalRunLeg(u * TAU + Math.PI, -1, legRelaxR);
      return [k.thighPitch, 0, k.thighRoll];
    },
    calf_r: (u) => [evalRunLeg(u * TAU + Math.PI, -1, legRelaxR).calfPitch, 0, 0],
    foot_r: (u) => [evalRunLeg(u * TAU + Math.PI, -1, legRelaxR).footPitch, 0, 0]
  });

  // 4. LOOK AROUND: Curious mall window-shopping torso & shoulder pan
  const look_around = makeClip('look_around', 4.2, 31, {
    pelvis: (u) => [0, Math.sin(u * TAU) * 0.04, Math.sin(u * TAU * 0.5) * 0.022],
    spine_01: (u) => [0.01, Math.sin(u * TAU) * 0.055, 0],
    spine_02: (u) => [0.012, Math.sin(u * TAU) * 0.075, 0],
    spine_03: (u) => [0.015, Math.sin(u * TAU) * 0.095, Math.sin(u * TAU) * 0.02],
    neck_01: (u) => [-0.02 * Math.sin(u * TAU * 2), Math.sin(u * TAU) * 0.14, 0],
    head: (u) => [-0.03 * Math.sin(u * TAU * 2), Math.sin(u * TAU) * 0.24, Math.sin(u * TAU) * 0.035],
    upperarm_l: (u) => [0.03 * Math.sin(u * TAU), 0, armRelaxL],
    upperarm_r: (u) => [-0.03 * Math.sin(u * TAU), 0, armRelaxR],
    lowerarm_l: () => [-0.1, 0, 0],
    lowerarm_r: () => [-0.1, 0, 0],
    thigh_l: () => [-0.012, 0, legRelaxL],
    thigh_r: () => [0.012, 0, legRelaxR]
  });

  // 5. UPPER-BODY GESTURE: Expressive boutique browsing hand/forearm gesture
  const upper_body_gesture = makeClip('upper_body_gesture', 3.2, 27, {
    pelvis: (u) => [0, 0.02 * Math.sin(u * Math.PI), 0.022 * Math.sin(u * Math.PI)],
    spine_02: (u) => [0.015 * Math.sin(u * Math.PI), 0.045 * Math.sin(u * Math.PI), 0],
    spine_03: (u) => [0.02 * Math.sin(u * Math.PI), 0.065 * Math.sin(u * Math.PI), -0.02 * Math.sin(u * Math.PI)],
    upperarm_l: (u) => {
      const env = Math.sin(u * Math.PI);
      return [-0.36 * env, 0.12 * env, armRelaxL - 0.08 * env];
    },
    lowerarm_l: (u) => {
      const env = Math.sin(u * Math.PI);
      const wave = Math.sin(u * TAU * 1.5) * 0.08 * env;
      return [-0.78 * env + wave, -0.18 * env, 0];
    },
    hand_l: (u) => {
      const env = Math.sin(u * Math.PI);
      return [0.12 * env, 0, Math.sin(u * TAU * 2) * 0.1 * env];
    },
    upperarm_r: () => [0.02, 0, armRelaxR],
    lowerarm_r: () => [-0.1, 0, 0],
    thigh_l: () => [-0.01, 0, legRelaxL],
    thigh_r: () => [0.01, 0, legRelaxR]
  });

  return { idle, walk, run, look_around, upper_body_gesture };
}

function findMatchingEmbeddedClip(
  clips: THREE.AnimationClip[],
  state: ProtagonistAnimState
): THREE.AnimationClip | null {
  if (!clips || clips.length === 0) return null;
  const patterns: Record<ProtagonistAnimState, RegExp> = {
    idle: /idle|stand|breathe|wait/i,
    walk: /walk|stroll|locomotion/i,
    run: /run|sprint|jog/i,
    look_around: /look|scan|search|around/i,
    upper_body_gesture: /gesture|wave|talk|browse|interact/i
  };
  const re = patterns[state];
  return clips.find((c) => re.test(c.name)) ?? null;
}

export class ProtagonistController {
  private readonly maxCacheSize: number;
  private readonly cache = new Map<string, PreparedProtagonistEntry>();
  private readonly lruOrder: string[] = [];
  private readonly loadingPromises = new Map<string, Promise<PreparedProtagonistEntry | null>>();

  private activeId: string = 'kjj';
  private activeEntry: PreparedProtagonistEntry | null = null;
  private hostGroup: THREE.Group | null = null;
  private worldOverlayGroup: THREE.Group | null = null;

  // Grounding contact shadow plane (y = deckY + 0.01) & zone-adaptive camera-aligned rim light
  private readonly shadowTexture: THREE.CanvasTexture;
  private readonly shadowGeometry: THREE.PlaneGeometry;
  private readonly shadowMaterial: THREE.MeshBasicMaterial;
  public readonly contactShadowMesh: THREE.Mesh;
  public readonly rimLight: THREE.PointLight;

  // Smoothed procedural look-at state (radians in character local space)
  private currentLookYaw = 0;
  private currentLookPitch = 0;
  private currentLookWeight = 1;
  private idleTimerSec = 0;
  private nextIdleVariantAtSec = 5.5;

  // Cached external bone references when layering look-at onto Kjjm's studio rig
  private cachedExternalRoot: THREE.Object3D | null = null;
  private cachedExternalNeck: THREE.Bone | null = null;
  private cachedExternalHead: THREE.Bone | null = null;
  private cachedExternalSpine3: THREE.Bone | null = null;

  constructor(maxCachedCharacters: number = MAX_CACHED_PROTAGONISTS) {
    this.maxCacheSize = Math.max(1, maxCachedCharacters);

    this.shadowTexture = createSoftRadialShadowTexture();
    this.shadowGeometry = new THREE.PlaneGeometry(1.06, 0.88);
    this.shadowMaterial = new THREE.MeshBasicMaterial({
      map: this.shadowTexture,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8
    });
    this.contactShadowMesh = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
    this.contactShadowMesh.name = 'protagonist-contact-blob-shadow';
    this.contactShadowMesh.userData.occlusionExempt = true;
    this.contactShadowMesh.rotation.x = -Math.PI / 2;
    this.contactShadowMesh.renderOrder = 16;
    this.contactShadowMesh.frustumCulled = false;

    this.rimLight = new THREE.PointLight('#cde6ff', 0.45, 4.4, 2.0);
    this.rimLight.name = 'protagonist-zone-rim-light';
    this.rimLight.userData.__essentialCinematicLight = true;
    this.rimLight.castShadow = false;
  }

  /** Attaches the protagonist character mount & world grounding/rim-light overlay group. */
  public attachToScene(characterMountGroup: THREE.Group, sceneOverlayParent: THREE.Object3D): void {
    this.hostGroup = characterMountGroup;
    if (!this.worldOverlayGroup) {
      this.worldOverlayGroup = new THREE.Group();
      this.worldOverlayGroup.name = 'protagonist-grounding-and-rim-overlay';
      this.worldOverlayGroup.userData.occlusionExempt = true;
      this.worldOverlayGroup.add(this.contactShadowMesh);
      this.worldOverlayGroup.add(this.rimLight);
    }
    if (this.worldOverlayGroup.parent !== sceneOverlayParent) {
      sceneOverlayParent.add(this.worldOverlayGroup);
    }
  }

  public getActiveCharacterId(): string {
    return this.activeId;
  }

  public getCachedCharacterIds(): ReadonlyArray<string> {
    return this.lruOrder;
  }

  /**
   * Switches the active protagonist `.glb` model with a strict 2-slot LRU VRAM cache.
   * Cleanly disposes evicted characters' geometries, materials, textures, and AnimationMixer data.
   */
  public async switchCharacter(
    characterId: string,
    options?: { mountStandaloneModel?: boolean }
  ): Promise<PreparedProtagonistEntry | null> {
    const spec = getProtagonistSpec(characterId);
    this.activeId = spec.id;
    const shouldMountModel =
      options?.mountStandaloneModel ?? !spec.usesBespokeStudioRigInMall;

    // Detach previous mounted model from hostGroup without disposing if still within 2-slot LRU budget
    if (this.activeEntry && this.activeEntry.id !== spec.id) {
      if (this.activeEntry.container.parent) {
        this.activeEntry.container.parent.remove(this.activeEntry.container);
      }
      this.activeEntry = null;
    }

    // If Kjjm uses her bespoke studio rig in the mall, mark her slot in LRU & enforce 2-slot budget
    if (!shouldMountModel) {
      this.touchLru(spec.id);
      this.enforceLruBudget(spec.id);
      getSharedGpuMemoryMonitor().recordEvent('protagonist_switch', spec.id);
      return null;
    }

    let entry = this.cache.get(spec.id) ?? null;
    if (!entry) {
      entry = await this.loadAndPrepareEntry(spec);
    }
    if (!entry || this.activeId !== spec.id) {
      return entry;
    }

    this.touchLru(spec.id);
    this.enforceLruBudget(spec.id);

    this.activeEntry = entry;
    if (this.hostGroup && entry.container.parent !== this.hostGroup) {
      this.hostGroup.add(entry.container);
    }
    this.transitionToState('idle', 0.18);
    getSharedGpuMemoryMonitor().recordEvent('protagonist_switch', spec.id);
    return entry;
  }

  private touchLru(id: string): void {
    const idx = this.lruOrder.indexOf(id);
    if (idx !== -1) {
      this.lruOrder.splice(idx, 1);
    }
    this.lruOrder.push(id);
    const entry = this.cache.get(id);
    if (entry) {
      entry.lastUsedAt = performance.now();
    }
  }

  private enforceLruBudget(protectedActiveId: string): void {
    while (this.lruOrder.length > this.maxCacheSize) {
      const candidateIdx = this.lruOrder.findIndex((id) => id !== protectedActiveId);
      if (candidateIdx === -1) break;
      const evictedId = this.lruOrder.splice(candidateIdx, 1)[0];
      const evictedEntry = this.cache.get(evictedId);
      if (evictedEntry) {
        this.cache.delete(evictedId);
        this.disposeEntryResources(evictedEntry);
      } else {
        const evictedSpec = PROTAGONIST_REGISTRY.get(evictedId);
        if (evictedSpec) {
          const escaped = evictedSpec.modelUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          evictSafeGltfCacheMatching([new RegExp(escaped)]);
        }
      }
    }
  }

  private async loadAndPrepareEntry(
    spec: SelectableProtagonistSpec
  ): Promise<PreparedProtagonistEntry | null> {
    const existingPromise = this.loadingPromises.get(spec.id);
    if (existingPromise) return existingPromise;

    const loadTask = (async (): Promise<PreparedProtagonistEntry | null> => {
      let gltf = await preloadSafeGLTF(spec.modelUrl);
      if (!gltf && spec.fallbackModelUrl) {
        gltf = await preloadSafeGLTF(spec.fallbackModelUrl);
      }
      if (!gltf || !gltf.scene) return null;

      const modelRoot = SkeletonUtils.clone(gltf.scene) as THREE.Group;
      modelRoot.position.set(0, 0, 0);
      modelRoot.rotation.set(0, 0, 0);
      modelRoot.scale.set(1, 1, 1);

      const ownedGeometries = new Set<THREE.BufferGeometry>();
      const ownedMaterials = new Set<THREE.Material>();
      const ownedTextures = new Set<THREE.Texture>();

      // Clone per-protagonist geometries & materials for clean independent disposal,
      // and calibrate PBR colorSpace / culling for mobile 60 FPS
      modelRoot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = true;

        if (mesh.geometry) {
          const clonedGeo = mesh.geometry.clone();
          mesh.geometry = clonedGeo;
          ownedGeometries.add(clonedGeo);
        }

        const cloneAndTrackMat = (m: THREE.Material): THREE.Material => {
          const cm = m.clone();
          ownedMaterials.add(cm);
          calibrateMaterialTextureSlots(cm);
          const std = cm as THREE.MeshStandardMaterial;
          if (typeof std.roughness === 'number') {
            std.roughness = THREE.MathUtils.clamp(std.roughness, 0.28, 0.92);
          }
          if (typeof std.metalness === 'number') {
            std.metalness = Math.min(std.metalness, 0.25);
          }
          const rec = cm as unknown as Record<string, unknown>;
          for (const slot of TEXTURE_SLOTS) {
            const tex = rec[slot];
            if (tex && (tex as THREE.Texture).isTexture) {
              ownedTextures.add(tex as THREE.Texture);
            }
          }
          return cm;
        };

        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(cloneAndTrackMat);
        } else if (mesh.material) {
          mesh.material = cloneAndTrackMat(mesh.material);
        }
      });

      // 1. Normalize height scale & center bottom-foot pivot at (0, 0, 0)
      modelRoot.updateMatrixWorld(true);
      const bounds = new THREE.Box3();
      const vtx = new THREE.Vector3();
      modelRoot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return;
        const pos = mesh.geometry.attributes.position;
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 600));
        for (let i = 0; i < pos.count; i += step) {
          vtx.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          bounds.expandByPoint(vtx);
        }
      });

      if (!bounds.isEmpty()) {
        const rawHeight = Math.max(0.25, bounds.max.y - bounds.min.y);
        const normScale = THREE.MathUtils.clamp(spec.targetHeightM / rawHeight, 0.005, 25.0);
        const centerX = (bounds.min.x + bounds.max.x) * 0.5;
        const centerZ = (bounds.min.z + bounds.max.z) * 0.5;
        modelRoot.scale.setScalar(normScale);
        modelRoot.position.set(
          -centerX * normScale,
          -bounds.min.y * normScale,
          -centerZ * normScale
        );
      }

      const container = new THREE.Group();
      container.name = `protagonist-instance-${spec.id}`;
      container.userData.occlusionExempt = true;
      container.add(modelRoot);
      container.updateMatrixWorld(true);

      // 2. Calibrate character-space bone dictionary
      const rootQuatInv = new THREE.Quaternion();
      container.getWorldQuaternion(rootQuatInv).invert();
      const rig: Record<string, RigBoneCalibration> = {};

      modelRoot.traverse((obj) => {
        if (!(obj as THREE.Bone).isBone) return;
        const bone = obj as THREE.Bone;
        for (const [canonicalKey, regex] of Object.entries(BONE_ALIASES)) {
          if (!rig[canonicalKey] && regex.test(bone.name)) {
            const parentCharQuat = new THREE.Quaternion();
            if (bone.parent) {
              bone.parent.getWorldQuaternion(parentCharQuat);
              parentCharQuat.premultiply(rootQuatInv);
            }
            rig[canonicalKey] = {
              bone,
              restLocalQuat: bone.quaternion.clone(),
              parentCharQuat: parentCharQuat.clone(),
              parentCharQuatInv: parentCharQuat.clone().invert()
            };
          }
        }
      });

      // Measure A-pose / T-pose limb abduction so synthesized clips hang naturally
      const armRelaxL = measureLimbRelaxRoll(rig.upperarm_l, rig.lowerarm_l, true, 0.11);
      const armRelaxR = measureLimbRelaxRoll(rig.upperarm_r, rig.lowerarm_r, false, 0.11);
      const legRelaxL = measureLimbRelaxRoll(rig.thigh_l, rig.calf_l, true, 0.03);
      const legRelaxR = measureLimbRelaxRoll(rig.thigh_r, rig.calf_r, false, 0.03);

      // 3. Bind embedded AnimationClips + synthesized fallback multi-part clips to AnimationMixer
      const synthesized = buildSynthesizedProtagonistClips(
        rig,
        armRelaxL,
        armRelaxR,
        legRelaxL,
        legRelaxR
      );
      const embeddedClips = gltf.animations ?? [];
      const mixer = new THREE.AnimationMixer(container);

      const states: ProtagonistAnimState[] = [
        'idle',
        'walk',
        'run',
        'look_around',
        'upper_body_gesture'
      ];
      const actions = {} as Record<ProtagonistAnimState, THREE.AnimationAction>;
      for (const st of states) {
        const clip = findMatchingEmbeddedClip(embeddedClips, st) ?? synthesized[st];
        const action = mixer.clipAction(clip);
        action.enabled = true;
        action.setLoop(THREE.LoopRepeat, Infinity);
        actions[st] = action;
      }

      actions.idle.reset().setEffectiveWeight(1).play();

      const prepared: PreparedProtagonistEntry = {
        id: spec.id,
        spec,
        container,
        modelRoot,
        mixer,
        actions,
        activeState: 'idle',
        rig,
        ownedGeometries,
        ownedMaterials,
        ownedTextures,
        lastUsedAt: performance.now()
      };
      this.cache.set(spec.id, prepared);
      return prepared;
    })().finally(() => {
      this.loadingPromises.delete(spec.id);
    });

    this.loadingPromises.set(spec.id, loadTask);
    return loadTask;
  }

  /** Smoothly cross-fades the active protagonist's `THREE.AnimationMixer` to `nextState`. */
  public transitionToState(nextState: ProtagonistAnimState, fadeDurationSec: number = 0.28): void {
    const entry = this.activeEntry;
    if (!entry || entry.activeState === nextState) return;

    const prevAction = entry.actions[entry.activeState];
    const nextAction = entry.actions[nextState];
    if (!nextAction) return;

    nextAction.enabled = true;
    nextAction.reset();
    nextAction.setEffectiveWeight(1.0);
    nextAction.play();

    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeDurationSec, false);
    }
    entry.activeState = nextState;
  }

  /**
   * Full 60-FPS priority update:
   * - Updates skeletal `THREE.AnimationMixer` & smooth `crossFadeTo` locomotion/idle transitions
   * - Applies procedural head & neck look-at toward nearby Mall POIs or camera look direction
   * - Updates grounded `y = 0.01` radial-gradient blob shadow & zone-adaptive camera rim light
   */
  public update(ctx: ProtagonistUpdateContext): void {
    const dt = Math.min(ctx.dt, 0.05);

    // 1. Update dedicated AnimationMixer & automatic multi-part idle/locomotion cross-fades
    const entry = this.activeEntry;
    if (entry) {
      entry.container.visible = ctx.isGroundedOnFoot;
      let desiredState: ProtagonistAnimState = 'idle';
      let timeScale = 1.0;

      if (!ctx.isGroundedOnFoot) {
        desiredState = 'idle';
        this.idleTimerSec = 0;
      } else if (ctx.moveSpeed > 3.25) {
        desiredState = 'run';
        timeScale = THREE.MathUtils.clamp(ctx.moveSpeed / 4.2, 0.82, 1.32);
        this.idleTimerSec = 0;
      } else if (ctx.moveSpeed > 0.12) {
        desiredState = 'walk';
        timeScale = THREE.MathUtils.clamp(ctx.moveSpeed / 1.95, 0.72, 1.38);
        this.idleTimerSec = 0;
      } else {
        this.idleTimerSec += dt;
        if (this.idleTimerSec >= this.nextIdleVariantAtSec) {
          const cyclePhase = this.idleTimerSec - this.nextIdleVariantAtSec;
          if (cyclePhase < 3.6) {
            desiredState =
              Math.floor(this.nextIdleVariantAtSec) % 2 === 0
                ? 'look_around'
                : 'upper_body_gesture';
          } else {
            this.nextIdleVariantAtSec = this.idleTimerSec + 5.0 + ((ctx.elapsedTime * 1.7) % 3.5);
            desiredState = 'idle';
          }
        }
      }

      if (desiredState !== entry.activeState) {
        this.transitionToState(desiredState, desiredState === 'idle' ? 0.34 : 0.24);
      }
      entry.actions[entry.activeState].setEffectiveTimeScale(timeScale);
      entry.mixer.update(dt);
    }

    // 2. Procedural Head & Neck Look-At toward nearby Points of Interest or Camera Look Direction
    this.updateProceduralHeadNeckLookAt(ctx, dt);

    // 3. Grounded Soft Radial-Gradient Blob Shadow directly beneath feet (y = deckY + 0.01)
    this.updateContactShadow(ctx);

    // 4. Subtle Camera-Aligned Rim Light adapted to the active 7-Zone color temperature
    this.updateZoneCameraRimLight(ctx, dt);
  }

  private resolveExternalHeadNeckBones(root: THREE.Object3D | null | undefined): {
    neck: THREE.Bone | null;
    head: THREE.Bone | null;
    spine3: THREE.Bone | null;
  } {
    if (!root) {
      return { neck: null, head: null, spine3: null };
    }
    if (
      this.cachedExternalRoot === root &&
      this.cachedExternalHead &&
      this.cachedExternalHead.parent
    ) {
      return {
        neck: this.cachedExternalNeck,
        head: this.cachedExternalHead,
        spine3: this.cachedExternalSpine3
      };
    }

    let foundNeck: THREE.Bone | null = null;
    let foundHead: THREE.Bone | null = null;
    let foundSpine3: THREE.Bone | null = null;
    root.traverse((obj) => {
      if (!(obj as THREE.Bone).isBone) return;
      const b = obj as THREE.Bone;
      if (!foundNeck && BONE_ALIASES.neck_01.test(b.name)) foundNeck = b;
      else if (!foundHead && BONE_ALIASES.head.test(b.name)) foundHead = b;
      else if (!foundSpine3 && BONE_ALIASES.spine_03.test(b.name)) foundSpine3 = b;
    });

    this.cachedExternalRoot = root;
    this.cachedExternalNeck = foundNeck;
    this.cachedExternalHead = foundHead;
    this.cachedExternalSpine3 = foundSpine3;
    return { neck: foundNeck, head: foundHead, spine3: foundSpine3 };
  }

  private updateProceduralHeadNeckLookAt(ctx: ProtagonistUpdateContext, dt: number): void {
    const activeWeightTarget =
      ctx.suppressLookAt || !ctx.isGroundedOnFoot || ctx.moveSpeed > 3.2
        ? 0
        : ctx.moveSpeed > 1.5
          ? 0.35
          : 1.0;

    this.currentLookWeight = THREE.MathUtils.damp(
      this.currentLookWeight,
      activeWeightTarget,
      6.5,
      dt
    );

    const headY = ctx.worldY + 1.48;
    const charFwdX = Math.sin(ctx.rotY);
    const charFwdZ = Math.cos(ctx.rotY);

    let desiredYaw = 0;
    let desiredPitch = 0;
    let hasValidFrontTarget = false;

    // Priority A: Nearest Mall Point of Interest strictly inside the character's FRONT ±62° cone (dotFwd > 0.47)
    if (ctx.worldY < 2.8 && !ctx.insideVilla && ctx.moveSpeed < 2.2) {
      let bestScore = Infinity;
      for (let i = 0; i < MALL_POINTS_OF_INTEREST.length; i++) {
        const poi = MALL_POINTS_OF_INTEREST[i];
        const dx = poi.x - ctx.worldX;
        const dz = poi.z - ctx.worldZ;
        const distSq = dx * dx + dz * dz;
        if (distSq > poi.radius * poi.radius || distSq < 0.85) continue;
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const dotFwd = nx * charFwdX + nz * charFwdZ;
        // Strictly ignore POIs behind or far to the side so the neck NEVER twists backward!
        if (dotFwd < 0.47) continue;
        const score = dist * (1.3 - dotFwd * 0.45);
        if (score < bestScore) {
          bestScore = score;
          let rel = Math.atan2(nx, nz) - ctx.rotY;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          const elev = THREE.MathUtils.clamp((poi.y - headY) / Math.max(1.4, dist), -0.25, 0.25);
          desiredYaw = rel;
          desiredPitch = -elev;
          hasValidFrontTarget = true;
        }
      }
    }

    // Priority B: Subtle glance toward camera lens (when camera is in front) or camera forward view (when camera is behind)
    if (!hasValidFrontTarget) {
      const toCamX = liveOrbitCameraState.camX - ctx.worldX;
      const toCamZ = liveOrbitCameraState.camZ - ctx.worldZ;
      const toCamHoriz = Math.hypot(toCamX, toCamZ) || 1;
      const camInFrontDot = (toCamX / toCamHoriz) * charFwdX + (toCamZ / toCamHoriz) * charFwdZ;
      const camLookSameWayDot =
        liveOrbitCameraState.lookDirX * charFwdX + liveOrbitCameraState.lookDirZ * charFwdZ;

      if (ctx.moveSpeed < 0.15 && camInFrontDot > 0.50) {
        // Camera is in front (±60°) of idling protagonist: subtle friendly glance toward lens
        let rel = Math.atan2(toCamX / toCamHoriz, toCamZ / toCamHoriz) - ctx.rotY;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        const elev = THREE.MathUtils.clamp(
          (liveOrbitCameraState.camY - headY) / Math.max(1.3, toCamHoriz),
          -0.22,
          0.22
        );
        desiredYaw = rel;
        desiredPitch = -elev;
        hasValidFrontTarget = true;
      } else if (camLookSameWayDot > 0.50) {
        // Camera is behind protagonist looking forward (±60°): subtle glance along camera aim
        let rel =
          Math.atan2(liveOrbitCameraState.lookDirX, liveOrbitCameraState.lookDirZ) - ctx.rotY;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        desiredYaw = rel;
        desiredPitch = -THREE.MathUtils.clamp(liveOrbitCameraState.lookDirY * 0.45, -0.20, 0.20);
        hasValidFrontTarget = true;
      }
      // When camera orbits sideways (between front and rear 60° cones), desiredYaw/desiredPitch stay 0 (relaxed forward!)
    }

    // Smooth cosine falloff near ±62° cone edge + strict anatomical cap (±0.36 rad ≈ ±20.6° total!)
    const coneFade =
      Math.abs(desiredYaw) < 1.12
        ? Math.cos((Math.abs(desiredYaw) / 1.12) * (Math.PI * 0.5))
        : 0;
    const breathMicroYaw = Math.sin(ctx.elapsedTime * 0.85) * 0.016;
    const breathMicroPitch = Math.cos(ctx.elapsedTime * 0.68) * 0.010;

    const clampedYaw =
      THREE.MathUtils.clamp(desiredYaw * 0.55 * coneFade + breathMicroYaw, -0.36, 0.36) *
      this.currentLookWeight;
    const clampedPitch =
      THREE.MathUtils.clamp(desiredPitch * 0.55 * coneFade + breathMicroPitch, -0.18, 0.18) *
      this.currentLookWeight;

    this.currentLookYaw = THREE.MathUtils.damp(this.currentLookYaw, clampedYaw, 5.5, dt);
    this.currentLookPitch = THREE.MathUtils.damp(this.currentLookPitch, clampedPitch, 5.5, dt);

    // 1) If base mesh is hosted by PlayerCharacter (Kjjm), publish offset directly to her slerp solver (ZERO accumulation!)
    if (!this.activeEntry) {
      liveProtagonistLookOffset.yaw = this.currentLookYaw;
      liveProtagonistLookOffset.pitch = this.currentLookPitch;
      return;
    }

    // 2) Standalone AnimationMixer character: mixer.update(dt) just wrote fresh keyframe quaternions this frame,
    //    so applying a single post-mixer delta across spine_03 (12%), neck_01 (33%), head (55%) never accumulates!
    liveProtagonistLookOffset.yaw = 0;
    liveProtagonistLookOffset.pitch = 0;

    if (
      Math.abs(this.currentLookYaw) < 0.001 &&
      Math.abs(this.currentLookPitch) < 0.001
    ) {
      return;
    }

    const neckBone = this.activeEntry.rig.neck_01?.bone ?? null;
    const headBone = this.activeEntry.rig.head?.bone ?? null;
    const spine3Bone = this.activeEntry.rig.spine_03?.bone ?? null;

    const applyPostMixerBoneLook = (
      bone: THREE.Bone | null,
      yawShare: number,
      pitchShare: number
    ) => {
      if (!bone || !bone.parent) return;
      const rightX = Math.cos(ctx.rotY);
      const rightZ = -Math.sin(ctx.rotY);
      _tmpVecA.set(0, 1, 0);
      _tmpQuatA.setFromAxisAngle(_tmpVecA, this.currentLookYaw * yawShare);

      _tmpVecB.set(rightX, 0, rightZ);
      _tmpQuatC.setFromAxisAngle(_tmpVecB, this.currentLookPitch * pitchShare);
      _tmpQuatA.multiply(_tmpQuatC);

      bone.parent.getWorldQuaternion(_tmpQuatD);
      _tmpQuatB.copy(_tmpQuatD).invert().multiply(_tmpQuatA).multiply(_tmpQuatD);
      bone.quaternion.premultiply(_tmpQuatB);
    };

    applyPostMixerBoneLook(spine3Bone, 0.12, 0.10);
    applyPostMixerBoneLook(neckBone, 0.33, 0.35);
    applyPostMixerBoneLook(headBone, 0.55, 0.55);
  }

  private updateContactShadow(ctx: ProtagonistUpdateContext): void {
    if (ctx.hideContactShadow) {
      this.contactShadowMesh.visible = false;
      return;
    }

    const deckY =
      ctx.insideVilla
        ? 36.0
        : ctx.worldY > 12.5
          ? FLOOR4_DECK_Y
          : ctx.worldY > 2.8
            ? FLOOR2_DECK_Y
            : 0;
    const heightAboveFloor = Math.max(0, ctx.worldY - deckY);
    if (heightAboveFloor > 0.85) {
      this.contactShadowMesh.visible = false;
      return;
    }

    this.contactShadowMesh.visible = true;
    // Place cleanly at +0.028m above deck/tile overlay so glossy & raised shop floors (y = 0.015..0.024) NEVER depth-occlude the foot shadow!
    const surfaceBaseY = heightAboveFloor < 0.16 ? Math.max(deckY, ctx.worldY) : deckY;

    // Sample dynamic multi-lamp shadow vector & brightness from shop ceiling spots, golden pendant lamps & shelf lights
    const lampSample: SampledLampShadowResult = sampleMallLampShadowAndLight(
      ctx.worldX,
      surfaceBaseY,
      ctx.worldZ
    );
    const dirBlend =
      ctx.worldY <= 2.8 && !ctx.insideVilla
        ? THREE.MathUtils.clamp(lampSample.lampConeStrength * 1.15, 0, 1)
        : 0;

    this.contactShadowMesh.position.set(
      ctx.worldX + lampSample.offsetX * dirBlend,
      surfaceBaseY + 0.028,
      ctx.worldZ + lampSample.offsetZ * dirBlend
    );
    const shadowRotZ =
      dirBlend > 0.12 ? -lampSample.angleY : -ctx.rotY;
    this.contactShadowMesh.rotation.set(-Math.PI / 2, 0, shadowRotZ);

    // Evaluate floor reflectivity / brightness & overhead spotlight strength at player's position
    const zoneId = resolveActiveCinematicZone(
      ctx.worldX,
      ctx.worldY,
      ctx.worldZ,
      ctx.insideVilla
    );
    let lightAndGlossFactor = lampSample.shadowOpacity;
    if (
      zoneId === 'zone1_showcase' ||
      zoneId === 'zone2_atrium' ||
      zoneId === 'zone6_winmart' ||
      zoneId === 'zone7_beauty' ||
      zoneId === 'villa_interior'
    ) {
      lightAndGlossFactor = Math.max(lightAndGlossFactor, 0.56);
    }
    if (ctx.worldY > 2.8 || ctx.insideVilla) {
      lightAndGlossFactor = Math.max(lightAndGlossFactor, 0.72);
    }

    const fade = THREE.MathUtils.clamp(1.0 - heightAboveFloor / 0.85, 0, 1);
    const stridePulse =
      ctx.moveSpeed > 0.15 ? 1.0 + Math.sin(ctx.elapsedTime * 9.5) * 0.045 : 1.0;
    const spread = (1.0 + heightAboveFloor * 0.42) * stridePulse;
    const stretchFactor = THREE.MathUtils.lerp(1.0, lampSample.stretch, dirBlend);
    this.contactShadowMesh.scale.set(spread, spread * stretchFactor, 1);
    this.shadowMaterial.opacity = lightAndGlossFactor * fade * fade;
  }

  private updateZoneCameraRimLight(ctx: ProtagonistUpdateContext, dt: number): void {
    // Position rim light behind protagonist along the camera -> protagonist view vector
    const awayX = ctx.worldX - liveOrbitCameraState.camX;
    const awayZ = ctx.worldZ - liveOrbitCameraState.camZ;
    const awayLen = Math.hypot(awayX, awayZ) || 1;
    const rimDist = 1.38;

    this.rimLight.position.set(
      ctx.worldX + (awayX / awayLen) * rimDist,
      ctx.worldY + 1.52,
      ctx.worldZ + (awayZ / awayLen) * rimDist
    );

    const zoneId = resolveActiveCinematicZone(
      ctx.worldX,
      ctx.worldY,
      ctx.worldZ,
      ctx.insideVilla
    );
    const targetIntensity = sampleZoneProtagonistRimPalette(zoneId, _tmpRimColor);
    const blend = 1 - Math.exp(-dt * 3.2);
    this.rimLight.color.lerp(_tmpRimColor, blend);
    this.rimLight.intensity = THREE.MathUtils.lerp(
      this.rimLight.intensity,
      targetIntensity,
      blend
    );
  }

  private disposeEntryResources(entry: PreparedProtagonistEntry): void {
    entry.mixer.stopAllAction();
    entry.mixer.uncacheRoot(entry.container);
    if (entry.container.parent) {
      entry.container.parent.remove(entry.container);
    }

    // Collect textures still used by remaining cached protagonists so shared maps are never prematurely freed
    const retainedTextures = new Set<THREE.Texture>();
    for (const other of this.cache.values()) {
      if (other.id === entry.id) continue;
      for (const tex of other.ownedTextures) {
        retainedTextures.add(tex);
      }
    }

    for (const geo of entry.ownedGeometries) {
      geo.dispose();
    }
    entry.ownedGeometries.clear();

    for (const mat of entry.ownedMaterials) {
      mat.dispose();
    }
    entry.ownedMaterials.clear();

    for (const tex of entry.ownedTextures) {
      if (!retainedTextures.has(tex)) {
        tex.dispose();
      }
    }
    entry.ownedTextures.clear();

    const escaped = entry.spec.modelUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    evictSafeGltfCacheMatching([new RegExp(escaped)]);
    getSharedGpuMemoryMonitor().recordEvent('protagonist_lru_evict', entry.id);
  }

  public dispose(): void {
    for (const entry of this.cache.values()) {
      this.disposeEntryResources(entry);
    }
    this.cache.clear();
    this.lruOrder.length = 0;
    this.activeEntry = null;

    if (this.worldOverlayGroup?.parent) {
      this.worldOverlayGroup.parent.remove(this.worldOverlayGroup);
    }
    this.shadowGeometry.dispose();
    this.shadowMaterial.dispose();
    this.shadowTexture.dispose();
  }
}

let sharedProtagonistController: ProtagonistController | null = null;

export function getSharedProtagonistController(): ProtagonistController {
  if (!sharedProtagonistController) {
    sharedProtagonistController = new ProtagonistController(MAX_CACHED_PROTAGONISTS);
  }
  return sharedProtagonistController;
}

/**
 * React Three Fiber Host Component (`ProtagonistControllerHost`):
 * Mounts immediately after `<PlayerCharacter />` so its 60-FPS `useFrame` hook
 * layers procedural head/neck look-at, AnimationMixer multi-part clips,
 * `y = 0.01` soft radial contact shadow, and 7-Zone camera-aligned rim lighting
 * cleanly onto the live protagonist without any JSX overhead.
 */
export function ProtagonistControllerHost(): null {
  const scene = useThree((s) => s.scene);
  const selectedCharacterId = useGameStore((s) => s.selectedCharacterId);
  const controllerRef = useRef<ProtagonistController | null>(null);
  const prevPosRef = useRef<{ x: number; z: number; initialized: boolean }>({
    x: 0,
    z: 0,
    initialized: false
  });
  const smoothedSpeedRef = useRef(0);
  const mountParentRef = useRef<THREE.Group | null>(null);

  if (!controllerRef.current) {
    controllerRef.current = getSharedProtagonistController();
  }

  useEffect(() => {
    const ctrl = controllerRef.current!;
    const playerGroup = scene.getObjectByName('playerCharacter') as THREE.Group | null;
    if (playerGroup) {
      // Attach inside the sport-gear lift child group if present, else playerCharacter root
      const innerLiftGroup =
        (playerGroup.getObjectByName('protagonist-gear-lift-group') as THREE.Group | null) ??
        playerGroup;
      mountParentRef.current = innerLiftGroup;
      ctrl.attachToScene(innerLiftGroup, scene);
    } else {
      const fallbackMount = new THREE.Group();
      mountParentRef.current = fallbackMount;
      ctrl.attachToScene(fallbackMount, scene);
    }
    void ctrl.switchCharacter(selectedCharacterId);
  }, [scene, selectedCharacterId]);

  useFrame((state, rawDelta) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;

    // Late-bind if PlayerCharacter finished Suspense mount after initial effect
    const playerGroup = scene.getObjectByName('playerCharacter') as THREE.Group | null;
    if (playerGroup) {
      const innerLiftGroup =
        (playerGroup.getObjectByName('protagonist-gear-lift-group') as THREE.Group | null) ??
        playerGroup;
      if (mountParentRef.current !== innerLiftGroup) {
        mountParentRef.current = innerLiftGroup;
        ctrl.attachToScene(innerLiftGroup, scene);
        void ctrl.switchCharacter(useGameStore.getState().selectedCharacterId);
      }
    }

    const dt = Math.min(rawDelta, 0.05);
    const px = livePlayerTransform.x;
    const py = livePlayerTransform.y;
    const pz = livePlayerTransform.z;
    const rotY = livePlayerTransform.rotY;

    let rawSpeed = 0;
    if (prevPosRef.current.initialized && dt > 1e-4) {
      const dx = px - prevPosRef.current.x;
      const dz = pz - prevPosRef.current.z;
      rawSpeed = Math.hypot(dx, dz) / dt;
      if (rawSpeed > 18) rawSpeed = 0; // Ignore floor-teleport snaps
    }
    prevPosRef.current.x = px;
    prevPosRef.current.z = pz;
    prevPosRef.current.initialized = true;
    smoothedSpeedRef.current = THREE.MathUtils.damp(
      smoothedSpeedRef.current,
      rawSpeed,
      12,
      dt
    );

    const st = useGameStore.getState();
    const inVehicle =
      st.carBoardingState !== 'outside' ||
      st.isRidingScooter ||
      liveFloor2State.activeMount !== 'none';
    const isSeatedAny = Boolean(
      st.seatedMassageChairId ||
        st.seatedCafeSeatId ||
        st.seatedBakerySeatId ||
        st.seatedFountainSeatId ||
        st.seatedBbqSeatId ||
        st.seatedSalonStationId ||
        st.seatedArcadeSeatId ||
        st.seatedFishSeatId ||
        liveVillaState.posture !== null
    );
    const inSpecialPose =
      inVehicle ||
      isSeatedAny ||
      st.isMirrorMode ||
      st.isSportMirrorMode ||
      st.activeSportGymActivity !== 'none' ||
      st.restroomHandWashActive ||
      st.restroomKickActive;

    ctrl.update({
      dt,
      elapsedTime: state.clock.elapsedTime,
      worldX: px,
      worldY: py,
      worldZ: pz,
      rotY,
      moveSpeed: smoothedSpeedRef.current,
      isGroundedOnFoot: !inVehicle && !isSeatedAny,
      suppressLookAt: inSpecialPose,
      hideContactShadow: inVehicle,
      insideVilla: liveVillaState.activeApartmentCode !== null,
      externalCharacterRoot: playerGroup
    });
  });

  return null;
}

export type { PlayableCharacterId };
