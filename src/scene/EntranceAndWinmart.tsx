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
import { ATRIUM_SHIFT_X, ATRIUM_SHIFT_Z, type ShopZoneConfig } from './mallLayout';
import { liveCarState } from './carState';
import { KnockableShopFixture } from './KnockableShopFixture';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { OutdoorPlazaHighwayAndSquare } from './OutdoorPlazaAndHighway';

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
   2. HIGHLANDS COFFEE MODERN MALL STOREFRONT & INTERIOR ('accessories' NE Zone)
      Matching khong-gian-1.jpg & khong-gian.jpg:
      - Curved white portal arch with glowing 3D "HIGHLANDS COFFEE" over dark ceiling slats
      - Golden-yellow (#eab64d) curved dropped ceiling soffit + suspended matte-black open metal grid rack
      - Grey-blue (#7b8494) pillars with yellow corner fins, round Highlands medallion, red welcome standee & flower stand
      - Black steel-framed white terrazzo perimeter planters with lush green tropical leaves
      - Yellow-framed 4-panel white illuminated menu board, colorful tumblers, pop-art coffee frames, active baristas
   ============================================================================ */

function createHighlandsWhiteMenuPanelTexture(
  category: string,
  accentColor: string,
  items: Array<[string, string]>
): THREE.CanvasTexture {
  return mallTexture(256, 360, (ctx) => {
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, 256, 360);

    // Warm subtle frame border
    ctx.strokeStyle = '#ecd39a';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 352);

    // Category title
    ctx.fillStyle = '#7a251c';
    ctx.font = 'italic bold 28px Georgia, serif';
    ctx.fillText(category, 20, 44);

    // Stylized drink cup illustrations + item rows
    items.forEach(([name, price], idx) => {
      const y = 92 + idx * 84;
      // Cup icon
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(192, y - 22);
      ctx.lineTo(226, y - 22);
      ctx.lineTo(220, y + 26);
      ctx.lineTo(198, y + 26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff6e8';
      ctx.fillRect(194, y - 28, 30, 8);

      ctx.fillStyle = '#3d251b';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(name, 20, y);
      ctx.fillStyle = '#b22830';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(price, 20, y + 22);
    });
  });
}

function createHighlandsPopArtTexture(variant: 0 | 1 | 2): THREE.CanvasTexture {
  return mallTexture(256, 320, (ctx) => {
    ctx.fillStyle = variant === 0 ? '#1b4d89' : variant === 1 ? '#f4a638' : '#fef3df';
    ctx.fillRect(0, 0, 256, 320);

    // Bold Vietnamese coffee pop-art geometric blocks (phin filter, city landmarks, coffee beans)
    ctx.fillStyle = '#e03c31';
    ctx.beginPath();
    ctx.arc(128, 128, 72, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffd25a';
    ctx.fillRect(42, 185, 172, 95);

    ctx.fillStyle = '#1e2430';
    ctx.fillRect(88, 92, 80, 72);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(76, 160, 104, 12);

    ctx.fillStyle = '#266867';
    ctx.beginPath();
    ctx.arc(72, 74, 28, 0, Math.PI * 2);
    ctx.fill();
  });
}

function createHighlandsBacksplashTileTexture(): THREE.CanvasTexture {
  const tex = mallTexture(256, 128, (ctx) => {
    ctx.fillStyle = '#2d1c14';
    ctx.fillRect(0, 0, 256, 128);
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 4; y++) {
        const cx = x * 32 + 16;
        const cy = y * 32 + 16;
        ctx.strokeStyle = '#eab64d';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  return tex;
}

function TerrazzoTropicalPlanter({
  position,
  length = 1.48
}: {
  position: [number, number, number];
  length?: number;
}) {
  return (
    <group position={position} name="highlandsTerrazzoPlanter">
      {/* Matte-black tubular steel outer frame */}
      <mesh position={[0, 0.27, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.48, 0.54, length]} />
        <meshStandardMaterial color="#181a1f" roughness={0.42} metalness={0.65} />
      </mesh>
      {/* White speckled terrazzo stone side panels */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.50, 0.42, length - 0.08]} />
        <meshStandardMaterial color="#e7e5df" roughness={0.62} />
      </mesh>
      {/* Top dark soil bed */}
      <mesh position={[0, 0.51, 0]}>
        <boxGeometry args={[0.42, 0.04, length - 0.10]} />
        <meshStandardMaterial color="#3b2c20" roughness={0.95} />
      </mesh>
      {/* Lush Broad-Leaf Tropical Green Foliage Clusters */}
      {Array.from({ length: 5 }, (_, i) => -length * 0.36 + (i * length * 0.72) / 4).map((fz, fi) => (
        <group key={fi} position={[0, 0.64, fz]}>
          <mesh position={[0, 0.08, 0]} castShadow>
            <sphereGeometry args={[0.20, 10, 8]} />
            <meshStandardMaterial color={fi % 2 === 0 ? '#2b7a31' : '#398e3d'} roughness={0.48} />
          </mesh>
          <mesh position={[-0.08, 0.16, 0.05]} rotation={[0.3, 0, 0.4]} castShadow>
            <coneGeometry args={[0.14, 0.32, 7]} />
            <meshStandardMaterial color="#469e48" roughness={0.44} />
          </mesh>
          <mesh position={[0.08, 0.15, -0.04]} rotation={[-0.25, 0, -0.38]} castShadow>
            <coneGeometry args={[0.13, 0.30, 7]} />
            <meshStandardMaterial color="#256b2b" roughness={0.46} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function HighlandsBaristaNpc({
  seed,
  position,
  rotationY = 0
}: {
  seed: number;
  position: [number, number, number];
  rotationY?: number;
}) {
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
  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed,
        role: 'staff',
        shopId: 'accessories',
        propKind: 'cup_tray'
      }),
    [seed]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useFrame((state) => {
    const rig = rigRefs.current;
    if (!rig.torso || !rig.head) return;
    const t = state.clock.elapsedTime + (seed % 9);
    rig.torso.rotation.y = Math.sin(t * 1.6) * 0.16;
    rig.head.rotation.y = Math.sin(t * 1.2) * 0.22;
    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.x = -0.45 + Math.sin(t * 2.4) * 0.12;
      rig.rightForearm.rotation.x = -0.72;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <ChibiAvatar
        palette={palette}
        pose="standing"
        isStaff
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />
    </group>
  );
}

function SeatedCafeCustomer({
  seed,
  position,
  rotationY,
  hairStyle,
  gender = 'female'
}: {
  seed: number;
  position: [number, number, number];
  rotationY: number;
  hairStyle: string;
  gender?: 'female' | 'male';
}) {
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
  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed,
        role: 'customer',
        gender,
        hairStyle,
        propKind: 'none'
      }),
    [seed, hairStyle, gender]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useFrame((state) => {
    const rig = rigRefs.current;
    if (!rig.torso || !rig.head) return;
    const t = state.clock.elapsedTime + (seed % 7);
    rig.torso.rotation.x = -0.03 + Math.sin(t * 1.3) * 0.018;
    rig.head.rotation.y = Math.sin(t * 0.75) * 0.16;
    rig.head.rotation.x = 0.04 + Math.sin(t * 1.1) * 0.025;
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <ChibiAvatar palette={palette} pose="seated" initialTexture={exprTextures.smile} rigRefs={rigRefs} />
    </group>
  );
}

function HighlandsModernTableSet({
  position,
  loungeChairs = false,
  withFreeze = false
}: {
  position: [number, number, number];
  loungeChairs?: boolean;
  withFreeze?: boolean;
}) {
  return (
    <group position={position} name="highlandsModernTableSet">
      {/* Matte-black pedestal base */}
      <mesh position={[0, 0.015, 0]} receiveShadow>
        <cylinderGeometry args={[0.24, 0.26, 0.03, 18]} />
        <meshStandardMaterial color="#1d1f24" roughness={0.4} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.36, 0]} castShadow>
        <cylinderGeometry args={[0.034, 0.038, 0.68, 12]} />
        <meshStandardMaterial color="#1d1f24" roughness={0.38} metalness={0.72} />
      </mesh>
      {/* Light Natural Honey-Oak Tabletop (matching khong-gian-1.jpg) */}
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.45, 0.45, 0.036, 24]} />
        <meshPhysicalMaterial color="#d2a36c" roughness={0.28} clearcoat={0.55} />
      </mesh>

      {/* Highlands Iced Phin Sữa Đá & Freeze cups with red logo band */}
      <group position={[-0.13, 0.79, 0.05]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.038, 0.028, 0.11, 14]} />
          <meshStandardMaterial color="#cfa072" roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.005, 0]}>
          <cylinderGeometry args={[0.037, 0.032, 0.036, 14]} />
          <meshStandardMaterial color="#b22830" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.056, 0]}>
          <sphereGeometry args={[0.038, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.68} roughness={0.12} />
        </mesh>
      </group>

      {withFreeze && (
        <group position={[0.14, 0.795, -0.05]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.040, 0.030, 0.115, 14]} />
            <meshStandardMaterial color="#75ad5b" roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.062, 0]}>
            <sphereGeometry args={[0.036, 12, 10]} />
            <meshStandardMaterial color="#fffaf2" roughness={0.45} />
          </mesh>
        </group>
      )}

      {/* 2 Chairs: Grey-taupe upholstered lounge chairs at front OR light-oak dining chairs */}
      {([-1, 1] as const).map((side) => (
        <group
          key={side}
          position={[0, 0, side * 0.58]}
          rotation={[0, side === 1 ? Math.PI : 0, 0]}
        >
          {(
            [
              [-0.17, 0.21, -0.16],
              [0.17, 0.21, -0.16],
              [-0.17, 0.21, 0.16],
              [0.17, 0.21, 0.16]
            ] as const
          ).map(([lx, ly, lz], li) => (
            <mesh key={li} position={[lx, ly, lz]} castShadow>
              <cylinderGeometry args={[0.018, 0.015, 0.42, 10]} />
              <meshStandardMaterial color="#c69863" roughness={0.46} />
            </mesh>
          ))}
          <mesh position={[0, 0.43, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.44, 0.065, 0.40]} />
            <meshStandardMaterial color={loungeChairs ? '#6c6662' : '#35383f'} roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.68, -0.17]} rotation={[-0.12, 0, 0]} castShadow>
            <boxGeometry args={[0.44, 0.28, 0.055]} />
            <meshStandardMaterial color={loungeChairs ? '#8e8883' : '#c99b64'} roughness={0.55} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function HighlandsCafeInterior({
  shop,
  env
}: {
  shop: ShopZoneConfig;
  env: THREE.Texture;
}) {
  const menu1 = useMemo(
    () =>
      createHighlandsWhiteMenuPanelTexture('Phin', '#7a4526', [
        ['Phin Sữa Đá', '29.000đ'],
        ['Phin Đen Đá', '29.000đ'],
        ['Bạc Xỉu', '29.000đ']
      ]),
    []
  );
  const menu2 = useMemo(
    () =>
      createHighlandsWhiteMenuPanelTexture('PhinDi', '#a4693f', [
        ['PhinDi Hạnh Nhân', '45.000đ'],
        ['PhinDi Kem Sữa', '45.000đ'],
        ['PhinDi Choco', '45.000đ']
      ]),
    []
  );
  const menu3 = useMemo(
    () =>
      createHighlandsWhiteMenuPanelTexture('Trà', '#d98932', [
        ['Trà Sen Vàng', '45.000đ'],
        ['Trà Thạch Đào', '45.000đ'],
        ['Trà Thanh Đào', '45.000đ']
      ]),
    []
  );
  const menu4 = useMemo(
    () =>
      createHighlandsWhiteMenuPanelTexture('Freeze', '#69a252', [
        ['Freeze Trà Xanh', '55.000đ'],
        ['Caramel Freeze', '55.000đ'],
        ['Cookies & Cream', '55.000đ']
      ]),
    []
  );
  const art0 = useMemo(() => createHighlandsPopArtTexture(0), []);
  const art1 = useMemo(() => createHighlandsPopArtTexture(1), []);
  const art2 = useMemo(() => createHighlandsPopArtTexture(2), []);
  const tileTex = useMemo(createHighlandsBacksplashTileTexture, []);
  const { downConeAlpha, softRadialAlpha } = useRetailLightingAlphaTextures();

  // Uniqlo-grade procedural PBR textures for Highlands Coffee: warm cream travertine tile, plaster walls & natural oak
  const cafeFloorMaps = useMemo(
    () =>
      createRetailTileMaps({
        baseColors: ['#efe7da', '#e9dfd0', '#f2ece1', '#e5dac8'],
        groutColor: '#c4b8a4',
        veinLight: 'rgba(255,250,240,0.36)',
        veinDark: 'rgba(148,132,108,0.18)',
        gridCount: 4,
        repeatX: 4,
        repeatY: 4,
        speckle: true
      }),
    []
  );
  const creamWallMaps = useMemo(
    () =>
      createArchitecturalPlasterMaps({
        baseColor: '#f3ece0',
        highlightColor: 'rgba(255,252,245,0.32)',
        shadowColor: 'rgba(182,168,146,0.18)',
        repeatX: 4,
        repeatY: 2
      }),
    []
  );
  const slateWallMaps = useMemo(
    () =>
      createArchitecturalPlasterMaps({
        baseColor: '#7a8393',
        highlightColor: 'rgba(166,176,194,0.22)',
        shadowColor: 'rgba(64,70,82,0.24)',
        repeatX: 4,
        repeatY: 2
      }),
    []
  );
  const cafeOakMaps = useMemo(
    () =>
      createRetailWoodMaps({
        tones: ['#a87a4d', '#c39564', '#b08253'],
        grainDark: 'rgba(72,40,16,0.26)',
        grainLight: 'rgba(246,214,170,0.26)',
        repeatX: 3,
        repeatY: 1
      }),
    []
  );

  const cafeDownlights: Array<[number, number]> = useMemo(
    () => [
      [7.6, -16.8],
      [11.9, -16.8],
      [16.0, -16.8],
      [7.6, -12.4],
      [11.9, -12.4],
      [16.0, -12.4],
      [7.6, -8.2],
      [11.9, -8.2],
      [16.0, -8.2],
      [7.6, -3.6],
      [11.9, -3.6],
      [16.0, -3.6]
    ],
    []
  );

  useEffect(() => {
    return () => {
      menu1.dispose();
      menu2.dispose();
      menu3.dispose();
      menu4.dispose();
      art0.dispose();
      art1.dispose();
      art2.dispose();
      tileTex.dispose();
      cafeFloorMaps.colorMap.dispose();
      cafeFloorMaps.bumpMap.dispose();
      creamWallMaps.colorMap.dispose();
      creamWallMaps.bumpMap.dispose();
      slateWallMaps.colorMap.dispose();
      slateWallMaps.bumpMap.dispose();
      cafeOakMaps.colorMap.dispose();
      cafeOakMaps.bumpMap.dispose();
    };
  }, [menu1, menu2, menu3, menu4, art0, art1, art2, tileTex, cafeFloorMaps, creamWallMaps, slateWallMaps, cafeOakMaps]);

  const centerX = (shop.bounds.minX + shop.bounds.maxX) / 2 - ATRIUM_SHIFT_X; // 11.95
  const centerZ = (shop.bounds.minZ + shop.bounds.maxZ) / 2; // -10.35
  const width = shop.bounds.maxX - shop.bounds.minX; // 13.5
  const depth = shop.bounds.maxZ - shop.bounds.minZ; // 19.7

  return (
    <group name="highlandsCoffeeInterior">
      {/* Warm golden specialty-coffee interior point light */}
      <pointLight position={[11.8, 3.55, -10.35]} color="#ffe0b2" intensity={2.6} distance={18.5} decay={2} />

      {/* 1. Bright Cream Travertine Porcelain Cafe Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, 0.006, centerZ]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          color="#ffffff"
          map={cafeFloorMaps.colorMap}
          bumpMap={cafeFloorMaps.bumpMap}
          bumpScale={0.009}
          roughness={0.26}
          metalness={0.05}
          envMap={env}
          envMapIntensity={0.56}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[5.06, 0.009, centerZ]}>
        <planeGeometry args={[0.20, depth]} />
        <meshStandardMaterial color="#181a20" roughness={0.22} metalness={0.14} envMap={env} />
      </mesh>

      {/* Warm Ceiling Downlights + Volumetric Cones + Floor Pools + Grounded Contact Shadows */}
      <RetailCeilingDownlightGrid
        ceilingY={4.26}
        positions={cafeDownlights}
        coneAlpha={downConeAlpha}
        poolAlpha={softRadialAlpha}
        bezelColor="#22252c"
        emissiveColor="#ffefc8"
        coneColor="#ffd896"
        coneLength={2.75}
        coneOpacity={0.068}
        floorPoolY={0.011}
        floorPoolOpacity={0.08}
      />
      <SoftContactShadow position={[16.25, 0.010, -10.35]} width={1.55} depth={9.6} opacity={0.34} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[10.15, 0.010, -19.68]} width={7.4} depth={0.92} opacity={0.30} alphaMap={softRadialAlpha} />

      {/* 2. STOREFRONT ENTRANCE ARCH SPANNING THE FULL 19.7m WIDE CAFE PORTAL */}
      <group position={[5.15, 0, centerZ]}>
        {/* Flanking Grey-Blue Pillars at the outer edges of the 19.7m wide portal */}
        {([-9.42, 9.42] as const).map((pz, idx) => (
          <group key={pz} position={[0, 0, pz]}>
            <mesh position={[0, 2.25, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.52, 4.50, 0.62]} />
              <meshStandardMaterial color="#7d8696" roughness={0.46} />
            </mesh>
            <mesh position={[-0.27, 2.25, idx === 0 ? 0.24 : -0.24]} castShadow>
              <boxGeometry args={[0.10, 4.50, 0.14]} />
              <meshStandardMaterial color="#eab64d" roughness={0.34} />
            </mesh>
            <mesh position={[-0.27, 2.25, idx === 0 ? -0.24 : 0.24]} castShadow>
              <boxGeometry args={[0.10, 4.50, 0.10]} />
              <meshStandardMaterial color="#eab64d" roughness={0.34} />
            </mesh>
          </group>
        ))}

        {/* Circular Illuminated HIGHLANDS COFFEE Medallion Sign on North Pillar */}
        <group position={[-0.31, 2.85, -9.42]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.42, 0.42, 0.08, 28]} />
            <meshStandardMaterial color="#4a2518" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.045]}>
            <circleGeometry args={[0.38, 28]} />
            <meshBasicMaterial color="#b22830" />
          </mesh>
          <mesh position={[0, 0, 0.048]}>
            <ringGeometry args={[0.33, 0.37, 28]} />
            <meshBasicMaterial color="#fff7ea" />
          </mesh>
          <Text position={[0, 0.08, 0.055]} fontSize={0.095} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
            HIGHLANDS
          </Text>
          <Text position={[0, -0.09, 0.055]} fontSize={0.085} fontWeight={700} color="#ffd88a" anchorX="center" anchorY="middle">
            COFFEE
          </Text>
        </group>

        {/* Red Promotional Welcome Standee at North Entrance Pillar */}
        <group position={[-0.44, 0, -9.02]} rotation={[0, -Math.PI / 2 + 0.18, 0]}>
          <mesh position={[0, 0.02, 0]}>
            <boxGeometry args={[0.64, 0.04, 0.28]} />
            <meshStandardMaterial color="#22252c" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.82, 0]} castShadow>
            <boxGeometry args={[0.62, 1.56, 0.03]} />
            <meshStandardMaterial color="#dc2430" roughness={0.38} />
          </mesh>
          <Text position={[0, 1.24, 0.022]} fontSize={0.07} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
            HIGHLANDS COFFEE
          </Text>
          <Text position={[0, 1.04, 0.022]} fontSize={0.055} fontWeight={700} color="#ffe7b8" anchorX="center" anchorY="middle">
            Chào đón không gian mới!
          </Text>
          <mesh position={[-0.14, 0.42, 0.018]}>
            <planeGeometry args={[0.24, 0.36]} />
            <meshBasicMaterial color="#ffd15c" />
          </mesh>
          <mesh position={[0.12, 0.36, 0.019]}>
            <planeGeometry args={[0.26, 0.42]} />
            <meshBasicMaterial color="#276c78" />
          </mesh>
        </group>

        {/* Grand Opening Colorful Flower Stand at South Entrance Pillar */}
        <group position={[-0.46, 0, 9.02]}>
          <mesh position={[0, 0.48, 0]} castShadow>
            <coneGeometry args={[0.24, 0.96, 12]} />
            <meshStandardMaterial color="#87bfd8" roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.15, 0]} castShadow>
            <sphereGeometry args={[0.36, 14, 12]} />
            <meshStandardMaterial color="#2f7a34" roughness={0.7} />
          </mesh>
          {(
            [
              [-0.16, 1.22, 0.18, '#ff4f8b'],
              [0.15, 1.24, 0.18, '#ffd23f'],
              [0, 1.35, 0.14, '#ff65a3'],
              [-0.22, 1.08, 0.14, '#ffd23f'],
              [0.22, 1.08, 0.14, '#e62e3a'],
              [0, 1.12, 0.28, '#ff7eb3'],
              [-0.14, 1.18, -0.20, '#ff4f8b'],
              [0.14, 1.18, -0.20, '#ffd23f']
            ] as const
          ).map(([fx, fy, fz, col], fi) => (
            <mesh key={fi} position={[fx, fy, fz]}>
              <sphereGeometry args={[0.10, 10, 8]} />
              <meshStandardMaterial color={col} roughness={0.45} />
            </mesh>
          ))}
        </group>

        {/* Wide 19.0m Curved White Architectural Portal Arch & Dark Acoustic Slats + Glowing 3D "HIGHLANDS COFFEE" */}
        <group position={[-0.12, 4.16, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh position={[0, 0, -0.06]}>
            <boxGeometry args={[18.8, 0.82, 0.14]} />
            <meshStandardMaterial color="#1d2026" roughness={0.62} />
          </mesh>
          {Array.from({ length: 49 }, (_, i) => -9.12 + i * 0.38).map((sx) => (
            <mesh key={sx} position={[sx, 0, 0.02]}>
              <boxGeometry args={[0.08, 0.76, 0.08]} />
              <meshStandardMaterial color="#dce1e8" roughness={0.35} />
            </mesh>
          ))}
          <mesh position={[0, 0.44, 0.06]}>
            <boxGeometry args={[19.1, 0.16, 0.28]} />
            <meshStandardMaterial color="#f8f8f6" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.52, 0.18]}>
            <boxGeometry args={[18.95, 0.025, 0.04]} />
            <meshBasicMaterial color="#fff8e4" toneMapped={false} />
          </mesh>
          <Text position={[0, -0.02, 0.11]} fontSize={0.50} fontWeight={700} color="#4a2c1d" anchorX="center" anchorY="middle">
            HIGHLANDS COFFEE
          </Text>
          <Text position={[0, -0.01, 0.14]} fontSize={0.49} fontWeight={700} color="#fffaf0" anchorX="center" anchorY="middle">
            HIGHLANDS COFFEE
          </Text>
        </group>

        {/* 5 Black Steel & White Terrazzo Tropical Planters bordering the Open Cafe Terrace (Knockable!) */}
        {([-7.28, -3.72, -0.18, 3.38, 6.92] as const).map((pz, idx) => (
          <KnockableShopFixture
            key={`hl-planter-${idx}`}
            id={`highlands-planter-${idx}`}
            localPos={[0.05, 0, pz]}
            worldOffsetX={5.15 + ATRIUM_SHIFT_X}
            worldOffsetZ={centerZ}
            radius={0.62}
            bumpHeight={0.22}
          >
            <TerrazzoTropicalPlanter position={[0, 0, 0]} length={1.42} />
          </KnockableShopFixture>
        ))}
      </group>

      {/* 3. SIGNATURE GOLDEN-YELLOW DROPPED CEILING SOFFIT & MATTE-BLACK SUSPENDED METAL GRID RACK */}
      <group position={[12.1, 0, centerZ]}>
        <mesh position={[0, 4.32, 0]}>
          <boxGeometry args={[13.2, 0.12, 19.2]} />
          <meshStandardMaterial color="#f6f5f0" roughness={0.45} />
        </mesh>
        <mesh position={[-4.2, 4.10, 0]}>
          <boxGeometry args={[0.92, 0.34, 15.6]} />
          <meshStandardMaterial color="#eab64d" roughness={0.38} />
        </mesh>
        <mesh position={[4.2, 4.10, 0]}>
          <boxGeometry args={[0.92, 0.34, 15.6]} />
          <meshStandardMaterial color="#eab64d" roughness={0.38} />
        </mesh>
        <mesh position={[0, 4.10, -7.4]}>
          <boxGeometry args={[9.3, 0.34, 0.92]} />
          <meshStandardMaterial color="#eab64d" roughness={0.38} />
        </mesh>
        <mesh position={[0, 4.10, 7.4]}>
          <boxGeometry args={[9.3, 0.34, 0.92]} />
          <meshStandardMaterial color="#eab64d" roughness={0.38} />
        </mesh>

        <mesh position={[0, 4.22, 0]}>
          <boxGeometry args={[7.4, 0.08, 13.8]} />
          <meshStandardMaterial color="#181a20" roughness={0.75} />
        </mesh>

        {/* Suspended Matte-Black Open Metal Mesh Grid Rack + Golden Rim + Linear LED Track Bars */}
        <group position={[0.4, 3.55, 0]}>
          <mesh position={[-2.8, 0, 0]}>
            <boxGeometry args={[0.08, 0.18, 11.4]} />
            <meshStandardMaterial color="#1b1d22" roughness={0.38} metalness={0.7} />
          </mesh>
          <mesh position={[2.8, 0, 0]}>
            <boxGeometry args={[0.08, 0.18, 11.4]} />
            <meshStandardMaterial color="#1b1d22" roughness={0.38} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0, -5.66]}>
            <boxGeometry args={[5.68, 0.18, 0.08]} />
            <meshStandardMaterial color="#1b1d22" roughness={0.38} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0, 5.66]}>
            <boxGeometry args={[5.68, 0.18, 0.08]} />
            <meshStandardMaterial color="#1b1d22" roughness={0.38} metalness={0.7} />
          </mesh>
          <mesh position={[0, -0.095, -5.66]}>
            <boxGeometry args={[5.70, 0.03, 0.09]} />
            <meshStandardMaterial color="#eab64d" roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.095, 5.66]}>
            <boxGeometry args={[5.70, 0.03, 0.09]} />
            <meshStandardMaterial color="#eab64d" roughness={0.35} />
          </mesh>
          {[-4.0, -2.0, 0, 2.0, 4.0].map((lz) => (
            <group key={lz} position={[0, -0.10, lz]}>
              <mesh>
                <boxGeometry args={[4.4, 0.03, 0.06]} />
                <meshStandardMaterial color="#fffaf0" emissive="#ffe9be" emissiveIntensity={3.0} toneMapped={false} />
              </mesh>
              <mesh position={[0, -0.95, 0]}>
                <planeGeometry args={[4.3, 1.85]} />
                <meshBasicMaterial
                  color="#ffe4ad"
                  alphaMap={downConeAlpha}
                  transparent
                  opacity={0.028}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* 4. EXPANDED INTERIOR ARCHITECTURAL WALLS */}
      {/* North Cream Feature Wall (Z = -20.16) + Pop-Art Coffee Frames */}
      <mesh position={[centerX, 2.20, -20.16]} receiveShadow>
        <boxGeometry args={[width, 4.40, 0.10]} />
        <meshStandardMaterial
          color="#ffffff"
          map={creamWallMaps.colorMap}
          bumpMap={creamWallMaps.bumpMap}
          bumpScale={0.009}
          roughness={0.58}
          envMap={env}
          envMapIntensity={0.22}
        />
      </mesh>
      {(
        [
          [7.4, 2.15, 0.92, 1.02, art0],
          [9.2, 2.45, 0.92, 1.02, art1],
          [11.2, 2.12, 1.06, 1.44, art2],
          [13.4, 2.25, 0.92, 1.02, art0],
          [15.2, 2.40, 0.92, 1.02, art1]
        ] as const
      ).map(([ax, ay, aw, ah, tex], idx) => (
        <group key={idx} position={[ax, ay, -20.08]}>
          <mesh castShadow>
            <boxGeometry args={[aw + 0.06, ah + 0.06, 0.03]} />
            <meshStandardMaterial color="#1d2026" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.018]}>
            <planeGeometry args={[aw, ah]} />
            <meshBasicMaterial map={tex} />
          </mesh>
        </group>
      ))}

      {/* Expanded Cushioned Grey-Taupe Banquette Sofa Bench along North Wall */}
      <group position={[10.15, 0, -19.68]}>
        <mesh position={[0, 0.21, 0]} castShadow receiveShadow>
          <boxGeometry args={[7.2, 0.42, 0.56]} />
          <meshStandardMaterial
            color="#a6805c"
            map={cafeOakMaps.colorMap}
            bumpMap={cafeOakMaps.bumpMap}
            bumpScale={0.010}
            roughness={0.50}
          />
        </mesh>
        <mesh position={[0, 0.45, 0.02]} castShadow>
          <boxGeometry args={[7.2, 0.08, 0.54]} />
          <meshStandardMaterial color="#7b7570" roughness={0.68} />
        </mesh>
        <mesh position={[0, 0.76, -0.23]} castShadow>
          <boxGeometry args={[7.2, 0.56, 0.10]} />
          <meshStandardMaterial color="#87817c" roughness={0.68} />
        </mesh>
      </group>

      {/* East Back Wall (X = 18.66): Slate Grey-Blue Plaster + Vertical Golden LED Strips + Backsplash */}
      <mesh position={[18.66, 2.20, centerZ]} receiveShadow>
        <boxGeometry args={[0.12, 4.40, depth]} />
        <meshStandardMaterial
          color="#ffffff"
          map={slateWallMaps.colorMap}
          bumpMap={slateWallMaps.bumpMap}
          bumpScale={0.010}
          roughness={0.52}
          envMap={env}
          envMapIntensity={0.22}
        />
      </mesh>
      {[-17.8, -14.2, -10.35, -6.5, -2.9].map((wz) => (
        <mesh key={wz} position={[18.58, 2.35, wz]}>
          <boxGeometry args={[0.02, 3.6, 0.035]} />
          <meshBasicMaterial color="#ffe29a" toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[18.58, 1.35, centerZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[12.8, 0.85]} />
        <meshStandardMaterial map={tileTex} roughness={0.35} />
      </mesh>

      {/* Twin Yellow-Framed 4-Panel Illuminated White Menu Boards on Expanded East Back Wall */}
      {([-12.8, -7.9] as const).map((mz, bi) => (
        <group key={`hl-menu-${bi}`} position={[18.54, 2.68, mz]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh castShadow>
            <boxGeometry args={[3.48, 1.24, 0.10]} />
            <meshStandardMaterial color="#eab64d" roughness={0.35} />
          </mesh>
          {(
            [
              [-1.24, menu1],
              [-0.41, menu2],
              [0.41, menu3],
              [1.24, menu4]
            ] as const
          ).map(([mx, tex], idx) => (
            <mesh key={idx} position={[mx, 0, 0.055]}>
              <planeGeometry args={[0.78, 1.08]} />
              <meshBasicMaterial map={tex} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Floating Yellow Merchandise Shelves with Colorful Highlands Tumblers */}
      {([-16.2, -10.35, -4.5] as const).map((sz, si) => (
        <group key={si} position={[18.46, 2.15, sz]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.92, 0.045, 0.22]} />
            <meshStandardMaterial color="#eab64d" roughness={0.38} />
          </mesh>
          {(
            [
              [-0.30, '#e02b34'],
              [-0.10, '#f5c230'],
              [0.10, '#2ea44f'],
              [0.30, '#1f78d1']
            ] as const
          ).map(([tx, col], ti) => (
            <mesh key={ti} position={[tx, 0.14, 0]} castShadow>
              <cylinderGeometry args={[0.038, 0.032, 0.22, 12]} />
              <meshStandardMaterial color={col} roughness={0.28} metalness={0.25} />
            </mesh>
          ))}
        </group>
      ))}

      {/* South Interior Wall Partition (Z = -0.52) with Slate Plaster & Circular Coffee Art Medallions */}
      <mesh position={[centerX, 2.20, -0.52]} receiveShadow>
        <boxGeometry args={[width, 4.40, 0.10]} />
        <meshStandardMaterial
          color="#ffffff"
          map={slateWallMaps.colorMap}
          bumpMap={slateWallMaps.bumpMap}
          bumpScale={0.010}
          roughness={0.52}
          envMap={env}
          envMapIntensity={0.22}
        />
      </mesh>
      {([8.8, 11.4, 14.0] as const).map((cx, ci) => (
        <group key={ci} position={[cx, 2.35, -0.58]} rotation={[0, Math.PI, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.34, 0.34, 0.04, 24]} />
            <meshStandardMaterial color="#1d2026" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.024]}>
            <circleGeometry args={[0.30, 24]} />
            <meshBasicMaterial color={ci % 2 === 0 ? '#f08b33' : '#e66c2c'} />
          </mesh>
          <mesh position={[0, -0.08, 0.026]}>
            <circleGeometry args={[0.14, 18]} />
            <meshBasicMaterial color={ci % 2 === 0 ? '#2b7a78' : '#fff3df'} />
          </mesh>
        </group>
      ))}

      {/* 5. EXPANDED ESPRESSO, ORDERING & GLASS PASTRY BAR ALONG EAST SIDE (X = 16.25, Z = -10.35) + BARISTAS */}
      <group position={[16.25, 0, centerZ]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
          <boxGeometry args={[9.4, 1.04, 0.92]} />
          <meshStandardMaterial
            color="#ffffff"
            map={cafeOakMaps.colorMap}
            bumpMap={cafeOakMaps.bumpMap}
            bumpScale={0.012}
            roughness={0.44}
          />
        </mesh>
        <mesh position={[0, 0.05, 0.47]}>
          <boxGeometry args={[9.3, 0.03, 0.02]} />
          <meshStandardMaterial color="#fff3d2" emissive="#ffcb70" emissiveIntensity={1.8} toneMapped={false} />
        </mesh>
        <mesh position={[0, 1.06, 0]} castShadow receiveShadow>
          <boxGeometry args={[9.52, 0.055, 0.98]} />
          <meshStandardMaterial color="#1e2026" roughness={0.20} metalness={0.22} envMap={env} envMapIntensity={0.85} />
        </mesh>
        <Text position={[-2.1, 0.58, 0.47]} fontSize={0.14} fontWeight={700} color="#3a2114" anchorX="center" anchorY="middle">
          100% HẠT CÀ PHÊ RANG XAY
        </Text>
        <Text position={[2.2, 0.58, 0.47]} fontSize={0.14} fontWeight={700} color="#3a2114" anchorX="center" anchorY="middle">
          PHIN SỮA ĐÁ · FREEZE · TRÀ SEN VÀNG
        </Text>

        {Array.from({ length: 12 }, (_, i) => -3.2 + i * 0.22).map((tx, ti) => (
          <mesh key={ti} position={[tx, 1.17, 0.16]} castShadow>
            <cylinderGeometry args={[0.048, 0.048, 0.17, 12]} />
            <meshStandardMaterial color={ti % 2 === 0 ? '#e85d24' : '#c8282e'} roughness={0.32} />
          </mesh>
        ))}

        {/* Dual Commercial Espresso Machines */}
        {([-3.8, -0.4] as const).map((ex, ei) => (
          <mesh key={`esp-${ei}`} position={[ex, 1.30, -0.05]} castShadow>
            <boxGeometry args={[0.76, 0.44, 0.50]} />
            <meshStandardMaterial color="#dce2ea" roughness={0.16} metalness={0.88} envMap={env} />
          </mesh>
        ))}

        {/* POS Touchscreen Registers */}
        {([-1.6, 1.0] as const).map((px, pi) => (
          <group key={`pos-${pi}`} position={[px, 1.09, 0.08]}>
            <mesh position={[0, 0.18, 0]} rotation={[0.28, 0, 0]} castShadow>
              <boxGeometry args={[0.34, 0.24, 0.03]} />
              <meshStandardMaterial color="#181a20" roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.18, 0.018]} rotation={[0.28, 0, 0]}>
              <planeGeometry args={[0.29, 0.19]} />
              <meshBasicMaterial color="#fff3dc" />
            </mesh>
          </group>
        ))}

        {/* Illuminated Glass Pastry & Cake Display Case */}
        <group position={[3.1, 1.09, 0.04]}>
          <mesh position={[0, 0.28, 0]} renderOrder={4}>
            <boxGeometry args={[2.1, 0.56, 0.66]} />
            <meshPhysicalMaterial color="#eef8fa" transparent opacity={0.26} roughness={0.06} clearcoat={1} envMap={env} depthWrite={false} />
          </mesh>
          {[0.12, 0.34].map((py, pi) => (
            <group key={pi} position={[0, py, 0]}>
              <mesh>
                <boxGeometry args={[2.0, 0.02, 0.54]} />
                <meshStandardMaterial color="#f5ece0" roughness={0.3} />
              </mesh>
              {[-0.72, -0.36, 0, 0.36, 0.72].map((px, bi) => (
                <mesh key={bi} position={[px, 0.055, 0]} castShadow>
                  <capsuleGeometry args={[0.045, pi === 0 ? 0.12 : 0.06, 6, 10]} />
                  <meshStandardMaterial color={pi === 0 ? '#d48d44' : bi % 2 === 0 ? '#6b8e4e' : '#b22830'} roughness={0.48} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      </group>

      {/* 3 Highlands Baristas Behind the Expanded Espresso Counter */}
      <HighlandsBaristaNpc seed={6501} position={[17.35, 0, -13.4]} rotationY={-Math.PI / 2} />
      <HighlandsBaristaNpc seed={6502} position={[17.35, 0, -10.35]} rotationY={-Math.PI / 2} />
      <HighlandsBaristaNpc seed={6503} position={[17.35, 0, -7.2]} rotationY={-Math.PI / 2} />

      {/* 6. 7 MODERN CAFE SEATING TABLES (Knockable by Tucson!) & SEATED CUSTOMERS */}
      <KnockableShopFixture id="highlands-table-1" localPos={[7.65, 0, -16.8]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.68}>
        <HighlandsModernTableSet position={[0, 0, 0]} loungeChairs withFreeze />
      </KnockableShopFixture>
      <KnockableShopFixture id="highlands-table-2" localPos={[7.65, 0, -12.4]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.68}>
        <HighlandsModernTableSet position={[0, 0, 0]} loungeChairs />
      </KnockableShopFixture>
      <KnockableShopFixture id="highlands-table-3" localPos={[7.65, 0, -8.0]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.68}>
        <HighlandsModernTableSet position={[0, 0, 0]} loungeChairs withFreeze />
      </KnockableShopFixture>
      <KnockableShopFixture id="highlands-table-4" localPos={[7.65, 0, -3.4]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.68}>
        <HighlandsModernTableSet position={[0, 0, 0]} loungeChairs />
      </KnockableShopFixture>
      <KnockableShopFixture id="highlands-table-5" localPos={[11.95, 0, -15.5]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.68}>
        <HighlandsModernTableSet position={[0, 0, 0]} withFreeze />
      </KnockableShopFixture>
      <KnockableShopFixture id="highlands-table-6" localPos={[11.95, 0, -10.5]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.68}>
        <HighlandsModernTableSet position={[0, 0, 0]} />
      </KnockableShopFixture>
      <KnockableShopFixture id="highlands-table-7" localPos={[11.95, 0, -5.5]} worldOffsetX={ATRIUM_SHIFT_X} radius={0.68}>
        <HighlandsModernTableSet position={[0, 0, 0]} withFreeze />
      </KnockableShopFixture>

      <SeatedCafeCustomer seed={6103} position={[7.65, 0, -16.22]} rotationY={Math.PI} hairStyle="long_straight" />
      <SeatedCafeCustomer seed={6208} position={[7.65, 0, -8.58]} rotationY={0} hairStyle="short_male" gender="male" />
      <SeatedCafeCustomer seed={6315} position={[11.95, 0, -9.92]} rotationY={Math.PI} hairStyle="shoulder_layered" />
      <SeatedCafeCustomer seed={6412} position={[11.95, 0, -4.92]} rotationY={Math.PI} hairStyle="low_bun" />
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

function WinMartWheeledRedBasket({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} name="winmartWheeledBasket">
      {/* Tapered perforated red rolling basket body */}
      <mesh position={[0, 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.17, 0.42, 4]} />
        <meshStandardMaterial color="#dc1b28" roughness={0.38} />
      </mesh>
      {/* Telescopic black pull handle */}
      <mesh position={[-0.14, 0.56, -0.10]}>
        <cylinderGeometry args={[0.010, 0.010, 0.36, 8]} />
        <meshStandardMaterial color="#1c1f26" roughness={0.4} />
      </mesh>
      <mesh position={[-0.14, 0.56, 0.10]}>
        <cylinderGeometry args={[0.010, 0.010, 0.36, 8]} />
        <meshStandardMaterial color="#1c1f26" roughness={0.4} />
      </mesh>
      <mesh position={[-0.14, 0.74, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 0.22, 8]} />
        <meshStandardMaterial color="#1c1f26" roughness={0.4} />
      </mesh>
    </group>
  );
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
      {!isCharacterView && !isMirrorMode && (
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

function WinMartCheckoutLane({
  laneNumber,
  displayNumber,
  xPos
}: {
  laneNumber: number;
  displayNumber: number;
  xPos: number;
}) {
  return (
    <group position={[xPos, 0, 13.05]} name={`winmartCheckoutLane-${displayNumber}`}>
      {/* Cashier Red Booth Enclosure */}
      <mesh position={[-0.55, 0.46, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.10, 0.92, 1.55]} />
        <meshStandardMaterial color="#e31837" roughness={0.38} />
      </mesh>
      <mesh position={[-0.25, 0.46, -0.74]} castShadow>
        <boxGeometry args={[0.56, 0.92, 0.08]} />
        <meshStandardMaterial color="#e31837" roughness={0.38} />
      </mesh>

      {/* Main Motorized Conveyor Checkout Counter Body */}
      <mesh position={[0.24, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.68, 0.90, 2.16]} />
        <meshStandardMaterial color="#e31837" roughness={0.36} />
      </mesh>
      {/* Stainless Steel Countertop & Black Conveyor Belt with Chrome Edge Bumpers */}
      <mesh position={[0.24, 0.915, 0]} receiveShadow>
        <boxGeometry args={[0.72, 0.035, 2.20]} />
        <meshStandardMaterial color="#d4dae2" roughness={0.22} metalness={0.82} />
      </mesh>
      <mesh position={[0.26, 0.936, 0.42]}>
        <boxGeometry args={[0.48, 0.015, 1.16]} />
        <meshStandardMaterial color="#1d2026" roughness={0.72} />
      </mesh>

      {/* Embedded Bi-Optic Laser Barcode Scanner Window */}
      <mesh position={[0.20, 0.938, -0.32]}>
        <boxGeometry args={[0.36, 0.016, 0.32]} />
        <meshStandardMaterial color="#8fb8c9" emissive="#ff3b30" emissiveIntensity={0.28} roughness={0.15} />
      </mesh>

      {/* POS Touchscreen Register (with blue grid POS screen matching photo 1) */}
      <group position={[0.08, 0.94, -0.62]}>
        <mesh position={[0, 0.12, 0]}>
          <cylinderGeometry args={[0.025, 0.035, 0.24, 10]} />
          <meshStandardMaterial color="#232730" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.28, 0]} rotation={[0, Math.PI / 2, 0.22]} castShadow>
          <boxGeometry args={[0.34, 0.24, 0.03]} />
          <meshStandardMaterial color="#191c24" roughness={0.3} />
        </mesh>
        <mesh position={[-0.018, 0.28, 0]} rotation={[0, -Math.PI / 2, -0.22]}>
          <planeGeometry args={[0.29, 0.19]} />
          <meshBasicMaterial color="#9fd0f5" />
        </mesh>
      </group>

      {/* Realistic Grocery Items on Belt: Golden Cooking Oil Bottle, Dark Soy Sauce Bottle, Fresh Meat Tray & Rice Bag */}
      <mesh position={[0.28, 1.05, 0.56]} castShadow>
        <cylinderGeometry args={[0.038, 0.042, 0.22, 12]} />
        <meshStandardMaterial color="#f5d442" roughness={0.22} />
      </mesh>
      <mesh position={[0.20, 1.04, 0.50]} castShadow>
        <cylinderGeometry args={[0.032, 0.036, 0.20, 12]} />
        <meshStandardMaterial color="#2d1e18" roughness={0.25} />
      </mesh>
      <mesh position={[0.24, 0.97, 0.24]} castShadow>
        <boxGeometry args={[0.16, 0.05, 0.20]} />
        <meshStandardMaterial color="#f2a6a6" roughness={0.4} />
      </mesh>
      <mesh position={[0.24, 1.00, -0.86]} castShadow>
        <boxGeometry args={[0.22, 0.12, 0.26]} />
        <meshStandardMaterial color="#fff8f5" roughness={0.55} />
      </mesh>

      {/* Ceiling-Suspended Dark-Charcoal Lane Number Sign ("24", "23", "22") matching photo 1! */}
      <group position={[0.24, 3.35, -0.35]}>
        <mesh position={[-0.18, 0.72, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 1.44, 6]} />
          <meshStandardMaterial color="#8c949e" roughness={0.4} metalness={0.7} />
        </mesh>
        <mesh position={[0.18, 0.72, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 1.44, 6]} />
          <meshStandardMaterial color="#8c949e" roughness={0.4} metalness={0.7} />
        </mesh>
        <mesh castShadow>
          <boxGeometry args={[0.52, 0.54, 0.06]} />
          <meshStandardMaterial color="#383c44" roughness={0.48} />
        </mesh>
        {/* Angled red bottom lip */}
        <mesh position={[0, -0.28, 0]}>
          <boxGeometry args={[0.52, 0.045, 0.064]} />
          <meshStandardMaterial color="#e31837" roughness={0.35} />
        </mesh>
        <Text position={[0, 0.02, -0.036]} rotation={[0, Math.PI, 0]} fontSize={0.28} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          {String(displayNumber)}
        </Text>
        <Text position={[0, 0.02, 0.036]} fontSize={0.28} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          {String(displayNumber)}
        </Text>
      </group>

      {/* Female WinMart Cashier NPC in Red Polo with Yellow Collar ("Sẵn sàng phục vụ !") */}
      <WinMartCashierNpc laneIndex={laneNumber} position={[-0.22, 0, -0.18]} />
    </group>
  );
}

function WinMartSecurityGuardNpc({
  position,
  rotationY = -2.42
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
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

  useFrame((state) => {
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

  return (
    <group position={position} rotation={[0, rotationY, 0]} name="winmartSecurityGuard">
      <ChibiAvatar
        palette={palette}
        pose="standing"
        isStaff
        initialTexture={exprTextures.neutral}
        rigRefs={rigRefs}
      />
      {!isCharacterView && !isMirrorMode && (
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
function WinMartSanakyFreezer({
  position,
  env,
  variant = 'seafood'
}: {
  position: [number, number, number];
  env: THREE.Texture;
  variant?: 'seafood' | 'meat' | 'icecream';
}) {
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

      {/* Curved/Angled Transparent Sliding Glass Top Lids */}
      {([-0.49, 0.49] as const).map((gz, gi) => (
        <group key={gi} position={[0, 0.915, gz]}>
          <mesh renderOrder={4}>
            <boxGeometry args={[1.26, 0.018, 0.94]} />
            <meshPhysicalMaterial
              color="#eaf7ff"
              transparent
              opacity={0.26}
              roughness={0.05}
              metalness={0.05}
              clearcoat={1}
              clearcoatRoughness={0.05}
              envMap={env}
              depthWrite={false}
            />
          </mesh>
          {/* Silver Glass Lid Pull Handle */}
          <mesh position={[0, 0.018, gi === 0 ? -0.34 : 0.34]}>
            <boxGeometry args={[0.28, 0.022, 0.032]} />
            <meshStandardMaterial color="#d2d8e2" roughness={0.24} metalness={0.78} />
          </mesh>
        </group>
      ))}

      {/* Crisp Blue-White "SANAKY" Brand Badges & "THỰC PHẨM ĐÔNG LẠNH" Labels on Both Long Sides */}
      {([-1, 1] as const).map((side) => (
        <group
          key={side}
          position={[side * 0.706, 0.60, 0]}
          rotation={[0, side === 1 ? Math.PI / 2 : -Math.PI / 2, 0]}
        >
          {/* Sanaky Blue Pill Header */}
          <mesh position={[-0.58, 0.12, 0.004]}>
            <boxGeometry args={[0.56, 0.13, 0.008]} />
            <meshStandardMaterial color="#0b5ed7" roughness={0.26} />
          </mesh>
          <Text
            position={[-0.58, 0.12, 0.012]}
            fontSize={0.078}
            fontWeight={700}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            SANAKY
          </Text>
          <Text
            position={[0.26, 0.12, 0.010]}
            fontSize={0.068}
            fontWeight={700}
            color="#0b4da2"
            anchorX="center"
            anchorY="middle"
          >
            THỰC PHẨM ĐÔNG LẠNH
          </Text>
          {/* Temperature dial & power LEDs on lower-left */}
          <mesh position={[-0.78, -0.34, 0.005]}>
            <boxGeometry args={[0.22, 0.09, 0.010]} />
            <meshStandardMaterial color="#e6ebf2" roughness={0.35} />
          </mesh>
          <mesh position={[-0.84, -0.34, 0.012]}>
            <circleGeometry args={[0.012, 10]} />
            <meshBasicMaterial color="#16a34a" />
          </mesh>
          <mesh position={[-0.79, -0.34, 0.012]}>
            <circleGeometry args={[0.012, 10]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
        </group>
      ))}

      {/* End-Face SANAKY Logo & Digital Cold Badge (-Z and +Z faces) */}
      {([-1, 1] as const).map((zSide) => (
        <group
          key={zSide}
          position={[0, 0.64, zSide * 1.046]}
          rotation={[0, zSide === -1 ? Math.PI : 0, 0]}
        >
          <mesh position={[0, 0.06, 0.004]}>
            <boxGeometry args={[0.52, 0.12, 0.008]} />
            <meshStandardMaterial color="#0b5ed7" roughness={0.26} />
          </mesh>
          <Text
            position={[0, 0.06, 0.012]}
            fontSize={0.072}
            fontWeight={700}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            SANAKY
          </Text>
          <Text
            position={[0, -0.08, 0.010]}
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
          <Text position={[0, 0.16, 0.014]} fontSize={0.095} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
            WinMart+
          </Text>
          <mesh position={[0, -0.07, 0.012]}>
            <boxGeometry args={[0.92, 0.22, 0.006]} />
            <meshStandardMaterial color="#ffffff" roughness={0.38} />
          </mesh>
          <Text position={[0, -0.07, 0.018]} fontSize={0.088} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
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
        <mesh position={[0, 0.17, 0.012]}>
          <boxGeometry args={[0.32, 0.10, 0.004]} />
          <meshStandardMaterial color="#e31828" roughness={0.35} />
        </mesh>
        <Text position={[0, 0.17, 0.016]} fontSize={0.044} fontWeight={700} color="#ffffff" anchorX="center" anchorY="middle">
          GIÁ TỐT MỖI NGÀY
        </Text>
        <Text position={[0, -0.04, 0.016]} fontSize={0.082} fontWeight={700} color="#d91924" anchorX="center" anchorY="middle">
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
      {/* Matte-Black Steel Upright End Frames & Center Spine (Photo 3 black gondola frames!) */}
      {([-2.10, 0, 2.10] as const).map((fz) => (
        <group key={fz} position={[0, 1.04, fz]}>
          <mesh position={[-0.46, 0, 0]} castShadow>
            <boxGeometry args={[0.04, 1.92, 0.04]} />
            <meshStandardMaterial color="#181a20" roughness={0.42} metalness={0.6} />
          </mesh>
          <mesh position={[0.46, 0, 0]} castShadow>
            <boxGeometry args={[0.04, 1.92, 0.04]} />
            <meshStandardMaterial color="#181a20" roughness={0.42} metalness={0.6} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.06, 1.88, 4.20]} />
        <meshStandardMaterial color="#23262e" roughness={0.48} />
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
          <mesh position={[0, 0, -2.136]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.96, 0.84]} />
            <meshBasicMaterial map={helloVietnamTex} />
          </mesh>
          {([-1, 1] as const).map((side) => (
            <mesh
              key={side}
              position={[side * 0.495, 0, 0]}
              rotation={[0, side === 1 ? Math.PI / 2 : -Math.PI / 2, 0]}
            >
              <planeGeometry args={[4.22, 0.84]} />
              <meshBasicMaterial map={helloVietnamTex} />
            </mesh>
          ))}
        </group>
      )}

      {/* 4 Tiers of Matte-Black Steel Shelves + Yellow Price Rails Stocked Densely */}
      {[0.36, 0.80, 1.24, 1.66].map((sy, ti) => (
        <group key={ti} position={[0, sy, 0]}>
          <mesh receiveShadow>
            <boxGeometry args={[0.94, 0.032, 4.20]} />
            <meshStandardMaterial color="#1c1e24" roughness={0.42} />
          </mesh>
          {/* Crisp Yellow Price Tag Rail on Both Sides */}
          <mesh position={[-0.474, 0, 0]}>
            <boxGeometry args={[0.008, 0.032, 4.18]} />
            <meshStandardMaterial color="#ffd400" roughness={0.38} />
          </mesh>
          <mesh position={[0.474, 0, 0]}>
            <boxGeometry args={[0.008, 0.032, 4.18]} />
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
        <meshStandardMaterial color="#262b34" roughness={0.38} />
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

export function WinMartSupermarketExpansion({ env }: { env: THREE.Texture }) {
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

  // Recessed supermarket ceiling downlights spanning all 3 zones (Z = 11.45 .. 35.5)
  const marketDownlights: Array<[number, number]> = useMemo(
    () => [
      [-7.8, 11.45],
      [-3.45, 13.05],
      [0.0, 13.05],
      [3.45, 13.05],
      [8.6, 11.45],
      [-8.6, 17.6],
      [0.1, 18.0],
      [8.5, 18.2],
      [-8.6, 22.4],
      [-3.4, 24.4],
      [0.6, 24.4],
      [4.6, 24.4],
      [8.8, 24.4],
      [-8.6, 30.5],
      [-3.4, 31.6],
      [0.6, 31.6],
      [4.6, 31.6],
      [8.8, 31.6],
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
      {/* Crisp Bright Retail Supermarket Interior Dynamic Lighting across Full 28.6m Depth */}
      <pointLight position={[0, 4.35, 14.0]} color="#f8fbff" intensity={2.2} distance={17.5} decay={2} />
      <pointLight position={[0, 4.35, 21.5]} color="#fffdf8" intensity={2.2} distance={17.5} decay={2} />
      <pointLight position={[0, 4.35, 29.0]} color="#f8fbff" intensity={2.2} distance={17.5} decay={2} />
      <pointLight position={[0, 4.35, 35.8]} color="#fffaf0" intensity={2.1} distance={17.0} decay={2} />

      {/* 1. GLOSSY WHITE PORCELAIN SUPERMARKET TILED FLOOR (28.8 m × 28.6 m, Z = 10.2 .. 38.8) */}
      <mesh position={[0, 0.005, 24.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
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
        />
      </mesh>

      {/* Bright White Drop Ceiling (matching Photo 2 bright ceiling!) + Parallel Linear White LED Tube Rows */}
      <mesh position={[0, 4.94, 24.5]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28.8, 28.6]} />
        <meshStandardMaterial color="#f2f4f7" roughness={0.78} metalness={0.04} />
      </mesh>
      {[12.2, 16.0, 19.8, 23.6, 27.4, 31.2, 35.0].map((lz) =>
        [-9.2, 0, 9.2].map((lx) => (
          <group key={`${lx}-${lz}`} position={[lx, 4.86, lz]}>
            <mesh>
              <boxGeometry args={[6.8, 0.048, 0.15]} />
              <meshStandardMaterial color="#ffffff" emissive="#f4f8ff" emissiveIntensity={3.2} toneMapped={false} />
            </mesh>
            <mesh position={[0, -1.25, 0]}>
              <planeGeometry args={[6.6, 2.45]} />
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

      {/* Perimeter Matte-Black Track Spotlights along West & East Wall Shelves (Photo 2!) */}
      {([-13.2, 13.2] as const).map((tx, ti) => (
        <group key={ti} position={[tx, 4.78, 24.5]}>
          <mesh>
            <boxGeometry args={[0.05, 0.04, 26.8]} />
            <meshStandardMaterial color="#1f232a" roughness={0.45} metalness={0.6} />
          </mesh>
          {[13.5, 16.5, 19.5, 22.5, 25.5, 28.5, 31.5, 34.5].map((sz) => (
            <mesh
              key={sz}
              position={[0, -0.09, sz - 24.5]}
              rotation={[0, 0, ti === 0 ? 0.45 : -0.45]}
            >
              <cylinderGeometry args={[0.045, 0.055, 0.16, 10]} />
              <meshStandardMaterial color="#1a1d24" roughness={0.38} metalness={0.5} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Focused Recessed Supermarket Downlights & Floor Glow Pools */}
      <RetailCeilingDownlightGrid
        ceilingY={4.92}
        positions={marketDownlights}
        coneAlpha={downConeAlpha}
        poolAlpha={softRadialAlpha}
        bezelColor="#252932"
        emissiveColor="#ffffff"
        coneColor="#f0f6ff"
        coneLength={3.1}
        coneOpacity={0.05}
        floorPoolY={0.010}
        floorPoolOpacity={0.062}
      />

      {/* Grounded Ambient-Occlusion Contact Shadows under Key Islands, Checkouts & Gondolas */}
      <SoftContactShadow position={[-3.45, 0.009, 13.05]} width={1.65} depth={2.55} opacity={0.26} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[0.0, 0.009, 13.05]} width={1.65} depth={2.55} opacity={0.26} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[3.45, 0.009, 13.05]} width={1.65} depth={2.55} opacity={0.26} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.009, 17.60]} width={2.15} depth={3.85} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.009, 22.40]} width={2.15} depth={3.85} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[8.50, 0.009, 16.95]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[8.50, 0.009, 19.55]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.009, 27.45]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.009, 30.55]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      <SoftContactShadow position={[-8.60, 0.009, 33.65]} width={1.75} depth={2.45} opacity={0.28} alphaMap={softRadialAlpha} />
      {[-3.4, 0.6, 4.6, 8.8].map((gx) => (
        <group key={gx}>
          <SoftContactShadow position={[gx, 0.009, 24.4]} width={1.45} depth={4.65} opacity={0.26} alphaMap={softRadialAlpha} />
          <SoftContactShadow position={[gx, 0.009, 31.6]} width={1.45} depth={4.65} opacity={0.26} alphaMap={softRadialAlpha} />
        </group>
      ))}

      {/* 2. PERIMETER WALLS (Z = 10.2 .. 38.8) + ICONIC PHOTO 2 & PHOTO 3 BRIGHT YELLOW UPPER SLOGAN BAND */}
      {/* West Wall (inner face X = -14.25) */}
      <mesh position={[-14.4, 2.6, 24.5]} receiveShadow>
        <boxGeometry args={[0.3, 5.2, 28.8]} />
        <meshStandardMaterial
          color="#ffffff"
          map={marketWallMaps.colorMap}
          bumpMap={marketWallMaps.bumpMap}
          bumpScale={0.008}
          roughness={0.56}
          envMap={env}
          envMapIntensity={0.18}
        />
      </mesh>
      <group position={[-14.23, 3.82, 24.5]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[28.4, 0.72, 0.04]} />
          <meshStandardMaterial color="#f2e205" roughness={0.38} />
        </mesh>
        <Text position={[8.6, 0, 0.03]} fontSize={0.34} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          CHẤT LƯỢNG HƠN
        </Text>
        <Text position={[0.0, 0, 0.03]} fontSize={0.34} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          TƯƠI NGON MỖI NGÀY
        </Text>
        <Text position={[-8.6, 0, 0.03]} fontSize={0.34} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          RẺ HƠN - CHẤT LƯỢNG HƠN
        </Text>
      </group>

      {/* East Wall (inner face X = +14.25) */}
      <mesh position={[14.4, 2.6, 24.5]} receiveShadow>
        <boxGeometry args={[0.3, 5.2, 28.8]} />
        <meshStandardMaterial
          color="#ffffff"
          map={marketWallMaps.colorMap}
          bumpMap={marketWallMaps.bumpMap}
          bumpScale={0.008}
          roughness={0.56}
          envMap={env}
          envMapIntensity={0.18}
        />
      </mesh>
      <group position={[14.23, 3.82, 24.5]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[28.4, 0.72, 0.04]} />
          <meshStandardMaterial color="#f2e205" roughness={0.38} />
        </mesh>
        <Text position={[-8.6, 0, 0.03]} fontSize={0.34} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          CHẤT LƯỢNG HƠN
        </Text>
        <Text position={[0.0, 0, 0.03]} fontSize={0.34} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          KHUYẾN MẠI Promotion
        </Text>
        <Text position={[8.6, 0, 0.03]} fontSize={0.34} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          RẺ HƠN - CHẤT LƯỢNG HƠN
        </Text>
      </group>

      {/* Deep South Back Wall (inner face Z = +38.65) + Yellow Upper Slogan Band & Photo 3 "SALE" Graphic */}
      <mesh position={[0, 2.6, 38.8]} receiveShadow>
        <boxGeometry args={[29.1, 5.2, 0.3]} />
        <meshStandardMaterial
          color="#ffffff"
          map={marketWallMaps.colorMap}
          bumpMap={marketWallMaps.bumpMap}
          bumpScale={0.008}
          roughness={0.56}
          envMap={env}
          envMapIntensity={0.18}
        />
      </mesh>
      <group position={[0, 3.84, 38.63]} rotation={[0, Math.PI, 0]}>
        <mesh>
          <boxGeometry args={[28.5, 0.80, 0.04]} />
          <meshStandardMaterial color="#f2e205" roughness={0.38} />
        </mesh>
        <Text position={[8.2, 0, 0.03]} fontSize={0.34} fontWeight={700} color="#e31828" anchorX="center" anchorY="middle">
          RẺ HƠN - CHẤT LƯỢNG HƠN
        </Text>
        <Text position={[0.0, 0, 0.03]} fontSize={0.34} fontWeight={700} color="#475569" anchorX="center" anchorY="middle">
          KHUYẾN MẠI Promotion
        </Text>
        <Text position={[-8.6, 0, 0.03]} fontSize={0.44} fontWeight={700} color="#3f4650" anchorX="center" anchorY="middle">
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
        <mesh position={[0, 4.44, 0]}>
          <boxGeometry args={[27.84, 0.04, 0.48]} />
          <meshStandardMaterial color="#8a121b" roughness={0.35} />
        </mesh>
        <mesh position={[0, 3.60, 0]}>
          <boxGeometry args={[27.84, 0.04, 0.48]} />
          <meshStandardMaterial color="#8a121b" roughness={0.35} />
        </mesh>
        {([-8.2, 0, 8.2] as const).map((lx, li) => (
          <Text
            key={li}
            position={[lx, 4.02, -0.25]}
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

      {/* 4. FRONT PROMOTIONAL ZONE + 3 CHECKOUT LANES + 1 SECURITY GUARD NEAR CHECKOUT (All Fixtures Knockable!) */}
      <KnockableShopFixture id="wm-promo-coca" localPos={[-8.95, 0, 11.38]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.78}>
        <WinMartPromoDumpBin position={[0, 0, 0]} variant="coca" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-promo-snacks" localPos={[-6.85, 0, 11.38]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.78}>
        <WinMartPromoDumpBin position={[0, 0, 0]} variant="snacks" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-fruit-showcase" localPos={[8.60, 0, 11.45]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.05}>
        <WinMartWickerCrateAndChilledFruitShowcase position={[0, 0, 0]} env={env} />
      </KnockableShopFixture>

      <KnockableShopFixture id="wm-checkout-1" localPos={[-3.45, 0, 13.05]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
        <group position={[3.45, 0, -13.05]}>
          <WinMartCheckoutLane laneNumber={1} displayNumber={24} xPos={-3.45} />
        </group>
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-checkout-2" localPos={[0.0, 0, 13.05]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
        <group position={[0.0, 0, -13.05]}>
          <WinMartCheckoutLane laneNumber={2} displayNumber={23} xPos={0.0} />
        </group>
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-checkout-3" localPos={[3.45, 0, 13.05]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
        <group position={[-3.45, 0, -13.05]}>
          <WinMartCheckoutLane laneNumber={3} displayNumber={22} xPos={3.45} />
        </group>
      </KnockableShopFixture>

      {/* 1 Security Guard standing alert near the WinMart checkout area */}
      <WinMartSecurityGuardNpc position={[5.35, 0, 13.05]} rotationY={-2.42} />

      {/* Red Wheeled WinMart Shopping Baskets placed near the entrance & produce aisle */}
      <KnockableShopFixture id="wm-basket-1" localPos={[-4.55, 0, 11.45]} rotationY={0.3} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.36} bumpHeight={0.14}>
        <WinMartWheeledRedBasket position={[0, 0, 0]} rotationY={0} />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-basket-2" localPos={[-5.15, 0, 16.40]} rotationY={-0.35} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.36} bumpHeight={0.14}>
        <WinMartWheeledRedBasket position={[0, 0, 0]} rotationY={0} />
      </KnockableShopFixture>

      {/* 5. STRICTLY WALL-FLUSH PERIMETER SHELVES & CHILLERS ("tủ sát tường" — ZERO gap!) */}
      {/* West Wall (inner face X = -14.25): Front Snacks Wall Shelves + Rear Glass Wall Chillers */}
      <WinMartWallShelfUnit position={[-13.87, 0, 15.10]} rotationY={Math.PI / 2} length={4.25} kind="snacks" />
      <WinMartWallShelfUnit position={[-13.87, 0, 19.50]} rotationY={Math.PI / 2} length={4.25} kind="snacks" />
      <WallGlassFreezerUnit
        position={[-13.89, 0, 25.20]}
        rotationY={Math.PI / 2}
        length={4.30}
        title="SỮA TƯƠI · SỮA CHUA"
        env={env}
      />
      <WallGlassFreezerUnit
        position={[-13.89, 0, 29.70]}
        rotationY={Math.PI / 2}
        length={4.30}
        title="THỊT MÁT MEATDeli"
        env={env}
      />
      <WallGlassFreezerUnit
        position={[-13.89, 0, 34.20]}
        rotationY={Math.PI / 2}
        length={4.30}
        title="THỰC PHẨM CHẾ BIẾN"
        env={env}
      />

      {/* East Wall (inner face X = +14.25): Continuous Tall Wall-Flush Shelves (Photo 2 right wall!) */}
      <WinMartWallShelfUnit position={[13.87, 0, 15.20]} rotationY={-Math.PI / 2} length={4.45} kind="oils" />
      <WinMartWallShelfUnit position={[13.87, 0, 19.80]} rotationY={-Math.PI / 2} length={4.45} kind="beverages" />
      <WinMartWallShelfUnit position={[13.87, 0, 24.40]} rotationY={-Math.PI / 2} length={4.45} kind="snacks" />
      <WinMartWallShelfUnit position={[13.87, 0, 29.00]} rotationY={-Math.PI / 2} length={4.45} kind="beverages" />
      <WinMartWallShelfUnit position={[13.87, 0, 33.60]} rotationY={-Math.PI / 2} length={4.45} kind="household" />

      {/* Deep South Back Wall (inner face Z = +38.65): Fresh Meat/Seafood + Photo 1 "Bếp nhà mình" + Dry Goods */}
      <WinMartBackDeliAndSeafoodWall env={env} />

      {/* 6. ZONE 1 (Z = 15.8 .. 24.2): PRODUCE ISLANDS + RED WIRE BINS + WHITE SANAKY FREEZERS (All Knockable!) */}
      <KnockableShopFixture id="wm-produce-1" localPos={[-8.60, 0, 17.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.05}>
        <WinMartProduceCrateIsland position={[0, 0, 0]} variant="tomato_apple" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-produce-2" localPos={[-8.60, 0, 22.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.05}>
        <WinMartProduceCrateIsland position={[0, 0, 0]} variant="banana_squash" />
      </KnockableShopFixture>

      <KnockableShopFixture id="wm-wirebin-1" localPos={[-1.60, 0, 16.85]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.78}>
        <WinMartRedWirePromoBin position={[0, 0, 0]} kind="coca" badgeText="RẺ HƠN" priceText="219.000đ" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-wirebin-2" localPos={[-1.60, 0, 19.05]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.78}>
        <WinMartRedWirePromoBin position={[0, 0, 0]} kind="tiger" badgeText="CHẤT LƯỢNG HƠN" priceText="280.000đ" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-wirebin-3" localPos={[1.80, 0, 16.85]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.78}>
        <WinMartRedWirePromoBin position={[0, 0, 0]} kind="heineken" badgeText="RẺ HƠN" priceText="345.000đ" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-wirebin-4" localPos={[1.80, 0, 19.05]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.78}>
        <WinMartRedWirePromoBin position={[0, 0, 0]} kind="mixed" badgeText="CHẤT LƯỢNG HƠN" priceText="189.000đ" />
      </KnockableShopFixture>

      {/* 5 Waist-High White Sanaky Chest Freezers (Knockable by Tucson!) */}
      <KnockableShopFixture id="wm-freezer-1" localPos={[8.50, 0, 16.95]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
        <WinMartSanakyFreezer position={[0, 0, 0]} env={env} variant="icecream" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-freezer-2" localPos={[8.50, 0, 19.55]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
        <WinMartSanakyFreezer position={[0, 0, 0]} env={env} variant="seafood" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-freezer-3" localPos={[-8.60, 0, 27.45]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
        <WinMartSanakyFreezer position={[0, 0, 0]} env={env} variant="seafood" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-freezer-4" localPos={[-8.60, 0, 30.55]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
        <WinMartSanakyFreezer position={[0, 0, 0]} env={env} variant="meat" />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-freezer-5" localPos={[-8.60, 0, 33.65]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={0.95}>
        <WinMartSanakyFreezer position={[0, 0, 0]} env={env} variant="icecream" />
      </KnockableShopFixture>

      {/* 7. ZONE 2 & ZONE 3 DEEP BLACK-FRAME GONDOLA AISLES (All Knockable by Tucson!) */}
      <KnockableShopFixture id="wm-gondola-1" localPos={[-3.40, 0, 24.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
        <SupermarketGondolaAisle
          position={[0, 0, 0]}
          title="BÁNH KẸO - CONFECTIONERY"
          subTitle="TRÁI CÂY SẤY - DRIED FRUIT"
          kind="snacks"
          withHelloVietnamCrown
          helloVietnamTex={helloVietnamTex}
        />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-gondola-2" localPos={[0.60, 0, 24.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
        <SupermarketGondolaAisle
          position={[0, 0, 0]}
          title="BÁNH QUY · SÔ CÔ LA · MÌ GÓI"
          subTitle="BISCUITS & NOODLES"
          kind="snacks"
        />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-gondola-3" localPos={[4.60, 0, 24.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
        <SupermarketGondolaAisle
          position={[0, 0, 0]}
          title="ĐỒ GIA DỤNG & NHÀ BẾP"
          subTitle="HOUSEHOLD & KITCHENWARE"
          kind="household"
        />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-gondola-4" localPos={[8.80, 0, 24.40]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
        <SupermarketGondolaAisle
          position={[0, 0, 0]}
          title="RƯỢU BIA & NƯỚC GIẢI KHÁT"
          subTitle="BEVERAGES & WINE"
          kind="drinks"
        />
      </KnockableShopFixture>

      <KnockableShopFixture id="wm-gondola-5" localPos={[-3.40, 0, 31.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
        <SupermarketGondolaAisle
          position={[0, 0, 0]}
          title="GẠO · NGŨ CỐC · ĐỒ KHÔ"
          subTitle="RICE & DRY GROCERIES"
          kind="snacks"
        />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-gondola-6" localPos={[0.60, 0, 31.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
        <SupermarketGondolaAisle
          position={[0, 0, 0]}
          title="GIA VỊ · NƯỚC CHẤM · DẦU ĂN"
          subTitle="SAUCES & COOKING OILS"
          kind="drinks"
        />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-gondola-7" localPos={[4.60, 0, 31.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
        <SupermarketGondolaAisle
          position={[0, 0, 0]}
          title="CHĂM SÓC GIA ĐÌNH & GIẶT XẢ"
          subTitle="HOME CARE & DETERGENTS"
          kind="household"
        />
      </KnockableShopFixture>
      <KnockableShopFixture id="wm-gondola-8" localPos={[8.80, 0, 31.60]} worldOffsetZ={ATRIUM_SHIFT_Z} radius={1.25} fallLift={0.34}>
        <SupermarketGondolaAisle
          position={[0, 0, 0]}
          title="HÓA MỸ PHẨM & CHĂM SÓC CÁ NHÂN"
          subTitle="PERSONAL CARE"
          kind="household"
        />
      </KnockableShopFixture>

      {/* Overhead Numbered Aisle Signs ("13", "12", "11", "10", "09") & "GIẢM GIÁ MỖI NGÀY" Danglers (Photo 3!) */}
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
      <WinMartSaleDangler position={[-1.4, 3.78, 22.0]} />
      <WinMartSaleDangler position={[6.7, 3.78, 29.4]} />
      <WinMartSaleDangler position={[2.6, 3.78, 34.4]} />
    </group>
  );
}
