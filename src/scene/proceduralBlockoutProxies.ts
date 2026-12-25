import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ShopZoneConfig } from './mallLayout';
import type { LodModelAssetId } from './lodModelVramManager';
import { markSharedGpuAsset } from './staticModelLocalCache';

/**
 * 1-Draw-Call Merged Procedural Code Blockout Proxy System:
 * - Builds ultra-lightweight vertex-colored merged `BufferGeometry` proxies (`0ms` network wait,
 *   `1 draw call` per entire shop shell or WinMart spatial sub-chunk!)
 * - Displayed immediately along the player's predicted movement trajectory while compressed
 *   Draco/KTX2 `.glb` models & detailed shop subtrees prepare in background time-slices,
 *   then hot-swapped atomically with zero blank frames and zero FPS drops.
 */

export type WinMartChunkId =
  | 'front-checkouts'
  | 'fresh-produce'
  | 'west-chillers'
  | 'aisles-front'
  | 'aisles-rear'
  | 'rear-deli';

export interface BlockoutBoxSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  rotY?: number;
}

let sharedBlockoutMaterial: THREE.MeshLambertMaterial | null = null;
const assetProxyGeoCache = new Map<string, THREE.BufferGeometry>();
const shopProxyGeoCache = new Map<string, THREE.BufferGeometry>();
const winmartChunkProxyGeoCache = new Map<WinMartChunkId, THREE.BufferGeometry>();
let fullWinMartProxyGeo: THREE.BufferGeometry | null = null;

const _tmpColor = new THREE.Color();
const _tmpMat4 = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3(1, 1, 1);
const _yAxis = new THREE.Vector3(0, 1, 0);

export function getSharedBlockoutProxyMaterial(): THREE.MeshLambertMaterial {
  if (!sharedBlockoutMaterial) {
    sharedBlockoutMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: false
    });
    markSharedGpuAsset(sharedBlockoutMaterial);
  }
  return sharedBlockoutMaterial;
}

function makeColoredBoxPart(spec: BlockoutBoxSpec): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(spec.w, spec.h, spec.d);
  if (spec.rotY) {
    _tmpQuat.setFromAxisAngle(_yAxis, spec.rotY);
  } else {
    _tmpQuat.identity();
  }
  _tmpPos.set(spec.x, spec.y, spec.z);
  _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
  geo.applyMatrix4(_tmpMat4);

  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (nonIndexed !== geo) geo.dispose();

  const count = nonIndexed.attributes.position.count;
  const colors = new Float32Array(count * 3);
  _tmpColor.set(spec.color);
  const r = _tmpColor.r;
  const g = _tmpColor.g;
  const b = _tmpColor.b;
  const normals = nonIndexed.attributes.normal;

  for (let i = 0; i < count; i++) {
    // Subtle baked top/side AO shading in vertex colors so 1-draw-call blockouts look crisp & 3D
    const ny = normals ? normals.getY(i) : 0;
    const shade = ny > 0.5 ? 1.06 : ny < -0.5 ? 0.78 : 0.94;
    colors[i * 3] = Math.min(1, r * shade);
    colors[i * 3 + 1] = Math.min(1, g * shade);
    colors[i * 3 + 2] = Math.min(1, b * shade);
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

export function buildMergedBlockoutGeometry(specs: readonly BlockoutBoxSpec[]): THREE.BufferGeometry {
  if (specs.length === 0) {
    const empty = makeColoredBoxPart({ x: 0, y: -10, z: 0, w: 0.01, h: 0.01, d: 0.01, color: '#cccccc' });
    markSharedGpuAsset(empty);
    return empty;
  }
  const parts = specs.map(makeColoredBoxPart);
  const merged = mergeGeometries(parts, false) ?? parts[0];
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  merged.computeBoundingSphere();
  markSharedGpuAsset(merged);
  return merged;
}

/**
 * Instant 0ms 1-draw-call procedural proxy geometry for any individual `LodModelAssetId`
 * while its Draco/KTX2 `.glb` decodes in the background WebWorker pool.
 */
export function getSharedAssetBlockoutGeometry(assetId: LodModelAssetId): THREE.BufferGeometry {
  const cached = assetProxyGeoCache.get(assetId);
  if (cached) return cached;

  let specs: BlockoutBoxSpec[];
  if (assetId.includes('table') || assetId.includes('island')) {
    specs = [
      { x: 0, y: 0.74, z: 0, w: 1.35, h: 0.08, d: 0.85, color: '#d8cfc4' },
      { x: 0, y: 0.36, z: 0, w: 0.92, h: 0.68, d: 0.58, color: '#9e9488' }
    ];
  } else if (assetId.includes('chair') || assetId.includes('massage')) {
    specs = [
      { x: 0, y: 0.44, z: 0, w: 0.54, h: 0.10, d: 0.54, color: '#8f7d6e' },
      { x: 0, y: 0.74, z: -0.22, w: 0.52, h: 0.52, d: 0.10, color: '#7c6b5d' }
    ];
  } else if (assetId.includes('gondola') || assetId.includes('rack') || assetId.includes('shelf')) {
    specs = [
      { x: 0, y: 1.05, z: 0, w: 1.02, h: 2.05, d: 2.6, color: '#98a1ad' },
      { x: 0, y: 2.12, z: 0, w: 1.04, h: 0.24, d: 2.62, color: '#e6dca8' }
    ];
  } else if (assetId.includes('chiller') || assetId.includes('cabinet') || assetId.includes('vitrine') || assetId.includes('gelato')) {
    specs = [
      { x: 0, y: 1.15, z: 0, w: 2.2, h: 2.26, d: 0.72, color: '#b9c8d6' },
      { x: 0, y: 2.22, z: 0.02, w: 2.22, h: 0.22, d: 0.76, color: '#c8323e' }
    ];
  } else if (assetId.includes('checkout') || assetId.includes('counter')) {
    specs = [
      { x: 0, y: 0.48, z: 0, w: 1.95, h: 0.94, d: 0.88, color: '#c9303c' },
      { x: 0, y: 0.98, z: 0, w: 1.98, h: 0.06, d: 0.90, color: '#383e47' }
    ];
  } else if (assetId === 'showroom/vehicle_tucson_suv') {
    specs = [
      { x: 0, y: 0.62, z: 0, w: 1.84, h: 0.76, d: 4.48, color: '#f3f5f8' },
      { x: 0, y: 1.24, z: -0.22, w: 1.56, h: 0.56, d: 2.45, color: '#dbe3ec' }
    ];
  } else if (assetId.includes('scooter') || assetId.includes('bike') || assetId.includes('treadmill')) {
    specs = [
      { x: 0, y: 0.42, z: 0, w: 0.64, h: 0.62, d: 1.58, color: '#475569' },
      { x: 0, y: 0.88, z: 0.45, w: 0.56, h: 0.46, d: 0.24, color: '#94a3b8' }
    ];
  } else if (assetId.startsWith('shared/npc_')) {
    specs = [
      { x: 0, y: 0.48, z: 0, w: 0.34, h: 0.92, d: 0.24, color: '#64748b' },
      { x: 0, y: 1.12, z: 0, w: 0.38, h: 0.46, d: 0.24, color: '#cbd5e1' },
      { x: 0, y: 1.48, z: 0, w: 0.22, h: 0.24, d: 0.22, color: '#eac5ad' }
    ];
  } else {
    specs = [{ x: 0, y: 0.55, z: 0, w: 0.9, h: 1.05, d: 0.9, color: '#c4bcb2' }];
  }

  const geo = buildMergedBlockoutGeometry(specs);
  assetProxyGeoCache.set(assetId, geo);
  return geo;
}

/**
 * 1-Draw-Call Merged Procedural Shop Interior Blockout Proxy (replaces multi-mesh + multi-GLB shell).
 */
export function getMergedShopBlockoutGeometry(
  shop: ShopZoneConfig,
  accentOverride?: string
): THREE.BufferGeometry {
  const cacheKey = `${shop.id}|${accentOverride ?? shop.accentColor}`;
  const existing = shopProxyGeoCache.get(cacheKey);
  if (existing) return existing;

  const isWest = shop.side === 'west';
  const dir = isWest ? -1 : 1;
  const cx = (shop.bounds.minX + shop.bounds.maxX) * 0.5;
  const cz = (shop.bounds.minZ + shop.bounds.maxZ) * 0.5;
  const width = shop.bounds.maxX - shop.bounds.minX;
  const depth = shop.bounds.maxZ - shop.bounds.minZ;

  let floorCol = '#cfc8be';
  let wallCol = '#dcd5cb';
  let accentCol = accentOverride ?? shop.accentColor;
  let fixturePrimary = '#e2dcd4';
  let fixtureSecondary = '#9b938a';

  if (shop.id === 'clothing') {
    floorCol = '#555d6e';
    wallCol = '#606572';
    accentCol = '#c8343a';
    fixturePrimary = '#e8e4de';
    fixtureSecondary = '#8a3438';
  } else if (shop.id === 'canifa') {
    floorCol = '#dedad3';
    wallCol = '#ebe8e2';
    accentCol = '#d61c26';
    fixturePrimary = '#d8c2a6';
    fixtureSecondary = '#c62828';
  } else if (shop.id === 'accessories') {
    floorCol = '#9e7d5e';
    wallCol = '#c6b4a0';
    accentCol = '#9e383d';
    fixturePrimary = '#6b4632';
    fixtureSecondary = '#c49a6c';
  } else if (shop.id === 'shoes') {
    floorCol = '#cfc7bc';
    wallCol = '#ddd5ca';
    accentCol = '#b64348';
    fixturePrimary = '#eee6dc';
    fixtureSecondary = '#c48f8f';
  } else if (shop.id === 'beauty') {
    floorCol = '#eadde2';
    wallCol = '#f4e8ec';
    accentCol = '#c85a7c';
    fixturePrimary = '#f9f2f5';
    fixtureSecondary = '#d48ca4';
  } else if (shop.id === 'sports') {
    floorCol = '#e5ded2';
    wallCol = '#efe8dc';
    accentCol = '#c49b45';
    fixturePrimary = '#f7f3eb';
    fixtureSecondary = '#bfa05a';
  }

  const specs: BlockoutBoxSpec[] = [
    // Floor slab
    { x: cx, y: 0.015, z: cz, w: width, h: 0.02, d: depth, color: floorCol },
    // Back architectural wall + brand fascia stripe
    { x: cx + dir * (width * 0.48), y: 2.32, z: cz, w: 0.18, h: 4.64, d: depth - 0.12, color: wallCol },
    { x: cx + dir * (width * 0.44), y: 3.38, z: cz, w: 0.10, h: 0.54, d: depth * 0.76, color: accentCol },
    // Cashier counter blockout
    { x: cx + dir * 2.3, y: 0.54, z: cz, w: 1.05, h: 1.06, d: 2.8, color: fixtureSecondary },
    { x: cx + dir * 2.3, y: 1.10, z: cz, w: 1.12, h: 0.08, d: 2.86, color: '#f8fafc' },
    // Rear wall shelving / wardrobe bays
    { x: cx + dir * (width * 0.36), y: 1.25, z: cz - depth * 0.27, w: 0.72, h: 2.4, d: 3.4, color: fixturePrimary },
    { x: cx + dir * (width * 0.36), y: 1.25, z: cz + depth * 0.27, w: 0.72, h: 2.4, d: 3.4, color: fixturePrimary },
    // Center display islands / tables
    { x: cx - dir * 0.65, y: 0.48, z: cz - 1.9, w: 1.65, h: 0.92, d: 1.45, color: fixturePrimary },
    { x: cx - dir * 0.65, y: 0.48, z: cz + 1.9, w: 1.65, h: 0.92, d: 1.45, color: fixturePrimary }
  ];

  const merged = buildMergedBlockoutGeometry(specs);
  shopProxyGeoCache.set(cacheKey, merged);
  return merged;
}

function getWinMartChunkSpecs(chunkId: WinMartChunkId): BlockoutBoxSpec[] {
  switch (chunkId) {
    case 'front-checkouts':
      return [
        // 3 Red Interactive Checkout Lanes (#24, #23, #22 at lz = 13.05)
        ...([-3.45, 0.0, 3.45] as const).flatMap((lx): BlockoutBoxSpec[] => [
          { x: lx, y: 0.47, z: 13.05, w: 1.15, h: 0.92, d: 2.25, color: '#d81e2c' },
          { x: lx, y: 0.96, z: 13.05, w: 1.18, h: 0.06, d: 2.28, color: '#2d333b' },
          { x: lx - 0.35, y: 1.32, z: 12.65, w: 0.38, h: 0.42, d: 0.32, color: '#e2e8f0' }
        ]),
        // Shopping Cart & Red Rolling Basket Bay (localX ≈ 7.2, localZ ≈ 12.1)
        { x: 7.2, y: 0.48, z: 12.1, w: 1.85, h: 0.92, d: 1.15, color: '#cbd5e1' },
        { x: 8.35, y: 0.34, z: 12.18, w: 0.85, h: 0.66, d: 0.65, color: '#dc2626' }
      ];

    case 'fresh-produce':
      return [
        // Woven Apple & Veggie Islands (`lx = -8.6, lz = 17.6 & 22.4`)
        { x: -8.6, y: 0.52, z: 17.6, w: 1.85, h: 1.02, d: 3.35, color: '#c49662' },
        { x: -8.6, y: 1.10, z: 17.6, w: 1.70, h: 0.18, d: 3.10, color: '#d93829' },
        { x: -8.6, y: 0.52, z: 22.4, w: 1.85, h: 1.02, d: 3.35, color: '#b98b58' },
        { x: -8.6, y: 1.10, z: 22.4, w: 1.70, h: 0.18, d: 3.10, color: '#4d9e45' },
        // Center Mama Hy Red Festive Promo Island (`lx = 0.1, lz = 17.95`)
        { x: 0.1, y: 0.54, z: 17.95, w: 2.15, h: 1.06, d: 2.15, color: '#d81e2c' },
        { x: 0.1, y: 1.28, z: 17.95, w: 1.55, h: 0.44, d: 1.55, color: '#facc15' },
        // Tropical Fruit Stall (`lx = 8.5, lz = 17.85`) + Concourse Fresh Low Shelf (`lx = 13.75, lz = 14.8`)
        { x: 8.5, y: 0.52, z: 17.85, w: 1.80, h: 1.02, d: 2.85, color: '#c89b66' },
        { x: 8.5, y: 1.08, z: 17.85, w: 1.65, h: 0.18, d: 2.65, color: '#eab308' },
        { x: 13.75, y: 0.46, z: 14.8, w: 0.88, h: 0.92, d: 4.5, color: '#d6cfc2' }
      ];

    case 'west-chillers':
      return [
        // West Wall Chilled Showcases (`lx = -13.86, lz = 15.1, 19.6, 25.2`) & MEATDeli (`lz = 31.8`)
        ...([15.1, 19.6, 25.2] as const).flatMap((lz): BlockoutBoxSpec[] => [
          { x: -13.86, y: 1.22, z: lz, w: 0.82, h: 2.42, d: 4.2, color: '#c8d7e3' },
          { x: -13.84, y: 2.34, z: lz, w: 0.86, h: 0.24, d: 4.24, color: '#d81e2c' }
        ]),
        { x: -13.68, y: 0.68, z: 31.8, w: 1.15, h: 1.34, d: 7.5, color: '#d81e2c' },
        { x: -13.62, y: 1.48, z: 31.8, w: 1.05, h: 0.32, d: 7.4, color: '#dbeafe' },
        // 3 Waist-High White Sanaky Chest Freezers (`lx = -8.6, lz = 27.45, 30.55, 33.65`)
        ...([27.45, 30.55, 33.65] as const).map((lz): BlockoutBoxSpec => ({
          x: -8.6,
          y: 0.48,
          z: lz,
          w: 1.45,
          h: 0.94,
          d: 2.25,
          color: '#eff6ff'
        }))
      ];

    case 'aisles-front':
      return ([-3.4, 0.6, 4.6, 8.8] as const).flatMap((gx, idx): BlockoutBoxSpec[] => [
        { x: gx, y: 1.06, z: 24.4, w: 1.05, h: 2.08, d: 4.25, color: '#949eab' },
        { x: gx, y: 2.16, z: 24.4, w: 1.08, h: 0.28, d: 4.28, color: '#fdf3c4' },
        {
          x: gx,
          y: 1.18,
          z: 24.4,
          w: 1.10,
          h: 1.35,
          d: 3.95,
          color: idx % 2 === 0 ? '#dc6843' : '#3b82c4'
        }
      ]);

    case 'aisles-rear':
      return [
        ...([-3.4, 0.6, 4.6, 8.8] as const).flatMap((gx, idx): BlockoutBoxSpec[] => [
          { x: gx, y: 1.06, z: 31.6, w: 1.05, h: 2.08, d: 4.25, color: '#949eab' },
          { x: gx, y: 2.16, z: 31.6, w: 1.08, h: 0.28, d: 4.28, color: '#fdf3c4' },
          {
            x: gx,
            y: 1.18,
            z: 31.6,
            w: 1.10,
            h: 1.35,
            d: 3.95,
            color: idx % 2 === 0 ? '#eab308' : '#2ea068'
          }
        ]),
        // 2 North Concourse Low Open Shelves (`lx = 13.75, lz = 28.4 & 33.8`)
        { x: 13.75, y: 0.46, z: 28.4, w: 0.88, h: 0.92, d: 4.35, color: '#d6cfc2' },
        { x: 13.75, y: 0.46, z: 33.8, w: 0.88, h: 0.92, d: 4.35, color: '#cbd5e1' }
      ];

    case 'rear-deli':
      return [
        // Deep Rear Curved MEATDeli (`lx = -8.4, lz = 37.95`) + 2 Tall Chilled Wall Showcases (`lx = 0.4 & 8.6, lz = 38.25`)
        { x: -8.4, y: 0.68, z: 37.95, w: 8.1, h: 1.34, d: 1.15, color: '#d81e2c' },
        { x: -8.4, y: 1.48, z: 37.90, w: 8.0, h: 0.32, d: 1.05, color: '#dbeafe' },
        { x: 0.4, y: 1.22, z: 38.25, w: 7.3, h: 2.42, d: 0.82, color: '#c8d7e3' },
        { x: 0.4, y: 2.34, z: 38.22, w: 7.34, h: 0.24, d: 0.86, color: '#d81e2c' },
        { x: 8.6, y: 1.22, z: 38.25, w: 7.1, h: 2.42, d: 0.82, color: '#c8d7e3' },
        { x: 8.6, y: 2.34, z: 38.22, w: 7.14, h: 0.24, d: 0.86, color: '#eab308' }
      ];
  }
}

/**
 * 1-Draw-Call Merged Procedural Blockout Proxy for a single WinMart Spatial Sub-Chunk.
 */
export function getMergedWinMartChunkBlockoutGeometry(chunkId: WinMartChunkId): THREE.BufferGeometry {
  const existing = winmartChunkProxyGeoCache.get(chunkId);
  if (existing) return existing;
  const merged = buildMergedBlockoutGeometry(getWinMartChunkSpecs(chunkId));
  winmartChunkProxyGeoCache.set(chunkId, merged);
  return merged;
}

/**
 * 1-Draw-Call Merged Procedural Blockout Proxy for the entire WinMart Supermarket (> 38m away).
 */
export function getMergedFullWinMartBlockoutGeometry(): THREE.BufferGeometry {
  if (fullWinMartProxyGeo) return fullWinMartProxyGeo;
  const allSpecs: BlockoutBoxSpec[] = [
    // Floor, South covered ceiling, backing walls, and red WinMart portal beam
    { x: 0, y: 0.014, z: 24.5, w: 28.6, h: 0.02, d: 28.4, color: '#eceae4' },
    { x: -6.05, y: 5.34, z: 24.5, w: 16.7, h: 0.08, d: 28.5, color: '#e4e7ec' },
    { x: -14.4, y: 1.92, z: 25.0, w: 0.26, h: 3.84, d: 23.8, color: '#f1efe9' },
    { x: -14.22, y: 3.36, z: 25.0, w: 0.06, h: 0.62, d: 23.5, color: '#f2e205' },
    { x: -0.2, y: 1.92, z: 38.8, w: 26.4, h: 3.84, d: 0.26, color: '#f1efe9' },
    { x: -0.2, y: 3.38, z: 38.62, w: 26.1, h: 0.70, d: 0.06, color: '#f2e205' },
    { x: 0, y: 4.02, z: 10.16, w: 27.8, h: 0.82, d: 0.46, color: '#e61626' },
    ...getWinMartChunkSpecs('front-checkouts'),
    ...getWinMartChunkSpecs('fresh-produce'),
    ...getWinMartChunkSpecs('west-chillers'),
    ...getWinMartChunkSpecs('aisles-front'),
    ...getWinMartChunkSpecs('aisles-rear'),
    ...getWinMartChunkSpecs('rear-deli')
  ];
  fullWinMartProxyGeo = buildMergedBlockoutGeometry(allSpecs);
  return fullWinMartProxyGeo;
}
