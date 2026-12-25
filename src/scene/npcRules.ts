import { LIVE_NPC_COLLIDERS, SHOP_SHIFT, resolveObstacleCollision } from './mallLayout';

export type NpcGender = 'male' | 'female';

export interface NpcLocomotionState {
  x: number;
  z: number;
  rotY: number;
  walkWeight: number;
  walkPhase: number;
}

/**
 * Normalizes an angle delta into [-PI, +PI].
 */
export function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Universal Restroom Gender Zone Guard:
 * - Men's WC (WC NAM): localZ ∈ [-48.4, -41.05], worldX ∈ [-19.4, -12.9]
 * - Women's WC (WC NỮ): localZ ∈ [-40.95, -33.6], worldX ∈ [-19.4, -12.9]
 * Guarantees a Female NPC can NEVER enter Men's WC and a Male NPC can NEVER enter Women's WC.
 */
export function enforceRestroomGenderZone(
  worldX: number,
  worldZ: number,
  gender: NpcGender
): [number, number] {
  const localZ = worldZ - SHOP_SHIFT.northRowDz;
  const inRestroomX = worldX >= -19.6 && worldX <= -12.85;
  if (!inRestroomX) return [worldX, worldZ];

  const inMensZ = localZ >= -48.6 && localZ <= -41.02;
  const inWomensZ = localZ >= -40.98 && localZ <= -33.4;

  if (gender === 'female' && inMensZ) {
    // Push cleanly outside to the corridor vestibule on Women's side
    return [-12.2, -39.5 + SHOP_SHIFT.northRowDz];
  }
  if (gender === 'male' && inWomensZ) {
    // Push cleanly outside to the corridor vestibule on Men's side
    return [-12.2, -42.5 + SHOP_SHIFT.northRowDz];
  }
  return [worldX, worldZ];
}

/**
 * Universal Anti-Clipping + Anti-Backward-Walking Locomotion Stepper for ALL NPCs:
 * 1) Computes heading to target (tx, tz).
 * 2) Turns smoothly IN PLACE first if angular error > 24° (0.42 rad) so NPCs NEVER walk backward!
 * 3) Steps forward strictly along facing direction and resolves against ALL mall static obstacles
 *    (`resolveObstacleCollision`) + other live NPCs (`LIVE_NPC_COLLIDERS`) + restroom gender zone.
 * 4) If blocked by an obstacle, halts walkWeight cleanly instead of sliding/clipping through furniture.
 */
export function stepNpcSafeLocomotion(
  state: NpcLocomotionState,
  targetX: number,
  targetZ: number,
  options: {
    npcId: string;
    gender: NpcGender;
    speed?: number;
    radius?: number;
    dt?: number;
    isStaff?: boolean;
    skipBoxId?: string | null;
  }
): { arrived: boolean; blocked: boolean } {
  const speed = options.speed ?? 0.62;
  const radius = options.radius ?? 0.34;
  const dt = Math.min(0.05, options.dt ?? 0.016);

  const dx = targetX - state.x;
  const dz = targetZ - state.z;
  const dist = Math.hypot(dx, dz);

  if (dist < 0.08) {
    state.walkWeight += (0 - state.walkWeight) * 0.14;
    LIVE_NPC_COLLIDERS.set(options.npcId, {
      x: state.x,
      z: state.z,
      radius,
      isStaff: !!options.isStaff
    });
    return { arrived: true, blocked: false };
  }

  const desiredYaw = Math.atan2(dx, dz);
  const yawDiff = normalizeAngleDelta(desiredYaw - state.rotY);

  // Smooth natural turn speed (turns in place BEFORE stepping forward -> ZERO backward walking!)
  const maxTurnStep = dt * 3.8;
  if (Math.abs(yawDiff) <= maxTurnStep) {
    state.rotY = desiredYaw;
  } else {
    state.rotY += Math.sign(yawDiff) * maxTurnStep;
  }

  // Only advance when facing within ~26° of target direction
  if (Math.abs(yawDiff) > 0.45) {
    state.walkWeight += (0 - state.walkWeight) * 0.16;
    LIVE_NPC_COLLIDERS.set(options.npcId, {
      x: state.x,
      z: state.z,
      radius,
      isStaff: !!options.isStaff
    });
    return { arrived: false, blocked: false };
  }

  const stepDist = Math.min(dist, speed * dt);
  const candX = state.x + Math.sin(state.rotY) * stepDist;
  const candZ = state.z + Math.cos(state.rotY) * stepDist;

  // 1) Resolve against all static walls, counters, shelves & furniture
  let [resX, resZ] = resolveObstacleCollision(candX, candZ, radius, options.skipBoxId);

  // 2) Resolve gentle separation against all OTHER live NPCs
  for (const [otherId, other] of LIVE_NPC_COLLIDERS.entries()) {
    if (otherId === options.npcId) continue;
    const ox = resX - other.x;
    const oz = resZ - other.z;
    const minD = radius + other.radius + 0.04;
    const dSq = ox * ox + oz * oz;
    if (dSq < minD * minD && dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      const push = (minD - d) * 0.6;
      resX += (ox / d) * push;
      resZ += (oz / d) * push;
    }
  }

  // 3) Enforce restroom gender separation rule
  [resX, resZ] = enforceRestroomGenderZone(resX, resZ, options.gender);

  const moved = Math.hypot(resX - state.x, resZ - state.z);
  const blocked = stepDist > 0.002 && moved < stepDist * 0.25;

  state.x = resX;
  state.z = resZ;

  const targetWalkW = blocked ? 0 : 1;
  state.walkWeight += (targetWalkW - state.walkWeight) * 0.14;
  if (state.walkWeight > 0.02) {
    state.walkPhase += dt * 5.8 * state.walkWeight;
  }

  LIVE_NPC_COLLIDERS.set(options.npcId, {
    x: state.x,
    z: state.z,
    radius,
    isStaff: !!options.isStaff
  });

  return { arrived: false, blocked };
}

/**
 * Computes exact hip-bone vertical drop so a seated VRM NPC's pelvis always lands squarely
 * on top of the target chair/stool cushion (`seatHeight`) — NEVER floating or sinking!
 */
export function computeGroundedSeatDropY(hipRestY: number, seatHeight: number): number {
  const targetPelvisY = seatHeight + 0.085;
  return Math.max(0.24, Math.min(0.62, hipRestY - targetPelvisY));
}
