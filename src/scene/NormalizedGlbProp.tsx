import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { preloadSafeGLTF } from './safeTextureLoader';
import { calibrateMaterialTextureSlots } from './heroAssetAndArchPolish';
import { livePlayerTransform } from './characterRefinement';
import {
  enqueueFrameBudgetTask,
  enqueueGpuTexturesFromObject,
  markAsSharedGpuResource
} from './gpuStreamingScheduler';

export interface NormalizedGlbPropProps {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Spatial lazy-load distance (m). Set 0 to load immediately (default 34m for mobile speed). */
  loadDist?: number;
  name?: string;
}

const _propWorldPos = new THREE.Vector3();

/**
 * Loads a Draco+WebP optimized GLB via `preloadSafeGLTF` (shared cache) with spatial lazy-loading:
 * - Defers network fetch & GPU upload until player is within `loadDist` meters
 * - Clones safely with `SkeletonUtils.clone` and enables sRGB PBR textures
 */
export function NormalizedGlbProp({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  castShadow = true,
  receiveShadow = true,
  loadDist = 42,
  name
}: NormalizedGlbPropProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [shouldLoad, setShouldLoad] = useState(loadDist <= 0);
  const [obj, setObj] = useState<THREE.Object3D | null>(null);
  const fadeMatsRef = useRef<Array<{ mat: THREE.MeshStandardMaterial; origTrans: boolean; origOpacity: number }>>([]);
  const fadeAlphaRef = useRef<number>(0.08);
  const fadeDoneRef = useRef<boolean>(false);
  const nextCheckRef = useRef(0);

  useFrame(({ clock }, rawDelta) => {
    if (!shouldLoad && groupRef.current) {
      const t = clock.getElapsedTime();
      if (t >= nextCheckRef.current) {
        nextCheckRef.current = t + 0.18;
        groupRef.current.getWorldPosition(_propWorldPos);
        const dx = _propWorldPos.x - livePlayerTransform.x;
        const dz = _propWorldPos.z - livePlayerTransform.z;
        if (dx * dx + dz * dz <= loadDist * loadDist) {
          setShouldLoad(true);
        }
      }
    }
    // Smooth progressive opacity fade-in from very faint (0.08) -> full detail (1.0)
    if (obj && !fadeDoneRef.current && fadeMatsRef.current.length > 0) {
      const dt = Math.min(0.06, rawDelta);
      fadeAlphaRef.current = Math.min(1, fadeAlphaRef.current + dt * 1.65);
      const a = fadeAlphaRef.current;
      const done = a >= 0.99;
      fadeDoneRef.current = done;
      const list = fadeMatsRef.current;
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        entry.mat.opacity = done ? entry.origOpacity : entry.origOpacity * a;
        if (done && !entry.origTrans) {
          entry.mat.transparent = false;
          entry.mat.needsUpdate = true;
        }
      }
    }
  });

  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    preloadSafeGLTF(url)
      .then((gltf) => {
        if (cancelled || !gltf?.scene) return;
        const cloned = SkeletonUtils.clone(gltf.scene);
        const fadeList: Array<{ mat: THREE.MeshStandardMaterial; origTrans: boolean; origOpacity: number }> = [];
        cloned.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) {
            const m = node as THREE.Mesh;
            m.castShadow = castShadow;
            m.receiveShadow = receiveShadow;
            const isSkinned = (m as THREE.SkinnedMesh).isSkinnedMesh;
            if (!isSkinned) {
              if (m.geometry && !m.geometry.boundingSphere) {
                m.geometry.computeBoundingSphere();
              }
              m.frustumCulled = true;
            } else {
              m.frustumCulled = false;
            }
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            const clonedMats: THREE.Material[] = [];
            for (const mat of mats) {
              if (!mat) continue;
              const sm = mat.clone() as THREE.MeshStandardMaterial;
              calibrateMaterialTextureSlots(sm);
              if (sm.map) markAsSharedGpuResource(sm.map);
              if (sm.emissiveMap) markAsSharedGpuResource(sm.emissiveMap);
              if (sm.normalMap) markAsSharedGpuResource(sm.normalMap);
              if (sm.roughnessMap) markAsSharedGpuResource(sm.roughnessMap);
              if (sm.metalnessMap) markAsSharedGpuResource(sm.metalnessMap);
              if (typeof sm.roughness === 'number') {
                // Prevent overly glossy plastic appearance under ACESFilmicToneMapping
                sm.roughness = Math.max(sm.roughness, 0.14);
              }
              const origTrans = Boolean(sm.transparent);
              const origOpacity = typeof sm.opacity === 'number' ? sm.opacity : 1;
              sm.transparent = true;
              sm.opacity = origOpacity * 0.08;
              fadeList.push({ mat: sm, origTrans, origOpacity });
              clonedMats.push(sm);
            }
            m.material = Array.isArray(m.material) ? clonedMats : clonedMats[0];
            if (m.geometry) markAsSharedGpuResource(m.geometry);
          }
        });
        fadeMatsRef.current = fadeList;
        fadeAlphaRef.current = 0.08;
        fadeDoneRef.current = false;
        enqueueGpuTexturesFromObject(cloned);
        enqueueFrameBudgetTask(() => {
          if (!cancelled) setObj(cloned);
        });
      })
      .catch((err) => {
        if (!cancelled) {
          console.warn(`[NormalizedGlbProp] Failed to load ${url}:`, err);
        }
      });
    return () => {
      cancelled = true;
      for (let i = 0; i < fadeMatsRef.current.length; i++) {
        fadeMatsRef.current[i].mat.dispose();
      }
      fadeMatsRef.current = [];
    };
  }, [url, castShadow, receiveShadow, shouldLoad]);

  const sc: [number, number, number] = Array.isArray(scale) ? scale : [scale, scale, scale];
  return (
    <group ref={groupRef} name={name} position={position} rotation={rotation} scale={sc}>
      {obj && <primitive object={obj} />}
    </group>
  );
}
