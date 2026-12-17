import { useMemo } from 'react';
import { Text } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import {
  getSharedCottonWeaveBump,
  getSharedDenimTwillBump,
  getSharedHairSheenBump,
  getSharedPleatedMidiSkirtGeometry,
  getSharedPleatedMiniSkirtGeometry,
  getSharedSculptedArmGeometries,
  getSharedSculptedHairCrownGeometry,
  getSharedSculptedHeadGeometry,
  getSharedSculptedLegGeometries,
  getSharedSculptedShoeGeometries,
  getSharedSculptedTorsoGeometry,
  type NpcTorsoArchetype
} from './npcGeometryAndTextures';
import { getSharedRoundedBoxGeo } from './roundedCushionGeo';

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

function hashSeed(seed: number, salt: number): number {
  let h = Math.imul(Math.abs(seed) + 1013 + salt * 7919, 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const STAFF_PALETTES: Record<string, Partial<ChibiPalette>> = {
  clothing: {
    hair: '#2b1c17',
    eyeColor: '#4e2e20',
    lipColor: '#c95c63',
    topColor: '#faf8f5',
    collarColor: '#ED1D24',
    ribbonColor: '#ED1D24',
    skirtColor: '#1f293d',
    skirtTrimColor: '#e8e2d8',
    shoeColor: '#231f24',
    outfitKind: 'wide_trousers'
  },
  canifa: {
    // Authentic CANIFA Store Staff Uniform (Image 7): Signature bright CANIFA Red polo shirt + crisp white collar trim + dark charcoal trousers
    hair: '#221715',
    eyeColor: '#43281d',
    lipColor: '#cf5760',
    topColor: '#da1e28',
    collarColor: '#ffffff',
    ribbonColor: '#ffffff',
    skirtColor: '#222630',
    skirtTrimColor: '#da1e28',
    shoeColor: '#1d1f26',
    outfitKind: 'wide_trousers'
  },
  sports: {
    // Kim Dung Luxury Jewelry & Diamond Boutique Consultant: Traditional Vietnamese Red Silk Áo Dài & Golden-Yellow Silk Trousers ("áo dài đỏ, quần lụa vàng")
    hair: '#1f1514',
    eyeColor: '#3a241b',
    lipColor: '#cc3b44',
    topColor: '#c4161f',
    collarColor: '#e8c156',
    ribbonColor: '#f3cb57',
    skirtColor: '#f4c842',
    skirtTrimColor: '#e6b83a',
    shoeColor: '#88141c',
    outfitKind: 'ao_dai_red_gold',
    wearHighHeels: true
  },
  accessories: {
    // Authentic Highlands Coffee Barista Uniform: Bright red crew-neck t-shirt, matte black bib apron w/ oval Highlands emblem, black beret cap, black trousers
    hair: '#241816',
    eyeColor: '#482b1f',
    lipColor: '#c4535a',
    topColor: '#dc1e26',
    collarColor: '#c41920',
    ribbonColor: '#17181c',
    skirtColor: '#17181c',
    skirtTrimColor: '#b22830',
    shoeColor: '#16171a',
    outfitKind: 'barista_apron'
  },
  shoes: {
    // Vascara Handbag & Footwear Consultant: Crisp white blouse with crimson Vascara collar & dark midi skirt
    hair: '#321f17',
    eyeColor: '#4b3121',
    lipColor: '#cc5259',
    topColor: '#ffffff',
    collarColor: '#d91f26',
    ribbonColor: '#d91f26',
    skirtColor: '#1e2026',
    skirtTrimColor: '#d91f26',
    shoeColor: '#1b1c22',
    outfitKind: 'skirt_blouse'
  },
  winmart: {
    // WinMart Supermarket Cashier Uniform: Vibrant WinMart Red long-sleeve polo ("Sẵn sàng phục vụ !") + yellow collar
    hair: '#261917',
    eyeColor: '#472c20',
    lipColor: '#cb565e',
    topColor: '#e31837',
    collarColor: '#ffd400',
    ribbonColor: '#ffd400',
    skirtColor: '#1e222b',
    skirtTrimColor: '#ffd400',
    shoeColor: '#1c1e24',
    outfitKind: 'winmart_cashier'
  },
  security: {
    // Supermarket Security Guard Uniform: Crisp sky/navy officer shirt, shoulder epaulettes, dark tactical trousers & peaked cap
    gender: 'male',
    hair: '#1c1817',
    eyeColor: '#2c1e18',
    lipColor: '#b36b67',
    topColor: '#274c7d',
    collarColor: '#182f52',
    ribbonColor: '#e5b83b',
    skirtColor: '#141d2e',
    skirtTrimColor: '#e5b83b',
    shoeColor: '#14161b',
    outfitKind: 'security_guard'
  },
  beauty: {
    // Luxury Beauty Salon Consultant & Stylist Uniform: Soft ivory cream blouse with champagne-gold trim & warm taupe tailored trousers
    hair: '#3a251c',
    eyeColor: '#4a2e22',
    lipColor: '#d16b73',
    topColor: '#f7f1e8',
    collarColor: '#c9a66b',
    ribbonColor: '#c9a66b',
    skirtColor: '#6f5c4e',
    skirtTrimColor: '#e2cfb5',
    shoeColor: '#3a2f2a',
    outfitKind: 'wide_trousers'
  }
};

const CUSTOMER_OUTFIT_THEMES: Array<{
  topColor: string;
  collarColor: string;
  ribbonColor: string;
  skirtColor: string;
  skirtTrimColor: string;
  shoeColor: string;
  outfitKind: HumanOutfitKind;
}> = [
  {
    topColor: '#fff6f2',
    collarColor: '#f5e1da',
    ribbonColor: '#d47484',
    skirtColor: '#344966',
    skirtTrimColor: '#e9eef5',
    shoeColor: '#3b2c2e',
    outfitKind: 'skirt_blouse'
  },
  {
    topColor: '#dcebf7',
    collarColor: '#ffffff',
    ribbonColor: '#5c88b8',
    skirtColor: '#f2eee9',
    skirtTrimColor: '#dcd5cc',
    shoeColor: '#c7a98c',
    outfitKind: 'wide_trousers'
  },
  {
    topColor: '#f5efe0',
    collarColor: '#e5d4b3',
    ribbonColor: '#c59a4a',
    skirtColor: '#f5efe0',
    skirtTrimColor: '#c59a4a',
    shoeColor: '#b38b67',
    outfitKind: 'wrap_dress'
  },
  {
    topColor: '#d8bea4',
    collarColor: '#c8ab8e',
    ribbonColor: '#b89675',
    skirtColor: '#d8bea4',
    skirtTrimColor: '#b89675',
    shoeColor: '#2a2321',
    outfitKind: 'trench_coat'
  },
  {
    topColor: '#47484e',
    collarColor: '#3c3d42',
    ribbonColor: '#f4d024',
    skirtColor: '#242730',
    skirtTrimColor: '#3a3e4a',
    shoeColor: '#23252e',
    outfitKind: 'streetwear_oversize'
  },
  {
    topColor: '#ffffff',
    collarColor: '#eae6df',
    ribbonColor: '#22252c',
    skirtColor: '#1b1d24',
    skirtTrimColor: '#1b1d24',
    shoeColor: '#f2f0ec',
    outfitKind: 'wide_trousers'
  },
  {
    topColor: '#1c1e24',
    collarColor: '#262932',
    ribbonColor: '#c8a374',
    skirtColor: '#7c9482',
    skirtTrimColor: '#698070',
    shoeColor: '#cfd4d8',
    outfitKind: 'streetwear_oversize'
  }
];

const MALE_CUSTOMER_THEMES: Array<{
  topColor: string;
  collarColor: string;
  ribbonColor: string;
  skirtColor: string;
  shoeColor: string;
  outfitKind: HumanOutfitKind;
}> = [
  {
    // Light sky-blue rolled-sleeve button-up shirt + khaki trousers (mua-sam-1.jpg foreground man!)
    topColor: '#9bd2ec',
    collarColor: '#bce3f5',
    ribbonColor: '#1e73d8',
    skirtColor: '#9f937a',
    shoeColor: '#f2f2f0',
    outfitKind: 'male_casual_shirt'
  },
  {
    // Crisp black collared polo shirt + dark charcoal trousers (Vincom crowd photo young man!)
    topColor: '#1d2026',
    collarColor: '#252930',
    ribbonColor: '#2c3340',
    skirtColor: '#232730',
    shoeColor: '#1c1e24',
    outfitKind: 'male_casual_shirt'
  },
  {
    // Clean off-white striped tee + warm beige chinos + dark sneakers (Pandora jewelry shopper!)
    topColor: '#f4f2ee',
    collarColor: '#e8c8c4',
    ribbonColor: '#c99c6b',
    skirtColor: '#b9aa92',
    shoeColor: '#22252b',
    outfitKind: 'male_casual_shirt'
  },
  {
    // Navy casual shirt + light grey trousers
    topColor: '#283b56',
    collarColor: '#364d6e',
    ribbonColor: '#364d6e',
    skirtColor: '#c8c5be',
    shoeColor: '#262830',
    outfitKind: 'male_casual_shirt'
  }
];

const NATURAL_HAIR_TONES = [
  '#1a1413',
  '#241916',
  '#2f1e18',
  '#3c261d',
  '#22191c',
  '#492e21',
  '#171314'
];

const NATURAL_SKIN_TONES = ['#fce6dc', '#fae1d5', '#fdebe2', '#f6d9cb', '#fbe4d8'];
const NATURAL_EYE_TONES = ['#352018', '#452b1f', '#2a1d19', '#4f3323', '#30231d'];
const NATURAL_LIP_TONES = ['#c95b63', '#d1666c', '#bf525c', '#cc635c', '#c45768'];

const REALISTIC_HAIR_STYLES: Array<Exclude<ChibiHairVariant, 'twin_buns' | 'short_male'>> = [
  'long_straight',
  'shoulder_layered',
  'ponytail_neat',
  'low_bun',
  'side_lob',
  'half_up'
];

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

export function resolveChibiPalette(opts: ResolveChibiPaletteOptions): ChibiPalette {
  const r0 = hashSeed(opts.seed, 0);
  const r1 = hashSeed(opts.seed, 1);
  const r2 = hashSeed(opts.seed, 2);
  const r3 = hashSeed(opts.seed, 3);
  const r4 = hashSeed(opts.seed, 4);
  const r5 = hashSeed(opts.seed, 5);
  const r6 = hashSeed(opts.seed, 6);

  const gender: 'female' | 'male' =
    opts.gender ?? (opts.hairStyle === 'short_male' ? 'male' : 'female');
  const isChild = Boolean(opts.isChild);
  const isElderly = Boolean(opts.isElderly);
  const isPregnant = Boolean(opts.isPregnant);
  const isWheelchair = Boolean(opts.isWheelchair);

  const skin = NATURAL_SKIN_TONES[Math.floor(r0 * NATURAL_SKIN_TONES.length) % NATURAL_SKIN_TONES.length];
  const hair = isElderly
    ? r1 > 0.5
      ? '#d8dde6'
      : '#c4cad4'
    : NATURAL_HAIR_TONES[Math.floor(r1 * NATURAL_HAIR_TONES.length) % NATURAL_HAIR_TONES.length];
  const eyeColor = NATURAL_EYE_TONES[Math.floor(r2 * NATURAL_EYE_TONES.length) % NATURAL_EYE_TONES.length];
  const lipColor =
    gender === 'male'
      ? '#b76e6a'
      : NATURAL_LIP_TONES[Math.floor(r3 * NATURAL_LIP_TONES.length) % NATURAL_LIP_TONES.length];

  const baseHeight = isChild
    ? 0.65 + r1 * 0.07
    : gender === 'male'
      ? 1.04 + r1 * 0.06
      : 0.96 + r1 * 0.07;
  const heightScale = isElderly ? baseHeight * 0.93 : baseHeight;
  const shoulderScale = isChild
    ? 0.90
    : gender === 'male'
      ? 1.12 + r2 * 0.06
      : 0.95 + r2 * 0.09;
  const bustScale = isChild || gender === 'male' ? 0 : 0.92 + r3 * 0.16;
  const waistScale = isChild
    ? 0.98
    : gender === 'male'
      ? 1.05 + r4 * 0.06
      : 0.91 + r4 * 0.12;
  const hipScale = isChild
    ? 0.92
    : gender === 'male'
      ? 0.96 + r5 * 0.05
      : 0.95 + r5 * 0.12;

  const normalizeHair = (requested?: string): ChibiHairVariant => {
    if (gender === 'male') return 'short_male';
    if (
      requested === 'long_straight' ||
      requested === 'ponytail_neat' ||
      requested === 'shoulder_layered' ||
      requested === 'low_bun' ||
      requested === 'side_lob' ||
      requested === 'half_up' ||
      requested === 'short_male'
    ) {
      return requested;
    }
    if (requested === 'twin_buns') {
      return r6 > 0.5 ? 'low_bun' : 'half_up';
    }
    return REALISTIC_HAIR_STYLES[Math.floor(r6 * REALISTIC_HAIR_STYLES.length) % REALISTIC_HAIR_STYLES.length];
  };

  if (opts.role === 'staff') {
    const base = STAFF_PALETTES[opts.shopId ?? 'clothing'] ?? STAFF_PALETTES.clothing;
    const staffHair =
      gender === 'male'
        ? 'short_male'
        : opts.shopId === 'winmart' || opts.shopId === 'accessories'
          ? r6 > 0.45
            ? 'ponytail_neat'
            : 'low_bun'
          : normalizeHair(opts.hairStyle);
    return {
      role: 'staff',
      gender,
      isChild: false,
      skin,
      hair: base.hair ?? hair,
      eyeColor: base.eyeColor ?? eyeColor,
      lipColor: base.lipColor ?? lipColor,
      topColor: opts.topColorOverride ?? base.topColor ?? '#ffffff',
      collarColor: opts.collarColorOverride ?? base.collarColor ?? '#d71920',
      ribbonColor: opts.ribbonColorOverride ?? base.ribbonColor ?? '#d71920',
      skirtColor: opts.bottomColorOverride ?? base.skirtColor ?? '#25334a',
      skirtTrimColor: base.skirtTrimColor ?? '#ffffff',
      shoeColor: opts.shoeColorOverride ?? base.shoeColor ?? '#2b2129',
      hairStyle: staffHair,
      outfitKind: opts.outfitKindOverride ?? base.outfitKind ?? 'skirt_blouse',
      heightScale: gender === 'male' ? 1.05 : 0.98 + r1 * 0.05,
      shoulderScale,
      bustScale,
      waistScale,
      hipScale,
      propKind: opts.propKind ?? 'none',
      wearMask: opts.wearMask ?? false,
      maskColor: opts.maskColor ?? '#ffffff',
      wearHighHeels: opts.wearHighHeels ?? base.wearHighHeels,
      formalLeatherShoes: opts.formalLeatherShoes ?? base.formalLeatherShoes,
      wearNecktie: opts.wearNecktie ?? base.wearNecktie,
      wearGlasses: opts.wearGlasses,
      wearSunglasses: opts.wearSunglasses,
      miniSkirt: opts.miniSkirt
    };
  }

  if (isChild) {
    const isBoy = gender === 'male';
    return {
      role: 'customer',
      gender,
      isChild: true,
      skin,
      hair,
      eyeColor,
      lipColor: '#d47479',
      topColor: opts.topColorOverride ?? (isBoy ? '#d8292f' : '#f8fafc'),
      collarColor: opts.collarColorOverride ?? (isBoy ? '#4e6f8c' : '#ffffff'),
      ribbonColor: opts.ribbonColorOverride ?? (isBoy ? '#2b6cb0' : '#f29cb8'),
      skirtColor: opts.bottomColorOverride ?? (isBoy ? '#4a6e91' : '#1a1c22'),
      skirtTrimColor: '#e2e8f0',
      shoeColor: opts.shoeColorOverride ?? (isBoy ? '#22262e' : '#f2bac9'),
      hairStyle: isBoy ? 'short_male' : normalizeHair(opts.hairStyle ?? 'shoulder_layered'),
      outfitKind: opts.outfitKindOverride ?? 'child_casual',
      heightScale,
      shoulderScale,
      bustScale: 0,
      waistScale,
      hipScale,
      propKind: opts.propKind ?? 'none',
      bagSeed: opts.seed,
      balloonColor: opts.balloonColor,
      shortsBottom: opts.shortsBottom ?? isBoy
    };
  }

  if (gender === 'male') {
    const mTheme =
      MALE_CUSTOMER_THEMES[Math.floor(r4 * MALE_CUSTOMER_THEMES.length) % MALE_CUSTOMER_THEMES.length];
    return {
      role: 'customer',
      gender: 'male',
      isChild: false,
      isElderly,
      isPregnant: false,
      isWheelchair,
      skin,
      hair,
      eyeColor,
      lipColor,
      topColor: opts.topColorOverride ?? mTheme.topColor,
      collarColor: opts.collarColorOverride ?? mTheme.collarColor,
      ribbonColor: opts.ribbonColorOverride ?? mTheme.ribbonColor,
      skirtColor: opts.bottomColorOverride ?? mTheme.skirtColor,
      skirtTrimColor: mTheme.skirtColor,
      shoeColor: opts.shoeColorOverride ?? mTheme.shoeColor,
      hairStyle: 'short_male',
      outfitKind: opts.outfitKindOverride ?? mTheme.outfitKind,
      heightScale,
      shoulderScale,
      bustScale: 0,
      waistScale,
      hipScale,
      propKind: opts.propKind ?? (isElderly && !isWheelchair ? 'cane' : 'none'),
      secondaryBagColor: opts.secondaryBagColor ?? '#ff85b3',
      bagSeed: opts.seed,
      balloonColor: opts.balloonColor,
      wearMask: opts.wearMask,
      maskColor: opts.maskColor ?? '#ffffff',
      wearSunglasses: opts.wearSunglasses,
      wearGlasses: opts.wearGlasses ?? isElderly,
      wearBackpack: opts.wearBackpack,
      backpackColor: opts.backpackColor ?? '#23262e',
      graphicBadge: opts.graphicBadge ?? 'none',
      shortsBottom: opts.shortsBottom
    };
  }

  const theme =
    CUSTOMER_OUTFIT_THEMES[Math.floor(r4 * CUSTOMER_OUTFIT_THEMES.length) % CUSTOMER_OUTFIT_THEMES.length];
  const chosenHair = opts.hairStyle
    ? normalizeHair(opts.hairStyle)
    : isElderly
      ? 'low_bun'
      : REALISTIC_HAIR_STYLES[Math.floor(r6 * REALISTIC_HAIR_STYLES.length) % REALISTIC_HAIR_STYLES.length];

  return {
    role: 'customer',
    gender: 'female',
    isChild: false,
    isElderly,
    isPregnant,
    isWheelchair,
    skin,
    hair,
    eyeColor,
    lipColor,
    topColor: opts.topColorOverride ?? theme.topColor,
    collarColor: opts.collarColorOverride ?? theme.collarColor,
    ribbonColor: opts.ribbonColorOverride ?? theme.ribbonColor,
    skirtColor: opts.bottomColorOverride ?? theme.skirtColor,
    skirtTrimColor: theme.skirtTrimColor,
    shoeColor: opts.shoeColorOverride ?? theme.shoeColor,
    hairStyle: chosenHair,
    outfitKind: opts.outfitKindOverride ?? (isPregnant ? 'wrap_dress' : theme.outfitKind),
    heightScale,
    shoulderScale,
    bustScale,
    waistScale: isPregnant ? Math.max(waistScale, 1.18) : waistScale,
    hipScale: isPregnant ? Math.max(hipScale, 1.12) : hipScale,
    propKind: opts.propKind ?? (isElderly && !isWheelchair ? 'cane' : 'none'),
    secondaryBagColor: opts.secondaryBagColor ?? '#ffe066',
    bagSeed: opts.seed,
    balloonColor: opts.balloonColor,
    wearMask: opts.wearMask,
    maskColor: opts.maskColor ?? '#ffffff',
    wearSunglasses: opts.wearSunglasses,
    wearGlasses: opts.wearGlasses ?? isElderly,
    wearBackpack: opts.wearBackpack,
    backpackColor: opts.backpackColor ?? '#c8a374',
    graphicBadge: opts.graphicBadge ?? 'none',
    shortsBottom: opts.shortsBottom,
    shortShorts: opts.shortShorts,
    miniSkirt: opts.miniSkirt
  };
}

let _sharedDrewSmileyTex: THREE.CanvasTexture | null = null;

function getSharedDrewSmileyTexture(): THREE.CanvasTexture {
  if (_sharedDrewSmileyTex) return _sharedDrewSmileyTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#f4d024';
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(46, 46, 6.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(82, 46, 6.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('drew', 64, 92);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _sharedDrewSmileyTex = tex;
  return tex;
}

/**
 * High-resolution 768x768 layered realistic human face portrait texture
 * with subsurface cheek warmth, sculpted nose/lid shading, feathered brow hairs,
 * radial iris fibers + dual specular catchlights, and soft gradient lips.
 */
function drawPrettyHumanFaceTexture(
  palette: ChibiPalette,
  expression: ChibiExpression,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const isMale = palette.gender === 'male';
  const isAngry = expression === 'angry';

  if (ctx) {
    ctx.save();
    ctx.scale(0.5, 0.5); // Paint cleanly in normalized 512x512 coordinate space at crisp 256x256 NPC head resolution

    // 1. Base skin + warm subsurface tonal gradient
    ctx.fillStyle = palette.skin;
    ctx.fillRect(0, 0, 512, 512);

    const centerGlow = ctx.createRadialGradient(256, 224, 18, 256, 240, 220);
    centerGlow.addColorStop(0, 'rgba(255, 249, 244, 0.24)');
    centerGlow.addColorStop(0.68, 'rgba(255, 240, 232, 0.06)');
    centerGlow.addColorStop(1, 'rgba(168, 108, 92, 0.16)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, 512, 512);

    // Forehead highlight & temple gentle contour
    const foreheadGlow = ctx.createRadialGradient(256, 136, 8, 256, 136, 118);
    foreheadGlow.addColorStop(0, 'rgba(255, 253, 250, 0.34)');
    foreheadGlow.addColorStop(1, 'rgba(255, 252, 249, 0)');
    ctx.fillStyle = foreheadGlow;
    ctx.fillRect(110, 36, 292, 198);

    // Soft zygomatic cheek warmth & upper cheekbone highlight
    const blushAlpha = isAngry ? 0.32 : isMale ? 0.09 : 0.24;
    for (const cx of [154, 358]) {
      const blush = ctx.createRadialGradient(cx, 280, 4, cx, 280, 58);
      blush.addColorStop(0, `rgba(232, 118, 122, ${blushAlpha})`);
      blush.addColorStop(0.55, `rgba(232, 128, 132, ${blushAlpha * 0.44})`);
      blush.addColorStop(1, 'rgba(232, 136, 140, 0)');
      ctx.fillStyle = blush;
      ctx.fillRect(cx - 66, 218, 132, 124);

      const cheekSpec = ctx.createRadialGradient(cx + (cx < 256 ? 8 : -8), 258, 2, cx, 258, 30);
      cheekSpec.addColorStop(0, 'rgba(255, 252, 249, 0.28)');
      cheekSpec.addColorStop(1, 'rgba(255, 252, 249, 0)');
      ctx.fillStyle = cheekSpec;
      ctx.fillRect(cx - 34, 224, 68, 68);
    }

    // Subtle under-eye orbital softness & jaw/chin shadow
    const chinShade = ctx.createRadialGradient(256, 434, 10, 256, 434, 98);
    chinShade.addColorStop(0, isMale ? 'rgba(154, 102, 88, 0.22)' : 'rgba(176, 114, 100, 0.14)');
    chinShade.addColorStop(1, 'rgba(176, 114, 100, 0)');
    ctx.fillStyle = chinShade;
    ctx.fillRect(150, 352, 212, 140);

    // Delicate chin highlight pad
    const chinLight = ctx.createRadialGradient(256, 396, 2, 256, 396, 24);
    chinLight.addColorStop(0, 'rgba(255, 252, 249, 0.24)');
    chinLight.addColorStop(1, 'rgba(255, 252, 249, 0)');
    ctx.fillStyle = chinLight;
    ctx.fillRect(228, 370, 56, 54);

    // 2. Refined Nose Bridge, Soft Shadow & Nostrils
    const bridgeL = ctx.createLinearGradient(230, 202, 250, 202);
    bridgeL.addColorStop(0, 'rgba(168, 110, 94, 0)');
    bridgeL.addColorStop(1, 'rgba(168, 110, 94, 0.20)');
    ctx.fillStyle = bridgeL;
    ctx.beginPath();
    ctx.moveTo(232, 202);
    ctx.quadraticCurveTo(242, 250, 236, 292);
    ctx.lineTo(250, 294);
    ctx.lineTo(250, 202);
    ctx.closePath();
    ctx.fill();

    const bridgeR = ctx.createLinearGradient(282, 202, 262, 202);
    bridgeR.addColorStop(0, 'rgba(168, 110, 94, 0)');
    bridgeR.addColorStop(1, 'rgba(168, 110, 94, 0.20)');
    ctx.fillStyle = bridgeR;
    ctx.beginPath();
    ctx.moveTo(280, 202);
    ctx.quadraticCurveTo(270, 250, 276, 292);
    ctx.lineTo(262, 294);
    ctx.lineTo(262, 202);
    ctx.closePath();
    ctx.fill();

    // Soft under-nose cast shadow
    const noseUnder = ctx.createRadialGradient(256, 304, 2, 256, 304, 22);
    noseUnder.addColorStop(0, 'rgba(148, 92, 80, 0.26)');
    noseUnder.addColorStop(1, 'rgba(148, 92, 80, 0)');
    ctx.fillStyle = noseUnder;
    ctx.fillRect(232, 286, 48, 34);

    const noseHi = ctx.createLinearGradient(256, 206, 256, 294);
    noseHi.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    noseHi.addColorStop(0.78, 'rgba(255, 253, 250, 0.44)');
    noseHi.addColorStop(1, 'rgba(255, 253, 250, 0)');
    ctx.strokeStyle = noseHi;
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(256, 210);
    ctx.lineTo(256, 288);
    ctx.stroke();

    // Soft tip highlight
    const tipHi = ctx.createRadialGradient(256, 289, 1, 256, 289, 8);
    tipHi.addColorStop(0, 'rgba(255, 254, 252, 0.48)');
    tipHi.addColorStop(1, 'rgba(255, 254, 252, 0)');
    ctx.fillStyle = tipHi;
    ctx.fillRect(246, 280, 20, 18);

    // Subtle nostrils & philtrum
    ctx.fillStyle = 'rgba(132, 78, 68, 0.44)';
    ctx.beginPath();
    ctx.ellipse(244, 299, 4.4, 2.2, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(268, 299, 4.4, 2.2, -0.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(165, 106, 94, 0.18)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(252, 307);
    ctx.lineTo(252, 326);
    ctx.moveTo(260, 307);
    ctx.lineTo(260, 326);
    ctx.stroke();

    // Angry glabella frown lines when bumped
    if (isAngry) {
      ctx.strokeStyle = 'rgba(142, 72, 64, 0.56)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(247, 174);
      ctx.lineTo(249, 196);
      ctx.moveTo(265, 174);
      ctx.lineTo(263, 196);
      ctx.stroke();
    }

    // 3. Feathered Realistic Eyebrows
    const browLift = expression === 'surprised' ? -6 : expression === 'thinking' ? -2 : 0;
    const drawRealisticBrow = (isRight: boolean) => {
      const s = isRight ? 1 : -1;
      const innerX = 256 + s * (isAngry ? 30 : 35);
      const archX = 256 + s * 84;
      const tailX = 256 + s * 124;
      const innerY =
        (isAngry ? 196 : 183) + browLift + (expression === 'thinking' && !isRight ? 3 : 0);
      const archY = (isAngry ? 168 : isMale ? 172 : 169) + browLift;
      const tailY = (isAngry ? 166 : 184) + browLift;
      const halfThick = isMale ? 5.6 : 4.2;

      ctx.save();
      // Soft under-brow tint
      ctx.fillStyle = palette.hair;
      ctx.globalAlpha = isMale ? 0.52 : 0.44;
      ctx.beginPath();
      ctx.moveTo(innerX, innerY + halfThick * 0.78);
      ctx.quadraticCurveTo(archX, archY - halfThick, tailX, tailY + 1.5);
      ctx.quadraticCurveTo(archX, archY + halfThick, innerX, innerY - halfThick * 0.8);
      ctx.closePath();
      ctx.fill();

      // Fine directional brow hair strokes for realistic texture
      ctx.strokeStyle = palette.hair;
      ctx.globalAlpha = isMale ? 0.85 : 0.74;
      ctx.lineWidth = isMale ? 1.5 : 1.15;
      ctx.lineCap = 'round';
      for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        const bx = (1 - u) * (1 - u) * innerX + 2 * (1 - u) * u * archX + u * u * tailX;
        const by = (1 - u) * (1 - u) * innerY + 2 * (1 - u) * u * archY + u * u * tailY;
        const hairLen = (1 - u * 0.55) * (isMale ? 7.5 : 6.0);
        const angle = u < 0.25 ? -0.9 : -0.35 + u * 0.45;
        ctx.beginPath();
        ctx.moveTo(bx, by + hairLen * 0.35);
        ctx.lineTo(bx + s * Math.cos(angle) * hairLen, by - Math.sin(-angle) * hairLen * 0.85);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawRealisticBrow(false);
    drawRealisticBrow(true);

    // 4. Multi-Layered Realistic Eyes
    const drawRealisticEye = (cx: number, cy: number, isRight: boolean) => {
      const s = isRight ? 1 : -1;
      const innerX = cx - s * 33;
      const outerX = cx + s * 35;

      // Soft warm eyelid shadow wash
      const lidShadow = ctx.createRadialGradient(cx, cy - 6, 4, cx, cy - 4, 42);
      lidShadow.addColorStop(0, isMale ? 'rgba(155, 102, 88, 0.14)' : 'rgba(182, 114, 104, 0.18)');
      lidShadow.addColorStop(1, 'rgba(182, 114, 104, 0)');
      ctx.fillStyle = lidShadow;
      ctx.fillRect(cx - 46, cy - 38, 92, 58);

      // Double-eyelid crease
      ctx.strokeStyle = 'rgba(134, 82, 72, 0.46)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(innerX + s * 4, cy - 8);
      ctx.quadraticCurveTo(cx, cy - 25, outerX - s * 2, cy - 9);
      ctx.stroke();

      if (expression === 'pain') {
        // Tightly squeezed wincing eyes (> <) in pain
        ctx.strokeStyle = '#1f1212';
        ctx.lineWidth = 4.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(innerX, cy + 4);
        ctx.lineTo(cx, cy - 3);
        ctx.lineTo(outerX, cy + 6);
        ctx.stroke();
        // Extra squeeze wrinkle beneath eye
        ctx.strokeStyle = 'rgba(128, 72, 66, 0.55)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(innerX + s * 6, cy + 12);
        ctx.quadraticCurveTo(cx, cy + 7, outerX - s * 4, cy + 13);
        ctx.stroke();
        return;
      }

      if (expression === 'blink') {
        ctx.strokeStyle = '#231515';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(innerX, cy + 2);
        ctx.quadraticCurveTo(cx, cy + 11, outerX, cy + 1);
        ctx.stroke();
        return;
      }

      const eyeOpenH =
        expression === 'happy'
          ? 13.5
          : expression === 'surprised'
            ? 19.5
            : isAngry
              ? 15.2
              : 17.0;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(innerX, cy + (isAngry ? 5 : 3));
      ctx.quadraticCurveTo(
        cx - s * 4,
        cy - eyeOpenH * (isAngry ? 0.96 : 1.15),
        outerX,
        cy - (isAngry ? 4 : 1)
      );
      ctx.quadraticCurveTo(cx + s * 4, cy + eyeOpenH * 0.95, innerX, cy + (isAngry ? 5 : 3));
      ctx.closePath();

      // Sclera with natural upper-lid ambient shadow & soft inner-corner pink tint
      const scleraGrad = ctx.createLinearGradient(cx, cy - eyeOpenH, cx, cy + eyeOpenH);
      scleraGrad.addColorStop(0, '#cfc8cc');
      scleraGrad.addColorStop(0.28, '#fbf9fa');
      scleraGrad.addColorStop(0.85, '#f6f1f1');
      scleraGrad.addColorStop(1, '#e8dedf');
      ctx.fillStyle = scleraGrad;
      ctx.fill();
      ctx.clip();

      // Caruncle (soft pink inner eye corner)
      ctx.fillStyle = 'rgba(218, 128, 130, 0.48)';
      ctx.beginPath();
      ctx.ellipse(innerX + s * 3, cy + 3, 5.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      const irisR = 16.0;
      const irisY = cy - (isAngry ? 1.5 : 0.4);

      // Dark outer limbal ring
      ctx.fillStyle = '#18100f';
      ctx.beginPath();
      ctx.arc(cx, irisY, irisR, 0, Math.PI * 2);
      ctx.fill();

      // Rich layered iris gradient
      const irisGrad = ctx.createRadialGradient(cx, irisY + 4, 2, cx, irisY, irisR - 1.2);
      irisGrad.addColorStop(0, '#160e0e');
      irisGrad.addColorStop(0.35, palette.eyeColor);
      irisGrad.addColorStop(0.78, palette.eyeColor);
      irisGrad.addColorStop(1, '#1a100f');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(cx, irisY, irisR - 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Subtle warm lower-iris crescent luminescence & radial iris fibers
      ctx.strokeStyle = 'rgba(255, 224, 186, 0.24)';
      ctx.lineWidth = 1.0;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 6.8, irisY + Math.sin(ang) * 6.8);
        ctx.lineTo(cx + Math.cos(ang) * (irisR - 2.4), irisY + Math.sin(ang) * (irisR - 2.4));
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 212, 162, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, irisY + 6.5, 6.2, 0, Math.PI);
      ctx.fill();

      // Deep pupil
      ctx.fillStyle = '#0b0809';
      ctx.beginPath();
      ctx.arc(cx, irisY, isAngry ? 7.2 : 6.6, 0, Math.PI * 2);
      ctx.fill();

      // Primary + secondary glossy catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx - 5.0, irisY - 5.2, 3.6, 2.7, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(cx + 4.8, irisY + 4.2, 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtle lower lash waterline
      ctx.strokeStyle = 'rgba(116, 74, 68, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(innerX + s * 6, cy + 5);
      ctx.quadraticCurveTo(cx + s * 4, cy + eyeOpenH * 0.96, outerX - s * 2, cy + 1);
      ctx.stroke();

      // Crisp upper lash line
      ctx.strokeStyle = '#180f11';
      ctx.lineWidth = isMale ? 2.9 : 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(innerX, cy + (isAngry ? 5 : 3));
      ctx.quadraticCurveTo(
        cx - s * 4,
        cy - eyeOpenH * (isAngry ? 0.98 : 1.16),
        outerX + (isMale ? 0 : s * 4.5),
        cy - (isAngry ? 4.5 : 2.5)
      );
      ctx.stroke();

      if (!isMale && !palette.isChild) {
        ctx.lineWidth = 1.3;
        for (let i = 1; i <= 7; i++) {
          const t = i / 7.8;
          const lx = THREE.MathUtils.lerp(innerX + s * 6, outerX, t);
          const ly = cy - Math.sin(t * Math.PI) * (eyeOpenH * 0.86) + (1 - t) * 2;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + s * (2.0 + t * 4.2), ly - (2.8 + t * 2.8));
          ctx.stroke();
        }
      }
    };

    drawRealisticEye(178, 224, false);
    drawRealisticEye(334, 224, true);

    // 5. Realistic Multi-Tone Lips with Soft Gloss Highlight
    const mouthY = 344;
    if (isAngry) {
      ctx.fillStyle = '#4a141c';
      ctx.beginPath();
      ctx.moveTo(222, mouthY + 8);
      ctx.quadraticCurveTo(256, mouthY - 14, 290, mouthY + 8);
      ctx.quadraticCurveTo(256, mouthY + 22, 222, mouthY + 8);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fff9f6';
      ctx.beginPath();
      ctx.moveTo(230, mouthY + 1);
      ctx.quadraticCurveTo(256, mouthY - 7, 282, mouthY + 1);
      ctx.lineTo(278, mouthY + 7);
      ctx.quadraticCurveTo(256, mouthY + 3, 234, mouthY + 7);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = palette.lipColor;
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.moveTo(222, mouthY + 8);
      ctx.quadraticCurveTo(256, mouthY - 14, 290, mouthY + 8);
      ctx.quadraticCurveTo(256, mouthY + 22, 222, mouthY + 8);
      ctx.closePath();
      ctx.stroke();
    } else if (expression === 'pain') {
      // Grimacing open mouth with clenched teeth in pain
      ctx.fillStyle = '#5a1820';
      ctx.beginPath();
      ctx.moveTo(220, mouthY + 9);
      ctx.quadraticCurveTo(256, mouthY - 11, 292, mouthY + 9);
      ctx.quadraticCurveTo(256, mouthY + 24, 220, mouthY + 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8f2ee';
      ctx.fillRect(232, mouthY + 1, 48, 7);
      ctx.strokeStyle = palette.lipColor;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(220, mouthY + 9);
      ctx.quadraticCurveTo(256, mouthY - 11, 292, mouthY + 9);
      ctx.quadraticCurveTo(256, mouthY + 24, 220, mouthY + 9);
      ctx.closePath();
      ctx.stroke();
    } else {
      const isSmile = expression === 'smile' || expression === 'happy';
      const cornerLift = isSmile ? -4.5 : expression === 'thinking' ? -1.5 : 0;
      const mouthHalfW = isSmile ? 36 : 31.5;

      // Soft under-lip shadow
      const underLip = ctx.createRadialGradient(256, mouthY + 21, 2, 256, mouthY + 21, 24);
      underLip.addColorStop(0, 'rgba(136, 78, 70, 0.24)');
      underLip.addColorStop(1, 'rgba(136, 78, 70, 0)');
      ctx.fillStyle = underLip;
      ctx.fillRect(226, mouthY + 8, 60, 26);

      // Upper lip gradient
      const upGrad = ctx.createLinearGradient(256, mouthY - 12, 256, mouthY + 3);
      upGrad.addColorStop(0, palette.lipColor);
      upGrad.addColorStop(1, '#9e3f47');
      ctx.fillStyle = upGrad;
      ctx.beginPath();
      ctx.moveTo(256 - mouthHalfW, mouthY + cornerLift);
      ctx.quadraticCurveTo(256 - 16, mouthY - (isMale ? 8.5 : 11.2), 256 - 7, mouthY - (isMale ? 8.5 : 10.6));
      ctx.quadraticCurveTo(256, mouthY - 7.4, 256 + 7, mouthY - (isMale ? 8.5 : 10.6));
      ctx.quadraticCurveTo(256 + 16, mouthY - (isMale ? 8.5 : 11.2), 256 + mouthHalfW, mouthY + cornerLift);
      ctx.quadraticCurveTo(256, mouthY + (isSmile ? 2.4 : 1.5), 256 - mouthHalfW, mouthY + cornerLift);
      ctx.closePath();
      ctx.fill();

      // Lower lip gradient
      const lowGrad = ctx.createLinearGradient(256, mouthY + 1, 256, mouthY + 18);
      lowGrad.addColorStop(0, palette.lipColor);
      lowGrad.addColorStop(0.6, palette.lipColor);
      lowGrad.addColorStop(1, 'rgba(182, 86, 94, 0.72)');
      ctx.fillStyle = lowGrad;
      ctx.beginPath();
      ctx.moveTo(256 - mouthHalfW, mouthY + cornerLift);
      ctx.quadraticCurveTo(256, mouthY + (isSmile ? 2.4 : 1.5), 256 + mouthHalfW, mouthY + cornerLift);
      ctx.quadraticCurveTo(256 + 19, mouthY + (isMale ? 13.5 : 16.8), 256, mouthY + (isMale ? 14 : 17.2));
      ctx.quadraticCurveTo(256 - 19, mouthY + (isMale ? 13.5 : 16.8), 256 - mouthHalfW, mouthY + cornerLift);
      ctx.closePath();
      ctx.fill();

      if (expression === 'happy') {
        ctx.fillStyle = '#fffaf8';
        ctx.beginPath();
        ctx.moveTo(234, mouthY - 0.5);
        ctx.quadraticCurveTo(256, mouthY + 1.5, 278, mouthY - 0.5);
        ctx.quadraticCurveTo(256, mouthY + 6.5, 234, mouthY - 0.5);
        ctx.closePath();
        ctx.fill();
      }

      // Delicate lower lip specular gloss (natural moisture)
      if (!isMale) {
        ctx.fillStyle = 'rgba(255, 246, 244, 0.36)';
        ctx.beginPath();
        ctx.ellipse(256, mouthY + 8.5, 11.5, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(104, 34, 42, 0.72)';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(256 - mouthHalfW, mouthY + cornerLift);
      ctx.quadraticCurveTo(256 - 12, mouthY + 1.5, 256, mouthY + 0.5);
      ctx.quadraticCurveTo(256 + 12, mouthY + 1.5, 256 + mouthHalfW, mouthY + cornerLift);
      ctx.stroke();
    }

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

const _sharedFaceTexCache = new Map<string, THREE.CanvasTexture>();

function getOrCreateCachedFaceTexture(
  palette: ChibiPalette,
  expression: ChibiExpression,
  maxAniso: number
): THREE.CanvasTexture {
  const key = `${palette.gender}|${palette.skin}|${palette.hair}|${palette.eyeColor}|${palette.lipColor}|${expression}`;
  let tex = _sharedFaceTexCache.get(key);
  if (!tex) {
    tex = drawPrettyHumanFaceTexture(palette, expression, maxAniso);
    _sharedFaceTexCache.set(key, tex);
  }
  return tex;
}

export function useChibiExpressionTextures(palette: ChibiPalette) {
  const { gl } = useThree();
  const maxAniso = useMemo(() => Math.min(4, gl.capabilities.getMaxAnisotropy()), [gl]);

  return useMemo(() => {
    const exprs: ChibiExpression[] = [
      'neutral',
      'smile',
      'blink',
      'surprised',
      'thinking',
      'happy',
      'angry',
      'pain'
    ];
    const map = {} as Record<ChibiExpression, THREE.CanvasTexture>;
    // Lazy property getters: only draw an expression canvas the first time an NPC actually displays it,
    // and share identical cached textures across NPCs to prevent Frame-0 VRAM/CPU freezes!
    for (const ex of exprs) {
      Object.defineProperty(map, ex, {
        enumerable: true,
        configurable: false,
        get() {
          return getOrCreateCachedFaceTexture(palette, ex, maxAniso);
        }
      });
    }
    return map;
  }, [palette, maxAniso]);
}

function RealisticHumanHairAssembly({
  style,
  hairColor,
  ribbonColor,
  withBaristaCap = false,
  withSecurityCap = false
}: {
  style: ChibiHairVariant;
  hairColor: string;
  ribbonColor: string;
  withBaristaCap?: boolean;
  withSecurityCap?: boolean;
}) {
  const crownGeo = useMemo(() => getSharedSculptedHairCrownGeometry(), []);
  const hairBump = useMemo(() => getSharedHairSheenBump(), []);
  const resolvedStyle: Exclude<ChibiHairVariant, 'twin_buns'> =
    style === 'twin_buns' ? 'low_bun' : style;

  const securityOfficerCap = withSecurityCap ? (
    <group position={[0, 0.066, 0.004]} name="securityOfficerPeakedCap">
      {/* Crisp Navy Officer Crown */}
      <mesh position={[0, 0.022, -0.006]} scale={[1.06, 0.54, 1.12]} castShadow>
        <cylinderGeometry args={[0.118, 0.104, 0.075, 24]} />
        <meshStandardMaterial color="#182f52" roughness={0.54} />
      </mesh>
      {/* Black Hat Band with Golden Officer Cord */}
      <mesh position={[0, -0.004, 0]} scale={[1.01, 1, 1.07]}>
        <cylinderGeometry args={[0.105, 0.106, 0.032, 24]} />
        <meshStandardMaterial color="#111622" roughness={0.36} />
      </mesh>
      <mesh position={[0, -0.012, 0.014]} rotation={[Math.PI * 0.5, 0, 0]} scale={[1.02, 1.04, 1]}>
        <torusGeometry args={[0.102, 0.0045, 8, 24, Math.PI]} />
        <meshStandardMaterial color="#e5b83b" roughness={0.26} metalness={0.82} />
      </mesh>
      {/* Glossy Black Patent Visor Brim */}
      <mesh position={[0, -0.018, 0.106]} rotation={[0.18, 0, 0]} scale={[1.0, 0.18, 1.24]} castShadow>
        <cylinderGeometry args={[0.088, 0.094, 0.024, 18, 1, false, -Math.PI * 0.5, Math.PI]} />
        <meshPhysicalMaterial color="#0f1116" roughness={0.14} metalness={0.22} clearcoat={0.95} />
      </mesh>
      {/* Metallic Gold & Silver Security Shield Cap Emblem */}
      <mesh position={[0, 0.024, 0.118]}>
        <cylinderGeometry args={[0.016, 0.012, 0.008, 6]} />
        <meshStandardMaterial color="#f0c84b" roughness={0.22} metalness={0.88} />
      </mesh>
    </group>
  ) : null;

  if (resolvedStyle === 'short_male') {
    return (
      <group name="maleShortHairAssembly">
        {/* Clean tapered masculine crown & nape */}
        <mesh geometry={crownGeo} scale={[0.985, 0.99, 0.985]} castShadow receiveShadow>
          <meshStandardMaterial
            color={hairColor}
            bumpMap={hairBump}
            bumpScale={0.006}
            roughness={0.62}
            metalness={0.04}
          />
        </mesh>
        {/* Modern Vietnamese male side-parted textured top quiff / fringe */}
        {!withSecurityCap && (
          <mesh
            position={[0.012, 0.086, 0.064]}
            rotation={[0.16, 0.18, -0.16]}
            scale={[1.05, 0.44, 0.52]}
            castShadow
          >
            <sphereGeometry args={[0.068, 18, 14]} />
            <meshStandardMaterial color={hairColor} bumpMap={hairBump} bumpScale={0.006} roughness={0.62} />
          </mesh>
        )}
        {/* Neat masculine short sideburns */}
        {([-1, 1] as const).map((s) => (
          <mesh
            key={s}
            position={[s * 0.088, 0.012, 0.022]}
            scale={[0.22, 0.65, 0.36]}
            castShadow
          >
            <boxGeometry args={[0.04, 0.075, 0.055]} />
            <meshStandardMaterial color={hairColor} roughness={0.68} />
          </mesh>
        ))}
        {securityOfficerCap}
      </group>
    );
  }

  return (
    <group name="humanHairAssembly">
      <mesh geometry={crownGeo} castShadow receiveShadow>
        <meshStandardMaterial
          color={hairColor}
          bumpMap={hairBump}
          bumpScale={0.007}
          roughness={0.60}
          metalness={0.04}
        />
      </mesh>

      {/* Soft side-parted front bangs */}
      <mesh
        position={[-0.036, 0.068, 0.082]}
        rotation={[0.22, -0.26, 0.28]}
        scale={[0.88, 0.56, 0.36]}
        castShadow
      >
        <sphereGeometry args={[0.056, 18, 14]} />
        <meshStandardMaterial color={hairColor} roughness={0.74} metalness={0.0} />
      </mesh>
      <mesh
        position={[0.034, 0.072, 0.080]}
        rotation={[0.20, 0.28, -0.32]}
        scale={[0.96, 0.54, 0.36]}
        castShadow
      >
        <sphereGeometry args={[0.058, 18, 14]} />
        <meshStandardMaterial color={hairColor} roughness={0.74} metalness={0.0} />
      </mesh>

      {/* Temple & jawline-framing side locks */}
      <mesh
        position={[-0.088, -0.016, 0.028]}
        rotation={[0.06, 0.14, 0.08]}
        scale={[0.38, 1.05, 0.62]}
        castShadow
      >
        <capsuleGeometry args={[0.034, 0.078, 8, 12]} />
        <meshStandardMaterial color={hairColor} roughness={0.74} />
      </mesh>
      <mesh
        position={[0.088, -0.016, 0.028]}
        rotation={[0.06, -0.14, -0.08]}
        scale={[0.38, 1.05, 0.62]}
        castShadow
      >
        <capsuleGeometry args={[0.034, 0.078, 8, 12]} />
        <meshStandardMaterial color={hairColor} roughness={0.74} />
      </mesh>

      {resolvedStyle === 'long_straight' && (
        <group>
          <mesh position={[0, -0.145, -0.066]} rotation={[-0.10, 0, 0]} scale={[1.04, 1.0, 0.52]} castShadow>
            <capsuleGeometry args={[0.088, 0.22, 10, 18]} />
            <meshStandardMaterial color={hairColor} roughness={0.72} />
          </mesh>
          {([-1, 1] as const).map((s) => (
            <mesh
              key={s}
              position={[s * 0.076, -0.125, 0.024]}
              rotation={[0.12, 0, -s * 0.06]}
              scale={[0.45, 1.0, 0.48]}
              castShadow
            >
              <capsuleGeometry args={[0.036, 0.14, 8, 12]} />
              <meshStandardMaterial color={hairColor} roughness={0.72} />
            </mesh>
          ))}
        </group>
      )}

      {resolvedStyle === 'shoulder_layered' && (
        <group>
          <mesh position={[0, -0.072, -0.044]} rotation={[-0.06, 0, 0]} scale={[1.05, 1.0, 0.68]} castShadow>
            <cylinderGeometry args={[0.092, 0.104, 0.155, 24]} />
            <meshStandardMaterial color={hairColor} roughness={0.74} />
          </mesh>
          <mesh position={[0, -0.132, -0.024]} rotation={[Math.PI * 0.5, 0, 0]} scale={[1.02, 0.88, 0.75]}>
            <torusGeometry args={[0.088, 0.022, 10, 24, Math.PI * 1.32]} />
            <meshStandardMaterial color={hairColor} roughness={0.74} />
          </mesh>
        </group>
      )}

      {resolvedStyle === 'side_lob' && (
        <group>
          <mesh position={[0, -0.092, -0.048]} scale={[1.04, 1.0, 0.64]} castShadow>
            <capsuleGeometry args={[0.086, 0.12, 10, 16]} />
            <meshStandardMaterial color={hairColor} roughness={0.74} />
          </mesh>
          <mesh position={[0.086, 0.025, 0.056]} rotation={[0, 0.48, -0.18]}>
            <boxGeometry args={[0.028, 0.007, 0.008]} />
            <meshStandardMaterial color="#e5c17b" roughness={0.26} metalness={0.78} />
          </mesh>
        </group>
      )}

      {resolvedStyle === 'ponytail_neat' && (
        <group position={[0, 0.018, -0.106]}>
          <mesh rotation={[0.35, 0, 0]}>
            <torusGeometry args={[0.024, 0.0085, 10, 18]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.48} />
          </mesh>
          <mesh position={[0, -0.082, -0.036]} rotation={[0.32, 0, 0]} scale={[0.76, 1.12, 0.72]} castShadow>
            <capsuleGeometry args={[0.038, 0.14, 10, 16]} />
            <meshStandardMaterial color={hairColor} roughness={0.73} />
          </mesh>
        </group>
      )}

      {resolvedStyle === 'low_bun' && (
        <group position={[0, -0.048, -0.102]}>
          <mesh scale={[1.08, 0.94, 0.88]} castShadow>
            <sphereGeometry args={[0.046, 18, 14]} />
            <meshStandardMaterial color={hairColor} roughness={0.73} />
          </mesh>
          <mesh rotation={[0.25, 0, 0]}>
            <torusGeometry args={[0.038, 0.007, 8, 20]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.45} />
          </mesh>
        </group>
      )}

      {resolvedStyle === 'half_up' && (
        <group>
          <mesh position={[0, -0.118, -0.062]} rotation={[-0.08, 0, 0]} scale={[1.02, 1.0, 0.54]} castShadow>
            <capsuleGeometry args={[0.085, 0.16, 10, 16]} />
            <meshStandardMaterial color={hairColor} roughness={0.73} />
          </mesh>
          <mesh position={[0, 0.022, -0.106]}>
            <boxGeometry args={[0.044, 0.015, 0.014]} />
            <meshStandardMaterial color={ribbonColor} roughness={0.38} />
          </mesh>
        </group>
      )}

      {/* Authentic Highlands Coffee Puffy Black Barista Beret Cap with White Contrast Stitching & Rim Text */}
      {withBaristaCap && (
        <group position={[0, 0.058, 0.002]}>
          {/* Fitted black head band rim */}
          <mesh position={[0, -0.006, 0]} castShadow>
            <cylinderGeometry args={[0.109, 0.111, 0.032, 22]} />
            <meshStandardMaterial color="#16171b" roughness={0.68} />
          </mesh>
          {/* Subtle white contrast stitching trim ring around beret base */}
          <mesh position={[0, 0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.109, 0.0022, 6, 28]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
          </mesh>
          {/* Puffy tilted baker/barista beret crown */}
          <mesh position={[0, 0.032, -0.006]} rotation={[-0.12, 0, 0.05]} scale={[1.14, 0.56, 1.16]} castShadow>
            <sphereGeometry args={[0.108, 22, 14]} />
            <meshStandardMaterial color="#191a1f" roughness={0.72} />
          </mesh>
          {/* Crisp white HIGHLANDS embroidery on front cap rim */}
          <Text
            position={[0, -0.004, 0.112]}
            fontSize={0.017}
            fontWeight={800}
            letterSpacing={0.08}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            HIGHLANDS
          </Text>
        </group>
      )}
    </group>
  );
}

function HandHeldNpcProp({
  propKind,
  secondaryColor = '#ff85b3',
  bagSeed = 17,
  balloonColor,
  isLeftHand = false
}: {
  propKind?: NpcPropKind;
  secondaryColor?: string;
  bagSeed?: number;
  balloonColor?: string;
  isLeftHand?: boolean;
}) {
  if (!propKind || propKind === 'none') return null;

  // Bright, cheerful multi-brand & multi-size shopping bags across AEON Mall boutiques!
  const BRIGHT_SHOP_BAGS: ReadonlyArray<{
    body: string;
    accent: string;
    handle: string;
    label: string;
    labelColor: string;
    thickness: number;
    height: number;
    width: number;
    style: 'square_badge' | 'band' | 'stripes';
  }> = [
    // 0. UNIQLO — crisp snow white with bright red logo square (large apparel bag)
    {
      body: '#ffffff',
      accent: '#ef1d26',
      handle: '#ebe5dc',
      label: 'UNIQLO',
      labelColor: '#ffffff',
      thickness: 0.068,
      height: 0.255,
      width: 0.225,
      style: 'square_badge'
    },
    // 1. VASCARA — bright rose pink with creamy white band (medium-tall fashion bag)
    {
      body: '#ff85b3',
      accent: '#fff7fa',
      handle: '#ffd966',
      label: 'VASCARA',
      labelColor: '#d93678',
      thickness: 0.060,
      height: 0.265,
      width: 0.195,
      style: 'band'
    },
    // 2. PNJ — bright champagne cream with royal blue luxury ribbon (compact jewelry pouch)
    {
      body: '#fff5cf',
      accent: '#1f6ee5',
      handle: '#f0c44d',
      label: 'PNJ',
      labelColor: '#ffffff',
      thickness: 0.048,
      height: 0.165,
      width: 0.135,
      style: 'band'
    },
    // 3. WINMART — sunny bright yellow with red label (large sturdy supermarket bag)
    {
      body: '#ffe140',
      accent: '#e61c2e',
      handle: '#fffae0',
      label: 'WinMart',
      labelColor: '#ffffff',
      thickness: 0.080,
      height: 0.285,
      width: 0.245,
      style: 'band'
    },
    // 4. MINT BOUTIQUE — bright pastel mint with crisp white stripes (tall slim tote)
    {
      body: '#6ce8c8',
      accent: '#ffffff',
      handle: '#e2fbf4',
      label: 'MINT',
      labelColor: '#128568',
      thickness: 0.056,
      height: 0.290,
      width: 0.180,
      style: 'stripes'
    },
    // 5. HIGHLANDS — bright warm cream with crimson diamond badge (compact cafe bag)
    {
      body: '#fff7ea',
      accent: '#d92632',
      handle: '#d92632',
      label: 'CAFE',
      labelColor: '#ffffff',
      thickness: 0.062,
      height: 0.195,
      width: 0.165,
      style: 'square_badge'
    },
    // 6. CORAL FASHION — bright coral-peach with buttercream band (wide boutique tote)
    {
      body: '#ff8460',
      accent: '#fff5e6',
      handle: '#fff5e6',
      label: 'CORAL',
      labelColor: '#d44824',
      thickness: 0.072,
      height: 0.235,
      width: 0.255,
      style: 'band'
    },
    // 7. SKY SPORT — bright sky blue with crisp white twin stripes (big sports bag)
    {
      body: '#66c9ff',
      accent: '#ffffff',
      handle: '#e6f6ff',
      label: 'SPORT',
      labelColor: '#0e69a8',
      thickness: 0.076,
      height: 0.275,
      width: 0.230,
      style: 'stripes'
    },
    // 8. LILAC BEAUTY — bright soft lavender with snowy white badge (small cosmetics bag)
    {
      body: '#cfa6ff',
      accent: '#ffffff',
      handle: '#f4ebff',
      label: 'LILAC',
      labelColor: '#6d39b8',
      thickness: 0.048,
      height: 0.175,
      width: 0.145,
      style: 'square_badge'
    },
    // 9. SUNSHINE KIDS — bright apricot gold with sky-blue band (medium cheerful tote)
    {
      body: '#ffc043',
      accent: '#38bdf8',
      handle: '#fff7e0',
      label: 'KIDS',
      labelColor: '#ffffff',
      thickness: 0.064,
      height: 0.220,
      width: 0.190,
      style: 'band'
    }
  ];

  const renderBrightShopBag = (
    spec: (typeof BRIGHT_SHOP_BAGS)[number],
    offsetPos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    keyTag?: string
  ) => {
    const handleR = Math.min(0.046, Math.max(0.028, spec.width * 0.20));
    const bodyCenterY = -(handleR + spec.height * 0.5);
    const halfT = spec.thickness * 0.5 + 0.0014;
    return (
      <group key={keyTag} position={offsetPos} rotation={rot}>
        {/* Handle loop gripped inside palm (top of loop at y = 0) */}
        <mesh position={[0, -handleR, 0]} rotation={[0, Math.PI * 0.5, 0]}>
          <torusGeometry args={[handleR, 0.004, 6, 16, Math.PI]} />
          <meshStandardMaterial color={spec.handle} roughness={0.42} />
        </mesh>
        {/* Bright glossy paper bag body */}
        <mesh position={[0, bodyCenterY, 0]} castShadow>
          <boxGeometry args={[spec.thickness, spec.height, spec.width]} />
          <meshStandardMaterial color={spec.body} roughness={0.42} />
        </mesh>
        {/* Top folded rim cuff */}
        <mesh position={[0, -handleR - 0.011, 0]}>
          <boxGeometry args={[spec.thickness + 0.003, 0.022, spec.width + 0.003]} />
          <meshStandardMaterial color={spec.handle} roughness={0.46} />
        </mesh>
        {/* Distinct shop branding motif on both sides */}
        {([-1, 1] as const).map((s) => (
          <group
            key={s}
            position={[s * halfT, bodyCenterY, 0]}
            rotation={[0, s * Math.PI * 0.5, 0]}
          >
            {spec.style === 'square_badge' && (
              <mesh>
                <planeGeometry args={[spec.width * 0.38, spec.width * 0.38]} />
                <meshStandardMaterial color={spec.accent} roughness={0.38} />
              </mesh>
            )}
            {spec.style === 'band' && (
              <mesh>
                <planeGeometry args={[spec.width * 0.90, spec.height * 0.26]} />
                <meshStandardMaterial color={spec.accent} roughness={0.40} />
              </mesh>
            )}
            {spec.style === 'stripes' && (
              <>
                <mesh position={[0, spec.height * 0.22, 0]}>
                  <planeGeometry args={[spec.width * 0.88, spec.height * 0.11]} />
                  <meshStandardMaterial color={spec.accent} roughness={0.40} />
                </mesh>
                <mesh position={[0, -spec.height * 0.22, 0]}>
                  <planeGeometry args={[spec.width * 0.88, spec.height * 0.11]} />
                  <meshStandardMaterial color={spec.accent} roughness={0.40} />
                </mesh>
              </>
            )}
            <Text
              position={[0, 0, 0.0015]}
              fontSize={Math.min(0.032, spec.width * 0.155)}
              fontWeight={800}
              color={spec.labelColor}
              anchorX="center"
              anchorY="middle"
            >
              {spec.label}
            </Text>
          </group>
        ))}
      </group>
    );
  };

  const seedInt = Math.abs(Math.floor(bagSeed ?? 17));
  const primarySpec = BRIGHT_SHOP_BAGS[seedInt % BRIGHT_SHOP_BAGS.length];
  const secondaryRightSpec = BRIGHT_SHOP_BAGS[(seedInt + 3) % BRIGHT_SHOP_BAGS.length];
  const leftMainSpec = BRIGHT_SHOP_BAGS[(seedInt + 5) % BRIGHT_SHOP_BAGS.length];
  const leftMiniSpec = BRIGHT_SHOP_BAGS[(seedInt + 8) % BRIGHT_SHOP_BAGS.length];

  // Left hand holds bright multi-shop bags when carrying dual_bags
  if (isLeftHand) {
    if (propKind !== 'dual_bags') return null;
    return (
      <group position={[0.022, -0.238, 0.008]}>
        {renderBrightShopBag(leftMainSpec, [0, 0, 0], [0, 0, 0], 'left-main')}
        {renderBrightShopBag(leftMiniSpec, [0.044, -0.006, 0.022], [0, -0.10, 0.04], 'left-mini')}
      </group>
    );
  }

  if (propKind === 'bag' || propKind === 'dual_bags') {
    return (
      <group position={[-0.022, -0.238, 0.008]}>
        {renderBrightShopBag(primarySpec, [0, 0, 0], [0, 0, 0], 'right-main')}
        {propKind === 'dual_bags' &&
          renderBrightShopBag(
            secondaryRightSpec,
            [-0.045, -0.006, -0.024],
            [0, 0.10, -0.04],
            'right-second'
          )}
      </group>
    );
  }

  if (propKind === 'balloon') {
    const col = balloonColor ?? secondaryColor ?? '#ff4d8d';
    // Counter-rotate forearm pitch so the helium balloon string always floats straight UP toward the mall ceiling!
    return (
      <group position={[-0.015, -0.235, 0.012]} rotation={[1.08, 0, 0.08]} name="childHeliumBalloon">
        {/* Crisp white taut string rising straight up from child's hand */}
        <mesh position={[0, 0.44, 0]}>
          <cylinderGeometry args={[0.0028, 0.0028, 0.88, 6]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.65} />
        </mesh>
        {/* Little curling ribbon tail near the knot */}
        <mesh position={[0.012, 0.78, -0.006]} rotation={[0.14, 0.2, -0.24]}>
          <cylinderGeometry args={[0.003, 0.0018, 0.14, 6]} />
          <meshStandardMaterial color="#fff1a8" roughness={0.42} />
        </mesh>
        {/* Balloon neck knot */}
        <mesh position={[0, 0.885, 0]}>
          <coneGeometry args={[0.020, 0.030, 10]} />
          <meshStandardMaterial color={col} roughness={0.28} />
        </mesh>
        {/* Glossy buoyant helium balloon */}
        <mesh position={[0, 1.07, 0]} scale={[1.0, 1.18, 1.0]} castShadow>
          <sphereGeometry args={[0.165, 22, 18]} />
          <meshPhysicalMaterial
            color={col}
            roughness={0.14}
            metalness={0.04}
            clearcoat={0.92}
            clearcoatRoughness={0.10}
          />
        </mesh>
        {/* Cute specular highlight patch on balloon */}
        <mesh position={[-0.055, 1.14, 0.125]} rotation={[-0.35, -0.4, 0.2]} scale={[0.55, 1.0, 0.35]}>
          <sphereGeometry args={[0.036, 10, 8]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.55} />
        </mesh>
      </group>
    );
  }

  if (propKind === 'cup') {
    return (
      <group position={[0.016, -0.082, 0.048]} rotation={[0.38, 0, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.033, 0.025, 0.105, 16]} />
          <meshStandardMaterial color="#d8b38c" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.005, 0]}>
          <cylinderGeometry args={[0.0315, 0.0285, 0.038, 16]} />
          <meshStandardMaterial color="#b22830" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.054, 0]}>
          <sphereGeometry args={[0.033, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.62} roughness={0.12} />
        </mesh>
        <mesh position={[0.005, 0.082, 0]} rotation={[0, 0, -0.15]}>
          <cylinderGeometry args={[0.0035, 0.0035, 0.065, 8]} />
          <meshStandardMaterial color="#2a7a4c" roughness={0.3} />
        </mesh>
      </group>
    );
  }

  if (propKind === 'cup_tray') {
    return (
      <group position={[-0.04, -0.10, 0.08]} rotation={[0.62, 0, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.13, 0.12, 0.016, 18]} />
          <meshStandardMaterial color="#241c18" roughness={0.42} />
        </mesh>
        {([-0.045, 0.045] as const).map((cx, ci) => (
          <group key={ci} position={[cx, 0.052, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.028, 0.022, 0.09, 12]} />
              <meshStandardMaterial color={ci === 0 ? '#cfa072' : '#75ad5b'} roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.005, 0]}>
              <cylinderGeometry args={[0.027, 0.024, 0.030, 12]} />
              <meshStandardMaterial color="#b22830" roughness={0.36} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (propKind === 'basket') {
    return (
      <group position={[0.02, -0.16, 0.05]}>
        <mesh castShadow>
          <boxGeometry args={[0.22, 0.15, 0.30]} />
          <meshStandardMaterial color="#e31837" roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.078, 0]}>
          <boxGeometry args={[0.24, 0.022, 0.32]} />
          <meshStandardMaterial color="#ffd400" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.09, 0]} rotation={[0, Math.PI * 0.5, 0]}>
          <torusGeometry args={[0.10, 0.008, 8, 18, Math.PI]} />
          <meshStandardMaterial color="#22252d" roughness={0.4} />
        </mesh>
        <mesh position={[-0.04, 0.08, -0.05]}>
          <boxGeometry args={[0.07, 0.09, 0.08]} />
          <meshStandardMaterial color="#2f9e5b" roughness={0.5} />
        </mesh>
        <mesh position={[0.04, 0.085, 0.05]}>
          <cylinderGeometry args={[0.032, 0.032, 0.10, 12]} />
          <meshStandardMaterial color="#f5a623" roughness={0.4} />
        </mesh>
      </group>
    );
  }

  if (propKind === 'scanner') {
    return (
      <group position={[0.01, -0.085, 0.045]} rotation={[0.55, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.032, 0.095, 0.036]} />
          <meshStandardMaterial color="#232730" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.046, 0.024]} rotation={[0.35, 0, 0]} castShadow>
          <boxGeometry args={[0.044, 0.038, 0.072]} />
          <meshStandardMaterial color="#191c24" roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.052, 0.061]} rotation={[0.35, 0, 0]}>
          <planeGeometry args={[0.034, 0.016]} />
          <meshBasicMaterial color="#ff3b30" toneMapped={false} />
        </mesh>
      </group>
    );
  }

  if (propKind === 'cane') {
    return (
      <group position={[0.02, -0.06, 0.05]} rotation={[0.36, 0, 0]}>
        {/* Polished walnut cane shaft reaching the floor */}
        <mesh position={[0, -0.37, 0]} castShadow>
          <cylinderGeometry args={[0.012, 0.010, 0.74, 10]} />
          <meshStandardMaterial color="#6d4324" roughness={0.34} metalness={0.08} />
        </mesh>
        {/* Curved ergonomic wooden crook handle */}
        <mesh position={[0, 0.0, -0.028]} rotation={[0, Math.PI * 0.5, 0]} castShadow>
          <torusGeometry args={[0.034, 0.012, 8, 16, Math.PI]} />
          <meshStandardMaterial color="#5c361a" roughness={0.32} />
        </mesh>
        {/* Brass collar band */}
        <mesh position={[0, -0.03, 0]}>
          <cylinderGeometry args={[0.0135, 0.0135, 0.022, 10]} />
          <meshStandardMaterial color="#d4af37" roughness={0.25} metalness={0.85} />
        </mesh>
        {/* Non-slip black rubber tip */}
        <mesh position={[0, -0.745, 0]}>
          <cylinderGeometry args={[0.013, 0.016, 0.034, 10]} />
          <meshStandardMaterial color="#1e222a" roughness={0.85} />
        </mesh>
      </group>
    );
  }

  return null;
}

/**
 * Floor-flush WinMart rolling supermarket basket mounted directly at character root y = 0
 * so all 4 caster wheels ALWAYS ride smoothly on the marble floor without floating or tilting!
 */
function GroundedRollingBasket({ shoulderScale }: { shoulderScale: number }) {
  const bx = -(0.165 * shoulderScale + 0.055);
  return (
    <group position={[bx, 0, 0]} name="npcGroundedRollingWinmartBasket">
      {/* 4 Floor Caster Wheels: radius 0.028 centered at y = 0.028 -> bottom touches y = 0.000! */}
      {(
        [
          [-0.12, 0.028, -0.60],
          [0.12, 0.028, -0.60],
          [-0.12, 0.028, -0.30],
          [0.12, 0.028, -0.30]
        ] as const
      ).map(([wx, wy, wz], wi) => (
        <mesh key={wi} position={[wx, wy, wz]} rotation={[0, 0, Math.PI * 0.5]} castShadow>
          <cylinderGeometry args={[0.028, 0.028, 0.022, 12]} />
          <meshStandardMaterial color="#1a1d24" roughness={0.62} />
        </mesh>
      ))}

      {/* Truly Hollow Open-Top Red Rolling Basket Tub resting on wheel axle housing (zero white/solid core!) */}
      <group position={[0, 0.22, -0.45]}>
        {/* Bottom floor tray */}
        <mesh position={[0, -0.155, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.31, 0.024, 0.42]} />
          <meshStandardMaterial color="#b91222" roughness={0.42} />
        </mesh>
        {/* 4 thin open walls */}
        <mesh position={[0, 0, 0.20]} castShadow receiveShadow>
          <boxGeometry args={[0.31, 0.33, 0.02]} />
          <meshStandardMaterial color="#e0172b" roughness={0.36} />
        </mesh>
        <mesh position={[0, 0, -0.20]} castShadow receiveShadow>
          <boxGeometry args={[0.31, 0.33, 0.02]} />
          <meshStandardMaterial color="#e0172b" roughness={0.36} />
        </mesh>
        <mesh position={[-0.145, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.02, 0.33, 0.42]} />
          <meshStandardMaterial color="#d41427" roughness={0.36} />
        </mesh>
        <mesh position={[0.145, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.02, 0.33, 0.42]} />
          <meshStandardMaterial color="#d41427" roughness={0.36} />
        </mesh>
        {/* Open 4-rail red top perimeter rim (100% hollow center!) */}
        <mesh position={[0, 0.172, 0.205]}>
          <boxGeometry args={[0.34, 0.024, 0.028]} />
          <meshStandardMaterial color="#ef233c" roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.172, -0.205]}>
          <boxGeometry args={[0.34, 0.024, 0.028]} />
          <meshStandardMaterial color="#ef233c" roughness={0.32} />
        </mesh>
        <mesh position={[-0.155, 0.172, 0]}>
          <boxGeometry args={[0.028, 0.024, 0.44]} />
          <meshStandardMaterial color="#ef233c" roughness={0.32} />
        </mesh>
        <mesh position={[0.155, 0.172, 0]}>
          <boxGeometry args={[0.028, 0.024, 0.44]} />
          <meshStandardMaterial color="#ef233c" roughness={0.32} />
        </mesh>
        {/* Side white WinMart branding */}
        {([-1, 1] as const).map((s) => (
          <Text
            key={s}
            position={[s * 0.158, 0.01, 0]}
            rotation={[0, s * Math.PI * 0.5, 0]}
            fontSize={0.056}
            fontWeight={700}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            WinMart
          </Text>
        ))}

        {/* Realistic 3D Groceries Seated Inside the Hollow Rolling Basket */}
        <mesh position={[-0.068, 0.06, -0.09]} rotation={[0.08, 0.12, -0.06]} castShadow>
          <boxGeometry args={[0.095, 0.21, 0.105]} />
          <meshStandardMaterial color="#2a86d4" roughness={0.38} />
        </mesh>
        <mesh position={[0.068, 0.04, -0.08]} rotation={[-0.06, -0.18, 0.08]} castShadow>
          <boxGeometry args={[0.105, 0.18, 0.115]} />
          <meshStandardMaterial color="#f5c62a" roughness={0.40} />
        </mesh>
        <mesh position={[-0.078, 0.08, 0.06]} rotation={[0.14, 0, -0.10]} castShadow>
          <cylinderGeometry args={[0.034, 0.038, 0.24, 12]} />
          <meshStandardMaterial color="#f2b824" roughness={0.22} />
        </mesh>
        <mesh position={[0.078, 0.07, 0.08]} rotation={[-0.10, 0, 0.12]} castShadow>
          <cylinderGeometry args={[0.030, 0.034, 0.21, 12]} />
          <meshStandardMaterial color="#d91828" roughness={0.22} />
        </mesh>
        <mesh position={[0.0, 0.05, 0.01]} castShadow>
          <sphereGeometry args={[0.072, 10, 8]} />
          <meshStandardMaterial color="#349e48" roughness={0.58} />
        </mesh>
        <mesh position={[-0.02, 0.09, 0.12]} castShadow>
          <sphereGeometry args={[0.042, 10, 8]} />
          <meshStandardMaterial color="#d92424" roughness={0.36} />
        </mesh>
        <mesh position={[0.05, 0.09, 0.13]} castShadow>
          <sphereGeometry args={[0.040, 10, 8]} />
          <meshStandardMaterial color="#f29b24" roughness={0.42} />
        </mesh>
        <mesh position={[0.0, 0.12, -0.13]} rotation={[0.25, 0.2, 0.35]} castShadow>
          <capsuleGeometry args={[0.030, 0.16, 6, 10]} />
          <meshStandardMaterial color="#dca158" roughness={0.62} />
        </mesh>
      </group>

      {/* Twin angled black telescopic steel pull rods rising smoothly from front of basket (y=0.38, z=-0.25) to right hand grip (y=0.835, z=-0.085) */}
      {([-0.068, 0.068] as const).map((rx, ri) => (
        <mesh key={ri} position={[rx, 0.608, -0.168]} rotation={[0.35, 0, 0]} castShadow>
          <cylinderGeometry args={[0.0075, 0.0085, 0.49, 8]} />
          <meshStandardMaterial color="#1d2129" roughness={0.38} metalness={0.55} />
        </mesh>
      ))}
      {/* Black horizontal grip handle positioned cleanly right in the shopper's right hand */}
      <mesh position={[0, 0.836, -0.084]} rotation={[0, 0, Math.PI * 0.5]} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 0.17, 10]} />
        <meshStandardMaterial color="#181b22" roughness={0.42} />
      </mesh>
    </group>
  );
}

/**
 * Full floor-flush 3D Supermarket Shopping Cart ("xe chở giỏ hàng") pushed in front of family adults!
 * Mounted directly at character root y = 0 so all 4 swivel wheels stay locked on the marble floor.
 */
function GroundedShoppingCart() {
  return (
    <group position={[0, 0, 0]} name="npcGroundedShoppingCart">
      {/* 4 Swivel Caster Wheels flush on y = 0 (radius 0.042 -> center at y = 0.042) */}
      {(
        [
          [-0.21, 0.042, 0.38],
          [0.21, 0.042, 0.38],
          [-0.19, 0.042, 0.96],
          [0.19, 0.042, 0.96]
        ] as const
      ).map(([wx, wy, wz], wi) => (
        <group key={wi} position={[wx, wy, wz]}>
          <mesh rotation={[0, 0, Math.PI * 0.5]} castShadow>
            <cylinderGeometry args={[0.042, 0.042, 0.024, 14]} />
            <meshStandardMaterial color="#232730" roughness={0.60} />
          </mesh>
          <mesh position={[0, 0.032, 0]}>
            <cylinderGeometry args={[0.014, 0.014, 0.055, 8]} />
            <meshStandardMaterial color="#c8cfd8" roughness={0.28} metalness={0.82} />
          </mesh>
        </group>
      ))}

      {/* Lower Chrome Tubular Chassis & Under-Rack */}
      {([-0.20, 0.20] as const).map((sx, si) => (
        <mesh key={`rail-${si}`} position={[sx, 0.125, 0.67]} rotation={[Math.PI * 0.5, 0, 0]} castShadow>
          <cylinderGeometry args={[0.013, 0.013, 0.62, 10]} />
          <meshStandardMaterial color="#d2d8e0" roughness={0.24} metalness={0.86} />
        </mesh>
      ))}
      <mesh position={[0, 0.125, 0.40]} rotation={[0, 0, Math.PI * 0.5]}>
        <cylinderGeometry args={[0.013, 0.013, 0.42, 10]} />
        <meshStandardMaterial color="#d2d8e0" roughness={0.24} metalness={0.86} />
      </mesh>
      <mesh position={[0, 0.125, 0.94]} rotation={[0, 0, Math.PI * 0.5]}>
        <cylinderGeometry args={[0.013, 0.013, 0.39, 10]} />
        <meshStandardMaterial color="#d2d8e0" roughness={0.24} metalness={0.86} />
      </mesh>
      {/* Bottled water case on lower rack */}
      <mesh position={[0, 0.215, 0.68]} castShadow>
        <boxGeometry args={[0.32, 0.16, 0.34]} />
        <meshStandardMaterial color="#68c5ff" roughness={0.32} />
      </mesh>

      {/* Rear Angled Uprights rising cleanly to the red push-handle bar (y = 0.96, z = 0.35) */}
      {([-0.21, 0.21] as const).map((sx, si) => (
        <mesh key={`upright-${si}`} position={[sx, 0.54, 0.37]} rotation={[-0.07, 0, 0]} castShadow>
          <cylinderGeometry args={[0.014, 0.014, 0.84, 10]} />
          <meshStandardMaterial color="#d2d8e0" roughness={0.24} metalness={0.86} />
        </mesh>
      ))}
      {/* Front Diagonal Support Struts from chassis to basket underside */}
      {([-0.19, 0.19] as const).map((sx, si) => (
        <mesh key={`strut-${si}`} position={[sx, 0.31, 0.64]} rotation={[-0.58, 0, 0]} castShadow>
          <cylinderGeometry args={[0.011, 0.011, 0.46, 8]} />
          <meshStandardMaterial color="#c8cfd8" roughness={0.26} metalness={0.84} />
        </mesh>
      ))}

      {/* Bright Red Ergonomic Push-Handle Bar right where both adult hands rest! */}
      <mesh position={[0, 0.955, 0.345]} rotation={[0, 0, Math.PI * 0.5]} castShadow>
        <cylinderGeometry args={[0.020, 0.020, 0.46, 14]} />
        <meshStandardMaterial color="#e0172b" roughness={0.34} />
      </mesh>
      {([-0.22, 0.22] as const).map((sx, si) => (
        <mesh key={`cap-${si}`} position={[sx, 0.955, 0.345]}>
          <sphereGeometry args={[0.022, 10, 8]} />
          <meshStandardMaterial color="#1f232b" roughness={0.45} />
        </mesh>
      ))}

      {/* Main Chrome Wire Mesh Basket Cage (y = 0.48 to 0.88, z = 0.40 to 1.00) */}
      <group position={[0, 0.68, 0.70]}>
        {/* Semi-transparent silver-chrome wire cage body shell */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.44, 0.38, 0.58]} />
          <meshStandardMaterial
            color="#d8dee6"
            roughness={0.26}
            metalness={0.78}
            transparent
            opacity={0.32}
          />
        </mesh>
        {/* Solid metallic floor grate */}
        <mesh position={[0, -0.185, 0]} receiveShadow>
          <boxGeometry args={[0.43, 0.016, 0.57]} />
          <meshStandardMaterial color="#bcc4ce" roughness={0.32} metalness={0.82} />
        </mesh>
        {/* Crisp horizontal chrome rim rails (top, mid, bottom) */}
        {([0.19, 0.05, -0.07] as const).map((ry, ri) => (
          <group key={`hwire-${ri}`} position={[0, ry, 0]}>
            {([-0.22, 0.22] as const).map((sx, si) => (
              <mesh key={si} position={[sx, 0, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                <cylinderGeometry args={[0.007, 0.007, 0.59, 8]} />
                <meshStandardMaterial color="#e0e5ec" roughness={0.22} metalness={0.88} />
              </mesh>
            ))}
            {([-0.29, 0.29] as const).map((sz, si) => (
              <mesh key={`f-${si}`} position={[0, 0, sz]} rotation={[0, 0, Math.PI * 0.5]}>
                <cylinderGeometry args={[0.007, 0.007, 0.44, 8]} />
                <meshStandardMaterial color="#e0e5ec" roughness={0.22} metalness={0.88} />
              </mesh>
            ))}
          </group>
        ))}
        {/* Vertical chrome side & front ribs */}
        {([-0.22, -0.10, 0.02, 0.14, 0.25] as const).map((rz, ri) => (
          <group key={`vrib-${ri}`}>
            <mesh position={[-0.22, 0, rz]}>
              <cylinderGeometry args={[0.0045, 0.0045, 0.38, 6]} />
              <meshStandardMaterial color="#d5dce5" roughness={0.25} metalness={0.85} />
            </mesh>
            <mesh position={[0.22, 0, rz]}>
              <cylinderGeometry args={[0.0045, 0.0045, 0.38, 6]} />
              <meshStandardMaterial color="#d5dce5" roughness={0.25} metalness={0.85} />
            </mesh>
          </group>
        ))}
        {/* Red plastic corner bumpers & front WinMart emblem plate */}
        {([-0.22, 0.22] as const).map((sx, si) => (
          <mesh key={`bump-${si}`} position={[sx, 0.19, 0.29]}>
            <boxGeometry args={[0.036, 0.042, 0.036]} />
            <meshStandardMaterial color="#e0172b" roughness={0.36} />
          </mesh>
        ))}
        <mesh position={[0, 0.03, 0.296]}>
          <boxGeometry args={[0.24, 0.11, 0.012]} />
          <meshStandardMaterial color="#e0172b" roughness={0.35} />
        </mesh>
        <Text
          position={[0, 0.03, 0.305]}
          fontSize={0.048}
          fontWeight={800}
          color="#ffe033"
          anchorX="center"
          anchorY="middle"
        >
          WinMart
        </Text>
        {/* Red foldable child-seat flap near handle */}
        <mesh position={[0, 0.05, -0.22]} rotation={[0.18, 0, 0]}>
          <boxGeometry args={[0.38, 0.20, 0.018]} />
          <meshStandardMaterial color="#e0172b" roughness={0.40} />
        </mesh>

        {/* Bright Colorful Groceries & Boutique Bags Piled Inside the Cart! */}
        <mesh position={[-0.10, -0.02, 0.12]} rotation={[0.06, 0.15, -0.04]} castShadow>
          <boxGeometry args={[0.15, 0.26, 0.16]} />
          <meshStandardMaterial color="#ffe045" roughness={0.38} />
        </mesh>
        <mesh position={[0.10, 0.01, 0.10]} rotation={[-0.08, -0.14, 0.05]} castShadow>
          <boxGeometry args={[0.14, 0.28, 0.15]} />
          <meshStandardMaterial color="#ff7ca8" roughness={0.40} />
        </mesh>
        <mesh position={[-0.08, -0.01, -0.07]} rotation={[0.04, 0.12, 0.06]} castShadow>
          <boxGeometry args={[0.16, 0.24, 0.14]} />
          <meshStandardMaterial color="#58d6b2" roughness={0.42} />
        </mesh>
        <mesh position={[0.11, 0.02, -0.08]} castShadow>
          <cylinderGeometry args={[0.048, 0.052, 0.26, 12]} />
          <meshStandardMaterial color="#ff9d2e" roughness={0.24} />
        </mesh>
        {/* Fresh leafy greens, red apples & golden bread */}
        <mesh position={[0.0, 0.12, 0.03]} castShadow>
          <sphereGeometry args={[0.095, 10, 8]} />
          <meshStandardMaterial color="#36ad50" roughness={0.55} />
        </mesh>
        <mesh position={[-0.06, 0.14, 0.18]} castShadow>
          <sphereGeometry args={[0.048, 10, 8]} />
          <meshStandardMaterial color="#ef2935" roughness={0.34} />
        </mesh>
        <mesh position={[0.05, 0.14, 0.20]} castShadow>
          <sphereGeometry args={[0.046, 10, 8]} />
          <meshStandardMaterial color="#ffaa22" roughness={0.38} />
        </mesh>
        <mesh position={[0.02, 0.16, -0.10]} rotation={[0.18, 0.24, 0.42]} castShadow>
          <capsuleGeometry args={[0.038, 0.18, 6, 10]} />
          <meshStandardMaterial color="#e6ad60" roughness={0.60} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Detailed 3D rolling wheelchair mounted directly at ground y = 0 so rear drive wheels
 * and front swivel casters glide flush across the mall marble floor!
 */
function GroundedWheelchair() {
  return (
    <group name="groundedWheelchairRoot" position={[0, 0, 0]}>
      {/* Softly-rounded padded dark-navy leather seat cushion & supportive backrest */}
      <mesh
        geometry={getSharedRoundedBoxGeo(0.44, 0.062, 0.44, 0.028, 0.012)}
        position={[0, 0.46, 0.04]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#1e293b" roughness={0.44} metalness={0.04} />
      </mesh>
      <mesh
        geometry={getSharedRoundedBoxGeo(0.44, 0.44, 0.056, 0.036, 0.014)}
        position={[0, 0.72, -0.17]}
        rotation={[-0.08, 0, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#1e293b" roughness={0.44} metalness={0.04} />
      </mesh>
      {/* Brushed aluminum tubular side frames, push handles & rounded leather armrests */}
      {([-0.24, 0.24] as const).map((sx, si) => (
        <group key={`wc-side-${si}`}>
          {/* Backrest upright + rear push handle */}
          <mesh position={[sx, 0.64, -0.19]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.68, 10]} />
            <meshStandardMaterial color="#cfd7e3" roughness={0.25} metalness={0.82} />
          </mesh>
          <mesh position={[sx, 0.96, -0.25]} rotation={[Math.PI * 0.5, 0, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.016, 0.13, 10]} />
            <meshStandardMaterial color="#111827" roughness={0.65} />
          </mesh>
          {/* Side horizontal frame & diagonal cross strut */}
          <mesh position={[sx, 0.43, 0.03]} rotation={[Math.PI * 0.5, 0, 0]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.48, 10]} />
            <meshStandardMaterial color="#cfd7e3" roughness={0.25} metalness={0.82} />
          </mesh>
          <mesh position={[sx, 0.28, 0.03]} rotation={[Math.PI * 0.5, 0, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.46, 8]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.3} metalness={0.8} />
          </mesh>
          {/* Softly-rounded padded leather armrest */}
          <mesh
            geometry={getSharedRoundedBoxGeo(0.054, 0.042, 0.34, 0.018, 0.008)}
            position={[sx, 0.65, 0.02]}
            castShadow
          >
            <meshStandardMaterial color="#181c24" roughness={0.42} metalness={0.04} />
          </mesh>
          <mesh position={[sx, 0.54, 0.17]}>
            <cylinderGeometry args={[0.011, 0.011, 0.22, 8]} />
            <meshStandardMaterial color="#cfd7e3" roughness={0.25} metalness={0.82} />
          </mesh>
          {/* Front leg rest tube + footrest plate */}
          <mesh position={[sx * 0.88, 0.27, 0.29]} rotation={[-0.24, 0, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 0.34, 8]} />
            <meshStandardMaterial color="#cfd7e3" roughness={0.26} metalness={0.82} />
          </mesh>
          <mesh position={[sx * 0.64, 0.12, 0.34]} castShadow>
            <boxGeometry args={[0.14, 0.018, 0.13]} />
            <meshStandardMaterial color="#1e293b" roughness={0.55} />
          </mesh>
          {/* Front swivel caster wheel */}
          <mesh position={[sx * 0.92, 0.14, 0.24]}>
            <cylinderGeometry args={[0.010, 0.010, 0.14, 8]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.3} metalness={0.8} />
          </mesh>
          <mesh position={[sx * 0.92, 0.075, 0.24]} rotation={[0, 0, Math.PI * 0.5]} castShadow>
            <cylinderGeometry args={[0.075, 0.075, 0.028, 16]} />
            <meshStandardMaterial color="#181b22" roughness={0.72} />
          </mesh>
          {/* Large rear spoked drive wheel (r = 0.29m, axle at y = 0.29m) + chrome push-rim */}
          <group position={[sx + (sx > 0 ? 0.042 : -0.042), 0.29, -0.07]}>
            <mesh rotation={[0, Math.PI * 0.5, 0]} castShadow>
              <torusGeometry args={[0.275, 0.022, 10, 28]} />
              <meshStandardMaterial color="#171a21" roughness={0.76} />
            </mesh>
            <mesh position={[sx > 0 ? 0.022 : -0.022, 0, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <torusGeometry args={[0.235, 0.009, 8, 24]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.88} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI * 0.5]}>
              <cylinderGeometry args={[0.034, 0.034, 0.036, 12]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.25} metalness={0.85} />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((sp) => (
              <mesh key={`spk-${sp}`} rotation={[(sp * Math.PI) / 6, 0, 0]}>
                <cylinderGeometry args={[0.004, 0.004, 0.53, 6]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.84} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
      {/* Under-seat folding X-brace */}
      <mesh position={[0, 0.34, 0.02]} rotation={[0, 0, 0.55]}>
        <cylinderGeometry args={[0.011, 0.011, 0.44, 8]} />
        <meshStandardMaterial color="#64748b" roughness={0.35} metalness={0.78} />
      </mesh>
      <mesh position={[0, 0.34, 0.02]} rotation={[0, 0, -0.55]}>
        <cylinderGeometry args={[0.011, 0.011, 0.44, 8]} />
        <meshStandardMaterial color="#64748b" roughness={0.35} metalness={0.78} />
      </mesh>
    </group>
  );
}

export function ChibiAvatar({
  palette,
  pose = 'standing',
  seatHeight = 0.465,
  seatedAtTable = false,
  isStaff = false,
  initialTexture,
  rigRefs
}: {
  palette: ChibiPalette;
  pose?: 'standing' | 'seated';
  seatHeight?: number;
  seatedAtTable?: boolean;
  isStaff?: boolean;
  initialTexture: THREE.Texture;
  rigRefs?: React.MutableRefObject<ChibiRigRefs>;
}) {
  const isWheelchair = Boolean(palette.isWheelchair);
  const isSeated = pose === 'seated' || isWheelchair;
  const isMale = palette.gender === 'male';
  const isTrench = palette.outfitKind === 'trench_coat';
  const isStreetwear = palette.outfitKind === 'streetwear_oversize';
  const isMaleShirt = palette.outfitKind === 'male_casual_shirt';
  const isSecurityGuard = palette.outfitKind === 'security_guard';
  const isChildOutfit = palette.outfitKind === 'child_casual';
  const isAoDai = palette.outfitKind === 'ao_dai_red_gold';

  const torsoArchetype: NpcTorsoArchetype = palette.isChild
    ? 'child'
    : isMale
      ? 'male_tailored'
      : isStreetwear
        ? 'female_oversize'
        : 'female_fitted';

  const headGeo = useMemo(() => getSharedSculptedHeadGeometry(), []);
  const skirtGeo = useMemo(() => getSharedPleatedMidiSkirtGeometry(), []);
  const miniSkirtGeo = useMemo(() => getSharedPleatedMiniSkirtGeometry(), []);
  const torsoGeo = useMemo(() => getSharedSculptedTorsoGeometry(torsoArchetype), [torsoArchetype]);
  const legGeos = useMemo(() => getSharedSculptedLegGeometries(), []);
  const armGeos = useMemo(() => getSharedSculptedArmGeometries(), []);
  const shoeGeos = useMemo(() => getSharedSculptedShoeGeometries(), []);
  const cottonBump = useMemo(() => getSharedCottonWeaveBump(), []);
  const denimBump = useMemo(() => getSharedDenimTwillBump(), []);
  const drewSmileyTex = useMemo(
    () => (palette.graphicBadge === 'drew_smiley' ? getSharedDrewSmileyTexture() : null),
    [palette.graphicBadge]
  );

  const wearsShortShorts = Boolean(palette.shortShorts);
  const wearsMiniSkirt = Boolean(palette.miniSkirt);
  const wearsKneeShorts = Boolean(palette.shortsBottom) && !wearsShortShorts;
  const wearsTrousers =
    !wearsShortShorts &&
    !wearsMiniSkirt &&
    (palette.outfitKind === 'wide_trousers' ||
      palette.outfitKind === 'barista_apron' ||
      palette.outfitKind === 'winmart_cashier' ||
      isAoDai ||
      isSecurityGuard ||
      isMaleShirt ||
      (isStreetwear && !palette.shortsBottom) ||
      (isChildOutfit && Boolean(palette.shortsBottom)));

  const isDress = palette.outfitKind === 'wrap_dress' || isTrench;
  const skirtColorResolved = isDress ? palette.topColor : palette.skirtColor;

  const isCarActive = useGameStore((s) => s.carBoardingState !== 'outside');
  const hideCustomerForCar = isCarActive && !isStaff && palette.role !== 'staff';

  // Scale-aware seated hip grounding: glute underside (y_local ≈ 0.808) rests flush on seatHeight
  // for BOTH adult NPCs and smaller child NPCs (palette.isChild, heightScale ≈ 0.65..0.72) — zero sinking!
  const rootY = isWheelchair
    ? 0.488 - 0.808 * palette.heightScale
    : isSeated
      ? seatHeight - 0.808 * palette.heightScale
      : 0;
  const uniformHorizontalScale = palette.isChild ? 0.78 : isMale ? 1.04 : 1.0;

  return (
    <group name="realisticHumanNpcWrapper" visible={!hideCustomerForCar}>
      {isWheelchair && <GroundedWheelchair />}
      <group
        name="realisticHumanNpcRoot"
        position={[0, rootY, isWheelchair ? 0.02 : 0]}
        scale={[uniformHorizontalScale, palette.heightScale, uniformHorizontalScale]}
      >
      {/* ======================== SCULPTED HUMAN LEGS & SHOES (hip pivot at Y = 0.88 m) ======================== */}
      {([-1, 1] as const).map((side) => {
        const isLeft = side === 1;
        return (
          <group
            key={side}
            ref={(el) => {
              if (!rigRefs) return;
              if (isLeft) rigRefs.current.leftLeg = el;
              else rigRefs.current.rightLeg = el;
            }}
            position={[side * (isMale ? 0.094 : 0.086) * palette.hipScale, 0.88, isSeated ? 0.02 : 0]}
            rotation={[isSeated ? -Math.PI * 0.49 : 0, 0, 0]}
          >
            {/* Contoured Organic Thigh (Trousers, Short Shorts over Bare Thigh, or Bare Leg) */}
            {wearsShortShorts ? (
              <group>
                <mesh
                  geometry={legGeos.thighBare}
                  scale={[palette.hipScale, 1, palette.hipScale]}
                  castShadow
                  receiveShadow
                >
                  <meshStandardMaterial color={palette.skin} roughness={0.48} />
                </mesh>
                <mesh
                  geometry={legGeos.thighShortShorts}
                  scale={[palette.hipScale, 1, palette.hipScale]}
                  castShadow
                  receiveShadow
                >
                  <meshStandardMaterial
                    color={palette.skirtColor}
                    bumpMap={denimBump}
                    bumpScale={0.008}
                    roughness={0.72}
                  />
                </mesh>
              </group>
            ) : wearsTrousers || wearsKneeShorts ? (
              <mesh
                geometry={legGeos.thighTrouser}
                scale={[palette.hipScale, 1, palette.hipScale]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color={palette.skirtColor}
                  bumpMap={denimBump}
                  bumpScale={0.007}
                  roughness={0.72}
                />
              </mesh>
            ) : (
              <mesh
                geometry={legGeos.thighBare}
                scale={[palette.hipScale, 1, palette.hipScale]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial color={palette.skin} roughness={0.48} />
              </mesh>
            )}

            {/* Knee Pivot at y_local = -0.42 m -> Contoured Lower Leg & Sculpted Sneaker/Shoe */}
            <group
              ref={(el) => {
                if (!rigRefs) return;
                if (isLeft) rigRefs.current.leftCalf = el;
                else rigRefs.current.rightCalf = el;
              }}
              position={[0, -0.42, 0]}
              rotation={[isSeated ? (palette.isChild ? Math.PI * 0.39 : Math.PI * 0.49) : 0, 0, 0]}
            >
              {wearsTrousers && !wearsKneeShorts && !wearsShortShorts ? (
                <group>
                  <mesh
                    geometry={legGeos.calfTrouser}
                    scale={isAoDai ? [1.22, 1, 1.24] : [1, 1, 1]}
                    castShadow
                    receiveShadow
                  >
                    <meshStandardMaterial
                      color={palette.skirtColor}
                      bumpMap={isAoDai ? undefined : denimBump}
                      bumpScale={isAoDai ? 0 : 0.007}
                      roughness={isAoDai ? 0.34 : 0.72}
                      metalness={isAoDai ? 0.12 : 0.02}
                    />
                  </mesh>
                  {/* Tailored trouser hem cuff (wide flowing silk hem for Ao Dai) */}
                  <mesh
                    position={[0, -0.40, 0]}
                    rotation={[Math.PI * 0.5, 0, 0]}
                    scale={isAoDai ? [1.26, 1.26, 1] : [1, 1, 1]}
                  >
                    <torusGeometry args={[0.052, 0.0055, 8, 18]} />
                    <meshStandardMaterial
                      color={palette.skirtColor}
                      roughness={isAoDai ? 0.34 : 0.74}
                      metalness={isAoDai ? 0.12 : 0.02}
                    />
                  </mesh>
                </group>
              ) : (
                <mesh geometry={legGeos.calfBare} castShadow receiveShadow>
                  <meshStandardMaterial color={palette.skin} roughness={0.48} />
                </mesh>
              )}

              {/* Sculpted Contoured Shoe / High-Heel Pump / Officer Boot */}
              {palette.wearHighHeels ? (
                <group position={[0, -0.436, 0.032]} scale={[0.92, 1, 1.0]}>
                  <mesh geometry={shoeGeos.upper} scale={[0.94, 0.84, 1.02]} castShadow receiveShadow>
                    <meshStandardMaterial color={palette.shoeColor} roughness={0.20} metalness={0.22} />
                  </mesh>
                  <mesh position={[0, -0.026, -0.048]} castShadow>
                    <cylinderGeometry args={[0.009, 0.0055, 0.052, 8]} />
                    <meshStandardMaterial color={palette.shoeColor} roughness={0.18} metalness={0.28} />
                  </mesh>
                  <mesh geometry={shoeGeos.sole} scale={[0.92, 0.65, 1.0]} receiveShadow>
                    <meshStandardMaterial color="#1a1214" roughness={0.45} />
                  </mesh>
                </group>
              ) : (
                <group
                  position={[0, -0.436, 0.028]}
                  scale={[isMale ? 1.04 : 0.96, 1, isMale ? 1.06 : 0.98]}
                >
                  <mesh geometry={shoeGeos.upper} castShadow receiveShadow>
                    <meshStandardMaterial
                      color={palette.shoeColor}
                      roughness={palette.formalLeatherShoes ? 0.16 : isSecurityGuard ? 0.24 : 0.42}
                      metalness={palette.formalLeatherShoes ? 0.28 : isSecurityGuard ? 0.16 : 0.06}
                    />
                  </mesh>
                  <mesh geometry={shoeGeos.sole} receiveShadow>
                    <meshStandardMaterial
                      color={palette.formalLeatherShoes || isSecurityGuard ? '#121418' : '#f3efe9'}
                      roughness={palette.formalLeatherShoes ? 0.32 : 0.56}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        );
      })}

      {/* ======================== SCULPTED ORGANIC TORSO, TAILORED OUTFIT & HEAD ======================== */}
      <group
        ref={(el) => {
          if (rigRefs) rigRefs.current.torso = el;
        }}
        position={[0, 0.88, 0]}
      >
        {/* Seamless Sculpted Organic Torso Mesh (replaces stacked cylinders!) */}
        <mesh
          geometry={torsoGeo}
          scale={[
            palette.shoulderScale * (isStreetwear ? 1.02 : 1.0),
            1,
            palette.waistScale * 0.96
          ]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={palette.topColor}
            bumpMap={cottonBump}
            bumpScale={0.0065}
            roughness={0.64}
          />
        </mesh>

        {/* Smooth Hip/Pelvis Transition Bridge for Trousers/Shorts */}
        {(wearsTrousers || wearsKneeShorts || wearsShortShorts) && !isStreetwear && (
          <mesh
            position={[0, 0.032, -0.003]}
            scale={[1.04 * palette.hipScale, 0.68, 0.84 * palette.hipScale]}
            castShadow
          >
            <sphereGeometry args={[0.124, 24, 16]} />
            <meshStandardMaterial
              color={palette.skirtColor}
              bumpMap={denimBump}
              bumpScale={0.006}
              roughness={0.70}
            />
          </mesh>
        )}

        {/* Pleated Mini Skirt ("váy ngắn"), Pleated Midi Skirt, Belted Wrap Dress, or Trench Coat */}
        {!wearsTrousers && !wearsKneeShorts && !wearsShortShorts && (
          <group>
            <mesh
              geometry={wearsMiniSkirt ? miniSkirtGeo : skirtGeo}
              position={[0, wearsMiniSkirt ? -0.008 : -0.10, 0]}
              scale={[palette.hipScale, 1, palette.hipScale]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={skirtColorResolved}
                bumpMap={cottonBump}
                bumpScale={0.0075}
                roughness={0.60}
              />
            </mesh>
            {palette.outfitKind === 'wrap_dress' && palette.graphicBadge === 'stripes' && (
              <group>
                {[-0.22, -0.10, 0.02].map((sy, idx) => (
                  <mesh key={idx} position={[0, sy, 0]} scale={[1.075 * palette.hipScale, 1, 0.88 * palette.hipScale]}>
                    <cylinderGeometry args={[0.145 - idx * 0.014, 0.155 - idx * 0.014, 0.034, 28]} />
                    <meshStandardMaterial color={idx % 2 === 0 ? '#c9a14a' : '#858a92'} roughness={0.58} />
                  </mesh>
                ))}
              </group>
            )}
            {/* Defined Tailored Waistband / Trench Coat Belt */}
            <mesh position={[0, 0.125, 0.004]} scale={[1.04 * palette.waistScale, 1, 0.86 * palette.waistScale]}>
              <cylinderGeometry args={[0.108, 0.114, 0.038, 28]} />
              <meshStandardMaterial color={isDress ? palette.ribbonColor : skirtColorResolved} roughness={0.48} />
            </mesh>
            {isTrench && (
              <mesh position={[0, 0.125, 0.100 * palette.waistScale]}>
                <boxGeometry args={[0.036, 0.030, 0.014]} />
                <meshStandardMaterial color="#8c6d4e" roughness={0.35} />
              </mesh>
            )}
          </group>
        )}

        {/* Natural Rounded Maternity Belly Bump for Pregnant Shoppers */}
        {palette.isPregnant && (
          <group name="maternityBellyGroup" position={[0, 0.12, 0.105]}>
            <mesh scale={[1.08, 1.12, 0.96]} castShadow receiveShadow>
              <sphereGeometry args={[0.122, 20, 16]} />
              <meshStandardMaterial
                color={palette.topColor}
                bumpMap={cottonBump}
                bumpScale={0.0065}
                roughness={0.58}
              />
            </mesh>
            {/* Soft empire-waist maternity ribbon above belly */}
            <mesh position={[0, 0.115, -0.02]} scale={[1.02, 0.25, 0.92]}>
              <torusGeometry args={[0.116, 0.012, 8, 24]} />
              <meshStandardMaterial color={palette.ribbonColor} roughness={0.46} />
            </mesh>
          </group>
        )}

        {/* Tailored Trousers Waist Belt (skip for Ao Dai so split crimson silk panels drape uninterrupted!) */}
        {wearsTrousers && !isStreetwear && !isChildOutfit && !isAoDai && (
          <group position={[0, 0.112, 0.003]}>
            <mesh scale={[1.06 * palette.waistScale, 1, 0.88 * palette.waistScale]}>
              <cylinderGeometry args={[0.116, 0.120, isSecurityGuard ? 0.044 : 0.034, 28]} />
              <meshStandardMaterial
                color={isSecurityGuard ? '#14171e' : '#2b2421'}
                roughness={isSecurityGuard ? 0.34 : 0.44}
              />
            </mesh>
            <mesh position={[0, 0, 0.106 * palette.waistScale]}>
              <boxGeometry args={[0.038, 0.030, 0.012]} />
              <meshStandardMaterial
                color={isSecurityGuard ? '#dce3ee' : '#d8b979'}
                roughness={0.20}
                metalness={0.86}
              />
            </mesh>
            {/* Security Guard Walkie-Talkie Radio & Baton Holster on Belt */}
            {isSecurityGuard && (
              <group>
                <mesh position={[0.126, 0.015, 0.01]} castShadow>
                  <boxGeometry args={[0.034, 0.088, 0.046]} />
                  <meshStandardMaterial color="#181b22" roughness={0.42} />
                </mesh>
                <mesh position={[0.132, 0.085, 0.01]}>
                  <cylinderGeometry args={[0.0035, 0.0045, 0.075, 6]} />
                  <meshStandardMaterial color="#111318" roughness={0.4} />
                </mesh>
                <mesh position={[-0.126, -0.03, -0.01]} rotation={[0.12, 0, 0.08]} castShadow>
                  <cylinderGeometry args={[0.015, 0.015, 0.24, 10]} />
                  <meshStandardMaterial color="#17191f" roughness={0.38} />
                </mesh>
              </group>
            )}
          </group>
        )}

        {/* Security Guard Officer Uniform Details: Epaulettes, Chest Pockets, Tie & Silver Shield Badge */}
        {isSecurityGuard && (
          <group name="securityGuardUniformDetails">
            {/* Crisp Navy Tie & Button Placket */}
            <mesh position={[0, 0.30, 0.107]}>
              <boxGeometry args={[0.028, 0.26, 0.010]} />
              <meshStandardMaterial color="#13223b" roughness={0.46} />
            </mesh>
            <mesh position={[0, 0.425, 0.106]}>
              <boxGeometry args={[0.038, 0.034, 0.014]} />
              <meshStandardMaterial color="#101d34" roughness={0.42} />
            </mesh>
            {/* Dual Buttoned Chest Pockets */}
            {([-0.062, 0.062] as const).map((px, pi) => (
              <group key={pi} position={[px, 0.34, 0.106]}>
                <mesh>
                  <boxGeometry args={[0.056, 0.064, 0.008]} />
                  <meshStandardMaterial color="#21416d" roughness={0.58} />
                </mesh>
                <mesh position={[0, 0.022, 0.004]}>
                  <boxGeometry args={[0.058, 0.018, 0.006]} />
                  <meshStandardMaterial color="#193357" roughness={0.55} />
                </mesh>
              </group>
            ))}
            {/* Metallic Security Shield Badge on Left Chest */}
            <mesh position={[0.062, 0.395, 0.110]} rotation={[0.04, 0.16, 0]}>
              <cylinderGeometry args={[0.019, 0.014, 0.007, 6]} />
              <meshStandardMaterial color="#f0c84b" roughness={0.22} metalness={0.88} />
            </mesh>
            {/* Shoulder Officer Epaulettes with Silver Stripes */}
            {([-1, 1] as const).map((s) => (
              <group key={s} position={[s * 0.125, 0.452, 0.004]} rotation={[0, 0, -s * 0.18]}>
                <mesh>
                  <boxGeometry args={[0.072, 0.012, 0.036]} />
                  <meshStandardMaterial color="#111d33" roughness={0.45} />
                </mesh>
                <mesh position={[s * 0.014, 0.007, 0]}>
                  <boxGeometry args={[0.008, 0.004, 0.034]} />
                  <meshStandardMaterial color="#e5b83b" roughness={0.25} metalness={0.8} />
                </mesh>
              </group>
            ))}
          </group>
        )}

        {/* Men's Button-Up Shirt Placket, Chest Pocket & Pointed Folded Collar */}
        {isMaleShirt && (
          <group>
            <mesh position={[0, 0.30, 0.108]}>
              <boxGeometry args={[0.022, 0.31, 0.008]} />
              <meshStandardMaterial color={palette.collarColor} roughness={0.54} />
            </mesh>
            {[0.18, 0.25, 0.32, 0.39].map((by, bi) => (
              <mesh key={bi} position={[0, by, 0.113]} rotation={[Math.PI * 0.5, 0, 0]}>
                <cylinderGeometry args={[0.0045, 0.0045, 0.004, 8]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.3} />
              </mesh>
            ))}
            <mesh position={[0.064, 0.34, 0.106]}>
              <boxGeometry args={[0.052, 0.058, 0.006]} />
              <meshStandardMaterial color={palette.collarColor} roughness={0.60} />
            </mesh>
            {palette.wearNecktie && (
              <group>
                <mesh position={[0, 0.422, 0.114]}>
                  <boxGeometry args={[0.032, 0.028, 0.012]} />
                  <meshStandardMaterial color={palette.ribbonColor} roughness={0.34} metalness={0.14} />
                </mesh>
                <mesh position={[0, 0.295, 0.115]}>
                  <boxGeometry args={[0.024, 0.24, 0.009]} />
                  <meshStandardMaterial color={palette.ribbonColor} roughness={0.36} metalness={0.12} />
                </mesh>
              </group>
            )}
          </group>
        )}

        {/* Tailored Folded Shirt / Blouse Collar Points */}
        {(isMaleShirt || isSecurityGuard || palette.outfitKind === 'skirt_blouse' || palette.outfitKind === 'wide_trousers') && (
          <group position={[0, 0.448, 0.076]}>
            {([-1, 1] as const).map((s) => (
              <mesh key={s} position={[s * 0.036, -0.012, 0.014]} rotation={[0.22, s * 0.32, -s * 0.46]}>
                <boxGeometry args={[0.054, 0.028, 0.008]} />
                <meshStandardMaterial color={palette.collarColor} roughness={0.52} />
              </mesh>
            ))}
          </group>
        )}

        {/* Double-Breasted Trench Coat Storm Flaps & Tortoiseshell Buttons */}
        {isTrench && (
          <group>
            {([-1, 1] as const).map((s) => (
              <group key={s}>
                <mesh position={[s * 0.054, 0.38, 0.108]} rotation={[0, 0, -s * 0.22]}>
                  <boxGeometry args={[0.070, 0.125, 0.010]} />
                  <meshStandardMaterial color={palette.collarColor} bumpMap={cottonBump} bumpScale={0.005} roughness={0.56} />
                </mesh>
                {[0.02, 0.19, 0.30].map((by, bi) => (
                  <mesh key={bi} position={[s * 0.036, by, 0.114]} rotation={[Math.PI * 0.5, 0, 0]}>
                    <cylinderGeometry args={[0.0075, 0.0075, 0.006, 10]} />
                    <meshStandardMaterial color="#3b261b" roughness={0.32} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        )}

        {/* Streetwear Graphic Tee Print ('drew' yellow smiley emblem or French typography) */}
        {palette.graphicBadge === 'drew_smiley' && drewSmileyTex && (
          <mesh position={[0, 0.32, 0.120]}>
            <planeGeometry args={[0.115, 0.115]} />
            <meshBasicMaterial map={drewSmileyTex} transparent />
          </mesh>
        )}
        {palette.graphicBadge === 'french_text' && (
          <Text
            position={[0, 0.31, 0.120]}
            fontSize={0.022}
            fontWeight={700}
            color="#f5f5f5"
            textAlign="center"
            anchorX="center"
            anchorY="middle"
          >
            {'LES JOURS\nLUNDI · MARDI\nDIMANCHE'}
          </Text>
        )}

        {/* Casual Daypack / Studded Tan Backpack on Back */}
        {palette.wearBackpack && (
          <group position={[0, 0.28, -0.135]}>
            <mesh castShadow>
              <boxGeometry args={[0.19, 0.24, 0.11]} />
              <meshStandardMaterial color={palette.backpackColor ?? '#c8a374'} roughness={0.48} />
            </mesh>
            <mesh position={[0, -0.045, -0.058]} castShadow>
              <boxGeometry args={[0.15, 0.11, 0.035]} />
              <meshStandardMaterial color={palette.backpackColor ?? '#c8a374'} roughness={0.44} />
            </mesh>
            {([-0.068, 0.068] as const).map((sx, si) => (
              <mesh key={si} position={[sx, 0.05, 0.075]} rotation={[0.25, 0, 0]}>
                <boxGeometry args={[0.024, 0.23, 0.016]} />
                <meshStandardMaterial color="#2a2420" roughness={0.55} />
              </mesh>
            ))}
          </group>
        )}

        {/* Neckline & Ribbed Collar Ring */}
        <mesh position={[0, 0.468, 0.012]} scale={[1.02, 0.72, 0.82]}>
          <cylinderGeometry args={[0.056, 0.088, 0.036, 20]} />
          <meshStandardMaterial color={palette.skin} roughness={0.54} />
        </mesh>
        <mesh position={[0, 0.458, 0.008]} rotation={[0.08, 0, 0]} scale={[1.06, 1, 0.86]}>
          <torusGeometry args={[0.074, 0.012, 10, 24]} />
          <meshStandardMaterial color={palette.collarColor} roughness={0.50} />
        </mesh>

        {/* Traditional Vietnamese Red Silk Áo Dài: High Mandarin Collar, Gold Brocade Trim, Front & Back Flowing Split Panels ("tà trước / tà sau") revealing Golden-Yellow Silk Trousers */}
        {isAoDai && (
          <group name="vietnameseRedAoDaiDetails">
            {/* High Mandarin Stand Collar ("cổ trụ áo dài") with golden brocade piping */}
            <mesh position={[0, 0.486, 0.006]} scale={[1.05, 1, 0.92]} castShadow>
              <cylinderGeometry args={[0.056, 0.068, 0.056, 24]} />
              <meshStandardMaterial color={palette.topColor} roughness={0.34} metalness={0.08} />
            </mesh>
            <mesh position={[0, 0.512, 0.006]} rotation={[Math.PI / 2, 0, 0]} scale={[1.05, 0.92, 1]}>
              <torusGeometry args={[0.056, 0.0045, 8, 24]} />
              <meshStandardMaterial color={palette.collarColor} roughness={0.24} metalness={0.78} />
            </mesh>
            {/* Delicate golden lotus & diagonal traditional clasp embroidery on upper chest */}
            <mesh position={[0.042, 0.375, 0.106]} rotation={[0, 0.12, -0.52]}>
              <boxGeometry args={[0.085, 0.009, 0.006]} />
              <meshStandardMaterial color={palette.collarColor} roughness={0.22} metalness={0.82} />
            </mesh>
            <mesh position={[-0.048, 0.355, 0.108]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.014, 0.014, 0.006, 12]} />
              <meshStandardMaterial color="#f5d162" roughness={0.18} metalness={0.88} />
            </mesh>
            {/* Front flowing split crimson Áo Dài panel ("tà trước") draped gracefully over the golden-yellow silk pants */}
            <mesh
              position={[0, -0.22, 0.022]}
              scale={[1.04 * palette.hipScale, 1, 0.92 * palette.hipScale]}
              castShadow
              receiveShadow
            >
              <cylinderGeometry
                args={[0.112, 0.168, 0.66, 22, 1, true, -Math.PI * 0.34, Math.PI * 0.68]}
              />
              <meshStandardMaterial
                color={palette.topColor}
                roughness={0.34}
                metalness={0.08}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Golden brocade hem accent strip on front panel */}
            <mesh
              position={[0, -0.538, 0.022]}
              scale={[1.04 * palette.hipScale, 1, 0.92 * palette.hipScale]}
            >
              <cylinderGeometry
                args={[0.166, 0.169, 0.024, 22, 1, true, -Math.PI * 0.34, Math.PI * 0.68]}
              />
              <meshStandardMaterial
                color={palette.collarColor}
                roughness={0.24}
                metalness={0.74}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Back flowing split crimson Áo Dài panel ("tà sau") */}
            <mesh
              position={[0, -0.22, -0.018]}
              scale={[1.04 * palette.hipScale, 1, 0.92 * palette.hipScale]}
              castShadow
              receiveShadow
            >
              <cylinderGeometry
                args={[0.112, 0.172, 0.66, 22, 1, true, Math.PI * 0.66, Math.PI * 0.68]}
              />
              <meshStandardMaterial
                color={palette.topColor}
                roughness={0.34}
                metalness={0.08}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Golden brocade hem accent strip on back panel */}
            <mesh
              position={[0, -0.538, -0.018]}
              scale={[1.04 * palette.hipScale, 1, 0.92 * palette.hipScale]}
            >
              <cylinderGeometry
                args={[0.170, 0.173, 0.024, 22, 1, true, Math.PI * 0.66, Math.PI * 0.68]}
              />
              <meshStandardMaterial
                color={palette.collarColor}
                roughness={0.24}
                metalness={0.74}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        )}

        {/* Authentic Highlands Coffee Barista Matte-Black Bib Apron with Burgundy-Cream Oval Chest Emblem */}
        {palette.outfitKind === 'barista_apron' && (
          <group>
            {/* Upper bib panel */}
            <mesh position={[0, 0.30, 0.108]} castShadow>
              <boxGeometry args={[0.195, 0.26, 0.014]} />
              <meshStandardMaterial color="#17181c" bumpMap={cottonBump} bumpScale={0.006} roughness={0.68} />
            </mesh>
            {/* Twin black bib shoulder straps */}
            {([-0.068, 0.068] as const).map((sx, si) => (
              <mesh key={si} position={[sx, 0.445, 0.058]} rotation={[0.42, 0, 0]}>
                <boxGeometry args={[0.018, 0.14, 0.008]} />
                <meshStandardMaterial color="#17181c" roughness={0.7} />
              </mesh>
            ))}
            {/* Lower black apron wrap & front utility pocket */}
            <mesh position={[0, -0.06, 0.018]} scale={[1.08, 1, 0.92]} castShadow>
              <cylinderGeometry args={[0.118, 0.144, 0.45, 22, 1, false, -Math.PI * 0.42, Math.PI * 0.84]} />
              <meshStandardMaterial color="#17181c" bumpMap={cottonBump} bumpScale={0.006} roughness={0.68} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, 0.05, 0.122]}>
              <boxGeometry args={[0.16, 0.095, 0.012]} />
              <meshStandardMaterial color="#1e2026" roughness={0.72} />
            </mesh>
            {/* Signature burgundy-red & cream oval HIGHLANDS COFFEE chest emblem */}
            <group position={[0, 0.335, 0.118]}>
              <mesh scale={[1.45, 0.92, 0.3]}>
                <cylinderGeometry args={[0.038, 0.038, 0.012, 20]} />
                <meshStandardMaterial color="#f5ebd6" roughness={0.4} />
              </mesh>
              <mesh position={[0, 0, 0.003]} scale={[1.34, 0.82, 0.3]}>
                <cylinderGeometry args={[0.036, 0.036, 0.012, 20]} />
                <meshStandardMaterial color="#b22830" roughness={0.44} />
              </mesh>
              <Text
                position={[0, 0.006, 0.007]}
                fontSize={0.013}
                fontWeight={800}
                color="#fff6e3"
                anchorX="center"
                anchorY="middle"
              >
                HIGHLANDS
              </Text>
              <Text
                position={[0, -0.009, 0.007]}
                fontSize={0.010}
                fontWeight={700}
                color="#f7d89c"
                anchorX="center"
                anchorY="middle"
              >
                COFFEE
              </Text>
            </group>
          </group>
        )}

        {/* WinMart Cashier Uniform + Iconic Back Slogan "Sẵn sàng phục vụ !" */}
        {palette.outfitKind === 'winmart_cashier' && (
          <group>
            <mesh position={[0, 0.35, 0.122]}>
              <boxGeometry args={[0.022, 0.18, 0.008]} />
              <meshStandardMaterial color="#ffd400" roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.02, 0.018]} scale={[1.08, 1, 0.92]}>
              <cylinderGeometry args={[0.118, 0.134, 0.32, 22, 1, false, -Math.PI * 0.40, Math.PI * 0.80]} />
              <meshStandardMaterial color="#c8102e" bumpMap={cottonBump} bumpScale={0.006} roughness={0.56} side={THREE.DoubleSide} />
            </mesh>
            <Text
              position={[0, 0.34, -0.102]}
              rotation={[0, Math.PI, 0]}
              fontSize={0.030}
              fontWeight={700}
              color="#ffffff"
              textAlign="center"
              lineHeight={1.15}
              anchorX="center"
              anchorY="middle"
            >
              {'Sẵn sàng\nphục vụ !'}
            </Text>
          </group>
        )}

        {/* Staff metallic name tag pin */}
        {isStaff && !isSecurityGuard && (
          <mesh position={[-0.062, 0.405, 0.114]} rotation={[0.06, -0.18, 0]}>
            <boxGeometry args={[0.038, 0.016, 0.006]} />
            <meshStandardMaterial color="#f3cf68" roughness={0.24} metalness={0.78} />
          </mesh>
        )}

        {/* ======================== CONTOURED ORGANIC ARMS (shoulder pivot at y_local = 0.436 m) ======================== */}
        {([-1, 1] as const).map((side) => {
          const isLeft = side === 1;
          const isLongSleeve =
            palette.outfitKind === 'winmart_cashier' || isTrench || isAoDai;
          const isRolledHalfSleeve = isMaleShirt || isStreetwear || isSecurityGuard;
          return (
            <group
              key={side}
              ref={(el) => {
                if (!rigRefs) return;
                if (isLeft) rigRefs.current.leftArm = el;
                else rigRefs.current.rightArm = el;
              }}
              position={[side * 0.154 * palette.shoulderScale, 0.436, 0.002]}
              rotation={[isSeated ? (seatedAtTable ? -0.78 : -0.48) : 0.02, 0, side * (isSeated ? 0.12 : 0.09)]}
            >
              {/* Sculpted Softly Draped Sleeve */}
              <mesh
                geometry={isRolledHalfSleeve ? armGeos.sleeveHalf : armGeos.sleeveShort}
                scale={[isStreetwear ? 1.08 : 1.0, 1, isStreetwear ? 1.08 : 1.0]}
                castShadow
              >
                <meshStandardMaterial
                  color={palette.topColor}
                  bumpMap={isAoDai ? undefined : cottonBump}
                  bumpScale={isAoDai ? 0 : 0.006}
                  roughness={isAoDai ? 0.36 : 0.62}
                />
              </mesh>
              {(isMaleShirt || isSecurityGuard) && (
                <mesh position={[0, -0.184, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                  <torusGeometry args={[0.042, 0.005, 8, 16]} />
                  <meshStandardMaterial color={palette.collarColor} roughness={0.5} />
                </mesh>
              )}
              {(palette.outfitKind === 'winmart_cashier' || palette.outfitKind === 'barista_apron') && (
                <mesh position={[0, -0.122, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                  <torusGeometry args={[0.039, 0.0045, 8, 16]} />
                  <meshStandardMaterial color={palette.collarColor} roughness={0.45} />
                </mesh>
              )}

              {/* Contoured Organic Upper Arm */}
              <mesh geometry={armGeos.upperArm} castShadow>
                <meshStandardMaterial
                  color={isLongSleeve ? palette.topColor : palette.skin}
                  bumpMap={isLongSleeve && !isAoDai ? cottonBump : undefined}
                  bumpScale={0.005}
                  roughness={isLongSleeve ? (isAoDai ? 0.36 : 0.62) : 0.54}
                />
              </mesh>

              {/* Elbow Pivot at y_local = -0.25 m -> Contoured Forearm & Sculpted Hand */}
              <group
                ref={(el) => {
                  if (!rigRefs) return;
                  if (isLeft) rigRefs.current.leftForearm = el;
                  else rigRefs.current.rightForearm = el;
                }}
                position={[0, -0.25, 0]}
                rotation={[isSeated ? (seatedAtTable ? -0.96 : -1.00) : -0.14, 0, 0]}
              >
                <mesh geometry={armGeos.forearm} castShadow>
                  <meshStandardMaterial
                    color={palette.outfitKind === 'winmart_cashier' || isAoDai ? palette.topColor : palette.skin}
                    bumpMap={palette.outfitKind === 'winmart_cashier' ? cottonBump : undefined}
                    bumpScale={0.005}
                    roughness={palette.outfitKind === 'winmart_cashier' ? 0.62 : isAoDai ? 0.36 : 0.54}
                  />
                </mesh>
                {isAoDai && (
                  <mesh position={[0, -0.206, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                    <torusGeometry args={[0.025, 0.0038, 8, 16]} />
                    <meshStandardMaterial color={palette.collarColor} roughness={0.22} metalness={0.78} />
                  </mesh>
                )}
                {/* Sculpted Hand Palm + Thumb Suggestion */}
                <group position={[0, -0.238, 0.005]}>
                  <mesh scale={[0.72, 1.22, 0.46]} castShadow>
                    <sphereGeometry args={[0.026, 14, 12]} />
                    <meshStandardMaterial color={palette.skin} roughness={0.53} />
                  </mesh>
                  <mesh position={[-side * 0.015, 0.002, 0.014]} rotation={[0.4, 0, -side * 0.35]}>
                    <capsuleGeometry args={[0.006, 0.018, 4, 8]} />
                    <meshStandardMaterial color={palette.skin} roughness={0.53} />
                  </mesh>
                </group>

                <group name="npc-fine-detail-layer">
                  <HandHeldNpcProp
                    propKind={palette.propKind}
                    secondaryColor={palette.secondaryBagColor}
                    bagSeed={palette.bagSeed}
                    balloonColor={palette.balloonColor}
                    isLeftHand={isLeft}
                  />
                </group>
              </group>
            </group>
          );
        })}

        {/* ======================== CONTOURED NECK, SCULPTED HEAD & ACCESSORIES ======================== */}
        <mesh position={[0, 0.508, 0.003]} castShadow>
          <cylinderGeometry args={[isMale ? 0.043 : 0.038, isMale ? 0.048 : 0.043, 0.088, 18]} />
          <meshStandardMaterial color={palette.skin} roughness={0.54} />
        </mesh>

        <group
          ref={(el) => {
            if (rigRefs) rigRefs.current.head = el;
          }}
          position={[0, 0.630, 0.010]}
        >
          <mesh geometry={headGeo} castShadow receiveShadow>
            <meshStandardMaterial
              ref={(mat) => {
                if (rigRefs) rigRefs.current.faceMat = mat;
              }}
              map={initialTexture}
              roughness={0.52}
              metalness={0.0}
            />
          </mesh>

          <group name="npc-fine-detail-layer">
            {/* Ears (+ pearl stud earrings for adult women) */}
            {([-1, 1] as const).map((s) => (
              <group key={`ear-${s}`} position={[s * 0.092, -0.010, -0.006]}>
                <mesh scale={[0.45, 0.92, 0.62]}>
                  <sphereGeometry args={[0.024, 12, 10]} />
                  <meshStandardMaterial color={palette.skin} roughness={0.54} />
                </mesh>
                {!isMale && !palette.isChild && (
                  <mesh position={[s * 0.004, -0.016, 0.005]}>
                    <sphereGeometry args={[0.0045, 8, 8]} />
                    <meshStandardMaterial color="#fff8f0" roughness={0.20} metalness={0.35} />
                  </mesh>
                )}
              </group>
            ))}

            {/* Contoured 3D Medical Face Mask */}
            {palette.wearMask && (
              <group position={[0, -0.036, 0.088]}>
                <mesh scale={[1.08, 0.88, 0.64]} castShadow>
                  <sphereGeometry args={[0.062, 18, 14, -Math.PI * 0.48, Math.PI * 0.96, 0.22, Math.PI * 0.66]} />
                  <meshStandardMaterial
                    color={palette.maskColor ?? '#ffffff'}
                    roughness={0.65}
                    side={THREE.DoubleSide}
                  />
                </mesh>
                {([-1, 1] as const).map((s) => (
                  <mesh key={s} position={[s * 0.074, 0.012, -0.042]} rotation={[0.12, s * 0.42, 0]}>
                    <boxGeometry args={[0.003, 0.004, 0.072]} />
                    <meshStandardMaterial color={palette.maskColor ?? '#ffffff'} roughness={0.6} />
                  </mesh>
                ))}
              </group>
            )}

            {/* Chic Dark Oval Sunglasses */}
            {palette.wearSunglasses && (
              <group position={[0, 0.014, 0.098]}>
                {([-0.034, 0.034] as const).map((lx, li) => (
                  <mesh key={li} position={[lx, 0, 0]} scale={[1.18, 0.88, 0.35]}>
                    <sphereGeometry args={[0.024, 14, 10]} />
                    <meshPhysicalMaterial color="#151518" roughness={0.14} metalness={0.25} clearcoat={0.9} />
                  </mesh>
                ))}
                <mesh position={[0, 0.004, 0.002]}>
                  <boxGeometry args={[0.024, 0.004, 0.005]} />
                  <meshStandardMaterial color="#d8b25c" roughness={0.2} metalness={0.85} />
                </mesh>
              </group>
            )}

            {/* Trendy Clear Optical Eyeglasses */}
            {palette.wearGlasses && !palette.wearSunglasses && (
              <group position={[0, 0.014, 0.099]}>
                {([-0.033, 0.033] as const).map((lx, li) => (
                  <mesh key={li} position={[lx, 0, 0]}>
                    <ringGeometry args={[0.018, 0.022, 18]} />
                    <meshStandardMaterial color="#1d1f24" roughness={0.3} metalness={0.5} side={THREE.DoubleSide} />
                  </mesh>
                ))}
                <mesh position={[0, 0.003, 0]}>
                  <boxGeometry args={[0.016, 0.003, 0.003]} />
                  <meshStandardMaterial color="#1d1f24" roughness={0.3} />
                </mesh>
              </group>
            )}
          </group>

          {/* Sculpted Hairstyle + Uniform Cap */}
          <RealisticHumanHairAssembly
            style={palette.hairStyle}
            hairColor={palette.hair}
            ribbonColor={palette.ribbonColor}
            withBaristaCap={palette.outfitKind === 'barista_apron'}
            withSecurityCap={isSecurityGuard}
          />
        </group>
      </group>

      {/* Floor-flush wheeled supermarket props mounted directly at root y = 0 */}
      {!isSeated && palette.propKind === 'rolling_basket' && (
        <group name="npc-fine-detail-layer">
          <GroundedRollingBasket shoulderScale={palette.shoulderScale} />
        </group>
      )}
      {!isSeated && palette.propKind === 'shopping_cart' && <GroundedShoppingCart />}
      </group>
    </group>
  );
}
