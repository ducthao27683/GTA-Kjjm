import { SHOP_SHIFT } from './mallLayout';

export type RestroomGender = 'male' | 'female';
export type StallDoorState = 'open' | 'closed' | 'kicked' | 'recovering';

export interface RestroomStallSpec {
  id: string;
  gender: RestroomGender;
  index: number;
  /** Local Z inside MallRestroomInterior (before SHOP_SHIFT.northRowDz) */
  localZ: number;
  /** World X/Z of the porcelain toilet seat center */
  toiletWorldX: number;
  toiletWorldZ: number;
  /** Top height of the contoured porcelain seat ring */
  seatHeight: number;
  /** World yaw facing East (+X, straight toward stall door) */
  seatedYaw: number;
  /** World X/Z directly outside the stall door (for approaching, entering, kicking) */
  doorWorldX: number;
  doorWorldZ: number;
  /** World X/Z where player steps out cleanly after finishing */
  exitWorldX: number;
  exitWorldZ: number;
  /** Whether the stall starts closed with a matching-gender NPC seated inside */
  initiallyOccupied: boolean;
  npcSeed: number;
  npcName: string;
}

export interface RestroomSinkSpec {
  id: string;
  gender: RestroomGender;
  index: number;
  /** Local X/Z of the basin center inside MallRestroomInterior */
  localX: number;
  localZ: number;
  /** World X/Z where the player stands comfortably in front of the faucet */
  standWorldX: number;
  standWorldZ: number;
  /** World X/Z of the basin center */
  basinWorldX: number;
  basinWorldZ: number;
  /** World yaw facing the sink mirror & faucet */
  facingYaw: number;
}

export interface NearbyRestroomAction {
  kind: 'wash_hands' | 'use_toilet' | 'kick_door';
  targetId: string;
  gender: RestroomGender;
  label: string;
}

const DZ = SHOP_SHIFT.northRowDz;

export const RESTROOM_STALLS: RestroomStallSpec[] = [
  // ── Men's Restroom (WC NAM: Z_local ∈ [-47.4, -45.9, -44.4]) ──
  {
    id: 'men-stall-0',
    gender: 'male',
    index: 0,
    localZ: -47.4,
    toiletWorldX: -18.24,
    toiletWorldZ: -47.4 + DZ,
    seatHeight: 0.435,
    seatedYaw: Math.PI / 2,
    doorWorldX: -16.58,
    doorWorldZ: -47.4 + DZ,
    exitWorldX: -16.38,
    exitWorldZ: -47.4 + DZ,
    initiallyOccupied: true,
    npcSeed: 701,
    npcName: 'Anh Tuấn'
  },
  {
    id: 'men-stall-1',
    gender: 'male',
    index: 1,
    localZ: -45.9,
    toiletWorldX: -18.24,
    toiletWorldZ: -45.9 + DZ,
    seatHeight: 0.435,
    seatedYaw: Math.PI / 2,
    doorWorldX: -16.58,
    doorWorldZ: -45.9 + DZ,
    exitWorldX: -16.38,
    exitWorldZ: -45.9 + DZ,
    initiallyOccupied: false,
    npcSeed: 702,
    npcName: 'Anh Minh'
  },
  {
    id: 'men-stall-2',
    gender: 'male',
    index: 2,
    localZ: -44.4,
    toiletWorldX: -18.24,
    toiletWorldZ: -44.4 + DZ,
    seatHeight: 0.435,
    seatedYaw: Math.PI / 2,
    doorWorldX: -16.58,
    doorWorldZ: -44.4 + DZ,
    exitWorldX: -16.38,
    exitWorldZ: -44.4 + DZ,
    initiallyOccupied: true,
    npcSeed: 703,
    npcName: 'Chú Hùng'
  },
  // ── Women's Restroom (WC NỮ: Z_local ∈ [-38.2, -36.5, -34.8]) ──
  {
    id: 'women-stall-0',
    gender: 'female',
    index: 0,
    localZ: -38.2,
    toiletWorldX: -18.24,
    toiletWorldZ: -38.2 + DZ,
    seatHeight: 0.435,
    seatedYaw: Math.PI / 2,
    doorWorldX: -16.58,
    doorWorldZ: -38.2 + DZ,
    exitWorldX: -16.38,
    exitWorldZ: -38.2 + DZ,
    initiallyOccupied: false,
    npcSeed: 711,
    npcName: 'Chị Lan'
  },
  {
    id: 'women-stall-1',
    gender: 'female',
    index: 1,
    localZ: -36.5,
    toiletWorldX: -18.24,
    toiletWorldZ: -36.5 + DZ,
    seatHeight: 0.435,
    seatedYaw: Math.PI / 2,
    doorWorldX: -16.58,
    doorWorldZ: -36.5 + DZ,
    exitWorldX: -16.38,
    exitWorldZ: -36.5 + DZ,
    initiallyOccupied: true,
    npcSeed: 712,
    npcName: 'Chị Hương'
  },
  {
    id: 'women-stall-2',
    gender: 'female',
    index: 2,
    localZ: -34.8,
    toiletWorldX: -18.24,
    toiletWorldZ: -34.8 + DZ,
    seatHeight: 0.435,
    seatedYaw: Math.PI / 2,
    doorWorldX: -16.58,
    doorWorldZ: -34.8 + DZ,
    exitWorldX: -16.38,
    exitWorldZ: -34.8 + DZ,
    initiallyOccupied: true,
    npcSeed: 713,
    npcName: 'Em Mai'
  }
];

const SINK_OFFSETS = [-1.15, 0, 1.15] as const;

export const RESTROOM_SINKS: RestroomSinkSpec[] = [
  // Men's vanity centered at X = -16.45, Z_local = -41.48 (player stands on North side facing +Z)
  ...SINK_OFFSETS.map((sx, idx) => ({
    id: `men-sink-${idx}`,
    gender: 'male' as const,
    index: idx,
    localX: -16.45 + sx,
    localZ: -41.48,
    standWorldX: -16.45 + sx,
    standWorldZ: -42.16 + DZ,
    basinWorldX: -16.45 + sx,
    basinWorldZ: -41.48 + DZ,
    facingYaw: 0
  })),
  // Women's vanity centered at X = -16.45, Z_local = -40.52 (player stands on South side facing -Z)
  ...SINK_OFFSETS.map((sx, idx) => ({
    id: `women-sink-${idx}`,
    gender: 'female' as const,
    index: idx,
    localX: -16.45 + sx,
    localZ: -40.52,
    standWorldX: -16.45 + sx,
    standWorldZ: -39.84 + DZ,
    basinWorldX: -16.45 + sx,
    basinWorldZ: -40.52 + DZ,
    facingYaw: Math.PI
  }))
];

export interface StallRuntimeState {
  doorState: StallDoorState;
  /** 0 = fully closed, 1 = wide open (approx 68 deg inward/outward swing) */
  doorOpenProgress: number;
  /** Target door open progress (0 or 1) */
  targetOpenProgress: number;
  /** Timestamp (ms) when door was kicked down */
  kickedAtMs: number;
  /** Timestamp (ms) when stall NPC started standing the broken door back up & closing it */
  recoveryStartedAtMs: number;
  /** Occupied NPC panic state */
  npcPanicking: boolean;
  npcPanicStartedAtMs: number;
}

export interface LiveRestroomState {
  stalls: Record<string, StallRuntimeState>;
  handWash: {
    active: boolean;
    sinkId: string | null;
    startedAtMs: number;
    endsAtMs: number;
    standX: number;
    standZ: number;
    facingYaw: number;
  };
  toiletSession: {
    active: boolean;
    stallId: string | null;
    phase: 'none' | 'entering' | 'seated' | 'exiting';
    phaseStartedAtMs: number;
    startX: number;
    startZ: number;
    doorCloseSfxPlayed: boolean;
  };
  kickDoor: {
    active: boolean;
    stallId: string | null;
    startedAtMs: number;
    standX: number;
    standZ: number;
    facingYaw: number;
    impactApplied: boolean;
  };
}

function buildInitialStalls(): Record<string, StallRuntimeState> {
  const map: Record<string, StallRuntimeState> = {};
  for (const s of RESTROOM_STALLS) {
    map[s.id] = {
      doorState: s.initiallyOccupied ? 'closed' : 'open',
      doorOpenProgress: s.initiallyOccupied ? 0 : 0.72,
      targetOpenProgress: s.initiallyOccupied ? 0 : 0.72,
      kickedAtMs: 0,
      recoveryStartedAtMs: 0,
      npcPanicking: false,
      npcPanicStartedAtMs: 0
    };
  }
  return map;
}

export const liveRestroomState: LiveRestroomState = {
  stalls: buildInitialStalls(),
  handWash: {
    active: false,
    sinkId: null,
    startedAtMs: 0,
    endsAtMs: 0,
    standX: 0,
    standZ: 0,
    facingYaw: 0
  },
  toiletSession: {
    active: false,
    stallId: null,
    phase: 'none',
    phaseStartedAtMs: 0,
    startX: 0,
    startZ: 0,
    doorCloseSfxPlayed: false
  },
  kickDoor: {
    active: false,
    stallId: null,
    startedAtMs: 0,
    standX: 0,
    standZ: 0,
    facingYaw: -Math.PI / 2,
    impactApplied: false
  }
};

export function getRestroomStallById(id: string | null | undefined): RestroomStallSpec | null {
  if (!id) return null;
  return RESTROOM_STALLS.find((s) => s.id === id) ?? null;
}

export function getRestroomSinkById(id: string | null | undefined): RestroomSinkSpec | null {
  if (!id) return null;
  return RESTROOM_SINKS.find((s) => s.id === id) ?? null;
}

/**
 * Finds the closest contextual restroom interaction (sink hand-wash, open stall toilet, or closed stall door kick)
 * strictly when the player is inside the restroom interior zone.
 */
export function findNearbyRestroomAction(px: number, pz: number): NearbyRestroomAction | null {
  // Fast bounding check for WC interior (X ∈ [-18.9, -13.1], Z ∈ [-48.5+DZ, -33.5+DZ])
  if (px < -19.0 || px > -13.1 || pz < -48.6 + DZ || pz > -33.4 + DZ) {
    return null;
  }

  // Respect the central Men/Women divider at Z = -41.0 + DZ so you only interact with fixtures on your side!
  const playerIsMaleSide = pz < -41.0 + DZ;

  let bestAction: NearbyRestroomAction | null = null;
  let bestDist = Infinity;

  // 1. Check nearby stall doors (open -> Đi vệ sinh, closed -> Đạp cửa)
  for (const stall of RESTROOM_STALLS) {
    if ((stall.gender === 'male') !== playerIsMaleSide) continue;
    const rt = liveRestroomState.stalls[stall.id];
    if (!rt || rt.doorState === 'kicked' || rt.doorState === 'recovering') continue;

    const d = Math.hypot(px - stall.doorWorldX, pz - stall.doorWorldZ);
    if (d < 1.25 && d < bestDist) {
      bestDist = d;
      if (rt.doorState === 'open') {
        bestAction = {
          kind: 'use_toilet',
          targetId: stall.id,
          gender: stall.gender,
          label: 'Đi vệ sinh'
        };
      } else {
        bestAction = {
          kind: 'kick_door',
          targetId: stall.id,
          gender: stall.gender,
          label: 'Đạp cửa'
        };
      }
    }
  }

  // 2. Check nearby hand-wash sinks (standing near vanity row)
  for (const sink of RESTROOM_SINKS) {
    if ((sink.gender === 'male') !== playerIsMaleSide) continue;
    const d = Math.hypot(px - sink.standWorldX, pz - sink.standWorldZ);
    if (d < 1.18 && d < bestDist) {
      bestDist = d;
      bestAction = {
        kind: 'wash_hands',
        targetId: sink.id,
        gender: sink.gender,
        label: 'Rửa tay'
      };
    }
  }

  return bestAction;
}
