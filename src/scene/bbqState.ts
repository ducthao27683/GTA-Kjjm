/**
 * Shared Golden Gate BBQ Restaurant (Ô 1 + Ô 2: GoGi House + Sumo Yakiniku) Layout,
 * Seating & Live Interactive Dining State.
 *
 * Bounds: X ∈ [-46.5, -18.8], Z ∈ [-48.5, -33.5]
 * - 4 Semi-Private Sumo Yakiniku Shoji Booths (North dining row, Z = -42.75)
 * - 8 Open GoGi Oak Dining Hall Tables (Middle row Z = -38.75 & South row Z = -35.20)
 * - 15 Seated Dining Customer NPCs distributed across 9 occupied tables (3 tables kept vacant
 *   for effortless player seating, while players can also steal food or fight & chase away
 *   diners at any occupied table to take over their hot grill!).
 */

import type { ChibiHairVariant } from './ChibiAvatar';

export type BbqTableStyle = 'shoji_booth' | 'open_oak';

export interface BbqTableDef {
  id: string;
  label: string;
  style: BbqTableStyle;
  worldX: number;
  worldZ: number;
  tableWidth: number;
  tableDepth: number;
  tabletopY: number;
  hasHotpot: boolean;
}

export type BbqTableSpec = BbqTableDef;

export interface BbqSeatDef {
  id: string;
  tableId: string;
  side: 'north' | 'south';
  worldX: number;
  worldZ: number;
  seatTopY: number;
  seatHeight: number;
  /** Yaw in radians so seated character faces the center grill of the table */
  facingYaw: number;
  /** Safe standing exit spot beside the seat when standing up */
  exitWorldX: number;
  exitWorldZ: number;
  initiallyOccupiedByNpc: boolean;
  npcSeed: number;
  npcGender: 'female' | 'male';
  npcHairStyle: ChibiHairVariant;
  npcConfig?: {
    seed: number;
    gender: 'female' | 'male';
    hairStyle: ChibiHairVariant;
  };
}

export type BbqSeatSpec = BbqSeatDef;

export interface BbqMenuItem {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  priceVnd: number;
  category: 'meat' | 'combo' | 'drink' | 'side';
  color: string;
  accent: string;
  photoUrl: string;
  badge?: string;
}

export const BBQ_MENU_ITEMS: BbqMenuItem[] = [
  {
    id: 'bbq-wagyu-ribeye',
    name: 'Thăn Ngoại Bò Wagyu Mỹ',
    subtitle: 'Vân mỡ cẩm thạch nướng than hoa chuẩn GoGi',
    price: 289000,
    priceVnd: 289000,
    category: 'meat',
    color: '#b4232c',
    accent: '#f8d7da',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-wagyu-ribeye.jpg',
    badge: 'BEST SELLER'
  },
  {
    id: 'bbq-karubi',
    name: 'Ba Chỉ Bò Mỹ Sốt Obathan',
    subtitle: 'Cuộn lát mỏng mềm ngọt đậm vị sốt Hàn Quốc',
    price: 199000,
    priceVnd: 199000,
    category: 'meat',
    color: '#c0392b',
    accent: '#fdebd0',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-karubi.jpg',
    badge: 'HOT'
  },
  {
    id: 'bbq-galbi',
    name: 'Dẻ Sườn Bò Hoàng Đế',
    subtitle: 'Ướp sốt mật ong & lê nghiền kiểu Sumo Yakiniku',
    price: 249000,
    priceVnd: 249000,
    category: 'meat',
    color: '#922b21',
    accent: '#f5cba7',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-galbi.jpg'
  },
  {
    id: 'bbq-pork-belly',
    name: 'Ba Chỉ Heo Iberico Nướng',
    subtitle: 'Giòn bì thơm lừng ăn kèm lá vừng & kim chi',
    price: 169000,
    priceVnd: 169000,
    category: 'meat',
    color: '#d35400',
    accent: '#fad7a0',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-pork-belly.jpg'
  },
  {
    id: 'bbq-seafood-platter',
    name: 'Đĩa Hải Sản Bạch Tuộc & Tôm Sú',
    subtitle: 'Tôm sú tươi + bạch tuộc sốt cay nướng vỉ gang',
    price: 229000,
    priceVnd: 229000,
    category: 'combo',
    color: '#e67e22',
    accent: '#fef9e7',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-seafood-platter.jpg'
  },
  {
    id: 'bbq-buffet-premium',
    name: 'Buffet Xèo Xèo Premium (Không Giới Hạn)',
    subtitle: 'Full 32 món bò Wagyu, hải sản, panchan & tráng miệng',
    price: 449000,
    priceVnd: 449000,
    category: 'combo',
    color: '#b91c1c',
    accent: '#fef08a',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-buffet-premium.jpg',
    badge: 'VIP BUFFET'
  },
  {
    id: 'bbq-kimchi-soup',
    name: 'Canh Kim Chi Thịt Bò Nồi Đất',
    subtitle: 'Sôi sùng sục chua cay chuẩn vị Seoul',
    price: 95000,
    priceVnd: 95000,
    category: 'side',
    color: '#dc2626',
    accent: '#fed7aa',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-kimchi-soup.jpg'
  },
  {
    id: 'bbq-bibimbap',
    name: 'Cơm Trộn Thố Đá Bibimbap',
    subtitle: 'Trứng ốp la, rau trộn ngũ sắc & tương ớt Gochujang',
    price: 115000,
    priceVnd: 115000,
    category: 'side',
    color: '#ca8a04',
    accent: '#fef3c7',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-bibimbap.jpg'
  },
  {
    id: 'bbq-soju-peach',
    name: 'Rượu Soju Vị Đào Chum Churum',
    subtitle: 'Ướp lạnh uống kèm thịt nướng cực đã',
    price: 89000,
    priceVnd: 89000,
    category: 'drink',
    color: '#16a34a',
    accent: '#bbf7d0',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-soju-peach.jpg'
  },
  {
    id: 'bbq-peach-tea',
    name: 'Trà Đào Cam Sả Đá Lạnh',
    subtitle: 'Thanh mát giải ngấy thịt nướng',
    price: 49000,
    priceVnd: 49000,
    category: 'drink',
    color: '#ea580c',
    accent: '#ffedd5',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-peach-tea.jpg'
  },
  {
    id: 'bbq-draft-beer',
    name: 'Bia Tươi Sapporo Ly Lạnh',
    subtitle: 'Bọt mịn mát lạnh chuẩn quán nướng Nhật',
    price: 65000,
    priceVnd: 65000,
    category: 'drink',
    color: '#d97706',
    accent: '#fef3c7',
    photoUrl: '/assets/Tang1/shops/bbq/bbq-draft-beer.jpg'
  }
];

interface RawSeatSpec {
  offsetX: number;
  side: 'north' | 'south';
  occupied: boolean;
  seed: number;
  gender: 'female' | 'male';
  hair: ChibiHairVariant;
}

interface RawBbqTableSpec extends Omit<BbqTableDef, 'hasHotpot'> {
  hasHotpot?: boolean;
  seats: RawSeatSpec[];
}

const RAW_BBQ_TABLES: RawBbqTableSpec[] = [
  // ── ROW A: 4 Semi-Private Sumo Yakiniku Shoji Booths (Z = -42.75) ──
  {
    id: 'bbq-booth-1',
    label: 'Phòng VIP Sumo 1',
    style: 'shoji_booth',
    worldX: -43.4,
    worldZ: -42.75,
    tableWidth: 2.16,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.42, side: 'north', occupied: true, seed: 8101, gender: 'female', hair: 'long_straight' },
      { offsetX: 0.42, side: 'south', occupied: true, seed: 8102, gender: 'male', hair: 'short_male' }
    ]
  },
  {
    id: 'bbq-booth-2',
    label: 'Phòng VIP Sumo 2',
    style: 'shoji_booth',
    worldX: -37.0,
    worldZ: -42.75,
    tableWidth: 2.16,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.42, side: 'north', occupied: true, seed: 8201, gender: 'male', hair: 'short_male' },
      { offsetX: 0.42, side: 'north', occupied: true, seed: 8203, gender: 'female', hair: 'ponytail_neat' },
      { offsetX: 0.0, side: 'south', occupied: true, seed: 8202, gender: 'female', hair: 'side_lob' }
    ]
  },
  {
    id: 'bbq-booth-3',
    label: 'Phòng VIP Sumo 3',
    style: 'shoji_booth',
    worldX: -30.6,
    worldZ: -42.75,
    tableWidth: 2.16,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: 0.0, side: 'north', occupied: true, seed: 8301, gender: 'female', hair: 'half_up' },
      { offsetX: 0.0, side: 'south', occupied: false, seed: 8302, gender: 'male', hair: 'short_male' }
    ]
  },
  {
    id: 'bbq-booth-4',
    label: 'Phòng VIP Sumo 4 (Trống)',
    style: 'shoji_booth',
    worldX: -24.2,
    worldZ: -42.75,
    tableWidth: 2.16,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: 0.0, side: 'north', occupied: false, seed: 8351, gender: 'female', hair: 'long_straight' },
      { offsetX: 0.0, side: 'south', occupied: false, seed: 8352, gender: 'male', hair: 'short_male' }
    ]
  },

  // ── ROW B: 4 Open GoGi Oak Dining Hall Tables (Z = -38.75) ──
  {
    id: 'bbq-hall-1',
    label: 'Bàn Nướng GoGi 1',
    style: 'open_oak',
    worldX: -43.2,
    worldZ: -38.75,
    tableWidth: 2.18,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.52, side: 'north', occupied: true, seed: 8401, gender: 'male', hair: 'short_male' },
      { offsetX: 0.52, side: 'south', occupied: true, seed: 8402, gender: 'female', hair: 'ponytail_neat' }
    ]
  },
  {
    id: 'bbq-hall-2',
    label: 'Bàn Nướng GoGi 2',
    style: 'open_oak',
    worldX: -36.8,
    worldZ: -38.75,
    tableWidth: 2.18,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.52, side: 'north', occupied: true, seed: 8501, gender: 'female', hair: 'half_up' },
      { offsetX: 0.52, side: 'north', occupied: true, seed: 8503, gender: 'male', hair: 'short_male' },
      { offsetX: -0.52, side: 'south', occupied: false, seed: 8502, gender: 'male', hair: 'short_male' }
    ]
  },
  {
    id: 'bbq-hall-3',
    label: 'Bàn Nướng GoGi 3',
    style: 'open_oak',
    worldX: -30.4,
    worldZ: -38.75,
    tableWidth: 2.18,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.52, side: 'north', occupied: true, seed: 8551, gender: 'male', hair: 'short_male' },
      { offsetX: 0.52, side: 'south', occupied: true, seed: 8552, gender: 'female', hair: 'long_straight' }
    ]
  },
  {
    id: 'bbq-hall-4',
    label: 'Bàn Nướng GoGi 4 (Trống)',
    style: 'open_oak',
    worldX: -24.0,
    worldZ: -38.75,
    tableWidth: 2.18,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.52, side: 'north', occupied: false, seed: 8601, gender: 'female', hair: 'long_straight' },
      { offsetX: 0.52, side: 'south', occupied: false, seed: 8602, gender: 'male', hair: 'short_male' }
    ]
  },

  // ── ROW C: 4 Front Open GoGi Oak Dining Hall Tables (Z = -35.20) ──
  {
    id: 'bbq-hall-5',
    label: 'Bàn Nướng GoGi 5',
    style: 'open_oak',
    worldX: -43.2,
    worldZ: -35.2,
    tableWidth: 2.18,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.52, side: 'north', occupied: true, seed: 8651, gender: 'female', hair: 'side_lob' },
      { offsetX: 0.52, side: 'south', occupied: false, seed: 8652, gender: 'male', hair: 'short_male' }
    ]
  },
  {
    id: 'bbq-hall-6',
    label: 'Bàn Nướng GoGi 6',
    style: 'open_oak',
    worldX: -36.8,
    worldZ: -35.2,
    tableWidth: 2.18,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.52, side: 'north', occupied: true, seed: 8701, gender: 'male', hair: 'short_male' },
      { offsetX: 0.52, side: 'south', occupied: true, seed: 8702, gender: 'female', hair: 'low_bun' }
    ]
  },
  {
    id: 'bbq-hall-7',
    label: 'Bàn Nướng GoGi 7 (Trống)',
    style: 'open_oak',
    worldX: -30.4,
    worldZ: -35.2,
    tableWidth: 2.18,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.52, side: 'north', occupied: false, seed: 8751, gender: 'female', hair: 'ponytail_neat' },
      { offsetX: 0.52, side: 'south', occupied: false, seed: 8752, gender: 'male', hair: 'short_male' }
    ]
  },
  {
    id: 'bbq-hall-8',
    label: 'Bàn Nướng GoGi 8',
    style: 'open_oak',
    worldX: -24.0,
    worldZ: -35.2,
    tableWidth: 2.18,
    tableDepth: 1.0,
    tabletopY: 0.75,
    seats: [
      { offsetX: -0.52, side: 'north', occupied: true, seed: 8801, gender: 'female', hair: 'long_straight' },
      { offsetX: 0.52, side: 'south', occupied: true, seed: 8802, gender: 'male', hair: 'short_male' }
    ]
  }
];

export const BBQ_SHIFT_Z = -4.5;

export const BBQ_TABLES: BbqTableDef[] = RAW_BBQ_TABLES.map((t) => ({
  id: t.id,
  label: t.label,
  style: t.style,
  worldX: t.worldX,
  worldZ: t.worldZ + BBQ_SHIFT_Z,
  tableWidth: t.tableWidth,
  tableDepth: t.tableDepth,
  tabletopY: t.tabletopY,
  hasHotpot: t.hasHotpot ?? true
}));

export const BBQ_SEATS: BbqSeatDef[] = RAW_BBQ_TABLES.flatMap((t) => {
  const tz = t.worldZ + BBQ_SHIFT_Z;
  const seatOffsetZ = t.style === 'shoji_booth' ? 0.88 : 0.84;
  return t.seats.map((s, idx) => {
    const isNorth = s.side === 'north';
    const seatX = t.worldX + s.offsetX;
    const seatZ = isNorth ? tz - seatOffsetZ : tz + seatOffsetZ;
    return {
      id: `${t.id}-${isNorth ? 'n' : 's'}${idx}`,
      tableId: t.id,
      side: s.side,
      worldX: seatX,
      worldZ: seatZ,
      seatTopY: 0.45,
      seatHeight: 0.45,
      facingYaw: isNorth ? 0 : Math.PI,
      exitWorldX: t.style === 'shoji_booth' ? t.worldX + 1.66 : seatX + (s.offsetX >= 0 ? 0.85 : -0.85),
      exitWorldZ:
        t.style === 'shoji_booth'
          ? tz + 1.92
          : isNorth
            ? tz - 1.38
            : tz + 1.38,
      initiallyOccupiedByNpc: s.occupied,
      npcSeed: s.seed,
      npcGender: s.gender,
      npcHairStyle: s.hair,
      npcConfig: s.occupied
        ? {
            seed: s.seed,
            gender: s.gender,
            hairStyle: s.hair
          }
        : undefined
    };
  });
});

export function getBbqSeatById(seatId: string | null): BbqSeatDef | null {
  if (!seatId) return null;
  return BBQ_SEATS.find((s) => s.id === seatId) ?? null;
}

export function getBbqTableById(tableId: string | null): BbqTableDef | null {
  if (!tableId) return null;
  return BBQ_TABLES.find((t) => t.id === tableId) ?? null;
}

export function bbqNpcIdForSeat(seatId: string): string {
  return `bbq_npc_${seatId}`;
}

export function isBbqSeatOccupiedByNpc(seatOrId: string | BbqSeatDef): boolean {
  const seat = typeof seatOrId === 'string' ? getBbqSeatById(seatOrId) : seatOrId;
  if (!seat || !seat.initiallyOccupiedByNpc) return false;
  return !liveBbqState.vacatedSeatIds.has(seat.id) && !liveBbqState.chasedAwaySeats.has(seat.id);
}

export type BbqPlayerAction =
  | 'idle'
  | 'none'
  | 'grill'
  | 'eat'
  | 'drink'
  | 'steal'
  | 'grilling'
  | 'eating'
  | 'drinking'
  | 'stealing';

export interface LiveBbqState {
  /** Which BBQ seat IDs currently have a live seated NPC */
  occupiedSeats: Set<string>;
  /** Seat IDs whose NPC stood up / left */
  vacatedSeatIds: Set<string>;
  /** Seat IDs whose NPC was chased away by combat (vacated so player can sit there) */
  chasedAwaySeats: Set<string>;
  /** Seat IDs whose NPC was robbed of food (triggers angry yell / animation) */
  robbedSeats: Record<string, number>;
  /** Timestamp until which diners at a table react in shock when food is stolen */
  shockedUntilByTable: Record<string, number>;
  /** How many food plates were stolen from each table (visually clears plates on that table) */
  stolenCountByTable: Record<string, number>;
  /** Extra ordered dishes added onto a table */
  extraDishesByTable: Record<string, number>;
  /** Whether a table's center charcoal grill is actively sizzling */
  grillActiveByTable: Record<string, boolean>;
  /** Current grill cook progress (0..1) per table for meat color transition raw -> seared */
  grillProgressByTable: Record<string, number>;
  /** Live player BBQ action animation phase */
  playerAction: BbqPlayerAction;
  playerActionUntil: number;
  playerActionUntilMs: number;
  playerActionTableId: string | null;
  /** Number of meat slices / bites currently stolen and carried by player */
  stolenFoodBites: number;
  /** Monotonic version bump for reactive table/diner re-renders */
  version: number;
}

const initialOccupied = new Set<string>();
const initialGrillActive: Record<string, boolean> = {};
const initialGrillProgress: Record<string, number> = {};

for (const s of BBQ_SEATS) {
  if (s.initiallyOccupiedByNpc) {
    initialOccupied.add(s.id);
    initialGrillActive[s.tableId] = true;
    initialGrillProgress[s.tableId] = 0.45 + ((s.npcSeed % 5) * 0.08);
  }
}

export const liveBbqState: LiveBbqState = {
  occupiedSeats: initialOccupied,
  vacatedSeatIds: new Set<string>(),
  chasedAwaySeats: new Set<string>(),
  robbedSeats: {},
  shockedUntilByTable: {},
  stolenCountByTable: {},
  extraDishesByTable: {},
  grillActiveByTable: initialGrillActive,
  grillProgressByTable: initialGrillProgress,
  playerAction: 'idle',
  playerActionUntil: 0,
  playerActionUntilMs: 0,
  playerActionTableId: null,
  stolenFoodBites: 0,
  version: 0
};

export function isPointInsideBbq(x: number, z: number): boolean {
  return x >= -46.5 && x <= -18.8 && z >= -53.0 && z <= -38.0;
}
