import * as THREE from 'three';
import {
  fetchBinaryWithLocalCache,
  fetchJsonWithLocalCache,
  markSharedGpuAsset
} from './staticModelLocalCache';
import { getSharedCompressedGLTFLoader, getSharedDracoLoader } from './gltfCompressionRuntime';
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

const MANIFEST_URL = '/assets/Tang1/images/models/manifest.json';
const VRAM_EVICT_GRACE_MS = 11000;
const MAX_GLB_PARSES_PER_FRAME = 3;
const MAX_GLB_PARSE_BUDGET_MS = 2.0;

let cachedManifest: LodAssetManifest | null = null;
let manifestPromise: Promise<LodAssetManifest | null> | null = null;
let backgroundPrefetchStarted = false;

// Single shared Draco + KTX2 + Meshopt compressed GLTFLoader instance (WebWorker decoded!)
const sharedGlbLoader = getSharedCompressedGLTFLoader();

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
  // Deterministic fallback path matching /public/assets/Tang1/images/models/<folder>/<name>_lod<tier>.glb
  return `/assets/Tang1/images/models/${assetId}_lod${tier}.glb`;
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
 * Non-blocking background Draco/KTX2 `.glb` streamer:
 * Pre-warms tiny LOD0 binaries quickly during startup and continues streaming LOD1 & LOD2
 * compressed `.glb` binaries silently in idle slices during gameplay so startup never stalls
 * and active WebGL frames never drop below 60 FPS.
 */
export async function preloadLodAssetManifestAndBinaries(
  onProgress?: (completed: number, total: number) => void
): Promise<{ loaded: number; total: number }> {
  getSharedDracoLoader();
  const manifest = await loadLodAssetManifest();
  if (!manifest || !manifest.assets) {
    return { loaded: 0, total: 0 };
  }

  const entries = Object.values(manifest.assets);
  const lod0Urls: string[] = [];
  const backgroundUrls: string[] = [];

  for (const item of entries) {
    if (item.lods?.[0]) lod0Urls.push(item.lods[0]);
  }
  for (const tier of [1, 2] as const) {
    for (const item of entries) {
      if (item.lods?.[tier]) backgroundUrls.push(item.lods[tier]);
    }
  }

  const total = lod0Urls.length + backgroundUrls.length;
  totalManifestBinaryCount = total;
  let completed = 0;

  // Phase A: Quickly warm ultra-compact Draco LOD0 binaries (~1-3 KB each)
  let c0 = 0;
  const warmWorkerCount = Math.min(8, lod0Urls.length);
  await Promise.all(
    Array.from({ length: warmWorkerCount }, async () => {
      while (c0 < lod0Urls.length) {
        const idx = c0++;
        try {
          await fetchBinaryWithLocalCache(lod0Urls[idx], 2);
        } catch {
          // On-demand fallback
        } finally {
          completed++;
          preloadedBinaryCount = Math.max(preloadedBinaryCount, completed);
          if (onProgress && (completed % 6 === 0 || completed === lod0Urls.length)) {
            onProgress(completed, lod0Urls.length);
          }
        }
      }
    })
  );

  // Phase B: Continue streaming Draco LOD1 & LOD2 `.glb` binaries in background idle slices!
  if (!backgroundPrefetchStarted && backgroundUrls.length > 0) {
    backgroundPrefetchStarted = true;
    const yieldIdle = (): Promise<void> =>
      new Promise((resolve) => {
        if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
          (
            window as Window & {
              requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
            }
          ).requestIdleCallback(() => resolve(), { timeout: 120 });
        } else {
          setTimeout(resolve, 22);
        }
      });

    let bgCursor = 0;
    const bgWorker = async () => {
      while (bgCursor < backgroundUrls.length) {
        // Pause Floor 1 Mall background prefetch completely when stepped onto Floor 4 or inside an Apartment!
        if (liveLodCameraState.activeFloor === 4 || liveLodCameraState.isInsideVillaApartment) {
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }
        // Yield whenever active nearby .glb parses are queued on the WebWorker pool
        if (parseQueue.length > 0) {
          await new Promise((r) => setTimeout(r, 45));
          continue;
        }
        await yieldIdle();
        const idx = bgCursor++;
        if (idx >= backgroundUrls.length) break;
        try {
          await fetchBinaryWithLocalCache(backgroundUrls[idx], 2);
        } catch {
          // Retried on demand if needed
        } finally {
          preloadedBinaryCount = Math.min(total, preloadedBinaryCount + 1);
        }
      }
    };
    for (let w = 0; w < 2; w++) {
      void bgWorker();
    }
  }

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
 * Time-sliced & predictive-distance-sorted `.glb` Draco/KTX2 decode pump:
 * Dispatches at most `maxPerFrame` tasks within `MAX_GLB_PARSE_BUDGET_MS` (2.0ms) per frame,
 * dynamically prioritizing models closest to the player's predicted trajectory while
 * immediately cancelling stale entries that left range (`refCount <= 0`).
 */
export function flushLodVramParseBudget(
  maxPerFrame = MAX_GLB_PARSES_PER_FRAME,
  maxBudgetMs = MAX_GLB_PARSE_BUDGET_MS
): void {
  if (parseQueue.length === 0) return;

  const startMs = performance.now();

  // Sort closest predictive-distance objects first so approaching props hot-swap first
  if (parseQueue.length > 1) {
    parseQueue.sort((a, b) => a.priorityDist - b.priorityDist);
  }

  let dispatched = 0;
  while (dispatched < maxPerFrame && parseQueue.length > 0) {
    if (dispatched > 0 && performance.now() - startMs >= maxBudgetMs) {
      break;
    }
    const task = parseQueue.shift()!;
    queuedKeys.delete(task.entry.key);
    if (task.entry.refCount <= 0 || task.entry.prototypeScene) {
      task.entry.loading = false;
      continue;
    }
    parseEntryNow(task.entry);
    dispatched++;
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
    // Always route through the time-sliced priority queue (closest predictive distance first!)
    // so dozens of simultaneous mounts NEVER burst-decode on the same animation frame!
    if (!queuedKeys.has(key)) {
      queuedKeys.add(key);
      parseQueue.push({ entry, priorityDist });
    }
  } else if (queuedKeys.has(key)) {
    // Refresh predictive priority if the player is moving closer to an already-queued asset
    for (let i = 0; i < parseQueue.length; i++) {
      if (parseQueue[i].entry === entry && priorityDist < parseQueue[i].priorityDist) {
        parseQueue[i].priorityDist = priorityDist;
        break;
      }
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
  nearDist = 18.0,
  midDist = 34.0,
  evictDist = 64.0
): PropLodDecision {
  const isOtherFloor = floor !== 'both' && floor !== liveLodCameraState.activeFloor;
  const dxCur = worldX - liveLodCameraState.ax;
  const dzCur = worldZ - liveLodCameraState.az;
  const distCur = Math.hypot(dxCur, dzCur);
  // Predictive velocity lookahead (`axPred, azPred`) starts streaming `.glb` models ~1.2s before arrival!
  const dxPred = worldX - liveLodCameraState.axPred;
  const dzPred = worldZ - liveLodCameraState.azPred;
  const distPred = Math.hypot(dxPred, dzPred);
  const dist = Math.min(distCur, distPred);
  const dx = dxCur;
  const dz = dzCur;

  if (isOtherFloor) {
    return { tier: null, dist };
  }

  // Hysteresis margins prevent flickering at distance boundaries
  const nearThresh = currentTier === 2 ? nearDist + 3.0 : nearDist;
  const midThresh = currentTier !== null && currentTier >= 1 ? midDist + 4.0 : midDist;
  const evictThresh = currentTier !== null ? evictDist + 5.0 : evictDist;

  if (dist > evictThresh) {
    return { tier: null, dist };
  }

  // Behind-player downgrade to save VRAM & draw calls (only when well away behind player)
  if (dist > 18.0) {
    const dirX = liveLodCameraState.isMoving
      ? liveLodCameraState.moveDirX
      : liveLodCameraState.fwdX;
    const dirZ = liveLodCameraState.isMoving
      ? liveLodCameraState.moveDirZ
      : liveLodCameraState.fwdZ;
    const dot = (dx * dirX + dz * dirZ) / (dist || 1);
    if (dot < -0.35) {
      // Far behind -> evict; moderately behind -> drop to ultra-light LOD 0
      return { tier: dist > 36.0 ? null : 0, dist };
    }
  }

  if (dist <= nearThresh) return { tier: 2, dist };
  if (dist <= midThresh) return { tier: 1, dist };
  return { tier: 0, dist };
}

export function purgeInactiveFloorLodVram(): number {
  // 1. Drop queued parse tasks whose consumers already unmounted (other floors)
  for (let i = parseQueue.length - 1; i >= 0; i--) {
    const task = parseQueue[i];
    if (task.entry.refCount <= 0) {
      queuedKeys.delete(task.entry.key);
      task.entry.loading = false;
      task.entry.callbacks.clear();
      parseQueue.splice(i, 1);
    }
  }

  // 2. Immediately dispose GPU BufferGeometries & Materials for all zero-ref GLB prototypes
  let evicted = 0;
  for (const [key, entry] of vramPool.entries()) {
    if (entry.refCount > 0) continue;
    if (entry.evictTimer) {
      clearTimeout(entry.evictTimer);
      entry.evictTimer = null;
    }
    if (entry.prototypeScene) {
      disposePrototypeGpuResources(entry.prototypeScene);
      entry.prototypeScene = null;
      totalVramEvictions++;
      evicted++;
    }
    entry.callbacks.clear();
    vramPool.delete(key);
  }
  return evicted;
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
