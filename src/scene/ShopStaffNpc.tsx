import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import {
  detectShopAtPosition,
  getShopConfig,
  isNpcSuppressedAt,
  LIVE_NPC_COLLIDERS,
  resolveObstacleCollision
} from './mallLayout';
import { computeNpcAgileCarDodge, liveCarState, resolveNpcAgainstCar } from './carState';
import {
  liveCombatBus,
  pickRandomGroundPose,
  computeNpcGroundPose,
  type NpcGroundPose
} from './combatState';
import type { NpcMetadata } from '../types/npc';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import {
  getSharedFeatheredGaussianGlowTexture,
  sampleMallLampShadowAndLight
} from './MallCinematicShopLighting';

let sharedStaffShadowTex: THREE.CanvasTexture | null = null;
function getSharedStaffShadowTexture(): THREE.CanvasTexture {
  if (sharedStaffShadowTex) return sharedStaffShadowTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const g = ctx.createRadialGradient(half, half, 1.5, half, half, half);
    g.addColorStop(0.0, 'rgba(10, 12, 20, 0.78)');
    g.addColorStop(0.45, 'rgba(12, 15, 24, 0.36)');
    g.addColorStop(0.80, 'rgba(14, 18, 28, 0.08)');
    g.addColorStop(1.0, 'rgba(14, 18, 28, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  sharedStaffShadowTex = tex;
  void getSharedFeatheredGaussianGlowTexture;
  return tex;
}

export const STAFF_INTERACT_RADIUS = 2.4;
const STAFF_INTERACT_RADIUS_SQ = STAFF_INTERACT_RADIUS * STAFF_INTERACT_RADIUS;
const ACTIVE_ANIM_RADIUS_SQ = 11.0 * 11.0;

type StaffIdleActivity =
  | 'laptop_check'
  | 'boutique_poise_l'
  | 'boutique_poise_r'
  | 'scan_shop'
  | 'shop_patrol';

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
    robberyHitCount: number;
    robberyPhase: 'none' | 'stagger' | 'kneel_collapse' | 'stagger_fall_still';
    robberyPhaseStart: number;
    robberyPhaseEnd: number;
    knockVx: number;
    knockVz: number;
    staggerDir: number;
    fallSoundPlayed: boolean;
    groundPose: NpcGroundPose;
    patrolTargetX: number;
    patrolTargetZ: number;
    patrolStepIdx: number;
  }>({
    activity: index % 2 === 0 ? 'shop_patrol' : 'boutique_poise_l',
    nextActivityAt: 3.0 + index * 0.9,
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
    lastScreamAt: -10,
    robberyHitCount: 0,
    robberyPhase: 'none',
    robberyPhaseStart: 0,
    robberyPhaseEnd: 0,
    knockVx: 0,
    knockVz: 0,
    staggerDir: 1,
    fallSoundPlayed: false,
    groundPose: 'hold_head',
    patrolTargetX: npc.position[0],
    patrolTargetZ: npc.position[2],
    patrolStepIdx: index % 3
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
    // When this pooled staff slot migrates from a previously visited shop to a new shop,
    // cleanly re-anchor its transform, collider, animation state & neutral facial texture.
    const a = animRef.current;
    a.x = npc.position[0];
    a.z = npc.position[2];
    a.rotY = npc.rotationY;
    a.wasInRadius = false;
    a.greetStartAt = -10;
    a.appliedExpr = 'neutral';
    a.panicUntil = -1;
    a.robberyHitCount = 0;
    a.robberyPhase = 'none';
    a.knockVx = 0;
    a.knockVz = 0;
    a.fallSoundPlayed = false;

    if (groupRef.current) {
      groupRef.current.position.set(npc.position[0], npc.position[1], npc.position[2]);
      groupRef.current.rotation.set(0, npc.rotationY, 0);
    }
    if (rigRefs.current.faceMat) {
      rigRefs.current.faceMat.map = exprTextures.neutral;
      rigRefs.current.faceMat.needsUpdate = true;
    }

    LIVE_NPC_COLLIDERS.set(npc.id, {
      x: npc.position[0],
      z: npc.position[2],
      radius: 0.31,
      isStaff: true
    });
    return () => {
      // Restore home collider coordinates when slot migrates away so shop collision stays intact
      LIVE_NPC_COLLIDERS.set(npc.id, {
        x: npc.position[0],
        z: npc.position[2],
        radius: 0.31,
        isStaff: true
      });
    };
  }, [npc.id, npc.position, npc.rotationY, exprTextures]);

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

    if (isNpcSuppressedAt(anim.x, anim.z, npc.shopId)) {
      if (grp.visible) grp.visible = false;
      LIVE_NPC_COLLIDERS.delete(npc.id);
      return;
    }
    if (!grp.visible) {
      grp.visible = true;
      LIVE_NPC_COLLIDERS.set(npc.id, {
        x: anim.x,
        z: anim.z,
        radius: 0.31,
        isStaff: true
      });
    }

    const dx = px - anim.x;
    const dz = pz - anim.z;
    const distSq = dx * dx + dz * dz;

    const carDist = Math.hypot(liveCarState.x - anim.x, liveCarState.z - anim.z);
    const absCarSpeed = Math.abs(liveCarState.speed);
    const carDanger =
      carDist < 8.4 ||
      (carDist < 12.2 && (absCarSpeed > 0.30 || liveCarState.hornActive || t - liveCarState.lastCrowdPanicAt < 3.8));

    const isShopliftShop = store.shopliftAlarmShopId === npc.shopId && store.shopliftPhase !== 'none';
    const isThisRobberyDowned =
      anim.robberyPhase === 'kneel_collapse' || anim.robberyPhase === 'stagger_fall_still';

    if (
      distSq > ACTIVE_ANIM_RADIUS_SQ &&
      !carDanger &&
      t >= anim.panicUntil &&
      !isShopliftShop &&
      !isThisRobberyDowned
    ) {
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
      anim.panicUntil = Math.max(anim.panicUntil, t + 2.8);
    }

    // Panic & flee away whenever the Hyundai Tucson enters/approaches their shop or crashes nearby!
    if (carDanger && (absCarSpeed > 0.20 || liveCarState.hornActive || carDist < 5.5 || t - liveCarState.lastCrowdPanicAt < 3.8)) {
      anim.panicUntil = Math.max(anim.panicUntil, t + 3.6);
    }

    const isPanicking = staffDodge.dodging || (t < anim.panicUntil && carDist < 13.5);
    let isReturningHome = false;
    const nowMs = performance.now();
    const distToPlayer = Math.sqrt(distSq);

    // =========================================================================
    // SHOPLIFTING ALARM CHASE, TWO-HAND BAG GRAB & ROBBERY FIGHT ("Trả" / "Cướp")
    // =========================================================================
    const isStillFallingRobbery =
      (anim.robberyPhase === 'kneel_collapse' && t - anim.robberyPhaseStart < 3.05) ||
      (anim.robberyPhase === 'stagger_fall_still' && t - anim.robberyPhaseStart < 1.15);

    const activeShopliftChaser =
      isShopliftShop &&
      !isPanicking &&
      (!isThisRobberyDowned || isStillFallingRobbery) &&
      (store.shopliftStaffNpcId === null || store.shopliftStaffNpcId === npc.id);

    if (activeShopliftChaser && store.shopliftPhase === 'robbery_fight') {
      // Keep combat buttons visible until staff actually falls down onto the floor!
      if (liveCombatBus.activeNpcId === null || liveCombatBus.activeNpcId === npc.id) {
        liveCombatBus.activeNpcId = npc.id;
        liveCombatBus.targetX = anim.x;
        liveCombatBus.targetZ = anim.z;
        if (store.activeAngryNpcId !== npc.id) {
          store.setActiveAngryNpcId(npc.id);
        }
      }

      if (
        !isThisRobberyDowned &&
        liveCombatBus.attackSeq > liveCombatBus.consumedImpactSeq &&
        liveCombatBus.attackMove !== null &&
        nowMs - liveCombatBus.attackStartedAtMs >= 135 &&
        nowMs - liveCombatBus.attackStartedAtMs <= 460 &&
        (liveCombatBus.attackTargetNpcId === npc.id || liveCombatBus.activeNpcId === npc.id) &&
        distToPlayer < 3.45
      ) {
        liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
        const move = liveCombatBus.attackMove;
        anim.robberyHitCount += 1;
        anim.staggerDir = anim.robberyHitCount % 2 === 0 ? 1 : -1;
        const awayX = distToPlayer > 0.001 ? -dx / distToPlayer : 0;
        const awayZ = distToPlayer > 0.001 ? -dz / distToPlayer : 1;

        if (move === 'kick') soundManager.playKickHit();
        else if (move === 'slap') soundManager.playSlapHit();
        else if (move === 'knee') soundManager.playKneeStrike();
        else soundManager.playPunchHit();

        if (anim.robberyHitCount >= 2 || move === 'knee') {
          anim.robberyHitCount = 0;
          anim.fallSoundPlayed = false;
          anim.groundPose = pickRandomGroundPose(anim.groundPose);
          anim.knockVx = awayX * (move === 'knee' ? 1.5 : 3.5);
          anim.knockVz = awayZ * (move === 'knee' ? 1.5 : 3.5);
          anim.robberyPhase = move === 'knee' ? 'kneel_collapse' : 'stagger_fall_still';
          anim.robberyPhaseStart = t;
          anim.robberyPhaseEnd = t + 9.5;
          soundManager.playStaffSmallScream(2);
          soundManager.setShopAlarmSirenActive(false);
        } else {
          anim.knockVx = awayX * 2.8;
          anim.knockVz = awayZ * 2.8;
          anim.robberyPhase = 'stagger';
          anim.robberyPhaseStart = t;
          anim.robberyPhaseEnd = t + 1.15;
          soundManager.playStaffSmallScream(1);
        }
      }

      // Escaped far enough away from the shop (> 17.5m)
      if (Math.hypot(px - homeX, pz - homeZ) > 17.5) {
        soundManager.setShopAlarmSirenActive(false);
        if (liveCombatBus.activeNpcId === npc.id) liveCombatBus.activeNpcId = null;
        store.clearShopliftAlarm(true);
      }
    } else if (liveCombatBus.activeNpcId === npc.id) {
      liveCombatBus.activeNpcId = null;
      if (store.activeAngryNpcId === npc.id) {
        store.setActiveAngryNpcId(null);
      }
    }

    if (anim.robberyPhase === 'stagger' && t >= anim.robberyPhaseEnd) {
      anim.robberyPhase = 'none';
    } else if (isThisRobberyDowned) {
      if (anim.robberyPhase === 'kneel_collapse' && !anim.fallSoundPlayed && t - anim.robberyPhaseStart >= 3.05) {
        anim.fallSoundPlayed = true;
        soundManager.playFloorFall();
        if (liveCombatBus.activeNpcId === npc.id) liveCombatBus.activeNpcId = null;
        if (store.shopliftPhase === 'robbery_fight') store.clearShopliftAlarm(true);
      } else if (anim.robberyPhase === 'stagger_fall_still' && !anim.fallSoundPlayed && t - anim.robberyPhaseStart >= 1.15) {
        anim.fallSoundPlayed = true;
        soundManager.playFloorFall();
        if (liveCombatBus.activeNpcId === npc.id) liveCombatBus.activeNpcId = null;
        if (store.shopliftPhase === 'robbery_fight') store.clearShopliftAlarm(true);
      }
      if (t >= anim.robberyPhaseEnd) {
        anim.robberyPhase = 'none';
      }
    }

    if (Math.abs(anim.knockVx) > 0.02 || Math.abs(anim.knockVz) > 0.02) {
      const [kx, kz] = resolveObstacleCollision(anim.x + anim.knockVx * dt, anim.z + anim.knockVz * dt, 0.31);
      anim.x = kx;
      anim.z = kz;
      const damp = Math.exp(-5.0 * dt);
      anim.knockVx *= damp;
      anim.knockVz *= damp;
    } else if (activeShopliftChaser && anim.robberyPhase === 'none') {
      const toPlayerYaw = Math.atan2(dx, dz);
      anim.rotY += normalizeAngle(toPlayerYaw - anim.rotY) * Math.min(1, dt * 12.0);
      if (store.shopliftPhase === 'chasing') {
        if (distToPlayer <= 1.12) {
          store.setShopliftGrabbed(npc.id);
          soundManager.playShopStaffStopShout();
        } else {
          const chaseSpd = 3.85;
          const step = Math.min(distToPlayer - 0.85, chaseSpd * dt);
          const [cx, cz] = resolveObstacleCollision(
            anim.x + (dx / (distToPlayer || 1)) * step,
            anim.z + (dz / (distToPlayer || 1)) * step,
            0.29
          );
          anim.x = cx;
          anim.z = cz;
        }
      } else if (store.shopliftPhase === 'grabbed') {
        liveCombatBus.shopliftStaffX = anim.x;
        liveCombatBus.shopliftStaffZ = anim.z;
        // Stay right in front of the player's bags gripping with both hands!
        if (distToPlayer > 0.96) {
          const step = Math.min(distToPlayer - 0.86, 2.8 * dt);
          anim.x += (dx / (distToPlayer || 1)) * step;
          anim.z += (dz / (distToPlayer || 1)) * step;
        }
      } else if (store.shopliftPhase === 'robbery_fight') {
        if (distToPlayer > 1.05) {
          const fightSpd = 2.65;
          const step = Math.min(distToPlayer - 0.95, fightSpd * dt);
          const [fx, fz] = resolveObstacleCollision(
            anim.x + (dx / (distToPlayer || 1)) * step,
            anim.z + (dz / (distToPlayer || 1)) * step,
            0.29
          );
          anim.x = fx;
          anim.z = fz;
        }
      }
    } else if (isPanicking && !staffDodge.dodging) {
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
    } else if (!isPanicking && !isThisRobberyDowned) {
      const targetX = anim.activity === 'shop_patrol' ? anim.patrolTargetX : homeX;
      const targetZ = anim.activity === 'shop_patrol' ? anim.patrolTargetZ : homeZ;
      const goalDx = targetX - anim.x;
      const goalDz = targetZ - anim.z;
      const goalDist = Math.hypot(goalDx, goalDz);
      const isPatrolWalking = anim.activity === 'shop_patrol' && goalDist > 0.14 && distSq > 2.2 * 2.2;
      if (isPatrolWalking || (anim.activity !== 'shop_patrol' && goalDist > 0.14 && carDist > 6.5)) {
        isReturningHome = true;
        const walkSpd = isPatrolWalking ? 0.92 : 1.35;
        const step = Math.min(goalDist, walkSpd * dt);
        const [rx, rz] = resolveObstacleCollision(
          anim.x + (goalDx / (goalDist || 1)) * step,
          anim.z + (goalDz / (goalDist || 1)) * step,
          0.31
        );
        anim.x = rx;
        anim.z = rz;
        const walkYaw = Math.atan2(goalDx, goalDz);
        anim.rotY += normalizeAngle(walkYaw - anim.rotY) * Math.min(1, dt * 6.5);
      }
    }

    // Strict Solid Car Separation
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

    const inRadius =
      !isCarSeated &&
      !isPanicking &&
      !isReturningHome &&
      !activeShopliftChaser &&
      !isThisRobberyDowned &&
      distSq <= STAFF_INTERACT_RADIUS_SQ;

    if (inRadius && !anim.wasInRadius) {
      anim.greetStartAt = t;
    }
    anim.wasInRadius = inRadius;

    if (!inRadius && !isPanicking && !isReturningHome && !activeShopliftChaser && t >= anim.nextActivityAt) {
      const pool: StaffIdleActivity[] = [
        'shop_patrol',
        'boutique_poise_l',
        'shop_patrol',
        'laptop_check',
        'scan_shop',
        'boutique_poise_r'
      ];
      const nextAct = pool[(anim.patrolStepIdx + 1) % pool.length];
      anim.patrolStepIdx = (anim.patrolStepIdx + 1) % 12;
      anim.activity = nextAct;
      if (nextAct === 'shop_patrol') {
        // Pick a wider, lively local aisle waypoint strictly inside the shop's walkable bounds
        const fwdX = Math.sin(npc.rotationY);
        const fwdZ = Math.cos(npc.rotationY);
        const sideX = Math.cos(npc.rotationY);
        const sideZ = -Math.sin(npc.rotationY);
        const sideSign = anim.patrolStepIdx % 2 === 0 ? 1 : -1;
        const sideSpan = 1.35 + (anim.patrolStepIdx % 3) * 0.65;
        const fwdSpan = anim.patrolStepIdx % 3 === 1 ? 1.45 : 0.55;
        const rawTx = homeX + sideX * sideSign * sideSpan + fwdX * fwdSpan;
        const rawTz = homeZ + sideZ * sideSign * sideSpan + fwdZ * fwdSpan;
        const margin = 1.15;
        const clampedX = Math.max(
          shopConfig.bounds.minX + margin,
          Math.min(shopConfig.bounds.maxX - margin, rawTx)
        );
        const clampedZ = Math.max(
          shopConfig.bounds.minZ + margin,
          Math.min(shopConfig.bounds.maxZ - margin, rawTz)
        );
        const [safeTx, safeTz] = resolveObstacleCollision(clampedX, clampedZ, 0.34);
        anim.patrolTargetX = safeTx;
        anim.patrolTargetZ = safeTz;
        anim.nextActivityAt = t + 3.8 + Math.random() * 1.8;
      } else {
        anim.nextActivityAt = t + 2.4 + Math.random() * 1.6;
      }
    }

    if (!isPanicking && !isReturningHome && !activeShopliftChaser && !isThisRobberyDowned) {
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
      } else if (anim.activity === 'scan_shop') {
        targetRotY = npc.rotationY + Math.sin(t * 0.7 + phaseOffset) * 0.48;
      }
      anim.rotY += normalizeAngle(targetRotY - anim.rotY) * Math.min(1, dt * 5.0);
    }

    let rootY =
      isPanicking || (activeShopliftChaser && moveSpeed > 0.25)
        ? Math.abs(Math.sin(anim.walkCycle * 1.4)) * 0.036
        : moveSpeed > 0.14
          ? Math.abs(Math.sin(anim.walkCycle)) * 0.018
          : 0;
    let rootPitch = 0;
    let rootRoll = 0;
    if (anim.robberyPhase === 'kneel_collapse') {
      const el = t - anim.robberyPhaseStart;
      if (el < 3.0) {
        const ease = 1 - Math.pow(1 - THREE.MathUtils.clamp(el / 0.36, 0, 1), 3);
        rootY = THREE.MathUtils.lerp(0, -0.34, ease);
      } else {
        const fallEase = THREE.MathUtils.clamp((el - 3.0) / 0.44, 0, 1);
        const gp = computeNpcGroundPose(anim.groundPose, Math.max(0, el - 3.0), anim.staggerDir, 0);
        rootY = THREE.MathUtils.lerp(-0.34, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(0.06, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(0, gp.rootRoll, fallEase);
      }
    } else if (anim.robberyPhase === 'stagger_fall_still') {
      const el = t - anim.robberyPhaseStart;
      if (el < 1.15) {
        rootPitch = -0.18 - (el / 1.15) * 0.24;
        rootRoll = Math.sin(el * 11) * 0.22;
      } else {
        const fallEase = THREE.MathUtils.clamp((el - 1.15) / 0.38, 0, 1);
        const gp = computeNpcGroundPose(anim.groundPose, Math.max(0, el - 1.15), anim.staggerDir, 0);
        rootY = THREE.MathUtils.lerp(0.02, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(-0.42, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(anim.staggerDir * 0.12, gp.rootRoll, fallEase);
      }
    }

    grp.position.set(anim.x, rootY, anim.z);
    grp.rotation.set(rootPitch, anim.rotY, rootRoll);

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

    if (anim.robberyPhase === 'kneel_collapse') {
      const el = t - anim.robberyPhaseStart;
      if (el < 3.0) {
        torsoPitch = 0.62;
        headPitch = 0.44;
        armPitchL = -0.78;
        elbowPitchL = -1.52;
        armPitchR = -0.80;
        elbowPitchR = -1.52;
        calfPitchL = 1.66;
        calfPitchR = 1.66;
      } else {
        const fallEase = THREE.MathUtils.clamp((el - 3.0) / 0.44, 0, 1);
        const gp = computeNpcGroundPose(anim.groundPose, Math.max(0, el - 3.0), anim.staggerDir, 0);
        torsoPitch = THREE.MathUtils.lerp(0.62, gp.torsoPitch, fallEase);
        torsoYaw = THREE.MathUtils.lerp(0, gp.torsoYaw, fallEase);
        torsoRoll = THREE.MathUtils.lerp(0, gp.torsoRoll, fallEase);
        headPitch = THREE.MathUtils.lerp(0.44, gp.headPitch, fallEase);
        headYaw = THREE.MathUtils.lerp(0, gp.headYaw, fallEase);
        headRoll = THREE.MathUtils.lerp(0, gp.headRoll, fallEase);
        armPitchL = THREE.MathUtils.lerp(-0.78, gp.armPitchL, fallEase);
        armRollL = THREE.MathUtils.lerp(0, gp.armRollL, fallEase);
        elbowPitchL = THREE.MathUtils.lerp(-1.52, gp.elbowPitchL, fallEase);
        armPitchR = THREE.MathUtils.lerp(-0.80, gp.armPitchR, fallEase);
        armRollR = THREE.MathUtils.lerp(0, gp.armRollR, fallEase);
        elbowPitchR = THREE.MathUtils.lerp(-1.52, gp.elbowPitchR, fallEase);
        legPitchL = THREE.MathUtils.lerp(0, gp.legPitchL, fallEase);
        calfPitchL = THREE.MathUtils.lerp(1.66, gp.calfPitchL, fallEase);
        legPitchR = THREE.MathUtils.lerp(0, gp.legPitchR, fallEase);
        calfPitchR = THREE.MathUtils.lerp(1.66, gp.calfPitchR, fallEase);
      }
    } else if (anim.robberyPhase === 'stagger_fall_still') {
      const el = t - anim.robberyPhaseStart;
      if (el >= 1.15) {
        const fallEase = THREE.MathUtils.clamp((el - 1.15) / 0.38, 0, 1);
        const gp = computeNpcGroundPose(anim.groundPose, Math.max(0, el - 1.15), anim.staggerDir, 0);
        torsoPitch = gp.torsoPitch * fallEase;
        torsoYaw = gp.torsoYaw * fallEase;
        torsoRoll = gp.torsoRoll * fallEase;
        headPitch = gp.headPitch * fallEase;
        headYaw = gp.headYaw * fallEase;
        headRoll = gp.headRoll * fallEase;
        armPitchL = THREE.MathUtils.lerp(-0.8, gp.armPitchL, fallEase);
        armRollL = THREE.MathUtils.lerp(0.4, gp.armRollL, fallEase);
        elbowPitchL = THREE.MathUtils.lerp(-0.4, gp.elbowPitchL, fallEase);
        armPitchR = THREE.MathUtils.lerp(-0.8, gp.armPitchR, fallEase);
        armRollR = THREE.MathUtils.lerp(-0.4, gp.armRollR, fallEase);
        elbowPitchR = THREE.MathUtils.lerp(-0.4, gp.elbowPitchR, fallEase);
        legPitchL = gp.legPitchL * fallEase;
        calfPitchL = gp.calfPitchL * fallEase;
        legPitchR = gp.legPitchR * fallEase;
        calfPitchR = gp.calfPitchR * fallEase;
      } else {
        armRollL = 0.68;
        armRollR = -0.68;
      }
    } else if (anim.robberyPhase === 'stagger') {
      torsoPitch = -0.24;
      torsoRoll = anim.staggerDir * 0.25;
      armPitchR = -1.65;
      elbowPitchR = -1.70;
    } else if (activeShopliftChaser && store.shopliftPhase === 'grabbed') {
      // BOTH HANDS REACHING FORWARD GRABBING THE PLAYER'S SHOPPING BAGS!
      const tug = Math.sin(t * 7.5) * 0.08;
      torsoPitch = 0.18;
      headPitch = -0.06;
      armPitchL = -1.32 + tug;
      armRollL = -0.22;
      elbowPitchL = -0.45;
      armPitchR = -1.32 - tug;
      armRollR = 0.22;
      elbowPitchR = -0.45;
    } else if (activeShopliftChaser) {
      // Sprinting out after shoplifter OR confronting in robbery fight
      const s = Math.sin(anim.walkCycle * 1.4);
      const c = Math.cos(anim.walkCycle * 1.4);
      torsoPitch = 0.20;
      armPitchL = -1.25 + s * 0.45;
      armRollL = 0.16;
      elbowPitchL = -0.85;
      armPitchR = -1.25 - s * 0.45;
      armRollR = -0.16;
      elbowPitchR = -0.85;
      if (moveSpeed > 0.15) {
        legPitchL = s * 0.64;
        legPitchR = -s * 0.64;
        calfPitchL = Math.max(0, -c) * 0.85 + 0.12;
        calfPitchR = Math.max(0, c) * 0.85 + 0.12;
      }
    } else if (isPanicking) {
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
        case 'scan_shop':
        case 'shop_patrol': {
          const bounce = Math.sin(t * 1.9 + phaseOffset);
          torsoYaw = Math.sin(t * 0.9 + phaseOffset) * 0.14;
          headYaw = Math.sin(t * 0.9 + phaseOffset) * 0.26;
          headRoll = Math.cos(t * 0.9 + phaseOffset) * 0.07;
          armPitchL = -0.14 + Math.sin(t * 1.4 + phaseOffset) * 0.10;
          elbowPitchL = -0.36;
          armPitchR = -0.10 + Math.cos(t * 1.3 + phaseOffset) * 0.10;
          elbowPitchR = -0.32;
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
      if (isThisRobberyDowned || anim.robberyPhase === 'stagger') {
        desiredExpr = 'pain';
      } else if (activeShopliftChaser) {
        desiredExpr = 'angry';
      } else if (isPanicking) {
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

    // 4. Dynamic lamp-driven projected ground shadow under shop lights
    if (shadowMeshRef.current && shadowMatRef.current) {
      const lampSample = sampleMallLampShadowAndLight(anim.x, 0, anim.z);
      const cosR = Math.cos(-anim.rotY);
      const sinR = Math.sin(-anim.rotY);
      const localOffX = lampSample.offsetX * cosR - lampSample.offsetZ * sinR;
      const localOffZ = lampSample.offsetX * sinR + lampSample.offsetZ * cosR;
      shadowMeshRef.current.position.set(localOffX, 0.026, localOffZ);
      shadowMeshRef.current.rotation.set(
        -Math.PI / 2,
        0,
        lampSample.lampConeStrength > 0.08 ? -(lampSample.angleY - anim.rotY) : 0
      );
      shadowMeshRef.current.scale.set(1.0, lampSample.stretch, 1.0);
      shadowMatRef.current.opacity = lampSample.shadowOpacity * 0.86;
    }
  });

  const shadowMeshRef = useRef<THREE.Mesh | null>(null);
  const shadowMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const staffShadowTex = useMemo(() => getSharedStaffShadowTexture(), []);

  useEffect(() => {
    if (!groupRef.current) return;
    groupRef.current.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj !== shadowMeshRef.current) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }, []);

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
        const [px, , pz] = store.playerPosition;
        if (detectShopAtPosition(px, pz) !== npc.shopId) return;
        soundManager.speakFemaleStaffGreeting(npc.name, npc.greeting);
        store.setNearbyNpc(npc);
        store.setActiveNpcDialog(npc);
      }}
    >
      <mesh
        ref={shadowMeshRef}
        position={[0, 0.026, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={5}
      >
        <planeGeometry args={[0.76, 0.76]} />
        <meshBasicMaterial
          ref={shadowMatRef}
          map={staffShadowTex}
          transparent
          opacity={0.44}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-5}
          polygonOffsetUnits={-5}
        />
      </mesh>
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
              const store = useGameStore.getState();
              if (store.carBoardingState !== 'outside') return;
              const [px, , pz] = store.playerPosition;
              if (detectShopAtPosition(px, pz) !== npc.shopId) return;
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

const STAFF_POOL_SIZE = 8;
const STAFF_MIGRATION_RADIUS_SQ = 48 * 48;

export function ShopStaffNpc() {
  const npcs = useGameStore((s) => s.npcs);
  const staffNpcs = useMemo(() => npcs.filter((n) => n.role === 'staff'), [npcs]);
  const staffById = useMemo(() => {
    const m = new Map<string, NpcMetadata>();
    for (const n of staffNpcs) m.set(n.id, n);
    return m;
  }, [staffNpcs]);

  const [poolSlotIds, setPoolSlotIds] = useState<Array<string | null>>(() =>
    Array.from({ length: STAFF_POOL_SIZE }, (_, i) => staffNpcs[i]?.id ?? null)
  );
  const poolSlotIdsRef = useRef<Array<string | null>>(poolSlotIds);
  const lastCheckRef = useRef(0);
  const lastPoolRefreshRef = useRef(-10);

  // Immediately populate all staff slots as soon as npcs.json finishes loading
  useEffect(() => {
    if (!staffNpcs.length) return;
    const initial = Array.from({ length: STAFF_POOL_SIZE }, (_, i) => staffNpcs[i]?.id ?? null);
    poolSlotIdsRef.current = initial;
    setPoolSlotIds(initial);
  }, [staffNpcs]);

  // Keep baseline colliders registered for all staff positions across the mall
  useEffect(() => {
    for (const npc of staffNpcs) {
      LIVE_NPC_COLLIDERS.set(npc.id, {
        x: npc.position[0],
        z: npc.position[2],
        radius: 0.31,
        isStaff: true
      });
    }
    return () => {
      for (const npc of staffNpcs) {
        LIVE_NPC_COLLIDERS.delete(npc.id);
      }
    };
  }, [staffNpcs]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - lastCheckRef.current < 0.08) return;
    lastCheckRef.current = t;

    const store = useGameStore.getState();
    if (!staffNpcs.length) return;

    const [px, , pz] = store.playerPosition;
    const playerShopId = detectShopAtPosition(px, pz);

    // 1. Dynamically migrate the fixed pool of 3 loaded staff rigs from previously visited distant shops
    //    to the shops the player is currently inside or approaching (~4 Hz check, sticky slots!).
    if (t - lastPoolRefreshRef.current >= 0.25) {
      lastPoolRefreshRef.current = t;

      const scored = staffNpcs
        .map((npc) => {
          const liveCol = LIVE_NPC_COLLIDERS.get(npc.id);
          const nx = liveCol ? liveCol.x : npc.position[0];
          const nz = liveCol ? liveCol.z : npc.position[2];
          const d2 = (px - nx) * (px - nx) + (pz - nz) * (pz - nz);
          const isShopliftActive =
            store.shopliftPhase !== 'none' &&
            (store.shopliftAlarmShopId === npc.shopId || store.shopliftStaffNpcId === npc.id);
          const isDialogActive = store.activeNpcDialog?.id === npc.id;
          const isCurrentShop = playerShopId !== null && playerShopId === npc.shopId;
          // Negative priority bias puts active/current-shop staff strictly first
          const priorityScore =
            (isShopliftActive ? -1e7 : 0) +
            (isDialogActive ? -5e6 : 0) +
            (isCurrentShop ? -1e6 : 0) +
            d2;
          return { npc, d2, priorityScore, mustKeep: isShopliftActive || isDialogActive || isCurrentShop };
        })
        .filter((item) => item.mustKeep || item.d2 <= STAFF_MIGRATION_RADIUS_SQ)
        .sort((a, b) => a.priorityScore - b.priorityScore);

      const desiredIds = scored.slice(0, STAFF_POOL_SIZE).map((s) => s.npc.id);
      const desiredSet = new Set(desiredIds);

      // Sticky slot assignment: preserve existing slot index for any staff still in desiredSet
      // so mounted ChibiAvatar rigs never flicker, and only migrate freed distant slots!
      const nextSlots: Array<string | null> = [...poolSlotIdsRef.current];
      for (let i = 0; i < STAFF_POOL_SIZE; i++) {
        const cur = nextSlots[i];
        if (cur !== null && !desiredSet.has(cur)) {
          nextSlots[i] = null;
        }
      }
      const alreadyAssigned = new Set(nextSlots.filter((id): id is string => id !== null));
      for (const wantId of desiredIds) {
        if (alreadyAssigned.has(wantId)) continue;
        const emptyIdx = nextSlots.findIndex((id) => id === null);
        if (emptyIdx !== -1) {
          nextSlots[emptyIdx] = wantId;
          alreadyAssigned.add(wantId);
        }
      }

      let changed = false;
      for (let i = 0; i < STAFF_POOL_SIZE; i++) {
        if (nextSlots[i] !== poolSlotIdsRef.current[i]) {
          changed = true;
          break;
        }
      }
      if (changed) {
        poolSlotIdsRef.current = nextSlots;
        setPoolSlotIds(nextSlots);
      }
    }

    // 2. While seated/boarding/exiting the car or using any mirror, staff NEVER trigger nearbyNpc!
    if (store.carBoardingState !== 'outside' || store.isMirrorMode || store.isSportMirrorMode) {
      if (store.nearbyNpc !== null) store.setNearbyNpc(null);
      if (store.activeNpcDialog !== null) store.setActiveNpcDialog(null);
      return;
    }

    let closestStaff: NpcMetadata | null = null;
    let bestDistSq = STAFF_INTERACT_RADIUS_SQ;

    for (const npc of staffNpcs) {
      // Only expose shop staff / menu buttons when the player stands strictly INSIDE that shop's area!
      if (playerShopId !== npc.shopId) continue;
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

  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside');

  if (!staffNpcs.length) return null;

  return (
    <group name="aeonShopStaffNpcs" visible={!isInCar}>
      {poolSlotIds.map((npcId, slotIdx) => {
        if (!npcId) return null;
        const npc = staffById.get(npcId);
        if (!npc) return null;
        // Stable slot key reuses the exact same mounted ChibiAvatar rig as it migrates between shops!
        return <StaffMemberInstance key={slotIdx} npc={npc} index={slotIdx} />;
      })}
    </group>
  );
}
