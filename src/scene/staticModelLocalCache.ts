import { createElement, useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const DB_NAME = 'aeon-mall-static-3d-cache';
const DB_VERSION = 2;
const STORE_MODELS = 'staticModels';
const STORE_TEXTURES = 'staticTextures';
const STORE_BINARIES = 'staticBinaryFiles';
const CACHE_SCHEMA_VERSION = 'v32-2026-kjjm-sculpted-nose-fish-table-creatures';

/**
 * Compact binary representation of a pre-baked static 3D model chunk
 * stored in local device IndexedDB for ultra-fast re-hydration on zone re-entry & reloads.
 */
export interface BakedMaterialSpec {
  kind: 'standard' | 'basic';
  color: number;
  roughness: number;
  metalness: number;
  emissive: number;
  emissiveIntensity: number;
  transparent: boolean;
  opacity: number;
  depthWrite: boolean;
  side: THREE.Side;
  toneMapped: boolean;
}

export interface BakedStaticChunk {
  materialKey: string;
  material: BakedMaterialSpec;
  position: ArrayBuffer;
  normal?: ArrayBuffer;
  uv?: ArrayBuffer;
  index?: ArrayBuffer;
  indexIsUint32?: boolean;
}

export interface BakedStaticModelRecord {
  key: string;
  schemaVersion: string;
  savedAt: number;
  sourceMeshCount: number;
  chunks: BakedStaticChunk[];
}

interface CachedTextureRecord {
  key: string;
  schemaVersion: string;
  savedAt: number;
  blob: Blob;
}

interface CachedBinaryRecord {
  key: string;
  schemaVersion: string;
  savedAt: number;
  buffer: ArrayBuffer;
}

// ============================================================================
// 1. LOCAL DEVICE INDEXEDDB STORAGE LAYER (Non-blocking, graceful fallback)
// ============================================================================

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryModelCache = new Map<string, BakedStaticModelRecord>();
const memoryBlobCache = new Map<string, Blob>();
const memoryBinaryCache = new Map<string, ArrayBuffer>();

function openStaticCacheDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_MODELS)) {
          db.createObjectStore(STORE_MODELS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_TEXTURES)) {
          db.createObjectStore(STORE_TEXTURES, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_BINARIES)) {
          db.createObjectStore(STORE_BINARIES, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openStaticCacheDB();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut<T>(storeName: string, record: T): Promise<void> {
  const db = await openStaticCacheDB();
  if (!db) return;
  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ============================================================================
// 2. SAFE SHARED-ASSET TAGGING & GPU VRAM DISPOSAL
// ============================================================================

/** Marks a texture, geometry, or material as globally shared so zone eviction never disposes it. */
export function markSharedGpuAsset<
  T extends THREE.Texture | THREE.BufferGeometry | THREE.Material
>(asset: T): T {
  asset.userData = { ...(asset.userData ?? {}), __sharedAsset: true };
  return asset;
}

function isSharedGpuAsset(obj: { userData?: Record<string, unknown> } | null | undefined): boolean {
  return Boolean(obj?.userData?.__sharedAsset || obj?.userData?.__keepResident);
}

const MATERIAL_TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'specularMap'
] as const;

/**
 * Actively disposes non-shared geometries, materials, and local textures inside an evicted
 * 3D zone subtree so RAM & GPU VRAM behind the player are genuinely reclaimed without ever
 * corrupting globally shared singletons or triggering WebGL shader errors.
 */
export function safeDisposeDetachedObject3D(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  const disposedGeos = new Set<string>();
  const disposedMats = new Set<string>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    if (mesh.geometry && !isSharedGpuAsset(mesh.geometry) && !disposedGeos.has(mesh.geometry.uuid)) {
      disposedGeos.add(mesh.geometry.uuid);
      mesh.geometry.dispose();
    }

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || isSharedGpuAsset(mat) || disposedMats.has(mat.uuid)) continue;
      disposedMats.add(mat.uuid);
      // Never blindly close or dispose textures here — textures are ref-counted or cached globally
      void MATERIAL_TEXTURE_KEYS;
      mat.dispose();
    }
  });
}

// ============================================================================
// 3. LOCAL STATIC 3D MODEL BAKER & HYDRATOR (Fixed non-moving architecture/props)
// ============================================================================

function serializeMaterialSpec(mat: THREE.Material): { key: string; spec: BakedMaterialSpec } | null {
  if (mat instanceof THREE.MeshStandardMaterial) {
    // Only bake untextured/solid PBR surfaces; textured/special shader meshes remain untouched
    if (
      mat.map ||
      mat.normalMap ||
      mat.roughnessMap ||
      mat.bumpMap ||
      mat.alphaMap ||
      mat.emissiveMap ||
      mat.envMap ||
      mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile
    ) {
      return null;
    }
    const spec: BakedMaterialSpec = {
      kind: 'standard',
      color: mat.color.getHex(),
      roughness: Math.round(mat.roughness * 100) / 100,
      metalness: Math.round(mat.metalness * 100) / 100,
      emissive: mat.emissive.getHex(),
      emissiveIntensity: Math.round(mat.emissiveIntensity * 100) / 100,
      transparent: mat.transparent,
      opacity: Math.round(mat.opacity * 100) / 100,
      depthWrite: mat.depthWrite,
      side: mat.side,
      toneMapped: mat.toneMapped
    };
    const key = `std_${spec.color}_${spec.roughness}_${spec.metalness}_${spec.emissive}_${spec.emissiveIntensity}_${spec.transparent ? 1 : 0}_${spec.opacity}_${spec.depthWrite ? 1 : 0}_${spec.side}_${spec.toneMapped ? 1 : 0}`;
    return { key, spec };
  }
  if (mat instanceof THREE.MeshBasicMaterial) {
    if (mat.map || mat.alphaMap || mat.envMap) return null;
    const spec: BakedMaterialSpec = {
      kind: 'basic',
      color: mat.color.getHex(),
      roughness: 1,
      metalness: 0,
      emissive: 0,
      emissiveIntensity: 0,
      transparent: mat.transparent,
      opacity: Math.round(mat.opacity * 100) / 100,
      depthWrite: mat.depthWrite,
      side: mat.side,
      toneMapped: mat.toneMapped
    };
    const key = `bas_${spec.color}_${spec.transparent ? 1 : 0}_${spec.opacity}_${spec.depthWrite ? 1 : 0}_${spec.side}_${spec.toneMapped ? 1 : 0}`;
    return { key, spec };
  }
  return null;
}

function createMaterialFromSpec(spec: BakedMaterialSpec): THREE.Material {
  if (spec.kind === 'basic') {
    return new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: spec.transparent,
      opacity: spec.opacity,
      depthWrite: spec.depthWrite,
      side: spec.side,
      toneMapped: spec.toneMapped
    });
  }
  return new THREE.MeshStandardMaterial({
    color: spec.color,
    roughness: spec.roughness,
    metalness: spec.metalness,
    emissive: spec.emissive,
    emissiveIntensity: spec.emissiveIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: spec.depthWrite,
    side: spec.side,
    toneMapped: spec.toneMapped
  });
}

function cloneToArrayBuffer(view: ArrayBufferView): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  return copy.buffer;
}

/**
 * Traverses fixed, non-moving meshes inside `sourceGroup`, merges geometries sharing identical
 * material signatures into compact draw-call-reduced static 3D model chunks, and persists the
 * resulting binary buffers into the device's local IndexedDB cache.
 */
export async function bakeStaticGroupToLocalCache(
  cacheKey: string,
  sourceGroup: THREE.Group
): Promise<BakedStaticModelRecord | null> {
  sourceGroup.updateMatrixWorld(true);
  const invRoot = sourceGroup.matrixWorld.clone().invert();
  const buckets = new Map<string, { spec: BakedMaterialSpec; geos: THREE.BufferGeometry[] }>();
  let sourceMeshCount = 0;
  let skippedNonStaticCount = 0;

  sourceGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      skippedNonStaticCount++;
      return;
    }
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      skippedNonStaticCount++;
      return;
    }
    if (mesh.userData?.dynamic || mesh.userData?.occlusionExempt) {
      skippedNonStaticCount++;
      return;
    }
    if (!mesh.geometry || Array.isArray(mesh.material) || !mesh.material) {
      skippedNonStaticCount++;
      return;
    }

    const serialized = serializeMaterialSpec(mesh.material);
    if (!serialized) {
      skippedNonStaticCount++;
      return;
    }

    const posAttr = mesh.geometry.getAttribute('position');
    if (!posAttr || posAttr.count === 0) return;

    const cloned = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    // Strip extra custom attributes so mergeGeometries succeeds cleanly across heterogeneous primitives
    const keepAttrs = new Set(['position', 'normal', 'uv']);
    for (const attrName of Object.keys(cloned.attributes)) {
      if (!keepAttrs.has(attrName)) {
        cloned.deleteAttribute(attrName);
      }
    }
    if (!cloned.getAttribute('normal')) {
      cloned.computeVertexNormals();
    }
    if (!cloned.getAttribute('uv')) {
      const uvs = new Float32Array(cloned.getAttribute('position').count * 2);
      cloned.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }

    const relMatrix = invRoot.clone().multiply(mesh.matrixWorld);
    cloned.applyMatrix4(relMatrix);

    let bucket = buckets.get(serialized.key);
    if (!bucket) {
      bucket = { spec: serialized.spec, geos: [] };
      buckets.set(serialized.key, bucket);
    }
    bucket.geos.push(cloned);
    sourceMeshCount++;
  });

  if (sourceMeshCount < 4 || skippedNonStaticCount > 0) {
    // Cleanup temporary clones — never replace a group if it contains textured decals/posters/dynamic meshes
    buckets.forEach((b) => b.geos.forEach((g) => g.dispose()));
    return null;
  }

  const chunks: BakedStaticChunk[] = [];
  buckets.forEach((bucket, materialKey) => {
    const merged = mergeGeometries(bucket.geos, false);
    bucket.geos.forEach((g) => g.dispose());
    if (!merged) return;

    const pos = merged.getAttribute('position') as THREE.BufferAttribute | undefined;
    const norm = merged.getAttribute('normal') as THREE.BufferAttribute | undefined;
    const uv = merged.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const idx = merged.getIndex();

    if (pos && pos.array instanceof Float32Array) {
      chunks.push({
        materialKey,
        material: bucket.spec,
        position: cloneToArrayBuffer(pos.array),
        normal: norm && norm.array instanceof Float32Array ? cloneToArrayBuffer(norm.array) : undefined,
        uv: uv && uv.array instanceof Float32Array ? cloneToArrayBuffer(uv.array) : undefined,
        index: idx ? cloneToArrayBuffer(idx.array) : undefined,
        indexIsUint32: idx ? idx.array instanceof Uint32Array : false
      });
    }
    merged.dispose();
  });

  if (chunks.length === 0) return null;

  const record: BakedStaticModelRecord = {
    key: cacheKey,
    schemaVersion: CACHE_SCHEMA_VERSION,
    savedAt: Date.now(),
    sourceMeshCount,
    chunks
  };
  memoryModelCache.set(cacheKey, record);
  void idbPut(STORE_MODELS, record);
  return record;
}

export async function loadBakedStaticModelFromLocalCache(
  cacheKey: string
): Promise<BakedStaticModelRecord | null> {
  const mem = memoryModelCache.get(cacheKey);
  if (mem && mem.schemaVersion === CACHE_SCHEMA_VERSION) return mem;

  const disk = await idbGet<BakedStaticModelRecord>(STORE_MODELS, cacheKey);
  if (disk && disk.schemaVersion === CACHE_SCHEMA_VERSION && Array.isArray(disk.chunks) && disk.chunks.length > 0) {
    memoryModelCache.set(cacheKey, disk);
    return disk;
  }
  return null;
}

export function buildGroupFromBakedStaticModel(record: BakedStaticModelRecord): THREE.Group {
  const group = new THREE.Group();
  group.name = `baked-static-${record.key}`;
  for (const chunk of record.chunks) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(chunk.position.slice(0)), 3));
    if (chunk.normal) {
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(chunk.normal.slice(0)), 3));
    } else {
      geo.computeVertexNormals();
    }
    if (chunk.uv) {
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(chunk.uv.slice(0)), 2));
    }
    if (chunk.index) {
      const idxArr = chunk.indexIsUint32
        ? new Uint32Array(chunk.index.slice(0))
        : new Uint16Array(chunk.index.slice(0));
      geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
    }
    geo.computeBoundingSphere();

    const mat = createMaterialFromSpec(chunk.material);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = !chunk.material.transparent && chunk.material.emissiveIntensity <= 0.1;
    mesh.castShadow = false;
    group.add(mesh);
  }
  return group;
}

/**
 * Wraps fixed, non-interactive architectural/furniture children (e.g. static shop fixtures,
 * shelving frames, walls, slabs, columns) so on first mount they are merged into a compact
 * static 3D model and saved to the user's local IndexedDB cache; on subsequent mounts (after
 * behind-player VRAM eviction or game restarts) they re-hydrate directly from local binary
 * buffers in ~1-3ms with drastically fewer draw calls!
 */
export function StaticBakedModelGroup({
  cacheKey,
  children,
  enabled = true
}: {
  cacheKey: string;
  children: ReactNode;
  enabled?: boolean;
}) {
  const sourceRef = useRef<THREE.Group>(null);
  const [bakedGroup, setBakedGroup] = useState<THREE.Group | null>(null);
  const [checkedLocal, setCheckedLocal] = useState<boolean>(!enabled);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let localGroup: THREE.Group | null = null;

    loadBakedStaticModelFromLocalCache(cacheKey).then((rec) => {
      if (cancelled) return;
      if (rec) {
        localGroup = buildGroupFromBakedStaticModel(rec);
        setBakedGroup(localGroup);
      }
      setCheckedLocal(true);
    });

    return () => {
      cancelled = true;
      if (localGroup) {
        safeDisposeDetachedObject3D(localGroup);
      }
    };
  }, [cacheKey, enabled]);

  // If no local cached static model existed yet, bake from mounted JSX once idle
  useEffect(() => {
    if (!enabled || !checkedLocal || bakedGroup) return;
    const src = sourceRef.current;
    if (!src) return;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      if (cancelled || !sourceRef.current) return;
      void bakeStaticGroupToLocalCache(cacheKey, sourceRef.current).then((rec) => {
        if (cancelled || !rec) return;
        // Keep current frame seamless; next re-mount/visit hydrates immediately from IndexedDB
      });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cacheKey, enabled, checkedLocal, bakedGroup]);

  if (bakedGroup) {
    return createElement('primitive', { object: bakedGroup });
  }

  return createElement('group', { ref: sourceRef }, children);
}

// ============================================================================
// 4. LOCAL DEVICE PROCEDURAL TEXTURE CACHE (CanvasTexture -> IndexedDB Blob)
// ============================================================================

/**
 * Persists a generated CanvasTexture to local device IndexedDB in the background,
 * and on subsequent sessions/reloads hydrates the texture from the local cached Blob
 * so heavy 512-2048px procedural canvases don't stall the main CPU thread.
 */
export function createLocalCachedProceduralTexture(
  cacheKey: string,
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
  configure?: (tex: THREE.Texture) => void
): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  configure?.(tex);

  // Check in-memory / local IndexedDB cache first; draw synchronously only on cold cache miss
  const memBlob = memoryBlobCache.get(cacheKey);
  if (memBlob && ctx) {
    hydrateCanvasFromBlob(canvas, ctx, memBlob, tex);
    return tex;
  }

  // Paint immediately so frame 0 has valid pixels, then persist compact PNG/WebP to local device cache
  if (ctx) {
    paint(ctx);
    tex.needsUpdate = true;
  }

  void idbGet<CachedTextureRecord>(STORE_TEXTURES, cacheKey).then((existing) => {
    if (existing && existing.schemaVersion === CACHE_SCHEMA_VERSION && existing.blob) {
      memoryBlobCache.set(cacheKey, existing.blob);
      return;
    }
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          memoryBlobCache.set(cacheKey, blob);
          void idbPut<CachedTextureRecord>(STORE_TEXTURES, {
            key: cacheKey,
            schemaVersion: CACHE_SCHEMA_VERSION,
            savedAt: Date.now(),
            blob
          });
        },
        'image/webp',
        0.86
      );
    }
  });

  return tex;
}

function hydrateCanvasFromBlob(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  blob: Blob,
  tex: THREE.Texture
): void {
  if (typeof createImageBitmap === 'function') {
    createImageBitmap(blob)
      .then((bmp) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        bmp.close();
        tex.needsUpdate = true;
      })
      .catch(() => {
        // Fallback silently
      });
    return;
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    tex.needsUpdate = true;
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

// ============================================================================
// 5. VRAM-MANAGED STREAMING POSTER TEXTURE POOL (<=20m Load / Behind-Back Evict)
// ============================================================================

interface PooledTextureEntry {
  url: string;
  texture: THREE.Texture | null;
  refCount: number;
  loading: boolean;
  listeners: Set<(tex: THREE.Texture) => void>;
  evictTimer: number | null;
}

const streamingPool = new Map<string, PooledTextureEntry>();
const lowResSwatchCache = new Map<string, THREE.CanvasTexture>();

/**
 * Tiny 32x32 low-detail basic poster placeholder texture (<4KB VRAM, globally shared).
 * Displayed for posters >20m away, on another floor, or behind the player so full-res
 * 1024-2048px image textures are NOT held in GPU VRAM until the player approaches <=20m!
 */
export function getBasicLowResPosterSwatch(tintHex = '#d8d2c8'): THREE.CanvasTexture {
  const cached = lowResSwatchCache.get(tintHex);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const base = new THREE.Color(tintHex);
    const light = base.clone().offsetHSL(0, -0.04, 0.08).getStyle();
    const dark = base.clone().offsetHSL(0, 0.02, -0.10).getStyle();
    const g = ctx.createLinearGradient(0, 0, 32, 32);
    g.addColorStop(0, light);
    g.addColorStop(0.55, tintHex);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);

    // Subtle soft blurred gallery band hint so distant posters look softly out-of-focus
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(4, 6, 24, 9);
    ctx.fillStyle = 'rgba(15,23,42,0.10)';
    ctx.fillRect(4, 19, 18, 7);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  markSharedGpuAsset(tex);
  lowResSwatchCache.set(tintHex, tex);
  return tex;
}

async function fetchBlobWithLocalCache(url: string): Promise<Blob | null> {
  const cacheKey = `poster_blob_${url}`;
  const mem = memoryBlobCache.get(cacheKey);
  if (mem) return mem;

  const disk = await idbGet<CachedTextureRecord>(STORE_TEXTURES, cacheKey);
  if (disk && disk.schemaVersion === CACHE_SCHEMA_VERSION && disk.blob) {
    memoryBlobCache.set(cacheKey, disk.blob);
    return disk.blob;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    memoryBlobCache.set(cacheKey, blob);
    void idbPut<CachedTextureRecord>(STORE_TEXTURES, {
      key: cacheKey,
      schemaVersion: CACHE_SCHEMA_VERSION,
      savedAt: Date.now(),
      blob
    });
    return blob;
  } catch {
    return null;
  }
}

let _mobileCappedAnisotropy = 4;

/** Sets the renderer-queried max anisotropy, strictly capped at 4 for mobile GPU bandwidth. */
export function setGlobalMaxTextureAnisotropy(maxAniso: number): void {
  _mobileCappedAnisotropy = Math.max(1, Math.min(4, Math.floor(maxAniso || 1)));
}

export function getMobileCappedAnisotropy(): number {
  return _mobileCappedAnisotropy;
}

let _sharedArchPanelSurfaceMap: THREE.DataTexture | null = null;

/**
 * Shared 128x128 tileable procedural architectural laminate/acrylic print roughness & micro-bump map.
 * Pairs with real-image wall murals, partitions, and signage so they catch angled lighting like
 * physical architectural panels rather than flat unlit posters.
 */
export function getSharedArchitecturalPanelSurfaceMap(): THREE.DataTexture {
  if (_sharedArchPanelSurfaceMap) return _sharedArchPanelSurfaceMap;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Subtle satin architectural weave + hairline vertical panel micro-brush
      const h1 = Math.sin(x * 0.49 + Math.cos(y * 0.37) * 1.4) * 9;
      const h2 = ((x * 73856093) ^ (y * 19349663)) & 15;
      const seam = x % 64 === 0 ? -14 : x % 64 === 1 ? 8 : 0;
      const val = Math.max(105, Math.min(210, Math.round(148 + h1 + (h2 - 7) * 0.9 + seam)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = _mobileCappedAnisotropy;
  tex.needsUpdate = true;
  markSharedGpuAsset(tex);
  _sharedArchPanelSurfaceMap = tex;
  return tex;
}

async function decodeTextureFromUrl(url: string): Promise<THREE.Texture | null> {
  // Fast local-cache + off-main-thread ImageBitmap decode when supported
  const blob = await fetchBlobWithLocalCache(url);
  if (blob && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' });
      const tex = new THREE.Texture(bitmap);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false; // already flipped during off-thread ImageBitmap decode
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = _mobileCappedAnisotropy;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      // Managed strictly by StreamingTexturePool ref-counting
      markSharedGpuAsset(tex);
      return tex;
    } catch {
      // Fall back to standard Image load below
    }
  }

  return new Promise<THREE.Texture | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const objUrl = blob ? URL.createObjectURL(blob) : null;
    img.onload = () => {
      if (objUrl) URL.revokeObjectURL(objUrl);
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = _mobileCappedAnisotropy;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      markSharedGpuAsset(tex);
      resolve(tex);
    };
    img.onerror = () => {
      if (objUrl) URL.revokeObjectURL(objUrl);
      resolve(null);
    };
    img.src = objUrl ?? url;
  });
}

/**
 * Acquires a reference to a full-resolution photographic poster texture (cached locally on
 * device via IndexedDB, decoded off-thread). Must be paired with `releaseStreamingPosterTexture`.
 */
export function acquireStreamingPosterTexture(
  url: string,
  onReady: (tex: THREE.Texture) => void
): THREE.Texture | null {
  let entry = streamingPool.get(url);
  if (!entry) {
    entry = {
      url,
      texture: null,
      refCount: 0,
      loading: false,
      listeners: new Set(),
      evictTimer: null
    };
    streamingPool.set(url, entry);
  }

  if (entry.evictTimer !== null) {
    window.clearTimeout(entry.evictTimer);
    entry.evictTimer = null;
  }
  entry.refCount++;

  if (entry.texture) {
    return entry.texture;
  }

  entry.listeners.add(onReady);
  if (!entry.loading) {
    entry.loading = true;
    const targetEntry = entry;
    void decodeTextureFromUrl(url).then((tex) => {
      targetEntry.loading = false;
      if (!tex) {
        targetEntry.listeners.clear();
        return;
      }
      if (targetEntry.refCount <= 0) {
        // All consumers moved away / turned their back before decode finished — dispose immediately!
        const img = tex.image as { close?: () => void } | undefined;
        tex.dispose();
        if (img && typeof img.close === 'function') {
          try {
            img.close();
          } catch {
            // ignore
          }
        }
        streamingPool.delete(url);
        return;
      }
      targetEntry.texture = tex;
      targetEntry.listeners.forEach((cb) => cb(tex));
      targetEntry.listeners.clear();
    });
  }

  return null;
}

/**
 * Releases a reference to a streamed poster texture. Once no visible in-front <=20m poster
 * needs it (e.g., player turned their back or walked away), disposes the GPU VRAM texture
 * after a short 2.2s anti-thrash grace window!
 */
export function releaseStreamingPosterTexture(
  url: string,
  listener?: (tex: THREE.Texture) => void
): void {
  const entry = streamingPool.get(url);
  if (!entry) return;
  if (listener) entry.listeners.delete(listener);
  entry.refCount = Math.max(0, entry.refCount - 1);

  if (entry.refCount === 0 && entry.evictTimer === null) {
    entry.evictTimer = window.setTimeout(() => {
      entry.evictTimer = null;
      if (entry.refCount > 0) return;
      if (entry.texture) {
        const img = entry.texture.image as { close?: () => void } | undefined;
        entry.texture.dispose();
        if (img && typeof img.close === 'function') {
          try {
            img.close();
          } catch {
            // ignore
          }
        }
        entry.texture = null;
      }
      streamingPool.delete(url);
    }, 2200);
  }
}

/**
 * Immediately purges all zero-reference streaming poster textures from GPU VRAM
 * (used when stepping onto another floor or entering a Villa Apartment so inactive floors occupy 0 VRAM).
 */
export function purgeUnusedStreamingPosterTextures(): number {
  let purged = 0;
  for (const [url, entry] of streamingPool.entries()) {
    if (entry.refCount > 0) continue;
    if (entry.evictTimer !== null) {
      window.clearTimeout(entry.evictTimer);
      entry.evictTimer = null;
    }
    if (entry.texture) {
      const img = entry.texture.image as { close?: () => void } | undefined;
      entry.texture.dispose();
      if (img && typeof img.close === 'function') {
        try {
          img.close();
        } catch {
          // ignore
        }
      }
      entry.texture = null;
      purged++;
    }
    entry.listeners.clear();
    streamingPool.delete(url);
  }
  return purged;
}

/**
 * Live diagnostic counters (used internally, zero UI telemetry clutter).
 */
export function getLocalCacheStats() {
  return {
    cachedStaticModels: memoryModelCache.size,
    cachedLocalTextureBlobs: memoryBlobCache.size,
    cachedLocalBinaries: memoryBinaryCache.size,
    residentStreamingGpuTextures: Array.from(streamingPool.values()).filter((e) => e.texture !== null).length
  };
}

// ============================================================================
// 6. STARTUP PRELOAD & LOCAL CACHE HYDRATION HELPERS (GLB, Textures, JSON)
// ============================================================================

/**
 * Fetches a binary asset (e.g. .glb 3D model) using local RAM -> IndexedDB -> Server fetch,
 * persisting the downloaded bytes into local device storage so reloads & scene hydration are instant.
 */
export async function fetchBinaryWithLocalCache(
  url: string,
  maxRetries = 4
): Promise<{ buffer: ArrayBuffer; fromLocalCache: boolean }> {
  const cacheKey = `bin_${url}`;
  const mem = memoryBinaryCache.get(cacheKey);
  if (mem && mem.byteLength > 0) {
    return { buffer: mem.slice(0), fromLocalCache: true };
  }

  const disk = await idbGet<CachedBinaryRecord>(STORE_BINARIES, cacheKey);
  if (disk && disk.schemaVersion === CACHE_SCHEMA_VERSION && disk.buffer && disk.buffer.byteLength > 0) {
    memoryBinaryCache.set(cacheKey, disk.buffer);
    return { buffer: disk.buffer.slice(0), fromLocalCache: true };
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        credentials: 'same-origin',
        cache: attempt === 0 ? 'default' : 'reload'
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }
      const buffer = await response.arrayBuffer();
      if (!buffer || buffer.byteLength === 0) {
        throw new Error(`Empty binary response for ${url}`);
      }
      const storedCopy = buffer.slice(0);
      memoryBinaryCache.set(cacheKey, storedCopy);
      void idbPut<CachedBinaryRecord>(STORE_BINARIES, {
        key: cacheKey,
        schemaVersion: CACHE_SCHEMA_VERSION,
        savedAt: Date.now(),
        buffer: storedCopy
      });
      return { buffer, fromLocalCache: false };
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries - 1) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
  }
  throw lastErr ?? new Error(`Failed to fetch binary: ${url}`);
}

/**
 * Fetches and caches a static JSON file (catalog.json, npcs.json) in local device IndexedDB + RAM.
 */
export async function fetchJsonWithLocalCache<T>(url: string): Promise<T | null> {
  const cacheKey = `json_${url}`;
  const mem = memoryBlobCache.get(cacheKey);
  if (mem) {
    try {
      return JSON.parse(await mem.text()) as T;
    } catch {
      // fall through
    }
  }

  const disk = await idbGet<CachedTextureRecord>(STORE_TEXTURES, cacheKey);
  if (disk && disk.schemaVersion === CACHE_SCHEMA_VERSION && disk.blob) {
    memoryBlobCache.set(cacheKey, disk.blob);
    try {
      return JSON.parse(await disk.blob.text()) as T;
    } catch {
      // fall through
    }
  }

  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) return null;
    const text = await res.text();
    const parsed = JSON.parse(text) as T;
    const blob = new Blob([text], { type: 'application/json' });
    memoryBlobCache.set(cacheKey, blob);
    void idbPut<CachedTextureRecord>(STORE_TEXTURES, {
      key: cacheKey,
      schemaVersion: CACHE_SCHEMA_VERSION,
      savedAt: Date.now(),
      blob
    });
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Downloads an image/poster/expression texture into the local device IndexedDB + RAM blob cache
 * without uploading it to GPU VRAM yet (keeping VRAM clean while enabling instant 0ms local decode).
 */
export async function prefetchImageBlobToLocalCache(url: string): Promise<boolean> {
  const blob = await fetchBlobWithLocalCache(url);
  return blob !== null;
}

/**
 * Returns a locally cached image Blob if already stored in RAM or IndexedDB (zero network round-trip).
 */
export async function getCachedImageBlob(url: string): Promise<Blob | null> {
  const cacheKey = `poster_blob_${url}`;
  const mem = memoryBlobCache.get(cacheKey);
  if (mem) return mem;

  const disk = await idbGet<CachedTextureRecord>(STORE_TEXTURES, cacheKey);
  if (disk && disk.schemaVersion === CACHE_SCHEMA_VERSION && disk.blob) {
    memoryBlobCache.set(cacheKey, disk.blob);
    return disk.blob;
  }
  return null;
}

/**
 * Stores a freshly downloaded image Blob into RAM + IndexedDB local cache.
 */
export function storeImageBlobInLocalCache(url: string, blob: Blob): void {
  const cacheKey = `poster_blob_${url}`;
  memoryBlobCache.set(cacheKey, blob);
  void idbPut<CachedTextureRecord>(STORE_TEXTURES, {
    key: cacheKey,
    schemaVersion: CACHE_SCHEMA_VERSION,
    savedAt: Date.now(),
    blob
  });
}

/**
 * Hydrates all previously baked static 3D architectural/shop models from IndexedDB into RAM
 * during the startup loading screen so every zone mounts immediately with zero IndexedDB wait.
 */
export async function warmAllBakedStaticModelsFromLocalCache(): Promise<number> {
  const db = await openStaticCacheDB();
  if (!db) return 0;
  return new Promise<number>((resolve) => {
    try {
      const tx = db.transaction(STORE_MODELS, 'readonly');
      const req = tx.objectStore(STORE_MODELS).getAll();
      req.onsuccess = () => {
        const records = (req.result as BakedStaticModelRecord[] | undefined) ?? [];
        let hydrated = 0;
        for (const rec of records) {
          if (
            rec &&
            rec.schemaVersion === CACHE_SCHEMA_VERSION &&
            Array.isArray(rec.chunks) &&
            rec.chunks.length > 0
          ) {
            memoryModelCache.set(rec.key, rec);
            hydrated++;
          }
        }
        resolve(hydrated);
      };
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}
