import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshReflectorMaterial, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import {
  BLUEPRINT_TRANSFORMS,
  COLLISION_BOXES,
  getShopConfig,
  SHOP_SHIFT,
  SHOPS_LAYOUT,
  type ShopZoneConfig
} from './mallLayout';
import { DetailedDisplayProduct, ShopWallDecor } from './ShopDisplayModels';
import { UniqloStoreInterior } from './UniqloStoreInterior';
import { CanifaStoreInterior } from './CanifaStoreInterior';
import { BeautySalonInterior } from './BeautySalonInterior';
import {
  AeonMallChasingLedSign,
  AtriumArchitecture,
  createRetailEnvironment
} from './AtriumArchitecture';
import {
  LuxuryGlassMainEntranceAndExterior,
  WinMartSupermarketExpansion
} from './EntranceAndWinmart';
import { HighlandsDetailedInterior } from './HighlandsDetailedInterior';
import { VascaraBoutiqueInterior } from './VascaraAndJewelryStores';
import { KimDungJewelryBoutiqueInterior } from './KimDungJewelryBoutiqueInterior';
import { livePlayerTransform } from './characterRefinement';
import { CinematicOrbitCamera } from './CinematicOrbitCamera';
import { liveCarState } from './carState';
import { liveScooterState } from './vinfastState';
import { KnockableShopFixture } from './KnockableShopFixture';
import { createOuterMallWallArtTexture } from './mallTextures';
import { SportPavilionShop } from './SportPavilionShop';
import { polishMallArchitectureSubtree } from './heroAssetAndArchPolish';
import { ZoneLightingController } from './ZoneLightingController';
import {
  SPORT_GYM_BENCH_STATION,
  SPORT_MIRROR_STATION,
  SPORT_SPIN_BIKE_STATION,
  SPORT_TREADMILL_STATION
} from './sportGearState';
import {
  distanceToBounds2D,
  liveLodCameraState,
  MallLodDirector,
  ShopZoneStreamGroup,
  useFloorIsolationState,
  type MallFloorTarget,
  type ZoneBounds2D
} from './MallLodEngine';
import {
  createLocalCachedProceduralTexture,
  markSharedGpuAsset,
  StaticBakedModelGroup
} from './staticModelLocalCache';
import { DistantBasicShopShell } from './zoneLod';
import { LodVramBudgetPump, StreamedLodAsset } from './StreamedLodAsset';
import { notifySpatialLoading } from './spatialLoadingState';
import { HallSecurityGuards } from './HallSecurityGuards';
import { NormalizedGlbProp } from './NormalizedGlbProp';
import { Floor2SkyAndGuards } from './Floor2SkyAndGuards';
import { PanoramicGlassElevator } from './CentralAtriumFeatures';
import {
  MallCinematicShopLighting,
  liveShopLightingAtmosphere
} from './MallCinematicShopLighting';
import { Floor4LuxuryResidences } from './Floor4LuxuryResidences';
import { VillaApartmentStage3D } from './VillaApartmentStage3D';
import { ClawArcadeMultiViewRenderer } from './ClawArcadeMultiViewRenderer';
import { liveVillaState, VILLA_STAGE_ORIGIN } from './villaApartmentState';
import type { CatalogItem } from '../types/catalog';

/**
 * Floor-aware & 20m directional outer perimeter wall supergraphic panel:
 * - Upper floor panels (floor = 2) render basic matte ivory when the player is on Floor 1.
 * - Lower floor panels (floor = 1) stream crisp 2048x512 mural art only when <=24m in front
 *   on Floor 1, and drop back to lightweight matte color when far away or behind the player!
 */
function OuterWallSupergraphicPanel({
  position,
  rotation = [0, 0, 0],
  width,
  height,
  bounds,
  floor = 1,
  map,
  roughness = 0.54
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  width: number;
  height: number;
  bounds: ZoneBounds2D;
  floor?: MallFloorTarget;
  map: THREE.Texture;
  roughness?: number;
}) {
  const [detailed, setDetailed] = useState(false);
  const detRef = useRef(false);
  const accumRef = useRef(Math.random() * 0.24);

  useFrame((_, rawDelta) => {
    accumRef.current += Math.min(rawDelta, 0.1);
    if (accumRef.current < 0.05) return;
    accumRef.current = 0;

    const isOtherFloor = floor !== 'both' && floor !== liveLodCameraState.activeFloor;
    if (isOtherFloor) {
      if (detRef.current) {
        detRef.current = false;
        setDetailed(false);
      }
      return;
    }

    const { dist, nearX, nearZ } = distanceToBounds2D(
      liveLodCameraState.ax,
      liveLodCameraState.az,
      bounds
    );

    // If this corridor/outer wall borders the Shop/Zone the player is currently inside, keep it locked!
    const activeBounds = liveLodCameraState.activeInsideZoneBounds;
    if (activeBounds) {
      const touchesActiveZone =
        bounds.maxX >= activeBounds.minX - 6.0 &&
        bounds.minX <= activeBounds.maxX + 6.0 &&
        bounds.maxZ >= activeBounds.minZ - 6.0 &&
        bounds.minZ <= activeBounds.maxZ + 6.0;
      if (touchesActiveZone && dist <= 24.0) {
        if (!detRef.current) {
          detRef.current = true;
          setDetailed(true);
        }
        return;
      }
    }

    let isBehind = false;
    if (dist > 6.5) {
      const dx = nearX - liveLodCameraState.ax;
      const dz = nearZ - liveLodCameraState.az;
      const len = Math.hypot(dx, dz) || 1;
      const dot = (dx * liveLodCameraState.fwdX + dz * liveLodCameraState.fwdZ) / len;
      isBehind = dot < -0.32;
    }

    const threshold = detRef.current ? 39.0 : 34.0;
    const next = !isBehind && dist <= threshold;
    if (next !== detRef.current) {
      detRef.current = next;
      setDetailed(next);
    }
  });

  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[width, height]} />
      {detailed ? (
        <meshStandardMaterial map={map} roughness={roughness} metalness={0.04} />
      ) : (
        <meshBasicMaterial color="#efeaf2" />
      )}
    </mesh>
  );
}

/**
 * Lightweight frame-time monitor that shows the faint Loading indicator whenever the player
 * moves into a new area and GPU shader/texture upload causes a brief frame hitch (>135ms).
 */
function SpatialHitchMonitor() {
  const lastTimeRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : 0);
  const lastPosRef = useRef<{ x: number; z: number }>({
    x: livePlayerTransform.x,
    z: livePlayerTransform.z
  });

  useFrame(() => {
    const now = performance.now();
    const dtMs = now - lastTimeRef.current;
    lastTimeRef.current = now;

    const state = useGameStore.getState();
    const px =
      state.carBoardingState === 'seated'
        ? liveCarState.x
        : state.isRidingScooter
          ? liveScooterState.x
          : livePlayerTransform.x;
    const pz =
      state.carBoardingState === 'seated'
        ? liveCarState.z
        : state.isRidingScooter
          ? liveScooterState.z
          : livePlayerTransform.z;

    const movedDist = Math.hypot(px - lastPosRef.current.x, pz - lastPosRef.current.z);
    if (movedDist > 0.04) {
      lastPosRef.current.x = px;
      lastPosRef.current.z = pz;
      if (dtMs > 135 && dtMs < 2400) {
        notifySpatialLoading(650);
      }
    }
  });

  return null;
}

/**
 * 2 flashing anti-theft EAS security strobe beacon lights mounted directly underneath
 * each retail shop's horizontal fascia signboard ("2 đèn nhấp nháy cảnh báo hú ở dưới biển ngang Shop").
 */
function SingleAlarmBeaconPair({
  position,
  rotationY,
  isActive,
  spread = 2.8,
  name
}: {
  position: [number, number, number];
  rotationY: number;
  isActive: boolean;
  spread?: number;
  name: string;
}) {
  const domeLRef = useRef<THREE.MeshStandardMaterial>(null);
  const domeRRef = useRef<THREE.MeshStandardMaterial>(null);
  const haloLRef = useRef<THREE.MeshBasicMaterial>(null);
  const haloRRef = useRef<THREE.MeshBasicMaterial>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    if (!isActive) return;
    const t = state.clock.elapsedTime;
    const flashA = Math.sin(t * 17.5) > 0 ? 1 : 0.08;
    const flashB = Math.sin(t * 17.5 + Math.PI) > 0 ? 1 : 0.08;
    if (domeLRef.current) domeLRef.current.emissiveIntensity = 0.4 + flashA * 7.5;
    if (domeRRef.current) domeRRef.current.emissiveIntensity = 0.4 + flashB * 7.5;
    if (haloLRef.current) haloLRef.current.opacity = flashA * 0.65;
    if (haloRRef.current) haloRRef.current.opacity = flashB * 0.65;
    if (lightRef.current) lightRef.current.intensity = 2.5 + Math.max(flashA, flashB) * 6.0;
  });

  return (
    <group name={name} position={position} rotation={[0, rotationY, 0]}>
      {([-spread, spread] as const).map((xOff, idx) => (
        <group key={idx} position={[xOff, 0, 0.14]}>
          <mesh position={[0, 0.045, 0]}>
            <cylinderGeometry args={[0.10, 0.115, 0.06, 16]} />
            <meshStandardMaterial color="#1f242d" metalness={0.75} roughness={0.32} />
          </mesh>
          <mesh position={[0, -0.045, 0]}>
            <cylinderGeometry args={[0.088, 0.072, 0.13, 18]} />
            <meshStandardMaterial
              ref={idx === 0 ? domeLRef : domeRRef}
              color={isActive ? '#ff1e2d' : '#7f1d1d'}
              emissive={idx === 0 ? '#ff1a24' : '#ff6a00'}
              emissiveIntensity={isActive ? 5.5 : 0.12}
              roughness={0.18}
              metalness={0.1}
            />
          </mesh>
          {isActive && (
            <mesh position={[0, -0.05, 0.12]}>
              <sphereGeometry args={[0.24, 14, 12]} />
              <meshBasicMaterial
                ref={idx === 0 ? haloLRef : haloRRef}
                color={idx === 0 ? '#ff2a36' : '#ff8c1a'}
                transparent
                opacity={0.55}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          )}
        </group>
      ))}
      {isActive && (
        <pointLight
          ref={lightRef}
          position={[0, -0.22, 0.55]}
          color="#ff2a2a"
          intensity={6.5}
          distance={12}
          decay={2}
        />
      )}
    </group>
  );
}

function ShopAlarmBeacons({ shop }: { shop: ShopZoneConfig }) {
  const alarmShopId = useGameStore((s) => s.shopliftAlarmShopId);
  const isActive = alarmShopId === shop.id;

  const [sx, , sz] = shop.signPosition;
  const beaconY = shop.id === 'canifa' ? 3.06 : 3.68;
  const beaconZ = shop.id === 'canifa' ? 12.88 : sz;

  // Secondary open-edge EAS beacons so walking out any open side edge with unpaid goods flashes visibly
  const secondaryEdge: { pos: [number, number, number]; rotY: number; spread: number } | null =
    shop.id === 'shoes'
      ? { pos: [-13.15, 3.68, 41.0 + SHOP_SHIFT.southRowDz], rotY: Math.PI / 2, spread: 2.8 }
      : shop.id === 'canifa'
        ? { pos: [-13.15, 3.06, 20.5], rotY: Math.PI / 2, spread: 2.8 }
        : shop.id === 'clothing'
          ? { pos: [-39.0 + SHOP_SHIFT.westColDx, 3.68, 27.82], rotY: 0, spread: 2.8 }
          : shop.id === 'sports'
            ? { pos: [46.32 + SHOP_SHIFT.eastColDx, 3.68, -20.5], rotY: Math.PI / 2, spread: 2.6 }
            : null;

  return (
    <group name={`shop-alarm-beacons-${shop.id}`}>
      <SingleAlarmBeaconPair
        name={`shop-alarm-main-${shop.id}`}
        position={[sx, beaconY, beaconZ]}
        rotationY={shop.signRotationY}
        isActive={isActive}
      />
      {secondaryEdge && (
        <SingleAlarmBeaconPair
          name={`shop-alarm-side-${shop.id}`}
          position={secondaryEdge.pos}
          rotationY={secondaryEdge.rotY}
          spread={secondaryEdge.spread}
          isActive={isActive}
        />
      )}
    </group>
  );
}

function WinMartAlarmBeacons() {
  const isActive = useGameStore((s) => s.winMartAlarmActive);
  return (
    <group name="winmart-alarm-beacons">
      <SingleAlarmBeaconPair
        name="winmart-alarm-west-north"
        position={[13.15, 3.72, 22.0]}
        rotationY={-Math.PI / 2}
        spread={3.4}
        isActive={isActive}
      />
      <SingleAlarmBeaconPair
        name="winmart-alarm-west-south"
        position={[13.15, 3.72, 37.0]}
        rotationY={-Math.PI / 2}
        spread={3.4}
        isActive={isActive}
      />
      <SingleAlarmBeaconPair
        name="winmart-alarm-north"
        position={[30.5, 3.72, 13.15]}
        rotationY={Math.PI}
        spread={5.2}
        isActive={isActive}
      />
    </group>
  );
}

function createAtriumFloorMaps() {
  const configureRepeat = (texture: THREE.Texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    // Doubled floor tile scale (2x larger luxury Calacatta-travertine porcelain slabs!)
    texture.repeat.set(22, 22);
    texture.anisotropy = 8;
  };
  const color = createLocalCachedProceduralTexture(
    'atrium_floor_color_v2',
    1024,
    1024,
    (ctx) => {
      const tones = ['#e6e0d5', '#efeae1', '#ded8cd', '#e8dac4'];
      const tileSize = 256;
      for (let i = 0; i < 16; i++) {
        const x = (i % 4) * tileSize;
        const y = Math.floor(i / 4) * tileSize;
        // Recessed architectural stone grout joint
        ctx.fillStyle = '#9f968a';
        ctx.fillRect(x, y, tileSize, tileSize);

        // Subtle micro-chamfer highlight on top/left tile lip
        ctx.fillStyle = '#faf7f2';
        ctx.fillRect(x + 2, y + 2, tileSize - 4, tileSize - 4);

        const baseTone = tones[(i * 11 + Math.floor(i / 4)) % tones.length];
        const slabGrad = ctx.createLinearGradient(x + 3, y + 3, x + tileSize - 3, y + tileSize - 3);
        slabGrad.addColorStop(0, baseTone);
        slabGrad.addColorStop(0.55, '#f2ede4');
        slabGrad.addColorStop(1, baseTone);
        ctx.fillStyle = slabGrad;
        ctx.fillRect(x + 3, y + 3, tileSize - 6, tileSize - 6);

        if (i % 3 === 0 || i % 5 === 0) {
          const cloud = ctx.createRadialGradient(
            x + 110 + (i % 3) * 28,
            y + 118,
            14,
            x + 128,
            y + 128,
            155
          );
          cloud.addColorStop(0, i % 3 === 0 ? 'rgba(190, 165, 132, 0.16)' : 'rgba(164, 160, 150, 0.18)');
          cloud.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = cloud;
          ctx.fillRect(x + 3, y + 3, tileSize - 6, tileSize - 6);
        }

        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 3, y + 3, tileSize - 6, tileSize - 6);
        ctx.clip();

        // Organic Calacatta & warm travertine mineral veins
        for (let j = 0; j < 18; j++) {
          const h = ((j * 33.7 + i * 19.3) % 280) - 20;
          const isQuartz = j % 3 !== 0;
          ctx.lineWidth = isQuartz ? 0.9 + (j % 4) * 0.55 : 1.1 + (j % 3) * 0.7;
          ctx.strokeStyle = isQuartz ? 'rgba(255, 255, 255, 0.28)' : 'rgba(132, 114, 92, 0.18)';
          ctx.beginPath();
          ctx.moveTo(x - 10, y + h);
          ctx.bezierCurveTo(
            x + 74,
            y + h + 38 * Math.sin(j + i),
            x + 172,
            y + h - 46 * Math.cos(j * 0.7),
            x + 266,
            y + h - 68
          );
          ctx.stroke();
        }
        ctx.restore();
      }
    },
    configureRepeat
  );
  const surface = createLocalCachedProceduralTexture(
    'atrium_floor_surface_v2',
    1024,
    1024,
    (ctx) => {
      // Matte recessed grout lines (high roughness ~0.86)
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(0, 0, 1024, 1024);
      const tileSize = 256;
      for (let i = 0; i < 16; i++) {
        const x = (i % 4) * tileSize;
        const y = Math.floor(i / 4) * tileSize;
        // Polished porcelain/marble slab interior (smooth roughness variation)
        const level = 54 + (i * 9) % 28;
        ctx.fillStyle = `rgb(${level},${level},${level})`;
        ctx.fillRect(x + 3.5, y + 3.5, tileSize - 7, tileSize - 7);
      }
    },
    (tex) => {
      configureRepeat(tex);
      tex.colorSpace = THREE.NoColorSpace;
    }
  );
  markSharedGpuAsset(color);
  markSharedGpuAsset(surface);
  return { color, surface };
}

function getDisplayRotationForShelf(
  shop: ShopZoneConfig,
  pos: [number, number, number],
  idx: number
): number {
  if (idx === 3) {
    return pos[2] < 0 ? 0 : Math.PI;
  }
  return shop.side === 'west' ? Math.PI / 2 : -Math.PI / 2;
}

function FullLengthMirror({
  shop,
  env,
  onActivateMirror
}: {
  shop: ShopZoneConfig;
  env: THREE.Texture;
  onActivateMirror: (shopId: ShopZoneConfig['id']) => void;
}) {
  const isHiddenForClearLens = useGameStore(
    (s) => s.isMirrorMode && s.isClearMirrorView && s.mirrorShopId === shop.id
  );
  const isActiveMirror = useGameStore(
    (s) => s.isMirrorMode && !s.isClearMirrorView && s.mirrorShopId === shop.id
  );
  // Activate real-time planar mirror reflection automatically whenever the player approaches nearby!
  const [isNearMirror, setIsNearMirror] = useState(false);
  const isNearMirrorRef = useRef(false);
  const lastMirrorDistCheckRef = useRef(0);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - lastMirrorDistCheckRef.current < 0.14) return;
    lastMirrorDistCheckRef.current = t;
    const dx = livePlayerTransform.x - shop.mirrorPosition[0];
    const dz = livePlayerTransform.z - shop.mirrorPosition[2];
    const distSq = dx * dx + dz * dz;
    // Load live reflection ONLY when stepping within ~1.0m of mirror glass (1.25m enter / 1.55m exit hysteresis)
    const nextNear = isNearMirrorRef.current ? distSq <= 2.40 : distSq <= 1.56;
    if (nextNear !== isNearMirrorRef.current) {
      isNearMirrorRef.current = nextNear;
      setIsNearMirror(nextNear);
    }
  });

  const showLiveReflection = !isHiddenForClearLens && (isActiveMirror || isNearMirror);

  if (shop.id === 'beauty') {
    // Giant Wall-Mounted Round LED Halo Try-On Mirror ("Gương tròn to treo tường thử kiểu tóc", Image 3)
    return (
      <group
        onClick={(e) => {
          e.stopPropagation();
          onActivateMirror(shop.id);
        }}
      >
        <KnockableShopFixture
          id={`shop-mirror-${shop.id}`}
          kind="mirror"
          localPos={shop.mirrorPosition}
          rotationY={shop.mirrorRotationY}
          radius={0.82}
          bumpHeight={0.18}
          fallLift={0.20}
          mirrorCrackOverlay={{ position: [0, 1.92, 0.025], width: 1.82, height: 1.82, circular: true }}
        >
          <group visible={!isHiddenForClearLens}>
            {/* Sparkling gold-plated outer ring */}
            <mesh position={[0, 1.92, -0.02]}>
              <torusGeometry args={[0.98, 0.046, 14, 48]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.6} />
            </mesh>
            {/* Glowing warm-white ring LED halo around giant circular mirror */}
            <mesh position={[0, 1.92, 0.01]}>
              <torusGeometry args={[0.93, 0.026, 12, 48]} />
              <meshStandardMaterial color="#fffaf0" emissive="#ffe8b6" emissiveIntensity={1.65} />
            </mesh>
            {/* Blush-white rear backing disc */}
            <mesh position={[0, 1.92, -0.048]} rotation={[0, Math.PI, 0]}>
              <circleGeometry args={[0.98, 48]} />
              <meshStandardMaterial color="#faf0f2" roughness={0.30} />
            </mesh>
            <mesh position={[0, 1.92, -0.045]}>
              <circleGeometry args={[0.98, 48]} />
              <meshStandardMaterial color="#faf0f2" roughness={0.30} />
            </mesh>
            {/* High-clarity circular reflective mirror glass (sparkling silver-grey default, live reflection at 1m) */}
            <mesh position={[0, 1.92, 0.015]} name="mirrorGlass" userData={{ occlusionExempt: true }}>
              <circleGeometry args={[0.91, 48]} />
              {showLiveReflection ? (
                <MeshReflectorMaterial
                  mirror={0.98}
                  resolution={isActiveMirror ? 512 : 384}
                  mixBlur={0}
                  mixStrength={1.0}
                  roughness={0}
                  metalness={0.02}
                  color="#ffffff"
                />
              ) : (
                <meshPhysicalMaterial
                  color="#c4ccd6"
                  roughness={0.08}
                  metalness={0.94}
                  clearcoat={1.0}
                  clearcoatRoughness={0.05}
                  envMap={env}
                  envMapIntensity={1.85}
                />
              )}
            </mesh>
          </group>
        </KnockableShopFixture>

        {/* Stand Zone Rug aligned at exact mirrorStandPosition (1.88m in front of round salon mirror) */}
        <group position={shop.mirrorPosition} rotation={[0, shop.mirrorRotationY, 0]}>
          <group position={[0, 0.016, 1.88]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <circleGeometry args={[0.68, 28]} />
              <meshStandardMaterial color="#faf5ee" roughness={0.85} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
            </mesh>
            <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.61, 0.68, 28]} />
              <meshBasicMaterial color={shop.accentColor} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
            </mesh>
            <Text
              position={[0, 0.014, 0.39]}
              rotation={[-Math.PI / 2, 0, 0]}
              fontSize={0.105}
              color="#8a6c3c"
              anchorX="center"
              anchorY="middle"
            >
              VÙNG SOI GƯƠNG
            </Text>
          </group>
        </group>
      </group>
    );
  }

  if (shop.id === 'sports') {
    // Upper-Body Half-Length Vanity Try-On Mirror ("Gương soi nửa trên người") for Shop Vàng, Kim cương!
    return (
      <group
        onClick={(e) => {
          e.stopPropagation();
          onActivateMirror(shop.id);
        }}
      >
        <KnockableShopFixture
          id={`shop-mirror-${shop.id}`}
          kind="mirror"
          localPos={shop.mirrorPosition}
          rotationY={shop.mirrorRotationY}
          radius={0.72}
          bumpHeight={0.22}
          fallLift={0.22}
          mirrorCrackOverlay={{ position: [0, 1.46, 0.026], width: 1.08, height: 1.15 }}
        >
          <group visible={!isHiddenForClearLens}>
            {/* White-wood vanity console base (Y = 0..0.82) */}
            <mesh position={[0, 0.40, -0.02]} castShadow receiveShadow>
              <boxGeometry args={[1.22, 0.80, 0.44]} />
              <meshStandardMaterial color="#f8f6f2" roughness={0.30} />
            </mesh>
            <mesh position={[0, 0.82, -0.01]} receiveShadow>
              <boxGeometry args={[1.28, 0.045, 0.48]} />
              <meshStandardMaterial color="#f8f6f2" roughness={0.26} />
            </mesh>
            <mesh position={[0, 0.05, 0.21]}>
              <boxGeometry args={[1.22, 0.08, 0.024]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.6} />
            </mesh>
            {/* Velvet jewelry presentation cushion on top of white-wood console */}
            <mesh position={[0, 0.852, 0.08]}>
              <boxGeometry args={[0.56, 0.02, 0.24]} />
              <meshStandardMaterial color="#7f131b" roughness={0.78} />
            </mesh>

            {/* Blush-white rear backing panel for upper-body mirror (Y = 0.86..2.06) */}
            <mesh position={[0, 1.46, -0.075]} castShadow>
              <boxGeometry args={[1.16, 1.22, 0.05]} />
              <meshStandardMaterial color="#faf0f2" roughness={0.30} />
            </mesh>
            {/* Sparkling gold-plated 4-sided perimeter frame */}
            <mesh position={[-0.58, 1.46, -0.025]} castShadow>
              <boxGeometry args={[0.058, 1.26, 0.068]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            <mesh position={[0.58, 1.46, -0.025]} castShadow>
              <boxGeometry args={[0.058, 1.26, 0.068]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            <mesh position={[0, 2.075, -0.025]}>
              <boxGeometry args={[1.22, 0.058, 0.068]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            <mesh position={[0, 0.86, -0.025]}>
              <boxGeometry args={[1.22, 0.048, 0.068]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            {/* Warm LED upper halo strip */}
            <mesh position={[0, 2.03, 0.012]}>
              <boxGeometry args={[1.08, 0.022, 0.022]} />
              <meshStandardMaterial color="#fff9eb" emissive="#ffe5a3" emissiveIntensity={1.8} toneMapped={false} />
            </mesh>

            {/* Upper-Body Reflective Mirror Glass (silver-grey default, live reflection at <=1m or in Mirror Mode) */}
            <mesh position={[0, 1.46, 0.015]} name="mirrorGlass" userData={{ occlusionExempt: true }}>
              <planeGeometry args={[1.08, 1.15]} />
              {showLiveReflection ? (
                <MeshReflectorMaterial
                  mirror={0.98}
                  resolution={isActiveMirror ? 512 : 384}
                  mixBlur={0}
                  mixStrength={1.0}
                  roughness={0}
                  metalness={0.02}
                  color="#ffffff"
                />
              ) : (
                <meshPhysicalMaterial
                  color="#c4ccd6"
                  roughness={0.08}
                  metalness={0.94}
                  clearcoat={1.0}
                  clearcoatRoughness={0.05}
                  envMap={env}
                  envMapIntensity={1.85}
                />
              )}
            </mesh>
          </group>
        </KnockableShopFixture>

        {/* Stand Zone Rug aligned at exact mirrorStandPosition (1.65m in front of upper-body mirror) */}
        <group position={shop.mirrorPosition} rotation={[0, shop.mirrorRotationY, 0]}>
          <group position={[0, 0.013, 1.65]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <circleGeometry args={[0.62, 28]} />
              <meshStandardMaterial color="#faf5ee" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.56, 0.62, 28]} />
              <meshBasicMaterial color={shop.accentColor} />
            </mesh>
            <Text
              position={[0, 0.01, 0.35]}
              rotation={[-Math.PI / 2, 0, 0]}
              fontSize={0.095}
              color="#8a6c3c"
              anchorX="center"
              anchorY="middle"
            >
              VÙNG SOI GƯƠNG
            </Text>
          </group>
        </group>
      </group>
    );
  }

  const isFreestandingBoutiqueMirror = shop.id === 'shoes';

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onActivateMirror(shop.id);
      }}
    >
      {/* Mirror Frame & Reflective Glass — knockable & shatterable by vehicle! */}
      <KnockableShopFixture
        id={`shop-mirror-${shop.id}`}
        kind="mirror"
        localPos={shop.mirrorPosition}
        rotationY={shop.mirrorRotationY}
        radius={0.82}
        bumpHeight={0.18}
        fallLift={0.20}
        mirrorCrackOverlay={{ position: [0, 1.32, 0.026], width: 1.46, height: 2.34 }}
      >
        <group visible={!isHiddenForClearLens}>
        {isFreestandingBoutiqueMirror ? (
          <>
            {/* Sculpted blush-white & sparkling gold freestanding pedestal base */}
            <mesh position={[0, 0.05, -0.05]} castShadow receiveShadow>
              <boxGeometry args={[1.76, 0.10, 0.56]} />
              <meshPhysicalMaterial color="#faf0f2" roughness={0.26} clearcoat={0.45} />
            </mesh>
            <mesh position={[0, 0.105, -0.05]}>
              <boxGeometry args={[1.78, 0.028, 0.58]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.6} />
            </mesh>
            {/* Blush-white lacquered rear backing panel finished 360° */}
            <mesh position={[0, 1.32, -0.075]} castShadow>
              <boxGeometry args={[1.56, 2.38, 0.055]} />
              <meshStandardMaterial color="#faf0f2" roughness={0.30} />
            </mesh>
            {/* Sparkling gold-plated perimeter frame pillars & crown */}
            <mesh position={[-0.78, 1.32, -0.025]} castShadow>
              <cylinderGeometry args={[0.048, 0.048, 2.40, 14]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            <mesh position={[0.78, 1.32, -0.025]} castShadow>
              <cylinderGeometry args={[0.048, 0.048, 2.40, 14]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            <mesh position={[0, 2.52, -0.025]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.050, 0.050, 1.62, 14]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            <mesh position={[0, 0.13, -0.025]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.042, 0.042, 1.60, 14]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
          </>
        ) : (
          <>
            {/* Blush-white rear backing panel */}
            <mesh position={[0, 1.32, -0.055]} castShadow>
              <boxGeometry args={[1.58, 2.44, 0.05]} />
              <meshStandardMaterial color="#faf0f2" roughness={0.30} />
            </mesh>
            {/* Sparkling gold-plated 4-sided mirror border frame */}
            <mesh position={[-0.79, 1.32, -0.015]} castShadow>
              <boxGeometry args={[0.09, 2.54, 0.085]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            <mesh position={[0.79, 1.32, -0.015]} castShadow>
              <boxGeometry args={[0.09, 2.54, 0.085]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            <mesh position={[0, 2.55, -0.015]}>
              <boxGeometry args={[1.68, 0.09, 0.095]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
            <mesh position={[0, 0.09, -0.015]}>
              <boxGeometry args={[1.68, 0.09, 0.095]} />
              <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.65} />
            </mesh>
          </>
        )}

        {/* Default sparkling silver-grey glass; live planar reflection triggers ONLY within ~1m (or active Mirror Mode) */}
        <mesh position={[0, 1.32, 0.015]} name="mirrorGlass" userData={{ occlusionExempt: true }}>
          <planeGeometry args={[1.46, 2.34]} />
          {showLiveReflection ? (
            <MeshReflectorMaterial
              mirror={0.98}
              resolution={isActiveMirror ? 512 : 384}
              mixBlur={0}
              mixStrength={1.0}
              roughness={0}
              metalness={0.02}
              color="#ffffff"
            />
          ) : (
            <meshPhysicalMaterial
              color="#c4ccd6"
              roughness={0.08}
              metalness={0.94}
              clearcoat={1.0}
              clearcoatRoughness={0.05}
              envMap={env}
              envMapIntensity={1.85}
            />
          )}
        </mesh>

        {/* Label above mirror */}
        <Text
          position={[0, 2.74, 0.05]}
          fontSize={0.14}
          fontWeight={700}
          color={shop.accentColor}
          anchorX="center"
          anchorY="middle"
        >
          {shop.id === 'clothing'
            ? 'UNIQLO FITTING MIRROR'
            : shop.id === 'canifa'
              ? 'CANIFA FITTING MIRROR'
              : 'GƯƠNG SOI TOÀN THÂN'}
        </Text>
        </group>
      </KnockableShopFixture>

      {/* Clear Stand Zone Rug directly in front of mirror */}
      <group position={shop.mirrorPosition} rotation={[0, shop.mirrorRotationY, 0]}>
        <group position={[0, 0.016, 1.88]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[0.72, 28]} />
          <meshStandardMaterial color="#ffffff" roughness={0.85} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
        </mesh>
        <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.64, 0.72, 28]} />
          <meshBasicMaterial color={shop.accentColor} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
        </mesh>
        <Text
          position={[0, 0.014, 0.42]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.11}
          color={shop.accentColor}
          anchorX="center"
          anchorY="middle"
        >
          VÙNG SOI GƯƠNG
        </Text>
        </group>
      </group>
    </group>
  );
}

function createLaptopPosScreenTexture(brandLabel: string, accentColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 210;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Crisp bright POS Retail UI background
    ctx.fillStyle = '#f6f8fc';
    ctx.fillRect(0, 0, 320, 210);

    // Top brand header bar
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, 320, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`${brandLabel} · POS CASHIER`, 12, 22);

    // Left order list cards
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(10, 44, 188, 154);
    ctx.strokeStyle = '#dde3ee';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 44, 188, 154);

    const rows = [
      ['Áo Polo / Blouse (Size M)', '429.000đ'],
      ['Chân Váy A-Line (Size S)', '490.000đ'],
      ['Ưu đãi thành viên AEON', '-50.000đ']
    ];
    rows.forEach(([name, price], i) => {
      const y = 66 + i * 38;
      ctx.fillStyle = i === 2 ? '#e8f5ee' : '#f3f5fa';
      ctx.fillRect(16, y - 14, 176, 28);
      ctx.fillStyle = '#232733';
      ctx.font = '600 10px sans-serif';
      ctx.fillText(name, 22, y + 3);
      ctx.fillStyle = i === 2 ? '#1e824c' : accentColor;
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(price, 140, y + 3);
    });

    // Right summary & checkout panel
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(206, 44, 104, 154);
    ctx.strokeRect(206, 44, 104, 154);

    ctx.fillStyle = '#687082';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('TỔNG CỘNG', 216, 66);
    ctx.fillStyle = '#181c24';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('869.000đ', 216, 88);

    // Mini sales bar chart
    const bars = [26, 38, 32, 48, 42];
    bars.forEach((bh, bi) => {
      ctx.fillStyle = bi === 3 ? accentColor : '#bfd0e6';
      ctx.fillRect(216 + bi * 17, 148 - bh, 11, bh);
    });

    // Green Pay button
    ctx.fillStyle = '#1f9d62';
    ctx.fillRect(214, 160, 88, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('THANH TOÁN', 222, 178);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function CashierBarStool({
  position,
  accentColor
}: {
  position: [number, number, number];
  accentColor: string;
}) {
  return (
    <group position={position}>
      {/* Chrome circular floor base */}
      <mesh position={[0, 0.014, 0]} receiveShadow>
        <cylinderGeometry args={[0.19, 0.20, 0.024, 20]} />
        <meshStandardMaterial color="#d4d9e2" roughness={0.22} metalness={0.82} />
      </mesh>
      {/* Central gas-lift chrome column */}
      <mesh position={[0, 0.36, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.028, 0.68, 12]} />
        <meshStandardMaterial color="#dce1ea" roughness={0.20} metalness={0.85} />
      </mesh>
      {/* Chrome circular footrest ring */}
      <mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.135, 0.011, 8, 20]} />
        <meshStandardMaterial color="#cfd5df" roughness={0.22} metalness={0.85} />
      </mesh>
      {/* Padded round bar stool cushion + shop accent trim */}
      <mesh position={[0, 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.175, 0.165, 0.075, 22]} />
        <meshStandardMaterial color="#2a2831" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.742, 0]}>
        <cylinderGeometry args={[0.178, 0.178, 0.016, 22]} />
        <meshStandardMaterial color={accentColor} roughness={0.45} />
      </mesh>
      {/* Low ergonomic curved bar-stool backrest lip (outer customer side +Z) */}
      <mesh position={[0, 0.82, 0.135]} rotation={[-0.18, 0, 0]} castShadow>
        <boxGeometry args={[0.26, 0.13, 0.045]} />
        <meshStandardMaterial color="#2a2831" roughness={0.52} />
      </mesh>
    </group>
  );
}

function CashierLaptop3D({
  position,
  rotationY,
  screenTex,
  accentColor
}: {
  position: [number, number, number];
  rotationY: number;
  screenTex: THREE.CanvasTexture;
  accentColor: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Sleek silver-aluminum unibody Laptop Base */}
      <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.36, 0.015, 0.245]} />
        <meshStandardMaterial color="#d9dfe8" roughness={0.24} metalness={0.76} />
      </mesh>
      {/* Recessed dark Chiclet Keyboard Matrix */}
      <mesh position={[0, 0.0165, -0.022]}>
        <boxGeometry args={[0.305, 0.003, 0.118]} />
        <meshStandardMaterial color="#1e222b" roughness={0.62} metalness={0.15} />
      </mesh>
      {/* Precision glass Trackpad */}
      <mesh position={[0, 0.0162, 0.074]}>
        <boxGeometry args={[0.105, 0.002, 0.056]} />
        <meshStandardMaterial color="#c6cdd8" roughness={0.28} metalness={0.65} />
      </mesh>

      {/* Hinged Open Thin-Bezel Laptop Lid & Glowing IPS POS Screen (tilted open 112 deg toward Staff/Cashier) */}
      <group position={[0, 0.016, -0.118]} rotation={[-0.36, 0, 0]}>
        {/* Aluminum outer display shell */}
        <mesh position={[0, 0.118, 0]} castShadow>
          <boxGeometry args={[0.36, 0.236, 0.010]} />
          <meshStandardMaterial color="#d2d8e2" roughness={0.24} metalness={0.78} />
        </mesh>
        {/* Dark inner glass bezel */}
        <mesh position={[0, 0.118, 0.0056]}>
          <planeGeometry args={[0.346, 0.222]} />
          <meshStandardMaterial color="#12151c" roughness={0.22} />
        </mesh>
        {/* Crisp Illuminated POS Cashier Dashboard Screen */}
        <mesh position={[0, 0.119, 0.0068]}>
          <planeGeometry args={[0.326, 0.202]} />
          <meshBasicMaterial map={screenTex} />
        </mesh>
        {/* Subtle glowing brand emblem on the back of the Laptop lid (visible from customer bar side!) */}
        <mesh position={[0, 0.122, -0.0058]} rotation={[0, Math.PI, 0]}>
          <circleGeometry args={[0.022, 18]} />
          <meshBasicMaterial color={accentColor} />
        </mesh>
      </group>
    </group>
  );
}

function CheckoutCounter({ shop }: { shop: ShopZoneConfig }) {
  const isUniqlo = shop.id === 'clothing';
  // Place Laptop on the exact end of the Cashier Bar adjacent to the standing Sales Staff NPC!
  const staffSideLocalX = (shop.side === 'west') === (shop.counterRotationY === 0) ? 1 : -1;
  const barSideLocalX = -staffSideLocalX;

  const laptopScreenTex = useMemo(
    () => createLaptopPosScreenTexture(shop.label, shop.accentColor),
    [shop.label, shop.accentColor]
  );

  useEffect(() => {
    return () => {
      laptopScreenTex.dispose();
    };
  }, [laptopScreenTex]);

  const woodColor = isUniqlo ? '#c89660' : '#d8b792';
  const bodyColor = isUniqlo ? '#17191f' : '#ffffff';

  return (
    <KnockableShopFixture
      id={`checkout-${shop.id}`}
      localPos={shop.counterPosition}
      rotationY={shop.counterRotationY}
      radius={1.08}
      bumpHeight={0.15}
    >
      {/* 1. Main Cashier Bar Cabinet Body */}
      <mesh position={[0, 0.50, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.22, 1.00, 0.80]} />
        <meshStandardMaterial color={bodyColor} roughness={0.34} />
      </mesh>

      {/* Architectural vertical warm-wood fluted bar slats along front facade */}
      {[-0.92, -0.72, -0.52, -0.32, 0.32, 0.52, 0.72, 0.92].map((sx) => (
        <mesh key={sx} position={[sx, 0.48, 0.408]} castShadow>
          <boxGeometry args={[0.045, 0.88, 0.022]} />
          <meshStandardMaterial color={woodColor} roughness={0.44} />
        </mesh>
      ))}

      {/* Chrome Bar Footrest Rail ('Thanh gác chân bàn Bar') along lower customer front */}
      <mesh position={[0, 0.15, 0.49]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.016, 0.016, 2.04, 12]} />
        <meshStandardMaterial color="#d4dae4" roughness={0.20} metalness={0.86} />
      </mesh>
      {[-0.86, 0, 0.86].map((bx) => (
        <mesh key={bx} position={[bx, 0.15, 0.44]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.10, 8]} />
          <meshStandardMaterial color="#c4cbd6" roughness={0.25} metalness={0.82} />
        </mesh>
      ))}

      {/* Center Brand Accent Plaque on Front Bar */}
      <mesh position={[0, 0.56, 0.415]}>
        <boxGeometry args={[0.56, 0.28, 0.022]} />
        <meshStandardMaterial color={shop.accentColor} roughness={0.34} />
      </mesh>
      <Text
        position={[0, 0.60, 0.432]}
        fontSize={0.088}
        fontWeight={700}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        {isUniqlo ? 'UNIQLO BAR' : shop.label}
      </Text>
      <Text
        position={[0, 0.49, 0.432]}
        fontSize={0.064}
        fontWeight={700}
        color="#fff6f8"
        anchorX="center"
        anchorY="middle"
      >
        QUẦY BAR THU NGÂN
      </Text>

      {/* 2. Main Cashier Worktop Slab (y = 1.02m) */}
      <mesh position={[0, 1.02, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.28, 0.045, 0.86]} />
        <meshStandardMaterial color={isUniqlo ? '#cfa170' : '#ece5dd'} roughness={0.34} />
      </mesh>

      {/* 3. Raised Cantilevered Boutique Bar Countertop ('Bàn Bar thu ngân' tier at y = 1.17m on bar side, leaving Laptop desk clear on Staff side!) */}
      <group position={[barSideLocalX * 0.40, 1.17, 0.25]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.38, 0.048, 0.36]} />
          <meshStandardMaterial color={woodColor} roughness={0.32} />
        </mesh>
        {/* Chrome bar riser pillars supporting the elevated bar top */}
        {[-0.54, 0, 0.54].map((px) => (
          <mesh key={px} position={[px, -0.075, -0.04]}>
            <cylinderGeometry args={[0.020, 0.020, 0.11, 12]} />
            <meshStandardMaterial color="#d8dee8" roughness={0.20} metalness={0.86} />
          </mesh>
        ))}
        {/* Cute mini decorative coffee/matcha cup & menu stand on the Bar Top */}
        <mesh position={[-0.36, 0.065, 0.02]} castShadow>
          <cylinderGeometry args={[0.034, 0.026, 0.085, 14]} />
          <meshStandardMaterial color="#ffffff" roughness={0.3} />
        </mesh>
        <mesh position={[-0.36, 0.109, 0.02]}>
          <cylinderGeometry args={[0.036, 0.035, 0.012, 14]} />
          <meshStandardMaterial color={shop.accentColor} roughness={0.4} />
        </mesh>
      </group>

      {/* 4. Two High Bar Stools tucked neatly in front of the Cashier Bar */}
      <CashierBarStool position={[barSideLocalX * 0.72, 0, 0.62]} accentColor={shop.accentColor} />
      <CashierBarStool position={[barSideLocalX * 0.16, 0, 0.62]} accentColor={shop.accentColor} />

      {/* 5. Open 3D Cashier Laptop + Wireless Card/QR Terminal right next to the standing Sales Staff NPC! */}
      <CashierLaptop3D
        position={[staffSideLocalX * 0.66, 1.044, 0.02]}
        rotationY={staffSideLocalX * 0.36}
        screenTex={laptopScreenTex}
        accentColor={shop.accentColor}
      />
      {/* Compact contactless card/QR reader pad beside the Laptop */}
      <mesh position={[staffSideLocalX * 0.34, 1.062, 0.14]} rotation={[0.22, 0, 0]} castShadow>
        <boxGeometry args={[0.095, 0.026, 0.135]} />
        <meshStandardMaterial color="#232730" roughness={0.35} metalness={0.25} />
      </mesh>

      {/* 6. Neatly Stacked Shopping Bags ready behind the raised bar */}
      {[
        { pos: [barSideLocalX * 0.32, 1.17, -0.18] as [number, number, number], rot: -0.16 },
        { pos: [barSideLocalX * 0.56, 1.17, -0.22] as [number, number, number], rot: 0.14 }
      ].map((b, bi) => (
        <group key={bi} position={b.pos} rotation={[0, b.rot, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.22, 0.25, 0.10]} />
            <meshStandardMaterial color={isUniqlo ? '#ffffff' : '#b81d6f'} roughness={0.45} />
          </mesh>
          {isUniqlo && (
            <mesh position={[0, 0.01, 0.052]}>
              <planeGeometry args={[0.085, 0.085]} />
              <meshBasicMaterial color="#ED1D24" />
            </mesh>
          )}
        </group>
      ))}
    </KnockableShopFixture>
  );
}



const WALL_CLIP_BOXES = COLLISION_BOXES.filter(
  (box) =>
    box.id.startsWith('wall-') ||
    box.id.startsWith('pier-') ||
    box.id.startsWith('arcade-wall-')
);
const _clippedCamXZ: [number, number] = [0, 0];

function clipCameraAgainstWalls(
  px: number,
  py: number,
  pz: number,
  camX: number,
  camZ: number
): [number, number] {
  // On Floor 4 Corridor (Y ~ 18.2m), never clip against Floor 1 shop walls!
  if (py > 12.0 && !liveVillaState.activeApartmentCode) {
    _clippedCamXZ[0] = camX;
    _clippedCamXZ[1] = camZ;
    return _clippedCamXZ;
  }

  let minT = 1.0;
  const dx = camX - px;
  const dz = camZ - pz;

  // Inside a Floor 4 Villa Apartment (Y ~ 36.0m): clip smoothly against active apartment walls
  // so 3rd-person camera never pokes outside into the dark window void!
  if (liveVillaState.activeApartmentCode) {
    const villaCols = liveVillaState.colliders;
    const ox = VILLA_STAGE_ORIGIN.x;
    const oz = VILLA_STAGE_ORIGIN.z;
    for (let b = 0; b < villaCols.length; b++) {
      const box = villaCols[b];
      if (!box.active || !box.id.startsWith('wall_')) continue;
      const minX = ox + box.minX - 0.18;
      const maxX = ox + box.maxX + 0.18;
      const minZ = oz + box.minZ - 0.18;
      const maxZ = oz + box.maxZ + 0.18;

      let t0 = 0.0;
      let t1 = 1.0;
      let hit = true;
      for (let i = 0; i < 4; i++) {
        const pi = i === 0 ? -dx : i === 1 ? dx : i === 2 ? -dz : dz;
        const qi = i === 0 ? px - minX : i === 1 ? maxX - px : i === 2 ? pz - minZ : maxZ - pz;
        if (Math.abs(pi) < 1e-6) {
          if (qi < 0) {
            hit = false;
            break;
          }
        } else {
          const t = qi / pi;
          if (pi < 0) {
            if (t > t1) {
              hit = false;
              break;
            }
            if (t > t0) t0 = t;
          } else {
            if (t < t0) {
              hit = false;
              break;
            }
            if (t < t1) t1 = t;
          }
        }
      }
      if (hit && t0 > 0.05 && t0 < minT) {
        minT = t0;
      }
    }

    if (minT < 1.0) {
      const safeT = Math.max(0.28, minT - 0.04);
      _clippedCamXZ[0] = px + dx * safeT;
      _clippedCamXZ[1] = pz + dz * safeT;
      return _clippedCamXZ;
    }
    _clippedCamXZ[0] = camX;
    _clippedCamXZ[1] = camZ;
    return _clippedCamXZ;
  }

  for (let b = 0; b < WALL_CLIP_BOXES.length; b++) {
    const box = WALL_CLIP_BOXES[b];
    // Expand box slightly by 0.22m camera near-plane margin
    const minX = box.minX - 0.22;
    const maxX = box.maxX + 0.22;
    const minZ = box.minZ - 0.22;
    const maxZ = box.maxZ + 0.22;

    // Zero-allocation Liang-Barsky 2D segment-AABB intersection t in [0, 1]
    let t0 = 0.0;
    let t1 = 1.0;
    let hit = true;

    for (let i = 0; i < 4; i++) {
      const pi = i === 0 ? -dx : i === 1 ? dx : i === 2 ? -dz : dz;
      const qi = i === 0 ? px - minX : i === 1 ? maxX - px : i === 2 ? pz - minZ : maxZ - pz;

      if (Math.abs(pi) < 1e-6) {
        if (qi < 0) {
          hit = false;
          break;
        }
      } else {
        const t = qi / pi;
        if (pi < 0) {
          if (t > t1) {
            hit = false;
            break;
          }
          if (t > t0) t0 = t;
        } else {
          if (t < t0) {
            hit = false;
            break;
          }
          if (t < t1) t1 = t;
        }
      }
    }

    if (hit && t0 > 0.05 && t0 < minT) {
      minT = t0;
    }
  }

  if (minT < 1.0) {
    const safeT = Math.max(0.35, minT - 0.04);
    _clippedCamXZ[0] = px + dx * safeT;
    _clippedCamXZ[1] = pz + dz * safeT;
    return _clippedCamXZ;
  }
  _clippedCamXZ[0] = camX;
  _clippedCamXZ[1] = camZ;
  return _clippedCamXZ;
}

function MallCameraRig({ dirLightRef }: { dirLightRef: React.RefObject<THREE.DirectionalLight | null> }) {
  const { camera, scene } = useThree();
  const orbitCam = useMemo(() => new CinematicOrbitCamera(), []);
  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredLookAt = useMemo(() => new THREE.Vector3(), []);
  const currentLookAt = useMemo(() => new THREE.Vector3(0, 1.2, 0), []);
  const smoothStateRef = useRef({
    initialized: false,
    zoom: 1,
    yaw: 0,
    pitch: 0.22,
    charYaw: 0,
    charPitch: 0.08,
    mirrorYaw: 0,
    mirrorPitch: 0
  });
  const lastLightKeyRef = useRef<string>('');
  const lastShadowSnapRef = useRef({ x: 9999, y: 9999, z: 9999 });

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const state = useGameStore.getState();
    if (!state.hasConfirmedCharacterSelect) return;
    const sm = smoothStateRef.current;

    if (!sm.initialized) {
      sm.initialized = true;
      sm.zoom = state.cameraZoom;
      sm.yaw = state.cameraYaw;
      sm.pitch = state.cameraPitch;
      sm.charYaw = state.characterViewYaw;
      sm.charPitch = state.characterViewPitch;
      sm.mirrorYaw = state.mirrorViewYaw;
      sm.mirrorPitch = state.mirrorViewPitch;
    } else {
      // Frame-rate independent exponential damping eliminates wheel-zoom & drag stutter
      sm.zoom = THREE.MathUtils.damp(sm.zoom, state.cameraZoom, 14, dt);
      const isAutoFollowingVehicle =
        !liveCarState.isCameraDragging &&
        ((state.carBoardingState === 'seated' && Math.abs(liveCarState.speed) > 0.35) ||
          (state.isRidingScooter && Math.abs(liveScooterState.speed) > 0.3));
      if (!isAutoFollowingVehicle) {
        sm.yaw = THREE.MathUtils.damp(sm.yaw, state.cameraYaw, 15, dt);
      }
      sm.pitch = THREE.MathUtils.damp(sm.pitch, state.cameraPitch, 15, dt);
      sm.charYaw = THREE.MathUtils.damp(sm.charYaw, state.characterViewYaw, 15, dt);
      sm.charPitch = THREE.MathUtils.damp(sm.charPitch, state.characterViewPitch, 15, dt);
      sm.mirrorYaw = THREE.MathUtils.damp(sm.mirrorYaw, state.mirrorViewYaw, 15, dt);
      sm.mirrorPitch = THREE.MathUtils.damp(sm.mirrorPitch, state.mirrorViewPitch, 15, dt);
    }

    const zoom = sm.zoom;
    const closeT = Math.max(0, Math.min(1, (1.0 - zoom) / 0.58));

    // Read 60/120 Hz live player coordinates directly (eliminates 12 Hz store-sync micro-stutter!)
    const px = livePlayerTransform.x;
    const py = livePlayerTransform.y;
    const pz = livePlayerTransform.z;

    let lightKey = 'default';
    let handledByCinematicOrbit = false;
    const floorDeckY =
      liveVillaState.activeApartmentCode !== null
        ? 36.0
        : py > 12.5
          ? 18.2
          : py > 2.8
            ? 5.0
            : 0;
    const onFootSpeed = Math.hypot(state.moveInput.x, state.moveInput.y) * 2.8;

    if (state.isCharacterView) {
      if (!state.activeClawZoneId) {
        orbitCam.solveAndApply({
          scene,
          camera,
          dt,
          elapsedTime: performance.now() * 0.001,
          targetX: px,
          targetY: py,
          targetZ: pz,
          characterRotY: livePlayerTransform.rotY,
          yaw: state.characterViewYaw,
          pitch: state.characterViewPitch,
          zoom: state.cameraZoom,
          baseDistance: 2.35,
          pivotHeight: 0.92 + closeT * 0.24,
          lookAtHeight: 0.88 + closeT * 0.28,
          shoulderOffset: 0,
          floorDeckY,
          isPortraitInspect: true,
          analyticalWallClip: clipCameraAgainstWalls
        });
        handledByCinematicOrbit = true;
      }
    } else if (state.isSportMirrorMode) {
      // Clear front-facing dressing mirror view of player trying on patterned Sport wear & Pickleball paddle
      const standX = SPORT_MIRROR_STATION.standX;
      const standZ = SPORT_MIRROR_STATION.standZ;
      const mirrorZoom = Math.max(0.55, Math.min(1.08, zoom));
      const orbitYaw = Math.max(-0.85, Math.min(0.85, sm.mirrorYaw));
      const az = SPORT_MIRROR_STATION.standFacingY + orbitYaw;
      const dist = 2.22 * mirrorZoom;
      const targetY = 0.94 + closeT * 0.32;
      const camX = standX + Math.sin(az) * dist;
      const camZ = standZ + Math.cos(az) * dist;
      const camY = Math.max(0.58, Math.min(2.35, 1.32 + sm.mirrorPitch * 1.1));
      desiredPos.set(camX, camY, camZ);
      desiredLookAt.set(standX, targetY, standZ);
    } else if (state.activeSportGymActivity !== 'none') {
      // Full 360° orbitable & zoomable camera framing Treadmill, Spin Bike, or Multi-Gym workout
      const isTreadmill = state.activeSportGymActivity === 'treadmill';
      const isSpinBike = state.activeSportGymActivity === 'spin_bike';
      const st = isTreadmill
        ? SPORT_TREADMILL_STATION
        : isSpinBike
          ? SPORT_SPIN_BIKE_STATION
          : SPORT_GYM_BENCH_STATION;
      const baseYaw = st.rotY + (isTreadmill ? 1.15 : isSpinBike ? 1.25 : 0.72);
      const gymYaw = baseYaw + sm.yaw;
      const gymPitch = Math.max(-0.22, Math.min(0.85, 0.22 + sm.pitch));
      const baseDist = isTreadmill ? 2.55 : isSpinBike ? 2.45 : 2.75;
      const dist = baseDist * Math.max(0.42, Math.min(1.85, zoom));
      const lookY = isTreadmill ? 1.10 : isSpinBike ? 1.06 : 0.96;
      const horiz = Math.cos(gymPitch) * dist;
      const camX = st.x + Math.sin(gymYaw) * horiz;
      const camZ = st.z + Math.cos(gymYaw) * horiz;
      const camY = Math.max(0.45, Math.min(4.2, lookY + Math.sin(gymPitch) * dist));
      desiredPos.set(camX, camY, camZ);
      desiredLookAt.set(st.x, lookY, st.z);
    } else if (state.isMirrorMode && state.mirrorShopId) {
      const shop = getShopConfig(state.mirrorShopId);
      const [sx, , sz] = shop.mirrorStandPosition;
      const [mx, , mz] = shop.mirrorPosition;

      // Generalized 2D normal from mirror surface toward standing customer (supports X-facing and Z-facing mirrors!)
      const rawNx = sx - mx;
      const rawNz = sz - mz;
      const nLen = Math.hypot(rawNx, rawNz) || 1;
      const nx = rawNx / nLen;
      const nz = rawNz / nLen;
      const rightX = -nz;
      const rightZ = nx;

      const mirrorZoom = Math.max(0.50, Math.min(1.06, zoom));
      const clampInFrontOfMirror = (cx: number, cz: number): [number, number] => {
        const dot = (cx - mx) * nx + (cz - mz) * nz;
        const clampedDot = Math.max(0.32, dot);
        const shift = clampedDot - dot;
        return [
          Math.max(-62.2, Math.min(62.2, cx + nx * shift)),
          Math.max(-62.2, Math.min(62.2, cz + nz * shift))
        ];
      };

      if (state.isClearMirrorView) {
        const isBeautyMirror = shop.id === 'beauty';
        const standX = sx + nx * 0.38;
        const standZ = sz + nz * 0.38;
        const clampedOrbitYaw = Math.max(-0.58, Math.min(0.58, sm.mirrorYaw));
        const baseAzimuth = shop.mirrorStandFacingY + clampedOrbitYaw;
        const dist = (isBeautyMirror ? 1.56 : 2.10) * mirrorZoom;

        const targetY = (isBeautyMirror ? 1.32 : 0.98) + closeT * (isBeautyMirror ? 0.22 : 0.47);
        const baseCamOffsetY = (isBeautyMirror ? 1.46 : 1.38) + closeT * 0.08 - targetY;
        const basePitch = Math.atan2(baseCamOffsetY, dist);
        const effPitch = Math.max(-0.34, Math.min(0.62, basePitch + sm.mirrorPitch));
        const horizDist = Math.cos(effPitch) * dist;
        const camY = Math.max(0.42, Math.min(2.65, targetY + Math.sin(effPitch) * dist));
        const [camX, camZ] = clampInFrontOfMirror(
          standX + Math.sin(baseAzimuth) * horizDist,
          standZ + Math.cos(baseAzimuth) * horizDist
        );

        desiredPos.set(camX, camY, camZ);
        desiredLookAt.set(standX, targetY, standZ);
        lightKey = `clear:${shop.id}`;

        if (dirLightRef.current && lastLightKeyRef.current !== lightKey) {
          dirLightRef.current.position.set(
            standX + Math.sin(baseAzimuth) * 1.45,
            4.5,
            standZ + Math.cos(baseAzimuth) * 1.65
          );
          dirLightRef.current.target.position.set(standX, 0.85, standZ);
          dirLightRef.current.target.updateMatrixWorld();
          dirLightRef.current.intensity = 1.02;
          lastLightKeyRef.current = lightKey;
        }
      } else {
        const sideSign = shop.side === 'west' ? 1 : -1;
        const [camX, camZ] = clampInFrontOfMirror(
          sx + nx * 1.32 * mirrorZoom + rightX * sideSign * 1.02 * mirrorZoom,
          sz + nz * 1.32 * mirrorZoom + rightZ * sideSign * 1.02 * mirrorZoom
        );
        desiredPos.set(camX, 1.44, camZ);
        desiredLookAt.set(mx, 1.18 + closeT * 0.16, mz);
      }
    } else if (state.carBoardingState === 'seated') {
      const cx = liveCarState.x;
      const cy = liveCarState.y + liveCarState.chassisLift;
      const cz = liveCarState.z;

      if (Math.abs(liveCarState.speed) > 0.35 && !liveCarState.isCameraDragging) {
        const behindYaw = liveCarState.yaw + Math.PI;
        let diff = behindYaw - sm.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 0.005) {
          sm.yaw += diff * Math.min(1, dt * 2.2);
          if (Math.abs(sm.yaw - state.cameraYaw) > 0.14) {
            useGameStore.setState({ cameraYaw: sm.yaw });
          }
        }
      }

      const shake = liveCarState.impactShake > 0 ? Math.sin(performance.now() * 0.09) * liveCarState.impactShake * 0.35 : 0;

      // Smooth zoom right INSIDE the Hyundai Tucson cabin when zoom < 0.42!
      const rawCabinT = THREE.MathUtils.clamp((0.42 - zoom) / 0.28, 0, 1);
      const cabinT = rawCabinT * rawCabinT * (3 - 2 * rawCabinT);

      const extDist = Math.max(2.1, 5.15 * zoom);
      const effPitch = Math.max(0.06, Math.min(0.68, sm.pitch));
      const horiz = Math.cos(effPitch) * extDist;
      const vert = Math.sin(effPitch) * extDist + 1.25 + closeT * 0.16;

      const rawCamX = Math.max(-82.0, Math.min(62.2, cx + Math.sin(sm.yaw) * horiz));
      const rawCamZ = Math.max(-62.2, Math.min(62.2, cz + Math.cos(sm.yaw) * horiz));
      const [extCamX, extCamZ] = clipCameraAgainstWalls(cx, cy, cz, rawCamX, rawCamZ);
      const extCamY = cy + vert;

      if (cabinT > 0.001) {
        // Interior cockpit orbit/POV around driver & cabin center in car local coordinates
        const sinCar = Math.sin(liveCarState.yaw);
        const cosCar = Math.cos(liveCarState.yaw);
        // Car forward (+Z local) = (sinCar, cosCar); Car left (+X local) = (cosCar, -sinCar)
        const relYaw = sm.yaw - (liveCarState.yaw + Math.PI);
        const orbitR = THREE.MathUtils.lerp(0.62, 0.22, cabinT);
        const localCamX = Math.sin(relYaw) * orbitR * 0.65;
        const localCamZ = -0.34 - Math.cos(relYaw) * orbitR * 0.42;
        const localCamY = 1.26 - (sm.pitch - 0.24) * 0.22;

        const inCamX = cx + localCamX * cosCar + localCamZ * sinCar;
        const inCamZ = cz - localCamX * sinCar + localCamZ * cosCar;
        const inCamY = cy + THREE.MathUtils.clamp(localCamY, 1.05, 1.38);

        // Look forward/around inside cabin (dashboard, steering wheel, seats, rear leather trim)
        const lookDirX = -Math.sin(sm.yaw);
        const lookDirZ = -Math.cos(sm.yaw);
        const inLookX = inCamX + lookDirX * 1.45;
        const inLookZ = inCamZ + lookDirZ * 1.45;
        const inLookY = cy + THREE.MathUtils.clamp(1.16 - (sm.pitch - 0.22) * 0.72, 0.72, 1.48);

        desiredPos.set(
          THREE.MathUtils.lerp(extCamX, inCamX, cabinT) + shake,
          THREE.MathUtils.lerp(extCamY, inCamY, cabinT) + Math.abs(shake) * 0.35,
          THREE.MathUtils.lerp(extCamZ, inCamZ, cabinT) + shake
        );
        desiredLookAt.set(
          THREE.MathUtils.lerp(cx, inLookX, cabinT),
          THREE.MathUtils.lerp(cy + 0.96 + closeT * 0.14, inLookY, cabinT),
          THREE.MathUtils.lerp(cz, inLookZ, cabinT)
        );
      } else {
        desiredPos.set(extCamX + shake, extCamY + Math.abs(shake) * 0.4, extCamZ + shake);
        desiredLookAt.set(cx, cy + 0.96 + closeT * 0.14, cz);
      }
    } else if (state.isRidingScooter) {
      const sx = liveScooterState.x;
      const sy = liveScooterState.y;
      const sz = liveScooterState.z;

      if (Math.abs(liveScooterState.speed) > 0.3 && !liveCarState.isCameraDragging) {
        const behindYaw = liveScooterState.yaw + Math.PI;
        let diff = behindYaw - sm.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 0.005) {
          sm.yaw += diff * Math.min(1, dt * 2.8);
          if (Math.abs(sm.yaw - state.cameraYaw) > 0.14) {
            useGameStore.setState({ cameraYaw: sm.yaw });
          }
        }
      }

      const dist = 3.75 * zoom;
      const effPitch = Math.max(0.08, Math.min(0.65, sm.pitch));
      const horiz = Math.cos(effPitch) * dist;
      const vert = Math.sin(effPitch) * dist + 1.15 + closeT * 0.12;

      const rawCamX = Math.max(-82.0, Math.min(62.2, sx + Math.sin(sm.yaw) * horiz));
      const rawCamZ = Math.max(-62.2, Math.min(62.2, sz + Math.cos(sm.yaw) * horiz));
      const [camX, camZ] = clipCameraAgainstWalls(sx, sy, sz, rawCamX, rawCamZ);

      desiredPos.set(camX, sy + vert, camZ);
      desiredLookAt.set(sx, sy + 1.05 + closeT * 0.12, sz);
    } else if (liveVillaState.activeApartmentCode !== null) {
      // Inside 3D Luxury Villa Apartment (Y = 36.0m): spring-arm collision-safe indoor 3rd-person orbit camera
      const vPosture = liveVillaState.posture;
      const baseDist = vPosture ? 2.15 : 2.32;
      const lookOffsetY =
        vPosture?.kind === 'lying'
          ? 0.66
          : vPosture?.kind === 'sitting'
            ? 0.86
            : 1.08 + closeT * 0.22;
      if (!state.activeClawZoneId) {
        orbitCam.solveAndApply({
          scene,
          camera,
          dt,
          elapsedTime: performance.now() * 0.001,
          targetX: px,
          targetY: py,
          targetZ: pz,
          characterRotY: livePlayerTransform.rotY,
          yaw: state.cameraYaw,
          pitch: THREE.MathUtils.clamp(state.cameraPitch, -0.06, 0.56),
          zoom: THREE.MathUtils.clamp(state.cameraZoom, 0.42, 1.45),
          baseDistance: baseDist,
          pivotHeight: lookOffsetY + 0.12,
          lookAtHeight: lookOffsetY,
          shoulderOffset: vPosture ? 0 : 0.10,
          floorDeckY: 36.0,
          ceilingMaxY: 36.0 + 2.72,
          moveSpeed: onFootSpeed,
          analyticalWallClip: clipCameraAgainstWalls
        });
        handledByCinematicOrbit = true;
      }
    } else if (py > 12.0) {
      // Floor 4 Luxury Penthouse Corridor (Y = 18.2m): spring-arm raycast + corridor bounds
      if (!state.activeClawZoneId) {
        orbitCam.solveAndApply({
          scene,
          camera,
          dt,
          elapsedTime: performance.now() * 0.001,
          targetX: px,
          targetY: py,
          targetZ: pz,
          characterRotY: livePlayerTransform.rotY,
          yaw: state.cameraYaw,
          pitch: THREE.MathUtils.clamp(state.cameraPitch, -0.05, 0.55),
          zoom: THREE.MathUtils.clamp(state.cameraZoom, 0.42, 1.35),
          baseDistance: 2.85,
          pivotHeight: 1.08 + closeT * 0.22,
          lookAtHeight: 1.06 + closeT * 0.22,
          shoulderOffset: 0.11,
          floorDeckY: 18.2,
          ceilingMaxY: 18.2 + 3.05,
          moveSpeed: onFootSpeed,
          analyticalWallClip: (_px, _py, _pz, cx, cz) => {
            const clampedX = Math.max(-23.2, Math.min(18.3, cx));
            const zLim = clampedX > -12.4 ? 2.88 : 4.35;
            return [clampedX, Math.max(-zLim, Math.min(zLim, cz))];
          }
        });
        handledByCinematicOrbit = true;
      }
    } else {
      const isSeatedChair = Boolean(
        state.seatedMassageChairId ||
          state.seatedCafeSeatId ||
          state.seatedBakerySeatId ||
          state.seatedFountainSeatId ||
          state.seatedBbqSeatId ||
          state.seatedArcadeSeatId ||
          state.seatedFishSeatId
      );
      const isInsideApt = Boolean(liveVillaState.activeApartmentCode);
      const inOpenAtriumConcourse =
        !state.isInsideShop && (Math.abs(px) < 13.0 || Math.abs(pz) < 13.0);
      const atriumHeadroom =
        !isSeatedChair && !isInsideApt && inOpenAtriumConcourse && py < 12.0 && Math.abs(px) < 57.0
          ? (1 - closeT) * 0.42
          : 0;

      if (!state.activeClawZoneId) {
        orbitCam.solveAndApply({
          scene,
          camera,
          dt,
          elapsedTime: performance.now() * 0.001,
          targetX: px,
          targetY: py,
          targetZ: pz,
          characterRotY: livePlayerTransform.rotY,
          yaw: state.cameraYaw,
          pitch: state.cameraPitch,
          zoom: state.cameraZoom,
          baseDistance: isSeatedChair ? 2.75 : 3.88,
          pivotHeight: isSeatedChair ? 0.80 + closeT * 0.14 : 1.02 + closeT * 0.26,
          lookAtHeight: isSeatedChair
            ? 0.76 + closeT * 0.14
            : 1.0 + closeT * 0.28 + atriumHeadroom,
          shoulderOffset: isSeatedChair ? 0 : 0.15,
          floorDeckY,
          moveSpeed: onFootSpeed,
          analyticalWallClip: (_px, _py, _pz, cx, cz) =>
            clipCameraAgainstWalls(
              px,
              py,
              pz,
              Math.max(-82.0, Math.min(62.2, cx)),
              Math.max(-62.2, Math.min(62.2, cz))
            )
        });
        handledByCinematicOrbit = true;
      }
    }

    if (lightKey === 'default' && dirLightRef.current) {
      // Corridor / Atrium uses gentle daytime ceiling shadow; inside shops, overhead shop SpotLight takes over shadow casting!
      const wantCorridorShadow = liveShopLightingAtmosphere.shopInteriorBlend < 0.65;
      if (dirLightRef.current.castShadow !== wantCorridorShadow) {
        dirLightRef.current.castShadow = wantCorridorShadow;
      }
      // Follow player/vehicle with a tight texel-snapped shadow frustum (±12m) for crisp shadows & zero swimming!
      const focusX = state.carBoardingState === 'seated' ? liveCarState.x : px;
      const focusY = py;
      const focusZ = state.carBoardingState === 'seated' ? liveCarState.z : pz;
      const snapX = Math.round(focusX * 2) * 0.5;
      const snapY = Math.round(focusY * 2) * 0.5;
      const snapZ = Math.round(focusZ * 2) * 0.5;
      const prev = lastShadowSnapRef.current;
      if (
        lastLightKeyRef.current !== 'default' ||
        snapX !== prev.x ||
        snapY !== prev.y ||
        snapZ !== prev.z
      ) {
        dirLightRef.current.position.set(snapX + 14, snapY + 22, snapZ + 16);
        dirLightRef.current.target.position.set(snapX, snapY, snapZ);
        dirLightRef.current.target.updateMatrixWorld();
        prev.x = snapX;
        prev.y = snapY;
        prev.z = snapZ;
        lastLightKeyRef.current = 'default';
      }
    }

    if (state.activeClawZoneId || handledByCinematicOrbit) {
      return;
    }

    // Subtle cinematic dynamic FOV for vehicle/mirror/gym modes
    if (camera instanceof THREE.PerspectiveCamera) {
      const activeSpeed =
        state.carBoardingState === 'seated'
          ? Math.abs(liveCarState.speed)
          : state.isRidingScooter
            ? Math.abs(liveScooterState.speed)
            : 0;
      const targetFov =
        state.isMirrorMode || state.isSportMirrorMode
          ? 44
          : Math.min(56, 50 + activeSpeed * 0.65);
      if (Math.abs(camera.fov - targetFov) > 0.04) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
        camera.updateProjectionMatrix();
      }
    }

    // Frame-rate independent exponential smoothing for specialized vehicle/mirror/gym modes
    const posLambda = 11;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.x, posLambda, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.y, posLambda, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.z, posLambda, dt);
    currentLookAt.x = THREE.MathUtils.damp(currentLookAt.x, desiredLookAt.x, posLambda, dt);
    currentLookAt.y = THREE.MathUtils.damp(currentLookAt.y, desiredLookAt.y, posLambda, dt);
    currentLookAt.z = THREE.MathUtils.damp(currentLookAt.z, desiredLookAt.z, posLambda, dt);
    camera.lookAt(currentLookAt);
    orbitCam.syncFromCamera(camera, currentLookAt);
  });

  return null;
}

export function AeonMallWorld() {
  const { gl, scene } = useThree();
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const catalog = useGameStore((s) => s.catalog);
  const selectedItemId = useGameStore((s) => s.selectedItemId);
  const selectItem = useGameStore((s) => s.selectItem);
  const setCurrentShopId = useGameStore((s) => s.setCurrentShopId);
  const setShopDrawerOpen = useGameStore((s) => s.setShopDrawerOpen);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const hasConfirmedCharacterSelect = useGameStore((s) => s.hasConfirmedCharacterSelect);
  const mirrorShopId = useGameStore((s) => s.mirrorShopId);
  const shopliftAlarmShopId = useGameStore((s) => s.shopliftAlarmShopId);
  const winMartAlarmActive = useGameStore((s) => s.winMartAlarmActive);
  const activeClawZoneId = useGameStore((s) => s.activeClawZoneId);
  const floorIso = useFloorIsolationState();

  const floorMaps = useMemo(createAtriumFloorMaps, []);
  const outerWallArt = useMemo(() => {
    if (!floorIso.mountLowerMall) return null;
    return {
      north: createOuterMallWallArtTexture('north'),
      south: createOuterMallWallArtTexture('south'),
      east: createOuterMallWallArtTexture('east'),
      west: createOuterMallWallArtTexture('west')
    };
  }, [floorIso.mountLowerMall]);

  useEffect(() => {
    if (!outerWallArt) return;
    return () => {
      outerWallArt.north.dispose();
      outerWallArt.south.dispose();
      outerWallArt.east.dispose();
      outerWallArt.west.dispose();
    };
  }, [outerWallArt]);
  const pmremEnv = useMemo(() => {
    const rawEnv = createRetailEnvironment();
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const envRT = pmremGenerator.fromEquirectangular(rawEnv);
    rawEnv.dispose();
    pmremGenerator.dispose();
    markSharedGpuAsset(envRT.texture);
    return envRT;
  }, [gl]);
  const retailEnvironment = pmremEnv.texture;

  useEffect(() => {
    const maxAniso = Math.min(4, gl.capabilities.getMaxAnisotropy() || 1);
    floorMaps.color.anisotropy = maxAniso;
    floorMaps.surface.anisotropy = maxAniso;
    if (outerWallArt) {
      outerWallArt.north.anisotropy = maxAniso;
      outerWallArt.south.anisotropy = maxAniso;
      outerWallArt.east.anisotropy = maxAniso;
      outerWallArt.west.anisotropy = maxAniso;
    }

    if (!hasConfirmedCharacterSelect) return;
    const prevEnv = scene.environment;
    scene.environment = pmremEnv.texture;
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity =
        floorIso.isInsideVillaApartment ? 0.65 : 0.85;
    }

    return () => {
      if (scene.environment === pmremEnv.texture) {
        scene.environment = prevEnv;
      }
    };
  }, [floorMaps, outerWallArt, pmremEnv, gl, scene, hasConfirmedCharacterSelect, floorIso.isInsideVillaApartment]);

  useEffect(() => {
    return () => {
      floorMaps.color.dispose();
      floorMaps.surface.dispose();
      pmremEnv.dispose();
    };
  }, [floorMaps, pmremEnv]);

  const handleSelectProduct = (item: CatalogItem) => {
    if (useGameStore.getState().carBoardingState !== 'outside') return;
    setCurrentShopId(item.shopId);
    selectItem(item.id);
    setShopDrawerOpen(true);
  };

  const handleActivateMirror = (shopId: ShopZoneConfig['id']) => {
    if (useGameStore.getState().carBoardingState !== 'outside') return;
    const shop = SHOPS_LAYOUT.find((s) => s.id === shopId);
    const [px, , pz] = useGameStore.getState().playerPosition;
    const isNearMirror = shop
      ? Math.hypot(px - shop.mirrorPosition[0], pz - shop.mirrorPosition[2]) <= 2.65 ||
        Math.hypot(px - shop.mirrorStandPosition[0], pz - shop.mirrorStandPosition[2]) <= 1.75
      : false;
    useGameStore
      .getState()
      .setToast(
        isNearMirror
          ? 'Hãy bấm nút "Soi gương" ở góc dưới để vào chế độ soi gương.'
          : 'Hãy đi lại gần gương và bấm nút "Soi gương" để ngắm dáng.'
      );
  };

  const worldGroupRef = useRef<THREE.Group | null>(null);

  // Progressive scene auditor: calibrates real-image walls (sRGB, mipmaps, aniso<=4, bump/roughness),
  // enables frustum culling on static props, disables ShadowMaps globally, and sets envMapIntensity = 0.85!
  useEffect(() => {
    if (!hasConfirmedCharacterSelect) return;
    const sweep = () => {
      polishMallArchitectureSubtree(worldGroupRef.current);
    };
    sweep();
    const timer = window.setInterval(sweep, 1800);
    return () => window.clearInterval(timer);
  }, [hasConfirmedCharacterSelect]);

  return (
    <group ref={worldGroupRef} name="aeonMallWorld">
      {/* 7-Zone Dynamic Cinematic Lighting, THREE.FogExp2 & Zone 4 Cafe/BBQ Steam */}
      <ZoneLightingController
        hasConfirmedCharacterSelect={hasConfirmedCharacterSelect}
        isInsideVillaApartment={floorIso.isInsideVillaApartment}
        hemiLightRef={hemiLightRef}
        keyLightRef={dirLightRef}
        rimLightRef={rimLightRef}
      />

      {/* Gentle Daytime Corridor Rig + Dynamic Local Shop Handoff driven by ZoneLightingController */}
      <hemisphereLight
        ref={hemiLightRef}
        args={['#f2f8ff', '#cf9652', 0.92]}
      />
      <directionalLight
        ref={dirLightRef}
        position={[14, 22, 16]}
        intensity={0.86}
        color="#fffaf0"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={48}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={3.4}
      />
      <directionalLight
        ref={rimLightRef}
        position={[-18, 17, -20]}
        intensity={0.42}
        color="#cde6ff"
      />

      {/* Cinematic Shop Interior Ceiling Spotlights, Golden Pendant Lamps, Shelf Lights, Feathered Volumetric Domes & Real-Time Shadows */}
      {floorIso.mountFloor1Details && <MallCinematicShopLighting />}

      {/* Camera Controller + Centralized 20m/Floor/Behind-Back Streaming LOD Director + GLB VRAM Budget Pump */}
      <MallCameraRig dirLightRef={dirLightRef} />
      <MallLodDirector />
      {floorIso.mountLowerMall && <LodVramBudgetPump />}

      {/* When stepped out on Floor 4 Corridor (Lower Mall unmounted): keep ONLY the Glass Elevator shaft/cabins! */}
      {!floorIso.mountLowerMall && floorIso.mountElevatorShaft && <PanoramicGlassElevator />}

      {/* ========================================================================
          FLOOR 1 & FLOOR 2 LOWER MALL WORLD (Unmounted & VRAM-purged on Floor 4!)
         ======================================================================== */}
      {floorIso.mountLowerMall && (
        <>
          {/* Outer Perimeter Boulevard Pre-Baked 3-Tier LOD .GLB Props (Floor 1 only!) */}
          {floorIso.mountFloor1Details && (
            <group name="mall-perimeter-streamed-lod-props">
        {/* North Perimeter Wall Promenade (Z = -61.65, clear of North Exit X ∈ [-6, +6]) */}
        {([-46, -24, 24, 46] as const).map((x) => (
          <StreamedLodAsset
            key={`north-planter-${x}`}
            assetId="shared/planter"
            position={[x, 0, -61.65]}
            nearDist={18.0}
            midDist={34.0}
            evictDist={64.0}
          />
        ))}
        {([-35, 35] as const).map((x) => (
          <group key={`north-lounge-${x}`} position={[x, 0, -61.4]}>
            <StreamedLodAsset assetId="shared/signboard" position={[-2.2, 0, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
            <StreamedLodAsset assetId="shared/table" position={[0, 0, 0.25]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
            <StreamedLodAsset assetId="shared/chair" position={[-1.05, 0, 0.25]} rotation={[0, Math.PI / 2, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
            <StreamedLodAsset assetId="shared/chair" position={[1.05, 0, 0.25]} rotation={[0, -Math.PI / 2, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
            <StreamedLodAsset assetId="shared/picture_frame" position={[2.4, 0, -0.2]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
          </group>
        ))}

        {/* South Perimeter Wall Promenade (Z = +61.65, clear of South Exit X ∈ [-6, +6]) */}
        {([-46, -24, 24, 46] as const).map((x) => (
          <StreamedLodAsset
            key={`south-planter-${x}`}
            assetId="shared/planter"
            position={[x, 0, 61.65]}
            nearDist={18.0}
            midDist={34.0}
            evictDist={64.0}
          />
        ))}
        {([-35, 35] as const).map((x) => (
          <group key={`south-lounge-${x}`} position={[x, 0, 61.4]} rotation={[0, Math.PI, 0]}>
            <StreamedLodAsset assetId="shared/signboard" position={[-2.2, 0, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
            <StreamedLodAsset assetId="shared/table" position={[0, 0, 0.25]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
            <StreamedLodAsset assetId="shared/chair" position={[-1.05, 0, 0.25]} rotation={[0, Math.PI / 2, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
            <StreamedLodAsset assetId="shared/chair" position={[1.05, 0, 0.25]} rotation={[0, -Math.PI / 2, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
            <StreamedLodAsset assetId="shared/picture_frame" position={[2.4, 0, -0.2]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
          </group>
        ))}

        {/* East Perimeter Wall Promenade (X = +61.65) */}
        {([-42, -18, 18, 42] as const).map((z) => (
          <StreamedLodAsset
            key={`east-planter-${z}`}
            assetId="shared/planter"
            position={[61.65, 0, z]}
            nearDist={18.0}
            midDist={34.0}
            evictDist={64.0}
          />
        ))}
        <StreamedLodAsset assetId="shared/partition" position={[61.55, 0, -30]} rotation={[0, -Math.PI / 2, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
        <StreamedLodAsset assetId="shared/partition" position={[61.55, 0, 30]} rotation={[0, -Math.PI / 2, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />

        {/* West Perimeter Wall Promenade (X = -61.65, clear of West Main Entrance Z ∈ [-9, +9]) */}
        {([-44, -22, 22, 44] as const).map((z) => (
          <StreamedLodAsset
            key={`west-planter-${z}`}
            assetId="shared/planter"
            position={[-61.65, 0, z]}
            nearDist={18.0}
            midDist={34.0}
            evictDist={64.0}
          />
        ))}
        <StreamedLodAsset assetId="shared/signboard" position={[-61.5, 0, -14.5]} rotation={[0, Math.PI / 2, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
        <StreamedLodAsset assetId="shared/signboard" position={[-61.5, 0, 14.5]} rotation={[0, Math.PI / 2, 0]} nearDist={18.0} midDist={34.0} evictDist={64.0} />
            </group>
          )}

      {/* Main Satin-Polished Terrazzo-Calacatta 128m x 128m Ground Floor Surface (256x256 PMREM @ envMapIntensity: 0.85, zero SSR!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[128, 128]} />
        <meshPhysicalMaterial
          map={floorMaps.color}
          roughnessMap={floorMaps.surface}
          bumpMap={floorMaps.surface}
          bumpScale={0.010}
          roughness={0.28}
          metalness={0.04}
          clearcoat={0.48}
          clearcoatRoughness={0.20}
          envMap={retailEnvironment}
          envMapIntensity={0.85}
        />
      </mesh>

      <AtriumArchitecture env={retailEnvironment} isActiveZone={true} />

      {/* ========================================================================
          126m × 126m OUTER PERIMETER WALLS (Baked once to local IndexedDB static 3D cache)
          West Wall (X = -63.05) features the 9.3m Grand Entrance Portal
         ======================================================================== */}
      <StaticBakedModelGroup cacheKey="mall-outer-perimeter-walls-v2">
        {/* North Wall (Z = -63.05) split around Wide North Exterior Glass Exit Portal (X ∈ [-6.0, +6.0]) */}
        <mesh position={[-34.625, 8.25, -63.05]} receiveShadow>
          <boxGeometry args={[57.25, 16.5, 0.38]} />
          <meshStandardMaterial color="#f5f1f6" roughness={0.44} envMapIntensity={0.34} />
        </mesh>
        <mesh position={[34.625, 8.25, -63.05]} receiveShadow>
          <boxGeometry args={[57.25, 16.5, 0.38]} />
          <meshStandardMaterial color="#f5f1f6" roughness={0.44} envMapIntensity={0.34} />
        </mesh>
        <mesh position={[0, 10.375, -63.05]} receiveShadow>
          <boxGeometry args={[12.08, 12.25, 0.38]} />
          <meshStandardMaterial color="#f4efe8" roughness={0.46} envMapIntensity={0.32} />
        </mesh>

        {/* South Wall (Z = +63.05) split around Wide South Exterior Glass Exit Portal (X ∈ [-6.0, +6.0]) */}
        <mesh position={[-34.625, 8.25, 63.05]} receiveShadow>
          <boxGeometry args={[57.25, 16.5, 0.38]} />
          <meshStandardMaterial color="#f5f1f6" roughness={0.44} envMapIntensity={0.34} />
        </mesh>
        <mesh position={[34.625, 8.25, 63.05]} receiveShadow>
          <boxGeometry args={[57.25, 16.5, 0.38]} />
          <meshStandardMaterial color="#f5f1f6" roughness={0.44} envMapIntensity={0.34} />
        </mesh>
        <mesh position={[0, 10.375, 63.05]} receiveShadow>
          <boxGeometry args={[12.08, 12.25, 0.38]} />
          <meshStandardMaterial color="#f4efe8" roughness={0.46} envMapIntensity={0.32} />
        </mesh>

        {/* East Wall (X = +63.05) */}
        <mesh position={[63.05, 8.25, 0]} receiveShadow>
          <boxGeometry args={[0.38, 16.5, 126.5]} />
          <meshStandardMaterial color="#f5f1f6" roughness={0.44} envMapIntensity={0.34} />
        </mesh>

        {/* West Wall (X = -63.05) split around Cửa chính (Z ∈ [-4.65, +4.65]) */}
        <mesh position={[-63.05, 8.25, -33.92]} receiveShadow>
          <boxGeometry args={[0.38, 16.5, 58.55]} />
          <meshStandardMaterial color="#f5f1f6" roughness={0.44} envMapIntensity={0.34} />
        </mesh>
        <mesh position={[-63.05, 8.25, 33.92]} receiveShadow>
          <boxGeometry args={[0.38, 16.5, 58.55]} />
          <meshStandardMaterial color="#f5f1f6" roughness={0.44} envMapIntensity={0.34} />
        </mesh>
        {/* Solid Upper Wall Header directly above West Glass Entrance Doors (Y = 3.76..16.5m) */}
        <mesh position={[-63.05, 10.13, 0]} receiveShadow>
          <boxGeometry args={[0.38, 12.74, 9.40]} />
          <meshStandardMaterial color="#f4efe8" roughness={0.46} envMapIntensity={0.32} />
        </mesh>
      </StaticBakedModelGroup>

      {/* Wide North & South Exterior Glass Exit Doors — Bright Metallic-Grey Steel Frames */}
      {(
        [
          { key: 'north-exit', z: -63.02, dir: -1, rotY: 0, label: 'LỐI RA SẢNH BẮC · NORTH EXIT' },
          { key: 'south-exit', z: 63.02, dir: 1, rotY: Math.PI, label: 'LỐI RA SẢNH NAM · SOUTH EXIT' }
        ] as const
      ).map((ex) => (
        <group key={ex.key} position={[0, 0, ex.z]} rotation={[0, ex.rotY, 0]} name={ex.key}>
          <mesh position={[-5.96, 2.125, 0]}>
            <boxGeometry args={[0.18, 4.25, 0.42]} />
            <meshStandardMaterial color="#b8c2ce" roughness={0.22} metalness={0.84} />
          </mesh>
          <mesh position={[5.96, 2.125, 0]}>
            <boxGeometry args={[0.18, 4.25, 0.42]} />
            <meshStandardMaterial color="#b8c2ce" roughness={0.22} metalness={0.84} />
          </mesh>
          <mesh position={[0, 4.20, 0]}>
            <boxGeometry args={[12.10, 0.16, 0.44]} />
            <meshStandardMaterial color="#b8c2ce" roughness={0.22} metalness={0.84} />
          </mesh>
          <mesh position={[0, 3.05, 0]}>
            <boxGeometry args={[11.88, 0.14, 0.32]} />
            <meshStandardMaterial color="#c0cad6" roughness={0.22} metalness={0.84} />
          </mesh>
          {([-3.10, 0, 3.10] as const).map((mx) => (
            <mesh key={`mull-${mx}`} position={[mx, 2.125, 0]}>
              <boxGeometry args={[0.11, 4.18, 0.24]} />
              <meshStandardMaterial color="#c0cad6" roughness={0.22} metalness={0.84} />
            </mesh>
          ))}
          <mesh position={[0, 3.62, 0]} userData={{ occlusionExempt: true }}>
            <boxGeometry args={[11.82, 1.04, 0.04]} />
            <meshPhysicalMaterial
              color="#d8eefc"
              roughness={0.08}
              metalness={0.05}
              transparent
              opacity={0.30}
              depthWrite={false}
            />
          </mesh>
          {([-4.52, -1.55, 1.55, 4.52] as const).map((gx, gi) => (
            <group key={`door-leaf-${gi}`} position={[gx, 0, gi === 1 || gi === 2 ? 0.05 : -0.02]}>
              <mesh position={[0, 1.52, 0]} userData={{ occlusionExempt: true }}>
                <boxGeometry args={[2.92, 2.94, 0.045]} />
                <meshPhysicalMaterial
                  color="#daf0fe"
                  roughness={0.06}
                  metalness={0.06}
                  transparent
                  opacity={0.26}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[0, 0.09, 0]}>
                <boxGeometry args={[2.94, 0.18, 0.08]} />
                <meshStandardMaterial color="#c0cad6" roughness={0.24} metalness={0.84} />
              </mesh>
              <mesh position={[0, 1.12, 0.03]}>
                <boxGeometry args={[2.86, 0.06, 0.015]} />
                <meshStandardMaterial color="#edf4fb" roughness={0.38} transparent opacity={0.75} />
              </mesh>
              {(gi === 1 || gi === 2) && (
                <mesh position={[gi === 1 ? 1.12 : -1.12, 1.12, 0.09]}>
                  <cylinderGeometry args={[0.022, 0.022, 0.72, 10]} />
                  <meshStandardMaterial color="#e5ecf4" roughness={0.18} metalness={0.92} />
                </mesh>
              )}
            </group>
          ))}
          <group position={[0, 3.62, 0.24]}>
            <mesh>
              <boxGeometry args={[4.40, 0.56, 0.10]} />
              <meshStandardMaterial color="#0f5c39" emissive="#127a4b" emissiveIntensity={0.75} roughness={0.28} />
            </mesh>
            <Text
              position={[0, 0, 0.06]}
              fontSize={0.21}
              fontWeight={700}
              color="#ffffff"
              anchorX="center"
              anchorY="middle"
            >
              {ex.label}
            </Text>
          </group>
          <mesh position={[0, 3.92, -1.65]}>
            <boxGeometry args={[12.8, 0.12, 3.2]} />
            <meshStandardMaterial color="#b8c2ce" roughness={0.22} metalness={0.84} />
          </mesh>
          <mesh position={[0, -0.02, -5.8]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[26, 11.6]} />
            <meshStandardMaterial color="#d8d4cb" roughness={0.86} />
          </mesh>
          <mesh position={[0, 4.8, -11.4]}>
            <planeGeometry args={[30, 10.2]} />
            <meshBasicMaterial color="#cde7f8" />
          </mesh>
          {/* Exterior landscaped shrub border visible through glass */}
          {([-6.8, -4.6, 4.6, 6.8] as const).map((bx) => (
            <group key={`ext-bush-${bx}`} position={[bx, 0, -5.2]}>
              <mesh position={[0, 0.55, 0]}>
                <sphereGeometry args={[0.72, 12, 10]} />
                <meshStandardMaterial color="#437d44" roughness={0.84} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {/* ========================================================================
          ARTISTIC OUTER PERIMETER WALL SUPERGRAPHICS (20m Directional + Floor-Aware LOD)
         ======================================================================== */}
      {outerWallArt && (
      <group name="outer-mall-supergraphics">
        {/* North Perimeter Wall inner face (Z = -62.83, facing +Z) */}
        <OuterWallSupergraphicPanel
          position={[-34.5, 2.75, -62.83]}
          width={54.0}
          height={4.35}
          bounds={{ minX: -61.5, maxX: -7.5, minZ: -63.2, maxZ: -62.4 }}
          floor={1}
          map={outerWallArt.north}
        />
        <OuterWallSupergraphicPanel
          position={[34.5, 2.75, -62.83]}
          width={54.0}
          height={4.35}
          bounds={{ minX: 7.5, maxX: 61.5, minZ: -63.2, maxZ: -62.4 }}
          floor={1}
          map={outerWallArt.east}
        />
        <OuterWallSupergraphicPanel
          position={[0, 10.8, -62.83]}
          width={122.0}
          height={8.6}
          bounds={{ minX: -61.0, maxX: 61.0, minZ: -63.2, maxZ: -62.4 }}
          floor={2}
          map={outerWallArt.north}
          roughness={0.56}
        />

        {/* South Perimeter Wall inner face (Z = +62.83, facing -Z) */}
        <OuterWallSupergraphicPanel
          position={[-34.5, 2.75, 62.83]}
          rotation={[0, Math.PI, 0]}
          width={54.0}
          height={4.35}
          bounds={{ minX: -61.5, maxX: -7.5, minZ: 62.4, maxZ: 63.2 }}
          floor={1}
          map={outerWallArt.south}
        />
        <OuterWallSupergraphicPanel
          position={[34.5, 2.75, 62.83]}
          rotation={[0, Math.PI, 0]}
          width={54.0}
          height={4.35}
          bounds={{ minX: 7.5, maxX: 61.5, minZ: 62.4, maxZ: 63.2 }}
          floor={1}
          map={outerWallArt.west}
        />
        <OuterWallSupergraphicPanel
          position={[0, 10.8, 62.83]}
          rotation={[0, Math.PI, 0]}
          width={122.0}
          height={8.6}
          bounds={{ minX: -61.0, maxX: 61.0, minZ: 62.4, maxZ: 63.2 }}
          floor={2}
          map={outerWallArt.south}
          roughness={0.56}
        />

        {/* East Perimeter Wall inner face (X = +62.83, facing -X) */}
        <OuterWallSupergraphicPanel
          position={[62.83, 2.75, -36.5]}
          rotation={[0, -Math.PI / 2, 0]}
          width={50.0}
          height={4.35}
          bounds={{ minX: 62.4, maxX: 63.2, minZ: -61.5, maxZ: -11.5 }}
          floor={1}
          map={outerWallArt.east}
        />
        <OuterWallSupergraphicPanel
          position={[62.83, 2.75, 36.5]}
          rotation={[0, -Math.PI / 2, 0]}
          width={50.0}
          height={4.35}
          bounds={{ minX: 62.4, maxX: 63.2, minZ: 11.5, maxZ: 61.5 }}
          floor={1}
          map={outerWallArt.north}
        />
        <OuterWallSupergraphicPanel
          position={[62.83, 10.8, 0]}
          rotation={[0, -Math.PI / 2, 0]}
          width={122.0}
          height={8.6}
          bounds={{ minX: 62.4, maxX: 63.2, minZ: -61.0, maxZ: 61.0 }}
          floor={2}
          map={outerWallArt.east}
          roughness={0.56}
        />

        {/* West Perimeter Wall inner face (X = -62.83, facing +X, split around Cửa chính & massage poster) */}
        <OuterWallSupergraphicPanel
          position={[-62.83, 2.75, -44.0]}
          rotation={[0, Math.PI / 2, 0]}
          width={34.0}
          height={4.35}
          bounds={{ minX: -63.2, maxX: -62.4, minZ: -61.0, maxZ: -27.0 }}
          floor={1}
          map={outerWallArt.west}
        />
        <OuterWallSupergraphicPanel
          position={[-62.83, 2.75, 42.5]}
          rotation={[0, Math.PI / 2, 0]}
          width={38.0}
          height={4.35}
          bounds={{ minX: -63.2, maxX: -62.4, minZ: 23.5, maxZ: 61.5 }}
          floor={1}
          map={outerWallArt.south}
        />
        <OuterWallSupergraphicPanel
          position={[-62.83, 10.8, 0]}
          rotation={[0, Math.PI / 2, 0]}
          width={122.0}
          height={8.6}
          bounds={{ minX: -63.2, maxX: -62.4, minZ: -61.0, maxZ: 61.0 }}
          floor={2}
          map={outerWallArt.west}
          roughness={0.56}
        />
      </group>
      )}

      {/* Luxury Transparent Thick-Glass Main Entrance & Outdoor Plaza/Highway rotated West (-X) */}
      {floorIso.mountFloor1Details && (
        <group position={[-52.9, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <LuxuryGlassMainEntranceAndExterior env={retailEnvironment} />
        </group>
      )}

      {/* Grand Entrance Official AEON Chasing-LED Signboard above West Entrance (double-sided inside & outside) */}
      <AeonMallChasingLedSign
        position={[-62.72, 4.78, 0]}
        rotation={[0, Math.PI / 2, 0]}
        width={9.24}
        height={1.22}
        depth={0.18}
        doubleSided
      />

      {/* Circular 15m x 15m "Sport - Thể thao" Pavilion centered in North Main Entrance Hall (0, -45.5) */}
      {floorIso.mountFloor1Details && <SportPavilionShop />}
      <SpatialHitchMonitor />

      {/* ========================================================================
          Ô 13, 14 — SIÊU THỊ WINMART (6 Independent Spatial Sub-Chunks with
          1-Draw-Call Merged Code Blockout Proxies + Predictive Time-Sliced Hot-Swap!)
         ======================================================================== */}
      {floorIso.mountFloor1Details && (
        <group name="winmart-supermarket-stream">
          <group
            position={[BLUEPRINT_TRANSFORMS.winmart.tx, 0, BLUEPRINT_TRANSFORMS.winmart.tz]}
            rotation={[0, BLUEPRINT_TRANSFORMS.winmart.ry, 0]}
            scale={[BLUEPRINT_TRANSFORMS.winmart.sx, 1, BLUEPRINT_TRANSFORMS.winmart.sz]}
          >
            <group position={[BLUEPRINT_TRANSFORMS.winmart.ox, 0, BLUEPRINT_TRANSFORMS.winmart.oz]}>
              <WinMartSupermarketExpansion
                env={retailEnvironment}
                forceFullDetail={winMartAlarmActive}
              />
            </group>
          </group>
          <WinMartAlarmBeacons />
        </group>
      )}

      {/* ========================================================================
          RELOCATED EXISTING SHOPS MAPPED TO EXACT BLUEPRINT SLOTS
          (<=20m progressive detail streaming, instant full detail inside, behind-player VRAM release)
         ======================================================================== */}
      {SHOPS_LAYOUT.map((shop) => {
        const shopItems = (catalog?.items ?? []).filter((item) => item.shopId === shop.id);

        const isUniqlo = shop.id === 'clothing';
        const isCanifa = shop.id === 'canifa';
        const isBeauty = shop.id === 'beauty';
        const isHighlands = shop.id === 'accessories';
        const isVascara = shop.id === 'shoes';
        const isJewelryWatch = shop.id === 'sports';
        const keepShopForced =
          (isMirrorMode && mirrorShopId === shop.id) || shopliftAlarmShopId === shop.id;

        if (isBeauty) {
          return (
            <ShopZoneStreamGroup
              key={shop.id}
              name="shop-o11-beauty-salon"
              bounds={shop.bounds}
              floor={1}
              forceFullDetail={keepShopForced}
              basicShell={<DistantBasicShopShell shop={shop} />}
            >
              <group position={[SHOP_SHIFT.westColDx, 0, SHOP_SHIFT.southRowDz]}>
                <BeautySalonInterior onActivateMirror={() => handleActivateMirror('beauty')} />
              </group>
              <ShopAlarmBeacons shop={shop} />
              <FullLengthMirror
                shop={shop}
                env={retailEnvironment}
                onActivateMirror={handleActivateMirror}
              />
            </ShopZoneStreamGroup>
          );
        }

        if (isCanifa) {
          return (
            <ShopZoneStreamGroup
              key={shop.id}
              name="shop-o10-canifa"
              bounds={shop.bounds}
              floor={1}
              forceFullDetail={keepShopForced}
              basicShell={<DistantBasicShopShell shop={shop} />}
            >
              <CanifaStoreInterior env={retailEnvironment} />
              <ShopAlarmBeacons shop={shop} />
              <FullLengthMirror
                shop={shop}
                env={retailEnvironment}
                onActivateMirror={handleActivateMirror}
              />
            </ShopZoneStreamGroup>
          );
        }

        if (isHighlands) {
          return (
            <ShopZoneStreamGroup
              key={shop.id}
              name="shop-highlands-coffee"
              bounds={shop.bounds}
              floor={1}
              forceFullDetail={keepShopForced}
              basicShell={<DistantBasicShopShell shop={shop} />}
            >
              <HighlandsDetailedInterior env={retailEnvironment} />
            </ShopZoneStreamGroup>
          );
        }

        if (isVascara) {
          return (
            <ShopZoneStreamGroup
              key={shop.id}
              name="shop-giay-dep-tui-xach"
              bounds={shop.bounds}
              floor={1}
              forceFullDetail={keepShopForced}
              basicShell={<DistantBasicShopShell shop={shop} />}
            >
              <group position={[0, 0, SHOP_SHIFT.southRowDz]}>
                <VascaraBoutiqueInterior
                  shop={shop}
                  env={retailEnvironment}
                  shopItems={shopItems}
                  selectedItemId={selectedItemId}
                  onSelectProduct={handleSelectProduct}
                />
              </group>
              <ShopAlarmBeacons shop={shop} />
              <FullLengthMirror
                shop={shop}
                env={retailEnvironment}
                onActivateMirror={handleActivateMirror}
              />
            </ShopZoneStreamGroup>
          );
        }

        if (isJewelryWatch) {
          return (
            <ShopZoneStreamGroup
              key={shop.id}
              name="shop-jewelry-watch"
              bounds={shop.bounds}
              floor={1}
              forceFullDetail={keepShopForced}
              basicShell={<DistantBasicShopShell shop={shop} />}
            >
              <group position={[SHOP_SHIFT.eastColDx, 0, 0]}>
                <KimDungJewelryBoutiqueInterior
                  shop={shop}
                  shopItems={shopItems}
                  selectedItemId={selectedItemId}
                  onSelectProduct={handleSelectProduct}
                />
              </group>
              <ShopAlarmBeacons shop={shop} />
            </ShopZoneStreamGroup>
          );
        }

        const tUniqlo = BLUEPRINT_TRANSFORMS.uniqlo;
        return (
          <ShopZoneStreamGroup
            key={shop.id}
            name={`shop-${shop.id}`}
            bounds={shop.bounds}
            floor={1}
            forceFullDetail={keepShopForced}
            basicShell={<DistantBasicShopShell shop={shop} />}
          >
            <ShopAlarmBeacons shop={shop} />
            {isUniqlo ? (
              <group
                position={[tUniqlo.tx, 0, tUniqlo.tz]}
                rotation={[0, tUniqlo.ry, 0]}
                scale={[tUniqlo.sx, 1, tUniqlo.sz]}
              >
                <group position={[tUniqlo.ox, 0, tUniqlo.oz]}>
                  <Suspense fallback={null}>
                    <UniqloStoreInterior shop={shop} env={retailEnvironment} />
                  </Suspense>
                </group>
              </group>
            ) : null}

            <ShopWallDecor shop={shop} />

            {shopItems.map((item, idx) => {
              const pos = shop.shelfPositions[idx];
              if (!pos) return null;
              return (
                <DetailedDisplayProduct
                  key={item.id}
                  item={item}
                  shop={shop}
                  position={pos}
                  rotationY={getDisplayRotationForShelf(shop, pos, idx)}
                  isSelected={selectedItemId === item.id}
                  onSelect={handleSelectProduct}
                />
              );
            })}

            <FullLengthMirror
              shop={shop}
              env={retailEnvironment}
              onActivateMirror={handleActivateMirror}
            />

            <CheckoutCounter shop={shop} />
          </ShopZoneStreamGroup>
        );
      })}
      {floorIso.mountFloor1Details && <HallSecurityGuards />}
      {/* Mercedes Showroom Vehicle (XE_Mec.glb) placed cleanly near Hyundai Tucson */}
      {floorIso.mountFloor1Details && (
        <group name="mercedes-showroom-near-tucson" position={[-35.5, 0, 6.6]} rotation={[0, Math.PI * 0.44, 0]}>
          <mesh position={[0, 0.015, 0]} receiveShadow>
            <boxGeometry args={[3.1, 0.03, 5.4]} />
            <meshStandardMaterial color="#1e293b" roughness={0.42} metalness={0.28} />
          </mesh>
          <NormalizedGlbProp url="/models/shops/showroom/XE_Mec.glb" position={[0, 0.03, 0]} />
        </group>
      )}
      {/* Giant Festive Christmas Tree (HOT_CayThong1.glb) in the open concourse between Canifa & WinMart */}
      {floorIso.mountFloor1Details && (
        <group name="mall-concourse-christmas-tree" position={[0, 0, 21.5]}>
          <NormalizedGlbProp url="/models/shops/khuvuc/HOT_CayThong1.glb" />
          <pointLight position={[0, 3.2, 0]} color="#fde68a" intensity={2.2} distance={10} />
        </group>
      )}
      {/* Floor 2 Lazy-Loaded Phoenix, Helicopter, 2 LinhCS Guards & AK-47 Combat/Flight Layer */}
      <Floor2SkyAndGuards />
        </>
      )}

      {/* ========================================================================
          FLOOR 4 LUXURY RESIDENCES CORRIDOR & VILLA APARTMENTS (Active on Floor 4 only!)
         ======================================================================== */}
      {floorIso.mountFloor4Corridor && <Floor4LuxuryResidences />}
      {(floorIso.committedFloor === 4 || floorIso.isInsideVillaApartment) && (
        <VillaApartmentStage3D />
      )}
      {activeClawZoneId && <ClawArcadeMultiViewRenderer />}
    </group>
  );
}
