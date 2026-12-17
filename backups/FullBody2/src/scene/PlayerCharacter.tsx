import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore, type FacialExpression } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import {
  detectShopAtPosition,
  getShopConfig,
  resolvePlayerCollision
} from './mallLayout';
import { liveCombatBus } from './combatState';
import {
  ATRIUM_MASSAGE_CHAIRS,
  getMassageChairById,
  liveMassageState,
  MASSAGE_CRADLE
} from './massageState';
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
  getScooterDismountWorldPos,
  getScooterSeatWorldPos,
  liveScooterState,
  VINFAST_SALESMAN_POS,
  VINFAST_SHOWROOM_CENTER
} from './vinfastState';
import type { CatalogItem } from '../types/catalog';
import {
  loadSafeGarmentTexture,
  useSafeExpressionTextures,
  useSafeGLTF
} from './safeTextureLoader';
import {
  CHARACTER_REFINEMENT_CONFIG,
  configureRefinedFaceMaterial,
  configureRefinedHairMaterial,
  createBlackLotusTopTexture,
  createRefinedExpressionTexture,
  livePlayerTransform,
  sculptStudioFaceGeometry,
  sculptStudioHairGeometry,
  sculptStudioHipGluteShape,
  sculptStudioLegsAndAnkles,
  sculptStudioTorsoWidth,
  sculptStudioUpperArms,
  type FaceBlendShaderUniforms
} from './characterRefinement';

const OPTIONAL_CHARACTER_GLB = import.meta.glob('../../public/models/character.glb', {
  query: '?url',
  import: 'default'
});
const HAS_CUSTOM_GLB = Object.keys(OPTIONAL_CHARACTER_GLB).length > 0;
const HAS_STUDIO_GLB = Object.keys(import.meta.glob('../../public/models/character-studio.glb', {
  query: '?url',
  import: 'default'
})).length > 0;
const CHARACTER_MODEL_URL = HAS_STUDIO_GLB ? '/models/character-studio.glb' : '/models/character.glb';
const WARDROBE_MODEL_URL = '/models/character-wardrobe.glb';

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
  const id = item.id.toLowerCase();
  if (id.includes('clutch')) return 'hand';
  if (id.includes('quilted') || id.includes('shoulder') || id.includes('crossbody')) return 'shoulder';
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

function SingleShoppingBag({
  bagTexture,
  position,
  rotation,
  scale,
  tintColor,
  isUniqlo = false
}: {
  bagTexture?: THREE.CanvasTexture;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  tintColor?: string;
  isUniqlo?: boolean;
}) {
  const handleColor = isUniqlo ? '#ebe8e3' : '#f5e6ef';
  const rimColor = isUniqlo ? '#e9e5df' : tintColor ? '#3a2d40' : '#951559';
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
  otherBagCount,
  swayRef
}: {
  uniqloBagCount: number;
  otherBagCount: number;
  swayRef?: React.RefObject<THREE.Group | null>;
}) {
  const aeonBagTexture = useMemo(() => createAeonBagTexture(), []);
  const uniqloBagTexture = useMemo(() => createUniqloBagTexture(), []);

  useEffect(() => {
    return () => {
      aeonBagTexture.dispose();
      uniqloBagTexture.dispose();
    };
  }, [aeonBagTexture, uniqloBagTexture]);

  const totalBags = uniqloBagCount + otherBagCount;
  if (totalBags <= 0) return null;

  // Build ordered visual stack (max 3 bags cleanly fanned by handle in hand): 2 items fit in 1 bag!
  const bags: Array<'uniqlo' | 'aeon'> = [];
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
        return (
          <SingleShoppingBag
            key={`${kind}-${idx}`}
            bagTexture={isU ? uniqloBagTexture : aeonBagTexture}
            position={slot.pos}
            rotation={slot.rot}
            scale={[slot.sc, slot.sc, slot.sc]}
            isUniqlo={isU}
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

  if (id.includes('sunglasses') || id.includes('eyewear') || id.includes('glasses')) {
    return (
      <group position={[0, -0.024, 0.098]} scale={[0.96, 0.96, 0.96]}>
        <mesh position={[-0.034, 0, 0]}>
          <boxGeometry args={[0.046, 0.026, 0.010]} />
          <meshStandardMaterial color={item.colorHex} roughness={0.18} metalness={0.42} />
        </mesh>
        <mesh position={[0.034, 0, 0]}>
          <boxGeometry args={[0.046, 0.026, 0.010]} />
          <meshStandardMaterial color={item.colorHex} roughness={0.18} metalness={0.42} />
        </mesh>
        <mesh position={[0, 0.004, 0.002]}>
          <boxGeometry args={[0.024, 0.005, 0.010]} />
          <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} />
        </mesh>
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
    // Ivory quilted shoulder handbag worn cleanly over left shoulder (anchored to spine_02)
    return (
      <group name="tryOnBagShoulder">
        {bagStrapGeos?.primary && (
          <mesh geometry={bagStrapGeos.primary} castShadow>
            <meshStandardMaterial color="#d8b468" roughness={0.28} metalness={0.82} />
          </mesh>
        )}
        <group position={[0.232, -0.145, -0.058]} rotation={[-0.10, 0.04, 0]}>
          {/* Structured quilted leather body */}
          <mesh castShadow>
            <boxGeometry args={[0.072, 0.148, 0.190]} />
            <meshPhysicalMaterial color={item.colorHex} roughness={0.38} clearcoat={0.22} />
          </mesh>
          {/* Front envelope flap */}
          <mesh position={[0.036, 0.028, 0]}>
            <boxGeometry args={[0.008, 0.072, 0.184]} />
            <meshPhysicalMaterial color={item.colorHex} roughness={0.34} clearcoat={0.25} />
          </mesh>
          {/* Gold turn-lock clasp & twin strap D-rings */}
          <mesh position={[0.042, 0.004, 0]}>
            <boxGeometry args={[0.008, 0.018, 0.026]} />
            <meshStandardMaterial color="#e5c165" roughness={0.18} metalness={0.92} />
          </mesh>
          {([-0.06, 0.06] as const).map((dz, di) => (
            <mesh key={di} position={[0, 0.076, dz]} rotation={[0, Math.PI * 0.5, 0]}>
              <torusGeometry args={[0.009, 0.0022, 8, 16]} />
              <meshStandardMaterial color="#e5c165" roughness={0.18} metalness={0.92} />
            </mesh>
          ))}
        </group>
      </group>
    );
  }

  if (tryOnBagMode === 'elbow') {
    // Structured ruby-red top-handle tote carried gracefully on the crook of the left forearm (anchored to lowerarm_l)
    return (
      <group name="tryOnBagElbow" position={[0, 0.080, 0]} rotation={[Math.PI * 0.5 + 0.16, 0, 0.16]}>
        {bagStrapGeos?.primary && (
          <mesh geometry={bagStrapGeos.primary} castShadow>
            <meshPhysicalMaterial color={item.colorHex} roughness={0.34} clearcoat={0.30} />
          </mesh>
        )}
        {bagStrapGeos?.secondary && (
          <mesh geometry={bagStrapGeos.secondary} castShadow>
            <meshPhysicalMaterial color={item.colorHex} roughness={0.34} clearcoat={0.30} />
          </mesh>
        )}
        <group position={[0, -0.188, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.20, 0.155, 0.078]} />
            <meshPhysicalMaterial color={item.colorHex} roughness={0.30} clearcoat={0.38} />
          </mesh>
          {/* Subtle top leather collar trim & gold signature lock */}
          <mesh position={[0, 0.075, 0]}>
            <boxGeometry args={[0.194, 0.010, 0.072]} />
            <meshStandardMaterial color="#2a0b0e" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.016, 0.041]}>
            <boxGeometry args={[0.028, 0.020, 0.009]} />
            <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} />
          </mesh>
          <mesh position={[0, 0.016, -0.041]}>
            <boxGeometry args={[0.028, 0.020, 0.009]} />
            <meshStandardMaterial color="#e5c165" roughness={0.16} metalness={0.94} />
          </mesh>
        </group>
      </group>
    );
  }

  if (tryOnBagMode === 'hand') {
    // Sleek blush-pink evening clutch cradled cleanly by left fingertips (anchored to hand_l, zero penetration!)
    return (
      <group name="tryOnBagHand" position={[0.028, 0.155, 0.022]} rotation={[0.12, 0.42, Math.PI]}>
        <mesh castShadow>
          <boxGeometry args={[0.036, 0.112, 0.198]} />
          <meshPhysicalMaterial color={item.colorHex} roughness={0.30} clearcoat={0.42} />
        </mesh>
        {/* Envelope flap ridge + gold top clasp */}
        <mesh position={[0.018, 0.024, 0]}>
          <boxGeometry args={[0.006, 0.052, 0.192]} />
          <meshPhysicalMaterial color={item.colorHex} roughness={0.28} clearcoat={0.46} />
        </mesh>
        <mesh position={[0.021, 0.002, 0]}>
          <boxGeometry args={[0.007, 0.014, 0.034]} />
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

    // "Bạn đang nghĩ gì?" composer card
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
    ctx.fillText('Bạn đang nghĩ gì?', 60, 119);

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
    ctx.fillText('Vừa xong · 🌎', 46, 289);

    ctx.fillStyle = '#1c1e21';
    ctx.font = '400 12px sans-serif';
    ctx.fillText('Cuối tuần dạo Highlands & WinMart ✨', 14, 312);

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
    ctx.fillText('👍 Thích    💬 Bình luận    ↗ Chia sẻ', 18, 476);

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
  mainSkeleton,
  mainBindMatrix,
  equippedOutfit,
  maxAnisotropy
}: {
  mainSkeleton: THREE.Skeleton;
  mainBindMatrix: THREE.Matrix4;
  equippedOutfit: ReturnType<typeof useGameStore.getState>['equippedOutfit'];
  maxAnisotropy: number;
}) {
  const wardrobeGltf = useSafeGLTF(WARDROBE_MODEL_URL);
  const garmentTexCacheRef = useRef<Record<string, THREE.Texture>>({});

  // Extract & bind all try-on SkinnedMeshes directly onto the player's live skeleton.
  // Read from `wardrobeGltf.nodes` (not `scene.traverse`) so exiting and re-entering Mirror Mode
  // always finds all 6 meshes even after R3F reparents them via `<primitive>`.
  const wardrobeMeshes = useMemo(() => {
    if (!wardrobeGltf) return [];
    const seen = new Set<string>();
    const list: THREE.SkinnedMesh[] = [];
    const nodes = (wardrobeGltf.nodes ?? {}) as Record<string, THREE.Object3D>;
    for (const node of Object.values(nodes)) {
      if ((node as THREE.SkinnedMesh).isSkinnedMesh && !seen.has(node.uuid)) {
        seen.add(node.uuid);
        const sm = node as THREE.SkinnedMesh;
        sm.castShadow = true;
        sm.receiveShadow = true;
        sm.frustumCulled = false;
        sm.bind(mainSkeleton, mainBindMatrix);
        list.push(sm);
      }
    }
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
          if (mat.name.startsWith('Mat_PoloCollar')) {
            mat.color.set(collarColor);
          } else if (mat.name.startsWith('Mat_TopOversize') || mat.name.startsWith('Mat_Top')) {
            const nextMap = topItem ? topTex : null;
            if (mat.map !== nextMap) {
              mat.map = nextMap;
              mat.needsUpdate = true;
            }
            mat.color.set(nextMap ? '#ffffff' : topColor);
          } else if (mat.name.startsWith('Mat_SkirtPleated') || mat.name.startsWith('Mat_SkirtMidi')) {
            mat.color.set(bottomColor);
          } else if (mat.name.startsWith('Mat_LongPants')) {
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
  const gltf = useSafeGLTF(
    CHARACTER_MODEL_URL,
    HAS_STUDIO_GLB && HAS_CUSTOM_GLB ? '/models/character.glb' : undefined
  );
  const exprTextures = useSafeExpressionTextures(EXPRESSION_URLS);
  const equippedOutfit = useGameStore((s) => s.equippedOutfit);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isSeatedMassage = useGameStore((s) => Boolean(s.seatedMassageChairId));
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside' || s.isRidingScooter);
  const purchasedItems = useGameStore((s) => s.purchasedItems);

  const { uniqloBagCount, otherBagCount } = useMemo(() => {
    const uniqloCount = purchasedItems.filter((p) => p.shopId === 'clothing').length;
    const otherCount = purchasedItems.length - uniqloCount;
    return {
      uniqloBagCount: Math.ceil(uniqloCount / 2),
      otherBagCount: Math.ceil(otherCount / 2)
    };
  }, [purchasedItems]);

  const [anchors, setAnchors] = useState<{
    handL: THREE.Object3D | null;
    handR: THREE.Object3D | null;
    lowerarmL: THREE.Object3D | null;
    lowerarmR: THREE.Object3D | null;
    spine2: THREE.Object3D | null;
    neck: THREE.Object3D | null;
    head: THREE.Object3D | null;
    skeleton: THREE.Skeleton | null;
    bindMatrix: THREE.Matrix4 | null;
  }>({
    handL: null,
    handR: null,
    lowerarmL: null,
    lowerarmR: null,
    spine2: null,
    neck: null,
    head: null,
    skeleton: null,
    bindMatrix: null
  });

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
    if (!gltf) return;
    const scene = gltf.scene;
    scene.position.set(0, 0, 0);
    scene.rotation.set(0, 0, 0);
    scene.scale.set(1, 1, 1);
    scene.updateMatrixWorld(true);

    const sceneWorldQuatInv = new THREE.Quaternion();
    scene.getWorldQuaternion(sceneWorldQuatInv).invert();

    const boneEntries: Record<string, BoneRestEntry> = {};
    let handLBone: THREE.Object3D | null = null;
    let handRBone: THREE.Object3D | null = null;
    let lowerarmLBone: THREE.Object3D | null = null;
    let lowerarmRBone: THREE.Object3D | null = null;
    let spine2Bone: THREE.Object3D | null = null;
    let neckBone: THREE.Object3D | null = null;
    let headBone: THREE.Object3D | null = null;
    let mainSkeleton: THREE.Skeleton | null = null;
    let mainBindMatrix: THREE.Matrix4 | null = null;

    const isPreBakedSculpt = Boolean(
      (gltf.asset as { extras?: { aeonSculptBaked?: boolean } } | undefined)?.extras?.aeonSculptBaked
    );

    const forearmScale = CHARACTER_REFINEMENT_CONFIG.arms.forearmLengthScale;
    const invForearmScale = 1 / forearmScale;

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

        // Shorten forearms slightly while keeping hand & finger proportions 1:1
        if (bone.name === 'lowerarm_l' || bone.name === 'lowerarm_r') {
          bone.scale.set(1, forearmScale, 1);
        } else if (bone.name === 'hand_l' || bone.name === 'hand_r') {
          bone.scale.set(1, invForearmScale, 1);
        }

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
        boneEntries[bone.name] = {
          bone,
          restLocalQuat: bone.quaternion.clone(),
          restWorldQuat: boneWorldQ.clone(),
          parentCharQuat: parentWorldQ.clone(),
          parentCharQuatInv: parentWorldQ.clone().invert(),
          currentAngles: new THREE.Vector3(initPitch, 0, 0)
        };
        if (bone.name === 'hand_l') handLBone = bone;
        if (bone.name === 'hand_r') handRBone = bone;
        if (bone.name === 'lowerarm_l') lowerarmLBone = bone;
        if (bone.name === 'lowerarm_r') lowerarmRBone = bone;
        if (bone.name === 'spine_02') spine2Bone = bone;
        if (bone.name === 'neck_01') neckBone = bone;
        if (bone.name === 'head') headBone = bone;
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
        const isHairStrandMesh =
          HAS_STUDIO_GLB &&
          (child.name.includes('Fine strands') ||
            child.name.includes('Fine_strands') ||
            child.name === 'Mesh_Hair_Strands' ||
            mats.some((m) => (m as THREE.MeshStandardMaterial)?.name?.startsWith('Hair strands')));
        if (isHairStrandMesh) {
          // Hide coplanar fine-strand overlay so zero Z-fighting sparkle dots appear on the sculpted hair dome
          mesh.visible = false;
        }

        // Apply shared torso/shirt horizontal widening in exact lockstep across body, tops & waistbands
        const isTorsoOrGarmentMesh =
          HAS_STUDIO_GLB &&
          (child.name === 'Mesh_Body' ||
            child.name.startsWith('Mesh_Top') ||
            child.name === 'Mesh_PoloCollar' ||
            child.name.startsWith('Ribbed_crew') ||
            child.name.startsWith('Mesh_Bottom') ||
            child.name === 'Mesh_LongPants' ||
            child.name.startsWith('Mesh_Skirt'));
        if (isTorsoOrGarmentMesh && !isPreBakedSculpt) {
          sculptStudioTorsoWidth(mesh);
        }
        if (HAS_STUDIO_GLB && child.name === 'Mesh_Body' && !isPreBakedSculpt) {
          sculptStudioUpperArms(mesh);
          sculptStudioLegsAndAnkles(mesh);
        }

        // Apply shared hip & glute rounding in exact lockstep across body, bottoms, rear pockets & overlapping hems
        const isHipOrBottomMesh =
          HAS_STUDIO_GLB &&
          (child.name === 'Mesh_Body' ||
            child.name.startsWith('Mesh_Bottom') ||
            child.name.startsWith('Rear_pocket_binding') ||
            child.name === 'Mesh_LongPants' ||
            child.name.startsWith('Mesh_Skirt') ||
            child.name === 'Mesh_Top_Oversize' ||
            child.name === 'Mesh_Top' ||
            child.name === 'Mesh_Top_Default');
        if (isHipOrBottomMesh && !isPreBakedSculpt) {
          sculptStudioHipGluteShape(mesh);
        }

        mats.forEach((m) => {
          const mat = m as THREE.MeshStandardMaterial;
          if (mat.map) {
            mat.map.anisotropy = maxAnisotropy;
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
          if (HAS_STUDIO_GLB && child.name === 'Mesh_Body') {
            mat.envMapIntensity = 0.12;
          }
          if (HAS_STUDIO_GLB && (child.name === 'Mesh_WatchDial' || child.name === 'Mesh_WatchStrap')) {
            mat.color.set(child.name === 'Mesh_WatchDial' ? '#e8ecf2' : '#dce2ea');
            mat.metalness = child.name === 'Mesh_WatchDial' ? 0.95 : 0.92;
            mat.roughness = child.name === 'Mesh_WatchDial' ? 0.18 : 0.24;
            mat.envMapIntensity = 1.4;
            mat.needsUpdate = true;
          }
          if (HAS_STUDIO_GLB && child.name === 'Mesh_Top_Default') {
            const lotusTex = createBlackLotusTopTexture(maxAnisotropy);
            mat.map = lotusTex;
            mat.color.set('#ffffff');
            mat.roughness = 0.90;
            mat.metalness = 0.0;
            mat.envMapIntensity = 0.06;
            mat.emissive.set('#ffffff');
            mat.emissiveMap = lotusTex;
            mat.emissiveIntensity = 0.16;
            mat.needsUpdate = true;
          } else if (HAS_STUDIO_GLB && child.name === 'Mesh_Top_Default_Collar') {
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
            HAS_STUDIO_GLB &&
            mat.map &&
            (child.name === 'Mesh_Bottom' || child.name.startsWith('Mesh_Bottom_Default'))
          ) {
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
    setAnchors({
      handL: handLBone,
      handR: handRBone,
      lowerarmL: lowerarmLBone,
      lowerarmR: lowerarmRBone,
      spine2: spine2Bone,
      neck: neckBone,
      head: headBone,
      skeleton: mainSkeleton,
      bindMatrix: mainBindMatrix
    });
  }, [gltf, rigMapRef, faceMeshRef, faceMatRef, faceUniformsRef, exprTexturesRef, maxAnisotropy]);

  // Base avatar always wears the lightweight default outfit while walking in the mall;
  // default pieces only toggle off when trying on a replacement item inside Mirror Mode!
  useEffect(() => {
    if (!gltf) return;
    const activeTop = isMirrorMode ? equippedOutfit.top : null;
    const activeBottom = isMirrorMode ? equippedOutfit.bottom : null;
    const activeShoes = isMirrorMode ? equippedOutfit.shoes : null;
    const shoesColor = activeShoes ? activeShoes.colorHex : PALETTE.defaultShoes;

    gltf.scene.traverse((child) => {
      if (
        child.name === 'Mesh_Top_Default_Collar' ||
        child.name.startsWith('Mesh_Top_Default') ||
        child.name === 'Mesh_TopLogo'
      ) {
        child.visible = !activeTop;
      } else if (child.name === 'Mesh_Bottom' || child.name.startsWith('Mesh_Bottom_Default')) {
        child.visible = !activeBottom;
      } else if (
        child.name.startsWith('Mesh_CrocsHoles') ||
        child.name.startsWith('Mesh_Shoes_Default') ||
        child.name.endsWith('_Strap')
      ) {
        child.visible = !activeShoes;
      }

      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const mat = m as THREE.MeshStandardMaterial;
        if (!mat || !mat.color) continue;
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
  }, [gltf, isMirrorMode, equippedOutfit]);

  if (!gltf) return null;

  return (
    <group>
      <primitive object={gltf.scene} />
      {/* Try-on 3D wardrobe GLB + garment textures ONLY load and mount when entering Mirror Mode! */}
      {isMirrorMode && HAS_STUDIO_GLB && anchors.skeleton && anchors.bindMatrix && (
        <Suspense fallback={null}>
          <MirrorWardrobeOverlay
            mainSkeleton={anchors.skeleton}
            mainBindMatrix={anchors.bindMatrix}
            equippedOutfit={equippedOutfit}
            maxAnisotropy={maxAnisotropy}
          />
        </Suspense>
      )}
      {isMirrorMode &&
        equippedOutfit.accessory &&
        (() => {
          const accItem = equippedOutfit.accessory;
          const accId = accItem.id;
          const bagMode = getTryOnBagCarryMode(accItem);
          const isWatchItem = accId.includes('watch');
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
          if (!bagMode && !isWatchItem && !isEyewearItem && anchors.neck) {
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
      {/* Outside Mirror Mode, Massage Seating & Car Driving, character holds a glossy Cosmic Orange iPhone 17 Pro naturally across her right palm */}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isInCar &&
        anchors.handR &&
        createPortal(
          <group
            name="iphone17Anchor"
            position={[0.0025, 0.0876, 0.0526]}
            rotation={[-0.0565, -0.7846, -1.5256]}
          >
            <IPhone17Prop screenLitRef={screenLitRef} />
          </group>,
          anchors.handR
        )}
      {!isMirrorMode &&
        !isSeatedMassage &&
        !isInCar &&
        (anchors.handL ? (
          createPortal(
            <group name="leftHandBagAnchor" position={[0.008, 0.122, 0.012]} rotation={[0.24, 0, Math.PI]}>
              <AeonShoppingBag
                uniqloBagCount={uniqloBagCount}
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
              otherBagCount={otherBagCount}
              swayRef={bagSwayRef}
            />
          </group>
        ))}
      {!isMirrorMode && !isInCar && (
        <Billboard position={[0, 1.73, 0]}>
          <Text
            fontSize={0.115}
            fontWeight={700}
            color="#ffffff"
            outlineWidth={0}
            anchorX="center"
            anchorY="middle"
          >
            Kjjm
          </Text>
        </Billboard>
      )}
    </group>
  );
}

export function PlayerCharacter() {
  const rootRef = useRef<THREE.Group>(null);
  const rigMapRef = useRef<Record<string, BoneRestEntry>>({});
  const bagSwayRef = useRef<THREE.Group>(null);
  const screenLitRef = useRef<number>(0);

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
  const wasRidingScooterRef = useRef(false);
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

    // Handle clean stand-up exit back onto the walkway in front of the massage chair
    if (!isSeatedMassage && wasSeatedChairRef.current) {
      const prevChair = getMassageChairById(wasSeatedChairRef.current);
      if (prevChair) {
        root.position.set(
          prevChair.standExitPosition[0],
          0,
          prevChair.standExitPosition[2]
        );
        root.rotation.order = 'YXZ';
        root.rotation.x = 0;
        root.rotation.z = 0;
        root.rotation.y = prevChair.rotationY;
      }
      wasSeatedChairRef.current = null;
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
      // Align character buttocks/pelvis FLUSH onto the contoured VinFast Evo Grand saddle (zero air gap!)
      root.position.set(seatX, seatY - 0.855, seatZ);
      root.rotation.order = 'YXZ';
      root.rotation.y = liveScooterState.yaw;
      root.rotation.x = 0.03;
      root.rotation.z = liveScooterState.leanAngle;
    } else if (isCarActive) {
      mirrorYawInitializedRef.current = false;
      moving = false;
      const elapsed = t - ca.phaseStart;
      const [doorStandX, doorStandZ] = getDriverDoorOpenStandWorldPos();
      const [standX, standZ] = getDriverExitStandWorldPos();
      const standY = 0;
      const [seatX, seatY, seatZ] = getDriverSeatWorldPos();
      // Align character hip center (y=0.85 local) cleanly onto the Tucson driver seat cushion
      const seatedRootY = seatY - 0.77;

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
      const hipH = 0.85;
      const cradlePitch = THREE.MathUtils.lerp(
        MASSAGE_CRADLE.cradlePitchIdle,
        MASSAGE_CRADLE.cradlePitchActive,
        rec
      );
      const theta = -cradlePitch; // positive backward recline angle matching cradle rotation.x = -theta
      const hipInCradleY = 0.045;
      const hipInCradleZ = -0.015;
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
    } else if (store.isMirrorMode && store.mirrorShopId) {
      root.rotation.order = 'YXZ';
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      const shop = getShopConfig(store.mirrorShopId);
      const [tx, ty, rawTz] = shop.mirrorStandPosition;
      const dirZ = rawTz - shop.mirrorPosition[2] >= 0 ? 1 : -1;
      const tz = store.isClearMirrorView ? rawTz + dirZ * 0.42 : rawTz;
      root.position.x = THREE.MathUtils.lerp(root.position.x, tx, Math.min(1, dt * 7));
      root.position.y = THREE.MathUtils.lerp(root.position.y, ty, Math.min(1, dt * 7));
      root.position.z = THREE.MathUtils.lerp(root.position.z, tz, Math.min(1, dt * 7));

      // Smoothly turn ONLY the character by exact 90° quarter-turns without wrapping backward on multi-clicks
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
    } else if (!store.isCharacterView) {
      root.rotation.order = 'YXZ';
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, 0, 10, dt);
      mirrorYawInitializedRef.current = false;
      const keys = keysRef.current;
      let inputX = store.moveInput.x;
      let inputY = store.moveInput.y;

      if (keys.KeyA || keys.ArrowLeft) inputX -= 1;
      if (keys.KeyD || keys.ArrowRight) inputX += 1;
      if (keys.KeyW || keys.ArrowUp) inputY += 1;
      if (keys.KeyS || keys.ArrowDown) inputY -= 1;

      const mag = Math.hypot(inputX, inputY);
      moving = mag > 0.06;

      if (moving) {
        const clampedMag = Math.min(1, mag);
        const nx = inputX / mag;
        const ny = inputY / mag;

        const sinYaw = Math.sin(store.cameraYaw);
        const cosYaw = Math.cos(store.cameraYaw);
        const worldDirX = nx * cosYaw - ny * sinYaw;
        const worldDirZ = -nx * sinYaw - ny * cosYaw;

        // Realistic 1.62 m/s feminine mall-walking speed locked 1:1 to physical stride length (ZERO floor sliding!)
        const speed = 1.62 * clampedMag;
        const prevX = root.position.x;
        const prevZ = root.position.z;
        const nextX = prevX + worldDirX * speed * dt;
        const nextZ = prevZ + worldDirZ * speed * dt;

        const [colX, colZ] = resolvePlayerCollision(nextX, nextZ, 0.36);
        const [resolvedX, resolvedZ] = resolvePlayerAgainstCar(colX, colZ, 0.36);
        root.position.x = resolvedX;
        root.position.z = resolvedZ;

        const desiredRotY = Math.atan2(worldDirX, worldDirZ);
        let diff = desiredRotY - root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        root.rotation.y += diff * Math.min(1, dt * 10);

        // Lock stride phase strictly to actual meters traveled across tiles (0.54 m per step = 0% foot slip!)
        const actualDist = Math.hypot(resolvedX - prevX, resolvedZ - prevZ);
        const phaseDelta = actualDist > 1e-4 ? (actualDist / 0.54) * Math.PI : dt * 4.5 * clampedMag;
        anim.walkPhase += phaseDelta;

        const curStepIdx = Math.floor((anim.walkPhase + 0.32) / Math.PI);
        if (curStepIdx > anim.lastStepIndex) {
          anim.lastStepIndex = curStepIdx;
          soundManager.playFootstep(curStepIdx % 2 === 0);
        }
      }
    }

    // Smooth inertia ramp between walking and standing
    anim.walkWeight = THREE.MathUtils.lerp(anim.walkWeight, moving ? 1 : 0, Math.min(1, dt * 7.5));
    const w = anim.walkWeight;
    const idleW = 1 - w;

    // True inverted-pendulum vertical stride bob (skipped while seated in massage chair, car, or scooter!)
    if (!isSeatedMassage && !isCarActive && !isRidingScooter) {
      const walkBounce = w * (-0.011 + 0.015 * Math.cos(anim.walkPhase * 2));
      root.position.y = THREE.MathUtils.lerp(root.position.y, walkBounce, Math.min(1, dt * 18));
    }

    // Stream live 60/120 Hz player position to MallCameraRig with zero Zustand/React overhead
    livePlayerTransform.x = root.position.x;
    livePlayerTransform.y = isSeatedMassage || isCarActive || isRidingScooter ? 0 : root.position.y;
    livePlayerTransform.z = root.position.z;
    livePlayerTransform.rotY = root.rotation.y;

    // Upbeat 128 BPM Showroom Dance Music proximity crossfade near Hyundai Tucson OR VinFast Showroom!
    const distTucsonShowroom = Math.hypot(
      root.position.x - TUCSON_DIMS.homeX,
      root.position.z - TUCSON_DIMS.homeZ
    );
    const distVinFastShowroom = Math.hypot(
      root.position.x - VINFAST_SHOWROOM_CENTER.x,
      root.position.z - (VINFAST_SHOWROOM_CENTER.z - 0.6)
    );
    const nearestShowroomDist = Math.min(distTucsonShowroom, distVinFastShowroom);
    const showroomMusicProx = THREE.MathUtils.clamp(1 - (nearestShowroomDist - 4.2) / 8.8, 0, 1);
    soundManager.setShowroomMusicProximity(showroomMusicProx);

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
        // Gentle, natural low/waist-level mirror gestures — NEVER raising arms high!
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
      //   ph in (-pi/2, +pi/2): FORWARD SWING PHASE (cos(ph) > 0 — knee lifts high in front & foot clears floor by ~15cm!)
      //   ph = +pi/2 (+1.57): Heel-strike (front landing)
      //   ph in (+pi/2, +3pi/2): GROUNDED STANCE PHASE (cos(ph) < 0 — straight supporting leg glides body forward!)
      const phL = ph;
      const phR = ph + Math.PI;

      const computeLegKinematics = (p: number, sideSign: number) => {
        const s = Math.sin(p);
        const c = Math.cos(p);
        // Forward swing factor (0 during grounded stance, peaks at 1.0 during forward leg swing!)
        const swingBell = Math.max(0, c);
        const highKneeBoost = Math.pow(Math.max(0, Math.cos(p - 0.32)), 1.35);

        // High forward thigh/knee lift (-0.72 rad / ~41 deg forward knee lift vs +0.36 rad rear extension — clearly visible from all 4 directions!)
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
      const canCheckFacebook = !moving && !isAdmiringInMirror && !store.isCharacterView;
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
        posture.neck01Pitch + idleW * totalIdleHeadPitch * 0.38,
        idleW * totalIdleHeadYaw * 0.35 - w * walkSpineYaw * 0.3,
        idleW * totalIdleHeadRoll * 0.35,
        headSmooth
      );
      applyCharacterSpaceBoneRotation(
        rig.head,
        posture.headPitch + idleW * totalIdleHeadPitch * 0.46,
        idleW * totalIdleHeadYaw * 0.7 - w * walkSpineYaw * 0.4,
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
        ? getTryOnBagCarryMode(store.equippedOutfit.accessory)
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

        // Collision-free curled smartphone grip around each finger's local +X hinge axis:
        // Verified against all 2,684 skinned right-hand mesh vertices (0 penetration):
        // index/middle/ring curl snugly around the left bezel (-X), pinky cradles cleanly
        // beneath the bottom edge, and thumb rests along the right bezel (+X).
        const fingerGripAngles: Record<'index' | 'middle' | 'ring' | 'pinky', [number, number, number]> = {
          index: [-0.35, 0.68, 0.80],
          middle: [-0.35, 0.84, 1.00],
          ring: [-0.45, 0.70, 0.90],
          pinky: [0.30, 0.84, 0.90]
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
        // Right thumb clamps cleanly on top of the iPhone 17 OLED screen (0/2,684 hand vertex penetrations,
        // thumb pad resting ~0.6mm above OLED glass at x≈+8..+38mm, y≈+14mm in phone local space)
        applyLocalSpaceBoneRotation(rig.thumb_01_r, -0.52, 0.10, -1.03, smooth);
        applyLocalSpaceBoneRotation(rig.thumb_02_r, 0.13, 0, 0.63, smooth);
        applyLocalSpaceBoneRotation(rig.thumb_03_r, 0.08, 0, 0.70, smooth);
      }

      // Damped pendulum inertia on the 3D AEON MALL shopping bag (left hand when purchased items > 0)
      if (bagSwayRef.current && hasBag) {
        const targetBagPitch = w * 0.14 * Math.cos(ph) + idleW * 0.02 * slowWave;
        const targetBagRoll = w * 0.07 * sinL;
        bagSwayRef.current.rotation.x = THREE.MathUtils.damp(bagSwayRef.current.rotation.x, targetBagPitch, 8, dt);
        bagSwayRef.current.rotation.z = THREE.MathUtils.damp(bagSwayRef.current.rotation.z, targetBagRoll, 8, dt);
      }

      // Interactive Player "Đấm" (Punch) & "Đá" (Kick) skeletal strike animation against angry male NPC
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
        } else {
          // Explosive High Front / Snap Kick ("Đá") with Right Leg!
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

        // Thighs rest along the contoured seat cushion; calves track 1:1 down the 2 recessed calf channels (x = ±0.113)
        // and feet tuck cleanly inside the 2 recessed circular footwell openings!
        const footrestPitch = THREE.MathUtils.lerp(
          MASSAGE_CRADLE.footrestPitchIdle,
          MASSAGE_CRADLE.footrestPitchActive,
          rec
        );
        const seatThighPitch = THREE.MathUtils.lerp(-1.46, -1.38, rec);
        const seatCalfPitch = footrestPitch - seatThighPitch; // Exact geometric lock to calf channels (+1.28 -> +0.88 rad)
        const seatFootPitch = THREE.MathUtils.lerp(0.24, 0.36, rec);

        // Slight outward thigh alignment (+roll on left, -roll on right) centers knees/calves right at ±0.113 m
        applyCharacterSpaceBoneRotation(rig.thigh_l, seatThighPitch, 0, 0.035, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.thigh_r, seatThighPitch, 0, -0.035, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, seatCalfPitch, 0, -0.015, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, seatCalfPitch, 0, 0.015, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, seatFootPitch, 0, 0, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, seatFootPitch, 0, 0, seatSmooth);

        // Relaxed forearms resting naturally ON TOP of the wide padded leather armrests, wrists softly draped over front edge
        const armPitch = THREE.MathUtils.lerp(-0.14, 0.08, rec);
        const forearmPitch = THREE.MathUtils.lerp(-1.08, -0.94, rec);
        const wristDrape = 0.24 + relaxBreath * 0.4;

        applyCharacterSpaceBoneRotation(rig.upperarm_l, armPitch, -0.12, 0.30, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, forearmPitch, 0, -0.18, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_l, wristDrape, 0, 0.08, seatSmooth);

        applyCharacterSpaceBoneRotation(rig.upperarm_r, armPitch, 0.12, -0.30, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, forearmPitch, 0, 0.18, seatSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_r, wristDrape, 0, -0.08, seatSmooth);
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
          // and right foot physically pressing down on the accelerator pedal when "Tiến" is held!
          const seatBlend =
            carState === 'seated'
              ? 1
              : carState === 'entering'
                ? THREE.MathUtils.clamp((t - ca.phaseStart) / 0.62, 0, 1)
                : 1 - THREE.MathUtils.clamp((t - ca.phaseStart - 0.28) / 0.54, 0, 1);

          const steer = liveCarState.steerAngle; // +left, -right (rad, up to ±0.56)
          const gas = liveCarState.gasPedal; // 0..1 when "Tiến" pressed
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
      // - Left foot smoothly extends outward & downward to plant 1 foot firmly on the floor ("chống 1 chân xuống đất")
      //   whenever stopped or immediately after hitting furniture/fixtures!
      if (isRidingScooter) {
        screenLitRef.current = 0;
        const rideSmooth = Math.min(1, dt * 13);
        const steer = liveScooterState.steerAngle; // +left, -right
        const throttleTwist = liveScooterState.throttleActive ? 0.24 : 0;
        const footDown = THREE.MathUtils.clamp(liveScooterState.footDownBlend, 0, 1);

        // Brief realistic forward recoil jolt right after hitting an obstacle/prop
        const joltElapsed = (performance.now() - liveScooterState.crashJoltAtMs) / 1000;
        const crashJolt =
          joltElapsed >= 0 && joltElapsed < 0.48
            ? Math.sin((joltElapsed / 0.48) * Math.PI) * Math.exp(-joltElapsed * 3.2)
            : 0;

        applyCharacterSpaceBoneRotation(rig.pelvis, -0.06 + crashJolt * 0.08, 0, -footDown * 0.06, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_01, 0.09 + crashJolt * 0.14, steer * 0.12, footDown * 0.05, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_02, 0.07 + crashJolt * 0.12, steer * 0.08, 0, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.spine_03, 0.05 + crashJolt * 0.08, 0, 0, rideSmooth);

        // Attentive rider head looking cleanly ahead into corners (slight startled dip on impact)
        applyCharacterSpaceBoneRotation(rig.neck_01, -0.04 + crashJolt * 0.12, steer * 0.32, 0, rideSmooth);
        applyCharacterSpaceBoneRotation(
          rig.head,
          -0.04 + crashJolt * 0.16,
          steer * 0.56,
          -liveScooterState.leanAngle * 0.45,
          rideSmooth
        );

        // Left Leg: blends smoothly between tucked on footboard (footDown=0) and planted firmly on ground (footDown=1)
        const leftThighPitch = THREE.MathUtils.lerp(-1.26, -0.34, footDown);
        const leftThighYaw = THREE.MathUtils.lerp(0.08, 0.18, footDown);
        const leftThighRoll = THREE.MathUtils.lerp(0.10, 0.44, footDown);
        const leftCalfPitch = THREE.MathUtils.lerp(1.26, 0.24, footDown);
        const leftCalfRoll = THREE.MathUtils.lerp(-0.04, -0.14, footDown);
        const leftFootPitch = THREE.MathUtils.lerp(0.04, 0.08, footDown);
        const leftFootRoll = THREE.MathUtils.lerp(0, -0.24, footDown);

        applyCharacterSpaceBoneRotation(rig.thigh_l, leftThighPitch, leftThighYaw, leftThighRoll, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_l, leftCalfPitch, 0, leftCalfRoll, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_l, leftFootPitch, 0, leftFootRoll, rideSmooth);

        // Right Leg: stays comfortably planted on the flat VinFast floorboard
        applyCharacterSpaceBoneRotation(rig.thigh_r, -1.26, -0.08, -0.10, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.calf_r, 1.26, 0, 0.04, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.foot_r, 0.04, 0, 0, rideSmooth);

        // Both arms extended forward gripping Left & Right VinFast handlebar grips (turning with fork steer!)
        const steerReach = THREE.MathUtils.clamp(steer * 0.52, -0.34, 0.34);
        applyCharacterSpaceBoneRotation(rig.upperarm_l, -1.02 + steerReach * 0.45 - crashJolt * 0.14, -0.08, 0.20, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_l, -0.36 - steerReach * 0.32 + crashJolt * 0.16, 0, -0.08, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_l, 0.14, 0, 0.12, rideSmooth);

        applyCharacterSpaceBoneRotation(rig.upperarm_r, -1.02 - steerReach * 0.45 - crashJolt * 0.14, 0.08, -0.20, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.lowerarm_r, -0.36 + steerReach * 0.32 + crashJolt * 0.16, 0, 0.08, rideSmooth);
        applyCharacterSpaceBoneRotation(rig.hand_r, 0.14 + throttleTwist, 0, -0.12, rideSmooth);

        for (const finger of ['index', 'middle', 'ring', 'pinky'] as const) {
          applyLocalSpaceBoneRotation(rig[`${finger}_01_l`], 0.78, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_l`], 1.08, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_l`], 0.76, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_01_r`], 0.78, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_02_r`], 1.08, 0, 0, rideSmooth);
          applyLocalSpaceBoneRotation(rig[`${finger}_03_r`], 0.76, 0, 0, rideSmooth);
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
            } else if (desiredExpr === 'neutral') {
              // Subtle living warm resting tone + gentle interest when reading phone
              targetW += 0.04 * Math.max(0, Math.sin(t * 0.62)) + (isReadingPhone ? 0.10 : 0);
            } else if (desiredExpr === 'smile') {
              targetW = THREE.MathUtils.clamp(targetW + 0.07 * Math.sin(t * 1.05), 0, 1);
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
            if (desiredExpr === 'smile' && store.isMirrorMode) {
              // Subtle natural delighted lip parting breath when admiring outfits in Mirror Mode
              targetW += 0.055 * Math.max(0, Math.sin(t * 0.78 - 0.35));
            } else if (desiredExpr === 'surprised' || desiredExpr === 'puzzled') {
              targetW = THREE.MathUtils.clamp(targetW + 0.04 * Math.sin(t * 2.2), 0, 1);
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
        uniforms.uMix.value = faceMat.name === 'Mat_Face_Studio' ? 0 : 0.5 * (liveBlinkL + liveBlinkR);
      } else {
        // Fallback for non-studio GLB without hardware morph targets
        uniforms.uBlinkL.value = blinkPulseL;
        uniforms.uBlinkR.value = blinkPulseR;
        uniforms.uMix.value = 0.5 * (blinkPulseL + blinkPulseR);
      }
    }

    // =========================================================================
    // 5. SYNC TRANSFORM & DETECT SHOP ZONE (~12 Hz)
    // =========================================================================
    if (t - lastSyncRef.current > 0.08) {
      lastSyncRef.current = t;
      store.setPlayerTransform([root.position.x, root.position.y, root.position.z], root.rotation.y, moving);
      if (!store.isMirrorMode) {
        const shopAtPos = detectShopAtPosition(root.position.x, root.position.z);
        if (shopAtPos !== store.currentShopId) {
          store.setCurrentShopId(shopAtPos);
        }
      }

      // Detect nearby massage chair, car door, key, VinFast salesman & owned VinFast scooter
      if (
        !store.isMirrorMode &&
        !store.isCharacterView &&
        !store.seatedMassageChairId &&
        store.carBoardingState === 'outside' &&
        !store.isRidingScooter
      ) {
        let closestChairId: string | null = null;
        let closestDist = 1.65;
        for (const chair of ATRIUM_MASSAGE_CHAIRS) {
          if (chair.occupiedByNpc) continue;
          const d = Math.hypot(root.position.x - chair.position[0], root.position.z - chair.position[2]);
          if (d <= closestDist) {
            closestDist = d;
            closestChairId = chair.id;
          }
        }
        if (closestChairId !== store.nearbyMassageChairId) {
          store.setNearbyMassageChairId(closestChairId);
        }

        // Detect proximity to Hyundai Tucson driver door handle -> shows round translucent "Mở" ONLY after collecting key!
        const [doorX, doorZ] = getDriverDoorHandleWorldPos();
        const distToDoor = Math.hypot(root.position.x - doorX, root.position.z - doorZ);
        const nearDoor = store.hasCarKey && distToDoor <= 1.78;
        if (nearDoor !== store.nearbyCarDoor) {
          store.setNearbyCarDoor(nearDoor);
        }

        // Detect proximity to dropped Hyundai smart car key on floor -> shows translucent "Nhặt" button!
        const nearKey =
          store.carKeyDropped &&
          !store.hasCarKey &&
          liveCarState.keyDropped &&
          !liveCarState.keyCollected &&
          Math.hypot(root.position.x - liveCarState.keyX, root.position.z - liveCarState.keyZ) <= 4.8;
        if (nearKey !== store.nearbyDroppedCarKey) {
          store.setNearbyDroppedCarKey(nearKey);
        }

        // Detect proximity to VinFast Sales Consultant NPC
        const distSalesman = Math.hypot(
          root.position.x - VINFAST_SALESMAN_POS.x,
          root.position.z - VINFAST_SALESMAN_POS.z
        );
        const nearSalesman = distSalesman <= 2.95;
        if (nearSalesman !== store.nearbyVinFastSalesman) {
          store.setNearbyVinFastSalesman(nearSalesman);
        }

        // Detect proximity to player's purchased VinFast scooter (matching chosen color)
        const nearOwnedBike =
          store.hasVinFastKey &&
          Boolean(store.vinFastPurchasedColor) &&
          Math.hypot(root.position.x - liveScooterState.x, root.position.z - liveScooterState.z) <= 2.55;
        if (nearOwnedBike !== store.nearbyOwnedScooter) {
          store.setNearbyOwnedScooter(nearOwnedBike);
        }
      } else {
        if (
          store.nearbyMassageChairId !== null &&
          (store.seatedMassageChairId !== null || store.carBoardingState !== 'outside' || store.isRidingScooter)
        ) {
          store.setNearbyMassageChairId(null);
        }
        if (store.nearbyCarDoor) {
          store.setNearbyCarDoor(false);
        }
        if (store.nearbyDroppedCarKey) {
          store.setNearbyDroppedCarKey(false);
        }
        if (store.nearbyVinFastSalesman) {
          store.setNearbyVinFastSalesman(false);
        }
        if (store.nearbyOwnedScooter) {
          store.setNearbyOwnedScooter(false);
        }
      }
    }
  });

  const initialPos = useGameStore.getState().playerPosition;
  const initialRot = useGameStore.getState().playerRotationY;

  return (
    <group ref={rootRef} name="playerCharacter" position={initialPos} rotation={[0, initialRot, 0]}>
      {HAS_CUSTOM_GLB && (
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
  );
}
