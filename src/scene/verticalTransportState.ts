/**
 * Shared runtime state & geometry helpers for:
 * 1. Floor 2 walkable slab clamping (`Y = 5.17m`)
 * 2. Interactive Twin Panoramic Glass Elevator (Cabin A player-controlled + NPC co-riders)
 * 3. Interactive Dual Moving Escalators (auto-ride up/down without pressing any button)
 * 4. Central Fountain diverse bench seats & NPC seat-stealing ("cướp chỗ ngồi")
 */

export const FLOOR2_DECK_Y = 5.87;
export const FLOOR4_DECK_Y = 18.2;

export type BuildingFloor = 1 | 2 | 4;

export function getFloorElevationY(floor: BuildingFloor): number {
  if (floor === 4) return FLOOR4_DECK_Y;
  if (floor === 2) return FLOOR2_DECK_Y;
  return 0;
}

export interface WalkRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Exact Floor 2 walkable slabs matching AtriumArchitecture.tsx (Y = 5.65, h = 0.44 -> top Y = 5.87).
 * Kept inset ~0.35m from outer walls & 1.0m glass balustrades via margin checks.
 */
export const FLOOR2_WALKABLE_RECTS: readonly WalkRect[] = [
  // A. North Unified Slab (Z ∈ [-63, -28])
  { minX: -62.5, maxX: 62.5, minZ: -62.5, maxZ: -28.0 },
  // B. South Unified Slab (Z ∈ [+28, +63])
  { minX: -62.5, maxX: 62.5, minZ: 28.0, maxZ: 62.5 },
  // C. West Perimeter Slab (10m West walkway X ∈ [-63, -53])
  { minX: -62.5, maxX: -53.0, minZ: -28.2, maxZ: 28.2 },
  // D. East Perimeter Slab (10m East walkway X ∈ [+53, +63])
  { minX: 53.0, maxX: 62.5, minZ: -28.2, maxZ: 28.2 },
  // E. West Car-Showcase Slab (X ∈ [-53, -27.4], Z ∈ [-13, +13]) — generous overlap with West Elevator Apron
  { minX: -53.2, maxX: -27.4, minZ: -13.0, maxZ: 13.0 },
  // F. West Elevator Protrusion Slab (wrapping shaft at X ∈ [-20.85, -16.15], Z ∈ [-2.55, 2.55])
  { minX: -28.8, maxX: -20.85, minZ: -4.25, maxZ: 4.25 },
  { minX: -21.0, maxX: -16.0, minZ: -4.25, maxZ: -2.55 },
  { minX: -21.0, maxX: -16.0, minZ: 2.55, maxZ: 4.25 },
  { minX: -16.25, maxX: -14.05, minZ: -4.25, maxZ: 4.25 },
  // G. East Escalator Top Landing Slab (flush with Escalator top at X = 29.5..30.55 to X = +53.2)
  { minX: 29.4, maxX: 53.2, minZ: -13.0, maxZ: 13.0 },
  // H. Expanded 10m Vertical Chessboard Matrix Corridors (X ∈ [-38, -28] and [+28, +38])
  { minX: -38.0, maxX: -28.0, minZ: -28.2, maxZ: -12.8 },
  { minX: -38.0, maxX: -28.0, minZ: 12.8, maxZ: 28.2 },
  { minX: 28.0, maxX: 38.0, minZ: -28.2, maxZ: -12.8 }
];

/** Cabin A interior walkable rect matching full-shaft snug cabin (X ∈ [-20.72, -16.28], Z ∈ [-2.36, -0.16]) */
export const ELEVATOR_CABIN_A_RECT: WalkRect = {
  minX: -20.72,
  maxX: -16.28,
  minZ: -2.36,
  maxZ: -0.16
};

/** Strictly inside Cabin A (between West doorway X = -20.66 and East doorway X = -16.34) */
export function isPointInsideElevatorCabinA(x: number, z: number): boolean {
  return x >= -20.66 && x <= -16.34 && z >= -2.36 && z <= -0.16;
}

export function isPointOnFloor2Walkable(x: number, z: number, allowCabinA: boolean): boolean {
  for (let i = 0; i < FLOOR2_WALKABLE_RECTS.length; i++) {
    const r = FLOOR2_WALKABLE_RECTS[i];
    if (x >= r.minX + 0.28 && x <= r.maxX - 0.28 && z >= r.minZ + 0.28 && z <= r.maxZ - 0.28) {
      return true;
    }
  }
  if (allowCabinA) {
    // Wide seamless bridge across BOTH West (-X) and East (+X) doorways of Cabin A on Floor 2!
    if (
      x >= ELEVATOR_CABIN_A_RECT.minX - 1.05 &&
      x <= ELEVATOR_CABIN_A_RECT.maxX + 1.05 &&
      z >= ELEVATOR_CABIN_A_RECT.minZ - 0.08 &&
      z <= ELEVATOR_CABIN_A_RECT.maxZ + 0.08
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Slides movement smoothly along Floor 2 balustrades and elevator shaft walls so the player
 * can freely explore all Floor 2 decks without ever walking off an atrium void edge.
 */
export function resolveFloor2Position(
  curX: number,
  curZ: number,
  nextX: number,
  nextZ: number,
  allowCabinA: boolean
): [number, number] {
  if (isPointOnFloor2Walkable(nextX, nextZ, allowCabinA)) {
    return [nextX, nextZ];
  }
  if (isPointOnFloor2Walkable(nextX, curZ, allowCabinA)) {
    return [nextX, curZ];
  }
  if (isPointOnFloor2Walkable(curX, nextZ, allowCabinA)) {
    return [curX, nextZ];
  }
  return [curX, curZ];
}

/**
 * Floor 4 Luxury Residence Level walkable slab (Y = 18.20m):
 * - Elevator shaft (X ∈ [-21.06, -15.92]) is completely enclosed by architectural walls on Floor 4,
 *   opening ONLY via Cabin A's single East steel+glass doorway (Z ∈ [-1.98, -0.54]) straight out into
 *   the Grand East-West Luxury Penthouse Corridor (X ∈ [-15.92, +18.5], Z ∈ [-3.08, +3.08]).
 */
export const FLOOR4_WALKABLE_RECTS: readonly WalkRect[] = [
  // Continuous Elevator Lobby & Luxury Penthouse Corridor leading straight East from the elevator door
  { minX: -15.92, maxX: 18.5, minZ: -3.08, maxZ: 3.08 }
];

export const FLOOR4_CENTER_PLANTER_XS = [-10.9, -6.4, -1.9, 2.6, 7.1, 11.6, 16.1] as const;

export function isPointOnFloor4Walkable(x: number, z: number, allowCabinA: boolean): boolean {
  // Prevent clipping through the center row of black-pedestal planters along Z = 0
  if (Math.abs(z) < 0.56) {
    for (let p = 0; p < FLOOR4_CENTER_PLANTER_XS.length; p++) {
      const dx = x - FLOOR4_CENTER_PLANTER_XS[p];
      if (dx * dx + z * z < 0.46 * 0.46) {
        return false;
      }
    }
  }
  // Prevent clipping through the 4 corner accent planters at (-15.34, ±2.64) and (17.72, ±2.64)
  if (Math.abs(z) > 2.15) {
    for (const cx of [-15.34, 17.72] as const) {
      for (const cz of [-2.64, 2.64] as const) {
        if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < 0.38 * 0.38) {
          return false;
        }
      }
    }
  }
  for (let i = 0; i < FLOOR4_WALKABLE_RECTS.length; i++) {
    const r = FLOOR4_WALKABLE_RECTS[i];
    if (x >= r.minX + 0.26 && x <= r.maxX - 0.28 && z >= r.minZ + 0.28 && z <= r.maxZ - 0.28) {
      return true;
    }
  }
  if (allowCabinA) {
    // Pass smoothly through the single East steel+glass elevator doorway (X ∈ [-16.35, -15.60], Z ∈ [-1.98, -0.54])
    if (x >= -16.40 && x <= -15.60 && z >= -1.74 && z <= -0.78) {
      return true;
    }
    // Inside Cabin A on Floor 4: strictly blocked on the West back wall (no West exit on Floor 4!)
    if (
      x >= ELEVATOR_CABIN_A_RECT.minX + 0.24 &&
      x <= ELEVATOR_CABIN_A_RECT.maxX + 0.15 &&
      z >= ELEVATOR_CABIN_A_RECT.minZ + 0.16 &&
      z <= ELEVATOR_CABIN_A_RECT.maxZ - 0.16
    ) {
      return true;
    }
  }
  return false;
}

export function resolveFloor4Position(
  curX: number,
  curZ: number,
  nextX: number,
  nextZ: number,
  allowCabinA: boolean
): [number, number] {
  if (isPointOnFloor4Walkable(nextX, nextZ, allowCabinA)) {
    return [nextX, nextZ];
  }
  if (isPointOnFloor4Walkable(nextX, curZ, allowCabinA)) {
    return [nextX, curZ];
  }
  if (isPointOnFloor4Walkable(curX, nextZ, allowCabinA)) {
    return [curX, nextZ];
  }
  return [curX, curZ];
}

/* ============================================================================
   INTERACTIVE ELEVATOR RUNTIME STATE (CABIN A = PLAYER INTERACTIVE NORTH BAY)
   ============================================================================ */

export type ElevatorPhase =
  | 'idle_closed'
  | 'doors_opening'
  | 'doors_open'
  | 'doors_closing'
  | 'moving';

export interface LiveElevatorState {
  currentFloor: BuildingFloor;
  targetFloor: BuildingFloor;
  /** Cabin floor elevation in world meters (0.0 on Floor 1, 5.87 on Floor 2, 18.20 on Floor 4) */
  cabinY: number;
  /** 0 = fully closed, 1 = fully open */
  doorOpen: number;
  phase: ElevatorPhase;
  /** Seconds remaining before auto-closing doors if player doesn't press Up/Down */
  dwellTimer: number;
  /** True when player is standing inside Cabin A */
  playerInside: boolean;
  /** Non-null (1, 2, or 4) when player stands right outside Elevator A call panel */
  playerNearCallFloor: BuildingFloor | null;
  /** Incremented on state transitions for lightweight HUD sync */
  version: number;
}

export const liveElevatorState: LiveElevatorState = {
  currentFloor: 1,
  targetFloor: 1,
  cabinY: 0,
  doorOpen: 0,
  phase: 'idle_closed',
  dwellTimer: 0,
  playerInside: false,
  playerNearCallFloor: null,
  version: 0
};

export function callElevatorToFloor(floor: BuildingFloor): void {
  const st = liveElevatorState;
  st.targetFloor = floor;
  const targetY = getFloorElevationY(floor);
  const alreadyAtFloor = Math.abs(st.cabinY - targetY) < 0.08;
  if (alreadyAtFloor) {
    st.currentFloor = floor;
    st.cabinY = targetY;
    if (st.phase === 'doors_open') {
      st.dwellTimer = 12.0;
    } else if (st.phase !== 'doors_opening') {
      st.phase = 'doors_opening';
      st.dwellTimer = 12.0;
    }
  } else {
    if (st.doorOpen > 0.05) {
      st.phase = 'doors_closing';
    } else {
      st.phase = 'moving';
    }
  }
  st.version += 1;
}

export function commandElevatorGoTo(floor: BuildingFloor): void {
  const st = liveElevatorState;
  const targetY = getFloorElevationY(floor);
  if (Math.abs(st.cabinY - targetY) < 0.08) {
    // Already at that floor -> open doors so player can walk out
    st.targetFloor = floor;
    st.phase = 'doors_opening';
    st.dwellTimer = 12.0;
  } else {
    st.targetFloor = floor;
    st.phase = st.doorOpen > 0.04 ? 'doors_closing' : 'moving';
  }
  st.version += 1;
}

export function openElevatorDoorsNow(): void {
  const st = liveElevatorState;
  if (st.phase === 'moving') return;
  st.phase = 'doors_opening';
  st.dwellTimer = 12.0;
  st.version += 1;
}

/* ============================================================================
   INTERACTIVE ESCALATOR CONSTANTS & LIVE STATE
   ============================================================================ */

export const ESCALATOR_STEP_COUNT = 22;
export const ESCALATOR_SPEED = 0.14; // Normalized slope units per second (exact sync between 3D steps & riders)
export const ESCALATOR_RISE_Y = FLOOR2_DECK_Y - 0.28;
export const ESCALATOR_TREAD_TOP_BASE_Y = 0.16; // Exact top surface Y of bright flat horizontal tread at p = 0

export const ESCALATOR_SPEC = {
  centerX: 24.5,
  startX: 19.3, // Bottom landing at Floor 1 (local -5.2)
  endX: 29.7, // Top landing at Floor 2 (local +5.2)
  upTrackZ: -1.14,
  downTrackZ: 1.14,
  trackHalfW: 0.92,
  floor2Y: FLOOR2_DECK_Y,
  stepCount: ESCALATOR_STEP_COUNT,
  speed: ESCALATOR_SPEED,
  riseY: ESCALATOR_RISE_Y,
  treadTopBaseY: ESCALATOR_TREAD_TOP_BASE_Y
} as const;

export const liveEscalatorState = {
  /** Active ride direction when player rides moving escalator up/down */
  riding: null as null | 'up' | 'down',
  /** Normalized progress along slope (0 = Floor 1 bottom, 1 = Floor 2 top), locked to exact bright tread center */
  progress: 0,
  /** Live fractional step-belt phase in [0, 1) synced every frame by DualMovingEscalators */
  beltPhase: 0,
  /** Brief cooldown after dismounting so player doesn't immediately re-trigger */
  cooldownUntilMs: 0,
  /** Non-null when player stands near Floor 1 bottom ('up') or Floor 2 top ('down') */
  nearbyDirection: null as null | 'up' | 'down'
};

/**
 * Snaps an entry progress `rawU` onto the exact center of the nearest bright horizontal tread
 * for the given live `beltPhase`, ensuring riders NEVER stand on dark vertical risers.
 */
export function snapEscalatorProgressToBrightTread(dir: 'up' | 'down', rawU: number): number {
  const N = ESCALATOR_STEP_COUNT;
  const ph = ((liveEscalatorState.beltPhase % 1) + 1) % 1;
  if (dir === 'up') {
    // UP step i is at p = (i / N + ph) % 1
    const k = Math.round((rawU - ph) * N);
    let p = (k / N + ph) % 1;
    if (p < 0) p += 1;
    if (p > 0.5) p = ((k + 1) / N + ph) % 1;
    return Math.max(0.0, Math.min(0.98, p));
  }
  // DOWN step i is at p = (i / N - ph + 1) % 1
  const k = Math.round((rawU + ph) * N);
  let p = (k / N - ph) % 1;
  if (p < 0) p += 1;
  if (p < 0.5) p = ((k - 1) / N - ph + 1) % 1;
  return Math.max(0.02, Math.min(1.0, p));
}

const escalatorListeners = new Set<() => void>();

export function notifyEscalatorState(): void {
  escalatorListeners.forEach((cb) => cb());
}

export function subscribeEscalatorState(cb: () => void): () => void {
  escalatorListeners.add(cb);
  return () => {
    escalatorListeners.delete(cb);
  };
}

export function startEscalatorRide(dir: 'up' | 'down'): void {
  if (liveEscalatorState.riding !== null) return;
  liveEscalatorState.riding = dir;
  liveEscalatorState.progress = snapEscalatorProgressToBrightTread(dir, dir === 'up' ? 0.03 : 0.97);
  liveEscalatorState.nearbyDirection = null;
  notifyEscalatorState();
}

/* ============================================================================
   CENTRAL FOUNTAIN BENCHES & DIVERSE MULTI-OCCUPANT SEATS
   ============================================================================ */

export interface FountainBenchSpec {
  id: string;
  index: number;
  angle: number;
  x: number;
  z: number;
  rotY: number;
}

export interface FountainBenchSeatSpec {
  id: string;
  benchIndex: number;
  /** Offset along bench local X (-0.82 .. +0.82) */
  seatOff: number;
  worldX: number;
  worldZ: number;
  /** Facing outward away from fountain (matching bench sitting direction) */
  facingYaw: number;
  exitWorldX: number;
  exitWorldZ: number;
  seatHeight: number;
  initiallyOccupiedByNpc: boolean;
  npc?: {
    id: string;
    seed: number;
    gender: 'male' | 'female';
    isChild?: boolean;
    hairStyle: string;
    pose: 'phone' | 'chat' | 'relax' | 'drink';
    bagsCount: number;
    bagColors: string[];
  };
}

export const FOUNTAIN_BENCHES: FountainBenchSpec[] = Array.from({ length: 6 }, (_, i) => {
  const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
  return {
    id: `fountain-bench-${i}`,
    index: i,
    angle,
    x: Math.cos(angle) * 7.25,
    z: Math.sin(angle) * 7.25,
    rotY: -angle + Math.PI / 2
  };
});

interface RawBenchOccupant {
  benchIndex: number;
  slot: string;
  seatOff: number;
  npc?: NonNullable<FountainBenchSeatSpec['npc']>;
}

/**
 * Diverse, natural fountain plaza seating layout:
 * - Bench 0: Family of 3 (Father + Mother + Child sitting together with 3 shopping bags!)
 * - Bench 1: Completely EMPTY (2 open seats ready for player!)
 * - Bench 2: 2 shoppers (Man on phone + Woman resting with coffee & 2 shopping bags)
 * - Bench 3: 1 man relaxing with a shopping bag + 1 empty seat beside him
 * - Bench 4: Completely EMPTY (2 open seats ready for player!)
 * - Bench 5: Mother & young child sitting together with 3 shopping bags
 */
const RAW_FOUNTAIN_SEATS: RawBenchOccupant[] = [
  // Bench 0 — Family of 3 (Man + Kid + Woman) + bags
  {
    benchIndex: 0,
    slot: 'a',
    seatOff: -0.78,
    npc: {
      id: 'fountain_npc_0a',
      seed: 8101,
      gender: 'male',
      hairStyle: 'short_male',
      pose: 'relax',
      bagsCount: 2,
      bagColors: ['#e11d48', '#f59e0b']
    }
  },
  {
    benchIndex: 0,
    slot: 'b',
    seatOff: 0.02,
    npc: {
      id: 'fountain_npc_0b',
      seed: 8102,
      gender: 'male',
      isChild: true,
      hairStyle: 'short_male',
      pose: 'chat',
      bagsCount: 0,
      bagColors: []
    }
  },
  {
    benchIndex: 0,
    slot: 'c',
    seatOff: 0.78,
    npc: {
      id: 'fountain_npc_0c',
      seed: 8103,
      gender: 'female',
      hairStyle: 'long_straight',
      pose: 'chat',
      bagsCount: 2,
      bagColors: ['#ec4899', '#38bdf8']
    }
  },

  // Bench 1 — Completely EMPTY!
  { benchIndex: 1, slot: 'a', seatOff: -0.52 },
  { benchIndex: 1, slot: 'b', seatOff: 0.52 },

  // Bench 2 — 2 shoppers (Man on phone + Woman with shopping bags)
  {
    benchIndex: 2,
    slot: 'a',
    seatOff: -0.62,
    npc: {
      id: 'fountain_npc_2a',
      seed: 8201,
      gender: 'male',
      hairStyle: 'short_male',
      pose: 'phone',
      bagsCount: 1,
      bagColors: ['#0f172a']
    }
  },
  {
    benchIndex: 2,
    slot: 'b',
    seatOff: 0.58,
    npc: {
      id: 'fountain_npc_2b',
      seed: 8202,
      gender: 'female',
      hairStyle: 'shoulder_layered',
      pose: 'drink',
      bagsCount: 2,
      bagColors: ['#a855f7', '#fbbf24']
    }
  },

  // Bench 3 — 1 Man + 1 open seat
  {
    benchIndex: 3,
    slot: 'a',
    seatOff: -0.56,
    npc: {
      id: 'fountain_npc_3a',
      seed: 8301,
      gender: 'male',
      hairStyle: 'short_male',
      pose: 'phone',
      bagsCount: 1,
      bagColors: ['#16a34a']
    }
  },
  { benchIndex: 3, slot: 'b', seatOff: 0.56 },

  // Bench 4 — Completely EMPTY!
  { benchIndex: 4, slot: 'a', seatOff: -0.52 },
  { benchIndex: 4, slot: 'b', seatOff: 0.52 },

  // Bench 5 — Mother & Young Girl + 3 shopping bags
  {
    benchIndex: 5,
    slot: 'a',
    seatOff: -0.55,
    npc: {
      id: 'fountain_npc_5a',
      seed: 8501,
      gender: 'female',
      hairStyle: 'low_bun',
      pose: 'relax',
      bagsCount: 2,
      bagColors: ['#e11d48', '#ffffff']
    }
  },
  {
    benchIndex: 5,
    slot: 'b',
    seatOff: 0.36,
    npc: {
      id: 'fountain_npc_5b',
      seed: 8502,
      gender: 'female',
      isChild: true,
      hairStyle: 'bob_cut',
      pose: 'chat',
      bagsCount: 1,
      bagColors: ['#f472b6']
    }
  }
];

export const FOUNTAIN_BENCH_SEATS: FountainBenchSeatSpec[] = RAW_FOUNTAIN_SEATS.map((raw) => {
  const b = FOUNTAIN_BENCHES[raw.benchIndex];
  const cos = Math.cos(b.rotY);
  const sin = Math.sin(b.rotY);
  // Local (seatOff, 0, 0.04) transformed by rotationY(b.rotY)
  const worldX = b.x + raw.seatOff * cos + 0.04 * sin;
  const worldZ = b.z - raw.seatOff * sin + 0.04 * cos;
  // Facing direction along bench local +Z (outward from fountain)
  const facingYaw = b.rotY;
  // Safe exit point 0.85m forward along outward +Z
  const exitWorldX = b.x + raw.seatOff * cos + 0.88 * sin;
  const exitWorldZ = b.z - raw.seatOff * sin + 0.88 * cos;

  return {
    id: `fbench-${raw.benchIndex}-${raw.slot}`,
    benchIndex: raw.benchIndex,
    seatOff: raw.seatOff,
    worldX,
    worldZ,
    facingYaw,
    exitWorldX,
    exitWorldZ,
    seatHeight: 0.49,
    initiallyOccupiedByNpc: Boolean(raw.npc),
    npc: raw.npc
  };
});

export const liveFountainBenchState = {
  vacatedSeatIds: new Set<string>(),
  version: 0
};

export function isFountainSeatOccupied(seat: FountainBenchSeatSpec): boolean {
  return seat.initiallyOccupiedByNpc && !liveFountainBenchState.vacatedSeatIds.has(seat.id);
}

export function getFountainSeatById(seatId: string | null): FountainBenchSeatSpec | null {
  if (!seatId) return null;
  return FOUNTAIN_BENCH_SEATS.find((s) => s.id === seatId) ?? null;
}
