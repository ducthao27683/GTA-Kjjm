import { winmartLocalToWorld } from './mallLayout';

export type HighlandsTableStyle = 'round_wood' | 'round_marble' | 'square_wood' | 'sofa_coffee_table';
export type HighlandsChairStyle =
  | 'red_armchair'
  | 'floral_armchair'
  | 'charcoal_armchair'
  | 'wood_chair'
  | 'banquette_chair'
  | 'center_sofa';

export interface CafeTableSpec {
  id: string;
  worldX: number;
  worldZ: number;
  tableStyle: HighlandsTableStyle;
  tableRadius: number;
  /** Exact tabletop surface Y (0.73m standard café tables, 0.52m center sofa coffee table) */
  tabletopY: number;
  /** Decorative drink color for idle empty tables */
  accentDrinkColor: string;
  withCream: boolean;
}

export interface CafeSeatSpec {
  id: string;
  tableId: string;
  worldX: number;
  worldZ: number;
  /** Exact height of chair cushion top surface in world meters */
  seatHeight: number;
  /** Yaw in radians so seated character & chair face directly toward the table center */
  facingYaw: number;
  /** World spot on top of the table directly in front of this seat for placing drinks/snacks */
  tablePlaceWorldX: number;
  tablePlaceWorldZ: number;
  /** Safe walk-off exit spot next to the chair when standing up */
  exitWorldX: number;
  exitWorldZ: number;
  chairStyle: HighlandsChairStyle;
  initiallyOccupiedByNpc: boolean;
  npcConfig?: {
    seed: number;
    gender: 'female' | 'male';
    hairStyle: string;
    drinkColor: string;
    drinkLayerColor?: string;
    hasCream?: boolean;
  };
}

/**
 * Highlands Coffee Ô 3 World Footprint (1:1 world meters — ZERO anisotropic scale!):
 * X ∈ [-53.0, -38.0] (15.0m wide)
 * Z ∈ [-28.0, -13.0] (15.0m deep)
 * - North (Z = -28.0): Solid backbar wall + ordering counter at Z = -24.75
 * - West  (X = -53.0): Solid feature mural wall + long cushioned red leather banquette sofa
 * - South (Z = -13.0) & East (X = -38.0): 100% OPEN concourse edges with WIDE R=4.2m rounded SE corner!
 */
export const HIGHLANDS_SHIFT_X = -6.5;

export const HIGHLANDS_BOUNDS = {
  minX: -53.0,
  maxX: -38.0,
  minZ: -28.0,
  maxZ: -13.0,
  cornerRadius: 4.2,
  barFrontZ: -24.3,
  barCenterZ: -24.75
} as const;

export const HIGHLANDS_CENTER_SOFA = {
  localX: -39.5,
  worldX: -39.5 + HIGHLANDS_SHIFT_X,
  worldZ: -18.6,
  northSofaZ: -19.72,
  southSofaZ: -17.48,
  coffeeTableTopY: 0.52
} as const;

interface RawHighlandsTable {
  id: string;
  x: number;
  z: number;
  tableStyle: HighlandsTableStyle;
  tableRadius: number;
  axisAngle: number;
  chairA: HighlandsChairStyle;
  chairB: HighlandsChairStyle;
  accentDrinkColor: string;
  withCream: boolean;
  npcA?: CafeSeatSpec['npcConfig'];
  npcB?: CafeSeatSpec['npcConfig'];
}

/**
 * 7 generously spaced café tables surrounding the new Center Cushioned Sofa Lounge Set inside Ô 3.
 * West banquette tables sit cleanly beside the long red leather banquette sofa so seat A sits flush ON the red cushion!
 */
const RAW_HIGHLANDS_TABLES: RawHighlandsTable[] = [
  // West Banquette Row (along West red leather banquette sofa X_local = -45.88; table at -44.84 -> banquette seat sits flush at -45.72!)
  {
    id: 'hl-table-1',
    x: -44.84,
    z: -20.5,
    tableStyle: 'square_wood',
    tableRadius: 0.38,
    axisAngle: 0,
    chairA: 'banquette_chair',
    chairB: 'red_armchair',
    accentDrinkColor: '#7a4526',
    withCream: false,
    npcA: {
      seed: 6103,
      gender: 'female',
      hairStyle: 'long_straight',
      drinkColor: '#7a4526',
      drinkLayerColor: '#e6caa8',
      hasCream: false
    }
  },
  {
    id: 'hl-table-2',
    x: -44.84,
    z: -16.5,
    tableStyle: 'square_wood',
    tableRadius: 0.38,
    axisAngle: 0,
    chairA: 'banquette_chair',
    chairB: 'charcoal_armchair',
    accentDrinkColor: '#69a252',
    withCream: true
  },

  // South-West Open Terrace Table (well clear of South planters & center sofa)
  {
    id: 'hl-table-3',
    x: -42.1,
    z: -14.8,
    tableStyle: 'round_marble',
    tableRadius: 0.39,
    axisAngle: 0,
    chairA: 'floral_armchair',
    chairB: 'floral_armchair',
    accentDrinkColor: '#d99848',
    withCream: true,
    npcB: {
      seed: 6208,
      gender: 'male',
      hairStyle: 'short_male',
      drinkColor: '#3a2214',
      drinkLayerColor: '#c99766',
      hasCream: false
    }
  },

  // South-East Rounded Corner Lounge Table
  {
    id: 'hl-table-4',
    x: -36.4,
    z: -15.4,
    tableStyle: 'round_wood',
    tableRadius: 0.39,
    axisAngle: -Math.PI / 4,
    chairA: 'red_armchair',
    chairB: 'wood_chair',
    accentDrinkColor: '#c99052',
    withCream: false,
    npcA: {
      seed: 6315,
      gender: 'female',
      hairStyle: 'shoulder_layered',
      drinkColor: '#659e4d',
      drinkLayerColor: '#98c77e',
      hasCream: true
    }
  },

  // East-North Open Lounge Table
  {
    id: 'hl-table-5',
    x: -35.8,
    z: -21.0,
    tableStyle: 'round_wood',
    tableRadius: 0.39,
    axisAngle: 0,
    chairA: 'wood_chair',
    chairB: 'wood_chair',
    accentDrinkColor: '#5c331c',
    withCream: false
  },

  // East Window Lounge Table
  {
    id: 'hl-table-6',
    x: -33.7,
    z: -18.4,
    tableStyle: 'round_marble',
    tableRadius: 0.39,
    axisAngle: Math.PI / 2,
    chairA: 'floral_armchair',
    chairB: 'charcoal_armchair',
    accentDrinkColor: '#e29e3d',
    withCream: true,
    npcB: {
      seed: 6412,
      gender: 'female',
      hairStyle: 'low_bun',
      drinkColor: '#d89336',
      drinkLayerColor: '#f8e6c8',
      hasCream: true
    }
  },

  // North-East Bar Pickup Side Table
  {
    id: 'hl-table-7',
    x: -33.7,
    z: -21.8,
    tableStyle: 'round_wood',
    tableRadius: 0.38,
    axisAngle: Math.PI / 2,
    chairA: 'charcoal_armchair',
    chairB: 'red_armchair',
    accentDrinkColor: '#7a4526',
    withCream: false,
    npcA: {
      seed: 6521,
      gender: 'male',
      hairStyle: 'short_male',
      drinkColor: '#7a4526',
      drinkLayerColor: '#ead3b7',
      hasCream: false
    }
  }
];

export const CAFE_CHAIR_DIST = 0.82;
export const CAFE_SEAT_HEIGHT = 0.44;
export const CAFE_TABLETOP_Y = 0.73;

export const CAFE_TABLES: CafeTableSpec[] = [
  ...RAW_HIGHLANDS_TABLES.map((t) => ({
    id: t.id,
    worldX: t.x + HIGHLANDS_SHIFT_X,
    worldZ: t.z,
    tableStyle: t.tableStyle,
    tableRadius: t.tableRadius,
    tabletopY: CAFE_TABLETOP_Y,
    accentDrinkColor: t.accentDrinkColor,
    withCream: t.withCream
  })),
  {
    id: 'hl-center-sofa',
    worldX: HIGHLANDS_CENTER_SOFA.worldX,
    worldZ: HIGHLANDS_CENTER_SOFA.worldZ,
    tableStyle: 'sofa_coffee_table',
    tableRadius: 0.68,
    tabletopY: HIGHLANDS_CENTER_SOFA.coffeeTableTopY,
    accentDrinkColor: '#7a4526',
    withCream: false
  }
];

// Additional open sittable spots along the full 7.55m long Red Leather Banquette Sofa (X_local = -45.72)
const EXTRA_RED_BANQUETTE_SEATS: CafeSeatSpec[] = [
  { id: 'hl-banquette-north', z: -22.15 },
  { id: 'hl-banquette-mid', z: -18.5 },
  { id: 'hl-banquette-south', z: -15.45 }
].map(({ id, z }) => {
  const worldX = -45.72 + HIGHLANDS_SHIFT_X;
  return {
    id,
    tableId: z < -19 ? 'hl-table-1' : 'hl-table-2',
    worldX,
    worldZ: z,
    seatHeight: CAFE_SEAT_HEIGHT,
    facingYaw: Math.PI / 2, // Facing East (+X) into the café lounge
    tablePlaceWorldX: worldX + 0.68,
    tablePlaceWorldZ: z < -19 ? -20.5 : -16.5,
    exitWorldX: worldX + 0.76,
    exitWorldZ: z,
    chairStyle: 'banquette_chair',
    initiallyOccupiedByNpc: false
  };
});

// 4 Sittable Seats on the Center Cushioned Sofa Set (2 North facing South, 2 South facing North)
const CENTER_SOFA_SEATS: CafeSeatSpec[] = [
  {
    id: 'hl-sofa-n-l',
    tableId: 'hl-center-sofa',
    worldX: HIGHLANDS_CENTER_SOFA.worldX - 0.42,
    worldZ: HIGHLANDS_CENTER_SOFA.northSofaZ,
    seatHeight: CAFE_SEAT_HEIGHT,
    facingYaw: 0, // Facing South (+Z) toward coffee table
    tablePlaceWorldX: HIGHLANDS_CENTER_SOFA.worldX - 0.36,
    tablePlaceWorldZ: HIGHLANDS_CENTER_SOFA.worldZ - 0.16,
    exitWorldX: HIGHLANDS_CENTER_SOFA.worldX - 1.24,
    exitWorldZ: HIGHLANDS_CENTER_SOFA.worldZ - 0.42,
    chairStyle: 'center_sofa',
    initiallyOccupiedByNpc: false
  },
  {
    id: 'hl-sofa-n-r',
    tableId: 'hl-center-sofa',
    worldX: HIGHLANDS_CENTER_SOFA.worldX + 0.42,
    worldZ: HIGHLANDS_CENTER_SOFA.northSofaZ,
    seatHeight: CAFE_SEAT_HEIGHT,
    facingYaw: 0,
    tablePlaceWorldX: HIGHLANDS_CENTER_SOFA.worldX + 0.36,
    tablePlaceWorldZ: HIGHLANDS_CENTER_SOFA.worldZ - 0.16,
    exitWorldX: HIGHLANDS_CENTER_SOFA.worldX + 1.24,
    exitWorldZ: HIGHLANDS_CENTER_SOFA.worldZ - 0.42,
    chairStyle: 'center_sofa',
    initiallyOccupiedByNpc: true,
    npcConfig: {
      seed: 6609,
      gender: 'female',
      hairStyle: 'ponytail_neat',
      drinkColor: '#69a252',
      drinkLayerColor: '#dff2d8',
      hasCream: true
    }
  },
  {
    id: 'hl-sofa-s-l',
    tableId: 'hl-center-sofa',
    worldX: HIGHLANDS_CENTER_SOFA.worldX - 0.42,
    worldZ: HIGHLANDS_CENTER_SOFA.southSofaZ,
    seatHeight: CAFE_SEAT_HEIGHT,
    facingYaw: Math.PI, // Facing North (-Z) toward coffee table
    tablePlaceWorldX: HIGHLANDS_CENTER_SOFA.worldX - 0.36,
    tablePlaceWorldZ: HIGHLANDS_CENTER_SOFA.worldZ + 0.16,
    exitWorldX: HIGHLANDS_CENTER_SOFA.worldX - 1.24,
    exitWorldZ: HIGHLANDS_CENTER_SOFA.worldZ + 0.42,
    chairStyle: 'center_sofa',
    initiallyOccupiedByNpc: false
  },
  {
    id: 'hl-sofa-s-r',
    tableId: 'hl-center-sofa',
    worldX: HIGHLANDS_CENTER_SOFA.worldX + 0.42,
    worldZ: HIGHLANDS_CENTER_SOFA.southSofaZ,
    seatHeight: CAFE_SEAT_HEIGHT,
    facingYaw: Math.PI,
    tablePlaceWorldX: HIGHLANDS_CENTER_SOFA.worldX + 0.36,
    tablePlaceWorldZ: HIGHLANDS_CENTER_SOFA.worldZ + 0.16,
    exitWorldX: HIGHLANDS_CENTER_SOFA.worldX + 1.24,
    exitWorldZ: HIGHLANDS_CENTER_SOFA.worldZ + 0.42,
    chairStyle: 'center_sofa',
    initiallyOccupiedByNpc: false
  }
];

export const CAFE_SEATS: CafeSeatSpec[] = [
  ...RAW_HIGHLANDS_TABLES.flatMap((t) => {
    const tx = t.x + HIGHLANDS_SHIFT_X;
    const dirX = Math.cos(t.axisAngle);
    const dirZ = Math.sin(t.axisAngle);
    const perpX = -dirZ;
    const perpZ = dirX;

    return (
      [
        { tag: 'a', sign: -1 as const, style: t.chairA, npc: t.npcA },
        { tag: 'b', sign: 1 as const, style: t.chairB, npc: t.npcB }
      ] as const
    ).map(({ tag, sign, style, npc }) => {
      // Banquette seat sits flush ON TOP of the West red leather banquette cushion (X_local = -45.72)
      const isBanquette = style === 'banquette_chair';
      const worldX = isBanquette
        ? -45.72 + HIGHLANDS_SHIFT_X
        : tx + sign * dirX * CAFE_CHAIR_DIST;
      const worldZ = isBanquette ? t.z : t.z + sign * dirZ * CAFE_CHAIR_DIST;
      const facingYaw = Math.atan2(tx - worldX, t.z - worldZ);
      const tablePlaceWorldX = tx + sign * dirX * 0.2;
      const tablePlaceWorldZ = t.z + sign * dirZ * 0.2;

      const exitSide = isBanquette ? 1 : sign;
      const exitWorldX = isBanquette
        ? worldX + 0.78
        : worldX + perpX * 0.62 * exitSide + sign * dirX * 0.14;
      const exitWorldZ = isBanquette
        ? worldZ + 0.84
        : worldZ + perpZ * 0.62 * exitSide + sign * dirZ * 0.14;

      return {
        id: `${t.id}-${tag}`,
        tableId: t.id,
        worldX,
        worldZ,
        seatHeight: CAFE_SEAT_HEIGHT,
        facingYaw,
        tablePlaceWorldX,
        tablePlaceWorldZ,
        exitWorldX,
        exitWorldZ,
        chairStyle: style,
        initiallyOccupiedByNpc: Boolean(npc),
        npcConfig: npc
      };
    });
  }),
  ...EXTRA_RED_BANQUETTE_SEATS,
  ...CENTER_SOFA_SEATS
];

export function getCafeSeatById(seatId: string | null): CafeSeatSpec | null {
  if (!seatId) return null;
  return CAFE_SEATS.find((s) => s.id === seatId) ?? null;
}

export function getCafeTableById(tableId: string | null): CafeTableSpec | null {
  if (!tableId) return null;
  return CAFE_TABLES.find((t) => t.id === tableId) ?? null;
}

export function cafeNpcIdForSeat(seatId: string): string {
  return `cafe_npc_${seatId}`;
}

export function seatIdFromCafeNpcId(npcId: string | null): string | null {
  if (!npcId || !npcId.startsWith('cafe_npc_')) return null;
  return npcId.slice('cafe_npc_'.length);
}

const [winmartCartWorldX, winmartCartWorldZ] = winmartLocalToWorld(5.15, 11.12);

export const WINMART_CART_BAY = {
  localX: 5.15,
  localZ: 11.12,
  worldX: winmartCartWorldX,
  worldZ: winmartCartWorldZ
};

export interface LiveCafeRuntimeState {
  /** Seat IDs whose seated NPC panicked (vehicle or player chair-steal punch) & ran away holding their cup */
  vacatedByPanicSeatIds: Set<string>;
  /** Seat IDs whose tabletop NPC cup has already been grabbed by the fleeing NPC */
  npcCupGrabbedSeatIds: Set<string>;
  /** Incremented whenever a seat's NPC cup changes so tables re-render cleanly if needed */
  version: number;
}

export const liveCafeState: LiveCafeRuntimeState = {
  vacatedByPanicSeatIds: new Set<string>(),
  npcCupGrabbedSeatIds: new Set<string>(),
  version: 0
};

export function isCafeSeatOccupiedByNpc(seat: CafeSeatSpec): boolean {
  return seat.initiallyOccupiedByNpc && !liveCafeState.vacatedByPanicSeatIds.has(seat.id);
}
