import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  createFeatheredVolumetricConeMaterial,
  getSharedFeatheredGaussianGlowTexture
} from './MallCinematicShopLighting';

export interface PbrTexturePair {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Smooth vertical alpha gradient texture for volumetric ceiling downlight beams
 * and warm wall accent washes (matching UNIQLO's flagship volumetric shading!).
 */
export function createRetailLightConeAlphaTexture(brightAtTop = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    if (brightAtTop) {
      // Feathered top & long airy bottom fade -> ultra-translucent natural light shaft with zero hard edges!
      grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
      grad.addColorStop(0.06, 'rgba(255,255,255,0.28)');
      grad.addColorStop(0.28, 'rgba(255,255,255,0.12)');
      grad.addColorStop(0.62, 'rgba(255,255,255,0.032)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    } else {
      grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
      grad.addColorStop(0.38, 'rgba(255,255,255,0.032)');
      grad.addColorStop(0.74, 'rgba(255,255,255,0.13)');
      grad.addColorStop(0.94, 'rgba(255,255,255,0.28)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial gradient alpha texture for floor spotlight pools and subtle ambient-occlusion
 * contact shadows beneath counters, display islands, tables, and benches.
 */
export function createRadialSoftAlphaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.78, 'rgba(255,255,255,0.16)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural large-format porcelain / marble / travertine retail tile PBR maps (color + bump).
 */
export function createRetailTileMaps(opts: {
  baseColors: string[];
  groutColor: string;
  veinLight: string;
  veinDark: string;
  gridCount?: number;
  repeatX?: number;
  repeatY?: number;
  speckle?: boolean;
}): PbrTexturePair {
  const {
    baseColors,
    groutColor,
    veinLight,
    veinDark,
    gridCount = 4,
    repeatX = 4,
    repeatY = 4,
    speckle = false
  } = opts;
  const size = 512;
  const tile = size / gridCount;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (cCtx && bCtx) {
    cCtx.fillStyle = groutColor;
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#3c3c3c';
    bCtx.fillRect(0, 0, size, size);

    for (let gy = 0; gy < gridCount; gy++) {
      for (let gx = 0; gx < gridCount; gx++) {
        const x = gx * tile;
        const y = gy * tile;
        const idx = gy * gridCount + gx;
        const tone = baseColors[(idx * 7 + gy * 3) % baseColors.length];

        // Tile body inside crisp 2.5px grout gap
        cCtx.fillStyle = tone;
        cCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);

        const bumpLvl = 185 + ((idx * 17) % 30);
        bCtx.fillStyle = `rgb(${bumpLvl},${bumpLvl},${bumpLvl})`;
        bCtx.fillRect(x + 2.5, y + 2.5, tile - 5, tile - 5);

        // Soft diagonal reflection sheen across each tile
        const grad = cCtx.createLinearGradient(x, y, x + tile, y + tile);
        grad.addColorStop(0, 'rgba(255,255,255,0.12)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.05)');
        cCtx.fillStyle = grad;
        cCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);

        // Clip natural stone veining inside tile
        cCtx.save();
        cCtx.beginPath();
        cCtx.rect(x + 2, y + 2, tile - 4, tile - 4);
        cCtx.clip();

        for (let v = 0; v < 7; v++) {
          const sy = y + ((v * 29 + idx * 19) % (tile + 24)) - 12;
          cCtx.strokeStyle = v % 2 === 0 ? veinLight : veinDark;
          cCtx.lineWidth = 0.7 + (v % 3) * 0.55;
          cCtx.beginPath();
          cCtx.moveTo(x - 6, sy);
          cCtx.bezierCurveTo(
            x + tile * 0.32,
            sy + (v % 2 === 0 ? 18 : -16),
            x + tile * 0.68,
            sy + (v % 2 === 0 ? -20 : 14),
            x + tile + 6,
            sy - 12 + (v % 4) * 8
          );
          cCtx.stroke();

          bCtx.strokeStyle = v % 2 === 0 ? 'rgba(235,235,235,0.22)' : 'rgba(130,130,130,0.20)';
          bCtx.lineWidth = 1.0;
          bCtx.beginPath();
          bCtx.moveTo(x - 6, sy);
          bCtx.bezierCurveTo(
            x + tile * 0.32,
            sy + (v % 2 === 0 ? 18 : -16),
            x + tile * 0.68,
            sy + (v % 2 === 0 ? -20 : 14),
            x + tile + 6,
            sy - 12 + (v % 4) * 8
          );
          bCtx.stroke();
        }

        if (speckle) {
          for (let s = 0; s < 32; s++) {
            const sx = x + 4 + ((s * 37 + idx * 13) % (tile - 8));
            const sy = y + 4 + ((s * 53 + idx * 29) % (tile - 8));
            cCtx.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(90,85,78,0.11)';
            cCtx.fillRect(sx, sy, 2, 2);
          }
        }
        cCtx.restore();
      }
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(repeatX, repeatY);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;

  return { colorMap, bumpMap };
}

/**
 * Procedural fine architectural plaster / woven linen / matte micro-grain wall PBR maps.
 */
export function createArchitecturalPlasterMaps(opts: {
  baseColor: string;
  highlightColor: string;
  shadowColor: string;
  repeatX?: number;
  repeatY?: number;
  verticalFlutes?: boolean;
}): PbrTexturePair {
  const {
    baseColor,
    highlightColor,
    shadowColor,
    repeatX = 3,
    repeatY = 2,
    verticalFlutes = false
  } = opts;
  const size = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (cCtx && bCtx) {
    cCtx.fillStyle = baseColor;
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#848484';
    bCtx.fillRect(0, 0, size, size);

    if (verticalFlutes) {
      const fluteW = 16;
      for (let x = 0; x < size; x += fluteW) {
        const g = cCtx.createLinearGradient(x, 0, x + fluteW, 0);
        g.addColorStop(0.0, shadowColor);
        g.addColorStop(0.35, highlightColor);
        g.addColorStop(0.65, baseColor);
        g.addColorStop(1.0, shadowColor);
        cCtx.fillStyle = g;
        cCtx.fillRect(x, 0, fluteW, size);

        const bg = bCtx.createLinearGradient(x, 0, x + fluteW, 0);
        bg.addColorStop(0.0, '#363636');
        bg.addColorStop(0.5, '#dcdcdc');
        bg.addColorStop(1.0, '#363636');
        bCtx.fillStyle = bg;
        bCtx.fillRect(x, 0, fluteW, size);
      }
    } else {
      // Subtle Venetian plaster trowel clouds + micro-mineral speckle
      for (let i = 0; i < 65; i++) {
        const cx = (i * 79) % size;
        const cy = (i * 113) % size;
        const r = 18 + (i % 5) * 9;
        const grad = cCtx.createRadialGradient(cx, cy, 2, cx, cy, r);
        grad.addColorStop(0, i % 2 === 0 ? highlightColor : shadowColor);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        cCtx.fillStyle = grad;
        cCtx.fillRect(cx - r, cy - r, r * 2, r * 2);

        bCtx.fillStyle = i % 2 === 0 ? 'rgba(180,180,180,0.14)' : 'rgba(92,92,92,0.14)';
        bCtx.beginPath();
        bCtx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
        bCtx.fill();
      }
    }

    // Fine woven/mineral grain
    for (let i = 0; i < 650; i++) {
      const px = (i * 47.3) % size;
      const py = (i * 89.7) % size;
      cCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
      cCtx.fillRect(px, py, 2, 1);
      bCtx.fillStyle = i % 2 === 0 ? 'rgba(210,210,210,0.22)' : 'rgba(70,70,70,0.22)';
      bCtx.fillRect(px, py, 2, 1);
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(repeatX, repeatY);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;

  return { colorMap, bumpMap };
}

/**
 * Procedural rich warm oak/walnut architectural joinery wood PBR maps (color + bump)
 * matching Uniqlo's crisp wood grain realism.
 */
export function createRetailWoodMaps(opts: {
  tones: [string, string, string];
  grainDark: string;
  grainLight: string;
  repeatX?: number;
  repeatY?: number;
}): PbrTexturePair {
  const { tones, grainDark, grainLight, repeatX = 2, repeatY = 2 } = opts;
  const w = 512;
  const h = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');

  if (cCtx && bCtx) {
    const grad = cCtx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, tones[0]);
    grad.addColorStop(0.5, tones[1]);
    grad.addColorStop(1, tones[2]);
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = '#888888';
    bCtx.fillRect(0, 0, w, h);

    for (let i = 0; i < 160; i++) {
      const y = (i / 160) * h;
      const amp = 2 + (i % 4) * 1.4;
      cCtx.strokeStyle = i % 3 === 0 ? grainLight : grainDark;
      cCtx.lineWidth = 0.8 + (i % 3) * 0.65;
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.bezierCurveTo(w * 0.33, y + amp, w * 0.66, y - amp, w, y);
      cCtx.stroke();

      bCtx.strokeStyle = i % 2 === 0 ? 'rgba(205,205,205,0.28)' : 'rgba(68,68,68,0.28)';
      bCtx.lineWidth = 1.1;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.bezierCurveTo(w * 0.33, y + amp, w * 0.66, y - amp, w, y);
      bCtx.stroke();
    }

    // Subtle horizontal plank seam lines
    for (let p = 1; p < 4; p++) {
      const py = (p * h) / 4;
      cCtx.fillStyle = 'rgba(28, 16, 8, 0.24)';
      cCtx.fillRect(0, py, w, 2);
      bCtx.fillStyle = '#242424';
      bCtx.fillRect(0, py, w, 2);
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(repeatX, repeatY);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;

  return { colorMap, bumpMap };
}

/**
 * Uniqlo-style architectural recessed ceiling downlight fixture grid with
 * bright emissive lenses, soft ceiling glow halos, downward volumetric light cones,
 * and subtle luminous floor pools.
 */
export function RetailCeilingDownlightGrid({
  ceilingY,
  positions,
  coneAlpha: _coneAlpha,
  poolAlpha: _poolAlpha,
  bezelColor = '#1e2128',
  emissiveColor = '#fff7ea',
  coneColor = '#fff2db',
  coneLength = 2.85,
  coneTopRadius = 0.14,
  coneBottomRadius = 1.05,
  coneOpacity = 0.22,
  floorPoolY = 0.014,
  floorPoolOpacity = 0.18,
  showFloorPools = true
}: {
  ceilingY: number;
  positions: Array<[number, number]>;
  coneAlpha: THREE.CanvasTexture;
  poolAlpha: THREE.CanvasTexture;
  bezelColor?: string;
  emissiveColor?: string;
  coneColor?: string;
  coneLength?: number;
  coneTopRadius?: number;
  coneBottomRadius?: number;
  coneOpacity?: number;
  floorPoolY?: number;
  floorPoolOpacity?: number;
  showFloorPools?: boolean;
}) {
  const featheredConeMat = useMemo(
    () => createFeatheredVolumetricConeMaterial(coneColor, Math.max(0.18, coneOpacity)),
    [coneColor, coneOpacity]
  );
  const gaussianGlowTex = useMemo(() => getSharedFeatheredGaussianGlowTexture(), []);

  useEffect(() => {
    return () => {
      featheredConeMat.dispose();
    };
  }, [featheredConeMat]);

  return (
    <group name="retailCeilingDownlightGrid">
      {positions.map(([lx, lz], idx) => (
        <group key={`dl-${idx}`}>
          {/* Recessed architectural spotlight can + glowing diffuser + feathered-rim volumetric dome */}
          <group position={[lx, ceilingY - 0.016, lz]}>
            <mesh>
              <cylinderGeometry args={[0.155, 0.172, 0.032, 16]} />
              <meshStandardMaterial color={bezelColor} roughness={0.30} metalness={0.76} />
            </mesh>
            <mesh position={[0, -0.018, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.128, 16]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive={emissiveColor}
                emissiveIntensity={3.8}
                toneMapped={false}
              />
            </mesh>
            {/* Soft Gaussian corona glow right around the lamp face */}
            <mesh position={[0, -0.022, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={5}>
              <planeGeometry args={[0.92, 0.92]} />
              <meshBasicMaterial
                color={coneColor}
                map={gaussianGlowTex}
                transparent
                opacity={0.42}
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
            {/* Outer strongly-feathered funnel dome + concentrated inner hot-core cone */}
            <mesh position={[0, -coneLength * 0.5, 0]} material={featheredConeMat} renderOrder={4}>
              <cylinderGeometry args={[coneTopRadius, coneBottomRadius, coneLength, 20, 1, true]} />
            </mesh>
            <mesh position={[0, -coneLength * 0.35, 0]} material={featheredConeMat} renderOrder={5}>
              <cylinderGeometry
                args={[coneTopRadius * 0.55, coneBottomRadius * 0.45, coneLength * 0.70, 16, 1, true]}
              />
            </mesh>
          </group>

          {/* Soft Gaussian luminous spotlight pool projected gently on the tiled shop floor */}
          {showFloorPools && (
            <mesh position={[lx, floorPoolY, lz]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
              <planeGeometry args={[coneBottomRadius * 2.35, coneBottomRadius * 2.35]} />
              <meshBasicMaterial
                color={coneColor}
                map={gaussianGlowTex}
                transparent
                opacity={Math.min(0.24, Math.max(0.14, floorPoolOpacity))}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-3}
                polygonOffsetUnits={-3}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/**
 * Grounded soft ambient-occlusion contact shadow decal placed just above floor tiles
 * beneath display podiums, counters, tables, benches, and supermarket fixtures.
 */
export function SoftContactShadow({
  position,
  width,
  depth,
  rotationY = 0,
  opacity = 0.28,
  alphaMap
}: {
  position: [number, number, number];
  width: number;
  depth: number;
  rotationY?: number;
  opacity?: number;
  alphaMap: THREE.CanvasTexture;
}) {
  return (
    <mesh
      position={[position[0], position[1], position[2]]}
      rotation={[-Math.PI / 2, 0, rotationY]}
      renderOrder={1}
    >
      <planeGeometry args={[width, depth]} />
      <meshBasicMaterial
        color="#0e1015"
        alphaMap={alphaMap}
        transparent
        opacity={opacity}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  );
}

/**
 * Hook bundling disposable soft volumetric cone + radial pool/AO alpha textures for any shop.
 */
export function useRetailLightingAlphaTextures() {
  const downConeAlpha = useMemo(() => createRetailLightConeAlphaTexture(true), []);
  const softRadialAlpha = useMemo(() => createRadialSoftAlphaTexture(), []);

  useEffect(() => {
    return () => {
      downConeAlpha.dispose();
      softRadialAlpha.dispose();
    };
  }, [downConeAlpha, softRadialAlpha]);

  return { downConeAlpha, softRadialAlpha };
}
