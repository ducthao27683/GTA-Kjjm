import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { computeGroundedSeatDropY } from './npcRules';
import { LIVE_NPC_COLLIDERS } from './mallLayout';
import { preloadSafeGLTF } from './safeTextureLoader';
import { livePlayerTransform } from './characterRefinement';
import {
  enqueueFrameBudgetTask,
  enqueueGpuTexturesFromObject,
  markAsSharedGpuResource
} from './gpuStreamingScheduler';
import {
  BASIC_MINIMAL_BONE_NAMES,
  createNpcBrandedBagGroup,
  createNpcServingTrayGroup,
  resolveNpcRigTier,
  type NpcPostureMode,
  type NpcPropAttachmentKind,
  type NpcRigTier
} from './npcPostureRules';
import { WinMartRollingBasket3D, WinMartSilverMeshCart3D } from './WinMartDetailedFixtures';
import { WINMART_PRODUCTS, type WinMartBasketEntry } from './winmartState';
import { getGraphicsQualityProfile } from './pcPerformanceOptimizer';

const NPC_CHAT_LINES = [
  'Đẹp quá! ✨',
  'Đi cafe nha ☕',
  'Sale 50% kìa!',
  'Chờ chút nhé',
  'Vui quá đi 😄',
  'Ăn BBQ nha 🍖',
  'Thử bộ này đi',
  'Chụp ảnh nha 📸',
  'Gắp thú không?',
  'Đồ ngon lắm!',
  'Áo này hợp nè',
  'Đi xem tiếp đi'
] as const;

interface SocialNpcRecord {
  x: number;
  z: number;
  talkingUntil: number;
}
const ACTIVE_NPC_SOCIAL_REGISTRY = new Map<number, SocialNpcRecord>();
let _nextSocialNpcUid = 1;

let _sharedChatPillGeo: THREE.ShapeGeometry | null = null;
function getSharedChatPillGeometry(): THREE.ShapeGeometry {
  if (_sharedChatPillGeo) return _sharedChatPillGeo;
  const w = 0.54;
  const h = 0.145;
  const r = h * 0.5;
  const hw = w * 0.5;
  const hh = h * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.absarc(hw - r, 0, r, -Math.PI * 0.5, Math.PI * 0.5, false);
  shape.lineTo(-hw + r, hh);
  shape.absarc(-hw + r, 0, r, Math.PI * 0.5, Math.PI * 1.5, false);
  _sharedChatPillGeo = new THREE.ShapeGeometry(shape, 12);
  return _sharedChatPillGeo;
}

const NPC_DEMO_CART_ITEMS: WinMartBasketEntry[] = WINMART_PRODUCTS.slice(0, 4).map((product) => ({
  product,
  qty: 2
}));

export type VrmNpcAnimationMode = NpcPostureMode;

export type NpcHeldPropKind = NpcPropAttachmentKind;

export interface BlenderVrmNpcModelProps {
  url: string;
  mode?: VrmNpcAnimationMode;
  seed?: number;
  seatHeight?: number;
  heldProp?: NpcHeldPropKind;
  bagColor?: string;
  secondaryBagColor?: string;
  /** Explicit Rig tier override ('basic' = minimal 16-bone body rig; 'specialist' = full 55+ bone rig with 30 fingers + clavicles + cloth) */
  rigTier?: NpcRigTier;
  /** Distance (m) within which this NPC streams in its Draco GLB (default 24m for mobile speed) */
  loadDist?: number;
  walkWeightRef?: React.MutableRefObject<number>;
  walkPhaseRef?: React.MutableRefObject<number>;
  greetWeightRef?: React.MutableRefObject<number>;
  panicRef?: React.MutableRefObject<boolean>;
}

interface VrmBoneEntry {
  bone: THREE.Bone;
  restQuat: THREE.Quaternion;
  restPos: THREE.Vector3;
}

const _tmpEuler = new THREE.Euler();
const _tmpQuat = new THREE.Quaternion();
const _npcWorldPos = new THREE.Vector3();

function applyBoneDelta(
  entry: VrmBoneEntry | undefined,
  rx: number,
  ry: number,
  rz: number
): void {
  if (!entry) return;
  _tmpEuler.set(rx, ry, rz, 'XYZ');
  _tmpQuat.setFromEuler(_tmpEuler);
  entry.bone.quaternion.copy(entry.restQuat).multiply(_tmpQuat);
}

const EYE_OVERLAY_KEYWORDS = ['eyeiris', 'eyehighlight', 'facebrow', 'faceeyeline', 'eyelash', 'eyebrow'];

function createHeldPropGroup(kind: NpcHeldPropKind): THREE.Group | null {
  if (kind === 'none') return null;
  const g = new THREE.Group();
  g.name = 'npc-held-prop';
  if (kind === 'phone') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.136, 0.009),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.72, roughness: 0.24 })
    );
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.060, 0.124),
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#38bdf8',
        emissiveIntensity: 0.65,
        roughness: 0.12
      })
    );
    screen.position.z = 0.0052;
    g.add(body, screen);
    g.position.set(0.02, -0.055, 0.032);
    g.rotation.set(0.28, -0.35, 0.15);
  } else if (kind === 'box') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.11, 0.10),
      new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45, metalness: 0.08 })
    );
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.144, 0.022, 0.104),
      new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.35 })
    );
    g.add(box, ribbon);
    g.position.set(0.02, -0.075, 0.045);
  } else if (kind === 'drink') {
    const cupHolder = new THREE.Group();
    cupHolder.position.set(0.018, -0.115, 0.028);
    preloadSafeGLTF('/models/dovat/tang1/ly_ca_phe.glb')
      .then((gltf) => {
        if (gltf?.scene) {
          const c = gltf.scene.clone(true);
          c.scale.setScalar(0.88);
          cupHolder.add(c);
        }
      })
      .catch(() => {});
    g.add(cupHolder);
  } else if (kind === 'chopsticks_bowl') {
    // Right hand holds a pair of bamboo chopsticks angled cleanly forward
    const stickMat = new THREE.MeshStandardMaterial({ color: '#b47b44', roughness: 0.52 });
    const stick1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0036, 0.22, 6), stickMat);
    stick1.position.set(0.014, -0.042, 0.068);
    stick1.rotation.set(Math.PI * 0.46, 0, -0.08);
    const stick2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0036, 0.22, 6), stickMat);
    stick2.position.set(0.026, -0.046, 0.066);
    stick2.rotation.set(Math.PI * 0.44, 0, 0.06);
    g.add(stick1, stick2);
  } else if (kind === 'pool_cue') {
    // Load the international 58-inch Tournament Pool Cue GLB into the Challenger NPC's right hand,
    // gripping squarely on the Rear Black Butt Wrap (`phần chuôi phía sau`, 1.14m from tip) with the Front Maple Shaft pointing UPWARD!
    const cueHolder = new THREE.Group();
    cueHolder.rotation.set(0.14, -0.18, -Math.PI * 0.48);
    cueHolder.position.set(0.02, -0.02, 0.025);
    preloadSafeGLTF('/models/shops/game/billiards/gay_bia_quoc_te.glb?v=4')
      .then((gltf) => {
        if (gltf?.scene) {
          const c = gltf.scene.clone(true);
          c.position.set(1.14, 0, 0); // right hand grips the rear black butt wrap (1.14m behind front tip)!
          cueHolder.add(c);
        }
      })
      .catch(() => {});
    g.add(cueHolder);
  }
  g.visible = false;
  return g;
}

function createLeftChalkPropGroup(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'npc-left-chalk-cube';
  const wrapper = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.021, 0.024),
    new THREE.MeshStandardMaterial({ color: '#14161b', roughness: 0.42, metalness: 0.16 })
  );
  const goldBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.0246, 0.0045, 0.0246),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.28, metalness: 0.78 })
  );
  goldBand.position.y = -0.002;
  const chalk = new THREE.Mesh(
    new THREE.BoxGeometry(0.0226, 0.023, 0.0226),
    new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.92 })
  );
  chalk.position.y = 0.0015;
  g.add(wrapper, goldBand, chalk);
  g.position.set(-0.028, -0.045, 0.025);
  return g;
}

function createLeftBowlPropGroup(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'npc-left-bowl-prop';
  const bowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.064, 14, 10, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.22, metalness: 0.06, side: THREE.DoubleSide })
  );
  const food = new THREE.Mesh(
    new THREE.CircleGeometry(0.058, 14),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.65 })
  );
  food.rotation.x = -Math.PI / 2;
  food.position.y = -0.004;
  g.add(bowl, food);
  g.position.set(-0.018, -0.042, 0.048);
  g.visible = false;
  return g;
}

/**
 * Reusable Blender-converted VRM->GLB Humanoid NPC renderer enforcing universal NPC standards:
 * - Full 94..212-bone Rig & accurate face/eye/hair/skin PBR shading (zero ghost-face artifacts)
 * - Autonomous eye-blink & subtle mouth/lip micro-expressions
 * - Natural human walking gait, arm swing, and secondary hair/skirt bounce
 * - Randomized lifelike actions: holding an item & bowing head to inspect it, setting item down,
 *   turning to look around, friendly waving, hand-washing at restroom sinks, and grounded seating
 */
export function BlenderVrmNpcModel({
  url,
  mode = 'standing',
  seed = 1,
  seatHeight = 0.48,
  heldProp = 'phone',
  bagColor = '#e11d48',
  secondaryBagColor = '#0284c7',
  rigTier: explicitRigTier,
  loadDist = 34,
  walkWeightRef,
  walkPhaseRef,
  greetWeightRef,
  panicRef
}: BlenderVrmNpcModelProps) {
  const hostRef = useRef<THREE.Group>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [chatText, setChatText] = useState<string | null>(null);
  const socialUidRef = useRef<number>(0);
  if (socialUidRef.current === 0) socialUidRef.current = _nextSocialNpcUid++;
  const stanceVariant = Math.abs(seed + socialUidRef.current) % 5;
  const chatStateRef = useRef({
    talkingUntil: 0,
    cooldownUntil: 2.2 + (seed % 7) * 0.9,
    nextCheckAt: 1.2 + (seed % 5) * 0.35,
    partnerYawDelta: 0,
    hasNearbyPartner: false,
    socialBodyTurn: 0
  });
  const prevAutoPosRef = useRef<{ x: number; z: number; init: boolean }>({ x: 0, z: 0, init: false });
  const lodFrameSkipRef = useRef(0);
  const distSqToPlayerRef = useRef(0);
  const attachedPropsRef = useRef<THREE.Group>(null);
  const trayObj = useMemo(() => (heldProp === 'serving_tray' ? createNpcServingTrayGroup() : null), [heldProp]);
  const [modelScene, setModelScene] = useState<THREE.Object3D | null>(null);
  const inRangeRef = useRef(true);
  const nextDistCheckRef = useRef(0);
  const bonesRef = useRef<Record<string, VrmBoneEntry>>({});
  const hairBonesRef = useRef<VrmBoneEntry[]>([]);
  const skirtBonesRef = useRef<VrmBoneEntry[]>([]);
  const eyeOverlayMatsRef = useRef<THREE.MeshLambertMaterial[]>([]);
  const mouthMatsRef = useRef<THREE.MeshLambertMaterial[]>([]);
  const fadeMatsRef = useRef<Array<{ mat: THREE.MeshLambertMaterial; isEyeOverlay: boolean }>>([]);
  const fadeAlphaRef = useRef<number>(0.06);
  const fadeOpaqueLockedRef = useRef<boolean>(false);
  const wasVisibleRef = useRef<boolean>(false);
  const texLodMatsRef = useRef<Array<{ mat: THREE.MeshLambertMaterial; fullMap: THREE.Texture | null }>>([]);
  const texHighActiveRef = useRef<boolean>(true);
  const camDistSqRef = useRef<number>(9999);
  const faceDetailResetRef = useRef<boolean>(false);
  const heldPropGroupRef = useRef<THREE.Group | null>(null);
  const leftBowlPropGroupRef = useRef<THREE.Group | null>(null);

  const fallbackWalkWRef = useRef(0);
  const fallbackWalkPRef = useRef(0);
  const fallbackGreetWRef = useRef(0);

  // Randomized autonomous action & facial expression state
  const actionStateRef = useRef({
    currentAction: 0, // 0=relax_turn, 1=hold_and_inspect, 2=place_item, 3=wave_greet, 4=check_wrist
    nextSwitchAt: 2.8 + ((seed * 1.37) % 3.8),
    actionBlend: 0,
    nextBlinkAt: 1.8 + ((seed * 0.73) % 2.4),
    blinkUntil: 0,
    mouthTalkPhase: seed * 0.91
  });

  const effectiveRigTier: NpcRigTier = explicitRigTier ?? resolveNpcRigTier(mode);
  const isSpecialistRig = effectiveRigTier === 'specialist';

  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    preloadSafeGLTF(url)
      .then((gltf) => {
        if (cancelled || !gltf?.scene) return;
        const cloned = SkeletonUtils.clone(gltf.scene);
        const boneMap: Record<string, VrmBoneEntry> = {};
        const hairBones: VrmBoneEntry[] = [];
        const skirtBones: VrmBoneEntry[] = [];
        const eyeMats: THREE.MeshLambertMaterial[] = [];
        const mouthMats: THREE.MeshLambertMaterial[] = [];
        const fadeMats: Array<{ mat: THREE.MeshLambertMaterial; isEyeOverlay: boolean }> = [];
        const texLodEntries: Array<{ mat: THREE.MeshLambertMaterial; fullMap: THREE.Texture | null }> = [];

        cloned.traverse((obj) => {
          if ((obj as THREE.Bone).isBone) {
            const b = obj as THREE.Bone;
            const isCoreBone = BASIC_MINIMAL_BONE_NAMES.has(b.name);
            if (!isSpecialistRig && !isCoreBone) {
              // Basic Mall NPC Rig: freeze all non-core bones (30 fingers, clavicles, neck, toes, eyes, hair/skirt secondary)
              // so Three.js skips 85%+ of per-frame bone matrix multiplications!
              b.updateMatrix();
              b.matrixAutoUpdate = false;
              return;
            }
            const entry: VrmBoneEntry = {
              bone: b,
              restQuat: b.quaternion.clone(),
              restPos: b.position.clone()
            };
            boneMap[b.name] = entry;
            if (isSpecialistRig) {
              if (b.name.startsWith('J_Sec_Hair')) {
                hairBones.push(entry);
              } else if (
                b.name.startsWith('J_Sec_Skirt') ||
                b.name.startsWith('J_Sec_Coat') ||
                b.name.startsWith('J_Sec_Tie')
              ) {
                skirtBones.push(entry);
              }
            }
          }

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            // Lightweight NPC shading: disable shadow casting & receiving to save massive GPU fragment work!
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            // Enable frustum culling with generous bounding sphere so off-screen NPCs cost 0 GPU work!
            if (mesh.geometry) {
              mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.65);
            }
            mesh.frustumCulled = true;

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            const lightMats: THREE.Material[] = [];
            for (let mi = 0; mi < mats.length; mi++) {
              const mat = mats[mi];
              if (!mat) continue;
              const src = mat as THREE.MeshStandardMaterial;
              const mName = (src.name || '').toLowerCase();
              const isEyeOverlay = EYE_OVERLAY_KEYWORDS.some((k) => mName.includes(k));
              const isMouth = mName.includes('facemouth');
              const isSkin = mName.includes('skin') || mName.includes('face_00') || isMouth;

              const colorMap = src.map ?? null;
              if (colorMap) {
                colorMap.colorSpace = THREE.SRGBColorSpace;
                colorMap.anisotropy = 1;
              }

              // Convert heavy PBR StandardMaterial -> ultra-fast MeshLambertMaterial (4x faster GPU shading!)
              // Drops expensive normalMap/roughnessMap/metalnessMap/envMap calculations on NPCs.
              // Start very faint (opacity 0.06) so newly streamed NPCs fade in smoothly from ghost -> full crisp detail!
              const lambert = new THREE.MeshLambertMaterial({
                name: src.name,
                color: src.color ? src.color.clone() : new THREE.Color(isSkin ? '#f2d4c2' : '#d8dee9'),
                map: colorMap,
                transparent: true,
                opacity: 0.06,
                depthWrite: isEyeOverlay ? false : true,
                alphaTest: isEyeOverlay ? 0.02 : 0.08,
                side: src.side ?? THREE.FrontSide
              });
              fadeMats.push({ mat: lambert, isEyeOverlay });
              if (isEyeOverlay) {
                mesh.renderOrder = 6;
                if (mName.includes('eyeiris') || mName.includes('eyehighlight')) {
                  eyeMats.push(lambert);
                }
              } else if (isMouth) {
                mouthMats.push(lambert);
              }
              if (colorMap && !isEyeOverlay) {
                texLodEntries.push({ mat: lambert, fullMap: colorMap });
              }
              lightMats.push(lambert);
            }
            mesh.material = Array.isArray(mesh.material) ? lightMats : lightMats[0];
          }
        });

        // Attach optional held 3D prop directly to right/left hand bones so bags/items ALWAYS stay in NPC hands!
        const propGroup = createHeldPropGroup(heldProp);
        if (propGroup && boneMap.J_Bip_R_Hand) {
          boneMap.J_Bip_R_Hand.bone.add(propGroup);
          heldPropGroupRef.current = propGroup;
        } else {
          heldPropGroupRef.current = null;
        }
        if (heldProp === 'chopsticks_bowl' && boneMap.J_Bip_L_Hand) {
          const bowlGrp = createLeftBowlPropGroup();
          boneMap.J_Bip_L_Hand.bone.add(bowlGrp);
          leftBowlPropGroupRef.current = bowlGrp;
        } else if (heldProp === 'pool_cue' && boneMap.J_Bip_L_Hand) {
          const chalkGrp = createLeftChalkPropGroup();
          boneMap.J_Bip_L_Hand.bone.add(chalkGrp);
          leftBowlPropGroupRef.current = chalkGrp;
        } else {
          leftBowlPropGroupRef.current = null;
        }

        if ((heldProp === 'bag' || heldProp === 'dual_bags') && boneMap.J_Bip_R_Hand) {
          const rBag = createNpcBrandedBagGroup(bagColor);
          rBag.position.set(0.01, -0.04, 0.01);
          boneMap.J_Bip_R_Hand.bone.add(rBag);
        }
        if (heldProp === 'dual_bags' && boneMap.J_Bip_L_Hand) {
          const lBag = createNpcBrandedBagGroup(secondaryBagColor);
          lBag.position.set(-0.01, -0.04, 0.01);
          boneMap.J_Bip_L_Hand.bone.add(lBag);
        }

        bonesRef.current = boneMap;
        hairBonesRef.current = hairBones;
        skirtBonesRef.current = skirtBones;
        eyeOverlayMatsRef.current = eyeMats;
        mouthMatsRef.current = mouthMats;
        fadeMatsRef.current = fadeMats;
        fadeAlphaRef.current = 0.06;
        fadeOpaqueLockedRef.current = false;
        texLodMatsRef.current = texLodEntries;
        texHighActiveRef.current = true;

        // Protect shared Draco GLB template geometries & stagger GPU texture upload across walking frames
        cloned.traverse((n) => {
          const mm = n as THREE.Mesh;
          if (mm.isMesh && mm.geometry) markAsSharedGpuResource(mm.geometry);
        });
        enqueueGpuTexturesFromObject(cloned);
        // Commit into scene via strict 2.5ms / max-2-objects-per-frame mount queue (zero chunk stutter!)
        enqueueFrameBudgetTask(() => {
          if (!cancelled) setModelScene(cloned);
        });
      })
      .catch((err) => {
        if (!cancelled) {
          console.warn(`[BlenderVrmNpcModel] Failed to load ${url}:`, err);
        }
      });

    return () => {
      cancelled = true;
      ACTIVE_NPC_SOCIAL_REGISTRY.delete(socialUidRef.current);
    };
  }, [url, heldProp, shouldLoad]);

  useFrame(({ clock, camera }, rawDelta) => {
    const rawT = clock.getElapsedTime();
    const dt = Math.min(rawDelta, 0.08);

    // Spatial distance gate (checked every 0.15s, zero-GC):
    // 1) Look-ahead preload ring (+10m ahead) starts GLB fetch BEFORE player enters the new tile!
    // 2) Smooth progressive opacity reveal from very faint (0.06) -> full crisp detail (1.0)
    // 3) Distance-based Texture LOD (full color map <= 16.5m, lightweight flat Lambert > 16.5m)
    if (hostRef.current && rawT >= nextDistCheckRef.current) {
      nextDistCheckRef.current = rawT + 0.15 + (seed % 7) * 0.015;
      hostRef.current.getWorldPosition(_npcWorldPos);
      const dx = _npcWorldPos.x - livePlayerTransform.x;
      const dz = _npcWorldPos.z - livePlayerTransform.z;
      const dy = Math.abs(_npcWorldPos.y - livePlayerTransform.y);
      const distSq = dx * dx + dz * dz;
      distSqToPlayerRef.current = distSq;
      camDistSqRef.current = camera.position.distanceToSquared(_npcWorldPos);
      const qProf = getGraphicsQualityProfile();
      const effLoadDist = Math.min(loadDist, qProf.npcHideDist);
      // Preload 10m earlier than visibility ring so Draco decode finishes BEFORE player enters tile!
      const preloadDist = Math.max(effLoadDist + 10.0, 32.0);
      if (!shouldLoad && dy < 5.5 && distSq <= preloadDist * preloadDist) {
        setShouldLoad(true);
      }
      const hideDist = Math.min(loadDist + 4.5, qProf.npcHideDist);
      const vis = dy < 5.5 && distSq <= hideDist * hideDist;
      if (vis && !wasVisibleRef.current) {
        // Freshly entered view range -> restart smooth fade-in from very faint (0.06)!
        fadeAlphaRef.current = 0.06;
        fadeOpaqueLockedRef.current = false;
      }
      wasVisibleRef.current = vis;
      inRangeRef.current = vis;
      if (modelScene && modelScene.visible !== vis) {
        modelScene.visible = vis;
      }
      if (attachedPropsRef.current) {
        attachedPropsRef.current.visible = Boolean(modelScene && vis);
      }
      // Distance-based Texture LOD: enable full texture sampling <= 16.5m (flat Lambert when far)
      if (vis && texLodMatsRef.current.length > 0) {
        const wantFullTex = distSq <= 16.5 * 16.5;
        if (wantFullTex !== texHighActiveRef.current) {
          texHighActiveRef.current = wantFullTex;
          for (let i = 0; i < texLodMatsRef.current.length; i++) {
            const entry = texLodMatsRef.current[i];
            entry.mat.map = wantFullTex ? entry.fullMap : null;
            entry.mat.needsUpdate = true;
          }
        }
      }
      if (vis && modelScene) {
        ACTIVE_NPC_SOCIAL_REGISTRY.set(socialUidRef.current, {
          x: _npcWorldPos.x,
          z: _npcWorldPos.z,
          talkingUntil: chatStateRef.current.talkingUntil
        });
      } else {
        ACTIVE_NPC_SOCIAL_REGISTRY.delete(socialUidRef.current);
      }
    }

    if (!inRangeRef.current) return;

    // Smooth Progressive Fade-In Reveal: ramp opacity smoothly from very faint (0.06) -> full crisp detail (1.0)
    // combined with distance clarity (gentle misty fade near outer ring, 100% solid opaque when close!)
    if (modelScene && fadeMatsRef.current.length > 0) {
      const qProfFade = getGraphicsQualityProfile();
      const hideD = Math.min(loadDist + 4.5, qProfFade.npcHideDist);
      const dist = Math.sqrt(Math.max(0, distSqToPlayerRef.current));
      // Distance target alpha: 1.0 when <= hideD - 9m, smoothly fading down to 0.16 at outer edge
      const distTarget =
        dist <= Math.max(12, hideD - 9.0)
          ? 1.0
          : THREE.MathUtils.clamp(1.0 - (dist - Math.max(12, hideD - 9.0)) / 9.0, 0.16, 1.0);
      const curA = fadeAlphaRef.current;
      if (!fadeOpaqueLockedRef.current || distTarget < 0.99) {
        const stepRate = distTarget > curA ? 1.65 : 2.4;
        const nextA =
          Math.abs(distTarget - curA) < 0.012
            ? distTarget
            : curA + (distTarget - curA) * Math.min(1, dt * stepRate * 2.1);
        fadeAlphaRef.current = nextA;
        const nowOpaque = nextA >= 0.985;
        fadeOpaqueLockedRef.current = nowOpaque;
        const mats = fadeMatsRef.current;
        for (let i = 0; i < mats.length; i++) {
          const { mat, isEyeOverlay } = mats[i];
          mat.opacity = nowOpaque ? 1.0 : nextA;
          if (!isEyeOverlay) {
            const wantTrans = !nowOpaque;
            if (mat.transparent !== wantTrans) {
              mat.transparent = wantTrans;
              mat.alphaTest = wantTrans ? 0.08 : 0.5;
              mat.needsUpdate = true;
            }
          }
        }
      }
    }
    // Quality-aware Animation LOD: close = 60fps, mid = 20fps, far = 10fps (massive CPU+GPU skinning savings!)
    const qProfAnim = getGraphicsQualityProfile();
    const dSqNow = distSqToPlayerRef.current;
    if (dSqNow > qProfAnim.npcSlowAnimDist * qProfAnim.npcSlowAnimDist) {
      lodFrameSkipRef.current = (lodFrameSkipRef.current + 1) % 6;
      if (lodFrameSkipRef.current !== 0) return;
    } else if (dSqNow > qProfAnim.npcAnimDist * qProfAnim.npcAnimDist) {
      lodFrameSkipRef.current = (lodFrameSkipRef.current + 1) % 3;
      if (lodFrameSkipRef.current !== 0) return;
    }

    const b = bonesRef.current;
    const hips = b.J_Bip_C_Hips;
    if (!hips) return;

    // Universal Auto-Motion: automatically detect world displacement even if parent didn't pass walkWeightRef!
    if (!walkWeightRef && hostRef.current && mode !== 'seated_arcade' && mode !== 'seated_bench' && mode !== 'seated_table') {
      hostRef.current.getWorldPosition(_npcWorldPos);
      const prev = prevAutoPosRef.current;
      if (prev.init) {
        const md = Math.hypot(_npcWorldPos.x - prev.x, _npcWorldPos.z - prev.z);
        const spd = dt > 1e-4 ? md / dt : 0;
        const targetW = spd > 0.07 ? Math.min(1, spd / 0.7) : 0;
        fallbackWalkWRef.current += (targetW - fallbackWalkWRef.current) * Math.min(1, dt * 11);
        if (fallbackWalkWRef.current > 0.02) {
          fallbackWalkPRef.current += dt * Math.max(5.0, spd * 6.4) * fallbackWalkWRef.current;
        }
      } else {
        prev.init = true;
      }
      prev.x = _npcWorldPos.x;
      prev.z = _npcWorldPos.z;
    }

    const t = rawT + seed * 1.91 + socialUidRef.current * 0.73;
    const walkW = walkWeightRef ? walkWeightRef.current : fallbackWalkWRef.current;
    const walkP = walkPhaseRef ? walkPhaseRef.current : fallbackWalkPRef.current;
    const extGreetW = greetWeightRef ? greetWeightRef.current : fallbackGreetWRef.current;

    const breath = Math.sin(t * 2.05);
    const sway = Math.sin(t * 1.02);
    const stride = Math.sin(walkP);
    const strideCos = Math.cos(walkP);

    const act = actionStateRef.current;

    // ── CLOSE-UP + ZOOM-IN GATE FOR FACIAL EXPRESSIONS (BLINK/GAZE/MOUTH) & CHAT ──
    // Only evaluate eye blink, eye gaze, mouth talking & speech bubble when player is close (<= 6.5m)
    // AND camera is zoomed in closely (<= 7.5m)!
    const isCloseUpFace =
      distSqToPlayerRef.current <= 6.5 * 6.5 && camDistSqRef.current <= 7.5 * 7.5;

    if (isCloseUpFace) {
      faceDetailResetRef.current = false;
      if (rawT >= act.nextBlinkAt) {
        act.blinkUntil = rawT + 0.15;
        const randGap = 2.4 + Math.abs(Math.sin(rawT * 7.13 + seed * 19.3)) * 2.6;
        act.nextBlinkAt = rawT + randGap;
      }
      const isBlinking = rawT < act.blinkUntil;
      const eyeAlphaTarget = isBlinking ? 0.05 : 1.0;
      const eyeScaleY = isBlinking ? 0.08 : 1.0;
      if (b.J_Adj_L_FaceEye) b.J_Adj_L_FaceEye.bone.scale.y = eyeScaleY;
      if (b.J_Adj_R_FaceEye) b.J_Adj_R_FaceEye.bone.scale.y = eyeScaleY;
      for (let i = 0; i < eyeOverlayMatsRef.current.length; i++) {
        const m = eyeOverlayMatsRef.current[i];
        if (Math.abs(m.opacity - eyeAlphaTarget) > 0.02) {
          m.opacity = eyeAlphaTarget;
        }
      }

      const eyeLookY = Math.sin(t * 0.85) * 0.10;
      const eyeLookX = Math.sin(t * 0.56) * 0.04;
      applyBoneDelta(b.J_Adj_L_FaceEye, eyeLookX, eyeLookY, 0);
      applyBoneDelta(b.J_Adj_R_FaceEye, eyeLookX, eyeLookY, 0);
    } else if (!faceDetailResetRef.current) {
      faceDetailResetRef.current = true;
      if (b.J_Adj_L_FaceEye) b.J_Adj_L_FaceEye.bone.scale.y = 1.0;
      if (b.J_Adj_R_FaceEye) b.J_Adj_R_FaceEye.bone.scale.y = 1.0;
      for (let i = 0; i < eyeOverlayMatsRef.current.length; i++) {
        eyeOverlayMatsRef.current[i].opacity = 1.0;
      }
      for (let i = 0; i < mouthMatsRef.current.length; i++) {
        mouthMatsRef.current[i].emissiveIntensity = 0;
      }
    }

    // ── UNIVERSAL NPC-TO-NPC SOCIAL PAIRING, DISTINCT FACING & TURN-TAKING CHAT ──
    const cs = chatStateRef.current;
    const isTalkingNow = rawT < cs.talkingUntil;
    if (
      rawT >= cs.nextCheckAt &&
      mode !== 'guard' &&
      mode !== 'wash_hands' &&
      !panicRef?.current &&
      hostRef.current
    ) {
      cs.nextCheckAt = rawT + 1.4 + (seed % 5) * 0.3;
      hostRef.current.getWorldPosition(_npcWorldPos);
      let nearestPartnerDist = Infinity;
      let partnerTalking = false;
      let partnerDx = 0;
      let partnerDz = 0;

      // Check ALL active NPCs in the social registry (covers Couples, Families, Friends, Shop Staff & Hall Shoppers!)
      for (const [uid, rec] of ACTIVE_NPC_SOCIAL_REGISTRY) {
        if (uid === socialUidRef.current) continue;
        const d = Math.hypot(rec.x - _npcWorldPos.x, rec.z - _npcWorldPos.z);
        if (d > 0.32 && d < 3.65 && d < nearestPartnerDist) {
          nearestPartnerDist = d;
          partnerDx = rec.x - _npcWorldPos.x;
          partnerDz = rec.z - _npcWorldPos.z;
          partnerTalking = rawT < rec.talkingUntil;
        }
      }
      // Fallback check against LIVE_NPC_COLLIDERS as well
      if (nearestPartnerDist > 3.65) {
        for (const [, col] of LIVE_NPC_COLLIDERS) {
          const d = Math.hypot(col.x - _npcWorldPos.x, col.z - _npcWorldPos.z);
          if (d > 0.32 && d < 3.2 && d < nearestPartnerDist) {
            nearestPartnerDist = d;
            partnerDx = col.x - _npcWorldPos.x;
            partnerDz = col.z - _npcWorldPos.z;
          }
        }
      }

      cs.hasNearbyPartner = nearestPartnerDist <= 3.65;
      if (cs.hasNearbyPartner) {
        // Distinct social facing & contrapposto turn so paired/grouped NPCs angle naturally toward each other!
        const sideDir = (socialUidRef.current % 2 === 0 ? 1 : -1);
        const angleHint = Math.atan2(partnerDx, partnerDz);
        cs.partnerYawDelta = THREE.MathUtils.clamp(Math.sin(angleHint) * 0.34, -0.34, 0.34);
        cs.socialBodyTurn = sideDir * (0.18 + (stanceVariant % 3) * 0.11);

        // Turn-taking conversation: ONLY speak when player is close AND camera is zoomed in closely!
        if (!isTalkingNow && !partnerTalking && rawT >= cs.cooldownUntil && isCloseUpFace) {
          cs.talkingUntil = rawT + 3.4 + (seed % 3) * 0.65;
          cs.cooldownUntil = cs.talkingUntil + 7.5 + (seed % 5) * 1.4;
          const lineIdx = Math.abs(Math.floor(rawT * 3 + seed + socialUidRef.current)) % NPC_CHAT_LINES.length;
          setChatText(NPC_CHAT_LINES[lineIdx]);
        }
      } else {
        cs.socialBodyTurn = (stanceVariant - 2) * 0.08;
        cs.partnerYawDelta = 0;
      }
    }
    if ((!isTalkingNow || !isCloseUpFace) && chatText !== null) {
      setChatText(null);
    }

    // Apply subtle distinct pair/group facing offset on root modelScene when standing still (zero sliding while walking!)
    if (modelScene && mode !== 'seated_arcade' && mode !== 'seated_bench' && mode !== 'seated_table' && mode !== 'wash_hands') {
      const targetSocialRotY = walkW < 0.15 ? cs.socialBodyTurn : 0;
      modelScene.rotation.y += (targetSocialRotY - modelScene.rotation.y) * Math.min(1, dt * 4.5);
    }

    if (isCloseUpFace) {
      const lipPulse = Math.max(0, Math.sin(t * (isTalkingNow ? 10.5 : 2.6) + act.mouthTalkPhase)) * (isTalkingNow ? 0.18 : 0.05);
      for (let i = 0; i < mouthMatsRef.current.length; i++) {
        mouthMatsRef.current[i].emissiveIntensity = 0.03 + lipPulse;
      }
    }

    // Distinct contrapposto head-tilt & expressive idle flavor per stanceVariant (0..4)
    const variantHeadTilt =
      (stanceVariant === 0 ? 0.09 : stanceVariant === 1 ? -0.11 : stanceVariant === 2 ? 0.12 : stanceVariant === 3 ? -0.08 : 0.06) *
      Math.sin(t * 0.78 + stanceVariant);
    const variantHipShift = (stanceVariant % 2 === 0 ? 1 : -1) * 0.035 * (1 - walkW);
    const variantSpineYaw = (stanceVariant - 2) * 0.055 * (1 - walkW);

    // Cycle autonomous random idle actions every 4.5..7.5s when paused
    if (rawT >= act.nextSwitchAt) {
      const hash = Math.abs(Math.sin(rawT * 12.9898 + seed * 78.233) * 43758.5453);
      act.currentAction = Math.floor(hash) % 5;
      act.nextSwitchAt = rawT + 4.4 + (hash % 3.4);
    }
    const wantAction = walkW < 0.15 && extGreetW < 0.2 ? 1 : 0;
    act.actionBlend += (wantAction - act.actionBlend) * 0.06;

    // Default hide held prop unless actively holding/inspecting/placing (or holding permanent pool cue!)
    if (heldPropGroupRef.current) {
      heldPropGroupRef.current.visible = heldProp === 'pool_cue';
    }

    const isSpecializedMode =
      Boolean(panicRef?.current) ||
      mode === 'seated_table' ||
      mode === 'barista' ||
      mode === 'server_tray' ||
      mode === 'sales_present' ||
      mode === 'gangster' ||
      mode === 'push_cart' ||
      mode === 'pull_basket' ||
      mode === 'carry_bags' ||
      mode === 'panic_flee';

    if (isSpecializedMode) {
      // VRM-calibrated fluid biomechanical animations (arms swing on Y, drop on Z; legs stride on X!)
      const talkW = isTalkingNow ? 1 : 0;
      const talkNod = talkW * Math.sin(t * 6.2) * 0.09;
      const talkGest = talkW * Math.sin(t * 4.8 + seed) * 0.22;

      if (Boolean(panicRef?.current) || mode === 'panic_flee') {
        const sp = Math.sin(walkP * 1.45);
        hips.bone.position.set(hips.restPos.x, hips.restPos.y + Math.abs(sp) * 0.035, hips.restPos.z);
        applyBoneDelta(hips, 0.12, sp * 0.08, 0);
        applyBoneDelta(b.J_Bip_C_Spine, 0.14, -sp * 0.08, 0);
        applyBoneDelta(b.J_Bip_C_Head, -0.10, Math.sin(t * 5.2) * 0.34, 0);
        applyBoneDelta(b.J_Bip_L_UpperLeg, sp * 0.62, 0, 0.03);
        applyBoneDelta(b.J_Bip_L_LowerLeg, Math.max(0, -sp) * 0.88, 0, 0);
        applyBoneDelta(b.J_Bip_R_UpperLeg, -sp * 0.62, 0, -0.03);
        applyBoneDelta(b.J_Bip_R_LowerLeg, Math.max(0, sp) * 0.88, 0, 0);
        applyBoneDelta(b.J_Bip_L_UpperArm, -0.15, -0.45 + Math.sin(t * 13) * 0.22, -0.35);
        applyBoneDelta(b.J_Bip_L_LowerArm, 0, -0.78, 0);
        applyBoneDelta(b.J_Bip_R_UpperArm, -0.15, 0.45 - Math.sin(t * 13) * 0.22, 0.35);
        applyBoneDelta(b.J_Bip_R_LowerArm, 0, 0.78, 0);
      } else if (mode === 'seated_table') {
        const seatDropY = computeGroundedSeatDropY(hips.restPos.y, seatHeight);
        const nearPlayer = distSqToPlayerRef.current <= 9.5 * 9.5;
        const gestScale = nearPlayer ? 1.0 : 0.45;
        const cycle = (t * 0.26 + seed * 0.41) % 1.0;
        const actPulse = cycle > 0.58 && cycle < 0.88 ? Math.sin(((cycle - 0.58) / 0.30) * Math.PI) : 0;

        hips.bone.position.set(hips.restPos.x, hips.restPos.y - seatDropY + breath * 0.004, hips.restPos.z - 0.02);
        applyBoneDelta(hips, 0.06, sway * 0.02 * gestScale, 0);
        applyBoneDelta(b.J_Bip_C_Spine, 0.11 + breath * 0.015, sway * 0.03 * gestScale, 0);
        applyBoneDelta(b.J_Bip_C_Chest, 0.06 + breath * 0.012, sway * 0.02 * gestScale, 0);
        applyBoneDelta(b.J_Bip_C_L_UpperLeg ? b.J_Bip_C_L_UpperLeg : b.J_Bip_L_UpperLeg, -1.44, 0.14, 0.10);
        applyBoneDelta(b.J_Bip_R_UpperLeg, -1.44, -0.14, -0.10);
        applyBoneDelta(b.J_Bip_L_LowerLeg, 1.40, 0, 0);
        applyBoneDelta(b.J_Bip_R_LowerLeg, 1.40, 0, 0);

        if (heldProp === 'chopsticks_bowl') {
          // Dining with chopsticks (right hand) & porcelain bowl (left hand) resting at tabletop height!
          if (heldPropGroupRef.current) heldPropGroupRef.current.visible = true;
          if (leftBowlPropGroupRef.current) leftBowlPropGroupRef.current.visible = true;
          const eatLift = actPulse * gestScale;
          applyBoneDelta(
            b.J_Bip_C_Head,
            0.14 - eatLift * 0.10 + talkNod,
            Math.sin(t * 0.65) * 0.16 * gestScale + cs.partnerYawDelta * talkW,
            Math.sin(t * 0.52) * 0.03 * gestScale
          );
          // Left hand holds bowl gently above tabletop
          applyBoneDelta(b.J_Bip_L_UpperArm, -0.22, -0.62, -0.92);
          applyBoneDelta(b.J_Bip_L_LowerArm, 0.06, -1.04 - eatLift * 0.14, -0.05);
          applyBoneDelta(b.J_Bip_L_Hand, 0.12, -0.14, 0.16);
          // Right hand holds chopsticks: dips to table dish then brings food to mouth
          applyBoneDelta(b.J_Bip_R_UpperArm, -0.24 - eatLift * 0.22, 0.64 + eatLift * 0.18, 0.90 - eatLift * 0.18);
          applyBoneDelta(b.J_Bip_R_LowerArm, 0.05, 0.98 + eatLift * 0.56, 0.06);
          applyBoneDelta(b.J_Bip_R_Hand, 0.08 + eatLift * 0.20, 0.10, -0.12);
        } else if (heldProp === 'phone') {
          // Seated at table browsing smartphone with both forearms resting on tabletop
          if (heldPropGroupRef.current) heldPropGroupRef.current.visible = true;
          if (leftBowlPropGroupRef.current) leftBowlPropGroupRef.current.visible = false;
          const scrollTap = Math.sin(t * 3.4) * 0.04 * gestScale;
          applyBoneDelta(
            b.J_Bip_C_Head,
            0.22 + Math.sin(t * 0.9) * 0.04 * gestScale + talkNod,
            Math.sin(t * 0.6) * 0.14 * gestScale + cs.partnerYawDelta * talkW,
            Math.sin(t * 0.55) * 0.04 * gestScale
          );
          applyBoneDelta(b.J_Bip_L_UpperArm, -0.22, -0.66, -0.92);
          applyBoneDelta(b.J_Bip_L_LowerArm, 0.04, -1.06 + scrollTap, -0.06);
          applyBoneDelta(b.J_Bip_L_Hand, 0.10, -0.12, 0.10);
          applyBoneDelta(b.J_Bip_R_UpperArm, -0.24, 0.66, 0.90);
          applyBoneDelta(b.J_Bip_R_LowerArm, 0.06, 1.18 + actPulse * 0.12 * gestScale, 0.08);
          applyBoneDelta(b.J_Bip_R_Hand, 0.16, 0.18, -0.14);
        } else {
          // Seated at Cafe/Bakery/Restaurant table holding & sipping drink on tabletop
          if (heldPropGroupRef.current) heldPropGroupRef.current.visible = heldProp === 'drink';
          if (leftBowlPropGroupRef.current) leftBowlPropGroupRef.current.visible = false;
          const sip = actPulse * gestScale;
          applyBoneDelta(
            b.J_Bip_C_Head,
            0.06 + talkNod - sip * 0.10,
            Math.sin(t * 0.72) * 0.20 * gestScale + cs.partnerYawDelta * talkW,
            Math.sin(t * 0.5) * 0.03 * gestScale
          );
          // Left forearm rests flat on tabletop; right hand lifts drink cup from tabletop to sip
          applyBoneDelta(b.J_Bip_L_UpperArm, -0.22, -0.66, -0.92);
          applyBoneDelta(b.J_Bip_L_LowerArm, 0.04, -1.00, -0.04);
          applyBoneDelta(b.J_Bip_L_Hand, 0.06, -0.08, 0.06);
          applyBoneDelta(b.J_Bip_R_UpperArm, -0.22 - sip * 0.26, 0.66 + sip * 0.22 + talkGest * 0.32, 0.92 - sip * 0.22);
          applyBoneDelta(b.J_Bip_R_LowerArm, 0.04, 1.00 + sip * 0.52 + talkGest * 0.4, 0.04);
          applyBoneDelta(b.J_Bip_R_Hand, 0.08 + sip * 0.18, 0.08, -0.08);
        }
      } else {
        // Fluid walking/standing locomotion for push_cart, pull_basket, carry_bags, server_tray, barista, sales_present, gangster
        const bowW = (mode === 'sales_present' || mode === 'barista' || mode === 'server_tray') ? extGreetW : 0;
        const lThigh = stride * 0.44 * walkW;
        const rThigh = -stride * 0.44 * walkW;
        const lKnee = Math.max(0, -stride) * 0.56 * walkW;
        const rKnee = Math.max(0, stride) * 0.56 * walkW;

        hips.bone.position.set(
          hips.restPos.x,
          hips.restPos.y + Math.abs(stride) * 0.024 * walkW + breath * 0.004 * (1 - walkW),
          hips.restPos.z
        );
        applyBoneDelta(hips, 0.02 * walkW, stride * 0.055 * walkW + sway * 0.02 * (1 - walkW) + variantSpineYaw * 0.5, stride * 0.03 * walkW + variantHipShift);
        applyBoneDelta(b.J_Bip_C_Spine, 0.03 * walkW + bowW * 0.26 + breath * 0.015, -stride * 0.07 * walkW + sway * 0.04 + variantSpineYaw, -variantHipShift * 0.6);
        applyBoneDelta(b.J_Bip_C_Chest, bowW * 0.14 + breath * 0.014, -stride * 0.05 * walkW + variantSpineYaw * 0.5, 0);
        applyBoneDelta(b.J_Bip_C_Neck, bowW * 0.08 + talkNod * 0.5, Math.sin(t * 0.82) * 0.16 + cs.partnerYawDelta * (cs.hasNearbyPartner ? 0.7 : 0), variantHeadTilt * 0.4);
        applyBoneDelta(b.J_Bip_C_Head, talkNod + Math.sin(t * 1.15) * 0.05, Math.sin(t * 0.74) * 0.28 + cs.partnerYawDelta * (cs.hasNearbyPartner ? 1.0 : 0), variantHeadTilt);

        applyBoneDelta(b.J_Bip_L_UpperLeg, lThigh, 0, 0.025);
        applyBoneDelta(b.J_Bip_R_UpperLeg, rThigh, 0, -0.025);
        applyBoneDelta(b.J_Bip_L_LowerLeg, lKnee, 0, 0);
        applyBoneDelta(b.J_Bip_R_LowerLeg, rKnee, 0, 0);
        applyBoneDelta(b.J_Bip_L_Foot, -lKnee * 0.35 - lThigh * 0.22, 0, 0);
        applyBoneDelta(b.J_Bip_R_Foot, -rKnee * 0.35 - rThigh * 0.22, 0, 0);

        applyBoneDelta(b.J_Bip_L_Shoulder, 0, 0, -0.08);
        applyBoneDelta(b.J_Bip_R_Shoulder, 0, 0, 0.08);

        if (mode === 'push_cart') {
          applyBoneDelta(b.J_Bip_L_UpperArm, -0.10, -0.78, -0.96);
          applyBoneDelta(b.J_Bip_L_LowerArm, 0, -0.38, 0);
          applyBoneDelta(b.J_Bip_R_UpperArm, -0.10, 0.78, 0.96);
          applyBoneDelta(b.J_Bip_R_LowerArm, 0, 0.38, 0);
        } else if (mode === 'pull_basket') {
          applyBoneDelta(b.J_Bip_L_UpperArm, 0.04, -0.14 - stride * 0.30 * walkW, -1.20);
          applyBoneDelta(b.J_Bip_L_LowerArm, 0, -0.26 - Math.max(0, stride) * 0.22 * walkW, 0);
          applyBoneDelta(b.J_Bip_R_UpperArm, 0.08, -0.34, 1.16);
          applyBoneDelta(b.J_Bip_R_LowerArm, 0, 0.16, 0);
        } else if (mode === 'server_tray') {
          applyBoneDelta(b.J_Bip_L_UpperArm, -0.06, -0.38, -1.08);
          applyBoneDelta(b.J_Bip_L_LowerArm, 0, -1.16, 0);
          applyBoneDelta(b.J_Bip_R_UpperArm, -0.06, 0.38, 1.08);
          applyBoneDelta(b.J_Bip_R_LowerArm, 0, 1.16, 0);
        } else if (mode === 'barista') {
          const pour = Math.sin(t * 2.9) * 0.18;
          applyBoneDelta(b.J_Bip_L_UpperArm, -0.08, -0.54 + pour * 0.4, -1.04);
          applyBoneDelta(b.J_Bip_L_LowerArm, 0, -0.88 - pour * 0.3, 0);
          applyBoneDelta(b.J_Bip_R_UpperArm, -0.08, 0.56 - pour * 0.5, 1.02);
          applyBoneDelta(b.J_Bip_R_LowerArm, 0, 0.92 + pour * 0.4, 0);
        } else if (mode === 'sales_present') {
          if (heldProp === 'pool_cue') {
            // Poised Challenger NPC holding the international pool cue upright by its Rear Black Butt in the right hand!
            if (leftBowlPropGroupRef.current) leftBowlPropGroupRef.current.visible = false;
            const idleSway = Math.sin(t * 0.9) * 0.04;
            applyBoneDelta(b.J_Bip_C_Head, 0.05 + talkNod, Math.sin(t * 0.6) * 0.14, 0.02);
            // Right arm relaxed beside right hip gripping the rear cue butt wrap with tip pointing UPWARD
            applyBoneDelta(b.J_Bip_R_UpperArm, 0.04, 0.22 + idleSway, 1.18);
            applyBoneDelta(b.J_Bip_R_LowerArm, 0.04, 0.62, 0.06);
            applyBoneDelta(b.J_Bip_R_Hand, 0.05, 0.08, -0.06);
            // Left arm relaxed naturally at left waist/hip
            applyBoneDelta(b.J_Bip_L_UpperArm, 0.05, -0.18, -1.18);
            applyBoneDelta(b.J_Bip_L_LowerArm, 0.0, -0.44, -0.04);
            applyBoneDelta(b.J_Bip_L_Hand, 0.04, -0.06, 0.06);
          } else {
            const pres = Math.max(0, Math.sin(t * 0.85 + seed));
            applyBoneDelta(b.J_Bip_L_UpperArm, 0.04, -0.28, -1.14);
            applyBoneDelta(b.J_Bip_L_LowerArm, 0, -0.72, 0);
            applyBoneDelta(
              b.J_Bip_R_UpperArm,
              -0.08 * pres,
              0.28 + pres * 0.44 + talkGest * 0.4,
              1.14 - pres * 0.28
            );
            applyBoneDelta(b.J_Bip_R_LowerArm, 0, 0.72 - pres * 0.34 + talkGest * 0.4, 0);
          }
        } else {
          // carry_bags & gangster: natural lively arm swing + talking hand gestures!
          const swingAmp = mode === 'gangster' ? 0.38 : 0.26;
          applyBoneDelta(b.J_Bip_L_UpperArm, 0.05, -0.12 - stride * swingAmp * walkW - talkGest * 0.35, mode === 'gangster' ? -1.12 : -1.20);
          applyBoneDelta(b.J_Bip_L_LowerArm, 0, -0.24 - Math.max(0, stride) * 0.24 * walkW - talkW * 0.38, 0);
          applyBoneDelta(b.J_Bip_R_UpperArm, 0.05, 0.12 + stride * swingAmp * walkW + talkGest * 0.55, mode === 'gangster' ? 1.12 : 1.20);
          applyBoneDelta(b.J_Bip_R_LowerArm, 0, 0.24 + Math.max(0, -stride) * 0.24 * walkW + talkW * 0.52, 0);
        }
      }
    } else if (mode === 'seated_arcade' || mode === 'seated_bench') {
      // ── GROUNDED SEATED POSTURE (VERIFIED ON SEAT CUSHION, NEVER FLOATING) ──
      const isArcade = mode === 'seated_arcade';
      const seatDropY = computeGroundedSeatDropY(hips.restPos.y, seatHeight);
      hips.bone.position.set(
        hips.restPos.x,
        hips.restPos.y - seatDropY + breath * 0.004,
        hips.restPos.z - 0.04
      );
      applyBoneDelta(hips, 0.04, sway * 0.02, 0);

      const nearPlayerSeated = distSqToPlayerRef.current <= 9.5 * 9.5;
      const seatedGestAmp = nearPlayerSeated ? 1.0 : 0.35;
      const leanFwd = isArcade ? 0.14 : 0.03;
      applyBoneDelta(b.J_Bip_C_Spine, leanFwd + breath * 0.015, sway * 0.03 * seatedGestAmp, 0);
      applyBoneDelta(b.J_Bip_C_Chest, (isArcade ? 0.09 : 0.02) + breath * 0.015, sway * 0.025 * seatedGestAmp, 0);
      applyBoneDelta(b.J_Bip_C_UpperChest, 0.03, 0, 0);
      applyBoneDelta(b.J_Bip_C_Neck, isArcade ? 0.10 : 0.04, Math.sin(t * 0.82) * 0.12 * seatedGestAmp, 0);
      applyBoneDelta(
        b.J_Bip_C_Head,
        (isArcade ? 0.16 : 0.06) + Math.sin(t * 1.15) * 0.045 * seatedGestAmp,
        Math.sin(t * 0.78) * 0.22 * seatedGestAmp,
        Math.sin(t * 0.65) * 0.045 * seatedGestAmp
      );

      // Grounded thighs bent forward ~82° & knees slightly spread
      applyBoneDelta(b.J_Bip_L_UpperLeg, -1.42, 0.16, 0.12);
      applyBoneDelta(b.J_Bip_R_UpperLeg, -1.42, -0.16, -0.12);
      applyBoneDelta(b.J_Bip_L_LowerLeg, 1.38, 0, 0);
      applyBoneDelta(b.J_Bip_R_LowerLeg, 1.38, 0, 0);
      applyBoneDelta(b.J_Bip_L_Foot, 0.08, 0, 0);
      applyBoneDelta(b.J_Bip_R_Foot, 0.08, 0, 0);

      applyBoneDelta(b.J_Bip_L_Shoulder, 0, 0, -0.06);
      applyBoneDelta(b.J_Bip_R_Shoulder, 0, 0, 0.06);

      if (isArcade) {
        // Hands placed squarely on arcade table deck: left hand gripping joystick, right hand tapping fire button!
        const joyStirX = Math.sin(t * 2.6) * 0.085 * seatedGestAmp;
        const joyStirY = Math.cos(t * 2.1) * 0.095 * seatedGestAmp;
        const fireTap = Math.max(0, Math.sin(t * 5.2)) * 0.095 * seatedGestAmp;
        applyBoneDelta(b.J_Bip_L_UpperArm, -0.24 + joyStirX, -0.74 + joyStirY, -0.90);
        applyBoneDelta(b.J_Bip_L_LowerArm, 0.05, -0.96 - joyStirY * 0.65, -0.06);
        applyBoneDelta(b.J_Bip_L_Hand, 0.10, -0.10, 0.14);

        applyBoneDelta(b.J_Bip_R_UpperArm, -0.22 + fireTap * 0.45, 0.72, 0.90);
        applyBoneDelta(b.J_Bip_R_LowerArm, 0.05, 0.94 + fireTap * 1.15, 0.06);
        applyBoneDelta(b.J_Bip_R_Hand, 0.10 + fireTap * 0.85, 0.08, -0.10);
      } else {
        // Seated bench anywhere in mall: gentle random hand & head gestures when player approaches!
        const benchPhone = nearPlayerSeated && (act.currentAction === 1 || act.currentAction === 4) ? act.actionBlend : 0;
        const benchGesture = nearPlayerSeated && act.currentAction === 3 ? act.actionBlend * Math.sin(t * 2.8) * 0.14 : 0;
        applyBoneDelta(b.J_Bip_L_UpperArm, 0.05, -0.36 - benchGesture * 0.4, -1.08);
        applyBoneDelta(b.J_Bip_L_LowerArm, 0, -0.72 - benchGesture * 0.5, -0.05);
        applyBoneDelta(b.J_Bip_L_Hand, 0.06, -0.06, 0.08);

        applyBoneDelta(
          b.J_Bip_R_UpperArm,
          THREE.MathUtils.lerp(0.05, -0.14, benchPhone),
          THREE.MathUtils.lerp(0.42 + benchGesture, 0.62, benchPhone),
          THREE.MathUtils.lerp(1.02 - benchGesture * 0.4, 0.88, benchPhone)
        );
        applyBoneDelta(
          b.J_Bip_R_LowerArm,
          0,
          THREE.MathUtils.lerp(0.85 + benchGesture * 0.6, 1.24, benchPhone),
          0.05
        );
        applyBoneDelta(b.J_Bip_R_Hand, 0.08 + benchPhone * 0.14, 0.08 + benchPhone * 0.12, -0.08);
        if (heldPropGroupRef.current && benchPhone > 0.25) {
          heldPropGroupRef.current.visible = true;
        }
      }

      for (const prefix of ['L', 'R'] as const) {
        const s = prefix === 'L' ? -1 : 1;
        for (const finger of ['Index', 'Middle', 'Ring', 'Little'] as const) {
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}1`], 0, 0, s * 0.34);
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}2`], 0, 0, s * 0.42);
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}3`], 0, 0, s * 0.24);
        }
      }
    } else if (mode === 'wash_hands') {
      // ── RESTROOM HAND-WASHING AT VANITY SINK & MIRROR GLANCE ──────────────
      const scrub = Math.sin(t * 5.4);
      const mirrorGlance = THREE.MathUtils.clamp((Math.sin(t * 0.45) - 0.35) * 2.0, 0, 1);

      hips.bone.position.set(hips.restPos.x, hips.restPos.y + breath * 0.004, hips.restPos.z);
      applyBoneDelta(hips, 0.04, sway * 0.015, 0);
      applyBoneDelta(b.J_Bip_C_Spine, 0.09 * (1 - mirrorGlance * 0.5) + breath * 0.012, 0, 0);
      applyBoneDelta(b.J_Bip_C_Chest, 0.07 * (1 - mirrorGlance * 0.5) + breath * 0.014, 0, 0);
      applyBoneDelta(b.J_Bip_C_UpperChest, 0.03, 0, 0);

      // Look down at running water while scrubbing, then glance up into the mirror
      applyBoneDelta(b.J_Bip_C_Neck, THREE.MathUtils.lerp(0.14, -0.02, mirrorGlance), Math.sin(t * 0.6) * 0.06, 0);
      applyBoneDelta(
        b.J_Bip_C_Head,
        THREE.MathUtils.lerp(0.22, -0.04, mirrorGlance) + Math.sin(t * 1.4) * 0.02,
        Math.sin(t * 0.72) * 0.12 * mirrorGlance,
        Math.sin(t * 0.65) * 0.03
      );

      applyBoneDelta(b.J_Bip_L_UpperLeg, 0, 0, 0.028);
      applyBoneDelta(b.J_Bip_R_UpperLeg, 0, 0, -0.028);
      applyBoneDelta(b.J_Bip_L_LowerLeg, 0, 0, 0);
      applyBoneDelta(b.J_Bip_R_LowerLeg, 0, 0, 0);

      // Both hands reaching forward over basin, rubbing smoothly under faucet
      applyBoneDelta(b.J_Bip_L_Shoulder, 0, 0, -0.06);
      applyBoneDelta(b.J_Bip_R_Shoulder, 0, 0, 0.06);
      applyBoneDelta(b.J_Bip_L_UpperArm, -0.14, -0.58 + scrub * 0.04, -0.98);
      applyBoneDelta(b.J_Bip_L_LowerArm, 0.04, -0.78 - scrub * 0.08, -0.06);
      applyBoneDelta(b.J_Bip_L_Hand, 0.08 + scrub * 0.08, -0.14, 0.14);

      applyBoneDelta(b.J_Bip_R_UpperArm, -0.14, 0.58 - scrub * 0.04, 0.98);
      applyBoneDelta(b.J_Bip_R_LowerArm, 0.04, 0.78 + scrub * 0.08, 0.06);
      applyBoneDelta(b.J_Bip_R_Hand, 0.08 - scrub * 0.08, 0.14, -0.14);

      for (const prefix of ['L', 'R'] as const) {
        const s = prefix === 'L' ? -1 : 1;
        for (const finger of ['Index', 'Middle', 'Ring', 'Little'] as const) {
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}1`], 0, 0, s * 0.24);
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}2`], 0, 0, s * 0.28);
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}3`], 0, 0, s * 0.16);
        }
      }
    } else if (mode === 'cashier') {
      // ── GAME CENTER TOKEN BAR POS CASHIER ─────────────────────────────────
      const waveW = THREE.MathUtils.clamp((Math.sin(t * 0.46) - 0.45) * 2.2, 0, 1);

      hips.bone.position.set(hips.restPos.x, hips.restPos.y + breath * 0.004, hips.restPos.z);
      applyBoneDelta(hips, 0, sway * 0.025, 0);
      applyBoneDelta(b.J_Bip_C_Spine, breath * 0.014, sway * 0.028, 0);
      applyBoneDelta(b.J_Bip_C_Chest, breath * 0.018 + waveW * 0.03, sway * 0.02, 0);
      applyBoneDelta(b.J_Bip_C_UpperChest, breath * 0.012, 0, 0);
      applyBoneDelta(b.J_Bip_C_Neck, Math.sin(t * 1.1) * 0.025, Math.sin(t * 0.68) * 0.10, 0);
      applyBoneDelta(
        b.J_Bip_C_Head,
        Math.sin(t * 1.2) * 0.03 + 0.04 * (1 - waveW),
        Math.sin(t * 0.68) * 0.16,
        Math.sin(t * 0.72) * 0.03
      );

      applyBoneDelta(b.J_Bip_L_UpperLeg, 0, 0, 0.02);
      applyBoneDelta(b.J_Bip_R_UpperLeg, 0, 0, -0.02);
      applyBoneDelta(b.J_Bip_L_LowerLeg, 0, 0, 0);
      applyBoneDelta(b.J_Bip_R_LowerLeg, 0, 0, 0);

      const typeL = Math.sin(t * 5.2) * 0.04;
      applyBoneDelta(b.J_Bip_L_Shoulder, 0, 0, -0.07);
      applyBoneDelta(b.J_Bip_L_UpperArm, -0.06, -0.46, -1.04);
      applyBoneDelta(b.J_Bip_L_LowerArm, 0, -0.78 + typeL, -0.05);
      applyBoneDelta(b.J_Bip_L_Hand, 0.06 + typeL * 1.2, -0.08, 0.08);

      const typeR = Math.cos(t * 5.6) * 0.04;
      const wavePulse = Math.sin(t * 5.8) * 0.22 * waveW;
      applyBoneDelta(b.J_Bip_R_Shoulder, 0, 0, 0.07 - waveW * 0.08);
      applyBoneDelta(
        b.J_Bip_R_UpperArm,
        -0.06 - waveW * 0.14,
        THREE.MathUtils.lerp(0.46, 0.56, waveW),
        THREE.MathUtils.lerp(1.04, 0.54, waveW)
      );
      applyBoneDelta(
        b.J_Bip_R_LowerArm,
        0,
        THREE.MathUtils.lerp(0.78 + typeR, 1.08 + wavePulse * 0.35, waveW),
        0.05 + wavePulse
      );
      applyBoneDelta(b.J_Bip_R_Hand, 0.06 + typeR, 0.08, -0.08 + wavePulse * 0.9);

      for (const prefix of ['L', 'R'] as const) {
        const s = prefix === 'L' ? -1 : 1;
        const openWave = prefix === 'R' ? 1 - waveW * 0.75 : 1;
        for (const finger of ['Index', 'Middle', 'Ring', 'Little'] as const) {
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}1`], 0, 0, s * 0.24 * openWave);
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}2`], 0, 0, s * 0.32 * openWave);
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}3`], 0, 0, s * 0.18 * openWave);
        }
      }
    } else {
      // ── STANDING / WALKING / GUARD WITH RANDOMIZED LIFELIKE ACTIONS ───────
      const isGuard = mode === 'guard';
      const holdInspectW = !isGuard && act.currentAction === 1 ? act.actionBlend : 0;
      const placeItemW = !isGuard && act.currentAction === 2 ? act.actionBlend : 0;
      const autoWave =
        !isGuard && act.currentAction === 3
          ? act.actionBlend * Math.max(0, Math.sin(t * 1.15))
          : 0;
      const greetW = Math.max(extGreetW, autoWave);
      const wristW = act.currentAction === 4 ? act.actionBlend : 0;

      if (heldPropGroupRef.current && (holdInspectW > 0.35 || placeItemW > 0.35)) {
        heldPropGroupRef.current.visible = true;
      }

      // 1. Hips: natural walking bounce & subtle idle weight shift
      hips.bone.position.set(
        hips.restPos.x,
        hips.restPos.y + Math.abs(stride) * 0.022 * walkW + breath * 0.004 * (1 - walkW),
        hips.restPos.z
      );
      applyBoneDelta(
        hips,
        0.015 * walkW + placeItemW * 0.05,
        stride * 0.052 * walkW + sway * (isGuard ? 0.008 : 0.018) * (1 - walkW),
        stride * 0.028 * walkW
      );

      // 2. Spine, Chest, Neck & Head (bows head down naturally when inspecting held item or placing item!)
      applyBoneDelta(
        b.J_Bip_C_Spine,
        breath * 0.014 + holdInspectW * 0.05 + placeItemW * 0.09,
        -stride * 0.035 * walkW,
        -stride * 0.016 * walkW
      );
      applyBoneDelta(
        b.J_Bip_C_Chest,
        breath * 0.018 + greetW * 0.035 + holdInspectW * 0.04 + placeItemW * 0.06,
        -stride * 0.028 * walkW,
        0
      );
      applyBoneDelta(b.J_Bip_C_UpperChest, breath * 0.012, 0, 0);

      const scanYaw = isGuard ? Math.sin(t * 0.55) * 0.28 : Math.sin(t * 0.65) * 0.18;
      const bowHeadDown = holdInspectW * 0.24 + placeItemW * 0.18 + wristW * 0.16;
      const headPitch =
        bowHeadDown + Math.sin(t * 1.6) * 0.03 * greetW + Math.sin(t * 0.9) * 0.02;
      applyBoneDelta(
        b.J_Bip_C_Neck,
        0.02 * greetW + bowHeadDown * 0.45,
        scanYaw * 0.45 * (1 - greetW) * (1 - holdInspectW * 0.7),
        0
      );
      applyBoneDelta(
        b.J_Bip_C_Head,
        headPitch,
        scanYaw * 0.75 * (1 - greetW) * (1 - holdInspectW * 0.7) + wristW * 0.18 - holdInspectW * 0.12,
        Math.sin(t * 0.75) * 0.03 * (isGuard ? 0.3 : 1)
      );

      // 3. Legs & Feet: crisp anatomical walking gait
      const lThigh = -stride * 0.34 * walkW;
      const rThigh = stride * 0.34 * walkW;
      const lKnee = Math.max(0, Math.sin(walkP + 0.72)) * 0.48 * walkW;
      const rKnee = Math.max(0, -Math.sin(walkP + 0.72)) * 0.48 * walkW;
      const stanceSpread = isGuard ? 0.045 : 0.025;
      applyBoneDelta(b.J_Bip_L_UpperLeg, lThigh, 0, stanceSpread * (1 - walkW));
      applyBoneDelta(b.J_Bip_R_UpperLeg, rThigh, 0, -stanceSpread * (1 - walkW));
      applyBoneDelta(b.J_Bip_L_LowerLeg, lKnee, 0, 0);
      applyBoneDelta(b.J_Bip_R_LowerLeg, rKnee, 0, 0);
      applyBoneDelta(b.J_Bip_L_Foot, -lKnee * 0.35 - lThigh * 0.25, 0, 0);
      applyBoneDelta(b.J_Bip_R_Foot, -rKnee * 0.35 - rThigh * 0.25, 0, 0);

      // 4. Shoulders & Arms
      applyBoneDelta(b.J_Bip_L_Shoulder, 0, 0, -0.09);
      applyBoneDelta(b.J_Bip_R_Shoulder, 0, 0, 0.09 - greetW * 0.08);

      // Left arm: relaxed walk swing, guard clasp, or glancing at wrist
      const lArmDropZ = THREE.MathUtils.lerp(-1.22 + breath * 0.02, -0.96, wristW);
      const lArmFwdY = THREE.MathUtils.lerp(
        (isGuard ? -0.22 : -0.14) - stride * 0.24 * walkW,
        -0.52,
        wristW
      );
      const lForearmBendY = THREE.MathUtils.lerp(
        (isGuard ? -0.44 : -0.26) - Math.max(0, stride) * 0.24 * walkW,
        -1.15,
        wristW
      );
      applyBoneDelta(b.J_Bip_L_UpperArm, 0.06, lArmFwdY, lArmDropZ);
      applyBoneDelta(b.J_Bip_L_LowerArm, 0.0, lForearmBendY, -0.04);
      applyBoneDelta(b.J_Bip_L_Hand, 0.05, -0.06, 0.08);

      // Right arm: natural walk swing, holding & inspecting item, placing item forward, or friendly wave!
      const wavePulse = Math.sin(t * 5.2) * 0.20 * greetW;
      const placeSwing = Math.sin(t * 1.4) * 0.10;
      let rDrop = 1.22 - breath * 0.02;
      let rFwd = (isGuard ? 0.22 : 0.14) + stride * 0.24 * walkW;
      let rBend = (isGuard ? 0.44 : 0.26) + Math.max(0, -stride) * 0.24 * walkW;

      if (holdInspectW > 0.01) {
        rDrop = THREE.MathUtils.lerp(rDrop, 0.90, holdInspectW);
        rFwd = THREE.MathUtils.lerp(rFwd, 0.56, holdInspectW);
        rBend = THREE.MathUtils.lerp(rBend, 1.18 + Math.sin(t * 1.6) * 0.06, holdInspectW);
      }
      if (placeItemW > 0.01) {
        rDrop = THREE.MathUtils.lerp(rDrop, 0.84, placeItemW);
        rFwd = THREE.MathUtils.lerp(rFwd, 0.68 + placeSwing, placeItemW);
        rBend = THREE.MathUtils.lerp(rBend, 0.48 - placeSwing * 0.5, placeItemW);
      }

      applyBoneDelta(
        b.J_Bip_R_UpperArm,
        0.06 - greetW * 0.12 - placeItemW * 0.08,
        THREE.MathUtils.lerp(rFwd, 0.52, greetW),
        THREE.MathUtils.lerp(rDrop, 0.58, greetW)
      );
      applyBoneDelta(
        b.J_Bip_R_LowerArm,
        0.0,
        THREE.MathUtils.lerp(rBend, 1.05 + wavePulse * 0.35, greetW),
        0.04 + wavePulse
      );
      applyBoneDelta(b.J_Bip_R_Hand, 0.05 + holdInspectW * 0.14, 0.06, -0.08 + wavePulse * 0.9);
    }

    // 5. Specialist 30-bone Finger & Wrist Choreography (ONLY runs for specialist staff: Sales, Cashier, Barista, Server, Guard, Gangster!)
    // Basic walking/sitting/standing NPCs skip all finger/secondary bone math completely!
    if (isSpecialistRig) {
      for (const prefix of ['L', 'R'] as const) {
        const s = prefix === 'L' ? -1 : 1;
        let thumbCurl = 0.22;
        let indexCurl = 0.24;
        let midCurl = 0.28;
        let ringCurl = 0.30;
        let littleCurl = 0.32;

        if (mode === 'cashier') {
          // Cashier POS keypad tapping (right index/middle) & barcode/receipt pinch (left)
          const tap = Math.max(0, Math.sin(t * 7.5 + (prefix === 'R' ? 0 : 1.7)));
          indexCurl = prefix === 'R' ? 0.14 + tap * 0.42 : 0.44;
          midCurl = prefix === 'R' ? 0.28 + (1 - tap) * 0.35 : 0.48;
          thumbCurl = 0.35;
          ringCurl = 0.52;
          littleCurl = 0.58;
        } else if (mode === 'sales_present') {
          // Sales staff: welcoming open palm with graceful gentle finger spread
          const openMul = Math.max(0.18, 0.55 - extGreetW * 0.38);
          thumbCurl = 0.12 * openMul;
          indexCurl = 0.14 * openMul;
          midCurl = 0.16 * openMul;
          ringCurl = 0.20 * openMul;
          littleCurl = 0.24 * openMul;
        } else if (mode === 'barista') {
          // Barista: firm precision grip on espresso portafilter / shaker
          thumbCurl = 0.55;
          indexCurl = 0.72;
          midCurl = 0.78;
          ringCurl = 0.80;
          littleCurl = 0.75;
        } else if (mode === 'server_tray') {
          // Server: left palm flat & splayed under serving tray; right hand relaxed welcoming gesture
          if (prefix === 'L') {
            thumbCurl = 0.04;
            indexCurl = 0.05;
            midCurl = 0.06;
            ringCurl = 0.06;
            littleCurl = 0.08;
          } else {
            thumbCurl = 0.16;
            indexCurl = 0.18;
            midCurl = 0.20;
            ringCurl = 0.24;
            littleCurl = 0.28;
          }
        } else if (mode === 'guard') {
          // Security guard: crisp flat-hand salute on greet, firm vigilant grip at rest
          const saluteOpen = prefix === 'R' && extGreetW > 0.25 ? 0.12 : 1.0;
          thumbCurl = 0.36 * saluteOpen;
          indexCurl = 0.42 * saluteOpen;
          midCurl = 0.48 * saluteOpen;
          ringCurl = 0.54 * saluteOpen;
          littleCurl = 0.58 * saluteOpen;
        } else if (mode === 'gangster') {
          // Gangster: clenched combat fists
          thumbCurl = 0.78;
          indexCurl = 1.05;
          midCurl = 1.12;
          ringCurl = 1.15;
          littleCurl = 1.12;
        }

        applyBoneDelta(b[`J_Bip_${prefix}_Thumb1`], 0, s * 0.15, s * thumbCurl * 0.65);
        applyBoneDelta(b[`J_Bip_${prefix}_Thumb2`], 0, 0, s * thumbCurl * 0.85);
        applyBoneDelta(b[`J_Bip_${prefix}_Thumb3`], 0, 0, s * thumbCurl * 0.55);

        const curls = [
          ['Index', indexCurl],
          ['Middle', midCurl],
          ['Ring', ringCurl],
          ['Little', littleCurl]
        ] as const;
        for (const [finger, cVal] of curls) {
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}1`], 0, 0, s * cVal * 0.75);
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}2`], 0, 0, s * cVal * 1.0);
          applyBoneDelta(b[`J_Bip_${prefix}_${finger}3`], 0, 0, s * cVal * 0.65);
        }
      }
    }

    // 6. Secondary hair & skirt/cloth gentle sway (Specialist Staff ONLY — zero cost for basic shoppers!)
    if (isSpecialistRig) {
      const secBounce = strideCos * 0.055 * walkW + sway * 0.016;
      for (let i = 0; i < hairBonesRef.current.length; i++) {
        applyBoneDelta(hairBonesRef.current[i], secBounce * 0.75, 0, secBounce * 0.35);
      }
      for (let i = 0; i < skirtBonesRef.current.length; i++) {
        applyBoneDelta(skirtBonesRef.current[i], stride * 0.08 * walkW, 0, 0);
      }
    }
  });

  return (
    <group ref={hostRef}>
      {modelScene && <primitive object={modelScene} />}
      {modelScene && chatText && (
        <Billboard position={[0, 1.86, 0]}>
          <mesh position={[0, 0, -0.01]} geometry={getSharedChatPillGeometry()}>
            <meshBasicMaterial color="#0f172a" transparent opacity={0.32} depthWrite={false} />
          </mesh>
          <Text
            fontSize={0.056}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
            maxWidth={0.48}
          >
            {chatText}
          </Text>
        </Billboard>
      )}
      {modelScene && (
        <group ref={attachedPropsRef} visible={inRangeRef.current}>
          {heldProp === 'shopping_cart' && (
            <group position={[0, 0, 0.72]}>
              <WinMartSilverMeshCart3D items={NPC_DEMO_CART_ITEMS} />
            </group>
          )}
          {heldProp === 'rolling_basket' && (
            <group position={[0.24, 0, -0.52]} rotation={[0, Math.PI, 0]}>
              <WinMartRollingBasket3D handleExtended items={NPC_DEMO_CART_ITEMS} />
            </group>
          )}
          {trayObj && (
            <group position={[0, 1.02, 0.36]}>
              <primitive object={trayObj} />
            </group>
          )}
        </group>
      )}
    </group>
  );
}
