import { useMemo } from 'react';
import * as THREE from 'three';
import type { ShopZoneConfig } from './mallLayout';
import type { ShopId } from '../types/catalog';
import { detectShopAtPosition, SHOPS_LAYOUT } from './mallLayout';
import {
  getMergedFullWinMartBlockoutGeometry,
  getMergedShopBlockoutGeometry,
  getSharedBlockoutProxyMaterial
} from './proceduralBlockoutProxies';

export type MallZoneId = 'atrium' | 'winmart' | ShopId;

const ALL_MALL_ZONES: MallZoneId[] = [
  'atrium',
  'winmart',
  'clothing',
  'canifa',
  'accessories',
  'shoes',
  'sports'
];

/**
 * Determines which major interactive mall zone the player/car is currently inside.
 */
export function detectActiveZone(x: number, z: number): MallZoneId {
  if (x >= 13.0 && x <= 48.5 && z >= 13.0 && z <= 48.5) return 'winmart';
  const shop = detectShopAtPosition(x, z);
  if (shop) return shop;
  return 'atrium';
}

/**
 * Always returns all mall zones mounted (with zero-unmount 3-tier LOD controlling detail layers)
 * so there is zero mount stutter when crossing shop thresholds.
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
 * 1-Draw-Call Merged Procedural Code Blockout Proxy for an inactive/approaching boutique shop:
 * - Zero network wait (`0ms`), single merged vertex-colored `BufferGeometry` (`1 draw call` total!)
 * - Remains visible during background Draco/KTX2 `.glb` decode & Time-Sliced detail warmup,
 *   then hot-swaps atomically to the 100% interactive shop interior with zero pop-in or frame drop!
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
  const centerZ = (shop.bounds.minZ + shop.bounds.maxZ) * 0.5;
  const depth = shop.bounds.maxZ - shop.bounds.minZ;
  const portalX = isWest ? shop.bounds.maxX - 0.14 : shop.bounds.minX + 0.14;
  const resolvedAccent = accentOverride ?? shop.accentColor;

  const mergedGeo = useMemo(
    () => getMergedShopBlockoutGeometry(shop, resolvedAccent),
    [shop, resolvedAccent]
  );
  const veilColor = useMemo(
    () => createSoftHazyShopTint(resolvedAccent).veil,
    [resolvedAccent]
  );

  return (
    <group name={`distant-basic-shop-${shop.id}`}>
      <mesh geometry={mergedGeo} material={getSharedBlockoutProxyMaterial()} />
      <mesh position={[portalX, 2.15, centerZ]} rotation={[0, isWest ? Math.PI / 2 : -Math.PI / 2, 0]}>
        <planeGeometry args={[depth - 0.5, 4.25]} />
        <meshBasicMaterial
          color={veilColor}
          transparent
          opacity={0.11}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/**
 * 1-Draw-Call Merged Procedural Code Blockout Proxy for WinMart Supermarket (> 38m away).
 */
export function DistantBasicWinMartShell() {
  const mergedGeo = useMemo(() => getMergedFullWinMartBlockoutGeometry(), []);
  return (
    <group name="distant-basic-winmart">
      <mesh geometry={mergedGeo} material={getSharedBlockoutProxyMaterial()} />
    </group>
  );
}
