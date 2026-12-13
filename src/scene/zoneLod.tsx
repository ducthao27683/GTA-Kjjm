import { useMemo } from 'react';
import * as THREE from 'three';
import type { ShopZoneConfig } from './mallLayout';
import type { ShopId } from '../types/catalog';

import { ATRIUM_SHIFT_X, ATRIUM_SHIFT_Z, SHOPS_LAYOUT } from './mallLayout';

export type MallZoneId = 'atrium' | 'winmart' | ShopId;

const SHOP_EDGE_X = 5.05 + ATRIUM_SHIFT_X; // 20.25
const WINMART_EDGE_Z = 9.95 + ATRIUM_SHIFT_Z; // 20.15

const ALL_MALL_ZONES: MallZoneId[] = [
  'atrium',
  'winmart',
  'clothing',
  'accessories',
  'shoes',
  'sports'
];

/**
 * Determines which major mall zone the player/car is currently inside.
 */
export function detectActiveZone(x: number, z: number): MallZoneId {
  if (z > WINMART_EDGE_Z) return 'winmart';
  if (x <= -SHOP_EDGE_X) {
    return z < 0 ? 'clothing' : 'sports';
  }
  if (x >= SHOP_EDGE_X) {
    return z < 0 ? 'accessories' : 'shoes';
  }
  return 'atrium';
}

/**
 * Always returns all mall zones so every shop and WinMart loads immediately in full detail
 * without proximity lazy-loading ("Bỏ chế độ đi đến gần shop mới load shop đi, load luôn").
 */
export function detectVisibleZones(_x: number, _z: number, _isDriving: boolean): Set<MallZoneId> {
  void SHOPS_LAYOUT;
  return new Set<MallZoneId>(ALL_MALL_ZONES);
}

/**
 * Creates a soft blurred interior silhouette texture for distant inactive shops
 * so they look gently out-of-focus ("mờ mờ") with authentic shop color depth instead of whitewashed.
 */
function createSoftHazyShopTint(accentHex: string): {
  floor: string;
  fixtureA: string;
  fixtureB: string;
  wall: string;
  veil: string;
} {
  const accent = new THREE.Color(accentHex);
  const warmMuted = new THREE.Color('#cfc6bc');
  const fixtureA = warmMuted.clone().lerp(accent, 0.24).getStyle();
  const fixtureB = new THREE.Color('#9e958c').lerp(accent, 0.18).getStyle();
  return {
    floor: '#c4bbb0',
    fixtureA,
    fixtureB,
    wall: '#d2cac0',
    veil: '#c8bfb5'
  };
}

/**
 * Lightweight basic hazy silhouette for an inactive boutique shop when viewed from outside.
 * Preserves recognizable warm architectural depth & soft brand hues without turning whitewashed.
 */
export function DistantBasicShopShell({
  shop,
  accentOverride
}: {
  shop: ShopZoneConfig;
  labelOverride?: string;
  accentOverride?: string;
}) {
  const isWest = shop.side === 'west';
  const dir = isWest ? -1 : 1;
  const centerX = (shop.bounds.minX + shop.bounds.maxX) * 0.5;
  const centerZ = (shop.bounds.minZ + shop.bounds.maxZ) * 0.5;
  const width = shop.bounds.maxX - shop.bounds.minX;
  const depth = shop.bounds.maxZ - shop.bounds.minZ;
  const portalX = isWest ? shop.bounds.maxX - 0.14 : shop.bounds.minX + 0.14;
  const resolvedAccent = accentOverride ?? shop.accentColor;

  const palette = useMemo(() => {
    const base = createSoftHazyShopTint(resolvedAccent);
    if (shop.id === 'clothing') {
      // UNIQLO: muted charcoal/navy floor, warm wood racks, soft crimson brand wall
      return {
        floor: '#485060',
        fixtureA: '#b8946e',
        fixtureB: '#5c6270',
        wall: '#50535d',
        accentBar: '#b53a3e',
        veil: '#9a9795'
      };
    }
    if (shop.id === 'accessories') {
      // Highlands Coffee: warm wood floor, espresso bar & crimson-terracotta accent
      return {
        floor: '#9e7d5e',
        fixtureA: '#6c4936',
        fixtureB: '#8d3e3f',
        wall: '#c6b4a0',
        accentBar: '#9e383d',
        veil: '#b8aa9c'
      };
    }
    if (shop.id === 'shoes') {
      // Vascara: soft warm greige stone, rose-crimson display island & wall shelves
      return {
        floor: '#cac3b8',
        fixtureA: '#b58d7f',
        fixtureB: '#9e4b51',
        wall: '#d4ccc2',
        accentBar: '#b64348',
        veil: '#bfb7ae'
      };
    }
    // Luxury Jewelry & Watch boutique: warm cream marble + champagne gold & obsidian showcases
    return {
      floor: base.floor,
      fixtureA: '#4a484f',
      fixtureB: '#b99c62',
      wall: base.wall,
      accentBar: '#b9954c',
      veil: base.veil
    };
  }, [shop.id, resolvedAccent]);

  return (
    <group name={`distant-basic-shop-${shop.id}`}>
      {/* Softly dimmed shop floor */}
      <mesh position={[centerX, 0.015, centerZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width, depth]} />
        <meshBasicMaterial color={palette.floor} />
      </mesh>

      {/* Softly lit back wall & subtle brand color fascia band */}
      <mesh position={[centerX + dir * (width * 0.48), 2.32, centerZ]}>
        <boxGeometry args={[0.16, 4.64, depth - 0.1]} />
        <meshBasicMaterial color={palette.wall} />
      </mesh>
      <mesh position={[centerX + dir * (width * 0.44), 3.35, centerZ]}>
        <boxGeometry args={[0.08, 0.52, depth * 0.72]} />
        <meshBasicMaterial color={palette.accentBar} />
      </mesh>

      {/* Soft distant interior silhouette blocks (racks, tables, showcase islands) */}
      <mesh position={[centerX + dir * 2.2, 1.35, centerZ - 2.3]}>
        <boxGeometry args={[1.15, 2.55, 2.6]} />
        <meshBasicMaterial color={palette.fixtureA} />
      </mesh>
      <mesh position={[centerX + dir * 2.2, 1.35, centerZ + 2.3]}>
        <boxGeometry args={[1.15, 2.55, 2.6]} />
        <meshBasicMaterial color={palette.fixtureA} />
      </mesh>
      <mesh position={[centerX - dir * 0.65, 0.72, centerZ - 1.1]}>
        <boxGeometry args={[1.7, 1.32, 2.2]} />
        <meshBasicMaterial color={palette.fixtureB} />
      </mesh>
      <mesh position={[centerX - dir * 0.55, 0.62, centerZ + 2.0]}>
        <boxGeometry args={[1.45, 1.12, 1.8]} />
        <meshBasicMaterial color={palette.fixtureA} />
      </mesh>

      {/* Subtle neutral-warm soft-focus haze veil across shop doorway (mờ mờ, NOT solid white!) */}
      <mesh position={[portalX, 2.15, centerZ]} rotation={[0, isWest ? Math.PI / 2 : -Math.PI / 2, 0]}>
        <planeGeometry args={[depth - 0.5, 4.25]} />
        <meshBasicMaterial
          color={palette.veil}
          transparent
          opacity={0.18}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/**
 * Lightweight basic hazy silhouette for WinMart when the player is outside WinMart.
 * Shows softly blurred supermarket aisles, red-yellow signage, and warm depth (no whitewash!).
 */
export function DistantBasicWinMartShell() {
  return (
    <group name="distant-basic-winmart">
      {/* Supermarket tiled floor in muted neutral tone */}
      <mesh position={[0, 0.014, 24.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28.4, 28.4]} />
        <meshBasicMaterial color="#cfc9c1" />
      </mesh>
      {/* Supermarket ceiling */}
      <mesh position={[0, 4.9, 24.4]}>
        <boxGeometry args={[28.6, 0.25, 28.6]} />
        <meshBasicMaterial color="#c8c2ba" />
      </mesh>
      {/* Perimeter walls */}
      <mesh position={[0, 2.45, 38.6]}>
        <boxGeometry args={[28.6, 4.9, 0.35]} />
        <meshBasicMaterial color="#c2bbb3" />
      </mesh>
      <mesh position={[-14.35, 2.45, 24.4]}>
        <boxGeometry args={[0.35, 4.9, 28.6]} />
        <meshBasicMaterial color="#c7c0b8" />
      </mesh>
      <mesh position={[14.35, 2.45, 24.4]}>
        <boxGeometry args={[0.35, 4.9, 28.6]} />
        <meshBasicMaterial color="#c7c0b8" />
      </mesh>

      {/* Soft WinMart red entrance header + warm yellow trim */}
      <mesh position={[0, 4.18, 10.34]}>
        <boxGeometry args={[9.4, 0.72, 0.24]} />
        <meshBasicMaterial color="#b53342" />
      </mesh>
      <mesh position={[0, 3.76, 10.35]}>
        <boxGeometry args={[9.4, 0.12, 0.24]} />
        <meshBasicMaterial color="#d8b648" />
      </mesh>

      {/* Front checkout counters silhouette */}
      {([-3.45, 0, 3.45] as const).map((cx) => (
        <mesh key={`wm-ck-${cx}`} position={[cx, 0.56, 13.0]}>
          <boxGeometry args={[1.12, 1.04, 1.95]} />
          <meshBasicMaterial color="#9e5a60" />
        </mesh>
      ))}

      {/* Soft colored produce & supermarket gondola aisle silhouettes */}
      {([-8.5, -3.4, 0.6, 4.6, 8.8] as const).map((gx, gi) => (
        <group key={`wm-aisle-${gx}`}>
          <mesh position={[gx, 1.15, 24.4]}>
            <boxGeometry args={[1.15, 2.15, 9.4]} />
            <meshBasicMaterial color={gi === 0 ? '#6e8c68' : gi % 2 === 0 ? '#68707c' : '#a88c74'} />
          </mesh>
          <mesh position={[gx, 2.26, 24.4]}>
            <boxGeometry args={[1.22, 0.16, 9.4]} />
            <meshBasicMaterial color={gi % 2 === 0 ? '#b6434b' : '#caa852'} />
          </mesh>
        </group>
      ))}

      {/* Gentle soft-focus mist across WinMart archway (subtle haze, NEVER solid white!) */}
      <mesh position={[0, 2.0, 10.35]}>
        <planeGeometry args={[9.5, 4.1]} />
        <meshBasicMaterial
          color="#cbc3b9"
          transparent
          opacity={0.18}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
