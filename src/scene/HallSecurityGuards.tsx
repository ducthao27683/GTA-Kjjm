import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { livePlayerTransform } from './characterRefinement';
import { LIVE_NPC_COLLIDERS, resolveObstacleCollision } from './mallLayout';
import { computeNpcGroundPose, liveCombatBus } from './combatState';
import { soundManager } from '../audio/soundManager';
import { StreamedLodAsset } from './StreamedLodAsset';

export interface HallGuardStation {
  id: string;
  label: string;
  homeX: number;
  homeZ: number;
  homeRotY: number;
}

/**
 * 4 Police-uniformed Mall Security Guards stationed at the 4 Main Hall Entrances
 * (West Main Entrance near ATM Cash Corner, North, South, and East Hall Doors).
 */
export const HALL_SECURITY_GUARD_STATIONS: readonly HallGuardStation[] = [
  {
    id: 'hall_guard_west',
    label: 'Bảo vệ Cửa Tây',
    homeX: -58.8,
    homeZ: 4.4,
    homeRotY: Math.PI / 2
  },
  {
    id: 'hall_guard_north',
    label: 'Bảo vệ Cửa Bắc',
    homeX: 4.6,
    homeZ: -58.8,
    homeRotY: 0
  },
  {
    id: 'hall_guard_south',
    label: 'Bảo vệ Cửa Nam',
    homeX: -4.6,
    homeZ: 58.8,
    homeRotY: Math.PI
  },
  {
    id: 'hall_guard_east',
    label: 'Bảo vệ Cửa Đông',
    homeX: 58.8,
    homeZ: -4.6,
    homeRotY: -Math.PI / 2
  }
];

type GuardLocalPhase =
  | 'stationed'
  | 'chasing'
  | 'confronting'
  | 'fighting'
  | 'downed'
  | 'returning';

interface GuardSimState {
  x: number;
  z: number;
  rotY: number;
  phase: GuardLocalPhase;
  hitsTaken: number;
  lastHitSeq: number;
  staggerUntil: number;
  staggerHold: 'head' | 'body';
  staggerDir: 1 | -1;
  downedAt: number;
  walkCycle: number;
  attackSwingUntil: number;
}

// Shared guard simulation map + strict single-responder lock
const guardSimMap = new Map<string, GuardSimState>();
let lockedResponderGuardId: string | null = null;

function ensureGuardSim(station: HallGuardStation): GuardSimState {
  let sim = guardSimMap.get(station.id);
  if (!sim) {
    sim = {
      x: station.homeX,
      z: station.homeZ,
      rotY: station.homeRotY,
      phase: 'stationed',
      hitsTaken: 0,
      lastHitSeq: liveCombatBus.attackSeq,
      staggerUntil: 0,
      staggerHold: 'head',
      staggerDir: 1,
      downedAt: 0,
      walkCycle: 0,
      attackSwingUntil: 0
    };
    guardSimMap.set(station.id, sim);
  }
  return sim;
}

function shortestAngleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function pickNearestAvailableGuardId(targetX: number, targetZ: number): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const st of HALL_SECURITY_GUARD_STATIONS) {
    const sim = ensureGuardSim(st);
    if (sim.phase === 'downed') continue;
    const d = Math.hypot(sim.x - targetX, sim.z - targetZ);
    if (d < bestDist) {
      bestDist = d;
      bestId = st.id;
    }
  }
  return bestId;
}

function SingleHallSecurityGuard({ station }: { station: HallGuardStation }) {
  const simRef = useRef<GuardSimState>(ensureGuardSim(station));
  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);

  // Switch cleanly between pre-baked .glb LOD asset (when distant & stationed)
  // and articulated animated police-uniformed rig (when close or active)
  const [useArticulated, setUseArticulated] = useState(
    station.id === 'hall_guard_west'
  );
  const useArticulatedRef = useRef(useArticulated);

  useEffect(() => {
    const sim = simRef.current;
    LIVE_NPC_COLLIDERS.set(station.id, {
      x: sim.x,
      z: sim.z,
      radius: 0.36,
      isStaff: true
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete(station.id);
    };
  }, [station.id]);

  useFrame(({ clock }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const now = performance.now() * 0.001;
    const t = clock.getElapsedTime();
    const sim = simRef.current;
    const store = useGameStore.getState();

    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;
    const playerOnGround = livePlayerTransform.y < 2.2;
    const distToPlayer = Math.hypot(px - sim.x, pz - sim.z);

    // 1. Coordinate ATM Alarm -> STRICTLY 1 nearest standing hall guard responds!
    if (store.atmAlarmActive && playerOnGround) {
      const assignedId = store.activeSecurityGuardId ?? lockedResponderGuardId;
      if (!assignedId) {
        const nearestId = pickNearestAvailableGuardId(px, pz);
        if (nearestId === station.id && sim.phase !== 'downed') {
          lockedResponderGuardId = station.id;
          sim.phase = 'chasing';
          sim.hitsTaken = 0;
          sim.lastHitSeq = liveCombatBus.attackSeq;
          store.setSecurityGuardPhase('chasing', station.id);
        }
      } else if (assignedId === station.id) {
        if (
          store.securityGuardPhase === 'fighting' &&
          sim.phase !== 'fighting' &&
          sim.phase !== 'downed'
        ) {
          sim.phase = 'fighting';
          sim.lastHitSeq = liveCombatBus.attackSeq;
        } else if (
          store.securityGuardPhase === 'chasing' &&
          (sim.phase === 'stationed' || sim.phase === 'returning')
        ) {
          sim.phase = 'chasing';
          sim.hitsTaken = 0;
        }
      }
    } else {
      if (lockedResponderGuardId === station.id) {
        lockedResponderGuardId = null;
      }
      if (
        !store.atmAlarmActive &&
        (sim.phase === 'chasing' || sim.phase === 'confronting' || sim.phase === 'fighting')
      ) {
        // Fine paid or alarm cleared -> return smoothly to hall entrance post
        sim.phase = 'returning';
        sim.hitsTaken = 0;
      }
    }

    // Toggle articulated vs pre-baked .glb LOD seamlessly
    const shouldArticulate =
      sim.phase !== 'stationed' || distToPlayer <= 20.0;
    if (shouldArticulate !== useArticulatedRef.current) {
      useArticulatedRef.current = shouldArticulate;
      setUseArticulated(shouldArticulate);
    }

    // 2. Execute Guard AI state machine
    let moveSpeed = 0;
    if (sim.phase === 'chasing') {
      const dx = px - sim.x;
      const dz = pz - sim.z;
      const dist = Math.hypot(dx, dz);
      // Must walk right up close (<= 1.38m) before confronting & showing Đánh / Trả tiền
      if (dist <= 1.38) {
        sim.phase = 'confronting';
        sim.rotY = Math.atan2(dx, dz);
        store.setSecurityGuardPhase('confronting', station.id);
      } else {
        const speed = 4.95;
        moveSpeed = speed;
        const stepX = sim.x + (dx / dist) * speed * delta;
        const stepZ = sim.z + (dz / dist) * speed * delta;
        const [rx, rz] = resolveObstacleCollision(stepX, stepZ, 0.34);
        sim.x = rx;
        sim.z = rz;
        const targetYaw = Math.atan2(dx, dz);
        sim.rotY += shortestAngleDiff(sim.rotY, targetYaw) * Math.min(1, delta * 10);
      }
    } else if (sim.phase === 'confronting') {
      const dx = px - sim.x;
      const dz = pz - sim.z;
      const dist = Math.hypot(dx, dz);
      const targetYaw = Math.atan2(dx, dz);
      sim.rotY += shortestAngleDiff(sim.rotY, targetYaw) * Math.min(1, delta * 9);
      // If player steps away past 2.4m without paying or fighting, resume chase!
      if (dist > 2.4 && store.atmAlarmActive) {
        sim.phase = 'chasing';
        store.setSecurityGuardPhase('chasing', station.id);
      }
    } else if (sim.phase === 'fighting') {
      const dx = px - sim.x;
      const dz = pz - sim.z;
      const dist = Math.hypot(dx, dz);
      const targetYaw = Math.atan2(dx, dz);
      sim.rotY += shortestAngleDiff(sim.rotY, targetYaw) * Math.min(1, delta * 11);

      // Feed live combat bus so player strikes face this guard cleanly
      liveCombatBus.activeNpcId = station.id;
      liveCombatBus.targetX = sim.x;
      liveCombatBus.targetZ = sim.z;

      // Stay tightly close (1.15m..1.45m) so player can land all 3 consecutive hits cleanly!
      if (dist > 1.38) {
        const speed = now < sim.staggerUntil ? 1.85 : 4.2;
        moveSpeed = speed;
        const [rx, rz] = resolveObstacleCollision(
          sim.x + (dx / dist) * speed * delta,
          sim.z + (dz / dist) * speed * delta,
          0.34
        );
        sim.x = rx;
        sim.z = rz;
      }

      // Check incoming player combat strike
      if (liveCombatBus.attackSeq !== sim.lastHitSeq) {
        sim.lastHitSeq = liveCombatBus.attackSeq;
        if (dist <= 2.35) {
          sim.hitsTaken += 1;
          sim.staggerUntil = now + 1.05;
          sim.staggerHold = sim.hitsTaken % 2 === 1 ? 'head' : 'body';
          sim.staggerDir = sim.hitsTaken % 2 === 0 ? 1 : -1;
          // Small realistic stagger nudge (0.14m max) so guard stays right next to player for follow-up hits
          if (dist > 0.01) {
            const [kx, kz] = resolveObstacleCollision(
              sim.x - (dx / dist) * 0.14,
              sim.z - (dz / dist) * 0.14,
              0.34
            );
            sim.x = kx;
            sim.z = kz;
          }
          const mv = liveCombatBus.attackMove;
          if (mv === 'kick' || mv === 'knee') soundManager.playKickHit();
          else if (mv === 'slap') soundManager.playSlapHit();
          else soundManager.playPunchHit();

          if (sim.hitsTaken >= 3) {
            // 3rd hit -> Guard collapses onto floor; stop alarm beacon & siren immediately!
            sim.phase = 'downed';
            sim.downedAt = now;
            lockedResponderGuardId = null;
            liveCombatBus.activeNpcId = null;
            soundManager.playFloorFall();
            soundManager.setShopAlarmSirenActive(false);
            store.clearAtmAlarm(
              'Bạn đã hạ gục Bảo vệ An ninh sau 3 đòn! Đèn & còi báo động đã tắt!'
            );
          } else {
            soundManager.playMalePainCry(sim.hitsTaken, false);
          }
        }
      }
    } else if (sim.phase === 'downed') {
      if (now - sim.downedAt > 22) {
        sim.phase = 'returning';
        sim.hitsTaken = 0;
      }
    } else if (sim.phase === 'returning') {
      const dx = station.homeX - sim.x;
      const dz = station.homeZ - sim.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 0.25) {
        sim.x = station.homeX;
        sim.z = station.homeZ;
        sim.rotY = station.homeRotY;
        sim.phase = 'stationed';
      } else {
        const speed = 2.6;
        moveSpeed = speed;
        const [rx, rz] = resolveObstacleCollision(
          sim.x + (dx / dist) * speed * delta,
          sim.z + (dz / dist) * speed * delta,
          0.34
        );
        sim.x = rx;
        sim.z = rz;
        const targetYaw = Math.atan2(dx, dz);
        sim.rotY += shortestAngleDiff(sim.rotY, targetYaw) * Math.min(1, delta * 6);
      }
    }

    // Update collider (disable collision when knocked down so player can step around freely)
    if (sim.phase === 'downed') {
      LIVE_NPC_COLLIDERS.delete(station.id);
    } else {
      LIVE_NPC_COLLIDERS.set(station.id, {
        x: sim.x,
        z: sim.z,
        radius: 0.36,
        isStaff: true
      });
    }

    // 3. Apply transform & limb animations
    const root = rootRef.current;
    if (!root) return;
    root.position.set(sim.x, 0, sim.z);
    root.rotation.y = sim.rotY;

    const body = bodyRef.current;
    if (!body) return;

    if (sim.phase === 'downed') {
      const elapsed = Math.max(0, now - sim.downedAt);
      const gp = computeNpcGroundPose('face_down', elapsed, sim.staggerDir, 0);
      body.position.set(0, gp.rootY, 0);
      body.rotation.set(gp.rootPitch, 0, gp.rootRoll);
      if (leftArmRef.current) {
        leftArmRef.current.rotation.set(gp.armPitchL, 0, gp.armRollL);
      }
      if (rightArmRef.current) {
        rightArmRef.current.rotation.set(gp.armPitchR, 0, gp.armRollR);
      }
      if (leftLegRef.current) {
        leftLegRef.current.rotation.set(gp.legPitchL, 0, 0);
      }
      if (rightLegRef.current) {
        rightLegRef.current.rotation.set(gp.legPitchR, 0, 0);
      }
      return;
    }

    // Upright / Walking / Chasing / Confronting / Fighting / Stagger Clutching Head or Body
    const isStaggered = now < sim.staggerUntil;
    if (moveSpeed > 0.1) {
      sim.walkCycle += delta * (moveSpeed > 3.5 ? 11.5 : 6.8);
    } else {
      sim.walkCycle *= 0.85;
    }

    const stride = moveSpeed > 0.1 ? Math.sin(sim.walkCycle) : 0;
    const bounce = moveSpeed > 0.1 ? Math.abs(Math.cos(sim.walkCycle)) * 0.045 : Math.sin(t * 2.2) * 0.006;

    if (isStaggered) {
      const sway = Math.sin(t * 11.5) * 0.19;
      const pitch = sim.staggerHold === 'body' ? 0.34 : -0.18;
      body.position.set(sway * 0.18, -0.05, 0);
      body.rotation.set(pitch, 0, sim.staggerDir * 0.24 + sway);
    } else {
      body.position.set(0, bounce, 0);
      body.rotation.set(moveSpeed > 3.5 ? 0.12 : 0, 0, 0);
    }

    if (leftLegRef.current && rightLegRef.current) {
      if (isStaggered) {
        const wobble = Math.sin(t * 11.5) * 0.22;
        leftLegRef.current.rotation.set(0.18 + wobble, 0, -0.12);
        rightLegRef.current.rotation.set(-0.18 - wobble, 0, 0.12);
      } else {
        leftLegRef.current.rotation.set(stride * 0.65, 0, 0);
        rightLegRef.current.rotation.set(-stride * 0.65, 0, 0);
      }
    }

    if (leftArmRef.current && rightArmRef.current) {
      if (isStaggered) {
        if (sim.staggerHold === 'head') {
          // Both hands raised clutching aching head while staggering
          leftArmRef.current.rotation.set(-2.35, 0.22, -0.42);
          rightArmRef.current.rotation.set(-2.35, -0.22, 0.42);
        } else {
          // Both arms wrapped across stomach/chest clutching body while hunched
          leftArmRef.current.rotation.set(-1.18, 0.48, -0.45);
          rightArmRef.current.rotation.set(-1.18, -0.48, 0.45);
        }
      } else if (sim.phase === 'confronting') {
        // Right arm raised forward in commanding "STOP / PAY FINE!" police gesture
        rightArmRef.current.rotation.set(-1.35 + Math.sin(t * 5) * 0.06, 0, -0.14);
        leftArmRef.current.rotation.set(-0.35, 0, 0.24);
      } else if (sim.phase === 'fighting') {
        const guardPulse = Math.sin(t * 6.5) * 0.18;
        rightArmRef.current.rotation.set(-1.15 + guardPulse, -0.25, -0.2);
        leftArmRef.current.rotation.set(-1.05 - guardPulse, 0.25, 0.2);
      } else if (moveSpeed > 0.1) {
        leftArmRef.current.rotation.set(-stride * 0.72, 0, 0.12);
        rightArmRef.current.rotation.set(stride * 0.72, 0, -0.12);
      } else {
        leftArmRef.current.rotation.set(-0.08, 0, 0.14);
        rightArmRef.current.rotation.set(-0.08, 0, -0.14);
      }
    }

    if (headRef.current) {
      headRef.current.rotation.set(
        isStaggered ? (sim.staggerHold === 'body' ? 0.32 : -0.18) : 0,
        sim.phase === 'stationed'
          ? Math.sin(t * 0.65 + station.homeX) * 0.28
          : isStaggered
            ? Math.sin(t * 14) * 0.28
            : 0,
        0
      );
    }
  });

  return (
    <group
      ref={rootRef}
      name={station.id}
      position={[station.homeX, 0, station.homeZ]}
      rotation={[0, station.homeRotY, 0]}
    >
      {!useArticulated ? (
        /* Shared pre-baked 3D Security Guard GLB from /assets/images/models/shared/npc_security_guard_lod*.glb */
        <StreamedLodAsset
          assetId="shared/npc_security_guard"
          position={[0, 0, 0]}
          floor={1}
        />
      ) : (
        /* Articulated Police-Uniformed Security Guard matching the exact pre-baked security_guard.glb design */
        <group ref={bodyRef}>
          {/* Left Leg + Gold Trouser Stripe + Patrol Boot */}
          <group ref={leftLegRef} position={[-0.11, 0.86, 0]}>
            <mesh position={[0, -0.41, 0]} castShadow>
              <cylinderGeometry args={[0.074, 0.056, 0.82, 12]} />
              <meshStandardMaterial color="#132238" roughness={0.62} />
            </mesh>
            <mesh position={[-0.072, -0.38, 0]}>
              <boxGeometry args={[0.012, 0.76, 0.026]} />
              <meshStandardMaterial color="#e6be4c" roughness={0.28} metalness={0.85} />
            </mesh>
            <mesh position={[0, -0.81, 0.04]} castShadow>
              <boxGeometry args={[0.11, 0.09, 0.23]} />
              <meshStandardMaterial color="#14171d" roughness={0.24} metalness={0.28} />
            </mesh>
          </group>

          {/* Right Leg + Gold Trouser Stripe + Patrol Boot */}
          <group ref={rightLegRef} position={[0.11, 0.86, 0]}>
            <mesh position={[0, -0.41, 0]} castShadow>
              <cylinderGeometry args={[0.074, 0.056, 0.82, 12]} />
              <meshStandardMaterial color="#132238" roughness={0.62} />
            </mesh>
            <mesh position={[0.072, -0.38, 0]}>
              <boxGeometry args={[0.012, 0.76, 0.026]} />
              <meshStandardMaterial color="#e6be4c" roughness={0.28} metalness={0.85} />
            </mesh>
            <mesh position={[0, -0.81, 0.04]} castShadow>
              <boxGeometry args={[0.11, 0.09, 0.23]} />
              <meshStandardMaterial color="#14171d" roughness={0.24} metalness={0.28} />
            </mesh>
          </group>

          {/* Pelvis & Tactical Belt + Gold Buckle + Baton & Radio */}
          <mesh position={[0, 0.90, 0]} castShadow>
            <cylinderGeometry args={[0.19, 0.175, 0.22, 12]} />
            <meshStandardMaterial color="#132238" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.98, 0]}>
            <boxGeometry args={[0.42, 0.07, 0.28]} />
            <meshStandardMaterial color="#181a20" roughness={0.34} metalness={0.24} />
          </mesh>
          <mesh position={[0, 0.98, 0.145]}>
            <boxGeometry args={[0.072, 0.054, 0.028]} />
            <meshStandardMaterial color="#e6be4c" roughness={0.22} metalness={0.9} />
          </mesh>
          {/* Patrol Baton on left hip */}
          <mesh position={[-0.23, 0.82, -0.02]} rotation={[0.18, 0, 0.12]}>
            <cylinderGeometry args={[0.018, 0.016, 0.42, 8]} />
            <meshStandardMaterial color="#16181f" roughness={0.3} metalness={0.42} />
          </mesh>
          {/* Walkie-talkie on right hip */}
          <mesh position={[0.23, 0.98, 0.02]}>
            <boxGeometry args={[0.064, 0.13, 0.05]} />
            <meshStandardMaterial color="#191d24" roughness={0.4} metalness={0.3} />
          </mesh>

          {/* Police Uniform Navy Tunic Torso */}
          <mesh position={[0, 1.24, 0]} castShadow>
            <cylinderGeometry args={[0.215, 0.165, 0.52, 14]} />
            <meshStandardMaterial color="#1e3a5f" roughness={0.54} metalness={0.08} />
          </mesh>
          {/* Collar + Dark Navy Tie */}
          <mesh position={[0, 1.50, 0]}>
            <cylinderGeometry args={[0.072, 0.088, 0.06, 10]} />
            <meshStandardMaterial color="#1e3a5f" roughness={0.54} />
          </mesh>
          <mesh position={[0, 1.29, 0.176]}>
            <boxGeometry args={[0.042, 0.34, 0.022]} />
            <meshStandardMaterial color="#111a2b" roughness={0.45} />
          </mesh>
          {/* Gold Shield Police Badge + Silver Nameplate */}
          <mesh position={[0.095, 1.375, 0.182]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.034, 0.026, 0.016, 6]} />
            <meshStandardMaterial color="#e6be4c" roughness={0.22} metalness={0.9} />
          </mesh>
          <mesh position={[-0.095, 1.375, 0.182]}>
            <boxGeometry args={[0.082, 0.024, 0.014]} />
            <meshStandardMaterial color="#d4dce6" roughness={0.24} metalness={0.88} />
          </mesh>
          {/* Gold & Red Police Shoulder Epaulets */}
          {[-0.18, 0.18].map((sx) => (
            <group key={`epaulet-${sx}`} position={[sx, 1.495, 0]} rotation={[0, 0, sx > 0 ? -0.16 : 0.16]}>
              <mesh>
                <boxGeometry args={[0.11, 0.022, 0.056]} />
                <meshStandardMaterial color="#c81e2b" roughness={0.42} />
              </mesh>
              <mesh position={[0, 0.008, 0]}>
                <boxGeometry args={[0.072, 0.022, 0.048]} />
                <meshStandardMaterial color="#e6be4c" roughness={0.22} metalness={0.9} />
              </mesh>
            </group>
          ))}
          {/* Shoulder Radio Mic with glowing green status LED */}
          <mesh position={[-0.16, 1.42, 0.145]}>
            <boxGeometry args={[0.048, 0.068, 0.032]} />
            <meshStandardMaterial color="#181a20" roughness={0.34} />
          </mesh>
          <mesh position={[-0.16, 1.44, 0.165]}>
            <boxGeometry args={[0.014, 0.014, 0.01]} />
            <meshStandardMaterial color="#22ff66" emissive="#22ff66" emissiveIntensity={1.6} toneMapped={false} />
          </mesh>

          {/* Left Arm */}
          <group ref={leftArmRef} position={[-0.255, 1.44, 0]}>
            <mesh position={[0, -0.24, 0]} castShadow>
              <cylinderGeometry args={[0.055, 0.044, 0.48, 10]} />
              <meshStandardMaterial color="#1e3a5f" roughness={0.54} />
            </mesh>
            <mesh position={[-0.03, -0.12, 0]}>
              <boxGeometry args={[0.03, 0.065, 0.018]} />
              <meshStandardMaterial color="#e6be4c" roughness={0.24} metalness={0.85} />
            </mesh>
            <mesh position={[0, -0.50, 0.02]}>
              <sphereGeometry args={[0.044, 10, 10]} />
              <meshStandardMaterial color="#e8bca0" roughness={0.58} />
            </mesh>
          </group>

          {/* Right Arm (holds baton when fighting/confronting) */}
          <group ref={rightArmRef} position={[0.255, 1.44, 0]}>
            <mesh position={[0, -0.24, 0]} castShadow>
              <cylinderGeometry args={[0.055, 0.044, 0.48, 10]} />
              <meshStandardMaterial color="#1e3a5f" roughness={0.54} />
            </mesh>
            <mesh position={[0.03, -0.12, 0]}>
              <boxGeometry args={[0.03, 0.065, 0.018]} />
              <meshStandardMaterial color="#e6be4c" roughness={0.24} metalness={0.85} />
            </mesh>
            <mesh position={[0, -0.50, 0.02]}>
              <sphereGeometry args={[0.044, 10, 10]} />
              <meshStandardMaterial color="#e8bca0" roughness={0.58} />
            </mesh>
          </group>

          {/* Neck, Head, Aviator Glasses & Peaked Police Cap */}
          <mesh position={[0, 1.54, 0]}>
            <cylinderGeometry args={[0.055, 0.062, 0.1, 10]} />
            <meshStandardMaterial color="#e8bca0" roughness={0.58} />
          </mesh>
          <group ref={headRef} position={[0, 1.66, 0]}>
            <mesh scale={[0.95, 1.06, 0.98]} castShadow>
              <sphereGeometry args={[0.126, 14, 12]} />
              <meshStandardMaterial color="#e8bca0" roughness={0.58} />
            </mesh>
            <mesh position={[0, 0.02, -0.03]} scale={[1, 0.85, 1]}>
              <sphereGeometry args={[0.128, 12, 10]} />
              <meshStandardMaterial color="#1f1814" roughness={0.5} />
            </mesh>
            {/* Dark Aviator Sunglasses */}
            <mesh position={[-0.046, 0.015, 0.118]}>
              <boxGeometry args={[0.056, 0.034, 0.016]} />
              <meshStandardMaterial color="#12151c" roughness={0.14} metalness={0.45} />
            </mesh>
            <mesh position={[0.046, 0.015, 0.118]}>
              <boxGeometry args={[0.056, 0.034, 0.016]} />
              <meshStandardMaterial color="#12151c" roughness={0.14} metalness={0.45} />
            </mesh>
            <mesh position={[0, 0.022, 0.12]}>
              <boxGeometry args={[0.03, 0.008, 0.014]} />
              <meshStandardMaterial color="#e6be4c" roughness={0.22} metalness={0.9} />
            </mesh>
            {/* Peaked Police Officer Cap with Gold Cord, Black Visor & Star Crest */}
            <mesh position={[0, 0.095, -0.005]}>
              <cylinderGeometry args={[0.132, 0.132, 0.055, 16]} />
              <meshStandardMaterial color="#142642" roughness={0.48} />
            </mesh>
            <mesh position={[0, 0.155, -0.015]}>
              <cylinderGeometry args={[0.172, 0.134, 0.075, 16]} />
              <meshStandardMaterial color="#142642" roughness={0.48} />
            </mesh>
            <mesh position={[0, 0.082, 0.002]}>
              <cylinderGeometry args={[0.136, 0.136, 0.018, 16]} />
              <meshStandardMaterial color="#e6be4c" roughness={0.22} metalness={0.9} />
            </mesh>
            <mesh position={[0, 0.074, 0.115]} rotation={[0.18, 0, 0]}>
              <boxGeometry args={[0.21, 0.018, 0.13]} />
              <meshStandardMaterial color="#12151c" roughness={0.14} metalness={0.45} />
            </mesh>
            <mesh position={[0, 0.145, 0.145]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.028, 0.028, 0.016, 8]} />
              <meshStandardMaterial color="#e6be4c" roughness={0.22} metalness={0.9} />
            </mesh>
            <mesh position={[0, 0.145, 0.152]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.014, 0.014, 0.018, 6]} />
              <meshStandardMaterial color="#c81e2b" roughness={0.38} />
            </mesh>
          </group>
        </group>
      )}
    </group>
  );
}

/**
 * Mounts all 4 shared Police-Uniformed Mall Security Guards at the 4 Main Hall Entrances.
 */
export function HallSecurityGuards() {
  return (
    <group name="mall-hall-security-guards">
      {HALL_SECURITY_GUARD_STATIONS.map((station) => (
        <SingleHallSecurityGuard key={station.id} station={station} />
      ))}
    </group>
  );
}
