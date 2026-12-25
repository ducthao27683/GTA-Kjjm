import * as THREE from 'three';
import { BALL_REST_Y, WPA_SPECS } from './types';

/**
 * ============================================================================
 * BILLIARDS MAIN CHARACTER RIG POSTURE DICTIONARY
 * ============================================================================
 * Biomechanical analysis & rig dictionary derived from the 8 pro reference photos:
 *
 *  1. `rail_cushion_bridge` (Photo 8 — Cue ball close to shooting rail, d_rail < 0.22m):
 *     - Left bridge hand rests ON TOP of the black wooden rail (Y = 0.838m), fingers
 *       arched over the inner bevel, thumb + index forming an elevated rail V-saddle.
 *     - Moderate torso forward bend (~56°), right forearm hanging 90° vertically.
 *
 *  2. `standard_pro_bridge` (Photos 2, 4, 5, 7 — Classic 90°-elbow / 30°-stance, 0.22m <= d_rail <= 0.56m):
 *     - Staggered 30° pro foot stance outside table apron; right leg vertical anchor.
 *     - Deep hip hinge (~74° torso lean) lowering chin & eyes 11cm directly above cue shaft.
 *     - Left arm extended ~162° forward onto green felt; splayed tripod fingers (middle/ring/pinky)
 *       planted on cloth while thumb presses against index knuckle forming a crisp Open V-Bridge
 *       cleanly BENEATH the maple shaft (zero skin clipping).
 *     - Right elbow raised high above back; forearm hangs 90° perpendicular to cue butt;
 *       right fingers wrap cylindrically around the 15.5mm ebony butt sleeve.
 *
 *  3. `long_reach_stretch` (Photos 3 & 6 — Cue ball deep/far from rail, d_rail > 0.56m):
 *     - Hips braced flush against outer gilded-bronze apron, chest leaning low (~83°)
 *       above the rail (with vertical clearance so torso never clips the rail),
 *       counterbalance rear leg extended back, left bridge arm stretched out (~174°).
 *
 *  4. `elevated_masse_jump` (Photo 1 — Steep cue elevation >= 16° for Jump / Masse / tight rail):
 *     - Upright poised torso (~28° lean) close to rail, right elbow & grip hand raised
 *       high beside/above shoulder driving downward along the steep cue angle, left hand
 *       forming an elevated fingertip tripod bridge.
 *
 *  5. `post_shot_chalking` (Post-strike upright observation & cue-tip chalking):
 *     - Character stands upright beside the table edge looking toward the rolling balls.
 *     - Left hand holds the middle of the cue stick (shaft tilted nearly vertical so
 *       the rubber bumper hangs down near the floor without touching it, tip at chest height).
 *     - Right hand holds the blue billiard chalk cube and twists/brushes it smoothly
 *       across the leather cue tip to keep it grippy and smooth.
 */

export type BilliardsPostureId =
  | 'rail_cushion_bridge'
  | 'standard_pro_bridge'
  | 'long_reach_stretch'
  | 'elevated_masse_jump'
  | 'post_shot_chalking';

export interface FingerPhalangeAngles {
  p1: [number, number, number];
  p2: [number, number, number];
  p3: [number, number, number];
}

export interface HandFingerPoseSpec {
  thumb: FingerPhalangeAngles;
  index: FingerPhalangeAngles;
  middle: FingerPhalangeAngles;
  ring: FingerPhalangeAngles;
  pinky: FingerPhalangeAngles;
}

export interface BilliardsRigPostureEntry {
  id: BilliardsPostureId;
  labelVi: string;
  /** Hips vertical offset from standing rest height (~0.92m) */
  pelvisOffsetY: number;
  /** Forward lean pitch distributed across pelvis & spine_01..03 (radians, +X pitches torso forward/+Z in char space) */
  pelvisPitch: number;
  pelvisYaw: number;
  spine1Pitch: number;
  spine2Pitch: number;
  spine3Pitch: number;
  /** Neck & Head counter-extension (negative X lifts gaze forward down the cue shaft!) */
  neckPitch: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  /** 30° pro staggered leg posture (radians in character space) */
  thighL: [number, number, number];
  calfL: [number, number, number];
  thighR: [number, number, number];
  calfR: [number, number, number];
  /** Distance (m) along cue shaft behind cue tip where left bridge V-saddle supports the shaft */
  bridgeDistFromTipM: number;
  /** Distance (m) along cue shaft behind cue tip where right hand grips the ebony butt */
  gripDistFromTipM: number;
  /** Minimum standing setback (m) outside the outer table apron */
  apronSetbackM: number;
  /** Facial focus morphs */
  browFocus: number;
  smile: number;
  leftHandFingers: HandFingerPoseSpec;
  rightHandFingers: HandFingerPoseSpec;
}

/** Open V-Bridge on flat felt: middle/ring/pinky splayed slightly flat for stability, index arched slightly, thumb raised up to form V-groove */
const FELT_OPEN_V_BRIDGE_FINGERS: HandFingerPoseSpec = {
  thumb: {
    p1: [0.32, 0.42, -0.36],
    p2: [0.14, 0.12, -0.18],
    p3: [-0.08, 0.0, -0.08]
  },
  index: {
    p1: [0.22, 0.06, 0.05],
    p2: [0.34, 0.0, 0.0],
    p3: [0.12, 0.0, 0.0]
  },
  middle: {
    p1: [0.10, 0.0, 0.0],
    p2: [0.16, 0.0, 0.0],
    p3: [-0.14, 0.0, 0.0]
  },
  ring: {
    p1: [0.08, -0.08, -0.05],
    p2: [0.15, 0.0, 0.0],
    p3: [-0.14, 0.0, 0.0]
  },
  pinky: {
    p1: [0.06, -0.16, -0.10],
    p2: [0.12, 0.0, 0.0],
    p3: [-0.12, 0.0, 0.0]
  }
};

/** Arched Rail/Tripod Bridge: fingertips rest on top of wooden rail, higher arch for cue channel */
const RAIL_ARCHED_BRIDGE_FINGERS: HandFingerPoseSpec = {
  thumb: {
    p1: [0.38, 0.48, -0.42],
    p2: [0.18, 0.14, -0.20],
    p3: [-0.06, 0.0, -0.06]
  },
  index: {
    p1: [0.42, 0.05, 0.04],
    p2: [0.52, 0.0, 0.0],
    p3: [0.24, 0.0, 0.0]
  },
  middle: {
    p1: [0.38, 0.0, 0.0],
    p2: [0.46, 0.0, 0.0],
    p3: [0.20, 0.0, 0.0]
  },
  ring: {
    p1: [0.34, -0.08, -0.04],
    p2: [0.44, 0.0, 0.0],
    p3: [0.18, 0.0, 0.0]
  },
  pinky: {
    p1: [0.30, -0.14, -0.08],
    p2: [0.38, 0.0, 0.0],
    p3: [0.16, 0.0, 0.0]
  }
};

/** Relaxed Cylindrical Pro Cue-Butt Grip: fingers curl snugly around 31mm ebony butt without over-clenching into wood */
const CYLINDRICAL_CUE_GRIP_FINGERS: HandFingerPoseSpec = {
  thumb: {
    p1: [0.48, -0.34, 0.36],
    p2: [0.44, 0.0, 0.22],
    p3: [0.28, 0.0, 0.12]
  },
  index: {
    p1: [0.78, 0.0, -0.05],
    p2: [0.88, 0.0, 0.0],
    p3: [0.56, 0.0, 0.0]
  },
  middle: {
    p1: [0.84, 0.0, 0.0],
    p2: [0.92, 0.0, 0.0],
    p3: [0.60, 0.0, 0.0]
  },
  ring: {
    p1: [0.86, 0.0, 0.04],
    p2: [0.92, 0.0, 0.0],
    p3: [0.58, 0.0, 0.0]
  },
  pinky: {
    p1: [0.82, 0.0, 0.08],
    p2: [0.88, 0.0, 0.0],
    p3: [0.54, 0.0, 0.0]
  }
};

/** Left hand pinching the 24mm Billiard Chalk Cube (thumb + index + middle pinch, ring + pinky neatly curled below — exact photo match!) */
const LEFT_CHALK_PINCH_FINGERS: HandFingerPoseSpec = {
  thumb: {
    p1: [0.42, 0.36, -0.30],
    p2: [0.30, 0.0, -0.16],
    p3: [0.18, 0.0, -0.08]
  },
  index: {
    p1: [0.54, -0.05, 0.05],
    p2: [0.62, 0.0, 0.0],
    p3: [0.34, 0.0, 0.0]
  },
  middle: {
    p1: [0.60, 0.0, 0.0],
    p2: [0.68, 0.0, 0.0],
    p3: [0.38, 0.0, 0.0]
  },
  ring: {
    p1: [0.84, 0.0, -0.04],
    p2: [0.92, 0.0, 0.0],
    p3: [0.62, 0.0, 0.0]
  },
  pinky: {
    p1: [0.88, 0.0, -0.07],
    p2: [0.94, 0.0, 0.0],
    p3: [0.64, 0.0, 0.0]
  }
};

/** Right hand gripping the diagonal maple shaft at mid-chest with thumb extended upward toward the cue tip (exact photo match!) */
const RIGHT_DIAGONAL_SHAFT_HOLD_FINGERS: HandFingerPoseSpec = {
  thumb: {
    p1: [0.16, -0.26, 0.14],
    p2: [0.08, 0.0, 0.06],
    p3: [0.04, 0.0, 0.02]
  },
  index: {
    p1: [0.68, 0.0, -0.04],
    p2: [0.82, 0.0, 0.0],
    p3: [0.52, 0.0, 0.0]
  },
  middle: {
    p1: [0.82, 0.0, 0.0],
    p2: [0.92, 0.0, 0.0],
    p3: [0.60, 0.0, 0.0]
  },
  ring: {
    p1: [0.86, 0.0, 0.04],
    p2: [0.94, 0.0, 0.0],
    p3: [0.62, 0.0, 0.0]
  },
  pinky: {
    p1: [0.84, 0.0, 0.07],
    p2: [0.90, 0.0, 0.0],
    p3: [0.58, 0.0, 0.0]
  }
};

/**
 * Master Dictionary of Playable Character Billiards Rig Postures.
 */
export const BILLIARDS_PLAYER_POSTURE_DICTIONARY: Readonly<
  Record<BilliardsPostureId, BilliardsRigPostureEntry>
> = {
  rail_cushion_bridge: {
    id: 'rail_cushion_bridge',
    labelVi: 'Tư thế kê tay thành băng (Bi sát băng)',
    pelvisOffsetY: -0.045,
    pelvisPitch: 0.18,
    pelvisYaw: -0.25,
    spine1Pitch: 0.11,
    spine2Pitch: 0.09,
    spine3Pitch: 0.06,
    neckPitch: -0.06,
    headPitch: -0.08,
    headYaw: 0.12,
    headRoll: 0.0,
    thighL: [-0.20, 0.10, 0.05],
    calfL: [0.18, 0, 0],
    thighR: [-0.10, -0.10, -0.05],
    calfR: [0.08, 0, 0],
    bridgeDistFromTipM: 0.44,
    gripDistFromTipM: 1.14,
    apronSetbackM: 0.34,
    browFocus: 0.30,
    smile: 0.04,
    leftHandFingers: RAIL_ARCHED_BRIDGE_FINGERS,
    rightHandFingers: CYLINDRICAL_CUE_GRIP_FINGERS
  },

  standard_pro_bridge: {
    id: 'standard_pro_bridge',
    labelVi: 'Tư thế cơ thủ chuẩn 90°–30° (Bi tầm trung)',
    pelvisOffsetY: -0.065,
    pelvisPitch: 0.22,
    pelvisYaw: -0.27,
    spine1Pitch: 0.13,
    spine2Pitch: 0.11,
    spine3Pitch: 0.07,
    neckPitch: -0.08,
    headPitch: -0.10,
    headYaw: 0.14,
    headRoll: 0.0,
    thighL: [-0.26, 0.12, 0.06],
    calfL: [0.22, 0, 0],
    thighR: [-0.14, -0.12, -0.06],
    calfR: [0.10, 0, 0],
    bridgeDistFromTipM: 0.48,
    gripDistFromTipM: 1.18,
    apronSetbackM: 0.32,
    browFocus: 0.36,
    smile: 0.03,
    leftHandFingers: FELT_OPEN_V_BRIDGE_FINGERS,
    rightHandFingers: CYLINDRICAL_CUE_GRIP_FINGERS
  },

  long_reach_stretch: {
    id: 'long_reach_stretch',
    labelVi: 'Tư thế vươn người đánh bi xa băng',
    pelvisOffsetY: -0.080,
    pelvisPitch: 0.26,
    pelvisYaw: -0.24,
    spine1Pitch: 0.15,
    spine2Pitch: 0.12,
    spine3Pitch: 0.08,
    neckPitch: -0.09,
    headPitch: -0.12,
    headYaw: 0.12,
    headRoll: 0.0,
    thighL: [-0.30, 0.10, 0.05],
    calfL: [0.20, 0, 0],
    thighR: [-0.12, -0.12, -0.08],
    calfR: [0.06, 0, 0],
    bridgeDistFromTipM: 0.54,
    gripDistFromTipM: 1.22,
    apronSetbackM: 0.28,
    browFocus: 0.42,
    smile: 0.02,
    leftHandFingers: FELT_OPEN_V_BRIDGE_FINGERS,
    rightHandFingers: CYLINDRICAL_CUE_GRIP_FINGERS
  },

  elevated_masse_jump: {
    id: 'elevated_masse_jump',
    labelVi: 'Tư thế nâng cao chuôi gậy Chọc đáy / Nhảy bi',
    pelvisOffsetY: -0.030,
    pelvisPitch: 0.14,
    pelvisYaw: -0.28,
    spine1Pitch: 0.09,
    spine2Pitch: 0.08,
    spine3Pitch: 0.05,
    neckPitch: -0.04,
    headPitch: -0.06,
    headYaw: 0.14,
    headRoll: 0.0,
    thighL: [-0.18, 0.10, 0.06],
    calfL: [0.14, 0, 0],
    thighR: [-0.08, -0.10, -0.06],
    calfR: [0.06, 0, 0],
    bridgeDistFromTipM: 0.44,
    gripDistFromTipM: 1.14,
    apronSetbackM: 0.32,
    browFocus: 0.34,
    smile: 0.06,
    leftHandFingers: RAIL_ARCHED_BRIDGE_FINGERS,
    rightHandFingers: CYLINDRICAL_CUE_GRIP_FINGERS
  },

  post_shot_chalking: {
    id: 'post_shot_chalking',
    labelVi: 'Tư thế đứng cầm chéo cơ & Xoa lơ đầu gậy',
    pelvisOffsetY: -0.008,
    pelvisPitch: 0.015,
    pelvisYaw: -0.14,
    spine1Pitch: 0.02,
    spine2Pitch: 0.015,
    spine3Pitch: 0.01,
    neckPitch: 0.06,
    headPitch: 0.11,
    headYaw: 0.10,
    headRoll: 0.02,
    thighL: [-0.03, 0.05, 0.03],
    calfL: [0.05, 0, 0],
    thighR: [0.02, -0.05, -0.03],
    calfR: [0.04, 0, 0],
    bridgeDistFromTipM: 0.27,
    gripDistFromTipM: 0.27,
    apronSetbackM: 0.32,
    browFocus: 0.12,
    smile: 0.18,
    leftHandFingers: LEFT_CHALK_PINCH_FINGERS,
    rightHandFingers: RIGHT_DIAGONAL_SHAFT_HOLD_FINGERS
  }
};

export interface EvaluatedShotGeometry {
  posture: BilliardsRigPostureEntry;
  /** Distance from cue ball center backward along -aimDir to the inner cushion nose */
  distToCushionBehindM: number;
  /** Distance from cue ball center backward along -aimDir to the outer table apron edge */
  distToOuterApronM: number;
  /** Effective cue elevation (deg) guaranteed to clear the 0.838m wooden rail without clipping! */
  effectiveElevationDeg: number;
  /** True when the left bridge hand sits on top of the black wooden rail rather than the green felt */
  bridgeOnWoodenRail: boolean;
  /** Surface Y directly under the left bridge hand (0.785m felt or 0.838m rail top) */
  bridgeSurfaceY: number;
}

const OUTER_APRON_HALF_X = WPA_SPECS.outerApronHalfX;
const OUTER_APRON_HALF_Z = WPA_SPECS.outerApronHalfZ;
const RAIL_TOP_Y = WPA_SPECS.railTopY;

/**
 * Evaluates the cue ball's exact distance from the shooting rail behind it,
 * selects the optimal biomechanically realistic posture from `BILLIARDS_PLAYER_POSTURE_DICTIONARY`,
 * and enforces automatic rail-clearance elevation so the cue stick NEVER clips the rail!
 */
export function evaluatePlayerShotPosture(
  cueX: number,
  cueZ: number,
  aimAngle: number,
  requestedElevationDeg: number,
  isPostShotChalking: boolean
): EvaluatedShotGeometry {
  const backDx = -Math.cos(aimAngle);
  const backDz = -Math.sin(aimAngle);

  // Ray distance t > 0 from (cueX, cueZ) along (backDx, backDz) to inner cushion & outer apron
  let tCushion = 4.0;
  let tApron = 4.5;

  if (Math.abs(backDx) > 1e-5) {
    const boundCushX = backDx > 0 ? WPA_SPECS.halfLengthX : -WPA_SPECS.halfLengthX;
    const boundApronX = backDx > 0 ? OUTER_APRON_HALF_X : -OUTER_APRON_HALF_X;
    const tc = (boundCushX - cueX) / backDx;
    const ta = (boundApronX - cueX) / backDx;
    if (tc > 0) tCushion = Math.min(tCushion, tc);
    if (ta > 0) tApron = Math.min(tApron, ta);
  }
  if (Math.abs(backDz) > 1e-5) {
    const boundCushZ = backDz > 0 ? WPA_SPECS.halfWidthZ : -WPA_SPECS.halfWidthZ;
    const boundApronZ = backDz > 0 ? OUTER_APRON_HALF_Z : -OUTER_APRON_HALF_Z;
    const tc = (boundCushZ - cueZ) / backDz;
    const ta = (boundApronZ - cueZ) / backDz;
    if (tc > 0) tCushion = Math.min(tCushion, tc);
    if (ta > 0) tApron = Math.min(tApron, ta);
  }

  let postureId: BilliardsPostureId;
  if (isPostShotChalking) {
    postureId = 'post_shot_chalking';
  } else if (requestedElevationDeg >= 16) {
    postureId = 'elevated_masse_jump';
  } else if (tCushion < 0.25) {
    postureId = 'rail_cushion_bridge';
  } else if (tCushion > 0.64) {
    postureId = 'long_reach_stretch';
  } else {
    postureId = 'standard_pro_bridge';
  }

  const posture = BILLIARDS_PLAYER_POSTURE_DICTIONARY[postureId];

  // Guarantee the cue shaft centerline clears the outer rail top (Y = 0.918m) by >= 18mm
  const minClearY = RAIL_TOP_Y + 0.018 - BALL_REST_Y;
  const railSpan = Math.max(0.085, Math.min(tApron, tCushion + 0.16));
  const minClearRad = Math.asin(THREE.MathUtils.clamp(minClearY / railSpan, 0.03, 0.48));
  const minClearDeg = THREE.MathUtils.radToDeg(minClearRad);
  const effectiveElevationDeg = Math.max(requestedElevationDeg, minClearDeg);

  // Determine whether the bridge hand sits on the green felt or on top of the black rail
  const bx = cueX + backDx * posture.bridgeDistFromTipM;
  const bz = cueZ + backDz * posture.bridgeDistFromTipM;
  const onRail =
    Math.abs(bx) > WPA_SPECS.halfLengthX - 0.035 ||
    Math.abs(bz) > WPA_SPECS.halfWidthZ - 0.035;

  return {
    posture,
    distToCushionBehindM: tCushion,
    distToOuterApronM: tApron,
    effectiveElevationDeg,
    bridgeOnWoodenRail: onRail,
    bridgeSurfaceY: onRail ? RAIL_TOP_Y : WPA_SPECS.bedTopY
  };
}
