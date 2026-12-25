import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { mallTexture } from './AtriumArchitecture';
import {
  createArchitecturalPlasterMaps,
  createRetailTileMaps,
  createRetailWoodMaps,
  RetailCeilingDownlightGrid,
  SoftContactShadow,
  useRetailLightingAlphaTextures
} from './ShopLightingAndMaterials';
import {
  ATRIUM_SHIFT_X,
  ATRIUM_SHIFT_Z,
  BLUEPRINT_TRANSFORMS,
  transformLocalBox
} from './mallLayout';
import {
  getLightSoftPatternWallTexture,
  getSharedPhotoTexture,
  PHOTO_ASSETS
} from './mallTextures';
import { liveCarState } from './carState';
import { liveScooterState } from './vinfastState';
import { WINMART_CART_BAY } from './cafeState';
import {
  liveLodCameraState,
  SpatialChunkStreamGroup,
  useActiveMallFloor
} from './MallLodEngine';
import {
  getMergedWinMartChunkBlockoutGeometry,
  getSharedBlockoutProxyMaterial,
  type WinMartChunkId
} from './proceduralBlockoutProxies';
import { soundManager } from '../audio/soundManager';
import { KnockableShopFixture } from './KnockableShopFixture';
import { BlenderVrmNpcModel } from './BlenderVrmNpcModel';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { OutdoorPlazaHighwayAndSquare } from './OutdoorPlazaAndHighway';
import { WINMART_CHECKOUT_MAIN } from './winmartState';
import {
  WinMartCurvedMeatDeliCounter,
  WinMartDetailedDryGondola,
  WinMartInteractiveCheckoutLane,
  WinMartPromoFestiveIsland,
  WinMartRollingBasket3D,
  WinMartSilverMeshCart3D,
  WinMartSixDoorGlassCooler,
  WinMartVeggieIslandStall,
  WinMartWallChilledShowcase,
  WinMartWovenFruitMarketStall
} from './WinMartDetailedFixtures';

/* ============================================================================
   1. HALF-OPEN THICK-GLASS MAIN ENTRANCE DOORS + WIDE BRICK PLAZA, HIGHWAY & SQUARE
   ============================================================================ */

const SHARD_COUNT = 96;
const _shardDummy = new THREE.Object3D();

interface GlassShardParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  sx: number;
  sy: number;
  sz: number;
  bounces: number;
  settled: boolean;
}

/**
 * 96 cascading 3D glittering tempered glass shards erupting, tumbling, bouncing off the marble
 * entrance floor, and settling scattered across the threshold when the Tucson smashes the main doors!
 */
function ShatteredGlassCascade({
  env,
  impactX,
  impactSpeed
}: {
  env: THREE.Texture;
  impactX: number;
  impactSpeed: number;
}) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);

  const shards = useMemo<GlassShardParticle[]>(() => {
    const arr: GlassShardParticle[] = [];
    const burstScale = THREE.MathUtils.clamp(impactSpeed * 0.45 + 1.15, 1.2, 3.2);
    for (let i = 0; i < SHARD_COUNT; i++) {
      // Deterministic pseudo-random distribution across the shattered door & sidelight span
      const s1 = Math.sin(i * 127.1 + 1.3) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 311.7 + 4.7) * 43758.5453;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 74.9 + 8.1) * 43758.5453;
      const r3 = s3 - Math.floor(s3);
      const s4 = Math.sin(i * 269.5 + 2.9) * 43758.5453;
      const r4 = s4 - Math.floor(s4);

      const spreadX = (r1 - 0.5) * 6.8;
      const startX = THREE.MathUtils.clamp(impactX * 0.45 + spreadX * 0.72, -4.3, 4.3);
      const startY = 0.25 + r2 * 2.95;
      const startZ = (r3 - 0.5) * 0.26;
      const outwardSign = r4 > 0.38 ? -1 : 1; // Most shards burst outward onto plaza + some scatter inside atrium!

      arr.push({
        x: startX,
        y: startY,
        z: startZ,
        vx: (startX - impactX) * (0.45 + r3 * 0.65) + (r4 - 0.5) * 2.2,
        vy: 0.4 + r2 * 2.6,
        vz: outwardSign * (1.2 + r1 * 2.8) * burstScale,
        rx: r1 * Math.PI * 2,
        ry: r2 * Math.PI * 2,
        rz: r3 * Math.PI * 2,
        vrx: (r1 - 0.5) * 14,
        vry: (r2 - 0.5) * 14,
        vrz: (r3 - 0.5) * 14,
        sx: 0.065 + r4 * 0.145,
        sy: 0.055 + r1 * 0.135,
        sz: 0.014 + r3 * 0.016,
        bounces: 0,
        settled: false
      });
    }
    return arr;
  }, [impactX, impactSpeed]);

  useFrame((_, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(rawDelta, 0.045);
    let anyMoved = false;

    for (let i = 0; i < SHARD_COUNT; i++) {
      const p = shards[i];
      if (!p.settled) {
        anyMoved = true;
        p.vy -= 11.8 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;
        p.rz += p.vrz * dt;

        if (p.y <= 0.018) {
          p.y = 0.018;
          if (p.bounces < 2 && Math.abs(p.vy) > 0.85) {
            p.vy = Math.abs(p.vy) * 0.34;
            p.vx *= 0.58;
            p.vz *= 0.58;
            p.vrx *= 0.55;
            p.vry *= 0.55;
            p.vrz *= 0.55;
            p.bounces += 1;
          } else {
            p.vy = 0;
            p.vx = 0;
            p.vz = 0;
            p.rx = Math.PI * 0.5;
            p.rz = 0;
            p.settled = true;
          }
        }
      }

      _shardDummy.position.set(p.x, p.y, p.z);
      _shardDummy.rotation.set(p.rx, p.ry, p.rz);
      _shardDummy.scale.set(p.sx, p.sy, p.sz);
      _shardDummy.updateMatrix();
      mesh.setMatrixAt(i, _shardDummy.matrix);
    }

    if (anyMoved) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, SHARD_COUNT]}
      frustumCulled={false}
      castShadow
      renderOrder={7}
    >
      <tetrahedronGeometry args={[1, 0]} />
      <meshPhysicalMaterial
        color="#d9f4f8"
        transparent
        opacity={0.78}
        roughness={0.05}
        metalness={0.14}
        clearcoat={1.0}
        envMap={env}
        envMapIntensity={1.9}
      />
    </instancedMesh>
  );
}

export function LuxuryGlassMainEntranceAndExterior({ env }: { env: THREE.Texture }) {
  const [shattered, setShattered] = useState(liveCarState.entranceGlassShattered);
  const [shatterImpact, setShatterImpact] = useState({ x: 0, speed: 3.0 });
  const lastSeqRef = useRef(liveCarState.glassShatterSeq);

  useFrame(() => {
    if (liveCarState.glassShatterSeq !== lastSeqRef.current) {
      lastSeqRef.current = liveCarState.glassShatterSeq;
      setShattered(liveCarState.entranceGlassShattered);
      setShatterImpact({
        x: liveCarState.glassShatterImpactX,
        speed: liveCarState.glassShatterSpeed
      });
    }
  });

  return (
    <group name="luxuryMainGlassEntranceAndExterior">
      {/* =====================================================================
          A. LUXURY MODERN GRAND PORTAL & 2 HALF-OPEN THICK-GLASS CENTER DOORS
             (Shatters dramatically into 96 tumbling glass shards when rammed by Tucson!)
         ===================================================================== */}
      <group position={[0, 0, -10.16]}>
        {/* Brushed Stainless-Titanium Floor Threshold Sill */}
        <mesh position={[0, 0.012, 0]} receiveShadow>
          <boxGeometry args={[9.25, 0.024, 0.42]} />
          <meshStandardMaterial color="#cfd6e0" roughness={0.22} metalness={0.88} envMap={env} />
        </mesh>

        {/* Grand Champagne-Titanium Outer Portal Columns & Header Beam */}
        {([-4.52, 4.52] as const).map((px) => (
          <mesh key={px} position={[px, 1.88, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.24, 3.76, 0.44]} />
            <meshStandardMaterial
              color="#d5d9e2"
              roughness={0.14}
              metalness={0.92}
              envMap={env}
              envMapIntensity={1.55}
            />
          </mesh>
        ))}

        {/* Sleek Structural Mullions flanking the 2 Central Double Glass Doors (X = ±1.72 m) */}
        {([-1.72, 1.72] as const).map((mx) => (
          <mesh key={mx} position={[mx, 1.85, 0]} castShadow>
            <boxGeometry args={[0.10, 3.70, 0.24]} />
            <meshStandardMaterial
              color="#cfd5df"
              roughness={0.14}
              metalness={0.92}
              envMap={env}
              envMapIntensity={1.5}
            />
          </mesh>
        ))}

        {/* Horizontal Brushed-Titanium Transom Bar at Y = 3.24 m & Grand Top Portal Canopy at Y = 3.72 m */}
        <mesh position={[0, 3.24, 0]} castShadow>
          <boxGeometry args={[9.04, 0.085, 0.26]} />
          <meshStandardMaterial
            color="#d8dee8"
            roughness={0.14}
            metalness={0.92}
            envMap={env}
            envMapIntensity={1.55}
          />
        </mesh>
        <mesh position={[0, 3.72, 0.08]} castShadow>
          <boxGeometry args={[9.36, 0.14, 0.62]} />
          <meshStandardMaterial
            color="#cdd4df"
            roughness={0.15}
            metalness={0.90}
            envMap={env}
            envMapIntensity={1.5}
          />
        </mesh>
        {/* Warm recessed architectural welcome LED soffit strip under portal header */}
        <mesh position={[0, 3.645, 0.16]}>
          <boxGeometry args={[8.85, 0.018, 0.08]} />
          <meshBasicMaterial color="#fff5e0" toneMapped={false} />
        </mesh>

        {/* INTACT GLASS LEAVES & SIDELIGHTS vs SHATTERED JAGGED TEETH + 96 FALLING SHARDS */}
        {!shattered ? (
          <>
            {/* ---------------- 2 HALF-OPEN CENTRAL THICK-GLASS MAIN DOOR LEAVES ---------------- */}
            {([-1, 1] as const).map((side) => {
              const hingePivotX = side * 1.66;
              const leafRelX = -side * 0.815;
              const innerBevelRelX = -side * 1.63;
              const outerBevelRelX = 0;
              const handleRelX = -side * 1.44;
              const halfOpenAngle = -side * 0.56;

              return (
                <group
                  key={`door-leaf-${side}`}
                  position={[hingePivotX, 0, 0]}
                  rotation={[0, halfOpenAngle, 0]}
                >
                  <mesh position={[leafRelX, 1.62, 0]} renderOrder={5}>
                    <boxGeometry args={[1.63, 3.14, 0.014]} />
                    <meshPhysicalMaterial
                      color="#ffffff"
                      transparent
                      opacity={0.048}
                      roughness={0.02}
                      metalness={0.0}
                      clearcoat={0.35}
                      clearcoatRoughness={0.02}
                      envMap={env}
                      envMapIntensity={0.18}
                      depthWrite={false}
                    />
                  </mesh>

                  <mesh position={[innerBevelRelX, 1.62, 0]} renderOrder={6}>
                    <boxGeometry args={[0.014, 3.14, 0.022]} />
                    <meshPhysicalMaterial
                      color="#7fd6ca"
                      transparent
                      opacity={0.46}
                      roughness={0.06}
                      clearcoat={0.6}
                      envMap={env}
                      envMapIntensity={0.45}
                      depthWrite={false}
                    />
                  </mesh>
                  <mesh position={[outerBevelRelX, 1.62, 0]} renderOrder={6}>
                    <boxGeometry args={[0.012, 3.14, 0.020]} />
                    <meshPhysicalMaterial
                      color="#7fd6ca"
                      transparent
                      opacity={0.32}
                      roughness={0.06}
                      clearcoat={0.6}
                      envMap={env}
                      envMapIntensity={0.45}
                      depthWrite={false}
                    />
                  </mesh>

                  <mesh position={[leafRelX, 1.05, 0.010]} renderOrder={6}>
                    <planeGeometry args={[1.50, 0.028]} />
                    <meshBasicMaterial color="#ffffff" transparent opacity={0.16} depthWrite={false} />
                  </mesh>

                  <mesh position={[-side * 0.18, 3.13, 0]}>
                    <boxGeometry args={[0.32, 0.11, 0.088]} />
                    <meshStandardMaterial color="#d8dfe8" roughness={0.14} metalness={0.94} envMap={env} />
                  </mesh>
                  <mesh position={[-side * 0.18, 0.08, 0]}>
                    <boxGeometry args={[0.32, 0.11, 0.088]} />
                    <meshStandardMaterial color="#d8dfe8" roughness={0.14} metalness={0.94} envMap={env} />
                  </mesh>
                  <mesh position={[-side * 1.46, 0.08, 0]}>
                    <boxGeometry args={[0.24, 0.09, 0.084]} />
                    <meshStandardMaterial color="#232730" roughness={0.22} metalness={0.88} envMap={env} />
                  </mesh>

                  {([-1, 1] as const).map((fz) => (
                    <group key={`pull-${fz}`} position={[handleRelX, 1.38, fz * 0.070]}>
                      <mesh castShadow>
                        <cylinderGeometry args={[0.018, 0.018, 1.48, 16]} />
                        <meshStandardMaterial
                          color="#eef3fa"
                          roughness={0.10}
                          metalness={0.96}
                          envMap={env}
                          envMapIntensity={1.7}
                        />
                      </mesh>
                      {([-0.56, 0.56] as const).map((hy, hi) => (
                        <mesh
                          key={hi}
                          position={[0, hy, -fz * 0.028]}
                          rotation={[Math.PI / 2, 0, 0]}
                        >
                          <cylinderGeometry args={[0.013, 0.013, 0.056, 12]} />
                          <meshStandardMaterial color="#cfd6e0" roughness={0.14} metalness={0.94} envMap={env} />
                        </mesh>
                      ))}
                    </group>
                  ))}
                </group>
              );
            })}

            {/* ---------------- CRYSTAL-CLEAR LOW-IRON SIDELIGHT PANELS & UPPER GLASS TRANSOM ---------------- */}
            {([-3.08, 3.08] as const).map((sx) => (
              <group key={`sidelight-${sx}`}>
                <mesh position={[sx, 1.62, 0]} renderOrder={5}>
                  <boxGeometry args={[2.60, 3.14, 0.014]} />
                  <meshPhysicalMaterial
                    color="#ffffff"
                    transparent
                    opacity={0.042}
                    roughness={0.02}
                    metalness={0.0}
                    clearcoat={0.32}
                    envMap={env}
                    envMapIntensity={0.16}
                    depthWrite={false}
                  />
                </mesh>
                <mesh position={[sx, 1.05, 0.010]} renderOrder={6}>
                  <planeGeometry args={[2.46, 0.024]} />
                  <meshBasicMaterial color="#ffffff" transparent opacity={0.14} depthWrite={false} />
                </mesh>
              </group>
            ))}

            <mesh position={[0, 3.46, 0]} renderOrder={5}>
              <boxGeometry args={[8.80, 0.36, 0.014]} />
              <meshPhysicalMaterial
                color="#ffffff"
                transparent
                opacity={0.048}
                roughness={0.02}
                clearcoat={0.32}
                envMap={env}
                envMapIntensity={0.18}
                depthWrite={false}
              />
            </mesh>
          </>
        ) : (
          <group name="shatteredEntranceGlass">
            {/* Jagged fractured glass teeth remaining along the top transom & side titanium mullions */}
            {[-4.1, -3.3, -2.5, -1.9, -1.2, -0.4, 0.4, 1.2, 1.9, 2.5, 3.3, 4.1].map((gx, gi) => (
              <mesh
                key={`tooth-top-${gi}`}
                position={[gx, 3.06 - (gi % 3) * 0.06, 0]}
                rotation={[0, 0, Math.PI + ((gi % 2) * 0.3 - 0.15)]}
                scale={[0.24 + (gi % 3) * 0.08, 0.28 + (gi % 2) * 0.12, 0.035]}
              >
                <coneGeometry args={[0.7, 1, 3]} />
                <meshPhysicalMaterial
                  color="#bceef4"
                  transparent
                  opacity={0.68}
                  roughness={0.05}
                  clearcoat={1}
                  envMap={env}
                />
              </mesh>
            ))}
            {/* Fallen bent titanium pull handles resting on the shattered glass floor */}
            {([-1.1, 1.2] as const).map((hx, hi) => (
              <mesh
                key={`fallen-handle-${hi}`}
                position={[hx, 0.032, hi === 0 ? -0.85 : 0.72]}
                rotation={[Math.PI / 2, 0, hi === 0 ? 0.65 : -0.92]}
                castShadow
              >
                <cylinderGeometry args={[0.018, 0.018, 1.48, 12]} />
                <meshStandardMaterial color="#eef3fa" roughness={0.12} metalness={0.95} envMap={env} />
              </mesh>
            ))}
            {/* 96 Animated Falling & Bouncing 3D Tempered Glass Shards */}
            <ShatteredGlassCascade
              env={env}
              impactX={shatterImpact.x}
              impactSpeed={shatterImpact.speed}
            />
          </group>
        )}
      </group>

      {/* =====================================================================
          B. WIDE BRICK-PAVED ENTRANCE PLAZA + PLAYING KIDS + NATIONAL HIGHWAY
             WITH MOVING CARS + DISTANT MONUMENT SQUARE & FLAGPOLE
         ===================================================================== */}
      <OutdoorPlazaHighwayAndSquare env={env} />
    </group>
  );
}

/* ============================================================================
   3. WINMART SUPERMARKET EXPANSION (Z = 10.1 .. 22.4 m)
      Matching the 3 WinMart reference photos:
      - Sleek glossy bright-red architectural portal fascia beam with white 3D "WinMart"
        & dark open-plenum industrial ceiling contrast + linear white LED strips
      - Yellow-and-red "GIÁ SIÊU SỐC" promotional dump bins + woven wicker produce baskets
        atop dark-green "WinMart" crates + "TỰ HÀO Việt Nam" chilled fruit showcase (179.900 / 69.900 / 85.900)
      - Matte-black steel gondola shelves with light-oak wooden base plinths, cream "BÁNH KẸO - CONFECTIONERY"
        headers, and glowing red "HELLO Vietnam" cultural lotus/nón-lá lightbox crown
      - Checkout lanes with overhead hanging dark-grey signs "21", "22", "23", "24", metal wire carts,
        red wheeled WinMart baskets, and cashiers in red polo shirts with yellow collars ("Sẵn sàng phục vụ !")
   ============================================================================ */

function createHelloVietnamLightboxTexture(): THREE.CanvasTexture {
  return mallTexture(768, 256, (ctx) => {
    // Vibrant glowing WinMart cultural red backdrop
    const g = ctx.createLinearGradient(0, 0, 768, 256);
    g.addColorStop(0, '#ff1728');
    g.addColorStop(0.5, '#e81020');
    g.addColorStop(1, '#ff2434');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 768, 256);

    // Subtle golden Đông Sơn drum concentric sun rays on right half
    ctx.strokeStyle = 'rgba(255, 198, 72, 0.28)';
    ctx.lineWidth = 3;
    for (let r = 34; r <= 150; r += 24) {
      ctx.beginPath();
      ctx.arc(620, 128, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Stylized Vietnamese woman in Nón Lá & white/pastel Áo Dài on left
    ctx.fillStyle = '#cbe8f8';
    ctx.beginPath();
    ctx.ellipse(122, 224, 46, 86, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffe2c8';
    ctx.beginPath();
    ctx.arc(122, 114, 24, 0, Math.PI * 2);
    ctx.fill();
    // Golden conical hat (Nón lá)
    ctx.fillStyle = '#ffe07d';
    ctx.beginPath();
    ctx.moveTo(64, 110);
    ctx.lineTo(122, 54);
    ctx.lineTo(180, 110);
    ctx.closePath();
    ctx.fill();

    // Pink Lotus Blossoms & Emerald Lotus Pads along bottom edge
    const pads = [70, 165, 245, 335, 420];
    for (const px of pads) {
      ctx.fillStyle = '#2da466';
      ctx.beginPath();
      ctx.ellipse(px, 236, 34, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const lotuses = [190, 275, 365];
    for (const lx of lotuses) {
      ctx.fillStyle = '#ff85b3';
      ctx.beginPath();
      ctx.arc(lx, 218, 20, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffb8d2';
      ctx.beginPath();
      ctx.arc(lx, 218, 12, Math.PI, 0);
      ctx.fill();
    }

    // Crisp script "HELLO Vietnam"
    ctx.fillStyle = '#fff5d6';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('HELLO', 250, 96);
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'italic bold 78px Georgia, serif';
    ctx.fillText('Vietnam', 285, 162);
  });
}


function WinMartPromoDumpBin({
  position,
  variant = 'snacks'
}: {
  position: [number, number, number];
  variant?: 'snacks' | 'coca';
}) {
  return (
    <group position={position} name="winmartPromoDumpBin">
      {/* Yellow Promotional Island Base with Red "GIÁ SIÊU SỐC" Typography */}
      <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.32, 0.64, 0.88]} />
        <meshStandardMaterial color="#ffd400" roughness={0.38} />
      </mesh>
      {/* Red metal frame corner posts */}
      {(
        [
          [-0.65, -0.43],
          [0.65, -0.43],
          [-0.65, 0.43],
          [0.65, 0.43]
        ] as const
      ).map(([cx, cz], idx) => (
        <mesh key={idx} position={[cx, 0.36, cz]}>
          <boxGeometry args={[0.035, 0.72, 0.035]} />
          <meshStandardMaterial color="#e31837" roughness={0.35} />
        </mesh>
      ))}
      {([-1, 1] as const).map((side) => (
        <group
          key={side}
          position={[0, 0.32, side * 0.446]}
          rotation={[0, side === -1 ? Math.PI : 0, 0]}
        >
          <Text position={[0, 0.12, 0]} fontSize={0.11} fontWeight={700} color="#e31837" anchorX="center" anchorY="middle">
            GIÁ SIÊU
          </Text>
          <Text position={[0, -0.07, 0]} fontSize={0.21} fontWeight={700} color="#e31837" anchorX="center" anchorY="middle">
            SỐC
          </Text>
        </group>
      ))}

      {/* Stacked Promotional Merchandise */}
      {[-0.42, -0.14, 0.14, 0.42].map((px, xi) =>
        [-0.22, 0.22].map((pz, zi) => (
          <mesh key={`${xi}-${zi}`} position={[px, 0.76, pz]} castShadow>
            <boxGeometry args={[0.24, 0.26, 0.34]} />
            <meshStandardMaterial
              color={
                variant === 'coca'
                  ? '#d91924'
                  : (xi + zi) % 2 === 0
                    ? '#9bd7b6'
                    : '#f7b4c6'
              }
              roughness={0.4}
            />
          </mesh>
        ))
      )}
    </group>
  );
}

function WinMartWickerCrateAndChilledFruitShowcase({
  position,
  env
}: {
  position: [number, number, number];
  env: THREE.Texture;
}) {
  return (
    <group position={position} name="winmartFrontFruitShowcase">
      {/* Two Dark-Green "WinMart" Wooden Crates topped with Round Woven Wicker Baskets of Fresh Apples & Pears */}
      {([-1.65, -0.95] as const).map((bx, bi) => (
        <group key={bi} position={[bx, 0, 0]}>
          {/* Stacked dark-green wooden crate */}
          <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.62, 0.48, 0.62]} />
            <meshStandardMaterial color="#124e28" roughness={0.65} />
          </mesh>
          <Text
            position={[0, 0.18, -0.316]}
            rotation={[0, Math.PI, 0]}
            fontSize={0.10}
            fontWeight={700}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            WinMart
          </Text>
          {/* Tapered woven rattan/wicker basket */}
          <mesh position={[0, 0.70, 0]} castShadow>
            <cylinderGeometry args={[0.31, 0.23, 0.44, 16]} />
            <meshStandardMaterial color="#c68f49" roughness={0.72} />
          </mesh>
          {/* Mound of apples & golden pears */}
          {[-0.12, 0, 0.12].map((fx) =>
            [-0.10, 0.10].map((fz, fi) => (
              <mesh key={`${fx}-${fi}`} position={[fx, 0.94, fz]} castShadow>
                <sphereGeometry args={[0.075, 10, 8]} />
                <meshStandardMaterial color={bi === 0 ? '#d62828' : '#d8b448'} roughness={0.38} />
              </mesh>
            ))
          )}
        </group>
      ))}

      {/* Low Chilled Glass-Front Fresh Imported & Vietnamese Fruit Case + "TỰ HÀO Việt Nam" Price Signs */}
      <group position={[0.75, 0, 0.05]}>
        <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.56, 0.72, 0.96]} />
          <meshStandardMaterial color="#b4aa7a" roughness={0.45} metalness={0.22} />
        </mesh>
        {/* Bed of chilled red Envy & Royal Gala apples + golden kiwi packs */}
        {Array.from({ length: 8 }, (_, i) => -1.05 + i * 0.30).map((ax, ai) => (
          <mesh key={ai} position={[ax, 0.76, 0]} castShadow>
            <boxGeometry args={[0.26, 0.12, 0.74]} />
            <meshStandardMaterial color={ai < 5 ? '#d92929' : '#d8c254'} roughness={0.38} />
          </mesh>
        ))}
        {/* Angled Transparent Glass Sneeze/Chiller Shield */}
        <mesh position={[0, 0.88, -0.44]} rotation={[0.28, 0, 0]} renderOrder={4}>
          <boxGeometry args={[2.54, 0.42, 0.025]} />
          <meshPhysicalMaterial
            color="#eef8fb"
            transparent
            opacity={0.26}
            roughness={0.06}
            clearcoat={1}
            envMap={env}
            depthWrite={false}
          />
        </mesh>

        {/* 3 Bold Red-and-Cream Price Cards ("179.900", "69.900", "85.900") & "TỰ HÀO Việt Nam" Crown */}
        {(
          [
            [-0.82, 'TÁO ENVY', '179.900'],
            [0.0, 'TÁO ROYAL GALA', '69.900'],
            [0.82, 'KIWI VÀNG', '85.900']
          ] as const
        ).map(([sx, label, price], si) => (
          <group key={si} position={[sx, 1.24, 0.10]} rotation={[0, Math.PI, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.62, 0.44, 0.03]} />
              <meshStandardMaterial color="#fff8eb" roughness={0.4} />
            </mesh>
            <Text position={[0, 0.12, 0.02]} fontSize={0.055} fontWeight={700} color="#7a1c1c" anchorX="center" anchorY="middle">
              {label}
            </Text>
            <Text position={[0, -0.08, 0.02]} fontSize={0.115} fontWeight={700} color="#d91924" anchorX="center" anchorY="middle">
              {price}
            </Text>
          </group>
        ))}

        {/* Festive "TỰ HÀO Việt Nam" Overhead Header Sign */}
        <group position={[0.45, 1.72, 0.25]} rotation={[0, Math.PI, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.45, 0.44, 0.04]} />
            <meshStandardMaterial color="#ffd400" roughness={0.38} />
          </mesh>
          <Text position={[0, 0.08, 0.026]} fontSize={0.125} fontWeight={700} color="#d91924" anchorX="center" anchorY="middle">
            TỰ HÀO
          </Text>
          <Text position={[0, -0.10, 0.026]} fontSize={0.135} fontWeight={700} color="#d91924" anchorX="center" anchorY="middle">
            Việt Nam
          </Text>
        </group>
      </group>
    </group>
  );
}

function WinMartCashierNpc({
  laneIndex,
  position
}: {
  laneIndex: number;
  position: [number, number, number];
}) {
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside');
  const rigRefs = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    leftArm: null,
    leftForearm: null,
    rightArm: null,
    rightForearm: null,
    leftLeg: null,
    leftCalf: null,
    rightLeg: null,
    rightCalf: null,
    faceMat: null
  });
  const exprStateRef = useRef<{ applied: ChibiExpression; nextBlinkAt: number; blinkUntil: number }>({
    applied: 'smile',
    nextBlinkAt: 2.0 + laneIndex * 0.9,
    blinkUntil: -1
  });

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 8100 + laneIndex * 37,
        role: 'staff',
        shopId: 'winmart',
        propKind: 'scanner'
      }),
    [laneIndex]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useFrame((state) => {
    const rig = rigRefs.current;
    if (!rig.torso || !rig.head) return;
    const t = state.clock.elapsedTime + laneIndex * 1.9;

    const scanSweep = Math.sin(t * 2.4);
    rig.torso.rotation.y = scanSweep * 0.14;
    rig.torso.rotation.x = 0.06 + Math.abs(scanSweep) * 0.03;

    rig.head.rotation.y = scanSweep * 0.22;
    rig.head.rotation.x = 0.16 + Math.sin(t * 1.2) * 0.04;

    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.x = -0.52 + scanSweep * 0.14;
      rig.rightArm.rotation.z = -0.16 - scanSweep * 0.14;
      rig.rightForearm.rotation.x = -0.78 + Math.cos(t * 2.4) * 0.16;
    }
    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.x = -0.42 - scanSweep * 0.12;
      rig.leftForearm.rotation.x = -0.68;
    }

    if (rig.faceMat) {
      const es = exprStateRef.current;
      if (t >= es.nextBlinkAt) {
        es.blinkUntil = t + 0.14;
        es.nextBlinkAt = t + 2.7 + Math.random() * 2.2;
      }
      const desired: ChibiExpression = t < es.blinkUntil ? 'blink' : 'smile';
      if (desired !== es.applied) {
        es.applied = desired;
        rig.faceMat.map = exprTextures[desired];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  return (
    <group position={position} rotation={[0, Math.PI / 2, 0]} name={`winmartCashier-${laneIndex}`}>
      <ChibiAvatar
        palette={palette}
        pose="standing"
        isStaff
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />
      {!isCharacterView && !isMirrorMode && !isInCar && (
        <Billboard position={[0, 1.82, 0]}>
          <Text
            fontSize={0.105}
            fontWeight={700}
            color="#ffffff"
            outlineWidth={0}
            anchorX="center"
            anchorY="middle"
          >
            Thu ngân
          </Text>
        </Billboard>
      )}
    </group>
  );
}


const _guardPostWorldTmp = new THREE.Vector3();

interface SecurityGuardPost {
  position: [number, number, number];
  rotationY: number;
}

/**
 * Single reusable Security Guard rig loaded ONCE and spatially migrated between
 * distant WinMart entrance/checkout guard posts as the player moves around the mall.
 */
function PooledWinMartSecurityGuard({ posts }: { posts: readonly SecurityGuardPost[] }) {
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside');
  const groupRef = useRef<THREE.Group>(null);
  const activePostIdxRef = useRef(0);
  const checkTimerRef = useRef(0);

  const rigRefs = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    leftArm: null,
    leftForearm: null,
    rightArm: null,
    rightForearm: null,
    leftLeg: null,
    leftCalf: null,
    rightLeg: null,
    rightCalf: null,
    faceMat: null
  });
  const exprStateRef = useRef<{ applied: ChibiExpression; nextBlinkAt: number; blinkUntil: number }>({
    applied: 'neutral',
    nextBlinkAt: 2.4,
    blinkUntil: -1
  });

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 8901,
        role: 'staff',
        shopId: 'security',
        gender: 'male',
        hairStyle: 'short_male'
      }),
    []
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    const grp = groupRef.current;
    if (!grp) return;

    // Migrate this single loaded guard rig to whichever WinMart post is closer to the player
    checkTimerRef.current += dt;
    if (checkTimerRef.current >= 0.28 && grp.parent && posts.length > 0) {
      checkTimerRef.current = 0;
      const px = liveLodCameraState.ax;
      const pz = liveLodCameraState.az;

      let bestIdx = activePostIdxRef.current;
      let bestDistSq = Infinity;
      let curDistSq = Infinity;

      for (let i = 0; i < posts.length; i++) {
        const p = posts[i].position;
        _guardPostWorldTmp.set(p[0], p[1], p[2]);
        grp.parent.localToWorld(_guardPostWorldTmp);
        const dx = _guardPostWorldTmp.x - px;
        const dz = _guardPostWorldTmp.z - pz;
        const d2 = dx * dx + dz * dz;
        if (i === activePostIdxRef.current) curDistSq = d2;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }

      // 2.0m hysteresis prevents rapid switching right at midpoint
      if (bestIdx !== activePostIdxRef.current && Math.sqrt(bestDistSq) + 2.0 < Math.sqrt(curDistSq)) {
        activePostIdxRef.current = bestIdx;
        const nextPost = posts[bestIdx];
        grp.position.set(nextPost.position[0], nextPost.position[1], nextPost.position[2]);
        grp.rotation.set(0, nextPost.rotationY, 0);
      }

      // Hide guard when far (> 32m) from WinMart
      const showGuard = bestDistSq <= 32 * 32;
      if (grp.visible !== showGuard) grp.visible = showGuard;
    }

    if (!grp.visible) return;

    const rig = rigRefs.current;
    if (!rig.torso || !rig.head) return;
    const t = state.clock.elapsedTime;

    // Alert upright guard posture with calm checkout-zone surveillance scan
    rig.torso.rotation.y = Math.sin(t * 0.42) * 0.08;
    rig.torso.rotation.x = Math.sin(t * 1.15) * 0.014;
    rig.head.rotation.y = Math.sin(t * 0.65) * 0.34;
    rig.head.rotation.x = 0.03 + Math.sin(t * 0.9) * 0.025;

    // Hands clasped calmly near belt/waist
    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.x = -0.18;
      rig.leftArm.rotation.z = 0.14;
      rig.leftForearm.rotation.x = -0.52;
    }
    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.x = -0.18;
      rig.rightArm.rotation.z = -0.14;
      rig.rightForearm.rotation.x = -0.52;
    }

    if (rig.faceMat) {
      const es = exprStateRef.current;
      if (t >= es.nextBlinkAt) {
        es.blinkUntil = t + 0.14;
        es.nextBlinkAt = t + 3.0 + Math.random() * 2.4;
      }
      const desired: ChibiExpression = t < es.blinkUntil ? 'blink' : 'neutral';
      if (desired !== es.applied) {
        es.applied = desired;
        rig.faceMat.map = exprTextures[desired];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  const initialPost = posts[0];
  return (
    <group
      ref={groupRef}
      position={initialPost.position}
      rotation={[0, initialPost.rotationY, 0]}
      name="winmartSecurityGuard"
    >
      <BlenderVrmNpcModel
        url="/models/npcs/npc_baove.glb"
        mode="guard"
        seed={7901}
        heldProp="none"
      />
      {!isCharacterView && !isMirrorMode && !isInCar && (
        <Billboard position={[0, 1.88, 0]}>
          <Text
            fontSize={0.105}
            fontWeight={700}
            color="#e2efff"
            outlineWidth={0}
            anchorX="center"
            anchorY="middle"
          >
            Bảo vệ
          </Text>
        </Billboard>
      )}
    </group>
  );
}

/**
 * Waist-high Glossy White Sanaky Chest Freezer ("tủ đông Sanaky màu trắng và cao lưng người")
 * Footprint: 1.42 m (X) × 2.10 m (Z), Height: 0.92 m (waist/lower-back level).
 */
const sanakyFrostTexCache: Partial<Record<'seafood' | 'meat' | 'icecream', THREE.CanvasTexture>> = {};

function getSanakyFrostedGlassTexture(variant: 'seafood' | 'meat' | 'icecream'): THREE.CanvasTexture {
  const cached = sanakyFrostTexCache[variant];
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  // Frosted icy translucent blue-white glass condensation base
  const grad = ctx.createLinearGradient(0, 0, 512, 384);
  grad.addColorStop(0, 'rgba(224, 244, 255, 0.86)');
  grad.addColorStop(0.5, 'rgba(205, 234, 252, 0.74)');
  grad.addColorStop(1, 'rgba(232, 248, 255, 0.88)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 384);

  // Blurred frozen food packs visible beneath the frosted glass lid
  const colors =
    variant === 'icecream'
      ? ['#f472b6', '#facc15', '#60a5fa', '#4ade80', '#fb7185', '#c084fc']
      : variant === 'meat'
        ? ['#dc2626', '#f87171', '#f59e0b', '#fca5a5', '#ef4444', '#e5e7eb']
        : ['#0284c7', '#fb923c', '#38bdf8', '#f97316', '#0ea5e9', '#fde047'];

  ctx.save();
  ctx.filter = 'blur(5px)';
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 24 + col * 120;
      const y = 24 + row * 116;
      ctx.fillStyle = colors[(row * 4 + col) % colors.length];
      ctx.globalAlpha = 0.56;
      ctx.fillRect(x, y, 96, 86);
      // White packaging label strip inside each blurred frozen package
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.7;
      ctx.fillRect(x + 12, y + 18, 72, 24);
      // Red/blue accent strip
      ctx.fillStyle = variant === 'meat' ? '#b91c1c' : '#0369a1';
      ctx.globalAlpha = 0.52;
      ctx.fillRect(x + 18, y + 52, 58, 12);
    }
  }
  ctx.restore();

  // Frost ice-crystal mist speckles & condensation streaks around perimeter
  for (let i = 0; i < 650; i++) {
    const px = (i * 1973) % 512;
    const py = (i * 3571) % 384;
    const r = 1.5 + (i % 5) * 1.4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(186,230,253,0.18)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle frost rim vignette around glass edge
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 22;
  ctx.strokeRect(10, 10, 492, 364);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sanakyFrostTexCache[variant] = tex;
  return tex;
}

/**
 * Low open-frontage display shelf (height 0.92m, zero steel frame!) along WinMart's open North concourse side.
 */
function WinMartLowOpenShelf({
  position,
  rotationY = 0,
  length = 4.2,
  variant = 'snacks'
}: {
  position: [number, number, number];
  rotationY?: number;
  length?: number;
  variant?: 'snacks' | 'drinks' | 'fresh';
}) {
  const palette =
    variant === 'fresh'
      ? ['#ef4444', '#22c55e', '#f59e0b', '#eab308', '#84cc16', '#f97316']
      : variant === 'drinks'
        ? ['#0284c7', '#dc2626', '#16a34a', '#ea580c', '#eab308', '#2563eb']
        : ['#e11d48', '#f59e0b', '#2563eb', '#16a34a', '#9333ea', '#f97316'];
  const count = Math.max(8, Math.round(length * 2.5));
  return (
    <group position={position} rotation={[0, rotationY, 0]} name={`winmart-low-open-shelf-${variant}`}>
      {/* Warm light-oak base plinth (zero steel uprights!) */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.16, 0.78]} />
        <meshStandardMaterial color="#d4b084" roughness={0.5} />
      </mesh>
      {/* Low white laminated cabinet body (total height 0.92m — completely unobstructed sightline into WinMart!) */}
      <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[length - 0.04, 0.68, 0.72]} />
        <meshStandardMaterial color="#f5f5f2" roughness={0.42} />
      </mesh>
      {/* 2 open merchandise tiers + top counter tray with WinMart yellow price rail */}
      {[0.38, 0.64, 0.86].map((sy, ti) => (
        <group key={ti} position={[0, sy, 0]}>
          <mesh receiveShadow>
            <boxGeometry args={[length, 0.036, 0.76]} />
            <meshStandardMaterial color="#ffffff" roughness={0.34} />
          </mesh>
          <mesh position={[0, 0, 0.385]}>
            <boxGeometry args={[length, 0.036, 0.012]} />
            <meshStandardMaterial color="#ffd400" roughness={0.36} />
          </mesh>
          <mesh position={[0, 0, -0.385]}>
            <boxGeometry args={[length, 0.036, 0.012]} />
            <meshStandardMaterial color="#ffd400" roughness={0.36} />
          </mesh>
          {ti === 2 &&
            Array.from({ length: count }, (_, idx) => {
              const px = -length * 0.44 + (idx / Math.max(1, count - 1)) * length * 0.88;
              const col = palette[(idx + ti * 2) % palette.length];
              return (
                <group key={idx} position={[px, 0.02, 0]}>
                  <mesh position={[0, 0.09, -0.15]} castShadow>
                    <boxGeometry args={[0.24, 0.16, 0.22]} />
                    <meshStandardMaterial color={col} roughness={0.38} />
                  </mesh>
                  <mesh position={[0, 0.10, 0.15]} castShadow>
                    <cylinderGeometry args={[0.06, 0.065, 0.18, 10]} />
                    <meshStandardMaterial color={palette[(idx + 3) % palette.length]} roughness={0.28} />
                  </mesh>
                </group>
              );
            })}
        </group>
      ))}
    </group>
  );
}

function WinMartSanakyFreezer({
  position,
  env,
  variant = 'seafood'
}: {
  position: [number, number, number];
  env: THREE.Texture;
  variant?: 'seafood' | 'meat' | 'icecream';
}) {
  const frostedLidTex = useMemo(() => getSanakyFrostedGlassTexture(variant), [variant]);
  const packColors =
    variant === 'icecream'
      ? ['#f9a8d4', '#fde047', '#93c5fd', '#86efac', '#fca5a5', '#ffffff']
      : variant === 'meat'
        ? ['#f8fafc', '#fca5a5', '#f59e0b', '#e2e8f0', '#ef4444', '#fde68a']
        : ['#e0f2fe', '#38bdf8', '#f8fafc', '#fb923c', '#93c5fd', '#fde047'];

  return (
    <group position={position} name={`winmartSanakyFreezer-${variant}`}>
      {/* Recessed Dark-Grey Rubber Floor Plinth / Casters Base */}
      <mesh position={[0, 0.045, 0]} receiveShadow>
        <boxGeometry args={[1.34, 0.09, 2.02]} />
        <meshStandardMaterial color="#3c424c" roughness={0.62} />
      </mesh>

      {/* Main Glossy White Enameled Steel Chest Body (Height = 0.86m, top bumper at 0.92m) */}
      <mesh position={[0, 0.46, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.40, 0.76, 2.08]} />
        <meshPhysicalMaterial
          color="#f7f9fc"
          roughness={0.22}
          metalness={0.08}
          clearcoat={0.78}
          clearcoatRoughness={0.16}
          envMap={env}
          envMapIntensity={0.75}
        />
      </mesh>

      {/* Horizontal Protective Grey-Silver Impact Bumper Rail around Mid-Body */}
      <mesh position={[0, 0.44, 0]}>
        <boxGeometry args={[1.43, 0.055, 2.11]} />
        <meshStandardMaterial color="#cfd6df" roughness={0.34} metalness={0.35} />
      </mesh>

      {/* Top Charcoal-Grey Molded Sliding-Glass Rim Frame (Height Y = 0.87 .. 0.92 m) */}
      <mesh position={[0, 0.87, -1.00]} castShadow>
        <boxGeometry args={[1.42, 0.09, 0.09]} />
        <meshStandardMaterial color="#464d59" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.87, 1.00]} castShadow>
        <boxGeometry args={[1.42, 0.09, 0.09]} />
        <meshStandardMaterial color="#464d59" roughness={0.42} />
      </mesh>
      <mesh position={[-0.665, 0.87, 0]} castShadow>
        <boxGeometry args={[0.09, 0.09, 2.08]} />
        <meshStandardMaterial color="#464d59" roughness={0.42} />
      </mesh>
      <mesh position={[0.665, 0.87, 0]} castShadow>
        <boxGeometry args={[0.09, 0.09, 2.08]} />
        <meshStandardMaterial color="#464d59" roughness={0.42} />
      </mesh>
      {/* Center Transverse Sliding Glass Mullion */}
      <mesh position={[0, 0.88, 0]}>
        <boxGeometry args={[1.30, 0.045, 0.055]} />
        <meshStandardMaterial color="#586170" roughness={0.38} />
      </mesh>

      {/* Glowing Icy-Blue Chilled Interior Well */}
      <mesh position={[0, 0.72, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.24, 1.90]} />
        <meshBasicMaterial color="#dff4ff" />
      </mesh>

      {/* Wire Freezer Baskets & Frozen Product Trays Inside */}
      {[-0.64, -0.22, 0.22, 0.64].map((fz, fi) =>
        [-0.36, 0, 0.36].map((fx, xi) => (
          <mesh key={`${fi}-${xi}`} position={[fx, 0.785, fz]} castShadow>
            <boxGeometry args={[0.30, 0.10, 0.36]} />
            <meshStandardMaterial color={packColors[(fi * 3 + xi) % packColors.length]} roughness={0.32} />
          </mesh>
        ))
      )}

      {/* Frosted Sliding Glass Top Lids showing blurred frozen food texture clearly when looking down */}
      {([-0.49, 0.49] as const).map((gz, gi) => (
        <group key={gi} position={[0, 0.915, gz]}>
          <mesh renderOrder={4}>
            <boxGeometry args={[1.26, 0.018, 0.94]} />
            <meshPhysicalMaterial
              map={frostedLidTex}
              color="#eef8ff"
              transparent
              opacity={0.74}
              roughness={0.28}
              metalness={0.04}
              clearcoat={0.9}
              clearcoatRoughness={0.14}
              envMap={env}
              depthWrite={false}
            />
          </mesh>
          {/* Silver Glass Lid Pull Handle */}
          <mesh position={[0, 0.018, gi === 0 ? -0.34 : 0.34]}>
            <boxGeometry args={[0.28, 0.022, 0.032]} />
            <meshStandardMaterial color="#e6edf6" roughness={0.14} metalness={0.92} />
          </mesh>
        </group>
      ))}

      {/* Crisp Blue-White "SANAKY" Brand Badges & "THỰC PHẨM ĐÔNG LẠNH" Labels on Both Long Sides */}
      {([-1, 1] as const).map((side) => (
        <group
          key={side}
          position={[side * 0.712, 0.60, 0]}
          rotation={[0, side === 1 ? Math.PI / 2 : -Math.PI / 2, 0]}
        >
          {/* Sanaky Blue Pill Header */}
          <mesh position={[-0.58, 0.12, 0.008]}>
            <boxGeometry args={[0.56, 0.13, 0.008]} />
            <meshStandardMaterial color="#0b5ed7" roughness={0.26} />
          </mesh>
          <Text
            position={[-0.58, 0.12, 0.018]}
            fontSize={0.078}
            fontWeight={700}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            SANAKY
          </Text>
          <Text
            position={[0.26, 0.12, 0.014]}
            fontSize={0.068}
            fontWeight={700}
            color="#0b4da2"
            anchorX="center"
            anchorY="middle"
          >
            THỰC PHẨM ĐÔNG LẠNH
          </Text>
          {/* Temperature dial & power LEDs on lower-left */}
          <mesh position={[-0.78, -0.34, 0.008]}>
            <boxGeometry args={[0.22, 0.09, 0.010]} />
            <meshStandardMaterial color="#e6ebf2" roughness={0.35} />
          </mesh>
          <mesh position={[-0.84, -0.34, 0.018]}>
            <circleGeometry args={[0.012, 10]} />
            <meshBasicMaterial color="#16a34a" polygonOffset polygonOffsetFactor={-1} />
          </mesh>
          <mesh position={[-0.79, -0.34, 0.018]}>
            <circleGeometry args={[0.012, 10]} />
            <meshBasicMaterial color="#ef4444" polygonOffset polygonOffsetFactor={-1} />
          </mesh>
        </group>
      ))}

      {/* End-Face SANAKY Logo & Digital Cold Badge (-Z and +Z faces) */}
      {([-1, 1] as const).map((zSide) => (
        <group
          key={zSide}
          position={[0, 0.64, zSide * 1.052]}
          rotation={[0, zSide === -1 ? Math.PI : 0, 0]}
        >
          <mesh position={[0, 0.06, 0.008]}>
            <boxGeometry args={[0.52, 0.12, 0.008]} />
            <meshStandardMaterial color="#0b5ed7" roughness={0.26} />
          </mesh>
          <Text
            position={[0, 0.06, 0.018]}
            fontSize={0.072}
            fontWeight={700}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            SANAKY
          </Text>
          <Text
            position={[0, -0.08, 0.014]}
            fontSize={0.056}
            fontWeight={600}
            color="#1e4e8c"
            anchorX="center"
            anchorY="middle"
          >
            -18°C INVERTER
          </Text>
        </group>
      ))}
    </group>
  );
}

/**
 * Photo 2 Red Metal Wire Promotional Cage Bins ("WinMart+ 👍 RẺ HƠN / CHẤT LƯỢNG HƠN")
 * Stacked tall with red Coca-Cola cans, blue Tiger beer & green Heineken beer packs + A4 price cards.
 */
function WinMartRedWirePromoBin({
  position,
  kind,
  badgeText,
  priceText
}: {
  position: [number, number, number];
  kind: 'coca' | 'tiger' | 'heineken' | 'mixed';
  badgeText: string;
  priceText: string;
}) {
  const canColor =
    kind === 'coca' ? '#d91924' : kind === 'tiger' ? '#1c64d8' : kind === 'heineken' ? '#15803d' : '#ea580c';
  const secondaryColor =
    kind === 'tiger' ? '#e2e8f0' : kind === 'heineken' ? '#facc15' : kind === 'coca' ? '#b91c1c' : '#2563eb';

  return (
    <group position={position} name={`winmartRedWireBin-${kind}`}>
      {/* Lower White Shelf Deck inside Red Wire Cage */}
      <mesh position={[0, 0.24, 0]} receiveShadow>
        <boxGeometry args={[1.48, 0.04, 1.38]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.45} />
      </mesh>
      {/* 4 Bright-Red Corner Frame Posts */}
      {(
        [
          [-0.75, -0.70],
          [0.75, -0.70],
          [-0.75, 0.70],
          [0.75, 0.70]
        ] as const
      ).map(([px, pz], idx) => (
        <mesh key={idx} position={[px, 0.42, pz]} castShadow>
          <boxGeometry args={[0.045, 0.84, 0.045]} />
          <meshStandardMaterial color="#e31828" roughness={0.34} metalness={0.22} />
        </mesh>
      ))}
      {/* Horizontal Red Wire Cage Rails (4 sides × 3 heights) */}
      {[0.24, 0.54, 0.82].map((ry) => (
        <group key={ry} position={[0, ry, 0]}>
          <mesh position={[0, 0, -0.70]}>
            <boxGeometry args={[1.54, 0.032, 0.032]} />
            <meshStandardMaterial color="#e31828" roughness={0.34} metalness={0.22} />
          </mesh>
          <mesh position={[0, 0, 0.70]}>
            <boxGeometry args={[1.54, 0.032, 0.032]} />
            <meshStandardMaterial color="#e31828" roughness={0.34} metalness={0.22} />
          </mesh>
          <mesh position={[-0.75, 0, 0]}>
            <boxGeometry args={[0.032, 0.032, 1.44]} />
            <meshStandardMaterial color="#e31828" roughness={0.34} metalness={0.22} />
          </mesh>
          <mesh position={[0.75, 0, 0]}>
            <boxGeometry args={[0.032, 0.032, 1.44]} />
            <meshStandardMaterial color="#e31828" roughness={0.34} metalness={0.22} />
          </mesh>
        </group>
      ))}

      {/* Red Promotional Front & Back Plaques ("WinMart+ RẺ HƠN / CHẤT LƯỢNG HƠN") matching Photo 2 */}
      {([-1, 1] as const).map((zSide) => (
        <group
          key={zSide}
          position={[0, 0.50, zSide * 0.722]}
          rotation={[0, zSide === -1 ? Math.PI : 0, 0]}
        >
          <mesh castShadow>
            <boxGeometry args={[1.18, 0.52, 0.018]} />
            <meshStandardMaterial color="#e31828" roughness={0.32} />
          </mesh>
          <Text position={[0, 0.16, 0.018]} fontSize={0.095} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
            WinMart+
          </Text>
          <mesh position={[0, -0.07, 0.018]}>
            <boxGeometry args={[0.92, 0.22, 0.006]} />
            <meshStandardMaterial color="#ffffff" roughness={0.38} />
          </mesh>
          <Text position={[0, -0.07, 0.026]} fontSize={0.088} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
            {badgeText}
          </Text>
        </group>
      ))}

      {/* Towering Stacks of Beverage Cases & Cans (Coca-Cola / Tiger / Heineken) */}
      {[0.48, 0.80, 1.04].map((layerY, li) =>
        [-0.44, 0, 0.44].map((cx, xi) =>
          [-0.40, 0, 0.40].map((cz, zi) => (
            <mesh key={`${li}-${xi}-${zi}`} position={[cx, layerY, cz]} castShadow>
              <boxGeometry args={[0.38, li === 2 ? 0.18 : 0.28, 0.34]} />
              <meshStandardMaterial
                color={(xi + zi) % 3 === 0 ? secondaryColor : canColor}
                roughness={0.28}
                metalness={0.25}
              />
            </mesh>
          ))
        )
      )}

      {/* Tall Standing White-and-Red A4 Promotional Price Card (Photo 2: "219.000đ" / "280.000đ") */}
      <group position={[0.42, 1.38, -0.52]} rotation={[0, Math.PI, 0]}>
        <mesh position={[0, -0.26, 0]}>
          <cylinderGeometry args={[0.010, 0.010, 0.52, 8]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.8} />
        </mesh>
        <mesh castShadow>
          <boxGeometry args={[0.34, 0.46, 0.020]} />
          <meshStandardMaterial color="#ffffff" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.17, 0.016]}>
          <boxGeometry args={[0.32, 0.10, 0.004]} />
          <meshStandardMaterial color="#e31828" roughness={0.35} />
        </mesh>
        <Text position={[0, 0.17, 0.022]} fontSize={0.044} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          GIÁ TỐT MỖI NGÀY
        </Text>
        <Text position={[0, -0.04, 0.018]} fontSize={0.082} fontWeight={700} color="#d91924" anchorX="center" anchorY="middle">
          {priceText}
        </Text>
      </group>
    </group>
  );
}

/**
 * Photo 1 Fresh Produce Crate Island:
 * Stacked dark-green vented plastic produce crates overflowing with tomatoes, apples, bananas, squash & leafy greens,
 * Zespri Kiwi promo card, overhead green LED bar frame, hanging black chalkboard price signs & WinEco Sạch ceiling banner.
 */
function WinMartProduceCrateIsland({
  position,
  variant = 'tomato_apple'
}: {
  position: [number, number, number];
  variant?: 'tomato_apple' | 'banana_squash';
}) {
  const produceColors =
    variant === 'tomato_apple'
      ? ['#dc2626', '#ef4444', '#f97316', '#22c55e', '#eab308', '#84cc16']
      : ['#facc15', '#eab308', '#d97706', '#65a30d', '#fef08a', '#16a34a'];

  return (
    <group position={position} name={`winmartProduceIsland-${variant}`}>
      {/* 2-Tier Dark-Green Vented Plastic Crates Base (Width 1.72m × Length 3.40m) */}
      {[-1.12, 0, 1.12].map((cz, ci) =>
        ([-0.44, 0.44] as const).map((cx, xi) => (
          <group key={`${ci}-${xi}`} position={[cx, 0, cz]}>
            {/* Lower stacked crate */}
            <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.82, 0.46, 1.08]} />
              <meshStandardMaterial color="#1a3a26" roughness={0.62} />
            </mesh>
            {/* Upper tilted produce crate */}
            <mesh position={[0, 0.64, 0]} rotation={[0, 0, xi === 0 ? 0.14 : -0.14]} castShadow receiveShadow>
              <boxGeometry args={[0.80, 0.32, 1.04]} />
              <meshStandardMaterial color="#214930" roughness={0.58} />
            </mesh>
            {/* White foam produce wrap trays / fresh fruit mounds inside upper crate */}
            {[-0.30, 0, 0.30].map((pz, pi) => (
              <group key={pi} position={[0, 0.83, pz]}>
                {variant === 'tomato_apple' && ci === 0 ? (
                  <>
                    <mesh castShadow>
                      <boxGeometry args={[0.62, 0.04, 0.26]} />
                      <meshStandardMaterial color="#f8fafc" roughness={0.45} />
                    </mesh>
                    {[-0.18, 0, 0.18].map((fx, fi) => (
                      <mesh key={fi} position={[fx, 0.06, 0]} castShadow>
                        <sphereGeometry args={[0.072, 10, 8]} />
                        <meshStandardMaterial color="#dc2626" roughness={0.32} />
                      </mesh>
                    ))}
                  </>
                ) : (
                  [-0.22, 0, 0.22].map((fx, fi) => (
                    <mesh key={fi} position={[fx, 0.05, (fi % 2) * 0.04]} castShadow>
                      <sphereGeometry args={[0.088, 10, 8]} />
                      <meshStandardMaterial
                        color={produceColors[(ci * 3 + xi * 2 + pi + fi) % produceColors.length]}
                        roughness={0.40}
                      />
                    </mesh>
                  ))
                )}
              </group>
            ))}
          </group>
        ))
      )}

      {/* Front Acrylic "Zespri Kiwi" Vitamin C Display Card (Photo 1 foreground!) */}
      <group position={[0.42, 0.96, -1.68]} rotation={[0.18, Math.PI, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.68, 0.32, 0.02]} />
          <meshStandardMaterial color="#fef9c3" roughness={0.35} />
        </mesh>
        <mesh position={[-0.16, -0.02, 0.014]}>
          <circleGeometry args={[0.10, 14]} />
          <meshBasicMaterial color="#84cc16" />
        </mesh>
        <Text position={[0.14, 0.05, 0.016]} fontSize={0.058} fontWeight={700} color="#15803d" anchorX="center" anchorY="middle">
          Zespri KIWI
        </Text>
        <Text position={[0.14, -0.06, 0.016]} fontSize={0.045} fontWeight={700} color="#ca8a04" anchorX="center" anchorY="middle">
          VITAMIN C MỖI NGÀY
        </Text>
      </group>

      {/* Overhead Dark-Green Produce LED Light Frame + Hanging Chalkboard Price Signs (Photo 1!) */}
      <group position={[0, 3.05, 0]}>
        {/* Suspension wires to ceiling */}
        {([-1.45, 1.45] as const).map((sz) => (
          <mesh key={sz} position={[0, 0.94, sz]}>
            <cylinderGeometry args={[0.008, 0.008, 1.88, 6]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
          </mesh>
        ))}
        {/* Green aluminum overhead light bar */}
        <mesh castShadow>
          <boxGeometry args={[0.14, 0.08, 3.30]} />
          <meshStandardMaterial color="#2f6f3e" roughness={0.38} />
        </mesh>
        <mesh position={[0, -0.045, 0]}>
          <boxGeometry args={[0.10, 0.02, 3.20]} />
          <meshStandardMaterial color="#ffffff" emissive="#fffbeb" emissiveIntensity={2.2} toneMapped={false} />
        </mesh>

        {/* Hanging Black Chalkboard Price Board ("Cà chua bắc 35.000đ / Cà chua bi 45.000đ") */}
        <group position={[0, -0.44, -0.75]} rotation={[0, Math.PI, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.84, 0.52, 0.03]} />
            <meshStandardMaterial color="#1f2429" roughness={0.78} />
          </mesh>
          <Text position={[0, 0.11, 0.02]} fontSize={0.072} fontWeight={700} color="#fde047" anchorX="center" anchorY="middle">
            {variant === 'tomato_apple' ? 'Cà chua bắc: 35.000đ' : 'Chuối Laba: 29.000đ'}
          </Text>
          <Text position={[0, -0.09, 0.02]} fontSize={0.072} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
            {variant === 'tomato_apple' ? 'Cà chua bi: 45.000đ' : 'Bí đỏ hồ lô: 24.000đ'}
          </Text>
        </group>

        {/* Suspended Vertical Green "WinEco Sạch" Banner (Photo 1 upper right!) */}
        <group position={[0.45, 0.56, 0.85]} rotation={[0, Math.PI, 0]}>
          <mesh>
            <boxGeometry args={[0.58, 0.92, 0.024]} />
            <meshStandardMaterial color="#4ca638" roughness={0.42} />
          </mesh>
          <Text position={[0, 0.24, 0.018]} fontSize={0.088} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
            WinEco
          </Text>
          <Text position={[0, -0.02, 0.018]} fontSize={0.145} fontWeight={700} color="#fef08a" anchorX="center" anchorY="middle">
            Sạch
          </Text>
          <Text position={[0, -0.24, 0.018]} fontSize={0.056} fontWeight={600} color="#ffffff" anchorX="center" anchorY="middle">
            NÔNG SẢN AN TOÀN
          </Text>
        </group>
      </group>
    </group>
  );
}

/**
 * Strictly Wall-Flush Supermarket Shelving Unit ("tủ sát tường", depth = 0.76 m, back face at local z = -0.38 -> ZERO gap!).
 * Matches Photo 2 left & right densely packed perimeter walls with yellow price rails.
 */
function WinMartWallShelfUnit({
  position,
  rotationY = 0,
  length = 4.2,
  kind = 'snacks'
}: {
  position: [number, number, number];
  rotationY?: number;
  length?: number;
  kind?: 'snacks' | 'oils' | 'beverages' | 'household';
}) {
  const colors =
    kind === 'snacks'
      ? ['#dc2626', '#facc15', '#f97316', '#16a34a', '#e11d48', '#fbbf24', '#3b82f6']
      : kind === 'oils'
        ? ['#eab308', '#ca8a04', '#991b1b', '#d97706', '#15803d', '#f59e0b']
        : kind === 'beverages'
          ? ['#dc2626', '#1d4ed8', '#15803d', '#f97316', '#0ea5e9', '#a855f7']
          : ['#38bdf8', '#f472b6', '#a3e635', '#fb923c', '#e2e8f0', '#6366f1'];

  const colCount = Math.max(10, Math.round(length * 3.1));
  const stepX = (length - 0.36) / (colCount - 1);

  return (
    <group position={position} rotation={[0, rotationY, 0]} name={`winmartWallShelf-${kind}`}>
      {/* Solid Back Panel strictly flush at local z = -0.37 (outer back at z = -0.38 = exact wall plane!) */}
      <mesh position={[0, 1.19, -0.37]} receiveShadow>
        <boxGeometry args={[length, 2.38, 0.02]} />
        <meshStandardMaterial color="#e5e7eb" roughness={0.52} />
      </mesh>
      {/* Heavy Bottom Plinth & Kickplate flush from z = -0.38 to +0.36 */}
      <mesh position={[0, 0.11, -0.01]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.22, 0.74]} />
        <meshStandardMaterial color="#333842" roughness={0.48} />
      </mesh>
      {/* Top Canopy Trim Bar */}
      <mesh position={[0, 2.36, -0.03]}>
        <boxGeometry args={[length, 0.08, 0.70]} />
        <meshStandardMaterial color="#e31828" roughness={0.35} />
      </mesh>

      {/* 5 Densely Stocked Shelves with Crisp Yellow Price Strips */}
      {[0.24, 0.66, 1.08, 1.50, 1.92].map((sy, ti) => (
        <group key={ti} position={[0, sy, -0.04]}>
          <mesh receiveShadow>
            <boxGeometry args={[length - 0.04, 0.028, 0.66]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.42} />
          </mesh>
          {/* Bright Yellow Shelf Edge Price Strip */}
          <mesh position={[0, 0, 0.334]}>
            <boxGeometry args={[length - 0.04, 0.036, 0.008]} />
            <meshStandardMaterial color="#ffd400" roughness={0.38} />
          </mesh>
          {/* Merchandise Row */}
          {Array.from({ length: colCount }, (_, ci) => -(length - 0.36) / 2 + ci * stepX).map((px, ci) => {
            const col = colors[(ti * 5 + ci * 3) % colors.length];
            const isBottle = kind === 'oils' || (kind === 'beverages' && ti >= 2);
            return isBottle ? (
              <mesh key={ci} position={[px, 0.15, 0.08]} castShadow>
                <cylinderGeometry args={[0.042, 0.048, 0.26, 8]} />
                <meshStandardMaterial color={col} roughness={0.22} metalness={0.12} />
              </mesh>
            ) : (
              <mesh key={ci} position={[px, 0.145, 0.06]} castShadow>
                <boxGeometry args={[stepX * 0.80, 0.26, 0.34]} />
                <meshStandardMaterial color={col} roughness={0.42} />
              </mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
}

/**
 * Deep South Back Wall Showcase (Mounted strictly flush against Z = +38.65 -> ZERO wall gap!):
 * - West-Back (X = -8.6): Refrigerated Fresh Meat & Seafood Wall Counter ("THỊT TƯƠI · HẢI SẢN TƯƠI SỐNG")
 * - Center-Back (X = 0): Photo 1 Iconic "Bếp nhà mình" Deli & Hot-Food Showcase with Illuminated Script Sign
 * - East-Back (X = +8.6): Tall Wall-Flush Dry Goods & Seasoning Shelving ("GIA VỊ · ĐỒ KHÔ · HÓA MỸ PHẨM")
 */
function WinMartBackDeliAndSeafoodWall({ env }: { env: THREE.Texture }) {
  return (
    <group position={[0, 0, 38.25]} rotation={[0, Math.PI, 0]} name="winmartBackWallShowcase">
      {/* 1. CENTER-BACK: PHOTO 1 "Bếp nhà mình" ILLUMINATED DELI & HOT-FOOD COUNTER (X = -3.8 .. +3.8) */}
      <group position={[0, 0, 0]}>
        {/* Rear tiled kitchen bulkhead flush at local z = -0.39 (world Z = +38.64) */}
        <mesh position={[0, 1.65, -0.37]} receiveShadow>
          <boxGeometry args={[7.6, 3.30, 0.06]} />
          <meshStandardMaterial color="#f5f3ee" roughness={0.48} />
        </mesh>
        {/* Warm wooden deli counter body */}
        <mesh position={[0, 0.46, 0.02]} castShadow receiveShadow>
          <boxGeometry args={[7.4, 0.92, 0.74]} />
          <meshStandardMaterial color="#c4955e" roughness={0.52} />
        </mesh>
        {/* Stainless steel hot-food display bed */}
        <mesh position={[0, 0.94, 0.02]} receiveShadow>
          <boxGeometry args={[7.36, 0.04, 0.72]} />
          <meshStandardMaterial color="#dce3ec" roughness={0.22} metalness={0.82} />
        </mesh>
        {/* Hot-Food Stainless Trays filled with colorful prepared meals */}
        {Array.from({ length: 12 }, (_, i) => -3.1 + i * 0.56).map((tx, ti) => (
          <group key={ti} position={[tx, 0.99, 0.04]}>
            <mesh>
              <boxGeometry args={[0.46, 0.05, 0.46]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.75} />
            </mesh>
            <mesh position={[0, 0.04, 0]}>
              <boxGeometry args={[0.38, 0.05, 0.38]} />
              <meshStandardMaterial
                color={['#b45309', '#dc2626', '#15803d', '#eab308', '#9a3412', '#f97316'][ti % 6]}
                roughness={0.45}
              />
            </mesh>
          </group>
        ))}
        {/* Curved Transparent Glass Deli Sneeze Guard */}
        <mesh position={[0, 1.24, 0.36]} rotation={[-0.22, 0, 0]} renderOrder={4}>
          <boxGeometry args={[7.32, 0.56, 0.025]} />
          <meshPhysicalMaterial
            color="#eef8fb"
            transparent
            opacity={0.24}
            roughness={0.06}
            clearcoat={1}
            envMap={env}
            depthWrite={false}
          />
        </mesh>
        {/* Overhead "Bếp nhà mình" Glowing Script Marquee & Dark Menu Boards (Photo 1 center!) */}
        <mesh position={[0, 2.66, 0.06]} castShadow>
          <boxGeometry args={[7.5, 0.72, 0.16]} />
          <meshStandardMaterial color="#2a2d34" roughness={0.55} />
        </mesh>
        <Text
          position={[0, 2.70, 0.16]}
          fontSize={0.42}
          fontWeight={700}
          color="#fff7e6"
          anchorX="center"
          anchorY="middle"
        >
          Bếp nhà mình
        </Text>
        <Text
          position={[0, 2.40, 0.16]}
          fontSize={0.11}
          fontWeight={600}
          color="#fde047"
          anchorX="center"
          anchorY="middle"
        >
          THỰC PHẨM CHẾ BIẾN SẴN · BÁNH MÌ NÓNG · SUSHI · CƠM TRƯA
        </Text>
      </group>

      {/* 2. WEST-BACK (local X = +8.6 -> world X = -8.6): FRESH MEAT & SEAFOOD WALL CHILLER */}
      <group position={[8.6, 0, 0]}>
        <mesh position={[0, 1.19, -0.37]} receiveShadow>
          <boxGeometry args={[8.2, 2.38, 0.06]} />
          <meshStandardMaterial color="#e0f2fe" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.48, 0.02]} castShadow receiveShadow>
          <boxGeometry args={[8.1, 0.96, 0.74]} />
          <meshStandardMaterial color="#1f2937" roughness={0.42} />
        </mesh>
        {/* Crushed Ice Bed & Fresh Seafood / Meat Trays */}
        <mesh position={[0, 0.98, 0.02]}>
          <boxGeometry args={[7.96, 0.05, 0.66]} />
          <meshStandardMaterial color="#e0f7ff" roughness={0.22} />
        </mesh>
        {Array.from({ length: 14 }, (_, i) => -3.55 + i * 0.54).map((sx, si) => (
          <mesh key={si} position={[sx, 1.04, 0.04]} castShadow>
            <boxGeometry args={[0.42, 0.08, 0.44]} />
            <meshStandardMaterial color={si % 3 === 0 ? '#f87171' : si % 3 === 1 ? '#fb923c' : '#94a3b8'} roughness={0.36} />
          </mesh>
        ))}
        {/* Glass Front Seafood Shield */}
        <mesh position={[0, 1.26, 0.36]} rotation={[-0.22, 0, 0]} renderOrder={4}>
          <boxGeometry args={[8.0, 0.54, 0.024]} />
          <meshPhysicalMaterial
            color="#dff6ff"
            transparent
            opacity={0.25}
            roughness={0.06}
            clearcoat={1}
            envMap={env}
            depthWrite={false}
          />
        </mesh>
        {/* Red Canopy Sign */}
        <mesh position={[0, 2.52, 0.06]}>
          <boxGeometry args={[8.2, 0.42, 0.24]} />
          <meshStandardMaterial color="#e31837" roughness={0.32} />
        </mesh>
        <Text position={[0, 2.52, 0.19]} fontSize={0.18} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          THỊT TƯƠI · HẢI SẢN TƯƠI SỐNG
        </Text>
      </group>

      {/* 3. EAST-BACK (local X = -8.6 -> world X = +8.6): WALL-FLUSH DRY GOODS & SEASONING SHELVES */}
      <WinMartWallShelfUnit position={[-6.55, 0, -0.02]} length={4.0} kind="oils" />
      <WinMartWallShelfUnit position={[-10.65, 0, -0.02]} length={4.0} kind="household" />
    </group>
  );
}

/**
 * Photo 3 Suspended Numbered Aisle Markers ("13", "12", "11", "10", "09") & "GIẢM GIÁ MỖI NGÀY" Danglers
 */
function WinMartAisleNumberSign({
  position,
  numberLabel
}: {
  position: [number, number, number];
  numberLabel: string;
}) {
  return (
    <group position={position} name={`winmartAisleSign-${numberLabel}`}>
      {/* Twin suspension rods up to Y = 4.94 */}
      <mesh position={[-0.16, 0.62, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 1.24, 6]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.75} />
      </mesh>
      <mesh position={[0.16, 0.62, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 1.24, 6]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.75} />
      </mesh>
      <mesh castShadow>
        <boxGeometry args={[0.50, 0.50, 0.055]} />
        <meshStandardMaterial color="#3c414a" roughness={0.48} />
      </mesh>
      {/* Signature angled red bottom stripe */}
      <mesh position={[0, -0.26, 0]}>
        <boxGeometry args={[0.50, 0.048, 0.06]} />
        <meshStandardMaterial color="#e31837" roughness={0.35} />
      </mesh>
      <Text position={[0, 0.02, -0.032]} rotation={[0, Math.PI, 0]} fontSize={0.27} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
        {numberLabel}
      </Text>
      <Text position={[0, 0.02, 0.032]} fontSize={0.27} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
        {numberLabel}
      </Text>
    </group>
  );
}

function WinMartSaleDangler({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} name="winmartSaleDangler">
      <mesh position={[0, 0.56, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 1.12, 6]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      {/* Festive red-and-white parachute canopy (Photo 3 upper right!) */}
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.42, 0.24, 0.26, 12, 1, true]} />
        <meshStandardMaterial color="#e31828" side={THREE.DoubleSide} roughness={0.42} />
      </mesh>
      <mesh position={[0, -0.04, 0]}>
        <boxGeometry args={[0.88, 0.42, 0.024]} />
        <meshStandardMaterial color="#ffffff" roughness={0.38} />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[0, -0.04, side * 0.016]} rotation={[0, side === -1 ? Math.PI : 0, 0]}>
          <Text position={[0, 0.07, 0]} fontSize={0.115} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
            GIẢM GIÁ
          </Text>
          <Text position={[0, -0.09, 0]} fontSize={0.078} fontWeight={700} color="#1f2937" anchorX="center" anchorY="middle">
            MỖI NGÀY!
          </Text>
        </group>
      ))}
    </group>
  );
}

function SupermarketGondolaAisle({
  position,
  rotationY = 0,
  title,
  subTitle,
  kind,
  withHelloVietnamCrown = false,
  helloVietnamTex
}: {
  position: [number, number, number];
  rotationY?: number;
  title: string;
  subTitle?: string;
  kind: 'snacks' | 'drinks' | 'household';
  withHelloVietnamCrown?: boolean;
  helloVietnamTex?: THREE.Texture;
}) {
  const palette =
    kind === 'snacks'
      ? ['#e62e3a', '#f7c830', '#7b3f20', '#2ca05a', '#f28c28', '#d91e36']
      : kind === 'drinks'
        ? ['#1e5631', '#7c2d12', '#d97706', '#c8102e', '#1d4ed8', '#ca8a04']
        : ['#cbd5e1', '#38bdf8', '#f97316', '#e2e8f0', '#a3e635', '#f472b6'];

  // Expanded gondola length = 4.26 m to fit the 3x-depth supermarket AABBs (depth 4.40 m)
  return (
    <group position={position} rotation={[0, rotationY, 0]} name={`winmartGondola-${kind}`}>
      {/* Warm Light-Oak Wooden Base Plinth */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[0.98, 0.16, 4.26]} />
        <meshStandardMaterial color="#cfa36e" roughness={0.55} />
      </mesh>
      {/* Metallic-Gray Steel Upright End Frames & Center Spine */}
      {([-2.10, 0, 2.10] as const).map((fz) => (
        <group key={fz} position={[0, 1.04, fz]}>
          <mesh position={[-0.46, 0, 0]} castShadow>
            <boxGeometry args={[0.04, 1.92, 0.04]} />
            <meshStandardMaterial color="#8f99a6" roughness={0.30} metalness={0.76} />
          </mesh>
          <mesh position={[0.46, 0, 0]} castShadow>
            <boxGeometry args={[0.04, 1.92, 0.04]} />
            <meshStandardMaterial color="#8f99a6" roughness={0.30} metalness={0.76} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.06, 1.88, 4.20]} />
        <meshStandardMaterial color="#949eab" roughness={0.34} metalness={0.68} />
      </mesh>

      {/* Cream-Yellow Trilingual Category Header Board */}
      <mesh position={[0, 2.12, 0]} castShadow>
        <boxGeometry args={[0.96, 0.32, 4.24]} />
        <meshStandardMaterial color="#fdf4c7" roughness={0.42} />
      </mesh>
      <Text
        position={[0, 2.14, -2.13]}
        rotation={[0, Math.PI, 0]}
        fontSize={0.072}
        fontWeight={700}
        color="#6a5c38"
        anchorX="center"
        anchorY="middle"
      >
        {title}
      </Text>
      {([-1, 1] as const).map((side) => (
        <group
          key={side}
          position={[side * 0.49, 2.12, 0]}
          rotation={[0, side === 1 ? Math.PI / 2 : -Math.PI / 2, 0]}
        >
          <Text position={[0, 0.03, 0]} fontSize={0.11} fontWeight={700} color="#6a5c38" anchorX="center" anchorY="middle">
            {title}
          </Text>
          {subTitle && (
            <Text position={[0, -0.09, 0]} fontSize={0.07} fontWeight={600} color="#8c7b50" anchorX="center" anchorY="middle">
              {subTitle}
            </Text>
          )}
        </group>
      ))}

      {/* Glowing Red "HELLO Vietnam" Cultural Lotus & Nón-Lá Lightbox Crown */}
      {withHelloVietnamCrown && helloVietnamTex && (
        <group position={[0, 2.72, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.98, 0.88, 4.26]} />
            <meshStandardMaterial color="#e81020" emissive="#d91020" emissiveIntensity={0.28} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, -2.142]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.94, 0.82]} />
            <meshBasicMaterial map={helloVietnamTex} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
          </mesh>
          {([-1, 1] as const).map((side) => (
            <mesh
              key={side}
              position={[side * 0.502, 0, 0]}
              rotation={[0, side === 1 ? Math.PI / 2 : -Math.PI / 2, 0]}
            >
              <planeGeometry args={[4.20, 0.82]} />
              <meshBasicMaterial map={helloVietnamTex} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
            </mesh>
          ))}
        </group>
      )}

      {/* 4 Tiers of Matte-Black Steel Shelves + Yellow Price Rails Stocked Densely */}
      {[0.36, 0.80, 1.24, 1.66].map((sy, ti) => (
        <group key={ti} position={[0, sy, 0]}>
          <mesh receiveShadow>
            <boxGeometry args={[0.94, 0.032, 4.20]} />
            <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.74} />
          </mesh>
          {/* Crisp Yellow Price Tag Rail on Both Sides (offset clean from steel edge!) */}
          <mesh position={[-0.478, 0, 0]}>
            <boxGeometry args={[0.006, 0.022, 4.18]} />
            <meshStandardMaterial color="#ffd400" roughness={0.38} />
          </mesh>
          <mesh position={[0.478, 0, 0]}>
            <boxGeometry args={[0.006, 0.022, 4.18]} />
            <meshStandardMaterial color="#ffd400" roughness={0.38} />
          </mesh>
          {([-0.26, 0.26] as const).map((sx, si) =>
            Array.from({ length: 13 }, (_, zi) => -1.80 + zi * 0.30).map((sz, zi) => {
              const col = palette[(ti * 3 + si * 5 + zi) % palette.length];
              if (kind === 'drinks') {
                const isCase = ti === 0;
                return isCase ? (
                  <mesh key={`${si}-${zi}`} position={[sx, 0.13, sz]} castShadow>
                    <boxGeometry args={[0.26, 0.22, 0.24]} />
                    <meshStandardMaterial color={zi % 2 === 0 ? '#c8102e' : '#1e7e34'} roughness={0.4} />
                  </mesh>
                ) : (
                  <mesh key={`${si}-${zi}`} position={[sx, 0.15, sz]} castShadow>
                    <cylinderGeometry args={[0.042, 0.048, 0.26, 10]} />
                    <meshStandardMaterial color={col} roughness={0.18} metalness={0.15} />
                  </mesh>
                );
              }
              if (kind === 'household') {
                const isPot = ti === 1;
                return isPot ? (
                  <mesh key={`${si}-${zi}`} position={[sx, 0.12, sz]} castShadow>
                    <cylinderGeometry args={[0.10, 0.095, 0.19, 14]} />
                    <meshStandardMaterial color="#d8dfe8" roughness={0.22} metalness={0.82} />
                  </mesh>
                ) : (
                  <mesh key={`${si}-${zi}`} position={[sx, 0.13, sz]} castShadow>
                    <boxGeometry args={[0.24, 0.22, 0.22]} />
                    <meshStandardMaterial color={col} roughness={0.42} />
                  </mesh>
                );
              }
              return (
                <mesh key={`${si}-${zi}`} position={[sx, 0.12, sz]} castShadow>
                  <boxGeometry args={[0.22, 0.21, 0.22]} />
                  <meshStandardMaterial color={col} roughness={0.42} />
                </mesh>
              );
            })
          )}
        </group>
      ))}
    </group>
  );
}

/**
 * Strictly Wall-Flush Tall Glass Chiller Unit ("tủ sát tường"):
 * Back casing outer face sits at exact local z = -0.36 -> mounting at X = -13.89 (rotY = +PI/2)
 * puts its back flush at X = -14.25 (West Wall inner face) with ZERO gap!
 */
function WallGlassFreezerUnit({
  position,
  rotationY = 0,
  title,
  length = 4.30,
  env
}: {
  position: [number, number, number];
  rotationY?: number;
  title: string;
  length?: number;
  env: THREE.Texture;
}) {
  const itemColors = ['#5bc0eb', '#f25f5c', '#ffe066', '#70c1b3', '#f79d65', '#ffffff'];
  const colCount = Math.max(10, Math.round(length * 2.8));
  const stepX = (length - 0.50) / (colCount - 1);

  return (
    <group position={position} rotation={[0, rotationY, 0]} name="winmartWallFreezer">
      {/* Main Cabinet Body: depth 0.68 centered at z = -0.02 -> back face strictly at z = -0.36 */}
      <mesh position={[0, 1.19, -0.02]} castShadow receiveShadow>
        <boxGeometry args={[length, 2.38, 0.68]} />
        <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.76} />
      </mesh>
      {/* Illuminated icy interior rear panel */}
      <mesh position={[0, 1.22, -0.28]}>
        <planeGeometry args={[length - 0.18, 1.86]} />
        <meshBasicMaterial color="#e3f6ff" />
      </mesh>
      {/* Top Red Header Canopy flush at back z = -0.36 */}
      <mesh position={[0, 2.26, 0.02]}>
        <boxGeometry args={[length + 0.02, 0.26, 0.76]} />
        <meshStandardMaterial color="#e31837" roughness={0.32} />
      </mesh>
      <Text position={[0, 2.26, 0.41]} fontSize={0.135} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
        {title}
      </Text>
      {[0.52, 0.96, 1.40, 1.82].map((sy, ti) => (
        <group key={ti} position={[0, sy, 0.0]}>
          <mesh>
            <boxGeometry args={[length - 0.20, 0.024, 0.52]} />
            <meshStandardMaterial color="#dce6ee" roughness={0.3} />
          </mesh>
          {Array.from({ length: colCount }, (_, bi) => -(length - 0.50) / 2 + bi * stepX).map((bx, bi) => (
            <mesh key={bi} position={[bx, 0.11, 0.06]} castShadow>
              <boxGeometry args={[0.22, 0.19, 0.24]} />
              <meshStandardMaterial color={itemColors[(ti * 3 + bi) % itemColors.length]} roughness={0.38} />
            </mesh>
          ))}
        </group>
      ))}
      {[-1.58, -0.53, 0.53, 1.58].map((dx, di) => (
        <group key={di} position={[dx, 1.20, 0.33]}>
          <mesh renderOrder={4}>
            <boxGeometry args={[1.00, 1.84, 0.030]} />
            <meshPhysicalMaterial
              color="#dff6ff"
              transparent
              opacity={0.22}
              roughness={0.06}
              clearcoat={1}
              envMap={env}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0.42, 0, 0.032]}>
            <cylinderGeometry args={[0.010, 0.010, 0.48, 8]} />
            <meshStandardMaterial color="#dce3ec" roughness={0.18} metalness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function WinMartChunkBlockoutMesh({ chunkId }: { chunkId: WinMartChunkId }) {
  const geo = useMemo(() => getMergedWinMartChunkBlockoutGeometry(chunkId), [chunkId]);
  return <mesh geometry={geo} material={getSharedBlockoutProxyMaterial()} />;
}

const WINMART_CHUNK_WORLD_BOUNDS = {
  frontCheckouts: transformLocalBox(
    'wm-chunk-front-checkouts',
    BLUEPRINT_TRANSFORMS.winmart,
    -13.6,
    13.6,
    10.0,
    15.6
  ),
  freshProduce: transformLocalBox(
    'wm-chunk-fresh-produce',
    BLUEPRINT_TRANSFORMS.winmart,
    -10.6,
    14.2,
    14.4,
    23.4
  ),
  westChillers: transformLocalBox(
    'wm-chunk-west-chillers',
    BLUEPRINT_TRANSFORMS.winmart,
    -14.5,
    -7.2,
    14.0,
    35.4
  ),
  aislesFront: transformLocalBox(
    'wm-chunk-aisles-front',
    BLUEPRINT_TRANSFORMS.winmart,
    -6.4,
    11.4,
    21.8,
    27.8
  ),
  aislesRear: transformLocalBox(
    'wm-chunk-aisles-rear',
    BLUEPRINT_TRANSFORMS.winmart,
    -6.4,
    14.2,
    27.8,
    35.2
  ),
  rearDeli: transformLocalBox(
    'wm-chunk-rear-deli',
    BLUEPRINT_TRANSFORMS.winmart,
    -14.2,
    12.8,
    35.2,
    39.0
  )
} as const;

export function WinMartSupermarketExpansion({
  env,
  forceFullDetail = false
}: {
  env: THREE.Texture;
  forceFullDetail?: boolean;
}) {
  const activeFloor = useActiveMallFloor();
  const isFloor1 = activeFloor === 1;
  const helloVietnamTex = useMemo(createHelloVietnamLightboxTexture, []);
  const { downConeAlpha, softRadialAlpha } = useRetailLightingAlphaTextures();

  // Commercial porcelain tiled floor across full 3×-depth WinMart (28.8 m × 28.6 m, Z = 10.2 .. 38.8)
  const marketFloorMaps = useMemo(
    () =>
      createRetailTileMaps({
        baseColors: ['#f6f6f3', '#f1f2ef', '#f9f9f7', '#ededeb'],
        groutColor: '#d0d3d6',
        veinLight: 'rgba(255,255,255,0.36)',
        veinDark: 'rgba(155,162,170,0.14)',
        gridCount: 4,
        repeatX: 11,
        repeatY: 11,
        speckle: true
      }),
    []
  );
  const marketWallMaps = useMemo(
    () =>
      createArchitecturalPlasterMaps({
        baseColor: '#f7f6f2',
        highlightColor: 'rgba(255,255,255,0.28)',
        shadowColor: 'rgba(190,186,178,0.14)',
        repeatX: 10,
        repeatY: 2
      }),
    []
  );

  // Recessed supermarket ceiling downlights ONLY on South covered half (local lx <= +2.31 -> World Z >= 28.0!)
  const marketDownlights: Array<[number, number]> = useMemo(
    () => [
      [-7.8, 11.45],
      [-3.45, 13.05],
      [0.0, 13.05],
      [-8.6, 17.6],
      [0.1, 18.0],
      [-8.6, 22.4],
      [-3.4, 24.4],
      [0.6, 24.4],
      [-8.6, 30.5],
      [-3.4, 31.6],
      [0.6, 31.6],
      [0.0, 36.2]
    ],
    []
  );

  useEffect(() => {
    return () => {
      helloVietnamTex.dispose();
      marketFloorMaps.colorMap.dispose();
      marketFloorMaps.bumpMap.dispose();
      marketWallMaps.colorMap.dispose();
      marketWallMaps.bumpMap.dispose();
    };
  }, [helloVietnamTex, marketFloorMaps, marketWallMaps]);

  return (
    <group name="winMartSupermarketWing">
      {/* Consolidated Crisp Bright Retail Supermarket Interior Lighting */}
      <pointLight position={[0, 4.45, 24.5]} color="#f8fbff" intensity={3.2} distance={32.0} decay={2} />

      {/* 1. GLOSSY WHITE PORCELAIN SUPERMARKET TILED FLOOR (28.8 m × 28.6 m, Z = 10.2 .. 38.8, clear above mall floor) */}
      <mesh position={[0, 0.014, 24.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[28.8, 28.6]} />
        <meshStandardMaterial
          color="#ffffff"
          map={marketFloorMaps.colorMap}
          bumpMap={marketFloorMaps.bumpMap}
          bumpScale={0.008}
          roughness={0.21}
          metalness={0.07}
          envMap={env}
          envMapIntensity={0.68}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>

      {/* Bright White Drop Ceiling ONLY on South Covered Half (7cm clear below structural Floor 2 slab!) */}
      <mesh name="floor2-ceiling-slab-winmart-south" position={[-6.05, 5.36, 24.5]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[16.71, 28.6]} />
        <meshStandardMaterial color="#f7f9fc" emissive="#eef3fa" emissiveIntensity={0.28} roughness={0.68} metalness={0.04} />
      </mesh>
      {[12.2, 16.0, 19.8, 23.6, 27.4, 31.2, 35.0].map((lz) =>
        [-9.2, -1.6].map((lx) => (
          <group key={`${lx}-${lz}`} position={[lx, 5.30, lz]}>
            <mesh>
              <boxGeometry args={[6.2, 0.048, 0.15]} />
              <meshStandardMaterial color="#ffffff" emissive="#f4f8ff" emissiveIntensity={3.2} toneMapped={false} />
            </mesh>
            <mesh position={[0, -1.25, 0]}>
              <planeGeometry args={[6.0, 2.45]} />
              <meshBasicMaterial
                color="#eef5ff"
                alphaMap={downConeAlpha}
                transparent
                opacity={0.018}
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
        ))
      )}

      {/* Perimeter Metallic-Gray Track Spotlights along Covered South Wall Shelf (lx = -13.2) */}
      <group position={[-13.2, 5.32, 24.5]}>
        <mesh>
          <boxGeometry args={[0.05, 0.04, 26.8]} />
          <meshStandardMaterial color="#8f99a6" roughness={0.30} metalness={0.76} />
        </mesh>
        {[13.5, 16.5, 19.5, 22.5, 25.5, 28.5, 31.5, 34.5].map((sz) => (
          <mesh key={sz} position={[0, -0.09, sz - 24.5]} rotation={[0, 0, 0.45]}>
            <cylinderGeometry args={[0.045, 0.055, 0.16, 10]} />
            <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.76} />
          </mesh>
        ))}
      </group>

      {/* Focused Recessed Supermarket Downlights & Floor Glow Pools (mounted cleanly below drop ceiling!) */}
      <RetailCeilingDownlightGrid
        ceilingY={5.35}
        positions={marketDownlights}
        coneAlpha={downConeAlpha}
        poolAlpha={softRadialAlpha}
        bezelColor="#dce2eb"
        emissiveColor="#ffffff"
        coneColor="#f0f6ff"
        coneLength={3.1}
        coneOpacity={0.05}
        floorPoolY={0.026}
        floorPoolOpacity={0.062}
      />

      {/* Grounded Ambient-Occlusion Contact Shadows under Key Islands, Checkouts & Gondolas */}
      <SoftContactShadow position={[-3.45, 0.022, 13.05]} width={1.65} depth={2.55} opacity={0.26} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[0.0, 0.022, 13.05]} width={1.65} depth={2.55} opacity={0.26} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[3.45, 0.022, 13.05]} width={1.65} depth={2.55} opacity={0.26} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.022, 17.60]} width={2.15} depth={3.85} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.022, 22.40]} width={2.15} depth={3.85} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[8.50, 0.022, 16.95]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[8.50, 0.022, 19.55]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.022, 27.45]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.022, 30.55]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.022, 33.65]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      {[-3.4, 0.6, 4.6, 8.8].map((gx) => (
        <group key={gx}>
          <SoftContactShadow position={[gx, 0.022, 24.4]} width={1.45} depth={4.65} opacity={0.26} alphaMap={softRadialAlpha} />
          <SoftContactShadow position={[gx, 0.022, 31.6]} width={1.45} depth={4.65} opacity={0.26} alphaMap={softRadialAlpha} />
        </group>
      ))}

      {/* 2. EXACT-FIT COOLER & SHELF BACKING WALLS (SIZED TO TALL COOLERS ONLY) + REAL REAR PHOTO POSTERS */}
      {/* Local West (World South) backing strictly behind the tall wall coolers (Z ∈ [13.2, 36.8], length 23.8m, height 3.85m) */}
      <mesh position={[-14.4, 1.925, 25.0]} receiveShadow>
        <boxGeometry args={[0.24, 3.85, 23.8]} />
        <meshStandardMaterial
          color="#ffffff"
          map={getLightSoftPatternWallTexture('white', 6, 2)}
          roughness={0.54}
          envMap={env}
          envMapIntensity={0.18}
        />
      </mesh>
      {/* Real Photo Posters mounted edge-to-edge on exterior South rear of WinMart cooler backing */}
      <mesh position={[-14.55, 1.925, 19.05]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[11.8, 3.74]} />
        <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.uniqloLightbox)} color="#fffdf9" roughness={0.44} metalness={0.04} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <mesh position={[-14.55, 1.925, 30.95]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[11.8, 3.74]} />
        <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.canifaLookbook)} color="#fffdf9" roughness={0.44} metalness={0.04} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <group position={[-14.23, 3.36, 25.0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[23.6, 0.64, 0.04]} />
          <meshStandardMaterial color="#f2e205" roughness={0.38} />
        </mesh>
        <Text position={[7.4, 0, 0.03]} fontSize={0.30} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          CHẤT LƯỢNG HƠN
        </Text>
        <Text position={[0.0, 0, 0.03]} fontSize={0.30} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          TƯƠI NGON MỖI NGÀY
        </Text>
        <Text position={[-7.4, 0, 0.03]} fontSize={0.30} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          RẺ HƠN - CHẤT LƯỢNG HƠN
        </Text>
      </group>

      {/* East side (local X = +14.25 -> World North Z = 13.3 facing Escalator Hall): 100% OPEN concourse frontage */}
      {/* Single pooled Security Guard migrates between this Escalator-Hall post and the Main Checkout post */}

      {/* Local South (World East) backing strictly behind the tall rear chilled/dry wall shelves (X ∈ [-13.4, +13.0], width 26.4m, height 3.85m) */}
      <mesh position={[-0.2, 1.925, 38.8]} receiveShadow>
        <boxGeometry args={[26.4, 3.85, 0.24]} />
        <meshStandardMaterial
          color="#ffffff"
          map={getLightSoftPatternWallTexture('white', 7, 2)}
          roughness={0.54}
          envMap={env}
          envMapIntensity={0.18}
        />
      </mesh>
      {/* Real Photo Posters mounted edge-to-edge on exterior East rear of WinMart back wall coolers */}
      <mesh position={[-6.8, 1.925, 38.95]} receiveShadow>
        <planeGeometry args={[13.0, 3.74]} />
        <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.uniqloTotem)} color="#fffdf9" roughness={0.44} metalness={0.04} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <mesh position={[6.4, 1.925, 38.95]} receiveShadow>
        <planeGeometry args={[13.0, 3.74]} />
        <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.vascaraLuxury)} color="#fffdf9" roughness={0.44} metalness={0.04} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <group position={[-0.2, 3.38, 38.63]} rotation={[0, Math.PI, 0]}>
        <mesh>
          <boxGeometry args={[26.2, 0.72, 0.04]} />
          <meshStandardMaterial color="#f2e205" roughness={0.38} />
        </mesh>
        <Text position={[7.6, 0, 0.03]} fontSize={0.30} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          RẺ HƠN - CHẤT LƯỢNG HƠN
        </Text>
        <Text position={[0.0, 0, 0.03]} fontSize={0.30} fontWeight={700} color="#475569" anchorX="center" anchorY="middle">
          KHUYẾN MẠI Promotion
        </Text>
        <Text position={[-7.8, 0, 0.03]} fontSize={0.38} fontWeight={700} color="#3f4650" anchorX="center" anchorY="middle">
          SALE · GIÁ SỐC
        </Text>
      </group>

      {/* 3. SLEEK GLOSSY BRIGHT-RED ARCHITECTURAL PORTAL FASCIA BEAM WITH GLOWING WHITE 3D "WinMart" */}
      <group position={[0, 0, 10.16]}>
        <mesh position={[0, 4.48, -0.45]}>
          <boxGeometry args={[28.0, 0.10, 1.1]} />
          <meshStandardMaterial color="#f5f3ee" roughness={0.48} />
        </mesh>
        <mesh position={[0, 4.02, 0]} castShadow>
          <boxGeometry args={[27.8, 0.82, 0.46]} />
          <meshPhysicalMaterial
            color="#e61626"
            roughness={0.18}
            metalness={0.08}
            clearcoat={0.92}
            clearcoatRoughness={0.12}
            envMap={env}
          />
        </mesh>
        <mesh position={[0, 4.45, 0]}>
          <boxGeometry args={[27.84, 0.04, 0.48]} />
          <meshStandardMaterial color="#8a121b" roughness={0.35} />
        </mesh>
        <mesh position={[0, 3.59, 0]}>
          <boxGeometry args={[27.84, 0.04, 0.48]} />
          <meshStandardMaterial color="#8a121b" roughness={0.35} />
        </mesh>
        {([-8.2, 0, 8.2] as const).map((lx, li) => (
          <Text
            key={li}
            position={[lx, 4.02, -0.265]}
            rotation={[0, Math.PI, 0]}
            fontSize={li === 1 ? 0.52 : 0.40}
            fontWeight={700}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            WinMart
          </Text>
        ))}
      </group>

      {/* ========================================================================
          SPATIAL SUB-CHUNK 1/6: FRONT CONCOURSE CHECKOUT LANES, SECURITY & CART BAY
          (1-Draw-Call Code Blockout Proxy -> Predictive Time-Sliced Hot-Swap!)
         ======================================================================== */}
      <SpatialChunkStreamGroup
        name="wm-chunk-front-checkouts"
        worldBounds={WINMART_CHUNK_WORLD_BOUNDS.frontCheckouts}
        floor={1}
        enterDist={27.0}
        fullDist={18.0}
        evictDist={38.0}
        forceFullDetail={forceFullDetail && isFloor1}
        proxy={<WinMartChunkBlockoutMesh chunkId="front-checkouts" />}
      >
        <WinMartInteractiveCheckoutLane laneIndex={0} displayNumber={24} xPos={-3.45} zPos={13.05} hasQueueNpc={false} />
        <WinMartInteractiveCheckoutLane laneIndex={1} displayNumber={23} xPos={0.0} zPos={13.05} hasQueueNpc />
        <WinMartInteractiveCheckoutLane laneIndex={2} displayNumber={22} xPos={3.45} zPos={13.05} hasQueueNpc={false} />

        {/* 1 Pooled Security Guard rig loaded once & dynamically migrating between WinMart's Checkout & Escalator-Hall posts */}
        <PooledWinMartSecurityGuard
          posts={[
            { position: WINMART_CHECKOUT_MAIN.guardLocal, rotationY: Math.PI },
            { position: [12.75, 0, 21.8], rotationY: Math.PI / 2 }
          ]}
        />

        {/* Dedicated WinMart Shopping Cart & Wheeled Pull-Basket Bay right inside the Main Entrance! */}
        <group position={[WINMART_CART_BAY.localX, 0, WINMART_CART_BAY.localZ]} name="winmartCartAndBasketBay">
          <mesh position={[0.25, 0.020, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.35, 1.08]} />
            <meshStandardMaterial color="#f5ecec" roughness={0.55} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
          </mesh>
          <mesh position={[0.25, 0.025, 0.52]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.35, 0.05]} />
            <meshStandardMaterial color="#e31828" roughness={0.42} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
          </mesh>
          {([-0.78, 0.44] as const).map((rx, ri) => (
            <group key={`rail-side-${ri}`} position={[rx, 0, 0]}>
              {([-0.44, 0.44] as const).map((rz, rzi) => (
                <mesh key={rzi} position={[0, 0.44, rz]} castShadow>
                  <cylinderGeometry args={[0.022, 0.022, 0.88, 10]} />
                  <meshStandardMaterial color="#d4dbe4" roughness={0.22} metalness={0.86} envMap={env} />
                </mesh>
              ))}
              <mesh position={[0, 0.84, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.022, 0.022, 0.90, 10]} />
                <meshStandardMaterial color="#d4dbe4" roughness={0.22} metalness={0.86} envMap={env} />
              </mesh>
            </group>
          ))}
          <group position={[0.25, 0, -0.48]}>
            <mesh position={[0, 0.72, 0]} castShadow>
              <cylinderGeometry args={[0.024, 0.028, 1.44, 12]} />
              <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.78} />
            </mesh>
            <mesh position={[0, 1.48, 0]} castShadow>
              <boxGeometry args={[1.38, 0.34, 0.06]} />
              <meshStandardMaterial color="#e31828" roughness={0.32} />
            </mesh>
            <Text position={[0, 1.53, 0.040]} fontSize={0.095} fontWeight={700} color="#fff200" anchorX="center" anchorY="middle">
              XE ĐẨY · GIỎ KÉO
            </Text>
            <Text position={[0, 1.41, 0.040]} fontSize={0.064} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
              Lấy miễn phí · WinMart
            </Text>
            <Text position={[0, 1.53, -0.040]} rotation={[0, Math.PI, 0]} fontSize={0.095} fontWeight={700} color="#fff200" anchorX="center" anchorY="middle">
              XE ĐẨY · GIỎ KÉO
            </Text>
            <Text position={[0, 1.41, -0.040]} rotation={[0, Math.PI, 0]} fontSize={0.064} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
              Lấy miễn phí · WinMart
            </Text>
          </group>

          {([-0.46, 0.10] as const).map((cx, ci) => (
            <group key={`bay-cart-col-${ci}`} position={[cx, 0, 0]}>
              <group position={[0, 0, -0.14]}>
                <WinMartSilverMeshCart3D env={env} />
              </group>
              <group position={[0, 0, 0.16]}>
                <WinMartSilverMeshCart3D env={env} />
              </group>
            </group>
          ))}

          {([0.78, 1.22] as const).map((bx, bi) => (
            <group key={`basket-stack-${bi}`} position={[bx, 0, 0.08]}>
              {[0, 0.12, 0.24].map((by, si) => (
                <group key={si} position={[0, by, 0]} rotation={[0, bi === 0 ? 0.05 : -0.05, 0]}>
                  <WinMartRollingBasket3D handleExtended={false} />
                </group>
              ))}
            </group>
          ))}
        </group>

        <KnockableShopFixture id="wm-basket-1" localPos={[-4.55, 0, 11.45]} rotationY={0.3} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.36} bumpHeight={0.14}>
          <WinMartRollingBasket3D handleExtended={false} />
        </KnockableShopFixture>
      </SpatialChunkStreamGroup>

      {/* ========================================================================
          SPATIAL SUB-CHUNK 2/6: FRESH PRODUCE ISLANDS & FESTIVE PROMO ZONE
         ======================================================================== */}
      <SpatialChunkStreamGroup
        name="wm-chunk-fresh-produce"
        worldBounds={WINMART_CHUNK_WORLD_BOUNDS.freshProduce}
        floor={1}
        enterDist={25.0}
        fullDist={16.5}
        evictDist={36.0}
        forceFullDetail={forceFullDetail && isFloor1}
        proxy={<WinMartChunkBlockoutMesh chunkId="fresh-produce" />}
      >
        <KnockableShopFixture id="wm-basket-2" localPos={[-5.15, 0, 16.40]} rotationY={-0.35} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.36} bumpHeight={0.14}>
          <WinMartRollingBasket3D handleExtended={false} />
        </KnockableShopFixture>
        <WinMartLowOpenShelf position={[13.75, 0, 14.80]} rotationY={-Math.PI / 2} length={4.6} variant="fresh" />
        <KnockableShopFixture id="wm-produce-1" localPos={[-8.60, 0, 17.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.05}>
          <WinMartWovenFruitMarketStall position={[0, 0, 0]} localAnchor={[-8.6, 17.6]} variant="imported_apples" />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-produce-2" localPos={[-8.60, 0, 22.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.05}>
          <WinMartVeggieIslandStall position={[0, 0, 0]} localAnchor={[-8.6, 22.4]} />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-promo-island" localPos={[0.10, 0, 17.95]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.15}>
          <WinMartPromoFestiveIsland position={[0, 0, 0]} localAnchor={[0.1, 17.95]} />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-tropical-fruit" localPos={[8.50, 0, 17.85]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.05}>
          <WinMartWovenFruitMarketStall position={[0, 0, 0]} localAnchor={[8.5, 17.85]} variant="tropical_mix" />
        </KnockableShopFixture>
        <WinMartSaleDangler position={[-1.4, 3.78, 22.0]} />
      </SpatialChunkStreamGroup>

      {/* ========================================================================
          SPATIAL SUB-CHUNK 3/6: WEST PERIMETER CHILLED SHOWCASES & SANAKY FREEZERS
         ======================================================================== */}
      <SpatialChunkStreamGroup
        name="wm-chunk-west-chillers"
        worldBounds={WINMART_CHUNK_WORLD_BOUNDS.westChillers}
        floor={1}
        enterDist={24.5}
        fullDist={16.0}
        evictDist={35.0}
        forceFullDetail={forceFullDetail && isFloor1}
        proxy={<WinMartChunkBlockoutMesh chunkId="west-chillers" />}
      >
        <WinMartWallChilledShowcase
          position={[-13.86, 0, 15.10]}
          rotationY={Math.PI / 2}
          length={4.25}
          variant="fruit"
          localAnchor={[-12.6, 15.1]}
        />
        <WinMartWallChilledShowcase
          position={[-13.86, 0, 19.60]}
          rotationY={Math.PI / 2}
          length={4.25}
          variant="leafy"
          localAnchor={[-12.6, 19.6]}
        />
        <WinMartWallChilledShowcase
          position={[-13.86, 0, 25.20]}
          rotationY={Math.PI / 2}
          length={4.30}
          variant="deli"
          localAnchor={[-12.6, 25.2]}
        />
        <WinMartCurvedMeatDeliCounter
          position={[-13.68, 0, 31.80]}
          rotationY={Math.PI / 2}
          length={7.6}
          env={env}
          localAnchor={[-12.6, 31.8]}
        />
        <KnockableShopFixture id="wm-freezer-3" localPos={[-8.60, 0, 27.45]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
          <WinMartSanakyFreezer position={[0, 0, 0]} env={env} variant="seafood" />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-freezer-4" localPos={[-8.60, 0, 30.55]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
          <WinMartSanakyFreezer position={[0, 0, 0]} env={env} variant="meat" />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-freezer-5" localPos={[-8.60, 0, 33.65]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
          <WinMartSanakyFreezer position={[0, 0, 0]} env={env} variant="icecream" />
        </KnockableShopFixture>
      </SpatialChunkStreamGroup>

      {/* ========================================================================
          SPATIAL SUB-CHUNK 4/6: FRONT-CENTER DRY-GOODS GONDOLA AISLES (ROW 1)
         ======================================================================== */}
      <SpatialChunkStreamGroup
        name="wm-chunk-aisles-front"
        worldBounds={WINMART_CHUNK_WORLD_BOUNDS.aislesFront}
        floor={1}
        enterDist={24.0}
        fullDist={15.5}
        evictDist={34.5}
        forceFullDetail={forceFullDetail && isFloor1}
        proxy={<WinMartChunkBlockoutMesh chunkId="aisles-front" />}
      >
        <KnockableShopFixture id="wm-gondola-1" localPos={[-3.40, 0, 24.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
          <WinMartDetailedDryGondola
            position={[0, 0, 0]}
            title="BÁNH KẸO · NGŨ CỐC · CÀ PHÊ"
            subTitle="CONFECTIONERY & COFFEE"
            variant="dry_food"
            localAnchor={[-3.4, 24.4]}
          />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-gondola-2" localPos={[0.60, 0, 24.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
          <WinMartDetailedDryGondola
            position={[0, 0, 0]}
            title="MÌ ĂN LIỀN · ĐỒ KHÔ"
            subTitle="NOODLES & DRY GROCERIES"
            variant="dry_food"
            localAnchor={[0.6, 24.4]}
          />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-gondola-3" localPos={[4.60, 0, 24.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
          <WinMartDetailedDryGondola
            position={[0, 0, 0]}
            title="NƯỚC GIẶT XẢ · HÓA MỸ PHẨM"
            subTitle="DETERGENTS & HOME CARE"
            variant="detergent"
            localAnchor={[4.6, 24.4]}
          />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-gondola-4" localPos={[8.80, 0, 24.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
          <WinMartDetailedDryGondola
            position={[0, 0, 0]}
            title="NƯỚC GIẢI KHÁT · DẦU ĂN · GIA VỊ"
            subTitle="BEVERAGES & SAUCES"
            variant="sauces_drinks"
            localAnchor={[8.8, 24.4]}
          />
        </KnockableShopFixture>
        {(
          [
            [-5.4, '13'],
            [-1.4, '12'],
            [2.6, '11'],
            [6.7, '10'],
            [11.0, '09']
          ] as const
        ).map(([ax, num]) => (
          <WinMartAisleNumberSign key={num} position={[ax, 3.74, 26.85]} numberLabel={num} />
        ))}
      </SpatialChunkStreamGroup>

      {/* ========================================================================
          SPATIAL SUB-CHUNK 5/6: REAR-CENTER DRY-GOODS GONDOLA AISLES (ROW 2)
         ======================================================================== */}
      <SpatialChunkStreamGroup
        name="wm-chunk-aisles-rear"
        worldBounds={WINMART_CHUNK_WORLD_BOUNDS.aislesRear}
        floor={1}
        enterDist={23.5}
        fullDist={15.5}
        evictDist={34.0}
        forceFullDetail={forceFullDetail && isFloor1}
        proxy={<WinMartChunkBlockoutMesh chunkId="aisles-rear" />}
      >
        <WinMartLowOpenShelf position={[13.75, 0, 28.40]} rotationY={-Math.PI / 2} length={4.4} variant="snacks" />
        <WinMartLowOpenShelf position={[13.75, 0, 33.80]} rotationY={-Math.PI / 2} length={4.4} variant="drinks" />
        <KnockableShopFixture id="wm-gondola-5" localPos={[-3.40, 0, 31.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
          <WinMartDetailedDryGondola
            position={[0, 0, 0]}
            title="GẠO THƠM ST25 · NGŨ CỐC"
            subTitle="RICE & GRAINS"
            variant="dry_food"
            localAnchor={[-3.4, 31.6]}
          />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-gondola-6" localPos={[0.60, 0, 31.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
          <WinMartDetailedDryGondola
            position={[0, 0, 0]}
            title="GIA VỊ · NƯỚC MẮM · DẦU ĂN"
            subTitle="SAUCES & COOKING OILS"
            variant="sauces_drinks"
            localAnchor={[0.6, 31.6]}
          />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-gondola-7" localPos={[4.60, 0, 31.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
          <WinMartDetailedDryGondola
            position={[0, 0, 0]}
            title="GIẶT XẢ · CHĂM SÓC GIA ĐÌNH"
            subTitle="HOME CARE & LAUNDRY"
            variant="detergent"
            localAnchor={[4.6, 31.6]}
          />
        </KnockableShopFixture>
        <KnockableShopFixture id="wm-gondola-8" localPos={[8.80, 0, 31.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
          <WinMartDetailedDryGondola
            position={[0, 0, 0]}
            title="HÓA MỸ PHẨM & GIÁ SIÊU RẺ"
            subTitle="PERSONAL CARE & PROMO"
            variant="detergent"
            localAnchor={[8.8, 31.6]}
          />
        </KnockableShopFixture>
        <WinMartSaleDangler position={[6.7, 3.78, 29.4]} />
        <WinMartSaleDangler position={[2.6, 3.78, 34.4]} />
      </SpatialChunkStreamGroup>

      {/* ========================================================================
          SPATIAL SUB-CHUNK 6/6: DEEP REAR MEATDELI, SEAFOOD & CHILLED WALL
         ======================================================================== */}
      <SpatialChunkStreamGroup
        name="wm-chunk-rear-deli"
        worldBounds={WINMART_CHUNK_WORLD_BOUNDS.rearDeli}
        floor={1}
        enterDist={23.0}
        fullDist={15.0}
        evictDist={33.5}
        forceFullDetail={forceFullDetail && isFloor1}
        proxy={<WinMartChunkBlockoutMesh chunkId="rear-deli" />}
      >
        <WinMartCurvedMeatDeliCounter
          position={[-8.4, 0, 37.95]}
          rotationY={Math.PI}
          length={8.2}
          env={env}
          localAnchor={[-8.4, 36.2]}
        />
        <WinMartWallChilledShowcase
          position={[0.4, 0, 38.25]}
          rotationY={Math.PI}
          length={7.4}
          variant="deli"
          localAnchor={[0.4, 36.2]}
        />
        <WinMartWallChilledShowcase
          position={[8.6, 0, 38.25]}
          rotationY={Math.PI}
          length={7.2}
          variant="fruit"
          localAnchor={[8.6, 36.2]}
        />
      </SpatialChunkStreamGroup>
    </group>
  );
}
