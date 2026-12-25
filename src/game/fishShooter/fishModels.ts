import * as THREE from 'three';
import { FISH_ROSTER, type FishSpeciesDef, type FishSpeciesId } from './types';

interface CachedFishTexture {
  texture: THREE.Texture;
  aspect: number; // width / height
}

const fishTextureCache = new Map<FishSpeciesId, CachedFishTexture>();
const textureLoader = new THREE.TextureLoader();
let preloadStarted = false;
let sharedHitRingTex: THREE.Texture | null = null;

function getSharedHitRingTexture(): THREE.Texture {
  if (!sharedHitRingTex) {
    sharedHitRingTex = textureLoader.load('/textures/gameshop/Fishing/effects/hit_ring.webp', (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
    });
    sharedHitRingTex.colorSpace = THREE.SRGBColorSpace;
  }
  return sharedHitRingTex;
}

/**
 * Preloads all 32 extracted transparent `.PNG` fish sprites from `/textures/gameshop/Fishing/`.
 */
export function ensureFishGlbLoaded(onLoaded?: () => void): void {
  if (!preloadStarted) {
    preloadStarted = true;
    for (const sp of FISH_ROSTER) {
      textureLoader.load(
        sp.pngUrl,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = true;
          const img = tex.image as { width?: number; height?: number } | undefined;
          const aspect =
            img && img.width && img.height && img.height > 0 ? img.width / img.height : 1.45;
          fishTextureCache.set(sp.id, { texture: tex, aspect });
        }
      );
    }
  }
  onLoaded?.();
}

// Shared subdivided sprite plane geometry for smooth GPU S-wave tail undulation
const SHARED_SPRITE_GEO = new THREE.PlaneGeometry(1, 1, 12, 4);
const SHARED_SHADOW_GEO = new THREE.CircleGeometry(0.45, 16);

/** Compact display scale so the zoomed-out ocean map reveals many distinct schools of fish at once */
export const FISH_DISPLAY_SCALE = 0.62;

export interface FishRig {
  root: THREE.Group;
  spriteTiltGroup: THREE.Group;
  spriteMesh: THREE.Mesh;
  hitGlowRing: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  hpBarGroup?: THREE.Group;
  hpFillMesh?: THREE.Mesh;
  hpFillMat?: THREE.MeshBasicMaterial;
  auraRing?: THREE.Mesh;
  swimUniform: { value: number };
  hitFlashUniform: { value: number };
  flipUniform: { value: number }; // +1 facing right, -1 facing left
  aspectRatio: number;
}

function createFishSpriteShaderMaterial(
  tex: THREE.Texture | null,
  fallbackColor: string,
  species: FishSpeciesDef
): {
  material: THREE.ShaderMaterial;
  swimUniform: { value: number };
  hitFlashUniform: { value: number };
  flipUniform: { value: number };
} {
  const swimUniform = { value: 0 };
  const hitFlashUniform = { value: 0 };
  const flipUniform = { value: 1 };
  const wagAmp = species.uprightSprite ? 0.032 : species.tier === 'boss' ? 0.045 : 0.062;

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: tex },
      uHasMap: { value: tex ? 1.0 : 0.0 },
      uFallbackColor: { value: new THREE.Color(fallbackColor) },
      uSwimPhase: swimUniform,
      uHitFlash: hitFlashUniform,
      uFlipX: flipUniform,
      uWagAmp: { value: wagAmp }
    },
    vertexShader: /* glsl */ `
      uniform float uSwimPhase;
      uniform float uFlipX;
      uniform float uWagAmp;
      varying vec2 vUv;

      void main() {
        // Flip U horizontally when swimming right-to-left so fish NEVER turns upside down!
        vUv = vec2(uFlipX > 0.0 ? uv.x : (1.0 - uv.x), uv.y);

        vec3 pos = position;
        // Head is at uv.x = 1 (when uFlipX=+1) or uv.x = 0 (when uFlipX=-1)
        float headToTail = uFlipX > 0.0 ? (1.0 - uv.x) : uv.x;
        float tailMask = smoothstep(0.12, 1.0, headToTail);
        pos.y += sin(uSwimPhase - headToTail * 4.4) * uWagAmp * tailMask;
        pos.z += cos(uSwimPhase - headToTail * 3.6) * (uWagAmp * 0.55) * tailMask;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform vec3 uFallbackColor;
      uniform float uHitFlash;
      varying vec2 vUv;

      void main() {
        vec4 texel;
        if (uHasMap > 0.5) {
          texel = texture2D(uMap, vUv);
        } else {
          float d = length((vUv - vec2(0.5)) * vec2(1.0, 1.5));
          float a = smoothstep(0.5, 0.42, d);
          texel = vec4(uFallbackColor, a);
        }

        if (texel.a < 0.03) discard;

        // Crisp hit-flash glow ("mỗi con cá khi bị bắn trúng sẽ có hiệu ứng lóe sáng")
        float flash = clamp(uHitFlash, 0.0, 1.0);
        vec3 flashTint = vec3(1.0, 0.97, 0.78);
        vec3 litRgb = mix(texel.rgb, flashTint, flash * 0.78) + flashTint * (flash * 0.55);

        gl_FragColor = vec4(litRgb, texel.a);
        #include <colorspace_fragment>
      }
    `
  });

  return { material, swimUniform, hitFlashUniform, flipUniform };
}

/**
 * Builds a high-clarity PNG-sprite 3D aquarium fish rig scaled accurately to species size,
 * complete with camera-facing tilt, tail-wag shader, dazzling hit-flash halo, seabed shadow,
 * Boss/Bomb aura ring, and multi-hit HP bar!
 */
export function buildProceduralFish3D(species: FishSpeciesDef): FishRig {
  ensureFishGlbLoaded();

  const root = new THREE.Group();

  // Tilt sprite plane toward the zoomed-out overhead PerspectiveCamera so PNG artwork faces the player crisp & full-color
  const spriteTiltGroup = new THREE.Group();
  spriteTiltGroup.rotation.x = -1.46;
  root.add(spriteTiltGroup);

  const cached = fishTextureCache.get(species.id) ?? null;
  const initialAspect = cached ? cached.aspect : species.uprightSprite ? 0.95 : 1.52;

  const { material, swimUniform, hitFlashUniform, flipUniform } = createFishSpriteShaderMaterial(
    cached ? cached.texture : null,
    species.primaryColor,
    species
  );

  const spriteMesh = new THREE.Mesh(SHARED_SPRITE_GEO, material);
  const w = species.spriteWidth * FISH_DISPLAY_SCALE;
  const h = w / Math.max(0.45, initialAspect);
  spriteMesh.scale.set(w, h, 1);
  spriteMesh.renderOrder =
    species.tier === 'boss'
      ? 16
      : species.tier === 'giant' || species.tier === 'bomb'
        ? 14
        : species.tier === 'large'
          ? 12
          : species.tier === 'medium'
            ? 10
            : 8;
  spriteTiltGroup.add(spriteMesh);

  const rig: FishRig = {
    root,
    spriteTiltGroup,
    spriteMesh,
    hitGlowRing: null as unknown as THREE.Mesh,
    shadowMesh: null as unknown as THREE.Mesh,
    swimUniform,
    hitFlashUniform,
    flipUniform,
    aspectRatio: initialAspect
  };

  // If texture wasn't cached yet on first wave, bind immediately once loaded
  if (!cached) {
    textureLoader.load(species.pngUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const img = tex.image as { width?: number; height?: number } | undefined;
      const aspect =
        img && img.width && img.height && img.height > 0 ? img.width / img.height : initialAspect;
      fishTextureCache.set(species.id, { texture: tex, aspect });
      material.uniforms.uMap.value = tex;
      material.uniforms.uHasMap.value = 1.0;
      rig.aspectRatio = aspect;
      spriteMesh.scale.set(w, w / Math.max(0.45, aspect), 1);
    });
  }

  // Luminous 4-point star impact ring sprite (`hit_ring.webp`) flashing over the fish when struck!
  const hitGlowRing = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.24, w * 1.24),
    new THREE.MeshBasicMaterial({
      map: getSharedHitRingTexture(),
      color: '#fef08a',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    })
  );
  hitGlowRing.position.z = 0.05;
  hitGlowRing.renderOrder = spriteMesh.renderOrder + 2;
  spriteTiltGroup.add(hitGlowRing);
  rig.hitGlowRing = hitGlowRing;

  // Soft seabed shadow resting just above the auto-scaled table background image plane (Y = -0.36)
  const shadowMesh = new THREE.Mesh(
    SHARED_SHADOW_GEO,
    new THREE.MeshBasicMaterial({
      color: '#021322',
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0.12, -0.32, 0.16);
  shadowMesh.scale.set(w * 0.88, h * 0.52, 1);
  shadowMesh.renderOrder = 2;
  root.add(shadowMesh);
  rig.shadowMesh = shadowMesh;

  // Boss / Bomb subtle glowing aura ring (no rectangular HP bar boxes blocking the map!)
  if (species.tier === 'boss' || species.tier === 'bomb' || species.tier === 'giant') {
    const ringCol =
      species.tier === 'bomb' ? '#fb7185' : species.tier === 'boss' ? '#fde047' : '#38bdf8';
    const auraRing = new THREE.Mesh(
      new THREE.RingGeometry(w * 0.44, w * 0.51, 32),
      new THREE.MeshBasicMaterial({
        color: ringCol,
        transparent: true,
        opacity: species.tier === 'boss' ? 0.62 : 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    auraRing.position.z = -0.04;
    spriteTiltGroup.add(auraRing);
    rig.auraRing = auraRing;
  }

  return rig;
}
