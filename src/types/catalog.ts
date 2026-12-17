export type ShopId = 'clothing' | 'canifa' | 'sports' | 'accessories' | 'shoes' | 'beauty';

export type OutfitSlot =
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'hat'
  | 'glasses'
  | 'bag'
  | 'accessory'
  | 'hair'
  | 'skincare'
  | 'nails';

export type HatStyle3D =
  | 'wide_brim'
  | 'beret'
  | 'bucket'
  | 'fedora'
  | 'baseball_cap'
  | 'straw_bow_cloche'
  | 'newsboy'
  | 'uv_visor';

export type ShoeStyle3D =
  | 'pointed_heel'
  | 'slingback'
  | 'mary_jane'
  | 'mule'
  | 'sandal'
  | 'stiletto_boot'
  | 'block_boot'
  | 'sock_boot'
  | 'chelsea_lug_boot';

export type BagStyle3D =
  | 'quilted_flap'
  | 'birkin_tote'
  | 'satchel'
  | 'straw_bow_tote'
  | 'bucket_bag'
  | 'clutch';

export type GarmentStyle3D =
  | 'crew_tee'
  | 'fitted_polo'
  | 'oversize_polo'
  | 'pleated_mini_skirt'
  | 'wrap_midi_skirt'
  | 'wide_pants';

export type HairStyle3D =
  | 'long_wave'
  | 'layered_straight'
  | 'chic_bob'
  | 'french_curls'
  | 'high_ponytail'
  | 'korean_bun';

export type NailStyle3D = 'solid' | 'french' | 'ombre' | 'glitter' | 'cat_eye';

export interface FullSetOutfitSpec {
  top?: {
    colorHex: string;
    collarColorHex?: string;
    garmentStyle?: GarmentStyle3D;
    garmentTexture?: string;
  };
  bottom?: {
    colorHex: string;
    garmentStyle?: GarmentStyle3D;
    garmentTexture?: string;
  };
}

export interface CatalogItem {
  id: string;
  shopId: ShopId;
  groupId?: string;
  groupLabel?: string;
  isFullSet?: boolean;
  setItems?: FullSetOutfitSpec;
  name: string;
  price: number;
  slot: OutfitSlot;
  colorHex: string;
  accentColorHex?: string;
  collarColorHex?: string;
  garmentStyle?: GarmentStyle3D;
  garmentTexture?: string;
  hatStyle3D?: HatStyle3D;
  hatRibbonColor?: string;
  shoeStyle3D?: ShoeStyle3D;
  bagStyle3D?: BagStyle3D;
  hairStyle3D?: HairStyle3D;
  nailStyle?: NailStyle3D;
  skincareKind?: 'serum' | 'cream' | 'sheet_mask' | 'clay_mask' | 'sunscreen';
  cafeCategory?:
    | 'coffee'
    | 'phindi'
    | 'tea'
    | 'freeze'
    | 'smoothie'
    | 'juice'
    | 'milk_tea'
    | 'sunflower'
    | 'pastry'
    | 'banhmi';
  drinkLayerColor?: string;
  drinkHasCream?: boolean;
  detailImage?: string;
  sizes: string[];
  defaultSize: string;
  materialInfo?: string;
  fitNote?: string;
  chosenSize?: string;
  modelPath: string;
  thumbnail: string;
}

export interface CatalogShop {
  id: ShopId;
  name: string;
  subtitle: string;
  accentColor: string;
  logoUrl?: string;
  badgeLogoUrl?: string;
}

export interface CatalogData {
  currency: string;
  shops: CatalogShop[];
  items: CatalogItem[];
}
