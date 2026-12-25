import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { preloadSafeGLTF } from './safeTextureLoader';
import { calibrateMaterialTextureSlots } from './heroAssetAndArchPolish';
import { markAsSharedGpuResource } from './gpuStreamingScheduler';

export const TANG1_COFFEE_GLB_URL = '/models/dovat/tang1/ly_ca_phe.glb';
export const TANG1_BREAD_GLB_URL = '/models/dovat/tang1/banh_my.glb';
export const TANG1_BOWL_GLB_URL = '/models/dovat/tang1/bat_do_an.glb';

const sharedTemplateCache = new Map<string, THREE.Object3D>();
const pendingTemplateLoads = new Map<string, Promise<THREE.Object3D | null>>();

function loadSharedFoodDrinkTemplate(url: string): Promise<THREE.Object3D | null> {
  const cached = sharedTemplateCache.get(url);
  if (cached) return Promise.resolve(cached);

  const pending = pendingTemplateLoads.get(url);
  if (pending) return pending;

  const promise = preloadSafeGLTF(url)
    .then((gltf) => {
      if (!gltf?.scene) return null;
      const root = gltf.scene;
      root.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          const m = node as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
          if (m.geometry) {
            if (!m.geometry.boundingSphere) {
              m.geometry.computeBoundingSphere();
            }
            markAsSharedGpuResource(m.geometry);
          }
          m.frustumCulled = true;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (!mat) continue;
            const sm = mat as THREE.MeshStandardMaterial;
            calibrateMaterialTextureSlots(sm);
            if (sm.map) markAsSharedGpuResource(sm.map);
            if (sm.normalMap) markAsSharedGpuResource(sm.normalMap);
            if (sm.roughnessMap) markAsSharedGpuResource(sm.roughnessMap);
            if (sm.metalnessMap) markAsSharedGpuResource(sm.metalnessMap);
            if (sm.emissiveMap) markAsSharedGpuResource(sm.emissiveMap);
            if (typeof sm.roughness === 'number') {
              sm.roughness = Math.max(sm.roughness, 0.18);
            }
            if (typeof sm.envMapIntensity === 'number') {
              sm.envMapIntensity = Math.min(Math.max(sm.envMapIntensity, 0.72), 1.05);
            }
          }
        }
      });
      sharedTemplateCache.set(url, root);
      return root;
    })
    .catch((err) => {
      console.warn(`[Tang1FoodDrinkGlbProps] Failed to load ${url}:`, err);
      return null;
    })
    .finally(() => {
      pendingTemplateLoads.delete(url);
    });

  pendingTemplateLoads.set(url, promise);
  return promise;
}

export interface SharedTang1PropProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  name?: string;
}

function SharedCachedGlbInstance({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  castShadow = true,
  receiveShadow = true,
  name
}: SharedTang1PropProps & { url: string }) {
  const [clonedObj, setClonedObj] = useState<THREE.Object3D | null>(() => {
    const existing = sharedTemplateCache.get(url);
    if (!existing) return null;
    const c = existing.clone(true);
    c.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) {
        n.castShadow = castShadow;
        n.receiveShadow = receiveShadow;
      }
    });
    return c;
  });

  useEffect(() => {
    if (clonedObj) return;
    let cancelled = false;
    loadSharedFoodDrinkTemplate(url).then((tpl) => {
      if (cancelled || !tpl) return;
      const c = tpl.clone(true);
      c.traverse((n) => {
        if ((n as THREE.Mesh).isMesh) {
          n.castShadow = castShadow;
          n.receiveShadow = receiveShadow;
        }
      });
      setClonedObj(c);
    });
    return () => {
      cancelled = true;
    };
  }, [url, castShadow, receiveShadow, clonedObj]);

  const sc: [number, number, number] = Array.isArray(scale) ? scale : [scale, scale, scale];
  return (
    <group name={name} position={position} rotation={rotation} scale={sc}>
      {clonedObj && <primitive object={clonedObj} />}
    </group>
  );
}

/** Ly cà phê sữa đá Việt Nam (`public/models/dovat/tang1/ly_ca_phe.glb`, base height ~0.158m) */
export function CafeCoffeeGlbProp(props: SharedTang1PropProps) {
  return <SharedCachedGlbInstance url={TANG1_COFFEE_GLB_URL} name={props.name ?? 'tang1-ly-ca-phe'} {...props} />;
}

/** Ổ bánh mỳ thịt nướng Việt Nam (`public/models/dovat/tang1/banh_my.glb`, base length ~0.22m) */
export function BakeryBreadGlbProp(props: SharedTang1PropProps) {
  return <SharedCachedGlbInstance url={TANG1_BREAD_GLB_URL} name={props.name ?? 'tang1-banh-my'} {...props} />;
}

/** Bát đồ ăn gốm sứ thịt bò & rau thơm (`public/models/dovat/tang1/bat_do_an.glb`, base diameter ~0.19m) */
export function BbqFoodBowlGlbProp(props: SharedTang1PropProps) {
  return <SharedCachedGlbInstance url={TANG1_BOWL_GLB_URL} name={props.name ?? 'tang1-bat-do-an'} {...props} />;
}
