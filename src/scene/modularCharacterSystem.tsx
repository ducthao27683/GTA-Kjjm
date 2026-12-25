import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useSafeGLTF } from './safeTextureLoader';
import type { PlayableCharacterId } from '../store/useGameStore';

/**
 * ============================================================================
 * MODULAR CHARACTER ARCHITECTURE (Head / Body / Hair / Outfit / PhuKien)
 * ============================================================================
 * Every playable character owns a dedicated directory under `/models/<charId>/`
 * organized into 5 standardized modular subfolders:
 *   - Head/    : Sculpted head & face GLB
 *   - Body/    : Master 53-bone rigged Human Body GLB
 *   - Hair/    : Standalone hairstyle GLBs (RULE: ONLY 1 active Hair GLB at a time!
 *                When changing hairstyle at Hair Salon, the old Hair GLB is unmounted
 *                and replaced by the newly selected Hair GLB.)
 *   - Outfit/  : Standalone garment-only GLBs (zero duplicate body meshes! Overlaid
 *                directly onto the Human Body's 53-bone master Skeleton when trying on
 *                or equipping purchased wardrobe items.)
 *   - PhuKien/ : Footwear (shoes/boots), glasses, hats, watches, handheld accessories
 *                (RULE: All footwear meshes auto-hide whenever wearing Patin skates!)
 */

export interface CharacterModularCatalog {
  root: string;
  head: string;
  body: string;
  hair: Record<string, string>;
  outfit: Record<string, string>;
  phukien: Record<string, string>;
}

export const CHARACTER_MODULAR_CATALOG: Record<'kjj', CharacterModularCatalog> = {
  kjj: {
    root: '/models/characters/kjjm',
    head: '/models/characters/kjjm/Head/head.glb',
    body: '/models/characters/kjjm/Body/body.glb',
    hair: {
      default: '/models/characters/kjjm/Hair/hair_bob_default.glb',
      bob: '/models/characters/kjjm/Hair/hair_bob_default.glb',
      ponytail: '/models/characters/kjjm/Hair/hair_ponytail.glb',
      long_wave: '/models/characters/kjjm/Hair/hair_long_wave.glb',
      pixie: '/models/characters/kjjm/Hair/hair_pixie.glb'
    },
    outfit: {
      default_top: '/models/characters/kjjm/Outfit/outfit_default_top.glb',
      default_bottom: '/models/characters/kjjm/Outfit/outfit_default_bottom.glb',
      chic_polo: '/models/characters/kjjm/Outfit/outfit_chic_polo.glb',
      chic_midi_skirt: '/models/characters/kjjm/Outfit/outfit_chic_midi_skirt.glb',
      wardrobe_pack: '/models/characters/kjjm/Outfit/wardrobe_pack.glb'
    },
    phukien: {
      shoes_crocs: '/models/characters/kjjm/PhuKien/shoes_crocs.glb',
      watch_silver: '/models/characters/kjjm/PhuKien/watch_silver.glb',
      hat_cap: '/models/characters/kjjm/PhuKien/hat_cap.glb',
      glasses_fashion: '/models/characters/kjjm/PhuKien/glasses_fashion.glb'
    }
  }
};

export function getCharacterModularCatalog(_characterId: PlayableCharacterId): CharacterModularCatalog {
  return CHARACTER_MODULAR_CATALOG.kjj;
}

/**
 * Resolves the single active Hair `.glb` URL for a given Hair Salon style ID.
 * Rule: At any point in time, ONLY 1 Hair GLB is mounted for the active character.
 */
export function resolveSalonHairGlbUrl(
  characterId: PlayableCharacterId,
  salonStyleId: string | null | undefined
): string | null {
  if (!salonStyleId) return null;
  const cat = getCharacterModularCatalog(characterId);
  const id = salonStyleId.toLowerCase();
  if (id.includes('pony') || id.includes('buoc') || id.includes('high') || id.includes('bun')) {
    return cat.hair.ponytail;
  }
  if (id.includes('wave') || id.includes('long') || id.includes('xoan') || id.includes('dai') || id.includes('curl')) {
    return cat.hair.long_wave;
  }
  if (id.includes('pixie') || id.includes('short') || id.includes('ngan') || id.includes('tomboy')) {
    return cat.hair.pixie;
  }
  return cat.hair.bob;
}

/**
 * Returns true if a mesh name represents default footwear (shoes, crocs, straps, holes, or combat boots)
 * that MUST be hidden whenever the player puts on Patin skates or equips alternate shoes.
 */
export function isDefaultFootwearMeshName(meshName: string): boolean {
  const n = meshName || '';
  return (
    n === 'Mesh_Shoes_Left' ||
    n === 'Mesh_Shoes_Right' ||
    n === 'Mesh_Shoes_Left_Strap' ||
    n === 'Mesh_Shoes_Right_Strap' ||
    n.startsWith('Mesh_Shoes_Default') ||
    n.startsWith('Mesh_Shoes_Boots') ||
    n.startsWith('Mesh_CrocsHoles') ||
    n.startsWith('Mesh_NuPolice_Boot')
  );
}

/**
 * Modular GLB Part Overlay Component:
 * Loads a standalone garment (`Outfit/*.glb`), hairstyle (`Hair/*.glb`), or accessory (`PhuKien/*.glb`)
 * and binds every SkinnedMesh directly onto the Human Body's 53-bone master Skeleton so it deforms
 * 1:1 with zero duplicate armatures and auto-disposes when swapped out!
 */
export function ModularGlbPartOverlay({
  url,
  masterSkeleton,
  masterBindMatrix,
  tintHex,
  visible = true
}: {
  url: string;
  masterSkeleton: THREE.Skeleton | null;
  masterBindMatrix: THREE.Matrix4 | null;
  tintHex?: string | null;
  visible?: boolean;
}) {
  const gltf = useSafeGLTF(url);

  const boundGroup = useMemo(() => {
    if (!gltf?.scene || !masterSkeleton) return null;
    const container = new THREE.Group();
    container.name = `modular-part-${url.split('/').pop() ?? 'item'}`;

    const masterBoneByName = new Map<string, THREE.Bone>();
    for (const b of masterSkeleton.bones) {
      masterBoneByName.set(b.name, b);
    }

    gltf.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const clonedGeo = mesh.geometry.clone();
      const rawMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const clonedMats = rawMats.map((m) => {
        const cm = m ? m.clone() : new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 });
        if (tintHex && 'color' in cm && (cm as THREE.MeshStandardMaterial).color) {
          (cm as THREE.MeshStandardMaterial).color.set(tintHex);
        }
        return cm;
      });
      const matOut = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];

      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        const srcSkinned = mesh as THREE.SkinnedMesh;
        // Remap skin bone indices onto masterSkeleton if bone ordering differs
        const srcBones = srcSkinned.skeleton?.bones ?? [];
        const canBindDirectly =
          srcBones.length === masterSkeleton.bones.length &&
          srcBones.every((sb, idx) => masterSkeleton.bones[idx]?.name === sb.name);

        const skinned = new THREE.SkinnedMesh(clonedGeo, matOut);
        skinned.name = mesh.name;
        skinned.castShadow = true;
        skinned.receiveShadow = true;
        skinned.frustumCulled = false;

        if (!canBindDirectly && srcBones.length > 0) {
          const remap = srcBones.map((sb) => {
            const mb = masterBoneByName.get(sb.name);
            return mb ? masterSkeleton.bones.indexOf(mb) : 0;
          });
          const skinIdxAttr = clonedGeo.getAttribute('skinIndex');
          if (skinIdxAttr) {
            for (let i = 0; i < skinIdxAttr.count; i++) {
              skinIdxAttr.setXYZW(
                i,
                remap[skinIdxAttr.getX(i)] ?? 0,
                remap[skinIdxAttr.getY(i)] ?? 0,
                remap[skinIdxAttr.getZ(i)] ?? 0,
                remap[skinIdxAttr.getW(i)] ?? 0
              );
            }
            skinIdxAttr.needsUpdate = true;
          }
        }
        skinned.bind(masterSkeleton, masterBindMatrix ?? srcSkinned.bindMatrix);
        container.add(skinned);
      } else {
        const staticMesh = new THREE.Mesh(clonedGeo, matOut);
        staticMesh.name = mesh.name;
        staticMesh.castShadow = true;
        staticMesh.receiveShadow = true;
        container.add(staticMesh);
      }
    });

    return container;
  }, [gltf, masterSkeleton, masterBindMatrix, url, tintHex]);

  useEffect(() => {
    return () => {
      if (!boundGroup) return;
      boundGroup.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
          const ms = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of ms) mat?.dispose();
        }
      });
    };
  }, [boundGroup]);

  if (!boundGroup || !visible) return null;
  return <primitive object={boundGroup} />;
}
