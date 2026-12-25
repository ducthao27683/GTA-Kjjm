/**
 * Global Random 20-Model NPC `.glb` Pool Manager (`/models/npcs/*.glb`).
 *
 * Principle:
 * - Every time a Shop or Mall Zone loads/mounts new data, we randomly select
 *   up to 20 distinct `.glb` NPC models from `public/models/npcs/` (58-model catalog).
 * - All procedural code-generated NPCs are eliminated; every NPC across the mall
 *   loads a Draco-compressed Blender `.glb` model from its zone's active 20-model pool,
 *   capping simultaneous NPC GPU/VRAM footprint while keeping crowds varied on every visit.
 */

export interface NpcGlbCatalogEntry {
  url: string;
  gender: 'female' | 'male';
}

export const NPC_SECURITY_GUARD_GLB_URL = '/models/npcs/npc_baove.glb';

export const ALL_NPC_GLB_CATALOG: readonly NpcGlbCatalogEntry[] = [
  { url: '/models/npcs/sport_sales_npc1.glb', gender: 'female' },
  { url: '/models/npcs/npc2.glb', gender: 'female' },
  { url: '/models/npcs/npc3.glb', gender: 'male' },
  { url: '/models/npcs/npc4.glb', gender: 'female' },
  { url: '/models/npcs/npc5.glb', gender: 'female' },
  { url: '/models/npcs/npc6.glb', gender: 'female' },
  { url: '/models/npcs/npc7.glb', gender: 'male' },
  { url: '/models/npcs/npc8.glb', gender: 'female' },
  { url: '/models/npcs/npc9.glb', gender: 'male' },
  { url: '/models/npcs/npc10.glb', gender: 'female' },
  { url: '/models/npcs/npc11.glb', gender: 'female' },
  { url: '/models/npcs/npc12.glb', gender: 'male' },
  { url: '/models/npcs/npc13.glb', gender: 'female' },
  { url: '/models/npcs/npc14.glb', gender: 'female' },
  { url: '/models/npcs/npc15.glb', gender: 'male' },
  { url: '/models/npcs/npc16.glb', gender: 'female' },
  { url: '/models/npcs/npc17.glb', gender: 'female' },
  { url: '/models/npcs/npc18.glb', gender: 'male' },
  { url: '/models/npcs/npc19.glb', gender: 'female' },
  { url: '/models/npcs/npc20.glb', gender: 'female' },
  // Batch NPC21..NPC58 converted from public/models/npcs/ThamKhao/*.vrm (Draco + WebP 512px)
  ...Array.from({ length: 38 }, (_, i): NpcGlbCatalogEntry => {
    const num = 21 + i;
    return {
      url: `/models/npcs/npc${num}.glb`,
      gender: num % 3 === 0 ? 'male' : 'female'
    };
  })
];

export const MAX_NPC_MODELS_PER_ZONE_LOAD = 20;

const activeZonePools = new Map<string, NpcGlbCatalogEntry[]>();

function shuffleCopy<T>(items: readonly T[]): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Randomly selects 10 distinct NPC `.glb` models (guaranteed balanced male + female entries)
 * from `public/models/npcs/` whenever a Shop or Zone loads new data.
 */
export function refreshZoneNpcPool(
  zoneKey: string,
  maxModels = MAX_NPC_MODELS_PER_ZONE_LOAD
): readonly NpcGlbCatalogEntry[] {
  const key = zoneKey || 'mall-global';
  const count = Math.max(2, Math.min(maxModels, ALL_NPC_GLB_CATALOG.length));
  const males = shuffleCopy(ALL_NPC_GLB_CATALOG.filter((e) => e.gender === 'male'));
  const females = shuffleCopy(ALL_NPC_GLB_CATALOG.filter((e) => e.gender === 'female'));

  // Guarantee at least 3 male models and 7 female models (when count === 10) for natural crowd mix & restroom rules
  const maleTarget = Math.min(males.length, Math.max(2, Math.round(count * 0.3)));
  const femaleTarget = Math.min(females.length, count - maleTarget);
  const picked = shuffleCopy([
    ...males.slice(0, maleTarget),
    ...females.slice(0, femaleTarget)
  ]);

  activeZonePools.set(key, picked);
  return picked;
}

/** Returns the active 10-model random NPC `.glb` pool for a zone (initializing lazily on first access). */
export function getZoneNpcPool(zoneKey: string): readonly NpcGlbCatalogEntry[] {
  const key = zoneKey || 'mall-global';
  const existing = activeZonePools.get(key);
  if (existing && existing.length > 0) return existing;
  return refreshZoneNpcPool(key);
}

/**
 * Picks an NPC `.glb` URL from the zone's active 10-model random pool.
 * Security guards automatically use `npc_baove.glb`; gendered slots filter within the 10-model pool.
 */
export function pickZoneNpcGlbUrl(
  zoneKey: string,
  seed: number,
  gender?: 'male' | 'female',
  isSecurityGuard = false
): string {
  if (isSecurityGuard) return NPC_SECURITY_GUARD_GLB_URL;
  const pool = getZoneNpcPool(zoneKey);
  const filtered = gender ? pool.filter((e) => e.gender === gender) : pool;
  const list = filtered.length > 0 ? filtered : pool;
  const idx = Math.abs(Math.floor(seed)) % list.length;
  return list[idx].url;
}
