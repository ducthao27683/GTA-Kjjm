import type { ShopId } from '../types/catalog';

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

export const ATRIUM_SHIFT_X = 15.2;
export const ATRIUM_SHIFT_Z = 10.2;

export const MALL_BOUNDS = {
  minX: -18.7 - ATRIUM_SHIFT_X, // -33.9
  maxX: 18.7 + ATRIUM_SHIFT_X, // +33.9
  minZ: -10.1 - ATRIUM_SHIFT_Z, // -20.3 (North Main Glass Entrance!)
  maxZ: 38.5 + ATRIUM_SHIFT_Z // +48.7 (WinMart Deep South Wall)
};

export const SHOPS_LAYOUT: ShopZoneConfig[] = [
  {
    id: 'clothing',
    label: 'UNIQLO',
    subtitle: 'UNIQLO LIFEWEAR',
    accentColor: '#ED1D24',
    floorColor: '#101f3a',
    wallColor: '#121317',
    side: 'west',
    bounds: {
      minX: -18.7 - ATRIUM_SHIFT_X,
      maxX: -5.2 - ATRIUM_SHIFT_X,
      minZ: -20.2,
      maxZ: -0.5
    },
    signPosition: [-5.12 - ATRIUM_SHIFT_X, 3.65, -10.35],
    signRotationY: Math.PI / 2,
    shelfPositions: [
      [-15.8 - ATRIUM_SHIFT_X, 0, -14.4],
      [-15.8 - ATRIUM_SHIFT_X, 0, -10.4],
      [-15.8 - ATRIUM_SHIFT_X, 0, -6.4],
      [-12.2 - ATRIUM_SHIFT_X, 0, -17.0]
    ],
    mirrorPosition: [-9.2 - ATRIUM_SHIFT_X, 0, -20.08],
    mirrorRotationY: 0,
    mirrorStandPosition: [-9.2 - ATRIUM_SHIFT_X, 0, -18.2],
    mirrorStandFacingY: Math.PI,
    counterPosition: [-9.2 - ATRIUM_SHIFT_X, 0, -2.05],
    counterRotationY: Math.PI
  },
  {
    id: 'sports',
    label: 'TRANG SỨC & ĐỒNG HỒ',
    subtitle: 'KIM TUẤN MINH · ROSE GOLD JEWELRY',
    accentColor: '#c99b3b',
    floorColor: '#f2ece1',
    wallColor: '#f5efe6',
    side: 'west',
    bounds: {
      minX: -18.7 - ATRIUM_SHIFT_X,
      maxX: -5.2 - ATRIUM_SHIFT_X,
      minZ: 0.5,
      maxZ: 20.2
    },
    signPosition: [-5.12 - ATRIUM_SHIFT_X, 3.65, 10.35],
    signRotationY: Math.PI / 2,
    shelfPositions: [],
    mirrorPosition: [-9.2 - ATRIUM_SHIFT_X, 0, 19.95],
    mirrorRotationY: Math.PI,
    mirrorStandPosition: [-9.2 - ATRIUM_SHIFT_X, 0, 18.15],
    mirrorStandFacingY: 0,
    counterPosition: [-13.8 - ATRIUM_SHIFT_X, 0, 5.2],
    counterRotationY: Math.PI / 2
  },
  {
    id: 'accessories',
    label: 'HIGHLANDS COFFEE',
    subtitle: 'PHIN COFFEE & ESPRESSO BAR',
    accentColor: '#b22830',
    floorColor: '#c89f72',
    wallColor: '#f5ebe0',
    side: 'east',
    bounds: {
      minX: 5.2 + ATRIUM_SHIFT_X,
      maxX: 18.7 + ATRIUM_SHIFT_X,
      minZ: -20.2,
      maxZ: -0.5
    },
    signPosition: [5.12 + ATRIUM_SHIFT_X, 3.65, -10.35],
    signRotationY: -Math.PI / 2,
    shelfPositions: [],
    mirrorPosition: [999, 0, -999],
    mirrorRotationY: 0,
    mirrorStandPosition: [999, 0, -999],
    mirrorStandFacingY: Math.PI,
    counterPosition: [16.0 + ATRIUM_SHIFT_X, 0, -10.35],
    counterRotationY: -Math.PI / 2
  },
  {
    id: 'shoes',
    label: 'vascara',
    subtitle: 'HANDBAGS & FOOTWEAR',
    accentColor: '#d91f26',
    floorColor: '#f6f5f0',
    wallColor: '#f9f9f7',
    side: 'east',
    bounds: {
      minX: 5.2 + ATRIUM_SHIFT_X,
      maxX: 18.7 + ATRIUM_SHIFT_X,
      minZ: 0.5,
      maxZ: 20.2
    },
    signPosition: [5.12 + ATRIUM_SHIFT_X, 3.65, 10.35],
    signRotationY: -Math.PI / 2,
    shelfPositions: [],
    mirrorPosition: [9.2 + ATRIUM_SHIFT_X, 0, 19.95],
    mirrorRotationY: Math.PI,
    mirrorStandPosition: [9.2 + ATRIUM_SHIFT_X, 0, 18.15],
    mirrorStandFacingY: 0,
    counterPosition: [7.4 + ATRIUM_SHIFT_X, 0, 2.2],
    counterRotationY: 0
  }
];

function shiftBox(b: AABB, dx: number, dz: number): AABB {
  return {
    id: b.id,
    minX: b.minX + dx,
    maxX: b.maxX + dx,
    minZ: b.minZ + dz,
    maxZ: b.maxZ + dz
  };
}

function buildCollisionBoxes(): AABB[] {
  const sx = ATRIUM_SHIFT_X;
  const sz = ATRIUM_SHIFT_Z;

  const boxes: AABB[] = [
    // Central Atrium Luxury Hyundai Tucson Showcase architectural backdrop wall (car itself uses dynamic OBB collision!)
    { id: 'tucson-backdrop', minX: -3.45, maxX: 3.45, minZ: -4.25, maxZ: -3.55 },

    // Ornamental dark-stone potted plants aligned strictly at expanded 8x atrium corners & 1m central divider piers
    { id: 'atrium-plant-1', minX: -19.58, maxX: -18.94, minZ: -20.22, maxZ: -19.58 },
    { id: 'atrium-plant-2', minX: 18.94, maxX: 19.58, minZ: -20.22, maxZ: -19.58 },
    { id: 'atrium-plant-3', minX: -19.94, maxX: -19.30, minZ: -0.32, maxZ: 0.32 },
    { id: 'atrium-plant-4', minX: 19.30, maxX: 19.94, minZ: -0.32, maxZ: 0.32 },
    { id: 'atrium-plant-5', minX: -20.00, maxX: -19.36, minZ: 19.52, maxZ: 20.16 },
    { id: 'atrium-plant-6', minX: 19.36, maxX: 20.00, minZ: 19.52, maxZ: 20.16 },

    // 5 Massage Chairs relocated to Left side of Main Entrance (North-West Atrium Wall)
    { id: 'atrium-massage-chair-1', minX: -15.72, maxX: -14.68, minZ: -19.62, maxZ: -18.42 },
    { id: 'atrium-massage-chair-2', minX: -13.62, maxX: -12.58, minZ: -19.62, maxZ: -18.42 },
    { id: 'atrium-massage-chair-3', minX: -11.52, maxX: -10.48, minZ: -19.62, maxZ: -18.42 },
    { id: 'atrium-massage-chair-4', minX: -9.42, maxX: -8.38, minZ: -19.62, maxZ: -18.42 },
    { id: 'atrium-massage-chair-5', minX: -7.32, maxX: -6.28, minZ: -19.62, maxZ: -18.42 },

    // ATM Cash Corner bank installation on Right side of Main Entrance (North-East Atrium Wall)
    { id: 'atm-cash-corner', minX: 6.12, maxX: 16.68, minZ: -20.30, maxZ: -19.12 },

    // Dividing partition walls between North & South shops, terminated by exact 1.0m wide column piers at X = ±20.4
    shiftBox({ id: 'wall-west-divider', minX: -19.0, maxX: -5.55, minZ: -0.48, maxZ: 0.48 }, -sx, 0),
    shiftBox({ id: 'wall-east-divider', minX: 5.55, maxX: 19.0, minZ: -0.48, maxZ: 0.48 }, sx, 0),
    shiftBox({ id: 'pier-west-divider', minX: -5.58, maxX: -4.82, minZ: -0.50, maxZ: 0.50 }, -sx, 0),
    shiftBox({ id: 'pier-east-divider', minX: 4.82, maxX: 5.58, minZ: -0.50, maxZ: 0.50 }, sx, 0),

    // Split South Mall Partition Wall flanking the wide 9.6 m WinMart Grand Portal at Z = +20.4
    { id: 'wall-south-west-wing', minX: -34.2, maxX: -4.80, minZ: 9.98 + sz, maxZ: 10.38 + sz },
    { id: 'wall-south-east-wing', minX: 4.80, maxX: 34.2, minZ: 9.98 + sz, maxZ: 10.38 + sz },

    // WinMart West & East outer structural walls (Z = 20.4..49.0)
    { id: 'wall-winmart-west', minX: -34.2, maxX: -14.22, minZ: 10.2 + sz, maxZ: 38.8 + sz },
    { id: 'wall-winmart-east', minX: 14.22, maxX: 34.2, minZ: 10.2 + sz, maxZ: 38.8 + sz },

    // UNIQLO Flagship Interior Centerpieces & Front Glass Mannequin Showcases (shifted West by -sx)
    shiftBox({ id: 'uniqlo-island-center', minX: -10.85, maxX: -9.65, minZ: -7.15, maxZ: -5.35 }, -sx, 0),
    shiftBox({ id: 'uniqlo-island-north', minX: -10.85, maxX: -9.65, minZ: -15.35, maxZ: -13.55 }, -sx, 0),
    shiftBox({ id: 'uniqlo-front-glass-showcase', minX: -5.75, maxX: -4.55, minZ: -11.42, maxZ: -8.28 }, -sx, 0),
    shiftBox({ id: 'uniqlo-front-glass-showcase-2', minX: -5.75, maxX: -4.55, minZ: -18.42, maxZ: -15.28 }, -sx, 0),

    // Highlands Coffee Expanded Storefront Planters, Espresso Bar, Banquette & Tables (shifted East by +sx)
    shiftBox({ id: 'highlands-planter-1', minX: 4.92, maxX: 5.48, minZ: -18.38, maxZ: -16.88 }, sx, 0),
    shiftBox({ id: 'highlands-planter-2', minX: 4.92, maxX: 5.48, minZ: -14.82, maxZ: -13.32 }, sx, 0),
    shiftBox({ id: 'highlands-planter-3', minX: 4.92, maxX: 5.48, minZ: -11.28, maxZ: -9.78 }, sx, 0),
    shiftBox({ id: 'highlands-planter-4', minX: 4.92, maxX: 5.48, minZ: -7.72, maxZ: -6.22 }, sx, 0),
    shiftBox({ id: 'highlands-planter-5', minX: 4.92, maxX: 5.48, minZ: -4.18, maxZ: -2.68 }, sx, 0),
    shiftBox({ id: 'highlands-espresso-bar', minX: 15.65, maxX: 18.55, minZ: -15.6, maxZ: -5.1 }, sx, 0),
    shiftBox({ id: 'highlands-banquette', minX: 6.45, maxX: 13.85, minZ: -20.1, maxZ: -19.25 }, sx, 0),
    shiftBox({ id: 'highlands-table-1', minX: 7.10, maxX: 8.20, minZ: -17.55, maxZ: -16.05 }, sx, 0),
    shiftBox({ id: 'highlands-table-2', minX: 7.10, maxX: 8.20, minZ: -13.15, maxZ: -11.65 }, sx, 0),
    shiftBox({ id: 'highlands-table-3', minX: 7.10, maxX: 8.20, minZ: -8.75, maxZ: -7.25 }, sx, 0),
    shiftBox({ id: 'highlands-table-4', minX: 7.10, maxX: 8.20, minZ: -4.15, maxZ: -2.65 }, sx, 0),
    shiftBox({ id: 'highlands-table-5', minX: 11.40, maxX: 12.50, minZ: -16.25, maxZ: -14.75 }, sx, 0),
    shiftBox({ id: 'highlands-table-6', minX: 11.40, maxX: 12.50, minZ: -11.25, maxZ: -9.75 }, sx, 0),
    shiftBox({ id: 'highlands-table-7', minX: 11.40, maxX: 12.50, minZ: -6.25, maxZ: -4.75 }, sx, 0),

    // Vascara Expanded Handbag & Footwear Boutique ('shoes' SE Zone, shifted East by +sx)
    shiftBox({ id: 'vascara-central-podium', minX: 10.65, maxX: 12.45, minZ: 4.58, maxZ: 7.42 }, sx, 0),
    shiftBox({ id: 'vascara-central-podium-2', minX: 10.65, maxX: 12.45, minZ: 12.58, maxZ: 15.42 }, sx, 0),
    shiftBox({ id: 'vascara-bench-north', minX: 10.95, maxX: 12.15, minZ: 3.46, maxZ: 4.04 }, sx, 0),
    shiftBox({ id: 'vascara-bench-south', minX: 10.95, maxX: 12.15, minZ: 16.06, maxZ: 16.64 }, sx, 0),
    shiftBox({ id: 'vascara-nested-table', minX: 7.25, maxX: 8.40, minZ: 8.80, maxZ: 10.30 }, sx, 0),
    shiftBox({ id: 'vascara-pos-counter', minX: 6.55, maxX: 8.25, minZ: 1.78, maxZ: 2.58 }, sx, 0),

    // Luxury Jewelry, Watch & Eyewear Boutique ('sports' SW Zone, shifted West by -sx)
    shiftBox({ id: 'jewelry-l-counter', minX: -14.32, maxX: -13.38, minZ: 3.42, maxZ: 6.98 }, -sx, 0),
    shiftBox({ id: 'jewelry-l-counter-2', minX: -14.32, maxX: -13.38, minZ: 11.62, maxZ: 15.18 }, -sx, 0),
    shiftBox({ id: 'watch-island-north', minX: -9.88, maxX: -8.62, minZ: 3.62, maxZ: 4.48 }, -sx, 0),
    shiftBox({ id: 'watch-island-mid-n', minX: -9.88, maxX: -8.62, minZ: 7.62, maxZ: 8.48 }, -sx, 0),
    shiftBox({ id: 'watch-island-mid-s', minX: -9.88, maxX: -8.62, minZ: 11.62, maxZ: 12.48 }, -sx, 0),
    shiftBox({ id: 'watch-island-south', minX: -9.88, maxX: -8.62, minZ: 15.62, maxZ: 16.48 }, -sx, 0),
    shiftBox({ id: 'jewelry-eyewear-cabinet', minX: -16.80, maxX: -13.90, minZ: 19.32, maxZ: 20.05 }, -sx, 0),
    shiftBox({ id: 'jewelry-vip-lounge', minX: -7.55, maxX: -6.15, minZ: 16.55, maxZ: 18.15 }, -sx, 0),

    // WinMart Fixtures (all shifted South by +sz)
    shiftBox({ id: 'winmart-dump-1', minX: -9.65, maxX: -8.25, minZ: 10.90, maxZ: 11.86 }, 0, sz),
    shiftBox({ id: 'winmart-dump-2', minX: -7.55, maxX: -6.15, minZ: 10.90, maxZ: 11.86 }, 0, sz),
    shiftBox({ id: 'winmart-front-fruit', minX: 6.45, maxX: 10.75, minZ: 10.92, maxZ: 11.98 }, 0, sz),
    shiftBox({ id: 'winmart-checkout-1', minX: -4.06, maxX: -2.84, minZ: 11.95, maxZ: 14.16 }, 0, sz),
    shiftBox({ id: 'winmart-checkout-2', minX: -0.61, maxX: 0.61, minZ: 11.95, maxZ: 14.16 }, 0, sz),
    shiftBox({ id: 'winmart-checkout-3', minX: 2.84, maxX: 4.06, minZ: 11.95, maxZ: 14.16 }, 0, sz),

    shiftBox({ id: 'winmart-wall-west-shelves', minX: -14.30, maxX: -13.45, minZ: 12.90, maxZ: 21.85 }, 0, sz),
    shiftBox({ id: 'winmart-wall-west-chillers', minX: -14.30, maxX: -13.45, minZ: 22.90, maxZ: 36.85 }, 0, sz),
    shiftBox({ id: 'winmart-wall-east-shelves', minX: 13.45, maxX: 14.30, minZ: 12.90, maxZ: 36.85 }, 0, sz),
    shiftBox({ id: 'winmart-wall-south-back', minX: -13.30, maxX: 13.30, minZ: 37.75, maxZ: 38.70 }, 0, sz),

    shiftBox({ id: 'winmart-produce-1', minX: -9.55, maxX: -7.65, minZ: 15.80, maxZ: 19.40 }, 0, sz),
    shiftBox({ id: 'winmart-produce-2', minX: -9.55, maxX: -7.65, minZ: 20.60, maxZ: 24.20 }, 0, sz),
    shiftBox({ id: 'winmart-promo-wire-1', minX: -2.45, maxX: -0.75, minZ: 16.05, maxZ: 17.65 }, 0, sz),
    shiftBox({ id: 'winmart-promo-wire-2', minX: -2.45, maxX: -0.75, minZ: 18.25, maxZ: 19.85 }, 0, sz),
    shiftBox({ id: 'winmart-promo-wire-3', minX: 0.95, maxX: 2.65, minZ: 16.05, maxZ: 17.65 }, 0, sz),
    shiftBox({ id: 'winmart-promo-wire-4', minX: 0.95, maxX: 2.65, minZ: 18.25, maxZ: 19.85 }, 0, sz),
    shiftBox({ id: 'winmart-sanaky-east-1', minX: 7.75, maxX: 9.25, minZ: 15.85, maxZ: 18.05 }, 0, sz),
    shiftBox({ id: 'winmart-sanaky-east-2', minX: 7.75, maxX: 9.25, minZ: 18.45, maxZ: 20.65 }, 0, sz),
    shiftBox({ id: 'winmart-sanaky-west-1', minX: -9.35, maxX: -7.85, minZ: 26.35, maxZ: 28.55 }, 0, sz),
    shiftBox({ id: 'winmart-sanaky-west-2', minX: -9.35, maxX: -7.85, minZ: 29.45, maxZ: 31.65 }, 0, sz),
    shiftBox({ id: 'winmart-sanaky-west-3', minX: -9.35, maxX: -7.85, minZ: 32.55, maxZ: 34.75 }, 0, sz),

    shiftBox({ id: 'winmart-gondola-a1', minX: -3.95, maxX: -2.85, minZ: 22.20, maxZ: 26.60 }, 0, sz),
    shiftBox({ id: 'winmart-gondola-a2', minX: 0.05, maxX: 1.15, minZ: 22.20, maxZ: 26.60 }, 0, sz),
    shiftBox({ id: 'winmart-gondola-a3', minX: 4.05, maxX: 5.15, minZ: 22.20, maxZ: 26.60 }, 0, sz),
    shiftBox({ id: 'winmart-gondola-a4', minX: 8.25, maxX: 9.35, minZ: 22.20, maxZ: 26.60 }, 0, sz),
    shiftBox({ id: 'winmart-gondola-b1', minX: -3.95, maxX: -2.85, minZ: 29.40, maxZ: 33.80 }, 0, sz),
    shiftBox({ id: 'winmart-gondola-b2', minX: 0.05, maxX: 1.15, minZ: 29.40, maxZ: 33.80 }, 0, sz),
    shiftBox({ id: 'winmart-gondola-b3', minX: 4.05, maxX: 5.15, minZ: 29.40, maxZ: 33.80 }, 0, sz),
    shiftBox({ id: 'winmart-gondola-b4', minX: 8.25, maxX: 9.35, minZ: 29.40, maxZ: 33.80 }, 0, sz)
  ];

  // Add standard UNIQLO ('clothing') shelf & checkout counter collision boxes
  for (const shop of SHOPS_LAYOUT) {
    if (shop.id !== 'clothing') continue;
    shop.shelfPositions.forEach(([sxPos, , szPos], idx) => {
      boxes.push({
        id: `shelf-${shop.id}-${idx}`,
        minX: sxPos - 0.65,
        maxX: sxPos + 0.65,
        minZ: szPos - 0.65,
        maxZ: szPos + 0.65
      });
    });

    const [cx, , cz] = shop.counterPosition;
    boxes.push({
      id: `counter-${shop.id}`,
      minX: cx - 1.18,
      maxX: cx + 1.18,
      minZ: cz - 0.72,
      maxZ: cz + 0.72
    });
  }

  return boxes;
}

export const COLLISION_BOXES: AABB[] = buildCollisionBoxes();

/**
 * Resolves circular actor collision against mall outer walls and static architectural fixtures.
 */
export function resolveObstacleCollision(
  targetX: number,
  targetZ: number,
  radius = 0.30
): [number, number] {
  let x = Math.max(MALL_BOUNDS.minX + radius, Math.min(MALL_BOUNDS.maxX - radius, targetX));
  let z = Math.max(MALL_BOUNDS.minZ + radius, Math.min(MALL_BOUNDS.maxZ - radius, targetZ));

  for (let pass = 0; pass < 2; pass++) {
    for (const box of COLLISION_BOXES) {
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
  }

  return [x, z];
}

/**
 * Resolves main character collision against mall walls, all store/atrium fixtures,
 * AND every live standing/walking NPC so walking through people is impossible.
 */
export function resolvePlayerCollision(
  targetX: number,
  targetZ: number,
  radius = 0.36
): [number, number] {
  let [x, z] = resolveObstacleCollision(targetX, targetZ, radius);

  // Enforce solid circular body separation against all live NPCs (shoppers & staff)
  for (let pass = 0; pass < 2; pass++) {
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
    [x, z] = resolveObstacleCollision(x, z, radius);
  }

  return [x, z];
}

export function detectShopAtPosition(x: number, z: number): ShopId | null {
  for (const shop of SHOPS_LAYOUT) {
    const { minX, maxX, minZ, maxZ } = shop.bounds;
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
      return shop.id;
    }
  }
  return null;
}

export function getShopConfig(shopId: ShopId): ShopZoneConfig {
  const found = SHOPS_LAYOUT.find((s) => s.id === shopId);
  return found ?? SHOPS_LAYOUT[0];
}
