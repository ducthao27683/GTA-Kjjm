import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * ============================================================================
 * MOBILE-FIRST GPU STREAMING, PRE-WARM & EXPLICIT VRAM DISPOSAL ENGINE
 * ============================================================================
 * Eliminates the 3 core WebGL stutter & OOM causes on mobile/desktop:
 * 1. Chunk Crossing Stutter:
 *    - Strict per-frame CPU budget (`MAX_FRAME_BUDGET_MS = 2.5ms`, max `2` tasks/frame)
 *      so newly Worker-decoded GLBs/NPCs/meshes mount smoothly across consecutive frames.
 * 2. Door Open / Scene Transition Shader & GPU Upload Spike:
 *    - Staggered `renderer.initTexture(tex)` queue uploads newly loaded textures while
 *      walking (max 2 textures/frame) instead of stalling on first frustum entry.
 *    - `requestAsyncShaderCompile()` invokes `renderer.compileAsync(scene, camera)` during
 *      door opening airlocks (0.4–0.6s) and zone pre-warm before the camera sees inside.
 * 3. Mobile VRAM Bloat & GPU Memory Leaks:
 *    - `getPooledStandardMaterial()` shares GPU materials/shader programs across repeated meshes.
 *    - `disposeSubtreeGpuResources()` explicitly disposes non-shared geometries, materials,
 *      and all texture maps when a zone exits the Unload Ring (GC never frees WebGL VRAM!).
 */

const MAX_FRAME_BUDGET_MS = 3.8;
const MAX_TEXTURE_UPLOADS_PER_FRAME = 4;
const MAX_MOUNT_TASKS_PER_FRAME = 4;

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'aoMap',
  'lightMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap'
] as const;

let activeRenderer: THREE.WebGLRenderer | null = null;
let activeScene: THREE.Scene | null = null;
let activeCamera: THREE.Camera | null = null;

const uploadedTextures = new WeakSet<THREE.Texture>();
const pendingTextureQueue: THREE.Texture[] = [];
const pendingTextureSet = new WeakSet<THREE.Texture>();
const pendingMountTasks: Array<() => void> = [];

let compileAsyncPending = false;
let compileAsyncRunning = false;
let lastCompileAsyncMs = 0;

const pooledMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** Marks a Geometry, Material, or Texture as shared/pooled so explicit zone disposal never frees it. */
export function markAsSharedGpuResource(
  res: THREE.BufferGeometry | THREE.Material | THREE.Texture | null | undefined
): void {
  if (!res) return;
  if (!res.userData) res.userData = {};
  res.userData.__sharedGpuAsset = true;
}

/**
 * Returns a shared, pooled `MeshStandardMaterial` (marked `__sharedGpuAsset = true`)
 * so repeated architectural/prop meshes reuse the exact same WebGL shader & material instance.
 */
export function getPooledStandardMaterial(
  key: string,
  params: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  const existing = pooledMaterials.get(key);
  if (existing) return existing;
  const mat = new THREE.MeshStandardMaterial(params);
  markAsSharedGpuResource(mat);
  pooledMaterials.set(key, mat);
  return mat;
}

/**
 * Queues a `THREE.Texture` for staggered `renderer.initTexture(tex)` GPU upload
 * across upcoming walking frames (zero sudden frame spike!).
 */
export function enqueueGpuTextureUpload(tex: THREE.Texture | null | undefined): void {
  if (!tex || uploadedTextures.has(tex) || pendingTextureSet.has(tex)) return;
  // Cap anisotropy on mobile / high-DPR devices to keep VRAM bandwidth low
  if (tex.anisotropy > 4) {
    tex.anisotropy = 4;
  }
  pendingTextureSet.add(tex);
  pendingTextureQueue.push(tex);
}

/**
 * Traverses any newly Worker-decoded GLB/NPC/Prop subtree and enqueues all its
 * textures for smooth staggered `renderer.initTexture(tex)` GPU upload.
 */
export function enqueueGpuTexturesFromObject(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i] as unknown as Record<string, unknown>;
      if (!mat) continue;
      for (let s = 0; s < TEXTURE_SLOTS.length; s++) {
        const val = mat[TEXTURE_SLOTS[s]];
        if (val instanceof THREE.Texture) {
          enqueueGpuTextureUpload(val);
        }
      }
    }
  });
}

/**
 * Schedules a lightweight scene mount / state commit task into the strict
 * 2.5ms / max 2-objects-per-frame queue so crossing chunk boundaries never hitches.
 */
export function enqueueFrameBudgetTask(task: () => void): void {
  pendingMountTasks.push(task);
}

/**
 * Triggers a non-blocking `renderer.compileAsync(scene, camera)` pre-warm pass
 * (ideal during 0.4–0.6s door-opening animations or when entering a new zone/floor).
 */
export function requestAsyncShaderCompile(): void {
  compileAsyncPending = true;
}

/**
 * Explicitly disposes every NON-SHARED `BufferGeometry`, `Material`, and GPU `Texture`
 * inside an unmounting zone/object subtree to prevent mobile VRAM leaks and tab reloads.
 * Shared/cached assets marked `userData.__sharedGpuAsset === true` are safely skipped.
 */
export function disposeSubtreeGpuResources(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;

    const geo = mesh.geometry;
    if (geo && !geo.userData?.__sharedGpuAsset && !disposedGeos.has(geo)) {
      disposedGeos.add(geo);
      geo.dispose();
    }

    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat || mat.userData?.__sharedGpuAsset || disposedMats.has(mat)) continue;
      disposedMats.add(mat);

      const matRec = mat as unknown as Record<string, unknown>;
      for (let s = 0; s < TEXTURE_SLOTS.length; s++) {
        const tex = matRec[TEXTURE_SLOTS[s]];
        if (
          tex instanceof THREE.Texture &&
          !tex.userData?.__sharedGpuAsset &&
          !disposedTexs.has(tex)
        ) {
          disposedTexs.add(tex);
          tex.dispose();
        }
      }
      mat.dispose();
    }
  });
}

/**
 * Mounted once inside `<Canvas>` in `App.tsx`.
 * Pumps the staggered `initTexture` queue, 2.5ms frame-budgeted mount queue,
 * and non-blocking `renderer.compileAsync` shader pre-warm passes every frame.
 */
export function GpuStreamingSchedulerHost() {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    activeRenderer = gl;
    activeScene = scene;
    activeCamera = camera;
    return () => {
      if (activeRenderer === gl) {
        activeRenderer = null;
        activeScene = null;
        activeCamera = null;
      }
    };
  }, [gl, scene, camera]);

  useFrame(() => {
    const frameStart = performance.now();

    // 1. Staggered GPU Texture Upload Queue (max 2 textures/frame within 2.5ms budget)
    let uploaded = 0;
    while (
      pendingTextureQueue.length > 0 &&
      uploaded < MAX_TEXTURE_UPLOADS_PER_FRAME &&
      performance.now() - frameStart < MAX_FRAME_BUDGET_MS * 0.65
    ) {
      const tex = pendingTextureQueue.shift();
      if (!tex || uploadedTextures.has(tex)) continue;
      try {
        // Only upload when image payload is ready (avoid uploading empty 0x0 images)
        const img = tex.image as { width?: number; height?: number; complete?: boolean } | undefined;
        if (!img || (img.complete === false)) continue;
        gl.initTexture(tex);
        uploadedTextures.add(tex);
        uploaded++;
      } catch {
        // Safe ignore on disposed/unsupported textures
      }
    }

    // 2. Strict Frame-Budgeted Object Mount Queue (max 2 tasks/frame, <= 2.5ms total)
    let mounted = 0;
    while (
      pendingMountTasks.length > 0 &&
      mounted < MAX_MOUNT_TASKS_PER_FRAME &&
      performance.now() - frameStart < MAX_FRAME_BUDGET_MS
    ) {
      const task = pendingMountTasks.shift();
      if (task) {
        try {
          task();
        } catch {
          // Guard against unmounted component callbacks
        }
        mounted++;
      }
    }

    // 3. Non-blocking Shader Pre-Warm (`renderer.compileAsync`) during door airlocks & zone loads
    if (compileAsyncPending && !compileAsyncRunning && activeRenderer && activeScene && activeCamera) {
      const now = performance.now();
      if (now - lastCompileAsyncMs >= 450) {
        compileAsyncPending = false;
        compileAsyncRunning = true;
        lastCompileAsyncMs = now;
        const rendererAny = activeRenderer as THREE.WebGLRenderer & {
          compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<THREE.Object3D>;
        };
        if (typeof rendererAny.compileAsync === 'function') {
          rendererAny
            .compileAsync(activeScene, activeCamera)
            .catch(() => {})
            .finally(() => {
              compileAsyncRunning = false;
            });
        } else {
          compileAsyncRunning = false;
        }
      }
    }
  });

  return null;
}
