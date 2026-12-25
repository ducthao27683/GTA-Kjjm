import * as THREE from 'three';
import {
  createLocalCachedProceduralTexture,
  getMobileCappedAnisotropy,
  getSharedArchitecturalPanelSurfaceMap
} from './staticModelLocalCache';

const CHARACTER_SKIP_RE = /skin|face|head|hair|brow|lash|eye|lip|mouth|teeth|tongue|body_kjjm|huong|npc|vrm/i;
const GLASS_MAT_RE = /glass|kinh|acrylic|crystal|bottle|lens|visor|window/i;
const METAL_MAT_RE = /chrome|steel|inox|metal|brass|gold|bronze|silver|frame|rail_rod|shaft_col/i;
const WOOD_STONE_RE = /wood|walnut|oak|maple|ebony|terrazzo|marble|jade|onyx|granite|stone|counter|apron/i;
const FABRIC_MAT_RE = /felt|baize|velvet|cloth|fabric|cushion|leather_matte/i;

const SRGB_COLOR_TEXTURE_SLOTS = ['map', 'emissiveMap'] as const;
const LINEAR_DATA_TEXTURE_SLOTS = [
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'bumpMap',
  'alphaMap',
  'displacementMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'specularIntensityMap'
] as const;

export function calibrateTextureColorSpaceAndSampling(
  tex: THREE.Texture | null | undefined,
  isColorMap: boolean,
  maxAnisotropyOverride?: number
): void {
  if (!tex || !tex.isTexture) return;
  const maxAniso = maxAnisotropyOverride ?? getMobileCappedAnisotropy();
  const targetSpace = isColorMap ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (tex.colorSpace !== targetSpace) {
    tex.colorSpace = targetSpace;
    tex.needsUpdate = true;
  }
  if (tex.anisotropy !== maxAniso) {
    tex.anisotropy = maxAniso;
  }
  // Enable mipmaps on standard power-of-two / image / canvas textures (skip tiny non-mip DataTextures)
  if (!(tex instanceof THREE.DataTexture) && !(tex instanceof THREE.CompressedTexture)) {
    const img = tex.image as { width?: number; height?: number } | undefined;
    if (img && (img.width ?? 0) >= 32 && (img.height ?? 0) >= 32 && !tex.generateMipmaps) {
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
    }
  }
}

/**
 * Enforces strict ACESFilmicToneMapping-compatible color spaces across all material texture slots:
 *  - `map`, `emissiveMap` -> `THREE.SRGBColorSpace` (prevents washed-out or overly dark diffuse/emissive)
 *  - `normalMap`, `roughnessMap`, `metalnessMap`, `aoMap`, `bumpMap`, `alphaMap` -> `THREE.NoColorSpace` (Linear,
 *    preventing gamma-warped normals or plastic over-glossy roughness under ACES tone mapping)
 */
export function calibrateMaterialTextureSlots(
  mat: THREE.Material | null | undefined,
  maxAnisotropyOverride?: number
): void {
  if (!mat) return;
  const rec = mat as unknown as Record<string, unknown>;
  const colorSlotRefs = new Set<THREE.Texture>();

  for (const slot of SRGB_COLOR_TEXTURE_SLOTS) {
    const tex = rec[slot] as THREE.Texture | null | undefined;
    if (tex && tex.isTexture) {
      colorSlotRefs.add(tex);
      calibrateTextureColorSpaceAndSampling(tex, true, maxAnisotropyOverride);
    }
  }

  for (const slot of LINEAR_DATA_TEXTURE_SLOTS) {
    const tex = rec[slot] as THREE.Texture | null | undefined;
    // Only set Linear space if the texture is not also bound as a diffuse/emissive color map
    if (tex && tex.isTexture && !colorSlotRefs.has(tex)) {
      calibrateTextureColorSpaceAndSampling(tex, false, maxAnisotropyOverride);
    }
  }
}

/**
 * Calibrates Hero `.glb` assets (Panoramic Glass Elevator, Luxury Jade-Onyx Bar,
 * Arcade Cabinets, Billiards Table, Fountain Benches, Vehicles, Streamed Props):
 *  - Enables frustum culling (`frustumCulled = true` with valid boundingSphere) on static meshes
 *  - Disables real-time shadow casting/receiving globally for 60 FPS mobile GPU budget
 *  - Preserves emissive LEDs, arcade CRT/LCD screens, and backlit jade panels for selective Bloom
 *  - Calibrates PBR roughness, metalness, and `envMapIntensity` (~0.85–1.15)
 */
export function calibrateHeroGlbAsset(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData._cinematicHeroCalibrated) return;
    mesh.userData._cinematicHeroCalibrated = true;

    const matsForShadow = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const primaryHeroMat = matsForShadow[0] as THREE.MeshStandardMaterial | undefined;
    const isHeroTransOrGlow =
      Boolean(primaryHeroMat?.transparent) || ((primaryHeroMat?.emissiveIntensity ?? 0) >= 0.75);
    mesh.castShadow = !isHeroTransOrGlow;
    mesh.receiveShadow = !Boolean(primaryHeroMat?.transparent);

    const isSkinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh;
    if (!isSkinned) {
      if (mesh.geometry && !mesh.geometry.boundingSphere) {
        mesh.geometry.computeBoundingSphere();
      }
      mesh.frustumCulled = true;
    }

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const mat = m as THREE.MeshStandardMaterial;
      if (!mat) continue;

      const tag = `${mesh.name || ''} ${mat.name || ''}`;
      calibrateMaterialTextureSlots(mat);
      if (CHARACTER_SKIP_RE.test(tag)) continue;

      const hasEmissive =
        Boolean(mat.emissiveMap) ||
        ((mat.emissiveIntensity ?? 0) >= 0.16 &&
          Boolean(mat.emissive) &&
          (mat.emissive.r > 0.04 || mat.emissive.g > 0.04 || mat.emissive.b > 0.04));

      // Preserve emissive screens, neon marquees, and LED strips untouched!
      if (hasEmissive && (mat.emissiveIntensity ?? 0) >= 0.55) {
        continue;
      }

      if ( typeof mat.roughness === 'number' && typeof mat.metalness === 'number') {
        if (mat.transparent || GLASS_MAT_RE.test(tag)) {
          mat.roughness = Math.min(mat.roughness, 0.08);
          mat.envMapIntensity = 1.15;
        } else if (mat.metalness >= 0.62 || METAL_MAT_RE.test(tag)) {
          mat.metalness = Math.max(mat.metalness, 0.86);
          mat.roughness = THREE.MathUtils.clamp(mat.roughness, 0.14, 0.28);
          mat.envMapIntensity = 1.05;
        } else if (FABRIC_MAT_RE.test(tag)) {
          mat.roughness = Math.max(mat.roughness, 0.80);
          mat.metalness = Math.min(mat.metalness, 0.04);
          mat.envMapIntensity = 0.38;
        } else if (WOOD_STONE_RE.test(tag)) {
          mat.roughness = THREE.MathUtils.clamp(mat.roughness, 0.22, 0.42);
          mat.envMapIntensity = 0.88;
        } else {
          mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 0, 0.85);
        }
      }
    }
  });
}

/**
 * Progressive scene auditor for procedural mall architecture, real-image walls, partitions & signage:
 *  - Disables castShadow / receiveShadow globally
 *  - Enables frustum culling on static meshes
 *  - Enforces SRGBColorSpace, mobile-capped anisotropy (<= 4), mipmaps, and pairs real-image
 *    architectural walls/partitions with subtle procedural roughness/bump maps
 */
export function polishMallArchitectureSubtree(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  const archSurfaceMap = getSharedArchitecturalPanelSurfaceMap();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData._mallCinematicArchPolished) return;
    mesh.userData._mallCinematicArchPolished = true;

    const archMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const firstArchStd = archMats[0] as THREE.MeshStandardMaterial | undefined;
    if (firstArchStd && !firstArchStd.transparent && (firstArchStd.emissiveIntensity ?? 0) < 0.75) {
      mesh.receiveShadow = true;
    }

    const isSkinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh;
    if (!isSkinned && !mesh.userData?.occlusionExempt) {
      if (mesh.geometry && !mesh.geometry.boundingSphere) {
        mesh.geometry.computeBoundingSphere();
      }
      mesh.frustumCulled = true;
    }

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std) continue;
      const tag = `${mesh.name || ''} ${std.name || ''}`;
      calibrateMaterialTextureSlots(std);
      if (CHARACTER_SKIP_RE.test(tag)) continue;

      if (typeof std.roughness !== 'number') continue;

      const isStrongEmissive = (std.emissiveIntensity ?? 0) >= 0.75;
      if (isStrongEmissive) continue;

      // Pair real-image wall/partition/mural planes with subtle architectural panel roughness & micro-bump!
      if (
        std.map &&
        !std.roughnessMap &&
        !std.bumpMap &&
        !std.normalMap &&
        !std.transparent &&
        mesh.geometry instanceof THREE.PlaneGeometry
      ) {
        std.roughnessMap = archSurfaceMap;
        std.bumpMap = archSurfaceMap;
        std.bumpScale = 0.0042;
        std.roughness = THREE.MathUtils.clamp(std.roughness, 0.34, 0.48);
        std.envMapIntensity = Math.max(std.envMapIntensity ?? 0, 0.72);
        std.needsUpdate = true;
      } else if (!std.transparent) {
        if (std.roughness <= 0.62 && (std.envMapIntensity === undefined || std.envMapIntensity < 0.75)) {
          std.envMapIntensity = std.metalness >= 0.5 ? 1.0 : 0.85;
        }
      }
    }
  });
}

/** Clean procedural Terrazzo stone aggregate albedo texture (`256x256` mobile-cached) */
export function getSharedTerrazzoShaderTexture(): THREE.Texture {
  const tex = createLocalCachedProceduralTexture(
    'cinematic_terrazzo_aggregate_v1',
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#ede8e0';
      ctx.fillRect(0, 0, 256, 256);
      const chips = ['#cfc5b7', '#b5a898', '#d9c6b0', '#8f8579', '#f7f3ec'];
      for (let i = 0; i < 420; i++) {
        const x = (i * 173) % 256;
        const y = (i * 293) % 256;
        const r = 1.4 + (i % 4) * 0.85;
        ctx.fillStyle = chips[i % chips.length];
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r * 1.1, y + r * 0.4);
        ctx.lineTo(x - r * 0.8, y + r * 0.9);
        ctx.closePath();
        ctx.fill();
      }
    },
    (t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(32, 32);
      t.anisotropy = getMobileCappedAnisotropy();
    }
  );
  return tex;
}
