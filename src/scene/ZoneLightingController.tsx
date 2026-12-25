import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { livePlayerTransform } from './characterRefinement';
import { liveOrbitCameraState } from './CinematicOrbitCamera';
import { liveShopLightingAtmosphere } from './MallCinematicShopLighting';

/**
 * ============================================================================
 * 7-ZONE DYNAMIC CINEMATIC LIGHTING, FOGEXP2 & CAFE/BBQ STEAM CONTROLLER
 * ============================================================================
 * Smoothly blends `THREE.FogExp2` (color + density), `scene.background`,
 * Hemisphere Sky/Ground Fill, Key Directional Light, Rim/Backlight, and a
 * local Accent Light across the 7 signature mall zones at 60 FPS (zero GC):
 *
 *  - Zone 1 (Main Lobby Car/Motorbike Showcase): Warm 3500K sunbeams + cool 5500K spotlights
 *  - Zone 2 (Central Atrium Fountain/Escalators/Elevators): Airy skylight + warm underwater amber glow
 *  - Zone 3 (Fashion Boutiques): Warm 3100K track lights
 *  - Zone 4 (Coffee Shop & BBQ Hotpot): Cozy 2700K amber-crimson glow + lightweight THREE.Points steam
 *  - Zone 5 (Game Center & Toy/Claw Arcade): Dim ambient + vibrant magenta/cyan emissive neon
 *  - Zone 6 (WinMart Grocery Aisles): Rhythmic 4800K linear lights + bright coolers
 *  - Zone 7 (Beauty & Nail Salon): Soft 3800K champagne ring-light glow
 */

export type CinematicZoneId =
  | 'zone1_showcase'
  | 'zone2_atrium'
  | 'zone3_fashion'
  | 'zone4_cafe_bbq'
  | 'zone5_gamecenter'
  | 'zone6_winmart'
  | 'zone7_beauty'
  | 'villa_interior';

interface ZoneLightPalette {
  fogColor: THREE.Color;
  fogDensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  accentColor: THREE.Color;
  accentIntensity: number;
}

const ZONE_PALETTES: Record<CinematicZoneId, ZoneLightPalette> = {
  // Zone 1 (Main Lobby Showcases): Gentle natural daytime ceiling light + crisp studio vehicle accents
  zone1_showcase: {
    fogColor: new THREE.Color('#eef1f5'),
    fogDensity: 0.0024,
    hemiSky: new THREE.Color('#f6f8fb'),
    hemiGround: new THREE.Color('#a8a198'),
    hemiIntensity: 0.92,
    keyColor: new THREE.Color('#fffaf0'),
    keyIntensity: 0.88,
    rimColor: new THREE.Color('#dceeff'),
    rimIntensity: 0.36,
    accentColor: new THREE.Color('#eef7ff'),
    accentIntensity: 0.85
  },

  // Zone 2 (Main Lobby / Corridors / Atrium): Soft, balanced natural daytime ceiling light ("đèn trần nhẹ, đủ như sáng ban ngày bình thường")
  zone2_atrium: {
    fogColor: new THREE.Color('#edf2f7'),
    fogDensity: 0.0022,
    hemiSky: new THREE.Color('#f4f8fc'),
    hemiGround: new THREE.Color('#b6aa99'),
    hemiIntensity: 0.92,
    keyColor: new THREE.Color('#fffbf4'),
    keyIntensity: 0.85,
    rimColor: new THREE.Color('#d6e8fa'),
    rimIntensity: 0.30,
    accentColor: new THREE.Color('#fff4e0'),
    accentIntensity: 0.65
  },

  // Zone 3 (Fashion Boutiques): Global fill dims inside so strong ceiling track lights, pendants & shelf lights dominate!
  zone3_fashion: {
    fogColor: new THREE.Color('#ddd2c6'),
    fogDensity: 0.0068,
    hemiSky: new THREE.Color('#ffe9ca'),
    hemiGround: new THREE.Color('#706153'),
    hemiIntensity: 0.86,
    keyColor: new THREE.Color('#ffdca8'),
    keyIntensity: 0.78,
    rimColor: new THREE.Color('#ffcb8e'),
    rimIntensity: 0.36,
    accentColor: new THREE.Color('#ffe0b2'),
    accentIntensity: 1.45
  },

  // Zone 4 (Coffee Shop & BBQ Hotpot): Cozy 2700K golden pendant & counter lights with warm cinematic mist
  zone4_cafe_bbq: {
    fogColor: new THREE.Color('#cdb29d'),
    fogDensity: 0.0078,
    hemiSky: new THREE.Color('#ffd29e'),
    hemiGround: new THREE.Color('#5e2318'),
    hemiIntensity: 0.82,
    keyColor: new THREE.Color('#ffb366'),
    keyIntensity: 0.72,
    rimColor: new THREE.Color('#ff7a45'),
    rimIntensity: 0.48,
    accentColor: new THREE.Color('#ff9b4e'),
    accentIntensity: 1.85
  },

  // Zone 5 (Game Center & Billiards/Bar): Moody dark cinema backdrop sculpted by golden pendants, cabinet lights & neon
  zone5_gamecenter: {
    fogColor: new THREE.Color('#1a142c'),
    fogDensity: 0.0086,
    hemiSky: new THREE.Color('#5b3c88'),
    hemiGround: new THREE.Color('#142536'),
    hemiIntensity: 0.56,
    keyColor: new THREE.Color('#ffe2c4'),
    keyIntensity: 0.54,
    rimColor: new THREE.Color('#38bdf8'),
    rimIntensity: 0.72,
    accentColor: new THREE.Color('#f59e0b'),
    accentIntensity: 2.05
  },

  // Zone 6 (WinMart Supermarket): Driven by strong 4800K ceiling bays, golden produce pendants & crisp white cooler lights
  zone6_winmart: {
    fogColor: new THREE.Color('#dce8ef'),
    fogDensity: 0.0062,
    hemiSky: new THREE.Color('#f2faff'),
    hemiGround: new THREE.Color('#7f909c'),
    hemiIntensity: 0.88,
    keyColor: new THREE.Color('#f5fbff'),
    keyIntensity: 0.80,
    rimColor: new THREE.Color('#a5f3fc'),
    rimIntensity: 0.46,
    accentColor: new THREE.Color('#e0f7ff'),
    accentIntensity: 1.45
  },

  // Zone 7 (Beauty & Nail Salon): Champagne ceiling spots, golden pendants & bright white vanity shelf lights
  zone7_beauty: {
    fogColor: new THREE.Color('#e6d7d5'),
    fogDensity: 0.0072,
    hemiSky: new THREE.Color('#ffede5'),
    hemiGround: new THREE.Color('#8f7375'),
    hemiIntensity: 0.86,
    keyColor: new THREE.Color('#ffe8d2'),
    keyIntensity: 0.76,
    rimColor: new THREE.Color('#ffd4e6'),
    rimIntensity: 0.45,
    accentColor: new THREE.Color('#ffe4cc'),
    accentIntensity: 1.55
  },

  villa_interior: {
    fogColor: new THREE.Color('#06080d'),
    fogDensity: 0.014,
    hemiSky: new THREE.Color('#fff5e6'),
    hemiGround: new THREE.Color('#6e5d4c'),
    hemiIntensity: 0.96,
    keyColor: new THREE.Color('#fff5e4'),
    keyIntensity: 0.88,
    rimColor: new THREE.Color('#d8ebff'),
    rimIntensity: 0.22,
    accentColor: new THREE.Color('#ffdba8'),
    accentIntensity: 0.8
  }
};

function boxDistance2D(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): number {
  const dx = x < minX ? minX - x : x > maxX ? x - maxX : 0;
  const dz = z < minZ ? minZ - z : z > maxZ ? z - maxZ : 0;
  return Math.hypot(dx, dz);
}

/**
 * Writes a subtle zone-matched ambient/rim tint color and emissive rim strength
 * for active streamed NPCs standing inside `zoneId` (zero GC allocations).
 */
export function sampleZoneNpcAmbientTint(
  zoneId: CinematicZoneId,
  outBaseTint: THREE.Color,
  outEmissiveRim: THREE.Color
): number {
  const pal = ZONE_PALETTES[zoneId] ?? ZONE_PALETTES.zone2_atrium;
  // Blend white neutral (76%) with zone hemisphere sky + key light (24%) so skin/clothing stay natural yet harmonious
  outBaseTint.setRGB(1, 1, 1).lerp(pal.hemiSky, 0.14).lerp(pal.keyColor, 0.12);
  outEmissiveRim.copy(pal.rimColor).lerp(pal.accentColor, 0.35);
  return zoneId === 'zone5_gamecenter' ? 0.14 : zoneId === 'zone4_cafe_bbq' ? 0.08 : 0.05;
}

/**
 * Writes the zone-adapted rim color temperature for the protagonist's camera-aligned
 * rim light into `outColor` and returns the subtle target rim intensity (zero GC).
 */
export function sampleZoneProtagonistRimPalette(
  zoneId: CinematicZoneId,
  outColor: THREE.Color
): number {
  const pal = ZONE_PALETTES[zoneId] ?? ZONE_PALETTES.zone2_atrium;
  outColor.copy(pal.rimColor).lerp(pal.keyColor, 0.28);
  return THREE.MathUtils.clamp(pal.rimIntensity * 0.95, 0.28, 0.95);
}

/** Resolves the dominant Cinematic Zone at world (x, y, z) on the mall floor plan. */
export function resolveActiveCinematicZone(
  x: number,
  y: number,
  z: number,
  insideVilla: boolean
): CinematicZoneId {
  if (insideVilla) return 'villa_interior';
  if (y > 2.8) return 'zone2_atrium';

  // Zone 5: Game Center & Toy/Claw Arcade (North-East: X in [12, 54], Z in [-54, -37])
  if (boxDistance2D(x, z, 13.0, 53.0, -53.0, -38.0) < 2.2) return 'zone5_gamecenter';

  // Zone 4: BBQ Hotpot (North-West: X in [-47, -13], Z in [-54, -38]) + Highlands Coffee & Bakery (X in [-53, -13], Z in [-28, -13])
  if (
    boxDistance2D(x, z, -46.5, -13.0, -53.0, -38.0) < 2.2 ||
    boxDistance2D(x, z, -53.0, -13.0, -28.0, -13.0) < 1.8
  ) {
    return 'zone4_cafe_bbq';
  }

  // Zone 6: WinMart Grocery Aisles (South-East: X in [13, 49], Z in [13, 49])
  if (boxDistance2D(x, z, 13.0, 48.5, 13.0, 48.5) < 2.2) return 'zone6_winmart';

  // Zone 7: JR Beauty & Nail Salon (South-West Corner: X in [-53, -38], Z in [38, 53])
  if (boxDistance2D(x, z, -53.0, -38.0, 38.0, 53.0) < 2.2) return 'zone7_beauty';

  // Zone 1: Main Lobby Car (Tucson + West Entrance) & Motorbike (VinFast) Showcases
  if (
    boxDistance2D(x, z, -63.0, -24.5, -10.5, 10.5) < 1.5 ||
    boxDistance2D(x, z, 36.5, 54.0, -12.0, 12.0) < 1.5
  ) {
    return 'zone1_showcase';
  }

  // Zone 3: Fashion, Accessories, Watch, Jewelry & Sport Boutiques
  if (
    boxDistance2D(x, z, -53.0, -13.0, 13.0, 28.0) < 1.8 || // Uniqlo & Canifa
    boxDistance2D(x, z, -28.0, -13.0, 38.0, 53.0) < 1.8 || // Vascara
    boxDistance2D(x, z, 13.0, 53.0, -28.0, -13.0) < 1.8 || // Watch & Jewelry
    boxDistance2D(x, z, -7.5, 7.5, -53.0, -38.0) < 1.8     // Sport Pavilion
  ) {
    return 'zone3_fashion';
  }

  // Default: Zone 2 Central Atrium (Fountain, Glass Elevator, Escalators & Skylight Concourses)
  return 'zone2_atrium';
}

function createSoftSteamSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 247, 235, 0.52)');
    g.addColorStop(0.45, 'rgba(255, 238, 218, 0.22)');
    g.addColorStop(1, 'rgba(255, 235, 210, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Lightweight GPU `THREE.Points` Steam Wisps for Zone 4 (BBQ Hotpot Tables & Highlands Coffee Bar).
 * Single draw call (144 vertices), active ONLY when the player is on Floor 1 near Zone 4!
 */
function Zone4CafeAndBbqSteamPoints() {
  const pointsRef = useRef<THREE.Points>(null);
  const steamTex = useMemo(() => createSoftSteamSpriteTexture(), []);

  // Anchor clusters across BBQ Hotpot tables (North-West) & Highlands Coffee counter/tables
  const emitters = useMemo<ReadonlyArray<[number, number, number]>>(
    () => [
      // Golden Gate BBQ Hotpot grill tables (X in [-43..-18], Z in [-49..-41])
      [-41.5, 0.88, -47.5],
      [-36.5, 0.88, -47.5],
      [-31.5, 0.88, -47.5],
      [-26.5, 0.88, -47.5],
      [-41.5, 0.88, -43.2],
      [-36.5, 0.88, -43.2],
      [-31.5, 0.88, -43.2],
      [-26.5, 0.88, -43.2],
      // Highlands Coffee espresso steam & warm cup tables (X in [-50..-40], Z in [-25..-16])
      [-47.8, 1.12, -23.6],
      [-45.6, 1.12, -23.6],
      [-43.2, 0.82, -19.2],
      [-48.2, 0.82, -18.5]
    ],
    []
  );

  const { geometry, seeds } = useMemo(() => {
    const countPerEmitter = 12;
    const total = emitters.length * countPerEmitter;
    const positions = new Float32Array(total * 3);
    const seedArr = new Float32Array(total * 4); // [emitterIdx, phase, driftX, driftZ]

    for (let i = 0; i < total; i++) {
      const eIdx = Math.floor(i / countPerEmitter);
      const [ex, ey, ez] = emitters[eIdx];
      const phase = (i % countPerEmitter) / countPerEmitter + Math.random() * 0.08;
      const dx = (Math.random() - 0.5) * 0.24;
      const dz = (Math.random() - 0.5) * 0.24;

      positions[i * 3] = ex + dx;
      positions[i * 3 + 1] = ey + phase * 1.05;
      positions[i * 3 + 2] = ez + dz;

      seedArr[i * 4] = eIdx;
      seedArr[i * 4 + 1] = phase;
      seedArr[i * 4 + 2] = dx;
      seedArr[i * 4 + 3] = dz;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.computeBoundingSphere();
    return { geometry: geo, seeds: seedArr };
  }, [emitters]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      steamTex.dispose();
    };
  }, [geometry, steamTex]);

  useFrame(({ clock }, rawDt) => {
    const pts = pointsRef.current;
    if (!pts) return;

    const px = livePlayerTransform.x;
    const py = livePlayerTransform.y;
    const pz = livePlayerTransform.z;

    // Cull completely when on upper floors or far from NW Cafe/BBQ quadrant (> 34m)
    const nearZone4 = py < 2.5 && px < 2.0 && pz < -2.0;
    pts.visible = nearZone4;
    if (!nearZone4) return;

    const dt = Math.min(0.05, rawDt);
    const t = clock.elapsedTime;
    const posAttr = geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const total = seeds.length / 4;

    for (let i = 0; i < total; i++) {
      const eIdx = seeds[i * 4];
      let phase = seeds[i * 4 + 1] + dt * 0.36;
      if (phase > 1) phase -= 1;
      seeds[i * 4 + 1] = phase;

      const [ex, ey, ez] = emitters[eIdx];
      const swayX = Math.sin(t * 1.4 + i * 0.7) * 0.09 * phase;
      const swayZ = Math.cos(t * 1.2 + i * 0.9) * 0.09 * phase;

      arr[i * 3] = ex + seeds[i * 4 + 2] * (0.4 + phase * 0.9) + swayX;
      arr[i * 3 + 1] = ey + phase * 1.15;
      arr[i * 3 + 2] = ez + seeds[i * 4 + 3] * (0.4 + phase * 0.9) + swayZ;
    }
    posAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        map={steamTex}
        color="#fff3e2"
        size={0.34}
        sizeAttenuation
        transparent
        opacity={0.36}
        depthWrite={false}
        blending={THREE.NormalBlending}
      />
    </points>
  );
}

export interface ZoneLightingControllerProps {
  hasConfirmedCharacterSelect: boolean;
  isInsideVillaApartment: boolean;
  hemiLightRef: React.RefObject<THREE.HemisphereLight | null>;
  keyLightRef: React.RefObject<THREE.DirectionalLight | null>;
  rimLightRef: React.RefObject<THREE.DirectionalLight | null>;
}

export function ZoneLightingController({
  hasConfirmedCharacterSelect,
  isInsideVillaApartment,
  hemiLightRef,
  keyLightRef,
  rimLightRef
}: ZoneLightingControllerProps) {
  const { scene } = useThree();
  const accentLightRef = useRef<THREE.PointLight>(null);

  const fogExp2 = useMemo(() => new THREE.FogExp2('#ebf2f8', 0.0032), []);
  const bgCol = useMemo(() => new THREE.Color('#ebf2f8'), []);

  useEffect(() => {
    if (!hasConfirmedCharacterSelect) return;
    const prevFog = scene.fog;
    scene.fog = fogExp2;
    return () => {
      if (scene.fog === fogExp2) {
        scene.fog = prevFog;
      }
    };
  }, [scene, fogExp2, hasConfirmedCharacterSelect]);

  useFrame((_, rawDt) => {
    if (!hasConfirmedCharacterSelect) return;
    const dt = Math.min(0.05, rawDt);
    const alpha = 1 - Math.exp(-2.8 * dt);

    const px = livePlayerTransform.x;
    const py = livePlayerTransform.y;
    const pz = livePlayerTransform.z;

    // Sample zone at an 82% protagonist + 18% camera focal blend so 360° camera orbits
    // near WinMart / Fashion Boutique doorways transition fog & rim tones seamlessly!
    const sampleX = px * 0.82 + liveOrbitCameraState.camX * 0.18;
    const sampleZ = pz * 0.82 + liveOrbitCameraState.camZ * 0.18;
    const zoneId = resolveActiveCinematicZone(sampleX, py, sampleZ, isInsideVillaApartment);
    const target = ZONE_PALETTES[zoneId];
    const shopBlend = isInsideVillaApartment ? 0 : liveShopLightingAtmosphere.shopInteriorBlend;
    const dimMul = isInsideVillaApartment ? 1.0 : liveShopLightingAtmosphere.activeAmbientDimFactor;

    // 1. Smoothly blend THREE.FogExp2 color & density (clean airy daylight in lobby/corridors -> artistic soft Glow/Fog inside shops!)
    if (scene.fog !== fogExp2) {
      scene.fog = fogExp2;
    }
    const targetFogDensity = isInsideVillaApartment
      ? target.fogDensity
      : THREE.MathUtils.lerp(0.0022, Math.max(target.fogDensity, liveShopLightingAtmosphere.activeFogDensity), shopBlend);
    fogExp2.color.lerp(target.fogColor, alpha);
    if (!isInsideVillaApartment && shopBlend > 0.02) {
      fogExp2.color.lerp(liveShopLightingAtmosphere.activeFogTint, alpha * 0.45 * shopBlend);
    }
    fogExp2.density = THREE.MathUtils.lerp(fogExp2.density, targetFogDensity, alpha);

    bgCol.copy(fogExp2.color);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(bgCol);
    }

    // 2. Smoothly blend Hemisphere Sky/Ground Fill:
    //    - In Main Lobby / Corridors: gentle natural daytime ceiling light (~0.92)
    //    - Inside Shops: dims down (~0.34..0.44) so overhead shop ceiling spots, golden pendants & shelf lights take over!
    const hemi = hemiLightRef.current;
    if (hemi) {
      hemi.color.lerp(target.hemiSky, alpha);
      hemi.groundColor.lerp(target.hemiGround, alpha);
      const targetHemiInt = target.hemiIntensity * THREE.MathUtils.lerp(1.0, dimMul + 0.14, shopBlend);
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, targetHemiInt, alpha);
    }

    // 3. Smoothly blend Global Key Light & Rim/Fill Light:
    //    - Inside Shops: global key light retreats (~22% strength) so the pooled overhead shop SpotLight casts authentic local lamp shadows!
    const keyL = keyLightRef.current;
    if (keyL) {
      keyL.color.lerp(target.keyColor, alpha);
      const targetKeyInt = target.keyIntensity * THREE.MathUtils.lerp(1.0, dimMul * 0.62, shopBlend);
      keyL.intensity = THREE.MathUtils.lerp(keyL.intensity, targetKeyInt, alpha);
    }

    const rimL = rimLightRef.current;
    if (rimL) {
      rimL.color.lerp(target.rimColor, alpha);
      const targetRimInt = target.rimIntensity * THREE.MathUtils.lerp(1.0, 0.72, shopBlend);
      rimL.intensity = THREE.MathUtils.lerp(rimL.intensity, targetRimInt, alpha);
    }

    // 4. Local zone aura / fill light (gentler in daylight corridor, warmer artistic glow inside shops)
    const acc = accentLightRef.current;
    if (acc) {
      acc.position.set(px, py + 2.35, pz);
      acc.color.lerp(target.accentColor, alpha);
      const targetAccInt = target.accentIntensity * THREE.MathUtils.lerp(0.65, 1.15, shopBlend);
      acc.intensity = THREE.MathUtils.lerp(acc.intensity, targetAccInt, alpha);
    }
  });

  return (
    <>
      <pointLight
        ref={accentLightRef}
        name="zone-aura-accent-light"
        userData={{ __essentialCinematicLight: true }}
        position={[0, 2.4, 0]}
        color="#ffaa3b"
        intensity={1.6}
        distance={16}
        decay={2}
      />
      {hasConfirmedCharacterSelect && !isInsideVillaApartment && <Zone4CafeAndBbqSteamPoints />}
    </>
  );
}
