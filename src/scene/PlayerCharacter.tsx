import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { liveProtagonistLookOffset } from './ProtagonistController';
import { getSharedRoundedBoxGeo } from './roundedCushionGeo';
import { useGameStore, type FacialExpression } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import {
  detectShopAtPosition,
  getShopConfig,
  hasUnobstructedReach,
  resolveObstacleCollision,
  resolvePlayerCollision,
  SHOPS_LAYOUT,
  winmartLocalToWorld
} from './mallLayout';
import { detectBlueprintZoneName, isPositionInsideAnyShop } from './MallLodEngine';
import { liveCombatBus, livePickupAnim } from './combatState';
import { computePhoenixBobY, liveFloor2State } from './floor2FlightAndWeaponState';
import {
  ATRIUM_MASSAGE_CHAIRS,
  getMassageChairById,
  liveMassageState,
  MASSAGE_CRADLE
} from './massageState';
import {
  CAFE_SEATS,
  WINMART_CART_BAY,
  cafeNpcIdForSeat,
  getCafeSeatById,
  isCafeSeatOccupiedByNpc
} from './cafeState';
import { HighlandsDrinkCup3D } from './HighlandsDetailedInterior';
import {
  BBQ_SEATS,
  BBQ_TABLES,
  bbqNpcIdForSeat,
  getBbqSeatById,
  getBbqTableById,
  isBbqSeatOccupiedByNpc,
  liveBbqState
} from './bbqState';
import {
  isDefaultFootwearMeshName,
  ModularGlbPartOverlay,
  resolveSalonHairGlbUrl
} from './modularCharacterSystem';
import {
  findNearestArcadeMachineSeat,
  findNearestClawZone,
  findNearestGunCabinet,
  getArcadeMachineSeatById,
  isNearTokenBar,
  type ArcadeMachineSeatDef
} from './gameCenterState';
import {
  findNearbyRestroomAction,
  getRestroomStallById,
  liveRestroomState
} from './restroomState';
import {
  getSportTryOnItem,
  KICK_SCOOTER_PALETTES,
  liveSportGearState,
  liveSportGymState,
  PATIN_PALETTES,
  SPORT_BOXING_BAG_STATION,
  SPORT_GEAR_PHYSICS,
  SPORT_GYM_BENCH_STATION,
  SPORT_MIRROR_STATION,
  SPORT_PAVILION_CENTER,
  SPORT_SPIN_BIKE_STATION,
  SPORT_TREADMILL_STATION,
  type KickScooterColorId,
  type PatinColorId
} from './sportGearState';
import {
  getSportPatternTexture,
  ParkedSportGearWorldProps,
  SportTryOnCapAttachment,
  SportTryOnGloveAttachment,
  SportTryOnPickleballAttachment,
  SportTryOnSneakerAttachment
} from './SportTryOnProps';
import { BAKERY_SHOP_ZONE } from './bakeryShopData';
import {
  BAKERY_SEATS,
  bakeryNpcIdForSeat,
  getBakerySeatById,
  isBakerySeatOccupiedByNpc
} from './bakeryDiningState';
import { BakeryOrderMesh3D } from './BakeryOrderMesh3D';
import { BakeryBreadGlbProp, BbqFoodBowlGlbProp } from './Tang1FoodDrinkGlbProps';
import {
  WINMART_BASKET_PICKUP_SPOTS,
  WINMART_CARRIER_PICKUP_TARGETS,
  WINMART_CHECKOUT_LANES,
  WINMART_ZONES,
  getActiveWinMartCheckoutLane,
  liveWinMartCheckout,
  winmartWorldToLocal,
  type WinMartZoneId
} from './winmartState';
import {
  WinMartRollingBasket3D,
  WinMartSilverMeshCart3D,
  WinMartWhiteGroceryBag3D
} from './WinMartDetailedFixtures';
import {
  ELEVATOR_CABIN_A_RECT,
  ESCALATOR_SPEC,
  FLOOR2_DECK_Y,
  FLOOR4_DECK_Y,
  FOUNTAIN_BENCH_SEATS,
  callElevatorToFloor,
  getFountainSeatById,
  isFountainSeatOccupied,
  isPointInsideElevatorCabinA,
  liveElevatorState,
  liveEscalatorState,
  snapEscalatorProgressToBrightTread,
  notifyEscalatorState,
  resolveFloor2Position,
  resolveFloor4Position
} from './verticalTransportState';
import {
  findNearestCorridorApartmentDoor,
  liveVillaState,
  notifyVillaUI,
  resolveVillaWorldCollision,
  VILLA_STAGE_ORIGIN
} from './villaApartmentState';
import {
  getDriverDoorHandleWorldPos,
  getDriverDoorOpenStandWorldPos,
  getDriverExitStandWorldPos,
  getDriverSeatWorldPos,
  liveCarState,
  resolvePlayerAgainstCar,
  TUCSON_DIMS
} from './carState';
import {
  getScooterCurrentWorldPos,
  getScooterDismountWorldPos,
  getScooterSeatWorldPos,
  liveScooterState,
  VINFAST_SALESMAN_POS,
  VINFAST_SCOOTER_SPECS,
  VINFAST_SHOWROOM_CENTER,
  type VinFastColorId
} from './vinfastState';
import {
  findNearestSalonStation,
  getSalonStationById,
  liveSalonState
} from './salonState';
import type { CatalogItem } from '../types/catalog';
import {
  loadSafeGarmentTexture,
  useSafeExpressionTextures,
  useSafeGLTF
} from './safeTextureLoader';
import {
  CHARACTER_REFINEMENT_CONFIG,
  configureRefinedBodySkinMaterial,
  configureRefinedFaceMaterial,
  configureRefinedHairMaterial,
  configureRefinedHuongBodySkinMaterial,
  configureRefinedHuongFaceMaterial,
  createBlackLotusTopTexture,
  createRefinedExpressionTexture,
  livePlayerTransform,
  sculptStudioFaceGeometry,
  sculptStudioHairGeometry,
  type FaceBlendShaderUniforms,
  type HuongSkinSyncUniform
} from './characterRefinement';

const OPTIONAL_CHARACTER_GLB = import.meta.glob('../../public/models/characters/kjjm/character.glb', {
  query: '?url',
  import: 'default'
});
const HAS_CUSTOM_GLB = Object.keys(OPTIONAL_CHARACTER_GLB).length > 0;
const HAS_STUDIO_GLB = Object.keys(import.meta.glob('../../public/models/characters/kjjm/character-studio.glb', {
  query: '?url',
  import: 'default'
})).length > 0;
const CHARACTER_MODEL_URL = HAS_STUDIO_GLB ? '/models/characters/kjjm/character-studio.glb?v=11' : '/models/characters/kjjm/character.glb';
const KJJ_OUTFIT_CHIC_URL = CHARACTER_MODEL_URL;
const WARDROBE_MODEL_URL = '/models/characters/kjjm/Outfit/wardrobe_pack.glb';

// Pre-allocated zero-GC vectors for 1:1 fist-grip to barbell / cable-bar world-matrix sync
const _gymVecA = new THREE.Vector3();
const _gymVecB = new THREE.Vector3();
const _gymVecC = new THREE.Vector3();
const _gymLeftGrip = new THREE.Vector3();
const _gymRightGrip = new THREE.Vector3();

const PALETTE = {
  skin: '#f8e0d4',
  hair: '#4a3126',
  defaultTop: '#151518',
  defaultBottom: '#42618a',
  defaultShoes: '#ffd8e6',
  aeonMagenta: '#b81d6f'
} as const;

// Natural, graceful head tilt/nod/turn angles (pitchX, yawY, rollZ in rad) paired with special expressions
const EXPRESSION_HEAD_POSE: Record<FacialExpression, [number, number, number]> = {
  neutral: [0, 0, 0],
  smile: [-0.02, 0.03, 0.042],
  serious: [0.035, 0, 0],
  surprised: [-0.045, -0.025, -0.025],
  shy: [0.085, 0.045, 0.055],
  thinking: [-0.055, -0.085, 0.072],
  puzzled: [0.025, -0.08, -0.068],
  sad: [0.085, -0.03, -0.035],
  calm: [0.03, 0.02, 0.02]
};

const EXPRESSION_URLS: Record<FacialExpression, string> = {
  neutral: '/textures/expressions/neutral.png',
  smile: '/textures/expressions/smile.png',
  serious: '/textures/expressions/serious.png',
  surprised: '/textures/expressions/surprised.png',
  shy: '/textures/expressions/shy.png',
  thinking: '/textures/expressions/thinking.png',
  puzzled: '/textures/expressions/puzzled.png',
  sad: '/textures/expressions/sad.png',
  calm: '/textures/expressions/calm.png'
};

const MORPH_TARGET_NAMES = [
  'eyeBlinkLeft',
  'eyeBlinkRight',
  'eyeSquintSmile',
  'eyeWide',
  'browInnerUp',
  'browDown',
  'browOuterUpL',
  'browOuterUpR',
  'mouthSmile',
  'mouthOpen',
  'mouthPucker',
  'mouthFrown'
] as const;

type MorphTargetName = (typeof MORPH_TARGET_NAMES)[number];

// Anatomical 3D blendshape recipes across the 12 sculpted glTF morph targets on Mesh[1]
const EXPRESSION_MORPH_PRESETS: Record<FacialExpression, Partial<Record<MorphTargetName, number>>> = {
  neutral: {
    mouthSmile: 0.06
  },
  smile: {
    mouthSmile: 0.80,
    eyeSquintSmile: 0.74,
    browOuterUpL: 0.22,
    browOuterUpR: 0.22
  },
  surprised: {
    eyeWide: 0.88,
    browInnerUp: 0.76,
    browOuterUpL: 0.68,
    browOuterUpR: 0.68,
    mouthOpen: 0.64,
    mouthPucker: 0.16
  },
  shy: {
    mouthSmile: 0.54,
    eyeSquintSmile: 0.58,
    browInnerUp: 0.30,
    mouthPucker: 0.22
  },
  thinking: {
    browDown: 0.44,
    browOuterUpL: 0.60,
    mouthPucker: 0.54,
    mouthSmile: 0.10
  },
  puzzled: {
    browInnerUp: 0.64,
    browDown: 0.36,
    browOuterUpR: 0.56,
    mouthPucker: 0.34,
    mouthOpen: 0.20
  },
  sad: {
    browInnerUp: 0.84,
    mouthFrown: 0.74,
    mouthPucker: 0.16
  },
  serious: {
    browDown: 0.68,
    mouthPucker: 0.14
  },
  calm: {
    eyeBlinkLeft: 1.0,
    eyeBlinkRight: 1.0,
    mouthSmile: 0.20
  }
};

type IdleGestureKind =
  | 'contrapposto_l'
  | 'contrapposto_r'
  | 'rest_belly'
  | 'check_watch'
  | 'look_curious'
  | 'ponder_chin'
  | 'mirror_pose'
  | 'mirror_hip_r'
  | 'mirror_hip_both'
  | 'mirror_waist_clasp'
  | 'mirror_soft_turn_l';

type TryOnBagCarryMode = 'shoulder' | 'elbow' | 'hand' | null;

function getTryOnBagCarryMode(item: CatalogItem | null | undefined): TryOnBagCarryMode {
  if (!item) return null;
  if (item.bagStyle3D === 'clutch') return 'hand';
  if (
    item.bagStyle3D === 'quilted_flap' ||
    item.bagStyle3D === 'satchel' ||
    item.bagStyle3D === 'bucket_bag'
  ) {
    return 'shoulder';
  }
  if (item.bagStyle3D === 'birkin_tote' || item.bagStyle3D === 'straw_bow_tote') {
    return 'elbow';
  }
  const id = item.id.toLowerCase();
  if (id.includes('clutch')) return 'hand';
  if (id.includes('quilted') || id.includes('shoulder') || id.includes('crossbody') || id.includes('satchel') || id.includes('bucket')) return 'shoulder';
  if (id.includes('tote') || id.includes('bag')) return 'elbow';
  return null;
}

function pickWeightedGesture(entries: Array<[IdleGestureKind, number]>): IdleGestureKind {
  let total = 0;
  for (let i = 0; i < entries.length; i++) total += entries[i][1];
  let r = Math.random() * total;
  for (let i = 0; i < entries.length; i++) {
    r -= entries[i][1];
    if (r <= 0) return entries[i][0];
  }
  return entries[0][0];
}

interface BoneRestEntry {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  restWorldQuat: THREE.Quaternion;
  parentCharQuat: THREE.Quaternion;
  parentCharQuatInv: THREE.Quaternion;
  currentAngles: THREE.Vector3; // Smoothed (pitch X, yaw Y, roll Z) in character space
  restDirChar?: THREE.Vector3;
  boneLen?: number;
  charScene?: THREE.Object3D;
  restBoneCharQuat?: THREE.Quaternion;
  restPalmChar?: THREE.Vector3;
}

function createAeonBagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = PALETTE.aeonMagenta;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 228, 228);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AEON', 128, 112);

    ctx.font = '600 22px sans-serif';
    ctx.fillText('MALL', 128, 154);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createUniqloBagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Crisp matte white UNIQLO kraft-paper shopping bag
    ctx.fillStyle = '#faf9f7';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle paper vertical crease shading along edges
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, 'rgba(180,176,170,0.22)');
    grad.addColorStop(0.08, 'rgba(255,255,255,0)');
    grad.addColorStop(0.92, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(180,176,170,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Iconic red UNIQLO square logo centered cleanly
    const boxSize = 166;
    const bx = (512 - boxSize) / 2;
    const by = (512 - boxSize) / 2 - 6;
    ctx.fillStyle = '#ED1D24';
    ctx.fillRect(bx, by, boxSize, boxSize);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('U N I', 256, by + 56);
    ctx.fillText('Q L O', 256, by + 116);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCanifaBagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Signature vibrant CANIFA red shopping bag (Images 6, 7 & 9)
    ctx.fillStyle = '#da1e28';
    ctx.fillRect(0, 0, 512, 512);

    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, 'rgba(90,8,14,0.28)');
    grad.addColorStop(0.10, 'rgba(255,255,255,0)');
    grad.addColorStop(0.90, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(90,8,14,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.save();
    ctx.translate(256, 252);
    ctx.scale(0.84, 1.12);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 84px "Trebuchet MS", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('C A N I F A', 0, 0);
    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FASHION FOR ALL', 256, 336);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function SingleShoppingBag({
  bagTexture,
  position,
  rotation,
  scale,
  tintColor,
  isUniqlo = false,
  isCanifa = false
}: {
  bagTexture?: THREE.CanvasTexture;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  tintColor?: string;
  isUniqlo?: boolean;
  isCanifa?: boolean;
}) {
  const handleColor = isUniqlo ? '#ebe8e3' : isCanifa ? '#ffffff' : '#f5e6ef';
  const rimColor = isUniqlo ? '#e9e5df' : isCanifa ? '#b91c1c' : tintColor ? '#3a2d40' : '#951559';
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Pivot at y = 0 sits right at the top of the handle loops so fingers grip the strap and bag hangs straight down! */}
      <mesh position={[0, -0.056, 0.044]}>
        <torusGeometry args={[0.054, 0.0055, 8, 18, Math.PI]} />
        <meshStandardMaterial color={handleColor} roughness={0.55} />
      </mesh>
      <mesh position={[0, -0.056, -0.044]}>
        <torusGeometry args={[0.054, 0.0055, 8, 18, Math.PI]} />
        <meshStandardMaterial color={handleColor} roughness={0.55} />
      </mesh>
      {/* Bag paper body hanging vertically straight below the handle */}
      <mesh position={[0, -0.195, 0]} castShadow>
        <boxGeometry args={[0.24, 0.27, 0.105]} />
        <meshStandardMaterial
          map={bagTexture}
          color={tintColor ?? '#ffffff'}
          roughness={isUniqlo ? 0.62 : 0.46}
          metalness={0.02}
        />
      </mesh>
      {/* Folded upper bag cuff rim */}
      <mesh position={[0, -0.062, 0]}>
        <boxGeometry args={[0.244, 0.012, 0.110]} />
        <meshStandardMaterial color={rimColor} roughness={0.58} />
      </mesh>
    </group>
  );
}

function AeonShoppingBag({
  uniqloBagCount,
  canifaBagCount,
  otherBagCount,
  swayRef
}: {
  uniqloBagCount: number;
  canifaBagCount: number;
  otherBagCount: number;
  swayRef?: React.RefObject<THREE.Group | null>;
}) {
  const aeonBagTexture = useMemo(() => createAeonBagTexture(), []);
  const uniqloBagTexture = useMemo(() => createUniqloBagTexture(), []);
  const canifaBagTexture = useMemo(() => createCanifaBagTexture(), []);

  useEffect(() => {
    return () => {
      aeonBagTexture.dispose();
      uniqloBagTexture.dispose();
      canifaBagTexture.dispose();
    };
  }, [aeonBagTexture, uniqloBagTexture, canifaBagTexture]);

  const totalBags = uniqloBagCount + canifaBagCount + otherBagCount;
  if (totalBags <= 0) return null;

  // Build ordered visual stack (max 3 bags cleanly fanned by handle in hand): 2 items fit in 1 bag!
  const bags: Array<'uniqlo' | 'canifa' | 'aeon'> = [];
  for (let i = 0; i < canifaBagCount && bags.length < 3; i++) bags.push('canifa');
  for (let i = 0; i < uniqloBagCount && bags.length < 3; i++) bags.push('uniqlo');
  for (let i = 0; i < otherBagCount && bags.length < 3; i++) bags.push('aeon');

  const slotOffsets: Array<{ pos: [number, number, number]; rot: [number, number, number]; sc: number }> = [
    { pos: [0, 0, 0], rot: [0, Math.PI / 2, 0], sc: 1.0 },
    { pos: [0.055, -0.008, -0.028], rot: [0.02, Math.PI / 2 - 0.12, 0.04], sc: 0.94 },
    { pos: [0.032, -0.014, 0.036], rot: [-0.02, Math.PI / 2 + 0.14, -0.03], sc: 0.90 }
  ];

  return (
    <group ref={swayRef} position={[0, 0, 0]}>
      {bags.map((kind, idx) => {
        const slot = slotOffsets[idx] ?? slotOffsets[0];
        const isU = kind === 'uniqlo';
        const isC = kind === 'canifa';
        return (
          <SingleShoppingBag
            key={`${kind}-${idx}`}
            bagTexture={isC ? canifaBagTexture : isU ? uniqloBagTexture : aeonBagTexture}
            position={slot.pos}
            rotation={slot.rot}
            scale={[slot.sc, slot.sc, slot.sc]}
            isUniqlo={isU}
            isCanifa={isC}
          />
        );
      })}
    </group>
  );
}

function AccessoryAttachment({ item }: { item: CatalogItem | null }) {
  const tryOnBagMode = getTryOnBagCarryMode(item);
  const bagStrapGeos = useMemo(() => {
    if (!tryOnBagMode) return null;
    if (tryOnBagMode === 'shoulder') {
      // Curved shoulder strap hugging left shoulder seam (+4mm above shirt, zero float, zero flesh penetration!)
      const pts = [
        new THREE.Vector3(0.228, -0.068, 0.002),
        new THREE.Vector3(0.192, 0.085, 0.078),
        new THREE.Vector3(0.142, 0.232, 0.078),
        new THREE.Vector3(0.130, 0.278, -0.012),
        new THREE.Vector3(0.142, 0.230, -0.102),
        new THREE.Vector3(0.205, 0.075, -0.132),
        new THREE.Vector3(0.228, -0.068, -0.118)
      ];
      return {
        primary: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.0062, 10, false),
        secondary: null as THREE.TubeGeometry | null
      };
    }
    if (tryOnBagMode === 'elbow') {
      // Twin arched top handles resting snugly OVER left forearm skin (zero clipping into bone/flesh!)
      const makeHandle = (sz: number) =>
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.068, -0.112, sz),
            new THREE.Vector3(-0.062, -0.015, sz),
            new THREE.Vector3(-0.046, 0.036, sz),
            new THREE.Vector3(0.0, 0.045, sz),
            new THREE.Vector3(0.046, 0.036, sz),
            new THREE.Vector3(0.062, -0.015, sz),
            new THREE.Vector3(0.068, -0.112, sz)
          ]),
          28,
          0.0058,
          10,
          false
        );
      return {
        primary: makeHandle(-0.022),
        secondary: makeHandle(0.022)
      };
    }
    return null;
  }, [tryOnBagMode]);

  useEffect(() => {
    return () => {
      bagStrapGeos?.primary?.dispose();
      bagStrapGeos?.secondary?.dispose();
    };
  }, [bagStrapGeos]);

  if (!item) return null;
  const id = item.id;

  if (item.slot === 'hat' || id.includes('hat-')) {
    // Blender-style sculpted 3D try-on Women's Hats calibrated to cranium crown (head bone at Y=1.385, group offset +0.08 -> localY=0 is Y=1.465)
    const hatStyle =
      item.hatStyle3D ??
      (id.includes('beret')
        ? 'beret'
        : id.includes('fedora')
          ? 'fedora'
          : id.includes('bucket')
            ? 'bucket'
            : id.includes('sunhat') || id.includes('straw') || id.includes('widebrim')
              ? 'wide_brim'
              : 'baseball_cap');
    const ribbonColor = item.hatRibbonColor ?? '#3b261d';

    if (hatStyle === 'beret') {
      return (
        <group name="tryOnHatBeret" position={[0.010, 0.088, -0.022]} rotation={[-0.14, 0, -0.20]}>
          {/* Snug ribbed wool headband hugging upper hair cleanly */}
          <mesh position={[0, -0.012, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.088, 0.012, 12, 32]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.86} />
          </mesh>
          {/* Sculpted puffy Parisian wool beret crown */}
          <mesh position={[0.008, 0.020, -0.006]} scale={[1.20, 0.42, 1.16]} castShadow>
            <sphereGeometry args={[0.105, 28, 18]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.84} />
          </mesh>
          {/* Delicate gold brooch emblem on side */}
          <mesh position={[0.082, 0.006, 0.045]} rotation={[0, 0.5, 0]}>
            <sphereGeometry args={[0.009, 10, 8]} />
            <meshStandardMaterial color={ribbonColor} metalness={0.85} roughness={0.22} />
          </mesh>
          {/* Classic beret top stem */}
          <mesh position={[0.008, 0.064, -0.006]} rotation={[0.08, 0, -0.12]} castShadow>
            <cylinderGeometry args={[0.0038, 0.005, 0.018, 10]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.88} />
          </mesh>
        </group>
      );
    }

    if (hatStyle === 'bucket') {
      return (
        <group name="tryOnHatBucket" position={[0, 0.080, -0.010]} rotation={[-0.08, 0, 0.03]}>
          {/* Softly flared downward-sloped bell brim */}
          <mesh position={[0, -0.014, 0]} castShadow>
            <cylinderGeometry args={[0.104, 0.162, 0.056, 36, 1, true]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.80} side={THREE.DoubleSide} />
          </mesh>
          {/* Subtle stitched brim edge ring */}
          <mesh position={[0, -0.041, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.160, 0.0038, 8, 36]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.84} />
          </mesh>
          {/* Tapered rounded crown */}
          <mesh position={[0, 0.042, 0]} castShadow>
            <cylinderGeometry args={[0.090, 0.104, 0.080, 32]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.082, 0]} scale={[1, 0.18, 1]} castShadow>
            <sphereGeometry args={[0.090, 24, 12]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.78} />
          </mesh>
          {/* Contrast tweed/cotton hatband & tiny gold tag */}
          <mesh position={[0, 0.014, 0]}>
            <cylinderGeometry args={[0.1025, 0.105, 0.018, 32]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.48} />
          </mesh>
          <mesh position={[0.096, 0.014, 0.040]} rotation={[0, 1.15, 0]}>
            <boxGeometry args={[0.018, 0.009, 0.004]} />
            <meshStandardMaterial color="#e3c06c" metalness={0.90} roughness={0.18} />
          </mesh>
        </group>
      );
    }

    if (hatStyle === 'fedora') {
      return (
        <group name="tryOnHatFedora" position={[0, 0.086, -0.012]} rotation={[-0.10, 0, -0.04]}>
          {/* Tailored gently curved felt fedora brim */}
          <mesh position={[0, -0.004, 0]} scale={[1.0, 0.14, 1.14]} castShadow>
            <cylinderGeometry args={[0.168, 0.174, 0.032, 36]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.74} />
          </mesh>
          {/* Subtle rolled outer brim edge */}
          <mesh position={[0, -0.002, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.0, 1.14, 1.0]}>
            <torusGeometry args={[0.170, 0.0045, 8, 36]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.76} />
          </mesh>
          {/* Sculpted teardrop pinched felt crown */}
          <mesh position={[0, 0.044, 0]} scale={[0.96, 1.0, 1.10]} castShadow>
            <cylinderGeometry args={[0.080, 0.101, 0.094, 30]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.74} />
          </mesh>
          {/* Twin subtle top ridge lobes forming authentic center crown crease */}
          {([-0.032, 0.032] as const).map((rx, ri) => (
            <mesh key={`ridge-${ri}`} position={[rx, 0.089, -0.004]} scale={[0.58, 0.32, 1.25]} castShadow>
              <sphereGeometry args={[0.056, 16, 12]} />
              <meshStandardMaterial color={item.colorHex} roughness={0.74} />
            </mesh>
          ))}
          {/* Luxury grosgrain ribbon band + brass buckle accent */}
          <mesh position={[0, 0.015, 0]} scale={[0.97, 1.0, 1.11]}>
            <cylinderGeometry args={[0.099, 0.102, 0.022, 32]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.38} />
          </mesh>
          <mesh position={[0.098, 0.015, 0.016]} rotation={[0, 0.16, 0]}>
            <boxGeometry args={[0.007, 0.024, 0.028]} />
            <meshStandardMaterial color="#e0bc66" metalness={0.88} roughness={0.20} />
          </mesh>
        </group>
      );
    }

    if (hatStyle === 'wide_brim') {
      return (
        <group name="tryOnHatSunhat" position={[0, 0.090, -0.014]} rotation={[-0.10, 0, 0]}>
          {/* Wide woven sun-shading brim with smooth feminine contour */}
          <mesh position={[0, -0.006, 0]} castShadow>
            <cylinderGeometry args={[0.108, 0.228, 0.020, 40, 1, true]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.78} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, -0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
            <ringGeometry args={[0.095, 0.227, 40]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.78} side={THREE.DoubleSide} />
          </mesh>
          {/* Contoured woven crown */}
          <mesh position={[0, 0.038, 0]} castShadow>
            <cylinderGeometry args={[0.086, 0.100, 0.078, 32]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.76} />
          </mesh>
          <mesh position={[0, 0.076, 0]} scale={[1, 0.22, 1]} castShadow>
            <sphereGeometry args={[0.086, 24, 12]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.76} />
          </mesh>
          {/* Silk grosgrain ribbon band */}
          <mesh position={[0, 0.012, 0]}>
            <cylinderGeometry args={[0.0985, 0.1015, 0.020, 32]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.42} />
          </mesh>
          {/* Side silk bow loops & trailing ribbon tails */}
          <group position={[0.096, 0.012, 0.018]} rotation={[0, 0.18, 0]}>
            <mesh position={[0.008, 0.006, -0.018]} rotation={[0.2, 0.3, 0]}>
              <sphereGeometry args={[0.014, 12, 10]} />
              <meshStandardMaterial color={ribbonColor} roughness={0.40} />
            </mesh>
            <mesh position={[0.008, 0.006, 0.018]} rotation={[-0.2, -0.3, 0]}>
              <sphereGeometry args={[0.014, 12, 10]} />
              <meshStandardMaterial color={ribbonColor} roughness={0.40} />
            </mesh>
            <mesh position={[0.010, -0.018, 0.010]} rotation={[0.18, 0, -0.22]}>
              <boxGeometry args={[0.003, 0.036, 0.012]} />
              <meshStandardMaterial color={ribbonColor} roughness={0.40} />
            </mesh>
          </group>
        </group>
      );
    }

    if (hatStyle === 'straw_bow_cloche') {
      return (
        <group name="tryOnHatStrawBowCloche" position={[0, 0.084, -0.012]} rotation={[-0.08, 0, 0.02]}>
          {/* Gently sloping woven straw cloche sun brim */}
          <mesh position={[0, -0.016, 0]} castShadow>
            <cylinderGeometry args={[0.102, 0.194, 0.056, 40, 1, true]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.86} side={THREE.DoubleSide} />
          </mesh>
          {/* Woven straw brim edge rib */}
          <mesh position={[0, -0.043, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.193, 0.0045, 8, 40]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.88} />
          </mesh>
          {/* Rounded woven straw dome crown */}
          <mesh position={[0, 0.036, 0]} castShadow>
            <cylinderGeometry args={[0.088, 0.102, 0.072, 34]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.070, 0]} scale={[1, 0.42, 1]} castShadow>
            <sphereGeometry args={[0.089, 26, 14]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.86} />
          </mesh>
          {/* Burlap / linen ribbon hatband */}
          <mesh position={[0, 0.014, 0]}>
            <cylinderGeometry args={[0.100, 0.1035, 0.022, 34]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.78} />
          </mesh>
          {/* Signature oversized 3D sculpted burlap/cream bow on front-right brim */}
          <group position={[0.076, 0.014, 0.078]} rotation={[0.16, 0.72, -0.08]}>
            {/* Center knot */}
            <mesh castShadow>
              <boxGeometry args={[0.022, 0.024, 0.018]} />
              <meshStandardMaterial color={ribbonColor} roughness={0.80} />
            </mesh>
            {/* Left & right wide pleated bow wings */}
            {([-1, 1] as const).map((s) => (
              <group key={`bow-${s}`}>
                <mesh position={[s * 0.044, 0.014, 0.004]} rotation={[0.08, -s * 0.22, s * 0.26]} scale={[1.45, 0.85, 0.35]} castShadow>
                  <sphereGeometry args={[0.032, 14, 10]} />
                  <meshStandardMaterial color={ribbonColor} roughness={0.82} />
                </mesh>
                <mesh position={[s * 0.040, -0.018, 0.008]} rotation={[-0.12, -s * 0.18, -s * 0.36]} castShadow>
                  <boxGeometry args={[0.056, 0.030, 0.006]} />
                  <meshStandardMaterial color={ribbonColor} roughness={0.82} />
                </mesh>
              </group>
            ))}
          </group>
        </group>
      );
    }

    if (hatStyle === 'newsboy') {
      return (
        <group name="tryOnHatNewsboy" position={[0, 0.078, -0.014]} rotation={[-0.08, 0, -0.04]}>
          {/* Snug structured crown band */}
          <mesh position={[0, 0.004, 0]} castShadow>
            <cylinderGeometry args={[0.098, 0.097, 0.024, 32]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.82} />
          </mesh>
          {/* Puffed 8-panel newsboy beret dome */}
          <mesh position={[0, 0.046, -0.012]} scale={[1.18, 0.56, 1.22]} castShadow>
            <sphereGeometry args={[0.102, 28, 16]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.84} />
          </mesh>
          {/* Crown top button */}
          <mesh position={[0, 0.102, -0.012]}>
            <sphereGeometry args={[0.008, 10, 8]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.78} />
          </mesh>
          {/* Short curved newsboy front bill */}
          <mesh position={[0, -0.004, 0.102]} rotation={[0.30, 0, 0]} scale={[1.02, 0.18, 0.92]} castShadow>
            <cylinderGeometry args={[0.080, 0.086, 0.018, 24, 1, false, -Math.PI * 0.42, Math.PI * 0.84]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.72} />
          </mesh>
          {/* Front decorative leather/braid strap & twin metallic side buttons */}
          <mesh position={[0, 0.010, 0.014]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.099, 0.0048, 8, 28, Math.PI]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.32} metalness={0.35} />
          </mesh>
          {([-1, 1] as const).map((s) => (
            <mesh key={`nbtn-${s}`} position={[s * 0.096, 0.008, 0.032]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.0085, 0.0085, 0.005, 12]} />
              <meshStandardMaterial color={ribbonColor} metalness={0.86} roughness={0.22} />
            </mesh>
          ))}
        </group>
      );
    }

    if (hatStyle === 'uv_visor') {
      return (
        <group name="tryOnHatUvVisor" position={[0, 0.076, -0.006]} rotation={[-0.08, 0, 0]}>
          {/* Open-top headband arch so ponytail/hair flows naturally out top */}
          <mesh position={[0, 0.012, 0]} castShadow>
            <cylinderGeometry args={[0.098, 0.101, 0.044, 32, 1, true]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.68} side={THREE.DoubleSide} />
          </mesh>
          {/* Extra-wide UPF50+ contoured sun-blocking visor brim */}
          <mesh position={[0, -0.004, 0.055]} rotation={[0.16, 0, 0]} scale={[1.26, 0.12, 1.38]} castShadow>
            <cylinderGeometry args={[0.118, 0.168, 0.022, 34, 1, false, -Math.PI * 0.62, Math.PI * 1.24]} />
            <meshStandardMaterial color={item.colorHex} roughness={0.65} side={THREE.DoubleSide} />
          </mesh>
          {/* Contrast satin ribbon accent + floral rosette on right temple */}
          <mesh position={[0, 0.014, 0]}>
            <cylinderGeometry args={[0.1005, 0.1025, 0.012, 32, 1, true]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.44} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0.098, 0.016, 0.042]} rotation={[0, 0.4, 0]}>
            <torusGeometry args={[0.014, 0.005, 8, 16]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.46} />
          </mesh>
        </group>
      );
    }

    // Classic contoured cotton fashion baseball cap with front emblem
    return (
      <group name="tryOnHatCap" position={[0, 0.074, -0.008]} rotation={[-0.08, 0, 0]}>
        {/* 6-panel domed cap crown hugging cranium snugly */}
        <mesh scale={[1.02, 0.92, 1.06]} castShadow>
          <sphereGeometry args={[0.099, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
          <meshStandardMaterial color={item.colorHex} roughness={0.78} side={THREE.DoubleSide} />
        </mesh>
        {/* Top crown button */}
        <mesh position={[0, 0.092, 0]}>
          <sphereGeometry args={[0.0075, 10, 8]} />
          <meshStandardMaterial color={item.colorHex} roughness={0.72} />
        </mesh>
        {/* Front signature emblem / inverted triangle plate */}
        <mesh position={[0, 0.036, 0.100]} rotation={[-0.28, 0, Math.PI]}>
          <coneGeometry args={[0.013, 0.016, 3]} />
          <meshStandardMaterial color={ribbonColor} metalness={0.76} roughness={0.25} />
        </mesh>
        {/* Curved front sun visor bill projecting forward */}
        <mesh position={[0, 0.002, 0.106]} rotation={[0.22, 0, 0]} scale={[1.06, 0.16, 1.18]} castShadow>
          <cylinderGeometry args={[0.084, 0.090, 0.022, 24, 1, false, -Math.PI * 0.42, Math.PI * 0.84]} />
          <meshStandardMaterial color={item.colorHex} roughness={0.76} />
        </mesh>
        {/* Rear metal adjuster buckle */}
        <mesh position={[0, 0.006, -0.102]}>
          <boxGeometry args={[0.022, 0.009, 0.006]} />
          <meshStandardMaterial color="#d9b76a" metalness={0.88} roughness={0.22} />
        </mesh>
      </group>
    );
  }

  if (id.includes('sunglasses') || id.includes('eyewear') || id.includes('glasses')) {
    // Blender-detailed luxury sunglasses / cat-eye eyewear calibrated precisely to eye level & ear temples!
    // Head joint Y=1.385, group offset +0.08 -> localY=0 is Y=1.465; eyes are at Y=1.478 -> localY=+0.012, Z=+0.118!
    const isCatEye = id.includes('cateye') || id.includes('rose');
    const rimColor = isCatEye ? '#d99a7c' : item.colorHex;
    const lensTint = isCatEye ? '#241820' : '#11151d';
    return (
      <group name="tryOnEyewear" position={[0, 0.012, 0.118]}>
        {([-1, 1] as const).map((side) => (
          <group
            key={side}
            position={[side * 0.032, 0, 0]}
            rotation={[0, -side * 0.10, isCatEye ? side * 0.11 : 0]}
          >
            {/* Sculpted outer glossy frame rim */}
            <mesh scale={[1.18, 0.84, 0.72]}>
              <torusGeometry args={[0.021, 0.0028, 10, 26]} />
              <meshPhysicalMaterial color={rimColor} roughness={0.16} metalness={0.62} clearcoat={0.9} />
            </mesh>
            {/* Translucent glossy gradient-tinted lens */}
            <mesh position={[0, 0, -0.0005]} scale={[1.16, 0.82, 0.18]}>
              <cylinderGeometry args={[0.0205, 0.0205, 0.004, 24]} />
              <meshPhysicalMaterial
                color={lensTint}
                roughness={0.06}
                metalness={0.18}
                clearcoat={1.0}
                transparent
                opacity={0.78}
              />
            </mesh>
          </group>
        ))}
        {/* Curved metallic nose bridge + delicate nose pads */}
        <mesh position={[0, 0.004, 0.002]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0018, 0.0018, 0.018, 10]} />
          <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} />
        </mesh>
        {([-1, 1] as const).map((side) => (
          <mesh key={`pad-${side}`} position={[side * 0.009, -0.004, -0.006]} rotation={[0.2, side * 0.4, 0]}>
            <sphereGeometry args={[0.0032, 8, 6]} />
            <meshStandardMaterial color="#e8decb" roughness={0.35} transparent opacity={0.7} />
          </mesh>
        ))}
        {/* Twin slender temple arms curving cleanly back over both ears */}
        {([-1, 1] as const).map((side) => (
          <group key={`temple-${side}`}>
            {/* Hinge stud */}
            <mesh position={[side * 0.059, 0.005, -0.004]}>
              <boxGeometry args={[0.006, 0.0045, 0.006]} />
              <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.92} />
            </mesh>
            {/* Main straight temple arm running cleanly outside cheekbones to above ear */}
            <mesh position={[side * 0.066, 0.004, -0.062]} rotation={[0, -side * 0.10, 0]}>
              <boxGeometry args={[0.0028, 0.0038, 0.118]} />
              <meshStandardMaterial color={rimColor} roughness={0.22} metalness={0.55} />
            </mesh>
            {/* Curved ear-hook tip tucking gently behind the ear */}
            <mesh position={[side * 0.070, -0.010, -0.126]} rotation={[0.58, 0, 0]}>
              <boxGeometry args={[0.0030, 0.0038, 0.032]} />
              <meshStandardMaterial color={rimColor} roughness={0.26} metalness={0.45} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (id.includes('watch')) {
    // Luxury wristwatch worn neatly around the left wrist
    return (
      <group position={[0, 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh>
          <torusGeometry args={[0.028, 0.0055, 10, 22]} />
          <meshStandardMaterial color={item.colorHex} roughness={0.18} metalness={0.92} />
        </mesh>
        <mesh position={[0, 0.028, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.007, 18]} />
          <meshStandardMaterial color="#e6c165" roughness={0.14} metalness={0.95} />
        </mesh>
        <mesh position={[0, 0.031, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.003, 18]} />
          <meshStandardMaterial color={id.includes('emerald') ? '#0d4f3c' : '#14263e'} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (tryOnBagMode === 'shoulder') {
    const accent = item.accentColorHex ?? '#e5c165';
    const isBucket = item.bagStyle3D === 'bucket_bag';
    // Refined quilted flap / satchel / pleated bucket shoulder bag worn cleanly over left shoulder
    return (
      <group name="tryOnBagShoulder">
        {bagStrapGeos?.primary && (
          <mesh geometry={bagStrapGeos.primary} castShadow>
            <meshStandardMaterial
              color={isBucket ? item.colorHex : '#d8b468'}
              roughness={isBucket ? 0.42 : 0.24}
              metalness={isBucket ? 0.15 : 0.88}
            />
          </mesh>
        )}
        <group position={[0.234, -0.145, -0.056]} rotation={[-0.08, 0.04, 0]}>
          {isBucket ? (
            <>
              {/* Softly pleated cylindrical bucket bag */}
              <mesh castShadow>
                <cylinderGeometry args={[0.068, 0.056, 0.156, 18]} />
                <meshPhysicalMaterial color={item.colorHex} roughness={0.34} clearcoat={0.26} />
              </mesh>
              <mesh position={[0, 0.068, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.064, 0.006, 8, 22]} />
                <meshStandardMaterial color={accent} roughness={0.35} metalness={0.4} />
              </mesh>
              <mesh position={[0.064, -0.032, 0]}>
                <boxGeometry args={[0.008, 0.014, 0.026]} />
                <meshStandardMaterial color="#e5c165" roughness={0.18} metalness={0.92} />
              </mesh>
            </>
          ) : (
            <>
              {/* Slimmer structured quilted leather body with rounded corner bolsters */}
              <mesh castShadow>
                <boxGeometry args={[0.062, 0.136, 0.174]} />
                <meshPhysicalMaterial color={item.colorHex} roughness={0.34} clearcoat={0.28} />
              </mesh>
              {([-0.086, 0.086] as const).map((dz, ci) => (
                <mesh key={ci} position={[0, 0, dz]}>
                  <cylinderGeometry args={[0.030, 0.030, 0.134, 12]} />
                  <meshPhysicalMaterial color={item.colorHex} roughness={0.34} clearcoat={0.28} />
                </mesh>
              ))}
              {/* Front envelope flap */}
              <mesh position={[0.031, 0.026, 0]}>
                <boxGeometry args={[0.007, 0.068, 0.170]} />
                <meshPhysicalMaterial color={item.colorHex} roughness={0.30} clearcoat={0.32} />
              </mesh>
              {/* Gold/silver turn-lock clasp & twin strap D-rings */}
              <mesh position={[0.037, 0.002, 0]}>
                <boxGeometry args={[0.007, 0.016, 0.026]} />
                <meshStandardMaterial color={accent} roughness={0.18} metalness={0.92} />
              </mesh>
              {([-0.056, 0.056] as const).map((dz, di) => (
                <mesh key={di} position={[0, 0.070, dz]} rotation={[0, Math.PI * 0.5, 0]}>
                  <torusGeometry args={[0.0085, 0.0020, 8, 16]} />
                  <meshStandardMaterial color="#e5c165" roughness={0.18} metalness={0.92} />
                </mesh>
              ))}
            </>
          )}
        </group>
      </group>
    );
  }

  if (tryOnBagMode === 'elbow') {
    const isStrawBow = item.bagStyle3D === 'straw_bow_tote';
    const accent = item.accentColorHex ?? '#e5c165';
    // Refined structured Birkin/office tote OR woven straw bow beach tote carried on left forearm
    return (
      <group name="tryOnBagElbow" position={[0, 0.082, 0]} rotation={[Math.PI * 0.5 + 0.16, 0, 0.16]}>
        {bagStrapGeos?.primary && (
          <mesh geometry={bagStrapGeos.primary} castShadow>
            <meshPhysicalMaterial
              color={item.colorHex}
              roughness={isStrawBow ? 0.85 : 0.34}
              clearcoat={isStrawBow ? 0 : 0.30}
            />
          </mesh>
        )}
        {bagStrapGeos?.secondary && (
          <mesh geometry={bagStrapGeos.secondary} castShadow>
            <meshPhysicalMaterial
              color={item.colorHex}
              roughness={isStrawBow ? 0.85 : 0.34}
              clearcoat={isStrawBow ? 0 : 0.30}
            />
          </mesh>
        )}
        <group position={[0, -0.184, 0]}>
          {isStrawBow ? (
            <>
              {/* Tapered woven straw basket beach tote body */}
              <mesh scale={[1.38, 1.0, 0.62]} castShadow>
                <cylinderGeometry args={[0.086, 0.058, 0.164, 24]} />
                <meshStandardMaterial color={item.colorHex} roughness={0.88} />
              </mesh>
              {/* Natural burlap/cream lower colorblock weave band */}
              <mesh position={[0, -0.054, 0]} scale={[1.38, 1.0, 0.63]}>
                <cylinderGeometry args={[0.068, 0.058, 0.054, 24]} />
                <meshStandardMaterial color={accent} roughness={0.90} />
              </mesh>
              {/* Sculpted oversized 3D front bow on both faces */}
              {([-1, 1] as const).map((face) => (
                <group key={`sbow-${face}`} position={[0, 0.022, face * 0.052]}>
                  <mesh>
                    <boxGeometry args={[0.020, 0.022, 0.014]} />
                    <meshStandardMaterial color={accent} roughness={0.82} />
                  </mesh>
                  {([-1, 1] as const).map((s) => (
                    <mesh
                      key={`wing-${s}`}
                      position={[s * 0.042, 0.004, face * 0.004]}
                      rotation={[0, 0, s * 0.20]}
                      scale={[1.45, 0.92, 0.35]}
                    >
                      <sphereGeometry args={[0.028, 12, 10]} />
                      <meshStandardMaterial color={accent} roughness={0.82} />
                    </mesh>
                  ))}
                </group>
              ))}
            </>
          ) : (
            <>
              <mesh castShadow>
                <boxGeometry args={[0.182, 0.144, 0.070]} />
                <meshPhysicalMaterial color={item.colorHex} roughness={0.30} clearcoat={0.38} />
              </mesh>
              {/* Rounded side gussets for realistic leather tote volume */}
              {([-0.090, 0.090] as const).map((dx, gi) => (
                <mesh key={gi} position={[dx, 0, 0]}>
                  <cylinderGeometry args={[0.034, 0.034, 0.142, 12]} />
                  <meshPhysicalMaterial color={item.colorHex} roughness={0.30} clearcoat={0.38} />
                </mesh>
              ))}
              {/* Belted leather front strap & top collar trim */}
              <mesh position={[0, 0.070, 0]}>
                <boxGeometry args={[0.178, 0.009, 0.064]} />
                <meshStandardMaterial color="#231c1a" roughness={0.55} />
              </mesh>
              <mesh position={[0, 0.028, 0.036]}>
                <boxGeometry args={[0.172, 0.012, 0.004]} />
                <meshPhysicalMaterial color={item.colorHex} roughness={0.28} clearcoat={0.36} />
              </mesh>
              {/* Signature lock & hanging padlock hardware */}
              <mesh position={[0, 0.026, 0.039]}>
                <boxGeometry args={[0.026, 0.018, 0.008]} />
                <meshStandardMaterial color={accent} roughness={0.16} metalness={0.94} />
              </mesh>
              <mesh position={[0, 0.004, 0.041]}>
                <boxGeometry args={[0.015, 0.020, 0.008]} />
                <meshStandardMaterial color={accent} roughness={0.16} metalness={0.94} />
              </mesh>
              <mesh position={[0, 0.015, -0.037]}>
                <boxGeometry args={[0.025, 0.018, 0.008]} />
                <meshStandardMaterial color={accent} roughness={0.16} metalness={0.94} />
              </mesh>
              {/* 4 miniature metallic bottom protective feet */}
              {([-0.068, 0.068] as const).map((fx, fi) =>
                ([-0.024, 0.024] as const).map((fz, fzi) => (
                  <mesh key={`${fi}-${fzi}`} position={[fx, -0.074, fz]}>
                    <cylinderGeometry args={[0.004, 0.004, 0.004, 8]} />
                    <meshStandardMaterial color="#e5c165" roughness={0.18} metalness={0.94} />
                  </mesh>
                ))
              )}
            </>
          )}
        </group>
      </group>
    );
  }

  if (tryOnBagMode === 'hand') {
    // Sleek blush-pink evening clutch cradled cleanly by left fingertips (anchored to hand_l)
    return (
      <group name="tryOnBagHand" position={[0.028, 0.152, 0.022]} rotation={[0.12, 0.42, Math.PI]}>
        <mesh castShadow>
          <boxGeometry args={[0.032, 0.104, 0.184]} />
          <meshPhysicalMaterial color={item.colorHex} roughness={0.28} clearcoat={0.44} />
        </mesh>
        <mesh position={[0.016, 0.022, 0]}>
          <boxGeometry args={[0.005, 0.048, 0.178]} />
          <meshPhysicalMaterial color={item.colorHex} roughness={0.26} clearcoat={0.48} />
        </mesh>
        <mesh position={[0.019, 0.002, 0]}>
          <boxGeometry args={[0.006, 0.013, 0.030]} />
          <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} />
        </mesh>
      </group>
    );
  }

  if (id.includes('diamond') || id.includes('rosegold')) {
    return (
      <group position={[0, -0.116, 0.011]}>
        <mesh rotation={[Math.PI / 2 + 0.18, 0, 0]}>
          <torusGeometry args={[0.058, 0.0042, 10, 28]} />
          <meshStandardMaterial color={item.colorHex} roughness={0.14} metalness={0.95} />
        </mesh>
        <mesh position={[0, -0.011, 0.060]}>
          <octahedronGeometry args={[0.0105, 0]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.04} clearcoat={1} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={[0, -0.116, 0.011]}>
      <mesh rotation={[Math.PI / 2 + 0.18, 0, 0]}>
        <torusGeometry args={[0.059, 0.0065, 10, 24]} />
        <meshStandardMaterial color={item.colorHex} roughness={0.2} metalness={0.28} />
      </mesh>
    </group>
  );
}

/**
 * Blender-detailed 3D Try-On Footwear (Stiletto High Heels & Mary Jane Flats)
 * Portaled onto `foot_l` / `foot_r` with the exact decomposed inverse-bind matrix so every shoe
 * wraps around the character's measured bare foot (Xâˆˆ[0.048,0.138], Yâˆˆ[0.051,0.140], Zâˆˆ[-0.012,0.199])
 * to the millimeter while touching the floor cleanly at Y=0!
 */
/**
 * Detailed 3D Inline Roller Skate ("Giáº§y trÆ°á»£t Patin" â€” Há»“ng / Xanh / Äá») portaled onto
 * `foot_l` / `foot_r` with CNC aluminum rail, hard sport boot, ankle cuff & 4 spinning glowing wheels!
 */
function PatinSkateAttachment({
  colorId,
  side,
  bindInvMatrix
}: {
  colorId: PatinColorId;
  side: 'left' | 'right';
  bindInvMatrix: THREE.Matrix4;
}) {
  const { pos, quat, scl } = useMemo(() => {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    bindInvMatrix.decompose(p, q, s);
    return { pos: p, quat: q, scl: s };
  }, [bindInvMatrix]);

  const wheelRefs = useRef<Array<THREE.Object3D | null>>([null, null, null, null]);
  useFrame(() => {
    const spin = liveSportGearState.wheelSpin;
    for (let i = 0; i < 4; i++) {
      const w = wheelRefs.current[i];
      if (w) w.rotation.x = spin;
    }
  });

  const pal = PATIN_PALETTES[colorId] ?? PATIN_PALETTES.pink;
  const sign = side === 'left' ? 1 : -1;
  const cx = sign * 0.094;
  const wheelZ = [-0.024, 0.048, 0.120, 0.192];

  return (
    <group position={pos} quaternion={quat} scale={scl}>
      <group name={`patinSkate_${side}`}>
        {/* Wider, chunkier rounded cushioned sole/midsole platform ("bàn/đế to hơn, các góc bo tròn hơn") */}
        <mesh
          position={[cx, 0.056, 0.088]}
          castShadow
          geometry={getSharedRoundedBoxGeo(0.118, 0.022, 0.276, 0.018, 0.009)}
        >
          <meshPhysicalMaterial color={pal.cuffHex} roughness={0.30} clearcoat={0.48} />
        </mesh>

        {/* Plump, smoothly rounded hard-shell lower boot body */}
        <mesh
          position={[cx, 0.084, 0.086]}
          castShadow
          geometry={getSharedRoundedBoxGeo(0.112, 0.064, 0.238, 0.030, 0.020)}
        >
          <meshPhysicalMaterial color={pal.bootHex} roughness={0.25} clearcoat={0.68} />
        </mesh>

        {/* Wide sculpted rounded toe dome */}
        <mesh position={[cx, 0.078, 0.192]} scale={[1.04, 0.76, 1.16]} castShadow>
          <sphereGeometry args={[0.054, 18, 14]} />
          <meshPhysicalMaterial color={pal.bootHex} roughness={0.25} clearcoat={0.68} />
        </mesh>

        {/* Wide sculpted rounded heel cup */}
        <mesh position={[cx, 0.088, -0.014]} scale={[1.02, 0.88, 0.96]} castShadow>
          <sphereGeometry args={[0.054, 18, 14]} />
          <meshPhysicalMaterial color={pal.cuffHex} roughness={0.30} clearcoat={0.45} />
        </mesh>

        {/* SHORT low-cut rounded ankle cuff + soft padded torus collar ("ống ngắn hơn" — top ~0.148m instead of 0.208m!) */}
        <mesh position={[cx, 0.122, 0.034]} castShadow>
          <cylinderGeometry args={[0.054, 0.057, 0.048, 22]} />
          <meshPhysicalMaterial color={pal.cuffHex} roughness={0.28} clearcoat={0.48} />
        </mesh>
        <mesh position={[cx, 0.145, 0.034]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.052, 0.0085, 10, 22]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.62} />
        </mesh>

        {/* Rounded 45-deg instep buckle strap */}
        <mesh
          position={[cx, 0.120, 0.098]}
          rotation={[0.32, 0, 0]}
          geometry={getSharedRoundedBoxGeo(0.114, 0.018, 0.030, 0.008, 0.006)}
        >
          <meshStandardMaterial color="#f1f5f9" metalness={0.72} roughness={0.24} />
        </mesh>

        {/* Sporty white front laces */}
        {[0.126, 0.152, 0.176].map((lz, i) => (
          <mesh
            key={i}
            position={[cx, 0.114 - i * 0.012, lz]}
            rotation={[0.28, 0, 0]}
            geometry={getSharedRoundedBoxGeo(0.062, 0.008, 0.013, 0.003, 0.003)}
          >
            <meshStandardMaterial color={pal.laceHex} roughness={0.6} />
          </mesh>
        ))}

        {/* Wider, rounded CNC brushed-aluminum wheel frame chassis */}
        <mesh
          position={[cx, 0.034, 0.086]}
          castShadow
          geometry={getSharedRoundedBoxGeo(0.058, 0.028, 0.272, 0.012, 0.008)}
        >
          <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.2} />
        </mesh>

        {/* 4 Plump Rounded Inline PU Wheels with Metallic Hub Bearings */}
        {wheelZ.map((wz, idx) => (
          <group
            key={idx}
            ref={(el) => {
              wheelRefs.current[idx] = el;
            }}
            position={[cx, 0.006, wz]}
          >
            <mesh rotation={[0, Math.PI / 2, 0]} castShadow>
              <torusGeometry args={[0.021, 0.0115, 12, 22]} />
              <meshStandardMaterial
                color={pal.wheelHex}
                emissive={pal.bootHex}
                emissiveIntensity={0.44}
                roughness={0.24}
              />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.015, 0.015, 0.022, 14]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.86} roughness={0.20} />
            </mesh>
          </group>
        ))}

        {/* Smoothly rounded rear rubber heel brake block (right skate) */}
        {side === 'right' && (
          <mesh
            position={[cx, 0.022, -0.068]}
            geometry={getSharedRoundedBoxGeo(0.044, 0.034, 0.038, 0.010, 0.008)}
          >
            <meshStandardMaterial color="#1e293b" roughness={0.82} />
          </mesh>
        )}
      </group>
    </group>
  );
}
/**
 * Detailed 3D Rideable Colorful Youth Kick Scooter ("Xe Scooter tráº» trung") mounted beneath
 * the standing character with steerable T-bar stem, LED deck rails, and spinning PU wheels!
 */
function RideableKickScooterMesh({ colorId }: { colorId: KickScooterColorId }) {
  const forkRef = useRef<THREE.Group>(null);
  const frontWheelRef = useRef<THREE.Mesh>(null);
  const rearWheelRef = useRef<THREE.Mesh>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const leftGripRef = useRef<THREE.Mesh>(null);
  const rightGripRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    liveSportGearState.kickBodyObj = bodyRef.current;
    liveSportGearState.kickForkObj = forkRef.current;
    liveSportGearState.kickLeftGripObj = leftGripRef.current;
    liveSportGearState.kickRightGripObj = rightGripRef.current;
    return () => {
      if (liveSportGearState.kickBodyObj === bodyRef.current) {
        liveSportGearState.kickBodyObj = null;
        liveSportGearState.kickForkObj = null;
        liveSportGearState.kickLeftGripObj = null;
        liveSportGearState.kickRightGripObj = null;
      }
    };
  }, []);

  useFrame(() => {
    if (forkRef.current) {
      forkRef.current.rotation.y = liveSportGearState.steerAngle;
    }
    if (frontWheelRef.current) {
      frontWheelRef.current.rotation.x = liveSportGearState.wheelSpin;
    }
    if (rearWheelRef.current) {
      rearWheelRef.current.rotation.x = liveSportGearState.wheelSpin;
    }
    if (bodyRef.current) {
      bodyRef.current.rotation.z = liveSportGearState.leanAngle * 0.55;
    }
    liveSportGearState.kickBodyObj = bodyRef.current;
    liveSportGearState.kickForkObj = forkRef.current;
    liveSportGearState.kickLeftGripObj = leftGripRef.current;
    liveSportGearState.kickRightGripObj = rightGripRef.current;
  });

  const pal = KICK_SCOOTER_PALETTES[colorId] ?? KICK_SCOOTER_PALETTES.cyan;

  return (
    <group ref={bodyRef} name="rideable-kick-scooter">
      {/* Main sculpted aluminum foot deck */}
      <mesh position={[0, 0.095, 0.04]} castShadow receiveShadow>
        <boxGeometry args={[0.185, 0.032, 0.64]} />
        <meshPhysicalMaterial color={pal.deckHex} roughness={0.26} metalness={0.25} clearcoat={0.65} />
      </mesh>
      {/* Anti-slip dark grip tape center strip */}
      <mesh position={[0, 0.112, 0.03]}>
        <boxGeometry args={[0.145, 0.005, 0.54]} />
        <meshStandardMaterial color="#1e293b" roughness={0.92} />
      </mesh>
      {/* Glowing LED side strips along both deck edges */}
      {([-0.094, 0.094] as const).map((sx, idx) => (
        <mesh key={idx} position={[sx, 0.095, 0.04]}>
          <boxGeometry args={[0.009, 0.014, 0.58]} />
          <meshStandardMaterial
            color={pal.accentHex}
            emissive={pal.stemHex}
            emissiveIntensity={1.25}
            roughness={0.2}
          />
        </mesh>
      ))}
      {/* Angled head-tube neck connecting deck to front steering column */}
      <mesh position={[0, 0.165, 0.365]} rotation={[0.48, 0, 0]} castShadow>
        <boxGeometry args={[0.072, 0.055, 0.18]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.24} />
      </mesh>

      {/* Rear wheel & foot-fender brake */}
      <mesh
        ref={rearWheelRef}
        position={[0, 0.082, -0.32]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry args={[0.082, 0.082, 0.042, 20]} />
        <meshStandardMaterial color="#1e293b" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.082, -0.32]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.048, 0.048, 0.046, 16]} />
        <meshStandardMaterial
          color={pal.stemHex}
          emissive={pal.deckHex}
          emissiveIntensity={0.45}
          metalness={0.5}
          roughness={0.25}
        />
      </mesh>
      <mesh position={[0, 0.155, -0.275]} rotation={[-0.42, 0, 0]}>
        <boxGeometry args={[0.078, 0.016, 0.14]} />
        <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.32} />
      </mesh>

      {/* Articulated Steerable Front Fork + Telescopic T-Bar Steering Column */}
      <group ref={forkRef} position={[0, 0.082, 0.43]}>
        {/* Front PU wheel */}
        <mesh ref={frontWheelRef} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.082, 0.082, 0.042, 20]} />
          <meshStandardMaterial color="#1e293b" roughness={0.65} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.048, 0.048, 0.046, 16]} />
          <meshStandardMaterial
            color={pal.stemHex}
            emissive={pal.deckHex}
            emissiveIntensity={0.5}
            metalness={0.5}
            roughness={0.25}
          />
        </mesh>
        {/* Front fork blades */}
        {([-0.032, 0.032] as const).map((fx, idx) => (
          <mesh key={idx} position={[fx, 0.065, 0]} castShadow>
            <boxGeometry args={[0.014, 0.15, 0.026]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.84} roughness={0.22} />
          </mesh>
        ))}

        {/* Angled steering stem tilted back so T-bar grips sit squarely inside the rider's hands */}
        <group position={[0, 0.12, 0]} rotation={[-0.14, 0, 0]}>
          {/* Lower stem sleeve */}
          <mesh position={[0, 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.021, 0.023, 0.5, 16]} />
            <meshPhysicalMaterial color={pal.stemHex} roughness={0.24} metalness={0.45} clearcoat={0.6} />
          </mesh>
          {/* Metallic height clamp collar */}
          <mesh position={[0, 0.49, 0]}>
            <cylinderGeometry args={[0.027, 0.027, 0.045, 16]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.18} />
          </mesh>
          {/* Upper telescopic chrome shaft */}
          <mesh position={[0, 0.70, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.018, 0.40, 16]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.86} roughness={0.18} />
          </mesh>
          {/* Mini bright LED headlight on front of stem */}
          <mesh position={[0, 0.81, 0.026]}>
            <boxGeometry args={[0.046, 0.026, 0.028]} />
            <meshStandardMaterial color="#f8fafc" emissive="#fef9c3" emissiveIntensity={1.6} />
          </mesh>
          {/* T-bar horizontal handlebar aligned directly with rider grip height */}
          <mesh position={[0, 0.895, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.015, 0.015, 0.44, 16]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
          </mesh>
          {/* Cushioned rubber grips (Left & Right) */}
          {([-0.165, 0.165] as const).map((gx, idx) => (
            <mesh
              key={idx}
              ref={gx > 0 ? leftGripRef : rightGripRef}
              position={[gx, 0.895, 0]}
              rotation={[0, 0, Math.PI / 2]}
              castShadow
            >
              <cylinderGeometry args={[0.022, 0.022, 0.125, 16]} />
              <meshStandardMaterial color="#1f2937" roughness={0.85} />
            </mesh>
          ))}
          {/* Colored end-caps on handlebar grips */}
          {([-0.23, 0.23] as const).map((gx, idx) => (
            <mesh key={idx} position={[gx, 0.895, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.023, 0.023, 0.014, 16]} />
              <meshStandardMaterial color={pal.deckHex} roughness={0.35} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

function TryOnShoeAttachment({
  item,
  side,
  bindInvMatrix
}: {
  item: CatalogItem;
  side: 'left' | 'right';
  bindInvMatrix: THREE.Matrix4;
}) {
  const { pos, quat, scl } = useMemo(() => {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    bindInvMatrix.decompose(p, q, s);
    return { pos: p, quat: q, scl: s };
  }, [bindInvMatrix]);

  const sign = side === 'left' ? 1 : -1;
  const cx = sign * 0.0928;
  const col = item.colorHex;
  const accent = item.accentColorHex ?? '#e5c165';
  const style =
    item.shoeStyle3D ??
    (item.id.includes('maryjane')
      ? 'mary_jane'
      : item.id.includes('chelsea')
        ? 'chelsea_lug_boot'
        : item.id.includes('sock')
          ? 'sock_boot'
          : item.id.includes('boot')
            ? 'stiletto_boot'
            : item.id.includes('slingback')
              ? 'slingback'
              : item.id.includes('mule')
                ? 'mule'
                : item.id.includes('sandal')
                  ? 'sandal'
                  : 'pointed_heel');

  const isBoot =
    style === 'stiletto_boot' ||
    style === 'block_boot' ||
    style === 'sock_boot' ||
    style === 'chelsea_lug_boot';
  const isMetallicSock = style === 'sock_boot' && item.id.includes('silver');

  return (
    <group position={pos} quaternion={quat} scale={scl}>
      <group name={`tryOnShoe_${side}`}>
        {/* Cushioned leather insole right beneath the bare foot sole (Y=0.046..0.052) */}
        <mesh position={[cx, 0.046, 0.094]} scale={[0.96, 1, 2.38]} castShadow receiveShadow>
          <cylinderGeometry args={[0.048, 0.046, 0.012, 24]} />
          <meshStandardMaterial color="#e6cbb6" roughness={0.55} />
        </mesh>

        {/* Sleek outer sole base directly below insole */}
        <mesh position={[cx, 0.036, 0.098]} scale={[0.98, 1, 2.42]} castShadow>
          <cylinderGeometry args={[0.049, 0.047, 0.012, 24]} />
          <meshStandardMaterial
            color={style === 'chelsea_lug_boot' && item.id.includes('cream') ? '#ebe5da' : '#1b1817'}
            roughness={0.52}
          />
        </mesh>

        {isBoot ? (
          <>
            {/* Sculpted ankle-to-mid-calf boot shaft hugging the lower leg cleanly */}
            <mesh
              position={[cx, style === 'sock_boot' ? 0.175 : 0.145, 0.032]}
              scale={[1.0, 1.0, 1.06]}
              castShadow
            >
              <cylinderGeometry
                args={[
                  style === 'sock_boot' ? 0.048 : 0.055,
                  0.052,
                  style === 'sock_boot' ? 0.210 : 0.155,
                  24
                ]}
              />
              <meshPhysicalMaterial
                color={col}
                roughness={isMetallicSock ? 0.18 : style === 'chelsea_lug_boot' ? 0.62 : 0.26}
                metalness={isMetallicSock ? 0.85 : 0.05}
                clearcoat={style === 'stiletto_boot' ? 0.82 : 0.25}
              />
            </mesh>
            {/* Contoured vamp connecting shaft to toe box */}
            <mesh
              position={[cx, 0.072, style === 'chelsea_lug_boot' ? 0.146 : 0.158]}
              scale={[0.98, 0.74, style === 'chelsea_lug_boot' ? 1.38 : 1.56]}
              castShadow
            >
              <sphereGeometry args={[0.050, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
              <meshPhysicalMaterial
                color={col}
                roughness={isMetallicSock ? 0.18 : style === 'chelsea_lug_boot' ? 0.60 : 0.24}
                metalness={isMetallicSock ? 0.85 : 0.05}
                clearcoat={style === 'stiletto_boot' ? 0.85 : 0.24}
              />
            </mesh>

            {style === 'chelsea_lug_boot' ? (
              <>
                {/* Thick chunky lugged platform outsole touching Y=0.000 */}
                <mesh position={[cx, 0.020, 0.102]} scale={[1.05, 1, 2.48]} castShadow>
                  <cylinderGeometry args={[0.052, 0.053, 0.040, 24]} />
                  <meshStandardMaterial
                    color={item.id.includes('cream') ? '#ebe5da' : '#18181b'}
                    roughness={0.72}
                  />
                </mesh>
                {/* Elastic Chelsea side gore panels */}
                {([-1, 1] as const).map((lat) => (
                  <mesh key={`gore-${lat}`} position={[cx + lat * 0.052, 0.148, 0.030]}>
                    <boxGeometry args={[0.005, 0.102, 0.048]} />
                    <meshStandardMaterial
                      color={item.id.includes('cream') ? '#ddd6c8' : '#242428'}
                      roughness={0.90}
                    />
                  </mesh>
                ))}
                {/* Rear pull tab */}
                <mesh position={[cx, 0.228, -0.022]} rotation={[-0.25, 0, 0]}>
                  <boxGeometry args={[0.016, 0.028, 0.006]} />
                  <meshStandardMaterial color={col} roughness={0.68} />
                </mesh>
              </>
            ) : (
              <>
                {/* Forefoot slim pad */}
                <mesh position={[cx, 0.016, 0.148]} scale={[0.92, 1, 1.48]} castShadow>
                  <cylinderGeometry args={[0.045, 0.044, 0.032, 22]} />
                  <meshStandardMaterial color="#181616" roughness={0.46} />
                </mesh>
                {style === 'block_boot' ? (
                  <mesh position={[cx, 0.020, 0.010]} castShadow>
                    <boxGeometry args={[0.046, 0.040, 0.046]} />
                    <meshStandardMaterial color="#3c2a21" roughness={0.44} />
                  </mesh>
                ) : (
                  <mesh position={[cx, 0.020, 0.008]} rotation={[-0.08, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.015, 0.0085, 0.040, 14]} />
                    <meshPhysicalMaterial
                      color={col}
                      roughness={isMetallicSock ? 0.18 : 0.20}
                      metalness={isMetallicSock ? 0.85 : 0.08}
                      clearcoat={0.78}
                    />
                  </mesh>
                )}
                {/* Ankle wrap strap & polished buckle for stiletto/block boots */}
                {(style === 'stiletto_boot' || style === 'block_boot') && (
                  <>
                    <mesh position={[cx, 0.168, 0.032]} rotation={[Math.PI / 2, 0, 0]}>
                      <torusGeometry args={[0.056, 0.0045, 8, 26]} />
                      <meshStandardMaterial color={col} roughness={0.32} />
                    </mesh>
                    <mesh position={[cx + sign * 0.056, 0.168, 0.048]}>
                      <boxGeometry args={[0.007, 0.018, 0.020]} />
                      <meshStandardMaterial color={accent} metalness={0.92} roughness={0.18} />
                    </mesh>
                  </>
                )}
              </>
            )}
          </>
        ) : style === 'mule' || style === 'sandal' ? (
          <>
            {/* Open-toe / open-back fashionable mule or crystal evening sandal */}
            <mesh position={[cx, 0.018, 0.136]} scale={[0.96, 1, 1.62]} castShadow>
              <cylinderGeometry args={[0.048, 0.048, 0.036, 22]} />
              <meshStandardMaterial color="#1a1716" roughness={0.48} />
            </mesh>
            {/* Sculpted block heel touching floor Y=0.000 */}
            <mesh position={[cx, 0.019, 0.014]} castShadow>
              <boxGeometry args={[0.056, 0.038, 0.052]} />
              <meshPhysicalMaterial color={col} roughness={0.36} clearcoat={0.35} />
            </mesh>
            {style === 'mule' ? (
              <>
                {/* Wide knit or buckled forefoot band */}
                <mesh position={[cx, 0.082, 0.128]} rotation={[0.16, 0, 0]} scale={[1.05, 0.82, 1.8]}>
                  <torusGeometry args={[0.047, 0.014, 10, 24, Math.PI]} />
                  <meshStandardMaterial color={col} roughness={0.62} />
                </mesh>
                <mesh position={[cx + sign * 0.048, 0.080, 0.118]}>
                  <torusGeometry args={[0.009, 0.0025, 8, 16]} />
                  <meshStandardMaterial color={accent} metalness={0.92} roughness={0.18} />
                </mesh>
              </>
            ) : (
              <>
                {/* Sparkling crystal forefoot strap + delicate ankle strap */}
                <mesh position={[cx, 0.076, 0.148]} rotation={[0.12, 0, 0]}>
                  <torusGeometry args={[0.046, 0.0065, 10, 24, Math.PI]} />
                  <meshPhysicalMaterial
                    color={accent}
                    roughness={0.12}
                    metalness={0.82}
                    clearcoat={1.0}
                  />
                </mesh>
                <mesh position={[cx, 0.092, 0.095]} rotation={[0.20, 0, 0]}>
                  <torusGeometry args={[0.046, 0.0045, 8, 24, Math.PI]} />
                  <meshPhysicalMaterial color={col} roughness={0.22} clearcoat={0.75} />
                </mesh>
                <mesh position={[cx, 0.124, 0.036]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.046, 0.0045, 8, 24]} />
                  <meshPhysicalMaterial color={col} roughness={0.22} clearcoat={0.75} />
                </mesh>
              </>
            )}
          </>
        ) : (
          <>
            {/* Heel counter or slender slingback heel strap */}
            {style === 'slingback' ? (
              <mesh position={[cx, 0.088, 0.036]} rotation={[Math.PI / 2 + 0.16, 0, 0]}>
                <torusGeometry args={[0.046, 0.0042, 8, 24, Math.PI]} />
                <meshPhysicalMaterial color={col} roughness={0.22} clearcoat={0.72} />
              </mesh>
            ) : (
              <mesh position={[cx, 0.078, 0.008]} scale={[0.94, 1, 0.96]} castShadow>
                <cylinderGeometry args={[0.044, 0.047, 0.068, 22, 1, true, Math.PI * 0.55, Math.PI * 0.90]} />
                <meshPhysicalMaterial color={col} roughness={0.20} clearcoat={0.78} side={THREE.DoubleSide} />
              </mesh>
            )}

            {/* Side shoe quarters wrapping gently under the ankle bone */}
            {style !== 'slingback' &&
              ([-1, 1] as const).map((lat) => (
                <mesh
                  key={`q-${lat}`}
                  position={[cx + lat * 0.045, 0.064, 0.072]}
                  rotation={[0, 0, lat * 0.14]}
                  castShadow
                >
                  <boxGeometry args={[0.007, 0.034, 0.105]} />
                  <meshPhysicalMaterial color={col} roughness={0.22} clearcoat={0.75} />
                </mesh>
              ))}

            {style === 'mary_jane' ? (
              <>
                <mesh position={[cx, 0.068, 0.148]} scale={[0.98, 0.72, 1.38]} castShadow>
                  <sphereGeometry args={[0.050, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  <meshPhysicalMaterial color={col} roughness={0.18} clearcoat={0.85} />
                </mesh>
                <mesh position={[cx, 0.018, 0.132]} scale={[0.98, 1, 1.65]} castShadow>
                  <cylinderGeometry args={[0.049, 0.050, 0.036, 22]} />
                  <meshStandardMaterial color="#181616" roughness={0.52} />
                </mesh>
                <mesh position={[cx, 0.018, 0.012]} castShadow>
                  <boxGeometry args={[0.062, 0.036, 0.056]} />
                  <meshStandardMaterial color="#181616" roughness={0.44} />
                </mesh>
                <mesh position={[cx, 0.088, 0.082]} rotation={[0.14, 0, 0]} scale={[1.04, 0.85, 1]}>
                  <torusGeometry args={[0.046, 0.0062, 10, 24, Math.PI]} />
                  <meshPhysicalMaterial color={col} roughness={0.18} clearcoat={0.82} />
                </mesh>
                <mesh position={[cx + sign * 0.048, 0.088, 0.082]}>
                  <boxGeometry args={[0.006, 0.014, 0.014]} />
                  <meshStandardMaterial color={accent} metalness={0.94} roughness={0.16} />
                </mesh>
              </>
            ) : (
              <>
                <mesh position={[cx, 0.066, 0.156]} scale={[0.96, 0.68, 1.56]} castShadow>
                  <sphereGeometry args={[0.049, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.60]} />
                  <meshPhysicalMaterial color={col} roughness={0.16} clearcoat={0.92} />
                </mesh>
                <mesh position={[cx, 0.016, 0.148]} scale={[0.92, 1, 1.48]} castShadow>
                  <cylinderGeometry args={[0.045, 0.044, 0.032, 22]} />
                  <meshStandardMaterial color="#1a1414" roughness={0.46} />
                </mesh>
                <mesh position={[cx, 0.020, 0.008]} rotation={[-0.08, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.014, 0.0075, 0.040, 14]} />
                  <meshPhysicalMaterial color={col} roughness={0.16} clearcoat={0.92} />
                </mesh>
                <mesh position={[cx, 0.002, 0.006]}>
                  <cylinderGeometry args={[0.008, 0.008, 0.004, 12]} />
                  <meshStandardMaterial color="#141414" roughness={0.7} />
                </mesh>
                {/* Sparkling crystal vamp strap for slingbacks or bow accent for pointed pumps */}
                {style === 'slingback' ? (
                  <mesh position={[cx, 0.084, 0.106]} rotation={[0.14, 0, 0]}>
                    <torusGeometry args={[0.045, 0.0048, 8, 22, Math.PI]} />
                    <meshPhysicalMaterial color={accent} metalness={0.86} roughness={0.14} clearcoat={1.0} />
                  </mesh>
                ) : (
                  <mesh position={[cx, 0.096, 0.164]}>
                    <boxGeometry args={[0.030, 0.006, 0.014]} />
                    <meshStandardMaterial color={accent} metalness={0.94} roughness={0.16} />
                  </mesh>
                )}
              </>
            )}
          </>
        )}
      </group>
    </group>
  );
}

const _bbqPropParentQuat = new THREE.Quaternion();
const _bbqPropTargetQuat = new THREE.Quaternion();
const _bbqPropTargetEuler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Ceramic Korean BBQ rice & dipping bowl cupped upright in the player's LEFT hand,
 * held cleanly under the chin & at chest level ("tay trÃ¡i cáº§m bÃ¡t giÆ¡ há»©ng dÆ°á»›i cáº±m vÃ  ngang ngá»±c").
 */
function BbqHandheldBowlProp() {
  const bowlRef = useRef<THREE.Group | null>(null);

  useFrame(() => {
    const grp = bowlRef.current;
    if (!grp || !grp.parent) return;
    grp.parent.getWorldQuaternion(_bbqPropParentQuat);
    // Keep bowl strictly horizontal/level in world space regardless of wrist pitch/roll
    _bbqPropTargetEuler.set(0.06, livePlayerTransform.rotY, 0, 'YXZ');
    _bbqPropTargetQuat.setFromEuler(_bbqPropTargetEuler);
    grp.quaternion.copy(_bbqPropParentQuat).invert().multiply(_bbqPropTargetQuat);
  });

  return (
    <group ref={bowlRef} name="bbqLeftHandBowlProp" position={[0.006, 0.056, 0.042]}>
      <BbqFoodBowlGlbProp position={[0, 0, 0]} scale={0.72} />
    </group>
  );
}

/**
 * Right-hand BBQ dining prop:
 * - 'eat': Korean stainless chopsticks with a juicy seared BBQ meat slice gripped right at the tips
 *   (lifts smoothly to mouth, disappears once bitten off during chewing!).
 * - 'drink': Chilled amber/Soju BBQ drink glass kept upright in world space and tilted toward lips to drink!
 * - 'grill': Stainless steel BBQ grilling tongs.
 */
function BbqHandheldDiningProp({ action }: { action: 'grill' | 'eat' | 'drink' }) {
  const drinkGlassRef = useRef<THREE.Group | null>(null);
  const chopstickMeatRef = useRef<THREE.Mesh | null>(null);

  useFrame(() => {
    const now = performance.now();
    if (action === 'drink' && drinkGlassRef.current) {
      const grp = drinkGlassRef.current;
      const parent = grp.parent;
      if (parent) {
        const remMs = Math.max(0, liveBbqState.playerActionUntilMs - now);
        const u = THREE.MathUtils.clamp(1 - remMs / 2400, 0, 1);
        // Tilt cup rim smoothly toward lips during peak sipping phase (u âˆˆ [0.34, 0.74])
        const tipWave =
          u >= 0.32 && u <= 0.76 ? Math.sin(((u - 0.32) / 0.44) * Math.PI) : 0;
        parent.getWorldQuaternion(_bbqPropParentQuat);
        _bbqPropTargetEuler.set(-0.52 * tipWave, livePlayerTransform.rotY, 0, 'YXZ');
        _bbqPropTargetQuat.setFromEuler(_bbqPropTargetEuler);
        grp.quaternion.copy(_bbqPropParentQuat).invert().multiply(_bbqPropTargetQuat);
      }
    }
    if (action === 'eat' && chopstickMeatRef.current) {
      const remMs = Math.max(0, liveBbqState.playerActionUntilMs - now);
      const u = THREE.MathUtils.clamp(1 - remMs / 2700, 0, 1);
      // Meat slice is gripped after picking up (u >= 0.14) and eaten into mouth at u >= 0.56
      chopstickMeatRef.current.visible = u >= 0.14 && u < 0.56;
    }
  });

  if (action === 'drink') {
    return (
      <group ref={drinkGlassRef} name="bbqRightHandDrinkGlass" position={[0.014, 0.072, 0.028]}>
        {/* Chilled glass tumbler â€” rim sits cleanly at y = +0.068 above grip center */}
        <mesh position={[0, 0.020, 0]} castShadow>
          <cylinderGeometry args={[0.030, 0.024, 0.096, 18]} />
          <meshPhysicalMaterial color="#e0f7ea" roughness={0.08} transparent opacity={0.82} />
        </mesh>
        {/* Amber iced peach tea / chilled draft beverage inside */}
        <mesh position={[0, 0.012, 0]}>
          <cylinderGeometry args={[0.026, 0.021, 0.068, 16]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.18} transparent opacity={0.88} />
        </mesh>
        {/* Ice cubes floating near rim */}
        <mesh position={[0.008, 0.044, 0.004]} rotation={[0.2, 0.4, 0.1]}>
          <boxGeometry args={[0.014, 0.012, 0.014]} />
          <meshPhysicalMaterial color="#f0f9ff" roughness={0.05} transparent opacity={0.78} />
        </mesh>
      </group>
    );
  }
  if (action === 'grill') {
    // Stainless steel BBQ grilling tongs
    return (
      <group position={[0.012, 0.12, 0.025]} rotation={[0.35, 0, 0]}>
        <mesh position={[-0.008, 0, 0]} rotation={[0, 0, 0.06]} castShadow>
          <boxGeometry args={[0.004, 0.24, 0.011]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
        </mesh>
        <mesh position={[0.008, 0, 0]} rotation={[0, 0, -0.06]} castShadow>
          <boxGeometry args={[0.004, 0.24, 0.011]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
        </mesh>
      </group>
    );
  }
  // Korean stainless steel chopsticks gripped cleanly in a thumb + index/middle finger pincer pinch!
  return (
    <group name="bbqRightHandChopsticks" position={[0.008, 0.086, 0.036]} rotation={[1.18, 0.14, -0.16]}>
      {/* Upper movable chopstick guided between thumb pad, index & middle fingers */}
      <mesh position={[-0.0045, 0.028, 0.003]} rotation={[0.035, 0, 0.022]}>
        <cylinderGeometry args={[0.0019, 0.0031, 0.23, 8]} />
        <meshStandardMaterial color="#dce4ee" metalness={0.88} roughness={0.20} />
      </mesh>
      {/* Lower stationary chopstick braced in thumb crotch & ring/middle knuckle */}
      <mesh position={[0.0045, 0.026, -0.003]} rotation={[-0.022, 0, -0.022]}>
        <cylinderGeometry args={[0.0019, 0.0031, 0.23, 8]} />
        <meshStandardMaterial color="#dce4ee" metalness={0.88} roughness={0.20} />
      </mesh>
      {/* Juicy caramelized seared BBQ meat piece pinched squarely between chopstick tips */}
      <mesh ref={chopstickMeatRef} position={[0, 0.142, 0]} rotation={[0.2, 0.4, 0.15]} castShadow>
        <boxGeometry args={[0.028, 0.016, 0.022]} />
        <meshStandardMaterial color="#8c3318" roughness={0.34} />
      </mesh>
    </group>
  );
}

function createIPhone17FacebookTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Clean bright Facebook mobile app background
    ctx.fillStyle = '#f0f2f5';
    ctx.fillRect(0, 0, 256, 512);

    // Top white status + Facebook brand header bar
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 84);

    // Dynamic Island pill
    ctx.fillStyle = '#09090c';
    ctx.beginPath();
    ctx.roundRect(88, 10, 80, 18, 9);
    ctx.fill();

    // Classic Facebook #1877F2 wordmark
    ctx.fillStyle = '#1877F2';
    ctx.font = 'bold 25px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('facebook', 14, 62);

    // Search & Messenger circle buttons
    for (const bx of [196, 228]) {
      ctx.fillStyle = '#e4e6eb';
      ctx.beginPath();
      ctx.arc(bx, 54, 13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1877F2';
    ctx.beginPath();
    ctx.arc(228, 54, 6, 0, Math.PI * 2);
    ctx.fill();

    // Navigation icon strip (Home active blue bar)
    ctx.fillStyle = '#1877F2';
    ctx.fillRect(14, 81, 44, 3);

    // "Báº¡n Ä‘ang nghÄ© gÃ¬?" composer card
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 90, 256, 50);
    ctx.fillStyle = '#f4a7b9';
    ctx.beginPath();
    ctx.arc(26, 115, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ced0d4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(48, 101, 192, 28, 14);
    ctx.stroke();
    ctx.fillStyle = '#65676b';
    ctx.font = '500 12px sans-serif';
    ctx.fillText('Báº¡n Ä‘ang nghÄ© gÃ¬?', 60, 119);

    // Facebook Stories row
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 146, 256, 104);
    const storyColors = ['#1877F2', '#ff6b6b', '#20c997', '#f59f00'];
    storyColors.forEach((col, idx) => {
      const sx = 10 + idx * 60;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(sx, 155, 54, 86, 9);
      ctx.fill();
      ctx.strokeStyle = '#1877F2';
      ctx.lineWidth = 2.5;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx + 15, 171, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Main Newsfeed Post Card
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 256, 256, 232);
    ctx.fillStyle = '#1877F2';
    ctx.beginPath();
    ctx.arc(25, 278, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('f', 25, 283);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#050505';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('AEON Mall Vietnam', 46, 275);
    ctx.fillStyle = '#65676b';
    ctx.font = '400 10px sans-serif';
    ctx.fillText('Vá»«a xong Â· ðŸŒŽ', 46, 289);

    ctx.fillStyle = '#1c1e21';
    ctx.font = '400 12px sans-serif';
    ctx.fillText('Cuá»‘i tuáº§n dáº¡o Highlands & WinMart âœ¨', 14, 312);

    // Colorful feed photo attachment
    const postGrad = ctx.createLinearGradient(12, 322, 244, 434);
    postGrad.addColorStop(0, '#b22830');
    postGrad.addColorStop(0.5, '#e85d75');
    postGrad.addColorStop(1, '#ffb36b');
    ctx.fillStyle = postGrad;
    ctx.beginPath();
    ctx.roundRect(12, 322, 232, 112, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AEON MALL LIVE', 128, 382);

    // Like / Comment / Share reactions footer
    ctx.fillStyle = '#1877F2';
    ctx.beginPath();
    ctx.arc(24, 450, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#65676b';
    ctx.font = '600 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('1,2K', 36, 454);
    ctx.fillText('ðŸ‘ ThÃ­ch    ðŸ’¬ BÃ¬nh luáº­n    â†— Chia sáº»', 18, 476);

    // Home indicator bar
    ctx.fillStyle = '#1c1e21';
    ctx.beginPath();
    ctx.roundRect(86, 498, 84, 4, 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r);
  shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return shape;
}

/**
 * Iconic Glossy Cosmic Orange iPhone 17 Pro held naturally in the right hand.
 * Screen stays OFF/dark normally, and lights up with the Facebook app ONLY during
 * the rare moment she brings the phone in front of her belly and bows her head to read.
 */
function IPhone17Prop({ screenLitRef }: { screenLitRef: React.MutableRefObject<number> }) {
  const screenMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const appliedLitRef = useRef<boolean | null>(null);

  const { bodyGeom, plateauGeom, rearGlassGeom, fbTex } = useMemo(() => {
    const bodyShape = createRoundedRectShape(0.0715, 0.1495, 0.0108);
    const geom = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.0062,
      bevelEnabled: true,
      bevelThickness: 0.0012,
      bevelSize: 0.0009,
      bevelSegments: 2,
      curveSegments: 8
    });
    geom.translate(0, 0, -0.0031);
    geom.computeVertexNormals();

    const plateauShape = createRoundedRectShape(0.0645, 0.0295, 0.0072);
    const pGeom = new THREE.ExtrudeGeometry(plateauShape, {
      depth: 0.0028,
      bevelEnabled: true,
      bevelThickness: 0.0007,
      bevelSize: 0.0006,
      bevelSegments: 2,
      curveSegments: 6
    });
    pGeom.translate(0, 0, -0.0014);
    pGeom.computeVertexNormals();

    const rearGlassShape = createRoundedRectShape(0.0605, 0.093, 0.0076);
    const rgGeom = new THREE.ShapeGeometry(rearGlassShape, 6);

    return {
      bodyGeom: geom,
      plateauGeom: pGeom,
      rearGlassGeom: rgGeom,
      fbTex: createIPhone17FacebookTexture()
    };
  }, []);

  useEffect(() => {
    return () => {
      bodyGeom.dispose();
      plateauGeom.dispose();
      rearGlassGeom.dispose();
      fbTex.dispose();
    };
  }, [bodyGeom, plateauGeom, rearGlassGeom, fbTex]);

  useFrame(() => {
    const mat = screenMatRef.current;
    if (!mat) return;
    const shouldLight = screenLitRef.current >= 0.5;
    if (appliedLitRef.current !== shouldLight) {
      appliedLitRef.current = shouldLight;
      if (shouldLight) {
        mat.map = fbTex;
        mat.emissiveMap = fbTex;
        mat.color.set('#ffffff');
        mat.emissive.set('#ffffff');
        mat.emissiveIntensity = 0.78;
        mat.roughness = 0.10;
      } else {
        mat.map = null;
        mat.emissiveMap = null;
        mat.color.set('#06070b');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0.0;
        mat.roughness = 0.08;
      }
      mat.needsUpdate = true;
    }
  });

  return (
    <group name="iphone17Prop">
      {/* High-gloss clearcoated Cosmic Orange unibody frame & rails */}
      <mesh geometry={bodyGeom} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#f46e1e"
          emissive="#c94608"
          emissiveIntensity={0.11}
          roughness={0.09}
          metalness={0.24}
          clearcoat={1}
          clearcoatRoughness={0.05}
          envMapIntensity={1.75}
        />
      </mesh>

      {/* Thin jet-black OLED bezel frame on front (+Z) */}
      <mesh position={[0, 0, 0.0044]}>
        <planeGeometry args={[0.0682, 0.1458]} />
        <meshStandardMaterial color="#090a0e" roughness={0.10} metalness={0.2} />
      </mesh>

      {/* OLED Display (+Z): dark/OFF by default, lights up with Facebook app when looking down! */}
      <mesh position={[0, 0, 0.0046]}>
        <planeGeometry args={[0.0646, 0.1412]} />
        <meshStandardMaterial
          ref={screenMatRef}
          color="#06070b"
          emissive="#000000"
          emissiveIntensity={0}
          roughness={0.08}
          metalness={0.10}
        />
      </mesh>

      {/* Mirror-glossy Cosmic Orange Ceramic Shield rear back glass (-Z) */}
      <mesh
        geometry={rearGlassGeom}
        position={[0, -0.0195, -0.00445]}
        rotation={[0, Math.PI, 0]}
      >
        <meshPhysicalMaterial
          color="#f67424"
          emissive="#cc490a"
          emissiveIntensity={0.11}
          roughness={0.07}
          metalness={0.20}
          clearcoat={1}
          clearcoatRoughness={0.04}
          envMapIntensity={1.85}
        />
      </mesh>

      {/* Glossy metallic orange emblem centered on rear glass */}
      <mesh position={[0, -0.015, -0.00455]} rotation={[0, Math.PI, 0]}>
        <circleGeometry args={[0.0068, 20]} />
        <meshPhysicalMaterial
          color="#ff8a3d"
          emissive="#d95310"
          emissiveIntensity={0.12}
          roughness={0.06}
          metalness={0.48}
          clearcoat={1}
          clearcoatRoughness={0.04}
          envMapIntensity={1.9}
        />
      </mesh>

      {/* Glossy Cosmic Orange full-width rear camera plateau (-Z upper third) */}
      <group position={[0, 0.0475, -0.0054]}>
        <mesh geometry={plateauGeom} castShadow>
          <meshPhysicalMaterial
            color="#f57120"
            emissive="#cc490a"
            emissiveIntensity={0.11}
            roughness={0.07}
            metalness={0.26}
            clearcoat={1}
            clearcoatRoughness={0.04}
            envMapIntensity={1.85}
          />
        </mesh>

        {(
          [
            [-0.0195, 0.0068],
            [-0.0195, -0.0068],
            [-0.0062, 0.0]
          ] as const
        ).map(([lx, ly], idx) => (
          <group key={idx} position={[lx, ly, -0.0022]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh>
              <cylinderGeometry args={[0.0064, 0.0067, 0.0026, 20]} />
              <meshPhysicalMaterial
                color="#ff8338"
                emissive="#de5914"
                emissiveIntensity={0.12}
                roughness={0.08}
                metalness={0.44}
                clearcoat={1}
                clearcoatRoughness={0.05}
                envMapIntensity={1.8}
              />
            </mesh>
            <mesh position={[0, -0.0005, 0]}>
              <cylinderGeometry args={[0.0048, 0.0048, 0.0025, 18]} />
              <meshStandardMaterial color="#0f121a" roughness={0.05} metalness={0.45} />
            </mesh>
            <mesh position={[0, -0.0012, 0]}>
              <cylinderGeometry args={[0.0023, 0.0023, 0.0016, 14]} />
              <meshStandardMaterial color="#233d70" roughness={0.04} metalness={0.92} />
            </mesh>
          </group>
        ))}

        <mesh position={[0.0215, 0.0064, -0.0016]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0028, 0.0028, 0.0014, 14]} />
          <meshStandardMaterial color="#fff3d6" emissive="#f8dfab" emissiveIntensity={0.22} roughness={0.14} />
        </mesh>
        <mesh position={[0.0215, -0.0064, -0.0016]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0031, 0.0031, 0.0014, 14]} />
          <meshStandardMaterial color="#14151c" roughness={0.10} metalness={0.38} />
        </mesh>
        <mesh position={[0.0145, -0.0064, -0.0015]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0011, 0.0011, 0.001, 10]} />
          <meshStandardMaterial color="#8c350b" roughness={0.35} />
        </mesh>
      </group>

      {/* Glossy Cosmic Orange side buttons */}
      <mesh position={[0.0368, 0.020, 0]}>
        <boxGeometry args={[0.0016, 0.018, 0.0028]} />
        <meshPhysicalMaterial color="#f57528" roughness={0.10} metalness={0.36} clearcoat={1} />
      </mesh>
      <mesh position={[0.0366, -0.024, 0]}>
        <boxGeometry args={[0.0012, 0.015, 0.0026]} />
        <meshPhysicalMaterial color="#ef6a1e" roughness={0.10} metalness={0.36} clearcoat={1} />
      </mesh>
      <mesh position={[-0.0368, 0.040, 0]}>
        <boxGeometry args={[0.0016, 0.008, 0.0026]} />
        <meshPhysicalMaterial color="#f57528" roughness={0.10} metalness={0.36} clearcoat={1} />
      </mesh>
      <mesh position={[-0.0368, 0.025, 0]}>
        <boxGeometry args={[0.0016, 0.012, 0.0026]} />
        <meshPhysicalMaterial color="#f57528" roughness={0.10} metalness={0.36} clearcoat={1} />
      </mesh>
      <mesh position={[-0.0368, 0.009, 0]}>
        <boxGeometry args={[0.0016, 0.012, 0.0026]} />
        <meshPhysicalMaterial color="#f57528" roughness={0.10} metalness={0.36} clearcoat={1} />
      </mesh>
    </group>
  );
}

// Reusable scratch math objects (zero GC pressure in useFrame)
const _euler = new THREE.Euler();
const _qDelta = new THREE.Quaternion();
const _qTemp = new THREE.Quaternion();

const _qForeSup = new THREE.Quaternion();
const _qForeFlex = new THREE.Quaternion();
const _qForeYaw = new THREE.Quaternion();
const _qForeChar = new THREE.Quaternion();
const _vForeAxis = new THREE.Vector3();
const _vAxisX = new THREE.Vector3(1, 0, 0);
const _vAxisY = new THREE.Vector3(0, 1, 0);

// Zero-GC scratch objects for 2-bone analytical handlebar grip IK (VinFast + Kick Scooter)
const _ikShoulder = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikWrist = new THREE.Vector3();
const _ikGripChar = new THREE.Vector3();
const _ikGripWorldL = new THREE.Vector3();
const _ikGripWorldR = new THREE.Vector3();
const _ikToWrist = new THREE.Vector3();
const _ikBendDir = new THREE.Vector3();
const _ikUpperDir = new THREE.Vector3();
const _ikLowerDir = new THREE.Vector3();
const _ikGripFwd = new THREE.Vector3();
const _ikPalmRest = new THREE.Vector3();
const _ikPalmCur = new THREE.Vector3();
const _ikPalmDes = new THREE.Vector3();
const _ikQuatUpper = new THREE.Quaternion();
const _ikQuatLower = new THREE.Quaternion();
const _ikQuatHand = new THREE.Quaternion();
const _ikQuatTwist = new THREE.Quaternion();
const _ikRootWorldQ = new THREE.Quaternion();
const _ikSceneWorldQ = new THREE.Quaternion();
const _ikSceneWorldQInv = new THREE.Quaternion();
const _ikLiveParentQ = new THREE.Quaternion();

function applyLiveCharSpaceBoneQuat(
  entry: BoneRestEntry,
  charDeltaQuat: THREE.Quaternion,
  sceneWorldQuatInv: THREE.Quaternion,
  slerpAlpha: number
) {
  if (entry.bone.parent) {
    entry.bone.parent.getWorldQuaternion(_ikLiveParentQ);
    _ikLiveParentQ.premultiply(sceneWorldQuatInv);
  } else {
    _ikLiveParentQ.identity();
  }
  const restCharQ = entry.restBoneCharQuat ?? entry.restWorldQuat;
  _qTemp.copy(_ikLiveParentQ).invert().multiply(charDeltaQuat).multiply(restCharQ);
  entry.bone.quaternion.slerp(_qTemp, slerpAlpha);
  _euler.setFromQuaternion(charDeltaQuat, 'YXZ');
  entry.currentAngles.set(_euler.x, _euler.y, _euler.z);
}

/**
 * Exact 2-bone analytical IK placing the character's pronated palm & curled fingers
 * coaxially around a 3D handlebar grip target expressed in character `root` local space.
 * Converts into `clonedScene` local space (handling inner deck offsets + body scale) and
 * resolves `upperarm -> lowerarm -> hand` sequentially against LIVE parent bone rotations.
 */
function solveArmToGripTarget(
  rig: Record<string, BoneRestEntry>,
  charRoot: THREE.Object3D,
  side: 'left' | 'right',
  gripLocalX: number,
  gripLocalY: number,
  gripLocalZ: number,
  gripFwdX: number,
  gripFwdY: number,
  gripFwdZ: number,
  smoothAlpha: number
) {
  const sfx = side === 'left' ? 'l' : 'r';
  const sideSign = side === 'left' ? 1 : -1;
  const upper = rig[`upperarm_${sfx}`];
  const lower = rig[`lowerarm_${sfx}`];
  const hand = rig[`hand_${sfx}`];
  if (!upper || !lower || !hand || !upper.restDirChar || !lower.restDirChar || !hand.restDirChar) {
    return;
  }

  const charScene = upper.charScene ?? charRoot;
  upper.bone.updateWorldMatrix(true, false);
  charRoot.getWorldQuaternion(_ikRootWorldQ);
  charScene.getWorldQuaternion(_ikSceneWorldQ);
  _ikSceneWorldQInv.copy(_ikSceneWorldQ).invert();

  // Read live shoulder position in clonedScene local space (includes spine pitch/yaw/lean + seat/deck offset)
  upper.bone.getWorldPosition(_ikShoulder);
  charScene.worldToLocal(_ikShoulder);

  // Convert handlebar grip target from charRoot local space into clonedScene local space
  _ikGripChar.set(gripLocalX, gripLocalY, gripLocalZ);
  if (charScene !== charRoot) {
    charRoot.localToWorld(_ikGripChar);
    charScene.worldToLocal(_ikGripChar);
  }

  _ikGripFwd.set(gripFwdX, gripFwdY, gripFwdZ);
  if (charScene !== charRoot) {
    _ikGripFwd.applyQuaternion(_ikRootWorldQ).applyQuaternion(_ikSceneWorldQInv);
  }
  _ikGripFwd.normalize();

  // Inner-palm normal perpendicular to BOTH _ikGripFwd and the steered horizontal handlebar cylinder axis
  const hLen = Math.hypot(_ikGripFwd.x, _ikGripFwd.z);
  if (hLen > 1e-4) {
    const hx = _ikGripFwd.x / hLen;
    const hz = _ikGripFwd.z / hLen;
    _ikPalmDes.set(hx * _ikGripFwd.y, -hLen, hz * _ikGripFwd.y).normalize();
  } else {
    _ikPalmDes.set(0, -1, 0);
  }

  // Place wrist joint so the cylindrical hollow formed by the 4 curled fingers + wrapped thumb
  // sits coaxially around the handlebar rubber grip tube (measured from character-studio.glb:
  // fwd = 0.88 * handLen = 7.78cm ahead of wrist, palm = 2.2cm out from inner palm plane)
  const fistFwdOffset = (hand.boneLen ?? 0.0884) * 0.88;
  const fistPalmOffset = 0.022;
  _ikWrist
    .copy(_ikGripChar)
    .addScaledVector(_ikGripFwd, -fistFwdOffset)
    .addScaledVector(_ikPalmDes, -fistPalmOffset);

  const L1 = upper.boneLen ?? 0.1942;
  const L2 = lower.boneLen ?? 0.1701;
  _ikToWrist.subVectors(_ikWrist, _ikShoulder);
  const rawDist = _ikToWrist.length();
  const minDist = Math.max(0.06, Math.abs(L1 - L2) + 0.015);
  const maxDist = (L1 + L2) * 0.996;
  const D = THREE.MathUtils.clamp(rawDist, minDist, maxDist);
  if (rawDist > 1e-5) {
    _ikToWrist.multiplyScalar(1 / rawDist);
  } else {
    _ikToWrist.set(0, -0.5, 0.866);
  }

  // Clamp wrist along shoulder->wrist ray only if physical reach is exceeded
  _ikWrist.copy(_ikShoulder).addScaledVector(_ikToWrist, D);

  // Natural rider elbow bend plane pointing downward & slightly outward-backward
  _ikBendDir.set(sideSign * 0.42, -0.87, -0.25);
  const projOnLine = _ikBendDir.dot(_ikToWrist);
  _ikBendDir.addScaledVector(_ikToWrist, -projOnLine);
  if (_ikBendDir.lengthSq() < 1e-5) {
    _ikBendDir.set(sideSign * 0.3, -1, 0);
    _ikBendDir.addScaledVector(_ikToWrist, -_ikBendDir.dot(_ikToWrist));
  }
  _ikBendDir.normalize();

  // Law of cosines for exact elbow direction
  const cosAngle = THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));
  _ikUpperDir
    .copy(_ikToWrist)
    .multiplyScalar(cosAngle)
    .addScaledVector(_ikBendDir, sinAngle)
    .normalize();

  const ikAlpha = Math.min(1, smoothAlpha * 3.2);

  // 1) Upper arm against LIVE clavicle orientation, then propagate world matrix to elbow
  _ikQuatUpper.setFromUnitVectors(upper.restDirChar, _ikUpperDir);
  applyLiveCharSpaceBoneQuat(upper, _ikQuatUpper, _ikSceneWorldQInv, ikAlpha);
  upper.bone.updateWorldMatrix(false, true);

  // 2) Forearm from ACTUAL live elbow position straight to _ikWrist against LIVE upperarm orientation
  lower.bone.getWorldPosition(_ikElbow);
  charScene.worldToLocal(_ikElbow);
  _ikLowerDir.subVectors(_ikWrist, _ikElbow);
  if (_ikLowerDir.lengthSq() > 1e-6) {
    _ikLowerDir.normalize();
  } else {
    _ikLowerDir.copy(_ikUpperDir);
  }
  _ikQuatLower.setFromUnitVectors(lower.restDirChar, _ikLowerDir);
  applyLiveCharSpaceBoneQuat(lower, _ikQuatLower, _ikSceneWorldQInv, ikAlpha);
  lower.bone.updateWorldMatrix(false, true);

  // 3) Hand aimed along _ikGripFwd & twisted around _ikGripFwd so true anatomical inner palm faces _ikPalmDes
  _ikQuatHand.setFromUnitVectors(hand.restDirChar, _ikGripFwd);
  if (hand.restPalmChar) {
    _ikPalmRest.copy(hand.restPalmChar);
  } else {
    _ikPalmRest.set(-sideSign * 0.9084, -0.4165, -0.037).normalize();
  }
  _ikPalmCur.copy(_ikPalmRest).applyQuaternion(_ikQuatHand);
  _ikPalmCur.addScaledVector(_ikGripFwd, -_ikPalmCur.dot(_ikGripFwd));

  if (_ikPalmCur.lengthSq() > 1e-5 && _ikPalmDes.lengthSq() > 1e-5) {
    _ikPalmCur.normalize();
    _ikQuatTwist.setFromUnitVectors(_ikPalmCur, _ikPalmDes);
    _ikQuatHand.premultiply(_ikQuatTwist);
  }
  applyLiveCharSpaceBoneQuat(hand, _ikQuatHand, _ikSceneWorldQInv, ikAlpha);
}

function applyCharacterSpaceBoneRotation(
  entry: BoneRestEntry | undefined,
  targetPitchX: number,
  targetYawY: number,
  targetRollZ: number,
  lerpAlpha: number
) {
  if (!entry) return;
  entry.currentAngles.x = THREE.MathUtils.lerp(entry.currentAngles.x, targetPitchX, lerpAlpha);
  entry.currentAngles.y = THREE.MathUtils.lerp(entry.currentAngles.y, targetYawY, lerpAlpha);
  entry.currentAngles.z = THREE.MathUtils.lerp(entry.currentAngles.z, targetRollZ, lerpAlpha);

  _euler.set(entry.currentAngles.x, entry.currentAngles.y, entry.currentAngles.z, 'YXZ');
  _qDelta.setFromEuler(_euler);

  // R_local_new = P_char^-1 * D_char * P_char * R_local_rest
  _qTemp.copy(entry.parentCharQuatInv).multiply(_qDelta).multiply(entry.parentCharQuat).multiply(entry.restLocalQuat);
  entry.bone.quaternion.slerp(_qTemp, Math.min(1, lerpAlpha * 1.45));
}

function applyCharacterSpaceBoneQuat(
  entry: BoneRestEntry | undefined,
  charDeltaQuat: THREE.Quaternion,
  slerpAlpha: number
) {
  if (!entry) return;
  _qTemp
    .copy(entry.parentCharQuatInv)
    .multiply(charDeltaQuat)
    .multiply(entry.parentCharQuat)
    .multiply(entry.restLocalQuat);
  entry.bone.quaternion.slerp(_qTemp, slerpAlpha);
  // Keep Euler cache synced so transitioning back to Euler-driven mirror poses starts smoothly
  _euler.setFromQuaternion(charDeltaQuat, 'YXZ');
  entry.currentAngles.set(_euler.x, _euler.y, _euler.z);
}

/**
 * Applies a rotation around the bone's own anatomical local axes relative to its rest pose.
 * Crucial for finger/thumb phalanges so curls always hinge cleanly into the palm regardless
 * of forearm pronation/supination or wrist pitch.
 */
function applyLocalSpaceBoneRotation(
  entry: BoneRestEntry | undefined,
  localX: number,
  localY: number,
  localZ: number,
  lerpAlpha: number
) {
  if (!entry) return;
  entry.currentAngles.x = THREE.MathUtils.lerp(entry.currentAngles.x, localX, lerpAlpha);
  entry.currentAngles.y = THREE.MathUtils.lerp(entry.currentAngles.y, localY, lerpAlpha);
  entry.currentAngles.z = THREE.MathUtils.lerp(entry.currentAngles.z, localZ, lerpAlpha);

  _euler.set(entry.currentAngles.x, entry.currentAngles.y, entry.currentAngles.z, 'XYZ');
  _qDelta.setFromEuler(_euler);

  _qTemp.copy(entry.restLocalQuat).multiply(_qDelta);
  entry.bone.quaternion.slerp(_qTemp, Math.min(1, lerpAlpha * 1.45));
}

/**
 * Lazily loaded ONLY when Mirror Mode is active: fetches the lightweight try-on wardrobe GLB
 * (`character-wardrobe.glb`), binds its 6 SkinnedMeshes directly to the main character's live
 * Skeleton (zero duplicate bone work), and loads garment textures on demand!
 */
function MirrorWardrobeOverlay({
  isHuong = false,
  mainSkeleton,
  mainBindMatrix,
  equippedOutfit,
  maxAnisotropy
}: {
  isHuong?: boolean;
  mainSkeleton: THREE.Skeleton;
  mainBindMatrix: THREE.Matrix4;
  equippedOutfit: ReturnType<typeof useGameStore.getState>['equippedOutfit'];
  maxAnisotropy: number;
}) {
  const wardrobeGltf = useSafeGLTF(WARDROBE_MODEL_URL);
  const garmentTexCacheRef = useRef<Record<string, THREE.Texture>>({});

  // Extract & bind pre-tailored soft Blender try-on SkinnedMeshes directly onto the player's live skeleton.
  const wardrobeMeshes = useMemo(() => {
    if (!wardrobeGltf) return [];
    const clonedWardrobeRoot = SkeletonUtils.clone(wardrobeGltf.scene);
    const list: THREE.SkinnedMesh[] = [];
    clonedWardrobeRoot.traverse((node) => {
      if ((node as THREE.SkinnedMesh).isSkinnedMesh) {
        const sm = node as THREE.SkinnedMesh;
        if (sm.geometry) {
          sm.geometry = sm.geometry.clone();
        }
        if (Array.isArray(sm.material)) {
          sm.material = sm.material.map((m) => m.clone());
        } else if (sm.material) {
          sm.material = sm.material.clone();
        }
        sm.castShadow = true;
        sm.receiveShadow = true;
        sm.frustumCulled = false;
        sm.bind(mainSkeleton, mainBindMatrix);
        list.push(sm);
      }
    });
    return list;
  }, [wardrobeGltf, mainSkeleton, mainBindMatrix]);

  useEffect(() => {
    return () => {
      Object.values(garmentTexCacheRef.current).forEach((tex) => tex.dispose());
      garmentTexCacheRef.current = {};
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadGarmentTex = async (url?: string): Promise<THREE.Texture | null> => {
      if (!url) return null;
      const cached = garmentTexCacheRef.current[url];
      if (cached) return cached;
      const tex = await loadSafeGarmentTexture(url, maxAnisotropy);
      if (tex) {
        garmentTexCacheRef.current[url] = tex;
      }
      return tex;
    };

    const topItem = equippedOutfit.top;
    const bottomItem = equippedOutfit.bottom;
    const topColor = topItem ? topItem.colorHex : PALETTE.defaultTop;
    const collarColor = topItem?.collarColorHex ?? topColor;
    const bottomColor = bottomItem ? bottomItem.colorHex : PALETTE.defaultBottom;

    const topStyle = topItem?.garmentStyle ?? 'crew_tee';
    const isOversizeTop = Boolean(topItem && topStyle === 'oversize_polo');
    const hasPoloCollar = Boolean(
      topItem && (topStyle === 'fitted_polo' || topStyle === 'oversize_polo')
    );

    const bottomStyle = bottomItem?.garmentStyle;
    const isPleatedSkirt = Boolean(bottomItem && bottomStyle === 'pleated_mini_skirt');
    const isMidiSkirt = Boolean(
      bottomItem &&
        (bottomStyle === 'wrap_midi_skirt' || (!bottomStyle && bottomItem.id.includes('skirt')))
    );
    const isLongPants = Boolean(bottomItem && !isPleatedSkirt && !isMidiSkirt);

    const applyToWardrobe = (topTex: THREE.Texture | null, bottomTex: THREE.Texture | null) => {
      if (cancelled) return;
      for (const mesh of wardrobeMeshes) {
        if (mesh.name === 'Mesh_Top') {
          mesh.visible = Boolean(topItem) && !isOversizeTop;
        } else if (mesh.name === 'Mesh_Top_Oversize') {
          mesh.visible = isOversizeTop;
        } else if (mesh.name === 'Mesh_PoloCollar') {
          mesh.visible = hasPoloCollar;
        } else if (mesh.name === 'Mesh_Skirt_Pleated') {
          mesh.visible = isPleatedSkirt;
        } else if (mesh.name === 'Mesh_Skirt_MidiWrap') {
          mesh.visible = isMidiSkirt;
        } else if (mesh.name === 'Mesh_LongPants') {
          mesh.visible = isLongPants;
        }

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const mat = m as THREE.MeshStandardMaterial;
          if (!mat || !mat.color) continue;
          // Enforce silky-smooth, matte, non-wrinkled cotton/wool fabric shading on try-on garments
          if (mat.flatShading || mat.normalMap || mat.bumpMap) {
            mat.flatShading = false;
            mat.normalMap = null;
            mat.bumpMap = null;
            mat.needsUpdate = true;
          }
          mat.roughness = 0.80;
          mat.metalness = 0.0;
          if (mesh.name === 'Mesh_PoloCollar' || mat.name.startsWith('Mat_PoloCollar')) {
            mat.color.set(collarColor);
          } else if (
            mesh.name === 'Mesh_Top' ||
            mesh.name === 'Mesh_Top_Oversize' ||
            mat.name.startsWith('Mat_TopOversize') ||
            mat.name.startsWith('Mat_Top')
          ) {
            const nextMap = topItem ? topTex : null;
            if (mat.map !== nextMap) {
              mat.map = nextMap;
              mat.needsUpdate = true;
            }
            mat.color.set(nextMap ? '#ffffff' : topColor);
          } else if (
            mesh.name === 'Mesh_Skirt_Pleated' ||
            mesh.name === 'Mesh_Skirt_MidiWrap' ||
            mat.name.startsWith('Mat_SkirtPleated') ||
            mat.name.startsWith('Mat_SkirtMidi')
          ) {
            mat.color.set(bottomColor);
          } else if (mesh.name === 'Mesh_LongPants' || mat.name.startsWith('Mat_LongPants')) {
            const nextMap = isLongPants ? bottomTex : null;
            if (mat.map !== nextMap) {
              mat.map = nextMap;
              mat.needsUpdate = true;
            }
            mat.color.set(nextMap ? '#ffffff' : bottomColor);
          }
        }
      }
    };

    applyToWardrobe(
      topItem?.garmentTexture ? (garmentTexCacheRef.current[topItem.garmentTexture] ?? null) : null,
      bottomItem?.garmentTexture
        ? (garmentTexCacheRef.current[bottomItem.garmentTexture] ?? null)
        : null
    );

    Promise.all([
      loadGarmentTex(topItem?.garmentTexture),
      loadGarmentTex(bottomItem?.garmentTexture)
    ]).then(([topTex, bottomTex]) => {
      applyToWardrobe(topTex, bottomTex);
    });

    return () => {
      cancelled = true;
    };
  }, [wardrobeMeshes, equippedOutfit, maxAnisotropy]);

  return (
    <group name="mirrorWardrobeOverlay">
      {wardrobeMeshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </group>
  );
}

const _cupParentQuat = new THREE.Quaternion();
const _cupTargetQuat = new THREE.Quaternion();
const _cupTargetEuler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Handheld Highlands Coffee cup carried in player's right hand:
 * Gyro-stabilized to world +Y up so it NEVER tilts or spills while idling, walking, running, or sitting,
 * and tilts a gentle 9Â° toward the lips only while taking a sip!
 */
function CafeCarriedDrinkProp({
  drinkColor,
  layerColor,
  hasCream = false,
  isSipping = false
}: {
  drinkColor: string;
  layerColor?: string;
  hasCream?: boolean;
  isSipping?: boolean;
}) {
  const cupGroupRef = useRef<THREE.Group | null>(null);

  useFrame(() => {
    const grp = cupGroupRef.current;
    if (!grp || !grp.parent) return;
    grp.parent.getWorldQuaternion(_cupParentQuat);
    _cupTargetEuler.set(isSipping ? -0.16 : 0, livePlayerTransform.rotY, 0, 'YXZ');
    _cupTargetQuat.setFromEuler(_cupTargetEuler);
    grp.quaternion.copy(_cupParentQuat).invert().multiply(_cupTargetQuat);
  });

  return (
    <group ref={cupGroupRef} name="cafeCarriedDrinkProp" position={[-0.014, 0.082, 0.036]}>
      <HighlandsDrinkCup3D
        drinkColor={drinkColor}
        layerColor={layerColor}
        hasCream={hasCream}
        position={[0, -0.068, 0]}
      />
    </group>
  );
}

/**
 * World-upright handheld Bakery & Gelato order in player's left hand (gelato cup, artisan pastry saucer,
 * mousse cake plate, or chilled fruit drink) â€” stays level while walking/seated and tilts gently toward
 * lips during eating/drinking!
 */
function BakeryCarriedOrderProp({
  category,
  primaryColor,
  secondaryColor,
  accentColor,
  isDrink,
  isEating = false
}: {
  category: 'gelato' | 'bread' | 'cake_drink';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  isDrink: boolean;
  isEating?: boolean;
}) {
  const grpRef = useRef<THREE.Group | null>(null);

  useFrame(() => {
    const grp = grpRef.current;
    if (!grp || !grp.parent) return;
    grp.parent.getWorldQuaternion(_cupParentQuat);
    _cupTargetEuler.set(isEating ? -0.18 : 0, livePlayerTransform.rotY, 0, 'YXZ');
    _cupTargetQuat.setFromEuler(_cupTargetEuler);
    grp.quaternion.copy(_cupParentQuat).invert().multiply(_cupTargetQuat);
  });

  const yOffset = isDrink || category === 'gelato' ? -0.055 : -0.018;
  return (
    <group ref={grpRef} name="bakeryCarriedOrderProp" position={[-0.014, 0.082, 0.036]}>
      <BakeryOrderMesh3D
        category={category}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        accentColor={accentColor}
        isDrink={isDrink}
        position={[0, yOffset, 0]}
        scale={1.06}
      />
    </group>
  );
}

/** Optional handheld Highlands pastry box or BÃ¡nh MÃ¬ Que sleeve in player's left hand */
function CafeCarriedSnackProp({
  snackColor,
  snackKind
}: {
  snackColor: string;
  snackKind?: 'sunflower' | 'pastry' | 'banhmi';
}) {
  if (snackKind === 'banhmi') {
    void snackColor;
    return (
      <group name="cafeCarriedSnackProp" position={[0.008, 0.09, 0.036]} rotation={[1.32, 0.12, -0.18]}>
        <BakeryBreadGlbProp position={[0, 0.01, -0.02]} rotation={[0, 0, Math.PI / 2]} scale={0.76} />
      </group>
    );
  }
  return (
    <group name="cafeCarriedSnackProp" position={[0.005, 0.092, 0.032]} rotation={[1.42, 0, -0.08]}>
      <mesh position={[0, 0, 0]} castShadow>
        <boxGeometry args={[0.105, 0.058, 0.088]} />
        <meshStandardMaterial color="#e8d5b7" roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.031, 0]}>
        <boxGeometry args={[0.086, 0.014, 0.068]} />
        <meshStandardMaterial color={snackColor} roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.004, 0.045]}>
        <boxGeometry args={[0.052, 0.018, 0.004]} />
        <meshStandardMaterial color="#b21f24" roughness={0.55} />
      </mesh>
    </group>
  );
}

/**
 * Precomputed character-local coordinates of the pulled WinMart basket handle grip bar
 * and pushed shopping cart front-collision helper so hands stay locked onto handles
 * and the cart never clips/sinks into supermarket shelves.
 */
const BASKET_PROP_POS: [number, number, number] = [-0.22, 0, -0.38];
const BASKET_PROP_ROT: [number, number, number] = [0.12, Math.PI, 0];
const BASKET_PROP_SCALE = 1.09;
const BASKET_HANDLE_GRIP_LOCAL = new THREE.Vector3(0, 0.84 * BASKET_PROP_SCALE, -0.194 * BASKET_PROP_SCALE)
  .applyEuler(new THREE.Euler(BASKET_PROP_ROT[0], BASKET_PROP_ROT[1], BASKET_PROP_ROT[2]))
  .add(new THREE.Vector3(BASKET_PROP_POS[0], BASKET_PROP_POS[1], BASKET_PROP_POS[2]));

function resolveCartWalkCollision(px: number, pz: number, yaw: number): [number, number] {
  let [cx, cz] = resolvePlayerCollision(px, pz, 0.36);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  // Check both cart mid-body (0.46m ahead) and cart nose (0.74m ahead) against shelves/counters
  for (const dist of [0.46, 0.74]) {
    const testX = cx + fx * dist;
    const testZ = cz + fz * dist;
    const [colX, colZ] = resolveObstacleCollision(testX, testZ, 0.30);
    const dx = colX - testX;
    const dz = colZ - testZ;
    if (dx !== 0 || dz !== 0) {
      [cx, cz] = resolvePlayerCollision(cx + dx, cz + dz, 0.36);
    }
  }
  return [cx, cz];
}

/** 3D Bright Silver Wire-Mesh WinMart shopping cart pushed directly in front of player (handlebar at z=0.40, y=0.91) */
function WinMartPushedCartProp() {
  const basketItems = useGameStore((s) => s.winMartBasketItems);
  // Rotate PI so the red push handlebar (+Z in canonical cart at 0.32) faces the player at z = 0.72 - 0.32 = 0.40!
  return (
    <group name="winmartPushedCartProp" position={[0, 0, 0.72]} rotation={[0, Math.PI, 0]}>
      <WinMartSilverMeshCart3D items={basketItems} />
    </group>
  );
}

/** World-space prop rendered on the mall floor whenever the player drops carried shopping bags before fighting */
function DroppedCarriedBagsWorldProp() {
  const dropped = useGameStore((s) => s.droppedCarriedBags);
  if (!dropped) return null;
  return (
    <group name="droppedCarriedBagsWorldProp" position={[dropped.x, 0, dropped.z]}>
      {dropped.winMartBag && (
        <group position={[0, 0, 0]}>
          <WinMartWhiteGroceryBag3D fillCount={3} scale={1.02} />
        </group>
      )}
      {dropped.retailBagCount > 0 && (
        <group position={[dropped.winMartBag ? 0.24 : 0, 0.18, 0.05]}>
          <mesh castShadow>
            <boxGeometry args={[0.26, 0.34, 0.12]} />
            <meshStandardMaterial color="#d92b2b" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.19, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.06, 0.01, 8, 16, Math.PI]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Unified 3D Hollow Red WinMart wheeled pull-basket towed naturally behind/beside player's hand
 * (100% identical to the baskets stacked in the WinMart bay and aisles!).
 */
function WinMartPulledBasketProp({ parkedAtCheckout = false }: { parkedAtCheckout?: boolean }) {
  const basketItems = useGameStore((s) => s.winMartBasketItems);
  return (
    <group
      name="winmartPulledBasketProp"
      position={parkedAtCheckout ? [-0.36, 0, -0.05] : BASKET_PROP_POS}
      rotation={parkedAtCheckout ? [0, Math.PI, 0] : BASKET_PROP_ROT}
      scale={parkedAtCheckout ? 1 : BASKET_PROP_SCALE}
    >
      <WinMartRollingBasket3D handleExtended={!parkedAtCheckout} items={basketItems} />
    </group>
  );
}

/** 3D Metallic-Blue Bank Card with Gold EMV Chip held out during WinMart card checkout */
function BankCardHandProp() {
  return (
    <group position={[0.015, 0.095, 0.035]} rotation={[0.15, 0.25, -1.25]}>
      <mesh castShadow>
        <boxGeometry args={[0.086, 0.005, 0.054]} />
        <meshStandardMaterial color="#1d4ed8" metalness={0.55} roughness={0.22} />
      </mesh>
      <mesh position={[-0.022, 0.0032, 0.004]}>
        <boxGeometry args={[0.014, 0.001, 0.011]} />
        <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.2} />
      </mesh>
    </group>
  );
}

interface SeatedFreeArmPose {
  upperPitch: number;
  upperYaw: number;
  upperRoll: number;
  lowerPitch: number;
  lowerYaw: number;
  lowerRoll: number;
  handPitch: number;
  handRoll: number;
}

/**
 * Computes a smooth, naturally randomized idle arm pose for any seated arm NOT holding the phone/utensil.
 * Cycles organically across 4 distinct human postures:
 *   0: Háº¡ tháº³ng xuá»‘ng theo thÃ¢n ngÆ°á»i (relaxed straight down along torso/seat side)
 *   1: ÄÆ°a ngang trÆ°á»›c bá»¥ng / Ä‘Ã¹i (forearm folded gently horizontally across belly/lap)
 *   2: XÃ²e chá»¯ V sang bÃªn cáº¡nh (arm angled softly outward in a relaxed V-shape)
 *   3: Äáº·t nháº¹ lÃªn Ä‘Ã¹i / phÃ­a trÃªn máº·t bÃ n (relaxed lap or above-tabletop rest)
 */
function computeNaturalSeatedFreeArmPose(
  t: number,
  side: 'left' | 'right',
  hasTableInFront: boolean,
  seedOffset = 0
): SeatedFreeArmPose {
  const s = side === 'left' ? 1 : -1;
  const period = 6.8;
  const phaseTime = Math.max(0, t + seedOffset * 13.7);
  const seg = Math.floor(phaseTime / period);
  const localT = phaseTime - seg * period;
  const blendRaw = THREE.MathUtils.clamp((localT - (period - 1.5)) / 1.5, 0, 1);
  const blend = blendRaw * blendRaw * (3 - 2 * blendRaw);

  const pickIdx = (idx: number) => {
    const h = Math.abs(Math.sin(idx * 12.9898 + seedOffset * 78.233 + (side === 'left' ? 1.7 : 5.3)) * 43758.5453);
    return Math.floor(h) % 4;
  };

  const getPose = (variant: number): SeatedFreeArmPose => {
    if (variant === 0) {
      // 0: Háº¡ tháº³ng xuá»‘ng theo thÃ¢n ngÆ°á»i (relaxed straight down beside torso & hip)
      return {
        upperPitch: -0.10,
        upperYaw: s * -0.04,
        upperRoll: s * 0.14,
        lowerPitch: -0.24,
        lowerYaw: 0,
        lowerRoll: s * -0.04,
        handPitch: 0.08,
        handRoll: s * 0.04
      };
    }
    if (variant === 1) {
      // 1: ÄÆ°a ngang trÆ°á»›c bá»¥ng / Ä‘Ã¹i (forearm draped horizontally across stomach/lap, safely behind any tabletop!)
      return {
        upperPitch: -0.34,
        upperYaw: s * -0.20,
        upperRoll: s * 0.16,
        lowerPitch: -1.42,
        lowerYaw: s * -0.58,
        lowerRoll: s * -0.12,
        handPitch: 0.06,
        handRoll: s * 0.06
      };
    }
    if (variant === 2) {
      // 2: XÃ²e chá»¯ V sang bÃªn cáº¡nh (relaxed V-shape angled gently outward to the side)
      return {
        upperPitch: -0.22,
        upperYaw: s * 0.10,
        upperRoll: s * 0.44,
        lowerPitch: -0.52,
        lowerYaw: s * 0.18,
        lowerRoll: s * 0.14,
        handPitch: -0.04,
        handRoll: s * -0.06
      };
    }
    // 3: ThÆ° giÃ£n trÃªn Ä‘Ã¹i hoáº·c phÃ­a trÃªn máº·t bÃ n (strictly ABOVE tabletop when a table sits in front!)
    if (hasTableInFront) {
      return {
        upperPitch: -1.04,
        upperYaw: s * -0.18,
        upperRoll: s * 0.17,
        lowerPitch: -1.64,
        lowerYaw: s * -0.08,
        lowerRoll: s * -0.08,
        handPitch: -0.02,
        handRoll: s * 0.05
      };
    }
    return {
      upperPitch: -0.52,
      upperYaw: s * -0.12,
      upperRoll: s * 0.20,
      lowerPitch: -1.14,
      lowerYaw: s * -0.10,
      lowerRoll: s * -0.06,
      handPitch: 0.04,
      handRoll: s * 0.05
    };
  };

  const pA = getPose(pickIdx(seg));
  const pB = getPose(pickIdx(seg + 1));
  const micro = Math.sin(t * 0.55 + seedOffset) * 0.024;
  return {
    upperPitch: THREE.MathUtils.lerp(pA.upperPitch, pB.upperPitch, blend) + micro,
    upperYaw: THREE.MathUtils.lerp(pA.upperYaw, pB.upperYaw, blend) + micro * 0.4,
    upperRoll: THREE.MathUtils.lerp(pA.upperRoll, pB.upperRoll, blend),
    lowerPitch: THREE.MathUtils.lerp(pA.lowerPitch, pB.lowerPitch, blend) - micro * 0.8,
    lowerYaw: THREE.MathUtils.lerp(pA.lowerYaw, pB.lowerYaw, blend),
    lowerRoll: THREE.MathUtils.lerp(pA.lowerRoll, pB.lowerRoll, blend),
    handPitch: THREE.MathUtils.lerp(pA.handPitch, pB.handPitch, blend) + micro * 0.6,
    handRoll: THREE.MathUtils.lerp(pA.handRoll, pB.handRoll, blend)
  };
}

function CustomGlbCharacter({
  bagCount,
  rigMapRef,
  faceMeshRef,
  faceMatRef,
  faceUniformsRef,
  exprTexturesRef,
  bagSwayRef,
  screenLitRef
}: {
  bagCount: number;
  rigMapRef: React.MutableRefObject<Record<string, BoneRestEntry>>;
  faceMeshRef: React.MutableRefObject<THREE.Mesh | null>;
  faceMatRef: React.MutableRefObject<THREE.MeshStandardMaterial | null>;
  faceUniformsRef: React.MutableRefObject<FaceBlendShaderUniforms>;
  exprTexturesRef: React.MutableRefObject<Record<FacialExpression, THREE.Texture> | null>;
  bagSwayRef: React.RefObject<THREE.Group | null>;
  screenLitRef: React.MutableRefObject<number>;
}) {
  const { gl } = useThree();
  const maxAnisotropy = useMemo(() => Math.min(8, gl.capabilities.getMaxAnisotropy()), [gl]);
  const selectedCharacterId = useGameStore((s) => s.selectedCharacterId);
  const selectedOutfitPreset = useGameStore((s) => s.selectedOutfitPreset);
  const isHuong = false;
  const isPreFittedOutfit = selectedOutfitPreset !== 'default';
  const activeCharacterModelUrl =
    selectedOutfitPreset === 'elegant'
      ? KJJ_OUTFIT_CHIC_URL
      : CHARACTER_MODEL_URL;
  const gltf = useSafeGLTF(
    activeCharacterModelUrl,
    !isHuong && selectedOutfitPreset === 'default' && HAS_STUDIO_GLB && HAS_CUSTOM_GLB
      ? '/models/characters/kjjm/character.glb'
      : undefined
  );
  // Always clone gltf.scene so gameplay poses/bone scales/shaders NEVER mutate shared useSafeGLTF cache
  // (which would otherwise leak seated poses & mutated shaders into RoyalCharacterSelectStage!)
  const clonedScene = useMemo(() => {
    if (!gltf) return null;
    const clone = SkeletonUtils.clone(gltf.scene) as THREE.Group;
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry) {
          mesh.geometry = mesh.geometry.clone();
        }
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
      }
    });
    return clone;
  }, [gltf]);
  useEffect(() => {
    return () => {
      rigMapRef.current = {};
      faceMeshRef.current = null;
      faceMatRef.current = null;
      if (clonedScene) {
        clonedScene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        });
      }
    };
  }, [clonedScene, rigMapRef, faceMeshRef, faceMatRef]);
  const exprTextures = useSafeExpressionTextures(EXPRESSION_URLS);
  const equippedOutfit = useGameStore((s) => s.equippedOutfit);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isSeatedMassage = useGameStore((s) => Boolean(s.seatedMassageChairId));
  const seatedCafeSeatId = useGameStore((s) => s.seatedCafeSeatId);
  const isSeatedCafe = Boolean(seatedCafeSeatId);
  const seatedBakerySeatId = useGameStore((s) => s.seatedBakerySeatId);
  const isSeatedBakery = Boolean(seatedBakerySeatId);
  const isSeatedFountain = useGameStore((s) => Boolean(s.seatedFountainSeatId));
  const seatedBbqSeatId = useGameStore((s) => s.seatedBbqSeatId);
  const isSeatedBbq = Boolean(seatedBbqSeatId);
  const seatedSalonStationId = useGameStore((s) => s.seatedSalonStationId);
  const isSeatedSalon = Boolean(seatedSalonStationId);
  const seatedArcadeSeatId = useGameStore((s) => s.seatedArcadeSeatId);
  const seatedFishSeatId = useGameStore((s) => s.seatedFishSeatId);
  const isSeatedArcade = Boolean(seatedArcadeSeatId || seatedFishSeatId);
  const prevArcadeSeatRef = useRef<ArcadeMachineSeatDef | null>(null);
  const salonServicePhase = useGameStore((s) => s.salonServicePhase);
  const salonPreviewHairStyle = useGameStore((s) => s.salonPreviewHairStyle);
  const salonPreviewHairColor = useGameStore((s) => s.salonPreviewHairColor);
  const salonAppliedHairStyle = useGameStore((s) => s.salonAppliedHairStyle);
  const salonAppliedHairColor = useGameStore((s) => s.salonAppliedHairColor);
  const salonAppliedMakeupColor = useGameStore((s) => s.salonAppliedMakeupColor);
  const salonAppliedManicureColor = useGameStore((s) => s.salonAppliedManicureColor);
  const bbqTableVersion = useGameStore((s) => s.bbqTableVersion);
  const restroomHandWashActive = useGameStore((s) => s.restroomHandWashActive);
  const restroomKickActive = useGameStore((s) => s.restroomKickActive);
  const isCafePhoneBrowsing = useGameStore((s) => s.isCafePhoneBrowsing);
  const carriedCafeOrder = useGameStore((s) => s.carriedCafeOrder);
  const tablePlacedCafeOrder = useGameStore((s) => s.tablePlacedCafeOrder);
  const cafeDrinkAnimUntil = useGameStore((s) => s.cafeDrinkAnimUntil);
  const isBakeryPhoneBrowsing = useGameStore((s) => s.isBakeryPhoneBrowsing);
  const isBbqPhoneBrowsing = useGameStore((s) => s.isBbqPhoneBrowsing);
  const carriedBakeryOrder = useGameStore((s) => s.carriedBakeryOrder);
  const tablePlacedBakeryOrder = useGameStore((s) => s.tablePlacedBakeryOrder);
  const bakeryEatAnimUntil = useGameStore((s) => s.bakeryEatAnimUntil);
  const isInsideShop = useGameStore((s) => s.isInsideShop);
  const winMartCarrier = useGameStore((s) => s.winMartCarrier);
  const winMartCheckoutPhase = useGameStore((s) => s.winMartCheckoutPhase);
  const carryingWinMartBag = useGameStore((s) => s.carryingWinMartBag);
  const hasDroppedCarriedBags = useGameStore((s) => Boolean(s.droppedCarriedBags));
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside' || s.isRidingScooter);
  const activeSportGear = useGameStore((s) => s.activeSportGear);
  const selectedPatinColor = useGameStore((s) => s.selectedPatinColor);
  const sportTryOnEquipped = useGameStore((s) => s.sportTryOnEquipped);
  const activeSportGymActivity = useGameStore((s) => s.activeSportGymActivity);
  const purchasedItems = useGameStore((s) => s.purchasedItems);
  const carriedRetailShopId = useGameStore((s) => s.carriedRetailShopId);
  const activeShopCarrier = isInsideShop ? winMartCarrier : 'none';
  const activeShopWinMartBag = carryingWinMartBag;
  const defaultTopTexRef = useRef<THREE.Texture | null>(null);
  const defaultBottomTexRef = useRef<THREE.Texture | null>(null);

  const [isSippingFromTable, setIsSippingFromTable] = useState(false);
  useEffect(() => {
    const rem = cafeDrinkAnimUntil - performance.now();
    if (rem <= 0) {
      setIsSippingFromTable(false);
      return;
    }
    setIsSippingFromTable(true);
    const timer = window.setTimeout(() => {
      setIsSippingFromTable(false);
      // When cup returns to table (not held in hand), automatically pick up orange iPhone 17 again!
      const st = useGameStore.getState();
      if (st.seatedCafeSeatId && st.carriedCafeOrder === null && !st.isCafePhoneBrowsing) {
        st.toggleCafePhoneBrowsing();
      }
    }, Math.max(80, rem));
    return () => window.clearTimeout(timer);
  }, [cafeDrinkAnimUntil]);

  const [isEatingBakeryFromTable, setIsEatingBakeryFromTable] = useState(false);
  useEffect(() => {
    const rem = bakeryEatAnimUntil - performance.now();
    if (rem <= 0) {
      setIsEatingBakeryFromTable(false);
      return;
    }
    setIsEatingBakeryFromTable(true);
    const timer = window.setTimeout(() => {
      setIsEatingBakeryFromTable(false);
      // When food returns to table (not held in hand), automatically pick up orange iPhone 17 again!
      const st = useGameStore.getState();
      if (st.seatedBakerySeatId && st.carriedBakeryOrder === null && !st.isBakeryPhoneBrowsing) {
        st.toggleBakeryPhoneBrowsing();
      }
    }, Math.max(80, rem));
    return () => window.clearTimeout(timer);
  }, [bakeryEatAnimUntil]);

  // Track short-lived BBQ dining utensil prop (tongs/chopsticks/drink glass) while seated at BBQ
  const [activeBbqProp, setActiveBbqProp] = useState<'grill' | 'eat' | 'drink' | null>(null);
  useEffect(() => {
    if (!isSeatedBbq) {
      setActiveBbqProp(null);
      return;
    }
    const act = liveBbqState.playerAction;
    const rem = liveBbqState.playerActionUntilMs - performance.now();
    if (rem <= 0 || (act !== 'grill' && act !== 'eat' && act !== 'drink')) {
      setActiveBbqProp(null);
      return;
    }
    setActiveBbqProp(act);
    const timer = window.setTimeout(() => setActiveBbqProp(null), Math.max(100, rem));
    return () => window.clearTimeout(timer);
  }, [isSeatedBbq, bbqTableVersion]);

  const { uniqloBagCount, canifaBagCount, otherBagCount } = useMemo(() => {
    if (!carriedRetailShopId) {
      return { uniqloBagCount: 0, canifaBagCount: 0, otherBagCount: 0 };
    }
    const activeItems = purchasedItems.filter((p) => p.shopId === carriedRetailShopId);
    const uniqloCount = activeItems.filter((p) => p.shopId === 'clothing').length;
    const canifaCount = activeItems.filter((p) => p.shopId === 'canifa').length;
    const otherCount = activeItems.length - uniqloCount - canifaCount;
    return {
      uniqloBagCount: Math.ceil(uniqloCount / 2),
      canifaBagCount: Math.ceil(canifaCount / 2),
      otherBagCount: Math.ceil(otherCount / 2)
    };
  }, [purchasedItems, carriedRetailShopId]);

  const [anchors, setAnchors] = useState<{
    pelvis: THREE.Object3D | null;
    thighL: THREE.Object3D | null;
    thighR: THREE.Object3D | null;
    pelvisBindInv: THREE.Matrix4 | null;
    thighLBindInv: THREE.Matrix4 | null;
    thighRBindInv: THREE.Matrix4 | null;
    handL: THREE.Object3D | null;
    handR: THREE.Object3D | null;
    lowerarmL: THREE.Object3D | null;
    lowerarmR: THREE.Object3D | null;
    spine2: THREE.Object3D | null;
    neck: THREE.Object3D | null;
    head: THREE.Object3D | null;
    footL: THREE.Object3D | null;
    footR: THREE.Object3D | null;
    footLBindInv: THREE.Matrix4 | null;
    footRBindInv: THREE.Matrix4 | null;
    skeleton: THREE.Skeleton | null;
    bindMatrix: THREE.Matrix4 | null;
    phoneAnchorPos: [number, number, number];
    phoneAnchorRot: [number, number, number];
    phonePocketPos: [number, number, number];
    phonePocketRot: [number, number, number];
  }>({
    pelvis: null,
    thighL: null,
    thighR: null,
    pelvisBindInv: null,
    thighLBindInv: null,
    thighRBindInv: null,
    handL: null,
    handR: null,
    lowerarmL: null,
    lowerarmR: null,
    spine2: null,
    neck: null,
    head: null,
    footL: null,
    footR: null,
    footLBindInv: null,
    footRBindInv: null,
    skeleton: null,
    bindMatrix: null,
    phoneAnchorPos: [-0.0208, 0.0938, -0.0324],
    phoneAnchorRot: [-0.5781, -0.6694, 0.3525],
    phonePocketPos: [-0.085, 0.015, -0.115],
    phonePocketRot: [0, Math.PI, 0]
  });
  const pocketScreenLitRef = useRef<number>(0);

  // Pre-refine & upload all 9 1024x1024 sRGB expression textures (crisp eyebrow tails, fuller coral-rose lips, clear eyes)
  useEffect(() => {
    const refinedMap = {} as Record<FacialExpression, THREE.Texture>;
    const createdTextures: THREE.Texture[] = [];

    (Object.keys(exprTextures) as FacialExpression[]).forEach((key) => {
      const rawTex = exprTextures[key];
      rawTex.flipY = false;
      rawTex.colorSpace = THREE.SRGBColorSpace;
      rawTex.anisotropy = maxAnisotropy;

      const refined = HAS_STUDIO_GLB
        ? createRefinedExpressionTexture(rawTex, key, maxAnisotropy)
        : rawTex;
      if (refined !== rawTex) createdTextures.push(refined);

      gl.initTexture(refined);
      refinedMap[key] = refined;
    });

    exprTexturesRef.current = refinedMap;
    faceUniformsRef.current.uTexCurrent.value = refinedMap.neutral;
    faceUniformsRef.current.uTexNeutral.value = refinedMap.neutral;
    faceUniformsRef.current.uTexNext.value = refinedMap.calm;

    return () => {
      createdTextures.forEach((tex) => tex.dispose());
    };
  }, [exprTextures, exprTexturesRef, faceUniformsRef, gl, maxAnisotropy]);

  // Bind 53-bone skeleton rest orientations in character space + inject smooth expression blend shader on Mat_Face
  useEffect(() => {
    if (!gltf || !clonedScene) return;
    defaultTopTexRef.current = null;
    defaultBottomTexRef.current = null;
    const scene = clonedScene;
    scene.position.set(0, 0, 0);
    scene.rotation.set(0, 0, 0);
    scene.scale.set(1, 1, 1);
    scene.updateMatrixWorld(true);

    const sceneWorldQuatInv = new THREE.Quaternion();
    scene.getWorldQuaternion(sceneWorldQuatInv).invert();

    const boneEntries: Record<string, BoneRestEntry> = {};
    let pelvisBone: THREE.Object3D | null = null;
    let thighLBone: THREE.Object3D | null = null;
    let thighRBone: THREE.Object3D | null = null;
    let handLBone: THREE.Object3D | null = null;
    let handRBone: THREE.Object3D | null = null;
    let lowerarmLBone: THREE.Object3D | null = null;
    let lowerarmRBone: THREE.Object3D | null = null;
    let spine2Bone: THREE.Object3D | null = null;
    let neckBone: THREE.Object3D | null = null;
    let headBone: THREE.Object3D | null = null;
    let footLBone: THREE.Object3D | null = null;
    let footRBone: THREE.Object3D | null = null;
    let mainSkeleton: THREE.Skeleton | null = null;
    let mainBindMatrix: THREE.Matrix4 | null = null;

    // character-studio.glb is sculpted directly in Blender (WYSIWYG) â€” NEVER double-sculpt at runtime!
    const isPreBakedSculpt =
      !isHuong &&
      (HAS_STUDIO_GLB ||
        Boolean(
          (gltf.asset as { extras?: { aeonSculptBaked?: boolean } } | undefined)?.extras?.aeonSculptBaked
        ));
    const huongSkinSync: HuongSkinSyncUniform = { value: null };

    scene.traverse((child) => {
      if ((child as THREE.Bone).isBone) {
        const bone = child as THREE.Bone;
        const parentWorldQ = new THREE.Quaternion();
        if (bone.parent) {
          bone.parent.getWorldQuaternion(parentWorldQ);
          parentWorldQ.premultiply(sceneWorldQuatInv);
        }
        const boneWorldQ = new THREE.Quaternion();
        bone.getWorldQuaternion(boneWorldQ);
        boneWorldQ.premultiply(sceneWorldQuatInv);

        const posture = CHARACTER_REFINEMENT_CONFIG.posture;
        const initPitch =
          bone.name === 'spine_01'
            ? posture.spine01Pitch
            : bone.name === 'spine_02'
              ? posture.spine02Pitch
              : bone.name === 'spine_03'
                ? posture.spine03Pitch
                : bone.name === 'neck_01'
                  ? posture.neck01Pitch
                  : bone.name === 'head'
                    ? posture.headPitch
                    : 0;
        let restLocalQ = bone.quaternion.clone();
        if (bone.name === 'upperarm_l' || bone.name === 'upperarm_r') {
          // Relax both protagonists' symmetric 19Â° A-pose arms gently (-5.5Â°) to a natural ~13.5Â° hang
          // (cleanly separated from hips & thighs with zero waist pinching or sideways flare)
          const adductRoll = bone.name === 'upperarm_l' ? -0.095 : 0.095;
          const adductDelta = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(0, 0, adductRoll, 'YXZ')
          );
          restLocalQ = parentWorldQ
            .clone()
            .invert()
            .multiply(adductDelta)
            .multiply(parentWorldQ)
            .multiply(restLocalQ);
        }
        boneEntries[bone.name] = {
          bone,
          restLocalQuat: restLocalQ,
          restWorldQuat: boneWorldQ.clone(),
          parentCharQuat: parentWorldQ.clone(),
          parentCharQuatInv: parentWorldQ.clone().invert(),
          currentAngles: new THREE.Vector3(initPitch, 0, 0)
        };
        if (bone.name === 'pelvis') pelvisBone = bone;
        if (bone.name === 'thigh_l') thighLBone = bone;
        if (bone.name === 'thigh_r') thighRBone = bone;
        if (bone.name === 'hand_l') handLBone = bone;
        if (bone.name === 'hand_r') handRBone = bone;
        if (bone.name === 'lowerarm_l') lowerarmLBone = bone;
        if (bone.name === 'lowerarm_r') lowerarmRBone = bone;
        if (bone.name === 'spine_02') spine2Bone = bone;
        if (bone.name === 'neck_01') neckBone = bone;
        if (bone.name === 'head') headBone = bone;
        if (bone.name === 'foot_l') footLBone = bone;
        if (bone.name === 'foot_r') footRBone = bone;
      }

      if ((child as THREE.SkinnedMesh).isSkinnedMesh && !mainSkeleton) {
        const sm = child as THREE.SkinnedMesh;
        if (sm.skeleton) {
          mainSkeleton = sm.skeleton;
          mainBindMatrix = sm.bindMatrix.clone();
        }
      }

      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const isKjjStudio = !isHuong && HAS_STUDIO_GLB;
        const isHairStrandMesh =
          isKjjStudio &&
          (child.name.includes('Fine strands') ||
            child.name.includes('Fine_strands') ||
            child.name === 'Mesh_Hair_Strands' ||
            mats.some((m) => (m as THREE.MeshStandardMaterial)?.name?.startsWith('Hair strands')));
        if (isHairStrandMesh) {
          // Hide coplanar fine-strand overlay so zero Z-fighting sparkle dots appear on the sculpted hair dome
          mesh.visible = false;
        }

        mats.forEach((m) => {
          const mat = m as THREE.MeshStandardMaterial;
          if (!mat) return;
          if (mat.map) {
            mat.map.anisotropy = maxAnisotropy;
          }
          if (isHuong) {
            if (!mat.userData.origColor && mat.color) {
              mat.userData.origColor = mat.color.clone();
            }
            if (mat.name === 'Mat_Face_Huong') {
              faceMatRef.current = mat;
              faceMeshRef.current = mesh;
              configureRefinedHuongFaceMaterial(mat, mesh, huongSkinSync);
            } else if (child.name === 'Mesh_Top_Default') {
              if (mat.name === 'Onyx cotton' && mat.map && !defaultTopTexRef.current) {
                defaultTopTexRef.current = mat.map;
              }
              if (mat.map) {
                mat.emissive.set('#ffffff');
                mat.emissiveMap = mat.map;
                mat.emissiveIntensity = 0.14;
              }
              mat.envMapIntensity = 0.10;
              mat.needsUpdate = true;
            } else if (child.name === 'Mesh_Bottom') {
              if (mat.name === 'Ivory denim' && mat.map && !defaultBottomTexRef.current) {
                defaultBottomTexRef.current = mat.map;
              }
              if (mat.map) {
                mat.emissive.set('#ffffff');
                mat.emissiveMap = mat.map;
                mat.emissiveIntensity = 0.14;
              }
              mat.envMapIntensity = 0.12;
              mat.needsUpdate = true;
            } else if (child.name === 'Mesh_Body_Huong' || mat.name === 'Warm peach') {
              // Match face shading & sRGB skin decoding 1:1 and prevent rim shadow onto neck
              configureRefinedHuongBodySkinMaterial(mat, mesh, huongSkinSync);
            } else if (
              child.name === 'Mesh_Hair_Huong' ||
              mat.name.startsWith('Chestnut') ||
              mat.name.startsWith('Espresso')
            ) {
              mat.map = null;
              mat.color.set('#261712');
              mat.roughness = 0.48;
              mat.metalness = 0.0;
              mat.envMapIntensity = 0.26;
              mat.needsUpdate = true;
            }
            return;
          }
          if (mat.name === 'Mat_Hair_Studio') {
            if (!isPreBakedSculpt) {
              sculptStudioHairGeometry(mesh);
            }
            configureRefinedHairMaterial(mat, maxAnisotropy);
          } else if (mat.name === 'Mat_Hair' && mat.map) {
            // Preserve the chestnut strand detail in the mall's shaded areas.
            mat.emissive.set('#ffffff');
            mat.emissiveMap = mat.map;
            mat.emissiveIntensity = 0.30;
            mat.needsUpdate = true;
          }
          if (isKjjStudio && (child.name === 'Mesh_Body' || mat.name === 'Mat_Body_Kjjm')) {
            configureRefinedBodySkinMaterial(mat, mesh, faceUniformsRef);
          }
          if (
            isKjjStudio &&
            (child.name === 'Mesh_WatchDial' ||
              child.name === 'Mesh_WatchStrap' ||
              mat.name === 'Watch | metallic silver strap' ||
              /watch.*strap/i.test(mat.name))
          ) {
            const isStrap =
              child.name === 'Mesh_WatchStrap' ||
              mat.name === 'Watch | metallic silver strap' ||
              /watch.*strap/i.test(mat.name);
            mat.color.set(isStrap ? '#e8451c' : '#e8ecf2');
            mat.metalness = isStrap ? 0.08 : 0.95;
            mat.roughness = isStrap ? 0.42 : 0.18;
            mat.envMapIntensity = isStrap ? 0.65 : 1.4;
            mat.needsUpdate = true;
          }
          if (isKjjStudio && child.name === 'Mesh_Top_Default') {
            const lotusTex = createBlackLotusTopTexture(maxAnisotropy);
            defaultTopTexRef.current = lotusTex;
            mat.map = lotusTex;
            mat.color.set('#ffffff');
            mat.roughness = 0.90;
            mat.metalness = 0.0;
            mat.envMapIntensity = 0.06;
            mat.emissive.set('#ffffff');
            mat.emissiveMap = lotusTex;
            mat.emissiveIntensity = 0.16;
            mat.needsUpdate = true;
          } else if (isKjjStudio && child.name === 'Mesh_Top_Default_Collar') {
            mat.map = null;
            mat.color.set('#14151a');
            mat.roughness = 0.90;
            mat.metalness = 0.0;
            mat.envMapIntensity = 0.06;
            mat.emissive.set('#14151a');
            mat.emissiveMap = null;
            mat.emissiveIntensity = 0.16;
            mat.needsUpdate = true;
          } else if (
            isKjjStudio &&
            mat.map &&
            (child.name === 'Mesh_Bottom' || child.name.startsWith('Mesh_Bottom_Default'))
          ) {
            if (!defaultBottomTexRef.current) {
              defaultBottomTexRef.current = mat.map;
            }
            // The mall has a fixed light budget. Supply a small diffuse fill on the studio garment textures.
            mat.emissive.set('#ffffff');
            mat.emissiveMap = mat.map;
            mat.emissiveIntensity = 0.19;
            mat.envMapIntensity = 0.14;
            mat.needsUpdate = true;
          }
          if (mat?.name === 'Mat_Face_Studio') {
            faceMatRef.current = mat;
            faceMeshRef.current = mesh;
            if (!isPreBakedSculpt) {
              sculptStudioFaceGeometry(mesh);
            }
            configureRefinedFaceMaterial(mat, mesh, faceUniformsRef, maxAnisotropy);
          } else if (mat && mat.name.startsWith('Mat_Face')) {
            faceMatRef.current = mat;
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              faceMeshRef.current = mesh;
            }
            if (exprTexturesRef.current) {
              mat.map = exprTexturesRef.current.neutral;
            }
            mat.onBeforeCompile = (shader) => {
              shader.uniforms.uTexNext = faceUniformsRef.current.uTexNext;
              shader.uniforms.uMix = faceUniformsRef.current.uMix;
              shader.fragmentShader = shader.fragmentShader
                .replace(
                  '#include <common>',
                  `#include <common>
                   uniform sampler2D uTexNext;
                   uniform float uMix;`
                )
                .replace(
                  '#include <map_fragment>',
                  `#include <map_fragment>
                   #ifdef USE_MAP
                     vec4 nextExprColor = texture2D(uTexNext, vMapUv);
                     diffuseColor.rgb = mix(diffuseColor.rgb, nextExprColor.rgb, clamp(uMix, 0.0, 1.0));
                   #endif`
                );
            };
            mat.customProgramCacheKey = () => 'aeon-face-expression-blend-v2';
            mat.needsUpdate = true;
          }
        });
      }
    });

    rigMapRef.current = boneEntries;

    // Measure unposed character-space bone directions & segment lengths (including HÆ°Æ¡ng's shoulder adduction
    // and the 0.90x forearm scaling) so 2-bone handlebar grip IK aligns identically on Kjj and HÆ°Æ¡ng!
    Object.values(boneEntries).forEach((entry) => {
      entry.bone.quaternion.copy(entry.restLocalQuat);
    });
    scene.updateMatrixWorld(true);
    scene.getWorldQuaternion(sceneWorldQuatInv).invert();
    Object.values(boneEntries).forEach((entry) => {
      entry.charScene = scene;
      const liveBoneCharQ = new THREE.Quaternion();
      entry.bone.getWorldQuaternion(liveBoneCharQ);
      liveBoneCharQ.premultiply(sceneWorldQuatInv);
      entry.restBoneCharQuat = liveBoneCharQ;
    });
    const tmpP0 = new THREE.Vector3();
    const tmpP1 = new THREE.Vector3();
    const pairs: Array<[string, string]> = [
      ['upperarm_l', 'lowerarm_l'],
      ['upperarm_r', 'lowerarm_r'],
      ['lowerarm_l', 'hand_l'],
      ['lowerarm_r', 'hand_r'],
      ['hand_l', 'middle_01_l'],
      ['hand_r', 'middle_01_r']
    ];
    for (const [parentName, childName] of pairs) {
      const pe = boneEntries[parentName];
      const ce = boneEntries[childName];
      if (pe && ce) {
        pe.bone.getWorldPosition(tmpP0);
        ce.bone.getWorldPosition(tmpP1);
        tmpP1.sub(tmpP0).applyQuaternion(sceneWorldQuatInv);
        const len = tmpP1.length();
        if (len > 1e-4) {
          pe.boneLen = len;
          pe.restDirChar = tmpP1.clone().divideScalar(len);
        }
      }
    }

    // Measure exact anatomical inner-palm normal for both hands directly from the skeleton's knuckles
    const pHandInit = new THREE.Vector3();
    const pIdxInit = new THREE.Vector3();
    const pMidInit = new THREE.Vector3();
    const pPnkInit = new THREE.Vector3();
    const pTh2Init = new THREE.Vector3();
    for (const sfx of ['l', 'r'] as const) {
      const he = boneEntries[`hand_${sfx}`];
      const ie = boneEntries[`index_01_${sfx}`];
      const me = boneEntries[`middle_01_${sfx}`];
      const pe = boneEntries[`pinky_01_${sfx}`];
      const te = boneEntries[`thumb_02_${sfx}`];
      if (he && ie && me && pe && te) {
        he.bone.getWorldPosition(pHandInit);
        ie.bone.getWorldPosition(pIdxInit);
        me.bone.getWorldPosition(pMidInit);
        pe.bone.getWorldPosition(pPnkInit);
        te.bone.getWorldPosition(pTh2Init);
        const uFwd = pMidInit.clone().sub(pHandInit).applyQuaternion(sceneWorldQuatInv).normalize();
        const uAcrossRaw = pIdxInit.clone().sub(pPnkInit).applyQuaternion(sceneWorldQuatInv).normalize();
        const uPalm = new THREE.Vector3().crossVectors(uAcrossRaw, uFwd).normalize();
        const toThumb = pTh2Init.clone().sub(pMidInit).applyQuaternion(sceneWorldQuatInv);
        if (uPalm.dot(toThumb) < 0) {
          uPalm.negate();
        }
        if (he.restDirChar) {
          uPalm.addScaledVector(he.restDirChar, -uPalm.dot(he.restDirChar)).normalize();
        }
        he.restPalmChar = uPalm;
      }
    }

    let pelvisBindInv: THREE.Matrix4 | null = null;
    let thighLBindInv: THREE.Matrix4 | null = null;
    let thighRBindInv: THREE.Matrix4 | null = null;
    let footLBindInv: THREE.Matrix4 | null = null;
    let footRBindInv: THREE.Matrix4 | null = null;
    const resolvedSkeleton = mainSkeleton as THREE.Skeleton | null;
    if (resolvedSkeleton) {
      const idxPelvis = resolvedSkeleton.bones.findIndex((b) => b.name === 'pelvis');
      const idxThighL = resolvedSkeleton.bones.findIndex((b) => b.name === 'thigh_l');
      const idxThighR = resolvedSkeleton.bones.findIndex((b) => b.name === 'thigh_r');
      const idxL = resolvedSkeleton.bones.findIndex((b) => b.name === 'foot_l');
      const idxR = resolvedSkeleton.bones.findIndex((b) => b.name === 'foot_r');
      if (idxPelvis >= 0 && resolvedSkeleton.boneInverses[idxPelvis]) {
        pelvisBindInv = resolvedSkeleton.boneInverses[idxPelvis].clone();
      }
      if (idxThighL >= 0 && resolvedSkeleton.boneInverses[idxThighL]) {
        thighLBindInv = resolvedSkeleton.boneInverses[idxThighL].clone();
      }
      if (idxThighR >= 0 && resolvedSkeleton.boneInverses[idxThighR]) {
        thighRBindInv = resolvedSkeleton.boneInverses[idxThighR].clone();
      }
      if (idxL >= 0 && resolvedSkeleton.boneInverses[idxL]) {
        footLBindInv = resolvedSkeleton.boneInverses[idxL].clone();
      }
      if (idxR >= 0 && resolvedSkeleton.boneInverses[idxR]) {
        footRBindInv = resolvedSkeleton.boneInverses[idxR].clone();
      }
    }
    // Compute exact palm-flush iPhone anchor directly in Three.js live `hand_r` bone local space
    // (guarantees zero Blender-vs-glTF coordinate mismatch: back glass flush on inner palm, screen facing out!)
    let phoneAnchorPos: [number, number, number] = [-0.0208, 0.0938, -0.0324];
    let phoneAnchorRot: [number, number, number] = [-0.5781, -0.6694, 0.3525];
    const idx1Bone = boneEntries['index_01_r']?.bone;
    const mid1Bone = boneEntries['middle_01_r']?.bone;
    const pnk1Bone = boneEntries['pinky_01_r']?.bone;
    const th2Bone = boneEntries['thumb_02_r']?.bone;
    if (handRBone && idx1Bone && mid1Bone && pnk1Bone && th2Bone) {
      clonedScene.updateMatrixWorld(true);
      const toHandLocal = (b: THREE.Bone) =>
        handRBone!.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
      const pIdx = toHandLocal(idx1Bone);
      const pMid = toHandLocal(mid1Bone);
      const pPnk = toHandLocal(pnk1Bone);
      const pTh2 = toHandLocal(th2Bone);

      // +Y_phone: wrist -> middle knuckle (phone length axis)
      const uY = pMid.clone().normalize();
      // +X_phone: pinky -> index (across palm toward thumb side)
      const uXRaw = pIdx.clone().sub(pPnk).normalize();
      // +Z_phone: palm normal pointing OUT of inner palm (verified by thumb_02_r side!)
      const uZ = new THREE.Vector3().crossVectors(uXRaw, uY).normalize();
      if (uZ.dot(pTh2.clone().sub(pMid)) < 0) {
        uZ.negate();
      }
      const uX = new THREE.Vector3().crossVectors(uY, uZ).normalize();

      // 90-deg ergonomic human smartphone grip in live Three.js hand_r bone space:
      // +X_phone (width 7.33cm)   = -uY (spans cleanly between palm/thumb rail and 4 curled fingertips!)
      // +Y_phone (length 15.13cm) = +uX (horizontal forward-back at side; upright portrait when browsing!)
      // +Z_phone (OLED screen)    = +uZ (faces out of inner palm!)
      const negUY = uY.clone().negate();
      const mBase = new THREE.Matrix4().makeBasis(negUY, uX, uZ);
      // Gentle +10Â° roll around phone length (+Y_phone) so top rail clears thumb web and rests on thumb pad
      const mTilt = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(0, 0.18, 0, 'XYZ')
      );
      mBase.multiply(mTilt);
      const eul = new THREE.Euler().setFromRotationMatrix(mBase, 'XYZ');

      // Nested snugly inside curled palm & 4 fingers:
      // uX = +0.012 (grip lower-mid phone), uY = +0.082 (clears thumb web, bottom rail cradled by 4 fingertips),
      // uZ = +0.031 (back glass flush on inner palm/knuckles, thumb resting on front-top bezel!)
      const pos = new THREE.Vector3()
        .addScaledVector(uX, 0.012)
        .addScaledVector(uY, 0.082)
        .addScaledVector(uZ, 0.031);
      phoneAnchorPos = [pos.x, pos.y, pos.z];
      phoneAnchorRot = [eul.x, eul.y, eul.z];
    }

    // Compute exact back-right jeans pocket anchor directly in live `pelvis` bone local space
    // so when playing/using ANY machine, the Cosmic Orange iPhone 17 Pro sits visibly tucked in the back pocket!
    let phonePocketPos: [number, number, number] = [-0.085, 0.015, -0.115];
    let phonePocketRot: [number, number, number] = [0, Math.PI, 0];
    const spine1Bone = boneEntries['spine_01']?.bone;
    if (pelvisBone && thighLBone && thighRBone && spine1Bone) {
      const pelvisObj = pelvisBone as THREE.Object3D;
      clonedScene.updateMatrixWorld(true);
      const toPelvisLocal = (b: THREE.Object3D) =>
        pelvisObj.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
      const pThL = toPelvisLocal(thighLBone);
      const pThR = toPelvisLocal(thighRBone);
      const pSp1 = toPelvisLocal(spine1Bone);
      const uUp = pSp1.clone().normalize();
      const uRightRaw = pThR.clone().sub(pThL).normalize();
      const pWorld = pelvisObj.getWorldPosition(new THREE.Vector3());
      const pBackWorld = pWorld.clone().add(new THREE.Vector3(0, 0, -1));
      const uBack = pelvisObj.worldToLocal(pBackWorld).normalize();
      const uRight = new THREE.Vector3().crossVectors(uBack, uUp).normalize();
      if (uRight.dot(uRightRaw) < 0) uRight.negate();
      const uBackOrtho = new THREE.Vector3().crossVectors(uUp, uRight).normalize();
      if (uBackOrtho.dot(uBack) < 0) uBackOrtho.negate();

      // Phone orientation in back-right jeans pocket:
      // +Z_phone (OLED screen) = -uBackOrtho (screen faces inward against pocket; glossy orange back + cameras face outward!)
      // +Y_phone (phone length) = +uUp (upright, protruding slightly above pocket rim)
      // +X_phone (phone width)  = -uRight
      const negBack = uBackOrtho.clone().negate();
      const negRight = uRight.clone().negate();
      const mPkt = new THREE.Matrix4().makeBasis(negRight, uUp, negBack);
      mPkt.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.14, 0.14, -0.05, 'XYZ')));
      const ePkt = new THREE.Euler().setFromRotationMatrix(mPkt, 'XYZ');

      const pPos = new THREE.Vector3()
        .addScaledVector(uRight, 0.054)
        .addScaledVector(uUp, -0.012)
        .addScaledVector(uBackOrtho, 0.084);
      phonePocketPos = [pPos.x, pPos.y, pPos.z];
      phonePocketRot = [ePkt.x, ePkt.y, ePkt.z];
    }

    setAnchors({
      pelvis: pelvisBone,
      thighL: thighLBone,
      thighR: thighRBone,
      pelvisBindInv,
      thighLBindInv,
      thighRBindInv,
      handL: handLBone,
      handR: handRBone,
      lowerarmL: lowerarmLBone,
      lowerarmR: lowerarmRBone,
      spine2: spine2Bone,
      neck: neckBone,
      head: headBone,
      footL: footLBone,
      footR: footRBone,
      footLBindInv,
      footRBindInv,
      skeleton: mainSkeleton,
      bindMatrix: mainBindMatrix,
      phoneAnchorPos,
      phoneAnchorRot,
      phonePocketPos,
      phonePocketRot
    });
  }, [clonedScene, gltf, isHuong, isPreFittedOutfit, rigMapRef, faceMeshRef, faceMatRef, faceUniformsRef, exprTexturesRef, maxAnisotropy]);

  // Base avatar wears the lightweight default outfit, or patterned Sport Try-On jersey/shorts,
  // or Boutique Mirror Mode wardrobe!
  useEffect(() => {
    if (!clonedScene) return;
    const activeTop = isMirrorMode ? equippedOutfit.top : null;
    const activeBottom = isMirrorMode ? equippedOutfit.bottom : null;
    const activeShoes = isMirrorMode ? equippedOutfit.shoes : null;
    const sportTop = !activeTop ? getSportTryOnItem(sportTryOnEquipped.top) : null;
    const sportBottom = !activeBottom ? getSportTryOnItem(sportTryOnEquipped.bottom) : null;
    const sportShoes = !activeShoes && activeSportGear !== 'patin' ? getSportTryOnItem(sportTryOnEquipped.shoes) : null;
    const sportTopTex = sportTop ? getSportPatternTexture(sportTop) : null;
    const sportBottomTex = sportBottom ? getSportPatternTexture(sportBottom) : null;
    const shoesColor = activeShoes ? activeShoes.colorHex : PALETTE.defaultShoes;

    clonedScene.traverse((child) => {
      if (
        child.name === 'Mesh_Top_Default_Collar' ||
        child.name.startsWith('Mesh_Top_Default') ||
        child.name === 'Mesh_TopLogo' ||
        (isPreFittedOutfit &&
          (child.name === 'Mesh_Top' ||
            child.name === 'Mesh_Top_Oversize' ||
            child.name === 'Mesh_PoloCollar'))
      ) {
        child.visible = !activeTop;
      } else if (
        child.name === 'Mesh_Bottom' ||
        child.name.startsWith('Mesh_Bottom_Default') ||
        (isPreFittedOutfit &&
          (child.name === 'Mesh_LongPants' || child.name.startsWith('Mesh_Skirt')))
      ) {
        child.visible = !activeBottom;
      } else if (isDefaultFootwearMeshName(child.name)) {
        child.visible = !activeShoes && !sportShoes && activeSportGear !== 'patin';
      }

      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const mat = m as THREE.MeshStandardMaterial;
        if (!mat || !mat.color) continue;

        if (isHuong) {
          const origCol = (mat.userData.origColor as THREE.Color | undefined) ?? null;
          if (child.name === 'Layered side-part bob') {
        const hasSalonHairSwap = Boolean(resolveSalonHairGlbUrl(selectedCharacterId, salonPreviewHairStyle ?? salonAppliedHairStyle));
        child.visible = !hasSalonHairSwap;
      } else if (child.name === 'Mesh_Top_Default') {
            if (mat.name === 'Onyx cotton' || mat.name === 'Happiness') {
              const targetMap = sportTopTex ?? (mat.name === 'Onyx cotton' ? defaultTopTexRef.current : mat.map);
              if (mat.name === 'Onyx cotton' && targetMap && mat.map !== targetMap) {
                mat.map = targetMap;
                mat.emissiveMap = targetMap;
              }
              if (activeTop) {
                mat.color.set(activeTop.colorHex);
                mat.emissive.set(activeTop.colorHex);
                mat.emissiveIntensity = 0.16;
              } else {
                mat.color.set('#ffffff');
                mat.emissive.set('#ffffff');
                mat.emissiveIntensity = sportTopTex ? 0.22 : 0.14;
              }
              mat.needsUpdate = true;
            } else if (mat.name === 'Rib knit') {
              const ribCol = activeTop
                ? (activeTop.collarColorHex ?? activeTop.colorHex)
                : sportTop
                  ? sportTop.secondaryHex
                  : null;
              if (ribCol) {
                mat.color.set(ribCol);
              } else if (origCol) {
                mat.color.copy(origCol);
              }
              mat.needsUpdate = true;
            }
          } else if (child.name === 'Mesh_Bottom' && mat.name === 'Ivory denim') {
            const targetMap = sportBottomTex ?? defaultBottomTexRef.current;
            if (targetMap && mat.map !== targetMap) {
              mat.map = targetMap;
              mat.emissiveMap = targetMap;
            }
            if (activeBottom) {
              mat.color.set(activeBottom.colorHex);
              mat.emissive.set(activeBottom.colorHex);
              mat.emissiveIntensity = 0.16;
            } else {
              mat.color.set('#ffffff');
              mat.emissive.set('#ffffff');
              mat.emissiveIntensity = sportBottomTex ? 0.22 : 0.14;
            }
            mat.needsUpdate = true;
          } else if (child.name === 'Mesh_Hair_Huong') {
            const activeHairH = isMirrorMode ? equippedOutfit.hair : null;
            const activeSalonColH = salonPreviewHairColor ?? salonAppliedHairColor;
            if (activeSalonColH) {
              mat.color.set(activeSalonColH);
              mat.emissive.set(activeSalonColH);
              mat.emissiveIntensity = 0.20;
            } else if (activeHairH) {
              mat.color.set(activeHairH.colorHex);
              mat.emissive.set(activeHairH.colorHex);
              mat.emissiveIntensity = 0.18;
            } else if (origCol) {
              mat.color.copy(origCol);
              mat.emissive.set('#000000');
              mat.emissiveIntensity = 0;
            }
            mat.needsUpdate = true;
          }
          continue;
        }

        if (HAS_STUDIO_GLB && child.name === 'Mesh_Top_Default') {
          const targetMap = sportTopTex ?? defaultTopTexRef.current;
          if (targetMap && mat.map !== targetMap) {
            mat.map = targetMap;
            mat.emissiveMap = targetMap;
            mat.emissiveIntensity = sportTopTex ? 0.24 : 0.16;
            mat.needsUpdate = true;
          }
        } else if (HAS_STUDIO_GLB && child.name === 'Mesh_Top_Default_Collar') {
          const colHex = sportTop ? sportTop.secondaryHex : '#14151a';
          mat.color.set(colHex);
          mat.emissive.set(colHex);
          mat.needsUpdate = true;
        } else if (
          HAS_STUDIO_GLB &&
          (child.name === 'Mesh_Bottom' || child.name.startsWith('Mesh_Bottom_Default'))
        ) {
          const targetMap = sportBottomTex ?? defaultBottomTexRef.current;
          if (targetMap && mat.map !== targetMap) {
            mat.map = targetMap;
            mat.emissiveMap = targetMap;
            mat.emissiveIntensity = sportBottomTex ? 0.24 : 0.19;
            mat.needsUpdate = true;
          }
        }

        const activeHair = isMirrorMode ? equippedOutfit.hair : null;
        const activeSalonColor = salonPreviewHairColor ?? salonAppliedHairColor;
        if (mat.name === 'Mat_Hair_Studio' || mat.name === 'Mat_Hair') {
          if (activeSalonColor) {
            mat.color.set(activeSalonColor);
            mat.emissive.set(activeSalonColor);
            mat.emissiveIntensity = 0.24;
          } else if (activeHair) {
            mat.color.set(activeHair.colorHex);
            mat.emissive.set(activeHair.colorHex);
            mat.emissiveIntensity = 0.22;
          } else if (mat.name === 'Mat_Hair_Studio') {
            mat.color.set('#ffffff');
            mat.emissive.set('#ffffff');
            mat.emissiveIntensity = 0.22;
          }
          mat.needsUpdate = true;
        }
        if (mat.name.startsWith('Mat_Shoes_Studio_Sole')) {
          if (activeShoes) mat.color.set(shoesColor);
          else mat.color.set('#ffe0ec');
        } else if (mat.name.startsWith('Mat_Shoes_Studio')) {
          if (activeShoes) mat.color.set(shoesColor);
          else mat.color.set('#ffd8e6');
        } else if (mat.name.startsWith('Mat_ShoesRivet') || mat.name === 'Mat_Clog_Rivet') {
          mat.color.set(activeShoes ? shoesColor : '#ffc9dc');
        } else if (mat.name.startsWith('Mat_Shoes')) {
          mat.color.set(shoesColor);
        }
      }
    });
  }, [
    clonedScene,
    isHuong,
    isPreFittedOutfit,
    isMirrorMode,
    equippedOutfit,
    sportTryOnEquipped,
    activeSportGear,
    salonPreviewHairColor,
    salonAppliedHairColor
  ]);

  if (!clonedScene) return null;

  return (
    <group>
      <primitive object={clonedScene} />
      {/* Try-on 3D wardrobe GLB + garment textures ONLY load and mount when entering Mirror Mode! */}
      {isMirrorMode && (isHuong || HAS_STUDIO_GLB) && anchors.skeleton && anchors.bindMatrix && (
        <Suspense fallback={null}>
          <MirrorWardrobeOverlay
            isHuong={isHuong}
            mainSkeleton={anchors.skeleton}
            mainBindMatrix={anchors.bindMatrix}
            equippedOutfit={equippedOutfit}
            maxAnisotropy={maxAnisotropy}
          />
        </Suspense>
      )}
      {/* Sculpted 3D Try-On Shoes (Stiletto High Heels & Mary Jane Flats) replacing default Crocs in Mirror Mode! */}
      {isMirrorMode &&
        equippedOutfit.shoes &&
        anchors.footL &&
        anchors.footLBindInv &&
        createPortal(
          <TryOnShoeAttachment
            item={equippedOutfit.shoes}
            side="left"
            bindInvMatrix={anchors.footLBindInv}
          />,
          anchors.footL
        )}
      {isMirrorMode &&
        equippedOutfit.shoes &&
        anchors.footR &&
        anchors.footRBindInv &&
        createPortal(
          <TryOnShoeAttachment
            item={equippedOutfit.shoes}
            side="right"
            bindInvMatrix={anchors.footRBindInv}
          />,
          anchors.footR
        )}
      {/* 3D Inline Roller Skates ("Giáº§y trÆ°á»£t Patin" â€” Há»“ng / Xanh / Äá») when skating! */}
      {!isMirrorMode &&
        activeSportGear === 'patin' &&
        anchors.footL &&
        anchors.footLBindInv &&
        createPortal(
          <PatinSkateAttachment
            colorId={selectedPatinColor}
            side="left"
            bindInvMatrix={anchors.footLBindInv}
          />,
          anchors.footL
        )}
      {!isMirrorMode &&
        activeSportGear === 'patin' &&
        anchors.footR &&
        anchors.footRBindInv &&
        createPortal(
          <PatinSkateAttachment
            colorId={selectedPatinColor}
            side="right"
            bindInvMatrix={anchors.footRBindInv}
          />,
          anchors.footR
        )}
      {/* Patterned 3D Sport Try-On Models: Athletic Cap, Fingerless Gym Gloves, Running Sneakers & Pickleball Paddle */}
      {!isMirrorMode &&
        (() => {
          const sportCap = getSportTryOnItem(sportTryOnEquipped.hat);
          const sportGloves = getSportTryOnItem(sportTryOnEquipped.gloves);
          const sportShoes =
            activeSportGear !== 'patin' ? getSportTryOnItem(sportTryOnEquipped.shoes) : null;
          const sportPaddle =
            activeSportGear === 'none' &&
            !isInCar &&
            activeSportGymActivity !== 'bench_press' &&
            activeSportGymActivity !== 'cable_pull' &&
            activeSportGymActivity !== 'squat_rack'
              ? getSportTryOnItem(sportTryOnEquipped.pickleball)
              : null;
          return (
            <>
              {sportCap &&
                anchors.head &&
                createPortal(<SportTryOnCapAttachment item={sportCap} />, anchors.head)}
              {sportGloves &&
                anchors.handL &&
                createPortal(
                  <SportTryOnGloveAttachment item={sportGloves} side="left" />,
                  anchors.handL
                )}
              {sportGloves &&
                anchors.handR &&
                createPortal(
                  <SportTryOnGloveAttachment item={sportGloves} side="right" />,
                  anchors.handR
                )}
              {sportShoes &&
                anchors.footL &&
                anchors.footLBindInv &&
                createPortal(
                  <SportTryOnSneakerAttachment
                    item={sportShoes}
                    side="left"
                    bindInvMatrix={anchors.footLBindInv}
                  />,
                  anchors.footL
                )}
              {sportShoes &&
                anchors.footR &&
                anchors.footRBindInv &&
                createPortal(
                  <SportTryOnSneakerAttachment
                    item={sportShoes}
                    side="right"
                    bindInvMatrix={anchors.footRBindInv}
                  />,
                  anchors.footR
                )}
              {sportPaddle &&
                anchors.handR &&
                createPortal(<SportTryOnPickleballAttachment item={sportPaddle} />, anchors.handR)}
            </>
          );
        })()}
      {/* Independent non-overlapping Mirror Try-On slots: Hat + Eyewear + Handbag + Jewelry/Watch! */}
      {isMirrorMode &&
        equippedOutfit.hat &&
        anchors.head &&
        createPortal(
          <group position={[0, 0.08, 0]}>
            <AccessoryAttachment item={equippedOutfit.hat} />
          </group>,
          anchors.head
        )}
      {isMirrorMode &&
        equippedOutfit.glasses &&
        anchors.head &&
        createPortal(
          <group position={[0, 0.08, 0]}>
            <AccessoryAttachment item={equippedOutfit.glasses} />
          </group>,
          anchors.head
        )}
      {isMirrorMode &&
        equippedOutfit.bag &&
        (() => {
          const bagItem = equippedOutfit.bag;
          const bagMode = getTryOnBagCarryMode(bagItem) ?? 'elbow';
          if (bagMode === 'shoulder' && anchors.spine2) {
            return createPortal(
              <group>
                <AccessoryAttachment item={bagItem} />
              </group>,
              anchors.spine2
            );
          }
          if (bagMode === 'elbow' && anchors.lowerarmL) {
            return createPortal(
              <group>
                <AccessoryAttachment item={bagItem} />
              </group>,
              anchors.lowerarmL
            );
          }
          if (anchors.handL) {
            return createPortal(
              <group>
                <AccessoryAttachment item={bagItem} />
              </group>,
              anchors.handL
            );
          }
          return null;
        })()}
      {isMirrorMode &&
        equippedOutfit.accessory &&
        (() => {
          const accItem = equippedOutfit.accessory;
          const accId = accItem.id;
          const bagMode = getTryOnBagCarryMode(accItem);
          const isWatchItem = accId.includes('watch');
          const isHatItem = accId.includes('hat-');
          const isEyewearItem =
            accId.includes('sunglasses') || accId.includes('eyewear') || accId.includes('glasses');

          if (bagMode === 'shoulder' && anchors.spine2) {
            return createPortal(
              <group>
                <AccessoryAttachment item={accItem} />
              </group>,
              anchors.spine2
            );
          }
          if (bagMode === 'elbow' && anchors.lowerarmL) {
            return createPortal(
              <group>
                <AccessoryAttachment item={accItem} />
              </group>,
              anchors.lowerarmL
            );
          }
          if ((bagMode === 'hand' || isWatchItem) && anchors.handL) {
            return createPortal(
              <group>
                <AccessoryAttachment item={accItem} />
              </group>,
              anchors.handL
            );
          }
          if (!bagMode && !isWatchItem && !isEyewearItem && !isHatItem && anchors.neck) {
            return createPortal(
              <group position={[0, 0.0855, 0.005]} rotation={[-0.4824, 0, 0]}>
                <group position={[0, 0.08, 0]}>
                  <AccessoryAttachment item={accItem} />
                </group>
              </group>,
              anchors.neck
            );
          }
          if (!bagMode && !isWatchItem && anchors.head) {
            return createPortal(
              <group position={[0, 0.08, 0]}>
                <AccessoryAttachment item={accItem} />
              </group>,
              anchors.head
            );
          }
          return null;
        })()}
      {/* Live 3D Beauty Salon Hairstyle, Hair Dye, Shampoo Foam, Facial Makeup & Skincare Try-On! */}
      {anchors.head &&
        ((isMirrorMode && (equippedOutfit.hair || equippedOutfit.skincare)) ||
          Boolean(salonPreviewHairStyle || salonAppliedHairStyle) ||
          Boolean(salonAppliedMakeupColor) ||
          salonServicePhase === 'shampoo_active') &&
        createPortal(
          <group name="beauty-salon-head-tryon">
            {((isMirrorMode && equippedOutfit.hair) || salonPreviewHairStyle || salonAppliedHairStyle) && (() => {
              const style =
                salonPreviewHairStyle ??
                salonAppliedHairStyle ??
                equippedOutfit.hair?.hairStyle3D ??
                'long_wave';
              const hCol =
                salonPreviewHairColor ??
                salonAppliedHairColor ??
                equippedOutfit.hair?.colorHex ??
                '#2b1e17';
              return (
                <group position={[0, 0.095, -0.012]}>
                  {style === 'high_ponytail' && (
                    <group position={[0, 0.06, -0.105]}>
                      <mesh rotation={[0.35, 0, 0]}>
                        <torusGeometry args={[0.036, 0.011, 8, 16]} />
                        <meshStandardMaterial color="#d4af37" metalness={0.85} roughness={0.2} />
                      </mesh>
                      <mesh position={[0, -0.08, -0.065]} rotation={[-0.25, 0, 0]}>
                        <capsuleGeometry args={[0.052, 0.24, 8, 14]} />
                        <meshStandardMaterial color={hCol} roughness={0.44} />
                      </mesh>
                    </group>
                  )}
                  {style === 'korean_bun' && (
                    <group position={[0, -0.01, -0.115]}>
                      <mesh>
                        <sphereGeometry args={[0.068, 16, 14]} />
                        <meshStandardMaterial color={hCol} roughness={0.46} />
                      </mesh>
                      <mesh position={[0.045, 0.025, 0.01]} rotation={[0, 0, -0.5]}>
                        <cylinderGeometry args={[0.004, 0.004, 0.14, 8]} />
                        <meshStandardMaterial color="#e5c87b" metalness={0.85} roughness={0.2} />
                      </mesh>
                    </group>
                  )}
                  {(style === 'french_curls' || style === 'long_wave') && (
                    <group>
                      {([-0.098, 0.098] as const).map((sx, si) => (
                        <group key={si} position={[sx, -0.11, -0.015]}>
                          <mesh>
                            <sphereGeometry args={[style === 'french_curls' ? 0.052 : 0.042, 12, 10]} />
                            <meshStandardMaterial color={hCol} roughness={0.44} />
                          </mesh>
                          <mesh position={[sx * 0.08, -0.075, -0.01]}>
                            <sphereGeometry args={[style === 'french_curls' ? 0.056 : 0.044, 12, 10]} />
                            <meshStandardMaterial color={hCol} roughness={0.44} />
                          </mesh>
                          <mesh position={[0, -0.15, -0.018]}>
                            <sphereGeometry args={[style === 'french_curls' ? 0.052 : 0.04, 12, 10]} />
                            <meshStandardMaterial color={hCol} roughness={0.44} />
                          </mesh>
                        </group>
                      ))}
                    </group>
                  )}
                  {style === 'chic_bob' && (
                    <group>
                      {([-0.092, 0.092] as const).map((sx, si) => (
                        <mesh key={si} position={[sx, -0.055, 0.01]} rotation={[0, 0, sx > 0 ? 0.18 : -0.18]}>
                          <capsuleGeometry args={[0.036, 0.08, 8, 12]} />
                          <meshStandardMaterial color={hCol} roughness={0.42} />
                        </mesh>
                      ))}
                    </group>
                  )}
                </group>
              );
            })()}
            {/* Soft Fluffy White Shampoo Soap Foam Bubbles while being washed on Shampoo Bed! */}
            {salonServicePhase === 'shampoo_active' && (
              <group position={[0, 0.135, -0.01]}>
                {(
                  [
                    [0, 0.04, 0.01, 0.058],
                    [-0.068, 0.018, 0.012, 0.048],
                    [0.068, 0.018, 0.012, 0.048],
                    [-0.045, 0.045, -0.048, 0.052],
                    [0.045, 0.045, -0.048, 0.052],
                    [0, 0.025, -0.082, 0.054],
                    [-0.078, -0.015, -0.035, 0.042],
                    [0.078, -0.015, -0.035, 0.042]
                  ] as const
                ).map(([fx, fy, fz, fr], fi) => (
                  <mesh key={`foam-${fi}`} position={[fx, fy, fz]}>
                    <sphereGeometry args={[fr, 10, 8]} />
                    <meshStandardMaterial color="#f8fafc" roughness={0.28} transparent opacity={0.86} />
                  </mesh>
                ))}
              </group>
            )}
            {/* Subtle Salon Makeup Rosy Cheek Blush & Glossy Lip Tint */}
            {salonAppliedMakeupColor && (
              <group position={[0, 0.048, 0.098]}>
                <mesh position={[-0.038, 0.004, 0.004]}>
                  <sphereGeometry args={[0.016, 10, 8]} />
                  <meshStandardMaterial
                    color={salonAppliedMakeupColor}
                    roughness={0.55}
                    transparent
                    opacity={0.34}
                  />
                </mesh>
                <mesh position={[0.038, 0.004, 0.004]}>
                  <sphereGeometry args={[0.016, 10, 8]} />
                  <meshStandardMaterial
                    color={salonAppliedMakeupColor}
                    roughness={0.55}
                    transparent
                    opacity={0.34}
                  />
                </mesh>
                <mesh position={[0, -0.028, 0.014]} scale={[1.45, 0.52, 0.45]}>
                  <sphereGeometry args={[0.012, 10, 8]} />
                  <meshStandardMaterial
                    color={salonAppliedMakeupColor}
                    roughness={0.18}
                    metalness={0.1}
                    transparent
                    opacity={0.72}
                  />
                </mesh>
              </group>
            )}
            {/* Skincare Facial Mask (Sheet Mask / Matcha Clay Mask) */}
            {isMirrorMode &&
              equippedOutfit.skincare &&
              (equippedOutfit.skincare.skincareKind === 'sheet_mask' ||
                equippedOutfit.skincare.skincareKind === 'clay_mask') && (
                <group position={[0, 0.058, 0.092]}>
                  <mesh scale={[0.92, 1.06, 0.36]}>
                    <sphereGeometry args={[0.072, 16, 14]} />
                    <meshStandardMaterial
                      color={equippedOutfit.skincare.colorHex}
                      roughness={0.32}
                      transparent
                      opacity={0.86}
                    />
                  </mesh>
                </group>
              )}
          </group>,
          anchors.head
        )}
      {/* Dark Navy-Blue Salon Cutting Cape ("khÄƒn cáº¯t tÃ³c mÃ u lam tháº«m") draped cleanly over seated player during Haircut & Dyeing! */}
      {isSeatedSalon &&
        (salonServicePhase === 'haircut_active' ||
          salonServicePhase === 'haircut_done' ||
          salonServicePhase === 'dye_active' ||
          salonServicePhase === 'dye_done') && (
          <group name="salon-dark-navy-cape" position={[0, 0.96, 0.04]}>
            {/* Snug neck collar ring around base of neck */}
            <mesh position={[0, 0.34, -0.02]} rotation={[0.15, 0, 0]}>
              <torusGeometry args={[0.092, 0.022, 10, 22]} />
              <meshStandardMaterial color="#0d1f3c" roughness={0.48} />
            </mesh>
            {/* Contoured dark navy-blue silky cape draping over shoulders, chest & back */}
            <mesh position={[0, 0.05, 0.02]} castShadow>
              <cylinderGeometry args={[0.105, 0.36, 0.62, 22, 1, false]} />
              <meshStandardMaterial color="#10274c" roughness={0.42} metalness={0.08} side={THREE.DoubleSide} />
            </mesh>
            {/* Flowing lap apron skirt draping cleanly forward over seated thighs/knees */}
            <mesh position={[0, -0.22, 0.24]} rotation={[1.18, 0, 0]} castShadow>
              <cylinderGeometry args={[0.28, 0.38, 0.56, 20, 1, false, -Math.PI * 0.55, Math.PI * 1.1]} />
              <meshStandardMaterial color="#122d57" roughness={0.44} metalness={0.06} side={THREE.DoubleSide} />
            </mesh>
            {/* Subtle champagne-gold salon emblem trim along collar */}
            <mesh position={[0, 0.31, 0.075]} rotation={[0.35, 0, 0]}>
              <boxGeometry args={[0.075, 0.016, 0.012]} />
              <meshStandardMaterial color="#d4af37" metalness={0.85} roughness={0.22} />
            </mesh>
          </group>
        )}
      {/* Live 3D Manicure Gel Nail Polish Preview on Both Hands (Mirror Mode OR Applied Salon Manicure!) */}
      {((isMirrorMode && equippedOutfit.nails) || salonAppliedManicureColor) &&
        anchors.handL &&
        anchors.handR &&
        [anchors.handL, anchors.handR].map((handBone, hIdx) =>
          createPortal(
            <group key={`nails-hand-${hIdx}`} position={[0, 0.068, 0.008]}>
              {([-0.024, -0.011, 0.002, 0.015, 0.026] as const).map((nx, ni) => (
                <mesh
                  key={ni}
                  position={[nx, 0.012 + (ni === 2 ? 0.006 : ni === 0 ? -0.014 : 0), 0.009]}
                >
                  <boxGeometry args={[0.009, 0.015, 0.005]} />
                  <meshStandardMaterial
                    color={salonAppliedManicureColor ?? equippedOutfit.nails!.colorHex}
                    metalness={
                      equippedOutfit.nails?.nailStyle === 'cat_eye' ||
                      equippedOutfit.nails?.nailStyle === 'glitter'
                        ? 0.72
                        : 0.24
                    }
                    roughness={0.12}
                  />
                </mesh>
              ))}
            </group>,
            handBone
          )
        )}
      {/* Outside Mirror Mode, ANY Machine (Gym/Arcade/Massage/Salon), Car/Scooter, WinMart Cart/Basket/Checkout,
          character holds a glossy Cosmic Orange iPhone 17 Pro naturally across her right palm.
          Global App Rule: Whenever playing/using ANY machine, the phone is tucked into the back jeans pocket! */}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isSeatedSalon &&
        !isSeatedArcade &&
        !isInCar &&
        activeSportGear !== 'kick_scooter' &&
        activeSportGymActivity === 'none' &&
        activeShopCarrier === 'none' &&
        winMartCheckoutPhase === 'idle' &&
        (!isSeatedCafe || isCafePhoneBrowsing) &&
        (!isSeatedBakery || isBakeryPhoneBrowsing) &&
        (!isSeatedBbq || (isBbqPhoneBrowsing && activeBbqProp === null)) &&
        !restroomHandWashActive &&
        !restroomKickActive &&
        !(
          liveVillaState.activeApartmentCode !== null &&
          (liveVillaState.heldItem !== null || liveVillaState.reachTimer > 0)
        ) &&
        anchors.handR &&
        createPortal(
          <group
            name="iphone17Anchor"
            position={anchors.phoneAnchorPos}
            rotation={anchors.phoneAnchorRot}
          >
            <IPhone17Prop screenLitRef={screenLitRef} />
          </group>,
          anchors.handR
        )}
      {/* Global App Rule: Whenever playing/using ANY machine (Gym, Game Center Arcade, Massage Chair, Salon),
          the Cosmic Orange iPhone 17 Pro is tucked into Kjjm's back-right jeans pocket! */}
      {!isMirrorMode &&
        (activeSportGymActivity !== 'none' || isSeatedArcade || isSeatedMassage || isSeatedSalon) &&
        anchors.pelvis &&
        createPortal(
          <group
            name="iphone17BackPocketAnchor"
            position={anchors.phonePocketPos}
            rotation={anchors.phonePocketRot}
          >
            <IPhone17Prop screenLitRef={pocketScreenLitRef} />
          </group>,
          anchors.pelvis
        )}
      {/* 3D Bank Card in right hand when handing card to WinMart cashier */}
      {!isMirrorMode &&
        !isInCar &&
        winMartCheckoutPhase === 'paying_card' &&
        anchors.handR &&
        createPortal(<BankCardHandProp />, anchors.handR)}
      {/* 3D Crinkled White Plastic WinMart Grocery Bag carried in NON-phone left hand */}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isSeatedCafe &&
        !isSeatedBakery &&
        !isSeatedFountain &&
        !isSeatedBbq &&
        !isInCar &&
        !hasDroppedCarriedBags &&
        activeShopWinMartBag &&
        anchors.handL &&
        createPortal(
          <group position={[-0.01, 0.435, 0.015]} rotation={[0.16, 0, Math.PI]}>
            <WinMartWhiteGroceryBag3D fillCount={3} scale={0.94} />
          </group>,
          anchors.handL
        )}
      {/* BBQ Dining Utensils: Ceramic Rice Bowl held palm-up in LEFT hand when eating; Chopsticks/Tongs/Drink Glass in RIGHT hand!
          When bowl & utensils are placed back down on the table (activeBbqProp === null), she picks up her orange iPhone 17! */}
      {!isMirrorMode &&
        isSeatedBbq &&
        activeBbqProp === 'eat' &&
        anchors.handL &&
        createPortal(<BbqHandheldBowlProp />, anchors.handL)}
      {!isMirrorMode &&
        isSeatedBbq &&
        activeBbqProp &&
        anchors.handR &&
        createPortal(<BbqHandheldDiningProp action={activeBbqProp} />, anchors.handR)}
      {/* Highlands Coffee carried drink cup in NON-phone left hand (also lifted to left hand when sipping from table!) */}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isInCar &&
        activeShopCarrier === 'none' &&
        !activeShopWinMartBag &&
        anchors.handL &&
        (carriedCafeOrder !== null ||
          (isSeatedCafe &&
            isSippingFromTable &&
            tablePlacedCafeOrder?.seatId === seatedCafeSeatId)) &&
        createPortal(
          <CafeCarriedDrinkProp
            drinkColor={
              carriedCafeOrder?.drinkColor ??
              tablePlacedCafeOrder?.drinkColor ??
              '#6b3e26'
            }
            layerColor={
              carriedCafeOrder?.drinkLayerColor ??
              tablePlacedCafeOrder?.drinkLayerColor
            }
            hasCream={
              carriedCafeOrder?.drinkHasCream ??
              tablePlacedCafeOrder?.drinkHasCream ??
              false
            }
            isSipping={isSippingFromTable}
          />,
          anchors.handL
        )}
      {/* Optional Highlands pastry/BÃ¡nh MÃ¬ Que snack tucked neatly beside drink in left hand */}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isInCar &&
        activeShopCarrier === 'none' &&
        !activeShopWinMartBag &&
        carriedCafeOrder?.hasSnack &&
        anchors.handL &&
        createPortal(
          <group position={[-0.055, -0.02, 0.025]} scale={0.78}>
            <CafeCarriedSnackProp
              snackColor={carriedCafeOrder.snackColor ?? '#d9a441'}
              snackKind={carriedCafeOrder.snackKind}
            />
          </group>,
          anchors.handL
        )}
      {/* Shop Kem & BÃ¡nh má»³ carried Gelato / Bread / Cake / Drink in NON-phone left hand (also lifted when eating from table!) */}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isInCar &&
        activeShopCarrier === 'none' &&
        !activeShopWinMartBag &&
        carriedCafeOrder === null &&
        anchors.handL &&
        (carriedBakeryOrder !== null ||
          (isSeatedBakery &&
            isEatingBakeryFromTable &&
            tablePlacedBakeryOrder?.seatId === seatedBakerySeatId)) &&
        createPortal(
          <BakeryCarriedOrderProp
            category={
              carriedBakeryOrder?.category ??
              tablePlacedBakeryOrder?.category ??
              'gelato'
            }
            primaryColor={
              carriedBakeryOrder?.primaryColor ??
              tablePlacedBakeryOrder?.primaryColor ??
              '#f472b6'
            }
            secondaryColor={
              carriedBakeryOrder?.secondaryColor ??
              tablePlacedBakeryOrder?.secondaryColor ??
              '#fde68a'
            }
            accentColor={
              carriedBakeryOrder?.accentColor ??
              tablePlacedBakeryOrder?.accentColor ??
              '#e11d48'
            }
            isDrink={
              carriedBakeryOrder?.isDrink ??
              tablePlacedBakeryOrder?.isDrink ??
              false
            }
            isEating={isEatingBakeryFromTable}
          />,
          anchors.handL
        )}
      {/* WinMart Pushed Shopping Cart or Pulled Wheeled Basket attached to player (ONLY inside shops!) */}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isSeatedCafe &&
        !isSeatedBakery &&
        !isSeatedFountain &&
        !isInCar &&
        activeShopCarrier === 'cart' && <WinMartPushedCartProp />}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isSeatedCafe &&
        !isSeatedBakery &&
        !isSeatedFountain &&
        !isInCar &&
        activeShopCarrier === 'basket' && (
          <WinMartPulledBasketProp parkedAtCheckout={winMartCheckoutPhase !== 'idle'} />
        )}
      {/* Retail Shopping Bags carried in NON-phone left hand (mutually exclusive with WinMart bag, Cafe & Bakery orders!) */}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isSeatedCafe &&
        !isSeatedBakery &&
        !isSeatedFountain &&
        !isInCar &&
        !hasDroppedCarriedBags &&
        !activeShopWinMartBag &&
        carriedCafeOrder === null &&
        carriedBakeryOrder === null &&
        carriedRetailShopId !== null &&
        activeShopCarrier !== 'cart' &&
        (anchors.handL ? (
          createPortal(
            <group name="leftHandBagAnchor" position={[0.008, 0.122, 0.012]} rotation={[0.24, 0, Math.PI]}>
              <AeonShoppingBag
                uniqloBagCount={uniqloBagCount}
                canifaBagCount={canifaBagCount}
                otherBagCount={otherBagCount}
                swayRef={bagSwayRef}
              />
            </group>,
            anchors.handL
          )
        ) : (
          <group name="leftHandBagAnchor" position={[0.24, 0.72, 0.04]}>
            <AeonShoppingBag
              uniqloBagCount={uniqloBagCount}
              canifaBagCount={canifaBagCount}
              otherBagCount={otherBagCount}
              swayRef={bagSwayRef}
            />
          </group>
        ))}
      {!isMirrorMode && !isInCar && <PlayerOverheadNameBillboard isHuong={isHuong} />}
    </group>
  );
}

function PlayerOverheadNameBillboard({ isHuong }: { isHuong: boolean }) {
  const customName = useGameStore((s) => s.activeCharacterProfile?.name);
  const selectedCharacterId = useGameStore((s) => s.selectedCharacterId);
  const displayLabel =
    customName ||
    (isHuong ? 'Hương' : 'Kjjm');
  return (
    <Billboard position={[0, 1.73, 0]}>
      <Text
        fontSize={0.115}
        fontWeight={700}
        color="#ffffff"
        outlineWidth={0}
        anchorX="center"
        anchorY="middle"
      >
        {displayLabel}
      </Text>
    </Billboard>
  );
}

export function PlayerCharacter() {
  const rootRef = useRef<THREE.Group>(null);
  const rigMapRef = useRef<Record<string, BoneRestEntry>>({});
  const bagSwayRef = useRef<THREE.Group>(null);
  const screenLitRef = useRef<number>(0);
  const selectedCharacterId = useGameStore((s) => s.selectedCharacterId);
  const activeSportGear = useGameStore((s) => s.activeSportGear);
  const selectedKickScooterColor = useGameStore((s) => s.selectedKickScooterColor);
  const activeCharacterProfile = useGameStore((s) => s.activeCharacterProfile);
  const activeBodyScale = useMemo<[number, number, number]>(() => {
    if (!activeCharacterProfile) return [1, 1, 1];
    const baseH = activeCharacterProfile.baseModelId === 'huong' ? 165 : 163;
    const baseW = activeCharacterProfile.baseModelId === 'huong' ? 49 : 48;
    const sy = THREE.MathUtils.clamp(activeCharacterProfile.heightCm / baseH, 0.89, 1.14);
    const bmi = THREE.MathUtils.clamp(Math.sqrt(activeCharacterProfile.weightKg / baseW), 0.88, 1.18);
    return [sy * bmi, sy, sy * bmi];
  }, [activeCharacterProfile]);

  // Real-time 3D facial morph target controller, natural 3D eyelid blinking & living 3D eye-gaze state
  const faceMeshRef = useRef<THREE.Mesh | null>(null);
  const faceMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const exprTexturesRef = useRef<Record<FacialExpression, THREE.Texture> | null>(null);
  const faceUniformsRef = useRef<FaceBlendShaderUniforms>({
    uTexNext: { value: null },
    uTexCurrent: { value: null },
    uTexNeutral: { value: null },
    uMix: { value: 0 },
    uBlinkL: { value: 0 },
    uBlinkR: { value: 0 },
    uMouthOpen: { value: 0 },
    uSmile: { value: 0 },
    uGaze: { value: new THREE.Vector2(0, 0) }
  });
  const smoothMirrorYawOffsetRef = useRef(0);
  const mirrorYawInitializedRef = useRef(false);
  const prevMirrorModeRef = useRef(false);
  const wasSeatedChairRef = useRef<string | null>(null);
  const wasSeatedCafeRef = useRef<string | null>(null);
  const wasSeatedBakeryRef = useRef<string | null>(null);
  const wasRidingScooterRef = useRef(false);
  const wasSeatedFountainRef = useRef<string | null>(null);
  const wasSeatedBbqRef = useRef<string | null>(null);
  const wasSeatedSalonRef = useRef<string | null>(null);
  const prevArcadeSeatRef = useRef<ReturnType<typeof getArcadeMachineSeatById>>(null);
  const wasInsideWinMartRef = useRef(false);
  const prevInsideShopZoneRef = useRef<string | null>(null);
  const winMartAlarmUntilRef = useRef(0);
  const floorBaseYRef = useRef(0);
  const carAnimRef = useRef({
    lastState: 'outside' as ReturnType<typeof useGameStore.getState>['carBoardingState'],
    phaseStart: 0,
    closeSfxPlayed: false,
    startX: 0,
    startY: 0,
    startZ: 0
  });

  const exprStateRef = useRef<{
    current: FacialExpression;
    next: FacialExpression;
    mix: number;
    swappedAtPeak: boolean;
    transitioning: boolean;
    nextBlinkAt: number;
    blinkProgress: number; // -1 when not blinking, 0..1 during 165ms 3D eyelid blink
    pendingDoubleBlink: boolean;
    gazeX: number;
    gazeY: number;
    gazeTargetX: number;
    gazeTargetY: number;
    nextSaccadeAt: number;
  }>({
    current: 'neutral',
    next: 'neutral',
    mix: 0,
    swappedAtPeak: false,
    transitioning: false,
    nextBlinkAt: 1.8,
    blinkProgress: -1,
    pendingDoubleBlink: false,
    gazeX: 0,
    gazeY: 0,
    gazeTargetX: 0,
    gazeTargetY: 0,
    nextSaccadeAt: 1.4
  });

  // Natural feminine gait & randomized idle/browsing gesture state
  const animStateRef = useRef<{
    walkPhase: number;
    lastStepIndex: number;
    walkWeight: number;
    gesture: IdleGestureKind;
    nextGestureAt: number;
    gesturePhase: number;
    mirrorVarA: number;
    mirrorVarB: number;
  }>({
    walkPhase: 0,
    lastStepIndex: 0,
    walkWeight: 0,
    gesture: 'contrapposto_l',
    nextGestureAt: 3.5,
    gesturePhase: 0,
    mirrorVarA: 0,
    mirrorVarB: 0
  });

  const purchasedCount = useGameStore((s) => s.purchasedItems.length);
  const keysRef = useRef<Record<string, boolean>>({});
  const lastSyncRef = useRef(0);

  // Unified 2-phase Stand-Up & Multi-Waypoint Obstacle-Free BFS Walk-Out controller for ALL seats & benches
  const standUpAnimRef = useRef<{
    active: boolean;
    startedAt: number;
    standDur: number;
    stepDur: number;
    seatX: number;
    seatY: number;
    seatZ: number;
    seatPitch: number;
    seatYaw: number;
    standX: number;
    standZ: number;
    exitX: number;
    exitZ: number;
    exitYaw: number;
    waypoints: Array<[number, number]>;
    wpIndex: number;
    excludePrefix?: string;
  }>({
    active: false,
    startedAt: 0,
    standDur: 0.42,
    stepDur: 0.65,
    seatX: 0,
    seatY: 0,
    seatZ: 0,
    seatPitch: 0,
    seatYaw: 0,
    standX: 0,
    standZ: 0,
    exitX: 0,
    exitZ: 0,
    exitYaw: 0,
    waypoints: [],
    wpIndex: 0,
    excludePrefix: undefined
  });
  const wasSportGymRef = useRef<string>('none');

  // Auto-walk to WinMart cart/basket bay & pull-out animation state + obstacle bypass memory
  const winMartFetchRef = useRef<{
    pullTimer: number;
    pulling: boolean;
  }>({
    pullTimer: 0,
    pulling: false
  });
  const autoWalkBypassRef = useRef<{
    side: 1 | -1;
    stuckTime: number;
  }>({
    side: 1,
    stuckTime: 0
  });
  const sportGearAudioActiveRef = useRef(false);

  useEffect(() => {
    if (activeSportGear !== 'patin' && activeSportGear !== 'kick_scooter') {
      if (sportGearAudioActiveRef.current) {
        soundManager.stopSportGearSound();
        sportGearAudioActiveRef.current = false;
      }
    }
    return () => {
      if (sportGearAudioActiveRef.current) {
        soundManager.stopSportGearSound();
        sportGearAudioActiveRef.current = false;
      }
    };
  }, [activeSportGear]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const root = rootRef.current;
    if (!root) return;

    const store = useGameStore.getState();
    const isHuongChar = store.selectedCharacterId === 'huong';
    const anim = animStateRef.current;
    let moving = false;

    // =========================================================================
    // 1. LOCOMOTION & COLLISION / CAR BOARDING / MIRROR STAND / MASSAGE SEATING
    // =========================================================================
    const carState = store.carBoardingState;
    const isCarActive = carState !== 'outside';
    const isRidingScooter = !isCarActive && store.isRidingScooter;
    const seatedChair = getMassageChairById(store.seatedMassageChairId);
    const isSeatedMassage = !isCarActive && !isRidingScooter && Boolean(seatedChair);
    const seatedCafeSeat = getCafeSeatById(store.seatedCafeSeatId);
    const isSeatedCafe =
      !isCarActive && !isRidingScooter && !isSeatedMassage && Boolean(seatedCafeSeat);
    const seatedBakerySeat = getBakerySeatById(store.seatedBakerySeatId);
    const isSeatedBakery =
      !isCarActive && !isRidingScooter && !isSeatedMassage && !isSeatedCafe && Boolean(seatedBakerySeat);
    const seatedFountainSeat = getFountainSeatById(store.seatedFountainSeatId);
    const isSeatedFountain =
      !isCarActive &&
      !isRidingScooter &&
      !isSeatedMassage &&
      !isSeatedCafe &&
      !isSeatedBakery &&
      Boolean(seatedFountainSeat);
    const seatedBbqSeat = getBbqSeatById(store.seatedBbqSeatId);
    const isSeatedBbq =
      !isCarActive &&
      !isRidingScooter &&
      !isSeatedMassage &&
      !isSeatedCafe &&
      !isSeatedBakery &&
      !isSeatedFountain &&
      Boolean(seatedBbqSeat);
    const seatedSalonStation = getSalonStationById(store.seatedSalonStationId);
    const isSeatedSalonNow =
      !isCarActive &&
      !isRidingScooter &&
      !isSeatedMassage &&
      !isSeatedCafe &&
      !isSeatedBakery &&
      !isSeatedFountain &&
      !isSeatedBbq &&
      Boolean(seatedSalonStation);
    const seatedArcadeSeat = getArcadeMachineSeatById(
      store.seatedArcadeSeatId ?? store.seatedFishSeatId
    );
    const isFullArcadeOverlayActive = Boolean(
      store.isFishShooterOpen || store.activeGunCabinetId || store.activeClawZoneId || store.isBilliardsOpen
    );
    root.visible = !isFullArcadeOverlayActive;

    if (seatedArcadeSeat) {
      prevArcadeSeatRef.current = seatedArcadeSeat;
      const seatSnap = Math.min(1, dt * 13);
      const backShift = seatedArcadeSeat.machineKind === 'fish' ? -0.035 : -0.02;
      const targetSeatX = seatedArcadeSeat.seatX + Math.sin(seatedArcadeSeat.facingRotY) * backShift;
      const targetSeatZ = seatedArcadeSeat.seatZ + Math.cos(seatedArcadeSeat.facingRotY) * backShift;
      const targetRootY = seatedArcadeSeat.seatY - (isHuongChar ? 0.694 : 0.79);
      root.position.x = THREE.MathUtils.lerp(root.position.x, targetSeatX, seatSnap);
      root.position.z = THREE.MathUtils.lerp(root.position.z, targetSeatZ, seatSnap);
      root.position.y = THREE.MathUtils.lerp(root.position.y, targetRootY, seatSnap);
      root.rotation.order = 'YXZ';
      root.rotation.y = seatedArcadeSeat.facingRotY;
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
      livePlayerTransform.x = root.position.x;
      livePlayerTransform.y = floorBaseYRef.current;
      livePlayerTransform.z = root.position.z;
      livePlayerTransform.rotY = root.rotation.y;
    } else if (prevArcadeSeatRef.current) {
      const exitedSeat = prevArcadeSeatRef.current;
      prevArcadeSeatRef.current = null;
      root.position.set(exitedSeat.exitX, 0, exitedSeat.exitZ);
      floorBaseYRef.current = 0;
      livePlayerTransform.x = exitedSeat.exitX;
      livePlayerTransform.y = 0;
      livePlayerTransform.z = exitedSeat.exitZ;
    }
    // Consume clean Floor 2 Phoenix dismount position right beside wherever the Phoenix landed
    if (liveFloor2State.activeMount === 'none' && liveFloor2State.pendingDismountPos) {
      const dp = liveFloor2State.pendingDismountPos;
      liveFloor2State.pendingDismountPos = null;
      root.position.set(dp.x, dp.y, dp.z);
      root.rotation.set(0, root.rotation.y, 0, 'YXZ');
      floorBaseYRef.current = dp.y;
      livePlayerTransform.x = dp.x;
      livePlayerTransform.y = dp.y;
      livePlayerTransform.z = dp.z;
    }

    // Floor 2 Phoenix / Helicopter Climb-On Mounting + Seated Ride Lock!
    if (liveFloor2State.activeMount !== 'none') {
      const isPhx = liveFloor2State.activeMount === 'phoenix';
      const m = isPhx ? liveFloor2State.phoenix : liveFloor2State.helicopter;
      // 100% locked vertical hover/bobbing synchronization with Phoenix / Helicopter!
      const bobY = isPhx
        ? computePhoenixBobY(t, liveFloor2State.activeMount, liveFloor2State.mountPhase, m.y)
        : liveFloor2State.mountPhase === 'flying'
          ? Math.sin(t * 5.0) * 0.06
          : 0;
      // Seated comfortably back on the Phoenix's saddle behind its neck (face clear of neck!),
      // or inside Helicopter cockpit!
      const seatLoc = liveFloor2State.heliSeatLocal;
      const cosR = Math.cos(m.rotY);
      const sinR = Math.sin(m.rotY);
      // Seated pelvis sits ~0.46m above character root when thighs are bent -1.36 rad, so place root at seatY - 0.44!
      const riderOffsetY = isPhx ? 1.06 : seatLoc.y - 0.44;
      const localX = isPhx ? 0 : seatLoc.x;
      const localZ = isPhx ? -0.28 : seatLoc.z;
      const targetX = m.x + localX * cosR + localZ * sinR;
      const targetY = m.y + bobY + riderOffsetY;
      const targetZ = m.z - localX * sinR + localZ * cosR;

      if (liveFloor2State.mountPhase === 'mounting') {
        // Smooth climbing arc up onto Phoenix saddle or into Helicopter cockpit!
        const u = THREE.MathUtils.clamp(liveFloor2State.mountProgress, 0, 1);
        const ease = u * u * (3 - 2 * u);
        const arcH = Math.sin(u * Math.PI) * 0.42;
        const cx = THREE.MathUtils.lerp(liveFloor2State.mountStartX, targetX, ease);
        const cy = THREE.MathUtils.lerp(liveFloor2State.mountStartY, targetY, ease) + arcH;
        const cz = THREE.MathUtils.lerp(liveFloor2State.mountStartZ, targetZ, ease);
        root.position.set(cx, cy, cz);
        root.rotation.set(0, m.rotY, 0, 'YXZ');
      } else {
        root.position.set(targetX, targetY, targetZ);
        root.rotation.set(m.pitch * 0.6, m.rotY, m.roll * 0.6, 'YXZ');
      }
      floorBaseYRef.current = m.y;
      livePlayerTransform.x = root.position.x;
      livePlayerTransform.y = root.position.y;
      livePlayerTransform.z = root.position.z;
      livePlayerTransform.rotY = m.rotY;
    }

    liveCombatBus.vehicleLocked =
      isCarActive ||
      isRidingScooter ||
      store.activeSportGear !== 'none' ||
      liveFloor2State.activeMount !== 'none';

    // Track car boarding/exit state transitions for crisp door SFX & phase timing
    const ca = carAnimRef.current;
    if (carState !== ca.lastState) {
      ca.lastState = carState;
      ca.phaseStart = t;
      ca.closeSfxPlayed = false;
      ca.startX = root.position.x;
      ca.startY = root.position.y;
      ca.startZ = root.position.z;
      liveCarState.boardingState = carState;
      if (carState === 'opening_door' || carState === 'exiting') {
        soundManager.playCarDoorOpen();
      }
    }

    // Helper: initiate smooth 2-phase stand-up + Smart Multi-Waypoint BFS Obstacle-Free Walk-Out
    // ("Äá»©ng tháº³ng dáº­y -> Tá»± tÃ¬m Ä‘Æ°á»ng Ä‘i vÃ²ng ra khá»i khe bÃ n/gháº¿, KHÃ”NG BAO GIá»œ Ä‘i xuyÃªn qua Ä‘á»“ váº­t!")
    const beginSmoothSeatStandUp = (
      seatYaw: number,
      preferredExitX: number,
      preferredExitZ: number,
      standForwardOffset: number,
      excludePrefix?: string
    ) => {
      const startX = root.position.x;
      const startY = root.position.y;
      const startZ = root.position.z;
      const startPitch = root.rotation.x;

      // Phase-1 stand-straight-up anchor right inside the seat gap (never leaning into a front table!)
      const rawStandX = startX + Math.sin(seatYaw) * standForwardOffset;
      const rawStandZ = startZ + Math.cos(seatYaw) * standForwardOffset;
      const [standX, standZ] = resolvePlayerCollision(rawStandX, rawStandZ, 0.26, excludePrefix);

      // Fast local 2D Grid BFS (0.16m cells, 29x29 = ~4.6m window) to escape tight table/chair/booth crevices
      const CELL = 0.16;
      const HALF = 14;
      const DIM = HALF * 2 + 1;
      const toIdx = (gx: number, gz: number) => (gz + HALF) * DIM + (gx + HALF);
      const cellToWorld = (gx: number, gz: number): [number, number] => [
        standX + gx * CELL,
        standZ + gz * CELL
      ];

      const isCellPassable = (gx: number, gz: number): boolean => {
        const [wx, wz] = cellToWorld(gx, gz);
        const distFromStart = Math.hypot(wx - standX, wz - standZ);
        // Within immediate seat footprint (<=0.44m), ignore ONLY the seat's own chair box while strictly blocking tables/walls/other chairs!
        const useExclude = distFromStart <= 0.44 ? excludePrefix : undefined;
        const rad = distFromStart <= 0.44 ? 0.27 : 0.34;
        const [rx, rz] = resolvePlayerCollision(wx, wz, rad, useExclude);
        return Math.hypot(rx - wx, rz - wz) <= 0.045;
      };

      const isOpenWalkwayCell = (gx: number, gz: number): boolean => {
        const [wx, wz] = cellToWorld(gx, gz);
        if (Math.hypot(wx - standX, wz - standZ) < 0.88) return false;
        const [rx, rz] = resolvePlayerCollision(wx, wz, 0.36);
        if (Math.hypot(rx - wx, rz - wz) > 0.03) return false;
        // Confirm clear open floor around destination (not wedged in another tight gap)
        for (const [ox, oz] of [
          [0.24, 0],
          [-0.24, 0],
          [0, 0.24],
          [0, -0.24]
        ] as const) {
          const [cx, cz] = resolvePlayerCollision(wx + ox, wz + oz, 0.28);
          if (Math.hypot(cx - (wx + ox), cz - (wz + oz)) > 0.08) return false;
        }
        return true;
      };

      const visited = new Uint8Array(DIM * DIM);
      const parent = new Int32Array(DIM * DIM).fill(-1);
      const queueX = new Int16Array(DIM * DIM);
      const queueZ = new Int16Array(DIM * DIM);
      let head = 0;
      let tail = 0;

      const startIdx = toIdx(0, 0);
      visited[startIdx] = 1;
      queueX[tail] = 0;
      queueZ[tail] = 0;
      tail++;

      let bestGoalIdx = -1;
      let bestGoalScore = Infinity;
      const dirs: Array<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1]
      ];

      while (head < tail) {
        const cx = queueX[head];
        const cz = queueZ[head];
        const cIdx = toIdx(cx, cz);
        head++;

        if (cIdx !== startIdx && isOpenWalkwayCell(cx, cz)) {
          const [wx, wz] = cellToWorld(cx, cz);
          const distPref = Math.hypot(wx - preferredExitX, wz - preferredExitZ);
          const distSelf = Math.hypot(wx - standX, wz - standZ);
          const score = distPref * 0.72 + distSelf * 0.45;
          if (score < bestGoalScore) {
            bestGoalScore = score;
            bestGoalIdx = cIdx;
          }
          // Stop searching once we have a super clean aisle exit nearby
          if (distPref < 0.42 || (bestGoalIdx >= 0 && head > 160)) {
            break;
          }
        }

        for (const [dx, dz] of dirs) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < -HALF || nx > HALF || nz < -HALF || nz > HALF) continue;
          const nIdx = toIdx(nx, nz);
          if (visited[nIdx]) continue;
          // Prevent diagonal corner-cutting through table/chair corners!
          if (dx !== 0 && dz !== 0) {
            if (!isCellPassable(cx + dx, cz) || !isCellPassable(cx, cz + dz)) continue;
          }
          if (!isCellPassable(nx, nz)) continue;
          visited[nIdx] = 1;
          parent[nIdx] = cIdx;
          queueX[tail] = nx;
          queueZ[tail] = nz;
          tail++;
        }
      }

      // Reconstruct grid path and simplify strictly via collision-verified line-of-sight!
      const rawWaypoints: Array<[number, number]> = [];
      if (bestGoalIdx >= 0) {
        let cur = bestGoalIdx;
        const rev: Array<[number, number]> = [];
        while (cur >= 0 && cur !== startIdx) {
          const gz = Math.floor(cur / DIM) - HALF;
          const gx = (cur % DIM) - HALF;
          rev.push(cellToWorld(gx, gz));
          cur = parent[cur];
        }
        rev.reverse();
        rawWaypoints.push(...rev);
      }

      const segmentClear = (ax: number, az: number, bx: number, bz: number): boolean => {
        const segLen = Math.hypot(bx - ax, bz - az);
        const samples = Math.max(2, Math.ceil(segLen / 0.14));
        for (let i = 1; i <= samples; i++) {
          const f = i / samples;
          const sx = THREE.MathUtils.lerp(ax, bx, f);
          const sz = THREE.MathUtils.lerp(az, bz, f);
          const d0 = Math.hypot(sx - standX, sz - standZ);
          const useEx = d0 <= 0.44 ? excludePrefix : undefined;
          const rad = d0 <= 0.44 ? 0.27 : 0.34;
          const [rx, rz] = resolvePlayerCollision(sx, sz, rad, useEx);
          if (Math.hypot(rx - sx, rz - sz) > 0.05) return false;
        }
        return true;
      };

      const waypoints: Array<[number, number]> = [];
      if (rawWaypoints.length > 0) {
        let anchorX = standX;
        let anchorZ = standZ;
        let cursor = 0;
        while (cursor < rawWaypoints.length) {
          let furthest = cursor;
          for (let probe = rawWaypoints.length - 1; probe > cursor; probe--) {
            if (segmentClear(anchorX, anchorZ, rawWaypoints[probe][0], rawWaypoints[probe][1])) {
              furthest = probe;
              break;
            }
          }
          waypoints.push(rawWaypoints[furthest]);
          anchorX = rawWaypoints[furthest][0];
          anchorZ = rawWaypoints[furthest][1];
          cursor = furthest + 1;
        }
      } else {
        const [safeX, safeZ] = resolvePlayerCollision(preferredExitX, preferredExitZ, 0.34, excludePrefix);
        waypoints.push([safeX, safeZ]);
      }

      const finalWp = waypoints[waypoints.length - 1];
      const firstWp = waypoints[0];
      const stepDx = firstWp[0] - standX;
      const stepDz = firstWp[1] - standZ;
      const exitYaw = Math.hypot(stepDx, stepDz) > 0.06 ? Math.atan2(stepDx, stepDz) : seatYaw;

      const su = standUpAnimRef.current;
      su.active = true;
      su.startedAt = t;
      su.standDur = 0.42;
      su.stepDur = 0.72;
      su.seatX = startX;
      su.seatY = startY;
      su.seatZ = startZ;
      su.seatPitch = startPitch;
      su.seatYaw = seatYaw;
      su.standX = standX;
      su.standZ = standZ;
      su.exitX = finalWp[0];
      su.exitZ = finalWp[1];
      su.exitYaw = exitYaw;
      su.waypoints = waypoints;
      su.wpIndex = 0;
      su.excludePrefix = excludePrefix;
    };

    // Cleanly step completely OUTSIDE Sport Gym equipment (Weight Bench, Squat Rack, Spin Bike, Treadmill)
    // so Kjjm stands on clear open floor and NEVER clips inside the bench/seat!
    if (store.activeSportGymActivity === 'none' && wasSportGymRef.current !== 'none') {
      const prevGym = wasSportGymRef.current;
      standUpAnimRef.current.active = false;
      let rawOutX = root.position.x;
      let rawOutZ = root.position.z;
      let outYaw = root.rotation.y;
      if (prevGym === 'treadmill') {
        rawOutX = SPORT_TREADMILL_STATION.x - Math.sin(SPORT_TREADMILL_STATION.rotY) * 1.75;
        rawOutZ = SPORT_TREADMILL_STATION.z - Math.cos(SPORT_TREADMILL_STATION.rotY) * 1.75;
        outYaw = SPORT_TREADMILL_STATION.rotY;
      } else if (prevGym === 'spin_bike') {
        const sideAng = SPORT_SPIN_BIKE_STATION.rotY + Math.PI * 0.5;
        rawOutX = SPORT_SPIN_BIKE_STATION.x + Math.sin(sideAng) * 1.28;
        rawOutZ = SPORT_SPIN_BIKE_STATION.z + Math.cos(sideAng) * 1.28;
        outYaw = SPORT_SPIN_BIKE_STATION.rotY;
      } else {
        // Weight bench (bench_sit, bench_press, cable_pull, squat_rack): step cleanly in front of bench onto open pavilion floor!
        rawOutX = SPORT_GYM_BENCH_STATION.x + Math.sin(SPORT_GYM_BENCH_STATION.rotY) * 2.15;
        rawOutZ = SPORT_GYM_BENCH_STATION.z + Math.cos(SPORT_GYM_BENCH_STATION.rotY) * 2.15;
        outYaw = SPORT_GYM_BENCH_STATION.rotY;
      }
      const [clearX, clearZ] = resolvePlayerCollision(rawOutX, rawOutZ, 0.38);
      root.position.set(clearX, 0, clearZ);
      root.rotation.set(0, outYaw, 0, 'YXZ');
      floorBaseYRef.current = 0;
      livePlayerTransform.x = clearX;
      livePlayerTransform.y = 0;
      livePlayerTransform.z = clearZ;
      livePlayerTransform.rotY = outYaw;
    }
    wasSportGymRef.current = store.activeSportGymActivity;

    // Trigger smooth 2-phase stand-up + step-out when leaving ANY seat (Massage, Cafe, Fountain, BBQ)
    if (!isSeatedMassage && wasSeatedChairRef.current) {
      const prevChair = getMassageChairById(wasSeatedChairRef.current);
      if (prevChair) {
        beginSmoothSeatStandUp(
          prevChair.rotationY,
          prevChair.standExitPosition[0],
          prevChair.standExitPosition[2],
          0.26
        );
      }
      wasSeatedChairRef.current = null;
    }

    if (!isSeatedCafe && wasSeatedCafeRef.current) {
      const prevCafeSeat = getCafeSeatById(wasSeatedCafeRef.current);
      if (prevCafeSeat) {
        const skipCafeBoxId =
          prevCafeSeat.chairStyle === 'banquette_chair'
            ? 'highlands-west-banquette'
            : prevCafeSeat.chairStyle === 'center_sofa'
              ? prevCafeSeat.id.startsWith('hl-sofa-n')
                ? 'highlands-center-sofa-n'
                : 'highlands-center-sofa-s'
              : `highlands-chair-${prevCafeSeat.id}`;
        beginSmoothSeatStandUp(
          prevCafeSeat.facingYaw,
          prevCafeSeat.exitWorldX,
          prevCafeSeat.exitWorldZ,
          -0.06,
          skipCafeBoxId
        );
      }
      wasSeatedCafeRef.current = null;
    }

    if (!isSeatedBakery && wasSeatedBakeryRef.current) {
      const prevBakerySeat = getBakerySeatById(wasSeatedBakeryRef.current);
      if (prevBakerySeat) {
        beginSmoothSeatStandUp(
          prevBakerySeat.facingYaw,
          prevBakerySeat.exitWorldX,
          prevBakerySeat.exitWorldZ,
          -0.05,
          prevBakerySeat.colliderId
        );
      }
      wasSeatedBakeryRef.current = null;
    }

    if (!isSeatedFountain && wasSeatedFountainRef.current) {
      const prevFSeat = getFountainSeatById(wasSeatedFountainRef.current);
      if (prevFSeat) {
        beginSmoothSeatStandUp(
          prevFSeat.facingYaw,
          prevFSeat.exitWorldX,
          prevFSeat.exitWorldZ,
          0.24,
          `fountain-bench-${prevFSeat.benchIndex}`
        );
      }
      wasSeatedFountainRef.current = null;
    }

    if (!isSeatedBbq && wasSeatedBbqRef.current) {
      const prevBbqSeat = getBbqSeatById(wasSeatedBbqRef.current);
      if (prevBbqSeat) {
        const isBooth = prevBbqSeat.tableId.startsWith('bbq-booth-');
        const sideCode = prevBbqSeat.side === 'north' ? 'n' : 's';
        const prevTable = getBbqTableById(prevBbqSeat.tableId);
        const isLeftChair = prevTable ? prevBbqSeat.worldX < prevTable.worldX : true;
        const skipChairId = isBooth
          ? `${prevBbqSeat.tableId}-sofa-${sideCode}`
          : `bbq-chair-${prevBbqSeat.tableId}-${sideCode}-${isLeftChair ? 'l' : 'r'}`;
        beginSmoothSeatStandUp(
          prevBbqSeat.facingYaw,
          prevBbqSeat.exitWorldX,
          prevBbqSeat.exitWorldZ,
          -0.06,
          skipChairId
        );
      }
      wasSeatedBbqRef.current = null;
    }

    if (!isSeatedSalonNow && wasSeatedSalonRef.current) {
      const prevSalon = getSalonStationById(wasSeatedSalonRef.current);
      if (prevSalon) {
        beginSmoothSeatStandUp(
          prevSalon.facingYaw,
          prevSalon.exitWorldX,
          prevSalon.exitWorldZ,
          0.12
        );
      }
      wasSeatedSalonRef.current = null;
    }

    // Handle clean dismount from VinFast electric scooter back beside the bike
    if (!isRidingScooter && wasRidingScooterRef.current) {
      const [disX, disZ] = getScooterDismountWorldPos();
      const [safeX, safeZ] = resolvePlayerCollision(disX, disZ, 0.36);
      root.position.set(safeX, 0, safeZ);
      root.rotation.order = 'YXZ';
      root.rotation.x = 0;
      root.rotation.z = 0;
      root.rotation.y = liveScooterState.yaw;
      wasRidingScooterRef.current = false;
    }

    if (isRidingScooter) {
      wasRidingScooterRef.current = true;
      mirrorYawInitializedRef.current = false;
      moving = false;
      const [seatX, seatY, seatZ] = getScooterSeatWorldPos();
      // Buttocks/pelvis sit firmly flush ON TOP of the contoured VinFast saddle (zero floating air gap!)
      root.position.set(seatX, seatY - (isHuongChar ? 0.685 : 0.77), seatZ);
      root.rotation.order = 'YXZ';
      root.rotation.y = liveScooterState.yaw;
      root.rotation.x = 0.025;
      root.rotation.z = liveScooterState.leanAngle;
    } else if (isCarActive) {
      mirrorYawInitializedRef.current = false;
      moving = false;
      const elapsed = t - ca.phaseStart;
      const [doorStandX, doorStandZ] = getDriverDoorOpenStandWorldPos();
      const [standX, standZ] = getDriverExitStandWorldPos();
      const standY = 0;
      const [seatX, seatY, seatZ] = getDriverSeatWorldPos();
      // Align character hip center cleanly onto the Tucson driver seat cushion
      const seatedRootY = seatY - (isHuongChar ? 0.68 : 0.77);

      if (carState === 'opening_door') {
        // Step aside clear of the swinging door blade FIRST (0..0.42), while the door swings open (0.20..1.0)
        // so the door panel never clips through the character.
        const u = THREE.MathUtils.clamp(elapsed / 0.80, 0, 1);
        const stepU = THREE.MathUtils.clamp(u / 0.44, 0, 1);
        const stepEase = stepU * stepU * (3 - 2 * stepU);
        const doorU = THREE.MathUtils.clamp((u - 0.18) / 0.82, 0, 1);
        const doorEase = doorU * doorU * (3 - 2 * doorU);

        liveCarState.doorOpenProgress = doorEase;
        root.position.x = THREE.MathUtils.lerp(ca.startX, doorStandX, stepEase);
        root.position.y = THREE.MathUtils.lerp(ca.startY, standY, stepEase);
        root.position.z = THREE.MathUtils.lerp(ca.startZ, doorStandZ, stepEase);

        const faceDoorYaw = liveCarState.yaw - Math.PI * 0.36;
        root.rotation.order = 'YXZ';
        let yd = faceDoorYaw - root.rotation.y;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        root.rotation.y += yd * Math.min(1, dt * 11);
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
        root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);

        if (elapsed >= 0.80) {
          store.setCarBoardingState('entering');
        }
      } else if (carState === 'entering') {
        const u = THREE.MathUtils.clamp(elapsed / 0.88, 0, 1);
        const stepU = THREE.MathUtils.clamp(u / 0.66, 0, 1);
        const stepEase = stepU * stepU * (3 - 2 * stepU);

        root.position.x = THREE.MathUtils.lerp(doorStandX, seatX, stepEase);
        root.position.y = THREE.MathUtils.lerp(standY, seatedRootY, stepEase);
        root.position.z = THREE.MathUtils.lerp(doorStandZ, seatZ, stepEase);

        root.rotation.order = 'YXZ';
        let yd = liveCarState.yaw - root.rotation.y;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        root.rotation.y += yd * Math.min(1, dt * 10);
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
        root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);

        if (u >= 0.64) {
          const closeU = THREE.MathUtils.clamp((u - 0.64) / 0.36, 0, 1);
          liveCarState.doorOpenProgress = 1 - closeU * closeU * (3 - 2 * closeU);
          if (!ca.closeSfxPlayed && closeU >= 0.35) {
            ca.closeSfxPlayed = true;
            soundManager.playCarDoorClose();
          }
        } else {
          liveCarState.doorOpenProgress = 1;
        }

        if (elapsed >= 0.88) {
          liveCarState.doorOpenProgress = 0;
          store.setCarBoardingState('seated');
        }
      } else if (carState === 'seated') {
        liveCarState.doorOpenProgress = 0;
        root.position.set(seatX, seatedRootY, seatZ);
        root.rotation.order = 'YXZ';
        root.rotation.y = liveCarState.yaw;
        root.rotation.x = liveCarState.chassisPitch;
        root.rotation.z = liveCarState.chassisRoll;
      } else if (carState === 'exiting') {
        const u = THREE.MathUtils.clamp(elapsed / 0.86, 0, 1);
        if (u < 0.36) {
          const openU = u / 0.36;
          liveCarState.doorOpenProgress = openU * openU * (3 - 2 * openU);
          root.position.set(seatX, seatedRootY, seatZ);
        } else {
          liveCarState.doorOpenProgress = 1;
          const stepU = THREE.MathUtils.clamp((u - 0.34) / 0.66, 0, 1);
          const stepEase = stepU * stepU * (3 - 2 * stepU);
          root.position.x = THREE.MathUtils.lerp(seatX, standX, stepEase);
          root.position.y = THREE.MathUtils.lerp(seatedRootY, standY, stepEase);
          root.position.z = THREE.MathUtils.lerp(seatZ, standZ, stepEase);
          root.rotation.order = 'YXZ';
          const outYaw = liveCarState.yaw + Math.PI * 0.35;
          let yd = outYaw - root.rotation.y;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          root.rotation.y += yd * Math.min(1, dt * 9);
          root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
          root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
        }
        if (elapsed >= 0.84) {
          store.setCarBoardingState('closing_door');
        }
      } else if (carState === 'closing_door') {
        const u = THREE.MathUtils.clamp(elapsed / 0.58, 0, 1);
        const ease = u * u * (3 - 2 * u);
        liveCarState.doorOpenProgress = 1 - ease;
        if (!ca.closeSfxPlayed && u >= 0.45) {
          ca.closeSfxPlayed = true;
          soundManager.playCarDoorClose();
        }
        root.position.set(standX, standY, standZ);
        const faceDoorYaw = liveCarState.yaw - Math.PI * 0.5;
        root.rotation.order = 'YXZ';
        let yd = faceDoorYaw - root.rotation.y;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        root.rotation.y += yd * Math.min(1, dt * 11);
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
        root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);

        if (elapsed >= 0.58) {
          liveCarState.doorOpenProgress = 0;
          store.setCarBoardingState('outside');
        }
      }
    } else if (isSeatedMassage && seatedChair) {
      wasSeatedChairRef.current = seatedChair.id;
      mirrorYawInitializedRef.current = false;
      moving = false;

      const rec = liveMassageState.seatedChairId === seatedChair.id ? liveMassageState.reclineProgress : 0;
      const vibeX = liveMassageState.seatedChairId === seatedChair.id ? liveMassageState.vibeX : 0;
      const vibeY = liveMassageState.seatedChairId === seatedChair.id ? liveMassageState.vibeY : 0;
      const vibeZ = liveMassageState.seatedChairId === seatedChair.id ? liveMassageState.vibeZ : 0;

      // Exact cradle-pivot lock: aligns character root with SculptedMassageChair's zero-gravity cradle!
      const hipH = isHuongChar ? 0.76 : 0.85;
      const cradlePitch = THREE.MathUtils.lerp(
        MASSAGE_CRADLE.cradlePitchIdle,
        MASSAGE_CRADLE.cradlePitchActive,
        rec
      );
      const theta = -cradlePitch; // positive backward recline angle matching cradle rotation.x = -theta
      const hipInCradleY = 0.135;
      const hipInCradleZ = 0.055;
      const hipLocalY =
        seatedChair.position[1] +
        MASSAGE_CRADLE.pivotY +
        hipInCradleY * Math.cos(theta) +
        hipInCradleZ * Math.sin(theta);
      const hipLocalZ =
        MASSAGE_CRADLE.pivotZ -
        hipInCradleY * Math.sin(theta) +
        hipInCradleZ * Math.cos(theta);

      const localRootX = vibeX;
      const localRootY = hipLocalY - hipH * Math.cos(theta) + vibeY;
      const localRootZ = hipLocalZ + hipH * Math.sin(theta) + vibeZ;

      // Rotate chair-local offset into world space by chair.rotationY
      const cosC = Math.cos(seatedChair.rotationY);
      const sinC = Math.sin(seatedChair.rotationY);
      const targetWorldX = seatedChair.position[0] + localRootX * cosC + localRootZ * sinC;
      const targetWorldZ = seatedChair.position[2] - localRootX * sinC + localRootZ * cosC;

      const seatSnap = Math.min(1, dt * 12);
      root.position.x = THREE.MathUtils.lerp(root.position.x, targetWorldX, seatSnap);
      root.position.y = THREE.MathUtils.lerp(root.position.y, localRootY, seatSnap);
      root.position.z = THREE.MathUtils.lerp(root.position.z, targetWorldZ, seatSnap);

      root.rotation.order = 'YXZ';
      let yawDiff = seatedChair.rotationY - root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      root.rotation.y += yawDiff * Math.min(1, dt * 12);
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, -theta, 10, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
    } else if (isSeatedCafe && seatedCafeSeat) {
      wasSeatedCafeRef.current = seatedCafeSeat.id;
      mirrorYawInitializedRef.current = false;
      moving = false;
      const seatSnap = Math.min(1, dt * 12);
      // Buttocks sit firmly FLUSH on top of the y=0.44 Highlands cafÃ© chair cushion (zero seat/floor clipping!)
      const backShift = isHuongChar ? -0.015 : -0.03;
      const targetSeatX = seatedCafeSeat.worldX + Math.sin(seatedCafeSeat.facingYaw) * backShift;
      const targetSeatZ = seatedCafeSeat.worldZ + Math.cos(seatedCafeSeat.facingYaw) * backShift;
      root.position.x = THREE.MathUtils.lerp(root.position.x, targetSeatX, seatSnap);
      root.position.y = THREE.MathUtils.lerp(root.position.y, seatedCafeSeat.seatHeight - (isHuongChar ? 0.694 : 0.79), seatSnap);
      root.position.z = THREE.MathUtils.lerp(root.position.z, targetSeatZ, seatSnap);
      root.rotation.order = 'YXZ';
      let yawDiff = seatedCafeSeat.facingYaw - root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      root.rotation.y += yawDiff * seatSnap;
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
    } else if (isSeatedBakery && seatedBakerySeat) {
      wasSeatedBakeryRef.current = seatedBakerySeat.id;
      mirrorYawInitializedRef.current = false;
      moving = false;
      const seatSnap = Math.min(1, dt * 12);
      // Buttocks sit firmly FLUSH on y=0.45 La. italiÃ¶ white chair cushion while keeping blush-pink backrest clearly visible behind back!
      const backShift = isHuongChar ? -0.015 : -0.02;
      const targetSeatX = seatedBakerySeat.worldX + Math.sin(seatedBakerySeat.facingYaw) * backShift;
      const targetSeatZ = seatedBakerySeat.worldZ + Math.cos(seatedBakerySeat.facingYaw) * backShift;
      root.position.x = THREE.MathUtils.lerp(root.position.x, targetSeatX, seatSnap);
      root.position.y = THREE.MathUtils.lerp(root.position.y, seatedBakerySeat.seatHeight - (isHuongChar ? 0.694 : 0.79), seatSnap);
      root.position.z = THREE.MathUtils.lerp(root.position.z, targetSeatZ, seatSnap);
      root.rotation.order = 'YXZ';
      let yawDiff = seatedBakerySeat.facingYaw - root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      root.rotation.y += yawDiff * seatSnap;
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
    } else if (isSeatedFountain && seatedFountainSeat) {
      wasSeatedFountainRef.current = seatedFountainSeat.id;
      mirrorYawInitializedRef.current = false;
      moving = false;
      const seatSnap = Math.min(1, dt * 12);
      // Buttocks sit firmly FLUSH on the y=0.49 teak wooden fountain bench slats!
      const backShift = isHuongChar ? -0.025 : -0.04;
      const targetSeatX = seatedFountainSeat.worldX + Math.sin(seatedFountainSeat.facingYaw) * backShift;
      const targetSeatZ = seatedFountainSeat.worldZ + Math.cos(seatedFountainSeat.facingYaw) * backShift;
      root.position.x = THREE.MathUtils.lerp(root.position.x, targetSeatX, seatSnap);
      root.position.y = THREE.MathUtils.lerp(root.position.y, seatedFountainSeat.seatHeight - (isHuongChar ? 0.694 : 0.79), seatSnap);
      root.position.z = THREE.MathUtils.lerp(root.position.z, targetSeatZ, seatSnap);
      root.rotation.order = 'YXZ';
      let yawDiff = seatedFountainSeat.facingYaw - root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      root.rotation.y += yawDiff * seatSnap;
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
    } else if (isSeatedBbq && seatedBbqSeat) {
      wasSeatedBbqRef.current = seatedBbqSeat.id;
      mirrorYawInitializedRef.current = false;
      moving = false;
      const seatSnap = Math.min(1, dt * 14);
      // Buttocks sit firmly FLUSH on y=0.45 BBQ booth sofa or brown leather chair cushion!
      const backShift = isHuongChar ? -0.015 : -0.02;
      const targetSeatX = seatedBbqSeat.worldX + Math.sin(seatedBbqSeat.facingYaw) * backShift;
      const targetSeatZ = seatedBbqSeat.worldZ + Math.cos(seatedBbqSeat.facingYaw) * backShift;
      root.position.x = THREE.MathUtils.lerp(root.position.x, targetSeatX, seatSnap);
      root.position.y = THREE.MathUtils.lerp(root.position.y, seatedBbqSeat.seatHeight - (isHuongChar ? 0.696 : 0.80), seatSnap);
      root.position.z = THREE.MathUtils.lerp(root.position.z, targetSeatZ, seatSnap);
      root.rotation.order = 'YXZ';
      let yawDiff = seatedBbqSeat.facingYaw - root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      root.rotation.y += yawDiff * seatSnap;
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
    } else if (isSeatedSalonNow && seatedSalonStation) {
      wasSeatedSalonRef.current = seatedSalonStation.id;
      mirrorYawInitializedRef.current = false;
      moving = false;
      const seatSnap = Math.min(1, dt * 14);
      if (seatedSalonStation.pose === 'lying') {
        // Reclining comfortably flat on Shampoo Wash Bed with head inside white ceramic basin & feet toward +Z
        const targetX = seatedSalonStation.worldX;
        const targetY = 0.77;
        const targetZ = seatedSalonStation.worldZ + 0.88;
        root.position.x = THREE.MathUtils.lerp(root.position.x, targetX, seatSnap);
        root.position.y = THREE.MathUtils.lerp(root.position.y, targetY, seatSnap);
        root.position.z = THREE.MathUtils.lerp(root.position.z, targetZ, seatSnap);
        root.rotation.order = 'YXZ';
        let yd = seatedSalonStation.facingYaw - root.rotation.y;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        root.rotation.y += yd * seatSnap;
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, -Math.PI / 2, 12, dt);
        root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 12, dt);
      } else {
        // Seated cleanly on Haircut, Dye, Blow-Dry, Makeup, Manicure, OR Elevated Pedicure Throne (y=0.90!)
        const backShift = seatedSalonStation.kind === 'pedicure' ? -0.02 : (isHuongChar ? -0.015 : -0.025);
        const targetSeatX = seatedSalonStation.worldX + Math.sin(seatedSalonStation.facingYaw) * backShift;
        const targetSeatZ = seatedSalonStation.worldZ + Math.cos(seatedSalonStation.facingYaw) * backShift;
        root.position.x = THREE.MathUtils.lerp(root.position.x, targetSeatX, seatSnap);
        root.position.y = THREE.MathUtils.lerp(root.position.y, seatedSalonStation.seatHeight - (isHuongChar ? 0.694 : 0.79), seatSnap);
        root.position.z = THREE.MathUtils.lerp(root.position.z, targetSeatZ, seatSnap);
        root.rotation.order = 'YXZ';
        let yawDiff = seatedSalonStation.facingYaw - root.rotation.y;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        root.rotation.y += yawDiff * seatSnap;
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
        root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
      }
    } else if (liveRestroomState.handWash.active) {
      const hw = liveRestroomState.handWash;
      const nowMs = performance.now();
      moving = false;
      const snap = Math.min(1, dt * 12);
      root.position.x = THREE.MathUtils.lerp(root.position.x, hw.standX, snap);
      root.position.y = THREE.MathUtils.lerp(root.position.y, 0, snap);
      root.position.z = THREE.MathUtils.lerp(root.position.z, hw.standZ, snap);
      root.rotation.order = 'YXZ';
      let yd = hw.facingYaw - root.rotation.y;
      while (yd > Math.PI) yd -= Math.PI * 2;
      while (yd < -Math.PI) yd += Math.PI * 2;
      root.rotation.y += yd * snap;
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
      if (nowMs >= hw.endsAtMs) {
        hw.active = false;
        hw.sinkId = null;
        store.clearRestroomActivity();
        store.setToast('ÄÃ£ rá»­a tay sáº¡ch sáº½!');
      }
    } else if (liveRestroomState.kickDoor.active) {
      const kd = liveRestroomState.kickDoor;
      const nowMs = performance.now();
      const elapsed = nowMs - kd.startedAtMs;
      moving = false;
      const snap = Math.min(1, dt * 14);
      root.position.x = THREE.MathUtils.lerp(root.position.x, kd.standX, snap);
      root.position.y = THREE.MathUtils.lerp(root.position.y, 0, snap);
      root.position.z = THREE.MathUtils.lerp(root.position.z, kd.standZ, snap);
      root.rotation.order = 'YXZ';
      let yd = kd.facingYaw - root.rotation.y;
      while (yd > Math.PI) yd -= Math.PI * 2;
      while (yd < -Math.PI) yd += Math.PI * 2;
      root.rotation.y += yd * snap;
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);
      if (elapsed >= 170 && !kd.impactApplied && kd.stallId) {
        kd.impactApplied = true;
        const stall = getRestroomStallById(kd.stallId);
        const rt = liveRestroomState.stalls[kd.stallId];
        if (stall && rt) {
          rt.doorState = 'kicked';
          rt.kickedAtMs = nowMs;
          rt.npcPanicking = true;
          rt.npcPanicStartedAtMs = nowMs;
          soundManager.playDoorKickSmash();
          soundManager.playRestroomPanicScream(stall.gender === 'male', stall.npcSeed);
          store.setToast('Ráº¦M!! Cá»­a buá»“ng vá»‡ sinh vÄƒng Ä‘á»• vá»¡! KhÃ¡ch bÃªn trong Ä‘ang hoáº£ng sá»£ la hÃ©t!');
        }
      }
      if (elapsed >= 640) {
        kd.active = false;
        kd.stallId = null;
        store.clearRestroomActivity();
      }
    } else if (liveRestroomState.toiletSession.active && liveRestroomState.toiletSession.stallId) {
      const toiletStallId = liveRestroomState.toiletSession.stallId;
      const ts = liveRestroomState.toiletSession;
      const stall = getRestroomStallById(toiletStallId);
      const rt = liveRestroomState.stalls[toiletStallId];
      const nowMs = performance.now();
      const elapsed = nowMs - ts.phaseStartedAtMs;
      root.rotation.order = 'YXZ';
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 10, dt);

      if (stall && rt) {
        const toiletSeatedY = stall.seatHeight - (isHuongChar ? 0.696 : 0.80);
        if (ts.phase === 'entering') {
          const u = THREE.MathUtils.clamp(elapsed / 1150, 0, 1);
          if (u < 0.55) {
            const wU = u / 0.55;
            const e = wU * wU * (3 - 2 * wU);
            moving = true;
            root.position.x = THREE.MathUtils.lerp(ts.startX, stall.toiletWorldX + 0.34, e);
            root.position.y = 0;
            root.position.z = THREE.MathUtils.lerp(ts.startZ, stall.toiletWorldZ, e);
            let yd = -Math.PI / 2 - root.rotation.y;
            while (yd > Math.PI) yd -= Math.PI * 2;
            while (yd < -Math.PI) yd += Math.PI * 2;
            root.rotation.y += yd * Math.min(1, dt * 12);
          } else if (u < 0.80) {
            const tU = (u - 0.55) / 0.25;
            const e = tU * tU * (3 - 2 * tU);
            moving = false;
            rt.targetOpenProgress = 0;
            root.position.x = THREE.MathUtils.lerp(stall.toiletWorldX + 0.34, stall.toiletWorldX, e);
            root.position.y = 0;
            root.position.z = stall.toiletWorldZ;
            let yd = stall.seatedYaw - root.rotation.y;
            while (yd > Math.PI) yd -= Math.PI * 2;
            while (yd < -Math.PI) yd += Math.PI * 2;
            root.rotation.y += yd * Math.min(1, dt * 14);
          } else {
            const sU = (u - 0.80) / 0.20;
            const e = sU * sU * (3 - 2 * sU);
            moving = false;
            rt.targetOpenProgress = 0;
            root.position.x = stall.toiletWorldX;
            root.position.y = THREE.MathUtils.lerp(0, toiletSeatedY, e);
            root.position.z = stall.toiletWorldZ;
            root.rotation.y = stall.seatedYaw;
          }
          if (u >= 1) {
            ts.phase = 'seated';
            ts.phaseStartedAtMs = nowMs;
            store.setRestroomToiletSeated(true);
            store.setToast('Äang ngá»“i vá»‡ sinh vÃ  lÆ°á»›t Ä‘iá»‡n thoáº¡i. Nháº¥n "Xong" Ä‘á»ƒ Ä‘á»©ng dáº­y bÆ°á»›c ra.');
          }
        } else if (ts.phase === 'seated') {
          moving = false;
          rt.targetOpenProgress = 0;
          root.position.set(stall.toiletWorldX, toiletSeatedY, stall.toiletWorldZ);
          root.rotation.y = stall.seatedYaw;
        } else if (ts.phase === 'exiting') {
          const u = THREE.MathUtils.clamp(elapsed / 1100, 0, 1);
          rt.targetOpenProgress = 1.0;
          if (u < 0.36) {
            const sU = u / 0.36;
            const e = sU * sU * (3 - 2 * sU);
            moving = false;
            root.position.x = stall.toiletWorldX;
            root.position.y = THREE.MathUtils.lerp(toiletSeatedY, 0, e);
            root.position.z = stall.toiletWorldZ;
            root.rotation.y = stall.seatedYaw;
          } else {
            const wU = (u - 0.36) / 0.64;
            const e = wU * wU * (3 - 2 * wU);
            moving = true;
            root.position.x = THREE.MathUtils.lerp(stall.toiletWorldX, stall.exitWorldX, e);
            root.position.y = 0;
            root.position.z = THREE.MathUtils.lerp(stall.toiletWorldZ, stall.exitWorldZ, e);
            root.rotation.y = stall.seatedYaw;
          }
          if (u >= 1) {
            ts.active = false;
            ts.stallId = null;
            ts.phase = 'none';
            rt.targetOpenProgress = 0.72;
            root.position.set(stall.exitWorldX, 0, stall.exitWorldZ);
            store.clearRestroomActivity();
          }
        }
      }
    } else if (standUpAnimRef.current.active) {
      // Smooth 2-phase stand-up & multi-waypoint obstacle-free walk-out ("Äá»©ng tháº³ng dáº­y -> Tá»± tÃ¬m Ä‘Æ°á»ng Ä‘i ra khá»i khe bÃ n/gháº¿")
      const su = standUpAnimRef.current;
      const elapsed = t - su.startedAt;
      root.rotation.order = 'YXZ';
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 12, dt);

      if (elapsed < su.standDur) {
        moving = false;
        const p = THREE.MathUtils.clamp(elapsed / su.standDur, 0, 1);
        const ease = p * p * (3 - 2 * p);
        root.position.x = THREE.MathUtils.lerp(su.seatX, su.standX, ease);
        root.position.y = THREE.MathUtils.lerp(su.seatY, 0, ease);
        root.position.z = THREE.MathUtils.lerp(su.seatZ, su.standZ, ease);
        root.rotation.x = THREE.MathUtils.lerp(su.seatPitch, 0, ease);
        root.rotation.y = su.seatYaw;
      } else if (su.wpIndex < su.waypoints.length && elapsed < su.standDur + 3.4) {
        // Phase 2: Walk cleanly along each obstacle-free BFS waypoint with real leg/arm stride & footsteps!
        const [wx, wz] = su.waypoints[su.wpIndex];
        const dx = wx - root.position.x;
        const dz = wz - root.position.z;
        const dist = Math.hypot(dx, dz);
        root.position.y = 0;
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 12, dt);

        if (dist <= 0.08) {
          su.wpIndex += 1;
          if (su.wpIndex >= su.waypoints.length) {
            moving = false;
            su.active = false;
          } else {
            moving = true;
          }
        } else {
          moving = true;
          const stepSpeed = 1.72;
          const stepDist = Math.min(dist, stepSpeed * dt);
          const nextX = root.position.x + (dx / dist) * stepDist;
          const nextZ = root.position.z + (dz / dist) * stepDist;
          // Exclude own chair ONLY while still within immediate seat crevice (<=0.46m from stand point)
          const dFromSeat = Math.hypot(nextX - su.standX, nextZ - su.standZ);
          const useEx = dFromSeat <= 0.46 ? su.excludePrefix : undefined;
          const [resX, resZ] = resolvePlayerCollision(nextX, nextZ, dFromSeat <= 0.46 ? 0.27 : 0.34, useEx);
          const actualMoved = Math.hypot(resX - root.position.x, resZ - root.position.z);
          root.position.x = resX;
          root.position.z = resZ;

          const desiredYaw = Math.atan2(dx, dz);
          let yd = desiredYaw - root.rotation.y;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          root.rotation.y += yd * Math.min(1, dt * 13);

          // Real walking leg-swing cadence + subtle alternating footsteps
          anim.walkPhase += actualMoved > 1e-4 ? (actualMoved / 0.48) * Math.PI : dt * 4.0;
          const curStepIdx = Math.floor((anim.walkPhase + 0.32) / Math.PI);
          if (curStepIdx > anim.lastStepIndex) {
            anim.lastStepIndex = curStepIdx;
            if (useGameStore.getState().activeSportGear === 'none') { soundManager.playFootstep(curStepIdx % 2 === 0, false); }
          }

          // Safety bailout if completely blocked by a dynamic obstacle
          if (actualMoved < stepDist * 0.12) {
            su.wpIndex += 1;
          }
        }
      } else {
        moving = false;
        root.position.y = 0;
        root.rotation.x = 0;
        root.rotation.z = 0;
        su.active = false;
      }
    } else if (store.isMirrorMode && store.mirrorShopId) {
      root.rotation.order = 'YXZ';
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      const shop = getShopConfig(store.mirrorShopId);
      const [sx, ty, sz] = shop.mirrorStandPosition;
      const [mx, , mz] = shop.mirrorPosition;
      const rawNx = sx - mx;
      const rawNz = sz - mz;
      const nLen = Math.hypot(rawNx, rawNz) || 1;
      const nx = rawNx / nLen;
      const nz = rawNz / nLen;
      const tx = store.isClearMirrorView ? sx + nx * 0.38 : sx;
      const tz = store.isClearMirrorView ? sz + nz * 0.38 : sz;
      root.position.x = THREE.MathUtils.lerp(root.position.x, tx, Math.min(1, dt * 7));
      root.position.y = THREE.MathUtils.lerp(root.position.y, ty, Math.min(1, dt * 7));
      root.position.z = THREE.MathUtils.lerp(root.position.z, tz, Math.min(1, dt * 7));

      // Smoothly turn ONLY the character by exact 90Â° quarter-turns without wrapping backward on multi-clicks
      if (!mirrorYawInitializedRef.current) {
        mirrorYawInitializedRef.current = true;
        let baseDiff = root.rotation.y - shop.mirrorStandFacingY;
        while (baseDiff > Math.PI) baseDiff -= Math.PI * 2;
        while (baseDiff < -Math.PI) baseDiff += Math.PI * 2;
        smoothMirrorYawOffsetRef.current = baseDiff;
      }
      const desiredOffset = store.isClearMirrorView ? store.mirrorCharYawOffset : 0;
      smoothMirrorYawOffsetRef.current = THREE.MathUtils.damp(
        smoothMirrorYawOffsetRef.current,
        desiredOffset,
        8.5,
        dt
      );
      root.rotation.y = shop.mirrorStandFacingY + smoothMirrorYawOffsetRef.current;
    } else if (store.isSportMirrorMode) {
      moving = false;
      root.rotation.order = 'YXZ';
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      root.position.x = THREE.MathUtils.lerp(root.position.x, SPORT_MIRROR_STATION.standX, Math.min(1, dt * 8));
      root.position.y = THREE.MathUtils.lerp(root.position.y, 0, Math.min(1, dt * 10));
      root.position.z = THREE.MathUtils.lerp(root.position.z, SPORT_MIRROR_STATION.standZ, Math.min(1, dt * 8));
      let yawDiff = SPORT_MIRROR_STATION.standFacingY + store.mirrorCharYawOffset - root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      root.rotation.y += yawDiff * Math.min(1, dt * 9);
    } else if (store.activeSportGymActivity === 'treadmill') {
      moving = false;
      liveSportGymState.gripReady = false;
      root.rotation.order = 'YXZ';
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 12, dt);
      const tm = SPORT_TREADMILL_STATION;
      const spdMps = store.treadmillSpeedKmh / 3.6;
      liveSportGymState.treadmillSpeedKmh = store.treadmillSpeedKmh;
      const prevStepIdx = Math.floor(liveSportGymState.workoutPhase / Math.PI);
      // Note: belt UV offset, 3D slats & distance are updated once per frame in InteractiveTreadmillStation
      liveSportGymState.workoutPhase += spdMps * dt * 2.85;
      const nextStepIdx = Math.floor(liveSportGymState.workoutPhase / Math.PI);
      if (nextStepIdx !== prevStepIdx) {
        soundManager.playTreadmillStep(store.treadmillSpeedKmh);
      }
      const runBounce = Math.abs(Math.sin(liveSportGymState.workoutPhase)) * 0.042;
      // Place runner centered cleanly on the running belt (-0.12m back from deck center, well clear of front motor hood)
      const sinTm = Math.sin(tm.rotY);
      const cosTm = Math.cos(tm.rotY);
      const runX = tm.x - sinTm * 0.12;
      const runZ = tm.z - cosTm * 0.12;
      root.position.x = THREE.MathUtils.lerp(root.position.x, runX, Math.min(1, dt * 12));
      root.position.y = THREE.MathUtils.lerp(root.position.y, tm.deckY + runBounce, Math.min(1, dt * 16));
      root.position.z = THREE.MathUtils.lerp(root.position.z, runZ, Math.min(1, dt * 12));
      let yawDiff = tm.rotY - root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      root.rotation.y += yawDiff * Math.min(1, dt * 12);
    } else if (store.activeSportGymActivity === 'spin_bike') {
      moving = false;
      liveSportGymState.gripReady = false;
      const bike = SPORT_SPIN_BIKE_STATION;
      const sinB = Math.sin(bike.rotY);
      const cosB = Math.cos(bike.rotY);
      // Saddle sits at bike-local (0, saddleY=0.90, -0.28) â€” seat pelvis squarely ON TOP of contoured saddle so hands lock cleanly onto bullhorn bars!
      const seatLocalZ = -0.25;
      const bikeSeatX = bike.x + seatLocalZ * sinB;
      const bikeSeatZ = bike.z + seatLocalZ * cosB;
      const bikeSeatRootY = bike.saddleY - (isHuongChar ? 0.695 : 0.785);
      root.position.x = THREE.MathUtils.lerp(root.position.x, bikeSeatX, Math.min(1, dt * 12));
      root.position.y = THREE.MathUtils.lerp(root.position.y, bikeSeatRootY, Math.min(1, dt * 12));
      root.position.z = THREE.MathUtils.lerp(root.position.z, bikeSeatZ, Math.min(1, dt * 12));
      root.rotation.order = 'YXZ';
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0.04, 12, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 12, dt);
      let yawDiff = bike.rotY - root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      root.rotation.y += yawDiff * Math.min(1, dt * 12);
    } else if (store.activeSportGymActivity !== 'none') {
      moving = false;
      const gym = SPORT_GYM_BENCH_STATION;
      const sinG = Math.sin(gym.rotY);
      const cosG = Math.cos(gym.rotY);
      const toWorld = (lx: number, lz: number): [number, number] => [
        gym.x + lx * cosG + lz * sinG,
        gym.z - lx * sinG + lz * cosG
      ];

      if (store.isSportGymPlaying) {
        const prevHalfRep = Math.floor(liveSportGymState.workoutPhase / Math.PI);
        liveSportGymState.workoutPhase += dt * 2.45;
        const nextHalfRep = Math.floor(liveSportGymState.workoutPhase / Math.PI);
        const rep = (1 - Math.cos(liveSportGymState.workoutPhase)) * 0.5;
        if (store.activeSportGymActivity === 'bench_press' || store.activeSportGymActivity === 'squat_rack') {
          liveSportGymState.barbellOffsetY = rep;
          liveSportGymState.cableBarOffsetY = THREE.MathUtils.damp(liveSportGymState.cableBarOffsetY, 0, 8, dt);
          if (nextHalfRep !== prevHalfRep && nextHalfRep % 2 === 0) {
            soundManager.playGymBarbellClank(0.65);
          }
        } else if (store.activeSportGymActivity === 'cable_pull') {
          liveSportGymState.cableBarOffsetY = rep;
          liveSportGymState.barbellOffsetY = THREE.MathUtils.damp(liveSportGymState.barbellOffsetY, 0, 8, dt);
          if (nextHalfRep !== prevHalfRep && nextHalfRep % 2 === 1) {
            soundManager.playCablePulleyWhir();
          }
        }
      } else {
        liveSportGymState.barbellOffsetY = THREE.MathUtils.damp(liveSportGymState.barbellOffsetY, 0, 8, dt);
        liveSportGymState.cableBarOffsetY = THREE.MathUtils.damp(liveSportGymState.cableBarOffsetY, 0, 8, dt);
      }

      // Bench top rounded leather surface is Y = 0.4825m (glutes sit flush ON TOP with zero sinking!)
      const seatedBenchRootY = gym.benchSeatY - (isHuongChar ? 0.688 : 0.768);
      root.rotation.order = 'YXZ';
      if (store.activeSportGymActivity === 'bench_press') {
        // Supine flat on bench: dorsal surface rests flush ON TOP of the 0.4825m rounded leather cushion, knees bend cleanly past front edge!
        const [wx, wz] = toWorld(0, 1.28);
        root.position.x = THREE.MathUtils.lerp(root.position.x, wx, Math.min(1, dt * 12));
        root.position.y = THREE.MathUtils.lerp(root.position.y, 0.586, Math.min(1, dt * 12));
        root.position.z = THREE.MathUtils.lerp(root.position.z, wz, Math.min(1, dt * 12));
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, -Math.PI * 0.5, 12, dt);
        root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 12, dt);
        let yd = gym.rotY - root.rotation.y;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        root.rotation.y += yd * Math.min(1, dt * 12);
      } else if (store.activeSportGymActivity === 'squat_rack') {
        // Standing barbell squat inside open rack bay (bench slides forward clear to z = 1.14),
        // feet planted cleanly ON TOP of rubber gym mat (top surface Y = 0.03m)
        const [wx, wz] = toWorld(0, 0.04);
        const squatDrop = liveSportGymState.barbellOffsetY * 0.25;
        root.position.x = THREE.MathUtils.lerp(root.position.x, wx, Math.min(1, dt * 12));
        root.position.y = THREE.MathUtils.lerp(root.position.y, 0.03 - squatDrop, Math.min(1, dt * 14));
        root.position.z = THREE.MathUtils.lerp(root.position.z, wz, Math.min(1, dt * 12));
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 12, dt);
        root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 12, dt);
        let yd = gym.rotY - root.rotation.y;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        root.rotation.y += yd * Math.min(1, dt * 12);
      } else if (store.activeSportGymActivity === 'cable_pull') {
        // Seated flush on bench cushion (z = 0.42) facing -Z directly under overhead lat-pulldown pulley (z = 0.20)
        const [wx, wz] = toWorld(0, 0.42);
        root.position.x = THREE.MathUtils.lerp(root.position.x, wx, Math.min(1, dt * 12));
        root.position.y = THREE.MathUtils.lerp(root.position.y, seatedBenchRootY, Math.min(1, dt * 12));
        root.position.z = THREE.MathUtils.lerp(root.position.z, wz, Math.min(1, dt * 12));
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 12, dt);
        root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 12, dt);
        let yd = gym.rotY + Math.PI - root.rotation.y;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        root.rotation.y += yd * Math.min(1, dt * 12);
      } else {
        // 'bench_sit': buttocks squarely centered ON TOP of the elongated front leather pad (z = 0.92; front pad spans 0.56..1.12),
        // knees & calves drop cleanly in front of cushion edge with ZERO leg clipping and NEVER touching any steel bar!
        liveSportGymState.gripReady = false;
        const [wx, wz] = toWorld(0, 0.92);
        root.position.x = THREE.MathUtils.lerp(root.position.x, wx, Math.min(1, dt * 12));
        root.position.y = THREE.MathUtils.lerp(root.position.y, seatedBenchRootY, Math.min(1, dt * 12));
        root.position.z = THREE.MathUtils.lerp(root.position.z, wz, Math.min(1, dt * 12));
        root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 12, dt);
        root.rotation.z = THREE.MathUtils.damp(root.rotation.z, 0, 12, dt);
        let yd = gym.rotY - root.rotation.y;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        root.rotation.y += yd * Math.min(1, dt * 12);
      }
    } else if (!store.isCharacterView) {
      liveSportGymState.gripReady = false;
      root.rotation.order = 'YXZ';
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      mirrorYawInitializedRef.current = false;

      const isGrabbedByStaff = store.shopliftPhase === 'grabbed';
      const isYankingOrPickup =
        (liveCombatBus.attackMove === 'yank' || liveCombatBus.attackMove === 'pickup') &&
        performance.now() - liveCombatBus.attackStartedAtMs < liveCombatBus.attackDurationMs;

      if (isGrabbedByStaff) {
        moving = false;
        // Turn gently to face the shop staff holding the player's bags
        const sdx = liveCombatBus.shopliftStaffX - root.position.x;
        const sdz = liveCombatBus.shopliftStaffZ - root.position.z;
        if (Math.hypot(sdx, sdz) > 0.08) {
          const faceStaffYaw = Math.atan2(sdx, sdz);
          let diff = faceStaffYaw - root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          root.rotation.y += diff * Math.min(1, dt * 10);
        }
      } else if (isYankingOrPickup) {
        moving = false;
      } else if (store.winMartCheckoutPhase !== 'idle') {
        moving = false;
        const activeLane = getActiveWinMartCheckoutLane();
        const targetX =
          store.winMartCheckoutPhase === 'ready_pickup'
            ? activeLane.pickupSpotWorldX
            : activeLane.frontSpotWorldX;
        const targetZ =
          store.winMartCheckoutPhase === 'ready_pickup'
            ? activeLane.pickupSpotWorldZ
            : activeLane.frontSpotWorldZ;
        root.position.x = THREE.MathUtils.lerp(root.position.x, targetX, Math.min(1, dt * 7));
        root.position.z = THREE.MathUtils.lerp(root.position.z, targetZ, Math.min(1, dt * 7));
        let yawDiff = activeLane.facingCounterWorldYaw - root.rotation.y;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        root.rotation.y += yawDiff * Math.min(1, dt * 10);
      } else if (store.winMartFetchCarrier !== null || store.mirrorAutoWalkTarget !== null) {
        // Shared natural-footstep auto-walk (1.78 m/s normal stepping gait â€” NEVER flying/gliding!)
        const keys = keysRef.current;
        const manualMag = Math.hypot(
          store.moveInput.x + (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
          store.moveInput.y + (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0)
        );
        const onFootNow = !isCarActive && !isRidingScooter && store.activeSportGear === 'none';

        // Sub-stepped Floor 1 collision + obstacle-tangent bypass + 1:1 footstep stride phase update
        const stepNormalFootstepAutoWalk = (steerWX: number, steerWZ: number) => {
          const prevX = root.position.x;
          const prevZ = root.position.z;
          const dx = steerWX - prevX;
          const dz = steerWZ - prevZ;
          const dLen = Math.hypot(dx, dz) || 1;
          const walkSpeed = 1.78;
          const step = Math.min(dLen, walkSpeed * dt);

          const tryMoveDir = (dirX: number, dirZ: number): [number, number] => {
            const subSteps = Math.max(1, Math.min(4, Math.ceil(step / 0.11)));
            let cx = prevX;
            let cz = prevZ;
            const sx = (dirX * step) / subSteps;
            const sz = (dirZ * step) / subSteps;
            for (let sIdx = 0; sIdx < subSteps; sIdx++) {
              const [colX, colZ] = resolvePlayerCollision(cx + sx, cz + sz, 0.34);
              [cx, cz] = resolvePlayerAgainstCar(colX, colZ, 0.34);
            }
            return [cx, cz];
          };

          const baseDirX = dx / dLen;
          const baseDirZ = dz / dLen;
          let [resX, resZ] = tryMoveDir(baseDirX, baseDirZ);
          let actualDist = Math.hypot(resX - prevX, resZ - prevZ);

          // Smoothly walk AROUND shelves, display tables, or racks if straight path is obstructed
          if (actualDist < step * 0.48 && dLen > 0.32) {
            const baseAngle = Math.atan2(baseDirX, baseDirZ);
            const pref = autoWalkBypassRef.current.side;
            const candidateOffsets = [pref * 1.15, -pref * 1.15, pref * 1.52, -pref * 1.52];
            let bestX = resX;
            let bestZ = resZ;
            let bestScore = -Infinity;
            let chosenSide = pref;
            for (let cIdx = 0; cIdx < candidateOffsets.length; cIdx++) {
              const ang = baseAngle + candidateOffsets[cIdx];
              const [candX, candZ] = tryMoveDir(Math.sin(ang), Math.cos(ang));
              const moved = Math.hypot(candX - prevX, candZ - prevZ);
              if (moved > step * 0.38) {
                const remDist = Math.hypot(steerWX - candX, steerWZ - candZ);
                const sameSideBonus = Math.sign(candidateOffsets[cIdx]) === pref ? 0.08 : 0;
                const score = moved - (remDist - dLen) * 0.55 + sameSideBonus;
                if (score > bestScore) {
                  bestScore = score;
                  bestX = candX;
                  bestZ = candZ;
                  chosenSide = (Math.sign(candidateOffsets[cIdx]) || 1) as 1 | -1;
                }
              }
            }
            if (bestScore > -Infinity) {
              resX = bestX;
              resZ = bestZ;
              actualDist = Math.hypot(resX - prevX, resZ - prevZ);
              autoWalkBypassRef.current.side = chosenSide;
            }
          }

          root.position.x = resX;
          root.position.z = resZ;

          const travelDx = resX - prevX;
          const travelDz = resZ - prevZ;
          const desiredYaw =
            actualDist > 0.003 ? Math.atan2(travelDx, travelDz) : Math.atan2(dx, dz);
          let yd = desiredYaw - root.rotation.y;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          root.rotation.y += yd * Math.min(1, dt * 10);

          // Advance real walking leg-swing phase & play alternating footstep sounds!
          const phaseDelta = actualDist > 1e-4 ? (actualDist / 0.50) * Math.PI : dt * 3.5;
          anim.walkPhase += phaseDelta;
          const curStepIdx = Math.floor((anim.walkPhase + 0.32) / Math.PI);
          if (curStepIdx > anim.lastStepIndex) {
            anim.lastStepIndex = curStepIdx;
            if (useGameStore.getState().activeSportGear === 'none') { soundManager.playFootstep(curStepIdx % 2 === 0, false); }
          }
          moving = true;
          return actualDist;
        };

        if (!onFootNow || manualMag > 0.15) {
          winMartFetchRef.current.pulling = false;
          winMartFetchRef.current.pullTimer = 0;
          autoWalkBypassRef.current.stuckTime = 0;
          if (store.winMartFetchCarrier !== null) store.cancelFetchingWinMartCarrier();
          if (store.mirrorAutoWalkTarget !== null) store.cancelMirrorAutoWalk();
        } else if (store.winMartFetchCarrier !== null) {
          const fetchKind = store.winMartFetchCarrier;
          const target = WINMART_CARRIER_PICKUP_TARGETS[fetchKind];
          const [curLX, curLZ] = winmartWorldToLocal(root.position.x, root.position.z);

          // Route cleanly around checkout lanes / bay corral so she never snags on a counter
          let steerWX = target.standWorldX;
          let steerWZ = target.standWorldZ;
          if (!winMartFetchRef.current.pulling) {
            if (curLX < 4.35 && curLZ > 11.75) {
              const [wx, wz] = winmartLocalToWorld(5.45, Math.max(14.9, curLZ));
              steerWX = wx;
              steerWZ = wz;
            } else if (curLX < 4.35 && curLZ <= 11.75) {
              const [wx, wz] = winmartLocalToWorld(6.75, 10.25);
              steerWX = wx;
              steerWZ = wz;
            } else if (curLX >= 4.35 && curLZ < 11.55) {
              const [wx, wz] = winmartLocalToWorld(6.85, 12.18);
              steerWX = wx;
              steerWZ = wz;
            }
          }

          const distToFinal = Math.hypot(
            target.standWorldX - root.position.x,
            target.standWorldZ - root.position.z
          );

          if (!winMartFetchRef.current.pulling && distToFinal > 0.30) {
            stepNormalFootstepAutoWalk(steerWX, steerWZ);
          } else {
            // Reached the cart/basket rack! Face the bay, reach out & step back pulling cart/basket out
            winMartFetchRef.current.pulling = true;
            winMartFetchRef.current.pullTimer += dt;
            let yd = target.facingYaw - root.rotation.y;
            while (yd > Math.PI) yd -= Math.PI * 2;
            while (yd < -Math.PI) yd += Math.PI * 2;
            root.rotation.y += yd * Math.min(1, dt * 11);

            const p = Math.min(1, winMartFetchRef.current.pullTimer / 0.56);
            if (p > 0.42) {
              const backX = -Math.sin(target.facingYaw) * 0.42 * dt;
              const backZ = -Math.cos(target.facingYaw) * 0.42 * dt;
              const [colX, colZ] = resolvePlayerCollision(root.position.x + backX, root.position.z + backZ, 0.34);
              const stepBackDist = Math.hypot(colX - root.position.x, colZ - root.position.z);
              root.position.x = colX;
              root.position.z = colZ;
              anim.walkPhase += (stepBackDist / 0.50) * Math.PI;
              moving = true;
            } else {
              moving = false;
            }
            if (p >= 1) {
              winMartFetchRef.current.pulling = false;
              winMartFetchRef.current.pullTimer = 0;
              autoWalkBypassRef.current.stuckTime = 0;
              root.rotation.y = target.facingYaw + Math.PI;
              soundManager.playKeyPickup();
              store.setWinMartCarrier(fetchKind);
            }
          }
        } else if (store.mirrorAutoWalkTarget !== null) {
          // Normal-footstep walk to shop mirror / Sport mirror after pressing "Thá»­ Ä‘á»“"
          const mw = store.mirrorAutoWalkTarget;
          let steerWX = mw.x;
          let steerWZ = mw.z;

          if (mw.kind === 'retail') {
            const shopCfg = getShopConfig(mw.shopId);
            const b = shopCfg.bounds;
            const px = root.position.x;
            const pz = root.position.z;
            const insideTargetShop =
              px >= b.minX - 0.35 &&
              px <= b.maxX + 0.35 &&
              pz >= b.minZ - 0.35 &&
              pz <= b.maxZ + 0.35;

            if (!insideTargetShop) {
              // Special case: walking from Ã” 7 Watch Boutique (X 13..28, Z -28..-13) out its South opening to Ã” 8 Kim Dung
              if (px >= 12.6 && px <= 28.4 && pz >= -28.4 && pz < -12.4 && mw.shopId === 'sports') {
                steerWX = 20.5;
                steerWZ = -11.3;
              } else {
                const openCorridorZ = b.maxZ < 0 ? b.maxZ + 1.35 : b.minZ - 1.35;
                const entryDoorX = THREE.MathUtils.clamp(mw.x, b.minX + 2.4, b.maxX - 2.4);
                if (Math.hypot(px - entryDoorX, pz - openCorridorZ) > 1.45) {
                  steerWX = entryDoorX;
                  steerWZ = openCorridorZ;
                }
              }
            }
          }

          const distToMirror = Math.hypot(mw.x - root.position.x, mw.z - root.position.z);
          if (distToMirror > 0.32 && autoWalkBypassRef.current.stuckTime < 4.5) {
            const movedDist = stepNormalFootstepAutoWalk(steerWX, steerWZ);
            if (movedDist < 0.18 * dt) {
              autoWalkBypassRef.current.stuckTime += dt;
            } else {
              autoWalkBypassRef.current.stuckTime = Math.max(0, autoWalkBypassRef.current.stuckTime - dt * 0.5);
            }
          } else {
            moving = false;
            autoWalkBypassRef.current.stuckTime = 0;
            if (mw.kind === 'sport') {
              store.enterSportMirrorMode();
            } else {
              store.setMirrorMode(true, mw.shopId);
            }
          }
        }
      } else if (liveEscalatorState.riding !== null) {
        // Automatic Moving Escalator Glide (zero button required â€” step on to ride up or down!)
        moving = false;
        const stepSpeed = ESCALATOR_SPEC.speed; // 1:1 locked to moving bright horizontal treads!
        if (liveEscalatorState.riding === 'up') {
          liveEscalatorState.progress = Math.min(1, liveEscalatorState.progress + dt * stepSpeed);
          const u = liveEscalatorState.progress;
          root.position.x = THREE.MathUtils.lerp(ESCALATOR_SPEC.startX, ESCALATOR_SPEC.endX, u) + 0.04;
          // Stand cleanly ON TOP of the moving metal escalator steps (never sunken into the truss!)
          root.position.y = ESCALATOR_SPEC.treadTopBaseY + u * ESCALATOR_SPEC.riseY;
          root.position.z = THREE.MathUtils.lerp(root.position.z, ESCALATOR_SPEC.upTrackZ, Math.min(1, dt * 8));
          let yd = Math.PI / 2 - root.rotation.y;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          root.rotation.y += yd * Math.min(1, dt * 10);
          floorBaseYRef.current = root.position.y;
          if (u >= 1) {
            liveEscalatorState.riding = null;
            liveEscalatorState.cooldownUntilMs = performance.now() + 1800;
            root.position.set(ESCALATOR_SPEC.endX + 1.05, FLOOR2_DECK_Y, ESCALATOR_SPEC.upTrackZ);
            floorBaseYRef.current = FLOOR2_DECK_Y;
            notifyEscalatorState();
          }
        } else {
          liveEscalatorState.progress = Math.max(0, liveEscalatorState.progress - dt * stepSpeed);
          const u = liveEscalatorState.progress;
          root.position.x = THREE.MathUtils.lerp(ESCALATOR_SPEC.startX, ESCALATOR_SPEC.endX, u) + 0.04;
          root.position.y = ESCALATOR_SPEC.treadTopBaseY + u * ESCALATOR_SPEC.riseY;
          root.position.z = THREE.MathUtils.lerp(root.position.z, ESCALATOR_SPEC.downTrackZ, Math.min(1, dt * 8));
          let yd = -Math.PI / 2 - root.rotation.y;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          root.rotation.y += yd * Math.min(1, dt * 10);
          floorBaseYRef.current = root.position.y;
          if (u <= 0) {
            liveEscalatorState.riding = null;
            liveEscalatorState.cooldownUntilMs = performance.now() + 1800;
            root.position.set(ESCALATOR_SPEC.startX - 1.25, 0, ESCALATOR_SPEC.downTrackZ);
            floorBaseYRef.current = 0;
            notifyEscalatorState();
          }
        }
      } else if (store.activeSportGear === 'patin' || store.activeSportGear === 'kick_scooter') {
        // High-speed Roller Skates ("Giáº§y trÆ°á»£t Patin") & Youth Kick Scooter ("Xe Scooter")
        // Controlled with the exact same omnidirectional walking joystick: pulling backward smoothly turns
        // BOTH the character and the scooter/skates around in the travel direction!
        const keys = keysRef.current;
        const isKickScooter = store.activeSportGear === 'kick_scooter';
        const maxFwd = isKickScooter
          ? SPORT_GEAR_PHYSICS.scooterMaxForward
          : SPORT_GEAR_PHYSICS.patinMaxForward;

        let inputX = store.moveInput.x;
        let inputY = store.moveInput.y;
        if (keys.KeyA || keys.ArrowLeft) inputX -= 1;
        if (keys.KeyD || keys.ArrowRight) inputX += 1;
        if (keys.KeyW || keys.ArrowUp) inputY += 1;
        if (keys.KeyS || keys.ArrowDown) inputY -= 1;

        const mag = Math.hypot(inputX, inputY);
        const hasInput = mag > 0.06;

        let spd = Math.max(0, liveSportGearState.speed);
        let moveDirX = Math.sin(root.rotation.y);
        let moveDirZ = Math.cos(root.rotation.y);
        let turnDelta = 0;

        if (hasInput) {
          const clampedMag = Math.min(1, mag);
          const nx = inputX / mag;
          const ny = inputY / mag;

          const sinYaw = Math.sin(store.cameraYaw);
          const cosYaw = Math.cos(store.cameraYaw);
          const worldDirX = nx * cosYaw - ny * sinYaw;
          const worldDirZ = -nx * sinYaw - ny * cosYaw;

          const desiredRotY = Math.atan2(worldDirX, worldDirZ);
          let diff = desiredRotY - root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          turnDelta = THREE.MathUtils.clamp(diff, -1, 1);

          // Rotate root smoothly so both character & kick scooter / patin turn around together
          root.rotation.y += diff * Math.min(1, dt * 11.5);

          const targetSpeed = maxFwd * clampedMag;
          if (spd < targetSpeed) {
            spd = Math.min(targetSpeed, spd + SPORT_GEAR_PHYSICS.accel * 1.15 * dt);
          } else {
            spd = Math.max(targetSpeed, spd - SPORT_GEAR_PHYSICS.brakeDecel * 0.85 * dt);
          }

          moveDirX = worldDirX;
          moveDirZ = worldDirZ;
        } else {
          // Smooth low-friction gliding coast to a stop
          if (spd <= SPORT_GEAR_PHYSICS.coastDrag * dt) {
            spd = 0;
          } else {
            spd -= SPORT_GEAR_PHYSICS.coastDrag * dt;
          }
        }
        liveSportGearState.speed = spd;

        liveSportGearState.steerAngle = THREE.MathUtils.lerp(
          liveSportGearState.steerAngle,
          turnDelta * 0.44,
          Math.min(1, dt * 12)
        );
        liveSportGearState.leanAngle = THREE.MathUtils.lerp(
          liveSportGearState.leanAngle,
          turnDelta * Math.min(1, spd / 5.0) * 0.22,
          Math.min(1, dt * 10)
        );

        const isPlayerInCabinA =
          liveVillaState.activeApartmentCode === null &&
          isPointInsideElevatorCabinA(root.position.x, root.position.z);
        const inVillaNow = liveVillaState.activeApartmentCode !== null;
        const onFloor4 = !inVillaNow && floorBaseYRef.current > 12.0;
        const onFloor2 = !inVillaNow && !onFloor4 && floorBaseYRef.current > 2.5;
        if (isPlayerInCabinA) {
          floorBaseYRef.current = liveElevatorState.cabinY;
          root.position.y = liveElevatorState.cabinY;
        }

        const prevX = root.position.x;
        const prevZ = root.position.z;
        if (spd > 0.02) {
          const totalMoveX = moveDirX * spd * dt;
          const totalMoveZ = moveDirZ * spd * dt;
          const nextX = prevX + totalMoveX;
          const nextZ = prevZ + totalMoveZ;

          let resolvedX = prevX;
          let resolvedZ = prevZ;
          if (inVillaNow) {
            [resolvedX, resolvedZ] = resolveVillaWorldCollision(nextX, nextZ, 0.36);
          } else if (isPlayerInCabinA && liveElevatorState.doorOpen < 0.20) {
            resolvedX = Math.max(-20.32, Math.min(-16.68, nextX));
            resolvedZ = Math.max(
              ELEVATOR_CABIN_A_RECT.minZ + 0.24,
              Math.min(ELEVATOR_CABIN_A_RECT.maxZ - 0.24, nextZ)
            );
          } else if (onFloor4) {
            const allowCabinF4 =
              liveElevatorState.currentFloor === 4 && liveElevatorState.doorOpen > 0.20;
            [resolvedX, resolvedZ] = resolveFloor4Position(prevX, prevZ, nextX, nextZ, allowCabinF4);
          } else if (onFloor2) {
            const allowCabinF2 =
              liveElevatorState.currentFloor === 2 && liveElevatorState.doorOpen > 0.20;
            [resolvedX, resolvedZ] = resolveFloor2Position(prevX, prevZ, nextX, nextZ, allowCabinF2);
          } else {
            // Sub-step high-speed Patin / Scooter motion (<= 0.11m per step) so thin counters/planters can NEVER be tunneled!
            const gearRadius = isKickScooter ? 0.42 : 0.38;
            const subSteps = Math.max(1, Math.min(6, Math.ceil((spd * dt) / 0.11)));
            let cx = prevX;
            let cz = prevZ;
            const sx = totalMoveX / subSteps;
            const sz = totalMoveZ / subSteps;
            for (let sIdx = 0; sIdx < subSteps; sIdx++) {
              const [colX, colZ] = resolvePlayerCollision(cx + sx, cz + sz, gearRadius);
              [cx, cz] = resolvePlayerAgainstCar(colX, colZ, gearRadius);
            }
            resolvedX = cx;
            resolvedZ = cz;
          }

          root.position.x = resolvedX;
          root.position.z = resolvedZ;
          const actualDist = Math.hypot(resolvedX - prevX, resolvedZ - prevZ);
          if (actualDist < spd * dt * 0.28) {
            // Soft rebound damping on wall bump
            liveSportGearState.speed *= 0.25;
          }
          liveSportGearState.wheelSpin += actualDist / 0.065;
          liveSportGearState.skatePhase += actualDist * 2.15;
        }

        // Periodic realistic Kick-Scooter floor push-off OR Intermittent Alternating Patin Push-and-Glide!
        let kickPushTriggered = false;
        let patinPushTriggered = false;
        if (isKickScooter) {
          liveSportGearState.patinPushProgress = 0;
          const prevKickProgress = liveSportGearState.kickProgress;
          if (liveSportGearState.kickProgress > 0) {
            liveSportGearState.kickProgress = Math.min(1, liveSportGearState.kickProgress + dt / 0.72);
            liveSportGearState.kickDipY = Math.sin(liveSportGearState.kickProgress * Math.PI) * 0.042;
            if (prevKickProgress < 0.28 && liveSportGearState.kickProgress >= 0.28) {
              kickPushTriggered = true;
            }
            if (liveSportGearState.kickProgress >= 1) {
              liveSportGearState.kickProgress = 0;
              liveSportGearState.kickDipY = 0;
              liveSportGearState.kickCycleCooldown = 2.0 + Math.random() * 1.4;
            }
          } else if (spd > 0.45 && hasInput) {
            liveSportGearState.kickCycleCooldown -= dt;
            if (liveSportGearState.kickCycleCooldown <= 0) {
              liveSportGearState.kickProgress = 0.001;
            }
          } else {
            liveSportGearState.kickDipY = THREE.MathUtils.damp(liveSportGearState.kickDipY, 0, 10, dt);
            liveSportGearState.kickCycleCooldown = Math.min(liveSportGearState.kickCycleCooldown, 0.9);
          }
        } else {
          // Patin: intermittent alternating single-leg push followed by smooth two-skate parallel coasting glide!
          liveSportGearState.kickProgress = 0;
          liveSportGearState.kickDipY = 0;
          const prevPatinPush = liveSportGearState.patinPushProgress;
          if (liveSportGearState.patinPushProgress > 0) {
            liveSportGearState.patinPushProgress = Math.min(
              1,
              liveSportGearState.patinPushProgress + dt / 0.64
            );
            if (prevPatinPush < 0.18 && liveSportGearState.patinPushProgress >= 0.18) {
              patinPushTriggered = true;
            }
            if (liveSportGearState.patinPushProgress >= 1) {
              liveSportGearState.patinPushProgress = 0;
              // Alternate to the other leg on the next push after 0.9s..1.65s of smooth two-skate coasting!
              liveSportGearState.patinPushFoot = liveSportGearState.patinPushFoot === 1 ? -1 : 1;
              liveSportGearState.patinPushCooldown = 0.92 + Math.random() * 0.72;
            }
          } else if (spd > 0.32 && hasInput) {
            liveSportGearState.patinPushCooldown -= dt;
            if (liveSportGearState.patinPushCooldown <= 0) {
              liveSportGearState.patinPushProgress = 0.001;
            }
          } else {
            liveSportGearState.patinPushCooldown = Math.min(liveSportGearState.patinPushCooldown, 0.35);
          }
        }

        soundManager.updateSportGearSound(
          store.activeSportGear,
          liveSportGearState.speed,
          turnDelta,
          liveSportGearState.skatePhase,
          hasInput,
          kickPushTriggered,
          patinPushTriggered
        );
        sportGearAudioActiveRef.current = true;

        moving = Math.abs(liveSportGearState.speed) > 0.14;
      } else {
        if (sportGearAudioActiveRef.current) {
          soundManager.stopSportGearSound();
          sportGearAudioActiveRef.current = false;
        }
        // Handle seamless apartment entry / exit / stand-up teleports
        if (liveVillaState.pendingTeleport) {
          const tp = liveVillaState.pendingTeleport;
          liveVillaState.pendingTeleport = null;
          floorBaseYRef.current = tp.worldY;
          root.position.set(tp.worldX, tp.worldY, tp.worldZ);
          root.rotation.y = Math.atan2(-Math.sin(tp.yaw), -Math.cos(tp.yaw));
          useGameStore.setState({ cameraYaw: tp.yaw });
          moving = false;
        }

        const keys = keysRef.current;
        let inputX = store.moveInput.x;
        let inputY = store.moveInput.y;

        if (keys.KeyA || keys.ArrowLeft) inputX -= 1;
        if (keys.KeyD || keys.ArrowRight) inputX += 1;
        if (keys.KeyW || keys.ArrowUp) inputY += 1;
        if (keys.KeyS || keys.ArrowDown) inputY -= 1;

        const mag = Math.hypot(inputX, inputY);
        if (
          seatedArcadeSeat ||
          liveVillaState.isLoadingApartment ||
          liveFloor2State.activeMount !== 'none'
        ) {
          moving = false;
        } else if (liveVillaState.posture && mag > 0.28) {
          liveVillaState.standUpFn?.();
          moving = false;
        } else {
          moving = !liveVillaState.posture && mag > 0.06;
        }

        const inVillaNow = liveVillaState.activeApartmentCode !== null;
        const isPlayerInCabinA =
          !inVillaNow && isPointInsideElevatorCabinA(root.position.x, root.position.z);
        const onFloor4 = !inVillaNow && floorBaseYRef.current > 12.0;
        const onFloor2 = !inVillaNow && !onFloor4 && floorBaseYRef.current > 2.5;

        if (inVillaNow) {
          floorBaseYRef.current = VILLA_STAGE_ORIGIN.y;
        } else if (isPlayerInCabinA) {
          floorBaseYRef.current = liveElevatorState.cabinY;
          root.position.y = liveElevatorState.cabinY;
        }

        if (moving) {
          const clampedMag = Math.min(1, mag);
          const nx = inputX / mag;
          const ny = inputY / mag;

          const sinYaw = Math.sin(store.cameraYaw);
          const cosYaw = Math.cos(store.cameraYaw);
          const worldDirX = nx * cosYaw - ny * sinYaw;
          const worldDirZ = -nx * sinYaw - ny * cosYaw;

          // Comfortable natural 1.78 m/s mall-walking speed locked 1:1 to physical stride length (ZERO floor sliding!)
          const speed = 1.78 * clampedMag;
          const prevX = root.position.x;
          const prevZ = root.position.z;
          const nextX = prevX + worldDirX * speed * dt;
          const nextZ = prevZ + worldDirZ * speed * dt;

          let resolvedX = prevX;
          let resolvedZ = prevZ;

          if (inVillaNow) {
            [resolvedX, resolvedZ] = resolveVillaWorldCollision(nextX, nextZ, 0.34);
          } else if (isPlayerInCabinA && liveElevatorState.doorOpen < 0.20) {
            // Keep player safely inside Cabin A while elevator doors are closed or cabin is moving!
            resolvedX = Math.max(-20.32, Math.min(-16.68, nextX));
            resolvedZ = Math.max(
              ELEVATOR_CABIN_A_RECT.minZ + 0.24,
              Math.min(ELEVATOR_CABIN_A_RECT.maxZ - 0.24, nextZ)
            );
          } else if (onFloor4) {
            const allowCabinF4 =
              liveElevatorState.currentFloor === 4 && liveElevatorState.doorOpen > 0.20;
            [resolvedX, resolvedZ] = resolveFloor4Position(prevX, prevZ, nextX, nextZ, allowCabinF4);
          } else if (onFloor2) {
            const allowCabinF2 =
              liveElevatorState.currentFloor === 2 && liveElevatorState.doorOpen > 0.20;
            [resolvedX, resolvedZ] = resolveFloor2Position(prevX, prevZ, nextX, nextZ, allowCabinF2);
          } else {
            const totalWalkX = worldDirX * speed * dt;
            const totalWalkZ = worldDirZ * speed * dt;
            const walkSubSteps = Math.max(1, Math.min(4, Math.ceil((speed * dt) / 0.11)));
            const hasPushedCart = store.isInsideShop && store.winMartCarrier === 'cart';
            const stepYaw = hasPushedCart ? Math.atan2(worldDirX, worldDirZ) : root.rotation.y;
            let cx = prevX;
            let cz = prevZ;
            for (let sIdx = 0; sIdx < walkSubSteps; sIdx++) {
              const nextStepX = cx + totalWalkX / walkSubSteps;
              const nextStepZ = cz + totalWalkZ / walkSubSteps;
              const [colX, colZ] = hasPushedCart
                ? resolveCartWalkCollision(nextStepX, nextStepZ, stepYaw)
                : resolvePlayerCollision(nextStepX, nextStepZ, 0.36);
              [cx, cz] = resolvePlayerAgainstCar(colX, colZ, 0.36);
            }
            resolvedX = cx;
            resolvedZ = cz;
          }

          root.position.x = resolvedX;
          root.position.z = resolvedZ;

          // Check auto-step onto UP Escalator (Floor 1) or DOWN Escalator (Floor 2)
          const nowEsc = performance.now();
          if (!inVillaNow && !onFloor4 && nowEsc > liveEscalatorState.cooldownUntilMs) {
            if (
              !onFloor2 &&
              resolvedX >= 18.45 &&
              resolvedX <= 20.15 &&
              resolvedZ >= -2.02 &&
              resolvedZ <= -0.26
            ) {
              liveEscalatorState.riding = 'up';
              liveEscalatorState.progress = snapEscalatorProgressToBrightTread('up', 0.03);
            } else if (
              onFloor2 &&
              resolvedX >= 28.9 &&
              resolvedX <= 30.8 &&
              resolvedZ >= 0.24 &&
              resolvedZ <= 2.02
            ) {
              liveEscalatorState.riding = 'down';
              liveEscalatorState.progress = snapEscalatorProgressToBrightTread('down', 0.97);
            }
          }

          const desiredRotY = Math.atan2(worldDirX, worldDirZ);
          let diff = desiredRotY - root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          root.rotation.y += diff * Math.min(1, dt * 10);
          if (store.isInsideShop && store.winMartCarrier === 'cart') {
            const [safeCX, safeCZ] = resolveCartWalkCollision(
              root.position.x,
              root.position.z,
              root.rotation.y
            );
            root.position.x = safeCX;
            root.position.z = safeCZ;
          }

          // Lock stride phase strictly to actual meters traveled across tiles (0.50 m per step = 0% foot slip!)
          const actualDist = Math.hypot(resolvedX - prevX, resolvedZ - prevZ);
          const phaseDelta = actualDist > 1e-4 ? (actualDist / 0.50) * Math.PI : dt * 3.8 * clampedMag;
          anim.walkPhase += phaseDelta;

          const curStepIdx = Math.floor((anim.walkPhase + 0.32) / Math.PI);
          if (curStepIdx > anim.lastStepIndex) {
            anim.lastStepIndex = curStepIdx;
            if (useGameStore.getState().activeSportGear === 'none') { soundManager.playFootstep(curStepIdx % 2 === 0, false); }
          }
        }
      }
    }

    // Smooth inertia ramp between walking and standing
    anim.walkWeight = THREE.MathUtils.lerp(anim.walkWeight, moving ? 1 : 0, Math.min(1, dt * 7.5));
    const w = anim.walkWeight;
    const idleW = 1 - w;

    const isInRestroomToilet = liveRestroomState.toiletSession.active;
    const isInsideElevatorNow =
      !isCarActive &&
      !isRidingScooter &&
      !isSeatedMassage &&
      !isSeatedCafe &&
      !isSeatedBakery &&
      !isSeatedFountain &&
      !isSeatedBbq &&
      !isSeatedSalonNow &&
      !isInRestroomToilet &&
      isPointInsideElevatorCabinA(root.position.x, root.position.z);

    // True inverted-pendulum vertical stride bob (NEVER overwrites seated poses, stand-up transition, restroom toilet, elevator, or escalator!)
    if (
      !isSeatedMassage &&
      !isSeatedCafe &&
      !isSeatedBakery &&
      !isSeatedFountain &&
      !isSeatedBbq &&
      !isSeatedSalonNow &&
      !seatedArcadeSeat &&
      !isInRestroomToilet &&
      !standUpAnimRef.current.active &&
      !isCarActive &&
      !isRidingScooter &&
      !store.isSportMirrorMode &&
      store.activeSportGymActivity === 'none' &&
      !liveVillaState.posture &&
      liveEscalatorState.riding === null &&
      !isInsideElevatorNow &&
      liveFloor2State.activeMount === 'none'
    ) {
      const gearBounce =
        store.activeSportGear === 'kick_scooter'
          ? -liveSportGearState.kickDipY
          : store.activeSportGear === 'patin'
            ? -Math.sin(liveSportGearState.patinPushProgress * Math.PI) * 0.024
            : w * (-0.011 + 0.015 * Math.cos(anim.walkPhase * 2));
      const walkBounce = floorBaseYRef.current + gearBounce;
      root.position.y = THREE.MathUtils.lerp(root.position.y, walkBounce, Math.min(1, dt * 18));
    } else if (isInsideElevatorNow) {
      floorBaseYRef.current = liveElevatorState.cabinY;
      root.position.y = liveElevatorState.cabinY;
    }

    // Stream live 60/120 Hz player position to MallCameraRig with zero Zustand/React overhead
    livePlayerTransform.x = root.position.x;
    livePlayerTransform.y =
      isSeatedMassage ||
      isSeatedCafe ||
      isSeatedBakery ||
      isSeatedFountain ||
      isSeatedBbq ||
      isSeatedSalonNow ||
      Boolean(seatedArcadeSeat) ||
      isInRestroomToilet ||
      isCarActive ||
      isRidingScooter
        ? floorBaseYRef.current
        : root.position.y;
    livePlayerTransform.z = root.position.z;
    livePlayerTransform.rotY = root.rotation.y;

    // Background music disabled per user request (interactive SFX & NPC voices only)

    // =========================================================================
    // 2. IDLE & MIRROR / ITEM-INSPECTION GESTURE SCHEDULER
    //    Heavily favors relaxed hanging arm & hand resting across belly;
    //    keeps hair-touching rare and subtle.
    // =========================================================================
    const nowMsForGesture = performance.now();
    const isInspectingItem = Boolean(store.expressionCue && store.expressionCue.until > nowMsForGesture);
    const isAdmiringInMirror = Boolean(store.isMirrorMode);
    const enteredMirrorNow = isAdmiringInMirror && !prevMirrorModeRef.current;
    const exitedMirrorNow = !isAdmiringInMirror && prevMirrorModeRef.current;
    prevMirrorModeRef.current = isAdmiringInMirror;

    if (exitedMirrorNow) {
      anim.gesture = 'contrapposto_l';
      anim.nextGestureAt = t + 3.5;
    }

    if (!moving && (enteredMirrorNow || t >= anim.nextGestureAt)) {
      if (isAdmiringInMirror) {
        // Gentle, natural low/waist-level mirror gestures â€” NEVER raising arms high!
        const mirrorPool: Array<[IdleGestureKind, number]> = [
          ['mirror_pose', 0.28],
          ['mirror_waist_clasp', 0.24],
          ['mirror_hip_r', 0.20],
          ['mirror_soft_turn_l', 0.16],
          ['mirror_hip_both', 0.12]
        ];
        const filtered = mirrorPool.filter(([g]) => g !== anim.gesture);
        anim.gesture = pickWeightedGesture(filtered.length > 0 ? filtered : mirrorPool);
        anim.mirrorVarA = (Math.random() - 0.5) * 2;
        anim.mirrorVarB = (Math.random() - 0.5) * 2;
        anim.nextGestureAt = t + 3.8 + Math.random() * 2.8;
      } else if (isInspectingItem) {
        anim.gesture = pickWeightedGesture([
          ['rest_belly', 0.30],
          ['check_watch', 0.18],
          ['contrapposto_l', 0.22],
          ['contrapposto_r', 0.16],
          ['look_curious', 0.10],
          ['ponder_chin', 0.04]
        ]);
        anim.nextGestureAt = t + 4.4 + Math.random() * 3.0;
      } else {
        // Default relaxed standing: arm hanging naturally at side or resting gently across belly
        anim.gesture = pickWeightedGesture([
          ['contrapposto_l', 0.24],
          ['contrapposto_r', 0.22],
          ['rest_belly', 0.28],
          ['check_watch', 0.16],
          ['look_curious', 0.07],
          ['ponder_chin', 0.03]
        ]);
        anim.nextGestureAt = t + 4.4 + Math.random() * 3.0;
      }
    }
    anim.gesturePhase += dt;

    // =========================================================================
    // 3. GROUNDED FEMININE GAIT + GOLD-CHAIN HANDBAG HOLD + NATURAL SIDE ARM SWING
    // =========================================================================
    const rig = rigMapRef.current;
    if (Object.keys(rig).length > 0) {
      const ph = anim.walkPhase;
      const hasBag = !isAdmiringInMirror && store.purchasedItems.length > 0;
      const breathe = Math.sin(t * 1.9);
      const slowWave = Math.sin(t * 1.15);

      // --- High-Knee, High-Foot-Clearance 4-Directional Grounded Walk Cycle ---
      // Phase convention (ph increases as character walks forward):
      //   ph = -pi/2 (-1.57): Toe-off (rear push-off)
      //   ph in (-pi/2, +pi/2): FORWARD SWING PHASE (cos(ph) > 0 â€” knee lifts high in front & foot clears floor by ~15cm!)
      //   ph = +pi/2 (+1.57): Heel-strike (front landing)
      //   ph in (+pi/2, +3pi/2): GROUNDED STANCE PHASE (cos(ph) < 0 â€” straight supporting leg glides body forward!)
      const phL = ph;
      const phR = ph + Math.PI;

      const computeLegKinematics = (p: number, sideSign: number) => {
        const s = Math.sin(p);
        const c = Math.cos(p);
        // Forward swing factor (0 during grounded stance, peaks at 1.0 during forward leg swing!)
        const swingBell = Math.max(0, c);
        const highKneeBoost = Math.pow(Math.max(0, Math.cos(p - 0.32)), 1.35);

        // High forward thigh/knee lift (-0.72 rad / ~41 deg forward knee lift vs +0.36 rad rear extension â€” clearly visible from all 4 directions!)
        const thighPitch = -(0.51 * s + 0.25 * highKneeBoost) + 0.08;
        const thighRoll = sideSign * (-0.022 - 0.018 * swingBell);

        // High swing-phase knee flexion (+1.26 rad / ~72 deg peaking during forward swing so foot & 5cm Crocs lift ~18cm clear off floor!)
        const swingKnee = Math.pow(Math.max(0, Math.cos(p + 0.08)), 1.18) * 1.26;
        // Subtle 0.10 rad soft knee cushion right after heel-strike (p ~ +1.85 rad)
        const landingCushion = Math.pow(Math.max(0, Math.sin(p - 0.35) * Math.max(0, -c)), 1.2) * 0.12;
        const calfPitch = swingKnee + landingCushion;

        // Coordinated ankle pitch: lifts toe cleanly during mid-swing (-0.34) + crisp toes-up heel-strike (-0.22 at p=+pi/2) + firm toe-off (+0.28 at p=-pi/2)
        const swingDorsi = -0.34 * Math.pow(swingBell, 1.08);
        const heelStrikeDorsi = -0.20 * Math.pow(Math.max(0, Math.sin(p)), 2.2);
        const toeOffPlantar = 0.28 * Math.pow(Math.max(0, -Math.sin(p)), 1.8);
        const footPitch = swingDorsi + heelStrikeDorsi + toeOffPlantar;

        return { thighPitch, thighRoll, calfPitch, footPitch };
      };

      const legL = computeLegKinematics(phL, 1);
      const legR = computeLegKinematics(phR, -1);
      const sinL = Math.sin(phL);
      const walkThighPitchL = legL.thighPitch;
      const walkThighRollL = legL.thighRoll;
      const walkCalfPitchL = legL.calfPitch;
      const walkFootPitchL = legL.footPitch;

      const walkThighPitchR = legR.thighPitch;
      const walkThighRollR = legR.thighRoll;
      const walkCalfPitchR = legR.calfPitch;
      const walkFootPitchR = legR.footPitch;

      // Natural feminine pelvic weight transfer & upper-body counter-rotation
      const walkPelvisRoll = 0.058 * sinL;
      const walkPelvisYaw = 0.078 * sinL;
      const walkSpineRoll = -0.036 * sinL;
      const walkSpineYaw = -0.056 * sinL;

      // Free Left Arm (+X, non-phone hand): when carrying shopping bags, keep arm straight down along body gripping the handle!
      const armLagL = Math.sin(ph + Math.PI - 0.22);
      const walkArmPitchL = hasBag ? -0.02 - 0.05 * armLagL : -0.26 * armLagL;
      const walkElbowPitchL = hasBag ? -0.04 : -0.10 - 0.18 * Math.max(0, armLagL);

      // --- Idle & Browsing Gesture Targets ---
      let idlePelvisRoll = 0;
      let idlePelvisYaw = 0;
      const idleSpinePitch = breathe * 0.003;
      let idleSpineYaw = 0;
      let idleSpineRoll = 0;
      let idleHeadPitch = breathe * 0.01;
      let idleHeadYaw = 0;
      let idleHeadRoll = 0;
      let idleThighPitchL = 0;
      let idleThighPitchR = 0;
      let idleCalfPitchL = 0;
      let idleCalfPitchR = 0;
      let idleArmPitchL = 0;
      let idleArmYawL = 0;
      let idleArmRollL = 0.02;
      let idleElbowPitchL = -0.06;
      let idleElbowRollL = 0;
      let idleHandPitchL = 0;
      let idleHandRollL = 0;

      // Free Right Arm targets (active during Mirror Mode when hands carry nothing!)
      let mirrorArmPitchR = -0.04;
      let mirrorArmYawR = 0.04;
      let mirrorArmRollR = -0.045;
      let mirrorElbowPitchR = -0.10;
      let mirrorElbowRollR = 0;
      let mirrorHandPitchR = 0;
      let mirrorHandYawR = 0;
      let mirrorHandRollR = 0;

      const idleGesture = store.isCharacterView ? null : anim.gesture;
      switch (idleGesture) {
        case 'contrapposto_l':
          // Left arm hangs naturally relaxed straight along hip
          idlePelvisRoll = 0.025;
          idleSpineRoll = -0.018;
          idleThighPitchR = -0.007;
          idleCalfPitchR = 0.014;
          idleHeadYaw = slowWave * 0.055;
          idleHeadRoll = -0.028;
          idleArmRollL = 0.015;
          idleElbowPitchL = -0.05;
          break;
        case 'contrapposto_r':
          // Left arm hangs naturally relaxed straight along hip
          idlePelvisRoll = -0.025;
          idleSpineRoll = 0.018;
          idleThighPitchL = -0.007;
          idleCalfPitchL = 0.014;
          idleHeadYaw = -slowWave * 0.055;
          idleHeadRoll = 0.028;
          idleArmRollL = 0.015;
          idleElbowPitchL = -0.05;
          break;
        case 'rest_belly':
          // Left forearm gracefully bent horizontally across belly/lower waist with clean upper-arm clearance outside shirt
          idlePelvisRoll = 0.020;
          idleSpineRoll = -0.014;
          idleHeadYaw = slowWave * 0.05;
          idleHeadRoll = -0.02;
          if (!hasBag) {
            idleArmPitchL = -0.16;
            idleArmYawL = -0.36;
            idleArmRollL = 0.12;
            idleElbowPitchL = -1.04;
            idleHandPitchL = 0.06;
          }
          break;
        case 'check_watch':
          // Soft variation resting left hand gently across mid-belly/waist with clean upper-arm clearance
          if (!hasBag) {
            idleArmPitchL = -0.22;
            idleArmYawL = -0.32;
            idleArmRollL = 0.10;
            idleElbowPitchL = -0.92;
            idleHandPitchL = 0.08;
          }
          idleHeadPitch = 0.035;
          idleHeadYaw = 0.08;
          idleHeadRoll = 0.025;
          break;
        case 'look_curious':
          // Curious head glance with left arm relaxed near lower side/waist
          idlePelvisRoll = 0.022;
          idleSpineYaw = slowWave * 0.065;
          idleHeadYaw = Math.sin(t * 0.95) * 0.20;
          idleHeadRoll = Math.cos(t * 0.85) * 0.048;
          idleHeadPitch = -0.025 + breathe * 0.012;
          if (!hasBag) {
            idleArmPitchL = -0.16;
            idleArmYawL = -0.22;
            idleElbowPitchL = -0.36;
            idleHandPitchL = 0.04;
          }
          break;
        case 'ponder_chin':
          // Rare, gentle hair-tuck / chin brush (only when left hand is free)
          idlePelvisRoll = 0.030;
          idleSpineRoll = -0.022;
          idleThighPitchR = -0.012;
          idleCalfPitchR = 0.024;
          if (!hasBag) {
            idleArmPitchL = -0.84;
            idleArmRollL = 0.68;
            idleArmYawL = -0.26;
            idleElbowPitchL = -1.42;
            idleElbowRollL = -0.66;
            idleHandPitchL = 0.16;
            idleHandRollL = -0.10;
          }
          idleHeadRoll = 0.065;
          idleHeadYaw = 0.08 + slowWave * 0.035;
          idleHeadPitch = 0.025;
          break;
        case 'mirror_hip_r': {
          // Gentle, modest right hand lightly resting near outer waist (low & relaxed, never flared wide!)
          const mvA = anim.mirrorVarA;
          const mvB = anim.mirrorVarB;
          idlePelvisRoll = -0.024 + mvA * 0.008;
          idleSpineRoll = 0.016 - mvA * 0.005;
          idlePelvisYaw = 0.05 + slowWave * 0.032;
          idleSpineYaw = -0.025;
          idleHeadYaw = -0.035 + slowWave * 0.038 + mvB * 0.025;
          idleHeadRoll = 0.028;
          idleArmPitchL = -0.05 + slowWave * 0.035;
          idleArmRollL = 0.065;
          idleElbowPitchL = -0.18 - Math.abs(mvA) * 0.06;
          mirrorArmPitchR = 0.05 + breathe * 0.012 + mvB * 0.03;
          mirrorArmYawR = 0.14;
          mirrorArmRollR = -0.26 - mvA * 0.04;
          mirrorElbowPitchR = -0.34 + slowWave * 0.04;
          mirrorElbowRollR = 0.54;
          mirrorHandPitchR = 0.08;
          mirrorHandRollR = -0.14;
          break;
        }
        case 'mirror_hip_both': {
          // Soft, poised low-waist framing stance (calm elbows, never high or rigid!)
          const mvA = anim.mirrorVarA;
          const mvB = anim.mirrorVarB;
          idlePelvisRoll = slowWave * 0.022;
          idleSpineRoll = -slowWave * 0.014;
          idleHeadYaw = slowWave * 0.045 + mvA * 0.03;
          idleHeadRoll = -0.024 * slowWave;
          idleArmPitchL = 0.04 + breathe * 0.012 + mvB * 0.025;
          idleArmYawL = -0.12;
          idleArmRollL = 0.24;
          idleElbowPitchL = -0.32 + slowWave * 0.03;
          idleElbowRollL = -0.50;
          idleHandPitchL = 0.08;
          idleHandRollL = 0.14;
          mirrorArmPitchR = 0.04 + breathe * 0.012 - mvB * 0.025;
          mirrorArmYawR = 0.12;
          mirrorArmRollR = -0.24;
          mirrorElbowPitchR = -0.32 - slowWave * 0.03;
          mirrorElbowRollR = 0.50;
          mirrorHandPitchR = 0.08;
          mirrorHandRollR = -0.14;
          break;
        }
        case 'mirror_waist_clasp': {
          // Gentle, feminine forearms loosely resting forward at lower-belly/waist height
          const mvA = anim.mirrorVarA;
          const mvB = anim.mirrorVarB;
          idlePelvisRoll = 0.018 * mvA;
          idleSpineRoll = -0.012 * mvA;
          idleHeadYaw = slowWave * 0.045 + mvB * 0.035;
          idleHeadRoll = 0.022 * mvA;
          idleHeadPitch = 0.012;
          idleArmPitchL = -0.14 + slowWave * 0.025;
          idleArmYawL = -0.08;
          idleArmRollL = 0.10;
          idleElbowPitchL = -0.56 + mvA * 0.08;
          idleElbowRollL = -0.34;
          idleHandPitchL = 0.08;
          idleHandRollL = 0.12;
          mirrorArmPitchR = -0.14 - slowWave * 0.025;
          mirrorArmYawR = 0.08;
          mirrorArmRollR = -0.10;
          mirrorElbowPitchR = -0.56 + mvB * 0.08;
          mirrorElbowRollR = 0.34;
          mirrorHandPitchR = 0.08;
          mirrorHandRollR = -0.12;
          break;
        }
        case 'mirror_soft_turn_l': {
          // Subtle graceful side-angle turn admiring outfit fit, low relaxed hands
          const mvA = anim.mirrorVarA;
          const mvB = anim.mirrorVarB;
          idlePelvisYaw = -0.08 + slowWave * 0.035;
          idlePelvisRoll = 0.022;
          idleSpineYaw = -0.05;
          idleSpineRoll = -0.016;
          idleHeadYaw = 0.08 + slowWave * 0.035;
          idleHeadRoll = -0.026;
          idleArmPitchL = 0.04 + slowWave * 0.03;
          idleArmRollL = 0.085;
          idleElbowPitchL = -0.20 + mvA * 0.05;
          mirrorArmPitchR = -0.12 + slowWave * 0.035;
          mirrorArmYawR = 0.08;
          mirrorArmRollR = -0.12;
          mirrorElbowPitchR = -0.40 + mvB * 0.07;
          mirrorElbowRollR = 0.22;
          mirrorHandPitchR = 0.06;
          mirrorHandRollR = -0.08;
          break;
        }
        case 'mirror_pose': {
          // Calm, poised mirror sway with both arms relaxed at sides & light organic hand drift
          const mvA = anim.mirrorVarA;
          const mvB = anim.mirrorVarB;
          idlePelvisYaw = Math.sin(t * 0.78) * 0.085;
          idlePelvisRoll = Math.cos(t * 0.78) * 0.024;
          idleSpineYaw = Math.sin(t * 0.78) * 0.05;
          idleSpineRoll = -Math.cos(t * 0.78) * 0.016;
          idleHeadYaw = -Math.sin(t * 0.78) * 0.075 + mvA * 0.025;
          idleHeadRoll = 0.026 * Math.sin(t * 0.78);
          idleArmPitchL = -0.05 + slowWave * 0.04 + mvA * 0.03;
          idleArmRollL = 0.068;
          idleElbowPitchL = -0.18 - Math.abs(mvB) * 0.08;
          mirrorArmPitchR = -0.06 - slowWave * 0.04 + mvB * 0.03;
          mirrorArmYawR = 0.05;
          mirrorArmRollR = -0.072;
          mirrorElbowPitchR = -0.20 - Math.abs(mvA) * 0.08;
          mirrorHandPitchR = 0.04 * slowWave;
          break;
        }
      }

      // Calm 48-second right-hand iPhone 17 schedule:
      //  - 0.0 .. 34.0s (~71%): completely relaxed arm hanging/swaying at side, screen OFF
      //  - 34.0 .. 38.2s (~9%): brief low casual waist-level bend (no high raise), screen OFF
      //  - 38.2 .. 42.0s (~8%): relaxed arm at side, screen OFF
      //  - 42.0 .. 48.0s (~12.5%, VERY RARE & only while standing free): brings phone horizontally
      //    in front of belly, bows head downward to look at phone, and lights up Facebook app!
      const phoneCycle = t % 48.0;
      const canCheckFacebook =
        !moving && !isAdmiringInMirror && !store.isCharacterView;
      let rareFacebookHold = 0;
      if (canCheckFacebook && phoneCycle >= 42.0) {
        const uFb = (phoneCycle - 42.0) / 6.0;
        rareFacebookHold = Math.min(1, Math.sin(uFb * Math.PI) * 1.45);
      }
      screenLitRef.current = rareFacebookHold > 0.34 ? 1 : 0;

      // Apply exact reference portrait head tilt when displaying an expressive face, or downward bow when checking Facebook
      const activeExprForHead = exprStateRef.current.transitioning
        ? exprStateRef.current.next
        : exprStateRef.current.current;
      const [exprHeadPitch, exprHeadYaw, exprHeadRoll] = EXPRESSION_HEAD_POSE[activeExprForHead] ?? [0, 0, 0];
      const baseIdleHeadPitch =
        activeExprForHead !== 'neutral' ? exprHeadPitch + breathe * 0.008 : idleHeadPitch * 0.4;
      const baseIdleHeadYaw =
        activeExprForHead !== 'neutral' ? exprHeadYaw + slowWave * 0.025 : idleHeadYaw * 0.35;
      const baseIdleHeadRoll = activeExprForHead !== 'neutral' ? exprHeadRoll : idleHeadRoll * 0.25;

      const totalIdleHeadPitch = THREE.MathUtils.lerp(baseIdleHeadPitch, 0.28, rareFacebookHold);
      const totalIdleHeadYaw = THREE.MathUtils.lerp(baseIdleHeadYaw, -0.05, rareFacebookHold);
      const totalIdleHeadRoll = THREE.MathUtils.lerp(baseIdleHeadRoll, 0.02, rareFacebookHold);

      // Blend walk & idle smoothly; use gentle organic damping on neck & head so head turns never jerk during expression shifts!
      const smooth = Math.min(1, dt * (moving ? 12 : 4.5));
      const headSmooth = Math.min(1, dt * (moving ? 8 : 2.8));

      const posture = CHARACTER_REFINEMENT_CONFIG.posture;
      applyCharacterSpaceBoneRotation(
        rig.pelvis,
        posture.pelvisPitch,
        w * walkPelvisYaw + idleW * idlePelvisYaw,
        w * walkPelvisRoll + idleW * idlePelvisRoll,
        smooth
      );
      applyCharacterSpaceBoneRotation(
        rig.spine_01,
        posture.spine01Pitch + w * 0.008 + idleW * idleSpinePitch,
        w * walkSpineYaw + idleW * idleSpineYaw,
        w * walkSpineRoll + idleW * idleSpineRoll,
        smooth
      );
      applyCharacterSpaceBoneRotation(
        rig.spine_02,
        posture.spine02Pitch + idleW * (breathe * 0.014 + 0.055 * rareFacebookHold),
        w * walkSpineYaw * 0.7 + idleW * idleSpineYaw * 0.5,
        w * walkSpineRoll * 0.6,
        smooth
      );
      applyCharacterSpaceBoneRotation(
        rig.spine_03,
        posture.spine03Pitch + idleW * (breathe * 0.008 + 0.075 * rareFacebookHold),
        w * walkSpineYaw * 0.45 + idleW * idleSpineYaw * 0.35,
        w * walkSpineRoll * 0.35,
        smooth
      );
      // Distribute downward head bow gently across neck_01 (38%) and head (46%) so the nape curves softly without kinking
      applyCharacterSpaceBoneRotation(
        rig.neck_01,
        posture.neck01Pitch + idleW * totalIdleHeadPitch * 0.38 + liveProtagonistLookOffset.pitch * 0.34,
        idleW * totalIdleHeadYaw * 0.35 - w * walkSpineYaw * 0.3 + liveProtagonistLookOffset.yaw * 0.34,
        idleW * totalIdleHeadRoll * 0.35,
        headSmooth
      );
      applyCharacterSpaceBoneRotation(
        rig.head,
        posture.headPitch + idleW * totalIdleHeadPitch * 0.46 + liveProtagonistLookOffset.pitch * 0.56,
        idleW * totalIdleHeadYaw * 0.7 - w * walkSpineYaw * 0.4 + liveProtagonistLookOffset.yaw * 0.56,
        idleW * totalIdleHeadRoll * 0.75,
        headSmooth
      );

      // Legs & Feet
      applyCharacterSpaceBoneRotation(
        rig.thigh_l,
        w * walkThighPitchL + idleW * idleThighPitchL,
        0,
        w * walkThighRollL,
        smooth
      );
      applyCharacterSpaceBoneRotation(
        rig.thigh_r,
        w * walkThighPitchR + idleW * idleThighPitchR,
        0,
        w * walkThighRollR,
        smooth
      );
      applyCharacterSpaceBoneRotation(
        rig.calf_l,
        w * walkCalfPitchL + idleW * idleCalfPitchL,
        0,
        0,
        smooth
      );
      applyCharacterSpaceBoneRotation(
        rig.calf_r,
        w * walkCalfPitchR + idleW * idleCalfPitchR,
        0,
        0,
        smooth
      );
      applyCharacterSpaceBoneRotation(rig.foot_l, w * walkFootPitchL, 0, 0, smooth);
      applyCharacterSpaceBoneRotation(rig.foot_r, w * walkFootPitchR, 0, 0, smooth);

      // Arms, Forearms & Hands (subtle outward roll clearance for the slightly wider torso/shirt)
      const armOutwardRoll = CHARACTER_REFINEMENT_CONFIG.torso.shoulderArmOutwardRoll;
      const mirrorPoseSmooth = Math.min(1, dt * 3.4);
      const armSmooth = isAdmiringInMirror ? mirrorPoseSmooth : smooth;

      // Determine active left-arm bag carry override:
      //  - Outside Mirror Mode with purchased shopping bags: arm hangs straight down gripping handle!
      //  - Inside Mirror Mode trying on a handbag: pose left arm to match shoulder / elbow-crook / hand carry cleanly (ZERO strap clipping!)
      const activeTryOnBagMode = isAdmiringInMirror
        ? getTryOnBagCarryMode(store.equippedOutfit.bag ?? store.equippedOutfit.accessory)
        : null;

      let effIdleArmPitchL = hasBag ? 0.01 : idleArmPitchL;
      let effIdleArmYawL = hasBag ? 0 : idleArmYawL;
      let effIdleArmRollL = hasBag ? 0.045 : idleArmRollL;
      let effIdleElbowPitchL = hasBag ? -0.04 : idleElbowPitchL;
      let effIdleElbowRollL = hasBag ? 0 : idleElbowRollL;
      let effIdleHandPitchL = hasBag ? 0.02 : idleHandPitchL;
      let effIdleHandRollL = hasBag ? 0 : idleHandRollL;

      if (activeTryOnBagMode === 'shoulder') {
        // Shoulder bag over left shoulder: keep left forearm gently forward & clear of bag body!
        effIdleArmPitchL = -0.12 + slowWave * 0.022;
        effIdleArmYawL = 0;
        effIdleArmRollL = 0.12;
        effIdleElbowPitchL = -0.34 + breathe * 0.015;
        effIdleElbowRollL = 0.06;
        effIdleHandPitchL = 0.04;
        effIdleHandRollL = 0;
      } else if (activeTryOnBagMode === 'elbow') {
        // Elbow-crook tote on left forearm: bend elbow gracefully forward at waist height so handles rest naturally atop forearm!
        effIdleArmPitchL = 0.05 + slowWave * 0.018;
        effIdleArmYawL = 0;
        effIdleArmRollL = 0.14;
        effIdleElbowPitchL = -1.18 + breathe * 0.02;
        effIdleElbowRollL = 0.12;
        effIdleHandPitchL = 0.06;
        effIdleHandRollL = 0;
      } else if (activeTryOnBagMode === 'hand') {
        // Hand-held clutch in left hand: calm waist-low cradle with fingers gently holding top spine!
        effIdleArmPitchL = -0.08 + slowWave * 0.022;
        effIdleArmYawL = 0;
        effIdleArmRollL = 0.11;
        effIdleElbowPitchL = -0.36 + breathe * 0.015;
        effIdleElbowRollL = 0.08;
        effIdleHandPitchL = 0.08;
        effIdleHandRollL = 0;
      }

      applyCharacterSpaceBoneRotation(
        rig.upperarm_l,
        w * walkArmPitchL + idleW * effIdleArmPitchL,
        idleW * effIdleArmYawL,
        armOutwardRoll + w * (hasBag ? 0.035 : 0.02) + idleW * effIdleArmRollL,
        armSmooth
      );
      applyCharacterSpaceBoneRotation(
        rig.lowerarm_l,
        w * walkElbowPitchL + idleW * effIdleElbowPitchL,
        0,
        idleW * effIdleElbowRollL,
        armSmooth
      );
      applyCharacterSpaceBoneRotation(
        rig.hand_l,
        w * (hasBag ? 0.01 : -0.08 * armLagL) + idleW * effIdleHandPitchL,
        0,
        idleW * effIdleHandRollL,
        armSmooth
      );

      if (isAdmiringInMirror) {
        // In Mirror Mode, right hand is completely free (no handbag) and performs natural poses!
        applyCharacterSpaceBoneRotation(
          rig.upperarm_r,
          mirrorArmPitchR,
          mirrorArmYawR,
          mirrorArmRollR,
          mirrorPoseSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.lowerarm_r,
          mirrorElbowPitchR,
          0,
          mirrorElbowRollR,
          mirrorPoseSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.hand_r,
          mirrorHandPitchR,
          mirrorHandYawR,
          mirrorHandRollR,
          mirrorPoseSmooth
        );
        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.10, 0, 0, mirrorPoseSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 0.16, 0, 0, mirrorPoseSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.10, 0, 0, mirrorPoseSmooth);
          applyCharacterSpaceBoneRotation(rig[`${finger}_02_l`], 0, 0, -0.22, mirrorPoseSmooth);
        }
        applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.04, -0.04, -0.06, mirrorPoseSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.05, 0, 0, mirrorPoseSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_03_r, 0.03, 0, 0, mirrorPoseSmooth);
      } else {
        // Right hand holding glossy Cosmic Orange iPhone 17:
        // Mostly hangs/sways calmly at her side with the screen OFF; rarely folds gently at waist,
        // and VERY RARELY brings phone horizontally in front of belly + bows head to browse Facebook!
        const armLagR = Math.sin(ph - 0.22);
        const walkUpperPitchR = -0.08 - 0.20 * armLagR;
        const walkUpperRollR = -0.115 - 0.02 * Math.max(0, -armLagR);
        const walkElbowFlexR = -0.26 - 0.14 * Math.max(0, armLagR);
        const walkForeSupR = 0.20;

        let idleUpperPitchR = -0.04 + Math.sin(t * 1.15) * 0.035;
        let idleUpperYawR = 0.03;
        let idleUpperRollR = -0.105 + Math.sin(t * 0.95) * 0.012;
        let idleElbowFlexR = -0.22 - 0.06 * (0.5 + 0.5 * Math.sin(t * 1.05));
        let idleForeInwardYawR = 0.0;
        let idleForeSupR = 0.18 + 0.05 * Math.sin(t * 1.05);
        let idleWristPitchR = 0.01;
        let idleWristRollR = -0.03;
        let walkNavelHoldBlend = 0.0;

        if (phoneCycle >= 34.0 && phoneCycle < 38.2) {
          // Occasional brief low casual forearm fold near waist (screen stays OFF, no high raise)
          const u = (phoneCycle - 34.0) / 4.2;
          const lowFold = Math.sin(u * Math.PI);
          idleUpperPitchR = -0.05 - 0.10 * lowFold;
          idleUpperYawR = 0.03 + 0.34 * lowFold;
          idleUpperRollR = -0.105 - 0.015 * lowFold;
          idleElbowFlexR = -0.22 - 0.88 * lowFold;
          idleForeInwardYawR = 0.22 * lowFold;
          idleForeSupR = 0.18 + 0.14 * lowFold;
          walkNavelHoldBlend = 0.35 * lowFold;
        } else if (rareFacebookHold > 0.001) {
          // VERY RARE belly-hold Facebook check: brings phone horizontally before belly & tilts OLED screen up toward her bowed eyes
          const subtleScroll = Math.sin(t * 3.2) * 0.018 * rareFacebookHold;
          idleUpperPitchR = -0.05 - 0.20 * rareFacebookHold;
          idleUpperYawR = 0.03 + 0.46 * rareFacebookHold;
          idleUpperRollR = -0.105 - 0.025 * rareFacebookHold;
          idleElbowFlexR = -0.22 - (1.06 + subtleScroll) * rareFacebookHold;
          idleForeInwardYawR = 0.30 * rareFacebookHold;
          idleForeSupR = 0.18 + 0.88 * rareFacebookHold;
          idleWristPitchR = 0.04 * rareFacebookHold;
          idleWristRollR = -0.08 * rareFacebookHold;
        }

        const effWalkW = w * (1 - walkNavelHoldBlend);
        const effPoseW = 1 - effWalkW;

        const targetUpperPitchR = effWalkW * walkUpperPitchR + effPoseW * idleUpperPitchR;
        const targetUpperYawR = effWalkW * 0.03 + effPoseW * idleUpperYawR;
        const targetUpperRollR = effWalkW * walkUpperRollR + effPoseW * idleUpperRollR;
        const targetElbowFlexR = effWalkW * walkElbowFlexR + effPoseW * idleElbowFlexR;
        const targetForeInwardYawR = effPoseW * idleForeInwardYawR;
        const targetForeSupR = effWalkW * walkForeSupR + effPoseW * idleForeSupR;
        const targetWristPitchR = effPoseW * idleWristPitchR;
        const targetWristRollR = effPoseW * idleWristRollR;

        applyCharacterSpaceBoneRotation(
          rig.upperarm_r,
          targetUpperPitchR,
          targetUpperYawR,
          targetUpperRollR,
          smooth
        );
        if (rig.lowerarm_r) {
          _vForeAxis.set(0, 1, 0).applyQuaternion(rig.lowerarm_r.restWorldQuat).normalize();
          _qForeSup.setFromAxisAngle(_vForeAxis, targetForeSupR);
          _qForeFlex.setFromAxisAngle(_vAxisX, targetElbowFlexR);
          _qForeYaw.setFromAxisAngle(_vAxisY, targetForeInwardYawR);
          _qForeChar.copy(_qForeYaw).multiply(_qForeFlex).multiply(_qForeSup);
          applyCharacterSpaceBoneQuat(rig.lowerarm_r, _qForeChar, Math.min(1, smooth * 1.35));
        }
        applyCharacterSpaceBoneRotation(rig.hand_r, targetWristPitchR, 0, targetWristRollR, smooth);

        // Authentic 90-deg human smartphone grip:
        // 4 fingers wrap snugly around the 7.3cm far rail; thumb rests on front-top rail without piercing!
        const fingerGripAngles: Record<'index' | 'middle' | 'ring' | 'pinky', [number, number, number]> = {
          index: [0.14, 0.56, 0.66],
          middle: [0.16, 0.62, 0.72],
          ring: [0.18, 0.64, 0.72],
          pinky: [0.22, 0.62, 0.68]
        };
        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          const [c1, c2, c3] = fingerGripAngles[finger];
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], c1, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], c2, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], c3, 0, 0, smooth);
          // When carrying shopping bags in left hand, curl left fingers securely around the bag handle strap!
          if (hasBag) {
            applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 0.58, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 0.92, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.64, 0, 0, smooth);
          } else {
            applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 0.06, 0, 0, smooth);
            applyCharacterSpaceBoneRotation(rig[`${finger}_02_l`], 0, 0, -0.34 * idleW, smooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.06, 0, 0, smooth);
          }
        }
        // Right thumb opens smoothly clear of the top rail and rests its pad on the front-top bezel
        applyLocalSpaceBoneRotation(rig.thumb_01_r, -0.10, 0.08, -0.06, smooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.04, 0, -0.10, smooth);
        applyLocalSpaceBoneRotation(rig.thumb_03_r, 0.05, 0, -0.10, smooth);

        // Override upper-body & spine posture for Floor 2 Phoenix Horseback Riding / Helicopter Pilot / AK-47,
        // WinMart checkout, carrying bag, pushing cart, or carrying coffee!
        if (liveFloor2State.activeMount !== 'none') {
          screenLitRef.current = 0;
          const rSmooth = Math.min(1, dt * 16);
          const isPhx = liveFloor2State.activeMount === 'phoenix';
          const isMounting = liveFloor2State.mountPhase === 'mounting';
          if (isMounting) {
            const liftLeg = Math.sin(liveFloor2State.mountProgress * Math.PI);
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.22 * liftLeg, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_r, -1.25 * liftLeg, 0.45 * liftLeg, 0.28 * liftLeg, rSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_r, 1.35 * liftLeg, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_l, -0.55 * liftLeg, -0.22 * liftLeg, -0.14 * liftLeg, rSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_l, 0.65 * liftLeg, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.05 * liftLeg, 0.15, 0.18, rSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.05 * liftLeg, -0.15, -0.18, rSmooth);
          } else if (isPhx) {
            // SEATED WIDE BENCH-STYLE PHOENIX RIDING POSE:
            // Seated squarely on the Phoenix's back with legs splayed wide outside the feathered torso
            // (like sitting on a wide bench so thighs & calves NEVER clip into the bird's body!),
            // both hands reaching forward gripping the base of the neck!
            applyCharacterSpaceBoneRotation(rig.pelvis, 0.06, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.10, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_02, 0.08, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_03, 0.05, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.neck_01, -0.06, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.head, -0.08, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_l, -1.24, -0.52, -0.62, rSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_l, 1.28, 0.08, 0.16, rSmooth);
            applyCharacterSpaceBoneRotation(rig.foot_l, 0.14, -0.08, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_r, -1.24, 0.52, 0.62, rSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_r, 1.28, -0.08, -0.16, rSmooth);
            applyCharacterSpaceBoneRotation(rig.foot_r, 0.14, 0.08, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.76, -0.22, 0.10, rSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.52, -0.16, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.76, 0.22, -0.10, rSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.52, 0.16, 0, rSmooth);
            for (const sfx of ['l', 'r'] as const) {
              for (const fn of ['index', 'middle', 'ring', 'pinky'] as const) {
                applyLocalSpaceBoneRotation(rig[`${fn}_01_${sfx}`], 0.72, 0, 0, rSmooth);
                applyLocalSpaceBoneRotation(rig[`${fn}_02_${sfx}`], 0.92, 0, 0, rSmooth);
              }
            }
          } else {
            // HELICOPTER PILOT COCKPIT SEATED POSE (Right hand firmly gripping cyclic stick, Left hand on collective lever!)
            const stickP = liveFloor2State.helicopter.pitch * 0.95;
            const stickR = liveFloor2State.helicopter.roll * 0.75;
            const collectiveLift =
              liveFloor2State.mountPhase === 'flying' || liveFloor2State.mountPhase === 'starting'
                ? -0.18
                : 0.04;
            applyCharacterSpaceBoneRotation(rig.pelvis, 0.05, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.06, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_02, 0.04, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_l, -1.38, -0.12, -0.10, rSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_l, 1.34, 0, 0, rSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_r, -1.38, 0.12, 0.10, rSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_r, 1.34, 0, 0, rSmooth);
            // Right arm reaches forward-center onto cyclic control stick grip
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.74 + stickP, 0.26 + stickR, -0.14, rSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.78 + stickP * 0.4, 0.28, 0.06, rSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, 0.12, -0.18, -0.12, rSmooth);
            // Left arm reaches down-forward beside left hip onto collective pitch lever
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.44 + collectiveLift, -0.10, 0.18, rSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.72 + collectiveLift * 0.5, -0.08, -0.06, rSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_l, 0.14, 0.12, 0.10, rSmooth);
            // Curl fingers naturally around cyclic stick & collective lever
            for (const sfx of ['l', 'r'] as const) {
              for (const fn of ['index', 'middle', 'ring', 'pinky'] as const) {
                applyLocalSpaceBoneRotation(rig[`${fn}_01_${sfx}`], 0.82, 0, 0, rSmooth);
                applyLocalSpaceBoneRotation(rig[`${fn}_02_${sfx}`], 0.96, 0, 0, rSmooth);
              }
            }
          }
        } else if (liveFloor2State.ak47Equipped) {
          screenLitRef.current = 0;
          const akSmooth = Math.min(1, dt * 16);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.78, 0.16, -0.22, akSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.18, 0.24, 0.12, akSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.92, -0.34, 0.28, akSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.96, -0.22, -0.10, akSmooth);
        } else if (store.winMartCheckoutPhase !== 'idle') {
          screenLitRef.current = 0;
          const sub = liveWinMartCheckout.subStage;
          const sp = liveWinMartCheckout.stepProgress;
          const ckSmooth = Math.min(1, dt * 14);
          if (sub === 'bend_pick') {
            // Smoothly bend forward & down toward the rolling basket beside player's right side
            const bend = Math.sin(sp * Math.PI);
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.24 * bend, -0.14 * bend, 0, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_02, 0.28 * bend, -0.14 * bend, 0, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_03, 0.16 * bend, 0, 0, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.58 * bend, 0.18 * bend, -0.22 * bend, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.34 * bend, 0, 0.08 * bend, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, 0.18 * bend, 0, 0, ckSmooth);
          } else if (sub === 'place_front') {
            // Straighten spine upright and place the picked item cleanly onto the front checkout belt!
            const reach = Math.sin(sp * Math.PI);
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.04 * reach, 0, 0, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_02, 0.05 * reach, 0, 0, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_03, 0.03 * reach, 0, 0, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.92 * reach - 0.15, 0.12, -0.06, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.24 * reach - 0.18, 0, 0.04, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, 0.08, 0, -0.06, ckSmooth);
          } else if (sub === 'card_hand' || sub === 'card_return') {
            // Extend right hand gracefully holding out the bank card to the cashier
            const ext = sub === 'card_hand' ? Math.min(1, sp * 1.4) : Math.max(0, 1 - sp * 1.1);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.88 * ext - 0.12, 0.14 * ext, -0.06, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.28 * ext - 0.18, 0, 0.06, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, 0.04, 0, -0.08, ckSmooth);
          } else {
            // Relaxed standing watching cashier scan & bag groceries
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.14, 0.06, -0.10, ckSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.32, 0, 0.06, ckSmooth);
          }
        } else if (store.carryingWinMartBag) {
          // Carry WinMart white grocery bag cleanly in NON-phone left hand while right hand stays holding iPhone!
          const bagBob = w * Math.sin(ph) * 0.14;
          applyCharacterSpaceBoneRotation(rig.upperarm_l, 0.06 + bagBob, -0.04, 0.16, smooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.18, 0, -0.05, smooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, 0.12, 0, 0.04, smooth);
          for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
            applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 0.62, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 0.92, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.64, 0, 0, smooth);
          }
        } else if (store.isInsideShop && store.winMartCarrier === 'cart') {
          screenLitRef.current = 0;
          const cartBob = w * Math.sin(ph * 2) * 0.015;
          // Exact 2-bone analytical IK locking BOTH palms onto the red WinMart cart push handlebar (y=0.91, z=0.40)
          solveArmToGripTarget(rig, root, 'left', 0.17, 0.91 + cartBob, 0.40, 0, -0.24, 0.97, smooth);
          solveArmToGripTarget(rig, root, 'right', -0.17, 0.91 - cartBob, 0.40, 0, -0.24, 0.97, smooth);
          for (const sfx of ['l', 'r'] as const) {
            applyLocalSpaceBoneRotation(rig[`index_01_${sfx}`], 0.72, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`index_02_${sfx}`], 0.84, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`middle_01_${sfx}`], 0.78, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`middle_02_${sfx}`], 0.88, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`ring_01_${sfx}`], 0.80, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`ring_02_${sfx}`], 0.86, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`pinky_01_${sfx}`], 0.74, 0, 0, smooth);
            applyLocalSpaceBoneRotation(rig[`pinky_02_${sfx}`], 0.80, 0, 0, smooth);
          }
        } else if (store.isInsideShop && store.winMartCarrier === 'basket') {
          screenLitRef.current = 0;
          const towBob = w * Math.sin(ph) * 0.014;
          // Exact 2-bone analytical IK locking right palm directly onto the telescopic pull-handle bar
          solveArmToGripTarget(
            rig,
            root,
            'right',
            BASKET_HANDLE_GRIP_LOCAL.x,
            BASKET_HANDLE_GRIP_LOCAL.y + towBob,
            BASKET_HANDLE_GRIP_LOCAL.z,
            0,
            -0.28,
            0.96,
            smooth
          );
          // Close fingers firmly around the rolling basket grip
          applyLocalSpaceBoneRotation(rig.index_01_r, 0.76, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.index_02_r, 0.88, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.middle_01_r, 0.82, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.middle_02_r, 0.90, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.ring_01_r, 0.84, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.ring_02_r, 0.88, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.pinky_01_r, 0.78, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.pinky_02_r, 0.84, 0, 0, smooth);
        } else if (store.carriedCafeOrder !== null || store.carriedBakeryOrder !== null) {
          // Hold Highlands Coffee drink OR Shop Kem & BÃ¡nh má»³ gelato/bread/cake cleanly in NON-phone left hand!
          const cupSteady = w * Math.sin(ph) * 0.022;
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.32 + cupSteady, -0.16, 0.10, smooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -1.24 - cupSteady * 0.4, -0.10, -0.08, smooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, 0.02, 0, 0.04, smooth);
          applyLocalSpaceBoneRotation(rig.index_01_l, 0.62, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.index_02_l, 0.72, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.middle_01_l, 0.68, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.middle_02_l, 0.76, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.ring_01_l, 0.70, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.ring_02_l, 0.74, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.pinky_01_l, 0.66, 0, 0, smooth);
          applyLocalSpaceBoneRotation(rig.pinky_02_l, 0.70, 0, 0, smooth);
        }
      }

      // Damped pendulum inertia on the 3D AEON MALL shopping bag (left hand when purchased items > 0)
      if (bagSwayRef.current && hasBag) {
        const targetBagPitch = w * 0.14 * Math.cos(ph) + idleW * 0.02 * slowWave;
        const targetBagRoll = w * 0.07 * sinL;
        bagSwayRef.current.rotation.x = THREE.MathUtils.damp(bagSwayRef.current.rotation.x, targetBagPitch, 8, dt);
        bagSwayRef.current.rotation.z = THREE.MathUtils.damp(bagSwayRef.current.rotation.z, targetBagRoll, 8, dt);
      }

      // Interactive Player "Äáº¥m" (Punch) & "ÄÃ¡" (Kick) skeletal strike animation against angry male NPC
      const combatElapsedMs = nowMsForGesture - liveCombatBus.attackStartedAtMs;
      if (
        !isAdmiringInMirror &&
        liveCombatBus.attackMove !== null &&
        combatElapsedMs >= 0 &&
        combatElapsedMs < liveCombatBus.attackDurationMs
      ) {
        const u = THREE.MathUtils.clamp(combatElapsedMs / liveCombatBus.attackDurationMs, 0, 1);
        // Auto-face the angry male NPC cleanly during the strike
        const cdx = liveCombatBus.targetX - root.position.x;
        const cdz = liveCombatBus.targetZ - root.position.z;
        if (Math.hypot(cdx, cdz) > 0.05) {
          const targetYaw = Math.atan2(cdx, cdz);
          let yawDiff = targetYaw - root.rotation.y;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          root.rotation.y += yawDiff * Math.min(1, dt * 16);
          livePlayerTransform.rotY = root.rotation.y;
        }

        const cSmooth = Math.min(1, dt * 26);
        // Fast punch/kick extension envelope peaking around u = 0.34
        const strikePeak =
          u < 0.18
            ? -0.28 * (u / 0.18) // quick windup
            : u < 0.38
              ? THREE.MathUtils.lerp(-0.28, 1.0, (u - 0.18) / 0.20) // explosive strike!
              : Math.max(0, 1.0 - (u - 0.38) / 0.62); // smooth recovery

        if (liveCombatBus.attackMove === 'punch') {
          // Powerful Left-Hand Forward Cross Punch (while right hand guards/balances phone)
          applyCharacterSpaceBoneRotation(rig.pelvis, 0.06 * strikePeak, -0.34 * strikePeak, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.10 * strikePeak, -0.22 * strikePeak, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.10 * strikePeak, -0.26 * strikePeak, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.08 * strikePeak, -0.20 * strikePeak, 0, cSmooth);

          // Left punching arm drives straight forward at shoulder/face height!
          applyCharacterSpaceBoneRotation(
            rig.upperarm_l,
            -1.56 * Math.max(0, strikePeak) + 0.35 * Math.min(0, strikePeak),
            0.22 * strikePeak,
            0.22,
            cSmooth
          );
          applyCharacterSpaceBoneRotation(
            rig.lowerarm_l,
            -0.12 * Math.max(0, strikePeak) - 1.35 * Math.max(0, -strikePeak),
            0,
            0,
            cSmooth
          );
          // Clenched fist fingers on punching hand
          for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
            applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 1.15, 0, 0, cSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.35, 0, 0, cSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 1.10, 0, 0, cSmooth);
          }

          // Right guard arm pulled back slightly for dynamic boxing balance
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.58 * Math.max(0, strikePeak), -0.18, -0.24, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.25 * Math.max(0, strikePeak), 0, 0, cSmooth);

          // Forward athletic lunge stance
          applyCharacterSpaceBoneRotation(rig.thigh_l, -0.26 * Math.max(0, strikePeak), 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 0.34 * Math.max(0, strikePeak), 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, 0.28 * Math.max(0, strikePeak), 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 0.24 * Math.max(0, strikePeak), 0, 0, cSmooth);
        } else if (liveCombatBus.attackMove === 'slap') {
          // Sharp Open-Palm Face Slap ("TÃ¡t") â€” wide windup -> explosive sweeping across-body palm whip!
          const slapSwing =
            u < 0.22
              ? -1.0 * (u / 0.22)
              : u < 0.44
                ? THREE.MathUtils.lerp(-1.0, 1.0, (u - 0.22) / 0.22)
                : Math.max(0, 1.0 - (u - 0.44) / 0.56);
          const lift = u < 0.44 ? Math.min(1, u / 0.18) : Math.max(0, 1 - (u - 0.44) / 0.56);

          applyCharacterSpaceBoneRotation(rig.pelvis, 0.05 * lift, 0.36 * slapSwing, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.08 * lift, 0.28 * slapSwing, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.08 * lift, 0.34 * slapSwing, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.06 * lift, 0.24 * slapSwing, 0, cSmooth);

          // Right slapping arm swings wide out -> whips sharply across target's cheek!
          applyCharacterSpaceBoneRotation(
            rig.upperarm_r,
            -1.36 * lift,
            -0.88 * slapSwing,
            -0.55 * lift,
            cSmooth
          );
          applyCharacterSpaceBoneRotation(
            rig.lowerarm_r,
            -0.18 * lift - 0.52 * Math.max(0, -slapSwing),
            -0.45 * slapSwing,
            0.22 * lift,
            cSmooth
          );
          applyCharacterSpaceBoneRotation(rig.hand_r, -0.12 * lift, 0.25 * slapSwing, -0.20 * lift, cSmooth);
          // Flat open palm fingers
          for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
            applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.06, 0, 0, cSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 0.04, 0, 0, cSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.04, 0, 0, cSmooth);
          }

          // Left arm pulls back for dynamic balance
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.35 * lift, 0.22 * slapSwing, 0.32 * lift, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.95 * lift, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_l, -0.18 * lift, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 0.24 * lift, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, 0.20 * lift, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 0.18 * lift, 0, 0, cSmooth);
        } else if (liveCombatBus.attackMove === 'knee') {
          // Devastating Muay Thai Clinch Knee Strike ("LÃªn gá»‘i")!
          const kneeDrive =
            u < 0.20
              ? u / 0.20
              : u < 0.44
                ? 1.0
                : Math.max(0, 1.0 - (u - 0.44) / 0.56);
          const thrust =
            u < 0.16
              ? 0
              : u < 0.38
                ? (u - 0.16) / 0.22
                : Math.max(0, 1.0 - (u - 0.38) / 0.62);

          // Lean slightly back & drive hips forward as knee shoots upward
          applyCharacterSpaceBoneRotation(rig.pelvis, -0.22 * thrust, 0.16 * kneeDrive, -0.06 * kneeDrive, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, -0.12 * thrust, -0.08 * kneeDrive, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, -0.08 * thrust, -0.08 * kneeDrive, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.04 * kneeDrive, 0, 0, cSmooth);

          // Both hands reach forward to clinch shoulders & pull target down into the rising knee!
          const pullDown = -1.28 * kneeDrive + 0.56 * thrust;
          applyCharacterSpaceBoneRotation(rig.upperarm_l, pullDown, 0.24 * kneeDrive, 0.26 * kneeDrive, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.78 * kneeDrive, 0, -0.18 * kneeDrive, cSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, pullDown, -0.24 * kneeDrive, -0.26 * kneeDrive, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.78 * kneeDrive, 0, 0.18 * kneeDrive, cSmooth);

          // Planted left leg + explosive high bent right knee thrust straight up!
          applyCharacterSpaceBoneRotation(rig.thigh_l, 0.16 * kneeDrive, 0, -0.04 * kneeDrive, cSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 0.24 * kneeDrive, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, -1.86 * thrust - 0.35 * kneeDrive, -0.08 * thrust, -0.08 * thrust, cSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 2.08 * thrust + 0.40 * kneeDrive, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, 0.65 * thrust, 0, 0, cSmooth);
        } else if (liveCombatBus.attackMove === 'shove') {
          // Two-hand forceful chest shove ("XÃ´ Ä‘áº©y")
          const pushP =
            u < 0.20
              ? -0.35 * (u / 0.20)
              : u < 0.46
                ? THREE.MathUtils.lerp(-0.35, 1.0, (u - 0.20) / 0.26)
                : Math.max(0, 1.0 - (u - 0.46) / 0.54);
          const posP = Math.max(0, pushP);
          const windP = Math.max(0, -pushP);

          applyCharacterSpaceBoneRotation(rig.pelvis, 0.14 * posP, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.18 * posP, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.16 * posP, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.10 * posP, 0, 0, cSmooth);

          applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.48 * posP - 0.30 * windP, 0.10, 0.18, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.14 * posP - 1.35 * windP, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, -0.68 * posP, 0, 0, cSmooth);

          applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.48 * posP - 0.30 * windP, -0.10, -0.18, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.14 * posP - 1.35 * windP, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, -0.68 * posP, 0, 0, cSmooth);

          applyCharacterSpaceBoneRotation(rig.thigh_l, -0.30 * posP, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 0.38 * posP, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, 0.30 * posP, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 0.20 * posP, 0, 0, cSmooth);
        } else if (liveCombatBus.attackMove === 'yank') {
          // 3-Stage Massage Chair Yank ("LÃ´i ra"):
          // 0.00..0.34: Bend forward & reach both hands to grab seated NPC's chest
          // 0.34..0.68: Pull strongly upright hauling the NPC out of the chair
          // 0.68..1.00: Twist & fling the NPC outward onto the floor
          const ySmooth = Math.min(1, dt * 18);
          if (u < 0.34) {
            const p = u / 0.34;
            const e = p * p * (3 - 2 * p);
            applyCharacterSpaceBoneRotation(rig.pelvis, 0.24 * e, 0, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.26 * e, 0, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.spine_02, 0.24 * e, 0, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.spine_03, 0.16 * e, 0, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.32 * e, 0.24 * e, 0.18 * e, ySmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.42 * e, 0, -0.22 * e, ySmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.32 * e, -0.24 * e, -0.18 * e, ySmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.42 * e, 0, 0.22 * e, ySmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_l, -0.36 * e, 0, 0.04, ySmooth);
            applyCharacterSpaceBoneRotation(rig.calf_l, 0.48 * e, 0, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_r, -0.24 * e, 0, -0.04, ySmooth);
            applyCharacterSpaceBoneRotation(rig.calf_r, 0.34 * e, 0, 0, ySmooth);
          } else if (u < 0.68) {
            const p = (u - 0.34) / 0.34;
            const e = p * p * (3 - 2 * p);
            applyCharacterSpaceBoneRotation(rig.pelvis, THREE.MathUtils.lerp(0.24, -0.16, e), -0.18 * e, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.spine_01, THREE.MathUtils.lerp(0.26, -0.12, e), -0.16 * e, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.spine_02, THREE.MathUtils.lerp(0.24, -0.10, e), -0.14 * e, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.spine_03, THREE.MathUtils.lerp(0.16, -0.04, e), 0, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_l, THREE.MathUtils.lerp(-1.32, -0.68, e), 0.28, 0.24, ySmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, THREE.MathUtils.lerp(-0.42, -1.36, e), 0, -0.25, ySmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, THREE.MathUtils.lerp(-1.32, -0.68, e), -0.28, -0.24, ySmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, THREE.MathUtils.lerp(-0.42, -1.36, e), 0, 0.25, ySmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_l, THREE.MathUtils.lerp(-0.36, 0.14, e), 0, 0.04, ySmooth);
            applyCharacterSpaceBoneRotation(rig.calf_l, THREE.MathUtils.lerp(0.48, 0.22, e), 0, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_r, THREE.MathUtils.lerp(-0.24, -0.18, e), 0, -0.04, ySmooth);
            applyCharacterSpaceBoneRotation(rig.calf_r, THREE.MathUtils.lerp(0.34, 0.24, e), 0, 0, ySmooth);
          } else {
            const p = (u - 0.68) / 0.32;
            const throwPeak = Math.sin(p * Math.PI);
            applyCharacterSpaceBoneRotation(rig.pelvis, 0.12 * throwPeak, 0.54 * throwPeak, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.14 * throwPeak, 0.36 * throwPeak, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.spine_02, 0.14 * throwPeak, 0.34 * throwPeak, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.spine_03, 0.08 * throwPeak, 0.24 * throwPeak, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.42 * throwPeak, -0.35 * throwPeak, 0.45 * throwPeak, ySmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.18 * throwPeak, 0, 0, ySmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.42 * throwPeak, -0.52 * throwPeak, -0.45 * throwPeak, ySmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.18 * throwPeak, 0, 0, ySmooth);
          }
        } else if (liveCombatBus.attackMove === 'pickup') {
          // Realistic crouch-down & reach-to-floor pickup animation ("cÃºi ngÆ°á»i xuá»‘ng nháº·t chÃ¬a khÃ³a")
          const bend = Math.sin(u * Math.PI);
          const pSmooth = Math.min(1, dt * 16);
          root.position.y = THREE.MathUtils.lerp(root.position.y, -0.28 * bend, pSmooth);
          applyCharacterSpaceBoneRotation(rig.pelvis, 0.52 * bend, -0.10 * bend, 0, pSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.44 * bend, 0, 0, pSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.36 * bend, 0, 0, pSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.24 * bend, 0, 0, pSmooth);
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.22 * bend, 0, 0, pSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.25 * bend, 0, 0, pSmooth);
          // Deep athletic knee bend so hand genuinely reaches down toward floor!
          applyCharacterSpaceBoneRotation(rig.thigh_l, -1.18 * bend, 0.06 * bend, 0.10 * bend, pSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 1.48 * bend, 0, 0, pSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_l, -0.26 * bend, 0, 0, pSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, -0.96 * bend, -0.06 * bend, -0.10 * bend, pSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 1.32 * bend, 0, 0, pSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, -0.22 * bend, 0, 0, pSmooth);
          // Right hand reaches all the way down to pick up the fallen keys
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.18 * bend, 0.14 * bend, -0.10 * bend, pSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.12 * bend, 0, 0, pSmooth);
          // Left hand rests lightly near left knee for natural balance
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.64 * bend, -0.12 * bend, 0.22 * bend, pSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.78 * bend, 0, 0, pSmooth);
        } else {
          // Explosive High Front / Snap Kick ("ÄÃ¡") with Right Leg!
          const chamber = u < 0.24 ? u / 0.24 : u < 0.44 ? 1.0 : Math.max(0, 1.0 - (u - 0.44) / 0.56);
          const snapExt =
            u < 0.22
              ? 0
              : u < 0.42
                ? (u - 0.22) / 0.20
                : Math.max(0, 1.0 - (u - 0.42) / 0.58);

          // Lean upper body slightly back for natural martial-arts counterbalance
          applyCharacterSpaceBoneRotation(rig.pelvis, -0.14 * chamber, 0.24 * chamber, -0.10 * chamber, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, -0.12 * chamber, -0.14 * chamber, 0.06 * chamber, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, -0.10 * chamber, -0.12 * chamber, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, -0.06 * chamber, 0, 0, cSmooth);

          // Standing left leg firmly planted with slight athletic knee flex
          applyCharacterSpaceBoneRotation(rig.thigh_l, 0.14 * chamber, 0, -0.06 * chamber, cSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 0.22 * chamber, 0, 0, cSmooth);

          // Right kicking leg: high chamber (-1.58 rad) -> full snapping extension!
          applyCharacterSpaceBoneRotation(rig.thigh_r, -1.62 * chamber, -0.12 * snapExt, -0.14 * chamber, cSmooth);
          applyCharacterSpaceBoneRotation(
            rig.calf_r,
            THREE.MathUtils.lerp(1.48 * chamber, 0.08 * chamber, snapExt),
            0,
            0,
            cSmooth
          );
          applyCharacterSpaceBoneRotation(rig.foot_r, 0.35 * snapExt, 0, 0, cSmooth);

          // Arms out in crisp athletic guard balance
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.78 * chamber, 0.12, 0.48 * chamber, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -1.05 * chamber, 0, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.62 * chamber, -0.10, -0.42 * chamber, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.95 * chamber, 0, 0, cSmooth);
        }
      }

      // Seated & Zero-Gravity Reclining Massage Chair skeletal posture override (matches TOSHIKO reference photo!)
      if (isSeatedMassage && seatedChair) {
        screenLitRef.current = 0;
        const rec = liveMassageState.seatedChairId === seatedChair.id ? liveMassageState.reclineProgress : 0;
        const isVibe = liveMassageState.seatedChairId === seatedChair.id && liveMassageState.isRunning;
        const seatSmooth = Math.min(1, dt * 7.5);
        const relaxBreath = Math.sin(t * 1.35) * 0.014;
        const microVibe = isVibe ? Math.sin(t * 32.0) * 0.006 : 0;

        // Distribute backrest extra recline smoothly across pelvis & spine so her back rests flush against the quilted cushion
        const backrestExtra = THREE.MathUtils.lerp(
          MASSAGE_CRADLE.backrestPitchIdle,
          MASSAGE_CRADLE.backrestPitchActive,
          rec
        );
        applyCharacterSpaceBoneRotation(rig.pelvis, backrestExtra * 0.34, 0, 0, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, backrestExtra * 0.28 + relaxBreath, 0, microVibe, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, backrestExtra * 0.24 + relaxBreath, 0, -microVibe, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, backrestExtra * 0.16, 0, 0, seatSmooth);

        // Neck & head nestled serenely into the U-shaped horseshoe headrest pillow (slight peaceful tilt like reference photo!)
        applyCharacterSpaceBoneRotation(rig.neck_01, -0.04 - rec * 0.05, 0, 0, seatSmooth);
        applyCharacterSpaceBoneRotation(
          rig.head,
          -0.03 - rec * 0.05 + relaxBreath * 0.5,
          isVibe ? 0.06 + Math.sin(t * 0.32) * 0.035 : Math.sin(t * 0.42) * 0.09,
          isVibe ? 0.055 + Math.sin(t * 0.28) * 0.02 : 0.02 * Math.sin(t * 0.35),
          seatSmooth
        );

        // Thighs rest along the contoured seat cushion; calves track 1:1 down the 2 recessed calf channels (x = Â±0.113)
        // and feet tuck cleanly inside the 2 recessed circular footwell openings!
        const footrestPitch = THREE.MathUtils.lerp(
          MASSAGE_CRADLE.footrestPitchIdle,
          MASSAGE_CRADLE.footrestPitchActive,
          rec
        );
        const seatThighPitch = THREE.MathUtils.lerp(-1.26, -1.20, rec);
        const seatCalfPitch = footrestPitch - seatThighPitch + 0.14; // Keeps shins & knees cleanly visible above widened bolsters
        const seatFootPitch = THREE.MathUtils.lerp(0.24, 0.36, rec);

        // Slight outward thigh alignment (+roll on left, -roll on right) centers knees/calves right at Â±0.113 m
        applyCharacterSpaceBoneRotation(rig.thigh_l, seatThighPitch, 0, 0.035, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.thigh_r, seatThighPitch, 0, -0.035, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, seatCalfPitch, 0, -0.015, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, seatCalfPitch, 0, 0.015, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, seatFootPitch, 0, 0, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, seatFootPitch, 0, 0, seatSmooth);

        // Relaxed forearms resting naturally ON TOP of the wide padded leather armrests with slow gentle organic drift
        const mDriftL = Math.sin(t * 0.39 + 0.5) * 0.032 + Math.sin(t * 0.23 + 1.4) * 0.020;
        const mDriftR = Math.sin(t * 0.34 + 2.1) * 0.032 + Math.cos(t * 0.21 + 0.9) * 0.020;
        const armPitch = THREE.MathUtils.lerp(-0.16, 0.06, rec);
        const forearmPitch = THREE.MathUtils.lerp(-1.10, -0.96, rec);
        const wristDrape = 0.22 + relaxBreath * 0.4;

        applyCharacterSpaceBoneRotation(rig.upperarm_l, armPitch + mDriftL * 0.7, -0.12 + mDriftR * 0.35, 0.30, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, forearmPitch + mDriftR * 0.6, 0, -0.18, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_l, wristDrape + mDriftL * 0.8, 0, 0.08, seatSmooth);

        applyCharacterSpaceBoneRotation(rig.upperarm_r, armPitch + mDriftR * 0.7, 0.12 + mDriftL * 0.35, -0.30, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, forearmPitch + mDriftL * 0.6, 0, 0.18, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_r, wristDrape + mDriftR * 0.8, 0, -0.08, seatSmooth);
      }

      // Hair & Beauty Salon Seated / Lying Poses (Haircut, Dye, Shampoo Bed, Blow-Dry, Makeup, Manicure, Pedicure!)
      if (isSeatedSalonNow && seatedSalonStation) {
        const sSmooth = Math.min(1, dt * 11);
        const breath = Math.sin(t * 1.5) * 0.012;
        const sDriftL = Math.sin(t * 0.41 + 0.8) * 0.038 + Math.sin(t * 0.24 + 1.7) * 0.024;
        const sDriftR = Math.sin(t * 0.36 + 2.4) * 0.038 + Math.cos(t * 0.21 + 0.6) * 0.024;
        screenLitRef.current = 0;

        if (seatedSalonStation.pose === 'lying') {
          // Relaxed reclining flat on Shampoo Bed â€” head nestled inside the concave hollow porcelain shampoo bowl, hands gently drifting on lap
          applyCharacterSpaceBoneRotation(rig.pelvis, 0.04, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.02 + breath, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.02 + breath, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.01, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.neck_01, -0.16, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.head, -0.18 + Math.sin(t * 0.68) * 0.02, Math.sin(t * 0.42) * 0.03, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_l, -0.10, 0.03, 0.04, sSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, -0.10, -0.03, -0.04, sSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 0.14, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 0.14, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_l, 0.16, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, 0.16, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.16 + sDriftL * 0.6, 0.12, 0.14, sSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.16 + sDriftR * 0.6, -0.12, -0.14, sSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.62 + sDriftR * 0.7, -0.24, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.62 + sDriftL * 0.7, 0.24, 0, sSmooth);
        } else {
          // Seated upright in Salon Chair / Makeup Chair / Manicure Chair / Elevated Pedicure Throne
          const isManicure = seatedSalonStation.kind === 'manicure';
          const isPedicure = seatedSalonStation.kind === 'pedicure';
          applyCharacterSpaceBoneRotation(rig.pelvis, -0.05, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.03 + breath, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.03 + breath, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.02, 0, 0, sSmooth);
          // Subtle admiring mirror head tilt while browsing or getting hair/makeup done
          const lookYaw = Math.sin(t * 0.75) * 0.07;
          applyCharacterSpaceBoneRotation(rig.neck_01, isManicure ? 0.12 : -0.02, lookYaw * 0.4, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.head, isManicure ? 0.16 : -0.02, lookYaw, 0, sSmooth);

          // Pedicure extends legs & feet cleanly forward (~0.69m) so feet dip INSIDE the concave hollow footbath basin!
          const salonThighPitch = isPedicure ? -1.26 : (isHuongChar ? -1.46 : -1.52);
          const salonCalfPitch = isPedicure ? 0.54 : (isHuongChar ? 1.42 : 1.50);
          const salonFootPitch = isPedicure ? 0.16 : (isHuongChar ? 0.04 : 0.02);
          applyCharacterSpaceBoneRotation(rig.thigh_l, salonThighPitch, 0.04, 0.06, sSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, salonThighPitch, -0.04, -0.06, sSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, salonCalfPitch, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, salonCalfPitch, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_l, salonFootPitch, 0, 0, sSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, salonFootPitch, 0, 0, sSmooth);

          if (isManicure) {
            // Both hands resting gracefully ABOVE the manicure table (0.79m) & wrist pillow (0.85m) with gentle slow drift!
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.08 + sDriftL * 0.45, -0.16 + sDriftR * 0.28, 0.14, sSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.08 + sDriftR * 0.45, 0.16 + sDriftL * 0.28, -0.14, sSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, Math.min(-1.60, -1.66 + sDriftR * 0.45), -0.12, -0.04, sSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, Math.min(-1.60, -1.66 + sDriftL * 0.45), 0.12, 0.04, sSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_l, -0.04 + sDriftL * 0.5, 0, 0, sSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, -0.04 + sDriftR * 0.5, 0, 0, sSmooth);
          } else {
            // Natural randomized free-arm rest poses in salon chair (down by body / across lap / open V / armrest)
            const freeL = computeNaturalSeatedFreeArmPose(t, 'left', false, 1.4);
            const freeR = computeNaturalSeatedFreeArmPose(t, 'right', false, 3.8);
            applyCharacterSpaceBoneRotation(rig.upperarm_l, freeL.upperPitch, freeL.upperYaw, freeL.upperRoll, sSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, freeL.lowerPitch, freeL.lowerYaw, freeL.lowerRoll, sSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_l, freeL.handPitch, 0, freeL.handRoll, sSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, freeR.upperPitch, freeR.upperYaw, freeR.upperRoll, sSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, freeR.lowerPitch, freeR.lowerYaw, freeR.lowerRoll, sSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, freeR.handPitch, 0, freeR.handRoll, sSmooth);
          }
        }
      }

      // Quick slapping/shoving arm strike when chasing an NPC customer off a Salon chair or shampoo bed ("ÄÃ¡nh")
      if (!isSeatedSalonNow && liveSalonState.activeChaseAttack) {
        const elapsedMs = nowMsForGesture - liveSalonState.activeChaseAttack.startedAtMs;
        if (elapsedMs > 460) {
          liveSalonState.activeChaseAttack = null;
        } else {
          const u = THREE.MathUtils.clamp(elapsedMs / 460, 0, 1);
          const swing = Math.sin(u * Math.PI);
          const cSmooth = Math.min(1, dt * 20);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.14 * swing, -0.22 * swing, 0, cSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.25 * swing, 0.45 * swing, -0.18, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.35 * swing, 0, 0, cSmooth);
        }
      }

      // Seated at Highlands Coffee Table, Shop Kem & BÃ¡nh má»³ Bistro Table, OR Central Fountain Bench:
      // upright relaxed pose + flush thighs/feet + randomized relaxed poses for any non-phone/free arm!
      if (
        (isSeatedCafe && seatedCafeSeat) ||
        (isSeatedBakery && seatedBakerySeat) ||
        (isSeatedFountain && seatedFountainSeat)
      ) {
        const cafeSmooth = Math.min(1, dt * 10);
        const breath = Math.sin(t * 1.6) * 0.012;
        const driftL = Math.sin(t * 0.43 + 0.7) * 0.036 + Math.sin(t * 0.25 + 1.9) * 0.022;
        const driftR = Math.sin(t * 0.37 + 2.3) * 0.036 + Math.cos(t * 0.22 + 0.8) * 0.022;
        const hasTableInFront = isSeatedCafe || isSeatedBakery;
        const sipRemainingMs = isSeatedCafe
          ? store.cafeDrinkAnimUntil - nowMsForGesture
          : isSeatedBakery
            ? store.bakeryEatAnimUntil - nowMsForGesture
            : -1;
        const sipDuration = isSeatedBakery ? 1750 : 1400;
        const isSipping = (isSeatedCafe || isSeatedBakery) && sipRemainingMs > 0;
        const sipU = isSipping ? THREE.MathUtils.clamp(1 - sipRemainingMs / sipDuration, 0, 1) : 0;
        const sipArc = isSipping ? Math.sin(sipU * Math.PI) : 0;
        const isPhoneActive =
          isSeatedFountain ||
          (isSeatedCafe && store.isCafePhoneBrowsing) ||
          (isSeatedBakery && store.isBakeryPhoneBrowsing);
        const hasHeldHandOrder =
          (isSeatedCafe && store.carriedCafeOrder !== null) ||
          (isSeatedBakery && store.carriedBakeryOrder !== null);

        // Upright seated torso leaning very slightly forward
        applyCharacterSpaceBoneRotation(rig.pelvis, -0.05, 0, 0, cafeSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.04 + breath, 0, 0, cafeSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.04 + breath, 0, 0, cafeSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, 0.02, 0, 0, cafeSmooth);

        // Seated legs resting naturally on seat surface with feet clear above floor
        const chairThighPitch = isHuongChar ? -1.46 : -1.52;
        const chairCalfPitch = isHuongChar ? 1.42 : 1.50;
        const chairFootPitch = isHuongChar ? 0.04 : 0.02;
        applyCharacterSpaceBoneRotation(rig.thigh_l, chairThighPitch, 0.05, 0.07, cafeSmooth);
        applyCharacterSpaceBoneRotation(rig.thigh_r, chairThighPitch, -0.05, -0.07, cafeSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, chairCalfPitch, 0, 0, cafeSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, chairCalfPitch, 0, 0, cafeSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, chairFootPitch, 0, 0, cafeSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, chairFootPitch, 0, 0, cafeSmooth);

        if (isSipping) {
          screenLitRef.current = 0;
          const chewNod = isSeatedBakery && sipU > 0.45 && sipU < 0.85 ? Math.sin(t * 11.5) * 0.025 : 0;
          // Lift LEFT hand smoothly from ABOVE the tabletop toward lips to eat gelato/bread/cake or sip (phone is on table!)
          applyCharacterSpaceBoneRotation(rig.neck_01, -0.08 * sipArc + chewNod * 0.4, 0, 0, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.head, -0.10 * sipArc + chewNod, 0, -0.03 * sipArc, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.06 - 0.28 * sipArc, -0.26 - 0.16 * sipArc, 0.16, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -1.70 - 0.46 * sipArc, -0.22 * sipArc, -0.12, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, -0.14 * sipArc, 0, 0.08, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.index_01_l, 0.62, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.index_02_l, 0.72, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.middle_01_l, 0.68, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.middle_02_l, 0.76, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.ring_01_l, 0.70, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.ring_02_l, 0.74, 0, 0, cafeSmooth);
          // Free right arm uses randomized natural seated rest posture
          const freeR = computeNaturalSeatedFreeArmPose(t, 'right', hasTableInFront, 2.3);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, freeR.upperPitch, freeR.upperYaw, freeR.upperRoll, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, freeR.lowerPitch, freeR.lowerYaw, freeR.lowerRoll, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, freeR.handPitch, 0, freeR.handRoll, cafeSmooth);
        } else if (isPhoneActive) {
          screenLitRef.current = 1;
          const scrollNod = Math.sin(t * 2.6) * 0.025;
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.14, 0, 0, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.18 + scrollNod, Math.sin(t * 0.7) * 0.05, 0, cafeSmooth);
          applyCharacterSpaceBoneRotation(
            rig.upperarm_r,
            hasTableInFront ? -1.04 + driftR * 0.25 : -0.74 + driftR * 0.25,
            0.30,
            -0.14,
            cafeSmooth
          );
          applyCharacterSpaceBoneRotation(
            rig.lowerarm_r,
            hasTableInFront ? -1.84 + scrollNod : -1.58 + scrollNod,
            0.24,
            0.20,
            cafeSmooth
          );
          applyCharacterSpaceBoneRotation(rig.hand_r, -0.02, 0, -0.10, cafeSmooth);
          if (hasHeldHandOrder) {
            // Hold cup/gelato/pastry steadily in left hand ABOVE tabletop while browsing phone in right hand
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.06 + driftL * 0.30, -0.22, 0.14, cafeSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, -1.72 + driftR * 0.25, -0.12, -0.08, cafeSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_l, -0.02, 0, 0.04, cafeSmooth);
          } else {
            // Free non-phone LEFT arm smoothly varies naturally (down by torso / across stomach / open V / relaxed rest)
            const freeL = computeNaturalSeatedFreeArmPose(t, 'left', hasTableInFront, 5.1);
            applyCharacterSpaceBoneRotation(rig.upperarm_l, freeL.upperPitch, freeL.upperYaw, freeL.upperRoll, cafeSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, freeL.lowerPitch, freeL.lowerYaw, freeL.lowerRoll, cafeSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_l, freeL.handPitch, 0, freeL.handRoll, cafeSmooth);
          }
        } else if (hasHeldHandOrder) {
          screenLitRef.current = 0;
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.02, Math.sin(t * 0.55) * 0.08, 0, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.03, Math.sin(t * 0.55) * 0.14, 0, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.06 + driftL * 0.40, -0.22 + driftR * 0.25, 0.14, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -1.72 + driftR * 0.35, -0.12, -0.08, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, -0.02 + driftL * 0.4, 0, 0.04, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.index_01_l, 0.62, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.index_02_l, 0.72, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.middle_01_l, 0.68, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.middle_02_l, 0.76, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.ring_01_l, 0.70, 0, 0, cafeSmooth);
          applyLocalSpaceBoneRotation(rig.ring_02_l, 0.74, 0, 0, cafeSmooth);
          // Free right arm uses randomized natural seated rest posture
          const freeR = computeNaturalSeatedFreeArmPose(t, 'right', hasTableInFront, 3.2);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, freeR.upperPitch, freeR.upperYaw, freeR.upperRoll, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, freeR.lowerPitch, freeR.lowerYaw, freeR.lowerRoll, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, freeR.handPitch, 0, freeR.handRoll, cafeSmooth);
        } else {
          screenLitRef.current = 0;
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.02, Math.sin(t * 0.48) * 0.10, 0, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.02, Math.sin(t * 0.48) * 0.18, 0.02 * Math.sin(t * 0.35), cafeSmooth);
          const freeL = computeNaturalSeatedFreeArmPose(t, 'left', hasTableInFront, 1.9);
          const freeR = computeNaturalSeatedFreeArmPose(t, 'right', hasTableInFront, 4.4);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, freeL.upperPitch, freeL.upperYaw, freeL.upperRoll, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, freeL.lowerPitch, freeL.lowerYaw, freeL.lowerRoll, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, freeL.handPitch, 0, freeL.handRoll, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, freeR.upperPitch, freeR.upperYaw, freeR.upperRoll, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, freeR.lowerPitch, freeR.lowerYaw, freeR.lowerRoll, cafeSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, freeR.handPitch, 0, freeR.handRoll, cafeSmooth);
        }
      }

      // Seated at Golden Gate BBQ Table:
      // - While EATING ('eat'): LEFT palm turned UP toward sky cradling rice bowl, RIGHT hand pinching chopsticks with thumb+index+middle,
      //   reaching straight forward & dipping to grill/pot then folding in a clean V to mouth with slight head bow; iPhone rests on table!
      // - While GRILLING / DRINKING: phone rests on table, left free arm relaxed naturally.
      // - When IDLE (bowl/cup/utensils placed back down on table): holds & views orange iPhone 17 in right hand, left arm relaxed!
      if (isSeatedBbq && seatedBbqSeat) {
        const bbqSmooth = Math.min(1, dt * 12);
        const breath = Math.sin(t * 1.65) * 0.010;
        const bDriftL = Math.sin(t * 0.40 + 1.1) * 0.028 + Math.sin(t * 0.23 + 0.4) * 0.016;
        const bDriftR = Math.sin(t * 0.35 + 2.6) * 0.028 + Math.cos(t * 0.21 + 1.3) * 0.016;
        const bbqRemMs = liveBbqState.playerActionUntilMs - nowMsForGesture;
        const act = bbqRemMs > 0 ? liveBbqState.playerAction : 'none';

        applyCharacterSpaceBoneRotation(rig.pelvis, -0.04, 0, 0, bbqSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.05 + breath, 0, 0, bbqSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.04 + breath, 0, 0, bbqSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, 0.02, 0, 0, bbqSmooth);

        // Seated legs bent cleanly so thighs rest flush along chair cushion & feet stay clear of floor
        const bbqThighPitch = isHuongChar ? -1.47 : -1.53;
        const bbqCalfPitch = isHuongChar ? 1.43 : 1.51;
        const bbqFootPitch = isHuongChar ? 0.04 : 0.02;
        applyCharacterSpaceBoneRotation(rig.thigh_l, bbqThighPitch, 0.06, 0.08, bbqSmooth);
        applyCharacterSpaceBoneRotation(rig.thigh_r, bbqThighPitch, -0.06, -0.08, bbqSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, bbqCalfPitch, 0, 0, bbqSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, bbqCalfPitch, 0, 0, bbqSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, bbqFootPitch, 0, 0, bbqSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, bbqFootPitch, 0, 0, bbqSmooth);

        if (act === 'eat') {
          screenLitRef.current = 0;
          // LEFT HAND: Palm turned UP facing the sky cradling the rice bowl cleanly under chin/chest!
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.04 + bDriftL * 0.3, -0.22 + bDriftR * 0.18, 0.16, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -1.74 + bDriftR * 0.25, -0.36, -0.96, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, 0.20 + bDriftL * 0.25, -0.14, -1.14, bbqSmooth);
          // Cupped sky-facing palm fingers cradling the ceramic bowl underside
          applyLocalSpaceBoneRotation(rig.thumb_01_l, 0.18, 0.42, -0.26, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.thumb_02_l, 0.22, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.index_01_l, 0.24, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.index_02_l, 0.30, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.middle_01_l, 0.28, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.middle_02_l, 0.34, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.ring_01_l, 0.32, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.ring_02_l, 0.38, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.pinky_01_l, 0.36, 0, 0, bbqSmooth);

          // RIGHT HAND: Realistic BBQ eating cycle (2700ms):
          //   Phase 1 (0..0.34): Straighten arm forward & dip down over grill/hotpot to clamp food
          //   Phase 2 (0.34..0.68): Fold elbow into a clean V bringing chopstick tips to mouth + head bows slightly down!
          //   Phase 3 (0.68..1.0): Relax back & chew happily!
          const u = THREE.MathUtils.clamp(1 - bbqRemMs / 2700, 0, 1);
          let armPitch = -1.06;
          let armYaw = 0.24;
          let forePitch = -1.66;
          let foreYaw = 0.16;
          let handPitch = 0.02;
          let neckPitch = 0.06;
          let headPitch = 0.08;

          if (u < 0.34) {
            // Straight forward reach & gentle downward dip to pick food from grill/pot
            const p = u / 0.34;
            const reach = Math.sin(p * Math.PI);
            const dip = p > 0.30 && p < 0.85 ? Math.sin(((p - 0.30) / 0.55) * Math.PI) : 0;
            armPitch = THREE.MathUtils.lerp(-1.10, -1.42, reach) + 0.10 * dip;
            armYaw = THREE.MathUtils.lerp(0.22, 0.14, reach);
            forePitch = THREE.MathUtils.lerp(-1.40, -0.28, reach); // arm extends straight forward!
            foreYaw = THREE.MathUtils.lerp(0.14, 0.08, reach);
            handPitch = 0.24 * dip;
            neckPitch = 0.06 + 0.06 * reach;
            headPitch = 0.08 + 0.09 * reach;
          } else if (u < 0.68) {
            // Smooth V-fold at the elbow bringing chopsticks directly toward mouth + head bows slightly down to eat!
            const p = (u - 0.34) / 0.34;
            const fold = p < 0.55 ? (p / 0.55) * (p / 0.55) * (3 - 2 * (p / 0.55)) : 1.0;
            armPitch = THREE.MathUtils.lerp(-1.26, -0.92, fold);
            armYaw = THREE.MathUtils.lerp(0.18, 0.44, fold);
            forePitch = THREE.MathUtils.lerp(-0.52, -2.28, fold); // crisp V-angle bend toward mouth!
            foreYaw = THREE.MathUtils.lerp(0.12, 0.34, fold);
            handPitch = THREE.MathUtils.lerp(0.14, -0.22, fold);
            neckPitch = THREE.MathUtils.lerp(0.10, 0.17, fold); // slight head bow toward chopsticks
            headPitch = THREE.MathUtils.lerp(0.14, 0.25, fold);
          } else {
            // Lower back smoothly & chew with happy micro head bob
            const p = (u - 0.68) / 0.32;
            const ease = p * p * (3 - 2 * p);
            const chewBob = Math.sin(t * 11.5) * 0.026 * (1 - p * 0.4);
            armPitch = THREE.MathUtils.lerp(-0.92, -1.06, ease);
            armYaw = THREE.MathUtils.lerp(0.44, 0.24, ease);
            forePitch = THREE.MathUtils.lerp(-2.28, -1.66, ease);
            foreYaw = THREE.MathUtils.lerp(0.34, 0.16, ease);
            handPitch = THREE.MathUtils.lerp(-0.22, 0.02, ease);
            neckPitch = THREE.MathUtils.lerp(0.15, 0.05, ease) + chewBob * 0.4;
            headPitch = THREE.MathUtils.lerp(0.22, 0.06, ease) + chewBob;
          }

          applyCharacterSpaceBoneRotation(rig.neck_01, neckPitch, 0, 0, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.head, headPitch, 0, 0, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, armPitch, armYaw, -0.14, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, forePitch, foreYaw, 0.10, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, handPitch, 0.08, -0.10, bbqSmooth);

          // Authentic chopsticks pincer grip: thumb + index + middle fingers pinching the sticks; ring/pinky curled underneath
          const pinchPulse = u > 0.18 && u < 0.34 ? 0.14 : 0;
          applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.42 + pinchPulse, -0.52, 0.44, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.36 + pinchPulse * 0.5, -0.18, 0.12, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.index_01_r, 0.42 + pinchPulse, 0, -0.06, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.index_02_r, 0.56 + pinchPulse, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.index_03_r, 0.34, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.middle_01_r, 0.54 + pinchPulse * 0.6, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.middle_02_r, 0.64, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.middle_03_r, 0.38, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.ring_01_r, 0.84, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.ring_02_r, 0.96, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.pinky_01_r, 0.88, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.pinky_02_r, 0.94, 0, 0, bbqSmooth);
        } else if (act === 'grill') {
          screenLitRef.current = 0;
          const flip = Math.sin(t * 7.2);
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.10, 0, 0, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.14, flip * 0.06, 0, bbqSmooth);
          // Left free arm uses natural randomized seated rest pose
          const freeL = computeNaturalSeatedFreeArmPose(t, 'left', true, 4.1);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, freeL.upperPitch, freeL.upperYaw, freeL.upperRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, freeL.lowerPitch, freeL.lowerYaw, freeL.lowerRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, freeL.handPitch, 0, freeL.handRoll, bbqSmooth);
          // Raised forward shoulder & horizontal forearm so tongs operate cleanly ABOVE the sizzling tabletop grill!
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.24 + flip * 0.07, 0.24, -0.14, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.58 + flip * 0.10, 0.16, 0.08, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, 0.04 + flip * 0.14, 0, -0.08, bbqSmooth);
        } else if (act === 'drink') {
          screenLitRef.current = 0;
          // Left free arm uses natural randomized seated rest pose
          const freeL = computeNaturalSeatedFreeArmPose(t, 'left', true, 4.3);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, freeL.upperPitch, freeL.upperYaw, freeL.upperRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, freeL.lowerPitch, freeL.lowerYaw, freeL.lowerRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, freeL.handPitch, 0, freeL.handRoll, bbqSmooth);

          // Lift chilled BBQ drink cup cleanly from ABOVE the tabletop up to lips!
          const u = THREE.MathUtils.clamp(1 - bbqRemMs / 2400, 0, 1);
          let raise = 0;
          let neckPitch = 0.03;
          let headPitch = 0.03;

          if (u < 0.32) {
            const p = u / 0.32;
            raise = p * p * (3 - 2 * p);
            neckPitch = THREE.MathUtils.lerp(0.03, 0.09, raise);
            headPitch = THREE.MathUtils.lerp(0.03, 0.13, raise);
          } else if (u < 0.76) {
            raise = 1.0;
            const sipP = (u - 0.32) / 0.44;
            const sipWave = Math.sin(sipP * Math.PI);
            neckPitch = 0.08 - 0.10 * sipWave;
            headPitch = 0.12 - 0.15 * sipWave;
          } else {
            const p = (u - 0.76) / 0.24;
            const down = p * p * (3 - 2 * p);
            raise = 1 - down;
            neckPitch = THREE.MathUtils.lerp(0.06, 0.01, down);
            headPitch = THREE.MathUtils.lerp(0.08, 0.01, down);
          }

          applyCharacterSpaceBoneRotation(rig.neck_01, neckPitch, 0, 0, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.head, headPitch, 0, -0.02 * raise, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.06 - 0.24 * raise, 0.24 + 0.20 * raise, -0.12, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.68 - 0.52 * raise, 0.14 + 0.14 * raise, 0.08, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, -0.02 - 0.18 * raise, 0, -0.06, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.index_01_r, 0.64, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.middle_01_r, 0.68, 0, 0, bbqSmooth);
          applyLocalSpaceBoneRotation(rig.ring_01_r, 0.70, 0, 0, bbqSmooth);
        } else if (store.isBbqPhoneBrowsing) {
          // Browsing Cosmic Orange iPhone 17 in RIGHT hand while seated at BBQ table
          screenLitRef.current = 1;
          const scrollNod = Math.sin(t * 2.5) * 0.024;
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.14, 0, 0, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.19 + scrollNod, Math.sin(t * 0.65) * 0.05, 0, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.04 + bDriftR * 0.25, 0.30, -0.14, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.84 + scrollNod, 0.24, 0.20, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, -0.02, 0, -0.10, bbqSmooth);
          const freeL = computeNaturalSeatedFreeArmPose(t, 'left', true, 4.7);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, freeL.upperPitch, freeL.upperYaw, freeL.upperRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, freeL.lowerPitch, freeL.lowerYaw, freeL.lowerRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, freeL.handPitch, 0, freeL.handRoll, bbqSmooth);
        } else {
          // Idle seated at BBQ with iPhone resting flat on the tabletop: both hands rest naturally above table / in lap!
          screenLitRef.current = 0;
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.03, Math.sin(t * 0.45) * 0.09, 0, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.04, Math.sin(t * 0.45) * 0.16, 0.02 * Math.sin(t * 0.35), bbqSmooth);
          const freeL = computeNaturalSeatedFreeArmPose(t, 'left', true, 1.9);
          const freeR = computeNaturalSeatedFreeArmPose(t, 'right', true, 4.4);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, freeL.upperPitch, freeL.upperYaw, freeL.upperRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, freeL.lowerPitch, freeL.lowerYaw, freeL.lowerRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, freeL.handPitch, 0, freeL.handRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, freeR.upperPitch, freeR.upperYaw, freeR.upperRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, freeR.lowerPitch, freeR.lowerYaw, freeR.lowerRoll, bbqSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, freeR.handPitch, 0, freeR.handRoll, bbqSmooth);
        }
      }

      // Interactive Restroom Poses: Toilet Sitting + Phone Browsing, 3-Second Hand-Washing, and Stall Door Kick!
      if (liveRestroomState.toiletSession.active) {
        const ts = liveRestroomState.toiletSession;
        const elapsed = nowMsForGesture - ts.phaseStartedAtMs;
        let sitBlend = 0;
        if (ts.phase === 'seated') {
          sitBlend = 1;
        } else if (ts.phase === 'entering') {
          const u = THREE.MathUtils.clamp(elapsed / 1150, 0, 1);
          sitBlend = u >= 0.80 ? THREE.MathUtils.clamp((u - 0.80) / 0.20, 0, 1) : 0;
        } else if (ts.phase === 'exiting') {
          const u = THREE.MathUtils.clamp(elapsed / 1100, 0, 1);
          sitBlend = u < 0.36 ? 1 - THREE.MathUtils.clamp(u / 0.36, 0, 1) : 0;
        }
        if (sitBlend > 0.02) {
          const wcSmooth = Math.min(1, dt * 14);
          screenLitRef.current = sitBlend > 0.7 ? 1 : 0;
          const scrollNod = Math.sin(t * 2.5) * 0.022 * sitBlend;
          applyCharacterSpaceBoneRotation(rig.pelvis, -0.04 * sitBlend, 0, 0, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.10 * sitBlend, 0, 0, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.10 * sitBlend, 0, 0, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.05 * sitBlend, 0, 0, wcSmooth);
          // Flat seated posture on porcelain toilet seat (thighs horizontal, knees bent, feet clear of tile floor)
          const wcThighPitch = isHuongChar ? -1.47 : -1.54;
          const wcCalfPitch = isHuongChar ? 1.43 : 1.52;
          const wcFootPitch = isHuongChar ? 0.04 : 0.02;
          applyCharacterSpaceBoneRotation(rig.thigh_l, wcThighPitch * sitBlend, 0.08 * sitBlend, 0.07 * sitBlend, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, wcThighPitch * sitBlend, -0.08 * sitBlend, -0.07 * sitBlend, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, wcCalfPitch * sitBlend, 0, 0, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, wcCalfPitch * sitBlend, 0, 0, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_l, wcFootPitch * sitBlend, 0, 0, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, wcFootPitch * sitBlend, 0, 0, wcSmooth);
          // Looking down and scrolling smartphone in right hand while sitting on toilet
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.20 * sitBlend, 0, 0, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.26 * sitBlend + scrollNod, Math.sin(t * 0.8) * 0.04, 0, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.58 * sitBlend, 0.34 * sitBlend, -0.14 * sitBlend, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.32 * sitBlend + scrollNod, 0.24 * sitBlend, 0.20 * sitBlend, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, 0.06 * sitBlend, 0, -0.10 * sitBlend, wcSmooth);
          const freeL = computeNaturalSeatedFreeArmPose(t, 'left', false, 6.2);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, freeL.upperPitch * sitBlend, freeL.upperYaw * sitBlend, freeL.upperRoll * sitBlend, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, freeL.lowerPitch * sitBlend, freeL.lowerYaw * sitBlend, freeL.lowerRoll * sitBlend, wcSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, freeL.handPitch * sitBlend, 0, freeL.handRoll * sitBlend, wcSmooth);
        }
      } else if (liveRestroomState.handWash.active) {
        const wSmooth = Math.min(1, dt * 12);
        const rub = Math.sin(t * 10.5);
        screenLitRef.current = 0;
        // Lean slightly over vanity so rubbing hands dip right INSIDE the recessed hollow porcelain sink bowl (below 0.91m quartz rim)!
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.20, 0, 0, wSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.14, 0, 0, wSmooth);
        applyCharacterSpaceBoneRotation(rig.neck_01, 0.20, 0, 0, wSmooth);
        applyCharacterSpaceBoneRotation(rig.head, 0.24, rub * 0.03, 0, wSmooth);
        applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.72, -0.26, 0.12, wSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.52 + rub * 0.09, -0.24, -0.06, wSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_l, 0.14 + rub * 0.14, 0, 0.12, wSmooth);
        applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.72, 0.26, -0.12, wSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.52 - rub * 0.09, 0.24, 0.06, wSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_r, 0.14 - rub * 0.14, 0, -0.12, wSmooth);
      } else if (liveRestroomState.kickDoor.active) {
        const kd = liveRestroomState.kickDoor;
        const u = THREE.MathUtils.clamp((nowMsForGesture - kd.startedAtMs) / 640, 0, 1);
        const k = u < 0.30 ? Math.sin((u / 0.30) * (Math.PI / 2)) : Math.max(0, Math.cos(((u - 0.30) / 0.70) * (Math.PI / 2)));
        const kSmooth = Math.min(1, dt * 20);
        screenLitRef.current = 0;
        applyCharacterSpaceBoneRotation(rig.pelvis, -0.18 * k, 0.12 * k, 0, kSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, -0.14 * k, 0, 0, kSmooth);
        applyCharacterSpaceBoneRotation(rig.thigh_r, -1.55 * k, 0, -0.06 * k, kSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, 0.12 * k, 0, 0, kSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, 0.24 * k, 0, 0, kSmooth);
        applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.55 * k, -0.18 * k, 0.22 * k, kSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, -1.10 * k, 0, -0.12 * k, kSmooth);
        applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.55 * k, 0.18 * k, -0.22 * k, kSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.10 * k, 0, 0.12 * k, kSmooth);
      }

      // Phase-1 Stand-Straight-Up Skeleton Unbend from ANY seat ("Äá»©ng tháº³ng dáº­y -> BÆ°á»›c ra")
      if (standUpAnimRef.current.active) {
        const su = standUpAnimRef.current;
        const suElapsed = t - su.startedAt;
        if (suElapsed < su.standDur) {
          const p = THREE.MathUtils.clamp(suElapsed / su.standDur, 0, 1);
          const ease = p * p * (3 - 2 * p);
          const sitFactor = 1 - ease; // 1 = seated bend, 0 = fully upright
          const momentumLean = Math.sin(p * Math.PI); // natural forward torso lean while pushing up from seat
          const suSmooth = Math.min(1, dt * 16);

          applyCharacterSpaceBoneRotation(rig.pelvis, -0.05 * sitFactor + 0.12 * momentumLean, 0, 0, suSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.04 * sitFactor + 0.14 * momentumLean, 0, 0, suSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.04 * sitFactor + 0.10 * momentumLean, 0, 0, suSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.02 * sitFactor + 0.05 * momentumLean, 0, 0, suSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_l, -1.50 * sitFactor, 0.04 * sitFactor, 0.05 * sitFactor, suSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, -1.50 * sitFactor, -0.04 * sitFactor, -0.05 * sitFactor, suSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 1.48 * sitFactor, 0, 0, suSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 1.48 * sitFactor, 0, 0, suSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_l, 0.02 * sitFactor, 0, 0, suSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, 0.02 * sitFactor, 0, 0, suSmooth);
        }
      }

      // Unified Reach-and-Grab Pickup Animation (extends non-phone hand, bends slightly if item is low, commits grab ONCE at apex!)
      if (livePickupAnim.active) {
        const pu = (nowMsForGesture - livePickupAnim.startedAtMs) / livePickupAnim.durationMs;
        if (pu >= 0.46 && !livePickupAnim.committed) {
          livePickupAnim.committed = true;
          const grabCb = livePickupAnim.onGrab;
          livePickupAnim.onGrab = null;
          if (grabCb) grabCb();
        }
        if (pu >= 1.0) {
          livePickupAnim.active = false;
        } else if (pu >= 0) {
          const reach = Math.sin(pu * Math.PI);
          const pSmooth = Math.min(1, dt * 16);
          const lowBend = livePickupAnim.seatedReach
            ? 0
            : THREE.MathUtils.clamp((0.76 - livePickupAnim.targetY) / 0.64, 0, 1);

          if (!livePickupAnim.seatedReach) {
            const dxItem = livePickupAnim.targetX - root.position.x;
            const dzItem = livePickupAnim.targetZ - root.position.z;
            if (Math.hypot(dxItem, dzItem) > 0.08) {
              const targetYaw = Math.atan2(dxItem, dzItem);
              let yd = targetYaw - root.rotation.y;
              while (yd > Math.PI) yd -= Math.PI * 2;
              while (yd < -Math.PI) yd += Math.PI * 2;
              root.rotation.y += yd * Math.min(1, dt * 14);
            }
            // Slight graceful knee/torso bend when picking up low items; light forward lean when picking up table/counter items
            root.position.y = THREE.MathUtils.lerp(
              root.position.y,
              floorBaseYRef.current - 0.19 * lowBend * reach,
              pSmooth
            );
            applyCharacterSpaceBoneRotation(rig.pelvis, (0.06 + 0.32 * lowBend) * reach, 0.08 * reach, 0, pSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_01, (0.14 + 0.24 * lowBend) * reach, 0.06 * reach, 0, pSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_02, (0.12 + 0.20 * lowBend) * reach, 0.05 * reach, 0, pSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_03, (0.08 + 0.14 * lowBend) * reach, 0, 0, pSmooth);
            applyCharacterSpaceBoneRotation(rig.neck_01, (0.10 + 0.14 * lowBend) * reach, 0, 0, pSmooth);
            applyCharacterSpaceBoneRotation(rig.head, (0.12 + 0.16 * lowBend) * reach, 0, 0, pSmooth);
            if (lowBend > 0.05) {
              applyCharacterSpaceBoneRotation(rig.thigh_l, -0.78 * lowBend * reach, 0.05 * reach, 0.08 * reach, pSmooth);
              applyCharacterSpaceBoneRotation(rig.calf_l, 1.12 * lowBend * reach, 0, 0, pSmooth);
              applyCharacterSpaceBoneRotation(rig.foot_l, -0.20 * lowBend * reach, 0, 0, pSmooth);
              applyCharacterSpaceBoneRotation(rig.thigh_r, -0.64 * lowBend * reach, -0.05 * reach, -0.08 * reach, pSmooth);
              applyCharacterSpaceBoneRotation(rig.calf_r, 0.96 * lowBend * reach, 0, 0, pSmooth);
              applyCharacterSpaceBoneRotation(rig.foot_r, -0.16 * lowBend * reach, 0, 0, pSmooth);
            }
          } else {
            // Seated reach forward onto cafÃ© table without leaving chair
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.20 * reach, 0.08 * reach, 0, pSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_02, 0.16 * reach, 0.06 * reach, 0, pSmooth);
            applyCharacterSpaceBoneRotation(rig.head, 0.14 * reach, 0, 0, pSmooth);
          }

          // Extend reaching arm (default left/non-phone hand) and close fingers around item right at apex!
          const fingerCurl = pu < 0.42 ? 0.16 * reach : 0.78;
          if (livePickupAnim.hand === 'left') {
            applyCharacterSpaceBoneRotation(
              rig.upperarm_l,
              -(0.86 + 0.36 * lowBend) * reach,
              -0.18 * reach,
              0.08 * reach,
              pSmooth
            );
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, (-0.28 + 0.14 * lowBend) * reach, -0.06 * reach, 0, pSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_l, 0.14 * reach, 0, 0.04 * reach, pSmooth);
            for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
              applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], fingerCurl, 0, 0, pSmooth);
              applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], fingerCurl * 1.12, 0, 0, pSmooth);
              applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], fingerCurl * 0.82, 0, 0, pSmooth);
            }
          } else {
            applyCharacterSpaceBoneRotation(
              rig.upperarm_r,
              -(0.86 + 0.36 * lowBend) * reach,
              0.18 * reach,
              -0.08 * reach,
              pSmooth
            );
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, (-0.28 + 0.14 * lowBend) * reach, 0.06 * reach, 0, pSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, 0.14 * reach, 0, -0.04 * reach, pSmooth);
            for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
              applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], fingerCurl, 0, 0, pSmooth);
              applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], fingerCurl * 1.12, 0, 0, pSmooth);
              applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], fingerCurl * 0.82, 0, 0, pSmooth);
            }
          }
        }
      }

      // Standing food-stealing quick snatch gesture at an occupied BBQ table!
      if (
        !isSeatedBbq &&
        !isSeatedCafe &&
        !isSeatedBakery &&
        !isSeatedFountain &&
        !isCarActive &&
        !isRidingScooter &&
        liveBbqState.playerAction === 'steal' &&
        liveBbqState.playerActionUntilMs > nowMsForGesture
      ) {
        const u = THREE.MathUtils.clamp(
          1 - (liveBbqState.playerActionUntilMs - nowMsForGesture) / 1500,
          0,
          1
        );
        const reach = Math.sin(u * Math.PI);
        const sSmooth = Math.min(1, dt * 16);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.16 * reach, -0.10 * reach, 0, sSmooth);
        applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.15 * reach, 0.24 * reach, -0.10, sSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.42 * reach, 0, 0, sSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_r, 0.28 * reach, 0, 0, sSmooth);
      }

      // Hyundai Tucson Door-Opening, Closing & Seated Driver Pose (Both Hands on Steering Wheel + Right Foot on Gas Pedal!)
      if (isCarActive) {
        screenLitRef.current = 0;
        const driveSmooth = Math.min(1, dt * 12);

        if (carState === 'opening_door' || carState === 'closing_door') {
          // Reach right arm smoothly forward to pull open or push shut the Hyundai Tucson driver door!
          const doorReach =
            carState === 'opening_door'
              ? Math.sin(THREE.MathUtils.clamp((t - ca.phaseStart) / 0.72, 0, 1) * Math.PI * 0.85)
              : Math.sin(THREE.MathUtils.clamp((t - ca.phaseStart) / 0.58, 0, 1) * Math.PI);
          applyCharacterSpaceBoneRotation(rig.pelvis, 0.04 * doorReach, 0.12 * doorReach, 0, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.06 * doorReach, 0.10 * doorReach, 0, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.05 * doorReach, 0.08 * doorReach, 0, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.16 * doorReach - 0.12, 0.18 * doorReach, -0.14, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.46 * doorReach - 0.14, 0, 0, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, 0.10, 0, 0, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.14, 0, 0.10, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.22, 0, 0, driveSmooth);
          for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
            applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.55 * doorReach, 0, 0, driveSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 0.82 * doorReach, 0, 0, driveSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.55 * doorReach, 0, 0, driveSmooth);
          }
        } else {
          // Seated Driver Pose (entering -> seated -> exiting):
          // Upright attentive driving posture, both hands gripping the 3-spoke Tucson steering wheel & turning with steerAngle,
          // and right foot physically pressing down on the accelerator pedal when "Tiáº¿n" is held!
          const seatBlend =
            carState === 'seated'
              ? 1
              : carState === 'entering'
                ? THREE.MathUtils.clamp((t - ca.phaseStart) / 0.62, 0, 1)
                : 1 - THREE.MathUtils.clamp((t - ca.phaseStart - 0.28) / 0.54, 0, 1);

          const steer = liveCarState.steerAngle; // +left, -right (rad, up to Â±0.56)
          const gas = liveCarState.gasPedal; // 0..1 when "Tiáº¿n" pressed
          const steerWheelFollow = THREE.MathUtils.clamp(steer * 0.92, -0.52, 0.52);

          // Relaxed seated spine aligned against driver leather backrest
          applyCharacterSpaceBoneRotation(rig.pelvis, -0.10 * seatBlend, 0, 0, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, -0.05 * seatBlend, steerWheelFollow * 0.08 * seatBlend, 0, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, -0.04 * seatBlend, steerWheelFollow * 0.06 * seatBlend, 0, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.02 * seatBlend, 0, 0, driveSmooth);

          // Attentive head looking ahead through windshield (glancing naturally into turns & over shoulder when reversing!)
          const lookReverseYaw = liveCarState.speed < -0.15 ? -0.42 : steer * 0.45;
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.02 * seatBlend, lookReverseYaw * 0.35 * seatBlend, 0, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.03 * seatBlend, lookReverseYaw * 0.65 * seatBlend, -steer * 0.08 * seatBlend, driveSmooth);

          // Seated thighs & knees: left foot resting on dead-pedal, right leg reaching & pressing gas pedal!
          applyCharacterSpaceBoneRotation(rig.thigh_l, -1.48 * seatBlend, 0.04 * seatBlend, 0.06 * seatBlend, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 1.30 * seatBlend, 0, -0.02 * seatBlend, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_l, 0.16 * seatBlend, 0, 0, driveSmooth);

          // Right leg extends slightly forward onto gas pedal; foot plantar-flexes visibly as gas pedal depresses!
          applyCharacterSpaceBoneRotation(rig.thigh_r, (-1.44 + gas * 0.04) * seatBlend, -0.03 * seatBlend, -0.05 * seatBlend, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, (1.14 - gas * 0.09) * seatBlend, 0, 0.02 * seatBlend, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, (0.14 + gas * 0.48) * seatBlend, 0, 0, driveSmooth);

          // BOTH HANDS gripping 9-o'clock (Left) and 3-o'clock (Right) on the Tucson steering wheel rim!
          // Turning left (+steerWheelFollow) dips left hand slightly & raises right hand along the rim (and vice versa)!
          const armPitchL = (-0.96 + steerWheelFollow * 0.34) * seatBlend;
          const armYawL = (-0.18 - steerWheelFollow * 0.14) * seatBlend;
          const armRollL = (0.14 - steerWheelFollow * 0.12) * seatBlend;
          const elbowPitchL = (-0.64 - steerWheelFollow * 0.18) * seatBlend;

          const armPitchR = (-0.96 - steerWheelFollow * 0.34) * seatBlend;
          const armYawR = (0.18 - steerWheelFollow * 0.14) * seatBlend;
          const armRollR = (-0.14 - steerWheelFollow * 0.12) * seatBlend;
          const elbowPitchR = (-0.64 + steerWheelFollow * 0.18) * seatBlend;

          applyCharacterSpaceBoneRotation(rig.upperarm_l, armPitchL, armYawL, armRollL, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, elbowPitchL, 0, -0.14 * seatBlend, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, 0.08 * seatBlend, 0, 0.18 * seatBlend, driveSmooth);

          applyCharacterSpaceBoneRotation(rig.upperarm_r, armPitchR, armYawR, armRollR, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, elbowPitchR, 0, 0.14 * seatBlend, driveSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, 0.08 * seatBlend, 0, -0.18 * seatBlend, driveSmooth);

          // Both hands' fingers wrapped snugly around the leather steering wheel rim
          for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
            applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 0.72 * seatBlend, 0, 0, driveSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.05 * seatBlend, 0, 0, driveSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.76 * seatBlend, 0, 0, driveSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.72 * seatBlend, 0, 0, driveSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.05 * seatBlend, 0, 0, driveSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.76 * seatBlend, 0, 0, driveSmooth);
          }
          applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.18 * seatBlend, 0, -0.35 * seatBlend, driveSmooth);
          applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.35 * seatBlend, 0, 0, driveSmooth);
          applyLocalSpaceBoneRotation(rig.thumb_03_r, 0.25 * seatBlend, 0, 0, driveSmooth);
        }
      }

      // Seated VinFast Electric Scooter Rider Pose:
      // - Pelvis flush on saddle cushion, both hands gripping handlebars
      // - Right foot planted on flat floorboard
      // - Left foot smoothly extends outward & downward to plant 1 foot firmly on the floor ("chá»‘ng 1 chÃ¢n xuá»‘ng Ä‘áº¥t")
      //   whenever stopped or immediately after hitting furniture/fixtures!
      if (isRidingScooter) {
        screenLitRef.current = 0;
        const rideSmooth = Math.min(1, dt * 13);
        const steer = liveScooterState.steerAngle; // +left, -right
        const throttleTwist =
          liveScooterState.throttleActive || liveScooterState.speed > 0.35 ? 0.24 : 0;
        const footDown = THREE.MathUtils.clamp(liveScooterState.footDownBlend, 0, 1);

        // Brief realistic forward recoil jolt right after hitting an obstacle/prop
        const joltElapsed = (performance.now() - liveScooterState.crashJoltAtMs) / 1000;
        const crashJolt =
          joltElapsed >= 0 && joltElapsed < 0.48
            ? Math.sin((joltElapsed / 0.48) * Math.PI) * Math.exp(-joltElapsed * 3.2)
            : 0;

        const steerLeanFwd = Math.abs(steer) * 0.08;
        applyCharacterSpaceBoneRotation(rig.pelvis, 0.05 + crashJolt * 0.08, 0, -footDown * 0.05, rideSmooth);
        applyCharacterSpaceBoneRotation(
          rig.spine_01,
          0.16 + steerLeanFwd + crashJolt * 0.14,
          steer * 0.18,
          footDown * 0.04,
          rideSmooth
        );
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.12 + crashJolt * 0.12, steer * 0.14, 0, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, 0.08 + crashJolt * 0.08, steer * 0.08, 0, rideSmooth);

        // Attentive rider head looking cleanly ahead into corners (slight startled dip on impact)
        applyCharacterSpaceBoneRotation(rig.neck_01, -0.10 + crashJolt * 0.12, steer * 0.32, 0, rideSmooth);
        applyCharacterSpaceBoneRotation(
          rig.head,
          -0.12 + crashJolt * 0.16,
          steer * 0.56,
          -liveScooterState.leanAngle * 0.45,
          rideSmooth
        );

        // Left Leg: blends smoothly between tucked on footboard (footDown=0) and planted firmly on ground (footDown=1)
        const leftThighPitch = THREE.MathUtils.lerp(-1.04, -0.32, footDown);
        const leftThighYaw = THREE.MathUtils.lerp(0.10, 0.16, footDown);
        const leftThighRoll = THREE.MathUtils.lerp(0.14, 0.38, footDown);
        const leftCalfPitch = THREE.MathUtils.lerp(1.14, 0.24, footDown);
        const leftCalfRoll = THREE.MathUtils.lerp(-0.04, -0.14, footDown);
        const leftFootPitch = THREE.MathUtils.lerp(0.06, 0.06, footDown);
        const leftFootRoll = THREE.MathUtils.lerp(0, -0.22, footDown);

        applyCharacterSpaceBoneRotation(rig.thigh_l, leftThighPitch, leftThighYaw, leftThighRoll, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, leftCalfPitch, 0, leftCalfRoll, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, leftFootPitch, 0, leftFootRoll, rideSmooth);

        // Right Leg: comfortably planted on the flat VinFast floorboard clearing the saddle cleanly
        applyCharacterSpaceBoneRotation(rig.thigh_r, -1.04, -0.10, -0.14, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, 1.14, 0, 0.04, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, 0.06, 0, 0, rideSmooth);

        // Exact 2-bone analytical IK locking both palms onto the live VinFast handlebar rubber grips!
        const forkYaw = steer * 0.85;
        const cosF = Math.cos(forkYaw);
        const sinF = Math.sin(forkYaw);
        root.updateMatrixWorld(true);

        let gxL = 0;
        let gyL = 0;
        let gzL = 0;
        let gxR = 0;
        let gyR = 0;
        let gzR = 0;

        if (
          liveScooterState.rootObj &&
          liveScooterState.leanObj &&
          liveScooterState.forkObj &&
          liveScooterState.leftGripObj &&
          liveScooterState.rightGripObj
        ) {
          // Sync active scooter scene-graph to current-frame state for zero-lag 1:1 world->local grip readout
          liveScooterState.rootObj.position.set(liveScooterState.x, liveScooterState.y, liveScooterState.z);
          liveScooterState.rootObj.rotation.set(0, liveScooterState.yaw, 0);
          liveScooterState.leanObj.rotation.z = liveScooterState.leanAngle;
          liveScooterState.forkObj.rotation.y = forkYaw;
          liveScooterState.rootObj.updateMatrixWorld(true);

          liveScooterState.leftGripObj.getWorldPosition(_ikGripWorldL);
          root.worldToLocal(_ikGripWorldL);
          gxL = _ikGripWorldL.x;
          gyL = _ikGripWorldL.y;
          gzL = _ikGripWorldL.z;

          liveScooterState.rightGripObj.getWorldPosition(_ikGripWorldR);
          root.worldToLocal(_ikGripWorldR);
          gxR = _ikGripWorldR.x;
          gyR = _ikGripWorldR.y;
          gzR = _ikGripWorldR.z;
        } else {
          const riderLocalYOffset = -0.028;
          const riderLocalZOffset = -0.055;
          const computeFallback = (sideSign: 1 | -1): [number, number, number] => {
            const lxFork = sideSign * 0.235;
            const lzFork = -0.141;
            const sx = lxFork * cosF + lzFork * sinF;
            const sy = 1.036;
            const sz = 0.52 - lxFork * sinF + lzFork * cosF;
            const dy = sy - riderLocalYOffset;
            const dz = sz - riderLocalZOffset;
            const cP = Math.cos(-0.025);
            const sP = Math.sin(-0.025);
            return [sx, dy * cP - dz * sP, dy * sP + dz * cP];
          };
          [gxL, gyL, gzL] = computeFallback(1);
          [gxR, gyR, gzR] = computeFallback(-1);
        }

        const fwdPitchL = -0.34;
        const fwdPitchR = -0.34 + throttleTwist * 0.25;
        const fxL = sinF * Math.cos(fwdPitchL);
        const fyL = Math.sin(fwdPitchL);
        const fzL = cosF * Math.cos(fwdPitchL);
        const fxR = sinF * Math.cos(fwdPitchR);
        const fyR = Math.sin(fwdPitchR);
        const fzR = cosF * Math.cos(fwdPitchR);

        solveArmToGripTarget(rig, root, 'left', gxL, gyL, gzL, fxL, fyL, fzL, rideSmooth);
        solveArmToGripTarget(rig, root, 'right', gxR, gyR, gzR, fxR, fyR, fzR, rideSmooth);

        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 0.92, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.18, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.88, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.92, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.18, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.88, 0, 0, rideSmooth);
        }
        applyLocalSpaceBoneRotation(rig.thumb_01_l, 0.45, 0.35, -0.35, rideSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_l, 0.55, 0, 0, rideSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.45, -0.35, 0.35, rideSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.55, 0, 0, rideSmooth);
      } else if (
        !isCarActive &&
        !isSeatedMassage &&
        !isSeatedCafe &&
        !isSeatedBakery &&
        !isSeatedFountain &&
        !isSeatedBbq &&
        !isSeatedSalonNow &&
        !isInRestroomToilet &&
        store.activeSportGear === 'patin'
      ) {
        // Realistic Inline Roller Skating ("TrÆ°á»£t Patin"):
        // Intermittent alternating single-leg diagonal push-off followed by smooth two-skate parallel coasting glide!
        screenLitRef.current = 0;
        const skSmooth = Math.min(1, dt * 13);
        const speedNorm = THREE.MathUtils.clamp(Math.abs(liveSportGearState.speed) / 3.56, 0, 1);
        const p = liveSportGearState.patinPushProgress; // 0 = parallel coasting glide, 0..1 = single-leg push stroke
        const foot = liveSportGearState.patinPushFoot; // +1 = left leg pushes, -1 = right leg pushes
        const pushEnv = p > 0 ? Math.sin(p * Math.PI) : 0;
        // Fast diagonal drive out/back peaking around p=0.52, then smooth recovery tuck back alongside support skate
        const pushOut = p > 0 ? Math.sin(Math.pow(p, 0.82) * Math.PI) : 0;
        const pushL = foot === 1 ? pushOut : 0;
        const pushR = foot === -1 ? pushOut : 0;
        const supportCrouchL = foot === -1 ? pushEnv : 0;
        const supportCrouchR = foot === 1 ? pushEnv : 0;
        // Weight shifts over the gliding support skate during each alternating push
        const shiftSign = p > 0 ? -foot * pushEnv : 0;
        const lean = liveSportGearState.leanAngle;
        // Subtle staggered lead skate during two-foot parallel coasting glide
        const coastLead = (1 - pushEnv) * speedNorm * 0.045 * foot;

        applyCharacterSpaceBoneRotation(
          rig.pelvis,
          0.07 + speedNorm * 0.07 + pushEnv * 0.05,
          shiftSign * 0.11,
          lean * 0.72 + shiftSign * 0.09,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.spine_01,
          0.12 + speedNorm * 0.10 + pushEnv * 0.06,
          -shiftSign * 0.10,
          lean * 0.42 - shiftSign * 0.04,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.08 + speedNorm * 0.06, -shiftSign * 0.07, 0, skSmooth);
        applyCharacterSpaceBoneRotation(
          rig.neck_01,
          -0.08 - speedNorm * 0.05,
          liveSportGearState.steerAngle * 0.35,
          0,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.head,
          -0.08 - speedNorm * 0.05,
          liveSportGearState.steerAngle * 0.55,
          -lean * 0.38,
          skSmooth
        );

        // Left skate: either bends knee as stable gliding support leg OR sweeps diagonally backward & outward to push!
        applyCharacterSpaceBoneRotation(
          rig.thigh_l,
          -0.20 - speedNorm * 0.14 - supportCrouchL * 0.16 + pushL * 0.52 - coastLead,
          0.05 + pushL * 0.16,
          0.06 + pushL * 0.32 - supportCrouchL * 0.04,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.calf_l,
          0.30 + speedNorm * 0.15 + supportCrouchL * 0.22 - pushL * 0.14 + (p > 0.62 && foot === 1 ? (p - 0.62) * 0.55 : 0),
          0,
          -0.03,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(rig.foot_l, -0.06 + pushL * 0.16, 0.06 + pushL * 0.10, -pushL * 0.16, skSmooth);

        // Right skate: alternates cleanly with left skate (diagonal push-off vs bent gliding support knee)
        applyCharacterSpaceBoneRotation(
          rig.thigh_r,
          -0.20 - speedNorm * 0.14 - supportCrouchR * 0.16 + pushR * 0.52 + coastLead,
          -0.05 - pushR * 0.16,
          -0.06 - pushR * 0.32 + supportCrouchR * 0.04,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.calf_r,
          0.30 + speedNorm * 0.15 + supportCrouchR * 0.22 - pushR * 0.14 + (p > 0.62 && foot === -1 ? (p - 0.62) * 0.55 : 0),
          0,
          0.03,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(rig.foot_r, -0.06 + pushR * 0.16, -0.06 - pushR * 0.10, pushR * 0.16, skSmooth);

        // Poised skater balance arms: gentle counter-swing on push stroke, relaxed aerodynamic poise while coasting
        const armSwing = (pushL - pushR) * 0.42;
        applyCharacterSpaceBoneRotation(
          rig.upperarm_l,
          -0.16 - armSwing,
          0.08,
          0.22 + speedNorm * 0.10 + pushR * 0.10,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.lowerarm_l,
          -0.38 - Math.max(0, -armSwing) * 0.32,
          0,
          -0.08,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(rig.hand_l, 0.08, 0, 0.06, skSmooth);

        applyCharacterSpaceBoneRotation(
          rig.upperarm_r,
          -0.16 + armSwing,
          -0.08,
          -0.22 - speedNorm * 0.10 - pushL * 0.10,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.lowerarm_r,
          -0.38 - Math.max(0, armSwing) * 0.32,
          0,
          0.08,
          skSmooth
        );
        applyCharacterSpaceBoneRotation(rig.hand_r, 0.08, 0, -0.06, skSmooth);
      } else if (
        !isCarActive &&
        !isSeatedMassage &&
        !isSeatedCafe &&
        !isSeatedBakery &&
        !isSeatedFountain &&
        !isSeatedBbq &&
        !isSeatedSalonNow &&
        !isInRestroomToilet &&
        store.activeSportGear === 'kick_scooter'
      ) {
        // Standing Youth Kick Scooter Rider Pose â€” both hands solidly gripping T-bar + periodic right-foot floor kick!
        screenLitRef.current = 0;
        const scSmooth = Math.min(1, dt * 14);
        const steer = liveSportGearState.steerAngle;
        const lean = liveSportGearState.leanAngle;
        const speedNorm = THREE.MathUtils.clamp(Math.abs(liveSportGearState.speed) / 6.0, 0, 1);
        const kp = liveSportGearState.kickProgress;
        const kickEnv = kp > 0 ? Math.sin(kp * Math.PI) : 0;
        // Sweep right foot down toward floor (kp 0.1..0.45) then push forcefully backward (kp 0.45..0.85)
        const kickSweep = kp > 0 ? -Math.cos(kp * Math.PI * 1.15) * kickEnv : 0;

        applyCharacterSpaceBoneRotation(rig.pelvis, 0.04 + speedNorm * 0.03 + kickEnv * 0.06, 0.04 - kickEnv * 0.04, lean * 0.55, scSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.08 + speedNorm * 0.04 + kickEnv * 0.05, -0.04 + steer * 0.14, lean * 0.30, scSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.06 + speedNorm * 0.03, steer * 0.10, 0, scSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, 0.04, steer * 0.08, 0, scSmooth);
        applyCharacterSpaceBoneRotation(rig.neck_01, -0.06, steer * 0.30, 0, scSmooth);
        applyCharacterSpaceBoneRotation(rig.head, -0.08, steer * 0.48, -lean * 0.32, scSmooth);

        // Left supporting leg stays planted on deck (bends knee slightly during kick-push dip)
        applyCharacterSpaceBoneRotation(rig.thigh_l, -0.14 - kickEnv * 0.22, 0.04, 0.03, scSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, 0.18 + kickEnv * 0.32, 0, 0, scSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, -0.04 - kickEnv * 0.08, 0.04, 0, scSmooth);

        // Right kicking leg: drops off deck side, pushes backward against floor, lifts back onto deck!
        applyCharacterSpaceBoneRotation(
          rig.thigh_r,
          0.10 + kickSweep * 0.62,
          -0.18 * (1 - kickEnv),
          -0.04 - kickEnv * 0.18,
          scSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.calf_r,
          0.16 + Math.max(0, -kickSweep) * 0.42 + Math.max(0, kickSweep) * 0.28,
          0,
          0,
          scSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.foot_r,
          -0.06 + kickSweep * 0.28,
          -0.22 * (1 - kickEnv),
          0,
          scSmooth
        );

        // Exact 2-bone analytical IK locking both pronated palms onto the live Kick Scooter T-bar rubber grips!
        const scForkYaw = steer;
        const scCos = Math.cos(scForkYaw);
        const scSin = Math.sin(scForkYaw);

        if (liveSportGearState.kickForkObj) {
          liveSportGearState.kickForkObj.rotation.y = scForkYaw;
        }
        if (liveSportGearState.kickBodyObj) {
          liveSportGearState.kickBodyObj.rotation.z = lean * 0.55;
        }
        root.updateMatrixWorld(true);

        let sxL = 0;
        let syL = 0;
        let szL = 0;
        let sxR = 0;
        let syR = 0;
        let szR = 0;

        if (liveSportGearState.kickLeftGripObj && liveSportGearState.kickRightGripObj) {
          liveSportGearState.kickLeftGripObj.getWorldPosition(_ikGripWorldL);
          root.worldToLocal(_ikGripWorldL);
          sxL = _ikGripWorldL.x;
          syL = _ikGripWorldL.y;
          szL = _ikGripWorldL.z;

          liveSportGearState.kickRightGripObj.getWorldPosition(_ikGripWorldR);
          root.worldToLocal(_ikGripWorldR);
          sxR = _ikGripWorldR.x;
          syR = _ikGripWorldR.y;
          szR = _ikGripWorldR.z;
        } else {
          const rollZ = lean * 0.55;
          const cR = Math.cos(rollZ);
          const sR = Math.sin(rollZ);
          const computeKickFallback = (sideSign: 1 | -1): [number, number, number] => {
            const lxFork = sideSign * 0.165;
            const lzFork = -0.1249;
            const bx = lxFork * scCos + lzFork * scSin;
            const by = 1.0882;
            const bz = 0.43 - lxFork * scSin + lzFork * scCos;
            return [bx * cR - by * sR, bx * sR + by * cR, bz];
          };
          [sxL, syL, szL] = computeKickFallback(1);
          [sxR, syR, szR] = computeKickFallback(-1);
        }

        const fwdPitch = -0.40;
        const sfxL = scSin * Math.cos(fwdPitch);
        const sfyL = Math.sin(fwdPitch);
        const sfzL = scCos * Math.cos(fwdPitch);

        solveArmToGripTarget(rig, root, 'left', sxL, syL, szL, sfxL, sfyL, sfzL, scSmooth);
        solveArmToGripTarget(rig, root, 'right', sxR, syR, szR, sfxL, sfyL, sfzL, scSmooth);

        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 0.94, 0, 0, scSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.20, 0, 0, scSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.90, 0, 0, scSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.94, 0, 0, scSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.20, 0, 0, scSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.90, 0, 0, scSmooth);
        }
        applyLocalSpaceBoneRotation(rig.thumb_01_l, 0.45, 0.35, -0.35, scSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_l, 0.55, 0, 0, scSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.45, -0.35, 0.35, scSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.55, 0, 0, scSmooth);
      } else if (store.activeSportGymActivity === 'treadmill') {
        // Energetic Athletic Treadmill Running Pose ("Cháº¡y bá»™ trÃªn mÃ¡y cháº¡y")
        screenLitRef.current = 0;
        const runSmooth = Math.min(1, dt * 16);
        const ph = liveSportGymState.workoutPhase;
        const s = Math.sin(ph);
        const c = Math.cos(ph);
        const spdFactor = THREE.MathUtils.clamp((store.treadmillSpeedKmh - 3) / 13, 0.35, 1.15);

        applyCharacterSpaceBoneRotation(rig.pelvis, 0.08 + spdFactor * 0.05, s * 0.14, -s * 0.04, runSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.12 + spdFactor * 0.06, -s * 0.12, 0, runSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.08, -s * 0.10, 0, runSmooth);
        applyCharacterSpaceBoneRotation(rig.neck_01, -0.08, 0, 0, runSmooth);
        applyCharacterSpaceBoneRotation(rig.head, -0.08, 0, 0, runSmooth);

        // Dynamic running leg cycle
        applyCharacterSpaceBoneRotation(rig.thigh_l, -0.18 + s * 0.68 * spdFactor, 0, 0.02, runSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, 0.42 + Math.max(0, -c) * 0.78 * spdFactor, 0, 0, runSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, -0.12 + c * 0.22, 0, 0, runSmooth);

        applyCharacterSpaceBoneRotation(rig.thigh_r, -0.18 - s * 0.68 * spdFactor, 0, -0.02, runSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, 0.42 + Math.max(0, c) * 0.78 * spdFactor, 0, 0, runSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, -0.12 - c * 0.22, 0, 0, runSmooth);

        // Pumping bent runner arms
        applyCharacterSpaceBoneRotation(rig.upperarm_l, 0.08 - s * 0.64 * spdFactor, 0.06, 0.12, runSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, -1.28 - Math.max(0, -s) * 0.25, 0, -0.06, runSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_l, 0.1, 0, 0, runSmooth);

        applyCharacterSpaceBoneRotation(rig.upperarm_r, 0.08 + s * 0.64 * spdFactor, -0.06, -0.12, runSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.28 - Math.max(0, s) * 0.25, 0, 0.06, runSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_r, 0.1, 0, 0, runSmooth);
      } else if (store.activeSportGymActivity === 'spin_bike') {
        // Athletic Indoor Spin Bike Cycling Pose ("Äáº¡p xe táº­p thá»ƒ lá»±c") â€” pelvis squarely on saddle,
        // pronated closed fists locked accurately onto bullhorn handlebars (x=Â±0.21, y=0.98..1.03, z=0.32..0.42)!
        screenLitRef.current = 0;
        const cSmooth = Math.min(1, dt * 16);
        const ca = liveSportGymState.spinBikeCrankAngle;
        const pedL = Math.cos(ca); // +1 = top dead center (knee high), -1 = bottom dead center (leg extended)
        const pedLFwd = Math.sin(ca); // +1 = pedal forward, -1 = pedal rear
        const pedR = -pedL;
        const pedRFwd = -pedLFwd;
        const torsoBob = Math.sin(ca * 2) * 0.012;

        applyCharacterSpaceBoneRotation(rig.pelvis, 0.22 + torsoBob, 0, pedLFwd * 0.032, cSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.34 + torsoBob, 0, -pedLFwd * 0.022, cSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.24, 0, 0, cSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, 0.10, 0, 0, cSmooth);
        applyCharacterSpaceBoneRotation(rig.neck_01, -0.28, 0, 0, cSmooth);
        applyCharacterSpaceBoneRotation(rig.head, -0.26, Math.sin(t * 0.6) * 0.05, 0, cSmooth);

        // Synchronized circular pedaling legs (hips & knees track orbiting flat pedals smoothly)
        const lThigh = -0.88 - pedL * 0.42 - pedLFwd * 0.14;
        const lCalf = 1.10 + pedL * 0.56 - pedLFwd * 0.12;
        const lFoot = -0.18 - pedL * 0.14 + pedLFwd * 0.10;
        applyCharacterSpaceBoneRotation(rig.thigh_l, lThigh, 0.06, 0.10, cSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, lCalf, 0, 0, cSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, lFoot, 0, 0, cSmooth);

        const rThigh = -0.88 - pedR * 0.42 - pedRFwd * 0.14;
        const rCalf = 1.10 + pedR * 0.56 - pedRFwd * 0.12;
        const rFoot = -0.18 - pedR * 0.14 + pedRFwd * 0.10;
        applyCharacterSpaceBoneRotation(rig.thigh_r, rThigh, -0.06, -0.10, cSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, rCalf, 0, 0, cSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, rFoot, 0, 0, cSmooth);

        // Exact 2-Bone Arm IK locking both closed fists onto the live Spin Bike bullhorn grips!
        if (liveSportGymState.spinBikeLeftGripObj && liveSportGymState.spinBikeRightGripObj) {
          root.updateMatrixWorld(true);
          liveSportGymState.spinBikeLeftGripObj.getWorldPosition(_ikGripWorldL);
          root.worldToLocal(_ikGripWorldL);
          liveSportGymState.spinBikeRightGripObj.getWorldPosition(_ikGripWorldR);
          root.worldToLocal(_ikGripWorldR);
          solveArmToGripTarget(
            rig,
            root,
            'left',
            _ikGripWorldL.x,
            _ikGripWorldL.y,
            _ikGripWorldL.z,
            0,
            -0.38,
            0.92,
            cSmooth
          );
          solveArmToGripTarget(
            rig,
            root,
            'right',
            _ikGripWorldR.x,
            _ikGripWorldR.y,
            _ikGripWorldR.z,
            0,
            -0.38,
            0.92,
            cSmooth
          );
        } else {
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.16, -0.06, 0.10, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.24, 0.52, -0.04, cSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, 0.22, 0.06, 0.04, cSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.16, 0.06, -0.10, cSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.24, -0.52, 0.04, cSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, 0.22, -0.06, -0.04, cSmooth);
        }

        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 0.96, 0, 0, cSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.20, 0, 0, cSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.90, 0, 0, cSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.96, 0, 0, cSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.20, 0, 0, cSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.90, 0, 0, cSmooth);
        }
        applyLocalSpaceBoneRotation(rig.thumb_01_l, 0.46, 0.36, -0.36, cSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_l, 0.56, 0, 0, cSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.46, -0.36, 0.36, cSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.56, 0, 0, cSmooth);
      } else if (store.activeSportGymActivity === 'bench_press') {
        // Supine Bench Press ("Äáº©y táº¡ mÃ¡y náº±m gháº¿ bÄƒng") â€” flat back & glutes on cushion, legs spread WIDE clear of bench pad!
        screenLitRef.current = 0;
        const gSmooth = Math.min(1, dt * 14);
        const rep = liveSportGymState.barbellOffsetY; // 0 = lower chest hold, 1 = full vertical lockout
        applyCharacterSpaceBoneRotation(rig.pelvis, 0.02, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.02, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.02, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, 0.01, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.neck_01, -0.04, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.head, -0.04, 0, 0, gSmooth);
        // Extra-wide athletic stance straddling bench cushion edges cleanly so thighs & calves NEVER sink into the pad!
        applyCharacterSpaceBoneRotation(rig.thigh_l, -0.10, 0.42, 0.54, gSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, 1.56, 0, -0.14, gSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, 0.10, 0.18, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.thigh_r, -0.10, -0.42, -0.54, gSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, 1.56, 0, 0.14, gSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, 0.10, -0.18, 0, gSmooth);
        // Pressing arms: vertical forearms gripping wide knurled barbell (Â±0.33m) straight above upper chest
        const shoulderLift = THREE.MathUtils.lerp(-1.02, -1.54, rep);
        const shoulderOut = THREE.MathUtils.lerp(0.56, 0.24, rep);
        const elbowBend = THREE.MathUtils.lerp(-1.22, -0.12, rep);
        applyCharacterSpaceBoneRotation(rig.upperarm_l, shoulderLift, 0.10, shoulderOut, gSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, elbowBend, 0.52, -0.22 * (1 - rep), gSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_l, -0.08, 0.08, 0.04, gSmooth);
        applyCharacterSpaceBoneRotation(rig.upperarm_r, shoulderLift, -0.10, -shoulderOut, gSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, elbowBend, -0.52, 0.22 * (1 - rep), gSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_r, -0.08, -0.08, -0.04, gSmooth);
        // Tight closed-fist grip with wrapped thumbs around Olympic barbell
        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 1.02, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.24, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.92, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 1.02, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.24, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.92, 0, 0, gSmooth);
        }
        applyLocalSpaceBoneRotation(rig.thumb_01_l, 0.48, 0.38, -0.36, gSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_l, 0.58, 0, 0, gSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.48, -0.38, 0.36, gSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.58, 0, 0, gSmooth);
      } else if (store.activeSportGymActivity === 'cable_pull') {
        // Seated Overhead Lat Pulldown ("KÃ©o táº¡ cÃ¡p trÃªn") â€” buttocks flush on cushion, wide legs straddling pad cleanly!
        screenLitRef.current = 0;
        const gSmooth = Math.min(1, dt * 14);
        const pull = liveSportGymState.cableBarOffsetY; // 0 = overhead stretch, 1 = pulled down to upper chest
        applyCharacterSpaceBoneRotation(rig.pelvis, -0.03, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, -0.02 - pull * 0.06, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, -0.02 - pull * 0.04, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, -0.01, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.neck_01, -0.04 + pull * 0.03, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.head, -0.08 + pull * 0.06, 0, 0, gSmooth);
        // Wide seated legs straddling bench pad cleanly with zero leg-into-cushion clipping
        applyCharacterSpaceBoneRotation(rig.thigh_l, -1.42, 0.26, 0.32, gSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, 1.44, 0, -0.06, gSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, 0.02, 0.10, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.thigh_r, -1.42, -0.26, -0.32, gSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, 1.44, 0, 0.06, gSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, 0.02, -0.10, 0, gSmooth);
        // Wide overhead arms aligned under overhead pulley (z=0.20) pulling lat bar from overhead down to upper chest
        const armRaise = THREE.MathUtils.lerp(-2.52, -1.24, pull);
        const elbowPull = THREE.MathUtils.lerp(-0.22, -1.38, pull);
        const armWide = THREE.MathUtils.lerp(0.42, 0.66, pull);
        applyCharacterSpaceBoneRotation(rig.upperarm_l, armRaise, 0.10, armWide, gSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, elbowPull, 0.46, -0.26, gSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_l, 0.08, 0.08, 0.10, gSmooth);
        applyCharacterSpaceBoneRotation(rig.upperarm_r, armRaise, -0.10, -armWide, gSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, elbowPull, -0.46, 0.26, gSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_r, 0.08, -0.08, -0.10, gSmooth);
        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 1.02, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.24, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.92, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 1.02, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.24, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.92, 0, 0, gSmooth);
        }
        applyLocalSpaceBoneRotation(rig.thumb_01_l, 0.48, 0.38, -0.36, gSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_l, 0.58, 0, 0, gSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.48, -0.38, 0.36, gSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.58, 0, 0, gSmooth);
      } else if (store.activeSportGymActivity === 'squat_rack') {
        // Standing Barbell Squat ("GÃ¡nh táº¡ mÃ¡y") â€” proud upright torso, elbows tucked cleanly down-back,
        // Olympic barbell cradled solidly across upper trapezius & gripped tightly by both fists outside shoulders!
        screenLitRef.current = 0;
        const gSmooth = Math.min(1, dt * 14);
        const depth = liveSportGymState.barbellOffsetY; // 0 = tall stand, 1 = deep parallel squat
        applyCharacterSpaceBoneRotation(rig.pelvis, 0.08 + depth * 0.24, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.04 + depth * 0.16, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.02 + depth * 0.06, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, -0.02, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.neck_01, -0.04 - depth * 0.08, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.head, -0.05 - depth * 0.10, 0, 0, gSmooth);
        // Athletic squat knees & thighs with shoes planted solidly on top of rubber gym mat
        applyCharacterSpaceBoneRotation(rig.thigh_l, -0.12 - depth * 1.04, 0.16, 0.16, gSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, 0.20 + depth * 1.24, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, -0.08 - depth * 0.18, 0.14, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.thigh_r, -0.12 - depth * 1.04, -0.16, -0.16, gSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, 0.20 + depth * 1.24, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, -0.08 - depth * 0.18, -0.14, 0, gSmooth);
        // Shoulders abducted & externally rotated so closed fists sit right beside upper traps gripping the barbell!
        applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.18, 0.56, 1.38, gSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, -2.38, 0.14, -0.12, gSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_l, -0.10, 0.12, 0.10, gSmooth);
        applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.18, -0.56, -1.38, gSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, -2.38, -0.14, 0.12, gSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_r, -0.10, -0.12, -0.10, gSmooth);
        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 1.04, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.26, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.94, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 1.04, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.26, 0, 0, gSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.94, 0, 0, gSmooth);
        }
        applyLocalSpaceBoneRotation(rig.thumb_01_l, 0.48, 0.38, -0.36, gSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_l, 0.58, 0, 0, gSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.48, -0.38, 0.36, gSmooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.58, 0, 0, gSmooth);
      } else if (store.activeSportGymActivity === 'bench_sit') {
        // Seated Rest on Elongated Gym Weight Bench ("Ngá»“i nghá»‰ gháº¿ bÄƒng"):
        // - Occasionally glances at iPhone 17 (~3s out of every 11s cycle) and otherwise looks up naturally around the gym!
        const gSmooth = Math.min(1, dt * 10);
        const breath = Math.sin(t * 1.6) * 0.012;
        const cycleT = t % 11.0;
        const phoneLookW =
          THREE.MathUtils.smoothstep(cycleT, 0.0, 0.75) *
          (1 - THREE.MathUtils.smoothstep(cycleT, 2.75, 3.6));
        screenLitRef.current = phoneLookW > 0.25 ? 1 : 0;
        const scrollNod = Math.sin(t * 2.4) * 0.022 * phoneLookW;

        applyCharacterSpaceBoneRotation(rig.pelvis, -0.02, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.03 + breath + phoneLookW * 0.03, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.02 + breath + phoneLookW * 0.02, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, 0.01, 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.neck_01, THREE.MathUtils.lerp(-0.02, 0.14, phoneLookW), 0, 0, gSmooth);
        applyCharacterSpaceBoneRotation(
          rig.head,
          THREE.MathUtils.lerp(-0.03, 0.20, phoneLookW) + scrollNod,
          Math.sin(t * 0.42) * THREE.MathUtils.lerp(0.18, 0.04, phoneLookW),
          0,
          gSmooth
        );
        // Wide seated thigh clearance outside the leather weight bench cushion
        applyCharacterSpaceBoneRotation(rig.thigh_l, -1.46, 0.26, 0.34, gSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, 1.46, 0, -0.06, gSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, 0.04, 0.10, 0, gSmooth);
        applyCharacterSpaceBoneRotation(rig.thigh_r, -1.46, -0.26, -0.34, gSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, 1.46, 0, 0.06, gSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, 0.04, -0.10, 0, gSmooth);
        // Right arm rests comfortably on thigh most of the time, lifting iPhone only during occasional glances
        applyCharacterSpaceBoneRotation(
          rig.upperarm_r,
          THREE.MathUtils.lerp(-0.34, -0.76, phoneLookW) + scrollNod * 0.4,
          THREE.MathUtils.lerp(0.12, 0.30, phoneLookW),
          THREE.MathUtils.lerp(-0.18, -0.14, phoneLookW),
          gSmooth
        );
        applyCharacterSpaceBoneRotation(
          rig.lowerarm_r,
          THREE.MathUtils.lerp(-0.78, -1.64, phoneLookW) + scrollNod,
          THREE.MathUtils.lerp(0.12, 0.24, phoneLookW),
          THREE.MathUtils.lerp(0.10, 0.20, phoneLookW),
          gSmooth
        );
        applyCharacterSpaceBoneRotation(rig.hand_r, 0.02, 0, -0.10, gSmooth);
        // Non-phone left arm naturally varies
        const freeL = computeNaturalSeatedFreeArmPose(t, 'left', false, 8.3);
        applyCharacterSpaceBoneRotation(rig.upperarm_l, freeL.upperPitch, freeL.upperYaw, freeL.upperRoll, gSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, freeL.lowerPitch, freeL.lowerYaw, freeL.lowerRoll, gSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_l, freeL.handPitch, 0, freeL.handRoll, gSmooth);
      }

      // =======================================================================
      // SPORT SHOP HEAVY BOXING BAG PUNCH ACTION ("Äáº¥m trá»¥ Ä‘áº¥m bá»‘c")
      // =======================================================================
      const nowPunchMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const boxingAgeSec =
        liveSportGymState.boxingPunchAtMs > 0
          ? (nowPunchMs - liveSportGymState.boxingPunchAtMs) * 0.001
          : 99;
      if (
        store.activeSportGymActivity === 'none' &&
        boxingAgeSec >= 0 &&
        boxingAgeSec < 0.48
      ) {
        const isRightPunch = liveSportGymState.boxingPunchHand === 'right';
        const punchExtend =
          boxingAgeSec < 0.13
            ? Math.sin((boxingAgeSec / 0.13) * Math.PI * 0.5)
            : Math.cos(((boxingAgeSec - 0.13) / 0.35) * Math.PI * 0.5);
        const bSmooth = Math.min(1, dt * 26);

        const dxBag = SPORT_BOXING_BAG_STATION.x - root.position.x;
        const dzBag = SPORT_BOXING_BAG_STATION.z - root.position.z;
        if (dxBag * dxBag + dzBag * dzBag < 9.0) {
          const bagYaw = Math.atan2(dxBag, dzBag);
          let yawD = bagYaw - root.rotation.y;
          while (yawD > Math.PI) yawD -= Math.PI * 2;
          while (yawD < -Math.PI) yawD += Math.PI * 2;
          root.rotation.y += yawD * Math.min(1, dt * 18);
        }

        const twistSign = isRightPunch ? 1 : -1;
        applyCharacterSpaceBoneRotation(rig.pelvis, 0.06 * punchExtend, twistSign * 0.22 * punchExtend, 0, bSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.08 * punchExtend, twistSign * 0.24 * punchExtend, 0, bSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.06 * punchExtend, twistSign * 0.18 * punchExtend, 0, bSmooth);
        applyCharacterSpaceBoneRotation(rig.head, -0.06 * punchExtend, -twistSign * 0.28 * punchExtend, 0, bSmooth);

        const bagDist = Math.hypot(dxBag, dzBag);
        const reachZ = Math.min(0.66, Math.max(0.46, bagDist - 0.175));
        const targetLocalX = (isRightPunch ? -0.04 : 0.04) * punchExtend;
        const targetLocalY = 1.26;
        const targetLocalZ = THREE.MathUtils.lerp(0.24, reachZ, punchExtend);
        solveArmToGripTarget(
          rig,
          root,
          isRightPunch ? 'right' : 'left',
          targetLocalX,
          targetLocalY,
          targetLocalZ,
          0,
          0,
          1,
          bSmooth
        );

        if (isRightPunch) {
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.82, 0.24, 0.22, bSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -1.85, 0.25, -0.15, bSmooth);
        } else {
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.82, -0.24, -0.22, bSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.85, -0.25, 0.15, bSmooth);
        }
        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 1.12, 0, 0, bSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.32, 0, 0, bSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 1.0, 0, 0, bSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 1.12, 0, 0, bSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.32, 0, 0, bSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 1.0, 0, 0, bSmooth);
        }
      }

      // =======================================================================
      // GAME CENTER ROYAL-BLUE ROUND CHROME STOOL SEATED POSE
      // =======================================================================
      if (seatedArcadeSeat) {
        screenLitRef.current = 0;
        const aSmooth = Math.min(1, dt * 13);
        const breath = Math.sin(t * 1.8) * 0.012;
        if (seatedArcadeSeat.machineKind === 'fish') {
          // Wide-legged straddle seated posture on 0.55m fish-table stool so both knees flare cleanly outward & NEVER clip into the fish table!
          applyCharacterSpaceBoneRotation(rig.pelvis, -0.03, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.09 + breath, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.07 + breath, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.04, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.neck_01, 0.04, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.head, 0.08, Math.sin(t * 0.8) * 0.05, 0, aSmooth);

          applyCharacterSpaceBoneRotation(rig.thigh_l, -1.44, 0.48, 0.52, aSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 1.68, 0, -0.08, aSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_l, 0.14, 0.24, 0, aSmooth);

          applyCharacterSpaceBoneRotation(rig.thigh_r, -1.44, -0.48, -0.52, aSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 1.68, 0, 0.08, aSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, 0.14, -0.24, 0, aSmooth);

          // Both hands poised forward over the fish-table ball-top joystick & glowing fire buttons
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.92, 0.14, 0.14, aSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.72, -0.10, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, 0.06, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.92, -0.14, -0.14, aSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.72, 0.10, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, 0.06, 0, 0, aSmooth);
        } else if (seatedArcadeSeat.machineKind === 'gun') {
          // Dedicated Gun Cabinet Seated Aiming Poses:
          // - AR Sniper (gun-cabinet-3): right hand on pistol grip & trigger, left hand cradling forend, head cheek-welded toward scope!
          // - X-SHOT Pink Pistol (gun-cabinet-1): two-handed weaver pistol aiming stance!
          // - Gun Strike Turret (gun-cabinet-2): both hands gripping dual chrome spade handles!
          const isSniperCab = seatedArcadeSeat.machineId === 'gun-cabinet-3';
          const isPinkPistolCab = seatedArcadeSeat.machineId === 'gun-cabinet-1';
          applyCharacterSpaceBoneRotation(rig.pelvis, -0.02, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, (isSniperCab ? 0.14 : 0.08) + breath, isSniperCab ? -0.10 : 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, isSniperCab ? 0.11 : 0.06, isSniperCab ? -0.08 : 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.04, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.neck_01, isSniperCab ? -0.10 : -0.04, isSniperCab ? 0.12 : 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(
            rig.head,
            isSniperCab ? -0.12 : -0.05,
            (isSniperCab ? 0.10 : 0) + Math.sin(t * 0.7) * 0.04,
            isSniperCab ? -0.09 : 0,
            aSmooth
          );

          applyCharacterSpaceBoneRotation(rig.thigh_l, -1.36, 0.18, 0.16, aSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 1.50, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_l, 0.12, 0.08, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, -1.36, -0.18, -0.16, aSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 1.50, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, 0.12, -0.08, 0, aSmooth);

          if (isSniperCab) {
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.16, -0.26, 0.10, aSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.58, 0.35, -0.82, aSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_l, -0.18, 0, -0.12, aSmooth);

            applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.86, -0.04, -0.18, aSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.96, 0.12, 0.32, aSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, 0.04, 0, 0, aSmooth);
          } else if (isPinkPistolCab) {
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.12, -0.32, 0.08, aSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.44, 0.18, -0.24, aSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_l, 0.04, -0.14, 0, aSmooth);

            applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.16, 0.28, -0.08, aSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.38, -0.14, 0.22, aSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, 0.04, 0.12, 0, aSmooth);
          } else {
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.04, -0.06, 0.14, aSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.68, 0.06, -0.26, aSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_l, 0.06, 0, 0, aSmooth);

            applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.04, 0.06, -0.14, aSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.68, -0.06, 0.26, aSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, 0.06, 0, 0, aSmooth);
          }

          for (const sfx of ['l', 'r'] as const) {
            for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
              const isTriggerFinger = sfx === 'r' && finger === 'index' && (isSniperCab || isPinkPistolCab);
              applyLocalSpaceBoneRotation(rig[`${finger}_01_${sfx}`], isTriggerFinger ? 0.34 : 0.88, 0, 0, aSmooth);
              applyLocalSpaceBoneRotation(rig[`${finger}_02_${sfx}`], isTriggerFinger ? 0.52 : 1.12, 0, 0, aSmooth);
              applyLocalSpaceBoneRotation(rig[`${finger}_03_${sfx}`], isTriggerFinger ? 0.24 : 0.84, 0, 0, aSmooth);
            }
            const sgn = sfx === 'l' ? 1 : -1;
            applyLocalSpaceBoneRotation(rig[`thumb_01_${sfx}`], 0.42, sgn * 0.32, -sgn * 0.30, aSmooth);
            applyLocalSpaceBoneRotation(rig[`thumb_02_${sfx}`], 0.50, 0, 0, aSmooth);
          }
        } else {
          // Tall pneumatic bar-stool pose (0.78m claw machine / 0.74m gun cabinet): glutes flush on blue cushion & shoes on raised chrome footrest ring!
          applyCharacterSpaceBoneRotation(rig.pelvis, -0.04, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_01, 0.06 + breath, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_02, 0.05 + breath, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.spine_03, 0.03, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.neck_01, -0.03, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.head, -0.04, Math.sin(t * 0.8) * 0.05, 0, aSmooth);

          applyCharacterSpaceBoneRotation(rig.thigh_l, -1.36, 0.16, 0.14, aSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_l, 1.50, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_l, 0.12, 0.08, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.thigh_r, -1.36, -0.16, -0.14, aSmooth);
          applyCharacterSpaceBoneRotation(rig.calf_r, 1.50, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.foot_r, 0.12, -0.08, 0, aSmooth);

          // Both hands poised naturally forward toward the arcade joystick & glowing fire/drop buttons
          applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.82, 0.12, 0.12, aSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.92, -0.10, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_l, 0.06, 0, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.82, -0.12, -0.12, aSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.92, 0.10, 0, aSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, 0.06, 0, 0, aSmooth);
        }
      }

      // =======================================================================
      // VILLA APARTMENT 3D SKELETAL INTERACTIONS (Kjjm replaces 1st-person rig!)
      // - Sitting on Villa sofas, dining chairs, armchairs
      // - Lying supine on Villa luxury beds
      // - Reaching out right hand + fingers to press switches, handles & appliances
      // - Holding Villa 3D items (cups, remote, chicken, teapot, knife) & sipping/pointing!
      // =======================================================================
      if (liveVillaState.activeApartmentCode !== null) {
        liveVillaState.localYaw = Math.atan2(
          -Math.sin(root.rotation.y),
          -Math.cos(root.rotation.y)
        );
        const vSmooth = Math.min(1, dt * 14);
        const vPosture = liveVillaState.posture;

        if (vPosture) {
          const tx = VILLA_STAGE_ORIGIN.x + vPosture.targetPos.x;
          const tz = VILLA_STAGE_ORIGIN.z + vPosture.targetPos.z;
          const lookDx = VILLA_STAGE_ORIGIN.x + vPosture.lookTarget.x - tx;
          const lookDz = VILLA_STAGE_ORIGIN.z + vPosture.lookTarget.z - tz;
          const faceRotY = Math.atan2(lookDx, lookDz);
          let rDiff = faceRotY - root.rotation.y;
          while (rDiff > Math.PI) rDiff -= Math.PI * 2;
          while (rDiff < -Math.PI) rDiff += Math.PI * 2;
          root.rotation.y += rDiff * Math.min(1, dt * 10);

          if (vPosture.kind === 'sitting') {
            root.position.x = THREE.MathUtils.damp(root.position.x, tx, 10, dt);
            root.position.z = THREE.MathUtils.damp(root.position.z, tz, 10, dt);
            root.position.y = THREE.MathUtils.damp(
              root.position.y,
              VILLA_STAGE_ORIGIN.y - 0.04,
              10,
              dt
            );
            applyCharacterSpaceBoneRotation(rig.pelvis, -0.04, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.04, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_l, -1.48, 0.08, 0.06, vSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_l, 1.48, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.foot_l, 0.04, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_r, -1.48, -0.08, -0.06, vSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_r, 1.48, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.foot_r, 0.04, 0, 0, vSmooth);
          } else if (vPosture.kind === 'lying') {
            root.position.x = THREE.MathUtils.damp(root.position.x, tx, 9, dt);
            root.position.z = THREE.MathUtils.damp(root.position.z, tz, 9, dt);
            root.position.y = THREE.MathUtils.damp(
              root.position.y,
              VILLA_STAGE_ORIGIN.y - 0.305,
              9,
              dt
            );
            // Reclined supine on bed mattress: head nestled into indented head pillow, lower body tucked cleanly under blanket!
            applyCharacterSpaceBoneRotation(rig.pelvis, -1.48, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.spine_01, 0.08, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.neck_01, 0.22, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.head, 0.14, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_l, -0.04, 0.03, 0.03, vSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_l, 0.08, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.foot_l, 0.42, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.thigh_r, -0.04, -0.03, -0.03, vSmooth);
            applyCharacterSpaceBoneRotation(rig.calf_r, 0.08, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.foot_r, 0.42, 0, 0, vSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_l, -0.08, 0.06, 0.10, vSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.26, 0, 0.16, vSmooth);
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.08, -0.06, -0.10, vSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.26, 0, -0.16, vSmooth);
          }
        }

        // Right-hand button/switch/handle/appliance reach animation!
        if (liveVillaState.reachTimer > 0) {
          const u = Math.sin(
            (liveVillaState.reachTimer / Math.max(0.1, liveVillaState.reachDuration)) * Math.PI
          );
          if (liveVillaState.hasReachTarget && !vPosture) {
            const dx = liveVillaState.reachTargetWorld.x - root.position.x;
            const dz = liveVillaState.reachTargetWorld.z - root.position.z;
            if (dx * dx + dz * dz > 0.01) {
              const targetRotY = Math.atan2(dx, dz);
              let rDiff = targetRotY - root.rotation.y;
              while (rDiff > Math.PI) rDiff -= Math.PI * 2;
              while (rDiff < -Math.PI) rDiff += Math.PI * 2;
              root.rotation.y += rDiff * Math.min(1, dt * 12);
            }
          }
          const reachSmooth = Math.min(1, dt * 18) * u;
          applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.12, -0.12, -0.18, reachSmooth);
          applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.46, -0.18, 0.12, reachSmooth);
          applyCharacterSpaceBoneRotation(rig.hand_r, -0.12, 0, -0.06, reachSmooth);
          // Index finger extended to press button/switch; other fingers softly curled
          applyLocalSpaceBoneRotation(rig.index_01_r, 0.05, 0, 0, reachSmooth);
          applyLocalSpaceBoneRotation(rig.index_02_r, 0.08, 0, 0, reachSmooth);
          applyLocalSpaceBoneRotation(rig.middle_01_r, 0.52, 0, 0, reachSmooth);
          applyLocalSpaceBoneRotation(rig.middle_02_r, 0.68, 0, 0, reachSmooth);
          applyLocalSpaceBoneRotation(rig.ring_01_r, 0.62, 0, 0, reachSmooth);
          applyLocalSpaceBoneRotation(rig.ring_02_r, 0.76, 0, 0, reachSmooth);
          applyLocalSpaceBoneRotation(rig.pinky_01_r, 0.68, 0, 0, reachSmooth);
          applyLocalSpaceBoneRotation(rig.pinky_02_r, 0.80, 0, 0, reachSmooth);
        } else if (liveVillaState.heldItem) {
          // Carrying & using a Villa 3D Holdable Item in Kjjm's right hand!
          const useDur = liveVillaState.useItemStyle === 'sip' ? 1.05 : 0.72;
          const useCurve =
            liveVillaState.useItemTimer > 0
              ? Math.sin((liveVillaState.useItemTimer / useDur) * Math.PI)
              : 0;
          const hSmooth = Math.min(1, dt * 14);
          if (liveVillaState.useItemStyle === 'sip' && useCurve > 0.01) {
            // Raise cup/food smoothly up to Kjjm's lips!
            applyCharacterSpaceBoneRotation(
              rig.upperarm_r,
              -0.65 - 0.52 * useCurve,
              0.24 * useCurve,
              -0.16,
              hSmooth
            );
            applyCharacterSpaceBoneRotation(
              rig.lowerarm_r,
              -1.45 - 0.68 * useCurve,
              0.32 * useCurve,
              0.24,
              hSmooth
            );
            applyCharacterSpaceBoneRotation(rig.head, 0.14 * useCurve, 0, 0, hSmooth);
          } else if (liveVillaState.useItemStyle === 'point' && useCurve > 0.01) {
            // Extend arm forward aiming Smart TV / Light remote!
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.08 * useCurve - 0.35, -0.06, -0.14, hSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.45, -0.10, 0.12, hSmooth);
          } else {
            // Comfortable upright forearm cradle pose
            applyCharacterSpaceBoneRotation(rig.upperarm_r, -0.34, 0.12, -0.14, hSmooth);
            applyCharacterSpaceBoneRotation(rig.lowerarm_r, -1.36, 0.18, 0.22, hSmooth);
            applyCharacterSpaceBoneRotation(rig.hand_r, -0.05, 0, -0.08, hSmooth);
          }
          for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
            applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.48, 0, 0, hSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 0.66, 0, 0, hSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.52, 0, 0, hSmooth);
          }
          applyLocalSpaceBoneRotation(rig.thumb_01_r, 0.28, -0.22, 0.18, hSmooth);
          applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.32, 0, 0, hSmooth);
        } else if (liveVillaState.handClenched) {
          const cSmooth = Math.min(1, dt * 14);
          for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
            applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 0.85, 0, 0, cSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.05, 0, 0, cSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.85, 0, 0, cSmooth);
            applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.05, 0, 0, cSmooth);
          }
        }

        // Snap the Villa held-item world socket 1:1 to Kjjm's live `hand_r` bone!
        const heldSocket = (
          liveVillaState as unknown as { heldSocketGroup: THREE.Group | null }
        ).heldSocketGroup;
        if (heldSocket && liveVillaState.heldItem && rig.hand_r?.bone) {
          root.updateMatrixWorld(true);
          rig.hand_r.bone.getWorldPosition(_gymVecA);
          const fwdX = Math.sin(root.rotation.y);
          const fwdZ = Math.cos(root.rotation.y);
          heldSocket.position.set(
            _gymVecA.x + fwdX * 0.08,
            _gymVecA.y + 0.03,
            _gymVecA.z + fwdZ * 0.08
          );
          if (liveVillaState.heldItem.keepUpright) {
            heldSocket.rotation.set(0, root.rotation.y + Math.PI, 0);
          } else {
            rig.hand_r.bone.getWorldQuaternion(heldSocket.quaternion);
          }
          heldSocket.userData.syncedByPlayerRig = true;
        }
      }
      if (
        store.activeSportGymActivity === 'bench_press' ||
        store.activeSportGymActivity === 'cable_pull' ||
        store.activeSportGymActivity === 'squat_rack'
      ) {
        const handL = rig.hand_l?.bone;
        const handR = rig.hand_r?.bone;
        if (handL && handR) {
          root.updateMatrixWorld(true);
          const computeFistCenter = (
            handBone: THREE.Bone,
            knuckle1: THREE.Bone | undefined,
            knuckle2: THREE.Bone | undefined,
            out: THREE.Vector3
          ) => {
            handBone.getWorldPosition(_gymVecA);
            if (knuckle1 && knuckle2) {
              knuckle1.getWorldPosition(_gymVecB);
              knuckle2.getWorldPosition(_gymVecC);
              out.copy(_gymVecA).add(_gymVecB).add(_gymVecC).multiplyScalar(1 / 3);
            } else {
              out.copy(_gymVecA);
            }
          };

          computeFistCenter(handL, rig.middle_01_l?.bone, rig.middle_02_l?.bone, _gymLeftGrip);
          computeFistCenter(handR, rig.middle_01_r?.bone, rig.middle_02_r?.bone, _gymRightGrip);
          _gymVecA.copy(_gymLeftGrip).add(_gymRightGrip).multiplyScalar(0.5);

          // For squat_rack, keep barbell locked cleanly inside both gripping fists right behind upper traps!
          const neckOrSpineBone = rig.neck_01?.bone ?? rig.spine_03?.bone;
          if (store.activeSportGymActivity === 'squat_rack' && neckOrSpineBone) {
            neckOrSpineBone.getWorldPosition(_gymVecB);
            const gymYaw = SPORT_GYM_BENCH_STATION.rotY;
            _gymVecB.x -= Math.sin(gymYaw) * 0.068;
            _gymVecB.z -= Math.cos(gymYaw) * 0.068;
            _gymVecB.y -= 0.012;
            _gymVecA.lerp(_gymVecB, 0.22);
          }

          const gym = SPORT_GYM_BENCH_STATION;
          const sinG = Math.sin(gym.rotY);
          const cosG = Math.cos(gym.rotY);
          const dx = _gymVecA.x - gym.x;
          const dz = _gymVecA.z - gym.z;
          liveSportGymState.gripLocalX = dx * cosG - dz * sinG;
          liveSportGymState.gripLocalY = _gymVecA.y;
          liveSportGymState.gripLocalZ = dx * sinG + dz * cosG;
          liveSportGymState.gripReady = true;
        }
      }
    }

    // =========================================================================
    // 4. TRUE 3D HARDWARE MORPH-TARGET FACIAL EXPRESSIONS, 3D EYELID BLINKING
    //    & LIVING 3D EYE-GAZE SACCADES
    // =========================================================================
    const textures = exprTexturesRef.current;
    const faceMat = faceMatRef.current;
    if (textures && faceMat) {
      const es = exprStateRef.current;
      const uniforms = faceUniformsRef.current;
      const setExpressionTex = (expression: FacialExpression) => {
        if (faceMat.name === 'Mat_Face_Huong') {
          return;
        }
        if (faceMat.name === 'Mat_Face_Studio') {
          uniforms.uTexCurrent.value = textures.neutral;
          uniforms.uTexNext.value = textures.calm;
        } else {
          faceMat.map = textures[expression];
        }
      };
      const nowMs = performance.now();

      // In Mirror Mode, default to a warm living 3D smile; during active massage, relax eyes peacefully ('calm').
      const isMassageRunning =
        isSeatedMassage && seatedChair !== null && liveMassageState.seatedChairId === seatedChair.id && liveMassageState.isRunning;
      const desiredExpr: FacialExpression =
        isMassageRunning
          ? 'calm'
          : store.expressionCue && store.expressionCue.until > nowMs
            ? store.expressionCue.expression
            : store.isMirrorMode
              ? 'smile'
              : 'neutral';

      // --- A. Living 3D Eye-Gaze Saccade Controller ---
      if (t >= es.nextSaccadeAt) {
        es.nextSaccadeAt = t + 1.4 + Math.random() * 2.1;
        if (store.isMirrorMode) {
          // Admiring outfit & face in boutique mirror
          es.gazeTargetX = (Math.random() - 0.5) * 0.0046;
          es.gazeTargetY = -0.0012 + Math.random() * 0.0032;
        } else if (Math.random() < 0.44) {
          // Focus straight ahead
          es.gazeTargetX = (Math.random() - 0.5) * 0.0010;
          es.gazeTargetY = (Math.random() - 0.5) * 0.0008;
        } else {
          // Natural curious storefront / atrium glance
          es.gazeTargetX = (Math.random() - 0.5) * 0.0086;
          es.gazeTargetY = (Math.random() - 0.5) * 0.0034;
        }
      }

      let targetGazeX = es.gazeTargetX;
      let targetGazeY = es.gazeTargetY;
      if (desiredExpr === 'calm') {
        targetGazeX = 0;
        targetGazeY = 0.0008;
      } else if (screenLitRef.current > 0.5) {
        // Reading Facebook feed on the Cosmic Orange iPhone 17 held below
        targetGazeX = Math.sin(t * 2.1) * 0.0014;
        targetGazeY = 0.0028;
      } else if (desiredExpr === 'shy') {
        targetGazeX = 0.0034;
        targetGazeY = 0.0022;
      } else if (desiredExpr === 'thinking') {
        targetGazeX = -0.0038;
        targetGazeY = -0.0022;
      } else if (desiredExpr === 'puzzled') {
        targetGazeX = 0.0032;
        targetGazeY = -0.0010;
      } else if (desiredExpr === 'sad') {
        targetGazeX = -0.0016;
        targetGazeY = 0.0025;
      } else if (desiredExpr === 'surprised') {
        targetGazeX = 0;
        targetGazeY = -0.0006;
      }

      es.gazeX = THREE.MathUtils.damp(es.gazeX, targetGazeX, 16, dt);
      es.gazeY = THREE.MathUtils.damp(es.gazeY, targetGazeY, 16, dt);
      uniforms.uGaze.value.set(es.gazeX, es.gazeY);

      // --- B. Blink-Mediated Expression Transition & Natural 165ms 3D Eyelid Blinks ---
      if (!es.transitioning && desiredExpr !== es.current && es.blinkProgress < 0) {
        es.next = desiredExpr;
        es.mix = 0;
        es.swappedAtPeak = false;
        es.transitioning = true;
        setExpressionTex(es.current);
      }

      let blinkPulseL = 0;
      let blinkPulseR = 0;

      if (es.transitioning) {
        es.mix += dt / 0.22;
        if (!es.swappedAtPeak && es.mix >= 0.5) {
          es.swappedAtPeak = true;
          es.current = es.next;
          setExpressionTex(es.current);
        }
        if (es.mix >= 1) {
          es.current = es.next;
          es.mix = 0;
          es.swappedAtPeak = false;
          es.transitioning = false;
          setExpressionTex(es.current);
          es.nextBlinkAt = t + 2.4 + Math.random() * 2.4;
        } else {
          const bell = Math.sin(Math.min(1, es.mix) * Math.PI);
          blinkPulseL = bell;
          blinkPulseR = bell;
        }
      } else {
        const canAutoBlink = es.current !== 'calm';
        if (es.blinkProgress < 0 && t >= es.nextBlinkAt && canAutoBlink) {
          es.blinkProgress = 0;
          if (es.pendingDoubleBlink) {
            es.pendingDoubleBlink = false;
            es.nextBlinkAt = t + 2.6 + Math.random() * 2.8;
          } else if (Math.random() < 0.18) {
            es.pendingDoubleBlink = true;
            es.nextBlinkAt = t + 0.23;
          } else {
            es.nextBlinkAt = t + 2.4 + Math.random() * 2.6;
          }
          setExpressionTex(es.current);
        }

        if (es.blinkProgress >= 0) {
          es.blinkProgress += dt / 0.165;
          if (es.blinkProgress >= 1) {
            es.blinkProgress = -1;
          } else {
            // Subtle 10ms human L/R eyelid micro-stagger for lifelike 3D blinks
            const pL = THREE.MathUtils.clamp(es.blinkProgress * 1.04, 0, 1);
            const pR = THREE.MathUtils.clamp((es.blinkProgress - 0.04) * 1.04, 0, 1);
            blinkPulseL = Math.sin(pL * Math.PI);
            blinkPulseR = Math.sin(pR * Math.PI);
          }
        }
      }

      // --- C. Drive All 12 Sculpted 3D Morph Targets + Synchronized Shader Uniforms ---
      const faceMesh = faceMeshRef.current;
      const morphDict = faceMesh?.morphTargetDictionary;
      const morphInfluences = faceMesh?.morphTargetInfluences;
      const preset = EXPRESSION_MORPH_PRESETS[desiredExpr];

      if (morphDict && morphInfluences) {
        const avgBlink = 0.5 * (blinkPulseL + blinkPulseR);
        const isReadingPhone = screenLitRef.current > 0.5;

        for (let i = 0; i < MORPH_TARGET_NAMES.length; i++) {
          const name = MORPH_TARGET_NAMES[i];
          const idx = morphDict[name];
          if (idx === undefined) continue;

          let targetW = preset[name] ?? 0;

          if (name === 'eyeBlinkLeft') {
            targetW = Math.max(targetW, blinkPulseL);
          } else if (name === 'eyeBlinkRight') {
            targetW = Math.max(targetW, blinkPulseR);
          } else if (name === 'eyeWide') {
            targetW *= 1 - avgBlink;
          } else if (name === 'mouthSmile') {
            if (isMassageRunning) {
              // Blissful, serene closed-eye smile matching the woman relaxing in the TOSHIKO reference photo
              targetW = THREE.MathUtils.clamp(0.42 + 0.04 * Math.sin(t * 0.78), 0, 1);
            } else if (desiredExpr === 'neutral' || desiredExpr === 'calm') {
              // Subtle slow multi-frequency lip corner lift for organic living resting expression
              const lipCornerWave = Math.sin(t * 0.43 + 1.3) * Math.cos(t * 0.29);
              targetW += 0.048 * Math.max(0, lipCornerWave) + (isReadingPhone ? 0.10 : 0);
            } else if (desiredExpr === 'smile') {
              targetW = THREE.MathUtils.clamp(targetW + 0.07 * Math.sin(t * 1.05), 0, 1);
            }
          } else if (name === 'mouthPucker') {
            if (desiredExpr === 'neutral' || desiredExpr === 'calm' || desiredExpr === 'thinking') {
              // Slow subtle lip pursing/relaxation micro-movement
              const lipPuckerWave = Math.sin(t * 0.53 + 2.1) * Math.cos(t * 0.17);
              targetW = THREE.MathUtils.clamp(targetW + 0.045 * Math.max(0, lipPuckerWave), 0, 1);
            }
          } else if (name === 'eyeSquintSmile') {
            if (isMassageRunning) {
              targetW = 0.28;
            } else if (desiredExpr === 'smile') {
              targetW = THREE.MathUtils.clamp(targetW + 0.06 * Math.sin(t * 1.05 + 0.2), 0, 1);
            } else if (desiredExpr === 'neutral' && isReadingPhone) {
              targetW = Math.max(targetW, 0.14);
            }
          } else if (name === 'mouthOpen') {
            const bbqRemFace = isSeatedBbq ? liveBbqState.playerActionUntilMs - nowMsForGesture : -1;
            if (isSeatedBbq && bbqRemFace > 0 && liveBbqState.playerAction === 'eat') {
              const uEat = THREE.MathUtils.clamp(1 - bbqRemFace / 2700, 0, 1);
              if (uEat >= 0.34 && uEat < 0.56) {
                // Open mouth neatly to receive the BBQ meat bite from chopsticks
                const biteOpen = Math.sin(((uEat - 0.34) / 0.22) * Math.PI);
                targetW = Math.max(targetW, 0.36 * biteOpen);
              } else if (uEat >= 0.56 && uEat < 0.88) {
                // Rhythmic chewing lip motion ("miá»‡ng máº¥p mÃ¡y")
                targetW = Math.max(targetW, 0.04 + Math.abs(Math.sin(t * 11.5)) * 0.24);
              }
            } else if (isSeatedBbq && bbqRemFace > 0 && liveBbqState.playerAction === 'drink') {
              const uDrink = THREE.MathUtils.clamp(1 - bbqRemFace / 2400, 0, 1);
              if (uDrink >= 0.32 && uDrink <= 0.74) {
                // Gentle sipping lip motion at cup rim
                targetW = Math.max(targetW, 0.08 + Math.abs(Math.sin(t * 7.5)) * 0.14);
              }
            } else if (desiredExpr === 'smile' && store.isMirrorMode) {
              // Subtle natural delighted lip parting breath when admiring outfits in Mirror Mode
              targetW += 0.055 * Math.max(0, Math.sin(t * 0.78 - 0.35));
            } else if (desiredExpr === 'surprised' || desiredExpr === 'puzzled') {
              targetW = THREE.MathUtils.clamp(targetW + 0.04 * Math.sin(t * 2.2), 0, 1);
            } else if (desiredExpr === 'neutral' || desiredExpr === 'calm') {
              // Slow subtle resting lip parting breath motion ("mÃ´i cá»­ Ä‘á»™ng cháº­m vÃ  nháº¹ ngáº«u nhiÃªn")
              const lipBreathWave = Math.sin(t * 0.37 + 0.8) * Math.cos(t * 0.21);
              targetW = THREE.MathUtils.clamp(targetW + 0.012 + 0.032 * Math.max(0, lipBreathWave), 0, 1);
            }
          } else if (name === 'browOuterUpL' && desiredExpr === 'neutral' && es.gazeX > 0.0022) {
            targetW = Math.max(targetW, 0.15);
          } else if (name === 'browOuterUpR' && desiredExpr === 'neutral' && es.gazeX < -0.0022) {
            targetW = Math.max(targetW, 0.15);
          }

          const dampSpeed = name === 'eyeBlinkLeft' || name === 'eyeBlinkRight' ? 30 : 9.5;
          morphInfluences[idx] = THREE.MathUtils.damp(morphInfluences[idx] ?? 0, targetW, dampSpeed, dt);
        }

        const idxBlinkL = morphDict.eyeBlinkLeft;
        const idxBlinkR = morphDict.eyeBlinkRight;
        const idxOpen = morphDict.mouthOpen;
        const idxSmile = morphDict.mouthSmile;

        const liveBlinkL = idxBlinkL !== undefined ? morphInfluences[idxBlinkL] : blinkPulseL;
        const liveBlinkR = idxBlinkR !== undefined ? morphInfluences[idxBlinkR] : blinkPulseR;
        uniforms.uBlinkL.value = liveBlinkL;
        uniforms.uBlinkR.value = liveBlinkR;
        uniforms.uMouthOpen.value = idxOpen !== undefined ? morphInfluences[idxOpen] : 0;
        uniforms.uSmile.value = idxSmile !== undefined ? morphInfluences[idxSmile] : 0;
        uniforms.uMix.value =
          faceMat.name === 'Mat_Face_Studio' || faceMat.name === 'Mat_Face_Huong'
            ? 0
            : 0.5 * (liveBlinkL + liveBlinkR);
      } else {
        // Fallback for non-studio GLB without hardware morph targets
        uniforms.uBlinkL.value = blinkPulseL;
        uniforms.uBlinkR.value = blinkPulseR;
        uniforms.uMix.value = 0.5 * (blinkPulseL + blinkPulseR);
      }
    }

    // =========================================================================
    // 4B. HIGH-SENSITIVITY ELEVATOR DOOR PROXIMITY (60 Hz â€” zero delay!)
    // =========================================================================
    {
      const curFloorNum: 1 | 2 | 4 =
        floorBaseYRef.current > 12.0 ? 4 : floorBaseYRef.current > 2.5 ? 2 : 1;
      const canUseElevator =
        liveVillaState.activeApartmentCode === null &&
        !store.isMirrorMode &&
        !store.isCharacterView &&
        !store.seatedMassageChairId &&
        !store.seatedCafeSeatId &&
        !store.seatedBakerySeatId &&
        !store.seatedFountainSeatId &&
        !store.seatedBbqSeatId &&
        !store.seatedSalonStationId &&
        store.carBoardingState === 'outside' &&
        !store.isRidingScooter;
      const inElevatorA =
        canUseElevator && isPointInsideElevatorCabinA(root.position.x, root.position.z);
      const nearEastDoor =
        root.position.x >= -16.42 &&
        root.position.x <= -12.35 &&
        root.position.z >= (curFloorNum === 4 ? -3.15 : -4.25) &&
        root.position.z <= (curFloorNum === 4 ? 3.15 : 4.25);
      // Floor 4 elevator is enclosed by walls and opens ONLY via the single East door into the corridor!
      const nearWestDoor =
        curFloorNum !== 4 &&
        root.position.x >= -24.2 &&
        root.position.x <= -20.58 &&
        root.position.z >= -4.25 &&
        root.position.z <= 4.25;
      const nearNorthSouthApron =
        curFloorNum !== 4 &&
        root.position.x >= -21.2 &&
        root.position.x <= -15.8 &&
        ((root.position.z >= -4.1 && root.position.z <= -2.35) ||
          (root.position.z >= 2.35 && root.position.z <= 4.1));
      const nearElevatorCall: 1 | 2 | 4 | null =
        canUseElevator && !inElevatorA && (nearEastDoor || nearWestDoor || nearNorthSouthApron)
          ? curFloorNum
          : null;

      liveElevatorState.playerInside = inElevatorA;
      liveElevatorState.playerNearCallFloor = nearElevatorCall;

      // Auto-open BOTH East & West doors when walking right up to Cabin A on its current floor!
      if (
        nearElevatorCall !== null &&
        liveElevatorState.currentFloor === nearElevatorCall &&
        liveElevatorState.phase === 'idle_closed' &&
        (nearEastDoor || nearWestDoor) &&
        root.position.z >= -2.85 &&
        root.position.z <= 0.35 &&
        (Math.abs(root.position.x - -16.24) < 2.25 ||
          (curFloorNum !== 4 && Math.abs(root.position.x - -20.76) < 2.25))
      ) {
        callElevatorToFloor(nearElevatorCall);
      }

      // 4C. HIGH-SENSITIVITY ESCALATOR PROXIMITY (shows round Up/Down button on Floor 1 bottom & Floor 2 top!)
      let nextEscDir: 'up' | 'down' | null = null;
      if (canUseElevator && liveEscalatorState.riding === null) {
        if (
          curFloorNum === 1 &&
          root.position.x >= 15.8 &&
          root.position.x <= 20.4 &&
          root.position.z >= -3.4 &&
          root.position.z <= 3.4
        ) {
          nextEscDir = 'up';
        } else if (
          curFloorNum === 2 &&
          root.position.x >= 28.4 &&
          root.position.x <= 33.4 &&
          root.position.z >= -3.4 &&
          root.position.z <= 3.4
        ) {
          nextEscDir = 'down';
        }
      }
      if (liveEscalatorState.nearbyDirection !== nextEscDir) {
        liveEscalatorState.nearbyDirection = nextEscDir;
        notifyEscalatorState();
      }

      const prevElev = store.elevatorHudState;
      const doorQuant = Math.round(liveElevatorState.doorOpen * 25) / 25;
      if (
        prevElev.inside !== inElevatorA ||
        prevElev.nearFloor !== nearElevatorCall ||
        prevElev.currentFloor !== liveElevatorState.currentFloor ||
        prevElev.phase !== liveElevatorState.phase ||
        Math.abs(prevElev.doorOpen - doorQuant) > 0.035
      ) {
        store.setElevatorHudState({
          inside: inElevatorA,
          nearFloor: nearElevatorCall,
          currentFloor: liveElevatorState.currentFloor,
          phase: liveElevatorState.phase,
          doorOpen: doorQuant
        });
      }
    }

    // =========================================================================
    // 5. SYNC TRANSFORM & DETECT SHOP ZONE (~12 Hz)
    // =========================================================================
    if (t - lastSyncRef.current > 0.08) {
      lastSyncRef.current = t;
      store.setPlayerTransform([root.position.x, root.position.y, root.position.z], root.rotation.y, moving);
      const activeX =
        store.carBoardingState === 'seated'
          ? liveCarState.x
          : store.isRidingScooter
            ? liveScooterState.x
            : root.position.x;
      const activeZ =
        store.carBoardingState === 'seated'
          ? liveCarState.z
          : store.isRidingScooter
            ? liveScooterState.z
            : root.position.z;
      // Strict Same-Floor Gating: Floor 1 shop zones, mirrors, checkout & WinMart ONLY activate when player is on Floor 1!
      const isOnFloor1Now = floorBaseYRef.current < 1.5 && root.position.y < 2.2;
      const shopAtPos = !isOnFloor1Now
        ? null
        : !store.isMirrorMode
          ? detectShopAtPosition(activeX, activeZ)
          : store.currentShopId;
      const detectedZoneName = isOnFloor1Now
        ? detectBlueprintZoneName(activeX, activeZ)
        : floorBaseYRef.current >= 14.0
          ? 'TẦNG 4 · CĂN HỘ CAO CẤP'
          : 'TẦNG 2 · SẢNH TRÊN';
      const insideShopNow =
        isOnFloor1Now &&
        (store.isMirrorMode || shopAtPos !== null || isPositionInsideAnyShop(activeX, activeZ));
      store.setLocationZone(detectedZoneName, insideShopNow);

      // Compute nearby boutique mirror shop for ShopHUD (STRICTLY Floor 1 only!)
      let nextMirrorShopId: typeof store.nearbyMirrorShopId = null;
      if (isOnFloor1Now && !store.isMirrorMode) {
        let bestDist = Infinity;
        for (const shop of SHOPS_LAYOUT) {
          if (shop.id === 'accessories' || shop.id === 'sports') continue;
          const distMirror = Math.hypot(
            root.position.x - shop.mirrorPosition[0],
            root.position.z - shop.mirrorPosition[2]
          );
          const distStand = Math.hypot(
            root.position.x - shop.mirrorStandPosition[0],
            root.position.z - shop.mirrorStandPosition[2]
          );
          if (distMirror <= 2.65 || distStand <= 1.75) {
            const d = Math.min(distMirror, distStand);
            if (d < bestDist) {
              bestDist = d;
              nextMirrorShopId = shop.id;
            }
          }
        }
      }
      if (nextMirrorShopId !== store.nearbyMirrorShopId) {
        store.setNearbyMirrorShopId(nextMirrorShopId);
      }

      // Detect WinMart entry/exit (STRICTLY Floor 1 only!)
      const isInsideWinMartNow =
        isOnFloor1Now &&
        activeX >= 13.0 && activeX <= 48.5 && activeZ >= 13.0 && activeZ <= 48.5;
      if (isInsideWinMartNow && !wasInsideWinMartRef.current) {
        store.clearCarriedBagsForShopEntry('winmart');
        if (store.winMartAlarmActive) {
          store.setWinMartAlarmActive(false);
        }
        winMartAlarmUntilRef.current = 0;
      } else if (!isInsideWinMartNow && wasInsideWinMartRef.current) {
        if (
          store.winMartBasketItems.length > 0 &&
          store.carBoardingState === 'outside' &&
          !store.isRidingScooter
        ) {
          store.setWinMartAlarmActive(true);
          winMartAlarmUntilRef.current = performance.now() + 9000;
        }
      }
      wasInsideWinMartRef.current = isInsideWinMartNow;

      // Items bought/held inside any shop disappear from hand once stepping outside that shop (keeping ONLY iPhone 18!)
      if (!store.isMirrorMode) {
        const isInsideBakeryNow =
          activeX >= BAKERY_SHOP_ZONE.minX &&
          activeX <= BAKERY_SHOP_ZONE.maxX &&
          activeZ >= BAKERY_SHOP_ZONE.minZ &&
          activeZ <= BAKERY_SHOP_ZONE.maxZ;
        const shouldClearWinMart =
          !isInsideWinMartNow && (store.carryingWinMartBag || store.winMartCarrier !== 'none');
        const shouldClearCafe =
          store.carriedCafeOrder !== null && shopAtPos !== 'accessories';
        const shouldClearBakery =
          store.carriedBakeryOrder !== null && !isInsideBakeryNow && !store.seatedBakerySeatId;
        const shouldClearRetail =
          store.carriedRetailShopId !== null && shopAtPos !== store.carriedRetailShopId;
        if (shouldClearWinMart || shouldClearCafe || shouldClearBakery || shouldClearRetail) {
          store.clearExitedShopHeldItems({
            clearWinMart: shouldClearWinMart,
            clearCafe: shouldClearCafe,
            clearBakery: shouldClearBakery,
            clearRetail: shouldClearRetail
          });
        }
        const isInsideBbqNow =
          activeX >= -46.5 && activeX <= -18.8 && activeZ >= -53.0 && activeZ <= -38.0;
        if (!isInsideBbqNow && !store.seatedBbqSeatId) {
          if (liveBbqState.stolenFoodBites > 0) {
            liveBbqState.stolenFoodBites = 0;
          }
          if (liveBbqState.playerAction !== 'idle' && liveBbqState.playerAction !== 'none') {
            liveBbqState.playerAction = 'idle';
            liveBbqState.playerActionUntil = 0;
            liveBbqState.playerActionUntilMs = 0;
            liveBbqState.playerActionTableId = null;
          }
        }
      }

      if (
        store.winMartAlarmActive &&
        winMartAlarmUntilRef.current > 0 &&
        performance.now() > winMartAlarmUntilRef.current
      ) {
        store.setWinMartAlarmActive(false);
        winMartAlarmUntilRef.current = 0;
      }

      // When entering any other retail/F&B shop from outside or switching shops, stop carrying previous bags/baskets
      const activeNonWinMartShopKey =
        insideShopNow && !isInsideWinMartNow ? detectedZoneName : null;
      if (
        activeNonWinMartShopKey !== null &&
        activeNonWinMartShopKey !== prevInsideShopZoneRef.current &&
        !store.isMirrorMode
      ) {
        store.clearCarriedBagsForShopEntry(shopAtPos ?? 'clothing');
      }
      prevInsideShopZoneRef.current = activeNonWinMartShopKey;

      if (!store.isMirrorMode) {
        if (shopAtPos !== store.currentShopId) {
          const prevShop = store.currentShopId;
          store.setCurrentShopId(shopAtPos);
          // Trigger anti-theft shop alarm lights & siren when stepping out ANY open edge of a shop
          // while holding unpaid try-on items, cart items, or worn unpaid items belonging to that shop!
          if (
            prevShop !== null &&
            shopAtPos === null &&
            prevShop !== 'accessories' &&
            store.carBoardingState === 'outside' &&
            !store.isRidingScooter
          ) {
            const ownedIds = new Set(store.purchasedBagItems.map((i) => i.id));
            const hasUnpaidFromPrevShop =
              store.tryOnBasket.some((i) => i.shopId === prevShop && !ownedIds.has(i.id)) ||
              store.cartItems.some((i) => i.shopId === prevShop && !ownedIds.has(i.id)) ||
              Object.values(store.equippedOutfit).some(
                (i) => i !== null && i.shopId === prevShop && !ownedIds.has(i.id)
              );
            if (hasUnpaidFromPrevShop) {
              store.triggerShopliftAlarm(prevShop);
            }
          }
        }
      }

      // Auto-exit combat mode only if player walks far away from the target NPC (knockback never cancels combat!)
      if (store.activeAngryNpcId && store.shopliftPhase !== 'grabbed') {
        const distTarget = Math.hypot(
          root.position.x - liveCombatBus.targetX,
          root.position.z - liveCombatBus.targetZ
        );
        const maxCombatDist = 4.2;
        if (distTarget > maxCombatDist) {
          store.exitCombatMode();
        }
      }

      // Detect nearby Floor 4 luxury apartment doors (401..406)
      const nearApt =
        liveVillaState.activeApartmentCode === null
          ? findNearestCorridorApartmentDoor(
              root.position.x,
              floorBaseYRef.current,
              root.position.z
            )
          : null;
      const nextDoorCode = nearApt ? nearApt.code : null;
      if (nextDoorCode !== liveVillaState.nearbyCorridorDoorCode) {
        liveVillaState.nearbyCorridorDoorCode = nextDoorCode;
        notifyVillaUI();
      }

      // Detect nearby massage chair, Highlands Coffee chair, Bakery & Gelato chair, Fountain Bench, BBQ tables, Dropped Bags, WinMart cart bay, car door, keys, VinFast salesman & scooters
      if (
        !store.isMirrorMode &&
        !store.isCharacterView &&
        !store.seatedMassageChairId &&
        !store.seatedCafeSeatId &&
        !store.seatedBakerySeatId &&
        !store.seatedFountainSeatId &&
        !store.seatedBbqSeatId &&
        !store.seatedSalonStationId &&
        !store.restroomToiletStallId &&
        !store.restroomHandWashActive &&
        !store.restroomKickActive &&
        store.carBoardingState === 'outside' &&
        !store.isRidingScooter &&
        floorBaseYRef.current < 1.5
      ) {
        // Detect nearby dropped carried shopping bags to offer Pickup ("Nháº·t tÃºi Ä‘á»“") â€” requires clear reach!
        const nearDroppedBags = Boolean(
          store.droppedCarriedBags &&
            Math.hypot(
              root.position.x - store.droppedCarriedBags.x,
              root.position.z - store.droppedCarriedBags.z
            ) <= 1.65 &&
            hasUnobstructedReach(
              root.position.x,
              root.position.z,
              store.droppedCarriedBags.x,
              store.droppedCarriedBags.z
            )
        );
        if (nearDroppedBags !== store.nearbyDroppedCarriedBags) {
          store.setNearbyDroppedCarriedBags(nearDroppedBags);
        }

        // Detect nearby table-placed Highlands Coffee order â€” only when standing openly in comfortable arm's reach!
        let nearPlacedCafe = false;
        if (store.tablePlacedCafeOrder) {
          const placedSeat = getCafeSeatById(store.tablePlacedCafeOrder.seatId);
          if (placedSeat) {
            const distPlaced = Math.hypot(
              root.position.x - placedSeat.tablePlaceWorldX,
              root.position.z - placedSeat.tablePlaceWorldZ
            );
            const cafeTableBoxId =
              placedSeat.tableId === 'hl-center-sofa'
                ? 'highlands-center-coffee-table'
                : placedSeat.tableId.replace('hl-', 'highlands-');
            nearPlacedCafe =
              distPlaced <= 1.48 &&
              hasUnobstructedReach(
                root.position.x,
                root.position.z,
                placedSeat.tablePlaceWorldX,
                placedSeat.tablePlaceWorldZ,
                [cafeTableBoxId]
              );
          }
        }
        if (nearPlacedCafe !== store.nearbyPlacedCafeOrder) {
          store.setNearbyPlacedCafeOrder(nearPlacedCafe);
        }

        // Detect nearby table-placed Bakery & Gelato item when standing next to bistro table
        let nearPlacedBakery = false;
        if (store.tablePlacedBakeryOrder) {
          const placedBakerySeat = getBakerySeatById(store.tablePlacedBakeryOrder.seatId);
          if (placedBakerySeat) {
            const distPlacedBk = Math.hypot(
              root.position.x - placedBakerySeat.tablePlaceWorldX,
              root.position.z - placedBakerySeat.tablePlaceWorldZ
            );
            nearPlacedBakery =
              distPlacedBk <= 1.52 &&
              hasUnobstructedReach(
                root.position.x,
                root.position.z,
                placedBakerySeat.tablePlaceWorldX,
                placedBakerySeat.tablePlaceWorldZ,
                [placedBakerySeat.colliderId]
              );
          }
        }
        if (nearPlacedBakery !== store.nearbyPlacedBakeryOrder) {
          store.setNearbyPlacedBakeryOrder(nearPlacedBakery);
        }

        let closestVacantChairId: string | null = null;
        let closestVacantDist = 1.65;
        let closestOccupiedChairId: string | null = null;
        let closestOccupiedDist = 1.85;
        for (const chair of ATRIUM_MASSAGE_CHAIRS) {
          const isStillOccupied =
            Boolean(chair.occupiedByNpc) && !liveMassageState.ejectedChairIds.has(chair.id);
          const d = Math.hypot(root.position.x - chair.position[0], root.position.z - chair.position[2]);
          if (isStillOccupied) {
            if (d <= closestOccupiedDist) {
              closestOccupiedDist = d;
              closestOccupiedChairId = chair.id;
            }
          } else if (d <= closestVacantDist) {
            closestVacantDist = d;
            closestVacantChairId = chair.id;
          }
        }
        // Only show "Ngá»“i" if no occupied chair is closer than a vacant one (or if player is right beside a vacant chair)
        if (closestVacantChairId !== store.nearbyMassageChairId) {
          store.setNearbyMassageChairId(closestVacantChairId);
        }
        if (closestOccupiedChairId !== store.nearbyOccupiedChairId) {
          store.setNearbyOccupiedChairId(closestOccupiedChairId);
        }

        // Detect nearby Fountain Bench seats (vacant -> Sit, occupied -> Fight NPC only within ~1.15m!)
        let closestFountainSeatId: string | null = null;
        let closestFountainDist = 1.75;
        let closestOccupiedFountainSeat: (typeof FOUNTAIN_BENCH_SEATS)[number] | null = null;
        let closestOccupiedFountainDist = 1.15;
        for (const fSeat of FOUNTAIN_BENCH_SEATS) {
          const d = Math.hypot(root.position.x - fSeat.worldX, root.position.z - fSeat.worldZ);
          if (isFountainSeatOccupied(fSeat)) {
            if (d <= closestOccupiedFountainDist) {
              closestOccupiedFountainDist = d;
              closestOccupiedFountainSeat = fSeat;
            }
          } else if (d <= closestFountainDist) {
            closestFountainDist = d;
            closestFountainSeatId = fSeat.id;
          }
        }
        if (closestFountainSeatId !== store.nearbyFountainSeatId) {
          store.setNearbyFountainSeatId(closestFountainSeatId);
        }

        // Detect nearby unoccupied Highlands Coffee chair/sofa/banquette ("Ngá»“i") AND occupied cafÃ© seats ("ÄÃ¡nh" <= 1.15m!)
        let closestCafeSeatId: string | null = null;
        let closestCafeDist = 1.56;
        let closestOccupiedCafeSeat: (typeof CAFE_SEATS)[number] | null = null;
        let closestOccupiedCafeDist = 1.15;
        for (const seat of CAFE_SEATS) {
          const d = Math.hypot(root.position.x - seat.worldX, root.position.z - seat.worldZ);
          const seatMaxD = isCafeSeatOccupiedByNpc(seat) ? closestOccupiedCafeDist : closestCafeDist;
          if (d > seatMaxD) continue;
          const ownSeatBoxId =
            seat.chairStyle === 'banquette_chair'
              ? 'highlands-west-banquette'
              : seat.chairStyle === 'center_sofa'
                ? seat.id.startsWith('hl-sofa-n')
                  ? 'highlands-center-sofa-n'
                  : 'highlands-center-sofa-s'
                : `highlands-chair-${seat.id}`;
          if (!hasUnobstructedReach(root.position.x, root.position.z, seat.worldX, seat.worldZ, [ownSeatBoxId])) {
            continue;
          }
          if (isCafeSeatOccupiedByNpc(seat)) {
            closestOccupiedCafeDist = d;
            closestOccupiedCafeSeat = seat;
          } else {
            closestCafeDist = d;
            closestCafeSeatId = seat.id;
          }
        }
        if (closestCafeSeatId !== store.nearbyCafeSeatId) {
          store.setNearbyCafeSeatId(closestCafeSeatId);
        }

        // Detect nearby Shop Kem & Bánh mỳ vacant bistro seats ("Ngồi") AND occupied customer seats ("Đánh đuổi" <= 1.38m!)
        let closestBakerySeatId: string | null = null;
        let closestBakeryDist = 1.68;
        let closestOccupiedBakerySeat: (typeof BAKERY_SEATS)[number] | null = null;
        let closestOccupiedBakeryDist = 1.38;
        for (const bkSeat of BAKERY_SEATS) {
          const d = Math.hypot(root.position.x - bkSeat.worldX, root.position.z - bkSeat.worldZ);
          const seatMaxD = isBakerySeatOccupiedByNpc(bkSeat)
            ? closestOccupiedBakeryDist
            : closestBakeryDist;
          if (d > seatMaxD) continue;
          if (
            !hasUnobstructedReach(
              root.position.x,
              root.position.z,
              bkSeat.worldX,
              bkSeat.worldZ,
              [bkSeat.colliderId]
            )
          ) {
            continue;
          }
          if (isBakerySeatOccupiedByNpc(bkSeat)) {
            closestOccupiedBakeryDist = d;
            closestOccupiedBakerySeat = bkSeat;
          } else {
            closestBakeryDist = d;
            closestBakerySeatId = bkSeat.id;
          }
        }
        if (closestBakerySeatId !== store.nearbyBakerySeatId) {
          store.setNearbyBakerySeatId(closestBakerySeatId);
        }

        // Detect nearby Golden Gate BBQ vacant seats ("Ngồi") AND occupied BBQ NPC seats ("Đánh" <= 1.15m!)
        let closestBbqSeatId: string | null = null;
        let closestBbqDist = 1.98;
        let closestOccupiedBbqSeat: (typeof BBQ_SEATS)[number] | null = null;
        let closestOccupiedBbqDist = 1.15;
        for (const bSeat of BBQ_SEATS) {
          const isBooth = bSeat.tableId.startsWith('bbq-booth-');
          const bTable = getBbqTableById(bSeat.tableId);
          const sideCode = bSeat.side === 'north' ? 'n' : 's';
          const isLeftChair = bTable ? bSeat.worldX < bTable.worldX : true;
          const seatBoxId = isBooth
            ? `${bSeat.tableId}-sofa-${sideCode}`
            : `bbq-chair-${bSeat.tableId}-${sideCode}-${isLeftChair ? 'l' : 'r'}`;

          // For booth sofas, measure reach either to seat center OR to the open East entry end of the sofa bench
          const dCenter = Math.hypot(root.position.x - bSeat.worldX, root.position.z - bSeat.worldZ);
          const eastSofaX = bTable ? bTable.worldX + 1.02 : bSeat.worldX;
          const dEastEntry = isBooth
            ? Math.hypot(root.position.x - eastSofaX, root.position.z - bSeat.worldZ)
            : dCenter;
          const effDist = isBooth ? Math.min(dCenter, dEastEntry) : dCenter;
          const maxD = isBbqSeatOccupiedByNpc(bSeat) ? closestOccupiedBbqDist : closestBbqDist;
          if (effDist > maxD) continue;

          const reachX = isBooth && dEastEntry < dCenter ? eastSofaX : bSeat.worldX;
          if (!hasUnobstructedReach(root.position.x, root.position.z, reachX, bSeat.worldZ, [seatBoxId])) {
            continue;
          }

          if (isBbqSeatOccupiedByNpc(bSeat)) {
            closestOccupiedBbqDist = effDist;
            closestOccupiedBbqSeat = bSeat;
          } else {
            closestBbqDist = effDist;
            closestBbqSeatId = bSeat.id;
          }
        }
        if (closestBbqSeatId !== store.nearbyBbqSeatId) {
          store.setNearbyBbqSeatId(closestBbqSeatId);
        }

        // Detect nearby occupied BBQ tabletop for stealing food ("Cướp đồ ăn trên bàn khách"):
        // ONLY appears when standing openly within comfortable arm's reach of the table edge with ZERO walls, screens, or sofas blocking!
        let nextOccBbqTableId: string | null = null;
        let bestBbqTableReachDist = 1.14;
        for (const table of BBQ_TABLES) {
          const hasOccupiedDiner = BBQ_SEATS.some(
            (s) => s.tableId === table.id && isBbqSeatOccupiedByNpc(s)
          );
          if (!hasOccupiedDiner) continue;
          const halfW = table.tableWidth * 0.5;
          const halfD = table.tableDepth * 0.5;
          const clampedX = Math.max(table.worldX - halfW, Math.min(table.worldX + halfW, root.position.x));
          const clampedZ = Math.max(table.worldZ - halfD, Math.min(table.worldZ + halfD, root.position.z));
          const distToEdge = Math.hypot(root.position.x - clampedX, root.position.z - clampedZ);
          if (distToEdge > bestBbqTableReachDist) continue;
          // Pull reach point slightly inward onto tabletop so booth walls/sofas between player & table are cleanly caught
          const reachTargetX = clampedX + (table.worldX - clampedX) * 0.12;
          const reachTargetZ = clampedZ + (table.worldZ - clampedZ) * 0.12;
          if (
            hasUnobstructedReach(
              root.position.x,
              root.position.z,
              reachTargetX,
              reachTargetZ,
              [`${table.id}-table`]
            )
          ) {
            bestBbqTableReachDist = distToEdge;
            nextOccBbqTableId = table.id;
          }
        }
        if (nextOccBbqTableId !== store.nearbyOccupiedBbqTableId) {
          store.setNearbyOccupiedBbqTableId(nextOccBbqTableId);
        }

        // Detect nearby interactive Mall Restroom actions (hand-wash sink, open stall toilet, or closed stall door kick!)
        const nextRestroomAction = findNearbyRestroomAction(root.position.x, root.position.z);
        store.setNearbyRestroomAction(nextRestroomAction);

        if (closestOccupiedCafeSeat) {
          liveCombatBus.targetX = closestOccupiedCafeSeat.worldX;
          liveCombatBus.targetZ = closestOccupiedCafeSeat.worldZ;
          const cafeNpcTargetId = cafeNpcIdForSeat(closestOccupiedCafeSeat.id);
          if (store.nearbyFightableNpcId !== cafeNpcTargetId) {
            store.setNearbyFightableNpcId(cafeNpcTargetId);
          }
        } else if (closestOccupiedBakerySeat) {
          liveCombatBus.targetX = closestOccupiedBakerySeat.worldX;
          liveCombatBus.targetZ = closestOccupiedBakerySeat.worldZ;
          const bakeryNpcTargetId = bakeryNpcIdForSeat(closestOccupiedBakerySeat.id);
          if (store.nearbyFightableNpcId !== bakeryNpcTargetId) {
            store.setNearbyFightableNpcId(bakeryNpcTargetId);
          }
        } else if (closestOccupiedFountainSeat?.npc) {
          liveCombatBus.targetX = closestOccupiedFountainSeat.worldX;
          liveCombatBus.targetZ = closestOccupiedFountainSeat.worldZ;
          if (store.nearbyFightableNpcId !== closestOccupiedFountainSeat.npc.id) {
            store.setNearbyFightableNpcId(closestOccupiedFountainSeat.npc.id);
          }
        } else if (closestOccupiedBbqSeat) {
          liveCombatBus.targetX = closestOccupiedBbqSeat.worldX;
          liveCombatBus.targetZ = closestOccupiedBbqSeat.worldZ;
          const bbqNpcTargetId = bbqNpcIdForSeat(closestOccupiedBbqSeat.id);
          if (store.nearbyFightableNpcId !== bbqNpcTargetId) {
            store.setNearbyFightableNpcId(bbqNpcTargetId);
          }
        } else if (
          store.nearbyFightableNpcId?.startsWith('cafe_npc_') ||
          store.nearbyFightableNpcId?.startsWith('bakery_npc_') ||
          store.nearbyFightableNpcId?.startsWith('fountain_npc_') ||
          store.nearbyFightableNpcId?.startsWith('bbq_npc_')
        ) {
          store.setNearbyFightableNpcId(null);
        }

        // Detect walking empty-handed into WinMart Supermarket -> auto-prompt to pick Basket OR Bright Silver Cart!
        const isEmptyHandedForBasket =
          store.winMartCarrier === 'none' &&
          !store.carriedCafeOrder &&
          !store.carriedBakeryOrder &&
          !store.carryingWinMartBag &&
          store.winMartCheckoutPhase === 'idle';
        const isInsideWinMartFootprint =
          root.position.x >= 13.0 &&
          root.position.x <= 48.5 &&
          root.position.z >= 13.0 &&
          root.position.z <= 48.5;
        // Automatically return cart/basket when leaving WinMart (cart/basket only allowed inside shop!)
        if (!isInsideWinMartFootprint && store.winMartCarrier !== 'none') {
          store.setWinMartCarrier('none');
        }
        const shouldShowWinMartEntryPrompt =
          isEmptyHandedForBasket &&
          !isCarActive &&
          !isRidingScooter &&
          store.activeSportGear === 'none' &&
          root.position.x >= 13.6 &&
          root.position.x <= 47.6 &&
          root.position.z >= 13.6 &&
          root.position.z <= 47.6 &&
          !store.winMartPromptDismissed;
        if (shouldShowWinMartEntryPrompt !== store.winMartEntryPromptOpen) {
          store.setWinMartEntryPromptOpen(shouldShowWinMartEntryPrompt);
        }

        let nearWinMartBay = false;
        if (isEmptyHandedForBasket) {
          const distBay = Math.hypot(
            root.position.x - WINMART_CART_BAY.worldX,
            root.position.z - WINMART_CART_BAY.worldZ
          );
          if (distBay <= 2.35) {
            nearWinMartBay = true;
          } else {
            for (const sp of WINMART_BASKET_PICKUP_SPOTS) {
              if (Math.hypot(root.position.x - sp.wx, root.position.z - sp.wz) <= 1.85) {
                nearWinMartBay = true;
                break;
              }
            }
          }
        }
        if (nearWinMartBay !== store.nearbyWinMartCartBay) {
          store.setNearbyWinMartCartBay(nearWinMartBay);
        }

        // Detect nearby WinMart stall / cooler / gondola zone ONLY when strictly inside WinMart footprint (13.0..48.5)
        let closestWinMartZone: WinMartZoneId | null = null;
        if (
          store.winMartCheckoutPhase === 'idle' &&
          root.position.x >= 13.0 &&
          root.position.x <= 48.5 &&
          root.position.z >= 13.0 &&
          root.position.z <= 48.5
        ) {
          let bestZoneDist = Infinity;
          for (const zone of WINMART_ZONES) {
            for (const anc of zone.worldAnchors) {
              const d = Math.hypot(root.position.x - anc.wx, root.position.z - anc.wz);
              if (d <= anc.radius && d < bestZoneDist) {
                bestZoneDist = d;
                closestWinMartZone = zone.id;
              }
            }
          }
        }
        if (closestWinMartZone !== store.nearbyWinMartZoneId) {
          store.setNearbyWinMartZoneId(closestWinMartZone);
        }

        // Detect proximity to ALL 3 WinMart Checkout Lanes (#24, #23, #22) + Lane #23 Queue NPC (~1m)!
        const distQueueNpc = Math.hypot(
          root.position.x - liveWinMartCheckout.queueNpcX,
          root.position.z - liveWinMartCheckout.queueNpcZ
        );
        if (liveWinMartCheckout.queueNpcBlocking && distQueueNpc <= 1.18) {
          liveCombatBus.targetX = liveWinMartCheckout.queueNpcX;
          liveCombatBus.targetZ = liveWinMartCheckout.queueNpcZ;
          if (store.nearbyFightableNpcId !== 'winmart_queue_npc') {
            store.setNearbyFightableNpcId('winmart_queue_npc');
          }
        } else if (store.nearbyFightableNpcId === 'winmart_queue_npc') {
          store.setNearbyFightableNpcId(null);
        }

        let ckStatus: 'none' | 'behind_npc' | 'front_ready' = 'none';
        if (store.winMartCheckoutPhase === 'idle' && store.winMartBasketItems.length > 0) {
          let bestLaneDist = Infinity;
          let bestLane: (typeof WINMART_CHECKOUT_LANES)[number] | null = null;
          for (const lane of WINMART_CHECKOUT_LANES) {
            const dFront = Math.hypot(
              root.position.x - lane.frontSpotWorldX,
              root.position.z - lane.frontSpotWorldZ
            );
            const dQueue = lane.hasQueueNpc
              ? Math.hypot(root.position.x - lane.queueSpotWorldX, root.position.z - lane.queueSpotWorldZ)
              : Infinity;
            const minD = Math.min(dFront, dQueue);
            if (minD <= 2.35 && minD < bestLaneDist) {
              bestLaneDist = minD;
              bestLane = lane;
            }
          }
          if (bestLane) {
            if (bestLane.hasQueueNpc && liveWinMartCheckout.queueNpcBlocking) {
              ckStatus = 'behind_npc';
              liveWinMartCheckout.activeLaneIndex = bestLane.laneIndex;
            } else {
              const dFront = Math.hypot(
                root.position.x - bestLane.frontSpotWorldX,
                root.position.z - bestLane.frontSpotWorldZ
              );
              if (dFront <= 2.25) {
                ckStatus = 'front_ready';
                liveWinMartCheckout.activeLaneIndex = bestLane.laneIndex;
              }
            }
          }
        }
        if (ckStatus !== store.nearbyWinMartCheckout) {
          store.setNearbyWinMartCheckout(ckStatus);
        }

        // Detect proximity to Hyundai Tucson driver door handle -> shows round translucent "Mở" ONLY after collecting key!
        const [doorX, doorZ] = getDriverDoorHandleWorldPos();
        const distToDoor = Math.hypot(root.position.x - doorX, root.position.z - doorZ);
        const nearDoor = store.hasCarKey && distToDoor <= 1.78;
        if (nearDoor !== store.nearbyCarDoor) {
          store.setNearbyCarDoor(nearDoor);
        }

        // Detect close proximity to dropped Hyundai smart car key on floor (must walk right up close <= 1.38m!)
        const nearKey =
          store.carKeyDropped &&
          !store.hasCarKey &&
          liveCarState.keyDropped &&
          !liveCarState.keyCollected &&
          Math.hypot(root.position.x - liveCarState.keyX, root.position.z - liveCarState.keyZ) <= 1.38;
        if (nearKey !== store.nearbyDroppedCarKey) {
          store.setNearbyDroppedCarKey(nearKey);
        }

        // Detect close proximity to dropped VinFast master scooter key bundle on floor (must walk right up close <= 1.38m!)
        const nearVfKeyBundle =
          store.vinFastKeyBundleDropped &&
          !store.hasAllVinFastKeys &&
          liveScooterState.keyBundleDropped &&
          !liveScooterState.keyBundleCollected &&
          Math.hypot(root.position.x - liveScooterState.keyBundleX, root.position.z - liveScooterState.keyBundleZ) <= 1.38;
        if (nearVfKeyBundle !== store.nearbyDroppedVinFastKeys) {
          store.setNearbyDroppedVinFastKeys(nearVfKeyBundle);
        }

        // Detect proximity to VinFast Sales Consultant NPC (hidden once player already owns any VinFast scooter key!)
        const hasAnyScooterKey =
          store.hasVinFastKey || store.hasAllVinFastKeys || Boolean(store.vinFastPurchasedColor);
        const distSalesman = Math.hypot(
          root.position.x - VINFAST_SALESMAN_POS.x,
          root.position.z - VINFAST_SALESMAN_POS.z
        );
        const nearSalesman = !hasAnyScooterKey && distSalesman <= 2.45;
        if (nearSalesman !== store.nearbyVinFastSalesman) {
          store.setNearbyVinFastSalesman(nearSalesman);
        }

        // Detect proximity to player's purchased VinFast scooter OR ANY VinFast scooter when carrying master key bundle!
        let nearBike = false;
        let closestColor: VinFastColorId | null = null;
        if (store.hasAllVinFastKeys) {
          let bestDist = 2.35;
          for (const spec of VINFAST_SCOOTER_SPECS) {
            const [sx, , sz] = getScooterCurrentWorldPos(spec.id);
            const d = Math.hypot(root.position.x - sx, root.position.z - sz);
            if (d <= bestDist) {
              bestDist = d;
              closestColor = spec.id;
              nearBike = true;
            }
          }
        } else if (store.hasVinFastKey && store.vinFastPurchasedColor) {
          const d = Math.hypot(root.position.x - liveScooterState.x, root.position.z - liveScooterState.z);
          if (d <= 2.55) {
            nearBike = true;
            closestColor = store.vinFastPurchasedColor;
          }
        }
        if (closestColor !== store.nearbyVinFastScooterColor) {
          store.setNearbyVinFastScooterColor(closestColor);
        }
        if (nearBike !== store.nearbyOwnedScooter) {
          store.setNearbyOwnedScooter(nearBike);
        }

        // Detect proximity to circular 15m x 15m "Sport - Thể thao" pavilion & its display shelves/counters!
        // Strictly inside circular shop footprint AND close to a display/shelf/counter (<= 2.75m).
        const distSport = Math.hypot(
          root.position.x - SPORT_PAVILION_CENTER.x,
          root.position.z - SPORT_PAVILION_CENTER.z
        );
        const insideSportCircle = distSport <= SPORT_PAVILION_CENTER.radius - 0.15;
        const nearSport = insideSportCircle;
        if (nearSport !== store.nearbySportShop) {
          store.setNearbySportShop(nearSport);
        }

        const nearTreadmill =
          store.activeSportGymActivity === 'none' &&
          !store.isSportMirrorMode &&
          Math.hypot(root.position.x - SPORT_TREADMILL_STATION.x, root.position.z - SPORT_TREADMILL_STATION.z) <= 2.25;
        if (nearTreadmill !== store.nearbySportTreadmill) {
          store.setNearbySportTreadmill(nearTreadmill);
        }

        const nearGymBench =
          store.activeSportGymActivity === 'none' &&
          !store.isSportMirrorMode &&
          Math.hypot(root.position.x - SPORT_GYM_BENCH_STATION.x, root.position.z - SPORT_GYM_BENCH_STATION.z) <= 2.35;
        if (nearGymBench !== store.nearbySportGymBench) {
          store.setNearbySportGymBench(nearGymBench);
        }

        const nearSpinBike =
          store.activeSportGymActivity === 'none' &&
          !store.isSportMirrorMode &&
          Math.hypot(root.position.x - SPORT_SPIN_BIKE_STATION.x, root.position.z - SPORT_SPIN_BIKE_STATION.z) <= 2.25;
        if (nearSpinBike !== store.nearbySportSpinBike) {
          store.setNearbySportSpinBike(nearSpinBike);
        }

        const nearSportMirror =
          store.activeSportGymActivity === 'none' &&
          !store.isSportMirrorMode &&
          Math.hypot(root.position.x - SPORT_MIRROR_STATION.x, root.position.z - SPORT_MIRROR_STATION.z) <= 2.45;
        if (nearSportMirror !== store.nearbySportMirror) {
          store.setNearbySportMirror(nearSportMirror);
        }

        // Detect proximity to parked Kick Scooter / Patin Skates dropped on the floor after dismounting!
        const nearParkedScooter = Boolean(
          store.parkedScooter &&
            store.activeSportGear !== 'kick_scooter' &&
            Math.hypot(root.position.x - store.parkedScooter.x, root.position.z - store.parkedScooter.z) <= 2.35 &&
            Math.abs(root.position.y - store.parkedScooter.y) <= 1.2
        );
        if (nearParkedScooter !== store.nearbyParkedScooter) {
          store.setNearbyParkedScooter(nearParkedScooter);
        }

        const nearParkedPatin = Boolean(
          store.parkedPatin &&
            store.activeSportGear !== 'patin' &&
            Math.hypot(root.position.x - store.parkedPatin.x, root.position.z - store.parkedPatin.z) <= 2.35 &&
            Math.abs(root.position.y - store.parkedPatin.y) <= 1.2
        );
        if (nearParkedPatin !== store.nearbyParkedPatin) {
          store.setNearbyParkedPatin(nearParkedPatin);
        }

        // Detect proximity to Ô 4 Kem & Bánh mỳ (La italiö Gelato & BreadTalk Bakery):
        // Active anywhere inside Bakery shop footprint so the compact Top-Left Shop Menu button works seamlessly!
        const insideBakeryFootprint =
          root.position.x >= BAKERY_SHOP_ZONE.minX &&
          root.position.x <= BAKERY_SHOP_ZONE.maxX &&
          root.position.z >= BAKERY_SHOP_ZONE.minZ &&
          root.position.z <= BAKERY_SHOP_ZONE.maxZ;
        const nearBakery = insideBakeryFootprint;
        if (nearBakery !== store.nearbyBakeryShop) {
          store.setNearbyBakeryShop(nearBakery);
        }

        // Detect nearby JR Beauty Salon interactive chairs & shampoo beds (empty -> Ngồi/Nằm, occupied -> Đánh!)
        const { emptyStation: nearSalonEmpty, occupiedStation: nearSalonOccupied } =
          findNearestSalonStation(root.position.x, root.position.z, store.chasedSalonStationIds);
        const nextEmptySalonId = nearSalonEmpty ? nearSalonEmpty.id : null;
        const nextOccSalonId = nearSalonOccupied ? nearSalonOccupied.id : null;
        if (nextEmptySalonId !== store.nearbySalonStationId) {
          store.setNearbySalonStationId(nextEmptySalonId);
        }
        if (nextOccSalonId !== store.nearbyOccupiedSalonStationId) {
          store.setNearbyOccupiedSalonStationId(nextOccSalonId);
        }

        // Detect Game Center Token Bar ("Mua Xèng"), Arcade Seats (Bắn Cá / Bắn Súng / Gắp Thú), Gun Cabinets & Claw Zones
        const onFloor1ForArcade = Math.abs(root.position.y) < 1.5 && store.seatedArcadeSeatId === null;
        const nearTokenBarNow = onFloor1ForArcade && isNearTokenBar(root.position.x, root.position.z);
        const nearArcadeSeatNow = onFloor1ForArcade ? findNearestArcadeMachineSeat(root.position.x, root.position.z, 2.05) : null;
        const nearGunCabNow = onFloor1ForArcade ? findNearestGunCabinet(root.position.x, root.position.z) : null;
        const nearClawNow = onFloor1ForArcade ? findNearestClawZone(root.position.x, root.position.z) : null;
        store.setGameCenterProximity(
          nearTokenBarNow,
          nearArcadeSeatNow ? nearArcadeSeatNow.id : null,
          nearGunCabNow ? nearGunCabNow.id : null,
          nearClawNow ? nearClawNow.id : null
        );
      } else {
        if (
          store.nearbyMassageChairId !== null &&
          (store.seatedMassageChairId !== null ||
            store.seatedCafeSeatId !== null ||
            store.seatedBakerySeatId !== null ||
            store.seatedSalonStationId !== null ||
            store.carBoardingState !== 'outside' ||
            store.isRidingScooter)
        ) {
          store.setNearbyMassageChairId(null);
        }
        if (store.nearbyOccupiedChairId !== null) {
          store.setNearbyOccupiedChairId(null);
        }
        if (store.nearbyCafeSeatId !== null) {
          store.setNearbyCafeSeatId(null);
        }
        if (store.nearbyBakerySeatId !== null) {
          store.setNearbyBakerySeatId(null);
        }
        if (store.nearbyPlacedBakeryOrder) {
          store.setNearbyPlacedBakeryOrder(false);
        }
        if (store.nearbyFountainSeatId !== null) {
          store.setNearbyFountainSeatId(null);
        }
        if (store.nearbyBbqSeatId !== null) {
          store.setNearbyBbqSeatId(null);
        }
        if (store.nearbyOccupiedBbqTableId !== null) {
          store.setNearbyOccupiedBbqTableId(null);
        }
        if (store.nearbyRestroomAction !== null) {
          store.setNearbyRestroomAction(null);
        }
        if (store.nearbySalonStationId !== null) {
          store.setNearbySalonStationId(null);
        }
        if (store.nearbyOccupiedSalonStationId !== null) {
          store.setNearbyOccupiedSalonStationId(null);
        }
        if (store.nearbyDroppedCarriedBags) {
          store.setNearbyDroppedCarriedBags(false);
        }
        if (store.winMartEntryPromptOpen) {
          store.setWinMartEntryPromptOpen(false);
        }
        if (store.nearbyWinMartCartBay) {
          store.setNearbyWinMartCartBay(false);
        }
        if (store.nearbyWinMartZoneId !== null) {
          store.setNearbyWinMartZoneId(null);
        }
        if (store.nearbyWinMartCheckout !== 'none') {
          store.setNearbyWinMartCheckout('none');
        }
        if (store.nearbyCarDoor) {
          store.setNearbyCarDoor(false);
        }
        if (store.nearbyDroppedCarKey) {
          store.setNearbyDroppedCarKey(false);
        }
        if (store.nearbyDroppedVinFastKeys) {
          store.setNearbyDroppedVinFastKeys(false);
        }
        if (store.nearbyVinFastSalesman) {
          store.setNearbyVinFastSalesman(false);
        }
        if (store.nearbyOwnedScooter) {
          store.setNearbyOwnedScooter(false);
        }
        if (store.nearbyVinFastScooterColor !== null) {
          store.setNearbyVinFastScooterColor(null);
        }
        if (store.nearbySportShop) {
          store.setNearbySportShop(false);
        }
        if (store.nearbySportTreadmill) {
          store.setNearbySportTreadmill(false);
        }
        if (store.nearbySportGymBench) {
          store.setNearbySportGymBench(false);
        }
        if (store.nearbySportMirror) {
          store.setNearbySportMirror(false);
        }
        if (store.nearbyParkedScooter) {
          store.setNearbyParkedScooter(false);
        }
        if (store.nearbyParkedPatin) {
          store.setNearbyParkedPatin(false);
        }
        if (store.nearbyBakeryShop) {
          store.setNearbyBakeryShop(false);
        }
        if (store.nearbyTokenBar || store.nearbyArcadeSeatId !== null || store.nearbyGunCabinetId !== null || store.nearbyClawZoneId !== null) {
          store.setGameCenterProximity(false, null, null, null);
        }
      }
    }
  });

  const initialPos = useGameStore.getState().playerPosition;
  const initialRot = useGameStore.getState().playerRotationY;

  return (
    <>
      <group
        ref={rootRef}
        name="playerCharacter"
        userData={{ occlusionExempt: true }}
        position={initialPos}
        rotation={[0, initialRot, 0]}
      >
        {activeSportGear === 'kick_scooter' && (
          <RideableKickScooterMesh colorId={selectedKickScooterColor} />
        )}
        <group
          name="protagonist-gear-lift-group"
          position={[
            0,
            activeSportGear === 'kick_scooter'
              ? 0.112
              : activeSportGear === 'patin'
                ? 0.056
                : 0,
            0
          ]}
        >
          {HAS_CUSTOM_GLB && selectedCharacterId === 'kjj' && (
            <Suspense fallback={null}>
              <CustomGlbCharacter
                bagCount={purchasedCount}
                rigMapRef={rigMapRef}
                faceMeshRef={faceMeshRef}
                faceMatRef={faceMatRef}
                faceUniformsRef={faceUniformsRef}
                exprTexturesRef={exprTexturesRef}
                bagSwayRef={bagSwayRef}
                screenLitRef={screenLitRef}
              />
            </Suspense>
          )}
        </group>
      </group>
      {false && <PlayerSoftGroundShadow />}
      <DroppedCarriedBagsWorldProp />
      <ParkedSportGearWorldProps />
      <TabletopRestingOrangeIphone />
    </>
  );
}

/**
 * Glossy Cosmic Orange iPhone 17 resting flat on the Highlands Coffee or Bakery/Gelato tabletop
 * whenever the player is eating/drinking or holding a cup/food (hides automatically when she picks
 * the phone back up into her hand after placing her cup/food down on the table!).
 */
function TabletopRestingOrangeIphone() {
  const seatedCafeSeatId = useGameStore((s) => s.seatedCafeSeatId);
  const isCafePhoneBrowsing = useGameStore((s) => s.isCafePhoneBrowsing);
  const seatedBakerySeatId = useGameStore((s) => s.seatedBakerySeatId);
  const isBakeryPhoneBrowsing = useGameStore((s) => s.isBakeryPhoneBrowsing);

  const placement = useMemo(() => {
    if (seatedCafeSeatId && !isCafePhoneBrowsing) {
      const seat = getCafeSeatById(seatedCafeSeatId);
      if (seat) {
        const rightX = Math.cos(seat.facingYaw);
        const rightZ = -Math.sin(seat.facingYaw);
        return {
          x: seat.tablePlaceWorldX - rightX * 0.16,
          y: (seat.chairStyle === 'center_sofa' ? 0.52 : 0.74) + 0.0055,
          z: seat.tablePlaceWorldZ - rightZ * 0.16,
          rotY: seat.facingYaw + 0.18
        };
      }
    }
    if (seatedBakerySeatId && !isBakeryPhoneBrowsing) {
      const seat = getBakerySeatById(seatedBakerySeatId);
      if (seat) {
        const rightX = Math.cos(seat.facingYaw);
        const rightZ = -Math.sin(seat.facingYaw);
        return {
          x: seat.tablePlaceWorldX - rightX * 0.15,
          y: 0.765 + 0.0055,
          z: seat.tablePlaceWorldZ - rightZ * 0.15,
          rotY: seat.facingYaw + 0.16
        };
      }
    }
    return null;
  }, [seatedCafeSeatId, isCafePhoneBrowsing, seatedBakerySeatId, isBakeryPhoneBrowsing]);

  if (!placement) return null;

  return (
    <group
      name="dining-tabletop-iphone17"
      position={[placement.x, placement.y, placement.z]}
      rotation={[0, placement.rotY, 0]}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.074, 0.009, 0.154]} />
        <meshPhysicalMaterial color="#ea6c2c" metalness={0.65} roughness={0.22} clearcoat={0.9} />
      </mesh>
      <mesh position={[0, 0.0049, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.068, 0.146]} />
        <meshStandardMaterial
          color="#111827"
          emissive="#1e293b"
          emissiveIntensity={0.38}
          roughness={0.08}
          metalness={0.18}
        />
      </mesh>
      <mesh position={[0, 0.0053, -0.058]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.020, 0.0055]} />
        <meshBasicMaterial color="#020617" />
      </mesh>
    </group>
  );
}

/**
 * Soft diffuse radial-gradient floor contact shadow exclusively under the playable character
 * (Kjjm — never rendered on NPCs to save GPU fillrate).
 * Automatically hides when riding vehicles, flying mounts, or sitting/lying off the floor.
 */
function PlayerSoftGroundShadow() {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);

  const shadowTex = useMemo(() => {
    const sz = 128;
    const canvas = document.createElement('canvas');
    canvas.width = sz;
    canvas.height = sz;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(sz / 2, sz / 2, sz * 0.04, sz / 2, sz / 2, sz * 0.5);
      grad.addColorStop(0.0, 'rgba(15, 23, 42, 0.60)');
      grad.addColorStop(0.45, 'rgba(15, 23, 42, 0.32)');
      grad.addColorStop(0.78, 'rgba(15, 23, 42, 0.07)');
      grad.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, sz, sz);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      shadowTex.dispose();
    };
  }, [shadowTex]);

  useFrame(() => {
    const mesh = meshRef.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;
    const hideShadow =
      liveCarState.boardingState === 'seated' ||
      liveScooterState.isRiding ||
      liveFloor2State.activeMount !== 'none' ||
      liveEscalatorState.riding !== null;
    if (hideShadow) {
      mesh.visible = false;
      return;
    }
    const py = livePlayerTransform.y;
    const deckY = py > 12.5 ? FLOOR4_DECK_Y : py > 2.8 ? FLOOR2_DECK_Y : 0;
    const heightAboveFloor = Math.max(0, py - deckY);
    if (heightAboveFloor > 0.75) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    mesh.position.set(livePlayerTransform.x, deckY + 0.032, livePlayerTransform.z);
    mesh.rotation.set(-Math.PI / 2, 0, -livePlayerTransform.rotY);
    const fade = THREE.MathUtils.clamp(1.0 - heightAboveFloor / 0.75, 0, 1);
    const spread = 1.0 + heightAboveFloor * 0.45;
    mesh.scale.set(spread, spread, 1);
    mat.opacity = 0.62 * fade * fade;
  });

  return (
    <mesh
      ref={meshRef}
      name="player-soft-ground-shadow"
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={6}
    >
      <planeGeometry args={[0.84, 0.68]} />
      <meshBasicMaterial
        ref={matRef}
        map={shadowTex}
        transparent
        opacity={0.62}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-4}
        polygonOffsetUnits={-4}
      />
    </mesh>
  );
}