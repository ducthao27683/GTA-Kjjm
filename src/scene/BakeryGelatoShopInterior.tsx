import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import { useGameStore } from '../store/useGameStore';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { LIVE_NPC_COLLIDERS } from './mallLayout';
import { PHOTO_ASSETS, getSharedPhotoTexture, getSubtlePlanterPatternTexture } from './mallTextures';
import type { BakeryCategoryId } from './bakeryShopData';
import {
  BAKERY_CHAIR_OFFSET,
  BAKERY_SEATS,
  BAKERY_TABLES,
  bakeryNpcIdForSeat,
  getBakerySeatById,
  liveBakeryState,
  type BakerySeatSpec,
  type BakeryTableSpec
} from './bakeryDiningState';
import { BakeryOrderMesh3D } from './BakeryOrderMesh3D';
import { liveCombatBus } from './combatState';
import { soundManager } from '../audio/soundManager';
import { getSharedRoundedBoxGeo } from './roundedCushionGeo';

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Clickable boutique info plaque mounted on shelves, counters, and showcases.
 * Clicking opens the Bakery & Gelato menu filtered to that station's category.
 */
function BakeryStationPlaque({
  position,
  rotation = [0, 0, 0],
  title,
  subtitle,
  accent = '#0d9488',
  category
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  title: string;
  subtitle: string;
  accent?: string;
  category: BakeryCategoryId | 'all';
}) {
  const openBakeryMenu = useGameStore((s) => s.openBakeryMenu);
  return (
    <group
      position={position}
      rotation={rotation}
      onClick={(e) => {
        e.stopPropagation();
        openBakeryMenu(category);
      }}
    >
      {/* Brushed gold / matte stand */}
      <mesh position={[0, 0.015, 0]}>
        <boxGeometry args={[0.38, 0.025, 0.12]} />
        <meshStandardMaterial color="#d4af37" metalness={0.78} roughness={0.28} />
      </mesh>
      {/* Angled crisp porcelain info card */}
      <group position={[0, 0.14, 0]} rotation={[-0.24, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.48, 0.24, 0.024]} />
          <meshStandardMaterial color="#fffdf9" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.105, 0.014]}>
          <planeGeometry args={[0.46, 0.032]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.45} />
        </mesh>
        <Text
          position={[0, 0.03, 0.015]}
          fontSize={0.056}
          fontWeight={800}
          color="#1e293b"
          anchorX="center"
          anchorY="middle"
        >
          {title}
        </Text>
        <Text
          position={[0, -0.048, 0.015]}
          fontSize={0.036}
          fontWeight={700}
          color={accent}
          anchorX="center"
          anchorY="middle"
        >
          {subtitle}
        </Text>
      </group>
    </group>
  );
}

/**
 * Blush-pink scalloped metal wireframe chair with crisp white seat cushion
 * matching the La. italiö gelato parlor reference photo.
 */
function PinkWireframeChair({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} userData={{ occlusionExempt: true }}>
      {/* 4 slender blush-pink steel legs */}
      {([
        [-0.19, 0.21, -0.19],
        [0.19, 0.21, -0.19],
        [-0.19, 0.21, 0.19],
        [0.19, 0.21, 0.19]
      ] as [number, number, number][]).map(([lx, ly, lz], i) => (
        <mesh key={i} position={[lx, ly, lz]} castShadow>
          <cylinderGeometry args={[0.012, 0.012, 0.42, 8]} />
          <meshStandardMaterial color="#e691a6" metalness={0.55} roughness={0.32} />
        </mesh>
      ))}
      {/* Cross stretcher bars */}
      <mesh position={[0, 0.14, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.008, 0.008, 0.36, 8]} />
        <meshStandardMaterial color="#e691a6" metalness={0.55} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.36, 8]} />
        <meshStandardMaterial color="#e691a6" metalness={0.55} roughness={0.32} />
      </mesh>
      {/* Crisp cream-white rounded leather padded seat cushion (top surface exact y = 0.45m matching BAKERY_SEAT_HEIGHT) */}
      <mesh
        geometry={getSharedRoundedBoxGeo(0.43, 0.062, 0.43, 0.032, 0.014)}
        position={[0, 0.42, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#faf7f2" roughness={0.40} metalness={0.04} />
      </mesh>
      {/* Scalloped wireframe backrest ribs on -Z + softly-rounded padded cream-blush leather backrest cushion */}
      <mesh position={[0, 0.84, -0.20]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, 0.44, 10]} />
        <meshStandardMaterial color="#e691a6" metalness={0.58} roughness={0.3} />
      </mesh>
      {([-0.20, -0.13, -0.065, 0, 0.065, 0.13, 0.20] as number[]).map((rx, idx) => (
        <mesh key={idx} position={[rx, 0.65, -0.20]} rotation={[-0.08, 0, 0]}>
          <cylinderGeometry args={[0.009, 0.009, 0.40, 8]} />
          <meshStandardMaterial color="#e691a6" metalness={0.55} roughness={0.32} />
        </mesh>
      ))}
      <mesh
        geometry={getSharedRoundedBoxGeo(0.38, 0.18, 0.046, 0.032, 0.012)}
        position={[0, 0.67, -0.182]}
        rotation={[-0.08, 0, 0]}
        castShadow
      >
        <meshStandardMaterial color="#f9ecf0" roughness={0.42} metalness={0.04} />
      </mesh>
      {/* Horizontal wireframe rungs */}
      {[0.57, 0.70].map((ry, idx) => (
        <mesh key={idx} position={[0, ry, -0.205]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.007, 0.007, 0.41, 8]} />
          <meshStandardMaterial color="#e691a6" metalness={0.55} roughness={0.32} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Seated Bakery & Gelato NPC customer enjoying gelato/pastries at a bistro chair.
 * Can be fought & chased away ("Đánh đuổi khách chiếm bàn") by the player to claim their seat!
 */
function BakerySeatedCustomerNpc({
  seat,
  onItemGrabbed
}: {
  seat: BakerySeatSpec;
  onItemGrabbed: (seatId: string) => void;
}) {
  const cfg = seat.npcConfig;
  const npcId = useMemo(() => bakeryNpcIdForSeat(seat.id), [seat.id]);
  const rootRef = useRef<THREE.Group>(null);
  const [poseMode, setPoseMode] = useState<'seated' | 'standing'>('seated');
  const [holdingGrabbedItem, setHoldingGrabbedItem] = useState(false);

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

  const simRef = useRef({
    panicked: false,
    worldX: seat.worldX,
    worldZ: seat.worldZ,
    rotY: seat.facingYaw,
    vx: 0,
    vz: 0,
    runCycle: 0,
    fleeUntil: 0,
    lastHitProcessed: 0,
    appliedExpr: 'smile' as ChibiExpression
  });

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: cfg?.seed ?? 4810,
        role: 'customer',
        gender: cfg?.gender ?? 'female',
        hairStyle: cfg?.hairStyle ?? 'long_straight',
        propKind: 'none'
      }),
    [cfg]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useEffect(() => {
    return () => {
      liveBakeryState.vacatedByPanicSeatIds.delete(seat.id);
      liveBakeryState.npcItemGrabbedSeatIds.delete(seat.id);
    };
  }, [seat.id]);

  useFrame((state, rawDelta) => {
    if (!cfg) return;
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const nowMs = performance.now();
    const sim = simRef.current;
    const rig = rigRefs.current;
    const root = rootRef.current;
    if (!root) return;

    const store = useGameStore.getState();
    const isTargeted =
      store.activeAngryNpcId === npcId || store.nearbyFightableNpcId === npcId;

    // 1. Check fight / chase-away strike from player ("Đánh đuổi khách chiếm bàn")
    if (
      !sim.panicked &&
      isTargeted &&
      liveCombatBus.attackSeq > sim.lastHitProcessed &&
      liveCombatBus.attackMove !== null
    ) {
      const elapsedAttack = nowMs - liveCombatBus.attackStartedAtMs;
      if (elapsedAttack >= 100 && elapsedAttack <= liveCombatBus.attackDurationMs) {
        sim.lastHitProcessed = liveCombatBus.attackSeq;
        sim.panicked = true;
        liveBakeryState.vacatedByPanicSeatIds.add(seat.id);
        liveBakeryState.npcItemGrabbedSeatIds.add(seat.id);
        liveBakeryState.version += 1;
        setPoseMode('standing');
        setHoldingGrabbedItem(true);
        onItemGrabbed(seat.id);
        soundManager.playPunchHit();
        soundManager.playCrowdPanicScream(cfg.gender === 'male', cfg.seed % 3);

        store.exitCombatMode();
        if (store.nearbyFightableNpcId === npcId) {
          store.setNearbyFightableNpcId(null);
        }
        store.setToast('Khách chiếm bàn đã bỏ chạy! Bạn có thể ngồi xuống thưởng thức ngay.');

        // Jump smoothly into open aisle and sprint south out of Shop Kem & Bánh mỳ
        sim.worldX = seat.exitWorldX;
        sim.worldZ = seat.exitWorldZ;
        const fleeAngle = cfg.seed % 2 === 0 ? 0.22 : -0.28;
        sim.vx = Math.sin(fleeAngle) * 3.2;
        sim.vz = Math.cos(fleeAngle) * 3.2;
        sim.fleeUntil = t + 4.8;
      }
    }

    if (sim.panicked) {
      const stillRunning = t < sim.fleeUntil;
      if (stillRunning) {
        sim.worldX = THREE.MathUtils.clamp(sim.worldX + sim.vx * dt, -27.2, -13.6);
        sim.worldZ = THREE.MathUtils.clamp(sim.worldZ + sim.vz * dt, -16.5, -8.5);
        sim.runCycle += dt * 13.8;
        const targetYaw = Math.atan2(sim.vx, sim.vz);
        let diff = targetYaw - sim.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        sim.rotY += diff * Math.min(1, dt * 10);
      }

      root.position.set(
        sim.worldX,
        stillRunning ? Math.abs(Math.sin(sim.runCycle)) * 0.045 : 0,
        sim.worldZ
      );
      root.rotation.set(0, sim.rotY, 0);

      if (rig.faceMat && sim.appliedExpr !== 'surprised') {
        sim.appliedExpr = 'surprised';
        rig.faceMat.map = exprTextures.surprised;
        rig.faceMat.needsUpdate = true;
      }

      if (rig.torso && rig.head) {
        if (stillRunning) {
          const swing = Math.sin(sim.runCycle);
          rig.torso.rotation.set(0.22, 0, swing * 0.07);
          rig.head.rotation.set(-0.06, Math.sin(t * 7 + cfg.seed) * 0.24, 0);
          if (rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
            rig.leftLeg.rotation.set(swing * 0.72, 0, 0);
            rig.rightLeg.rotation.set(-swing * 0.72, 0, 0);
            rig.leftCalf.rotation.set(Math.max(0, -swing) * 0.9 + 0.12, 0, 0);
            rig.rightCalf.rotation.set(Math.max(0, swing) * 0.9 + 0.12, 0, 0);
          }
          if (rig.leftArm && rig.rightArm && rig.leftForearm && rig.rightForearm) {
            rig.leftArm.rotation.set(-2.1 + swing * 0.28, 0, -0.4);
            rig.leftForearm.rotation.set(-0.5, 0, 0);
            rig.rightArm.rotation.set(-0.48, 0.15, 0.14);
            rig.rightForearm.rotation.set(-1.05, 0, 0);
          }
        } else {
          rig.torso.rotation.set(0.05, 0, 0);
          rig.head.rotation.set(0, Math.sin(t * 2.0 + cfg.seed) * 0.26, 0);
          if (rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
            rig.leftLeg.rotation.set(0, 0, 0);
            rig.rightLeg.rotation.set(0, 0, 0);
            rig.leftCalf.rotation.set(0, 0, 0);
            rig.rightCalf.rotation.set(0, 0, 0);
          }
          if (rig.leftArm && rig.rightArm && rig.leftForearm && rig.rightForearm) {
            rig.leftArm.rotation.set(-0.2, 0, -0.14);
            rig.leftForearm.rotation.set(-0.45, 0, 0);
            rig.rightArm.rotation.set(-0.42, 0.12, 0.12);
            rig.rightForearm.rotation.set(-0.98, 0, 0);
          }
        }
      }
      return;
    }

    // Calm seated posture enjoying gelato/pastry — hands drift gently & slowly strictly ABOVE the y=0.75 bistro tabletop!
    root.position.set(seat.worldX, 0, seat.worldZ);
    root.rotation.set(0, seat.facingYaw, 0);
    if (!rig.torso || !rig.head) return;
    const ct = t + (cfg.seed % 13) * 1.33;
    const driftL = Math.sin(ct * 0.42 + 1.1) * 0.048 + Math.sin(ct * 0.25 + 2.3) * 0.032;
    const driftR = Math.sin(ct * 0.37 + 2.8) * 0.048 + Math.cos(ct * 0.23 + 0.9) * 0.032;
    rig.torso.rotation.x = -0.02 + Math.sin(ct * 0.95) * 0.014;
    rig.head.rotation.y = Math.sin(ct * 0.64) * 0.16;
    rig.head.rotation.x = 0.04 + Math.sin(ct * 0.88) * 0.022;
    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.set(-0.96 + driftL, 0.14 + driftR * 0.4, 0.16);
      rig.leftForearm.rotation.set(-1.08 + driftR * 0.5, 0, 0);
    }
    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.set(-0.96 + driftR, -0.14 - driftL * 0.4, -0.16);
      rig.rightForearm.rotation.set(-1.08 + driftL * 0.5, 0, 0);
    }
  });

  if (!cfg) return null;

  return (
    <group ref={rootRef} position={[seat.worldX, 0, seat.worldZ]} rotation={[0, seat.facingYaw, 0]}>
      <ChibiAvatar
        palette={palette}
        pose={poseMode}
        seatHeight={seat.seatHeight}
        seatedAtTable
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />
      {holdingGrabbedItem && (
        <BakeryOrderMesh3D
          category={cfg.orderKind}
          primaryColor={cfg.primaryColor}
          secondaryColor={cfg.secondaryColor}
          accentColor={cfg.accentColor}
          isDrink={cfg.isDrink}
          position={[-0.21, 0.88, 0.24]}
          scale={0.96}
        />
      )}
    </group>
  );
}

/**
 * Interactive La. italiö Blush-Pink Bistro Table with twin chairs, seated NPC items,
 * and dynamic player-placed gelato/bread/cake/drink on the Carrara marble surface!
 */
function BakeryBistroTableMesh({
  table,
  grabbedSeats
}: {
  table: BakeryTableSpec;
  grabbedSeats: Set<string>;
}) {
  const placedOrder = useGameStore((s) =>
    s.tablePlacedBakeryOrder && s.tablePlacedBakeryOrder.tableId === table.id
      ? s.tablePlacedBakeryOrder
      : null
  );
  const seatedBakerySeatId = useGameStore((s) => s.seatedBakerySeatId);
  const bakeryEatAnimUntil = useGameStore((s) => s.bakeryEatAnimUntil);
  const [isEatingPlacedItem, setIsEatingPlacedItem] = useState(false);

  useEffect(() => {
    if (!placedOrder || placedOrder.seatId !== seatedBakerySeatId) {
      setIsEatingPlacedItem(false);
      return;
    }
    const rem = bakeryEatAnimUntil - performance.now();
    if (rem <= 0) {
      setIsEatingPlacedItem(false);
      return;
    }
    setIsEatingPlacedItem(true);
    const timer = window.setTimeout(() => setIsEatingPlacedItem(false), Math.max(80, rem));
    return () => window.clearTimeout(timer);
  }, [bakeryEatAnimUntil, placedOrder, seatedBakerySeatId]);

  const placedSeat = placedOrder ? getBakerySeatById(placedOrder.seatId) : null;
  const orderDx = placedSeat ? placedSeat.tablePlaceWorldX - table.worldX : 0;
  const orderDz = placedSeat ? placedSeat.tablePlaceWorldZ - table.worldZ : 0;

  const npcSeats = useMemo(
    () => BAKERY_SEATS.filter((s) => s.tableId === table.id && s.initiallyOccupiedByNpc && s.npcConfig),
    [table.id]
  );

  return (
    <group position={[table.worldX, 0, table.worldZ]}>
      {/* Brushed brass pedestal + Carrara marble tabletop (top surface = 0.765m) */}
      <mesh position={[0, 0.025, 0]}>
        <cylinderGeometry args={[0.28, 0.32, 0.05, 20]} />
        <meshStandardMaterial color="#d4af68" metalness={0.82} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.38, 0]}>
        <cylinderGeometry args={[0.042, 0.048, 0.72, 14]} />
        <meshStandardMaterial color="#d4af68" metalness={0.82} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.742, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.46, 0.46, 0.045, 28]} />
        <meshStandardMaterial color="#fffdf9" roughness={0.2} />
      </mesh>

      {/* Seated NPC customer's gelato/pastry on the table (disappears when chased away!) */}
      {npcSeats.map((s) => {
        if (!s.npcConfig || grabbedSeats.has(s.id)) return null;
        return (
          <BakeryOrderMesh3D
            key={s.id}
            category={s.npcConfig.orderKind}
            primaryColor={s.npcConfig.primaryColor}
            secondaryColor={s.npcConfig.secondaryColor}
            accentColor={s.npcConfig.accentColor}
            isDrink={s.npcConfig.isDrink}
            position={[s.tablePlaceWorldX - table.worldX, table.tabletopY, s.tablePlaceWorldZ - table.worldZ]}
            scale={1.08}
          />
        );
      })}

      {/* Player-placed gelato / bread / cake / drink (hidden briefly while lifted to mouth!) */}
      {placedOrder && !isEatingPlacedItem && (
        <BakeryOrderMesh3D
          category={placedOrder.category}
          primaryColor={placedOrder.primaryColor}
          secondaryColor={placedOrder.secondaryColor}
          accentColor={placedOrder.accentColor}
          isDrink={placedOrder.isDrink}
          position={[orderDx, table.tabletopY, orderDz]}
          scale={1.14}
        />
      )}

      {/* Twin signature La. italiö Blush-Pink Wireframe Chairs with White Cushions */}
      <PinkWireframeChair position={[-BAKERY_CHAIR_OFFSET, 0, 0]} rotationY={Math.PI / 2} />
      <PinkWireframeChair position={[BAKERY_CHAIR_OFFSET, 0, 0]} rotationY={-Math.PI / 2} />
    </group>
  );
}

/**
 * Smoked glass globe pendant lamp hanging on a slim black ceiling rod.
 */
function SmokedGlobePendant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.65, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 1.3, 8]} />
        <meshStandardMaterial color="#1f2937" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.07, 0]}>
        <cylinderGeometry args={[0.038, 0.045, 0.09, 12]} />
        <meshStandardMaterial color="#27272a" metalness={0.72} roughness={0.28} />
      </mesh>
      <mesh position={[0, -0.08, 0]}>
        <sphereGeometry args={[0.145, 18, 16]} />
        <meshPhysicalMaterial
          color="#f3e9dc"
          transparent
          opacity={0.55}
          roughness={0.12}
          metalness={0.15}
        />
      </mesh>
      <mesh position={[0, -0.07, 0]}>
        <sphereGeometry args={[0.055, 12, 12]} />
        <meshStandardMaterial color="#fff8db" emissive="#fde68a" emissiveIntensity={3.2} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * Lush potted parlor palm in a crisp white ceramic cylinder planter.
 */
function PottedParlorPalm({ position }: { position: [number, number, number] }) {
  const planterTex = useMemo(() => getSubtlePlanterPatternTexture(2, 1), []);
  return (
    <group position={position}>
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.19, 0.48, 20]} />
        <meshStandardMaterial map={planterTex} color="#f8fafc" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.468, 0]}>
        <cylinderGeometry args={[0.222, 0.215, 0.04, 18]} />
        <meshStandardMaterial color="#17110c" roughness={0.96} />
      </mesh>
      <mesh position={[0, 0.486, 0]}>
        <cylinderGeometry args={[0.065, 0.125, 0.022, 12]} />
        <meshStandardMaterial color="#110c08" roughness={0.98} />
      </mesh>
      {[0, 0.72, 1.45, 2.18, 2.9, 3.65, 4.4, 5.15, 5.8].map((ang, i) => {
        const tilt = 0.25 + (i % 3) * 0.18;
        const h = 0.85 + (i % 3) * 0.24;
        return (
          <group key={i} position={[0, 0.48, 0]} rotation={[0, ang, tilt]}>
            <mesh position={[0, h * 0.45, 0]}>
              <cylinderGeometry args={[0.012, 0.018, h, 6]} />
              <meshStandardMaterial color="#1f5e36" roughness={0.7} />
            </mesh>
            <mesh position={[0.08, h * 0.78, 0]} rotation={[0.1, 0, -0.42]} scale={[1.2, 0.35, 0.55]}>
              <sphereGeometry args={[0.18, 10, 8]} />
              <meshStandardMaterial color={i % 2 === 0 ? '#166534' : '#15803d'} roughness={0.62} />
            </mesh>
            <mesh position={[0.16, h * 0.94, 0.04]} rotation={[-0.1, 0.2, -0.58]} scale={[1.1, 0.28, 0.48]}>
              <sphereGeometry args={[0.16, 10, 8]} />
              <meshStandardMaterial color="#228b45" roughness={0.6} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Animated Bakery & Gelato staff + browsing customers inside Ô 4.
 */
function BakeryStaffAndShoppers() {
  const staffGelatoRef = useRef<THREE.Group>(null);
  const staffBreadRef = useRef<THREE.Group>(null);
  const shopper1Ref = useRef<THREE.Group>(null);
  const shopper2Ref = useRef<THREE.Group>(null);

  const makeEmptyRig = (): ChibiRigRefs => ({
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
  const staffGelatoRig = useRef<ChibiRigRefs>(makeEmptyRig());
  const staffBreadRig = useRef<ChibiRigRefs>(makeEmptyRig());
  const shopper1Rig = useRef<ChibiRigRefs>(makeEmptyRig());
  const shopper2Rig = useRef<ChibiRigRefs>(makeEmptyRig());

  const staffGelatoPalette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 4411,
        role: 'staff',
        gender: 'female',
        hairStyle: 'ponytail_neat',
        outfitKindOverride: 'barista_apron',
        topColorOverride: '#ffffff',
        bottomColorOverride: '#0f766e',
        ribbonColorOverride: '#f472b6'
      }),
    []
  );
  const staffBreadPalette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 4422,
        role: 'staff',
        gender: 'female',
        hairStyle: 'low_bun',
        outfitKindOverride: 'barista_apron',
        topColorOverride: '#fff7ed',
        bottomColorOverride: '#7c2d12',
        ribbonColorOverride: '#f97316'
      }),
    []
  );
  const shopper1Palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 4433,
        role: 'customer',
        gender: 'female',
        hairStyle: 'side_lob',
        outfitKindOverride: 'wrap_dress',
        topColorOverride: '#fbcfe8',
        bottomColorOverride: '#475569',
        ribbonColorOverride: '#ec4899'
      }),
    []
  );
  const shopper2Palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 4444,
        role: 'customer',
        gender: 'male',
        hairStyle: 'short_male',
        outfitKindOverride: 'male_casual_shirt',
        topColorOverride: '#bae6fd',
        bottomColorOverride: '#1e293b',
        ribbonColorOverride: '#0284c7'
      }),
    []
  );

  const exprGelato = useChibiExpressionTextures(staffGelatoPalette);
  const exprBread = useChibiExpressionTextures(staffBreadPalette);
  const exprShopper1 = useChibiExpressionTextures(shopper1Palette);
  const exprShopper2 = useChibiExpressionTextures(shopper2Palette);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (staffGelatoRef.current) {
      const gx = -20.5 + Math.sin(t * 0.48) * 1.6;
      staffGelatoRef.current.position.set(gx, 0, -26.38);
      staffGelatoRef.current.rotation.set(0, Math.sin(t * 0.45) * 0.16, 0);
      LIVE_NPC_COLLIDERS.set('bakery_staff_gelato', { x: gx, z: -26.38, radius: 0.36, isStaff: true });
      const r = staffGelatoRig.current;
      if (r.rightArm && r.leftArm && r.head) {
        r.head.rotation.y = Math.sin(t * 0.85) * 0.18;
        r.rightArm.rotation.set(-0.62 + Math.sin(t * 2.2) * 0.14, 0, 0.1);
        r.leftArm.rotation.set(-0.46, 0, -0.08);
      }
    }
    if (staffBreadRef.current) {
      const bz = -19.6 + Math.sin(t * 0.42 + 1.1) * 1.3;
      staffBreadRef.current.position.set(-25.45, 0, bz);
      staffBreadRef.current.rotation.set(0, Math.PI / 2 + Math.sin(t * 0.5) * 0.14, 0);
      LIVE_NPC_COLLIDERS.set('bakery_staff_bread', { x: -25.45, z: bz, radius: 0.36, isStaff: true });
      const r = staffBreadRig.current;
      if (r.rightArm && r.head) {
        r.head.rotation.y = Math.sin(t * 0.7) * 0.2;
        r.rightArm.rotation.set(-0.52 + Math.sin(t * 1.9) * 0.12, 0, 0.08);
      }
    }
    if (shopper1Ref.current) {
      const sx = -21.2 + Math.sin(t * 0.34) * 0.85;
      shopper1Ref.current.position.set(sx, 0, -23.62);
      shopper1Ref.current.rotation.set(0, Math.PI + Math.sin(t * 0.4) * 0.18, 0);
      LIVE_NPC_COLLIDERS.set('bakery_shopper_1', { x: sx, z: -23.62, radius: 0.36, isStaff: false });
      const r = shopper1Rig.current;
      if (r.head && r.rightArm) {
        r.head.rotation.x = 0.16 + Math.sin(t * 1.1) * 0.05;
        r.rightArm.rotation.set(-0.42 + Math.sin(t * 1.4) * 0.08, 0, 0.08);
      }
    }
    if (shopper2Ref.current) {
      const cz = -19.8 + Math.sin(t * 0.3 + 2.0) * 0.9;
      shopper2Ref.current.position.set(-24.45, 0, cz);
      shopper2Ref.current.rotation.set(0, -Math.PI / 2 + Math.sin(t * 0.45) * 0.18, 0);
      LIVE_NPC_COLLIDERS.set('bakery_shopper_2', { x: -24.45, z: cz, radius: 0.36, isStaff: false });
      const r = shopper2Rig.current;
      if (r.head && r.leftArm) {
        r.head.rotation.y = Math.sin(t * 0.9) * 0.18;
        r.leftArm.rotation.set(-0.48 + Math.sin(t * 1.6) * 0.1, 0, -0.08);
      }
    }
  });

  return (
    <group name="bakery-gelato-npcs">
      <group ref={staffGelatoRef} position={[-20.5, 0, -26.38]}>
        <ChibiAvatar palette={staffGelatoPalette} initialTexture={exprGelato.smile} rigRefs={staffGelatoRig} isStaff />
      </group>
      <group ref={staffBreadRef} position={[-25.45, 0, -19.6]} rotation={[0, Math.PI / 2, 0]}>
        <ChibiAvatar palette={staffBreadPalette} initialTexture={exprBread.smile} rigRefs={staffBreadRig} isStaff />
      </group>
      <group ref={shopper1Ref} position={[-21.2, 0, -23.62]} rotation={[0, Math.PI, 0]}>
        <ChibiAvatar palette={shopper1Palette} initialTexture={exprShopper1.smile} rigRefs={shopper1Rig} />
      </group>
      <group ref={shopper2Ref} position={[-24.45, 0, -19.8]} rotation={[0, -Math.PI / 2, 0]}>
        <ChibiAvatar palette={shopper2Palette} initialTexture={exprShopper2.smile} rigRefs={shopper2Rig} />
      </group>
    </group>
  );
}

/**
 * Ô 4 — BÁNH MỲ & KEM TƯƠI (La. italiö Gelato Artigianale + BreadTalk Artisan Bakery)
 * World bounds: X ∈ [-28.0, -13.0], Z ∈ [-28.0, -13.0]
 * Faithfully reconstructed from the uploaded La. italiö & BreadTalk reference photos!
 */
export function BakeryGelatoShopInterior() {
  const openBakeryMenu = useGameStore((s) => s.openBakeryMenu);

  // High-resolution photographic textures generated from uploaded references
  const muralTex = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.bakeryLaItalioMural), []);
  const gelatoGridTex = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.bakeryGelatoProductsGrid), []);
  const breadGridTex = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.bakeryBreadCakeGrid), []);

  // Crisp glossy blush-terrazzo + warm honey-travertine floor texture
  const floorTex = useMemo(
    () =>
      makeCanvasTex(1024, 1024, (ctx, w, h) => {
        ctx.fillStyle = '#f8f2ec';
        ctx.fillRect(0, 0, w, h);

        // Soft dusty-rose reflective ceramic tile zone on the North/East Gelato terrace
        const roseGrad = ctx.createLinearGradient(w * 0.25, 0, w, h * 0.72);
        roseGrad.addColorStop(0, '#f4e4e7');
        roseGrad.addColorStop(0.55, '#eccfd6');
        roseGrad.addColorStop(1, '#f5e7ea');
        ctx.fillStyle = roseGrad;
        ctx.fillRect(w * 0.22, 0, w * 0.78, h * 0.62);

        // Warm honey-oak terrazzo strip under the West BreadTalk promenade
        ctx.fillStyle = '#f5ebe0';
        ctx.fillRect(0, 0, w * 0.25, h);

        // Crisp architectural tile grid
        ctx.strokeStyle = 'rgba(180, 148, 142, 0.22)';
        ctx.lineWidth = 2;
        for (let g = 128; g < w; g += 128) {
          ctx.beginPath();
          ctx.moveTo(g, 0);
          ctx.lineTo(g, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, g);
          ctx.lineTo(w, g);
          ctx.stroke();
        }

        // Brass inlay borders dividing Gelato & Bakery zones
        ctx.strokeStyle = '#d4af68';
        ctx.lineWidth = 6;
        ctx.strokeRect(18, 18, w - 36, h - 36);
        ctx.beginPath();
        ctx.moveTo(w * 0.24, 18);
        ctx.lineTo(w * 0.24, h - 18);
        ctx.stroke();
      }),
    []
  );

  // Tropical Monstera leaf feature wallpaper for NW corner
  const monsteraTex = useMemo(
    () =>
      makeCanvasTex(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#f6eff1';
        ctx.fillRect(0, 0, w, h);
        const leaves = [
          [90, 130, 110, '#1e5638', -0.4],
          [260, 95, 95, '#2b7a4b', 0.3],
          [420, 175, 115, '#194a31', -0.25],
          [150, 320, 120, '#256c44', 0.45],
          [350, 360, 125, '#1a4c32', -0.5],
          [95, 455, 90, '#2f8552', 0.2]
        ] as [number, number, number, string, number][];
        for (const [cx, cy, r, col, rot] of leaves) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rot);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.65, r, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#f6eff1';
          ctx.lineWidth = 7;
          for (let k = -2; k <= 2; k++) {
            ctx.beginPath();
            ctx.moveTo(-r * 0.7, k * 24);
            ctx.lineTo(-r * 0.12, k * 14);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(r * 0.7, k * 24);
            ctx.lineTo(r * 0.12, k * 14);
            ctx.stroke();
          }
          ctx.restore();
        }
      }),
    []
  );

  // Crisp "La. italiö" kiosk counter logo decal (white background + teal/navy bold lettering)
  const laItalioFrontLogoTex = useMemo(
    () =>
      makeCanvasTex(1024, 320, (ctx, w, h) => {
        ctx.fillStyle = '#fbfbfc';
        ctx.fillRect(0, 0, w, h);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#1b8a82';
        ctx.font = 'italic 800 54px Georgia, serif';
        ctx.fillText('. La .', w / 2, 82);
        // Split teal "ital" + deep navy "iö" matching the reference kiosk photo
        ctx.font = '900 148px "Arial Rounded MT Bold", Arial, sans-serif';
        const leftText = 'ital';
        const rightText = 'iö';
        ctx.fillStyle = '#148f87';
        ctx.textAlign = 'right';
        ctx.fillText(leftText, w / 2 + 54, 232);
        ctx.fillStyle = '#153462';
        ctx.textAlign = 'left';
        ctx.fillText(rightText, w / 2 + 58, 232);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#64748b';
        ctx.font = '700 22px Arial, sans-serif';
        ctx.fillText('KEM Ý THỦ CÔNG · GELATO ARTIGIANALE', w / 2, 286);
      }),
    []
  );

  // Promotional topper card for BreadTalk ("KHAO MẺ BÁNH NGON CHỈ TỪ 25K")
  const breadPromoTex = useMemo(
    () =>
      makeCanvasTex(512, 320, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#facc15');
        g.addColorStop(1, '#f97316');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#7c2d12';
        ctx.textAlign = 'center';
        ctx.font = '900 38px Arial, sans-serif';
        ctx.fillText('KHAO MẺ BÁNH NGON', w / 2, 66);
        ctx.fillStyle = '#fffbeb';
        ctx.font = '900 112px Arial, sans-serif';
        ctx.fillText('25K', w / 2, 188);
        ctx.fillStyle = '#7c2d12';
        ctx.font = '800 26px Arial, sans-serif';
        ctx.fillText('CHỈ TỪ 25.000₫ · NƯỚNG NÓNG MỖI GIỜ', w / 2, 248);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 22px Arial, sans-serif';
        ctx.fillText('BÁNH MÌ CHÀ BÔNG · BƠ TỎI · TART TRỨNG', w / 2, 290);
      }),
    []
  );

  // Dual-sided ceiling fascia signboard texture (rich illustrated banner + bold shop name)
  const ceilingFasciaTex = useMemo(
    () =>
      makeCanvasTex(1024, 256, (ctx, w, h) => {
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, '#5a1e2e');
        bg.addColorStop(0.45, '#9d435a');
        bg.addColorStop(1, '#7c3214');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        // Subtle decorative arch bands & soft warm spotlights
        ctx.fillStyle = 'rgba(255, 243, 214, 0.14)';
        ctx.beginPath();
        ctx.arc(170, h * 0.52, 110, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(w - 170, h * 0.52, 110, 0, Math.PI * 2);
        ctx.fill();
        // Illustrated gelato cone icon left
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(145, 130);
        ctx.lineTo(195, 130);
        ctx.lineTo(170, 212);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(158, 112, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6ee7b7';
        ctx.beginPath();
        ctx.arc(182, 112, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(170, 86, 23, 0, Math.PI * 2);
        ctx.fill();
        // Illustrated golden croissant / loaf icon right
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.ellipse(w - 170, 145, 58, 32, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(w - 195, 128);
        ctx.lineTo(w - 178, 158);
        ctx.moveTo(w - 170, 124);
        ctx.lineTo(w - 155, 158);
        ctx.moveTo(w - 145, 128);
        ctx.lineTo(w - 134, 156);
        ctx.stroke();
        // Crisp gold border + Shop name
        ctx.strokeStyle = '#f6d38b';
        ctx.lineWidth = 6;
        ctx.strokeRect(10, 10, w - 20, h - 20);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 58px Arial, sans-serif';
        ctx.fillText('LA. ITALIÖ  ·  BREADTALK', w / 2, 122);
        ctx.fillStyle = '#fde68a';
        ctx.font = '800 30px Arial, sans-serif';
        ctx.fillText('BÁNH MỲ NƯỚNG LÒ  &  KEM TƯƠI Ý GELATO', w / 2, 186);
      }),
    []
  );

  useEffect(() => {
    return () => {
      floorTex.dispose();
      monsteraTex.dispose();
      laItalioFrontLogoTex.dispose();
      breadPromoTex.dispose();
      ceilingFasciaTex.dispose();
    };
  }, [floorTex, monsteraTex, laItalioFrontLogoTex, breadPromoTex, ceilingFasciaTex]);

  // Track seated NPC customers whose gelato/pastry has been grabbed when chased away
  const [grabbedNpcSeats, setGrabbedNpcSeats] = useState<Set<string>>(() => new Set());
  const handleNpcItemGrabbed = useCallback((seatId: string) => {
    setGrabbedNpcSeats((prev) => {
      if (prev.has(seatId)) return prev;
      const next = new Set(prev);
      next.add(seatId);
      return next;
    });
  }, []);

  // 18 gelato tub colors (6 columns x 3 rows) matching vibrant Italian gelato case
  const gelatoTubColors = [
    '#f472b6', '#fde047', '#6ee7b7', '#c084fc', '#fb923c', '#38bdf8',
    '#f9a8d4', '#fef08a', '#34d399', '#a78bfa', '#f59e0b', '#93c5fd',
    '#7c2d12', '#f8fafc', '#fb7185', '#a3e635', '#d97706', '#f43f5e'
  ];

  return (
    <group name="bakery-gelato-shop-interior">
      {/* Consolidated warm luminous shop lighting */}
      <pointLight position={[-20.5, 3.85, -21.5]} color="#fff5eb" intensity={3.6} distance={18} decay={2} />

      {/* 1. Glossy Blush-Terrazzo & Honey-Travertine Boutique Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-20.5, 0.01, -20.5]} receiveShadow>
        <planeGeometry args={[15.0, 15.0]} />
        <meshStandardMaterial map={floorTex} roughness={0.22} metalness={0.06} />
      </mesh>

      {/* Ceiling bright soffit + warm recessed downlight halo */}
      <mesh position={[-20.5, 4.62, -20.5]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[15.0, 15.0]} />
        <meshStandardMaterial color="#fbf7f4" emissive="#f8efe9" emissiveIntensity={0.25} roughness={0.55} />
      </mesh>
      {([-25.5, -20.5, -15.5] as number[]).map((lx) =>
        ([-25.2, -20.5, -15.8] as number[]).map((lz) => (
          <mesh key={`${lx}_${lz}`} position={[lx, 4.58, lz]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.22, 18]} />
            <meshStandardMaterial color="#fff9eb" emissive="#ffedc4" emissiveIntensity={2.4} toneMapped={false} />
          </mesh>
        ))
      )}

      {/* 2. OVERHEAD CEILING SIGNBOARD — BLENDED ILLUSTRATION + SHOP NAME ON BOTH FRONT AND BACK */}
      <group
        position={[-20.5, 4.18, -13.28]}
        onClick={(e) => {
          e.stopPropagation();
          openBakeryMenu('all');
        }}
      >
        <mesh castShadow>
          <boxGeometry args={[11.6, 0.78, 0.22]} />
          <meshStandardMaterial color="#4a1d2b" roughness={0.35} metalness={0.25} />
        </mesh>
        {/* Front exterior face (+Z) */}
        <mesh position={[0, 0, 0.114]}>
          <planeGeometry args={[11.4, 0.70]} />
          <meshStandardMaterial map={ceilingFasciaTex} emissive="#ffffff" emissiveMap={ceilingFasciaTex} emissiveIntensity={0.42} roughness={0.3} />
        </mesh>
        {/* Back interior face (-Z) — blended illustration + shop name */}
        <mesh position={[0, 0, -0.114]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[11.4, 0.70]} />
          <meshStandardMaterial map={ceilingFasciaTex} emissive="#ffffff" emissiveMap={ceilingFasciaTex} emissiveIntensity={0.42} roughness={0.3} />
        </mesh>
      </group>

      {/* 3. NORTH FEATURE WALL — LA. ITALIÖ BLUSH-PINK PLASTER ARCH + RETRO ICE CREAM VAN MURAL + GLOBE PENDANTS + NEON CONE */}
      <group name="bakery-la-italio-feature-wall" position={[-20.3, 0, -27.76]}>
        {/* Main dusty-pink plaster architectural backdrop */}
        <mesh position={[0, 2.25, 0]} receiveShadow>
          <boxGeometry args={[9.4, 4.5, 0.18]} />
          <meshStandardMaterial color="#d8a5ae" roughness={0.62} />
        </mesh>
        {/* High-res photographic La italiö mural with glowing arch & coral-red retro Ice Cream Van */}
        <mesh
          position={[0.15, 2.18, 0.10]}
          onClick={(e) => {
            e.stopPropagation();
            openBakeryMenu('gelato');
          }}
        >
          <planeGeometry args={[8.5, 4.05]} />
          <meshStandardMaterial
            map={muralTex}
            emissive="#ffffff"
            emissiveMap={muralTex}
            emissiveIntensity={0.24}
            roughness={0.42}
          />
        </mesh>
        {/* Exterior North back-wall full-bleed photographic poster facing North concourse */}
        <mesh
          position={[0, 2.22, -0.098]}
          rotation={[0, Math.PI, 0]}
          onClick={(e) => {
            e.stopPropagation();
            openBakeryMenu('gelato');
          }}
        >
          <planeGeometry args={[9.05, 4.18]} />
          <meshStandardMaterial map={gelatoGridTex} roughness={0.34} />
        </mesh>
        {/* Sculptural glowing warm-white half-arch halo framing the Ice Cream Van mural */}
        <mesh position={[0.1, 1.55, 0.13]}>
          <torusGeometry args={[2.52, 0.045, 12, 48, Math.PI]} />
          <meshStandardMaterial color="#fffbeb" emissive="#ffeec7" emissiveIntensity={2.1} toneMapped={false} />
        </mesh>
        {/* 3D Glowing Pink Neon Soft-Serve Ice Cream Cone on the right blush wall */}
        <group position={[4.12, 2.38, 0.14]}>
          <mesh position={[0, -0.34, 0]}>
            <cylinderGeometry args={[0.25, 0.17, 0.44, 16]} />
            <meshStandardMaterial color="#f9a8d4" emissive="#f472b6" emissiveIntensity={1.6} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <sphereGeometry args={[0.28, 16, 14]} />
            <meshStandardMaterial color="#fff1f2" emissive="#fbcfe8" emissiveIntensity={1.9} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <sphereGeometry args={[0.20, 14, 12]} />
            <meshStandardMaterial color="#ffffff" emissive="#fce7f3" emissiveIntensity={2.1} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.48, 0]}>
            <coneGeometry args={[0.12, 0.24, 12]} />
            <meshStandardMaterial color="#ffffff" emissive="#fbcfe8" emissiveIntensity={2.2} toneMapped={false} />
          </mesh>
        </group>
      </group>

      {/* 3 Smoked Glass Globe Pendant Lamps hanging above the Gelato Counter */}
      <SmokedGlobePendant position={[-21.9, 3.32, -25.1]} />
      <SmokedGlobePendant position={[-20.5, 3.32, -25.1]} />
      <SmokedGlobePendant position={[-19.1, 3.32, -25.1]} />

      {/* NW Tropical Monstera Corner Alcove + Parlor Palm + Back Prep Shelving */}
      <group name="bakery-nw-tropical-prep" position={[-26.4, 0, -27.72]}>
        <mesh position={[0, 2.25, 0]}>
          <boxGeometry args={[2.75, 4.5, 0.16]} />
          <meshStandardMaterial map={monsteraTex} roughness={0.68} />
        </mesh>
        {/* Exterior NW wall photographic poster facing North walkway */}
        <mesh
          position={[0, 2.22, -0.088]}
          rotation={[0, Math.PI, 0]}
          onClick={(e) => {
            e.stopPropagation();
            openBakeryMenu('gelato');
          }}
        >
          <planeGeometry args={[2.55, 4.15]} />
          <meshStandardMaterial map={muralTex} roughness={0.36} />
        </mesh>
        {/* Warm oak fluted wall shelves for pastel gelato cups & jars */}
        {[1.65, 2.15, 2.65].map((sy, idx) => (
          <group key={idx} position={[0.1, sy, 0.26]}>
            <mesh castShadow>
              <boxGeometry args={[2.1, 0.045, 0.34]} />
              <meshStandardMaterial color="#f5e6d3" roughness={0.45} />
            </mesh>
            {([-0.75, -0.35, 0.05, 0.45, 0.8] as number[]).map((cx, ci) => (
              <mesh key={ci} position={[cx, 0.11, 0]}>
                <cylinderGeometry args={[0.075, 0.06, 0.18, 12]} />
                <meshStandardMaterial
                  color={['#fbcfe8', '#bae6fd', '#fde68a', '#bbf7d0', '#e9d5ff'][(ci + idx) % 5]}
                  roughness={0.35}
                />
              </mesh>
            ))}
          </group>
        ))}
        <PottedParlorPalm position={[-0.92, 0, 0.72]} />
      </group>

      {/* 4. OVERHEAD SUSPENDED 4-PANEL ILLUMINATED GELATO PHOTO MENU LIGHTBOXES */}
      <group
        name="bakery-overhead-menu-lightboxes"
        position={[-20.5, 3.45, -24.42]}
        onClick={(e) => {
          e.stopPropagation();
          openBakeryMenu('gelato');
        }}
      >
        {/* Ceiling suspension rods */}
        {([-3.6, -1.2, 1.2, 3.6] as number[]).map((rx, idx) => (
          <mesh key={idx} position={[rx, 0.65, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 1.1, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.28} />
          </mesh>
        ))}
        {/* Sleek dark aluminum 4-panel frame */}
        <mesh castShadow>
          <boxGeometry args={[8.4, 1.05, 0.14]} />
          <meshStandardMaterial color="#18181b" metalness={0.62} roughness={0.32} />
        </mesh>
        {/* 4 glowing menu screens (2 Gelato + 2 Bakery & Cakes) on Front (+Z) & Back (-Z) */}
        {([-3.08, -1.03, 1.03, 3.08] as number[]).map((px, idx) => {
          const panelTex = idx < 2 ? gelatoGridTex : breadGridTex;
          return (
            <group key={idx} position={[px, 0, 0]}>
              <mesh position={[0, 0, 0.074]}>
                <planeGeometry args={[1.94, 0.92]} />
                <meshStandardMaterial
                  map={panelTex}
                  emissive="#ffffff"
                  emissiveMap={panelTex}
                  emissiveIntensity={0.48}
                  roughness={0.25}
                />
              </mesh>
              <mesh position={[0, 0, -0.074]} rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[1.94, 0.92]} />
                <meshStandardMaterial
                  map={panelTex}
                  emissive="#ffffff"
                  emissiveMap={panelTex}
                  emissiveIntensity={0.45}
                  roughness={0.25}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* 5. SCULPTED ROUNDED WHITE "LA. ITALIÖ" GELATO KIOSK COUNTER (exact collider X∈[-24.95,-16.05], Z∈[-25.84,-24.36]) */}
      <group
        name="bakery-la-italio-gelato-counter"
        position={[-20.5, 0, -25.10]}
        onClick={(e) => {
          e.stopPropagation();
          openBakeryMenu('gelato');
        }}
      >
        {/* Warm recessed LED toe-kick underglow */}
        <mesh position={[0, 0.045, 0]}>
          <boxGeometry args={[8.5, 0.09, 1.24]} />
          <meshStandardMaterial color="#fff7ed" emissive="#fbcfe8" emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
        {/* Rounded matte-white kiosk body + curved end drums */}
        <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
          <boxGeometry args={[8.1, 0.96, 1.42]} />
          <meshStandardMaterial color="#fbfbfc" roughness={0.24} metalness={0.04} />
        </mesh>
        <mesh position={[-4.05, 0.56, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.71, 0.71, 0.96, 28]} />
          <meshStandardMaterial color="#fbfbfc" roughness={0.24} metalness={0.04} />
        </mesh>
        <mesh position={[4.05, 0.56, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.71, 0.71, 0.96, 28]} />
          <meshStandardMaterial color="#fbfbfc" roughness={0.24} metalness={0.04} />
        </mesh>
        {/* Solid quartz countertop slab */}
        <mesh position={[0, 1.055, 0]} castShadow receiveShadow>
          <boxGeometry args={[8.2, 0.055, 1.48]} />
          <meshStandardMaterial color="#ffffff" roughness={0.18} metalness={0.05} />
        </mesh>
        {/* Crisp "La. italiö" front branding decal (left & right of center) */}
        <mesh position={[-2.05, 0.56, 0.718]}>
          <planeGeometry args={[2.55, 0.78]} />
          <meshStandardMaterial map={laItalioFrontLogoTex} roughness={0.26} />
        </mesh>
        <mesh position={[2.05, 0.56, 0.718]}>
          <planeGeometry args={[2.55, 0.78]} />
          <meshStandardMaterial map={laItalioFrontLogoTex} roughness={0.26} />
        </mesh>
        {/* Decorative vintage matte-black spoked kiosk wheels (from reference photo!) */}
        {([-3.35, 3.35] as number[]).map((wx, wi) => (
          <group key={wi} position={[wx, 0.16, 0.72]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.16, 0.028, 10, 24]} />
              <meshStandardMaterial color="#1f2937" metalness={0.65} roughness={0.32} />
            </mesh>
            {[0, Math.PI / 3, (2 * Math.PI) / 3].map((ang, si) => (
              <mesh key={si} rotation={[0, 0, ang]}>
                <boxGeometry args={[0.30, 0.02, 0.02]} />
                <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.35} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Recessed 18-Flavor Italian Gelato Tub Showcase + Frameless Crystal Sneeze-Guard Hood */}
        <group position={[-0.35, 1.09, 0.05]}>
          {/* Stainless freezer basin */}
          <mesh position={[0, -0.02, 0]}>
            <boxGeometry args={[3.95, 0.08, 1.04]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.78} roughness={0.22} />
          </mesh>
          {/* 18 sculpted gelato pans with swirling mounds & flavor markers */}
          {gelatoTubColors.map((col, idx) => {
            const colIdx = idx % 6;
            const rowIdx = Math.floor(idx / 6);
            const px = -1.55 + colIdx * 0.62;
            const pz = -0.30 + rowIdx * 0.30;
            return (
              <group key={idx} position={[px, 0.03, pz]}>
                <mesh>
                  <boxGeometry args={[0.54, 0.05, 0.25]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.2} />
                </mesh>
                <mesh position={[0, 0.045, 0]} scale={[1.35, 0.55, 0.85]}>
                  <sphereGeometry args={[0.14, 14, 12]} />
                  <meshStandardMaterial color={col} roughness={0.42} />
                </mesh>
                <mesh position={[0.12, 0.055, -0.02]} scale={[0.9, 0.52, 0.72]}>
                  <sphereGeometry args={[0.11, 10, 10]} />
                  <meshStandardMaterial color={col} roughness={0.38} />
                </mesh>
                {/* Tiny white flavor tag */}
                <mesh position={[0, 0.11, -0.08]} rotation={[-0.35, 0, 0]}>
                  <boxGeometry args={[0.12, 0.06, 0.008]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.35} />
                </mesh>
              </group>
            );
          })}
          {/* Frameless angled crystal sneeze-guard hood */}
          <mesh position={[0, 0.25, 0.50]} rotation={[-0.18, 0, 0]}>
            <boxGeometry args={[4.02, 0.44, 0.022]} />
            <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.34} roughness={0.08} metalness={0.1} />
          </mesh>
          <mesh position={[0, 0.45, 0.10]}>
            <boxGeometry args={[4.02, 0.022, 0.78]} />
            <meshPhysicalMaterial color="#f0f9ff" transparent opacity={0.32} roughness={0.08} metalness={0.1} />
          </mesh>
          {([-2.0, 2.0] as number[]).map((sx, si) => (
            <mesh key={si} position={[sx, 0.24, 0.12]}>
              <boxGeometry args={[0.022, 0.44, 0.88]} />
              <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.34} roughness={0.08} />
            </mesh>
          ))}
        </group>

        {/* White POS Touchscreen Cashier Terminal (right side) */}
        <group position={[2.65, 1.09, 0.05]}>
          <mesh position={[0, 0.08, 0]}>
            <boxGeometry args={[0.38, 0.16, 0.34]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.28, -0.02]} rotation={[-0.32, 0, 0]}>
            <boxGeometry args={[0.42, 0.28, 0.035]} />
            <meshStandardMaterial color="#0f172a" roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.28, 0.002]} rotation={[-0.32, 0, 0]}>
            <planeGeometry args={[0.37, 0.23]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.9} toneMapped={false} />
          </mesh>
        </group>

        {/* Acrylic 4-Cone Waffle Display Stand + Pastel Gelato Cup Stacks */}
        <group position={[-3.05, 1.09, 0.18]}>
          <mesh position={[0, 0.08, 0]}>
            <boxGeometry args={[0.68, 0.14, 0.24]} />
            <meshPhysicalMaterial color="#ffffff" transparent opacity={0.48} roughness={0.1} />
          </mesh>
          {([-0.22, -0.07, 0.08, 0.23] as number[]).map((cx, ci) => (
            <group key={ci} position={[cx, 0.14, 0]}>
              <mesh position={[0, 0.03, 0]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.055, 0.18, 12]} />
                <meshStandardMaterial color="#d99a4e" roughness={0.72} />
              </mesh>
              <mesh position={[0, 0.15, 0]}>
                <sphereGeometry args={[0.062, 12, 12]} />
                <meshStandardMaterial color={['#f472b6', '#fde047', '#6ee7b7', '#c084fc'][ci]} roughness={0.4} />
              </mesh>
            </group>
          ))}
        </group>
        {/* Pastel cup stacks on East counter end */}
        {([3.35, 3.65, 3.92] as number[]).map((cx, ci) => (
          <mesh key={ci} position={[cx, 1.24, 0.16]} castShadow>
            <cylinderGeometry args={[0.085, 0.065, 0.34, 14]} />
            <meshStandardMaterial color={['#fbcfe8', '#bae6fd', '#fde68a'][ci]} roughness={0.35} />
          </mesh>
        ))}

        {/* Clickable Info Plaque on Gelato Kiosk */}
        <BakeryStationPlaque
          position={[1.95, 1.08, 0.56]}
          title="KEM Ý GELATO"
          subtitle="Bấm xem Menu Kem"
          accent="#0d9488"
          category="gelato"
        />
      </group>

      {/* 6. NE CHILLED BEVERAGE & CAKE FRIDGE (exact collider X∈[-15.40,-14.20], Z∈[-26.85,-25.95]) */}
      <group
        name="bakery-ne-cold-fridge"
        position={[-14.8, 0, -26.4]}
        onClick={(e) => {
          e.stopPropagation();
          openBakeryMenu('cake_drink');
        }}
      >
        <mesh position={[0, 1.24, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.12, 2.48, 0.84]} />
          <meshStandardMaterial color="#e2f1f1" roughness={0.32} metalness={0.18} />
        </mesh>
        {/* Dark illuminated fridge recess */}
        <mesh position={[0, 1.32, 0.36]}>
          <boxGeometry args={[0.96, 1.72, 0.16]} />
          <meshStandardMaterial color="#f8fafc" emissive="#e0f2fe" emissiveIntensity={0.65} />
        </mesh>
        {/* 4 stocked cold drink & mini cake shelves */}
        {[0.68, 1.08, 1.48, 1.88].map((sy, sIdx) => (
          <group key={sIdx} position={[0, sy, 0.34]}>
            <mesh>
              <boxGeometry args={[0.92, 0.025, 0.32]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.25} />
            </mesh>
            {([-0.32, -0.11, 0.11, 0.32] as number[]).map((bx, bIdx) => (
              <mesh key={bIdx} position={[bx, 0.12, 0.02]}>
                <cylinderGeometry args={[0.048, 0.052, 0.21, 10]} />
                <meshStandardMaterial
                  color={['#fb923c', '#f43f5e', '#a855f7', '#38bdf8'][(bIdx + sIdx) % 4]}
                  roughness={0.22}
                />
              </mesh>
            ))}
          </group>
        ))}
        {/* Clear glass fridge door */}
        <mesh position={[0, 1.32, 0.43]}>
          <boxGeometry args={[0.98, 1.78, 0.022]} />
          <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.28} roughness={0.08} />
        </mesh>
        <BakeryStationPlaque
          position={[0, 2.50, 0.35]}
          title="ĐỒ UỐNG MÁT"
          subtitle="Trà Đào · Sữa Chua"
          accent="#db2777"
          category="cake_drink"
        />
      </group>

      {/* 7. WEST ZONE — "BREADTALK · BÁNH MÌ BIẾT NÓI" ARTISAN BAKERY (exact collider X∈[-27.66,-26.06], Z∈[-23.60,-15.28]) */}
      <group name="bakery-west-breadtalk-zone" position={[-26.86, 0, -19.44]}>
        {/* Overhead BreadTalk warm-oak & cream soffit fascia + 3D glowing logo */}
        <group
          position={[0.1, 3.68, 0]}
          onClick={(e) => {
            e.stopPropagation();
            openBakeryMenu('bread');
          }}
        >
          <mesh castShadow>
            <boxGeometry args={[1.55, 0.62, 8.32]} />
            <meshStandardMaterial color="#f5ebe0" roughness={0.42} />
          </mesh>
          <mesh position={[0.78, -0.26, 0]}>
            <boxGeometry args={[0.06, 0.1, 8.32]} />
            <meshStandardMaterial color="#d97706" emissive="#f59e0b" emissiveIntensity={0.65} />
          </mesh>
          <Text
            position={[0.80, 0.05, -1.75]}
            rotation={[0, Math.PI / 2, 0]}
            fontSize={0.42}
            fontWeight={900}
            color="#ea580c"
            anchorX="center"
            anchorY="middle"
          >
            BreadTalk
          </Text>
          <Text
            position={[0.80, 0.02, 1.85]}
            rotation={[0, Math.PI / 2, 0]}
            fontSize={0.26}
            fontWeight={800}
            color="#1e293b"
            anchorX="center"
            anchorY="middle"
          >
            Bánh mì biết nói
          </Text>
        </group>

        {/* Back wall: Warm Cream Tiles + Honey-Oak & Black-Steel Shelving + Twin Illuminated Menu TVs + Open Bakery Kitchen Window */}
        <mesh position={[-0.72, 1.95, 0]} receiveShadow>
          <boxGeometry args={[0.16, 3.9, 8.28]} />
          <meshStandardMaterial color="#faf3ea" roughness={0.55} />
        </mesh>
        {/* Exterior West back-wall twin large photographic BreadTalk & Gelato posters facing Highlands corridor */}
        <mesh
          position={[-0.81, 1.98, -2.02]}
          rotation={[0, -Math.PI / 2, 0]}
          onClick={(e) => {
            e.stopPropagation();
            openBakeryMenu('bread');
          }}
        >
          <planeGeometry args={[3.92, 3.55]} />
          <meshStandardMaterial map={breadGridTex} roughness={0.34} />
        </mesh>
        <mesh
          position={[-0.81, 1.98, 2.02]}
          rotation={[0, -Math.PI / 2, 0]}
          onClick={(e) => {
            e.stopPropagation();
            openBakeryMenu('gelato');
          }}
        >
          <planeGeometry args={[3.92, 3.55]} />
          <meshStandardMaterial map={gelatoGridTex} roughness={0.34} />
        </mesh>

        {/* Open-Kitchen Glass Window + Stainless Multi-Deck Baker's Sheet Trolley (North half) */}
        <group position={[-0.55, 1.55, -2.55]}>
          <mesh>
            <boxGeometry args={[0.26, 2.45, 2.55]} />
            <meshStandardMaterial color="#3b271a" roughness={0.65} />
          </mesh>
          {/* Warm glowing kitchen interior */}
          <mesh position={[0.10, 0.08, 0]}>
            <planeGeometry args={[2.32, 2.20]} />
            <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={0.55} />
          </mesh>
          {/* Stainless multi-deck baker's sheet-pan trolley with golden buns */}
          {[0.8, 0.4, 0, -0.4, -0.8].map((ty, idx) => (
            <group key={idx} position={[0.14, ty, 0]}>
              <mesh>
                <boxGeometry args={[0.08, 0.03, 1.65]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.22} />
              </mesh>
              {([-0.55, -0.18, 0.18, 0.55] as number[]).map((bz, bi) => (
                <mesh key={bi} position={[0.03, 0.07, bz]} scale={[0.9, 0.65, 1.2]}>
                  <sphereGeometry args={[0.11, 10, 8]} />
                  <meshStandardMaterial color="#d97706" roughness={0.68} />
                </mesh>
              ))}
            </group>
          ))}
          {/* Glass kitchen mullions */}
          <mesh position={[0.22, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[2.4, 2.28]} />
            <meshPhysicalMaterial color="#fffbeb" transparent opacity={0.22} roughness={0.08} />
          </mesh>
        </group>

        {/* Twin Illuminated Digital BreadTalk Menu TVs (Center-South back wall) */}
        {([0.35, 2.25] as number[]).map((mz, mi) => (
          <group
            key={mi}
            position={[-0.58, 2.52, mz]}
            rotation={[0, Math.PI / 2, 0]}
            onClick={(e) => {
              e.stopPropagation();
              openBakeryMenu(mi === 0 ? 'bread' : 'cake_drink');
            }}
          >
            <mesh castShadow>
              <boxGeometry args={[1.68, 0.98, 0.08]} />
              <meshStandardMaterial color="#18181b" metalness={0.65} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0, 0.045]}>
              <planeGeometry args={[1.56, 0.86]} />
              <meshStandardMaterial
                map={breadGridTex}
                emissive="#ffffff"
                emissiveMap={breadGridTex}
                emissiveIntensity={0.48}
                roughness={0.25}
              />
            </mesh>
          </group>
        ))}

        {/* Honey-Oak & Black-Steel Shelving with Kraft Bread Bags & Woven Baskets */}
        {[1.42, 1.88].map((sy, sIdx) => (
          <group key={sIdx} position={[-0.45, sy, 1.3]}>
            <mesh castShadow>
              <boxGeometry args={[0.42, 0.045, 4.1]} />
              <meshStandardMaterial color="#c88d55" roughness={0.5} />
            </mesh>
            {([-1.6, -0.8, 0, 0.8, 1.6] as number[]).map((kz, ki) => (
              <mesh key={ki} position={[0.02, 0.16, kz]} castShadow>
                <boxGeometry args={[0.22, 0.28, 0.26]} />
                <meshStandardMaterial color={ki % 2 === 0 ? '#d6a468' : '#b8763e'} roughness={0.78} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Sculpted Floating Trapezoidal Angled Glass Bread Showcase (North/Center: Z∈[-3.8, +1.0]) */}
        <group
          name="breadtalk-angled-glass-showcase"
          position={[0.26, 0, -1.4]}
          onClick={(e) => {
            e.stopPropagation();
            openBakeryMenu('bread');
          }}
        >
          {/* Sleek charcoal angled trapezoid pedestal base */}
          <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.92, 0.72, 4.7]} />
            <meshStandardMaterial color="#3f434a" roughness={0.42} metalness={0.25} />
          </mesh>
          {/* Warm oak counter deck */}
          <mesh position={[0, 0.74, 0]} castShadow>
            <boxGeometry args={[1.08, 0.055, 4.86]} />
            <meshStandardMaterial color="#d49b63" roughness={0.45} />
          </mesh>
          {/* 3-Tier Illuminated Glass Pastry Shelves loaded with Golden Floss Buns, Split Cream Buns, Egg Tarts, Baguettes, Coffee Roti & Croissants */}
          {[0.80, 1.12, 1.44].map((tierY, tIdx) => (
            <group key={tIdx} position={[0, tierY, 0]}>
              {/* Glass shelf plate */}
              <mesh>
                <boxGeometry args={[0.94, 0.024, 4.72]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.22} metalness={0.1} />
              </mesh>
              {/* Warm LED under-shelf strip */}
              <mesh position={[0.40, -0.015, 0]}>
                <boxGeometry args={[0.04, 0.015, 4.65]} />
                <meshStandardMaterial color="#fffbeb" emissive="#fcd34d" emissiveIntensity={2.0} toneMapped={false} />
              </mesh>
              {/* Artisan Breads & Pastries arranged neatly on wooden boards & parchment */}
              {([-1.9, -1.15, -0.4, 0.35, 1.1, 1.85] as number[]).map((pz, pIdx) => {
                const kind = (tIdx + pIdx) % 5;
                return (
                  <group key={pIdx} position={[0.06, 0.02, pz]}>
                    {/* Parchment / oak serving tray */}
                    <mesh>
                      <boxGeometry args={[0.66, 0.02, 0.58]} />
                      <meshStandardMaterial color="#f5ebe0" roughness={0.78} />
                    </mesh>
                    {kind === 0 && (
                      /* Golden Pork-Floss Buns (Bánh Mì Chà Bông Floss) */
                      <>
                        {[-0.14, 0.14].map((oz, k) => (
                          <mesh key={k} position={[0, 0.08, oz]} scale={[1.4, 0.75, 0.85]} castShadow>
                            <sphereGeometry args={[0.13, 12, 10]} />
                            <meshStandardMaterial color="#e09a38" roughness={0.74} />
                          </mesh>
                        ))}
                      </>
                    )}
                    {kind === 1 && (
                      /* Split Cream Buns (Japchae / Bơ tỏi / Rose) */
                      <>
                        {[-0.14, 0.14].map((oz, k) => (
                          <group key={k} position={[0, 0.08, oz]}>
                            <mesh scale={[1.35, 0.75, 0.85]}>
                              <sphereGeometry args={[0.125, 12, 10]} />
                              <meshStandardMaterial color="#cf7b2d" roughness={0.62} />
                            </mesh>
                            <mesh position={[0, 0.04, 0]}>
                              <boxGeometry args={[0.24, 0.045, 0.05]} />
                              <meshStandardMaterial color={k === 0 ? '#fef3c7' : '#fb923c'} roughness={0.5} />
                            </mesh>
                          </group>
                        ))}
                      </>
                    )}
                    {kind === 2 && (
                      /* Golden Caramelized Egg Tarts (25K) */
                      <>
                        {([-0.14, 0.14] as number[]).flatMap((ox) =>
                          ([-0.13, 0.13] as number[]).map((oz) => (
                            <group key={`${ox}_${oz}`} position={[ox, 0.05, oz]}>
                              <mesh>
                                <cylinderGeometry args={[0.085, 0.065, 0.065, 12]} />
                                <meshStandardMaterial color="#d4933b" roughness={0.65} />
                              </mesh>
                              <mesh position={[0, 0.032, 0]}>
                                <cylinderGeometry args={[0.072, 0.072, 0.014, 12]} />
                                <meshStandardMaterial color="#facc15" roughness={0.35} />
                              </mesh>
                            </group>
                          ))
                        )}
                      </>
                    )}
                    {kind === 3 && (
                      /* Crispy Coffee Roti Dome Buns & Butter Salt Croissants */
                      <>
                        {[-0.14, 0.14].map((oz, k) => (
                          <mesh key={k} position={[0, 0.085, oz]} scale={[1.15, 0.72, 1.0]}>
                            <sphereGeometry args={[0.135, 12, 10]} />
                            <meshStandardMaterial color={k === 0 ? '#854d1e' : '#d97706'} roughness={0.68} />
                          </mesh>
                        ))}
                      </>
                    )}
                    {kind === 4 && (
                      /* Crusty French Baguettes */
                      <>
                        {[-0.14, 0, 0.14].map((ox, k) => (
                          <mesh key={k} position={[ox, 0.065, 0]} rotation={[Math.PI / 2, 0, 0]}>
                            <capsuleGeometry args={[0.052, 0.38, 6, 10]} />
                            <meshStandardMaterial color="#c97a2c" roughness={0.72} />
                          </mesh>
                        ))}
                      </>
                    )}
                  </group>
                );
              })}
            </group>
          ))}
          {/* Outer crystal glass cabinet enclosure */}
          <mesh position={[0.50, 1.24, 0]}>
            <boxGeometry args={[0.022, 0.96, 4.82]} />
            <meshPhysicalMaterial color="#fffbeb" transparent opacity={0.28} roughness={0.08} />
          </mesh>
          <mesh position={[0, 1.72, 0]}>
            <boxGeometry args={[1.04, 0.024, 4.84]} />
            <meshPhysicalMaterial color="#fffbeb" transparent opacity={0.30} roughness={0.08} />
          </mesh>
          {/* Topper Promo Sign "KHAO MẺ BÁNH NGON CHỈ TỪ 25K" */}
          <mesh position={[0.18, 2.02, -1.15]} rotation={[0, Math.PI / 2, 0]}>
            <boxGeometry args={[0.96, 0.56, 0.036]} />
            <meshStandardMaterial map={breadPromoTex} roughness={0.32} />
          </mesh>
          <BakeryStationPlaque
            position={[0.22, 1.74, 1.15]}
            rotation={[0, Math.PI / 2, 0]}
            title="BÁNH MỲ NƯỚNG LÒ"
            subtitle="Floss · Bơ Tỏi · Tart 25K"
            accent="#ea580c"
            category="bread"
          />
        </group>

        {/* Chilled Glass Birthday & Mousse Cake Showcase (South end: Z∈[1.2, 4.05]) */}
        <group
          name="breadtalk-cake-showcase"
          position={[0.26, 0, 2.62]}
          onClick={(e) => {
            e.stopPropagation();
            openBakeryMenu('cake_drink');
          }}
        >
          <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.98, 0.76, 2.75]} />
            <meshStandardMaterial color="#ffffff" roughness={0.25} />
          </mesh>
          {/* Glowing refrigerated cake vitrine */}
          <mesh position={[0, 1.18, 0]}>
            <boxGeometry args={[0.96, 0.84, 2.72]} />
            <meshPhysicalMaterial color="#f0f9ff" transparent opacity={0.3} roughness={0.08} />
          </mesh>
          {/* Tiered Birthday & Mousse Cakes inside */}
          {[0.84, 1.24].map((cy, cIdx) => (
            <group key={cIdx} position={[0, cy, 0]}>
              <mesh>
                <boxGeometry args={[0.84, 0.025, 2.58]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} />
              </mesh>
              {([-0.82, 0, 0.82] as number[]).map((cz, k) => (
                <group key={k} position={[0.04, 0.12, cz]}>
                  <mesh castShadow>
                    <cylinderGeometry args={[0.22, 0.22, 0.20, 20]} />
                    <meshStandardMaterial
                      color={['#fbcfe8', '#ddd6fe', '#fff7ed'][(k + cIdx) % 3]}
                      roughness={0.45}
                    />
                  </mesh>
                  {/* Berry & cream crown */}
                  {[0, 1.2, 2.4, 3.6, 4.8].map((a, ai) => (
                    <mesh key={ai} position={[Math.cos(a) * 0.12, 0.12, Math.sin(a) * 0.12]}>
                      <sphereGeometry args={[0.036, 8, 8]} />
                      <meshStandardMaterial color={ai % 2 === 0 ? '#e11d48' : '#22c55e'} roughness={0.35} />
                    </mesh>
                  ))}
                </group>
              ))}
            </group>
          ))}
          <BakeryStationPlaque
            position={[0.18, 1.62, 0]}
            rotation={[0, Math.PI / 2, 0]}
            title="BÁNH KEM & MOUSSE"
            subtitle="Bấm xem Menu Bánh Kem"
            accent="#db2777"
            category="cake_drink"
          />
        </group>
      </group>

      {/* 8. CENTER FLUTED-OAK & CARRARA MARBLE SAKURA PASTRY ISLAND (exact collider X∈[-21.55,-18.05], Z∈[-20.92,-18.68]) */}
      <group
        name="bakery-sakura-pastry-island"
        position={[-19.8, 0, -19.8]}
        onClick={(e) => {
          e.stopPropagation();
          openBakeryMenu('all');
        }}
      >
        {/* Warm recessed underglow */}
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[3.2, 0.08, 1.9]} />
          <meshStandardMaterial color="#fff7ed" emissive="#fde68a" emissiveIntensity={1.45} toneMapped={false} />
        </mesh>
        {/* Fluted honey-oak pedestal body */}
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.35, 0.86, 2.08]} />
          <meshStandardMaterial color="#d29c68" roughness={0.48} />
        </mesh>
        {/* Vertical wooden flute ribs */}
        {Array.from({ length: 13 }).map((_, i) => {
          const rx = -1.5 + i * 0.25;
          return (
            <group key={i}>
              <mesh position={[rx, 0.48, 1.05]}>
                <cylinderGeometry args={[0.028, 0.028, 0.84, 8]} />
                <meshStandardMaterial color="#b9804c" roughness={0.5} />
              </mesh>
              <mesh position={[rx, 0.48, -1.05]}>
                <cylinderGeometry args={[0.028, 0.028, 0.84, 8]} />
                <meshStandardMaterial color="#b9804c" roughness={0.5} />
              </mesh>
            </group>
          );
        })}
        {/* Carrara marble countertop slab */}
        <mesh position={[0, 0.94, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.48, 0.075, 2.22]} />
          <meshStandardMaterial color="#fcfaf7" roughness={0.18} metalness={0.05} />
        </mesh>
        {/* Glass Pastry Cloche Domes over Croissants & Brioche */}
        {([-1.05, 1.05] as number[]).map((dx, di) => (
          <group key={di} position={[dx, 0.99, 0.22]}>
            <mesh>
              <cylinderGeometry args={[0.38, 0.40, 0.04, 24]} />
              <meshStandardMaterial color="#c88d55" roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.11, 0]} scale={[1.3, 0.72, 0.9]}>
              <sphereGeometry args={[0.16, 12, 10]} />
              <meshStandardMaterial color={di === 0 ? '#d97706' : '#f472b6'} roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <sphereGeometry args={[0.34, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
              <meshPhysicalMaterial color="#ffffff" transparent opacity={0.3} roughness={0.08} />
            </mesh>
          </group>
        ))}
        {/* Flowering Cherry Blossom (Sakura) Centerpiece Vase */}
        <group position={[0, 0.99, -0.18]}>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.18, 0.44, 18]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} />
          </mesh>
          {[0, 1.25, 2.5, 3.75, 5.0].map((a, idx) => (
            <group key={idx} position={[0, 0.42, 0]} rotation={[0.32, a, 0.28]}>
              <mesh position={[0, 0.34, 0]}>
                <cylinderGeometry args={[0.015, 0.022, 0.72, 6]} />
                <meshStandardMaterial color="#5c3d2e" roughness={0.85} />
              </mesh>
              <mesh position={[0.04, 0.68, 0]}>
                <sphereGeometry args={[0.17, 10, 10]} />
                <meshStandardMaterial color={idx % 2 === 0 ? '#f9a8d4' : '#fbcfe8'} roughness={0.62} />
              </mesh>
            </group>
          ))}
        </group>
        <BakeryStationPlaque
          position={[0, 0.99, 0.78]}
          title="MENU BÁNH & KEM"
          subtitle="Bấm xem toàn bộ thực đơn"
          accent="#be185d"
          category="all"
        />
      </group>

      {/* 9. TWO INTERACTIVE BLUSH-PINK WIREFRAME CAFÉ BISTRO SETS + SEATED CHASEABLE CUSTOMERS */}
      {BAKERY_TABLES.map((table) => (
        <BakeryBistroTableMesh key={table.id} table={table} grabbedSeats={grabbedNpcSeats} />
      ))}

      {BAKERY_SEATS.filter((s) => s.initiallyOccupiedByNpc && s.npcConfig).map((seat) => (
        <BakerySeatedCustomerNpc
          key={seat.id}
          seat={seat}
          onItemGrabbed={handleNpcItemGrabbed}
        />
      ))}

      {/* Animated Gelato & Bakery Staff + Shoppers */}
      <BakeryStaffAndShoppers />
    </group>
  );
}
