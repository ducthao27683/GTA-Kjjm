import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import { getShopConfig, LIVE_NPC_COLLIDERS, resolveObstacleCollision } from './mallLayout';
import { computeNpcAgileCarDodge, liveCarState, resolveNpcAgainstCar } from './carState';
import type { NpcMetadata } from '../types/npc';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';

export const STAFF_INTERACT_RADIUS = 2.6;
const STAFF_INTERACT_RADIUS_SQ = STAFF_INTERACT_RADIUS * STAFF_INTERACT_RADIUS;
const ACTIVE_ANIM_RADIUS_SQ = 11.0 * 11.0;

type StaffIdleActivity =
  | 'laptop_check'
  | 'boutique_poise_l'
  | 'boutique_poise_r'
  | 'scan_shop';

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function StaffMemberInstance({ npc, index }: { npc: NpcMetadata; index: number }) {
  const groupRef = useRef<THREE.Group>(null);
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
  const lastFarUpdateRef = useRef(0);

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: npc.seed,
        role: 'staff',
        shopId: npc.shopId,
        hairStyle: npc.hairStyle
      }),
    [npc.seed, npc.shopId, npc.hairStyle]
  );

  const exprTextures = useChibiExpressionTextures(palette);

  const animRef = useRef<{
    activity: StaffIdleActivity;
    nextActivityAt: number;
    wasInRadius: boolean;
    greetStartAt: number;
    appliedExpr: ChibiExpression;
    nextBlinkAt: number;
    blinkUntil: number;
    x: number;
    z: number;
    rotY: number;
    walkCycle: number;
    panicUntil: number;
    panicAngleOffset: number;
    lastScreamAt: number;
  }>({
    activity: index % 2 === 0 ? 'boutique_poise_l' : 'laptop_check',
    nextActivityAt: 2.5 + index * 1.1,
    wasInRadius: false,
    greetStartAt: -10,
    appliedExpr: 'neutral',
    nextBlinkAt: 1.8 + index * 0.7,
    blinkUntil: -1,
    x: npc.position[0],
    z: npc.position[2],
    rotY: npc.rotationY,
    walkCycle: index * 1.5,
    panicUntil: -1,
    panicAngleOffset: (index % 2 === 0 ? 1 : -1) * 0.55,
    lastScreamAt: -10
  });

  const activeDialogNpcId = useGameStore((s) => s.activeNpcDialog?.id ?? null);
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside');
  const setActiveNpcDialog = useGameStore((s) => s.setActiveNpcDialog);

  const shopConfig = useMemo(() => getShopConfig(npc.shopId), [npc.shopId]);

  const laptopDirectionInfo = useMemo(() => {
    const [cx, , cz] = shopConfig.counterPosition;
    const [nx, , nz] = npc.position;
    const worldAngleToCounter = Math.atan2(cx - nx, cz - nz);
    const relYaw = normalizeAngle(worldAngleToCounter - npc.rotationY);
    const isLaptopOnLeft = relYaw >= 0;
    return { relYaw, isLaptopOnLeft };
  }, [shopConfig.counterPosition, npc.position, npc.rotationY]);

  const phaseOffset = index * 1.85;

  useEffect(() => {
    LIVE_NPC_COLLIDERS.set(npc.id, {
      x: npc.position[0],
      z: npc.position[2],
      radius: 0.31,
      isStaff: true
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete(npc.id);
    };
  }, [npc.id, npc.position]);

  useFrame((state, rawDelta) => {
    const grp = groupRef.current;
    const rig = rigRefs.current;
    if (!grp || !rig.torso || !rig.head) return;

    const t = state.clock.elapsedTime;
    const store = useGameStore.getState();
    const isCarSeated = store.carBoardingState !== 'outside';
    const [px, , pz] = store.playerPosition;
    const [homeX, , homeZ] = npc.position;
    const anim = animRef.current;

    const dx = px - anim.x;
    const dz = pz - anim.z;
    const distSq = dx * dx + dz * dz;

    const carDist = Math.hypot(liveCarState.x - anim.x, liveCarState.z - anim.z);
    const absCarSpeed = Math.abs(liveCarState.speed);
    const carDanger =
      carDist < 6.8 ||
      (carDist < 9.2 && (absCarSpeed > 0.45 || liveCarState.hornActive || t - liveCarState.lastCrowdPanicAt < 3.6));

    if (distSq > ACTIVE_ANIM_RADIUS_SQ && !carDanger && t >= anim.panicUntil) {
      if (t - lastFarUpdateRef.current < 0.16) return;
      lastFarUpdateRef.current = t;
    }

    const dt = Math.min(rawDelta, 0.06);
    const prevX = anim.x;
    const prevZ = anim.z;

    // 0. Guaranteed agile car evasion ("Xe không thể đâm, cán lên người vì người NPC sẽ luôn né được")
    const staffDodge = computeNpcAgileCarDodge(
      anim.x,
      anim.z,
      0.31,
      anim.panicAngleOffset >= 0 ? 1 : -1,
      dt,
      resolveObstacleCollision
    );
    if (staffDodge.dodging) {
      anim.x = staffDodge.x;
      anim.z = staffDodge.z;
      anim.rotY += normalizeAngle(staffDodge.yaw - anim.rotY) * Math.min(1, dt * 14.0);
      anim.panicUntil = Math.max(anim.panicUntil, t + 2.4);
    }

    // Panic & flee away whenever the Hyundai Tucson enters/approaches their shop or crashes nearby!
    if (carDanger && (absCarSpeed > 0.25 || liveCarState.hornActive || carDist < 4.5 || t - liveCarState.lastCrowdPanicAt < 3.6)) {
      anim.panicUntil = Math.max(anim.panicUntil, t + 3.4);
    }

    const isPanicking = staffDodge.dodging || (t < anim.panicUntil && carDist < 11.5);
    let isReturningHome = false;

    if (isPanicking && !staffDodge.dodging) {
      if (t - anim.lastScreamAt > 2.8 && carDist < 9.5) {
        anim.lastScreamAt = t;
        soundManager.playCrowdPanicScream(false, index + Math.floor(t * 2));
      }
      const awayAngle = Math.atan2(anim.x - liveCarState.x, anim.z - liveCarState.z) + anim.panicAngleOffset;
      const fleeSpeed = 3.05;
      const [fx, fz] = resolveObstacleCollision(
        anim.x + Math.sin(awayAngle) * fleeSpeed * dt,
        anim.z + Math.cos(awayAngle) * fleeSpeed * dt,
        0.31
      );
      anim.x = fx;
      anim.z = fz;
      anim.rotY += normalizeAngle(awayAngle - anim.rotY) * Math.min(1, dt * 11.0);
    } else if (!isPanicking) {
      const homeDx = homeX - anim.x;
      const homeDz = homeZ - anim.z;
      const homeDist = Math.hypot(homeDx, homeDz);
      if (homeDist > 0.14 && carDist > 6.5) {
        isReturningHome = true;
        const step = Math.min(homeDist, 1.15 * dt);
        const [rx, rz] = resolveObstacleCollision(
          anim.x + (homeDx / homeDist) * step,
          anim.z + (homeDz / homeDist) * step,
          0.31
        );
        anim.x = rx;
        anim.z = rz;
        const retYaw = Math.atan2(homeDx, homeDz);
        anim.rotY += normalizeAngle(retYaw - anim.rotY) * Math.min(1, dt * 6.0);
      }
    }

    // Strict Solid Car Separation: staff can NEVER stand or walk inside the Hyundai Tucson!
    const [carSafeX, carSafeZ] = resolveNpcAgainstCar(anim.x, anim.z, 0.31);
    if (carSafeX !== anim.x || carSafeZ !== anim.z) {
      const [wallSafeX, wallSafeZ] = resolveObstacleCollision(carSafeX, carSafeZ, 0.31);
      anim.x = wallSafeX;
      anim.z = wallSafeZ;
    }

    const liveEntry = LIVE_NPC_COLLIDERS.get(npc.id);
    if (liveEntry) {
      liveEntry.x = anim.x;
      liveEntry.z = anim.z;
    }

    const moveSpeed = dt > 1e-4 ? Math.hypot(anim.x - prevX, anim.z - prevZ) / dt : 0;
    if (moveSpeed > 0.08) {
      anim.walkCycle += dt * (4.8 + moveSpeed * 3.4);
    }

    // Staff NEVER greet or interact when player is inside the car or while panicking!
    const inRadius = !isCarSeated && !isPanicking && !isReturningHome && distSq <= STAFF_INTERACT_RADIUS_SQ;

    if (inRadius && !anim.wasInRadius) {
      anim.greetStartAt = t;
    }
    anim.wasInRadius = inRadius;

    if (!inRadius && !isPanicking && !isReturningHome && t >= anim.nextActivityAt) {
      const pool: StaffIdleActivity[] = [
        'laptop_check',
        'boutique_poise_l',
        'boutique_poise_r',
        'scan_shop'
      ];
      const nextAct =
        pool[(pool.indexOf(anim.activity) + 1 + Math.floor(Math.random() * 2)) % pool.length];
      anim.activity = nextAct;
      anim.nextActivityAt = t + 4.0 + Math.random() * 2.4;
    }

    // 1. Turn toward player when nearby (on foot), or toward Cashier Bar Laptop
    if (!isPanicking && !isReturningHome) {
      let targetRotY = npc.rotationY;
      if (inRadius) {
        const angleToPlayer = Math.atan2(dx, dz);
        const clampedDelta = Math.max(
          -1.55,
          Math.min(1.55, normalizeAngle(angleToPlayer - npc.rotationY))
        );
        targetRotY = npc.rotationY + clampedDelta;
      } else if (anim.activity === 'laptop_check') {
        const laptopTurn = Math.max(-0.65, Math.min(0.65, laptopDirectionInfo.relYaw * 0.42));
        targetRotY = npc.rotationY + laptopTurn;
      }
      anim.rotY += normalizeAngle(targetRotY - anim.rotY) * Math.min(1, dt * 5.0);
    }
    grp.position.set(anim.x, isPanicking ? Math.abs(Math.sin(anim.walkCycle * 1.4)) * 0.036 : 0, anim.z);
    grp.rotation.y = anim.rotY;

    // 2. Bouncy Chibi Cartoon Kinematics
    const breathe = Math.sin(t * 2.4 + phaseOffset);
    const slowSway = Math.sin(t * 1.35 + phaseOffset);

    let torsoPitch = breathe * 0.02;
    let torsoYaw = 0;
    let torsoRoll = slowSway * 0.03;
    let headPitch = breathe * 0.018;
    let headYaw = 0;
    let headRoll = 0;

    let armPitchL = 0.04;
    let armRollL = 0.20;
    let elbowPitchL = -0.22;

    let armPitchR = 0.04;
    let armRollR = -0.20;
    let elbowPitchR = -0.22;

    let legPitchL = 0;
    let legPitchR = 0;
    let calfPitchL = 0;
    let calfPitchR = 0;

    if (isPanicking) {
      const s = Math.sin(anim.walkCycle * 1.4);
      const c = Math.cos(anim.walkCycle * 1.4);
      torsoPitch = 0.24;
      torsoYaw = -s * 0.14;
      torsoRoll = c * 0.08;
      headPitch = -0.08;
      headYaw = Math.sin(t * 9.0 + phaseOffset) * 0.25;
      armPitchL = -2.35 + s * 0.34;
      armRollL = 0.36;
      elbowPitchL = -0.75;
      armPitchR = -2.35 - s * 0.34;
      armRollR = -0.36;
      elbowPitchR = -0.75;
      legPitchL = s * 0.66;
      legPitchR = -s * 0.66;
      calfPitchL = Math.max(0, -c) * 0.88 + 0.12;
      calfPitchR = Math.max(0, c) * 0.88 + 0.12;
    } else if (isReturningHome) {
      const s = Math.sin(anim.walkCycle);
      const c = Math.cos(anim.walkCycle);
      legPitchL = s * 0.38;
      legPitchR = -s * 0.38;
      calfPitchL = Math.max(0, -c) * 0.52;
      calfPitchR = Math.max(0, c) * 0.52;
      armPitchL = -s * 0.28;
      armPitchR = s * 0.28;
    } else if (inRadius) {
      const sinceGreet = t - anim.greetStartAt;
      const welcomeBow =
        sinceGreet < 1.2 ? Math.sin(Math.min(1, sinceGreet / 1.2) * Math.PI) * 0.16 : 0;
      torsoPitch = welcomeBow + breathe * 0.02;
      torsoRoll = 0.045 * Math.sin(t * 1.6 + phaseOffset);

      headPitch = welcomeBow * 0.4 - 0.04 + Math.sin(t * 2.4) * 0.025;
      headRoll = 0.08 * Math.sin(t * 1.6 + phaseOffset);
      headYaw = Math.sin(t * 1.1) * 0.05;

      // Enthusiastic Chibi right-hand wave!
      const wave = Math.sin(t * 5.2);
      armPitchR = -0.78;
      armRollR = -0.58 + 0.22 * wave;
      elbowPitchR = -1.05 + 0.18 * wave;

      armPitchL = -0.16;
      armRollL = 0.14;
      elbowPitchL = -0.52;

      const stepSide = Math.sin(t * 1.6 + phaseOffset);
      legPitchL = stepSide > 0 ? -0.08 : 0;
      calfPitchL = stepSide > 0 ? 0.16 : 0;
      legPitchR = stepSide < 0 ? -0.08 : 0;
      calfPitchR = stepSide < 0 ? 0.16 : 0;
    } else {
      switch (anim.activity) {
        case 'laptop_check': {
          const s = laptopDirectionInfo.isLaptopOnLeft ? 1 : -1;
          torsoYaw = 0.10 * s;
          torsoPitch = 0.06;
          headYaw = 0.18 * s + Math.sin(t * 1.8) * 0.04;
          headPitch = 0.14;
          headRoll = 0.05 * s;
          if (laptopDirectionInfo.isLaptopOnLeft) {
            armPitchL = -0.45;
            armRollL = 0.10;
            elbowPitchL = -0.82 + Math.sin(t * 6.0) * 0.08;
          } else {
            armPitchR = -0.45;
            armRollR = -0.10;
            elbowPitchR = -0.82 + Math.sin(t * 6.0) * 0.08;
          }
          break;
        }
        case 'boutique_poise_l': {
          torsoRoll = -0.04;
          headYaw = slowSway * 0.14;
          headRoll = -0.06;
          armPitchL = -0.18;
          armRollL = 0.10;
          elbowPitchL = -0.55;
          armPitchR = -0.18;
          armRollR = -0.10;
          elbowPitchR = -0.55;
          legPitchR = -0.10;
          calfPitchR = 0.20;
          break;
        }
        case 'boutique_poise_r': {
          torsoRoll = 0.04;
          headYaw = -slowSway * 0.14;
          headRoll = 0.06;
          armPitchL = 0.06 * slowSway;
          armPitchR = -0.16;
          elbowPitchR = -0.48;
          legPitchL = -0.10;
          calfPitchL = 0.20;
          break;
        }
        case 'scan_shop': {
          const bounce = Math.sin(t * 1.9 + phaseOffset);
          torsoYaw = Math.sin(t * 0.9 + phaseOffset) * 0.10;
          headYaw = Math.sin(t * 0.9 + phaseOffset) * 0.22;
          headRoll = Math.cos(t * 0.9 + phaseOffset) * 0.07;
          legPitchL = -0.06 * Math.max(0, bounce);
          calfPitchL = 0.12 * Math.max(0, bounce);
          legPitchR = -0.06 * Math.max(0, -bounce);
          calfPitchR = 0.12 * Math.max(0, -bounce);
          break;
        }
      }
    }

    const k = 6.5;
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, torsoPitch, k, dt);
    rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, torsoYaw, k, dt);
    rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, torsoRoll, k, dt);

    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headPitch, k, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headYaw, k, dt);
    rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, headRoll, k, dt);

    if (rig.leftArm) {
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, armPitchL, k, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, armRollL, k, dt);
    }
    if (rig.leftForearm) {
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, elbowPitchL, k, dt);
    }
    if (rig.rightArm) {
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, armPitchR, k, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, armRollR, k, dt);
    }
    if (rig.rightForearm) {
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, elbowPitchR, k, dt);
    }
    if (rig.leftLeg && rig.leftCalf) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, legPitchL, k, dt);
      rig.leftCalf.rotation.x = THREE.MathUtils.damp(rig.leftCalf.rotation.x, calfPitchL, k, dt);
    }
    if (rig.rightLeg && rig.rightCalf) {
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, legPitchR, k, dt);
      rig.rightCalf.rotation.x = THREE.MathUtils.damp(rig.rightCalf.rotation.x, calfPitchR, k, dt);
    }

    // 3. Cute Chibi Cartoon Expression & Blink Switching
    if (rig.faceMat) {
      if (t >= anim.nextBlinkAt) {
        anim.blinkUntil = t + 0.15;
        anim.nextBlinkAt = t + 2.6 + Math.random() * 2.4;
      }

      let desiredExpr: ChibiExpression = 'neutral';
      if (isPanicking) {
        desiredExpr = 'surprised';
      } else if (t < anim.blinkUntil) {
        desiredExpr = 'blink';
      } else if (activeDialogNpcId === npc.id) {
        desiredExpr = Math.sin(t * 0.8 + phaseOffset) > 0.35 ? 'happy' : 'smile';
      } else if (inRadius) {
        desiredExpr = t - anim.greetStartAt < 0.7 ? 'surprised' : 'smile';
      } else if (anim.activity === 'laptop_check') {
        desiredExpr = 'thinking';
      } else if (anim.activity === 'boutique_poise_l') {
        desiredExpr = 'smile';
      }

      if (desiredExpr !== anim.appliedExpr) {
        anim.appliedExpr = desiredExpr;
        rig.faceMat.map = exprTextures[desiredExpr];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  const showStaffLabel = !isCharacterView && !isMirrorMode && !isInCar;

  return (
    <group
      ref={groupRef}
      name={`shop-staff-${npc.id}`}
      position={npc.position}
      rotation={[0, npc.rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        const store = useGameStore.getState();
        if (store.carBoardingState !== 'outside') return;
        soundManager.speakFemaleStaffGreeting(npc.name, npc.greeting);
        store.setNearbyNpc(npc);
        store.setActiveNpcDialog(npc);
      }}
    >
      <ChibiAvatar
        palette={palette}
        pose="standing"
        isStaff
        initialTexture={exprTextures.neutral}
        rigRefs={rigRefs}
      />

      {/* Clean floating label above the realistic sales staff NPC head ("Chữ trên đỉnh đầu không có viền đen") */}
      {showStaffLabel && (
        <Billboard position={[0, 1.82, 0]}>
          <Text
            fontSize={0.115}
            fontWeight={700}
            color="#ffffff"
            outlineWidth={0}
            anchorX="center"
            anchorY="middle"
            onClick={(e) => {
              e.stopPropagation();
              if (useGameStore.getState().carBoardingState !== 'outside') return;
              soundManager.speakFemaleStaffGreeting(npc.name, npc.greeting);
              setActiveNpcDialog(npc);
            }}
          >
            {npc.shopId === 'accessories' ? 'Pha chế' : 'Bán hàng'}
          </Text>
        </Billboard>
      )}
    </group>
  );
}

export function ShopStaffNpc() {
  const npcs = useGameStore((s) => s.npcs);
  const staffNpcs = useMemo(() => npcs.filter((n) => n.role === 'staff'), [npcs]);
  const lastCheckRef = useRef(0);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - lastCheckRef.current < 0.08) return;
    lastCheckRef.current = t;

    const store = useGameStore.getState();
    if (!store.npcs.length) return;

    // While seated/boarding/exiting the car, staff NEVER talk to the car or trigger nearbyNpc!
    if (store.carBoardingState !== 'outside') {
      if (store.nearbyNpc !== null) store.setNearbyNpc(null);
      if (store.activeNpcDialog !== null) store.setActiveNpcDialog(null);
      return;
    }

    const [px, , pz] = store.playerPosition;
    let closestStaff: NpcMetadata | null = null;
    let bestDistSq = STAFF_INTERACT_RADIUS_SQ;

    for (const npc of store.npcs) {
      if (npc.role !== 'staff') continue;
      const liveCollider = LIVE_NPC_COLLIDERS.get(npc.id);
      const nx = liveCollider ? liveCollider.x : npc.position[0];
      const nz = liveCollider ? liveCollider.z : npc.position[2];
      const dx = px - nx;
      const dz = pz - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 <= bestDistSq) {
        bestDistSq = d2;
        closestStaff = npc;
      }
    }

    if (closestStaff?.id !== store.nearbyNpc?.id) {
      store.setNearbyNpc(closestStaff);
    }
  });

  if (!staffNpcs.length) return null;

  return (
    <group name="aeonShopStaffNpcs">
      {staffNpcs.map((npc, idx) => (
        <StaffMemberInstance key={npc.id} npc={npc} index={idx} />
      ))}
    </group>
  );
}
