export type FishSpeciesId =
  | 'clownfish_nemo'
  | 'goldfish_orange'
  | 'yellow_tang'
  | 'starfish_gold'
  | 'rainbow_fish'
  | 'moorish_idol'
  | 'tropical_red_fish'
  | 'crab_coral_pink'
  | 'fortune_goldfish'
  | 'emperor_angelfish'
  | 'seahorse_green'
  | 'purple_kiss_fish'
  | 'pufferfish_yellow'
  | 'angelfish_royal'
  | 'hermit_crab'
  | 'jellyfish_pink'
  | 'jellyfish_cyan'
  | 'sea_turtle_green'
  | 'emerald_gold_angelfish'
  | 'green_sailfin_tang'
  | 'anglerfish_deep'
  | 'swordfish_purple'
  | 'marlin_blue'
  | 'grouper_brown'
  | 'leafy_seadragon'
  | 'octopus_giant'
  | 'manta_stingray'
  | 'dolphin_blue'
  | 'whale_azure'
  | 'boss_teal_shark'
  | 'boss_great_shark'
  | 'boss_blue_whale';

export type FishTier = 'small' | 'medium' | 'large' | 'giant' | 'bomb' | 'boss';

export interface FishSpeciesDef {
  id: FishSpeciesId;
  name: string;
  tier: FishTier;
  /** Extracted transparent PNG sprite asset path inside /textures/gameshop/Fishing/ */
  pngUrl: string;
  /** Direct coin reward awarded when this fish explodes & vanishes before escaping */
  coinReward: number;
  /** Legacy multiplier alias for UI banners */
  multiplier: number;
  /** Total HP required to detonate & vanish (bigger fish require many hits!) */
  baseHp: number;
  speed: number;
  hitRadius: number;
  /** World width (meters) of the rendered PNG sprite in the 3D tank (bigger species = bigger sprite!) */
  spriteWidth: number;
  scale: number;
  schoolSize: [number, number];
  /** Relative spawn frequency (bigger species = lower spawnWeight = rarer appearance!) */
  spawnWeight: number;
  /** True for radially/vertically symmetric creatures (jellyfish, crab, octopus, starfish, seahorse) */
  uprightSprite?: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export type AmmoWeaponId = 'normal' | 'mortar' | 'laser' | 'grenade' | 'missile';

export interface AmmoWeaponDef {
  id: AmmoWeaponId;
  name: string;
  shortName: string;
  icon: string;
  /** Number of Normal Bullets required to exchange for 1 round of this weapon (1 for normal) */
  normalBulletRatio: number;
  /** Default pack quantity gained per click on "Quy đổi" */
  exchangePackQty: number;
  /** Legacy cost alias (= normalBulletRatio) */
  cost: number;
  /** Base damage dealt to hit target(s) */
  damage: number;
  /** Display damage multiplier badge */
  damageLabel: string;
  /** Explosion / beam half-width coverage radius in tank meters */
  aoeRadius: number;
  /** Display area-of-effect badge */
  coverageLabel: string;
  /** Minimum cooldown between shots (seconds) — smaller ammo fires much faster! */
  cooldown: number;
  /** Projectile flight speed (0 = instant full-table laser beam) */
  projectileSpeed: number;
  barrels: 1 | 2 | 3;
  color: string;
  glowColor: string;
}

export const AMMO_WEAPONS: readonly AmmoWeaponDef[] = [
  {
    id: 'normal',
    name: 'Đạn Thường',
    shortName: 'Thường',
    icon: '🔹',
    normalBulletRatio: 1,
    exchangePackQty: 1000,
    cost: 1,
    damage: 1.0,
    damageLabel: 'DMG x1 · Siêu nhanh',
    aoeRadius: 0.85,
    coverageLabel: 'Đơn · 12v/s',
    cooldown: 0.084,
    projectileSpeed: 31,
    barrels: 1,
    color: '#38bdf8',
    glowColor: '#7dd3fc'
  },
  {
    id: 'mortar',
    name: 'Đạn Cối',
    shortName: 'Đạn Cối',
    icon: '💣',
    normalBulletRatio: 8,
    exchangePackQty: 25,
    cost: 8,
    damage: 8.8,
    damageLabel: 'DMG x9',
    aoeRadius: 2.6,
    coverageLabel: 'Nổ 2.6m',
    cooldown: 0.21,
    projectileSpeed: 23.0,
    barrels: 1,
    color: '#fb923c',
    glowColor: '#fde047'
  },
  {
    id: 'laser',
    name: 'Tia Lazer',
    shortName: 'Lazer',
    icon: '⚡',
    normalBulletRatio: 25,
    exchangePackQty: 10,
    cost: 25,
    damage: 28.0,
    damageLabel: 'DMG x28',
    aoeRadius: 1.45,
    coverageLabel: 'Xuyên bàn',
    cooldown: 0.34,
    projectileSpeed: 0,
    barrels: 2,
    color: '#c084fc',
    glowColor: '#e879f9'
  },
  {
    id: 'grenade',
    name: 'Lựu Đạn',
    shortName: 'Lựu Đạn',
    icon: '🧨',
    normalBulletRatio: 60,
    exchangePackQty: 5,
    cost: 60,
    damage: 72.0,
    damageLabel: 'DMG x72',
    aoeRadius: 4.4,
    coverageLabel: 'Nổ chùm 4.4m',
    cooldown: 0.49,
    projectileSpeed: 18.0,
    barrels: 2,
    color: '#22c55e',
    glowColor: '#86efac'
  },
  {
    id: 'missile',
    name: 'Tên Lửa',
    shortName: 'Tên Lửa',
    icon: '🚀',
    normalBulletRatio: 150,
    exchangePackQty: 2,
    cost: 150,
    damage: 190.0,
    damageLabel: 'DMG x190',
    aoeRadius: 7.0,
    coverageLabel: 'Siêu nổ 7.0m',
    cooldown: 0.74,
    projectileSpeed: 21.5,
    barrels: 3,
    color: '#ef4444',
    glowColor: '#fde047'
  }
];

export function getAmmoWeaponById(id: AmmoWeaponId): AmmoWeaponDef {
  return AMMO_WEAPONS.find((w) => w.id === id) ?? AMMO_WEAPONS[0];
}

export interface CannonLevelDef {
  level: number;
  cost: number;
  power: number;
  barrels: 1 | 2 | 3;
  color: string;
  bulletSpeed: number;
  netRadius: number;
  label: string;
}

export const CANNON_LEVELS: readonly CannonLevelDef[] = [
  { level: 1, cost: 2, power: 3.4, barrels: 1, color: '#38bdf8', bulletSpeed: 27, netRadius: 0.9, label: 'Đạn Thường (2 Xu)' },
  { level: 2, cost: 8, power: 15.5, barrels: 1, color: '#fb923c', bulletSpeed: 20, netRadius: 2.6, label: 'Đạn Cối (8 Xu)' },
  { level: 3, cost: 18, power: 34.0, barrels: 2, color: '#c084fc', bulletSpeed: 32, netRadius: 1.5, label: 'Tia Lazer (18 Xu)' },
  { level: 4, cost: 35, power: 76.0, barrels: 2, color: '#22c55e', bulletSpeed: 17, netRadius: 4.4, label: 'Lựu Đạn (35 Xu)' },
  { level: 5, cost: 75, power: 180.0, barrels: 3, color: '#ef4444', bulletSpeed: 22, netRadius: 7.0, label: 'Tên Lửa (75 Xu)' }
];

const PNG_DIR = '/textures/gameshop/Fishing';

/**
 * 5 uploaded underwater coral-reef background images randomly selected & auto-scaled to the table surface.
 */
export const FISHING_TABLE_BACKGROUNDS: readonly string[] = [
  `${PNG_DIR}/backgrounds/ocean_bg_1.jpg`,
  `${PNG_DIR}/backgrounds/ocean_bg_2.jpg`,
  `${PNG_DIR}/backgrounds/ocean_bg_3.webp`,
  `${PNG_DIR}/backgrounds/ocean_bg_4.jpg`,
  `${PNG_DIR}/backgrounds/ocean_bg_5.jpg`
];

export function pickRandomFishingBackground(excludeUrl?: string): string {
  const pool =
    excludeUrl && FISHING_TABLE_BACKGROUNDS.length > 1
      ? FISHING_TABLE_BACKGROUNDS.filter((u) => u !== excludeUrl)
      : FISHING_TABLE_BACKGROUNDS;
  return pool[Math.floor(Math.random() * pool.length)] ?? FISHING_TABLE_BACKGROUNDS[0];
}

/**
 * Complete 32-Species PNG Fish Roster:
 * - Bigger species -> Larger spriteWidth -> Lower spawnWeight (rarer) -> Higher baseHp (needs many hits) -> Higher coinReward!
 */
export const FISH_ROSTER: readonly FishSpeciesDef[] = [
  // ==================== TIER 1: SMALL SCHOOL FISH (x4 - x11 Xu, high frequency, large schools) ====================
  {
    id: 'clownfish_nemo',
    name: 'Cá Hề Nemo',
    tier: 'small',
    pngUrl: `${PNG_DIR}/clownfish_nemo.png`,
    coinReward: 6,
    multiplier: 6,
    baseHp: 3.2,
    speed: 3.2,
    hitRadius: 0.56,
    spriteWidth: 1.06,
    scale: 1.0,
    schoolSize: [4, 8],
    spawnWeight: 22,
    primaryColor: '#ff6b1a',
    secondaryColor: '#ffffff',
    accentColor: '#111827'
  },
  {
    id: 'goldfish_orange',
    name: 'Cá Vàng Cam',
    tier: 'small',
    pngUrl: `${PNG_DIR}/goldfish_orange.png`,
    coinReward: 7,
    multiplier: 7,
    baseHp: 3.4,
    speed: 3.3,
    hitRadius: 0.54,
    spriteWidth: 1.02,
    scale: 1.0,
    schoolSize: [4, 7],
    spawnWeight: 20,
    primaryColor: '#f59e0b',
    secondaryColor: '#fde047',
    accentColor: '#ea580c'
  },
  {
    id: 'yellow_tang',
    name: 'Cá Bắp Nẻ Vàng',
    tier: 'small',
    pngUrl: `${PNG_DIR}/yellow_tang.png`,
    coinReward: 9,
    multiplier: 9,
    baseHp: 4.8,
    speed: 3.1,
    hitRadius: 0.58,
    spriteWidth: 1.12,
    scale: 1.0,
    schoolSize: [4, 7],
    spawnWeight: 18,
    primaryColor: '#facc15',
    secondaryColor: '#fef08a',
    accentColor: '#ca8a04'
  },
  {
    id: 'starfish_gold',
    name: 'Sao Biển Vàng',
    tier: 'small',
    pngUrl: `${PNG_DIR}/starfish_gold.png`,
    coinReward: 10,
    multiplier: 10,
    baseHp: 5.8,
    speed: 2.3,
    hitRadius: 0.56,
    spriteWidth: 0.98,
    scale: 1.0,
    schoolSize: [3, 6],
    spawnWeight: 15,
    uprightSprite: true,
    primaryColor: '#facc15',
    secondaryColor: '#fb923c',
    accentColor: '#fef08a'
  },
  {
    id: 'rainbow_fish',
    name: 'Cá Cầu Vồng',
    tier: 'small',
    pngUrl: `${PNG_DIR}/rainbow_fish.png`,
    coinReward: 12,
    multiplier: 12,
    baseHp: 6.4,
    speed: 3.35,
    hitRadius: 0.62,
    spriteWidth: 1.20,
    scale: 1.0,
    schoolSize: [3, 6],
    spawnWeight: 16,
    primaryColor: '#38bdf8',
    secondaryColor: '#f472b6',
    accentColor: '#fde047'
  },
  {
    id: 'moorish_idol',
    name: 'Cá Thần Tiên Sọc',
    tier: 'small',
    pngUrl: `${PNG_DIR}/moorish_idol.png`,
    coinReward: 14,
    multiplier: 14,
    baseHp: 7.5,
    speed: 3.0,
    hitRadius: 0.64,
    spriteWidth: 1.24,
    scale: 1.0,
    schoolSize: [3, 5],
    spawnWeight: 14,
    primaryColor: '#fde047',
    secondaryColor: '#1e293b',
    accentColor: '#ffffff'
  },
  {
    id: 'tropical_red_fish',
    name: 'Cá Hồng Nhiệt Đới',
    tier: 'small',
    pngUrl: `${PNG_DIR}/tropical_red_fish.png`,
    coinReward: 15,
    multiplier: 15,
    baseHp: 8.5,
    speed: 2.95,
    hitRadius: 0.65,
    spriteWidth: 1.26,
    scale: 1.0,
    schoolSize: [3, 5],
    spawnWeight: 14,
    primaryColor: '#ef4444',
    secondaryColor: '#fca5a5',
    accentColor: '#7f1d1d'
  },
  {
    id: 'crab_coral_pink',
    name: 'Cua Đỏ San Hô',
    tier: 'small',
    pngUrl: `${PNG_DIR}/crab_coral_pink.png`,
    coinReward: 18,
    multiplier: 18,
    baseHp: 9.8,
    speed: 2.45,
    hitRadius: 0.62,
    spriteWidth: 1.18,
    scale: 1.0,
    schoolSize: [2, 4],
    spawnWeight: 12,
    uprightSprite: true,
    primaryColor: '#fb7185',
    secondaryColor: '#fda4af',
    accentColor: '#e11d48'
  },

  // ==================== TIER 2: MEDIUM REEF FISH (x18 - x45 Xu, moderate frequency, multi-hit) ====================
  {
    id: 'fortune_goldfish',
    name: 'Cá Vàng Phú Quý',
    tier: 'medium',
    pngUrl: `${PNG_DIR}/fortune_goldfish.png`,
    coinReward: 18,
    multiplier: 9,
    baseHp: 17,
    speed: 2.55,
    hitRadius: 0.78,
    spriteWidth: 1.52,
    scale: 1.0,
    schoolSize: [2, 4],
    spawnWeight: 10,
    primaryColor: '#f59e0b',
    secondaryColor: '#fde047',
    accentColor: '#fb7185'
  },
  {
    id: 'emperor_angelfish',
    name: 'Cá Hoàng Đế Sọc Vàng',
    tier: 'medium',
    pngUrl: `${PNG_DIR}/emperor_angelfish.png`,
    coinReward: 22,
    multiplier: 11,
    baseHp: 21,
    speed: 2.5,
    hitRadius: 0.82,
    spriteWidth: 1.60,
    scale: 1.0,
    schoolSize: [2, 4],
    spawnWeight: 9.5,
    primaryColor: '#6366f1',
    secondaryColor: '#facc15',
    accentColor: '#e0e7ff'
  },
  {
    id: 'seahorse_green',
    name: 'Cá Ngựa Ngọc Lục Bảo',
    tier: 'medium',
    pngUrl: `${PNG_DIR}/seahorse_green.png`,
    coinReward: 26,
    multiplier: 13,
    baseHp: 25,
    speed: 2.25,
    hitRadius: 0.78,
    spriteWidth: 1.38,
    scale: 1.0,
    schoolSize: [2, 3],
    spawnWeight: 9,
    uprightSprite: true,
    primaryColor: '#84cc16',
    secondaryColor: '#fde047',
    accentColor: '#365314'
  },
  {
    id: 'purple_kiss_fish',
    name: 'Cá Tím Môi Đỏ',
    tier: 'medium',
    pngUrl: `${PNG_DIR}/purple_kiss_fish.png`,
    coinReward: 30,
    multiplier: 15,
    baseHp: 29,
    speed: 2.4,
    hitRadius: 0.86,
    spriteWidth: 1.68,
    scale: 1.0,
    schoolSize: [2, 3],
    spawnWeight: 8.5,
    primaryColor: '#9333ea',
    secondaryColor: '#facc15',
    accentColor: '#ef4444'
  },
  {
    id: 'pufferfish_yellow',
    name: 'Cá Nóc Gai Vàng',
    tier: 'medium',
    pngUrl: `${PNG_DIR}/pufferfish_yellow.png`,
    coinReward: 36,
    multiplier: 18,
    baseHp: 35,
    speed: 2.2,
    hitRadius: 0.88,
    spriteWidth: 1.62,
    scale: 1.0,
    schoolSize: [2, 3],
    spawnWeight: 8,
    primaryColor: '#facc15',
    secondaryColor: '#fb923c',
    accentColor: '#fef08a'
  },
  {
    id: 'angelfish_royal',
    name: 'Cá Thiên Thần Hoàng Gia',
    tier: 'medium',
    pngUrl: `${PNG_DIR}/angelfish_royal.png`,
    coinReward: 42,
    multiplier: 21,
    baseHp: 40,
    speed: 2.3,
    hitRadius: 0.92,
    spriteWidth: 1.76,
    scale: 1.0,
    schoolSize: [2, 3],
    spawnWeight: 7.5,
    primaryColor: '#1d4ed8',
    secondaryColor: '#f59e0b',
    accentColor: '#38bdf8'
  },
  {
    id: 'hermit_crab',
    name: 'Cua Ẩn Sĩ Ốc Ngọc',
    tier: 'medium',
    pngUrl: `${PNG_DIR}/hermit_crab.png`,
    coinReward: 48,
    multiplier: 24,
    baseHp: 46,
    speed: 2.0,
    hitRadius: 0.94,
    spriteWidth: 1.78,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 7,
    uprightSprite: true,
    primaryColor: '#dc2626',
    secondaryColor: '#65a30d',
    accentColor: '#fef08a'
  },

  // ==================== TIER 3: LARGE PELAGIC FISH (x68 - x145 Xu, lower frequency, tough HP) ====================
  {
    id: 'jellyfish_pink',
    name: 'Sứa Hồng Phát Sáng',
    tier: 'large',
    pngUrl: `${PNG_DIR}/jellyfish_pink.png`,
    coinReward: 68,
    multiplier: 34,
    baseHp: 66,
    speed: 1.85,
    hitRadius: 1.04,
    spriteWidth: 1.96,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 5.4,
    uprightSprite: true,
    primaryColor: '#f43f5e',
    secondaryColor: '#fbcfe8',
    accentColor: '#fde047'
  },
  {
    id: 'jellyfish_cyan',
    name: 'Sứa Pha Lê Xanh',
    tier: 'large',
    pngUrl: `${PNG_DIR}/jellyfish_cyan.png`,
    coinReward: 78,
    multiplier: 39,
    baseHp: 76,
    speed: 1.8,
    hitRadius: 1.06,
    spriteWidth: 1.92,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 4.9,
    uprightSprite: true,
    primaryColor: '#38bdf8',
    secondaryColor: '#bae6fd',
    accentColor: '#a855f7'
  },
  {
    id: 'sea_turtle_green',
    name: 'Rùa Biển Mai Ngọc',
    tier: 'large',
    pngUrl: `${PNG_DIR}/sea_turtle_green.png`,
    coinReward: 92,
    multiplier: 46,
    baseHp: 90,
    speed: 1.85,
    hitRadius: 1.15,
    spriteWidth: 2.22,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 4.6,
    primaryColor: '#16a34a',
    secondaryColor: '#ca8a04',
    accentColor: '#86efac'
  },
  {
    id: 'emerald_gold_angelfish',
    name: 'Cá Hoàng Kim Vây Ngọc',
    tier: 'large',
    pngUrl: `${PNG_DIR}/emerald_gold_angelfish.png`,
    coinReward: 108,
    multiplier: 54,
    baseHp: 106,
    speed: 1.95,
    hitRadius: 1.18,
    spriteWidth: 2.32,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 4.2,
    primaryColor: '#0d9488',
    secondaryColor: '#facc15',
    accentColor: '#5eead4'
  },
  {
    id: 'green_sailfin_tang',
    name: 'Cá Buồm Xanh Lớn',
    tier: 'large',
    pngUrl: `${PNG_DIR}/green_sailfin_tang.png`,
    coinReward: 120,
    multiplier: 60,
    baseHp: 118,
    speed: 1.95,
    hitRadius: 1.24,
    spriteWidth: 2.44,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 3.9,
    primaryColor: '#65a30d',
    secondaryColor: '#fde047',
    accentColor: '#bef264'
  },
  {
    id: 'anglerfish_deep',
    name: 'Cá Đèn Lồng Biển Sâu',
    tier: 'large',
    pngUrl: `${PNG_DIR}/anglerfish_deep.png`,
    coinReward: 132,
    multiplier: 66,
    baseHp: 128,
    speed: 1.82,
    hitRadius: 1.22,
    spriteWidth: 2.40,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 3.6,
    primaryColor: '#9f1239',
    secondaryColor: '#fda4af',
    accentColor: '#fde047'
  },
  {
    id: 'swordfish_purple',
    name: 'Cá Kiếm Tím Hoàng Gia',
    tier: 'large',
    pngUrl: `${PNG_DIR}/swordfish_purple.png`,
    coinReward: 140,
    multiplier: 70,
    baseHp: 136,
    speed: 2.35,
    hitRadius: 1.24,
    spriteWidth: 2.38,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 3.4,
    primaryColor: '#7e22ce',
    secondaryColor: '#d8b4fe',
    accentColor: '#38bdf8'
  },
  {
    id: 'marlin_blue',
    name: 'Cá Kiếm Xanh Đại Dương',
    tier: 'large',
    pngUrl: `${PNG_DIR}/marlin_blue.png`,
    coinReward: 150,
    multiplier: 75,
    baseHp: 146,
    speed: 2.4,
    hitRadius: 1.30,
    spriteWidth: 2.62,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 3.2,
    primaryColor: '#1e3a8a',
    secondaryColor: '#93c5fd',
    accentColor: '#38bdf8'
  },

  // ==================== TIER 4: GIANT & BOMB CREATURES (x185 - x290 Xu, rare, heavy multi-hit) ====================
  {
    id: 'grouper_brown',
    name: 'Cá Mú Nâu Cổ Đại',
    tier: 'giant',
    pngUrl: `${PNG_DIR}/grouper_brown.png`,
    coinReward: 185,
    multiplier: 92,
    baseHp: 180,
    speed: 1.65,
    hitRadius: 1.46,
    spriteWidth: 2.95,
    scale: 1.0,
    schoolSize: [1, 1],
    spawnWeight: 2.5,
    primaryColor: '#92400e',
    secondaryColor: '#fbbf24',
    accentColor: '#fde68a'
  },
  {
    id: 'leafy_seadragon',
    name: 'Rồng Biển Lá Hoàng Kim',
    tier: 'giant',
    pngUrl: `${PNG_DIR}/leafy_seadragon.png`,
    coinReward: 210,
    multiplier: 105,
    baseHp: 205,
    speed: 1.62,
    hitRadius: 1.45,
    spriteWidth: 2.92,
    scale: 1.0,
    schoolSize: [1, 1],
    spawnWeight: 2.2,
    primaryColor: '#ea580c',
    secondaryColor: '#fde047',
    accentColor: '#ffffff'
  },
  {
    id: 'octopus_giant',
    name: 'Bạch Tuộc Bom Khổng Lồ',
    tier: 'bomb',
    pngUrl: `${PNG_DIR}/octopus_giant.png`,
    coinReward: 235,
    multiplier: 118,
    baseHp: 215,
    speed: 1.6,
    hitRadius: 1.52,
    spriteWidth: 2.96,
    scale: 1.0,
    schoolSize: [1, 1],
    spawnWeight: 2.1,
    uprightSprite: true,
    primaryColor: '#f43f5e',
    secondaryColor: '#fda4af',
    accentColor: '#fde047'
  },
  {
    id: 'manta_stingray',
    name: 'Cá Đuối Manta Đại Dương',
    tier: 'giant',
    pngUrl: `${PNG_DIR}/manta_stingray.png`,
    coinReward: 265,
    multiplier: 132,
    baseHp: 248,
    speed: 1.72,
    hitRadius: 1.62,
    spriteWidth: 3.28,
    scale: 1.0,
    schoolSize: [1, 1],
    spawnWeight: 1.85,
    primaryColor: '#0284c7',
    secondaryColor: '#7dd3fc',
    accentColor: '#e0f2fe'
  },
  {
    id: 'dolphin_blue',
    name: 'Cá Heo Xanh Đại Dương',
    tier: 'giant',
    pngUrl: `${PNG_DIR}/dolphin_blue.png`,
    coinReward: 295,
    multiplier: 148,
    baseHp: 275,
    speed: 1.92,
    hitRadius: 1.66,
    spriteWidth: 3.42,
    scale: 1.0,
    schoolSize: [1, 2],
    spawnWeight: 1.7,
    primaryColor: '#0ea5e9',
    secondaryColor: '#bae6fd',
    accentColor: '#38bdf8'
  },

  // ==================== TIER 5: COLOSSAL OCEAN BOSSES (x450 - x850 Xu, very rare, massive HP & sprite!) ====================
  {
    id: 'whale_azure',
    name: 'BOSS Cá Voi Lam Đại Dương',
    tier: 'boss',
    pngUrl: `${PNG_DIR}/whale_azure.png`,
    coinReward: 680,
    multiplier: 680,
    baseHp: 420,
    speed: 1.35,
    hitRadius: 2.05,
    spriteWidth: 4.15,
    scale: 1.0,
    schoolSize: [1, 1],
    spawnWeight: 1.05,
    primaryColor: '#0284c7',
    secondaryColor: '#7dd3fc',
    accentColor: '#fde047'
  },
  {
    id: 'boss_teal_shark',
    name: 'BOSS Cá Mập Xanh Biển Sâu',
    tier: 'boss',
    pngUrl: `${PNG_DIR}/boss_teal_shark.png`,
    coinReward: 850,
    multiplier: 850,
    baseHp: 510,
    speed: 1.38,
    hitRadius: 2.18,
    spriteWidth: 4.45,
    scale: 1.0,
    schoolSize: [1, 1],
    spawnWeight: 0.92,
    primaryColor: '#0f766e',
    secondaryColor: '#99f6e4',
    accentColor: '#fde047'
  },
  {
    id: 'boss_great_shark',
    name: 'BOSS Cá Mập Trắng Chúa Tể',
    tier: 'boss',
    pngUrl: `${PNG_DIR}/boss_great_shark.png`,
    coinReward: 1100,
    multiplier: 1100,
    baseHp: 620,
    speed: 1.42,
    hitRadius: 2.32,
    spriteWidth: 4.78,
    scale: 1.0,
    schoolSize: [1, 1],
    spawnWeight: 0.80,
    primaryColor: '#334155',
    secondaryColor: '#e2e8f0',
    accentColor: '#ef4444'
  },
  {
    id: 'boss_blue_whale',
    name: 'BOSS Cá Voi Xanh Hoàng Đế',
    tier: 'boss',
    pngUrl: `${PNG_DIR}/boss_blue_whale.png`,
    coinReward: 1400,
    multiplier: 1400,
    baseHp: 740,
    speed: 1.28,
    hitRadius: 2.45,
    spriteWidth: 5.05,
    scale: 1.0,
    schoolSize: [1, 1],
    spawnWeight: 0.68,
    primaryColor: '#0284c7',
    secondaryColor: '#fde047',
    accentColor: '#38bdf8'
  }
];

export type SeatIndex = 0 | 1 | 2 | 3;

export interface SeatState {
  seatIndex: SeatIndex;
  name: string;
  isHuman: boolean;
  enabled: boolean;
  ledColor: string;
  coins: number;
  score: number;
  cannonLevel: number;
  weaponId?: AmmoWeaponId;
  /** World X/Z position of this cannon turret on the arcade table */
  posX: number;
  posZ: number;
  /** Base facing direction: +1 (bottom seats aiming -Z) or -1 (top seats aiming +Z) */
  aimSign: 1 | -1;
}

export interface ScorePopupEvent {
  id: number;
  screenX: number;
  screenY: number;
  text: string;
  subText?: string;
  fontSizePx: number;
  isBoss?: boolean;
  color: string;
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  score: number;
  coins: number;
  updatedAt: number;
}

export interface FishShooterPersistedData {
  version: number;
  coins: number;
  highScore: number;
  unlockedLevel: number;
  soundEnabled: boolean;
  lastReliefAt: number;
  updatedAt: number;
  leaderboard: LeaderboardEntry[];
}

export interface FishShooterHudSnapshot {
  seats: SeatState[];
  playerCoins: number;
  playerScore: number;
  highScore: number;
  cannonLevel: number;
  selectedWeaponId: AmmoWeaponId;
  /** Remaining bullets/rounds for each of the 5 ammo types */
  ammoCounts: Record<AmmoWeaponId, number>;
  backgroundUrl: string;
  /** True once player clicks "Bắt đầu ván 1 phút" or presses Fire after loading initial Xèng */
  roundStarted: boolean;
  /** True when continuous automatic firing is active (stopped via "Dừng bắn") */
  autoFire: boolean;
  lockMode: boolean;
  lockedFishName: string | null;
  skillEnergy: number; // 0..100
  bossAlert: string | null;
  onlineMode: 'offline_bots' | 'online_ws';
  pingMs: number;
  soundEnabled: boolean;
  /** 1-Minute (60s -> 0s) round countdown */
  roundTimeLeftSec: number;
  roundFinished: boolean;
  /** Earned bonus Xèng exchangeable from round score & rank */
  claimableTokens: number;
  tokensExchanged: boolean;
  /** Live [-1..+1] aim yaw/pitch & shot sequence for driving 3D POV left-hand joystick & right-hand fire button */
  humanAimNormX: number;
  humanAimNormY: number;
  humanFireSeq: number;
  /** Projected viewport pixel coordinates directly beneath the player's cannon for the selected ammo counter */
  cannonScreenX: number;
  cannonScreenY: number;
}
