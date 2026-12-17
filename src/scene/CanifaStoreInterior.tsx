import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { mallTexture } from './AtriumArchitecture';
import {
  getLightSoftPatternWallTexture,
  getSharedPhotoTexture,
  PHOTO_ASSETS
} from './mallTextures';
import { createRetailTileMaps } from './ShopLightingAndMaterials';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { LIVE_NPC_COLLIDERS } from './mallLayout';
import { ShopSignboardBackPanel } from './ShopSignboardBackPanel';
import { getSharedPaddedDiskGeo } from './roundedCushionGeo';

/**
 * Authentic CANIFA Red Lightbox / Fascia Texture (Images 3, 6, 8, 10):
 * Signature vibrant CANIFA Red (#DA1E28) with crisp condensed uppercase "CANIFA®"
 * wordmark in luminous white.
 */
function createCanifaFasciaTexture(
  variant: 'box' | 'wide' | 'hello' | 'sale50' | 'buy3pay2'
): THREE.CanvasTexture {
  if (variant === 'sale50') {
    return mallTexture(512, 256, (ctx) => {
      ctx.fillStyle = '#1f232c';
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, 492, 236);
      ctx.fillStyle = '#e5e7eb';
      ctx.font = '700 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('— UP TO —', 256, 54);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 108px Georgia, serif';
      ctx.fillText('50%', 256, 152);
      ctx.fillStyle = '#fca5a5';
      ctx.font = '800 24px sans-serif';
      ctx.fillText('TOÀN BỘ SẢN PHẨM CANIFA', 256, 206);
      ctx.fillStyle = '#d1d5db';
      ctx.font = '600 15px sans-serif';
      ctx.fillText('Áp dụng cho BST Gia Đình & Hè Thu', 256, 234);
    });
  }

  if (variant === 'buy3pay2') {
    return mallTexture(512, 256, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#da1e28';
      ctx.fillRect(0, 0, 224, 256);
      // Bold orange/red price bubble matching Image 3
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(112, 128, 86, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 62px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('79K', 112, 146);
      ctx.font = '700 18px sans-serif';
      ctx.fillText('CHỈ TỪ', 112, 86);

      ctx.fillStyle = '#da1e28';
      ctx.font = '900 44px sans-serif';
      ctx.fillText('MUA 3', 368, 104);
      ctx.fillText('TÍNH TIỀN 2', 368, 162);
      ctx.fillStyle = '#374151';
      ctx.font = '700 19px sans-serif';
      ctx.fillText('ÁO PHÔNG · POLO · HOMEWEAR', 368, 212);
    });
  }

  if (variant === 'hello') {
    return mallTexture(512, 180, (ctx) => {
      ctx.fillStyle = '#da1e28';
      ctx.fillRect(0, 0, 512, 180);
      ctx.fillStyle = '#fde68a';
      ctx.font = '900 46px "Arial Narrow", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CANIFA XIN CHÀO', 256, 86);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px sans-serif';
      ctx.fillText('THỜI TRANG CHO CẢ GIA ĐÌNH · Ô 10', 256, 138);
    });
  }

  const width = variant === 'wide' ? 1024 : 512;
  const height = variant === 'wide' ? 192 : 192;
  return mallTexture(width, height, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#e3202a');
    grad.addColorStop(0.5, '#d61c26');
    grad.addColorStop(1, '#c4161f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle crisp top highlight line
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, 0, width, 5);

    // Tall condensed CANIFA wordmark matching Images 3, 6 & 10
    ctx.save();
    ctx.translate(width / 2, height / 2 + 4);
    ctx.scale(0.84, 1.12);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 108px "Trebuchet MS", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('C A N I F A', 0, 0);
    ctx.restore();

    // Small registered ® mark
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('®', width / 2 + 216, height / 2 - 36);
  });
}

function createCanifaStandeeTexture(kind: 'aogio' | 'weekend' | 'chalkboard'): THREE.CanvasTexture {
  return mallTexture(256, 512, (ctx) => {
    if (kind === 'chalkboard') {
      ctx.fillStyle = '#25272d';
      ctx.fillRect(0, 0, 256, 512);
      ctx.strokeStyle = '#d4a36a';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, 242, 498);
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 32px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('GIÁ TỐT', 128, 92);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px sans-serif';
      ctx.fillText('GIÁ TRỊ', 128, 134);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(42, 162);
      ctx.lineTo(214, 162);
      ctx.stroke();
      ctx.fillStyle = '#fca5a5';
      ctx.font = '800 30px sans-serif';
      ctx.fillText('POLO CORE+', 128, 224);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 42px sans-serif';
      ctx.fillText('259K', 128, 276);
      ctx.fillStyle = '#93c5fd';
      ctx.font = '800 26px sans-serif';
      ctx.fillText('T-SHIRT BASIC', 128, 344);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 40px sans-serif';
      ctx.fillText('134K', 128, 394);
      ctx.fillStyle = '#fde68a';
      ctx.font = '700 18px sans-serif';
      ctx.fillText('CANIFA · Ô 10', 128, 456);
      return;
    }

    if (kind === 'weekend') {
      ctx.fillStyle = '#fff9f5';
      ctx.fillRect(0, 0, 256, 512);
      ctx.fillStyle = '#da1e28';
      ctx.fillRect(0, 0, 256, 54);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CANIFA', 128, 36);
      ctx.fillStyle = '#1f2937';
      ctx.font = 'italic 700 28px Georgia, serif';
      ctx.fillText('Happy Weekend', 128, 118);
      ctx.fillStyle = '#da1e28';
      ctx.font = '900 66px sans-serif';
      ctx.fillText('-30%', 128, 212);
      ctx.fillStyle = '#374151';
      ctx.font = '700 17px sans-serif';
      ctx.fillText('KHI MUA TỪ 3 SP NGUYÊN GIÁ', 128, 246);
      ctx.fillStyle = '#ef4444';
      ctx.font = '900 58px sans-serif';
      ctx.fillText('-20%', 128, 340);
      ctx.fillStyle = '#374151';
      ctx.font = '700 17px sans-serif';
      ctx.fillText('KHI MUA 2 SP NGUYÊN GIÁ', 128, 374);
      // Colorful geometric accents at bottom (Image 6)
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(46, 468, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(212, 464, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(130, 492, 30, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // 'aogio' — Image 5 Vertical Standee: "GIÁ TỐT GIÁ TRỊ · ÁO GIÓ 3 GIÂY 4 CẢN"
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = '#ea4335';
    ctx.fillRect(42, 24, 96, 98);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GIÁ TỐT', 90, 62);
    ctx.fillText('GIÁ TRỊ', 90, 96);

    ctx.fillStyle = '#1f2937';
    ctx.font = '900 32px sans-serif';
    ctx.fillText('ÁO GIÓ & UPF', 128, 174);
    ctx.fillStyle = '#da1e28';
    ctx.font = '900 26px sans-serif';
    ctx.fillText('3 GIÂY · 4 CẢN', 128, 214);

    ctx.fillStyle = '#4b5563';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('✓ Cản gió · Cản bụi', 128, 260);
    ctx.fillText('✓ Cản nắng UPF50+', 128, 288);
    ctx.fillText('✓ Siêu nhẹ · Thoáng khí', 128, 316);

    // Warm pastel family accent card at bottom
    ctx.fillStyle = '#fde8ea';
    ctx.fillRect(18, 348, 220, 146);
    ctx.fillStyle = '#da1e28';
    ctx.beginPath();
    ctx.arc(196, 384, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 17px sans-serif';
    ctx.fillText('-40%', 196, 390);
    ctx.fillStyle = '#991b1b';
    ctx.font = '900 24px sans-serif';
    ctx.fillText('ULTRA AIR+', 98, 404);
    ctx.fillStyle = '#374151';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('CANIFA FAMILY', 128, 452);
  });
}

/**
 * Clickable CANIFA Red & White Category Plaque — mirrors UNIQLO's interactive group signs!
 * Clicking any plaque opens the CANIFA product drawer filtered directly to that garment category.
 */
function CanifaGroupSign({
  position,
  rotationY = 0,
  groupId,
  label,
  subtitle,
  width = 1.18,
  height = 0.34,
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
    store.openShopCatalog('canifa', { groupId, groupLabel: label });
  };

  const faces = doubleSided ? [1, -1] : [1];

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      name={`canifa-group-sign-${groupId}`}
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
      {/* Signature CANIFA Red Outer Frame */}
      <mesh castShadow>
        <boxGeometry args={[width + 0.05, height + 0.05, 0.044]} />
        <meshStandardMaterial
          color={hovered ? '#ff2a34' : '#da1e28'}
          emissive="#da1e28"
          emissiveIntensity={hovered ? 0.55 : 0.22}
          roughness={0.28}
        />
      </mesh>
      {/* Matte White Backing */}
      <mesh>
        <boxGeometry args={[width, height, 0.052]} />
        <meshStandardMaterial
          color={hovered ? '#fff7f7' : '#ffffff'}
          emissive="#ffffff"
          emissiveIntensity={hovered ? 0.28 : 0.14}
          roughness={0.26}
        />
      </mesh>
      {doubleSided && height <= 0.36 && (
        <mesh position={[0, -0.30, 0]}>
          <cylinderGeometry args={[0.014, 0.018, 0.36, 10]} />
          <meshStandardMaterial color="#b8c2ce" roughness={0.28} metalness={0.82} />
        </mesh>
      )}
      {faces.map((dir) => (
        <group
          key={dir}
          position={[0, 0, dir * 0.029]}
          rotation={[0, dir === -1 ? Math.PI : 0, 0]}
        >
          {/* Mini CANIFA Red Badge */}
          <mesh position={[-width * 0.5 + 0.13, 0, 0.001]}>
            <planeGeometry args={[0.20, 0.14]} />
            <meshBasicMaterial color="#da1e28" />
          </mesh>
          <Text
            position={[-width * 0.5 + 0.13, 0, 0.003]}
            fontSize={0.044}
            fontWeight={800}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            CANIFA
          </Text>
          <Text
            position={[0.09, 0.052, 0.003]}
            fontSize={0.096}
            fontWeight={800}
            color="#16181e"
            anchorX="center"
            anchorY="middle"
            maxWidth={width - 0.30}
          >
            {label}
          </Text>
          <Text
            position={[0.09, -0.072, 0.003]}
            fontSize={0.052}
            fontWeight={600}
            color={hovered ? '#da1e28' : '#555b66'}
            anchorX="center"
            anchorY="middle"
            maxWidth={width - 0.30}
          >
            {hovered ? '▶ CHẠM ĐỂ XEM & THỬ ĐỒ' : subtitle}
          </Text>
        </group>
      ))}
    </group>
  );
}

/**
 * Helper: Creates a soft rounded-corner horizontal board ExtrudeGeometry so Canifa tables,
 * podiums, shelves & counters look friendly, tactile and inviting ("đồ đạc bo tròn hơn").
 */
function createRoundedBoardGeo(width: number, depth: number, thickness: number, radius: number): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const r = Math.min(radius, hw * 0.45, hd * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: Math.min(0.014, thickness * 0.25),
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 10
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness * 0.5, 0);
  return geo;
}

/**
 * Animated CANIFA Retail Staff NPC standing behind the main checkout counter
 * ("bán hàng đứng sau quầy chính") with signature red-accent CANIFA polo uniform.
 */
function CanifaSalesStaffNpc({
  position,
  rotationY = Math.PI
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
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
  const exprStateRef = useRef<{ applied: ChibiExpression; nextBlinkAt: number; blinkUntil: number }>({
    applied: 'smile',
    nextBlinkAt: 2.4,
    blinkUntil: 0
  });
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 8421,
        role: 'staff',
        shopId: 'canifa',
        gender: 'female',
        hairStyle: 'low_bun'
      }),
    []
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useEffect(() => {
    LIVE_NPC_COLLIDERS.set('canifa_sales_staff', {
      x: position[0],
      z: position[2],
      radius: 0.34,
      isStaff: true
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete('canifa_sales_staff');
    };
  }, [position]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const rig = rigRefs.current;
    if (rig.torso) {
      rig.torso.rotation.x = Math.sin(t * 1.6) * 0.02;
    }
    if (rig.head) {
      rig.head.rotation.y = Math.sin(t * 0.72) * 0.16;
      rig.head.rotation.x = Math.sin(t * 1.1) * 0.04;
    }
    if (rig.leftArm) rig.leftArm.rotation.x = -0.22 + Math.sin(t * 1.3) * 0.05;
    if (rig.rightArm) rig.rightArm.rotation.x = -0.26 + Math.cos(t * 1.4) * 0.06;
    if (rig.leftForearm) rig.leftForearm.rotation.x = -0.45;
    if (rig.rightForearm) rig.rightForearm.rotation.x = -0.52;

    if (rig.faceMat) {
      const es = exprStateRef.current;
      if (t >= es.nextBlinkAt) {
        es.blinkUntil = t + 0.13;
        es.nextBlinkAt = t + 3.2 + Math.random() * 2.2;
      }
      const desired: ChibiExpression = t < es.blinkUntil ? 'blink' : 'smile';
      if (desired !== es.applied) {
        es.applied = desired;
        rig.faceMat.map = exprTextures[desired];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]} name="shop-staff-canifa-cashier">
      <ChibiAvatar
        palette={palette}
        pose="standing"
        isStaff
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />
      {!isCharacterView && !isMirrorMode && (
        <Billboard position={[0, 1.88, 0]}>
          <Text fontSize={0.105} fontWeight={700} color="#fee2e2" anchorX="center" anchorY="middle">
            Nhân viên Canifa
          </Text>
        </Billboard>
      )}
    </group>
  );
}

/**
 * Sculptural Minimalist White Retail Mannequin dressed in soft contoured CANIFA garments
 * (rounded bust/waist/shoulders/sleeves + round satin baseplate matching Canifa photos).
 */
function CanifaMannequin({
  position,
  rotationY = 0,
  scale = 1.0,
  topColor,
  bottomColor,
  innerShirtColor,
  isSkirt = false,
  hasJacketOpen = false,
  hasHatColor,
  onClick
}: {
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  topColor: string;
  bottomColor: string;
  innerShirtColor?: string;
  isSkirt?: boolean;
  hasJacketOpen?: boolean;
  hasHatColor?: string;
  onClick?: () => void;
}) {
  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      scale={[scale, scale, scale]}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
    >
      {/* Rounded brushed-metal circular mannequin baseplate */}
      <mesh position={[0, 0.012, 0]} receiveShadow>
        <cylinderGeometry args={[0.21, 0.22, 0.024, 20]} />
        <meshStandardMaterial color="#cfd5dd" metalness={0.72} roughness={0.28} />
      </mesh>
      {/* Sculpted tapered legs */}
      <mesh position={[-0.082, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.056, 0.04, 0.78, 14]} />
        <meshStandardMaterial color={isSkirt ? '#f5efe9' : bottomColor} roughness={isSkirt ? 0.3 : 0.76} />
      </mesh>
      <mesh position={[0.082, 0.42, 0.025]} castShadow>
        <cylinderGeometry args={[0.056, 0.04, 0.78, 14]} />
        <meshStandardMaterial color={isSkirt ? '#f5efe9' : bottomColor} roughness={isSkirt ? 0.3 : 0.76} />
      </mesh>
      {/* Rounded sneakers/shoes */}
      <mesh position={[-0.082, 0.045, 0.04]} scale={[0.85, 0.55, 1.6]}>
        <sphereGeometry args={[0.055, 12, 10]} />
        <meshStandardMaterial color="#f5f5f4" roughness={0.35} />
      </mesh>
      <mesh position={[0.082, 0.045, 0.06]} scale={[0.85, 0.55, 1.6]}>
        <sphereGeometry args={[0.055, 12, 10]} />
        <meshStandardMaterial color="#f5f5f4" roughness={0.35} />
      </mesh>
      {/* Rounded Pelvis / Flared Skirt */}
      {isSkirt ? (
        <mesh position={[0, 0.73, 0]} castShadow>
          <cylinderGeometry args={[0.135, 0.22, 0.40, 20]} />
          <meshStandardMaterial color={bottomColor} roughness={0.74} />
        </mesh>
      ) : (
        <mesh position={[0, 0.84, 0]} scale={[1.1, 0.75, 0.72]} castShadow>
          <sphereGeometry args={[0.155, 16, 12]} />
          <meshStandardMaterial color={bottomColor} roughness={0.76} />
        </mesh>
      )}
      {/* Sculpted contoured garment torso (soft rounded knit/polo silhouette) */}
      <mesh position={[0, 1.13, 0]} scale={[1.0, 1.0, 0.62]} castShadow>
        <cylinderGeometry args={[0.175, 0.145, 0.46, 18]} />
        <meshStandardMaterial color={topColor} roughness={0.74} />
      </mesh>
      {/* Rounded shoulder cap & collar */}
      <mesh position={[0, 1.35, 0]} scale={[1.15, 0.42, 0.64]} castShadow>
        <sphereGeometry args={[0.165, 16, 12]} />
        <meshStandardMaterial color={topColor} roughness={0.74} />
      </mesh>
      {/* Soft rounded crewneck/collar rim */}
      <mesh position={[0, 1.385, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.068, 0.016, 10, 18]} />
        <meshStandardMaterial color={innerShirtColor || topColor} roughness={0.72} />
      </mesh>
      {/* Optional inner shirt panel for open jacket */}
      {hasJacketOpen && innerShirtColor && (
        <mesh position={[0, 1.13, 0.098]} scale={[0.9, 1.0, 0.3]}>
          <cylinderGeometry args={[0.062, 0.056, 0.44, 12]} />
          <meshStandardMaterial color={innerShirtColor} roughness={0.76} />
        </mesh>
      )}
      {/* Natural draped sleeves/arms */}
      <mesh position={[-0.205, 1.11, 0]} rotation={[0, 0, 0.14]} castShadow>
        <capsuleGeometry args={[0.042, 0.36, 8, 12]} />
        <meshStandardMaterial color={topColor} roughness={0.74} />
      </mesh>
      <mesh position={[0.205, 1.11, 0]} rotation={[0, 0, -0.14]} castShadow>
        <capsuleGeometry args={[0.042, 0.36, 8, 12]} />
        <meshStandardMaterial color={topColor} roughness={0.74} />
      </mesh>
      {/* Minimalist sculpted white hands */}
      <mesh position={[-0.235, 0.87, 0]}>
        <sphereGeometry args={[0.034, 10, 10]} />
        <meshStandardMaterial color="#f5f5f4" roughness={0.25} />
      </mesh>
      <mesh position={[0.235, 0.87, 0]}>
        <sphereGeometry args={[0.034, 10, 10]} />
        <meshStandardMaterial color="#f5f5f4" roughness={0.25} />
      </mesh>
      {/* Neck & Faceless Minimalist Oval Head */}
      <mesh position={[0, 1.44, 0]}>
        <cylinderGeometry args={[0.042, 0.05, 0.10, 12]} />
        <meshStandardMaterial color="#f5f5f4" roughness={0.24} />
      </mesh>
      <mesh position={[0, 1.58, 0]} scale={[0.92, 1.08, 0.96]} castShadow>
        <sphereGeometry args={[0.102, 16, 14]} />
        <meshStandardMaterial color="#f8f8f7" roughness={0.22} />
      </mesh>
      {/* Optional stylish sunhat / beanie matching Canifa reference photos */}
      {hasHatColor && (
        <group position={[0, 1.65, 0]}>
          <mesh>
            <cylinderGeometry args={[0.11, 0.125, 0.075, 16]} />
            <meshStandardMaterial color={hasHatColor} roughness={0.72} />
          </mesh>
          <mesh position={[0, -0.025, 0]}>
            <cylinderGeometry args={[0.21, 0.22, 0.015, 20]} />
            <meshStandardMaterial color={hasHatColor} roughness={0.74} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Rounded Two-Tier White Tabletop & Cylindrical Steel Folding Table loaded with soft,
 * pillowy folded CANIFA knit/cotton stacks ("đồ đạc bo tròn hơn và gần gũi với quần áo hơn").
 */
function CanifaFoldingTable({
  position,
  colors,
  groupId,
  label,
  subtitle
}: {
  position: [number, number, number];
  colors: string[];
  groupId: string;
  label: string;
  subtitle: string;
}) {
  const { topBoardGeo, lowerBoardGeo } = useMemo(
    () => ({
      topBoardGeo: createRoundedBoardGeo(2.34, 1.36, 0.055, 0.26),
      lowerBoardGeo: createRoundedBoardGeo(2.14, 1.18, 0.045, 0.22)
    }),
    []
  );

  useEffect(
    () => () => {
      topBoardGeo.dispose();
      lowerBoardGeo.dispose();
    },
    [topBoardGeo, lowerBoardGeo]
  );

  return (
    <group position={position}>
      {/* Rounded tubular brushed-steel legs */}
      {([
        [-0.96, -0.50],
        [0.96, -0.50],
        [-0.96, 0.50],
        [0.96, 0.50]
      ] as const).map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.43, lz]} castShadow>
          <cylinderGeometry args={[0.024, 0.024, 0.86, 12]} />
          <meshStandardMaterial color="#c4cdd8" metalness={0.82} roughness={0.22} />
        </mesh>
      ))}
      {/* Rounded lower shelf tier (y = 0.34) */}
      <mesh geometry={lowerBoardGeo} position={[0, 0.34, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#f8f7f4" roughness={0.34} />
      </mesh>
      {/* Rounded upper crisp white folding tabletop (y = 0.86) */}
      <mesh geometry={topBoardGeo} position={[0, 0.86, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#ffffff" roughness={0.28} />
      </mesh>

      {/* Soft rounded pillowy folded garment stacks (rounded capsules/cushions instead of sharp boxes!) */}
      {colors.slice(0, 8).map((col, idx) => {
        const cx = -0.78 + (idx % 4) * 0.52;
        const cz = idx < 4 ? -0.32 : 0.32;
        const layers = 4 + (idx % 2);
        return (
          <group key={idx} position={[cx, 0.895, cz]}>
            {Array.from({ length: layers }).map((_, ly) => (
              <mesh
                key={ly}
                position={[0, ly * 0.040 + 0.022, (ly % 2) * 0.008]}
                rotation={[0, (ly % 2 === 0 ? 1 : -1) * 0.04, 0]}
                scale={[1.0, 0.16, 0.82]}
                castShadow
              >
                <sphereGeometry args={[0.195, 14, 10]} />
                <meshStandardMaterial color={col} roughness={0.84} />
              </mesh>
            ))}
            {/* Subtle folded collar/neckband detail on top sweater/polo */}
            <mesh position={[0, layers * 0.040 + 0.014, -0.08]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.048, 0.011, 8, 14]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.82} />
            </mesh>
          </group>
        );
      })}

      {/* Lower shelf soft folded garment bundles */}
      {colors.slice(0, 4).map((col, idx) => (
        <group key={`low-${idx}`} position={[-0.74 + idx * 0.49, 0.38, 0]}>
          {[0, 1, 2].map((ly) => (
            <mesh key={ly} position={[0, ly * 0.044 + 0.024, 0]} scale={[1.0, 0.18, 0.82]}>
              <sphereGeometry args={[0.19, 12, 8]} />
              <meshStandardMaterial color={col} roughness={0.85} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Clickable Double-Sided CANIFA Category Sign Standee on table center */}
      <CanifaGroupSign
        position={[0, 1.38, 0]}
        rotationY={0}
        groupId={groupId}
        label={label}
        subtitle={subtitle}
        width={1.16}
        height={0.32}
        doubleSided
      />
    </group>
  );
}

/**
 * Transparent Acrylic EAS Security Gate Pedestal (Images 3, 6, 10)
 */
function CanifaEasPedestal({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.08, 0]} castShadow>
        <boxGeometry args={[0.10, 0.16, 0.38]} />
        <meshStandardMaterial color="#d4dae2" metalness={0.7} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.86, 0]} userData={{ occlusionExempt: true }}>
        <boxGeometry args={[0.04, 1.42, 0.32]} />
        <meshPhysicalMaterial
          color="#e8f3fb"
          roughness={0.08}
          metalness={0.06}
          transparent
          opacity={0.34}
          depthWrite={false}
        />
      </mesh>
      {/* Brushed silver slim edge trim */}
      <mesh position={[0, 1.56, 0]}>
        <boxGeometry args={[0.055, 0.03, 0.34]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
      </mesh>
      <mesh position={[0, 1.58, 0]}>
        <boxGeometry args={[0.04, 0.016, 0.18]} />
        <meshStandardMaterial color="#ff4d57" emissive="#da1e28" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

/**
 * Complete 1:1 World-Space CANIFA Flagship Store (Ô 10: X ∈ [-28.0, -13.0], Z ∈ [+13.0, +28.0]).
 * Built directly from the 10 uploaded CANIFA photos with full UNIQLO-parity interactive racks,
 * mannequins, 2×2 video wall, fitting mirror zone, and red/white CANIFA branding.
 */
export function CanifaStoreInterior({ env }: { env: THREE.Texture }) {
  const {
    floorMaps,
    wallPatternTex,
    boxSignTex,
    wideSignTex,
    helloSignTex,
    sale50Tex,
    buy3Pay2Tex,
    standeeAoGioTex,
    standeeWeekendTex,
    chalkboardTex,
    canifaSalePhotoTex,
    canifaLookbookPhotoTex,
    galleryPhoto3Tex,
    galleryPhoto4Tex,
    galleryPhoto5Tex,
    galleryPhoto6Tex,
    podiumGeo,
    windowPodiumGeo
  } = useMemo(() => {
    const floorMaps = createRetailTileMaps({
      baseColors: ['#ece9e4', '#e6e2db', '#f0ede8'],
      groutColor: '#d2cdc5',
      veinLight: '#f8f6f2',
      veinDark: '#d8d3cb',
      gridCount: 4,
      repeatX: 5,
      repeatY: 5
    });
    return {
      floorMaps,
      wallPatternTex: getLightSoftPatternWallTexture('white', 4, 2),
      boxSignTex: createCanifaFasciaTexture('box'),
      wideSignTex: createCanifaFasciaTexture('wide'),
      helloSignTex: createCanifaFasciaTexture('hello'),
      sale50Tex: createCanifaFasciaTexture('sale50'),
      buy3Pay2Tex: createCanifaFasciaTexture('buy3pay2'),
      standeeAoGioTex: createCanifaStandeeTexture('aogio'),
      standeeWeekendTex: createCanifaStandeeTexture('weekend'),
      chalkboardTex: createCanifaStandeeTexture('chalkboard'),
      canifaSalePhotoTex: getSharedPhotoTexture(PHOTO_ASSETS.canifaSale),
      canifaLookbookPhotoTex: getSharedPhotoTexture(PHOTO_ASSETS.canifaLookbook),
      galleryPhoto3Tex: getSharedPhotoTexture(PHOTO_ASSETS.uniqloLightbox),
      galleryPhoto4Tex: getSharedPhotoTexture(PHOTO_ASSETS.vascaraLuxury),
      galleryPhoto5Tex: getSharedPhotoTexture(PHOTO_ASSETS.uniqloTotem),
      galleryPhoto6Tex: getSharedPhotoTexture(PHOTO_ASSETS.uniqloUvBoard),
      podiumGeo: createRoundedBoardGeo(3.46, 1.44, 0.16, 0.34),
      windowPodiumGeo: createRoundedBoardGeo(2.64, 1.12, 0.16, 0.28)
    };
  }, []);

  useEffect(() => {
    return () => {
      floorMaps.colorMap.dispose();
      floorMaps.bumpMap.dispose();
      boxSignTex.dispose();
      wideSignTex.dispose();
      helloSignTex.dispose();
      sale50Tex.dispose();
      buy3Pay2Tex.dispose();
      standeeAoGioTex.dispose();
      standeeWeekendTex.dispose();
      chalkboardTex.dispose();
      podiumGeo.dispose();
      windowPodiumGeo.dispose();
    };
  }, [
    floorMaps,
    boxSignTex,
    wideSignTex,
    helloSignTex,
    sale50Tex,
    buy3Pay2Tex,
    standeeAoGioTex,
    standeeWeekendTex,
    chalkboardTex,
    podiumGeo,
    windowPodiumGeo
  ]);

  const openCanifaGroup = (groupId: string, groupLabel: string) => {
    const store = useGameStore.getState();
    if (store.isMirrorMode || store.carBoardingState !== 'outside') return;
    store.openShopCatalog('canifa', { groupId, groupLabel });
  };

  return (
    <group name="shop-o10-canifa-flagship">
      {/* =====================================================================
          1. POLISHED WARM-GREY CERAMIC RETAIL FLOOR (15m × 15m, Images 3, 6, 7, 10)
         ===================================================================== */}
      <mesh position={[-20.5, 0.016, 20.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[15.0, 15.0]} />
        <meshStandardMaterial
          map={floorMaps.colorMap}
          bumpMap={floorMaps.bumpMap}
          bumpScale={0.008}
          color="#f4f2ee"
          roughness={0.28}
          metalness={0.06}
          envMap={env}
          envMapIntensity={0.65}
        />
      </mesh>

      {/* =====================================================================
          2. SCULPTED ARCHITECTURAL CABINET BACKINGS & SW MIRROR ALCOVE (NO PLAIN CLOSED WALLS!)
         ===================================================================== */}
      {/* 3 Individual Arched-Crown Garment Bay Backings fitted tightly to West racks (Z = 16.0, 19.2, 22.4) */}
      {([16.0, 19.2, 22.4] as const).map((bz, bi) => (
        <group key={`canifa-w-panel-${bi}`} position={[-27.92, 0, bz]}>
          {/* Stepped main bay backing matching 2.96m rack width */}
          <mesh position={[0, 1.56, 0]} receiveShadow>
            <boxGeometry args={[0.16, 3.12, 2.96]} />
            <meshStandardMaterial map={wallPatternTex} color="#f7f5f2" roughness={0.58} />
          </mesh>
          {/* Sculpted pill-rounded crown arch above each garment bay */}
          <mesh position={[0, 3.12, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.38, 0.38, 0.16, 16, 1, false, 0, Math.PI]} />
            <meshStandardMaterial color="#f0ebe4" roughness={0.48} />
          </mesh>
          {/* Metallic-grey architectural plinth & header reveal fitted to bay */}
          <mesh position={[0.10, 0.12, 0]}>
            <boxGeometry args={[0.05, 0.24, 2.92]} />
            <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.76} />
          </mesh>
          <mesh position={[0.10, 3.04, 0]}>
            <boxGeometry args={[0.05, 0.16, 2.92]} />
            <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.76} />
          </mesh>
          {/* Framed real CANIFA lookbook poster on exterior West concourse side */}
          <mesh position={[-0.10, 1.68, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <boxGeometry args={[2.56, 2.66, 0.04]} />
            <meshStandardMaterial color="#d9dfe7" metalness={0.62} roughness={0.30} />
          </mesh>
          <mesh position={[-0.125, 1.68, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[2.42, 2.52]} />
            <meshStandardMaterial
              map={bi === 1 ? canifaSalePhotoTex : canifaLookbookPhotoTex}
              color="#fffdf9"
              roughness={0.40}
            />
          </mesh>
        </group>
      ))}

      {/* Sculpted SW Full-Length Mirror Alcove Panel (Z ∈ [24.65, 27.65] — dedicated blush-cream lounge far from mannequins!) */}
      <group position={[-27.90, 0, 26.25]}>
        <mesh position={[0, 1.50, 0]} receiveShadow>
          <boxGeometry args={[0.16, 3.00, 2.70]} />
          <meshStandardMaterial color="#faf3f4" roughness={0.46} />
        </mesh>
        {/* Warm fluted decorative wooden slats framing left & right of mirror */}
        {([-1.14, -1.02, -0.90, 0.90, 1.02, 1.14] as const).map((sz, si) => (
          <mesh key={`m-slat-${si}`} position={[0.095, 1.50, sz]}>
            <cylinderGeometry args={[0.024, 0.024, 2.86, 8]} />
            <meshStandardMaterial color="#dfc2a0" roughness={0.42} />
          </mesh>
        ))}
        {/* Sparkling champagne-gold top arch trim */}
        <mesh position={[0.09, 2.98, 0]}>
          <boxGeometry args={[0.06, 0.08, 2.74]} />
          <meshStandardMaterial color="#e5c770" metalness={0.92} roughness={0.18} />
        </mesh>
        {/* Exterior real-photo fashion poster on West concourse */}
        <mesh position={[-0.105, 1.56, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[2.34, 2.48]} />
          <meshStandardMaterial map={galleryPhoto3Tex} color="#ffffff" roughness={0.38} />
        </mesh>
      </group>

      {/* Sculpted South Backings — Split into Pastel Kids Arch Feature + Backlit Checkout Gallery Backdrop */}
      {/* A. Kids Pastel Scalloped Feature Panels (X ∈ [-24.2, -20.5]) */}
      {(
        [
          { x: -23.62, color: '#f6d6e0', h: 2.92 },
          { x: -22.76, color: '#d7ebfa', h: 3.12 },
          { x: -21.90, color: '#d9f0e3', h: 2.98 },
          { x: -21.04, color: '#e6dcf7', h: 2.86 }
        ] as const
      ).map((panel, pi) => (
        <group key={`pastel-${pi}`} position={[panel.x, 0, 27.90]}>
          <mesh position={[0, panel.h * 0.5, 0]} receiveShadow>
            <boxGeometry args={[0.82, panel.h, 0.16]} />
            <meshStandardMaterial color={panel.color} roughness={0.52} />
          </mesh>
          {/* Rounded arch cap on top of each pastel bay */}
          <mesh position={[0, panel.h, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.41, 0.41, 0.16, 16, 1, false, -Math.PI / 2, Math.PI]} />
            <meshStandardMaterial color={panel.color} roughness={0.52} />
          </mesh>
        </group>
      ))}
      {/* B. Checkout Counter Architectural Backdrop with Framed Real-Photo Rear Gallery (X ∈ [-20.5, -14.9]) */}
      <group position={[-17.7, 0, 27.92]}>
        <mesh position={[0, 1.72, 0]} receiveShadow>
          <boxGeometry args={[5.85, 3.44, 0.18]} />
          <meshStandardMaterial map={wallPatternTex} color="#f8f6f3" roughness={0.56} />
        </mesh>
        {/* Brushed metallic-grey & red brand reveal header above checkout */}
        <mesh position={[0, 3.48, -0.02]}>
          <boxGeometry args={[5.96, 0.14, 0.24]} />
          <meshStandardMaterial color="#da1e28" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.12, -0.10]}>
          <boxGeometry args={[5.82, 0.24, 0.05]} />
          <meshStandardMaterial color="#b4becb" roughness={0.32} metalness={0.72} />
        </mesh>
        {/* Framed real-photo campaign poster on South exterior walkway */}
        <mesh position={[0, 1.72, 0.11]}>
          <boxGeometry args={[5.42, 2.94, 0.04]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.28} />
        </mesh>
        <mesh position={[0, 1.72, 0.135]}>
          <planeGeometry args={[5.26, 2.78]} />
          <meshStandardMaterial map={canifaSalePhotoTex} color="#fffdf9" roughness={0.42} />
        </mesh>
      </group>

      {/* =====================================================================
          3. MODERN OPEN STOREFRONT PORTALS & ICONIC RED CANIFA SIGNAGE (Images 3, 6, 10)
         ===================================================================== */}
      {/* North Storefront (Z = 13.05): Solid glossy CANIFA Red full-width fascia band + crisp centered CANIFA® lightbox (NO overlapping stretched letters!) */}
      <mesh position={[-20.5, 3.68, 13.05]} castShadow>
        <boxGeometry args={[15.0, 1.12, 0.30]} />
        <meshStandardMaterial color="#da1e28" roughness={0.28} />
      </mesh>
      {/* Centered Protruding Glowing Red CANIFA Box Sign — clean single CANIFA® wordmark */}
      <group position={[-20.5, 3.70, 12.78]}>
        <mesh castShadow>
          <boxGeometry args={[4.8, 0.98, 0.22]} />
          <meshStandardMaterial color="#da1e28" roughness={0.26} />
        </mesh>
        <mesh position={[0, 0, -0.116]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[4.66, 0.88]} />
          <meshStandardMaterial
            map={boxSignTex}
            color="#ffffff"
            emissive="#ffffff"
            emissiveMap={boxSignTex}
            emissiveIntensity={0.42}
            roughness={0.25}
          />
        </mesh>
      </group>
      {/* Inner-facing (Back of North Ceiling Signboard): Blended CANIFA photo illustration + shop name */}
      <ShopSignboardBackPanel
        photoUrl={PHOTO_ASSETS.canifaSale}
        shopName="CANIFA · FASHION FOR ALL"
        subtitle="ÁO PHAO · ÁO POLO · ĐỒ LEN · GIA ĐÌNH · MŨ NÓN"
        width={14.6}
        height={1.0}
        position={[-20.5, 3.68, 13.21]}
        rotation={[0, 0, 0]}
        accentColor="#fde047"
        tintColor="#450a0a"
      />

      {/* Open North & East concourse frontage (extra glass storefront columns & pilasters removed!) */}
      {/* East Storefront Overhead Fascia Sign (X = -13.05, floating cleanly overhead) */}
      <mesh position={[-13.05, 3.68, 20.5]} castShadow>
        <boxGeometry args={[0.30, 1.12, 15.0]} />
        <meshStandardMaterial color="#da1e28" roughness={0.28} />
      </mesh>
      <mesh position={[-12.88, 3.70, 20.5]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[5.2, 0.92]} />
        <meshStandardMaterial
          map={boxSignTex}
          color="#ffffff"
          emissive="#ffffff"
          emissiveMap={boxSignTex}
          emissiveIntensity={0.38}
          roughness={0.26}
        />
      </mesh>
      {/* Inner-facing (Back of East Ceiling Signboard): Blended CANIFA photo illustration + shop name */}
      <ShopSignboardBackPanel
        photoUrl={PHOTO_ASSETS.canifaSale}
        shopName="CANIFA · FASHION FOR ALL"
        subtitle="NEW COLLECTION · UP TO 50% OFF"
        width={14.6}
        height={1.0}
        position={[-13.21, 3.68, 20.5]}
        rotation={[0, -Math.PI / 2, 0]}
        accentColor="#fde047"
        tintColor="#450a0a"
      />

      {/* =====================================================================
          4. SUSPENDED OVERHEAD CANIFA PROMO SIGNS & WHITE TRACK LIGHTING
         ===================================================================== */}
      {/* Center Metallic-Grey Framed "UP TO 50% TOÀN BỘ SẢN PHẨM" Hanging Sign */}
      <group position={[-20.5, 3.18, 18.2]}>
        <mesh position={[-0.9, 0.52, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.68, 6]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} />
        </mesh>
        <mesh position={[0.9, 0.52, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.68, 6]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} />
        </mesh>
        <mesh castShadow>
          <boxGeometry args={[2.1, 1.02, 0.05]} />
          <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.78} />
        </mesh>
        <mesh position={[0, 0, -0.028]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[2.04, 0.96]} />
          <meshStandardMaterial map={sale50Tex} emissive="#ffffff" emissiveMap={sale50Tex} emissiveIntensity={0.22} />
        </mesh>
        <mesh position={[0, 0, 0.028]}>
          <planeGeometry args={[2.04, 0.96]} />
          <meshStandardMaterial map={sale50Tex} emissive="#ffffff" emissiveMap={sale50Tex} emissiveIntensity={0.22} />
        </mesh>
      </group>

      {/* Hanging "MUA 3 TÍNH TIỀN 2 · 79K" Promo Sign near North Entrance (Image 3) */}
      <group position={[-22.6, 2.98, 14.8]}>
        <mesh>
          <boxGeometry args={[1.42, 0.72, 0.04]} />
          <meshStandardMaterial color="#da1e28" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, -0.024]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.38, 0.68]} />
          <meshStandardMaterial map={buy3Pay2Tex} emissive="#ffffff" emissiveMap={buy3Pay2Tex} emissiveIntensity={0.24} />
        </mesh>
        <mesh position={[0, 0, 0.024]}>
          <planeGeometry args={[1.38, 0.68]} />
          <meshStandardMaterial map={buy3Pay2Tex} emissive="#ffffff" emissiveMap={buy3Pay2Tex} emissiveIntensity={0.24} />
        </mesh>
      </group>

      {/* Hanging Red "CANIFA XIN CHÀO" Blade Sign above East Aisle (Image 8) */}
      <group position={[-15.8, 3.12, 20.5]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[1.95, 0.68, 0.05]} />
          <meshStandardMaterial color="#da1e28" roughness={0.32} />
        </mesh>
        <mesh position={[0, 0, 0.028]}>
          <planeGeometry args={[1.90, 0.64]} />
          <meshStandardMaterial map={helloSignTex} emissive="#ffffff" emissiveMap={helloSignTex} emissiveIntensity={0.28} />
        </mesh>
        <mesh position={[0, 0, -0.028]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.90, 0.64]} />
          <meshStandardMaterial map={helloSignTex} emissive="#ffffff" emissiveMap={helloSignTex} emissiveIntensity={0.28} />
        </mesh>
      </group>

      {/* Overhead White Track Lighting Rails with Emissive Spotlights (Images 5, 6, 7) */}
      {([-24.6, -20.5, -16.4] as const).map((tx, ti) => (
        <group key={`track-${ti}`} position={[tx, 3.92, 20.5]}>
          <mesh>
            <boxGeometry args={[0.06, 0.04, 12.6]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.35} />
          </mesh>
          {([-4.8, -2.4, 0, 2.4, 4.8] as const).map((sz, si) => (
            <group key={si} position={[0, -0.09, sz]}>
              <mesh rotation={[0.28, 0, 0]}>
                <cylinderGeometry args={[0.042, 0.046, 0.14, 10]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.28} />
              </mesh>
              <mesh position={[0, -0.06, 0.02]}>
                <circleGeometry args={[0.036, 10]} />
                <meshBasicMaterial color="#fff9e6" />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* =====================================================================
          5. EAS SECURITY GATES & ENTRANCE PROMO PROPS (Images 3, 6, 10)
         ===================================================================== */}
      {([-23.1, -21.35, -19.65, -17.9] as const).map((gx, gi) => (
        <CanifaEasPedestal key={`eas-n-${gi}`} position={[gx, 0, 13.55]} rotationY={0} />
      ))}
      {([19.2, 21.8] as const).map((gz, gi) => (
        <CanifaEasPedestal key={`eas-e-${gi}`} position={[-13.55, 0, gz]} rotationY={Math.PI / 2} />
      ))}

      {/* Happy Weekend "-30% / -20%" Standee near North-West Entrance (Image 6) */}
      <group position={[-23.85, 0, 14.35]} rotation={[0, Math.PI + 0.22, 0]}>
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[0.66, 0.05, 0.34]} />
          <meshStandardMaterial color="#d4dae2" metalness={0.65} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.84, 0]} castShadow>
          <boxGeometry args={[0.62, 1.56, 0.045]} />
          <meshStandardMaterial color="#ffffff" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.84, 0.025]}>
          <planeGeometry args={[0.58, 1.50]} />
          <meshStandardMaterial map={standeeWeekendTex} emissive="#ffffff" emissiveMap={standeeWeekendTex} emissiveIntensity={0.14} />
        </mesh>
        <mesh position={[0, 0.84, -0.025]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.58, 1.50]} />
          <meshStandardMaterial map={standeeWeekendTex} emissive="#ffffff" emissiveMap={standeeWeekendTex} emissiveIntensity={0.14} />
        </mesh>
      </group>

      {/* Wooden A-Frame Chalkboard Easel near North-East Entrance (Image 6) */}
      <group position={[-17.15, 0, 14.45]} rotation={[0, Math.PI - 0.25, 0]}>
        <mesh position={[0, 0.54, 0.14]} rotation={[-0.22, 0, 0]} castShadow>
          <boxGeometry args={[0.62, 1.06, 0.04]} />
          <meshStandardMaterial color="#c8935b" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.54, 0.165]} rotation={[-0.22, 0, 0]}>
          <planeGeometry args={[0.54, 0.96]} />
          <meshStandardMaterial map={chalkboardTex} roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.54, -0.14]} rotation={[0.22, 0, 0]} castShadow>
          <boxGeometry args={[0.62, 1.06, 0.04]} />
          <meshStandardMaterial color="#c8935b" roughness={0.55} />
        </mesh>
      </group>

      {/* =====================================================================
          6. HERO FAMILY MANNEQUIN PODIUM + WINDOW DISPLAYS (Images 1, 3, 5, 8, 9, 10)
         ===================================================================== */}
      {/* Front-Center Rounded Warm-Oak Family Mannequin Podium (Image 5!) */}
      <group position={[-20.5, 0, 16.4]}>
        <mesh geometry={podiumGeo} position={[0, 0.08, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#d8a96c" roughness={0.44} />
        </mesh>

        {/* Mom Mannequin (Blush Pink Knit + Cream Pants — Images 1 & 5) */}
        <CanifaMannequin
          position={[-1.12, 0.16, 0.14]}
          rotationY={Math.PI + 0.12}
          scale={0.94}
          topColor="#f3c7d2"
          bottomColor="#f0e7d8"
          innerShirtColor="#1c1f24"
          hasJacketOpen
          onClick={() => openCanifaGroup('do-len-gia-dinh', 'ĐỒ LEN GIA ĐÌNH')}
        />
        {/* Dad Mannequin (Heather Grey UPF50+ Jacket + Indigo Jeans — Image 5) */}
        <CanifaMannequin
          position={[-0.28, 0.16, 0.18]}
          rotationY={Math.PI - 0.08}
          scale={1.02}
          topColor="#9da5b0"
          bottomColor="#284b7a"
          innerShirtColor="#ffffff"
          hasJacketOpen
          onClick={() => openCanifaGroup('ao-phao-chong-nang', 'ÁO PHAO & CHỐNG NẮNG')}
        />
        {/* Boy Mannequin (Mustard Yellow Sweater + Denim + Knit Beanie — Image 1!) */}
        <CanifaMannequin
          position={[-0.74, 0.16, -0.26]}
          rotationY={Math.PI + 0.05}
          scale={0.62}
          topColor="#eab308"
          bottomColor="#32537d"
          hasHatColor="#facc15"
          onClick={() => openCanifaGroup('do-tre-em-homewear', 'TRẺ EM & HOMEWEAR')}
        />
        {/* Girl Mannequin (Soft Grey Knit + Cream Skirt — Image 1!) */}
        <CanifaMannequin
          position={[0.18, 0.16, -0.24]}
          rotationY={Math.PI - 0.12}
          scale={0.60}
          topColor="#d1d5db"
          bottomColor="#eed2c5"
          isSkirt
          onClick={() => openCanifaGroup('do-tre-em-homewear', 'TRẺ EM & HOMEWEAR')}
        />

        {/* Tall Red & White Vertical "ÁO GIÓ 3 GIÂY 4 CẢN" Standee on Podium Right (Image 5) */}
        <group position={[1.08, 0.16, 0.0]} rotation={[0, Math.PI, 0]}>
          <mesh position={[0, 0.96, 0]} castShadow>
            <boxGeometry args={[0.78, 1.92, 0.06]} />
            <meshStandardMaterial color="#ffffff" roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.96, 0.034]}>
            <planeGeometry args={[0.74, 1.86]} />
            <meshStandardMaterial map={standeeAoGioTex} emissive="#ffffff" emissiveMap={standeeAoGioTex} emissiveIntensity={0.14} />
          </mesh>
          <mesh position={[0, 0.96, -0.034]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.74, 1.86]} />
            <meshStandardMaterial map={standeeAoGioTex} emissive="#ffffff" emissiveMap={standeeAoGioTex} emissiveIntensity={0.14} />
          </mesh>
        </group>

        {/* Iconic CANIFA Giant Red Yarn Ball Sculpture Accent (Image 1!) */}
        <group position={[-1.46, 0.36, -0.36]}>
          <mesh castShadow>
            <sphereGeometry args={[0.20, 16, 14]} />
            <meshStandardMaterial color="#d61c26" roughness={0.92} />
          </mesh>
          {[0.3, 1.1, 2.0, 2.7].map((rot, ri) => (
            <mesh key={ri} rotation={[rot, rot * 0.7, 0]}>
              <torusGeometry args={[0.198, 0.014, 6, 20]} />
              <meshStandardMaterial color="#b91c1c" roughness={0.94} />
            </mesh>
          ))}
        </group>
      </group>

      {/* North-West Window Rounded Mannequin Platform (Images 3 & 10) */}
      <group position={[-25.9, 0, 14.0]}>
        <mesh geometry={windowPodiumGeo} position={[0, 0.08, 0]} receiveShadow>
          <meshStandardMaterial color="#f5f5f4" roughness={0.36} />
        </mesh>
        <CanifaMannequin
          position={[-0.72, 0.16, 0]}
          rotationY={Math.PI}
          scale={0.95}
          topColor="#dc1e26"
          bottomColor="#284b7a"
          onClick={() => openCanifaGroup('do-len-gia-dinh', 'ĐỒ LEN GIA ĐÌNH')}
        />
        <CanifaMannequin
          position={[0.38, 0.16, 0.05]}
          rotationY={Math.PI - 0.18}
          scale={0.92}
          topColor="#60a5fa"
          bottomColor="#f5efe6"
          isSkirt
          hasHatColor="#f0e4d4"
          onClick={() => openCanifaGroup('ao-phao-chong-nang', 'ÁO PHAO & CHỐNG NẮNG')}
        />
      </group>

      {/* North-East Window Rounded Mannequin Platform (3-piece Family Trio matching reference photo!) */}
      <group position={[-15.1, 0, 14.0]}>
        <mesh geometry={windowPodiumGeo} position={[0, 0.08, 0]} receiveShadow>
          <meshStandardMaterial color="#f5f5f4" roughness={0.36} />
        </mesh>
        <CanifaMannequin
          position={[-0.78, 0.16, 0.06]}
          rotationY={Math.PI + 0.14}
          scale={0.98}
          topColor="#eab308"
          bottomColor="#1e293b"
          hasHatColor="#d6c6b0"
          onClick={() => openCanifaGroup('ao-polo-core', 'ÁO POLO CORE+')}
        />
        <CanifaMannequin
          position={[0.04, 0.16, -0.14]}
          rotationY={Math.PI}
          scale={0.60}
          topColor="#38bdf8"
          bottomColor="#1e3a5f"
          onClick={() => openCanifaGroup('do-tre-em-homewear', 'TRẺ EM & HOMEWEAR')}
        />
        <CanifaMannequin
          position={[0.78, 0.16, 0.05]}
          rotationY={Math.PI - 0.16}
          scale={0.92}
          topColor="#93c5fd"
          bottomColor="#f472b6"
          isSkirt
          hasHatColor="#bae6fd"
          onClick={() => openCanifaGroup('ao-phong-basic', 'ÁO PHÔNG BASIC')}
        />
      </group>

      {/* Extra East-Window Feature Mannequin Duo facing Main Hall (X = -14.1, Z = 15.6) */}
      <group position={[-14.2, 0, 16.0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0.07, 0]} receiveShadow>
          <cylinderGeometry args={[0.72, 0.76, 0.14, 24]} />
          <meshStandardMaterial color="#f3efe9" roughness={0.36} />
        </mesh>
        <CanifaMannequin
          position={[-0.28, 0.14, 0.04]}
          rotationY={0.14}
          scale={0.94}
          topColor="#f472b6"
          bottomColor="#f8fafc"
          isSkirt
          onClick={() => openCanifaGroup('do-len-gia-dinh', 'ĐỒ LEN GIA ĐÌNH')}
        />
        <CanifaMannequin
          position={[0.30, 0.14, -0.06]}
          rotationY={-0.18}
          scale={0.64}
          topColor="#facc15"
          bottomColor="#2563eb"
          onClick={() => openCanifaGroup('do-tre-em-homewear', 'TRẺ EM & HOMEWEAR')}
        />
      </group>

      {/* =====================================================================
          7. WEST WALL MODULAR DISPLAY BAYS (Image 4: Face-Out Tees, Jackets & Knitwear)
         ===================================================================== */}
      {(
        [
          {
            z: 16.0,
            groupId: 'ao-phao-chong-nang',
            label: 'ÁO PHAO & CHỐNG NẮNG',
            subtitle: 'Ultra Air+ · UPF50+ · -43%',
            colors: ['#252930', '#3f4652', '#b8d7dd', '#9da5b0', '#d8eef2']
          },
          {
            z: 19.2,
            groupId: 'ao-phong-basic',
            label: 'ÁO PHÔNG BASIC & IN HÌNH',
            subtitle: 'STAY · ARIZONA · NAVIGATOR · 134K',
            colors: ['#24272e', '#f7f3e8', '#f04e23', '#facc15', '#0ea5e9']
          },
          {
            z: 22.4,
            groupId: 'do-len-gia-dinh',
            label: 'ĐỒ LEN GIA ĐÌNH',
            subtitle: 'Woolmark · Hồng · Đỏ · Vàng',
            colors: ['#dc1e26', '#f3c7d2', '#eab308', '#9ca3af', '#f0e7d8']
          }
        ] as const
      ).map((bay, bi) => (
        <group key={`w-bay-${bi}`} position={[-27.45, 0, bay.z]}>
          {/* White modular square-tube side posts fitted tightly to 2.92m bay */}
          <mesh position={[0.14, 1.52, -1.44]}>
            <boxGeometry args={[0.045, 3.04, 0.045]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.34} />
          </mesh>
          <mesh position={[0.14, 1.52, 1.44]}>
            <boxGeometry args={[0.045, 3.04, 0.045]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.34} />
          </mesh>
          {/* Warm-yellow bay spotlight bar above wall racks */}
          <mesh position={[0.26, 2.74, 0]}>
            <boxGeometry args={[0.12, 0.03, 2.82]} />
            <meshStandardMaterial color="#fff7d6" emissive="#ffd878" emissiveIntensity={1.85} />
          </mesh>
          {/* Upper & Lower Brushed Chrome Hanging Bars */}
          <mesh position={[0.24, 2.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 2.84, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.2} />
          </mesh>
          <mesh position={[0.24, 1.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 2.84, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.2} />
          </mesh>
          {/* White display shelf at mid-height */}
          <mesh position={[0.18, 1.38, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.42, 0.036, 2.84]} />
            <meshStandardMaterial color="#ffffff" roughness={0.35} />
          </mesh>
          {/* Soft sculpted hanging garments with rounded shoulders, draped sleeves & pillowy folded stacks */}
          {bay.colors.map((col, ci) => {
            const gz = -1.24 + ci * 0.62;
            return (
              <group key={ci} position={[0.24, 0, gz]}>
                {/* Top tier hung contoured garment with rounded shoulders & sleeves */}
                <mesh position={[0, 1.82, 0]} scale={[0.26, 1.0, 0.92]} castShadow>
                  <cylinderGeometry args={[0.19, 0.21, 0.54, 14]} />
                  <meshStandardMaterial color={col} roughness={0.82} />
                </mesh>
                <mesh position={[0, 2.04, -0.19]} rotation={[0.35, 0, 0]} castShadow>
                  <capsuleGeometry args={[0.045, 0.18, 6, 8]} />
                  <meshStandardMaterial color={col} roughness={0.82} />
                </mesh>
                <mesh position={[0, 2.04, 0.19]} rotation={[-0.35, 0, 0]} castShadow>
                  <capsuleGeometry args={[0.045, 0.18, 6, 8]} />
                  <meshStandardMaterial color={col} roughness={0.82} />
                </mesh>
                {/* Natural curved wooden hanger */}
                <mesh position={[0, 2.13, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.01, 0.01, 0.34, 8]} />
                  <meshStandardMaterial color="#d4a36a" roughness={0.55} />
                </mesh>
                {/* Mid shelf soft rounded folded sweater stack */}
                {[0, 1, 2].map((ly) => (
                  <mesh key={ly} position={[-0.04, 1.41 + ly * 0.042, 0]} scale={[0.72, 0.16, 0.92]}>
                    <sphereGeometry args={[0.19, 12, 8]} />
                    <meshStandardMaterial color={col} roughness={0.84} />
                  </mesh>
                ))}
                {/* Bottom tier hung draped trousers/shirts */}
                <mesh position={[0, 0.86, 0]} scale={[0.92, 1.0, 0.36]} castShadow>
                  <cylinderGeometry args={[0.16, 0.18, 0.54, 12]} />
                  <meshStandardMaterial color={col} roughness={0.82} />
                </mesh>
              </group>
            );
          })}

          {/* Clickable CANIFA Interactive Category Plaque for this Wall Bay */}
          <CanifaGroupSign
            position={[0.16, 2.50, 0]}
            rotationY={Math.PI / 2}
            groupId={bay.groupId}
            label={bay.label}
            subtitle={bay.subtitle}
            width={1.54}
            height={0.34}
          />
        </group>
      ))}

      {/* =====================================================================
          8. CENTER 2-TIER FOLDING TABLES (POLO CORE+ & JEANS/SKIRTS — Images 4 & 7)
         ===================================================================== */}
      <CanifaFoldingTable
        position={[-23.0, 0, 20.5]}
        colors={['#1c1f24', '#1e3454', '#5a4d3f', '#f8fafc', '#10b981', '#eab308', '#0284c7', '#da1e28']}
        groupId="ao-polo-core"
        label="ÁO POLO CORE+"
        subtitle="15 Bảng Màu · Sale -35% · 259K"
      />
      <CanifaFoldingTable
        position={[-18.0, 0, 20.5]}
        colors={['#284b7a', '#1e3a5f', '#475569', '#eed2c5', '#d6c6b0', '#f3c7d2', '#334155', '#e2e8f0']}
        groupId="quan-jeans-vay"
        label="QUẦN JEANS & VÁY"
        subtitle="Jeans Suông · Chân Váy Kaki"
      />

      {/* Kids & Homewear Interactive Sign + Hanging Rack on Pastel South Wall (Images 7 & 8) */}
      <group position={[-22.3, 0, 27.32]}>
        <mesh position={[0, 1.56, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.018, 0.018, 3.1, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.2} />
        </mesh>
        {(['#f7c7da', '#d8b4fe', '#5ca9e6', '#fde047', '#86efac', '#fca5a5'] as const).map((col, idx) => (
          <mesh key={idx} position={[-1.25 + idx * 0.5, 1.24, 0]} castShadow>
            <boxGeometry args={[0.38, 0.54, 0.07]} />
            <meshStandardMaterial color={col} roughness={0.72} />
          </mesh>
        ))}
        <CanifaGroupSign
          position={[0, 2.28, -0.06]}
          rotationY={Math.PI}
          groupId="do-tre-em-homewear"
          label="TRẺ EM & HOMEWEAR"
          subtitle="Bộ Cotton Bé Trai/Gái · -40%"
          width={1.56}
          height={0.34}
        />
      </group>

      {/* =====================================================================
          9. ROUNDED 4-WAY OAK & BLACK-STEEL ACCESSORIES STAND (Bo tròn mềm mại!)
         ===================================================================== */}
      <group position={[-15.3, 0, 22.9]}>
        <mesh position={[0, 0.06, 0]} receiveShadow>
          <cylinderGeometry args={[0.56, 0.58, 0.12, 24]} />
          <meshStandardMaterial color="#25272d" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.68, 0]} castShadow>
          <cylinderGeometry args={[0.32, 0.34, 1.14, 20]} />
          <meshStandardMaterial color="#1f2127" metalness={0.45} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.28, 0]}>
          <cylinderGeometry args={[0.54, 0.54, 0.055, 24]} />
          <meshStandardMaterial color="#d4a36a" roughness={0.45} />
        </mesh>
        {/* Rounded colorful sock & basic apparel rolls around the circular stand */}
        {Array.from({ length: 8 }, (_, ai) => {
          const ang = (ai / 8) * Math.PI * 2;
          return (
            <mesh
              key={`sock-${ai}`}
              position={[Math.cos(ang) * 0.39, 0.84, Math.sin(ang) * 0.39]}
              rotation={[0, -ang, 0]}
            >
              <capsuleGeometry args={[0.065, 0.16, 6, 10]} />
              <meshStandardMaterial
                color={['#f8fafc', '#fecdd3', '#bae6fd', '#fde68a', '#cbd5e1', '#d8b4fe', '#86efac', '#1e293b'][ai]}
                roughness={0.82}
              />
            </mesh>
          );
        })}
      </group>

      {/* =====================================================================
          10. ROUNDED GLOSSY WHITE CHECKOUT COUNTER + ANIMATED STAFF + DYNAMIC 6-FRAME PHOTO WALL
         ===================================================================== */}
      <group position={[-17.8, 0, 25.85]}>
        {/* Rounded-end Pure White Glossy Main Counter Body */}
        <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 1.04, 0.96]} />
          <meshStandardMaterial color="#ffffff" roughness={0.22} metalness={0.05} envMap={env} envMapIntensity={0.65} />
        </mesh>
        {([-2.2, 2.2] as const).map((ex, ei) => (
          <mesh key={`cnt-cap-${ei}`} position={[ex, 0.52, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.48, 0.48, 1.04, 24]} />
            <meshStandardMaterial color="#ffffff" roughness={0.22} metalness={0.05} envMap={env} envMapIntensity={0.65} />
          </mesh>
        ))}
        {/* Soft Bullnose Warm Oak Countertop Rim */}
        <mesh position={[0, 1.055, 0]}>
          <boxGeometry args={[4.42, 0.04, 1.00]} />
          <meshStandardMaterial color="#efe8dc" roughness={0.32} />
        </mesh>
        {([-2.2, 2.2] as const).map((ex, ei) => (
          <mesh key={`cnt-top-${ei}`} position={[ex, 1.055, 0]}>
            <cylinderGeometry args={[0.50, 0.50, 0.04, 24]} />
            <meshStandardMaterial color="#efe8dc" roughness={0.32} />
          </mesh>
        ))}
        {/* Signature Red Brand Accent Strip wrapping Rounded Front Apron */}
        <mesh position={[0, 0.96, -0.49]}>
          <boxGeometry args={[4.42, 0.05, 0.025]} />
          <meshStandardMaterial color="#da1e28" roughness={0.3} />
        </mesh>
        {/* Dual Black POS Touchscreens facing Staff */}
        {([-1.15, 1.15] as const).map((px, pi) => (
          <group key={`pos-${pi}`} position={[px, 1.07, -0.04]}>
            <mesh position={[0, 0.10, 0]}>
              <cylinderGeometry args={[0.045, 0.065, 0.20, 12]} />
              <meshStandardMaterial color="#1f2126" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.24, 0.03]} rotation={[0.32, 0, 0]}>
              <boxGeometry args={[0.34, 0.24, 0.032]} />
              <meshStandardMaterial color="#151922" emissive="#2c537e" emissiveIntensity={0.65} roughness={0.2} />
            </mesh>
          </group>
        ))}
        {/* Stacked Vibrant Red CANIFA Shopping Bags ready on Counter */}
        {([-2.12, -1.94, 2.02, 2.18] as const).map((bx, bi) => (
          <mesh key={`bag-${bi}`} position={[bx, 1.21, -0.14]} rotation={[0, (bi % 2 === 0 ? 1 : -1) * 0.12, 0]}>
            <boxGeometry args={[0.16, 0.28, 0.10]} />
            <meshStandardMaterial color="#da1e28" roughness={0.48} />
          </mesh>
        ))}
      </group>

      {/* Animated CANIFA Sales Staff standing right behind Main Counter facing Customers! */}
      <CanifaSalesStaffNpc position={[-17.8, 0, 26.86]} rotationY={Math.PI} />

      {/* LIVELY ASYMMETRIC 6-FRAME EDITORIAL PHOTO GALLERY BEHIND MAIN COUNTER (6 100% DISTINCT UPLOADED PHOTOS — ZERO DUPLICATES!) */}
      <group position={[-17.8, 2.32, 27.76]} rotation={[0, Math.PI, 0]}>
        {/* Soft warm backlit feature wall backing panel */}
        <mesh position={[0, 0.04, -0.03]}>
          <boxGeometry args={[5.85, 2.42, 0.04]} />
          <meshStandardMaterial color="#f5efe8" roughness={0.55} />
        </mesh>
        {(
          [
            // 1. Hero Landscape Top-Left (CANIFA Family Sale)
            { x: -1.78, y: 0.46, w: 1.98, h: 1.06, frame: '#da1e28', tex: canifaSalePhotoTex },
            // 2. Tall Editorial Portrait Center (CANIFA Lookbook)
            { x: -0.02, y: 0.06, w: 1.32, h: 1.96, frame: '#ffffff', tex: canifaLookbookPhotoTex },
            // 3. Bright Lifestyle Landscape Top-Right (Fashion Lightbox)
            { x: 1.66, y: 0.56, w: 1.78, h: 0.94, frame: '#f3e7d6', tex: galleryPhoto3Tex },
            // 4. Chic Square Accent Bottom-Left (Accessories Look)
            { x: -2.18, y: -0.58, w: 1.18, h: 0.86, frame: '#8f99a6', tex: galleryPhoto4Tex },
            // 5. Sleek Vertical Accent Lower-Mid-Left (Collection Totem)
            { x: -1.14, y: -0.58, w: 0.72, h: 0.86, frame: '#da1e28', tex: galleryPhoto5Tex },
            // 6. Crisp Summer Campaign Card Bottom-Right (UV / Sunblock Collection)
            { x: 1.66, y: -0.48, w: 1.78, h: 0.96, frame: '#ffffff', tex: galleryPhoto6Tex }
          ] as const
        ).map((fr, fi) => (
          <group key={`gal-fr-${fi}`} position={[fr.x, fr.y, 0.03]}>
            {/* Floating frame shadow box */}
            <mesh castShadow>
              <boxGeometry args={[fr.w + 0.09, fr.h + 0.09, 0.055]} />
              <meshStandardMaterial color={fr.frame} roughness={0.30} metalness={0.12} />
            </mesh>
            {/* Distinct real uploaded photograph */}
            <mesh position={[0, 0, 0.032]}>
              <planeGeometry args={[fr.w, fr.h]} />
              <meshStandardMaterial
                map={fr.tex}
                color="#ffffff"
                emissive="#ffffff"
                emissiveMap={fr.tex}
                emissiveIntensity={0.24}
                roughness={0.28}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* =====================================================================
          11. REAL CANIFA PHOTOGRAPHY LIGHTBOXES ON WALLS & FITTING STOOL
         ===================================================================== */}
      {/* Large Framed Real CANIFA Campaign Photo on West Wall Upper Feature */}
      <group position={[-27.76, 2.66, 19.2]} rotation={[0, Math.PI / 2, 0]}>
        <mesh castShadow>
          <boxGeometry args={[2.86, 1.38, 0.06]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.036]}>
          <planeGeometry args={[2.74, 1.26]} />
          <meshStandardMaterial
            map={canifaSalePhotoTex}
            color="#ffffff"
            emissive="#ffffff"
            emissiveMap={canifaSalePhotoTex}
            emissiveIntensity={0.26}
            roughness={0.3}
          />
        </mesh>
      </group>

      {/* Cozy Red Leather/Velvet Rounded Fitting Stool beside the CANIFA SW Mirror Alcove */}
      <group position={[-24.6, 0, 24.45]}>
        <mesh
          position={[0, 0.23, 0]}
          geometry={getSharedPaddedDiskGeo(0.26, 0.40, 0.042, 22)}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#da1e28" roughness={0.46} metalness={0.04} />
        </mesh>
        <mesh position={[0, 0.025, 0]}>
          <cylinderGeometry args={[0.265, 0.275, 0.05, 20]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.84} roughness={0.22} />
        </mesh>
      </group>
    </group>
  );
}
