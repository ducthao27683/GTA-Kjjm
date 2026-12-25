import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { isNpcSuppressedAt } from './mallLayout';
import { BlenderVrmNpcModel, type NpcHeldPropKind, type VrmNpcAnimationMode } from './BlenderVrmNpcModel';
import { pickZoneNpcGlbUrl } from './npcGlbPool';
import { resolveStaffPostureForShop } from './npcPostureRules';

/**
 * ZERO PROCEDURAL CODE NPCs:
 * All legacy procedural geometry/canvas NPC builders have been removed.
 * Every NPC across the mall now renders a real Draco-compressed Blender `.glb` model
 * chosen from the active Shop/Zone's 10-model random pool (`public/models/npcs/*.glb`).
 */

export type ChibiExpression =
  | 'neutral'
  | 'smile'
  | 'blink'
  | 'surprised'
  | 'thinking'
  | 'happy'
  | 'angry'
  | 'pain';

export type ChibiHairVariant =
  | 'long_straight'
  | 'ponytail_neat'
  | 'shoulder_layered'
  | 'low_bun'
  | 'side_lob'
  | 'half_up'
  | 'twin_buns'
  | 'short_male';

export type HumanOutfitKind =
  | 'skirt_blouse'
  | 'wide_trousers'
  | 'wrap_dress'
  | 'pleated_midi'
  | 'barista_apron'
  | 'winmart_cashier'
  | 'security_guard'
  | 'male_casual_shirt'
  | 'trench_coat'
  | 'streetwear_oversize'
  | 'child_casual'
  | 'ao_dai_red_gold';

export type NpcPropKind =
  | 'none'
  | 'bag'
  | 'dual_bags'
  | 'cup'
  | 'cup_tray'
  | 'basket'
  | 'rolling_basket'
  | 'shopping_cart'
  | 'balloon'
  | 'scanner'
  | 'cane';

export type ShirtGraphicKind = 'none' | 'drew_smiley' | 'french_text' | 'stripes';

export interface ChibiPalette {
  role?: 'staff' | 'customer';
  gender: 'female' | 'male';
  seed?: number;
  zoneKey?: string;
  isChild?: boolean;
  isElderly?: boolean;
  isPregnant?: boolean;
  isWheelchair?: boolean;
  skin: string;
  hair: string;
  eyeColor: string;
  lipColor: string;
  topColor: string;
  collarColor: string;
  ribbonColor: string;
  skirtColor: string;
  skirtTrimColor: string;
  shoeColor: string;
  hairStyle: ChibiHairVariant;
  outfitKind: HumanOutfitKind;
  heightScale: number;
  shoulderScale: number;
  bustScale: number;
  waistScale: number;
  hipScale: number;
  propKind?: NpcPropKind;
  secondaryBagColor?: string;
  bagSeed?: number;
  balloonColor?: string;
  wearMask?: boolean;
  maskColor?: string;
  wearSunglasses?: boolean;
  wearGlasses?: boolean;
  wearBackpack?: boolean;
  backpackColor?: string;
  graphicBadge?: ShirtGraphicKind;
  shortsBottom?: boolean;
  shortShorts?: boolean;
  miniSkirt?: boolean;
  wearHighHeels?: boolean;
  formalLeatherShoes?: boolean;
  wearNecktie?: boolean;
}

export interface ChibiRigRefs {
  torso: THREE.Group | null;
  head: THREE.Group | null;
  leftArm: THREE.Group | null;
  leftForearm: THREE.Group | null;
  rightArm: THREE.Group | null;
  rightForearm: THREE.Group | null;
  leftLeg: THREE.Group | null;
  leftCalf: THREE.Group | null;
  rightLeg: THREE.Group | null;
  rightCalf: THREE.Group | null;
  faceMat: THREE.MeshStandardMaterial | null;
}

export interface ResolveChibiPaletteOptions {
  seed: number;
  role: 'staff' | 'customer';
  gender?: 'female' | 'male';
  isChild?: boolean;
  isElderly?: boolean;
  isPregnant?: boolean;
  isWheelchair?: boolean;
  shopId?: string;
  hairStyle?: string;
  propKind?: NpcPropKind;
  outfitKindOverride?: HumanOutfitKind;
  topColorOverride?: string;
  collarColorOverride?: string;
  ribbonColorOverride?: string;
  bottomColorOverride?: string;
  shoeColorOverride?: string;
  secondaryBagColor?: string;
  balloonColor?: string;
  wearMask?: boolean;
  maskColor?: string;
  wearSunglasses?: boolean;
  wearGlasses?: boolean;
  wearBackpack?: boolean;
  backpackColor?: string;
  graphicBadge?: ShirtGraphicKind;
  shortsBottom?: boolean;
  shortShorts?: boolean;
  miniSkirt?: boolean;
  wearHighHeels?: boolean;
  formalLeatherShoes?: boolean;
  wearNecktie?: boolean;
}

/** Lightweight metadata resolver (no procedural geometry/color tables needed — models come from `.glb`). */
export function resolveChibiPalette(opts: ResolveChibiPaletteOptions): ChibiPalette {
  const gender: 'female' | 'male' =
    opts.gender ?? (opts.hairStyle === 'short_male' ? 'male' : 'female');
  return {
    role: opts.role,
    gender,
    seed: opts.seed,
    zoneKey: opts.shopId || 'mall-global',
    isChild: Boolean(opts.isChild),
    isElderly: Boolean(opts.isElderly),
    isPregnant: Boolean(opts.isPregnant),
    isWheelchair: Boolean(opts.isWheelchair),
    skin: '#f3d2be',
    hair: '#2b1e19',
    eyeColor: '#3a241b',
    lipColor: '#d1686e',
    topColor: opts.topColorOverride ?? '#f8fafc',
    collarColor: opts.collarColorOverride ?? '#ffffff',
    ribbonColor: opts.ribbonColorOverride ?? '#e11d48',
    skirtColor: opts.bottomColorOverride ?? '#1e293b',
    skirtTrimColor: '#e2e8f0',
    shoeColor: opts.shoeColorOverride ?? '#1f2937',
    hairStyle: (opts.hairStyle as ChibiHairVariant) || (gender === 'male' ? 'short_male' : 'long_straight'),
    outfitKind: opts.outfitKindOverride ?? (gender === 'male' ? 'male_casual_shirt' : 'skirt_blouse'),
    heightScale: opts.isChild ? 0.72 : 1.0,
    shoulderScale: 1.0,
    bustScale: 1.0,
    waistScale: 1.0,
    hipScale: 1.0,
    propKind: opts.propKind ?? 'none'
  };
}

let _dummyFaceTex: THREE.CanvasTexture | null = null;
function getSharedNoopTexture(): THREE.CanvasTexture {
  if (!_dummyFaceTex) {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    _dummyFaceTex = new THREE.CanvasTexture(c);
  }
  return _dummyFaceTex;
}

/** Zero-cost compatibility stub: GLB NPCs use their own Blender PBR facial textures & eye-blink rigs. */
export function useChibiExpressionTextures(_palette: ChibiPalette): Record<ChibiExpression, THREE.CanvasTexture> {
  return useMemo(() => {
    const tex = getSharedNoopTexture();
    return {
      neutral: tex,
      smile: tex,
      blink: tex,
      surprised: tex,
      thinking: tex,
      happy: tex,
      angry: tex,
      pain: tex
    };
  }, []);
}

function mapPropToHeldKind(prop?: NpcPropKind): NpcHeldPropKind {
  if (!prop || prop === 'none') return 'none';
  if (prop === 'shopping_cart') return 'shopping_cart';
  if (prop === 'rolling_basket') return 'rolling_basket';
  if (prop === 'bag') return 'bag';
  if (prop === 'dual_bags') return 'dual_bags';
  if (prop === 'cup_tray') return 'serving_tray';
  if (prop === 'cup') return 'drink';
  if (prop === 'basket') return 'box';
  return 'phone';
}

export function ChibiAvatar({
  palette,
  pose = 'standing',
  seatHeight = 0.465,
  seatedAtTable = false,
  isStaff = false,
  rigRefs
}: {
  palette: ChibiPalette;
  pose?: 'standing' | 'seated';
  seatHeight?: number;
  seatedAtTable?: boolean;
  isStaff?: boolean;
  initialTexture?: THREE.Texture;
  rigRefs?: React.MutableRefObject<ChibiRigRefs>;
}) {
  // Populate lightweight compatibility proxy refs immediately so ALL parent patrol/roaming
  // controllers (NpcCharacters, ShopStaffNpc, Atrium, WinMart, Highlands, Bakery) never bail
  // on `!rig.torso || !rig.head` and freely walk wide patrol loops across the entire mall!
  const proxyRig = useMemo<ChibiRigRefs>(
    () => ({
      torso: new THREE.Group(),
      head: new THREE.Group(),
      leftArm: new THREE.Group(),
      leftForearm: new THREE.Group(),
      rightArm: new THREE.Group(),
      rightForearm: new THREE.Group(),
      leftLeg: new THREE.Group(),
      leftCalf: new THREE.Group(),
      rightLeg: new THREE.Group(),
      rightCalf: new THREE.Group(),
      faceMat: new THREE.MeshStandardMaterial()
    }),
    []
  );
  if (rigRefs && !rigRefs.current.torso) {
    rigRefs.current = proxyRig;
  }
  useEffect(() => {
    if (rigRefs) {
      rigRefs.current = proxyRig;
    }
    return () => {
      proxyRig.faceMat?.dispose();
    };
  }, [rigRefs, proxyRig]);
  const isCarActive = useGameStore((s) => s.carBoardingState !== 'outside');
  const isAnyMirrorActive = useGameStore((s) => s.isMirrorMode || s.isSportMirrorMode);
  const mirrorShopId = useGameStore((s) => s.mirrorShopId);

  const wrapperRef = useRef<THREE.Group>(null);
  const worldPosTmpRef = useRef(new THREE.Vector3());
  const prevWorldPosRef = useRef<{ x: number; z: number; init: boolean }>({ x: 0, z: 0, init: false });
  const walkWeightRef = useRef(0);
  const walkPhaseRef = useRef(0);
  const mirrorCheckAccumRef = useRef(0);

  const isSecurityGuard = palette.outfitKind === 'security_guard';
  const seed = palette.seed ?? Math.abs(palette.topColor.charCodeAt(1) * 31 + palette.skirtColor.charCodeAt(1) * 17);
  const zoneKey = palette.zoneKey || 'mall-global';

  const glbUrl = useMemo(
    () => pickZoneNpcGlbUrl(zoneKey, seed, palette.gender, isSecurityGuard),
    [zoneKey, seed, palette.gender, isSecurityGuard]
  );

  const mode: VrmNpcAnimationMode = useMemo(() => {
    // ONLY use seated posture when actually seated on a real physical chair/bench/stool (`pose === 'seated'`)!
    if (pose === 'seated') {
      return seatedAtTable ? 'seated_table' : 'seated_bench';
    }
    if (isSecurityGuard) return 'guard';
    if (palette.zoneKey?.includes('gangster')) return 'gangster';
    if (palette.propKind === 'shopping_cart') return 'push_cart';
    if (palette.propKind === 'rolling_basket') return 'pull_basket';
    if (palette.propKind === 'bag' || palette.propKind === 'dual_bags') return 'carry_bags';
    if (palette.propKind === 'cup_tray') return 'server_tray';
    if (isStaff || palette.role === 'staff') return resolveStaffPostureForShop(palette.zoneKey);
    return 'standing';
  }, [pose, seatedAtTable, isSecurityGuard, palette.zoneKey, palette.propKind, isStaff, palette.role]);

  const heldProp = useMemo(() => {
    const mapped = mapPropToHeldKind(palette.propKind);
    if (mapped !== 'none') return mapped;
    if (pose === 'seated') {
      if (seatedAtTable) {
        const zk = (palette.zoneKey || '').toLowerCase();
        if (zk.includes('bbq') || zk.includes('hotpot') || zk.includes('restaurant') || zk.includes('food')) {
          return seed % 3 === 0 ? 'drink' : 'chopsticks_bowl';
        }
        return seed % 2 === 0 ? 'drink' : 'phone';
      }
      return 'phone';
    }
    return 'none';
  }, [palette.propKind, pose, seatedAtTable, palette.zoneKey, seed]);
  const scale = palette.isChild ? 0.72 : 1.0;

  useEffect(() => {
    const grp = wrapperRef.current;
    if (!grp) return;
    if (isCarActive) {
      grp.visible = false;
      return;
    }
    if (!isAnyMirrorActive) {
      grp.visible = true;
    }
  }, [isCarActive, isAnyMirrorActive]);

  // Automatically detect parent movement to drive natural walking animation + hide near active mirrors
  useFrame((_, rawDelta) => {
    const grp = wrapperRef.current;
    if (!grp) return;
    if (isCarActive) {
      grp.visible = false;
      return;
    }
    const dt = Math.min(rawDelta, 0.08);
    if (pose === 'standing') {
      grp.getWorldPosition(worldPosTmpRef.current);
      const prev = prevWorldPosRef.current;
      if (prev.init) {
        const moveDist = Math.hypot(worldPosTmpRef.current.x - prev.x, worldPosTmpRef.current.z - prev.z);
        const speed = dt > 1e-4 ? moveDist / dt : 0;
        const targetW = speed > 0.08 ? Math.min(1, speed / 0.72) : 0;
        walkWeightRef.current += (targetW - walkWeightRef.current) * Math.min(1, dt * 12);
        if (walkWeightRef.current > 0.02) {
          walkPhaseRef.current += dt * Math.max(5.0, speed * 6.4) * walkWeightRef.current;
        }
      } else {
        prev.init = true;
      }
      prev.x = worldPosTmpRef.current.x;
      prev.z = worldPosTmpRef.current.z;
    } else {
      walkWeightRef.current = 0;
    }

    if (isAnyMirrorActive) {
      mirrorCheckAccumRef.current += dt;
      if (mirrorCheckAccumRef.current >= 0.18) {
        mirrorCheckAccumRef.current = 0;
        grp.getWorldPosition(worldPosTmpRef.current);
        grp.visible = !isNpcSuppressedAt(worldPosTmpRef.current.x, worldPosTmpRef.current.z, mirrorShopId);
      }
    } else if (!grp.visible) {
      grp.visible = true;
    }
  });

  return (
    <group ref={wrapperRef} name="glb-npc-avatar" scale={scale}>
      <BlenderVrmNpcModel
        url={glbUrl}
        mode={mode}
        seed={seed}
        seatHeight={seatHeight}
        heldProp={heldProp}
        bagColor={palette.ribbonColor || '#e11d48'}
        secondaryBagColor={palette.secondaryBagColor || '#0284c7'}
        loadDist={22}
        walkWeightRef={walkWeightRef}
        walkPhaseRef={walkPhaseRef}
      />
    </group>
  );
}
