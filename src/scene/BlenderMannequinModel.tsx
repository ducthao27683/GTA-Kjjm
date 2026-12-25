import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { getSharedCompressedGLTFLoader } from './gltfCompressionRuntime';
import { getSharedCottonWeaveBump } from './npcGeometryAndTextures';
import { getSharedBrushedMetalWearMap } from './roundedCushionGeo';

export type BlenderMannequinVariant =
  | 'boutique_bust'
  | 'female_fashion'
  | 'male_streetwear'
  | 'sport_runner_male'
  | 'sport_runner_female';

const MANNEQUIN_GLB_URLS: Record<BlenderMannequinVariant, string> = {
  boutique_bust: '/models/npcs/mannequins/mannequin_boutique_bust.glb',
  female_fashion: '/models/npcs/mannequins/mannequin_female_fashion.glb',
  male_streetwear: '/models/npcs/mannequins/mannequin_male_streetwear.glb',
  sport_runner_male: '/models/npcs/mannequins/mannequin_sport_runner_male.glb',
  sport_runner_female: '/models/npcs/mannequins/mannequin_sport_runner_female.glb'
};

const templateCache = new Map<BlenderMannequinVariant, THREE.Object3D>();
const pendingLoads = new Map<BlenderMannequinVariant, Promise<THREE.Object3D>>();

function loadMannequinTemplate(variant: BlenderMannequinVariant): Promise<THREE.Object3D> {
  const cached = templateCache.get(variant);
  if (cached) return Promise.resolve(cached);
  const existing = pendingLoads.get(variant);
  if (existing) return existing;

  const p = new Promise<THREE.Object3D>((resolve, reject) => {
    getSharedCompressedGLTFLoader().load(
      MANNEQUIN_GLB_URLS[variant],
      (gltf) => {
        templateCache.set(variant, gltf.scene);
        pendingLoads.delete(variant);
        resolve(gltf.scene);
      },
      undefined,
      (err) => {
        pendingLoads.delete(variant);
        reject(err);
      }
    );
  });
  pendingLoads.set(variant, p);
  return p;
}

export interface BlenderMannequinModelProps {
  variant: BlenderMannequinVariant;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  topColor?: string;
  bottomColor?: string;
  innerColor?: string;
  accentColor?: string;
  shoeColor?: string;
  hatColor?: string;
  showHat?: boolean;
  castShadow?: boolean;
  onClick?: () => void;
}

/**
 * Shared GPU-cached Blender 5.3 sculpted mannequin renderer with dynamic garment tinting,
 * woven cotton bump depth, brushed steel baseplate patina, and cinema clearcoat contrast.
 */
export function BlenderMannequinModel({
  variant,
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  topColor,
  bottomColor,
  innerColor,
  accentColor,
  shoeColor,
  hatColor,
  showHat,
  castShadow = true,
  onClick
}: BlenderMannequinModelProps) {
  const [template, setTemplate] = useState<THREE.Object3D | null>(
    () => templateCache.get(variant) ?? null
  );

  useEffect(() => {
    let cancelled = false;
    loadMannequinTemplate(variant)
      .then((scene) => {
        if (!cancelled) setTemplate(scene);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [variant]);

  const clothBump = useMemo(() => getSharedCottonWeaveBump(), []);
  const metalWear = useMemo(() => getSharedBrushedMetalWearMap(), []);

  const instance = useMemo(() => {
    if (!template) return null;
    const cloned = template.clone(true);
    const shouldShowHat =
      showHat !== undefined
        ? showHat
        : variant === 'sport_runner_male' || variant === 'sport_runner_female' || Boolean(hatColor);

    cloned.traverse((obj) => {
      if (obj.name === 'CapCrown' || obj.name === 'CapVisor') {
        obj.visible = shouldShowHat;
      }
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;

      const orig = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const mat = orig.clone() as THREE.MeshStandardMaterial;
      const n = mat.name || '';

      if (n === 'Mat_GarmentTop') {
        if (topColor) mat.color.set(topColor);
        mat.bumpMap = clothBump;
        mat.bumpScale = 0.008;
      } else if (n === 'Mat_GarmentBottom') {
        if (bottomColor) mat.color.set(bottomColor);
        mat.bumpMap = clothBump;
        mat.bumpScale = 0.009;
      } else if (n === 'Mat_GarmentInner') {
        if (innerColor) mat.color.set(innerColor);
        mat.bumpMap = clothBump;
        mat.bumpScale = 0.007;
      } else if (n === 'Mat_GarmentAccent') {
        if (accentColor) mat.color.set(accentColor);
      } else if (n === 'Mat_GarmentShoe') {
        if (shoeColor) mat.color.set(shoeColor);
      } else if (n === 'Mat_GarmentHat') {
        if (hatColor) mat.color.set(hatColor);
        mat.bumpMap = clothBump;
        mat.bumpScale = 0.006;
      } else if (n === 'Mat_BaseChrome') {
        mat.bumpMap = metalWear;
        mat.bumpScale = 0.003;
      }

      if ('envMapIntensity' in mat) {
        mat.envMapIntensity = n === 'Mat_MannequinBody' || n === 'Mat_BaseChrome' ? 1.15 : 0.82;
      }
      mat.needsUpdate = true;
      mesh.material = mat;
    });

    return cloned;
  }, [
    template,
    variant,
    topColor,
    bottomColor,
    innerColor,
    accentColor,
    shoeColor,
    hatColor,
    showHat,
    castShadow,
    clothBump,
    metalWear
  ]);

  useEffect(() => {
    return () => {
      if (!instance) return;
      instance.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      });
    };
  }, [instance]);

  if (!instance) return null;

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      scale={[scale, scale, scale]}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
    >
      <primitive object={instance} />
    </group>
  );
}
