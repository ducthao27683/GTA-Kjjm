export type ShopId = 'clothing' | 'sports' | 'accessories' | 'shoes';

export type OutfitSlot = 'top' | 'bottom' | 'shoes' | 'accessory';

export type GarmentStyle3D =
  | 'crew_tee'
  | 'fitted_polo'
  | 'oversize_polo'
  | 'pleated_mini_skirt'
  | 'wrap_midi_skirt'
  | 'wide_pants';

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
  collarColorHex?: string;
  garmentStyle?: GarmentStyle3D;
  garmentTexture?: string;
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
