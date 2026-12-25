import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { getSharedPhotoTexture } from './mallTextures';
import { useZoneLodTier } from './MallLodEngine';
import {
  WINMART_CHECKOUT_MAIN,
  WINMART_PHOTOS,
  liveWinMartCheckout,
  type WinMartBasketEntry,
  type WinMartProduct
} from './winmartState';
import { winmartLocalToWorld } from './mallLayout';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { useGameStore } from '../store/useGameStore';
import {
  liveCombatBus,
  pickRandomGroundPose,
  computeNpcGroundPose,
  type NpcGroundPose
} from './combatState';
import { soundManager } from '../audio/soundManager';

/* ============================================================================
   1. PROCEDURAL BLENDER-STYLE ORGANIC VERTEX-DISPLACED GEOMETRIES
   Every produce piece, flexible pouch, bottle, meat tray, and crinkled white
   plastic grocery bag has natural organic asymmetry, wrinkles, ribs, or folds —
   ZERO uniform smooth spheres or rigid cubes!
   ============================================================================ */

function displaceGeometry(
  geo: THREE.BufferGeometry,
  fn: (x: number, y: number, z: number, idx: number) => [number, number, number]
): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [nx, ny, nz] = fn(pos.getX(i), pos.getY(i), pos.getZ(i), i);
    pos.setXYZ(i, nx, ny, nz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

interface OrganicGeoPack {
  apple: THREE.BufferGeometry;
  mango: THREE.BufferGeometry;
  durian: THREE.BufferGeometry;
  pear: THREE.BufferGeometry;
  citrus: THREE.BufferGeometry;
  eggplant: THREE.BufferGeometry;
  zucchini: THREE.BufferGeometry;
  cabbage: THREE.BufferGeometry;
  pouch: THREE.BufferGeometry;
  bottle: THREE.BufferGeometry;
  meatTray: THREE.BufferGeometry;
  meatMound: THREE.BufferGeometry;
  plasticBag: THREE.BufferGeometry;
}

let cachedOrganicGeos: OrganicGeoPack | null = null;

export function getOrganicWinMartGeos(): OrganicGeoPack {
  if (cachedOrganicGeos) return cachedOrganicGeos;

  // 1) Organic bumpy dimpled apple (crown & base indent + subtle 5-lobe ridge)
  const apple = displaceGeometry(new THREE.SphereGeometry(0.052, 14, 12), (x, y, z) => {
    const rXZ = Math.hypot(x, z);
    const angle = Math.atan2(z, x);
    const dimple = Math.exp(-rXZ * rXZ * 620) * 0.015;
    const ny = y > 0 ? y * 0.94 - dimple : y * 0.92 + dimple * 0.85;
    const lobe = 1 + Math.sin(angle * 5 + y * 9) * 0.045 + Math.cos(angle * 3 - y * 14) * 0.03;
    const taperBottom = y < 0 ? 1 + y * 1.45 : 1 + y * 0.35;
    return [x * lobe * taperBottom, ny, z * lobe * taperBottom];
  });

  // 2) Organic kidney-curved Vietnamese mango
  const mango = displaceGeometry(new THREE.SphereGeometry(0.056, 14, 12), (x, y, z) => {
    const t = y / 0.056; // -1..1
    const ny = y * 1.48;
    const curveX = Math.sin((t + 0.3) * 1.35) * 0.016;
    const belly = t < 0 ? 1.0 + (1 + t) * 0.14 : 1.0 - t * 0.34;
    const flatZ = 0.78 + Math.sin(x * 32 + y * 18) * 0.03;
    return [x * belly * 0.92 + curveX, ny, z * belly * flatZ];
  });

  // 3) Spiky Ri6 Durian (oval body with sharp radiating thorn clusters)
  const durian = displaceGeometry(new THREE.IcosahedronGeometry(0.105, 3), (x, y, z) => {
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const theta = Math.atan2(nz, nx);
    const phi = Math.acos(THREE.MathUtils.clamp(ny, -1, 1));
    const spikeWave = Math.abs(Math.sin(theta * 9) * Math.sin(phi * 8));
    const spike = Math.pow(spikeWave, 2.2) * 0.022;
    const r = 0.102 + spike;
    return [nx * r * 0.95, ny * r * 1.18, nz * r * 0.95];
  });

  // 4) Teardrop Asian pear / rose apple with organic wobble
  const pear = displaceGeometry(new THREE.SphereGeometry(0.054, 14, 12), (x, y, z) => {
    const t = y / 0.054; // -1..1
    const neck = t > 0 ? 1 - t * 0.42 : 1 + Math.sin((t + 1) * Math.PI * 0.6) * 0.16;
    const wobble = 1 + Math.sin(x * 45 + z * 38) * 0.035;
    return [x * neck * wobble, y * 1.24, z * neck * wobble];
  });

  // 5) Slightly flattened bumpy orange / tangerine
  const citrus = displaceGeometry(new THREE.SphereGeometry(0.048, 12, 10), (x, y, z) => {
    const dimple = 1 + Math.sin(x * 95) * Math.cos(y * 95) * Math.sin(z * 95) * 0.032;
    return [x * 1.04 * dimple, y * 0.91 * dimple, z * 1.04 * dimple];
  });

  // 6) Curved glossy bulbous-bottom eggplant
  const eggplant = displaceGeometry(new THREE.CylinderGeometry(0.022, 0.042, 0.21, 12, 10), (x, y, z) => {
    const t = (y + 0.105) / 0.21; // 0..1
    const bulb = 0.85 + Math.sin(t * Math.PI) * 0.42 + (1 - t) * 0.16;
    const bendX = Math.sin(t * Math.PI * 0.85) * 0.024;
    const wrinkle = 1 + Math.sin(t * 18 + Math.atan2(z, x) * 3) * 0.035;
    return [x * bulb * wrinkle + bendX, y, z * bulb * wrinkle];
  });

  // 7) Curved ribbed zucchini / cucumber
  const zucchini = displaceGeometry(new THREE.CylinderGeometry(0.024, 0.028, 0.22, 12, 10), (x, y, z) => {
    const t = (y + 0.11) / 0.22;
    const angle = Math.atan2(z, x);
    const rib = 1 + Math.sin(angle * 7) * 0.055;
    const taper = Math.sin(Math.pow(t, 0.82) * Math.PI);
    const capScale = 0.55 + Math.max(0.25, taper) * 0.52;
    const bendX = Math.sin(t * Math.PI) * 0.018;
    return [x * rib * capScale + bendX, y, z * rib * capScale];
  });

  // 8) Crinkled layered leafy cabbage / lettuce head
  const cabbage = displaceGeometry(new THREE.IcosahedronGeometry(0.102, 3), (x, y, z) => {
    const angle = Math.atan2(z, x);
    const fold =
      1 +
      Math.sin(angle * 5 + y * 22) * 0.095 +
      Math.cos(angle * 8 - y * 16) * 0.055 +
      Math.sin((x + z) * 34) * 0.035;
    return [x * fold * 1.05, y * fold * 0.88, z * fold * 1.05];
  });

  // 9) Pinched crinkled flexible supermarket stand-up pouch (detergent / coffee / snacks / sausage)
  const pouch = displaceGeometry(new THREE.BoxGeometry(0.165, 0.225, 0.072, 6, 8, 4), (x, y, z) => {
    const t = (y + 0.1125) / 0.225; // 0 (bottom) .. 1 (top heat-seal)
    // Pinch Z flat at top heat-seal, swell softly in lower-middle belly
    const depthProfile = t > 0.84 ? 0.18 + (1 - t) * 2.2 : 0.72 + Math.sin(t * Math.PI) * 0.45;
    // Slight inward flare near waist + organic crinkled plastic waves
    const widthProfile = 1.0 - t * 0.08 + Math.sin(t * Math.PI) * 0.05;
    const crinkle = Math.sin(y * 38 + x * 24) * 0.0045;
    return [x * widthProfile + crinkle, y, z * depthProfile + crinkle * 0.9];
  });

  // 10) Contoured supermarket bottle (cooking oil / fish sauce / orange juice) via LatheGeometry
  const bottlePoints = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.041, 0.004),
    new THREE.Vector2(0.044, 0.035),
    new THREE.Vector2(0.042, 0.095),
    new THREE.Vector2(0.037, 0.135), // ergonomic waist indent
    new THREE.Vector2(0.041, 0.175),
    new THREE.Vector2(0.034, 0.215), // shoulder taper
    new THREE.Vector2(0.017, 0.242), // neck
    new THREE.Vector2(0.019, 0.258), // screw cap
    new THREE.Vector2(0.018, 0.272),
    new THREE.Vector2(0.001, 0.273)
  ];
  const bottle = new THREE.LatheGeometry(bottlePoints, 14);
  bottle.computeVertexNormals();

  // 11) Molded foam meat/veggie tray + irregular wrapped meat mound
  const meatTray = displaceGeometry(new THREE.BoxGeometry(0.205, 0.026, 0.145, 4, 2, 4), (x, y, z) => {
    const topFlare = y > 0 ? 1.07 : 0.93;
    return [x * topFlare, y, z * topFlare];
  });
  const meatMound = displaceGeometry(new THREE.SphereGeometry(0.072, 12, 8), (x, y, z) => {
    const ny = Math.max(0, y) * 0.46;
    const lump = 1 + Math.sin(x * 42 + z * 34) * 0.12 + Math.cos(z * 55) * 0.08;
    return [x * 1.18 * lump, ny, z * 0.84 * lump];
  });

  // 12) Crinkled white supermarket plastic grocery bag (flared folded belly)
  const plasticBag = displaceGeometry(new THREE.CylinderGeometry(0.13, 0.155, 0.29, 16, 10), (x, y, z) => {
    const t = (y + 0.145) / 0.29; // 0..1
    const angle = Math.atan2(z, x);
    // Flatten slightly along Z like a real filled t-shirt grocery bag
    const belly = 0.88 + Math.sin(t * Math.PI) * 0.28;
    const fold = 1 + Math.sin(angle * 6 + t * 9) * 0.075 + Math.cos(angle * 11 - t * 6) * 0.035;
    return [x * belly * fold * 1.12, y, z * belly * fold * 0.78];
  });

  cachedOrganicGeos = {
    apple,
    mango,
    durian,
    pear,
    citrus,
    eggplant,
    zucchini,
    cabbage,
    pouch,
    bottle,
    meatTray,
    meatMound,
    plasticBag
  };
  return cachedOrganicGeos;
}

/* ============================================================================
   2. DETERMINISTIC PRNG + INSTANCED ORGANIC SCATTER HELPER
   ============================================================================ */

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface ScatterItem {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
  color: string;
}

const _scatterDummy = new THREE.Object3D();
const _scatterColor = new THREE.Color();

function OrganicInstancedScatter({
  geometry,
  items,
  roughness = 0.44,
  metalness = 0.04,
  castShadow = false
}: {
  geometry: THREE.BufferGeometry;
  items: ScatterItem[];
  roughness?: number;
  metalness?: number;
  castShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh | null>(null);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    items.forEach((it, idx) => {
      _scatterDummy.position.set(it.pos[0], it.pos[1], it.pos[2]);
      _scatterDummy.rotation.set(it.rot[0], it.rot[1], it.rot[2]);
      _scatterDummy.scale.set(it.scale[0], it.scale[1], it.scale[2]);
      _scatterDummy.updateMatrix();
      mesh.setMatrixAt(idx, _scatterDummy.matrix);
      _scatterColor.set(it.color);
      mesh.setColorAt(idx, _scatterColor);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [items]);

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, undefined, items.length]}
      castShadow={castShadow}
      receiveShadow
      frustumCulled={false}
    >
      <meshStandardMaterial roughness={roughness} metalness={metalness} />
    </instancedMesh>
  );
}

/* ============================================================================
   3. REUSABLE 3D WINMART PRODUCT & CRINKLED WHITE GROCERY BAG PROPS
   (Used inside player's rolling basket, in player's hand while unloading,
   sliding across barcode scanner, and carried out in the white plastic bag!)
   ============================================================================ */

export function WinMartProductMesh3D({
  product,
  scale = 1
}: {
  product: WinMartProduct;
  scale?: number;
}) {
  const geos = useMemo(() => getOrganicWinMartGeos(), []);

  if (product.shape === 'bottle') {
    return (
      <group scale={[scale, scale, scale]}>
        <mesh geometry={geos.bottle} castShadow>
          <meshStandardMaterial color={product.color} roughness={0.22} metalness={0.05} />
        </mesh>
        {/* Wraparound label band */}
        <mesh position={[0, 0.115, 0]}>
          <cylinderGeometry args={[0.043, 0.043, 0.068, 12]} />
          <meshStandardMaterial color={product.accentColor} roughness={0.42} />
        </mesh>
      </group>
    );
  }

  if (product.shape === 'pouch') {
    return (
      <group scale={[scale, scale, scale]}>
        <mesh geometry={geos.pouch} position={[0, 0.11, 0]} castShadow>
          <meshStandardMaterial color={product.color} roughness={0.34} metalness={0.08} />
        </mesh>
        <mesh position={[0, 0.135, 0.034]}>
          <boxGeometry args={[0.11, 0.055, 0.006]} />
          <meshStandardMaterial color={product.accentColor} roughness={0.38} />
        </mesh>
      </group>
    );
  }

  if (product.shape === 'tray') {
    return (
      <group scale={[scale, scale, scale]}>
        <mesh geometry={geos.meatTray} position={[0, 0.014, 0]} castShadow>
          <meshStandardMaterial color="#f8fafc" roughness={0.55} />
        </mesh>
        <mesh geometry={geos.meatMound} position={[0, 0.022, 0]} castShadow>
          <meshStandardMaterial color={product.color} roughness={0.28} />
        </mesh>
        {/* Yellow / red WinMart barcode sticker */}
        <mesh position={[0.045, 0.045, 0.032]} rotation={[-Math.PI / 2, 0, 0.14]}>
          <planeGeometry args={[0.056, 0.038]} />
          <meshStandardMaterial color={product.accentColor} roughness={0.35} />
        </mesh>
      </group>
    );
  }

  if (product.shape === 'veggie') {
    const isLong = product.id.includes('eggplant') || product.id.includes('zucchini') || product.id.includes('beans');
    return (
      <group scale={[scale, scale, scale]}>
        <mesh
          geometry={isLong ? (product.id.includes('eggplant') ? geos.eggplant : geos.zucchini) : geos.cabbage}
          position={[0, isLong ? 0.04 : 0.085, 0]}
          rotation={isLong ? [0, 0.3, Math.PI / 2] : [0.2, 0.4, 0.1]}
          castShadow
        >
          <meshStandardMaterial color={product.color} roughness={isLong ? 0.28 : 0.56} />
        </mesh>
      </group>
    );
  }

  if (product.shape === 'fruit') {
    const isDurian = product.id.includes('durian');
    const isMango = product.id.includes('mango');
    const isPear = product.id.includes('pear') || product.id.includes('roseapple');
    const geo = isDurian ? geos.durian : isMango ? geos.mango : isPear ? geos.pear : geos.apple;
    return (
      <group scale={[scale, scale, scale]}>
        <mesh geometry={geo} position={[0, isDurian ? 0.10 : 0.055, 0]} castShadow>
          <meshStandardMaterial color={product.color} roughness={isDurian ? 0.72 : 0.34} />
        </mesh>
        <mesh position={[0, isDurian ? 0.21 : 0.105, 0]} rotation={[0.2, 0, 0.15]}>
          <cylinderGeometry args={[0.004, 0.006, 0.028, 6]} />
          <meshStandardMaterial color="#4b3621" roughness={0.8} />
        </mesh>
      </group>
    );
  }

  // Box / carton
  return (
    <group scale={[scale, scale, scale]}>
      <mesh position={[0, 0.085, 0]} castShadow>
        <boxGeometry args={[0.16, 0.17, 0.095]} />
        <meshStandardMaterial color={product.color} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.10, 0.049]}>
        <planeGeometry args={[0.12, 0.075]} />
        <meshStandardMaterial color={product.accentColor} roughness={0.42} />
      </mesh>
    </group>
  );
}

/**
 * Crinkled translucent-white WinMart plastic shopping bag ("túi nilon đựng đồ màu trắng")
 * with dual top loop handles, WinMart red stripe, and colorful grocery tops peeking out.
 */
export function WinMartWhiteGroceryBag3D({
  fillCount = 2,
  scale = 1
}: {
  fillCount?: number;
  scale?: number;
}) {
  const geos = useMemo(() => getOrganicWinMartGeos(), []);
  const swell = THREE.MathUtils.clamp(0.76 + fillCount * 0.07, 0.78, 1.18);

  return (
    <group scale={[scale, scale, scale]}>
      {/* Crinkled white polyethylene bag body */}
      <mesh geometry={geos.plasticBag} position={[0, 0.145, 0]} scale={[swell, 1, swell]} castShadow>
        <meshStandardMaterial
          color="#f8fafc"
          roughness={0.34}
          metalness={0.04}
        />
      </mesh>
      {/* Subtle WinMart red branding imprint on front & back of white bag */}
      <mesh position={[0, 0.155, 0.118 * swell]}>
        <planeGeometry args={[0.14, 0.044]} />
        <meshStandardMaterial color="#e31828" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.155, -0.118 * swell]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.14, 0.044]} />
        <meshStandardMaterial color="#e31828" roughness={0.42} />
      </mesh>
      {/* Twin looped white plastic carrying handles */}
      {([-0.068, 0.068] as const).map((hx, idx) => (
        <mesh key={idx} position={[hx * swell, 0.305, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.056, 0.011, 8, 16, Math.PI]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.38} />
        </mesh>
      ))}
      {/* Colorful groceries peeking out the open mouth of the white plastic bag */}
      {fillCount > 0 && (
        <group position={[0, 0.255, 0]}>
          <mesh position={[-0.045, 0.025, 0.015]} rotation={[0.15, 0.2, 0.18]}>
            <boxGeometry args={[0.075, 0.085, 0.052]} />
            <meshStandardMaterial color="#dc2626" roughness={0.42} />
          </mesh>
          <mesh geometry={geos.cabbage} position={[0.042, 0.015, -0.012]} scale={[0.56, 0.56, 0.56]}>
            <meshStandardMaterial color="#5ea832" roughness={0.55} />
          </mesh>
          {fillCount >= 2 && (
            <mesh position={[0.0, 0.04, 0.025]} rotation={[-0.1, 0, -0.12]}>
              <cylinderGeometry args={[0.022, 0.024, 0.10, 10]} />
              <meshStandardMaterial color="#eab308" roughness={0.28} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
}

/* ============================================================================
   4. BLENDER-DETAILED WINMART STALLS, COOLERS & GONDOLAS (WITH LOD + 13 PHOTOS)
   ============================================================================ */

/**
 * Fresh Fruit Market Stall — woven round rattan baskets on green turf mat +
 * tilted slatted wooden crates + organic apples/mangoes/durians/pears/rose apples +
 * black chalkboard price signs + trailing ivy vines (Photos: fruitBaskets & tropicalFruits).
 */
export function WinMartWovenFruitMarketStall({
  position,
  localAnchor,
  variant = 'imported_apples'
}: {
  position: [number, number, number];
  localAnchor: [number, number];
  variant?: 'imported_apples' | 'tropical_mix';
}) {
  const [wx, wz] = useMemo(() => winmartLocalToWorld(localAnchor[0], localAnchor[1]), [localAnchor]);
  const lodTier = useZoneLodTier(wx, wz, 15, 32);
  const geos = useMemo(() => getOrganicWinMartGeos(), []);
  const photoTex = useMemo(
    () =>
      getSharedPhotoTexture(
        variant === 'imported_apples' ? WINMART_PHOTOS.fruitBaskets : WINMART_PHOTOS.tropicalFruits
      ),
    [variant]
  );

  const { apples, mangoes, durians, pears, vines } = useMemo(() => {
    const rng = seededRand(variant === 'imported_apples' ? 1041 : 2089);
    const a: ScatterItem[] = [];
    const m: ScatterItem[] = [];
    const d: ScatterItem[] = [];
    const p: ScatterItem[] = [];
    const v: ScatterItem[] = [];

    // 4 round woven baskets along Z (front edge x = +0.52)
    const basketZs = [-1.26, -0.42, 0.42, 1.26];
    const basketPalettes =
      variant === 'imported_apples'
        ? [
            ['#c9232c', '#df3b31', '#f1b93a'],
            ['#9e1828', '#c62432', '#b91c1c'],
            ['#e23e28', '#f5b82e', '#d94826'],
            ['#d92626', '#f27f1b', '#e5a928']
          ]
        : [
            ['#e8b824', '#8eb82c', '#f5c633'],
            ['#b82538', '#cf384b', '#9e1c2b'],
            ['#f27f1b', '#f59e0b', '#ea580c'],
            ['#d8cf8e', '#e5dfa0', '#c8be7a']
          ];

    basketZs.forEach((bz, bi) => {
      const pal = basketPalettes[bi];
      for (let i = 0; i < 14; i++) {
        const rad = Math.sqrt(rng()) * 0.24;
        const ang = rng() * Math.PI * 2;
        const layerY = 0.56 + (1 - rad / 0.26) * 0.08 + (rng() - 0.5) * 0.03;
        const sc = 0.88 + rng() * 0.34;
        const item: ScatterItem = {
          pos: [0.54 + Math.cos(ang) * rad, layerY, bz + Math.sin(ang) * rad],
          rot: [rng() * 3.1, rng() * 6.2, rng() * 3.1],
          scale: [sc, sc * (0.9 + rng() * 0.22), sc],
          color: pal[Math.floor(rng() * pal.length)]
        };
        if (variant === 'tropical_mix' && bi === 0) m.push(item);
        else if (variant === 'tropical_mix' && bi === 3) p.push(item);
        else a.push(item);
      }
      // Trailing ivy foliage draping over the basket rim
      for (let l = 0; l < 6; l++) {
        const ang = (l / 6) * Math.PI - Math.PI * 0.5;
        v.push({
          pos: [0.54 + Math.cos(ang) * 0.31, 0.42 - rng() * 0.24, bz + Math.sin(ang) * 0.29],
          rot: [rng() * 0.6, rng() * 3.14, rng() * 0.6],
          scale: [0.65 + rng() * 0.45, 0.55 + rng() * 0.35, 0.65 + rng() * 0.45],
          color: rng() > 0.45 ? '#4c9a2a' : '#76ba1b'
        });
      }
    });

    // 2 rows of sloped crates behind the baskets (x = -0.35, tilted toward +X)
    const crateZs = [-1.18, -0.38, 0.42, 1.22];
    crateZs.forEach((cz, ci) => {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const lx = -0.58 + r * 0.24 + (rng() - 0.5) * 0.04;
          const lz = cz - 0.26 + c * 0.17 + (rng() - 0.5) * 0.03;
          const ly = 0.88 - r * 0.07 + rng() * 0.03;
          const sc = 0.92 + rng() * 0.30;
          if (variant === 'tropical_mix' && ci === 3) {
            if (r < 2 && c < 2) {
              d.push({
                pos: [lx + 0.05, ly + 0.06, lz + 0.08],
                rot: [rng() * 1.2, rng() * 6.2, rng() * 1.2],
                scale: [0.95 + rng() * 0.28, 0.95 + rng() * 0.25, 0.95 + rng() * 0.28],
                color: rng() > 0.5 ? '#7a8c32' : '#949e3a'
              });
            }
          } else if (ci === 1) {
            m.push({
              pos: [lx, ly, lz],
              rot: [rng() * 1.5, rng() * 6.2, rng() * 1.5],
              scale: [sc, sc, sc],
              color: rng() > 0.4 ? '#ebb42c' : '#8db830'
            });
          } else if (ci === 2) {
            p.push({
              pos: [lx, ly, lz],
              rot: [rng() * 1.5, rng() * 6.2, rng() * 1.5],
              scale: [sc, sc, sc],
              color: rng() > 0.45 ? '#e4de9c' : '#c92335'
            });
          } else {
            a.push({
              pos: [lx, ly, lz],
              rot: [rng() * 2.5, rng() * 6.2, rng() * 2.5],
              scale: [sc, sc, sc],
              color: rng() > 0.5 ? '#c62432' : '#eb9f26'
            });
          }
        }
      }
    });

    return { apples: a, mangoes: m, durians: d, pears: p, vines: v };
  }, [variant]);

  return (
    <group position={position} name={`winmart-detailed-fruit-stall-${variant}`}>
      {/* Lush green turf floor runner under woven baskets */}
      <mesh position={[0.14, 0.012, 0]} receiveShadow>
        <boxGeometry args={[1.92, 0.022, 3.55]} />
        <meshStandardMaterial color="#4e8c26" roughness={0.88} />
      </mesh>

      {/* Main slatted dark produce plinth */}
      <mesh position={[-0.30, 0.40, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.98, 0.80, 3.38]} />
        <meshStandardMaterial color="#2a2d33" roughness={0.62} />
      </mesh>
      {/* WinMart branded red-white front side graphic using real reference photo */}
      <mesh position={[-0.30, 0.40, 1.70]}>
        <planeGeometry args={[0.92, 0.72]} />
        <meshStandardMaterial map={photoTex} roughness={0.42} />
      </mesh>
      <mesh position={[-0.30, 0.40, -1.70]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.92, 0.72]} />
        <meshStandardMaterial map={photoTex} roughness={0.42} />
      </mesh>

      {/* 4 Tilted Slatted Wooden/Black Crates on upper deck */}
      {([-1.18, -0.38, 0.42, 1.22] as const).map((cz, ci) => (
        <group key={ci} position={[-0.30, 0.80, cz]} rotation={[0, 0, -0.24]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.82, 0.14, 0.72]} />
            <meshStandardMaterial color={ci % 2 === 0 ? '#a87d45' : '#25282e'} roughness={0.74} />
          </mesh>
        </group>
      ))}

      {/* 4 Round Woven Dark-Rattan Fruit Baskets in front */}
      {([-1.26, -0.42, 0.42, 1.26] as const).map((bz, bi) => (
        <group key={bi} position={[0.54, 0.28, bz]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.31, 0.24, 0.54, 16]} />
            <meshStandardMaterial color="#4e3d2d" roughness={0.85} />
          </mesh>
          {/* Woven horizontal reed rings */}
          {([-0.18, -0.05, 0.08, 0.22] as const).map((ry, ri) => (
            <mesh key={ri} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.25 + (ry + 0.25) * 0.14, 0.012, 6, 18]} />
              <meshStandardMaterial color="#6e563f" roughness={0.82} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Organic Instanced Produce (Always visible mid+, extra detail near) */}
      <OrganicInstancedScatter geometry={geos.apple} items={apples} roughness={0.32} />
      <OrganicInstancedScatter geometry={geos.mango} items={mangoes} roughness={0.36} />
      <OrganicInstancedScatter geometry={geos.pear} items={pears} roughness={0.38} />
      <OrganicInstancedScatter geometry={geos.durian} items={durians} roughness={0.74} />

      {/* Near-distance LOD micro-details: ivy leaves + black chalkboard price signs */}
      <group visible={lodTier >= 1}>
        <OrganicInstancedScatter geometry={geos.cabbage} items={vines} roughness={0.78} />
        {/* Overhead chalkboard price boards matching fruitBaskets reference photo */}
        {([-0.75, 0.75] as const).map((sz, si) => (
          <group key={si} position={[-0.25, 1.48, sz]}>
            <mesh position={[0, -0.34, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 0.68, 8]} />
              <meshStandardMaterial color="#b4bcc6" roughness={0.3} metalness={0.75} />
            </mesh>
            <mesh castShadow>
              <boxGeometry args={[0.04, 0.36, 0.68]} />
              <meshStandardMaterial color="#1f242c" roughness={0.78} />
            </mesh>
            {/* White chalk border */}
            <mesh position={[0.023, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <planeGeometry args={[0.62, 0.30]} />
              <meshBasicMaterial color="#20262f" />
            </mesh>
            <Text
              position={[0.026, 0.06, 0]}
              rotation={[0, Math.PI / 2, 0]}
              fontSize={0.056}
              fontWeight={700}
              color="#f8fafc"
              anchorX="center"
              anchorY="middle"
            >
              {si === 0
                ? variant === 'imported_apples'
                  ? 'TÁO ENVY NZ'
                  : 'XOÀI CÁT CHU'
                : variant === 'imported_apples'
                  ? 'CAM VÀNG ÚC'
                  : 'SẦU RIÊNG RI6'}
            </Text>
            <Text
              position={[0.026, -0.06, 0]}
              rotation={[0, Math.PI / 2, 0]}
              fontSize={0.072}
              fontWeight={700}
              color="#fde047"
              anchorX="center"
              anchorY="middle"
            >
              {si === 0
                ? variant === 'imported_apples'
                  ? '119.000đ'
                  : '46.900đ'
                : variant === 'imported_apples'
                  ? '74.900đ'
                  : '185.000đ'}
            </Text>
          </group>
        ))}
      </group>
    </group>
  );
}

/**
 * Vegetable Market Island Stall — black stepped display table packed with
 * curved glossy eggplants, ribbed green/yellow zucchinis, crinkled green & purple
 * cabbages, and green hanging WinEco price rails (Photo: veggieIslands).
 */
export function WinMartVeggieIslandStall({
  position,
  localAnchor
}: {
  position: [number, number, number];
  localAnchor: [number, number];
}) {
  const [wx, wz] = useMemo(() => winmartLocalToWorld(localAnchor[0], localAnchor[1]), [localAnchor]);
  const lodTier = useZoneLodTier(wx, wz, 15, 32);
  const geos = useMemo(() => getOrganicWinMartGeos(), []);
  const veggiePhotoTex = useMemo(() => getSharedPhotoTexture(WINMART_PHOTOS.veggieIslands), []);

  const { eggplants, zucchinis, cabbages } = useMemo(() => {
    const rng = seededRand(3317);
    const e: ScatterItem[] = [];
    const z: ScatterItem[] = [];
    const c: ScatterItem[] = [];

    // Front compartment: glossy purple eggplants
    for (let i = 0; i < 24; i++) {
      const lx = (rng() - 0.5) * 1.45;
      const lz = -1.45 + rng() * 0.95;
      const sc = 0.85 + rng() * 0.34;
      e.push({
        pos: [lx, 0.82 + rng() * 0.06, lz],
        rot: [Math.PI * 0.42 + (rng() - 0.5) * 0.4, rng() * 6.2, (rng() - 0.5) * 0.4],
        scale: [sc, sc * (0.9 + rng() * 0.25), sc],
        color: rng() > 0.35 ? '#461a4f' : '#5b2266'
      });
    }

    // Middle compartment: yellow & green ribbed zucchinis + cucumbers
    for (let i = 0; i < 28; i++) {
      const lx = (rng() - 0.5) * 1.48;
      const lz = -0.35 + rng() * 0.85;
      const sc = 0.84 + rng() * 0.32;
      z.push({
        pos: [lx, 0.82 + rng() * 0.06, lz],
        rot: [Math.PI * 0.46 + (rng() - 0.5) * 0.35, rng() * 6.2, (rng() - 0.5) * 0.35],
        scale: [sc, sc * (0.85 + rng() * 0.3), sc],
        color: i % 3 === 0 ? '#eab308' : i % 3 === 1 ? '#367c2b' : '#4f9a33'
      });
    }

    // Back compartment: crinkled green & purple cabbages + lettuce heads
    for (let i = 0; i < 22; i++) {
      const lx = (rng() - 0.5) * 1.46;
      const lz = 0.65 + rng() * 0.88;
      const sc = 0.82 + rng() * 0.36;
      c.push({
        pos: [lx, 0.86 + rng() * 0.05, lz],
        rot: [rng() * 2.4, rng() * 6.2, rng() * 2.4],
        scale: [sc, sc * 0.9, sc],
        color: i % 3 === 0 ? '#6e2362' : i % 3 === 1 ? '#5da632' : '#7ec242'
      });
    }

    return { eggplants: e, zucchinis: z, cabbages: c };
  }, []);

  return (
    <group position={position} name="winmart-detailed-veggie-island">
      {/* Sleek black produce table base */}
      <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.68, 0.76, 3.36]} />
        <meshStandardMaterial color="#1f2329" roughness={0.56} />
      </mesh>
      {/* Green WinEco lower accent stripe */}
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[1.71, 0.14, 3.39]} />
        <meshStandardMaterial color="#3b8726" roughness={0.48} />
      </mesh>
      {/* Real WinMart veggie island reference signage on both ends */}
      <mesh position={[0, 0.46, 1.69]}>
        <planeGeometry args={[1.52, 0.52]} />
        <meshStandardMaterial map={veggiePhotoTex} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.46, -1.69]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1.52, 0.52]} />
        <meshStandardMaterial map={veggiePhotoTex} roughness={0.42} />
      </mesh>

      {/* Compartmentalized bin dividers */}
      {([-0.46, 0.54] as const).map((dz, di) => (
        <mesh key={di} position={[0, 0.84, dz]}>
          <boxGeometry args={[1.64, 0.14, 0.04]} />
          <meshStandardMaterial color="#2f353f" roughness={0.5} />
        </mesh>
      ))}

      {/* Organic Instanced Veggies */}
      <OrganicInstancedScatter geometry={geos.eggplant} items={eggplants} roughness={0.26} />
      <OrganicInstancedScatter geometry={geos.zucchini} items={zucchinis} roughness={0.34} />
      <OrganicInstancedScatter geometry={geos.cabbage} items={cabbages} roughness={0.62} />

      {/* Overhead WinEco green price sign rail (LOD >= 1) */}
      <group visible={lodTier >= 1} position={[0, 1.54, 0]}>
        {([-1.25, 1.25] as const).map((pz, pi) => (
          <mesh key={pi} position={[0, -0.38, pz]}>
            <cylinderGeometry args={[0.015, 0.015, 0.76, 8]} />
            <meshStandardMaterial color="#b8c0ca" roughness={0.3} metalness={0.8} />
          </mesh>
        ))}
        <mesh castShadow>
          <boxGeometry args={[0.06, 0.28, 2.72]} />
          <meshStandardMaterial color="#2e7d22" roughness={0.38} />
        </mesh>
        <Text
          position={[0.036, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
          fontSize={0.11}
          fontWeight={700}
          color="#ffffff"
          anchorX="center"
          anchorY="middle"
        >
          RAU CỦ SẠCH WinEco · TƯƠI MỖI NGÀY
        </Text>
        <Text
          position={[-0.036, 0, 0]}
          rotation={[0, -Math.PI / 2, 0]}
          fontSize={0.11}
          fontWeight={700}
          color="#ffffff"
          anchorX="center"
          anchorY="middle"
        >
          RAU CỦ SẠCH WinEco · TƯƠI MỖI NGÀY
        </Text>
      </group>
    </group>
  );
}

/**
 * Wall-Flush Multi-Deck Open Chilled Produce / Deli Case (Photos: openFruitChiller,
 * leafyVeggieChiller, deliChiller) with real photo depth + 3D front organic produce/pouches
 * and red "-20%" / "Mua 1 Tặng 1" shelf tags.
 */
export function WinMartWallChilledShowcase({
  position,
  rotationY = 0,
  length = 4.3,
  variant = 'leafy',
  localAnchor
}: {
  position: [number, number, number];
  rotationY?: number;
  length?: number;
  variant?: 'leafy' | 'fruit' | 'deli';
  localAnchor: [number, number];
}) {
  const [wx, wz] = useMemo(() => winmartLocalToWorld(localAnchor[0], localAnchor[1]), [localAnchor]);
  const lodTier = useZoneLodTier(wx, wz, 15, 32);
  const geos = useMemo(() => getOrganicWinMartGeos(), []);

  const photoTex = useMemo(() => {
    const url =
      variant === 'fruit'
        ? WINMART_PHOTOS.openFruitChiller
        : variant === 'deli'
          ? WINMART_PHOTOS.deliChiller
          : WINMART_PHOTOS.leafyVeggieChiller;
    return getSharedPhotoTexture(url);
  }, [variant]);

  const frontItems = useMemo(() => {
    const rng = seededRand(variant === 'fruit' ? 501 : variant === 'deli' ? 709 : 911);
    const list: ScatterItem[] = [];
    const tiers = [0.68, 1.08, 1.48];
    const cols = Math.max(6, Math.floor(length * 2.6));
    tiers.forEach((ty, ti) => {
      for (let c = 0; c < cols; c++) {
        const lx = -length * 0.44 + (c / Math.max(1, cols - 1)) * (length * 0.88);
        const sc = 0.82 + rng() * 0.28;
        if (variant === 'deli') {
          const colors = ['#dc2626', '#f59e0b', '#2563eb', '#16a34a', '#ea580c', '#7c3aed'];
          list.push({
            pos: [lx, ty + 0.08, 0.24 + (rng() - 0.5) * 0.04],
            rot: [-0.22, (rng() - 0.5) * 0.25, (rng() - 0.5) * 0.1],
            scale: [sc * 0.92, sc * 0.95, sc * 0.9],
            color: colors[(c + ti * 2) % colors.length]
          });
        } else if (variant === 'fruit') {
          const colors = ['#f27f1b', '#d92626', '#e6b822', '#70a832', '#cf3548'];
          list.push({
            pos: [lx, ty + 0.04, 0.22 + (rng() - 0.5) * 0.05],
            rot: [rng() * 2.8, rng() * 6.2, rng() * 2.8],
            scale: [sc * 1.15, sc * 1.1, sc * 1.15],
            color: colors[(Math.floor(c / 3) + ti) % colors.length]
          });
        } else {
          const colors = ['#5ca832', '#3d8b28', '#6b235e', '#7bc442', '#2f7a36'];
          list.push({
            pos: [lx, ty + 0.05, 0.22 + (rng() - 0.5) * 0.05],
            rot: [rng() * 1.8, rng() * 6.2, rng() * 1.8],
            scale: [sc * 0.85, sc * 0.8, sc * 0.85],
            color: colors[(Math.floor(c / 2) + ti) % colors.length]
          });
        }
      }
    });
    return list;
  }, [length, variant]);

  const headerColor = variant === 'deli' ? '#e31828' : '#2f7d24';
  const headerText =
    variant === 'deli'
      ? 'XÚC XÍCH · ĐỒ NGUỘI · MUA 1 TẶNG 1'
      : variant === 'fruit'
        ? 'TRÁI CÂY TƯƠI ƯỚP LẠNH · GIẢM 20%'
        : 'RAU XANH THỦY CANH · TỦ MÁT WinEco';

  return (
    <group position={position} rotation={[0, rotationY, 0]} name={`winmart-wall-chiller-${variant}`}>
      {/* Refrigerated cabinet housing */}
      <mesh position={[0, 1.18, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[length, 2.36, 0.62]} />
        <meshStandardMaterial color="#f1f4f8" roughness={0.34} metalness={0.18} />
      </mesh>
      {/* Metallic-grey side trim cheeks */}
      {([-length / 2 + 0.03, length / 2 - 0.03] as const).map((sx, si) => (
        <mesh key={si} position={[sx, 1.18, 0.14]}>
          <boxGeometry args={[0.06, 2.32, 0.42]} />
          <meshStandardMaterial color="#b8c0ca" roughness={0.28} metalness={0.74} />
        </mesh>
      ))}
      {/* Real WinMart Chiller High-Res Photo Backdrop inside recessed display cavity */}
      <mesh position={[0, 1.26, 0.26]}>
        <planeGeometry args={[length - 0.16, 1.56]} />
        <meshStandardMaterial map={photoTex} roughness={0.36} />
      </mesh>
      {/* Top canopy header fascia + interior LED strip */}
      <mesh position={[0, 2.22, 0.14]} castShadow>
        <boxGeometry args={[length + 0.02, 0.28, 0.44]} />
        <meshStandardMaterial color={headerColor} roughness={0.32} />
      </mesh>
      <Text
        position={[0, 2.22, 0.37]}
        fontSize={0.115}
        fontWeight={700}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        {headerText}
      </Text>
      <mesh position={[0, 2.06, 0.28]}>
        <boxGeometry args={[length - 0.14, 0.03, 0.06]} />
        <meshBasicMaterial color="#fff9eb" />
      </mesh>

      {/* Tilted front shelves + yellow price rails */}
      {[0.62, 1.02, 1.42].map((sy, si) => (
        <group key={si} position={[0, sy, 0.26]}>
          <mesh rotation={[0.16, 0, 0]}>
            <boxGeometry args={[length - 0.14, 0.03, 0.26]} />
            <meshStandardMaterial color="#252930" roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.02, 0.135]}>
            <boxGeometry args={[length - 0.16, 0.038, 0.015]} />
            <meshStandardMaterial color={variant === 'deli' ? '#fde047' : '#e31828'} roughness={0.38} />
          </mesh>
        </group>
      ))}

      {/* 3D Organic Produce / Flexible Pouches protruding forward (LOD >= 1) */}
      <group visible={lodTier >= 1}>
        <OrganicInstancedScatter
          geometry={variant === 'deli' ? geos.pouch : variant === 'fruit' ? geos.citrus : geos.cabbage}
          items={frontItems}
          roughness={variant === 'deli' ? 0.34 : 0.48}
        />
      </group>
    </group>
  );
}

/**
 * Curved-Glass MEATDeli & Thủy Hải Sản Service Counter (Photos: meatDeliCounter & meatTrays)
 * with hanging vertical culinary posters, tilted foam meat/CP trays, and red lower signage!
 */
export function WinMartCurvedMeatDeliCounter({
  position,
  rotationY = 0,
  length = 7.4,
  env,
  localAnchor
}: {
  position: [number, number, number];
  rotationY?: number;
  length?: number;
  env: THREE.Texture;
  localAnchor: [number, number];
}) {
  const [wx, wz] = useMemo(() => winmartLocalToWorld(localAnchor[0], localAnchor[1]), [localAnchor]);
  const lodTier = useZoneLodTier(wx, wz, 16, 34);
  const geos = useMemo(() => getOrganicWinMartGeos(), []);

  const meatTraysTex = useMemo(() => getSharedPhotoTexture(WINMART_PHOTOS.meatTrays), []);
  const meatCounterTex = useMemo(() => getSharedPhotoTexture(WINMART_PHOTOS.meatDeliCounter), []);

  const { trays, mounds, labels } = useMemo(() => {
    const rng = seededRand(4409);
    const t: ScatterItem[] = [];
    const m: ScatterItem[] = [];
    const lb: ScatterItem[] = [];
    const cols = Math.max(8, Math.floor(length * 2.8));
    const meatColors = ['#e07a7a', '#f2b89f', '#c94c4c', '#f4845f', '#e5988b', '#a83232'];

    for (let row = 0; row < 2; row++) {
      for (let c = 0; c < cols; c++) {
        const lx = -length * 0.45 + (c / (cols - 1)) * (length * 0.90);
        const ly = 0.84 + row * 0.14;
        const lz = 0.24 - row * 0.28;
        const rotY = (rng() - 0.5) * 0.16;
        const sc = 0.88 + rng() * 0.22;
        t.push({
          pos: [lx, ly, lz],
          rot: [0.22, rotY, 0],
          scale: [sc, sc, sc],
          color: '#f8fafc'
        });
        m.push({
          pos: [lx, ly + 0.015, lz],
          rot: [0.22, rotY, 0],
          scale: [sc * 0.96, sc * 0.96, sc * 0.96],
          color: meatColors[(c + row * 3) % meatColors.length]
        });
        lb.push({
          pos: [lx + 0.03, ly + 0.042, lz + 0.025],
          rot: [0.22, rotY, 0],
          scale: [0.42, 0.08, 0.28],
          color: c % 2 === 0 ? '#facc15' : '#e31828'
        });
      }
    }
    return { trays: t, mounds: m, labels: lb };
  }, [length]);

  const hangingPosters = [
    { x: -length * 0.36, title: 'Thịt kho đậm đà', sub: 'MEATDeli Tươi Ngon' },
    { x: -length * 0.12, title: 'Làm sạch cá', sub: 'Miễn phí tại quầy' },
    { x: length * 0.12, title: 'Đá lạnh miễn phí', sub: 'Giữ trọn tươi ngon' },
    { x: length * 0.36, title: 'Ức gà CP VietGAP', sub: 'Chuẩn sạch mỗi ngày' }
  ];

  return (
    <group position={position} rotation={[0, rotationY, 0]} name="winmart-curved-meatdeli-counter">
      {/* Refrigerated stainless & charcoal lower body */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.84, 1.06]} />
        <meshStandardMaterial color="#d8dee6" roughness={0.34} metalness={0.48} envMap={env} />
      </mesh>
      {/* Signature MEATDeli red angled lower fascia */}
      <mesh position={[0, 0.24, 0.54]}>
        <boxGeometry args={[length - 0.08, 0.28, 0.04]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.35} />
      </mesh>
      <Text
        position={[0, 0.24, 0.57]}
        fontSize={0.13}
        fontWeight={700}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        MEATDeli · MỀM NGON, TRỌN DINH DƯỠNG · THỦY HẢI SẢN
      </Text>

      {/* Tilted chilled stainless display bed with authentic meatTrays photo underlayer */}
      <mesh position={[0, 0.85, 0.02]} rotation={[0.22, 0, 0]} receiveShadow>
        <boxGeometry args={[length - 0.12, 0.04, 0.92]} />
        <meshStandardMaterial map={meatTraysTex} roughness={0.38} />
      </mesh>

      {/* Curved tempered glass sneeze guard + metallic-grey structural ribs */}
      <mesh position={[0, 1.08, 0.42]} rotation={[-0.38, 0, 0]}>
        <boxGeometry args={[length - 0.1, 0.58, 0.022]} />
        <meshPhysicalMaterial
          color="#e2f1ff"
          transparent
          opacity={0.28}
          roughness={0.08}
          metalness={0.1}
          envMap={env}
        />
      </mesh>
      {([-length * 0.48, -length * 0.16, length * 0.16, length * 0.48] as const).map((rx, ri) => (
        <mesh key={ri} position={[rx, 1.08, 0.42]} rotation={[-0.38, 0, 0]}>
          <boxGeometry args={[0.045, 0.60, 0.042]} />
          <meshStandardMaterial color="#aeb6c2" roughness={0.26} metalness={0.82} />
        </mesh>
      ))}
      {/* Top glass service ledge */}
      <mesh position={[0, 1.33, 0.24]}>
        <boxGeometry args={[length, 0.032, 0.28]} />
        <meshStandardMaterial color="#c4ccd6" roughness={0.24} metalness={0.78} />
      </mesh>

      {/* 3D Organic Foam Trays, Meat Mounds & Yellow CP Stickers */}
      <OrganicInstancedScatter geometry={geos.meatTray} items={trays} roughness={0.52} />
      <OrganicInstancedScatter geometry={geos.meatMound} items={mounds} roughness={0.26} />
      <group visible={lodTier >= 1}>
        <OrganicInstancedScatter geometry={geos.meatTray} items={labels} roughness={0.35} />
      </group>

      {/* Overhead Hanging Culinary Posters matching meatDeliCounter reference photo */}
      <group visible={lodTier >= 1} position={[0, 2.45, -0.35]}>
        {hangingPosters.map((hp, hi) => (
          <group key={hi} position={[hp.x, 0, 0]}>
            <mesh position={[0, 0.62, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.72, 6]} />
              <meshStandardMaterial color="#a4acb8" roughness={0.35} metalness={0.8} />
            </mesh>
            <mesh castShadow>
              <boxGeometry args={[0.92, 1.15, 0.024]} />
              <meshStandardMaterial color="#1f232a" roughness={0.62} />
            </mesh>
            <mesh position={[0, 0.12, 0.015]}>
              <planeGeometry args={[0.82, 0.64]} />
              <meshStandardMaterial map={hi % 2 === 0 ? meatCounterTex : meatTraysTex} roughness={0.42} />
            </mesh>
            <Text
              position={[0, -0.30, 0.018]}
              fontSize={0.075}
              fontWeight={700}
              color="#fef08a"
              anchorX="center"
              anchorY="middle"
            >
              {hp.title}
            </Text>
            <Text
              position={[0, -0.43, 0.018]}
              fontSize={0.056}
              fontWeight={600}
              color="#f8fafc"
              anchorX="center"
              anchorY="middle"
            >
              {hp.sub}
            </Text>
          </group>
        ))}
      </group>
    </group>
  );
}

/**
 * 6-Door Metallic-Silver Upright Glass Beverage & Fruit Cooler (Photo: cooler6Door)
 * with bright yellow Greenfruit / Giải Khát header, metallic-grey mullions, and
 * 3D contoured bottles & fruit crates visible behind glass!
 */
export function WinMartSixDoorGlassCooler({
  position,
  rotationY = 0,
  length = 4.45,
  env,
  localAnchor
}: {
  position: [number, number, number];
  rotationY?: number;
  length?: number;
  env: THREE.Texture;
  localAnchor: [number, number];
}) {
  const [wx, wz] = useMemo(() => winmartLocalToWorld(localAnchor[0], localAnchor[1]), [localAnchor]);
  const lodTier = useZoneLodTier(wx, wz, 15, 32);
  const geos = useMemo(() => getOrganicWinMartGeos(), []);
  const coolerTex = useMemo(() => getSharedPhotoTexture(WINMART_PHOTOS.cooler6Door), []);

  const bottles = useMemo(() => {
    const rng = seededRand(6113);
    const arr: ScatterItem[] = [];
    const colors = ['#dc2626', '#2563eb', '#f97316', '#16a34a', '#38bdf8', '#eab308'];
    const shelfYs = [0.48, 0.86, 1.24, 1.62];
    shelfYs.forEach((sy, si) => {
      for (let c = 0; c < 14; c++) {
        const lx = -length * 0.44 + (c / 13) * (length * 0.88);
        const sc = 0.84 + rng() * 0.18;
        arr.push({
          pos: [lx, sy, 0.16],
          rot: [0, rng() * 6.2, 0],
          scale: [sc, sc, sc],
          color: colors[(Math.floor(c / 2) + si) % colors.length]
        });
      }
    });
    return arr;
  }, [length]);

  const doorCount = 6;
  const doorW = (length - 0.14) / doorCount;

  return (
    <group position={position} rotation={[0, rotationY, 0]} name="winmart-6door-glass-cooler">
      {/* Bright metallic-silver fridge cabinet */}
      <mesh position={[0, 1.18, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[length, 2.36, 0.64]} />
        <meshStandardMaterial color="#cfd6e0" roughness={0.26} metalness={0.72} envMap={env} />
      </mesh>
      {/* Yellow illuminated top header lightbox */}
      <mesh position={[0, 2.18, 0.14]} castShadow>
        <boxGeometry args={[length - 0.04, 0.34, 0.36]} />
        <meshStandardMaterial color="#fde047" roughness={0.32} />
      </mesh>
      <Text
        position={[0, 2.20, 0.33]}
        fontSize={0.135}
        fontWeight={700}
        color="#15803d"
        anchorX="center"
        anchorY="middle"
      >
        Greenfruit · NƯỚC GIẢI KHÁT &amp; TRÁI CÂY MÁT
      </Text>
      {/* Authentic 6-door cooler product photo interior */}
      <mesh position={[0, 1.12, 0.25]}>
        <planeGeometry args={[length - 0.18, 1.66]} />
        <meshStandardMaterial map={coolerTex} roughness={0.34} />
      </mesh>

      {/* 3D contoured bottles on front refrigerated racks (LOD >= 1) */}
      <group visible={lodTier >= 1}>
        <OrganicInstancedScatter geometry={geos.bottle} items={bottles} roughness={0.22} />
      </group>

      {/* 6 Metallic-grey framed glass doors with vertical handles */}
      {Array.from({ length: doorCount }).map((_, di) => {
        const dx = -length * 0.5 + 0.07 + doorW * (di + 0.5);
        return (
          <group key={di} position={[dx, 1.12, 0.28]}>
            {/* Glass pane */}
            <mesh>
              <planeGeometry args={[doorW - 0.04, 1.68]} />
              <meshPhysicalMaterial
                color="#e0f2fe"
                transparent
                opacity={0.24}
                roughness={0.08}
                metalness={0.12}
                envMap={env}
              />
            </mesh>
            {/* Metallic door frame borders */}
            <mesh position={[-doorW * 0.48, 0, 0.01]}>
              <boxGeometry args={[0.032, 1.72, 0.025]} />
              <meshStandardMaterial color="#b4bcc8" roughness={0.22} metalness={0.85} />
            </mesh>
            <mesh position={[doorW * 0.48, 0, 0.01]}>
              <boxGeometry args={[0.032, 1.72, 0.025]} />
              <meshStandardMaterial color="#b4bcc8" roughness={0.22} metalness={0.85} />
            </mesh>
            {/* Chrome vertical pull handle */}
            <mesh position={[di % 2 === 0 ? doorW * 0.34 : -doorW * 0.34, 0, 0.042]}>
              <cylinderGeometry args={[0.012, 0.012, 0.48, 8]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.16} metalness={0.92} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Red Stepped Festive Promotional Island ("MAMA HY · KHUYẾN MÃI", Photo: promoIsland)
 * replacing plain wire bins in the center promo zone!
 */
export function WinMartPromoFestiveIsland({
  position,
  localAnchor
}: {
  position: [number, number, number];
  localAnchor: [number, number];
}) {
  const [wx, wz] = useMemo(() => winmartLocalToWorld(localAnchor[0], localAnchor[1]), [localAnchor]);
  const lodTier = useZoneLodTier(wx, wz, 16, 34);
  const geos = useMemo(() => getOrganicWinMartGeos(), []);
  const promoTex = useMemo(() => getSharedPhotoTexture(WINMART_PHOTOS.promoIsland), []);

  const pouches = useMemo(() => {
    const rng = seededRand(7723);
    const list: ScatterItem[] = [];
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 8; i++) {
        const lx = -1.15 + i * 0.33;
        list.push({
          pos: [lx, 0.94, side * 0.56],
          rot: [side * -0.18, (rng() - 0.5) * 0.25, (rng() - 0.5) * 0.08],
          scale: [0.88 + rng() * 0.16, 0.85 + rng() * 0.16, 0.88],
          color: i % 2 === 0 ? '#dc2626' : '#f59e0b'
        });
      }
    }
    return list;
  }, []);

  return (
    <group position={position} name="winmart-promo-festive-island">
      {/* Lower red promotional base with authentic Mama Hy photo skirt */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.85, 0.84, 1.62]} />
        <meshStandardMaterial color="#c81622" roughness={0.34} />
      </mesh>
      <mesh position={[0, 0.42, 0.82]}>
        <planeGeometry args={[2.76, 0.78]} />
        <meshStandardMaterial map={promoTex} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.42, -0.82]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[2.76, 0.78]} />
        <meshStandardMaterial map={promoTex} roughness={0.38} />
      </mesh>

      {/* Stepped upper display tier */}
      <mesh position={[0, 1.02, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.15, 0.36, 0.82]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.36} />
      </mesh>

      {/* Stacked festive red & gold gift boxes on top tier */}
      {([-0.72, -0.24, 0.24, 0.72] as const).map((bx, bi) => (
        <mesh key={bi} position={[bx, 1.36, 0]} rotation={[0, (bi % 2 === 0 ? 1 : -1) * 0.06, 0]} castShadow>
          <boxGeometry args={[0.38, 0.34, 0.26]} />
          <meshStandardMaterial color={bi % 2 === 0 ? '#dc2626' : '#eab308'} roughness={0.32} />
        </mesh>
      ))}

      {/* Glowing round "MAMA HY · KHUYẾN MÃI" medallion crown */}
      <group position={[0, 1.92, 0]}>
        <mesh position={[0, -0.35, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.7, 8]} />
          <meshStandardMaterial color="#facc15" roughness={0.3} metalness={0.6} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.42, 0.42, 0.07, 24]} />
          <meshStandardMaterial color="#facc15" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.038]}>
          <circleGeometry args={[0.36, 24]} />
          <meshBasicMaterial color="#dc2626" />
        </mesh>
        <mesh position={[0, 0, -0.038]} rotation={[0, Math.PI, 0]}>
          <circleGeometry args={[0.36, 24]} />
          <meshBasicMaterial color="#dc2626" />
        </mesh>
        <Text position={[0, 0.05, 0.044]} fontSize={0.115} fontWeight={700} color="#fef08a" anchorX="center" anchorY="middle">
          MAMA HY
        </Text>
        <Text position={[0, -0.10, 0.044]} fontSize={0.072} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          GIÁ SIÊU RẺ
        </Text>
        <Text position={[0, 0.05, -0.044]} rotation={[0, Math.PI, 0]} fontSize={0.115} fontWeight={700} color="#fef08a" anchorX="center" anchorY="middle">
          MAMA HY
        </Text>
        <Text position={[0, -0.10, -0.044]} rotation={[0, Math.PI, 0]} fontSize={0.072} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          GIÁ SIÊU RẺ
        </Text>
      </group>

      {/* Crinkled festive foil pouches around the stepped perimeter (LOD >= 1) */}
      <group visible={lodTier >= 1}>
        <OrganicInstancedScatter geometry={geos.pouch} items={pouches} roughness={0.32} />
      </group>
    </group>
  );
}

/**
 * Blender-Detailed Double-Sided Dry Grocery / Household Gondola (Photos: detergentAisle,
 * promoDryWall, dryGroceriesWall) with pinched flexible pouches, contoured cooking oil &
 * sauce bottles, red promotional endcaps ("giá siêu rẻ!" / "KHUYẾN MẠI"), and LOD!
 */
export function WinMartDetailedDryGondola({
  position,
  title,
  subTitle,
  variant = 'detergent',
  localAnchor
}: {
  position: [number, number, number];
  title: string;
  subTitle: string;
  variant?: 'detergent' | 'dry_food' | 'sauces_drinks';
  localAnchor: [number, number];
}) {
  const [wx, wz] = useMemo(() => winmartLocalToWorld(localAnchor[0], localAnchor[1]), [localAnchor]);
  const lodTier = useZoneLodTier(wx, wz, 16, 34);
  const geos = useMemo(() => getOrganicWinMartGeos(), []);

  const photoTex = useMemo(() => {
    const url =
      variant === 'detergent'
        ? WINMART_PHOTOS.detergentAisle
        : variant === 'sauces_drinks'
          ? WINMART_PHOTOS.dryGroceriesWall
          : WINMART_PHOTOS.promoDryWall;
    return getSharedPhotoTexture(url);
  }, [variant]);

  const { pouches, bottles } = useMemo(() => {
    const rng = seededRand(
      variant === 'detergent' ? 8101 : variant === 'sauces_drinks' ? 8203 : 8307
    );
    const p: ScatterItem[] = [];
    const b: ScatterItem[] = [];
    const pouchPalette =
      variant === 'detergent'
        ? ['#ec4899', '#7c3aed', '#3b82f6', '#f43f5e', '#10b981', '#eab308']
        : ['#dc2626', '#f59e0b', '#16a34a', '#2563eb', '#b91c1c', '#ea580c'];
    const bottlePalette = ['#eab308', '#4a1d14', '#f97316', '#38bdf8', '#dc2626', '#16a34a'];

    const shelfYs = [0.46, 0.88, 1.30, 1.72];
    for (const side of [-1, 1] as const) {
      shelfYs.forEach((sy, si) => {
        for (let i = 0; i < 12; i++) {
          const lz = -1.78 + (i / 11) * 3.56;
          const sc = 0.86 + rng() * 0.24;
          const isBottleRow =
            (variant === 'sauces_drinks' && si < 3) || (variant === 'detergent' && si === 0);
          if (isBottleRow) {
            b.push({
              pos: [side * 0.36, sy + 0.02, lz],
              rot: [0, rng() * 6.2, (rng() - 0.5) * 0.05],
              scale: [sc, sc * (0.92 + rng() * 0.16), sc],
              color: bottlePalette[(Math.floor(i / 2) + si) % bottlePalette.length]
            });
          } else {
            p.push({
              pos: [side * 0.36, sy + 0.11, lz],
              rot: [0, side > 0 ? Math.PI / 2 : -Math.PI / 2, (rng() - 0.5) * 0.08],
              scale: [sc, sc * (0.9 + rng() * 0.2), sc],
              color: pouchPalette[(Math.floor(i / 2) + si) % pouchPalette.length]
            });
          }
        }
      });
    }
    return { pouches: p, bottles: b };
  }, [variant]);

  return (
    <group position={position} name={`winmart-detailed-gondola-${variant}`}>
      {/* Central spine with real WinMart aisle shelf photography on both faces */}
      <mesh position={[0, 1.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.14, 2.16, 4.18]} />
        <meshStandardMaterial color="#2b3038" roughness={0.55} />
      </mesh>
      <mesh position={[0.075, 1.12, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[4.02, 1.78]} />
        <meshStandardMaterial map={photoTex} roughness={0.44} />
      </mesh>
      <mesh position={[-0.075, 1.12, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[4.02, 1.78]} />
        <meshStandardMaterial map={photoTex} roughness={0.44} />
      </mesh>

      {/* Base plinth & 4 cantilevered shelves on both sides */}
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <boxGeometry args={[1.04, 0.24, 4.24]} />
        <meshStandardMaterial color="#23272e" roughness={0.58} />
      </mesh>
      {[0.44, 0.86, 1.28, 1.70].map((sy, si) => (
        <group key={si} position={[0, sy, 0]}>
          <mesh>
            <boxGeometry args={[0.98, 0.035, 4.08]} />
            <meshStandardMaterial color="#e5e9f0" roughness={0.42} />
          </mesh>
          {/* Red / yellow WinMart price channel strips */}
          <mesh position={[0.495, -0.01, 0]}>
            <boxGeometry args={[0.012, 0.036, 4.08]} />
            <meshStandardMaterial color={si % 2 === 0 ? '#e31828' : '#fde047'} roughness={0.38} />
          </mesh>
          <mesh position={[-0.495, -0.01, 0]}>
            <boxGeometry args={[0.012, 0.036, 4.08]} />
            <meshStandardMaterial color={si % 2 === 0 ? '#e31828' : '#fde047'} roughness={0.38} />
          </mesh>
        </group>
      ))}

      {/* Vibrant Red Promotional Endcap Headers ("giá siêu rẻ!" / "KHUYẾN MẠI") */}
      {([-2.12, 2.12] as const).map((ez, ei) => (
        <group key={ei} position={[0, 1.08, ez]} rotation={[0, ei === 0 ? Math.PI : 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.06, 2.16, 0.12]} />
            <meshStandardMaterial color="#e31828" roughness={0.32} />
          </mesh>
          <mesh position={[0, -0.16, 0.066]}>
            <planeGeometry args={[0.92, 1.38]} />
            <meshStandardMaterial map={photoTex} roughness={0.4} />
          </mesh>
          <Text position={[0, 0.86, 0.07]} fontSize={0.10} fontWeight={700} color="#fde047" anchorX="center" anchorY="middle">
            KHUYẾN MẠI
          </Text>
          <Text position={[0, 0.70, 0.07]} fontSize={0.088} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
            giá siêu rẻ!
          </Text>
        </group>
      ))}

      {/* Top category header board */}
      <group position={[0, 2.34, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.18, 0.34, 3.65]} />
          <meshStandardMaterial color="#1e242c" roughness={0.44} />
        </mesh>
        <Text position={[0.10, 0.05, 0]} rotation={[0, Math.PI / 2, 0]} fontSize={0.095} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          {title}
        </Text>
        <Text position={[0.10, -0.07, 0]} rotation={[0, Math.PI / 2, 0]} fontSize={0.062} fontWeight={600} color="#fde047" anchorX="center" anchorY="middle">
          {subTitle}
        </Text>
        <Text position={[-0.10, 0.05, 0]} rotation={[0, -Math.PI / 2, 0]} fontSize={0.095} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          {title}
        </Text>
        <Text position={[-0.10, -0.07, 0]} rotation={[0, -Math.PI / 2, 0]} fontSize={0.062} fontWeight={600} color="#fde047" anchorX="center" anchorY="middle">
          {subTitle}
        </Text>
      </group>

      {/* 3D Organic Pinched Pouches & Contoured Bottles protruding from shelves (LOD >= 1) */}
      <group visible={lodTier >= 1}>
        <OrganicInstancedScatter geometry={geos.pouch} items={pouches} roughness={0.34} />
        <OrganicInstancedScatter geometry={geos.bottle} items={bottles} roughness={0.22} />
      </group>
    </group>
  );
}

/* ============================================================================
   5. INTERACTIVE CHECKOUT LANE #23 WITH QUEUE NPC (FIGHTABLE!), LIVE ANIMATED
      CASHIER, BARCODE SCANNER LASER, WHITE PLASTIC BAG, POS CARD & RECEIPT
   ============================================================================ */

/* ============================================================================
   UNIFIED SILVER WIRE-MESH SHOPPING CART & HOLLOW RED ROLLING BASKET
   Shared 100% identically between the WinMart cart/basket bay, floor props,
   and the player's pushed cart / pulled basket so every cart & basket matches!
   ============================================================================ */

export function WinMartSilverMeshCart3D({
  items,
  scale = 1,
  env
}: {
  items?: WinMartBasketEntry[];
  scale?: number;
  env?: THREE.Texture | null;
}) {
  const flatItems = useMemo(() => {
    if (!items || items.length === 0) return [];
    const list: WinMartProduct[] = [];
    for (const entry of items) {
      const copies = Math.min(3, Math.max(1, entry.qty));
      for (let i = 0; i < copies; i++) {
        list.push(entry.product);
      }
    }
    return list.slice(0, 14);
  }, [items]);

  // Cart orientation: push handlebar at +Z (+0.32), front nose at -Z (-0.34), wheels flush at y = 0
  return (
    <group scale={[scale, scale, scale]} name="winmartSilverMeshCart3D">
      {/* 4 Swivel Caster Wheels flush on floor (radius 0.044 -> y = 0.044) with silver forks */}
      {(
        [
          [-0.19, 0.044, -0.26],
          [0.19, 0.044, -0.26],
          [-0.21, 0.044, 0.25],
          [0.21, 0.044, 0.25]
        ] as const
      ).map(([wx, wy, wz], wi) => (
        <group key={`caster-${wi}`} position={[wx, wy, wz]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.044, 0.044, 0.024, 12]} />
            <meshStandardMaterial color="#1d2129" roughness={0.68} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 0.028, 10]} />
            <meshStandardMaterial color="#d9e2ee" roughness={0.18} metalness={0.9} />
          </mesh>
          {/* Chrome caster fork stem */}
          <mesh position={[0, 0.056, 0]}>
            <cylinderGeometry args={[0.011, 0.014, 0.08, 8]} />
            <meshStandardMaterial color="#e4ecf6" roughness={0.14} metalness={0.92} envMap={env ?? null} />
          </mesh>
        </group>
      ))}

      {/* Lower Tubular Silver Chassis Frame & Bottom Wire Shelf (y = 0.14) */}
      <mesh position={[-0.20, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.013, 0.013, 0.56, 8]} />
        <meshStandardMaterial color="#e5edf7" roughness={0.14} metalness={0.93} envMap={env ?? null} />
      </mesh>
      <mesh position={[0.20, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.013, 0.013, 0.56, 8]} />
        <meshStandardMaterial color="#e5edf7" roughness={0.14} metalness={0.93} envMap={env ?? null} />
      </mesh>
      <mesh position={[0, 0.14, -0.27]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.013, 0.013, 0.42, 8]} />
        <meshStandardMaterial color="#e5edf7" roughness={0.14} metalness={0.93} envMap={env ?? null} />
      </mesh>
      <mesh position={[0, 0.14, 0.25]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.013, 0.013, 0.44, 8]} />
        <meshStandardMaterial color="#e5edf7" roughness={0.14} metalness={0.93} envMap={env ?? null} />
      </mesh>
      {/* Lower wire deck rods */}
      {([-0.12, -0.04, 0.04, 0.12] as const).map((rx, ri) => (
        <mesh key={`low-wire-${ri}`} position={[rx, 0.145, -0.01]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.52, 6]} />
          <meshStandardMaterial color="#dce6f2" roughness={0.18} metalness={0.9} />
        </mesh>
      ))}

      {/* Angled Rear Tubular Chrome Uprights (from rear wheel base up to push handlebar at y = 0.91, z = 0.32) */}
      {([-0.22, 0.22] as const).map((ux, ui) => (
        <group key={`upright-${ui}`}>
          <mesh position={[ux, 0.52, 0.275]} rotation={[0.10, 0, 0]} castShadow>
            <cylinderGeometry args={[0.013, 0.014, 0.78, 8]} />
            <meshStandardMaterial color="#e8f0fa" roughness={0.12} metalness={0.94} envMap={env ?? null} />
          </mesh>
          {/* Diagonal front-support strut under basket */}
          <mesh position={[ux * 0.94, 0.30, -0.02]} rotation={[-0.74, 0, 0]}>
            <cylinderGeometry args={[0.011, 0.011, 0.46, 8]} />
            <meshStandardMaterial color="#e2ebf6" roughness={0.14} metalness={0.92} envMap={env ?? null} />
          </mesh>
        </group>
      ))}

      {/* ===== TRUE OPEN SILVER WIRE-MESH BASKET CAGE (y = 0.46 .. 0.82, width 0.46, depth 0.62) ===== */}
      {/* Top Perimeter Chrome Rim */}
      <mesh position={[0, 0.82, -0.32]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0095, 0.0095, 0.45, 8]} />
        <meshStandardMaterial color="#eef4fc" roughness={0.12} metalness={0.94} envMap={env ?? null} />
      </mesh>
      <mesh position={[0, 0.82, 0.28]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0095, 0.0095, 0.47, 8]} />
        <meshStandardMaterial color="#eef4fc" roughness={0.12} metalness={0.94} envMap={env ?? null} />
      </mesh>
      <mesh position={[-0.23, 0.82, -0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0095, 0.0095, 0.60, 8]} />
        <meshStandardMaterial color="#eef4fc" roughness={0.12} metalness={0.94} envMap={env ?? null} />
      </mesh>
      <mesh position={[0.23, 0.82, -0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0095, 0.0095, 0.60, 8]} />
        <meshStandardMaterial color="#eef4fc" roughness={0.12} metalness={0.94} envMap={env ?? null} />
      </mesh>

      {/* Bottom Perimeter Chrome Rim */}
      <mesh position={[0, 0.46, -0.28]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0085, 0.0085, 0.41, 8]} />
        <meshStandardMaterial color="#e4edf8" roughness={0.14} metalness={0.92} />
      </mesh>
      <mesh position={[0, 0.46, 0.25]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0085, 0.0085, 0.43, 8]} />
        <meshStandardMaterial color="#e4edf8" roughness={0.14} metalness={0.92} />
      </mesh>
      <mesh position={[-0.21, 0.46, -0.015]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0085, 0.0085, 0.54, 8]} />
        <meshStandardMaterial color="#e4edf8" roughness={0.14} metalness={0.92} />
      </mesh>
      <mesh position={[0.21, 0.46, -0.015]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0085, 0.0085, 0.54, 8]} />
        <meshStandardMaterial color="#e4edf8" roughness={0.14} metalness={0.92} />
      </mesh>

      {/* Wire-Mesh Bottom Deck Lattice (6 longitudinal + 5 cross wires) */}
      {([-0.17, -0.10, -0.035, 0.035, 0.10, 0.17] as const).map((bx, bi) => (
        <mesh key={`deck-l-${bi}`} position={[bx, 0.46, -0.015]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.004, 0.004, 0.53, 6]} />
          <meshStandardMaterial color="#dde6f2" roughness={0.18} metalness={0.9} />
        </mesh>
      ))}
      {([-0.21, -0.10, 0.0, 0.10, 0.20] as const).map((bz, bi) => (
        <mesh key={`deck-c-${bi}`} position={[0, 0.462, bz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.004, 0.004, 0.41, 6]} />
          <meshStandardMaterial color="#dde6f2" roughness={0.18} metalness={0.9} />
        </mesh>
      ))}

      {/* Left & Right Wire-Mesh Side Walls (4 horizontal rails + 7 vertical ribs per side) */}
      {([-1, 1] as const).map((side) => (
        <group key={`side-mesh-${side}`}>
          {[0.54, 0.63, 0.72].map((wy, hi) => {
            const wx = side * (0.21 + ((wy - 0.46) / 0.36) * 0.02);
            return (
              <mesh key={`sh-${hi}`} position={[wx, wy, -0.018]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.0042, 0.0042, 0.56, 6]} />
                <meshStandardMaterial color="#e4edf8" roughness={0.16} metalness={0.92} />
              </mesh>
            );
          })}
          {[-0.27, -0.18, -0.09, 0.0, 0.09, 0.18, 0.25].map((wz, vi) => (
            <mesh key={`sv-${vi}`} position={[side * 0.22, 0.64, wz]} rotation={[0, 0, -side * 0.055]}>
              <cylinderGeometry args={[0.0042, 0.0042, 0.365, 6]} />
              <meshStandardMaterial color="#e4edf8" roughness={0.16} metalness={0.92} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Front & Rear Wire-Mesh End Walls (3 horizontal rails + 5 vertical ribs) */}
      {[0.54, 0.63, 0.72].map((wy, hi) => (
        <group key={`end-h-${hi}`}>
          <mesh position={[0, wy, -0.28 - ((wy - 0.46) / 0.36) * 0.04]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.0042, 0.0042, 0.43, 6]} />
            <meshStandardMaterial color="#e4edf8" roughness={0.16} metalness={0.92} />
          </mesh>
          <mesh position={[0, wy, 0.25 + ((wy - 0.46) / 0.36) * 0.03]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.0042, 0.0042, 0.45, 6]} />
            <meshStandardMaterial color="#e4edf8" roughness={0.16} metalness={0.92} />
          </mesh>
        </group>
      ))}
      {[-0.16, -0.08, 0, 0.08, 0.16].map((wx, vi) => (
        <group key={`end-v-${vi}`}>
          <mesh position={[wx, 0.64, -0.30]} rotation={[0.11, 0, 0]}>
            <cylinderGeometry args={[0.0042, 0.0042, 0.37, 6]} />
            <meshStandardMaterial color="#e4edf8" roughness={0.16} metalness={0.92} />
          </mesh>
          <mesh position={[wx, 0.64, 0.265]} rotation={[-0.08, 0, 0]}>
            <cylinderGeometry args={[0.0042, 0.0042, 0.365, 6]} />
            <meshStandardMaterial color="#e4edf8" roughness={0.16} metalness={0.92} />
          </mesh>
        </group>
      ))}

      {/* Fold-Down Child Seat Wire Flap near Handle */}
      <mesh position={[0, 0.65, 0.15]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.005, 0.005, 0.42, 6]} />
        <meshStandardMaterial color="#e4edf8" roughness={0.16} metalness={0.92} />
      </mesh>
      <mesh position={[0, 0.72, 0.15]} rotation={[0.18, 0, 0]}>
        <boxGeometry args={[0.38, 0.14, 0.008]} />
        <meshStandardMaterial color="#e31828" roughness={0.42} />
      </mesh>

      {/* Red Front Corner Bumpers & WinMart Front Logo Plate */}
      {([-0.225, 0.225] as const).map((bx, bi) => (
        <mesh key={`bumper-${bi}`} position={[bx, 0.82, -0.32]}>
          <boxGeometry args={[0.032, 0.036, 0.032]} />
          <meshStandardMaterial color="#e31828" roughness={0.34} />
        </mesh>
      ))}
      <mesh position={[0, 0.68, -0.312]} rotation={[0.11, 0, 0]}>
        <boxGeometry args={[0.20, 0.085, 0.012]} />
        <meshStandardMaterial color="#e31828" roughness={0.34} />
      </mesh>

      {/* Ergonomic WinMart Red Push Handlebar (y = 0.91, z = 0.32) */}
      <mesh position={[0, 0.91, 0.32]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.020, 0.020, 0.46, 14]} />
        <meshStandardMaterial color="#e31828" roughness={0.30} />
      </mesh>
      {([-0.23, 0.23] as const).map((hx, hi) => (
        <mesh key={`hcap-${hi}`} position={[hx, 0.91, 0.315]}>
          <sphereGeometry args={[0.022, 10, 8]} />
          <meshStandardMaterial color="#c81424" roughness={0.36} />
        </mesh>
      ))}

      {/* Live 3D Groceries Nestled Inside the Wire-Mesh Basket */}
      {flatItems.map((prod, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3) % 3;
        const tier = Math.floor(idx / 9);
        const ix = (col - 1) * 0.115 + ((idx * 17) % 5 - 2) * 0.008;
        const iz = -0.18 + row * 0.145 + ((idx * 13) % 5 - 2) * 0.008;
        const iy = 0.48 + tier * 0.115;
        return (
          <group key={`cart-item-${idx}`} position={[ix, iy, iz]} rotation={[0, idx * 0.72, 0]}>
            <WinMartProductMesh3D product={prod} scale={0.78} />
          </group>
        );
      })}
    </group>
  );
}

export function WinMartRollingBasket3D({
  handleExtended = false,
  items,
  scale = 1
}: {
  handleExtended?: boolean;
  items?: WinMartBasketEntry[];
  scale?: number;
}) {
  const flatItems = useMemo(() => {
    if (!items || items.length === 0) return [];
    const list: WinMartProduct[] = [];
    for (const entry of items) {
      const copies = Math.min(3, Math.max(1, entry.qty));
      for (let i = 0; i < copies; i++) {
        list.push(entry.product);
      }
    }
    return list.slice(0, 8);
  }, [items]);

  const handleTopY = handleExtended ? 0.84 : 0.44;
  const rodLen = handleTopY - 0.18;
  const rodCenterY = 0.18 + rodLen * 0.5;

  return (
    <group scale={[scale, scale, scale]} name="winmartRollingBasket3D">
      {/* Truly Hollow Open-Top Red WinMart Rolling Basket (ZERO white solid inner core!) */}
      <mesh position={[0, 0.056, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.32, 0.022, 0.36]} />
        <meshStandardMaterial color="#b91622" roughness={0.44} />
      </mesh>
      {/* 4 Thin Red Exterior Walls with Molded Rib Accent Bands */}
      <mesh position={[0, 0.215, 0.178]} castShadow>
        <boxGeometry args={[0.35, 0.32, 0.018]} />
        <meshStandardMaterial color="#dc1b28" roughness={0.36} />
      </mesh>
      <mesh position={[0, 0.215, -0.178]} castShadow>
        <boxGeometry args={[0.35, 0.32, 0.018]} />
        <meshStandardMaterial color="#dc1b28" roughness={0.36} />
      </mesh>
      <mesh position={[-0.168, 0.215, 0]} castShadow>
        <boxGeometry args={[0.018, 0.32, 0.368]} />
        <meshStandardMaterial color="#cf1622" roughness={0.36} />
      </mesh>
      <mesh position={[0.168, 0.215, 0]} castShadow>
        <boxGeometry args={[0.018, 0.32, 0.368]} />
        <meshStandardMaterial color="#cf1622" roughness={0.36} />
      </mesh>
      {/* Side Horizontal Rib Strips for Supermarket Basket Texture */}
      {[0.14, 0.22, 0.30].map((ry, ri) => (
        <group key={`rib-${ri}`}>
          <mesh position={[-0.179, ry, 0]}>
            <boxGeometry args={[0.006, 0.018, 0.30]} />
            <meshStandardMaterial color="#a8131d" roughness={0.44} />
          </mesh>
          <mesh position={[0.179, ry, 0]}>
            <boxGeometry args={[0.006, 0.018, 0.30]} />
            <meshStandardMaterial color="#a8131d" roughness={0.44} />
          </mesh>
        </group>
      ))}
      {/* Subtle White WinMart Badge Accent on Front & Back */}
      <mesh position={[0, 0.25, 0.189]}>
        <boxGeometry args={[0.16, 0.044, 0.004]} />
        <meshStandardMaterial color="#ffffff" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.25, -0.189]}>
        <boxGeometry args={[0.16, 0.044, 0.004]} />
        <meshStandardMaterial color="#ffffff" roughness={0.42} />
      </mesh>

      {/* Open 4-Rail Reinforced Perimeter Rim (completely hollow inside!) */}
      <mesh position={[0, 0.382, 0.182]}>
        <boxGeometry args={[0.378, 0.026, 0.028]} />
        <meshStandardMaterial color="#ef233c" roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.382, -0.182]}>
        <boxGeometry args={[0.378, 0.026, 0.028]} />
        <meshStandardMaterial color="#ef233c" roughness={0.32} />
      </mesh>
      <mesh position={[-0.176, 0.382, 0]}>
        <boxGeometry args={[0.028, 0.026, 0.386]} />
        <meshStandardMaterial color="#ef233c" roughness={0.32} />
      </mesh>
      <mesh position={[0.176, 0.382, 0]}>
        <boxGeometry args={[0.028, 0.026, 0.386]} />
        <meshStandardMaterial color="#ef233c" roughness={0.32} />
      </mesh>

      {/* 2 Rear Rolling Wheels flush at y = 0 + Chrome Axle + 2 Front Rest Feet */}
      <mesh position={[0, 0.028, -0.13]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.007, 0.007, 0.34, 8]} />
        <meshStandardMaterial color="#cfd8e4" roughness={0.22} metalness={0.86} />
      </mesh>
      {([-0.162, 0.162] as const).map((wx, wi) => (
        <mesh key={`bwheel-${wi}`} position={[wx, 0.028, -0.13]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.028, 0.028, 0.022, 12]} />
          <meshStandardMaterial color="#1d2129" roughness={0.68} />
        </mesh>
      ))}
      {([-0.12, 0.12] as const).map((fx, fi) => (
        <mesh key={`bfoot-${fi}`} position={[fx, 0.022, 0.13]}>
          <cylinderGeometry args={[0.018, 0.020, 0.044, 8]} />
          <meshStandardMaterial color="#252932" roughness={0.65} />
        </mesh>
      ))}

      {/* Chrome Twin-Rod Telescopic Pull Handle on Rear Wall (-Z) */}
      {([-0.085, 0.085] as const).map((hx, hi) => (
        <mesh key={`trod-${hi}`} position={[hx, rodCenterY, -0.194]} castShadow>
          <cylinderGeometry args={[0.0085, 0.0085, rodLen, 8]} />
          <meshStandardMaterial color="#dce5f0" roughness={0.18} metalness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, handleTopY, -0.194]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.015, 0.015, 0.21, 10]} />
        <meshStandardMaterial color="#1d2129" roughness={0.44} />
      </mesh>

      {/* Live 3D Groceries Nestled Inside the Open Hollow Rolling Basket */}
      {flatItems.map((prod, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2) % 2;
        const tier = Math.floor(idx / 4);
        const ix = (col === 0 ? -0.072 : 0.072) + ((idx * 11) % 3 - 1) * 0.008;
        const iz = (row === 0 ? -0.078 : 0.078) + ((idx * 7) % 3 - 1) * 0.008;
        const iy = 0.078 + tier * 0.105;
        return (
          <group key={`basket-item-${idx}`} position={[ix, iy, iz]} rotation={[0, idx * 0.95, 0]}>
            <WinMartProductMesh3D product={prod} scale={0.76} />
          </group>
        );
      })}
    </group>
  );
}

/* ============================================================================
   UNIFIED INTERACTIVE RED WINMART CHECKOUT LANE (#24, #23, #22)
   All 3 lanes share the exact same WinMart signature red color scheme and ALL 3
   support full interactive scanning, bagging, card payment, and receipt printing!
   ============================================================================ */

export function WinMartInteractiveCheckoutLane({
  laneIndex = 1,
  displayNumber = 23,
  xPos = 0,
  zPos = 13.05,
  hasQueueNpc = laneIndex === 1
}: {
  laneIndex?: 0 | 1 | 2;
  displayNumber?: number;
  xPos?: number;
  zPos?: number;
  hasQueueNpc?: boolean;
}) {
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside');
  const checkoutPhase = useGameStore((s) => s.winMartCheckoutPhase);
  const basketItems = useGameStore((s) => s.winMartBasketItems);
  const scannedItems = useGameStore((s) => s.winMartScannedItems);

  // Cashier & Queue Customer rigs
  const cashierRigRef = useRef<ChibiRigRefs>({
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
  const queueNpcGroupRef = useRef<THREE.Group | null>(null);
  const queueNpcRigRef = useRef<ChibiRigRefs>({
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

  // Dynamic counter prop refs
  const movingItemRef = useRef<THREE.Group | null>(null);
  const scannerLaserRef = useRef<THREE.Mesh | null>(null);
  const cashierCardRef = useRef<THREE.Mesh | null>(null);
  const receiptPaperRef = useRef<THREE.Mesh | null>(null);
  const bagGroupRef = useRef<THREE.Group | null>(null);

  // Queue NPC combat & patience state
  const queueNpcStateRef = useRef({
    hp: 2,
    hitSeq: 0,
    recoilUntil: 0,
    knockedOut: false,
    knockedOutAt: 0,
    groundPose: 'curl_up' as NpcGroundPose,
    walkedAway: false,
    queueWaitSec: 0,
    walkProgress: 0,
    lastScannedIndex: -1,
    cardBeepPlayed: false,
    receiptSoundPlayed: false
  });

  const cashierHairStyle = laneIndex === 0 ? 'ponytail' : laneIndex === 1 ? 'bun_updo' : 'bob_cut';
  const cashierPalette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 7720 + laneIndex * 11,
        role: 'staff',
        shopId: 'winmart',
        gender: 'female',
        hairStyle: cashierHairStyle
      }),
    [laneIndex, cashierHairStyle]
  );
  const queuePalette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 5519,
        role: 'customer',
        shopId: 'clothing',
        gender: 'male',
        hairStyle: 'short_male'
      }),
    []
  );
  const cashierExpr = useChibiExpressionTextures(cashierPalette);
  const queueExpr = useChibiExpressionTextures(queuePalette);

  const isThisActiveLane = liveWinMartCheckout.activeLaneIndex === laneIndex;
  const activeItemProduct =
    isThisActiveLane && checkoutPhase === 'unloading_and_scanning'
      ? basketItems[liveWinMartCheckout.activeItemIndex]?.product ?? basketItems[0]?.product ?? null
      : null;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const now = performance.now();
    const store = useGameStore.getState();
    const qs = queueNpcStateRef.current;
    const isActiveLane = liveWinMartCheckout.activeLaneIndex === laneIndex;

    // ------------------------------------------------------------------
    // A. QUEUE CUSTOMER NPC (only present on Lane #23): Wait peacefully OR fight!
    // ------------------------------------------------------------------
    if (hasQueueNpc && !qs.knockedOut && !qs.walkedAway) {
      // Listen for player combat strikes targeting 'winmart_queue_npc'
      if (
        liveCombatBus.attackSeq !== qs.hitSeq &&
        liveCombatBus.attackTargetNpcId === 'winmart_queue_npc' &&
        now - liveCombatBus.attackStartedAtMs >= 160
      ) {
        qs.hitSeq = liveCombatBus.attackSeq;
        liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
        const dmg =
          liveCombatBus.attackMove === 'kick' || liveCombatBus.attackMove === 'knee' ? 2 : 1;
        qs.hp -= dmg;
        qs.recoilUntil = now + 420;
        if (liveCombatBus.attackMove === 'kick' || liveCombatBus.attackMove === 'knee') {
          soundManager.playKickHit();
        } else if (liveCombatBus.attackMove === 'slap') {
          soundManager.playSlapHit();
        } else {
          soundManager.playPunchHit();
        }

        if (qs.hp <= 0) {
          qs.knockedOut = true;
          qs.knockedOutAt = t;
          qs.groundPose = pickRandomGroundPose(qs.groundPose);
          liveWinMartCheckout.queueNpcBlocking = false;
          liveWinMartCheckout.queueNpcKnockedOut = true;
          store.setToast('Bạn đã đánh ngã khách xếp hàng! Đứng sát quầy bấm "Thanh toán" ngay.');
        } else {
          store.setToast('Khách xếp hàng choáng váng — đánh thêm 1 đòn để vào thanh toán trước!');
        }
      }

      // If player waits politely in queue behind NPC, NPC finishes after ~8.5s & leaves!
      if (store.nearbyWinMartCheckout === 'behind_npc') {
        qs.queueWaitSec += dt;
        if (qs.queueWaitSec > 8.5) {
          qs.walkedAway = true;
          liveWinMartCheckout.queueNpcBlocking = false;
          store.setToast('Khách phía trước đã thanh toán xong! Bạn có thể tiến sát quầy bấm "Thanh toán".');
        }
      }
    }

    // Animate Queue NPC transform & rig (only on lane with queue NPC)
    const qGroup = queueNpcGroupRef.current;
    const qRig = queueNpcRigRef.current;
    if (hasQueueNpc && qGroup && qRig.torso && qRig.head) {
      if (qs.knockedOut) {
        const downElapsed = t - qs.knockedOutAt;
        if (downElapsed >= 0.34 && store.activeAngryNpcId === 'winmart_queue_npc') {
          store.exitCombatMode();
          if (store.nearbyFightableNpcId === 'winmart_queue_npc') {
            store.setNearbyFightableNpcId(null);
          }
        }
        if (downElapsed < 5.2) {
          const fallP = THREE.MathUtils.clamp(downElapsed * 3.4, 0, 1);
          const eased = 1 - Math.pow(1 - fallP, 3);
          const gp = computeNpcGroundPose(qs.groundPose, downElapsed, 1, 0);
          qGroup.position.set(1.06 + eased * 0.72, eased * gp.rootY, 0.47 + eased * 0.45);
          qGroup.rotation.set(eased * gp.rootPitch, -Math.PI / 2 + eased * 0.4, eased * gp.rootRoll);
          qRig.torso.rotation.set(eased * gp.torsoPitch, eased * gp.torsoYaw, eased * gp.torsoRoll);
          qRig.head.rotation.set(eased * gp.headPitch, eased * gp.headYaw, eased * gp.headRoll);
          if (qRig.leftArm && qRig.rightArm) {
            qRig.leftArm.rotation.set(eased * gp.armPitchL, 0, eased * gp.armRollL);
            qRig.rightArm.rotation.set(eased * gp.armPitchR, 0, eased * gp.armRollR);
          }
          if (qRig.leftForearm && qRig.rightForearm) {
            qRig.leftForearm.rotation.x = eased * gp.elbowPitchL;
            qRig.rightForearm.rotation.x = eased * gp.elbowPitchR;
          }
          if (qRig.leftLeg && qRig.rightLeg) {
            qRig.leftLeg.rotation.x = eased * gp.legPitchL;
            qRig.rightLeg.rotation.x = eased * gp.legPitchR;
          }
          if (qRig.leftCalf && qRig.rightCalf) {
            qRig.leftCalf.rotation.x = eased * gp.calfPitchL;
            qRig.rightCalf.rotation.x = eased * gp.calfPitchR;
          }
          if (qRig.faceMat) {
            qRig.faceMat.map = queueExpr.pain;
            qRig.faceMat.needsUpdate = true;
          }
        } else if (downElapsed < 6.45) {
          // Smoothly push up and stand back upright on the floor
          const standP = THREE.MathUtils.clamp((downElapsed - 5.2) / 1.25, 0, 1);
          const smooth = standP * standP * (3 - 2 * standP);
          const inv = 1 - smooth;
          const gp = computeNpcGroundPose(qs.groundPose, 5.2, 1, 0);
          qGroup.position.set(1.06 + 0.72, inv * gp.rootY, 0.47 + 0.45);
          qGroup.rotation.set(inv * gp.rootPitch, -Math.PI / 2 + inv * 0.4 + smooth * (-Math.PI / 2), inv * gp.rootRoll);
          qRig.torso.rotation.set(inv * gp.torsoPitch, inv * gp.torsoYaw, inv * gp.torsoRoll);
          qRig.head.rotation.set(inv * gp.headPitch, inv * gp.headYaw, inv * gp.headRoll);
          if (qRig.leftArm && qRig.rightArm) {
            qRig.leftArm.rotation.set(inv * gp.armPitchL, 0, inv * gp.armRollL);
            qRig.rightArm.rotation.set(inv * gp.armPitchR, 0, inv * gp.armRollR);
          }
          if (qRig.leftForearm && qRig.rightForearm) {
            qRig.leftForearm.rotation.x = inv * gp.elbowPitchL;
            qRig.rightForearm.rotation.x = inv * gp.elbowPitchR;
          }
          if (qRig.leftLeg && qRig.rightLeg) {
            qRig.leftLeg.rotation.x = inv * gp.legPitchL;
            qRig.rightLeg.rotation.x = inv * gp.legPitchR;
          }
          if (qRig.leftCalf && qRig.rightCalf) {
            qRig.leftCalf.rotation.x = inv * gp.calfPitchL;
            qRig.rightCalf.rotation.x = inv * gp.calfPitchR;
          }
          if (qRig.faceMat) {
            qRig.faceMat.map = standP > 0.5 ? queueExpr.neutral : queueExpr.surprised;
            qRig.faceMat.needsUpdate = true;
          }
        } else {
          // Fully recovered: stand upright and casually walk away down the aisle
          qs.knockedOut = false;
          qs.hp = 2;
          qs.walkedAway = true;
          qs.walkProgress = 0;
          qRig.torso.rotation.x = 0;
        }
      } else if (qs.walkedAway) {
        qs.walkProgress = Math.min(1, qs.walkProgress + dt * 0.36);
        qGroup.position.set(1.78, 0, 0.92 - qs.walkProgress * 5.2);
        qGroup.rotation.set(0, Math.PI, 0);
        qGroup.visible = qs.walkProgress < 0.98;
        const swing = Math.sin(t * 8.5) * 0.40;
        if (qRig.leftLeg && qRig.rightLeg) {
          qRig.leftLeg.rotation.x = swing;
          qRig.rightLeg.rotation.x = -swing;
        }
        if (qRig.leftArm && qRig.rightArm) {
          qRig.leftArm.rotation.x = -swing * 0.65;
          qRig.rightArm.rotation.x = swing * 0.65;
        }
        if (qRig.faceMat) {
          qRig.faceMat.map = queueExpr.neutral;
          qRig.faceMat.needsUpdate = true;
        }
      } else {
        const isRecoiling = now < qs.recoilUntil;
        qGroup.position.set(1.06 + (isRecoiling ? 0.14 : 0), 0, 0.47);
        qGroup.rotation.set(isRecoiling ? -0.22 : 0, -Math.PI / 2, 0);
        qRig.torso.rotation.x = isRecoiling ? -0.2 : Math.sin(t * 1.4) * 0.025;
        qRig.head.rotation.y = Math.sin(t * 0.8) * 0.18;
        if (qRig.rightArm && qRig.rightForearm) {
          qRig.rightArm.rotation.x = -0.35 + Math.sin(t * 2.2) * 0.08;
          qRig.rightForearm.rotation.x = -0.55;
        }
        if (qRig.faceMat) {
          const desiredExpr: ChibiExpression = isRecoiling ? 'surprised' : 'neutral';
          qRig.faceMat.map = queueExpr[desiredExpr];
          qRig.faceMat.needsUpdate = true;
        }
      }
    }

    // ------------------------------------------------------------------
    // B. ANIMATED CHECKOUT STATE MACHINE (Only runs on whichever lane is active!)
    // ------------------------------------------------------------------
    const cRig = cashierRigRef.current;
    const itemGroup = movingItemRef.current;
    const laserMesh = scannerLaserRef.current;
    const cardMesh = cashierCardRef.current;
    const receiptMesh = receiptPaperRef.current;

    if (isActiveLane && store.winMartCheckoutPhase === 'unloading_and_scanning') {
      const entries = store.winMartBasketItems;
      const idx = liveWinMartCheckout.activeItemIndex;
      const currentEntry = entries[idx];

      if (!currentEntry) {
        liveWinMartCheckout.subStage = 'idle';
        liveWinMartCheckout.activeProduct = null;
        store.setWinMartCheckoutPhase('awaiting_card');
        store.setToast('Đã quét xong toàn bộ hàng vào túi trắng! Bấm "Đưa Thẻ" để thanh toán.');
      } else {
        liveWinMartCheckout.activeProduct = currentEntry.product;
        // Stage durations: bend_pick (0.85s) -> place_front (0.65s) -> cashier_scan (0.75s) -> cashier_bag (0.65s)
        const stage = liveWinMartCheckout.subStage;
        const duration =
          stage === 'bend_pick'
            ? 0.85
            : stage === 'place_front'
              ? 0.65
              : stage === 'cashier_scan'
                ? 0.75
                : 0.65;
        liveWinMartCheckout.stepProgress = Math.min(1, liveWinMartCheckout.stepProgress + dt / duration);
        const p = liveWinMartCheckout.stepProgress;

        if (stage === 'bend_pick') {
          if (itemGroup) itemGroup.visible = false;
          if (p >= 1) {
            liveWinMartCheckout.subStage = 'place_front';
            liveWinMartCheckout.stepProgress = 0;
          }
        } else if (stage === 'place_front') {
          // Item appears on front loading table once player places it down
          if (itemGroup) {
            itemGroup.visible = p > 0.55;
            itemGroup.position.set(0.28, 0.945 + Math.max(0, 1 - p) * 0.14, 0.50);
          }
          if (p >= 1) {
            soundManager.playPlaceCup();
            liveWinMartCheckout.subStage = 'cashier_scan';
            liveWinMartCheckout.stepProgress = 0;
          }
        } else if (stage === 'cashier_scan') {
          // Cashier picks from front table (z=0.50) and slides across scanner (z=-0.10)
          const zPosItem = THREE.MathUtils.lerp(0.50, -0.10, p);
          const liftY = 0.95 + Math.sin(p * Math.PI) * 0.14;
          if (itemGroup) {
            itemGroup.visible = true;
            itemGroup.position.set(0.24, liftY, zPosItem);
          }
          // Trigger barcode laser beep + live invoice row right at scan midpoint!
          if (p >= 0.62 && qs.lastScannedIndex !== idx) {
            qs.lastScannedIndex = idx;
            liveWinMartCheckout.lastScanFlashMs = now;
            soundManager.playBarcodeBeep();
            store.pushWinMartScannedItem(currentEntry);
          }
          if (p >= 1) {
            liveWinMartCheckout.subStage = 'cashier_bag';
            liveWinMartCheckout.stepProgress = 0;
          }
        } else if (stage === 'cashier_bag') {
          // Cashier pushes scanned item to rear table (z=-0.78) and drops into white plastic bag!
          const zPosItem = THREE.MathUtils.lerp(-0.10, -0.78, p);
          const arcY = 0.95 + Math.sin(p * Math.PI) * 0.22 - Math.max(0, p - 0.72) * 0.18;
          if (itemGroup) {
            itemGroup.visible = p < 0.92;
            itemGroup.position.set(0.24, arcY, zPosItem);
          }
          if (p >= 1) {
            liveWinMartCheckout.baggedCount = idx + 1;
            if (idx + 1 < entries.length) {
              liveWinMartCheckout.activeItemIndex = idx + 1;
              liveWinMartCheckout.subStage = 'bend_pick';
              liveWinMartCheckout.stepProgress = 0;
              liveWinMartCheckout.activeProduct = entries[idx + 1]?.product ?? null;
            } else {
              liveWinMartCheckout.activeItemIndex = entries.length;
              liveWinMartCheckout.subStage = 'idle';
              liveWinMartCheckout.activeProduct = null;
              qs.lastScannedIndex = -1;
              store.setWinMartCheckoutPhase('awaiting_card');
              store.setToast('Đã cho hết hàng vào túi trắng! Kiểm tra hóa đơn và bấm "Đưa Thẻ".');
            }
          }
        }
      }
    } else if (isActiveLane && store.winMartCheckoutPhase === 'paying_card') {
      if (itemGroup) itemGroup.visible = false;
      const stage = liveWinMartCheckout.subStage;
      const duration = stage === 'card_hand' ? 0.75 : stage === 'card_swipe' ? 1.15 : 0.75;
      liveWinMartCheckout.stepProgress = Math.min(1, liveWinMartCheckout.stepProgress + dt / duration);
      const p = liveWinMartCheckout.stepProgress;

      if (stage === 'card_hand') {
        qs.cardBeepPlayed = false;
        qs.receiptSoundPlayed = false;
        if (cardMesh) cardMesh.visible = false;
        if (p >= 1) {
          liveWinMartCheckout.subStage = 'card_swipe';
          liveWinMartCheckout.stepProgress = 0;
        }
      } else if (stage === 'card_swipe') {
        if (cardMesh) {
          cardMesh.visible = true;
          cardMesh.position.set(
            THREE.MathUtils.lerp(0.55, 0.36, Math.min(1, p * 2)),
            1.06 + Math.sin(p * Math.PI) * 0.05,
            THREE.MathUtils.lerp(-0.18, -0.36, Math.min(1, p * 2))
          );
        }
        if (p >= 0.35 && !qs.cardBeepPlayed) {
          qs.cardBeepPlayed = true;
          soundManager.playPosCardSwipe();
        }
        if (p >= 0.62 && !qs.receiptSoundPlayed) {
          qs.receiptSoundPlayed = true;
          liveWinMartCheckout.receiptPrinted = true;
          soundManager.playReceiptPrint();
        }
        if (p >= 1) {
          liveWinMartCheckout.subStage = 'card_return';
          liveWinMartCheckout.stepProgress = 0;
        }
      } else if (stage === 'card_return') {
        if (cardMesh) {
          cardMesh.visible = true;
          cardMesh.position.set(
            THREE.MathUtils.lerp(0.36, 0.74, p),
            1.08,
            THREE.MathUtils.lerp(-0.36, -0.10, p)
          );
        }
        if (p >= 1) {
          if (cardMesh) cardMesh.visible = false;
          liveWinMartCheckout.subStage = 'idle';
          store.setWinMartCheckoutPhase('ready_pickup');
          store.setToast('Thanh toán thành công & đã in hóa đơn! Bấm "Xách đồ" để xách túi đồ ra ngoài.');
        }
      }
    } else {
      if (itemGroup) itemGroup.visible = false;
      if (cardMesh) cardMesh.visible = false;
      if (store.winMartCheckoutPhase === 'idle' || !isActiveLane) {
        qs.lastScannedIndex = -1;
      }
    }

    // Barcode scanner laser flash pulse (only on active lane)
    if (laserMesh) {
      const flashAge = now - liveWinMartCheckout.lastScanFlashMs;
      const flashing = isActiveLane && flashAge >= 0 && flashAge < 320;
      const mat = laserMesh.material as THREE.MeshBasicMaterial;
      laserMesh.visible = flashing;
      if (flashing) {
        mat.opacity = 0.85 * (1 - flashAge / 320);
      }
    }

    // Printed paper receipt sticking out of POS printer (only on active lane)
    if (receiptMesh) {
      const showReceipt =
        isActiveLane &&
        (liveWinMartCheckout.receiptPrinted || store.winMartCheckoutPhase === 'ready_pickup');
      receiptMesh.visible = showReceipt;
      if (showReceipt) {
        const targetY = 1.075;
        receiptMesh.position.y = THREE.MathUtils.lerp(receiptMesh.position.y, targetY, dt * 6);
      } else {
        receiptMesh.position.y = 0.99;
      }
    }

    // White plastic bag visibility & swell on rear bagging table (only on active lane)
    if (bagGroupRef.current) {
      const showBag =
        isActiveLane &&
        (store.winMartCheckoutPhase === 'unloading_and_scanning' ||
          store.winMartCheckoutPhase === 'awaiting_card' ||
          store.winMartCheckoutPhase === 'paying_card' ||
          store.winMartCheckoutPhase === 'ready_pickup');
      bagGroupRef.current.visible = showBag;
    }

    // Animate Cashier NPC upper body & arms matching checkout subStage!
    if (cRig.torso && cRig.head && cRig.rightArm && cRig.rightForearm && cRig.leftArm && cRig.leftForearm) {
      const sub = isActiveLane ? liveWinMartCheckout.subStage : 'idle';
      const p = liveWinMartCheckout.stepProgress;
      if (sub === 'cashier_scan') {
        cRig.torso.rotation.y = THREE.MathUtils.lerp(-0.42, 0.12, p);
        cRig.rightArm.rotation.x = -0.88;
        cRig.rightArm.rotation.z = THREE.MathUtils.lerp(-0.35, 0.12, p);
        cRig.rightForearm.rotation.x = -0.42;
        cRig.leftArm.rotation.x = -0.45;
        cRig.leftForearm.rotation.x = -0.65;
      } else if (sub === 'cashier_bag') {
        cRig.torso.rotation.y = THREE.MathUtils.lerp(0.12, 0.56, p);
        cRig.rightArm.rotation.x = -0.82;
        cRig.rightArm.rotation.z = THREE.MathUtils.lerp(0.12, 0.42, p);
        cRig.rightForearm.rotation.x = -0.35;
        cRig.leftArm.rotation.x = -0.74;
        cRig.leftForearm.rotation.x = -0.48;
      } else if (sub === 'card_swipe' || sub === 'card_return') {
        cRig.torso.rotation.y = 0.24;
        cRig.rightArm.rotation.x = -0.92 + Math.sin(p * Math.PI * 2) * 0.14;
        cRig.rightForearm.rotation.x = -0.32;
        cRig.leftArm.rotation.x = -0.52;
        cRig.leftForearm.rotation.x = -0.55;
      } else {
        const phaseOffset = laneIndex * 1.15;
        cRig.torso.rotation.y = Math.sin(t * 0.7 + phaseOffset) * 0.14;
        cRig.head.rotation.y = Math.sin(t * 0.9 + phaseOffset) * 0.18;
        cRig.rightArm.rotation.x = -0.38 + Math.sin(t * 1.8 + phaseOffset) * 0.08;
        cRig.rightArm.rotation.z = 0;
        cRig.rightForearm.rotation.x = -0.58;
        cRig.leftArm.rotation.x = -0.34;
        cRig.leftForearm.rotation.x = -0.55;
      }
    }
  });

  const bagItemCount = Math.max(1, scannedItems.length);

  return (
    <group position={[xPos, 0, zPos]} name={`winmart-interactive-checkout-${displayNumber}`}>
      {/* Unified WinMart Signature Red Cashier Booth Enclosure (matching across all 3 lanes!) */}
      <mesh position={[-0.55, 0.46, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.10, 0.92, 1.62]} />
        <meshStandardMaterial color="#d81929" roughness={0.36} />
      </mesh>
      <mesh position={[-0.25, 0.46, -0.78]} castShadow>
        <boxGeometry args={[0.58, 0.92, 0.08]} />
        <meshStandardMaterial color="#d81929" roughness={0.36} />
      </mesh>
      {/* Unified WinMart Red Main Counter Cabinet Body */}
      <mesh position={[0.24, 0.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.86, 2.24]} />
        <meshStandardMaterial color="#d81929" roughness={0.36} />
      </mesh>
      {/* Recessed Dark-Red Lower Toe Kickplate */}
      <mesh position={[0.24, 0.045, 0]}>
        <boxGeometry args={[0.68, 0.09, 2.20]} />
        <meshStandardMaterial color="#8f111d" roughness={0.48} />
      </mesh>
      {/* Crisp Bright-Red & White WinMart Accent Band along Customer Side */}
      <mesh position={[0.605, 0.76, 0]}>
        <boxGeometry args={[0.018, 0.10, 2.22]} />
        <meshStandardMaterial color="#ef233c" roughness={0.32} />
      </mesh>
      <mesh position={[0.608, 0.695, 0]}>
        <boxGeometry args={[0.016, 0.022, 2.22]} />
        <meshStandardMaterial color="#fff5f5" roughness={0.38} />
      </mesh>
      {/* Brushed Stainless Countertop */}
      <mesh position={[0.24, 0.93, 0]} receiveShadow>
        <boxGeometry args={[0.76, 0.032, 2.28]} />
        <meshStandardMaterial color="#d4dae2" roughness={0.24} metalness={0.78} />
      </mesh>

      {/* Front Loading Table Conveyor Belt ("bàn trước") */}
      <mesh position={[0.28, 0.948, 0.52]}>
        <boxGeometry args={[0.48, 0.015, 0.98]} />
        <meshStandardMaterial color="#1d2026" roughness={0.72} />
      </mesh>

      {/* Embedded Bi-Optic Laser Barcode Scanner ("máy quẹt mã") */}
      <mesh position={[0.22, 0.95, -0.10]}>
        <boxGeometry args={[0.34, 0.016, 0.28]} />
        <meshStandardMaterial color="#8fb8c9" emissive="#ff3b30" emissiveIntensity={0.34} roughness={0.14} />
      </mesh>
      {/* Bright red laser beam cone that flashes on every scan */}
      <mesh ref={scannerLaserRef} position={[0.22, 1.03, -0.10]} visible={false}>
        <coneGeometry args={[0.14, 0.16, 12, 1, true]} />
        <meshBasicMaterial color="#ff2a2a" transparent opacity={0.75} side={THREE.DoubleSide} />
      </mesh>

      {/* Rear Bagging Table Stainless Surface ("bàn phía sau") */}
      <mesh position={[0.24, 0.946, -0.78]}>
        <boxGeometry args={[0.56, 0.014, 0.68]} />
        <meshStandardMaterial color="#dce3ec" roughness={0.26} metalness={0.55} />
      </mesh>

      {/* POS Card Terminal + Thermal Receipt Printer */}
      <group position={[0.44, 0.95, -0.36]}>
        <mesh position={[0, 0.045, 0]} castShadow>
          <boxGeometry args={[0.13, 0.09, 0.18]} />
          <meshStandardMaterial color="#1e232c" roughness={0.36} />
        </mesh>
        <mesh position={[0, 0.092, 0.02]} rotation={[-0.25, 0, 0]}>
          <planeGeometry args={[0.09, 0.06]} />
          <meshBasicMaterial color={isThisActiveLane && checkoutPhase === 'paying_card' ? '#4ade80' : '#60a5fa'} />
        </mesh>
        {/* Thermal receipt printer housing beside POS */}
        <mesh position={[-0.14, 0.055, -0.05]} castShadow>
          <boxGeometry args={[0.12, 0.11, 0.14]} />
          <meshStandardMaterial color="#272c36" roughness={0.42} />
        </mesh>
      </group>

      {/* Animated Printed White Paper Receipt sliding out of printer */}
      <mesh ref={receiptPaperRef} position={[0.30, 0.99, -0.41]} rotation={[0.18, 0.2, 0]} visible={false}>
        <boxGeometry args={[0.062, 0.14, 0.004]} />
        <meshStandardMaterial color="#ffffff" roughness={0.72} />
      </mesh>

      {/* POS Register Touchscreen Monitor */}
      <group position={[0.06, 0.95, -0.48]}>
        <mesh position={[0, 0.12, 0]}>
          <cylinderGeometry args={[0.024, 0.032, 0.24, 10]} />
          <meshStandardMaterial color="#232730" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.28, 0]} rotation={[0, Math.PI / 2, 0.22]} castShadow>
          <boxGeometry args={[0.34, 0.24, 0.03]} />
          <meshStandardMaterial color="#191c24" roughness={0.3} />
        </mesh>
        <mesh position={[-0.018, 0.28, 0]} rotation={[0, -Math.PI / 2, -0.22]}>
          <planeGeometry args={[0.29, 0.19]} />
          <meshBasicMaterial color="#9fd0f5" />
        </mesh>
      </group>

      {/* Moving 3D Product sliding from front table -> barcode scanner -> rear bag */}
      <group ref={movingItemRef} visible={false}>
        {activeItemProduct && <WinMartProductMesh3D product={activeItemProduct} scale={0.95} />}
      </group>

      {/* Bank Card being tapped/swiped by Cashier on POS */}
      <mesh ref={cashierCardRef} visible={false} rotation={[0.15, 0.4, 0]}>
        <boxGeometry args={[0.086, 0.005, 0.054]} />
        <meshStandardMaterial color="#1d4ed8" metalness={0.55} roughness={0.22} />
      </mesh>

      {/* Expanding White Plastic Grocery Bag resting on Rear Bagging Table */}
      <group ref={bagGroupRef} position={[0.24, 0.955, -0.78]} visible={false}>
        <WinMartWhiteGroceryBag3D fillCount={bagItemCount} scale={0.96} />
      </group>

      {/* Unified Ceiling-Suspended WinMart Red-Framed Lane Number Sign ("24", "23", "22") */}
      <group position={[0.24, 3.35, -0.35]}>
        <mesh position={[-0.18, 0.72, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 1.44, 6]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.75} />
        </mesh>
        <mesh position={[0.18, 0.72, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 1.44, 6]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.75} />
        </mesh>
        <mesh castShadow>
          <boxGeometry args={[0.56, 0.56, 0.06]} />
          <meshStandardMaterial color="#d81929" roughness={0.36} />
        </mesh>
        <mesh position={[0, -0.29, 0]}>
          <boxGeometry args={[0.56, 0.048, 0.064]} />
          <meshStandardMaterial color="#9e121f" roughness={0.38} />
        </mesh>
        <Text position={[0, 0.02, -0.036]} rotation={[0, Math.PI, 0]} fontSize={0.28} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          {String(displayNumber)}
        </Text>
        <Text position={[0, 0.02, 0.036]} fontSize={0.28} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          {String(displayNumber)}
        </Text>
      </group>

      {/* Animated Female WinMart Cashier NPC */}
      <group position={[-0.24, 0, -0.14]} rotation={[0, Math.PI / 2, 0]}>
        <ChibiAvatar
          palette={cashierPalette}
          pose="standing"
          isStaff
          initialTexture={cashierExpr.smile}
          rigRefs={cashierRigRef}
        />
        {!isCharacterView && !isMirrorMode && !isInCar && (
          <Billboard position={[0, 1.88, 0]}>
            <Text fontSize={0.10} fontWeight={700} color="#fef08a" anchorX="center" anchorY="middle">
              {`Thu ngân Quầy ${displayNumber}`}
            </Text>
          </Billboard>
        )}
      </group>

      {/* Queue Customer NPC standing at Front Checkout Spot (Lane #23 only) */}
      {hasQueueNpc && (
        <group ref={queueNpcGroupRef} position={[1.06, 0, 0.47]} rotation={[0, -Math.PI / 2, 0]} name="winmart_queue_npc">
          <ChibiAvatar
            palette={queuePalette}
            pose="standing"
            initialTexture={queueExpr.neutral}
            rigRefs={queueNpcRigRef}
          />
          {!isCharacterView && !isMirrorMode && !isInCar && (
            <Billboard position={[0, 1.88, 0]}>
              <Text fontSize={0.095} fontWeight={700} color="#f8fafc" anchorX="center" anchorY="middle">
                Khách đang thanh toán
              </Text>
            </Billboard>
          )}
        </group>
      )}
    </group>
  );
}

/** Backwards-compatible alias for Lane #23 */
export function WinMartInteractiveCheckoutLane23({
  xPos = 0,
  zPos = 13.05
}: {
  xPos?: number;
  zPos?: number;
}) {
  return <WinMartInteractiveCheckoutLane laneIndex={1} displayNumber={23} xPos={xPos} zPos={zPos} hasQueueNpc />;
}

// Re-export WINMART_CHECKOUT_MAIN helper reference for clean imports if needed
export { WINMART_CHECKOUT_MAIN };
