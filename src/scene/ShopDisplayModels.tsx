import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { createGoldenOakWoodMaps, UniqloRedPriceCard } from './UniqloStoreInterior';
import { livePlayerTransform } from './characterRefinement';
import { useGameStore } from '../store/useGameStore';
import type { CatalogItem } from '../types/catalog';
import type { ShopZoneConfig } from './mallLayout';
import { KnockableShopFixture } from './KnockableShopFixture';
import { getSubtleCabinetPatternTexture } from './mallTextures';
import { markSharedGpuAsset } from './staticModelLocalCache';

const detailTextureCache = new Map<string, THREE.Texture>();

function useLazyDetailTexture(url: string | undefined, enabled: boolean): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(() =>
    enabled && url && detailTextureCache.has(url) ? detailTextureCache.get(url)! : null
  );

  useEffect(() => {
    if (!enabled || !url) return;
    const cached = detailTextureCache.get(url);
    if (cached) {
      setTex(cached);
      return;
    }
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (loaded) => {
        if (cancelled) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = 4;
        markSharedGpuAsset(loaded);
        detailTextureCache.set(url, loaded);
        setTex(loaded);
      },
      undefined,
      () => {
        // Silently ignore missing optional detail textures
      }
    );
    return () => {
      cancelled = true;
    };
  }, [url, enabled]);

  return enabled ? tex : null;
}

/**
 * Displays a crisp, high-resolution Blender-style product texture showcase panel
 * ONLY when the player walks close to a rack/counter/cabinet and zooms in close.
 */
export function CloseUpProductTextureEasel({
  item,
  worldPosition,
  localOffset = [0, 1.48, 0.08],
  accentColor = '#ED1D24',
  width = 0.56,
  height = 0.62
}: {
  item: CatalogItem;
  worldPosition: [number, number, number];
  localOffset?: [number, number, number];
  accentColor?: string;
  width?: number;
  height?: number;
}) {
  const [isCloseZoom, setIsCloseZoom] = useState(false);
  const closeRef = useRef(false);
  const imageUrl = item.detailImage || item.thumbnail || item.garmentTexture;
  const texture = useLazyDetailTexture(imageUrl, isCloseZoom);

  useFrame(() => {
    const store = useGameStore.getState();
    // Never show close-up shopping easel while inside the Tucson car!
    if (store.carBoardingState !== 'outside') {
      if (closeRef.current) {
        closeRef.current = false;
        setIsCloseZoom(false);
      }
      return;
    }
    const dx = livePlayerTransform.x - worldPosition[0];
    const dz = livePlayerTransform.z - worldPosition[2];
    const distSq = dx * dx + dz * dz;
    const zoom = store.cameraZoom;
    // Trigger crisp close-up texture display when approaching shelves/counters & zooming close
    const shouldShow = (distSq < 3.6 * 3.6 && zoom <= 0.88) || distSq < 2.15 * 2.15;
    if (shouldShow !== closeRef.current) {
      closeRef.current = shouldShow;
      setIsCloseZoom(shouldShow);
    }
  });

  if (!isCloseZoom || !texture) return null;

  return (
    <group position={localOffset} rotation={[-0.08, 0, 0]} name="closeUpProductTextureEasel">
      {/* Slim brushed-champagne gallery frame */}
      <mesh castShadow>
        <boxGeometry args={[width + 0.04, height + 0.04, 0.018]} />
        <meshStandardMaterial color="#f8f5ef" roughness={0.32} metalness={0.22} />
      </mesh>
      <mesh position={[0, height * 0.5 + 0.012, 0.004]}>
        <boxGeometry args={[width + 0.04, 0.018, 0.022]} />
        <meshStandardMaterial color={accentColor} roughness={0.35} />
      </mesh>
      {/* High-resolution close-up product texture canvas */}
      <mesh position={[0, 0.032, 0.012]}>
        <planeGeometry args={[width - 0.02, height - 0.11]} />
        <meshStandardMaterial map={texture} roughness={0.36} metalness={0.04} />
      </mesh>
      {/* Crisp caption footer strip */}
      <mesh position={[0, -height * 0.5 + 0.045, 0.011]}>
        <planeGeometry args={[width - 0.01, 0.085]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <Text
        position={[0, -height * 0.5 + 0.056, 0.014]}
        fontSize={0.036}
        fontWeight={700}
        color="#1d1824"
        maxWidth={width - 0.05}
        anchorX="center"
        anchorY="middle"
      >
        {item.name}
      </Text>
      <Text
        position={[0, -height * 0.5 + 0.024, 0.014]}
        fontSize={0.028}
        color="#6a5e74"
        maxWidth={width - 0.05}
        anchorX="center"
        anchorY="middle"
      >
        {item.materialInfo ? item.materialInfo.slice(0, 38) : `${(item.price / 1000).toFixed(0)}K VND`}
      </Text>
    </group>
  );
}

let sharedUniqloGoldenWood: ReturnType<typeof createGoldenOakWoodMaps> | null = null;
function getUniqloGoldenWoodMaps() {
  if (!sharedUniqloGoldenWood) {
    sharedUniqloGoldenWood = createGoldenOakWoodMaps(1, 1);
    markSharedGpuAsset(sharedUniqloGoldenWood.colorMap);
    markSharedGpuAsset(sharedUniqloGoldenWood.bumpMap);
  }
  return sharedUniqloGoldenWood;
}

function formatShortSizeBadge(item: CatalogItem): string {
  if (item.slot === 'shoes') {
    const list = item.sizes?.length ? item.sizes : ['35', '36', '37', '38', '39'];
    return `Cỡ ${list[0]}–${list[list.length - 1]}`;
  }
  if (item.slot === 'accessory') {
    return 'Freesize';
  }
  const list = item.sizes?.length ? item.sizes : ['S', 'M', 'L'];
  return `Size ${list.join(' · ')}`;
}

// ============================================================================
// 1. BESPOKE 3D APPAREL MODELS (CLOTHING & SPORTS SHOPS)
// ============================================================================

function PoloShirtDisplay3D({
  color,
  collarColor = '#ffffff',
  cuffColor,
  varsityText
}: {
  color: string;
  collarColor?: string;
  cuffColor?: string;
  varsityText?: string;
}) {
  return (
    <group position={[0, 0.41, 0]}>
      {/* Mannequin stand */}
      <mesh position={[0, -0.25, 0]}>
        <cylinderGeometry args={[0.018, 0.026, 0.36, 12]} />
        <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.72} />
      </mesh>
      <mesh position={[0, -0.4, 0]}>
        <cylinderGeometry args={[0.13, 0.15, 0.03, 16]} />
        <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.72} />
      </mesh>
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.044, 0.05, 0.065, 14]} />
        <meshStandardMaterial color="#f5f5f7" roughness={0.35} />
      </mesh>

      {/* Tailored Polo Torso + Smooth Chest */}
      <mesh castShadow>
        <cylinderGeometry args={[0.16, 0.144, 0.42, 18]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.075, 0.022]} scale={[1.0, 0.72, 0.94]}>
        <sphereGeometry args={[0.15, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>

      {/* 3D Pointed Folded Polo Collar Wings + Front Placket */}
      <mesh position={[0, 0.21, -0.01]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.068, 0.016, 8, 18]} />
        <meshStandardMaterial color={collarColor} roughness={0.45} />
      </mesh>
      <mesh position={[-0.044, 0.185, 0.138]} rotation={[0.18, 0.2, 0.42]}>
        <boxGeometry args={[0.068, 0.036, 0.014]} />
        <meshStandardMaterial color={collarColor} roughness={0.45} />
      </mesh>
      <mesh position={[0.044, 0.185, 0.138]} rotation={[0.18, -0.2, -0.42]}>
        <boxGeometry args={[0.068, 0.036, 0.014]} />
        <meshStandardMaterial color={collarColor} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.12, 0.152]}>
        <boxGeometry args={[0.026, 0.12, 0.01]} />
        <meshStandardMaterial color={collarColor} roughness={0.5} />
      </mesh>

      {/* Optional Varsity Chest Lettering ("DREAM TEAM") */}
      {varsityText && (
        <Text
          position={[0, 0.04, 0.166]}
          fontSize={0.044}
          fontWeight={800}
          color={collarColor}
          textAlign="center"
          anchorX="center"
          anchorY="middle"
        >
          {varsityText}
        </Text>
      )}

      {/* Short Polo Sleeves + Contrast Ribbed Cuffs */}
      {[-1, 1].map((sgn) => (
        <group key={sgn} position={[sgn * 0.192, 0.105, 0]} rotation={[0, 0, sgn * 0.34]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.052, 0.046, 0.19, 12]} />
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.092, 0]}>
            <cylinderGeometry args={[0.047, 0.047, 0.024, 12]} />
            <meshStandardMaterial color={cuffColor ?? collarColor} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function PleatedTennisSkirtDisplay3D({ color }: { color: string }) {
  const pleatAngles = Array.from({ length: 14 }, (_, i) => (Math.PI * 2 * i) / 14);
  return (
    <group position={[0, 0.34, 0]}>
      <mesh position={[0, -0.14, 0]}>
        <cylinderGeometry args={[0.018, 0.024, 0.34, 12]} />
        <meshStandardMaterial color="#2c333d" roughness={0.35} metalness={0.68} />
      </mesh>
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.132, 0.22, 0.28, 20]} />
        <meshStandardMaterial color={color} roughness={0.58} />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.135, 0.135, 0.042, 18]} />
        <meshStandardMaterial color={color} roughness={0.54} />
      </mesh>
      {pleatAngles.map((a, idx) => (
        <mesh
          key={idx}
          position={[Math.sin(a) * 0.174, 0.055, Math.cos(a) * 0.174]}
          rotation={[Math.cos(a) * -0.26, a, Math.sin(a) * 0.26]}
        >
          <boxGeometry args={[0.032, 0.26, 0.016]} />
          <meshStandardMaterial color={color} roughness={0.62} />
        </mesh>
      ))}
    </group>
  );
}



function WideLegTrousers3D({ color }: { color: string }) {
  return (
    <group position={[0, 0.44, 0]}>
      {/* Boutique brass T-stand trouser clip hanger */}
      <mesh position={[0, -0.02, -0.09]}>
        <cylinderGeometry args={[0.014, 0.02, 0.84, 10]} />
        <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.74} />
      </mesh>
      <mesh position={[0, 0.39, -0.04]}>
        <boxGeometry args={[0.38, 0.022, 0.11]} />
        <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.74} />
      </mesh>

      {/* High-waist trouser pelvis block + tan leather belt & gold buckle */}
      <mesh position={[0, 0.28, 0.01]} castShadow>
        <cylinderGeometry args={[0.142, 0.156, 0.17, 16]} />
        <meshStandardMaterial color={color} roughness={0.64} />
      </mesh>
      <mesh position={[0, 0.34, 0.01]}>
        <cylinderGeometry args={[0.145, 0.145, 0.032, 16]} />
        <meshStandardMaterial color="#8c5832" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.34, 0.152]}>
        <boxGeometry args={[0.036, 0.038, 0.014]} />
        <meshStandardMaterial color="#e0b861" roughness={0.25} metalness={0.85} />
      </mesh>

      {/* Left & Right Full-Length Wide-Leg Tailored Trouser Tubes + Center Crease Pleat */}
      {[-0.078, 0.078].map((lx) => (
        <group key={lx} position={[lx, -0.04, 0.01]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.074, 0.084, 0.54, 14]} />
            <meshStandardMaterial color={color} roughness={0.64} />
          </mesh>
          <mesh position={[0, 0, 0.078]}>
            <boxGeometry args={[0.008, 0.52, 0.012]} />
            <meshStandardMaterial color="#1b2538" roughness={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function ALineSkirt3D({ color }: { color: string }) {
  return (
    <group position={[0, 0.38, 0]}>
      <mesh position={[0, -0.18, 0]}>
        <cylinderGeometry args={[0.018, 0.024, 0.36, 12]} />
        <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.74} />
      </mesh>
      <mesh position={[0, -0.35, 0]}>
        <cylinderGeometry args={[0.13, 0.15, 0.028, 16]} />
        <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.74} />
      </mesh>

      {/* Flared A-line pleated skirt body */}
      <mesh position={[0, 0.08, 0]} castShadow>
        <cylinderGeometry args={[0.132, 0.235, 0.42, 20]} />
        <meshStandardMaterial color={color} roughness={0.62} />
      </mesh>
      {/* Waistband + brass D-ring belt */}
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.136, 0.136, 0.044, 18]} />
        <meshStandardMaterial color="#c2ad8d" roughness={0.58} />
      </mesh>
      <mesh position={[0, 0.28, 0.138]}>
        <torusGeometry args={[0.018, 0.005, 8, 14]} />
        <meshStandardMaterial color="#d9b15f" roughness={0.25} metalness={0.82} />
      </mesh>
      {/* Front vertical A-line box-pleat ridges */}
      {[-0.08, 0, 0.08].map((px) => (
        <mesh key={px} position={[px, 0.07, 0.175]} rotation={[-0.22, 0, -px * 0.6]}>
          <boxGeometry args={[0.024, 0.39, 0.014]} />
          <meshStandardMaterial color="#cab696" roughness={0.62} />
        </mesh>
      ))}
    </group>
  );
}



function SportDryFitTee3D({ color }: { color: string }) {
  return (
    <group position={[0, 0.41, 0]}>
      <mesh position={[0, -0.25, 0]}>
        <cylinderGeometry args={[0.02, 0.028, 0.36, 12]} />
        <meshStandardMaterial color="#2c333d" roughness={0.35} metalness={0.65} />
      </mesh>
      <mesh castShadow>
        <cylinderGeometry args={[0.166, 0.148, 0.42, 18]} />
        <meshStandardMaterial color={color} roughness={0.46} />
      </mesh>
      {/* Dark breathable side mesh panels & sporty crew collar */}
      <mesh position={[0, 0.21, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.068, 0.013, 8, 18]} />
        <meshStandardMaterial color="#262c34" roughness={0.6} />
      </mesh>
      {[-1, 1].map((sgn) => (
        <group key={sgn}>
          <mesh position={[sgn * 0.154, -0.02, 0]}>
            <boxGeometry args={[0.022, 0.34, 0.14]} />
            <meshStandardMaterial color="#2b3038" roughness={0.65} />
          </mesh>
          <mesh position={[sgn * 0.192, 0.105, 0]} rotation={[0, 0, sgn * 0.36]} castShadow>
            <cylinderGeometry args={[0.052, 0.046, 0.19, 12]} />
            <meshStandardMaterial color={color} roughness={0.46} />
          </mesh>
        </group>
      ))}
      {/* Reflective silver chest performance stripe */}
      <mesh position={[0.068, 0.1, 0.156]}>
        <boxGeometry args={[0.058, 0.016, 0.01]} />
        <meshStandardMaterial color="#eef4f8" roughness={0.25} metalness={0.7} />
      </mesh>
    </group>
  );
}



// ============================================================================
// 2. BESPOKE 3D LUXURY ACCESSORY MODELS (ACCESSORIES BOUTIQUE VITRINE)
// ============================================================================

function SunglassesDisplay3D({ color }: { color: string }) {
  return (
    <group position={[0, 0.16, 0]}>
      {/* Velvet eyewear presentation tray */}
      <mesh position={[0, -0.13, 0]}>
        <boxGeometry args={[0.58, 0.035, 0.4]} />
        <meshStandardMaterial color="#f6efe6" roughness={0.82} />
      </mesh>
      {/* 2-Tier Clear Acrylic Eyewear Stand */}
      <mesh position={[0, 0.02, -0.03]}>
        <cylinderGeometry args={[0.014, 0.018, 0.28, 10]} />
        <meshStandardMaterial color="#d9b15f" roughness={0.28} metalness={0.78} />
      </mesh>

      {/* Two pairs of sculpted 3D Tortoiseshell Sunglasses (top & mid tier) */}
      {[0.12, -0.01].map((sy, idx) => (
        <group key={sy} position={[0, sy, 0.04 + idx * 0.03]} scale={[1.15, 1.15, 1.15]}>
          {/* Left & Right Tortoiseshell Frame Rims + Dark UV400 Lenses */}
          {[-0.058, 0.058].map((lx) => (
            <group key={lx} position={[lx, 0, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.086, 0.056, 0.014]} />
                <meshStandardMaterial color={color} roughness={0.28} metalness={0.18} />
              </mesh>
              <mesh position={[0, 0, 0.005]}>
                <boxGeometry args={[0.07, 0.042, 0.008]} />
                <meshStandardMaterial color="#1d1816" roughness={0.12} metalness={0.55} />
              </mesh>
            </group>
          ))}
          {/* Golden nose bridge */}
          <mesh position={[0, 0.008, 0.004]}>
            <boxGeometry args={[0.036, 0.009, 0.01]} />
            <meshStandardMaterial color="#e0b861" roughness={0.24} metalness={0.85} />
          </mesh>
          {/* Left & Right Ear Temples */}
          <mesh position={[-0.098, 0.004, -0.058]} rotation={[0, 0.08, 0]}>
            <boxGeometry args={[0.01, 0.012, 0.12]} />
            <meshStandardMaterial color={color} roughness={0.3} />
          </mesh>
          <mesh position={[0.098, 0.004, -0.058]} rotation={[0, -0.08, 0]}>
            <boxGeometry args={[0.01, 0.012, 0.12]} />
            <meshStandardMaterial color={color} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Boutique tan leather glasses case beside stand */}
      <mesh position={[0.17, -0.085, 0.07]} rotation={[0, -0.35, 0]} castShadow>
        <boxGeometry args={[0.17, 0.052, 0.082]} />
        <meshStandardMaterial color="#9c6639" roughness={0.48} />
      </mesh>
    </group>
  );
}

function BeretHatDisplay3D({ color }: { color: string }) {
  return (
    <group position={[0, 0.18, 0]}>
      {/* Turned brass & velvet millinery head-form stand */}
      <mesh position={[0, -0.14, 0]}>
        <cylinderGeometry args={[0.09, 0.11, 0.025, 16]} />
        <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.76} />
      </mesh>
      <mesh position={[0, -0.06, 0]}>
        <cylinderGeometry args={[0.022, 0.03, 0.14, 12]} />
        <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.76} />
      </mesh>
      {/* Porcelain mannequin head form */}
      <mesh position={[0, 0.055, 0]} scale={[0.88, 1.08, 0.94]} castShadow>
        <sphereGeometry args={[0.098, 18, 14]} />
        <meshStandardMaterial color="#f5efe8" roughness={0.55} />
      </mesh>

      {/* Plump Parisian Wool Burgundy Beret tilted stylishly on head form */}
      <group position={[0.016, 0.135, -0.006]} rotation={[0.1, 0, -0.22]}>
        {/* Fitted beret headband rim */}
        <mesh position={[0, -0.022, 0]}>
          <cylinderGeometry args={[0.098, 0.094, 0.026, 20]} />
          <meshStandardMaterial color="#591322" roughness={0.88} />
        </mesh>
        {/* Soft draped wool beret crown */}
        <mesh scale={[1.22, 0.42, 1.22]} castShadow>
          <sphereGeometry args={[0.118, 22, 16]} />
          <meshStandardMaterial color={color} roughness={0.86} />
        </mesh>
        {/* Classic French top wool stem ("cabillou") */}
        <mesh position={[0, 0.054, 0]} rotation={[0, 0, 0.2]}>
          <cylinderGeometry args={[0.005, 0.008, 0.028, 8]} />
          <meshStandardMaterial color={color} roughness={0.86} />
        </mesh>
      </group>

      {/* Miniature Parisian round hatbox prop */}
      <mesh position={[-0.19, -0.075, 0.05]} castShadow>
        <cylinderGeometry args={[0.078, 0.078, 0.11, 16]} />
        <meshStandardMaterial color="#f4ebe1" roughness={0.6} />
      </mesh>
      <mesh position={[-0.19, -0.015, 0.05]}>
        <cylinderGeometry args={[0.082, 0.082, 0.022, 16]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
    </group>
  );
}

function SilkScarfDisplay3D({ color }: { color: string }) {
  return (
    <group position={[0, 0.2, 0]}>
      {/* Dark velvet neck-and-shoulder presentation bust */}
      <mesh position={[0, -0.15, 0]}>
        <cylinderGeometry args={[0.09, 0.11, 0.026, 16]} />
        <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.76} />
      </mesh>
      <mesh position={[0, -0.02, 0]} castShadow>
        <cylinderGeometry args={[0.058, 0.145, 0.24, 18]} />
        <meshStandardMaterial color="#2b2330" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.052, 0.058, 0.08, 16]} />
        <meshStandardMaterial color="#2b2330" roughness={0.86} />
      </mesh>

      {/* Draped Champagne-Gold Silk Cowl Loop + Gold Scarf Ring + Flowing Asymmetric Tails */}
      <mesh position={[0, 0.075, 0.012]} rotation={[Math.PI / 2 + 0.22, 0, 0]} castShadow>
        <torusGeometry args={[0.076, 0.024, 12, 22]} />
        <meshStandardMaterial color={color} roughness={0.3} metalness={0.16} />
      </mesh>
      {/* Gleaming 24K gold scarf buckle ring */}
      <mesh position={[0.025, 0.03, 0.095]} rotation={[0.2, 0.2, 0]}>
        <torusGeometry args={[0.02, 0.0055, 8, 16]} />
        <meshStandardMaterial color="#f0c75e" roughness={0.18} metalness={0.92} />
      </mesh>
      {/* Flowing draped silk tails */}
      <mesh position={[0.048, -0.055, 0.112]} rotation={[-0.18, 0.12, -0.18]} castShadow>
        <boxGeometry args={[0.058, 0.18, 0.014]} />
        <meshStandardMaterial color={color} roughness={0.3} metalness={0.16} />
      </mesh>
      <mesh position={[0.005, -0.068, 0.118]} rotation={[-0.22, -0.08, 0.08]} castShadow>
        <boxGeometry args={[0.052, 0.21, 0.014]} />
        <meshStandardMaterial color="#e6c883" roughness={0.3} metalness={0.16} />
      </mesh>
    </group>
  );
}

function PearlNecklaceDisplay3D({ color }: { color: string }) {
  // 17 graded spherical pearls forming a graceful catenary necklace curve on a slanted black-velvet bust
  const pearlAngles = Array.from({ length: 17 }, (_, i) => -1.18 + (2.36 * i) / 16);

  return (
    <group position={[0, 0.18, 0]}>
      {/* Angled luxury black-velvet jewelry bust easel */}
      <mesh position={[0, -0.14, 0]}>
        <boxGeometry args={[0.52, 0.03, 0.36]} />
        <meshStandardMaterial color="#f5eee6" roughness={0.8} />
      </mesh>
      <group position={[0, 0.02, -0.01]} rotation={[-0.36, 0, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.068, 0.14, 0.26, 18]} />
          <meshStandardMaterial color="#1e1924" roughness={0.9} />
        </mesh>
        {/* 17 Individual Lustrous 3D Spherical Pearls */}
        {pearlAngles.map((ang, idx) => {
          const distFromCenter = Math.abs(idx - 8) / 8;
          const radius = 0.0145 - 0.004 * distFromCenter;
          const px = Math.sin(ang) * 0.106;
          const py = 0.045 - Math.cos(ang) * 0.078;
          const pz = Math.cos(ang) * 0.108 + 0.008;
          return (
            <mesh key={idx} position={[px, py, pz]} castShadow>
              <sphereGeometry args={[radius, 12, 10]} />
              <meshStandardMaterial color={color} roughness={0.16} metalness={0.12} />
            </mesh>
          );
        })}
        {/* Gold pendant Accent Drop below center pearl */}
        <mesh position={[0, -0.056, 0.118]}>
          <sphereGeometry args={[0.008, 10, 8]} />
          <meshStandardMaterial color="#f2c95f" roughness={0.18} metalness={0.92} />
        </mesh>
      </group>

      {/* Open velvet jewelry gift box beside easel */}
      <group position={[-0.18, -0.095, 0.07]} rotation={[0, 0.32, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.095, 0.042, 0.095]} />
          <meshStandardMaterial color="#7a1f3c" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.024, 0]}>
          <sphereGeometry args={[0.013, 10, 8]} />
          <meshStandardMaterial color={color} roughness={0.15} />
        </mesh>
      </group>
    </group>
  );
}

// ============================================================================
// 3. BESPOKE 3D FOOTWEAR MODELS (SHOES GALLERY)
// ============================================================================

function DetailedShoeUnit({
  kind,
  color
}: {
  kind: 'sneaker' | 'loafer' | 'runner' | 'maryjane';
  color: string;
}) {
  if (kind === 'sneaker') {
    return (
      <group>
        {/* Crisp white stitched rubber cupsole */}
        <mesh position={[0, 0.016, 0]} castShadow>
          <boxGeometry args={[0.096, 0.032, 0.255]} />
          <meshStandardMaterial color="#ffffff" roughness={0.5} />
        </mesh>
        {/* Rounded sneaker forefoot & vamp */}
        <mesh position={[0, 0.044, 0.04]} scale={[0.96, 0.72, 1.45]} castShadow>
          <sphereGeometry args={[0.049, 14, 12]} />
          <meshStandardMaterial color={color} roughness={0.42} />
        </mesh>
        {/* Midfoot & padded collar quarter */}
        <mesh position={[0, 0.055, -0.045]} castShadow>
          <boxGeometry args={[0.09, 0.058, 0.13]} />
          <meshStandardMaterial color={color} roughness={0.42} />
        </mesh>
        {/* Contrast heel counter tab */}
        <mesh position={[0, 0.074, -0.108]}>
          <boxGeometry args={[0.072, 0.03, 0.016]} />
          <meshStandardMaterial color="#2d7d62" roughness={0.45} />
        </mesh>
        {/* 4 Criss-cross white shoelace bars across tongue */}
        {[-0.005, 0.018, 0.041, 0.064].map((lz) => (
          <mesh key={lz} position={[0, 0.078 - lz * 0.16, lz]}>
            <boxGeometry args={[0.052, 0.008, 0.011]} />
            <meshStandardMaterial color="#ffffff" roughness={0.6} />
          </mesh>
        ))}
      </group>
    );
  }

  if (kind === 'loafer') {
    return (
      <group>
        {/* Dark espresso leather welt sole + low stacked block heel */}
        <mesh position={[0, 0.011, 0.01]} castShadow>
          <boxGeometry args={[0.09, 0.016, 0.255]} />
          <meshStandardMaterial color="#3b2618" roughness={0.48} />
        </mesh>
        <mesh position={[0, 0.014, -0.088]}>
          <boxGeometry args={[0.086, 0.028, 0.065]} />
          <meshStandardMaterial color="#2e1c11" roughness={0.45} />
        </mesh>
        {/* Sleek camel suede almond-toe loafer upper */}
        <mesh position={[0, 0.042, 0.045]} scale={[0.88, 0.64, 1.55]} castShadow>
          <sphereGeometry args={[0.049, 14, 12]} />
          <meshStandardMaterial color={color} roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.048, -0.055]} castShadow>
          <boxGeometry args={[0.084, 0.052, 0.12]} />
          <meshStandardMaterial color={color} roughness={0.78} />
        </mesh>
        {/* Dark leather insole opening */}
        <mesh position={[0, 0.075, -0.052]}>
          <boxGeometry args={[0.062, 0.006, 0.095]} />
          <meshStandardMaterial color="#ead8c3" roughness={0.55} />
        </mesh>
        {/* Signature gleaming gold horsebit buckle bar across vamp */}
        <mesh position={[0, 0.072, 0.022]}>
          <boxGeometry args={[0.064, 0.009, 0.012]} />
          <meshStandardMaterial color="#eab952" roughness={0.2} metalness={0.9} />
        </mesh>
      </group>
    );
  }

  if (kind === 'runner') {
    return (
      <group>
        {/* Chunky cushioned white EVA rocker running midsole + black traction pod */}
        <mesh position={[0, 0.022, -0.005]} castShadow>
          <boxGeometry args={[0.104, 0.038, 0.27]} />
          <meshStandardMaterial color="#ffffff" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.004, 0]}>
          <boxGeometry args={[0.098, 0.008, 0.258]} />
          <meshStandardMaterial color="#252a30" roughness={0.8} />
        </mesh>
        {/* Aerodynamic mint-green Flyknit running upper */}
        <mesh position={[0, 0.054, 0.038]} scale={[0.92, 0.72, 1.52]} castShadow>
          <sphereGeometry args={[0.05, 14, 12]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.066, -0.05]} castShadow>
          <boxGeometry args={[0.088, 0.058, 0.125]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
        {/* White aerodynamic side speed-stripes & laces */}
        {[-0.046, 0.046].map((sx) => (
          <mesh key={sx} position={[sx, 0.058, -0.01]} rotation={[0.24, 0, 0]}>
            <boxGeometry args={[0.006, 0.018, 0.11]} />
            <meshStandardMaterial color="#ffffff" roughness={0.35} />
          </mesh>
        ))}
        {[0.0, 0.026, 0.052].map((lz) => (
          <mesh key={lz} position={[0, 0.088 - lz * 0.18, lz]}>
            <boxGeometry args={[0.048, 0.007, 0.01]} />
            <meshStandardMaterial color="#ffffff" roughness={0.5} />
          </mesh>
        ))}
      </group>
    );
  }

  // Mary Jane Black Patent Flats
  return (
    <group>
      {/* Low feminine 2.5cm block heel & slim sole */}
      <mesh position={[0, 0.01, 0.01]} castShadow>
        <boxGeometry args={[0.086, 0.014, 0.245]} />
        <meshStandardMaterial color="#141416" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.016, -0.086]}>
        <boxGeometry args={[0.082, 0.028, 0.058]} />
        <meshStandardMaterial color="#141416" roughness={0.3} />
      </mesh>
      {/* Glossy patent black rounded toe cap */}
      <mesh position={[0, 0.034, 0.072]} scale={[0.88, 0.58, 1.05]} castShadow>
        <sphereGeometry args={[0.048, 14, 12]} />
        <meshStandardMaterial color={color} roughness={0.18} metalness={0.12} />
      </mesh>
      {/* Heel cup + open blush-cream leather insole cutaway */}
      <mesh position={[0, 0.044, -0.078]} castShadow>
        <boxGeometry args={[0.082, 0.048, 0.075]} />
        <meshStandardMaterial color={color} roughness={0.18} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.021, -0.01]}>
        <boxGeometry args={[0.074, 0.008, 0.165]} />
        <meshStandardMaterial color="#f2dfc9" roughness={0.5} />
      </mesh>
      {/* Signature thin Mary Jane instep strap + tiny gold side buckle */}
      <mesh position={[0, 0.048, -0.005]}>
        <boxGeometry args={[0.086, 0.014, 0.016]} />
        <meshStandardMaterial color={color} roughness={0.18} />
      </mesh>
      <mesh position={[0.045, 0.048, -0.005]}>
        <boxGeometry args={[0.006, 0.018, 0.02]} />
        <meshStandardMaterial color="#eab952" roughness={0.2} metalness={0.9} />
      </mesh>
    </group>
  );
}

function ShoePairPresentation3D({ item }: { item: CatalogItem }) {
  const kind: 'sneaker' | 'loafer' | 'runner' | 'maryjane' = item.id.includes('loafer')
    ? 'loafer'
    : item.id.includes('runner')
      ? 'runner'
      : item.id.includes('maryjane')
        ? 'maryjane'
        : 'sneaker';

  return (
    <group position={[0, 0.04, 0]}>
      {/* Dual-height staggered boutique shoe risers */}
      <mesh position={[-0.16, 0.02, 0.04]}>
        <boxGeometry args={[0.24, 0.04, 0.34]} />
        <meshStandardMaterial color="#f2f6f4" roughness={0.25} metalness={0.08} />
      </mesh>
      <mesh position={[0.16, 0.055, -0.04]}>
        <boxGeometry args={[0.24, 0.11, 0.34]} />
        <meshStandardMaterial color="#e6efec" roughness={0.25} metalness={0.08} />
      </mesh>

      {/* Left Shoe (angled outward slightly on lower riser) */}
      <group position={[-0.16, 0.04, 0.04]} rotation={[0.06, 0.22, 0]}>
        <DetailedShoeUnit kind={kind} color={item.colorHex} />
      </group>
      {/* Right Shoe (elevated & angled on upper riser for side-profile inspection!) */}
      <group position={[0.16, 0.11, -0.04]} rotation={[0.1, -0.45, 0]}>
        <DetailedShoeUnit kind={kind} color={item.colorHex} />
      </group>
    </group>
  );
}

// ============================================================================
// 4. COMPLETE THEMED BOUTIQUE DISPLAY PEDESTAL + WALL BACKDROP FIXTURES
// ============================================================================

export function DetailedDisplayProduct({
  item,
  shop,
  position,
  rotationY,
  isSelected,
  onSelect
}: {
  item: CatalogItem;
  shop: ShopZoneConfig;
  position: [number, number, number];
  rotationY: number;
  isSelected: boolean;
  onSelect: (item: CatalogItem) => void;
}) {
  const sizeBadge = formatShortSizeBadge(item);

  return (
    <KnockableShopFixture
      id={`display-${item.id}`}
      localPos={position}
      rotationY={rotationY}
      radius={0.62}
      bumpHeight={0.13}
    >
      <group
        onClick={(e) => {
          e.stopPropagation();
          if (useGameStore.getState().carBoardingState !== 'outside') return;
          onSelect(item);
        }}
      >
      {/* --- SHOP-THEMED BOUTIQUE DISPLAY FURNITURE BASE (1.02m x 0.88m x 1.02m footprint) --- */}
      {shop.id === 'shoes' ? (
        // Footwear Gallery: Open Light-Oak Table with Stacked Branded Shoeboxes Underneath!
        <group>
          <mesh position={[0, 0.05, 0]} receiveShadow>
            <boxGeometry args={[1.04, 0.1, 1.04]} />
            <meshStandardMaterial color={isSelected ? shop.accentColor : '#d9c5ab'} roughness={0.5} />
          </mesh>
          {/* 4 Oak corner legs */}
          {[-0.44, 0.44].map((lx) =>
            [-0.44, 0.44].map((lz) => (
              <mesh key={`${lx}-${lz}`} position={[lx, 0.46, lz]} castShadow>
                <boxGeometry args={[0.07, 0.76, 0.07]} />
                <meshStandardMaterial color="#c9ae8c" roughness={0.55} />
              </mesh>
            ))
          )}
          {/* Lower shelf + 3 Stacked Boutique Shoeboxes (with lids & white size-barcode labels!) */}
          <mesh position={[0, 0.14, 0]}>
            <boxGeometry args={[0.96, 0.04, 0.96]} />
            <meshStandardMaterial color="#f7f5f0" roughness={0.4} />
          </mesh>
          {[
            { pos: [-0.18, 0.23, 0.06] as [number, number, number], boxCol: '#2d7d62', rot: 0.08 },
            { pos: [-0.16, 0.37, 0.04] as [number, number, number], boxCol: '#f2ede4', rot: -0.06 },
            { pos: [0.22, 0.23, -0.02] as [number, number, number], boxCol: '#24302c', rot: -0.14 }
          ].map((sb, i) => (
            <group key={i} position={sb.pos} rotation={[0, sb.rot, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.34, 0.13, 0.24]} />
                <meshStandardMaterial color={sb.boxCol} roughness={0.55} />
              </mesh>
              <mesh position={[0, 0.06, 0]}>
                <boxGeometry args={[0.352, 0.026, 0.252]} />
                <meshStandardMaterial color="#ffffff" roughness={0.45} />
              </mesh>
              <mesh position={[0, -0.01, 0.122]}>
                <planeGeometry args={[0.11, 0.055]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          ))}
          {/* Upper display tabletop */}
          <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.04, 0.06, 1.04]} />
            <meshStandardMaterial color="#ffffff" roughness={0.28} />
          </mesh>
        </group>
      ) : shop.id === 'accessories' ? (
        // Boutique Accessories: Cream Marble Cabinet + Gold Trim + Crystal-Clear Glass Vitrine Hood!
        <group>
          <mesh position={[0, 0.43, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.0, 0.86, 1.0]} />
            <meshStandardMaterial map={getSubtleCabinetPatternTexture(1, 1)} color="#fbf7f0" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[1.05, 0.1, 1.05]} />
            <meshStandardMaterial color={isSelected ? shop.accentColor : '#c9a96e'} roughness={0.3} metalness={0.68} />
          </mesh>
          <mesh position={[0, 0.865, 0]}>
            <boxGeometry args={[1.03, 0.03, 1.03]} />
            <meshStandardMaterial color="#c9a96e" roughness={0.28} metalness={0.74} />
          </mesh>
          {/* Transparent Boutique Glass Vitrine Display Case Hood */}
          <mesh position={[0, 1.13, 0]}>
            <boxGeometry args={[0.92, 0.5, 0.92]} />
            <meshStandardMaterial color="#ffffff" transparent opacity={0.16} roughness={0.08} metalness={0.1} />
          </mesh>
        </group>
      ) : shop.id === 'sports' ? (
        // Sports & Fitness: Brushed Dark-Charcoal Tech Podium with Folded S/M/L Stack Shelf
        <group>
          <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.02, 0.88, 1.02]} />
            <meshStandardMaterial map={getSubtleCabinetPatternTexture(1, 1)} color="#f3f6fa" roughness={0.34} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[1.06, 0.1, 1.06]} />
            <meshStandardMaterial color={isSelected ? shop.accentColor : '#2c3542'} roughness={0.4} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.868, 0]}>
            <boxGeometry args={[1.04, 0.036, 1.04]} />
            <meshStandardMaterial color={shop.accentColor} roughness={0.35} />
          </mesh>
          {/* Neatly folded S / M / L garment stack on front-left corner of podium */}
          {[-0.31].map((fx) => (
            <group key={fx} position={[fx, 0.91, 0.28]}>
              {[0, 0.032, 0.064].map((fy, si) => (
                <mesh key={si} position={[0, fy, 0]} rotation={[0, si * 0.04, 0]} castShadow>
                  <boxGeometry args={[0.24, 0.028, 0.22]} />
                  <meshStandardMaterial color={item.colorHex} roughness={0.62} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      ) : (
        // UNIQLO LifeWear Store: 3-Tier Golden Wood-Grain Open Display Rack Packed with Folded S/M/L Garment Stacks + Red Promo Price Card!
        <group>
          {/* Base perimeter highlight trim */}
          <mesh position={[0, 0.03, 0]} receiveShadow>
            <boxGeometry args={[1.04, 0.06, 1.04]} />
            <meshStandardMaterial
              color={isSelected ? '#ED1D24' : '#f7e5bc'}
              map={isSelected ? undefined : getUniqloGoldenWoodMaps().colorMap}
              bumpMap={isSelected ? undefined : getUniqloGoldenWoodMaps().bumpMap}
              bumpScale={0.006}
              roughness={0.48}
            />
          </mesh>
          {/* 4 Golden-Wood Corner Posts */}
          {[-0.46, 0.46].map((lx) =>
            [-0.46, 0.46].map((lz) => (
              <mesh key={`uq-leg-${lx}-${lz}`} position={[lx, 0.44, lz]} castShadow>
                <boxGeometry args={[0.055, 0.82, 0.055]} />
                <meshStandardMaterial
                  color="#fff5df"
                  map={getUniqloGoldenWoodMaps().colorMap}
                  bumpMap={getUniqloGoldenWoodMaps().bumpMap}
                  bumpScale={0.006}
                  roughness={0.5}
                />
              </mesh>
            ))
          )}
          {/* 3 Golden-Wood Horizontal Shelf Levels (Y = 0.12, 0.46, 0.85) */}
          {[0.12, 0.46, 0.85].map((sy) => (
            <mesh key={`uq-shelf-${sy}`} position={[0, sy, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.04, 0.045, 1.04]} />
              <meshStandardMaterial
                color="#fff8e8"
                map={getUniqloGoldenWoodMaps().colorMap}
                bumpMap={getUniqloGoldenWoodMaps().bumpMap}
                bumpScale={0.008}
                roughness={0.44}
              />
            </mesh>
          ))}
          {/* Multi-Color Folded S / M / L UNIQLO Inventory Stacks on Lower & Middle Shelves */}
          {[-0.28, 0, 0.28].map((sx, colIdx) => {
            const stackColors = [item.colorHex, '#f5f4f0', '#2b3445'];
            const col = stackColors[colIdx % stackColors.length];
            return (
              <group key={`uq-stk-${colIdx}`}>
                {[0.16, 0.5].map((tierY) => (
                  <group key={tierY} position={[sx, tierY, 0.08]}>
                    {[0, 0.036, 0.072, 0.108].map((ly, li) => (
                      <mesh key={li} position={[0, ly, 0]} castShadow>
                        <boxGeometry args={[0.24, 0.03, 0.42]} />
                        <meshStandardMaterial color={col} roughness={0.65} />
                      </mesh>
                    ))}
                  </group>
                ))}
              </group>
            );
          })}
          {/* Top-shelf neatly folded S / M / L try-on stack + Red UNIQLO Promotional Price Sign */}
          <group position={[-0.31, 0.89, 0.26]}>
            {[0, 0.032, 0.064].map((fy, si) => (
              <mesh key={si} position={[0, fy, 0]} castShadow>
                <boxGeometry args={[0.24, 0.028, 0.24]} />
                <meshStandardMaterial color={item.colorHex} roughness={0.62} />
              </mesh>
            ))}
          </group>
          <UniqloRedPriceCard
            position={[0.34, 0.875, 0.31]}
            rotationY={-0.25}
            priceText={`${(item.price / 1000).toFixed(0)}K`}
            subText="UNIQLO"
            scale={0.78}
          />
        </group>
      )}

      {/* Selected Highlight Ring */}
      {isSelected && (
        <mesh position={[0, 0.895, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.38, 0.47, 28]} />
          <meshBasicMaterial color={shop.accentColor} />
        </mesh>
      )}

      {/* --- BESPOKE 3D PRODUCT MODEL MATCHING EXACT ITEM ID --- */}
      <group position={[0, 0.88, 0]}>
        {item.id === 'cloth-blazer-cream' && (
          <PoloShirtDisplay3D color={item.colorHex} collarColor="#efeadd" cuffColor={item.colorHex} />
        )}
        {item.id === 'cloth-blouse-rose' && <SportDryFitTee3D color={item.colorHex} />}
        {item.id === 'cloth-trousers-navy' && <WideLegTrousers3D color={item.colorHex} />}
        {item.id === 'cloth-skirt-beige' && <ALineSkirt3D color={item.colorHex} />}

        {item.id === 'sport-jacket-teal' && (
          <PoloShirtDisplay3D
            color={item.colorHex}
            collarColor="#143d66"
            cuffColor="#143d66"
            varsityText={'DREAM\nTEAM'}
          />
        )}
        {item.id === 'sport-tee-coral' && (
          <PoloShirtDisplay3D color={item.colorHex} collarColor="#f3cfd6" cuffColor="#f3cfd6" />
        )}
        {item.id === 'sport-jogger-charcoal' && <PleatedTennisSkirtDisplay3D color={item.colorHex} />}
        {item.id === 'sport-legging-plum' && <PleatedTennisSkirtDisplay3D color={item.colorHex} />}

        {item.id === 'acc-sunglasses-tortoise' && <SunglassesDisplay3D color={item.colorHex} />}
        {item.id === 'acc-beret-burgundy' && <BeretHatDisplay3D color={item.colorHex} />}
        {item.id === 'acc-scarf-silk-gold' && <SilkScarfDisplay3D color={item.colorHex} />}
        {item.id === 'acc-necklace-pearl' && <PearlNecklaceDisplay3D color={item.colorHex} />}

        {item.slot === 'shoes' && <ShoePairPresentation3D item={item} />}
      </group>

      {/* --- FRONT BOUTIQUE INFO PLAQUE (NAME + PRICE + SIZE RANGE S/M/L OR SHOE 35-39) --- */}
      <group position={[0, 0.63, 0.524]}>
        <mesh>
          <planeGeometry args={[0.9, 0.36]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <Text
          position={[0, 0.108, 0.004]}
          fontSize={0.062}
          color="#24192b"
          maxWidth={0.84}
          lineHeight={1.12}
          textAlign="center"
          anchorX="center"
          anchorY="middle"
        >
          {item.name}
        </Text>
        <Text
          position={[0, -0.022, 0.004]}
          fontSize={0.092}
          fontWeight={700}
          color={shop.accentColor}
          anchorX="center"
          anchorY="middle"
        >
          {`${(item.price / 1000).toFixed(0)}K`}
        </Text>
        <Text
          position={[0, -0.12, 0.004]}
          fontSize={0.062}
          color="#5c4f66"
          anchorX="center"
          anchorY="middle"
        >
          {sizeBadge}
        </Text>
      </group>

      {/* Close-up high-detail Blender-style product texture showcase when approaching & zooming in */}
      <CloseUpProductTextureEasel
        item={item}
        worldPosition={position}
        localOffset={[0, 1.56, 0.24]}
        accentColor={shop.accentColor}
      />
      </group>
    </KnockableShopFixture>
  );
}

export function ShopWallDecor({ shop }: { shop: ShopZoneConfig }) {
  // UNIQLO ('clothing') renders its own floor-to-ceiling perimeter cubby shelving & LifeWear lightboxes
  if (shop.id === 'clothing') {
    return null;
  }
  const isWest = shop.side === 'west';
  const wallX = isWest ? -14.16 : 14.16;
  const rotY = isWest ? Math.PI / 2 : -Math.PI / 2;
  const centerZ = (shop.bounds.minZ + shop.bounds.maxZ) / 2;

  return (
    <group position={[wallX, 0, centerZ]} rotation={[0, rotY, 0]}>
      {/* Backlit Boutique Lookbook Wall Panel */}
      <group position={[0, 2.75, 0.04]}>
        <mesh>
          <boxGeometry args={[5.4, 1.25, 0.06]} />
          <meshStandardMaterial color="#ffffff" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.035]}>
          <planeGeometry args={[5.2, 1.08]} />
          <meshStandardMaterial
            color={shop.accentColor}
            roughness={0.4}
            emissive={shop.accentColor}
            emissiveIntensity={0.18}
          />
        </mesh>
        <Text
          position={[0, 0.14, 0.05]}
          fontSize={0.26}
          fontWeight={700}
          color="#ffffff"
          anchorX="center"
          anchorY="middle"
        >
          {shop.subtitle}
        </Text>
        <Text
          position={[0, -0.22, 0.05]}
          fontSize={0.14}
          color="#f8f2f6"
          anchorX="center"
          anchorY="middle"
        >
          {shop.id === 'shoes'
            ? 'BẢNG CỠ GIÀY NỮ CHUẨN EU: 35 · 36 · 37 · 38 · 39'
            : shop.id === 'accessories'
              ? 'BỘ SƯU TẬP PHỤ KIỆN & TRANG SỨC CAO CẤP'
              : 'ĐẦY ĐỦ KÍCH THƯỚC QUẦN ÁO NỮ: SIZE S · SIZE M · SIZE L'}
        </Text>
      </group>

      {/* Flush Wall-Mounted Merchandise Rail / Floating Display Ledges (0 collision intrusion) */}
      {shop.id === 'sports' && (
        <group position={[0, 1.65, 0.14]}>
          {/* Brushed charcoal hanging rail bar */}
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 4.6, 10]} />
            <meshStandardMaterial color="#434c59" roughness={0.28} metalness={0.75} />
          </mesh>
          {/* 8 Hung Athletic Garments on Wooden Hangers along Wall Rail */}
          {[-1.8, -1.3, -0.8, -0.3, 0.3, 0.8, 1.3, 1.8].map((gx, i) => {
            const palette = [
              '#248f8d',
              '#e06d53',
              '#3a3f47',
              '#5c3152',
              '#2ca8a5',
              '#f0856c',
              '#4b525c',
              '#734067'
            ];
            const col = palette[i % palette.length];
            return (
              <group key={gx} position={[gx, -0.26, 0]} rotation={[0, 0.42, 0]}>
                {/* Brass hanger hook */}
                <mesh position={[0, 0.24, 0]}>
                  <cylinderGeometry args={[0.004, 0.004, 0.065, 6]} />
                  <meshStandardMaterial color="#c9a96e" metalness={0.82} roughness={0.25} />
                </mesh>
                {/* Wooden boutique coat hanger bar */}
                <mesh position={[0, 0.205, 0]} rotation={[0.18, 0, 0]}>
                  <boxGeometry args={[0.022, 0.024, 0.33]} />
                  <meshStandardMaterial color="#8f633e" roughness={0.55} />
                </mesh>
                {/* Draped hung garment body on hanger (slim fabric profile) */}
                <mesh position={[0, -0.02, 0]} scale={[0.24, 1, 1]} castShadow>
                  <cylinderGeometry args={[0.145, 0.16, 0.44, 12]} />
                  <meshStandardMaterial color={col} roughness={0.6} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}

      {shop.id === 'shoes' && (
        <group position={[0, 1.55, 0.12]}>
          {[0.3, -0.18].map((sy, tier) => (
            <group key={sy} position={[0, sy, 0]}>
              <mesh>
                <boxGeometry args={[4.6, 0.04, 0.22]} />
                <meshStandardMaterial color="#ffffff" roughness={0.3} />
              </mesh>
              {[-1.7, -0.85, 0, 0.85, 1.7].map((sx, idx) => {
                const shoeCols = ['#f5f5f5', '#b57b4a', '#6bc4a6', '#1c1c1e', '#f0dce3'];
                const shoeKinds = ['sneaker', 'loafer', 'runner', 'maryjane'] as const;
                return (
                  <group
                    key={sx}
                    position={[sx, 0.022, 0.01]}
                    rotation={[0, tier % 2 === 0 ? 0.42 : -0.42, 0]}
                    scale={[0.88, 0.88, 0.88]}
                  >
                    <DetailedShoeUnit
                      kind={shoeKinds[(idx + tier) % shoeKinds.length]}
                      color={shoeCols[(idx + tier) % shoeCols.length]}
                    />
                  </group>
                );
              })}
            </group>
          ))}
        </group>
      )}

      {shop.id === 'accessories' && (
        <group position={[0, 1.62, 0.08]}>
          {/* Decorative circular brass boutique wall emblem & floating display ledges */}
          <mesh>
            <torusGeometry args={[0.36, 0.022, 10, 28]} />
            <meshStandardMaterial color="#d4af63" roughness={0.24} metalness={0.82} />
          </mesh>
          {[-1.5, 1.5].map((lx) => (
            <group key={lx} position={[lx, -0.05, 0.06]}>
              <mesh>
                <boxGeometry args={[1.2, 0.035, 0.2]} />
                <meshStandardMaterial color="#fbf6ee" roughness={0.35} />
              </mesh>
              <mesh position={[-0.25, 0.09, 0]}>
                <boxGeometry args={[0.2, 0.14, 0.09]} />
                <meshStandardMaterial color="#7a1f32" roughness={0.55} />
              </mesh>
              <mesh position={[0.22, 0.075, 0]}>
                <cylinderGeometry args={[0.08, 0.08, 0.11, 14]} />
                <meshStandardMaterial color="#d9b86c" roughness={0.42} />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </group>
  );
}
