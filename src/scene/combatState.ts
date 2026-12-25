export type PlayerCombatMove = 'punch' | 'kick' | 'slap' | 'knee' | 'shove' | 'yank' | 'pickup';

/**
 * Strict Combat Rule:
 * Player may ONLY punch / kick Security Guards (`guard`, `baove`), Police (`police`, `linhcs`),
 * or Gangsters / Thugs (`gangster`, `thug`, `dau_gau`).
 * Ordinary mall shoppers, diners, couples, families, and shop staff are 100% protected from combat!
 */
export function isFightableNpcId(npcId: string | null | undefined): boolean {
  if (!npcId) return false;
  const lower = npcId.toLowerCase();
  return (
    lower.includes('guard') ||
    lower.includes('baove') ||
    lower.includes('police') ||
    lower.includes('linhcs') ||
    lower.includes('gangster') ||
    lower.includes('thug') ||
    lower.includes('dau_gau')
  );
}

export interface NearbyMirrorNpcInfo {
  id: string;
  shopId: 'clothing' | 'canifa' | 'sports' | 'shoes';
  gender: 'male' | 'female';
  x: number;
  z: number;
}

export interface LiveCombatBus {
  /** Currently active angry NPC (male shopper, guard, VinFast staff, or shop staff) confronting the player */
  activeNpcId: string | null;
  targetX: number;
  targetZ: number;

  /** Player-initiated strike or physical interaction */
  attackSeq: number;
  attackMove: PlayerCombatMove | null;
  attackStartedAtMs: number;
  attackDurationMs: number;
  /** Tracks which attackSeq has already been applied as an impact on the NPC */
  consumedImpactSeq: number;
  /** Target NPC id locked when player pressed a combat/interaction button */
  attackTargetNpcId: string | null;

  /** Nearby NPC admiring themselves at a shop mirror (updated live by NpcCharacters) */
  nearbyMirrorNpcId: string | null;
  nearbyMirrorX: number;
  nearbyMirrorZ: number;
  /** Nearby female PG NPC (Hyundai Tucson or VinFast PG) eligible for "Tát" / "Xô đẩy" */
  nearbyPgNpcId: string | null;
  nearbyPgX: number;
  nearbyPgZ: number;
  /** Live world coordinates of the shop staff currently grabbing the player's bags */
  shopliftStaffX: number;
  shopliftStaffZ: number;
  /** True whenever player is inside/on any vehicle (car, motorbike, kick scooter, skateboard, inline skates) */
  vehicleLocked: boolean;
}

export const liveCombatBus: LiveCombatBus = {
  activeNpcId: null,
  targetX: 0,
  targetZ: 0,
  attackSeq: 0,
  attackMove: null,
  attackStartedAtMs: -10_000,
  attackDurationMs: 520,
  consumedImpactSeq: 0,
  attackTargetNpcId: null,
  nearbyMirrorNpcId: null,
  nearbyMirrorX: 0,
  nearbyMirrorZ: 0,
  nearbyPgNpcId: null,
  nearbyPgX: 0,
  nearbyPgZ: 0,
  shopliftStaffX: 0,
  shopliftStaffZ: 0,
  vehicleLocked: false
};

export function triggerPlayerCombatMove(
  move: PlayerCombatMove,
  targetNpcId: string | null,
  targetPos?: { x: number; z: number }
): boolean {
  if (liveCombatBus.vehicleLocked) {
    return false;
  }
  const now = performance.now();
  const minCooldown = move === 'yank' ? 600 : move === 'pickup' ? 500 : 320;
  if (now - liveCombatBus.attackStartedAtMs < minCooldown) {
    return false;
  }
  if (targetPos) {
    liveCombatBus.targetX = targetPos.x;
    liveCombatBus.targetZ = targetPos.z;
  }
  liveCombatBus.attackSeq += 1;
  liveCombatBus.attackMove = move;
  liveCombatBus.attackStartedAtMs = now;
  liveCombatBus.attackDurationMs =
    move === 'yank'
      ? 1350
      : move === 'pickup'
        ? 780
        : move === 'kick'
          ? 580
          : move === 'knee'
            ? 560
            : move === 'slap'
              ? 460
              : move === 'shove'
                ? 480
                : 480;
  liveCombatBus.attackTargetNpcId = targetNpcId ?? liveCombatBus.activeNpcId;
  return true;
}

export interface LivePickupAnim {
  active: boolean;
  startedAtMs: number;
  durationMs: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  hand: 'left' | 'right';
  seatedReach: boolean;
  committed: boolean;
  onGrab: (() => void) | null;
}

export const livePickupAnim: LivePickupAnim = {
  active: false,
  startedAtMs: -10_000,
  durationMs: 760,
  targetX: 0,
  targetY: 0.15,
  targetZ: 0,
  hand: 'left',
  seatedReach: false,
  committed: true,
  onGrab: null
};

/**
 * Triggers a smooth reach-and-grab animation toward any world-placed or floor-dropped item.
 * - Guards against double-triggers while an animation is already active (zero item duplication).
 * - Automatically bends knees/torso gently when targetY is low (e.g. floor items), or leans slightly for table/counter items.
 * - Executes `onGrab` atomically ONCE at exact hand-grasp apex (u >= 0.46).
 */
export function triggerWorldItemPickup(params: {
  x: number;
  y: number;
  z: number;
  hand?: 'left' | 'right';
  seatedReach?: boolean;
  onGrab: () => void;
}): boolean {
  const now = performance.now();
  if (livePickupAnim.active && now - livePickupAnim.startedAtMs < livePickupAnim.durationMs) {
    return false;
  }
  livePickupAnim.active = true;
  livePickupAnim.startedAtMs = now;
  livePickupAnim.durationMs = params.seatedReach ? 620 : params.y < 0.55 ? 800 : 660;
  livePickupAnim.targetX = params.x;
  livePickupAnim.targetY = params.y;
  livePickupAnim.targetZ = params.z;
  livePickupAnim.hand = params.hand ?? 'left';
  livePickupAnim.seatedReach = Boolean(params.seatedReach);
  livePickupAnim.committed = false;
  livePickupAnim.onGrab = params.onGrab;
  return true;
}

export type NpcGroundPose = 'curl_up' | 'hold_head' | 'hold_stomach' | 'face_down';

const NPC_GROUND_POSES: readonly NpcGroundPose[] = [
  'curl_up',
  'hold_head',
  'hold_stomach',
  'face_down'
];

export function pickRandomGroundPose(prev?: NpcGroundPose): NpcGroundPose {
  const candidates = prev
    ? NPC_GROUND_POSES.filter((p) => p !== prev)
    : NPC_GROUND_POSES;
  return candidates[Math.floor(Math.random() * candidates.length)] ?? 'curl_up';
}

export interface NpcGroundPoseAngles {
  rootY: number;
  rootPitch: number;
  rootRoll: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  armPitchL: number;
  armRollL: number;
  elbowPitchL: number;
  armPitchR: number;
  armRollR: number;
  elbowPitchR: number;
  legPitchL: number;
  calfPitchL: number;
  legPitchR: number;
  calfPitchR: number;
}

/**
 * Computes realistic, varied ground poses for knocked-down NPCs:
 * - 'curl_up' (co người): lying on side, knees tucked tightly to chest, arms wrapped in front
 * - 'hold_head' (ôm đầu): lying back/angled, both hands clutching temples/forehead
 * - 'hold_stomach' (ôm bụng): curled over abdomen with both forearms pressed across stomach
 * - 'face_down' (nằm sấp): sprawled prone face-down with head turned to the side
 */
export function computeNpcGroundPose(
  pose: NpcGroundPose,
  groundElapsed: number,
  sideSign: number,
  baseRootY = 0
): NpcGroundPoseAngles {
  const side = sideSign >= 0 ? 1 : -1;
  const writhe = Math.sin(groundElapsed * 4.8) * 0.055;
  const tremble = Math.sin(groundElapsed * 15.0) * 0.02;

  switch (pose) {
    case 'curl_up':
      return {
        rootY: baseRootY + 0.25,
        rootPitch: 0.04,
        rootRoll: side * 1.48 + writhe * 0.25,
        torsoPitch: 0.62 + writhe * 0.4,
        torsoYaw: -side * 0.18,
        torsoRoll: side * 0.14 + tremble,
        headPitch: 0.42 + tremble,
        headYaw: Math.sin(groundElapsed * 3.6) * 0.12,
        headRoll: side * 0.14,
        armPitchL: -1.06 + tremble,
        armRollL: -0.34,
        elbowPitchL: -1.72,
        armPitchR: -1.12 - tremble,
        armRollR: 0.34,
        elbowPitchR: -1.76,
        legPitchL: -1.36 + writhe * 0.5,
        calfPitchL: 1.76,
        legPitchR: -1.22 - writhe * 0.4,
        calfPitchR: 1.66
      };

    case 'hold_head':
      return {
        rootY: baseRootY + 0.19,
        rootPitch: -Math.PI / 2 + 0.06,
        rootRoll: side * 0.24 + writhe * 0.18,
        torsoPitch: 0.22 + writhe * 0.25,
        torsoYaw: -side * 0.08,
        torsoRoll: side * 0.06,
        headPitch: 0.24 + tremble,
        headYaw: Math.sin(groundElapsed * 4.4) * 0.20,
        headRoll: side * 0.10,
        armPitchL: -2.02 + tremble,
        armRollL: -0.26,
        elbowPitchL: -1.86,
        armPitchR: -2.06 - tremble,
        armRollR: 0.26,
        elbowPitchR: -1.86,
        legPitchL: -0.58 + writhe * 0.28,
        calfPitchL: 1.06,
        legPitchR: -0.44 - writhe * 0.22,
        calfPitchR: 0.86
      };

    case 'hold_stomach':
      return {
        rootY: baseRootY + 0.21,
        rootPitch: -Math.PI / 2 + 0.08,
        rootRoll: side * 0.54 + writhe * 0.24,
        torsoPitch: 0.56 + writhe * 0.45,
        torsoYaw: -side * 0.12,
        torsoRoll: side * 0.12 + tremble,
        headPitch: 0.36 + tremble,
        headYaw: side * 0.16 + Math.sin(groundElapsed * 3.8) * 0.1,
        headRoll: side * 0.08,
        armPitchL: -0.86 + tremble,
        armRollL: -0.42,
        elbowPitchL: -1.68,
        armPitchR: -0.90 - tremble,
        armRollR: 0.42,
        elbowPitchR: -1.70,
        legPitchL: -0.96 + writhe * 0.4,
        calfPitchL: 1.48,
        legPitchR: -0.82 - writhe * 0.35,
        calfPitchR: 1.32
      };

    case 'face_down':
    default:
      return {
        rootY: baseRootY + 0.17,
        rootPitch: Math.PI / 2 - 0.05,
        rootRoll: side * 0.10,
        torsoPitch: -0.04 + Math.sin(groundElapsed * 2.2) * 0.02,
        torsoYaw: side * 0.08,
        torsoRoll: -side * 0.06,
        headPitch: -0.14,
        headYaw: side * 0.92,
        headRoll: -side * 0.18,
        armPitchL: -2.22,
        armRollL: 0.48,
        elbowPitchL: -0.78,
        armPitchR: -1.62,
        armRollR: -0.58,
        elbowPitchR: -0.96,
        legPitchL: 0.08,
        calfPitchL: 0.18,
        legPitchR: 0.12,
        calfPitchR: 0.42
      };
  }
}


