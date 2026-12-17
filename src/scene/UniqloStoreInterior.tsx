import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { ATRIUM_SHIFT_X, type ShopZoneConfig } from './mallLayout';
import { upgradeCanvasTextureFromUrl } from './safeTextureLoader';
import { useGameStore } from '../store/useGameStore';
import { KnockableShopFixture } from './KnockableShopFixture';
import {
  getBlueGreyTealCarpetTexture,
  getSharedPhotoTexture,
  getSubtleCabinetPatternTexture,
  PHOTO_ASSETS
} from './mallTextures';
import { ShopSignboardBackPanel } from './ShopSignboardBackPanel';

function drawUniqloRedSquare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  mode: 'katakana' | 'en'
): void {
  ctx.fillStyle = '#ED1D24';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (mode === 'katakana') {
    const fSize = Math.round(size * 0.36);
    ctx.font = `900 ${fSize}px "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Arial Black", sans-serif`;
    ctx.fillText('ユニ', x + size * 0.5, y + size * 0.31);
    ctx.fillText('クロ', x + size * 0.5, y + size * 0.71);
  } else {
    const fSize = Math.round(size * 0.35);
    ctx.font = `900 ${fSize}px "Arial Narrow", "Helvetica Neue", "Arial Black", sans-serif`;
    ctx.fillText('UNI', x + size * 0.5, y + size * 0.32);
    ctx.fillText('QLO', x + size * 0.5, y + size * 0.71);
  }
}

function createUniqloFullLogoTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawUniqloRedSquare(ctx, 26, 44, 178, 'katakana');
    drawUniqloRedSquare(ctx, 224, 44, 178, 'en');

    ctx.fillStyle = '#1b1d22';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 44px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('LifeWear', 214, 268);

    ctx.fillStyle = '#ED1D24';
    ctx.fillRect(422, 44, 64, 240);
    ctx.save();
    ctx.translate(454, 164);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('TOKYO', 0, 0);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createUniqloEnSquareTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawUniqloRedSquare(ctx, 0, 0, 512, 'en');
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createUniqloUvBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 512, 360);
    sky.addColorStop(0, '#dff1ff');
    sky.addColorStop(0.55, '#b6e0fc');
    sky.addColorStop(1, '#ffffff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 360);

    // Sunburst UV shield circle
    ctx.fillStyle = 'rgba(255, 232, 118, 0.55)';
    ctx.beginPath();
    ctx.arc(412, 92, 62, 0, Math.PI * 2);
    ctx.fill();

    drawUniqloRedSquare(ctx, 28, 28, 86, 'katakana');
    drawUniqloRedSquare(ctx, 124, 28, 86, 'en');

    ctx.fillStyle = '#0e294b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '900 42px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('UV PROTECTION', 28, 168);

    ctx.fillStyle = '#ED1D24';
    ctx.font = '800 32px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('UPF 50+ · CHỐNG TIA UV', 28, 224);

    ctx.fillStyle = '#24466e';
    ctx.font = '600 22px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('AIRism thoáng mát · Bảo vệ làn da mỗi ngày', 28, 286);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural 512x512 warm golden-yellow oak wood with organic wood-grain waves,
 * cathedral rings, subtle knots, fine fibrous pores, and matching bump relief
 * ("giá gỗ kệ tường là màu gỗ vàng hoa văn vân gỗ").
 */
export function createGoldenOakWoodMaps(repeatX = 2, repeatY = 2): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (ctx && bCtx) {
    // Warm golden honey-yellow oak base
    ctx.fillStyle = '#dfb15b';
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    let seed = 8831;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 4 natural golden oak planks per tile
    const plankCount = 4;
    const plankW = size / plankCount;
    const plankTones = ['#e2b661', '#d6a44b', '#e7be6d', '#cfa047'];

    for (let p = 0; p < plankCount; p++) {
      const px = p * plankW;
      ctx.fillStyle = plankTones[p];
      ctx.fillRect(px, 0, plankW, size);

      // Soft warm golden-oak sheen gradient across each plank
      const plankGrad = ctx.createLinearGradient(px, 0, px + plankW, 0);
      plankGrad.addColorStop(0.0, 'rgba(138, 86, 24, 0.20)');
      plankGrad.addColorStop(0.22, 'rgba(255, 232, 168, 0.22)');
      plankGrad.addColorStop(0.55, 'rgba(222, 168, 72, 0.08)');
      plankGrad.addColorStop(0.84, 'rgba(252, 224, 154, 0.18)');
      plankGrad.addColorStop(1.0, 'rgba(128, 78, 20, 0.24)');
      ctx.fillStyle = plankGrad;
      ctx.fillRect(px, 0, plankW, size);

      // Sinuous golden-amber wood grain lines & cathedral rings
      ctx.save();
      ctx.beginPath();
      ctx.rect(px + 1, 0, plankW - 2, size);
      ctx.clip();

      const phaseA = rand() * Math.PI * 2;
      const phaseB = rand() * Math.PI * 2;
      const knotY = 95 + rand() * 320;
      const knotX = px + plankW * (0.28 + rand() * 0.44);

      for (let g = 0; g < 66; g++) {
        const baseX = px + (g / 66) * plankW + (rand() - 0.5) * 3;
        const isDark = g % 3 !== 0;
        ctx.strokeStyle = isDark
          ? `rgba(132, 78, 18, ${0.22 + rand() * 0.24})`
          : `rgba(250, 226, 158, ${0.18 + rand() * 0.18})`;
        ctx.lineWidth = 0.8 + rand() * 1.65;

        bCtx.strokeStyle = isDark ? 'rgba(92,92,92,0.36)' : 'rgba(166,166,166,0.30)';
        bCtx.lineWidth = ctx.lineWidth;

        ctx.beginPath();
        bCtx.beginPath();
        for (let y = 0; y <= size; y += 16) {
          const dy = y - knotY;
          const dxKnot = baseX - knotX;
          const distKnot = Math.hypot(dxKnot * 1.4, dy * 0.55);
          const knotDeflect = Math.exp(-(distKnot * distKnot) / 3600) * Math.sign(dxKnot || 1) * 10.5;
          const wave =
            Math.sin((y / size) * Math.PI * 2 + phaseA + g * 0.19) * 3.8 +
            Math.cos((y / size) * Math.PI * 4 + phaseB) * 1.4;
          const gx = baseX + wave + knotDeflect;
          if (y === 0) {
            ctx.moveTo(gx, y);
            bCtx.moveTo(gx, y);
          } else {
            ctx.lineTo(gx, y);
            bCtx.lineTo(gx, y);
          }
        }
        ctx.stroke();
        bCtx.stroke();
      }

      // Fine golden oak wood pores & fibers
      for (let f = 0; f < 320; f++) {
        const fx = px + rand() * plankW;
        const fy = rand() * size;
        const fh = 8 + rand() * 24;
        ctx.fillStyle = f % 2 === 0 ? 'rgba(124, 72, 16, 0.22)' : 'rgba(255, 236, 178, 0.18)';
        ctx.fillRect(fx, fy, 1.0, fh);
      }

      ctx.restore();

      // Subtle warm plank join line
      ctx.fillStyle = 'rgba(120, 72, 18, 0.42)';
      ctx.fillRect(px, 0, 1.8, size);
      ctx.fillStyle = 'rgba(255, 234, 175, 0.24)';
      ctx.fillRect(px + 1.8, 0, 1.0, size);

      bCtx.fillStyle = '#484848';
      bCtx.fillRect(px, 0, 2.0, size);
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(repeatX, repeatY);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 4;

  return { colorMap, bumpMap };
}

/**
 * Smooth vertical alpha gradient texture for volumetric ceiling downlight beams,
 * warm wall shelf light washes, and upward foot-level mannequin uplight cones.
 */
function createLightConeAlphaTexture(brightAtTop: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    if (brightAtTop) {
      grad.addColorStop(0.0, 'rgba(255,255,255,0.48)');
      grad.addColorStop(0.26, 'rgba(255,255,255,0.20)');
      grad.addColorStop(0.62, 'rgba(255,255,255,0.05)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    } else {
      grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
      grad.addColorStop(0.35, 'rgba(255,255,255,0.05)');
      grad.addColorStop(0.75, 'rgba(255,255,255,0.22)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0.50)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Signature Red UNIQLO Promotional Price Sign */
export function UniqloRedPriceCard({
  position,
  rotationY = 0,
  priceText = '599K',
  subText = 'LIMITED OFFER',
  scale = 1
}: {
  position: [number, number, number];
  rotationY?: number;
  priceText?: string;
  subText?: string;
  scale?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      <mesh position={[0, 0.008, 0]}>
        <boxGeometry args={[0.14, 0.014, 0.1]} />
        <meshStandardMaterial color="#cfd4dc" roughness={0.28} metalness={0.75} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.14, 8]} />
        <meshStandardMaterial color="#cfd4dc" roughness={0.28} metalness={0.75} />
      </mesh>
      <group position={[0, 0.21, 0]}>
        <mesh>
          <boxGeometry args={[0.22, 0.25, 0.014]} />
          <meshStandardMaterial color="#ED1D24" roughness={0.34} />
        </mesh>
        {[0.009, -0.009].map((zOff, sideIdx) => (
          <group key={sideIdx} position={[0, 0, zOff]} rotation={[0, sideIdx === 1 ? Math.PI : 0, 0]}>
            <Text
              position={[0, 0.075, 0]}
              fontSize={0.024}
              fontWeight={700}
              color="#ffffff"
              anchorX="center"
              anchorY="middle"
            >
              {subText}
            </Text>
            <Text
              position={[0, 0.005, 0]}
              fontSize={0.068}
              fontWeight={700}
              color="#ffffff"
              anchorX="center"
              anchorY="middle"
            >
              {priceText}
            </Text>
            <Text
              position={[0, -0.072, 0]}
              fontSize={0.025}
              color="#ffe6e8"
              anchorX="center"
              anchorY="middle"
            >
              SIZE S · M · L
            </Text>
          </group>
        ))}
      </group>
    </group>
  );
}

interface BoxInstanceSpec {
  pos: [number, number, number];
  scale: [number, number, number];
  rot?: [number, number, number];
  color: string;
}

/**
 * Lightweight GPU-instanced colored box batch used for folded garment stacks,
 * hanging garments, wooden hangers, and shelf cabinetry — slashes 500+ draw calls
 * down to ~4 draw calls for silky-smooth 60fps rendering on iPhone 16!
 */
function InstancedColoredBoxes({
  items,
  roughness = 0.64,
  metalness = 0.04,
  map,
  bumpMap,
  bumpScale = 0.008
}: {
  items: BoxInstanceSpec[];
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture;
  bumpMap?: THREE.Texture;
  bumpScale?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || items.length === 0) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.pos[0], it.pos[1], it.pos[2]);
      dummy.scale.set(it.scale[0], it.scale[1], it.scale[2]);
      if (it.rot) {
        dummy.rotation.set(it.rot[0], it.rot[1], it.rot[2]);
      } else {
        dummy.rotation.set(0, 0, 0);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(it.color);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  if (items.length === 0) return null;

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        color="#ffffff"
        map={map}
        bumpMap={bumpMap}
        bumpScale={bumpMap ? bumpScale : 0}
        roughness={roughness}
        metalness={metalness}
      />
    </instancedMesh>
  );
}

/**
 * Sculpted Half-Body Boutique Bust Mannequin ("Ma nơ canh bán thân") displayed in
 * the middle shelf compartments of UNIQLO's floor-to-ceiling mahogany shelving.
 * Optimized with clean low-poly counts & zero unnecessary shadow-casting overhead.
 */
function HalfBodyBustMannequin({
  position,
  rotationY = 0,
  topColor,
  collarColor = '#f7f3ec',
  jacketColor
}: {
  position: [number, number, number];
  rotationY?: number;
  topColor: string;
  collarColor?: string;
  jacketColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Weighted Matte-Black & Gold Circular Pedestal Base */}
      <mesh position={[0, 0.01, 0]}>
        <cylinderGeometry args={[0.082, 0.092, 0.02, 12]} />
        <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.78} />
      </mesh>
      <mesh position={[0, 0.022, 0]}>
        <cylinderGeometry args={[0.070, 0.074, 0.008, 12]} />
        <meshStandardMaterial color="#d8b263" roughness={0.22} metalness={0.88} />
      </mesh>
      {/* Brushed Gold Support Stem */}
      <mesh position={[0, 0.11, 0]}>
        <cylinderGeometry args={[0.01, 0.012, 0.18, 8]} />
        <meshStandardMaterial color="#d8b263" roughness={0.24} metalness={0.88} />
      </mesh>

      {/* Sculpted Feminine Half-Body Torso Form (hips -> cinched waist -> curved bust -> shoulders) */}
      <group position={[0, 0.34, 0]}>
        <mesh position={[0, -0.11, 0]} scale={[1.05, 1, 0.78]}>
          <cylinderGeometry args={[0.082, 0.112, 0.12, 12]} />
          <meshStandardMaterial color={topColor} roughness={0.56} />
        </mesh>
        <mesh position={[0, 0.02, 0]} scale={[1.04, 1, 0.76]}>
          <cylinderGeometry args={[0.116, 0.082, 0.18, 12]} />
          <meshStandardMaterial color={topColor} roughness={0.54} />
        </mesh>
        <mesh position={[0, 0.055, 0.032]} scale={[1.04, 0.68, 0.78]}>
          <sphereGeometry args={[0.105, 12, 10]} />
          <meshStandardMaterial color={topColor} roughness={0.54} />
        </mesh>
        <mesh position={[0, 0.118, 0]} scale={[1.28, 0.52, 0.72]}>
          <sphereGeometry args={[0.095, 12, 8]} />
          <meshStandardMaterial color={jacketColor ?? topColor} roughness={0.52} />
        </mesh>

        {jacketColor && (
          <group>
            <mesh position={[-0.072, -0.01, 0.016]} rotation={[0, 0.18, 0.05]}>
              <boxGeometry args={[0.078, 0.30, 0.145]} />
              <meshStandardMaterial color={jacketColor} roughness={0.52} />
            </mesh>
            <mesh position={[0.072, -0.01, 0.016]} rotation={[0, -0.18, -0.05]}>
              <boxGeometry args={[0.078, 0.30, 0.145]} />
              <meshStandardMaterial color={jacketColor} roughness={0.52} />
            </mesh>
            <mesh position={[0, -0.01, -0.048]}>
              <boxGeometry args={[0.20, 0.30, 0.07]} />
              <meshStandardMaterial color={jacketColor} roughness={0.52} />
            </mesh>
          </group>
        )}

        <mesh position={[0, 0.155, 0.005]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.048, 0.011, 6, 12]} />
          <meshStandardMaterial color={collarColor} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.19, 0]}>
          <cylinderGeometry args={[0.036, 0.042, 0.075, 10]} />
          <meshStandardMaterial color="#f2ece2" roughness={0.52} />
        </mesh>
        <mesh position={[0, 0.236, 0]}>
          <sphereGeometry args={[0.022, 10, 8]} />
          <meshStandardMaterial color="#dfb968" roughness={0.2} metalness={0.9} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Warm Golden Wall Accent Sconce ("Đèn vàng tường chiếu lên sản phẩm") mounted onto
 * the upper mahogany shelf cornice, washing warm golden light downward with zero
 * expensive per-lamp pointLight overhead.
 */
function WarmGoldWallLamp({
  position,
  coneAlpha
}: {
  position: [number, number, number];
  coneAlpha: THREE.CanvasTexture;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0, 0.02]}>
        <boxGeometry args={[0.14, 0.075, 0.035]} />
        <meshStandardMaterial color="#8f99a6" roughness={0.26} metalness={0.8} />
      </mesh>
      <mesh position={[0, 0.01, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.009, 0.009, 0.26, 6]} />
        <meshStandardMaterial color="#deb55e" roughness={0.22} metalness={0.9} />
      </mesh>
      <group position={[0, -0.025, 0.27]} rotation={[-0.22, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.036, 0.064, 0.09, 12]} />
          <meshStandardMaterial color="#d4a74e" roughness={0.24} metalness={0.88} />
        </mesh>
        <mesh position={[0, -0.044, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.052, 12]} />
          <meshStandardMaterial
            color="#fff0c2"
            emissive="#ffbe52"
            emissiveIntensity={3.4}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, -0.62, 0]}>
          <cylinderGeometry args={[0.055, 0.46, 1.15, 14, 1, true]} />
          <meshBasicMaterial
            color="#ffcb6b"
            alphaMap={coneAlpha}
            transparent
            opacity={0.075}
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Full-Width, Floor-to-Ceiling 3-Tier Architectural Wall Shelving Unit
 * ("Các kệ chứa sản phẩm phủ kín tường cả chiều rộng lẫn chiều cao, có nhiều ngăn trưng bày"):
 * - Bottom Tier (Ngăn dưới cùng, Y = 0.12..1.66m): Hanging clothes on wooden hangers & gold rails
 * - Middle Tier (Ngăn giữa, Y = 1.68..2.72m): Curated Half-Body Bust Mannequins + warm LED strip glow
 * - Top Tiers (Ngăn trên cùng, Y = 2.74..4.54m, 3 stacked cubby rows to ceiling): Neat folded garment stacks
 *
 * Uses GPU InstancedMesh for all shelving boards, hanging clothes, hangers, and folded garment stacks!
 */
interface WallBaySpec {
  centerX: number;
  width: number;
  upperOnly?: boolean; // True above the North-wall Fitting Mirror so shelving seamlessly spans above it
}

function FullHeightThreeTierWallShelving({
  position,
  rotationY = 0,
  bays,
  woodColorMap,
  woodBumpMap,
  coneAlpha,
  seedOffset = 0,
  lampBayIndices = []
}: {
  position: [number, number, number];
  rotationY?: number;
  bays: WallBaySpec[];
  woodColorMap: THREE.Texture;
  woodBumpMap: THREE.Texture;
  coneAlpha: THREE.CanvasTexture;
  seedOffset?: number;
  lampBayIndices?: number[];
}) {
  const { woodCabinetBoxes, metalHardwareBoxes, garmentBoxes, bustList, ledStrips } = useMemo(() => {
    const wood: BoxInstanceSpec[] = [];
    const metal: BoxInstanceSpec[] = [];
    const garments: BoxInstanceSpec[] = [];
    const busts: Array<{
      x: number;
      y: number;
      rotY: number;
      top: string;
      jacket?: string;
    }> = [];
    const leds: Array<{ x: number; y: number; w: number }> = [];

    const shelfDepth = 0.44;
    const totalH = 3.48;
    // Strictly 3 clean tiers ("chỉ còn 3 tầng để đồ"): bottom hanging, middle bust/folded, top folded
    const shelfYsAll = [0.12, 1.48, 2.48, 3.44];
    const upperOnlyShelfYs = [2.48, 3.44];

    const hangingPalette = [
      '#f5f2eb',
      '#24385c',
      '#b83a4b',
      '#d8b896',
      '#2c4d45',
      '#e9c5ce',
      '#2c303a',
      '#7fa8c9',
      '#d58d6c',
      '#ece3d3'
    ];
    const foldedPalette = [
      '#f7f5f0',
      '#ead4d9',
      '#d8a47f',
      '#203557',
      '#7fb7ae',
      '#c9384e',
      '#cbb99c',
      '#9cb8dc',
      '#2b303a',
      '#e9d99a',
      '#7a2434',
      '#dce4ec'
    ];
    const bustStyles = [
      { top: '#faf4eb', jacket: '#7e2236' },
      { top: '#f0c4ce', jacket: '#1c2d4d' },
      { top: '#f5efe6', jacket: '#b8834d' },
      { top: '#c4364d', jacket: undefined },
      { top: '#eae3d3', jacket: '#2d4b44' },
      { top: '#f4d9c8', jacket: '#232732' },
      { top: '#dbe5f0', jacket: '#5c202c' }
    ];

    // White laminated plywood ("gỗ ép màu trắng") for clean minimalist UNIQLO shelving
    const cabinetWoodMain = '#f5f4f0';
    const cabinetWoodTrim = '#ffffff';
    const cabinetWoodPlinth = '#e6e4de';

    bays.forEach((bay, bIdx) => {
      const w = bay.width;
      const cx = bay.centerX;
      const halfW = w * 0.5;
      const ys = bay.upperOnly ? upperOnlyShelfYs : shelfYsAll;

      // Vertical left & right white laminated plywood dividers
      const startY = bay.upperOnly ? 2.48 : 0.0;
      const divH = totalH - startY;
      const divMidY = startY + divH * 0.5;

      if (bIdx === 0 || bays[bIdx - 1].upperOnly !== bay.upperOnly) {
        wood.push({
          pos: [cx - halfW + 0.025, divMidY, shelfDepth * 0.5],
          scale: [0.05, divH, shelfDepth],
          color: cabinetWoodMain
        });
      }
      wood.push({
        pos: [cx + halfW - 0.025, divMidY, shelfDepth * 0.5],
        scale: [0.05, divH, shelfDepth],
        color: cabinetWoodMain
      });

      // White laminated plywood back panel for crisp finished cubby look
      wood.push({
        pos: [cx, divMidY, 0.02],
        scale: [w - 0.02, divH, 0.03],
        color: '#faf9f6'
      });

      // Horizontal 3-tier white plywood shelves
      ys.forEach((sy, sIdx) => {
        const isBottomPlinth = !bay.upperOnly && sIdx === 0;
        wood.push({
          pos: [cx, isBottomPlinth ? 0.06 : sy, shelfDepth * 0.5],
          scale: [w - 0.02, isBottomPlinth ? 0.12 : 0.044, shelfDepth],
          color: isBottomPlinth ? cabinetWoodPlinth : cabinetWoodTrim
        });
      });

      // Clean white plywood top cap
      wood.push({
        pos: [cx, totalH + 0.02, shelfDepth * 0.5 + 0.008],
        scale: [w + 0.02, 0.06, shelfDepth + 0.02],
        color: cabinetWoodTrim
      });

      if (!bay.upperOnly) {
        // =====================================================================
        // TIER 1 (TẦNG 1, Y = 0.12..1.46m): QUẦN ÁO TREO TRÊN MÓC
        // =====================================================================
        metal.push({
          pos: [cx, 1.36, 0.25],
          scale: [w - 0.10, 0.022, 0.022],
          color: '#d8dde5'
        });
        leds.push({ x: cx, y: 1.455, w: w - 0.16 });

        const hangCount = Math.max(4, Math.floor((w - 0.24) / 0.34));
        const usableW = w - 0.28;
        for (let h = 0; h < hangCount; h++) {
          const frac = hangCount === 1 ? 0.5 : h / (hangCount - 1);
          const hx = cx - usableW * 0.5 + frac * usableW;
          const col = hangingPalette[(bIdx * 5 + h * 3 + seedOffset) % hangingPalette.length];
          const garmentH = 0.64 + ((h + bIdx) % 3) * 0.07;
          const topY = 1.26;
          const centerY = topY - garmentH * 0.5;

          metal.push({
            pos: [hx, 1.325, 0.25],
            scale: [0.012, 0.07, 0.012],
            color: '#d2d7df'
          });
          wood.push({
            pos: [hx, 1.28, 0.25],
            scale: [0.22, 0.018, 0.024],
            color: '#f2ece0'
          });
          garments.push({
            pos: [hx, centerY, 0.25],
            scale: [0.20, garmentH, 0.082],
            color: col
          });
          garments.push({
            pos: [hx - 0.105, topY - 0.14, 0.25],
            scale: [0.038, 0.26, 0.064],
            rot: [0, 0, -0.09],
            color: col
          });
          garments.push({
            pos: [hx + 0.105, topY - 0.14, 0.25],
            scale: [0.038, 0.26, 0.064],
            rot: [0, 0, 0.09],
            color: col
          });
        }

        // =====================================================================
        // TIER 2 (TẦNG 2, Y = 1.48..2.46m): MA NƠ CANH BÁN THÂN & GẤP ĐỒ RỘNG
        // =====================================================================
        leds.push({ x: cx, y: 2.455, w: w - 0.16 });
        const bStyle = bustStyles[(bIdx + seedOffset) % bustStyles.length];
        const bStyle2 = bustStyles[(bIdx + seedOffset + 3) % bustStyles.length];
        if (w >= 2.0) {
          busts.push({
            x: cx - w * 0.24,
            y: 1.50,
            rotY: 0.14,
            top: bStyle.top,
            jacket: bStyle.jacket
          });
          busts.push({
            x: cx + w * 0.24,
            y: 1.50,
            rotY: -0.14,
            top: bStyle2.top,
            jacket: bStyle2.jacket
          });
        } else {
          busts.push({
            x: cx,
            y: 1.50,
            rotY: bIdx % 2 === 0 ? 0.10 : -0.10,
            top: bStyle.top,
            jacket: bStyle.jacket
          });
        }
      }

      // =====================================================================
      // TIER 3 (TẦNG 3, Y = 2.48..3.44m): 1 TẦNG CHỒNG QUẦN ÁO XẾP GẤP RỘNG
      // =====================================================================
      const foldedRowYs = [2.51];
      const stacksPerBay = Math.max(3, Math.floor((w - 0.16) / 0.48));
      const stackSpan = w - 0.34;
      const stackW = Math.min(0.38, (w - 0.22) / stacksPerBay - 0.06);

      foldedRowYs.forEach((rowY, rIdx) => {
        for (let s = 0; s < stacksPerBay; s++) {
          const frac = stacksPerBay === 1 ? 0.5 : s / (stacksPerBay - 1);
          const sx = cx - stackSpan * 0.5 + frac * stackSpan;
          const stackColor =
            foldedPalette[(bIdx * 7 + rIdx * 5 + s * 3 + seedOffset) % foldedPalette.length];
          const layers = 6 + ((bIdx + s) % 2);
          for (let l = 0; l < layers; l++) {
            garments.push({
              pos: [sx, rowY + 0.025 + l * 0.055, 0.24],
              scale: [stackW, 0.044, 0.30],
              color: stackColor
            });
          }
        }
      });
    });

    return {
      woodCabinetBoxes: wood,
      metalHardwareBoxes: metal,
      garmentBoxes: garments,
      bustList: busts,
      ledStrips: leds
    };
  }, [bays, seedOffset]);

  const cabinetPatternTex = useMemo(() => getSubtleCabinetPatternTexture(1, 1), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* GPU-instanced white laminated plywood cabinetry ("gỗ ép màu trắng") with subtle motif */}
      <InstancedColoredBoxes
        items={woodCabinetBoxes}
        map={cabinetPatternTex}
        roughness={0.42}
        metalness={0.02}
      />
      {/* GPU-instanced satin-chrome rods & hooks */}
      <InstancedColoredBoxes items={metalHardwareBoxes} roughness={0.22} metalness={0.84} />
      {/* GPU-instanced hanging garments & upper folded garment stacks */}
      <InstancedColoredBoxes items={garmentBoxes} roughness={0.68} metalness={0.0} />

      {/* Warm golden integrated under-shelf LED light strips */}
      {ledStrips.map((strip, idx) => (
        <mesh key={`led-${idx}`} position={[strip.x, strip.y, 0.34]}>
          <boxGeometry args={[strip.w, 0.012, 0.016]} />
          <meshStandardMaterial
            color="#fff4d6"
            emissive="#ffca6e"
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Curated Middle-Tier Half-Body Bust Mannequins */}
      {bustList.map((b, idx) => (
        <HalfBodyBustMannequin
          key={`bust-${idx}`}
          position={[b.x, b.y, 0.23]}
          rotationY={b.rotY}
          topColor={b.top}
          jacketColor={b.jacket}
        />
      ))}

      {/* Warm Golden Wall Sconce Accent Lamps projecting soft light washes onto featured bays */}
      {lampBayIndices.map((bayIdx) => {
        const bay = bays[bayIdx];
        if (!bay) return null;
        return (
          <WarmGoldWallLamp
            key={`lamp-${bayIdx}`}
            position={[bay.centerX, 2.74, 0.38]}
            coneAlpha={coneAlpha}
          />
        );
      })}
    </group>
  );
}

/**
 * Multi-Tier Luxury Crystal Chandelier ("Đèn pha lê chùm") suspended at the exact center of UNIQLO's black ceiling.
 * Uses InstancedMesh for 72 faceted crystal icicle prisms so it shimmers brilliantly at 60/120 FPS.
 */
function CrystalChandelier3D({ position }: { position: [number, number, number] }) {
  const crystalRef = useRef<THREE.InstancedMesh>(null);

  const crystalTransforms = useMemo(() => {
    const items: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const len = i % 2 === 0 ? 0.19 : 0.14;
      items.push({
        pos: [Math.cos(a) * 0.72, -0.78 - len * 0.45, Math.sin(a) * 0.72],
        scale: [0.022, len, 0.022]
      });
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + 0.13;
      const len = i % 2 === 0 ? 0.17 : 0.125;
      items.push({
        pos: [Math.cos(a) * 0.48, -1.04 - len * 0.45, Math.sin(a) * 0.48],
        scale: [0.020, len, 0.020]
      });
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      items.push({
        pos: [Math.cos(a) * 0.25, -1.32, Math.sin(a) * 0.25],
        scale: [0.019, 0.145, 0.019]
      });
    }
    return items;
  }, []);

  useLayoutEffect(() => {
    const mesh = crystalRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    crystalTransforms.forEach((item, idx) => {
      dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
      dummy.scale.set(item.scale[0], item.scale[1], item.scale[2]);
      dummy.rotation.set(0, idx * 0.37, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [crystalTransforms]);

  return (
    <group position={position} name="uniqloCrystalChandelier">
      <mesh position={[0, -0.03, 0]}>
        <cylinderGeometry args={[0.24, 0.20, 0.06, 20]} />
        <meshStandardMaterial color="#e0be6f" roughness={0.2} metalness={0.92} />
      </mesh>
      <mesh position={[0, -0.56, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 1.04, 10]} />
        <meshStandardMaterial color="#e0be6f" roughness={0.2} metalness={0.92} />
      </mesh>

      {[0, 1, 2, 3].map((idx) => {
        const ang = (idx * Math.PI) / 2 + Math.PI / 4;
        return (
          <group key={idx} rotation={[0, ang, 0]}>
            <mesh position={[0.35, -0.46, 0]} rotation={[0, 0, 0.78]}>
              <cylinderGeometry args={[0.004, 0.004, 0.94, 6]} />
              <meshStandardMaterial color="#e8c87a" roughness={0.22} metalness={0.92} />
            </mesh>
          </group>
        );
      })}

      <mesh position={[0, -0.78, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.72, 0.022, 8, 32]} />
        <meshStandardMaterial color="#e5c373" roughness={0.18} metalness={0.94} />
      </mesh>
      <mesh position={[0, -1.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.48, 0.020, 8, 28]} />
        <meshStandardMaterial color="#e5c373" roughness={0.18} metalness={0.94} />
      </mesh>
      <mesh position={[0, -1.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.25, 0.018, 8, 20]} />
        <meshStandardMaterial color="#e5c373" roughness={0.18} metalness={0.94} />
      </mesh>

      <instancedMesh ref={crystalRef} args={[undefined, undefined, crystalTransforms.length]}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#f7fbff"
          emissive="#fff3d6"
          emissiveIntensity={1.25}
          roughness={0.05}
          metalness={0.32}
          transparent
          opacity={0.92}
        />
      </instancedMesh>

      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? 0.56 : 0.34;
        const y = i % 2 === 0 ? -0.74 : -0.98;
        return (
          <mesh key={i} position={[Math.cos(a) * r, y, Math.sin(a) * r]}>
            <sphereGeometry args={[0.036, 8, 6]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#fff1cc"
              emissiveIntensity={3.6}
              toneMapped={false}
            />
          </mesh>
        );
      })}

      <mesh position={[0, -1.46, 0]}>
        <octahedronGeometry args={[0.095, 1]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#fff6e0"
          emissiveIntensity={1.8}
          roughness={0.04}
          metalness={0.3}
        />
      </mesh>

      <mesh position={[0, -1.04, 0]}>
        <sphereGeometry args={[0.92, 16, 12]} />
        <meshBasicMaterial
          color="#fff4db"
          transparent
          opacity={0.036}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Single primary warm-white boutique chandelier light (replaces 6 redundant interior lights for silky FPS!) */}
      <pointLight position={[0, -1.08, 0]} color="#fff1d4" intensity={11.5} distance={15.5} decay={1.42} />
    </group>
  );
}

/**
 * Stylish Full-Body Female Boutique Mannequin dressed in a fashionable Top + Skirt Combo
 * for the front Glass Showcase Display Case.
 */
function LuxuryFemaleComboMannequin({
  position,
  rotationY = 0,
  topColor,
  jacketColor,
  skirtColor,
  beltColor = '#e2bc63',
  shoeColor = '#18181c',
  skirtStyle = 'pleated',
  poseVariant = 0,
  hasPearls = false
}: {
  position: [number, number, number];
  rotationY?: number;
  topColor: string;
  jacketColor?: string;
  skirtColor: string;
  beltColor?: string;
  shoeColor?: string;
  skirtStyle?: 'pleated' | 'aline' | 'mini';
  poseVariant?: number;
  hasPearls?: boolean;
}) {
  const skinMat = '#f5ede7';
  const pleatAngles = useMemo(() => Array.from({ length: 12 }, (_, i) => (Math.PI * 2 * i) / 12), []);

  const leftArmRotZ = poseVariant === 1 ? -0.34 : poseVariant === 2 ? -0.14 : -0.22;
  const rightArmRotZ = poseVariant === 2 ? 0.34 : poseVariant === 1 ? 0.16 : 0.24;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.008, 0]}>
        <cylinderGeometry args={[0.19, 0.20, 0.016, 18]} />
        <meshStandardMaterial color="#8f99a6" roughness={0.26} metalness={0.82} />
      </mesh>
      <mesh position={[0.04, 0.29, -0.07]}>
        <cylinderGeometry args={[0.008, 0.008, 0.56, 6]} />
        <meshStandardMaterial color="#cfd5df" roughness={0.22} metalness={0.88} />
      </mesh>

      {[-0.072, 0.072].map((lx, idx) => (
        <group key={lx} position={[lx, 0.015, idx === 0 ? 0.03 : -0.02]} rotation={[0, idx === 0 ? 0.12 : -0.1, 0]}>
          <mesh position={[0, 0.032, 0.045]} scale={[0.85, 0.62, 1.55]}>
            <sphereGeometry args={[0.042, 10, 8]} />
            <meshStandardMaterial color={shoeColor} roughness={0.22} metalness={0.18} />
          </mesh>
          <mesh position={[0, 0.036, -0.042]}>
            <cylinderGeometry args={[0.009, 0.006, 0.072, 6]} />
            <meshStandardMaterial color={shoeColor} roughness={0.22} metalness={0.25} />
          </mesh>
        </group>
      ))}

      <mesh position={[-0.072, 0.42, 0.02]} rotation={[0.03, 0, -0.02]}>
        <cylinderGeometry args={[0.056, 0.032, 0.72, 12]} />
        <meshStandardMaterial color={skinMat} roughness={0.34} />
      </mesh>
      <mesh position={[0.072, 0.42, -0.015]} rotation={[-0.02, 0, 0.02]}>
        <cylinderGeometry args={[0.056, 0.032, 0.72, 12]} />
        <meshStandardMaterial color={skinMat} roughness={0.34} />
      </mesh>

      {skirtStyle === 'pleated' ? (
        <group position={[0, 0.68, 0]}>
          <mesh>
            <cylinderGeometry args={[0.122, 0.245, 0.60, 20]} />
            <meshStandardMaterial color={skirtColor} roughness={0.56} />
          </mesh>
          {pleatAngles.map((a, pi) => (
            <mesh
              key={pi}
              position={[Math.sin(a) * 0.186, -0.01, Math.cos(a) * 0.186]}
              rotation={[Math.cos(a) * -0.19, a, Math.sin(a) * 0.19]}
            >
              <boxGeometry args={[0.028, 0.58, 0.014]} />
              <meshStandardMaterial color={skirtColor} roughness={0.6} />
            </mesh>
          ))}
        </group>
      ) : skirtStyle === 'aline' ? (
        <group position={[0, 0.66, 0]}>
          <mesh>
            <cylinderGeometry args={[0.118, 0.285, 0.64, 24]} />
            <meshStandardMaterial color={skirtColor} roughness={0.48} metalness={0.05} />
          </mesh>
          {[-0.14, 0, 0.14].map((fx, fi) => (
            <mesh key={fi} position={[fx, -0.02, 0.19]} rotation={[-0.24, fx * 1.4, -fx * 0.45]}>
              <boxGeometry args={[0.036, 0.60, 0.024]} />
              <meshStandardMaterial color={skirtColor} roughness={0.42} />
            </mesh>
          ))}
        </group>
      ) : (
        <group position={[0, 0.76, 0]}>
          <mesh>
            <cylinderGeometry args={[0.124, 0.228, 0.42, 18]} />
            <meshStandardMaterial color={skirtColor} roughness={0.56} />
          </mesh>
          {pleatAngles.map((a, pi) => (
            <mesh
              key={pi}
              position={[Math.sin(a) * 0.178, -0.005, Math.cos(a) * 0.178]}
              rotation={[Math.cos(a) * -0.22, a, Math.sin(a) * 0.22]}
            >
              <boxGeometry args={[0.026, 0.40, 0.013]} />
              <meshStandardMaterial color={skirtColor} roughness={0.58} />
            </mesh>
          ))}
        </group>
      )}

      <mesh position={[0, 0.975, 0]}>
        <cylinderGeometry args={[0.125, 0.127, 0.038, 16]} />
        <meshStandardMaterial color={beltColor} roughness={0.34} metalness={0.45} />
      </mesh>
      <mesh position={[0, 0.975, 0.128]}>
        <boxGeometry args={[0.044, 0.044, 0.016]} />
        <meshStandardMaterial color="#f2cf70" roughness={0.18} metalness={0.94} />
      </mesh>

      <mesh position={[0, 1.18, 0]} scale={[1.04, 1, 0.80]}>
        <cylinderGeometry args={[0.144, 0.114, 0.40, 16]} />
        <meshStandardMaterial color={topColor} roughness={0.48} />
      </mesh>
      <mesh position={[0, 1.24, 0.042]} scale={[1.02, 0.68, 0.78]}>
        <sphereGeometry args={[0.126, 14, 10]} />
        <meshStandardMaterial color={topColor} roughness={0.46} />
      </mesh>

      {jacketColor && (
        <group position={[0, 1.18, 0]}>
          <mesh position={[-0.098, 0, 0.015]}>
            <boxGeometry args={[0.095, 0.40, 0.22]} />
            <meshStandardMaterial color={jacketColor} roughness={0.52} />
          </mesh>
          <mesh position={[0.098, 0, 0.015]}>
            <boxGeometry args={[0.095, 0.40, 0.22]} />
            <meshStandardMaterial color={jacketColor} roughness={0.52} />
          </mesh>
          <mesh position={[0, 0, -0.058]}>
            <boxGeometry args={[0.27, 0.40, 0.11]} />
            <meshStandardMaterial color={jacketColor} roughness={0.52} />
          </mesh>
          {[-0.068, 0.068].map((bx) =>
            [0.06, -0.04].map((by) => (
              <mesh key={`${bx}-${by}`} position={[bx, by, 0.128]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.011, 0.011, 0.008, 8]} />
                <meshStandardMaterial color="#f2cf70" roughness={0.2} metalness={0.92} />
              </mesh>
            ))
          )}
        </group>
      )}

      {hasPearls && (
        <mesh position={[0, 1.375, 0.02]} rotation={[Math.PI / 2 + 0.22, 0, 0]}>
          <torusGeometry args={[0.068, 0.011, 6, 18]} />
          <meshStandardMaterial color="#fffaf0" roughness={0.18} metalness={0.15} />
        </mesh>
      )}

      <group position={[-0.175, 1.32, 0]} rotation={[0.08, 0, leftArmRotZ]}>
        {!jacketColor && (
          <mesh position={[0, 0.01, 0]} scale={[1.15, 0.95, 1.05]}>
            <sphereGeometry args={[0.058, 10, 8]} />
            <meshStandardMaterial color={topColor} roughness={0.46} />
          </mesh>
        )}
        <mesh position={[0, -0.14, 0]}>
          <cylinderGeometry args={[0.042, 0.034, 0.28, 10]} />
          <meshStandardMaterial color={jacketColor ?? topColor} roughness={0.5} />
        </mesh>
        <mesh position={[0.03, -0.36, 0.05]} rotation={[-0.32, 0, 0.26]}>
          <cylinderGeometry args={[0.030, 0.022, 0.26, 8]} />
          <meshStandardMaterial color={jacketColor ? jacketColor : skinMat} roughness={0.38} />
        </mesh>
      </group>

      <group position={[0.175, 1.32, 0]} rotation={[0.05, 0, rightArmRotZ]}>
        {!jacketColor && (
          <mesh position={[0, 0.01, 0]} scale={[1.15, 0.95, 1.05]}>
            <sphereGeometry args={[0.058, 10, 8]} />
            <meshStandardMaterial color={topColor} roughness={0.46} />
          </mesh>
        )}
        <mesh position={[0, -0.14, 0]}>
          <cylinderGeometry args={[0.042, 0.034, 0.28, 10]} />
          <meshStandardMaterial color={jacketColor ?? topColor} roughness={0.5} />
        </mesh>
        <mesh position={[-0.03, -0.36, 0.05]} rotation={[-0.28, 0, -0.24]}>
          <cylinderGeometry args={[0.030, 0.022, 0.26, 8]} />
          <meshStandardMaterial color={jacketColor ? jacketColor : skinMat} roughness={0.38} />
        </mesh>
      </group>

      <mesh position={[0, 1.43, 0]}>
        <cylinderGeometry args={[0.042, 0.049, 0.11, 12]} />
        <meshStandardMaterial color={skinMat} roughness={0.32} />
      </mesh>
      <group position={[0, 1.565, 0.01]} rotation={[0, poseVariant === 1 ? 0.18 : poseVariant === 2 ? -0.18 : 0, 0]}>
        <mesh scale={[0.82, 1.08, 0.90]}>
          <sphereGeometry args={[0.094, 14, 12]} />
          <meshStandardMaterial color={skinMat} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.035, -0.028]} scale={[0.88, 0.85, 0.94]}>
          <sphereGeometry args={[0.088, 12, 10]} />
          <meshStandardMaterial color="#2b211c" roughness={0.48} />
        </mesh>
        <mesh position={[0, 0.065, -0.092]}>
          <sphereGeometry args={[0.046, 10, 8]} />
          <meshStandardMaterial color="#2b211c" roughness={0.48} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Large Front Glass Showcase ("Tủ kính lớn phía trước cửa Shop")
 * - 50cm (0.50m) matte-black architectural plinth
 * - 3 stylish female mannequins wearing coordinated top & skirt combos on top of the plinth
 * - Recessed foot-level LED uplights with upward volumetric light cones illuminating from below
 */
function createWhitePinkDiagonalStripeTexture(repeatX = 4, repeatY = 1) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Crisp pearl-white background ("màu trắng hồng họa tiết đường chéo")
    ctx.fillStyle = '#fffbfd';
    ctx.fillRect(0, 0, size, size);

    // Seamless 45-degree pastel rose-pink diagonal stripes (period = 64 px divides 256 evenly!)
    const period = 64;
    for (let offset = -size * 2; offset < size * 3; offset += period) {
      // Soft rose-pink diagonal band
      ctx.fillStyle = '#f8bfd2';
      ctx.beginPath();
      ctx.moveTo(offset, 0);
      ctx.lineTo(offset + 26, 0);
      ctx.lineTo(offset + 26 - size, size);
      ctx.lineTo(offset - size, size);
      ctx.closePath();
      ctx.fill();

      // Delicate deeper blush-pink diagonal pinstripe accent for boutique crispness
      ctx.fillStyle = '#ee96b5';
      ctx.beginPath();
      ctx.moveTo(offset + 31, 0);
      ctx.lineTo(offset + 36, 0);
      ctx.lineTo(offset + 36 - size, size);
      ctx.lineTo(offset + 31 - size, size);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function FrontGlassMannequinShowcase({
  position,
  rotationY,
  env,
  upConeAlpha
}: {
  position: [number, number, number];
  rotationY: number;
  env: THREE.Texture;
  upConeAlpha: THREE.CanvasTexture;
}) {
  const caseW = 3.10;
  const caseD = 1.24;
  const plinthH = 0.50;
  const glassH = 2.12;
  const topY = plinthH + glassH;
  const mannequinXs = [-0.96, 0, 0.96];

  const plinthStripeMap = useMemo(() => createWhitePinkDiagonalStripeTexture(4, 1), []);
  const crownStripeMap = useMemo(() => createWhitePinkDiagonalStripeTexture(6, 1), []);

  useEffect(() => {
    return () => {
      plinthStripeMap.dispose();
      crownStripeMap.dispose();
    };
  }, [plinthStripeMap, crownStripeMap]);

  return (
    <group position={position} rotation={[0, rotationY, 0]} name="uniqloFrontGlassShowcase">
      {/* Recessed pastel rose-pink base kickplate */}
      <mesh position={[0, 0.035, 0]} receiveShadow>
        <boxGeometry args={[caseW - 0.06, 0.07, caseD - 0.06]} />
        <meshStandardMaterial color="#e89cb7" roughness={0.36} metalness={0.14} />
      </mesh>
      {/* 50cm White & Pink Diagonal-Striped Plinth Base ("Tủ kính phía trước màu trắng hồng họa tiết đường chéo") */}
      <mesh position={[0, 0.275, 0]} castShadow receiveShadow>
        <boxGeometry args={[caseW, 0.43, caseD]} />
        <meshStandardMaterial
          map={plinthStripeMap}
          color="#ffffff"
          roughness={0.26}
          metalness={0.08}
          envMap={env}
          envMapIntensity={0.45}
        />
      </mesh>
      {/* Glossy Pearl-White Showcase Stage Deck */}
      <mesh position={[0, plinthH - 0.008, 0]} receiveShadow>
        <boxGeometry args={[caseW + 0.02, 0.018, caseD + 0.02]} />
        <meshStandardMaterial
          color="#fff7fa"
          roughness={0.16}
          metalness={0.12}
          envMap={env}
          envMapIntensity={0.75}
        />
      </mesh>
      {/* Rose-Pink Champagne Trim Molding */}
      <mesh position={[0, 0.472, 0]}>
        <boxGeometry args={[caseW + 0.016, 0.016, caseD + 0.016]} />
        <meshStandardMaterial color="#ec8fb0" roughness={0.22} metalness={0.45} />
      </mesh>

      <group position={[0, 0.26, caseD / 2 + 0.008]}>
        <mesh>
          <boxGeometry args={[1.08, 0.16, 0.012]} />
          <meshStandardMaterial color="#e85888" roughness={0.28} />
        </mesh>
        <Text
          position={[0, 0.004, 0.01]}
          fontSize={0.062}
          fontWeight={700}
          color="#ffffff"
          anchorX="center"
          anchorY="middle"
        >
          UNIQLO · SIGNATURE LOOKS
        </Text>
      </group>

      <LuxuryFemaleComboMannequin
        position={[mannequinXs[0], plinthH, -0.02]}
        rotationY={0.18}
        topColor="#faf6ee"
        jacketColor="#e6d6c1"
        skirtColor="#7d1f35"
        beltColor="#c9a152"
        shoeColor="#18181c"
        skirtStyle="pleated"
        poseVariant={1}
        hasPearls
      />
      <LuxuryFemaleComboMannequin
        position={[mannequinXs[1], plinthH, 0.04]}
        rotationY={0}
        topColor="#c92e4b"
        skirtColor="#f5ede0"
        beltColor="#e0b85d"
        shoeColor="#d9b9a3"
        skirtStyle="aline"
        poseVariant={0}
        hasPearls
      />
      <LuxuryFemaleComboMannequin
        position={[mannequinXs[2], plinthH, -0.02]}
        rotationY={-0.18}
        topColor="#f2c9d2"
        jacketColor="#1b2b4a"
        skirtColor="#c49562"
        beltColor="#242730"
        shoeColor="#18181c"
        skirtStyle="mini"
        poseVariant={2}
      />

      {mannequinXs.map((mx, idx) => (
        <group key={`uplight-${idx}`} position={[mx, plinthH + 0.004, 0.34]}>
          {[-0.18, 0.18].map((ox, oi) => (
            <group key={oi} position={[ox, 0, 0]}>
              <mesh>
                <cylinderGeometry args={[0.048, 0.052, 0.012, 12]} />
                <meshStandardMaterial color="#d8b263" roughness={0.22} metalness={0.88} />
              </mesh>
              <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.036, 12]} />
                <meshStandardMaterial
                  color="#fff8e0"
                  emissive="#ffe299"
                  emissiveIntensity={3.8}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[-ox * 0.35, 0.78, -0.18]} rotation={[-0.22, 0, ox * 0.42]}>
                <cylinderGeometry args={[0.36, 0.042, 1.56, 14, 1, true]} />
                <meshBasicMaterial
                  color="#ffe4a3"
                  alphaMap={upConeAlpha}
                  transparent
                  opacity={0.072}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {/* Emissive LED strips illuminate the showcase without extra pointLight overhead */}

      {[-caseW / 2 + 0.022, caseW / 2 - 0.022].map((fx) =>
        [-caseD / 2 + 0.022, caseD / 2 - 0.022].map((fz) => (
          <mesh key={`post-${fx}-${fz}`} position={[fx, plinthH + glassH / 2, fz]}>
            <boxGeometry args={[0.044, glassH, 0.044]} />
            <meshStandardMaterial color="#fde8f0" roughness={0.22} metalness={0.25} />
          </mesh>
        ))
      )}

      {/* White & Pink Diagonal-Striped Top Crown Canopy */}
      <mesh position={[0, topY + 0.065, 0]} castShadow>
        <boxGeometry args={[caseW + 0.03, 0.13, caseD + 0.03]} />
        <meshStandardMaterial
          map={crownStripeMap}
          color="#ffffff"
          roughness={0.24}
          metalness={0.08}
          envMap={env}
          envMapIntensity={0.45}
        />
      </mesh>
      <mesh position={[0, topY + 0.004, 0]}>
        <boxGeometry args={[caseW + 0.04, 0.014, caseD + 0.04]} />
        <meshStandardMaterial color="#ec8fb0" roughness={0.22} metalness={0.45} />
      </mesh>
      {mannequinXs.map((mx, i) => (
        <mesh key={`topdot-${i}`} position={[mx, topY - 0.002, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.045, 12]} />
          <meshStandardMaterial color="#ffffff" emissive="#fff4dc" emissiveIntensity={2.6} toneMapped={false} />
        </mesh>
      ))}

      {[caseD / 2 - 0.015, -caseD / 2 + 0.015].map((gz, gi) => (
        <mesh key={`g-fb-${gi}`} position={[0, plinthH + glassH / 2, gz]} renderOrder={4}>
          <planeGeometry args={[caseW - 0.08, glassH - 0.02]} />
          <meshStandardMaterial
            color="#e2f0fa"
            roughness={0.05}
            metalness={0.22}
            envMap={env}
            envMapIntensity={1.45}
            transparent
            opacity={0.15}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {[-caseW / 2 + 0.015, caseW / 2 - 0.015].map((gx, gi) => (
        <mesh
          key={`g-lr-${gi}`}
          position={[gx, plinthH + glassH / 2, 0]}
          rotation={[0, Math.PI / 2, 0]}
          renderOrder={4}
        >
          <planeGeometry args={[caseD - 0.08, glassH - 0.02]} />
          <meshStandardMaterial
            color="#e2f0fa"
            roughness={0.05}
            metalness={0.22}
            envMap={env}
            envMapIntensity={1.45}
            transparent
            opacity={0.16}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Luxury Flagship UNIQLO Boutique Interior
 * - Deep dark-blue felt carpet floor with subtle muted woven damask pattern
 * - Rich dark-red mahogany wood-grained wall paneling on all 3 interior walls
 * - Full-width, floor-to-ceiling 3-tier modular wall shelving covering every wall:
 *     Bottom tier: hanging clothes on hangers
 *     Middle tier: half-body bust mannequins
 *     Top tiers: neat multi-row folded clothing stacks
 * - Matte-black ceiling with rows of glowing circular white downlights + 1 central Crystal Chandelier
 * - Large front glass showcase with 50cm black plinth, 3 female combo mannequins & foot-level uplighting
 * - Fully GPU-instanced merchandise & lean lighting budget for lag-free 60fps on iPhone 16 Retina displays!
 */
export function UniqloStoreInterior({ shop, env }: { shop: ShopZoneConfig; env: THREE.Texture }) {
  const fullLogoTex = useMemo(() => createUniqloFullLogoTexture(), []);
  const enSquareTex = useMemo(() => createUniqloEnSquareTexture(), []);
  const uvBoardTex = useMemo(() => createUniqloUvBoardTexture(), []);

  const goldenWoodMaps = useMemo(() => createGoldenOakWoodMaps(2, 2), []);
  const uniqloCarpetTex = useMemo(() => getBlueGreyTealCarpetTexture(2.4, 3.0), []);
  const downConeAlpha = useMemo(() => createLightConeAlphaTexture(true), []);
  const upConeAlpha = useMemo(() => createLightConeAlphaTexture(false), []);

  useEffect(() => {
    const cancelFull = upgradeCanvasTextureFromUrl(
      fullLogoTex,
      '/textures/uniqlo/uniqlo_lifewear_logo.png'
    );
    const cancelSquare = upgradeCanvasTextureFromUrl(
      enSquareTex,
      '/textures/uniqlo/uniqlo_en_square.png'
    );
    const cancelUv = upgradeCanvasTextureFromUrl(
      uvBoardTex,
      '/textures/uniqlo/uniqlo_uv_board.png'
    );

    return () => {
      cancelFull();
      cancelSquare();
      cancelUv();
      fullLogoTex.dispose();
      enSquareTex.dispose();
      uvBoardTex.dispose();
      goldenWoodMaps.colorMap.dispose();
      goldenWoodMaps.bumpMap.dispose();
      downConeAlpha.dispose();
      upConeAlpha.dispose();
    };
  }, [
    goldenWoodMaps,
    downConeAlpha,
    upConeAlpha,
    fullLogoTex,
    enSquareTex,
    uvBoardTex
  ]);

  const minX = -18.72;
  const maxX = -5.20;
  const minZ = -20.22;
  const maxZ = -0.48;
  const centerX = (minX + maxX) / 2; // -11.96
  const centerZ = (minZ + maxZ) / 2; // -10.35
  const width = maxX - minX; // 13.52
  const depth = maxZ - minZ; // 19.74

  const ceilingDownlights: [number, number][] = useMemo(
    () => [
      [-4.2, -7.4],
      [-4.2, -2.6],
      [-4.2, 2.6],
      [-4.2, 7.4],
      [0.0, -7.4],
      [0.0, -2.6],
      [0.0, 2.6],
      [0.0, 7.4],
      [4.2, -7.4],
      [4.2, -2.6],
      [4.2, 2.6],
      [4.2, 7.4]
    ],
    []
  );

  // Simplified, airy 2x-wider 3-tier white plywood bay layouts ("bỏ bớt tủ kệ tường, các ô tủ còn lại to gấp đôi")
  // 1. Local West Wall (World South Wall, split around the open South 2nd Entrance at Z = -10.35!)
  const westWallBays: WallBaySpec[] = useMemo(
    () => [
      { centerX: -7.95, width: 2.85 },
      { centerX: -5.10, width: 2.85 },
      // Center open doorway (centerX ∈ [-3.2, +3.2]) stays 100% unobstructed!
      { centerX: 5.10, width: 2.85 },
      { centerX: 7.95, width: 2.85 }
    ],
    []
  );

  // 2. Local North Side Wall (World West Wall, Z = -20.16; mirror at local X = -9.2 => +2.76)
  const northWallBays: WallBaySpec[] = useMemo(
    () => [
      { centerX: -4.85, width: 2.70 },
      { centerX: -2.15, width: 2.70 },
      { centerX: 0.45, width: 2.50 },
      // Upper folded cubby spanning above fitting mirror
      { centerX: 2.76, width: 2.12, upperOnly: true },
      { centerX: 5.18, width: 2.70 }
    ],
    []
  );

  const uniqloFeaturePhotoA = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.uniqloLightbox), []);
  const uniqloFeaturePhotoB = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.uniqloTotem), []);

  // GPU-instanced folded garment layers for the display island tables
  const islandFoldedItems = useMemo(() => {
    const frontStackPalette = ['#f4f3ef', '#b8bfc9', '#f08e73', '#e43359', '#7cc7bd', '#9bb8df', '#2c313a'];
    const sideDenimPalette = ['#1f3a60', '#2e5280', '#21242b', '#ebe3d5', '#d5c2a5'];
    const items: BoxInstanceSpec[] = [];

    frontStackPalette.forEach((col, cIdx) => {
      const sx = -0.66 + cIdx * 0.22;
      for (const [baseY, layers] of [
        [0.15, 5],
        [0.47, 5],
        ...(cIdx >= 3 ? [[0.81, 5]] : [])
      ]) {
        for (let l = 0; l < layers; l++) {
          items.push({
            pos: [sx, baseY + l * 0.026, 0.26],
            scale: [0.19, 0.022, 0.42],
            color: col
          });
        }
      }
    });

    sideDenimPalette.forEach((col, dIdx) => {
      const sx = -0.64 + dIdx * 0.32;
      for (const [baseY, layers] of [
        [0.15, 5],
        [0.47, 5],
        [0.81, 4]
      ]) {
        for (let l = 0; l < layers; l++) {
          items.push({
            pos: [sx, baseY + l * 0.026, -0.26],
            scale: [0.27, 0.022, 0.41],
            color: col
          });
        }
      }
    });

    return items;
  }, []);

  return (
    <group name="uniqloFlagshipInterior">
      {/* 1. LIGHT BLUE-GREY FELT CARPET WITH LARGE TEAL ("XANH CỔ VỊT") MOTIFS */}
      <mesh position={[centerX, 0.011, centerZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color="#ffffff" map={uniqloCarpetTex} roughness={0.86} metalness={0.02} />
      </mesh>

      {/* 2. EXACT-FIT CABINET BACKINGS ONLY (NO CONTINUOUS WALLS!) + REAL REAR PHOTO POSTERS */}
      {/* Backing behind local West (World South) left tall WallBay cluster (width 5.8m, height 3.36m) */}
      <mesh position={[-18.70, 1.68, -16.87]} receiveShadow>
        <boxGeometry args={[0.10, 3.36, 5.80]} />
        <meshStandardMaterial color="#f5f3ef" roughness={0.62} metalness={0.02} />
      </mesh>
      <mesh position={[-18.765, 1.68, -16.87]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[5.72, 3.26]} />
        <meshStandardMaterial map={uniqloFeaturePhotoA} color="#fffdf9" roughness={0.44} metalness={0.04} />
      </mesh>
      {/* Backing behind local West (World South) right tall WallBay cluster (width 5.8m, height 3.36m) */}
      <mesh position={[-18.70, 1.68, -3.82]} receiveShadow>
        <boxGeometry args={[0.10, 3.36, 5.80]} />
        <meshStandardMaterial color="#f5f3ef" roughness={0.62} metalness={0.02} />
      </mesh>
      <mesh position={[-18.765, 1.68, -3.82]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[5.72, 3.26]} />
        <meshStandardMaterial map={uniqloFeaturePhotoB} color="#fffdf9" roughness={0.44} metalness={0.04} />
      </mesh>
      {/* Exact-fit backing behind local North (World West) tall WallBay cluster (width 12.7m, height 3.36m) */}
      <mesh position={[-11.80, 1.68, -20.20]} receiveShadow>
        <boxGeometry args={[12.7, 3.36, 0.10]} />
        <meshStandardMaterial color="#f5f3ef" roughness={0.62} metalness={0.02} />
      </mesh>
      <mesh position={[-11.80, 1.68, -20.265]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[12.56, 3.26]} />
        <meshStandardMaterial map={uniqloFeaturePhotoA} color="#fffdf9" roughness={0.44} metalness={0.04} />
      </mesh>
      {/* Local East (World East) side left completely open (no continuous partition wall!) */}

      {/* 3. OPEN-TOP INNER-RING PERIMETER LIGHT COVE + 2 CRYSTAL CHANDELIERS ("CÁC SHOP VÒNG TRONG - KHÔNG CÓ TRẦN") */}
      <group position={[centerX, 4.36, centerZ]}>
        {[
          [0, -0.025, -depth / 2 + 0.18, width - 0.36, 0.024, 0.04],
          [0, -0.025, depth / 2 - 0.18, width - 0.36, 0.024, 0.04],
          [-width / 2 + 0.18, -0.025, 0, 0.04, 0.024, depth - 0.36]
        ].map(([cx, cy, cz, cw, ch, cd], i) => (
          <mesh key={`cove-${i}`} position={[cx, cy, cz]}>
            <boxGeometry args={[cw, ch, cd]} />
            <meshStandardMaterial color="#fff3dc" emissive="#ffd99a" emissiveIntensity={1.65} toneMapped={false} />
          </mesh>
        ))}

        {ceilingDownlights.map(([lx, lz], idx) => (
          <group key={`cdown-${idx}`} position={[lx, -0.015, lz]}>
            <mesh>
              <cylinderGeometry args={[0.175, 0.19, 0.032, 16]} />
              <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.78} />
            </mesh>
            <mesh position={[0, -0.018, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.142, 16]} />
              <meshStandardMaterial color="#ffffff" emissive="#f4f8ff" emissiveIntensity={3.6} toneMapped={false} />
            </mesh>
            <mesh position={[0, -0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.15, 0.34, 18]} />
              <meshBasicMaterial color="#e8f1ff" transparent opacity={0.058} depthWrite={false} blending={THREE.AdditiveBlending} />
            </mesh>
            <mesh position={[0, -1.35, 0]}>
              <cylinderGeometry args={[0.14, 0.78, 2.66, 14, 1, true]} />
              <meshBasicMaterial
                color="#eef4ff"
                alphaMap={downConeAlpha}
                transparent
                opacity={0.032}
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
        ))}

        {/* 2 GRAND MULTI-TIER CRYSTAL CHANDELIERS */}
        <CrystalChandelier3D position={[0, 0, -4.6]} />
        <CrystalChandelier3D position={[0, 0, 4.6]} />
      </group>

      {/* 4. FULL-LENGTH STOREFRONT OVERHEAD SIGNBOARD FLUSH ALONG ENTIRE 19.7m WIDE SHOP ENTRANCE (local X = -5.12, aligned with local Z -> World North frontage!) */}
      <group position={[-5.12, 4.18, centerZ]} rotation={[0, Math.PI / 2, 0]}>
        {/* Outer concourse-facing face */}
        <group position={[0, 0, -0.24]} rotation={[0, Math.PI, 0]}>
          <mesh>
            <boxGeometry args={[19.4, 0.88, 0.07]} />
            <meshStandardMaterial color="#e41c29" roughness={0.32} emissive="#a51524" emissiveIntensity={0.42} />
          </mesh>
          <mesh position={[0, 0, 0.01]}>
            <boxGeometry args={[19.22, 0.76, 0.07]} />
            <meshStandardMaterial color="#ffffff" roughness={0.24} />
          </mesh>
          <mesh position={[-7.6, 0, 0.05]}>
            <planeGeometry args={[1.18, 0.68]} />
            <meshBasicMaterial map={fullLogoTex} />
          </mesh>
          <mesh position={[7.8, 0, 0.05]}>
            <planeGeometry args={[0.66, 0.66]} />
            <meshBasicMaterial map={enSquareTex} />
          </mesh>
          <Text position={[0, 0.11, 0.052]} fontSize={0.38} fontWeight={700} color="#ED1D24" anchorX="center" anchorY="middle">
            UNIQLO · LIFEWEAR FLAGSHIP
          </Text>
          <Text position={[0, -0.19, 0.052]} fontSize={0.14} fontWeight={600} color="#1c1e24" anchorX="center" anchorY="middle">
            TOKYO FLAGSHIP BOUTIQUE · WOMEN · MEN · ESSENTIALS COLLECTION
          </Text>
        </group>
        {/* Inner/Back face: Blended photographic illustration + shop name */}
        <ShopSignboardBackPanel
          photoUrl={PHOTO_ASSETS.uniqloLightbox}
          shopName="UNIQLO · LIFEWEAR"
          subtitle="TOKYO FLAGSHIP BOUTIQUE · WOMEN · MEN · ESSENTIALS"
          width={19.2}
          height={0.84}
          position={[0, 0, 0.24]}
          rotation={[0, 0, 0]}
          accentColor="#f87171"
          tintColor="#18181b"
        />
      </group>

      <group position={[-4.82, 3.22, -0.62]}>
        <mesh>
          <boxGeometry args={[0.56, 0.56, 0.08]} />
          <meshStandardMaterial color="#ED1D24" roughness={0.3} />
        </mesh>
        {[0.044, -0.044].map((bz, bi) => (
          <mesh key={bi} position={[0, 0, bz]} rotation={[0, bi === 1 ? Math.PI : 0, 0]}>
            <planeGeometry args={[0.52, 0.52]} />
            <meshBasicMaterial map={enSquareTex} />
          </mesh>
        ))}
      </group>

      {/* 5. TWO LARGE FRONT GLASS MANNEQUIN SHOWCASES ALONG THE 19.7m WIDE ENTRANCE (Knockable!) */}
      {(
        [
          ['uniqlo-front-showcase', -9.85, 'SET ĐỒ PHỐI BỘ', 'THỬ NGUYÊN SET ÁO + VÁY/QUẦN'],
          ['uniqlo-front-showcase-2', -16.85, 'BST MÙA HÈ', 'VÁY CÔNG SỞ & AIRISM MÁT LẠNH']
        ] as const
      ).map(([id, zPos, label, sub]) => (
        <KnockableShopFixture
          key={id}
          id={id}
          localPos={[-5.15, 0, zPos]}
          rotationY={Math.PI / 2}
          worldOffsetX={-ATRIUM_SHIFT_X}
          radius={0.88}
          bumpHeight={0.14}
        >
          <FrontGlassMannequinShowcase position={[0, 0, 0]} rotationY={0} env={env} upConeAlpha={upConeAlpha} />
          <UniqloGroupSignboard
            position={[0, 2.54, 0]}
            rotationY={0}
            groupId="set-cong-so"
            label={label}
            subtitle={sub}
            width={1.46}
            height={0.38}
            doubleSided
          />
        </KnockableShopFixture>
      ))}

      {/* 6. TWO CENTRAL 3-TIER WOOD FOLDED-GARMENT DISPLAY ISLANDS (GPU-Instanced & Knockable!) */}
      {(
        [
          ['uniqlo-center-island', -6.25, 'ÁO THUN', 'SUPIMA COTTON & UT', '#8d243b'],
          ['uniqlo-north-island', -14.45, 'ÁO POLO', 'DRY-EX & PIQUÉ MÁT MỊN', '#244d3c']
        ] as const
      ).map(([id, zPos, label, sub, jacketCol]) => (
        <KnockableShopFixture
          key={id}
          id={id}
          localPos={[-10.25, 0, zPos]}
          rotationY={Math.PI / 2}
          worldOffsetX={-ATRIUM_SHIFT_X}
          radius={0.96}
          bumpHeight={0.14}
        >
          {[-0.78, 0, 0.78].map((lx) =>
            [-0.48, 0.48].map((lz) => (
              <mesh key={`leg-${lx}-${lz}`} position={[lx, 0.41, lz]}>
                <boxGeometry args={[0.036, 0.82, 0.036]} />
                <meshStandardMaterial color="#b8c2ce" roughness={0.24} metalness={0.84} />
              </mesh>
            ))
          )}
          {[0.12, 0.44, 0.78].map((sy) => (
            <group key={`tier-${sy}`}>
              <mesh position={[0, sy, 0]} receiveShadow>
                <boxGeometry args={[1.64, 0.044, 1.04]} />
                <meshStandardMaterial color="#f6f5f1" roughness={0.42} metalness={0.02} />
              </mesh>
              {/* Glowing warm-white perimeter LED strip illuminating folded merchandise inside island */}
              <mesh position={[0, sy - 0.024, 0.50]}>
                <boxGeometry args={[1.58, 0.012, 0.018]} />
                <meshStandardMaterial color="#fff7db" emissive="#ffe5a0" emissiveIntensity={2.0} toneMapped={false} />
              </mesh>
              <mesh position={[0, sy - 0.024, -0.50]}>
                <boxGeometry args={[1.58, 0.012, 0.018]} />
                <meshStandardMaterial color="#fff7db" emissive="#ffe5a0" emissiveIntensity={2.0} toneMapped={false} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[1.58, 0.64, 0.03]} />
            <meshStandardMaterial color="#edece6" roughness={0.44} />
          </mesh>

          <InstancedColoredBoxes items={islandFoldedItems} roughness={0.68} metalness={0.0} />

          <group position={[-0.41, 0.96, 0.24]} rotation={[-0.64, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.74, 0.52, 0.024]} />
              <meshStandardMaterial color="#b6dcf8" roughness={0.22} />
            </mesh>
            <mesh position={[0, 0, 0.014]}>
              <planeGeometry args={[0.71, 0.49]} />
              <meshBasicMaterial map={uvBoardTex} />
            </mesh>
            <group position={[-0.14, -0.03, 0.024]}>
              <mesh>
                <boxGeometry args={[0.21, 0.27, 0.022]} />
                <meshStandardMaterial color="#f5e65b" roughness={0.55} />
              </mesh>
              <mesh position={[0, 0.16, 0.005]}>
                <sphereGeometry args={[0.068, 10, 8]} />
                <meshStandardMaterial color="#efe052" roughness={0.55} />
              </mesh>
            </group>
          </group>

          <HalfBodyBustMannequin position={[0.28, 0.80, -0.04]} rotationY={0.18} topColor="#f5f1e8" jacketColor={jacketCol} />
          <UniqloRedPriceCard position={[-0.02, 0.8, 0.06]} priceText="599K" subText="KHUYẾN MÃI" scale={0.9} />
          <UniqloGroupSignboard
            position={[0, 1.54, 0]}
            rotationY={0}
            groupId="ao-thun"
            label={label}
            subtitle={sub}
            width={1.16}
            height={0.34}
            doubleSided
          />
        </KnockableShopFixture>
      ))}

      {/* 7. STREAMLINED 3-TIER WHITE PLYWOOD WALL SHELVING (2x WIDER BAYS) + HUGE REAL PHOTO WALL MURALS */}
      <FullHeightThreeTierWallShelving
        position={[-18.62, 0, centerZ]}
        rotationY={Math.PI / 2}
        bays={westWallBays}
        woodColorMap={goldenWoodMaps.colorMap}
        woodBumpMap={goldenWoodMaps.bumpMap}
        coneAlpha={downConeAlpha}
        seedOffset={0}
        lampBayIndices={[0, 3]}
      />
      <FullHeightThreeTierWallShelving
        position={[centerX, 0, -20.12]}
        rotationY={0}
        bays={northWallBays}
        woodColorMap={goldenWoodMaps.colorMap}
        woodBumpMap={goldenWoodMaps.bumpMap}
        coneAlpha={downConeAlpha}
        seedOffset={3}
        lampBayIndices={[0, 2]}
      />

      {/* World-East side kept completely open for walkthrough access (continuous wall & murals removed!) */}

      {/* 8. CLICKABLE 3D GROUP DISPLAY SIGNBOARDS */}
      <UniqloGroupSignboard position={[-17.95, 2.52, -16.8]} rotationY={Math.PI / 2} groupId="ao-polo" label="ÁO POLO" subtitle="POLO PIQUÉ & OVERSIZE" />
      <UniqloGroupSignboard position={[-17.95, 2.52, -3.9]} rotationY={Math.PI / 2} groupId="quan-jeans" label="QUẦN JEANS & ÂU" subtitle="JEANS SUÔNG · QUẦN TÂY" />
      <UniqloGroupSignboard position={[-13.45, 2.52, -19.45]} rotationY={0} groupId="vay-cong-so" label="VÁY CÔNG SỞ" subtitle="CHÂN VÁY MIDI · SET" />
    </group>
  );
}

/**
 * Clickable UNIQLO Zone/Group Display Signboard mounted on shelves, tables, racks & showcases.
 * Clicking opens ONLY the items belonging to that group with "Thử đồ" into the try-on basket.
 */
function UniqloGroupSignboard({
  position,
  rotationY = 0,
  groupId,
  label,
  subtitle,
  width = 1.32,
  height = 0.36,
  doubleSided = false
}: {
  position: [number, number, number];
  rotationY?: number;
  groupId: string;
  label: string;
  subtitle: string;
  width?: number;
  height?: number;
  doubleSided?: boolean;
}) {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    const store = useGameStore.getState();
    if (store.isMirrorMode || store.carBoardingState !== 'outside') return;
    store.openShopCatalog('clothing', { groupId, groupLabel: label });
  };

  const faces = doubleSided ? [1, -1] : [1];

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      name={`uniqlo-group-sign-${groupId}`}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (useGameStore.getState().carBoardingState !== 'outside') return;
        setHovered(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
      }}
      onClick={handleClick}
    >
      {/* Crisp UNIQLO Red Outer Frame */}
      <mesh castShadow>
        <boxGeometry args={[width + 0.05, height + 0.05, 0.044]} />
        <meshStandardMaterial
          color={hovered ? '#ff2a32' : '#ED1D24'}
          emissive="#ED1D24"
          emissiveIntensity={hovered ? 0.55 : 0.22}
          roughness={0.28}
        />
      </mesh>
      {/* Crisp Matte-White Sign Face Backing */}
      <mesh>
        <boxGeometry args={[width, height, 0.052]} />
        <meshStandardMaterial
          color={hovered ? '#fff7f7' : '#ffffff'}
          emissive="#ffffff"
          emissiveIntensity={hovered ? 0.28 : 0.14}
          roughness={0.26}
        />
      </mesh>
      {/* Subtle standee support rod if double-sided tabletop sign */}
      {doubleSided && height <= 0.35 && (
        <mesh position={[0, -0.34, 0]}>
          <cylinderGeometry args={[0.014, 0.018, 0.42, 10]} />
          <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.8} />
        </mesh>
      )}
      {faces.map((dir) => (
        <group
          key={dir}
          position={[0, 0, dir * 0.029]}
          rotation={[0, dir === -1 ? Math.PI : 0, 0]}
        >
          {/* Iconic Mini Red UNIQLO Accent Square on Left */}
          <mesh position={[-width * 0.5 + 0.11, 0, 0.001]}>
            <planeGeometry args={[0.14, 0.14]} />
            <meshBasicMaterial color="#ED1D24" />
          </mesh>
          <Text
            position={[-width * 0.5 + 0.11, 0, 0.003]}
            fontSize={0.048}
            fontWeight={800}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            UQ
          </Text>
          {/* Main Vietnamese Group Title (e.g., VÁY CÔNG SỞ) */}
          <Text
            position={[0.07, 0.052, 0.003]}
            fontSize={0.112}
            fontWeight={800}
            color="#16181e"
            anchorX="center"
            anchorY="middle"
            maxWidth={width - 0.26}
          >
            {label}
          </Text>
          {/* Subtitle + Tap Prompt */}
          <Text
            position={[0.07, -0.076, 0.003]}
            fontSize={0.056}
            fontWeight={600}
            color={hovered ? '#ED1D24' : '#555b66'}
            anchorX="center"
            anchorY="middle"
            maxWidth={width - 0.26}
          >
            {hovered ? '▶ CHẠM ĐỂ XEM & THỬ ĐỒ' : subtitle}
          </Text>
        </group>
      ))}
    </group>
  );
}
