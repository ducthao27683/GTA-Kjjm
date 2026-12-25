import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Centralized Multi-Worker GLTF Hardware Compression Runtime:
 * - DRACOLoader (`/draco/` WASM WebWorker pool, 3 concurrent workers) for 70-85% smaller geometry `.glb` payloads
 * - KTX2Loader (`/basis/` Basis Universal GPU texture transcoder WebWorker pool, ETC1S/UASTC -> ASTC/BC7/ETC2/PVRTC)
 * - MeshoptDecoder SIMD WASM decoder for `EXT_meshopt_compression` buffers
 */

let sharedDracoLoader: DRACOLoader | null = null;
let sharedKtx2Loader: KTX2Loader | null = null;
let sharedCompressedGltfLoader: GLTFLoader | null = null;
let ktx2GpuSupportDetected = false;

export function getSharedDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath('/draco/');
    sharedDracoLoader.setDecoderConfig({ type: 'wasm' });
    sharedDracoLoader.setWorkerLimit(3);
    sharedDracoLoader.preload();
  }
  return sharedDracoLoader;
}

export function getSharedKtx2Loader(): KTX2Loader {
  if (!sharedKtx2Loader) {
    sharedKtx2Loader = new KTX2Loader();
    sharedKtx2Loader.setTranscoderPath('/basis/');
    sharedKtx2Loader.setWorkerLimit(2);
  }
  return sharedKtx2Loader;
}

/**
 * Binds the active WebGLRenderer capabilities (ASTC / BPTC / S3TC / ETC2 / PVRTC)
 * to the singleton KTX2Loader as soon as `<Canvas onCreated>` initializes.
 */
export function bindKtx2RendererSupport(renderer: THREE.WebGLRenderer): void {
  if (ktx2GpuSupportDetected) return;
  try {
    const ktx2 = getSharedKtx2Loader();
    ktx2.detectSupport(renderer);
    ktx2GpuSupportDetected = true;
  } catch {
    // Graceful fallback on headless software WebGL contexts
  }
}

/**
 * Attaches Draco, KTX2 / Basis Universal, and Meshopt WebWorker decoders to any `GLTFLoader`.
 */
export function configureCompressedGLTFLoader(loader: GLTFLoader): GLTFLoader {
  loader.setDRACOLoader(getSharedDracoLoader());
  loader.setKTX2Loader(getSharedKtx2Loader());
  if (MeshoptDecoder) {
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

/**
 * Returns a zero-allocation singleton `GLTFLoader` pre-wired with Draco, KTX2, and Meshopt decoders.
 */
export function getSharedCompressedGLTFLoader(): GLTFLoader {
  if (!sharedCompressedGltfLoader) {
    sharedCompressedGltfLoader = configureCompressedGLTFLoader(new GLTFLoader());
  }
  return sharedCompressedGltfLoader;
}
