import * as THREE from 'three';
import { markSharedGpuAsset } from './staticModelLocalCache';

const roundedBoxCache = new Map<string, THREE.ExtrudeGeometry>();
const paddedDiskCache = new Map<string, THREE.LatheGeometry>();
const hollowBowlCache = new Map<string, THREE.LatheGeometry>();
let sharedMetalWearTex: THREE.CanvasTexture | null = null;
let sharedWoodWearTex: THREE.CanvasTexture | null = null;
let sharedCarbonWearTex: THREE.CanvasTexture | null = null;
let sharedMatteCushionGrainTex: THREE.CanvasTexture | null = null;

/**
 * Shared brushed-metal & subtle micro-scratch / realistic patina bump+roughness texture
 * for gym machines, arcade metal frames, scooter stems, Patin CNC rails & retail shelving.
 */
export function getSharedBrushedMetalWearMap(): THREE.CanvasTexture {
  if (sharedMetalWearTex) return sharedMetalWearTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#848484';
  ctx.fillRect(0, 0, 512, 512);

  // Fine directional CNC brushed metal grain
  for (let y = 0; y < 512; y += 2) {
    const v = 118 + ((y * 37) % 24);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 512, 1.5);
  }
  // Subtle random micro-scratches & soft edge-wear patina
  for (let i = 0; i < 65; i++) {
    const sx = (i * 113.7) % 512;
    const sy = (i * 79.3) % 512;
    const len = 14 + (i % 7) * 8;
    const ang = ((i * 29) % 360) * (Math.PI / 180);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(215,215,215,0.22)' : 'rgba(65,65,65,0.18)';
    ctx.lineWidth = 0.7 + (i % 3) * 0.35;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();
  }
  // Faint organic smudge / dust patina patches
  for (let i = 0; i < 18; i++) {
    const px = (i * 157) % 512;
    const py = (i * 97) % 512;
    const rad = 22 + (i % 4) * 12;
    const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, 'rgba(62,62,62,0.16)');
    g.addColorStop(1, 'rgba(132,132,132,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  markSharedGpuAsset(tex);
  sharedMetalWearTex = tex;
  return tex;
}

/**
 * Shared fine wood-grain + subtle handling scuffs & patina bump/roughness texture
 * for wooden retail shelves, counters, tables, benches & cabinets.
 */
export function getSharedWoodGrainWearMap(): THREE.CanvasTexture {
  if (sharedWoodWearTex) return sharedWoodWearTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8a8a8a';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 240; i++) {
    const x = (i * 131.3) % 512;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(175,175,175,0.22)' : 'rgba(72,72,72,0.20)';
    ctx.lineWidth = 0.8 + (i % 4) * 0.45;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + Math.sin(i) * 18, 170, x - Math.cos(i) * 14, 340, x + Math.sin(i) * 6, 512);
    ctx.stroke();
  }
  for (let i = 0; i < 42; i++) {
    const sx = (i * 89.1) % 512;
    const sy = (i * 143.7) % 512;
    ctx.strokeStyle = 'rgba(54,54,54,0.18)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 18 + (i % 5) * 6, sy + ((i % 2) * 2 - 1) * 5);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  markSharedGpuAsset(tex);
  sharedWoodWearTex = tex;
  return tex;
}

/**
 * Shared athletic carbon-weave / textured polymer + subtle scuff bump map
 * for VinFast footboards, scooter decks, Patin shells & gym machine housings.
 */
export function getSharedCarbonWearMap(): THREE.CanvasTexture {
  if (sharedCarbonWearTex) return sharedCarbonWearTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = diag ? '#969696' : '#646464';
      ctx.fillRect(x, y, 7, 3.5);
      ctx.fillStyle = diag ? '#686868' : '#909090';
      ctx.fillRect(x, y + 4, 7, 3.5);
    }
  }
  // Subtle micro-scuff marks
  for (let i = 0; i < 24; i++) {
    const sx = (i * 71) % 256;
    const sy = (i * 43) % 256;
    ctx.strokeStyle = 'rgba(205,205,205,0.18)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 14, sy + ((i % 3) - 1) * 6);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  markSharedGpuAsset(tex);
  sharedCarbonWearTex = tex;
  return tex;
}

/**
 * Shared soft matte pebbled leatherette / cushion-grain bump & roughness texture ("vân đệm mờ")
 * for gym bench cushions, exercise bike saddles, ab-bench pads, and Game Center arcade stools.
 */
export function getSharedMatteCushionGrainMap(): THREE.CanvasTexture {
  if (sharedMatteCushionGrainTex) return sharedMatteCushionGrainTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c9c9c';
  ctx.fillRect(0, 0, 256, 256);

  // Fine organic pebbled matte leatherette micro-cells (soft, non-glossy)
  for (let i = 0; i < 1400; i++) {
    const px = ((i * 73.1 + (i % 19) * 11.3) % 256);
    const py = ((i * 41.7 + (i % 13) * 17.9) % 256);
    const r = 1.6 + (i % 4) * 0.75;
    const shade = 132 + ((i * 29) % 44);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.42)`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle recessed micro-creases between leatherette pebbles
  ctx.strokeStyle = 'rgba(72,72,72,0.16)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 180; i++) {
    const sx = (i * 53.7) % 256;
    const sy = (i * 97.3) % 256;
    const ang = ((i * 47) % 360) * (Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * 9, sy + Math.sin(ang) * 9);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  markSharedGpuAsset(tex);
  sharedMatteCushionGrainTex = tex;
  return tex;
}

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
