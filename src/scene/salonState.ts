import { SHOP_SHIFT } from './mallLayout';
import type { HairStyle3D } from '../types/catalog';

export type SalonStationKind =
  | 'haircut'
  | 'dye'
  | 'shampoo'
  | 'blowdry'
  | 'makeup'
  | 'manicure'
  | 'pedicure';

export type SalonServicePhase =
  | 'idle'
  | 'browsing'
  | 'haircut_active'
  | 'haircut_done'
  | 'dye_active'
  | 'dye_done'
  | 'shampoo_active'
  | 'shampoo_done'
  | 'blowdry_active'
  | 'blowdry_done'
  | 'makeup_active'
  | 'makeup_done'
  | 'manicure_active'
  | 'manicure_done'
  | 'pedicure_active'
  | 'pedicure_done';

export interface SalonCatalogOption {
  id: string;
  stationGroup: 'haircut' | 'dye' | 'makeup' | 'manicure' | 'pedicure';
  name: string;
  description: string;
  priceVnd: number;
  colorHex: string;
  accentHex?: string;
  hairStyle3D?: HairStyle3D;
  photoUrl?: string;
}

export const SALON_HAIRCUT_CATALOG: SalonCatalogOption[] = [
  {
    id: 'salon-hc-long-wave',
    stationGroup: 'haircut',
    name: 'Uốn Sóng Lơi Hàn Quốc',
    description: 'Tóc dài gợn sóng bồng bềnh mềm mại, tôn nét thanh tú',
    priceVnd: 450_000,
    colorHex: '#2b1e17',
    hairStyle3D: 'long_wave',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-wave-chestnut.jpg'
  },
  {
    id: 'salon-hc-chic-bob',
    stationGroup: 'haircut',
    name: 'Cắt Bob Layer Cá Tính',
    description: 'Kiểu tóc ngắn ôm mặt trẻ trung, năng động chuẩn salon',
    priceVnd: 380_000,
    colorHex: '#261b15',
    hairStyle3D: 'chic_bob',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-bob-milktea.jpg'
  },
  {
    id: 'salon-hc-french-curls',
    stationGroup: 'haircut',
    name: 'Xoăn Lọn Kiểu Pháp Quý Phái',
    description: 'Lọn tóc xoăn bồng quyến rũ phong cách Paris sang chảnh',
    priceVnd: 520_000,
    colorHex: '#3b2418',
    hairStyle3D: 'french_curls',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-curls-honey.jpg'
  },
  {
    id: 'salon-hc-high-ponytail',
    stationGroup: 'haircut',
    name: 'Tỉa Layer Buộc Đuôi Ngựa Cao',
    description: 'Tạo kiểu đuôi ngựa cao năng động kèm kẹp nơ ánh kim',
    priceVnd: 350_000,
    colorHex: '#221814',
    hairStyle3D: 'high_ponytail',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-ponytail-wine.jpg'
  },
  {
    id: 'salon-hc-korean-bun',
    stationGroup: 'haircut',
    name: 'Búi Tóc Thấp Trâm Vàng Thanh Lịch',
    description: 'Búi tóc kiểu Hàn kèm trâm cài vàng champagne tinh tế',
    priceVnd: 420_000,
    colorHex: '#2d201a',
    hairStyle3D: 'korean_bun',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-bun-platinum.jpg'
  }
];

export const SALON_DYE_CATALOG: SalonCatalogOption[] = [
  {
    id: 'salon-dye-black',
    stationGroup: 'dye',
    name: 'Đen Tuyền Bóng Mượt',
    description: 'Phủ bóng đen tuyền tự nhiên, óng ả chuẩn Á Đông',
    priceVnd: 550_000,
    colorHex: '#1b1817',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-layered-black.jpg'
  },
  {
    id: 'salon-dye-chestnut',
    stationGroup: 'dye',
    name: 'Nâu Hạt Dẻ Ấm Áp',
    description: 'Sắc nâu hạt dẻ dịu nhẹ, nâng tông da sáng rạng rỡ',
    priceVnd: 650_000,
    colorHex: '#6e4228',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-wave-chestnut.jpg'
  },
  {
    id: 'salon-dye-caramel',
    stationGroup: 'dye',
    name: 'Nâu Tây Caramel Thời Thượng',
    description: 'Tông nâu mật ong pha ánh caramel hiện đại cực hút mắt',
    priceVnd: 750_000,
    colorHex: '#a56734',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-curls-honey.jpg'
  },
  {
    id: 'salon-dye-burgundy',
    stationGroup: 'dye',
    name: 'Đỏ Rượu Vang Quyến Rũ',
    description: 'Ánh đỏ rượu vang sang trọng, nổi bật dưới ánh đèn',
    priceVnd: 820_000,
    colorHex: '#7f1d34',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-ponytail-wine.jpg'
  },
  {
    id: 'salon-dye-rosepink',
    stationGroup: 'dye',
    name: 'Hồng Pastel Khói Ngọt Ngào',
    description: 'Hồng khói pastel trendy cá tính đậm chất fashionista',
    priceVnd: 920_000,
    colorHex: '#e48bb0',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-bob-milktea.jpg'
  },
  {
    id: 'salon-dye-platinum',
    stationGroup: 'dye',
    name: 'Vàng Bạch Kim Sang Chảnh',
    description: 'Bạch kim ánh khói chuẩn sao quốc tế, sáng bật tông',
    priceVnd: 980_000,
    colorHex: '#e7d5a8',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-bun-platinum.jpg'
  },
  {
    id: 'salon-dye-ashblue',
    stationGroup: 'dye',
    name: 'Xanh Khói Ash Blue Cá Tính',
    description: 'Sắc xanh dương khói lạnh cực ngầu và thời thượng',
    priceVnd: 890_000,
    colorHex: '#3b6a9c',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-layered-black.jpg'
  },
  {
    id: 'salon-dye-lavender',
    stationGroup: 'dye',
    name: 'Tím Khoai Môn Khói Mơ Màng',
    description: 'Ánh tím lavender khói nhẹ nhàng đầy mê hoặc',
    priceVnd: 880_000,
    colorHex: '#8b63b8',
    photoUrl: '/assets/Tang1/shops/salon/beauty-hair-bob-milktea.jpg'
  }
];

export const SALON_MAKEUP_CATALOG: SalonCatalogOption[] = [
  {
    id: 'salon-mk-korean',
    stationGroup: 'makeup',
    name: 'Trang Điểm Trong Veo Hàn Quốc',
    description: 'Nền căng bóng, má hồng đào và son tint hồng đất tự nhiên',
    priceVnd: 480_000,
    colorHex: '#f48fb1',
    accentHex: '#e57373',
    photoUrl: '/assets/Tang1/shops/salon/beauty-skin-sunscreen-toneup.jpg'
  },
  {
    id: 'salon-mk-glam',
    stationGroup: 'makeup',
    name: 'Tone Tây Sang Chảnh Đỏ Ruby',
    description: 'Đánh khối sắc sảo, mắt khói ánh đồng và son đỏ quyền lực',
    priceVnd: 650_000,
    colorHex: '#d32f2f',
    accentHex: '#c98a5b',
    photoUrl: '/assets/Tang1/shops/salon/beauty-skin-retinol-elixir.jpg'
  },
  {
    id: 'salon-mk-peach',
    stationGroup: 'makeup',
    name: 'Makeup Cam Đào Ngọt Ngào',
    description: 'Má hồng cam sữa tươi tắn, nhũ mắt lấp lánh nhẹ nhàng',
    priceVnd: 520_000,
    colorHex: '#ff8a65',
    accentHex: '#ffb74d',
    photoUrl: '/assets/Tang1/shops/salon/beauty-skin-ceramide-cream.jpg'
  },
  {
    id: 'salon-mk-party',
    stationGroup: 'makeup',
    name: 'Dự Tiệc Kim Tuyến Nổi Bật',
    description: 'Mắt nhũ kim tuyến lấp lánh kết hợp son hồng mận kiêu sa',
    priceVnd: 780_000,
    colorHex: '#ad1457',
    accentHex: '#f5d07a',
    photoUrl: '/assets/Tang1/shops/salon/beauty-skin-ha-serum.jpg'
  }
];

export const SALON_MANICURE_CATALOG: SalonCatalogOption[] = [
  {
    id: 'salon-mn-cherry',
    stationGroup: 'manicure',
    name: 'Sơn Gel Đỏ Cherry Quyến Rũ',
    description: 'Sơn gel bóng gương 3 lớp bền màu, tôn da tay trắng mịn',
    priceVnd: 260_000,
    colorHex: '#be123c',
    photoUrl: '/assets/Tang1/shops/salon/beauty-nails-wine-red.jpg'
  },
  {
    id: 'salon-mn-ombre',
    stationGroup: 'manicure',
    name: 'Móng Ombre Hồng Pastel',
    description: 'Loang màu hồng phấn chuyển sắc trắng sữa nữ tính nhẹ nhàng',
    priceVnd: 320_000,
    colorHex: '#f9a8d4',
    photoUrl: '/assets/Tang1/shops/salon/beauty-nails-ombre-pink.jpg'
  },
  {
    id: 'salon-mn-diamond',
    stationGroup: 'manicure',
    name: 'Đính Đá Kim Cương Luxury',
    description: 'Nền nude ánh nhũ đính đá pha lê lấp lánh nổi bật',
    priceVnd: 450_000,
    colorHex: '#f5d07a',
    photoUrl: '/assets/Tang1/shops/salon/beauty-nails-cateye-gold.jpg'
  },
  {
    id: 'salon-mn-french',
    stationGroup: 'manicure',
    name: 'Sơn Đầu Móng Kiểu Pháp',
    description: 'Đầu móng trắng tinh khôi thanh lịch chuẩn quý cô',
    priceVnd: 290_000,
    colorHex: '#f8fafc',
    photoUrl: '/assets/Tang1/shops/salon/beauty-nails-french-white.jpg'
  }
];

export const SALON_PEDICURE_CATALOG: SalonCatalogOption[] = [
  {
    id: 'salon-pd-herbal-red',
    stationGroup: 'pedicure',
    name: 'Ngâm Chân Thảo Dược & Gel Đỏ',
    description: 'Thư giãn ngâm chân thảo mộc ấm áp, cắt da và sơn gel đỏ đô',
    priceVnd: 340_000,
    colorHex: '#9f1239',
    photoUrl: '/assets/Tang1/shops/salon/beauty-nails-wine-red.jpg'
  },
  {
    id: 'salon-pd-pearl',
    stationGroup: 'pedicure',
    name: 'Đính Ngọc Trai Móng Chân',
    description: 'Sơn gel trắng ngọc trai điểm xuyết hạt đá tinh tế sang trọng',
    priceVnd: 420_000,
    colorHex: '#f1f5f9',
    photoUrl: '/assets/Tang1/shops/salon/beauty-nails-french-white.jpg'
  },
  {
    id: 'salon-pd-rose',
    stationGroup: 'pedicure',
    name: 'Spa Móng Chân Hoa Hồng Cao Cấp',
    description: 'Tẩy tế bào chết hoa hồng, mát xa chân và sơn gel hồng san hô',
    priceVnd: 490_000,
    colorHex: '#fb7185',
    photoUrl: '/assets/Tang1/shops/salon/beauty-nails-ombre-pink.jpg'
  },
  {
    id: 'salon-pd-gold',
    stationGroup: 'pedicure',
    name: 'Sơn Gel Nhũ Vàng Champagne',
    description: 'Màu vàng nhũ ánh kim nhẹ nhàng, sạch sẽ và sang chảnh',
    priceVnd: 380_000,
    colorHex: '#d4af37',
    photoUrl: '/assets/Tang1/shops/salon/beauty-nails-cateye-gold.jpg'
  }
];

export interface SalonStationSpec {
  id: string;
  kind: SalonStationKind;
  label: string;
  /** Local coordinates inside BeautySalonInterior group */
  localX: number;
  localZ: number;
  /** World coordinates (local + SHOP_SHIFT.westColDx / southRowDz) */
  worldX: number;
  worldZ: number;
  /** Cushion surface Y (or mattress top Y for shampoo beds) */
  seatHeight: number;
  /** World yaw the seated/lying player faces */
  facingYaw: number;
  /** Sitting vs lying on shampoo bed */
  pose: 'seated' | 'lying';
  /** Safe walk-off exit spot in world space */
  exitWorldX: number;
  exitWorldZ: number;
  /** Local position where the service staff NPC works when servicing this station */
  staffLocalX: number;
  staffLocalZ: number;
  staffFacingYaw: number;
  initiallyOccupiedByNpc: boolean;
  npcConfig?: {
    id: string;
    name: string;
    seed: number;
    gender: 'female' | 'male';
    hairStyle:
      | 'long_straight'
      | 'ponytail_neat'
      | 'shoulder_layered'
      | 'low_bun'
      | 'side_lob'
      | 'half_up'
      | 'short_male';
  };
}

const DX = SHOP_SHIFT.westColDx; // -6.5
const DZ = SHOP_SHIFT.southRowDz; // +4.5

function mkStation(
  raw: Omit<SalonStationSpec, 'worldX' | 'worldZ' | 'exitWorldX' | 'exitWorldZ'> & {
    exitLocalX: number;
    exitLocalZ: number;
  }
): SalonStationSpec {
  return {
    id: raw.id,
    kind: raw.kind,
    label: raw.label,
    localX: raw.localX,
    localZ: raw.localZ,
    worldX: raw.localX + DX,
    worldZ: raw.localZ + DZ,
    seatHeight: raw.seatHeight,
    facingYaw: raw.facingYaw,
    pose: raw.pose,
    exitWorldX: raw.exitLocalX + DX,
    exitWorldZ: raw.exitLocalZ + DZ,
    staffLocalX: raw.staffLocalX,
    staffLocalZ: raw.staffLocalZ,
    staffFacingYaw: raw.staffFacingYaw,
    initiallyOccupiedByNpc: raw.initiallyOccupiedByNpc,
    npcConfig: raw.npcConfig
  };
}

/**
 * Complete registry of ALL interactive service stations inside JR Beauty Salon (Ô 11):
 * - 3 Haircut chairs (North side of styling island, real arched mirrors)
 * - 3 Hair Dyeing / Styling chairs (South side of styling island, real arched mirrors)
 * - 3 Shampoo reclining beds (Shampoo Room, South-West)
 * - 2 Blow-dry & styling chairs (Drying Zone, Center-East, real arched mirrors)
 * - 2 Makeup vanity chairs (Hollywood Mirror Vanity Bay, East-Center, real mirrors)
 * - 2 Manicure chairs (Marble Nail Table, North-East, real tabletop mirrors)
 * - 2 Elevated Pedicure thrones (Raised Spa Plinths, North-East, real wall mirror + floor-seated tech)
 */
export const SALON_STATIONS: SalonStationSpec[] = [
  // ── 1. HAIRCUT CHAIRS (North row of center styling island, facing +Z into North arched mirrors) ──
  mkStation({
    id: 'salon-cut-1',
    kind: 'haircut',
    label: 'Ghế Cắt Tóc #1',
    localX: -42.2,
    localZ: 39.68,
    seatHeight: 0.56,
    facingYaw: 0,
    pose: 'seated',
    exitLocalX: -42.2,
    exitLocalZ: 38.75,
    staffLocalX: -42.2,
    staffLocalZ: 39.02,
    staffFacingYaw: 0,
    initiallyOccupiedByNpc: false
  }),
  mkStation({
    id: 'salon-cut-2',
    kind: 'haircut',
    label: 'Ghế Cắt Tóc #2',
    localX: -40.7,
    localZ: 39.68,
    seatHeight: 0.56,
    facingYaw: 0,
    pose: 'seated',
    exitLocalX: -40.7,
    exitLocalZ: 38.75,
    staffLocalX: -40.7,
    staffLocalZ: 39.02,
    staffFacingYaw: 0,
    initiallyOccupiedByNpc: true,
    npcConfig: {
      id: 'beauty_cut_customer',
      name: 'Khách cắt tóc',
      seed: 9202,
      gender: 'female',
      hairStyle: 'shoulder_layered'
    }
  }),
  mkStation({
    id: 'salon-cut-3',
    kind: 'haircut',
    label: 'Ghế Cắt Tóc #3',
    localX: -39.2,
    localZ: 39.68,
    seatHeight: 0.56,
    facingYaw: 0,
    pose: 'seated',
    exitLocalX: -39.2,
    exitLocalZ: 38.75,
    staffLocalX: -39.2,
    staffLocalZ: 39.02,
    staffFacingYaw: 0,
    initiallyOccupiedByNpc: false
  }),

  // ── 2. HAIR DYEING & STYLING CHAIRS (South row of center island, facing -Z into South arched mirrors) ──
  mkStation({
    id: 'salon-dye-1',
    kind: 'dye',
    label: 'Ghế Nhuộm Tóc #1',
    localX: -42.2,
    localZ: 41.92,
    seatHeight: 0.56,
    facingYaw: Math.PI,
    pose: 'seated',
    exitLocalX: -42.2,
    exitLocalZ: 42.85,
    staffLocalX: -42.2,
    staffLocalZ: 42.58,
    staffFacingYaw: Math.PI,
    initiallyOccupiedByNpc: false
  }),
  mkStation({
    id: 'salon-dye-2',
    kind: 'dye',
    label: 'Ghế Nhuộm Tóc #2',
    localX: -40.7,
    localZ: 41.92,
    seatHeight: 0.56,
    facingYaw: Math.PI,
    pose: 'seated',
    exitLocalX: -40.7,
    exitLocalZ: 42.85,
    staffLocalX: -40.7,
    staffLocalZ: 42.58,
    staffFacingYaw: Math.PI,
    initiallyOccupiedByNpc: true,
    npcConfig: {
      id: 'beauty_dye_customer',
      name: 'Khách nhuộm tóc',
      seed: 9208,
      gender: 'female',
      hairStyle: 'long_straight'
    }
  }),
  mkStation({
    id: 'salon-dye-3',
    kind: 'dye',
    label: 'Ghế Nhuộm Tóc #3',
    localX: -39.2,
    localZ: 41.92,
    seatHeight: 0.56,
    facingYaw: Math.PI,
    pose: 'seated',
    exitLocalX: -39.2,
    exitLocalZ: 42.85,
    staffLocalX: -39.2,
    staffLocalZ: 42.58,
    staffFacingYaw: Math.PI,
    initiallyOccupiedByNpc: false
  }),

  // ── 3. SHAMPOO RECLINING BEDS (Shampoo Room, South-West) ──
  mkStation({
    id: 'salon-wash-1',
    kind: 'shampoo',
    label: 'Giường Gội Đầu #1',
    localX: -44.65,
    localZ: 46.55,
    seatHeight: 0.76,
    facingYaw: 0,
    pose: 'lying',
    exitLocalX: -44.65,
    exitLocalZ: 44.55,
    staffLocalX: -44.65,
    staffLocalZ: 45.23,
    staffFacingYaw: 0,
    initiallyOccupiedByNpc: false
  }),
  mkStation({
    id: 'salon-wash-2',
    kind: 'shampoo',
    label: 'Giường Gội Đầu #2',
    localX: -42.6,
    localZ: 46.55,
    seatHeight: 0.76,
    facingYaw: 0,
    pose: 'lying',
    exitLocalX: -42.6,
    exitLocalZ: 44.55,
    staffLocalX: -42.6,
    staffLocalZ: 45.23,
    staffFacingYaw: 0,
    initiallyOccupiedByNpc: true,
    npcConfig: {
      id: 'beauty_wash_customer',
      name: 'Khách gội đầu',
      seed: 9232,
      gender: 'female',
      hairStyle: 'long_straight'
    }
  }),
  mkStation({
    id: 'salon-wash-3',
    kind: 'shampoo',
    label: 'Giường Gội Đầu #3',
    localX: -40.55,
    localZ: 46.55,
    seatHeight: 0.76,
    facingYaw: 0,
    pose: 'lying',
    exitLocalX: -40.55,
    exitLocalZ: 44.55,
    staffLocalX: -40.55,
    staffLocalZ: 45.23,
    staffFacingYaw: 0,
    initiallyOccupiedByNpc: false
  }),

  // ── 4. BLOW-DRY & STYLING CHAIRS (Drying Zone, Center-East, facing North mirrors) ──
  mkStation({
    id: 'salon-dry-1',
    kind: 'blowdry',
    label: 'Ghế Sấy Tóc #1',
    localX: -36.52,
    localZ: 41.8,
    seatHeight: 0.56,
    facingYaw: Math.PI,
    pose: 'seated',
    exitLocalX: -36.52,
    exitLocalZ: 42.85,
    staffLocalX: -36.52,
    staffLocalZ: 42.46,
    staffFacingYaw: Math.PI,
    initiallyOccupiedByNpc: false
  }),
  mkStation({
    id: 'salon-dry-2',
    kind: 'blowdry',
    label: 'Ghế Sấy Tóc #2',
    localX: -35.08,
    localZ: 41.8,
    seatHeight: 0.56,
    facingYaw: Math.PI,
    pose: 'seated',
    exitLocalX: -35.08,
    exitLocalZ: 42.85,
    staffLocalX: -35.08,
    staffLocalZ: 42.46,
    staffFacingYaw: Math.PI,
    initiallyOccupiedByNpc: true,
    npcConfig: {
      id: 'beauty_dryer_customer',
      name: 'Khách sấy tóc',
      seed: 9212,
      gender: 'female',
      hairStyle: 'side_lob'
    }
  }),

  // ── 5. MAKEUP VANITY CHAIRS (Hollywood Vanity Mirror Bay, East-Center) ──
  mkStation({
    id: 'salon-makeup-1',
    kind: 'makeup',
    label: 'Bàn Trang Điểm #1',
    localX: -32.92,
    localZ: 41.15,
    seatHeight: 0.56,
    facingYaw: Math.PI / 2,
    pose: 'seated',
    exitLocalX: -33.78,
    exitLocalZ: 41.15,
    staffLocalX: -33.15,
    staffLocalZ: 40.52,
    staffFacingYaw: 0.35,
    initiallyOccupiedByNpc: false
  }),
  mkStation({
    id: 'salon-makeup-2',
    kind: 'makeup',
    label: 'Bàn Trang Điểm #2',
    localX: -32.92,
    localZ: 42.55,
    seatHeight: 0.56,
    facingYaw: Math.PI / 2,
    pose: 'seated',
    exitLocalX: -33.78,
    exitLocalZ: 42.55,
    staffLocalX: -33.15,
    staffLocalZ: 43.18,
    staffFacingYaw: Math.PI - 0.35,
    initiallyOccupiedByNpc: true,
    npcConfig: {
      id: 'beauty_makeup_customer',
      name: 'Khách trang điểm',
      seed: 9252,
      gender: 'female',
      hairStyle: 'half_up'
    }
  }),

  // ── 6. MANICURE TABLE CHAIRS (North-East Nail Spa, facing North across marble nail table) ──
  mkStation({
    id: 'salon-manicure-1',
    kind: 'manicure',
    label: 'Bàn Làm Móng Tay #1',
    localX: -38.55,
    localZ: 36.42,
    seatHeight: 0.56,
    facingYaw: Math.PI,
    pose: 'seated',
    exitLocalX: -38.55,
    exitLocalZ: 37.35,
    staffLocalX: -38.55,
    staffLocalZ: 34.78,
    staffFacingYaw: 0,
    initiallyOccupiedByNpc: true,
    npcConfig: {
      id: 'beauty_nail_customer',
      name: 'Khách làm móng tay',
      seed: 9222,
      gender: 'female',
      hairStyle: 'long_straight'
    }
  }),
  mkStation({
    id: 'salon-manicure-2',
    kind: 'manicure',
    label: 'Bàn Làm Móng Tay #2',
    localX: -37.45,
    localZ: 36.42,
    seatHeight: 0.56,
    facingYaw: Math.PI,
    pose: 'seated',
    exitLocalX: -37.45,
    exitLocalZ: 37.35,
    staffLocalX: -37.45,
    staffLocalZ: 34.78,
    staffFacingYaw: 0,
    initiallyOccupiedByNpc: false
  }),

  // ── 7. ELEVATED PEDICURE THRONES (Player sits UP HIGH at y=0.96, NPC tech sits LOW on floor!) ──
  mkStation({
    id: 'salon-pedicure-1',
    kind: 'pedicure',
    label: 'Ghế Làm Móng Chân #1',
    localX: -35.1,
    localZ: 34.76,
    seatHeight: 0.96,
    facingYaw: 0,
    pose: 'seated',
    exitLocalX: -35.1,
    exitLocalZ: 36.55,
    staffLocalX: -35.1,
    staffLocalZ: 36.02,
    staffFacingYaw: Math.PI,
    initiallyOccupiedByNpc: false
  }),
  mkStation({
    id: 'salon-pedicure-2',
    kind: 'pedicure',
    label: 'Ghế Làm Móng Chân #2',
    localX: -33.7,
    localZ: 34.76,
    seatHeight: 0.96,
    facingYaw: 0,
    pose: 'seated',
    exitLocalX: -33.7,
    exitLocalZ: 36.55,
    staffLocalX: -33.7,
    staffLocalZ: 36.02,
    staffFacingYaw: Math.PI,
    initiallyOccupiedByNpc: true,
    npcConfig: {
      id: 'beauty_pedi_customer',
      name: 'Khách làm móng chân',
      seed: 9262,
      gender: 'female',
      hairStyle: 'low_bun'
    }
  })
];

export function getSalonStationById(id: string | null | undefined): SalonStationSpec | null {
  if (!id) return null;
  return SALON_STATIONS.find((s) => s.id === id) ?? null;
}

export interface SalonChaseAnimState {
  stationId: string;
  startedAtMs: number;
  targetX: number;
  targetZ: number;
}

export const liveSalonState = {
  /** Currently chased-off NPC animation per stationId */
  chasedAtMs: {} as Record<string, number>,
  /** Active short chase-off attack strike triggered by player */
  activeChaseAttack: null as SalonChaseAnimState | null,
  /** Live service start timestamp (performance.now()) for synchronized 3D staff & VFX phases */
  serviceStartedAtMs: 0,
  /** Live active station kind for fast frame-rate queries without React re-renders */
  activeStationId: null as string | null,
  activePhase: 'idle' as SalonServicePhase,
  /** Whether the dark navy-blue salon cutting cape is currently draped on the player */
  capeVisible: false,
  /** White shampoo lather intensity [0..1] on player's hair */
  shampooFoamLevel: 0,
  /** Facial oil glow intensity [0..1] during shampoo massage phase */
  facialOilGlow: 0,
  /** Blow-dry wind level [0..1] */
  blowDryWindLevel: 0
};

/**
 * Finds the closest Salon station (empty or NPC-occupied) within reach when player is inside JR Beauty Salon.
 */
export function findNearestSalonStation(
  px: number,
  pz: number,
  chasedStationIds: string[]
): { emptyStation: SalonStationSpec | null; occupiedStation: SalonStationSpec | null } {
  // Quick bounding box check for JR Beauty Salon (X ∈ [-53.2, -37.8], Z ∈ [37.8, 53.2])
  if (px < -53.4 || px > -37.6 || pz < 37.6 || pz > 53.4) {
    return { emptyStation: null, occupiedStation: null };
  }

  let bestEmpty: SalonStationSpec | null = null;
  let bestEmptyDist = Infinity;
  let bestOccupied: SalonStationSpec | null = null;
  let bestOccupiedDist = Infinity;

  for (const st of SALON_STATIONS) {
    const isOccupied = st.initiallyOccupiedByNpc && !chasedStationIds.includes(st.id);
    // Use generous reach for shampoo beds (long reclining bed) & pedicure raised plinths
    const maxDist =
      st.kind === 'shampoo' ? 2.15 : st.kind === 'pedicure' ? 2.05 : st.kind === 'manicure' ? 1.55 : 1.50;
    const d = Math.hypot(px - st.worldX, pz - st.worldZ);
    if (d > maxDist) continue;
    if (isOccupied) {
      if (d < bestOccupiedDist) {
        bestOccupiedDist = d;
        bestOccupied = st;
      }
    } else if (d < bestEmptyDist) {
      bestEmptyDist = d;
      bestEmpty = st;
    }
  }

  // Prefer whichever is closer if both exist, keeping both returned for clean UI priority
  if (bestEmpty && bestOccupied) {
    if (bestOccupiedDist + 0.12 < bestEmptyDist) {
      return { emptyStation: null, occupiedStation: bestOccupied };
    }
    return { emptyStation: bestEmpty, occupiedStation: null };
  }
  return { emptyStation: bestEmpty, occupiedStation: bestOccupied };
}
