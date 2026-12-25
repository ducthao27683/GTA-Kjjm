import * as THREE from 'three';

/**
 * ============================================================================
 * STANDARDIZED NPC RIG / BONE / BODY / HEAD / HAND / FOOT POSTURE ENGINE
 * ============================================================================
 * Defines biomechanically calibrated VRM humanoid bone rules (in radians, XYZ)
 * for every mall NPC role and interactive situation:
 *   - Hall/Corridor roaming, quick sidestep dodge, and vehicle panic flee
 *   - Shop Staff roles: bow greeting, product presentation, tray serving,
 *     barista drink crafting, cashier POS checkout, and security guard patrol
 *   - Seated poses: fountain/hall bench, cafe/restaurant tabletop dining,
 *     and Game Center arcade stool (joystick + fire button)
 *   - Carried/pushed props: single/dual shopping bags, loaded shopping cart,
 *     loaded rolling basket, serving tray, phone, drink cup, and gift box
 */

export type NpcPostureMode =
  | 'standing'
  | 'cashier'
  | 'barista'
  | 'server_tray'
  | 'sales_present'
  | 'guard'
  | 'gangster'
  | 'seated_bench'
  | 'seated_table'
  | 'seated_arcade'
  | 'wash_hands'
  | 'push_cart'
  | 'pull_basket'
  | 'carry_bags'
  | 'panic_flee';

/**
 * 2-Tier NPC Rigging Strategy:
 * - 'basic': Minimal 16-bone core body rig (Hips, Spine, Chest, Head, L/R Upper+Lower Arms/Legs, Feet, static Hand sockets).
 *   Used for basic mall shoppers walking, standing, sitting — skips 30 finger bones, clavicles, neck, eyes & secondary cloth/hair bones!
 * - 'specialist': Full articulated 55+ bone rig (adds Clavicles/Shoulders, UpperChest, Neck, Eyes, Wrists, all 30 Finger bones,
 *   and secondary hair/coat/tie dynamics) for Sales, Cashier, Barista, Server, Security Guard, and Gangster roles!
 */
export type NpcRigTier = 'basic' | 'specialist';

export const BASIC_MINIMAL_BONE_NAMES: ReadonlySet<string> = new Set([
  'J_Bip_C_Hips',
  'J_Bip_C_Spine',
  'J_Bip_C_Chest',
  'J_Bip_C_Head',
  'J_Bip_L_UpperArm',
  'J_Bip_L_LowerArm',
  'J_Bip_L_Hand',
  'J_Bip_R_UpperArm',
  'J_Bip_R_LowerArm',
  'J_Bip_R_Hand',
  'J_Bip_L_UpperLeg',
  'J_Bip_L_LowerLeg',
  'J_Bip_L_Foot',
  'J_Bip_R_UpperLeg',
  'J_Bip_R_LowerLeg',
  'J_Bip_R_Foot'
]);

export function resolveNpcRigTier(mode: NpcPostureMode): NpcRigTier {
  switch (mode) {
    case 'sales_present':
    case 'cashier':
    case 'barista':
    case 'server_tray':
    case 'guard':
    case 'gangster':
      return 'specialist';
    default:
      return 'basic';
  }
}

export type NpcPropAttachmentKind =
  | 'none'
  | 'phone'
  | 'box'
  | 'drink'
  | 'chopsticks_bowl'
  | 'bag'
  | 'dual_bags'
  | 'shopping_cart'
  | 'rolling_basket'
  | 'serving_tray'
  | 'pool_cue';

export interface BonePoseDelta {
  rx: number;
  ry: number;
  rz: number;
}

export interface FullNpcBonePose {
  hips?: BonePoseDelta;
  spine?: BonePoseDelta;
  chest?: BonePoseDelta;
  neck?: BonePoseDelta;
  head?: BonePoseDelta;
  lUpperArm?: BonePoseDelta;
  lLowerArm?: BonePoseDelta;
  lHand?: BonePoseDelta;
  rUpperArm?: BonePoseDelta;
  rLowerArm?: BonePoseDelta;
  rHand?: BonePoseDelta;
  lUpperLeg?: BonePoseDelta;
  lLowerLeg?: BonePoseDelta;
  lFoot?: BonePoseDelta;
  rUpperLeg?: BonePoseDelta;
  rLowerLeg?: BonePoseDelta;
  rFoot?: BonePoseDelta;
  hipsDropY?: number;
}

/** Maps a shopId to its most authentic default standing staff posture. */
export function resolveStaffPostureForShop(shopId?: string): NpcPostureMode {
  if (!shopId) return 'sales_present';
  const id = shopId.toLowerCase();
  if (id.includes('cafe') || id.includes('highlands') || id.includes('bar')) return 'barista';
  if (id.includes('bbq') || id.includes('bakery') || id.includes('restaurant')) return 'server_tray';
  if (id.includes('winmart') || id.includes('cashier') || id.includes('game')) return 'cashier';
  if (id.includes('security') || id.includes('guard')) return 'guard';
  return 'sales_present';
}

/**
 * Computes the complete per-frame procedural Rig/Bone deltas for an NPC based on
 * its standardized posture mode, live walking weight/phase, greeting proximity, and time.
 */
export function evaluateNpcPosturePose(params: {
  mode: NpcPostureMode;
  t: number;
  seed: number;
  walkW: number;
  walkPhase: number;
  greetW: number;
  seatHeight: number;
  isPanicking?: boolean;
}): FullNpcBonePose {
  const { t, seed, walkW, walkPhase, greetW, seatHeight, isPanicking } = params;
  const mode: NpcPostureMode = isPanicking ? 'panic_flee' : params.mode;
  const idleSway = Math.sin(t * 1.15 + seed * 0.7);
  const breathe = Math.sin(t * 2.1 + seed) * 0.018;
  const walkSin = Math.sin(walkPhase);
  const walkCos = Math.cos(walkPhase);
  const legStride = walkW * 0.48;
  const kneeLiftL = Math.max(0, -walkSin) * 0.56 * walkW;
  const kneeLiftR = Math.max(0, walkSin) * 0.56 * walkW;

  // Base locomotion legs (overridden for seated poses below)
  const baseLegs: Pick<
    FullNpcBonePose,
    'lUpperLeg' | 'lLowerLeg' | 'lFoot' | 'rUpperLeg' | 'rLowerLeg' | 'rFoot' | 'hips'
  > = {
    hips: { rx: 0, ry: walkSin * 0.055 * walkW, rz: walkCos * 0.025 * walkW },
    lUpperLeg: { rx: walkSin * legStride, ry: 0, rz: 0.02 },
    lLowerLeg: { rx: kneeLiftL, ry: 0, rz: 0 },
    lFoot: { rx: -kneeLiftL * 0.35, ry: 0, rz: 0 },
    rUpperLeg: { rx: -walkSin * legStride, ry: 0, rz: -0.02 },
    rLowerLeg: { rx: kneeLiftR, ry: 0, rz: 0 },
    rFoot: { rx: -kneeLiftR * 0.35, ry: 0, rz: 0 }
  };

  // ── 1. PANIC FLEE (Motorbike / Scooter / Car approaching!) ──
  if (mode === 'panic_flee') {
    const sprintSin = Math.sin(walkPhase * 1.45);
    const armFlail = Math.sin(t * 14.0 + seed) * 0.24;
    return {
      hips: { rx: 0.14, ry: sprintSin * 0.10, rz: 0 },
      spine: { rx: 0.18, ry: 0, rz: 0 },
      chest: { rx: 0.10, ry: 0, rz: 0 },
      head: { rx: -0.14, ry: Math.sin(t * 5.2 + seed) * 0.36, rz: 0 },
      lUpperArm: { rx: -1.72 + armFlail, ry: 0.12, rz: -0.35 },
      lLowerArm: { rx: -0.68, ry: 0, rz: 0 },
      rUpperArm: { rx: -1.72 - armFlail, ry: -0.12, rz: 0.35 },
      rLowerArm: { rx: -0.68, ry: 0, rz: 0 },
      lUpperLeg: { rx: sprintSin * 0.68, ry: 0, rz: 0.03 },
      lLowerLeg: { rx: Math.max(0, -sprintSin) * 0.85, ry: 0, rz: 0 },
      rUpperLeg: { rx: -sprintSin * 0.68, ry: 0, rz: -0.03 },
      rLowerLeg: { rx: Math.max(0, sprintSin) * 0.85, ry: 0, rz: 0 }
    };
  }

  // ── 2. SEATED AT TABLE (Cafe / Bakery / BBQ Dining — forearms cleanly resting on tabletop!) ──
  if (mode === 'seated_table') {
    const sipPhase = (t * 0.28 + seed * 0.41) % 1.0;
    const sipLift = sipPhase > 0.72 && sipPhase < 0.92 ? Math.sin(((sipPhase - 0.72) / 0.20) * Math.PI) : 0;
    const hipsDropY = Math.max(0.24, Math.min(0.46, 0.84 - seatHeight));
    return {
      hipsDropY,
      hips: { rx: 0.04, ry: 0, rz: 0 },
      spine: { rx: 0.08 + breathe, ry: 0, rz: 0 },
      chest: { rx: 0.04, ry: idleSway * 0.04, rz: 0 },
      head: {
        rx: -0.04 - sipLift * 0.08,
        ry: Math.sin(t * 0.65 + seed) * 0.22,
        rz: Math.sin(t * 0.42 + seed) * 0.04
      },
      // Left forearm resting comfortably on tabletop
      lUpperArm: { rx: -0.66, ry: -0.14, rz: -0.18 },
      lLowerArm: { rx: -0.92, ry: 0.24, rz: 0 },
      // Right arm rests on table and periodically lifts cup/utensil to sip
      rUpperArm: { rx: -0.66 - sipLift * 0.42, ry: 0.14, rz: 0.18 },
      rLowerArm: { rx: -0.92 - sipLift * 0.56, ry: -0.24, rz: 0 },
      lUpperLeg: { rx: -1.48, ry: -0.08, rz: -0.06 },
      lLowerLeg: { rx: 1.46, ry: 0, rz: 0 },
      lFoot: { rx: 0.04, ry: 0, rz: 0 },
      rUpperLeg: { rx: -1.48, ry: 0.08, rz: 0.06 },
      rLowerLeg: { rx: 1.46, ry: 0, rz: 0 },
      rFoot: { rx: 0.04, ry: 0, rz: 0 }
    };
  }

  // ── 3. SEATED ON FOUNTAIN / HALL BENCH (Relaxed posture + occasional phone glance) ──
  if (mode === 'seated_bench') {
    const phoneCycle = (t * 0.20 + seed * 0.37) % 1.0;
    const checkPhone = phoneCycle > 0.55 && phoneCycle < 0.88 ? 1 : 0;
    const hipsDropY = Math.max(0.24, Math.min(0.46, 0.84 - seatHeight));
    return {
      hipsDropY,
      hips: { rx: 0.02, ry: 0, rz: 0 },
      spine: { rx: -0.03 + breathe, ry: 0, rz: 0 },
      chest: { rx: 0.02, ry: idleSway * 0.05, rz: 0 },
      head: {
        rx: checkPhone ? 0.22 : Math.sin(t * 0.55 + seed) * 0.05,
        ry: checkPhone ? -0.10 : Math.sin(t * 0.62 + seed) * 0.28,
        rz: 0
      },
      lUpperArm: { rx: -0.28, ry: -0.08, rz: -0.16 },
      lLowerArm: { rx: -0.52, ry: 0.12, rz: 0 },
      rUpperArm: { rx: checkPhone ? -0.68 : -0.28, ry: 0.14, rz: 0.16 },
      rLowerArm: { rx: checkPhone ? -1.08 : -0.52, ry: -0.18, rz: 0 },
      lUpperLeg: { rx: -1.46, ry: -0.07, rz: -0.05 },
      lLowerLeg: { rx: 1.44, ry: 0, rz: 0 },
      rUpperLeg: { rx: -1.46, ry: 0.07, rz: 0.05 },
      rLowerLeg: { rx: 1.44, ry: 0, rz: 0 }
    };
  }

  // ── 4. SEATED AT ARCADE MACHINE (Left hand steering joystick, right hand tapping fire!) ──
  if (mode === 'seated_arcade') {
    const joyX = Math.sin(t * 4.4 + seed) * 0.14;
    const tapFire = Math.abs(Math.sin(t * 8.2 + seed)) * 0.12;
    const hipsDropY = Math.max(0.22, Math.min(0.44, 0.84 - seatHeight));
    return {
      hipsDropY,
      hips: { rx: 0.06, ry: 0, rz: 0 },
      spine: { rx: 0.12, ry: 0, rz: 0 },
      head: { rx: 0.18, ry: joyX * 0.4, rz: 0 },
      lUpperArm: { rx: -0.78, ry: -0.12 + joyX, rz: -0.16 },
      lLowerArm: { rx: -0.82, ry: 0.18, rz: 0 },
      rUpperArm: { rx: -0.78, ry: 0.12, rz: 0.16 },
      rLowerArm: { rx: -0.78 - tapFire, ry: -0.16, rz: 0 },
      lUpperLeg: { rx: -1.42, ry: -0.18, rz: -0.14 },
      lLowerLeg: { rx: 1.42, ry: 0, rz: 0 },
      rUpperLeg: { rx: -1.42, ry: 0.18, rz: 0.14 },
      rLowerLeg: { rx: 1.42, ry: 0, rz: 0 }
    };
  }

  // ── 5. PUSHING LOADED SHOPPING CART (Both hands forward gripping push-bar!) ──
  if (mode === 'push_cart') {
    return {
      ...baseLegs,
      spine: { rx: 0.06 + breathe, ry: 0, rz: 0 },
      chest: { rx: 0.04, ry: 0, rz: 0 },
      head: { rx: 0.02, ry: Math.sin(t * 0.7 + seed) * 0.18, rz: 0 },
      lUpperArm: { rx: -0.72, ry: -0.06, rz: -0.08 },
      lLowerArm: { rx: -0.34, ry: 0, rz: 0 },
      rUpperArm: { rx: -0.72, ry: 0.06, rz: 0.08 },
      rLowerArm: { rx: -0.34, ry: 0, rz: 0 }
    };
  }

  // ── 6. PULLING LOADED ROLLING BASKET (Right arm angled backward gripping pull handle!) ──
  if (mode === 'pull_basket') {
    return {
      ...baseLegs,
      spine: { rx: 0.03 + breathe, ry: -0.06, rz: 0 },
      head: { rx: 0, ry: Math.sin(t * 0.75 + seed) * 0.22, rz: 0 },
      lUpperArm: { rx: -walkSin * 0.34 * walkW, ry: 0, rz: -0.10 },
      lLowerArm: { rx: -0.18, ry: 0, rz: 0 },
      rUpperArm: { rx: 0.38, ry: 0.08, rz: 0.14 },
      rLowerArm: { rx: -0.16, ry: 0, rz: 0 }
    };
  }

  // ── 7. SHOP STAFF: SERVER CARRYING SERVING TRAY ──
  if (mode === 'server_tray') {
    const bow = greetW * 0.22;
    return {
      ...baseLegs,
      spine: { rx: bow + breathe, ry: 0, rz: 0 },
      chest: { rx: bow * 0.5, ry: 0, rz: 0 },
      head: { rx: bow * 0.4, ry: Math.sin(t * 0.9 + seed) * 0.16, rz: 0 },
      lUpperArm: { rx: -0.36, ry: -0.12, rz: -0.12 },
      lLowerArm: { rx: -1.24, ry: 0.14, rz: 0 },
      rUpperArm: { rx: -0.36, ry: 0.12, rz: 0.12 },
      rLowerArm: { rx: -1.24, ry: -0.14, rz: 0 }
    };
  }

  // ── 8. SHOP STAFF: BARISTA MAKING DRINKS BEHIND COUNTER ──
  if (mode === 'barista') {
    const pour = Math.sin(t * 2.8 + seed) * 0.22;
    const bow = greetW * 0.24;
    return {
      ...baseLegs,
      spine: { rx: 0.04 + bow + breathe, ry: idleSway * 0.06, rz: 0 },
      head: { rx: 0.14 - greetW * 0.14, ry: Math.sin(t * 1.1 + seed) * 0.18, rz: 0 },
      lUpperArm: { rx: -0.58 + pour * 0.5, ry: -0.16, rz: -0.14 },
      lLowerArm: { rx: -0.88 - pour * 0.4, ry: 0.20, rz: 0 },
      rUpperArm: { rx: -0.62 - pour * 0.6, ry: 0.16, rz: 0.14 },
      rLowerArm: { rx: -0.94 + pour * 0.5, ry: -0.20, rz: 0 }
    };
  }

  // ── 9. SHOP STAFF: CASHIER AT POS CHECKOUT ──
  if (mode === 'cashier') {
    const scanWave = Math.sin(t * 2.2 + seed) * 0.16;
    const bow = greetW * 0.26;
    return {
      ...baseLegs,
      spine: { rx: bow + breathe, ry: 0, rz: 0 },
      chest: { rx: bow * 0.4, ry: 0, rz: 0 },
      head: { rx: 0.10 - greetW * 0.08, ry: Math.sin(t * 0.8 + seed) * 0.14, rz: 0 },
      lUpperArm: { rx: -0.46, ry: -0.14, rz: -0.12 },
      lLowerArm: { rx: -0.82, ry: 0.18, rz: 0 },
      rUpperArm: { rx: -0.52 + scanWave * 0.4, ry: 0.14, rz: 0.12 },
      rLowerArm: { rx: -0.86 - scanWave * 0.5, ry: -0.18, rz: 0 }
    };
  }

  // ── 10. SHOP STAFF: SALES GREETING BOW & PRODUCT PRESENTATION ──
  if (mode === 'sales_present') {
    const presentCycle = (t * 0.22 + seed * 0.31) % 1.0;
    const presenting = presentCycle > 0.45 && presentCycle < 0.82 ? Math.sin(((presentCycle - 0.45) / 0.37) * Math.PI) : 0;
    const bow = greetW * 0.30;
    return {
      ...baseLegs,
      spine: { rx: bow + breathe, ry: presenting * 0.14, rz: 0 },
      chest: { rx: bow * 0.5, ry: presenting * 0.10, rz: 0 },
      head: { rx: bow * 0.4, ry: presenting * 0.22 + idleSway * 0.12, rz: 0 },
      // Left hand gracefully clasped or resting; right arm gestures openly toward product display!
      lUpperArm: { rx: -0.32 - bow * 0.3, ry: -0.22, rz: -0.12 },
      lLowerArm: { rx: -0.72, ry: 0.26, rz: 0 },
      rUpperArm: {
        rx: -0.32 - presenting * 0.54 - bow * 0.3,
        ry: 0.22 - presenting * 0.36,
        rz: 0.12 + presenting * 0.22
      },
      rLowerArm: { rx: -0.72 + presenting * 0.42, ry: -0.26, rz: 0 }
    };
  }

  // ── 11. SECURITY GUARD / POLICE PATROL ──
  if (mode === 'guard') {
    return {
      ...baseLegs,
      spine: { rx: -0.02 + breathe, ry: 0, rz: 0 },
      head: { rx: 0, ry: Math.sin(t * 0.75 + seed) * 0.34, rz: 0 },
      lUpperArm: { rx: walkW > 0.15 ? -walkSin * 0.26 * walkW : 0.12, ry: -0.18, rz: -0.14 },
      lLowerArm: { rx: walkW > 0.15 ? -0.18 : -0.68, ry: 0.22, rz: 0 },
      rUpperArm: { rx: walkW > 0.15 ? walkSin * 0.26 * walkW : 0.12, ry: 0.18, rz: 0.14 },
      rLowerArm: { rx: walkW > 0.15 ? -0.18 : -0.68, ry: -0.22, rz: 0 }
    };
  }

  // ── 12. GANGSTER / THUG SWAGGER PATROL ──
  if (mode === 'gangster') {
    const swagger = walkSin * 0.42 * walkW;
    return {
      ...baseLegs,
      hips: { rx: 0, ry: walkSin * 0.09 * walkW, rz: walkCos * 0.04 * walkW },
      spine: { rx: -0.04 + breathe, ry: -walkSin * 0.06 * walkW, rz: 0 },
      head: { rx: -0.08, ry: Math.sin(t * 0.9 + seed) * 0.28, rz: 0.04 },
      lUpperArm: { rx: -swagger, ry: 0, rz: -0.22 },
      lLowerArm: { rx: -0.26, ry: 0, rz: 0 },
      rUpperArm: { rx: swagger, ry: 0, rz: 0.22 },
      rLowerArm: { rx: -0.26, ry: 0, rz: 0 }
    };
  }

  // ── 13. CARRYING SHOPPING BAGS (Natural arm swing with weighted bag forearm!) ──
  if (mode === 'carry_bags') {
    const armSwing = walkSin * 0.26 * walkW;
    return {
      ...baseLegs,
      spine: { rx: breathe, ry: 0, rz: 0 },
      head: { rx: 0, ry: Math.sin(t * 0.72 + seed) * 0.22, rz: 0 },
      lUpperArm: { rx: -armSwing * 0.75, ry: 0, rz: -0.14 },
      lLowerArm: { rx: -0.24, ry: 0, rz: 0 },
      rUpperArm: { rx: armSwing * 0.75, ry: 0, rz: 0.14 },
      rLowerArm: { rx: -0.24, ry: 0, rz: 0 }
    };
  }

  // ── 14. RESTROOM HAND-WASHING ──
  if (mode === 'wash_hands') {
    const scrub = Math.sin(t * 6.5 + seed) * 0.14;
    return {
      ...baseLegs,
      spine: { rx: 0.14, ry: 0, rz: 0 },
      head: { rx: 0.24, ry: 0, rz: 0 },
      lUpperArm: { rx: -0.78, ry: -0.22, rz: -0.10 },
      lLowerArm: { rx: -0.88 + scrub, ry: 0.30, rz: 0 },
      rUpperArm: { rx: -0.78, ry: 0.22, rz: 0.10 },
      rLowerArm: { rx: -0.88 - scrub, ry: -0.30, rz: 0 }
    };
  }

  // ── 15. DEFAULT NATURAL STANDING / WALKING ──
  const armSwing = walkSin * 0.38 * walkW;
  return {
    ...baseLegs,
    spine: { rx: breathe, ry: -walkSin * 0.04 * walkW, rz: 0 },
    head: { rx: Math.sin(t * 0.8 + seed) * 0.04, ry: Math.sin(t * 0.68 + seed) * 0.24, rz: 0 },
    lUpperArm: { rx: -armSwing, ry: 0, rz: -0.10 },
    lLowerArm: { rx: -0.16 - Math.max(0, -armSwing) * 0.35, ry: 0, rz: 0 },
    rUpperArm: { rx: armSwing, ry: 0, rz: 0.10 },
    rLowerArm: { rx: -0.16 - Math.max(0, armSwing) * 0.35, ry: 0, rz: 0 }
  };
}

/**
 * Synthesizes a realistic startled NPC scream/gasp when dodging an approaching motorbike/scooter/car
 * (throttled globally so crowds sound lively without overlapping spam).
 */
let _panicAudioCtx: AudioContext | null = null;
let _lastPanicScreamMs = 0;

export function playNpcPanicScreamSfx(isFemale: boolean): void {
  const nowMs = performance.now();
  if (nowMs - _lastPanicScreamMs < 1750) return;
  _lastPanicScreamMs = nowMs;

  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!_panicAudioCtx) _panicAudioCtx = new AudioCtor();
    if (_panicAudioCtx.state === 'suspended') {
      void _panicAudioCtx.resume();
    }
    const ctx = _panicAudioCtx;
    const now = ctx.currentTime;
    const dur = 0.42;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const basePitch = isFemale ? 540 + Math.random() * 140 : 230 + Math.random() * 60;
    osc.frequency.setValueAtTime(basePitch, now);
    osc.frequency.exponentialRampToValueAtTime(basePitch * 1.48, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(basePitch * 0.88, now + dur);

    // Vocal formant bandpass filter
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(isFemale ? 1450 : 780, now);
    formant.Q.setValueAtTime(3.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(formant).connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  } catch {
    // Ignore autoplay restrictions
  }
}

/**
 * Helper: Creates a lightweight colorful branded 3D shopping bag mesh group for NPC hands.
 */
export function createNpcBrandedBagGroup(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  g.name = 'npc-shopping-bag';
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.24, 0.085),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.48, metalness: 0.06 })
  );
  body.position.y = -0.17;
  body.castShadow = true;
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(0.194, 0.032, 0.088),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })
  );
  trim.position.y = -0.075;
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.048, 0.007, 6, 14, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 })
  );
  handle.position.y = -0.05;
  g.add(body, trim, handle);
  return g;
}

/**
 * Helper: Creates a lightweight detailed serving tray with drinks/plates held by cafe/BBQ staff.
 */
export function createNpcServingTrayGroup(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'npc-serving-tray';
  const tray = new THREE.Mesh(
    new THREE.CylinderGeometry(0.20, 0.18, 0.018, 20),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.28, metalness: 0.65 })
  );
  const cup1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.026, 0.11, 12),
    new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.3 })
  );
  cup1.position.set(-0.065, 0.064, 0.02);
  const cup2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.026, 0.11, 12),
    new THREE.MeshStandardMaterial({ color: '#fecdd3', roughness: 0.3 })
  );
  cup2.position.set(0.065, 0.064, -0.02);
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.056, 0.014, 14),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25 })
  );
  plate.position.set(0.0, 0.016, 0.07);
  g.add(tray, cup1, cup2, plate);
  return g;
}
