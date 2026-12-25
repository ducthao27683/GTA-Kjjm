import type { ShopId } from '../types/catalog';
import { FOUNTAIN_BENCHES, liveElevatorState } from './verticalTransportState';

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface LiveNpcCollider {
  x: number;
  z: number;
  radius: number;
  isStaff: boolean;
}

/**
 * Dynamic registry of all live standing/patrolling NPCs in the mall so the main character
 * and fellow shoppers can NEVER walk through any person ("đảm bảo không có việc đi xuyên qua người").
 */
export const LIVE_NPC_COLLIDERS = new Map<string, LiveNpcCollider>();

/**
 * Real-time zero-GC NPC suppression state synced from `useGameStore` so:
 * 1) While boarding/seated/exiting the car (`inCar === true`), ZERO NPCs (Guards, PGs, Sales Staff,
 *    Cashiers, Shoppers) are visible anywhere in the mall and ZERO NPC collisions occur.
 * 2) While admiring in a boutique mirror or Sport Pavilion mirror (`isMirrorMode || isSportMirrorMode`),
 *    NO NPC walks near the player or blocks the mirror/camera reflection.
 */
export const liveNpcSuppressionState = {
  inCar: false,
  isMirrorMode: false,
  mirrorShopId: null as ShopId | null,
  isSportMirrorMode: false,
  playerX: 0,
  playerZ: 0
};

export function isNpcSuppressedAt(
  npcX: number,
  npcZ: number,
  npcShopId?: ShopId | null
): boolean {
  if (liveNpcSuppressionState.inCar) {
    return true;
  }
  if (liveNpcSuppressionState.isMirrorMode) {
    const dxP = npcX - liveNpcSuppressionState.playerX;
    const dzP = npcZ - liveNpcSuppressionState.playerZ;
    if (dxP * dxP + dzP * dzP <= 7.8 * 7.8) {
      return true;
    }
    const mShopId = liveNpcSuppressionState.mirrorShopId;
    if (mShopId) {
      if (npcShopId && npcShopId === mShopId) {
        return true;
      }
      const shop = SHOPS_LAYOUT.find((s) => s.id === mShopId);
      if (shop) {
        const dxM = npcX - shop.mirrorPosition[0];
        const dzM = npcZ - shop.mirrorPosition[2];
        if (dxM * dxM + dzM * dzM <= 7.8 * 7.8) {
          return true;
        }
        const dxS = npcX - shop.mirrorStandPosition[0];
        const dzS = npcZ - shop.mirrorStandPosition[2];
        if (dxS * dxS + dzS * dzS <= 7.8 * 7.8) {
          return true;
        }
        if (
          npcX >= shop.bounds.minX - 2.6 &&
          npcX <= shop.bounds.maxX + 2.6 &&
          npcZ >= shop.bounds.minZ - 2.6 &&
          npcZ <= shop.bounds.maxZ + 2.6
        ) {
          return true;
        }
      }
    }
  }
  if (liveNpcSuppressionState.isSportMirrorMode) {
    const dxP = npcX - liveNpcSuppressionState.playerX;
    const dzP = npcZ - liveNpcSuppressionState.playerZ;
    if (dxP * dxP + dzP * dzP <= 8.2 * 8.2) {
      return true;
    }
    // Circular Sport Pavilion center (X = 0, Z = -45.5, radius = 7.5m + 2.2m buffer)
    const dxSp = npcX;
    const dzSp = npcZ - -45.5;
    if (dxSp * dxSp + dzSp * dzSp <= 9.7 * 9.7) {
      return true;
    }
  }
  return false;
}

export type ExtraPlayerColliderFn = (
  x: number,
  z: number,
  radius: number,
  skipBoxId?: string | null
) => [number, number];

const EXTRA_PLAYER_COLLIDERS: ExtraPlayerColliderFn[] = [];

/**
 * Registers dynamic world obstacle resolvers (potted plants, knockable props, parked vehicles)
 * without introducing circular imports between mallLayout and vehicle/prop state modules.
 */
export function registerExtraPlayerCollider(fn: ExtraPlayerColliderFn): void {
  if (!EXTRA_PLAYER_COLLIDERS.includes(fn)) {
    EXTRA_PLAYER_COLLIDERS.push(fn);
  }
}

export interface ShopZoneConfig {
  id: ShopId;
  label: string;
  subtitle: string;
  accentColor: string;
  floorColor: string;
  wallColor: string;
  side: 'west' | 'east';
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  signPosition: [number, number, number];
  signRotationY: number;
  shelfPositions: [number, number, number][];
  mirrorPosition: [number, number, number];
  mirrorRotationY: number;
  mirrorStandPosition: [number, number, number];
  mirrorStandFacingY: number;
  counterPosition: [number, number, number];
  counterRotationY: number;
}

/**
 * Blueprint Ground Floor (Tầng 1 AEON MALL): 108m x 108m unified world coordinate system.
 * - North = -Z (Ô 1+2 Golden Gate BBQ, Ô 5 Lẩu Thái, Ô 6 Pizza & Mỳ Ý)
 * - South = +Z (Ô 11 Hair Salon, Ô 12 Vascara, Ô 13-14 Siêu thị WinMart)
 * - West  = -X (Cửa chính 5m at X = -54, Z = 0; Hàng 5 ghế mát-xa North; Hàng cây ATM South)
 * - East  = +X (Khu trưng bày xe máy VinFast at X = +46.8, Z = 0)
 */
export const MALL_HALF = 63.0;
export const ATRIUM_SHIFT_X = 0;
export const ATRIUM_SHIFT_Z = 0;

/**
 * Architectural expansion offsets producing 10m inter-shop corridors and 10m outer perimeter walkways.
 */
export const SHOP_SHIFT = {
  westColDx: -6.5,
  eastColDx: 6.5,
  northRowDz: -4.5,
  southRowDz: 4.5,
  westWallDx: -9.0,
  eastWallDx: 9.0,
  northWallDz: -9.0,
  southWallDz: 9.0
} as const;

export const MALL_BOUNDS = {
  minX: -MALL_HALF, // -63.0 (West Wall & Main Entrance Cửa chính 5m)
  maxX: MALL_HALF,  // +63.0 (East Wall & VinFast Showroom)
  minZ: -MALL_HALF, // -63.0 (North Wall behind BBQ / Lẩu Thái / Pizza)
  maxZ: MALL_HALF   // +63.0 (South Wall behind Hair Salon / Vascara / WinMart)
};

export interface LocalGroupTransform {
  tx: number;
  tz: number;
  ry: number;
  sx: number;
  sz: number;
  ox: number;
  oz: number;
}

/**
 * Exact 3D group transforms mapping the 5 pre-built detailed shop/supermarket interiors
 * seamlessly into their exact architectural blueprint slots without distorting internal props.
 */
export const BLUEPRINT_TRANSFORMS = {
  // Ô 3 — Highlands Coffee (X ∈ [-53.0, -38.0], Z ∈ [-28.0, -13.0], open South toward Tucson + East side entrance)
  highlands: {
    tx: -45.5,
    tz: -20.5,
    ry: Math.PI / 2,
    sx: 1.07,
    sz: 0.745,
    ox: -11.925,
    oz: 10.35
  } as LocalGroupTransform,

  // Ô 9 — UNIQLO LifeWear (X ∈ [-53.0, -38.0], Z ∈ [+13.0, +28.0], open North toward Tucson + South entrance)
  uniqlo: {
    tx: -45.5,
    tz: 20.5,
    ry: Math.PI / 2,
    sx: 1.07,
    sz: 0.745,
    ox: 11.96,
    oz: 10.35
  } as LocalGroupTransform,

  // Ô 8 — Trang sức & Kim cương / Kim Dung Luxury (X ∈ [+38.0, +53.0], Z ∈ [-28.0, -13.0], open South + East entrance)
  jewelry: {
    tx: 45.5,
    tz: -20.5,
    ry: -Math.PI / 2,
    sx: 1.07,
    sz: 0.745,
    ox: 11.95,
    oz: -10.35
  } as LocalGroupTransform,

  // Ô 12 — Giày dép & Túi xách & Mũ nón (X ∈ [-28.0, -13.0], Z ∈ [+38.0, +53.0], open North + East entrance)
  vascara: {
    tx: -20.5,
    tz: 45.5,
    ry: -Math.PI / 2,
    sx: 1.07,
    sz: 0.745,
    ox: -11.95,
    oz: -10.35
  } as LocalGroupTransform,

  // Ô 13, 14 — Siêu thị WinMart (X ∈ [+13.0, +48.5], Z ∈ [+13.0, +48.5], wide 14.5m East/South perimeter promenades!)
  winmart: {
    tx: 30.75,
    tz: 30.75,
    ry: Math.PI / 2,
    sx: 1.19,
    sz: 1.20,
    ox: 0,
    oz: -24.55
  } as LocalGroupTransform
} as const;

/** Maps a local (lx, lz) point inside a transformed shop group to exact world (wx, wz). */
export function localToWorldXZ(t: LocalGroupTransform, lx: number, lz: number): [number, number] {
  const ux = (lx + t.ox) * t.sx;
  const uz = (lz + t.oz) * t.sz;
  const c = Math.cos(t.ry);
  const s = Math.sin(t.ry);
  return [t.tx + ux * c + uz * s, t.tz - ux * s + uz * c];
}

/** Transforms a local axis-aligned bounding box through a 90° rotated shop group into world AABB. */
export function transformLocalBox(
  id: string,
  t: LocalGroupTransform,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): AABB {
  const [x1, z1] = localToWorldXZ(t, minX, minZ);
  const [x2, z2] = localToWorldXZ(t, maxX, maxZ);
  return {
    id,
    minX: Math.min(x1, x2),
    maxX: Math.max(x1, x2),
    minZ: Math.min(z1, z2),
    maxZ: Math.max(z1, z2)
  };
}

export function highlandsLocalToWorld(lx: number, lz: number): [number, number] {
  return localToWorldXZ(BLUEPRINT_TRANSFORMS.highlands, lx, lz);
}

export function uniqloLocalToWorld(lx: number, lz: number): [number, number] {
  return localToWorldXZ(BLUEPRINT_TRANSFORMS.uniqlo, lx, lz);
}

export function jewelryLocalToWorld(lx: number, lz: number): [number, number] {
  return localToWorldXZ(BLUEPRINT_TRANSFORMS.jewelry, lx, lz);
}

export function vascaraLocalToWorld(lx: number, lz: number): [number, number] {
  return localToWorldXZ(BLUEPRINT_TRANSFORMS.vascara, lx, lz);
}

export function winmartLocalToWorld(lx: number, lz: number): [number, number] {
  return localToWorldXZ(BLUEPRINT_TRANSFORMS.winmart, lx, lz);
}

// Precomputed exact world mirror, shelf & counter positions strictly inside each shop boundary
const uniqloMirror = uniqloLocalToWorld(-9.2, -19.96);
const uniqloMirrorStand = uniqloLocalToWorld(-9.2, -17.44);
const uniqloCounter = uniqloLocalToWorld(-9.2, -2.25);
const uniqloShelves: [number, number, number][] = (
  [
    [-15.6, -14.4],
    [-15.6, -10.4],
    [-15.6, -6.4],
    [-12.2, -16.8]
  ] as const
).map(([lx, lz]) => {
  const [wx, wz] = uniqloLocalToWorld(lx, lz);
  return [wx, 0, wz];
});

const jewelryCounter: [number, number] = [45.5, -24.85];

const highlandsCounter: [number, number] = [-45.5, -24.75];

export const SHOPS_LAYOUT: ShopZoneConfig[] = [
  {
    id: 'clothing',
    label: 'UNIQLO',
    subtitle: 'Ô 9 · UNIQLO LIFEWEAR',
    accentColor: '#ED1D24',
    floorColor: '#101f3a',
    wallColor: '#121317',
    side: 'west',
    bounds: {
      minX: -53.0,
      maxX: -38.0,
      minZ: 13.0,
      maxZ: 28.0
    },
    signPosition: [-45.5, 3.85, 13.18],
    signRotationY: Math.PI,
    shelfPositions: uniqloShelves,
    mirrorPosition: [uniqloMirror[0], 0, uniqloMirror[1]],
    mirrorRotationY: Math.PI / 2,
    mirrorStandPosition: [uniqloMirrorStand[0], 0, uniqloMirrorStand[1]],
    mirrorStandFacingY: -Math.PI / 2,
    counterPosition: [uniqloCounter[0], 0, uniqloCounter[1]],
    counterRotationY: -Math.PI / 2
  },
  {
    id: 'sports',
    label: 'KIM DUNG LUXURY',
    subtitle: 'Ô 8 · TRANG SỨC & KIM CƯƠNG',
    accentColor: '#c99b3b',
    floorColor: '#f5efe4',
    wallColor: '#f7f1e6',
    side: 'east',
    bounds: {
      minX: 38.0,
      maxX: 53.0,
      minZ: -28.0,
      maxZ: -13.0
    },
    signPosition: [45.5, 3.85, -13.18],
    signRotationY: 0,
    shelfPositions: [],
    // Upper-body half-length try-on vanity mirror in open SW court of Ô 8 Kim Dung Jewelry
    mirrorPosition: [42.3, 0, -15.2],
    mirrorRotationY: Math.PI / 2,
    mirrorStandPosition: [43.95, 0, -15.2],
    mirrorStandFacingY: -Math.PI / 2,
    counterPosition: [jewelryCounter[0], 0, jewelryCounter[1]],
    counterRotationY: 0
  },
  {
    id: 'accessories',
    label: 'HIGHLANDS COFFEE',
    subtitle: 'Ô 3 · PHIN COFFEE & ESPRESSO BAR',
    accentColor: '#b22830',
    floorColor: '#c89f72',
    wallColor: '#f5ebe0',
    side: 'west',
    bounds: {
      minX: -53.0,
      maxX: -38.0,
      minZ: -28.0,
      maxZ: -13.0
    },
    signPosition: [-45.5, 3.85, -13.18],
    signRotationY: 0,
    shelfPositions: [],
    mirrorPosition: [999, 0, -999],
    mirrorRotationY: 0,
    mirrorStandPosition: [999, 0, -999],
    mirrorStandFacingY: Math.PI,
    counterPosition: [highlandsCounter[0], 0, highlandsCounter[1]],
    counterRotationY: 0
  },
  {
    id: 'shoes',
    label: 'Giày dép · Túi xách · Mũ nón',
    subtitle: 'Ô 12 · GIÀY DÉP · BOOTS · TÚI XÁCH · MŨ NÓN',
    accentColor: '#c99b44',
    floorColor: '#f6f2eb',
    wallColor: '#f7f1e8',
    side: 'west',
    bounds: {
      minX: -28.0,
      maxX: -13.0,
      minZ: 38.0,
      maxZ: 53.0
    },
    signPosition: [-20.5, 3.85, 38.18],
    signRotationY: Math.PI,
    shelfPositions: [],
    // Freestanding arched boutique floor mirror in spacious SW fitting lounge (clear of all mannequins & shelves!)
    mirrorPosition: [-26.55, 0, 48.35],
    mirrorRotationY: Math.PI / 2,
    mirrorStandPosition: [-24.67, 0, 48.35],
    mirrorStandFacingY: -Math.PI / 2,
    counterPosition: [-18.4, 0, 46.8],
    counterRotationY: Math.PI
  },
  {
    id: 'canifa',
    label: 'CANIFA',
    subtitle: 'Ô 10 · THỜI TRANG CHO CẢ GIA ĐÌNH',
    accentColor: '#da1e28',
    floorColor: '#ece9e4',
    wallColor: '#f7f5f2',
    side: 'west',
    bounds: {
      minX: -28.0,
      maxX: -13.0,
      minZ: 13.0,
      maxZ: 28.0
    },
    signPosition: [-20.5, 3.85, 13.18],
    signRotationY: Math.PI,
    shelfPositions: [],
    // Dedicated SW mirror alcove facing East (+X), 11–16m away from all North mannequins!
    mirrorPosition: [-27.68, 0, 26.25],
    mirrorRotationY: Math.PI / 2,
    mirrorStandPosition: [-25.80, 0, 26.25],
    mirrorStandFacingY: -Math.PI / 2,
    counterPosition: [-17.8, 0, 25.85],
    counterRotationY: Math.PI
  },
  {
    id: 'beauty',
    label: 'JR BEAUTY SALON',
    subtitle: 'Ô 11 · CẮT TÓC · GỘI ĐẦU · SẤY UỐN · NAIL · ĐẮP MẶT NẠ',
    accentColor: '#c9a66b',
    floorColor: '#f3ede5',
    wallColor: '#f7f1e8',
    side: 'west',
    bounds: {
      minX: -53.0,
      maxX: -38.0,
      minZ: 38.0,
      maxZ: 53.0
    },
    signPosition: [-45.5, 3.85, 38.18],
    signRotationY: Math.PI,
    shelfPositions: [],
    // Giant Wall-Mounted Round LED Try-On Mirror flush on East showcase vanity surround facing West (-X)
    mirrorPosition: [-38.26, 0, 42.7],
    mirrorRotationY: -Math.PI / 2,
    mirrorStandPosition: [-40.14, 0, 42.7],
    mirrorStandFacingY: Math.PI / 2,
    counterPosition: [-49.85, 0, 40.65],
    counterRotationY: 0
  }
];

function buildCollisionBoxes(): AABB[] {
  const th = BLUEPRINT_TRANSFORMS.highlands;
  const tu = BLUEPRINT_TRANSFORMS.uniqlo;
  const tj = BLUEPRINT_TRANSFORMS.jewelry;
  const tw = BLUEPRINT_TRANSFORMS.winmart;

  const boxes: AABB[] = [
    // ── CENTRAL ATRIUM LANDMARKS ──
    // Central Circular Marble Water Fountain basin at (0, 0) (radius ~4.55m)
    { id: 'central-fountain-basin', minX: -4.45, maxX: 4.45, minZ: -4.45, maxZ: 4.45 },

    // (Phantom atrium-concrete-col-nw/ne/sw/se boxes removed — those columns no longer exist visually, eliminating invisible blockers at Bakery/Watch/Canifa/WinMart corners!)

    // Panoramic Observation Glass Elevator Shaft ("THANG MÁY KÍNH NGOÀI TRỜI") at (-18.5, 0)
    // Dual-sided wide-clearance doors on BOTH West (-X) and East (+X) for Cabin A (North Bay Z ∈ [-2.42, -0.08])!
    { id: 'wall-glass-elevator-west-south-bay', minX: -20.86, maxX: -20.66, minZ: -0.06, maxZ: 2.56 },
    { id: 'wall-glass-elevator-cabina-west-door', minX: -20.86, maxX: -20.66, minZ: -2.44, maxZ: -0.06 },
    { id: 'wall-glass-elevator-north', minX: -20.86, maxX: -16.14, minZ: -2.56, maxZ: -2.44 },
    { id: 'wall-glass-elevator-south-bay', minX: -20.86, maxX: -16.14, minZ: -0.06, maxZ: 2.56 },
    { id: 'wall-glass-elevator-cabina-door', minX: -16.34, maxX: -16.14, minZ: -2.44, maxZ: -0.06 },

    // Dual Moving Escalators ("THANG CUỘN LÊN TẦNG TRÊN") at (+24.5, 0) — solid truss & entry comb-plate so player never sinks inside!
    { id: 'wall-escalator-body', minX: 18.95, maxX: 30.8, minZ: -2.45, maxZ: 2.45 },
    { id: 'wall-escalator-down-exit', minX: 18.2, maxX: 19.95, minZ: 0.15, maxZ: 2.45 },

    // Hyundai Tucson Showroom Backdrop Wall — rotated West (-X), backdrop now sits cleanly behind the car on the East side (X ≈ -32.2)!
    { id: 'tucson-backdrop', minX: -32.58, maxX: -31.82, minZ: -3.25, maxZ: 3.95 },

    // VinFast Showroom Backdrop Wall, Hero Center Plinth & 4 Stage Planters along East End (X ≈ 46.6..48.6)
    { id: 'vinfast-showroom-backdrop', minX: 48.0, maxX: 49.0, minZ: -6.2, maxZ: 6.2 },
    { id: 'vinfast-hero-plinth', minX: 46.18, maxX: 47.78, minZ: -1.26, maxZ: 1.26 },
    { id: 'vinfast-stage-planter-1', minX: 47.39, maxX: 48.11, minZ: -5.71, maxZ: -4.99 },
    { id: 'vinfast-stage-planter-2', minX: 47.39, maxX: 48.11, minZ: -3.18, maxZ: -2.46 },
    { id: 'vinfast-stage-planter-3', minX: 47.39, maxX: 48.11, minZ: 2.46, maxZ: 3.18 },
    { id: 'vinfast-stage-planter-4', minX: 47.39, maxX: 48.11, minZ: 4.99, maxZ: 5.71 },

    // Hollow C-shaped circular checkout hub at [0, -45.5] (interior well & North exit passage OPEN!)
    { id: 'sport-center-hub-w', minX: -1.56, maxX: -0.98, minZ: -46.65, maxZ: -44.35 },
    { id: 'sport-center-hub-e', minX: 0.98, maxX: 1.56, minZ: -46.65, maxZ: -44.35 },
    { id: 'sport-center-hub-s', minX: -1.25, maxX: 1.25, minZ: -44.52, maxZ: -43.94 },
    { id: 'sport-treadmill', minX: -5.18, maxX: -3.72, minZ: -48.62, maxZ: -46.88 },
    { id: 'sport-spin-bike', minX: -5.92, maxX: -4.98, minZ: -46.52, maxZ: -45.38 },
    { id: 'sport-ab-bench', minX: -5.60, maxX: -4.30, minZ: -50.70, maxZ: -49.40 },
    { id: 'sport-gym-rack', minX: -2.98, maxX: -1.32, minZ: -50.82, maxZ: -49.10 },
    { id: 'sport-boxing-bag', minX: -0.78, maxX: 0.28, minZ: -51.68, maxZ: -50.62 },
    { id: 'sport-ne-apparel-rack', minX: 1.72, maxX: 3.95, minZ: -50.45, maxZ: -48.15 },
    { id: 'sport-mannequin-ne-1', minX: 1.08, maxX: 1.72, minZ: -50.22, maxZ: -49.58 },
    { id: 'sport-mannequin-ne-2', minX: 3.45, maxX: 4.09, minZ: -51.22, maxZ: -50.58 },
    { id: 'sport-east-accessories-island', minX: 4.02, maxX: 5.28, minZ: -46.12, maxZ: -44.04 },
    { id: 'sport-mirror-pedestal', minX: 5.05, maxX: 6.15, minZ: -48.75, maxZ: -47.45 },
    { id: 'sport-se-scooter-plinth', minX: 2.05, maxX: 4.55, minZ: -43.55, maxZ: -41.05 },
    { id: 'sport-sw-patin-plinth', minX: -4.55, maxX: -2.05, minZ: -43.55, maxZ: -41.05 },

    // Open-Frontage Architectural Planter Boxes across Ô 4 Bakery, Ô 5+6 GAME CENTER & WinMart Corner
    { id: 'frontage-planter-bakery-1', minX: -26.92, maxX: -24.28, minZ: -13.40, maxZ: -12.90 },
    { id: 'frontage-planter-bakery-2', minX: -16.72, maxX: -14.08, minZ: -13.40, maxZ: -12.90 },
    { id: 'frontage-planter-bakery-3', minX: -13.40, maxX: -12.90, minZ: -26.72, maxZ: -24.08 },
    { id: 'frontage-planter-gamecenter-w', minX: 13.60, maxX: 16.20, minZ: -38.35, maxZ: -37.82 },
    { id: 'frontage-planter-gamecenter-e', minX: 49.80, maxX: 52.40, minZ: -38.35, maxZ: -37.82 },
    { id: 'frontage-planter-winmart-corner', minX: 13.05, maxX: 13.55, minZ: 13.08, maxZ: 15.32 },

    // ── WEST WALL SERVICES (North & South of Cửa chính 5m) ──
    // Hàng 5 ghế mát-xa along West wall North of Main Entrance (facing +X)
    { id: 'atrium-massage-chair-1', minX: -52.42, maxX: -51.18, minZ: -20.02, maxZ: -18.98 },
    { id: 'atrium-massage-chair-2', minX: -52.42, maxX: -51.18, minZ: -17.82, maxZ: -16.78 },
    { id: 'atrium-massage-chair-3', minX: -52.42, maxX: -51.18, minZ: -15.62, maxZ: -14.58 },
    { id: 'atrium-massage-chair-4', minX: -52.42, maxX: -51.18, minZ: -13.42, maxZ: -12.38 },
    { id: 'atrium-massage-chair-5', minX: -52.42, maxX: -51.18, minZ: -11.22, maxZ: -10.18 },

    // Hàng cây ATM along West wall South of Main Entrance (facing +X)
    { id: 'atm-cash-corner', minX: -53.35, maxX: -51.75, minZ: 9.75, maxZ: 20.25 },

    // ── ROW 1: NORTH OUTER SHOPS (5.5m Clear North Walkway Z ∈ [-54, -48.5]) ──
    // Ô 1 + Ô 2 Golden Gate BBQ (X ∈ [-46.5, -18.8], Z ∈ [-48.5, -33.5], 12 dining tables + upgraded North bar)
    { id: 'wall-bbq-north', minX: -44.25, maxX: -19.95, minZ: -48.60, maxZ: -48.25 },
    { id: 'wall-bbq-west', minX: -46.60, maxX: -46.25, minZ: -46.45, maxZ: -37.75 },
    { id: 'wall-bbq-wc-divider', minX: -19.02, maxX: -18.68, minZ: -48.65, maxZ: -33.5 },
    // Upgraded North Buffet, Draft Beer & Cashier Bar + Ice Cream Freezer & Drink Counter
    { id: 'bbq-buffet-counter', minX: -40.85, maxX: -20.15, minZ: -47.35, maxZ: -45.88 },
    { id: 'bbq-icecream-freezer', minX: -46.15, maxX: -44.85, minZ: -46.9, maxZ: -44.5 },
    { id: 'bbq-drink-station', minX: -44.2, maxX: -41.0, minZ: -47.95, maxZ: -46.65 },
    // Row A: 4 Semi-Private Sumo Shoji Booths (Z = -42.75, X = -43.4, -37.0, -30.6, -24.2)
    // Exact table, twin North/South leather sofas, North back wall, East/West dividers & Front-Left sliding screen (East entrance clear!)
    ...([-43.4, -37.0, -30.6, -24.2] as const).flatMap((bx, bi) => {
      const idx = bi + 1;
      const bz = -42.75;
      return [
        { id: `bbq-booth-${idx}-table`, minX: bx - 1.09, maxX: bx + 1.09, minZ: bz - 0.51, maxZ: bz + 0.51 },
        { id: `bbq-booth-${idx}-sofa-n`, minX: bx - 1.10, maxX: bx + 1.10, minZ: bz - 1.17, maxZ: bz - 0.59 },
        { id: `bbq-booth-${idx}-sofa-s`, minX: bx - 1.10, maxX: bx + 1.10, minZ: bz + 0.59, maxZ: bz + 1.17 },
        { id: `bbq-booth-${idx}-wall-n`, minX: bx - 1.52, maxX: bx + 2.42, minZ: bz - 1.54, maxZ: bz - 1.40 },
        { id: `bbq-booth-${idx}-wall-w`, minX: bx - 1.54, maxX: bx - 1.42, minZ: bz - 1.50, maxZ: bz + 1.54 },
        { id: `bbq-booth-${idx}-wall-e`, minX: bx + 2.32, maxX: bx + 2.44, minZ: bz - 1.50, maxZ: bz + 1.54 },
        { id: `bbq-booth-${idx}-screen-fl`, minX: bx - 1.46, maxX: bx - 0.18, minZ: bz + 1.44, maxZ: bz + 1.56 }
      ];
    }),
    // Rows B & C: 8 Open GoGi Oak Tables + ALL 32 Cognac-Brown Leather Chairs (4 chairs per table at ±0.52, ±0.84)
    ...(
      [
        { id: 'bbq-hall-1', x: -43.2, z: -38.75 },
        { id: 'bbq-hall-2', x: -36.8, z: -38.75 },
        { id: 'bbq-hall-3', x: -30.4, z: -38.75 },
        { id: 'bbq-hall-4', x: -24.0, z: -38.75 },
        { id: 'bbq-hall-5', x: -43.2, z: -35.2 },
        { id: 'bbq-hall-6', x: -36.8, z: -35.2 },
        { id: 'bbq-hall-7', x: -30.4, z: -35.2 },
        { id: 'bbq-hall-8', x: -24.0, z: -35.2 }
      ] as const
    ).flatMap((t) => [
      { id: `${t.id}-table`, minX: t.x - 1.10, maxX: t.x + 1.10, minZ: t.z - 0.52, maxZ: t.z + 0.52 },
      { id: `bbq-chair-${t.id}-n-l`, minX: t.x - 0.52 - 0.25, maxX: t.x - 0.52 + 0.25, minZ: t.z - 0.84 - 0.24, maxZ: t.z - 0.84 + 0.24 },
      { id: `bbq-chair-${t.id}-n-r`, minX: t.x + 0.52 - 0.25, maxX: t.x + 0.52 + 0.25, minZ: t.z - 0.84 - 0.24, maxZ: t.z - 0.84 + 0.24 },
      { id: `bbq-chair-${t.id}-s-l`, minX: t.x - 0.52 - 0.25, maxX: t.x - 0.52 + 0.25, minZ: t.z + 0.84 - 0.24, maxZ: t.z + 0.84 + 0.24 },
      { id: `bbq-chair-${t.id}-s-r`, minX: t.x + 0.52 - 0.25, maxX: t.x + 0.52 + 0.25, minZ: t.z + 0.84 - 0.24, maxZ: t.z + 0.84 + 0.24 }
    ]),

    // KHU WC NAM & NỮ (Carved 1/6 East corner of Ô 1+2: X ∈ [-18.8, -13.0], Z ∈ [-48.5, -33.5], facing East onto Hall!)
    { id: 'wall-wc-north', minX: -18.85, maxX: -12.85, minZ: -48.65, maxZ: -48.25 },
    { id: 'wall-wc-south', minX: -18.85, maxX: -12.85, minZ: -33.75, maxZ: -33.38 },
    { id: 'wall-wc-center-divider', minX: -18.85, maxX: -13.95, minZ: -41.15, maxZ: -40.85 },
    { id: 'wall-wc-east-1', minX: -13.28, maxX: -12.85, minZ: -48.65, maxZ: -45.6 },
    { id: 'wall-wc-east-2', minX: -14.05, maxX: -12.85, minZ: -42.64, maxZ: -39.36 },
    { id: 'wall-wc-east-3', minX: -13.28, maxX: -12.85, minZ: -36.4, maxZ: -33.38 },
    { id: 'wc-men-vanity', minX: -18.4, maxX: -14.7, minZ: -41.88, maxZ: -41.15 },
    { id: 'wc-women-vanity', minX: -18.4, maxX: -14.7, minZ: -40.85, maxZ: -40.12 },
    { id: 'wc-men-stalls', minX: -18.75, maxX: -17.05, minZ: -48.25, maxZ: -43.5 },
    { id: 'wc-men-urinals', minX: -16.8, maxX: -14.3, minZ: -48.25, maxZ: -47.65 },
    { id: 'wc-women-stalls', minX: -18.75, maxX: -17.05, minZ: -39.1, maxZ: -33.8 },

    // Ô 5 + Ô 6 MERGED — GAME CENTER (X ∈ [13.0, 53.0], Z ∈ [-53.0, -38.0], world-space colliders)
    // Center-North Luxury Jade-Onyx Bar (GLB quay_bar_game.glb at [33.0, 0, -50.1])
    { id: 'gamecenter-bar-wall', minX: 29.75, maxX: 36.25, minZ: -51.58, maxZ: -50.95 },
    { id: 'gamecenter-token-bar', minX: 29.75, maxX: 36.25, minZ: -49.38, maxZ: -48.62 },
    // West Wing: 2 Detailed Walk-Around 3D Glass Claw Machine Cabinets + Fish Shooting Arcade Table #1
    { id: 'gamecenter-claw-island-1', minX: 16.62, maxX: 18.38, minZ: -49.56, maxZ: -47.92 },
    { id: 'gamecenter-claw-island-2', minX: 23.02, maxX: 24.78, minZ: -49.56, maxZ: -47.92 },
    { id: 'gamecenter-fish-table-1', minX: 18.95, maxX: 22.65, minZ: -43.75, maxZ: -41.25 },
    // Center Stage: Enlarged & Taller Realistic Professional 9-Foot Billiards Table (GLB ban_bia_chuyen_nghiep.glb?v=3 at [33.0, 0, -43.2])
    { id: 'gamecenter-billiards-table', minX: 31.13, maxX: 34.87, minZ: -44.26, maxZ: -42.14 },
    // East Wing: 3 Gun Shooting Arcade Cabinets + Fish Shooting Table #2
    { id: 'gamecenter-gun-1', minX: 40.8, maxX: 42.4, minZ: -47.2, maxZ: -45.1 },
    { id: 'gamecenter-gun-2', minX: 44.8, maxX: 46.4, minZ: -47.2, maxZ: -45.1 },
    { id: 'gamecenter-gun-3', minX: 48.6, maxX: 50.6, minZ: -47.2, maxZ: -45.1 },
    { id: 'gamecenter-fish-table-2', minX: 43.75, maxX: 47.45, minZ: -42.85, maxZ: -40.35 },

    // ── ROW 2: NORTH INNER SHOPS ──
    // Ô 4 Bánh mỳ & Kem tươi (La italiö Gelato + BreadTalk): 1:1 exact-fit colliders matched to visual furniture!
    { id: 'wall-bakery-north', minX: -25.00, maxX: -15.60, minZ: -27.86, maxZ: -27.66 },
    { id: 'bakery-gelato-counter', minX: -24.95, maxX: -16.05, minZ: -25.84, maxZ: -24.36 },
    { id: 'bakery-ne-fridge', minX: -15.40, maxX: -14.20, minZ: -26.85, maxZ: -25.95 },
    { id: 'bakery-west-breadtalk', minX: -27.66, maxX: -26.06, minZ: -23.60, maxZ: -15.28 },
    { id: 'bakery-sakura-island', minX: -21.55, maxX: -18.05, minZ: -20.92, maxZ: -18.68 },
    { id: 'bakery-bistro-sw', minX: -23.62, maxX: -21.58, minZ: -16.16, maxZ: -15.04 },
    { id: 'bakery-bistro-se', minX: -16.82, maxX: -14.78, minZ: -16.76, maxZ: -15.64 },

    // Ô 7 Đồng hồ & Kính mắt (Redesigned Bright Boutique: X ∈ [13.0, 28.0], Z ∈ [-28.0, -13.0]):
    // Zero continuous walls; exact-fit colliders for tall cabinet backings, glass vitrines, sales bar, optical island, rotating tower & upper-body mirror!
    { id: 'watch-north-eyewear-cabinet', minX: 14.68, maxX: 26.32, minZ: -27.85, maxZ: -27.12 },
    { id: 'watch-east-crimson-cabinet', minX: 27.02, maxX: 27.78, minZ: -24.52, maxZ: -16.68 },
    { id: 'watch-vitrine-1', minX: 14.84, maxX: 17.36, minZ: -24.54, maxZ: -23.76 },
    { id: 'watch-vitrine-2', minX: 17.74, maxX: 20.26, minZ: -24.54, maxZ: -23.76 },
    { id: 'watch-vitrine-3', minX: 20.74, maxX: 23.26, minZ: -24.54, maxZ: -23.76 },
    { id: 'watch-vitrine-4', minX: 23.64, maxX: 26.16, minZ: -24.54, maxZ: -23.76 },
    { id: 'watch-sales-bar', minX: 15.10, maxX: 16.02, minZ: -19.95, maxZ: -16.45 },
    // Hollow C-shaped circular center island at [21.75, -18.2] (interior well & North rear exit passage OPEN!)
    { id: 'watch-optical-island-w', minX: 20.18, maxX: 20.82, minZ: -19.25, maxZ: -17.15 },
    { id: 'watch-optical-island-e', minX: 22.68, maxX: 23.32, minZ: -19.25, maxZ: -17.15 },
    { id: 'watch-optical-island-s', minX: 20.48, maxX: 23.02, minZ: -17.28, maxZ: -16.64 },
    { id: 'watch-rotating-tower', minX: 18.68, maxX: 19.72, minZ: -15.72, maxZ: -14.68 },
    { id: 'watch-mirror-pedestal', minX: 26.26, maxX: 26.82, minZ: -15.58, maxZ: -14.32 },

    // ── ROW 3: SOUTH INNER SHOPS (Ô 10 — CANIFA Flagship Boutique: X ∈ [-28.0, -13.0], Z ∈ [13.0, 28.0]) ──
    // Exact-fit West & South shaped cabinet backings + SW mirror alcove
    { id: 'wall-canifa-west', minX: -28.10, maxX: -27.72, minZ: 14.55, maxZ: 27.55 },
    { id: 'wall-canifa-south', minX: -24.45, maxX: -14.75, minZ: 27.72, maxZ: 28.10 },
    // NW & NE window mannequin platforms (exact footprint, leaving wide open gaps!)
    { id: 'canifa-window-nw', minX: -27.10, maxX: -24.75, minZ: 13.45, maxZ: 14.45 },
    { id: 'canifa-window-ne', minX: -16.25, maxX: -13.90, minZ: 13.45, maxZ: 14.45 },
    // Front-Center Family Mannequin Podium (warm oak platform)
    { id: 'canifa-family-podium', minX: -22.25, maxX: -18.75, minZ: 15.65, maxZ: 17.15 },
    // East Feature Mannequin Podium & West Wall Hanging Rails (ending at Z=23.95 to keep SW mirror lounge wide open!)
    { id: 'canifa-east-mannequin-podium', minX: -14.95, maxX: -13.65, minZ: 15.05, maxZ: 16.95 },
    { id: 'canifa-west-wall-rails', minX: -27.72, maxX: -26.88, minZ: 14.52, maxZ: 23.95 },
    // Center-West & Center-East 2-Tier Folding Tables + Steel Gondolas
    { id: 'canifa-table-west', minX: -24.25, maxX: -21.75, minZ: 19.75, maxZ: 21.25 },
    { id: 'canifa-table-east', minX: -19.25, maxX: -16.75, minZ: 19.75, maxZ: 21.25 },
    // Tight 4-Way Black-Steel Socks & Accessories Stand near checkout
    { id: 'canifa-socks-stand', minX: -15.72, maxX: -14.88, minZ: 22.48, maxZ: 23.32 },
    // Glossy White South-East Checkout Counter + Fitting Stool + Entrance Standees & EAS Pedestals
    { id: 'canifa-counter-south', minX: -20.55, maxX: -15.05, minZ: 25.35, maxZ: 26.45 },
    { id: 'canifa-fitting-stool', minX: -24.88, maxX: -24.32, minZ: 24.17, maxZ: 24.73 },
    { id: 'canifa-standee-nw', minX: -24.18, maxX: -23.52, minZ: 14.13, maxZ: 14.57 },
    { id: 'canifa-chalkboard-ne', minX: -17.45, maxX: -16.85, minZ: 14.20, maxZ: 14.70 },
    { id: 'canifa-eas-n1', minX: -23.18, maxX: -23.02, minZ: 13.36, maxZ: 13.74 },
    { id: 'canifa-eas-n2', minX: -21.43, maxX: -21.27, minZ: 13.36, maxZ: 13.74 },
    { id: 'canifa-eas-n3', minX: -19.73, maxX: -19.57, minZ: 13.36, maxZ: 13.74 },
    { id: 'canifa-eas-n4', minX: -17.98, maxX: -17.82, minZ: 13.36, maxZ: 13.74 },
    { id: 'canifa-eas-e1', minX: -13.74, maxX: -13.36, minZ: 19.12, maxZ: 19.28 },
    { id: 'canifa-eas-e2', minX: -13.74, maxX: -13.36, minZ: 21.72, maxZ: 21.88 },

    // ── ROW 4: SOUTH OUTER SHOPS (5.5m Clear South Walkway Z ∈ [48.5, 54.0]) ──
    // Ô 11 JR Beauty Salon (X ∈ [-46.5, -31.5], Z ∈ [33.5, 48.5], shifted by westColDx & southRowDz):
    // Exact-fit South spa, West reception/sofa, and East round-mirror backings + Front Welcome Planters!
    { id: 'wall-salon-south', minX: -45.65, maxX: -32.35, minZ: 48.25, maxZ: 48.62 },
    { id: 'wall-salon-west', minX: -46.62, maxX: -46.22, minZ: 34.15, maxZ: 41.25 },
    { id: 'wall-salon-east-n', minX: -31.78, maxX: -31.38, minZ: 34.95, maxZ: 39.85 },
    { id: 'beauty-planter-nw', minX: -46.22, maxX: -44.18, minZ: 33.42, maxZ: 33.88 },
    { id: 'beauty-planter-ne', minX: -33.82, maxX: -31.78, minZ: 33.42, maxZ: 33.88 },
    { id: 'beauty-round-mirror-console', minX: -32.22, maxX: -31.52, minZ: 37.05, maxZ: 39.35 },
    // Curved cream reception desk (NW corner)
    { id: 'beauty-reception-desk', minX: -44.65, maxX: -42.05, minZ: 35.65, maxZ: 36.75 },
    // Waiting sofa & coffee table (West wall)
    { id: 'beauty-waiting-sofa', minX: -46.2, maxX: -44.8, minZ: 38.2, maxZ: 40.8 },
    { id: 'beauty-waiting-table', minX: -44.72, maxX: -44.02, minZ: 39.12, maxZ: 39.88 },
    // Cutting & styling center vanity console only (swivel chairs approachable from North & South!)
    { id: 'beauty-cutting-island', minX: -42.85, maxX: -38.55, minZ: 40.42, maxZ: 41.18 },
    { id: 'beauty-styling-trolley', minX: -43.45, maxX: -43.05, minZ: 39.68, maxZ: 40.12 },
    // Drying & perming machines console (chairs at Z=41.80 approachable from South!)
    { id: 'beauty-perm-zone', minX: -37.05, maxX: -34.55, minZ: 40.35, maxZ: 41.15 },
    // Makeup vanity console along East wall (Z ∈ [40.5, 43.3], chairs approachable from West!)
    { id: 'beauty-makeup-vanity', minX: -32.25, maxX: -31.55, minZ: 40.55, maxZ: 43.25 },
    // Manicure marble tabletop (customer chairs at Z=36.28 approachable from South!)
    { id: 'beauty-manicure-table', minX: -39.08, maxX: -36.92, minZ: 35.22, maxZ: 35.96 },
    // Pedicure raised spa plinths (approachable cleanly from South!)
    { id: 'beauty-pedicure-chairs', minX: -35.65, maxX: -33.15, minZ: 34.45, maxZ: 35.42 },
    // Shampoo Room partition + reclining bed foot/basin area (approachable from North aisle Z=44.5!)
    { id: 'beauty-shampoo-partition', minX: -39.38, maxX: -39.12, minZ: 44.75, maxZ: 48.25 },
    { id: 'beauty-shampoo-beds', minX: -45.25, maxX: -39.95, minZ: 45.95, maxZ: 47.65 },
    // Facial Mask Spa 2 treatment beds (South-East)
    { id: 'beauty-facial-beds', minX: -37.5, maxX: -32.6, minZ: 45.2, maxZ: 47.9 },

    // ── TRANSFORMED EXISTING SHOPS COLLIDERS ──
    // Ô 3 — Highlands Coffee (1:1 world space: X ∈ [-46.5, -31.5], Z ∈ [-28.0, -13.0]):
    // Exact-fit North backbar & West banquette backings ONLY; wide open corners & South/East edges!
    { id: 'wall-highlands-north', minX: -44.95, maxX: -33.05, minZ: -28.12, maxZ: -27.72 },
    { id: 'wall-highlands-west', minX: -46.62, maxX: -46.22, minZ: -23.05, maxZ: -14.95 },
    { id: 'highlands-west-banquette', minX: -46.25, maxX: -45.55, minZ: -22.8, maxZ: -15.2 },
    { id: 'highlands-main-bar', minX: -44.25, maxX: -33.75, minZ: -25.32, maxZ: -24.22 },
    // Low perimeter greenery planters along South, rounded SE corner, and East open edges
    { id: 'highlands-planter-s1', minX: -45.55, maxX: -43.45, minZ: -13.38, maxZ: -12.92 },
    { id: 'highlands-planter-s2', minX: -40.75, maxX: -38.65, minZ: -13.38, maxZ: -12.92 },
    { id: 'highlands-planter-se', minX: -33.58, maxX: -32.22, minZ: -14.88, maxZ: -13.52 },
    { id: 'highlands-planter-e1', minX: -31.92, maxX: -31.46, minZ: -22.25, maxZ: -20.15 },
    { id: 'highlands-planter-e2', minX: -31.92, maxX: -31.46, minZ: -26.85, maxZ: -24.75 },
    // 7 generously spaced café tables + Center Cushioned Sofa Lounge Set (matched 1:1 with cafeState.ts!)
    { id: 'highlands-table-1', minX: -45.22, maxX: -44.46, minZ: -20.88, maxZ: -20.12 },
    { id: 'highlands-table-2', minX: -45.22, maxX: -44.46, minZ: -16.88, maxZ: -16.12 },
    { id: 'highlands-table-3', minX: -42.49, maxX: -41.71, minZ: -15.19, maxZ: -14.41 },
    { id: 'highlands-table-4', minX: -36.79, maxX: -36.01, minZ: -15.79, maxZ: -15.01 },
    { id: 'highlands-table-5', minX: -36.19, maxX: -35.41, minZ: -21.39, maxZ: -20.61 },
    { id: 'highlands-table-6', minX: -34.09, maxX: -33.31, minZ: -18.79, maxZ: -18.01 },
    { id: 'highlands-table-7', minX: -34.08, maxX: -33.32, minZ: -22.18, maxZ: -21.42 },
    // Center Cushioned Sofa Set (Twin 2-seater sofas + Carrara marble coffee table at local X = -39.5, Z = -18.6)
    { id: 'highlands-center-coffee-table', minX: -40.19, maxX: -38.81, minZ: -18.96, maxZ: -18.24 },
    { id: 'highlands-center-sofa-n', minX: -40.34, maxX: -38.66, minZ: -20.10, maxZ: -19.34 },
    { id: 'highlands-center-sofa-s', minX: -40.34, maxX: -38.66, minZ: -17.86, maxZ: -17.10 },
    // Individual Highlands Chairs (prevent walking through chairs while allowing sitting!)
    { id: 'highlands-chair-hl-table-1-b', minX: -44.26, maxX: -43.78, minZ: -20.74, maxZ: -20.26 },
    { id: 'highlands-chair-hl-table-2-b', minX: -44.26, maxX: -43.78, minZ: -16.74, maxZ: -16.26 },
    { id: 'highlands-chair-hl-table-3-a', minX: -43.16, maxX: -42.68, minZ: -15.04, maxZ: -14.56 },
    { id: 'highlands-chair-hl-table-3-b', minX: -41.52, maxX: -41.04, minZ: -15.04, maxZ: -14.56 },
    { id: 'highlands-chair-hl-table-4-a', minX: -37.22, maxX: -36.74, minZ: -15.06, maxZ: -14.58 },
    { id: 'highlands-chair-hl-table-4-b', minX: -36.06, maxX: -35.58, minZ: -16.22, maxZ: -15.74 },
    { id: 'highlands-chair-hl-table-5-a', minX: -36.86, maxX: -36.38, minZ: -21.24, maxZ: -20.76 },
    { id: 'highlands-chair-hl-table-5-b', minX: -35.22, maxX: -34.74, minZ: -21.24, maxZ: -20.76 },
    { id: 'highlands-chair-hl-table-6-a', minX: -33.94, maxX: -33.46, minZ: -19.46, maxZ: -18.98 },
    { id: 'highlands-chair-hl-table-6-b', minX: -33.94, maxX: -33.46, minZ: -17.82, maxZ: -17.34 },
    { id: 'highlands-chair-hl-table-7-a', minX: -33.94, maxX: -33.46, minZ: -22.86, maxZ: -22.38 },
    { id: 'highlands-chair-hl-table-7-b', minX: -33.94, maxX: -33.46, minZ: -21.22, maxZ: -20.74 },

    // Ô 9 — UNIQLO LifeWear: Full 3-tier wall shelving depths (leaving mirror bay x=-9.2 & South center doorway open!)
    transformLocalBox('uniqlo-west-backing', tu, -18.20, -5.40, -20.32, -20.08),
    transformLocalBox('uniqlo-west-shelves-l', tu, -18.20, -10.30, -20.22, -19.56),
    transformLocalBox('uniqlo-west-shelves-r', tu, -8.10, -5.40, -20.22, -19.56),
    transformLocalBox('uniqlo-south-backing-1', tu, -18.82, -18.06, -19.80, -13.95),
    transformLocalBox('uniqlo-south-backing-2', tu, -18.82, -18.06, -6.75, -0.90),
    transformLocalBox('uniqlo-island-center', tu, -10.80, -9.70, -7.10, -5.40),
    transformLocalBox('uniqlo-island-north', tu, -10.80, -9.70, -15.30, -13.60),
    transformLocalBox('uniqlo-front-glass-showcase', tu, -5.70, -5.02, -11.35, -8.35),
    transformLocalBox('uniqlo-front-glass-showcase-2', tu, -5.70, -5.02, -18.35, -15.35),

    // Ô 8 — Kim Dung Trang Sức & Đá Quý (X ∈ [31.5, 46.5], Z ∈ [-28.0, -13.0]): Exact-fit North tall cabinet backing only; open around West, East & South!
    { id: 'wall-jewelry-north', minX: 32.25, maxX: 45.75, minZ: -28.12, maxZ: -27.62 },
    { id: 'jewelry-l-counter', minX: 34.05, maxX: 43.95, minZ: -25.40, maxZ: -24.30 },
    { id: 'jewelry-urn-w', minX: 32.02, maxX: 32.68, minZ: -23.48, maxZ: -22.82 },
    { id: 'jewelry-urn-e', minX: 45.32, maxX: 45.98, minZ: -23.48, maxZ: -22.82 },
    // Hollow C-shaped circular center island at [39.0, -19.6] (interior well & North rear staff exit passage OPEN!)
    { id: 'jewelry-center-circular-w', minX: 37.34, maxX: 38.02, minZ: -20.75, maxZ: -18.45 },
    { id: 'jewelry-center-circular-e', minX: 39.98, maxX: 40.66, minZ: -20.75, maxZ: -18.45 },
    { id: 'jewelry-center-circular-s', minX: 37.65, maxX: 40.35, minZ: -18.60, maxZ: -17.94 },
    { id: 'watch-island-north', minX: 33.55, maxX: 34.65, minZ: -18.50, maxZ: -16.70 },
    { id: 'watch-island-mid-n', minX: 33.60, maxX: 34.60, minZ: -21.10, maxZ: -20.10 },
    { id: 'watch-island-mid-s', minX: 43.25, maxX: 44.35, minZ: -20.80, maxZ: -18.40 },
    { id: 'jewelry-vip-lounge', minX: 42.55, maxX: 44.75, minZ: -17.05, maxZ: -15.25 },
    { id: 'jewelry-entrance-easel', minX: 32.42, maxX: 33.08, minZ: -14.98, maxZ: -14.32 },
    // Upper-body vanity mirror pedestal inside Ô 8 Kim Dung Jewelry (local X=35.8 -> shifted +6.5 = world 42.3)
    { id: 'jewelry-mirror-pedestal', minX: 35.52, maxX: 36.08, minZ: -15.84, maxZ: -14.56 },

    // Ô 12 — Giày dép & Túi xách (1:1 World Space: X ∈ [-28.0, -13.0], Z ∈ [33.5, 48.5]):
    // 100% OPEN on all 4 sides (both partition walls removed!) — walkable everywhere around shelves, bar & mannequins!
    // 8 Open-Through Rounded-Arch White Wood Shelves (exact footprints!)
    { id: 'shoe-arch-1', minX: -26.26, maxX: -24.54, minZ: 35.98, maxZ: 36.42 },
    { id: 'shoe-arch-2', minX: -22.84, maxX: -21.56, minZ: 36.70, maxZ: 37.10 },
    { id: 'shoe-arch-3', minX: -19.42, maxX: -17.38, minZ: 36.18, maxZ: 36.62 },
    { id: 'shoe-arch-4', minX: -15.60, maxX: -15.20, minZ: 37.87, maxZ: 39.33 },
    { id: 'shoe-arch-5', minX: -23.21, maxX: -22.79, minZ: 39.26, maxZ: 41.14 },
    { id: 'shoe-arch-6', minX: -26.28, maxX: -24.12, minZ: 46.18, maxZ: 46.62 },
    { id: 'shoe-arch-7', minX: -21.58, maxX: -20.02, minZ: 46.50, maxZ: 46.90 },
    { id: 'shoe-arch-8', minX: -16.52, maxX: -14.68, minZ: 46.09, maxZ: 46.51 },
    // 4 Female Fashion Mannequin Pedestals (dressed with handbag, heels & hat; mannequin-3 placed East-center far from mirror!)
    { id: 'vascara-mannequin-1', minX: -27.02, maxX: -26.08, minZ: 38.73, maxZ: 39.67 },
    { id: 'vascara-mannequin-2', minX: -14.82, maxX: -13.88, minZ: 34.68, maxZ: 35.62 },
    { id: 'vascara-mannequin-3', minX: -17.67, maxX: -16.73, minZ: 38.73, maxZ: 39.67 },
    { id: 'vascara-mannequin-4', minX: -14.82, maxX: -13.88, minZ: 42.43, maxZ: 43.37 },
    // Sculpted Fluted White-Wood & Gold Sales Bar Counter
    { id: 'vascara-pos-counter', minX: -20.08, maxX: -16.72, minZ: 41.86, maxZ: 42.74 },
    // Freestanding boutique mirror pedestal collider (exact world coords — not shifted!)
    { id: 'shoes-mirror-pedestal', minX: -26.86, maxX: -26.24, minZ: 47.62, maxZ: 49.08 },
    // 2 Plush Round Boucle Try-On Ottomans (mirror ottoman tucked cleanly North of mirror stand lane)
    { id: 'shoes-ottoman-mirror', minX: -25.85, maxX: -24.95, minZ: 41.45, maxZ: 42.35 },
    { id: 'shoes-ottoman-center', minX: -20.26, maxX: -19.34, minZ: 39.14, maxZ: 40.06 },

    // Ô 13, 14 — Siêu thị WinMart: Wide OPEN West & North concourses + exact-fit cooler backings only (no continuous 35m perimeter walls!)
    // 3 Low Open Shelves along WinMart's open North concourse side (local lx = +13.75)
    transformLocalBox('winmart-north-low-shelf-1', tw, 13.38, 14.12, 12.58, 17.02),
    transformLocalBox('winmart-north-low-shelf-2', tw, 13.38, 14.12, 26.28, 30.52),
    transformLocalBox('winmart-north-low-shelf-3', tw, 13.38, 14.12, 31.68, 35.92),
    // South & East wall coolers/shelves inside WinMart (cover curved MEATDeli + wall showcases cleanly)
    transformLocalBox('winmart-south-wall-coolers', tw, -14.25, -13.05, 13.0, 36.8),
    transformLocalBox('winmart-east-wall-coolers', tw, -13.6, 13.2, 37.35, 39.2),
    // Open concourse frontage (lz ≈ 10.2..11.8) is kept 100% clear of tall cabinets!
    transformLocalBox('winmart-cart-bay', tw, 4.35, 6.45, 10.55, 11.55),
    transformLocalBox('winmart-checkout-1', tw, -4.02, -2.88, 12.02, 14.10),
    transformLocalBox('winmart-checkout-2', tw, -0.57, 0.57, 12.02, 14.10),
    transformLocalBox('winmart-checkout-3', tw, 2.88, 4.02, 12.02, 14.10),
    // Tightened exact floor stall colliders matching visual shelves & islands 1:1
    transformLocalBox('winmart-produce-1', tw, -9.35, -7.85, 15.95, 19.25),
    transformLocalBox('winmart-produce-2', tw, -9.35, -7.85, 20.75, 24.05),
    transformLocalBox('winmart-promo-island', tw, -1.05, 1.25, 17.10, 18.80),
    transformLocalBox('winmart-tropical-fruit', tw, 7.70, 9.30, 16.25, 19.45),
    transformLocalBox('winmart-sanaky-west-1', tw, -9.32, -7.88, 26.40, 28.50),
    transformLocalBox('winmart-sanaky-west-2', tw, -9.32, -7.88, 29.50, 31.60),
    transformLocalBox('winmart-sanaky-west-3', tw, -9.32, -7.88, 32.60, 34.70),
    transformLocalBox('winmart-gondola-a1', tw, -3.92, -2.88, 22.26, 26.54),
    transformLocalBox('winmart-gondola-a2', tw, 0.08, 1.12, 22.26, 26.54),
    transformLocalBox('winmart-gondola-a3', tw, 4.08, 5.12, 22.26, 26.54),
    transformLocalBox('winmart-gondola-a4', tw, 8.28, 9.32, 22.26, 26.54),
    transformLocalBox('winmart-gondola-b1', tw, -3.92, -2.88, 29.46, 33.74),
    transformLocalBox('winmart-gondola-b2', tw, 0.08, 1.12, 29.46, 33.74),
    transformLocalBox('winmart-gondola-b3', tw, 4.08, 5.12, 29.46, 33.74),
    transformLocalBox('winmart-gondola-b4', tw, 8.28, 9.32, 29.46, 33.74)
  ];

  // Add tight UNIQLO checkout counter collision box (removed legacy phantom shelf-clothing-0..3 boxes that blocked open aisles!)
  const uniqloShop = SHOPS_LAYOUT.find((s) => s.id === 'clothing');
  if (uniqloShop) {
    const [cx, , cz] = uniqloShop.counterPosition;
    boxes.push({
      id: 'counter-clothing',
      minX: cx - 0.78,
      maxX: cx + 0.78,
      minZ: cz - 0.78,
      maxZ: cz + 0.78
    });
  }

  // Apply exact architectural expansion shifts (10m inter-shop corridors & 10m outer walkways)
  const shiftIds = (prefixList: string[], dx: number, dz: number) => {
    for (const b of boxes) {
      if (prefixList.some((p) => b.id.startsWith(p))) {
        b.minX += dx;
        b.maxX += dx;
        b.minZ += dz;
        b.maxZ += dz;
      }
    }
  };
  shiftIds(['atrium-massage-chair-', 'atm-cash-corner'], SHOP_SHIFT.westWallDx, 0);
  shiftIds(['wall-bbq-', 'bbq-', 'wall-wc-', 'wc-'], 0, SHOP_SHIFT.northRowDz);
  shiftIds(['wall-salon-', 'beauty-'], SHOP_SHIFT.westColDx, SHOP_SHIFT.southRowDz);
  shiftIds(['wall-highlands-', 'highlands-'], SHOP_SHIFT.westColDx, 0);
  shiftIds(['wall-uniqlo-'], SHOP_SHIFT.westColDx, 0);
  shiftIds(['wall-jewelry-', 'jewelry-', 'watch-island-'], SHOP_SHIFT.eastColDx, 0);
  shiftIds(['wall-vascara-', 'shoe-arch-', 'vascara-', 'shoes-ottoman-'], 0, SHOP_SHIFT.southRowDz);

  return boxes;
}

export const COLLISION_BOXES: AABB[] = buildCollisionBoxes();

/**
 * Resolves circular actor collision against mall outer walls, static architectural fixtures,
 * and the 6 rotated fountain benches (exact OBB collision).
 */
export function resolveObstacleCollision(
  targetX: number,
  targetZ: number,
  radius = 0.30,
  skipBoxId?: string | null
): [number, number] {
  let x = Math.max(MALL_BOUNDS.minX + radius, Math.min(MALL_BOUNDS.maxX - radius, targetX));
  let z = Math.max(MALL_BOUNDS.minZ + radius, Math.min(MALL_BOUNDS.maxZ - radius, targetZ));

  const elevatorDoorOpenFloor1 =
    liveElevatorState.currentFloor === 1 &&
    (liveElevatorState.doorOpen > 0.20 ||
      liveElevatorState.phase === 'doors_opening' ||
      liveElevatorState.phase === 'doors_open');

  for (let pass = 0; pass < 2; pass++) {
    for (const box of COLLISION_BOXES) {
      if (box.id === 'central-fountain-basin') continue;
      if (skipBoxId && box.id === skipBoxId) continue;
      if (
        elevatorDoorOpenFloor1 &&
        (box.id === 'wall-glass-elevator-cabina-door' ||
          box.id === 'wall-glass-elevator-cabina-west-door')
      ) {
        continue;
      }

      const closestX = Math.max(box.minX, Math.min(x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          x += (dx / dist) * overlap;
          z += (dz / dist) * overlap;
        } else {
          const penLeft = Math.abs(x - box.minX);
          const penRight = Math.abs(x - box.maxX);
          const penTop = Math.abs(z - box.minZ);
          const penBottom = Math.abs(z - box.maxZ);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) x = box.minX - radius;
          else if (minPen === penRight) x = box.maxX + radius;
          else if (minPen === penTop) z = box.minZ - radius;
          else z = box.maxZ + radius;
        }
      }
    }

    // Exact circular Central Fountain marble rim collision (radius 4.48m at (0, 0)) — zero invisible square corners!
    if (skipBoxId !== 'central-fountain-basin') {
      const fDist = Math.hypot(x, z);
      const fMin = 4.48 + radius;
      if (fDist < fMin) {
        if (fDist > 1e-5) {
          x = (x / fDist) * fMin;
          z = (z / fDist) * fMin;
        } else {
          z = fMin;
        }
      }
    }

    // Exact Oriented Bounding Box (OBB) collision for all 6 circularly-arranged Fountain Benches
    for (let i = 0; i < FOUNTAIN_BENCHES.length; i++) {
      const b = FOUNTAIN_BENCHES[i];
      if (skipBoxId && skipBoxId === b.id) continue;
      const relX = x - b.x;
      const relZ = z - b.z;
      const cosR = Math.cos(b.rotY);
      const sinR = Math.sin(b.rotY);
      // Transform into bench local frame (local X along bench length, local Z along bench depth)
      const lx = relX * cosR - relZ * sinR;
      const lz = relX * sinR + relZ * cosR;
      const halfL = 1.28;
      const halfD = 0.42;
      const clx = Math.max(-halfL, Math.min(lx, halfL));
      const clz = Math.max(-halfD, Math.min(lz, halfD));
      const dlx = lx - clx;
      const dlz = lz - clz;
      const dSq = dlx * dlx + dlz * dlz;
      if (dSq < radius * radius) {
        let pushLX = 0;
        let pushLZ = 0;
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const ov = radius - d;
          pushLX = (dlx / d) * ov;
          pushLZ = (dlz / d) * ov;
        } else {
          const penX = halfL - Math.abs(lx);
          const penZ = halfD - Math.abs(lz);
          if (penX < penZ) {
            pushLX = (lx >= 0 ? 1 : -1) * (penX + radius);
          } else {
            pushLZ = (lz >= 0 ? 1 : -1) * (penZ + radius);
          }
        }
        // Rotate local push back to world XZ
        x += pushLX * cosR + pushLZ * sinR;
        z += -pushLX * sinR + pushLZ * cosR;
      }
    }

    // Exact Oriented Bounding Box (OBB) collision for the 4 angled 45° Sport Pavilion Poster Pylons (center 0, -45.5, R = 6.95m)
    const SPORT_PYLON_R = 6.95;
    for (let pi = 0; pi < 4; pi++) {
      const ang = (pi * 0.5 + 0.25) * Math.PI;
      const px = Math.cos(ang) * SPORT_PYLON_R;
      const pz = -45.5 + Math.sin(ang) * SPORT_PYLON_R;
      const rotY = Math.atan2(px, pz + 45.5);
      const relX = x - px;
      const relZ = z - pz;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const lx = relX * cosR - relZ * sinR;
      const lz = relX * sinR + relZ * cosR;
      const halfL = 0.88;
      const halfD = 0.16;
      const clx = Math.max(-halfL, Math.min(lx, halfL));
      const clz = Math.max(-halfD, Math.min(lz, halfD));
      const dlx = lx - clx;
      const dlz = lz - clz;
      const dSq = dlx * dlx + dlz * dlz;
      if (dSq < radius * radius) {
        let pushLX = 0;
        let pushLZ = 0;
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const ov = radius - d;
          pushLX = (dlx / d) * ov;
          pushLZ = (dlz / d) * ov;
        } else {
          const penX = halfL - Math.abs(lx);
          const penZ = halfD - Math.abs(lz);
          if (penX < penZ) {
            pushLX = (lx >= 0 ? 1 : -1) * (penX + radius);
          } else {
            pushLZ = (lz >= 0 ? 1 : -1) * (penZ + radius);
          }
        }
        x += pushLX * cosR + pushLZ * sinR;
        z += -pushLX * sinR + pushLZ * cosR;
      }
    }
  }

  return [x, z];
}

/**
 * Resolves main character collision against mall walls, all store/atrium fixtures,
 * dynamic props (34 corridor potted plants, totems, bollards, knocked fixtures),
 * parked vehicles (Tucson SUV & 5 VinFast scooters), AND every live standing/walking NPC.
 */
export function resolvePlayerCollision(
  targetX: number,
  targetZ: number,
  radius = 0.36,
  skipBoxId?: string | null
): [number, number] {
  let [x, z] = resolveObstacleCollision(targetX, targetZ, radius, skipBoxId);

  for (let pass = 0; pass < 2; pass++) {
    for (let ci = 0; ci < EXTRA_PLAYER_COLLIDERS.length; ci++) {
      [x, z] = EXTRA_PLAYER_COLLIDERS[ci](x, z, radius, skipBoxId);
    }
    if (
      !liveNpcSuppressionState.inCar &&
      !liveNpcSuppressionState.isMirrorMode &&
      !liveNpcSuppressionState.isSportMirrorMode
    ) {
      for (const npc of LIVE_NPC_COLLIDERS.values()) {
        const dx = x - npc.x;
        const dz = z - npc.z;
        const minDist = radius + npc.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = minDist - dist;
            x += (dx / dist) * push;
            z += (dz / dist) * push;
          } else {
            x += minDist;
          }
        }
      }
    }
    [x, z] = resolveObstacleCollision(x, z, radius, skipBoxId);
  }

  return [x, z];
}

/**
 * Exact 2D Liang–Barsky / slab intersection test between segment (ax, az) -> (bx, bz) and an AABB.
 * Zero allocations — safe to call inside useFrame proximity checks.
 */
export function segmentIntersectsAABB(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  box: AABB,
  pad = 0
): boolean {
  const minX = box.minX - pad;
  const maxX = box.maxX + pad;
  const minZ = box.minZ - pad;
  const maxZ = box.maxZ + pad;

  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-7) {
    if (ax < minX || ax > maxX) return false;
  } else {
    const invDx = 1 / dx;
    let t1 = (minX - ax) * invDx;
    let t2 = (maxX - ax) * invDx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-7) {
    if (az < minZ || az > maxZ) return false;
  } else {
    const invDz = 1 / dz;
    let t1 = (minZ - az) * invDz;
    let t2 = (maxZ - az) * invDz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }

  return tMax >= 0 && tMin <= 1;
}

/**
 * Returns true ONLY when the straight reach line from player (px, pz) to target (tx, tz)
 * has ZERO walls, booth partitions, sliding screens, planters, counters, or blocking furniture in between.
 * Colliders listed in allowBoxIds (such as the target table or seat itself) are ignored.
 */
export function hasUnobstructedReach(
  px: number,
  pz: number,
  tx: number,
  tz: number,
  allowBoxIds?: ReadonlyArray<string>
): boolean {
  const segMinX = Math.min(px, tx) - 0.05;
  const segMaxX = Math.max(px, tx) + 0.05;
  const segMinZ = Math.min(pz, tz) - 0.05;
  const segMaxZ = Math.max(pz, tz) + 0.05;

  for (let i = 0; i < COLLISION_BOXES.length; i++) {
    const box = COLLISION_BOXES[i];
    if (box.maxX < segMinX || box.minX > segMaxX || box.maxZ < segMinZ || box.minZ > segMaxZ) {
      continue;
    }
    if (allowBoxIds && allowBoxIds.length > 0) {
      let allowed = false;
      for (let j = 0; j < allowBoxIds.length; j++) {
        if (box.id === allowBoxIds[j]) {
          allowed = true;
          break;
        }
      }
      if (allowed) continue;
    }
    if (segmentIntersectsAABB(px, pz, tx, tz, box, 0.015)) {
      return false;
    }
  }
  return true;
}

export function detectShopAtPosition(x: number, z: number): ShopId | null {
  // Ô 7 Watch & Eyewear Boutique shares the 'sports' luxury catalog
  if (x >= 13.0 && x <= 28.0 && z >= -28.0 && z <= -13.0) {
    return 'sports';
  }
  for (const shop of SHOPS_LAYOUT) {
    const { minX, maxX, minZ, maxZ } = shop.bounds;
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
      return shop.id;
    }
  }
  return null;
}

/**
 * Verifies that the player stands STRICTLY inside the target shop's footprint AND
 * within comfortable reach (<= 4.2m) of a shelf, rack, showcase, display island, or counter
 * inside that shop before allowing any menu or purchase UI to open.
 */
export function isPlayerInsideShopAndNearShelf(shopId: ShopId, x: number, z: number): boolean {
  let activeBounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null = null;
  if (shopId === 'sports') {
    const kimDung = getShopConfig('sports').bounds;
    if (x >= kimDung.minX && x <= kimDung.maxX && z >= kimDung.minZ && z <= kimDung.maxZ) {
      activeBounds = kimDung;
    } else if (x >= 13.0 && x <= 28.0 && z >= -28.0 && z <= -13.0) {
      // Ô 7 Watch & Eyewear Boutique shares the 'sports' luxury catalog
      activeBounds = { minX: 13.0, maxX: 28.0, minZ: -28.0, maxZ: -13.0 };
    }
  } else {
    const b = getShopConfig(shopId).bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      activeBounds = b;
    }
  }
  if (!activeBounds) return false;

  const MAX_SHELF_DIST = 4.2;
  const maxDistSq = MAX_SHELF_DIST * MAX_SHELF_DIST;

  // Check distance to any non-wall interior shelf/rack/showcase/counter collider inside this shop
  for (let i = 0; i < COLLISION_BOXES.length; i++) {
    const box = COLLISION_BOXES[i];
    if (box.id.startsWith('wall-')) continue;
    const cx = (box.minX + box.maxX) * 0.5;
    const cz = (box.minZ + box.maxZ) * 0.5;
    if (
      cx < activeBounds.minX - 0.5 ||
      cx > activeBounds.maxX + 0.5 ||
      cz < activeBounds.minZ - 0.5 ||
      cz > activeBounds.maxZ + 0.5
    ) {
      continue;
    }
    const clampedX = Math.max(box.minX, Math.min(x, box.maxX));
    const clampedZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    const dx = x - clampedX;
    const dz = z - clampedZ;
    if (dx * dx + dz * dz <= maxDistSq) {
      return true;
    }
  }

  // Fallback check against the shop's registered counter & explicit shelf anchors
  const cfg = getShopConfig(shopId);
  const cdx = x - cfg.counterPosition[0];
  const cdz = z - cfg.counterPosition[2];
  if (cdx * cdx + cdz * cdz <= maxDistSq) return true;
  for (let i = 0; i < cfg.shelfPositions.length; i++) {
    const s = cfg.shelfPositions[i];
    const sdx = x - s[0];
    const sdz = z - s[2];
    if (sdx * sdx + sdz * sdz <= maxDistSq) return true;
  }

  return false;
}

export function getShopConfig(shopId: ShopId): ShopZoneConfig {
  const found = SHOPS_LAYOUT.find((s) => s.id === shopId);
  return found ?? SHOPS_LAYOUT[0];
}
