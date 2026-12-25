import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  acquireLodModelPrototype,
  createSharedLodInstance,
  disposeSharedLodInstance,
  evaluatePropLodTier,
  flushLodVramParseBudget,
  releaseLodModelPrototype,
  type LodModelAssetId,
  type LodTierLevel
} from './lodModelVramManager';
import type { MallFloorTarget } from './MallLodEngine';
import { isNpcSuppressedAt } from './mallLayout';
import {
  getSharedAssetBlockoutGeometry,
  getSharedBlockoutProxyMaterial
} from './proceduralBlockoutProxies';
import { useGameStore } from '../store/useGameStore';
import { calibrateHeroGlbAsset } from './heroAssetAndArchPolish';

const _tmpWorldPos = new THREE.Vector3();

/**
 * Mount once inside `<AeonMallWorld />` to drive the per-frame near-to-far GLB GPU parse budget.
 */
export function LodVramBudgetPump() {
  useFrame(() => {
    flushLodVramParseBudget(3, 2.0);
  });
  return null;
}

export interface StreamedLodAssetProps {
  assetId: LodModelAssetId;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  floor?: MallFloorTarget;
  /** Optional explicit override (e.g. `forcedTier={0}` for far shell, `forcedTier={1}` for mid-range shell). */
  forcedTier?: LodTierLevel | null;
  tintHex?: string;
  nearDist?: number;
  midDist?: number;
  evictDist?: number;
  castShadowAtLod2?: boolean;
  name?: string;
}

/**
 * Distance-driven 3-tier pre-baked `.glb` 3D Asset component:
 * - Reads preloaded `.glb` binary from local IndexedDB/RAM cache (0ms network wait)
 * - Dynamically upgrades/downgrades GPU VRAM across:
 *   LOD 0 (Far > 20m: rough blockout) -> LOD 1 (Mid 10.5..20m: beveled & colored) -> LOD 2 (Near <= 10.5m: 100% detail + shadows)
 * - Keeps the previous tier visible during 1-2ms transitions so there is zero flicker, and actively releases GPU VRAM when far/behind!
 */
export function StreamedLodAsset({
  assetId,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  floor = 1,
  forcedTier = null,
  tintHex,
  nearDist = 18.0,
  midDist = 34.0,
  evictDist = 64.0,
  castShadowAtLod2 = false,
  name
}: StreamedLodAssetProps) {
  const anchorRef = useRef<THREE.Group>(null);
  const [activeTier, setActiveTier] = useState<LodTierLevel | null>(() =>
    forcedTier !== null ? forcedTier : 0
  );
  const tierRef = useRef<LodTierLevel | null>(activeTier);
  const lastDistRef = useRef<number>(25);
  const accumRef = useRef<number>(Math.random() * 0.14);

  const [renderedObj, setRenderedObj] = useState<THREE.Group | null>(null);
  const renderedObjRef = useRef<THREE.Group | null>(null);
  const isNpcAsset = assetId.startsWith('shared/npc_');
  const isInCar = useGameStore((s) => (isNpcAsset ? s.carBoardingState !== 'outside' : false));
  const isMirrorActive = useGameStore((s) =>
    isNpcAsset ? s.isMirrorMode || s.isSportMirrorMode : false
  );

  useEffect(() => {
    if (!isNpcAsset) return;
    const anchor = anchorRef.current;
    if (!anchor) return;
    if (isInCar) {
      anchor.visible = false;
      return;
    }
    anchor.updateWorldMatrix(true, false);
    anchor.getWorldPosition(_tmpWorldPos);
    anchor.visible = !isNpcSuppressedAt(_tmpWorldPos.x, _tmpWorldPos.z);
  }, [isNpcAsset, isInCar, isMirrorActive]);

  // Sync forcedTier changes immediately
  useEffect(() => {
    if (forcedTier !== null && forcedTier !== tierRef.current) {
      tierRef.current = forcedTier;
      setActiveTier(forcedTier);
    }
  }, [forcedTier]);

  // Evaluate world-space distance on mount so nearby props skip straight to their target LOD on Frame 1
  useEffect(() => {
    if (forcedTier !== null) return;
    const anchor = anchorRef.current;
    if (!anchor) return;
    anchor.updateWorldMatrix(true, false);
    anchor.getWorldPosition(_tmpWorldPos);

    if (isNpcAsset) {
      const suppressed = isNpcSuppressedAt(_tmpWorldPos.x, _tmpWorldPos.z);
      if (anchor.visible === suppressed) {
        anchor.visible = !suppressed;
      }
      if (suppressed) return;
    }
    const ev = evaluatePropLodTier(
      _tmpWorldPos.x,
      _tmpWorldPos.z,
      floor,
      tierRef.current,
      nearDist,
      midDist,
      evictDist
    );
    lastDistRef.current = ev.dist;
    if (ev.tier !== tierRef.current) {
      tierRef.current = ev.tier;
      setActiveTier(ev.tier);
    }
  }, [forcedTier, floor, nearDist, midDist, evictDist]);

  // Throttled zero-GC distance & direction evaluation (~25 Hz)
  useFrame((_, rawDelta) => {
    if (forcedTier !== null) return;
    accumRef.current += Math.min(rawDelta, 0.1);
    if (accumRef.current < 0.04) return;
    accumRef.current = 0;

    const anchor = anchorRef.current;
    if (!anchor) return;
    anchor.updateWorldMatrix(true, false);
    anchor.getWorldPosition(_tmpWorldPos);

    if (isNpcAsset) {
      const suppressed = isNpcSuppressedAt(_tmpWorldPos.x, _tmpWorldPos.z);
      if (anchor.visible === suppressed) {
        anchor.visible = !suppressed;
      }
      if (suppressed) return;
    }

    const ev = evaluatePropLodTier(
      _tmpWorldPos.x,
      _tmpWorldPos.z,
      floor,
      tierRef.current,
      nearDist,
      midDist,
      evictDist
    );
    lastDistRef.current = ev.dist;

    if (ev.tier !== tierRef.current) {
      tierRef.current = ev.tier;
      setActiveTier(ev.tier);
    }
  });

  // Acquire & release GPU VRAM for the current LOD tier cleanly
  useEffect(() => {
    if (activeTier === null) {
      if (renderedObjRef.current) {
        disposeSharedLodInstance(renderedObjRef.current);
        renderedObjRef.current = null;
        setRenderedObj(null);
      }
      return;
    }

    let cancelled = false;
    const tier = activeTier;

    const applyProto = (proto: THREE.Group) => {
      if (cancelled) return;
      const prev = renderedObjRef.current;
      const next = createSharedLodInstance(proto, tier, false, tintHex);
      calibrateHeroGlbAsset(next);
      renderedObjRef.current = next;
      setRenderedObj(next);
      if (prev) {
        disposeSharedLodInstance(prev);
      }
    };

    const immediate = acquireLodModelPrototype(assetId, tier, lastDistRef.current, applyProto);
    if (immediate) {
      applyProto(immediate);
    }

    return () => {
      cancelled = true;
      releaseLodModelPrototype(assetId, tier, applyProto);
    };
  }, [assetId, activeTier, castShadowAtLod2, tintHex]);

  // Final cleanup on unmount
  useEffect(() => {
    return () => {
      if (renderedObjRef.current) {
        disposeSharedLodInstance(renderedObjRef.current);
        renderedObjRef.current = null;
      }
    };
  }, []);

  const scaleArr: [number, number, number] =
    typeof scale === 'number' ? [scale, scale, scale] : scale;
  const blockoutGeo = activeTier !== null && !renderedObj ? getSharedAssetBlockoutGeometry(assetId) : null;

  return (
    <group
      ref={anchorRef}
      name={name ?? `lod-asset-${assetId}`}
      position={position}
      rotation={rotation}
      scale={scaleArr}
      visible={!(isNpcAsset && isInCar)}
    >
      {renderedObj ? (
        <primitive object={renderedObj} />
      ) : blockoutGeo ? (
        <mesh geometry={blockoutGeo} material={getSharedBlockoutProxyMaterial()} />
      ) : null}
    </group>
  );
}
