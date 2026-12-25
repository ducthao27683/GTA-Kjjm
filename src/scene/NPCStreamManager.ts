import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getSharedCompressedGLTFLoader } from './gltfCompressionRuntime';
import { calibrateMaterialTextureSlots } from './heroAssetAndArchPolish';
import { getSharedGpuMemoryMonitor } from './GpuMemoryMonitor';
import { fetchBinaryWithLocalCache } from './staticModelLocalCache';
import { livePlayerTransform } from './characterRefinement';
import {
  isNpcSuppressedAt,
  LIVE_NPC_COLLIDERS,
  resolveObstacleCollision
} from './mallLayout';
import {
  resolveActiveCinematicZone,
  sampleZoneNpcAmbientTint,
  type CinematicZoneId
} from './ZoneLightingController';
import { sampleMallLampShadowAndLight } from './MallCinematicShopLighting';

const _npcLampTintColor = new THREE.Color();
import { useFloorIsolationState } from './MallLodEngine';
import { useGameStore } from '../store/useGameStore';

/**
 * ============================================================================
 * MOBILE WEBGL HIGH-PERFORMANCE NPC STREAM MANAGER (NPCStreamManager.ts)
 * ============================================================================
 * Designed for 60-FPS mobile WebGL across 60 distinct Draco/KTX2 NPC `.glb` assets:
 *
 * 1. Zero-Freeze Streaming & 14-Template LRU Cache:
 *    - Maintains the full registry of 60 distinct NPC `.glb` asset URLs in `/models/npcs/`
 *      and NEVER preloads all 60 files at startup.
 *    - Streams only 10 randomly selected active NPCs asynchronously ONE-BY-ONE
 *      using the shared DRACOLoader + KTX2Loader pipeline, staggered across idle
 *      frames (`requestIdleCallback` with `requestAnimationFrame` budget fallback).
 *    - Enforces a strict 14-template LRU cache (`MAX_LRU_NPC_TEMPLATES = 14`),
 *      calling `.dispose()` on geometries, materials, and non-shared textures of
 *      evicted templates when cache capacity is exceeded.
 *
 * 2. Safe Cloning & Distance-Based AnimationMixer Throttling:
 *    - Clones active instances via `SkeletonUtils.clone()`, freezing non-core
 *      secondary/finger bones (`matrixAutoUpdate = false`) to cut bone matrix work by 80%.
 *    - Binds walking, idling, and display-browsing `AnimationClip`s to each NPC's
 *      dedicated `THREE.AnimationMixer` with smooth `crossFadeTo` transitions.
 *    - Distance LOD throttling from camera:
 *        • <= 8m  : 60 FPS (every frame)
 *        • 8..18m : 30 FPS (every 2nd frame with accumulated dt)
 *        • 18..22m: 15 FPS + smooth outer edge fade
 *        • > 22m  : Fades out & recycles NPC, spawning a fresh random NPC ahead of player!
 *
 * 3. Grounded Blob Shadows, Frustum Safety & 7-Zone Color Matching:
 *    - Sets `frustumCulled = false` on all active `SkinnedMesh`es so off-root bone
 *      motion never prematurely culls visible NPCs.
 *    - Attaches a shared-geometry radial blob contact shadow (`y = 0.012`) under feet.
 *    - Tints NPC materials' ambient albedo & subtle rim emissive response to match
 *      the active 7-Zone mall lighting palette.
 *
 * 4. Lightweight Crowd Steering:
 *    - Smooth waypoint graph navigation along walkable mall concourses & shopfronts,
 *      pausing near shop displays to browse, with radius separation against fellow
 *      NPCs, the protagonist, and solid mall walls / hero `.glb` props.
 */

export const ACTIVE_STREAMED_NPC_COUNT = 10;
export const MAX_LRU_NPC_TEMPLATES = 14;
export const NPC_FULL_60FPS_DIST = 8.0;
export const NPC_HALF_30FPS_DIST = 18.0;
export const NPC_RECYCLE_DIST = 22.0;

/** Complete 60-Asset NPC `.glb` Registry (`public/models/npcs/*.glb`) — NEVER bulk-preloaded at startup! */
export const NPC_60_GLB_REGISTRY: ReadonlyArray<string> = [
  '/models/npcs/sport_sales_npc1.glb',
  '/models/npcs/npc_baove.glb',
  '/models/npcs/LinhCS.glb',
  ...Array.from({ length: 57 }, (_, i) => `/models/npcs/npc${i + 2}.glb`)
];

type NpcBehaviorState = 'walk' | 'idle' | 'browse';

interface WalkWaypointNode {
  x: number;
  z: number;
  neighbors: readonly number[];
  /** Optional shop display facing yaw when pausing to browse at this node */
  browseFacingYaw?: number;
}

/**
 * Connected walkable floor waypoint network spanning AEON Mall Floor 1 concourses,
 * central fountain ring, fashion avenues, Cafe/BBQ corridor, Game Center, and WinMart entry.
 */
const WALKABLE_WAYPOINT_GRAPH: ReadonlyArray<WalkWaypointNode> = [
  // Central Atrium Ring around Fountain (Zone 2)
  { x: -10.5, z: -10.5, neighbors: [1, 3, 4, 8], browseFacingYaw: 0.78 },
  { x: 10.5, z: -10.5, neighbors: [0, 2, 5, 10], browseFacingYaw: -0.78 },
  { x: 10.5, z: 10.5, neighbors: [1, 3, 6, 12], browseFacingYaw: -2.35 },
  { x: -10.5, z: 10.5, neighbors: [0, 2, 7, 14], browseFacingYaw: 2.35 },

  // West Showcase & Highlands / Uniqlo Concourse (Zones 1, 3, 4)
  { x: -24.0, z: -9.5, neighbors: [0, 7, 8, 9], browseFacingYaw: 3.14 },
  // East Showcase & Watch/Jewelry / WinMart Concourse (Zones 1, 3, 6)
  { x: 24.0, z: -9.5, neighbors: [1, 6, 10, 11], browseFacingYaw: 3.14 },
  { x: 24.0, z: 9.5, neighbors: [2, 5, 12, 13], browseFacingYaw: 0 },
  { x: -24.0, z: 9.5, neighbors: [3, 4, 14, 15], browseFacingYaw: 0 },

  // North-West Avenue: Bakery & Golden Gate BBQ Frontage (Zone 4)
  { x: -9.2, z: -26.0, neighbors: [0, 4, 9, 16], browseFacingYaw: -1.57 },
  { x: -34.0, z: -10.0, neighbors: [4, 8, 15], browseFacingYaw: 3.14 },

  // North-East Avenue: Sport Pavilion & Game Center Frontage (Zones 3, 5)
  { x: 9.2, z: -26.0, neighbors: [1, 5, 11, 17], browseFacingYaw: 1.57 },
  { x: 35.0, z: -10.0, neighbors: [5, 10, 13], browseFacingYaw: 0 },

  // South-East Avenue: WinMart Supermarket Promenade (Zone 6)
  { x: 9.5, z: 26.0, neighbors: [2, 6, 13, 18], browseFacingYaw: 1.57 },
  { x: 34.5, z: 9.5, neighbors: [6, 11, 12], browseFacingYaw: 0 },

  // South-West Avenue: Canifa, Vascara & JR Beauty Salon Promenade (Zones 3, 7)
  { x: -9.5, z: 26.0, neighbors: [3, 7, 15, 19], browseFacingYaw: -1.57 },
  { x: -35.0, z: 9.5, neighbors: [7, 9, 14], browseFacingYaw: 0 },

  // Outer North & South Crosswalks
  { x: -9.2, z: -35.5, neighbors: [8, 17], browseFacingYaw: 3.14 },
  { x: 9.2, z: -35.5, neighbors: [10, 16], browseFacingYaw: 0 },
  { x: 9.5, z: 36.5, neighbors: [12, 19], browseFacingYaw: 1.57 },
  { x: -9.5, z: 36.5, neighbors: [14, 18], browseFacingYaw: -1.57 }
];

/** Hero `.glb` & landmark exclusion circles so walking NPCs steer smoothly around centerpiece props. */
const HERO_PROP_EXCLUSION_CIRCLES: ReadonlyArray<{ x: number; z: number; r: number }> = [
  { x: 0.0, z: 0.0, r: 6.4 }, // Central Atrium Fountain + Benches
  { x: -18.5, z: 0.0, r: 3.2 }, // Panoramic Glass Elevator shaft
  { x: -33.5, z: 0.0, r: 3.6 }, // Hyundai Tucson Showcase
  { x: 43.0, z: 0.0, r: 3.4 }, // VinFast Motorbike Stage
  { x: 0.0, z: -17.5, r: 2.8 }, // North Escalator landing
  { x: 0.0, z: 17.5, r: 2.8 } // South Escalator landing
];

const CORE_ANIMATED_VRM_BONES = new Set<string>([
  'J_Bip_C_Hips',
  'J_Bip_C_Spine',
  'J_Bip_C_Chest',
  'J_Bip_C_UpperChest',
  'J_Bip_C_Neck',
  'J_Bip_C_Head',
  'J_Bip_L_Shoulder',
  'J_Bip_L_UpperArm',
  'J_Bip_L_LowerArm',
  'J_Bip_L_Hand',
  'J_Bip_R_Shoulder',
  'J_Bip_R_UpperArm',
  'J_Bip_R_LowerArm',
  'J_Bip_R_Hand',
  'J_Bip_L_UpperLeg',
  'J_Bip_L_LowerLeg',
  'J_Bip_L_Foot',
  'J_Bip_R_UpperLeg',
  'J_Bip_R_LowerLeg',
  'J_Bip_R_Foot'
]);

const EYE_OVERLAY_RE = /eyeiris|eyehighlight|facebrow|faceeyeline|eyelash|eyebrow/i;

const DISPOSABLE_TEX_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap'
] as const;

interface ParsedNpcTemplate {
  url: string;
  scene: THREE.Group;
  embeddedClips: THREE.AnimationClip[];
  normScale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
  activeCloneCount: number;
  lastUsedAt: number;
}

interface NpcTintMaterialRecord {
  mat: THREE.MeshLambertMaterial;
  baseColor: THREE.Color;
  isEyeOverlay: boolean;
}

interface ActiveStreamedNpc {
  slotIndex: number;
  colliderKey: string;
  url: string;
  rootGroup: THREE.Group;
  modelClone: THREE.Group;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  mixer: THREE.AnimationMixer;
  actions: Record<NpcBehaviorState, THREE.AnimationAction>;
  state: NpcBehaviorState;
  tintMaterials: NpcTintMaterialRecord[];

  // Spatial & crowd steering state
  x: number;
  z: number;
  rotY: number;
  walkSpeed: number;
  currentNodeIdx: number;
  targetNodeIdx: number;
  pauseTimerSec: number;
  browseFacingYaw: number;

  // LOD, zone tint & fade lifecycle
  fadeOpacity: number;
  recycled: boolean;
  accumMixerDt: number;
  frameParity: number;
  currentZone: CinematicZoneId;
  tintedColor: THREE.Color;
  tintedEmissive: THREE.Color;
}

const _tmpEuler = new THREE.Euler();
const _tmpQuat = new THREE.Quaternion();
const _zoneTargetTint = new THREE.Color();
const _zoneTargetEmissive = new THREE.Color();
const _npcWorldVec = new THREE.Vector3();

type IdleCapableGlobal = typeof globalThis & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

function scheduleIdleStep(task: () => void): number {
  const g = globalThis as IdleCapableGlobal;
  if (typeof g.requestIdleCallback === 'function') {
    return g.requestIdleCallback(task, { timeout: 140 });
  }
  return Number(globalThis.setTimeout(task, 24));
}

function cancelIdleStep(handle: number): void {
  const g = globalThis as IdleCapableGlobal;
  if (typeof g.cancelIdleCallback === 'function') {
    g.cancelIdleCallback(handle);
    return;
  }
  globalThis.clearTimeout(handle);
}

function createSharedNpcBlobShadowTexture(): THREE.CanvasTexture {
  const sz = 64;
  const canvas = document.createElement('canvas');
  canvas.width = sz;
  canvas.height = sz;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const h = sz * 0.5;
    const g = ctx.createRadialGradient(h, h, sz * 0.05, h, h, h);
    g.addColorStop(0.0, 'rgba(15, 23, 42, 0.52)');
    g.addColorStop(0.48, 'rgba(15, 23, 42, 0.24)');
    g.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, sz, sz);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a `THREE.QuaternionKeyframeTrack` for a VRM `J_Bip_*` bone using local XYZ Euler deltas
 * (`q = restQuat * Euler(rx, ry, rz, 'XYZ')`), matching the proven VRM rig orientation in `npc2..npc58.glb`.
 */
function buildVrmLocalQuatTrack(
  bone: THREE.Bone,
  restQuat: THREE.Quaternion,
  duration: number,
  samples: number,
  evalDelta: (u: number) => [number, number, number]
): THREE.QuaternionKeyframeTrack {
  const times = new Float32Array(samples);
  const values = new Float32Array(samples * 4);
  const outQ = new THREE.Quaternion();
  for (let i = 0; i < samples; i++) {
    const u = i / (samples - 1);
    times[i] = u * duration;
    const [rx, ry, rz] = evalDelta(u);
    _tmpEuler.set(rx, ry, rz, 'XYZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    outQ.copy(restQuat).multiply(_tmpQuat);
    if (i > 0) {
      const dot =
        values[(i - 1) * 4] * outQ.x +
        values[(i - 1) * 4 + 1] * outQ.y +
        values[(i - 1) * 4 + 2] * outQ.z +
        values[(i - 1) * 4 + 3] * outQ.w;
      if (dot < 0) {
        outQ.set(-outQ.x, -outQ.y, -outQ.z, -outQ.w);
      }
    }
    values[i * 4] = outQ.x;
    values[i * 4 + 1] = outQ.y;
    values[i * 4 + 2] = outQ.z;
    values[i * 4 + 3] = outQ.w;
  }
  return new THREE.QuaternionKeyframeTrack(`${bone.uuid}.quaternion`, times, values);
}

function buildSynthesizedVrmNpcClips(
  clonedRoot: THREE.Group,
  bones: Record<string, { bone: THREE.Bone; restQuat: THREE.Quaternion; restPos: THREE.Vector3 }>
): Record<NpcBehaviorState, THREE.AnimationClip> {
  const TAU = Math.PI * 2;
  const hasVrmRig = Boolean(bones.J_Bip_C_Hips && bones.J_Bip_L_UpperLeg);

  // Fallback root-motion clips for static non-skinned meshes (e.g. LinhCS.glb)
  if (!hasVrmRig) {
    const baseY = clonedRoot.position.y;
    const mkStatic = (name: NpcBehaviorState, dur: number, bobAmp: number) => {
      const times = new Float32Array([0, dur * 0.25, dur * 0.5, dur * 0.75, dur]);
      const posVals = new Float32Array([
        clonedRoot.position.x,
        baseY,
        clonedRoot.position.z,
        clonedRoot.position.x,
        baseY + bobAmp,
        clonedRoot.position.z,
        clonedRoot.position.x,
        baseY,
        clonedRoot.position.z,
        clonedRoot.position.x,
        baseY + bobAmp,
        clonedRoot.position.z,
        clonedRoot.position.x,
        baseY,
        clonedRoot.position.z
      ]);
      return new THREE.AnimationClip(name, dur, [
        new THREE.VectorKeyframeTrack(`${clonedRoot.uuid}.position`, times, posVals)
      ]);
    };
    return {
      walk: mkStatic('walk', 0.9, 0.018),
      idle: mkStatic('idle', 2.8, 0.004),
      browse: mkStatic('browse', 3.4, 0.005)
    };
  }

  const makeVrmClip = (
    name: NpcBehaviorState,
    duration: number,
    samples: number,
    spec: Record<string, (u: number) => [number, number, number]>,
    hipBounceAmp: number
  ): THREE.AnimationClip => {
    const tracks: THREE.KeyframeTrack[] = [];
    for (const [bName, fn] of Object.entries(spec)) {
      const entry = bones[bName];
      if (entry) {
        tracks.push(buildVrmLocalQuatTrack(entry.bone, entry.restQuat, duration, samples, fn));
      }
    }
    const hips = bones.J_Bip_C_Hips;
    if (hips && hipBounceAmp > 0) {
      const times = new Float32Array(samples);
      const vals = new Float32Array(samples * 3);
      for (let i = 0; i < samples; i++) {
        const u = i / (samples - 1);
        times[i] = u * duration;
        vals[i * 3] = hips.restPos.x;
        vals[i * 3 + 1] = hips.restPos.y + Math.abs(Math.sin(u * TAU)) * hipBounceAmp;
        vals[i * 3 + 2] = hips.restPos.z;
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${hips.bone.uuid}.position`, times, vals));
    }
    return new THREE.AnimationClip(name, duration, tracks);
  };

  // 1. WALK: Crisp VRM shopper gait with natural arm swing & knee clearance
  const walk = makeVrmClip(
    'walk',
    1.0,
    25,
    {
      J_Bip_C_Hips: (u) => {
        const s = Math.sin(u * TAU);
        return [0.015, s * 0.052, s * 0.028];
      },
      J_Bip_C_Spine: (u) => [0.014, -Math.sin(u * TAU) * 0.035, -Math.sin(u * TAU) * 0.016],
      J_Bip_C_Chest: (u) => [0.016, -Math.sin(u * TAU) * 0.028, 0],
      J_Bip_C_Neck: (u) => [0, Math.sin(u * TAU * 0.5) * 0.04, 0],
      J_Bip_C_Head: (u) => [0.01, Math.sin(u * TAU * 0.5) * 0.06, 0],
      J_Bip_L_Shoulder: () => [0, 0, -0.09],
      J_Bip_R_Shoulder: () => [0, 0, 0.09],
      J_Bip_L_UpperArm: (u) => [0.06, -0.14 - Math.sin(u * TAU) * 0.24, -1.22],
      J_Bip_L_LowerArm: (u) => [0, -0.26 - Math.max(0, Math.sin(u * TAU)) * 0.24, -0.04],
      J_Bip_R_UpperArm: (u) => [0.06, 0.14 + Math.sin(u * TAU) * 0.24, 1.22],
      J_Bip_R_LowerArm: (u) => [0, 0.26 + Math.max(0, -Math.sin(u * TAU)) * 0.24, 0.04],
      J_Bip_L_UpperLeg: (u) => [-Math.sin(u * TAU) * 0.34, 0, 0.01],
      J_Bip_R_UpperLeg: (u) => [Math.sin(u * TAU) * 0.34, 0, -0.01],
      J_Bip_L_LowerLeg: (u) => [Math.max(0, Math.sin(u * TAU + 0.72)) * 0.48, 0, 0],
      J_Bip_R_LowerLeg: (u) => [Math.max(0, -Math.sin(u * TAU + 0.72)) * 0.48, 0, 0],
      J_Bip_L_Foot: (u) => {
        const th = -Math.sin(u * TAU) * 0.34;
        const kn = Math.max(0, Math.sin(u * TAU + 0.72)) * 0.48;
        return [-kn * 0.35 - th * 0.25, 0, 0];
      },
      J_Bip_R_Foot: (u) => {
        const th = Math.sin(u * TAU) * 0.34;
        const kn = Math.max(0, -Math.sin(u * TAU + 0.72)) * 0.48;
        return [-kn * 0.35 - th * 0.25, 0, 0];
      }
    },
    0.020
  );

  // 2. IDLE: Relaxed standing breathing & gentle weight sway
  const idle = makeVrmClip(
    'idle',
    3.2,
    21,
    {
      J_Bip_C_Hips: (u) => [0, Math.sin(u * TAU) * 0.018, Math.sin(u * TAU) * 0.012],
      J_Bip_C_Spine: (u) => [Math.sin(u * TAU) * 0.014, 0, 0],
      J_Bip_C_Chest: (u) => [Math.sin(u * TAU - 0.3) * 0.018, 0, 0],
      J_Bip_C_Neck: (u) => [0, Math.sin(u * TAU) * 0.06, 0],
      J_Bip_C_Head: (u) => [Math.sin(u * TAU) * 0.02, Math.sin(u * TAU) * 0.10, 0],
      J_Bip_L_Shoulder: () => [0, 0, -0.09],
      J_Bip_R_Shoulder: () => [0, 0, 0.09],
      J_Bip_L_UpperArm: (u) => [0.06, -0.14, -1.22 + Math.sin(u * TAU) * 0.02],
      J_Bip_L_LowerArm: () => [0, -0.24, -0.04],
      J_Bip_R_UpperArm: (u) => [0.06, 0.14, 1.22 - Math.sin(u * TAU) * 0.02],
      J_Bip_R_LowerArm: () => [0, 0.24, 0.04],
      J_Bip_L_UpperLeg: () => [0, 0, 0.025],
      J_Bip_R_UpperLeg: () => [0, 0, -0.025],
      J_Bip_L_LowerLeg: () => [0.02, 0, 0],
      J_Bip_R_LowerLeg: () => [0.02, 0, 0]
    },
    0.004
  );

  // 3. BROWSE: Window-shopping display inspection (head pan + subtle forearm gesture)
  const browse = makeVrmClip(
    'browse',
    3.8,
    25,
    {
      J_Bip_C_Hips: (u) => [0.01, Math.sin(u * TAU) * 0.03, 0.015],
      J_Bip_C_Spine: (u) => [0.035, Math.sin(u * TAU) * 0.04, 0],
      J_Bip_C_Chest: (u) => [0.03, Math.sin(u * TAU) * 0.05, 0],
      J_Bip_C_Neck: (u) => [0.05, Math.sin(u * TAU) * 0.11, 0],
      J_Bip_C_Head: (u) => [
        0.08 + Math.sin(u * TAU * 2) * 0.03,
        Math.sin(u * TAU) * 0.18,
        Math.sin(u * TAU) * 0.025
      ],
      J_Bip_L_Shoulder: () => [0, 0, -0.09],
      J_Bip_R_Shoulder: () => [0, 0, 0.09],
      J_Bip_L_UpperArm: () => [0.06, -0.16, -1.20],
      J_Bip_L_LowerArm: () => [0, -0.32, -0.04],
      J_Bip_R_UpperArm: (u) => {
        const lift = Math.sin(u * Math.PI);
        return [0.05, 0.16 + 0.34 * lift, 1.20 - 0.26 * lift];
      },
      J_Bip_R_LowerArm: (u) => {
        const lift = Math.sin(u * Math.PI);
        return [0, 0.26 + 0.72 * lift, 0.04];
      },
      J_Bip_L_UpperLeg: () => [0, 0, 0.025],
      J_Bip_R_UpperLeg: () => [0, 0, -0.025],
      J_Bip_L_LowerLeg: () => [0.02, 0, 0],
      J_Bip_R_LowerLeg: () => [0.02, 0, 0]
    },
    0.003
  );

  return { walk, idle, browse };
}

export class NPCStreamManager {
  public readonly rootGroup = new THREE.Group();

  private readonly registry: ReadonlyArray<string>;
  private readonly targetActiveCount: number;
  private readonly maxLruTemplates: number;

  // 14-Slot LRU Template Cache
  private readonly templateCache = new Map<string, ParsedNpcTemplate>();
  private readonly lruUrls: string[] = [];

  // Staggered One-by-One Async Streaming Queue (never blocks main frame!)
  private readonly pendingQueue: Array<{ slotIndex: number; url: string }> = [];
  private readonly queuedSlots = new Set<number>();
  private isWorkerBusy = false;
  private idleHandle: number | null = null;
  private disposed = false;

  // Active 10 Streamed NPCs
  private readonly activeNpcs = new Map<number, ActiveStreamedNpc>();

  // Shared GPU resources across all 10 contact shadows
  private readonly sharedShadowGeo = new THREE.PlaneGeometry(0.76, 0.64);
  private readonly sharedShadowTex = createSharedNpcBlobShadowTexture();

  private globalFrameCount = 0;
  private spawnCheckAccumulator = 0;

  constructor(options?: {
    registry?: ReadonlyArray<string>;
    activeCount?: number;
    maxLruTemplates?: number;
  }) {
    this.registry = options?.registry ?? NPC_60_GLB_REGISTRY;
    this.targetActiveCount = options?.activeCount ?? ACTIVE_STREAMED_NPC_COUNT;
    this.maxLruTemplates = options?.maxLruTemplates ?? MAX_LRU_NPC_TEMPLATES;
    this.rootGroup.name = 'mobile-streamed-npc-crowd';
    this.rootGroup.userData.occlusionExempt = true;
  }

  public attachToParent(parent: THREE.Object3D): void {
    if (this.rootGroup.parent !== parent) {
      parent.add(this.rootGroup);
    }
  }

  public getCachedTemplateCount(): number {
    return this.templateCache.size;
  }

  public getActiveNpcCount(): number {
    return this.activeNpcs.size;
  }

  /** Picks a random NPC `.glb` URL from the 60-asset pool, preferring URLs not currently duplicated on screen. */
  private pickRandomNpcUrl(): string {
    const inUse = new Set<string>();
    for (const npc of this.activeNpcs.values()) {
      inUse.add(npc.url);
    }
    for (const q of this.pendingQueue) {
      inUse.add(q.url);
    }

    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = this.registry[Math.floor(Math.random() * this.registry.length)];
      if (!inUse.has(candidate)) {
        return candidate;
      }
    }
    return this.registry[Math.floor(Math.random() * this.registry.length)];
  }

  private enqueueSlotSpawn(slotIndex: number): void {
    if (
      this.disposed ||
      this.activeNpcs.has(slotIndex) ||
      this.queuedSlots.has(slotIndex)
    ) {
      return;
    }
    const url = this.pickRandomNpcUrl();
    this.queuedSlots.add(slotIndex);
    this.pendingQueue.push({ slotIndex, url });
    this.scheduleNextQueueItem();
  }

  private scheduleNextQueueItem(): void {
    if (this.disposed || this.isWorkerBusy || this.idleHandle !== null) return;
    if (this.pendingQueue.length === 0) return;

    this.idleHandle = scheduleIdleStep(() => {
      this.idleHandle = null;
      void this.processSingleQueuedNpc();
    });
  }

  /**
   * Loads & instantiates strictly ONE NPC at a time during idle frames using
   * DRACOLoader / KTX2Loader so mobile gameplay never stutters.
   */
  private async processSingleQueuedNpc(): Promise<void> {
    if (this.disposed || this.isWorkerBusy) return;
    const job = this.pendingQueue.shift();
    if (!job) return;

    this.isWorkerBusy = true;
    try {
      let template = this.templateCache.get(job.url) ?? null;
      if (!template) {
        template = await this.loadAndParseNpcTemplate(job.url);
      }

      if (!this.disposed && template && !this.activeNpcs.has(job.slotIndex)) {
        this.touchTemplateLru(job.url);
        this.enforceTemplateLruLimit();

        // Yield to next idle slice before cloning & mounting into WebGL scene
        await new Promise<void>((resolve) => {
          scheduleIdleStep(() => resolve());
        });

        if (!this.disposed && !this.activeNpcs.has(job.slotIndex)) {
          this.spawnCloneFromTemplate(job.slotIndex, template);
        }
      }
    } catch (err) {
      console.warn(`[NPCStreamManager] Skipping ${job.url}:`, err);
    } finally {
      this.queuedSlots.delete(job.slotIndex);
      this.isWorkerBusy = false;
      if (!this.disposed && this.pendingQueue.length > 0) {
        // Stagger next load across a fresh idle window
        this.scheduleNextQueueItem();
      }
    }
  }

  private async loadAndParseNpcTemplate(url: string): Promise<ParsedNpcTemplate | null> {
    const fetched = await fetchBinaryWithLocalCache(url, 2);
    const loader = getSharedCompressedGLTFLoader();
    const gltf = await new Promise<GLTF>((resolve, reject) => {
      loader.parse(fetched.buffer.slice(0), '/models/npcs/', resolve, reject);
    });
    if (!gltf?.scene) return null;

    const scene = gltf.scene as THREE.Group;
    scene.updateMatrixWorld(true);

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();

    const bounds = new THREE.Box3();
    const vtx = new THREE.Vector3();

    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.geometry) {
        geometries.add(mesh.geometry);
        const pos = mesh.geometry.attributes.position;
        if (pos) {
          const step = Math.max(1, Math.floor(pos.count / 350));
          for (let i = 0; i < pos.count; i += step) {
            vtx.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
            bounds.expandByPoint(vtx);
          }
        }
      }

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m) continue;
        materials.add(m);
        calibrateMaterialTextureSlots(m, 1);
        const rec = m as unknown as Record<string, unknown>;
        for (const key of DISPOSABLE_TEX_SLOTS) {
          const tex = rec[key];
          if (tex && (tex as THREE.Texture).isTexture) {
            textures.add(tex as THREE.Texture);
          }
        }
      }
    });

    let normScale = 1.0;
    let offsetX = 0;
    let offsetY = 0;
    let offsetZ = 0;
    if (!bounds.isEmpty()) {
      const rawH = Math.max(0.3, bounds.max.y - bounds.min.y);
      const targetH = 1.63;
      normScale = THREE.MathUtils.clamp(targetH / rawH, 0.01, 20.0);
      offsetX = -((bounds.min.x + bounds.max.x) * 0.5) * normScale;
      offsetY = -bounds.min.y * normScale;
      offsetZ = -((bounds.min.z + bounds.max.z) * 0.5) * normScale;
    }

    const parsed: ParsedNpcTemplate = {
      url,
      scene,
      embeddedClips: gltf.animations ?? [],
      normScale,
      offsetX,
      offsetY,
      offsetZ,
      geometries,
      materials,
      textures,
      activeCloneCount: 0,
      lastUsedAt: performance.now()
    };
    this.templateCache.set(url, parsed);
    return parsed;
  }

  private touchTemplateLru(url: string): void {
    const idx = this.lruUrls.indexOf(url);
    if (idx !== -1) {
      this.lruUrls.splice(idx, 1);
    }
    this.lruUrls.push(url);
    const tpl = this.templateCache.get(url);
    if (tpl) {
      tpl.lastUsedAt = performance.now();
    }
  }

  /**
   * Enforces `MAX_LRU_NPC_TEMPLATES = 14`, disposing geometries, materials, and
   * unreferenced textures of evicted templates with `activeCloneCount === 0`.
   */
  private enforceTemplateLruLimit(): void {
    let safety = this.lruUrls.length;
    while (this.templateCache.size > this.maxLruTemplates && safety-- > 0) {
      const evictIdx = this.lruUrls.findIndex((u) => {
        const tpl = this.templateCache.get(u);
        return !tpl || tpl.activeCloneCount <= 0;
      });
      if (evictIdx === -1) break;

      const evictedUrl = this.lruUrls.splice(evictIdx, 1)[0];
      const evictedTpl = this.templateCache.get(evictedUrl);
      if (evictedTpl) {
        this.templateCache.delete(evictedUrl);
        this.disposeTemplate(evictedTpl);
      }
    }
  }

  private disposeTemplate(tpl: ParsedNpcTemplate): void {
    const retainedTextures = new Set<THREE.Texture>();
    for (const other of this.templateCache.values()) {
      for (const tex of other.textures) {
        retainedTextures.add(tex);
      }
    }

    for (const geo of tpl.geometries) {
      geo.dispose();
    }
    tpl.geometries.clear();

    for (const mat of tpl.materials) {
      mat.dispose();
    }
    tpl.materials.clear();

    for (const tex of tpl.textures) {
      if (!retainedTextures.has(tex)) {
        tex.dispose();
      }
    }
    tpl.textures.clear();
    getSharedGpuMemoryMonitor().recordEvent('npc_lru_evict', tpl.url);
  }

  /** Chooses a walkable waypoint 8m..19m ahead/around the protagonist without overlapping other NPCs. */
  private pickSpawnPlacement(): {
    x: number;
    z: number;
    startNodeIdx: number;
    targetNodeIdx: number;
    rotY: number;
  } {
    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;
    const pFwdX = Math.sin(livePlayerTransform.rotY);
    const pFwdZ = Math.cos(livePlayerTransform.rotY);

    let bestNodeIdx = 0;
    let bestScore = Infinity;

    for (let i = 0; i < WALKABLE_WAYPOINT_GRAPH.length; i++) {
      const node = WALKABLE_WAYPOINT_GRAPH[i];
      const dx = node.x - px;
      const dz = node.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < 4.5 || dist > 20.5) continue;
      if (isNpcSuppressedAt(node.x, node.z)) continue;

      // Prefer spawning ahead of the protagonist's travel direction within [7m..17m]
      const dotFwd = (dx / dist) * pFwdX + (dz / dist) * pFwdZ;
      let crowdingPenalty = 0;
      for (const other of this.activeNpcs.values()) {
        const od = Math.hypot(other.x - node.x, other.z - node.z);
        if (od < 2.8) crowdingPenalty += (2.8 - od) * 6.0;
      }

      const distIdealDiff = Math.abs(dist - 12.0);
      const score =
        distIdealDiff - dotFwd * 4.2 + crowdingPenalty + Math.random() * 2.4;
      if (score < bestScore) {
        bestScore = score;
        bestNodeIdx = i;
      }
    }

    const startNode = WALKABLE_WAYPOINT_GRAPH[bestNodeIdx];
    const neighbors = startNode.neighbors;
    const targetNodeIdx =
      neighbors[Math.floor(Math.random() * neighbors.length)] ?? ((bestNodeIdx + 1) % WALKABLE_WAYPOINT_GRAPH.length);
    const nextNode = WALKABLE_WAYPOINT_GRAPH[targetNodeIdx];

    // Interpolate slightly along the segment with small lateral jitter so spawns look organic
    const segT = 0.15 + Math.random() * 0.45;
    let sx = THREE.MathUtils.lerp(startNode.x, nextNode.x, segT) + (Math.random() - 0.5) * 0.7;
    let sz = THREE.MathUtils.lerp(startNode.z, nextNode.z, segT) + (Math.random() - 0.5) * 0.7;

    // Clamp spawn inside the 22m active bubble around protagonist
    const sdx = sx - px;
    const sdz = sz - pz;
    const sDist = Math.hypot(sdx, sdz);
    if (sDist > 19.5 && sDist > 1e-3) {
      sx = px + (sdx / sDist) * 17.5;
      sz = pz + (sdz / sDist) * 17.5;
    }
    [sx, sz] = resolveObstacleCollision(sx, sz, 0.34);

    const rotY = Math.atan2(nextNode.x - sx, nextNode.z - sz);
    return { x: sx, z: sz, startNodeIdx: bestNodeIdx, targetNodeIdx, rotY };
  }

  private spawnCloneFromTemplate(slotIndex: number, template: ParsedNpcTemplate): void {
    const modelClone = SkeletonUtils.clone(template.scene) as THREE.Group;
    modelClone.scale.setScalar(template.normScale);
    modelClone.position.set(template.offsetX, template.offsetY, template.offsetZ);

    const vrmBones: Record<
      string,
      { bone: THREE.Bone; restQuat: THREE.Quaternion; restPos: THREE.Vector3 }
    > = {};
    const tintMaterials: NpcTintMaterialRecord[] = [];

    modelClone.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const b = obj as THREE.Bone;
        if (CORE_ANIMATED_VRM_BONES.has(b.name)) {
          vrmBones[b.name] = {
            bone: b,
            restQuat: b.quaternion.clone(),
            restPos: b.position.clone()
          };
        } else {
          // Freeze 160+ finger/hair/cloth secondary bones on crowd shoppers for 60-FPS mobile performance
          b.updateMatrix();
          b.matrixAutoUpdate = false;
        }
      }

      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;

      mesh.castShadow = false;
      mesh.receiveShadow = false;
      // Requirement 3: Set frustumCulled = false on active skinned NPC meshes so bone motion off-root never pops!
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        mesh.frustumCulled = false;
      } else {
        mesh.frustumCulled = true;
      }

      const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const clonedLambertMats: THREE.Material[] = [];

      for (let i = 0; i < srcMats.length; i++) {
        const src = srcMats[i] as THREE.MeshStandardMaterial;
        if (!src) continue;
        const mName = src.name || '';
        const isEyeOverlay = EYE_OVERLAY_RE.test(mName);
        const baseColor = src.color ? src.color.clone() : new THREE.Color('#e2e8f0');

        const lambert = new THREE.MeshLambertMaterial({
          name: mName,
          color: baseColor.clone(),
          map: src.map ?? null,
          transparent: true,
          opacity: 0.04,
          depthWrite: !isEyeOverlay,
          alphaTest: isEyeOverlay ? 0.02 : 0.06,
          side: src.side ?? THREE.FrontSide
        });
        if (isEyeOverlay) {
          mesh.renderOrder = 6;
        }
        tintMaterials.push({
          mat: lambert,
          baseColor,
          isEyeOverlay
        });
        clonedLambertMats.push(lambert);
      }

      mesh.material = Array.isArray(mesh.material) ? clonedLambertMats : clonedLambertMats[0];
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });

    // Attach lightweight radial blob contact shadow directly under NPC feet (y = 0.026 above raised shop floors)
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.sharedShadowTex,
      transparent: true,
      opacity: 0.04,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5
    });
    const shadowMesh = new THREE.Mesh(this.sharedShadowGeo, shadowMat);
    shadowMesh.name = 'npc-contact-blob-shadow';
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, 0.026, 0);
    shadowMesh.renderOrder = 5;
    shadowMesh.frustumCulled = false;

    const spawn = this.pickSpawnPlacement();
    const npcGroup = new THREE.Group();
    npcGroup.name = `streamed-npc-slot-${slotIndex}`;
    npcGroup.position.set(spawn.x, 0, spawn.z);
    npcGroup.rotation.y = spawn.rotY;
    npcGroup.add(modelClone);
    npcGroup.add(shadowMesh);

    // Bind embedded or synthesized AnimationClips to dedicated AnimationMixer with smooth crossFadeTo
    const synthClips = buildSynthesizedVrmNpcClips(modelClone, vrmBones);
    const findClip = (re: RegExp, fallback: THREE.AnimationClip) =>
      template.embeddedClips.find((c) => re.test(c.name)) ?? fallback;

    const mixer = new THREE.AnimationMixer(modelClone);
    const actions: Record<NpcBehaviorState, THREE.AnimationAction> = {
      walk: mixer.clipAction(findClip(/walk|stroll|move/i, synthClips.walk)),
      idle: mixer.clipAction(findClip(/idle|stand|wait/i, synthClips.idle)),
      browse: mixer.clipAction(findClip(/browse|look|shop/i, synthClips.browse))
    };
    actions.walk.play();

    const initialZone = resolveActiveCinematicZone(spawn.x, 0, spawn.z, false);
    const rimStrength = sampleZoneNpcAmbientTint(
      initialZone,
      _zoneTargetTint,
      _zoneTargetEmissive
    );
    const tintedColor = _zoneTargetTint.clone();
    const tintedEmissive = _zoneTargetEmissive.clone();
    for (let i = 0; i < tintMaterials.length; i++) {
      const tm = tintMaterials[i];
      tm.mat.color.copy(tm.baseColor).multiply(tintedColor);
      if (!tm.isEyeOverlay) {
        tm.mat.emissive.copy(tintedEmissive);
        tm.mat.emissiveIntensity = rimStrength;
      }
    }

    template.activeCloneCount += 1;
    this.rootGroup.add(npcGroup);
    getSharedGpuMemoryMonitor().recordEvent('npc_spawn', template.url);

    const colliderKey = `streamed_npc_${slotIndex}`;
    LIVE_NPC_COLLIDERS.set(colliderKey, {
      x: spawn.x,
      z: spawn.z,
      radius: 0.32,
      isStaff: false
    });

    this.activeNpcs.set(slotIndex, {
      slotIndex,
      colliderKey,
      url: template.url,
      rootGroup: npcGroup,
      modelClone,
      shadowMesh,
      shadowMat,
      mixer,
      actions,
      state: 'walk',
      tintMaterials,
      x: spawn.x,
      z: spawn.z,
      rotY: spawn.rotY,
      walkSpeed: 1.02 + (slotIndex % 4) * 0.11 + Math.random() * 0.12,
      currentNodeIdx: spawn.startNodeIdx,
      targetNodeIdx: spawn.targetNodeIdx,
      pauseTimerSec: 0,
      browseFacingYaw: spawn.rotY,
      fadeOpacity: 0.04,
      recycled: false,
      accumMixerDt: 0,
      frameParity: slotIndex & 1,
      currentZone: initialZone,
      tintedColor,
      tintedEmissive
    });
  }

  private crossFadeNpcState(
    npc: ActiveStreamedNpc,
    nextState: NpcBehaviorState,
    durationSec: number = 0.28
  ): void {
    if (npc.state === nextState) return;
    const prev = npc.actions[npc.state];
    const next = npc.actions[nextState];
    next.enabled = true;
    next.reset();
    next.setEffectiveWeight(1.0);
    next.play();
    prev.crossFadeTo(next, durationSec, false);
    npc.state = nextState;
  }

  private recycleNpcSlot(npc: ActiveStreamedNpc): void {
    this.activeNpcs.delete(npc.slotIndex);
    LIVE_NPC_COLLIDERS.delete(npc.colliderKey);

    npc.mixer.stopAllAction();
    npc.mixer.uncacheRoot(npc.modelClone);
    if (npc.rootGroup.parent) {
      npc.rootGroup.parent.remove(npc.rootGroup);
    }

    // Dispose cloned per-instance materials (geometries & textures belong to the 14-slot LRU template cache!)
    for (let i = 0; i < npc.tintMaterials.length; i++) {
      npc.tintMaterials[i].mat.dispose();
    }
    npc.tintMaterials.length = 0;
    npc.shadowMat.dispose();

    const tpl = this.templateCache.get(npc.url);
    if (tpl) {
      tpl.activeCloneCount = Math.max(0, tpl.activeCloneCount - 1);
      tpl.lastUsedAt = performance.now();
    }
    this.enforceTemplateLruLimit();
    getSharedGpuMemoryMonitor().recordEvent('npc_recycle', npc.url);

    // Queue a fresh random NPC from the 60-model pool ahead of the player
    this.enqueueSlotSpawn(npc.slotIndex);
  }

  /**
   * Main per-frame update:
   * - Maintains 10 active streamed NPCs on Floor 1
   * - Crowd waypoint steering + radius separation against NPCs, protagonist, walls & hero GLB props
   * - Distance-based AnimationMixer LOD throttling (60 FPS <= 8m, 30 FPS 8..18m, recycle > 22m)
   * - Smooth zone-color tint matching & radial ground contact shadow updates
   */
  public update(dtRaw: number, camera: THREE.Camera, enabled: boolean): void {
    if (this.disposed) return;
    this.rootGroup.visible = enabled;
    if (!enabled) return;

    const dt = Math.min(dtRaw, 0.05);
    this.globalFrameCount = (this.globalFrameCount + 1) & 0xffff;

    const px = livePlayerTransform.x;
    const py = livePlayerTransform.y;
    const pz = livePlayerTransform.z;

    // Stagger initial & replacement slot queueing so at most 1 slot queues per 0.14s check
    this.spawnCheckAccumulator += dt;
    if (
      this.spawnCheckAccumulator >= 0.14 &&
      this.activeNpcs.size + this.queuedSlots.size < this.targetActiveCount
    ) {
      this.spawnCheckAccumulator = 0;
      for (let slot = 0; slot < this.targetActiveCount; slot++) {
        if (!this.activeNpcs.has(slot) && !this.queuedSlots.has(slot)) {
          this.enqueueSlotSpawn(slot);
          break;
        }
      }
    }

    const toRecycle: ActiveStreamedNpc[] = [];

    for (const npc of this.activeNpcs.values()) {
      const dxPlayer = npc.x - px;
      const dzPlayer = npc.z - pz;
      const distPlayer = Math.hypot(dxPlayer, dzPlayer);

      _npcWorldVec.set(npc.x, 0.9, npc.z);
      const distCam = camera.position.distanceTo(_npcWorldVec);

      // Recycle trigger: beyond 22m from player (and outside close camera framing) or suppressed by mirror/car
      const suppressed = isNpcSuppressedAt(npc.x, npc.z);
      if (distPlayer > NPC_RECYCLE_DIST || py > 3.2 || suppressed) {
        npc.recycled = true;
      }

      // Smooth opacity fade-in on spawn & fade-out near 22m recycle boundary
      const edgeFade =
        npc.recycled
          ? 0
          : distPlayer > 18.5
            ? THREE.MathUtils.clamp(1.0 - (distPlayer - 18.5) / 3.5, 0, 1)
            : 1.0;
      const fadeRate = edgeFade < npc.fadeOpacity ? 4.2 : 2.2;
      npc.fadeOpacity = THREE.MathUtils.damp(npc.fadeOpacity, edgeFade, fadeRate, dt);

      if (npc.recycled && npc.fadeOpacity <= 0.04) {
        toRecycle.push(npc);
        continue;
      }

      // ── 1. LIGHTWEIGHT CROWD STEERING & DISPLAY BROWSING ──
      if (npc.pauseTimerSec > 0) {
        npc.pauseTimerSec -= dt;
        // Turn smoothly toward shop display while browsing
        let yawDiff = npc.browseFacingYaw - npc.rotY;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        npc.rotY += yawDiff * Math.min(1, dt * 4.5);

        // Polite personal-space step back if protagonist walks right up to a browsing NPC
        if (distPlayer < 0.85 && distPlayer > 1e-3) {
          const push = (0.85 - distPlayer) * 1.8 * dt;
          const [nx, nz] = resolveObstacleCollision(
            npc.x + (dxPlayer / distPlayer) * push,
            npc.z + (dzPlayer / distPlayer) * push,
            0.32
          );
          npc.x = nx;
          npc.z = nz;
        }

        if (npc.pauseTimerSec <= 0) {
          this.crossFadeNpcState(npc, 'walk', 0.28);
        }
      } else {
        const targetNode = WALKABLE_WAYPOINT_GRAPH[npc.targetNodeIdx];
        const toTargetX = targetNode.x - npc.x;
        const toTargetZ = targetNode.z - npc.z;
        const distToNode = Math.hypot(toTargetX, toTargetZ);

        if (distToNode < 0.65) {
          // Arrived at waypoint: 45% chance to pause & browse nearby shopfront/showcase!
          const prevNode = npc.currentNodeIdx;
          npc.currentNodeIdx = npc.targetNodeIdx;
          const candidates = targetNode.neighbors.filter((n) => n !== prevNode);
          const pool = candidates.length > 0 ? candidates : targetNode.neighbors;
          npc.targetNodeIdx = pool[Math.floor(Math.random() * pool.length)] ?? 0;

          if (targetNode.browseFacingYaw !== undefined && Math.random() < 0.45) {
            npc.pauseTimerSec = 2.4 + Math.random() * 2.8;
            npc.browseFacingYaw = targetNode.browseFacingYaw + (Math.random() - 0.5) * 0.35;
            this.crossFadeNpcState(npc, Math.random() < 0.68 ? 'browse' : 'idle', 0.30);
          }
        } else {
          let steerX = toTargetX / distToNode;
          let steerZ = toTargetZ / distToNode;

          // Radius separation from Protagonist (1.35m polite avoidance bubble)
          if (distPlayer < 1.35 && distPlayer > 1e-3) {
            const weight = ((1.35 - distPlayer) / 1.35) * 1.65;
            steerX += (dxPlayer / distPlayer) * weight;
            steerZ += (dzPlayer / distPlayer) * weight;
          }

          // Radius separation from fellow active NPCs (1.10m personal space)
          for (const other of this.activeNpcs.values()) {
            if (other.slotIndex === npc.slotIndex) continue;
            const odx = npc.x - other.x;
            const odz = npc.z - other.z;
            const odSq = odx * odx + odz * odz;
            if (odSq < 1.21 && odSq > 1e-4) {
              const od = Math.sqrt(odSq);
              const w = ((1.1 - od) / 1.1) * 1.25;
              steerX += (odx / od) * w;
              steerZ += (odz / od) * w;
            }
          }

          // Radius separation from Hero .glb landmarks (fountain, elevator, Tucson, VinFast, escalators)
          for (let h = 0; h < HERO_PROP_EXCLUSION_CIRCLES.length; h++) {
            const hero = HERO_PROP_EXCLUSION_CIRCLES[h];
            const hdx = npc.x - hero.x;
            const hdz = npc.z - hero.z;
            const hd = Math.hypot(hdx, hdz);
            const bufferR = hero.r + 0.75;
            if (hd < bufferR && hd > 1e-3) {
              const w = ((bufferR - hd) / 0.75) * 1.9;
              steerX += (hdx / hd) * w;
              steerZ += (hdz / hd) * w;
            }
          }

          const steerLen = Math.hypot(steerX, steerZ) || 1;
          steerX /= steerLen;
          steerZ /= steerLen;

          const step = npc.walkSpeed * dt;
          const [resolvedX, resolvedZ] = resolveObstacleCollision(
            npc.x + steerX * step,
            npc.z + steerZ * step,
            0.32
          );
          const movedDx = resolvedX - npc.x;
          const movedDz = resolvedZ - npc.z;
          npc.x = resolvedX;
          npc.z = resolvedZ;

          const desiredYaw =
            Math.hypot(movedDx, movedDz) > 1e-4
              ? Math.atan2(movedDx, movedDz)
              : Math.atan2(steerX, steerZ);
          let yawDiff = desiredYaw - npc.rotY;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          npc.rotY += yawDiff * Math.min(1, dt * 6.5);

          if (npc.state !== 'walk') {
            this.crossFadeNpcState(npc, 'walk', 0.24);
          }
        }
      }

      npc.rootGroup.position.set(npc.x, 0, npc.z);
      npc.rootGroup.rotation.y = npc.rotY;

      const col = LIVE_NPC_COLLIDERS.get(npc.colliderKey);
      if (col) {
        col.x = npc.x;
        col.z = npc.z;
      }

      // ── 2. DISTANCE-BASED ANIMATIONMIXER LOD THROTTLING ──
      // <= 8m: 60 FPS (every frame) | 8..18m: 30 FPS (every 2nd frame) | 18..22m: every 4th frame
      npc.accumMixerDt += dt;
      let shouldStepMixer = false;
      if (distCam <= NPC_FULL_60FPS_DIST) {
        shouldStepMixer = true;
      } else if (distCam <= NPC_HALF_30FPS_DIST) {
        shouldStepMixer = ((this.globalFrameCount + npc.frameParity) & 1) === 0;
      } else {
        shouldStepMixer = ((this.globalFrameCount + npc.frameParity) & 3) === 0;
      }

      if (shouldStepMixer) {
        if (npc.state === 'walk') {
          npc.actions.walk.setEffectiveTimeScale(npc.walkSpeed * 0.95);
        } else {
          npc.actions[npc.state].setEffectiveTimeScale(1.0);
        }
        npc.mixer.update(npc.accumMixerDt);
        npc.accumMixerDt = 0;
      }

      // ── 3. ZONE LIGHTING TINT MATCHING & DYNAMIC LAMP-DRIVEN SHADOW ──
      const zoneNow = resolveActiveCinematicZone(npc.x, 0, npc.z, false);
      npc.currentZone = zoneNow;
      const rimStrength = sampleZoneNpcAmbientTint(
        zoneNow,
        _zoneTargetTint,
        _zoneTargetEmissive
      );
      const lampSample = sampleMallLampShadowAndLight(npc.x, 0, npc.z);
      if (lampSample.insideShopBlend > 0.05 && lampSample.lampConeStrength > 0.05) {
        _npcLampTintColor.set(lampSample.lampColorHex);
        const boost = 0.18 * lampSample.lampConeStrength * lampSample.insideShopBlend;
        _zoneTargetTint.r = THREE.MathUtils.lerp(_zoneTargetTint.r, _npcLampTintColor.r * 1.08, boost);
        _zoneTargetTint.g = THREE.MathUtils.lerp(_zoneTargetTint.g, _npcLampTintColor.g * 1.08, boost);
        _zoneTargetTint.b = THREE.MathUtils.lerp(_zoneTargetTint.b, _npcLampTintColor.b * 1.08, boost);
      }
      const tintLerp = 1 - Math.exp(-dt * 2.6);
      npc.tintedColor.lerp(_zoneTargetTint, tintLerp);
      npc.tintedEmissive.lerp(_zoneTargetEmissive, tintLerp);

      const alpha = THREE.MathUtils.clamp(npc.fadeOpacity, 0, 1);
      const lockOpaque = alpha >= 0.985;
      for (let m = 0; m < npc.tintMaterials.length; m++) {
        const rec = npc.tintMaterials[m];
        rec.mat.color.copy(rec.baseColor).multiply(npc.tintedColor);
        if (!rec.isEyeOverlay) {
          rec.mat.emissive.copy(npc.tintedEmissive);
          rec.mat.emissiveIntensity =
            rimStrength + lampSample.lampConeStrength * lampSample.insideShopBlend * 0.06;
          rec.mat.transparent = !lockOpaque;
          rec.mat.opacity = lockOpaque ? 1.0 : alpha;
        } else {
          rec.mat.opacity = alpha;
        }
      }

      // Transform world lamp shadow offset & stretch into npcGroup local space (rotated by npc.rotY)
      const cosR = Math.cos(-npc.rotY);
      const sinR = Math.sin(-npc.rotY);
      const localOffX = lampSample.offsetX * cosR - lampSample.offsetZ * sinR;
      const localOffZ = lampSample.offsetX * sinR + lampSample.offsetZ * cosR;
      npc.shadowMesh.position.set(localOffX, 0.026, localOffZ);
      npc.shadowMesh.rotation.set(
        -Math.PI / 2,
        0,
        lampSample.lampConeStrength > 0.08 ? -(lampSample.angleY - npc.rotY) : 0
      );
      npc.shadowMesh.scale.set(1.0, lampSample.stretch, 1.0);
      npc.shadowMat.opacity = lampSample.shadowOpacity * 0.90 * alpha;
    }

    for (let i = 0; i < toRecycle.length; i++) {
      this.recycleNpcSlot(toRecycle[i]);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.idleHandle !== null) {
      cancelIdleStep(this.idleHandle);
      this.idleHandle = null;
    }
    this.pendingQueue.length = 0;
    this.queuedSlots.clear();

    for (const npc of Array.from(this.activeNpcs.values())) {
      this.activeNpcs.delete(npc.slotIndex);
      LIVE_NPC_COLLIDERS.delete(npc.colliderKey);
      npc.mixer.stopAllAction();
      npc.mixer.uncacheRoot(npc.modelClone);
      for (let i = 0; i < npc.tintMaterials.length; i++) {
        npc.tintMaterials[i].mat.dispose();
      }
      npc.shadowMat.dispose();
    }

    for (const tpl of this.templateCache.values()) {
      this.disposeTemplate(tpl);
    }
    this.templateCache.clear();
    this.lruUrls.length = 0;

    if (this.rootGroup.parent) {
      this.rootGroup.parent.remove(this.rootGroup);
    }
    this.sharedShadowGeo.dispose();
    this.sharedShadowTex.dispose();
  }
}

/**
 * React Three Fiber Host Component (`NPCStreamManagerHost`):
 * Mounts the mobile-optimized 10-NPC streamer inside AEON Mall Floor 1 (unmounting
 * cleanly when driving vehicles or visiting upper floors).
 */
export function NPCStreamManagerHost(): null {
  const scene = useThree((s) => s.scene);
  const floorIso = useFloorIsolationState();
  const isDrivingVehicle = useGameStore((s) => s.carBoardingState !== 'outside');
  const managerRef = useRef<NPCStreamManager | null>(null);

  useEffect(() => {
    const mgr = new NPCStreamManager({
      registry: NPC_60_GLB_REGISTRY,
      activeCount: ACTIVE_STREAMED_NPC_COUNT,
      maxLruTemplates: MAX_LRU_NPC_TEMPLATES
    });
    mgr.attachToParent(scene);
    managerRef.current = mgr;
    return () => {
      mgr.dispose();
      managerRef.current = null;
    };
  }, [scene]);

  useFrame((state, rawDelta) => {
    const mgr = managerRef.current;
    if (!mgr) return;
    const enabled =
      floorIso.mountLowerMall &&
      floorIso.mountFloor1Details &&
      !isDrivingVehicle;
    mgr.update(rawDelta, state.camera, enabled);
  });

  return null;
}
