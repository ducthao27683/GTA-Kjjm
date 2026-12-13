import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshReflectorMaterial, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import {
  ATRIUM_SHIFT_X,
  ATRIUM_SHIFT_Z,
  COLLISION_BOXES,
  getShopConfig,
  SHOPS_LAYOUT,
  type ShopZoneConfig
} from './mallLayout';
import { DetailedDisplayProduct, ShopWallDecor } from './ShopDisplayModels';
import { UniqloStoreInterior } from './UniqloStoreInterior';
import {
  AeonMallChasingLedSign,
  AtriumArchitecture,
  createRetailEnvironment,
  mallTexture
} from './AtriumArchitecture';
import {
  HighlandsCafeInterior,
  LuxuryGlassMainEntranceAndExterior,
  WinMartSupermarketExpansion
} from './EntranceAndWinmart';
import {
  LuxuryJewelryWatchInterior,
  VascaraBoutiqueInterior
} from './VascaraAndJewelryStores';
import { livePlayerTransform } from './characterRefinement';
import { liveCarState } from './carState';
import { KnockableShopFixture } from './KnockableShopFixture';
import type { CatalogItem } from '../types/catalog';

function createAtriumFloorMaps() {
  const repeat = (texture: THREE.Texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(28, 12);
    return texture;
  };
  const color = repeat(mallTexture(512, 512, (ctx) => {
    const tones = ['#ded9ce', '#eae6dd', '#d6d2c9', '#e0ceb1'];
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 128, y = Math.floor(i / 4) * 128;
      ctx.fillStyle = '#b6aea2';
      ctx.fillRect(x, y, 128, 128);
      ctx.fillStyle = tones[(i * 11 + Math.floor(i / 4)) % tones.length];
      ctx.fillRect(x + 1.4, y + 1.4, 125.2, 125.2);
      if (i % 3 === 0 || i % 5 === 0) {
        ctx.fillStyle = i % 3 === 0 ? '#bea78b36' : '#aaa99f40';
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 2);
        ctx.lineTo(x + 126, y + 126);
        ctx.lineTo(x + 126, y + 2);
        ctx.fill();
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 2, y + 2, 124, 124);
      ctx.clip();
      for (let j = 0; j < 13; j++) {
        const h = j * 17.1 % 140 - 10;
        ctx.lineWidth = .6 + j % 4 * .4;
        ctx.strokeStyle = j % 3 ? '#ffffff31' : '#83796d21';
        ctx.beginPath();
        ctx.moveTo(x - 5, y + h);
        ctx.bezierCurveTo(x + 36, y + h + 20, x + 87, y + h - 26, x + 132, y + h - 40);
        ctx.stroke();
      }
      ctx.restore();
    }
  }));
  const surface = repeat(mallTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#cecece';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 128, y = Math.floor(i / 4) * 128;
      const level = 77 + (i * 7) % 38;
      ctx.fillStyle = `rgb(${level},${level},${level})`;
      ctx.fillRect(x + 2, y + 2, 124, 124);
    }
  }));
  surface.colorSpace = THREE.NoColorSpace;
  return { color, surface };
}

function getDisplayRotationForShelf(
  shop: ShopZoneConfig,
  pos: [number, number, number],
  idx: number
): number {
  if (idx === 3) {
    return pos[2] < 0 ? 0 : Math.PI;
  }
  return shop.side === 'west' ? Math.PI / 2 : -Math.PI / 2;
}

function FullLengthMirror({
  shop,
  env,
  onActivateMirror
}: {
  shop: ShopZoneConfig;
  env: THREE.Texture;
  onActivateMirror: (shopId: ShopZoneConfig['id']) => void;
}) {
  const isHiddenForClearLens = useGameStore(
    (s) => s.isMirrorMode && s.isClearMirrorView && s.mirrorShopId === shop.id
  );
  // Only render a live planar reflection pass for the shop the player is currently inside or mirroring.
  // Eliminates 4x full-scene render passes per frame while keeping active boutique mirrors sharp!
  const isActiveMirror = useGameStore(
    (s) =>
      (s.currentShopId === shop.id || (s.isMirrorMode && s.mirrorShopId === shop.id)) &&
      !(s.isMirrorMode && s.isClearMirrorView && s.mirrorShopId === shop.id)
  );

  return (
    <group
      position={shop.mirrorPosition}
      rotation={[0, shop.mirrorRotationY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onActivateMirror(shop.id);
      }}
    >
      {/* Mirror Frame & Reflective Glass (hidden when camera looks directly out from inside the mirror in Clear View mode!) */}
      <group visible={!isHiddenForClearLens}>
        {/* Natural Oak Wood Frame for UNIQLO (Photo 3!) or Champagne-Gold Frame for other boutiques */}
        <mesh position={[0, 1.32, -0.04]} castShadow>
          <boxGeometry args={[1.64, 2.52, 0.08]} />
          <meshStandardMaterial
            color={shop.id === 'clothing' ? '#d9ab5a' : '#c9a96e'}
            roughness={shop.id === 'clothing' ? 0.48 : 0.28}
            metalness={shop.id === 'clothing' ? 0.08 : 0.72}
          />
        </mesh>
        {/* Top decorative crown bar */}
        <mesh position={[0, 2.61, 0.02]}>
          <boxGeometry args={[1.72, 0.08, 0.14]} />
          <meshStandardMaterial
            color={shop.id === 'clothing' ? '#ED1D24' : '#e3c992'}
            roughness={0.28}
            metalness={shop.id === 'clothing' ? 0.1 : 0.75}
          />
        </mesh>

        {/* Crisp High-Clarity Reflective Mirror Surface (live planar reflection only when inside this shop) */}
        <mesh position={[0, 1.32, 0.015]}>
          <planeGeometry args={[1.46, 2.34]} />
          {isActiveMirror ? (
            <MeshReflectorMaterial
              mirror={0.98}
              resolution={768}
              mixBlur={0}
              mixStrength={1.0}
              roughness={0}
              metalness={0.02}
              color="#ffffff"
            />
          ) : (
            <meshStandardMaterial
              color="#edf2f7"
              roughness={0.05}
              metalness={0.92}
              envMap={env}
              envMapIntensity={1.25}
            />
          )}
        </mesh>

        {/* Label above mirror */}
        <Text
          position={[0, 2.78, 0.05]}
          fontSize={0.14}
          fontWeight={700}
          color={shop.accentColor}
          anchorX="center"
          anchorY="middle"
        >
          {shop.id === 'clothing' ? 'UNIQLO FITTING MIRROR' : 'GƯƠNG SOI TOÀN THÂN'}
        </Text>
      </group>

      {/* Clear Stand Zone Rug directly in front of mirror */}
      <group position={[0, 0.013, 1.88]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[0.72, 28]} />
          <meshStandardMaterial color="#ffffff" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.64, 0.72, 28]} />
          <meshBasicMaterial color={shop.accentColor} />
        </mesh>
        <Text
          position={[0, 0.01, 0.42]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.11}
          color={shop.accentColor}
          anchorX="center"
          anchorY="middle"
        >
          VÙNG SOI GƯƠNG
        </Text>
      </group>
    </group>
  );
}

function createLaptopPosScreenTexture(brandLabel: string, accentColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 210;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Crisp bright POS Retail UI background
    ctx.fillStyle = '#f6f8fc';
    ctx.fillRect(0, 0, 320, 210);

    // Top brand header bar
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, 320, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`${brandLabel} · POS CASHIER`, 12, 22);

    // Left order list cards
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(10, 44, 188, 154);
    ctx.strokeStyle = '#dde3ee';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 44, 188, 154);

    const rows = [
      ['Áo Polo / Blouse (Size M)', '429.000đ'],
      ['Chân Váy A-Line (Size S)', '490.000đ'],
      ['Ưu đãi thành viên AEON', '-50.000đ']
    ];
    rows.forEach(([name, price], i) => {
      const y = 66 + i * 38;
      ctx.fillStyle = i === 2 ? '#e8f5ee' : '#f3f5fa';
      ctx.fillRect(16, y - 14, 176, 28);
      ctx.fillStyle = '#232733';
      ctx.font = '600 10px sans-serif';
      ctx.fillText(name, 22, y + 3);
      ctx.fillStyle = i === 2 ? '#1e824c' : accentColor;
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(price, 140, y + 3);
    });

    // Right summary & checkout panel
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(206, 44, 104, 154);
    ctx.strokeRect(206, 44, 104, 154);

    ctx.fillStyle = '#687082';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('TỔNG CỘNG', 216, 66);
    ctx.fillStyle = '#181c24';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('869.000đ', 216, 88);

    // Mini sales bar chart
    const bars = [26, 38, 32, 48, 42];
    bars.forEach((bh, bi) => {
      ctx.fillStyle = bi === 3 ? accentColor : '#bfd0e6';
      ctx.fillRect(216 + bi * 17, 148 - bh, 11, bh);
    });

    // Green Pay button
    ctx.fillStyle = '#1f9d62';
    ctx.fillRect(214, 160, 88, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('THANH TOÁN', 222, 178);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function CashierBarStool({
  position,
  accentColor
}: {
  position: [number, number, number];
  accentColor: string;
}) {
  return (
    <group position={position}>
      {/* Chrome circular floor base */}
      <mesh position={[0, 0.014, 0]} receiveShadow>
        <cylinderGeometry args={[0.19, 0.20, 0.024, 20]} />
        <meshStandardMaterial color="#d4d9e2" roughness={0.22} metalness={0.82} />
      </mesh>
      {/* Central gas-lift chrome column */}
      <mesh position={[0, 0.36, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.028, 0.68, 12]} />
        <meshStandardMaterial color="#dce1ea" roughness={0.20} metalness={0.85} />
      </mesh>
      {/* Chrome circular footrest ring */}
      <mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.135, 0.011, 8, 20]} />
        <meshStandardMaterial color="#cfd5df" roughness={0.22} metalness={0.85} />
      </mesh>
      {/* Padded round bar stool cushion + shop accent trim */}
      <mesh position={[0, 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.175, 0.165, 0.075, 22]} />
        <meshStandardMaterial color="#2a2831" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.742, 0]}>
        <cylinderGeometry args={[0.178, 0.178, 0.016, 22]} />
        <meshStandardMaterial color={accentColor} roughness={0.45} />
      </mesh>
      {/* Low ergonomic curved bar-stool backrest lip (outer customer side +Z) */}
      <mesh position={[0, 0.82, 0.135]} rotation={[-0.18, 0, 0]} castShadow>
        <boxGeometry args={[0.26, 0.13, 0.045]} />
        <meshStandardMaterial color="#2a2831" roughness={0.52} />
      </mesh>
    </group>
  );
}

function CashierLaptop3D({
  position,
  rotationY,
  screenTex,
  accentColor
}: {
  position: [number, number, number];
  rotationY: number;
  screenTex: THREE.CanvasTexture;
  accentColor: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Sleek silver-aluminum unibody Laptop Base */}
      <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.36, 0.015, 0.245]} />
        <meshStandardMaterial color="#d9dfe8" roughness={0.24} metalness={0.76} />
      </mesh>
      {/* Recessed dark Chiclet Keyboard Matrix */}
      <mesh position={[0, 0.0165, -0.022]}>
        <boxGeometry args={[0.305, 0.003, 0.118]} />
        <meshStandardMaterial color="#1e222b" roughness={0.62} metalness={0.15} />
      </mesh>
      {/* Precision glass Trackpad */}
      <mesh position={[0, 0.0162, 0.074]}>
        <boxGeometry args={[0.105, 0.002, 0.056]} />
        <meshStandardMaterial color="#c6cdd8" roughness={0.28} metalness={0.65} />
      </mesh>

      {/* Hinged Open Thin-Bezel Laptop Lid & Glowing IPS POS Screen (tilted open 112 deg toward Staff/Cashier) */}
      <group position={[0, 0.016, -0.118]} rotation={[-0.36, 0, 0]}>
        {/* Aluminum outer display shell */}
        <mesh position={[0, 0.118, 0]} castShadow>
          <boxGeometry args={[0.36, 0.236, 0.010]} />
          <meshStandardMaterial color="#d2d8e2" roughness={0.24} metalness={0.78} />
        </mesh>
        {/* Dark inner glass bezel */}
        <mesh position={[0, 0.118, 0.0056]}>
          <planeGeometry args={[0.346, 0.222]} />
          <meshStandardMaterial color="#12151c" roughness={0.22} />
        </mesh>
        {/* Crisp Illuminated POS Cashier Dashboard Screen */}
        <mesh position={[0, 0.119, 0.0068]}>
          <planeGeometry args={[0.326, 0.202]} />
          <meshBasicMaterial map={screenTex} />
        </mesh>
        {/* Subtle glowing brand emblem on the back of the Laptop lid (visible from customer bar side!) */}
        <mesh position={[0, 0.122, -0.0058]} rotation={[0, Math.PI, 0]}>
          <circleGeometry args={[0.022, 18]} />
          <meshBasicMaterial color={accentColor} />
        </mesh>
      </group>
    </group>
  );
}

function CheckoutCounter({ shop }: { shop: ShopZoneConfig }) {
  const isUniqlo = shop.id === 'clothing';
  // Place Laptop on the exact end of the Cashier Bar adjacent to the standing Sales Staff NPC!
  const staffSideLocalX = (shop.side === 'west') === (shop.counterRotationY === 0) ? 1 : -1;
  const barSideLocalX = -staffSideLocalX;

  const laptopScreenTex = useMemo(
    () => createLaptopPosScreenTexture(shop.label, shop.accentColor),
    [shop.label, shop.accentColor]
  );

  useEffect(() => {
    return () => {
      laptopScreenTex.dispose();
    };
  }, [laptopScreenTex]);

  const woodColor = isUniqlo ? '#c89660' : '#d8b792';
  const bodyColor = isUniqlo ? '#17191f' : '#ffffff';

  return (
    <KnockableShopFixture
      id={`checkout-${shop.id}`}
      localPos={shop.counterPosition}
      rotationY={shop.counterRotationY}
      radius={1.08}
      bumpHeight={0.15}
    >
      {/* 1. Main Cashier Bar Cabinet Body */}
      <mesh position={[0, 0.50, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.22, 1.00, 0.80]} />
        <meshStandardMaterial color={bodyColor} roughness={0.34} />
      </mesh>

      {/* Architectural vertical warm-wood fluted bar slats along front facade */}
      {[-0.92, -0.72, -0.52, -0.32, 0.32, 0.52, 0.72, 0.92].map((sx) => (
        <mesh key={sx} position={[sx, 0.48, 0.408]} castShadow>
          <boxGeometry args={[0.045, 0.88, 0.022]} />
          <meshStandardMaterial color={woodColor} roughness={0.44} />
        </mesh>
      ))}

      {/* Chrome Bar Footrest Rail ('Thanh gác chân bàn Bar') along lower customer front */}
      <mesh position={[0, 0.15, 0.49]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.016, 0.016, 2.04, 12]} />
        <meshStandardMaterial color="#d4dae4" roughness={0.20} metalness={0.86} />
      </mesh>
      {[-0.86, 0, 0.86].map((bx) => (
        <mesh key={bx} position={[bx, 0.15, 0.44]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.10, 8]} />
          <meshStandardMaterial color="#c4cbd6" roughness={0.25} metalness={0.82} />
        </mesh>
      ))}

      {/* Center Brand Accent Plaque on Front Bar */}
      <mesh position={[0, 0.56, 0.415]}>
        <boxGeometry args={[0.56, 0.28, 0.022]} />
        <meshStandardMaterial color={shop.accentColor} roughness={0.34} />
      </mesh>
      <Text
        position={[0, 0.60, 0.432]}
        fontSize={0.088}
        fontWeight={700}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        {isUniqlo ? 'UNIQLO BAR' : shop.label}
      </Text>
      <Text
        position={[0, 0.49, 0.432]}
        fontSize={0.064}
        fontWeight={700}
        color="#fff6f8"
        anchorX="center"
        anchorY="middle"
      >
        QUẦY BAR THU NGÂN
      </Text>

      {/* 2. Main Cashier Worktop Slab (y = 1.02m) */}
      <mesh position={[0, 1.02, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.28, 0.045, 0.86]} />
        <meshStandardMaterial color={isUniqlo ? '#cfa170' : '#ece5dd'} roughness={0.34} />
      </mesh>

      {/* 3. Raised Cantilevered Boutique Bar Countertop ('Bàn Bar thu ngân' tier at y = 1.17m on bar side, leaving Laptop desk clear on Staff side!) */}
      <group position={[barSideLocalX * 0.40, 1.17, 0.25]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.38, 0.048, 0.36]} />
          <meshStandardMaterial color={woodColor} roughness={0.32} />
        </mesh>
        {/* Chrome bar riser pillars supporting the elevated bar top */}
        {[-0.54, 0, 0.54].map((px) => (
          <mesh key={px} position={[px, -0.075, -0.04]}>
            <cylinderGeometry args={[0.020, 0.020, 0.11, 12]} />
            <meshStandardMaterial color="#d8dee8" roughness={0.20} metalness={0.86} />
          </mesh>
        ))}
        {/* Cute mini decorative coffee/matcha cup & menu stand on the Bar Top */}
        <mesh position={[-0.36, 0.065, 0.02]} castShadow>
          <cylinderGeometry args={[0.034, 0.026, 0.085, 14]} />
          <meshStandardMaterial color="#ffffff" roughness={0.3} />
        </mesh>
        <mesh position={[-0.36, 0.109, 0.02]}>
          <cylinderGeometry args={[0.036, 0.035, 0.012, 14]} />
          <meshStandardMaterial color={shop.accentColor} roughness={0.4} />
        </mesh>
      </group>

      {/* 4. Two High Bar Stools tucked neatly in front of the Cashier Bar */}
      <CashierBarStool position={[barSideLocalX * 0.72, 0, 0.62]} accentColor={shop.accentColor} />
      <CashierBarStool position={[barSideLocalX * 0.16, 0, 0.62]} accentColor={shop.accentColor} />

      {/* 5. Open 3D Cashier Laptop + Wireless Card/QR Terminal right next to the standing Sales Staff NPC! */}
      <CashierLaptop3D
        position={[staffSideLocalX * 0.66, 1.044, 0.02]}
        rotationY={staffSideLocalX * 0.36}
        screenTex={laptopScreenTex}
        accentColor={shop.accentColor}
      />
      {/* Compact contactless card/QR reader pad beside the Laptop */}
      <mesh position={[staffSideLocalX * 0.34, 1.062, 0.14]} rotation={[0.22, 0, 0]} castShadow>
        <boxGeometry args={[0.095, 0.026, 0.135]} />
        <meshStandardMaterial color="#232730" roughness={0.35} metalness={0.25} />
      </mesh>

      {/* 6. Neatly Stacked Shopping Bags ready behind the raised bar */}
      {[
        { pos: [barSideLocalX * 0.32, 1.17, -0.18] as [number, number, number], rot: -0.16 },
        { pos: [barSideLocalX * 0.56, 1.17, -0.22] as [number, number, number], rot: 0.14 }
      ].map((b, bi) => (
        <group key={bi} position={b.pos} rotation={[0, b.rot, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.22, 0.25, 0.10]} />
            <meshStandardMaterial color={isUniqlo ? '#ffffff' : '#b81d6f'} roughness={0.45} />
          </mesh>
          {isUniqlo && (
            <mesh position={[0, 0.01, 0.052]}>
              <planeGeometry args={[0.085, 0.085]} />
              <meshBasicMaterial color="#ED1D24" />
            </mesh>
          )}
        </group>
      ))}
    </KnockableShopFixture>
  );
}

function createDarkRedwoodVerticalMap() {
  const tex = mallTexture(256, 512, (ctx) => {
    // Bright warm golden oak/teak vertical-fluted wood ("Gỗ ốp chân tường các cột cần sáng vàng hơn, đang tối đen quá")
    const base = ctx.createLinearGradient(0, 0, 256, 0);
    base.addColorStop(0, '#d89a38');
    base.addColorStop(0.5, '#f2c468');
    base.addColorStop(1, '#cf902f');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 512);

    // Repeating vertical fluted golden-wood slat ribs & warm amber grooves
    const slats = 16;
    const sw = 256 / slats;
    for (let s = 0; s < slats; s++) {
      const x = s * sw;
      const g = ctx.createLinearGradient(x, 0, x + sw, 0);
      g.addColorStop(0, '#9e6216');
      g.addColorStop(0.20, '#e3aa48');
      g.addColorStop(0.52, '#f9d382');
      g.addColorStop(0.84, '#d99c3b');
      g.addColorStop(1, '#965b12');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, sw, 512);
    }

    // Crisp vertical golden wood grain fibers
    for (let i = 0; i < 220; i++) {
      const x = (i * 47.3) % 256;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 244, 202, 0.34)' : 'rgba(128, 72, 14, 0.34)';
      ctx.lineWidth = 0.8 + (i % 3) * 0.4;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + Math.sin(i) * 5, 170, x - Math.sin(i) * 5, 340, x, 512);
      ctx.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function TitaniumWoodShopColumn({
  position,
  width = 0.56,
  depth = 0.72,
  height = 4.68,
  env,
  woodMap
}: {
  position: [number, number, number];
  width?: number;
  depth?: number;
  height?: number;
  env: THREE.Texture;
  woodMap: THREE.Texture;
}) {
  const woodBaseH = 1.16;
  const upperH = height - woodBaseH;
  const upperCenterY = woodBaseH + upperH * 0.5;

  const ribsZ = [-0.27, -0.18, -0.09, 0, 0.09, 0.18, 0.27].filter(
    (rz) => Math.abs(rz) < depth * 0.5 - 0.04
  );
  const ribsX = [-0.20, -0.10, 0, 0.10, 0.20].filter((rx) => Math.abs(rx) < width * 0.5 - 0.04);

  return (
    <group position={position}>
      {/* =====================================================================
          1. UPPER SHAFT: GLOSSY MIRROR-POLISHED TITANIUM CLADDING ("ốp bóng titan")
         ===================================================================== */}
      <mesh position={[0, upperCenterY, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, upperH, depth]} />
        <meshStandardMaterial
          color="#d4dae4"
          roughness={0.10}
          metalness={0.93}
          envMap={env}
          envMapIntensity={1.65}
        />
      </mesh>

      {/* Glossy titanium vertical flutes along East & West atrium-facing faces */}
      {[-1, 1].map((side) => (
        <group key={`ti-ew-${side}`} position={[side * (width / 2 + 0.011), upperCenterY, 0]}>
          {ribsZ.map((rz, idx) => (
            <mesh key={idx} position={[0, 0, rz]} castShadow>
              <boxGeometry args={[0.022, upperH - 0.24, 0.040]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#eef3fa' : '#bcc4d0'}
                roughness={0.08}
                metalness={0.96}
                envMap={env}
                envMapIntensity={1.75}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Glossy titanium vertical flutes along North & South shop-facing faces */}
      {[-1, 1].map((side) => (
        <group key={`ti-ns-${side}`} position={[0, upperCenterY, side * (depth / 2 + 0.011)]}>
          {ribsX.map((rx, idx) => (
            <mesh key={idx} position={[rx, 0, 0]}>
              <boxGeometry args={[0.038, upperH - 0.24, 0.022]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#eef3fa' : '#bcc4d0'}
                roughness={0.08}
                metalness={0.96}
                envMap={env}
                envMapIntensity={1.75}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Upper Glossy Titanium Crown Capital */}
      <mesh position={[0, height - 0.10, 0]}>
        <boxGeometry args={[width + 0.08, 0.20, depth + 0.08]} />
        <meshStandardMaterial
          color="#dce2ec"
          roughness={0.09}
          metalness={0.95}
          envMap={env}
          envMapIntensity={1.7}
        />
      </mesh>

      {/* =====================================================================
          2. LOWER COLUMN BASE: BRIGHT WARM GOLDEN VERTICAL-FLUTED WOOD
             ("Gỗ ốp chân tường các cột cần sáng vàng hơn, đang tối đen quá")
         ===================================================================== */}
      <mesh position={[0, woodBaseH * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.06, woodBaseH, depth + 0.06]} />
        <meshPhysicalMaterial
          map={woodMap}
          color="#ffffff"
          roughness={0.22}
          metalness={0.04}
          clearcoat={0.65}
          clearcoatRoughness={0.14}
          envMap={env}
          envMapIntensity={0.65}
        />
      </mesh>

      {/* 3D Vertical Fluted Bright Golden Wood Ribs on East & West Base Faces */}
      {[-1, 1].map((side) => (
        <group
          key={`wood-ew-${side}`}
          position={[side * ((width + 0.06) / 2 + 0.012), woodBaseH * 0.5 + 0.02, 0]}
        >
          {ribsZ.map((rz, idx) => (
            <mesh key={idx} position={[0, 0, rz]} castShadow>
              <boxGeometry args={[0.022, woodBaseH - 0.14, 0.038]} />
              <meshStandardMaterial
                map={woodMap}
                color={idx % 2 === 0 ? '#ffe6ad' : '#e0a546'}
                roughness={0.24}
                metalness={0.04}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* 3D Vertical Fluted Bright Golden Wood Ribs on North & South Base Faces */}
      {[-1, 1].map((side) => (
        <group
          key={`wood-ns-${side}`}
          position={[0, woodBaseH * 0.5 + 0.02, side * ((depth + 0.06) / 2 + 0.012)]}
        >
          {ribsX.map((rx, idx) => (
            <mesh key={idx} position={[rx, 0, 0]} castShadow>
              <boxGeometry args={[0.038, woodBaseH - 0.14, 0.022]} />
              <meshStandardMaterial
                map={woodMap}
                color={idx % 2 === 0 ? '#ffe6ad' : '#e0a546'}
                roughness={0.24}
                metalness={0.04}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Polished Titanium Transition Collar Molding between Wood Plinth & Titanium Shaft */}
      <mesh position={[0, woodBaseH + 0.018, 0]}>
        <boxGeometry args={[width + 0.095, 0.038, depth + 0.095]} />
        <meshStandardMaterial
          color="#e4eaf3"
          roughness={0.08}
          metalness={0.96}
          envMap={env}
          envMapIntensity={1.75}
        />
      </mesh>
      {/* Warm Golden-Bronze Kickplate */}
      <mesh position={[0, 0.035, 0]} receiveShadow>
        <boxGeometry args={[width + 0.095, 0.07, depth + 0.095]} />
        <meshStandardMaterial color="#9c6820" roughness={0.32} metalness={0.28} />
      </mesh>
    </group>
  );
}

const WALL_CLIP_BOXES = COLLISION_BOXES.filter(
  (box) =>
    box.id.startsWith('wall-') ||
    box.id.startsWith('pier-') ||
    box.id.startsWith('arcade-wall-')
);
const _clippedCamXZ: [number, number] = [0, 0];

function clipCameraAgainstWalls(px: number, pz: number, camX: number, camZ: number): [number, number] {
  let minT = 1.0;
  const dx = camX - px;
  const dz = camZ - pz;

  for (let b = 0; b < WALL_CLIP_BOXES.length; b++) {
    const box = WALL_CLIP_BOXES[b];
    // Expand box slightly by 0.22m camera near-plane margin
    const minX = box.minX - 0.22;
    const maxX = box.maxX + 0.22;
    const minZ = box.minZ - 0.22;
    const maxZ = box.maxZ + 0.22;

    // Zero-allocation Liang-Barsky 2D segment-AABB intersection t in [0, 1]
    let t0 = 0.0;
    let t1 = 1.0;
    let hit = true;

    for (let i = 0; i < 4; i++) {
      const pi = i === 0 ? -dx : i === 1 ? dx : i === 2 ? -dz : dz;
      const qi = i === 0 ? px - minX : i === 1 ? maxX - px : i === 2 ? pz - minZ : maxZ - pz;

      if (Math.abs(pi) < 1e-6) {
        if (qi < 0) {
          hit = false;
          break;
        }
      } else {
        const t = qi / pi;
        if (pi < 0) {
          if (t > t1) {
            hit = false;
            break;
          }
          if (t > t0) t0 = t;
        } else {
          if (t < t0) {
            hit = false;
            break;
          }
          if (t < t1) t1 = t;
        }
      }
    }

    if (hit && t0 > 0.05 && t0 < minT) {
      minT = t0;
    }
  }

  if (minT < 1.0) {
    const safeT = Math.max(0.35, minT - 0.04);
    _clippedCamXZ[0] = px + dx * safeT;
    _clippedCamXZ[1] = pz + dz * safeT;
    return _clippedCamXZ;
  }
  _clippedCamXZ[0] = camX;
  _clippedCamXZ[1] = camZ;
  return _clippedCamXZ;
}

function MallCameraRig({ dirLightRef }: { dirLightRef: React.RefObject<THREE.DirectionalLight | null> }) {
  const { camera } = useThree();
  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredLookAt = useMemo(() => new THREE.Vector3(), []);
  const currentLookAt = useMemo(() => new THREE.Vector3(0, 1.2, 0), []);
  const smoothStateRef = useRef({
    initialized: false,
    zoom: 1,
    yaw: 0,
    pitch: 0.22,
    charYaw: 0,
    charPitch: 0.08,
    mirrorYaw: 0,
    mirrorPitch: 0
  });
  const lastLightKeyRef = useRef<string>('');

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const state = useGameStore.getState();
    const sm = smoothStateRef.current;

    if (!sm.initialized) {
      sm.initialized = true;
      sm.zoom = state.cameraZoom;
      sm.yaw = state.cameraYaw;
      sm.pitch = state.cameraPitch;
      sm.charYaw = state.characterViewYaw;
      sm.charPitch = state.characterViewPitch;
      sm.mirrorYaw = state.mirrorViewYaw;
      sm.mirrorPitch = state.mirrorViewPitch;
    } else {
      // Frame-rate independent exponential damping eliminates wheel-zoom & drag stutter
      sm.zoom = THREE.MathUtils.damp(sm.zoom, state.cameraZoom, 14, dt);
      sm.yaw = THREE.MathUtils.damp(sm.yaw, state.cameraYaw, 15, dt);
      sm.pitch = THREE.MathUtils.damp(sm.pitch, state.cameraPitch, 15, dt);
      sm.charYaw = THREE.MathUtils.damp(sm.charYaw, state.characterViewYaw, 15, dt);
      sm.charPitch = THREE.MathUtils.damp(sm.charPitch, state.characterViewPitch, 15, dt);
      sm.mirrorYaw = THREE.MathUtils.damp(sm.mirrorYaw, state.mirrorViewYaw, 15, dt);
      sm.mirrorPitch = THREE.MathUtils.damp(sm.mirrorPitch, state.mirrorViewPitch, 15, dt);
    }

    const zoom = sm.zoom;
    const closeT = Math.max(0, Math.min(1, (1.0 - zoom) / 0.58));

    // Read 60/120 Hz live player coordinates directly (eliminates 12 Hz store-sync micro-stutter!)
    const px = livePlayerTransform.x;
    const py = livePlayerTransform.y;
    const pz = livePlayerTransform.z;

    let lightKey = 'default';

    if (state.isCharacterView) {
      // Direct high-clarity 360° Character Showcase View with smooth zoom in/out!
      const dist = 2.35 * zoom;
      const horiz = Math.cos(sm.charPitch) * dist;
      const vert = Math.sin(sm.charPitch) * dist + (0.88 + closeT * 0.24);

      const camX = Math.max(-33.4, Math.min(33.4, px + Math.sin(sm.charYaw) * horiz));
      const camZ = Math.max(-19.9, Math.min(48.3, pz + Math.cos(sm.charYaw) * horiz));

      desiredPos.set(camX, py + vert, camZ);
      desiredLookAt.set(px, py + 0.84 + closeT * 0.28, pz);
    } else if (state.isMirrorMode && state.mirrorShopId) {
      const shop = getShopConfig(state.mirrorShopId);
      const [sx, , sz] = shop.mirrorStandPosition;
      const [mx, , mz] = shop.mirrorPosition;

      // Direction from mirror toward stand position
      const dirZ = sz - mz >= 0 ? 1 : -1;
      // Cap zoom strictly in Mirror Mode so camera NEVER backs behind the mirror glass or rear wall!
      const mirrorZoom = Math.max(0.50, Math.min(1.06, zoom));
      const clampInFrontOfMirrorZ = (zVal: number) =>
        dirZ > 0
          ? Math.max(mz + 0.32, Math.min(48.3, zVal))
          : Math.min(mz - 0.32, Math.max(-20.0, zVal));

      if (state.isClearMirrorView) {
        // Direct crystal-clear mirror view ("Xem nét như thật"):
        // Horizontal azimuth stays locked straight-on (background never rotates!),
        // Up/Down arrows smoothly elevate the camera higher looking down or lower looking up,
        // and Left/Right arrows rotate ONLY the character in 90° quarter-turns.
        const standZ = sz + dirZ * 0.42;
        const baseAzimuth = shop.mirrorStandFacingY;
        const dist = 2.05 * mirrorZoom;

        // Eye-level baseline at mirrorPitch=0, smoothly tilting higher (+pitch) or lower (-pitch)
        const targetY = 0.98 + closeT * 0.47;
        const baseCamOffsetY = 1.38 + closeT * 0.08 - targetY;
        const basePitch = Math.atan2(baseCamOffsetY, dist);
        const effPitch = Math.max(-0.34, Math.min(0.62, basePitch + sm.mirrorPitch));
        const horizDist = Math.cos(effPitch) * dist;
        const camY = Math.max(0.42, Math.min(2.65, targetY + Math.sin(effPitch) * dist));
        const camX = Math.max(-33.4, Math.min(33.4, sx + Math.sin(baseAzimuth) * horizDist));
        const camZ = clampInFrontOfMirrorZ(standZ + Math.cos(baseAzimuth) * horizDist);

        desiredPos.set(camX, camY, camZ);
        desiredLookAt.set(sx, targetY, standZ);
        lightKey = `clear:${shop.id}`;

        // Elevated front-overhead studio light casts a grounded shadow directly beneath her shoes while softly lighting her face
        if (dirLightRef.current && lastLightKeyRef.current !== lightKey) {
          dirLightRef.current.position.set(
            sx + Math.sin(baseAzimuth) * 1.45,
            4.5,
            standZ + Math.cos(baseAzimuth) * 1.65
          );
          dirLightRef.current.target.position.set(sx, 0.85, standZ);
          dirLightRef.current.target.updateMatrixWorld();
          dirLightRef.current.intensity = 1.02;
          lastLightKeyRef.current = lightKey;
        }
      } else {
        // Over-the-shoulder reflective mirror view with safe in-shop zoom clamping
        const ox = (shop.side === 'west' ? 1.05 : -1.05) * mirrorZoom;
        const oz = dirZ * 1.32 * mirrorZoom;
        desiredPos.set(
          Math.max(-33.4, Math.min(33.4, sx + ox)),
          1.44,
          clampInFrontOfMirrorZ(sz + oz)
        );
        desiredLookAt.set(mx, 1.18 + closeT * 0.16, mz);
      }
    } else if (state.carBoardingState === 'seated') {
      // Third-person Hyundai Tucson driving camera with full 360° orbit/zoom (even close-up into cabin!) & impact micro-shake
      const cx = liveCarState.x;
      const cy = liveCarState.y + liveCarState.chassisLift;
      const cz = liveCarState.z;

      // Gently nudge camera yaw behind the Tucson while actively driving forward/reverse (still lets user drag freely!)
      if (Math.abs(liveCarState.speed) > 0.35 && !liveCarState.isCameraDragging) {
        const behindYaw = liveCarState.yaw + Math.PI;
        let diff = behindYaw - state.cameraYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 0.01) {
          useGameStore.setState({ cameraYaw: state.cameraYaw + diff * Math.min(1, dt * 1.85) });
        }
      }

      const dist = 5.15 * zoom;
      const effPitch = Math.max(0.06, Math.min(0.68, sm.pitch));
      const horiz = Math.cos(effPitch) * dist;
      const vert = Math.sin(effPitch) * dist + 1.25 + closeT * 0.16;

      const rawCamX = Math.max(-33.4, Math.min(33.4, cx + Math.sin(sm.yaw) * horiz));
      const rawCamZ = Math.max(-19.9, Math.min(48.3, cz + Math.cos(sm.yaw) * horiz));
      const [camX, camZ] = clipCameraAgainstWalls(cx, cz, rawCamX, rawCamZ);

      const shake = liveCarState.impactShake > 0 ? Math.sin(performance.now() * 0.09) * liveCarState.impactShake * 0.35 : 0;
      desiredPos.set(camX + shake, cy + vert + Math.abs(shake) * 0.4, camZ + shake);
      desiredLookAt.set(cx, cy + 0.96 + closeT * 0.14, cz);
    } else {
      const isSeatedChair = Boolean(state.seatedMassageChairId);
      const dist = (isSeatedChair ? 2.75 : 3.9) * zoom;
      const horiz = Math.cos(sm.pitch) * dist;
      const vert = Math.sin(sm.pitch) * dist + (isSeatedChair ? 0.78 + closeT * 0.14 : 0.98 + closeT * 0.24);

      const rawCamX = Math.max(-33.4, Math.min(33.4, px + Math.sin(sm.yaw) * horiz));
      const rawCamZ = Math.max(-19.9, Math.min(48.3, pz + Math.cos(sm.yaw) * horiz));
      const [camX, camZ] = clipCameraAgainstWalls(px, pz, rawCamX, rawCamZ);

      desiredPos.set(camX, py + vert, camZ);
      const atriumHeadroom = !isSeatedChair && Math.abs(px) < 20.1 ? (1 - closeT) * 0.47 : 0;
      desiredLookAt.set(
        px,
        py + (isSeatedChair ? 0.74 + closeT * 0.14 : 0.98 + closeT * 0.28 + atriumHeadroom),
        pz
      );
    }

    if (lightKey === 'default' && dirLightRef.current && lastLightKeyRef.current !== 'default') {
      dirLightRef.current.position.set(6, 13, 8);
      dirLightRef.current.target.position.set(0, 0, 0);
      dirLightRef.current.target.updateMatrixWorld();
      dirLightRef.current.intensity = 0.95;
      lastLightKeyRef.current = 'default';
    }

    // Frame-rate independent exponential smoothing for silky camera tracking & zoom
    const posLambda = state.isCharacterView ? 14 : 11;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.x, posLambda, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.y, posLambda, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.z, posLambda, dt);
    currentLookAt.x = THREE.MathUtils.damp(currentLookAt.x, desiredLookAt.x, posLambda, dt);
    currentLookAt.y = THREE.MathUtils.damp(currentLookAt.y, desiredLookAt.y, posLambda, dt);
    currentLookAt.z = THREE.MathUtils.damp(currentLookAt.z, desiredLookAt.z, posLambda, dt);
    camera.lookAt(currentLookAt);
  });

  return null;
}

export function AeonMallWorld() {
  const { gl, scene } = useThree();
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const catalog = useGameStore((s) => s.catalog);
  const selectedItemId = useGameStore((s) => s.selectedItemId);
  const selectItem = useGameStore((s) => s.selectItem);
  const setCurrentShopId = useGameStore((s) => s.setCurrentShopId);
  const setShopDrawerOpen = useGameStore((s) => s.setShopDrawerOpen);

  const floorMaps = useMemo(createAtriumFloorMaps, []);
  const pmremEnv = useMemo(() => {
    const rawEnv = createRetailEnvironment();
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const envRT = pmremGenerator.fromEquirectangular(rawEnv);
    rawEnv.dispose();
    pmremGenerator.dispose();
    return envRT;
  }, [gl]);
  const retailEnvironment = pmremEnv.texture;
  const columnWoodMap = useMemo(createDarkRedwoodVerticalMap, []);

  useEffect(() => {
    const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    floorMaps.color.anisotropy = maxAniso;
    floorMaps.surface.anisotropy = maxAniso;
    columnWoodMap.anisotropy = maxAniso;

    const prevEnv = scene.environment;
    scene.environment = pmremEnv.texture;
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.48;
    }

    return () => {
      if (scene.environment === pmremEnv.texture) {
        scene.environment = prevEnv;
      }
      floorMaps.color.dispose();
      floorMaps.surface.dispose();
      pmremEnv.dispose();
      columnWoodMap.dispose();
    };
  }, [floorMaps, pmremEnv, columnWoodMap, gl, scene]);

  const handleSelectProduct = (item: CatalogItem) => {
    if (useGameStore.getState().carBoardingState !== 'outside') return;
    setCurrentShopId(item.shopId);
    selectItem(item.id);
    setShopDrawerOpen(true);
  };

  const handleActivateMirror = (shopId: ShopZoneConfig['id']) => {
    if (useGameStore.getState().carBoardingState !== 'outside') return;
    const shop = SHOPS_LAYOUT.find((s) => s.id === shopId);
    const [px, , pz] = useGameStore.getState().playerPosition;
    const isNearMirror = shop
      ? Math.hypot(px - shop.mirrorPosition[0], pz - shop.mirrorPosition[2]) <= 2.65 ||
        Math.hypot(px - shop.mirrorStandPosition[0], pz - shop.mirrorStandPosition[2]) <= 1.75
      : false;
    useGameStore
      .getState()
      .setToast(
        isNearMirror
          ? 'Hãy bấm nút "Soi gương" ở góc dưới để vào chế độ soi gương.'
          : 'Hãy đi lại gần gương và bấm nút "Soi gương" để ngắm dáng.'
      );
  };

  return (
    <group name="aeonMallWorld">
      {/* Gentle distant atmospheric depth fog scaled for the grand expanded atrium & always-loaded shops */}
      <fog attach="fog" args={['#ddd6ce', 85, 195]} />

      {/* Mobile-optimized lighting budget: 1 hemisphereLight + 1 directionalLight */}
      <hemisphereLight args={['#fff7ee', '#c2b8ae', 1.08]} />
      <directionalLight
        ref={dirLightRef}
        position={[6, 13, 8]}
        intensity={0.95}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-near={1}
        shadow-camera-far={72}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />

      {/* Camera Controller */}
      <MallCameraRig dirLightRef={dirLightRef} />

      {/* Main Bright Tiled Mall Floor (2x Wider Grand Central Atrium + Expanded Shop Wings) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[70, 42]} />
        <meshStandardMaterial
          map={floorMaps.color}
          roughnessMap={floorMaps.surface}
          bumpMap={floorMaps.surface}
          bumpScale={0.009}
          roughness={0.86}
          metalness={0.16}
          envMap={retailEnvironment}
          envMapIntensity={0.8}
        />
      </mesh>

      <AtriumArchitecture env={retailEnvironment} isActiveZone={true} />

      {/* Outer Perimeter Walls (Grand 40.8m Atrium + 13.5m Deep Flanking Shops: Z = ±20.4, X = ±34.05) */}
      <mesh position={[-19.4, 5.45, -20.4]} receiveShadow>
        <boxGeometry args={[29.5, 10.9, 0.34]} />
        <meshStandardMaterial color="#f5f1f6" roughness={0.62} />
      </mesh>
      <mesh position={[19.4, 5.45, -20.4]} receiveShadow>
        <boxGeometry args={[29.5, 10.9, 0.34]} />
        <meshStandardMaterial color="#f5f1f6" roughness={0.62} />
      </mesh>
      {/* Solid Enclosed Indoor North Wall spanning directly above the Glass Doors & AEON MALL Signboard right up to the ceiling (Y = 3.76 .. 10.90 m) */}
      <mesh position={[0, 7.33, -20.4]} receiveShadow>
        <boxGeometry args={[9.35, 7.14, 0.34]} />
        <meshStandardMaterial color="#f4efe8" roughness={0.64} />
      </mesh>

      {/* Architectural Indoor Mall Wall Detailing on Enclosed North Upper Wall (Floors 2 & 3 above AEON MALL sign) */}
      <group name="enclosedNorthUpperInteriorFacade" position={[0, 0, -20.2]}>
        {/* Vertical Architectural Cream Pilasters framing Floors 2 & 3 */}
        {([-4.75, -1.85, 1.85, 4.75] as const).map((px) => (
          <mesh key={`npil-${px}`} position={[px, 8.0, 0.04]} receiveShadow>
            <boxGeometry args={[0.32, 5.45, 0.14]} />
            <meshStandardMaterial color="#e8dfd4" roughness={0.52} />
          </mesh>
        ))}
        {/* Warm Fluted Oak Acoustic Feature Bays on Floor 2 (Y = 5.45..7.45) & Floor 3 (Y = 7.95..10.35) */}
        {([6.45, 9.15] as const).map((fy, fi) => (
          <group key={`nfloor-bay-${fi}`} position={[0, fy, 0.02]}>
            {/* Recessed Warm Oak Center Architectural Panel */}
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[3.25, 1.75, 0.06]} />
              <meshStandardMaterial color="#b98756" roughness={0.56} />
            </mesh>
            {/* Subtle Brushed Champagne Frame + Warm Indirect Cove Glow */}
            <mesh position={[0, 0.90, 0.04]}>
              <boxGeometry args={[3.35, 0.06, 0.08]} />
              <meshStandardMaterial color="#d2c7b8" roughness={0.35} metalness={0.45} />
            </mesh>
            <mesh position={[0, -0.90, 0.04]}>
              <boxGeometry args={[3.35, 0.06, 0.08]} />
              <meshStandardMaterial color="#d2c7b8" roughness={0.35} metalness={0.45} />
            </mesh>
            {/* Flanking Soft-Lit Indoor Mall Directory Wall Lightboxes */}
            {([-3.30, 3.30] as const).map((lx) => (
              <group key={`nbox-${fi}-${lx}`} position={[lx, 0, 0.02]}>
                <mesh>
                  <boxGeometry args={[2.15, 1.38, 0.06]} />
                  <meshStandardMaterial color="#d6dce4" roughness={0.28} metalness={0.62} />
                </mesh>
                <mesh position={[0, 0, 0.036]}>
                  <planeGeometry args={[1.98, 1.22]} />
                  <meshStandardMaterial
                    color={fi === 0 ? '#fdf6ec' : '#f3f7fc'}
                    emissive={fi === 0 ? '#fff2dc' : '#eef5ff'}
                    emissiveIntensity={0.42}
                    roughness={0.3}
                  />
                </mesh>
              </group>
            ))}
          </group>
        ))}
        {/* Upper Crown Molding Cornice sealing cleanly into the Indoor Mall Ceiling */}
        <mesh position={[0, 10.56, 0.06]}>
          <boxGeometry args={[41.2, 0.24, 0.22]} />
          <meshStandardMaterial color="#e6dfd4" roughness={0.55} />
        </mesh>
      </group>

      {/* Luxury Transparent Thick-Glass Double Entrance Doors (shifted North to Z = -20.4) */}
      <group position={[0, 0, -ATRIUM_SHIFT_Z]}>
        <LuxuryGlassMainEntranceAndExterior env={retailEnvironment} />
      </group>

      {/* South Partition Wings flanking the Grand WinMart Supermarket Portal (Z = +20.4) */}
      <mesh position={[-19.5, 5.45, 20.4]} receiveShadow>
        <boxGeometry args={[29.4, 10.9, 0.34]} />
        <meshStandardMaterial color="#f5f1f6" roughness={0.62} />
      </mesh>
      <mesh position={[19.5, 5.45, 20.4]} receiveShadow>
        <boxGeometry args={[29.4, 10.9, 0.34]} />
        <meshStandardMaterial color="#f5f1f6" roughness={0.62} />
      </mesh>
      <mesh position={[0, 7.67, 20.4]} receiveShadow>
        <boxGeometry args={[9.65, 6.46, 0.34]} />
        <meshStandardMaterial color="#f5f1f6" roughness={0.62} />
      </mesh>

      {/* Full WinMart Supermarket Wing (always loaded in full detail — no proximity lazy-loading!) */}
      <group position={[0, 0, ATRIUM_SHIFT_Z]}>
        <WinMartSupermarketExpansion env={retailEnvironment} />
      </group>

      {/* Outer West Wall (X = -34.05) & East Wall (X = +34.05) */}
      <mesh position={[-34.05, 5.45, 0]} receiveShadow>
        <boxGeometry args={[0.34, 10.9, 41.2]} />
        <meshStandardMaterial color="#f5f1f7" roughness={0.62} />
      </mesh>
      <mesh position={[34.05, 5.45, 0]} receiveShadow>
        <boxGeometry args={[0.34, 10.9, 41.2]} />
        <meshStandardMaterial color="#f5f1f7" roughness={0.62} />
      </mesh>

      {/* Grand Entrance AEON Signboard matching attached official AEON logo & exact main entrance portal width (9.24m) */}
      <AeonMallChasingLedSign
        position={[0, 4.34, -20.14]}
        width={9.24}
        height={1.22}
        depth={0.18}
        fontSize={0.58}
      />

      {/* Sleek Dividing Partition Walls between North & South Shops (terminated by the 1.0m central titanium-wood column pier) */}
      <mesh position={[-27.45, 2.34, 0]} castShadow receiveShadow>
        <boxGeometry args={[13.2, 4.68, 0.92]} />
        <meshStandardMaterial color="#f2eef5" roughness={0.6} />
      </mesh>
      <mesh position={[27.45, 2.34, 0]} castShadow receiveShadow>
        <boxGeometry args={[13.2, 4.68, 0.92]} />
        <meshStandardMaterial color="#f2eef5" roughness={0.6} />
      </mesh>

      {/* Exterior Shop Wall Columns at X = ±20.4: ONLY a 1.0m wide column pier separates the two 19.7m wide shop entrances! */}
      {[-20.4, 20.4].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          {/* Exact 1.0m Wide Central Divider Column Pier between adjacent North & South shops */}
          <TitaniumWoodShopColumn
            position={[0, 0, 0]}
            width={0.72}
            depth={1.00}
            height={4.68}
            env={retailEnvironment}
            woodMap={columnWoodMap}
          />

          {/* Outer Atrium Corner Columns flush with North & South mall walls (Z = ±20.22) */}
          <TitaniumWoodShopColumn
            position={[0, 0, -20.22]}
            width={0.44}
            depth={0.44}
            height={4.68}
            env={retailEnvironment}
            woodMap={columnWoodMap}
          />
          <TitaniumWoodShopColumn
            position={[0, 0, 20.22]}
            width={0.44}
            depth={0.44}
            height={4.68}
            env={retailEnvironment}
            woodMap={columnWoodMap}
          />

          {/* Continuous Glossy Titanium Overhead Fascia Headers spanning the full 19.7m wide open shop entrances */}
          <mesh position={[0, 4.24, -10.35]}>
            <boxGeometry args={[0.44, 0.92, 19.66]} />
            <meshStandardMaterial
              color="#cdd4df"
              roughness={0.14}
              metalness={0.90}
              envMap={retailEnvironment}
              envMapIntensity={1.45}
            />
          </mesh>
          <mesh position={[0, 4.24, 10.35]}>
            <boxGeometry args={[0.44, 0.92, 19.66]} />
            <meshStandardMaterial
              color="#cdd4df"
              roughness={0.14}
              metalness={0.90}
              envMap={retailEnvironment}
              envMapIntensity={1.45}
            />
          </mesh>
          {/* Crisp polished titanium lower trim lip along the full 40.8m atrium header */}
          <mesh position={[0, 3.77, 0]}>
            <boxGeometry args={[0.48, 0.045, 40.4]} />
            <meshStandardMaterial
              color="#e3e8f0"
              roughness={0.10}
              metalness={0.94}
              envMap={retailEnvironment}
              envMapIntensity={1.6}
            />
          </mesh>
        </group>
      ))}

      {/* Render ALL 4 Distinct Shops Immediately in Full Detail (no proximity lazy-loading!) */}
      {SHOPS_LAYOUT.map((shop) => {
        const shopItems = (catalog?.items ?? []).filter((item) => item.shopId === shop.id);
        const centerX = (shop.bounds.minX + shop.bounds.maxX) / 2;
        const centerZ = (shop.bounds.minZ + shop.bounds.maxZ) / 2;
        const width = shop.bounds.maxX - shop.bounds.minX;
        const depth = shop.bounds.maxZ - shop.bounds.minZ;
        const signSpanZ = shop.bounds.minZ < 0 ? -10.35 : 10.35;
        const shopShiftX = shop.side === 'west' ? -ATRIUM_SHIFT_X : ATRIUM_SHIFT_X;

        const isUniqlo = shop.id === 'clothing';
        const isHighlands = shop.id === 'accessories';
        const isVascara = shop.id === 'shoes';
        const isJewelryWatch = shop.id === 'sports';

        if (isHighlands) {
          return (
            <group key={shop.id} name="shop-highlands-coffee" position={[shopShiftX, 0, 0]}>
              <HighlandsCafeInterior shop={shop} env={retailEnvironment} />
            </group>
          );
        }

        if (isVascara) {
          return (
            <group key={shop.id} name="shop-vascara">
              <group position={[shopShiftX, 0, 0]}>
                <VascaraBoutiqueInterior
                  shop={shop}
                  env={retailEnvironment}
                  shopItems={shopItems}
                  selectedItemId={selectedItemId}
                  onSelectProduct={handleSelectProduct}
                />
              </group>
              <FullLengthMirror
                shop={shop}
                env={retailEnvironment}
                onActivateMirror={handleActivateMirror}
              />
            </group>
          );
        }

        if (isJewelryWatch) {
          return (
            <group key={shop.id} name="shop-jewelry-watch">
              <group position={[shopShiftX, 0, 0]}>
                <LuxuryJewelryWatchInterior
                  shop={shop}
                  env={retailEnvironment}
                  shopItems={shopItems}
                  selectedItemId={selectedItemId}
                  onSelectProduct={handleSelectProduct}
                />
              </group>
              <FullLengthMirror
                shop={shop}
                env={retailEnvironment}
                onActivateMirror={handleActivateMirror}
              />
            </group>
          );
        }

        return (
          <group key={shop.id} name={`shop-${shop.id}`}>
            {/* Bespoke Flagship UNIQLO Store Architecture & Fixtures vs Standard Boutique Floor/Sign */}
            {isUniqlo ? (
              <group position={[shopShiftX, 0, 0]}>
                <Suspense fallback={null}>
                  <UniqloStoreInterior shop={shop} env={retailEnvironment} />
                </Suspense>
              </group>
            ) : (
              <>
                {/* Shop Floor Tint Overlay */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, 0.006, centerZ]} receiveShadow>
                  <planeGeometry args={[width, depth]} />
                  <meshStandardMaterial color={shop.floorColor} roughness={0.3} metalness={0.05} />
                </mesh>

                {/* Wide Open Walkway Guide Threshold */}
                <mesh
                  rotation={[-Math.PI / 2, 0, 0]}
                  position={[shop.side === 'west' ? -10.05 : 10.05, 0.008, centerZ]}
                >
                  <planeGeometry args={[0.55, 8.6]} />
                  <meshStandardMaterial color={shop.accentColor} roughness={0.5} opacity={0.32} transparent />
                </mesh>

                {/* Full-Length Horizontal Overhead Shop Signboard spanning the entire length of the Shop (~9.30m) */}
                <group
                  position={[shop.side === 'west' ? -10.32 : 10.32, 4.22, signSpanZ]}
                  rotation={[0, shop.signRotationY, 0]}
                >
                  <group position={[0, 0, 0.19]}>
                    {/* Polished Titanium Outer Trim Frame */}
                    <mesh>
                      <boxGeometry args={[9.32, 0.90, 0.10]} />
                      <meshStandardMaterial
                        color="#dce2ec"
                        roughness={0.14}
                        metalness={0.92}
                        envMap={retailEnvironment}
                        envMapIntensity={1.5}
                      />
                    </mesh>
                    {/* Full-Shop-Length Branded Signboard Face */}
                    <mesh position={[0, 0, 0.025]}>
                      <boxGeometry args={[9.18, 0.78, 0.10]} />
                      <meshStandardMaterial color={shop.accentColor} roughness={0.32} />
                    </mesh>
                    <Text
                      position={[0, 0.11, 0.09]}
                      fontSize={0.36}
                      fontWeight={700}
                      color="#ffffff"
                      anchorX="center"
                      anchorY="middle"
                    >
                      {shop.label}
                    </Text>
                    <Text
                      position={[0, -0.21, 0.09]}
                      fontSize={0.135}
                      fontWeight={600}
                      color="#f7f2f5"
                      anchorX="center"
                      anchorY="middle"
                    >
                      {`AEON MALL · ${shop.subtitle} · COLLECTION`}
                    </Text>
                  </group>
                </group>
              </>
            )}

            {/* Shop Wall Merchandising Backdrop (Lookbook Sign + Garment Rail / Floating Shoe Ledges) */}
            <ShopWallDecor shop={shop} />

            {/* Bespoke 3D Product Display Pedestals */}
            {shopItems.map((item, idx) => {
              const pos = shop.shelfPositions[idx];
              if (!pos) return null;
              return (
                <DetailedDisplayProduct
                  key={item.id}
                  item={item}
                  shop={shop}
                  position={pos}
                  rotationY={getDisplayRotationForShelf(shop, pos, idx)}
                  isSelected={selectedItemId === item.id}
                  onSelect={handleSelectProduct}
                />
              );
            })}

            {/* Full-Length Mirror & Stand Zone */}
            <FullLengthMirror
              shop={shop}
              env={retailEnvironment}
              onActivateMirror={handleActivateMirror}
            />

            {/* Checkout Counter */}
            <CheckoutCounter shop={shop} />
          </group>
        );
      })}
    </group>
  );
}
