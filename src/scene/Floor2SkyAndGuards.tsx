import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { NormalizedGlbProp } from './NormalizedGlbProp';
import { preloadSafeGLTF } from './safeTextureLoader';
import { FLOOR2_DECK_Y, isPointInsideElevatorCabinA, resolveFloor2Position } from './verticalTransportState';
import createRainbowFlameVFX from '../vfx/rainbow-flame';
import { livePlayerTransform } from './characterRefinement';
import { LIVE_NPC_COLLIDERS } from './mallLayout';
import { liveCombatBus } from './combatState';
import { soundManager } from '../audio/soundManager';
import { useFloorIsolationState } from './MallLodEngine';
import { disposeSubtreeGpuResources } from './gpuStreamingScheduler';
import { useGameStore } from '../store/useGameStore';
import {
  HELICOPTER_HOME,
  PHOENIX_HOME,
  canHelicopterLandAt,
  canPhoenixLandAt,
  computePhoenixBobY,
  dropAk47At,
  findSafeHelicopterDismountPos,
  findSafePhoenixDismountPos,
  liveFloor2State,
  notifyFloor2State,
  playAk47GunshotSfx,
  playPhoenixCrySfx,
  playPhoenixWingFlapSfx,
  resolveHelicopterFlightCollision,
  resolvePhoenixFlightCollision,
  setHelicopterRotorAudio,
  subscribeFloor2State
} from './floor2FlightAndWeaponState';

interface TracerBolt {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

const HELI_GUARD_POSTS = [
  { id: 'f2_heli_guard_north', x: 35.2, z: -3.4, rotY: -Math.PI * 0.35 },
  { id: 'f2_heli_guard_south', x: 35.2, z: 3.4, rotY: -Math.PI * 0.65 }
] as const;

const _heliCanopyGlassNodes = new Set(['Object_8', 'Object_9', 'Object_10', 'Object_11']);
const _heliCanopyGlassMatName = 'e7f67ba2-c63b-4a72-9890-295b2fc09ece';

/**
 * Dedicated 1.0x-scaled Rigged Helicopter (`MB_TrucThang.glb` — AW249 Fenice):
 * - 100% solid opaque military hull/fuselage (fixes source GLB BLEND transparency) + crystal-clear
 *   front cockpit canopy glass (`Object_8..Object_11`) so the pilot is clearly visible from side & front!
 * - Landing skids rest 100% flush on `y = 0` (`FLOOR2_DECK_Y`) when parked.
 * - Nose points along local `+Z` (`HELICOPTER_HOME.rotY = -Math.PI / 2` aims nose directly toward the Escalator).
 * - Repivots true Main Rotor (`Object_3`) & Tail Rotor (`Object_27`) around their centers.
 * - Places the pilot cleanly in the FRONT NOSE cockpit seat (`Z ~ +3.30`) gripping the cyclic & collective sticks!
 */
function RiggedHelicopterModel() {
  const [rootObj, setRootObj] = useState<THREE.Group | null>(null);
  const mainRotorRef = useRef<THREE.Group | null>(null);
  const tailRotorRef = useRef<THREE.Group | null>(null);
  const cyclicStickRef = useRef<THREE.Group | null>(null);
  const collectiveRef = useRef<THREE.Group | null>(null);
  const [seatPos, setSeatPos] = useState<[number, number, number]>([0, 1.85, 3.30]);

  useEffect(() => {
    let cancelled = false;
    preloadSafeGLTF('/models/shops/khuvuc/MB_TrucThang.glb')
      .then((gltf) => {
        if (cancelled || !gltf?.scene) return;
        const cloned = SkeletonUtils.clone(gltf.scene);
        cloned.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) {
            const m = node as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
            m.frustumCulled = false;
            const isCockpitGlass = _heliCanopyGlassNodes.has(m.name);
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of mats) {
              const sm = mat as THREE.MeshStandardMaterial | null;
              if (!sm) continue;
              if (sm.map) sm.map.colorSpace = THREE.SRGBColorSpace;
              const isGlassMat =
                isCockpitGlass ||
                sm.name === _heliCanopyGlassMatName ||
                (sm.name && /glass|canopy|window/i.test(sm.name));
              if (isGlassMat) {
                // Crystal-clear lightly tinted cockpit canopy glass so pilot is clearly visible from side & front!
                sm.transparent = true;
                sm.opacity = 0.22;
                sm.depthWrite = false;
                sm.roughness = 0.08;
                sm.metalness = 0.16;
                sm.needsUpdate = true;
              } else {
                // Force 100% solid opaque hull/fuselage/tail/skids (never ghost-transparent!)
                sm.transparent = false;
                sm.opacity = 1.0;
                sm.alphaTest = 0;
                sm.depthWrite = true;
                sm.needsUpdate = true;
              }
            }
          }
        });

        // Wrap at 1.0x scale (50% of previous 2.0x) with nose pointing naturally along +Z (forward)!
        const holder = new THREE.Group();
        holder.name = 'heli-scaled-holder';
        const inner = new THREE.Group();
        inner.scale.setScalar(1.0);
        inner.rotation.y = 0;
        inner.add(cloned);
        holder.add(inner);
        holder.updateMatrixWorld(true);

        // Ground landing skids 100% flush onto y = 0.00 (FLOOR2_DECK_Y) with zero gap & zero sinking!
        const fullBox = new THREE.Box3().setFromObject(inner);
        inner.position.y = -fullBox.min.y;
        holder.updateMatrixWorld(true);

        // Locate true Main Rotor (node Object_3) & Tail Rotor (node Object_27) and front canopy bounds (Object_8..11)
        let mainRotorMesh: THREE.Object3D | null = null;
        let tailRotorMesh: THREE.Object3D | null = null;
        const cockpitBox = new THREE.Box3();
        let hasCockpit = false;
        const tmpBox = new THREE.Box3();
        const tmpSize = new THREE.Vector3();

        cloned.traverse((node) => {
          if (!(node as THREE.Mesh).isMesh) return;
          if (node.name === 'Object_3') {
            mainRotorMesh = node;
          } else if (node.name === 'Object_27') {
            tailRotorMesh = node;
          }
          if (_heliCanopyGlassNodes.has(node.name)) {
            tmpBox.setFromObject(node);
            cockpitBox.union(tmpBox);
            hasCockpit = true;
          }
        });

        // Fallback main rotor detection if mesh name differs
        if (!mainRotorMesh) {
          let widest = 0;
          cloned.traverse((node) => {
            if (!(node as THREE.Mesh).isMesh) return;
            tmpBox.setFromObject(node);
            tmpBox.getSize(tmpSize);
            if (tmpSize.x > widest && tmpSize.y < tmpSize.x * 0.15) {
              widest = tmpSize.x;
              mainRotorMesh = node;
            }
          });
        }

        // Helper: repivot a rotor mesh inside a centered Group so rotating it spins cleanly in place!
        const repivotRotor = (mesh: THREE.Object3D | null): THREE.Group | null => {
          if (!mesh || !mesh.parent) return null;
          mesh.updateMatrixWorld(true);
          const parent = mesh.parent;
          const mBox = new THREE.Box3().setFromObject(mesh);
          const worldCenter = mBox.getCenter(new THREE.Vector3());
          const localCenter = parent.worldToLocal(worldCenter.clone());
          const pivot = new THREE.Group();
          pivot.position.copy(localCenter);
          parent.add(pivot);
          pivot.updateMatrixWorld(true);
          pivot.attach(mesh);
          return pivot;
        };

        mainRotorRef.current = repivotRotor(mainRotorMesh);
        tailRotorRef.current = repivotRotor(tailRotorMesh);

        // Compute exact FRONT NOSE cockpit seat position inside canopy glass (Object_8..Object_11, Z = +1.14..+4.32)!
        if (hasCockpit && !cockpitBox.isEmpty()) {
          const cCenter = cockpitBox.getCenter(new THREE.Vector3());
          const seatX = cCenter.x;
          const seatY = THREE.MathUtils.lerp(cockpitBox.min.y, cockpitBox.max.y, 0.30);
          const seatZ = THREE.MathUtils.lerp(cockpitBox.min.z, cockpitBox.max.z, 0.68);
          liveFloor2State.heliSeatLocal = { x: seatX, y: seatY, z: seatZ };
          setSeatPos([seatX, seatY, seatZ]);
        } else {
          const seatX = 0;
          const seatY = 1.85;
          const seatZ = 3.30;
          liveFloor2State.heliSeatLocal = { x: seatX, y: seatY, z: seatZ };
          setSeatPos([seatX, seatY, seatZ]);
        }

        setRootObj(holder);
      })
      .catch((err) => {
        if (!cancelled) console.warn('[RiggedHelicopterModel] Load error:', err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const rpm = liveFloor2State.heliRotorRpm;
    if (rpm > 0.002) {
      if (mainRotorRef.current) {
        mainRotorRef.current.rotation.y += dt * (2.5 + rpm * 26.0);
      }
      if (tailRotorRef.current) {
        tailRotorRef.current.rotation.x += dt * (4.0 + rpm * 38.0);
      }
    }
    if (cyclicStickRef.current) {
      cyclicStickRef.current.rotation.x = THREE.MathUtils.lerp(
        cyclicStickRef.current.rotation.x,
        liveFloor2State.helicopter.pitch * 1.4,
        dt * 10
      );
      cyclicStickRef.current.rotation.z = THREE.MathUtils.lerp(
        cyclicStickRef.current.rotation.z,
        liveFloor2State.helicopter.roll * 1.1,
        dt * 10
      );
    }
    if (collectiveRef.current) {
      const wantLift =
        liveFloor2State.activeMount === 'helicopter' &&
        (liveFloor2State.mountPhase === 'flying' || liveFloor2State.mountPhase === 'starting')
          ? -0.35
          : 0.05;
      collectiveRef.current.rotation.x = THREE.MathUtils.lerp(
        collectiveRef.current.rotation.x,
        wantLift,
        dt * 6
      );
    }
  });

  if (!rootObj) return null;

  return (
    <group name="rigged-helicopter-1x">
      <primitive object={rootObj} />
      {/* 3D Cockpit Cyclic Control Stick (right hand grip directly in front of pilot!) */}
      <group
        ref={cyclicStickRef}
        position={[seatPos[0] + 0.03, seatPos[1] + 0.02, seatPos[2] + 0.34]}
        name="heli-cyclic-stick"
      >
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.014, 0.018, 0.32, 10]} />
          <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.55} />
        </mesh>
        <mesh position={[0, 0.34, -0.015]} rotation={[0.25, 0, 0]}>
          <capsuleGeometry args={[0.020, 0.085, 6, 10]} />
          <meshStandardMaterial color="#0f172a" roughness={0.65} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.39, -0.01]}>
          <sphereGeometry args={[0.016, 8, 8]} />
          <meshStandardMaterial color="#ef4444" roughness={0.35} metalness={0.2} />
        </mesh>
      </group>

      {/* 3D Cockpit Collective Pitch Lever (left hand grip beside pilot's left hip!) */}
      <group
        ref={collectiveRef}
        position={[seatPos[0] - 0.28, seatPos[1] + 0.05, seatPos[2] + 0.04]}
        name="heli-collective-lever"
      >
        <mesh position={[0, 0.05, 0.18]} rotation={[Math.PI / 2 - 0.32, 0, 0]}>
          <cylinderGeometry args={[0.013, 0.016, 0.36, 10]} />
          <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.55} />
        </mesh>
        <mesh position={[0, 0.11, 0.36]} rotation={[Math.PI / 2 - 0.32, 0, 0]}>
          <capsuleGeometry args={[0.020, 0.095, 6, 10]} />
          <meshStandardMaterial color="#0f172a" roughness={0.68} metalness={0.15} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Soft diffuse radial-gradient contact shadow projected on Floor 2 under the Helicopter
 * whenever parked or hovering near the deck (no circular helipad ring!).
 */
function HelicopterGroundShadow() {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);

  const shadowTex = useMemo(() => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size * 0.5);
      grad.addColorStop(0.0, 'rgba(15, 23, 42, 0.62)');
      grad.addColorStop(0.45, 'rgba(15, 23, 42, 0.34)');
      grad.addColorStop(0.78, 'rgba(15, 23, 42, 0.10)');
      grad.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      shadowTex.dispose();
    };
  }, [shadowTex]);

  useFrame(() => {
    const mesh = meshRef.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;
    const h = liveFloor2State.helicopter;
    const alt = Math.max(0, h.y - FLOOR2_DECK_Y);
    const fade = THREE.MathUtils.clamp(1.0 - alt / 5.2, 0, 1);
    const visible = fade > 0.02;
    mesh.visible = visible;
    if (!visible) return;
    mesh.position.set(h.x, FLOOR2_DECK_Y + 0.015, h.z);
    mesh.rotation.set(-Math.PI / 2, 0, -h.rotY);
    const spread = 1.0 + alt * 0.10;
    mesh.scale.set(spread, spread, 1);
    mat.opacity = 0.52 * fade * fade;
  });

  return (
    <mesh
      ref={meshRef}
      name="helicopter-soft-ground-shadow"
      position={[HELICOPTER_HOME.x, FLOOR2_DECK_Y + 0.015, HELICOPTER_HOME.z]}
      rotation={[-Math.PI / 2, 0, -HELICOPTER_HOME.rotY]}
      renderOrder={1}
    >
      <planeGeometry args={[4.4, 8.8]} />
      <meshBasicMaterial
        ref={matRef}
        map={shadowTex}
        transparent
        opacity={0.52}
        depthWrite={false}
      />
    </mesh>
  );
}

const _phxEul = new THREE.Euler();
const _phxQuat = new THREE.Quaternion();

interface BoneRest {
  bone: THREE.Bone;
  rest: THREE.Quaternion;
}

function applyPhxBoneDelta(entry: BoneRest | undefined, rx: number, ry: number, rz: number) {
  if (!entry) return;
  _phxEul.set(rx, ry, rz, 'XYZ');
  _phxQuat.setFromEuler(_phxEul);
  entry.bone.quaternion.copy(entry.rest).multiply(_phxQuat);
}

/**
 * Fully Rigged Magical Phoenix (`HOT_ChimPhuong.glb`) with live procedural bone animation:
 * - Graceful neck & head look-around + blinking glowing golden eyes + subtle jaw breath
 * - Sweeping phase-lagged wing flaps (gentle idle rustle on perch, powerful beats while flying)
 * - Smooth leg/claw tucking upward under belly during flight (`co chân khi bay`)
 * - Flowing tail plume wave
 */
function RiggedPhoenixModel() {
  const [sceneObj, setSceneObj] = useState<THREE.Object3D | null>(null);
  const bonesRef = useRef<{
    neck: BoneRest[];
    head?: BoneRest;
    jaw?: BoneRest;
    wingsL: BoneRest[];
    wingsR: BoneRest[];
    legsL: BoneRest[];
    legsR: BoneRest[];
    tail: BoneRest[];
    eyeMeshes: THREE.Mesh[];
  }>({
    neck: [],
    wingsL: [],
    wingsR: [],
    legsL: [],
    legsR: [],
    tail: [],
    eyeMeshes: []
  });
  const legTuckRef = useRef(0);
  const blinkStateRef = useRef({ nextAt: 2.2, until: 0 });
  const prevFlapSinRef = useRef(0);
  const nextCryAtRef = useRef(5.5);

  useEffect(() => {
    let cancelled = false;
    preloadSafeGLTF('/models/shops/khuvuc/HOT_ChimPhuong.glb')
      .then((gltf) => {
        if (cancelled || !gltf?.scene) return;
        const cloned = SkeletonUtils.clone(gltf.scene);
        const neck: BoneRest[] = [];
        const wingsL: BoneRest[] = [];
        const wingsR: BoneRest[] = [];
        const legsL: BoneRest[] = [];
        const legsR: BoneRest[] = [];
        const tail: BoneRest[] = [];
        const eyeMeshes: THREE.Mesh[] = [];
        let head: BoneRest | undefined;
        let jaw: BoneRest | undefined;

        cloned.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) {
            const m = node as THREE.Mesh;
            m.castShadow = false;
            m.receiveShadow = true;
            m.frustumCulled = true;
            const nm = (m.name || '').toLowerCase();
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const rawMat of mats) {
              if (!(rawMat instanceof THREE.MeshStandardMaterial)) continue;
              const mn = (rawMat.name || '').toLowerCase();
              // Natural plumage finish (no artificial sparkle/emissive glow!)
              rawMat.emissive.setRGB(0, 0, 0);
              rawMat.emissiveIntensity = 0;
              rawMat.roughness = Math.min(rawMat.roughness, 0.52);
              const isEdgeFeather =
                nm.includes('wing') ||
                nm.includes('tail') ||
                nm.includes('feather') ||
                mn.includes('wing') ||
                mn.includes('tail') ||
                mn.includes('alpha') ||
                Boolean(rawMat.alphaMap);
              if (isEdgeFeather) {
                rawMat.transparent = true;
                rawMat.opacity = 0.88;
                rawMat.alphaTest = 0.06;
                rawMat.side = THREE.DoubleSide;
              }
              rawMat.needsUpdate = true;
            }
          }
          if ((node as THREE.Bone).isBone) {
            const b = node as THREE.Bone;
            const entry: BoneRest = { bone: b, rest: b.quaternion.clone() };
            const n = b.name;
            if (n.startsWith('b_Neck_')) neck.push(entry);
            else if (n.startsWith('b_Head_')) head = entry;
            else if (n.startsWith('B_Jaw_')) jaw = entry;
            else if (n.startsWith('B_Left_Wing_')) wingsL.push(entry);
            else if (n.startsWith('B_Right_Wing_')) wingsR.push(entry);
            else if (n.includes('Left_Thigh') || n.includes('Left_Calf') || n.includes('Left_Foot')) {
              legsL.push(entry);
            } else if (n.includes('Right_Thigh') || n.includes('Right_Calf') || n.includes('Right_Foot')) {
              legsR.push(entry);
            } else if (n.startsWith('B_Tail_')) {
              tail.push(entry);
            }
          }
        });

        // Attach 2 luminous amber-gold Phoenix eyes onto head bone so they blink naturally!
        if (head) {
          const eyeMat = new THREE.MeshStandardMaterial({
            color: '#fef08a',
            emissive: '#f59e0b',
            emissiveIntensity: 2.6,
            roughness: 0.12,
            toneMapped: false
          });
          const eyeGeo = new THREE.SphereGeometry(0.022, 10, 8);
          for (const side of [-1, 1]) {
            const eye = new THREE.Mesh(eyeGeo, eyeMat);
            eye.position.set(side * 0.055, 0.03, 0.08);
            head.bone.add(eye);
            eyeMeshes.push(eye);
          }
        }

        bonesRef.current = { neck, head, jaw, wingsL, wingsR, legsL, legsR, tail, eyeMeshes };
        setSceneObj(cloned);
      })
      .catch(() => {
        // Fallback silently
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    const t = clock.getElapsedTime();
    const b = bonesRef.current;
    const isFlying =
      liveFloor2State.activeMount === 'phoenix' &&
      (liveFloor2State.mountPhase === 'flying' ||
        liveFloor2State.mountPhase === 'landing' ||
        liveFloor2State.mountPhase === 'returning');

    // 1. Eye Blinking (every 2.4..5.0s)
    const bs = blinkStateRef.current;
    if (t >= bs.nextAt) {
      bs.until = t + 0.14;
      bs.nextAt = t + 2.4 + Math.abs(Math.sin(t * 7.3)) * 2.6;
    }
    const eyeScaleY = t < bs.until ? 0.12 : 1.0;
    for (let i = 0; i < b.eyeMeshes.length; i++) {
      b.eyeMeshes[i].scale.y = eyeScaleY;
    }

    // 2. Neck, Head & Jaw organic motion
    const neckYaw = isFlying ? Math.sin(t * 1.4) * 0.08 : Math.sin(t * 0.85) * 0.22;
    const neckPitch = isFlying ? -0.10 + Math.sin(t * 5.6) * 0.04 : Math.sin(t * 1.5) * 0.07;
    for (let i = 0; i < b.neck.length; i++) {
      const f = (i + 1) / Math.max(1, b.neck.length);
      applyPhxBoneDelta(b.neck[i], neckPitch * f * 0.55, neckYaw * f * 0.5, 0);
    }
    applyPhxBoneDelta(b.head, neckPitch * 0.65, neckYaw * 0.85, Math.sin(t * 0.9) * 0.06);
    applyPhxBoneDelta(b.jaw, Math.max(0, Math.sin(t * 2.4)) * 0.12, 0, 0);

    // 3. Fluid Undulating Wing Flaps (graceful phase-lagged wave from shoulder to feather tips!)
    const flapFreq = isFlying ? 5.6 : 1.7;
    const flapAmp = isFlying ? 0.56 : 0.10;
    const primarySin = Math.sin(t * flapFreq);
    for (let i = 0; i < b.wingsL.length; i++) {
      const ratio = i / Math.max(1, b.wingsL.length - 1);
      const phaseLag = i * (isFlying ? 0.32 : 0.18);
      const beat = Math.sin(t * flapFreq - phaseLag) * flapAmp * (0.58 + ratio * 0.62);
      const featherCurl = Math.cos(t * flapFreq - phaseLag) * (isFlying ? 0.18 : 0.04) * ratio;
      applyPhxBoneDelta(b.wingsL[i], featherCurl, 0, beat);
    }
    for (let i = 0; i < b.wingsR.length; i++) {
      const ratio = i / Math.max(1, b.wingsR.length - 1);
      const phaseLag = i * (isFlying ? 0.32 : 0.18);
      const beat = Math.sin(t * flapFreq - phaseLag) * flapAmp * (0.58 + ratio * 0.62);
      const featherCurl = Math.cos(t * flapFreq - phaseLag) * (isFlying ? 0.18 : 0.04) * ratio;
      applyPhxBoneDelta(b.wingsR[i], featherCurl, 0, -beat);
    }

    // 3B. Synchronized Wing-Flap Whoosh SFX on each downstroke while flying + Periodic Echoing Phoenix Cry!
    const distToPlayer = Math.hypot(
      livePlayerTransform.x - liveFloor2State.phoenix.x,
      livePlayerTransform.z - liveFloor2State.phoenix.z
    );
    const playerOnFloor2 = livePlayerTransform.y >= FLOOR2_DECK_Y - 1.5;
    if (isFlying && prevFlapSinRef.current >= 0 && primarySin < 0) {
      playPhoenixWingFlapSfx(1.0);
    }
    prevFlapSinRef.current = primarySin;

    if (playerOnFloor2 && (isFlying || distToPlayer < 16) && t >= nextCryAtRef.current) {
      playPhoenixCrySfx();
      nextCryAtRef.current = t + 11.5 + Math.abs(Math.sin(t * 3.17)) * 6.5;
    }

    // 4. Leg & Claw Tucking when Flying ("co chân khi bay")
    const targetTuck = isFlying ? 1 : 0;
    legTuckRef.current += (targetTuck - legTuckRef.current) * Math.min(1, dt * 6.5);
    const tuck = legTuckRef.current;
    for (let i = 0; i < b.legsL.length; i++) {
      const nm = b.legsL[i].bone.name;
      const rx = nm.includes('Thigh') ? -0.95 * tuck : nm.includes('Calf') ? 1.15 * tuck : -0.65 * tuck;
      applyPhxBoneDelta(b.legsL[i], rx, 0, 0);
    }
    for (let i = 0; i < b.legsR.length; i++) {
      const nm = b.legsR[i].bone.name;
      const rx = nm.includes('Thigh') ? -0.95 * tuck : nm.includes('Calf') ? 1.15 * tuck : -0.65 * tuck;
      applyPhxBoneDelta(b.legsR[i], rx, 0, 0);
    }

    // 5. Flowing Tail Plumes
    const tailWave = isFlying ? 0.16 : 0.06;
    for (let i = 0; i < b.tail.length; i++) {
      applyPhxBoneDelta(
        b.tail[i],
        Math.sin(t * (isFlying ? 5.2 : 1.6) - i * 0.4) * tailWave,
        Math.cos(t * 1.3 - i * 0.35) * tailWave * 0.5,
        0
      );
    }
  });

  if (!sceneObj) return null;
  return (
    <group>
      <primitive object={sceneObj} />
    </group>
  );
}

/**
 * Rainbow Flame VFX placed on the Floor 2 deck directly underneath the Phoenix,
 * sized to match the Phoenix's ground shadow footprint when perched, and smoothly
 * fading/hiding away as soon as the Phoenix takes flight.
 */
function PhoenixGroundRainbowFlameVfx() {
  const hostRef = useRef<THREE.Group>(null);
  const visScaleRef = useRef(1);
  const wasFlyingRef = useRef(false);
  const fxRef = useRef<ReturnType<typeof createRainbowFlameVFX> | null>(null);
  const [fxGroup, setFxGroup] = useState<THREE.Group | null>(null);

  useEffect(() => {
    const instance = createRainbowFlameVFX({
      size: 0.21,
      speed: 1.0,
      duration: 8,
      quality: 'medium',
      intensity: 0.25,
      glowIntensity: 0.18,
      starIntensity: 0.20,
      density: 0.85
    });
    // Enforce exact 20% transparency/intensity across all flame shaders & materials
    instance.group.traverse((obj) => {
      const mat = (obj as THREE.Mesh | THREE.Sprite | THREE.Points).material as
        | (THREE.Material & { opacity?: number; uniforms?: Record<string, { value: number }> })
        | undefined;
      if (!mat) return;
      mat.transparent = true;
      mat.depthWrite = false;
      if (typeof mat.opacity === 'number') {
        mat.opacity = 0.20;
      }
      if (mat.uniforms?.uIntensity) {
        mat.uniforms.uIntensity.value = 0.20;
      }
      mat.needsUpdate = true;
    });
    fxRef.current = instance;
    setFxGroup(instance.group);
    return () => {
      fxRef.current = null;
      setFxGroup(null);
      try {
        instance.dispose();
      } catch {
        // already disposed
      }
    };
  }, []);

  useFrame((_, rawDelta) => {
    const host = hostRef.current;
    const fx = fxRef.current;
    if (!host || !fx) return;
    const dt = Math.min(0.05, rawDelta);
    const st = liveFloor2State;

    const isAirborne =
      (st.activeMount === 'phoenix' &&
        (st.mountPhase === 'flying' || st.mountPhase === 'returning')) ||
      st.phoenix.y > FLOOR2_DECK_Y + 0.45;

    try {
      // Re-ignite cleanly whenever the Phoenix lands back on the Floor 2 deck
      if (wasFlyingRef.current && !isAirborne) {
        fx.reset();
      }
      wasFlyingRef.current = isAirborne;

      const targetScale = isAirborne ? 0 : 1;
      visScaleRef.current = THREE.MathUtils.damp(visScaleRef.current, targetScale, isAirborne ? 6.5 : 5.0, dt);

      if (visScaleRef.current < 0.015) {
        host.visible = false;
        return;
      }

      host.visible = true;
      host.position.set(st.phoenix.x, FLOOR2_DECK_Y + 0.03, st.phoenix.z);
      host.scale.setScalar(visScaleRef.current);

      if (fx.finished) {
        fx.reset();
      }
      fx.update(dt);
    } catch {
      fxRef.current = null;
    }
  });

  if (!fxGroup) return null;

  return (
    <group
      ref={hostRef}
      name="phoenix-ground-rainbow-flame-vfx"
      position={[PHOENIX_HOME.x, FLOOR2_DECK_Y + 0.03, PHOENIX_HOME.z]}
    >
      <primitive object={fxGroup} />
    </group>
  );
}

/**
 * Floor 2 Interactive Sky & Guards Stage (Lazy-loaded ONLY when activeFloor === 2 or flying!):
 * 1) Rigged Magical Phoenix (`HOT_ChimPhuong.glb`) perched outside Floor 2 Glass Elevator exit
 * 2) Helicopter (`MB_TrucThang.glb`) with built-in blades & startup lights at East Escalator landing
 * 3) 2 `LinhCS.glb` Soldier Guards guarding the Helicopter -> Punching either drops `SUNG_Aka47.glb`!
 * 4) Dropped AK-47 pickup + equipped rifle tracking + live tracer bullets when firing!
 */
export function Floor2SkyAndGuards() {
  const floorIso = useFloorIsolationState();
  const [uiTick, setUiTick] = useState(0);
  const floor2MountGroupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    return subscribeFloor2State(() => setUiTick((v) => v + 1));
  }, []);

  const isRidingFloor2Mount = liveFloor2State.activeMount !== 'none';
  const shouldMountFloor2 = floorIso.mountFloor2Details || isRidingFloor2Mount;
  const f2Stage: 0 | 1 | 2 | 3 = isRidingFloor2Mount ? 3 : floorIso.floor2Stage;

  // Explicitly dispose all cloned Floor 2 GPU geometries, materials & textures when leaving Floor 2!
  useEffect(() => {
    if (!shouldMountFloor2) return;
    return () => {
      if (floor2MountGroupRef.current) {
        disposeSubtreeGpuResources(floor2MountGroupRef.current);
      }
    };
  }, [shouldMountFloor2]);

  const phoenixRef = useRef<THREE.Group>(null);
  const heliRef = useRef<THREE.Group>(null);
  const akDropRef = useRef<THREE.Group>(null);
  const akEquippedRef = useRef<THREE.Group>(null);
  const akMuzzleFlashRef = useRef<THREE.Mesh>(null);
  const akRecoilRef = useRef(0);
  const guardRefs = useRef<Array<THREE.Group | null>>([null, null]);
  const guardStaggerRef = useRef<number[]>([0, 0]);
  const lastAttackSeqRef = useRef(liveCombatBus.attackSeq);

  const keysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => keysRef.current.add(e.code);
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    if (!shouldMountFloor2) return;
    for (const g of HELI_GUARD_POSTS) {
      LIVE_NPC_COLLIDERS.set(g.id, { x: g.x, z: g.z, radius: 0.38, isStaff: true });
    }
    return () => {
      for (const g of HELI_GUARD_POSTS) {
        LIVE_NPC_COLLIDERS.delete(g.id);
      }
    };
  }, [shouldMountFloor2]);

  const tracersRef = useRef<TracerBolt[]>(
    Array.from({ length: 10 }, () => ({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }))
  );
  const tracerMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const lastFireSeqRef = useRef(liveFloor2State.ak47FireSeq);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    const t = clock.getElapsedTime();
    const st = liveFloor2State;

    // ── 1. AK-47 EQUIPPED TRACKING, RECOIL & TRACER BOLTS (works on ALL floors!) ──
    if (st.ak47FireSeq !== lastFireSeqRef.current) {
      lastFireSeqRef.current = st.ak47FireSeq;
      akRecoilRef.current = 1.0;
      playAk47GunshotSfx();
      const yaw = livePlayerTransform.rotY;
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      const slot = tracersRef.current.find((b) => !b.active) ?? tracersRef.current[0];
      slot.active = true;
      slot.x = livePlayerTransform.x + fwdX * 0.78;
      slot.y = livePlayerTransform.y + 1.24;
      slot.z = livePlayerTransform.z + fwdZ * 0.78;
      slot.vx = fwdX * 36.0;
      slot.vy = 0;
      slot.vz = fwdZ * 36.0;
      slot.life = 0.65;
    }

    if (akRecoilRef.current > 0) {
      akRecoilRef.current = Math.max(0, akRecoilRef.current - dt * 9.5);
    }

    if (akEquippedRef.current) {
      if (st.ak47Equipped && st.activeMount === 'none') {
        const yaw = livePlayerTransform.rotY;
        const fwdX = Math.sin(yaw);
        const fwdZ = Math.cos(yaw);
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);
        const kick = akRecoilRef.current * 0.055;
        akEquippedRef.current.visible = true;
        akEquippedRef.current.position.set(
          livePlayerTransform.x + fwdX * (0.34 - kick) - rightX * 0.14,
          livePlayerTransform.y + 1.20 + akRecoilRef.current * 0.015,
          livePlayerTransform.z + fwdZ * (0.34 - kick) - rightZ * 0.14
        );
        akEquippedRef.current.rotation.set(-akRecoilRef.current * 0.08, yaw, 0, 'YXZ');
        if (akMuzzleFlashRef.current) {
          akMuzzleFlashRef.current.visible = akRecoilRef.current > 0.52;
          akMuzzleFlashRef.current.rotation.z = t * 32;
        }
      } else {
        akEquippedRef.current.visible = false;
      }
    }

    for (let i = 0; i < tracersRef.current.length; i++) {
      const b = tracersRef.current[i];
      const mesh = tracerMeshRefs.current[i];
      if (!mesh) continue;
      if (!b.active) {
        if (mesh.visible) mesh.visible = false;
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        mesh.visible = false;
      } else {
        mesh.visible = true;
        mesh.position.set(b.x, b.y, b.z);
        mesh.rotation.y = Math.atan2(b.vx, b.vz);
      }
    }

    if (!shouldMountFloor2) return;

    const px = livePlayerTransform.x;
    const py = livePlayerTransform.y;
    const pz = livePlayerTransform.z;

    // ── 2. PROXIMITY DETECTION (MUST EXIT ELEVATOR CABIN BEFORE PHOENIX MOUNT APPEARS!) ──
    let nearMount: 'none' | 'phoenix' | 'helicopter' = 'none';
    if (st.activeMount === 'none' && py >= FLOOR2_DECK_Y - 1.2 && !isPointInsideElevatorCabinA(px, pz)) {
      const distFromElevCenter = Math.hypot(px - -18.5, pz - 0);
      const dPhx = Math.hypot(px - st.phoenix.x, pz - st.phoenix.z);
      const dHeli = Math.hypot(px - st.helicopter.x, pz - st.helicopter.z);
      if (distFromElevCenter > 3.0 && dPhx < 2.75) {
        nearMount = 'phoenix';
      } else if (dHeli < 4.2) {
        nearMount = 'helicopter';
      }
    }
    if (nearMount !== st.nearbyMount) {
      st.nearbyMount = nearMount;
      notifyFloor2State();
    }

    const nearAk =
      st.ak47Dropped &&
      !st.ak47Equipped &&
      Math.hypot(px - st.ak47DropX, pz - st.ak47DropZ) < 2.4 &&
      Math.abs(py - FLOOR2_DECK_Y) < 1.5;
    if (nearAk !== st.ak47Nearby) {
      st.ak47Nearby = nearAk;
      notifyFloor2State();
    }

    // ── 3. CLIMB-ON MOUNTING TRANSITION (0.65s) ────────────────────────────
    if (st.activeMount !== 'none' && st.mountPhase === 'mounting') {
      if (st.mountProgress === 0) {
        st.mountStartX = px;
        st.mountStartY = py;
        st.mountStartZ = pz;
      }
      st.mountProgress = Math.min(1, st.mountProgress + dt / 0.65);
      if (st.mountProgress >= 1) {
        if (st.activeMount === 'phoenix') {
          // Phoenix takes off & can be flown immediately once mounted — no separate Fly button needed!
          st.mountPhase = 'flying';
          st.canLandHere = canPhoenixLandAt(st.phoenix.x, st.phoenix.z);
        } else {
          st.mountPhase = 'mounted';
        }
        notifyFloor2State();
      }
    }

    // ── 4. HELICOPTER ENGINE IGNITION, ROTOR SPOOL-UP & SMOOTH LIFTOFF ──────
    let wantHeliRpm = 0.0;
    if (st.activeMount === 'helicopter') {
      if (st.mountPhase === 'starting') {
        // 3.8s realistic startup sequence:
        // 0.00 -> 0.55 (0–2.1s): engine ignition + rotor speeds up from 0 -> 86% on the deck
        // 0.55 -> 1.00 (2.1–3.8s): full 100% RPM + helicopter gently lifts off the floor to +2.4m!
        st.heliStartupProgress = Math.min(1, st.heliStartupProgress + dt / 3.8);
        const sp = st.heliStartupProgress;
        wantHeliRpm = sp < 0.55 ? 0.14 + (sp / 0.55) * 0.74 : 0.88 + ((sp - 0.55) / 0.45) * 0.12;
        if (sp >= 0.55) {
          const liftU = (sp - 0.55) / 0.45;
          const easeLift = liftU * liftU * (3 - 2 * liftU);
          st.helicopter.y = FLOOR2_DECK_Y + easeLift * 2.4;
        } else {
          st.helicopter.y = FLOOR2_DECK_Y;
        }
        if (sp >= 1) {
          st.mountPhase = 'flying';
          st.canLandHere = canHelicopterLandAt(st.helicopter.x, st.helicopter.z);
          notifyFloor2State();
        }
      } else if (st.mountPhase === 'flying' || st.mountPhase === 'returning') {
        wantHeliRpm = 1.0;
      } else if (st.mountPhase === 'landing') {
        wantHeliRpm = 0.72;
      } else {
        // Mounted in cockpit before pressing Fly: engine off (0 RPM) until Fly is pressed!
        wantHeliRpm = 0.0;
      }
    }
    const rpmRate = wantHeliRpm > st.heliRotorRpm ? 1.35 : 0.85;
    st.heliRotorRpm += (wantHeliRpm - st.heliRotorRpm) * Math.min(1, dt * rpmRate);
    // Drive continuous procedural helicopter rotor blade-slap audio dynamically with RPM!
    setHelicopterRotorAudio(st.heliRotorRpm > 0.03, st.heliRotorRpm);

    // ── 5. FLIGHT SIMULATION (PHOENIX & HELICOPTER AROUND FLOOR 2) ──────────
    const stepFlightVehicle = (
      kind: 'phoenix' | 'helicopter',
      v: typeof st.phoenix,
      home: typeof PHOENIX_HOME | typeof HELICOPTER_HOME,
      cruiseSpeed: number
    ) => {
      if (st.activeMount !== kind) {
        v.pitch = THREE.MathUtils.lerp(v.pitch, 0, dt * 6);
        v.roll = THREE.MathUtils.lerp(v.roll, 0, dt * 6);
        return;
      }

      if (st.mountPhase === 'mounted' && kind === 'phoenix') {
        // Movement joystick / WASD moves BOTH Phoenix and rider together even while perched on Floor 2!
        const k = keysRef.current;
        let fwd = 0;
        let turn = 0;
        if (k.has('KeyW') || k.has('ArrowUp')) fwd += 1;
        if (k.has('KeyS') || k.has('ArrowDown')) fwd -= 0.7;
        if (k.has('KeyA') || k.has('ArrowLeft')) turn += 1;
        if (k.has('KeyD') || k.has('ArrowRight')) turn -= 1;

        const moveInput = useGameStore.getState().moveInput;
        if (Math.abs(moveInput.y) > 0.08) fwd += moveInput.y;
        if (Math.abs(moveInput.x) > 0.08) turn += -moveInput.x;

        if (Math.abs(turn) > 0.05) {
          v.rotY += turn * dt * 1.9;
        }
        if (Math.abs(fwd) > 0.05) {
          const nextX = v.x + Math.sin(v.rotY) * fwd * 4.4 * dt;
          const nextZ = v.z + Math.cos(v.rotY) * fwd * 4.4 * dt;
          const [rx, rz] = resolveFloor2Position(v.x, v.z, nextX, nextZ, false);
          v.x = rx;
          v.z = rz;
        }
        v.y = FLOOR2_DECK_Y;
        v.pitch = THREE.MathUtils.lerp(v.pitch, fwd * 0.04, dt * 6);
        v.roll = THREE.MathUtils.lerp(v.roll, -turn * 0.08, dt * 6);
        const canLand = canPhoenixLandAt(v.x, v.z);
        if (canLand !== st.canLandHere) {
          st.canLandHere = canLand;
          notifyFloor2State();
        }
      } else if (st.mountPhase === 'flying') {
        const k = keysRef.current;
        let fwd = 0;
        let turn = 0;
        let lift = 0;
        if (k.has('KeyW') || k.has('ArrowUp')) fwd += 1;
        if (k.has('KeyS') || k.has('ArrowDown')) fwd -= 0.7;
        if (k.has('KeyA') || k.has('ArrowLeft')) turn += 1;
        if (k.has('KeyD') || k.has('ArrowRight')) turn -= 1;
        if (k.has('Space') || k.has('KeyE')) lift += 1;
        if (k.has('ShiftLeft') || k.has('KeyQ')) lift -= 1;

        const moveInput = useGameStore.getState().moveInput;
        if (Math.abs(moveInput.y) > 0.08) fwd += moveInput.y;
        if (Math.abs(moveInput.x) > 0.08) turn += -moveInput.x;

        // Both Phoenix and Helicopter hover cleanly in place when joystick is released
        // so the player can freely fly everywhere on Floor 2 and aim any clear landing spot!
        const effectiveFwd = Math.abs(fwd) > 0.05 ? fwd : 0;
        v.rotY += turn * dt * 1.9;
        const rawX = THREE.MathUtils.clamp(v.x + Math.sin(v.rotY) * effectiveFwd * cruiseSpeed * dt, -56, 56);
        const rawZ = THREE.MathUtils.clamp(v.z + Math.cos(v.rotY) * effectiveFwd * cruiseSpeed * dt, -56, 56);

        const defaultHoverY = kind === 'helicopter' ? FLOOR2_DECK_Y + 2.4 : FLOOR2_DECK_Y + 2.2;
        const targetAlt =
          Math.abs(lift) > 0.05
            ? THREE.MathUtils.clamp(v.y + lift * 4.2 * dt, FLOOR2_DECK_Y + 1.1, 11.2)
            : THREE.MathUtils.lerp(v.y, defaultHoverY, dt * 1.8);
        v.y = targetAlt;
        if (kind === 'phoenix') {
          const [colX, colZ] = resolvePhoenixFlightCollision(rawX, v.y, rawZ);
          v.x = colX;
          v.z = colZ;
        } else {
          const [colX, colZ] = resolveHelicopterFlightCollision(rawX, v.y, rawZ);
          v.x = colX;
          v.z = colZ;
        }
        v.pitch = THREE.MathUtils.lerp(v.pitch, effectiveFwd * 0.14, dt * 6);
        v.roll = THREE.MathUtils.lerp(v.roll, -turn * 0.28, dt * 6);

        const canLand = kind === 'phoenix' ? canPhoenixLandAt(v.x, v.z) : canHelicopterLandAt(v.x, v.z);
        if (canLand !== st.canLandHere) {
          st.canLandHere = canLand;
          notifyFloor2State();
        }
      } else if (st.mountPhase === 'landing') {
        // Descend vertically straight down onto the current clear Floor 2 spot and park there!
        const dy = FLOOR2_DECK_Y - v.y;
        if (Math.abs(dy) <= 0.06) {
          v.y = FLOOR2_DECK_Y;
          v.pitch = 0;
          v.roll = 0;
          const [dx, dz] =
            kind === 'phoenix'
              ? findSafePhoenixDismountPos(v.x, v.z, v.rotY)
              : findSafeHelicopterDismountPos(v.x, v.z, v.rotY);
          st.pendingDismountPos = { x: dx, y: FLOOR2_DECK_Y, z: dz };
          st.activeMount = 'none';
          st.mountPhase = 'parked';
          if (kind === 'helicopter') {
            st.heliLightsOn = false;
            st.heliStartupProgress = 0;
          }
          livePlayerTransform.x = dx;
          livePlayerTransform.y = FLOOR2_DECK_Y;
          livePlayerTransform.z = dz;
          notifyFloor2State();
        } else {
          v.y = Math.max(FLOOR2_DECK_Y, v.y - (kind === 'helicopter' ? 2.4 : 3.4) * dt);
          v.pitch = THREE.MathUtils.lerp(v.pitch, 0, dt * 7);
          v.roll = THREE.MathUtils.lerp(v.roll, 0, dt * 7);
        }
      } else if (st.mountPhase === 'returning') {
        const dx = home.x - v.x;
        const dy = home.y - v.y;
        const dz = home.z - v.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.25) {
          v.x = home.x;
          v.y = home.y;
          v.z = home.z;
          v.rotY = home.rotY;
          v.pitch = 0;
          v.roll = 0;
          st.activeMount = 'none';
          st.mountPhase = 'parked';
          st.heliLightsOn = false;
          livePlayerTransform.x = home.dismountX;
          livePlayerTransform.y = FLOOR2_DECK_Y;
          livePlayerTransform.z = home.dismountZ;
          notifyFloor2State();
        } else {
          const retSpeed = Math.min(12.5, Math.max(4.5, dist * 1.25));
          const step = Math.min(dist, retSpeed * dt);
          v.x += (dx / dist) * step;
          v.y += (dy / dist) * step;
          v.z += (dz / dist) * step;
          if (Math.hypot(dx, dz) > 0.4) {
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - v.rotY;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            v.rotY += diff * Math.min(1, dt * 6);
          }
          v.pitch = THREE.MathUtils.lerp(v.pitch, 0.08, dt * 5);
          v.roll = THREE.MathUtils.lerp(v.roll, 0, dt * 5);
        }
      }
    };

    stepFlightVehicle('phoenix', st.phoenix, PHOENIX_HOME, 9.2);
    stepFlightVehicle('helicopter', st.helicopter, HELICOPTER_HOME, 10.5);

    if (phoenixRef.current) {
      const bob = computePhoenixBobY(t, st.activeMount, st.mountPhase, st.phoenix.y);
      phoenixRef.current.position.set(st.phoenix.x, st.phoenix.y + bob, st.phoenix.z);
      phoenixRef.current.rotation.set(st.phoenix.pitch, st.phoenix.rotY, st.phoenix.roll, 'YXZ');
    }

    if (heliRef.current) {
      const rpm = st.heliRotorRpm;
      const engineVib = rpm > 0.05 ? Math.sin(t * 42.0) * 0.008 * rpm : 0;
      const hoverBob = st.activeMount === 'helicopter' && st.mountPhase === 'flying' ? Math.sin(t * 5.0) * 0.06 : 0;
      heliRef.current.position.set(st.helicopter.x, st.helicopter.y + hoverBob + engineVib, st.helicopter.z);
      heliRef.current.rotation.set(st.helicopter.pitch, st.helicopter.rotY, st.helicopter.roll + engineVib * 0.8, 'YXZ');
    }

    // ── 6. 2 LINHCS SOLDIER GUARDS BESIDE HELICOPTER -> PUNCH DROPS AK-47! ──
    if (liveCombatBus.attackSeq !== lastAttackSeqRef.current) {
      lastAttackSeqRef.current = liveCombatBus.attackSeq;
      if (Math.abs(py - FLOOR2_DECK_Y) < 1.8) {
        for (let i = 0; i < HELI_GUARD_POSTS.length; i++) {
          const g = HELI_GUARD_POSTS[i];
          const d = Math.hypot(px - g.x, pz - g.z);
          if (d <= 2.6) {
            guardStaggerRef.current[i] = 1.0;
            soundManager.playPunchHit();
            dropAk47At(g.x - 0.85, FLOOR2_DECK_Y, g.z + (i === 0 ? 0.65 : -0.65));
          }
        }
      }
    }

    for (let i = 0; i < HELI_GUARD_POSTS.length; i++) {
      const grp = guardRefs.current[i];
      if (!grp) continue;
      if (guardStaggerRef.current[i] > 0) {
        guardStaggerRef.current[i] = Math.max(0, guardStaggerRef.current[i] - dt * 1.4);
      }
      const stag = guardStaggerRef.current[i];
      grp.rotation.x = -Math.sin(stag * Math.PI) * 0.42;
      grp.rotation.z = Math.sin(stag * Math.PI * 2) * 0.16;
    }

    if (akDropRef.current && st.ak47Dropped) {
      akDropRef.current.position.set(
        st.ak47DropX,
        st.ak47DropY + Math.sin(t * 3.2) * 0.06,
        st.ak47DropZ
      );
      akDropRef.current.rotation.y = t * 1.6;
    }
  });

  void uiTick;
  const heliLightsOn = liveFloor2State.heliLightsOn || liveFloor2State.activeMount === 'helicopter';

  return (
    <group name="floor2-sky-and-weapon-layer">
      {/* Live AK-47 golden tracer bolts */}
      {tracersRef.current.map((_, i) => (
        <mesh
          key={`ak-tracer-${i}`}
          ref={(el) => {
            tracerMeshRefs.current[i] = el;
          }}
          visible={false}
        >
          <boxGeometry args={[0.032, 0.032, 0.72]} />
          <meshBasicMaterial color="#fde047" toneMapped={false} />
        </mesh>
      ))}

      {/* Equipped AK-47 Rifle held cleanly in Kjjm's hands */}
      <group ref={akEquippedRef} name="player-equipped-ak47" visible={false}>
        <NormalizedGlbProp url="/models/shops/khuvuc/SUNG_Aka47.glb" rotation={[0, Math.PI, 0]} />
        <mesh ref={akMuzzleFlashRef} position={[0, 0.04, 0.50]} visible={false}>
          <octahedronGeometry args={[0.095, 0]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.92} toneMapped={false} />
        </mesh>
      </group>

      {shouldMountFloor2 && (
        <group ref={floor2MountGroupRef} name="floor2-interactive-mounts-and-guards">
          {/* Stage 2+: Rigged Magical Phoenix (HOT_ChimPhuong.glb) & Rainbow Flame VFX */}
          {f2Stage >= 2 && (
            <>
              <group
                ref={phoenixRef}
                name="floor2-magical-phoenix"
                position={[PHOENIX_HOME.x, PHOENIX_HOME.y, PHOENIX_HOME.z]}
                rotation={[0, PHOENIX_HOME.rotY, 0]}
              >
                <group position={[0, 0.16, -2.06]} rotation={[0, -Math.PI / 2, 0]} scale={2.2}>
                  <RiggedPhoenixModel />
                </group>
              </group>
              <PhoenixGroundRainbowFlameVfx />
            </>
          )}

          {/* Stage 3: 1.0x Rigged Helicopter (MB_TrucThang.glb) & Soft Ground Shadow */}
          {f2Stage >= 3 && (
            <>
              <group
                ref={heliRef}
                name="floor2-helicopter"
                position={[HELICOPTER_HOME.x, HELICOPTER_HOME.y, HELICOPTER_HOME.z]}
                rotation={[0, HELICOPTER_HOME.rotY, 0]}
              >
                <RiggedHelicopterModel />

                {/* Helicopter Startup Lights (scaled for 1.0x helicopter): Nose Searchlight + Nav Strobes */}
                {heliLightsOn && (
                  <>
                    <mesh position={[0, 1.05, 4.35]}>
                      <sphereGeometry args={[0.09, 12, 10]} />
                      <meshBasicMaterial color="#fffbeb" toneMapped={false} />
                    </mesh>
                    <pointLight position={[0, 1.0, 4.9]} color="#fff7d6" intensity={3.2} distance={14} />
                    <mesh position={[-1.15, 1.75, 0.25]}>
                      <sphereGeometry args={[0.07, 10, 8]} />
                      <meshBasicMaterial color="#ef4444" toneMapped={false} />
                    </mesh>
                    <mesh position={[1.15, 1.75, 0.25]}>
                      <sphereGeometry args={[0.07, 10, 8]} />
                      <meshBasicMaterial color="#22c55e" toneMapped={false} />
                    </mesh>
                    <pointLight position={[0, 2.05, 2.55]} color="#38bdf8" intensity={1.8} distance={5.0} />
                  </>
                )}
              </group>

              {/* Soft diffuse ground contact shadow under the Helicopter when parked or hovering near Floor 2 */}
              <HelicopterGroundShadow />
            </>
          )}

          {/* Stage 1+: 2 LinhCS Soldier Guards flanking the Helicopter on Floor 2 */}
          {f2Stage >= 1 && HELI_GUARD_POSTS.map((g, idx) => (
            <group
              key={g.id}
              ref={(el) => {
                guardRefs.current[idx] = el;
              }}
              name={g.id}
              position={[g.x, FLOOR2_DECK_Y, g.z]}
              rotation={[0, g.rotY, 0]}
            >
              <NormalizedGlbProp url="/models/npcs/LinhCS.glb" />
            </group>
          ))}

          {/* 4. Dropped AK-47 Rifle */}
          {liveFloor2State.ak47Dropped && !liveFloor2State.ak47Equipped && (
            <group
              ref={akDropRef}
              name="dropped-ak47-pickup"
              position={[liveFloor2State.ak47DropX, liveFloor2State.ak47DropY, liveFloor2State.ak47DropZ]}
            >
              <NormalizedGlbProp url="/models/shops/khuvuc/SUNG_Aka47.glb" rotation={[0, 0, Math.PI * 0.08]} />
              <mesh position={[0, -0.10, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.38, 0.54, 24]} />
                <meshBasicMaterial color="#facc15" transparent opacity={0.78} side={THREE.DoubleSide} toneMapped={false} />
              </mesh>
            </group>
          )}
        </group>
      )}
    </group>
  );
}
