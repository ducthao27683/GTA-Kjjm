import type { PhotoCropRect } from '../components/MenuVisuals';

export type BakeryCategoryId = 'gelato' | 'bread' | 'cake_drink';

export interface BakeryMenuItem {
  id: string;
  category: BakeryCategoryId;
  name: string;
  badge: string;
  description: string;
  price: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  photoSrc: string;
  photoCrop?: PhotoCropRect;
}

export const BAKERY_SHOP_ZONE = {
  centerX: -20.5,
  centerZ: -20.5,
  minX: -28.0,
  maxX: -13.0,
  minZ: -28.0,
  maxZ: -13.0,
  counterX: -20.5,
  counterZ: -25.1
} as const;

export const BAKERY_MENU_CATALOG: BakeryMenuItem[] = [
  // ── KEM TƯƠI Ý GELATO (La italiö) ──
  {
    id: 'gelato-1-scoop',
    category: 'gelato',
    name: 'Kem Ý Gelato 1 Viên',
    badge: '1 Viên',
    description: '',
    price: 20_000,
    primaryHex: '#f472b6',
    secondaryHex: '#fbcfe8',
    accentHex: '#be185d',
    photoSrc: '/assets/Tang1/shops/bakery/gelato-1-scoop.jpg'
  },
  {
    id: 'gelato-2-scoop-cone',
    category: 'gelato',
    name: 'Kem Ốc Quế 2 Viên Mix Vị',
    badge: '2 Viên',
    description: '',
    price: 45_000,
    primaryHex: '#c084fc',
    secondaryHex: '#fde047',
    accentHex: '#7e22ce',
    photoSrc: '/assets/Tang1/shops/bakery/gelato-2-scoop-cone.jpg'
  },
  {
    id: 'gelato-3-scoop-cup',
    category: 'gelato',
    name: 'Ly Kem Gelato 3 Viên Trái Cây',
    badge: '3 Viên',
    description: '',
    price: 65_000,
    primaryHex: '#60a5fa',
    secondaryHex: '#f9a8d4',
    accentHex: '#1d4ed8',
    photoSrc: '/assets/Tang1/shops/bakery/gelato-3-scoop-cup.jpg'
  },
  {
    id: 'gelato-mint-cookies',
    category: 'gelato',
    name: 'Kem Bạc Hà Choco Chip & Oreo',
    badge: 'Ốc quế',
    description: '',
    price: 38_000,
    primaryHex: '#6ee7b7',
    secondaryHex: '#334155',
    accentHex: '#047857',
    photoSrc: '/assets/Tang1/shops/bakery/gelato-mint-cookies.jpg'
  },
  {
    id: 'gelato-berry-parfait',
    category: 'gelato',
    name: 'Kem Ly Dâu Tây & Việt Quất Tươi',
    badge: 'Sundae',
    description: '',
    price: 48_000,
    primaryHex: '#fb7185',
    secondaryHex: '#fecdd3',
    accentHex: '#be123c',
    photoSrc: '/assets/Tang1/shops/bakery/gelato-berry-parfait.jpg'
  },
  {
    id: 'gelato-tropical-mango',
    category: 'gelato',
    name: 'Kem Xoài Dứa & Dừa Non Ý',
    badge: 'Nhiệt đới',
    description: '',
    price: 42_000,
    primaryHex: '#fbbf24',
    secondaryHex: '#fef08a',
    accentHex: '#b45309',
    photoSrc: '/assets/Tang1/shops/bakery/gelato-tropical-mango.jpg'
  },

  // ── BÁNH MỲ NƯỚNG LÒ (BreadTalk · Freshly Baked) ──
  {
    id: 'bread-floss-bun',
    category: 'bread',
    name: 'Bánh Mì Chà Bông Floss',
    badge: 'Hot',
    description: '',
    price: 28_000,
    primaryHex: '#f59e0b',
    secondaryHex: '#fde68a',
    accentHex: '#92400e',
    photoSrc: '/assets/Tang1/shops/bakery/bread-floss-bun.jpg'
  },
  {
    id: 'bread-garlic-cheese',
    category: 'bread',
    name: 'Bánh Mì Bơ Tỏi Phô Mai Kem',
    badge: 'Bơ tỏi',
    description: '',
    price: 32_000,
    primaryHex: '#eab308',
    secondaryHex: '#fef3c7',
    accentHex: '#854d0e',
    photoSrc: '/assets/Tang1/shops/bakery/bread-garlic-cheese.jpg'
  },
  {
    id: 'bread-sausage-cheese',
    category: 'bread',
    name: 'Bánh Mì Rose & Japchae Đút Lò',
    badge: 'Mới ra lò',
    description: '',
    price: 30_000,
    primaryHex: '#ea580c',
    secondaryHex: '#fed7aa',
    accentHex: '#9a3412',
    photoSrc: '/assets/Tang1/shops/bakery/bread-sausage-cheese.jpg'
  },
  {
    id: 'bread-egg-tart',
    category: 'bread',
    name: 'Bánh Trứng Nướng Tart (2 Chiếc)',
    badge: '25K',
    description: '',
    price: 25_000,
    primaryHex: '#f59e0b',
    secondaryHex: '#fef08a',
    accentHex: '#b45309',
    photoSrc: '/assets/Tang1/shops/bakery/bread-egg-tart.jpg'
  },
  {
    id: 'bread-french-baguette',
    category: 'bread',
    name: 'Bánh Mì Baguette Pháp Giòn',
    badge: 'Artisan',
    description: '',
    price: 22_000,
    primaryHex: '#d97706',
    secondaryHex: '#fde68a',
    accentHex: '#78350f',
    photoSrc: '/assets/Tang1/shops/bakery/bread-french-baguette.jpg'
  },
  {
    id: 'bread-coffee-roti',
    category: 'bread',
    name: 'Bánh Mì Cà Phê Roti Bơ Chảy',
    badge: 'Roti',
    description: '',
    price: 28_000,
    primaryHex: '#92400e',
    secondaryHex: '#d6b48c',
    accentHex: '#451a03',
    photoSrc: '/assets/Tang1/shops/bakery/bread-coffee-roti.jpg'
  },
  {
    id: 'bread-salt-croissant',
    category: 'bread',
    name: 'Bánh Sừng Bò Muối Bơ Hàn Quốc',
    badge: 'Croissant',
    description: '',
    price: 26_000,
    primaryHex: '#d97706',
    secondaryHex: '#fef3c7',
    accentHex: '#92400e',
    photoSrc: '/assets/Tang1/shops/bakery/bread-salt-croissant.jpg'
  },
  {
    id: 'bread-raisin-brioche',
    category: 'bread',
    name: 'Bánh Mì Hoa Cúc Nho Khô Brioche',
    badge: 'Brioche',
    description: '',
    price: 38_000,
    primaryHex: '#b45309',
    secondaryHex: '#fde68a',
    accentHex: '#78350f',
    photoSrc: '/assets/Tang1/shops/bakery/bread-raisin-brioche.jpg'
  },

  // ── BÁNH KEM & ĐỒ UỐNG MÁT (Cake & Chilled Fridge) ──
  {
    id: 'cake-strawberry-shortcake',
    category: 'cake_drink',
    name: 'Bánh Kem Tươi Dâu Hồng Mini',
    badge: 'Cake',
    description: '',
    price: 55_000,
    primaryHex: '#f9a8d4',
    secondaryHex: '#fff1f2',
    accentHex: '#db2777',
    photoSrc: '/assets/Tang1/shops/bakery/cake-strawberry-shortcake.jpg'
  },
  {
    id: 'cake-blueberry-mousse',
    category: 'cake_drink',
    name: 'Bánh Mousse Việt Quất Tím Pastel',
    badge: 'Mousse',
    description: '',
    price: 48_000,
    primaryHex: '#c084fc',
    secondaryHex: '#f3e8ff',
    accentHex: '#7e22ce',
    photoSrc: '/assets/Tang1/shops/bakery/cake-blueberry-mousse.jpg'
  },
  {
    id: 'cake-birthday-fruit',
    category: 'cake_drink',
    name: 'Bánh Sinh Nhật Kem Tươi Trái Cây',
    badge: '16cm',
    description: '',
    price: 265_000,
    primaryHex: '#fbcfe8',
    secondaryHex: '#fef9c3',
    accentHex: '#be185d',
    photoSrc: '/assets/Tang1/shops/bakery/cake-birthday-fruit.jpg'
  },
  {
    id: 'drink-peach-tea',
    category: 'cake_drink',
    name: 'Trà Đào Cam Sả Đóng Chai Lạnh',
    badge: 'Trà lạnh',
    description: '',
    price: 35_000,
    primaryHex: '#fb923c',
    secondaryHex: '#ffedd5',
    accentHex: '#c2410c',
    photoSrc: '/assets/Tang1/shops/bakery/drink-peach-tea.jpg'
  },
  {
    id: 'drink-strawberry-yogurt',
    category: 'cake_drink',
    name: 'Sữa Chua Dâu Tươi Ép Lạnh',
    badge: 'Bán chạy',
    description: '',
    price: 42_000,
    primaryHex: '#f43f5e',
    secondaryHex: '#ffe4e6',
    accentHex: '#9f1239',
    photoSrc: '/assets/Tang1/shops/bakery/drink-strawberry-yogurt.jpg'
  },
  {
    id: 'drink-fresh-milk-latte',
    category: 'cake_drink',
    name: 'Sữa Tươi Khoai Môn & Kem Cheese',
    badge: 'Tủ mát',
    description: '',
    price: 38_000,
    primaryHex: '#a855f7',
    secondaryHex: '#f3e8ff',
    accentHex: '#6b21a8',
    photoSrc: '/assets/Tang1/shops/bakery/drink-fresh-milk-latte.jpg'
  }
];
