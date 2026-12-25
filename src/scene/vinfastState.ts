import * as THREE from 'three';
import {
  COLLISION_BOXES,
  MALL_BOUNDS,
  registerExtraPlayerCollider,
  resolveObstacleCollision
} from './mallLayout';
import { FOUNTAIN_BENCHES } from './verticalTransportState';
import { ATRIUM_MASSAGE_CHAIRS, type MassageChairId } from './massageState';
import {
  isHardObstacleBox,
  liveCarState,
  TUCSON_DIMS,
  worldToCarLocal,
  type HardCollisionResult
} from './carState';

export type VinFastColorId = 'green' | 'red' | 'yellow' | 'grey' | 'black';

export interface VinFastScooterSpec {
  id: VinFastColorId;
  nameVi: string;
  modelName: string;
  bodyHex: string;
  accentHex: string;
  seatHex: string;
  plinthHex: string;
  homeX: number;
  homeY: number;
  homeZ: number;
  homeYaw: number;
  isCenterHero?: boolean;
}

export const VINFAST_PRICE_VND = 20_000_000;

export const VINFAST_SHOWROOM_CENTER = {
  x: 46.6,
  z: 0.0
} as const;

export const VINFAST_SALESMAN_POS = {
  x: 43.2,
  z: -5.2,
  rotY: -Math.PI / 2
} as const;

/**
 * 5 bright, vibrant VinFast electric scooter color editions lined up along the East Grand Avenue
 * ("Khu trưng bày xe máy Vinfast") facing West (-X) toward the moving escalators & Central Fountain.
 */
export const VINFAST_SCOOTER_SPECS: VinFastScooterSpec[] = [
  {
    id: 'green',
    nameVi: 'Xanh Ngọc Tươi',
    modelName: 'VinFast Evo200 Xanh Ngọc',
    bodyHex: '#22c55e',
    accentHex: '#4ade80',
    seatHex: '#4a3528',
    plinthHex: '#ef4444',
    homeX: 46.15,
    homeY: 0.16,
    homeZ: -4.1,
    homeYaw: -Math.PI / 2 + 0.28
  },
  {
    id: 'red',
    nameVi: 'Đỏ Tươi',
    modelName: 'VinFast Evo200 Đỏ Tươi',
    bodyHex: '#f42838',
    accentHex: '#ff5260',
    seatHex: '#2a262c',
    plinthHex: '#ffd11a',
    homeX: 45.88,
    homeY: 0.16,
    homeZ: -2.05,
    homeYaw: -Math.PI / 2 + 0.14
  },
  {
    id: 'yellow',
    nameVi: 'Vàng Chanh Sáng',
    modelName: 'VinFast Evo200 Vàng Sáng',
    bodyHex: '#ffdc26',
    accentHex: '#fff066',
    seatHex: '#262830',
    plinthHex: '#ffffff',
    homeX: 46.95,
    homeY: 0.44,
    homeZ: 0.0,
    homeYaw: 0,
    isCenterHero: true
  },
  {
    id: 'grey',
    nameVi: 'Trắng Ngọc Sáng',
    modelName: 'VinFast Evo200 Trắng Ngọc',
    bodyHex: '#e2ebf2',
    accentHex: '#f8fbff',
    seatHex: '#30343d',
    plinthHex: '#ffd11a',
    homeX: 45.88,
    homeY: 0.16,
    homeZ: 2.05,
    homeYaw: -Math.PI / 2 - 0.14
  },
  {
    id: 'black',
    nameVi: 'Xanh Dương Sáng',
    modelName: 'VinFast Evo200 Xanh Dương',
    bodyHex: '#38bdf8',
    accentHex: '#7dd3fc',
    seatHex: '#282c34',
    plinthHex: '#ef4444',
    homeX: 46.15,
    homeY: 0.16,
    homeZ: 4.1,
    homeYaw: -Math.PI / 2 - 0.28
  }
];

export function getVinFastSpecByColor(colorId: VinFastColorId | null): VinFastScooterSpec | null {
  if (!colorId) return null;
  return VINFAST_SCOOTER_SPECS.find((s) => s.id === colorId) ?? null;
}

export const SCOOTER_DIMS = {
  halfWidth: 0.36,
  halfLength: 0.96,
  wheelbase: 1.32,
  maxSteerRad: 0.56,
  maxForwardSpeed: 7.4,
  maxReverseSpeed: 2.2
} as const;

/**
 * Shared 60fps mutable state for the player's owned/ridden VinFast electric scooter.
 * Local frame: +Z = front wheel/headlight, -Z = rear wheel/taillight.
 */
export const liveScooterState = {
  activeColorId: null as VinFastColorId | null,
  hasDrivenOffStage: false,
  isRiding: false,

  // World transform of the active owned scooter
  x: 44.5,
  y: 0.0,
  z: 0.0,
  yaw: -Math.PI / 2,

  // Motion & controls
  speed: 0,
  steerInput: 0, // -1 (left) .. +1 (right)
  steerAngle: 0, // radians, + = turn left
  leanAngle: 0, // banking lean into curves
  wheelSpin: 0,
  throttleActive: false, // "Tay ga"
  brakeActive: false, // "Lùi" (slows to stop, then gentle reverse)
  hornActive: false, // "Còi"

  // Lights & smart-key flash animation
  unlockFlashUntilMs: 0,
  headlightOn: false,
  brakingLightOn: false,
  lastImpactAt: -10,

  // Crash-stop, shatter debris burst & rider 1-foot-down support state
  crashStopUntilMs: 0,
  crashJoltAtMs: 0,
  footDownBlend: 1, // 0 = both feet on floorboard, 1 = left foot planted on floor
  crashEventSeq: 0,
  crashImpactX: 0,
  crashImpactY: 0.5,
  crashImpactZ: 0,
  crashImpactKind: 'prop' as 'prop' | 'glass' | 'fixture',

  // Master scooter key bundle dropped by VinFast sales NPC when knocked down (unlocks ANY scooter!)
  keyBundleDropped: false,
  keyBundleCollected: false,
  keyBundleX: 43.2,
  keyBundleY: 0.03,
  keyBundleZ: -4.8,
  keyBundleSpin: 0,
  keyBundleVx: 0,
  keyBundleVy: 0,
  keyBundleVz: 0,
  keyBundleRotY: 0,

  // Per-scooter saved parked transforms so player can switch between ANY of the 5 scooters with the master keys!
  parkedScooters: {} as Partial<
    Record<VinFastColorId, { x: number; y: number; z: number; yaw: number; unlocked: boolean }>
  >,

  // Live Three.js scene-graph handles of the active owned scooter for zero-lag 1:1 handlebar grip IK
  rootObj: null as THREE.Object3D | null,
  leanObj: null as THREE.Object3D | null,
  forkObj: null as THREE.Object3D | null,
  leftGripObj: null as THREE.Object3D | null,
  rightGripObj: null as THREE.Object3D | null
};

/** Drop a shiny ring of VinFast master scooter keys onto the mall floor from the knocked-down sales NPC. */
export function spawnDroppedVinFastKeyBundle(
  originX: number,
  originZ: number,
  throwDirX: number,
  throwDirZ: number
): void {
  const len = Math.hypot(throwDirX, throwDirZ) || 1;
  const nx = throwDirX / len;
  const nz = throwDirZ / len;
  liveScooterState.keyBundleDropped = true;
  liveScooterState.keyBundleCollected = false;
  liveScooterState.keyBundleX = originX + nx * 0.45;
  liveScooterState.keyBundleY = 0.86;
  liveScooterState.keyBundleZ = originZ + nz * 0.45;
  liveScooterState.keyBundleVx = nx * 2.15;
  liveScooterState.keyBundleVy = 2.4;
  liveScooterState.keyBundleVz = nz * 2.15;
  liveScooterState.keyBundleRotY = Math.atan2(nx, nz);
}

/** Place or switch the active controllable scooter to the specified color edition. */
export function initOwnedScooterTransform(colorId: VinFastColorId): void {
  const spec = getVinFastSpecByColor(colorId);
  if (!spec) return;
  // Save previous active scooter's parked transform if switching scooters
  if (liveScooterState.activeColorId && liveScooterState.activeColorId !== colorId) {
    liveScooterState.parkedScooters[liveScooterState.activeColorId] = {
      x: liveScooterState.x,
      y: liveScooterState.y,
      z: liveScooterState.z,
      yaw: liveScooterState.yaw,
      unlocked: true
    };
  }
  const saved = liveScooterState.parkedScooters[colorId];
  liveScooterState.activeColorId = colorId;
  liveScooterState.hasDrivenOffStage = Boolean(saved);
  liveScooterState.isRiding = false;
  liveScooterState.x = saved ? saved.x : spec.homeX;
  liveScooterState.y = saved ? saved.y : spec.homeY;
  liveScooterState.z = saved ? saved.z : spec.homeZ;
  liveScooterState.yaw = saved ? saved.yaw : spec.homeYaw;
  liveScooterState.speed = 0;
  liveScooterState.steerInput = 0;
  liveScooterState.steerAngle = 0;
  liveScooterState.leanAngle = 0;
  liveScooterState.throttleActive = false;
  liveScooterState.brakeActive = false;
  liveScooterState.hornActive = false;
  liveScooterState.headlightOn = false;
  liveScooterState.crashStopUntilMs = 0;
  liveScooterState.crashJoltAtMs = 0;
  liveScooterState.footDownBlend = 1;
}

/** Returns current world (x, y, z) of any of the 5 scooters (accounting for active or previously moved bikes). */
export function getScooterCurrentWorldPos(colorId: VinFastColorId): [number, number, number] {
  if (liveScooterState.activeColorId === colorId) {
    return [liveScooterState.x, liveScooterState.y, liveScooterState.z];
  }
  const saved = liveScooterState.parkedScooters[colorId];
  if (saved) return [saved.x, saved.y, saved.z];
  const spec = getVinFastSpecByColor(colorId);
  return spec ? [spec.homeX, spec.homeY, spec.homeZ] : [12, 0, 18];
}

/** Convert scooter-local (lx, lz) into world (wx, wz). */
export function scooterLocalToWorld(lx: number, lz: number): [number, number] {
  const c = Math.cos(liveScooterState.yaw);
  const s = Math.sin(liveScooterState.yaw);
  return [
    liveScooterState.x + lx * c + lz * s,
    liveScooterState.z - lx * s + lz * c
  ];
}

/** Convert world (wx, wz) into scooter-local (lx, lz). */
export function worldToScooterLocal(wx: number, wz: number): [number, number] {
  const dx = wx - liveScooterState.x;
  const dz = wz - liveScooterState.z;
  const c = Math.cos(liveScooterState.yaw);
  const s = Math.sin(liveScooterState.yaw);
  return [dx * c - dz * s, dx * s + dz * c];
}

/** World position of the rider's seat pocket shifted forward on the front saddle so both hands grip the handlebars cleanly. */
export function getScooterSeatWorldPos(): [number, number, number] {
  const [wx, wz] = scooterLocalToWorld(0, -0.055);
  return [wx, liveScooterState.y + 0.742, wz];
}

/** World position where player stands cleanly beside the scooter after dismounting (auto-picks unobstructed side). */
export function getScooterDismountWorldPos(): [number, number] {
  const candidates: Array<[number, number]> = [
    scooterLocalToWorld(0.80, -0.10),
    scooterLocalToWorld(-0.80, -0.10),
    scooterLocalToWorld(0, -1.25),
    scooterLocalToWorld(0, 1.25)
  ];
  let best = candidates[0];
  let bestShift = Infinity;
  for (const [cx, cz] of candidates) {
    const [rx, rz] = resolveObstacleCollision(cx, cz, 0.32);
    const shift = Math.hypot(rx - cx, rz - cz);
    if (shift < bestShift) {
      bestShift = shift;
      best = [rx, rz];
      if (shift < 0.03) break;
    }
  }
  return best;
}

/**
 * Tests whether a scooter at (candX, candZ, candYaw) overlaps ANY physical mall object
 * (all COLLISION_BOXES including tables/chairs/racks/planters, fountain rim & benches,
 * massage chairs, parked Hyundai Tucson, other VinFast scooters, or mounted intact props).
 */
function scooterHasAnyOverlap(
  candX: number,
  candZ: number,
  candYaw: number,
  excludeColorId: VinFastColorId | null
): boolean {
  const cosY = Math.cos(candYaw);
  const sinY = Math.sin(candYaw);
  const minX = MALL_BOUNDS.minX + 0.14;
  const maxX = MALL_BOUNDS.maxX - 0.14;
  const minZ = MALL_BOUNDS.minZ + 0.16;
  const maxZ = MALL_BOUNDS.maxZ - 0.16;

  for (const pt of SCOOTER_TEST_POINTS) {
    const wx = candX + pt.lx * cosY + pt.lz * sinY;
    const wz = candZ - pt.lx * sinY + pt.lz * cosY;
    const r = pt.r + 0.04;

    if (wx - r < minX || wx + r > maxX || wz - r < minZ || wz + r > maxZ) return true;
    // Circular central fountain basin rim
    if (Math.hypot(wx, wz) < 4.50 + r) return true;

    // ALL static collision boxes (walls, counters, tables, chairs, shelves, planters, racks!)
    for (let i = 0; i < COLLISION_BOXES.length; i++) {
      const box = COLLISION_BOXES[i];
      if (box.id === 'central-fountain-basin') continue;
      const cx = Math.max(box.minX, Math.min(wx, box.maxX));
      const cz = Math.max(box.minZ, Math.min(wz, box.maxZ));
      const dx = wx - cx;
      const dz = wz - cz;
      if (dx * dx + dz * dz < r * r) return true;
    }

    // 6 rotated Fountain Benches OBBs
    for (let i = 0; i < FOUNTAIN_BENCHES.length; i++) {
      const b = FOUNTAIN_BENCHES[i];
      const relX = wx - b.x;
      const relZ = wz - b.z;
      const cb = Math.cos(b.rotY);
      const sb = Math.sin(b.rotY);
      const lx = relX * cb - relZ * sb;
      const lz = relX * sb + relZ * cb;
      const clx = Math.max(-1.28, Math.min(lx, 1.28));
      const clz = Math.max(-0.42, Math.min(lz, 0.42));
      const ddx = lx - clx;
      const ddz = lz - clz;
      if (ddx * ddx + ddz * ddz < r * r) return true;
    }

    // 5 Atrium Massage Chairs
    for (let i = 0; i < ATRIUM_MASSAGE_CHAIRS.length; i++) {
      const ch = ATRIUM_MASSAGE_CHAIRS[i];
      if (Math.hypot(wx - ch.position[0], wz - ch.position[2]) < r + 0.46) return true;
    }

    // Parked Hyundai Tucson
    const [clx, clz] = worldToCarLocal(wx, wz);
    if (Math.abs(clx) < TUCSON_DIMS.halfWidth + r && Math.abs(clz) < TUCSON_DIMS.halfLength + r) {
      return true;
    }

    // Other VinFast scooters
    for (let i = 0; i < VINFAST_SCOOTER_SPECS.length; i++) {
      const spec = VINFAST_SCOOTER_SPECS[i];
      if (spec.id === excludeColorId) continue;
      const saved = liveScooterState.parkedScooters[spec.id];
      const sx = saved ? saved.x : spec.homeX;
      const sz = saved ? saved.z : spec.homeZ;
      const syaw = saved ? saved.yaw : spec.homeYaw;
      const relX = wx - sx;
      const relZ = wz - sz;
      const cs = Math.cos(syaw);
      const ss = Math.sin(syaw);
      const lx = relX * cs - relZ * ss;
      const lz = relX * ss + relZ * cs;
      if (Math.abs(lx) < 0.34 + r && Math.abs(lz) < 0.88 + r) return true;
    }

    // Mounted intact knockable props (plants, stands, mirrors, movable shop fixtures)
    for (const prop of liveCarState.dynamicProps.values()) {
      if (prop.mounted === false || prop.knocked || prop.kind === 'bench') continue;
      const pr = Math.min(prop.radius, 0.48);
      if (Math.hypot(wx - prop.x, wz - prop.z) < r + pr) return true;
    }
  }
  return false;
}

/**
 * Resolves a dismounted VinFast scooter cleanly out of ANY overlapping chair, table, shelf,
 * planter, rack, fountain bench, pillar, car, or wall so parked scooters NEVER clip into objects.
 */
export function resolveScooterParkingCollision(
  startX: number,
  startZ: number,
  yaw: number,
  excludeColorId: VinFastColorId | null = liveScooterState.activeColorId
): [number, number] {
  if (!scooterHasAnyOverlap(startX, startZ, yaw, excludeColorId)) {
    return [startX, startZ];
  }
  // Search concentric expanding rings (preferring smallest displacement, biasing behind/beside)
  const radii = [0.22, 0.45, 0.72, 1.02, 1.38, 1.80, 2.30, 2.90];
  const angles = 16;
  for (let ri = 0; ri < radii.length; ri++) {
    const dist = radii[ri];
    for (let ai = 0; ai < angles; ai++) {
      const ang = yaw + Math.PI + (ai / angles) * Math.PI * 2;
      const cx = startX + Math.sin(ang) * dist;
      const cz = startZ + Math.cos(ang) * dist;
      if (!scooterHasAnyOverlap(cx, cz, yaw, excludeColorId)) {
        return [cx, cz];
      }
    }
  }
  // Fallback: push scooter center via standard obstacle resolver
  return resolveObstacleCollision(startX, startZ, 0.56);
}

const SCOOTER_TEST_POINTS: Array<{ lx: number; lz: number; r: number }> = [
  { lx: 0, lz: 0.84, r: 0.24 },
  { lx: 0.22, lz: 0.42, r: 0.20 },
  { lx: -0.22, lz: 0.42, r: 0.20 },
  { lx: 0.22, lz: -0.35, r: 0.20 },
  { lx: -0.22, lz: -0.35, r: 0.20 },
  { lx: 0, lz: -0.80, r: 0.24 }
];

/**
 * Tests the VinFast scooter against all hard mall walls, entrance glass doors,
 * columns, cabinets, checkout counters, espresso bar, massage chairs, AND the Hyundai Tucson!
 */
export function testScooterHardObstacles(
  candX: number,
  candZ: number,
  candYaw: number
): HardCollisionResult | null {
  const cosY = Math.cos(candYaw);
  const sinY = Math.sin(candYaw);

  let bestHit: HardCollisionResult | null = null;
  let maxOverlap = 0;

  for (const pt of SCOOTER_TEST_POINTS) {
    const wx = candX + pt.lx * cosY + pt.lz * sinY;
    const wz = candZ - pt.lx * sinY + pt.lz * cosY;
    const r = pt.r;
    const zone = pt.lz >= 0 ? 'frontCenter' : 'rearCenter';

    // 1. Outer mall walls & main glass entrance
    const minX = MALL_BOUNDS.minX + 0.12;
    const maxX = MALL_BOUNDS.maxX - 0.12;
    const minZ = MALL_BOUNDS.minZ + 0.15;
    const maxZ = MALL_BOUNDS.maxZ - 0.15;

    if (wx - r < minX) {
      const ov = minX - (wx - r);
      if (ov > maxOverlap) {
        maxOverlap = ov;
        const hitGlass = Math.abs(wz) < 4.75;
        bestHit = {
          hit: true,
          pushX: ov,
          pushZ: 0,
          impactX: minX,
          impactZ: wz,
          normalX: 1,
          normalZ: 0,
          zone,
          kind: hitGlass ? 'glass_door' : 'wall'
        };
      }
    } else if (wx + r > maxX) {
      const ov = wx + r - maxX;
      if (ov > maxOverlap) {
        maxOverlap = ov;
        bestHit = { hit: true, pushX: -ov, pushZ: 0, impactX: maxX, impactZ: wz, normalX: -1, normalZ: 0, zone, kind: 'wall' };
      }
    }

    if (wz - r < minZ) {
      const ov = minZ - (wz - r);
      if (ov > maxOverlap) {
        maxOverlap = ov;
        bestHit = { hit: true, pushX: 0, pushZ: ov, impactX: wx, impactZ: minZ, normalX: 0, normalZ: 1, zone, kind: 'wall' };
      }
    } else if (wz + r > maxZ) {
      const ov = wz + r - maxZ;
      if (ov > maxOverlap) {
        maxOverlap = ov;
        bestHit = { hit: true, pushX: 0, pushZ: -ov, impactX: wx, impactZ: maxZ, normalX: 0, normalZ: -1, zone, kind: 'wall' };
      }
    }

    // 2. Hard interior obstacles (walls, columns, cabinets, checkout counters, bar, massage chairs, backdrops)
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
          if (m === pL) { nx = -1; nz = 0; }
          else if (m === pR) { nx = 1; nz = 0; }
          else if (m === pT) { nx = 0; nz = -1; }
          else { nx = 0; nz = 1; }
          ov = r + m;
        }

        if (ov > maxOverlap) {
          maxOverlap = ov;
          const isChair = box.id.startsWith('atrium-massage-chair-');
          const isCol = box.id.startsWith('pier-');
          const isBar = box.id === 'highlands-espresso-bar';
          const isCounter =
            box.id === 'counter-clothing' ||
            box.id === 'vascara-pos-counter' ||
            box.id.startsWith('winmart-checkout-');
          const isCabinet =
            box.id.startsWith('jewelry-l-counter') ||
            box.id === 'jewelry-eyewear-cabinet' ||
            box.id.startsWith('uniqlo-front-glass-showcase') ||
            box.id.startsWith('winmart-wall-') ||
            box.id.startsWith('winmart-sanaky-') ||
            box.id.startsWith('winmart-gondola-') ||
            box.id === 'highlands-banquette' ||
            box.id === 'atm-cash-corner';
          const chairId = isChair ? (box.id.replace('atrium-massage-', '') as MassageChairId) : undefined;
          bestHit = {
            hit: true,
            pushX: nx * ov,
            pushZ: nz * ov,
            impactX: closestX,
            impactZ: closestZ,
            normalX: nx,
            normalZ: nz,
            zone,
            kind: isChair ? 'chair' : isBar ? 'bar' : isCounter ? 'counter' : isCabinet ? 'cabinet' : isCol ? 'column' : 'wall',
            chairId
          };
        }
      }
    }

    // 3. Solid collision against the parked Hyundai Tucson SUV
    const [clx, clz] = worldToCarLocal(wx, wz);
    const padX = TUCSON_DIMS.halfWidth + r;
    const padZ = TUCSON_DIMS.halfLength + r;
    if (Math.abs(clx) < padX && Math.abs(clz) < padZ) {
      const penX = padX - Math.abs(clx);
      const penZ = padZ - Math.abs(clz);
      const ov = Math.min(penX, penZ);
      if (ov > maxOverlap) {
        maxOverlap = ov;
        const carCos = Math.cos(liveCarState.yaw);
        const carSin = Math.sin(liveCarState.yaw);
        const localNx = penX < penZ ? (clx >= 0 ? 1 : -1) : 0;
        const localNz = penX < penZ ? 0 : (clz >= 0 ? 1 : -1);
        const nx = localNx * carCos + localNz * carSin;
        const nz = -localNx * carSin + localNz * carCos;
        bestHit = {
          hit: true,
          pushX: nx * ov,
          pushZ: nz * ov,
          impactX: wx - nx * r,
          impactZ: wz - nz * r,
          normalX: nx,
          normalZ: nz,
          zone,
          kind: 'wall'
        };
      }
    }
  }

  // 4. Explicit check against massage chair circles
  for (const ch of ATRIUM_MASSAGE_CHAIRS) {
    const chX = ch.position[0];
    const chZ = ch.position[2];
    for (const pt of SCOOTER_TEST_POINTS) {
      const wx = candX + pt.lx * cosY + pt.lz * sinY;
      const wz = candZ - pt.lx * sinY + pt.lz * cosY;
      const dx = wx - chX;
      const dz = wz - chZ;
      const dist = Math.hypot(dx, dz);
      const minD = pt.r + 0.44;
      if (dist < minD) {
        const ov = minD - dist;
        if (ov > maxOverlap) {
          maxOverlap = ov;
          const inv = dist > 1e-4 ? 1 / dist : 1;
          bestHit = {
            hit: true,
            pushX: dx * inv * ov,
            pushZ: dz * inv * ov,
            impactX: chX + dx * inv * 0.42,
            impactZ: chZ + dz * inv * 0.42,
            normalX: dx * inv,
            normalZ: dz * inv,
            zone: pt.lz >= 0 ? 'frontCenter' : 'rearCenter',
            kind: 'chair',
            chairId: ch.id
          };
        }
      }
    }
  }

  // 5. Circular Central Fountain marble basin rim (radius 4.48m centered at (0, 0))
  const FOUNTAIN_RIM_RADIUS = 4.48;
  for (const pt of SCOOTER_TEST_POINTS) {
    const wx = candX + pt.lx * cosY + pt.lz * sinY;
    const wz = candZ - pt.lx * sinY + pt.lz * cosY;
    const dist = Math.hypot(wx, wz);
    const minD = FOUNTAIN_RIM_RADIUS + pt.r;
    if (dist < minD) {
      const ov = minD - dist;
      if (ov > maxOverlap) {
        maxOverlap = ov;
        const inv = dist > 1e-4 ? 1 / dist : 1;
        bestHit = {
          hit: true,
          pushX: wx * inv * ov,
          pushZ: wz * inv * ov,
          impactX: wx * inv * FOUNTAIN_RIM_RADIUS,
          impactZ: wz * inv * FOUNTAIN_RIM_RADIUS,
          normalX: wx * inv,
          normalZ: wz * inv,
          zone: pt.lz >= 0 ? 'frontCenter' : 'rearCenter',
          kind: 'fountain'
        };
      }
    }
  }

  return bestHit;
}

// Solid OBB player collision against all 5 parked / stage-mounted VinFast electric scooters when on foot or sport gear
registerExtraPlayerCollider((inX, inZ, radius) => {
  if (liveScooterState.isRiding || liveCarState.boardingState !== 'outside') {
    return [inX, inZ];
  }
  let x = inX;
  let z = inZ;
  const halfW = 0.33;
  const halfL = 0.88;

  for (let i = 0; i < VINFAST_SCOOTER_SPECS.length; i++) {
    const spec = VINFAST_SCOOTER_SPECS[i];
    let sx = spec.homeX;
    let sz = spec.homeZ;
    let syaw = spec.homeYaw;
    if (liveScooterState.activeColorId === spec.id) {
      sx = liveScooterState.x;
      sz = liveScooterState.z;
      syaw = liveScooterState.yaw;
    } else {
      const saved = liveScooterState.parkedScooters[spec.id];
      if (saved) {
        sx = saved.x;
        sz = saved.z;
        syaw = saved.yaw;
      }
    }

    const relX = x - sx;
    const relZ = z - sz;
    const cosR = Math.cos(syaw);
    const sinR = Math.sin(syaw);
    const lx = relX * cosR - relZ * sinR;
    const lz = relX * sinR + relZ * cosR;
    const padX = halfW + radius;
    const padZ = halfL + radius;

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
      x = sx + nextLx * cosR + nextLz * sinR;
      z = sz - nextLx * sinR + nextLz * cosR;
    }
  }

  return [x, z];
});

