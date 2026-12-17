import { useMemo } from 'react';
import * as THREE from 'three';
import type { ShopZoneConfig } from './mallLayout';
import type { ShopId } from '../types/catalog';
import { detectShopAtPosition, SHOPS_LAYOUT } from './mallLayout';
import { StreamedLodAsset } from './StreamedLodAsset';
import type { LodModelAssetId } from './lodModelVramManager';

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

type ProxyPropPlacement = {
  assetId: LodModelAssetId;
  dx: number;
  dz: number;
  rotY: number;
  scale?: number;
};

function getShopPrebakedProxyLayout(shopId: ShopId, dir: number): ProxyPropPlacement[] {
  const faceCorridor = dir < 0 ? Math.PI / 2 : -Math.PI / 2;
  if (shopId === 'clothing') {
    return [
      { assetId: 'uniqlo/uniqlo_rack', dx: dir * 2.4, dz: -2.4, rotY: faceCorridor, scale: 1.15 },
      { assetId: 'uniqlo/uniqlo_rack', dx: dir * 2.4, dz: 2.4, rotY: faceCorridor, scale: 1.15 },
      { assetId: 'uniqlo/uniqlo_display_table', dx: -dir * 0.5, dz: -0.9, rotY: faceCorridor, scale: 1.1 },
      { assetId: 'uniqlo/uniqlo_display_table', dx: -dir * 0.5, dz: 1.8, rotY: faceCorridor, scale: 1.1 },
      { assetId: 'shared/npc_sales', dx: -dir * 1.8, dz: 0.3, rotY: faceCorridor }
    ];
  }
  if (shopId === 'canifa') {
    return [
      { assetId: 'canifa/canifa_wall_shelf', dx: dir * 2.6, dz: -2.2, rotY: faceCorridor, scale: 1.15 },
      { assetId: 'canifa/canifa_wall_shelf', dx: dir * 2.6, dz: 2.2, rotY: faceCorridor, scale: 1.15 },
      { assetId: 'canifa/canifa_island_table', dx: -dir * 0.4, dz: 0, rotY: faceCorridor, scale: 1.15 },
      { assetId: 'shared/npc_sales', dx: -dir * 1.8, dz: -1.4, rotY: faceCorridor }
    ];
  }
  if (shopId === 'accessories') {
    return [
      { assetId: 'highlands/cafe_bar_counter', dx: dir * 2.3, dz: 0, rotY: faceCorridor, scale: 1.15 },
      { assetId: 'highlands/cafe_espresso_machine', dx: dir * 2.3, dz: -0.6, rotY: faceCorridor },
      { assetId: 'highlands/cafe_round_table', dx: -dir * 0.8, dz: -2.1, rotY: 0 },
      { assetId: 'highlands/cafe_round_table', dx: -dir * 0.8, dz: 2.1, rotY: 0 },
      { assetId: 'shared/chair', dx: -dir * 1.45, dz: -2.1, rotY: -faceCorridor },
      { assetId: 'shared/npc_sales', dx: dir * 1.1, dz: 0.4, rotY: faceCorridor }
    ];
  }
  if (shopId === 'shoes') {
    return [
      { assetId: 'vascara/vascara_wall_display', dx: dir * 2.5, dz: -2.1, rotY: faceCorridor, scale: 1.1 },
      { assetId: 'vascara/vascara_wall_display', dx: dir * 2.5, dz: 2.1, rotY: faceCorridor, scale: 1.1 },
      { assetId: 'vascara/vascara_pedestal', dx: -dir * 0.6, dz: -1.4, rotY: 0, scale: 1.15 },
      { assetId: 'vascara/vascara_pedestal', dx: -dir * 0.6, dz: 1.4, rotY: 0, scale: 1.15 },
      { assetId: 'shared/npc_pg', dx: -dir * 1.9, dz: 0, rotY: faceCorridor }
    ];
  }
  if (shopId === 'beauty') {
    return [
      { assetId: 'salon/salon_mirror_vanity', dx: dir * 2.5, dz: -2.0, rotY: faceCorridor },
      { assetId: 'salon/salon_styling_chair', dx: dir * 1.2, dz: -2.0, rotY: -faceCorridor },
      { assetId: 'salon/salon_mirror_vanity', dx: dir * 2.5, dz: 2.0, rotY: faceCorridor },
      { assetId: 'salon/salon_styling_chair', dx: dir * 1.2, dz: 2.0, rotY: -faceCorridor },
      { assetId: 'salon/salon_shampoo_bed', dx: -dir * 0.9, dz: 2.2, rotY: faceCorridor },
      { assetId: 'shared/npc_sales', dx: -dir * 1.6, dz: -1.4, rotY: faceCorridor }
    ];
  }
  // Kim Dung Jewelry & Watch boutique ('sports' slot id)
  return [
    { assetId: 'kimdung/jewelry_glass_vitrine', dx: -dir * 0.5, dz: -2.0, rotY: faceCorridor, scale: 1.1 },
    { assetId: 'kimdung/watch_showcase_cabinet', dx: -dir * 0.5, dz: 2.0, rotY: faceCorridor, scale: 1.1 },
    { assetId: 'shared/cabinet', dx: dir * 2.5, dz: 0, rotY: faceCorridor, scale: 1.15 },
    { assetId: 'shared/npc_sales', dx: dir * 1.0, dz: 0.4, rotY: faceCorridor }
  ];
}

/**
 * Distance-driven pre-baked 3D .glb proxy shell for an inactive boutique shop (> 20m away):
 * - Very Far (> 28m): renders ultra-light LOD 0 rough geometric blockout .glb models
 * - Approaching (20m..28m): automatically streams beveled, colored LOD 1 .glb models from local IndexedDB
 * - <= 20m: hands off seamlessly to ShopZoneStreamGroup's full 100% interactive interior!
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
      return {
        floor: '#485060',
        wall: '#50535d',
        accentBar: '#b53a3e',
        veil: '#9a9795'
      };
    }
    if (shop.id === 'canifa') {
      return {
        floor: '#dad6cf',
        wall: '#e6e3de',
        accentBar: '#d61c26',
        veil: '#d6d2cc'
      };
    }
    if (shop.id === 'accessories') {
      return {
        floor: '#9e7d5e',
        wall: '#c6b4a0',
        accentBar: '#9e383d',
        veil: '#b8aa9c'
      };
    }
    if (shop.id === 'shoes') {
      return {
        floor: '#cac3b8',
        wall: '#d4ccc2',
        accentBar: '#b64348',
        veil: '#bfb7ae'
      };
    }
    if (shop.id === 'beauty') {
      return {
        floor: '#e6dadf',
        wall: '#f2e6ea',
        accentBar: '#c85a7c',
        veil: '#dccfd4'
      };
    }
    return {
      floor: base.floor,
      wall: base.wall,
      accentBar: '#b9954c',
      veil: base.veil
    };
  }, [shop.id, resolvedAccent]);

  const proxyProps = useMemo(
    () => getShopPrebakedProxyLayout(shop.id, dir),
    [shop.id, dir]
  );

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

      {/* Real pre-baked 3D .glb proxy models (LOD 0 far -> LOD 1 approaching) streamed from local IndexedDB */}
      {proxyProps.map((prop, idx) => (
        <StreamedLodAsset
          key={`${shop.id}-proxy-${idx}`}
          assetId={prop.assetId}
          position={[centerX + prop.dx, 0.02, centerZ + prop.dz]}
          rotation={[0, prop.rotY, 0]}
          scale={prop.scale ?? 1}
          floor={1}
          nearDist={18.0}
          midDist={30.0}
          evictDist={68.0}
          castShadowAtLod2={false}
        />
      ))}

      {/* Subtle neutral-warm soft-focus haze veil across shop doorway */}
      <mesh position={[portalX, 2.15, centerZ]} rotation={[0, isWest ? Math.PI / 2 : -Math.PI / 2, 0]}>
        <planeGeometry args={[depth - 0.5, 4.25]} />
        <meshBasicMaterial
          color={palette.veil}
          transparent
          opacity={0.14}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/**
 * Distance-driven pre-baked 3D .glb proxy shell for WinMart Supermarket (> 20m away).
 * Streams real WinMart checkout counters, gondola shelves, chiller cabinets, produce islands & shoppers
 * from local IndexedDB cache across LOD 0 (far) -> LOD 1 (approaching) before full WinMart mounts!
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

      {/* Pre-baked WinMart Checkout Counters (LOD 0 far -> LOD 1 approaching) */}
      {([-3.45, 0, 3.45] as const).map((cx) => (
        <StreamedLodAsset
          key={`wm-ck-${cx}`}
          assetId="winmart/winmart_checkout_counter"
          position={[cx, 0.02, 13.0]}
          rotation={[0, Math.PI / 2, 0]}
          nearDist={18.0}
          midDist={30.0}
          evictDist={72.0}
          castShadowAtLod2={false}
        />
      ))}

      {/* Pre-baked WinMart Produce Islands & Gondola Aisles */}
      <StreamedLodAsset
        assetId="winmart/winmart_produce_island"
        position={[-8.2, 0.02, 22.0]}
        scale={1.25}
        nearDist={18.0}
        midDist={30.0}
        evictDist={72.0}
        castShadowAtLod2={false}
      />
      <StreamedLodAsset
        assetId="winmart/winmart_produce_island"
        position={[-8.2, 0.02, 27.2]}
        scale={1.25}
        nearDist={18.0}
        midDist={30.0}
        evictDist={72.0}
        castShadowAtLod2={false}
      />
      {([-3.4, 0.6, 4.6] as const).map((gx) => (
        <group key={`wm-aisle-${gx}`}>
          <StreamedLodAsset
            assetId="winmart/winmart_gondola_shelf"
            position={[gx, 0.02, 21.8]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[1.45, 1.05, 1.15]}
            nearDist={18.0}
            midDist={30.0}
            evictDist={72.0}
            castShadowAtLod2={false}
          />
          <StreamedLodAsset
            assetId="winmart/winmart_gondola_shelf"
            position={[gx, 0.02, 27.0]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[1.45, 1.05, 1.15]}
            nearDist={18.0}
            midDist={30.0}
            evictDist={72.0}
            castShadowAtLod2={false}
          />
        </group>
      ))}
      <StreamedLodAsset
        assetId="winmart/winmart_chiller_cabinet"
        position={[9.2, 0.02, 24.4]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={[1.65, 1.05, 1.1]}
        nearDist={18.0}
        midDist={30.0}
        evictDist={72.0}
        castShadowAtLod2={false}
      />
      <StreamedLodAsset
        assetId="shared/npc_customer"
        position={[-1.5, 0.02, 16.4]}
        rotation={[0, 0.4, 0]}
        nearDist={18.0}
        midDist={30.0}
        evictDist={72.0}
        castShadowAtLod2={false}
      />

      {/* Gentle soft-focus mist across WinMart archway */}
      <mesh position={[0, 2.0, 10.35]}>
        <planeGeometry args={[9.5, 4.1]} />
        <meshBasicMaterial
          color="#cbc3b9"
          transparent
          opacity={0.14}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
