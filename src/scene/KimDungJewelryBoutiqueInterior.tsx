import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import type { CatalogItem } from '../types/catalog';
import { InteractiveBoutiqueProductSpot } from './VascaraAndJewelryStores';
import { KnockableShopFixture } from './KnockableShopFixture';
import { BlenderVrmNpcModel } from './BlenderVrmNpcModel';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiRigRefs
} from './ChibiAvatar';
import { fetchDecodedImageWithRetry } from './safeTextureLoader';
import { LIVE_NPC_COLLIDERS, SHOP_SHIFT, type ShopZoneConfig } from './mallLayout';
import { getSharedPhotoTexture, PHOTO_ASSETS } from './mallTextures';
import { liveCarState } from './carState';
import { liveCombatBus } from './combatState';
import { soundManager } from '../audio/soundManager';
import { useGameStore } from '../store/useGameStore';
import { ShopSignboardBackPanel, ShopZoneInfoPlaque } from './ShopSignboardBackPanel';
import { getSharedPaddedDiskGeo } from './roundedCushionGeo';

/**
 * Creates a vertical hollow C-shaped circular ring extrusion (centered in XZ, standing from y=0 to y=height)
 * with an open rear passageway gap centered at North (-Z) so staff can stand inside comfortably & exit freely!
 */
function createHollowCRingGeometry(
  innerR: number,
  outerR: number,
  height: number,
  gapHalfAngle = 0.46,
  segments = 48
): THREE.ExtrudeGeometry {
  const startAngle = Math.PI / 2 + gapHalfAngle;
  const endAngle = Math.PI / 2 + Math.PI * 2 - gapHalfAngle;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, startAngle, endAngle, false);
  shape.absarc(0, 0, innerR, endAngle, startAngle, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: segments
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Real downloaded celebrity, fashion model & high-jewelry photographs saved in
 * `/public/assets/Tang1/jewelry_boutique/` (zero procedurally coded posters!).
 */
export const JEWELRY_REAL_PHOTOS = {
  songHyekyo1: '/assets/Tang1/jewelry_boutique/celeb_song_hyekyo_1.jpg',
  songHyekyo2: '/assets/Tang1/jewelry_boutique/celeb_song_hyekyo_2.jpg',
  fanBingbing1: '/assets/Tang1/jewelry_boutique/celeb_fan_bingbing_1.jpg',
  fanBingbing2: '/assets/Tang1/jewelry_boutique/celeb_fan_bingbing_2.jpg',
  aishwarya: '/assets/Tang1/jewelry_boutique/celeb_aishwarya_cannes.jpg',
  modelGlamour: '/assets/Tang1/jewelry_boutique/model_jewelry_glamour.jpg',
  diamondNecklace: '/assets/Tang1/jewelry_boutique/diamond_necklace_hero.jpg',
  diamondTopaz: '/assets/Tang1/jewelry_boutique/diamond_topaz_necklace.jpg',
  diamondOnBlue: '/assets/Tang1/jewelry_boutique/diamond_on_blue.jpg',
  emeraldBracelet: '/assets/Tang1/jewelry_boutique/emerald_diamond_bracelet.jpg',
  goldWeddingRings: '/assets/Tang1/jewelry_boutique/gold_wedding_rings.jpg',
  threeStoneRing: '/assets/Tang1/jewelry_boutique/diamond_three_stone_ring.jpg'
} as const;

// Module-level shared texture cache so real photos load asynchronously once without blocking Frame 0
const _realPhotoTexCache = new Map<string, THREE.Texture>();
const _realPhotoPending = new Map<string, Promise<THREE.Texture | null>>();

function loadCachedRealPhotoTexture(url: string): Promise<THREE.Texture | null> {
  const existing = _realPhotoTexCache.get(url);
  if (existing) return Promise.resolve(existing);
  const pending = _realPhotoPending.get(url);
  if (pending) return pending;

  const p = fetchDecodedImageWithRetry(url, 3)
    .then((decoded) => {
      const canvas = document.createElement('canvas');
      canvas.width = decoded.width || 1024;
      canvas.height = decoded.height || 1024;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(decoded as CanvasImageSource, 0, 0, canvas.width, canvas.height);
      }
      if ('close' in decoded && typeof decoded.close === 'function') {
        decoded.close();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      _realPhotoTexCache.set(url, tex);
      _realPhotoPending.delete(url);
      return tex;
    })
    .catch(() => {
      _realPhotoPending.delete(url);
      return null;
    });

  _realPhotoPending.set(url, p);
  return p;
}

function useRealPhotoTexture(url: string): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(() => _realPhotoTexCache.get(url) ?? null);
  useEffect(() => {
    let alive = true;
    const cached = _realPhotoTexCache.get(url);
    if (cached) {
      setTex(cached);
      return;
    }
    loadCachedRealPhotoTexture(url).then((loaded) => {
      if (alive && loaded) setTex(loaded);
    });
    return () => {
      alive = false;
    };
  }, [url]);
  return tex;
}

/** Procedural Calacatta cream-gold marble tile texture for floor & curved counters */
function createCalacattaGoldMarbleTexture(repX = 4, repY = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8f4ec';
  ctx.fillRect(0, 0, 512, 512);

  // Soft warm cloudy veins
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(196, 162, 92, 0.24)' : 'rgba(168, 158, 146, 0.20)';
    ctx.lineWidth = 1.4 + (i % 4) * 0.9;
    ctx.beginPath();
    let x = (i * 59) % 512;
    let y = 0;
    ctx.moveTo(x, y);
    for (let s = 1; s <= 12; s++) {
      x += Math.sin(i * 1.7 + s * 0.9) * 34;
      y = (s / 12) * 512;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Subtle tile grout lines
  ctx.strokeStyle = 'rgba(190, 178, 160, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);
  ctx.strokeRect(257, 1, 254, 254);
  ctx.strokeRect(1, 257, 254, 254);
  ctx.strokeRect(257, 257, 254, 254);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 4;
  return tex;
}

/** Procedural warm honey-oak wood plank texture for boutique inlay zone */
function createWarmOakParquetTexture(repX = 4, repY = 3): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const tones = ['#cfa473', '#d7ae7c', '#c79a68', '#dcb585', '#cc9f6e'];
  const plankH = 64;
  for (let r = 0; r < 8; r++) {
    ctx.fillStyle = tones[r % tones.length];
    ctx.fillRect(0, r * plankH, 512, plankH);
    ctx.strokeStyle = 'rgba(110, 72, 34, 0.16)';
    ctx.lineWidth = 1.2;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      const gy = r * plankH + 8 + g * 9;
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + Math.sin(r + g) * 4, 340, gy - Math.cos(r + g) * 4, 512, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(92, 60, 28, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, r * plankH);
    ctx.lineTo(512, r * plankH);
    ctx.stroke();
    const seamX = ((r * 173 + 90) % 420) + 40;
    ctx.beginPath();
    ctx.moveTo(seamX, r * plankH);
    ctx.lineTo(seamX, (r + 1) * plankH);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 4;
  return tex;
}

/** Procedural 3D geometric white diamond-quilted counter fascia texture (Reference Image 5!) */
function createQuiltedDiamondFasciaTexture(repX = 5, repY = 1.5): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5f2eb';
  ctx.fillRect(0, 0, 256, 256);
  const step = 32;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y);
      ctx.lineTo(x + step, y + step / 2);
      ctx.lineTo(x + step / 2, y + step / 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#e5dfd4';
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y + step / 2);
      ctx.lineTo(x + step, y + step / 2);
      ctx.lineTo(x + step / 2, y + step);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ede8de';
      ctx.beginPath();
      ctx.moveTo(x, y + step / 2);
      ctx.lineTo(x + step / 2, y + step / 2);
      ctx.lineTo(x + step / 2, y + step);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(180, 165, 140, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y);
      ctx.lineTo(x + step, y + step / 2);
      ctx.lineTo(x + step / 2, y + step);
      ctx.lineTo(x, y + step / 2);
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  return tex;
}

/** Vietnamese Red & Gold Electronic Gold Price Board texture ("BẢNG GIÁ VÀNG — KIM DUNG", Reference Image 2!) */
function createVietnameseGoldPriceBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 680);
  grad.addColorStop(0, '#6e0d12');
  grad.addColorStop(1, '#45070b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 680);

  ctx.strokeStyle = '#e6c05a';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 660);
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, 468, 636);

  ctx.fillStyle = '#ffdf7e';
  ctx.font = 'bold 34px serif';
  ctx.textAlign = 'center';
  ctx.fillText('KIM DUNG LUXURY', 256, 70);

  ctx.fillStyle = '#fff3cf';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('BẢNG GIÁ VÀNG HÔM NAY', 256, 110);

  ctx.fillStyle = '#d4a63a';
  ctx.fillRect(36, 132, 440, 40);
  ctx.fillStyle = '#2d0608';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LOẠI VÀNG', 48, 159);
  ctx.textAlign = 'right';
  ctx.fillText('MUA VÀO', 310, 159);
  ctx.fillText('BÁN RA', 462, 159);

  const rows: Array<[string, string, string]> = [
    ['VÀNG SJC', '84.800', '86.800'],
    ['NHẪN 9999', '84.500', '86.100'],
    ['VÀNG 24K', '84.100', '85.700'],
    ['VÀNG 18K', '62.800', '65.300'],
    ['VÀNG 14K', '48.600', '51.100'],
    ['VÀNG TRẮNG', '64.200', '66.900'],
    ['KIM CƯƠNG GIA', '98.500', '106.000']
  ];
  rows.forEach(([label, buy, sell], idx) => {
    const y = 212 + idx * 58;
    ctx.strokeStyle = 'rgba(230, 192, 90, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(36, y + 16);
    ctx.lineTo(476, y + 16);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe596';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(label, 48, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff9494';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(buy, 310, y);

    ctx.fillStyle = '#8affb8';
    ctx.fillText(sell, 462, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffdf7e';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('ĐẢM BẢO CHẤT LƯỢNG · BẢO HÀNH TRỌN ĐỜI', 256, 636);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Framed Real-Photo Campaign Lightbox Poster / Decal (uses downloaded real photos!) */
function RealPhotoJewelryFrame({
  url,
  position,
  rotation = [0, 0, 0],
  width,
  height,
  frameDepth = 0.06,
  frameColor = '#dfb85c',
  backlit = true
}: {
  url: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  width: number;
  height: number;
  frameDepth?: number;
  frameColor?: string;
  backlit?: boolean;
}) {
  const tex = useRealPhotoTexture(url);
  return (
    <group position={position} rotation={rotation}>
      {/* Brushed champagne-gold frame */}
      <mesh castShadow>
        <boxGeometry args={[width + 0.08, height + 0.08, frameDepth]} />
        <meshStandardMaterial color={frameColor} roughness={0.18} metalness={0.88} />
      </mesh>
      {/* Real photograph surface */}
      <mesh position={[0, 0, frameDepth * 0.5 + 0.004]}>
        <planeGeometry args={[width, height]} />
        {tex ? (
          <meshStandardMaterial
            map={tex}
            color="#ffffff"
            emissive={backlit ? '#ffffff' : '#000000'}
            emissiveMap={backlit ? tex : undefined}
            emissiveIntensity={backlit ? 0.24 : 0}
            roughness={0.28}
            metalness={0.04}
          />
        ) : (
          <meshStandardMaterial color="#f2eadc" roughness={0.4} />
        )}
      </mesh>
    </group>
  );
}

/** Flat Real-Photo Cabinet Decal inset cleanly onto showcase skirts (no Z-fighting) */
function RealPhotoCabinetDecal({
  url,
  position,
  rotation = [0, 0, 0],
  width,
  height
}: {
  url: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  width: number;
  height: number;
}) {
  const tex = useRealPhotoTexture(url);
  return (
    <group position={position} rotation={rotation}>
      <mesh>
        <boxGeometry args={[width + 0.04, height + 0.04, 0.012]} />
        <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.9} />
      </mesh>
      <mesh position={[0, 0, 0.009]}>
        <planeGeometry args={[width, height]} />
        {tex ? (
          <meshStandardMaterial
            map={tex}
            color="#ffffff"
            emissive="#ffffff"
            emissiveMap={tex}
            emissiveIntensity={0.16}
            roughness={0.24}
          />
        ) : (
          <meshStandardMaterial color="#eee6d8" roughness={0.4} />
        )}
      </mesh>
    </group>
  );
}

/** Sculpted 3D Brushed-Gold Geometric Diamond Wall/Counter Logo Emblem (Reference Images 5 & 8!) */
function GoldGeometricDiamondLogo({
  position,
  rotation = [0, 0, 0],
  scale = 1,
  emissiveGlow = true
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  emissiveGlow?: boolean;
}) {
  const bars = useMemo<Array<{ pos: [number, number, number]; rotZ: number; len: number }>>(
    () => [
      // Top crown horizontal edge
      { pos: [0, 0.34, 0], rotZ: 0, len: 0.56 },
      // Middle girdle horizontal edge
      { pos: [0, 0.14, 0], rotZ: 0, len: 0.92 },
      // Upper left & right slanted crown facets
      { pos: [-0.37, 0.24, 0], rotZ: 0.84, len: 0.28 },
      { pos: [0.37, 0.24, 0], rotZ: -0.84, len: 0.28 },
      // Outer left & right pavilion facets meeting at bottom culet
      { pos: [-0.23, -0.17, 0], rotZ: -0.93, len: 0.77 },
      { pos: [0.23, -0.17, 0], rotZ: 0.93, len: 0.77 },
      // Inner diamond facet ribs
      { pos: [-0.14, 0.24, 0], rotZ: -0.62, len: 0.24 },
      { pos: [0.14, 0.24, 0], rotZ: 0.62, len: 0.24 },
      { pos: [-0.10, -0.17, 0], rotZ: -1.25, len: 0.64 },
      { pos: [0.10, -0.17, 0], rotZ: 1.25, len: 0.64 }
    ],
    []
  );

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {bars.map((b, i) => (
        <mesh key={i} position={b.pos} rotation={[0, 0, b.rotZ]} castShadow>
          <boxGeometry args={[b.len, 0.028, 0.038]} />
          <meshStandardMaterial
            color="#f0ca68"
            roughness={0.14}
            metalness={0.94}
            emissive={emissiveGlow ? '#c9982e' : '#000000'}
            emissiveIntensity={emissiveGlow ? 0.35 : 0}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Detailed 3D Velvet Necklace Bust with Gold/Diamond/Pearl Necklace (Composite 5-part model) */
function JewelryNecklaceBust({
  position,
  rotationY = 0,
  velvetColor = '#1e2028',
  metalColor = '#f5ce68',
  gemColor = '#e0f7ff',
  scale = 1
}: {
  position: [number, number, number];
  rotationY?: number;
  velvetColor?: string;
  metalColor?: string;
  gemColor?: string;
  scale?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Weighted brass pedestal base */}
      <mesh position={[0, 0.012, 0]} castShadow>
        <cylinderGeometry args={[0.048, 0.056, 0.024, 16]} />
        <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.9} />
      </mesh>
      {/* Brass stem */}
      <mesh position={[0, 0.055, 0]}>
        <cylinderGeometry args={[0.011, 0.013, 0.075, 10]} />
        <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.9} />
      </mesh>
      {/* Sculpted velvet chest silhouette tilted backward */}
      <group position={[0, 0.16, 0]} rotation={[-0.28, 0, 0]}>
        <mesh scale={[1, 1, 0.56]} castShadow>
          <cylinderGeometry args={[0.052, 0.088, 0.16, 16]} />
          <meshStandardMaterial color={velvetColor} roughness={0.86} metalness={0.04} />
        </mesh>
        {/* Bust neck column */}
        <mesh position={[0, 0.095, -0.005]} scale={[1, 1, 0.8]}>
          <cylinderGeometry args={[0.024, 0.036, 0.06, 14]} />
          <meshStandardMaterial color={velvetColor} roughness={0.86} metalness={0.04} />
        </mesh>
        {/* 3D Necklace chain arc */}
        <mesh position={[0, 0.045, 0.035]} rotation={[0.42, 0, 0]}>
          <torusGeometry args={[0.050, 0.0045, 8, 22, Math.PI * 1.15]} />
          <meshStandardMaterial color={metalColor} roughness={0.12} metalness={0.96} />
        </mesh>
        {/* Sparkling faceted diamond/gemstone drop pendant */}
        <mesh position={[0, -0.004, 0.058]} rotation={[0, Math.PI / 4, 0]}>
          <octahedronGeometry args={[0.014, 0]} />
          <meshStandardMaterial
            color={gemColor}
            emissive={gemColor}
            emissiveIntensity={0.65}
            roughness={0.05}
            metalness={0.35}
          />
        </mesh>
      </group>
    </group>
  );
}

/** Detailed Velvet Ring & Bracelet Display Tray stocked with 3D Gold & Solitaire Diamond Rings */
function JewelryRingTray({
  position,
  rotationY = 0,
  width = 0.54,
  depth = 0.38,
  trayColor = '#faf6ee',
  goldMode = 'mixed'
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  depth?: number;
  trayColor?: string;
  goldMode?: 'gold' | 'diamond' | 'mixed';
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Gold-trimmed outer tray frame */}
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.028, depth]} />
        <meshStandardMaterial color="#dfb85c" roughness={0.22} metalness={0.86} />
      </mesh>
      {/* Velvet cushion interior */}
      <mesh position={[0, 0.024, 0]} receiveShadow>
        <boxGeometry args={[width - 0.03, 0.014, depth - 0.03]} />
        <meshStandardMaterial color={trayColor} roughness={0.82} />
      </mesh>
      {/* 3 × 5 grid of 3D rings with solitaire diamond crowns */}
      {[-0.10, 0, 0.10].map((rz, ri) =>
        [-0.18, -0.09, 0, 0.09, 0.18].map((rx, ci) => {
          const isPlatinum = goldMode === 'diamond' || (goldMode === 'mixed' && (ri + ci) % 2 === 1);
          return (
            <group key={`${ri}-${ci}`} position={[rx, 0.044, rz]}>
              <mesh rotation={[0.25, 0, 0]}>
                <torusGeometry args={[0.014, 0.0036, 7, 14]} />
                <meshStandardMaterial
                  color={isPlatinum ? '#edf3fa' : '#f4c855'}
                  roughness={0.12}
                  metalness={0.96}
                />
              </mesh>
              <mesh position={[0, 0.015, 0.003]}>
                <octahedronGeometry args={[0.0065, 0]} />
                <meshStandardMaterial
                  color="#ffffff"
                  emissive={isPlatinum ? '#bae6fd' : '#fff3c4'}
                  emissiveIntensity={0.85}
                  roughness={0.04}
                  metalness={0.3}
                />
              </mesh>
            </group>
          );
        })
      )}
    </group>
  );
}

/** Open Velvet Ring Gift Box + Tabletop Brass Try-On Mirror */
function TabletopVanityMirror({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.012, 0]} castShadow>
        <cylinderGeometry args={[0.068, 0.078, 0.022, 16]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.16} metalness={0.92} />
      </mesh>
      <mesh position={[0, 0.11, 0]}>
        <cylinderGeometry args={[0.011, 0.013, 0.18, 10]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.16} metalness={0.92} />
      </mesh>
      <group position={[0, 0.25, 0]} rotation={[-0.22, 0, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.135, 0.135, 0.018, 24]} />
          <meshStandardMaterial color="#e2bc62" roughness={0.16} metalness={0.94} />
        </mesh>
        <mesh position={[0, 0.011, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.118, 24]} />
          <meshStandardMaterial color="#edf5ff" roughness={0.04} metalness={0.96} />
        </mesh>
      </group>
    </group>
  );
}

/** Sparkling Crystal Starburst Multi-Sphere Chandelier (Reference Image 3!) */
function CrystalStarburstChandelier({ position }: { position: [number, number, number] }) {
  const orbOffsets: Array<[number, number, number, number]> = [
    [0, -0.34, 0, 0.28],
    [-0.46, -0.14, 0.24, 0.19],
    [0.44, -0.18, -0.22, 0.20],
    [0.12, -0.06, 0.42, 0.17]
  ];
  return (
    <group position={position}>
      {/* Perforated recessed circular backlit medallion */}
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[1.38, 1.38, 0.06, 28]} />
        <meshStandardMaterial color="#dfb85c" roughness={0.22} metalness={0.86} />
      </mesh>
      <mesh position={[0, 0.39, 0]}>
        <cylinderGeometry args={[1.26, 1.26, 0.04, 28]} />
        <meshStandardMaterial color="#fff9eb" emissive="#ffeaad" emissiveIntensity={1.25} />
      </mesh>
      {orbOffsets.map(([ox, oy, oz, rad], idx) => (
        <group key={idx}>
          <mesh position={[ox, (0.39 + oy) * 0.5, oz]}>
            <cylinderGeometry args={[0.008, 0.008, Math.abs(0.39 - oy), 6]} />
            <meshStandardMaterial color="#e5c165" roughness={0.2} metalness={0.9} />
          </mesh>
          <mesh position={[ox, oy, oz]}>
            <icosahedronGeometry args={[rad, 1]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#fff3cc"
              emissiveIntensity={1.65}
              roughness={0.08}
              metalness={0.35}
              wireframe={idx === 0}
            />
          </mesh>
          <mesh position={[ox, oy, oz]}>
            <icosahedronGeometry args={[rad * 0.68, 0]} />
            <meshStandardMaterial
              color="#fffdf5"
              emissive="#ffe7a6"
              emissiveIntensity={2.1}
              roughness={0.06}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Modern Branched Brass & Frosted Glass Globe Chandelier (Reference Image 5!) */
function BranchedGoldGlobeChandelier({ position }: { position: [number, number, number] }) {
  const arms = useMemo(
    () =>
      [0, 1, 2, 3, 4, 5].map((i) => {
        const ang = (i / 6) * Math.PI * 2;
        return {
          ang,
          gx: Math.cos(ang) * 0.68,
          gz: Math.sin(ang) * 0.68,
          gy: -0.26 + (i % 2 === 0 ? 0.08 : -0.07)
        };
      }),
    []
  );

  return (
    <group position={position}>
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.05, 16]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.92} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.016, 0.016, 0.56, 8]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.92} />
      </mesh>
      <mesh position={[0, -0.20, 0]}>
        <sphereGeometry args={[0.055, 12, 10]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.92} />
      </mesh>
      {arms.map((a, i) => (
        <group key={i}>
          <mesh position={[a.gx * 0.5, -0.20 + (a.gy + 0.20) * 0.5, a.gz * 0.5]} rotation={[0, -a.ang, Math.PI / 2]}>
            <cylinderGeometry args={[0.008, 0.008, 0.68, 6]} />
            <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.92} />
          </mesh>
          <mesh position={[a.gx, a.gy, a.gz]}>
            <sphereGeometry args={[0.11, 14, 12]} />
            <meshStandardMaterial
              color="#fffdf8"
              emissive="#ffedc2"
              emissiveIntensity={1.9}
              roughness={0.15}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Boutique Floral Arrangement Urn (Ivory Roses & Gold Pedestal, Reference Image 2 & 6!) */
function GoldFloralUrn({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.14, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.09, 0.28, 16]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.9} />
      </mesh>
      <mesh position={[0, 0.30, 0]}>
        <sphereGeometry args={[0.18, 14, 12]} />
        <meshStandardMaterial color="#3c6e47" roughness={0.78} />
      </mesh>
      {[
        [0, 0.42, 0],
        [-0.10, 0.36, 0.08],
        [0.10, 0.37, 0.07],
        [-0.08, 0.38, -0.09],
        [0.09, 0.35, -0.08],
        [0.02, 0.34, 0.13]
      ].map(([rx, ry, rz], ri) => (
        <mesh key={ri} position={[rx, ry, rz]}>
          <dodecahedronGeometry args={[0.055, 0]} />
          <meshStandardMaterial color={ri % 2 === 0 ? '#fff6e8' : '#f7d6dc'} roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

/** Chic Cream/Grey Velvet & Gold-Leg VIP Salon Consultation Chair (Reference Image 5!) */
function VipJewelryChair({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[
        [-0.22, 0.21, -0.20],
        [0.22, 0.21, -0.20],
        [-0.22, 0.21, 0.20],
        [0.22, 0.21, 0.20]
      ].map(([lx, ly, lz], i) => (
        <mesh key={i} position={[lx, ly, lz]} castShadow>
          <cylinderGeometry args={[0.014, 0.010, 0.42, 8]} />
          <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.92} />
        </mesh>
      ))}
      <mesh
        position={[0, 0.44, 0]}
        geometry={getSharedPaddedDiskGeo(0.275, 0.09, 0.025, 22)}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#f5efe6" roughness={0.44} metalness={0.03} />
      </mesh>
      <mesh position={[0, 0.67, -0.16]} castShadow>
        <cylinderGeometry args={[0.28, 0.28, 0.38, 20, 1, true, Math.PI * 0.68, Math.PI * 0.64]} />
        <meshStandardMaterial color="#6b6764" roughness={0.52} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.67, -0.145]} castShadow>
        <cylinderGeometry args={[0.262, 0.262, 0.34, 20, 1, true, Math.PI * 0.70, Math.PI * 0.60]} />
        <meshStandardMaterial color="#efe6da" roughness={0.44} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.48, -0.16]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.28, 0.011, 8, 18, Math.PI * 0.64]} />
        <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.92} />
      </mesh>
      <mesh position={[0, 0.86, -0.16]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.28, 0.012, 8, 18, Math.PI * 0.64]} />
        <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.92} />
      </mesh>
    </group>
  );
}

/** Reusable Boutique NPC Actor (Sales Consultant in Red Áo Dài + Yellow Silk Pants OR Jewelry Customer) */
interface JewelryBoutiqueNpcSpec {
  id: string;
  role: 'staff' | 'customer';
  gender: 'female' | 'male';
  position: [number, number, number];
  rotationY: number;
  seed: number;
  pose?: 'standing' | 'seated';
  hairStyle?: string;
  topColor?: string;
  bottomColor?: string;
  outfitKind?: 'skirt_blouse' | 'wrap_dress' | 'male_casual_shirt' | 'wide_trousers';
  propKind?: 'none' | 'bag';
}

function JewelryBoutiqueNpcActor({ spec }: { spec: JewelryBoutiqueNpcSpec }) {
  const groupRef = useRef<THREE.Group>(null);
  const rigRefs = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    leftArm: null,
    leftForearm: null,
    rightArm: null,
    rightForearm: null,
    leftLeg: null,
    leftCalf: null,
    rightLeg: null,
    rightCalf: null,
    faceMat: null
  });

  const palette = useMemo(
    () =>
      resolveChibiPalette(
        spec.role === 'staff'
          ? {
              seed: spec.seed,
              role: 'staff',
              gender: 'female',
              shopId: 'sports',
              hairStyle: spec.hairStyle ?? 'low_bun'
            }
          : {
              seed: spec.seed,
              role: 'customer',
              gender: spec.gender,
              hairStyle: spec.hairStyle,
              outfitKindOverride: spec.outfitKind,
              topColorOverride: spec.topColor,
              bottomColorOverride: spec.bottomColor,
              propKind: spec.propKind ?? 'none'
            }
      ),
    [spec]
  );

  const exprTextures = useChibiExpressionTextures(palette);

  const stateRef = useRef({
    x: spec.position[0],
    z: spec.position[2],
    rotY: spec.rotationY,
    panicUntil: -1,
    hitSeqSeen: 0,
    lastScreamAt: -10
  });

  useEffect(() => {
    LIVE_NPC_COLLIDERS.set(spec.id, {
      x: spec.position[0] + SHOP_SHIFT.eastColDx,
      z: spec.position[2],
      radius: 0.34,
      isStaff: spec.role === 'staff'
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete(spec.id);
    };
  }, [spec.id, spec.position, spec.role]);

  useFrame((state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const st = stateRef.current;
    const worldX = st.x + SHOP_SHIFT.eastColDx;

    // React to nearby moving car or combat shockwave
    if (Math.abs(liveCarState.speed) > 0.6) {
      const dx = worldX - liveCarState.x;
      const dz = st.z - liveCarState.z;
      if (dx * dx + dz * dz < 16) {
        st.panicUntil = Math.max(st.panicUntil, t + 3.5);
        if (t - st.lastScreamAt > 4.0) {
          st.lastScreamAt = t;
          soundManager.playNpcBumpReaction(spec.gender === 'male', spec.seed);
        }
      }
    }
    if (liveCombatBus.attackSeq !== st.hitSeqSeen && liveCombatBus.attackSeq > 0) {
      st.hitSeqSeen = liveCombatBus.attackSeq;
      const dx = worldX - liveCombatBus.targetX;
      const dz = st.z - liveCombatBus.targetZ;
      if (dx * dx + dz * dz < 9.0) {
        st.panicUntil = Math.max(st.panicUntil, t + 2.8);
      }
    }

    const isPanicking = t < st.panicUntil;
    const rig = rigRefs.current;
    const phase = spec.seed * 0.13 + t * 1.45;

    if (rig.torso) {
      rig.torso.rotation.x = isPanicking ? -0.14 : Math.sin(phase) * 0.025;
      rig.torso.rotation.y = Math.sin(phase * 0.55) * 0.06;
    }
    if (rig.head) {
      rig.head.rotation.y = isPanicking ? Math.sin(t * 9) * 0.35 : Math.sin(phase * 0.72) * 0.22;
      rig.head.rotation.x = spec.pose === 'seated' ? 0.14 : Math.sin(phase * 0.5) * 0.05;
    }
    if (rig.rightArm && rig.rightForearm) {
      if (isPanicking) {
        rig.rightArm.rotation.x = -1.6;
        rig.rightForearm.rotation.x = -0.8;
      } else if (spec.pose === 'seated') {
        const driftR = Math.sin(t * 0.41 + spec.seed) * 0.045 + Math.cos(t * 0.24 + 1.3) * 0.028;
        rig.rightArm.rotation.x = -0.58 + driftR;
        rig.rightForearm.rotation.x = -1.04 + driftR * 0.6;
      } else if (spec.role === 'staff') {
        // Gracious Vietnamese boutique greeting & jewelry presentation posture
        rig.rightArm.rotation.x = -0.42 + Math.sin(phase * 0.8) * 0.12;
        rig.rightForearm.rotation.x = -0.58;
      } else {
        rig.rightArm.rotation.x = -0.28 + Math.sin(phase * 0.65) * 0.10;
        rig.rightForearm.rotation.x = -0.45;
      }
    }
    if (rig.leftArm && rig.leftForearm) {
      if (isPanicking) {
        rig.leftArm.rotation.x = -1.5;
        rig.leftForearm.rotation.x = -0.7;
      } else if (spec.pose === 'seated') {
        const driftL = Math.cos(t * 0.37 + spec.seed) * 0.045 + Math.sin(t * 0.22 + 2.5) * 0.028;
        rig.leftArm.rotation.x = -0.56 + driftL;
        rig.leftForearm.rotation.x = -1.02 + driftL * 0.6;
      } else if (spec.role === 'staff') {
        rig.leftArm.rotation.x = -0.34;
        rig.leftForearm.rotation.x = -0.52;
      } else {
        rig.leftArm.rotation.x = -0.12 + Math.cos(phase * 0.5) * 0.05;
        rig.leftForearm.rotation.x = -0.24;
      }
    }

    if (rig.faceMat) {
      const wantExpr = isPanicking ? 'surprised' : spec.role === 'staff' ? 'smile' : 'neutral';
      const wantTex = exprTextures[wantExpr];
      if (wantTex && rig.faceMat.map !== wantTex) {
        rig.faceMat.map = wantTex;
        rig.faceMat.needsUpdate = true;
      }
    }

    grp.position.set(st.x, spec.position[1], st.z);
    grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, st.rotY, Math.min(1, dt * 8));
  });

  const vrmNpcNum = 11 + (Math.abs(spec.seed) % 10);
  const vrmUrl = `/models/npcs/npc${vrmNpcNum}.glb`;
  const vrmMode = spec.pose === 'seated' ? 'seated_bench' : spec.role === 'staff' ? 'cashier' : 'standing';

  return (
    <group
      ref={groupRef}
      name={spec.role === 'staff' ? `shop-staff-${spec.id}` : `mall-shopper-${spec.id}`}
      position={spec.position}
      rotation={[0, spec.rotationY, 0]}
    >
      <BlenderVrmNpcModel
        url={vrmUrl}
        mode={vrmMode}
        seed={spec.seed}
        seatHeight={0.485}
        heldProp={spec.role === 'staff' ? 'box' : 'phone'}
      />
    </group>
  );
}

/**
 * Ô 8 — KIM DUNG TRANG SỨC & ĐÁ QUÝ (World-space 1:1 metric Luxury Diamond, Gold & Silver Boutique)
 * Exact Footprint: X ∈ [+31.5, +46.5] (15.0m wide), Z ∈ [-28.0, -13.0] (15.0m deep), center [39.0, 0, -20.5].
 * Synthesizes all 8 user reference photographs + 12 real downloaded celebrity & high-jewelry photographs +
 * sales consultants wearing traditional Vietnamese Red Silk Áo Dài & Golden-Yellow Silk Trousers.
 */
export function KimDungJewelryBoutiqueInterior({
  shop,
  shopItems,
  selectedItemId,
  onSelectProduct
}: {
  shop: ShopZoneConfig;
  shopItems: CatalogItem[];
  selectedItemId: string | null;
  onSelectProduct: (item: CatalogItem) => void;
}) {
  const marbleFloorTex = useMemo(() => createCalacattaGoldMarbleTexture(6, 6), []);
  const marbleCounterTex = useMemo(() => createCalacattaGoldMarbleTexture(3, 1), []);
  const oakInlayTex = useMemo(() => createWarmOakParquetTexture(4, 3), []);
  const quiltedFasciaTex = useMemo(() => createQuiltedDiamondFasciaTexture(5, 1.4), []);
  const goldBoardTex = useMemo(() => createVietnameseGoldPriceBoardTexture(), []);

  const hollowRingGeos = useMemo(() => {
    const gapHalf = 0.46; // ~1.05m wide open rear exit passage facing North (-Z)!
    return {
      plinth: createHollowCRingGeometry(1.04, 1.67, 0.14, gapHalf, 48),
      body: createHollowCRingGeometry(1.06, 1.63, 0.68, gapHalf, 48),
      deck: createHollowCRingGeometry(1.02, 1.69, 0.056, gapHalf, 48),
      glass: createHollowCRingGeometry(1.08, 1.64, 0.29, gapHalf, 48),
      rail: createHollowCRingGeometry(1.59, 1.65, 0.028, gapHalf, 48),
      blueThetaStart: Math.PI + gapHalf,
      blueThetaLen: Math.PI * 2 - gapHalf * 2
    };
  }, []);

  useEffect(() => {
    return () => {
      marbleFloorTex.dispose();
      marbleCounterTex.dispose();
      oakInlayTex.dispose();
      quiltedFasciaTex.dispose();
      goldBoardTex.dispose();
      hollowRingGeos.plinth.dispose();
      hollowRingGeos.body.dispose();
      hollowRingGeos.deck.dispose();
      hollowRingGeos.glass.dispose();
      hollowRingGeos.rail.dispose();
    };
  }, [marbleFloorTex, marbleCounterTex, oakInlayTex, quiltedFasciaTex, goldBoardTex, hollowRingGeos]);

  // Interactive clickable catalog spots directly atop our showcases (exact world coordinates!)
  const interactiveSpots = useMemo<Array<[number, number, number, number]>>(
    () => [
      [37.2, 1.16, -24.75, 0],
      [40.8, 1.16, -24.75, 0],
      [39.0, 1.16, -18.15, 0],
      [39.0, 1.16, -21.05, Math.PI],
      [34.1, 1.16, -17.6, Math.PI / 2],
      [43.8, 1.16, -19.6, -Math.PI / 2]
    ],
    []
  );

  // Additional Kim Dung Jewelry Sales Consultants in Red Áo Dài + Yellow Silk Pants + Boutique Customers
  const boutiqueNpcs = useMemo<JewelryBoutiqueNpcSpec[]>(
    () => [
      // 3 Sales Consultants wearing traditional Vietnamese Red Áo Dài + Golden-Yellow Silk Trousers
      // (Note: the 4th primary interactive cashier consultant is rendered by ShopStaffNpc behind [39.0, 0, -25.8]!)
      {
        id: 'jewelry_staff_aodai_east',
        role: 'staff',
        gender: 'female',
        position: [41.9, 0, -25.85],
        rotationY: 0,
        seed: 7811,
        hairStyle: 'low_bun'
      },
      {
        id: 'jewelry_staff_aodai_island',
        role: 'staff',
        gender: 'female',
        position: [39.0, 0, -19.6],
        rotationY: 0.15,
        seed: 7822,
        hairStyle: 'ponytail_neat'
      },
      {
        id: 'jewelry_staff_aodai_west',
        role: 'staff',
        gender: 'female',
        position: [35.4, 0, -17.6],
        rotationY: -Math.PI * 0.45,
        seed: 7833,
        hairStyle: 'half_up'
      },
      // 5 Diverse Boutique Customers admiring diamonds, gold rings & necklaces
      {
        id: 'jewelry_cust_couple_lady',
        role: 'customer',
        gender: 'female',
        position: [37.4, 0, -23.55],
        rotationY: Math.PI,
        seed: 7901,
        hairStyle: 'long_straight',
        outfitKind: 'wrap_dress',
        topColor: '#f4e6d8',
        bottomColor: '#f4e6d8',
        propKind: 'bag'
      },
      {
        id: 'jewelry_cust_couple_man',
        role: 'customer',
        gender: 'male',
        position: [38.2, 0, -23.62],
        rotationY: Math.PI - 0.18,
        seed: 7902,
        outfitKind: 'male_casual_shirt',
        topColor: '#233044',
        bottomColor: '#1d2028'
      },
      {
        id: 'jewelry_cust_island_lady',
        role: 'customer',
        gender: 'female',
        position: [40.95, 0, -18.55],
        rotationY: -Math.PI * 0.68,
        seed: 7903,
        hairStyle: 'side_lob',
        outfitKind: 'skirt_blouse',
        topColor: '#ffffff',
        bottomColor: '#242732',
        propKind: 'bag'
      },
      {
        id: 'jewelry_cust_west_man',
        role: 'customer',
        gender: 'male',
        position: [32.95, 0, -20.55],
        rotationY: Math.PI * 0.48,
        seed: 7904,
        outfitKind: 'male_casual_shirt',
        topColor: '#e8e2d8',
        bottomColor: '#2c313d'
      },
      {
        id: 'jewelry_cust_vip_seated',
        role: 'customer',
        gender: 'female',
        position: [42.65, 0, -16.15],
        rotationY: Math.PI * 0.5,
        seed: 7905,
        pose: 'seated',
        hairStyle: 'shoulder_layered',
        outfitKind: 'wide_trousers',
        topColor: '#e6c6b8',
        bottomColor: '#faf6ef'
      }
    ],
    []
  );

  // Track spotlight positions along overhead gold pavilion gantry beams (Images 1 & 4)
  const gantryTrackSpots = useMemo<Array<[number, number, number, number]>>(
    () => [
      // South beam spotlights (X = 33..45, Z = -13.35)
      ...[33.2, 35.1, 37.0, 39.0, 41.0, 42.9, 44.8].map((x): [number, number, number, number] => [x, 3.84, -13.35, 0]),
      // West beam spotlights (X = 31.85, Z = -15..-26)
      ...[-15.2, -17.4, -19.6, -21.8, -24.0, -26.2].map((z): [number, number, number, number] => [31.85, 3.84, z, Math.PI / 2]),
      // East beam spotlights (X = 46.15, Z = -15..-26)
      ...[-15.2, -17.4, -19.6, -21.8, -24.0, -26.2].map((z): [number, number, number, number] => [46.15, 3.84, z, -Math.PI / 2]),
      // North arch spotlights (X = 34.5..43.5, Z = -26.85)
      ...[34.8, 36.2, 37.6, 39.0, 40.4, 41.8, 43.2].map((x): [number, number, number, number] => [x, 3.86, -26.85, Math.PI])
    ],
    []
  );

  return (
    <group name="kimDungJewelryBoutiqueDetailed">
      {/* Consolidated warm luxury boutique key light */}
      <pointLight position={[39.0, 3.5, -19.2]} color="#fff3d6" intensity={3.8} distance={22} decay={2} />

      {/* ======================== 1. LUXURY FLOOR (CALACATTA GOLD MARBLE + WARM OAK INLAY + BRASS TRIM) ======================== */}
      <mesh position={[39.0, 0.010, -20.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[15.0, 15.0]} />
        <meshStandardMaterial map={marbleFloorTex} color="#ffffff" roughness={0.18} metalness={0.08} />
      </mesh>
      {/* Warm Honey-Oak Gallery Zone Floor Inlay (Images 4 & 5!) */}
      <mesh position={[39.0, 0.015, -19.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10.6, 8.8]} />
        <meshStandardMaterial map={oakInlayTex} color="#ffffff" roughness={0.32} metalness={0.05} />
      </mesh>
      {/* Gleaming Champagne-Gold Brass Floor Trim Borders framing the Oak Inlay */}
      {[
        [39.0, 0.018, -23.94, 10.84, 0.14],
        [39.0, 0.018, -15.06, 10.84, 0.14],
        [33.63, 0.018, -19.5, 0.14, 8.96],
        [44.37, 0.018, -19.5, 0.14, 8.96]
      ].map(([bx, by, bz, bw, bd], i) => (
        <mesh key={`flr-trim-${i}`} position={[bx, by, bz]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[bw, bd]} />
          <meshStandardMaterial color="#dfb85c" roughness={0.16} metalness={0.9} />
        </mesh>
      ))}

      {/* ======================== 2. ARCHITECTURAL PAVILION CEILING GANTRY, GOLD ARCH & CHANDELIERS ======================== */}
      <group name="kimDungCeilingGantryAndLights">
        {/* Brushed Champagne-Gold Open-Pavilion Overhead Perimeter Beams (Images 1 & 4!) */}
        <mesh position={[39.0, 4.08, -13.18]} castShadow>
          <boxGeometry args={[14.9, 0.28, 0.30]} />
          <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.88} />
        </mesh>
        <mesh position={[31.68, 4.08, -20.5]} castShadow>
          <boxGeometry args={[0.30, 0.28, 14.9]} />
          <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.88} />
        </mesh>
        <mesh position={[46.32, 4.08, -20.5]} castShadow>
          <boxGeometry args={[0.30, 0.28, 14.9]} />
          <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.88} />
        </mesh>
        {/* Corner pavilion columns removed so South, West & East edges stay completely open and unobstructed! */}

        {/* Curved Champagne-Gold & White LED Arch Bulkhead over the North Feature Wall (Image 8!) */}
        <mesh position={[39.0, 4.05, -26.82]}>
          <boxGeometry args={[10.4, 0.22, 1.85]} />
          <meshStandardMaterial color="#faf7f0" roughness={0.34} />
        </mesh>
        <mesh position={[39.0, 3.93, -25.92]}>
          <boxGeometry args={[10.2, 0.05, 0.08]} />
          <meshStandardMaterial color="#fff3cc" emissive="#ffd97d" emissiveIntensity={2.0} toneMapped={false} />
        </mesh>
        {/* Two Curved Gold Arch Framing Pillars on North Feature Wall (Image 8!) */}
        {([33.75, 44.25] as const).map((px, pi) => (
          <mesh key={`arch-rib-${pi}`} position={[px, 2.0, -27.25]}>
            <boxGeometry args={[0.14, 4.0, 0.85]} />
            <meshStandardMaterial color="#e2bc62" roughness={0.16} metalness={0.92} />
          </mesh>
        ))}

        {/* Rows of Crisp White/Gold Track Spotlights along Overhead Beams (Images 1, 4, 8!) */}
        {gantryTrackSpots.map(([sx, sy, sz, ry], si) => (
          <group key={`spot-${si}`} position={[sx, sy, sz]} rotation={[0, ry, 0]}>
            <mesh position={[0, 0.06, 0]}>
              <cylinderGeometry args={[0.025, 0.025, 0.10, 8]} />
              <meshStandardMaterial color="#d8dde4" roughness={0.3} metalness={0.5} />
            </mesh>
            <mesh position={[0, -0.02, 0.04]} rotation={[0.45, 0, 0]}>
              <cylinderGeometry args={[0.046, 0.056, 0.15, 10]} />
              <meshStandardMaterial color="#f5f5f3" roughness={0.28} metalness={0.25} />
            </mesh>
            <mesh position={[0, -0.08, 0.075]} rotation={[0.45, 0, 0]}>
              <circleGeometry args={[0.045, 10]} />
              <meshStandardMaterial color="#fffaf0" emissive="#ffe5a3" emissiveIntensity={2.4} toneMapped={false} />
            </mesh>
          </group>
        ))}

        {/* Two Grand Luxury Chandeliers: Crystal Starburst (North Court) + Branched Brass Globe (South Court) */}
        <CrystalStarburstChandelier position={[39.0, 3.72, -21.8]} />
        <BranchedGoldGlobeChandelier position={[39.0, 3.78, -16.4]} />

        {/* Overhead Storefront Marquee Signboards (South Main Entry & West Concourse Entry) — Front + Blended Illustrated Back */}
        <group position={[39.0, 4.46, -13.15]}>
          <mesh castShadow>
            <boxGeometry args={[7.4, 0.78, 0.14]} />
            <meshStandardMaterial color="#e0b95e" roughness={0.16} metalness={0.92} />
          </mesh>
          <mesh position={[0, 0, 0.074]}>
            <planeGeometry args={[7.16, 0.62]} />
            <meshStandardMaterial color="#ffffff" emissive="#fff8e8" emissiveIntensity={0.38} roughness={0.24} />
          </mesh>
          <GoldGeometricDiamondLogo position={[-2.75, 0.02, 0.095]} scale={0.44} />
          <Text position={[0.32, 0.11, 0.09]} fontSize={0.30} fontWeight={700} color="#9e721b" anchorX="center" anchorY="middle">
            KIM DUNG · TRANG SỨC & ĐÁ QUÝ
          </Text>
          <Text position={[0.32, -0.17, 0.09]} fontSize={0.125} fontWeight={600} color="#5e4b2c" anchorX="center" anchorY="middle">
            KIM CƯƠNG GIA · VÀNG BẠC 9999 · TRANG SỨC CAO CẤP · Ô 8
          </Text>
          <ShopSignboardBackPanel
            photoUrl={PHOTO_ASSETS.jewelryDiamond}
            shopName="KIM DUNG · TRANG SỨC & ĐÁ QUÝ"
            subtitle="KIM CƯƠNG GIA · VÀNG BẠC 9999"
            width={7.16}
            height={0.62}
            position={[0, 0, -0.074]}
            accentColor="#f5d07a"
            tintColor="#1c1510"
          />
        </group>

        <group position={[31.65, 4.46, -20.5]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh castShadow>
            <boxGeometry args={[6.2, 0.72, 0.14]} />
            <meshStandardMaterial color="#e0b95e" roughness={0.16} metalness={0.92} />
          </mesh>
          <mesh position={[0, 0, 0.074]}>
            <planeGeometry args={[5.98, 0.56]} />
            <meshStandardMaterial color="#ffffff" emissive="#fff8e8" emissiveIntensity={0.35} roughness={0.24} />
          </mesh>
          <Text position={[0, 0.09, 0.09]} fontSize={0.28} fontWeight={700} color="#9e721b" anchorX="center" anchorY="middle">
            KIM DUNG LUXURY
          </Text>
          <Text position={[0, -0.16, 0.09]} fontSize={0.12} fontWeight={600} color="#5e4b2c" anchorX="center" anchorY="middle">
            KIM CƯƠNG · VÀNG BẠC · ĐÁ QUÝ
          </Text>
          <ShopSignboardBackPanel
            photoUrl={PHOTO_ASSETS.jewelryDiamond}
            shopName="KIM DUNG LUXURY"
            subtitle="KIM CƯƠNG · VÀNG BẠC · ĐÁ QUÝ"
            width={5.98}
            height={0.56}
            position={[0, 0, -0.074]}
            accentColor="#f5d07a"
            tintColor="#1c1510"
          />
        </group>
      </group>

      {/* ======================== 3. EXACT-FIT NORTH SHOWCASE BACKING (13.4m × 3.9m) + REAR PHOTO POSTER ======================== */}
      <group name="kimDungNorthFeatureWall">
        {/* Exact-fit Ivory-White Backing Panel sized to the North jewelry showcase bays (X ∈ [32.3, 45.7]) */}
        <mesh position={[39.0, 1.98, -27.86]} receiveShadow>
          <boxGeometry args={[13.4, 3.96, 0.22]} />
          <meshStandardMaterial color="#faf6ee" roughness={0.44} />
        </mesh>
        {/* Real Diamond Jewelry Photo Poster covering the exterior North rear face of the showcase backing */}
        <mesh position={[39.0, 1.98, -27.985]} rotation={[0, Math.PI, 0]} receiveShadow>
          <planeGeometry args={[13.28, 3.84]} />
          <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.jewelryDiamond)} color="#fffdf9" roughness={0.42} metalness={0.04} />
        </mesh>
        {/* Brushed Gold Baseboard Skirting matching showcase width */}
        <mesh position={[39.0, 0.10, -27.72]}>
          <boxGeometry args={[13.4, 0.20, 0.06]} />
          <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.9} />
        </mesh>

        {/* CENTERPIECE (X = 39.0): KIM DUNG 3D DIAMOND BRAND WALL + FLOATING VITRINES + OCTAGONAL NICHE (Images 5 & 8!) */}
        <group position={[39.0, 0, -27.72]}>
          {/* Backlit horizontal mirror band behind main counter (Image 8!) */}
          <mesh position={[0, 1.56, 0.03]}>
            <planeGeometry args={[6.8, 0.72]} />
            <meshStandardMaterial color="#eaf2f8" roughness={0.04} metalness={0.96} />
          </mesh>
          <mesh position={[0, 1.94, 0.04]}>
            <boxGeometry args={[6.86, 0.04, 0.04]} />
            <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.9} />
          </mesh>
          <mesh position={[0, 1.18, 0.04]}>
            <boxGeometry args={[6.86, 0.04, 0.04]} />
            <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.9} />
          </mesh>

          {/* 3D Brushed-Gold Geometric Diamond Emblem + Raised Gold Brand Title (Image 8!) */}
          <GoldGeometricDiamondLogo position={[0, 3.24, 0.06]} scale={1.15} />
          <Text position={[0, 2.52, 0.06]} fontSize={0.34} fontWeight={700} color="#c79932" anchorX="center" anchorY="middle">
            KIM DUNG
          </Text>
          <Text position={[0, 2.18, 0.06]} fontSize={0.145} fontWeight={600} color="#8c6821" anchorX="center" anchorY="middle">
            TRANG SỨC & ĐÁ QUÝ · DIAMOND & FINE GOLD
          </Text>

          {/* 4 Floating Gold-Framed Wall Display Glass Cubes flanking the center logo (Image 8!) */}
          {([-2.85, -1.92, 1.92, 2.85] as const).map((fx, fi) => (
            <group key={`float-cube-${fi}`} position={[fx, 2.72, 0.16]}>
              <mesh castShadow>
                <boxGeometry args={[0.74, 0.86, 0.28]} />
                <meshStandardMaterial color="#f6efe2" roughness={0.34} />
              </mesh>
              <mesh position={[0, 0, 0.02]}>
                <boxGeometry args={[0.78, 0.90, 0.04]} />
                <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.92} />
              </mesh>
              <mesh position={[0, 0.38, 0.06]}>
                <boxGeometry args={[0.62, 0.025, 0.18]} />
                <meshStandardMaterial color="#fff8e0" emissive="#ffe299" emissiveIntensity={2.0} toneMapped={false} />
              </mesh>
              <JewelryNecklaceBust
                position={[0, -0.34, 0.06]}
                velvetColor={fi % 2 === 0 ? '#1b1d26' : '#7a121b'}
                metalColor={fi % 2 === 0 ? '#f0f5fa' : '#f4ca5c'}
                gemColor={fi === 1 ? '#6ee7b7' : '#e0f7ff'}
                scale={0.86}
              />
              <mesh position={[0, 0, 0.145]} renderOrder={4}>
                <planeGeometry args={[0.70, 0.82]} />
                <meshStandardMaterial color="#eef8ff" transparent opacity={0.18} roughness={0.05} depthWrite={false} />
              </mesh>
            </group>
          ))}
        </group>

        {/* NORTH-WEST GALLERY BAY (X = 32.0..35.4): GOLD PRICE BOARD + WALL VITRINE + REAL CELEB POSTERS (Images 2 & 7!) */}
        <group position={[33.6, 0, -27.70]}>
          {/* Vietnamese Red & Gold Electronic Gold Price Board (Image 2!) */}
          <group position={[-1.15, 2.02, 0.08]}>
            <mesh castShadow>
              <boxGeometry args={[1.18, 1.56, 0.08]} />
              <meshStandardMaterial color="#e0b95e" roughness={0.16} metalness={0.92} />
            </mesh>
            <mesh position={[0, 0, 0.046]}>
              <planeGeometry args={[1.08, 1.46]} />
              <meshBasicMaterial map={goldBoardTex} />
            </mesh>
          </group>

          {/* Tall White & Gold Recessed Wall Jewelry Display Cabinet with White-Wood Top & Crystal Glass Front */}
          <group position={[0.42, 0, 0.24]}>
            <mesh position={[0, 1.38, 0]} castShadow>
              <boxGeometry args={[1.56, 2.76, 0.44]} />
              <meshStandardMaterial color="#ffffff" roughness={0.28} />
            </mesh>
            {/* White-wood top crown cap */}
            <mesh position={[0, 2.775, 0.01]}>
              <boxGeometry args={[1.62, 0.045, 0.48]} />
              <meshStandardMaterial color="#f8f6f2" roughness={0.32} />
            </mesh>
            <mesh position={[0, 1.52, 0.225]}>
              <boxGeometry args={[1.60, 2.02, 0.04]} />
              <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.9} />
            </mesh>
            <mesh position={[0, 1.52, 0.215]}>
              <planeGeometry args={[1.44, 1.88]} />
              <meshStandardMaterial color="#f5efe6" roughness={0.4} />
            </mesh>
            {[0.82, 1.46, 2.08].map((sy, si) => (
              <group key={`nw-sh-${si}`} position={[0, sy, 0.24]}>
                <mesh>
                  <boxGeometry args={[1.42, 0.036, 0.28]} />
                  <meshStandardMaterial color="#f8f6f2" roughness={0.30} />
                </mesh>
                <JewelryNecklaceBust position={[-0.42, 0.02, 0.02]} velvetColor="#212530" metalColor="#f5ce68" scale={0.78} />
                <JewelryNecklaceBust position={[0, 0.02, 0.02]} velvetColor="#80141c" metalColor="#eef4fa" scale={0.78} />
                <JewelryNecklaceBust position={[0.42, 0.02, 0.02]} velvetColor="#1b2b4a" metalColor="#f5ce68" scale={0.78} />
              </group>
            ))}
            {/* Crystal-clear glass vitrine door front */}
            <mesh position={[0, 1.52, 0.39]} renderOrder={5}>
              <boxGeometry args={[1.46, 1.90, 0.016]} />
              <meshPhysicalMaterial
                color="#e6f5ff"
                transparent
                opacity={0.28}
                roughness={0.05}
                metalness={0.08}
                clearcoat={1}
                depthWrite={false}
              />
            </mesh>
          </group>

          {/* Real Downloaded Celebrity Diamond/Jewelry Campaign Posters overhead (Image 7!) */}
          <RealPhotoJewelryFrame
            url={JEWELRY_REAL_PHOTOS.songHyekyo1}
            position={[-0.78, 3.34, 0.12]}
            width={1.12}
            height={1.12}
          />
          <RealPhotoJewelryFrame
            url={JEWELRY_REAL_PHOTOS.fanBingbing1}
            position={[0.62, 3.34, 0.12]}
            width={1.12}
            height={1.12}
          />
        </group>

        {/* NORTH-EAST ROYAL GALLERY BAY (X = 42.6..46.0): ROYAL NAVY ARCH ALCOVE + REAL CELEB POSTERS (Images 3 & 6!) */}
        <group position={[44.4, 0, -27.70]}>
          {/* Royal Midnight-Navy & Brushed-Gold Arched Jewelry Alcove (Image 3!) */}
          <group position={[0.25, 0, 0.12]}>
            <mesh position={[0, 1.38, 0]} castShadow>
              <boxGeometry args={[2.16, 2.76, 0.22]} />
              <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.92} />
            </mesh>
            <mesh position={[0, 1.38, 0.06]}>
              <boxGeometry args={[1.98, 2.58, 0.14]} />
              <meshStandardMaterial color="#0d234a" roughness={0.46} />
            </mesh>
            <Text position={[0, 2.38, 0.15]} fontSize={0.17} fontWeight={700} color="#f5d376" anchorX="center" anchorY="middle">
              HIGH DIAMOND COLLECTION
            </Text>
            {/* Glowing backlit real diamond necklace photo inside the royal navy alcove */}
            <RealPhotoJewelryFrame
              url={JEWELRY_REAL_PHOTOS.diamondNecklace}
              position={[0, 1.56, 0.15]}
              width={1.36}
              height={0.92}
              frameDepth={0.04}
            />
            {/* Lower white-wood top display console shelf with crystal glass hood & velvet busts */}
            <mesh position={[0, 0.86, 0.26]} castShadow>
              <boxGeometry args={[1.84, 0.06, 0.42]} />
              <meshStandardMaterial color="#f8f6f2" roughness={0.30} />
            </mesh>
            <JewelryNecklaceBust position={[-0.55, 0.90, 0.28]} velvetColor="#faf6ee" metalColor="#f4cb5c" gemColor="#a5f3fc" scale={0.85} />
            <JewelryNecklaceBust position={[0, 0.90, 0.28]} velvetColor="#1a1e2a" metalColor="#edf3fa" gemColor="#ffffff" scale={0.92} />
            <JewelryNecklaceBust position={[0.55, 0.90, 0.28]} velvetColor="#faf6ee" metalColor="#f4cb5c" gemColor="#fb7185" scale={0.85} />
            <mesh position={[0, 1.11, 0.27]} renderOrder={5}>
              <boxGeometry args={[1.80, 0.44, 0.38]} />
              <meshPhysicalMaterial color="#e6f5ff" transparent opacity={0.28} roughness={0.05} clearcoat={1} depthWrite={false} />
            </mesh>
          </group>

          {/* Overhead Real Celebrity Jewelry Campaign Posters (Fan Bingbing & Editorial Glamour Model!) */}
          <RealPhotoJewelryFrame
            url={JEWELRY_REAL_PHOTOS.fanBingbing2}
            position={[-0.52, 3.34, 0.12]}
            width={1.12}
            height={1.12}
          />
          <RealPhotoJewelryFrame
            url={JEWELRY_REAL_PHOTOS.modelGlamour}
            position={[0.88, 3.34, 0.12]}
            width={1.12}
            height={1.12}
          />
        </group>

        {/* NW & NE return wing walls removed so West & East edges stay completely open! */}
      </group>

      {/* ======================== 4. GRAND CURVED MARBLE & QUILTED GOLD MAIN COUNTER (Z = -24.85, X = 34.4..43.6) ======================== */}
      <KnockableShopFixture
        id="jewelry-l-counter"
        localPos={[39.0, 0, -24.85]}
        radius={2.1}
        bumpHeight={0.14}
      >
        <group name="kimDungMainWrapCounter">
          {/* Warm LED floor underglow strip */}
          <mesh position={[0, 0.025, 0.46]}>
            <boxGeometry args={[8.8, 0.03, 0.06]} />
            <meshStandardMaterial color="#fff3cc" emissive="#ffd878" emissiveIntensity={2.1} toneMapped={false} />
          </mesh>
          {/* Brushed Gold Geometric Plinth Base (Image 8!) */}
          <mesh position={[0, 0.08, 0]} castShadow>
            <boxGeometry args={[9.0, 0.16, 1.02]} />
            <meshStandardMaterial color="#dfb85c" roughness={0.16} metalness={0.92} />
          </mesh>
          {/* Main Calacatta Marble & Quilted Diamond Front Cabinet Body (Images 5 & 8!) */}
          <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
            <boxGeometry args={[8.92, 0.66, 0.96]} />
            <meshStandardMaterial map={marbleCounterTex} color="#ffffff" roughness={0.22} metalness={0.05} />
          </mesh>
          {/* Center White Diamond-Quilted Panel + Giant 3D Brushed-Gold Diamond Logo (Image 5!) */}
          <mesh position={[0, 0.48, 0.488]}>
            <planeGeometry args={[2.8, 0.60]} />
            <meshStandardMaterial map={quiltedFasciaTex} color="#ffffff" roughness={0.34} />
          </mesh>
          <GoldGeometricDiamondLogo position={[0, 0.48, 0.51]} scale={0.72} emissiveGlow={false} />

          {/* Real-Photo Jewelry Decals framed onto the Left & Right Counter Wings */}
          <RealPhotoCabinetDecal
            url={JEWELRY_REAL_PHOTOS.goldWeddingRings}
            position={[-2.95, 0.48, 0.49]}
            width={1.18}
            height={0.54}
          />
          <RealPhotoCabinetDecal
            url={JEWELRY_REAL_PHOTOS.threeStoneRing}
            position={[2.95, 0.48, 0.49]}
            width={1.18}
            height={0.54}
          />

          {/* Rounded Champagne-Gold Corner Endcaps (Image 8!) */}
          {([-4.46, 4.46] as const).map((ex, ei) => (
            <mesh key={`endcap-${ei}`} position={[ex, 0.44, 0]} castShadow>
              <cylinderGeometry args={[0.48, 0.48, 0.84, 20]} />
              <meshStandardMaterial map={marbleCounterTex} color="#ffffff" roughness={0.20} />
            </mesh>
          ))}

          {/* Upper Satin White-Wood Counter Top Deck + Thin Gold Rim Accent */}
          <mesh position={[0, 0.835, 0]} receiveShadow>
            <boxGeometry args={[9.12, 0.054, 1.04]} />
            <meshStandardMaterial color="#f8f6f2" roughness={0.30} />
          </mesh>
          <mesh position={[0, 0.805, 0]}>
            <boxGeometry args={[9.14, 0.018, 1.06]} />
            <meshStandardMaterial color="#e2bc62" roughness={0.14} metalness={0.94} />
          </mesh>

          {/* Interior Cream Suede Showcase Deck + Ring Trays + Red/Navy/Ivory Necklace Busts */}
          {[-3.4, -2.1, -0.7, 0.7, 2.1, 3.4].map((tx, ti) => (
            <JewelryRingTray
              key={`cnt-tray-${ti}`}
              position={[tx, 0.865, 0.06]}
              width={0.92}
              depth={0.56}
              trayColor={ti % 3 === 0 ? '#fbf7ef' : ti % 3 === 1 ? '#f5efe4' : '#ffffff'}
              goldMode={ti % 2 === 0 ? 'gold' : 'diamond'}
            />
          ))}
          <JewelryNecklaceBust position={[-2.75, 0.865, -0.22]} velvetColor="#7f131b" metalColor="#f5ce68" scale={0.92} />
          <JewelryNecklaceBust position={[-1.40, 0.865, -0.22]} velvetColor="#15264c" metalColor="#eef5fc" gemColor="#bae6fd" scale={0.95} />
          <JewelryNecklaceBust position={[0, 0.865, -0.20]} velvetColor="#1b1d24" metalColor="#f5ce68" gemColor="#ffffff" scale={1.04} />
          <JewelryNecklaceBust position={[1.40, 0.865, -0.22]} velvetColor="#7f131b" metalColor="#f5ce68" gemColor="#fde047" scale={0.95} />
          <JewelryNecklaceBust position={[2.75, 0.865, -0.22]} velvetColor="#15264c" metalColor="#eef5fc" gemColor="#6ee7b7" scale={0.92} />

          {/* Sparkling Inner LED Strip inside Glass Hood */}
          <mesh position={[0, 1.125, 0.42]}>
            <boxGeometry args={[8.76, 0.018, 0.022]} />
            <meshStandardMaterial color="#fff9e6" emissive="#ffe599" emissiveIntensity={2.6} toneMapped={false} />
          </mesh>

          {/* Crystal-Clear Glass Vitrine Hood + Slim Corner Posts */}
          <mesh position={[0, 1.005, 0]} renderOrder={5}>
            <boxGeometry args={[8.90, 0.29, 0.94]} />
            <meshPhysicalMaterial
              color="#e6f5ff"
              transparent
              opacity={0.28}
              roughness={0.04}
              metalness={0.08}
              clearcoat={1}
              depthWrite={false}
            />
          </mesh>
          {([-4.44, -1.48, 1.48, 4.44] as const).map((gx, gi) =>
            ([-0.46, 0.46] as const).map((gz, zi) => (
              <mesh key={`mc-post-${gi}-${zi}`} position={[gx, 1.005, gz]}>
                <boxGeometry args={[0.02, 0.29, 0.02]} />
                <meshStandardMaterial color="#e2bc62" roughness={0.14} metalness={0.94} />
              </mesh>
            ))
          )}
          <mesh position={[0, 1.152, 0]}>
            <boxGeometry args={[8.96, 0.022, 0.98]} />
            <meshStandardMaterial color="#f8f6f2" roughness={0.28} />
          </mesh>

          {/* Tabletop Vanity Try-On Mirrors + POS Monitor on West Wing (Image 1!) */}
          <TabletopVanityMirror position={[-1.05, 1.16, 0.22]} rotationY={0.22} />
          <TabletopVanityMirror position={[1.05, 1.16, 0.22]} rotationY={-0.22} />
          <group position={[-4.05, 1.16, -0.10]} rotation={[0, 0.35, 0]}>
            <mesh position={[0, 0.16, 0]} castShadow>
              <boxGeometry args={[0.38, 0.26, 0.03]} />
              <meshStandardMaterial color="#1a1f28" roughness={0.25} metalness={0.5} />
            </mesh>
            <mesh position={[0, 0.16, 0.018]}>
              <planeGeometry args={[0.34, 0.22]} />
              <meshStandardMaterial color="#dbeafe" emissive="#93c5fd" emissiveIntensity={0.7} />
            </mesh>
            <mesh position={[0, 0.03, 0]}>
              <cylinderGeometry args={[0.025, 0.06, 0.06, 10]} />
              <meshStandardMaterial color="#d4dce6" roughness={0.25} metalness={0.8} />
            </mesh>
          </group>

          {/* Interactive Catalog Products Spots 0 & 1 */}
          {shopItems.map((item, idx) => {
            const spotIdx = idx % interactiveSpots.length;
            if (spotIdx > 1) return null;
            const spot = interactiveSpots[spotIdx];
            return (
              <InteractiveBoutiqueProductSpot
                key={item.id}
                item={item}
                position={[spot[0] - 39.0, spot[1], spot[2] - -24.85]}
                worldPosition={[spot[0], spot[1], spot[2]]}
                rotationY={spot[3]}
                isSelected={selectedItemId === item.id}
                accentColor={shop.accentColor}
                onSelect={onSelectProduct}
              />
            );
          })}
        </group>
      </KnockableShopFixture>

      {/* ======================== 5. HOLLOW C-SHAPED ROYAL CIRCULAR GLASS CENTER ISLAND WITH OPEN REAR STAFF PASSAGE ([39.0, 0, -19.6]) ======================== */}
      <KnockableShopFixture
        id="jewelry-center-circular-island"
        localPos={[39.0, 0, -19.6]}
        radius={1.85}
        bumpHeight={0.14}
      >
        <group name="kimDungRoyalCircularIsland">
          {/* Brushed-Gold Lower Hollow Plinth (Y = 0..0.14) */}
          <mesh geometry={hollowRingGeos.plinth} position={[0, 0.01, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#e2bc62" roughness={0.16} metalness={0.92} />
          </mesh>
          {/* Hollow Cream-White C-Shaped Counter Drum (Y = 0.14..0.82) — Center Well 100% OPEN for Staff! */}
          <mesh geometry={hollowRingGeos.body} position={[0, 0.14, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#f9f5ec" roughness={0.26} />
          </mesh>
          {/* Royal-Blue Satin Outer Accent Band (leaves rear North exit open!) */}
          <mesh position={[0, 0.46, 0]}>
            <cylinderGeometry
              args={[1.645, 1.645, 0.54, 48, 1, true, hollowRingGeos.blueThetaStart, hollowRingGeos.blueThetaLen]}
            />
            <meshStandardMaterial color="#1167a8" roughness={0.32} metalness={0.18} />
          </mesh>
          {/* Satin White-Wood Hollow Ring Counter Top Deck (Y = 0.82..0.876) */}
          <mesh geometry={hollowRingGeos.deck} position={[0, 0.82, 0]} receiveShadow>
            <meshStandardMaterial color="#f8f6f2" roughness={0.28} />
          </mesh>
          {/* Brushed-Gold Top Rim Trim */}
          <mesh geometry={hollowRingGeos.rail} position={[0, 1.155, 0]}>
            <meshStandardMaterial color="#e2bc62" roughness={0.14} metalness={0.94} />
          </mesh>
          {/* Crystal-Clear Hollow C-Ring Glass Vitrine Enclosure (Y = 0.876..1.166) */}
          <mesh geometry={hollowRingGeos.glass} position={[0, 0.876, 0]} renderOrder={5}>
            <meshPhysicalMaterial
              color="#e6f5ff"
              transparent
              opacity={0.26}
              roughness={0.04}
              clearcoat={1}
              depthWrite={false}
            />
          </mesh>

          {/* Front-South, West & East Jewelry Display Sets (leaving North rear exit completely unobstructed!) */}
          <group rotation={[0, 0, 0]}>
            <RealPhotoCabinetDecal
              url={JEWELRY_REAL_PHOTOS.diamondTopaz}
              position={[0, 0.45, 1.665]}
              width={0.96}
              height={0.48}
            />
            <JewelryNecklaceBust position={[-0.78, 0.88, 1.14]} rotationY={-0.55} velvetColor="#1b1e28" metalColor="#f2f7fc" gemColor="#bae6fd" scale={0.86} />
            <JewelryRingTray position={[0, 0.88, 1.32]} width={0.58} depth={0.32} goldMode="diamond" />
            <JewelryNecklaceBust position={[0.78, 0.88, 1.14]} rotationY={0.55} velvetColor="#7f131b" metalColor="#f5ce68" gemColor="#ffffff" scale={0.86} />
          </group>
          <JewelryRingTray position={[-1.34, 0.88, 0.0]} rotationY={Math.PI / 2} width={0.56} depth={0.30} goldMode="gold" />
          <JewelryRingTray position={[1.34, 0.88, 0.0]} rotationY={-Math.PI / 2} width={0.56} depth={0.30} goldMode="diamond" />

          {/* Tabletop Mirror on South Crescent */}
          <TabletopVanityMirror position={[0.55, 1.17, 1.38]} rotationY={-0.3} />

          {/* Clickable Info Plaque on Center Circular Island */}
          <ShopZoneInfoPlaque
            position={[-0.52, 1.17, 1.36]}
            rotation={[0, -0.35, 0]}
            title="TRANG SỨC & KIM CƯƠNG"
            subtitle="Bấm mở Menu Trang Sức"
            accentColor="#c99b3b"
            onClick={() =>
              useGameStore.getState().openShopCatalog('sports', {
                groupId: 'trang-suc',
                groupLabel: 'TRANG SỨC & KIM CƯƠNG'
              })
            }
          />

          {/* Interactive Catalog Products Spots 2 & 3 */}
          {shopItems.map((item, idx) => {
            const spotIdx = idx % interactiveSpots.length;
            if (spotIdx !== 2 && spotIdx !== 3) return null;
            const spot = interactiveSpots[spotIdx];
            return (
              <InteractiveBoutiqueProductSpot
                key={item.id}
                item={item}
                position={[spot[0] - 39.0, spot[1], spot[2] - -19.6]}
                worldPosition={[spot[0], spot[1], spot[2]]}
                rotationY={spot[3]}
                isSelected={selectedItemId === item.id}
                accentColor={shop.accentColor}
                onSelect={onSelectProduct}
              />
            );
          })}
        </group>
      </KnockableShopFixture>

      {/* ======================== 6. FRONT-WEST LUXURY GOLD-TRIMMED DISPLAY TABLES & SAVAX CURVED PEDESTAL (Images 1, 4, 6!) ======================== */}
      {/* Front-West Glass Display Showcase Table 1 (Cashion White & Gold style, X = 34.1, Z = -17.6) */}
      <KnockableShopFixture
        id="watch-island-north"
        localPos={[34.1, 0, -17.6]}
        radius={1.02}
        bumpHeight={0.14}
      >
        <group name="westLuxuryVitrineSouth">
          {/* Sleek White Rounded Pedestal Base + 4 Brushed-Gold Corner Legs (Image 4!) */}
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.92, 0.78, 1.66]} />
            <meshStandardMaterial color="#faf7f0" roughness={0.24} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[1.00, 0.08, 1.74]} />
            <meshStandardMaterial color="#dfb85c" roughness={0.18} metalness={0.92} />
          </mesh>
          {/* Real-Photo Jewelry Decal on Atrium-Facing West Side */}
          <RealPhotoCabinetDecal
            url={JEWELRY_REAL_PHOTOS.diamondNecklace}
            position={[-0.47, 0.44, 0]}
            rotation={[0, -Math.PI / 2, 0]}
            width={1.14}
            height={0.56}
          />
          {/* Satin White-Wood Cabinet Top Deck + Crystal Glass Vitrine Hood */}
          <mesh position={[0, 0.84, 0]} receiveShadow>
            <boxGeometry args={[1.04, 0.06, 1.80]} />
            <meshStandardMaterial color="#f8f6f2" roughness={0.28} />
          </mesh>
          <JewelryRingTray position={[0, 0.875, -0.45]} rotationY={Math.PI / 2} width={0.68} depth={0.56} goldMode="gold" />
          <JewelryRingTray position={[0, 0.875, 0.45]} rotationY={Math.PI / 2} width={0.68} depth={0.56} goldMode="diamond" />
          <mesh position={[0, 1.02, 0]} renderOrder={5}>
            <boxGeometry args={[0.98, 0.29, 1.74]} />
            <meshPhysicalMaterial color="#e6f5ff" transparent opacity={0.28} roughness={0.04} clearcoat={1} depthWrite={false} />
          </mesh>
          <mesh position={[0, 1.168, 0]}>
            <boxGeometry args={[1.02, 0.022, 1.78]} />
            <meshStandardMaterial color="#f8f6f2" roughness={0.26} />
          </mesh>
          <TabletopVanityMirror position={[0.18, 1.182, -0.58]} rotationY={-Math.PI * 0.4} />

          {/* Interactive Catalog Spot 4 */}
          {shopItems.map((item, idx) => {
            const spotIdx = idx % interactiveSpots.length;
            if (spotIdx !== 4) return null;
            const spot = interactiveSpots[spotIdx];
            return (
              <InteractiveBoutiqueProductSpot
                key={item.id}
                item={item}
                position={[spot[0] - 34.1, spot[1], spot[2] - -17.6]}
                worldPosition={[spot[0], spot[1], spot[2]]}
                rotationY={spot[3]}
                isSelected={selectedItemId === item.id}
                accentColor={shop.accentColor}
                onSelect={onSelectProduct}
              />
            );
          })}
        </group>
      </KnockableShopFixture>

      {/* Mid-West Tall Savax-Style Brushed-Gold Hero Diamond Pedestal Showcase (Image 6!, X = 34.1, Z = -20.6) */}
      <KnockableShopFixture
        id="watch-island-mid-n"
        localPos={[34.1, 0, -20.6]}
        radius={0.78}
        bumpHeight={0.14}
      >
        <group name="westHeroDiamondPedestal">
          <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.88, 0.94, 0.88]} />
            <meshStandardMaterial color="#faf6ee" roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[0.94, 0.09, 0.94]} />
            <meshStandardMaterial color="#dfb85c" roughness={0.16} metalness={0.94} />
          </mesh>
          <mesh position={[0, 0.96, 0]} receiveShadow>
            <boxGeometry args={[0.92, 0.055, 0.92]} />
            <meshStandardMaterial color="#f8f6f2" roughness={0.28} />
          </mesh>
          {/* Tall 4-post Brushed Gold Vitrine Cage + Overhead LED Light Pad */}
          {[
            [-0.42, -0.42],
            [0.42, -0.42],
            [-0.42, 0.42],
            [0.42, 0.42]
          ].map(([px, pz], i) => (
            <mesh key={`hc-post-${i}`} position={[px, 1.38, pz]}>
              <cylinderGeometry args={[0.016, 0.016, 0.82, 8]} />
              <meshStandardMaterial color="#e2bc62" roughness={0.14} metalness={0.95} />
            </mesh>
          ))}
          <mesh position={[0, 1.79, 0]}>
            <boxGeometry args={[0.90, 0.05, 0.90]} />
            <meshStandardMaterial color="#f8f6f2" roughness={0.28} />
          </mesh>
          <mesh position={[0, 1.755, 0]}>
            <boxGeometry args={[0.64, 0.02, 0.64]} />
            <meshStandardMaterial color="#fff9e6" emissive="#ffe399" emissiveIntensity={2.3} toneMapped={false} />
          </mesh>
          <mesh position={[0, 1.38, 0]} renderOrder={5}>
            <boxGeometry args={[0.84, 0.78, 0.84]} />
            <meshPhysicalMaterial color="#e6f5ff" transparent opacity={0.28} roughness={0.04} clearcoat={1} depthWrite={false} />
          </mesh>
          {/* Hero Black Velvet Bust with Glowing Solitaire Diamond Necklace + Open Ring Boxes (Image 6!) */}
          <JewelryNecklaceBust position={[0, 0.99, 0]} rotationY={-Math.PI / 2} velvetColor="#15171e" metalColor="#f5f9ff" gemColor="#e0f7ff" scale={1.32} />
          {([-0.24, 0.24] as const).map((bz, bi) => (
            <group key={`rbox-${bi}`} position={[-0.22, 1.01, bz]}>
              <mesh castShadow>
                <boxGeometry args={[0.08, 0.045, 0.08]} />
                <meshStandardMaterial color="#1a1c24" roughness={0.78} />
              </mesh>
              <mesh position={[0, 0.032, 0]}>
                <octahedronGeometry args={[0.014, 0]} />
                <meshStandardMaterial color="#ffffff" emissive="#bae6fd" emissiveIntensity={1.1} roughness={0.04} />
              </mesh>
            </group>
          ))}
        </group>
      </KnockableShopFixture>

      {/* Entrance Gallery Easel Stand displaying Real Celebrity Jewelry Poster (Reference Image 4!) */}
      <group position={[32.75, 0, -14.65]} rotation={[0, 0.45, 0]}>
        {[-0.28, 0.28].map((lx, i) => (
          <mesh key={`easel-f-${i}`} position={[lx, 0.64, 0.04]} rotation={[-0.14, 0, lx > 0 ? 0.08 : -0.08]} castShadow>
            <boxGeometry args={[0.036, 1.32, 0.036]} />
            <meshStandardMaterial color="#c99a5b" roughness={0.38} />
          </mesh>
        ))}
        <mesh position={[0, 0.58, -0.26]} rotation={[0.38, 0, 0]} castShadow>
          <boxGeometry args={[0.036, 1.24, 0.036]} />
          <meshStandardMaterial color="#c99a5b" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.52, 0.08]}>
          <boxGeometry args={[0.88, 0.035, 0.06]} />
          <meshStandardMaterial color="#dfb85c" roughness={0.22} metalness={0.86} />
        </mesh>
        <RealPhotoJewelryFrame
          url={JEWELRY_REAL_PHOTOS.songHyekyo2}
          position={[0, 0.96, 0.02]}
          rotation={[-0.14, 0, 0]}
          width={0.78}
          height={0.96}
          frameDepth={0.04}
        />
      </group>

      {/* ======================== 7. EAST LUXURY SHOWCASE & VIP CONSULTATION SUITE (Reference Image 5!) ======================== */}
      {/* East Long Gold-Framed Display Showcase (X = 43.8, Z = -19.6) */}
      <KnockableShopFixture
        id="watch-island-mid-s"
        localPos={[43.8, 0, -19.6]}
        radius={1.08}
        bumpHeight={0.14}
      >
        <group name="eastLuxuryGlassShowcase">
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.92, 0.78, 2.24]} />
            <meshStandardMaterial map={quiltedFasciaTex} color="#ffffff" roughness={0.30} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[1.00, 0.08, 2.32]} />
            <meshStandardMaterial color="#dfb85c" roughness={0.16} metalness={0.92} />
          </mesh>
          <RealPhotoCabinetDecal
            url={JEWELRY_REAL_PHOTOS.emeraldBracelet}
            position={[0.47, 0.44, 0]}
            rotation={[0, Math.PI / 2, 0]}
            width={1.42}
            height={0.54}
          />
          <mesh position={[0, 0.84, 0]} receiveShadow>
            <boxGeometry args={[1.04, 0.06, 2.36]} />
            <meshStandardMaterial color="#f8f6f2" roughness={0.28} />
          </mesh>
          <JewelryRingTray position={[0, 0.875, -0.68]} rotationY={-Math.PI / 2} width={0.68} depth={0.56} goldMode="diamond" />
          <JewelryNecklaceBust position={[0, 0.875, 0]} rotationY={-Math.PI / 2} velvetColor="#7f131b" metalColor="#f5ce68" scale={0.96} />
          <JewelryRingTray position={[0, 0.875, 0.68]} rotationY={-Math.PI / 2} width={0.68} depth={0.56} goldMode="gold" />
          <mesh position={[0, 1.02, 0]} renderOrder={5}>
            <boxGeometry args={[0.98, 0.29, 2.30]} />
            <meshPhysicalMaterial color="#e6f5ff" transparent opacity={0.28} roughness={0.04} clearcoat={1} depthWrite={false} />
          </mesh>
          <mesh position={[0, 1.168, 0]}>
            <boxGeometry args={[1.02, 0.022, 2.34]} />
            <meshStandardMaterial color="#f8f6f2" roughness={0.26} />
          </mesh>

          {/* Interactive Catalog Spot 5 */}
          {shopItems.map((item, idx) => {
            const spotIdx = idx % interactiveSpots.length;
            if (spotIdx !== 5) return null;
            const spot = interactiveSpots[spotIdx];
            return (
              <InteractiveBoutiqueProductSpot
                key={item.id}
                item={item}
                position={[spot[0] - 43.8, spot[1], spot[2] - -19.6]}
                worldPosition={[spot[0], spot[1], spot[2]]}
                rotationY={spot[3]}
                isSelected={selectedItemId === item.id}
                accentColor={shop.accentColor}
                onSelect={onSelectProduct}
              />
            );
          })}
        </group>
      </KnockableShopFixture>

      {/* South-East VIP Diamond Consultation Table + 2 Velvet Gold-Leg Salon Chairs (Image 5!) */}
      <KnockableShopFixture
        id="jewelry-vip-lounge"
        localPos={[43.65, 0, -16.15]}
        radius={1.08}
        bumpHeight={0.13}
      >
        <group name="vipDiamondConsultationSuite">
          {/* Marble & Brushed-Gold VIP Consultation Table */}
          <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.96, 0.055, 1.48]} />
            <meshStandardMaterial map={marbleCounterTex} color="#ffffff" roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.71, 0]}>
            <boxGeometry args={[0.98, 0.03, 1.50]} />
            <meshStandardMaterial color="#e0b95e" roughness={0.16} metalness={0.94} />
          </mesh>
          {[
            [-0.40, 0.36, -0.62],
            [0.40, 0.36, -0.62],
            [-0.40, 0.36, 0.62],
            [0.40, 0.36, 0.62]
          ].map(([lx, ly, lz], i) => (
            <mesh key={`vleg-${i}`} position={[lx, ly, lz]} castShadow>
              <cylinderGeometry args={[0.022, 0.016, 0.72, 10]} />
              <meshStandardMaterial color="#e0b95e" roughness={0.16} metalness={0.94} />
            </mesh>
          ))}
          {/* Velvet Presentation Tray + Mirror + Mini Floral Urn on Consultation Table */}
          <JewelryRingTray position={[0, 0.77, 0.12]} rotationY={-Math.PI / 2} width={0.46} depth={0.34} goldMode="diamond" />
          <TabletopVanityMirror position={[0.14, 0.77, -0.44]} rotationY={-Math.PI * 0.65} />
          <GoldFloralUrn position={[-0.22, 0.77, -0.48]} scale={0.58} />

          {/* Two Chic Cream/Grey Velvet Salon Chairs */}
          <VipJewelryChair position={[-0.86, 0, 0]} rotationY={Math.PI * 0.5} />
          <VipJewelryChair position={[0.86, 0, 0]} rotationY={-Math.PI * 0.5} />
        </group>
      </KnockableShopFixture>

      {/* Two Grand Floor-Standing White-Rose & Gold Floral Urns framing the Main Entrance */}
      <GoldFloralUrn position={[32.35, 0, -23.15]} scale={1.15} />
      <GoldFloralUrn position={[45.65, 0, -23.15]} scale={1.15} />

      {/* ======================== 8. BOUTIQUE STAFF (ÁO DÀI ĐỎ, QUẦN LỤA VÀNG) & CUSTOMERS ======================== */}
      <group name="kimDungBoutiqueNpcs">
        {boutiqueNpcs.map((npc) => (
          <JewelryBoutiqueNpcActor key={npc.id} spec={npc} />
        ))}
      </group>
    </group>
  );
}
