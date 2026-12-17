import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { mallTexture } from './AtriumArchitecture';
import {
  createRetailWoodMaps,
  RetailCeilingDownlightGrid,
  SoftContactShadow,
  useRetailLightingAlphaTextures
} from './ShopLightingAndMaterials';
import { getSharedPhotoTexture, getSubtlePlanterPatternTexture, PHOTO_ASSETS } from './mallTextures';
import { ShopSignboardBackPanel, ShopZoneInfoPlaque } from './ShopSignboardBackPanel';
import { liveCarState } from './carState';
import { liveScooterState } from './vinfastState';
import { liveCombatBus } from './combatState';
import {
  CAFE_SEATS,
  CAFE_TABLES,
  CAFE_TABLETOP_Y,
  HIGHLANDS_BOUNDS,
  HIGHLANDS_CENTER_SOFA,
  HIGHLANDS_SHIFT_X,
  cafeNpcIdForSeat,
  getCafeSeatById,
  liveCafeState,
  type CafeSeatSpec,
  type CafeTableSpec,
  type HighlandsChairStyle
} from './cafeState';
import { soundManager } from '../audio/soundManager';
import { KnockableShopFixture } from './KnockableShopFixture';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { DetailedPlanterFoliage } from './RealisticPlanterFoliage';

/* ============================================================================
   SHARED TEXTURES & PROCEDURAL HIGHLANDS GRAPHICS
   ============================================================================ */

let sharedOvalLogoTex: THREE.CanvasTexture | null = null;

export function getSharedHighlandsOvalLogoTexture(): THREE.CanvasTexture {
  if (sharedOvalLogoTex) return sharedOvalLogoTex;
  sharedOvalLogoTex = mallTexture(512, 320, (ctx) => {
    ctx.clearRect(0, 0, 512, 320);

    // Outer cream-gold border oval
    ctx.fillStyle = '#f6ead3';
    ctx.beginPath();
    ctx.ellipse(256, 160, 236, 144, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich Highlands burgundy inner oval
    ctx.fillStyle = '#a81f24';
    ctx.beginPath();
    ctx.ellipse(256, 160, 218, 128, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner thin cream oval ring
    ctx.strokeStyle = '#f6ead3';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(256, 160, 200, 112, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Coffee mountain & steaming phin crest at top
    ctx.fillStyle = '#f5dfb5';
    ctx.beginPath();
    ctx.moveTo(192, 114);
    ctx.quadraticCurveTo(256, 62, 320, 114);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a81f24';
    ctx.beginPath();
    ctx.arc(256, 108, 16, 0, Math.PI * 2);
    ctx.fill();

    // Bold HIGHLANDS wordmark
    ctx.fillStyle = '#fff9ec';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('HIGHLANDS', 256, 182);

    // COFFEE sub-wordmark
    ctx.fillStyle = '#f7d89c';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('C O F F E E', 256, 228);
  });
  return sharedOvalLogoTex;
}

function createSubwayTileTexture(): THREE.CanvasTexture {
  const tex = mallTexture(512, 256, (ctx) => {
    ctx.fillStyle = '#d6cab6';
    ctx.fillRect(0, 0, 512, 256);
    const cols = 8;
    const rows = 8;
    const w = 512 / cols;
    const h = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const ox = (r % 2) * (w * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = ((r * 7 + c * 13) % 3) * 3;
        ctx.fillStyle = `rgb(${244 - shade}, ${238 - shade}, ${226 - shade})`;
        ctx.fillRect(c * w + ox + 2, r * h + 2, w - 4, h - 4);
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2.2);
  return tex;
}

function createBarFrontGraphicTexture(variant: 0 | 1 | 2): THREE.CanvasTexture {
  return mallTexture(512, 256, (ctx) => {
    ctx.fillStyle = variant === 1 ? '#5b281c' : '#8e2324';
    ctx.fillRect(0, 0, 512, 256);

    // Subtle fluted wood vertical ribs
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let x = 0; x < 512; x += 24) {
      ctx.fillRect(x, 0, 4, 256);
    }

    // Warm cream frame
    ctx.strokeStyle = '#f0d8a8';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 484, 228);

    ctx.textAlign = 'center';
    if (variant === 0) {
      ctx.fillStyle = '#f7d89c';
      ctx.font = 'bold 46px Georgia, serif';
      ctx.fillText('100%', 256, 86);
      ctx.fillStyle = '#fff9ee';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('HẠT CÀ PHÊ THƯỢNG HẠNG', 256, 146);
      ctx.fillStyle = '#f5dfb5';
      ctx.font = '20px sans-serif';
      ctx.fillText('TUYỂN CHỌN TỪ CAO NGUYÊN VIỆT NAM', 256, 194);
    } else if (variant === 1) {
      ctx.fillStyle = '#f7d89c';
      ctx.font = 'bold 34px Georgia, serif';
      ctx.fillText('ROBUSTA + ARABICA', 256, 98);
      ctx.fillStyle = '#fff8ea';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('BÍ QUYẾT ĐỘC ĐÁO', 256, 152);
      ctx.fillStyle = '#e8c488';
      ctx.font = '20px sans-serif';
      ctx.fillText('ĐẬM ĐÀ HƯƠNG VỊ CÀ PHÊ VIỆT', 256, 198);
    } else {
      ctx.fillStyle = '#f7d89c';
      ctx.font = 'bold 38px Georgia, serif';
      ctx.fillText('PHA PHIN', 256, 96);
      ctx.fillStyle = '#fff9ee';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('TRUYỀN THỐNG', 256, 148);
      ctx.fillStyle = '#f5dfb5';
      ctx.font = '20px sans-serif';
      ctx.fillText('TINH HOA CÀ PHÊ CAO NGUYÊN', 256, 198);
    }
  });
}

function createOfficialMenuBoardTexture(panel: 0 | 1 | 2 | 3): THREE.CanvasTexture {
  return mallTexture(384, 512, (ctx) => {
    // Rich dark roasted-espresso menu board matching real Highlands illuminated menus
    ctx.fillStyle = '#1e1410';
    ctx.fillRect(0, 0, 384, 512);

    // Burgundy top header ribbon
    ctx.fillStyle = '#a81f24';
    ctx.fillRect(0, 0, 384, 78);
    ctx.fillStyle = '#f4d38c';
    ctx.fillRect(0, 74, 384, 5);

    const configs = [
      {
        title: 'CÀ PHÊ PHIN',
        rows: [
          ['PHIN SỮA ĐÁ', '29K · 39K · 45K'],
          ['PHIN ĐEN ĐÁ', '29K · 35K · 39K'],
          ['BẠC XỈU ĐÁ', '29K · 39K · 45K'],
          ['PHIN SỮA NÓNG', '29K · 39K']
        ],
        cupColor: '#7a4526'
      },
      {
        title: 'PHINDI · CÀ PHÊ',
        rows: [
          ['PHINDI HẠNH NHÂN', '45K · 49K · 55K'],
          ['PHINDI KEM SỮA', '45K · 49K · 55K'],
          ['PHINDI CHOCO', '45K · 49K · 55K'],
          ['CARAMEL MACCHIATO', '59K · 65K']
        ],
        cupColor: '#b57b4a'
      },
      {
        title: 'TRÀ HIGHLANDS',
        rows: [
          ['TRÀ SEN VÀNG', '45K · 55K · 65K'],
          ['TRÀ THẠCH ĐÀO', '45K · 55K · 65K'],
          ['TRÀ THẠCH VẢI', '45K · 55K · 65K'],
          ['TRÀ THANH ĐÀO', '45K · 55K · 65K']
        ],
        cupColor: '#d98f32'
      },
      {
        title: 'FREEZE & BÁNH',
        rows: [
          ['FREEZE TRÀ XANH', '55K · 65K · 69K'],
          ['COOKIES & CREAM', '55K · 65K · 69K'],
          ['CARAMEL FREEZE', '55K · 65K · 69K'],
          ['BÁNH MÌ QUE PATÊ', '19K · 25K']
        ],
        cupColor: '#5e9b47'
      }
    ][panel];

    ctx.fillStyle = '#fff9ec';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(configs.title, 192, 50);

    // Draw menu rows with stylized Highlands cup icons + red straws
    configs.rows.forEach(([name, price], i) => {
      const y = 132 + i * 92;
      // Subtle divider line
      if (i > 0) {
        ctx.fillStyle = 'rgba(244, 211, 140, 0.22)';
        ctx.fillRect(24, y - 42, 336, 2);
      }
      // Mini tapered drink cup graphic on right
      ctx.fillStyle = configs.cupColor;
      ctx.beginPath();
      ctx.moveTo(306, y - 22);
      ctx.lineTo(350, y - 22);
      ctx.lineTo(342, y + 28);
      ctx.lineTo(314, y + 28);
      ctx.closePath();
      ctx.fill();
      // White dome lid + red straw
      ctx.fillStyle = '#fff9ee';
      ctx.beginPath();
      ctx.arc(328, y - 22, 20, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#d91e28';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(328, y - 20);
      ctx.lineTo(338, y - 44);
      ctx.stroke();
      // Tiny burgundy oval emblem on cup
      ctx.fillStyle = '#a81f24';
      ctx.beginPath();
      ctx.ellipse(328, y + 4, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Item name & price
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff7e8';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(name, 26, y - 2);
      ctx.fillStyle = '#f4c868';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText(price, 26, y + 26);
    });
  });
}

function createFloralFabricTexture(): THREE.CanvasTexture {
  const tex = mallTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#e7dfd2';
    ctx.fillRect(0, 0, 256, 256);
    const motifs = [
      { x: 58, y: 64, c: '#a82a34' },
      { x: 184, y: 76, c: '#c95c38' },
      { x: 112, y: 158, c: '#356b48' },
      { x: 204, y: 196, c: '#a82a34' },
      { x: 46, y: 202, c: '#d28f3d' }
    ];
    motifs.forEach((m) => {
      ctx.fillStyle = '#3b6d4a';
      ctx.beginPath();
      ctx.ellipse(m.x - 18, m.y + 12, 16, 7, -0.4, 0, Math.PI * 2);
      ctx.ellipse(m.x + 18, m.y + 10, 16, 7, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = m.c;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(m.x + Math.cos(a) * 11, m.y + Math.sin(a) * 11, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f3d17c';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/* ============================================================================
   DETAILED 3D HIGHLANDS COFFEE CUP (Tapered Clear Cup + Layered Drink +
   Oval Burgundy/Cream Highlands Logo + Clear Dome Lid + Angled Red Straw!)
   ============================================================================ */

export function HighlandsDrinkCup3D({
  drinkColor = '#7a4526',
  layerColor,
  hasCream = false,
  position = [0, 0, 0],
  scale = 1
}: {
  drinkColor?: string;
  layerColor?: string;
  hasCream?: boolean;
  position?: [number, number, number];
  scale?: number;
}) {
  const logoTex = useMemo(() => getSharedHighlandsOvalLogoTexture(), []);

  return (
    <group position={position} scale={scale} name="highlands-drink-cup-3d">
      {/* Tapered clear plastic outer cup shell (base y=0 to y=0.145m) */}
      <mesh position={[0, 0.0725, 0]} castShadow>
        <cylinderGeometry args={[0.043, 0.030, 0.145, 20]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.26}
          roughness={0.08}
          metalness={0.04}
          clearcoat={1}
          depthWrite={false}
        />
      </mesh>

      {/* Main beverage liquid core */}
      <mesh position={[0, 0.068, 0]} castShadow>
        <cylinderGeometry args={[0.0395, 0.028, 0.13, 18]} />
        <meshStandardMaterial color={drinkColor} roughness={0.3} />
      </mesh>

      {/* Optional creamy bottom/top milk layer (Bạc Xỉu / PhinDi / Trà Sen Vàng) */}
      {layerColor && (
        <mesh position={[0, 0.118, 0]}>
          <cylinderGeometry args={[0.0398, 0.0375, 0.032, 18]} />
          <meshStandardMaterial color={layerColor} roughness={0.34} />
        </mesh>
      )}

      {/* Ice cubes or sculpted whipped cream swirl dome */}
      {hasCream ? (
        <group position={[0, 0.145, 0]}>
          <mesh position={[0, 0.008, 0]}>
            <sphereGeometry args={[0.036, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
            <meshStandardMaterial color="#fffaf0" roughness={0.44} />
          </mesh>
          <mesh position={[0, 0.032, 0]}>
            <coneGeometry args={[0.024, 0.034, 12]} />
            <meshStandardMaterial color="#fff7e8" roughness={0.42} />
          </mesh>
        </group>
      ) : (
        <group position={[0, 0.125, 0]}>
          {[
            [-0.014, 0.004, 0.01],
            [0.013, 0.007, -0.008],
            [0.002, 0.003, 0.015]
          ].map(([ix, iy, iz], idx) => (
            <mesh key={idx} position={[ix, iy, iz]} rotation={[0.4 * idx, 0.6 * idx, 0.3]}>
              <boxGeometry args={[0.017, 0.015, 0.016]} />
              <meshPhysicalMaterial color="#eef8ff" transparent opacity={0.62} roughness={0.1} />
            </mesh>
          ))}
        </group>
      )}

      {/* Signature curved oval Highlands Coffee emblem on front & back of cup */}
      <mesh position={[0, 0.074, 0.0375]} rotation={[-0.08, 0, 0]}>
        <planeGeometry args={[0.044, 0.028]} />
        <meshStandardMaterial map={logoTex} transparent alphaTest={0.2} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.074, -0.0375]} rotation={[0.08, Math.PI, 0]}>
        <planeGeometry args={[0.044, 0.028]} />
        <meshStandardMaterial map={logoTex} transparent alphaTest={0.2} roughness={0.35} />
      </mesh>

      {/* Crisp white rolled snap-lid rim */}
      <mesh position={[0, 0.146, 0]}>
        <cylinderGeometry args={[0.0455, 0.0445, 0.010, 20]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.24} />
      </mesh>

      {/* Clear dome lid */}
      <mesh position={[0, 0.150, 0]}>
        <sphereGeometry args={[0.0435, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.36}
          roughness={0.08}
          clearcoat={1}
          depthWrite={false}
        />
      </mesh>

      {/* Iconic Highlands Coffee Bright Red Angled Straw */}
      <mesh position={[0.008, 0.165, 0.004]} rotation={[0.08, 0, -0.15]} castShadow>
        <cylinderGeometry args={[0.0038, 0.0038, 0.175, 10]} />
        <meshStandardMaterial color="#d81b24" roughness={0.32} />
      </mesh>
    </group>
  );
}

/* ============================================================================
   VEHICLE INTRUSION CHECK FOR Ô 3 HIGHLANDS COFFEE
   ============================================================================ */

function getIntrudingHighlandsVehicle(): { active: boolean; x: number; z: number } {
  const carIn =
    liveCarState.x >= HIGHLANDS_BOUNDS.minX - 0.5 &&
    liveCarState.x <= HIGHLANDS_BOUNDS.maxX + 0.5 &&
    liveCarState.z >= HIGHLANDS_BOUNDS.minZ - 0.5 &&
    liveCarState.z <= HIGHLANDS_BOUNDS.maxZ + 0.5 &&
    Math.abs(liveCarState.speed) > 0.16;
  if (carIn) return { active: true, x: liveCarState.x, z: liveCarState.z };

  const scooterIn =
    liveScooterState.isRiding &&
    liveScooterState.x >= HIGHLANDS_BOUNDS.minX - 0.5 &&
    liveScooterState.x <= HIGHLANDS_BOUNDS.maxX + 0.5 &&
    liveScooterState.z >= HIGHLANDS_BOUNDS.minZ - 0.5 &&
    liveScooterState.z <= HIGHLANDS_BOUNDS.maxZ + 0.5 &&
    Math.abs(liveScooterState.speed) > 0.16;
  if (scooterIn) return { active: true, x: liveScooterState.x, z: liveScooterState.z };

  return { active: false, x: 0, z: 0 };
}

/* ============================================================================
   ACTIVE HIGHLANDS BARISTA BEHIND BAR COUNTER
   ============================================================================ */

function HighlandsBaristaActor({
  seed,
  position,
  rotationY = 0
}: {
  seed: number;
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
  const panicUntilRef = useRef(0);
  const appliedExprRef = useRef<ChibiExpression>('smile');
  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed,
        role: 'staff',
        shopId: 'accessories',
        propKind: 'cup_tray'
      }),
    [seed]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useFrame((state) => {
    const rig = rigRefs.current;
    if (!rig.torso || !rig.head) return;
    const t = state.clock.elapsedTime + (seed % 7);
    if (getIntrudingHighlandsVehicle().active) {
      panicUntilRef.current = state.clock.elapsedTime + 3.4;
    }
    const isPanicking = state.clock.elapsedTime < panicUntilRef.current;

    if (rig.faceMat) {
      const targetExpr: ChibiExpression = isPanicking ? 'surprised' : 'smile';
      if (appliedExprRef.current !== targetExpr) {
        appliedExprRef.current = targetExpr;
        rig.faceMat.map = exprTextures[targetExpr];
        rig.faceMat.needsUpdate = true;
      }
    }

    if (isPanicking) {
      rig.torso.rotation.x = 0.22 + Math.sin(t * 14) * 0.06;
      rig.head.rotation.y = Math.sin(t * 12) * 0.28;
      if (rig.leftArm && rig.rightArm && rig.leftForearm && rig.rightForearm) {
        rig.leftArm.rotation.set(-2.3 + Math.sin(t * 14) * 0.16, 0, -0.35);
        rig.rightArm.rotation.set(-2.3 - Math.sin(t * 14) * 0.16, 0, 0.35);
        rig.leftForearm.rotation.x = -0.62;
        rig.rightForearm.rotation.x = -0.62;
      }
    } else {
      rig.torso.rotation.x = 0;
      rig.torso.rotation.y = Math.sin(t * 1.4) * 0.14;
      rig.head.rotation.y = Math.sin(t * 1.1) * 0.22;
      if (rig.leftArm && rig.leftForearm) {
        rig.leftArm.rotation.set(-0.24, 0, 0.08);
        rig.leftForearm.rotation.x = -0.48;
      }
      if (rig.rightArm && rig.rightForearm) {
        rig.rightArm.rotation.set(-0.46 + Math.sin(t * 2.2) * 0.12, 0, -0.08);
        rig.rightForearm.rotation.x = -0.76;
      }
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <ChibiAvatar
        palette={palette}
        pose="standing"
        isStaff
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />
    </group>
  );
}

/* ============================================================================
   SEATED HIGHLANDS CUSTOMER NPC (SUPPORTS CHAIR-STEALING "CƯỚP GHẾ"!)
   When hit by the player (or vehicle intrudes), immediately panics, stands up,
   grabs their Highlands coffee cup off the table into their hand, and runs away,
   leaving the chair vacant so the player can immediately sit down!
   ============================================================================ */

function HighlandsSeatedCustomerNpc({
  seat,
  onCupGrabbed
}: {
  seat: CafeSeatSpec;
  onCupGrabbed: (seatId: string) => void;
}) {
  const cfg = seat.npcConfig!;
  const npcId = useMemo(() => cafeNpcIdForSeat(seat.id), [seat.id]);
  const rootRef = useRef<THREE.Group | null>(null);
  const [poseMode, setPoseMode] = useState<'seated' | 'standing'>('seated');
  const [holdingGrabbedCup, setHoldingGrabbedCup] = useState(false);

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

  const simRef = useRef({
    panicked: false,
    worldX: seat.worldX,
    worldZ: seat.worldZ,
    rotY: seat.facingYaw,
    vx: 0,
    vz: 0,
    runCycle: 0,
    fleeUntil: 0,
    lastHitProcessed: 0,
    appliedExpr: 'smile' as ChibiExpression
  });

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: cfg.seed,
        role: 'customer',
        gender: cfg.gender,
        hairStyle: cfg.hairStyle,
        propKind: 'none'
      }),
    [cfg.seed, cfg.gender, cfg.hairStyle]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useEffect(() => {
    return () => {
      liveCafeState.vacatedByPanicSeatIds.delete(seat.id);
      liveCafeState.npcCupGrabbedSeatIds.delete(seat.id);
    };
  }, [seat.id]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const sim = simRef.current;
    const rig = rigRefs.current;
    const root = rootRef.current;
    if (!root) return;

    // 1. Check chair-stealing combat strike from player ("Đánh" -> Cướp ghế!)
    const store = useGameStore.getState();
    const isTargeted =
      store.activeAngryNpcId === npcId || store.nearbyFightableNpcId === npcId;
    if (
      !sim.panicked &&
      isTargeted &&
      liveCombatBus.attackSeq > sim.lastHitProcessed &&
      (liveCombatBus.attackMove === 'punch' || liveCombatBus.attackMove === 'kick')
    ) {
      const elapsedAttack = performance.now() - liveCombatBus.attackStartedAtMs;
      if (elapsedAttack >= 110 && elapsedAttack <= liveCombatBus.attackDurationMs) {
        sim.lastHitProcessed = liveCombatBus.attackSeq;
        sim.panicked = true;
        liveCafeState.vacatedByPanicSeatIds.add(seat.id);
        liveCafeState.npcCupGrabbedSeatIds.add(seat.id);
        liveCafeState.version += 1;
        setPoseMode('standing');
        setHoldingGrabbedCup(true);
        onCupGrabbed(seat.id);
        soundManager.playPunchHit();
        soundManager.playCrowdPanicScream(cfg.gender === 'male', cfg.seed % 3);

        // Immediately exit combat mode & clear target so player sees "Ngồi" right away!
        store.exitCombatMode();
        if (store.nearbyFightableNpcId === npcId) {
          store.setNearbyFightableNpcId(null);
        }

        // Start running away cleanly out of Highlands Coffee into the open South/East concourse
        sim.worldX = seat.exitWorldX;
        sim.worldZ = seat.exitWorldZ;
        const fleeAngle = cfg.seed % 2 === 0 ? 0.35 : 1.15;
        sim.vx = Math.sin(fleeAngle) * 3.15;
        sim.vz = Math.cos(fleeAngle) * 3.15;
        sim.fleeUntil = t + 5.8;
      }
    }

    // 2. Check vehicle intrusion panic
    const veh = getIntrudingHighlandsVehicle();
    if (!sim.panicked && veh.active) {
      sim.panicked = true;
      liveCafeState.vacatedByPanicSeatIds.add(seat.id);
      liveCafeState.npcCupGrabbedSeatIds.add(seat.id);
      liveCafeState.version += 1;
      setPoseMode('standing');
      setHoldingGrabbedCup(true);
      onCupGrabbed(seat.id);
      soundManager.playCrowdPanicScream(cfg.gender === 'male', cfg.seed % 3);

      sim.worldX = seat.exitWorldX;
      sim.worldZ = seat.exitWorldZ;
      const awayX = sim.worldX - veh.x + 1.5;
      const awayZ = sim.worldZ - veh.z + 2.2;
      const len = Math.hypot(awayX, awayZ) || 1;
      sim.vx = (awayX / len) * 3.2;
      sim.vz = (awayZ / len) * 3.2;
      sim.fleeUntil = t + 5.5;
    }

    if (sim.panicked) {
      const stillRunning = t < sim.fleeUntil;
      if (stillRunning) {
        sim.worldX = THREE.MathUtils.clamp(sim.worldX + sim.vx * dt, -46.0, -24.0);
        sim.worldZ = THREE.MathUtils.clamp(sim.worldZ + sim.vz * dt, -26.5, -5.5);
        sim.runCycle += dt * 13.5;
        const targetYaw = Math.atan2(sim.vx, sim.vz);
        let diff = targetYaw - sim.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        sim.rotY += diff * Math.min(1, dt * 10);
      }

      root.position.set(
        sim.worldX,
        stillRunning ? Math.abs(Math.sin(sim.runCycle)) * 0.045 : 0,
        sim.worldZ
      );
      root.rotation.set(0, sim.rotY, 0);

      if (rig.faceMat && sim.appliedExpr !== 'surprised') {
        sim.appliedExpr = 'surprised';
        rig.faceMat.map = exprTextures.surprised;
        rig.faceMat.needsUpdate = true;
      }

      if (rig.torso && rig.head) {
        if (stillRunning) {
          const swing = Math.sin(sim.runCycle);
          rig.torso.rotation.set(0.22, 0, swing * 0.07);
          rig.head.rotation.set(-0.06, Math.sin(t * 7 + cfg.seed) * 0.24, 0);
          if (rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
            rig.leftLeg.rotation.set(swing * 0.72, 0, 0);
            rig.rightLeg.rotation.set(-swing * 0.72, 0, 0);
            rig.leftCalf.rotation.set(Math.max(0, -swing) * 0.9 + 0.12, 0, 0);
            rig.rightCalf.rotation.set(Math.max(0, swing) * 0.9 + 0.12, 0, 0);
          }
          if (rig.leftArm && rig.rightArm && rig.leftForearm && rig.rightForearm) {
            // Left arm flails in panic while right arm clutches the grabbed coffee cup upright!
            rig.leftArm.rotation.set(-2.15 + swing * 0.28, 0, -0.42);
            rig.leftForearm.rotation.set(-0.55, 0, 0);
            rig.rightArm.rotation.set(-0.48, 0.15, 0.14);
            rig.rightForearm.rotation.set(-1.05, 0, 0);
          }
        } else {
          // Safely outside cafe catching breath while still holding their coffee cup
          rig.torso.rotation.set(0.06 + Math.sin(t * 3.2) * 0.025, 0, 0);
          rig.head.rotation.set(0, Math.sin(t * 2.0 + cfg.seed) * 0.3, 0);
          if (rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
            rig.leftLeg.rotation.set(0, 0, 0);
            rig.rightLeg.rotation.set(0, 0, 0);
            rig.leftCalf.rotation.set(0, 0, 0);
            rig.rightCalf.rotation.set(0, 0, 0);
          }
          if (rig.leftArm && rig.rightArm && rig.leftForearm && rig.rightForearm) {
            rig.leftArm.rotation.set(-0.35, 0, -0.14);
            rig.leftForearm.rotation.set(-0.65, 0, 0);
            rig.rightArm.rotation.set(-0.42, 0.12, 0.12);
            rig.rightForearm.rotation.set(-0.98, 0, 0);
          }
        }
      }
      return;
    }

    // Calm seated chat posture inside chair — hands drift gently & slowly strictly ABOVE the y=0.75 café tabletop!
    root.position.set(seat.worldX, 0, seat.worldZ);
    root.rotation.set(0, seat.facingYaw, 0);
    if (!rig.torso || !rig.head) return;
    const ct = t + (cfg.seed % 13) * 1.29;
    const driftL = Math.sin(ct * 0.44 + 0.8) * 0.048 + Math.sin(ct * 0.26 + 1.9) * 0.032;
    const driftR = Math.sin(ct * 0.38 + 2.5) * 0.048 + Math.cos(ct * 0.24 + 0.6) * 0.032;
    rig.torso.rotation.x = -0.02 + Math.sin(ct * 0.95) * 0.014;
    rig.head.rotation.y = Math.sin(ct * 0.64) * 0.16;
    rig.head.rotation.x = 0.04 + Math.sin(ct * 0.88) * 0.022;
    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.set(-0.96 + driftL, 0.14 + driftR * 0.4, 0.16);
      rig.leftForearm.rotation.set(-1.08 + driftR * 0.5, 0, 0);
    }
    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.set(-0.96 + driftR, -0.14 - driftL * 0.4, -0.16);
      rig.rightForearm.rotation.set(-1.08 + driftL * 0.5, 0, 0);
    }
  });

  return (
    <group ref={rootRef} position={[seat.worldX, 0, seat.worldZ]} rotation={[0, seat.facingYaw, 0]}>
      <ChibiAvatar
        palette={palette}
        pose={poseMode}
        seatHeight={seat.seatHeight}
        seatedAtTable
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />
      {/* Coffee cup visibly clutched upright in the fleeing NPC's right hand! */}
      {holdingGrabbedCup && (
        <HighlandsDrinkCup3D
          drinkColor={cfg.drinkColor}
          layerColor={cfg.drinkLayerColor}
          hasCream={cfg.hasCream}
          position={[-0.21, 0.88, 0.24]}
          scale={0.96}
        />
      )}
    </group>
  );
}

/* ============================================================================
   DIVERSE HIGHLANDS COFFEE CHAIRS (Gently Rounded Backrests, Armrests & Cushions)
   ============================================================================ */

function createCafeRoundedBoxGeo(
  width: number,
  height: number,
  depth: number,
  radius = 0.03,
  bevel = 0.012
): THREE.ExtrudeGeometry {
  const r = Math.min(radius, width * 0.28, height * 0.28);
  const w = Math.max(0.01, width - bevel * 2);
  const h = Math.max(0.01, height - bevel * 2);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.008, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6
  });
  geo.center();
  return geo;
}

interface CafeRoundedChairGeos {
  woodSeat: THREE.ExtrudeGeometry;
  woodSlatTop: THREE.ExtrudeGeometry;
  woodSlatLow: THREE.ExtrudeGeometry;
  armchairSeat: THREE.ExtrudeGeometry;
  armchairBack: THREE.ExtrudeGeometry;
  armchairArm: THREE.ExtrudeGeometry;
  pillow: THREE.ExtrudeGeometry;
  banquetteSeat: THREE.ExtrudeGeometry;
  banquetteBack: THREE.ExtrudeGeometry;
  centerSofaSeat: THREE.ExtrudeGeometry;
  centerSofaBack: THREE.ExtrudeGeometry;
  centerSofaArm: THREE.ExtrudeGeometry;
  coffeeTableTop: THREE.ExtrudeGeometry;
}

function HighlandsChairMesh({
  style,
  floralTex,
  geos
}: {
  style: HighlandsChairStyle;
  floralTex: THREE.CanvasTexture;
  geos: CafeRoundedChairGeos;
}) {
  if (style === 'center_sofa') {
    // Rendered as part of the cohesive centerpiece cushioned sofa set
    return null;
  }

  if (style === 'banquette_chair') {
    // Softly rounded plush throw pillow resting flush on the red leather banquette cushion & backrest
    return (
      <group name="highlands-banquette-pillow" userData={{ occlusionExempt: true }}>
        <mesh geometry={geos.pillow} position={[0, 0.55, -0.21]} rotation={[0.14, 0.08, 0.05]} castShadow>
          <meshStandardMaterial map={floralTex} roughness={0.82} />
        </mesh>
      </group>
    );
  }

  if (style === 'wood_chair') {
    // Classic warm walnut café dining chair with softly rounded padded seat & curved backrest slats
    return (
      <group name="highlands-chair-wood" userData={{ occlusionExempt: true }}>
        {([-0.19, 0.19] as const).map((lx) =>
          ([-0.18, 0.18] as const).map((lz) => (
            <mesh key={`${lx}-${lz}`} position={[lx, 0.21, lz]} castShadow>
              <cylinderGeometry args={[0.018, 0.014, 0.42, 8]} />
              <meshStandardMaterial color="#4a2e1d" roughness={0.5} />
            </mesh>
          ))
        )}
        {/* Gently rounded padded espresso leather seat cushion (top surface exact y = 0.44m) */}
        <mesh geometry={geos.woodSeat} position={[0, 0.415, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#5e3422" roughness={0.72} />
        </mesh>
        {/* Twin backrest stiles + softly rounded dual wood slats on -Z so +Z faces table */}
        {([-0.19, 0.19] as const).map((sx, i) => (
          <mesh key={i} position={[sx, 0.62, -0.19]} rotation={[-0.08, 0, 0]} castShadow>
            <cylinderGeometry args={[0.017, 0.017, 0.44, 8]} />
            <meshStandardMaterial color="#4a2e1d" roughness={0.48} />
          </mesh>
        ))}
        <mesh geometry={geos.woodSlatTop} position={[0, 0.77, -0.21]} castShadow>
          <meshStandardMaterial color="#5c3823" roughness={0.48} />
        </mesh>
        <mesh geometry={geos.woodSlatLow} position={[0, 0.61, -0.20]} castShadow>
          <meshStandardMaterial color="#5c3823" roughness={0.48} />
        </mesh>
      </group>
    );
  }

  // Signature Highlands Lounge Armchairs: Crimson Red, Floral Print, or Charcoal Woven (softly rounded corners!)
  const fabricColor =
    style === 'red_armchair'
      ? '#9e1f27'
      : style === 'charcoal_armchair'
        ? '#45484f'
        : '#ffffff';

  return (
    <group name="highlands-chair-armchair" userData={{ occlusionExempt: true }}>
      {/* 4 solid tapered espresso wood legs */}
      {([-0.22, 0.22] as const).map((lx) =>
        ([-0.20, 0.20] as const).map((lz) => (
          <mesh key={`${lx}-${lz}`} position={[lx, 0.19, lz]} castShadow>
            <cylinderGeometry args={[0.02, 0.014, 0.38, 8]} />
            <meshStandardMaterial color="#2b1e17" roughness={0.5} />
          </mesh>
        ))
      )}
      {/* Thick plush softly-rounded armchair seat cushion (top surface exact y = 0.44m!) */}
      <mesh geometry={geos.armchairSeat} position={[0, 0.40, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color={fabricColor}
          map={style === 'floral_armchair' ? floralTex : undefined}
          roughness={0.82}
        />
      </mesh>
      {/* Contoured softly-rounded upholstered backrest on -Z */}
      <mesh geometry={geos.armchairBack} position={[0, 0.66, -0.21]} rotation={[-0.08, 0, 0]} castShadow>
        <meshStandardMaterial
          color={fabricColor}
          map={style === 'floral_armchair' ? floralTex : undefined}
          roughness={0.82}
        />
      </mesh>
      {/* Softly-rounded left & right padded armrests */}
      {([-0.24, 0.24] as const).map((ax, ai) => (
        <mesh
          key={ai}
          geometry={geos.armchairArm}
          position={[ax, 0.54, -0.02]}
          rotation={[0, Math.PI / 2, 0]}
          castShadow
        >
          <meshStandardMaterial
            color={fabricColor}
            map={style === 'floral_armchair' ? floralTex : undefined}
            roughness={0.82}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ============================================================================
   DIVERSE HIGHLANDS COFFEE TABLES (Round Wood, Round Marble, Square Wood)
   ============================================================================ */

function HighlandsTableMesh({
  table,
  grabbedSeats,
  geos
}: {
  table: CafeTableSpec;
  grabbedSeats: Set<string>;
  geos: CafeRoundedChairGeos;
}) {
  const placedOrder = useGameStore((s) =>
    s.tablePlacedCafeOrder && s.tablePlacedCafeOrder.tableId === table.id
      ? s.tablePlacedCafeOrder
      : null
  );
  const seatedCafeSeatId = useGameStore((s) => s.seatedCafeSeatId);
  const cafeDrinkAnimUntil = useGameStore((s) => s.cafeDrinkAnimUntil);
  const [isSippingPlacedCup, setIsSippingPlacedCup] = useState(false);

  useEffect(() => {
    if (!placedOrder || placedOrder.seatId !== seatedCafeSeatId) {
      setIsSippingPlacedCup(false);
      return;
    }
    const rem = cafeDrinkAnimUntil - performance.now();
    if (rem <= 0) {
      setIsSippingPlacedCup(false);
      return;
    }
    setIsSippingPlacedCup(true);
    const timer = window.setTimeout(() => setIsSippingPlacedCup(false), Math.max(80, rem));
    return () => window.clearTimeout(timer);
  }, [cafeDrinkAnimUntil, placedOrder, seatedCafeSeatId]);

  const placedSeat = placedOrder ? getCafeSeatById(placedOrder.seatId) : null;
  const orderDx = placedSeat ? placedSeat.tablePlaceWorldX - table.worldX : 0;
  const orderDz = placedSeat ? placedSeat.tablePlaceWorldZ - table.worldZ : 0.14;
  const topY = table.tabletopY ?? CAFE_TABLETOP_Y;

  // Find seated NPCs belonging to this table whose cup hasn't been grabbed yet
  const tableNpcSeats = useMemo(
    () => CAFE_SEATS.filter((s) => s.tableId === table.id && s.initiallyOccupiedByNpc && s.npcConfig),
    [table.id]
  );

  return (
    <group>
      {table.tableStyle === 'sofa_coffee_table' ? (
        <group name="highlands-center-coffee-table">
          {/* 4 tapered dark-walnut coffee table legs */}
          {([-0.58, 0.58] as const).map((lx) =>
            ([-0.26, 0.26] as const).map((lz) => (
              <mesh key={`${lx}-${lz}`} position={[lx, 0.23, lz]} castShadow>
                <cylinderGeometry args={[0.024, 0.017, 0.46, 10]} />
                <meshStandardMaterial color="#3b2316" roughness={0.44} />
              </mesh>
            ))
          )}
          {/* Warm walnut lower apron & slatted magazine shelf */}
          <mesh position={[0, 0.45, 0]} castShadow>
            <boxGeometry args={[1.24, 0.05, 0.58]} />
            <meshStandardMaterial color="#4a2b1a" roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.16, 0]} receiveShadow>
            <boxGeometry args={[1.08, 0.024, 0.42]} />
            <meshStandardMaterial color="#5c3621" roughness={0.54} />
          </mesh>
          {/* Rounded-corner Carrara marble coffee tabletop (surface at y = 0.52m) */}
          <mesh
            geometry={geos.coffeeTableTop}
            position={[0, topY - 0.02, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color="#faf7f2" roughness={0.18} metalness={0.05} />
          </mesh>
          {/* Decorative brass tray + ceramic bud vase with green botanical sprig */}
          <mesh position={[0, topY + 0.008, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.13, 0.014, 20]} />
            <meshStandardMaterial color="#c99c52" metalness={0.78} roughness={0.28} />
          </mesh>
          <mesh position={[-0.03, topY + 0.068, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.042, 0.11, 14]} />
            <meshStandardMaterial color="#f5efe6" roughness={0.22} />
          </mesh>
          <mesh position={[-0.03, topY + 0.14, 0]}>
            <sphereGeometry args={[0.048, 10, 8]} />
            <meshStandardMaterial color="#4d7c42" roughness={0.68} />
          </mesh>
          <mesh position={[0.055, topY + 0.032, 0.02]} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 0.042, 12]} />
            <meshStandardMaterial color="#a81f24" roughness={0.35} />
          </mesh>
        </group>
      ) : (
        <>
          {/* Weighted metallic-grey cast-iron pedestal base */}
          <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.25, 0.28, 0.05, 18]} />
            <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.78} />
          </mesh>
          <mesh position={[0, 0.37, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.046, 0.69, 12]} />
            <meshStandardMaterial color="#9aa4b2" roughness={0.26} metalness={0.8} />
          </mesh>

          {/* Tabletop surface at exact CAFE_TABLETOP_Y = 0.73m — high contrast against warm honey-oak floor! */}
          {table.tableStyle === 'square_wood' ? (
            <group>
              <mesh position={[0, topY - 0.018, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.74, 0.036, 0.74]} />
                <meshStandardMaterial color="#2f1b13" roughness={0.34} metalness={0.08} />
              </mesh>
              <mesh position={[0, topY - 0.018, 0]}>
                <boxGeometry args={[0.76, 0.016, 0.76]} />
                <meshStandardMaterial color="#b9904c" roughness={0.32} metalness={0.76} />
              </mesh>
            </group>
          ) : table.tableStyle === 'round_marble' ? (
            <group>
              <mesh position={[0, topY - 0.018, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[table.tableRadius, table.tableRadius, 0.034, 24]} />
                <meshStandardMaterial color="#faf8f5" roughness={0.18} metalness={0.06} />
              </mesh>
              {/* Crisp dark espresso/matte-black outer edge rim for sharp contrast */}
              <mesh position={[0, topY - 0.018, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[table.tableRadius, 0.011, 8, 28]} />
                <meshStandardMaterial color="#241b17" roughness={0.36} metalness={0.45} />
              </mesh>
            </group>
          ) : (
            <group>
              <mesh position={[0, topY - 0.018, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[table.tableRadius, table.tableRadius, 0.036, 24]} />
                <meshStandardMaterial color="#3a2218" roughness={0.34} metalness={0.08} />
              </mesh>
              {/* Warm champagne-brass trim rim */}
              <mesh position={[0, topY - 0.018, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[table.tableRadius, 0.010, 8, 28]} />
                <meshStandardMaterial color="#c99c52" roughness={0.32} metalness={0.76} />
              </mesh>
            </group>
          )}
        </>
      )}

      {/* Seated NPC's own Highlands coffee cup on table — vanishes the moment NPC grabs it and runs! */}
      {tableNpcSeats.map((s) => {
        if (grabbedSeats.has(s.id) || liveCafeState.npcCupGrabbedSeatIds.has(s.id)) return null;
        const cfg = s.npcConfig!;
        return (
          <HighlandsDrinkCup3D
            key={s.id}
            drinkColor={cfg.drinkColor}
            layerColor={cfg.drinkLayerColor}
            hasCream={cfg.hasCream}
            position={[
              s.tablePlaceWorldX - table.worldX,
              topY,
              s.tablePlaceWorldZ - table.worldZ
            ]}
          />
        );
      })}

      {/* Player's placed Highlands Coffee order on tabletop (cup hides while actively lifted to sip so it never duplicates!) */}
      {placedOrder && (
        <group position={[orderDx, topY, orderDz]} name="player-placed-cafe-order">
          {!isSippingPlacedCup && (
            <HighlandsDrinkCup3D
              drinkColor={placedOrder.drinkColor}
              layerColor={placedOrder.drinkLayerColor}
              hasCream={placedOrder.drinkHasCream}
              position={[-0.075, 0, 0]}
            />
          )}
          {placedOrder.hasSnack && (
            <group position={[0.10, 0, 0.02]}>
              <mesh position={[0, 0.009, 0]} castShadow>
                <cylinderGeometry args={[0.088, 0.074, 0.018, 16]} />
                <meshStandardMaterial color="#fffdf9" roughness={0.32} />
              </mesh>
              {placedOrder.snackKind === 'banhmi' ? (
                <mesh position={[0, 0.032, 0]} rotation={[0, 0.4, Math.PI / 2]} castShadow>
                  <capsuleGeometry args={[0.022, 0.12, 6, 10]} />
                  <meshStandardMaterial color="#d49348" roughness={0.58} />
                </mesh>
              ) : placedOrder.snackKind === 'sunflower' ? (
                <mesh position={[0, 0.024, 0]} castShadow>
                  <sphereGeometry args={[0.062, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
                  <meshStandardMaterial color="#3b3632" roughness={0.78} />
                </mesh>
              ) : (
                <mesh position={[0, 0.042, 0]} castShadow>
                  <boxGeometry args={[0.09, 0.052, 0.072]} />
                  <meshStandardMaterial color={placedOrder.snackColor ?? '#d99652'} roughness={0.48} />
                </mesh>
              )}
            </group>
          )}
        </group>
      )}
    </group>
  );
}

/* ============================================================================
   LOW MATTE-BLACK HIGHLANDS GREENERY PLANTER DIVIDER
   ============================================================================ */

function HighlandsBlackPlanter({
  position,
  rotY = 0,
  length = 2.05
}: {
  position: [number, number, number];
  rotY?: number;
  length?: number;
}) {
  const seedOffset = Math.round(Math.abs(position[0] * 13 + position[2] * 7)) + 11;
  const planterPatternTex = useMemo(() => getSubtlePlanterPatternTexture(2, 1), []);
  return (
    <group position={position} rotation={[0, rotY, 0]} name="highlands-open-planter">
      {/* Low sleek metallic-grey steel planter trough */}
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.48, 0.42]} />
        <meshStandardMaterial map={planterPatternTex} color="#8f99a6" roughness={0.3} metalness={0.74} />
      </mesh>
      {/* Subtle warm oak top lip trim */}
      <mesh position={[0, 0.485, 0]}>
        <boxGeometry args={[length + 0.025, 0.028, 0.44]} />
        <meshStandardMaterial color="#6e472b" roughness={0.54} />
      </mesh>
      {/* Rich dark black organic soil bed under plant stems */}
      <mesh position={[0, 0.488, 0]} receiveShadow>
        <boxGeometry args={[length - 0.06, 0.032, 0.35]} />
        <meshStandardMaterial color="#17110c" roughness={0.96} />
      </mesh>
      {/* Lifelike multi-layered botanical foliage (stems, arched broad leaves, spear fronds & pebbles) */}
      <DetailedPlanterFoliage
        length={length}
        width={0.32}
        soilY={0.50}
        heightScale={1.08}
        seedOffset={seedOffset}
      />
    </group>
  );
}

/* ============================================================================
   MAIN 1:1 WORLD-SPACE HIGHLANDS COFFEE INTERIOR (Ô 3: X ∈ [-46.5,-31.5], Z ∈ [-28,-13])
   ============================================================================ */

export function HighlandsDetailedInterior({ env }: { env?: THREE.Texture | null }) {
  const [grabbedSeats, setGrabbedSeats] = useState<Set<string>>(() => new Set());
  const handleCupGrabbed = (seatId: string) => {
    setGrabbedSeats((prev) => {
      if (prev.has(seatId)) return prev;
      const next = new Set(prev);
      next.add(seatId);
      return next;
    });
  };

  const { downConeAlpha, softRadialAlpha } = useRetailLightingAlphaTextures();
  const ovalLogoTex = useMemo(() => getSharedHighlandsOvalLogoTexture(), []);
  const subwayTileTex = useMemo(() => createSubwayTileTexture(), []);
  const floralTex = useMemo(() => createFloralFabricTexture(), []);
  const muralPhotoTex = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.highlandsCoffee), []);

  const barPanel0 = useMemo(() => createBarFrontGraphicTexture(0), []);
  const barPanel1 = useMemo(() => createBarFrontGraphicTexture(1), []);
  const barPanel2 = useMemo(() => createBarFrontGraphicTexture(2), []);

  const menuBoard0 = useMemo(() => createOfficialMenuBoardTexture(0), []);
  const menuBoard1 = useMemo(() => createOfficialMenuBoardTexture(1), []);
  const menuBoard2 = useMemo(() => createOfficialMenuBoardTexture(2), []);
  const menuBoard3 = useMemo(() => createOfficialMenuBoardTexture(3), []);

  const oakFloorMaps = useMemo(
    () =>
      createRetailWoodMaps({
        tones: ['#d4ab7c', '#c89c6a', '#ba8d5b'],
        grainDark: '#7a5632',
        grainLight: '#e3c095',
        repeatX: 1,
        repeatY: 1
      }),
    []
  );

  // Rounded SE-corner floor deck geometry (15m × 15m with wide R = 4.2m rounded corner at SE!)
  const roundedFloorGeo = useMemo(() => {
    const W = 15.0;
    const D = 15.0;
    const R = HIGHLANDS_BOUNDS.cornerRadius; // 4.2m smooth open corner
    // Shape coords: sx = worldX - minX (0..15), sy = maxZ - worldZ (0..15; sy=0 is South edge Z=-13, sx=15 is East edge X=-31.5)
    // With rotation.x = -Math.PI/2 and position [minX, y, maxZ]: (sx, sy) -> world (minX + sx, y, maxZ - sy)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); // SW corner (-46.5, -13.0)
    shape.lineTo(W - R, 0); // South edge up to curve start (-35.7, -13.0)
    shape.absarc(W - R, R, R, -Math.PI / 2, 0, false); // Wide R=4.2m rounded SE corner!
    shape.lineTo(W, D); // East edge up to NE (-31.5, -28.0)
    shape.lineTo(0, D); // North wall (-46.5, -28.0)
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape, 28);
    // Normalize UVs cleanly across 15m × 15m for oak wood planks
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / 3.0, pos.getY(i) / 3.0);
    }
    uv.needsUpdate = true;
    return geo;
  }, []);

  // Curved cream architectural soffit fascia band floating cleanly at y = 3.72m around the open South + SE arc + East edges
  const roundedSoffitGeo = useMemo(() => {
    const W = 15.0;
    const D = 15.0;
    const R = HIGHLANDS_BOUNDS.cornerRadius;
    const bandW = 1.25;

    const outer = new THREE.Shape();
    outer.moveTo(0, 0);
    outer.lineTo(W - R, 0);
    outer.absarc(W - R, R, R, -Math.PI / 2, 0, false);
    outer.lineTo(W, D);
    outer.lineTo(W - bandW, D);
    outer.lineTo(W - bandW, R);
    outer.absarc(W - R, R, R - bandW, 0, -Math.PI / 2, true);
    outer.lineTo(0, bandW);
    outer.closePath();

    return new THREE.ExtrudeGeometry(outer, {
      depth: 0.52,
      bevelEnabled: false,
      curveSegments: 28
    });
  }, []);

  // Cached softly-rounded geometries for all café chairs, banquette & center plush sofas
  const chairGeos = useMemo<CafeRoundedChairGeos>(
    () => ({
      woodSeat: createCafeRoundedBoxGeo(0.44, 0.052, 0.42, 0.028, 0.01),
      woodSlatTop: createCafeRoundedBoxGeo(0.42, 0.092, 0.034, 0.026, 0.008),
      woodSlatLow: createCafeRoundedBoxGeo(0.40, 0.062, 0.030, 0.02, 0.007),
      armchairSeat: createCafeRoundedBoxGeo(0.50, 0.082, 0.48, 0.032, 0.012),
      armchairBack: createCafeRoundedBoxGeo(0.52, 0.46, 0.09, 0.055, 0.016),
      armchairArm: createCafeRoundedBoxGeo(0.44, 0.22, 0.072, 0.045, 0.014),
      pillow: createCafeRoundedBoxGeo(0.30, 0.26, 0.11, 0.065, 0.022),
      banquetteSeat: createCafeRoundedBoxGeo(7.55, 0.085, 0.68, 0.032, 0.015),
      banquetteBack: createCafeRoundedBoxGeo(7.55, 0.80, 0.15, 0.058, 0.02),
      centerSofaSeat: createCafeRoundedBoxGeo(1.44, 0.15, 0.62, 0.048, 0.018),
      centerSofaBack: createCafeRoundedBoxGeo(1.50, 0.48, 0.16, 0.068, 0.022),
      centerSofaArm: createCafeRoundedBoxGeo(0.72, 0.34, 0.14, 0.058, 0.02),
      coffeeTableTop: createCafeRoundedBoxGeo(1.38, 0.72, 0.044, 0.07, 0.01)
    }),
    []
  );

  useEffect(() => {
    oakFloorMaps.colorMap.repeat.set(1, 1);
    oakFloorMaps.bumpMap.repeat.set(1, 1);
    return () => {
      subwayTileTex.dispose();
      floralTex.dispose();
      barPanel0.dispose();
      barPanel1.dispose();
      barPanel2.dispose();
      menuBoard0.dispose();
      menuBoard1.dispose();
      menuBoard2.dispose();
      menuBoard3.dispose();
      oakFloorMaps.colorMap.dispose();
      oakFloorMaps.bumpMap.dispose();
      roundedFloorGeo.dispose();
      roundedSoffitGeo.dispose();
      Object.values(chairGeos).forEach((g) => g.dispose());
    };
  }, [
    subwayTileTex,
    floralTex,
    barPanel0,
    barPanel1,
    barPanel2,
    menuBoard0,
    menuBoard1,
    menuBoard2,
    menuBoard3,
    oakFloorMaps,
    roundedFloorGeo,
    roundedSoffitGeo,
    chairGeos
  ]);

  const occupiedSeats = useMemo(
    () => CAFE_SEATS.filter((s) => s.initiallyOccupiedByNpc && s.npcConfig),
    []
  );

  return (
    <group name="highlands-coffee-detailed-world-1to1">
      <group position={[HIGHLANDS_SHIFT_X, 0, 0]}>
      {/* =====================================================================
          1. ROUNDED SE-CORNER HONEY-OAK FLOOR DECK (NO WALLS/GLASS/COLUMNS ON OPEN SOUTH & EAST!)
         ===================================================================== */}
      <mesh
        geometry={roundedFloorGeo}
        position={[HIGHLANDS_BOUNDS.minX - HIGHLANDS_SHIFT_X, 0.012, HIGHLANDS_BOUNDS.maxZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <meshStandardMaterial
          map={oakFloorMaps.colorMap}
          bumpMap={oakFloorMaps.bumpMap}
          bumpScale={0.012}
          roughness={0.54}
          metalness={0.05}
          envMap={env ?? null}
          envMapIntensity={0.42}
        />
      </mesh>
      {/* Subtle dark stone bar-zone work floor behind counter */}
      <mesh position={[-39.0, 0.015, -26.25]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12.8, 3.2]} />
        <meshStandardMaterial color="#3b312a" roughness={0.62} />
      </mesh>

      {/* Soft contact shadows under bar counter & banquette */}
      <SoftContactShadow position={[-39.0, 0.014, -24.75]} width={10.8} depth={1.45} opacity={0.34} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-45.88, 0.014, -19.0]} width={1.05} depth={7.8} opacity={0.30} alphaMap={softRadialAlpha} />

      {/* =====================================================================
          2. CURVED FLOATING CEILING SOFFIT + ILLUMINATED 3D HIGHLANDS SIGNAGE
             + ANGLED WALNUT CHEVRON CEILING SLATS + 5 WOVEN RATTAN PENDANTS
         ===================================================================== */}
      {/* Floating cream curved soffit fascia at y=3.68m..4.20m — curving INWARD into the shop & covering South + SE curve + full East cafe edge! */}
      <mesh
        geometry={roundedSoffitGeo}
        position={[HIGHLANDS_BOUNDS.minX - HIGHLANDS_SHIFT_X, 3.68, HIGHLANDS_BOUNDS.maxZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        castShadow
      >
        <meshStandardMaterial color="#f5efe4" roughness={0.34} />
      </mesh>
      {/* Warm espresso trim band beneath the inward-curved cream soffit (y=3.61m..3.68m) */}
      <mesh
        geometry={roundedSoffitGeo}
        position={[HIGHLANDS_BOUNDS.minX - HIGHLANDS_SHIFT_X, 3.61, HIGHLANDS_BOUNDS.maxZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[1, 1, 0.14]}
      >
        <meshStandardMaterial color="#6e2a1f" roughness={0.44} />
      </mesh>

      {/* Illuminated 3D "HIGHLANDS COFFEE" Signboard — South Facade directly facing Hyundai Tucson Car-Showcase Hall! */}
      <group position={[-40.4, 3.96, -12.90]} name="highlands-car-hall-signboard">
        {/* Cream-gold outer border */}
        <mesh castShadow>
          <boxGeometry args={[9.4, 0.98, 0.14]} />
          <meshStandardMaterial color="#f4d89c" roughness={0.32} metalness={0.35} />
        </mesh>
        {/* Signature Highlands crimson-burgundy fascia panel */}
        <mesh position={[0, 0, 0.04]}>
          <boxGeometry args={[9.18, 0.84, 0.10]} />
          <meshStandardMaterial
            color="#a21c22"
            emissive="#6e1116"
            emissiveIntensity={0.45}
            roughness={0.30}
          />
        </mesh>
        {/* Illuminated Oval HIGHLANDS Emblem on left side of car-hall signboard */}
        <mesh position={[-3.62, 0, 0.105]}>
          <planeGeometry args={[1.18, 0.74]} />
          <meshStandardMaterial
            map={ovalLogoTex}
            emissive="#ffffff"
            emissiveMap={ovalLogoTex}
            emissiveIntensity={0.42}
            transparent
            alphaTest={0.18}
            roughness={0.3}
          />
        </mesh>
        <Text
          position={[0.55, 0.11, 0.108]}
          fontSize={0.50}
          fontWeight={800}
          letterSpacing={0.07}
          color="#fff9ec"
          outlineWidth={0.014}
          outlineColor="#590d11"
          anchorX="center"
          anchorY="middle"
        >
          HIGHLANDS COFFEE
        </Text>
        <Text
          position={[0.55, -0.24, 0.108]}
          fontSize={0.16}
          fontWeight={700}
          letterSpacing={0.12}
          color="#f7d89c"
          anchorX="center"
          anchorY="middle"
        >
          CÀ PHÊ PHIN · TRÀ · FREEZE · BÁNH MÌ
        </Text>
        {/* Back face (facing into cafe): Blended photographic illustration + shop name */}
        <ShopSignboardBackPanel
          photoUrl={PHOTO_ASSETS.highlandsCoffee}
          shopName="HIGHLANDS COFFEE"
          subtitle="CÀ PHÊ PHIN · TRÀ SEN VÀNG · FREEZE · BÁNH NGỌT"
          width={9.18}
          height={0.84}
          position={[0, 0, -0.078]}
          accentColor="#f7d89c"
          tintColor="#2c0b0e"
        />
      </group>
      {/* Illuminated 3D "HIGHLANDS COFFEE" Signage — East Open Concourse Facade flush on the newly-inward curved ceiling box */}
      <group position={[-31.42, 3.94, -22.5]} rotation={[0, Math.PI / 2, 0]}>
        <mesh castShadow>
          <boxGeometry args={[7.6, 0.86, 0.12]} />
          <meshStandardMaterial color="#f4d89c" roughness={0.32} metalness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.035]}>
          <boxGeometry args={[7.4, 0.72, 0.08]} />
          <meshStandardMaterial color="#a21c22" emissive="#6e1116" emissiveIntensity={0.45} roughness={0.30} />
        </mesh>
        <Text
          position={[0, 0.08, 0.09]}
          fontSize={0.44}
          fontWeight={800}
          letterSpacing={0.07}
          color="#fff9ec"
          outlineWidth={0.014}
          outlineColor="#590d11"
          anchorX="center"
          anchorY="middle"
        >
          HIGHLANDS COFFEE
        </Text>
        <Text
          position={[0, -0.21, 0.09]}
          fontSize={0.14}
          fontWeight={700}
          letterSpacing={0.10}
          color="#f7d89c"
          anchorX="center"
          anchorY="middle"
        >
          PHIN SỮA ĐÁ · TRÀ SEN VÀNG · FREEZE
        </Text>
        {/* Back face (facing West into cafe): Blended photographic illustration + shop name */}
        <ShopSignboardBackPanel
          photoUrl={PHOTO_ASSETS.highlandsCoffee}
          shopName="HIGHLANDS COFFEE"
          subtitle="PHIN SỮA ĐÁ · TRÀ SEN VÀNG · FREEZE"
          width={7.4}
          height={0.72}
          position={[0, 0, -0.068]}
          accentColor="#f7d89c"
          tintColor="#2c0b0e"
        />
      </group>
      {/* Signature Curved SE-Corner 45° Illuminated Oval HIGHLANDS COFFEE Emblem */}
      <group position={[-32.72, 3.94, -14.22]} rotation={[0, Math.PI / 4, 0]}>
        <mesh>
          <planeGeometry args={[1.38, 0.86]} />
          <meshStandardMaterial
            map={ovalLogoTex}
            emissive="#ffffff"
            emissiveMap={ovalLogoTex}
            emissiveIntensity={0.45}
            transparent
            alphaTest={0.18}
            roughness={0.3}
          />
        </mesh>
      </group>

      {/* Angled Walnut Chevron Ceiling Slats & Warm Linear LED Strips */}
      <group position={[-39.6, 4.18, -21.0]} name="highlands-chevron-ceiling">
        {Array.from({ length: 11 }, (_, i) => -5.5 + i * 1.1).map((cx, idx) => (
          <group key={idx} position={[cx, 0, 0]}>
            <mesh position={[0, 0, -2.2]} rotation={[0, 0.34, 0]}>
              <boxGeometry args={[0.14, 0.16, 4.8]} />
              <meshStandardMaterial color="#593520" roughness={0.56} />
            </mesh>
            <mesh position={[0, 0, 2.2]} rotation={[0, -0.34, 0]}>
              <boxGeometry args={[0.14, 0.16, 4.8]} />
              <meshStandardMaterial color="#593520" roughness={0.56} />
            </mesh>
          </group>
        ))}
        {/* 3 Warm Linear LED Ceiling Light Bars */}
        {([-3.2, 0, 3.2] as const).map((lz, li) => (
          <mesh key={li} position={[0, -0.07, lz]}>
            <boxGeometry args={[10.4, 0.035, 0.09]} />
            <meshStandardMaterial color="#fff8e8" emissive="#ffd993" emissiveIntensity={1.6} />
          </mesh>
        ))}
      </group>

      {/* 5 Handwoven Bamboo/Rattan Pendant Lamps suspended above the Ordering Bar */}
      {([-43.0, -41.0, -39.0, -37.0, -35.0] as const).map((lx, li) => (
        <group key={li} position={[lx, 2.95, -24.55]} name={`highlands-rattan-lamp-${li}`}>
          <mesh position={[0, 0.62, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 1.24, 6]} />
            <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.78} />
          </mesh>
          {/* Woven bamboo bell shade */}
          <mesh position={[0, 0, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.24, 0.28, 16, 1, true]} />
            <meshStandardMaterial color="#c9975a" roughness={0.82} side={THREE.DoubleSide} />
          </mesh>
          {/* Accent bamboo weave rings */}
          <mesh position={[0, -0.13, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.24, 0.012, 8, 20]} />
            <meshStandardMaterial color="#8f5d2d" roughness={0.78} />
          </mesh>
          {/* Warm Edison filament bulb */}
          <mesh position={[0, -0.06, 0]}>
            <sphereGeometry args={[0.055, 10, 10]} />
            <meshStandardMaterial color="#fff9e2" emissive="#ffcf75" emissiveIntensity={2.2} />
          </mesh>
        </group>
      ))}

      <RetailCeilingDownlightGrid
        positions={[
          [-44.3, -21.2],
          [-44.3, -16.8],
          [-40.4, -20.5],
          [-40.4, -16.2],
          [-35.8, -21.2],
          [-35.6, -17.3],
          [-39.0, -24.75]
        ]}
        ceilingY={3.85}
        coneAlpha={downConeAlpha}
        poolAlpha={softRadialAlpha}
        coneColor="#ffe6bd"
        bezelColor="#949eab"
        coneOpacity={0.07}
        coneLength={2.5}
      />

      {/* =====================================================================
          3. LOW METALLIC-GREY PLANTER DIVIDERS BORDERING OPEN SOUTH, SE ARC & EAST
         ===================================================================== */}
      <HighlandsBlackPlanter position={[-44.5, 0, -13.15]} length={2.1} />
      <HighlandsBlackPlanter position={[-39.7, 0, -13.15]} length={2.1} />
      <HighlandsBlackPlanter position={[-32.9, 0, -14.2]} rotY={Math.PI / 4} length={1.85} />
      <HighlandsBlackPlanter position={[-31.68, 0, -21.2]} rotY={Math.PI / 2} length={2.1} />
      <HighlandsBlackPlanter position={[-31.68, 0, -25.8]} rotY={Math.PI / 2} length={2.1} />

      {/* =====================================================================
          4. EXACT-FIT NORTH BACKBAR BACKING (MATCHING BACKBAR WIDTH 11.8m) + REAR PHOTO POSTER
         ===================================================================== */}
      <mesh position={[-39.0, 2.02, -27.92]} receiveShadow>
        <boxGeometry args={[11.8, 4.04, 0.22]} />
        <meshStandardMaterial map={subwayTileTex} roughness={0.48} />
      </mesh>
      {/* Real Highlands Coffee Photo Poster covering the North exterior back of the backbar cabinet */}
      <mesh position={[-39.0, 2.02, -28.045]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[11.68, 3.92]} />
        <meshStandardMaterial map={muralPhotoTex} color="#fffdf9" roughness={0.44} metalness={0.04} />
      </mesh>
      {/* Upper roasted-walnut fascia backing the illuminated menu lightboxes */}
      <mesh position={[-39.0, 3.16, -27.76]}>
        <boxGeometry args={[11.4, 1.68, 0.08]} />
        <meshStandardMaterial color="#3c2418" roughness={0.58} />
      </mesh>
      {/* 4-Panel Official Illuminated Highlands Coffee Menu Lightboxes */}
      {[menuBoard0, menuBoard1, menuBoard2, menuBoard3].map((tex, mi) => (
        <group key={mi} position={[-42.15 + mi * 2.1, 3.16, -27.68]}>
          <mesh>
            <boxGeometry args={[1.94, 1.44, 0.06]} />
            <meshStandardMaterial color="#d8a24a" roughness={0.36} />
          </mesh>
          <mesh position={[0, 0, 0.036]}>
            <planeGeometry args={[1.84, 1.34]} />
            <meshStandardMaterial
              map={tex}
              emissive="#ffffff"
              emissiveMap={tex}
              emissiveIntensity={0.48}
              roughness={0.28}
            />
          </mesh>
        </group>
      ))}
      {/* Backbar prep counter & retail coffee-bag walnut cubbies + full barista prep equipment & ingredients! */}
      <mesh position={[-39.0, 0.48, -27.45]} castShadow receiveShadow>
        <boxGeometry args={[11.6, 0.96, 0.65]} />
        <meshStandardMaterial color="#3c2418" roughness={0.58} />
      </mesh>
      {/* Under-counter stainless beverage chiller doors behind baristas */}
      {([-42.6, -40.8, -37.2, -35.4] as const).map((dx, di) => (
        <group key={`fridge-${di}`} position={[dx, 0.48, -27.11]}>
          <mesh>
            <boxGeometry args={[1.42, 0.76, 0.03]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.78} />
          </mesh>
          <mesh position={[0.56, 0.08, 0.03]}>
            <cylinderGeometry args={[0.014, 0.014, 0.36, 8]} />
            <meshStandardMaterial color="#1e242c" roughness={0.35} metalness={0.65} />
          </mesh>
        </group>
      ))}
      <mesh position={[-39.0, 0.98, -27.42]}>
        <boxGeometry args={[11.7, 0.06, 0.72]} />
        <meshStandardMaterial color="#efe6d8" roughness={0.26} />
      </mesh>

      {/* RICH BARISTA PREP STATION & INGREDIENTS ON BACKBAR COUNTER (Y = 1.01m, directly behind baristas!) */}
      <group position={[-39.0, 1.01, -27.38]} name="highlands-backbar-barista-equipment">
        {/* 1. Dual Commercial Freeze Blenders with Clear Sound Enclosures (West-Center prep zone) */}
        {([-4.45, -3.75] as const).map((bx, bi) => (
          <group key={`blender-${bi}`} position={[bx, 0, 0.04]}>
            <mesh position={[0, 0.09, 0]} castShadow>
              <boxGeometry args={[0.26, 0.18, 0.28]} />
              <meshStandardMaterial color="#23262d" roughness={0.36} metalness={0.5} />
            </mesh>
            <mesh position={[0, 0.28, 0]}>
              <cylinderGeometry args={[0.095, 0.072, 0.22, 12]} />
              <meshStandardMaterial color={bi === 0 ? '#5c9646' : '#8a522c'} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.28, 0]}>
              <boxGeometry args={[0.27, 0.40, 0.28]} />
              <meshPhysicalMaterial color="#eef6ff" transparent opacity={0.34} roughness={0.08} depthWrite={false} />
            </mesh>
          </group>
        ))}

        {/* 2. Dual Commercial Coffee Bean Grinders with Dark-Roast Hoppers */}
        {([-2.85, -2.25] as const).map((gx, gi) => (
          <group key={`grinder-${gi}`} position={[gx, 0, 0.02]}>
            <mesh position={[0, 0.15, 0]} castShadow>
              <boxGeometry args={[0.24, 0.30, 0.30]} />
              <meshStandardMaterial color={gi === 0 ? '#a81f24' : '#24272e'} roughness={0.3} metalness={0.55} />
            </mesh>
            <mesh position={[0, 0.42, 0]}>
              <cylinderGeometry args={[0.13, 0.055, 0.26, 14]} />
              <meshPhysicalMaterial color="#4a2c1c" transparent opacity={0.78} roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.56, 0]}>
              <cylinderGeometry args={[0.135, 0.135, 0.025, 14]} />
              <meshStandardMaterial color="#1d1e22" roughness={0.4} />
            </mesh>
          </group>
        ))}

        {/* 3. Stainless Steel Insulated Tea Brewing Urns ("Bình ủ trà sen / trà đào inox có vòi") */}
        {([-1.25, -0.68, -0.11] as const).map((ux, ui) => (
          <group key={`tea-urn-${ui}`} position={[ux, 0, -0.02]}>
            <mesh position={[0, 0.26, 0]} castShadow>
              <cylinderGeometry args={[0.15, 0.15, 0.52, 16]} />
              <meshStandardMaterial color="#d4dce6" roughness={0.22} metalness={0.86} />
            </mesh>
            <mesh position={[0, 0.54, 0]}>
              <cylinderGeometry args={[0.155, 0.155, 0.04, 16]} />
              <meshStandardMaterial color="#23262d" roughness={0.42} />
            </mesh>
            {/* Spigot tap & colored tea flavor badge */}
            <mesh position={[0, 0.12, 0.16]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.014, 0.014, 0.08, 8]} />
              <meshStandardMaterial color="#1e2228" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.34, 0.152]}>
              <boxGeometry args={[0.16, 0.09, 0.01]} />
              <meshStandardMaterial color={ui === 0 ? '#d97706' : ui === 1 ? '#16a34a' : '#b91c1c'} roughness={0.4} />
            </mesh>
          </group>
        ))}

        {/* 4. Stainless Recessed Ice Bin & 6 Topping Jars (Hạt sen, Thạch củ năng, Trân châu, Thạch trà xanh, Whipped Cream) */}
        <group position={[0.92, 0, 0.04]}>
          <mesh position={[0, 0.08, 0]} castShadow>
            <boxGeometry args={[0.78, 0.16, 0.44]} />
            <meshStandardMaterial color="#c8d2de" roughness={0.26} metalness={0.82} />
          </mesh>
          <mesh position={[0, 0.165, 0]}>
            <boxGeometry args={[0.68, 0.02, 0.36]} />
            <meshStandardMaterial color="#e0f2fe" roughness={0.14} />
          </mesh>
          {([-0.34, -0.20, -0.06, 0.08, 0.22, 0.36] as const).map((tx, ti) => (
            <group key={`topping-${ti}`} position={[tx, 0.17, -0.18]}>
              <mesh position={[0, 0.085, 0]} castShadow>
                <cylinderGeometry args={[0.052, 0.048, 0.17, 12]} />
                <meshStandardMaterial
                  color={['#eab308', '#a3e635', '#3b2416', '#f97316', '#fde68a', '#dc2626'][ti]}
                  roughness={0.28}
                />
              </mesh>
              <mesh position={[0, 0.178, 0]}>
                <cylinderGeometry args={[0.055, 0.055, 0.022, 12]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.3} />
              </mesh>
            </group>
          ))}
        </group>

        {/* 5. Row of 9 Flavored Syrup Pump Bottles (Torani / Monin) */}
        <group position={[2.28, 0, -0.06]}>
          {(['#b45309', '#f59e0b', '#dc2626', '#fb923c', '#16a34a', '#7c2d12', '#e11d48', '#eab308', '#0284c7'] as const).map(
            (col, si) => (
              <group key={`syrup-${si}`} position={[-0.64 + si * 0.16, 0, (si % 2) * 0.08]}>
                <mesh position={[0, 0.13, 0]} castShadow>
                  <cylinderGeometry args={[0.042, 0.044, 0.26, 10]} />
                  <meshStandardMaterial color={col} roughness={0.18} metalness={0.08} />
                </mesh>
                <mesh position={[0, 0.29, 0]}>
                  <cylinderGeometry args={[0.015, 0.022, 0.07, 8]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.33, 0.025]} rotation={[0.45, 0, 0]}>
                  <cylinderGeometry args={[0.007, 0.007, 0.07, 6]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.3} />
                </mesh>
              </group>
            )
          )}
        </group>

        {/* 6. Fresh Milk Cartons, Condensed Milk Cans, Stainless Frothing Pitchers & Red Cup/Lid Organizers */}
        <group position={[3.72, 0, 0.02]}>
          {/* 4 Fresh Milk Cartons */}
          {([-0.36, -0.24, -0.12, 0.0] as const).map((mx, mi) => (
            <mesh key={`milk-${mi}`} position={[mx, 0.12, -0.08]} castShadow>
              <boxGeometry args={[0.095, 0.24, 0.095]} />
              <meshStandardMaterial color={mi % 2 === 0 ? '#f8fafc' : '#bae6fd'} roughness={0.36} />
            </mesh>
          ))}
          {/* 3 Stainless Steel Milk Frothing Pitchers */}
          {([0.18, 0.34, 0.50] as const).map((px, pi) => (
            <mesh key={`pitcher-${pi}`} position={[px, 0.085, 0.10]} castShadow>
              <cylinderGeometry args={[0.045, 0.056, 0.17, 12]} />
              <meshStandardMaterial color="#dbe4ee" roughness={0.18} metalness={0.92} />
            </mesh>
          ))}
          {/* Tall Vertical Highlands Red & Clear Cup Dispenser Stacks + Dome Lids */}
          {([0.78, 0.96, 1.14, 1.32] as const).map((cx, ci) => (
            <mesh key={`cup-stack-${ci}`} position={[cx, 0.26, -0.02]} castShadow>
              <cylinderGeometry args={[0.052, 0.044, 0.52, 12]} />
              <meshStandardMaterial
                color={ci === 0 ? '#a81f24' : ci === 1 ? '#f8fafc' : ci === 2 ? '#e2e8f0' : '#d6c6b0'}
                roughness={0.34}
              />
            </mesh>
          ))}
        </group>

        {/* 7. 2-Tier Wall-Mounted Ingredient & Equipment Floating Shelves behind Baristas (Y = +0.58m & +1.02m above counter) */}
        {[0.58, 1.02].map((sy, si) => (
          <group key={`back-shelf-${si}`} position={[0, sy, -0.22]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[10.4, 0.042, 0.32]} />
              <meshStandardMaterial color="#4b2c1b" roughness={0.52} />
            </mesh>
            {/* Metallic-grey steel wall brackets */}
            {([-4.6, -2.3, 0, 2.3, 4.6] as const).map((bx, bi) => (
              <mesh key={bi} position={[bx, -0.08, -0.08]}>
                <boxGeometry args={[0.04, 0.14, 0.22]} />
                <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.78} />
              </mesh>
            ))}
            {/* Packed rows of Highlands coffee tins, tea canisters, syrup reserves, & ceramic mugs */}
            {Array.from({ length: 18 }, (_, ji) => -4.65 + ji * 0.54).map((jx, ji) => {
              const kind = (ji + si * 5) % 4;
              if (kind === 0) {
                // Red & Gold Highlands Roasted Coffee Tin
                return (
                  <mesh key={ji} position={[jx, 0.15, 0.02]} castShadow>
                    <cylinderGeometry args={[0.075, 0.075, 0.26, 12]} />
                    <meshStandardMaterial color="#a81f24" roughness={0.34} metalness={0.28} />
                  </mesh>
                );
              }
              if (kind === 1) {
                // Tall glass ingredient / matcha / lotus-tea jar
                return (
                  <group key={ji} position={[jx, 0.14, 0.02]}>
                    <mesh castShadow>
                      <cylinderGeometry args={[0.068, 0.068, 0.24, 12]} />
                      <meshStandardMaterial
                        color={ji % 3 === 0 ? '#5c9142' : ji % 3 === 1 ? '#d49a46' : '#5e341f'}
                        roughness={0.28}
                      />
                    </mesh>
                    <mesh position={[0, 0.13, 0]}>
                      <cylinderGeometry args={[0.072, 0.072, 0.026, 12]} />
                      <meshStandardMaterial color="#c89e64" roughness={0.5} />
                    </mesh>
                  </group>
                );
              }
              if (kind === 2) {
                // Condensed milk cans & syrup refill boxes
                return (
                  <mesh key={ji} position={[jx, 0.13, 0.02]} castShadow>
                    <boxGeometry args={[0.16, 0.22, 0.13]} />
                    <meshStandardMaterial color={si === 0 ? '#efe4cc' : '#8f2222'} roughness={0.44} />
                  </mesh>
                );
              }
              // Stacked stainless phin filters & cream coffee mugs
              return (
                <group key={ji} position={[jx, 0.09, 0.02]}>
                  <mesh position={[-0.06, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.048, 0.044, 0.14, 10]} />
                    <meshStandardMaterial color="#d8e0e8" roughness={0.22} metalness={0.86} />
                  </mesh>
                  <mesh position={[0.06, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.048, 0.044, 0.14, 10]} />
                    <meshStandardMaterial color="#f5efe6" roughness={0.32} />
                  </mesh>
                </group>
              );
            })}
          </group>
        ))}
      </group>

      {/* Retail coffee bean bags & tumblers on backbar side shelves (tucked cleanly within the 11.8m backbar backing!) */}
      {([-44.0, -34.0] as const).map((sx, si) => (
        <group key={si} position={[sx, 0, -27.42]}>
          <mesh position={[0, 1.35, 0]} castShadow>
            <boxGeometry args={[1.45, 2.7, 0.42]} />
            <meshStandardMaterial color="#4f2f1e" roughness={0.62} />
          </mesh>
          {[0.82, 1.38, 1.94].map((sy, yi) => (
            <group key={yi} position={[0, sy, 0.08]}>
              {([-0.44, -0.15, 0.15, 0.44] as const).map((bx, bi) => (
                <mesh key={bi} position={[bx, 0.13, 0]} castShadow>
                  <boxGeometry args={[0.18, 0.24, 0.12]} />
                  <meshStandardMaterial
                    color={bi % 2 === 0 ? '#a81f24' : yi === 1 ? '#d49a46' : '#352218'}
                    roughness={0.48}
                  />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      ))}
      {/* Burlap roasted coffee sacks tucked beside backbar */}
      {([-44.3, -43.7] as const).map((bx, bi) => (
        <mesh key={bi} position={[bx, 0.28, -26.82]} castShadow>
          <cylinderGeometry args={[0.20, 0.24, 0.56, 12]} />
          <meshStandardMaterial color="#b99364" roughness={0.92} />
        </mesh>
      ))}

      {/* =====================================================================
          5. EXACT-FIT WEST BANQUETTE FEATURE BACKING (8.0m × 3.45m) + REAR PHOTO POSTER
             (NW & SW corner walkways left completely open!)
         ===================================================================== */}
      <mesh position={[-46.42, 1.725, -19.0]} receiveShadow>
        <boxGeometry args={[0.22, 3.45, 8.0]} />
        <meshStandardMaterial color="#3c261c" roughness={0.62} />
      </mesh>
      {/* Real Highlands Coffee Photo Poster flush on the West exterior rear face of the banquette backing */}
      <mesh position={[-46.545, 1.725, -19.0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[7.88, 3.34]} />
        <meshStandardMaterial map={muralPhotoTex} color="#fffdf9" roughness={0.44} metalness={0.04} />
      </mesh>
      {/* Signature Highlands Crimson Accent Panel + Oval Logo on West Feature Backing */}
      <mesh position={[-46.28, 2.32, -16.8]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[2.9, 1.65, 0.05]} />
        <meshStandardMaterial color="#a81f24" roughness={0.44} />
      </mesh>
      <mesh position={[-46.24, 2.32, -16.8]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.65, 1.02]} />
        <meshStandardMaterial map={ovalLogoTex} transparent alphaTest={0.18} roughness={0.32} />
      </mesh>
      {/* Framed Highlands Coffee Heritage Photo Mural on West Feature Backing */}
      <group position={[-46.27, 2.32, -21.0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh castShadow>
          <boxGeometry args={[3.2, 1.72, 0.06]} />
          <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.76} />
        </mesh>
        <mesh position={[0, 0, 0.036]}>
          <planeGeometry args={[3.04, 1.56]} />
          <meshStandardMaterial
            map={muralPhotoTex}
            emissive="#ffffff"
            emissiveMap={muralPhotoTex}
            emissiveIntensity={0.22}
            roughness={0.34}
          />
        </mesh>
      </group>
      {/* Built-in Long Red Leather Banquette Sofa along West Wall (seat surface y = 0.44m, softly rounded corners, 100% sittable!) */}
      <group
        position={[-45.88, 0, -19.0]}
        name="highlands-banquette-west"
        userData={{ occlusionExempt: true }}
      >
        <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.68, 0.36, 7.52]} />
          <meshStandardMaterial color="#42281c" roughness={0.6} />
        </mesh>
        <mesh
          geometry={chairGeos.banquetteSeat}
          position={[0.02, 0.40, 0]}
          rotation={[0, Math.PI / 2, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#8c2326" roughness={0.68} />
        </mesh>
        <mesh
          geometry={chairGeos.banquetteBack}
          position={[-0.27, 0.83, 0]}
          rotation={[0, Math.PI / 2, 0]}
          castShadow
        >
          <meshStandardMaterial color="#9a2629" roughness={0.72} />
        </mesh>
      </group>

      {/* =====================================================================
          5B. CENTER CUSHIONED SOFA LOUNGE SET (Middle of Highlands Coffee: X = -39.5, Z = -18.6)
              Warm Woven Area Rug + Twin Plush 2-Seater Sofas (softly rounded backrests & armrests)
         ===================================================================== */}
      <group position={[HIGHLANDS_CENTER_SOFA.localX, 0, HIGHLANDS_CENTER_SOFA.worldZ]} name="highlands-center-sofa-lounge">
        {/* Soft textured cream-espresso woven lounge rug grounding the center sofa set */}
        <mesh position={[0, 0.017, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[2.95, 3.25]} />
          <meshStandardMaterial color="#dfd4c4" roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[2.68, 2.98]} />
          <meshStandardMaterial color="#ede5d8" roughness={0.94} />
        </mesh>
        {/* Twin Facing Plush 2-Seater Cushioned Sofas (North at z = -1.12 facing +Z, South at z = +1.12 facing -Z) */}
        {([
          { dz: HIGHLANDS_CENTER_SOFA.northSofaZ - HIGHLANDS_CENTER_SOFA.worldZ, rotY: 0 },
          { dz: HIGHLANDS_CENTER_SOFA.southSofaZ - HIGHLANDS_CENTER_SOFA.worldZ, rotY: Math.PI }
        ] as const).map(({ dz, rotY }, si) => (
          <group
            key={`center-sofa-${si}`}
            name={`highlands-sofa-center-${si}`}
            userData={{ occlusionExempt: true }}
            position={[0, 0, dz]}
            rotation={[0, rotY, 0]}
          >
            {/* 4 solid tapered espresso wood sofa legs */}
            {([-0.74, 0.74] as const).map((lx) =>
              ([-0.26, 0.26] as const).map((lz) => (
                <mesh key={`${lx}-${lz}`} position={[lx, 0.09, lz]} castShadow>
                  <cylinderGeometry args={[0.026, 0.018, 0.18, 10]} />
                  <meshStandardMaterial color="#362015" roughness={0.48} />
                </mesh>
              ))
            )}
            {/* Solid dark-walnut upholstered sofa plinth */}
            <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.64, 0.14, 0.70]} />
              <meshStandardMaterial color="#4a2c1c" roughness={0.56} />
            </mesh>
            {/* Thick plush softly-rounded cream fabric seat cushion (top exact y = 0.44m!) */}
            <mesh geometry={chairGeos.centerSofaSeat} position={[0, 0.365, 0.03]} castShadow receiveShadow>
              <meshStandardMaterial color="#ece3d5" roughness={0.86} />
            </mesh>
            {/* Softly-rounded tufted backrest */}
            <mesh
              geometry={chairGeos.centerSofaBack}
              position={[0, 0.65, -0.27]}
              rotation={[-0.08, 0, 0]}
              castShadow
            >
              <meshStandardMaterial color="#e5dac9" roughness={0.86} />
            </mesh>
            {/* Softly-rounded left & right padded sofa armrests */}
            {([-0.77, 0.77] as const).map((ax, ai) => (
              <mesh
                key={ai}
                geometry={chairGeos.centerSofaArm}
                position={[ax, 0.48, -0.01]}
                rotation={[0, Math.PI / 2, 0]}
                castShadow
              >
                <meshStandardMaterial color="#e2d6c3" roughness={0.86} />
              </mesh>
            ))}
            {/* Accent Highlands crimson & floral throw pillows tucked neatly into sofa corners */}
            <mesh geometry={chairGeos.pillow} position={[-0.56, 0.56, -0.14]} rotation={[0.16, 0.28, -0.08]} castShadow>
              <meshStandardMaterial color="#a21f27" roughness={0.84} />
            </mesh>
            <mesh geometry={chairGeos.pillow} position={[0.56, 0.56, -0.14]} rotation={[0.16, -0.28, 0.08]} castShadow>
              <meshStandardMaterial map={floralTex} roughness={0.84} />
            </mesh>
          </group>
        ))}
      </group>

      {/* =====================================================================
          6. MAIN HIGHLANDS ORDERING BAR COUNTER (Z = -24.75, facing South +Z!)
             Fluted wood/terracotta panels + 3 graphic slogans + Glass Pastry Showcase
             + Espresso Machine + POS Registers + Hanging "BÁNH MÌ" / Logo / "CÀ PHÊ" Signs
         ===================================================================== */}
      <group position={[-39.0, 0, HIGHLANDS_BOUNDS.barCenterZ]} name="highlands-main-bar-counter">
        {/* Counter body */}
        <mesh position={[0, 0.51, 0]} castShadow receiveShadow>
          <boxGeometry args={[10.4, 1.02, 1.06]} />
          <meshStandardMaterial color="#5d2d1d" roughness={0.56} />
        </mesh>
        {/* Warm amber recessed toe-kick LED */}
        <mesh position={[0, 0.07, 0.54]}>
          <boxGeometry args={[10.1, 0.08, 0.03]} />
          <meshStandardMaterial color="#f0b650" emissive="#e8a435" emissiveIntensity={0.75} />
        </mesh>
        {/* Polished cream quartz countertop */}
        <mesh position={[0, 1.05, 0]} castShadow receiveShadow>
          <boxGeometry args={[10.6, 0.07, 1.24]} />
          <meshStandardMaterial
            color="#f5efe6"
            roughness={0.22}
            metalness={0.05}
            envMap={env ?? null}
            envMapIntensity={0.62}
          />
        </mesh>

        {/* 3 Signature Highlands Bar Front Graphic Panels */}
        {[barPanel0, barPanel1, barPanel2].map((tex, pi) => (
          <mesh key={pi} position={[-3.35 + pi * 3.35, 0.54, 0.545]}>
            <planeGeometry args={[2.95, 0.74]} />
            <meshStandardMaterial map={tex} roughness={0.4} />
          </mesh>
        ))}

        {/* Clickable Counter Info Plaques — Bánh Ngọt / Cà Phê Phin / Trà & Freeze */}
        <ShopZoneInfoPlaque
          position={[-3.35, 1.09, 0.52]}
          title="BÁNH MÌ & BÁNH NGỌT"
          subtitle="Bấm xem kệ Bánh"
          accentColor="#b45309"
          onClick={() =>
            useGameStore.getState().openShopCatalog('accessories', {
              groupId: 'banh-ngot',
              groupLabel: 'BÁNH NGỌT & BÁNH MÌ'
            })
          }
        />
        <ShopZoneInfoPlaque
          position={[0.0, 1.09, 0.52]}
          title="CÀ PHÊ PHIN & PHINDI"
          subtitle="Bấm xem Menu Cà Phê"
          accentColor="#991b1b"
          onClick={() =>
            useGameStore.getState().openShopCatalog('accessories', {
              groupId: 'ca-phe-phin',
              groupLabel: 'CÀ PHÊ PHIN'
            })
          }
        />
        <ShopZoneInfoPlaque
          position={[3.35, 1.09, 0.52]}
          title="TRÀ SEN VÀNG & FREEZE"
          subtitle="Bấm xem Menu Trà"
          accentColor="#0f766e"
          onClick={() =>
            useGameStore.getState().openShopCatalog('accessories', {
              groupId: 'tra-trai-cay',
              groupLabel: 'TRÀ TRÁI CÂY & SEN VÀNG'
            })
          }
        />

        {/* Hanging Glowing Bar Signs: "BÁNH MÌ" · Oval Logo · "CÀ PHÊ" */}
        <group position={[0, 2.72, 0.25]}>
          <group position={[-3.2, 0, 0]}>
            <mesh>
              <boxGeometry args={[1.65, 0.44, 0.08]} />
              <meshStandardMaterial color="#a81f24" roughness={0.38} />
            </mesh>
            <Text position={[0, 0, 0.048]} fontSize={0.22} fontWeight={800} color="#fff7e2" anchorX="center" anchorY="middle">
              BÁNH MÌ
            </Text>
          </group>
          <mesh position={[0, 0.04, 0]}>
            <planeGeometry args={[1.22, 0.76]} />
            <meshStandardMaterial
              map={ovalLogoTex}
              emissive="#ffffff"
              emissiveMap={ovalLogoTex}
              emissiveIntensity={0.42}
              transparent
              alphaTest={0.18}
            />
          </mesh>
          <group position={[3.2, 0, 0]}>
            <mesh>
              <boxGeometry args={[1.65, 0.44, 0.08]} />
              <meshStandardMaterial color="#a81f24" roughness={0.38} />
            </mesh>
            <Text position={[0, 0, 0.048]} fontSize={0.22} fontWeight={800} color="#fff7e2" anchorX="center" anchorY="middle">
              CÀ PHÊ
            </Text>
          </group>
        </group>

        {/* Curved Glass Refrigerated Pastry, Cake & Bottled Water Showcase (West end of bar) */}
        <group position={[-3.35, 1.09, 0.05]}>
          <mesh position={[0, 0.34, 0]} castShadow>
            <boxGeometry args={[2.15, 0.68, 0.76]} />
            <meshPhysicalMaterial
              color="#eef8ff"
              transparent
              opacity={0.34}
              roughness={0.08}
              clearcoat={1}
              envMap={env ?? null}
            />
          </mesh>
          {[0.17, 0.42].map((sy, si) => (
            <group key={si} position={[0, sy, 0]}>
              <mesh>
                <boxGeometry args={[2.04, 0.024, 0.68]} />
                <meshStandardMaterial color="#eef0f3" roughness={0.28} metalness={0.4} />
              </mesh>
              {([-0.72, -0.36, 0, 0.36, 0.72] as const).map((cx, ci) => (
                <mesh key={ci} position={[cx, 0.055, 0]} castShadow>
                  <boxGeometry args={[0.19, 0.085, 0.16]} />
                  <meshStandardMaterial
                    color={
                      si === 0
                        ? ci % 2 === 0
                          ? '#d99848'
                          : '#7b4328'
                        : ci % 2 === 0
                          ? '#f4c852'
                          : '#c95c38'
                    }
                    roughness={0.48}
                  />
                </mesh>
              ))}
            </group>
          ))}
        </group>

        {/* Dual Touch POS Registers + Stacked Brown Highlands Trays (Center of bar) */}
        {([-0.55, 0.85] as const).map((px, pi) => (
          <group key={pi} position={[px, 1.09, 0.02]}>
            <mesh position={[0, 0.16, 0]} castShadow>
              <boxGeometry args={[0.34, 0.32, 0.26]} />
              <meshStandardMaterial color="#1d2026" roughness={0.35} metalness={0.5} />
            </mesh>
            <mesh position={[0, 0.24, 0.14]} rotation={[-0.22, 0, 0]}>
              <planeGeometry args={[0.28, 0.20]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.68} />
            </mesh>
          </group>
        ))}
        {/* Stacked Brown Highlands Serving Trays */}
        {[0, 0.022, 0.044, 0.066].map((ty, ti) => (
          <mesh key={ti} position={[-1.55, 1.10 + ty, 0.16]} castShadow>
            <boxGeometry args={[0.42, 0.016, 0.30]} />
            <meshStandardMaterial color="#593522" roughness={0.56} />
          </mesh>
        ))}

        {/* Commercial Stainless-Steel Dual-Group Espresso Machine & Cup Display (East end of bar) */}
        <group position={[3.05, 1.09, -0.04]}>
          <mesh position={[0, 0.28, 0]} castShadow>
            <boxGeometry args={[1.18, 0.56, 0.62]} />
            <meshStandardMaterial color="#d2d7de" roughness={0.2} metalness={0.88} />
          </mesh>
          <mesh position={[0, 0.44, 0.22]}>
            <boxGeometry args={[1.02, 0.14, 0.22]} />
            <meshStandardMaterial color="#a81f24" roughness={0.3} metalness={0.38} />
          </mesh>
          {/* Sample Highlands cups ready at pickup counter */}
          <HighlandsDrinkCup3D drinkColor="#7a4526" layerColor="#ead2b4" position={[1.15, 0, 0.18]} />
          <HighlandsDrinkCup3D drinkColor="#5e9b47" hasCream position={[1.38, 0, 0.12]} />
        </group>
      </group>

      {/* 2 Flanking Animated Baristas behind the Bar Counter (Center manned by interactive staff_accessories_01!) */}
      <HighlandsBaristaActor seed={6501} position={[-42.1, 0, -25.95]} rotationY={0} />
      <HighlandsBaristaActor seed={6503} position={[-35.9, 0, -25.95]} rotationY={0} />
      </group>

      {/* =====================================================================
          7. 7 DIVERSE HIGHLANDS TABLES + CENTER COFFEE TABLE + ALL CHAIRS & SEATED CUSTOMERS
             (All in true 1:1 world space -> ZERO scaling bugs & ZERO sitting clipping!)
         ===================================================================== */}
      {CAFE_TABLES.map((tbl) =>
        tbl.tableStyle === 'sofa_coffee_table' ? (
          <group key={tbl.id} position={[tbl.worldX, 0, tbl.worldZ]}>
            <HighlandsTableMesh table={tbl} grabbedSeats={grabbedSeats} geos={chairGeos} />
          </group>
        ) : (
          <KnockableShopFixture
            key={tbl.id}
            id={tbl.id}
            localPos={[tbl.worldX, 0, tbl.worldZ]}
            worldOffsetX={0}
            radius={0.46}
          >
            <HighlandsTableMesh table={tbl} grabbedSeats={grabbedSeats} geos={chairGeos} />
          </KnockableShopFixture>
        )
      )}

      {CAFE_SEATS.map((seat) =>
        seat.chairStyle === 'banquette_chair' || seat.chairStyle === 'center_sofa' ? (
          <group key={seat.id} position={[seat.worldX, 0, seat.worldZ]} rotation={[0, seat.facingYaw, 0]}>
            <HighlandsChairMesh style={seat.chairStyle} floralTex={floralTex} geos={chairGeos} />
          </group>
        ) : (
          <KnockableShopFixture
            key={seat.id}
            id={seat.id}
            localPos={[seat.worldX, 0, seat.worldZ]}
            rotationY={seat.facingYaw}
            worldOffsetX={0}
            radius={0.32}
            bumpHeight={0.18}
          >
            <HighlandsChairMesh style={seat.chairStyle} floralTex={floralTex} geos={chairGeos} />
          </KnockableShopFixture>
        )
      )}

      {occupiedSeats.map((seat) => (
        <HighlandsSeatedCustomerNpc
          key={seat.id}
          seat={seat}
          onCupGrabbed={handleCupGrabbed}
        />
      ))}
    </group>
  );
}
