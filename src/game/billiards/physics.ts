import * as THREE from 'three';
import { BALL_REST_Y, BILLIARDS_TABLE_SCALE, WPA_SPECS } from './types';

/**
 * ============================================================================
 * TOURNAMENT 3D RIGID-BODY BILLIARDS PHYSICS ENGINE
 * ============================================================================
 * Grounded in established cue-sports mechanics (Han 2005, Mathavan et al. 2010,
 * Alciatore, and open-source TypeScript/Three.js simulator `tailuge/billiards`):
 *
 *  1. Full 6-DOF Ball State:
 *     - 3D position (x, y, z), linear velocity (vx, vy, vz),
 *       angular velocity (wx, wy, wz), and orientation quaternion q.
 *  2. Off-Center & Elevated Cue Impact:
 *     - Center hit (stun), high hit (topspin follow), low hit (backspin draw),
 *       left/right English (sidespin + squirt + masse curve when elevated),
 *       and elevated low/downward chop Jump Shot launching the ball airborne (y > REST_Y)
 *       with slate bounces and out-of-table jump detection!
 *  3. Sliding-to-Rolling Cloth Transition:
 *     - Evaluates perimeter contact slip velocity u_c = v_xz + w x (0, -R, 0).
 *     - Kinetic sliding friction (mu_s = 0.20) transitions naturally into
 *       low-resistance worsted-cloth pure roll (mu_r = 0.0145) + sidespin decay.
 *  4. Ball-to-Ball Elastic + Throw Friction Impact:
 *     - Restitution e_bb = 0.94 + tangential friction mu_bb = 0.055 (cut & spin throw)
 *       while preserving horizontal follow/draw spin for authentic post-impact action!
 *  5. Cushion Nose & Angled Pocket Jaw Collisions + Pocket Capture:
 *     - 6 straight cushions + 12 angled pocket jaw facings + rounded jaw corners.
 *     - Running vs Reverse English cushion rebound deflection.
 *     - Realistic pocket jaw rattle/rejection vs slate-shelf gravity drop!
 */

const R = WPA_SPECS.ballRadiusM;
const M = WPA_SPECS.ballMassKg;
const M_CUE = WPA_SPECS.cueMassKg;
const INERTIA = (2 / 5) * M * R * R;
const G = WPA_SPECS.gravity;

const MU_SLIDE = 0.205;
const MU_ROLL = 0.0145;
const MU_SPIN_Z = 0.012;
const E_BALL_BALL = 0.94;
const MU_BALL_BALL = 0.055;
const E_CUSHION = 0.77;
const MU_CUSHION = 0.175;
const E_SLATE_BOUNCE = 0.52;

export type BallSimStatus = 'active' | 'falling' | 'pocketed' | 'jumped_out';

export interface BallBody {
  id: number; // 0 = cue ball, 1..15 = object balls
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  quat: THREE.Quaternion;
  status: BallSimStatus;
  pocketIndex: number;
  fallProgress: number;
  pocketCenterX: number;
  pocketCenterZ: number;
}

export interface CushionSegment2D {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  nx: number; // unit inward normal (pointing toward table interior)
  nz: number;
  length: number;
  isJaw: boolean;
}

export interface PocketSpec {
  index: number;
  /** Center of pocket hole where ball drops */
  hx: number;
  hz: number;
  /** Slate shelf capture radius: once ball center enters this radius, gravity pulls it in */
  captureRadius: number;
  isCorner: boolean;
}

const S_TBL = BILLIARDS_TABLE_SCALE;

export const TABLE_POCKETS: readonly PocketSpec[] = [
  // Note: Blender (x, y) exports to Three.js (x, -y) -> symmetric across +-Z, scaled 1.18x!
  { index: 0, hx: -1.272 * S_TBL, hz: -0.638 * S_TBL, captureRadius: 0.060 * S_TBL, isCorner: true },
  { index: 1, hx: 1.272 * S_TBL, hz: -0.638 * S_TBL, captureRadius: 0.060 * S_TBL, isCorner: true },
  { index: 2, hx: -1.272 * S_TBL, hz: 0.638 * S_TBL, captureRadius: 0.060 * S_TBL, isCorner: true },
  { index: 3, hx: 1.272 * S_TBL, hz: 0.638 * S_TBL, captureRadius: 0.060 * S_TBL, isCorner: true },
  { index: 4, hx: 0.0, hz: -0.668 * S_TBL, captureRadius: 0.063 * S_TBL, isCorner: false },
  { index: 5, hx: 0.0, hz: 0.668 * S_TBL, captureRadius: 0.063 * S_TBL, isCorner: false }
];

function makeSeg(ax: number, az: number, bx: number, bz: number, interiorPointX = 0, interiorPointZ = 0, isJaw = false): CushionSegment2D {
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz) || 1e-6;
  let nx = -dz / length;
  let nz = dx / length;
  // Ensure normal points toward table center (0, 0)
  const toCenterX = interiorPointX - (ax + bx) * 0.5;
  const toCenterZ = interiorPointZ - (az + bz) * 0.5;
  if (nx * toCenterX + nz * toCenterZ < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { ax, az, bx, bz, nx, nz, length, isJaw };
}

/**
 * Exact 18 Cushion & Pocket-Jaw Line Segments matching `ban_bia_chuyen_nghiep.glb`:
 * - Long rails at |Z| = 0.635m (split around center side pockets X in [-0.064, +0.064])
 * - Short rails at |X| = 1.270m (Z in [-0.553, +0.553])
 * - 12 angled pocket jaw facings guiding cleanly cut shots in while rattling inaccurate fast shots!
 */
export const TABLE_CUSHION_SEGMENTS: readonly CushionSegment2D[] = (() => {
  const segs: CushionSegment2D[] = [];
  for (const sz of [-1, 1] as const) {
    const zIn = sz * 0.635 * S_TBL;
    const zOut = sz * 0.682 * S_TBL;
    // Left long rail + corner jaw + side jaw
    segs.push(makeSeg(-1.188 * S_TBL, zIn, -0.064 * S_TBL, zIn, -0.6 * S_TBL, 0, false));
    segs.push(makeSeg(-1.232 * S_TBL, zOut, -1.188 * S_TBL, zIn, 0, 0, true));
    segs.push(makeSeg(-0.064 * S_TBL, zIn, -0.082 * S_TBL, zOut, -0.5 * S_TBL, 0, true));
    // Right long rail + side jaw + corner jaw
    segs.push(makeSeg(0.064 * S_TBL, zIn, 1.188 * S_TBL, zIn, 0.6 * S_TBL, 0, false));
    segs.push(makeSeg(0.082 * S_TBL, zOut, 0.064 * S_TBL, zIn, 0.5 * S_TBL, 0, true));
    segs.push(makeSeg(1.188 * S_TBL, zIn, 1.232 * S_TBL, zOut, 0, 0, true));
  }
  for (const sx of [-1, 1] as const) {
    const xIn = sx * 1.270 * S_TBL;
    const xOut = sx * 1.317 * S_TBL;
    segs.push(makeSeg(xIn, -0.553 * S_TBL, xIn, 0.553 * S_TBL, 0, 0, false));
    segs.push(makeSeg(xOut, -0.597 * S_TBL, xIn, -0.553 * S_TBL, 0, 0, true));
    segs.push(makeSeg(xIn, 0.553 * S_TBL, xOut, 0.597 * S_TBL, 0, 0, true));
  }
  return segs;
})();

export interface StepPhysicsEvents {
  firstHitBallId: number | null;
  ballCollisions: Array<{ a: number; b: number; speed: number; x: number }>;
  cushionHits: Array<{ ballId: number; speed: number; x: number }>;
  slateBounces: number[];
  newlyPocketed: number[];
  jumpedOutBalls: number[];
}

/**
 * Standard WPA 8-Ball 15-Ball Triangle Rack + Cue Ball at Head String:
 * - Row 0 (Apex at Foot Spot X = +0.635, Z = 0): Ball 1
 * - Row 2 Center: Ball 8 (Black 8-Ball)
 * - Row 4 Back Corners: 1 Solid (6) & 1 Stripe (13)
 * - Matches uploaded Photo 1 arrangement!
 */
export function createRegulationRackBalls(): BallBody[] {
  const balls: BallBody[] = [];

  const makeBall = (id: number, x: number, z: number): BallBody => ({
    id,
    x,
    y: BALL_REST_Y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    quat: new THREE.Quaternion(),
    status: 'active',
    pocketIndex: -1,
    fallProgress: 0,
    pocketCenterX: 0,
    pocketCenterZ: 0
  });

  // Cue ball behind Head String (X = -0.635m)
  balls.push(makeBall(0, WPA_SPECS.headStringX, 0));

  const rackOrder = [1, 14, 2, 3, 8, 12, 4, 10, 7, 15, 13, 9, 5, 11, 6];
  const spacing = WPA_SPECS.ballDiameterM + 0.00012; // 0.12mm realistic cloth contact tolerance
  const rowDx = spacing * Math.cos(Math.PI / 6);

  let idx = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const id = rackOrder[idx++];
      const jitX = (Math.random() - 0.5) * 0.00008;
      const jitZ = (Math.random() - 0.5) * 0.00008;
      const bx = WPA_SPECS.footSpotX + row * rowDx + jitX;
      const bz = (col - row * 0.5) * spacing + jitZ;
      balls.push(makeBall(id, bx, bz));
    }
  }

  balls.sort((a, b) => a.id - b.id);
  return balls;
}

/**
 * Applies an international-standard cue stick strike to the Cue Ball (`balls[0]`).
 * @param aimAngle Angle in XZ plane (radians, 0 = +X toward rack, +PI/2 = +Z)
 * @param power Normalized power in [0.03..1.0]
 * @param spinX Horizontal English in [-1..1] (-1 = Left English, +1 = Right English)
 * @param spinY Vertical tip offset in [-1..1] (+1 = Top Follow, 0 = Center Stun, -1 = Bottom Draw)
 * @param elevationDeg Cue stick elevation above horizontal in degrees [3..28]
 */
export function strikeCueBall(
  cueBall: BallBody,
  aimAngle: number,
  power: number,
  spinX: number,
  spinY: number,
  elevationDeg: number
): { launchSpeed: number; offCenterNorm: number } {
  const clampedPower = Math.max(0.03, Math.min(1.0, power));
  // Max break/power cue speed ~10.8 m/s (~24 mph professional break), soft touch ~0.45 m/s
  const vCue = 0.42 + Math.pow(clampedPower, 1.28) * 10.35;

  // Constrain tip offset inside max safe miscue circle (0.76 * R)
  let sx = spinX;
  let sy = spinY;
  const sMag = Math.hypot(sx, sy);
  if (sMag > 1.0) {
    sx /= sMag;
    sy /= sMag;
  }
  const maxOffset = 0.76 * R;
  const a = sx * maxOffset; // right/left offset
  const b = sy * maxOffset; // vertical top/bottom offset

  // Realistic low-deflection maple shaft squirt when applying left/right English
  const squirtAngle = -0.024 * sx * (0.4 + 0.6 * clampedPower);
  const effAngle = aimAngle + squirtAngle;
  const dx = Math.cos(effAngle);
  const dz = Math.sin(effAngle);

  // Right vector looking down aim direction: d x Y_up = (-dz, 0, dx)
  const rx = -dz;
  const rz = dx;

  const elevRad = THREE.MathUtils.degToRad(Math.max(2, Math.min(30, elevationDeg)));
  const cosE = Math.cos(elevRad);
  const sinE = Math.sin(elevRad);

  // Rigid-body cue-ball normal impulse (Marlow / Alciatore formula)
  const denom = 1 + M / M_CUE + (2.5 / (R * R)) * (a * a + b * b);
  const impulseMag = (2 * M * vCue) / denom;

  // Forward translational impulse
  const horizSpeed = (impulseMag * cosE) / M;
  cueBall.vx = dx * horizSpeed;
  cueBall.vz = dz * horizSpeed;

  // Jump / Chop Shot vertical slate rebound when cue is elevated (>= 11°) and striking center/low!
  if (elevationDeg >= 11 && clampedPower > 0.28) {
    const elevFactor = (elevationDeg - 10) / 18; // 0..1
    const lowChopBoost = sy <= 0.15 ? 1.0 + Math.max(0, -sy) * 0.45 : 0.55;
    const rawVy = (impulseMag / M) * sinE * 0.62 * elevFactor * lowChopBoost;
    cueBall.vy = rawVy > 0.36 ? Math.min(3.4, rawVy) : 0;
  } else {
    cueBall.vy = 0;
  }

  // Exact 3D angular impulse: dw = (r_hit x J) / I
  const backDepth = Math.sqrt(Math.max(0.08 * R * R, R * R - a * a - b * b));
  const hitX = -backDepth * dx + a * rx;
  const hitY = b;
  const hitZ = -backDepth * dz + a * rz;

  const jx = impulseMag * cosE * dx;
  const jy = -impulseMag * sinE;
  const jz = impulseMag * cosE * dz;

  // Cross product r_hit x J
  const tx = hitY * jz - hitZ * jy;
  const ty = hitZ * jx - hitX * jz;
  const tz = hitX * jy - hitY * jx;

  cueBall.wx = tx / INERTIA;
  cueBall.wy = ty / INERTIA;
  cueBall.wz = tz / INERTIA;

  return { launchSpeed: horizSpeed, offCenterNorm: Math.min(1, sMag) };
}

const _rotAxis = new THREE.Vector3();
const _deltaQuat = new THREE.Quaternion();

/**
 * Advances the entire 16-ball table by `dt` seconds using high-precision 240 Hz substeps.
 */
export function stepBilliardsPhysics(
  balls: BallBody[],
  dt: number,
  events: StepPhysicsEvents
): boolean {
  const clampedDt = Math.min(dt, 0.04);
  const substeps = Math.max(4, Math.ceil(clampedDt / (1 / 260)));
  const h = clampedDt / substeps;

  for (let step = 0; step < substeps; step++) {
    // 1. Integrate motion, gravity, cloth sliding/rolling friction, and pocket drop animation
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.status === 'pocketed' || b.status === 'jumped_out') continue;

      if (b.status === 'falling') {
        b.fallProgress = Math.min(1, b.fallProgress + h * 3.8);
        // Spiral smoothly into deep 21cm dark pocket well & sink below slate into shadow!
        b.x += (b.pocketCenterX - b.x) * Math.min(1, h * 15);
        b.z += (b.pocketCenterZ - b.z) * Math.min(1, h * 15);
        b.y = BALL_REST_Y - b.fallProgress * b.fallProgress * 0.185;
        b.vx *= 0.85;
        b.vz *= 0.85;
        integrateBallQuaternion(b, h);
        if (b.fallProgress >= 1) {
          b.status = 'pocketed';
          b.vx = b.vy = b.vz = 0;
          b.wx = b.wy = b.wz = 0;
        }
        continue;
      }

      // Position update
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.z += b.vz * h;

      // Airborne / Jump Shot vertical physics
      const isAirborne = b.y > BALL_REST_Y + 0.0006 || b.vy > 0.02;
      if (isAirborne) {
        b.vy -= G * h;
        // Slight air drag
        b.vx *= 1 - 0.08 * h;
        b.vz *= 1 - 0.08 * h;

        // Check if ball jumped completely outside outer table rails!
        if (Math.abs(b.x) > WPA_SPECS.outerApronHalfX || Math.abs(b.z) > WPA_SPECS.outerApronHalfZ) {
          b.status = 'jumped_out';
          b.vx = b.vy = b.vz = 0;
          events.jumpedOutBalls.push(b.id);
          continue;
        }

        if (b.y <= BALL_REST_Y) {
          b.y = BALL_REST_Y;
          const impactSpeed = -b.vy;
          if (impactSpeed > 0.24) {
            b.vy = impactSpeed * E_SLATE_BOUNCE;
            events.slateBounces.push(impactSpeed);
          } else {
            b.vy = 0;
          }
        }
      } else {
        b.y = BALL_REST_Y;
        b.vy = 0;

        // Cloth contact relative velocity: u_c = v_xz + w x (0, -R, 0) = (vx + R*wz, 0, vz - R*wx)
        const ucx = b.vx + R * b.wz;
        const ucz = b.vz - R * b.wx;
        const ucMag = Math.hypot(ucx, ucz);

        if (ucMag > 0.028) {
          // SLIDING PHASE: kinetic friction modifies BOTH translation and spin (enables Draw, Follow & Masse curve!)
          const decel = MU_SLIDE * G * h;
          const maxLinearDv = (ucMag / 3.5) * 1.05; // exact analytical stop-slip bound: du_c = 3.5 * dv
          const dv = Math.min(decel, maxLinearDv);
          const ux = ucx / ucMag;
          const uz = ucz / ucMag;

          b.vx -= ux * dv;
          b.vz -= uz * dv;

          // Torque from cloth friction at (0, -R, 0): r_c x F_f = (0, -R, 0) x (-f*ux, 0, -f*uz) = (R*f*uz, 0, -R*f*ux)
          const dw = (2.5 * dv) / R;
          b.wx += uz * dw;
          b.wz -= ux * dw;
        } else {
          // PURE ROLLING PHASE: lock spin to no-slip roll & apply smooth worsted cloth rolling resistance
          const speed = Math.hypot(b.vx, b.vz);
          if (speed > 0.0035) {
            const rollDecel = MU_ROLL * G * h;
            const nextSpeed = Math.max(0, speed - rollDecel);
            const scale = nextSpeed / speed;
            b.vx *= scale;
            b.vz *= scale;
            b.wz = -b.vx / R;
            b.wx = b.vz / R;
          } else {
            b.vx = 0;
            b.vz = 0;
            b.wx = 0;
            b.wz = 0;
          }
        }

        // Vertical sidespin (English wy) frictional decay on cloth spot
        if (Math.abs(b.wy) > 0.08) {
          const spinDrop = ((5 * MU_SPIN_Z * G) / (2 * R)) * h;
          if (Math.abs(b.wy) <= spinDrop) b.wy = 0;
          else b.wy -= Math.sign(b.wy) * spinDrop;
        } else {
          b.wy = 0;
        }
      }

      integrateBallQuaternion(b, h);

      // 2. Check Pocket Capture (only if ball is close enough to bed height, not flying high over pocket!)
      if (b.y - BALL_REST_Y < 0.025) {
        for (let p = 0; p < TABLE_POCKETS.length; p++) {
          const pk = TABLE_POCKETS[p];
          const dxp = b.x - pk.hx;
          const dzp = b.z - pk.hz;
          const dist = Math.hypot(dxp, dzp);
          if (dist < pk.captureRadius) {
            b.status = 'falling';
            b.pocketIndex = pk.index;
            b.fallProgress = 0;
            b.pocketCenterX = pk.hx;
            b.pocketCenterZ = pk.hz;
            events.newlyPocketed.push(b.id);
            break;
          }
        }
      }
    }

    // 3. Cushion & Angled Pocket Jaw Collisions
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.status !== 'active') continue;
      // If jumped higher than top of cushion rail (0.042m above rest), ball clears the cushion!
      if (b.y - BALL_REST_Y > 0.042) continue;

      for (let s = 0; s < TABLE_CUSHION_SEGMENTS.length; s++) {
        const seg = TABLE_CUSHION_SEGMENTS[s];
        const abx = seg.bx - seg.ax;
        const abz = seg.bz - seg.az;
        const apx = b.x - seg.ax;
        const apz = b.z - seg.az;
        const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / (seg.length * seg.length)));
        const cx = seg.ax + abx * t;
        const cz = seg.az + abz * t;

        let dx = b.x - cx;
        let dz = b.z - cz;
        const dist = Math.hypot(dx, dz);

        if (dist < R && dist > 1e-7) {
          // Ensure normal points inward (avoid catching backside of jaw segments)
          const dotIn = dx * seg.nx + dz * seg.nz;
          if (dotIn < -0.008) continue;

          const nx = dist > 1e-5 ? dx / dist : seg.nx;
          const nz = dist > 1e-5 ? dz / dist : seg.nz;

          // Push out of overlap
          const pen = R - dist;
          b.x += nx * (pen + 0.00005);
          b.z += nz * (pen + 0.00005);

          // Velocity along inward normal
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            const impactSpeed = -vn;
            // Tangent along cushion (right-handed: t = (-nz, nx))
            const tx = -nz;
            const tz = nx;
            const vt = b.vx * tx + b.vz * tz;

            // Speed-dependent cushion restitution (hard shots compress rubber deeper)
            const effRest = seg.isJaw
              ? E_CUSHION * 0.86
              : Math.max(0.62, E_CUSHION - impactSpeed * 0.018);
            const newVn = impactSpeed * effRest;

            // Tangential slip between ball perimeter and cushion face incorporates vertical English wy!
            const slipT = vt - R * b.wy;
            const maxImpulseT = MU_CUSHION * (1 + effRest) * impactSpeed;
            const reqImpulseT = Math.abs(slipT) / 3.5;
            const jt = -Math.sign(slipT) * Math.min(maxImpulseT, reqImpulseT);

            const newVt = vt + jt;
            b.wy -= (2.5 * jt) / R;

            b.vx = nx * newVn + tx * newVt;
            b.vz = nz * newVn + tz * newVt;

            // Cushion nose is above ball center (~0.635 * 2R), converting some rebound into natural forward roll
            b.wz = b.wz * 0.45 + (-b.vx / R) * 0.55;
            b.wx = b.wx * 0.45 + (b.vz / R) * 0.55;

            if (impactSpeed > 0.14) {
              events.cushionHits.push({ ballId: b.id, speed: impactSpeed, x: b.x });
            }
          }
        }
      }
    }

    // 4. Pairwise 3D Ball-to-Ball Elastic + Frictional Throw Collisions
    const minDist = R * 2;
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.status !== 'active') continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.status !== 'active') continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < minDist * minDist && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;

          // Separate overlapping spheres symmetrically (keep resting balls above slate)
          const overlap = (minDist - dist) * 0.5 + 0.00002;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;
          if (Math.abs(dy) > 0.001) {
            a.y = Math.max(BALL_REST_Y, a.y - ny * overlap);
            b.y = Math.max(BALL_REST_Y, b.y + ny * overlap);
          }

          // Record first object ball struck by Cue Ball (id === 0)
          if (events.firstHitBallId === null) {
            if (a.id === 0) events.firstHitBallId = b.id;
            else if (b.id === 0) events.firstHitBallId = a.id;
          }

          // Relative velocity at centers
          const rvx = a.vx - b.vx;
          const rvy = a.vy - b.vy;
          const rvz = a.vz - b.vz;
          const relVn = rvx * nx + rvy * ny + rvz * nz;

          if (relVn > 0) {
            // Normal impulse for equal-mass spheres: Jn = 0.5 * (1 + e) * relVn
            const dvNormal = 0.5 * (1 + E_BALL_BALL) * relVn;
            a.vx -= nx * dvNormal;
            a.vy = Math.max(a.y <= BALL_REST_Y + 0.0005 ? 0 : -10, a.vy - ny * dvNormal);
            a.vz -= nz * dvNormal;

            b.vx += nx * dvNormal;
            b.vy = Math.max(b.y <= BALL_REST_Y + 0.0005 ? 0 : -10, b.vy + ny * dvNormal);
            b.vz += nz * dvNormal;

            // Horizontal tangential throw (cut-induced + sidespin-induced throw, mu_bb = 0.055)
            const hLen = Math.hypot(nx, nz);
            if (hLen > 0.2) {
              const tx = -nz / hLen;
              const tz = nx / hLen;
              const relVt = rvx * tx + rvz * tz + R * (a.wy + b.wy);
              const maxThrowDv = MU_BALL_BALL * dvNormal;
              const throwDv = Math.max(-maxThrowDv, Math.min(maxThrowDv, relVt * 0.14));

              a.vx -= tx * throwDv;
              a.vz -= tz * throwDv;
              b.vx += tx * throwDv;
              b.vz += tz * throwDv;

              // Transfer slight gearing sidespin
              const dWy = (1.2 * throwDv) / R;
              a.wy -= dWy;
              b.wy -= dWy;
            }

            if (relVn > 0.08) {
              events.ballCollisions.push({
                a: a.id,
                b: b.id,
                speed: relVn,
                x: (a.x + b.x) * 0.5
              });
            }
          }
        }
      }
    }
  }

  // Check if any ball is still moving or falling
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.status === 'falling') return true;
    if (b.status === 'active') {
      if (
        Math.hypot(b.vx, b.vz) > 0.004 ||
        Math.abs(b.vy) > 0.01 ||
        b.y > BALL_REST_Y + 0.0008 ||
        Math.hypot(b.wx, b.wz) > 0.18 ||
        Math.abs(b.wy) > 0.35
      ) {
        return true;
      }
    }
  }
  return false;
}

function integrateBallQuaternion(b: BallBody, dt: number): void {
  const wMag = Math.hypot(b.wx, b.wy, b.wz);
  if (wMag < 1e-4) return;
  _rotAxis.set(b.wx / wMag, b.wy / wMag, b.wz / wMag);
  _deltaQuat.setFromAxisAngle(_rotAxis, wMag * dt);
  b.quat.premultiply(_deltaQuat).normalize();
}

export interface AimGuidelineResult {
  cueX: number;
  cueZ: number;
  ghostX: number;
  ghostZ: number;
  hitBallId: number | null;
  objectDirX: number;
  objectDirZ: number;
  objectLineLen: number;
  cueDeflectX: number;
  cueDeflectZ: number;
  cueDeflectLen: number;
}

/**
 * Computes the Miniclip 8-Ball-Pool style aiming raycast:
 * - Sweeps a sphere of radius R from the Cue Ball along `aimAngle`
 * - Finds the exact first contact Ghost Ball position against active object balls or cushions
 * - Predicts both the Target Ball's departure ray and the Cue Ball's post-impact deflection ray
 *   (dynamically adjusted by Top Follow / Stun / Bottom Draw spinY!)
 */
export function predictAimGuideline(
  balls: readonly BallBody[],
  aimAngle: number,
  spinX: number,
  spinY: number
): AimGuidelineResult | null {
  const cue = balls[0];
  if (!cue || cue.status !== 'active') return null;

  const squirt = -0.024 * spinX * 0.65;
  const dx = Math.cos(aimAngle + squirt);
  const dz = Math.sin(aimAngle + squirt);

  let bestT = 4.0;
  let hitBall: BallBody | null = null;

  // 1. Swept-circle intersection against all active object balls (distance = 2R)
  const twoR = R * 2;
  const twoRSq = twoR * twoR;
  for (let i = 1; i < balls.length; i++) {
    const ob = balls[i];
    if (ob.status !== 'active') continue;
    const ocx = ob.x - cue.x;
    const ocz = ob.z - cue.z;
    const proj = ocx * dx + ocz * dz;
    if (proj <= 0) continue;
    const perpSq = ocx * ocx + ocz * ocz - proj * proj;
    if (perpSq < twoRSq) {
      const thc = Math.sqrt(Math.max(0, twoRSq - perpSq));
      const t = proj - thc;
      if (t >= 0 && t < bestT) {
        bestT = t;
        hitBall = ob;
      }
    }
  }

  // 2. Cushion inner boundary intersection if no ball hit closer
  const maxX = WPA_SPECS.halfLengthX - R;
  const maxZ = WPA_SPECS.halfWidthZ - R;
  if (Math.abs(dx) > 1e-5) {
    const tx = ((dx > 0 ? maxX : -maxX) - cue.x) / dx;
    if (tx > 0 && tx < bestT) {
      bestT = tx;
      hitBall = null;
    }
  }
  if (Math.abs(dz) > 1e-5) {
    const tz = ((dz > 0 ? maxZ : -maxZ) - cue.z) / dz;
    if (tz > 0 && tz < bestT) {
      bestT = tz;
      hitBall = null;
    }
  }

  const ghostX = cue.x + dx * bestT;
  const ghostZ = cue.z + dz * bestT;

  if (!hitBall) {
    // Rail rebound preview
    const hitXWall = Math.abs(Math.abs(ghostX) - maxX) < 0.004;
    const rbx = hitXWall ? -dx : dx;
    const rbz = hitXWall ? dz : -dz;
    return {
      cueX: cue.x,
      cueZ: cue.z,
      ghostX,
      ghostZ,
      hitBallId: null,
      objectDirX: 0,
      objectDirZ: 0,
      objectLineLen: 0,
      cueDeflectX: rbx,
      cueDeflectZ: rbz,
      cueDeflectLen: 0.24
    };
  }

  // Normal from Ghost Ball center to Object Ball center
  const nx = (hitBall.x - ghostX) / twoR;
  const nz = (hitBall.z - ghostZ) / twoR;
  const cosCut = Math.max(0, dx * nx + dz * nz);

  // Tangent direction (90° stun line): d - (d·n) n
  let tx = dx - cosCut * nx;
  let tz = dz - cosCut * nz;
  const tLen = Math.hypot(tx, tz);
  if (tLen > 1e-4) {
    tx /= tLen;
    tz /= tLen;
  }

  // Modulate cue ball departure vector by vertical spinY (Follow bends toward +n; Draw bends toward -n!)
  const spinPush = spinY * 0.62 * cosCut;
  let cdx = tx * (1 - cosCut * 0.55) + nx * spinPush;
  let cdz = tz * (1 - cosCut * 0.55) + nz * spinPush;
  const cLen = Math.hypot(cdx, cdz);
  if (cLen > 1e-4) {
    cdx /= cLen;
    cdz /= cLen;
  } else {
    cdx = spinY >= 0 ? nx : -nx;
    cdz = spinY >= 0 ? nz : -nz;
  }

  return {
    cueX: cue.x,
    cueZ: cue.z,
    ghostX,
    ghostZ,
    hitBallId: hitBall.id,
    objectDirX: nx,
    objectDirZ: nz,
    objectLineLen: 0.16 + cosCut * 0.30,
    cueDeflectX: cdx,
    cueDeflectZ: cdz,
    cueDeflectLen: 0.13 + (1 - cosCut * 0.5) * 0.18
  };
}

/** Checks if placing Cue Ball at `(x, z)` during Ball-in-Hand is valid (no overlap, inside cushions, behind head string on break). */
export function isValidCueBallPlacement(
  balls: readonly BallBody[],
  x: number,
  z: number,
  restrictToKitchen: boolean
): boolean {
  const pad = R + 0.004;
  const minX = -WPA_SPECS.halfLengthX + pad;
  const maxX = restrictToKitchen ? WPA_SPECS.headStringX : WPA_SPECS.halfLengthX - pad;
  const maxZ = WPA_SPECS.halfWidthZ - pad;
  if (x < minX || x > maxX || z < -maxZ || z > maxZ) return false;

  const minSepSq = (R * 2.06) ** 2;
  for (let i = 1; i < balls.length; i++) {
    const b = balls[i];
    if (b.status !== 'active') continue;
    const dx = b.x - x;
    const dz = b.z - z;
    if (dx * dx + dz * dz < minSepSq) return false;
  }
  return true;
}
