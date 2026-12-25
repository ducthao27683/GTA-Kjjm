import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { liveCarState } from './carState';
import { liveScooterState } from './vinfastState';
import { livePlayerTransform } from './characterRefinement';
import {
  acquireStreamingPosterTexture,
  getBasicLowResPosterSwatch,
  purgeUnusedStreamingPosterTextures,
  releaseStreamingPosterTexture
} from './staticModelLocalCache';
import { purgeInactiveFloorLodVram } from './lodModelVramManager';
import { liveElevatorState, liveEscalatorState } from './verticalTransportState';
import { liveVillaState } from './villaApartmentState';
import { refreshZoneNpcPool } from './npcGlbPool';
import {
  disposeSubtreeGpuResources,
  enqueueGpuTexturesFromObject,
  requestAsyncShaderCompile
} from './gpuStreamingScheduler';
import { evictSafeGltfCacheMatching } from './safeTextureLoader';

/**
 * 3-Tier Spatial + Directional + Floor-Aware Streaming LOD Level:
 * - Tier 0 (BASIC — >20m in view, different floor, or evicted behind player):
 *     Lightweight basic silhouette / architectural shell only, low-res poster swatches.
 * - Tier 1 (MID — approaching 11m..20m in front on active floor):
 *     Primary furniture, counters, racks, booths & seating stream in progressively.
 * - Tier 2 (FULL — <=11m or inside Shop/Zone on active floor):
 *     Priority full detail: micro-props, products, crisp textures, lighting & fine animations.
 *
 * Zones behind the player's back (>5.5m behind for >1.4s) or far away (>28m for >2.5s)
 * unmount their high-detail subtrees and dispose locally owned GPU geometries/materials/textures
 * to actively free RAM & VRAM.
 */
export type LodTier = 0 | 1 | 2;
export type MallFloorTarget = 1 | 2 | 4 | 'both';

export interface ZoneBounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BlueprintZoneMeta extends ZoneBounds2D {
  id: string;
  code: string;
  name: string;
  category: 'fnb' | 'retail' | 'supermarket' | 'landmark' | 'service' | 'showroom';
  color: string;
  hasLowCeiling: boolean;
  floor?: MallFloorTarget;
}

/**
 * Master directory of every Ground Floor (Tầng 1 AEON MALL) blueprint zone,
 * powering the 3D spatial streaming LOD engine and the interactive Floor Plan Mini-Map HUD.
 * Note: Car showroom (`tucson-zone`) and Motorcycle showroom (`vinfast-zone`) footprints
 * are expanded +3m outward on all 4 sides so their detailed vehicles & pavilions load early.
 */
export const MALL_ZONES_DIRECTORY: BlueprintZoneMeta[] = [
  // Row 1 (North Outer — with Shop Ceiling)
  {
    id: 'o1-2-bbq',
    code: 'Ô 1 + Ô 2',
    name: 'Golden Gate BBQ (Buffet nướng)',
    category: 'fnb',
    color: '#e5a468',
    minX: -46.5,
    maxX: -13.0,
    minZ: -53.0,
    maxZ: -38.0,
    hasLowCeiling: true
  },
  {
    id: 'sport-the-thao',
    code: 'Sảnh Bắc',
    name: 'Sport - Thể thao',
    category: 'retail',
    color: '#38bdf8',
    minX: -7.5,
    maxX: 7.5,
    minZ: -53.0,
    maxZ: -38.0,
    hasLowCeiling: false
  },
  {
    id: 'o5-o6-game-center',
    code: 'Ô 5 - 6',
    name: 'GAME CENTER',
    category: 'retail',
    color: '#c026d3',
    minX: 13.0,
    maxX: 53.0,
    minZ: -53.0,
    maxZ: -38.0,
    hasLowCeiling: true
  },

  // Row 2 (North Inner — NO Low Ceiling / Thông tầng)
  {
    id: 'o3-highlands',
    code: 'Ô 3',
    name: 'Highlands Coffee',
    category: 'fnb',
    color: '#e8b97e',
    minX: -53.0,
    maxX: -38.0,
    minZ: -28.0,
    maxZ: -13.0,
    hasLowCeiling: false
  },
  {
    id: 'o4-bakery',
    code: 'Ô 4',
    name: 'Kem & Bánh mỳ',
    category: 'fnb',
    color: '#e8b97e',
    minX: -28.0,
    maxX: -13.0,
    minZ: -28.0,
    maxZ: -13.0,
    hasLowCeiling: false
  },
  {
    id: 'o7-watch',
    code: 'Ô 7',
    name: 'Đồng hồ & Kính mắt',
    category: 'retail',
    color: '#e8d49c',
    minX: 13.0,
    maxX: 28.0,
    minZ: -28.0,
    maxZ: -13.0,
    hasLowCeiling: false
  },
  {
    id: 'o8-jewelry',
    code: 'Ô 8',
    name: 'Trang sức & Kim cương',
    category: 'retail',
    color: '#e8d49c',
    minX: 38.0,
    maxX: 53.0,
    minZ: -28.0,
    maxZ: -13.0,
    hasLowCeiling: false
  },

  // Central Grand Avenue Landmarks (Car & Motorbike showrooms expanded +3m on all sides!)
  {
    id: 'tucson-zone',
    code: 'Showroom',
    name: 'Khu trưng bày ô tô Tucson',
    category: 'showroom',
    color: '#93c5fd',
    minX: -45.5,
    maxX: -25.5,
    minZ: -8.5,
    maxZ: 8.5,
    hasLowCeiling: false
  },
  {
    id: 'glass-elevator',
    code: 'Thang máy',
    name: 'Thang máy kính quan sát',
    category: 'landmark',
    color: '#7dd3fc',
    minX: -21.2,
    maxX: -15.8,
    minZ: -2.7,
    maxZ: 2.7,
    hasLowCeiling: false,
    floor: 'both'
  },
  {
    id: 'central-fountain',
    code: 'Sảnh TT',
    name: 'Đài phun nước Trung tâm',
    category: 'landmark',
    color: '#38bdf8',
    minX: -12.5,
    maxX: 12.5,
    minZ: -12.5,
    maxZ: 12.5,
    hasLowCeiling: false
  },
  {
    id: 'escalators',
    code: 'Thang cuốn',
    name: 'Thang cuốn lên Tầng 2',
    category: 'landmark',
    color: '#94a3b8',
    minX: 18.0,
    maxX: 31.0,
    minZ: -3.2,
    maxZ: 3.2,
    hasLowCeiling: false,
    floor: 'both'
  },
  {
    id: 'vinfast-zone',
    code: 'Showroom',
    name: 'Khu trưng bày xe máy VinFast',
    category: 'showroom',
    color: '#fbbf24',
    minX: 38.0,
    maxX: 53.0,
    minZ: -11.5,
    maxZ: 11.5,
    hasLowCeiling: false
  },

  // West Wall Services
  {
    id: 'massage-row',
    code: 'Dịch vụ',
    name: 'Hàng 5 ghế mát-xa',
    category: 'service',
    color: '#c084fc',
    minX: -62.2,
    maxX: -58.5,
    minZ: -21.0,
    maxZ: -9.0,
    hasLowCeiling: true
  },
  {
    id: 'atm-row',
    code: 'Dịch vụ',
    name: 'Hàng cây ATM',
    category: 'service',
    color: '#a78bfa',
    minX: -62.4,
    maxX: -58.5,
    minZ: 9.0,
    maxZ: 21.0,
    hasLowCeiling: true
  },

  // Row 3 (South Inner — NO Low Ceiling / Thông tầng)
  {
    id: 'o9-uniqlo',
    code: 'Ô 9',
    name: 'UNIQLO LifeWear',
    category: 'retail',
    color: '#b7d6a8',
    minX: -53.0,
    maxX: -38.0,
    minZ: 13.0,
    maxZ: 28.0,
    hasLowCeiling: false
  },
  {
    id: 'o10-canifa',
    code: 'Ô 10',
    name: 'Shop Canifa',
    category: 'retail',
    color: '#b7d6a8',
    minX: -28.0,
    maxX: -13.0,
    minZ: 13.0,
    maxZ: 28.0,
    hasLowCeiling: false
  },

  // Row 4 (South Outer — with Shop Ceiling)
  {
    id: 'o11-salon',
    code: 'Ô 11',
    name: 'JR Beauty Salon',
    category: 'retail',
    color: '#c3dcb7',
    minX: -53.0,
    maxX: -38.0,
    minZ: 38.0,
    maxZ: 53.0,
    hasLowCeiling: true
  },
  {
    id: 'o12-vascara',
    code: 'Ô 12',
    name: 'Giày dép · Túi xách · Mũ nón',
    category: 'retail',
    color: '#c3dcb7',
    minX: -28.0,
    maxX: -13.0,
    minZ: 38.0,
    maxZ: 53.0,
    hasLowCeiling: true
  },

  // South-East Mega Supermarket
  {
    id: 'o13-14-winmart',
    code: 'Ô 13, 14',
    name: 'Siêu thị WinMart',
    category: 'supermarket',
    color: '#e7a49c',
    minX: 13.0,
    maxX: 48.5,
    minZ: 13.0,
    maxZ: 48.5,
    hasLowCeiling: true
  }
];

// ============================================================================
// SHARED CAMERA / FLOOR / PROGRESSIVE STREAMING BUDGET STATE (Zero GC per frame)
// ============================================================================

export type ShopRevealStage = 0 | 1 | 2 | 3;

export const LOD_DIST_DETAIL_ENTER = 40.0; // Preload / Look-ahead Ring (<= 40m ahead: mounts early before Active Ring!)
export const LOD_DIST_CONTENT_ENTER = 30.0; // Mid Ring (<= 30m ahead: NPCs, Posters/Art, Products)
export const LOD_DIST_FULL_ENTER = 24.0;   // Active Display Ring (<= 24m ahead: 100% PBR, Shading & Lighting)
export const NEAR_SHOP_FULL_LOCK_DIST = 18.0; // <= 18m guarantees 100% Stage-3 shop detail in any direction
export const LOD_DIST_HYSTERESIS = 6.0;    // generous hysteresis band prevents boundary thrashing
export const LOD_DIST_EVICT_FAR = 58.0;    // Unload Ring (> 58m > Preload Ring: explicitly disposes GPU VRAM!)
export const LOD_BEHIND_MIN_DIST = 16.0;   // never evict anything within 16m behind player
export const LOD_BEHIND_DOT = -0.25;       // behind camera/player back

export const liveLodCameraState = {
  ax: 0,
  ay: 0,
  az: 9,
  /** Smoothed horizontal velocity (m/s) & predictive lookahead focus `P_pred = P + V * lookaheadSec` */
  vx: 0,
  vz: 0,
  speed: 0,
  axPred: 0,
  azPred: 9,
  activeFloor: 1 as 1 | 2 | 4,
  /**
   * Floor the player has stepped out onto (`1 | 2 | 4`).
   * Once committed to a floor (outside elevator/escalator), ALL other floors' loading stops
   * and their GPU/VRAM resources are unmounted & disposed!
   */
  committedFloor: 1 as 1 | 2 | 4,
  /** True while inside a Floor 4 Luxury Apartment (401..406) or loading into one */
  isInsideVillaApartment: false,
  /** True when riding Elevator Cabin A so destination floor foyer can pre-mount right before door open */
  isRidingElevator: false,
  elevatorTargetFloor: 1 as 1 | 2 | 4,
  camX: 0,
  camY: 2.2,
  camZ: 13,
  fwdX: 0,
  fwdZ: -1,
  /** Travel direction vector when moving (falls back to camera forward when idle) */
  moveDirX: 0,
  moveDirZ: -1,
  isMoving: false,
  prevAx: 0,
  prevAz: 9,
  frameId: 0,
  frameStreamStartMs: 0,
  maxStreamMsPerFrame: 2.6,
  upgradesThisFrame: 0,
  maxUpgradesPerFrame: 2,
  evictionsThisFrame: 0,
  maxEvictionsPerFrame: 1,
  /** Strict near-to-far dynamic distance ceiling per frame so closer zones ALWAYS load before farther ones */
  nearestPendingUpgradeDist: Infinity,
  lastFrameNearestUpgradeDist: Infinity,
  /** Poster streaming budget per frame */
  posterUpgradesThisFrame: 0,
  maxPosterUpgradesPerFrame: 4,
  /** Currently occupied Shop / Showroom / Service zone ID (null when in atrium/corridor or Floor 2) */
  activeInsideZoneId: null as string | null,
  activeInsideZoneBounds: null as ZoneBounds2D | null,
  activeInsideZoneCategory: null as BlueprintZoneMeta['category'] | null
};

export const zoneRevealTimestamps = new Map<string, number>();
export const zoneRevealStages = new Map<string, ShopRevealStage>();

export function getZoneRevealStageById(zoneId: string | null): ShopRevealStage {
  if (!zoneId) return 3;
  return zoneRevealStages.get(zoneId) ?? 0;
}

export const liveLodTelemetry = {
  nearZoneCount: 0,
  midZoneCount: 0,
  farZoneCount: 0,
  evictedBehindCount: 0
};

const _camDir = new THREE.Vector3();
const floorListeners = new Set<(floor: 1 | 2 | 4) => void>();

export interface FloorIsolationSnapshot {
  activeFloor: 1 | 2 | 4;
  committedFloor: 1 | 2 | 4;
  approachingFloor: 1 | 2 | 4 | null;
  floor1Stage: 0 | 1 | 2;
  floor2Stage: 0 | 1 | 2 | 3;
  isInsideVillaApartment: boolean;
  mountLowerMall: boolean;
  mountFloor1Details: boolean;
  mountFloor2Details: boolean;
  mountFloor4Corridor: boolean;
  mountElevatorShaft: boolean;
}

const isolationListeners = new Set<(snap: FloorIsolationSnapshot) => void>();
let currentIsolationSnapshot: FloorIsolationSnapshot = {
  activeFloor: 1,
  committedFloor: 1,
  approachingFloor: null,
  floor1Stage: 2,
  floor2Stage: 0,
  isInsideVillaApartment: false,
  mountLowerMall: true,
  mountFloor1Details: true,
  mountFloor2Details: false,
  mountFloor4Corridor: false,
  mountElevatorShaft: true
};

const FLOOR1_GLB_EVICT_PATTERNS: readonly RegExp[] = [
  /\/Tang1\//i,
  /\/shops\/(gamecenter|cafe|bbq|bakery|winmart|salon|sport|vascara|uniqlo|canifa|jewelry|watch)/i,
  /XE_Tucson|XE_Mec|VinFast/i
];

const FLOOR2_GLB_EVICT_PATTERNS: readonly RegExp[] = [
  /HOT_ChimPhuong|MB_TrucThang|LinhCS|SUNG_Aka47/i
];

const FLOOR4_GLB_EVICT_PATTERNS: readonly RegExp[] = [
  /\/Tang4\/|villa|apartment/i
];

let isFocusedMinigameVramActive = false;

/**
 * Activates focused minigame VRAM isolation (e.g. Top-Down 3D Billiards Solo):
 * keeps ONLY the immediate area around the player and evicts distant shops/zones from VRAM.
 */
export function setFocusedMinigameVramMode(active: boolean): void {
  if (isFocusedMinigameVramActive === active) return;
  isFocusedMinigameVramActive = active;
  if (active) {
    purgeInactiveFloorLodVram();
    purgeUnusedStreamingPosterTextures();
    evictSafeGltfCacheMatching([
      /\/shops\/(cafe|bbq|bakery|winmart|salon|sport|vascara|uniqlo|canifa|jewelry|watch)/i,
      /XE_Tucson|XE_Mec|VinFast|HOT_ChimPhuong|MB_TrucThang|LinhCS/i
    ]);
  }
}

function computeFloorIsolationSnapshot(): FloorIsolationSnapshot {
  const insideApt = Boolean(liveVillaState.activeApartmentCode);
  const inElev = liveElevatorState.playerInside;
  const escDir = liveEscalatorState.riding;
  const inEsc = escDir !== null;
  const escProg = liveEscalatorState.progress; // 0 = Floor 1 bottom, 1 = Floor 2 top
  const activeF = liveLodCameraState.activeFloor;
  const committedF = liveLodCameraState.committedFloor;
  const elevY = liveElevatorState.cabinY;
  const elevTarget = liveElevatorState.targetFloor;

  if (insideApt) {
    return {
      activeFloor: 4,
      committedFloor: 4,
      approachingFloor: null,
      floor1Stage: 0,
      floor2Stage: 0,
      isInsideVillaApartment: true,
      mountLowerMall: false,
      mountFloor1Details: false,
      mountFloor2Details: false,
      mountFloor4Corridor: false,
      mountElevatorShaft: false
    };
  }

  if (committedF === 4 && !inElev) {
    return {
      activeFloor: 4,
      committedFloor: 4,
      approachingFloor: null,
      floor1Stage: 0,
      floor2Stage: 0,
      isInsideVillaApartment: false,
      mountLowerMall: false,
      mountFloor1Details: false,
      mountFloor2Details: false,
      mountFloor4Corridor: true,
      mountElevatorShaft: true
    };
  }

  if (committedF === 2 && !inElev && !inEsc) {
    return {
      activeFloor: 2,
      committedFloor: 2,
      approachingFloor: null,
      floor1Stage: 0,
      floor2Stage: 3,
      isInsideVillaApartment: false,
      mountLowerMall: true,
      mountFloor1Details: false,
      mountFloor2Details: true,
      mountFloor4Corridor: false,
      mountElevatorShaft: true
    };
  }

  if (committedF === 1 && !inElev && !inEsc) {
    return {
      activeFloor: 1,
      committedFloor: 1,
      approachingFloor: null,
      floor1Stage: 2,
      floor2Stage: 0,
      isInsideVillaApartment: false,
      mountLowerMall: true,
      mountFloor1Details: true,
      mountFloor2Details: false,
      mountFloor4Corridor: false,
      mountElevatorShaft: true
    };
  }

  // ── PROGRESSIVE CROSS-FLOOR STREAMING ON MOVING ESCALATOR (Floor 1 <-> Floor 2) ──
  if (inEsc) {
    if (escDir === 'up') {
      // Ascending Floor 1 -> Floor 2: preload Floor 2 in 3 stages, release Floor 1 once past 62% up!
      const f2Stage: 0 | 1 | 2 | 3 =
        escProg >= 0.62 ? 3 : escProg >= 0.42 ? 2 : escProg >= 0.20 ? 1 : 0;
      const keepF1 = escProg < 0.62;
      return {
        activeFloor: activeF,
        committedFloor: committedF,
        approachingFloor: 2,
        floor1Stage: keepF1 ? 1 : 0,
        floor2Stage: f2Stage,
        isInsideVillaApartment: false,
        mountLowerMall: true,
        mountFloor1Details: keepF1,
        mountFloor2Details: f2Stage > 0,
        mountFloor4Corridor: false,
        mountElevatorShaft: true
      };
    } else {
      // Descending Floor 2 -> Floor 1: preload Floor 1 progressively, release Floor 2 once below 42%!
      const mountF1 = escProg <= 0.72;
      const keepF2 = escProg > 0.42;
      const f2Stage: 0 | 1 | 2 | 3 = keepF2 ? (escProg > 0.65 ? 3 : 2) : 0;
      return {
        activeFloor: activeF,
        committedFloor: committedF,
        approachingFloor: 1,
        floor1Stage: mountF1 ? (escProg <= 0.30 ? 2 : 1) : 0,
        floor2Stage: f2Stage,
        isInsideVillaApartment: false,
        mountLowerMall: true,
        mountFloor1Details: mountF1,
        mountFloor2Details: keepF2,
        mountFloor4Corridor: false,
        mountElevatorShaft: true
      };
    }
  }

  // ── PROGRESSIVE CROSS-FLOOR STREAMING IN PANORAMIC GLASS ELEVATOR (T1 <-> T2 <-> T4) ──
  if (elevTarget === 4) {
    // Heading UP to Floor 4 (Y = 18.2m): drop Floor 1 early (>3.2m), drop Floor 2 & Lower Mall mid-ride (>9.6m),
    // and start pre-mounting Floor 4 Corridor smoothly from Y >= 11.0m!
    const keepF1 = elevY < 3.2;
    const keepF2 = elevY >= 2.6 && elevY < 9.6;
    const mountLower = elevY < 10.2;
    const mountF4 = elevY >= 11.0;
    return {
      activeFloor: activeF,
      committedFloor: committedF,
      approachingFloor: 4,
      floor1Stage: keepF1 ? 1 : 0,
      floor2Stage: keepF2 ? 2 : 0,
      isInsideVillaApartment: false,
      mountLowerMall: mountLower,
      mountFloor1Details: keepF1,
      mountFloor2Details: keepF2,
      mountFloor4Corridor: mountF4,
      mountElevatorShaft: true
    };
  }

  if (elevTarget === 2) {
    // Approaching Floor 2 (Y = 6.2m) from either Floor 1 or Floor 4:
    const distToF2 = Math.abs(elevY - 6.2);
    const f2Stage: 0 | 1 | 2 | 3 =
      distToF2 <= 2.2 ? 3 : distToF2 <= 3.8 ? 2 : distToF2 <= 5.4 ? 1 : 0;
    const keepF1 = elevY < 3.4;
    const keepF4 = elevY > 13.6;
    const mountLower = elevY < 12.2;
    return {
      activeFloor: activeF,
      committedFloor: committedF,
      approachingFloor: 2,
      floor1Stage: keepF1 ? 1 : 0,
      floor2Stage: f2Stage,
      isInsideVillaApartment: false,
      mountLowerMall: mountLower,
      mountFloor1Details: keepF1,
      mountFloor2Details: f2Stage > 0,
      mountFloor4Corridor: keepF4,
      mountElevatorShaft: true
    };
  }

  // Heading DOWN to Floor 1 (Y = 0m) from Floor 2 or Floor 4:
  const keepF4 = elevY > 13.5;
  const keepF2 = elevY > 3.6 && elevY < 9.5 && committedF === 2;
  const mountLower = elevY <= 8.5;
  const mountF1 = elevY <= 4.4;
  return {
    activeFloor: activeF,
    committedFloor: committedF,
    approachingFloor: 1,
    floor1Stage: mountF1 ? (elevY <= 1.6 ? 2 : 1) : 0,
    floor2Stage: keepF2 ? 2 : 0,
    isInsideVillaApartment: false,
    mountLowerMall: mountLower,
    mountFloor1Details: mountF1,
    mountFloor2Details: keepF2,
    mountFloor4Corridor: keepF4,
    mountElevatorShaft: true
  };
}

function snapshotsEqual(a: FloorIsolationSnapshot, b: FloorIsolationSnapshot): boolean {
  return (
    a.activeFloor === b.activeFloor &&
    a.committedFloor === b.committedFloor &&
    a.approachingFloor === b.approachingFloor &&
    a.floor1Stage === b.floor1Stage &&
    a.floor2Stage === b.floor2Stage &&
    a.isInsideVillaApartment === b.isInsideVillaApartment &&
    a.mountLowerMall === b.mountLowerMall &&
    a.mountFloor1Details === b.mountFloor1Details &&
    a.mountFloor2Details === b.mountFloor2Details &&
    a.mountFloor4Corridor === b.mountFloor4Corridor &&
    a.mountElevatorShaft === b.mountElevatorShaft
  );
}

export function useFloorIsolationState(): FloorIsolationSnapshot {
  const [snap, setSnap] = useState<FloorIsolationSnapshot>(() => currentIsolationSnapshot);
  useEffect(() => {
    setSnap(currentIsolationSnapshot);
    isolationListeners.add(setSnap);
    return () => {
      isolationListeners.delete(setSnap);
    };
  }, []);
  return snap;
}

/** Returns true if point (px, pz) lies inside AABB expanded by `margin` meters. */
export function isPointInsideBounds2D(
  px: number,
  pz: number,
  b: ZoneBounds2D,
  margin = 0
): boolean {
  return (
    px >= b.minX - margin &&
    px <= b.maxX + margin &&
    pz >= b.minZ - margin &&
    pz <= b.maxZ + margin
  );
}

/** Returns true if two 2D AABBs have meaningful interior overlap (same zone). */
function boundsOverlapMeaningfully(a: ZoneBounds2D, b: ZoneBounds2D): boolean {
  const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const overlapZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
  return overlapX > 1.0 && overlapZ > 1.0;
}

/** Finds any non-landmark Shop/Showroom/Service zone containing (px, pz) within `margin` meters. */
function findNonLandmarkZoneAtPoint(px: number, pz: number, margin = 0): BlueprintZoneMeta | null {
  for (let i = 0; i < MALL_ZONES_DIRECTORY.length; i++) {
    const z = MALL_ZONES_DIRECTORY[i];
    if (z.category === 'landmark') continue;
    if (isPointInsideBounds2D(px, pz, z, margin)) {
      return z;
    }
  }
  return null;
}

/** Identifies whether a zone/container belongs to the central atrium or corridor landmarks ("sảnh, hành lang"). */
function detectIsAtriumLandmark(name: string | undefined, meta: BlueprintZoneMeta | null): boolean {
  if (meta?.category === 'landmark') return true;
  if (!name) return false;
  const lower = name.toLowerCase();
  return (
    lower.includes('fountain') ||
    lower.includes('elevator') ||
    lower.includes('escalator') ||
    lower.includes('atrium') ||
    lower.includes('corridor') ||
    lower.includes('hall')
  );
}

/** Returns current active world (x, z) of the player, car, or VinFast scooter. */
export function getActiveActorXZ(): [number, number] {
  if (liveCarState.boardingState === 'seated') {
    return [liveCarState.x, liveCarState.z];
  }
  if (liveScooterState.isRiding) {
    return [liveScooterState.x, liveScooterState.z];
  }
  return [livePlayerTransform.x, livePlayerTransform.z];
}

export function getActiveActorY(): number {
  if (liveCarState.boardingState === 'seated') return liveCarState.y;
  if (liveScooterState.isRiding) return liveScooterState.y;
  return livePlayerTransform.y;
}

/**
 * Single centralized per-frame LOD director mounted once in AeonMallWorld.
 * Updates actor position, active floor (1 vs 2), active occupied Shop/Zone lock, camera forward vector,
 * and resets the progressive streaming frame budget so approaching multiple zones stays butter-smooth.
 */
export function MallLodDirector() {
  const { camera, gl } = useThree();
  const pendingVramPurgeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pendingVramPurgeTimerRef.current !== null) {
        window.clearTimeout(pendingVramPurgeTimerRef.current);
      }
    };
  }, []);

  useFrame((_, rawDelta) => {
    const [ax, az] = getActiveActorXZ();
    const ay = getActiveActorY();
    const nextFloor: 1 | 2 | 4 = ay > 12.5 ? 4 : ay > 2.8 ? 2 : 1;
    const dt = Math.max(rawDelta, 1e-4);

    const stepDx = ax - liveLodCameraState.prevAx;
    const stepDz = az - liveLodCameraState.prevAz;
    const stepDist = Math.hypot(stepDx, stepDz);
    // Ignore large teleport jumps (> 4m in a single frame) when estimating continuous velocity
    const rawVx = stepDist < 4.0 ? stepDx / dt : 0;
    const rawVz = stepDist < 4.0 ? stepDz / dt : 0;
    const vSmooth = Math.min(1, dt * 10);
    liveLodCameraState.vx = liveLodCameraState.vx * (1 - vSmooth) + rawVx * vSmooth;
    liveLodCameraState.vz = liveLodCameraState.vz * (1 - vSmooth) + rawVz * vSmooth;
    const speed = Math.hypot(liveLodCameraState.vx, liveLodCameraState.vz);
    liveLodCameraState.speed = speed;

    // Predictive velocity lookahead (`P_pred = P + V * T_lookahead`, capped at 9.5m ahead)
    const isVehicle = liveCarState.boardingState === 'seated' || liveScooterState.isRiding;
    const lookaheadSec = isVehicle ? 1.40 : 1.05;
    const rawLeadX = liveLodCameraState.vx * lookaheadSec;
    const rawLeadZ = liveLodCameraState.vz * lookaheadSec;
    const leadLen = Math.hypot(rawLeadX, rawLeadZ);
    const maxLead = 9.5;
    const leadScale = leadLen > maxLead ? maxLead / leadLen : 1.0;
    liveLodCameraState.axPred = ax + rawLeadX * leadScale;
    liveLodCameraState.azPred = az + rawLeadZ * leadScale;

    liveLodCameraState.prevAx = ax;
    liveLodCameraState.prevAz = az;
    liveLodCameraState.ax = ax;
    liveLodCameraState.ay = ay;
    liveLodCameraState.az = az;
    liveLodCameraState.camX = camera.position.x;
    liveLodCameraState.camY = camera.position.y;
    liveLodCameraState.camZ = camera.position.z;

    camera.getWorldDirection(_camDir);
    const lenXZ = Math.hypot(_camDir.x, _camDir.z);
    if (lenXZ > 1e-4) {
      liveLodCameraState.fwdX = _camDir.x / lenXZ;
      liveLodCameraState.fwdZ = _camDir.z / lenXZ;
    }

    if (speed > 0.32 && stepDist > 1e-4) {
      // Smoothly track true travel direction so behind-eviction tracks the back of movement!
      const tx = stepDx / stepDist;
      const tz = stepDz / stepDist;
      const mix = Math.min(1, dt * 8);
      const bx = liveLodCameraState.moveDirX * (1 - mix) + tx * mix;
      const bz = liveLodCameraState.moveDirZ * (1 - mix) + tz * mix;
      const bl = Math.hypot(bx, bz) || 1;
      liveLodCameraState.moveDirX = bx / bl;
      liveLodCameraState.moveDirZ = bz / bl;
      liveLodCameraState.isMoving = true;
    } else {
      liveLodCameraState.moveDirX = liveLodCameraState.fwdX;
      liveLodCameraState.moveDirZ = liveLodCameraState.fwdZ;
      liveLodCameraState.isMoving = false;
    }

    // Track which non-landmark Shop/Showroom/Service zone the player is currently standing inside.
    if (nextFloor === 1) {
      const insideZone = findNonLandmarkZoneAtPoint(ax, az, 0);
      liveLodCameraState.activeInsideZoneId = insideZone ? insideZone.id : null;
      liveLodCameraState.activeInsideZoneBounds = insideZone ?? null;
      liveLodCameraState.activeInsideZoneCategory = insideZone ? insideZone.category : null;
    } else {
      liveLodCameraState.activeInsideZoneId = null;
      liveLodCameraState.activeInsideZoneBounds = null;
      liveLodCameraState.activeInsideZoneCategory = null;
    }

    // Roll over near-to-far priority frontier from previous frame
    liveLodCameraState.lastFrameNearestUpgradeDist = liveLodCameraState.nearestPendingUpgradeDist;
    liveLodCameraState.nearestPendingUpgradeDist = Infinity;

    liveLodCameraState.frameId++;
    liveLodCameraState.frameStreamStartMs = performance.now();
    liveLodCameraState.upgradesThisFrame = 0;
    liveLodCameraState.evictionsThisFrame = 0;
    liveLodCameraState.posterUpgradesThisFrame = 0;

    if (nextFloor !== liveLodCameraState.activeFloor) {
      liveLodCameraState.activeFloor = nextFloor;
      floorListeners.forEach((cb) => cb(nextFloor));
    }

    const insideApt = Boolean(liveVillaState.activeApartmentCode);
    const inElev = liveElevatorState.playerInside;
    const inEsc = liveEscalatorState.riding !== null;
    liveLodCameraState.isInsideVillaApartment = insideApt;
    liveLodCameraState.isRidingElevator = inElev;
    liveLodCameraState.elevatorTargetFloor = liveElevatorState.targetFloor;

    // Commit strictly to the stepped-out floor once outside elevator & escalator
    if (insideApt) {
      liveLodCameraState.committedFloor = 4;
    } else if (!inElev && !inEsc) {
      liveLodCameraState.committedFloor = nextFloor;
    }

    const nextSnap = computeFloorIsolationSnapshot();
    if (!snapshotsEqual(nextSnap, currentIsolationSnapshot)) {
      const prevSnap = currentIsolationSnapshot;
      const departedFloor1 = prevSnap.mountFloor1Details && !nextSnap.mountFloor1Details;
      const departedFloor2 = prevSnap.mountFloor2Details && !nextSnap.mountFloor2Details;
      const departedFloor4 = prevSnap.mountFloor4Corridor && !nextSnap.mountFloor4Corridor;
      const floorOrModeChanged =
        departedFloor1 ||
        departedFloor2 ||
        departedFloor4 ||
        nextSnap.committedFloor !== prevSnap.committedFloor ||
        nextSnap.isInsideVillaApartment !== prevSnap.isInsideVillaApartment ||
        nextSnap.mountLowerMall !== prevSnap.mountLowerMall;
      currentIsolationSnapshot = nextSnap;
      isolationListeners.forEach((cb) => cb(nextSnap));

      // Immediately after React unmounts the departed floor's subtree, sweep & free its WebGL VRAM!
      if (floorOrModeChanged && typeof window !== 'undefined') {
        if (pendingVramPurgeTimerRef.current !== null) {
          window.clearTimeout(pendingVramPurgeTimerRef.current);
        }
        const evictPatterns: RegExp[] = [];
        if (departedFloor1 || (!nextSnap.mountFloor1Details && nextSnap.committedFloor !== 1)) {
          evictPatterns.push(...FLOOR1_GLB_EVICT_PATTERNS);
        }
        if (departedFloor2 || (!nextSnap.mountFloor2Details && nextSnap.committedFloor !== 2)) {
          evictPatterns.push(...FLOOR2_GLB_EVICT_PATTERNS);
        }
        if (departedFloor4 || (!nextSnap.mountFloor4Corridor && nextSnap.committedFloor !== 4 && !nextSnap.isInsideVillaApartment)) {
          evictPatterns.push(...FLOOR4_GLB_EVICT_PATTERNS);
        }
        pendingVramPurgeTimerRef.current = window.setTimeout(() => {
          pendingVramPurgeTimerRef.current = null;
          purgeInactiveFloorLodVram();
          purgeUnusedStreamingPosterTextures();
          if (evictPatterns.length > 0) {
            evictSafeGltfCacheMatching(evictPatterns);
          }
          gl.renderLists.dispose();
        }, 64);
      }
    }
  });

  return null;
}

/** Reactive hook returning the floor the player is currently standing on (1, 2, or 4). */
export function useActiveMallFloor(): 1 | 2 | 4 {
  const [floor, setFloor] = useState<1 | 2 | 4>(() => liveLodCameraState.activeFloor);
  useEffect(() => {
    setFloor(liveLodCameraState.activeFloor);
    floorListeners.add(setFloor);
    return () => {
      floorListeners.delete(setFloor);
    };
  }, []);
  return floor;
}

/** Shortest horizontal distance from point (px, pz) to an AABB (0 if inside). */
export function distanceToBounds2D(px: number, pz: number, b: ZoneBounds2D): {
  dist: number;
  nearX: number;
  nearZ: number;
  inside: boolean;
} {
  const nearX = Math.max(b.minX, Math.min(b.maxX, px));
  const nearZ = Math.max(b.minZ, Math.min(b.maxZ, pz));
  const dx = nearX - px;
  const dz = nearZ - pz;
  const dSq = dx * dx + dz * dz;
  return {
    dist: Math.sqrt(dSq),
    nearX,
    nearZ,
    inside: dSq <= 1e-6
  };
}

/** Finds matching zone AABB from the master directory for a given zone center/name. */
function findDirectoryBounds(centerX: number, centerZ: number): BlueprintZoneMeta | null {
  for (let i = 0; i < MALL_ZONES_DIRECTORY.length; i++) {
    const z = MALL_ZONES_DIRECTORY[i];
    if (centerX >= z.minX && centerX <= z.maxX && centerZ >= z.minZ && centerZ <= z.maxZ) {
      return z;
    }
  }
  return null;
}

/**
 * Time-sliced & near-to-far predictive streaming budget allocator:
 * - Enforces BOTH a strict per-frame mount count (`maxUpgradesPerFrame = 1`) AND a real millisecond
 *   frame budget (`maxStreamMsPerFrame = 2.6ms`) so approaching multiple shops or WinMart chunks
 *   staggers smoothly across consecutive 60fps frames instead of spiking a single frame!
 * - Closer predictive-distance chunks strictly preempt farther chunks (`dist <= lastFrameNearestUpgradeDist + 4.5`).
 */
export function consumeStreamingUpgradeBudget(isPriorityInside: boolean, dist = 0): boolean {
  if (isPriorityInside) return true;
  if (dist < liveLodCameraState.nearestPendingUpgradeDist) {
    liveLodCameraState.nearestPendingUpgradeDist = dist;
  }
  const elapsedThisFrame = performance.now() - liveLodCameraState.frameStreamStartMs;
  if (
    liveLodCameraState.upgradesThisFrame > 0 &&
    elapsedThisFrame >= liveLodCameraState.maxStreamMsPerFrame
  ) {
    return false;
  }
  if (
    Number.isFinite(liveLodCameraState.lastFrameNearestUpgradeDist) &&
    dist > liveLodCameraState.lastFrameNearestUpgradeDist + 5.0
  ) {
    return false;
  }
  if (liveLodCameraState.upgradesThisFrame < liveLodCameraState.maxUpgradesPerFrame) {
    liveLodCameraState.upgradesThisFrame++;
    return true;
  }
  return false;
}

function consumeStreamingEvictionBudget(): boolean {
  if (liveLodCameraState.evictionsThisFrame < liveLodCameraState.maxEvictionsPerFrame) {
    liveLodCameraState.evictionsThisFrame++;
    return true;
  }
  return false;
}

/**
 * Far-to-near behind-direction eviction delay:
 * Regions FARTHEST behind the direction of movement evict FIRST (~1.1s),
 * mid-behind regions evict second (~1.8s), and closer-behind regions stay warm (~2.6s).
 */
function computeFarToNearEvictionDelay(dist: number): number {
  if (dist >= 36) return 1.1;
  if (dist >= 24) return 1.8;
  return 2.6;
}

export interface ZoneStreamEvaluation {
  tier: LodTier;
  inside: boolean;
  isBehindBack: boolean;
  isOtherFloor: boolean;
  blockedByInsideOtherZone: boolean;
  dist: number;
}

export function evaluateZoneLod(
  bounds: ZoneBounds2D,
  floor: MallFloorTarget,
  currentTier: LodTier,
  isAtriumLandmark = false
): ZoneStreamEvaluation {
  const ax = liveLodCameraState.ax;
  const az = liveLodCameraState.az;
  const curBox = distanceToBounds2D(ax, az, bounds);
  const predBox = distanceToBounds2D(liveLodCameraState.axPred, liveLodCameraState.azPred, bounds);
  // Effective distance uses the nearer of current actor position and predicted trajectory focus!
  const dist = Math.min(curBox.dist, predBox.dist);
  const nearX = curBox.nearX;
  const nearZ = curBox.nearZ;
  const directInside = curBox.inside;
  const isApproachingThisFloor =
    floor !== 'both' &&
    currentIsolationSnapshot.approachingFloor === floor &&
    ((floor === 1 && currentIsolationSnapshot.mountFloor1Details) ||
      (floor === 2 && currentIsolationSnapshot.mountFloor2Details) ||
      (floor === 4 && currentIsolationSnapshot.mountFloor4Corridor));
  const isOtherFloor =
    floor !== 'both' && floor !== liveLodCameraState.activeFloor && !isApproachingThisFloor;

  const activeBounds = liveLodCameraState.activeInsideZoneBounds;
  const inside =
    !isOtherFloor &&
    (directInside || (activeBounds !== null && boundsOverlapMeaningfully(bounds, activeBounds)));

  // Rule 1: Different floor -> basic (tier 0)
  if (isOtherFloor) {
    return {
      tier: 0,
      inside: false,
      isBehindBack: false,
      isOtherFloor: true,
      blockedByInsideOtherZone: false,
      dist
    };
  }

  // Rule 1.5: Focused full-screen minigame VRAM offload -> keep ONLY immediate zone around player (<= 5.5m)
  if (isFocusedMinigameVramActive) {
    const keepImmediate = directInside || dist <= 5.5;
    return {
      tier: keepImmediate ? 2 : 0,
      inside: keepImmediate,
      isBehindBack: !keepImmediate,
      isOtherFloor: false,
      blockedByInsideOtherZone: !keepImmediate,
      dist
    };
  }

  // Rule 2: Stepping/standing inside OR right near this Shop/Zone (<= 14m) -> LOCK 100% full detail (tier 2),
  // NEVER hide products/NPCs/wall art and NEVER evict on 360° camera rotation!
  if (inside || dist <= NEAR_SHOP_FULL_LOCK_DIST) {
    return {
      tier: 2,
      inside: inside || dist <= 12.0,
      isBehindBack: false,
      isOtherFloor: false,
      blockedByInsideOtherZone: false,
      dist
    };
  }

  // Rule 3: Player is standing inside ANOTHER Shop/Zone -> only skip far-away shops (> 26m)
  // Exception ("trừ sảnh, hành lang"): central atrium & corridor landmarks always remain streamable.
  if (liveLodCameraState.activeInsideZoneId !== null && !isAtriumLandmark && dist > 26.0) {
    return {
      tier: 0,
      inside: false,
      isBehindBack: false,
      isOtherFloor: false,
      blockedByInsideOtherZone: true,
      dist
    };
  }

  // Directional check relative to active travel direction (when moving) or camera look ray (when idle)
  const dirX = liveLodCameraState.isMoving ? liveLodCameraState.moveDirX : liveLodCameraState.fwdX;
  const dirZ = liveLodCameraState.isMoving ? liveLodCameraState.moveDirZ : liveLodCameraState.fwdZ;
  let isBehindBack = false;
  if (dist > LOD_BEHIND_MIN_DIST) {
    const toX = nearX - ax;
    const toZ = nearZ - az;
    const inv = 1 / Math.max(dist, 1e-4);
    const dot = (toX * dirX + toZ * dirZ) * inv;
    // Also verify the zone center itself isn't ahead of the movement/view direction
    const cx = (bounds.minX + bounds.maxX) * 0.5 - ax;
    const cz = (bounds.minZ + bounds.maxZ) * 0.5 - az;
    const cLen = Math.hypot(cx, cz) || 1;
    const dotCenter = (cx * dirX + cz * dirZ) / cLen;
    isBehindBack = dot < LOD_BEHIND_DOT && dotCenter < LOD_BEHIND_DOT;
  }

  // Rule 4: Behind player's back -> drop to basic & schedule VRAM release
  if (isBehindBack) {
    return {
      tier: 0,
      inside: false,
      isBehindBack: true,
      isOtherFloor: false,
      blockedByInsideOtherZone: false,
      dist
    };
  }

  // Rule 5: In view <= 20m -> progressive Mid (11.5..20m) & Full (<= 11.5m), > 20m -> Basic (0)
  const enterMid = LOD_DIST_DETAIL_ENTER;
  const exitMid = LOD_DIST_DETAIL_ENTER + LOD_DIST_HYSTERESIS;
  const enterFull = LOD_DIST_FULL_ENTER;
  const exitFull = LOD_DIST_FULL_ENTER + LOD_DIST_HYSTERESIS;

  let nextTier: LodTier = currentTier;
  if (currentTier === 2) {
    if (dist > exitMid) nextTier = 0;
    else if (dist > exitFull) nextTier = 1;
  } else if (currentTier === 1) {
    if (dist <= enterFull) nextTier = 2;
    else if (dist > exitMid) nextTier = 0;
  } else {
    if (dist <= enterFull) nextTier = 2;
    else if (dist <= enterMid) nextTier = 1;
  }

  return {
    tier: nextTier,
    inside: false,
    isBehindBack: false,
    isOtherFloor: false,
    blockedByInsideOtherZone: false,
    dist
  };
}

/**
 * Proximity + directional + floor-aware LOD hook (20m detail streaming threshold).
 * Preserves the exact `(centerX, centerZ, nearDist?, midDist?)` call signature for all existing
 * callers while automatically resolving directory AABB bounds, floor level, interior lock, and behind-player culling.
 */
export function useZoneLodTier(
  centerX: number,
  centerZ: number,
  _nearDist = 12,
  _midDist = 20,
  options?: {
    bounds?: ZoneBounds2D;
    floor?: MallFloorTarget;
    forceFullDetail?: boolean;
    isAtriumLandmark?: boolean;
  }
): LodTier {
  const resolvedMeta = useRef<BlueprintZoneMeta | null>(null);
  if (resolvedMeta.current === null && !options?.bounds) {
    resolvedMeta.current = findDirectoryBounds(centerX, centerZ);
  }
  const bounds: ZoneBounds2D = options?.bounds ??
    resolvedMeta.current ?? {
      minX: centerX - 6,
      maxX: centerX + 6,
      minZ: centerZ - 6,
      maxZ: centerZ + 6
    };
  const floor: MallFloorTarget = options?.floor ?? resolvedMeta.current?.floor ?? 1;
  const isAtriumLandmark =
    options?.isAtriumLandmark ?? resolvedMeta.current?.category === 'landmark';
  const forceFull = Boolean(options?.forceFullDetail);

  const [tier, setTier] = useState<LodTier>(() => {
    if (forceFull) return 2;
    return evaluateZoneLod(bounds, floor, 0, isAtriumLandmark).tier;
  });
  const tierRef = useRef<LodTier>(tier);
  const accumRef = useRef(Math.random() * 0.14);

  useEffect(() => {
    if (forceFull && tierRef.current !== 2) {
      tierRef.current = 2;
      setTier(2);
    }
  }, [forceFull]);

  useFrame((_, delta) => {
    if (forceFull) return;
    accumRef.current += Math.min(delta, 0.1);
    if (accumRef.current < 0.03) return;
    accumRef.current = 0;

    const evalRes = evaluateZoneLod(bounds, floor, tierRef.current, isAtriumLandmark);
    const next = evalRes.tier;
    if (next !== tierRef.current) {
      // Near-to-far priority upgrade (inside-zone upgrades always execute immediately)
      if (next > tierRef.current && !consumeStreamingUpgradeBudget(evalRes.inside, evalRes.dist)) {
        return;
      }
      tierRef.current = next;
      setTier(next);
    }
  });

  return forceFull ? 2 : tier;
}

interface OrigMaterialStageProps {
  envMapIntensity: number;
  clearcoat: number;
  sheen: number;
  bumpScale: number;
  normalScaleX: number;
  normalScaleY: number;
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
}

interface SubtreeStageCache {
  hiddenByStage: Set<THREE.Object3D>;
  origLights: Map<THREE.Light, number>;
  origShadows: Map<THREE.Mesh, { cast: boolean; receive: boolean }>;
  origMats: Map<THREE.Material, OrigMaterialStageProps>;
}

const STAGE2_CONTENT_NAME_RE =
  /npc|staff|customer|mannequin|chibi|avatar|character|cashier|barista|chef|waiter|stylist|guest|guard|sales|kid|child|poster|mural|decal|wall-art|framed|photo|banner|menu-board|backdrop|promo|artwork|sign-panel|product|item|bottle|shoe|bag|cake|food|bread|gelato|watch|eyewear|ring|jewel|diamond|cloth|shirt|pant|dress|hat|cap|merch|cosmetic|perfume|fruit|veg|snack|drink|cup|plate|bowl|box|pack|can|jar|toy|ball|racket|dumbbell|weight|garment|hanger/i;

const STAGE1_STRUCTURAL_NAME_RE =
  /wall|floor|ceil|roof|pillar|column|beam|door|window|glass|counter|desk|table|chair|sofa|bench|shelf|rack|cabinet|frame|stair|rail|light|lamp|podium|platform|booth|arch|fascia|facade|shell|base|slab|partition|island/i;

function isStage2ContentObject(obj: THREE.Object3D, hasStructuralAncestor: boolean): boolean {
  if (obj.userData?.isNpc || obj.userData?.isProduct || obj.userData?.isPoster) {
    return true;
  }
  const nm = obj.name || '';
  if (nm && STAGE2_CONTENT_NAME_RE.test(nm)) {
    return true;
  }
  if (!hasStructuralAncestor && obj instanceof THREE.Mesh && obj.geometry) {
    if (!obj.geometry.boundingSphere) {
      obj.geometry.computeBoundingSphere();
    }
    const bs = obj.geometry.boundingSphere;
    if (bs) {
      const maxScale = Math.max(Math.abs(obj.scale.x), Math.abs(obj.scale.y), Math.abs(obj.scale.z));
      const approxRadius = bs.radius * maxScale;
      if (approxRadius > 0.001 && approxRadius < 0.27) {
        return true;
      }
    }
  }
  return false;
}

function restoreAllStageOverrides(cache: SubtreeStageCache, zoneTag: string): void {
  cache.hiddenByStage.forEach((obj) => {
    obj.visible = true;
  });
  cache.hiddenByStage.clear();

  cache.origLights.forEach((origIntensity, light) => {
    light.intensity = origIntensity;
  });
  cache.origLights.clear();

  cache.origShadows.forEach((orig, mesh) => {
    mesh.castShadow = orig.cast;
    mesh.receiveShadow = orig.receive;
  });
  cache.origShadows.clear();

  cache.origMats.forEach((orig, mat) => {
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMapIntensity = orig.envMapIntensity;
      mat.bumpScale = orig.bumpScale;
      if (mat.normalScale) {
        mat.normalScale.set(orig.normalScaleX, orig.normalScaleY);
      }
      mat.emissiveIntensity = orig.emissiveIntensity;
      mat.roughness = orig.roughness;
      mat.metalness = orig.metalness;
      if (mat instanceof THREE.MeshPhysicalMaterial) {
        mat.clearcoat = orig.clearcoat;
        mat.sheen = orig.sheen;
      }
    }
    if (mat.userData?.__lodStageZone === zoneTag) {
      delete mat.userData.__lodStageZone;
    }
  });
  cache.origMats.clear();
}

function applyProgressiveStageToSubtree(
  root: THREE.Object3D,
  stage: 1 | 2 | 3,
  zoneTag: string,
  cache: SubtreeStageCache
): void {
  if (stage >= 3) {
    restoreAllStageOverrides(cache, zoneTag);
    return;
  }

  // Stage 2 immediately reveals all NPCs, posters/wall art, and products hidden in Stage 1
  if (stage >= 2 && cache.hiddenByStage.size > 0) {
    cache.hiddenByStage.forEach((obj) => {
      obj.visible = true;
    });
    cache.hiddenByStage.clear();
  }

  const visit = (obj: THREE.Object3D, insideStructural: boolean): void => {
    const nm = obj.name || '';
    const nextStructural = insideStructural || (nm.length > 0 && STAGE1_STRUCTURAL_NAME_RE.test(nm));

    // Stage 1: Hide NPCs, wall art/posters, and small display products so structure loads cleanly first
    if (stage === 1 && obj !== root) {
      if (obj.visible && isStage2ContentObject(obj, nextStructural)) {
        obj.visible = false;
        cache.hiddenByStage.add(obj);
        return;
      }
    }

    // Lighting stage scaling (0% in Stage 1, 45% in Stage 2, 100% restored in Stage 3)
    if (obj instanceof THREE.Light) {
      if (!cache.origLights.has(obj)) {
        cache.origLights.set(obj, obj.intensity);
      }
      const origIntensity = cache.origLights.get(obj) ?? obj.intensity;
      obj.intensity = stage === 1 ? 0 : origIntensity * 0.45;
    }

    // Mesh shadow & Blender PBR shading stage scaling
    if (obj instanceof THREE.Mesh) {
      if (!cache.origShadows.has(obj)) {
        cache.origShadows.set(obj, { cast: obj.castShadow, receive: obj.receiveShadow });
      }
      obj.castShadow = false;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;

        // Protect shared materials already owned by another shop zone
        const owner = mat.userData?.__lodStageZone as string | undefined;
        if (owner && owner !== zoneTag) continue;

        if (!cache.origMats.has(mat)) {
          mat.userData.__lodStageZone = zoneTag;
          cache.origMats.set(mat, {
            envMapIntensity: mat.envMapIntensity,
            clearcoat: mat instanceof THREE.MeshPhysicalMaterial ? mat.clearcoat : 0,
            sheen: mat instanceof THREE.MeshPhysicalMaterial ? mat.sheen : 0,
            bumpScale: mat.bumpScale,
            normalScaleX: mat.normalScale ? mat.normalScale.x : 1,
            normalScaleY: mat.normalScale ? mat.normalScale.y : 1,
            emissiveIntensity: mat.emissiveIntensity,
            roughness: mat.roughness,
            metalness: mat.metalness
          });
        }

        const orig = cache.origMats.get(mat);
        if (!orig) continue;
        // Keep shader feature flags stable (avoid toggling clearcoat/sheen to 0 which triggers PC shader stalls!)
        if (stage === 1) {
          mat.envMapIntensity = orig.envMapIntensity * 0.35;
          mat.emissiveIntensity = orig.emissiveIntensity * 0.35;
        } else {
          mat.envMapIntensity = orig.envMapIntensity * 0.7;
          mat.emissiveIntensity = orig.emissiveIntensity * 0.72;
        }
      }
    }

    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      visit(children[i], nextStructural);
    }
  };

  visit(root, false);
}

/**
 * Staged non-destructive detail layer container:
 * - Stage 1 (<= 20m ahead): Shop structure & primary furniture frames only
 * - Stage 2 (<= 15m ahead): Reveals NPCs, wall posters/art, shelf decals, and display products
 * - Stage 3 (<= 10.5m / inside): Unlocks 100% Blender PBR textures, bump/normal/clearcoat, shadows & local lighting
 * Restores all snapshotted original states cleanly on Stage 3 or unmount (StrictMode safe).
 */
function DisposableDetailLayer({
  name,
  zoneKey,
  visible,
  stage = 3,
  onWarmupComplete,
  children
}: {
  name: string;
  zoneKey?: string;
  visible: boolean;
  stage?: 1 | 2 | 3;
  onWarmupComplete?: () => void;
  children: ReactNode;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const cacheRef = useRef<SubtreeStageCache>({
    hiddenByStage: new Set(),
    origLights: new Map(),
    origShadows: new Map(),
    origMats: new Map()
  });
  const zoneTag = zoneKey ?? name;
  const warmupQueueRef = useRef<THREE.Object3D[]>([]);
  const warmupCursorRef = useRef(0);
  const warmupDoneRef = useRef(!onWarmupComplete);
  const onWarmupCompleteRef = useRef(onWarmupComplete);
  onWarmupCompleteRef.current = onWarmupComplete;

  useEffect(() => {
    if (zoneKey) {
      zoneRevealTimestamps.set(zoneKey, performance.now());
      zoneRevealStages.set(zoneKey, stage);
    }
    const root = groupRef.current;
    if (root) {
      // Stagger texture GPU uploads via `renderer.initTexture` & trigger async shader pre-warm!
      enqueueGpuTexturesFromObject(root);
      requestAsyncShaderCompile();
    }
    if (root && onWarmupCompleteRef.current && !warmupDoneRef.current) {
      const flat: THREE.Object3D[] = [];
      root.traverse((o) => {
        if (o !== root) flat.push(o);
      });
      warmupQueueRef.current = flat;
      warmupCursorRef.current = 0;
    }
    return () => {
      restoreAllStageOverrides(cacheRef.current, zoneTag);
      // Explicitly free non-shared GPU geometries, materials & textures when exiting Unload Ring!
      disposeSubtreeGpuResources(root);
      if (zoneKey) {
        zoneRevealTimestamps.delete(zoneKey);
        zoneRevealStages.delete(zoneKey);
      }
    };
  }, [zoneKey, zoneTag]);

  // Time-sliced progressive warmup (`<= 1.8ms` / `<= 36 nodes` per frame) while Blockout Proxy stays visible!
  useFrame(() => {
    if (warmupDoneRef.current) return;
    const queue = warmupQueueRef.current;
    const sliceStart = performance.now();
    let processed = 0;
    while (warmupCursorRef.current < queue.length) {
      const obj = queue[warmupCursorRef.current++];
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !obj.geometry.boundingSphere) {
          obj.geometry.computeBoundingSphere();
        }
      }
      processed++;
      if (processed >= 36 || performance.now() - sliceStart >= 1.8) {
        break;
      }
    }
    if (warmupCursorRef.current >= queue.length) {
      warmupDoneRef.current = true;
      warmupQueueRef.current = [];
      if (groupRef.current) {
        applyProgressiveStageToSubtree(groupRef.current, stage, zoneTag, cacheRef.current);
      }
      onWarmupCompleteRef.current?.();
    }
  });

  useEffect(() => {
    if (zoneKey) {
      zoneRevealStages.set(zoneKey, stage);
    }
    if (!warmupDoneRef.current) return;
    const root = groupRef.current;
    if (!root) return;
    applyProgressiveStageToSubtree(root, stage, zoneTag, cacheRef.current);

    if (stage < 3) {
      const timer = window.setTimeout(() => {
        if (groupRef.current) {
          applyProgressiveStageToSubtree(groupRef.current, stage, zoneTag, cacheRef.current);
        }
      }, 90);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [stage, zoneKey, zoneTag]);

  return (
    <group ref={groupRef} name={name} visible={visible}>
      {children}
    </group>
  );
}

/** Computes target 3-stage reveal level from distance & mount elapsed time so every shop ripples cleanly:
 *  Stage 1 (Structure) -> Stage 2 (NPCs, Wall Art, Products) -> Stage 3 (100% Blender PBR, Shading & Lighting). */
function computeProgressiveRevealStage(
  dist: number,
  inside: boolean,
  _elapsedSinceMountMs: number,
  currentStage: 1 | 2 | 3
): 1 | 2 | 3 {
  let target: 1 | 2 | 3 = 1;
  if (inside || dist <= LOD_DIST_FULL_ENTER) {
    target = 3;
  } else if (dist <= LOD_DIST_CONTENT_ENTER) {
    target = 2;
  } else {
    target = 1;
  }

  // Hysteresis when walking away so stages don't flicker at boundaries
  if (target < currentStage) {
    if (currentStage === 3 && dist <= LOD_DIST_FULL_ENTER + LOD_DIST_HYSTERESIS) return 3;
    if (currentStage === 2 && dist <= LOD_DIST_CONTENT_ENTER + LOD_DIST_HYSTERESIS) return 2;
  }
  return target;
}

/**
 * Progressive 3-layer spatial container with 20m 3-stage streaming, floor-aware simplification,
 * interior zero-eviction lock (no lag when turning around inside a shop/zone),
 * distant shop isolation while inside another shop (except atrium & corridors),
 * and behind-player RAM/GPU VRAM release!
 */
export function LayeredZoneGroup({
  name,
  centerX,
  centerZ,
  bounds: customBounds,
  floor: customFloor,
  forceFullDetail = false,
  isAtriumLandmark: customIsLandmark,
  shell,
  midDetail,
  nearDetail
}: {
  name: string;
  centerX: number;
  centerZ: number;
  nearDist?: number;
  midDist?: number;
  bounds?: ZoneBounds2D;
  floor?: MallFloorTarget;
  forceFullDetail?: boolean;
  isAtriumLandmark?: boolean;
  shell: ReactNode;
  midDetail?: ReactNode;
  nearDetail?: ReactNode;
}) {
  const dirMeta = useRef<BlueprintZoneMeta | null>(null);
  if (dirMeta.current === null && !customBounds) {
    dirMeta.current = findDirectoryBounds(centerX, centerZ);
  }
  const bounds: ZoneBounds2D = customBounds ??
    dirMeta.current ?? {
      minX: centerX - 7.5,
      maxX: centerX + 7.5,
      minZ: centerZ - 7.5,
      maxZ: centerZ + 7.5
    };
  const floor: MallFloorTarget =
    customFloor ??
    dirMeta.current?.floor ??
    (name.includes('elevator') || name.includes('escalator') ? 'both' : 1);
  const isAtriumLandmark = customIsLandmark ?? detectIsAtriumLandmark(name, dirMeta.current);

  const [state, setState] = useState<{
    tier: LodTier;
    stage: 1 | 2 | 3;
    mountMid: boolean;
    mountNear: boolean;
    hideShell: boolean;
  }>(() => {
    if (forceFullDetail) {
      return { tier: 2, stage: 3, mountMid: true, mountNear: true, hideShell: false };
    }
    const ev = evaluateZoneLod(bounds, floor, 0, isAtriumLandmark);
    const initStage = ev.tier >= 1
      ? computeProgressiveRevealStage(ev.dist, ev.inside, 1000, 1)
      : 1;
    return {
      tier: ev.tier,
      stage: initStage,
      mountMid: ev.tier >= 1,
      mountNear: ev.tier >= 2,
      hideShell: ev.isBehindBack && ev.dist > 22
    };
  });

  const stateRef = useRef(state);
  const mountedAtMsRef = useRef<number>(state.mountMid ? performance.now() : 0);
  const behindTimerRef = useRef(0);
  const farTimerRef = useRef(0);
  const accumRef = useRef(Math.random() * 0.12);

  useEffect(() => {
    if (forceFullDetail) {
      const next = { tier: 2 as LodTier, stage: 3 as 1 | 2 | 3, mountMid: true, mountNear: true, hideShell: false };
      stateRef.current = next;
      setState(next);
    }
  }, [forceFullDetail]);

  useFrame((_, rawDelta) => {
    if (forceFullDetail) return;
    const dt = Math.min(rawDelta, 0.1);
    accumRef.current += dt;
    if (accumRef.current < 0.03) return;
    const stepDt = accumRef.current;
    accumRef.current = 0;

    const nowMs = performance.now();
    const cur = stateRef.current;
    const ev = evaluateZoneLod(bounds, floor, cur.tier, isAtriumLandmark);

    // Standing INSIDE this zone -> lock full detail & progress cleanly to Stage 3
    if (ev.inside) {
      behindTimerRef.current = 0;
      farTimerRef.current = 0;
      if (!cur.mountMid) mountedAtMsRef.current = nowMs;
      const nextStage = computeProgressiveRevealStage(
        ev.dist,
        true,
        nowMs - (mountedAtMsRef.current || nowMs),
        cur.stage
      );
      if (cur.tier !== 2 || cur.stage !== nextStage || !cur.mountMid || !cur.mountNear || cur.hideShell) {
        const next = { tier: 2 as LodTier, stage: nextStage, mountMid: true, mountNear: true, hideShell: false };
        stateRef.current = next;
        setState(next);
      }
      return;
    }

    if (ev.isBehindBack) {
      behindTimerRef.current += stepDt;
    } else {
      behindTimerRef.current = 0;
    }

    if (ev.dist > LOD_DIST_EVICT_FAR || ev.isOtherFloor || ev.blockedByInsideOtherZone) {
      farTimerRef.current += stepDt;
    } else {
      farTimerRef.current = 0;
    }

    let nextTier = ev.tier;
    if (nextTier > cur.tier && !consumeStreamingUpgradeBudget(ev.inside, ev.dist)) {
      nextTier = cur.tier;
    }

    const behindEvictDelay = computeFarToNearEvictionDelay(ev.dist);
    const shouldEvict =
      (isFocusedMinigameVramActive && !ev.inside) ||
      (ev.isBehindBack && behindTimerRef.current > behindEvictDelay) ||
      ((ev.dist > LOD_DIST_EVICT_FAR || ev.isOtherFloor) && farTimerRef.current > 1.4) ||
      (ev.blockedByInsideOtherZone && farTimerRef.current > 1.3);

    let nextMountMid = cur.mountMid;
    let nextMountNear = cur.mountNear;
    let nextStage = cur.stage;

    if (shouldEvict) {
      nextMountMid = false;
      nextMountNear = false;
      nextStage = 1;
      mountedAtMsRef.current = 0;
    } else if (!ev.blockedByInsideOtherZone) {
      if (nextTier >= 1 && !nextMountMid) {
        refreshZoneNpcPool(dirMeta.current?.id ?? name);
        nextMountMid = true;
        mountedAtMsRef.current = nowMs;
        nextStage = computeProgressiveRevealStage(ev.dist, ev.inside, 0, 1);
      }
      if (nextTier >= 2 && !nextMountNear) {
        nextMountNear = true;
        if (!mountedAtMsRef.current) mountedAtMsRef.current = nowMs;
      }
      if (nextMountMid) {
        nextStage = computeProgressiveRevealStage(
          ev.dist,
          ev.inside,
          nowMs - (mountedAtMsRef.current || nowMs),
          cur.stage
        );
      }
    }

    const nextHideShell = ev.isBehindBack && ev.dist > 22 && behindTimerRef.current > behindEvictDelay * 0.65;

    if (
      nextTier !== cur.tier ||
      nextStage !== cur.stage ||
      nextMountMid !== cur.mountMid ||
      nextMountNear !== cur.mountNear ||
      nextHideShell !== cur.hideShell
    ) {
      const next = {
        tier: nextTier,
        stage: nextStage,
        mountMid: nextMountMid,
        mountNear: nextMountNear,
        hideShell: nextHideShell
      };
      stateRef.current = next;
      setState(next);
    }
  });

  const zoneIdKey = dirMeta.current?.id ?? name;

  return (
    <group name={name}>
      <group name={`${name}-lod-shell`} visible={!state.hideShell}>
        {shell}
      </group>
      {midDetail && state.mountMid ? (
        <DisposableDetailLayer
          name={`${name}-lod-mid`}
          zoneKey={zoneIdKey}
          visible={state.tier >= 1}
          stage={state.stage}
        >
          {midDetail}
        </DisposableDetailLayer>
      ) : null}
      {nearDetail && state.mountNear ? (
        <DisposableDetailLayer
          name={`${name}-lod-near`}
          zoneKey={zoneIdKey}
          visible={state.tier >= 2}
          stage={state.stage}
        >
          {nearDetail}
        </DisposableDetailLayer>
      ) : null}
    </group>
  );
}

/**
 * Full-shop / showroom 20m staged progressive zone streamer:
 * - > 20m away or behind back -> lightweight `basicShell`
 * - <= 20m ahead -> mounts Stage 1 (Structure), then progressively advances to Stage 2 (NPCs, Wall Art & Products),
 *   and finally Stage 3 (100% Blender PBR Textures, Shading, Shadows & Local Lighting)
 * - Inside this shop/zone (<= 10.5m) -> LOCKED Stage 3 full detail (zero lag/flicker on 360° camera turns)
 */
export function ShopZoneStreamGroup({
  name,
  bounds,
  floor = 1,
  forceFullDetail = false,
  isAtriumLandmark: customIsLandmark,
  basicShell,
  children
}: {
  name: string;
  bounds: ZoneBounds2D;
  floor?: MallFloorTarget;
  forceFullDetail?: boolean;
  isAtriumLandmark?: boolean;
  basicShell: ReactNode;
  children: ReactNode;
}) {
  const isAtriumLandmark = customIsLandmark ?? detectIsAtriumLandmark(name, null);

  const [state, setState] = useState<{
    detailed: boolean;
    hotSwapped: boolean;
    stage: 1 | 2 | 3;
    hideAll: boolean;
  }>(() => {
    if (forceFullDetail) return { detailed: true, hotSwapped: true, stage: 3, hideAll: false };
    const ev = evaluateZoneLod(bounds, floor, 0, isAtriumLandmark);
    // Only pre-mount immediately at frame 0 if standing right inside/adjacent (`dist <= 14m`);
    // approaching zones start on their 1-draw-call Code Blockout Proxy and time-slice hot-swap!
    const immediateNear = ev.inside || ev.dist <= 14.0;
    return {
      detailed: immediateNear,
      hotSwapped: immediateNear,
      stage: immediateNear ? computeProgressiveRevealStage(ev.dist, ev.inside, 1000, 1) : 1,
      hideAll: ev.isBehindBack && ev.dist > 26
    };
  });

  const stateRef = useRef(state);
  const mountedAtMsRef = useRef<number>(state.detailed ? performance.now() : 0);
  const behindTimerRef = useRef(0);
  const farTimerRef = useRef(0);
  const accumRef = useRef(Math.random() * 0.12);

  const handleHotSwapReady = () => {
    if (!stateRef.current.detailed || stateRef.current.hotSwapped) return;
    const next = { ...stateRef.current, hotSwapped: true };
    stateRef.current = next;
    setState(next);
  };

  useEffect(() => {
    if (forceFullDetail) {
      const next = { detailed: true, hotSwapped: true, stage: 3 as 1 | 2 | 3, hideAll: false };
      stateRef.current = next;
      setState(next);
    }
  }, [forceFullDetail]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    accumRef.current += dt;
    if (accumRef.current < 0.03) return;
    const stepDt = accumRef.current;
    accumRef.current = 0;

    const nowMs = performance.now();
    const cur = stateRef.current;
    const ev = evaluateZoneLod(bounds, floor, cur.detailed ? 2 : 0, isAtriumLandmark);

    //Stepped onto another floor -> immediately unmount & release this floor's shop GPU/VRAM (even if forceFullDetail)!
    if (ev.isOtherFloor) {
      if (cur.detailed || cur.hotSwapped) {
        const next = { detailed: false, hotSwapped: false, stage: 1 as 1 | 2 | 3, hideAll: false };
        stateRef.current = next;
        setState(next);
      }
      return;
    }

    if (forceFullDetail) {
      if (!cur.detailed || !cur.hotSwapped || cur.stage !== 3 || cur.hideAll) {
        const next = { detailed: true, hotSwapped: true, stage: 3 as 1 | 2 | 3, hideAll: false };
        stateRef.current = next;
        setState(next);
      }
      return;
    }

    // Standing INSIDE this shop -> smoothly finish Stage 1 -> 2 -> 3 and lock permanently while inside
    if (ev.inside) {
      behindTimerRef.current = 0;
      farTimerRef.current = 0;
      if (!cur.detailed) mountedAtMsRef.current = nowMs;
      const nextStage = computeProgressiveRevealStage(
        ev.dist,
        true,
        nowMs - (mountedAtMsRef.current || nowMs),
        cur.stage
      );
      if (!cur.detailed || !cur.hotSwapped || cur.stage !== nextStage || cur.hideAll) {
        const next = { detailed: true, hotSwapped: true, stage: nextStage, hideAll: false };
        stateRef.current = next;
        setState(next);
      }
      return;
    }

    if (ev.isBehindBack) {
      behindTimerRef.current += stepDt;
    } else {
      behindTimerRef.current = 0;
    }

    if (ev.dist > LOD_DIST_EVICT_FAR || ev.isOtherFloor || ev.blockedByInsideOtherZone) {
      farTimerRef.current += stepDt;
    } else {
      farTimerRef.current = 0;
    }

    const behindEvictDelay = computeFarToNearEvictionDelay(ev.dist) + 0.9;
    let nextDetailed = cur.detailed;
    let nextHotSwapped = cur.hotSwapped;
    let nextStage = cur.stage;

    if (!cur.detailed && ev.tier >= 1 && !ev.blockedByInsideOtherZone) {
      if (consumeStreamingUpgradeBudget(ev.inside, ev.dist)) {
        refreshZoneNpcPool(name);
        nextDetailed = true;
        nextHotSwapped = false; // Keep Code Blockout Proxy visible during time-sliced warmup!
        nextStage = 1;
        mountedAtMsRef.current = nowMs;
      }
    } else if (cur.detailed) {
      const evictBehind = ev.isBehindBack && behindTimerRef.current > behindEvictDelay;
      const evictFarOrFloor =
        (ev.dist > LOD_DIST_DETAIL_ENTER + LOD_DIST_HYSTERESIS + 4.0 || ev.isOtherFloor) &&
        farTimerRef.current > 2.8;
      const evictBlockedOtherShop = ev.blockedByInsideOtherZone && farTimerRef.current > 3.2;
      if ((evictBehind || evictFarOrFloor || evictBlockedOtherShop) && consumeStreamingEvictionBudget()) {
        nextDetailed = false;
        nextHotSwapped = false;
        nextStage = 1;
        mountedAtMsRef.current = 0;
      } else if (cur.hotSwapped) {
        nextStage = computeProgressiveRevealStage(
          ev.dist,
          ev.inside,
          nowMs - (mountedAtMsRef.current || nowMs),
          cur.stage
        );
      }
    }

    const nextHideAll =
      !nextDetailed && ev.isBehindBack && ev.dist > 26 && behindTimerRef.current > behindEvictDelay * 0.7;

    if (
      nextDetailed !== cur.detailed ||
      nextHotSwapped !== cur.hotSwapped ||
      nextStage !== cur.stage ||
      nextHideAll !== cur.hideAll
    ) {
      const next = {
        detailed: nextDetailed,
        hotSwapped: nextHotSwapped,
        stage: nextStage,
        hideAll: nextHideAll
      };
      stateRef.current = next;
      setState(next);
    }
  });

  const ownerZone = findDirectoryBounds(
    (bounds.minX + bounds.maxX) * 0.5,
    (bounds.minZ + bounds.maxZ) * 0.5
  );

  // Two-phase Overlap Hot-Swap: `basicShell` (1-draw-call Code Blockout Proxy) stays visible
  // until `DisposableDetailLayer` finishes time-sliced warmup (`state.hotSwapped === true`),
  // then swaps atomically on the exact same frame!
  const showProxy = !state.hideAll && (!state.detailed || !state.hotSwapped);

  return (
    <group name={name}>
      {showProxy ? <group name={`${name}-basic-shell`}>{basicShell}</group> : null}
      {state.detailed ? (
        <DisposableDetailLayer
          name={`${name}-detail`}
          zoneKey={ownerZone?.id ?? name}
          visible={state.hotSwapped}
          stage={state.stage}
          onWarmupComplete={handleHotSwapReady}
        >
          {children}
        </DisposableDetailLayer>
      ) : null}
    </group>
  );
}

/**
 * Spatial Micro-Chunk Streamer (used to divide large mega-zones like WinMart Supermarket
 * into 6 independent predictive chunks):
 * - Farther than `enterDist`: renders ONLY its 1-draw-call merged Procedural Code Blockout Proxy (`proxy`)
 * - Approaching (`effectiveDist <= enterDist`, including predictive velocity lookahead):
 *   acquires 1 global time-sliced mount slot per frame, warms up `children` across frame slices
 *   while keeping `proxy` visible, and atomically hot-swaps Proxy -> Detailed Chunk!
 */
export function SpatialChunkStreamGroup({
  name,
  worldBounds,
  floor = 1,
  enterDist = 25.0,
  fullDist = 16.5,
  evictDist = 36.0,
  forceFullDetail = false,
  proxy,
  children
}: {
  name: string;
  worldBounds: ZoneBounds2D;
  floor?: MallFloorTarget;
  enterDist?: number;
  fullDist?: number;
  evictDist?: number;
  forceFullDetail?: boolean;
  proxy: ReactNode;
  children: ReactNode;
}) {
  const [state, setState] = useState<{
    mounted: boolean;
    hotSwapped: boolean;
    stage: 1 | 2 | 3;
    hideProxy: boolean;
  }>(() => {
    if (forceFullDetail) {
      return { mounted: true, hotSwapped: true, stage: 3, hideProxy: false };
    }
    const curB = distanceToBounds2D(liveLodCameraState.ax, liveLodCameraState.az, worldBounds);
    const immediate = curB.inside || curB.dist <= 11.0;
    return {
      mounted: immediate,
      hotSwapped: immediate,
      stage: immediate ? 3 : 1,
      hideProxy: false
    };
  });

  const stateRef = useRef(state);
  const accumRef = useRef(Math.random() * 0.08);
  const farTimerRef = useRef(0);

  const handleChunkWarmupReady = () => {
    if (!stateRef.current.mounted || stateRef.current.hotSwapped) return;
    const next = { ...stateRef.current, hotSwapped: true };
    stateRef.current = next;
    setState(next);
  };

  useEffect(() => {
    if (forceFullDetail) {
      const next = { mounted: true, hotSwapped: true, stage: 3 as 1 | 2 | 3, hideProxy: false };
      stateRef.current = next;
      setState(next);
    }
  }, [forceFullDetail]);

  useFrame((_, rawDelta) => {
    if (forceFullDetail) return;
    const dt = Math.min(rawDelta, 0.1);
    accumRef.current += dt;
    if (accumRef.current < 0.03) return;
    const stepDt = accumRef.current;
    accumRef.current = 0;

    const isApproachingThisFloor =
    floor !== 'both' &&
    currentIsolationSnapshot.approachingFloor === floor &&
    ((floor === 1 && currentIsolationSnapshot.mountFloor1Details) ||
      (floor === 2 && currentIsolationSnapshot.mountFloor2Details) ||
      (floor === 4 && currentIsolationSnapshot.mountFloor4Corridor));
  const isOtherFloor =
    floor !== 'both' && floor !== liveLodCameraState.activeFloor && !isApproachingThisFloor;
    const curBox = distanceToBounds2D(liveLodCameraState.ax, liveLodCameraState.az, worldBounds);
    const predBox = distanceToBounds2D(
      liveLodCameraState.axPred,
      liveLodCameraState.azPred,
      worldBounds
    );
    const dist = Math.min(curBox.dist, predBox.dist);
    const cur = stateRef.current;

    if (isOtherFloor) {
      if (cur.mounted || !cur.hideProxy) {
        const next = { mounted: false, hotSwapped: false, stage: 1 as 1 | 2 | 3, hideProxy: true };
        stateRef.current = next;
        setState(next);
      }
      return;
    }

    // Check behind-back culling when well outside chunk
    let isBehind = false;
    if (!curBox.inside && curBox.dist > 15.0) {
      const dirX = liveLodCameraState.isMoving ? liveLodCameraState.moveDirX : liveLodCameraState.fwdX;
      const dirZ = liveLodCameraState.isMoving ? liveLodCameraState.moveDirZ : liveLodCameraState.fwdZ;
      const toX = curBox.nearX - liveLodCameraState.ax;
      const toZ = curBox.nearZ - liveLodCameraState.az;
      const dot = (toX * dirX + toZ * dirZ) / Math.max(curBox.dist, 1e-4);
      isBehind = dot < -0.30;
    }

    let nextMounted = cur.mounted;
    let nextHotSwapped = cur.hotSwapped;
    let nextStage: 1 | 2 | 3 = cur.stage;

    if (!cur.mounted) {
      if (!isBehind && (curBox.inside || dist <= enterDist)) {
        if (consumeStreamingUpgradeBudget(curBox.inside, dist)) {
          nextMounted = true;
          nextHotSwapped = curBox.inside;
          nextStage = curBox.inside || dist <= fullDist ? 3 : 2;
          farTimerRef.current = 0;
        }
      }
    } else {
      if (!curBox.inside && (dist > evictDist || (isBehind && curBox.dist > 20.0))) {
        farTimerRef.current += stepDt;
        if (farTimerRef.current > 2.2 && consumeStreamingEvictionBudget()) {
          nextMounted = false;
          nextHotSwapped = false;
          nextStage = 1;
          farTimerRef.current = 0;
        }
      } else {
        farTimerRef.current = 0;
        if (cur.hotSwapped) {
          nextStage = curBox.inside || dist <= fullDist ? 3 : dist <= (enterDist + fullDist) * 0.5 ? 2 : 1;
        }
      }
    }

    const nextHideProxy = isBehind && curBox.dist > 34.0 && !nextMounted;

    if (
      nextMounted !== cur.mounted ||
      nextHotSwapped !== cur.hotSwapped ||
      nextStage !== cur.stage ||
      nextHideProxy !== cur.hideProxy
    ) {
      const next = {
        mounted: nextMounted,
        hotSwapped: nextHotSwapped,
        stage: nextStage,
        hideProxy: nextHideProxy
      };
      stateRef.current = next;
      setState(next);
    }
  });

  const showProxy = !state.hideProxy && (!state.mounted || !state.hotSwapped);

  return (
    <group name={name}>
      {showProxy ? <group name={`${name}-blockout-proxy`}>{proxy}</group> : null}
      {state.mounted ? (
        <DisposableDetailLayer
          name={`${name}-detail`}
          zoneKey={name}
          visible={state.hotSwapped}
          stage={state.stage}
          onWarmupComplete={handleChunkWarmupReady}
        >
          {children}
        </DisposableDetailLayer>
      ) : null}
    </group>
  );
}

/**
 * Shared poster detail decision synchronized with the 20m 3-stage progressive shop streaming pipeline:
 * - Posters belonging to a shop remain on lightweight swatch while > 20m away or during Stage 1 (Structure),
 *   and stream full hi-res textures as soon as their shop enters Stage 2 (NPCs, Wall Art & Products)!
 * - Standing inside a shop keeps all of that shop's posters locked hi-res once Stage 2+ is reached.
 * - Open atrium/corridor posters stream within <= 20m in front of the player.
 */
function evaluatePosterWantDetail(
  worldX: number,
  worldZ: number,
  floor: MallFloorTarget,
  currentlyDetailed: boolean
): boolean {
  const isApproachingThisFloor =
    floor !== 'both' &&
    currentIsolationSnapshot.approachingFloor === floor &&
    ((floor === 1 && currentIsolationSnapshot.mountFloor1Details) ||
      (floor === 2 && currentIsolationSnapshot.mountFloor2Details) ||
      (floor === 4 && currentIsolationSnapshot.mountFloor4Corridor));
  const isOtherFloor =
    floor !== 'both' && floor !== liveLodCameraState.activeFloor && !isApproachingThisFloor;
  if (isOtherFloor) return false;

  const activeBounds = liveLodCameraState.activeInsideZoneBounds;
  const activeZoneId = liveLodCameraState.activeInsideZoneId;

  // 1. Inside current shop/zone (+4.5m margin covers perimeter walls, back walls, & fascia signboards)
  if (activeBounds && activeZoneId && isPointInsideBounds2D(worldX, worldZ, activeBounds, 4.5)) {
    const insideStage = getZoneRevealStageById(activeZoneId);
    // Allow immediate poster load once Stage 2 (or untracked fallback) is active
    return insideStage === 0 || insideStage >= 2;
  }

  // 2. Shop-owned poster: strictly follows its shop's 20m staged progression (Stage 2+ = NPCs/Art/Products)
  const posterOwnerZone = findNonLandmarkZoneAtPoint(worldX, worldZ, 2.4);
  if (posterOwnerZone) {
    if (activeZoneId && posterOwnerZone.id !== activeZoneId) {
      return false;
    }
    const ownerStage = getZoneRevealStageById(posterOwnerZone.id);
    if (ownerStage < 1) {
      return false;
    }
    if (!currentlyDetailed) {
      if (liveLodCameraState.posterUpgradesThisFrame >= liveLodCameraState.maxPosterUpgradesPerFrame) {
        return false;
      }
      liveLodCameraState.posterUpgradesThisFrame++;
    }
    return true;
  }

  // 3. Atrium / corridor poster (not owned by a shop): 20m forward cone + near 10.5m lock
  const dx = worldX - liveLodCameraState.ax;
  const dz = worldZ - liveLodCameraState.az;
  const dist = Math.hypot(dx, dz);

  if (dist <= NEAR_SHOP_FULL_LOCK_DIST) {
    return true;
  }

  const dirX = liveLodCameraState.isMoving ? liveLodCameraState.moveDirX : liveLodCameraState.fwdX;
  const dirZ = liveLodCameraState.isMoving ? liveLodCameraState.moveDirZ : liveLodCameraState.fwdZ;

  let isBehind = false;
  if (dist > LOD_BEHIND_MIN_DIST) {
    const dot = (dx * dirX + dz * dirZ) / dist;
    isBehind = dot < LOD_BEHIND_DOT;
  }

  if (isBehind) {
    return false;
  }

  const threshold = currentlyDetailed
    ? LOD_DIST_DETAIL_ENTER + LOD_DIST_HYSTERESIS
    : LOD_DIST_DETAIL_ENTER;
  if (dist > threshold) return false;

  if (!currentlyDetailed) {
    if (liveLodCameraState.posterUpgradesThisFrame >= liveLodCameraState.maxPosterUpgradesPerFrame) {
      return false;
    }
    liveLodCameraState.posterUpgradesThisFrame++;
  }
  return true;
}

/**
 * Progressive VRAM-managed photographic poster hook:
 * - Inside or near current Shop/Zone (<=22m) -> LOCKED high-res in any direction (zero missing wall art!).
 * - Forward corridor/atrium posters -> streams <=30m in front on active floor and releases far behind player.
 */
export function useStreamingPosterTexture(
  imageUrl: string,
  worldX: number,
  worldY: number,
  worldZ: number,
  floor: MallFloorTarget = 1,
  tintHex = '#d8d2c8'
): THREE.Texture {
  const swatch = getBasicLowResPosterSwatch(tintHex);
  const [wantDetail, setWantDetail] = useState<boolean>(() =>
    evaluatePosterWantDetail(worldX, worldZ, floor, false)
  );
  const wantRef = useRef(wantDetail);
  const [hiResTex, setHiResTex] = useState<THREE.Texture | null>(null);
  const accumRef = useRef(0.12);

  useFrame((_, rawDelta) => {
    accumRef.current += Math.min(rawDelta, 0.1);
    if (accumRef.current < 0.04) return;
    accumRef.current = 0;

    const cur = wantRef.current;
    const next = evaluatePosterWantDetail(worldX, worldZ, floor, cur);

    if (next !== cur) {
      wantRef.current = next;
      setWantDetail(next);
    }
  });

  useEffect(() => {
    if (!wantDetail) {
      setHiResTex(null);
      return;
    }
    let active = true;
    const onReady = (tex: THREE.Texture) => {
      if (active) setHiResTex(tex);
    };
    const immediate = acquireStreamingPosterTexture(imageUrl, onReady);
    if (immediate) {
      setHiResTex(immediate);
    }
    return () => {
      active = false;
      releaseStreamingPosterTexture(imageUrl, onReady);
    };
  }, [imageUrl, wantDetail]);

  void worldY;
  return hiResTex ?? swatch;
}

const _posterWorldPos = new THREE.Vector3();

/**
 * World-transform-aware poster streaming hook for posters mounted inside shifted or rotated
 * shop groups (e.g. ShopSignboardBackPanel, FramedPhotoWallPoster, FullBleedWallPoster).
 * Updates world matrix before reading coordinates so wall posters & back-wall murals inside
 * any shop stream immediately on Frame 1 with zero blank/swatch stalls.
 */
export function useObjectStreamingPosterTexture(
  objRef: React.RefObject<THREE.Object3D | null>,
  imageUrl: string,
  floor: MallFloorTarget = 1,
  tintHex = '#d8d2c8'
): THREE.Texture {
  const swatch = getBasicLowResPosterSwatch(tintHex);
  const [wantDetail, setWantDetail] = useState(false);
  const wantRef = useRef(false);
  const [hiResTex, setHiResTex] = useState<THREE.Texture | null>(null);
  const accumRef = useRef(0.15);

  // Immediately evaluate world position right after mount so posters in nearby/active shops appear on Frame 1
  useEffect(() => {
    const obj = objRef.current;
    if (!obj) return;
    obj.updateWorldMatrix(true, false);
    obj.getWorldPosition(_posterWorldPos);
    const next = evaluatePosterWantDetail(_posterWorldPos.x, _posterWorldPos.z, floor, wantRef.current);
    if (next !== wantRef.current) {
      wantRef.current = next;
      setWantDetail(next);
    }
  }, [objRef, floor, imageUrl]);

  useFrame((_, rawDelta) => {
    accumRef.current += Math.min(rawDelta, 0.1);
    if (accumRef.current < 0.04) return;
    accumRef.current = 0;

    const obj = objRef.current;
    if (!obj) return;

    obj.updateWorldMatrix(true, false);
    obj.getWorldPosition(_posterWorldPos);
    const cur = wantRef.current;
    const next = evaluatePosterWantDetail(_posterWorldPos.x, _posterWorldPos.z, floor, cur);

    if (next !== cur) {
      wantRef.current = next;
      setWantDetail(next);
    }
  });

  useEffect(() => {
    if (!wantDetail) {
      setHiResTex(null);
      return;
    }
    let active = true;
    const onReady = (tex: THREE.Texture) => {
      if (active) setHiResTex(tex);
    };
    const immediate = acquireStreamingPosterTexture(imageUrl, onReady);
    if (immediate) {
      setHiResTex(immediate);
    }
    return () => {
      active = false;
      releaseStreamingPosterTexture(imageUrl, onReady);
    };
  }, [imageUrl, wantDetail]);

  return hiResTex ?? swatch;
}

/**
 * Returns true whenever world (x, z) is inside any retail shop, F&B shop, or WinMart supermarket.
 * Used to restrict wallet/bag HUD pills and carried shopping bags / carts exclusively to shop interiors.
 */
export function isPositionInsideAnyShop(x: number, z: number): boolean {
  for (const zone of MALL_ZONES_DIRECTORY) {
    if (
      (zone.category === 'retail' || zone.category === 'fnb' || zone.category === 'supermarket') &&
      x >= zone.minX &&
      x <= zone.maxX &&
      z >= zone.minZ &&
      z <= zone.maxZ
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Detects the clean Vietnamese hall/shop name for the transient entrance banner.
 */
export function detectBlueprintZoneName(x: number, z: number): string {
  if (x < -62.8) return 'Quảng trường Cửa chính';
  for (const zone of MALL_ZONES_DIRECTORY) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return zone.name;
    }
  }
  if (Math.abs(z) <= 13.0) return 'Đại lộ Trung tâm Tầng 1';
  if (Math.abs(x) <= 13.0) return 'Hành lang Thông tầng Bắc - Nam';
  return 'Sảnh Tầng 1 AEON Mall';
}
