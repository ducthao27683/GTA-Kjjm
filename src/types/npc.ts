import type { ShopId } from './catalog';

export type NpcRole = 'staff' | 'customer';

export interface OutfitSuggestion {
  title: string;
  description: string;
  itemIds: string[];
}

export interface NpcMetadata {
  id: string;
  name: string;
  role: NpcRole;
  shopId: ShopId;
  seed: number;
  height?: number;
  hairStyle?: string;
  position: [number, number, number];
  rotationY: number;
  filePath: string;
  greeting?: string;
  outfitSuggestion?: OutfitSuggestion;
}

export interface NpcDataFile {
  generatorSeed: number;
  npcs: NpcMetadata[];
}
