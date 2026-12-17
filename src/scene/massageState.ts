export type MassageDenomination = 50_000 | 100_000 | 200_000;

export type MassageChairFinish = 'toshiko-obsidian' | 'kingsport-burgundy';

export type MassageChairId = 'chair-1' | 'chair-2' | 'chair-3' | 'chair-4' | 'chair-5';

export interface MassageChairSpec {
  id: MassageChairId;
  label: string;
  finish: MassageChairFinish;
  position: [number, number, number];
  rotationY: number;
  standExitPosition: [number, number, number];
  occupiedByNpc?: boolean;
  npcSeed?: number;
  npcGender?: 'male' | 'female';
}

/**
 * 5 Luxury Sculpted Massage Chairs ("Hàng 5 ghế mát-xa") along the West perimeter wall
 * just North of Cửa chính (5m), facing +X into the grand concourse.
 * Chairs 2 & 4 are peacefully occupied by reclining NPC guests enjoying active Zero-G massage!
 */
export const ATRIUM_MASSAGE_CHAIRS: MassageChairSpec[] = [
  {
    id: 'chair-1',
    label: 'Ghế mát xa 1',
    finish: 'toshiko-obsidian',
    position: [-60.8, 0.016, -19.5],
    rotationY: Math.PI / 2,
    standExitPosition: [-59.15, 0, -19.5]
  },
  {
    id: 'chair-2',
    label: 'Ghế mát xa 2',
    finish: 'kingsport-burgundy',
    position: [-60.8, 0.016, -17.3],
    rotationY: Math.PI / 2,
    standExitPosition: [-59.15, 0, -17.3],
    occupiedByNpc: true,
    npcSeed: 7301,
    npcGender: 'female'
  },
  {
    id: 'chair-3',
    label: 'Ghế mát xa 3',
    finish: 'toshiko-obsidian',
    position: [-60.8, 0.016, -15.1],
    rotationY: Math.PI / 2,
    standExitPosition: [-59.15, 0, -15.1]
  },
  {
    id: 'chair-4',
    label: 'Ghế mát xa 4',
    finish: 'kingsport-burgundy',
    position: [-60.8, 0.016, -12.9],
    rotationY: Math.PI / 2,
    standExitPosition: [-59.15, 0, -12.9],
    occupiedByNpc: true,
    npcSeed: 7308,
    npcGender: 'male'
  },
  {
    id: 'chair-5',
    label: 'Ghế mát xa 5',
    finish: 'toshiko-obsidian',
    position: [-60.8, 0.016, -10.7],
    rotationY: Math.PI / 2,
    standExitPosition: [-59.15, 0, -10.7]
  }
];

/**
 * Shared ergonomic zero-gravity pivot & recline constants used identically by
 * SculptedMassageChair and PlayerCharacter so pelvis, backrest, armrests,
 * calf channels, and footwells stay 100% locked with zero clipping at every angle.
 */
export const MASSAGE_CRADLE = {
  pivotY: 0.44,
  pivotZ: -0.02,
  // Cradle tilts gently backward even at idle seated (-0.14 rad), and deeper in Zero-G (-0.42 rad)
  cradlePitchIdle: -0.14,
  cradlePitchActive: -0.42,
  // Backrest extra tilt relative to cradle (-0.26 -> -0.46 rad; total recline ~23° -> ~50°)
  backrestPitchIdle: -0.26,
  backrestPitchActive: -0.46,
  // Footrest lift relative to cradle (-0.18 -> -0.50 rad; negative X lifts lower legs forward & up)
  footrestPitchIdle: -0.18,
  footrestPitchActive: -0.50
} as const;

export function getMassageChairById(id: string | null): MassageChairSpec | null {
  if (!id) return null;
  return ATRIUM_MASSAGE_CHAIRS.find((c) => c.id === id) ?? null;
}

export interface ActiveChairYank {
  chairId: MassageChairId;
  startedAtMs: number;
  durationMs: number;
  chairX: number;
  chairZ: number;
  chairRotY: number;
  npcGender: 'male' | 'female';
  npcSeed: number;
  fallSfxPlayed: boolean;
}

/**
 * Shared 60fps mutable bus synchronizing exact chair recline angle, gentle vibration,
 * and NPC chair-ejection ("Lôi ra") animation between SculptedMassageChair and PlayerCharacter.
 */
export const liveMassageState = {
  seatedChairId: null as string | null,
  reclineProgress: 0, // 0 = upright seated, 1 = zero-gravity reclined massage mode
  vibeX: 0,
  vibeY: 0,
  vibeZ: 0,
  isRunning: false,
  ejectedChairIds: new Set<string>(),
  activeYank: null as ActiveChairYank | null
};
