import * as THREE from 'three';
import { COLLISION_BOXES, MALL_BOUNDS, registerExtraPlayerCollider } from './mallLayout';
import { ATRIUM_MASSAGE_CHAIRS, type MassageChairId } from './massageState';
import { livePlayerTransform } from './characterRefinement';

export type CarBoardingState =
  | 'outside'
  | 'opening_door'
  | 'entering'
  | 'seated'
  | 'exiting'
  | 'closing_door';

export type CarDamageZone =
  | 'frontLeft'
  | 'frontCenter'
  | 'frontRight'
  | 'rearLeft'
  | 'rearCenter'
  | 'rearRight';

export interface WallImpactMark {
  id: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  severity: number; // 0.3..1.0
  kind: 'wall' | 'column' | 'chair' | 'fountain';
}

export interface DynamicPropState {
  id: string;
  kind: 'plant' | 'stand' | 'fixture' | 'bench' | 'mirror';
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  radius: number;
  vx: number;
  vz: number;
  knocked: boolean;
  tiltAngle: number; // 0 = upright, ~1.48 rad = lying flat on floor
  tiltYaw: number; // direction prop fell toward
  spinVel: number;
  bumpHeight: number; // height of fallen prop for wheel-climb suspension tilt
  mounted?: boolean;
}

export interface ChairDamageState {
  offsetX: number;
  offsetZ: number;
  yawOffset: number;
  dentLevel: number;
}

/**
 * Physical dimensions of the 2024/2025 Hyundai Tucson SUV (1:1 realistic meters)
 * Local frame: +Z = front nose, -Z = rear tailgate, +X = driver (left) side, -X = passenger (right) side.
 */
export const TUCSON_DIMS = {
  halfWidth: 0.93,
  halfLength: 2.28,
  wheelbase: 2.72,
  trackHalf: 0.82,
  maxSteerRad: 0.56, // ~32° max front wheel steering angle
  maxForwardSpeed: 6.2,
  maxReverseSpeed: 3.3,
  homeX: -35.5,
  homeY: 0.022,
  homeZ: 0.35,
  homeYaw: -Math.PI * 0.5
} as const;

/**
 * Shared 60fps mutable vehicle & world-impact bus (zero React re-renders per frame).
 */
export const liveCarState = {
  // World transform
  x: TUCSON_DIMS.homeX as number,
  y: TUCSON_DIMS.homeY as number,
  z: TUCSON_DIMS.homeZ as number,
  yaw: TUCSON_DIMS.homeYaw as number,

  // Motion & controls
  speed: 0,
  steerInput: 0, // -1 (left) .. +1 (right) from translucent Steering Wheel / keys
  steerAngle: 0, // radians, positive = turn left (+yaw when moving forward)
  steeringWheelAngle: 0, // visual steering wheel rotation in radians
  wheelSpin: 0,
  throttleForward: false,
  throttleReverse: false,
  gasPedal: 0, // 0..1 right foot depression on gas pedal
  brakePedal: 0, // 0..1

  // Engine, lights, horn
  engineOn: false,
  hornActive: false,
  hornUntilMs: 0,
  isCameraDragging: false,

  // Articulated driver door & boarding sequence
  doorOpenProgress: 0, // 0 = closed, 1 = fully open (~68°)
  boardingState: 'outside' as CarBoardingState,
  boardingElapsed: 0,

  // Dynamic suspension & obstacle-climb tilt
  chassisPitch: 0,
  chassisRoll: 0,
  chassisLift: 0,
  npcWheelBumpFL: 0,
  npcWheelBumpFR: 0,
  npcWheelBumpRL: 0,
  npcWheelBumpRR: 0,

  // Localized permanent crumple/dent damage (0..1 per zone)
  damage: {
    frontLeft: 0,
    frontCenter: 0,
    frontRight: 0,
    rearLeft: 0,
    rearCenter: 0,
    rearRight: 0
  } as Record<CarDamageZone, number>,
  damageSeq: 0,
  lastHardImpactAt: -10,
  impactShake: 0,
  lastImpactWorldX: 0,
  lastImpactWorldY: 0.65,
  lastImpactWorldZ: 0,

  // Persistent wall / column / chair cracks & debris chunks
  wallImpacts: [] as WallImpactMark[],
  wallImpactSeq: 0,

  // Massage chair knock / dent displacement map
  chairDamage: {
    'chair-1': { offsetX: 0, offsetZ: 0, yawOffset: 0, dentLevel: 0 },
    'chair-2': { offsetX: 0, offsetZ: 0, yawOffset: 0, dentLevel: 0 }
  } as Record<string, ChairDamageState>,

  // Main glass entrance door shatter state ("Đâm vô cửa chính là xe dừng và thủy tinh cửa kính vỡ rơi loảng xoảng")
  entranceGlassShattered: false,
  glassShatterSeq: 0,
  glassShatterImpactX: 0,
  glassShatterSpeed: 0,

  // Crowd panic wave trigger timestamp (when car speeds near/into shops or smashes fixtures)
  lastCrowdPanicAt: -10,

  // Car key drop & pickup physics state ("Nếu đánh NPC sẽ văng ra chìa khóa xe và hiện nút 'Nhặt'")
  keyDropped: false,
  keyCollected: false,
  keyX: 0,
  keyY: 0,
  keyZ: 0,
  keyVx: 0,
  keyVy: 0,
  keyVz: 0,
  keySpinY: 0,
  keyLanded: false,

  // Knockable light props (Atrium potted plants, Tucson showroom stands, AND shop cabinets/counters/racks!)
  dynamicProps: new Map<string, DynamicPropState>()
};

/**
 * Launches the 3D Hyundai Tucson smart key fob out of an NPC when struck,
 * sending it arcing onto the marble floor so the player can press "Nhặt".
 */
export function spawnDroppedCarKey(
  fromX: number,
  fromZ: number,
  _dirX: number,
  _dirZ: number
): boolean {
  if (liveCarState.keyDropped || liveCarState.keyCollected) return false;
  // Aim directly toward a clearly visible landing spot ~0.78m in front of the main player's feet!
  const px = livePlayerTransform.x;
  const pz = livePlayerTransform.z;
  const pYaw = livePlayerTransform.rotY;
  const targetX = px + Math.sin(pYaw) * 0.78;
  const targetZ = pz + Math.cos(pYaw) * 0.78;

  const startX = fromX;
  const startY = 1.08;
  const startZ = fromZ;
  // Flight time of parabolic hop with g = -9.8 m/s² from y=1.08 with vy=2.45 -> lands at y=0.05 in ~0.78s
  const flightTime = 0.78;
  const vx = (targetX - startX) / flightTime;
  const vz = (targetZ - startZ) / flightTime;

  liveCarState.keyDropped = true;
  liveCarState.keyLanded = false;
  liveCarState.keyX = startX;
  liveCarState.keyY = startY;
  liveCarState.keyZ = startZ;
  liveCarState.keyVx = Math.max(-4.5, Math.min(4.5, vx));
  liveCarState.keyVy = 2.45;
  liveCarState.keyVz = Math.max(-4.5, Math.min(4.5, vz));
  liveCarState.keySpinY = 0;
  return true;
}

export function registerDynamicProp(
  id: string,
  kind: 'plant' | 'stand' | 'fixture' | 'bench' | 'mirror',
  x: number,
  z: number,
  radius: number,
  bumpHeight: number
): DynamicPropState {
  const existing = liveCarState.dynamicProps.get(id);
  if (existing) {
    existing.mounted = true;
    return existing;
  }
  const entry: DynamicPropState = {
    id,
    kind,
    homeX: x,
    homeZ: z,
    x,
    z,
    radius,
    vx: 0,
    vz: 0,
    knocked: false,
    tiltAngle: 0,
    tiltYaw: 0,
    spinVel: 0,
    bumpHeight,
    mounted: true
  };
  liveCarState.dynamicProps.set(id, entry);
  return entry;
}

/** Convert car-local point (lx, lz) into world (wx, wz). */
export function carLocalToWorld(lx: number, lz: number): [number, number] {
  const c = Math.cos(liveCarState.yaw);
  const s = Math.sin(liveCarState.yaw);
  return [
    liveCarState.x + lx * c + lz * s,
    liveCarState.z - lx * s + lz * c
  ];
}

/** Convert world point (wx, wz) into car-local (lx, lz). */
export function worldToCarLocal(wx: number, wz: number): [number, number] {
  const dx = wx - liveCarState.x;
  const dz = wz - liveCarState.z;
  const c = Math.cos(liveCarState.yaw);
  const s = Math.sin(liveCarState.yaw);
  return [dx * c - dz * s, dx * s + dz * c];
}

/** World position right beside the driver door handle (+X left-front door). */
export function getDriverDoorHandleWorldPos(): [number, number] {
  return carLocalToWorld(1.22, 0.08);
}

/**
 * World position stepped back & outward behind the front door's swing arc (hinge at x=0.84, z=0.62,
 * length=1.01m) so the swinging door panel never clips through the character while opening.
 */
export function getDriverDoorOpenStandWorldPos(): [number, number] {
  return carLocalToWorld(1.58, -0.78);
}

/** World position where the driver stands right after stepping out of the car, clear of the open door. */
export function getDriverExitStandWorldPos(): [number, number] {
  return carLocalToWorld(1.62, -0.76);
}

/** World position of the driver seat hip center inside the Tucson cabin. */
export function getDriverSeatWorldPos(): [number, number, number] {
  const [wx, wz] = carLocalToWorld(0.41, -0.06);
  return [wx, liveCarState.y + 0.56 + liveCarState.chassisLift, wz];
}

/**
 * Resolves walking player circular collision against the Tucson's dynamic oriented bounding box
 * wherever it is currently parked in the mall.
 */
export function resolvePlayerAgainstCar(
  px: number,
  pz: number,
  playerRadius = 0.36
): [number, number] {
  if (liveCarState.boardingState !== 'outside') {
    return [px, pz];
  }

  const [lx, lz] = worldToCarLocal(px, pz);
  const padX = TUCSON_DIMS.halfWidth + playerRadius;
  const padZ = TUCSON_DIMS.halfLength + playerRadius;

  if (Math.abs(lx) < padX && Math.abs(lz) < padZ) {
    const penX = padX - Math.abs(lx);
    const penZ = padZ - Math.abs(lz);
    let nextLx = lx;
    let nextLz = lz;
    if (penX < penZ) {
      nextLx = lx >= 0 ? padX : -padX;
    } else {
      nextLz = lz >= 0 ? padZ : -padZ;
    }
    return carLocalToWorld(nextLx, nextLz);
  }
  return [px, pz];
}

/**
 * Strict solid OBB separation for ANY standing/walking/fleeing NPC against the Hyundai Tucson
 * so NO NPC can EVER walk or stand inside the car body or get run over.
 */
export function resolveNpcAgainstCar(
  nx: number,
  nz: number,
  npcRadius = 0.34
): [number, number] {
  // When driving the car or scooter, there is zero collision with NPCs
  if (liveCarState.boardingState !== 'outside' || liveScooterHazard.active) {
    return [nx, nz];
  }
  const [lx, lz] = worldToCarLocal(nx, nz);
  const padX = TUCSON_DIMS.halfWidth + npcRadius + 0.14;
  const padZ = TUCSON_DIMS.halfLength + npcRadius + 0.18;

  if (Math.abs(lx) < padX && Math.abs(lz) < padZ) {
    const penX = padX - Math.abs(lx);
    const penZ = padZ - Math.abs(lz);
    let nextLx = lx;
    let nextLz = lz;
    if (penX <= penZ + 0.35) {
      nextLx = lx >= 0 ? padX : -padX;
    } else {
      nextLz = lz >= 0 ? padZ : -padZ;
    }
    return carLocalToWorld(nextLx, nextLz);
  }
  return [nx, nz];
}

export interface NpcDodgeResult {
  dodging: boolean;
  x: number;
  z: number;
  yaw: number;
  side: number;
}

/**
 * Lightweight 60fps hazard mirror for the moving VinFast electric scooter so every mall NPC
 * agilely dodges it automatically without introducing circular module dependencies.
 */
export const liveScooterHazard = {
  active: false,
  x: 12.0,
  z: 18.0,
  yaw: Math.PI,
  speed: 0
};

/**
 * Proactive agile car-evasion solver guaranteeing that NO NPC can ever be hit or run over by the Tucson.
 * Detects the car early in its projected path and sidesteps swiftly toward the clearer open flank.
 */
export function computeNpcAgileCarDodge(
  nx: number,
  nz: number,
  bodyRadius: number,
  preferredSide: number,
  dt: number,
  clampFn: (x: number, z: number, r: number) => [number, number]
): NpcDodgeResult {
  // While driving a vehicle (car or scooter), atrium NPCs are hidden and there is zero NPC collision
  if (liveCarState.boardingState !== 'outside' || liveScooterHazard.active) {
    return { dodging: false, x: nx, z: nz, yaw: 0, side: preferredSide };
  }
  const carSpeed = liveCarState.speed;
  const absSpeed = Math.abs(carSpeed);
  const [clx, clz] = worldToCarLocal(nx, nz);
  const carCos = Math.cos(liveCarState.yaw);
  const carSin = Math.sin(liveCarState.yaw);

  // Compute wide panic-evasion corridor ahead of the car's travel direction (NPCs scatter early!)
  const travelDir = absSpeed > 0.08 ? Math.sign(carSpeed) : 1;
  const aheadDist = clz * travelDir;
  const safeHalfW = TUCSON_DIMS.halfWidth + bodyRadius + (absSpeed > 0.25 ? 2.15 : 1.05);
  const lookAhead = absSpeed > 0.25 ? 4.4 + absSpeed * 1.65 : 2.6 + absSpeed * 1.15;

  const insideDangerZone =
    Math.abs(clx) < safeHalfW &&
    ((absSpeed > 0.10 && aheadDist > -TUCSON_DIMS.halfLength - 0.85 && aheadDist < TUCSON_DIMS.halfLength + lookAhead) ||
      (absSpeed > 0.08 && Math.abs(clz) < TUCSON_DIMS.halfLength + bodyRadius + 0.85 && Math.abs(clx) < TUCSON_DIMS.halfWidth + bodyRadius + 0.85) ||
      (Math.abs(clz) < TUCSON_DIMS.halfLength + bodyRadius + 0.08 && Math.abs(clx) < TUCSON_DIMS.halfWidth + bodyRadius + 0.08));

  if (!insideDangerZone) {
    // Also check agile evasion against the moving VinFast electric scooter so NPCs always dodge it cleanly
    if (liveScooterHazard.active) {
      const scSpeed = liveScooterHazard.speed;
      const scAbs = Math.abs(scSpeed);
      const sdx = nx - liveScooterHazard.x;
      const sdz = nz - liveScooterHazard.z;
      const scCos = Math.cos(liveScooterHazard.yaw);
      const scSin = Math.sin(liveScooterHazard.yaw);
      const slx = sdx * scCos - sdz * scSin;
      const slz = sdx * scSin + sdz * scCos;
      const scTravel = scAbs > 0.12 ? Math.sign(scSpeed) : 1;
      const scAhead = slz * scTravel;
      const scHalfW = 0.44 + bodyRadius + 0.72;
      const scHalfL = 0.96;
      const scLook = 2.0 + scAbs * 0.95;

      const inScooterDanger =
        Math.abs(slx) < scHalfW &&
        ((scAbs > 0.12 && scAhead > -scHalfL - 0.5 && scAhead < scHalfL + scLook) ||
          (scAbs > 0.08 && Math.abs(slz) < scHalfL + bodyRadius + 0.42 && Math.abs(slx) < 0.44 + bodyRadius + 0.42));

      if (inScooterDanger) {
        let sSide = preferredSide !== 0 ? preferredSide : slx >= 0 ? 1 : -1;
        const scCandA = clampFn(nx + scCos * sSide * 0.95, nz - scSin * sSide * 0.95, bodyRadius);
        const scCandB = clampFn(nx - scCos * sSide * 0.95, nz + scSin * sSide * 0.95, bodyRadius);
        const sGainA = Math.hypot(scCandA[0] - nx, scCandA[1] - nz);
        const sGainB = Math.hypot(scCandB[0] - nx, scCandB[1] - nz);
        if (sGainA < 0.36 && sGainB > sGainA + 0.2) {
          sSide = -sSide;
        }
        const latX = scCos * sSide;
        const latZ = -scSin * sSide;
        const awayLen = Math.hypot(sdx, sdz) || 1;
        const mixX = latX * 0.84 + (sdx / awayLen) * 0.34;
        const mixZ = latZ * 0.84 + (sdz / awayLen) * 0.34;
        const mixLen = Math.hypot(mixX, mixZ) || 1;
        const escX = mixX / mixLen;
        const escZ = mixZ / mixLen;
        const scUrg = THREE.MathUtils.clamp(1 - Math.max(0, scAhead - scHalfL) / scLook, 0, 1);
        const scSprint = 3.0 + scAbs * 0.82 + scUrg * 1.9;
        let [sNextX, sNextZ] = clampFn(nx + escX * scSprint * dt, nz + escZ * scSprint * dt, bodyRadius);

        // Hard separation so the scooter can never pass through the NPC
        const nsdx = sNextX - liveScooterHazard.x;
        const nsdz = sNextZ - liveScooterHazard.z;
        const nslx = nsdx * scCos - nsdz * scSin;
        const nslz = nsdx * scSin + nsdz * scCos;
        const padX = 0.42 + bodyRadius + 0.14;
        const padZ = scHalfL + bodyRadius + 0.14;
        if (Math.abs(nslx) < padX && Math.abs(nslz) < padZ) {
          const pushLx = nslx >= 0 ? padX : -padX;
          const wx = liveScooterHazard.x + pushLx * scCos + nslz * scSin;
          const wz = liveScooterHazard.z - pushLx * scSin + nslz * scCos;
          [sNextX, sNextZ] = clampFn(wx, wz, bodyRadius);
        }

        return {
          dodging: true,
          x: sNextX,
          z: sNextZ,
          yaw: Math.atan2(escX, escZ),
          side: sSide
        };
      }
    }
    return { dodging: false, x: nx, z: nz, yaw: 0, side: preferredSide };
  }

  // Evaluate both left (+1) and right (-1) lateral escape sides so the NPC never traps itself against a wall
  let side = preferredSide !== 0 ? preferredSide : clx >= 0 ? 1 : -1;
  const probeDist = 1.15;
  const candA = clampFn(nx + carCos * side * probeDist, nz - carSin * side * probeDist, bodyRadius);
  const candB = clampFn(nx - carCos * side * probeDist, nz + carSin * side * probeDist, bodyRadius);
  const gainA = Math.hypot(candA[0] - nx, candA[1] - nz);
  const gainB = Math.hypot(candB[0] - nx, candB[1] - nz);
  if (gainA < 0.42 && gainB > gainA + 0.25) {
    side = -side;
  }

  // Combine strong lateral leap + slight forward/away push so the NPC clears the hood cleanly
  const latX = carCos * side;
  const latZ = -carSin * side;
  const awayX = nx - liveCarState.x;
  const awayZ = nz - liveCarState.z;
  const awayLen = Math.hypot(awayX, awayZ) || 1;
  const mixX = latX * 0.82 + (awayX / awayLen) * 0.38;
  const mixZ = latZ * 0.82 + (awayZ / awayLen) * 0.38;
  const mixLen = Math.hypot(mixX, mixZ) || 1;
  const escX = mixX / mixLen;
  const escZ = mixZ / mixLen;

  const proximityUrgency = THREE.MathUtils.clamp(1 - Math.max(0, aheadDist - TUCSON_DIMS.halfLength) / lookAhead, 0, 1);
  const sprintSpeed = 3.75 + absSpeed * 0.92 + proximityUrgency * 2.35;

  let [nextX, nextZ] = clampFn(nx + escX * sprintSpeed * dt, nz + escZ * sprintSpeed * dt, bodyRadius);

  // Hard non-penetration guarantee: even if car is moving fast or cornering, NPC jumps clear outside OBB
  const [safeX, safeZ] = resolveNpcAgainstCar(nextX, nextZ, bodyRadius);
  if (safeX !== nextX || safeZ !== nextZ) {
    const [clampedX, clampedZ] = clampFn(safeX, safeZ, bodyRadius);
    // If wall blocked the radial push, slide swiftly out along the unobstructed side of the car
    const [chkLx, chkLz] = worldToCarLocal(clampedX, clampedZ);
    if (
      Math.abs(chkLx) < TUCSON_DIMS.halfWidth + bodyRadius + 0.08 &&
      Math.abs(chkLz) < TUCSON_DIMS.halfLength + bodyRadius + 0.08
    ) {
      const altSide = -side;
      const [altX, altZ] = carLocalToWorld(
        altSide * (TUCSON_DIMS.halfWidth + bodyRadius + 0.36),
        THREE.MathUtils.clamp(chkLz, -TUCSON_DIMS.halfLength - 0.5, TUCSON_DIMS.halfLength + 0.5)
      );
      [nextX, nextZ] = clampFn(altX, altZ, bodyRadius);
    } else {
      nextX = clampedX;
      nextZ = clampedZ;
    }
  }

  return {
    dodging: true,
    x: nextX,
    z: nextZ,
    yaw: Math.atan2(escX, escZ),
    side
  };
}

export interface HardCollisionResult {
  hit: boolean;
  pushX: number;
  pushZ: number;
  impactX: number;
  impactZ: number;
  normalX: number;
  normalZ: number;
  zone: CarDamageZone;
  kind: 'wall' | 'column' | 'chair' | 'glass_door' | 'cabinet' | 'counter' | 'bar' | 'fountain';
  chairId?: MassageChairId;
}

/**
 * Heavy solid structures that STOP the Hyundai Tucson dead:
 * - Outer walls, partition walls, columns/piers, central fountain, showcase backdrop wall, massage chairs, ATM Cash Corner
 * - Large heavy cabinets ("tủ đồ to"), checkout counters ("quầy thu ngân"), and bars ("bar")!
 * Light shop tables, benches, racks, promo wire bins, potted plants, totems & bollards remain knockable!
 */
export function isHardObstacleBox(id: string): boolean {
  if (
    id === 'tucson-backdrop' ||
    id === 'vinfast-showroom-backdrop' ||
    id === 'atm-cash-corner' ||
    // Note: central-fountain-basin is handled by exact circular rim check (FOUNTAIN_RIM_RADIUS = 4.48m)
    // so diagonal square AABB corners NEVER create invisible 1.8m walls around the round fountain!
    // Large restaurant, cafe & bakery counters, freezers, bars, booths & WC walls/stalls
    id === 'bbq-buffet-counter' ||
    id === 'bbq-icecream-freezer' ||
    id === 'bbq-drink-station' ||
    id.startsWith('bbq-booth-') ||
    id.startsWith('wc-') ||
    id === 'hotpot-sauce-bar' ||
    id === 'gamecenter-token-bar' ||
    id === 'bakery-gelato-counter' ||
    id === 'bakery-ne-fridge' ||
    id === 'bakery-west-breadtalk' ||
    id === 'bakery-sakura-island' ||
    // Watch & Eyewear boutique large cabinets, counters, vitrines & optical islands
    id === 'watch-north-counter' ||
    id === 'watch-north-eyewear-cabinet' ||
    id === 'watch-east-crimson-cabinet' ||
    id === 'watch-sales-bar' ||
    id.startsWith('watch-vitrine-') ||
    id.startsWith('watch-optical-island-') ||
    id.startsWith('watch-island-') ||
    // Beauty Salon large reception desk, cutting island, shampoo/facial rooms & partitions
    id === 'salon-reception' ||
    id === 'salon-wash-row' ||
    id === 'beauty-reception-desk' ||
    id === 'beauty-cutting-island' ||
    id === 'beauty-perm-zone' ||
    id === 'beauty-shampoo-partition' ||
    id === 'beauty-shampoo-beds' ||
    id === 'beauty-facial-beds' ||
    id === 'beauty-waiting-sofa' ||
    id === 'beauty-manicure-table' ||
    id === 'beauty-pedicure-chairs' ||
    // CANIFA large wall cabinets/rails, checkout counter & window platforms (small tables & sock stands remain knockable!)
    id === 'canifa-west-wall-rails' ||
    id === 'canifa-counter-south' ||
    id === 'canifa-family-podium' ||
    id.startsWith('canifa-window-') ||
    // Sport Pavilion heavy central C-ring hub & display plinths (mirror & apparel rack remain knockable!)
    id.startsWith('sport-center-hub-') ||
    id === 'sport-se-scooter-plinth' ||
    id === 'sport-sw-patin-plinth' ||
    id === 'sport-gym-rack' ||
    id === 'sport-treadmill' ||
    // Mall walls, columns, piers & massage chairs
    id.startsWith('wall-') ||
    id.startsWith('pier-') ||
    id.startsWith('atrium-concrete-col-') ||
    id.startsWith('arcade-wall-') ||
    id.startsWith('atrium-massage-chair-') ||
    // Checkout counters & Bar ("quầy thu ngân, bar")
    id === 'counter-clothing' ||
    id === 'highlands-espresso-bar' ||
    id === 'highlands-main-bar' ||
    id === 'highlands-banquette' ||
    id === 'highlands-west-banquette' ||
    id === 'vascara-pos-counter' ||
    id.startsWith('winmart-') ||
    // Large heavy cabinets, tall gondolas, chillers, freezers & jewelry/glass showcase cabinets ("tủ đồ to")
    id.startsWith('jewelry-l-counter') ||
    id.startsWith('jewelry-center-circular-') ||
    id === 'jewelry-vip-lounge' ||
    id === 'jewelry-eyewear-cabinet' ||
    id.startsWith('uniqlo-front-glass-showcase') ||
    id.startsWith('shoe-arch-')
  ) {
    return true;
  }
  return false;
}

/**
 * Dynamic fixture IDs that correspond to heavy solid counters/cabinets/bars and must stay grounded
 * (handled as hard car-stopping obstacles rather than flying props).
 * Small stands, racks, tables, baskets, mannequins & fitting mirrors remain knockable/shatterable!
 */
export function isSolidHeavyFixtureId(propId: string): boolean {
  return (
    (propId.startsWith('wm-') && !propId.startsWith('wm-basket-')) ||
    propId === 'vascara-pos-counter' ||
    propId.startsWith('jewelry-l-counter') ||
    propId.startsWith('jewelry-center-circular-') ||
    propId === 'jewelry-eyewear-cabinet' ||
    propId.startsWith('uniqlo-front-glass-showcase') ||
    propId === 'highlands-espresso-bar' ||
    propId === 'highlands-main-bar' ||
    propId === 'counter-clothing' ||
    propId.startsWith('shoe-arch-') ||
    propId === 'canifa-counter-south' ||
    propId === 'watch-north-eyewear-cabinet' ||
    propId === 'watch-east-crimson-cabinet'
  );
}

export interface HeadlightWallHit {
  dist: number;
  hitX: number;
  hitZ: number;
  nx: number;
  nz: number;
}

/**
 * Fast 2D horizontal raycast from a front headlight against all mall walls, columns,
 * backdrop walls, bars, checkout counters, and large cabinets so circular headlight pools
 * appear ONLY when shining near a vertical wall/solid surface.
 */
export function castHeadlightRayToWall(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist = 11.5
): HeadlightWallHit | null {
  let bestT = maxDist;
  let bestNx = 0;
  let bestNz = 0;
  let hit = false;

  // 1. Mall outer perimeter walls (X = minX/maxX, Z = minZ/maxZ)
  if (Math.abs(dx) > 1e-5) {
    const tMinX = (MALL_BOUNDS.minX - ox) / dx;
    if (tMinX > 0.12 && tMinX < bestT) {
      bestT = tMinX;
      bestNx = 1;
      bestNz = 0;
      hit = true;
    }
    const tMaxX = (MALL_BOUNDS.maxX - ox) / dx;
    if (tMaxX > 0.12 && tMaxX < bestT) {
      bestT = tMaxX;
      bestNx = -1;
      bestNz = 0;
      hit = true;
    }
  }
  if (Math.abs(dz) > 1e-5) {
    const tMinZ = (MALL_BOUNDS.minZ - oz) / dz;
    if (tMinZ > 0.12 && tMinZ < bestT) {
      bestT = tMinZ;
      bestNx = 0;
      bestNz = 1;
      hit = true;
    }
    const tMaxZ = (MALL_BOUNDS.maxZ - oz) / dz;
    if (tMaxZ > 0.12 && tMaxZ < bestT) {
      bestT = tMaxZ;
      bestNx = 0;
      bestNz = -1;
      hit = true;
    }
  }

  // 2. Interior hard walls, piers, showcase backdrop, heavy cabinets/counters/bars
  const invDx = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
  const invDz = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;

  for (const box of COLLISION_BOXES) {
    if (!isHardObstacleBox(box.id) || box.id.startsWith('atrium-massage-chair-')) continue;

    const tx1 = (box.minX - ox) * invDx;
    const tx2 = (box.maxX - ox) * invDx;
    const tminX = Math.min(tx1, tx2);
    const tmaxX = Math.max(tx1, tx2);

    const tz1 = (box.minZ - oz) * invDz;
    const tz2 = (box.maxZ - oz) * invDz;
    const tminZ = Math.min(tz1, tz2);
    const tmaxZ = Math.max(tz1, tz2);

    const tEnter = Math.max(tminX, tminZ);
    const tExit = Math.min(tmaxX, tmaxZ);

    if (tExit >= tEnter && tEnter > 0.12 && tEnter < bestT) {
      bestT = tEnter;
      if (tminX > tminZ) {
        bestNx = dx > 0 ? -1 : 1;
        bestNz = 0;
      } else {
        bestNx = 0;
        bestNz = dz > 0 ? -1 : 1;
      }
      hit = true;
    }
  }

  if (!hit) return null;
  return {
    dist: bestT,
    hitX: ox + dx * bestT,
    hitZ: oz + dz * bestT,
    nx: bestNx,
    nz: bestNz
  };
}

const CAR_TEST_POINTS: Array<{ lx: number; lz: number; zone: CarDamageZone; r: number }> = [
  { lx: 0.68, lz: 1.98, zone: 'frontLeft', r: 0.22 },
  { lx: 0.0, lz: 2.02, zone: 'frontCenter', r: 0.22 },
  { lx: -0.68, lz: 1.98, zone: 'frontRight', r: 0.22 },
  { lx: 0.68, lz: -1.98, zone: 'rearLeft', r: 0.22 },
  { lx: 0.0, lz: -2.02, zone: 'rearCenter', r: 0.22 },
  { lx: -0.68, lz: -1.98, zone: 'rearRight', r: 0.22 },
  { lx: 0.70, lz: 0.72, zone: 'frontLeft', r: 0.21 },
  { lx: -0.70, lz: 0.72, zone: 'frontRight', r: 0.21 },
  { lx: 0.70, lz: -0.72, zone: 'rearLeft', r: 0.21 },
  { lx: -0.70, lz: -0.72, zone: 'rearRight', r: 0.21 },
  // Interior spine probes sized strictly within the car body width
  { lx: 0.0, lz: 1.02, zone: 'frontCenter', r: 0.46 },
  { lx: 0.0, lz: 0.0, zone: 'frontCenter', r: 0.54 },
  { lx: 0.0, lz: -1.02, zone: 'rearCenter', r: 0.46 }
];

/**
 * Tests the Hyundai Tucson's 10 perimeter collision probes against all hard walls,
 * structural columns, shop walls, and massage chairs.
 */
export function testCarHardObstacles(
  candX: number,
  candZ: number,
  candYaw: number
): HardCollisionResult | null {
  const cosY = Math.cos(candYaw);
  const sinY = Math.sin(candYaw);

  let bestHit: HardCollisionResult | null = null;
  let maxOverlap = 0;

  for (const pt of CAR_TEST_POINTS) {
    const wx = candX + pt.lx * cosY + pt.lz * sinY;
    const wz = candZ - pt.lx * sinY + pt.lz * cosY;
    const r = pt.r;

    // 1. Outer mall perimeter walls & front glass facade
    const minX = MALL_BOUNDS.minX + 0.12;
    const maxX = MALL_BOUNDS.maxX - 0.12;
    const minZ = MALL_BOUNDS.minZ + 0.15;
    const maxZ = MALL_BOUNDS.maxZ - 0.15;

    if (wx - r < minX) {
      const ov = minX - (wx - r);
      if (ov > maxOverlap) {
        maxOverlap = ov;
        const hitMainGlassEntrance = Math.abs(wz) < 4.75;
        bestHit = {
          hit: true,
          pushX: ov,
          pushZ: 0,
          impactX: minX,
          impactZ: wz,
          normalX: 1,
          normalZ: 0,
          zone: pt.zone,
          kind: hitMainGlassEntrance ? 'glass_door' : 'wall'
        };
      }
    } else if (wx + r > maxX) {
      const ov = wx + r - maxX;
      if (ov > maxOverlap) {
        maxOverlap = ov;
        bestHit = {
          hit: true,
          pushX: -ov,
          pushZ: 0,
          impactX: maxX,
          impactZ: wz,
          normalX: -1,
          normalZ: 0,
          zone: pt.zone,
          kind: 'wall'
        };
      }
    }

    if (wz - r < minZ) {
      const ov = minZ - (wz - r);
      if (ov > maxOverlap) {
        maxOverlap = ov;
        bestHit = {
          hit: true,
          pushX: 0,
          pushZ: ov,
          impactX: wx,
          impactZ: minZ,
          normalX: 0,
          normalZ: 1,
          zone: pt.zone,
          kind: 'wall'
        };
      }
    } else if (wz + r > maxZ) {
      const ov = wz + r - maxZ;
      if (ov > maxOverlap) {
        maxOverlap = ov;
        bestHit = {
          hit: true,
          pushX: 0,
          pushZ: -ov,
          impactX: wx,
          impactZ: maxZ,
          normalX: 0,
          normalZ: -1,
          zone: pt.zone,
          kind: 'wall'
        };
      }
    }

    // 2. Hard architectural columns, walls, store counters & massage chairs
    for (const box of COLLISION_BOXES) {
      if (!isHardObstacleBox(box.id)) continue;
      const closestX = Math.max(box.minX, Math.min(wx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(wz, box.maxZ));
      const dx = wx - closestX;
      const dz = wz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < r * r) {
        let nx = 0;
        let nz = 1;
        let ov = r;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
          ov = r - dist;
        } else {
          const pL = Math.abs(wx - box.minX);
          const pR = Math.abs(wx - box.maxX);
          const pT = Math.abs(wz - box.minZ);
          const pB = Math.abs(wz - box.maxZ);
          const m = Math.min(pL, pR, pT, pB);
          if (m === pL) {
            nx = -1;
            nz = 0;
          } else if (m === pR) {
            nx = 1;
            nz = 0;
          } else if (m === pT) {
            nx = 0;
            nz = -1;
          } else {
            nx = 0;
            nz = 1;
          }
          ov = r + m;
        }

        if (ov > maxOverlap) {
          maxOverlap = ov;
          const isFountain = box.id === 'central-fountain-basin';
          const isChair = box.id.startsWith('atrium-massage-chair-');
          const isCol = box.id.startsWith('pier-') || box.id.startsWith('atrium-concrete-col-');
          const isBar = box.id === 'highlands-espresso-bar';
          const isCounter =
            box.id === 'counter-clothing' ||
            box.id === 'vascara-pos-counter' ||
            box.id.startsWith('winmart-checkout-');
          const isCabinet =
            box.id.startsWith('jewelry-l-counter') ||
            box.id === 'jewelry-eyewear-cabinet' ||
            box.id.startsWith('uniqlo-front-glass-showcase') ||
            box.id.startsWith('shoe-arch-') ||
            (box.id.startsWith('winmart-') && !box.id.startsWith('winmart-checkout-')) ||
            box.id === 'highlands-banquette' ||
            box.id === 'atm-cash-corner';
          const chairId = isChair
            ? (box.id.replace('atrium-massage-', '') as MassageChairId)
            : undefined;
          bestHit = {
            hit: true,
            pushX: nx * ov,
            pushZ: nz * ov,
            impactX: closestX,
            impactZ: closestZ,
            normalX: nx,
            normalZ: nz,
            zone: pt.zone,
            kind: isFountain
              ? 'fountain'
              : isChair
                ? 'chair'
                : isBar
                  ? 'bar'
                  : isCounter
                    ? 'counter'
                    : isCabinet
                      ? 'cabinet'
                      : isCol
                        ? 'column'
                        : 'wall',
            chairId
          };
        }
      }
    }
  }

  // Circular Central Fountain marble basin rim collision (radius 4.48m centered at (0, 0))
  const FOUNTAIN_RIM_RADIUS = 4.48;
  for (const pt of CAR_TEST_POINTS) {
    const wx = candX + pt.lx * cosY + pt.lz * sinY;
    const wz = candZ - pt.lx * sinY + pt.lz * cosY;
    const dist = Math.hypot(wx, wz);
    const minD = FOUNTAIN_RIM_RADIUS + pt.r;
    if (dist < minD) {
      const ov = minD - dist;
      if (ov > maxOverlap) {
        maxOverlap = ov;
        const inv = dist > 1e-4 ? 1 / dist : 1;
        const nx = wx * inv;
        const nz = wz * inv;
        bestHit = {
          hit: true,
          pushX: nx * ov,
          pushZ: nz * ov,
          impactX: nx * FOUNTAIN_RIM_RADIUS,
          impactZ: nz * FOUNTAIN_RIM_RADIUS,
          normalX: nx,
          normalZ: nz,
          zone: pt.zone,
          kind: 'fountain'
        };
      }
    }
  }

  // Also explicitly verify against all atrium massage chairs in case bounds differ
  for (const ch of ATRIUM_MASSAGE_CHAIRS) {
    const chX = ch.position[0];
    const chZ = ch.position[2];
    for (const pt of CAR_TEST_POINTS) {
      const wx = candX + pt.lx * cosY + pt.lz * sinY;
      const wz = candZ - pt.lx * sinY + pt.lz * cosY;
      const dx = wx - chX;
      const dz = wz - chZ;
      const dist = Math.hypot(dx, dz);
      const minD = pt.r + 0.46;
      if (dist < minD) {
        const ov = minD - dist;
        if (ov > maxOverlap) {
          maxOverlap = ov;
          const inv = dist > 1e-4 ? 1 / dist : 1;
          bestHit = {
            hit: true,
            pushX: dx * inv * ov,
            pushZ: dz * inv * ov,
            impactX: chX + dx * inv * 0.44,
            impactZ: chZ + dz * inv * 0.44,
            normalX: dx * inv,
            normalZ: dz * inv,
            zone: pt.zone,
            kind: 'chair',
            chairId: ch.id
          };
        }
      }
    }
  }

  return bestHit;
}

/**
 * Records visible dent damage on the car AND a persistent crack/debris decal at the wall/column/chair impact point.
 */
export function recordHardImpact(hit: HardCollisionResult, impactSpeed: number, nowSec: number): void {
  const severity = THREE.MathUtils.clamp(0.32 + impactSpeed * 0.16, 0.34, 1.0);
  liveCarState.damage[hit.zone] = Math.min(1, liveCarState.damage[hit.zone] + severity * 0.65);
  // Propagate slight buckling to adjacent center bumper when corner hits hard
  if (hit.zone === 'frontLeft' || hit.zone === 'frontRight') {
    liveCarState.damage.frontCenter = Math.min(1, liveCarState.damage.frontCenter + severity * 0.28);
  } else if (hit.zone === 'rearLeft' || hit.zone === 'rearRight') {
    liveCarState.damage.rearCenter = Math.min(1, liveCarState.damage.rearCenter + severity * 0.28);
  }
  liveCarState.damageSeq += 1;
  liveCarState.lastHardImpactAt = nowSec;
  liveCarState.impactShake = Math.max(liveCarState.impactShake, severity * 0.16);
  liveCarState.lastImpactWorldX = hit.impactX;
  liveCarState.lastImpactWorldY = 0.66;
  liveCarState.lastImpactWorldZ = hit.impactZ;

  // Shift & scuff massage chair if hit
  if (hit.chairId) {
    if (!liveCarState.chairDamage[hit.chairId]) {
      liveCarState.chairDamage[hit.chairId] = { offsetX: 0, offsetZ: 0, yawOffset: 0, dentLevel: 0 };
    }
    const cd = liveCarState.chairDamage[hit.chairId];
    cd.offsetX = THREE.MathUtils.clamp(cd.offsetX - hit.normalX * 0.08 * severity, -0.18, 0.18);
    cd.offsetZ = THREE.MathUtils.clamp(cd.offsetZ - hit.normalZ * 0.08 * severity, -0.18, 0.18);
    cd.yawOffset = THREE.MathUtils.clamp(cd.yawOffset + (hit.normalZ >= 0 ? 0.12 : -0.12) * severity, -0.32, 0.32);
    cd.dentLevel = Math.min(1, cd.dentLevel + severity * 0.6);
  }

  // Avoid stacking duplicate cracks at the exact same spot (glass doors spawn falling glass shards instead of concrete cracks)
  if (hit.kind === 'glass_door') {
    liveCarState.entranceGlassShattered = true;
    liveCarState.glassShatterSeq += 1;
    liveCarState.glassShatterImpactX = THREE.MathUtils.clamp(hit.impactX, -4.2, 4.2);
    liveCarState.glassShatterSpeed = Math.max(impactSpeed, 2.2);
    return;
  }
  const tooClose = liveCarState.wallImpacts.some(
    (m) => Math.hypot(m.x - hit.impactX, m.z - hit.impactZ) < 0.42
  );
  if (!tooClose) {
    liveCarState.wallImpacts.push({
      id: ++liveCarState.wallImpactSeq,
      x: hit.impactX + hit.normalX * 0.018,
      y: hit.kind === 'chair' ? 0.56 : hit.kind === 'fountain' ? 0.58 : 0.76,
      z: hit.impactZ + hit.normalZ * 0.018,
      nx: hit.normalX,
      nz: hit.normalZ,
      severity,
      kind:
        hit.kind === 'fountain'
          ? 'fountain'
          : hit.kind === 'chair'
            ? 'chair'
            : hit.kind === 'column'
              ? 'column'
              : 'wall'
    });
    if (liveCarState.wallImpacts.length > 24) {
      liveCarState.wallImpacts.shift();
    }
  }
}

// Solid player collision against the parked Hyundai Tucson SUV + all live dynamic props
// (34 corridor potted plants, showroom totems/bollards, freestanding mirrors, and light shop fixtures)
registerExtraPlayerCollider((inX, inZ, radius, skipBoxId) => {
  let x = inX;
  let z = inZ;

  if (liveCarState.boardingState === 'outside') {
    [x, z] = resolvePlayerAgainstCar(x, z, radius);
  }

  for (const prop of liveCarState.dynamicProps.values()) {
    if (prop.mounted === false) continue;
    if (prop.kind === 'bench') continue;
    if (isSolidHeavyFixtureId(prop.id)) continue;
    if (
      skipBoxId &&
      (prop.id === skipBoxId ||
        skipBoxId === `highlands-chair-${prop.id}` ||
        prop.id.startsWith(skipBoxId))
    ) {
      continue;
    }

    let propR = prop.radius;
    if (prop.knocked) {
      propR = Math.min(prop.radius, 0.36);
    } else if (prop.kind === 'mirror') {
      propR = Math.min(prop.radius, 0.42);
    } else if (prop.kind === 'fixture') {
      propR = prop.id.startsWith('hl-seat-') ? 0.23 : Math.min(prop.radius, 0.46);
    }

    const dx = x - prop.x;
    const dz = z - prop.z;
    const minD = radius + propR;
    const dSq = dx * dx + dz * dz;
    if (dSq < minD * minD) {
      if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        x += (dx / d) * push;
        z += (dz / d) * push;
      } else {
        x += minD;
      }
    }
  }

  return [x, z];
});

