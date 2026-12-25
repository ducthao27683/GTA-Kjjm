import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ColliderBox, Interactable } from './types';
import { AnimatedElement } from './architecture';
import { VillaAudio } from './audio';
import { MaterialLibrary } from './textures';
import type { FurnitureCallbacks } from './furniture';
import { addHandleHitProxy } from './interactiveSystems';

function rBox(w: number, h: number, d: number, r = 0.02, segs = 3): RoundedBoxGeometry {
  const safeR = Math.min(r, Math.min(w, h, d) * 0.45);
  return new RoundedBoxGeometry(w, h, d, segs, safeR);
}

export interface ApartmentMirrorHandle {
  id: string;
  group: THREE.Group;
  reflector: Reflector;
  fallbackMesh: THREE.Mesh;
  /** Extra facial fill boost when dedicated LED ring is turned ON (e.g. Makeup Vanity LED) */
  getLedBoost: () => number;
  dispose: () => void;
}

const activeMirrors: ApartmentMirrorHandle[] = [];
const _mirrorWorldPos = new THREE.Vector3();
const _mirrorWorldQuat = new THREE.Quaternion();
const _mirrorWorldNormal = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);

export function clearApartmentMirrors(): void {
  for (let i = 0; i < activeMirrors.length; i++) {
    activeMirrors[i].dispose();
  }
  activeMirrors.length = 0;
  cachedCarvedDarkWoodMat = null;
  cachedVanityMotifTex = null;
}

/**
 * Proximity-activates only the 1–2 nearest apartment mirrors facing Kjjm so her 3D reflection
 * is crystal-clear at 60 FPS with minimal GPU render passes, and returns frontal fill-light info
 * so Kjjm's face & outfit are brightly lit whenever she looks into a mirror!
 */
export function updateApartmentMirrorsForPlayer(
  playerWorldX: number,
  playerWorldY: number,
  playerWorldZ: number,
): {
  activeFillPos: THREE.Vector3 | null;
  fillIntensity: number;
} {
  let bestIdx = -1;
  let bestScore = Infinity;
  let secondIdx = -1;
  let secondScore = Infinity;

  let bestFillPos: THREE.Vector3 | null = null;
  let bestFillIntensity = 0;

  for (let i = 0; i < activeMirrors.length; i++) {
    const entry = activeMirrors[i];
    if (!entry.group.parent) continue;

    // Check ancestor visibility
    let vis = true;
    let cur: THREE.Object3D | null = entry.group;
    while (cur) {
      if (!cur.visible) {
        vis = false;
        break;
      }
      cur = cur.parent;
    }
    if (!vis) {
      entry.reflector.visible = false;
      entry.fallbackMesh.visible = true;
      continue;
    }

    entry.group.getWorldPosition(_mirrorWorldPos);
    entry.group.getWorldQuaternion(_mirrorWorldQuat);
    _mirrorWorldNormal.copy(_zAxis).applyQuaternion(_mirrorWorldQuat).normalize();

    const dx = playerWorldX - _mirrorWorldPos.x;
    const dy = playerWorldY + 1.15 - _mirrorWorldPos.y;
    const dz = playerWorldZ - _mirrorWorldPos.z;
    const dist = Math.hypot(dx, dy * 0.4, dz);

    // Ensure player is generally on the front/reflective side of the mirror plane
    const frontDot =
      (dx * _mirrorWorldNormal.x + dz * _mirrorWorldNormal.z) /
      Math.max(0.001, Math.hypot(dx, dz));

    if (dist <= 6.2 && frontDot > -0.22) {
      const score = dist * (1.25 - Math.max(0, frontDot) * 0.35);
      if (score < bestScore) {
        secondScore = bestScore;
        secondIdx = bestIdx;
        bestScore = score;
        bestIdx = i;

        if (dist <= 3.1 && frontDot > 0.15) {
          bestFillPos = new THREE.Vector3(
            _mirrorWorldPos.x + _mirrorWorldNormal.x * 0.42,
            Math.max(playerWorldY + 1.48, _mirrorWorldPos.y),
            _mirrorWorldPos.z + _mirrorWorldNormal.z * 0.42,
          );
          const proximity = THREE.MathUtils.clamp(1 - (dist - 0.8) / 2.3, 0.25, 1);
          bestFillIntensity = (2.15 + entry.getLedBoost()) * proximity;
        }
      } else if (score < secondScore && dist <= 4.2) {
        secondScore = score;
        secondIdx = i;
      }
    }
  }

  for (let i = 0; i < activeMirrors.length; i++) {
    const isLive = i === bestIdx || i === secondIdx;
    activeMirrors[i].reflector.visible = isLive;
    activeMirrors[i].fallbackMesh.visible = !isLive;
  }

  return {
    activeFillPos: bestFillPos,
    fillIntensity: bestFillIntensity,
  };
}

/**
 * Creates a live planar optical mirror (`THREE.Reflector`) paired with a silvered fallback backing
 * so Kjjm sees her crisp 3D reflection whenever looking in any bedroom or bathroom mirror.
 */
export function createApartmentLiveMirrorSurface(
  id: string,
  geometry: THREE.BufferGeometry,
  mats: MaterialLibrary,
  opts?: {
    resolution?: number;
    getLedBoost?: () => number;
  },
): ApartmentMirrorHandle {
  const res = opts?.resolution ?? 768;
  const g = new THREE.Group();
  g.name = `villa-looking-glass-${id}`;

  const reflector = new Reflector(geometry, {
    clipBias: 0.003,
    textureWidth: res,
    textureHeight: res,
    color: 0xf0eee9,
  });
  reflector.name = `villa-looking-glass-refl-${id}`;
  reflector.position.z = 0.0015;
  reflector.userData.noShadow = true;
  reflector.userData.noCastShadow = true;

  const fallbackMesh = new THREE.Mesh(geometry, mats.mirrorSurface);
  fallbackMesh.name = `villa-looking-glass-back-${id}`;
  fallbackMesh.userData.noShadow = true;
  fallbackMesh.userData.noCastShadow = true;
  fallbackMesh.visible = false;

  g.add(fallbackMesh, reflector);

  let disposed = false;
  const handle: ApartmentMirrorHandle = {
    id,
    group: g,
    reflector,
    fallbackMesh,
    getLedBoost: opts?.getLedBoost ?? (() => 0),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      try {
        reflector.getRenderTarget()?.dispose();
        const maybeDisp = reflector as unknown as { dispose?: () => void };
        if (typeof maybeDisp.dispose === 'function') {
          maybeDisp.dispose();
        }
      } catch {
        // Ignore if already disposed
      }
    },
  };

  activeMirrors.push(handle);
  return handle;
}

/**
 * Builds a 2D rounded-rectangle Shape centered at (0, 0) in the XY plane.
 */
function buildRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.9, hh * 0.9);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

function buildRoundedRectPath(w: number, h: number, r: number): THREE.Path {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.9, hh * 0.9);
  const p = new THREE.Path();
  p.moveTo(-hw + cr, -hh);
  p.lineTo(hw - cr, -hh);
  p.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  p.lineTo(hw, hh - cr);
  p.quadraticCurveTo(hw, hh, hw - cr, hh);
  p.lineTo(-hw + cr, hh);
  p.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  p.lineTo(-hw, -hh + cr);
  p.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return p;
}

/**
 * Generates a rich Dark Carved-Pattern Hardwood texture + bump map
 * ("viền gỗ tối màu có hoa văn") for the Master Bedroom Standing Mirror.
 */
let cachedCarvedDarkWoodMat: THREE.MeshPhysicalMaterial | null = null;
function getOrnateCarvedDarkWoodMaterial(): THREE.MeshPhysicalMaterial {
  if (cachedCarvedDarkWoodMat) return cachedCarvedDarkWoodMat;

  const size = 512;
  const cCol = document.createElement('canvas');
  cCol.width = size;
  cCol.height = size;
  const ctx = cCol.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const btx = cBump.getContext('2d')!;

  // Deep espresso-walnut dark hardwood base
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#1e100a');
  bg.addColorStop(0.5, '#2d180e');
  bg.addColorStop(1, '#180c07');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  btx.fillStyle = '#787878';
  btx.fillRect(0, 0, size, size);

  // Fine dark wood grain fibers
  for (let i = 0; i < 180; i++) {
    const y = (i / 180) * size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(12, 5, 2, 0.35)' : 'rgba(92, 52, 30, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + 6, size * 0.66, y - 6, size, y);
    ctx.stroke();
  }

  // Carved baroque vine scrollwork & floral rosette pattern ("có hoa văn")
  const step = 64;
  for (let gx = 32; gx < size; gx += step) {
    for (let gy = 32; gy < size; gy += step) {
      for (const [tCtx, stroke, lw] of [
        [ctx, 'rgba(138, 88, 48, 0.52)', 2.6],
        [btx, '#dcdcdc', 3.6],
      ] as const) {
        tCtx.strokeStyle = stroke;
        tCtx.lineWidth = lw;
        tCtx.beginPath();
        tCtx.arc(gx, gy, 18, 0, Math.PI * 1.35);
        tCtx.stroke();

        tCtx.beginPath();
        tCtx.arc(gx, gy, 7, 0, Math.PI * 2);
        tCtx.stroke();

        for (let p = 0; p < 4; p++) {
          const a = (p * Math.PI) / 2 + Math.PI / 4;
          tCtx.beginPath();
          tCtx.ellipse(
            gx + Math.cos(a) * 14,
            gy + Math.sin(a) * 14,
            7,
            3.5,
            a,
            0,
            Math.PI * 2,
          );
          tCtx.stroke();
        }
      }
    }
  }

  const colTex = new THREE.CanvasTexture(cCol);
  colTex.wrapS = THREE.RepeatWrapping;
  colTex.wrapT = THREE.RepeatWrapping;
  colTex.repeat.set(3, 5);
  colTex.colorSpace = THREE.SRGBColorSpace;

  const bumpTex = new THREE.CanvasTexture(cBump);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(3, 5);

  cachedCarvedDarkWoodMat = new THREE.MeshPhysicalMaterial({
    map: colTex,
    bumpMap: bumpTex,
    bumpScale: 0.022,
    roughness: 0.36,
    metalness: 0.06,
    clearcoat: 0.55,
    clearcoatRoughness: 0.26,
  });
  return cachedCarvedDarkWoodMat;
}

/**
 * 1. MASTER BEDROOM STANDING CHEVAL MIRROR:
 *    "Trong các phòng ngủ chính đặt 1 gương đứng viền gỗ tối màu có hoa văn, bo tròn góc và có giá đỡ"
 */
export function createOrnateDarkWoodStandingMirror(opts: {
  id: string;
  label?: string;
  pos: THREE.Vector3;
  rotY: number;
  mats: MaterialLibrary;
  colliders: ColliderBox[];
  interactables?: Interactable[];
  callbacks?: FurnitureCallbacks;
}): THREE.Group {
  const {
    id,
    label = 'gương đứng viền gỗ hoa văn',
    pos,
    rotY,
    mats,
    colliders,
    interactables,
    callbacks,
  } = opts;

  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  const darkCarvedWoodMat = getOrnateCarvedDarkWoodMaterial();

  const outerW = 0.76;
  const outerH = 1.66;
  const innerW = 0.60;
  const innerH = 1.50;
  const outerR = 0.16;
  const innerR = 0.115;

  // Tilted mirror assembly pivoted at mid-height on the cheval floor stand
  const pivotGroup = new THREE.Group();
  pivotGroup.position.set(0, 0.98, 0.03);
  pivotGroup.rotation.x = -0.075; // flattering 4.3° upward cheval tilt
  g.add(pivotGroup);

  // Rounded-corner sculpted dark carved-pattern wood frame
  const frameShape = buildRoundedRectShape(outerW, outerH, outerR);
  frameShape.holes.push(buildRoundedRectPath(innerW, innerH, innerR));
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 4,
    curveSegments: 18,
  });
  frameGeo.translate(0, 0, -0.021);
  const frameMesh = new THREE.Mesh(frameGeo, darkCarvedWoodMat);
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;
  pivotGroup.add(frameMesh);

  // Subtle antique-brass inner fillet lining the rounded mirror opening
  const innerBrassShape = buildRoundedRectShape(innerW + 0.018, innerH + 0.018, innerR + 0.008);
  innerBrassShape.holes.push(buildRoundedRectPath(innerW - 0.004, innerH - 0.004, innerR));
  const innerBrassGeo = new THREE.ExtrudeGeometry(innerBrassShape, {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 16,
  });
  innerBrassGeo.translate(0, 0, 0.012);
  const innerBrassMesh = new THREE.Mesh(innerBrassGeo, mats.brushedBrass);
  pivotGroup.add(innerBrassMesh);

  // Carved wood backing board behind the mirror glass
  const backBoardGeo = new THREE.ShapeGeometry(buildRoundedRectShape(outerW - 0.04, outerH - 0.04, outerR - 0.02), 14);
  const backBoard = new THREE.Mesh(backBoardGeo, darkCarvedWoodMat);
  backBoard.rotation.y = Math.PI;
  backBoard.position.z = -0.024;
  pivotGroup.add(backBoard);

  // Ornate carved floral crest & corner relief medallions on the dark wood frame
  const crownCrest = new THREE.Mesh(rBox(0.24, 0.085, 0.056, 0.028, 3), darkCarvedWoodMat);
  crownCrest.position.set(0, outerH * 0.5 + 0.024, 0.004);
  const crownRosette = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.022, 16), mats.brushedBrass);
  crownRosette.rotation.x = Math.PI / 2;
  crownRosette.position.set(0, outerH * 0.5 + 0.024, 0.028);
  pivotGroup.add(crownCrest, crownRosette);

  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 12), darkCarvedWoodMat);
      rosette.rotation.x = Math.PI / 2;
      rosette.position.set(sx * (outerW * 0.5 - 0.068), sy * (outerH * 0.5 - 0.068), 0.026);
      pivotGroup.add(rosette);
    }
  }

  // Live Real-Time Rounded-Corner Mirror Surface reflecting Kjjm head-to-toe!
  const glassShape = buildRoundedRectShape(innerW, innerH, innerR);
  const glassGeo = new THREE.ShapeGeometry(glassShape, 18);
  const liveMirror = createApartmentLiveMirrorSurface(id, glassGeo, mats, { resolution: 768 });
  liveMirror.group.position.z = 0.015;
  pivotGroup.add(liveMirror.group);

  // =========================================================================
  // SCULPTED CHEVAL FLOOR STAND & REAR A-FRAME EASEL ("và có giá đỡ")
  // =========================================================================
  for (const sx of [-1, 1] as const) {
    const postX = sx * (outerW * 0.5 + 0.048);
    // Upright side support post
    const post = new THREE.Mesh(rBox(0.052, 1.08, 0.056, 0.016, 2), darkCarvedWoodMat);
    post.position.set(postX, 0.56, 0.03);
    post.castShadow = true;

    // Turned brass swivel knob locking the mirror frame to the stand
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.055, 14), mats.brushedBrass);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(postX + sx * 0.022, 0.98, 0.03);

    // Splayed curved sled foot base + brass toe caps
    const sledFoot = new THREE.Mesh(rBox(0.058, 0.055, 0.56, 0.02, 3), darkCarvedWoodMat);
    sledFoot.position.set(postX, 0.032, 0.01);
    sledFoot.castShadow = true;

    const frontCap = new THREE.Mesh(rBox(0.062, 0.048, 0.045, 0.012, 2), mats.brushedBrass);
    frontCap.position.set(postX, 0.028, 0.275);
    const backCap = frontCap.clone();
    backCap.position.z = -0.255;

    // Rear angled easel strut bracing the frame back to the sled base
    const rearEaselLeg = new THREE.Mesh(rBox(0.042, 0.96, 0.042, 0.012, 2), darkCarvedWoodMat);
    rearEaselLeg.position.set(sx * (outerW * 0.34), 0.49, -0.14);
    rearEaselLeg.rotation.x = 0.27;
    rearEaselLeg.castShadow = true;

    g.add(post, knob, sledFoot, frontCap, backCap, rearEaselLeg);
  }

  // Lower horizontal stretcher bar uniting the stand legs
  const stretcher = new THREE.Mesh(rBox(outerW + 0.08, 0.042, 0.046, 0.012, 2), darkCarvedWoodMat);
  stretcher.position.set(0, 0.16, 0.02);
  const rearStretcher = new THREE.Mesh(rBox(outerW * 0.68, 0.036, 0.036, 0.01, 2), darkCarvedWoodMat);
  rearStretcher.position.set(0, 0.22, -0.21);
  g.add(stretcher, rearStretcher);

  colliders.push({
    id: `col_${id}`,
    minX: pos.x - 0.44,
    maxX: pos.x + 0.44,
    minZ: pos.z - 0.34,
    maxZ: pos.z + 0.34,
    active: true,
  });

  if (interactables && callbacks) {
    interactables.push({
      id: `${id}_inspect`,
      name: label,
      category: 'appliance',
      hitMeshes: [frameMesh, liveMirror.fallbackMesh, liveMirror.reflector],
      maxDistance: 2.2,
      getVerb: () => 'Dùng',
      getPrompt: () => `Soi ${label}`,
      interact: () => {
        callbacks.onToast('Đang soi gương toàn thân — xoay hoặc zoom camera để ngắm rõ Kjjm trong gương!');
      },
    });
  }

  return g;
}

/**
 * 2. SECONDARY BEDROOM WARDROBE DOOR VERTICAL OVAL MIRROR:
 *    "Trong các phòng ngủ phụ thì cửa buồng quần áo lắp 1 gương đứng bầu dục"
 *    Parented directly onto the hinged wardrobe door leaf so it swings open/closed with the door!
 */
export function attachVerticalOvalMirrorToWardrobeDoor(opts: {
  id: string;
  doorPivot: THREE.Group;
  centerX: number;
  centerY: number;
  frontZ: number;
  radiusX: number;
  radiusY: number;
  mats: MaterialLibrary;
}): THREE.Group {
  const { id, doorPivot, centerX, centerY, frontZ, radiusX, radiusY, mats } = opts;

  const holder = new THREE.Group();
  holder.position.set(centerX, centerY, frontZ);

  // Outer sculpted oval bezel (dark wood + shimmering 24K gold inner rim)
  const outerShape = new THREE.Shape();
  outerShape.absellipse(0, 0, radiusX + 0.032, radiusY + 0.036, 0, Math.PI * 2, false, 0);
  const holePath = new THREE.Path();
  holePath.absellipse(0, 0, radiusX, radiusY, 0, Math.PI * 2, true, 0);
  outerShape.holes.push(holePath);

  const bezelGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 36,
  });
  const bezelMesh = new THREE.Mesh(bezelGeo, mats.polishedGold);
  bezelMesh.userData.noCastShadow = true;
  holder.add(bezelMesh);

  // Live Vertical Oval Reflector Pane
  const ovalGlassShape = new THREE.Shape();
  ovalGlassShape.absellipse(0, 0, radiusX + 0.003, radiusY + 0.003, 0, Math.PI * 2, false, 0);
  const ovalGlassGeo = new THREE.ShapeGeometry(ovalGlassShape, 36);
  const liveMirror = createApartmentLiveMirrorSurface(id, ovalGlassGeo, mats, { resolution: 768 });
  liveMirror.group.position.z = 0.011;
  holder.add(liveMirror.group);

  doorPivot.add(holder);
  return holder;
}

/**
 * Builds a stylized cloud-arch / scalloped classical rounded mirror Shape ("gương to để soi (bo tròn cách điệu)")
 * centered at (0, 0) with smoothly rounded lower corners and a graceful baroque arched top!
 */
function buildStylizedRoundedVanityMirrorShape(w: number, h: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const s = new THREE.Shape();
  // Smooth rounded bottom corners -> gently waisted baroque sides -> scalloped royal arch crown
  s.moveTo(-hw + 0.14, -hh);
  s.lineTo(hw - 0.14, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + 0.15);
  s.bezierCurveTo(hw + 0.02, -0.06, hw - 0.01, hh * 0.42, hw * 0.78, hh * 0.74);
  s.bezierCurveTo(hw * 0.52, hh * 1.02, hw * 0.22, hh * 1.05, 0, hh * 1.06);
  s.bezierCurveTo(-hw * 0.22, hh * 1.05, -hw * 0.52, hh * 1.02, -hw * 0.78, hh * 0.74);
  s.bezierCurveTo(-hw + 0.01, hh * 0.42, -hw - 0.02, -0.06, -hw, -hh + 0.15);
  s.quadraticCurveTo(-hw, -hh, -hw + 0.14, -hh);
  return s;
}

function buildStylizedRoundedVanityMirrorHole(w: number, h: number): THREE.Path {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const p = new THREE.Path();
  p.moveTo(-hw + 0.12, -hh);
  p.lineTo(hw - 0.12, -hh);
  p.quadraticCurveTo(hw, -hh, hw, -hh + 0.13);
  p.bezierCurveTo(hw + 0.015, -0.05, hw - 0.01, hh * 0.42, hw * 0.78, hh * 0.74);
  p.bezierCurveTo(hw * 0.52, hh * 1.01, hw * 0.22, hh * 1.04, 0, hh * 1.05);
  p.bezierCurveTo(-hw * 0.22, hh * 1.04, -hw * 0.52, hh * 1.01, -hw * 0.78, hh * 0.74);
  p.bezierCurveTo(-hw + 0.01, hh * 0.42, -hw - 0.015, -0.05, -hw, -hh + 0.13);
  p.quadraticCurveTo(-hw, -hh, -hw + 0.12, -hh);
  return p;
}

let cachedVanityMotifTex: THREE.CanvasTexture | null = null;
function getStylizedVanityDrawerMotifTexture(): THREE.CanvasTexture {
  if (cachedVanityMotifTex) return cachedVanityMotifTex;
  const w = 512;
  const h = 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#f7f1e5');
  bg.addColorStop(0.5, '#efe4d0');
  bg.addColorStop(1, '#e7d8be');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Stylized classical gold guilloché & arabesque scrollwork relief ("với các họa tiết cách điệu")
  ctx.strokeStyle = '#d4a64a';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = '#b9892d';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.strokeStyle = '#cfa042';
  ctx.lineWidth = 3.2;
  for (const dir of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 24, cy);
    ctx.bezierCurveTo(cx + dir * 65, cy - 42, cx + dir * 135, cy - 36, cx + dir * 155, cy);
    ctx.bezierCurveTo(cx + dir * 165, cy + 28, cx + dir * 115, cy + 32, cx + dir * 108, cy + 6);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + dir * 145, cy - 6);
    ctx.quadraticCurveTo(cx + dir * 195, cy - 32, cx + dir * 222, cy);
    ctx.quadraticCurveTo(cx + dir * 195, cy + 32, cx + dir * 145, cy + 6);
    ctx.stroke();
  }

  // Central stylized diamond-flower medallion
  ctx.fillStyle = '#e5b95b';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 26);
  ctx.quadraticCurveTo(cx + 18, cy - 8, cx + 28, cy);
  ctx.quadraticCurveTo(cx + 18, cy + 8, cx, cy + 26);
  ctx.quadraticCurveTo(cx - 18, cy + 8, cx - 28, cy);
  ctx.quadraticCurveTo(cx - 18, cy - 8, cx, cy - 26);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedVanityMotifTex = tex;
  return tex;
}

/**
 * 3. LARGEST MASTER BEDROOM STYLIZED MAKEUP VANITY WITH LARGE ROUNDED MIRROR & INTERACTIVE LED BUTTON:
 *    "Phòng ngủ chính (to nhất) sẽ bố trí thêm 1 bàn phấn trang điểm với các họa tiết cách điệu
 *     và gương to để soi (bo tròn cách điệu) có nút bấm đèn Led sáng lên để soi."
 */
export function createLuxuryLedMakeupVanity(opts: {
  id: string;
  pos: THREE.Vector3;
  rotY: number;
  mats: MaterialLibrary;
  audio: VillaAudio;
  colliders: ColliderBox[];
  interactables: Interactable[];
  animated?: AnimatedElement[];
  callbacks: FurnitureCallbacks;
  lightRegistry?: { set: (on: boolean) => void; isOn: () => boolean }[];
  stoolAccentMat?: THREE.Material;
}): THREE.Group {
  const {
    id,
    pos,
    rotY,
    mats,
    audio,
    colliders,
    interactables,
    callbacks,
    lightRegistry,
    stoolAccentMat,
  } = opts;

  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  const tableW = 1.24;
  const tableD = 0.50;
  const tableTopY = 0.76;

  const motifMat = new THREE.MeshStandardMaterial({
    map: getStylizedVanityDrawerMotifTexture(),
    roughness: 0.34,
    metalness: 0.08,
  });

  // 1. Stylized Rounded-Corner Marble/Pearl Tabletop with 24K Gold Beveled Rim
  const topSlab = new THREE.Mesh(rBox(tableW, 0.044, tableD, 0.022, 3), mats.calacattaMarbleFloor);
  topSlab.position.set(0, tableTopY, 0);
  topSlab.castShadow = true;
  topSlab.receiveShadow = true;
  const goldEdge = new THREE.Mesh(rBox(tableW + 0.016, 0.022, tableD + 0.016, 0.018, 3), mats.polishedGold);
  goldEdge.position.set(0, tableTopY - 0.012, 0);
  g.add(topSlab, goldEdge);

  // 2. Center Kneehole Stylized Frieze Drawer + Left & Right Sculpted Side Drawer Pedestals with Classical Relief Motifs
  const centerDrawer = new THREE.Mesh(rBox(0.52, 0.13, tableD - 0.04, 0.016, 2), mats.linenCream);
  centerDrawer.position.set(0, 0.675, 0);
  centerDrawer.castShadow = true;
  const centerMotifFace = new THREE.Mesh(new THREE.PlaneGeometry(0.49, 0.105), motifMat);
  centerMotifFace.position.set(0, 0.675, (tableD - 0.04) * 0.5 + 0.002);
  const centerKnob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), mats.polishedGold);
  centerKnob.position.set(0, 0.675, (tableD - 0.04) * 0.5 + 0.018);
  g.add(centerDrawer, centerMotifFace, centerKnob);

  for (const sx of [-1, 1] as const) {
    const px = sx * 0.43;
    const pedBox = new THREE.Mesh(rBox(0.34, 0.25, tableD - 0.04, 0.018, 3), mats.linenCream);
    pedBox.position.set(px, 0.615, 0);
    pedBox.castShadow = true;
    g.add(pedBox);

    // Upper & lower stylized drawer faces with gold relief & crystal-gold pulls
    for (const dy of [0.675, 0.555] as const) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.095), motifMat);
      face.position.set(px, dy, (tableD - 0.04) * 0.5 + 0.002);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), mats.polishedGold);
      knob.position.set(px, dy, (tableD - 0.04) * 0.5 + 0.016);
      g.add(face, knob);
    }

    // Stylized 24K gold scroll side brackets beneath pedestals ("các họa tiết cách điệu")
    const scrollArch = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.009, 8, 18, Math.PI), mats.polishedGold);
    scrollArch.rotation.z = Math.PI;
    scrollArch.position.set(sx * 0.26, 0.54, (tableD - 0.08) * 0.5);
    g.add(scrollArch);
  }

  // 3. Four Graceful Tapered Fluted Legs with 24K Gold Capitals, Sabot Feet & Curved Side Stretchers
  for (const sx of [-0.55, -0.31, 0.31, 0.55] as const) {
    for (const sz of [-0.19, 0.19] as const) {
      if (Math.abs(sx) < 0.4 && sz > 0) continue; // open front kneehole clearance!
      const legH = 0.49;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.013, legH, 12), mats.linenCream);
      leg.position.set(sx, legH * 0.5, sz);
      leg.castShadow = true;
      const goldCap = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.023, 0.045, 12), mats.polishedGold);
      goldCap.position.set(sx, legH - 0.02, sz);
      const goldFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.065, 12), mats.polishedGold);
      goldFoot.position.set(sx, 0.032, sz);
      g.add(leg, goldCap, goldFoot);
    }
  }

  // 4. Luxury Cosmetics, Perfume Flacons & Makeup Brush Cup arranged neatly on left & right of tabletop
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.012, 20), mats.polishedGold);
  tray.position.set(-0.42, tableTopY + 0.028, 0.04);
  const perfumeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfde2e4,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.55,
    transparent: true,
    opacity: 0.88,
  });
  const perfume1 = new THREE.Mesh(rBox(0.055, 0.095, 0.035, 0.008, 2), perfumeGlassMat);
  perfume1.position.set(-0.45, tableTopY + 0.08, 0.02);
  const perfumeCap1 = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), mats.polishedGold);
  perfumeCap1.position.set(-0.45, tableTopY + 0.14, 0.02);
  const perfume2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.075, 14), perfumeGlassMat);
  perfume2.position.set(-0.38, tableTopY + 0.07, 0.06);
  const perfumeCap2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 10), mats.polishedGold);
  perfumeCap2.position.set(-0.38, tableTopY + 0.118, 0.06);
  const lipstick1 = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.052, 10), mats.polishedGold);
  lipstick1.position.set(-0.42, tableTopY + 0.058, 0.10);
  const brushCup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.085, 14), mats.ceramicWhite);
  brushCup.position.set(0.45, tableTopY + 0.065, -0.04);
  g.add(tray, perfume1, perfumeCap1, perfume2, perfumeCap2, lipstick1, brushCup);

  // =========================================================================
  // 5. LARGE STYLIZED ROUNDED MIRROR ("gương to để soi (bo tròn cách điệu)")
  //    + FROSTED STUDIO LED HALO + DEDICATED INTERACTIVE LED TOUCH BUTTON!
  // =========================================================================
  const mirrorCenterY = 1.31;
  const mirrorZ = -tableD * 0.5 + 0.09;
  const outerMW = 0.88;
  const outerMH = 0.98;
  const ledInnerW = 0.78;
  const ledInnerH = 0.88;
  const glassW = 0.73;
  const glassH = 0.83;

  const mirrorAssembly = new THREE.Group();
  mirrorAssembly.position.set(0, mirrorCenterY, mirrorZ);
  g.add(mirrorAssembly);

  // Stylized gold wing scrolls supporting the big rounded mirror onto the vanity tabletop
  for (const sx of [-1, 1] as const) {
    const wingScroll = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.013, 10, 22, Math.PI * 1.25), mats.polishedGold);
    wingScroll.position.set(sx * (outerMW * 0.5 + 0.03), -outerMH * 0.38, 0);
    wingScroll.rotation.z = sx < 0 ? Math.PI * 0.15 : -Math.PI * 1.15;
    const basePlinth = new THREE.Mesh(rBox(0.12, 0.045, 0.09, 0.012, 2), mats.polishedGold);
    basePlinth.position.set(sx * (outerMW * 0.38), -outerMH * 0.5 - 0.018, 0.01);
    mirrorAssembly.add(wingScroll, basePlinth);
  }

  // Ornate top floral crown crest atop the stylized rounded arch
  const topCrownRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 8, 20), mats.polishedGold);
  topCrownRing.position.set(0, outerMH * 0.54, 0.01);
  const topCrownGem = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), mats.polishedGold);
  topCrownGem.position.set(0, outerMH * 0.54, 0.012);
  mirrorAssembly.add(topCrownRing, topCrownGem);

  // Outer sculpted 24K Gold Stylized Rounded Frame
  const outerFrameShape = buildStylizedRoundedVanityMirrorShape(outerMW, outerMH);
  outerFrameShape.holes.push(buildStylizedRoundedVanityMirrorHole(ledInnerW, ledInnerH));
  const outerFrameGeo = new THREE.ExtrudeGeometry(outerFrameShape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 4,
    curveSegments: 24,
  });
  outerFrameGeo.translate(0, 0, -0.017);
  const outerFrameMesh = new THREE.Mesh(outerFrameGeo, mats.polishedGold);
  outerFrameMesh.castShadow = true;
  mirrorAssembly.add(outerFrameMesh);

  // Solid backing plate behind the mirror
  const backPlateGeo = new THREE.ShapeGeometry(buildStylizedRoundedVanityMirrorShape(outerMW - 0.03, outerMH - 0.03), 20);
  const backPlate = new THREE.Mesh(backPlateGeo, mats.linenCream);
  backPlate.rotation.y = Math.PI;
  backPlate.position.z = -0.02;
  mirrorAssembly.add(backPlate);

  // Glowing Frosted LED Beauty Halo Ring around the entire stylized rounded mirror perimeter!
  const ledHaloShape = buildStylizedRoundedVanityMirrorShape(ledInnerW + 0.004, ledInnerH + 0.004);
  ledHaloShape.holes.push(buildStylizedRoundedVanityMirrorHole(glassW, glassH));
  const ledHaloGeo = new THREE.ExtrudeGeometry(ledHaloShape, {
    depth: 0.018,
    bevelEnabled: false,
    curveSegments: 24,
  });
  ledHaloGeo.translate(0, 0, 0.002);

  let ledOn = false; // Interactive LED starts ready for player to tap ON (or toggle anytime!)
  const ledHaloMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    emissive: 0xffe8a3,
    emissiveIntensity: 0.18,
    roughness: 0.15,
  });
  const ledHaloMesh = new THREE.Mesh(ledHaloGeo, ledHaloMat);
  ledHaloMesh.userData.noCastShadow = true;
  mirrorAssembly.add(ledHaloMesh);

  // Wall warm halo glow behind the vanity mirror when LED is switched ON
  const backGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffe699,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const backGlow = new THREE.Mesh(
    new THREE.ShapeGeometry(buildStylizedRoundedVanityMirrorShape(outerMW + 0.14, outerMH + 0.14), 20),
    backGlowMat,
  );
  backGlow.position.z = -0.024;
  backGlow.userData.noShadow = true;
  mirrorAssembly.add(backGlow);

  // Dedicated Vanity Beauty PointLight (harvested into Villa virtual lamp pool so turning ON lights up Kjjm's face & vanity!)
  const vanityLedLight = new THREE.PointLight(0xfff4dc, 0, 5.2, 1.55);
  vanityLedLight.position.set(0, 0.05, 0.36);
  mirrorAssembly.add(vanityLedLight);

  // Live Stylized Rounded Reflector Surface!
  const vanityGlassGeo = new THREE.ShapeGeometry(
    buildStylizedRoundedVanityMirrorShape(glassW + 0.004, glassH + 0.004),
    24,
  );
  const liveMirror = createApartmentLiveMirrorSurface(`${id}_mirror`, vanityGlassGeo, mats, {
    resolution: 768,
    getLedBoost: () => (ledOn ? 1.85 : 0),
  });
  liveMirror.group.position.z = 0.016;
  mirrorAssembly.add(liveMirror.group);

  // =========================================================================
  // 6. DEDICATED LED TOUCH SWITCH BUTTON ("có nút bấm đèn Led sáng lên để soi")
  //    Etched illuminated touch-ring button on lower mirror glass + physical gold LED button on tabletop!
  // =========================================================================
  const touchBtnMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x38bdf8, // crisp cyan-blue standby glow -> warm brilliant gold when ON!
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  // Glowing capacitive touch-circle icon etched onto the lower-center/right of the mirror glass
  const mirrorTouchRing = new THREE.Mesh(new THREE.RingGeometry(0.022, 0.030, 24), touchBtnMat);
  mirrorTouchRing.position.set(0, -glassH * 0.5 + 0.075, 0.021);
  const mirrorTouchDot = new THREE.Mesh(new THREE.CircleGeometry(0.010, 16), touchBtnMat);
  mirrorTouchDot.position.set(0, -glassH * 0.5 + 0.075, 0.021);
  mirrorAssembly.add(mirrorTouchRing, mirrorTouchDot);

  // Physical Gold & Illuminated LED Push-Button Switch right on the right-front vanity tabletop
  const deskSwitchBase = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.016, 18), mats.polishedGold);
  deskSwitchBase.position.set(0.32, tableTopY + 0.028, 0.12);
  const deskSwitchCap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 18), touchBtnMat);
  deskSwitchCap.position.set(0.32, tableTopY + 0.038, 0.12);
  const ledBtnHitProxy = addHandleHitProxy(g, 0.16, tableTopY + 0.18, 0.06, 0.52, 0.48, 0.36);
  g.add(deskSwitchBase, deskSwitchCap);

  const applyLedState = (nextOn: boolean) => {
    ledOn = nextOn;
    ledHaloMat.emissiveIntensity = ledOn ? 5.2 : 0.18;
    backGlowMat.opacity = ledOn ? 0.38 : 0.0;
    vanityLedLight.intensity = ledOn ? 3.25 : 0;
    touchBtnMat.emissive.setHex(ledOn ? 0xffe066 : 0x38bdf8);
    touchBtnMat.emissiveIntensity = ledOn ? 3.6 : 2.2;
  };

  if (lightRegistry) {
    lightRegistry.push({
      set: (val: boolean) => {
        if (!val && ledOn) applyLedState(false);
      },
      isOn: () => ledOn,
    });
  }

  interactables.push({
    id: `${id}_led_btn`,
    name: 'Nút đèn LED gương bàn phấn',
    category: 'light',
    hitMeshes: [
      deskSwitchCap,
      deskSwitchBase,
      mirrorTouchRing,
      mirrorTouchDot,
      ledHaloMesh,
      ledBtnHitProxy,
    ],
    maxDistance: 2.05,
    getVerb: () => (ledOn ? 'Tắt' : 'Bật'),
    getPrompt: () =>
      ledOn
        ? '💡 Tắt đèn LED gương bàn phấn trang điểm'
        : '💡 Bật đèn LED gương bàn phấn sáng lên để soi',
    interact: () => {
      applyLedState(!ledOn);
      audio.playSwitch(ledOn);
      callbacks.onToast(
        ledOn
          ? '✨ Đã bật đèn LED gương bàn phấn sáng rực để soi gương!'
          : 'Đã tắt đèn LED gương bàn phấn',
      );
    },
  });

  // =========================================================================
  // 7. TUFTED VELVET MAKEUP VANITY STOOL (Sit right in front of the mirror to look at Kjjm!)
  // =========================================================================
  const stoolGroup = new THREE.Group();
  const stoolLocalZ = 0.54;
  stoolGroup.position.set(0, 0, stoolLocalZ);
  const cushionMat = stoolAccentMat ?? mats.velvetCrimson;
  const stoolSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.095, 22), cushionMat);
  stoolSeat.position.y = 0.44;
  stoolSeat.castShadow = true;
  const stoolGoldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.022, 22), mats.polishedGold);
  stoolGoldBand.position.y = 0.39;
  stoolGroup.add(stoolSeat, stoolGoldBand);
  for (let l = 0; l < 4; l++) {
    const a = (l * Math.PI) / 2 + Math.PI / 4;
    const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.009, 0.39, 10), mats.polishedGold);
    sLeg.position.set(Math.cos(a) * 0.15, 0.195, Math.sin(a) * 0.15);
    sLeg.rotation.z = -Math.cos(a) * 0.08;
    sLeg.rotation.x = Math.sin(a) * 0.08;
    stoolGroup.add(sLeg);
  }
  g.add(stoolGroup);

  const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  const stoolWorldX = pos.x + forward.x * stoolLocalZ;
  const stoolWorldZ = pos.z + forward.z * stoolLocalZ;

  interactables.push({
    id: `${id}_stool`,
    name: 'Ghế bàn phấn trang điểm',
    category: 'seat',
    hitMeshes: [stoolSeat, stoolGoldBand],
    maxDistance: 1.85,
    getVerb: () => 'Ngồi',
    getPrompt: () => 'Ngồi bàn phấn trang điểm soi gương',
    interact: () => {
      if (!ledOn) {
        applyLedState(true);
        audio.playSwitch(true);
      }
      callbacks.onEnterPosture({
        kind: 'sitting',
        label: 'Đang ngồi soi gương tại bàn phấn trang điểm',
        targetPos: new THREE.Vector3(stoolWorldX, 1.05, stoolWorldZ),
        lookTarget: new THREE.Vector3(pos.x - forward.x * 0.6, 1.28, pos.z - forward.z * 0.6),
        returnPos: new THREE.Vector3(pos.x + forward.x * 0.96, 1.65, pos.z + forward.z * 0.96),
        returnYaw: rotY,
      });
    },
  });

  // Rotated AABB collider for the vanity table
  const isRotated = Math.abs(Math.sin(rotY)) > 0.7;
  const hx = (isRotated ? tableD : tableW) * 0.5 + 0.05;
  const hz = (isRotated ? tableW : tableD) * 0.5 + 0.05;
  colliders.push({
    id: `col_${id}`,
    minX: pos.x - hx,
    maxX: pos.x + hx,
    minZ: pos.z - hz,
    maxZ: pos.z + hz,
    active: true,
  });

  return g;
}
