/**
 * Shared runtime state & catalog for the circular 15m x 15m "Sport - Thể thao" pavilion
 * in the North Main Hall (center X = 0, Z = -45.5, radius = 7.5m), including:
 * - Rideable Roller Skates ("Giầy trượt Patin": Hồng / Xanh / Đỏ) & Colorful Youth Scooters ("Xe Scooter")
 * - Interactive Treadmill ("Máy chạy bộ") with Start/Stop & live speed HUD
 * - Interactive Multi-Gym Bench & Weight Press/Pull/Squat Station ("Ghế băng & Máy đẩy/kéo/gánh tạ")
 * - Sport Dressing Mirror & 6-slot Patterned 3D Sport Try-On Wardrobe (Mũ, Áo, Quần, Găng tay, Giầy, Vợt Pickle Ball)
 */

import type * as THREE from 'three';
import type { PhotoCropRect } from '../components/MenuVisuals';

export type PatinColorId = 'pink' | 'blue' | 'red';
export type KickScooterColorId = 'cyan' | 'red' | 'yellow' | 'purple' | 'pink';
export type ActiveSportGearMode = 'none' | 'patin' | 'kick_scooter';
export type SportCatalogCategory =
  | 'patin'
  | 'scooter'
  | 'machines'
  | 'apparel'
  | 'sneakers'
  | 'accessories';

export type SportTryOnSlot = 'hat' | 'top' | 'bottom' | 'gloves' | 'shoes' | 'pickleball';
export type SportPatternStyle =
  | 'chevron'
  | 'stripes'
  | 'lightning'
  | 'mesh_grid'
  | 'geo_court'
  | 'carbon_neon';

export interface SportTryOnItem {
  id: string;
  slot: SportTryOnSlot;
  name: string;
  price: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  pattern: SportPatternStyle;
  badge: string;
  photoSrc?: string;
  photoCrop?: PhotoCropRect;
}

export type SportTryOnEquipped = Record<SportTryOnSlot, string | null>;

export type SportGymActivity =
  | 'none'
  | 'treadmill'
  | 'bench_sit'
  | 'bench_press'
  | 'cable_pull'
  | 'squat_rack'
  | 'spin_bike';

export interface SportProductSpec {
  id: string;
  name: string;
  category: SportCatalogCategory;
  price: number;
  accentHex: string;
  secondaryHex: string;
  badge: string;
  description: string;
  photoSrc: string;
  photoCrop?: PhotoCropRect;
  patinColor?: PatinColorId;
  scooterColor?: KickScooterColorId;
  tryOnId?: string;
}

export const SPORT_PAVILION_CENTER = {
  x: 0,
  z: -45.5,
  radius: 7.5
} as const;

/**
 * Single source of truth for interactive stations inside "Sport - Thể thao" pavilion:
 */
export const SPORT_TREADMILL_STATION = {
  // Local to pavilion center: [-4.45, 0, -2.25] -> World: [-4.45, 0, -47.75]
  x: -4.45,
  z: -47.75,
  rotY: 0.52, // Console at local +Z, runner faces SE toward open center aisle
  deckY: 0.19 // Top surface of running belt above floor
} as const;

export const SPORT_GYM_BENCH_STATION = {
  // Local to pavilion center: [-2.15, 0, -4.45] -> World: [-2.15, 0, -49.95]
  x: -2.15,
  z: -49.95,
  rotY: 0.26, // Rack & bench face SSE cleanly into pavilion
  benchSeatY: 0.48
} as const;

export const SPORT_SPIN_BIKE_STATION = {
  // Local to pavilion center: [-5.45, 0, -0.45] -> World: [-5.45, 0, -45.95]
  x: -5.45,
  z: -45.95,
  rotY: 1.15, // Rider faces ENE toward pavilion center
  saddleY: 0.90
} as const;

export const SPORT_BOXING_BAG_STATION = {
  // Local to pavilion center: [-0.25, 0, -5.65] -> World: [-0.25, 0, -51.15]
  x: -0.25,
  z: -51.15,
  bagCenterY: 1.28,
  standX: -0.25,
  standZ: -50.36,
  facingY: Math.PI
} as const;

const _mirrorRotY = -Math.PI * 0.68;
const _mirrorNx = Math.sin(_mirrorRotY);
const _mirrorNz = Math.cos(_mirrorRotY);
const _mirrorX = 5.45;
const _mirrorZ = -48.05;

export const SPORT_MIRROR_STATION = {
  x: _mirrorX,
  z: _mirrorZ,
  rotY: _mirrorRotY,
  normalX: _mirrorNx,
  normalZ: _mirrorNz,
  // Player stands 1.75m directly in front of the mirror along its front normal, facing the mirror
  standX: _mirrorX + _mirrorNx * 1.75,
  standZ: _mirrorZ + _mirrorNz * 1.75,
  standFacingY: Math.atan2(-_mirrorNx, -_mirrorNz)
} as const;

export const SPORT_TRYON_SLOT_LABELS: Record<SportTryOnSlot, string> = {
  hat: 'Mũ',
  top: 'Áo',
  bottom: 'Quần',
  gloves: 'Găng tay',
  shoes: 'Giầy',
  pickleball: 'Vợt Pickle Ball'
};

export const SPORT_TRYON_CATALOG: SportTryOnItem[] = [
  // 1. Mũ thể thao họa tiết
  {
    id: 'sport-hat-cyan',
    slot: 'hat',
    name: 'Mũ Thể Thao Racing Xanh Trắng',
    price: 290_000,
    primaryHex: '#0284c7',
    secondaryHex: '#f8fafc',
    accentHex: '#38bdf8',
    pattern: 'stripes',
    badge: 'Họa tiết sọc',
    photoSrc: '/assets/Tang1/shops/sport/sport-hat-cyan.jpg'
  },
  {
    id: 'sport-hat-coral',
    slot: 'hat',
    name: 'Mũ Thể Thao Chevron Đỏ Cam',
    price: 310_000,
    primaryHex: '#ef4444',
    secondaryHex: '#0f172a',
    accentHex: '#fb923c',
    pattern: 'chevron',
    badge: 'Chevron Pro',
    photoSrc: '/assets/Tang1/shops/sport/sport-hat-coral.jpg'
  },
  {
    id: 'sport-hat-volt',
    slot: 'hat',
    name: 'Mũ Visor Tia Chớp Volt Đen',
    price: 330_000,
    primaryHex: '#111827',
    secondaryHex: '#a3e635',
    accentHex: '#facc15',
    pattern: 'lightning',
    badge: 'Neon Volt',
    photoSrc: '/assets/Tang1/shops/sport/sport-hat-volt.jpg'
  },

  // 2. Áo thể thao họa tiết (inspired by reference sports jerseys & gym wear)
  {
    id: 'sport-top-blue-jersey',
    slot: 'top',
    name: 'Áo Jersey Thể Thao Sọc Xanh Trắng',
    price: 490_000,
    primaryHex: '#1d4ed8',
    secondaryHex: '#ffffff',
    accentHex: '#38bdf8',
    pattern: 'stripes',
    badge: 'Dry-Fit Pro',
    photoSrc: '/assets/Tang1/shops/sport/sport-top-blue-jersey.jpg'
  },
  {
    id: 'sport-top-red-pro',
    slot: 'top',
    name: 'Áo Đấu Thể Thao Họa Tiết Đỏ Đen',
    price: 520_000,
    primaryHex: '#dc2626',
    secondaryHex: '#111827',
    accentHex: '#f8fafc',
    pattern: 'chevron',
    badge: 'Racing Red',
    photoSrc: '/assets/Tang1/shops/sport/sport-top-red-pro.jpg'
  },
  {
    id: 'sport-top-neon-fitness',
    slot: 'top',
    name: 'Áo Tập Gym Họa Tiết Lưới Tím Hồng',
    price: 550_000,
    primaryHex: '#7c3aed',
    secondaryHex: '#ec4899',
    accentHex: '#38bdf8',
    pattern: 'mesh_grid',
    badge: 'Fitness 4D',
    photoSrc: '/assets/Tang1/shops/sport/sport-top-neon-fitness.jpg'
  },

  // 3. Quần thể thao họa tiết
  {
    id: 'sport-bottom-blue-stripe',
    slot: 'bottom',
    name: 'Quần Thể Thao Sọc Xanh Đen',
    price: 420_000,
    primaryHex: '#0f172a',
    secondaryHex: '#2563eb',
    accentHex: '#38bdf8',
    pattern: 'stripes',
    badge: 'Sọc thể thao',
    photoSrc: '/assets/Tang1/shops/sport/sport-bottom-blue-stripe.jpg'
  },
  {
    id: 'sport-bottom-red-track',
    slot: 'bottom',
    name: 'Quần Đùi Chạy Bộ Đỏ Trắng',
    price: 440_000,
    primaryHex: '#1e293b',
    secondaryHex: '#ef4444',
    accentHex: '#ffffff',
    pattern: 'chevron',
    badge: 'Track Pro',
    photoSrc: '/assets/Tang1/shops/sport/sport-bottom-red-track.jpg'
  },
  {
    id: 'sport-bottom-volt-grid',
    slot: 'bottom',
    name: 'Quần Tập Gym Họa Tiết Carbon Neon',
    price: 470_000,
    primaryHex: '#18181b',
    secondaryHex: '#a855f7',
    accentHex: '#22d3ee',
    pattern: 'carbon_neon',
    badge: 'Carbon Grid',
    photoSrc: '/assets/Tang1/shops/sport/sport-bottom-volt-grid.jpg'
  },

  // 4. Găng tay thể thao (inspired by reference cyan/black & dark gym fingerless gloves)
  {
    id: 'sport-gloves-cyan',
    slot: 'gloves',
    name: 'Găng Tay Tập Gym Xanh Ngọc Đen',
    price: 240_000,
    primaryHex: '#06b6d4',
    secondaryHex: '#1e293b',
    accentHex: '#e0f2fe',
    pattern: 'mesh_grid',
    badge: 'Đệm chống chai',
    photoSrc: '/assets/Tang1/shops/sport/sport-gloves-cyan.jpg'
  },
  {
    id: 'sport-gloves-orange',
    slot: 'gloves',
    name: 'Găng Tay Đẩy Tạ Đen Cam Pro',
    price: 260_000,
    primaryHex: '#18181b',
    secondaryHex: '#f97316',
    accentHex: '#facc15',
    pattern: 'stripes',
    badge: 'Bám đòn tạ',
    photoSrc: '/assets/Tang1/shops/sport/sport-gloves-orange.jpg'
  },
  {
    id: 'sport-gloves-pink',
    slot: 'gloves',
    name: 'Găng Tay Fitness Hồng Neon',
    price: 250_000,
    primaryHex: '#ec4899',
    secondaryHex: '#1e1b4b',
    accentHex: '#fbcfe8',
    pattern: 'chevron',
    badge: 'Siêu thoáng',
    photoSrc: '/assets/Tang1/shops/sport/sport-gloves-pink.jpg'
  },

  // 5. Giầy thể thao họa tiết (inspired by white/blue air sneakers & red/navy pro cleats)
  {
    id: 'sport-shoes-air-blue',
    slot: 'shoes',
    name: 'Giầy Chạy Bộ Air Trắng Sọc Xanh',
    price: 1_890_000,
    primaryHex: '#f8fafc',
    secondaryHex: '#2563eb',
    accentHex: '#0f172a',
    pattern: 'stripes',
    badge: 'Đệm khí Air',
    photoSrc: '/assets/Tang1/shops/sport/sport-shoes-air-blue.jpg'
  },
  {
    id: 'sport-shoes-red-pro',
    slot: 'shoes',
    name: 'Giầy Thể Thao Sọc Đỏ Navy Pro',
    price: 1_690_000,
    primaryHex: '#dc2626',
    secondaryHex: '#1e3a8a',
    accentHex: '#ffffff',
    pattern: 'lightning',
    badge: 'Bám sân',
    photoSrc: '/assets/Tang1/shops/sport/sport-shoes-red-pro.jpg'
  },
  {
    id: 'sport-shoes-volt-carbon',
    slot: 'shoes',
    name: 'Giầy Sneaker Chạy Bộ Volt Carbon',
    price: 1_950_000,
    primaryHex: '#18181b',
    secondaryHex: '#10b981',
    accentHex: '#a3e635',
    pattern: 'carbon_neon',
    badge: 'Đế Carbon',
    photoSrc: '/assets/Tang1/shops/sport/sport-shoes-volt-carbon.jpg'
  },

  // 6. Vợt Pickle Ball họa tiết
  {
    id: 'sport-pickle-cyan',
    slot: 'pickleball',
    name: 'Vợt Pickle Ball Carbon Cyan Pro',
    price: 1_550_000,
    primaryHex: '#0f172a',
    secondaryHex: '#06b6d4',
    accentHex: '#38bdf8',
    pattern: 'geo_court',
    badge: 'Carbon T700',
    photoSrc: '/assets/Tang1/shops/sport/sport-pickle-cyan.jpg'
  },
  {
    id: 'sport-pickle-coral',
    slot: 'pickleball',
    name: 'Vợt Pickle Ball Sunset Đỏ Cam',
    price: 1_620_000,
    primaryHex: '#1e1b4b',
    secondaryHex: '#f43f5e',
    accentHex: '#fb923c',
    pattern: 'chevron',
    badge: 'Pro Spin',
    photoSrc: '/assets/Tang1/shops/sport/sport-pickle-coral.jpg'
  },
  {
    id: 'sport-pickle-volt',
    slot: 'pickleball',
    name: 'Vợt Pickle Ball Volt Neon Tour',
    price: 1_750_000,
    primaryHex: '#111827',
    secondaryHex: '#84cc16',
    accentHex: '#facc15',
    pattern: 'lightning',
    badge: 'Tour Edition',
    photoSrc: '/assets/Tang1/shops/sport/sport-pickle-volt.jpg'
  }
];

export function getSportTryOnItem(id: string | null | undefined): SportTryOnItem | null {
  if (!id) return null;
  return SPORT_TRYON_CATALOG.find((item) => item.id === id) ?? null;
}

export const PATIN_PALETTES: Record<
  PatinColorId,
  { nameVi: string; bootHex: string; cuffHex: string; wheelHex: string; laceHex: string }
> = {
  pink: {
    nameVi: 'Patin Hồng Neon',
    bootHex: '#f472b6',
    cuffHex: '#ec4899',
    wheelHex: '#fbcfe8',
    laceHex: '#ffffff'
  },
  blue: {
    nameVi: 'Patin Xanh Đại Dương',
    bootHex: '#38bdf8',
    cuffHex: '#0284c7',
    wheelHex: '#bae6fd',
    laceHex: '#f8fafc'
  },
  red: {
    nameVi: 'Patin Đỏ Thể Thao',
    bootHex: '#ef4444',
    cuffHex: '#b91c1c',
    wheelHex: '#fecaca',
    laceHex: '#ffffff'
  }
};

export const KICK_SCOOTER_PALETTES: Record<
  KickScooterColorId,
  { nameVi: string; deckHex: string; stemHex: string; accentHex: string }
> = {
  cyan: {
    nameVi: 'Scooter Xanh Ngọc',
    deckHex: '#06b6d4',
    stemHex: '#22d3ee',
    accentHex: '#a5f3fc'
  },
  red: {
    nameVi: 'Scooter Đỏ Lửa',
    deckHex: '#ef4444',
    stemHex: '#f87171',
    accentHex: '#fecaca'
  },
  yellow: {
    nameVi: 'Scooter Vàng Năng Động',
    deckHex: '#eab308',
    stemHex: '#facc15',
    accentHex: '#fef08a'
  },
  purple: {
    nameVi: 'Scooter Tím Cá Tính',
    deckHex: '#8b5cf6',
    stemHex: '#a78bfa',
    accentHex: '#ddd6fe'
  },
  pink: {
    nameVi: 'Scooter Hồng Pastel',
    deckHex: '#ec4899',
    stemHex: '#f472b6',
    accentHex: '#fbcfe8'
  }
};

export const SPORT_SHOP_CATALOG: SportProductSpec[] = [
  // 1. Giầy trượt Patin (Hồng, Xanh, Đỏ)
  {
    id: 'sport-patin-pink',
    name: 'Giầy trượt Patin Hồng Neon Pro',
    category: 'patin',
    price: 1_450_000,
    accentHex: '#ec4899',
    secondaryHex: '#fbcfe8',
    badge: '×2.0',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-patin-pink.jpg',
    patinColor: 'pink'
  },
  {
    id: 'sport-patin-blue',
    name: 'Giầy trượt Patin Xanh Đại Dương',
    category: 'patin',
    price: 1_520_000,
    accentHex: '#0284c7',
    secondaryHex: '#bae6fd',
    badge: '×2.0',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-patin-blue.jpg',
    patinColor: 'blue'
  },
  {
    id: 'sport-patin-red',
    name: 'Giầy trượt Patin Đỏ Thể Thao',
    category: 'patin',
    price: 1_590_000,
    accentHex: '#dc2626',
    secondaryHex: '#fecaca',
    badge: '×2.0',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-patin-red.jpg',
    patinColor: 'red'
  },

  // 2. Xe Scooter nhiều màu trẻ
  {
    id: 'sport-scooter-cyan',
    name: 'Xe Scooter Xanh Ngọc',
    category: 'scooter',
    price: 2_390_000,
    accentHex: '#06b6d4',
    secondaryHex: '#a5f3fc',
    badge: '×2.0',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-scooter-cyan.jpg',
    scooterColor: 'cyan'
  },
  {
    id: 'sport-scooter-red',
    name: 'Xe Scooter Đỏ Lửa',
    category: 'scooter',
    price: 2_490_000,
    accentHex: '#ef4444',
    secondaryHex: '#fecaca',
    badge: '×2.0',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-scooter-red.jpg',
    scooterColor: 'red'
  },
  {
    id: 'sport-scooter-yellow',
    name: 'Xe Scooter Vàng Nắng',
    category: 'scooter',
    price: 2_350_000,
    accentHex: '#eab308',
    secondaryHex: '#fef08a',
    badge: '×2.0',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-scooter-yellow.jpg',
    scooterColor: 'yellow'
  },
  {
    id: 'sport-scooter-purple',
    name: 'Xe Scooter Tím Neon',
    category: 'scooter',
    price: 2_550_000,
    accentHex: '#8b5cf6',
    secondaryHex: '#ddd6fe',
    badge: '×2.0',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-scooter-purple.jpg',
    scooterColor: 'purple'
  },
  {
    id: 'sport-scooter-pink',
    name: 'Xe Scooter Hồng Pastel',
    category: 'scooter',
    price: 2_420_000,
    accentHex: '#ec4899',
    secondaryHex: '#fbcfe8',
    badge: '×2.0',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-scooter-pink.jpg',
    scooterColor: 'pink'
  },

  // 3. Máy thể thao (Gym & Cardio)
  {
    id: 'sport-machine-treadmill',
    name: 'Máy chạy bộ điện AeroRun X5',
    category: 'machines',
    price: 12_900_000,
    accentHex: '#0ea5e9',
    secondaryHex: '#e2e8f0',
    badge: 'Gym',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-machine-treadmill.jpg'
  },
  {
    id: 'sport-machine-press-rack',
    name: 'Giàn Tạ Đa Năng & Ghế Đẩy Tạ',
    category: 'machines',
    price: 15_500_000,
    accentHex: '#ef4444',
    secondaryHex: '#1e293b',
    badge: 'Gym',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-machine-press-rack.jpg'
  },
  {
    id: 'sport-machine-spinbike',
    name: 'Xe đạp tập SpinPro Đỏ Bạc',
    category: 'machines',
    price: 6_450_000,
    accentHex: '#dc2626',
    secondaryHex: '#e2e8f0',
    badge: 'Cardio',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-machine-spinbike.jpg'
  },
  {
    id: 'sport-machine-ab-bench',
    name: 'Ghế Gập Bụng Con Lăn Cam',
    category: 'machines',
    price: 2_890_000,
    accentHex: '#f97316',
    secondaryHex: '#fed7aa',
    badge: 'Core',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-machine-ab-bench.jpg'
  },

  // 4. Quần áo & Mũ & Găng tay thể thao
  {
    id: 'sport-apparel-blue-jersey',
    name: 'Áo Jersey Sọc Xanh Trắng',
    category: 'apparel',
    price: 490_000,
    accentHex: '#1d4ed8',
    secondaryHex: '#e0f2fe',
    badge: '3D',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-apparel-blue-jersey.jpg',
    tryOnId: 'sport-top-blue-jersey'
  },
  {
    id: 'sport-apparel-red-pro',
    name: 'Áo Đấu Thể Thao Đỏ Đen',
    category: 'apparel',
    price: 520_000,
    accentHex: '#dc2626',
    secondaryHex: '#fee2e2',
    badge: '3D',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-apparel-red-pro.jpg',
    tryOnId: 'sport-top-red-pro'
  },
  {
    id: 'sport-apparel-bottom-blue',
    name: 'Quần Thể Thao Sọc Xanh Đen',
    category: 'apparel',
    price: 420_000,
    accentHex: '#0f172a',
    secondaryHex: '#93c5fd',
    badge: '3D',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-apparel-bottom-blue.jpg',
    tryOnId: 'sport-bottom-blue-stripe'
  },
  {
    id: 'sport-apparel-hat-cyan',
    name: 'Mũ Thể Thao Racing Xanh',
    category: 'apparel',
    price: 290_000,
    accentHex: '#0284c7',
    secondaryHex: '#bae6fd',
    badge: '3D',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-apparel-hat-cyan.jpg',
    tryOnId: 'sport-hat-cyan'
  },

  // 5. Giầy thể thao
  {
    id: 'sport-sneaker-air-blue',
    name: 'Giầy Air Trắng Sọc Xanh',
    category: 'sneakers',
    price: 1_890_000,
    accentHex: '#2563eb',
    secondaryHex: '#e0f2fe',
    badge: '3D',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-sneaker-air-blue.jpg',
    tryOnId: 'sport-shoes-air-blue'
  },
  {
    id: 'sport-sneaker-red-pro',
    name: 'Giầy Thể Thao Đỏ Navy Pro',
    category: 'sneakers',
    price: 1_690_000,
    accentHex: '#dc2626',
    secondaryHex: '#dbeafe',
    badge: '3D',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-sneaker-red-pro.jpg',
    tryOnId: 'sport-shoes-red-pro'
  },
  {
    id: 'sport-sneaker-volt',
    name: 'Giầy Sneaker Volt Carbon',
    category: 'sneakers',
    price: 1_950_000,
    accentHex: '#10b981',
    secondaryHex: '#d1fae5',
    badge: '3D',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-sneaker-volt.jpg',
    tryOnId: 'sport-shoes-volt-carbon'
  },

  // 6. Dụng cụ thể thao & Vợt Pickle Ball
  {
    id: 'sport-acc-pickle-cyan',
    name: 'Vợt Pickle Ball Carbon Cyan',
    category: 'accessories',
    price: 1_550_000,
    accentHex: '#06b6d4',
    secondaryHex: '#0f172a',
    badge: '3D',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-acc-pickle-cyan.jpg',
    tryOnId: 'sport-pickle-cyan'
  },
  {
    id: 'sport-acc-gloves-cyan',
    name: 'Găng Tay Gym Xanh Ngọc Đen',
    category: 'accessories',
    price: 240_000,
    accentHex: '#06b6d4',
    secondaryHex: '#cffafe',
    badge: '3D',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-acc-gloves-cyan.jpg',
    tryOnId: 'sport-gloves-cyan'
  },
  {
    id: 'sport-acc-hex-dumbbells',
    name: 'Bộ Tạ Tay Lục Giác Cao Su',
    category: 'accessories',
    price: 890_000,
    accentHex: '#ec4899',
    secondaryHex: '#3b82f6',
    badge: 'Set',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-acc-hex-dumbbells.jpg'
  },
  {
    id: 'sport-acc-boxing-bag',
    name: 'Bao Cát & Găng Boxing Đỏ Đen',
    category: 'accessories',
    price: 1_750_000,
    accentHex: '#b91c1c',
    secondaryHex: '#18181b',
    badge: 'Pro',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-acc-boxing-bag.jpg'
  },
  {
    id: 'sport-acc-yoga-kit',
    name: 'Combo Bóng Yoga, Thảm & Dây Nhảy',
    category: 'accessories',
    price: 680_000,
    accentHex: '#a855f7',
    secondaryHex: '#38bdf8',
    badge: 'Kit',
    description: '',
    photoSrc: '/assets/Tang1/shops/sport/sport-acc-yoga-kit.jpg'
  }
];

/**
 * Shared 60fps mutable state for active Roller Skates (Patin) / Youth Kick Scooter riding!
 */
export const liveSportGearState = {
  activeGear: 'none' as ActiveSportGearMode,
  patinColor: 'pink' as PatinColorId,
  scooterColor: 'cyan' as KickScooterColorId,
  speed: 0, // m/s
  steerInput: 0, // -1 .. +1
  steerAngle: 0, // visual front fork turn angle (radians)
  leanAngle: 0, // visual banking roll into turns
  wheelSpin: 0, // cumulative wheel rotation (radians)
  skatePhase: 0, // cumulative roll phase
  patinPushCooldown: 0.35, // seconds of parallel two-foot coasting glide before next push
  patinPushProgress: 0, // 0 = two-foot glide, 0..1 = single-leg diagonal skating push stroke
  patinPushFoot: 1 as 1 | -1, // +1 = left leg pushes, -1 = right leg pushes (alternates every stroke)
  kickCycleCooldown: 1.1, // seconds until next periodic foot push-off kick on scooter
  kickProgress: 0, // 0 = foot on deck, 0..1 = lowering foot to floor & sweeping back to push!
  kickDipY: 0, // vertical character dip during floor kick-push
  forwardActive: false,
  reverseActive: false,
  kickBodyObj: null as THREE.Object3D | null,
  kickForkObj: null as THREE.Object3D | null,
  kickLeftGripObj: null as THREE.Object3D | null,
  kickRightGripObj: null as THREE.Object3D | null
};

/**
 * Shared 60fps mutable state for Interactive Treadmill & Multi-Gym Bench / Weight Machine!
 */
export const liveSportGymState = {
  activity: 'none' as SportGymActivity,
  isPlaying: false,
  treadmillSpeedKmh: 8.5,
  treadmillDistanceM: 0,
  treadmillBeltOffset: 0,
  spinBikeSpeedKmh: 22.0,
  spinBikeDistanceM: 0,
  spinBikeWheelAngle: 0,
  spinBikeCrankAngle: 0,
  runPhase: 0,
  workoutPhase: 0,
  repCount: 0,
  barbellOffsetY: 0, // 0..1 normalized lift travel
  cableBarOffsetY: 0, // 0..1 normalized pull-down travel
  gripReady: false,
  gripLocalX: 0,
  gripLocalY: 0.9,
  gripLocalZ: 0.04,
  spinBikeLeftGripObj: null as THREE.Object3D | null,
  spinBikeRightGripObj: null as THREE.Object3D | null,
  boxingPunchSeq: 0,
  boxingPunchHand: 'right' as 'left' | 'right',
  boxingPunchAtMs: 0
};

export function triggerBoxingBagPunch(): void {
  liveSportGymState.boxingPunchSeq += 1;
  liveSportGymState.boxingPunchHand =
    liveSportGymState.boxingPunchSeq % 2 === 1 ? 'right' : 'left';
  liveSportGymState.boxingPunchAtMs =
    typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export const SPORT_GEAR_PHYSICS = {
  // Exact 2x normal walking speed (1.78 m/s * 2 = 3.56 m/s)
  patinMaxForward: 3.56,
  patinMaxReverse: 1.78,
  scooterMaxForward: 3.56,
  scooterMaxReverse: 1.78,
  accel: 6.4,
  brakeDecel: 9.2,
  coastDrag: 2.1,
  turnRateRadPerSec: 2.35
} as const;
