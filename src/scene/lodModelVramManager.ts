import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  fetchBinaryWithLocalCache,
  fetchJsonWithLocalCache,
  markSharedGpuAsset
} from './staticModelLocalCache';
import { liveLodCameraState, type MallFloorTarget } from './MallLodEngine';

export type LodTierLevel = 0 | 1 | 2;

export type LodModelAssetId =
  // Shared Mall Assets
  | 'shared/table'
  | 'shared/chair'
  | 'shared/cabinet'
  | 'shared/shelf'
  | 'shared/signboard'
  | 'shared/perimeter_wall'
  | 'shared/planter'
  | 'shared/partition'
  | 'shared/picture_frame'
  | 'shared/machine_atm'
  | 'shared/machine_massage'
  | 'shared/npc_sales'
  | 'shared/npc_pg'
  | 'shared/npc_customer'
  | 'shared/npc_security_guard'
  | 'shared/vnd_500k_note'
  // BBQ
  | 'bbq/bbq_grill_table'
  | 'bbq/bbq_shoji_booth'
  | 'bbq/bbq_exhaust_hood'
  // Highlands Coffee
  | 'highlands/cafe_bar_counter'
  | 'highlands/cafe_round_table'
  | 'highlands/cafe_espresso_machine'
  // Bakery & Gelato
  | 'bakery/bakery_gelato_case'
  | 'bakery/bakery_bread_rack'
  // Sport Pavilion
  | 'sport/sport_treadmill'
  | 'sport/sport_bench_rack'
  | 'sport/sport_spin_bike'
  | 'sport/sport_scooter'
  // Uniqlo
  | 'uniqlo/uniqlo_rack'
  | 'uniqlo/uniqlo_display_table'
  // Canifa
  | 'canifa/canifa_wall_shelf'
  | 'canifa/canifa_island_table'
  // Beauty Salon
  | 'salon/salon_styling_chair'
  | 'salon/salon_shampoo_bed'
  | 'salon/salon_mirror_vanity'
  // Vascara
  | 'vascara/vascara_pedestal'
  | 'vascara/vascara_wall_display'
  // Kim Dung Jewelry & Watch
  | 'kimdung/jewelry_glass_vitrine'
  | 'kimdung/watch_showcase_cabinet'
  // WinMart Supermarket
  | 'winmart/winmart_gondola_shelf'
  | 'winmart/winmart_chiller_cabinet'
  | 'winmart/winmart_checkout_counter'
  | 'winmart/winmart_produce_island'
  // Vehicle Showroom
  | 'showroom/vehicle_tucson_suv'
  | 'showroom/vehicle_vinfast_scooter'
  | 'showroom/showroom_plinth';

export interface LodAssetManifestEntry {
  id: LodModelAssetId;
  folder: string;
  name: string;
  category: string;
  lods: [string, string, string];
  bytes: [number, number, number];
  triangles: [number, number, number];
}

export interface LodAssetManifest {
  version: number;
  baseUrl: string;
  lodThresholdsMeters: {
    lod0Far: number;
    lod1Mid: number;
    lod2Near: number;
  };
  totalAssets: number;
  totalGlbFiles: number;
  totalBytes: number;
  assets: Record<LodModelAssetId, LodAssetManifestEntry>;
}

const MANIFEST_URL = '/assets/images/models/manifest.json';
const VRAM_EVICT_GRACE_MS = 2600;
const MAX_GLB_PARSES_PER_FRAME = 4;

let cachedManifest: LodAssetManifest | null = null;
let manifestPromise: Promise<LodAssetManifest | null> | null = null;

// Single shared GLTFLoader instance (zero allocation per parse)
const sharedGlbLoader = new GLTFLoader();

type ReadyCallback = (prototypeScene: THREE.Group) => void;

interface ResidentVramEntry {
  key: string;
  assetId: LodModelAssetId;
  tier: LodTierLevel;
  url: string;
  prototypeScene: THREE.Group | null;
  refCount: number;
  loading: boolean;
  callbacks: Set<ReadyCallback>;
  evictTimer: ReturnType<typeof setTimeout> | null;
}

const vramPool = new Map<string, ResidentVramEntry>();

interface QueuedParseTask {
  entry: ResidentVramEntry;
  priorityDist: number;
}

const parseQueue: QueuedParseTask[] = [];
const queuedKeys = new Set<string>();

let preloadedBinaryCount = 0;
let totalManifestBinaryCount = 0;
let totalVramEvictions = 0;

function makeKey(assetId: LodModelAssetId, tier: LodTierLevel): string {
  return `${assetId}#lod${tier}`;
}

export function resolveLodModelUrl(assetId: LodModelAssetId, tier: LodTierLevel): string {
  const fromManifest = cachedManifest?.assets?.[assetId]?.lods?.[tier];
  if (fromManifest) return fromManifest;
  // Deterministic fallback path matching /public/assets/images/models/<folder>/<name>_lod<tier>.glb
  return `/assets/images/models/${assetId}_lod${tier}.glb`;
}

export async function loadLodAssetManifest(): Promise<LodAssetManifest | null> {
  if (cachedManifest) return cachedManifest;
  if (!manifestPromise) {
    manifestPromise = fetchJsonWithLocalCache<LodAssetManifest>(MANIFEST_URL)
      .then((m) => {
        cachedManifest = m;
        totalManifestBinaryCount = m?.totalGlbFiles ?? 0;
        return m;
      })
      .catch(() => null);
  }
  return manifestPromise;
}

/**
 * Downloads manifest.json and preloads ALL pre-generated 3D .glb LOD binaries into
 * Local Device IndexedDB + RAM binary cache during startup loading — WITHOUT uploading
 * any geometry/material into GPU VRAM until an object enters the player's distance band.
 */
export async function preloadLodAssetManifestAndBinaries(
  onProgress?: (completed: number, total: number) => void
): Promise<{ loaded: number; total: number }> {
  const manifest = await loadLodAssetManifest();
  if (!manifest || !manifest.assets) {
    return { loaded: 0, total: 0 };
  }

  // Prioritize LOD0 (tiny blockouts) first, then LOD1 (mid), then LOD2 (full detail)
  const urlsByPriority: string[] = [];
  const entries = Object.values(manifest.assets);
  for (const tier of [0, 1, 2] as const) {
    for (const item of entries) {
      if (item.lods?.[tier]) {
        urlsByPriority.push(item.lods[tier]);
      }
    }
  }

  const total = urlsByPriority.length;
  totalManifestBinaryCount = total;
  let completed = 0;
  let cursor = 0;
  const concurrency = 10;

  async function worker() {
    while (cursor < urlsByPriority.length) {
      const idx = cursor++;
      const url = urlsByPriority[idx];
      try {
        await fetchBinaryWithLocalCache(url, 3);
      } catch {
        // Non-fatal: individual model will retry on-demand if ever missed
      } finally {
        completed++;
        preloadedBinaryCount = Math.max(preloadedBinaryCount, completed);
        if (onProgress && (completed % 6 === 0 || completed === total)) {
          onProgress(completed, total);
        }
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, total) }, () => worker())
  );

  return { loaded: completed, total };
}

function disposePrototypeGpuResources(root: THREE.Group): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m && !disposedMats.has(m)) {
        disposedMats.add(m);
        m.dispose();
      }
    }
  });
}

function parseEntryNow(entry: ResidentVramEntry): void {
  if (entry.refCount <= 0) {
    entry.loading = false;
    return;
  }

  fetchBinaryWithLocalCache(entry.url, 3)
    .then(({ buffer }) => {
      if (entry.refCount <= 0) {
        entry.loading = false;
        return;
      }
      // GLTFLoader.parse does not mutate buffer, pass slice only if detached
      const safeBuf = buffer.byteLength > 0 ? buffer : new ArrayBuffer(0);
      sharedGlbLoader.parse(
        safeBuf,
        '/',
        (gltf) => {
          entry.loading = false;
          const sceneRoot = gltf.scene;
          sceneRoot.name = `lod-proto-${entry.key}`;
          sceneRoot.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            // Mark GPU buffers as pool-managed so external sweeps never dispose active shared assets
            markSharedGpuAsset(mesh.geometry);
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (m) markSharedGpuAsset(m);
            }
          });

          if (entry.refCount <= 0) {
            disposePrototypeGpuResources(sceneRoot);
            vramPool.delete(entry.key);
            return;
          }

          entry.prototypeScene = sceneRoot;
          for (const cb of entry.callbacks) {
            cb(sceneRoot);
          }
          entry.callbacks.clear();
        },
        () => {
          entry.loading = false;
          entry.callbacks.clear();
        }
      );
    })
    .catch(() => {
      entry.loading = false;
      entry.callbacks.clear();
    });
}

/**
 * Called once per frame by `<LodVramBudgetPump />` to upload queued .glb meshes to GPU VRAM
 * in near-to-far priority order within a strict per-frame budget (preventing frame hitches).
 */
export function flushLodVramParseBudget(maxPerFrame = MAX_GLB_PARSES_PER_FRAME): void {
  if (parseQueue.length === 0) return;

  // Sort closest objects first so what the player is walking toward uploads immediately
  if (parseQueue.length > 1) {
    parseQueue.sort((a, b) => a.priorityDist - b.priorityDist);
  }

  let budget = maxPerFrame;
  while (budget > 0 && parseQueue.length > 0) {
    const task = parseQueue.shift()!;
    queuedKeys.delete(task.entry.key);
    if (task.entry.refCount <= 0 || task.entry.prototypeScene) {
      task.entry.loading = false;
      continue;
    }
    parseEntryNow(task.entry);
    budget--;
  }
}

/**
 * Acquires a shared GPU-resident LOD model prototype for `(assetId, tier)`.
 * Returns immediately if already resident in VRAM; otherwise queues an on-demand local-cache
 * `.glb` parse prioritized by `priorityDist` and invokes `onReady`.
 */
export function acquireLodModelPrototype(
  assetId: LodModelAssetId,
  tier: LodTierLevel,
  priorityDist: number,
  onReady: ReadyCallback
): THREE.Group | null {
  const key = makeKey(assetId, tier);
  let entry = vramPool.get(key);

  if (!entry) {
    entry = {
      key,
      assetId,
      tier,
      url: resolveLodModelUrl(assetId, tier),
      prototypeScene: null,
      refCount: 0,
      loading: false,
      callbacks: new Set(),
      evictTimer: null
    };
    vramPool.set(key, entry);
  }

  if (entry.evictTimer) {
    clearTimeout(entry.evictTimer);
    entry.evictTimer = null;
  }

  entry.refCount++;

  if (entry.prototypeScene) {
    return entry.prototypeScene;
  }

  entry.callbacks.add(onReady);

  if (!entry.loading) {
    entry.loading = true;
    // Ultra-tiny LOD 0 blockouts (~2 KB) or very close objects parse immediately; others queue by distance
    if (tier === 0 || priorityDist <= 9.0) {
      parseEntryNow(entry);
    } else if (!queuedKeys.has(key)) {
      queuedKeys.add(key);
      parseQueue.push({ entry, priorityDist });
    }
  }

  return null;
}

/**
 * Releases one reference to `(assetId, tier)`. When no visible scene object uses this tier,
 * its WebGL BufferGeometries & Materials are actively disposed from GPU VRAM after a brief
 * anti-thrash grace window while keeping the .glb bytes warm in local IndexedDB/RAM cache.
 */
export function releaseLodModelPrototype(
  assetId: LodModelAssetId,
  tier: LodTierLevel,
  onReady?: ReadyCallback
): void {
  const key = makeKey(assetId, tier);
  const entry = vramPool.get(key);
  if (!entry) return;

  if (onReady) {
    entry.callbacks.delete(onReady);
  }
  entry.refCount = Math.max(0, entry.refCount - 1);

  if (entry.refCount === 0 && !entry.evictTimer) {
    entry.evictTimer = setTimeout(() => {
      entry.evictTimer = null;
      if (entry.refCount === 0) {
        if (entry.prototypeScene) {
          disposePrototypeGpuResources(entry.prototypeScene);
          entry.prototypeScene = null;
          totalVramEvictions++;
        }
        vramPool.delete(key);
      }
    }, VRAM_EVICT_GRACE_MS);
  }
}

/**
 * Creates a lightweight visual instance clone sharing the resident GPU BufferGeometries
 * and Materials of `prototypeScene` (zero duplicate GPU VRAM allocation!).
 */
export function createSharedLodInstance(
  prototypeScene: THREE.Group,
  tier: LodTierLevel,
  castShadowAtLod2 = true,
  tintHex?: string
): THREE.Group {
  const instance = prototypeScene.clone(true);
  const enableShadow = tier === 2 && castShadowAtLod2;
  const tintColor = tintHex ? new THREE.Color(tintHex) : null;

  instance.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = enableShadow;
    mesh.receiveShadow = tier >= 1;
    // Share geometry directly; only clone material if explicit per-instance tint is requested
    if (tintColor && mesh.material && !Array.isArray(mesh.material)) {
      const clonedMat = mesh.material.clone() as THREE.MeshStandardMaterial;
      if (clonedMat.color) {
        clonedMat.color.lerp(tintColor, 0.42);
      }
      clonedMat.userData.__instanceClonedMat = true;
      mesh.material = clonedMat;
    }
  });

  return instance;
}

/**
 * Disposes only per-instance cloned tinted materials (never touches shared resident VRAM buffers).
 */
export function disposeSharedLodInstance(instance: THREE.Group | null): void {
  if (!instance) return;
  instance.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m?.userData?.__instanceClonedMat) {
        m.dispose();
      }
    }
  });
}

export type PropLodDecision = {
  tier: LodTierLevel | null; // null = evicted from VRAM (> evictDist or far behind)
  dist: number;
};

/**
 * Distance + direction + floor LOD selector with smooth hysteresis:
 * - <= nearDist (default 10.5m) or inside same active zone -> LOD 2 (100% full detail + shadows/lighting)
 * - nearDist .. midDist (default 10.5m..20m)               -> LOD 1 (beveled/rounded colored mid-detail)
 * - midDist .. evictDist (default 20m..46m)                -> LOD 0 (ultra-light geometric blockout)
 * - > evictDist or far behind player or other floor        -> null  (evict from VRAM)
 */
export function evaluatePropLodTier(
  worldX: number,
  worldZ: number,
  floor: MallFloorTarget,
  currentTier: LodTierLevel | null,
  nearDist = 10.5,
  midDist = 20.0,
  evictDist = 48.0
): PropLodDecision {
  const isOtherFloor = floor !== 'both' && floor !== liveLodCameraState.activeFloor;
  const dx = worldX - liveLodCameraState.ax;
  const dz = worldZ - liveLodCameraState.az;
  const dist = Math.hypot(dx, dz);

  if (isOtherFloor) {
    return { tier: dist <= 28.0 ? 0 : null, dist };
  }

  // Hysteresis margins prevent flickering at distance boundaries
  const nearThresh = currentTier === 2 ? nearDist + 1.8 : nearDist;
  const midThresh = currentTier !== null && currentTier >= 1 ? midDist + 2.2 : midDist;
  const evictThresh = currentTier !== null ? evictDist + 3.5 : evictDist;

  if (dist > evictThresh) {
    return { tier: null, dist };
  }

  // Behind-player downgrade to save VRAM & draw calls
  if (dist > 11.0) {
    const dirX = liveLodCameraState.isMoving
      ? liveLodCameraState.moveDirX
      : liveLodCameraState.fwdX;
    const dirZ = liveLodCameraState.isMoving
      ? liveLodCameraState.moveDirZ
      : liveLodCameraState.fwdZ;
    const dot = (dx * dirX + dz * dirZ) / (dist || 1);
    if (dot < -0.35) {
      // Far behind -> evict; moderately behind -> drop to ultra-light LOD 0
      return { tier: dist > 24.0 ? null : 0, dist };
    }
  }

  if (dist <= nearThresh) return { tier: 2, dist };
  if (dist <= midThresh) return { tier: 1, dist };
  return { tier: 0, dist };
}

export function getLodVramStats() {
  let residentLod0 = 0;
  let residentLod1 = 0;
  let residentLod2 = 0;
  for (const e of vramPool.values()) {
    if (!e.prototypeScene) continue;
    if (e.tier === 0) residentLod0++;
    else if (e.tier === 1) residentLod1++;
    else residentLod2++;
  }
  return {
    preloadedBinaries: preloadedBinaryCount,
    totalBinaries: totalManifestBinaryCount,
    residentLod0,
    residentLod1,
    residentLod2,
    queuedParses: parseQueue.length,
    totalVramEvictions
  };
}
