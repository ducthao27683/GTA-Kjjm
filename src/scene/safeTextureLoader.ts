import { useMemo } from 'react';
import * as THREE from 'three';
import { type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getSharedCompressedGLTFLoader } from './gltfCompressionRuntime';
import { calibrateMaterialTextureSlots } from './heroAssetAndArchPolish';
import type { FacialExpression } from '../store/useGameStore';
import {
  fetchBinaryWithLocalCache,
  getCachedImageBlob,
  storeImageBlobInLocalCache
} from './staticModelLocalCache';

async function decodeImageBlob(blob: Blob, url: string): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      // imageOrientation: 'none' matches HTMLImageElement top-down pixel layout (flipY = false/true controlled on THREE.Texture)
      return await createImageBitmap(blob, {
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'default'
      });
    } catch {
      // Fall through to Blob ObjectURL HTMLImageElement decode
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Blob decode failed for ${url}`));
      el.src = objectUrl;
    });
    return img;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Fetches an image via local IndexedDB cache first, falling back to same-origin `fetch()`
 * with automatic exponential-backoff retries, then decodes it into an `ImageBitmap` or `HTMLImageElement`.
 */
export async function fetchDecodedImageWithRetry(
  url: string,
  maxRetries = 3
): Promise<ImageBitmap | HTMLImageElement> {
  const cachedBlob = await getCachedImageBlob(url);
  if (cachedBlob && cachedBlob.size > 0) {
    try {
      return await decodeImageBlob(cachedBlob, url);
    } catch {
      // Fall through to fresh network fetch
    }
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
      const blob = await response.blob();
      if (!blob || blob.size === 0) {
        throw new Error(`Empty image blob for ${url}`);
      }
      storeImageBlobInLocalCache(url, blob);
      return await decodeImageBlob(blob, url);
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries - 1) {
        await new Promise((r) => setTimeout(r, 220 * (attempt + 1)));
      }
    }
  }
  throw lastErr ?? new Error(`Failed to load image: ${url}`);
}

/**
 * Asynchronously upgrades an already-mounted procedural `THREE.CanvasTexture` in-place
 * with the high-res PNG/JPG at `url`. Never throws or suspends: if the network fetch
 * fails for any reason, the crisp procedural `CanvasTexture` remains seamlessly active.
 */
export function upgradeCanvasTextureFromUrl(
  canvasTex: THREE.CanvasTexture,
  url: string
): () => void {
  let cancelled = false;
  fetchDecodedImageWithRetry(url, 3)
    .then((decoded) => {
      if (cancelled) {
        if ('close' in decoded && typeof decoded.close === 'function') {
          decoded.close();
        }
        return;
      }
      const canvas = canvasTex.image as HTMLCanvasElement | undefined;
      if (!canvas || typeof canvas.getContext !== 'function') return;
      const w = 'width' in decoded ? decoded.width : canvas.width;
      const h = 'height' in decoded ? decoded.height : canvas.height;
      if (w > 0 && h > 0) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(decoded as CanvasImageSource, 0, 0, canvas.width, canvas.height);
        canvasTex.needsUpdate = true;
      }
      if ('close' in decoded && typeof decoded.close === 'function') {
        decoded.close();
      }
    })
    .catch(() => {
      // Keep procedural CanvasTexture fallback silently — zero crash!
    });

  return () => {
    cancelled = true;
  };
}

/**
 * Loads an optional try-on garment texture safely via fetch+Blob without ever throwing.
 */
export async function loadSafeGarmentTexture(
  url: string,
  maxAnisotropy = 8
): Promise<THREE.Texture | null> {
  try {
    const decoded = await fetchDecodedImageWithRetry(url, 3);
    const canvas = document.createElement('canvas');
    canvas.width = decoded.width || 512;
    canvas.height = decoded.height || 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(decoded as CanvasImageSource, 0, 0, canvas.width, canvas.height);
    }
    if ('close' in decoded && typeof decoded.close === 'function') {
      decoded.close();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Procedural 1024x1024 warm porcelain portrait fallback aligned 1:1 with `Mat_Face_Studio` UV1
 * (`eyeL=(0.378,0.396)`, `eyeR=(0.622,0.396)`, `nose=(0.500,0.528)`, `lips=(0.500,0.6495)`).
 * Used ONLY if an expression PNG cannot be fetched even after 3 retries, ensuring React
 * Suspense NEVER rejects and the character's face remains clean and natural.
 */
function createFallbackPortraitExpressionCanvas(expression: FacialExpression): HTMLCanvasElement {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Warm fair rosy-peach complexion matching studio portrait skin sample
  ctx.fillStyle = '#e5baa6';
  ctx.fillRect(0, 0, size, size);

  const softGlow = ctx.createRadialGradient(
    size * 0.5,
    size * 0.49,
    size * 0.05,
    size * 0.5,
    size * 0.49,
    size * 0.45
  );
  softGlow.addColorStop(0, 'rgba(244, 206, 189, 0.55)');
  softGlow.addColorStop(0.7, 'rgba(232, 188, 168, 0.25)');
  softGlow.addColorStop(1, 'rgba(222, 176, 156, 0)');
  ctx.fillStyle = softGlow;
  ctx.fillRect(0, 0, size, size);

  // Soft almond dark-brown eyes (or closed lids for 'calm') + arched medium-brown eyebrows
  for (const side of [-1, 1] as const) {
    const ex = size * (0.5 + side * 0.1292);
    const ey = size * 0.4455;

    // Arched eyebrow at v = 0.373
    ctx.strokeStyle = '#5e4033';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(size * (0.5 + side * 0.062), size * 0.379);
    ctx.quadraticCurveTo(size * (0.5 + side * 0.155), size * 0.354, size * (0.5 + side * 0.228), size * 0.382);
    ctx.stroke();

    if (expression === 'calm') {
      ctx.strokeStyle = '#3d241c';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * 46, ey + 4);
      ctx.quadraticCurveTo(ex, ey + 16, ex + side * 48, ey + 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#faf5f2';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 46, 22, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#361f17';
      ctx.beginPath();
      ctx.arc(ex, ey - 1, 20.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#120a08';
      ctx.beginPath();
      ctx.arc(ex, ey - 1, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(ex - 5, ey - 6, 4.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#261510';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 48, ey + 4);
      ctx.quadraticCurveTo(ex, ey - 24, ex + 48, ey + 4);
      ctx.stroke();
    }
  }

  // Soft nose tip & nostrils around (0.500, 0.612)
  ctx.fillStyle = 'rgba(148, 96, 78, 0.40)';
  ctx.beginPath();
  ctx.ellipse(size * 0.474, size * 0.612, 9, 5, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(size * 0.526, size * 0.612, 9, 5, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Rosy-coral lips around (0.500, 0.716)
  ctx.fillStyle = '#c86662';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.718, 118, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

type SuspenseEntry<T> = {
  status: 'pending' | 'fulfilled';
  promise: Promise<void>;
  value?: T;
};

const expressionCache = new Map<string, SuspenseEntry<Record<FacialExpression, THREE.Texture>>>();

function getOrCreateExpressionEntry(
  urls: Record<FacialExpression, string>
): SuspenseEntry<Record<FacialExpression, THREE.Texture>> {
  const cacheKey = JSON.stringify(urls);
  let entry = expressionCache.get(cacheKey);
  if (!entry) {
    const record = {} as Record<FacialExpression, THREE.Texture>;
    const keys = Object.keys(urls) as FacialExpression[];

    const newEntry: SuspenseEntry<Record<FacialExpression, THREE.Texture>> = {
      status: 'pending',
      promise: Promise.resolve()
    };

    newEntry.promise = (async () => {
      const decodedMap = new Map<FacialExpression, HTMLCanvasElement>();

      await Promise.all(
        keys.map(async (key) => {
          try {
            const decoded = await fetchDecodedImageWithRetry(urls[key], 3);
            const canvas = document.createElement('canvas');
            canvas.width = decoded.width || 1024;
            canvas.height = decoded.height || 1024;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(decoded as CanvasImageSource, 0, 0, canvas.width, canvas.height);
            }
            if ('close' in decoded && typeof decoded.close === 'function') {
              decoded.close();
            }
            decodedMap.set(key, canvas);
          } catch {
            // Handled below via neutral/character-face fallback or procedural portrait canvas
          }
        })
      );

      // If neutral failed, also try `/textures/character-face.png` once before procedural fallback
      if (!decodedMap.has('neutral')) {
        try {
          const decoded = await fetchDecodedImageWithRetry('/textures/character-face.png', 2);
          const canvas = document.createElement('canvas');
          canvas.width = decoded.width || 1024;
          canvas.height = decoded.height || 1024;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(decoded as CanvasImageSource, 0, 0, canvas.width, canvas.height);
          }
          if ('close' in decoded && typeof decoded.close === 'function') {
            decoded.close();
          }
          decodedMap.set('neutral', canvas);
        } catch {
          // Procedural fallback will cover it cleanly
        }
      }

      const neutralCanvas = decodedMap.get('neutral');

      for (const key of keys) {
        const canvas =
          decodedMap.get(key) ??
          (key !== 'calm' && neutralCanvas
            ? neutralCanvas
            : createFallbackPortraitExpressionCanvas(key));
        const tex = new THREE.CanvasTexture(canvas);
        tex.flipY = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        record[key] = tex;
      }

      newEntry.value = record;
      newEntry.status = 'fulfilled';
    })();

    expressionCache.set(cacheKey, newEntry);
    entry = newEntry;
  }
  return entry;
}

/**
 * Preloads & caches all 9 character facial expression textures into IndexedDB + RAM
 * during the startup loading screen so `useSafeExpressionTextures` resolves synchronously!
 */
export async function preloadExpressionTextures(
  urls: Record<FacialExpression, string>
): Promise<void> {
  const entry = getOrCreateExpressionEntry(urls);
  await entry.promise;
}

/**
 * Crash-proof Suspense replacement for `useTexture(EXPRESSION_URLS)`.
 * Loads all 9 expression PNGs via local IndexedDB cache + same-origin `fetch` with 3x retry,
 * and guarantees the Suspense promise ALWAYS resolves (never rejects into React's ErrorBoundary!).
 */
export function useSafeExpressionTextures(
  urls: Record<FacialExpression, string>
): Record<FacialExpression, THREE.Texture> {
  const entry = useMemo(() => getOrCreateExpressionEntry(urls), [urls]);

  if (entry.status === 'pending') {
    throw entry.promise;
  }

  return entry.value!;
}

export type SafeGLTFResult = GLTF & {
  nodes: Record<string, THREE.Object3D>;
  materials: Record<string, THREE.Material>;
};

async function fetchArrayBufferWithRetry(url: string, maxRetries = 5): Promise<ArrayBuffer> {
  const { buffer } = await fetchBinaryWithLocalCache(url, maxRetries);
  return buffer;
}

function parseGlbArrayBuffer(buffer: ArrayBuffer, url: string): Promise<SafeGLTFResult> {
  return new Promise((resolve, reject) => {
    const loader = getSharedCompressedGLTFLoader();
    const lastSlash = url.lastIndexOf('/');
    const basePath = lastSlash >= 0 ? url.slice(0, lastSlash + 1) : '/';
    loader.parse(
      buffer,
      basePath,
      (gltf) => {
        const nodes: Record<string, THREE.Object3D> = {};
        const materials: Record<string, THREE.Material> = {};
        gltf.scene.traverse((obj) => {
          if (obj.name && !nodes[obj.name]) {
            nodes[obj.name] = obj;
          }
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh && mesh.material) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (!m) continue;
              calibrateMaterialTextureSlots(m);
              if (m.name && !materials[m.name]) {
                materials[m.name] = m;
              }
            }
          }
        });
        resolve(Object.assign(gltf, { nodes, materials }) as SafeGLTFResult);
      },
      (err) => reject(err)
    );
  });
}

const gltfCache = new Map<string, SuspenseEntry<SafeGLTFResult | null>>();

function getOrCreateGltfEntry(
  url: string,
  fallbackUrl?: string
): SuspenseEntry<SafeGLTFResult | null> {
  const cacheKey = fallbackUrl ? `${url}|${fallbackUrl}` : url;
  let entry = gltfCache.get(cacheKey);
  if (!entry) {
    const newEntry: SuspenseEntry<SafeGLTFResult | null> = {
      status: 'pending',
      promise: Promise.resolve()
    };

    newEntry.promise = (async () => {
      try {
        const buffer = await fetchArrayBufferWithRetry(url, 5);
        newEntry.value = await parseGlbArrayBuffer(buffer, url);
        newEntry.status = 'fulfilled';
        return;
      } catch {
        // Primary URL failed after 5 retries — try fallback URL if provided
      }

      if (fallbackUrl && fallbackUrl !== url) {
        try {
          const fallbackBuf = await fetchArrayBufferWithRetry(fallbackUrl, 3);
          newEntry.value = await parseGlbArrayBuffer(fallbackBuf, fallbackUrl);
          newEntry.status = 'fulfilled';
          return;
        } catch {
          // Fall through to graceful null state
        }
      }

      newEntry.value = null;
      newEntry.status = 'fulfilled';
      // Evict failed entry after 3.5s so subsequent renders can recover automatically
      setTimeout(() => {
        if (gltfCache.get(cacheKey) === newEntry) {
          gltfCache.delete(cacheKey);
        }
      }, 3500);
    })();

    gltfCache.set(cacheKey, newEntry);
    entry = newEntry;
  }
  return entry;
}

/**
 * Preloads a 3D GLB model from local IndexedDB cache or server and parses it into `gltfCache`
 * ahead of `<Canvas>` mount so `useSafeGLTF` resolves synchronously with zero stutter.
 */
export async function preloadSafeGLTF(
  url: string,
  fallbackUrl?: string
): Promise<SafeGLTFResult | null> {
  const entry = getOrCreateGltfEntry(url, fallbackUrl);
  await entry.promise;
  return entry.value ?? null;
}

/**
 * Crash-proof Suspense replacement for `@react-three/drei`'s `useGLTF`.
 * Uses local IndexedDB cache + same-origin `fetch()` with automatic exponential-backoff retries,
 * optional fallback URL, and `GLTFLoader.parse` so transient hiccups never throw fatal errors.
 */
export function useSafeGLTF(url: string, fallbackUrl?: string): SafeGLTFResult | null {
  const entry = getOrCreateGltfEntry(url, fallbackUrl);

  if (entry.status === 'pending') {
    throw entry.promise;
  }

  return entry.value ?? null;
}

const DISPOSABLE_MAT_TEX_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap'
] as const;

/**
 * Explicitly disposes GPU geometries, materials, and textures of cached GLTF prototypes
 * whose URL matches any of `patterns` (e.g. when departing a floor to reclaim WebGL VRAM).
 * Raw compressed `.glb` binaries remain in local IndexedDB cache for fast reload on return.
 */
export function evictSafeGltfCacheMatching(patterns: readonly RegExp[]): number {
  let evicted = 0;
  for (const [cacheKey, entry] of Array.from(gltfCache.entries())) {
    if (entry.status !== 'fulfilled') continue;
    if (!patterns.some((re) => re.test(cacheKey))) continue;
    const root = entry.value?.scene;
    if (root) {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (mesh.geometry) {
          mesh.geometry.dispose();
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (!mat) continue;
          const mAny = mat as unknown as Record<string, unknown>;
          for (const key of DISPOSABLE_MAT_TEX_KEYS) {
            const tex = mAny[key] as THREE.Texture | undefined;
            if (tex && typeof tex.dispose === 'function') {
              tex.dispose();
            }
          }
          mat.dispose();
        }
      });
    }
    gltfCache.delete(cacheKey);
    evicted++;
  }
  return evicted;
}
