import * as THREE from 'three';
import type { FacialExpression } from '../store/useGameStore';

export interface FaceBlendShaderUniforms {
  uTexNext: { value: THREE.Texture | null };
  uTexCurrent: { value: THREE.Texture | null };
  uTexNeutral: { value: THREE.Texture | null };
  uMix: { value: number };
  uBlinkL: { value: number };
  uBlinkR: { value: number };
  uMouthOpen: { value: number };
  uSmile: { value: number };
  uGaze: { value: THREE.Vector2 };
}

/**
 * High-frequency mutable player transform updated every animation frame (60/120 Hz)
 * without triggering React or Zustand re-renders, eliminating 12 Hz camera follow stutter.
 */
export const livePlayerTransform = {
  x: 0,
  y: 0,
  z: -36.8,
  rotY: Math.PI
};

/**
 * Centralized anatomical & visual tuning parameters (meters / radians) for the
 * studio character (`character-studio.glb`).
 */
export const CHARACTER_REFINEMENT_CONFIG = {
  sculpt: {
    // 1. Overall side-profile depth fullness
    faceDepthForwardZ: 0.0050,
    backCraniumDepthZ: -0.0034,

    // 2. Smooth forehead handled cleanly in Blender (zero runtime crease/pinch)
    foreheadForwardZ: 0.0,
    foreheadFlattenStrength: 0.0,
    foreheadTargetZ: 0.1456,
    foreheadBrowBevelY0: 1.480,
    foreheadBrowBevelY1: 1.514,
    foreheadHairBevelY0: 1.530,
    foreheadHairBevelY1: 1.556,

    // 2b. Subtle glabella fill (nose bridge & tip are sculpted directly in Blender!)
    nasionCenterY: 1.484,
    nasionCenterZ: 0.132,
    nasionFillZ: 0.0012,

    // 2c. Softly lower overly high nasal bridge & refine nose tip for a delicate side profile
    noseTipCenterY: 1.451,
    noseTipCenterZ: 0.147,
    noseTipRoundZ: -0.0012,
    noseBridgeFlowZ: -0.0024,

    // 3. Soften lower/mid cheekbone protrusion and raise cheek fullness smoothly closer under the eyes
    cheekboneCenterX: 0.041,
    cheekboneCenterY: 1.442,
    cheekboneCenterZ: 0.130,
    cheekboneRecessZ: -0.0056,
    cheekboneDropY: -0.0008,

    // 3a. Broad, buttery-smooth upper-cheek lift closer under the eyes (zero harsh shadow ridge)
    highCheekCenterX: 0.040,
    highCheekCenterY: 1.469,
    highCheekCenterZ: 0.129,
    highCheekLiftZ: 0.0034,
    highCheekLiftY: 0.0020,

    midCheekRoundX: 0.0032,
    midCheekRoundZ: 0.0016,

    // 3b. Gentle forward philtrum fill between nose base and upper lip for a balanced side profile
    upperLipCenterY: 1.428,
    upperLipCenterZ: 0.136,
    upperLipRecessZ: 0.0022,

    // 3c. Subtle inward recess at the left & right mouth corners for natural depth
    mouthCornerX: 0.021,
    mouthCornerY: 1.416,
    mouthCornerZ: 0.132,
    mouthCornerRecessZ: -0.0018,

    // 4. Clean straight-balanced nose-to-chin profile matching the reference side & front oval chin
    lowerFaceForwardZ: 0.0052,
    chinExtendY: -0.0016,
    chinTaperInwardX: 0.0020,
    chinBalanceForwardZ: 0.0096,
    chinUnderTuckZ: -0.0020,
    chinUnderTuckY: 0.0008,

    // 5. Volume-preserving smoothing passes on jaw-cheek crease & upper cheek transitions
    jawSmoothIterations: 4,
    jawSmoothLambda: 0.50
  },

  /**
   * Anatomical torso, waist, back-tail tuck, belly forward contour & shirt hem shaping.
   */
  torso: {
    expandX: 0.082,
    shoulderArmOutwardRoll: -0.055,
    // Waist cinching: moderate natural waist on body & default tee, closer hug on fitted try-on tops
    bodyWaistCinchX: 0.036,
    defaultTopWaistCinchX: 0.044,
    fittedTopWaistCinchX: 0.115,
    // Pull sticking-out back shirt hem cleanly inward against the lower back
    fittedTopBackTuckZ: 0.022,
    defaultTopBackTuckZ: 0.005,
    oversizeTopBackTuckZ: 0.011,
    bodyBackLumbarTuckZ: 0.004,
    // Push upper & lower belly smoothly forward in lockstep across body, tops & bottoms
    upperBellyForwardZ: 0.017,
    lowerBellyForwardZ: 0.018,
    // Flatten overly-arched upward front shirt hem curve
    fittedTopFrontHemDropY: -0.027,
    defaultTopFrontHemDropY: -0.007
  },

  /**
   * Balanced, sculpted hip & slender buttocks silhouette so try-on skirts,
   * fitted tops, and long trousers fit naturally without an oversized rear.
   */
  hips: {
    expandX: 0.068,
    rearCheekRoundZ: -0.013,
    lowerGluteRoundZ: -0.011,
    rearCeilingZ: -0.103
  },

  hair: {
    frontClearanceZ: 0.0072,
    fringeDrapeDownY: -0.0040,
    topHairlineLowerY: -0.0175,
    occipitalBackZ: 0.0,
    crownLiftY: 0.0,
    templeHugInwardX: -0.0016,
    emissiveIntensity: 0.22
  },

  skin: {
    normalScale: 0.0,
    roughness: 0.56,
    emissiveIntensity: 0.21,
    emissiveTint: '#fdf2ec'
  },

  /**
   * Forearm length scale along bone +Y axis (0.84 = ~3.3 cm shorter forearms).
   * Inverse scale (1 / 0.84) is applied on `hand_l` / `hand_r` so hand size stays natural.
   */
  arms: {
    forearmLengthScale: 0.84,
    upperArmCenterShiftX: 0.0,
    bicepScaleX: 0.005,
    bicepScaleZ: 0.018,
    roundnessBlend: 0.64
  },

  /**
   * Natural ankle thickness & smooth organic calf/shin cross-section rounding.
   */
  legs: {
    ankleExpandX: 0.32,
    ankleExpandZ: 0.10,
    calfRoundnessBlend: 0.72
  },

  /**
   * Straight, balanced vertical standing posture (radians around character X-axis).
   * Aligns foot -> calf -> thigh -> pelvis -> spine -> clavicle -> head on a straight
   * vertical plumb line (zero forward fold, zero backward lean) with 0.000 rad net gaze pitch.
   */
  posture: {
    pelvisPitch: 0.0,
    spine01Pitch: 0.010,
    spine02Pitch: 0.004,
    spine03Pitch: 0.0,
    neck01Pitch: -0.012,
    headPitch: 0.002
  }
} as const;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gaussian3D(
  dx: number,
  dy: number,
  dz: number,
  rx: number,
  ry: number,
  rz: number
): number {
  const q = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + (dz * dz) / (rz * rz);
  return Math.exp(-q);
}

const NECK_SHORTEN_OFFSET_Y = 0.010;

/**
 * Shared continuous cranium & forehead displacement field used by BOTH the face mesh
 * and hair meshes so bangs & hairline move in lockstep with zero clipping.
 */
function evaluateCraniumForeheadDelta(
  x: number,
  rawY: number,
  z: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const cfg = CHARACTER_REFINEMENT_CONFIG.sculpt;
  const y = rawY + NECK_SHORTEN_OFFSET_Y;
  out.set(0, 0, 0);

  if (y < 1.35) return out;

  // 1. Overall anterior-posterior profile fullness
  const frontMask =
    smoothstep(1.366, 1.404, y) *
    (1 - smoothstep(1.555, 1.592, y)) *
    smoothstep(0.025, 0.085, z);
  const sideFalloff = Math.exp(-Math.pow(x / 0.088, 2));
  out.z += cfg.faceDepthForwardZ * frontMask * sideFalloff;

  const backMask =
    smoothstep(1.425, 1.465, y) *
    (1 - smoothstep(1.568, 1.605, y)) *
    smoothstep(-0.005, -0.052, z);
  out.z += cfg.backCraniumDepthZ * backMask * Math.exp(-Math.pow(x / 0.095, 2));

  // 2. Straight forehead plane shifted gently forward, softly beveled at brow & hairline
  const lowerBevel = smoothstep(cfg.foreheadBrowBevelY0, cfg.foreheadBrowBevelY1, y);
  const upperBevel = 1 - smoothstep(cfg.foreheadHairBevelY0, cfg.foreheadHairBevelY1, y);
  const foreheadVerticalMask = lowerBevel * upperBevel;
  const foreheadFrontMask = smoothstep(0.055, 0.105, z);
  const foreheadWidthMask = Math.exp(-Math.pow(x / 0.064, 2));
  const foreheadWeight = foreheadVerticalMask * foreheadFrontMask * foreheadWidthMask;

  if (foreheadWeight > 1e-4) {
    const shiftedZ = z + out.z + cfg.foreheadForwardZ;
    const curvedTargetZ = cfg.foreheadTargetZ - 2.35 * x * x;
    const flattenedZ = THREE.MathUtils.lerp(shiftedZ, curvedTargetZ, cfg.foreheadFlattenStrength);
    const deltaZ = flattenedZ - (z + out.z);
    out.z += deltaZ * foreheadWeight;
  }

  return out;
}

/**
 * Applies smooth, anatomically calibrated 3D vertex sculpting + volume-preserving
 * jawline/cheek-crease smoothing + seam-welded smooth vertex normal recomputation
 * to the studio character's `base` mesh (`Mat_Face_Studio`).
 */
export function sculptStudioFaceGeometry(mesh: THREE.Mesh): void {
  const geom = mesh.geometry;
  if (!geom || geom.userData.__aeonFaceSculpted) return;
  geom.userData.__aeonFaceSculpted = true;

  const posAttr = geom.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const cfg = CHARACTER_REFINEMENT_CONFIG.sculpt;
  const tmpDelta = new THREE.Vector3();

  const headIndices: number[] = [];

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const rawY = posAttr.getY(i);
    const y = rawY + NECK_SHORTEN_OFFSET_Y;
    const z = posAttr.getZ(i);

    if (y < 1.35) continue;
    headIndices.push(i);

    // Base cranium depth + straight forward-beveled forehead
    evaluateCraniumForeheadDelta(x, rawY, z, tmpDelta);
    let dx = tmpDelta.x;
    let dy = tmpDelta.y;
    let dz = tmpDelta.z;

    const absX = Math.abs(x);
    const signX = x >= 0 ? 1 : -1;

    // 2b. Lift & smooth the nasion / glabella / nose bridge between the two eyes
    //     so the side profile has a gentle natural bridge instead of a deep notch.
    const nasionW =
      gaussian3D(x, y - cfg.nasionCenterY, z - cfg.nasionCenterZ, 0.023, 0.022, 0.032) *
      smoothstep(0.088, 0.118, z);
    // Keep outer orbital sockets protected while smoothly lifting the center inter-eye bridge
    const eyeSocketSoft = 1 - 0.55 * gaussian3D(absX - 0.029, y - 1.478, z - 0.126, 0.013, 0.011, 0.018);
    dz += cfg.nasionFillZ * nasionW * eyeSocketSoft;

    // 2c. Softly rounded dainty nose tip & smooth nasal bridge flow matching the reference side profile
    const noseTipW =
      gaussian3D(x, y - cfg.noseTipCenterY, z - cfg.noseTipCenterZ, 0.0102, 0.0088, 0.017) *
      smoothstep(0.118, 0.136, z);
    const noseBridgeW =
      gaussian3D(x, y - 1.464, z - 0.140, 0.0092, 0.013, 0.017) *
      smoothstep(0.115, 0.132, z);
    dz += cfg.noseTipRoundZ * noseTipW + cfg.noseBridgeFlowZ * noseBridgeW;

    // 3. Soften lower/mid cheekbone protrusion (left & right symmetric)
    const cheekProminence = gaussian3D(
      absX - cfg.cheekboneCenterX,
      y - cfg.cheekboneCenterY,
      z - cfg.cheekboneCenterZ,
      0.024,
      0.020,
      0.026
    );
    const noseProtect = smoothstep(0.016, 0.030, absX);
    const cheekW = cheekProminence * noseProtect;
    dz += cfg.cheekboneRecessZ * cheekW;
    dy += cfg.cheekboneDropY * cheekW;

    // 3a. Broad, smooth upper-cheek fullness right beneath the lower eyelids (zero harsh shading ridge)
    const highCheekBase = gaussian3D(
      absX - cfg.highCheekCenterX,
      y - cfg.highCheekCenterY,
      z - cfg.highCheekCenterZ,
      0.028,
      0.018,
      0.028
    );
    const lowerLidProtect = 1 - smoothstep(1.477, 1.486, y);
    const highCheekW = highCheekBase * noseProtect * lowerLidProtect;
    dz += cfg.highCheekLiftZ * highCheekW;
    dy += cfg.highCheekLiftY * highCheekW;

    // 3b. Gently fill & round out the mid-to-lower lateral cheek for a softer oval face
    const midCheekW =
      gaussian3D(absX - 0.054, y - 1.428, z - 0.104, 0.022, 0.024, 0.032) *
      smoothstep(0.028, 0.044, absX);
    dx += signX * cfg.midCheekRoundX * midCheekW;
    dz += cfg.midCheekRoundZ * midCheekW;

    // 3c. Gently reduce puffiness across the upper lip / philtrum region below the nose
    const upperLipW =
      gaussian3D(x, y - cfg.upperLipCenterY, z - cfg.upperLipCenterZ, 0.024, 0.011, 0.024) *
      smoothstep(0.105, 0.125, z) *
      (1 - smoothstep(1.434, 1.442, y));
    dz += cfg.upperLipRecessZ * upperLipW;

    // 3d. Subtly recess the left & right mouth corners inward for natural facial contour
    const mouthCornerW =
      gaussian3D(
        absX - cfg.mouthCornerX,
        y - cfg.mouthCornerY,
        z - cfg.mouthCornerZ,
        0.0085,
        0.0072,
        0.016
      ) * smoothstep(0.012, 0.018, absX);
    dz += cfg.mouthCornerRecessZ * mouthCornerW;

    // 4. Straighter nose-to-chin profile slightly outward so the lower face & chin tip don't slant inward
    const lowerFaceStraightW =
      smoothstep(1.366, 1.384, y) *
      (1 - smoothstep(1.434, 1.448, y)) *
      smoothstep(0.082, 0.122, z) *
      Math.exp(-Math.pow(x / 0.044, 2));
    dz += cfg.lowerFaceForwardZ * lowerFaceStraightW;

    const chinMidDomeW = gaussian3D(x, y - 1.390, z - 0.120, 0.034, 0.018, 0.036);
    const lipProtect = 1 - smoothstep(1.399, 1.416, y) * Math.exp(-Math.pow(x / 0.028, 2));
    dy += cfg.chinExtendY * chinMidDomeW * lipProtect;
    dz += cfg.chinBalanceForwardZ * chinMidDomeW * lipProtect;

    // Gentle rounding at the bottom chin tip without receding the chin backward
    const chinBottomTuckW =
      gaussian3D(x, y - 1.373, z - 0.122, 0.032, 0.010, 0.034) *
      (1 - smoothstep(1.380, 1.392, y)) *
      smoothstep(0.088, 0.118, z);
    dz += cfg.chinUnderTuckZ * chinBottomTuckW;
    dy += cfg.chinUnderTuckY * chinBottomTuckW;

    // Subtle forward blend along the anterior jawline so chin flows smoothly into jaw
    const jawForwardBlendW =
      gaussian3D(absX - 0.024, y - 1.389, z - 0.104, 0.022, 0.016, 0.030) *
      smoothstep(0.072, 0.102, z) *
      lipProtect;
    dz += 0.0038 * jawForwardBlendW;

    // Taper lower jawline slightly inward toward the chin tip for a soft oval curve
    const chinSideTaperW =
      gaussian3D(absX - 0.027, y - 1.388, z - 0.100, 0.018, 0.020, 0.028) *
      smoothstep(0.008, 0.022, absX);
    dx -= signX * cfg.chinTaperInwardX * chinSideTaperW;

    posAttr.setXYZ(i, x + dx, rawY + dy, z + dz);
  }

  // 5. Localized volume-preserving Laplacian smoothing along jaw-cheek crease & inter-eye transition
  const indexAttr = geom.index;
  if (indexAttr && headIndices.length > 0) {
    const headSet = new Uint8Array(count);
    for (let k = 0; k < headIndices.length; k++) headSet[headIndices[k]] = 1;

    const spatialGroups = new Map<string, number[]>();
    const vertToCanonical = new Int32Array(count).fill(-1);
    const canonicalVerts: number[] = [];

    for (let k = 0; k < headIndices.length; k++) {
      const vi = headIndices[k];
      const key = `${Math.round(posAttr.getX(vi) * 2000)}_${Math.round(posAttr.getY(vi) * 2000)}_${Math.round(posAttr.getZ(vi) * 2000)}`;
      let grp = spatialGroups.get(key);
      if (!grp) {
        grp = [vi];
        spatialGroups.set(key, grp);
        canonicalVerts.push(vi);
      } else {
        grp.push(vi);
      }
      vertToCanonical[vi] = grp[0];
    }

    const neighbors = new Map<number, Set<number>>();
    for (let t = 0; t < indexAttr.count; t += 3) {
      const a = indexAttr.getX(t);
      const b = indexAttr.getX(t + 1);
      const c = indexAttr.getX(t + 2);
      if (!headSet[a] || !headSet[b] || !headSet[c]) continue;
      const ca = vertToCanonical[a];
      const cb = vertToCanonical[b];
      const cc = vertToCanonical[c];
      if (ca < 0 || cb < 0 || cc < 0) continue;

      const addPair = (u: number, v: number) => {
        if (u === v) return;
        let s = neighbors.get(u);
        if (!s) {
          s = new Set();
          neighbors.set(u, s);
        }
        s.add(v);
      };
      addPair(ca, cb);
      addPair(cb, ca);
      addPair(cb, cc);
      addPair(cc, cb);
      addPair(cc, ca);
      addPair(ca, cc);
    }

    const smoothWeights = new Float32Array(count);
    for (let k = 0; k < canonicalVerts.length; k++) {
      const vi = canonicalVerts[k];
      const x = posAttr.getX(vi);
      const y = posAttr.getY(vi) + NECK_SHORTEN_OFFSET_Y;
      const z = posAttr.getZ(vi);
      const absX = Math.abs(x);

      const jawCreaseBand =
        smoothstep(1.368, 1.388, y) *
        (1 - smoothstep(1.425, 1.448, y)) *
        smoothstep(0.048, 0.088, z) *
        (1 - smoothstep(0.056, 0.075, absX));

      const mouthMask = gaussian3D(x, y - 1.415, z - 0.135, 0.022, 0.011, 0.022);
      const noseMask = gaussian3D(x, y - 1.448, z - 0.145, 0.018, 0.018, 0.022);

      const cheekPolish =
        gaussian3D(absX - 0.042, y - 1.458, z - 0.128, 0.028, 0.026, 0.028) *
        smoothstep(0.020, 0.032, absX) *
        0.52;

      const nasionPolish =
        gaussian3D(x, y - 1.490, z - 0.140, 0.020, 0.018, 0.024) * 0.35;

      const w = Math.max(
        0,
        Math.min(1, jawCreaseBand * (1 - mouthMask * 0.92) * (1 - noseMask) + cheekPolish + nasionPolish)
      );
      smoothWeights[vi] = w;
    }

    const nextPos = new Float32Array(count * 3);
    for (let iter = 0; iter < cfg.jawSmoothIterations; iter++) {
      const lambda = iter % 2 === 0 ? cfg.jawSmoothLambda : -cfg.jawSmoothLambda * 0.42;
      for (let k = 0; k < canonicalVerts.length; k++) {
        const vi = canonicalVerts[k];
        const w = smoothWeights[vi];
        const vx = posAttr.getX(vi);
        const vy = posAttr.getY(vi);
        const vz = posAttr.getZ(vi);

        if (w < 0.02) {
          nextPos[vi * 3] = vx;
          nextPos[vi * 3 + 1] = vy;
          nextPos[vi * 3 + 2] = vz;
          continue;
        }
        const nbs = neighbors.get(vi);
        if (!nbs || nbs.size === 0) {
          nextPos[vi * 3] = vx;
          nextPos[vi * 3 + 1] = vy;
          nextPos[vi * 3 + 2] = vz;
          continue;
        }
        let ax = 0;
        let ay = 0;
        let az = 0;
        nbs.forEach((nb) => {
          ax += posAttr.getX(nb);
          ay += posAttr.getY(nb);
          az += posAttr.getZ(nb);
        });
        const inv = 1 / nbs.size;
        const alpha = lambda * w;
        nextPos[vi * 3] = vx + (ax * inv - vx) * alpha;
        nextPos[vi * 3 + 1] = vy + (ay * inv - vy) * alpha;
        nextPos[vi * 3 + 2] = vz + (az * inv - vz) * alpha;
      }

      spatialGroups.forEach((grp) => {
        const c = grp[0];
        const nx = nextPos[c * 3];
        const ny = nextPos[c * 3 + 1];
        const nz = nextPos[c * 3 + 2];
        for (let g = 0; g < grp.length; g++) {
          posAttr.setXYZ(grp[g], nx, ny, nz);
        }
      });
    }

    posAttr.needsUpdate = true;
    geom.computeVertexNormals();
    const normAttr = geom.attributes.normal as THREE.BufferAttribute;
    if (normAttr) {
      spatialGroups.forEach((grp) => {
        if (grp.length <= 1) return;
        let nx = 0;
        let ny = 0;
        let nz = 0;
        for (let g = 0; g < grp.length; g++) {
          nx += normAttr.getX(grp[g]);
          ny += normAttr.getY(grp[g]);
          nz += normAttr.getZ(grp[g]);
        }
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-6) {
          nx /= len;
          ny /= len;
          nz /= len;
          for (let g = 0; g < grp.length; g++) {
            normAttr.setXYZ(grp[g], nx, ny, nz);
          }
        }
      });
      normAttr.needsUpdate = true;
    }
  } else {
    posAttr.needsUpdate = true;
    geom.computeVertexNormals();
  }

  geom.computeBoundingBox();
  geom.computeBoundingSphere();
}

/**
 * Synchronizes the bob hair mesh (`Layered side-part bob`) and fine hair strands
 * with the sculpted forehead & cranium depth, gently draping the front bangs and
 * temple hairline forward & down to smoothly cover the hair-skin transition.
 */
export function sculptStudioHairGeometry(mesh: THREE.Mesh): void {
  const geom = mesh.geometry;
  if (!geom || geom.userData.__aeonHairSculpted) return;
  geom.userData.__aeonHairSculpted = true;

  const posAttr = geom.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const hCfg = CHARACTER_REFINEMENT_CONFIG.hair;
  const tmpDelta = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const rawY = posAttr.getY(i);
    const y = rawY + NECK_SHORTEN_OFFSET_Y;
    const z = posAttr.getZ(i);

    evaluateCraniumForeheadDelta(x, rawY, z, tmpDelta);
    let dx = tmpDelta.x;
    let dy = tmpDelta.y;
    let dz = tmpDelta.z;

    const frontBangMask =
      smoothstep(1.472, 1.502, y) *
      (1 - smoothstep(1.575, 1.618, y)) *
      smoothstep(0.060, 0.115, z);
    dz += hCfg.frontClearanceZ * frontBangMask;
    dy += hCfg.fringeDrapeDownY * frontBangMask * Math.exp(-Math.pow((x - 0.012) / 0.068, 2));

    // Gently lower the upper forehead hairline while protecting the crown V-part (`y >= 1.532`) so ZERO scalp skin ever peeks!
    const crownPartProtect = 1 - smoothstep(1.528, 1.562, y) * Math.exp(-Math.pow((x + 0.024) / 0.036, 2));
    const topHairlineLowerW =
      smoothstep(1.508, 1.538, y) *
      (1 - smoothstep(1.585, 1.635, y)) *
      smoothstep(0.048, 0.108, z) *
      Math.exp(-Math.pow((x + 0.008) / 0.070, 2)) *
      crownPartProtect;
    dy += hCfg.topHairlineLowerY * 0.65 * topHairlineLowerW;
    dz += 0.0038 * topHairlineLowerW;

    // Fuller, softly rounded rear occipital bob volume & gentle crown dome matching the 4-view side & back reference
    const occipitalBackW =
      smoothstep(1.402, 1.465, y) *
      (1 - smoothstep(1.565, 1.620, y)) *
      smoothstep(0.025, -0.042, z) *
      Math.exp(-Math.pow(x / 0.108, 2));
    dz += hCfg.occipitalBackZ * occipitalBackW;

    const crownDomeW =
      smoothstep(1.555, 1.595, y) *
      Math.exp(-Math.pow(x / 0.095, 2)) *
      Math.exp(-Math.pow((z - 0.012) / 0.105, 2));
    dy += hCfg.crownLiftY * crownDomeW;

    const templeEdgeMask =
      smoothstep(1.468, 1.505, y) *
      (1 - smoothstep(1.545, 1.578, y)) *
      smoothstep(0.045, 0.095, z) *
      smoothstep(0.036, 0.056, Math.abs(x));
    const signX = x >= 0 ? 1 : -1;
    dx += signX * hCfg.templeHugInwardX * templeEdgeMask;
    dz += 0.0042 * templeEdgeMask;
    dy += -0.0024 * templeEdgeMask;

    // Fill the concave dip/notch along the temple-to-bangs border so the bangs sweep smoothly into the side hair
    const leftNotchW =
      gaussian3D(x - 0.064, y - 1.506, z - 0.096, 0.026, 0.024, 0.030) *
      smoothstep(0.035, 0.052, x);
    const rightNotchW =
      gaussian3D(x + 0.064, y - 1.508, z - 0.098, 0.024, 0.022, 0.028) *
      smoothstep(0.035, 0.052, -x);
    dy += -0.0115 * leftNotchW - 0.0065 * rightNotchW;
    dz += 0.0038 * (leftNotchW + rightNotchW);
    dx += 0.0018 * leftNotchW - 0.0015 * rightNotchW;

    posAttr.setXYZ(i, x + dx, rawY + dy, z + dz);
  }

  posAttr.needsUpdate = true;
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
}

/**
 * Shared continuous torso, waist, back-hem tuck, upper/lower belly forward contour &
 * shirt hem leveling field applied in lockstep across `Mesh_Body`, all tops, and
 * lower garments so the side profile stands straight upright with a natural moderate waist,
 * closer-fitting try-on tops, flat front hem, and zero inter-mesh clipping.
 */
export function sculptStudioTorsoWidth(mesh: THREE.Mesh): void {
  const geom = mesh.geometry;
  if (!geom || geom.userData.__aeonTorsoWidened) return;
  geom.userData.__aeonTorsoWidened = true;

  const posAttr = geom.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const tCfg = CHARACTER_REFINEMENT_CONFIG.torso;

  const name = mesh.name || '';
  const isBody = name === 'Mesh_Body';
  const isDefaultTop = name.startsWith('Mesh_Top_Default');
  const isFittedTop = name === 'Mesh_Top';
  const isOversizeTop = name === 'Mesh_Top_Oversize';
  const isBottom =
    name.startsWith('Mesh_Bottom') ||
    name === 'Mesh_LongPants' ||
    name.startsWith('Mesh_Skirt');

  // On skinned body meshes, smoothly exclude arm/hand/finger vertices so upper arms &
  // forearms are shaped cleanly in `sculptStudioUpperArms`.
  let armBoneSet: Set<number> | null = null;
  const skinIndexAttr = geom.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWeightAttr = geom.attributes.skinWeight as THREE.BufferAttribute | undefined;
  const skinnedMesh = mesh as THREE.SkinnedMesh;
  if (
    isBody &&
    skinnedMesh.isSkinnedMesh &&
    skinnedMesh.skeleton &&
    skinIndexAttr &&
    skinWeightAttr
  ) {
    armBoneSet = new Set<number>();
    skinnedMesh.skeleton.bones.forEach((b, idx) => {
      if (/upperarm|lowerarm|hand|thumb|index|middle|ring|pinky/i.test(b.name)) {
        armBoneSet!.add(idx);
      }
    });
  }

  let modified = false;

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);

    if (y < 0.775 || y > 1.365) continue;

    let armExclude = 1;
    if (armBoneSet && skinIndexAttr && skinWeightAttr) {
      let armW = 0;
      for (let k = 0; k < 4; k++) {
        if (armBoneSet.has(skinIndexAttr.getComponent(i, k))) {
          armW += skinWeightAttr.getComponent(i, k);
        }
      }
      armExclude = 1 - smoothstep(0.15, 0.65, armW);
      if (armExclude < 1e-4) continue;
    }

    const absX = Math.abs(x);
    let dx = 0;
    let dy = 0;
    let dz = 0;

    // 1. Upper-chest / shoulder width fullness (+8.2%) confined above the waist (y = 1.065..1.358)
    //    so shoulders/bust stay natural while the waist NEVER puffs out.
    if (y >= 1.06 && y <= 1.362 && absX > 1e-5) {
      const chestLower = smoothstep(1.065, 1.155, y);
      const chestUpper = 1 - smoothstep(1.275, 1.358, y);
      const sleeveHeightBlend = smoothstep(1.11, 1.21, y);
      const lateralBoundary = THREE.MathUtils.lerp(0.168, 0.232, sleeveHeightBlend);
      const lateralMask = 1 - smoothstep(lateralBoundary - 0.012, lateralBoundary + 0.022, absX);
      const vMask = chestLower * chestUpper * lateralMask * armExclude;
      if (vMask > 1e-4) {
        const effectiveRadius = Math.min(absX, 0.155);
        dx += Math.sign(x) * effectiveRadius * tCfg.expandX * vMask;
      }
    }

    // 2. Moderate anatomical waist cinch (y = 0.90..1.12):
    //    - Fitted try-on tops (`Mesh_Top`) hug the waist more closely (-11.5%)
    //    - Default T-shirt (`Mesh_Top_Default`) removes its puffy waist bulge (-7.2%)
    //    - Body & waistbands follow a gentle moderate waist (-3.8%)
    if (y >= 0.90 && y <= 1.13 && absX > 1e-5 && !isOversizeTop) {
      let cinchAmp = 0;
      let yLow0 = 0.915;
      let yLow1 = 0.965;
      if (isFittedTop) {
        cinchAmp = tCfg.fittedTopWaistCinchX;
        yLow0 = 0.925;
        yLow1 = 0.955;
      } else if (isDefaultTop) {
        cinchAmp = tCfg.defaultTopWaistCinchX;
        yLow0 = 0.978;
        yLow1 = 1.022;
      } else if (isBody || isBottom) {
        cinchAmp = tCfg.bodyWaistCinchX;
        yLow0 = 0.905;
        yLow1 = 0.965;
      }

      if (cinchAmp > 0) {
        const wLower = smoothstep(yLow0, yLow1, y);
        const wUpper = 1 - smoothstep(1.045, 1.120, y);
        const waistLat = 1 - smoothstep(0.185, 0.220, absX);
        const wMask = wLower * wUpper * waistLat * armExclude;
        if (wMask > 1e-4) {
          const effR = Math.min(absX, 0.175);
          dx -= Math.sign(x) * effR * cinchAmp * wMask;
        }
      }
    }

    // 3. Tuck sticking-out rear shirt tail cleanly inward against the lower back ("bó đuôi áo sau lưng")
    if (y >= 0.87 && y <= 1.15 && z < 0.005) {
      const backMask = smoothstep(0.005, -0.055, z);
      const backWidthMask = Math.exp(-Math.pow(x / 0.175, 2));
      let tuckAmp = 0;
      let tuckUpper0 = 1.015;
      let tuckUpper1 = 1.135;
      let tuckLower = 1;

      if (isFittedTop) {
        tuckAmp = tCfg.fittedTopBackTuckZ;
        tuckLower = smoothstep(0.920, 0.942, y);
      } else if (isDefaultTop) {
        tuckAmp = tCfg.defaultTopBackTuckZ;
        tuckLower = smoothstep(0.985, 1.020, y);
      } else if (isOversizeTop) {
        tuckAmp = tCfg.oversizeTopBackTuckZ;
        tuckLower = smoothstep(0.870, 0.920, y);
        tuckUpper0 = 0.995;
        tuckUpper1 = 1.125;
      } else if (isBody) {
        tuckAmp = tCfg.bodyBackLumbarTuckZ;
        tuckLower = smoothstep(0.935, 0.975, y);
      }

      if (tuckAmp > 0) {
        const tuckUpper = 1 - smoothstep(tuckUpper0, tuckUpper1, y);
        dz += tuckAmp * tuckLower * tuckUpper * backMask * backWidthMask * armExclude;
      }
    }

    // 4. Push upper belly & lower belly smoothly forward in lockstep across body, tops & bottoms
    //    ("đẩy vùng áo và quần của bụng trên và bụng dưới ra ngoài phía trước thêm")
    if (y >= 0.78 && y <= 1.145 && z > 0.005) {
      const frontMask = smoothstep(0.005, 0.068, z);

      // Upper belly (y = 0.95..1.13, peaks around y = 1.015)
      const upperBellyY =
        smoothstep(0.940, 1.000, y) * (1 - smoothstep(1.040, 1.130, y));
      const upperBellyX = Math.exp(-Math.pow(x / 0.125, 2));

      // Lower belly (y = 0.785..1.00, peaks around y = 0.90..0.96)
      const lowerBellyY =
        smoothstep(0.785, 0.875, y) * (1 - smoothstep(0.955, 1.020, y));
      const lowerBellyX = Math.exp(-Math.pow(x / 0.135, 2));

      // Smooth max-blend so upper & lower belly form one continuous natural upright front contour
      const bellyProfile = Math.min(
        1,
        upperBellyY * upperBellyX * 0.96 + lowerBellyY * lowerBellyX * 1.0
      );
      const bellyAmp = THREE.MathUtils.lerp(
        tCfg.lowerBellyForwardZ,
        tCfg.upperBellyForwardZ,
        smoothstep(0.93, 1.02, y)
      );
      dz += bellyAmp * bellyProfile * frontMask * armExclude;

      // Extra smooth front-hem & side-hem clearance on Default T-shirt so denim waistband never pokes through
      if (isDefaultTop && y < 1.025) {
        const defHemCatchup =
          (1 - smoothstep(0.972, 1.022, y)) * frontMask * Math.exp(-Math.pow(x / 0.128, 2));
        dz += 0.022 * defHemCatchup;
      }
    }

    // Keep Default T-shirt very bottom hem wider than the denim shorts waistband (y = 0.968..0.995)
    if (isDefaultTop && y < 0.998 && absX > 0.06) {
      const hemClear = (1 - smoothstep(0.970, 0.998, y)) * smoothstep(0.06, 0.12, absX);
      dx += Math.sign(x) * 0.014 * hemClear;
    }

    // 5. Level/flatten the overly arched front shirt bottom hem ("Chân viền áo trên người không bị cong lên quá")
    if ((isFittedTop || isDefaultTop) && y >= 0.93 && y <= 1.065 && z > 0.015) {
      const hemFrontMask = smoothstep(0.015, 0.072, z);
      if (isFittedTop) {
        // Tight center-front mask targets ONLY the 3cm upward U-arch at 0deg without dipping the 30..60deg sides
        const hemCenterX = Math.exp(-Math.pow(x / 0.078, 2));
        const hemBand = 1 - smoothstep(0.968, 1.055, y);
        dy += tCfg.fittedTopFrontHemDropY * hemBand * hemFrontMask * hemCenterX;
      } else if (isDefaultTop) {
        const hemCenterX = Math.exp(-Math.pow(x / 0.115, 2));
        const hemBand = 1 - smoothstep(0.978, 1.045, y);
        dy += tCfg.defaultTopFrontHemDropY * hemBand * hemFrontMask * hemCenterX;
      }
    }

    if (Math.abs(dx) > 1e-6 || Math.abs(dy) > 1e-6 || Math.abs(dz) > 1e-6) {
      posAttr.setXYZ(i, x + dx, y + dy, z + dz);
      modified = true;
    }
  }

  if (modified) {
    posAttr.needsUpdate = true;
    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
  }
}

/**
 * Shared helper: performs localized volume-preserving Taubin Laplacian smoothing +
 * coincident-vertex normal welding on a subset of vertices (e.g. arms or legs) so
 * sculpted limb cross-sections shade smoothly without hard seams or flat facets.
 */
function smoothAndWeldRegion(
  geom: THREE.BufferGeometry,
  regionWeights: Float32Array,
  iterations: number,
  lambdaPos: number
): void {
  const posAttr = geom.attributes.position as THREE.BufferAttribute;
  const indexAttr = geom.index;
  const count = posAttr.count;
  if (!indexAttr) {
    posAttr.needsUpdate = true;
    geom.computeVertexNormals();
    return;
  }

  const activeIndices: number[] = [];
  const activeMask = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    if (regionWeights[i] > 0.005) {
      activeIndices.push(i);
      activeMask[i] = 1;
    }
  }
  if (activeIndices.length === 0) return;

  const spatialGroups = new Map<string, number[]>();
  const vertToCanonical = new Int32Array(count).fill(-1);
  const canonicalVerts: number[] = [];

  for (let k = 0; k < activeIndices.length; k++) {
    const vi = activeIndices[k];
    const key = `${Math.round(posAttr.getX(vi) * 2000)}_${Math.round(posAttr.getY(vi) * 2000)}_${Math.round(posAttr.getZ(vi) * 2000)}`;
    let grp = spatialGroups.get(key);
    if (!grp) {
      grp = [vi];
      spatialGroups.set(key, grp);
      canonicalVerts.push(vi);
    } else {
      grp.push(vi);
    }
    vertToCanonical[vi] = grp[0];
  }

  const neighbors = new Map<number, Set<number>>();
  for (let t = 0; t < indexAttr.count; t += 3) {
    const a = indexAttr.getX(t);
    const b = indexAttr.getX(t + 1);
    const c = indexAttr.getX(t + 2);
    if (!activeMask[a] || !activeMask[b] || !activeMask[c]) continue;
    const ca = vertToCanonical[a];
    const cb = vertToCanonical[b];
    const cc = vertToCanonical[c];
    if (ca < 0 || cb < 0 || cc < 0) continue;

    const addPair = (u: number, v: number) => {
      if (u === v) return;
      let s = neighbors.get(u);
      if (!s) {
        s = new Set();
        neighbors.set(u, s);
      }
      s.add(v);
    };
    addPair(ca, cb);
    addPair(cb, ca);
    addPair(cb, cc);
    addPair(cc, cb);
    addPair(cc, ca);
    addPair(ca, cc);
  }

  const nextPos = new Float32Array(count * 3);
  for (let iter = 0; iter < iterations; iter++) {
    const lambda = iter % 2 === 0 ? lambdaPos : -lambdaPos * 0.78;
    for (let k = 0; k < canonicalVerts.length; k++) {
      const vi = canonicalVerts[k];
      const w = regionWeights[vi];
      const vx = posAttr.getX(vi);
      const vy = posAttr.getY(vi);
      const vz = posAttr.getZ(vi);
      const nbs = neighbors.get(vi);
      if (w < 0.02 || !nbs || nbs.size === 0) {
        nextPos[vi * 3] = vx;
        nextPos[vi * 3 + 1] = vy;
        nextPos[vi * 3 + 2] = vz;
        continue;
      }
      let ax = 0;
      let ay = 0;
      let az = 0;
      nbs.forEach((nb) => {
        ax += posAttr.getX(nb);
        ay += posAttr.getY(nb);
        az += posAttr.getZ(nb);
      });
      const inv = 1 / nbs.size;
      const alpha = lambda * w;
      nextPos[vi * 3] = vx + (ax * inv - vx) * alpha;
      nextPos[vi * 3 + 1] = vy + (ay * inv - vy) * alpha * 0.35; // Preserve slice heights
      nextPos[vi * 3 + 2] = vz + (az * inv - vz) * alpha;
    }

    spatialGroups.forEach((grp) => {
      const c = grp[0];
      const nx = nextPos[c * 3];
      const ny = nextPos[c * 3 + 1];
      const nz = nextPos[c * 3 + 2];
      for (let g = 0; g < grp.length; g++) {
        posAttr.setXYZ(grp[g], nx, ny, nz);
      }
    });
  }

  posAttr.needsUpdate = true;
  geom.computeVertexNormals();

  const normAttr = geom.attributes.normal as THREE.BufferAttribute | undefined;
  if (normAttr) {
    spatialGroups.forEach((grp) => {
      if (grp.length <= 1) return;
      let nx = 0;
      let ny = 0;
      let nz = 0;
      for (let g = 0; g < grp.length; g++) {
        nx += normAttr.getX(grp[g]);
        ny += normAttr.getY(grp[g]);
        nz += normAttr.getZ(grp[g]);
      }
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-6) {
        nx /= len;
        ny /= len;
        nz /= len;
        for (let g = 0; g < grp.length; g++) {
          normAttr.setXYZ(grp[g], nx, ny, nz);
        }
      }
    });
    normAttr.needsUpdate = true;
  }
}

/**
 * Rounds out squared/faceted upper arms, biceps & forearms into smooth natural organic
 * cylindrical cross-sections while centering & sizing biceps cleanly inside the shirt sleeves.
 */
export function sculptStudioUpperArms(mesh: THREE.Mesh): void {
  const geom = mesh.geometry;
  if (!geom || geom.userData.__aeonUpperArmsSculpted) return;
  geom.userData.__aeonUpperArmsSculpted = true;

  const skinnedMesh = mesh as THREE.SkinnedMesh;
  const skinIndexAttr = geom.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWeightAttr = geom.attributes.skinWeight as THREE.BufferAttribute | undefined;
  if (!skinnedMesh.isSkinnedMesh || !skinnedMesh.skeleton || !skinIndexAttr || !skinWeightAttr) {
    return;
  }

  const upperArmSet = new Set<number>();
  const lowerArmSet = new Set<number>();
  skinnedMesh.skeleton.bones.forEach((b, idx) => {
    if (/upperarm/i.test(b.name)) upperArmSet.add(idx);
    else if (/lowerarm/i.test(b.name)) lowerArmSet.add(idx);
  });
  if (upperArmSet.size === 0) return;

  const posAttr = geom.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const cfg = CHARACTER_REFINEMENT_CONFIG.arms;

  // Build per-height-slice centerlines & mean radii across forearm + bicep (y = 0.84..1.34)
  const yMin = 0.84;
  const yMax = 1.34;
  const numBins = 34;
  const binStep = (yMax - yMin) / numBins;
  const sumX = [new Float64Array(numBins), new Float64Array(numBins)];
  const sumZ = [new Float64Array(numBins), new Float64Array(numBins)];
  const sumW = [new Float64Array(numBins), new Float64Array(numBins)];
  const vertArmMask = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    if (y < yMin || y > yMax || Math.abs(x) < 0.095) continue;

    let upW = 0;
    let lowW = 0;
    for (let k = 0; k < 4; k++) {
      const bi = skinIndexAttr.getComponent(i, k);
      const bw = skinWeightAttr.getComponent(i, k);
      if (upperArmSet.has(bi)) upW += bw;
      else if (lowerArmSet.has(bi)) lowW += bw;
    }
    const armTotal = upW + lowW;
    if (armTotal < 0.18) continue;

    const side = x >= 0 ? 0 : 1;
    const bin = Math.max(0, Math.min(numBins - 1, Math.floor((y - yMin) / binStep)));
    const z = posAttr.getZ(i);
    const w = Math.min(1, armTotal);
    sumX[side][bin] += x * w;
    sumZ[side][bin] += z * w;
    sumW[side][bin] += w;
    vertArmMask[i] = smoothstep(0.18, 0.72, armTotal);
  }

  const cxBin = [new Float64Array(numBins), new Float64Array(numBins)];
  const czBin = [new Float64Array(numBins), new Float64Array(numBins)];
  const rMeanBin = [new Float64Array(numBins), new Float64Array(numBins)];
  const rCountBin = [new Float64Array(numBins), new Float64Array(numBins)];

  for (let s = 0; s < 2; s++) {
    const sign = s === 0 ? 1 : -1;
    for (let b = 0; b < numBins; b++) {
      if (sumW[s][b] > 0.5) {
        cxBin[s][b] = sumX[s][b] / sumW[s][b];
        czBin[s][b] = sumZ[s][b] / sumW[s][b];
      } else {
        cxBin[s][b] = sign * 0.185;
        czBin[s][b] = 0.012;
      }
    }
  }

  const sampleBin = (arr: Float64Array[], side: number, y: number): number => {
    const f = Math.max(0, Math.min(numBins - 1.001, (y - yMin) / binStep - 0.5));
    const b0 = Math.floor(f);
    const b1 = Math.min(numBins - 1, b0 + 1);
    const t = Math.max(0, Math.min(1, f - b0));
    return arr[side][b0] * (1 - t) + arr[side][b1] * t;
  };

  // Second pass: compute smooth mean radial radius per height slice so flat/boxy corners round cleanly
  for (let i = 0; i < count; i++) {
    const armMask = vertArmMask[i];
    if (armMask < 0.3) continue;
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const side = x >= 0 ? 0 : 1;
    const bin = Math.max(0, Math.min(numBins - 1, Math.floor((y - yMin) / binStep)));
    const cx = sampleBin(cxBin, side, y);
    const cz = sampleBin(czBin, side, y);
    const r = Math.hypot(x - cx, z - cz);
    if (r > 0.012 && r < 0.068) {
      rMeanBin[side][bin] += r * armMask;
      rCountBin[side][bin] += armMask;
    }
  }
  for (let s = 0; s < 2; s++) {
    for (let b = 0; b < numBins; b++) {
      rMeanBin[s][b] = rCountBin[s][b] > 0.5 ? rMeanBin[s][b] / rCountBin[s][b] : 0.036;
    }
    // Gently filter mean radius vertically for smooth anatomical arm taper
    const filtered = new Float64Array(numBins);
    for (let b = 0; b < numBins; b++) {
      const bPrev = Math.max(0, b - 1);
      const bNext = Math.min(numBins - 1, b + 1);
      filtered[b] = rMeanBin[s][bPrev] * 0.25 + rMeanBin[s][b] * 0.5 + rMeanBin[s][bNext] * 0.25;
    }
    rMeanBin[s] = filtered;
  }

  const smoothWeights = new Float32Array(count);
  let modified = false;

  for (let i = 0; i < count; i++) {
    const armMask = vertArmMask[i];
    if (armMask < 1e-4) continue;

    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const side = x >= 0 ? 0 : 1;
    const signX = side === 0 ? 1 : -1;

    const cx = sampleBin(cxBin, side, y);
    const cz = sampleBin(czBin, side, y);
    let localX = x - cx;
    let localZ = z - cz;
    const r = Math.hypot(localX, localZ);

    // 1. Round out squared-off / chamfered cross-section ("bắp tay bị vát vuông") into organic ellipse
    const roundEnv =
      smoothstep(0.855, 0.905, y) * (1 - smoothstep(1.195, 1.255, y)) * armMask;
    if (roundEnv > 1e-4 && r > 1e-4) {
      const rAvg = sampleBin(rMeanBin, side, y);
      const ang = Math.atan2(localZ, localX);
      // Slight natural anatomical depth (bicep ~5% deeper front-to-back than side-to-side)
      const bicepRatio = 1 + 0.045 * smoothstep(0.99, 1.12, y);
      const targetX = Math.cos(ang) * rAvg * (1 / Math.sqrt(bicepRatio));
      const targetZ = Math.sin(ang) * rAvg * Math.sqrt(bicepRatio);
      const blend = cfg.roundnessBlend * roundEnv;
      localX = THREE.MathUtils.lerp(localX, targetX, blend);
      localZ = THREE.MathUtils.lerp(localZ, targetZ, blend);
      smoothWeights[i] = roundEnv * 0.75;
    }

    // 2. Smooth vertical bicep envelope for sleeve fit
    const lowerBell = smoothstep(0.955, 1.075, y);
    const upperBell = 1 - smoothstep(1.245, 1.335, y);
    const bicepEnv = lowerBell * upperBell * armMask;

    const shiftLower = smoothstep(0.955, 1.115, y);
    const shiftUpper = 1 - smoothstep(1.265, 1.340, y);
    const shiftEnv = shiftLower * shiftUpper * armMask;

    const newX =
      cx + localX * (1 + cfg.bicepScaleX * bicepEnv) + signX * cfg.upperArmCenterShiftX * shiftEnv;
    const newZ = cz + localZ * (1 + cfg.bicepScaleZ * bicepEnv);

    posAttr.setXYZ(i, newX, y, newZ);
    modified = true;
  }

  if (modified) {
    smoothAndWeldRegion(geom, smoothWeights, 2, 0.36);
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
  }
}

/**
 * Thickens overly skinny ankles ("cổ chân quá nhỏ") and circularizes/rounds out
 * squared-off calves & shins ("bắp chân bị vát vuông") into smooth, organic real-human
 * lower legs with seam-welded normals while keeping shoes & knees 100% clean.
 */
export function sculptStudioLegsAndAnkles(mesh: THREE.Mesh): void {
  const geom = mesh.geometry;
  if (!geom || geom.userData.__aeonLegsSculpted) return;
  geom.userData.__aeonLegsSculpted = true;

  const skinnedMesh = mesh as THREE.SkinnedMesh;
  const skinIndexAttr = geom.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWeightAttr = geom.attributes.skinWeight as THREE.BufferAttribute | undefined;
  if (!skinnedMesh.isSkinnedMesh || !skinnedMesh.skeleton || !skinIndexAttr || !skinWeightAttr) {
    return;
  }

  const legBoneSet = new Set<number>();
  skinnedMesh.skeleton.bones.forEach((b, idx) => {
    if (/calf|foot|thigh/i.test(b.name)) legBoneSet.add(idx);
  });
  if (legBoneSet.size === 0) return;

  const posAttr = geom.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const lCfg = CHARACTER_REFINEMENT_CONFIG.legs;

  const yMin = 0.100;
  const yMax = 0.475;
  const numBins = 32;
  const binStep = (yMax - yMin) / numBins;
  const minXBin = [new Float64Array(numBins).fill(9), new Float64Array(numBins).fill(9)];
  const maxXBin = [new Float64Array(numBins).fill(-9), new Float64Array(numBins).fill(-9)];
  const minZBin = [new Float64Array(numBins).fill(9), new Float64Array(numBins).fill(9)];
  const maxZBin = [new Float64Array(numBins).fill(-9), new Float64Array(numBins).fill(-9)];
  const cntBin = [new Float64Array(numBins), new Float64Array(numBins)];
  const vertLegMask = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    if (y < yMin || y > yMax || Math.abs(x) < 0.012) continue;

    let legW = 0;
    for (let k = 0; k < 4; k++) {
      if (legBoneSet.has(skinIndexAttr.getComponent(i, k))) {
        legW += skinWeightAttr.getComponent(i, k);
      }
    }
    if (legW < 0.35) continue;

    const side = x >= 0 ? 0 : 1;
    const bin = Math.max(0, Math.min(numBins - 1, Math.floor((y - yMin) / binStep)));
    const z = posAttr.getZ(i);
    if (x < minXBin[side][bin]) minXBin[side][bin] = x;
    if (x > maxXBin[side][bin]) maxXBin[side][bin] = x;
    if (z < minZBin[side][bin]) minZBin[side][bin] = z;
    if (z > maxZBin[side][bin]) maxZBin[side][bin] = z;
    cntBin[side][bin] += 1;
    vertLegMask[i] = smoothstep(0.35, 0.78, legW);
  }

  const cxBin = [new Float64Array(numBins), new Float64Array(numBins)];
  const czBin = [new Float64Array(numBins), new Float64Array(numBins)];
  const rxBin = [new Float64Array(numBins), new Float64Array(numBins)];
  const rzBin = [new Float64Array(numBins), new Float64Array(numBins)];

  for (let s = 0; s < 2; s++) {
    const sign = s === 0 ? 1 : -1;
    for (let b = 0; b < numBins; b++) {
      if (cntBin[s][b] >= 6) {
        cxBin[s][b] = 0.5 * (minXBin[s][b] + maxXBin[s][b]);
        czBin[s][b] = 0.5 * (minZBin[s][b] + maxZBin[s][b]);
        rxBin[s][b] = 0.5 * (maxXBin[s][b] - minXBin[s][b]);
        rzBin[s][b] = 0.5 * (maxZBin[s][b] - minZBin[s][b]);
      } else {
        cxBin[s][b] = sign * 0.092;
        czBin[s][b] = 0.020;
        rxBin[s][b] = 0.036;
        rzBin[s][b] = 0.042;
      }
    }
    // Fill sparse bins by linear interpolation from valid neighbors, then smooth vertically
    for (let b = 0; b < numBins; b++) {
      if (cntBin[s][b] < 6) {
        let prev = b - 1;
        while (prev >= 0 && cntBin[s][prev] < 6) prev--;
        let next = b + 1;
        while (next < numBins && cntBin[s][next] < 6) next++;
        if (prev >= 0 && next < numBins) {
          const t = (b - prev) / (next - prev);
          cxBin[s][b] = cxBin[s][prev] * (1 - t) + cxBin[s][next] * t;
          czBin[s][b] = czBin[s][prev] * (1 - t) + czBin[s][next] * t;
          rxBin[s][b] = rxBin[s][prev] * (1 - t) + rxBin[s][next] * t;
          rzBin[s][b] = rzBin[s][prev] * (1 - t) + rzBin[s][next] * t;
        }
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      const fCx = new Float64Array(numBins);
      const fCz = new Float64Array(numBins);
      const fRx = new Float64Array(numBins);
      const fRz = new Float64Array(numBins);
      for (let b = 0; b < numBins; b++) {
        const bp = Math.max(0, b - 1);
        const bn = Math.min(numBins - 1, b + 1);
        fCx[b] = cxBin[s][bp] * 0.25 + cxBin[s][b] * 0.5 + cxBin[s][bn] * 0.25;
        fCz[b] = czBin[s][bp] * 0.25 + czBin[s][b] * 0.5 + czBin[s][bn] * 0.25;
        fRx[b] = rxBin[s][bp] * 0.25 + rxBin[s][b] * 0.5 + rxBin[s][bn] * 0.25;
        fRz[b] = rzBin[s][bp] * 0.25 + rzBin[s][b] * 0.5 + rzBin[s][bn] * 0.25;
      }
      cxBin[s] = fCx;
      czBin[s] = fCz;
      rxBin[s] = fRx;
      rzBin[s] = fRz;
    }
  }

  const sampleArr = (arr: Float64Array[], side: number, y: number): number => {
    const f = Math.max(0, Math.min(numBins - 1.001, (y - yMin) / binStep - 0.5));
    const b0 = Math.floor(f);
    const b1 = Math.min(numBins - 1, b0 + 1);
    const t = Math.max(0, Math.min(1, f - b0));
    return arr[side][b0] * (1 - t) + arr[side][b1] * t;
  };

  const smoothWeights = new Float32Array(count);
  let modified = false;

  for (let i = 0; i < count; i++) {
    const legMask = vertLegMask[i];
    if (legMask < 1e-4) continue;

    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const side = x >= 0 ? 0 : 1;

    // Fade smoothly to 0 right at the shoe collar (0.104) and knee (0.468)
    const legEnv = smoothstep(0.104, 0.135, y) * (1 - smoothstep(0.425, 0.468, y)) * legMask;
    if (legEnv < 1e-4) continue;

    const cx = sampleArr(cxBin, side, y);
    const cz = sampleArr(czBin, side, y);
    const rx = sampleArr(rxBin, side, y);
    const rz = sampleArr(rzBin, side, y);

    let localX = x - cx;
    let localZ = z - cz;
    const r = Math.hypot(localX, localZ);

    // 1. Round out squared-off calf & shin polygons into a smooth organic anatomical ellipse
    if (r > 1e-4) {
      const ang = Math.atan2(localZ, localX);
      // Natural human calf is smoothly rounded (slightly fuller posteriorly, zero flat chamfered corners)
      const rEquiv = 0.5 * (rx + rz);
      const targetRx = THREE.MathUtils.lerp(rx, rEquiv * 0.98, 0.48);
      const targetRz = THREE.MathUtils.lerp(rz, rEquiv * 1.04, 0.48);
      const ellipX = Math.cos(ang) * targetRx;
      const ellipZ = Math.sin(ang) * targetRz;
      const blend = lCfg.calfRoundnessBlend * legEnv;
      localX = THREE.MathUtils.lerp(localX, ellipX, blend);
      localZ = THREE.MathUtils.lerp(localZ, ellipZ, blend);
    }

    // 2. Thicken overly thin ankles ("cổ chân quá nhỏ") across y = 0.106..0.285
    const ankleEnv =
      smoothstep(0.106, 0.145, y) * (1 - smoothstep(0.215, 0.295, y)) * legMask;
    const finalX = cx + localX * (1 + lCfg.ankleExpandX * ankleEnv);
    const finalZ = cz + localZ * (1 + lCfg.ankleExpandZ * ankleEnv);

    posAttr.setXYZ(i, finalX, y, finalZ);
    smoothWeights[i] = legEnv * 0.82;
    modified = true;
  }

  if (modified) {
    smoothAndWeldRegion(geom, smoothWeights, 3, 0.40);
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
  }
}

/**
 * Shared continuous hip & buttocks rounding field applied in exact lockstep across
 * `Mesh_Body` (non-arm vertices only), default denim skirt + rear pocket bindings,
 * try-on skirts/pants, and overlapping long-shirt hems.
 *
 * Makes the hips & buttocks visibly fuller and rounder horizontally and along the
 * outer-rear & lower-glute curves while strictly preserving the existing maximum
 * backward apex (`rearCeilingZ`) so the rear never protrudes further backward.
 */
export function sculptStudioHipGluteShape(mesh: THREE.Mesh): void {
  const geom = mesh.geometry;
  if (!geom || geom.userData.__aeonHipGluteSculpted) return;
  geom.userData.__aeonHipGluteSculpted = true;

  const posAttr = geom.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const hCfg = CHARACTER_REFINEMENT_CONFIG.hips;

  // For skinned body meshes, build an arm/hand/finger bone exclusion set so hanging
  // forearms & hands next to the hips are 100% untouched.
  let armBoneSet: Set<number> | null = null;
  const skinIndexAttr = geom.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWeightAttr = geom.attributes.skinWeight as THREE.BufferAttribute | undefined;
  const skinnedMesh = mesh as THREE.SkinnedMesh;
  if (skinnedMesh.isSkinnedMesh && skinnedMesh.skeleton && skinIndexAttr && skinWeightAttr) {
    armBoneSet = new Set<number>();
    skinnedMesh.skeleton.bones.forEach((b, idx) => {
      if (/arm|hand|thumb|index|middle|ring|pinky|clavicle/i.test(b.name)) {
        armBoneSet!.add(idx);
      }
    });
  }

  let modified = false;

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);

    if (y < 0.63 || y > 0.985) continue;

    // Skip any vertex weighted to arms, forearms, wrists, hands, or fingers
    if (armBoneSet && skinIndexAttr && skinWeightAttr) {
      let armW = 0;
      for (let k = 0; k < 4; k++) {
        if (armBoneSet.has(skinIndexAttr.getComponent(i, k))) {
          armW += skinWeightAttr.getComponent(i, k);
        }
      }
      if (armW > 0.08) continue;
    }

    const absX = Math.abs(x);

    // 1. Smooth hip & glute vertical bell peaking at mid-to-lower glutes (y = 0.77..0.85),
    //    tapering neatly before the upper glute / lower back waist (y = 0.925) so back waist never puffs out!
    const hipWidthLower = smoothstep(0.635, 0.765, y);
    const hipWidthUpper = 1 - smoothstep(0.845, 0.930, y);
    const hipWidthY = hipWidthLower * hipWidthUpper;

    // Emphasize fullness along the rear & lateral hip quarters (z <= 0.04) while keeping
    // the front hip gently curved and leaving ample clearance for hanging hands (+Z).
    const rearSideBias = THREE.MathUtils.lerp(0.55, 1.32, smoothstep(0.085, -0.045, z));
    let dx = 0;
    if (hipWidthY > 1e-4 && absX > 1e-5) {
      const effectiveR = Math.min(absX, 0.175);
      dx = Math.sign(x) * effectiveR * hCfg.expandX * hipWidthY * rearSideBias;
    }

    // 2. Slim & refine posterior buttocks profile cleanly (smaller, higher-balanced glutes)
    let dz = 0;
    if (z < 0.015) {
      const backHalfMask = smoothstep(0.015, -0.035, z);
      if (backHalfMask > 1e-4) {
        const glutePeakX = 1 - smoothstep(0.09, 0.175, absX);
        const glutePeakY =
          smoothstep(0.715, 0.795, y) * (1 - smoothstep(0.895, 0.968, y));
        const lowerGluteY =
          smoothstep(0.710, 0.775, y) * (1 - smoothstep(0.835, 0.895, y));
        const outerCheekX =
          smoothstep(0.032, 0.085, absX) * (1 - smoothstep(0.145, 0.192, absX));

        // Firm rounded rear cheek fullness without excess waist/hip wideness
        const outerCheekDz = hCfg.rearCheekRoundZ * outerCheekX * glutePeakY * backHalfMask;
        const lowerGluteDz = hCfg.lowerGluteRoundZ * lowerGluteY * glutePeakX * backHalfMask;

        dz = outerCheekDz + lowerGluteDz;
        if (z + dz < hCfg.rearCeilingZ) {
          dz = Math.min(0, hCfg.rearCeilingZ - z);
        }
      }
    }

    if (Math.abs(dx) > 1e-6 || Math.abs(dz) > 1e-6) {
      posAttr.setXYZ(i, x + dx, y, z + dz);
      modified = true;
    }
  }

  if (modified) {
    posAttr.needsUpdate = true;
    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
  }
}

/**
 * Configures `Mat_Hair_Studio` for the clean-slate 5-view sculpted charcoal-black
 * layered side-part bob (deep natural ebony crevices, silky charcoal-black lock bodies,
 * very subtle warm espresso-mocha ridge highlights, and glossy anisotropic studio sheen).
 */
export function configureRefinedHairMaterial(
  mat: THREE.MeshStandardMaterial,
  maxAnisotropy = 8
): void {
  if (mat.userData.__aeonHairRefined) return;
  mat.userData.__aeonHairRefined = true;

  if (mat.map) {
    mat.map.anisotropy = maxAnisotropy;
  }
  mat.map = null;
  mat.color.set('#ffffff');
  mat.emissive.set('#ffffff');
  mat.emissiveMap = null;
  mat.emissive.set('#140b09');
  mat.emissiveIntensity = 0.16;
  if (mat.normalMap) mat.normalMap = null;
  if (mat.roughnessMap) mat.roughnessMap = null;
  if (mat.metalnessMap) mat.metalnessMap = null;

  // 100% SOLID OPAQUE MATTE HAIR: blocks overhead light completely (zero light bleed through head/hair!)
  mat.transparent = false;
  mat.opacity = 1.0;
  mat.depthWrite = true;
  mat.roughness = 0.97;
  mat.metalness = 0.0;
  mat.envMapIntensity = 0.02;
  mat.side = THREE.DoubleSide;

  const physMat = mat as THREE.MeshPhysicalMaterial;
  if ('clearcoat' in physMat) {
    physMat.clearcoat = 0.0;
    physMat.clearcoatRoughness = 1.0;
    physMat.clearcoatMap = null;
    physMat.clearcoatNormalMap = null;
  }
  if ('anisotropy' in physMat) {
    physMat.anisotropy = 0.0;
    physMat.anisotropyMap = null;
  }
  if ('specularIntensity' in physMat) {
    physMat.specularIntensity = 0.0;
  }

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec2 vRibbonUv;
         varying vec3 vHairBindPos;
         varying vec3 vHairBindNorm;`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
         vRibbonUv = uv;
         vHairBindPos = position;
         vHairBindNorm = normalize(normal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec2 vRibbonUv;
         varying vec3 vHairBindPos;
         varying vec3 vHairBindNorm;

         float hairHash(vec2 p) {
           return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
         }
         float hairNoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           vec2 u = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(hairHash(i + vec2(0.0, 0.0)), hairHash(i + vec2(1.0, 0.0)), u.x),
             mix(hairHash(i + vec2(0.0, 1.0)), hairHash(i + vec2(1.0, 1.0)), u.x),
             u.y
           );
         }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         // Authentic MATTE real-hair shader (v36d):
         //   - Deep matte natural black interwoven smoothly with dark reddish-brown ("màu đen pha lẫn màu nâu đỏ đậm")
         //   - Ultra-fine soft-blurred parallel hair-fiber lines strictly following bob volume & swept bang flow
         //   - ZERO plastic gloss, ZERO specular/rim glare!
         float isInnerCap = step(vRibbonUv.x, -0.01);
         float uCont = abs(vRibbonUv.x);
         float lv = clamp(vRibbonUv.y, 0.0, 1.0);

         // Ultra-fine soft-blurred parallel hair fibers (high density across u, long smooth coherence along v)
         float uFlow = uCont + sin(lv * 3.14159) * 0.012;
         float lockBundles = hairNoise(vec2(uFlow * 11.0, lv * 0.70));
         float mediumStrands = hairNoise(vec2(uFlow * 30.0 + 3.1, lv * 1.10));
         float fineStrands = hairNoise(vec2(uFlow * 74.0 + 8.7, lv * 1.65));
         float microStrands = hairNoise(vec2(uFlow * 155.0 + 17.3, lv * 2.25));

         // Soft-blurred fibrous hair surface (non-smooth dense hair grain, no wide chunky stripes!)
         float blurredStrands =
           lockBundles * 0.22 +
           mediumStrands * 0.32 +
           fineStrands * 0.28 +
           microStrands * 0.18;
         float strandShade = mix(0.78, 1.14, blurredStrands);

         // Deeper dark roots near crown part & dense dark inner scalp-hugging thickness layer
         float rootDepth = mix(0.68, 1.0, smoothstep(0.0, 0.18, lv));
         float underShadow = mix(1.0, 0.46, isInnerCap);

         // Rich matte natural black interwoven subtly with dark reddish-brown (deep mahogany-auburn)
         vec3 deepBlack = vec3(0.018, 0.014, 0.014);
         vec3 softBlack = vec3(0.044, 0.032, 0.030);
         vec3 darkRedBrown = vec3(0.128, 0.048, 0.034);
         vec3 deepMahogany = vec3(0.178, 0.068, 0.045);

         // Fine organic interweaving of dark reddish-brown hair lines inside the dense black hair mass
         float rbFiberMask = clamp(
           smoothstep(0.45, 0.82, mediumStrands * 0.50 + fineStrands * 0.50) * 0.44 +
           smoothstep(0.50, 0.88, microStrands) * 0.20 +
           smoothstep(0.42, 0.78, lockBundles) * 0.14,
           0.0, 0.60
         ) * (1.0 - isInnerCap * 0.82) * smoothstep(0.04, 0.22, lv);

         vec3 blackBase = mix(deepBlack, softBlack, blurredStrands);
         vec3 redBrownAccent = mix(darkRedBrown, deepMahogany, fineStrands * 0.60 + microStrands * 0.40);
         vec3 finalHairCol = mix(blackBase, redBrownAccent, rbFiberMask);

         // Subtle blurred left side-part groove ("khe rãnh mờ kiểu rẽ ngôi lệch trái"):
         // Runs softly from the sharp inverted-V front root notch (x = -0.025, z = 0.115) up/back toward crown.
         float partT = clamp((0.115 - vHairBindPos.z) / 0.105, 0.0, 1.0);
         float xPart = -0.025 + partT * 0.006;
         float partDist = abs(vHairBindPos.x - xPart);
         float partAlongMask = smoothstep(0.008, 0.036, vHairBindPos.z) *
                               smoothstep(0.125, 0.098, vHairBindPos.z) *
                               smoothstep(1.478, 1.498, vHairBindPos.y) *
                               (1.0 - isInnerCap);
         // Soft blurred pale scalp-skin hint inside the narrow root furrow + darker hair-root border
         float grooveNoise = mix(0.84, 1.16, hairNoise(vec2(vHairBindPos.z * 95.0, vHairBindPos.x * 240.0)));
         float partGrooveCore = exp(-pow(partDist / 0.0020, 2.0)) * partAlongMask * grooveNoise;
         float partRootShadow = exp(-pow(partDist / 0.0085, 2.0)) * partAlongMask * (1.0 - partGrooveCore * 0.7);
         vec3 softScalpTint = vec3(0.185, 0.135, 0.118);
         vec3 shadedHair = finalHairCol * strandShade * rootDepth * underShadow;
         shadedHair *= (1.0 - partRootShadow * 0.42);
         shadedHair = mix(shadedHair, softScalpTint, clamp(partGrooveCore * 0.36, 0.0, 0.38));

         // Strictly matte diffuse real hair — ZERO glossy shine, ZERO reflection!
         diffuseColor.rgb = clamp(shadedHair, 0.010, 0.25);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         // Enforce ultra-matte fibrous hair roughness across the entire surface (no plastic reflections)
         roughnessFactor = 0.97;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance = diffuseColor.rgb * emissive;`
      );
  };
  mat.customProgramCacheKey = () => 'aeon-studio-hair-v39-left-part-groove';
  mat.needsUpdate = true;
}

/**
 * Configures `Mat_Face_Studio` with luminous satin porcelain-peach complexion across
 * forehead, eyes, nose, cheeks, coral-rose lips, chin, jaw, and slender neck matching
 * all 5 views of 1797007416080_7361e42d.jpg.
 */
export function configureRefinedFaceMaterial(
  mat: THREE.MeshStandardMaterial,
  mesh: THREE.Mesh,
  faceUniformsRef: React.MutableRefObject<FaceBlendShaderUniforms>,
  maxAnisotropy = 8
): void {
  if (mat.userData.__aeonFaceRefined) return;
  mat.userData.__aeonFaceRefined = true;

  mesh.receiveShadow = false;
  // Soft luminous satin porcelain-peach studio portrait finish
  mat.roughness = 0.50;
  mat.envMapIntensity = 0.24;
  if (mat.map) {
    mat.map.anisotropy = maxAnisotropy;
  }
  if (mat.normalMap) {
    mat.normalMap = null;
  }
  if (mat.normalScale) {
    mat.normalScale.set(0, 0);
  }
  if (mat.roughnessMap) {
    mat.roughnessMap = null;
  }
  const physMat = mat as THREE.MeshPhysicalMaterial;
  if ('clearcoat' in physMat) {
    physMat.clearcoat = 0.10;
    physMat.clearcoatRoughness = 0.46;
    physMat.clearcoatMap = null;
    physMat.clearcoatNormalMap = null;
    physMat.clearcoatRoughnessMap = null;
  }
  if ('specularIntensity' in physMat) {
    physMat.specularIntensity = 0.36;
  }
  // 100% SOLID OPAQUE SKIN/HEAD/BODY: casts & receives real shadows so overhead light NEVER shines through head onto chest!
  mat.transparent = false;
  mat.opacity = 1.0;
  mat.depthWrite = true;
  mat.emissive.set('#fff3ec');
  mat.emissiveMap = null;
  mat.emissiveIntensity = 0.14;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, faceUniformsRef.current);

    // Hardware glTF 2.0 POSITION + NORMAL morph targets deform the 3D eyelids, brows,
    // cheeks, jaw, and lips directly; vCharBindPos keeps spatial masks locked in bind space.
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         #ifndef USE_UV1
           attribute vec2 uv1;
         #endif
         varying vec2 vExpressionUv;
         varying vec3 vCharBindPos;`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
         vExpressionUv = uv1;
         vCharBindPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec2 vExpressionUv;
         varying vec3 vCharBindPos;
         uniform sampler2D uTexCurrent;
         uniform sampler2D uTexNeutral;
         uniform sampler2D uTexNext;
         uniform float uMix;
         uniform float uBlinkL;
         uniform float uBlinkR;
         uniform float uMouthOpen;
         uniform float uSmile;
         uniform vec2 uGaze;

         vec3 gradePorcelainPeachSkin(vec3 col) {
           float luma = dot(col, vec3(0.299, 0.587, 0.114));
           float skinRange = smoothstep(0.09, 0.28, luma);
           vec3 balanced = pow(max(col, vec3(0.0001)), vec3(0.985, 0.990, 0.994));
           balanced *= vec3(1.002, 0.996, 0.992);
           return clamp(mix(col, balanced, skinRange), 0.0, 1.0);
         }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         // 1. Sample exact chin & lower-cheek complexion from portrait so neck & full body match chin/cheeks 1:1
         vec3 actualFaceSkin = (
           texture2D(uTexCurrent, vec2(0.35, 0.56)).rgb +
           texture2D(uTexCurrent, vec2(0.65, 0.56)).rgb +
           texture2D(uTexCurrent, vec2(0.50, 0.72)).rgb +
           texture2D(uTexCurrent, vec2(0.42, 0.66)).rgb +
           texture2D(uTexCurrent, vec2(0.58, 0.66)).rgb
         ) * 0.20;
         vec3 faceEdgeSkin = gradePorcelainPeachSkin(actualFaceSkin);
         vec3 unifiedSkinTarget = faceEdgeSkin;
         vec3 baseGraded = gradePorcelainPeachSkin(diffuseColor.rgb);

         // Extend seamless head-neck unification down through the entire neck & upper chest (y >= 1.20)
         // so the neck has the EXACT same warm porcelain-peach complexion as the face with zero collar/jaw seam!
         float yBindRef = vCharBindPos.y + 0.010;
         float inHeadNeck = smoothstep(1.12, 1.21, yBindRef);
         float inHeadZone = smoothstep(1.195, 1.242, yBindRef);
         float baseLuma = dot(baseGraded, vec3(0.299, 0.587, 0.114));
         float targetLuma = max(0.22, dot(unifiedSkinTarget, vec3(0.299, 0.587, 0.114)));

         float relShadeBody = clamp(pow(max(baseLuma, 0.08) / max(targetLuma * 0.98, 0.18), 0.28), 0.91, 1.03);
         float relShadeHead = clamp(pow(max(baseLuma, 0.08) / max(targetLuma, 0.18), 0.025), 0.996, 1.003);
         float relShade = mix(relShadeBody, relShadeHead, inHeadZone);
         vec3 matchedSkin = clamp(unifiedSkinTarget * relShade, 0.0, 1.0);

         float isBodySkin = smoothstep(0.05, 0.15, baseLuma) *
                            smoothstep(-0.03, 0.03, diffuseColor.r - diffuseColor.b);
         float isHeadSkin = smoothstep(0.01, 0.06, baseLuma);
         float isSkinPixel = mix(isBodySkin, isHeadSkin, inHeadZone);

         float unifyStrength = mix(mix(0.88, 0.985, inHeadNeck), 1.0, inHeadZone);
         baseGraded = mix(baseGraded, matchedSkin, isSkinPixel * unifyStrength);

         // Subtle subsurface studio porcelain warmth evenly across neck, jaw & cheeks (no face-vs-neck glow mismatch)
         vec3 skinViewDir = normalize(vViewPosition);
         float skinNdotV = clamp(dot(normalize(vNormal), skinViewDir), 0.0, 1.0);
         float sssWrap = pow(1.0 - skinNdotV, 2.2) * inHeadNeck * isSkinPixel * 0.042;
         baseGraded = clamp(baseGraded + vec3(1.0, 0.80, 0.72) * sssWrap, 0.0, 1.0);
         diffuseColor.rgb = baseGraded;

         // 2. High-resolution UV1 portrait projection synchronized 1:1 with 3D Morph Targets
         float validFaceUv = step(0.02, vExpressionUv.x) * step(vExpressionUv.x, 0.98) *
                             step(0.02, vExpressionUv.y) * step(vExpressionUv.y, 0.98);
         float frontFaceGeo = smoothstep(1.278, 1.314, yBindRef) *
                              smoothstep(0.018, 0.062, vCharBindPos.z);

         vec2 fullFaceOffset = (vExpressionUv - vec2(0.50, 0.50)) / vec2(0.36, 0.38);
         float cleanFaceMask = (1.0 - smoothstep(0.66, 0.99, length(fullFaceOffset))) *
                               validFaceUv * frontFaceGeo;

         if (cleanFaceMask > 0.001) {
           float sideSplit = smoothstep(0.485, 0.515, vExpressionUv.x);
           float perEyeBlink = clamp(max(uMix, mix(uBlinkR, uBlinkL, sideSplit)), 0.0, 1.0);

           float irisMaskR = 1.0 - smoothstep(0.54, 1.0, length((vExpressionUv - vec2(0.4074, 0.4272)) / vec2(0.034, 0.0155)));
           float irisMaskL = 1.0 - smoothstep(0.54, 1.0, length((vExpressionUv - vec2(0.5926, 0.4272)) / vec2(0.034, 0.0155)));
           float eyeballAperture = clamp(irisMaskR + irisMaskL, 0.0, 1.0) * (1.0 - smoothstep(0.14, 0.62, perEyeBlink));

           vec2 exprUv = vExpressionUv;
           vec2 openEyeUv = exprUv - uGaze * eyeballAperture;

           vec3 openCol = texture2D(uTexCurrent, openEyeUv).rgb;
           vec3 closedCol = texture2D(uTexNext, exprUv).rgb;
           vec3 exprRaw = mix(openCol, closedCol, perEyeBlink);

           vec2 texel = vec2(0.0022, 0.0022);
           vec3 exprBlurInner = (
             mix(texture2D(uTexCurrent, openEyeUv + vec2(texel.x, texel.y)).rgb,
                 texture2D(uTexNext, exprUv + vec2(texel.x, texel.y)).rgb, perEyeBlink) +
             mix(texture2D(uTexCurrent, openEyeUv + vec2(-texel.x, texel.y)).rgb,
                 texture2D(uTexNext, exprUv + vec2(-texel.x, texel.y)).rgb, perEyeBlink) +
             mix(texture2D(uTexCurrent, openEyeUv + vec2(texel.x, -texel.y)).rgb,
                 texture2D(uTexNext, exprUv + vec2(texel.x, -texel.y)).rgb, perEyeBlink) +
             mix(texture2D(uTexCurrent, openEyeUv + vec2(-texel.x, -texel.y)).rgb,
                 texture2D(uTexNext, exprUv + vec2(-texel.x, -texel.y)).rgb, perEyeBlink)
           ) * 0.25;

           // Protect crisp double eyelids/irises, full inner-head-to-sharp-tail arched brows, compact nostrils & centered coral-rose lips
           float eyeL = 1.0 - smoothstep(0.048, 0.076, length((exprUv - vec2(0.4074, 0.4272)) / vec2(1.26, 0.62)));
           float eyeR = 1.0 - smoothstep(0.048, 0.076, length((exprUv - vec2(0.5926, 0.4272)) / vec2(1.26, 0.62)));
           float browL = 1.0 - smoothstep(0.048, 0.082, length((exprUv - vec2(0.3980, 0.3765)) / vec2(2.65, 0.62)));
           float browR = 1.0 - smoothstep(0.048, 0.082, length((exprUv - vec2(0.6020, 0.3765)) / vec2(2.65, 0.62)));
           float nostrils = 1.0 - smoothstep(0.024, 0.048, length((exprUv - vec2(0.5000, 0.5480)) / vec2(1.38, 0.54)));

           vec2 lipEllUv = (exprUv - vec2(0.5000, 0.6315)) / vec2(0.086, 0.036);
           float lipEllipse = 1.0 - smoothstep(0.78, 1.12, length(lipEllUv));
           float lipSpatialBox = (1.0 - smoothstep(0.082, 0.102, abs(exprUv.x - 0.500))) *
                                 smoothstep(0.592, 0.606, exprUv.y) *
                                 (1.0 - smoothstep(0.660, 0.676, exprUv.y));
           float lips = clamp(lipEllipse * lipSpatialBox, 0.0, 1.0);

           float featureProtect = clamp(eyeL + eyeR + browL + browR + lips + nostrils * 0.82, 0.0, 1.0);
           float crispEyeZone = clamp(eyeL + eyeR, 0.0, 1.0);

           vec3 exprSmooth = mix(exprRaw, exprBlurInner, (1.0 - featureProtect) * 0.22);
           vec3 exprSharpened = clamp(exprRaw + (exprRaw - exprBlurInner) * 0.22, 0.0, 1.0);
           vec3 exprRefined = mix(exprSmooth, exprSharpened, crispEyeZone * 0.62);
           exprRefined = mix(exprRefined, exprRaw, clamp(lips + browL + browR, 0.0, 1.0));

           vec3 exprGraded = gradePorcelainPeachSkin(exprRefined);
           vec3 exprNaturalTone = exprGraded * vec3(1.000, 0.995, 0.991);
           // Match non-feature skin cleanly toward unifiedSkinTarget so face->jaw->neck has ZERO tint shift!
           exprNaturalTone = mix(exprNaturalTone, unifiedSkinTarget, (1.0 - featureProtect) * 0.34);

           // Unify upper forehead near hairline (v < 0.345, right down to just above brows) 100% seamlessly
           // with lower forehead & cheek complexion so there is ZERO darker hairline/forehead color band!
           float outerForeheadRing = 1.0 - smoothstep(0.24, 0.345, vExpressionUv.y);
           float outerTempleRing = smoothstep(0.22, 0.29, abs(vExpressionUv.x - 0.50));
           float outerJawRing = smoothstep(0.665, 0.735, vExpressionUv.y);
           float outerPerimeterMask = clamp(max(outerForeheadRing, max(outerTempleRing, outerJawRing)), 0.0, 1.0) * (1.0 - featureProtect);
           exprNaturalTone = mix(exprNaturalTone, unifiedSkinTarget, outerPerimeterMask * 0.995);

           float eyeZone = clamp(eyeL + eyeR, 0.0, 1.0);
           float browZone = clamp(browL + browR, 0.0, 1.0);
           vec3 exprFinal = mix(exprNaturalTone, mix(exprRefined, exprNaturalTone, 0.02), eyeZone);
           exprFinal = mix(exprFinal, exprRefined, lips);
           exprFinal = mix(exprFinal, mix(exprRefined, exprNaturalTone, 0.02), browZone * (1.0 - max(eyeZone, lips)));

           // Crisp natural corneal catchlight when eyes are open
           vec2 catchCenterR = vec2(0.4040, 0.4240) + uGaze * 0.65;
           vec2 catchCenterL = vec2(0.5892, 0.4240) + uGaze * 0.65;
           float catchDot = (
             exp(-pow(length((exprUv - catchCenterR) / vec2(0.0032, 0.0025)), 2.0)) +
             exp(-pow(length((exprUv - catchCenterL) / vec2(0.0032, 0.0025)), 2.0))
           ) * eyeballAperture * 0.24;
           exprFinal = clamp(exprFinal + vec3(catchDot), 0.0, 1.0);

           // Soft subtle rosy-peach cheek glow matching original portrait
           float smileAmt = clamp(uSmile, 0.0, 1.0);
           float cheekBlushL = exp(-pow(length((exprUv - vec2(0.356, 0.506)) / vec2(0.074, 0.052)), 2.0));
           float cheekBlushR = exp(-pow(length((exprUv - vec2(0.644, 0.506)) / vec2(0.074, 0.052)), 2.0));
           float blushMask = clamp(cheekBlushL + cheekBlushR, 0.0, 1.0);
           float blushAmt = 0.06 + 0.20 * smileAmt;
           exprFinal = mix(exprFinal, exprFinal * vec3(1.015, 0.962, 0.956), blushMask * blushAmt);

           // Soft natural matte-satin coral-rose lip tint highlight
           float lipGloss = exp(-pow(length((exprUv - vec2(0.500, 0.640)) / vec2(0.036, 0.010)), 2.0)) * lips;
           exprFinal = clamp(exprFinal + vec3(0.032, 0.022, 0.020) * lipGloss, 0.0, 1.0);

           // 3D recessed oral cleft shading & upper pearl-ivory teeth hint ONLY when 3D jaw/mouth opens
           float openAmt = clamp(uMouthOpen, 0.0, 1.0);
           if (openAmt > 0.008) {
             float mouthSpanX = (exprUv.x - 0.5000) / 0.068;
             float cornerTaper = max(0.0, 1.0 - mouthSpanX * mouthSpanX);
             float cleftHalfH = (0.0012 + 0.0068 * openAmt) * pow(cornerTaper, 0.75);
             float dyCleft = exprUv.y - 0.6295;
             float cavityMask = (1.0 - smoothstep(cleftHalfH * 0.62, cleftHalfH + 0.0018, abs(dyCleft))) *
                                smoothstep(0.02, 0.14, openAmt) *
                                step(abs(mouthSpanX), 1.02);
             if (cavityMask > 0.001) {
               vec3 cavityCol = vec3(0.115, 0.030, 0.036);
               float teethBand = smoothstep(-cleftHalfH, -cleftHalfH * 0.25, dyCleft) *
                                 (1.0 - smoothstep(-cleftHalfH * 0.35, cleftHalfH * 0.15, dyCleft)) *
                                 smoothstep(0.18, 0.42, openAmt) *
                                 smoothstep(0.18, 0.48, cornerTaper);
               vec3 innerMouthCol = mix(cavityCol, vec3(0.76, 0.71, 0.68), teethBand * 0.82);
               exprFinal = mix(exprFinal, innerMouthCol, cavityMask * 0.94);
             }
           }

           diffuseColor.rgb = mix(diffuseColor.rgb, exprFinal, cleanFaceMask * 0.985);
         }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         // Soft hemisphere wrap-fill right under the jaw/chin seam (yBindRef <= 1.358) so downward-facing
         // sub-jaw normals never create a dark cutoff line against the brighter vertical neck below!
         float subJawSeam = (1.0 - smoothstep(1.335, 1.366, vCharBindPos.y + 0.010));
         float jawWrapBoost = 1.0 + subJawSeam * 0.38;
         totalEmissiveRadiance = diffuseColor.rgb * emissive * jawWrapBoost;`
      );
  };

  mat.customProgramCacheKey = () => 'aeon-studio-face-v41-seamless-neck';
  mat.needsUpdate = true;
}

/**
 * Configures Kjjm's `Mat_Body_Kjjm` (`Mesh_Body`) to run the EXACT same `uTexCurrent`
 * porcelain-peach skin color sampler, subsurface Fresnel warmth (`sssWrap`), BRDF roughness/specular,
 * and diffuse-multiplied emissive (`totalEmissiveRadiance = diffuseColor.rgb * emissive`)
 * as `configureRefinedFaceMaterial`, guaranteeing ZERO tonal or luminance mismatch between Head and Body!
 */
export function configureRefinedBodySkinMaterial(
  mat: THREE.MeshStandardMaterial,
  mesh: THREE.Mesh,
  faceUniformsRef: React.MutableRefObject<FaceBlendShaderUniforms>
): void {
  if (mat.userData.__aeonBodySkinRefined) return;
  mat.userData.__aeonBodySkinRefined = true;

  mesh.receiveShadow = false;
  mat.color.set('#ffffff');
  mat.roughness = 0.50;
  mat.metalness = 0.0;
  mat.envMapIntensity = 0.24;
  const physMat = mat as THREE.MeshPhysicalMaterial;
  if ('clearcoat' in physMat) {
    physMat.clearcoat = 0.10;
    physMat.clearcoatRoughness = 0.46;
  }
  if ('specularIntensity' in physMat) {
    physMat.specularIntensity = 0.36;
  }
  // 100% SOLID OPAQUE SKIN/HEAD/BODY: casts & receives real shadows so overhead light NEVER shines through head onto chest!
  mat.transparent = false;
  mat.opacity = 1.0;
  mat.depthWrite = true;
  mat.emissive.set('#fff3ec');
  mat.emissiveMap = null;
  mat.emissiveIntensity = 0.14;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTexCurrent = faceUniformsRef.current.uTexCurrent;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vBodyBindPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vBodyBindPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vBodyBindPos;
         uniform sampler2D uTexCurrent;
         vec3 gradeBodyPorcelainPeachSkin(vec3 col) {
           float luma = dot(col, vec3(0.299, 0.587, 0.114));
           float skinRange = smoothstep(0.09, 0.28, luma);
           vec3 balanced = pow(max(col, vec3(0.0001)), vec3(0.985, 0.990, 0.994));
           balanced *= vec3(1.002, 0.996, 0.992);
           return clamp(mix(col, balanced, skinRange), 0.0, 1.0);
         }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec3 actualFaceSkin = (
           texture2D(uTexCurrent, vec2(0.35, 0.56)).rgb +
           texture2D(uTexCurrent, vec2(0.65, 0.56)).rgb +
           texture2D(uTexCurrent, vec2(0.50, 0.72)).rgb +
           texture2D(uTexCurrent, vec2(0.42, 0.66)).rgb +
           texture2D(uTexCurrent, vec2(0.58, 0.66)).rgb
         ) * 0.20;
         vec3 unifiedSkinTarget = gradeBodyPorcelainPeachSkin(actualFaceSkin);
         vec3 skinViewDir = normalize(vViewPosition);
         float skinNdotV = clamp(dot(normalize(vNormal), skinViewDir), 0.0, 1.0);
         float sssWrap = pow(1.0 - skinNdotV, 2.2) * 0.042;
         // Subtle feathered natural chin-contact softness right at top of neck (y ∈ [1.318, 1.365])
         // so the neck blends seamlessly into the jawline with zero sharp color step!
         float topNeckFade = smoothstep(1.318, 1.362, vBodyBindPos.y);
         vec3 neckSeamTint = mix(vec3(1.0), vec3(0.955, 0.945, 0.938), topNeckFade);
         diffuseColor.rgb = clamp((unifiedSkinTarget + vec3(1.0, 0.80, 0.72) * sssWrap) * neckSeamTint, 0.0, 1.0);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance = diffuseColor.rgb * emissive;`
      );
  };

  mat.customProgramCacheKey = () => 'aeon-studio-body-skin-v41-seamless-neck';
  mat.needsUpdate = true;
}

export interface HuongSkinSyncUniform {
  value: THREE.Texture | null;
}

/**
 * Configures Hương's `Mat_Face_Huong` (`Mesh_Face_Huong`) so her lower jaw, sub-chin & overall
 * complexion blend seamlessly 1:1 into `uHuongBodySkinMap` (`HuongBodySkinTex`) with identical
 * BRDF roughness, subsurface warmth (`sssWrap`), and diffuse-multiplied emissive radiance!
 */
export function configureRefinedHuongFaceMaterial(
  mat: THREE.MeshStandardMaterial,
  mesh: THREE.Mesh,
  bodySkinMapUniform: HuongSkinSyncUniform
): void {
  if (mat.userData.__aeonHuongFaceRefined) return;
  mat.userData.__aeonHuongFaceRefined = true;

  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mat.transparent = false;
  mat.opacity = 1.0;
  mat.depthWrite = true;
  mat.color.setRGB(1, 1, 1);
  mat.metalness = 0.0;
  mat.roughness = mat.roughnessMap ? 1.0 : 0.55;
  mat.envMapIntensity = 0.24;
  const physMat = mat as THREE.MeshPhysicalMaterial;
  if ('specularIntensity' in physMat) {
    physMat.specularIntensity = 0.48;
  }
  if (mat.normalScale) {
    mat.normalScale.set(0.14, 0.14);
  }
  mat.emissive.set('#fff6f0');
  mat.emissiveMap = null;
  mat.emissiveIntensity = 0.14;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHuongBodySkinMap = bodySkinMapUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vHuongBindPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vHuongBindPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vHuongBindPos;
         uniform sampler2D uHuongBodySkinMap;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec3 targetBodySkin = texture2D(uHuongBodySkinMap, vec2(0.5, 0.5)).rgb;
         float pixLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
         // Protect dark eyes/lashes/brows & rosy coral lips while unifying pure skin pixels
         float isPureFaceSkin = smoothstep(0.20, 0.42, pixLuma) *
                                (1.0 - smoothstep(0.20, 0.34, diffuseColor.r - diffuseColor.b));
         // Below y = 1.378m (strictly below lips y >= 1.388m), transition jaw & sub-chin 100% into neck skin
         // and match cheek/chin skin closely so face & body complexion are seamless!
         float jawSeamLock = 1.0 - smoothstep(1.340, 1.378, vHuongBindPos.y);
         float skinBlend = clamp(max(jawSeamLock, isPureFaceSkin * 0.52), 0.0, 1.0);
         diffuseColor.rgb = mix(diffuseColor.rgb, targetBodySkin, skinBlend);

         vec3 hViewDir = normalize(vViewPosition);
         float hNdotV = clamp(dot(normalize(vNormal), hViewDir), 0.0, 1.0);
         float hSss = pow(1.0 - hNdotV, 2.2) * max(isPureFaceSkin, jawSeamLock) * 0.032;
         diffuseColor.rgb = clamp(diffuseColor.rgb + vec3(1.0, 0.80, 0.72) * hSss, 0.0, 1.0);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance = diffuseColor.rgb * emissive;`
      );
  };

  mat.customProgramCacheKey = () => 'aeon-huong-face-skin-v41-chin-cheek';
  mat.needsUpdate = true;
}

/**
 * Configures Hương's `Warm peach` (`Mesh_Body_Huong`) to run the EXACT same BRDF roughness (0.55),
 * specularIntensity (0.48), subsurface warmth (`sssWrap`), and diffuse-multiplied emissive radiance
 * as `configureRefinedHuongFaceMaterial`, guaranteeing ZERO neck-vs-face tonal difference!
 */
export function configureRefinedHuongBodySkinMaterial(
  mat: THREE.MeshStandardMaterial,
  mesh: THREE.Mesh,
  bodySkinMapUniform?: HuongSkinSyncUniform
): void {
  if (mat.userData.__aeonHuongBodyRefined) return;
  mat.userData.__aeonHuongBodyRefined = true;

  mesh.receiveShadow = false;
  mat.metalness = 0.0;
  mat.roughness = 0.55;
  mat.envMapIntensity = 0.24;
  const physMat = mat as THREE.MeshPhysicalMaterial;
  if ('specularIntensity' in physMat) {
    physMat.specularIntensity = 0.48;
  }
  if (mat.map) {
    mat.color.setRGB(1, 1, 1);
    if (bodySkinMapUniform) {
      bodySkinMapUniform.value = mat.map;
    }
  }
  mat.emissive.set('#fff6f0');
  mat.emissiveMap = null;
  mat.emissiveIntensity = 0.14;

  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec3 hbViewDir = normalize(vViewPosition);
         float hbNdotV = clamp(dot(normalize(vNormal), hbViewDir), 0.0, 1.0);
         float hbSss = pow(1.0 - hbNdotV, 2.2) * 0.032;
         diffuseColor.rgb = clamp(diffuseColor.rgb + vec3(1.0, 0.80, 0.72) * hbSss, 0.0, 1.0);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance = diffuseColor.rgb * emissive;`
      );
  };

  mat.customProgramCacheKey = () => 'aeon-huong-body-skin-v40-unified';
  mat.needsUpdate = true;
}

/**
 * Configures the pre-baked 1024x1024 wrinkle-free porcelain beauty expression texture
 * cleanly in SRGBColorSpace without painting legacy old-UV eyebrows or lips over the portrait.
 */
export function createRefinedExpressionTexture(
  sourceTexture: THREE.Texture,
  _expressionKey: FacialExpression,
  maxAnisotropy = 8
): THREE.Texture {
  const img = sourceTexture.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || typeof document === 'undefined') {
    sourceTexture.flipY = false;
    sourceTexture.colorSpace = THREE.SRGBColorSpace;
    sourceTexture.anisotropy = maxAnisotropy;
    sourceTexture.needsUpdate = true;
    return sourceTexture;
  }

  const size = 1024;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = size;
  outCanvas.height = size;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return sourceTexture;

  ctx.drawImage(img as CanvasImageSource, 0, 0, size, size);

  const refinedTex = new THREE.CanvasTexture(outCanvas);
  refinedTex.flipY = false;
  refinedTex.colorSpace = THREE.SRGBColorSpace;
  refinedTex.anisotropy = maxAnisotropy;
  refinedTex.needsUpdate = true;
  return refinedTex;
}

/**
 * Procedural 512x512 pebbled cognac-brown leather + luxury diamond/floral monogram
 * jacquard pattern & matching bump texture for the small trapezoid handbag.
 */
export function createBrownLeatherPatternMaps(maxAnisotropy = 8): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (ctx && bCtx) {
    // Rich warm chestnut/cognac brown leather base gradient
    const bgGrad = ctx.createLinearGradient(0, 0, size, size);
    bgGrad.addColorStop(0, '#6a3d22');
    bgGrad.addColorStop(0.5, '#5b331b');
    bgGrad.addColorStop(1, '#4c2915');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Subtle fine pebbled leather grain
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 6500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 1.9;
      const bright = rand() > 0.5;
      ctx.fillStyle = bright ? 'rgba(135, 86, 52, 0.12)' : 'rgba(32, 16, 8, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = bright ? 'rgba(170,170,170,0.22)' : 'rgba(92,92,92,0.22)';
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Classic luxury diagonal diamond-lattice & 4-petal monogram motif in warm caramel-tan
    const step = 64;
    ctx.strokeStyle = 'rgba(182, 131, 84, 0.42)';
    ctx.lineWidth = 1.6;
    bCtx.strokeStyle = 'rgba(205, 205, 205, 0.35)';
    bCtx.lineWidth = 1.6;

    for (let offset = -size; offset <= size * 2; offset += step) {
      ctx.beginPath();
      ctx.moveTo(offset, 0);
      ctx.lineTo(offset + size, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(offset, size);
      ctx.lineTo(offset + size, 0);
      ctx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(offset, 0);
      bCtx.lineTo(offset + size, size);
      bCtx.stroke();
    }

    // Draw small embossed caramel floral medallions & diamond stars at grid intersections
    for (let gy = 0; gy <= size; gy += step) {
      for (let gx = 0; gx <= size; gx += step) {
        // 4-petal rosette at (gx, gy)
        ctx.fillStyle = 'rgba(196, 146, 95, 0.55)';
        bCtx.fillStyle = 'rgba(225, 225, 225, 0.48)';
        for (let p = 0; p < 4; p++) {
          const ang = (p * Math.PI) / 2;
          const px = gx + Math.cos(ang) * 7.5;
          const py = gy + Math.sin(ang) * 7.5;
          ctx.beginPath();
          ctx.ellipse(px, py, 5.2, 2.7, ang, 0, Math.PI * 2);
          ctx.fill();

          bCtx.beginPath();
          bCtx.ellipse(px, py, 5.2, 2.7, ang, 0, Math.PI * 2);
          bCtx.fill();
        }
        ctx.fillStyle = 'rgba(222, 178, 126, 0.62)';
        ctx.beginPath();
        ctx.arc(gx, gy, 2.6, 0, Math.PI * 2);
        ctx.fill();

        // Crisp 4-point star diamond at cell center (gx + step/2, gy + step/2)
        const cx = gx + step * 0.5;
        const cy = gy + step * 0.5;
        ctx.strokeStyle = 'rgba(194, 142, 92, 0.52)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 8);
        ctx.lineTo(cx + 8, cy);
        ctx.lineTo(cx, cy + 8);
        ctx.lineTo(cx - 8, cy);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = 'rgba(216, 168, 114, 0.48)';
        ctx.beginPath();
        ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle dark espresso border shading near edges
    const edgeGrad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.25,
      size * 0.5,
      size * 0.5,
      size * 0.72
    );
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(28, 13, 6, 0.24)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, size, size);
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(3.2, 3.2);
  colorMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.2, 3.2);
  bumpMap.anisotropy = maxAnisotropy;

  return { colorMap, bumpMap };
}

/**
 * Builds a structured small isosceles trapezoid handbag body with beveled leather
 * corners (`ExtrudeGeometry`) centered at X=0, top at Y=0, hanging downward to Y=-height.
 */
export function createTrapezoidBagBodyGeometry(
  bottomWidth = 0.215,
  topWidth = 0.158,
  height = 0.148,
  depth = 0.082
): THREE.BufferGeometry {
  const bw = bottomWidth * 0.5;
  const tw = topWidth * 0.5;
  const r = 0.012; // Soft rounded leather corner radius

  const shape = new THREE.Shape();
  shape.moveTo(-bw + r, -height);
  shape.lineTo(bw - r, -height);
  shape.quadraticCurveTo(bw, -height, bw - 0.003, -height + r);
  shape.lineTo(tw + 0.002, -r);
  shape.quadraticCurveTo(tw, 0, tw - r, 0);
  shape.lineTo(-tw + r, 0);
  shape.quadraticCurveTo(-tw, 0, -tw - 0.002, -r);
  shape.lineTo(-bw + 0.003, -height + r);
  shape.quadraticCurveTo(-bw, -height, -bw + r, -height);

  const extrudeDepth = Math.max(0.02, depth - 0.016);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 12
  });

  // Center extrusion depth symmetrically around Z = 0
  geom.translate(0, 0, -extrudeDepth * 0.5);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a smooth rolled leather arched top handle (`TubeGeometry`) whose horizontal
 * top grip bar sits strictly at Y = 0, Z = 0 (dead-center inside the curled fingers!)
 * and arches smoothly downward to mount onto the bag top at Y = -handleHeight.
 */
export function createRolledHandleGeometry(
  spanHalfX = 0.046,
  handleHeight = 0.082,
  mountZ = 0.022,
  radius = 0.0058
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-spanHalfX, -handleHeight - 0.004, mountZ),
    new THREE.Vector3(-spanHalfX * 0.92, -handleHeight * 0.36, mountZ * 0.62),
    new THREE.Vector3(-spanHalfX * 0.58, -0.002, mountZ * 0.12),
    new THREE.Vector3(-0.016, 0, 0),
    new THREE.Vector3(0.016, 0, 0),
    new THREE.Vector3(spanHalfX * 0.58, -0.002, mountZ * 0.12),
    new THREE.Vector3(spanHalfX * 0.92, -handleHeight * 0.36, mountZ * 0.62),
    new THREE.Vector3(spanHalfX, -handleHeight - 0.004, mountZ)
  ]);
  return new THREE.TubeGeometry(curve, 28, radius, 10, false);
}

/**
 * Builds an anatomically open rolled-leather elbow-crook handle loop (`TubeGeometry`)
 * that arches cleanly OVER and AROUND the outside of the bent forearm cylinder
 * (origin Y=0 sits at the forearm centerline; apex rests gently atop the forearm skin
 * at +apexY while both vertical legs stay wide outside the inner/outer arm flesh
 * with zero clipping, connecting smoothly down to the D-rings on the bag below).
 */
export function createElbowCrookHandleGeometry(
  bagSpanHalfX = 0.045,
  bagDropY = 0.142,
  bagOffsetX = -0.034,
  zPlane = 0.018,
  armClearHalfX = 0.055,
  apexY = 0.060,
  radius = 0.0052
): THREE.BufferGeometry {
  const innerMidX = Math.max(bagOffsetX + bagSpanHalfX + 0.012, armClearHalfX * 0.80);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(bagOffsetX - bagSpanHalfX, -bagDropY - 0.004, zPlane),
    new THREE.Vector3(-armClearHalfX - 0.008, -bagDropY * 0.45, zPlane),
    new THREE.Vector3(-armClearHalfX, 0.006, zPlane),
    new THREE.Vector3(-armClearHalfX * 0.62, apexY * 0.92, zPlane),
    new THREE.Vector3(0.004, apexY, zPlane),
    new THREE.Vector3(armClearHalfX * 0.62, apexY * 0.92, zPlane),
    new THREE.Vector3(armClearHalfX, 0.006, zPlane),
    new THREE.Vector3(innerMidX, -bagDropY * 0.45, zPlane),
    new THREE.Vector3(bagOffsetX + bagSpanHalfX, -bagDropY - 0.004, zPlane)
  ]);
  return new THREE.TubeGeometry(curve, 32, radius, 10, false);
}

/**
 * Builds a gleaming, sculpted 3D beveled metallic "LV" interlocked monogram emblem
 * (`ExtrudeGeometry`) for the center of the brown trapezoid leather handbag.
 */
export function createGoldLVMonogramGeometries(): {
  lGeom: THREE.BufferGeometry;
  vGeom: THREE.BufferGeometry;
} {
  // Classic serifed italic "L" slightly lower-left
  const lShape = new THREE.Shape();
  lShape.moveTo(-0.017, 0.016);
  lShape.lineTo(-0.006, 0.016);
  lShape.lineTo(-0.006, 0.013);
  lShape.lineTo(-0.0092, 0.013);
  lShape.lineTo(-0.0145, -0.012);
  lShape.lineTo(0.0065, -0.012);
  lShape.lineTo(0.0095, -0.0065);
  lShape.lineTo(0.0125, -0.0065);
  lShape.lineTo(0.0098, -0.0165);
  lShape.lineTo(-0.021, -0.0165);
  lShape.lineTo(-0.021, -0.0135);
  lShape.lineTo(-0.0182, -0.0135);
  lShape.lineTo(-0.0128, 0.013);
  lShape.lineTo(-0.017, 0.013);
  lShape.closePath();

  // Classic bold serifed "V" interlocked slightly upper-right over "L"
  const vShape = new THREE.Shape();
  vShape.moveTo(-0.0115, 0.020);
  vShape.lineTo(-0.0005, 0.020);
  vShape.lineTo(-0.0005, 0.017);
  vShape.lineTo(-0.0038, 0.017);
  vShape.lineTo(0.0036, -0.0052);
  vShape.lineTo(0.0122, 0.017);
  vShape.lineTo(0.0088, 0.017);
  vShape.lineTo(0.0088, 0.020);
  vShape.lineTo(0.0205, 0.020);
  vShape.lineTo(0.0205, 0.017);
  vShape.lineTo(0.0170, 0.017);
  vShape.lineTo(0.0046, -0.0132);
  vShape.lineTo(0.0008, -0.0132);
  vShape.lineTo(-0.0090, 0.017);
  vShape.lineTo(-0.0115, 0.017);
  vShape.closePath();

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: 0.0038,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0009,
    bevelSegments: 2
  };

  const lGeom = new THREE.ExtrudeGeometry(lShape, extrudeSettings);
  const vGeom = new THREE.ExtrudeGeometry(vShape, extrudeSettings);
  lGeom.computeVertexNormals();
  vGeom.computeVertexNormals();
  return { lGeom, vGeom };
}

let cachedBlackLotusTopTex: THREE.CanvasTexture | null = null;

/**
 * Generates a uniform deep matte black cotton T-shirt texture (zero blotches)
 * featuring an artisanal purple embroidered Vietnamese lotus blossom ("hoa sen thêu màu tím")
 * centered on the front chest cleanly below the sweetheart neckline.
 */
export function createBlackLotusTopTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  if (cachedBlackLotusTopTex) return cachedBlackLotusTopTex;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // 1. Uniform deep matte black cotton fabric base (matches Mesh_Top_Default_Collar 100%)
    ctx.fillStyle = '#14151a';
    ctx.fillRect(0, 0, size, size);

    // Ultra-fine subtle cotton knit micro-grain (kept extremely uniform — zero patchy blotches!)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.012)';
    for (let y = 0; y < size; y += 4) {
      ctx.fillRect(0, y, size, 1);
    }

    // 2. Center chest UV coordinate: U = 0.500, V = 0.420 (right below sweetheart collar dip)
    //    Compensate 3D UV aspect ratio (dV/dU ≈ 1.82 on front chest) so lotus renders 1:1 naturally!
    ctx.save();
    ctx.translate(size * 0.5, size * 0.422);
    ctx.scale(1.0, 1.82);

    const drawEmbroideredPetal = (
      angleRad: number,
      length: number,
      width: number,
      baseOffsetY: number,
      colBase: string,
      colMid: string,
      colTip: string,
      rimCol: string
    ) => {
      ctx.save();
      ctx.translate(0, baseOffsetY);
      ctx.rotate(angleRad);

      // Build pointed lotus petal path (pointing upward along -Y)
      const tracePetal = () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-width, -length * 0.28, -width * 0.85, -length * 0.78, 0, -length);
        ctx.bezierCurveTo(width * 0.85, -length * 0.78, width, -length * 0.28, 0, 0);
        ctx.closePath();
      };

      // Rich silk gradient fill
      const grad = ctx.createLinearGradient(0, 0, 0, -length);
      grad.addColorStop(0.0, colBase);
      grad.addColorStop(0.55, colMid);
      grad.addColorStop(1.0, colTip);
      tracePetal();
      ctx.fillStyle = grad;
      ctx.fill();

      // Fine directional satin-stitch embroidery thread lines clipped inside petal
      ctx.save();
      tracePetal();
      ctx.clip();
      const stitches = 18;
      for (let s = -stitches; s <= stitches; s++) {
        const f = s / stitches;
        ctx.beginPath();
        ctx.moveTo(f * width * 0.22, 0);
        ctx.quadraticCurveTo(f * width * 0.92, -length * 0.48, f * width * 0.14, -length * 0.98);
        ctx.strokeStyle =
          s % 2 === 0 ? 'rgba(244, 218, 255, 0.24)' : 'rgba(54, 16, 92, 0.26)';
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
      // Central embroidered petal vein
      ctx.beginPath();
      ctx.moveTo(0, -length * 0.04);
      ctx.lineTo(0, -length * 0.92);
      ctx.strokeStyle = 'rgba(246, 224, 255, 0.34)';
      ctx.lineWidth = 1.05;
      ctx.stroke();
      ctx.restore();

      // Delicate satin-stitch embroidered border outline
      tracePetal();
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      ctx.restore();
    };

    // Subtle embroidered dark-amethyst curved lotus stem & stylized leaves cradling the blossom
    ctx.save();
    ctx.strokeStyle = '#6f429e';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(2, 18, -3, 27);
    ctx.stroke();

    // Twin delicate embroidered lotus leaves flanking the stem
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.beginPath();
      ctx.moveTo(2, 10);
      ctx.bezierCurveTo(18, 12, 34, 6, 39, -2);
      ctx.bezierCurveTo(28, 1, 14, 4, 2, 10);
      ctx.closePath();
      const lGrad = ctx.createLinearGradient(2, 10, 39, -2);
      lGrad.addColorStop(0, '#3e1e63');
      lGrad.addColorStop(1, '#7e4eb3');
      ctx.fillStyle = lGrad;
      ctx.fill();
      ctx.strokeStyle = '#b487e3';
      ctx.lineWidth = 0.95;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Tier 1 (Outer wide blooming petals — deep royal plum to violet)
    drawEmbroideredPetal(-1.05, 36, 11.5, 6, '#3d1566', '#6d2eb0', '#b57af2', '#cfa4fa');
    drawEmbroideredPetal(1.05, 36, 11.5, 6, '#3d1566', '#6d2eb0', '#b57af2', '#cfa4fa');
    drawEmbroideredPetal(-0.66, 42, 13.0, 5, '#4c1a80', '#833bc9', '#c792fa', '#e2c2ff');
    drawEmbroideredPetal(0.66, 42, 13.0, 5, '#4c1a80', '#833bc9', '#c792fa', '#e2c2ff');

    // Tier 2 (Mid-bloom lush cupped petals — vibrant orchid purple to lilac)
    drawEmbroideredPetal(-0.34, 46, 13.5, 4, '#5a2096', '#9a4ee3', '#dbb4ff', '#eed6ff');
    drawEmbroideredPetal(0.34, 46, 13.5, 4, '#5a2096', '#9a4ee3', '#dbb4ff', '#eed6ff');

    // Tier 3 (Central focal upright lotus petal — luminous lavender silk apex)
    drawEmbroideredPetal(0.0, 50, 14.5, 4, '#6727ab', '#ab5ff2', '#edd4ff', '#f7e8ff');

    // Subtle embroidered golden-lilac lotus heart & delicate radiating stamens at core base
    ctx.save();
    for (let k = -4; k <= 4; k++) {
      const a = k * 0.17;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(Math.sin(a) * 14, 4 - Math.cos(a) * 15);
      ctx.strokeStyle = 'rgba(244, 212, 138, 0.72)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(Math.sin(a) * 14.5, 4 - Math.cos(a) * 15.5, 1.25, 0, Math.PI * 2);
      ctx.fillStyle = '#f8e2a4';
      ctx.fill();
    }
    ctx.restore();

    // Small front-center cradling base petals to complete 3D lotus depth
    drawEmbroideredPetal(-0.48, 22, 9.0, 8, '#441673', '#7d34c2', '#be85f5', '#dab7fc');
    drawEmbroideredPetal(0.48, 22, 9.0, 8, '#441673', '#7d34c2', '#be85f5', '#dab7fc');
    drawEmbroideredPetal(0.0, 24, 10.0, 9, '#521c8a', '#9145db', '#d2a2ff', '#ebd1ff');

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  cachedBlackLotusTopTex = tex;
  return tex;
}

export type ExpressionTextureMap = Record<FacialExpression, THREE.Texture>;

/**
 * Tailors 3D try-on wardrobe meshes (`character-wardrobe.glb`) to match the sculpted
 * `FullBody2.glb` anatomical skeleton & flesh silhouette:
 *  - Tapers overly wide/ballooning skirts (`Mesh_Skirt_MidiWrap`, `Mesh_Skirt_Pleated`)
 *    and boxy oversize tops (`Mesh_Top_Oversize`) into chic, realistic proportions.
 *  - Enforces a smooth minimum anatomical clearance outside the sculpted bust, waist,
 *    hips, glutes, and black underwear so ZERO skin or underwear ever tears/clips through!
 */
export function tailorWardrobeMeshToBody(mesh: THREE.Mesh): void {
  const geom = mesh.geometry;
  if (!geom || geom.userData.__aeonWardrobeTailored) return;
  geom.userData.__aeonWardrobeTailored = true;

  const posAttr = geom.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return;

  const name = mesh.name || '';
  const isMidiSkirt = name === 'Mesh_Skirt_MidiWrap';
  const isPleatedSkirt = name === 'Mesh_Skirt_Pleated';
  const isOversizeTop = name === 'Mesh_Top_Oversize';
  const isFittedTop = name === 'Mesh_Top' || name.startsWith('Mesh_Top.');
  const isLongPants = name === 'Mesh_LongPants';

  if (!isMidiSkirt && !isPleatedSkirt && !isOversizeTop && !isFittedTop && !isLongPants) {
    return;
  }

  const count = posAttr.count;
  const zAxis = 0.008;

  // Approximate outer envelope of refined FullBody2 + black underwear for guaranteed clearance
  const getBodyClearanceEnvelope = (y: number, cosT: number, sinT: number) => {
    let rx = 0.140;
    let zF = 0.095;
    let zB = -0.092;

    if (y < 0.78) {
      const t = smoothstep(0.69, 0.78, y);
      rx = THREE.MathUtils.lerp(0.146, 0.142, t);
      zF = THREE.MathUtils.lerp(0.112, 0.102, t);
      zB = THREE.MathUtils.lerp(-0.062, -0.082, t);
    } else if (y < 0.87) {
      const t = smoothstep(0.78, 0.87, y);
      rx = THREE.MathUtils.lerp(0.142, 0.138, t);
      zF = THREE.MathUtils.lerp(0.102, 0.095, t);
      zB = THREE.MathUtils.lerp(-0.082, -0.096, t);
    } else if (y < 1.03) {
      const t = smoothstep(0.87, 1.03, y);
      rx = THREE.MathUtils.lerp(0.138, 0.110, t);
      zF = THREE.MathUtils.lerp(0.095, 0.086, t);
      zB = THREE.MathUtils.lerp(-0.096, -0.070, t);
    } else if (y < 1.195) {
      const t = smoothstep(1.03, 1.195, y);
      rx = THREE.MathUtils.lerp(0.113, 0.150, t);
      zF = THREE.MathUtils.lerp(0.088, 0.135, t); // includes anatomical bust + black bra
      zB = THREE.MathUtils.lerp(-0.074, -0.095, t);
    } else {
      rx = 0.152;
      zF = 0.104;
      zB = -0.092;
    }

    const zMid = 0.5 * (zF + zB);
    const rz = 0.5 * (zF - zB);
    // Outward clearance margin (+9mm for skirts/tops, +7.5mm for tight pants)
    const pad = isLongPants ? 0.0075 : 0.0095;
    return {
      minX: (rx + pad) * Math.abs(cosT),
      targetZ: zMid + (rz + pad) * sinT
    };
  };

  for (let i = 0; i < count; i++) {
    let x = posAttr.getX(i);
    const y = posAttr.getY(i);
    let z = posAttr.getZ(i);

    if (isMidiSkirt) {
      // Taper wide ballooning midi wrap skirt (originally ±0.223m!) into a sleek tailored A-line
      const hemT = 1 - smoothstep(0.45, 0.96, y); // 0 at waist -> 1 at hem
      const scaleX = THREE.MathUtils.lerp(0.84, 0.81, hemT);
      const scaleZ = THREE.MathUtils.lerp(0.82, 0.78, hemT);
      x *= scaleX;
      z = zAxis + (z - zAxis) * scaleZ;
    } else if (isPleatedSkirt) {
      // Taper puffy pleated skirt into a crisp, fitted high-waist pleated mini skirt
      const hemT = 1 - smoothstep(0.68, 0.96, y);
      const scaleX = THREE.MathUtils.lerp(0.82, 0.86, hemT);
      const scaleZ = THREE.MathUtils.lerp(0.81, 0.85, hemT);
      x *= scaleX;
      z = zAxis + (z - zAxis) * scaleZ;
    } else if (isOversizeTop) {
      // Refine boxy oversize jacket/shirt width so shoulders & hem look chic & relaxed, not overly inflated
      const absX = Math.abs(x);
      const isTorsoCore = 1 - smoothstep(0.17, 0.21, absX);
      const scaleX = THREE.MathUtils.lerp(0.935, 0.895, isTorsoCore);
      const scaleZ = THREE.MathUtils.lerp(0.94, 0.91, isTorsoCore);
      x *= scaleX;
      z = zAxis + (z - zAxis) * scaleZ;
    }

    // Enforce smooth minimum clearance outside sculpted torso/bust/waist/hips/lower-glutes & black underwear
    if (y >= 0.70 && y <= 1.26 && Math.abs(x) < 0.195) {
      const dz = z - zAxis;
      const r = Math.hypot(x, dz);
      if (r > 1e-4) {
        const cosT = x / r;
        const sinT = dz / r;
        const env = getBodyClearanceEnvelope(y, cosT, sinT);
        if (Math.abs(x) < env.minX && Math.abs(cosT) > 0.35) {
          x = Math.sign(x || 1) * env.minX;
        }
        if (sinT > 0.25 && z < env.targetZ) {
          z = env.targetZ;
        } else if (sinT < -0.25 && z > env.targetZ) {
          z = env.targetZ;
        }
      }
    }

    posAttr.setXYZ(i, x, y, z);
  }

  posAttr.needsUpdate = true;
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
}

/**
 * Shared anatomical body-contour refinement applied in lockstep across the character's
 * flesh meshes (`Mesh_Body`, `Mesh_Body_AnatomicalCore`), permanent underwear underlay
 * (`Mesh_Underwear_Briefs`, `Mesh_Underwear_Bra`), and fitted lower garments (`Mesh_LongPants`,
 * `Mesh_Bottom*`) on top of the pre-baked studio GLBs:
 *  1. Gently slims the waist (`y = 0.89..1.14`) and upper/mid lateral hips (`y = 0.81..0.96`)
 *     of the flesh body & underwear so tight/fitted outfits never suffer flesh poke-through.
 *  2. Adds fuller, rounder flesh volume to the lower/bottom buttocks (`y = 0.715..0.870`,
 *     peaking around `y = 0.775..0.825`) with smooth bilateral cheek rounding.
 *  3. Thickens the upper thighs near & adjoining the buttocks (`y = 0.70..0.78`) and tapers
 *     thigh circumference smoothly & monotonically down to `0%` at the knees (`y = 0.455`),
 *     followed by localized volume-preserving Taubin smoothing across the glute-thigh join.
 */
export function refineCharacterBodyContour(mesh: THREE.Mesh): void {
  const geom = mesh.geometry;
  if (!geom || geom.userData.__aeonBodyContourV2) return;
  geom.userData.__aeonBodyContourV2 = true;

  const posAttr = geom.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return;

  const name = mesh.name || '';
  const isFleshBody = name === 'Mesh_Body';
  const isAnatomicalCore = name === 'Mesh_Body_AnatomicalCore';
  const isBriefs = name === 'Mesh_Underwear_Briefs';
  const isBra = name === 'Mesh_Underwear_Bra';
  const isFleshOrUnderwear = isFleshBody || isAnatomicalCore || isBriefs || isBra;
  const isLongPants = name === 'Mesh_LongPants';
  const isDefaultBottom =
    name === 'Mesh_Bottom' ||
    name.startsWith('Mesh_Bottom_Default') ||
    name.startsWith('Rear_pocket_binding');

  if (!isFleshOrUnderwear && !isLongPants && !isDefaultBottom) {
    return;
  }

  // Exclude arm/hand/finger vertices on skinned body meshes so arms hanging beside hips stay untouched
  let armBoneSet: Set<number> | null = null;
  const skinIndexAttr = geom.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWeightAttr = geom.attributes.skinWeight as THREE.BufferAttribute | undefined;
  const skinnedMesh = mesh as THREE.SkinnedMesh;
  if (
    isFleshBody &&
    skinnedMesh.isSkinnedMesh &&
    skinnedMesh.skeleton &&
    skinIndexAttr &&
    skinWeightAttr
  ) {
    armBoneSet = new Set<number>();
    skinnedMesh.skeleton.bones.forEach((b, idx) => {
      if (/upperarm|lowerarm|hand|thumb|index|middle|ring|pinky/i.test(b.name)) {
        armBoneSet!.add(idx);
      }
    });
  }

  const count = posAttr.count;
  const zAxis = 0.010;
  const smoothMask = new Float32Array(count);
  let modified = false;

  // Continuous shared leg centerline fitted to studio character thighs (symmetric across x=0)
  const getThighCenterAbsX = (y: number) =>
    THREE.MathUtils.lerp(0.090, 0.0785, smoothstep(0.54, 0.78, y));
  const getThighCenterZ = (y: number) =>
    THREE.MathUtils.lerp(0.030, 0.035, smoothstep(0.46, 0.70, y)) -
    0.0075 * smoothstep(0.71, 0.79, y);

  for (let i = 0; i < count; i++) {
    let x = posAttr.getX(i);
    let y = posAttr.getY(i);
    let z = posAttr.getZ(i);

    if (y < 0.44 || y > 1.18) continue;

    let bodyFactor = 1;
    if (armBoneSet && skinIndexAttr && skinWeightAttr) {
      let armW = 0;
      for (let k = 0; k < 4; k++) {
        if (armBoneSet.has(skinIndexAttr.getComponent(i, k))) {
          armW += skinWeightAttr.getComponent(i, k);
        }
      }
      bodyFactor = 1 - smoothstep(0.08, 0.55, armW);
      if (bodyFactor <= 1e-4) continue;
    }
    // Extra lateral guard on Mesh_Body above hip level so unskinned/boundary sleeve vertices never shift
    if (isFleshBody && y > 0.74 && Math.abs(x) > 0.195) continue;

    const origX = x;
    const origY = y;
    const origZ = z;
    const origAbsX = Math.abs(x);
    const signX = x >= 0 ? 1 : -1;

    // 1. SLIGHT WAIST & LATERAL HIP SLIMMING ON FLESH & UNDERWEAR (prevents poke-through on tight outfits)
    if (isFleshOrUnderwear && y >= 0.80 && y <= 1.16) {
      // Waist cinch peaking across y = 0.95..1.05, blending smoothly into underbust/ribs up to y = 1.14
      const waistBell =
        smoothstep(0.89, 0.96, y) * (1 - smoothstep(1.045, 1.135, y));
      const ribBlend =
        smoothstep(1.05, 1.115, y) * (1 - smoothstep(1.125, 1.165, y));
      // Lateral upper/mid-hip slimming peaking at waistband (y = 0.90..0.94) & tapering cleanly to 0 at y = 0.81
      const hipBell =
        smoothstep(0.805, 0.875, y) * (1 - smoothstep(0.925, 0.995, y));

      const waistCinchX = isBriefs ? 0.082 : 0.068;
      const hipCinchX = isBriefs ? 0.072 : 0.048;
      const ribCinchX = isBra || isAnatomicalCore ? 0.042 : 0.0;

      const totalSlimX = Math.min(
        0.105,
        (waistCinchX * waistBell + hipCinchX * hipBell + ribCinchX * ribBlend) * bodyFactor
      );
      if (totalSlimX > 1e-5) {
        x *= 1 - totalSlimX;
      }

      // Subtle Z tuck at waist & anterior lower belly only (never flattens posterior buttocks!)
      const waistZWeight = waistBell * (1 - 0.55 * smoothstep(-0.02, -0.065, z));
      const frontPelvisTuck =
        smoothstep(0.84, 0.92, y) *
        (1 - smoothstep(0.98, 1.07, y)) *
        smoothstep(0.02, 0.075, z);
      const totalSlimZ = (0.042 * waistZWeight + 0.038 * frontPelvisTuck) * bodyFactor;
      if (totalSlimZ > 1e-5) {
        z = zAxis + (z - zAxis) * (1 - totalSlimZ);
      }
    }

    // 2. SLIM & BALANCE BUTTOCKS CONTOUR FOR CLEAN OUTFIT TRY-ON ("Mông cho nhỏ bớt")
    if (y >= 0.71 && y <= 0.90) {
      const yBottomGlute =
        smoothstep(0.712, 0.778, y) * (1 - smoothstep(0.835, 0.895, y));
      const rearMask = smoothstep(0.010, -0.036, origZ);
      const gluteW = yBottomGlute * rearMask * bodyFactor;

      if (gluteW > 1e-5) {
        const cheekLobe =
          0.78 +
          0.22 *
            smoothstep(0.008, 0.048, origAbsX) *
            (1 - 0.45 * smoothstep(0.110, 0.158, origAbsX));

        // Rounded, lifted posterior glutes ("căng tròn phía sau")
        const zAmp = isLongPants
          ? -0.0095
          : isDefaultBottom
            ? -0.0065
            : -0.0090;
        z += zAmp * gluteW * cheekLobe;

        // Slight inward hip/outer-glute taper for slender, balanced proportions
        if (origAbsX > 0.05) {
          const outerTaper =
            gluteW *
            smoothstep(0.050, 0.110, origAbsX) *
            smoothstep(-0.015, -0.052, origZ);
          x -= signX * (isLongPants ? 0.0032 : 0.0038) * outerTaper;
        }
      }
    }

    // 3. BALANCED UPPER THIGHS ADJOINING SLIMMER BUTTOCKS, TAPERING MONOTONICALLY DOWN TO KNEES
    if (
      (isFleshBody || isAnatomicalCore || isLongPants) &&
      y >= 0.455 &&
      y <= 0.815 &&
      origAbsX > 0.003
    ) {
      const u = THREE.MathUtils.clamp((y - 0.455) / (0.755 - 0.455), 0, 1);
      // Strictly monotonic ramp: 0 at knee (y=0.455) -> 1.0 at upper-thigh / glute junction (y=0.755)
      const upRamp = smoothstep(0.0, 1.0, u) * (0.42 + 0.58 * u);
      // Hand off cleanly into the lower-buttock sculpt above y=0.74 so they never double-stack
      const topFade = 1 - smoothstep(0.738, 0.808, y);
      const thighW = upRamp * topFade * bodyFactor;

      if (thighW > 1e-5) {
        const cx = signX * getThighCenterAbsX(y);
        const cz = getThighCenterZ(y);
        const dx = x - cx;
        const dz = z - cz;
        const garmentEase = isLongPants ? 0.012 : 0.0;

        const isPosterior = dz < 0;
        const zExpand = (isPosterior ? 0.068 : 0.095) + garmentEase;
        z += dz * zExpand * thighW;

        // Lateral outer thigh (+4.8%) removes the flat upper-thigh indent without creating saddlebags;
        // medial inner thigh (+14%) fills the inner upper thigh with a strict midline clearance guard
        const isOuter = signX * dx >= 0;
        const xExpand = (isOuter ? 0.048 : 0.14) + garmentEase * (isOuter ? 0.85 : 0.65);
        let nextX = x + dx * xExpand * thighW;

        if (!isOuter) {
          const minAbsX = isLongPants
            ? Math.max(0.0022, origAbsX * 0.55)
            : Math.max(0.0045, origAbsX * 0.60);
          if (Math.abs(nextX) < minAbsX) {
            nextX = signX * minAbsX;
          }
        }
        x = nextX;
      }
    }

    if (
      Math.abs(x - origX) > 1e-6 ||
      Math.abs(y - origY) > 1e-6 ||
      Math.abs(z - origZ) > 1e-6
    ) {
      posAttr.setXYZ(i, x, y, z);
      modified = true;
      // Mark glute-to-thigh transition vertices for gentle Taubin smoothing
      if (y >= 0.47 && y <= 0.86 && !isDefaultBottom) {
        smoothMask[i] =
          smoothstep(0.47, 0.54, y) * (1 - smoothstep(0.81, 0.87, y)) * bodyFactor;
      }
    }
  }

  if (!modified) return;

  // Localized volume-preserving Taubin smoothing across the glute-to-thigh join for a seamless organic surface
  const indexAttr = geom.index;
  if (indexAttr && (isFleshBody || isAnatomicalCore || isLongPants)) {
    const smoothVerts: number[] = [];
    for (let i = 0; i < count; i++) {
      if (smoothMask[i] > 0.02) smoothVerts.push(i);
    }

    if (smoothVerts.length > 0) {
      const inRegion = new Uint8Array(count);
      for (let k = 0; k < smoothVerts.length; k++) inRegion[smoothVerts[k]] = 1;

      const spatialGroups = new Map<string, number[]>();
      const vertToCanonical = new Int32Array(count).fill(-1);
      const canonicalVerts: number[] = [];

      for (let k = 0; k < smoothVerts.length; k++) {
        const vi = smoothVerts[k];
        const key = `${Math.round(posAttr.getX(vi) * 2000)}_${Math.round(posAttr.getY(vi) * 2000)}_${Math.round(posAttr.getZ(vi) * 2000)}`;
        let grp = spatialGroups.get(key);
        if (!grp) {
          grp = [vi];
          spatialGroups.set(key, grp);
          canonicalVerts.push(vi);
        } else {
          grp.push(vi);
        }
        vertToCanonical[vi] = grp[0];
      }

      const neighbors = new Map<number, Set<number>>();
      for (let t = 0; t < indexAttr.count; t += 3) {
        const a = indexAttr.getX(t);
        const b = indexAttr.getX(t + 1);
        const c = indexAttr.getX(t + 2);
        if (!inRegion[a] || !inRegion[b] || !inRegion[c]) continue;
        const ca = vertToCanonical[a];
        const cb = vertToCanonical[b];
        const cc = vertToCanonical[c];
        if (ca < 0 || cb < 0 || cc < 0) continue;

        const addPair = (u: number, v: number) => {
          if (u === v) return;
          let su = neighbors.get(u);
          if (!su) {
            su = new Set<number>();
            neighbors.set(u, su);
          }
          su.add(v);
        };
        addPair(ca, cb);
        addPair(cb, ca);
        addPair(cb, cc);
        addPair(cc, cb);
        addPair(cc, ca);
        addPair(ca, cc);
      }

      const canonicalGroups = new Map<number, number[]>();
      spatialGroups.forEach((grp) => canonicalGroups.set(grp[0], grp));

      const applyLaplacianStep = (factor: number) => {
        const nextPos = new Map<number, [number, number, number]>();
        for (let k = 0; k < canonicalVerts.length; k++) {
          const cv = canonicalVerts[k];
          const nb = neighbors.get(cv);
          if (!nb || nb.size < 3) continue;
          const w = smoothMask[cv];
          if (w <= 0.02) continue;

          let ax = 0;
          let ay = 0;
          let az = 0;
          nb.forEach((nv) => {
            ax += posAttr.getX(nv);
            ay += posAttr.getY(nv);
            az += posAttr.getZ(nv);
          });
          const invN = 1 / nb.size;
          const cx = posAttr.getX(cv);
          const cy = posAttr.getY(cv);
          const cz = posAttr.getZ(cv);
          const alpha = factor * w;
          nextPos.set(cv, [
            cx + (ax * invN - cx) * alpha,
            cy + (ay * invN - cy) * alpha,
            cz + (az * invN - cz) * alpha
          ]);
        }
        nextPos.forEach(([nx, ny, nz], cv) => {
          const grp = canonicalGroups.get(cv);
          if (!grp) return;
          for (let j = 0; j < grp.length; j++) {
            posAttr.setXYZ(grp[j], nx, ny, nz);
          }
        });
      };

      // 2 gentle Taubin passes (shrink + inflate) preserve volume while polishing glute-thigh seams
      for (let iter = 0; iter < 2; iter++) {
        applyLaplacianStep(0.32);
        applyLaplacianStep(-0.33);
      }
    }
  }

  posAttr.needsUpdate = true;
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
}


