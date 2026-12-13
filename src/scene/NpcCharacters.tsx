import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { soundManager } from '../audio/soundManager';
import { useGameStore } from '../store/useGameStore';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs,
  type ResolveChibiPaletteOptions
} from './ChibiAvatar';
import {
  ATRIUM_SHIFT_X,
  ATRIUM_SHIFT_Z,
  LIVE_NPC_COLLIDERS,
  resolveObstacleCollision
} from './mallLayout';
import { liveCombatBus } from './combatState';
import {
  computeNpcAgileCarDodge,
  liveCarState,
  resolveNpcAgainstCar,
  spawnDroppedCarKey,
  TUCSON_DIMS
} from './carState';

interface PatrolShopperArchetype {
  id: string;
  walkSpeed: number;
  pauseSeconds: number;
  waypoints: Array<[number, number]>;
  startWaypointIndex?: number;
  paletteOpts: Omit<ResolveChibiPaletteOptions, 'role'>;
}

type MaleCombatPhase =
  | 'patrol'
  | 'knockback'
  | 'knockdown_initial'
  | 'getting_up'
  | 'angry_charge'
  | 'stagger_sway'
  | 'floor_pain'
  | 'getting_up_calm';

/**
 * 16 Diverse Realistic Vietnamese Mall Shoppers:
 * - Includes 7 adult Male NPCs across the Main Atrium, Boutiques, and WinMart (who collide, react aggressively,
 *   and engage in interactive Đấm / Đá confrontations rather than yielding).
 * - Includes Female NPCs wearing short pleated mini skirts ("váy ngắn") and short shorts ("quần sóc ngắn"),
 *   dresses, and chic mall outfits.
 */
const MALL_PATROL_SHOPPERS: PatrolShopperArchetype[] = [
  // 1. Atrium Male Shopper (Sky-blue rolled-sleeve shirt, khaki pants, dual shopping bags)
  {
    id: 'shopper_blue_shirt_man',
    walkSpeed: 0.92,
    pauseSeconds: 1.6,
    waypoints: [
      [-14.8, -14.8],
      [-14.8, -5.2],
      [-14.2, 5.2],
      [-14.2, 15.0],
      [-14.8, 5.2],
      [-14.8, -5.2]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4101,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#9bd2ec',
      collarColorOverride: '#c5e7f7',
      ribbonColorOverride: '#1b74d8',
      bottomColorOverride: '#9e9278',
      shoeColorOverride: '#f4f4f2',
      propKind: 'dual_bags',
      secondaryBagColor: '#ff85b3'
    }
  },
  // 2. Atrium Woman (Wavy brown hair, cream/gold horizontal striped belted dress, bright multi-shop bags)
  {
    id: 'shopper_striped_dress_lady',
    walkSpeed: 0.92,
    pauseSeconds: 1.6,
    waypoints: [
      [-9.6, -15.2],
      [-9.8, -5.4],
      [-9.5, 5.2],
      [-9.5, 14.8],
      [-9.6, 5.2],
      [-9.8, -5.4]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4102,
      gender: 'female',
      hairStyle: 'long_straight',
      outfitKindOverride: 'wrap_dress',
      topColorOverride: '#f5efe2',
      collarColorOverride: '#e8dec8',
      ribbonColorOverride: '#c59b48',
      shoeColorOverride: '#b88d68',
      graphicBadge: 'stripes',
      propKind: 'dual_bags',
      secondaryBagColor: '#6ce8c8'
    }
  },
  // 3. Chic Belted Beige Trench-Coat Woman with Dark Sunglasses & Black Tote
  {
    id: 'shopper_beige_trench_sunglasses',
    walkSpeed: 0.98,
    pauseSeconds: 1.8,
    waypoints: [
      [13.4, 15.4],
      [13.4, 6.2],
      [13.4, -4.8],
      [13.4, -15.4],
      [3.6, -15.4],
      [3.6, -8.8],
      [13.4, -4.8],
      [13.4, 6.2]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4205,
      gender: 'female',
      hairStyle: 'low_bun',
      outfitKindOverride: 'trench_coat',
      topColorOverride: '#d8bea4',
      collarColorOverride: '#c7a98c',
      ribbonColorOverride: '#17181c',
      shoeColorOverride: '#261f1d',
      wearSunglasses: true,
      propKind: 'bag'
    }
  },
  // 4. Streetwear Young Woman in Charcoal 'drew' Smiley Tee & SHORT SHORTS ("quần sóc ngắn")
  {
    id: 'shopper_streetwear_drew_smiley',
    walkSpeed: 0.88,
    pauseSeconds: 2.0,
    waypoints: [
      [8.6, -14.5],
      [8.6, -3.8],
      [8.6, 8.4],
      [-5.4, 8.4],
      [-6.2, 16.2],
      [6.2, 16.2],
      [8.6, 7.2]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4308,
      gender: 'female',
      hairStyle: 'long_straight',
      outfitKindOverride: 'streetwear_oversize',
      topColorOverride: '#47484e',
      collarColorOverride: '#3b3c42',
      bottomColorOverride: '#3d587a',
      shoeColorOverride: '#f2f2f0',
      graphicBadge: 'drew_smiley',
      shortShorts: true,
      propKind: 'none'
    }
  },
  // 5. Atrium Male Shopper (Converted from female -> Male in crisp white casual shirt & charcoal trousers!)
  {
    id: 'shopper_atrium_male_white_shirt',
    walkSpeed: 0.86,
    pauseSeconds: 2.0,
    waypoints: [
      [-1.8, 14.2],
      [-1.8, 7.8],
      [9.4, 4.4],
      [9.4, -8.4],
      [-2.2, -11.4],
      [-10.8, -6.2],
      [-10.8, 8.2]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4412,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#f7f8fa',
      collarColorOverride: '#e4e7ed',
      ribbonColorOverride: '#263448',
      bottomColorOverride: '#232834',
      shoeColorOverride: '#ecebe6',
      propKind: 'none'
    }
  },
  // 6. Young Boy in Red Collared Tee & Blue Denim Shorts
  {
    id: 'shopper_child_boy_red_tee',
    walkSpeed: 0.80,
    pauseSeconds: 2.2,
    waypoints: [
      [1.2, 16.5],
      [1.2, 8.8],
      [11.4, 4.4],
      [11.4, -8.2],
      [-0.4, -11.2],
      [-8.6, -6.0],
      [-8.6, 8.4]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4415,
      gender: 'male',
      isChild: true,
      topColorOverride: '#d9282e',
      collarColorOverride: '#4d6f8e',
      bottomColorOverride: '#4a6e91',
      shoeColorOverride: '#22252c',
      shortsBottom: true
    }
  },
  // 7. Schoolgirl in White Collar Blouse & Black Pleated Mini Skirt
  {
    id: 'shopper_child_girl_pleated_skirt',
    walkSpeed: 0.80,
    pauseSeconds: 2.2,
    waypoints: [
      [-2.8, 16.5],
      [-2.8, 8.8],
      [6.2, 4.0],
      [6.2, -8.6],
      [-4.8, -11.5],
      [-12.6, -6.2],
      [-12.6, 8.2]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4419,
      gender: 'female',
      isChild: true,
      hairStyle: 'shoulder_layered',
      topColorOverride: '#f8fafc',
      collarColorOverride: '#ffffff',
      bottomColorOverride: '#191b22',
      shoeColorOverride: '#efb8c8',
      miniSkirt: true,
      propKind: 'balloon',
      balloonColor: '#ff74b8'
    }
  },
  // 8. Streetwear Male Youth with Eyeglasses in Black Graphic Tee & Shorts (Main Atrium)
  {
    id: 'shopper_youth_glasses_mask',
    walkSpeed: 0.94,
    pauseSeconds: 1.7,
    waypoints: [
      [-5.8, -16.2],
      [6.2, -16.2],
      [12.2, -8.8],
      [12.2, 3.6],
      [5.8, 16.8],
      [-5.8, 16.8],
      [-12.2, 4.2],
      [-12.2, -9.2]
    ],
    startWaypointIndex: 3,
    paletteOpts: {
      seed: 4503,
      gender: 'male',
      outfitKindOverride: 'streetwear_oversize',
      topColorOverride: '#1b1d23',
      collarColorOverride: '#252830',
      bottomColorOverride: '#191b20',
      shoeColorOverride: '#2d3138',
      wearGlasses: true,
      graphicBadge: 'french_text',
      shortsBottom: true
    }
  },
  // 9. East Atrium / Vascara Male Shopper (Converted from female -> Male in olive polo & dark backpack)
  {
    id: 'shopper_vascara_male_backpack',
    walkSpeed: 0.90,
    pauseSeconds: 2.0,
    waypoints: [
      [16.2, 4.4],
      [8.6 + ATRIUM_SHIFT_X, 4.8],
      [8.6 + ATRIUM_SHIFT_X, 11.2],
      [13.6 + ATRIUM_SHIFT_X, 11.2],
      [13.6 + ATRIUM_SHIFT_X, 17.2],
      [8.6 + ATRIUM_SHIFT_X, 14.8],
      [16.2, 12.2]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4609,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#3b4a3e',
      collarColorOverride: '#2e3b31',
      ribbonColorOverride: '#2a2d33',
      bottomColorOverride: '#22262e',
      shoeColorOverride: '#ece8df',
      wearBackpack: true,
      backpackColor: '#353842'
    }
  },
  // 10. Young Man in Black Polo Shirt browsing Kim Tuấn Minh Jewelry & Atrium
  {
    id: 'shopper_jewelry_male_polo',
    walkSpeed: 0.84,
    pauseSeconds: 2.4,
    waypoints: [
      [-11.5 - ATRIUM_SHIFT_X, 3.2],
      [-11.5 - ATRIUM_SHIFT_X, 9.8],
      [-11.5 - ATRIUM_SHIFT_X, 16.4],
      [-7.2 - ATRIUM_SHIFT_X, 12.2],
      [-16.4, 8.6],
      [-7.2 - ATRIUM_SHIFT_X, 4.8]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4711,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#1d2026',
      collarColorOverride: '#282c34',
      bottomColorOverride: '#b5a68e',
      shoeColorOverride: '#1f2229'
    }
  },
  // 11. Chic Woman in White Blouse & Navy Pleated MINI SKIRT ("váy ngắn") browsing Jewelry & Atrium
  {
    id: 'shopper_jewelry_white_tee_lady',
    walkSpeed: 0.85,
    pauseSeconds: 2.4,
    waypoints: [
      [-7.4 - ATRIUM_SHIFT_X, 6.8],
      [-11.8 - ATRIUM_SHIFT_X, 13.4],
      [-11.8 - ATRIUM_SHIFT_X, 5.6],
      [-16.6, 5.6],
      [-16.6, 14.2]
    ],
    startWaypointIndex: 3,
    paletteOpts: {
      seed: 4724,
      gender: 'female',
      hairStyle: 'low_bun',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#ffffff',
      collarColorOverride: '#f0eee9',
      ribbonColorOverride: '#c69863',
      bottomColorOverride: '#1d2b45',
      shoeColorOverride: '#f2f2f0',
      miniSkirt: true,
      propKind: 'bag'
    }
  },
  // 12. UNIQLO Fashion Shopper with Eyeglasses, Black Tee & Light Denim SHORT SHORTS ("quần sóc ngắn")
  {
    id: 'shopper_uniqlo_sage_pants',
    walkSpeed: 0.86,
    pauseSeconds: 2.3,
    waypoints: [
      [-7.8 - ATRIUM_SHIFT_X, -4.6],
      [-7.8 - ATRIUM_SHIFT_X, -15.2],
      [-13.4 - ATRIUM_SHIFT_X, -15.1],
      [-13.4 - ATRIUM_SHIFT_X, -5.9],
      [-7.2 - ATRIUM_SHIFT_X, -9.6]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4815,
      gender: 'female',
      hairStyle: 'long_straight',
      outfitKindOverride: 'streetwear_oversize',
      topColorOverride: '#1c1e24',
      collarColorOverride: '#252830',
      bottomColorOverride: '#6d91b8',
      shoeColorOverride: '#f2f4f6',
      wearGlasses: true,
      shortShorts: true
    }
  },
  // 13. WinMart Male Shopper (Converted from female -> Male in red casual polo & dark chinos with rolling basket)
  {
    id: 'shopper_winmart_male_red_polo',
    walkSpeed: 0.84,
    pauseSeconds: 2.3,
    waypoints: [
      [-5.6, 15.2 + ATRIUM_SHIFT_Z],
      [-5.6, 24.5 + ATRIUM_SHIFT_Z],
      [-5.6, 28.0 + ATRIUM_SHIFT_Z],
      [-1.4, 28.0 + ATRIUM_SHIFT_Z],
      [-1.4, 21.2 + ATRIUM_SHIFT_Z],
      [-5.6, 21.2 + ATRIUM_SHIFT_Z]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4902,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#c83438',
      collarColorOverride: '#f5dede',
      bottomColorOverride: '#232833',
      shoeColorOverride: '#e5dfd5',
      propKind: 'rolling_basket'
    }
  },
  // 14. WinMart Male Shopper pulling overflowing red rolling basket
  {
    id: 'shopper_winmart_male_groceries',
    walkSpeed: 0.86,
    pauseSeconds: 2.2,
    waypoints: [
      [5.0, 15.2 + ATRIUM_SHIFT_Z],
      [5.0, 21.2 + ATRIUM_SHIFT_Z],
      [6.7, 21.2 + ATRIUM_SHIFT_Z],
      [6.7, 36.0 + ATRIUM_SHIFT_Z],
      [2.6, 36.0 + ATRIUM_SHIFT_Z],
      [2.6, 21.2 + ATRIUM_SHIFT_Z],
      [5.0, 21.2 + ATRIUM_SHIFT_Z]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4918,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#f5f6f8',
      collarColorOverride: '#e2e6ec',
      bottomColorOverride: '#303642',
      shoeColorOverride: '#f0f2f5',
      wearMask: true,
      maskColor: '#ffffff',
      propKind: 'rolling_basket'
    }
  },
  // 15. WinMart Deep-Aisle Shopper in cream blouse & SHORT MINI SKIRT ("váy ngắn")
  {
    id: 'shopper_winmart_deep_mom',
    walkSpeed: 0.82,
    pauseSeconds: 2.5,
    waypoints: [
      [-11.4, 16.5 + ATRIUM_SHIFT_Z],
      [-11.4, 26.5 + ATRIUM_SHIFT_Z],
      [-11.4, 36.2 + ATRIUM_SHIFT_Z],
      [-5.6, 36.2 + ATRIUM_SHIFT_Z],
      [-5.6, 28.0 + ATRIUM_SHIFT_Z],
      [-11.4, 28.0 + ATRIUM_SHIFT_Z]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4931,
      gender: 'female',
      hairStyle: 'low_bun',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#f7e6c4',
      collarColorOverride: '#fff7e6',
      bottomColorOverride: '#2d3b4e',
      shoeColorOverride: '#e8e2d8',
      miniSkirt: true,
      propKind: 'rolling_basket'
    }
  },
  // 16. WinMart East-Aisle Shopper in sky-blue blouse & SHORT DENIM SHORTS ("quần sóc ngắn")
  {
    id: 'shopper_winmart_east_aisle',
    walkSpeed: 0.88,
    pauseSeconds: 2.1,
    waypoints: [
      [11.4, 15.4 + ATRIUM_SHIFT_Z],
      [11.4, 28.0 + ATRIUM_SHIFT_Z],
      [11.4, 36.2 + ATRIUM_SHIFT_Z],
      [6.7, 36.2 + ATRIUM_SHIFT_Z],
      [6.7, 28.0 + ATRIUM_SHIFT_Z],
      [11.4, 28.0 + ATRIUM_SHIFT_Z]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4947,
      gender: 'female',
      hairStyle: 'shoulder_layered',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#cfe5f7',
      collarColorOverride: '#ffffff',
      bottomColorOverride: '#4d6f96',
      shoeColorOverride: '#f2f2f0',
      shortShorts: true,
      propKind: 'rolling_basket'
    }
  }
];

interface PlayerMotionSnapshot {
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  initialized: boolean;
}

const _playerMotion: PlayerMotionSnapshot = {
  x: 0,
  z: 0,
  vx: 0,
  vz: 0,
  speed: 0,
  initialized: false
};

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function applyDistantNpcVisualSoftening(root: THREE.Object3D, isDistant: boolean) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = !isDistant;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        if (mat.userData.__origOpacity === undefined) {
          mat.userData.__origOpacity = mat.opacity;
          mat.userData.__origTransparent = mat.transparent;
        }
        if (isDistant) {
          mat.transparent = true;
          mat.opacity = Math.min(mat.userData.__origOpacity as number, 0.56);
        } else {
          mat.opacity = mat.userData.__origOpacity as number;
          mat.transparent = mat.userData.__origTransparent as boolean;
        }
        mat.needsUpdate = true;
      }
    }
  });
}

function PatrollingShopperInstance({
  config,
  index
}: {
  config: PatrolShopperArchetype;
  index: number;
}) {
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
      resolveChibiPalette({
        role: 'customer',
        ...config.paletteOpts
      }),
    [config]
  );

  const isCombatMale = palette.gender === 'male' && !palette.isChild;
  const exprTextures = useChibiExpressionTextures(palette);

  const bodyRadius = palette.isChild ? 0.22 : 0.29;
  const startIdx = (config.startWaypointIndex ?? 0) % config.waypoints.length;
  const nextIdx = (startIdx + 1) % config.waypoints.length;
  const initPos = config.waypoints[startIdx];
  const nextPos = config.waypoints[nextIdx];
  const initRotY = Math.atan2(nextPos[0] - initPos[0], nextPos[1] - initPos[1]);

  const simRef = useRef({
    x: initPos[0],
    z: initPos[1],
    rotY: initRotY,
    waypointIdx: nextIdx,
    pauseUntil: -1,
    walkCycle: index * 1.37,
    knockVelX: 0,
    knockVelZ: 0,
    scoldUntil: -1,
    bumpAt: -10,
    bumpCooldownUntil: -1,
    scoldCount: 0,
    yieldSide: 0 as -1 | 0 | 1,
    appliedExpr: 'neutral' as ChibiExpression,
    nextBlinkAt: 1.8 + index * 0.65,
    blinkUntil: -1,
    // Distance LOD state
    frameTick: index,
    isDistantLod: false,
    // Male combat state machine
    combatPhase: 'patrol' as MaleCombatPhase,
    combatPhaseStartedAt: -10,
    combatPhaseEndsAt: -1,
    combatCooldownUntil: -1,
    hitCount: 0,
    staggerDir: 1 as -1 | 1,
    staggerReaction: 'head' as 'head' | 'stomach',
    lastSwingSoundAt: -10,
    fallSoundPlayed: false,
    // Car interaction & crowd panic fleeing state
    carKnockdownUntil: -1,
    carKnockdownStartedAt: -10,
    carHitCooldownUntil: -1,
    carDodgeSide: 0 as -1 | 0 | 1,
    panicUntil: -1,
    panicAngleOffset: 0,
    lastScreamAt: -10
  });

  useEffect(() => {
    const s = simRef.current;
    LIVE_NPC_COLLIDERS.set(config.id, {
      x: s.x,
      z: s.z,
      radius: bodyRadius,
      isStaff: false
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete(config.id);
      if (liveCombatBus.activeNpcId === config.id) {
        liveCombatBus.activeNpcId = null;
        useGameStore.getState().setActiveAngryNpcId(null);
      }
    };
  }, [config.id, bodyRadius]);

  useFrame((state, rawDelta) => {
    const grp = groupRef.current;
    const rig = rigRefs.current;
    if (!grp || !rig.torso || !rig.head) return;

    const sim = simRef.current;
    sim.frameTick += 1;
    const t = state.clock.elapsedTime;

    const px = _playerMotion.x;
    const pz = _playerMotion.z;
    const pvx = _playerMotion.vx;
    const pvz = _playerMotion.vz;
    const pSpeed = _playerMotion.speed;

    const toPlayerX = px - sim.x;
    const toPlayerZ = pz - sim.z;
    const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);

    // Distance LOD: soften & throttle far-away NPCs (unless actively fighting or near driving car)
    const inCombat = isCombatMale && sim.combatPhase !== 'patrol';
    const carDist = Math.hypot(liveCarState.x - sim.x, liveCarState.z - sim.z);
    const nearActiveCar =
      carDist < 10.5 &&
      (Math.abs(liveCarState.speed) > 0.1 ||
        liveCarState.hornActive ||
        t < sim.carKnockdownUntil ||
        t < sim.panicUntil ||
        t - liveCarState.lastCrowdPanicAt < 3.6);
    const shouldBeDistant = !inCombat && !nearActiveCar && distToPlayer > (sim.isDistantLod ? 10.8 : 12.2);
    if (shouldBeDistant !== sim.isDistantLod) {
      sim.isDistantLod = shouldBeDistant;
      applyDistantNpcVisualSoftening(grp, shouldBeDistant);
    }

    // Distant NPCs update at 1/3 frame cadence & move slower to reduce CPU/GPU cost
    if (sim.isDistantLod && sim.frameTick % 3 !== index % 3) {
      return;
    }

    const dt = Math.min(rawDelta * (sim.isDistantLod ? 2.4 : 1.0), 0.085);
    const nowMs = performance.now();

    const prevX = sim.x;
    const prevZ = sim.z;

    // 1. Apply active knockback velocity impulse
    if (Math.abs(sim.knockVelX) > 0.01 || Math.abs(sim.knockVelZ) > 0.01) {
      const nextKX = sim.x + sim.knockVelX * dt;
      const nextKZ = sim.z + sim.knockVelZ * dt;
      const [clampedKX, clampedKZ] = resolveObstacleCollision(nextKX, nextKZ, bodyRadius);
      sim.x = clampedKX;
      sim.z = clampedKZ;
      const decay = Math.exp(-5.4 * dt);
      sim.knockVelX *= decay;
      sim.knockVelZ *= decay;
    }

    const invDist = distToPlayer > 1e-4 ? 1 / distToPlayer : 0;
    const dirToPlayerX = toPlayerX * invDist;
    const dirToPlayerZ = toPlayerZ * invDist;

    const fwdX = Math.sin(sim.rotY);
    const fwdZ = Math.cos(sim.rotY);
    const frontDot = fwdX * dirToPlayerX + fwdZ * dirToPlayerZ;
    const playerClosingDot = -(pvx * dirToPlayerX + pvz * dirToPlayerZ);

    // =========================================================================
    // 0. HYUNDAI TUCSON GUARANTEED AGILE DODGING & PANIC SCATTER
    //    ("Xe không thể đâm, cán lên người vì người NPC sẽ luôn né được")
    // =========================================================================
    const isCarSeated = useGameStore.getState().carBoardingState !== 'outside';
    const carSpeed = liveCarState.speed;
    const absCarSpeed = Math.abs(carSpeed);
    const isCarKnockdown = false;
    let isCarDodging = false;
    let isPanicking = false;

    // While player is seated in car, clear any leftover walking scold/combat state (NPCs NEVER talk to or punch the car!)
    if (isCarSeated) {
      sim.scoldUntil = -1;
      if (isCombatMale && sim.combatPhase !== 'patrol') {
        sim.combatPhase = 'patrol';
        if (liveCombatBus.activeNpcId === config.id) {
          liveCombatBus.activeNpcId = null;
          useGameStore.getState().setActiveAngryNpcId(null);
        }
      }
    }

    // A) Proactive agile side-leap evasion whenever the Tucson approaches or comes near
    const dodge = computeNpcAgileCarDodge(
      sim.x,
      sim.z,
      bodyRadius,
      sim.carDodgeSide,
      dt,
      resolveObstacleCollision
    );
    if (dodge.dodging) {
      isCarDodging = true;
      sim.carDodgeSide = dodge.side > 0 ? 1 : dodge.side < 0 ? -1 : 0;
      sim.x = dodge.x;
      sim.z = dodge.z;
      sim.rotY += normalizeAngle(dodge.yaw - sim.rotY) * Math.min(1, dt * 14.0);
      if (absCarSpeed > 0.45 && t - sim.lastScreamAt > 2.4 && carDist < 7.5) {
        sim.lastScreamAt = t;
        soundManager.playCrowdPanicScream(palette.gender === 'male', index + Math.floor(t * 2));
      }
    } else {
      // B) Crowd panic scatter & screaming when car speeds, honks, enters shops, or smashes fixtures!
      const carInsideShop = Math.abs(liveCarState.x) > 9.9 || liveCarState.z > 19.9;
      const recentCrashPanic = t - liveCarState.lastCrowdPanicAt < 3.6;
      const hornBlaring = liveCarState.hornActive || nowMs < liveCarState.hornUntilMs;
      const panicTrigger =
        carDist < 9.5 &&
        (absCarSpeed > 0.55 || hornBlaring || recentCrashPanic || (carInsideShop && absCarSpeed > 0.15));

      if (panicTrigger) {
        if (t >= sim.panicUntil) {
          sim.panicAngleOffset = (((index * 73 + Math.floor(t * 7)) % 100) / 100 - 0.5) * 1.45;
        }
        sim.panicUntil = Math.max(sim.panicUntil, t + 2.8 + (index % 3) * 0.55);
      }

      if (t < sim.panicUntil && carDist < 12.5) {
        isPanicking = true;
        isCarDodging = true;

        if (t - sim.lastScreamAt > 2.6 + (index % 4) * 0.55 && carDist < 10.2) {
          sim.lastScreamAt = t;
          soundManager.playCrowdPanicScream(palette.gender === 'male', index + Math.floor(t * 2));
        }

        const awayX = sim.x - liveCarState.x;
        const awayZ = sim.z - liveCarState.z;
        const baseAngle = Math.atan2(awayX, awayZ) + sim.panicAngleOffset;
        const escX = Math.sin(baseAngle);
        const escZ = Math.cos(baseAngle);
        const panicSpeed = 3.15 + (index % 3) * 0.28;
        const [fleeX, fleeZ] = resolveObstacleCollision(
          sim.x + escX * panicSpeed * dt,
          sim.z + escZ * panicSpeed * dt,
          bodyRadius
        );
        sim.x = fleeX;
        sim.z = fleeZ;
        sim.rotY += normalizeAngle(baseAngle - sim.rotY) * Math.min(1, dt * 11.5);
      } else if (carDist > 6.2) {
        sim.carDodgeSide = 0;
      }
    }

    // =========================================================================
    // A. ADULT MALE NPC COLLISION & INTERACTIVE "Đấm" / "Đá" COMBAT SYSTEM
    //    Male NPCs do NOT sidestep/yield; colliding knocks them back or down,
    //    they get up angrily and charge to punch/kick, and player can Đấm / Đá!
    // =========================================================================
    if (isCombatMale && !isCarSeated && !isCarKnockdown && !isCarDodging) {
      // Check initial collision from ANY direction while patrolling
      if (
        sim.combatPhase === 'patrol' &&
        distToPlayer < 0.86 &&
        t >= sim.combatCooldownUntil &&
        (pSpeed > 0.09 || distToPlayer < 0.68)
      ) {
        const pushAwayX = -dirToPlayerX || -fwdX;
        const pushAwayZ = -dirToPlayerZ || -fwdZ;
        const knockHardFall = (index + sim.hitCount) % 2 === 0 || pSpeed > 1.35;

        sim.knockVelX = pushAwayX * (knockHardFall ? 4.3 : 3.6);
        sim.knockVelZ = pushAwayZ * (knockHardFall ? 4.3 : 3.6);
        sim.combatPhase = knockHardFall ? 'knockdown_initial' : 'knockback';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + (knockHardFall ? 1.15 : 0.62);
        sim.fallSoundPlayed = false;
        sim.staggerDir = (index + sim.hitCount) % 2 === 0 ? 1 : -1;

        soundManager.playCollisionImpact();
        if (knockHardFall) {
          window.setTimeout(() => soundManager.playFloorFall(), 160);
        }
        soundManager.playMaleAngryShout(index + sim.hitCount);
      }

      // Check incoming Player "Đấm" (Punch) or "Đá" (Kick) strike impact
      const isVulnerablePhase =
        sim.combatPhase === 'angry_charge' ||
        sim.combatPhase === 'getting_up' ||
        sim.combatPhase === 'knockback' ||
        sim.combatPhase === 'stagger_sway';

      if (
        isVulnerablePhase &&
        liveCombatBus.attackSeq > liveCombatBus.consumedImpactSeq &&
        liveCombatBus.attackMove !== null &&
        nowMs - liveCombatBus.attackStartedAtMs >= 135 &&
        nowMs - liveCombatBus.attackStartedAtMs <= 460 &&
        (liveCombatBus.attackTargetNpcId === config.id || liveCombatBus.activeNpcId === config.id) &&
        distToPlayer < 2.85
      ) {
        liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
        const move = liveCombatBus.attackMove;
        sim.hitCount += 1;
        sim.staggerDir = sim.hitCount % 2 === 0 ? 1 : -1;

        const awayX = -dirToPlayerX;
        const awayZ = -dirToPlayerZ;
        // Require 3 hits ("Đấm" or "Đá") to knock the angry male NPC down onto the floor!
        // Hit 1 & Hit 2 make him reel backward staggering and clutching his head ("ôm đầu") or stomach ("ôm bụng").
        const isFloorKnockdown = sim.hitCount >= 3;

        if (move === 'kick') {
          soundManager.playKickHit();
        } else {
          soundManager.playPunchHit();
        }

        if (isFloorKnockdown) {
          // Only drop the Hyundai Tucson car key when the NPC is knocked down! ("phải đánh ngã mới văng chìa khóa")
          if (!liveCarState.keyDropped && !liveCarState.keyCollected && !useGameStore.getState().hasCarKey) {
            spawnDroppedCarKey(sim.x, sim.z, awayX, awayZ);
            soundManager.playKeyDrop();
            const gs = useGameStore.getState();
            gs.setCarKeyDropped(true);
            gs.setNearbyDroppedCarKey(true);
            gs.setToast("Chìa khóa xe Hyundai Tucson đã văng ra sàn! Bấm 'Nhặt' để lấy chìa.");
          }

          // 3rd hit: sent flying back and crashing onto floor, clutching face & curling up in pain!
          sim.knockVelX = awayX * (move === 'kick' ? 5.0 : 4.4);
          sim.knockVelZ = awayZ * (move === 'kick' ? 5.0 : 4.4);
          sim.combatPhase = 'floor_pain';
          sim.combatPhaseStartedAt = t;
          sim.combatPhaseEndsAt = t + 4.4;
          sim.hitCount = 0;
          window.setTimeout(() => soundManager.playFloorFall(), 150);
          soundManager.playMalePainCry(index + 3, true);
        } else {
          // 1st or 2nd hit: reels backward loạng choạng clutching head (punch) or stomach (kick) in pain!
          sim.staggerReaction = move === 'kick' ? 'stomach' : 'head';
          sim.knockVelX = awayX * (move === 'kick' ? 3.6 : 3.2);
          sim.knockVelZ = awayZ * (move === 'kick' ? 3.6 : 3.2);
          sim.combatPhase = 'stagger_sway';
          sim.combatPhaseStartedAt = t;
          sim.combatPhaseEndsAt = t + 1.35;
          soundManager.playMalePainCry(move === 'kick' ? 1 : 0, false);
        }
      }

      // Advance Male Combat State Machine transitions
      if (sim.combatPhase === 'knockback' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'angry_charge';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 11.0;
        soundManager.playMaleAngryShout(index + sim.hitCount + 1);
      } else if (sim.combatPhase === 'knockdown_initial' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'getting_up';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 0.82;
      } else if (sim.combatPhase === 'getting_up' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'angry_charge';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 11.5;
        soundManager.playMaleAngryShout(index + sim.hitCount + 2);
      } else if (sim.combatPhase === 'stagger_sway' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'angry_charge';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 10.0;
      } else if (sim.combatPhase === 'floor_pain' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'getting_up_calm';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 0.95;
      } else if (sim.combatPhase === 'getting_up_calm' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'patrol';
        sim.combatCooldownUntil = t + 6.5;
      } else if (
        sim.combatPhase === 'angry_charge' &&
        (t >= sim.combatPhaseEndsAt || distToPlayer > 6.8)
      ) {
        sim.combatPhase = 'patrol';
        sim.combatCooldownUntil = t + 3.5;
      }

      // Sync active angry male target into liveCombatBus & Zustand so "Đấm" & "Đá" HUD buttons show!
      const wantsCombatHud =
        sim.combatPhase === 'angry_charge' ||
        sim.combatPhase === 'getting_up' ||
        sim.combatPhase === 'knockback' ||
        sim.combatPhase === 'knockdown_initial' ||
        sim.combatPhase === 'stagger_sway';

      if (wantsCombatHud) {
        if (liveCombatBus.activeNpcId === null || liveCombatBus.activeNpcId === config.id) {
          liveCombatBus.activeNpcId = config.id;
          liveCombatBus.targetX = sim.x;
          liveCombatBus.targetZ = sim.z;
          if (useGameStore.getState().activeAngryNpcId !== config.id) {
            useGameStore.getState().setActiveAngryNpcId(config.id);
          }
        }
      } else if (liveCombatBus.activeNpcId === config.id) {
        liveCombatBus.activeNpcId = null;
        useGameStore.getState().setActiveAngryNpcId(null);
      }
    }

    // =========================================================================
    // B. FEMALE & CHILD NPC BEHAVIOR (Original polite front-yield & rear-bump)
    // =========================================================================
    const isRearApproach = frontDot < -0.06;
    if (
      !isCombatMale &&
      !isCarSeated &&
      !isCarKnockdown &&
      !isCarDodging &&
      isRearApproach &&
      distToPlayer < 0.98 &&
      pSpeed > 0.14 &&
      playerClosingDot > 0.05 &&
      t >= sim.bumpCooldownUntil
    ) {
      const pushAwayX = -dirToPlayerX;
      const pushAwayZ = -dirToPlayerZ;
      const sideBias = index % 2 === 0 ? 0.28 : -0.28;
      const impulseX = pushAwayX - pushAwayZ * sideBias;
      const impulseZ = pushAwayZ + pushAwayX * sideBias;
      const impLen = Math.hypot(impulseX, impulseZ) || 1;

      sim.knockVelX = (impulseX / impLen) * 3.15;
      sim.knockVelZ = (impulseZ / impLen) * 3.15;
      sim.bumpAt = t;
      sim.scoldUntil = t + 3.4;
      sim.bumpCooldownUntil = t + 4.35;
      sim.yieldSide = 0;

      soundManager.playNpcBumpReaction(false, index + sim.scoldCount);
      sim.scoldCount += 1;
    }

    const isScolding = !isCombatMale && !isCarKnockdown && !isCarDodging && t < sim.scoldUntil;

    let isYielding = false;
    if (!isCombatMale && !isCarSeated && !isCarKnockdown && !isCarDodging && !isScolding && distToPlayer < 1.98 && frontDot >= -0.06) {
      isYielding = true;
      const perpX = -dirToPlayerZ;
      const perpZ = dirToPlayerX;

      if (sim.yieldSide === 0) {
        const predPX = px + pvx * 0.35;
        const predPZ = pz + pvz * 0.35;
        const [candAX, candAZ] = resolveObstacleCollision(
          sim.x + perpX * 0.8,
          sim.z + perpZ * 0.8,
          bodyRadius
        );
        const [candBX, candBZ] = resolveObstacleCollision(
          sim.x - perpX * 0.8,
          sim.z - perpZ * 0.8,
          bodyRadius
        );
        const distA = Math.hypot(candAX - predPX, candAZ - predPZ);
        const distB = Math.hypot(candBX - predPX, candBZ - predPZ);
        sim.yieldSide = distA >= distB ? 1 : -1;
      }

      const closeness = THREE.MathUtils.clamp((1.98 - distToPlayer) / 1.35, 0.18, 1.0);
      const stepSpeed = 2.05 * closeness;
      const moveX = (perpX * sim.yieldSide * 0.88 - dirToPlayerX * 0.30) * stepSpeed * dt;
      const moveZ = (perpZ * sim.yieldSide * 0.88 - dirToPlayerZ * 0.30) * stepSpeed * dt;
      const [yieldX, yieldZ] = resolveObstacleCollision(sim.x + moveX, sim.z + moveZ, bodyRadius);
      sim.x = yieldX;
      sim.z = yieldZ;

      const politeAngle = Math.atan2(toPlayerX, toPlayerZ);
      sim.rotY += normalizeAngle(politeAngle - sim.rotY) * Math.min(1, dt * 5.2);
    } else if (distToPlayer > 2.25) {
      sim.yieldSide = 0;
    }

    // =========================================================================
    // C. LOCOMOTION (Angry Charge vs Scolding vs Waypoint Patrol)
    // =========================================================================
    const facePlayerYaw = Math.atan2(toPlayerX, toPlayerZ);

    if (isCarKnockdown || isCarDodging) {
      // Handled by vehicle collision / active dodge above
    } else if (isCombatMale && sim.combatPhase === 'angry_charge') {
      sim.rotY += normalizeAngle(facePlayerYaw - sim.rotY) * Math.min(1, dt * 12.0);
      // Charge angrily right up to striking range (~0.92m)
      if (distToPlayer > 0.94) {
        const chargeStep = 1.92 * dt;
        const [cx, cz] = resolveObstacleCollision(
          sim.x + dirToPlayerX * chargeStep,
          sim.z + dirToPlayerZ * chargeStep,
          bodyRadius
        );
        sim.x = cx;
        sim.z = cz;
      } else if (t - sim.lastSwingSoundAt > 1.35) {
        sim.lastSwingSoundAt = t;
        soundManager.playMaleAngryShout(index + Math.floor(t));
      }
    } else if (
      isCombatMale &&
      (sim.combatPhase === 'knockback' ||
        sim.combatPhase === 'getting_up' ||
        sim.combatPhase === 'stagger_sway')
    ) {
      sim.rotY += normalizeAngle(facePlayerYaw - sim.rotY) * Math.min(1, dt * 9.0);
    } else if (isScolding) {
      sim.rotY += normalizeAngle(facePlayerYaw - sim.rotY) * Math.min(1, dt * 11.5);
    } else if (!isYielding && (!isCombatMale || sim.combatPhase === 'patrol')) {
      if (t >= sim.pauseUntil) {
        const target = config.waypoints[sim.waypointIdx];
        const dxW = target[0] - sim.x;
        const dzW = target[1] - sim.z;
        const distW = Math.hypot(dxW, dzW);

        if (distW < 0.24) {
          sim.waypointIdx = (sim.waypointIdx + 1) % config.waypoints.length;
          sim.pauseUntil = t + config.pauseSeconds;
        } else {
          const desiredYaw = Math.atan2(dxW, dzW);
          sim.rotY += normalizeAngle(desiredYaw - sim.rotY) * Math.min(1, dt * 4.8);

          // Distant NPCs move slower ("di chuyển ít hơn")
          const speedMul = sim.isDistantLod ? 0.42 : 1.0;
          const step = config.walkSpeed * speedMul * dt;
          const nextX = sim.x + (dxW / distW) * step;
          const nextZ = sim.z + (dzW / distW) * step;
          const [resolvedX, resolvedZ] = resolveObstacleCollision(nextX, nextZ, bodyRadius);
          sim.x = resolvedX;
          sim.z = resolvedZ;
        }
      }
    }

    // 5. Gentle NPC-to-NPC separation (skipped when lying on floor)
    if (!isCombatMale || (sim.combatPhase !== 'floor_pain' && sim.combatPhase !== 'knockdown_initial')) {
      for (const [otherId, other] of LIVE_NPC_COLLIDERS.entries()) {
        if (otherId === config.id) continue;
        const sdx = sim.x - other.x;
        const sdz = sim.z - other.z;
        const minSep = bodyRadius + other.radius + 0.04;
        const dSq = sdx * sdx + sdz * sdz;
        if (dSq < minSep * minSep && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 0.55;
          const [sepX, sepZ] = resolveObstacleCollision(
            sim.x + (sdx / d) * push,
            sim.z + (sdz / d) * push,
            bodyRadius
          );
          sim.x = sepX;
          sim.z = sepZ;
        }
      }
    }

    // 5b. Strict Solid Vehicle Separation: upright NPCs can NEVER walk through or stand inside the Tucson!
    if (!isCarKnockdown) {
      const [carSafeX, carSafeZ] = resolveNpcAgainstCar(sim.x, sim.z, bodyRadius);
      if (carSafeX !== sim.x || carSafeZ !== sim.z) {
        const [wallSafeX, wallSafeZ] = resolveObstacleCollision(carSafeX, carSafeZ, bodyRadius);
        sim.x = wallSafeX;
        sim.z = wallSafeZ;
      }
    }

    // Sync live collider
    const liveEntry = LIVE_NPC_COLLIDERS.get(config.id);
    if (liveEntry) {
      liveEntry.x = sim.x;
      liveEntry.z = sim.z;
    }

    const actualMoveDist = Math.hypot(sim.x - prevX, sim.z - prevZ);
    const actualSpeed = dt > 1e-4 ? actualMoveDist / dt : 0;
    const isMoving = actualSpeed > 0.08;

    if (isMoving) {
      sim.walkCycle += dt * (4.6 + actualSpeed * 3.4);
    }

    // =========================================================================
    // D. FULL-BODY ARTICULATION (Combat Poses, Floor Pain Curl, Walking, Scold)
    // =========================================================================
    const phase = index * 1.43;
    let rootY = isMoving && !isScolding && !inCombat ? Math.abs(Math.sin(sim.walkCycle)) * 0.017 : 0;
    let rootPitch = 0;
    let rootRoll = 0;

    let torsoPitch = 0.02;
    let torsoYaw = 0;
    let torsoRoll = 0;
    let headPitch = 0.01;
    let headYaw = 0;
    let headRoll = 0;

    let armPitchL = 0.02;
    let armRollL = 0.09;
    let elbowPitchL = -0.16;

    let armPitchR = 0.02;
    let armRollR = -0.09;
    let elbowPitchR = -0.16;

    let legPitchL = 0;
    let legPitchR = 0;
    let calfPitchL = 0;
    let calfPitchR = 0;

    const holdsRightProp = Boolean(palette.propKind && palette.propKind !== 'none');
    const holdsLeftBag = palette.propKind === 'dual_bags';

    if (isCarKnockdown) {
      // Knocked sprawling onto the marble floor by the Hyundai Tucson (stays cleanly ON TOP of y=0!)
      const elapsed = t - sim.carKnockdownStartedAt;
      const dropEase = 1 - Math.pow(1 - THREE.MathUtils.clamp(elapsed / 0.24, 0, 1), 3);
      const writhe = Math.sin(elapsed * 6.8) * 0.06;
      rootY = THREE.MathUtils.lerp(0, 0.27, dropEase);
      rootRoll = sim.staggerDir * 1.46 * dropEase + writhe * 0.35;
      rootPitch = -0.06 * dropEase;
      torsoPitch = 0.42 + writhe * 0.5;
      headPitch = 0.28;
      armPitchL = -1.62;
      armRollL = -0.25;
      elbowPitchL = -1.65;
      armPitchR = -1.66;
      armRollR = 0.25;
      elbowPitchR = -1.68;
      legPitchL = -1.05 + writhe * 0.5;
      calfPitchL = 1.45;
      legPitchR = -0.88 - writhe * 0.4;
      calfPitchR = 1.32;
    } else if (isCombatMale && sim.combatPhase === 'knockback') {
      const u = THREE.MathUtils.clamp((t - sim.combatPhaseStartedAt) / 0.62, 0, 1);
      torsoPitch = -0.32 * Math.sin(u * Math.PI);
      torsoRoll = sim.staggerDir * 0.18 * Math.sin(u * Math.PI);
      headPitch = -0.22;
      armPitchL = -0.85;
      armRollL = 0.42;
      elbowPitchL = -0.35;
      armPitchR = -0.92;
      armRollR = -0.45;
      elbowPitchR = -0.35;
      legPitchL = -0.28;
      calfPitchL = 0.35;
      legPitchR = 0.24;
      calfPitchR = 0.18;
    } else if (isCombatMale && sim.combatPhase === 'knockdown_initial') {
      // Knocked flat backward cleanly ON TOP of the mall floor (raised rootY so back/shoulders/head never clip below y=0!)
      const u = THREE.MathUtils.clamp((t - sim.combatPhaseStartedAt) / 0.35, 0, 1);
      const fallEase = 1 - Math.pow(1 - u, 3);
      rootY = THREE.MathUtils.lerp(0, 0.28, fallEase);
      rootPitch = -1.34 * fallEase;
      rootRoll = sim.staggerDir * 0.16 * fallEase;
      torsoPitch = 0.22;
      headPitch = 0.34;
      armPitchL = -0.78;
      armRollL = 0.52;
      elbowPitchL = -0.45;
      armPitchR = -0.68;
      armRollR = -0.52;
      elbowPitchR = -0.50;
      legPitchL = -0.52;
      calfPitchL = 0.78;
      legPitchR = -0.32;
      calfPitchR = 0.52;
    } else if (
      isCombatMale &&
      (sim.combatPhase === 'getting_up' || sim.combatPhase === 'getting_up_calm')
    ) {
      const dur = sim.combatPhase === 'getting_up' ? 0.82 : 0.95;
      const u = THREE.MathUtils.clamp((t - sim.combatPhaseStartedAt) / dur, 0, 1);
      const rise = u * u * (3 - 2 * u);
      rootY = THREE.MathUtils.lerp(0.30, 0, rise);
      rootPitch = THREE.MathUtils.lerp(-0.90, 0, rise);
      rootRoll = THREE.MathUtils.lerp(sim.staggerDir * 0.42, 0, rise);
      torsoPitch = THREE.MathUtils.lerp(0.58, 0.12, rise);
      armPitchL = THREE.MathUtils.lerp(-1.05, -0.35, rise);
      armPitchR = THREE.MathUtils.lerp(-1.05, -0.35, rise);
      elbowPitchL = -0.45;
      elbowPitchR = -0.45;
      legPitchL = THREE.MathUtils.lerp(-0.85, -0.1, rise);
      calfPitchL = THREE.MathUtils.lerp(1.25, 0.15, rise);
      legPitchR = THREE.MathUtils.lerp(-0.55, 0.08, rise);
      calfPitchR = THREE.MathUtils.lerp(0.85, 0.1, rise);
    } else if (isCombatMale && sim.combatPhase === 'angry_charge') {
      // Aggressive charging & throwing angry punches/kicks toward the player!
      const s = Math.sin(sim.walkCycle * 1.15);
      const inStrikeDist = distToPlayer < 1.28;
      const swingCycle = Math.sin((t - sim.combatPhaseStartedAt) * 7.8);
      const kickPulse = Math.max(0, Math.sin((t - sim.combatPhaseStartedAt) * 3.9));

      if (inStrikeDist) {
        // Fighting stance throwing alternating furious punches & menacing front kicks
        torsoPitch = 0.16 + Math.abs(swingCycle) * 0.08;
        torsoYaw = swingCycle * 0.34;
        torsoRoll = -swingCycle * 0.08;
        headPitch = -0.06;
        headYaw = -swingCycle * 0.14;

        armPitchR = -1.42 - Math.max(0, swingCycle) * 0.35;
        armRollR = -0.14;
        elbowPitchR = -0.95 + Math.max(0, swingCycle) * 0.82;

        armPitchL = -1.28 - Math.max(0, -swingCycle) * 0.32;
        armRollL = 0.16;
        elbowPitchL = -0.98 + Math.max(0, -swingCycle) * 0.78;

        if (kickPulse > 0.78) {
          // Threatening angry kick swing
          legPitchR = -1.08 * ((kickPulse - 0.78) / 0.22);
          calfPitchR = 0.25;
          legPitchL = 0.12;
          calfPitchL = 0.15;
        } else {
          legPitchL = -0.18;
          calfPitchL = 0.26;
          legPitchR = 0.22;
          calfPitchR = 0.22;
        }
      } else {
        // Fast aggressive jog with raised clenched fists
        rootY = Math.abs(s) * 0.032;
        torsoPitch = 0.18;
        torsoYaw = -s * 0.14;
        legPitchL = s * 0.56;
        legPitchR = -s * 0.56;
        calfPitchL = Math.max(0, -Math.cos(sim.walkCycle * 1.15)) * 0.75 + 0.12;
        calfPitchR = Math.max(0, Math.cos(sim.walkCycle * 1.15)) * 0.75 + 0.12;

        armPitchL = -1.05 - s * 0.22;
        armRollL = 0.18;
        elbowPitchL = -1.15;
        armPitchR = -1.15 + s * 0.22;
        armRollR = -0.18;
        elbowPitchR = -1.18;
      }
    } else if (isCombatMale && sim.combatPhase === 'stagger_sway') {
      // Hit 1 or Hit 2: reels backward loạng choạng clutching HEAD ("ôm đầu") or STOMACH ("ôm bụng") in pain!
      const elapsed = t - sim.combatPhaseStartedAt;
      const sway = Math.sin(elapsed * 10.5) * Math.exp(-elapsed * 0.95);
      rootY = Math.abs(Math.sin(elapsed * 8.5)) * 0.022;

      if (sim.staggerReaction === 'stomach') {
        // Kicked in the stomach: stumbles backward, doubles forward clutching belly with BOTH hands ("ôm bụng đau đớn")
        torsoPitch = 0.42 + Math.sin(elapsed * 7.2) * 0.14;
        torsoRoll = sim.staggerDir * 0.22 + sway * 0.24;
        torsoYaw = sim.staggerDir * 0.18;
        headPitch = 0.34;
        headYaw = -sim.staggerDir * 0.16;
        headRoll = sim.staggerDir * 0.18;

        // Both forearms folded tightly across abdomen/stomach!
        armPitchL = -0.76;
        armRollL = -0.34;
        elbowPitchL = -1.48;

        armPitchR = -0.78;
        armRollR = 0.34;
        elbowPitchR = -1.52;
      } else {
        // Punched in the head/face: leans backward staggering loạng choạng with BOTH hands clutching head/temples ("ôm đầu")
        torsoPitch = -0.34 + Math.sin(elapsed * 6.5) * 0.16;
        torsoRoll = sim.staggerDir * 0.30 + sway * 0.28;
        torsoYaw = sim.staggerDir * 0.24;
        headPitch = -0.28;
        headYaw = -sim.staggerDir * 0.28;
        headRoll = sim.staggerDir * 0.22;

        // Both hands raised up clutching head/temples!
        armPitchL = -1.92 + sway * 0.14;
        armRollL = -0.24;
        elbowPitchL = -1.86;

        armPitchR = -1.96 - sway * 0.14;
        armRollR = 0.24;
        elbowPitchR = -1.88;
      }

      legPitchL = Math.sin(elapsed * 8.5) * 0.36 - 0.14;
      calfPitchL = 0.34;
      legPitchR = -Math.sin(elapsed * 8.5) * 0.36 + 0.14;
      calfPitchR = 0.38;
    } else if (isCombatMale && sim.combatPhase === 'floor_pain') {
      // 3rd Hit: Crashed cleanly ON TOP of the mall floor (rootY = 0.32m so body/head/shoulders NEVER sink under floor!),
      // curled up on his side, clutching his face with BOTH hands & trembling in pain!
      const elapsed = t - sim.combatPhaseStartedAt;
      const dropEase = 1 - Math.pow(1 - THREE.MathUtils.clamp(elapsed / 0.28, 0, 1), 3);
      const writhe = Math.sin(elapsed * 7.4) * 0.07;
      const tremble = Math.sin(elapsed * 22.0) * 0.025;

      rootY = THREE.MathUtils.lerp(0, 0.32, dropEase);
      rootRoll = sim.staggerDir * 1.44 * dropEase + writhe * 0.4;
      rootPitch = -0.05 * dropEase;

      // Curled fetal torso hunch ("co người đau đớn")
      torsoPitch = 0.54 + writhe * 0.55;
      torsoYaw = -sim.staggerDir * 0.20;
      torsoRoll = sim.staggerDir * 0.14 + tremble;

      // Head tucked downward trembling in agony
      headPitch = 0.32 + tremble * 1.3;
      headYaw = Math.sin(elapsed * 5.2) * 0.15;
      headRoll = sim.staggerDir * 0.12;

      // BOTH hands tightly clutching face ("ôm mặt")!
      armPitchL = -1.78 + tremble;
      armRollL = -0.30;
      elbowPitchL = -1.82;

      armPitchR = -1.82 - tremble;
      armRollR = 0.30;
      elbowPitchR = -1.85;

      // Both knees drawn tightly up toward chest in fetal pain curl!
      legPitchL = -1.32 + writhe * 0.7;
      calfPitchL = 1.72;
      legPitchR = -1.18 - writhe * 0.5;
      calfPitchR = 1.62;
    } else if (isScolding) {
      const sinceBump = t - sim.bumpAt;
      const stumbleJolt = sinceBump < 0.30 ? Math.sin((sinceBump / 0.30) * Math.PI) * 0.26 : 0;
      const scoldShake = Math.sin(t * 13.5);
      const fingerJab = Math.sin(t * 15.5);

      torsoPitch = 0.10 + stumbleJolt;
      torsoYaw = scoldShake * 0.06;
      torsoRoll = Math.cos(t * 7.0) * 0.03;

      headPitch = -0.04 + Math.abs(fingerJab) * 0.06;
      headYaw = scoldShake * 0.14;
      headRoll = Math.sin(t * 8.5) * 0.06;

      armPitchR = -1.36 + fingerJab * 0.12;
      armRollR = -0.06;
      elbowPitchR = -0.18 + fingerJab * 0.24;

      armPitchL = 0.14;
      armRollL = 0.46;
      elbowPitchL = -0.94;

      legPitchL = -0.08;
      calfPitchL = 0.12;
      legPitchR = 0.08;
      calfPitchR = 0.05;
    } else if (isPanicking) {
      // Panicked screaming sprint with raised flailing arms ("chạy tán loạn la hét")
      const s = Math.sin(sim.walkCycle * 1.45);
      const c = Math.cos(sim.walkCycle * 1.45);
      rootY = Math.abs(s) * 0.042;
      torsoPitch = 0.24;
      torsoYaw = -s * 0.14;
      torsoRoll = c * 0.08;
      headPitch = -0.10;
      headYaw = Math.sin(t * 9.5 + phase) * 0.26;
      headRoll = Math.cos(t * 8.2 + phase) * 0.12;

      armPitchL = -2.35 + s * 0.36;
      armRollL = 0.38 + Math.sin(t * 11 + phase) * 0.14;
      elbowPitchL = -0.75;
      armPitchR = -2.35 - s * 0.36;
      armRollR = -0.38 - Math.sin(t * 11 + phase) * 0.14;
      elbowPitchR = -0.75;

      legPitchL = s * 0.68;
      legPitchR = -s * 0.68;
      calfPitchL = Math.max(0, -c) * 0.92 + 0.14;
      calfPitchR = Math.max(0, c) * 0.92 + 0.14;
    } else if (isMoving) {
      const s = Math.sin(sim.walkCycle);
      const c = Math.cos(sim.walkCycle);

      legPitchL = s * 0.40;
      legPitchR = -s * 0.40;
      calfPitchL = Math.max(0, -c) * 0.56 + (s < 0 ? 0.08 : 0.02);
      calfPitchR = Math.max(0, c) * 0.56 + (s > 0 ? 0.08 : 0.02);

      torsoYaw = -s * 0.055;
      torsoRoll = c * 0.022;
      torsoPitch = isYielding ? 0.06 : 0.025;

      headYaw = isYielding ? 0 : Math.sin(t * 0.7 + phase) * 0.10;
      headPitch = isYielding ? 0.08 : 0.015;

      const isRightHandBag = palette.propKind === 'bag' || palette.propKind === 'dual_bags';
      const isPushingCart = palette.propKind === 'shopping_cart';
      const isHoldingBalloon = palette.propKind === 'balloon';

      if (isPushingCart) {
        armPitchL = -0.64;
        armRollL = 0.04;
        elbowPitchL = -0.34;
        armPitchR = -0.64;
        armRollR = -0.04;
        elbowPitchR = -0.34;
      } else {
        armPitchL = holdsLeftBag ? -s * 0.07 : -s * 0.30;
        elbowPitchL = holdsLeftBag ? -0.03 : -0.16 - Math.max(0, s) * 0.16;

        if (palette.propKind === 'rolling_basket') {
          armPitchR = 0.24 + s * 0.02;
          elbowPitchR = -0.14;
        } else if (isHoldingBalloon) {
          armPitchR = -0.52 + s * 0.04;
          elbowPitchR = -0.56;
        } else if (palette.propKind === 'basket') {
          armPitchR = -0.28 + s * 0.08;
          elbowPitchR = -0.52;
        } else if (isRightHandBag) {
          armPitchR = s * 0.07;
          elbowPitchR = -0.03;
        } else if (holdsRightProp) {
          armPitchR = -0.14 + s * 0.10;
          elbowPitchR = -0.34;
        } else {
          armPitchR = s * 0.30;
          elbowPitchR = -0.16 - Math.max(0, -s) * 0.16;
        }
      }
    } else {
      const isRightHandBag = palette.propKind === 'bag' || palette.propKind === 'dual_bags';
      const isPushingCart = palette.propKind === 'shopping_cart';
      const isHoldingBalloon = palette.propKind === 'balloon';
      torsoPitch = isYielding ? 0.07 : Math.sin(t * 1.9 + phase) * 0.02;
      torsoRoll = Math.sin(t * 1.1 + phase) * 0.025;
      headYaw = isYielding ? 0 : Math.sin(t * 0.85 + phase) * 0.22;
      headPitch = isYielding ? 0.09 : 0.02 + Math.sin(t * 1.3 + phase) * 0.03;

      if (isPushingCart) {
        armPitchL = -0.64;
        armRollL = 0.04;
        elbowPitchL = -0.34;
        armPitchR = -0.64;
        armRollR = -0.04;
        elbowPitchR = -0.34;
      } else {
        if (palette.propKind === 'rolling_basket') {
          armPitchR = 0.24;
          elbowPitchR = -0.14;
        } else if (isHoldingBalloon) {
          armPitchR = -0.52;
          elbowPitchR = -0.56;
        } else if (isRightHandBag) {
          armPitchR = 0.02;
          elbowPitchR = -0.03;
        } else if (holdsRightProp) {
          armPitchR = -0.16;
          elbowPitchR = palette.propKind === 'basket' ? -0.52 : -0.36;
        }
        if (holdsLeftBag) {
          armPitchL = 0.02;
          elbowPitchL = -0.03;
        }
      }
    }

    const k = inCombat || isScolding ? 13.0 : 8.5;
    grp.position.set(sim.x, THREE.MathUtils.damp(grp.position.y, rootY, k, dt), sim.z);
    grp.rotation.y = sim.rotY;
    grp.rotation.x = THREE.MathUtils.damp(grp.rotation.x, rootPitch, k, dt);
    grp.rotation.z = THREE.MathUtils.damp(grp.rotation.z, rootRoll, k, dt);

    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, torsoPitch, k, dt);
    rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, torsoYaw, k, dt);
    rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, torsoRoll, k, dt);

    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headPitch, k, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headYaw, k, dt);
    rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, headRoll, k, dt);

    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, armPitchL, k, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, armRollL, k, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, elbowPitchL, k, dt);
    }
    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, armPitchR, k, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, armRollR, k, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, elbowPitchR, k, dt);
    }
    if (rig.leftLeg && rig.leftCalf) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, legPitchL, k, dt);
      rig.leftCalf.rotation.x = THREE.MathUtils.damp(rig.leftCalf.rotation.x, calfPitchL, k, dt);
    }
    if (rig.rightLeg && rig.rightCalf) {
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, legPitchR, k, dt);
      rig.rightCalf.rotation.x = THREE.MathUtils.damp(rig.rightCalf.rotation.x, calfPitchR, k, dt);
    }

    // 7. Facial Expression & Natural Blinking
    if (rig.faceMat) {
      if (!isScolding && !inCombat && t >= sim.nextBlinkAt) {
        sim.blinkUntil = t + 0.14;
        sim.nextBlinkAt = t + 2.7 + (index % 3) * 0.85;
      }

      let desiredExpr: ChibiExpression = 'neutral';
      if (
        isCarKnockdown ||
        (isCombatMale &&
          (sim.combatPhase === 'floor_pain' ||
            sim.combatPhase === 'stagger_sway' ||
            sim.combatPhase === 'knockdown_initial'))
      ) {
        desiredExpr = 'pain';
      } else if (
        isScolding ||
        (isCombatMale &&
          (sim.combatPhase === 'angry_charge' ||
            sim.combatPhase === 'knockback' ||
            sim.combatPhase === 'getting_up'))
      ) {
        desiredExpr = 'angry';
      } else if (isPanicking) {
        desiredExpr = 'surprised';
      } else if (t < sim.blinkUntil) {
        desiredExpr = 'blink';
      } else if (isYielding) {
        desiredExpr = 'smile';
      } else if (Math.sin(t * 0.42 + phase) > 0.35) {
        desiredExpr = 'smile';
      }

      if (desiredExpr !== sim.appliedExpr) {
        sim.appliedExpr = desiredExpr;
        rig.faceMat.map = exprTextures[desiredExpr];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  return (
    <group
      ref={groupRef}
      name={`mall-shopper-${config.id}`}
      position={[initPos[0], 0, initPos[1]]}
      rotation={[0, initRotY, 0]}
    >
      <ChibiAvatar
        palette={palette}
        pose="standing"
        initialTexture={exprTextures.neutral}
        rigRefs={rigRefs}
      />
    </group>
  );
}

interface FamilyMemberSpec {
  id: string;
  /** Lateral offset (left/right) relative to family leader heading */
  offsetRight: number;
  /** Longitudinal offset (forward/back) relative to family leader heading */
  offsetForward: number;
  paletteOpts: Omit<ResolveChibiPaletteOptions, 'role'>;
}

interface FamilyGroupConfig {
  id: string;
  walkSpeed: number;
  pauseSeconds: number;
  waypoints: Array<[number, number]>;
  startWaypointIndex: number;
  members: FamilyMemberSpec[];
}

/**
 * 3 Cohesive Family NPC Groups strolling together through the Atrium & WinMart:
 * - Adults pushing floor-flush 3D supermarket shopping carts ("xe chở giỏ hàng")
 * - Partners carrying bright multi-brand, multi-size shopping bags
 * - Children walking happily alongside holding colorful floating helium balloons!
 */
const MALL_FAMILY_GROUPS: FamilyGroupConfig[] = [
  // Family 1: Central-West Atrium Promenade (Dad pushing shopping cart, Mom with bright bags, Daughter with cherry-red balloon)
  {
    id: 'family_atrium_promenade',
    walkSpeed: 0.78,
    pauseSeconds: 2.2,
    waypoints: [
      [-11.8, -12.6],
      [-11.8, 1.8],
      [-11.8, 12.6],
      [-4.2, 13.4],
      [-4.2, 7.6],
      [-11.8, 4.4],
      [-11.8, -7.8]
    ],
    startWaypointIndex: 0,
    members: [
      {
        id: 'fam1_dad_cart',
        offsetRight: 0,
        offsetForward: 0,
        paletteOpts: {
          seed: 7101,
          gender: 'male',
          outfitKindOverride: 'male_casual_shirt',
          topColorOverride: '#4d9ee8',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#c7b89c',
          shoeColorOverride: '#f4f4f2',
          propKind: 'shopping_cart'
        }
      },
      {
        id: 'fam1_mom_bags',
        offsetRight: 0.86,
        offsetForward: -0.08,
        paletteOpts: {
          seed: 7102,
          gender: 'female',
          hairStyle: 'long_straight',
          outfitKindOverride: 'wrap_dress',
          topColorOverride: '#ffe6ec',
          collarColorOverride: '#ffd0dc',
          ribbonColorOverride: '#ff7096',
          shoeColorOverride: '#f8f5f0',
          propKind: 'dual_bags'
        }
      },
      {
        id: 'fam1_daughter_balloon',
        offsetRight: 1.48,
        offsetForward: 0.24,
        paletteOpts: {
          seed: 7103,
          gender: 'female',
          isChild: true,
          hairStyle: 'ponytail_neat',
          topColorOverride: '#fff176',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#ff6f91',
          shoeColorOverride: '#ffffff',
          miniSkirt: true,
          propKind: 'balloon',
          balloonColor: '#ff3b5c'
        }
      }
    ]
  },
  // Family 2: WinMart Supermarket & Concourse (Mom pushing shopping cart, Dad with bright bags, 2 kids with sky-blue & yellow balloons)
  {
    id: 'family_winmart_shoppers',
    walkSpeed: 0.74,
    pauseSeconds: 2.5,
    waypoints: [
      [-1.4, 15.6 + ATRIUM_SHIFT_Z],
      [-1.4, 21.8 + ATRIUM_SHIFT_Z],
      [2.6, 21.8 + ATRIUM_SHIFT_Z],
      [2.6, 33.8 + ATRIUM_SHIFT_Z],
      [-5.4, 33.8 + ATRIUM_SHIFT_Z],
      [-5.4, 21.8 + ATRIUM_SHIFT_Z]
    ],
    startWaypointIndex: 0,
    members: [
      {
        id: 'fam2_mom_cart',
        offsetRight: 0,
        offsetForward: 0,
        paletteOpts: {
          seed: 7201,
          gender: 'female',
          hairStyle: 'half_up',
          outfitKindOverride: 'skirt_blouse',
          topColorOverride: '#ffffff',
          collarColorOverride: '#e3f4ec',
          bottomColorOverride: '#5cb896',
          shoeColorOverride: '#f5f5f2',
          propKind: 'shopping_cart'
        }
      },
      {
        id: 'fam2_dad_bags',
        offsetRight: -0.88,
        offsetForward: -0.10,
        paletteOpts: {
          seed: 7202,
          gender: 'male',
          outfitKindOverride: 'male_casual_shirt',
          topColorOverride: '#f8fafc',
          collarColorOverride: '#dbeafe',
          bottomColorOverride: '#3b4e6b',
          shoeColorOverride: '#f0f2f5',
          propKind: 'dual_bags'
        }
      },
      {
        id: 'fam2_son_balloon',
        offsetRight: 0.82,
        offsetForward: 0.30,
        paletteOpts: {
          seed: 7203,
          gender: 'male',
          isChild: true,
          topColorOverride: '#38bdf8',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#334155',
          shoeColorOverride: '#ffffff',
          shortsBottom: true,
          propKind: 'balloon',
          balloonColor: '#29c5ff'
        }
      },
      {
        id: 'fam2_girl_balloon',
        offsetRight: -1.46,
        offsetForward: 0.16,
        paletteOpts: {
          seed: 7204,
          gender: 'female',
          isChild: true,
          hairStyle: 'shoulder_layered',
          topColorOverride: '#ffb3d9',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#ffffff',
          shoeColorOverride: '#ffd166',
          miniSkirt: true,
          propKind: 'balloon',
          balloonColor: '#ffd629'
        }
      }
    ]
  },
  // Family 3: East Promenade & Atrium Loop (Dad pushing shopping cart, Mom with bright boutique bags, Son with mint balloon)
  {
    id: 'family_east_concourse',
    walkSpeed: 0.76,
    pauseSeconds: 2.3,
    waypoints: [
      [11.2, 13.8],
      [11.2, 3.2],
      [11.2, -9.8],
      [4.2, -13.8],
      [-5.2, -13.8],
      [5.4, -12.8],
      [11.2, -5.2]
    ],
    startWaypointIndex: 0,
    members: [
      {
        id: 'fam3_dad_cart',
        offsetRight: 0,
        offsetForward: 0,
        paletteOpts: {
          seed: 7301,
          gender: 'male',
          outfitKindOverride: 'male_casual_shirt',
          topColorOverride: '#e8f5e9',
          collarColorOverride: '#c8e6c9',
          bottomColorOverride: '#526070',
          shoeColorOverride: '#f8fafc',
          propKind: 'shopping_cart'
        }
      },
      {
        id: 'fam3_mom_bags',
        offsetRight: -0.86,
        offsetForward: -0.06,
        paletteOpts: {
          seed: 7302,
          gender: 'female',
          hairStyle: 'side_lob',
          outfitKindOverride: 'wide_trousers',
          topColorOverride: '#fff3c4',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#64748b',
          shoeColorOverride: '#f4f0e8',
          propKind: 'dual_bags'
        }
      },
      {
        id: 'fam3_boy_balloon',
        offsetRight: 0.84,
        offsetForward: 0.22,
        paletteOpts: {
          seed: 7303,
          gender: 'male',
          isChild: true,
          topColorOverride: '#ff7043',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#3b82f6',
          shoeColorOverride: '#ffffff',
          shortsBottom: true,
          propKind: 'balloon',
          balloonColor: '#2ee69d'
        }
      }
    ]
  }
];

interface SharedFamilyLeaderState {
  x: number;
  z: number;
  rotY: number;
  waypointIdx: number;
  pauseUntil: number;
  isMoving: boolean;
  walkCycle: number;
}

function FamilyMemberInstance({
  member,
  leaderRef,
  memberIndex
}: {
  member: FamilyMemberSpec;
  leaderRef: React.MutableRefObject<SharedFamilyLeaderState>;
  memberIndex: number;
}) {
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
      resolveChibiPalette({
        role: 'customer',
        ...member.paletteOpts
      }),
    [member]
  );

  const exprTextures = useChibiExpressionTextures(palette);
  const bodyRadius = palette.isChild ? 0.22 : 0.29;
  const phase = memberIndex * 1.15;

  const initLeader = leaderRef.current;
  const initFwdX = Math.sin(initLeader.rotY);
  const initFwdZ = Math.cos(initLeader.rotY);
  const initRightX = Math.cos(initLeader.rotY);
  const initRightZ = -Math.sin(initLeader.rotY);
  const initX = initLeader.x + initRightX * member.offsetRight + initFwdX * member.offsetForward;
  const initZ = initLeader.z + initRightZ * member.offsetRight + initFwdZ * member.offsetForward;

  const simRef = useRef({
    x: initX,
    z: initZ,
    rotY: initLeader.rotY,
    carDodgeSide: 0 as -1 | 0 | 1,
    walkCycle: memberIndex * 0.7,
    nextBlinkAt: 2.2 + memberIndex * 0.65,
    blinkUntil: 0,
    appliedExpr: 'smile' as ChibiExpression
  });

  useEffect(() => {
    const id = member.id;
    LIVE_NPC_COLLIDERS.set(id, { x: initX, z: initZ, radius: bodyRadius, isStaff: false });
    return () => {
      LIVE_NPC_COLLIDERS.delete(id);
    };
  }, [member.id, initX, initZ, bodyRadius]);

  useFrame((state, rawDelta) => {
    const grp = groupRef.current;
    const rig = rigRefs.current;
    if (!grp || !rig.torso || !rig.head) return;

    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const sim = simRef.current;
    const leader = leaderRef.current;

    const fwdX = Math.sin(leader.rotY);
    const fwdZ = Math.cos(leader.rotY);
    const rightX = Math.cos(leader.rotY);
    const rightZ = -Math.sin(leader.rotY);
    const targetX = leader.x + rightX * member.offsetRight + fwdX * member.offsetForward;
    const targetZ = leader.z + rightZ * member.offsetRight + fwdZ * member.offsetForward;

    // Agile car dodge so the Hyundai Tucson can NEVER hit any family member
    const dodge = computeNpcAgileCarDodge(
      sim.x,
      sim.z,
      bodyRadius,
      sim.carDodgeSide,
      dt,
      resolveObstacleCollision
    );
    let stepMove = 0;

    if (dodge.dodging) {
      sim.carDodgeSide = dodge.side > 0 ? 1 : dodge.side < 0 ? -1 : 0;
      stepMove = Math.hypot(dodge.x - sim.x, dodge.z - sim.z);
      sim.x = dodge.x;
      sim.z = dodge.z;
      sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(dodge.yaw - sim.rotY) * Math.min(1, dt * 14));
    } else {
      const dx = targetX - sim.x;
      const dz = targetZ - sim.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.04) {
        const catchupSpeed = Math.min(2.6, Math.max(0.85, dist * 2.4));
        const move = Math.min(dist, catchupSpeed * dt);
        const nx = sim.x + (dx / dist) * move;
        const nz = sim.z + (dz / dist) * move;
        const [rx, rz] = resolveObstacleCollision(nx, nz, bodyRadius);
        const [cx, cz] = resolveNpcAgainstCar(rx, rz, bodyRadius);
        stepMove = Math.hypot(cx - sim.x, cz - sim.z);
        sim.x = cx;
        sim.z = cz;
      }
      const desiredYaw = dist > 0.55 ? Math.atan2(dx, dz) : leader.rotY;
      sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(desiredYaw - sim.rotY) * Math.min(1, dt * 6.5));
    }

    const col = LIVE_NPC_COLLIDERS.get(member.id);
    if (col) {
      col.x = sim.x;
      col.z = sim.z;
    }

    const isMoving = stepMove > 0.0025;
    if (isMoving) {
      sim.walkCycle += (stepMove / Math.max(dt, 1e-4)) * dt * (palette.isChild ? 5.6 : 4.2);
    }

    const s = Math.sin(sim.walkCycle);
    const c = Math.cos(sim.walkCycle);
    const isPushingCart = palette.propKind === 'shopping_cart';
    const isHoldingBalloon = palette.propKind === 'balloon';
    const isDualBags = palette.propKind === 'dual_bags';

    let legPitchL = 0;
    let legPitchR = 0;
    let calfPitchL = 0;
    let calfPitchR = 0;
    let torsoPitch = 0.02;
    let torsoYaw = 0;
    let torsoRoll = 0;
    let headPitch = 0.01;
    let headYaw = Math.sin(t * 0.7 + phase) * 0.14;
    let armPitchL = 0.02;
    let armRollL = 0.09;
    let elbowPitchL = -0.14;
    let armPitchR = 0.02;
    let armRollR = -0.09;
    let elbowPitchR = -0.14;

    if (isMoving) {
      legPitchL = s * 0.38;
      legPitchR = -s * 0.38;
      calfPitchL = Math.max(0, -c) * 0.54 + (s < 0 ? 0.07 : 0.02);
      calfPitchR = Math.max(0, c) * 0.54 + (s > 0 ? 0.07 : 0.02);
      torsoYaw = -s * 0.045;
      torsoRoll = c * 0.02;
      torsoPitch = isPushingCart ? 0.045 : 0.025;
    } else {
      torsoPitch = Math.sin(t * 1.8 + phase) * 0.018;
      torsoRoll = Math.sin(t * 1.1 + phase) * 0.02;
    }

    if (isPushingCart) {
      armPitchL = -0.64;
      armRollL = 0.04;
      elbowPitchL = -0.34;
      armPitchR = -0.64;
      armRollR = -0.04;
      elbowPitchR = -0.34;
    } else if (isHoldingBalloon) {
      armPitchR = -0.52 + (isMoving ? s * 0.04 : Math.sin(t * 1.6 + phase) * 0.03);
      elbowPitchR = -0.56;
      armPitchL = isMoving ? -s * 0.32 : 0.04;
      elbowPitchL = isMoving ? -0.18 : -0.12;
    } else if (isDualBags) {
      armPitchL = isMoving ? -s * 0.07 : 0.02;
      elbowPitchL = -0.03;
      armPitchR = isMoving ? s * 0.07 : 0.02;
      elbowPitchR = -0.03;
    }

    const k = 8.5;
    grp.position.set(sim.x, 0, sim.z);
    grp.rotation.y = sim.rotY;

    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, torsoPitch, k, dt);
    rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, torsoYaw, k, dt);
    rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, torsoRoll, k, dt);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headPitch, k, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headYaw, k, dt);

    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, armPitchL, k, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, armRollL, k, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, elbowPitchL, k, dt);
    }
    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, armPitchR, k, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, armRollR, k, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, elbowPitchR, k, dt);
    }
    if (rig.leftLeg && rig.leftCalf) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, legPitchL, k, dt);
      rig.leftCalf.rotation.x = THREE.MathUtils.damp(rig.leftCalf.rotation.x, calfPitchL, k, dt);
    }
    if (rig.rightLeg && rig.rightCalf) {
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, legPitchR, k, dt);
      rig.rightCalf.rotation.x = THREE.MathUtils.damp(rig.rightCalf.rotation.x, calfPitchR, k, dt);
    }

    if (rig.faceMat) {
      if (t >= sim.nextBlinkAt) {
        sim.blinkUntil = t + 0.14;
        sim.nextBlinkAt = t + 2.8 + (memberIndex % 3) * 0.75;
      }
      const desiredExpr: ChibiExpression = dodge.dodging
        ? 'surprised'
        : t < sim.blinkUntil
          ? 'blink'
          : 'smile';
      if (desiredExpr !== sim.appliedExpr) {
        sim.appliedExpr = desiredExpr;
        rig.faceMat.map = exprTextures[desiredExpr];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  return (
    <group
      ref={groupRef}
      name={`mall-family-${member.id}`}
      position={[initX, 0, initZ]}
      rotation={[0, initLeader.rotY, 0]}
    >
      <ChibiAvatar
        palette={palette}
        pose="standing"
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />
    </group>
  );
}

function FamilyGroupController({ group }: { group: FamilyGroupConfig }) {
  const startIdx = group.startWaypointIndex % group.waypoints.length;
  const nextIdx = (startIdx + 1) % group.waypoints.length;
  const initPos = group.waypoints[startIdx];
  const nextPos = group.waypoints[nextIdx];
  const initRotY = Math.atan2(nextPos[0] - initPos[0], nextPos[1] - initPos[1]);

  const leaderRef = useRef<SharedFamilyLeaderState>({
    x: initPos[0],
    z: initPos[1],
    rotY: initRotY,
    waypointIdx: nextIdx,
    pauseUntil: 0,
    isMoving: true,
    walkCycle: 0
  });

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const leader = leaderRef.current;

    if (t < leader.pauseUntil) {
      leader.isMoving = false;
      return;
    }

    const wp = group.waypoints[leader.waypointIdx];
    const dx = wp[0] - leader.x;
    const dz = wp[1] - leader.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.35) {
      leader.waypointIdx = (leader.waypointIdx + 1) % group.waypoints.length;
      leader.pauseUntil = t + group.pauseSeconds;
      leader.isMoving = false;
      return;
    }

    const step = Math.min(dist, group.walkSpeed * dt);
    const nx = leader.x + (dx / dist) * step;
    const nz = leader.z + (dz / dist) * step;
    const [sx, sz] = resolveObstacleCollision(nx, nz, 0.34);
    leader.x = sx;
    leader.z = sz;
    leader.isMoving = true;

    const targetYaw = Math.atan2(dx, dz);
    leader.rotY = normalizeAngle(leader.rotY + normalizeAngle(targetYaw - leader.rotY) * Math.min(1, dt * 4.5));
  });

  return (
    <group name={`family-group-${group.id}`}>
      {group.members.map((member, mIdx) => (
        <FamilyMemberInstance
          key={member.id}
          member={member}
          leaderRef={leaderRef}
          memberIndex={mIdx}
        />
      ))}
    </group>
  );
}

export function NpcCharacters() {
  useEffect(() => {
    const staffColliders: Array<[string, number, number]> = [
      ['winmart_cashier_1', -4.07, 12.95 + ATRIUM_SHIFT_Z],
      ['winmart_cashier_2', -0.62, 12.95 + ATRIUM_SHIFT_Z],
      ['winmart_cashier_3', 2.83, 12.95 + ATRIUM_SHIFT_Z],
      ['winmart_security_guard', 5.35, 13.05 + ATRIUM_SHIFT_Z]
    ];
    for (const [id, cx, cz] of staffColliders) {
      LIVE_NPC_COLLIDERS.set(id, { x: cx, z: cz, radius: 0.32, isStaff: true });
    }
    return () => {
      for (const [id] of staffColliders) {
        LIVE_NPC_COLLIDERS.delete(id);
      }
    };
  }, []);

  useFrame((_, rawDelta) => {
    const [px, , pz] = useGameStore.getState().playerPosition;
    const dt = Math.max(rawDelta, 1e-4);
    if (!_playerMotion.initialized) {
      _playerMotion.x = px;
      _playerMotion.z = pz;
      _playerMotion.vx = 0;
      _playerMotion.vz = 0;
      _playerMotion.speed = 0;
      _playerMotion.initialized = true;
      return;
    }
    const vx = (px - _playerMotion.x) / dt;
    const vz = (pz - _playerMotion.z) / dt;
    _playerMotion.vx = _playerMotion.vx * 0.45 + vx * 0.55;
    _playerMotion.vz = _playerMotion.vz * 0.45 + vz * 0.55;
    _playerMotion.speed = Math.hypot(_playerMotion.vx, _playerMotion.vz);
    _playerMotion.x = px;
    _playerMotion.z = pz;
  });

  return (
    <group name="aeonMallPatrollingShoppers">
      {MALL_PATROL_SHOPPERS.map((shopper, idx) => (
        <PatrollingShopperInstance key={shopper.id} config={shopper} index={idx} />
      ))}
      {MALL_FAMILY_GROUPS.map((family) => (
        <FamilyGroupController key={family.id} group={family} />
      ))}
    </group>
  );
}
