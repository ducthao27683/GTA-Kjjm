import type { BakeryCategoryId, BakeryMenuItem } from './bakeryShopData';

export interface BakeryTableSpec {
  id: string;
  label: string;
  worldX: number;
  worldZ: number;
  tableRadius: number;
  tabletopY: number;
  colliderId: string;
}

export interface BakerySeatSpec {
  id: string;
  tableId: string;
  colliderId: string;
  worldX: number;
  worldZ: number;
  seatHeight: number;
  /** Yaw in radians so seated character & blush-pink chair face directly toward table center */
  facingYaw: number;
  /** Exact spot on tabletop right in front of this seat for placing gelato/bread/cake/drink */
  tablePlaceWorldX: number;
  tablePlaceWorldZ: number;
  /** Safe walk-off exit spot clearly outside the bistro collider */
  exitWorldX: number;
  exitWorldZ: number;
  initiallyOccupiedByNpc: boolean;
  npcConfig?: {
    seed: number;
    gender: 'female' | 'male';
    hairStyle: string;
    orderKind: 'gelato' | 'bread' | 'cake_drink';
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    isDrink: boolean;
  };
}

export const BAKERY_SEAT_HEIGHT = 0.45;
export const BAKERY_TABLETOP_Y = 0.765;

/**
 * Two La. italiö Blush-Pink Bistro Tables inside Ô 4 (Shop Kem & Bánh mỳ)
 * Matching exact colliders in mallLayout.ts (`bakery-bistro-sw` & `bakery-bistro-se`).
 */
export const BAKERY_TABLES: BakeryTableSpec[] = [
  {
    id: 'bk-table-sw',
    label: 'Bàn Kem 1',
    worldX: -22.6,
    worldZ: -15.6,
    tableRadius: 0.46,
    tabletopY: BAKERY_TABLETOP_Y,
    colliderId: 'bakery-bistro-sw'
  },
  {
    id: 'bk-table-se',
    label: 'Bàn Kem 2',
    worldX: -15.8,
    worldZ: -16.2,
    tableRadius: 0.46,
    tabletopY: BAKERY_TABLETOP_Y,
    colliderId: 'bakery-bistro-se'
  }
];

export const BAKERY_CHAIR_OFFSET = 0.82;

/**
 * 4 Bistro Chairs (2 per table):
 * - 2 seats initially occupied by seated customers enjoying gelato & pastries (can be fought/chased away!)
 * - 2 seats immediately vacant so the player can also sit down right away.
 */
export const BAKERY_SEATS: BakerySeatSpec[] = [
  // Table SW — West chair (occupied by female gelato customer)
  {
    id: 'bk-table-sw-w',
    tableId: 'bk-table-sw',
    colliderId: 'bakery-bistro-sw',
    worldX: -22.6 - BAKERY_CHAIR_OFFSET,
    worldZ: -15.6,
    seatHeight: BAKERY_SEAT_HEIGHT,
    facingYaw: Math.PI / 2,
    tablePlaceWorldX: -22.6 - 0.19,
    tablePlaceWorldZ: -15.6 + 0.04,
    exitWorldX: -23.48,
    exitWorldZ: -14.45,
    initiallyOccupiedByNpc: true,
    npcConfig: {
      seed: 4812,
      gender: 'female',
      hairStyle: 'long_straight',
      orderKind: 'gelato',
      primaryColor: '#f472b6',
      secondaryColor: '#86efac',
      accentColor: '#fde047',
      isDrink: false
    }
  },
  // Table SW — East chair (vacant)
  {
    id: 'bk-table-sw-e',
    tableId: 'bk-table-sw',
    colliderId: 'bakery-bistro-sw',
    worldX: -22.6 + BAKERY_CHAIR_OFFSET,
    worldZ: -15.6,
    seatHeight: BAKERY_SEAT_HEIGHT,
    facingYaw: -Math.PI / 2,
    tablePlaceWorldX: -22.6 + 0.19,
    tablePlaceWorldZ: -15.6 - 0.04,
    exitWorldX: -21.72,
    exitWorldZ: -14.45,
    initiallyOccupiedByNpc: false
  },
  // Table SE — West chair (vacant)
  {
    id: 'bk-table-se-w',
    tableId: 'bk-table-se',
    colliderId: 'bakery-bistro-se',
    worldX: -15.8 - BAKERY_CHAIR_OFFSET,
    worldZ: -16.2,
    seatHeight: BAKERY_SEAT_HEIGHT,
    facingYaw: Math.PI / 2,
    tablePlaceWorldX: -15.8 - 0.19,
    tablePlaceWorldZ: -16.2 + 0.04,
    exitWorldX: -16.68,
    exitWorldZ: -15.02,
    initiallyOccupiedByNpc: false
  },
  // Table SE — East chair (occupied by male pastry & drink customer)
  {
    id: 'bk-table-se-e',
    tableId: 'bk-table-se',
    colliderId: 'bakery-bistro-se',
    worldX: -15.8 + BAKERY_CHAIR_OFFSET,
    worldZ: -16.2,
    seatHeight: BAKERY_SEAT_HEIGHT,
    facingYaw: -Math.PI / 2,
    tablePlaceWorldX: -15.8 + 0.19,
    tablePlaceWorldZ: -16.2 - 0.04,
    exitWorldX: -14.92,
    exitWorldZ: -15.02,
    initiallyOccupiedByNpc: true,
    npcConfig: {
      seed: 4827,
      gender: 'male',
      hairStyle: 'short_male',
      orderKind: 'bread',
      primaryColor: '#d97706',
      secondaryColor: '#fef3c7',
      accentColor: '#f59e0b',
      isDrink: false
    }
  }
];

export function getBakerySeatById(seatId: string | null): BakerySeatSpec | null {
  if (!seatId) return null;
  return BAKERY_SEATS.find((s) => s.id === seatId) ?? null;
}

export function getBakeryTableById(tableId: string | null): BakeryTableSpec | null {
  if (!tableId) return null;
  return BAKERY_TABLES.find((t) => t.id === tableId) ?? null;
}

export function bakeryNpcIdForSeat(seatId: string): string {
  return `bakery_npc_${seatId}`;
}

export function seatIdFromBakeryNpcId(npcId: string | null): string | null {
  if (!npcId || !npcId.startsWith('bakery_npc_')) return null;
  return npcId.slice('bakery_npc_'.length);
}

export interface LiveBakeryRuntimeState {
  /** Seat IDs whose seated NPC was chased away by the player */
  vacatedByPanicSeatIds: Set<string>;
  /** Seat IDs whose tabletop NPC snack/gelato was grabbed by the fleeing NPC */
  npcItemGrabbedSeatIds: Set<string>;
  version: number;
}

export const liveBakeryState: LiveBakeryRuntimeState = {
  vacatedByPanicSeatIds: new Set<string>(),
  npcItemGrabbedSeatIds: new Set<string>(),
  version: 0
};

export function isBakerySeatOccupiedByNpc(seat: BakerySeatSpec): boolean {
  return seat.initiallyOccupiedByNpc && !liveBakeryState.vacatedByPanicSeatIds.has(seat.id);
}

export interface BakeryVisualStyle {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  isDrink: boolean;
}

/** Maps each Bakery & Gelato catalog item to realistic 3D handheld & tabletop colors/forms. */
export function resolveBakeryItemVisual(item: BakeryMenuItem): BakeryVisualStyle {
  switch (item.id) {
    case 'bk-gelato-pistachio':
      return { primaryColor: '#86efac', secondaryColor: '#dcfce7', accentColor: '#15803d', isDrink: false };
    case 'bk-gelato-strawberry':
      return { primaryColor: '#f472b6', secondaryColor: '#fbcfe8', accentColor: '#e11d48', isDrink: false };
    case 'bk-gelato-mango':
      return { primaryColor: '#facc15', secondaryColor: '#fde68a', accentColor: '#ea580c', isDrink: false };
    case 'bk-gelato-choco':
      return { primaryColor: '#7c2d12', secondaryColor: '#b45309', accentColor: '#f59e0b', isDrink: false };
    case 'bk-gelato-trio':
      return { primaryColor: '#f472b6', secondaryColor: '#86efac', accentColor: '#facc15', isDrink: false };
    case 'bk-gelato-sundae':
      return { primaryColor: '#fbcfe8', secondaryColor: '#fff7ed', accentColor: '#e11d48', isDrink: false };
    case 'bk-bread-floss':
      return { primaryColor: '#d97706', secondaryColor: '#fde68a', accentColor: '#b45309', isDrink: false };
    case 'bk-bread-garlic':
      return { primaryColor: '#c2742b', secondaryColor: '#fef9c3', accentColor: '#4d7c0f', isDrink: false };
    case 'bk-bread-tart':
      return { primaryColor: '#eab308', secondaryColor: '#d97706', accentColor: '#92400e', isDrink: false };
    case 'bk-bread-croissant':
      return { primaryColor: '#d97706', secondaryColor: '#f59e0b', accentColor: '#fef3c7', isDrink: false };
    case 'bk-bread-roti':
      return { primaryColor: '#854d1e', secondaryColor: '#d49b63', accentColor: '#fef3c7', isDrink: false };
    case 'bk-bread-baguette':
      return { primaryColor: '#c97a2c', secondaryColor: '#f3d5a5', accentColor: '#92400e', isDrink: false };
    case 'bk-cake-berry':
      return { primaryColor: '#fb7185', secondaryColor: '#fff1f2', accentColor: '#e11d48', isDrink: false };
    case 'bk-cake-tiramisu':
      return { primaryColor: '#92400e', secondaryColor: '#fef3c7', accentColor: '#451a03', isDrink: false };
    case 'bk-cake-matcha':
      return { primaryColor: '#4ade80', secondaryColor: '#f0fdf4', accentColor: '#166534', isDrink: false };
    case 'bk-drink-peach':
      return { primaryColor: '#f97316', secondaryColor: '#fed7aa', accentColor: '#ea580c', isDrink: true };
    case 'bk-drink-orange':
      return { primaryColor: '#fbbf24', secondaryColor: '#fef08a', accentColor: '#f97316', isDrink: true };
    case 'bk-drink-milk':
      return { primaryColor: '#f8fafc', secondaryColor: '#e2e8f0', accentColor: '#38bdf8', isDrink: true };
    default: {
      const cat: BakeryCategoryId = item.category;
      if (cat === 'gelato') {
        return { primaryColor: '#f472b6', secondaryColor: '#fde68a', accentColor: '#e11d48', isDrink: false };
      }
      if (cat === 'bread') {
        return { primaryColor: '#d97706', secondaryColor: '#fef3c7', accentColor: '#92400e', isDrink: false };
      }
      return { primaryColor: '#fb7185', secondaryColor: '#fff7ed', accentColor: '#e11d48', isDrink: false };
    }
  }
}
