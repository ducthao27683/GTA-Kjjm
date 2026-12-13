import { useEffect, useMemo, useState } from 'react';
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
import { ATRIUM_SHIFT_X, type ShopZoneConfig } from './mallLayout';
import type { CatalogItem } from '../types/catalog';
import { CloseUpProductTextureEasel } from './ShopDisplayModels';
import { KnockableShopFixture } from './KnockableShopFixture';
import { useGameStore } from '../store/useGameStore';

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

function InteractiveBoutiqueProductSpot({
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
   1. VASCARA HANDBAG & FOOTWEAR BOUTIQUE ('shoes' South-East Zone)
      Matching tui-xach-vascara-...webp & THIET-KE-SHOP-TUI-XACH-THOI.gif:
      - Bright crimson-red (#d91f26) upper fascia band with glowing lowercase "vascara"
      - Recessed white architectural wall shelving bays with champagne-beige (#cfc5b2) back panels,
        warm vertical hidden LED strips, floating white shelves stocked with bags & heels, and tall mirrors
      - Charcoal-slate feature wall ("vascara") with 2 silver-framed shoe niches + warm fashion model lightbox
      - Central sculptural multi-tiered white blocky display podium island + 2 red tufted leather benches
   ============================================================================ */

function createVascaraModelPosterTexture(): THREE.CanvasTexture {
  return mallTexture(256, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#fff7ea');
    g.addColorStop(1, '#f3dec2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);

    // Elegant minimalist fashion silhouette holding a red Vascara handbag
    ctx.fillStyle = '#3b241c';
    ctx.beginPath();
    ctx.arc(132, 118, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f5d2be';
    ctx.beginPath();
    ctx.arc(128, 124, 22, 0, Math.PI * 2);
    ctx.fill();

    // Flowing ivory dress
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(96, 165);
    ctx.lineTo(160, 165);
    ctx.lineTo(182, 430);
    ctx.lineTo(76, 430);
    ctx.closePath();
    ctx.fill();

    // Signature crimson handbag accent
    ctx.fillStyle = '#d91f26';
    ctx.fillRect(150, 275, 52, 44);

    ctx.fillStyle = '#d91f26';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('vascara', 78, 480);
  });
}

function VascaraRedTuftedBench({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} name="vascaraRedBench">
      {/* Polished rectangular stainless-steel frame legs (matching reference photos!) */}
      {([-0.54, 0, 0.54] as const).map((lx, li) => (
        <group key={li} position={[lx, 0.19, 0]}>
          <mesh position={[0, 0, -0.22]} castShadow>
            <boxGeometry args={[0.032, 0.38, 0.032]} />
            <meshStandardMaterial color="#dce2ea" roughness={0.14} metalness={0.94} />
          </mesh>
          <mesh position={[0, 0, 0.22]} castShadow>
            <boxGeometry args={[0.032, 0.38, 0.032]} />
            <meshStandardMaterial color="#dce2ea" roughness={0.14} metalness={0.94} />
          </mesh>
          <mesh position={[0, -0.17, 0]}>
            <boxGeometry args={[0.032, 0.028, 0.47]} />
            <meshStandardMaterial color="#dce2ea" roughness={0.14} metalness={0.94} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.36, 0]}>
        <boxGeometry args={[1.14, 0.03, 0.48]} />
        <meshStandardMaterial color="#dce2ea" roughness={0.14} metalness={0.94} />
      </mesh>
      {/* Tufted crimson-red leather cushion */}
      <mesh position={[0, 0.43, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.16, 0.11, 0.50]} />
        <meshPhysicalMaterial color="#c91f28" roughness={0.38} clearcoat={0.25} />
      </mesh>
    </group>
  );
}

function VascaraWallShelvingBay({
  position,
  rotationY = 0,
  bayWidth = 2.15,
  seedOffset = 0,
  linenMaps
}: {
  position: [number, number, number];
  rotationY?: number;
  bayWidth?: number;
  seedOffset?: number;
  linenMaps: { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
}) {
  const bagColors = ['#d91f26', '#1e2026', '#f4efe8', '#e6b8c4', '#c68b59', '#9ec4db'];

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Champagne-beige (#cfc5b2) textured woven-plaster recessed back panel */}
      <mesh position={[0, 1.52, -0.14]} receiveShadow>
        <boxGeometry args={[bayWidth - 0.12, 2.96, 0.04]} />
        <meshStandardMaterial
          color="#e8dfd0"
          map={linenMaps.colorMap}
          bumpMap={linenMaps.bumpMap}
          bumpScale={0.010}
          roughness={0.56}
        />
      </mesh>
      {/* Crisp white architectural pillar dividers & top lintel */}
      <mesh position={[-bayWidth * 0.5, 1.52, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.14, 3.04, 0.36]} />
        <meshStandardMaterial color="#f9f9f7" roughness={0.30} />
      </mesh>
      <mesh position={[bayWidth * 0.5, 1.52, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.14, 3.04, 0.36]} />
        <meshStandardMaterial color="#f9f9f7" roughness={0.30} />
      </mesh>
      <mesh position={[0, 2.98, 0]}>
        <boxGeometry args={[bayWidth + 0.14, 0.14, 0.38]} />
        <meshStandardMaterial color="#f9f9f7" roughness={0.30} />
      </mesh>
      {/* Base white plinth */}
      <mesh position={[0, 0.10, 0]} receiveShadow>
        <boxGeometry args={[bayWidth, 0.20, 0.36]} />
        <meshStandardMaterial color="#f9f9f7" roughness={0.30} />
      </mesh>

      {/* Warm Hidden Vertical Cove LED Strips */}
      {([-bayWidth * 0.44, bayWidth * 0.44] as const).map((lx, li) => (
        <mesh key={li} position={[lx, 1.52, -0.10]}>
          <boxGeometry args={[0.025, 2.75, 0.02]} />
          <meshBasicMaterial color="#fff2cc" toneMapped={false} />
        </mesh>
      ))}

      {/* 4 Floating White Shelves stocked with Handbags & High Heels */}
      {[0.68, 1.28, 1.88, 2.46].map((sy, ti) => (
        <group key={ti} position={[0, sy, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[bayWidth - 0.14, 0.042, 0.32]} />
            <meshStandardMaterial color="#ffffff" roughness={0.28} />
          </mesh>
          {/* Warm under-shelf LED strip */}
          <mesh position={[0, -0.024, 0.08]}>
            <boxGeometry args={[bayWidth - 0.22, 0.012, 0.03]} />
            <meshBasicMaterial color="#fff4d6" toneMapped={false} />
          </mesh>
          {([-bayWidth * 0.28, 0, bayWidth * 0.28] as const).map((px, pi) => {
            const col = bagColors[(ti * 2 + pi + seedOffset) % bagColors.length];
            return (ti + pi) % 2 === 0 ? (
              <MiniStructuredHandbag key={pi} position={[px, 0.022, 0.02]} color={col} />
            ) : (
              <MiniHighHeelPair key={pi} position={[px, 0.022, 0.02]} color={col} />
            );
          })}
        </group>
      ))}
    </group>
  );
}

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
  const posterTex = useMemo(createVascaraModelPosterTexture, []);
  const { downConeAlpha, softRadialAlpha } = useRetailLightingAlphaTextures();

  // Uniqlo-grade procedural PBR maps: polished ivory-champagne porcelain floor + satin plaster walls + champagne bay linen
  const floorTileMaps = useMemo(
    () =>
      createRetailTileMaps({
        baseColors: ['#f6f4ef', '#f1eee7', '#f8f6f2', '#eeeae1'],
        groutColor: '#d4cfc5',
        veinLight: 'rgba(255,255,255,0.42)',
        veinDark: 'rgba(176,168,154,0.18)',
        gridCount: 4,
        repeatX: 4,
        repeatY: 4
      }),
    []
  );
  const wallPlasterMaps = useMemo(
    () =>
      createArchitecturalPlasterMaps({
        baseColor: '#f7f6f2',
        highlightColor: 'rgba(255,255,255,0.34)',
        shadowColor: 'rgba(196,190,180,0.16)',
        repeatX: 4,
        repeatY: 2
      }),
    []
  );
  const bayLinenMaps = useMemo(
    () =>
      createArchitecturalPlasterMaps({
        baseColor: '#cec3b0',
        highlightColor: 'rgba(246,238,224,0.28)',
        shadowColor: 'rgba(148,136,118,0.22)',
        repeatX: 2,
        repeatY: 2
      }),
    []
  );

  useEffect(() => {
    return () => {
      posterTex.dispose();
      floorTileMaps.colorMap.dispose();
      floorTileMaps.bumpMap.dispose();
      wallPlasterMaps.colorMap.dispose();
      wallPlasterMaps.bumpMap.dispose();
      bayLinenMaps.colorMap.dispose();
      bayLinenMaps.bumpMap.dispose();
    };
  }, [posterTex, floorTileMaps, wallPlasterMaps, bayLinenMaps]);

  // Component is wrapped in <group position={[+ATRIUM_SHIFT_X, 0, 0]}> in AeonMallWorld
  const centerX = (shop.bounds.minX + shop.bounds.maxX) / 2 - ATRIUM_SHIFT_X; // 11.95
  const centerZ = (shop.bounds.minZ + shop.bounds.maxZ) / 2; // 10.35
  const width = shop.bounds.maxX - shop.bounds.minX; // 13.5
  const depth = shop.bounds.maxZ - shop.bounds.minZ; // 19.7

  // Gallery-grade ceiling LED downlight positions spanning the expanded Vascara showroom
  const ceilingDownlights: Array<[number, number]> = useMemo(
    () => [
      [7.6, 3.2],
      [11.6, 3.2],
      [15.8, 3.2],
      [7.6, 8.0],
      [11.6, 8.0],
      [15.8, 8.0],
      [7.6, 12.8],
      [11.6, 12.8],
      [15.8, 12.8],
      [7.6, 17.6],
      [11.6, 17.6],
      [15.8, 17.6]
    ],
    []
  );

  // Interactive spots atop the central multi-tiered white podium island & front nested white table
  const interactiveSpots: Array<[number, number, number, number]> = [
    [11.55, 1.06, 6.0, -Math.PI / 2],
    [11.55, 0.72, 5.25, -Math.PI / 2],
    [11.55, 0.72, 6.75, -Math.PI / 2],
    [10.95, 0.42, 6.0, -Math.PI / 2],
    [8.02, 0.78, 9.55, -Math.PI / 2],
    [7.50, 0.48, 9.55, -Math.PI / 2]
  ];

  return (
    <group name="vascaraBoutiqueInterior">
      <pointLight position={[11.8, 3.85, 10.35]} color="#fff5e6" intensity={2.6} distance={18.5} decay={2} />

      {/* 1. Polished Cream-White Porcelain Marble Boutique Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, 0.006, centerZ]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          color="#ffffff"
          map={floorTileMaps.colorMap}
          bumpMap={floorTileMaps.bumpMap}
          bumpScale={0.008}
          roughness={0.20}
          metalness={0.06}
          envMap={env}
          envMapIntensity={0.76}
        />
      </mesh>

      {/* Architectural White Boutique Ceiling + Perimeter Warm Cove Lighting + Volumetric LED Downlight Grid */}
      <group name="vascaraArchitecturalCeiling">
        <mesh position={[centerX, 4.64, centerZ]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[width, depth]} />
          <meshStandardMaterial color="#f5f4f0" roughness={0.62} metalness={0.04} />
        </mesh>
        {[
          [centerX, 4.60, 0.70, width - 0.4, 0.024, 0.036],
          [centerX, 4.60, 19.98, width - 0.4, 0.024, 0.036],
          [18.48, 4.60, centerZ, 0.036, 0.024, depth - 0.4]
        ].map(([cx, cy, cz, cw, ch, cd], i) => (
          <mesh key={`vcove-${i}`} position={[cx, cy, cz]}>
            <boxGeometry args={[cw, ch, cd]} />
            <meshStandardMaterial color="#fff7e6" emissive="#ffe2a8" emissiveIntensity={1.75} toneMapped={false} />
          </mesh>
        ))}
        <RetailCeilingDownlightGrid
          ceilingY={4.64}
          positions={ceilingDownlights}
          coneAlpha={downConeAlpha}
          poolAlpha={softRadialAlpha}
          bezelColor="#d8dce2"
          emissiveColor="#fff8ee"
          coneColor="#fff3de"
          coneLength={2.95}
          coneOpacity={0.064}
          floorPoolY={0.011}
          floorPoolOpacity={0.08}
        />
      </group>

      {/* Soft ambient-occlusion grounding contact shadows */}
      <SoftContactShadow position={[11.55, 0.010, 6.0]} width={2.25} depth={3.25} opacity={0.30} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[11.55, 0.010, 14.0]} width={2.25} depth={3.25} opacity={0.30} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[7.82, 0.010, 9.55]} width={1.45} depth={1.85} opacity={0.26} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[7.4, 0.010, 2.2]} width={1.92} depth={1.04} opacity={0.28} alphaMap={softRadialAlpha} />

      {/* 2. Storefront Overhead Crimson-Red & White VASCARA Signboard spanning 19.4m */}
      <group position={[5.12, 4.22, centerZ]} rotation={[0, -Math.PI / 2, 0]}>
        <group position={[0, 0, 0.19]}>
          <mesh>
            <boxGeometry args={[19.4, 0.90, 0.10]} />
            <meshStandardMaterial color="#ffffff" roughness={0.22} />
          </mesh>
          <mesh position={[0, 0, 0.025]}>
            <boxGeometry args={[19.22, 0.78, 0.10]} />
            <meshStandardMaterial color="#d91f26" roughness={0.28} emissive="#7d1015" emissiveIntensity={0.24} />
          </mesh>
          <Text position={[0, 0.09, 0.09]} fontSize={0.48} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
            vascara
          </Text>
          <Text position={[0, -0.22, 0.09]} fontSize={0.14} fontWeight={600} color="#ffe5e7" anchorX="center" anchorY="middle">
            HANDBAGS · CLUTCHES · DESIGNER FOOTWEAR · FLAGSHIP BOUTIQUE
          </Text>
        </group>
      </group>

      {/* 3. Interior Perimeter Walls + Upper Bright-Red Fascia Band */}
      <mesh position={[centerX, 2.32, 0.52]} receiveShadow>
        <boxGeometry args={[width, 4.64, 0.10]} />
        <meshStandardMaterial color="#ffffff" map={wallPlasterMaps.colorMap} bumpMap={wallPlasterMaps.bumpMap} bumpScale={0.008} roughness={0.48} envMap={env} envMapIntensity={0.24} />
      </mesh>
      <mesh position={[centerX, 3.55, 0.60]}>
        <boxGeometry args={[width - 0.1, 0.86, 0.08]} />
        <meshStandardMaterial color="#d91f26" roughness={0.28} emissive="#6d0e14" emissiveIntensity={0.18} />
      </mesh>
      <Text position={[centerX, 3.55, 0.66]} fontSize={0.46} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
        vascara
      </Text>

      <mesh position={[18.66, 2.32, centerZ]} receiveShadow>
        <boxGeometry args={[0.12, 4.64, depth]} />
        <meshStandardMaterial color="#ffffff" map={wallPlasterMaps.colorMap} bumpMap={wallPlasterMaps.bumpMap} bumpScale={0.008} roughness={0.48} envMap={env} envMapIntensity={0.24} />
      </mesh>
      <mesh position={[18.58, 3.55, centerZ]}>
        <boxGeometry args={[0.08, 0.86, depth - 0.2]} />
        <meshStandardMaterial color="#d91f26" roughness={0.28} emissive="#6d0e14" emissiveIntensity={0.18} />
      </mesh>
      <Text position={[18.52, 3.55, centerZ]} rotation={[0, -Math.PI / 2, 0]} fontSize={0.48} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
        vascara
      </Text>

      <mesh position={[centerX, 2.32, 20.16]} receiveShadow>
        <boxGeometry args={[width, 4.64, 0.10]} />
        <meshStandardMaterial color="#ffffff" map={wallPlasterMaps.colorMap} bumpMap={wallPlasterMaps.bumpMap} bumpScale={0.008} roughness={0.48} envMap={env} envMapIntensity={0.24} />
      </mesh>

      {/* 4. Expanded Recessed White Architectural Wall Shelving Bays */}
      <VascaraWallShelvingBay position={[9.2, 0, 0.76]} rotationY={0} bayWidth={2.5} seedOffset={1} linenMaps={bayLinenMaps} />
      <VascaraWallShelvingBay position={[12.4, 0, 0.76]} rotationY={0} bayWidth={2.5} seedOffset={3} linenMaps={bayLinenMaps} />
      <VascaraWallShelvingBay position={[15.6, 0, 0.76]} rotationY={0} bayWidth={2.5} seedOffset={4} linenMaps={bayLinenMaps} />

      <VascaraWallShelvingBay position={[18.40, 0, 3.0]} rotationY={-Math.PI / 2} bayWidth={2.6} seedOffset={2} linenMaps={bayLinenMaps} />
      <VascaraWallShelvingBay position={[18.40, 0, 6.8]} rotationY={-Math.PI / 2} bayWidth={2.6} seedOffset={5} linenMaps={bayLinenMaps} />
      <group position={[18.45, 1.52, 10.35]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[1.12, 3.04, 0.10]} />
          <meshStandardMaterial color="#ffffff" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.056]}>
          <planeGeometry args={[0.96, 2.84]} />
          <meshStandardMaterial color="#eef4f8" roughness={0.04} metalness={0.96} envMap={env} envMapIntensity={1.6} />
        </mesh>
      </group>
      <VascaraWallShelvingBay position={[18.40, 0, 13.9]} rotationY={-Math.PI / 2} bayWidth={2.6} seedOffset={7} linenMaps={bayLinenMaps} />
      <VascaraWallShelvingBay position={[18.40, 0, 17.6]} rotationY={-Math.PI / 2} bayWidth={2.6} seedOffset={9} linenMaps={bayLinenMaps} />

      {/* 5. Dark Charcoal-Slate Feature Wall on South Wall (Z = 19.96, leaving X = 9.2 clear for FullLengthMirror!) */}
      <group position={[14.25, 0, 19.96]} rotation={[0, Math.PI, 0]}>
        <group position={[-1.45, 1.52, 0]}>
          <mesh>
            <boxGeometry args={[0.96, 2.96, 0.10]} />
            <meshStandardMaterial color="#ffffff" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.056]}>
            <planeGeometry args={[0.86, 2.84]} />
            <meshBasicMaterial map={posterTex} />
          </mesh>
        </group>

        <group position={[0.25, 1.52, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.68, 2.96, 0.16]} />
            <meshStandardMaterial color="#353d44" roughness={0.42} />
          </mesh>
          <Text position={[0, 1.18, 0.09]} fontSize={0.20} fontWeight={600} color="#dce2e8" anchorX="center" anchorY="middle">
            vascara
          </Text>
          {([0.36, -0.58] as const).map((ny, ni) => (
            <group key={ni} position={[0, ny, 0.06]}>
              <mesh>
                <boxGeometry args={[1.18, 0.72, 0.08]} />
                <meshStandardMaterial color="#c4ccd4" roughness={0.22} metalness={0.82} envMap={env} />
              </mesh>
              <mesh position={[0, 0, 0.02]}>
                <boxGeometry args={[1.06, 0.60, 0.06]} />
                <meshStandardMaterial color="#586068" roughness={0.5} />
              </mesh>
              <MiniHighHeelPair position={[-0.24, -0.26, 0.05]} color={ni === 0 ? '#1b1d22' : '#d91f26'} />
              <MiniStructuredHandbag position={[0.24, -0.26, 0.05]} color={ni === 0 ? '#f5efe6' : '#e6b8c4'} scale={0.88} />
            </group>
          ))}
        </group>
      </group>

      {/* 6. TWO CENTRAL SCULPTURAL MULTI-TIERED WHITE DISPLAY PODIUM ISLANDS (Knockable!) */}
      <KnockableShopFixture id="vascara-central-podium" localPos={[11.55, 0, 6.0]} worldOffsetX={ATRIUM_SHIFT_X} radius={1.18} bumpHeight={0.16}>
        <group name="vascaraCentralPodium">
          <mesh position={[0, 0.02, 0]}>
            <boxGeometry args={[1.64, 0.04, 2.66]} />
            <meshBasicMaterial color="#ffe8ad" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.72, 0.36, 2.76]} />
            <meshPhysicalMaterial color="#ffffff" roughness={0.20} clearcoat={0.5} />
          </mesh>
          <mesh position={[0.12, 0.56, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.12, 0.32, 1.92]} />
            <meshPhysicalMaterial color="#ffffff" roughness={0.18} clearcoat={0.55} />
          </mesh>
          <mesh position={[0.08, 0.89, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.84, 0.34, 0.86]} />
            <meshPhysicalMaterial color="#ffffff" roughness={0.16} clearcoat={0.6} />
          </mesh>

          <MiniStructuredHandbag position={[-0.56, 0.40, -0.92]} rotationY={-Math.PI / 2} color="#8c4f2b" />
          <MiniStructuredHandbag position={[-0.56, 0.40, 0.92]} rotationY={-Math.PI / 2} color="#1e2026" />
          <MiniHighHeelPair position={[0.48, 0.40, -1.12]} rotationY={Math.PI / 2} color="#d91f26" />
          <MiniHighHeelPair position={[0.48, 0.40, 1.12]} rotationY={Math.PI / 2} color="#e8cfc4" />

          {shopItems.map((item, idx) => {
            const spotIdx = idx % interactiveSpots.length;
            if (spotIdx > 3) return null;
            const spot = interactiveSpots[spotIdx];
            return (
              <InteractiveBoutiqueProductSpot
                key={item.id}
                item={item}
                position={[spot[0] - 11.55, spot[1], spot[2] - 6.0]}
                worldPosition={[spot[0] + ATRIUM_SHIFT_X, spot[1], spot[2]]}
                rotationY={spot[3]}
                isSelected={selectedItemId === item.id}
                accentColor="#d91f26"
                onSelect={onSelectProduct}
              />
            );
          })}
        </group>
      </KnockableShopFixture>

      {/* Second Multi-Tiered Display Podium in Expanded South Gallery (Knockable!) */}
      <KnockableShopFixture id="vascara-central-podium-2" localPos={[11.55, 0, 14.0]} worldOffsetX={ATRIUM_SHIFT_X} radius={1.18} bumpHeight={0.16}>
        <group name="vascaraSouthPodium">
          <mesh position={[0, 0.02, 0]}>
            <boxGeometry args={[1.64, 0.04, 2.66]} />
            <meshBasicMaterial color="#ffe8ad" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.72, 0.36, 2.76]} />
            <meshPhysicalMaterial color="#ffffff" roughness={0.20} clearcoat={0.5} />
          </mesh>
          <mesh position={[0.12, 0.56, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.12, 0.32, 1.92]} />
            <meshPhysicalMaterial color="#ffffff" roughness={0.18} clearcoat={0.55} />
          </mesh>
          <mesh position={[0.08, 0.89, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.84, 0.34, 0.86]} />
            <meshPhysicalMaterial color="#ffffff" roughness={0.16} clearcoat={0.6} />
          </mesh>
          <MiniStructuredHandbag position={[0.08, 1.07, 0]} rotationY={-Math.PI / 2} color="#d91f26" scale={1.08} />
          <MiniStructuredHandbag position={[-0.56, 0.40, -0.85]} rotationY={-Math.PI / 2} color="#f5efe6" />
          <MiniStructuredHandbag position={[-0.56, 0.40, 0.85]} rotationY={-Math.PI / 2} color="#2c2428" />
          <MiniHighHeelPair position={[0.42, 0.72, -0.62]} rotationY={-Math.PI / 2} color="#1a1c22" />
          <MiniHighHeelPair position={[0.42, 0.72, 0.62]} rotationY={-Math.PI / 2} color="#c79578" />
        </group>
      </KnockableShopFixture>

      {/* Front Nested White Display Table (Knockable!) */}
      <KnockableShopFixture id="vascara-nested-table" localPos={[7.82, 0, 9.55]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.86} bumpHeight={0.14}>
        <group name="vascaraNestedTable">
          <mesh position={[0.20, 0.75, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.78, 0.06, 1.42]} />
            <meshStandardMaterial color="#ffffff" roughness={0.22} />
          </mesh>
          <mesh position={[0.20, 0.37, -0.68]} castShadow>
            <boxGeometry args={[0.78, 0.74, 0.06]} />
            <meshStandardMaterial color="#ffffff" roughness={0.22} />
          </mesh>
          <mesh position={[0.20, 0.37, 0.68]} castShadow>
            <boxGeometry args={[0.78, 0.74, 0.06]} />
            <meshStandardMaterial color="#ffffff" roughness={0.22} />
          </mesh>
          <mesh position={[-0.32, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.68, 0.055, 1.06]} />
            <meshStandardMaterial color="#ffffff" roughness={0.22} />
          </mesh>
          <mesh position={[-0.32, 0.22, -0.50]} castShadow>
            <boxGeometry args={[0.68, 0.44, 0.055]} />
            <meshStandardMaterial color="#ffffff" roughness={0.22} />
          </mesh>
          <mesh position={[-0.32, 0.22, 0.50]} castShadow>
            <boxGeometry args={[0.68, 0.44, 0.055]} />
            <meshStandardMaterial color="#ffffff" roughness={0.22} />
          </mesh>

          {shopItems.map((item, idx) => {
            const spotIdx = idx % interactiveSpots.length;
            if (spotIdx <= 3) return null;
            const spot = interactiveSpots[spotIdx];
            return (
              <InteractiveBoutiqueProductSpot
                key={item.id}
                item={item}
                position={[spot[0] - 7.82, spot[1], spot[2] - 9.55]}
                worldPosition={[spot[0] + ATRIUM_SHIFT_X, spot[1], spot[2]]}
                rotationY={spot[3]}
                isSelected={selectedItemId === item.id}
                accentColor="#d91f26"
                onSelect={onSelectProduct}
              />
            );
          })}
        </group>
      </KnockableShopFixture>

      {/* Tufted Crimson-Red Leather Try-On Benches (Knockable!) */}
      <KnockableShopFixture id="vascara-bench-north" localPos={[11.55, 0, 3.75]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.62} bumpHeight={0.11}>
        <VascaraRedTuftedBench position={[0, 0, 0]} />
      </KnockableShopFixture>
      <KnockableShopFixture id="vascara-bench-south" localPos={[11.55, 0, 16.35]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.62} bumpHeight={0.11}>
        <VascaraRedTuftedBench position={[0, 0, 0]} />
      </KnockableShopFixture>

      {/* Sleek White & Crimson Vascara Boutique POS Counter (Knockable!) */}
      <KnockableShopFixture id="vascara-pos-counter" localPos={[7.4, 0, 2.2]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.86} bumpHeight={0.14}>
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.55, 0.96, 0.68]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.20} clearcoat={0.5} />
        </mesh>
        <mesh position={[0, 0.78, 0.345]}>
          <boxGeometry args={[1.56, 0.22, 0.02]} />
          <meshStandardMaterial color="#d91f26" roughness={0.28} />
        </mesh>
        <Text position={[0, 0.78, 0.362]} fontSize={0.14} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          vascara
        </Text>
      </KnockableShopFixture>
    </group>
  );
}

/* ============================================================================
   2. LUXURY JEWELRY, WATCH & EYEWEAR BOUTIQUE ('sports' South-West Zone)
      Matching the 4 reference photos:
      - tu-kinh-trung-bay-trang-suc-6.jpg: Grey-veined marble & brushed gold glass-top L-counter
        ("KIM TUẤN MINH"), gold-framed backlit "Jewellery" wall vitrines, red digital gold price board,
        and sparkling crystal & brushed-gold chandelier
      - tu-kinh-trung-bay-trang-suc-7.jpg: Ruby-red & gold lotus-diamond feature emblem ("ROSE GOLD JEWELRY"),
        white & crimson velvet necklace busts, and cream VIP sofa + round gold coffee table with red roses
      - mau-thiet-ke-shop-dong-ho-8.jpg: Dark-walnut & brushed-brass glass island watch vitrines
        with rows of luxury watches on cream C-pillows
      - mau-cua-hang-kinh-mat-nho-9.jpg: Warm-lit oak eyewear shelves on marble wall
   ============================================================================ */

function createGoldPriceBoardTexture(): THREE.CanvasTexture {
  return mallTexture(256, 360, (ctx) => {
    ctx.fillStyle = '#681116';
    ctx.fillRect(0, 0, 256, 360);
    ctx.strokeStyle = '#e6c167';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 348);

    ctx.fillStyle = '#ffd978';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('BẢNG GIÁ VÀNG HÔM NAY', 18, 42);

    ctx.fillStyle = '#fff5d6';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('LOẠI VÀNG   MUA VÀO   BÁN RA', 16, 78);

    const rows = [
      ['VÀNG SJC', '84.50', '86.50'],
      ['NHẪN 9999', '84.20', '85.80'],
      ['VÀNG 24K', '83.90', '85.40'],
      ['VÀNG 18K', '62.40', '64.90'],
      ['VÀNG 14K', '48.30', '50.80'],
      ['BẠCH KIM', '34.50', '36.90']
    ];
    rows.forEach(([kind, buy, sell], idx) => {
      const y = 116 + idx * 36;
      ctx.fillStyle = '#ffe596';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(kind, 16, y);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillText(buy, 114, y);
      ctx.fillStyle = '#7bffb5';
      ctx.fillText(sell, 182, y);
    });

    ctx.fillStyle = '#ffd978';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('ĐẢM BẢO UY TÍN · CHẤT LƯỢNG', 28, 332);
  });
}

function createGreyVeinedMarbleTexture(): THREE.CanvasTexture {
  const tex = mallTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#b9b4ac';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(82,78,72,0.26)';
      ctx.lineWidth = 1.2 + (i % 3);
      ctx.beginPath();
      const sy = (i * 37) % 512;
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(160, sy + 42, 340, sy - 38, 512, sy + 24);
      ctx.stroke();
    }
  });
  return tex;
}

function CrystalGoldChandelier({
  position,
  env
}: {
  position: [number, number, number];
  env: THREE.Texture;
}) {
  return (
    <group position={position} name="luxuryCrystalChandelier">
      {/* Ceiling rose & gold suspension rod */}
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 0.64, 10]} />
        <meshStandardMaterial color="#e5c165" roughness={0.14} metalness={0.95} envMap={env} />
      </mesh>
      {/* Brushed Champagne-Gold Faceted Outer Crown Ring */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.68, 0.68, 0.16, 28, 1, true]} />
        <meshStandardMaterial
          color="#e8c368"
          roughness={0.14}
          metalness={0.95}
          side={THREE.DoubleSide}
          envMap={env}
          envMapIntensity={1.7}
        />
      </mesh>
      {/* Sparkling Tiered Crystal Prisms */}
      {[0.58, 0.40, 0.22].map((radius, ti) => (
        <group key={ti} position={[0, 0.02 - ti * 0.12, 0]}>
          {Array.from({ length: 16 - ti * 4 }, (_, i) => {
            const a = (i / (16 - ti * 4)) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * radius, 0, Math.sin(a) * radius]}>
                <cylinderGeometry args={[0.022, 0.014, 0.24, 8]} />
                <meshPhysicalMaterial
                  color="#fffdf8"
                  emissive="#ffeac2"
                  emissiveIntensity={0.45}
                  roughness={0.05}
                  clearcoat={1}
                />
              </mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
}

function WalnutGlassWatchIsland({
  position,
  env
}: {
  position: [number, number, number];
  env: THREE.Texture;
}) {
  const watchConfigs: Array<[number, number, string, string, string]> = [
    [-0.36, -0.18, '#e6be74', '#16263d', '#382419'],
    [-0.12, -0.18, '#dce2ea', '#0f172a', '#dce2ea'],
    [0.12, -0.18, '#e8b396', '#2a181c', '#4a2c20'],
    [0.36, -0.18, '#e6be74', '#0d4a38', '#e6be74'],
    [-0.36, 0.18, '#dce2ea', '#1e3a5f', '#1c2026'],
    [-0.12, 0.18, '#e8b396', '#fffaf0', '#6e3f2d'],
    [0.12, 0.18, '#e6be74', '#1c1e24', '#2a1d17'],
    [0.36, 0.18, '#dce2ea', '#123d32', '#dce2ea']
  ];

  return (
    <group position={position} name="walnutWatchIsland">
      {/* Dark Charcoal Leather & Rich Walnut Cabinet Base with Brushed Brass Trim (matching photo 4!) */}
      <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.18, 0.72, 0.78]} />
        <meshStandardMaterial color="#23262d" roughness={0.46} />
      </mesh>
      <mesh position={[0, 0.73, 0]}>
        <boxGeometry args={[1.22, 0.045, 0.82]} />
        <meshStandardMaterial color="#9c6a3e" roughness={0.35} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[1.20, 0.05, 0.80]} />
        <meshStandardMaterial color="#d6ad60" roughness={0.18} metalness={0.90} envMap={env} />
      </mesh>

      {/* Warm Cream Velvet Watch Display Bed */}
      <mesh position={[0, 0.77, 0]} receiveShadow>
        <boxGeometry args={[1.08, 0.04, 0.68]} />
        <meshStandardMaterial color="#f6efe0" roughness={0.68} />
      </mesh>

      {/* 8 Detailed 3D Luxury Wristwatches on Cream C-Pillows */}
      {watchConfigs.map(([wx, wz, caseCol, dialCol, strapCol], idx) => (
        <MiniLuxuryWatchOnPillow
          key={idx}
          position={[wx, 0.79, wz]}
          rotationY={Math.PI / 2}
          caseColor={caseCol}
          dialColor={dialCol}
          strapColor={strapCol}
        />
      ))}

      {/* Ultra-Clear Framed Glass Vitrine Hood */}
      <mesh position={[0, 0.96, 0]} renderOrder={5}>
        <boxGeometry args={[1.14, 0.36, 0.74]} />
        <meshPhysicalMaterial
          color="#f4fbff"
          transparent
          opacity={0.22}
          roughness={0.04}
          clearcoat={1}
          envMap={env}
          envMapIntensity={1.5}
          depthWrite={false}
        />
      </mesh>
      {/* Thin Matte-Black Top Vitrine Frame */}
      <mesh position={[0, 1.14, 0]}>
        <boxGeometry args={[1.15, 0.018, 0.75]} />
        <meshStandardMaterial color="#181a20" roughness={0.3} metalness={0.7} />
      </mesh>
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
  const marbleTex = useMemo(createGreyVeinedMarbleTexture, []);
  const { downConeAlpha, softRadialAlpha } = useRetailLightingAlphaTextures();

  // Uniqlo-grade luxury boutique PBR materials: Calacatta cream-gold marble, dark Nero marble, fluted cream walls & oak joinery
  const calacattaFloorMaps = useMemo(
    () =>
      createRetailTileMaps({
        baseColors: ['#f3ede2', '#eee7da', '#f7f2e8', '#eae1d2'],
        groutColor: '#cfc4b2',
        veinLight: 'rgba(255,252,244,0.48)',
        veinDark: 'rgba(168,144,104,0.24)',
        gridCount: 4,
        repeatX: 4,
        repeatY: 4
      }),
    []
  );
  const darkMarbleFloorMaps = useMemo(
    () =>
      createRetailTileMaps({
        baseColors: ['#2d3038', '#272a32', '#32363f', '#24272f'],
        groutColor: '#181a20',
        veinLight: 'rgba(224,205,165,0.26)',
        veinDark: 'rgba(14,16,20,0.40)',
        gridCount: 2,
        repeatX: 2,
        repeatY: 3
      }),
    []
  );
  const flutedCreamWallMaps = useMemo(
    () =>
      createArchitecturalPlasterMaps({
        baseColor: '#f3ede2',
        highlightColor: '#fcf9f3',
        shadowColor: '#dfd6c7',
        repeatX: 10,
        repeatY: 2,
        verticalFlutes: true
      }),
    []
  );
  const darkSlateWallMaps = useMemo(
    () =>
      createArchitecturalPlasterMaps({
        baseColor: '#24272e',
        highlightColor: 'rgba(82,88,100,0.22)',
        shadowColor: 'rgba(14,16,20,0.28)',
        repeatX: 4,
        repeatY: 2
      }),
    []
  );
  const eyewearOakMaps = useMemo(
    () =>
      createRetailWoodMaps({
        tones: ['#b98750', '#d1a269', '#bf8e56'],
        grainDark: 'rgba(84,48,18,0.24)',
        grainLight: 'rgba(248,218,172,0.28)',
        repeatX: 2,
        repeatY: 1
      }),
    []
  );

  useEffect(() => {
    return () => {
      goldBoardTex.dispose();
      marbleTex.dispose();
      calacattaFloorMaps.colorMap.dispose();
      calacattaFloorMaps.bumpMap.dispose();
      darkMarbleFloorMaps.colorMap.dispose();
      darkMarbleFloorMaps.bumpMap.dispose();
      flutedCreamWallMaps.colorMap.dispose();
      flutedCreamWallMaps.bumpMap.dispose();
      darkSlateWallMaps.colorMap.dispose();
      darkSlateWallMaps.bumpMap.dispose();
      eyewearOakMaps.colorMap.dispose();
      eyewearOakMaps.bumpMap.dispose();
    };
  }, [
    goldBoardTex,
    marbleTex,
    calacattaFloorMaps,
    darkMarbleFloorMaps,
    flutedCreamWallMaps,
    darkSlateWallMaps,
    eyewearOakMaps
  ]);

  // Component is wrapped in <group position={[-ATRIUM_SHIFT_X, 0, 0]}> in AeonMallWorld
  const centerX = (shop.bounds.minX + shop.bounds.maxX) / 2 + ATRIUM_SHIFT_X; // -11.95
  const centerZ = (shop.bounds.minZ + shop.bounds.maxZ) / 2; // 10.35
  const width = shop.bounds.maxX - shop.bounds.minX; // 13.5
  const depth = shop.bounds.maxZ - shop.bounds.minZ; // 19.7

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

  // Interactive clickable catalog spots across the Gold Jewelry Counter, Watch Islands & Eyewear Counter
  const interactiveSpots: Array<[number, number, number, number]> = [
    [-13.65, 1.07, 4.3, Math.PI / 2],
    [-13.65, 1.07, 6.1, Math.PI / 2],
    [-9.25, 1.15, 4.05, Math.PI / 2],
    [-9.25, 1.15, 8.05, Math.PI / 2],
    [-14.75, 1.02, 19.05, 0],
    [-15.95, 1.02, 19.05, 0]
  ];

  return (
    <group name="luxuryJewelryWatchBoutique">
      <pointLight position={[-11.8, 3.65, 10.35]} color="#ffebc6" intensity={2.8} distance={19.0} decay={2} />

      {/* 1. Polished Calacatta Cream-Gold Veined Luxury Marble Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, 0.006, centerZ]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          color="#ffffff"
          map={calacattaFloorMaps.colorMap}
          bumpMap={calacattaFloorMaps.bumpMap}
          bumpScale={0.009}
          roughness={0.16}
          metalness={0.08}
          envMap={env}
          envMapIntensity={0.86}
        />
      </mesh>
      {/* Polished Nero Marquina Dark Marble Accent Carpet Zone under Watch Islands */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-9.25, 0.009, 10.05]} receiveShadow>
        <planeGeometry args={[3.4, 14.2]} />
        <meshStandardMaterial
          color="#ffffff"
          map={darkMarbleFloorMaps.colorMap}
          bumpMap={darkMarbleFloorMaps.bumpMap}
          bumpScale={0.008}
          roughness={0.14}
          metalness={0.14}
          envMap={env}
          envMapIntensity={0.94}
        />
      </mesh>

      {/* Architectural Coffered Boutique Ceiling + Golden Recessed Cove + Volumetric Spotlights */}
      <group name="jewelryArchitecturalCeiling">
        <mesh position={[centerX, 4.64, centerZ]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[width, depth]} />
          <meshStandardMaterial color="#f6f2ea" roughness={0.58} metalness={0.06} />
        </mesh>
        {[
          [centerX, 4.60, 0.70, width - 0.4, 0.024, 0.04],
          [centerX, 4.60, 19.98, width - 0.4, 0.024, 0.04],
          [-18.48, 4.60, centerZ, 0.04, 0.024, depth - 0.4]
        ].map(([cx, cy, cz, cw, ch, cd], i) => (
          <mesh key={`jcove-${i}`} position={[cx, cy, cz]}>
            <boxGeometry args={[cw, ch, cd]} />
            <meshStandardMaterial color="#fff3d2" emissive="#ffd175" emissiveIntensity={1.95} toneMapped={false} />
          </mesh>
        ))}
        <RetailCeilingDownlightGrid
          ceilingY={4.64}
          positions={ceilingDownlights}
          coneAlpha={downConeAlpha}
          poolAlpha={softRadialAlpha}
          bezelColor="#d8b464"
          emissiveColor="#fff4d6"
          coneColor="#ffe4a8"
          coneLength={2.95}
          coneOpacity={0.072}
          floorPoolY={0.011}
          floorPoolOpacity={0.085}
        />
      </group>

      {/* Grounded contact shadows */}
      <SoftContactShadow position={[-13.85, 0.010, 5.2]} width={1.32} depth={3.85} opacity={0.34} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-13.85, 0.010, 13.4]} width={1.32} depth={3.85} opacity={0.34} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-9.25, 0.011, 4.05]} width={1.58} depth={1.18} opacity={0.36} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-9.25, 0.011, 8.05]} width={1.58} depth={1.18} opacity={0.36} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-9.25, 0.011, 12.05]} width={1.58} depth={1.18} opacity={0.36} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-9.25, 0.011, 16.05]} width={1.58} depth={1.18} opacity={0.36} alphaMap={softRadialAlpha} />

      {/* 2. Storefront Overhead Brushed Champagne-Gold & Obsidian Signboard spanning 19.4m */}
      <group position={[-5.12, 4.22, centerZ]} rotation={[0, Math.PI / 2, 0]}>
        <group position={[0, 0, 0.19]}>
          <mesh>
            <boxGeometry args={[19.4, 0.92, 0.10]} />
            <meshStandardMaterial color="#e4c068" roughness={0.15} metalness={0.94} envMap={env} envMapIntensity={1.65} />
          </mesh>
          <mesh position={[0, 0, 0.025]}>
            <boxGeometry args={[19.22, 0.78, 0.10]} />
            <meshStandardMaterial color="#191b22" roughness={0.28} metalness={0.35} />
          </mesh>
          <Text position={[0, 0.11, 0.09]} fontSize={0.38} fontWeight={700} color="#f5d47e" anchorX="center" anchorY="middle">
            TRANG SỨC & ĐỒNG HỒ · KIM TUẤN MINH
          </Text>
          <Text position={[0, -0.21, 0.09]} fontSize={0.14} fontWeight={600} color="#fff6df" anchorX="center" anchorY="middle">
            KIM TUẤN MINH · ROSE GOLD JEWELRY · LUXURY SWISS WATCHES & EYEWEAR
          </Text>
        </group>
      </group>

      {/* 3. Two Sparkling Crystal & Brushed-Gold Overhead Chandeliers */}
      <CrystalGoldChandelier position={[-11.6, 3.88, 6.0]} env={env} />
      <CrystalGoldChandelier position={[-11.6, 3.88, 14.2]} env={env} />

      {/* 4. Expanded Boutique Perimeter Walls */}
      <mesh position={[centerX, 2.32, 0.52]} receiveShadow>
        <boxGeometry args={[width, 4.64, 0.10]} />
        <meshStandardMaterial color="#ffffff" map={flutedCreamWallMaps.colorMap} bumpMap={flutedCreamWallMaps.bumpMap} bumpScale={0.015} roughness={0.46} envMap={env} envMapIntensity={0.26} />
      </mesh>
      <mesh position={[-18.66, 2.32, centerZ]} receiveShadow>
        <boxGeometry args={[0.12, 4.64, depth]} />
        <meshStandardMaterial color="#ffffff" map={flutedCreamWallMaps.colorMap} bumpMap={flutedCreamWallMaps.bumpMap} bumpScale={0.015} roughness={0.46} envMap={env} envMapIntensity={0.26} />
      </mesh>
      <mesh position={[centerX, 2.32, 20.16]} receiveShadow>
        <boxGeometry args={[width, 4.64, 0.10]} />
        <meshStandardMaterial color="#ffffff" map={darkSlateWallMaps.colorMap} bumpMap={darkSlateWallMaps.bumpMap} bumpScale={0.010} roughness={0.50} envMap={env} envMapIntensity={0.24} />
      </mesh>

      {/* 5. NORTH WALL FEATURE: Digital Gold Price Board + Ruby-Red & Gold Emblem */}
      <group position={[-15.2, 2.28, 0.62]}>
        <mesh castShadow>
          <boxGeometry args={[1.42, 1.92, 0.08]} />
          <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} envMap={env} />
        </mesh>
        <mesh position={[0, 0, 0.046]}>
          <planeGeometry args={[1.28, 1.78]} />
          <meshBasicMaterial map={goldBoardTex} />
        </mesh>
      </group>

      <group position={[-10.4, 2.28, 0.62]}>
        <mesh castShadow>
          <boxGeometry args={[3.6, 1.76, 0.08]} />
          <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} envMap={env} />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <boxGeometry args={[3.46, 1.64, 0.06]} />
          <meshPhysicalMaterial color="#8f161c" roughness={0.22} clearcoat={0.75} />
        </mesh>
        <mesh position={[0, 0.30, 0.068]} rotation={[0, 0, Math.PI / 4]}>
          <ringGeometry args={[0.18, 0.24, 4]} />
          <meshBasicMaterial color="#f6d67e" />
        </mesh>
        <mesh position={[0, 0.30, 0.070]}>
          <ringGeometry args={[0.18, 0.24, 4]} />
          <meshBasicMaterial color="#f6d67e" />
        </mesh>
        <Text position={[0, -0.22, 0.072]} fontSize={0.26} fontWeight={700} color="#f7d882" anchorX="center" anchorY="middle">
          ROSE GOLD
        </Text>
        <Text position={[0, -0.50, 0.072]} fontSize={0.125} fontWeight={700} color="#fff2cc" anchorX="center" anchorY="middle">
          JEWELRY & DIAMONDS
        </Text>
      </group>

      {/* 6. WEST BACK WALL (X = -18.42): Twin Gold-Framed Backlit "KIM TUẤN MINH" Wall Vitrines */}
      {([5.8, 14.2] as const).map((wz, wi) => (
        <group key={`ktm-wall-${wi}`} position={[-18.40, 0, wz]} rotation={[0, Math.PI / 2, 0]}>
          <group position={[0, 2.42, 0]}>
            <mesh castShadow>
              <boxGeometry args={[2.15, 1.38, 0.16]} />
              <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} envMap={env} />
            </mesh>
            <mesh position={[0, 0, 0.085]}>
              <planeGeometry args={[2.02, 1.26]} />
              <meshBasicMaterial color="#fbf9f5" />
            </mesh>
            <mesh position={[0, 0.22, 0.092]} rotation={[0, 0, Math.PI / 4]}>
              <ringGeometry args={[0.16, 0.22, 4]} />
              <meshBasicMaterial color="#d4a644" />
            </mesh>
            <Text position={[0, -0.24, 0.095]} fontSize={0.19} fontWeight={700} color="#7a5a1e" anchorX="center" anchorY="middle">
              KIM TUẤN MINH
            </Text>
          </group>

          {([-2.05, 2.05] as const).map((vx, vi) => (
            <group key={vi} position={[vx, 2.08, 0]}>
              <mesh castShadow>
                <boxGeometry args={[1.68, 2.18, 0.26]} />
                <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} envMap={env} />
              </mesh>
              <mesh position={[0, 0.90, 0.135]}>
                <planeGeometry args={[1.56, 0.28]} />
                <meshStandardMaterial color="#f5e6c4" roughness={0.3} />
              </mesh>
              <Text position={[0, 0.90, 0.145]} fontSize={0.13} fontWeight={700} color="#7a581c" anchorX="center" anchorY="middle">
                Jewellery
              </Text>
              <mesh position={[0, -0.14, -0.08]}>
                <planeGeometry args={[1.54, 1.72]} />
                <meshBasicMaterial color="#fffcf5" />
              </mesh>
              {([-0.55, 0.15] as const).map((sy, si) => (
                <group key={si} position={[0, sy, 0]}>
                  <mesh>
                    <boxGeometry args={[1.54, 0.024, 0.22]} />
                    <meshStandardMaterial color="#e5c165" roughness={0.2} metalness={0.9} />
                  </mesh>
                  <VelvetNecklaceBust position={[-0.38, 0.02, 0.02]} bustColor={si === 0 ? '#9e1922' : '#1b1d24'} />
                  <VelvetNecklaceBust position={[0.38, 0.02, 0.02]} bustColor={si === 0 ? '#f7f5f0' : '#9e1922'} />
                </group>
              ))}
            </group>
          ))}
        </group>
      ))}

      {/* 7. TWO GREY-VEINED MARBLE & BRUSHED-GOLD GLASS-TOP JEWELRY SHOWCASE COUNTERS (Knockable!) */}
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
            <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.82, 0.76, 3.36]} />
              <meshStandardMaterial map={marbleTex} roughness={0.25} metalness={0.08} />
            </mesh>
            <mesh position={[0, 0.03, 0]}>
              <boxGeometry args={[0.86, 0.06, 3.40]} />
              <meshStandardMaterial color="#e5c165" roughness={0.14} metalness={0.95} envMap={env} />
            </mesh>
            <mesh position={[0, 0.77, 0]}>
              <boxGeometry args={[0.88, 0.05, 3.42]} />
              <meshStandardMaterial color="#e5c165" roughness={0.14} metalness={0.95} envMap={env} />
            </mesh>
            <Text position={[0.425, 0.38, 0]} rotation={[0, Math.PI / 2, 0]} fontSize={0.17} fontWeight={700} color="#fff6dc" anchorX="center" anchorY="middle">
              KIM TUẤN MINH
            </Text>

            {[-1.1, 0, 1.1].map((tz, ti) => (
              <group key={ti} position={[0, 0.81, tz]}>
                <mesh receiveShadow>
                  <boxGeometry args={[0.64, 0.035, 0.86]} />
                  <meshStandardMaterial color="#fcfbf8" roughness={0.7} />
                </mesh>
                {[-0.26, -0.08, 0.10, 0.28].map((rz, ri) =>
                  [-0.18, 0, 0.18].map((rx, xi) => (
                    <mesh key={`${ri}-${xi}`} position={[rx, 0.028, rz]}>
                      <torusGeometry args={[0.016, 0.004, 8, 14]} />
                      <meshStandardMaterial color="#f5ca69" roughness={0.12} metalness={0.96} />
                    </mesh>
                  ))
                )}
              </group>
            ))}

            <mesh position={[0, 0.93, 0]} renderOrder={5}>
              <boxGeometry args={[0.82, 0.26, 3.36]} />
              <meshPhysicalMaterial color="#f5fcff" transparent opacity={0.20} roughness={0.04} clearcoat={1} envMap={env} envMapIntensity={1.55} depthWrite={false} />
            </mesh>
            <mesh position={[0, 1.06, 0]}>
              <boxGeometry args={[0.84, 0.022, 3.38]} />
              <meshStandardMaterial color="#e5c165" roughness={0.14} metalness={0.95} envMap={env} />
            </mesh>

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

      {/* 8. FOUR DARK-WALNUT & BRUSHED-BRASS LUXURY WATCH ISLAND VITRINES (Knockable!) */}
      {(
        [
          ['jewelry-watch-island-n', 4.05, 2],
          ['jewelry-watch-island-mid-n', 8.05, 3],
          ['jewelry-watch-island-mid-s', 12.05, -1],
          ['jewelry-watch-island-s', 16.05, -1]
        ] as const
      ).map(([wid, zPos, targetSpotIdx]) => (
        <KnockableShopFixture
          key={wid}
          id={wid}
          localPos={[-9.25, 0, zPos]}
          worldOffsetX={-ATRIUM_SHIFT_X}
          radius={0.78}
          bumpHeight={0.14}
        >
          <WalnutGlassWatchIsland position={[0, 0, 0]} env={env} />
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

      {/* 9. DESIGNER EYEWEAR WALL DISPLAY & OAK DRAWER CABINET (South-West Wall Z = 19.68) */}
      <group position={[-15.35, 0, 19.68]} rotation={[0, Math.PI, 0]}>
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.85, 0.88, 0.56]} />
          <meshStandardMaterial color="#ffffff" map={eyewearOakMaps.colorMap} bumpMap={eyewearOakMaps.bumpMap} bumpScale={0.011} roughness={0.44} />
        </mesh>
        <mesh position={[0, 2.02, -0.18]}>
          <planeGeometry args={[2.72, 2.20]} />
          <meshBasicMaterial color="#fbfaf6" />
        </mesh>
        {([-1.34, 1.34] as const).map((lx, li) => (
          <mesh key={`ew-led-${li}`} position={[lx, 2.02, -0.14]}>
            <boxGeometry args={[0.025, 2.16, 0.025]} />
            <meshStandardMaterial color="#fff3d2" emissive="#ffd88c" emissiveIntensity={2.0} toneMapped={false} />
          </mesh>
        ))}
        {[1.22, 1.66, 2.10, 2.54].map((sy, si) => (
          <group key={si} position={[0, sy, -0.04]}>
            <mesh castShadow>
              <boxGeometry args={[2.64, 0.036, 0.24]} />
              <meshStandardMaterial color="#ffffff" map={eyewearOakMaps.colorMap} bumpMap={eyewearOakMaps.bumpMap} bumpScale={0.010} roughness={0.42} />
            </mesh>
            {[-1.0, -0.5, 0, 0.5, 1.0].map((ex, ei) => (
              <MiniDesignerEyewear
                key={ei}
                position={[ex, 0.02, 0.03]}
                frameColor={(si + ei) % 2 === 0 ? '#5c3419' : '#d8b25c'}
                lensColor={(si + ei) % 3 === 0 ? '#1e242e' : '#3d281e'}
              />
            ))}
          </group>
        ))}
      </group>

      {/* 10. VIP CREAM LOUNGE SOFA & ROUND GOLD COFFEE TABLE WITH RED ROSES (Knockable!) */}
      <KnockableShopFixture
        id="jewelry-vip-lounge"
        localPos={[-6.85, 0, 17.35]}
        rotationY={-Math.PI / 2}
        worldOffsetX={-ATRIUM_SHIFT_X}
        radius={0.92}
        bumpHeight={0.13}
      >
        <mesh position={[0, 0.22, -0.25]} castShadow receiveShadow>
          <boxGeometry args={[1.46, 0.36, 0.68]} />
          <meshStandardMaterial color="#f7f3ea" roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.56, -0.53]} castShadow>
          <boxGeometry args={[1.46, 0.42, 0.14]} />
          <meshStandardMaterial color="#f7f3ea" roughness={0.62} />
        </mesh>
        <group position={[0, 0, 0.52]}>
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.36, 0.36, 0.42, 18, 1, true]} />
            <meshStandardMaterial color="#e5c165" roughness={0.18} metalness={0.92} wireframe />
          </mesh>
          <mesh position={[0, 0.44, 0]}>
            <cylinderGeometry args={[0.38, 0.38, 0.022, 22]} />
            <meshPhysicalMaterial color="#eef8fa" transparent opacity={0.42} roughness={0.05} clearcoat={1} />
          </mesh>
          <mesh position={[0, 0.52, 0]}>
            <cylinderGeometry args={[0.045, 0.035, 0.14, 10]} />
            <meshStandardMaterial color="#1d2026" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.64, 0]} castShadow>
            <sphereGeometry args={[0.12, 12, 10]} />
            <meshStandardMaterial color="#c91824" roughness={0.5} />
          </mesh>
        </group>
      </KnockableShopFixture>

      {/* Remaining Interactive Clickable Catalog Items (Eyewear counter spots indices 4..5) */}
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
