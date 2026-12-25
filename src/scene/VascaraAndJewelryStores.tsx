import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { mallTexture } from './AtriumArchitecture';
import {
  createArchitecturalPlasterMaps,
  createRetailTileMaps,
  createRetailWoodMaps,
  RetailCeilingDownlightGrid,
  SoftContactShadow,
  useRetailLightingAlphaTextures
} from './ShopLightingAndMaterials';
import { ATRIUM_SHIFT_X, LIVE_NPC_COLLIDERS, SHOP_SHIFT, type ShopZoneConfig } from './mallLayout';
import type { CatalogItem } from '../types/catalog';
import { CloseUpProductTextureEasel } from './ShopDisplayModels';
import { KnockableShopFixture } from './KnockableShopFixture';
import { useGameStore } from '../store/useGameStore';
import { BlenderVrmNpcModel } from './BlenderVrmNpcModel';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiRigRefs
} from './ChibiAvatar';
import {
  getBlueGreyTealCarpetTexture,
  getLightSoftPatternWallTexture,
  getSharedPhotoTexture,
  getSubtleCabinetPatternTexture,
  getSubtlePlanterPatternTexture,
  PHOTO_ASSETS
} from './mallTextures';
import { ShopSignboardBackPanel, ShopZoneInfoPlaque } from './ShopSignboardBackPanel';
import { getSharedPaddedDiskGeo, getSharedRoundedBoxGeo } from './roundedCushionGeo';

/* ============================================================================
   SHARED MINIATURE 3D LUXURY MERCHANDISE PROPS
   ============================================================================ */

function MiniStructuredHandbag({
  position,
  rotationY = 0,
  color,
  hardwareColor = '#e5c16c',
  scale = 1
}: {
  position: [number, number, number];
  rotationY?: number;
  color: string;
  hardwareColor?: string;
  scale?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Trapezoid structured leather body */}
      <mesh position={[0, 0.095, 0]} castShadow>
        <boxGeometry args={[0.22, 0.17, 0.095]} />
        <meshPhysicalMaterial color={color} roughness={0.32} clearcoat={0.45} />
      </mesh>
      {/* Front flap */}
      <mesh position={[0, 0.125, 0.049]}>
        <boxGeometry args={[0.21, 0.09, 0.012]} />
        <meshPhysicalMaterial color={color} roughness={0.28} clearcoat={0.5} />
      </mesh>
      {/* Gold clasp lock */}
      <mesh position={[0, 0.088, 0.058]}>
        <boxGeometry args={[0.032, 0.022, 0.012]} />
        <meshStandardMaterial color={hardwareColor} roughness={0.18} metalness={0.92} />
      </mesh>
      {/* Arched top handle */}
      <mesh position={[0, 0.185, 0]}>
        <torusGeometry args={[0.052, 0.008, 8, 18, Math.PI]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
    </group>
  );
}

function MiniHighHeelPair({
  position,
  rotationY = 0,
  color
}: {
  position: [number, number, number];
  rotationY?: number;
  color: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {([-0.055, 0.055] as const).map((sx, idx) => (
        <group key={idx} position={[sx, 0, idx === 0 ? 0.01 : -0.01]} rotation={[0, idx === 0 ? 0.08 : -0.06, 0]}>
          {/* Pointed toe & vamp */}
          <mesh position={[0, 0.024, 0.05]} rotation={[0.22, 0, 0]} castShadow>
            <coneGeometry args={[0.036, 0.12, 10]} />
            <meshPhysicalMaterial color={color} roughness={0.24} clearcoat={0.65} />
          </mesh>
          {/* Sloped insole arch */}
          <mesh position={[0, 0.052, -0.02]} rotation={[-0.48, 0, 0]} castShadow>
            <boxGeometry args={[0.052, 0.014, 0.12]} />
            <meshPhysicalMaterial color={color} roughness={0.26} clearcoat={0.6} />
          </mesh>
          {/* Stiletto heel pin */}
          <mesh position={[0, 0.045, -0.068]}>
            <cylinderGeometry args={[0.006, 0.004, 0.09, 8]} />
            <meshStandardMaterial color="#1f1e24" roughness={0.3} metalness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function VelvetNecklaceBust({
  position,
  rotationY = 0,
  bustColor = '#1e2026',
  metalColor = '#f4c97a',
  gemColor = '#ffffff'
}: {
  position: [number, number, number];
  rotationY?: number;
  bustColor?: string;
  metalColor?: string;
  gemColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Gold pedestal base */}
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.048, 0.055, 0.03, 14]} />
        <meshStandardMaterial color="#d8b25c" roughness={0.18} metalness={0.92} />
      </mesh>
      {/* Velvet sculpted torso bust */}
      <mesh position={[0, 0.13, 0]} rotation={[-0.22, 0, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.078, 0.21, 14]} />
        <meshStandardMaterial color={bustColor} roughness={0.86} />
      </mesh>
      {/* Draped precious metal necklace chain & diamond pendant */}
      <mesh position={[0, 0.165, 0.042]} rotation={[0.35, 0, 0]}>
        <torusGeometry args={[0.052, 0.0045, 8, 22]} />
        <meshStandardMaterial color={metalColor} roughness={0.14} metalness={0.95} />
      </mesh>
      <mesh position={[0, 0.116, 0.068]}>
        <octahedronGeometry args={[0.014, 0]} />
        <meshPhysicalMaterial color={gemColor} roughness={0.04} metalness={0.1} clearcoat={1} />
      </mesh>
    </group>
  );
}

function MiniLuxuryWatchOnPillow({
  position,
  rotationY = 0,
  caseColor = '#e6be74',
  dialColor = '#16263d',
  strapColor = '#382419'
}: {
  position: [number, number, number];
  rotationY?: number;
  caseColor?: string;
  dialColor?: string;
  strapColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Cream leather C-cushion pillow */}
      <mesh position={[0, 0.028, 0]} castShadow>
        <boxGeometry args={[0.074, 0.052, 0.082]} />
        <meshStandardMaterial color="#f3ead8" roughness={0.62} />
      </mesh>
      {/* Watch strap wrapped around cushion */}
      <mesh position={[0, 0.030, 0]}>
        <boxGeometry args={[0.028, 0.058, 0.086]} />
        <meshStandardMaterial color={strapColor} roughness={0.42} metalness={strapColor === caseColor ? 0.88 : 0.1} />
      </mesh>
      {/* Polished watch bezel & dial */}
      <mesh position={[0, 0.058, 0.012]} rotation={[0.35, 0, 0]}>
        <cylinderGeometry args={[0.024, 0.024, 0.010, 18]} />
        <meshStandardMaterial color={caseColor} roughness={0.14} metalness={0.94} />
      </mesh>
      <mesh position={[0, 0.063, 0.014]} rotation={[0.35, 0, 0]}>
        <cylinderGeometry args={[0.019, 0.019, 0.004, 18]} />
        <meshStandardMaterial color={dialColor} roughness={0.2} metalness={0.4} />
      </mesh>
    </group>
  );
}

function MiniDesignerEyewear({
  position,
  rotationY = 0,
  frameColor = '#4d2e18',
  lensColor = '#231f20'
}: {
  position: [number, number, number];
  rotationY?: number;
  frameColor?: string;
  lensColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[-0.036, 0.018, 0]}>
        <boxGeometry args={[0.052, 0.032, 0.008]} />
        <meshStandardMaterial color={lensColor} roughness={0.15} metalness={0.35} />
      </mesh>
      <mesh position={[0.036, 0.018, 0]}>
        <boxGeometry args={[0.052, 0.032, 0.008]} />
        <meshStandardMaterial color={lensColor} roughness={0.15} metalness={0.35} />
      </mesh>
      <mesh position={[0, 0.024, 0]}>
        <boxGeometry args={[0.135, 0.006, 0.010]} />
        <meshStandardMaterial color={frameColor} roughness={0.24} metalness={0.72} />
      </mesh>
    </group>
  );
}

/* ============================================================================
   INTERACTIVE CLICKABLE CATALOG ITEM SHOWCASE SPOT
   ============================================================================ */

export function InteractiveBoutiqueProductSpot({
  item,
  position,
  rotationY = 0,
  isSelected,
  accentColor,
  onSelect,
  worldPosition
}: {
  item: CatalogItem;
  position: [number, number, number];
  rotationY?: number;
  isSelected: boolean;
  accentColor: string;
  onSelect: (item: CatalogItem) => void;
  worldPosition?: [number, number, number];
}) {
  const [hovered, setHovered] = useState(false);
  const id = item.id;

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (useGameStore.getState().carBoardingState !== 'outside') return;
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (useGameStore.getState().carBoardingState !== 'outside') return;
        onSelect(item);
      }}
    >
      {/* Crisp acrylic / brushed-gold riser */}
      <mesh position={[0, 0.018, 0]} receiveShadow>
        <boxGeometry args={[0.38, 0.036, 0.32]} />
        <meshStandardMaterial
          color={hovered || isSelected ? accentColor : '#ffffff'}
          roughness={0.22}
          metalness={0.18}
        />
      </mesh>

      {/* Render matching 3D hero item */}
      <group position={[0, 0.038, 0]} scale={hovered || isSelected ? 1.12 : 1.0}>
        {id.includes('bag') || id.includes('clutch') || id.includes('tote') ? (
          <MiniStructuredHandbag position={[0, 0, 0]} color={item.colorHex} scale={1.22} />
        ) : item.slot === 'shoes' ? (
          <MiniHighHeelPair position={[0, 0, 0]} color={item.colorHex} />
        ) : id.includes('watch') ? (
          <MiniLuxuryWatchOnPillow
            position={[0, 0, 0]}
            caseColor={item.colorHex}
            dialColor={id.includes('emerald') ? '#0d4a38' : '#182438'}
            strapColor={id.includes('leather') ? '#3a2316' : item.colorHex}
          />
        ) : id.includes('glasses') || id.includes('eyewear') ? (
          <MiniDesignerEyewear position={[0, 0.02, 0]} frameColor={item.colorHex} />
        ) : (
          <VelvetNecklaceBust
            position={[0, 0, 0]}
            bustColor={id.includes('pearl') ? '#8c1824' : '#1a1c22'}
            metalColor={item.colorHex}
          />
        )}
      </group>

      {/* Floating subtle price & name plaque */}
      <group position={[0, 0.34, 0]}>
        <mesh>
          <planeGeometry args={[0.48, 0.11]} />
          <meshBasicMaterial
            color={hovered || isSelected ? accentColor : '#1d1f26'}
            transparent
            opacity={0.86}
          />
        </mesh>
        <Text
          position={[0, 0.02, 0.006]}
          fontSize={0.032}
          fontWeight={700}
          color="#ffffff"
          maxWidth={0.44}
          anchorX="center"
          anchorY="middle"
        >
          {item.name}
        </Text>
        <Text
          position={[0, -0.026, 0.006]}
          fontSize={0.028}
          fontWeight={700}
          color="#ffe29a"
          anchorX="center"
          anchorY="middle"
        >
          {`${item.price.toLocaleString('vi-VN')}₫ · Chạm thử`}
        </Text>
      </group>

      <CloseUpProductTextureEasel
        item={item}
        worldPosition={worldPosition ?? position}
        localOffset={[0, 0.68, -0.06]}
        accentColor={accentColor}
        width={0.44}
        height={0.48}
      />
    </group>
  );
}

/* ============================================================================
   1. GIÀY DÉP & TÚI XÁCH BOUTIQUE (Ô 12 · 1:1 World Space)
   ============================================================================ */

export function VascaraBoutiqueInterior({
  shop,
  env,
  shopItems,
  selectedItemId,
  onSelectProduct
}: {
  shop: ShopZoneConfig;
  env: THREE.Texture;
  shopItems: CatalogItem[];
  selectedItemId: string | null;
  onSelectProduct: (item: CatalogItem) => void;
}) {
  const { downConeAlpha, softRadialAlpha } = useRetailLightingAlphaTextures();
  const openShopCatalog = useGameStore((s) => s.openShopCatalog);

  // 1. Stylized Designer Boutique Floor (warm cream travertine + organic sweeping champagne-gold & blush-sand terrazzo arcs)
  const stylizedFloorTex = useMemo(() => {
    const tex = mallTexture(1024, 1024, (ctx) => {
      // Base luminous warm ivory travertine stone
      const base = ctx.createLinearGradient(0, 0, 1024, 1024);
      base.addColorStop(0, '#f8f4ed');
      base.addColorStop(0.5, '#f2ebe0');
      base.addColorStop(1, '#ede3d5');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 1024, 1024);

      // Subtle architectural terrazzo stone grid & veins
      ctx.strokeStyle = 'rgba(182, 166, 146, 0.22)';
      ctx.lineWidth = 2;
      for (let g = 128; g < 1024; g += 128) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, 1024);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(1024, g);
        ctx.stroke();
      }

      // Stylized sweeping curved sand-blush & warm-taupe organic floor zones
      ctx.fillStyle = 'rgba(229, 211, 194, 0.52)';
      ctx.beginPath();
      ctx.ellipse(290, 340, 250, 185, -0.22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(235, 222, 212, 0.62)';
      ctx.beginPath();
      ctx.ellipse(735, 625, 240, 290, 0.18, 0, Math.PI * 2);
      ctx.fill();

      // Arch-shaped designer runway inlay pointing from North entrance toward Sales Bar & Mirror
      ctx.fillStyle = 'rgba(246, 236, 226, 0.72)';
      ctx.beginPath();
      ctx.arc(512, 512, 310, 0, Math.PI * 2);
      ctx.fill();

      // Fine terrazzo mineral flecks
      for (let i = 0; i < 1600; i++) {
        const fx = (i * 397.3) % 1024;
        const fy = (i * 613.7) % 1024;
        const r = 1.1 + (i % 3) * 0.7;
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(202, 164, 118, 0.16)'
            : i % 3 === 1
              ? 'rgba(255, 255, 255, 0.34)'
              : 'rgba(155, 134, 116, 0.12)';
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Double brushed champagne-gold brass inlay ribbon lines curving gracefully across floor
      ctx.strokeStyle = '#cfa963';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(512, 512, 310, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#d8b674';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(48, 220);
      ctx.bezierCurveTo(320, 110, 680, 390, 976, 240);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(48, 810);
      ctx.bezierCurveTo(340, 670, 690, 910, 976, 760);
      ctx.stroke();

      // Outer boutique brass border frame
      ctx.strokeStyle = '#c8a056';
      ctx.lineWidth = 8;
      ctx.strokeRect(22, 22, 980, 980);
    });
    tex.anisotropy = 4;
    return tex;
  }, []);

  // White painted oak wood grain texture for open-through arched shelving frames
  const whiteWoodMaps = useMemo(
    () =>
      createRetailWoodMaps({
        tones: ['#faf7f2', '#f4efe7', '#fbf9f5'],
        grainLight: 'rgba(255,255,255,0.45)',
        grainDark: 'rgba(198,188,174,0.22)',
        repeatX: 2,
        repeatY: 2
      }),
    []
  );

  useEffect(() => {
    return () => {
      stylizedFloorTex.dispose();
      whiteWoodMaps.colorMap.dispose();
      whiteWoodMaps.bumpMap.dispose();
    };
  }, [stylizedFloorTex, whiteWoodMaps]);

  // 1:1 World Space Bounds: Ô 12 X ∈ [-28.0, -13.0], Z ∈ [33.5, 48.5] (15m × 15m)
  const centerX = -20.5;
  const centerZ = 41.0;
  const shopW = 15.0;
  const shopD = 15.0;

  // Dense warm-white gallery LED downlights spanning the 15m × 15m boutique
  const ceilingDownlights: Array<[number, number]> = useMemo(
    () => [
      [-26.0, 35.6], [-22.3, 35.6], [-18.7, 35.6], [-15.0, 35.6],
      [-26.0, 39.2], [-22.3, 39.2], [-18.7, 39.2], [-15.0, 39.2],
      [-26.0, 42.8], [-22.3, 42.8], [-18.7, 42.8], [-15.0, 42.8],
      [-26.0, 46.4], [-22.3, 46.4], [-18.7, 46.4], [-15.0, 46.4]
    ],
    []
  );

  // 8 Open-Through Rounded-Arch White Wood Shelving Units with randomized 2D dimensions (width × height)
  // ZERO solid back wall — completely pierced / see-through from front & back!
  const archShelves = useMemo(
    () => [
      { id: 'shoe-arch-1', x: -25.4, z: 36.2, rotY: 0, width: 1.72, height: 2.52, depth: 0.42, shelves: 4, seed: 11 },
      { id: 'shoe-arch-2', x: -22.2, z: 36.9, rotY: 0, width: 1.28, height: 1.98, depth: 0.38, shelves: 3, seed: 23 },
      { id: 'shoe-arch-3', x: -18.4, z: 36.4, rotY: 0, width: 2.04, height: 2.66, depth: 0.44, shelves: 4, seed: 37 },
      { id: 'shoe-arch-4', x: -15.4, z: 38.6, rotY: Math.PI / 2, width: 1.46, height: 2.16, depth: 0.40, shelves: 3, seed: 49 },
      { id: 'shoe-arch-5', x: -23.0, z: 40.2, rotY: Math.PI / 2, width: 1.88, height: 2.42, depth: 0.42, shelves: 4, seed: 61 },
      { id: 'shoe-arch-6', x: -25.2, z: 46.4, rotY: 0, width: 2.16, height: 2.78, depth: 0.44, shelves: 5, seed: 73 },
      { id: 'shoe-arch-7', x: -20.8, z: 46.7, rotY: 0, width: 1.56, height: 2.26, depth: 0.40, shelves: 4, seed: 85 },
      { id: 'shoe-arch-8', x: -15.6, z: 46.3, rotY: 0, width: 1.84, height: 2.58, depth: 0.42, shelves: 4, seed: 97 }
    ],
    []
  );

  // Interactive world spots placed directly on the open-through arch shelves for clicking & adding to try-on / cart
  const interactiveSpots: Array<[number, number, number, number]> = useMemo(
    () => [
      [-18.9, 1.05, 36.4, Math.PI],
      [-17.9, 1.05, 36.4, Math.PI],
      [-25.4, 1.02, 36.2, Math.PI],
      [-22.2, 0.96, 36.9, Math.PI],
      [-23.0, 1.04, 40.2, -Math.PI / 2],
      [-15.4, 0.98, 38.6, -Math.PI / 2],
      [-20.8, 1.02, 46.7, Math.PI],
      [-15.6, 1.04, 46.3, Math.PI]
    ],
    []
  );

  const handleOpenShoesCatalog = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    openShopCatalog('shoes');
  };

  return (
    <group name="giayDepTuiXachBoutiqueInterior">
      {/* Consolidated bright warm boutique accent lighting */}
      <pointLight position={[-19.8, 3.85, 41.8]} color="#fff5e6" intensity={3.4} distance={22} decay={2} />

      {/* 1. Stylized Designer Travertine & Champagne-Gold Inlay Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, 0.008, centerZ]} receiveShadow>
        <planeGeometry args={[shopW, shopD]} />
        <meshStandardMaterial
          color="#ffffff"
          map={stylizedFloorTex}
          roughness={0.22}
          metalness={0.08}
          envMap={env}
          envMapIntensity={0.72}
        />
      </mesh>

      {/* 2. Architectural White Boutique Ceiling + Circular Champagne-Gold LED Feature Ring + Downlight Grid */}
      <group name="shoesArchitecturalCeiling">
        <mesh position={[centerX, 4.66, centerZ]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[shopW, shopD]} />
          <meshStandardMaterial
            color="#faf7f2"
            emissive="#f4ede3"
            emissiveIntensity={0.26}
            roughness={0.56}
          />
        </mesh>
        {/* Sculpted central floating oval LED halo over the boutique runway */}
        <mesh position={[centerX, 4.58, centerZ]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[3.4, 0.055, 10, 48]} />
          <meshStandardMaterial color="#fff8ea" emissive="#ffe5b4" emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
        <mesh position={[centerX, 4.61, centerZ]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[3.52, 0.032, 8, 48]} />
          <meshStandardMaterial color="#d4af68" metalness={0.86} roughness={0.22} />
        </mesh>
        {/* Clean perimeter ceiling champagne-gold trim frame (360° open-plan boutique with zero partition walls) */}
        <mesh position={[centerX, 4.61, 48.35]}>
          <boxGeometry args={[14.8, 0.04, 0.08]} />
          <meshStandardMaterial color="#d4af68" metalness={0.82} roughness={0.26} />
        </mesh>
        <mesh position={[-27.88, 4.61, centerZ]}>
          <boxGeometry args={[0.08, 0.04, 14.8]} />
          <meshStandardMaterial color="#d4af68" metalness={0.82} roughness={0.26} />
        </mesh>
        <RetailCeilingDownlightGrid
          ceilingY={4.64}
          positions={ceilingDownlights}
          coneAlpha={downConeAlpha}
          poolAlpha={softRadialAlpha}
          bezelColor="#e4dfd7"
          emissiveColor="#fffaf0"
          coneColor="#fff4e0"
          coneLength={2.95}
          coneOpacity={0.058}
          floorPoolY={0.013}
          floorPoolOpacity={0.075}
        />
      </group>

      {/* 3. Overhead Boutique Signboard — "GIÀY DÉP & TÚI XÁCH" along North Open Frontage (Z = 33.62) */}
      <group position={[centerX, 4.18, 33.62]}>
        <mesh>
          <boxGeometry args={[14.8, 0.88, 0.14]} />
          <meshStandardMaterial color="#fbf8f3" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.44, 0]}>
          <boxGeometry args={[14.84, 0.045, 0.16]} />
          <meshStandardMaterial color="#d4af68" metalness={0.88} roughness={0.20} />
        </mesh>
        <mesh position={[0, -0.44, 0]}>
          <boxGeometry args={[14.84, 0.045, 0.16]} />
          <meshStandardMaterial color="#d4af68" metalness={0.88} roughness={0.20} />
        </mesh>
        {/* Front (facing North -Z toward concourse) */}
        <Text
          position={[0, 0.09, -0.085]}
          rotation={[0, Math.PI, 0]}
          fontSize={0.36}
          fontWeight={700}
          color="#2c2420"
          anchorX="center"
          anchorY="middle"
        >
          GIÀY DÉP · TÚI XÁCH · MŨ NÓN
        </Text>
        <Text
          position={[0, -0.22, -0.085]}
          rotation={[0, Math.PI, 0]}
          fontSize={0.135}
          fontWeight={600}
          color="#b2853c"
          anchorX="center"
          anchorY="middle"
        >
          FOOTWEAR · BOOTS · HANDBAGS · FASHION HATS BOUTIQUE
        </Text>
        {/* Inner/Back face (facing South +Z into shop): Blended luxury illustration + shop name */}
        <ShopSignboardBackPanel
          photoUrl={PHOTO_ASSETS.vascaraLuxury}
          shopName="GIÀY DÉP · TÚI XÁCH · MŨ NÓN"
          subtitle="FOOTWEAR · BOOTS · HANDBAGS · FASHION HATS"
          width={14.5}
          height={0.82}
          position={[0, 0, 0.082]}
          rotation={[0, 0, 0]}
          accentColor="#f5d07a"
          tintColor="#211713"
        />
      </group>

      {/* 4. FOUR LUXURY FEMALE FASHION MANNEQUIN PEDESTALS (mặc váy, xách túi, đi giày, đội mũ đẹp — 360° open boutique!) */}
      {(
        [
          {
            id: 'vascara-mannequin-1',
            pos: [-26.55, 0, 39.2] as [number, number, number],
            rotY: Math.PI * 0.42,
            dressColor: '#efe4d4',
            sashColor: '#b98b44',
            bagColor: '#8f4c2c',
            shoeColor: '#d9bfa3',
            hatStyle: 'wide_brim' as const,
            hatColor: '#e8d4ad',
            hatRibbon: '#3f281c'
          },
          {
            id: 'vascara-mannequin-2',
            pos: [-14.35, 0, 35.15] as [number, number, number],
            rotY: -Math.PI * 0.72,
            dressColor: '#a61b34',
            sashColor: '#e6c678',
            bagColor: '#f6efe4',
            shoeColor: '#9e172c',
            hatStyle: 'beret' as const,
            hatColor: '#9c1a2e',
            hatRibbon: '#e6c678'
          },
          {
            id: 'vascara-mannequin-3',
            pos: [-17.2, 0, 39.2] as [number, number, number],
            rotY: -Math.PI * 0.22,
            dressColor: '#dfa5b0',
            sashColor: '#ffffff',
            bagColor: '#c95c78',
            shoeColor: '#e5c6b3',
            hatStyle: 'bucket' as const,
            hatColor: '#f2cad3',
            hatRibbon: '#a64d62'
          },
          {
            id: 'vascara-mannequin-4',
            pos: [-14.35, 0, 42.9] as [number, number, number],
            rotY: -Math.PI * 0.62,
            dressColor: '#1f2e4d',
            sashColor: '#d8b468',
            bagColor: '#8d1f30',
            shoeColor: '#181a20',
            hatStyle: 'fedora' as const,
            hatColor: '#e7dcc8',
            hatRibbon: '#b88f44'
          }
        ] as const
      ).map((m) => (
        <group key={m.id}>
          <SoftContactShadow
            position={[m.pos[0], 0.011, m.pos[2]]}
            width={1.18}
            depth={1.18}
            opacity={0.28}
            alphaMap={softRadialAlpha}
          />
          <VascaraFemaleMannequinPedestal
            position={m.pos}
            rotationY={m.rotY}
            dressColor={m.dressColor}
            sashColor={m.sashColor}
            bagColor={m.bagColor}
            shoeColor={m.shoeColor}
            hatStyle={m.hatStyle}
            hatColor={m.hatColor}
            hatRibbon={m.hatRibbon}
            onClick={handleOpenShoesCatalog}
          />
        </group>
      ))}

      {/* 5. EIGHT OPEN-THROUGH ARCHED WHITE WOOD SHELVING UNITS (tủ kệ bo tròn trên đầu, đục thông, khung gỗ trắng, kích thước 2 chiều ngẫu nhiên!) */}
      {archShelves.map((shelf) => (
        <group key={shelf.id}>
          <SoftContactShadow
            position={[shelf.x, 0.011, shelf.z]}
            width={shelf.rotY === 0 ? shelf.width + 0.35 : shelf.depth + 0.35}
            depth={shelf.rotY === 0 ? shelf.depth + 0.35 : shelf.width + 0.35}
            opacity={0.24}
            alphaMap={softRadialAlpha}
          />
          <OpenArchWhiteWoodShelf
            position={[shelf.x, 0, shelf.z]}
            rotationY={shelf.rotY}
            width={shelf.width}
            height={shelf.height}
            depth={shelf.depth}
            shelfCount={shelf.shelves}
            seed={shelf.seed}
            woodMaps={whiteWoodMaps}
            onClickShelf={handleOpenShoesCatalog}
          />
        </group>
      ))}

      {/* Clickable Shelf Info Plaques — Giày Dép / Túi Xách / Mũ Nón */}
      <ShopZoneInfoPlaque
        position={[-25.4, 0.72, 35.92]}
        rotation={[0, Math.PI, 0]}
        title="GIÀY DÉP & BOOTS"
        subtitle="Bấm mở kệ Giày Dép"
        accentColor="#b45309"
        onClick={() => openShopCatalog('shoes', { groupId: 'giay-dep', groupLabel: 'GIÀY DÉP NỮ' })}
      />
      <ShopZoneInfoPlaque
        position={[-18.4, 0.72, 36.12]}
        rotation={[0, Math.PI, 0]}
        title="TÚI XÁCH DA CAO CẤP"
        subtitle="Bấm mở kệ Túi Xách"
        accentColor="#be123c"
        onClick={() => openShopCatalog('shoes', { groupId: 'tui-xach', groupLabel: 'TÚI XÁCH THỜI TRANG' })}
      />
      <ShopZoneInfoPlaque
        position={[-15.65, 0.72, 38.6]}
        rotation={[0, -Math.PI / 2, 0]}
        title="MŨ NÓN THỜI TRANG"
        subtitle="Bấm mở kệ Mũ Nón"
        accentColor="#0f766e"
        onClick={() => openShopCatalog('shoes', { groupId: 'mu-non', groupLabel: 'MŨ NÓN THỜI TRANG' })}
      />

      {/* Interactive Catalog Product Spots resting directly on the open-through white wood shelves */}
      {shopItems.slice(0, interactiveSpots.length).map((item, idx) => {
        const spot = interactiveSpots[idx];
        return (
          <InteractiveBoutiqueProductSpot
            key={item.id}
            item={item}
            position={[spot[0], spot[1], spot[2]]}
            worldPosition={[spot[0], spot[1], spot[2]]}
            rotationY={spot[3]}
            isSelected={selectedItemId === item.id}
            accentColor="#c99b44"
            onSelect={onSelectProduct}
          />
        );
      })}

      {/* 6. SCULPTED FLUTED WHITE-WOOD & GOLD SALES BAR COUNTER + ANIMATED STAFF NPC (quầy bar nhân viên bán hàng!) */}
      <SoftContactShadow position={[-18.4, 0.011, 42.3]} width={3.25} depth={1.25} opacity={0.28} alphaMap={softRadialAlpha} />
      <group
        name="shoesSalesBarCounter"
        position={[-18.4, 0, 42.3]}
        onClick={handleOpenShoesCatalog}
      >
        {/* Warm LED underglow kick-plate */}
        <mesh position={[0, 0.035, 0]}>
          <boxGeometry args={[2.76, 0.07, 0.72]} />
          <meshStandardMaterial color="#fff3cf" emissive="#ffd98a" emissiveIntensity={1.65} toneMapped={false} />
        </mesh>
        {/* Main sculpted white matte lacquer bar body */}
        <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.52, 0.92, 0.80]} />
          <meshPhysicalMaterial color="#faf8f5" roughness={0.24} clearcoat={0.42} />
        </mesh>
        {/* Rounded pill end-caps for modern boutique bar silhouette */}
        {([-1.26, 1.26] as const).map((ex, ei) => (
          <mesh key={`bar-cap-${ei}`} position={[ex, 0.52, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.40, 0.40, 0.92, 20]} />
            <meshPhysicalMaterial color="#faf8f5" roughness={0.24} clearcoat={0.42} />
          </mesh>
        ))}
        {/* Vertical fluted white-wood architectural slats across front (-Z) bar facade */}
        {Array.from({ length: 19 }).map((_, fi) => (
          <mesh key={`flute-${fi}`} position={[-1.17 + fi * 0.13, 0.52, -0.405]} castShadow>
            <cylinderGeometry args={[0.026, 0.026, 0.88, 8]} />
            <meshStandardMaterial color="#f0ebe2" roughness={0.36} />
          </mesh>
        ))}
        {/* Brushed champagne-gold mid-trim & base plinth accent */}
        <mesh position={[0, 0.10, -0.415]}>
          <boxGeometry args={[2.56, 0.05, 0.03]} />
          <meshStandardMaterial color="#d4af68" metalness={0.88} roughness={0.20} />
        </mesh>
        <mesh position={[0, 0.99, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.58, 0.06, 0.86]} />
          <meshPhysicalMaterial color="#f6f1e8" roughness={0.16} clearcoat={0.7} />
        </mesh>
        {([-1.29, 1.29] as const).map((ex, ei) => (
          <mesh key={`top-cap-${ei}`} position={[ex, 0.99, 0]} castShadow>
            <cylinderGeometry args={[0.43, 0.43, 0.06, 20]} />
            <meshPhysicalMaterial color="#f6f1e8" roughness={0.16} clearcoat={0.7} />
          </mesh>
        ))}
        {/* Gold front emblem plate */}
        <mesh position={[0, 0.58, -0.43]}>
          <boxGeometry args={[1.42, 0.24, 0.025]} />
          <meshStandardMaterial color="#d4af68" metalness={0.86} roughness={0.22} />
        </mesh>
        <Text
          position={[0, 0.58, -0.448]}
          rotation={[0, Math.PI, 0]}
          fontSize={0.078}
          fontWeight={700}
          color="#2a211b"
          anchorX="center"
          anchorY="middle"
        >
          GIÀY DÉP · TÚI XÁCH · MŨ NÓN
        </Text>

        {/* POS Touchscreen Register, Card Terminal, Flower Vase & Branded Gift Bags atop Bar */}
        <group position={[-0.58, 1.02, 0.05]}>
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[0.06, 0.24, 0.08]} />
            <meshStandardMaterial color="#272b33" metalness={0.65} roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.26, 0.02]} rotation={[0.25, 0, 0]} castShadow>
            <boxGeometry args={[0.36, 0.24, 0.032]} />
            <meshStandardMaterial color="#1e232c" roughness={0.28} metalness={0.45} />
          </mesh>
          <mesh position={[0, 0.26, 0.038]} rotation={[0.25, 0, 0]}>
            <planeGeometry args={[0.32, 0.20]} />
            <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={0.65} />
          </mesh>
        </group>
        {/* Tabletop Jewelry/Clutch Velvet Presentation Tray */}
        <mesh position={[0.12, 1.03, -0.14]} castShadow>
          <boxGeometry args={[0.46, 0.028, 0.30]} />
          <meshStandardMaterial color="#eadccf" roughness={0.72} />
        </mesh>
        <MiniStructuredHandbag position={[0.12, 1.045, -0.14]} rotationY={Math.PI} color="#b91c2e" scale={0.95} />
        {/* Ceramic Vase with Cream Floral Sprigs */}
        <group position={[0.96, 1.02, -0.10]}>
          <mesh position={[0, 0.11, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.082, 0.22, 14]} />
            <meshPhysicalMaterial color="#f5efe6" roughness={0.22} clearcoat={0.6} />
          </mesh>
          {([-0.035, 0.0, 0.04] as const).map((bx, bi) => (
            <mesh key={bi} position={[bx, 0.28 + (bi % 2) * 0.04, (bi - 1) * 0.025]} castShadow>
              <sphereGeometry args={[0.048, 10, 8]} />
              <meshStandardMaterial color={['#f6d5d9', '#fff6ec', '#e8b5be'][bi]} roughness={0.6} />
            </mesh>
          ))}
        </group>
        {/* Branded Paper Shopping Bags ready on Counter */}
        {([0.62, 0.76] as const).map((bx, bi) => (
          <mesh key={`bag-${bi}`} position={[bx, 1.12, 0.14]} rotation={[0, bi === 0 ? -0.15 : 0.22, 0]} castShadow>
            <boxGeometry args={[0.16, 0.20, 0.08]} />
            <meshStandardMaterial color={bi === 0 ? '#faf5ee' : '#e6cbb2'} roughness={0.48} />
          </mesh>
        ))}
      </group>

      {/* Animated Boutique Sales Staff NPC behind the Bar Counter */}
      <ShoesBoutiqueBarStaffNpc position={[-18.4, 0, 43.22]} rotationY={Math.PI} onInteract={handleOpenShoesCatalog} />

      {/* 7. Plush Round Boucle Try-On Ottomans beside the Spacious Boutique Mirror Lounge */}
      <KnockableShopFixture id="shoes-ottoman-mirror" localPos={[-25.4, 0, 41.9]} worldOffsetX={0} radius={0.52} bumpHeight={0.10}>
        <group>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.40, 0.42, 0.10, 22]} />
            <meshStandardMaterial color="#d4af68" metalness={0.86} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.44, 0.43, 0.34, 24]} />
            <meshStandardMaterial color="#f4ece2" roughness={0.86} />
          </mesh>
        </group>
      </KnockableShopFixture>
      <KnockableShopFixture id="shoes-ottoman-center" localPos={[-19.8, 0, 39.6]} worldOffsetX={0} radius={0.52} bumpHeight={0.10}>
        <group>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.42, 0.44, 0.10, 22]} />
            <meshStandardMaterial color="#d4af68" metalness={0.86} roughness={0.22} />
          </mesh>
          <mesh
            position={[0, 0.26, 0]}
            geometry={getSharedPaddedDiskGeo(0.455, 0.34, 0.045, 24)}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color="#e8d6cb" roughness={0.44} metalness={0.04} />
          </mesh>
        </group>
      </KnockableShopFixture>

      {/* Low Decorative Gold-Trimmed Planter on Far SE Corner with Dark Black Organic Soil & Stems */}
      <group position={[-13.55, 0, 47.7]}>
        <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.26, 0.20, 0.48, 16]} />
          <meshStandardMaterial map={getSubtlePlanterPatternTexture(2, 1)} color="#faf6f0" roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.478, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.255, 0.016, 8, 20]} />
          <meshStandardMaterial color="#d4af68" metalness={0.88} roughness={0.2} />
        </mesh>
        {/* Rich dark black potting soil disc under plant stems */}
        <mesh position={[0, 0.472, 0]} receiveShadow>
          <cylinderGeometry args={[0.242, 0.235, 0.032, 16]} />
          <meshStandardMaterial color="#17110c" roughness={0.96} />
        </mesh>
        {([0, 1, 2, 3, 4] as const).map((li) => {
          const lx = Math.cos(li * 1.25) * 0.12;
          const lz = Math.sin(li * 1.25) * 0.12;
          return (
            <group key={li}>
              <mesh position={[lx * 0.68, 0.56, lz * 0.68]} rotation={[lz * 0.9, 0, -lx * 0.9]}>
                <cylinderGeometry args={[0.012, 0.018, 0.19, 6]} />
                <meshStandardMaterial color="#4a3525" roughness={0.86} />
              </mesh>
              <mesh
                position={[lx, 0.70 + (li % 2) * 0.11, lz]}
                rotation={[0.25, li * 1.25, 0.3]}
                castShadow
              >
                <sphereGeometry args={[0.14, 10, 8]} />
                <meshStandardMaterial color={li % 2 === 0 ? '#4d7c52' : '#659467'} roughness={0.72} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

/**
 * Sculpted Boutique Female Fashion Mannequin on Cream-Travertine & Brushed-Gold Pedestal
 * wearing an A-line midi dress, carrying a structured handbag, wearing heeled shoes, and wearing a fashion hat!
 */
function VascaraFemaleMannequinPedestal({
  position,
  rotationY = 0,
  dressColor,
  sashColor,
  bagColor,
  shoeColor,
  hatStyle,
  hatColor,
  hatRibbon,
  onClick
}: {
  position: [number, number, number];
  rotationY?: number;
  dressColor: string;
  sashColor: string;
  bagColor: string;
  shoeColor: string;
  hatStyle: 'wide_brim' | 'beret' | 'bucket' | 'fedora';
  hatColor: string;
  hatRibbon: string;
  onClick: (e: { stopPropagation: () => void }) => void;
}) {
  const skinMatColor = '#f4ebe1';
  const pedH = 0.24;

  return (
    <group position={position} rotation={[0, rotationY, 0]} onClick={onClick}>
      {/* Circular Luxury Travertine & Champagne-Gold Showcase Pedestal */}
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.45, 0.47, 0.04, 28]} />
        <meshStandardMaterial color="#d4af68" metalness={0.88} roughness={0.20} />
      </mesh>
      <mesh position={[0, pedH * 0.5 + 0.01, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.43, 0.44, pedH - 0.02, 28]} />
        <meshPhysicalMaterial color="#f7f2ea" roughness={0.26} clearcoat={0.45} />
      </mesh>
      {/* Subtle top warm LED accent ring + gold bezel */}
      <mesh position={[0, pedH, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.43, 0.012, 8, 32]} />
        <meshStandardMaterial color="#d9b76a" metalness={0.88} roughness={0.18} />
      </mesh>
      <mesh position={[0, pedH + 0.005, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.37, 0.006, 8, 32]} />
        <meshStandardMaterial color="#fff7e2" emissive="#ffe2a6" emissiveIntensity={1.5} toneMapped={false} />
      </mesh>

      {/* Female Mannequin Figure standing gracefully on pedestal */}
      <group position={[0, pedH, 0]}>
        {/* Sculpted Heels (Left slightly forward runway pose, Right supporting) */}
        {(
          [
            { x: -0.085, z: 0.045, rotY: 0.08 },
            { x: 0.085, z: -0.025, rotY: -0.06 }
          ] as const
        ).map((foot, fi) => (
          <group key={`heel-${fi}`} position={[foot.x, 0, foot.z]} rotation={[0, foot.rotY, 0]}>
            {/* Sculpted pointed toe vamp */}
            <mesh position={[0, 0.036, 0.055]} rotation={[0.18, 0, 0]} scale={[0.85, 0.56, 1.45]} castShadow>
              <sphereGeometry args={[0.046, 14, 12]} />
              <meshPhysicalMaterial color={shoeColor} roughness={0.24} clearcoat={0.62} />
            </mesh>
            {/* Heel counter & stiletto heel post */}
            <mesh position={[0, 0.062, -0.036]} castShadow>
              <cylinderGeometry args={[0.030, 0.026, 0.052, 12]} />
              <meshPhysicalMaterial color={shoeColor} roughness={0.24} clearcoat={0.62} />
            </mesh>
            <mesh position={[0, 0.042, -0.050]} castShadow>
              <cylinderGeometry args={[0.006, 0.004, 0.082, 8]} />
              <meshStandardMaterial color={shoeColor} roughness={0.28} metalness={0.25} />
            </mesh>
            {/* Thin sole */}
            <mesh position={[0, 0.012, 0.035]} rotation={[0.16, 0, 0]}>
              <boxGeometry args={[0.062, 0.012, 0.145]} />
              <meshStandardMaterial color="#2a211d" roughness={0.45} />
            </mesh>
            {/* Ankle strap */}
            <mesh position={[0, 0.098, -0.022]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.032, 0.0045, 8, 16]} />
              <meshStandardMaterial color="#d8b468" metalness={0.86} roughness={0.22} />
            </mesh>
          </group>
        ))}

        {/* Slender Sculpted Legs */}
        <mesh position={[-0.085, 0.43, 0.026]} rotation={[-0.05, 0, 0.02]} castShadow>
          <cylinderGeometry args={[0.052, 0.030, 0.72, 14]} />
          <meshPhysicalMaterial color={skinMatColor} roughness={0.34} clearcoat={0.22} />
        </mesh>
        <mesh position={[0.085, 0.43, -0.015]} rotation={[0.03, 0, -0.02]} castShadow>
          <cylinderGeometry args={[0.052, 0.030, 0.72, 14]} />
          <meshPhysicalMaterial color={skinMatColor} roughness={0.34} clearcoat={0.22} />
        </mesh>

        {/* Chic Flared A-Line Midi Dress Skirt */}
        <mesh position={[0, 0.80, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.135, 0.295, 0.56, 26]} />
          <meshPhysicalMaterial color={dressColor} roughness={0.56} clearcoat={0.12} />
        </mesh>
        {/* Soft draped lower hem pleat flare */}
        <mesh position={[0, 0.54, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.285, 0.022, 10, 28]} />
          <meshStandardMaterial color={dressColor} roughness={0.60} />
        </mesh>

        {/* Cinched Waist Sash / Belt with Gold Buckle */}
        <mesh position={[0, 1.07, 0]} castShadow>
          <cylinderGeometry args={[0.124, 0.132, 0.058, 22]} />
          <meshStandardMaterial color={sashColor} roughness={0.42} />
        </mesh>
        <mesh position={[0, 1.07, 0.128]}>
          <boxGeometry args={[0.044, 0.038, 0.014]} />
          <meshStandardMaterial color="#e0be6d" metalness={0.88} roughness={0.18} />
        </mesh>

        {/* Fitted Sculpted Dress Bodice & Bust */}
        <mesh position={[0, 1.24, 0]} castShadow>
          <cylinderGeometry args={[0.152, 0.118, 0.30, 20]} />
          <meshPhysicalMaterial color={dressColor} roughness={0.54} clearcoat={0.12} />
        </mesh>
        <mesh position={[-0.060, 1.27, 0.068]} scale={[0.92, 0.88, 0.85]}>
          <sphereGeometry args={[0.078, 14, 12]} />
          <meshStandardMaterial color={dressColor} roughness={0.56} />
        </mesh>
        <mesh position={[0.060, 1.27, 0.068]} scale={[0.92, 0.88, 0.85]}>
          <sphereGeometry args={[0.078, 14, 12]} />
          <meshStandardMaterial color={dressColor} roughness={0.56} />
        </mesh>
        {/* Porcelain Upper Chest & Shoulders */}
        <mesh position={[0, 1.385, 0]} scale={[1.25, 0.52, 0.68]} castShadow>
          <sphereGeometry args={[0.135, 18, 12]} />
          <meshPhysicalMaterial color={skinMatColor} roughness={0.30} clearcoat={0.28} />
        </mesh>
        {/* Delicate pearl choker */}
        <mesh position={[0, 1.435, 0.01]} rotation={[Math.PI / 2 + 0.12, 0, 0]}>
          <torusGeometry args={[0.055, 0.008, 8, 20]} />
          <meshPhysicalMaterial color="#fffaf2" roughness={0.15} metalness={0.25} clearcoat={0.9} />
        </mesh>

        {/* Graceful Right Arm poised slightly outward */}
        <group position={[0.175, 1.36, 0]} rotation={[0.08, 0, -0.24]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.032, 0.22, 8, 12]} />
            <meshPhysicalMaterial color={skinMatColor} roughness={0.32} clearcoat={0.24} />
          </mesh>
          <group position={[0, -0.27, 0]} rotation={[-0.22, 0, 0.38]}>
            <mesh position={[0, -0.12, 0]} castShadow>
              <capsuleGeometry args={[0.026, 0.20, 8, 12]} />
              <meshPhysicalMaterial color={skinMatColor} roughness={0.32} clearcoat={0.24} />
            </mesh>
          </group>
        </group>

        {/* Graceful Left Arm bent at elbow carrying a Designer Structured Handbag! */}
        <group position={[-0.175, 1.36, 0]} rotation={[0.12, 0, 0.22]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.032, 0.22, 8, 12]} />
            <meshPhysicalMaterial color={skinMatColor} roughness={0.32} clearcoat={0.24} />
          </mesh>
          <group position={[0, -0.26, 0]} rotation={[-1.08, 0, -0.15]}>
            <mesh position={[0, -0.11, 0]} castShadow>
              <capsuleGeometry args={[0.026, 0.19, 8, 12]} />
              <meshPhysicalMaterial color={skinMatColor} roughness={0.32} clearcoat={0.24} />
            </mesh>
            {/* Structured Designer Handbag hanging gracefully from forearm! */}
            <group position={[-0.02, -0.09, 0.04]} rotation={[1.08, 0.18, 0.12]}>
              {/* Twin curved leather handles looping over forearm */}
              <mesh position={[0, 0.05, 0.022]}>
                <torusGeometry args={[0.062, 0.007, 8, 20, Math.PI]} />
                <meshPhysicalMaterial color={bagColor} roughness={0.32} clearcoat={0.40} />
              </mesh>
              <mesh position={[0, 0.05, -0.022]}>
                <torusGeometry args={[0.062, 0.007, 8, 20, Math.PI]} />
                <meshPhysicalMaterial color={bagColor} roughness={0.32} clearcoat={0.40} />
              </mesh>
              {/* Structured bag body */}
              <mesh position={[0, -0.065, 0]} castShadow>
                <boxGeometry args={[0.20, 0.155, 0.082]} />
                <meshPhysicalMaterial color={bagColor} roughness={0.28} clearcoat={0.45} />
              </mesh>
              {/* Front envelope flap + gold turn-lock clasp */}
              <mesh position={[0, -0.025, 0.043]}>
                <boxGeometry args={[0.192, 0.068, 0.010]} />
                <meshPhysicalMaterial color={bagColor} roughness={0.26} clearcoat={0.48} />
              </mesh>
              <mesh position={[0, -0.056, 0.050]}>
                <boxGeometry args={[0.026, 0.020, 0.010]} />
                <meshStandardMaterial color="#e5c165" metalness={0.92} roughness={0.16} />
              </mesh>
            </group>
          </group>
        </group>

        {/* Slender Neck & Sculpted Fashion Mannequin Head */}
        <mesh position={[0, 1.465, 0]} castShadow>
          <cylinderGeometry args={[0.042, 0.048, 0.11, 14]} />
          <meshPhysicalMaterial color={skinMatColor} roughness={0.30} clearcoat={0.28} />
        </mesh>
        <group position={[0, 1.59, 0.008]} rotation={[-0.04, 0.10, 0.04]}>
          <mesh scale={[0.88, 1.12, 0.96]} castShadow>
            <sphereGeometry args={[0.098, 20, 16]} />
            <meshPhysicalMaterial color={skinMatColor} roughness={0.28} clearcoat={0.30} />
          </mesh>
          {/* Chic sculpted chignon hair silhouette under the hat */}
          <mesh position={[0, -0.01, -0.088]}>
            <sphereGeometry args={[0.046, 12, 10]} />
            <meshStandardMaterial color="#3b2a22" roughness={0.55} />
          </mesh>

          {/* Stylish Women's Hat perched cleanly atop mannequin head */}
          {hatStyle === 'wide_brim' && (
            <group position={[0, 0.072, -0.006]} rotation={[-0.12, 0, -0.06]}>
              <mesh position={[0, -0.004, 0]} castShadow>
                <cylinderGeometry args={[0.105, 0.245, 0.022, 32, 1, true]} />
                <meshStandardMaterial color={hatColor} roughness={0.76} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, -0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.095, 0.244, 32]} />
                <meshStandardMaterial color={hatColor} roughness={0.76} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, 0.042, 0]} castShadow>
                <cylinderGeometry args={[0.088, 0.102, 0.084, 26]} />
                <meshStandardMaterial color={hatColor} roughness={0.74} />
              </mesh>
              <mesh position={[0, 0.014, 0]}>
                <cylinderGeometry args={[0.101, 0.104, 0.022, 26]} />
                <meshStandardMaterial color={hatRibbon} roughness={0.40} />
              </mesh>
              <mesh position={[0.102, 0.014, 0.015]} scale={[0.6, 0.65, 1.3]}>
                <sphereGeometry args={[0.024, 10, 8]} />
                <meshStandardMaterial color={hatRibbon} roughness={0.38} />
              </mesh>
            </group>
          )}
          {hatStyle === 'beret' && (
            <group position={[0.014, 0.082, -0.016]} rotation={[-0.14, 0, -0.22]}>
              <mesh position={[0, -0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.090, 0.012, 10, 28]} />
                <meshStandardMaterial color={hatColor} roughness={0.82} />
              </mesh>
              <mesh position={[0.008, 0.022, -0.006]} scale={[1.22, 0.42, 1.18]} castShadow>
                <sphereGeometry args={[0.108, 24, 16]} />
                <meshStandardMaterial color={hatColor} roughness={0.80} />
              </mesh>
              <mesh position={[0.008, 0.068, -0.006]}>
                <cylinderGeometry args={[0.004, 0.005, 0.018, 8]} />
                <meshStandardMaterial color={hatColor} roughness={0.84} />
              </mesh>
            </group>
          )}
          {hatStyle === 'bucket' && (
            <group position={[0, 0.068, -0.004]} rotation={[-0.08, 0, 0.04]}>
              <mesh position={[0, -0.010, 0]} castShadow>
                <cylinderGeometry args={[0.106, 0.165, 0.056, 28, 1, true]} />
                <meshStandardMaterial color={hatColor} roughness={0.78} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, 0.046, 0]} castShadow>
                <cylinderGeometry args={[0.092, 0.106, 0.082, 26]} />
                <meshStandardMaterial color={hatColor} roughness={0.76} />
              </mesh>
              <mesh position={[0, 0.014, 0]}>
                <cylinderGeometry args={[0.105, 0.108, 0.018, 26]} />
                <meshStandardMaterial color={hatRibbon} roughness={0.48} />
              </mesh>
            </group>
          )}
          {hatStyle === 'fedora' && (
            <group position={[0, 0.072, -0.004]} rotation={[-0.10, 0, -0.05]}>
              <mesh position={[0, -0.002, 0]} scale={[1.0, 0.14, 1.14]} castShadow>
                <cylinderGeometry args={[0.175, 0.180, 0.032, 28]} />
                <meshStandardMaterial color={hatColor} roughness={0.72} />
              </mesh>
              <mesh position={[0, 0.048, 0]} scale={[0.96, 1.0, 1.10]} castShadow>
                <cylinderGeometry args={[0.084, 0.102, 0.098, 24]} />
                <meshStandardMaterial color={hatColor} roughness={0.72} />
              </mesh>
              <mesh position={[0, 0.016, 0]} scale={[0.97, 1.0, 1.11]}>
                <cylinderGeometry args={[0.100, 0.103, 0.022, 24]} />
                <meshStandardMaterial color={hatRibbon} roughness={0.36} metalness={0.35} />
              </mesh>
            </group>
          )}
        </group>
      </group>
    </group>
  );
}

/**
 * Open-Through Rounded-Arch White Wood Shelving Unit ("tủ kệ bo tròn trên đầu, không có tấm vách chắn,
 * đục thông, chỉ có khung gỗ trắng, kích thước 2 chiều ngẫu nhiên") stocked with 3D handbags, heels, sneakers & hats!
 */
function OpenArchWhiteWoodShelf({
  position,
  rotationY = 0,
  width,
  height,
  depth,
  shelfCount = 4,
  seed,
  woodMaps,
  onClickShelf
}: {
  position: [number, number, number];
  rotationY?: number;
  width: number;
  height: number;
  depth: number;
  shelfCount?: number;
  seed: number;
  woodMaps: { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  onClickShelf: (e: { stopPropagation: () => void }) => void;
}) {
  const frameT = 0.085;
  const radiusOut = width * 0.5;
  const radiusIn = Math.max(0.18, radiusOut - frameT);
  const archSpringY = Math.max(0.85, height - radiusOut);

  // True pierced hollow semicircular arch top frame extruded along depth (ZERO backing wall!)
  const archGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, radiusOut, 0, Math.PI, false);
    shape.lineTo(-radiusIn, 0);
    shape.absarc(0, 0, radiusIn, Math.PI, 0, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.010,
      bevelSegments: 2,
      curveSegments: 24
    });
    geo.translate(0, 0, -depth * 0.5);
    geo.computeVertexNormals();
    return geo;
  }, [radiusOut, radiusIn, depth]);

  useEffect(() => () => archGeo.dispose(), [archGeo]);

  // Evenly distribute horizontal open shelves from base up to arch spring line
  const shelfHeights = useMemo(() => {
    const out: number[] = [];
    const usableStart = 0.34;
    const usableEnd = Math.max(usableStart + 0.4, archSpringY - 0.08);
    const count = Math.max(2, shelfCount);
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0.5 : i / (count - 1);
      out.push(usableStart + frac * (usableEnd - usableStart));
    }
    return out;
  }, [archSpringY, shelfCount]);

  const bagPalette = ['#1d1f26', '#b91c2e', '#d6b38b', '#e9c4cc', '#7c4b32', '#f4efe6', '#2e4a59', '#c97b63'];
  const heelPalette = ['#c81d25', '#1b1d24', '#dfc2b0', '#e8b9c6', '#d4af68', '#faf5ee'];
  const hatPalette = ['#e4c7a0', '#23262e', '#d98a9b', '#f2e8dc'];
  const innerSpan = Math.max(0.4, width - frameT * 2);

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      name={`open-arch-wood-shelf-${seed}`}
      onClick={onClickShelf}
    >
      {/* Bottom white wood base beam */}
      <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.11, depth]} />
        <meshStandardMaterial color="#ffffff" map={woodMaps.colorMap} bumpMap={woodMaps.bumpMap} bumpScale={0.005} roughness={0.34} />
      </mesh>
      {/* Left & Right vertical white wood frame posts */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`post-${side}`}
          position={[side * (radiusOut - frameT * 0.5), archSpringY * 0.5, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[frameT, archSpringY, depth]} />
          <meshStandardMaterial color="#ffffff" map={woodMaps.colorMap} bumpMap={woodMaps.bumpMap} bumpScale={0.005} roughness={0.34} />
        </mesh>
      ))}
      {/* Sculpted Hollow Semicircular Arched Top Wood Frame (100% open & see-through!) */}
      <mesh geometry={archGeo} position={[0, archSpringY, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#ffffff" map={woodMaps.colorMap} bumpMap={woodMaps.bumpMap} bumpScale={0.005} roughness={0.32} />
      </mesh>
      {/* Subtle warm-white recessed LED arch strip along inner curve of the arch */}
      <mesh position={[0, archSpringY, 0]}>
        <torusGeometry args={[radiusIn - 0.008, 0.011, 8, 28, Math.PI]} />
        <meshStandardMaterial color="#fff8e6" emissive="#ffe2a8" emissiveIntensity={1.8} toneMapped={false} />
      </mesh>

      {/* Open Horizontal White Wood Shelves + Rich 3D Shoes, Handbags & Fashion Hats (NO backing panel!) */}
      {shelfHeights.map((sy, sIdx) => {
        const slotCount = Math.max(2, Math.floor(innerSpan / 0.42));
        return (
          <group key={`shelf-lvl-${sIdx}`} position={[0, sy, 0]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[innerSpan + 0.02, 0.038, depth - 0.02]} />
              <meshStandardMaterial color="#ffffff" map={woodMaps.colorMap} roughness={0.32} />
            </mesh>
            {/* Subtle under-shelf warm LED strip illuminating products below */}
            <mesh position={[0, -0.022, 0]}>
              <boxGeometry args={[innerSpan - 0.06, 0.008, 0.022]} />
              <meshStandardMaterial color="#fff6df" emissive="#ffdf9e" emissiveIntensity={1.55} toneMapped={false} />
            </mesh>

            {/* Stock each shelf with varied high heels, structured handbags & wide-brim fashion hats */}
            {Array.from({ length: slotCount }).map((_, k) => {
              const sx = -innerSpan * 0.5 + ((k + 0.5) / slotCount) * innerSpan;
              const hash = seed * 13 + sIdx * 7 + k * 5;
              const kind = hash % 3;
              if (kind === 0) {
                return (
                  <MiniStructuredHandbag
                    key={k}
                    position={[sx, 0.02, 0]}
                    rotationY={k % 2 === 0 ? 0.14 : -0.14}
                    color={bagPalette[hash % bagPalette.length]}
                    scale={0.96}
                  />
                );
              }
              if (kind === 1) {
                return (
                  <MiniHighHeelPair
                    key={k}
                    position={[sx, 0.02, 0]}
                    rotationY={k % 2 === 0 ? 0.25 : -0.25}
                    color={heelPalette[hash % heelPalette.length]}
                  />
                );
              }
              // Wide-brim fashion hat or designer sneaker/clutch on top shelves
              const hatCol = hatPalette[hash % hatPalette.length];
              return (
                <group key={k} position={[sx, 0.02, 0]}>
                  <mesh position={[0, 0.05, 0]}>
                    <cylinderGeometry args={[0.012, 0.016, 0.10, 8]} />
                    <meshStandardMaterial color="#d4af68" metalness={0.85} roughness={0.22} />
                  </mesh>
                  <mesh position={[0, 0.105, 0]} castShadow>
                    <cylinderGeometry args={[0.135, 0.145, 0.016, 16]} />
                    <meshStandardMaterial color={hatCol} roughness={0.62} />
                  </mesh>
                  <mesh position={[0, 0.15, 0]} castShadow>
                    <cylinderGeometry args={[0.072, 0.085, 0.082, 14]} />
                    <meshStandardMaterial color={hatCol} roughness={0.62} />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}
    </group>
  );
}

/**
 * Animated Female Boutique Sales Associate behind the "Giày dép & Túi xách" Sales Bar Counter.
 */
function ShoesBoutiqueBarStaffNpc({
  position,
  rotationY,
  onInteract
}: {
  position: [number, number, number];
  rotationY: number;
  onInteract: (e: { stopPropagation: () => void }) => void;
}) {
  const rigRef = useRef<ChibiRigRefs>({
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
      resolveChibiPalette({
        seed: 7421,
        role: 'staff',
        shopId: 'shoes',
        gender: 'female',
        hairStyle: 'low_bun',
        wearHighHeels: true,
        wearMask: false
      }),
    []
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useEffect(() => {
    LIVE_NPC_COLLIDERS.set('shoes_bar_staff_npc', {
      x: position[0],
      z: position[2] + SHOP_SHIFT.southRowDz,
      radius: 0.34,
      isStaff: true
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete('shoes_bar_staff_npc');
    };
  }, [position]);

  useFrame((state) => {
    const rig = rigRef.current;
    const t = state.clock.elapsedTime;
    if (rig.head) {
      rig.head.rotation.y = Math.sin(t * 0.85) * 0.22;
      rig.head.rotation.x = Math.sin(t * 0.55) * 0.05;
    }
    if (rig.torso) {
      rig.torso.position.y = 0.72 + Math.sin(t * 2.1) * 0.008;
    }
    if (rig.rightArm) {
      rig.rightArm.rotation.x = -0.35 + Math.sin(t * 1.4) * 0.10;
      rig.rightArm.rotation.z = -0.14;
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.x = -0.24;
      rig.leftArm.rotation.z = 0.12;
    }
  });

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      name="shoesBoutiqueBarStaffNpc"
      onClick={onInteract}
    >
      <BlenderVrmNpcModel url="/models/npcs/npc18.glb" mode="cashier" seed={7601} heldProp="none" />
    </group>
  );
}

/* ============================================================================
   2. KIM DUNG LUXURY — GOLD, SILVER, FINE JEWELRY & SWISS WATCH SALON ('sports' SW Zone)
      Faithfully crafted from the 3 user reference images:
      - Photo 1: Neoclassical Ivory-Cream & Antique-Gold Grand Jewelry Salon
        (Fluted cream Corinthian columns with gold capitals, stepped circular coffered ceiling
        medallions with 2 grand multi-tier crystal chandeliers, arched dove-grey suede wall niches
        with gold crest moldings & layered diamond necklaces, Calacatta marble floor with inlaid
        antique-gold geometric border, ivory-cream & gold panelled glass pedestal vitrines,
        button-tufted cream velvet salon armchair with dark-wood trim, white-rose floral urns)
      - Photo 2: Modern Brushed-Steel Hexagonal Open-Frame Jewelry Showcase
        (Slate-blue/lavender 3D geometric diamond-faceted back wall, warm under-shelf LED strips,
        mini track spotlights, grey-velvet necklace busts, octagonal plaques, sculpted velvet
        mannequin hands wearing rings & bracelets, T-bar earring stands)
      - Photo 3: "ROLEX — Thế giới đồng hồ" Luxury Watch Feature Billboard Lightbox
        (Deep navy starry bokeh, editorial portrait wearing luxury timepiece behind vertical slats,
        golden 5-point crown, metallic gold ROLEX serif with cyan flare, golden script
        "Thế giới đồng hồ", and 3 glossy luxury watch showcase thumbnails)
   ============================================================================ */

function createGoldPriceBoardTexture(): THREE.CanvasTexture {
  return mallTexture(256, 360, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, 360);
    bg.addColorStop(0, '#1e2230');
    bg.addColorStop(1, '#11141e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 360);
    ctx.strokeStyle = '#e5c165';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 348);

    ctx.fillStyle = '#f8dc8c';
    ctx.font = 'bold 17px serif';
    ctx.textAlign = 'center';
    ctx.fillText('KIM DUNG LUXURY', 128, 34);
    ctx.fillStyle = '#ffd978';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('BẢNG GIÁ VÀNG HÔM NAY', 128, 56);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff5d6';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('LOẠI VÀNG   MUA VÀO   BÁN RA', 16, 86);

    const rows = [
      ['VÀNG SJC', '84.50', '86.50'],
      ['NHẪN 9999', '84.20', '85.80'],
      ['VÀNG 24K', '83.90', '85.40'],
      ['VÀNG 18K', '62.40', '64.90'],
      ['VÀNG 14K', '48.30', '50.80'],
      ['KIM CƯƠNG', '98.00', '104.0']
    ];
    rows.forEach(([kind, buy, sell], idx) => {
      const y = 122 + idx * 35;
      ctx.fillStyle = '#ffe7a0';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(kind, 16, y);
      ctx.fillStyle = '#ff7b7b';
      ctx.fillText(buy, 114, y);
      ctx.fillStyle = '#7bffb5';
      ctx.fillText(sell, 182, y);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8c468';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('CHỨNG NHẬN GIA · BẢO HÀNH TRỌN ĐỜI', 128, 336);
  });
}

/** Procedural 3D geometric diamond-faceted slate-blue/lavender panel texture (Photo 2!) */
function createDiamondTuftedSlateTexture(): THREE.CanvasTexture {
  const tex = mallTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#7b8aa1';
    ctx.fillRect(0, 0, 512, 512);
    const cols = 6;
    const rows = 8;
    const cw = 512 / cols;
    const ch = 512 / rows;

    for (let r = -1; r <= rows; r++) {
      for (let c = -1; c <= cols; c++) {
        const cx = c * cw + (r % 2 === 0 ? 0 : cw * 0.5);
        const cy = r * ch;
        const hw = cw * 0.5;
        const hh = ch;

        // 4 bevelled 3D pyramid facets per diamond tile for crisp light/shadow catching
        // Top-left facet (bright)
        ctx.fillStyle = '#a5b3c8';
        ctx.beginPath();
        ctx.moveTo(cx, cy - hh * 0.5);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx - hw, cy);
        ctx.closePath();
        ctx.fill();

        // Top-right facet (soft lavender-blue)
        ctx.fillStyle = '#8d9cb4';
        ctx.beginPath();
        ctx.moveTo(cx, cy - hh * 0.5);
        ctx.lineTo(cx + hw, cy);
        ctx.lineTo(cx, cy);
        ctx.closePath();
        ctx.fill();

        // Bottom-left facet (cool mid slate)
        ctx.fillStyle = '#6f7e96';
        ctx.beginPath();
        ctx.moveTo(cx - hw, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + hh * 0.5);
        ctx.closePath();
        ctx.fill();

        // Bottom-right facet (deep shadow slate)
        ctx.fillStyle = '#5c6a82';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + hw, cy);
        ctx.lineTo(cx, cy + hh * 0.5);
        ctx.closePath();
        ctx.fill();

        // Crisp subtle facet edge highlight
        ctx.strokeStyle = 'rgba(220,232,248,0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy - hh * 0.5);
        ctx.lineTo(cx + hw, cy);
        ctx.lineTo(cx, cy + hh * 0.5);
        ctx.lineTo(cx - hw, cy);
        ctx.closePath();
        ctx.stroke();
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** High-resolution procedural "ROLEX — Thế giới đồng hồ" Luxury Billboard Texture (Photo 3!) */
function createRolexWorldBillboardTexture(): THREE.CanvasTexture {
  return mallTexture(1024, 512, (ctx) => {
    // 1. Deep midnight navy-blue luxury starry bokeh backdrop
    const bg = ctx.createLinearGradient(0, 0, 1024, 512);
    bg.addColorStop(0, '#040a1a');
    bg.addColorStop(0.45, '#071c45');
    bg.addColorStop(0.85, '#051536');
    bg.addColorStop(1, '#030b20');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    // Ambient blue bokeh orbs
    const bokehOrbs: Array<[number, number, number, string]> = [
      [560, 220, 110, 'rgba(30, 96, 210, 0.18)'],
      [780, 160, 140, 'rgba(42, 118, 240, 0.16)'],
      [900, 340, 120, 'rgba(28, 86, 196, 0.22)'],
      [720, 380, 95, 'rgba(56, 132, 245, 0.15)'],
      [110, 350, 90, 'rgba(36, 98, 215, 0.28)']
    ];
    bokehOrbs.forEach(([bx, by, br, col]) => {
      const rg = ctx.createRadialGradient(bx, by, 4, bx, by, br);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(bx - br, by - br, br * 2, br * 2);
    });

    // Golden starry sparkles scattered on the right navy sky
    for (let i = 0; i < 120; i++) {
      const sx = 460 + ((i * 73.7) % 550);
      const sy = 16 + ((i * 41.3) % 460);
      const sr = 1.0 + (i % 4) * 0.7;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 226, 140, 0.85)' : 'rgba(180, 215, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. LEFT EDITORIAL MODEL PORTRAIT SHOWCASING LUXURY WRISTWATCH (Photo 3 Left Half!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(86, 0, 356, 492);
    ctx.clip();

    // Moody studio grey-taupe portrait backdrop
    const studioBg = ctx.createLinearGradient(86, 0, 442, 492);
    studioBg.addColorStop(0, '#3a3430');
    studioBg.addColorStop(0.55, '#4b4540');
    studioBg.addColorStop(1, '#1d1b1a');
    ctx.fillStyle = studioBg;
    ctx.fillRect(86, 0, 356, 492);

    // Dark hair & sleek black evening dress shoulders
    ctx.fillStyle = '#0e0c0d';
    ctx.beginPath();
    ctx.ellipse(258, 128, 124, 146, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted editorial face & luminous cheekbones
    const skinGrad = ctx.createRadialGradient(248, 118, 18, 258, 134, 112);
    skinGrad.addColorStop(0, '#f8dcc4');
    skinGrad.addColorStop(0.55, '#dfad89');
    skinGrad.addColorStop(1, '#9e6b4c');
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.ellipse(258, 130, 86, 108, 0, 0, Math.PI * 2);
    ctx.fill();

    // Neck & bare shoulder glow
    ctx.fillStyle = '#cf9976';
    ctx.fillRect(216, 214, 84, 100);
    ctx.beginPath();
    ctx.ellipse(145, 310, 68, 76, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Black V-neck evening gown
    ctx.fillStyle = '#0b0b0e';
    ctx.beginPath();
    ctx.moveTo(146, 275);
    ctx.lineTo(258, 492);
    ctx.lineTo(442, 492);
    ctx.lineTo(442, 268);
    ctx.lineTo(356, 252);
    ctx.lineTo(260, 415);
    ctx.closePath();
    ctx.fill();

    // Smoky editorial eyes & brows
    for (const sgn of [-1, 1] as const) {
      const ex = 258 + sgn * 36;
      ctx.strokeStyle = '#1d130f';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(ex - 22, 92);
      ctx.quadraticCurveTo(ex, 82, ex + 22, 92);
      ctx.stroke();

      ctx.fillStyle = '#241812';
      ctx.beginPath();
      ctx.ellipse(ex, 114, 17, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8f2ec';
      ctx.beginPath();
      ctx.ellipse(ex, 114, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b110c';
      ctx.beginPath();
      ctx.arc(ex, 114, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 2, 112, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nose shadow & deep crimson glossy lips
    ctx.strokeStyle = 'rgba(130, 82, 58, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(254, 118);
    ctx.lineTo(250, 162);
    ctx.quadraticCurveTo(258, 168, 266, 162);
    ctx.stroke();

    ctx.fillStyle = '#7e1218';
    ctx.beginPath();
    ctx.ellipse(258, 186, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b4222b';
    ctx.beginPath();
    ctx.ellipse(258, 184, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Raised slender hand & wrist showcasing a luxury rose-gold & obsidian watch!
    const armGrad = ctx.createLinearGradient(168, 195, 290, 440);
    armGrad.addColorStop(0, '#f2cfb4');
    armGrad.addColorStop(1, '#c48d68');
    ctx.fillStyle = armGrad;
    ctx.beginPath();
    ctx.moveTo(182, 152);
    ctx.lineTo(212, 195);
    ctx.lineTo(286, 368);
    ctx.lineTo(234, 412);
    ctx.lineTo(164, 244);
    ctx.closePath();
    ctx.fill();

    // Luxury Watch on Wrist (Rose-Gold Bezel + Black Dial + Metallic Link Bracelet)
    ctx.save();
    ctx.translate(262, 366);
    ctx.rotate(-0.42);
    ctx.strokeStyle = '#d9b072';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(0, 0, 42, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#b97b4c';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5dfb2';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = '#12151c';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f7df9d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(9, -8);
    ctx.moveTo(0, 0);
    ctx.lineTo(-6, -11);
    ctx.stroke();
    ctx.restore();

    // Subtle editorial vertical dark glass divider lines (Photo 3!)
    ctx.fillStyle = 'rgba(4, 10, 26, 0.72)';
    for (const vx of [122, 180, 318, 386]) {
      ctx.fillRect(vx, 0, 4, 492);
    }
    ctx.restore();

    // Geometric overlapping blue, obsidian & gold-orange editorial squares (Photo 3!)
    ctx.fillStyle = '#06122c';
    ctx.fillRect(54, 68, 48, 48);
    ctx.fillStyle = '#d4b494';
    ctx.fillRect(50, 255, 32, 32);
    ctx.fillStyle = '#0b2254';
    ctx.fillRect(82, 355, 100, 142);
    ctx.fillStyle = '#08183c';
    ctx.fillRect(386, 300, 62, 192);
    ctx.fillStyle = '#f28736';
    ctx.fillRect(388, 416, 56, 56);
    ctx.fillStyle = '#10141f';
    ctx.fillRect(374, 160, 36, 36);

    // 3. RIGHT HALF: GOLDEN ROLEX CROWN + METALLIC GOLD "ROLEX" + CYAN FLARE + "Thế giới đồng hồ"
    const rx = 724;

    // 5-Point Golden Crown Emblem
    const crownGrad = ctx.createLinearGradient(rx, 24, rx, 86);
    crownGrad.addColorStop(0, '#fff4bf');
    crownGrad.addColorStop(0.5, '#f2c14e');
    crownGrad.addColorStop(1, '#a8741b');
    ctx.fillStyle = crownGrad;
    ctx.beginPath();
    ctx.moveTo(rx - 22, 80);
    ctx.lineTo(rx - 30, 44);
    ctx.lineTo(rx - 14, 64);
    ctx.lineTo(rx - 12, 34);
    ctx.lineTo(rx - 4, 62);
    ctx.lineTo(rx, 30);
    ctx.lineTo(rx + 4, 62);
    ctx.lineTo(rx + 12, 34);
    ctx.lineTo(rx + 14, 64);
    ctx.lineTo(rx + 30, 44);
    ctx.lineTo(rx + 22, 80);
    ctx.closePath();
    ctx.fill();
    // 5 crown pearl tips
    [
      [-30, 41],
      [-12, 31],
      [0, 27],
      [12, 31],
      [30, 41]
    ].forEach(([dx, py]) => {
      ctx.beginPath();
      ctx.arc(rx + dx, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
    });

    // Metallic Gold Serif "ROLEX"
    const rolexGrad = ctx.createLinearGradient(rx, 92, rx, 134);
    rolexGrad.addColorStop(0, '#fff7cc');
    rolexGrad.addColorStop(0.45, '#e8bc54');
    rolexGrad.addColorStop(0.7, '#9f6e1c');
    rolexGrad.addColorStop(1, '#f7d97e');
    ctx.fillStyle = rolexGrad;
    ctx.font = '900 46px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('R O L E X', rx, 114);

    // Bright cyan-white horizontal optical lens flare beneath ROLEX
    const flare = ctx.createRadialGradient(rx, 136, 2, rx, 136, 98);
    flare.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    flare.addColorStop(0.25, 'rgba(120, 215, 255, 0.72)');
    flare.addColorStop(1, 'rgba(20, 90, 220, 0)');
    ctx.fillStyle = flare;
    ctx.fillRect(rx - 108, 124, 216, 24);

    // Flowing Golden Script "Thế giới đồng hồ"
    const scriptGrad = ctx.createLinearGradient(rx, 188, rx, 274);
    scriptGrad.addColorStop(0, '#ffe49e');
    scriptGrad.addColorStop(0.5, '#f2a93b');
    scriptGrad.addColorStop(1, '#c9761c');
    ctx.fillStyle = scriptGrad;
    ctx.font = 'italic 600 68px Georgia, "Palatino Linotype", serif';
    ctx.fillText('Thế giới đồng hồ', rx, 232);

    // 4. Three Glossy Rounded-Square Luxury Watch Showcase Thumbnails (Photo 3 Bottom Right!)
    const watches: Array<{
      x: number;
      bgA: string;
      bgB: string;
      caseCol: string;
      dialCol: string;
      accent: string;
    }> = [
      { x: 626, bgA: '#161b26', bgB: '#07090e', caseCol: '#d9a468', dialCol: '#1b2944', accent: '#f3d08a' },
      { x: 740, bgA: '#f5d2b0', bgB: '#cf9e72', caseCol: '#dce3ec', dialCol: '#141922', accent: '#ffffff' },
      { x: 854, bgA: '#233246', bgB: '#0e1622', caseCol: '#d7dfe9', dialCol: '#1f4e7a', accent: '#cfe4f8' }
    ];

    watches.forEach((w) => {
      const boxS = 94;
      const bx = w.x - boxS / 2;
      const by = 330;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(bx, by, boxS, boxS, 14);
      ctx.clip();

      const wbg = ctx.createLinearGradient(bx, by, bx + boxS, by + boxS);
      wbg.addColorStop(0, w.bgA);
      wbg.addColorStop(1, w.bgB);
      ctx.fillStyle = wbg;
      ctx.fillRect(bx, by, boxS, boxS);

      // Watch strap top/bottom
      ctx.fillStyle = '#1c1816';
      ctx.fillRect(w.x - 16, by + 4, 32, 86);

      // Metallic bezel & luxury dial
      ctx.fillStyle = w.caseCol;
      ctx.beginPath();
      ctx.arc(w.x, by + 48, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = w.dialCol;
      ctx.beginPath();
      ctx.arc(w.x, by + 48, 27, 0, Math.PI * 2);
      ctx.fill();

      // Sub-dials & hour markers
      ctx.strokeStyle = w.accent;
      ctx.lineWidth = 1.6;
      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(w.x + Math.cos(a) * 20, by + 48 + Math.sin(a) * 20);
        ctx.lineTo(w.x + Math.cos(a) * 25, by + 48 + Math.sin(a) * 25);
        ctx.stroke();
      }
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(w.x, by + 48);
      ctx.lineTo(w.x + 12, by + 38);
      ctx.moveTo(w.x, by + 48);
      ctx.lineTo(w.x - 10, by + 35);
      ctx.stroke();

      // Subtle glossy highlight
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.ellipse(w.x - 10, by + 32, 18, 8, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = 'rgba(255, 224, 152, 0.35)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxS, boxS, 14);
      ctx.stroke();
    });

    // 5. Shimmering Metallic Gold Bottom Bar (Photo 3!)
    const goldBar = ctx.createLinearGradient(0, 496, 1024, 496);
    goldBar.addColorStop(0, '#9a6816');
    goldBar.addColorStop(0.22, '#ffe896');
    goldBar.addColorStop(0.5, '#cf9427');
    goldBar.addColorStop(0.75, '#fff0ad');
    goldBar.addColorStop(1, '#8c5b12');
    ctx.fillStyle = goldBar;
    ctx.fillRect(0, 496, 1024, 16);
  });
}

/** Neoclassical Fluted Cream Corinthian Column with Ornate Antique-Gold Capital & Base (Photo 1!) */
function NeoclassicalCorinthianColumn({
  position,
  height = 4.62,
  radius = 0.22,
  env
}: {
  position: [number, number, number];
  height?: number;
  radius?: number;
  env: THREE.Texture;
}) {
  const shaftH = height - 1.12;
  return (
    <group position={position} name="corinthianColumn">
      {/* Stepped Cream & Gold Plinth Base */}
      <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
        <boxGeometry args={[radius * 2.55, 0.72, radius * 2.55]} />
        <meshStandardMaterial color="#f5efe4" roughness={0.40} />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[radius * 2.75, 0.08, radius * 2.75]} />
        <meshStandardMaterial color="#d9b25a" roughness={0.22} metalness={0.86} envMap={env} />
      </mesh>
      <mesh position={[0, 0.74, 0]}>
        <boxGeometry args={[radius * 2.68, 0.06, radius * 2.68]} />
        <meshStandardMaterial color="#d9b25a" roughness={0.22} metalness={0.88} envMap={env} />
      </mesh>
      {/* Torus Gold Base Molding */}
      <mesh position={[0, 0.81, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius * 1.06, 0.032, 8, 20]} />
        <meshStandardMaterial color="#e2be68" roughness={0.18} metalness={0.92} envMap={env} />
      </mesh>

      {/* Fluted Cream Shaft */}
      <mesh position={[0, 0.82 + shaftH * 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 0.94, radius, shaftH, 16]} />
        <meshStandardMaterial color="#f7f2e8" roughness={0.38} />
      </mesh>
      {/* Raised Classical Fluting Ribs */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * radius * 0.96, 0.82 + shaftH * 0.5, Math.sin(a) * radius * 0.96]}
          >
            <cylinderGeometry args={[0.018, 0.020, shaftH - 0.14, 6]} />
            <meshStandardMaterial color="#ede5d6" roughness={0.44} />
          </mesh>
        );
      })}

      {/* Ornate Antique-Gold Corinthian Capital with Acanthus Leaves & Scrolls */}
      <group position={[0, height - 0.24, 0]}>
        <mesh position={[0, -0.04, 0]}>
          <cylinderGeometry args={[radius * 1.38, radius * 0.95, 0.30, 12]} />
          <meshStandardMaterial color="#d8ae4e" roughness={0.20} metalness={0.90} envMap={env} />
        </mesh>
        {[0, 1, 2, 3].map((ci) => {
          const ca = (ci / 4) * Math.PI * 2 + Math.PI / 4;
          return (
            <mesh
              key={ci}
              position={[Math.cos(ca) * radius * 1.25, 0.08, Math.sin(ca) * radius * 1.25]}
            >
              <sphereGeometry args={[0.068, 8, 8]} />
              <meshStandardMaterial color="#e8c366" roughness={0.16} metalness={0.94} envMap={env} />
            </mesh>
          );
        })}
        <mesh position={[0, 0.16, 0]}>
          <boxGeometry args={[radius * 2.85, 0.09, radius * 2.85]} />
          <meshStandardMaterial color="#e0b95e" roughness={0.20} metalness={0.90} envMap={env} />
        </mesh>
      </group>
    </group>
  );
}

/** Grand Multi-Tier Neoclassical Crystal & Antique-Gold Chandelier inside Coffered Ceiling Dome (Photo 1!) */
function NeoclassicalCrystalChandelier({
  position,
  env
}: {
  position: [number, number, number];
  env: THREE.Texture;
}) {
  return (
    <group position={position} name="kimDungCrystalChandelier">
      {/* Recessed Circular Ceiling Dome Trim + Antique-Gold Floral Frieze Ring */}
      <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.65, 0.075, 10, 36]} />
        <meshStandardMaterial color="#d8b054" roughness={0.22} metalness={0.88} envMap={env} />
      </mesh>
      <mesh position={[0, 0.70, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.56, 0.025, 8, 36]} />
        <meshStandardMaterial color="#fff4d4" emissive="#ffd98a" emissiveIntensity={2.1} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.88, 0.045, 8, 28]} />
        <meshStandardMaterial color="#e2be66" roughness={0.20} metalness={0.90} envMap={env} />
      </mesh>

      {/* Gold Suspension Chain & Center Crystal Stem */}
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[0.022, 0.028, 0.72, 10]} />
        <meshStandardMaterial color="#e5c165" roughness={0.14} metalness={0.95} envMap={env} />
      </mesh>

      {/* Upper Gold Crown Ring + 10 Glowing Candle Sconces */}
      <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.64, 0.022, 8, 28]} />
        <meshStandardMaterial color="#e6c166" roughness={0.14} metalness={0.95} envMap={env} />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        const cx = Math.cos(a) * 0.66;
        const cz = Math.sin(a) * 0.66;
        return (
          <group key={`candle-${i}`} position={[cx, 0.22, cz]}>
            <mesh position={[0, -0.05, 0]}>
              <cylinderGeometry args={[0.022, 0.018, 0.12, 8]} />
              <meshStandardMaterial color="#fffaf0" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.04, 0]}>
              <sphereGeometry args={[0.028, 8, 8]} />
              <meshBasicMaterial color="#fff8dd" toneMapped={false} />
            </mesh>
          </group>
        );
      })}

      {/* 3 Cascading Sparkling Crystal Drop Tiers + Bottom Crystal Finial */}
      {[
        { r: 0.60, y: 0.02, count: 16, h: 0.26 },
        { r: 0.42, y: -0.14, count: 12, h: 0.24 },
        { r: 0.22, y: -0.28, count: 8, h: 0.22 }
      ].map((tier, ti) => (
        <group key={ti} position={[0, tier.y, 0]}>
          {Array.from({ length: tier.count }, (_, i) => {
            const a = (i / tier.count) * Math.PI * 2 + ti * 0.2;
            return (
              <mesh key={i} position={[Math.cos(a) * tier.r, 0, Math.sin(a) * tier.r]}>
                <octahedronGeometry args={[0.026, 0]} />
                <meshPhysicalMaterial
                  color="#ffffff"
                  emissive="#ffedc4"
                  emissiveIntensity={0.62}
                  roughness={0.04}
                  clearcoat={1}
                />
              </mesh>
            );
          })}
        </group>
      ))}
      <mesh position={[0, -0.46, 0]}>
        <octahedronGeometry args={[0.055, 0]} />
        <meshPhysicalMaterial color="#ffffff" emissive="#ffeab8" emissiveIntensity={0.7} roughness={0.04} clearcoat={1} />
      </mesh>
    </group>
  );
}

/** Arched Wall Jewelry Display Niche with Gold Molding, Crown Crest, Multi-Strand Necklace & Ivory Cabinet (Photo 1!) */
function NeoclassicalArchedWallNiche({
  position,
  rotationY = 0,
  env,
  necklaceColor = '#f4d382',
  gemColor = '#ffffff'
}: {
  position: [number, number, number];
  rotationY?: number;
  env: THREE.Texture;
  necklaceColor?: string;
  gemColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} name="neoclassicalArchedNiche">
      {/* Lower Ivory-Cream & Antique-Gold Wainscoting Pedestal Cabinet */}
      <mesh position={[0, 0.50, 0.16]} castShadow receiveShadow>
        <boxGeometry args={[1.66, 1.00, 0.46]} />
        <meshStandardMaterial map={getSubtleCabinetPatternTexture(2, 1)} color="#f5efe4" roughness={0.34} />
      </mesh>
      {/* Cream Marble Top Slab */}
      <mesh position={[0, 1.02, 0.18]} receiveShadow>
        <boxGeometry args={[1.74, 0.045, 0.52]} />
        <meshStandardMaterial color="#faf6ee" roughness={0.22} metalness={0.05} />
      </mesh>
      {/* Gold Molding Panel Frame & Center Rosette Medallion on Front */}
      <mesh position={[0, 0.46, 0.395]}>
        <boxGeometry args={[1.38, 0.62, 0.018]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.20} metalness={0.90} envMap={env} />
      </mesh>
      <mesh position={[0, 0.46, 0.402]}>
        <boxGeometry args={[1.28, 0.52, 0.016]} />
        <meshStandardMaterial color="#efe8da" roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.46, 0.414]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.10, 0.10, 0.022]} />
        <meshStandardMaterial color="#e4bf64" roughness={0.16} metalness={0.94} envMap={env} />
      </mesh>
      {/* Upper Drawer Gold Trim & Knob */}
      <mesh position={[0, 0.88, 0.395]}>
        <boxGeometry args={[1.42, 0.13, 0.016]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.20} metalness={0.90} envMap={env} />
      </mesh>
      <mesh position={[0, 0.88, 0.402]}>
        <boxGeometry args={[1.34, 0.09, 0.015]} />
        <meshStandardMaterial color="#f3ece0" roughness={0.36} />
      </mesh>
      {/* Stepped Antique-Gold Plinth Base */}
      <mesh position={[0, 0.04, 0.16]}>
        <boxGeometry args={[1.72, 0.08, 0.50]} />
        <meshStandardMaterial color="#d5ac4e" roughness={0.22} metalness={0.88} envMap={env} />
      </mesh>

      {/* Recessed Dove-Grey Suede Arched Niche Backing (Y = 1.04..3.52) */}
      <mesh position={[0, 2.02, 0.02]}>
        <planeGeometry args={[1.46, 1.94]} />
        <meshStandardMaterial color="#b2b0ad" roughness={0.86} />
      </mesh>
      <mesh position={[0, 2.98, 0.02]}>
        <circleGeometry args={[0.73, 28, 0, Math.PI]} />
        <meshStandardMaterial color="#b2b0ad" roughness={0.86} />
      </mesh>

      {/* Curved Antique-Gold Arch Molding Frame + Side Pilasters */}
      <mesh position={[-0.75, 2.02, 0.05]}>
        <boxGeometry args={[0.065, 1.96, 0.08]} />
        <meshStandardMaterial color="#dfb85b" roughness={0.18} metalness={0.92} envMap={env} />
      </mesh>
      <mesh position={[0.75, 2.02, 0.05]}>
        <boxGeometry args={[0.065, 1.96, 0.08]} />
        <meshStandardMaterial color="#dfb85b" roughness={0.18} metalness={0.92} envMap={env} />
      </mesh>
      <mesh position={[0, 2.98, 0.05]}>
        <torusGeometry args={[0.75, 0.036, 10, 28, Math.PI]} />
        <meshStandardMaterial color="#dfb85b" roughness={0.18} metalness={0.92} envMap={env} />
      </mesh>
      {/* Ornate Antique-Gold Crown Crest Finial at Arch Apex */}
      <mesh position={[0, 3.78, 0.07]} scale={[1.4, 0.85, 0.6]}>
        <dodecahedronGeometry args={[0.10, 0]} />
        <meshStandardMaterial color="#e5c060" roughness={0.16} metalness={0.95} envMap={env} />
      </mesh>
      {/* Warm Recessed Niche Top Spotlight */}
      <mesh position={[0, 3.63, 0.10]}>
        <sphereGeometry args={[0.045, 10, 8]} />
        <meshBasicMaterial color="#fff8e0" toneMapped={false} />
      </mesh>

      {/* Upper Dramatic Wall-Mounted Ivory Bust with Multi-Strand Diamond/Gold Collar Necklace (Photo 1!) */}
      <group position={[0, 2.52, 0.10]}>
        <mesh scale={[1.15, 1.25, 0.36]} castShadow>
          <cylinderGeometry args={[0.16, 0.25, 0.44, 18]} />
          <meshStandardMaterial color="#faf7f2" roughness={0.72} />
        </mesh>
        {/* 3 Draped Multi-Strand Diamond & Gold Necklaces */}
        {[0.17, 0.22, 0.27].map((nr, ni) => (
          <mesh key={ni} position={[0, 0.14 - ni * 0.05, 0.095]} rotation={[0.22, 0, Math.PI]}>
            <torusGeometry args={[nr, 0.012 - ni * 0.001, 8, 24, Math.PI]} />
            <meshStandardMaterial color={necklaceColor} roughness={0.12} metalness={0.96} envMap={env} />
          </mesh>
        ))}
        <mesh position={[0, -0.18, 0.11]}>
          <octahedronGeometry args={[0.038, 0]} />
          <meshPhysicalMaterial color={gemColor} roughness={0.04} clearcoat={1} />
        </mesh>
      </group>

      {/* Lower Countertop Ivory Necklace Bust + Flanking Earring/Ring Plaques (Photo 1!) */}
      <VelvetNecklaceBust
        position={[0, 1.045, 0.20]}
        bustColor="#f8f5ef"
        metalColor={necklaceColor}
        gemColor={gemColor}
      />
      {([-0.42, 0.42] as const).map((ex, ei) => (
        <group key={ei} position={[ex, 1.13, 0.22]}>
          <mesh rotation={[-0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.14, 0.18, 0.035]} />
            <meshStandardMaterial color="#faf6ee" roughness={0.72} />
          </mesh>
          <mesh position={[0, 0.02, 0.024]}>
            <torusGeometry args={[0.024, 0.006, 8, 16]} />
            <meshStandardMaterial color="#e8c366" roughness={0.12} metalness={0.96} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Neoclassical Ivory-Cream & Antique-Gold Panelled Glass Pedestal Vitrine (Photo 1!) */
function NeoclassicalIvoryGoldVitrine({
  width = 1.18,
  depth = 0.88,
  env,
  mode = 'watches'
}: {
  width?: number;
  depth?: number;
  env: THREE.Texture;
  mode?: 'watches' | 'jewelry';
}) {
  const watchConfigs: Array<[number, number, string, string, string]> = [
    [-0.32, -0.18, '#e6be74', '#16263d', '#382419'],
    [0.0, -0.18, '#dce2ea', '#0f172a', '#dce2ea'],
    [0.32, -0.18, '#e8b396', '#2a181c', '#4a2c20'],
    [-0.32, 0.18, '#dce2ea', '#1e3a5f', '#1c2026'],
    [0.0, 0.18, '#e6be74', '#0d4a38', '#e6be74'],
    [0.32, 0.18, '#e8b396', '#fffaf0', '#6e3f2d']
  ];

  return (
    <group name="neoclassicalIvoryGoldVitrine">
      {/* Stepped Antique-Gold Base Plinth */}
      <mesh position={[0, 0.045, 0]} receiveShadow>
        <boxGeometry args={[width + 0.08, 0.09, depth + 0.08]} />
        <meshStandardMaterial color="#d8ae50" roughness={0.20} metalness={0.90} envMap={env} />
      </mesh>

      {/* Main Ivory-Cream Panelled Pedestal Body */}
      <mesh position={[0, 0.43, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, 0.68, depth]} />
        <meshStandardMaterial map={getSubtleCabinetPatternTexture(2, 1)} color="#f5efe4" roughness={0.34} />
      </mesh>

      {/* Recessed Double Gold Panel Moldings + Center Gold Medallion Rosette on All 4 Sides */}
      {([-1, 1] as const).map((sz) => (
        <group key={`panel-z-${sz}`} position={[0, 0.42, sz * (depth * 0.5 + 0.008)]}>
          <mesh>
            <boxGeometry args={[width - 0.16, 0.48, 0.014]} />
            <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.92} envMap={env} />
          </mesh>
          <mesh position={[0, 0, sz * 0.005]}>
            <boxGeometry args={[width - 0.24, 0.40, 0.012]} />
            <meshStandardMaterial color="#efe8da" roughness={0.38} />
          </mesh>
          <mesh position={[0, 0, sz * 0.014]} rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[0.09, 0.09, 0.016]} />
            <meshStandardMaterial color="#e5c165" roughness={0.15} metalness={0.94} envMap={env} />
          </mesh>
        </group>
      ))}
      {([-1, 1] as const).map((sx) => (
        <group key={`panel-x-${sx}`} position={[sx * (width * 0.5 + 0.008), 0.42, 0]}>
          <mesh>
            <boxGeometry args={[0.014, 0.48, depth - 0.16]} />
            <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.92} envMap={env} />
          </mesh>
          <mesh position={[sx * 0.005, 0, 0]}>
            <boxGeometry args={[0.012, 0.40, depth - 0.24]} />
            <meshStandardMaterial color="#efe8da" roughness={0.38} />
          </mesh>
          <mesh position={[sx * 0.014, 0, 0]} rotation={[Math.PI / 4, 0, 0]}>
            <boxGeometry args={[0.016, 0.09, 0.09]} />
            <meshStandardMaterial color="#e5c165" roughness={0.15} metalness={0.94} envMap={env} />
          </mesh>
        </group>
      ))}

      {/* Upper Gold Cornice Rim & Warm Ivory Suede Display Bed */}
      <mesh position={[0, 0.78, 0]}>
        <boxGeometry args={[width + 0.05, 0.045, depth + 0.05]} />
        <meshStandardMaterial color="#e2bc62" roughness={0.16} metalness={0.94} envMap={env} />
      </mesh>
      <mesh position={[0, 0.815, 0]} receiveShadow>
        <boxGeometry args={[width - 0.08, 0.03, depth - 0.08]} />
        <meshStandardMaterial color="#faf5ea" roughness={0.72} />
      </mesh>

      {/* Interior Jewelry or Swiss Watches */}
      {mode === 'watches' ? (
        watchConfigs.map(([wx, wz, caseCol, dialCol, strapCol], idx) => (
          <MiniLuxuryWatchOnPillow
            key={idx}
            position={[wx, 0.83, wz]}
            rotationY={Math.PI / 2}
            caseColor={caseCol}
            dialColor={dialCol}
            strapColor={strapCol}
          />
        ))
      ) : (
        <group>
          <VelvetNecklaceBust position={[-0.24, 0.83, 0]} rotationY={Math.PI / 2} bustColor="#f8f5ef" metalColor="#f0c869" />
          <VelvetNecklaceBust position={[0.24, 0.83, 0]} rotationY={Math.PI / 2} bustColor="#f8f5ef" metalColor="#e2e8f0" />
          {[-0.28, 0, 0.28].map((rx, ri) => (
            <mesh key={ri} position={[rx, 0.85, 0.24]}>
              <torusGeometry args={[0.022, 0.005, 8, 16]} />
              <meshStandardMaterial color="#f5cf6e" roughness={0.12} metalness={0.96} />
            </mesh>
          ))}
        </group>
      )}

      {/* Sparkling Perimeter LED Edge Light Strips lining the inner glass showcase rim ("đèn led viền tủ chiếu vào trong sản phẩm làm lấp lánh") */}
      {([-1, 1] as const).map((sz) => (
        <mesh key={`v-led-z-${sz}`} position={[0, 1.135, sz * (depth * 0.5 - 0.04)]}>
          <boxGeometry args={[width - 0.08, 0.016, 0.016]} />
          <meshStandardMaterial color="#fff8e1" emissive="#ffe599" emissiveIntensity={2.6} toneMapped={false} />
        </mesh>
      ))}
      {([-1, 1] as const).map((sx) => (
        <mesh key={`v-led-x-${sx}`} position={[sx * (width * 0.5 - 0.04), 1.135, 0]}>
          <boxGeometry args={[0.016, 0.016, depth - 0.08]} />
          <meshStandardMaterial color="#fff8e1" emissive="#ffe599" emissiveIntensity={2.6} toneMapped={false} />
        </mesh>
      ))}

      {/* Illuminated Crystal-Clear Glass Vitrine Hood with Antique-Gold Corner Trim */}
      <mesh position={[0, 0.99, 0]} renderOrder={5}>
        <boxGeometry args={[width - 0.02, 0.34, depth - 0.02]} />
        <meshPhysicalMaterial
          color="#f8fcff"
          transparent
          opacity={0.20}
          roughness={0.04}
          clearcoat={1}
          envMap={env}
          envMapIntensity={1.6}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 1.16, 0]}>
        <boxGeometry args={[width, 0.022, depth]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.16} metalness={0.94} envMap={env} />
      </mesh>

      {/* Tabletop Close-Up Vanity Mirror mounted on top of the vitrine for trying on watches/jewelry! */}
      <group position={[width * 0.34, 1.175, -depth * 0.24]} rotation={[0, Math.PI * 0.25, 0]}>
        <mesh position={[0, 0.012, 0]}>
          <cylinderGeometry args={[0.065, 0.075, 0.022, 14]} />
          <meshStandardMaterial color="#d8b054" roughness={0.22} metalness={0.90} />
        </mesh>
        <mesh position={[0, 0.095, 0]}>
          <cylinderGeometry args={[0.012, 0.014, 0.16, 10]} />
          <meshStandardMaterial color="#d8b054" roughness={0.22} metalness={0.90} />
        </mesh>
        <group position={[0, 0.23, 0]} rotation={[-0.22, 0, 0]}>
          <mesh>
            <boxGeometry args={[0.24, 0.28, 0.018]} />
            <meshStandardMaterial color="#e2bc62" roughness={0.20} metalness={0.92} />
          </mesh>
          <mesh position={[0, 0, 0.012]}>
            <planeGeometry args={[0.21, 0.25]} />
            <meshPhysicalMaterial color="#f0f6ff" roughness={0.03} metalness={0.96} clearcoat={1} envMap={env} envMapIntensity={1.6} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** Sculpted Grey-Velvet Mannequin Hand Display wearing Diamond Rings & Stacked Bracelets (Photo 2!) */
function SculptedVelvetMannequinHand({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Wrist pedestal + stacked crystal & gold bracelets */}
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.036, 0.12, 12]} />
        <meshStandardMaterial color="#a6acb6" roughness={0.84} />
      </mesh>
      {[0.032, 0.056, 0.080].map((by, bi) => (
        <mesh key={bi} position={[0, by, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.034, 0.0065, 8, 18]} />
          <meshStandardMaterial color={bi === 1 ? '#f2ce72' : '#e6eef8'} roughness={0.14} metalness={0.94} />
        </mesh>
      ))}
      {/* Sculpted Palm */}
      <mesh position={[0, 0.145, 0]} scale={[1.1, 1.2, 0.55]} castShadow>
        <sphereGeometry args={[0.034, 12, 10]} />
        <meshStandardMaterial color="#adb3bd" roughness={0.84} />
      </mesh>
      {/* 4 Slender Upward Fingers with Sparkling Rings */}
      {([-0.024, -0.008, 0.008, 0.024] as const).map((fx, fi) => (
        <group key={fi} position={[fx, 0.215 + (fi === 1 || fi === 2 ? 0.012 : 0), 0]}>
          <mesh castShadow>
            <capsuleGeometry args={[0.0065, 0.055, 4, 8]} />
            <meshStandardMaterial color="#b2b8c2" roughness={0.84} />
          </mesh>
          {(fi === 1 || fi === 2) && (
            <group position={[0, -0.012, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.0085, 0.0028, 6, 12]} />
                <meshStandardMaterial color="#f5cf72" roughness={0.12} metalness={0.96} />
              </mesh>
              <mesh position={[0, 0.002, 0.010]}>
                <octahedronGeometry args={[0.007, 0]} />
                <meshPhysicalMaterial color="#ffffff" roughness={0.04} clearcoat={1} />
              </mesh>
            </group>
          )}
        </group>
      ))}
    </group>
  );
}

/** Modern Brushed-Steel Hexagonal Open-Frame Jewelry Showcase with Diamond-Faceted Slate Back Wall (Photo 2!) */
function ModernBrushedSteelHexShowcase({
  position,
  rotationY = 0,
  diamondBackTex,
  env
}: {
  position: [number, number, number];
  rotationY?: number;
  diamondBackTex: THREE.CanvasTexture;
  env: THREE.Texture;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} name="modernBrushedSteelShowcase">
      {/* Recessed Slate-Blue 3D Geometric Diamond-Faceted Back Wall */}
      <mesh position={[0, 1.56, -0.18]} receiveShadow>
        <planeGeometry args={[2.16, 2.98]} />
        <meshStandardMaterial map={diamondBackTex} roughness={0.44} metalness={0.14} />
      </mesh>

      {/* Lower Brushed-Nickel Cabinet Base */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.18, 0.56, 0.42]} />
        <meshStandardMaterial map={getSubtleCabinetPatternTexture(2, 1)} color="#c4cbd4" roughness={0.28} metalness={0.78} envMap={env} />
      </mesh>

      {/* Brushed-Steel Architectural Frame Posts + Beveled Hexagonal Upper Corner Chamfers (Photo 2!) */}
      {([-1.06, 1.06] as const).map((px, pi) => (
        <group key={pi}>
          <mesh position={[px, 1.38, 0]} castShadow>
            <boxGeometry args={[0.085, 2.22, 0.42]} />
            <meshStandardMaterial color="#cfd5de" roughness={0.22} metalness={0.84} envMap={env} />
          </mesh>
          {/* Beveled 45° Hexagonal Top Corner Arm */}
          <mesh
            position={[px * 0.80, 2.74, 0]}
            rotation={[0, 0, pi === 0 ? -0.78 : 0.78]}
            castShadow
          >
            <boxGeometry args={[0.085, 0.72, 0.42]} />
            <meshStandardMaterial color="#cfd5de" roughness={0.22} metalness={0.84} envMap={env} />
          </mesh>
        </group>
      ))}
      {/* Top Horizontal Brushed-Steel Header Beam + 3 Mini Black Track Spotlights */}
      <mesh position={[0, 2.99, 0]} castShadow>
        <boxGeometry args={[1.30, 0.09, 0.42]} />
        <meshStandardMaterial color="#cfd5de" roughness={0.22} metalness={0.84} envMap={env} />
      </mesh>
      {([-0.42, 0, 0.42] as const).map((sx, si) => (
        <mesh key={si} position={[sx, 2.90, 0.08]} rotation={[0.35, 0, 0]}>
          <cylinderGeometry args={[0.022, 0.028, 0.08, 10]} />
          <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.76} />
        </mesh>
      ))}

      {/* 3 Illuminated Shelves with Warm LED Strips, Velvet Busts, Octagonal Plaques & Sculpted Velvet Hands */}
      {[0.60, 1.34, 2.08].map((sy, ti) => (
        <group key={ti} position={[0, sy, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[2.04, 0.042, 0.36]} />
            <meshStandardMaterial color="#d8dde6" roughness={0.24} metalness={0.72} envMap={env} />
          </mesh>
          {/* Warm Under-Shelf LED Strip */}
          <mesh position={[0, -0.024, 0.12]}>
            <boxGeometry args={[1.94, 0.012, 0.026]} />
            <meshBasicMaterial color="#fff3cf" toneMapped={false} />
          </mesh>

          {ti === 0 && (
            <>
              {/* Sculpted Grey-Velvet Mannequin Hands wearing Rings & Stacked Bracelets! */}
              <SculptedVelvetMannequinHand position={[-0.68, 0.022, 0.04]} rotationY={0.18} />
              <SculptedVelvetMannequinHand position={[-0.36, 0.022, 0.04]} rotationY={-0.12} />
              {/* Velvet Bracelet & Watch Pillows */}
              <MiniLuxuryWatchOnPillow position={[0.08, 0.022, 0.04]} caseColor="#e8c366" dialColor="#172438" strapColor="#e8c366" />
              <MiniLuxuryWatchOnPillow position={[0.42, 0.022, 0.04]} caseColor="#dce3ec" dialColor="#1e293b" strapColor="#dce3ec" />
              <SculptedVelvetMannequinHand position={[0.74, 0.022, 0.04]} rotationY={-0.16} />
            </>
          )}
          {ti === 1 && (
            <>
              <VelvetNecklaceBust position={[-0.66, 0.022, 0.02]} bustColor="#9ca4b0" metalColor="#f3cf76" />
              <VelvetNecklaceBust position={[-0.18, 0.022, 0.02]} bustColor="#b4bcc8" metalColor="#e2e8f0" />
              <VelvetNecklaceBust position={[0.30, 0.022, 0.02]} bustColor="#9ca4b0" metalColor="#e8b396" />
              {/* Gold T-Bar Earring Stand */}
              <group position={[0.72, 0.022, 0.02]}>
                <mesh position={[0, 0.10, 0]}>
                  <cylinderGeometry args={[0.006, 0.008, 0.20, 8]} />
                  <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} />
                </mesh>
                <mesh position={[0, 0.19, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.005, 0.005, 0.14, 8]} />
                  <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} />
                </mesh>
              </group>
            </>
          )}
          {ti === 2 && (
            <>
              {/* Octagonal Grey-Velvet Necklace Plaques + Busts (Photo 2 Upper Tier!) */}
              {([-0.54, 0, 0.54] as const).map((ox, oi) => (
                <group key={oi} position={[ox, 0.19, 0.02]}>
                  <mesh rotation={[Math.PI / 2, 0, Math.PI / 8]} castShadow>
                    <cylinderGeometry args={[0.16, 0.16, 0.032, 8]} />
                    <meshStandardMaterial color="#aeb6c2" roughness={0.84} />
                  </mesh>
                  <mesh position={[0, 0.01, 0.020]}>
                    <torusGeometry args={[0.068, 0.007, 8, 22]} />
                    <meshStandardMaterial
                      color={oi === 1 ? '#f4cf72' : '#eef4fa'}
                      roughness={0.12}
                      metalness={0.96}
                    />
                  </mesh>
                </group>
              ))}
            </>
          )}
        </group>
      ))}
    </group>
  );
}

/** White-Rose Salon Floral Urn Arrangement (Photo 1!) */
function WhiteRoseFloralUrn({ position, env }: { position: [number, number, number]; env: THREE.Texture }) {
  return (
    <group position={position} name="whiteRoseUrn">
      <mesh position={[0, 0.18, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.09, 0.34, 14]} />
        <meshStandardMaterial color="#f4eee2" roughness={0.28} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.35, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.14, 0.016, 8, 18]} />
        <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.92} envMap={env} />
      </mesh>
      {/* Lush Greenery Foliage Base */}
      {[-0.14, 0, 0.14].map((gx, gi) => (
        <mesh key={`lf-${gi}`} position={[gx, 0.44, (gi - 1) * 0.06]} scale={[1.1, 0.7, 1.1]}>
          <dodecahedronGeometry args={[0.14, 0]} />
          <meshStandardMaterial color="#3c6642" roughness={0.76} />
        </mesh>
      ))}
      {/* Sculpted Cream-White Roses */}
      {[
        [0, 0.58, 0],
        [-0.12, 0.52, 0.09],
        [0.12, 0.53, 0.08],
        [-0.10, 0.51, -0.10],
        [0.11, 0.52, -0.09],
        [0, 0.49, 0.15]
      ].map(([rx, ry, rz], ri) => (
        <mesh key={`rs-${ri}`} position={[rx, ry, rz]} castShadow>
          <dodecahedronGeometry args={[0.072, 1]} />
          <meshStandardMaterial color={ri % 2 === 0 ? '#fffdf8' : '#f7efe2'} roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

export function LuxuryJewelryWatchInterior({
  shop,
  env,
  shopItems,
  selectedItemId,
  onSelectProduct
}: {
  shop: ShopZoneConfig;
  env: THREE.Texture;
  shopItems: CatalogItem[];
  selectedItemId: string | null;
  onSelectProduct: (item: CatalogItem) => void;
}) {
  const goldBoardTex = useMemo(createGoldPriceBoardTexture, []);
  const diamondSlateTex = useMemo(createDiamondTuftedSlateTexture, []);
  const rolexBillboardTex = useMemo(createRolexWorldBillboardTexture, []);
  const { downConeAlpha, softRadialAlpha } = useRetailLightingAlphaTextures();

  // Neoclassical Calacatta ivory-gold marble floor, cream plaster walls & warm oak eyewear joinery
  const calacattaFloorMaps = useMemo(
    () =>
      createRetailTileMaps({
        baseColors: ['#f6f1e6', '#f2ebdd', '#faf6ee', '#ede4d5'],
        groutColor: '#d3c6b0',
        veinLight: 'rgba(255,253,246,0.52)',
        veinDark: 'rgba(176,148,104,0.26)',
        gridCount: 4,
        repeatX: 4,
        repeatY: 4
      }),
    []
  );
  const creamPlasterWallMaps = useMemo(
    () =>
      createArchitecturalPlasterMaps({
        baseColor: '#f5efe4',
        highlightColor: '#fdfbf6',
        shadowColor: '#e2d7c6',
        repeatX: 6,
        repeatY: 2
      }),
    []
  );
  const eyewearOakMaps = useMemo(
    () =>
      createRetailWoodMaps({
        tones: ['#c2945e', '#d6aa74', '#c79862'],
        grainDark: 'rgba(92,58,24,0.22)',
        grainLight: 'rgba(250,225,185,0.28)',
        repeatX: 2,
        repeatY: 1
      }),
    []
  );

  const diamondPosterTex = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.jewelryDiamond), []);
  const jewelryCarpetTex = useMemo(() => getBlueGreyTealCarpetTexture(2.4, 3.0), []);
  const creamSoftWallTex = useMemo(() => getLightSoftPatternWallTexture('cream', 5, 2), []);

  useEffect(() => {
    return () => {
      goldBoardTex.dispose();
      diamondSlateTex.dispose();
      rolexBillboardTex.dispose();
      calacattaFloorMaps.colorMap.dispose();
      calacattaFloorMaps.bumpMap.dispose();
      creamPlasterWallMaps.colorMap.dispose();
      creamPlasterWallMaps.bumpMap.dispose();
      eyewearOakMaps.colorMap.dispose();
      eyewearOakMaps.bumpMap.dispose();
    };
  }, [
    goldBoardTex,
    diamondSlateTex,
    rolexBillboardTex,
    calacattaFloorMaps,
    creamPlasterWallMaps,
    eyewearOakMaps
  ]);

  // Local coordinate frame (transformed cleanly into Ô 8 by BLUEPRINT_TRANSFORMS.jewelry!)
  const centerX = -11.95;
  const centerZ = 10.35;
  const width = 13.5;
  const depth = 19.7;

  const ceilingDownlights: Array<[number, number]> = useMemo(
    () => [
      [-15.6, 3.2],
      [-11.6, 3.2],
      [-7.6, 3.2],
      [-15.6, 8.0],
      [-11.6, 8.0],
      [-7.6, 8.0],
      [-15.6, 12.8],
      [-11.6, 12.8],
      [-7.6, 12.8],
      [-15.6, 17.6],
      [-11.6, 17.6],
      [-7.6, 17.6]
    ],
    []
  );

  // Interactive clickable catalog spots (matching collision boxes & fixture tops!)
  const interactiveSpots: Array<[number, number, number, number]> = [
    [-13.65, 1.18, 4.3, Math.PI / 2],
    [-13.65, 1.18, 6.1, Math.PI / 2],
    [-9.25, 1.18, 4.05, Math.PI / 2],
    [-9.25, 1.18, 8.05, Math.PI / 2],
    [-14.75, 0.94, 19.45, 0],
    [-15.95, 0.94, 19.45, 0]
  ];

  return (
    <group name="kimDungLuxuryBoutique">
      <pointLight position={[-11.8, 3.75, 10.35]} color="#ffefc8" intensity={3.0} distance={20.0} decay={2} />

      {/* 1. Light Blue-Grey Felt Carpet with Large Teal ("xanh cổ vịt") Motifs + Antique-Gold Border */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, 0.008, centerZ]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          color="#ffffff"
          map={jewelryCarpetTex}
          roughness={0.86}
          metalness={0.02}
        />
      </mesh>
      {/* Inlaid Antique-Gold Geometric Floor Border Framing the Center Vitrine Court (Photo 1!) */}
      <group position={[-11.55, 0.009, 10.05]}>
        {[
          [0, 0, -7.85, 7.6, 0.22],
          [0, 0, 7.85, 7.6, 0.22],
          [-3.70, 0, 0, 0.22, 15.92],
          [3.70, 0, 0, 0.22, 15.92]
        ].map(([bx, by, bz, bw, bd], bi) => (
          <mesh key={`gold-inlay-${bi}`} position={[bx, by, bz]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[bw, bd]} />
            <meshStandardMaterial color="#d9b25a" roughness={0.22} metalness={0.72} envMap={env} />
          </mesh>
        ))}
        {/* Inner Hairline Gold Border */}
        {[
          [0, 0.001, -7.45, 6.8, 0.05],
          [0, 0.001, 7.45, 6.8, 0.05],
          [-3.38, 0.001, 0, 0.05, 14.95],
          [3.38, 0.001, 0, 0.05, 14.95]
        ].map(([bx, by, bz, bw, bd], bi) => (
          <mesh key={`gold-hair-${bi}`} position={[bx, by, bz]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[bw, bd]} />
            <meshStandardMaterial color="#c69c3e" roughness={0.25} metalness={0.78} />
          </mesh>
        ))}
      </group>

      {/* 2. Open-Top Inner-Ring Perimeter Cornice & 2 Grand Crystal Chandeliers ("CÁC SHOP VÒNG TRONG - KHÔNG CÓ TRẦN") */}
      <group name="kimDungArchitecturalCeiling">
        {[
          [centerX, 4.38, 0.72, width - 0.4, 0.05, 0.09],
          [centerX, 4.38, 19.96, width - 0.4, 0.05, 0.09],
          [-18.46, 4.38, centerZ, 0.09, 0.05, depth - 0.4]
        ].map(([cx, cy, cz, cw, ch, cd], i) => (
          <mesh key={`kdcove-${i}`} position={[cx, cy, cz]}>
            <boxGeometry args={[cw, ch, cd]} />
            <meshStandardMaterial color="#fff4d6" emissive="#ffd478" emissiveIntensity={1.65} toneMapped={false} />
          </mesh>
        ))}
        <RetailCeilingDownlightGrid
          ceilingY={4.42}
          positions={ceilingDownlights}
          coneAlpha={downConeAlpha}
          poolAlpha={softRadialAlpha}
          bezelColor="#dfb85b"
          emissiveColor="#fff5dc"
          coneColor="#ffe7b2"
          coneLength={2.95}
          coneOpacity={0.058}
          floorPoolY={0.011}
          floorPoolOpacity={0.075}
        />
      </group>

      <NeoclassicalCrystalChandelier position={[-11.55, 3.88, 6.0]} env={env} />
      <NeoclassicalCrystalChandelier position={[-11.55, 3.88, 14.1]} env={env} />

      {/* Grounded contact shadows */}
      <SoftContactShadow position={[-13.85, 0.010, 5.2]} width={1.36} depth={3.85} opacity={0.32} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-13.85, 0.010, 13.4]} width={1.36} depth={3.85} opacity={0.32} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-9.25, 0.011, 4.05]} width={1.58} depth={1.18} opacity={0.34} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-9.25, 0.011, 8.05]} width={1.58} depth={1.18} opacity={0.34} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-9.25, 0.011, 12.05]} width={1.58} depth={1.18} opacity={0.34} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-9.25, 0.011, 16.05]} width={1.58} depth={1.18} opacity={0.34} alphaMap={softRadialAlpha} />

      {/* 3. Storefront Overhead Brushed Champagne-Gold & Deep Obsidian "KIM DUNG LUXURY" Marquee */}
      <group position={[-5.12, 4.22, centerZ]} rotation={[0, Math.PI / 2, 0]}>
        <group position={[0, 0, 0.19]}>
          <mesh>
            <boxGeometry args={[19.4, 0.92, 0.10]} />
            <meshStandardMaterial color="#e5c165" roughness={0.14} metalness={0.95} envMap={env} envMapIntensity={1.7} />
          </mesh>
          <mesh position={[0, 0, 0.025]}>
            <boxGeometry args={[19.22, 0.78, 0.10]} />
            <meshStandardMaterial color="#161922" roughness={0.26} metalness={0.35} />
          </mesh>
          <Text position={[0, 0.12, 0.09]} fontSize={0.42} fontWeight={700} color="#f8da84" anchorX="center" anchorY="middle">
            KIM DUNG LUXURY
          </Text>
          <Text position={[0, -0.21, 0.09]} fontSize={0.145} fontWeight={600} color="#fff6e0" anchorX="center" anchorY="middle">
            VÀNG BẠC · KIM CƯƠNG · TRANG SỨC CAO CẤP · ĐỒNG HỒ ROLEX THỤY SỸ
          </Text>
        </group>
      </group>

      {/* 4. Neoclassical Back Feature Wall (World North) — Light cream subtle patterned wall */}
      <mesh position={[-18.66, 2.22, centerZ]} receiveShadow>
        <boxGeometry args={[0.12, 4.44, depth]} />
        <meshStandardMaterial color="#ffffff" map={creamSoftWallTex} roughness={0.46} envMap={env} envMapIntensity={0.24} />
      </mesh>

      {/* 5. WEST BACK WALL (X = -18.58): 4 Neoclassical Arched Wall Jewelry Niches + 5 Corinthian Columns (Photo 1!) */}
      {([3.1, 7.6, 12.2, 16.8] as const).map((nz, ni) => (
        <NeoclassicalArchedWallNiche
          key={`niche-${ni}`}
          position={[-18.58, 0, nz]}
          rotationY={Math.PI / 2}
          env={env}
          necklaceColor={ni % 2 === 0 ? '#f4d382' : '#e8eef5'}
          gemColor={ni === 1 ? '#a5f3fc' : '#ffffff'}
        />
      ))}
      {([1.05, 5.35, 9.90, 14.50, 19.10] as const).map((cz, ci) => (
        <NeoclassicalCorinthianColumn
          key={`wcol-${ci}`}
          position={[-18.32, 0, cz]}
          height={4.62}
          radius={0.21}
          env={env}
        />
      ))}

      {/* Ornate Antique-Gold Salon Wall Crest & Center Brand Plaque between Niches on West Wall */}
      <group position={[-18.52, 4.18, 10.05]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[5.4, 0.54, 0.08]} />
          <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.92} envMap={env} />
        </mesh>
        <mesh position={[0, 0, 0.044]}>
          <planeGeometry args={[5.24, 0.42]} />
          <meshStandardMaterial color="#faf5ea" roughness={0.34} />
        </mesh>
        <Text position={[0, 0, 0.052]} fontSize={0.23} fontWeight={700} color="#8c641c" anchorX="center" anchorY="middle">
          KIM DUNG LUXURY · FINE JEWELRY SALON
        </Text>
      </group>

      {/* 6. NORTH WALL (Z = 0.78): TWO MODERN BRUSHED-STEEL HEXAGONAL DIAMOND-TUFTED SHOWCASES (Photo 2!) + GOLD PRICE BOARD */}
      <ModernBrushedSteelHexShowcase
        position={[-15.35, 0, 0.80]}
        rotationY={0}
        diamondBackTex={diamondSlateTex}
        env={env}
      />
      <ModernBrushedSteelHexShowcase
        position={[-11.35, 0, 0.80]}
        rotationY={0}
        diamondBackTex={diamondSlateTex}
        env={env}
      />
      {/* Compact Digital Gold Price Board on North-East Accent Wall */}
      <group position={[-7.55, 2.22, 0.64]}>
        <mesh castShadow>
          <boxGeometry args={[1.38, 1.88, 0.08]} />
          <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} envMap={env} />
        </mesh>
        <mesh position={[0, 0, 0.046]}>
          <planeGeometry args={[1.24, 1.74]} />
          <meshBasicMaterial map={goldBoardTex} />
        </mesh>
      </group>

      {/* 7. TWO LONG NEOCLASSICAL IVORY & GOLD MARBLE-TOP JEWELRY COUNTERS (Knockable! Preserves IDs) */}
      {(
        [
          ['jewelry-main-counter', 5.2, true],
          ['jewelry-south-counter', 13.4, false]
        ] as const
      ).map(([cid, zPos, hasInteractive]) => (
        <KnockableShopFixture
          key={cid}
          id={cid}
          localPos={[-13.85, 0, zPos]}
          worldOffsetX={-ATRIUM_SHIFT_X}
          radius={1.25}
          bumpHeight={0.16}
        >
          <group name={cid}>
            {/* Stepped Antique-Gold Base Plinth */}
            <mesh position={[0, 0.04, 0]}>
              <boxGeometry args={[0.92, 0.08, 3.44]} />
              <meshStandardMaterial color="#d8ae50" roughness={0.18} metalness={0.92} envMap={env} />
            </mesh>
            {/* Ivory-Cream Neoclassical Panelled Counter Cabinet */}
            <mesh position={[0, 0.43, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.84, 0.72, 3.36]} />
              <meshStandardMaterial color="#f5efe4" roughness={0.32} />
            </mesh>
            {/* Triple Gold Panel Frames & Center Medallions on Atrium-Facing Side (+X) */}
            {[-1.08, 0, 1.08].map((pz, pi) => (
              <group key={pi} position={[0.428, 0.43, pz]}>
                <mesh>
                  <boxGeometry args={[0.016, 0.52, 0.92]} />
                  <meshStandardMaterial color="#e0b95e" roughness={0.18} metalness={0.92} envMap={env} />
                </mesh>
                <mesh position={[0.005, 0, 0]}>
                  <boxGeometry args={[0.014, 0.44, 0.84]} />
                  <meshStandardMaterial color="#efe8da" roughness={0.36} />
                </mesh>
                <mesh position={[0.014, 0, 0]} rotation={[Math.PI / 4, 0, 0]}>
                  <boxGeometry args={[0.016, 0.09, 0.09]} />
                  <meshStandardMaterial color="#e5c165" roughness={0.14} metalness={0.95} envMap={env} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0.80, 0]}>
              <boxGeometry args={[0.90, 0.048, 3.42]} />
              <meshStandardMaterial color="#e2bc62" roughness={0.16} metalness={0.94} envMap={env} />
            </mesh>
            <Text position={[0.452, 0.80, 0]} rotation={[0, Math.PI / 2, 0]} fontSize={0.075} fontWeight={700} color="#5e4110" anchorX="center" anchorY="middle">
              KIM DUNG LUXURY
            </Text>

            {/* Cream Velvet Ring & Fine Gold Trays inside Vitrine */}
            {[-1.08, 0, 1.08].map((tz, ti) => (
              <group key={ti} position={[0, 0.84, tz]}>
                <mesh receiveShadow>
                  <boxGeometry args={[0.66, 0.032, 0.88]} />
                  <meshStandardMaterial color="#fbf8f0" roughness={0.72} />
                </mesh>
                {[-0.24, 0, 0.24].map((rz, ri) =>
                  [-0.16, 0, 0.16].map((rx, xi) => (
                    <mesh key={`${ri}-${xi}`} position={[rx, 0.028, rz]}>
                      <torusGeometry args={[0.017, 0.0045, 8, 14]} />
                      <meshStandardMaterial color="#f5ca69" roughness={0.12} metalness={0.96} />
                    </mesh>
                  ))
                )}
              </group>
            ))}

            {/* Sparkling Inner Perimeter LED Rim Lights inside Glass Counter Vitrine */}
            {([-0.38, 0.38] as const).map((lx) => (
              <mesh key={`c-led-${lx}`} position={[lx, 1.128, 0]}>
                <boxGeometry args={[0.016, 0.016, 3.28]} />
                <meshStandardMaterial color="#fff8e1" emissive="#ffe599" emissiveIntensity={2.5} toneMapped={false} />
              </mesh>
            ))}

            {/* Illuminated Crystal Glass Vitrine Top */}
            <mesh position={[0, 0.99, 0]} renderOrder={5}>
              <boxGeometry args={[0.84, 0.30, 3.36]} />
              <meshPhysicalMaterial color="#f7fcff" transparent opacity={0.20} roughness={0.04} clearcoat={1} envMap={env} envMapIntensity={1.6} depthWrite={false} />
            </mesh>
            <mesh position={[0, 1.15, 0]}>
              <boxGeometry args={[0.86, 0.022, 3.38]} />
              <meshStandardMaterial color="#e2bc62" roughness={0.15} metalness={0.95} envMap={env} />
            </mesh>

            {/* Countertop Detail Vanity Mirror on Jewelry Counter for close-up trying on */}
            <group position={[0.16, 1.165, 1.18]} rotation={[0, Math.PI * 0.45, 0]}>
              <mesh position={[0, 0.012, 0]}>
                <cylinderGeometry args={[0.075, 0.085, 0.022, 14]} />
                <meshStandardMaterial color="#e0b95e" roughness={0.20} metalness={0.92} />
              </mesh>
              <mesh position={[0, 0.11, 0]}>
                <cylinderGeometry args={[0.014, 0.016, 0.18, 10]} />
                <meshStandardMaterial color="#e0b95e" roughness={0.20} metalness={0.92} />
              </mesh>
              <group position={[0, 0.27, 0]} rotation={[-0.20, 0, 0]}>
                <mesh>
                  <boxGeometry args={[0.28, 0.32, 0.02]} />
                  <meshStandardMaterial color="#e5c165" roughness={0.18} metalness={0.94} />
                </mesh>
                <mesh position={[0, 0, 0.013]}>
                  <planeGeometry args={[0.24, 0.28]} />
                  <meshPhysicalMaterial color="#f2f7ff" roughness={0.03} metalness={0.96} clearcoat={1} envMap={env} envMapIntensity={1.6} />
                </mesh>
              </group>
            </group>

            {hasInteractive &&
              shopItems.map((item, idx) => {
                const spotIdx = idx % interactiveSpots.length;
                if (spotIdx > 1) return null;
                const spot = interactiveSpots[spotIdx];
                return (
                  <InteractiveBoutiqueProductSpot
                    key={item.id}
                    item={item}
                    position={[spot[0] + 13.85, spot[1], spot[2] - zPos]}
                    worldPosition={[spot[0] - ATRIUM_SHIFT_X, spot[1], spot[2]]}
                    rotationY={spot[3]}
                    isSelected={selectedItemId === item.id}
                    accentColor="#c99b3b"
                    onSelect={onSelectProduct}
                  />
                );
              })}
          </group>
        </KnockableShopFixture>
      ))}

      {/* 8. FOUR NEOCLASSICAL IVORY-CREAM & GOLD GLASS PEDESTAL VITRINES (Photo 1 Center Court! Knockable!) */}
      {(
        [
          ['jewelry-watch-island-n', 4.05, 2, 'watches'],
          ['jewelry-watch-island-mid-n', 8.05, 3, 'watches'],
          ['jewelry-watch-island-mid-s', 12.05, -1, 'jewelry'],
          ['jewelry-watch-island-s', 16.05, -1, 'watches']
        ] as const
      ).map(([wid, zPos, targetSpotIdx, mode]) => (
        <KnockableShopFixture
          key={wid}
          id={wid}
          localPos={[-9.25, 0, zPos]}
          worldOffsetX={-ATRIUM_SHIFT_X}
          radius={0.78}
          bumpHeight={0.14}
        >
          <NeoclassicalIvoryGoldVitrine width={1.16} depth={0.86} env={env} mode={mode} />
          {targetSpotIdx >= 0 &&
            shopItems.map((item, idx) => {
              const spotIdx = idx % interactiveSpots.length;
              if (spotIdx !== targetSpotIdx) return null;
              const spot = interactiveSpots[spotIdx];
              return (
                <InteractiveBoutiqueProductSpot
                  key={item.id}
                  item={item}
                  position={[spot[0] + 9.25, spot[1], spot[2] - zPos]}
                  worldPosition={[spot[0] - ATRIUM_SHIFT_X, spot[1], spot[2]]}
                  rotationY={spot[3]}
                  isSelected={selectedItemId === item.id}
                  accentColor="#c99b3b"
                  onSelect={onSelectProduct}
                />
              );
            })}
        </KnockableShopFixture>
      ))}

      {/* 9. SOUTH FEATURE WALL (Z = 20.02): GRAND "ROLEX — Thế giới đồng hồ" LUXURY LIGHTBOX (Photo 3!) + EYEWEAR CONSOLE */}
      <group position={[-14.95, 0, 19.98]} rotation={[0, Math.PI, 0]}>
        {/* Grand Illuminated Brushed-Gold Framed "ROLEX — Thế giới đồng hồ" Billboard (Y = 1.48..4.02) */}
        <group position={[0, 2.75, 0.06]}>
          <mesh castShadow>
            <boxGeometry args={[5.12, 2.54, 0.12]} />
            <meshStandardMaterial color="#e2bc62" roughness={0.16} metalness={0.94} envMap={env} />
          </mesh>
          <mesh position={[0, 0, 0.068]}>
            <planeGeometry args={[4.94, 2.38]} />
            <meshStandardMaterial
              map={diamondPosterTex}
              color="#ffffff"
              roughness={0.48}
              metalness={0.03}
            />
          </mesh>
        </group>

        {/* Sleek Warm-Oak & Gold Eyewear / Watch Drawer Console beneath the Rolex Billboard (Z = 19.68) */}
        <group position={[0.40, 0, 0.30]}>
          <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.85, 0.88, 0.56]} />
            <meshStandardMaterial color="#ffffff" map={eyewearOakMaps.colorMap} bumpMap={eyewearOakMaps.bumpMap} bumpScale={0.011} roughness={0.40} />
          </mesh>
          <mesh position={[0, 0.90, 0]}>
            <boxGeometry args={[2.92, 0.04, 0.60]} />
            <meshStandardMaterial color="#faf5ea" roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.04, 0]}>
            <boxGeometry args={[2.90, 0.08, 0.58]} />
            <meshStandardMaterial color="#d8ae50" roughness={0.20} metalness={0.90} envMap={env} />
          </mesh>
          {[-0.95, -0.45, 0.05, 0.55, 1.05].map((ex, ei) => (
            <MiniDesignerEyewear
              key={ei}
              position={[ex, 0.92, 0.04]}
              frameColor={ei % 2 === 0 ? '#5c3419' : '#d8b25c'}
              lensColor={ei % 3 === 0 ? '#1e242e' : '#3d281e'}
            />
          ))}
        </group>
      </group>

      {/* White-Rose Salon Floral Urn flanking the South Lounge */}
      <WhiteRoseFloralUrn position={[-11.4, 0, 19.25]} env={env} />

      {/* 10. TUFTED CREAM VELVET NEOCLASSICAL SALON ARMCHAIR + GOLD SIDE TABLE WITH WHITE ROSES (Photo 1! Knockable!) */}
      <KnockableShopFixture
        id="jewelry-vip-lounge"
        localPos={[-6.85, 0, 17.35]}
        rotationY={-Math.PI / 2}
        worldOffsetX={-ATRIUM_SHIFT_X}
        radius={0.92}
        bumpHeight={0.13}
      >
        {/* Curved Button-Tufted Cream Velvet Armchair with Dark Walnut Trim & Tapered Legs */}
        <group position={[0, 0, -0.22]}>
          {/* 4 Tapered Dark-Walnut Legs */}
          {([
            [-0.32, 0.14, -0.26],
            [0.32, 0.14, -0.26],
            [-0.32, 0.14, 0.26],
            [0.32, 0.14, 0.26]
          ] as const).map(([lx, ly, lz], li) => (
            <mesh key={li} position={[lx, ly, lz]} castShadow>
              <cylinderGeometry args={[0.022, 0.014, 0.28, 8]} />
              <meshStandardMaterial color="#2a1d17" roughness={0.42} />
            </mesh>
          ))}
          {/* Curved Dark-Wood Seat Apron + Softly-Rounded Plush Cream Leather Cushion */}
          <mesh
            geometry={getSharedRoundedBoxGeo(0.76, 0.07, 0.66, 0.028, 0.012)}
            position={[0, 0.30, 0]}
            castShadow
          >
            <meshStandardMaterial color="#2f2119" roughness={0.40} />
          </mesh>
          <mesh
            geometry={getSharedRoundedBoxGeo(0.72, 0.15, 0.62, 0.044, 0.018)}
            position={[0, 0.40, 0.02]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color="#f5ede0" roughness={0.44} metalness={0.04} />
          </mesh>
          {/* Softly-Rounded Tufted Cream Leather Backrest + Side Armrests */}
          <mesh
            geometry={getSharedRoundedBoxGeo(0.76, 0.44, 0.14, 0.052, 0.02)}
            position={[0, 0.66, -0.26]}
            castShadow
          >
            <meshStandardMaterial color="#f2e9da" roughness={0.46} metalness={0.04} />
          </mesh>
          <mesh
            geometry={getSharedRoundedBoxGeo(0.11, 0.28, 0.58, 0.038, 0.015)}
            position={[-0.36, 0.56, 0.02]}
            castShadow
          >
            <meshStandardMaterial color="#f2e9da" roughness={0.46} metalness={0.04} />
          </mesh>
          <mesh
            geometry={getSharedRoundedBoxGeo(0.11, 0.28, 0.58, 0.038, 0.015)}
            position={[0.36, 0.56, 0.02]}
            castShadow
          >
            <meshStandardMaterial color="#f2e9da" roughness={0.46} metalness={0.04} />
          </mesh>
          {/* Softly-Beveled Dark-Walnut Arm Trim Accents */}
          <mesh
            geometry={getSharedRoundedBoxGeo(0.115, 0.028, 0.60, 0.012, 0.006)}
            position={[-0.36, 0.71, 0.02]}
          >
            <meshStandardMaterial color="#2f2119" roughness={0.38} />
          </mesh>
          <mesh
            geometry={getSharedRoundedBoxGeo(0.115, 0.028, 0.60, 0.012, 0.006)}
            position={[0.36, 0.71, 0.02]}
          >
            <meshStandardMaterial color="#2f2119" roughness={0.38} />
          </mesh>
        </group>

        {/* Round Gold Salon Side Table with White-Rose Bouquet */}
        <group position={[0, 0, 0.58]}>
          <mesh position={[0, 0.23, 0]}>
            <cylinderGeometry args={[0.32, 0.32, 0.44, 16, 1, true]} />
            <meshStandardMaterial color="#e2bc62" roughness={0.18} metalness={0.92} wireframe />
          </mesh>
          <mesh position={[0, 0.46, 0]}>
            <cylinderGeometry args={[0.35, 0.35, 0.026, 22]} />
            <meshStandardMaterial color="#faf6ee" roughness={0.22} />
          </mesh>
          <group position={[0, 0.47, 0]} scale={0.62}>
            <WhiteRoseFloralUrn position={[0, 0, 0]} env={env} />
          </group>
        </group>
      </KnockableShopFixture>

      {/* Remaining Interactive Clickable Catalog Items (Eyewear/Watch console spots indices 4..5) */}
      {shopItems.map((item, idx) => {
        const spotIdx = idx % interactiveSpots.length;
        if (spotIdx < 4) return null;
        const spot = interactiveSpots[spotIdx];
        return (
          <InteractiveBoutiqueProductSpot
            key={item.id}
            item={item}
            position={[spot[0], spot[1], spot[2]]}
            worldPosition={[spot[0] - ATRIUM_SHIFT_X, spot[1], spot[2]]}
            rotationY={spot[3]}
            isSelected={selectedItemId === item.id}
            accentColor="#c99b3b"
            onSelect={onSelectProduct}
          />
        );
      })}
    </group>
  );
}
