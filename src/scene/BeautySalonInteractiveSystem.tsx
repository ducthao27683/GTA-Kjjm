import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, MeshReflectorMaterial, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { LIVE_NPC_COLLIDERS, SHOP_SHIFT } from './mallLayout';
import { livePlayerTransform } from './characterRefinement';
import { soundManager } from '../audio/soundManager';
import {
  getSalonStationById,
  liveSalonState,
  SALON_STATIONS,
  type SalonStationSpec
} from './salonState';

const _mirrorPos = new THREE.Vector3();
const _mirrorNormal = new THREE.Vector3();
const _mirrorQuat = new THREE.Quaternion();

/**
 * Reusable real-time reflective vanity mirror for Manicure, Pedicure, Makeup, and Dye/Blow-Dry bays.
 * Automatically activates MeshReflectorMaterial when the player approaches or sits in front of it!
 */
export function SalonRealMirrorPanel({
  position,
  rotationY = 0,
  width = 0.72,
  height = 0.96,
  frameColor = '#e6c66d',
  withBulbs = false
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  frameColor?: string;
  withBulbs?: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [active, setActive] = useState(false);
  const activeRef = useRef(false);
  const lastCheckRef = useRef(0);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - lastCheckRef.current < 0.16 || !meshRef.current) return;
    lastCheckRef.current = t;

    meshRef.current.getWorldPosition(_mirrorPos);
    meshRef.current.getWorldQuaternion(_mirrorQuat);
    _mirrorNormal.set(0, 0, 1).applyQuaternion(_mirrorQuat);

    const dx = livePlayerTransform.x - _mirrorPos.x;
    const dz = livePlayerTransform.z - _mirrorPos.z;
    const distSq = dx * dx + dz * dz;
    const inFront = dx * _mirrorNormal.x + dz * _mirrorNormal.z > -0.15;
    const seatedSalon = Boolean(useGameStore.getState().seatedSalonStationId);
    const radiusSq = seatedSalon ? 7.8 : activeRef.current ? 6.2 : 4.8;
    const next = inFront && distSq <= radiusSq;
    if (next !== activeRef.current) {
      activeRef.current = next;
      setActive(next);
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Champagne-gold metal outer mirror frame */}
      <mesh castShadow>
        <boxGeometry args={[width + 0.08, height + 0.08, 0.045]} />
        <meshStandardMaterial color={frameColor} metalness={0.88} roughness={0.18} />
      </mesh>
      {/* Warm LED halo backing */}
      <mesh position={[0, 0, 0.024]}>
        <planeGeometry args={[width + 0.03, height + 0.03]} />
        <meshStandardMaterial color="#fff8e8" emissive="#ffe2a8" emissiveIntensity={1.3} />
      </mesh>
      {/* Real reflective mirror glass */}
      <mesh
        ref={meshRef}
        name="mirror-salon-service"
        userData={{ occlusionExempt: true }}
        position={[0, 0, 0.028]}
      >
        <planeGeometry args={[width, height]} />
        {active ? (
          <MeshReflectorMaterial
            mirror={0.96}
            resolution={384}
            mixBlur={0}
            mixStrength={1.0}
            roughness={0.02}
            metalness={0.04}
            color="#f8fbff"
          />
        ) : (
          <meshPhysicalMaterial
            color="#c4ccd6"
            metalness={0.94}
            roughness={0.08}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
          />
        )}
      </mesh>
      {/* Optional Hollywood Makeup Vanity Bulbs along Left/Right/Top borders */}
      {withBulbs &&
        ([-1, 1] as const).map((side) =>
          [-0.32, -0.1, 0.12, 0.34].map((by, bi) => (
            <mesh key={`bulb-${side}-${bi}`} position={[side * (width * 0.5 + 0.015), by, 0.038]}>
              <sphereGeometry args={[0.022, 10, 8]} />
              <meshStandardMaterial color="#fffdf4" emissive="#ffe5a3" emissiveIntensity={2.0} />
            </mesh>
          ))
        )}
    </group>
  );
}

/**
 * Interactive occupied Salon Customer NPC (Haircut, Dye, Shampoo Bed, Blow-Dry, Makeup, Manicure, Pedicure).
 * When the player presses "Đánh", jolts in shock and sprints cleanly out of the chair/bed!
 */
function InteractiveSalonCustomerNpc({ station }: { station: SalonStationSpec }) {
  const chasedIds = useGameStore((s) => s.chasedSalonStationIds);
  const isChased = chasedIds.includes(station.id);
  const groupRef = useRef<THREE.Group>(null);
  const [hiddenAfterFlee, setHiddenAfterFlee] = useState(false);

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

  const cfg = station.npcConfig!;
  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: cfg.seed,
        role: 'customer',
        gender: cfg.gender,
        hairStyle: cfg.hairStyle
      }),
    [cfg.seed, cfg.gender, cfg.hairStyle]
  );
  const exprTextures = useChibiExpressionTextures(palette);
  const appliedExprRef = useRef<ChibiExpression>('smile');

  useEffect(() => {
    if (isChased || station.pose === 'lying') {
      LIVE_NPC_COLLIDERS.delete(cfg.id);
      return;
    }
    LIVE_NPC_COLLIDERS.set(cfg.id, {
      x: station.worldX,
      z: station.worldZ,
      radius: 0.34,
      isStaff: false
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete(cfg.id);
    };
  }, [cfg.id, isChased, station.pose, station.worldX, station.worldZ]);

  useFrame((state) => {
    const g = groupRef.current;
    const rig = rigRefs.current;
    if (!g || hiddenAfterFlee) return;
    const t = state.clock.elapsedTime + (cfg.seed % 17) * 0.31;

    if (isChased) {
      const startMs = liveSalonState.chasedAtMs[station.id] ?? performance.now();
      const elapsed = Math.max(0, (performance.now() - startMs) / 1000);
      if (rig.faceMat && appliedExprRef.current !== 'surprised') {
        appliedExprRef.current = 'surprised';
        rig.faceMat.map = exprTextures.surprised;
        rig.faceMat.needsUpdate = true;
      }

      if (elapsed < 0.38) {
        // Startled hop & recoil off the chair/bed
        const u = elapsed / 0.38;
        const hopY = Math.sin(u * Math.PI) * 0.28;
        const dirX = station.exitWorldX - station.worldX;
        const dirZ = station.exitWorldZ - station.worldZ;
        g.position.set(
          station.localX + dirX * u * 0.7,
          hopY,
          station.localZ + dirZ * u * 0.7
        );
        g.rotation.set(0, Math.atan2(dirX, dirZ), 0);
        if (rig.leftArm) rig.leftArm.rotation.x = -2.2;
        if (rig.rightArm) rig.rightArm.rotation.x = -2.2;
      } else if (elapsed < 2.2) {
        // Panic sprint out toward the salon front exit!
        const runT = elapsed - 0.38;
        const exitLocalX = station.exitWorldX - SHOP_SHIFT.westColDx;
        const exitLocalZ = station.exitWorldZ - SHOP_SHIFT.southRowDz;
        const fleeX = -39.0;
        const fleeZ = 33.4;
        const u = Math.min(1, runT / 1.75);
        const cx = THREE.MathUtils.lerp(exitLocalX, fleeX, u);
        const cz = THREE.MathUtils.lerp(exitLocalZ, fleeZ, u);
        g.position.set(cx, Math.abs(Math.sin(runT * 14)) * 0.08, cz);
        g.rotation.set(0, Math.atan2(fleeX - exitLocalX, fleeZ - exitLocalZ), 0);
        const swing = Math.sin(runT * 15) * 0.75;
        if (rig.leftLeg) rig.leftLeg.rotation.x = swing;
        if (rig.rightLeg) rig.rightLeg.rotation.x = -swing;
        if (rig.leftArm) rig.leftArm.rotation.x = -1.6 + swing * 0.35;
        if (rig.rightArm) rig.rightArm.rotation.x = -1.6 - swing * 0.35;
      } else {
        setHiddenAfterFlee(true);
      }
      return;
    }

    // Normal relaxed seated or reclining idle motion (hands drift slowly & never sink into tables or armrests!)
    const driftL = Math.sin(t * 0.43 + 0.8) * 0.046 + Math.sin(t * 0.25 + 2.0) * 0.030;
    const driftR = Math.sin(t * 0.38 + 2.4) * 0.046 + Math.cos(t * 0.22 + 0.9) * 0.030;
    if (station.pose === 'lying') {
      if (rig.head) {
        rig.head.rotation.x = -0.14;
        rig.head.rotation.y = Math.sin(t * 0.4) * 0.04;
      }
      if (rig.leftArm) rig.leftArm.rotation.x = -0.14 + driftL * 0.5;
      if (rig.rightArm) rig.rightArm.rotation.x = -0.14 + driftR * 0.5;
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.45 + driftR * 0.4;
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.45 + driftL * 0.4;
    } else {
      const isMani = station.kind === 'manicure';
      const isPedi = station.kind === 'pedicure';
      if (rig.torso) rig.torso.rotation.x = Math.sin(t * 0.95) * 0.018;
      if (rig.head) rig.head.rotation.y = Math.sin(t * 0.55) * 0.11;
      // Pedicure customer extends calves forward so feet dip directly into the hollow spa footbath!
      if (isPedi && rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
        rig.leftLeg.rotation.x = -1.24;
        rig.rightLeg.rotation.x = -1.24;
        rig.leftCalf.rotation.x = 0.54;
        rig.rightCalf.rotation.x = 0.54;
      }
      const baseArmPitch = isMani ? -0.82 : -0.54;
      const baseForePitch = isMani ? -0.98 : -1.02;
      if (rig.leftArm) rig.leftArm.rotation.set(baseArmPitch + driftL, 0.10 + driftR * 0.35, 0.12);
      if (rig.rightArm) rig.rightArm.rotation.set(baseArmPitch + driftR, -0.10 - driftL * 0.35, -0.12);
      if (rig.leftForearm) rig.leftForearm.rotation.x = baseForePitch + driftR * 0.6;
      if (rig.rightForearm) rig.rightForearm.rotation.x = baseForePitch + driftL * 0.6;
    }
  });

  if (hiddenAfterFlee) return null;

  if (station.pose === 'lying' && !isChased) {
    // z = +0.76 places reclining body squarely on mattress and head dead-center inside the hollow shampoo bowl!
    return (
      <group
        ref={groupRef}
        position={[station.localX, 0, station.localZ]}
        rotation={[0, station.facingYaw, 0]}
        name={`beauty-npc-${cfg.id}`}
      >
        <group position={[0, 0.77, 0.76]} rotation={[-Math.PI / 2, 0, 0]}>
          <ChibiAvatar
            palette={palette}
            pose="standing"
            isStaff={false}
            initialTexture={exprTextures.blink}
            rigRefs={rigRefs}
          />
        </group>
      </group>
    );
  }

  return (
    <group
      ref={groupRef}
      position={[station.localX, 0, station.localZ]}
      rotation={[0, station.facingYaw, 0]}
      name={`beauty-npc-${cfg.id}`}
    >
      <ChibiAvatar
        palette={palette}
        pose={isChased ? 'standing' : 'seated'}
        seatHeight={station.seatHeight}
        seatedAtTable={station.kind === 'manicure'}
        isStaff={false}
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />
    </group>
  );
}

/**
 * Animated Salon Specialist NPC that dynamically performs every hands-on treatment for the seated/lying player:
 * - Haircut ("Thợ Tay Kéo Vàng"): orbits left/back/right snipping with animated golden scissors + comb (10s)
 * - Hair Dye ("Thợ Tay Kéo Vàng"): orbits brushing chosen dye color from mixing bowl onto player's hair (8s)
 * - Shampoo ("KTV Gội Đầu Lan Chi"): sits at head of shampoo bed -> spray water (0-5s) -> lather massage (5-11s) -> oil bottle facial massage (11-16s) -> rinse spray (16-20s)
 * - Blow-Dry ("KTV Sấy Tóc Ngọc Mai"): blow-dries hair with rose-gold dryer + warm airflow (0-6s) -> blots hair dry with plush towel (6-10s)
 * - Makeup ("Chuyên viên Trang Điểm Khánh Linh"): brushes cheeks/lips with eyeshadow palette & blush brush (8s)
 * - Manicure ("KTV Nail Bảo Trâm"): sits across nail table painting outstretched nails with gel polish brush (8s)
 * - Pedicure ("KTV Móng Chân Thảo Nguyên"): sits DOWN LOW ON THE FLOOR below the elevated pedicure throne doing pedicure care (8s)!
 */
function ActiveSalonServiceStaff() {
  const seatedSalonStationId = useGameStore((s) => s.seatedSalonStationId);
  const salonServicePhase = useGameStore((s) => s.salonServicePhase);
  const salonAppliedHairColor = useGameStore((s) => s.salonAppliedHairColor);
  const salonAppliedManicureColor = useGameStore((s) => s.salonAppliedManicureColor);
  const salonAppliedPedicureColor = useGameStore((s) => s.salonAppliedPedicureColor);
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside');

  const station = getSalonStationById(seatedSalonStationId);
  const staffGroupRef = useRef<THREE.Group>(null);
  const waterSprayRef = useRef<THREE.Group>(null);
  const oilBottleRef = useRef<THREE.Group>(null);
  const facialGlowRef = useRef<THREE.Mesh>(null);
  const scissorBladeARef = useRef<THREE.Mesh>(null);
  const scissorBladeBRef = useRef<THREE.Mesh>(null);
  const blowDryGroupRef = useRef<THREE.Group>(null);
  const towelGroupRef = useRef<THREE.Group>(null);
  const dyeBrushGroupRef = useRef<THREE.Group>(null);
  const makeupToolsRef = useRef<THREE.Group>(null);
  const nailToolsRef = useRef<THREE.Group>(null);

  const lastSfxAtRef = useRef(0);
  const completedPhaseKeyRef = useRef<string>('');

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

  const staffMeta = useMemo(() => {
    if (!station) {
      return {
        name: 'Thợ Tay Kéo Vàng',
        seed: 9301,
        gender: 'male' as const,
        hairStyle: 'short_male' as const,
        pose: 'standing' as const
      };
    }
    if (station.kind === 'haircut' || station.kind === 'dye') {
      return {
        name: 'Thợ Tay Kéo Vàng',
        seed: 9301,
        gender: 'male' as const,
        hairStyle: 'short_male' as const,
        pose: 'standing' as const
      };
    }
    if (station.kind === 'shampoo') {
      return {
        name: 'KTV Gội Đầu Lan Chi',
        seed: 9231,
        gender: 'female' as const,
        hairStyle: 'low_bun' as const,
        pose: 'seated' as const
      };
    }
    if (station.kind === 'blowdry') {
      return {
        name: 'KTV Sấy Tóc Ngọc Mai',
        seed: 9211,
        gender: 'female' as const,
        hairStyle: 'ponytail_neat' as const,
        pose: 'standing' as const
      };
    }
    if (station.kind === 'makeup') {
      return {
        name: 'Chuyên Viên Trang Điểm',
        seed: 9251,
        gender: 'female' as const,
        hairStyle: 'half_up' as const,
        pose: 'standing' as const
      };
    }
    if (station.kind === 'manicure') {
      return {
        name: 'KTV Nail Bảo Trâm',
        seed: 9221,
        gender: 'female' as const,
        hairStyle: 'half_up' as const,
        pose: 'seated' as const
      };
    }
    // Pedicure: sits DOWN LOW ON THE FLOOR right below the elevated throne!
    return {
      name: 'KTV Móng Chân Thảo Nguyên',
      seed: 9261,
      gender: 'female' as const,
      hairStyle: 'ponytail_neat' as const,
      pose: 'seated' as const
    };
  }, [station]);

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: staffMeta.seed,
        role: 'staff',
        shopId: 'beauty',
        gender: staffMeta.gender,
        hairStyle: staffMeta.hairStyle
      }),
    [staffMeta]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useEffect(() => {
    completedPhaseKeyRef.current = '';
    lastSfxAtRef.current = 0;
  }, [seatedSalonStationId, salonServicePhase]);

  useFrame((state) => {
    if (!station || !staffGroupRef.current) return;
    const t = state.clock.elapsedTime;
    const nowPerf = performance.now();
    const elapsedSec = Math.max(0, (nowPerf - liveSalonState.serviceStartedAtMs) / 1000);
    const rig = rigRefs.current;
    const g = staffGroupRef.current;

    const completeOnce = (nextPhase: Parameters<ReturnType<typeof useGameStore.getState>['completeSalonServicePhase']>[0]) => {
      const key = `${station.id}:${nextPhase}`;
      if (completedPhaseKeyRef.current === key) return;
      completedPhaseKeyRef.current = key;
      useGameStore.getState().completeSalonServicePhase(nextPhase);
    };

    // Hide optional tool props by default each frame and reveal only what's active
    if (waterSprayRef.current) waterSprayRef.current.visible = false;
    if (oilBottleRef.current) oilBottleRef.current.visible = false;
    if (facialGlowRef.current) facialGlowRef.current.visible = false;
    if (blowDryGroupRef.current) blowDryGroupRef.current.visible = false;
    if (towelGroupRef.current) towelGroupRef.current.visible = false;
    if (dyeBrushGroupRef.current) dyeBrushGroupRef.current.visible = false;
    if (makeupToolsRef.current) makeupToolsRef.current.visible = false;
    if (nailToolsRef.current) nailToolsRef.current.visible = false;

    // 1. HAIRCUT ("Thợ Tay Kéo Vàng" — 10s orbiting around seated player snipping with golden scissors!)
    if (salonServicePhase === 'haircut_active') {
      const orbitAngle = Math.sin(elapsedSec * 0.72) * 1.15; // sweeps smoothly Left -> Back -> Right -> Back!
      const backYaw = station.facingYaw + Math.PI;
      const a = backYaw + orbitAngle;
      const dist = 0.66;
      const sx = station.localX + Math.sin(a) * dist;
      const sz = station.localZ + Math.cos(a) * dist;
      g.position.set(sx, 0, sz);
      g.rotation.set(0, Math.atan2(station.localX - sx, station.localZ - sz), 0);

      if (rig.torso) rig.torso.rotation.x = 0.08 + Math.sin(t * 2.5) * 0.03;
      if (rig.leftArm) rig.leftArm.rotation.x = -0.78 + Math.sin(t * 4.2) * 0.14;
      if (rig.rightArm) rig.rightArm.rotation.x = -0.92 + Math.cos(t * 5.8) * 0.16;
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.68;
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.74;

      // Animate gleaming golden scissor blades snipping rhythmically
      const snip = Math.abs(Math.sin(t * 9.5)) * 0.36;
      if (scissorBladeARef.current) scissorBladeARef.current.rotation.z = 0.08 + snip;
      if (scissorBladeBRef.current) scissorBladeBRef.current.rotation.z = -0.08 - snip;

      if (nowPerf - lastSfxAtRef.current > 760) {
        lastSfxAtRef.current = nowPerf;
        soundManager.playScissorSnip();
      }
      if (elapsedSec >= 10.0) {
        completeOnce('haircut_done');
      }
      return;
    }

    // 2. HAIR DYEING ("Thợ Tay Kéo Vàng" — 8s brushing dye color from bowl onto hair!)
    if (salonServicePhase === 'dye_active') {
      const orbitAngle = Math.sin(elapsedSec * 0.85) * 1.05;
      const backYaw = station.facingYaw + Math.PI;
      const a = backYaw + orbitAngle;
      const dist = 0.66;
      const sx = station.localX + Math.sin(a) * dist;
      const sz = station.localZ + Math.cos(a) * dist;
      g.position.set(sx, 0, sz);
      g.rotation.set(0, Math.atan2(station.localX - sx, station.localZ - sz), 0);

      if (dyeBrushGroupRef.current) {
        dyeBrushGroupRef.current.visible = true;
        dyeBrushGroupRef.current.position.set(0.18 + Math.sin(t * 6.0) * 0.05, 1.12 + Math.cos(t * 5.2) * 0.06, 0.34);
      }
      if (rig.leftArm) rig.leftArm.rotation.x = -0.72;
      if (rig.rightArm) rig.rightArm.rotation.x = -0.88 + Math.sin(t * 6.0) * 0.22;
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.78;
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.68 + Math.cos(t * 6.0) * 0.16;

      if (elapsedSec >= 8.0) {
        completeOnce('dye_done');
      }
      return;
    }

    // 3. SHAMPOO BED ("KTV Gội Đầu Lan Chi" — 20s 4-stage wash: Spray -> Lather -> Facial Oil Massage -> Rinse!)
    if (salonServicePhase === 'shampoo_active') {
      g.position.set(station.staffLocalX, 0.06, station.staffLocalZ);
      g.rotation.set(0, station.staffFacingYaw, 0);

      if (elapsedSec < 5.0 || elapsedSec >= 16.0) {
        // Phase 1 (0–5s) & Phase 4 (16–20s): Xịt vòi nước
        if (waterSprayRef.current) {
          waterSprayRef.current.visible = true;
          waterSprayRef.current.position.set(Math.sin(t * 3.8) * 0.12, 0.96, 0.44 + Math.cos(t * 2.8) * 0.05);
          waterSprayRef.current.rotation.z = Math.sin(t * 3.8) * 0.18;
        }
        if (rig.torso) rig.torso.rotation.x = 0.16;
        if (rig.rightArm) rig.rightArm.rotation.x = -0.92 + Math.sin(t * 3.6) * 0.10;
        if (rig.leftArm) rig.leftArm.rotation.x = -0.72 + Math.cos(t * 3.2) * 0.10;
        if (rig.rightForearm) rig.rightForearm.rotation.x = -0.58;
        if (rig.leftForearm) rig.leftForearm.rotation.x = -0.68;
        liveSalonState.shampooFoamLevel = elapsedSec < 5.0 ? 0.15 : Math.max(0, 1 - (elapsedSec - 16.0) / 3.8);
        liveSalonState.facialOilGlow = 0;

        if (nowPerf - lastSfxAtRef.current > 1550) {
          lastSfxAtRef.current = nowPerf;
          soundManager.playWaterSpray(1.5);
        }
      } else if (elapsedSec < 11.0) {
        // Phase 2 (5–11s): Xoa tóc tạo bọt
        if (rig.torso) rig.torso.rotation.x = 0.22 + Math.sin(t * 4.5) * 0.03;
        if (rig.leftArm) rig.leftArm.rotation.x = -0.98 + Math.sin(t * 7.5) * 0.18;
        if (rig.rightArm) rig.rightArm.rotation.x = -0.98 + Math.cos(t * 7.5) * 0.18;
        if (rig.leftForearm) rig.leftForearm.rotation.x = -0.64 + Math.cos(t * 7.5) * 0.14;
        if (rig.rightForearm) rig.rightForearm.rotation.x = -0.64 + Math.sin(t * 7.5) * 0.14;
        liveSalonState.shampooFoamLevel = 1.0;
        liveSalonState.facialOilGlow = 0;
      } else {
        // Phase 3 (11–16s): Lấy dầu mát xa trong chai & xoa lên mặt nhân vật!
        const oilPhaseT = elapsedSec - 11.0;
        if (oilBottleRef.current) {
          oilBottleRef.current.visible = true;
          if (oilPhaseT < 1.6) {
            // Pick up amber massage oil bottle & tilt to pour into palm
            oilBottleRef.current.position.set(0.24 - oilPhaseT * 0.08, 1.06, 0.36);
            oilBottleRef.current.rotation.z = -0.75 * Math.sin(Math.min(1, oilPhaseT / 1.4) * Math.PI);
          } else {
            // Bottle set neatly on basin rim while massaging face!
            oilBottleRef.current.position.set(0.32, 0.88, 0.42);
            oilBottleRef.current.rotation.z = 0;
          }
        }
        if (facialGlowRef.current && oilPhaseT >= 1.2) {
          facialGlowRef.current.visible = true;
          const pulse = 0.88 + Math.sin(t * 4.2) * 0.12;
          facialGlowRef.current.scale.set(pulse, pulse, pulse);
        }
        // Gentle soothing circular massage strokes over the player's cheeks & forehead
        if (rig.torso) rig.torso.rotation.x = 0.24;
        if (rig.leftArm) rig.leftArm.rotation.x = -1.04 + Math.sin(t * 4.2) * 0.08;
        if (rig.rightArm) rig.rightArm.rotation.x = -1.04 + Math.cos(t * 4.2) * 0.08;
        if (rig.leftForearm) rig.leftForearm.rotation.x = -0.52 + Math.cos(t * 4.2) * 0.08;
        if (rig.rightForearm) rig.rightForearm.rotation.x = -0.52 + Math.sin(t * 4.2) * 0.08;
        liveSalonState.shampooFoamLevel = 0.7;
        liveSalonState.facialOilGlow = 1.0;
      }

      if (elapsedSec >= 20.0) {
        completeOnce('shampoo_done');
      }
      return;
    }

    // 4. BLOW-DRY ("KTV Sấy Tóc Ngọc Mai" — 10s: 0–6s xì & sấy khô tóc, 6–10s lấy khăn lau tóc!)
    if (salonServicePhase === 'blowdry_active') {
      const sway = Math.sin(elapsedSec * 1.1) * 0.48;
      const sx = station.localX + sway;
      const sz = station.localZ + 0.68;
      g.position.set(sx, 0, sz);
      g.rotation.set(0, Math.atan2(station.localX - sx, station.localZ - sz), 0);

      if (elapsedSec < 6.0) {
        // Phase 1: Xì tóc & sấy khô với máy sấy + luồng khí ấm
        if (blowDryGroupRef.current) {
          blowDryGroupRef.current.visible = true;
          blowDryGroupRef.current.position.set(0.18 + Math.sin(t * 5.2) * 0.06, 1.18 + Math.cos(t * 4.5) * 0.05, 0.34);
          blowDryGroupRef.current.rotation.y = Math.sin(t * 5.2) * 0.25;
        }
        if (rig.rightArm) rig.rightArm.rotation.x = -1.02 + Math.sin(t * 5.2) * 0.14;
        if (rig.leftArm) rig.leftArm.rotation.x = -0.84 + Math.cos(t * 4.8) * 0.14;
        if (rig.rightForearm) rig.rightForearm.rotation.x = -0.56;
        if (rig.leftForearm) rig.leftForearm.rotation.x = -0.68;
        liveSalonState.blowDryWindLevel = 1.0;

        if (nowPerf - lastSfxAtRef.current > 1750) {
          lastSfxAtRef.current = nowPerf;
          soundManager.playHairDryerWhoosh(1.7);
        }
      } else {
        // Phase 2: Lấy khăn lau tóc mềm mại
        if (towelGroupRef.current) {
          towelGroupRef.current.visible = true;
          towelGroupRef.current.position.set(Math.sin(t * 6.5) * 0.06, 1.18 + Math.cos(t * 5.8) * 0.04, 0.36);
          towelGroupRef.current.rotation.z = Math.sin(t * 6.5) * 0.22;
        }
        if (rig.leftArm) rig.leftArm.rotation.x = -0.96 + Math.sin(t * 6.5) * 0.12;
        if (rig.rightArm) rig.rightArm.rotation.x = -0.96 - Math.sin(t * 6.5) * 0.12;
        if (rig.leftForearm) rig.leftForearm.rotation.x = -0.62;
        if (rig.rightForearm) rig.rightForearm.rotation.x = -0.62;
        liveSalonState.blowDryWindLevel = 0;
      }

      if (elapsedSec >= 10.0) {
        completeOnce('blowdry_done');
      }
      return;
    }

    // 5. MAKEUP ("Chuyên Viên Trang Điểm" — 8s brushing blush & lipstick!)
    if (salonServicePhase === 'makeup_active') {
      g.position.set(station.staffLocalX, 0, station.staffLocalZ);
      g.rotation.set(0, Math.atan2(station.localX - station.staffLocalX, station.localZ - station.staffLocalZ), 0);
      if (makeupToolsRef.current) {
        makeupToolsRef.current.visible = true;
        makeupToolsRef.current.position.set(0.14 + Math.sin(t * 5.5) * 0.04, 1.12 + Math.cos(t * 4.8) * 0.04, 0.34);
      }
      if (rig.torso) rig.torso.rotation.x = 0.12;
      if (rig.leftArm) rig.leftArm.rotation.x = -0.74;
      if (rig.rightArm) rig.rightArm.rotation.x = -0.96 + Math.sin(t * 5.5) * 0.12;
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.78;
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.62;
      if (elapsedSec >= 8.0) {
        completeOnce('makeup_done');
      }
      return;
    }

    // 6. MANICURE ("KTV Nail Bảo Trâm" — seated across marble table painting fingernails!)
    if (salonServicePhase === 'manicure_active') {
      g.position.set(station.staffLocalX, 0.06, station.staffLocalZ);
      g.rotation.set(0, station.staffFacingYaw, 0);
      if (nailToolsRef.current) {
        nailToolsRef.current.visible = true;
        nailToolsRef.current.position.set(0.10 + Math.sin(t * 6.2) * 0.04, 0.86, 0.42);
      }
      if (rig.torso) rig.torso.rotation.x = 0.18;
      if (rig.leftArm) rig.leftArm.rotation.x = -0.76;
      if (rig.rightArm) rig.rightArm.rotation.x = -0.84 + Math.sin(t * 6.2) * 0.12;
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.62;
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.68;
      if (elapsedSec >= 8.0) {
        completeOnce('manicure_done');
      }
      return;
    }

    // 7. PEDICURE ("KTV Móng Chân Thảo Nguyên" — sits DOWN LOW ON THE FLOOR CUSHION doing pedicure on elevated player's feet!)
    if (salonServicePhase === 'pedicure_active') {
      g.position.set(station.staffLocalX, 0, station.staffLocalZ);
      g.rotation.set(0, station.staffFacingYaw, 0);
      if (nailToolsRef.current) {
        nailToolsRef.current.visible = true;
        nailToolsRef.current.position.set(0.10 + Math.sin(t * 5.8) * 0.04, 0.56, 0.36);
      }
      if (rig.torso) rig.torso.rotation.x = 0.16;
      if (rig.head) rig.head.rotation.x = -0.18; // Looking slightly up toward elevated feet!
      if (rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
        // Crossed/tucked low floor-cushion sitting legs so feet stay flush above floor!
        rig.leftLeg.rotation.x = -1.42;
        rig.rightLeg.rotation.x = -1.42;
        rig.leftCalf.rotation.x = 1.95;
        rig.rightCalf.rotation.x = 1.95;
      }
      if (rig.leftArm) rig.leftArm.rotation.x = -0.86;
      if (rig.rightArm) rig.rightArm.rotation.x = -0.94 + Math.sin(t * 5.8) * 0.14;
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.58;
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.62;
      if (elapsedSec >= 8.0) {
        completeOnce('pedicure_done');
      }
      return;
    }

    // Idle / Browsing Consultation Pose right beside the player's station!
    g.position.set(station.staffLocalX, 0, station.staffLocalZ);
    g.rotation.set(0, station.staffFacingYaw, 0);
    if (station.kind === 'pedicure' && rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
      rig.leftLeg.rotation.x = -1.42;
      rig.rightLeg.rotation.x = -1.42;
      rig.leftCalf.rotation.x = 1.95;
      rig.rightCalf.rotation.x = 1.95;
    }
    const staffDriftL = Math.sin(t * 0.45 + 0.6) * 0.045;
    const staffDriftR = Math.cos(t * 0.39 + 1.8) * 0.045;
    if (rig.torso) rig.torso.rotation.x = 0.04 + Math.sin(t * 1.1) * 0.018;
    if (rig.head) rig.head.rotation.y = Math.sin(t * 0.75) * 0.14;
    const isManiStaff = station.kind === 'manicure';
    if (rig.leftArm) rig.leftArm.rotation.x = (isManiStaff ? -0.80 : -0.46) + staffDriftL;
    if (rig.rightArm) rig.rightArm.rotation.x = (isManiStaff ? -0.82 : -0.52) + staffDriftR;
    if (rig.leftForearm) rig.leftForearm.rotation.x = (isManiStaff ? -0.98 : -0.78) + staffDriftR * 0.5;
    if (rig.rightForearm) rig.rightForearm.rotation.x = (isManiStaff ? -0.98 : -0.82) + staffDriftL * 0.5;
  });

  if (!station) return null;

  const isHaircutActive = salonServicePhase === 'haircut_active';
  const dyeColor = salonAppliedHairColor ?? '#8b63b8';
  const nailColor =
    station.kind === 'pedicure'
      ? salonAppliedPedicureColor ?? '#9f1239'
      : salonAppliedManicureColor ?? '#be123c';
  const staffSeatHeight =
    station.kind === 'pedicure' ? 0.12 : station.kind === 'shampoo' ? 0.505 : 0.56;

  return (
    <group ref={staffGroupRef} name="active-salon-service-staff">
      <ChibiAvatar
        palette={palette}
        pose={staffMeta.pose}
        seatHeight={staffSeatHeight}
        seatedAtTable={station.kind === 'manicure'}
        isStaff
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />

      {/* Floating Specialist Role Label (hidden in Mirror/Character view) */}
      {!isCharacterView && !isMirrorMode && !isInCar && (
        <Billboard position={[0, staffMeta.pose === 'seated' ? 1.56 : 1.88, 0]}>
          <Text fontSize={0.095} fontWeight={800} color="#fef3c7" anchorX="center" anchorY="middle">
            {staffMeta.name}
          </Text>
        </Billboard>
      )}

      {/* 1. GLEAMING GOLDEN SCISSORS + COMB (Thợ Tay Kéo Vàng during Haircut!) */}
      {isHaircutActive && (
        <group position={[0.16, 1.16, 0.34]} rotation={[0.25, 0, 0]}>
          {/* Blade A */}
          <mesh ref={scissorBladeARef} position={[0, 0.05, 0]}>
            <boxGeometry args={[0.014, 0.18, 0.008]} />
            <meshStandardMaterial color="#facc15" metalness={0.95} roughness={0.14} />
          </mesh>
          {/* Blade B */}
          <mesh ref={scissorBladeBRef} position={[0, 0.05, 0.006]}>
            <boxGeometry args={[0.014, 0.18, 0.008]} />
            <meshStandardMaterial color="#eab308" metalness={0.95} roughness={0.14} />
          </mesh>
          {/* Golden finger rings */}
          <mesh position={[-0.022, -0.055, 0]}>
            <torusGeometry args={[0.018, 0.005, 8, 16]} />
            <meshStandardMaterial color="#f5d07a" metalness={0.94} roughness={0.16} />
          </mesh>
          <mesh position={[0.022, -0.055, 0]}>
            <torusGeometry args={[0.018, 0.005, 8, 16]} />
            <meshStandardMaterial color="#f5d07a" metalness={0.94} roughness={0.16} />
          </mesh>
          {/* Pro styling comb in left hand */}
          <mesh position={[-0.30, -0.02, -0.02]} rotation={[0, 0, 0.45]}>
            <boxGeometry args={[0.16, 0.032, 0.008]} />
            <meshStandardMaterial color="#1e293b" roughness={0.32} />
          </mesh>
        </group>
      )}

      {/* 2. HAIR DYE MIXING BOWL & TINT BRUSH */}
      <group ref={dyeBrushGroupRef} visible={false}>
        {/* Mixing bowl held in left hand */}
        <mesh position={[-0.28, -0.06, -0.04]}>
          <cylinderGeometry args={[0.075, 0.055, 0.065, 16]} />
          <meshStandardMaterial color="#1f2937" roughness={0.36} />
        </mesh>
        <mesh position={[-0.28, -0.028, -0.04]}>
          <cylinderGeometry args={[0.065, 0.065, 0.015, 16]} />
          <meshStandardMaterial color={dyeColor} roughness={0.22} />
        </mesh>
        {/* Dye tinting brush in right hand */}
        <mesh rotation={[0.45, 0, 0]}>
          <boxGeometry args={[0.024, 0.19, 0.014]} />
          <meshStandardMaterial color="#111827" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.095, 0.042]}>
          <boxGeometry args={[0.042, 0.048, 0.016]} />
          <meshStandardMaterial color={dyeColor} roughness={0.35} />
        </mesh>
      </group>

      {/* 3. SHAMPOO ROOM: HANDHELD SPRAYER + SHIMMERING WATER SPRAY + AMBER OIL BOTTLE + FACIAL MASSAGE SHIMMER */}
      <group ref={waterSprayRef} visible={false}>
        {/* Chrome handheld shower sprayer head */}
        <mesh rotation={[0.6, 0, 0]}>
          <cylinderGeometry args={[0.028, 0.016, 0.14, 12]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.12} />
        </mesh>
        {/* Translucent water spray fan cone falling onto player's hair */}
        <mesh position={[0, -0.14, 0.08]} rotation={[0.35, 0, 0]}>
          <coneGeometry args={[0.11, 0.28, 14, 1, true]} />
          <meshPhysicalMaterial
            color="#bae6fd"
            transparent
            opacity={0.44}
            roughness={0.08}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {/* Sparkling water droplets */}
        {([-0.04, 0, 0.04, -0.02, 0.03] as const).map((dx, di) => (
          <mesh key={`drop-${di}`} position={[dx, -0.08 - di * 0.04, 0.06 + (di % 2) * 0.03]}>
            <sphereGeometry args={[0.012, 8, 8]} />
            <meshStandardMaterial color="#e0f2fe" emissive="#7dd3fc" emissiveIntensity={0.7} transparent opacity={0.8} />
          </mesh>
        ))}
      </group>

      {/* Amber Essential Facial Massage Oil Bottle */}
      <group ref={oilBottleRef} visible={false}>
        <mesh>
          <cylinderGeometry args={[0.026, 0.028, 0.11, 12]} />
          <meshPhysicalMaterial color="#d97706" roughness={0.14} metalness={0.12} clearcoat={1.0} />
        </mesh>
        <mesh position={[0, 0.068, 0]}>
          <cylinderGeometry args={[0.012, 0.015, 0.032, 10]} />
          <meshStandardMaterial color="#f5d07a" metalness={0.85} roughness={0.18} />
        </mesh>
      </group>

      {/* Warm golden spa oil glow hovering gently above player's face during massage phase */}
      <mesh ref={facialGlowRef} position={[0, 0.90, 0.56]} visible={false}>
        <sphereGeometry args={[0.11, 14, 12]} />
        <meshStandardMaterial
          color="#fde68a"
          emissive="#fbbf24"
          emissiveIntensity={0.65}
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>

      {/* 4. BLOW-DRYER (Rose-Gold Dryer + Warm Air Streaks + Styling Brush) & PLUSH SALON TOWEL */}
      <group ref={blowDryGroupRef} visible={false}>
        {/* Rose-gold hairdryer barrel & handle */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.036, 0.042, 0.19, 14]} />
          <meshStandardMaterial color="#f472b6" metalness={0.62} roughness={0.22} />
        </mesh>
        <mesh position={[0, -0.08, -0.02]} rotation={[0.18, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.016, 0.14, 10]} />
          <meshStandardMaterial color="#1f2937" roughness={0.35} />
        </mesh>
        {/* Glowing warm concentrator nozzle + airflow streaks */}
        <mesh position={[0, 0, 0.115]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.028, 0.034, 0.04, 12]} />
          <meshStandardMaterial color="#f97316" emissive="#fb923c" emissiveIntensity={1.2} />
        </mesh>
        <mesh position={[0, 0, 0.24]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.085, 0.22, 12, 1, true]} />
          <meshStandardMaterial
            color="#fef3c7"
            transparent
            opacity={0.32}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Soft Cream Folded Salon Towel ("lấy khăn lau tóc") */}
      <group ref={towelGroupRef} visible={false}>
        <mesh castShadow>
          <boxGeometry args={[0.34, 0.09, 0.22]} />
          <meshStandardMaterial color="#faf5eb" roughness={0.86} />
        </mesh>
        <mesh position={[0, 0.048, 0]}>
          <boxGeometry args={[0.35, 0.016, 0.04]} />
          <meshStandardMaterial color="#d4af37" roughness={0.5} />
        </mesh>
      </group>

      {/* 5. MAKEUP PALETTE & FLUFFY BLUSH BRUSH */}
      <group ref={makeupToolsRef} visible={false}>
        {/* Palette in left hand */}
        <mesh position={[-0.26, -0.04, 0]} rotation={[0.4, 0, 0]}>
          <boxGeometry args={[0.13, 0.014, 0.095]} />
          <meshStandardMaterial color="#1f2937" roughness={0.28} />
        </mesh>
        <mesh position={[-0.26, -0.032, 0]} rotation={[0.4, 0, 0]}>
          <boxGeometry args={[0.105, 0.006, 0.072]} />
          <meshStandardMaterial color="#f472b6" roughness={0.45} />
        </mesh>
        {/* Gold makeup brush in right hand */}
        <mesh rotation={[0.6, 0, 0]}>
          <cylinderGeometry args={[0.008, 0.006, 0.16, 8]} />
          <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.078, 0.05]}>
          <sphereGeometry args={[0.022, 10, 8]} />
          <meshStandardMaterial color="#fbcfe8" roughness={0.78} />
        </mesh>
      </group>

      {/* 6. MANICURE & PEDICURE NAIL POLISH BOTTLE + FINE BRUSH */}
      <group ref={nailToolsRef} visible={false}>
        <mesh position={[-0.20, -0.02, 0]}>
          <cylinderGeometry args={[0.022, 0.024, 0.068, 10]} />
          <meshStandardMaterial color={nailColor} roughness={0.14} metalness={0.18} />
        </mesh>
        <mesh rotation={[0.75, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.005, 0.12, 8]} />
          <meshStandardMaterial color="#111827" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.045, 0.048]}>
          <sphereGeometry args={[0.012, 8, 8]} />
          <meshStandardMaterial color={nailColor} roughness={0.12} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Renders subtle golden floor guide rings around Shampoo Beds, Blow-Dry Chairs, or Dye Chairs
 * whenever the player taps "Gội đầu", "Sấy tóc", or "Nhuộm tóc" to navigate to the next zone.
 */
function GuidedZoneFloorMarkers() {
  const guidedZone = useGameStore((s) => s.salonGuidedZone);
  const chasedIds = useGameStore((s) => s.chasedSalonStationIds);
  const hideGuides = useGameStore((s) => s.isMirrorMode || s.carBoardingState !== 'outside');
  if (!guidedZone || hideGuides) return null;

  const targetKind =
    guidedZone === 'shampoo' ? 'shampoo' : guidedZone === 'blowdry' ? 'blowdry' : 'dye';
  const stations = SALON_STATIONS.filter((s) => s.kind === targetKind);

  return (
    <group name="salon-guided-zone-markers">
      {stations.map((st) => {
        const isOccupied = st.initiallyOccupiedByNpc && !chasedIds.includes(st.id);
        const ringColor = isOccupied ? '#ef4444' : '#f59e0b';
        return (
          <group key={`guide-${st.id}`} position={[st.localX, 0.028, st.localZ]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.58, 0.70, 28]} />
              <meshBasicMaterial color={ringColor} transparent opacity={0.85} />
            </mesh>
            <Billboard position={[0, st.pose === 'lying' ? 1.38 : 1.52, 0]}>
              <Text
                fontSize={0.13}
                fontWeight={800}
                color={isOccupied ? '#fecaca' : '#fef3c7'}
                anchorX="center"
                anchorY="middle"
              >
                {isOccupied
                  ? 'KHÁCH ĐANG CHIẾM · ĐÁNH!'
                  : st.pose === 'lying'
                    ? 'GIƯỜNG TRỐNG · BẤM NẰM'
                    : 'GHẾ TRỐNG · BẤM NGỒI'}
              </Text>
            </Billboard>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Complete Interactive Salon Layer mounted inside BeautySalonInterior:
 * - All 7 occupied NPC customers (can be fought/chased off with "Đánh"!)
 * - Active hands-on service specialist NPC & 3D tools/VFX
 * - Guided zone floor indicators when transitioning Haircut -> Shampoo -> Blow-Dry / Dye
 */
export function BeautySalonInteractiveLayer() {
  const occupiedStations = useMemo(
    () => SALON_STATIONS.filter((s) => s.initiallyOccupiedByNpc && Boolean(s.npcConfig)),
    []
  );

  return (
    <group name="beauty-salon-interactive-layer">
      {occupiedStations.map((st) => (
        <InteractiveSalonCustomerNpc key={st.id} station={st} />
      ))}
      <ActiveSalonServiceStaff />
      <GuidedZoneFloorMarkers />
    </group>
  );
}
