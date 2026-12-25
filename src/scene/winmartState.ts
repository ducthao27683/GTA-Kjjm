import { winmartLocalToWorld } from './mallLayout';

/**
 * All 13 real WinMart supermarket reference photographs provided by the user,
 * referenced directly from /assets/Tang1/aistudio/ for authentic high-resolution textures,
 * backdrops, signage, and stall-catalog previews.
 */
export const WINMART_PHOTOS = {
  cooler6Door: '/assets/Tang1/aistudio/cach-su-dung-tu-mat-tiet-kiem-dien-800x600_26640a36.jpg',
  meatTrays: '/assets/Tang1/aistudio/brg2_66ee0d05.jpg',
  fruitBaskets: '/assets/Tang1/aistudio/images__1__b91d3299.jfif',
  deliChiller: '/assets/Tang1/aistudio/images_acf54523.jfif',
  meatDeliCounter:
    '/assets/Tang1/aistudio/hang-hoa-tai-winmart-winmart-dam-bao-tuoi-sach-nguon-goc-xuat-xu-ro-rang-1676345923_cc0878d2.jfif',
  promoIsland:
    '/assets/Tang1/aistudio/banh-trung-thu-mama-hy-tai-he-thong-winmart-1788081683559-1788081683786700647776_6f126465.jpg',
  detergentAisle: '/assets/Tang1/aistudio/ke-sieu-thi-vinmart-1__1__7f64beb5.jpg',
  promoDryWall: '/assets/Tang1/aistudio/photo1658117864058-1658117864211714108830_629a303e.webp',
  openFruitChiller: '/assets/Tang1/aistudio/winmart-vicom-plaza-toplistnghean-3_51145bf8.jpg',
  veggieIslands: '/assets/Tang1/aistudio/Sieu-Thi-Ha-Noi-1_4b3b2dd5.jpg',
  leafyVeggieChiller: '/assets/Tang1/aistudio/winmart-vicom-plaza-toplistnghean-4_9ef9e5e2.jpg',
  dryGroceriesWall: '/assets/Tang1/aistudio/Wincommerce-Ra-Mat-T_4e516c6b.jpg',
  tropicalFruits:
    '/assets/Tang1/aistudio/vhn37Zkik3VvLLVW6AZkbQqVCrjY6x9QxVI7KkBljjMdzYSAR596j63247uvxNLTJGKaSf15KwythABnD0RCKfwA___44ec9e19.webp'
} as const;

export type WinMartZoneId =
  | 'fruits'
  | 'veggies'
  | 'meat_seafood'
  | 'deli_chilled'
  | 'beverages'
  | 'dry_groceries'
  | 'promo_household';

export type WinMartProductShape = 'fruit' | 'veggie' | 'tray' | 'bottle' | 'pouch' | 'box';

export interface WinMartProduct {
  id: string;
  zoneId: WinMartZoneId;
  name: string;
  unit: string;
  price: number;
  shape: WinMartProductShape;
  color: string;
  accentColor: string;
  photoUrl: string;
}

export interface WinMartZoneSpec {
  id: WinMartZoneId;
  title: string;
  subtitle: string;
  photoUrl: string;
  /** Multiple local (lx, lz) anchor points in WinMart interior where player sees "Xem" for this zone */
  localAnchors: Array<{ lx: number; lz: number; radius: number }>;
  worldAnchors: Array<{ wx: number; wz: number; radius: number }>;
}

export interface WinMartBasketEntry {
  product: WinMartProduct;
  qty: number;
}

export type WinMartCheckoutPhase =
  | 'idle'
  | 'unloading_and_scanning'
  | 'awaiting_card'
  | 'paying_card'
  | 'ready_pickup';

const RAW_ZONES: Array<Omit<WinMartZoneSpec, 'worldAnchors'>> = [
  {
    id: 'fruits',
    title: 'Trái Cây Tươi & Nhập Khẩu',
    subtitle: 'Táo New Zealand · Xoài Cát Chu · Sầu Riêng · Lê Đường · Cam Quýt',
    photoUrl: WINMART_PHOTOS.tropicalFruits,
    localAnchors: [
      { lx: -8.6, lz: 17.6, radius: 3.2 },
      { lx: 8.5, lz: 17.4, radius: 3.1 }
    ]
  },
  {
    id: 'veggies',
    title: 'Rau Củ Quả Sạch WinEco',
    subtitle: 'Xà Lách Thủy Canh · Dưa Leo · Bắp Cải Tím · Cà Tím · Bí Ngòi',
    photoUrl: WINMART_PHOTOS.veggieIslands,
    localAnchors: [
      { lx: -8.6, lz: 22.4, radius: 3.2 },
      { lx: -12.6, lz: 20.0, radius: 2.8 }
    ]
  },
  {
    id: 'meat_seafood',
    title: 'Thịt Mát MEATDeli & Thủy Hải Sản',
    subtitle: 'Ba Rọi MEATDeli · Ức Gà CP VietGAP · Cá Hồi · Tôm Sú Tươi',
    photoUrl: WINMART_PHOTOS.meatDeliCounter,
    localAnchors: [
      { lx: -8.6, lz: 30.5, radius: 3.5 },
      { lx: -8.6, lz: 36.2, radius: 3.8 },
      { lx: -12.6, lz: 29.7, radius: 2.8 }
    ]
  },
  {
    id: 'deli_chilled',
    title: 'Tủ Mát Xúc Xích, Đồ Nguội & Sữa',
    subtitle: 'Xúc Xích Đức · Chả Lụa · Sữa Tươi · Sữa Chua · Thực Phẩm Chế Biến',
    photoUrl: WINMART_PHOTOS.deliChiller,
    localAnchors: [
      { lx: -12.6, lz: 25.2, radius: 2.9 },
      { lx: -12.6, lz: 34.2, radius: 2.9 },
      { lx: 0.0, lz: 36.2, radius: 3.8 }
    ]
  },
  {
    id: 'beverages',
    title: 'Tủ Mát Nước Giải Khát & Bia',
    subtitle: 'Nước Suối · Coca-Cola · Bia Tiger & Heineken · Nước Ép Trái Cây',
    photoUrl: WINMART_PHOTOS.cooler6Door,
    localAnchors: [
      { lx: 12.6, lz: 20.0, radius: 3.0 },
      { lx: 12.6, lz: 29.0, radius: 3.0 },
      { lx: 8.8, lz: 24.4, radius: 3.1 }
    ]
  },
  {
    id: 'dry_groceries',
    title: 'Đồ Khô, Mì Gói, Dầu Ăn & Gia Vị',
    subtitle: 'Dầu Ăn · Nước Mắm · Cà Phê · Ngũ Cốc · Gạo ST25 · Mì Gói',
    photoUrl: WINMART_PHOTOS.dryGroceriesWall,
    localAnchors: [
      { lx: -3.4, lz: 24.4, radius: 3.0 },
      { lx: 0.6, lz: 24.4, radius: 3.0 },
      { lx: -3.4, lz: 31.6, radius: 3.0 },
      { lx: 0.6, lz: 31.6, radius: 3.0 },
      { lx: 12.6, lz: 15.2, radius: 2.9 },
      { lx: 8.6, lz: 36.2, radius: 3.5 }
    ]
  },
  {
    id: 'promo_household',
    title: 'Đảo Khuyến Mãi & Hóa Mỹ Phẩm',
    subtitle: 'Bánh Mama Hy · Nước Giặt Xả · Nước Rửa Chén · Giá Siêu Rẻ',
    photoUrl: WINMART_PHOTOS.promoIsland,
    localAnchors: [
      { lx: 0.1, lz: 18.0, radius: 3.5 },
      { lx: 4.6, lz: 24.4, radius: 3.0 },
      { lx: 4.6, lz: 31.6, radius: 3.0 },
      { lx: 8.8, lz: 31.6, radius: 3.0 },
      { lx: 12.6, lz: 33.6, radius: 2.9 }
    ]
  }
];

export const WINMART_ZONES: WinMartZoneSpec[] = RAW_ZONES.map((z) => ({
  ...z,
  worldAnchors: z.localAnchors.map((a) => {
    const [wx, wz] = winmartLocalToWorld(a.lx, a.lz);
    return { wx, wz, radius: a.radius };
  })
}));

export function getWinMartZoneById(zoneId: WinMartZoneId | null): WinMartZoneSpec | null {
  if (!zoneId) return null;
  return WINMART_ZONES.find((z) => z.id === zoneId) ?? null;
}

export const WINMART_PRODUCTS: WinMartProduct[] = [
  // FRUITS
  {
    id: 'wm-apple-envy',
    zoneId: 'fruits',
    name: 'Táo Envy New Zealand',
    unit: '1 kg',
    price: 119000,
    shape: 'fruit',
    color: '#c9232c',
    accentColor: '#f4c542',
    photoUrl: '/assets/Tang1/shops/winmart/wm-apple-envy.jpg'
  },
  {
    id: 'wm-mango-catchu',
    zoneId: 'fruits',
    name: 'Xoài Cát Chu Cao Lãnh',
    unit: '1 kg',
    price: 46900,
    shape: 'fruit',
    color: '#e5b82e',
    accentColor: '#6da832',
    photoUrl: '/assets/Tang1/shops/winmart/wm-mango-catchu.jpg'
  },
  {
    id: 'wm-durian-ri6',
    zoneId: 'fruits',
    name: 'Sầu Riêng Ri6 Tươi',
    unit: '1 quả',
    price: 185000,
    shape: 'fruit',
    color: '#738232',
    accentColor: '#b5a24a',
    photoUrl: '/assets/Tang1/shops/winmart/wm-durian-ri6.jpg'
  },
  {
    id: 'wm-pear-net',
    zoneId: 'fruits',
    name: 'Lê Đường Bọc Lưới',
    unit: '1 kg',
    price: 64900,
    shape: 'fruit',
    color: '#d8cf8e',
    accentColor: '#ffffff',
    photoUrl: '/assets/Tang1/shops/winmart/wm-pear-net.jpg'
  },
  {
    id: 'wm-orange-cam',
    zoneId: 'fruits',
    name: 'Cam Vàng Úc Navel',
    unit: '1 kg',
    price: 74900,
    shape: 'fruit',
    color: '#f27f1b',
    accentColor: '#3f7d20',
    photoUrl: '/assets/Tang1/shops/winmart/wm-orange-cam.jpg'
  },
  {
    id: 'wm-roseapple',
    zoneId: 'fruits',
    name: 'Roi Đỏ An Phước',
    unit: '1 kg',
    price: 51900,
    shape: 'fruit',
    color: '#b82538',
    accentColor: '#f6d2d6',
    photoUrl: '/assets/Tang1/shops/winmart/wm-roseapple.jpg'
  },

  // VEGGIES
  {
    id: 'wm-lettuce-hydro',
    zoneId: 'veggies',
    name: 'Xà Lách Thủy Canh WinEco',
    unit: '300 g',
    price: 24900,
    shape: 'veggie',
    color: '#5ea832',
    accentColor: '#d9f2b4',
    photoUrl: '/assets/Tang1/shops/winmart/wm-lettuce-hydro.jpg'
  },
  {
    id: 'wm-cucumber-tray',
    zoneId: 'veggies',
    name: 'Dưa Leo Sạch Đóng Khay',
    unit: '500 g',
    price: 19500,
    shape: 'tray',
    color: '#2d7a36',
    accentColor: '#f8fafc',
    photoUrl: '/assets/Tang1/shops/winmart/wm-cucumber-tray.jpg'
  },
  {
    id: 'wm-purple-cabbage',
    zoneId: 'veggies',
    name: 'Bắp Cải Tím Đà Lạt',
    unit: '1 cái',
    price: 32700,
    shape: 'veggie',
    color: '#6b235e',
    accentColor: '#b36aa8',
    photoUrl: '/assets/Tang1/shops/winmart/wm-purple-cabbage.jpg'
  },
  {
    id: 'wm-eggplant',
    zoneId: 'veggies',
    name: 'Cà Tím Dài Tươi',
    unit: '500 g',
    price: 18900,
    shape: 'veggie',
    color: '#461a4f',
    accentColor: '#3f6e27',
    photoUrl: '/assets/Tang1/shops/winmart/wm-eggplant.jpg'
  },
  {
    id: 'wm-zucchini',
    zoneId: 'veggies',
    name: 'Bí Ngòi Xanh & Vàng',
    unit: '500 g',
    price: 29900,
    shape: 'veggie',
    color: '#eab308',
    accentColor: '#3a7d34',
    photoUrl: '/assets/Tang1/shops/winmart/wm-zucchini.jpg'
  },
  {
    id: 'wm-green-beans',
    zoneId: 'veggies',
    name: 'Đậu Cô Ve Tươi Sạch',
    unit: '400 g',
    price: 21500,
    shape: 'veggie',
    color: '#4f8f2d',
    accentColor: '#98c96b',
    photoUrl: '/assets/Tang1/shops/winmart/wm-green-beans.jpg'
  },

  // MEAT & SEAFOOD
  {
    id: 'wm-pork-belly',
    zoneId: 'meat_seafood',
    name: 'Ba Rọi Heo MEATDeli',
    unit: '400 g',
    price: 89000,
    shape: 'tray',
    color: '#d96b6b',
    accentColor: '#f8fafc',
    photoUrl: '/assets/Tang1/shops/winmart/wm-pork-belly.jpg'
  },
  {
    id: 'wm-chicken-cp',
    zoneId: 'meat_seafood',
    name: 'Ức Gà Phi Lê CP VietGAP',
    unit: '500 g',
    price: 58000,
    shape: 'tray',
    color: '#f0b89e',
    accentColor: '#facc15',
    photoUrl: '/assets/Tang1/shops/winmart/wm-chicken-cp.jpg'
  },
  {
    id: 'wm-beef-rib',
    zoneId: 'meat_seafood',
    name: 'Thịt Bò Úc Cắt Lát',
    unit: '300 g',
    price: 135000,
    shape: 'tray',
    color: '#9e2a2b',
    accentColor: '#f8fafc',
    photoUrl: '/assets/Tang1/shops/winmart/wm-beef-rib.jpg'
  },
  {
    id: 'wm-salmon-fillet',
    zoneId: 'meat_seafood',
    name: 'Cá Hồi Nauy Phi Lê',
    unit: '300 g',
    price: 169000,
    shape: 'tray',
    color: '#f4845f',
    accentColor: '#e0f2fe',
    photoUrl: '/assets/Tang1/shops/winmart/wm-salmon-fillet.jpg'
  },
  {
    id: 'wm-tiger-prawn',
    zoneId: 'meat_seafood',
    name: 'Tôm Sú Tươi Khay',
    unit: '400 g',
    price: 145000,
    shape: 'tray',
    color: '#d97757',
    accentColor: '#bae6fd',
    photoUrl: '/assets/Tang1/shops/winmart/wm-tiger-prawn.jpg'
  },

  // DELI & CHILLED
  {
    id: 'wm-sausage-ponnie',
    zoneId: 'deli_chilled',
    name: 'Xúc Xích Đức Ponnie',
    unit: 'Gói 250 g',
    price: 49000,
    shape: 'pouch',
    color: '#d92626',
    accentColor: '#fde047',
    photoUrl: '/assets/Tang1/shops/winmart/wm-sausage-ponnie.jpg'
  },
  {
    id: 'wm-pork-roll',
    zoneId: 'deli_chilled',
    name: 'Chả Lụa Đặc Biệt',
    unit: '500 g',
    price: 78000,
    shape: 'pouch',
    color: '#e59866',
    accentColor: '#dc2626',
    photoUrl: '/assets/Tang1/shops/winmart/wm-pork-roll.jpg'
  },
  {
    id: 'wm-milk-fresh',
    zoneId: 'deli_chilled',
    name: 'Sữa Tươi Thanh Trùng 1L',
    unit: 'Hộp 1 L',
    price: 38500,
    shape: 'box',
    color: '#2563eb',
    accentColor: '#ffffff',
    photoUrl: '/assets/Tang1/shops/winmart/wm-milk-fresh.jpg'
  },
  {
    id: 'wm-yogurt-pack',
    zoneId: 'deli_chilled',
    name: 'Sữa Chua Ăn Ít Đường',
    unit: 'Lốc 4 hộp',
    price: 29500,
    shape: 'box',
    color: '#38bdf8',
    accentColor: '#fef08a',
    photoUrl: '/assets/Tang1/shops/winmart/wm-yogurt-pack.jpg'
  },

  // BEVERAGES
  {
    id: 'wm-water-bottle',
    zoneId: 'beverages',
    name: 'Nước Khoáng Thiên Nhiên',
    unit: 'Chai 500 ml',
    price: 5500,
    shape: 'bottle',
    color: '#38bdf8',
    accentColor: '#ffffff',
    photoUrl: '/assets/Tang1/shops/winmart/wm-water-bottle.jpg'
  },
  {
    id: 'wm-coca-pack',
    zoneId: 'beverages',
    name: 'Coca-Cola Lon 330ml',
    unit: 'Lốc 6 lon',
    price: 56000,
    shape: 'box',
    color: '#dc2626',
    accentColor: '#ffffff',
    photoUrl: '/assets/Tang1/shops/winmart/wm-coca-pack.jpg'
  },
  {
    id: 'wm-tiger-pack',
    zoneId: 'beverages',
    name: 'Bia Tiger Crystal',
    unit: 'Lốc 6 lon',
    price: 112000,
    shape: 'box',
    color: '#1d4ed8',
    accentColor: '#e2e8f0',
    photoUrl: '/assets/Tang1/shops/winmart/wm-tiger-pack.jpg'
  },
  {
    id: 'wm-orange-juice',
    zoneId: 'beverages',
    name: 'Nước Cam Ép Twister 1L',
    unit: 'Chai 1 L',
    price: 24500,
    shape: 'bottle',
    color: '#f97316',
    accentColor: '#16a34a',
    photoUrl: '/assets/Tang1/shops/winmart/wm-orange-juice.jpg'
  },

  // DRY GROCERIES
  {
    id: 'wm-cooking-oil',
    zoneId: 'dry_groceries',
    name: 'Dầu Đậu Nành WinMart Good',
    unit: 'Chai 1 L',
    price: 54000,
    shape: 'bottle',
    color: '#eab308',
    accentColor: '#dc2626',
    photoUrl: '/assets/Tang1/shops/winmart/wm-cooking-oil.jpg'
  },
  {
    id: 'wm-fish-sauce',
    zoneId: 'dry_groceries',
    name: 'Nước Mắm Cốt Cá Cơm',
    unit: 'Chai 500 ml',
    price: 36000,
    shape: 'bottle',
    color: '#4a1d14',
    accentColor: '#f59e0b',
    photoUrl: '/assets/Tang1/shops/winmart/wm-fish-sauce.jpg'
  },
  {
    id: 'wm-coffee-instant',
    zoneId: 'dry_groceries',
    name: 'Cà Phê Sữa Hòa Tan',
    unit: 'Túi 360 g',
    price: 32500,
    shape: 'pouch',
    color: '#b91c1c',
    accentColor: '#fde68a',
    photoUrl: '/assets/Tang1/shops/winmart/wm-coffee-instant.jpg'
  },
  {
    id: 'wm-cereal-pack',
    zoneId: 'dry_groceries',
    name: 'Ngũ Cốc Dinh Dưỡng',
    unit: 'Túi 500 g',
    price: 41000,
    shape: 'pouch',
    color: '#dc2626',
    accentColor: '#93c5fd',
    photoUrl: '/assets/Tang1/shops/winmart/wm-cereal-pack.jpg'
  },
  {
    id: 'wm-noodle-pack',
    zoneId: 'dry_groceries',
    name: 'Mì Ăn Liền Khuyến Mãi',
    unit: 'Lốc 6 gói',
    price: 28000,
    shape: 'pouch',
    color: '#e11d48',
    accentColor: '#facc15',
    photoUrl: '/assets/Tang1/shops/winmart/wm-noodle-pack.jpg'
  },
  {
    id: 'wm-rice-st25',
    zoneId: 'dry_groceries',
    name: 'Gạo Thơm ST25 Ngọc Nương',
    unit: 'Túi 5 kg',
    price: 165000,
    shape: 'pouch',
    color: '#166534',
    accentColor: '#fef08a',
    photoUrl: '/assets/Tang1/shops/winmart/wm-rice-st25.jpg'
  },

  // PROMO & HOUSEHOLD
  {
    id: 'wm-mama-hy',
    zoneId: 'promo_household',
    name: 'Hộp Bánh Mama Hy Lễ Hội',
    unit: 'Hộp 4 bánh',
    price: 245000,
    shape: 'box',
    color: '#dc2626',
    accentColor: '#facc15',
    photoUrl: '/assets/Tang1/shops/winmart/wm-mama-hy.jpg'
  },
  {
    id: 'wm-detergent-pouch',
    zoneId: 'promo_household',
    name: 'Nước Giặt Xả Túi Lớn 3.2kg',
    unit: 'Túi 3.2 kg',
    price: 149000,
    shape: 'pouch',
    color: '#ec4899',
    accentColor: '#fef08a',
    photoUrl: '/assets/Tang1/shops/winmart/wm-detergent-pouch.jpg'
  },
  {
    id: 'wm-softener-pouch',
    zoneId: 'promo_household',
    name: 'Nước Xả Vải Hương Hoa',
    unit: 'Túi 2.4 L',
    price: 109000,
    shape: 'pouch',
    color: '#7c3aed',
    accentColor: '#f9a8d4',
    photoUrl: '/assets/Tang1/shops/winmart/wm-softener-pouch.jpg'
  },
  {
    id: 'wm-dishwash-bottle',
    zoneId: 'promo_household',
    name: 'Nước Rửa Chén Chanh Tươi',
    unit: 'Chai 750 g',
    price: 39000,
    shape: 'bottle',
    color: '#eab308',
    accentColor: '#22c55e',
    photoUrl: '/assets/Tang1/shops/winmart/wm-dishwash-bottle.jpg'
  }
];

export function getWinMartProductsByZone(zoneId: WinMartZoneId): WinMartProduct[] {
  return WINMART_PRODUCTS.filter((p) => p.zoneId === zoneId);
}

export interface WinMartCheckoutLaneSpec {
  laneIndex: 0 | 1 | 2;
  displayNumber: number;
  laneLocalX: number;
  laneLocalZ: number;
  hasQueueNpc: boolean;
  /** Front customer spot right beside conveyor belt */
  frontSpotLocal: [number, number, number];
  frontSpotWorldX: number;
  frontSpotWorldZ: number;
  /** Exact world yaw for customer facing this counter */
  facingCounterWorldYaw: number;
  /** Queue spot behind the NPC customer (lane #23) */
  queueSpotLocal: [number, number, number];
  queueSpotWorldX: number;
  queueSpotWorldZ: number;
  /** Rear bagging spot to pick up the filled white plastic bag */
  pickupSpotLocal: [number, number, number];
  pickupSpotWorldX: number;
  pickupSpotWorldZ: number;
  cashierWorldX: number;
  cashierWorldZ: number;
}

function buildCheckoutLaneSpec(
  laneIndex: 0 | 1 | 2,
  displayNumber: number,
  laneLocalX: number,
  hasQueueNpc: boolean
): WinMartCheckoutLaneSpec {
  const laneLocalZ = 13.05;
  const [frontSpotWX, frontSpotWZ] = winmartLocalToWorld(laneLocalX + 1.06, 13.52);
  const [counterFaceWX, counterFaceWZ] = winmartLocalToWorld(laneLocalX + 0.24, 13.52);
  const [queueSpotWX, queueSpotWZ] = winmartLocalToWorld(laneLocalX + 1.06, 14.55);
  const [pickupSpotWX, pickupSpotWZ] = winmartLocalToWorld(laneLocalX + 1.06, 12.22);
  const [cashierWX, cashierWZ] = winmartLocalToWorld(laneLocalX - 0.22, 12.88);
  return {
    laneIndex,
    displayNumber,
    laneLocalX,
    laneLocalZ,
    hasQueueNpc,
    frontSpotLocal: [laneLocalX + 1.06, 0, 13.52],
    frontSpotWorldX: frontSpotWX,
    frontSpotWorldZ: frontSpotWZ,
    facingCounterWorldYaw: Math.atan2(counterFaceWX - frontSpotWX, counterFaceWZ - frontSpotWZ),
    queueSpotLocal: [laneLocalX + 1.06, 0, 14.55],
    queueSpotWorldX: queueSpotWX,
    queueSpotWorldZ: queueSpotWZ,
    pickupSpotLocal: [laneLocalX + 1.06, 0, 12.22],
    pickupSpotWorldX: pickupSpotWX,
    pickupSpotWorldZ: pickupSpotWZ,
    cashierWorldX: cashierWX,
    cashierWorldZ: cashierWZ
  };
}

/**
 * All 3 interactive WinMart checkout lanes (#24, #23, #22).
 * All 3 share the unified WinMart red counter design and support full interactive checkout!
 */
export const WINMART_CHECKOUT_LANES: readonly [
  WinMartCheckoutLaneSpec,
  WinMartCheckoutLaneSpec,
  WinMartCheckoutLaneSpec
] = [
  buildCheckoutLaneSpec(0, 24, -3.45, false),
  buildCheckoutLaneSpec(1, 23, 0.0, true),
  buildCheckoutLaneSpec(2, 22, 3.45, false)
];

const [guardWX, guardWZ] = winmartLocalToWorld(7.20, 11.45);

export const WINMART_CHECKOUT_MAIN = {
  ...WINMART_CHECKOUT_LANES[1],
  guardLocal: [7.20, 0, 11.45] as [number, number, number],
  guardWorldX: guardWX,
  guardWorldZ: guardWZ
};

/**
 * Convert world (wx, wz) back to WinMart interior local (lx, lz).
 * Derived directly from winmartLocalToWorld linear transform.
 */
const [wmOrigX, wmOrigZ] = winmartLocalToWorld(0, 0);
const [wmUnitXX, wmUnitXZ] = winmartLocalToWorld(1, 0);
const [wmUnitZX, wmUnitZZ] = winmartLocalToWorld(0, 1);
const wmAxisXX = wmUnitXX - wmOrigX;
const wmAxisXZ = wmUnitXZ - wmOrigZ;
const wmAxisZX = wmUnitZX - wmOrigX;
const wmAxisZZ = wmUnitZZ - wmOrigZ;

export function winmartWorldToLocal(wx: number, wz: number): [number, number] {
  const dx = wx - wmOrigX;
  const dz = wz - wmOrigZ;
  return [dx * wmAxisXX + dz * wmAxisXZ, dx * wmAxisZX + dz * wmAxisZZ];
}

/**
 * Exact stand & facing coordinates right in front of the WinMart Cart & Basket Bay
 * so selecting Cart or Basket walks the player smoothly to the rack and pulls one out.
 */
function buildBayPickupTarget(standLX: number, standLZ: number, rackLX: number, rackLZ: number) {
  const [standWX, standWZ] = winmartLocalToWorld(standLX, standLZ);
  const [rackWX, rackWZ] = winmartLocalToWorld(rackLX, rackLZ);
  return {
    standLocalX: standLX,
    standLocalZ: standLZ,
    standWorldX: standWX,
    standWorldZ: standWZ,
    facingYaw: Math.atan2(rackWX - standWX, rackWZ - standWZ)
  };
}

export const WINMART_CARRIER_PICKUP_TARGETS = {
  cart: buildBayPickupTarget(4.98, 12.18, 4.98, 11.12),
  basket: buildBayPickupTarget(6.05, 12.18, 6.05, 11.12)
} as const;

/**
 * Rolling basket bay & loose floor baskets near the open concourse entrance
 * where empty-handed players see the "Kéo giỏ" button.
 */
const BASKET_LOCAL_SPOTS: Array<[number, number]> = [
  [5.15, 11.12],
  [6.05, 11.18],
  [-4.55, 11.45],
  [-5.15, 15.85]
];

export const WINMART_BASKET_PICKUP_SPOTS = BASKET_LOCAL_SPOTS.map(([lx, lz]) => {
  const [wx, wz] = winmartLocalToWorld(lx, lz);
  return { lx, lz, wx, wz };
});

export interface LiveWinMartCheckoutRuntime {
  /** Which checkout lane (0 = #24, 1 = #23, 2 = #22) is currently selected/active */
  activeLaneIndex: 0 | 1 | 2;
  /** Whether the queue NPC customer is still standing at lane #23's front checkout spot */
  queueNpcBlocking: boolean;
  /** Whether the queue NPC was knocked down by the player */
  queueNpcKnockedOut: boolean;
  /** World coords of the queue NPC for combat targeting */
  queueNpcX: number;
  queueNpcZ: number;

  /** Current item index being unloaded -> scanned -> bagged (0-based) */
  activeItemIndex: number;
  /** Continuous phase progress 0..1 within the current item cycle or card-pay cycle */
  stepProgress: number;
  /** Sub-stage within item checkout: 'bend_pick' | 'place_front' | 'cashier_scan' | 'cashier_bag' */
  subStage: 'idle' | 'bend_pick' | 'place_front' | 'cashier_scan' | 'cashier_bag' | 'card_hand' | 'card_swipe' | 'card_return';
  /** Timestamp of latest barcode laser scan flash */
  lastScanFlashMs: number;
  /** Number of items currently resting in the white plastic bag on the rear counter */
  baggedCount: number;
  /** Whether the printed paper receipt is visibly sticking out of the POS printer */
  receiptPrinted: boolean;
  /** Currently active product visual spec during animation */
  activeProduct: WinMartProduct | null;
}

export const liveWinMartCheckout: LiveWinMartCheckoutRuntime = {
  activeLaneIndex: 1,
  queueNpcBlocking: true,
  queueNpcKnockedOut: false,
  queueNpcX: WINMART_CHECKOUT_LANES[1].frontSpotWorldX,
  queueNpcZ: WINMART_CHECKOUT_LANES[1].frontSpotWorldZ,
  activeItemIndex: 0,
  stepProgress: 0,
  subStage: 'idle',
  lastScanFlashMs: -10_000,
  baggedCount: 0,
  receiptPrinted: false,
  activeProduct: null
};

export function getActiveWinMartCheckoutLane(): WinMartCheckoutLaneSpec {
  return WINMART_CHECKOUT_LANES[liveWinMartCheckout.activeLaneIndex] ?? WINMART_CHECKOUT_LANES[1];
}
