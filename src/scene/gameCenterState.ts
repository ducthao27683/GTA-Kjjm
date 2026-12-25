/**
 * Shared GAME CENTER Arcade Machines, Royal-Blue Round Chrome Stools & Token Bar configuration.
 * - Token Bar ("Quầy bán Xèng"): 5.000đ / 1 Xèng (1 Xèng = 100 Xu in Fish Shooting 3D, or 1 round in Gun / Claw)
 * - Every playable arcade machine has a dedicated Royal-Blue Round Chrome Stool in front of it:
 *   * 2 Fish Shooting Tables × 4 Stools = 8 Seats
 *   * 3 Gun Shooting Cabinets × 1 Stool = 3 Seats
 *   * 2 3D Claw Machine Cabinets × 1 Stool = 2 Seats
 * - Rule: Player MUST sit on the stool first ("Ngồi ghế") before "Đút Xèng" appears!
 */

export const ARCADE_TOKEN_PRICE_VND = 5000;
export const FISH_COINS_PER_TOKEN = 1000;
export const MIN_TOKEN_PURCHASE_QTY = 50;
export const MAX_TOKEN_PURCHASE_QTY = 5000;
export const FISH_TOPUP_TOKENS_STEP = 10;

/** Calibrated top-cushion heights (meters) for Royal-Blue Round Pneumatic Chrome Stools */
export const FISH_STOOL_SEAT_Y = 0.55;
export const GUN_STOOL_SEAT_Y = 0.74;
export const CLAW_STOOL_SEAT_Y = 0.78;
export const BAR_STOOL_SEAT_Y = 0.74;
export const BAR_COUNTER_TOP_Y = 1.06;

export const TOKEN_BAR_STATION = {
  x: 33.0,
  z: -48.2,
  interactRadius: 5.2
} as const;

export const BILLIARDS_TABLE_STATION = {
  x: 33.0,
  z: -43.2,
  halfSpanX: 1.87,
  halfSpanZ: 1.06,
  interactPad: 1.74
} as const;

export function isPlayerNearBilliardsTable(px: number, pz: number): boolean {
  const dx = Math.max(0, Math.abs(px - BILLIARDS_TABLE_STATION.x) - BILLIARDS_TABLE_STATION.halfSpanX);
  const dz = Math.max(0, Math.abs(pz - BILLIARDS_TABLE_STATION.z) - BILLIARDS_TABLE_STATION.halfSpanZ);
  return Math.hypot(dx, dz) <= BILLIARDS_TABLE_STATION.interactPad;
}

export type ArcadeMachineKind = 'fish' | 'gun' | 'claw' | 'bar';

export interface BarDrinkDef {
  id: string;
  name: string;
  priceVnd: number;
  liquidColor: string;
  glassKind: 'cocktail' | 'tall' | 'beer' | 'mug';
  emoji: string;
}

export const BAR_DRINK_MENU: readonly BarDrinkDef[] = [
  { id: 'jade-cocktail', name: 'Cocktail Ngọc Bích', priceVnd: 85000, liquidColor: '#10b981', glassKind: 'cocktail', emoji: '🍸' },
  { id: 'mojito-mint', name: 'Mojito Bạc Hà', priceVnd: 65000, liquidColor: '#34d399', glassKind: 'tall', emoji: '🍹' },
  { id: 'draft-beer', name: 'Bia Tươi Lạnh', priceVnd: 55000, liquidColor: '#f59e0b', glassKind: 'beer', emoji: '🍺' },
  { id: 'peach-tea', name: 'Trà Đào Cam Sả', priceVnd: 49000, liquidColor: '#fb923c', glassKind: 'tall', emoji: '🧋' },
  { id: 'rose-mocktail', name: 'Mocktail Dâu Hồng', priceVnd: 69000, liquidColor: '#f43f5e', glassKind: 'cocktail', emoji: '🍷' },
  { id: 'iced-espresso', name: 'Espresso Đá', priceVnd: 45000, liquidColor: '#451a03', glassKind: 'mug', emoji: '☕' }
];

export interface PlacedBarDrink {
  seatId: string;
  drink: BarDrinkDef;
  x: number;
  z: number;
}

const barDrinkListeners = new Set<() => void>();
export const liveBarDrinksState = {
  version: 0,
  drinksBySeat: {} as Record<string, PlacedBarDrink>
};

export function subscribeBarDrinks(cb: () => void): () => void {
  barDrinkListeners.add(cb);
  return () => {
    barDrinkListeners.delete(cb);
  };
}

export function placeBarDrinkOnCounter(seatId: string, drink: BarDrinkDef, x: number, z: number): void {
  liveBarDrinksState.drinksBySeat = {
    ...liveBarDrinksState.drinksBySeat,
    [seatId]: { seatId, drink, x, z }
  };
  liveBarDrinksState.version += 1;
  barDrinkListeners.forEach((fn) => fn());
}

/** 5 Luxury Velvet Bar Stools lined up in front of the new Jade-Onyx Bar Counter (X = 31..35, Z = -48.32) */
export const BAR_STOOL_SEATS: readonly ArcadeMachineSeatDef[] = [-2.0, -1.0, 0.0, 1.0, 2.0].map(
  (dx, idx): ArcadeMachineSeatDef => ({
    id: `bar-stool-${idx + 1}`,
    machineKind: 'bar',
    machineId: 'luxury-jade-bar',
    machineLabel: `Quầy Bar #${idx + 1}`,
    seatLabel: `Ghế Bar ${idx + 1}`,
    seatX: 33.0 + dx,
    seatZ: -48.32,
    seatY: BAR_STOOL_SEAT_Y,
    facingRotY: Math.PI,
    exitX: 33.0 + dx,
    exitZ: -47.58
  })
);

export interface ArcadeMachineSeatDef {
  id: string;
  machineKind: ArcadeMachineKind;
  machineId: string;
  machineLabel: string;
  seatLabel: string;
  seatX: number;
  seatZ: number;
  /** Stool seat surface Y (meters) */
  seatY: number;
  /** Facing yaw (radians) looking directly at the arcade screen/console */
  facingRotY: number;
  /** Safe standing exit coordinate slightly behind the stool */
  exitX: number;
  exitZ: number;
}

export interface FishArcadeSeatDef {
  id: string;
  tableId: 'fish-table-1' | 'fish-table-2';
  tableLabel: string;
  seatLabel: string;
  seatX: number;
  seatZ: number;
  seatY: number;
  facingRotY: number;
  exitX: number;
  exitZ: number;
}

export interface FishArcadeTableDef {
  id: 'fish-table-1' | 'fish-table-2';
  label: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  accentPrimary: string;
  accentSecondary: string;
}

export const FISH_ARCADE_TABLES: readonly FishArcadeTableDef[] = [
  {
    id: 'fish-table-1',
    label: 'Máy Bắn Cá #1 (Khu Tây)',
    x: 20.8,
    z: -42.5,
    halfW: 1.82,
    halfD: 1.24,
    accentPrimary: '#38bdf8',
    accentSecondary: '#ec4899'
  },
  {
    id: 'fish-table-2',
    label: 'Máy Bắn Cá #2 (Khu Đông)',
    x: 45.6,
    z: -41.6,
    halfW: 1.82,
    halfD: 1.24,
    accentPrimary: '#facc15',
    accentSecondary: '#22d3ee'
  }
];

function buildSeatsForTable(t: FishArcadeTableDef): FishArcadeSeatDef[] {
  const seatY = FISH_STOOL_SEAT_Y;
  const southZ = t.z + 1.72;
  const northZ = t.z - 1.72;
  return [
    {
      id: `${t.id}-seat-1`,
      tableId: t.id,
      tableLabel: t.label,
      seatLabel: 'Ghế 1',
      seatX: t.x - 0.78,
      seatZ: southZ,
      seatY,
      facingRotY: Math.PI,
      exitX: t.x - 0.78,
      exitZ: southZ + 0.65
    },
    {
      id: `${t.id}-seat-2`,
      tableId: t.id,
      tableLabel: t.label,
      seatLabel: 'Ghế 2',
      seatX: t.x + 0.78,
      seatZ: southZ,
      seatY,
      facingRotY: Math.PI,
      exitX: t.x + 0.78,
      exitZ: southZ + 0.65
    },
    {
      id: `${t.id}-seat-3`,
      tableId: t.id,
      tableLabel: t.label,
      seatLabel: 'Ghế 3',
      seatX: t.x - 0.78,
      seatZ: northZ,
      seatY,
      facingRotY: 0,
      exitX: t.x - 0.78,
      exitZ: northZ - 0.65
    },
    {
      id: `${t.id}-seat-4`,
      tableId: t.id,
      tableLabel: t.label,
      seatLabel: 'Ghế 4',
      seatX: t.x + 0.78,
      seatZ: northZ,
      seatY,
      facingRotY: 0,
      exitX: t.x + 0.78,
      exitZ: northZ - 0.65
    }
  ];
}

export const FISH_ARCADE_SEATS: readonly FishArcadeSeatDef[] = FISH_ARCADE_TABLES.flatMap(buildSeatsForTable);

export interface SeatedFishCustomerNpcDef {
  npcId: string;
  name: string;
  tableId: 'fish-table-1' | 'fish-table-2';
  seatId: string;
  /** 0..3 local station index on that fish table */
  stationIndex: 0 | 1 | 2 | 3;
  seed: number;
  gender: 'female' | 'male';
  hairStyle: 'long_straight' | 'ponytail_neat' | 'shoulder_layered' | 'low_bun' | 'short_male';
  outfitKindOverride: 'male_casual_shirt' | 'wrap_dress' | 'skirt_blouse' | 'streetwear_oversize' | 'wide_trousers';
  topColorOverride: string;
  bottomColorOverride: string;
  shoeColorOverride: string;
}

const CUSTOMER_NPC_POOL: ReadonlyArray<Omit<SeatedFishCustomerNpcDef, 'tableId' | 'seatId' | 'stationIndex'>> = [
  {
    npcId: 'fish_npc_bao',
    name: 'Quốc Bảo',
    seed: 4101,
    gender: 'male',
    hairStyle: 'short_male',
    outfitKindOverride: 'male_casual_shirt',
    topColorOverride: '#38bdf8',
    bottomColorOverride: '#475569',
    shoeColorOverride: '#f8fafc'
  },
  {
    npcId: 'fish_npc_vy',
    name: 'Thảo Vy',
    seed: 4102,
    gender: 'female',
    hairStyle: 'long_straight',
    outfitKindOverride: 'skirt_blouse',
    topColorOverride: '#f472b6',
    bottomColorOverride: '#fdf2f8',
    shoeColorOverride: '#e11d48'
  },
  {
    npcId: 'fish_npc_nam',
    name: 'Hoàng Nam',
    seed: 4309,
    gender: 'male',
    hairStyle: 'short_male',
    outfitKindOverride: 'streetwear_oversize',
    topColorOverride: '#facc15',
    bottomColorOverride: '#1e293b',
    shoeColorOverride: '#ffffff'
  },
  {
    npcId: 'fish_npc_linh',
    name: 'Khánh Linh',
    seed: 4205,
    gender: 'female',
    hairStyle: 'ponytail_neat',
    outfitKindOverride: 'wide_trousers',
    topColorOverride: '#a855f7',
    bottomColorOverride: '#f1f5f9',
    shoeColorOverride: '#0f172a'
  },
  {
    npcId: 'fish_npc_minh',
    name: 'Tuấn Minh',
    seed: 4412,
    gender: 'male',
    hairStyle: 'short_male',
    outfitKindOverride: 'male_casual_shirt',
    topColorOverride: '#34d399',
    bottomColorOverride: '#334155',
    shoeColorOverride: '#f8fafc'
  },
  {
    npcId: 'fish_npc_ngoc',
    name: 'Bảo Ngọc',
    seed: 4518,
    gender: 'female',
    hairStyle: 'shoulder_layered',
    outfitKindOverride: 'wrap_dress',
    topColorOverride: '#fb7185',
    bottomColorOverride: '#ffe4e6',
    shoeColorOverride: '#be123c'
  }
];

function createSessionRandomSeatedFishNpcs(): Record<string, SeatedFishCustomerNpcDef> {
  const result: Record<string, SeatedFishCustomerNpcDef> = {};
  const shuffledPool = [...CUSTOMER_NPC_POOL].sort(() => Math.random() - 0.5);
  let poolCursor = 0;

  for (const table of FISH_ARCADE_TABLES) {
    const tableSeats = FISH_ARCADE_SEATS.filter((s) => s.tableId === table.id);
    const indices: Array<0 | 1 | 2 | 3> = [0, 1, 2, 3];
    // Shuffle 4 seat positions and pick 2 random stools for customer NPCs (leaving 2 open for Kjjm!)
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }
    const chosen = [indices[0], indices[1]];
    for (const stIdx of chosen) {
      const seat = tableSeats[stIdx];
      const tpl = shuffledPool[poolCursor % shuffledPool.length];
      poolCursor += 1;
      result[seat.id] = {
        ...tpl,
        tableId: table.id,
        seatId: seat.id,
        stationIndex: stIdx
      };
    }
  }
  return result;
}

export const FISH_TABLE_SEATED_NPCS: Readonly<Record<string, SeatedFishCustomerNpcDef>> =
  createSessionRandomSeatedFishNpcs();

export function isArcadeSeatOccupiedByNpc(seatId: string | null): boolean {
  if (!seatId) return false;
  return Boolean(FISH_TABLE_SEATED_NPCS[seatId]);
}

export function getSeatedNpcsForFishTable(
  tableId: 'fish-table-1' | 'fish-table-2'
): SeatedFishCustomerNpcDef[] {
  return Object.values(FISH_TABLE_SEATED_NPCS).filter((n) => n.tableId === tableId);
}

export function getFishArcadeSeatById(seatId: string | null): FishArcadeSeatDef | null {
  if (!seatId) return null;
  return FISH_ARCADE_SEATS.find((s) => s.id === seatId) ?? null;
}

export function findNearestFishArcadeSeat(x: number, z: number, maxDist = 2.0): FishArcadeSeatDef | null {
  let best: FishArcadeSeatDef | null = null;
  let bestD2 = maxDist * maxDist;
  for (const seat of FISH_ARCADE_SEATS) {
    if (isArcadeSeatOccupiedByNpc(seat.id)) continue;
    const dx = x - seat.seatX;
    const dz = z - seat.seatZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = seat;
    }
  }
  return best;
}

export function isNearTokenBar(x: number, z: number): boolean {
  const dx = x - TOKEN_BAR_STATION.x;
  const dz = z - TOKEN_BAR_STATION.z;
  return dx * dx + dz * dz <= TOKEN_BAR_STATION.interactRadius * TOKEN_BAR_STATION.interactRadius;
}

export type GunCabinetMode = 'xshot_pink_pistol' | 'gun_strike_turret' | 'ar_sniper';

export interface GunArcadeCabinetDef {
  id: string;
  label: string;
  mode: GunCabinetMode;
  x: number;
  z: number;
  seatX: number;
  seatZ: number;
  interactX: number;
  interactZ: number;
  accentColor: string;
}

export const GUN_ARCADE_CABINETS: readonly GunArcadeCabinetDef[] = [
  {
    id: 'gun-cabinet-1',
    label: 'X-SHOT · Top Gun (Súng Lục Hồng)',
    mode: 'xshot_pink_pistol',
    x: 41.6,
    z: -46.1,
    seatX: 41.6,
    seatZ: -44.78,
    interactX: 41.6,
    interactZ: -44.78,
    accentColor: '#ec4899'
  },
  {
    id: 'gun-cabinet-2',
    label: 'Gun Strike · Fruit Blaster',
    mode: 'gun_strike_turret',
    x: 45.6,
    z: -46.1,
    seatX: 45.6,
    seatZ: -44.78,
    interactX: 45.6,
    interactZ: -44.78,
    accentColor: '#22d3ee'
  },
  {
    id: 'gun-cabinet-3',
    label: 'AR Sniper · Súng Trường Ngắm',
    mode: 'ar_sniper',
    x: 49.6,
    z: -46.1,
    seatX: 49.6,
    seatZ: -44.74,
    interactX: 49.6,
    interactZ: -44.74,
    accentColor: '#3b82f6'
  }
];

export function getGunCabinetById(id: string | null): GunArcadeCabinetDef | null {
  if (!id) return null;
  return GUN_ARCADE_CABINETS.find((c) => c.id === id) ?? null;
}

export function findNearestGunCabinet(x: number, z: number, maxDist = 2.1): GunArcadeCabinetDef | null {
  let best: GunArcadeCabinetDef | null = null;
  let bestD2 = maxDist * maxDist;
  for (const cab of GUN_ARCADE_CABINETS) {
    const dx = x - cab.seatX;
    const dz = z - cab.seatZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = cab;
    }
  }
  return best;
}

export interface ClawMachineZoneDef {
  id: string;
  label: string;
  theme: 'ahoo_pink' | 'doll_park_cyan';
  x: number;
  z: number;
  seatX: number;
  seatZ: number;
  interactRadius: number;
}

export const CLAW_MACHINE_ZONES: readonly ClawMachineZoneDef[] = [
  {
    id: 'claw-zone-1',
    label: 'Gắp Thú AHOO · Cute Bears',
    theme: 'ahoo_pink',
    x: 17.5,
    z: -48.8,
    seatX: 17.42,
    seatZ: -47.34,
    interactRadius: 2.25
  },
  {
    id: 'claw-zone-2',
    label: 'Gắp Thú Doll Park · Neon',
    theme: 'doll_park_cyan',
    x: 23.9,
    z: -48.8,
    seatX: 23.82,
    seatZ: -47.34,
    interactRadius: 2.25
  }
];

export function getClawZoneById(id: string | null): ClawMachineZoneDef | null {
  if (!id) return null;
  return CLAW_MACHINE_ZONES.find((z) => z.id === id) ?? null;
}

export function findNearestClawZone(x: number, z: number): ClawMachineZoneDef | null {
  let best: ClawMachineZoneDef | null = null;
  let bestD2 = Infinity;
  for (const zone of CLAW_MACHINE_ZONES) {
    const dx = x - zone.seatX;
    const dz = z - zone.seatZ;
    const d2 = dx * dx + dz * dz;
    if (d2 <= zone.interactRadius * zone.interactRadius && d2 < bestD2) {
      bestD2 = d2;
      best = zone;
    }
  }
  return best;
}

/**
 * Unified list of all 13 playable Royal-Blue Round Chrome Arcade Stools in GAME CENTER.
 */
export const ALL_ARCADE_MACHINE_SEATS: readonly ArcadeMachineSeatDef[] = [
  ...FISH_ARCADE_SEATS.map(
    (s): ArcadeMachineSeatDef => ({
      id: s.id,
      machineKind: 'fish',
      machineId: s.tableId,
      machineLabel: s.tableLabel,
      seatLabel: s.seatLabel,
      seatX: s.seatX,
      seatZ: s.seatZ,
      seatY: s.seatY,
      facingRotY: s.facingRotY,
      exitX: s.exitX,
      exitZ: s.exitZ
    })
  ),
  ...GUN_ARCADE_CABINETS.map(
    (c): ArcadeMachineSeatDef => ({
      id: `${c.id}-seat`,
      machineKind: 'gun',
      machineId: c.id,
      machineLabel: c.label,
      seatLabel: 'Ghế đôn xanh',
      seatX: c.seatX,
      seatZ: c.seatZ,
      seatY: GUN_STOOL_SEAT_Y,
      facingRotY: Math.PI,
      exitX: c.seatX,
      exitZ: c.seatZ + 0.66
    })
  ),
  ...CLAW_MACHINE_ZONES.map(
    (z): ArcadeMachineSeatDef => ({
      id: `${z.id}-seat`,
      machineKind: 'claw',
      machineId: z.id,
      machineLabel: z.label,
      seatLabel: 'Ghế đôn xanh',
      seatX: z.seatX,
      seatZ: z.seatZ,
      seatY: CLAW_STOOL_SEAT_Y,
      facingRotY: Math.PI,
      exitX: z.seatX,
      exitZ: z.seatZ + 0.66
    })
  ),
  ...BAR_STOOL_SEATS
];

export function getArcadeMachineSeatById(seatId: string | null): ArcadeMachineSeatDef | null {
  if (!seatId) return null;
  return ALL_ARCADE_MACHINE_SEATS.find((s) => s.id === seatId) ?? null;
}

export function findNearestArcadeMachineSeat(
  x: number,
  z: number,
  maxDist = 1.95
): ArcadeMachineSeatDef | null {
  let best: ArcadeMachineSeatDef | null = null;
  let bestD2 = maxDist * maxDist;
  for (const seat of ALL_ARCADE_MACHINE_SEATS) {
    if (isArcadeSeatOccupiedByNpc(seat.id)) continue;
    const dx = x - seat.seatX;
    const dz = z - seat.seatZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = seat;
    }
  }
  return best;
}

/**
 * Returns up to `maxCount` (default 3) unoccupied nearby Game Center seats sorted by distance,
 * so standing near 2–3 seats shows 2–3 dedicated sit buttons with short game names.
 */
export function findNearbyArcadeMachineSeats(
  x: number,
  z: number,
  maxDist = 2.65,
  maxCount = 3
): ArcadeMachineSeatDef[] {
  const maxD2 = maxDist * maxDist;
  const hits: Array<{ seat: ArcadeMachineSeatDef; d2: number }> = [];
  for (const seat of ALL_ARCADE_MACHINE_SEATS) {
    if (isArcadeSeatOccupiedByNpc(seat.id)) continue;
    const dx = x - seat.seatX;
    const dz = z - seat.seatZ;
    const d2 = dx * dx + dz * dz;
    if (d2 <= maxD2) {
      hits.push({ seat, d2 });
    }
  }
  hits.sort((a, b) => a.d2 - b.d2);
  return hits.slice(0, maxCount).map((h) => h.seat);
}

/** Short, concise abbreviated game label shown under the sit icon in Game Center */
export function getShortArcadeGameLabel(seat: ArcadeMachineSeatDef): string {
  if (seat.machineKind === 'fish') {
    const num = seat.seatLabel.replace(/\D+/g, '');
    return num ? `Bắn cá ${num}` : 'Bắn cá';
  }
  if (seat.machineKind === 'gun') {
    const low = seat.machineLabel.toLowerCase();
    if (low.includes('x-shot')) return 'X-Shot';
    if (low.includes('sniper')) return 'Sniper';
    return 'Gun Strike';
  }
  if (seat.machineKind === 'claw') {
    const idx = seat.machineId.endsWith('2') ? ' 2' : ' 1';
    return `Gắp thú${idx}`;
  }
  if (seat.machineKind === 'bar') {
    const num = seat.id.replace(/\D+/g, '');
    return num ? `Bar ${num}` : 'Quầy Bar';
  }
  return seat.machineLabel.slice(0, 10);
}

export interface WonPlushieItem {
  uid: string;
  speciesId: string;
  name: string;
  emoji: string;
  color: string;
  wonAt: number;
}
