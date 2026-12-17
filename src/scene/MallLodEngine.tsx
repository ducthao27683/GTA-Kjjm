import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { liveCarState } from './carState';
import { liveScooterState } from './vinfastState';
import { livePlayerTransform } from './characterRefinement';
import { notifySpatialLoading } from './spatialLoadingState';
import {
  acquireStreamingPosterTexture,
  getBasicLowResPosterSwatch,
  releaseStreamingPosterTexture
} from './staticModelLocalCache';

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
export type MallFloorTarget = 1 | 2 | 'both';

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
    id: 'o5-hotpot',
    code: 'Ô 5',
    name: 'Lẩu Thái',
    category: 'fnb',
    color: '#ebd39e',
    minX: 13.0,
    maxX: 28.0,
    minZ: -53.0,
    maxZ: -38.0,
    hasLowCeiling: true
  },
  {
    id: 'o6-pizza',
    code: 'Ô 6',
    name: 'Pizza & Mỳ Ý',
    category: 'fnb',
    color: '#ebd39e',
    minX: 38.0,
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

export const LOD_DIST_DETAIL_ENTER = 20.0; // <= 20m ahead: Stage 1 (Structure)
export const LOD_DIST_CONTENT_ENTER = 15.0; // <= 15m ahead: Stage 2 (NPCs, Posters/Art, Products)
export const LOD_DIST_FULL_ENTER = 10.5;   // <= 10.5m ahead: Stage 3 (100% Blender PBR, Shading & Lighting)
export const NEAR_SHOP_FULL_LOCK_DIST = 10.5; // <= 10.5m guarantees 100% Stage-3 shop detail in any direction
export const LOD_DIST_HYSTERESIS = 3.0;    // prevents flicker right on streaming boundary
export const LOD_DIST_EVICT_FAR = 30.0;    // > 30m far away frees GPU VRAM/RAM
export const LOD_BEHIND_MIN_DIST = 9.0;    // never evict anything close behind player
export const LOD_BEHIND_DOT = -0.22;       // behind camera/player back

export const liveLodCameraState = {
  ax: 0,
  ay: 0,
  az: 9,
  activeFloor: 1 as 1 | 2,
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
  upgradesThisFrame: 0,
  maxUpgradesPerFrame: 12,
  /** Strict near-to-far dynamic distance ceiling per frame so closer zones ALWAYS load before farther ones */
  nearestPendingUpgradeDist: Infinity,
  lastFrameNearestUpgradeDist: Infinity,
  /** Poster streaming budget per frame */
  posterUpgradesThisFrame: 0,
  maxPosterUpgradesPerFrame: 24,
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
const floorListeners = new Set<(floor: 1 | 2) => void>();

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
  const { camera } = useThree();

  useFrame((_, rawDelta) => {
    const [ax, az] = getActiveActorXZ();
    const ay = getActiveActorY();
    const nextFloor: 1 | 2 = ay > 2.8 ? 2 : 1;
    const dt = Math.max(rawDelta, 1e-4);

    const stepDx = ax - liveLodCameraState.prevAx;
    const stepDz = az - liveLodCameraState.prevAz;
    const stepDist = Math.hypot(stepDx, stepDz);
    const speed = stepDist / dt;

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
    liveLodCameraState.upgradesThisFrame = 0;
    liveLodCameraState.posterUpgradesThisFrame = 0;

    if (nextFloor !== liveLodCameraState.activeFloor) {
      liveLodCameraState.activeFloor = nextFloor;
      floorListeners.forEach((cb) => cb(nextFloor));
    }
  });

  return null;
}

/** Reactive hook returning the floor the player is currently standing on (1 or 2). */
export function useActiveMallFloor(): 1 | 2 {
  const [floor, setFloor] = useState<1 | 2>(() => liveLodCameraState.activeFloor);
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
 * Near-to-far streaming budget allocator:
 * Records every pending upgrade's distance so closer zones ALWAYS consume budget
 * before farther zones ("load dần chi tiết không gian, hình ảnh từ gần đến xa").
 */
function consumeStreamingUpgradeBudget(isPriorityInside: boolean, dist = 0): boolean {
  if (isPriorityInside) return true;
  if (dist < liveLodCameraState.nearestPendingUpgradeDist) {
    liveLodCameraState.nearestPendingUpgradeDist = dist;
  }
  // If a significantly closer zone is queued right now, yield this frame to let the closer zone load first!
  if (
    liveLodCameraState.lastFrameNearestUpgradeDist < Infinity &&
    dist > liveLodCameraState.lastFrameNearestUpgradeDist + 4.5 &&
    liveLodCameraState.upgradesThisFrame >= 1
  ) {
    return false;
  }
  if (liveLodCameraState.upgradesThisFrame < liveLodCameraState.maxUpgradesPerFrame) {
    liveLodCameraState.upgradesThisFrame++;
    return true;
  }
  return false;
}

/**
 * Far-to-near behind-direction eviction delay:
 * Regions FARTHEST behind the direction of movement evict FIRST (~0.24s),
 * mid-behind regions evict second (~0.68s), and closest-behind regions evict LAST (~1.35s).
 */
function computeFarToNearEvictionDelay(dist: number): number {
  if (dist >= 24) return 0.24;
  if (dist >= 16) return 0.56;
  if (dist >= 10) return 0.96;
  return 1.38;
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
  const { dist, nearX, nearZ, inside: directInside } = distanceToBounds2D(ax, az, bounds);
  const isOtherFloor = floor !== 'both' && floor !== liveLodCameraState.activeFloor;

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

  // Rule 2: Stepping/standing inside OR right near this Shop/Zone (<= 14m) -> LOCK 100% full detail (tier 2),
  // NEVER hide products/NPCs/wall art and NEVER evict on 360° camera rotation!
  if (inside || dist <= NEAR_SHOP_FULL_LOCK_DIST) {
    return {
      tier: 2,
      inside: inside || dist <= 4.0,
      isBehindBack: false,
      isOtherFloor: false,
      blockedByInsideOtherZone: false,
      dist
    };
  }

  // Rule 3: Player is standing inside ANOTHER Shop/Zone -> skip loading far-away shops (> 14m)
  // Exception ("trừ sảnh, hành lang"): central atrium & corridor landmarks remain streamable.
  if (liveLodCameraState.activeInsideZoneId !== null && !isAtriumLandmark) {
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
    if (accumRef.current < 0.075) return;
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
        if (stage === 1) {
          mat.envMapIntensity = orig.envMapIntensity * 0.2;
          mat.bumpScale = 0;
          if (mat.normalScale) mat.normalScale.set(0, 0);
          mat.emissiveIntensity = orig.emissiveIntensity * 0.28;
          mat.roughness = Math.min(1, Math.max(orig.roughness, 0.78));
          mat.metalness = orig.metalness * 0.25;
          if (mat instanceof THREE.MeshPhysicalMaterial) {
            mat.clearcoat = 0;
            mat.sheen = 0;
          }
        } else {
          // Stage 2: mid-shading before 100% Blender PBR unlocks at Stage 3
          mat.envMapIntensity = orig.envMapIntensity * 0.58;
          mat.bumpScale = orig.bumpScale * 0.45;
          if (mat.normalScale) {
            mat.normalScale.set(orig.normalScaleX * 0.45, orig.normalScaleY * 0.45);
          }
          mat.emissiveIntensity = orig.emissiveIntensity * 0.68;
          mat.roughness = orig.roughness + (1 - orig.roughness) * 0.18;
          mat.metalness = orig.metalness * 0.68;
          if (mat instanceof THREE.MeshPhysicalMaterial) {
            mat.clearcoat = orig.clearcoat * 0.35;
            mat.sheen = orig.sheen * 0.4;
          }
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
  children
}: {
  name: string;
  zoneKey?: string;
  visible: boolean;
  stage?: 1 | 2 | 3;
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

  useEffect(() => {
    if (zoneKey) {
      zoneRevealTimestamps.set(zoneKey, performance.now());
      zoneRevealStages.set(zoneKey, stage);
    }
    return () => {
      restoreAllStageOverrides(cacheRef.current, zoneTag);
      if (zoneKey) {
        zoneRevealTimestamps.delete(zoneKey);
        zoneRevealStages.delete(zoneKey);
      }
    };
  }, [zoneKey, zoneTag]);

  useEffect(() => {
    if (zoneKey) {
      zoneRevealStages.set(zoneKey, stage);
    }
    const root = groupRef.current;
    if (!root) return;
    applyProgressiveStageToSubtree(root, stage, zoneTag, cacheRef.current);

    // Re-apply once briefly after mount for Stage 1/2 to catch lazily-mounted child meshes/NPCs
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
  elapsedSinceMountMs: number,
  currentStage: 1 | 2 | 3
): 1 | 2 | 3 {
  let distTarget: 1 | 2 | 3 = 1;
  if (inside || dist <= LOD_DIST_FULL_ENTER) {
    distTarget = 3;
  } else if (dist <= LOD_DIST_CONTENT_ENTER) {
    distTarget = 2;
  } else {
    distTarget = 1;
  }

  // Smooth progressive time cascade on first entry so Structure -> Content -> 100% Blender PBR is visibly smooth
  let timeCap: 1 | 2 | 3 = 1;
  if (elapsedSinceMountMs >= 420) {
    timeCap = 3;
  } else if (elapsedSinceMountMs >= 210) {
    timeCap = 2;
  }

  const target = Math.min(distTarget, timeCap) as 1 | 2 | 3;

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
    return {
      tier: ev.tier,
      stage: ev.tier >= 1 ? 1 : 1,
      mountMid: ev.tier >= 1,
      mountNear: ev.tier >= 2,
      hideShell: ev.isBehindBack && ev.dist > 14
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
    if (accumRef.current < 0.065) return;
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
        nextMountMid = true;
        mountedAtMsRef.current = nowMs;
        nextStage = 1;
        notifySpatialLoading(320);
      }
      if (nextTier >= 2 && !nextMountNear) {
        nextMountNear = true;
        if (!mountedAtMsRef.current) mountedAtMsRef.current = nowMs;
        notifySpatialLoading(320);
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

    const nextHideShell = ev.isBehindBack && ev.dist > 14 && behindTimerRef.current > behindEvictDelay * 0.55;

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
    stage: 1 | 2 | 3;
    hideAll: boolean;
  }>(() => {
    if (forceFullDetail) return { detailed: true, stage: 3, hideAll: false };
    const ev = evaluateZoneLod(bounds, floor, 0, isAtriumLandmark);
    return {
      detailed: ev.tier >= 1,
      stage: 1,
      hideAll: ev.isBehindBack && ev.dist > 15
    };
  });

  const stateRef = useRef(state);
  const mountedAtMsRef = useRef<number>(state.detailed ? performance.now() : 0);
  const behindTimerRef = useRef(0);
  const farTimerRef = useRef(0);
  const accumRef = useRef(Math.random() * 0.12);

  useEffect(() => {
    if (forceFullDetail) {
      const next = { detailed: true, stage: 3 as 1 | 2 | 3, hideAll: false };
      stateRef.current = next;
      setState(next);
    }
  }, [forceFullDetail]);

  useFrame((_, rawDelta) => {
    if (forceFullDetail) return;
    const dt = Math.min(rawDelta, 0.1);
    accumRef.current += dt;
    if (accumRef.current < 0.065) return;
    const stepDt = accumRef.current;
    accumRef.current = 0;

    const nowMs = performance.now();
    const cur = stateRef.current;
    const ev = evaluateZoneLod(bounds, floor, cur.detailed ? 2 : 0, isAtriumLandmark);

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
      if (!cur.detailed || cur.stage !== nextStage || cur.hideAll) {
        const next = { detailed: true, stage: nextStage, hideAll: false };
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

    const behindEvictDelay = computeFarToNearEvictionDelay(ev.dist);
    let nextDetailed = cur.detailed;
    let nextStage = cur.stage;

    if (!cur.detailed && ev.tier >= 1 && !ev.blockedByInsideOtherZone) {
      if (consumeStreamingUpgradeBudget(ev.inside, ev.dist)) {
        nextDetailed = true;
        nextStage = 1;
        mountedAtMsRef.current = nowMs;
        notifySpatialLoading(340);
      }
    } else if (cur.detailed) {
      const evictBehind = ev.isBehindBack && behindTimerRef.current > behindEvictDelay;
      const evictFarOrFloor =
        (ev.dist > LOD_DIST_DETAIL_ENTER + LOD_DIST_HYSTERESIS || ev.isOtherFloor) &&
        farTimerRef.current > 0.9;
      const evictBlockedOtherShop = ev.blockedByInsideOtherZone && farTimerRef.current > 1.3;
      if (evictBehind || evictFarOrFloor || evictBlockedOtherShop) {
        nextDetailed = false;
        nextStage = 1;
        mountedAtMsRef.current = 0;
      } else {
        nextStage = computeProgressiveRevealStage(
          ev.dist,
          ev.inside,
          nowMs - (mountedAtMsRef.current || nowMs),
          cur.stage
        );
      }
    }

    const nextHideAll =
      !nextDetailed && ev.isBehindBack && ev.dist > 15 && behindTimerRef.current > behindEvictDelay * 0.65;

    if (nextDetailed !== cur.detailed || nextStage !== cur.stage || nextHideAll !== cur.hideAll) {
      const next = { detailed: nextDetailed, stage: nextStage, hideAll: nextHideAll };
      stateRef.current = next;
      setState(next);
    }
  });

  const ownerZone = findDirectoryBounds(
    (bounds.minX + bounds.maxX) * 0.5,
    (bounds.minZ + bounds.maxZ) * 0.5
  );

  return (
    <group name={name}>
      {state.detailed ? (
        <DisposableDetailLayer
          name={`${name}-detail`}
          zoneKey={ownerZone?.id ?? name}
          visible={true}
          stage={state.stage}
        >
          {children}
        </DisposableDetailLayer>
      ) : !state.hideAll ? (
        <group name={`${name}-basic-shell`}>{basicShell}</group>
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
  const isOtherFloor = floor !== 'both' && floor !== liveLodCameraState.activeFloor;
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
    if (ownerStage < 2) {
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
    if (accumRef.current < 0.11) return;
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
    if (accumRef.current < 0.11) return;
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
