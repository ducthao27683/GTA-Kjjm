import * as THREE from 'three';
import { markSharedGpuAsset } from './staticModelLocalCache';

const roundedBoxCache = new Map<string, THREE.ExtrudeGeometry>();
const paddedDiskCache = new Map<string, THREE.LatheGeometry>();
const hollowBowlCache = new Map<string, THREE.LatheGeometry>();

/**
 * Shared singleton 3D beveled rounded-box geometry for leather/padded seat cushions,
 * backrests, armrests, and soft furniture edges (rounds all 12 edges & 8 corners).
 */
export function getSharedRoundedBoxGeo(
  width: number,
  height: number,
  depth: number,
  radius = 0.032,
  bevel = 0.014
): THREE.ExtrudeGeometry {
  const key = `${width.toFixed(3)}_${height.toFixed(3)}_${depth.toFixed(3)}_${radius.toFixed(3)}_${bevel.toFixed(3)}`;
  const cached = roundedBoxCache.get(key);
  if (cached) return cached;

  const b = Math.min(bevel, width * 0.2, height * 0.2, depth * 0.22);
  const w = Math.max(0.008, width - b * 2);
  const h = Math.max(0.008, height - b * 2);
  const r = Math.min(radius, w * 0.42, h * 0.42);
  const hw = w * 0.5;
  const hh = h * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.006, depth - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 7
  });
  geo.center();
  geo.computeVertexNormals();
  markSharedGpuAsset(geo);
  roundedBoxCache.set(key, geo);
  return geo;
}

/**
 * Shared singleton LatheGeometry for round upholstered leather/velvet stool & chair cushions
 * with plush rounded top and bottom edges (centered around Y = 0, total height = `height`).
 */
export function getSharedPaddedDiskGeo(
  radius: number,
  height: number,
  bevel = 0.018,
  radialSegments = 24
): THREE.LatheGeometry {
  const key = `${radius.toFixed(3)}_${height.toFixed(3)}_${bevel.toFixed(3)}_${radialSegments}`;
  const cached = paddedDiskCache.get(key);
  if (cached) return cached;

  const hh = height * 0.5;
  const b = Math.min(bevel, radius * 0.4, hh * 0.85);
  const flatR = Math.max(0.01, radius - b);
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -hh),
    new THREE.Vector2(flatR, -hh)
  ];
  const arcSteps = 4;
  for (let i = 1; i <= arcSteps; i++) {
    const a = -Math.PI * 0.5 + (i / arcSteps) * (Math.PI * 0.5);
    pts.push(new THREE.Vector2(flatR + Math.cos(a) * b, -hh + b + Math.sin(a) * b));
  }
  for (let i = 0; i <= arcSteps; i++) {
    const a = (i / arcSteps) * (Math.PI * 0.5);
    pts.push(new THREE.Vector2(flatR + Math.cos(a) * b, hh - b + Math.sin(a) * b));
  }
  pts.push(new THREE.Vector2(0, hh));

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  markSharedGpuAsset(geo);
  paddedDiskCache.set(key, geo);
  return geo;
}

/**
 * Shared singleton double-walled open-top concave recessed hollow ceramic/porcelain basin
 * (`lõm lòng trong`) for Shampoo Bowls, Pedicure Foot Basins, and Restroom Undermount Sinks.
 * Base sits at Y = 0, rounded rim sits at Y = `height`, and concave inner floor sits at Y = `wallThick`.
 */
export function getSharedHollowBowlGeo(
  outerRimR: number,
  outerBaseR: number,
  height: number,
  wallThick = 0.022,
  rimBevel = 0.014,
  radialSegments = 28
): THREE.LatheGeometry {
  const key = `${outerRimR.toFixed(3)}_${outerBaseR.toFixed(3)}_${height.toFixed(3)}_${wallThick.toFixed(3)}_${rimBevel.toFixed(3)}_${radialSegments}`;
  const cached = hollowBowlCache.get(key);
  if (cached) return cached;

  const wt = Math.min(wallThick, outerRimR * 0.25, height * 0.35);
  const rb = Math.min(rimBevel, wt * 0.48);
  const innerRimR = Math.max(0.04, outerRimR - wt);
  const innerBaseR = Math.max(0.03, outerBaseR - wt * 1.15);
  const floorY = wt;

  const pts: THREE.Vector2[] = [
    // Outer flat bottom & outer curved side wall up to rim
    new THREE.Vector2(0, 0),
    new THREE.Vector2(outerBaseR, 0),
    new THREE.Vector2(THREE.MathUtils.lerp(outerBaseR, outerRimR, 0.45), height * 0.38),
    new THREE.Vector2(outerRimR, height - rb),
    // Smooth rounded porcelain top lip
    new THREE.Vector2(outerRimR - rb * 0.35, height),
    new THREE.Vector2(innerRimR + rb * 0.35, height),
    new THREE.Vector2(innerRimR, height - rb)
  ];

  // Smooth concave interior bowl curve descending down to recessed drain floor
  const innerSteps = 7;
  for (let i = 1; i <= innerSteps; i++) {
    const u = i / innerSteps; // 0 = inner rim, 1 = inner drain floor
    const r = THREE.MathUtils.lerp(innerRimR, innerBaseR * 0.55, Math.pow(u, 1.28));
    const y = THREE.MathUtils.lerp(height - rb, floorY, Math.sin(u * Math.PI * 0.5));
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(0, floorY));

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  markSharedGpuAsset(geo);
  hollowBowlCache.set(key, geo);
  return geo;
}
