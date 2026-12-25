import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshReflectorMaterial, Text } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getSharedCompressedGLTFLoader } from './gltfCompressionRuntime';
import { LayeredZoneGroup } from './MallLodEngine';
import {
  KICK_SCOOTER_PALETTES,
  liveSportGymState,
  PATIN_PALETTES,
  SPORT_GYM_BENCH_STATION,
  SPORT_MIRROR_STATION,
  SPORT_PAVILION_CENTER,
  SPORT_SPIN_BIKE_STATION,
  SPORT_TREADMILL_STATION,
  type KickScooterColorId,
  type PatinColorId,
  type SportCatalogCategory
} from './sportGearState';
import { createRetailLightConeAlphaTexture } from './ShopLightingAndMaterials';
import { BlenderVrmNpcModel } from './BlenderVrmNpcModel';
import { stepNpcSafeLocomotion, type NpcLocomotionState } from './npcRules';
import { useGameStore } from '../store/useGameStore';
import {
  getSharedBrushedMetalWearMap,
  getSharedCarbonWearMap,
  getSharedMatteCushionGrainMap,
  getSharedRoundedBoxGeo
} from './roundedCushionGeo';
import { BlenderMannequinModel } from './BlenderMannequinModel';
import { LIVE_NPC_COLLIDERS } from './mallLayout';
import { livePlayerTransform } from './characterRefinement';
import { KnockableShopFixture } from './KnockableShopFixture';
import { PHOTO_ASSETS, getSharedPhotoTexture } from './mallTextures';
import { ShopSignboardBackPanel, ShopZoneInfoPlaque } from './ShopSignboardBackPanel';

const SPORT_SALES_NPC1_URL = '/models/npcs/sport_sales_npc1.glb?v=2';

interface SportNpc1BoneEntry {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  restPos: THREE.Vector3;
}

const _npc1TmpEuler = new THREE.Euler();
const _npc1TmpQuat = new THREE.Quaternion();

function applyNpc1BoneDelta(
  entry: SportNpc1BoneEntry | undefined,
  rx: number,
  ry: number,
  rz: number
) {
  if (!entry) return;
  _npc1TmpEuler.set(rx, ry, rz, 'XYZ');
  _npc1TmpQuat.setFromEuler(_npc1TmpEuler);
  entry.bone.quaternion.copy(entry.restQuat).multiply(_npc1TmpQuat);
}

/**
 * Blender-converted VRM->GLB 3D Sales Staff NPC with full 141-bone procedural walk,
 * welcoming idle, gentle greeting wave, breathing & hair/skirt sway inside the Sport Shop.
 */
function SportSalesNpc1Model({
  walkWeightRef,
  walkPhaseRef,
  greetWeightRef
}: {
  walkWeightRef: React.MutableRefObject<number>;
  walkPhaseRef: React.MutableRefObject<number>;
  greetWeightRef: React.MutableRefObject<number>;
}) {
  const [modelScene, setModelScene] = useState<THREE.Object3D | null>(null);
  const bonesRef = useRef<Record<string, SportNpc1BoneEntry>>({});
  const hairBonesRef = useRef<SportNpc1BoneEntry[]>([]);
  const skirtBonesRef = useRef<SportNpc1BoneEntry[]>([]);

  useEffect(() => {
    let cancelled = false;
    const loader = getSharedCompressedGLTFLoader();

    loader.load(
      SPORT_SALES_NPC1_URL,
      (gltf) => {
        if (cancelled) return;
        const cloned = SkeletonUtils.clone(gltf.scene);
        const boneMap: Record<string, SportNpc1BoneEntry> = {};
        const hairBones: SportNpc1BoneEntry[] = [];
        const skirtBones: SportNpc1BoneEntry[] = [];

        cloned.traverse((obj) => {
          if (obj.name.startsWith('J_Bip_')) {
            boneMap[obj.name] = {
              bone: obj,
              restQuat: obj.quaternion.clone(),
              restPos: obj.position.clone()
            };
          } else if (obj.name.startsWith('J_Sec_Hair') && !obj.name.endsWith('_end')) {
            hairBones.push({
              bone: obj,
              restQuat: obj.quaternion.clone(),
              restPos: obj.position.clone()
            });
          } else if (obj.name.includes('Skirt') && !obj.name.endsWith('_end')) {
            skirtBones.push({
              bone: obj,
              restQuat: obj.quaternion.clone(),
              restPos: obj.position.clone()
            });
          }

          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (!mat) continue;
            const stdMat = mat as THREE.MeshStandardMaterial;
            const nl = (mat.name || '').toLowerCase();
            if ('envMapIntensity' in stdMat) {
              stdMat.envMapIntensity = 0.82;
            }
            const isOverlay =
              nl.includes('eyeiris') ||
              nl.includes('eyehighlight') ||
              nl.includes('facebrow') ||
              nl.includes('faceeyeline');
            if (isOverlay) {
              stdMat.transparent = true;
              stdMat.depthWrite = false;
              stdMat.polygonOffset = true;
              stdMat.polygonOffsetFactor = -1;
              stdMat.polygonOffsetUnits = -1;
            } else {
              stdMat.transparent = false;
              stdMat.depthWrite = true;
              stdMat.alphaTest = 0.5;
            }
            stdMat.needsUpdate = true;
          }
        });

        bonesRef.current = boneMap;
        hairBonesRef.current = hairBones;
        skirtBonesRef.current = skirtBones;
        setModelScene(cloned);
      },
      undefined,
      (err) => {
        if (!cancelled) {
          console.warn('[SportSalesNpc1Model] Failed to load sport_sales_npc1.glb:', err);
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, []);

  useFrame(({ clock }) => {
    const b = bonesRef.current;
    if (!b.J_Bip_C_Hips) return;

    const t = clock.getElapsedTime();
    const walkW = walkWeightRef.current;
    const walkP = walkPhaseRef.current;
    const greetW = greetWeightRef.current;

    const breath = Math.sin(t * 2.1);
    const sway = Math.sin(t * 1.05);
    const stride = Math.sin(walkP);
    const strideCos = Math.cos(walkP);

    // 1. Hips: subtle natural step bounce & gentle feminine hip sway
    const hips = b.J_Bip_C_Hips;
    hips.bone.position.set(
      hips.restPos.x,
      hips.restPos.y + Math.abs(stride) * 0.022 * walkW + breath * 0.004 * (1 - walkW),
      hips.restPos.z
    );
    applyNpc1BoneDelta(
      hips,
      0.015 * walkW,
      stride * 0.055 * walkW + sway * 0.018 * (1 - walkW),
      stride * 0.032 * walkW
    );

    // 2. Spine, Chest, Neck & Head: natural breathing, counter-twist during walk & friendly nod
    applyNpc1BoneDelta(b.J_Bip_C_Spine, breath * 0.014, -stride * 0.035 * walkW, -stride * 0.018 * walkW);
    applyNpc1BoneDelta(b.J_Bip_C_Chest, breath * 0.018 + greetW * 0.04, -stride * 0.03 * walkW, 0);
    applyNpc1BoneDelta(b.J_Bip_C_UpperChest, breath * 0.012, 0, 0);
    applyNpc1BoneDelta(
      b.J_Bip_C_Neck,
      0.02 * greetW + Math.sin(t * 1.4) * 0.02,
      Math.sin(t * 0.65) * 0.10 * (1 - greetW),
      0
    );
    applyNpc1BoneDelta(
      b.J_Bip_C_Head,
      Math.sin(t * 1.8) * 0.035 * greetW + Math.sin(t * 0.9) * 0.02,
      Math.sin(t * 0.65) * 0.16 * (1 - greetW),
      Math.sin(t * 0.8) * 0.035
    );

    // 3. Legs & Feet: crisp anatomical walking gait (rotX < 0 swings thigh forward +Z; rotX > 0 bends knee back -Z)
    const lThigh = -stride * 0.34 * walkW;
    const rThigh = stride * 0.34 * walkW;
    const lKnee = Math.max(0, Math.sin(walkP + 0.72)) * 0.48 * walkW;
    const rKnee = Math.max(0, -Math.sin(walkP + 0.72)) * 0.48 * walkW;
    applyNpc1BoneDelta(b.J_Bip_L_UpperLeg, lThigh, 0, 0.025 * (1 - walkW));
    applyNpc1BoneDelta(b.J_Bip_R_UpperLeg, rThigh, 0, -0.025 * (1 - walkW));
    applyNpc1BoneDelta(b.J_Bip_L_LowerLeg, lKnee, 0, 0);
    applyNpc1BoneDelta(b.J_Bip_R_LowerLeg, rKnee, 0, 0);
    applyNpc1BoneDelta(b.J_Bip_L_Foot, -lKnee * 0.35 - lThigh * 0.25, 0, 0);
    applyNpc1BoneDelta(b.J_Bip_R_Foot, -rKnee * 0.35 - rThigh * 0.25, 0, 0);

    // 4. Shoulders & Arms: cleanly lowered from T-pose (L rotZ < 0, R rotZ > 0) + natural walk swing & friendly greeting wave
    applyNpc1BoneDelta(b.J_Bip_L_Shoulder, 0, 0, -0.09);
    applyNpc1BoneDelta(b.J_Bip_R_Shoulder, 0, 0, 0.09 - greetW * 0.08);

    // Left arm: relaxed downward beside hip (~70 deg) + opposite leg walk swing
    applyNpc1BoneDelta(
      b.J_Bip_L_UpperArm,
      0.06,
      -0.14 - stride * 0.24 * walkW,
      -1.22 + breath * 0.022
    );
    applyNpc1BoneDelta(
      b.J_Bip_L_LowerArm,
      0.0,
      -0.28 - Math.max(0, stride) * 0.24 * walkW,
      -0.04
    );
    applyNpc1BoneDelta(b.J_Bip_L_Hand, 0.05, -0.06, 0.08);

    // Right arm: relaxed downward + walk swing, smoothly raises into a polite welcoming wave when shopper approaches
    const wavePulse = Math.sin(t * 5.2) * 0.20 * greetW;
    const rArmDropZ = THREE.MathUtils.lerp(1.22 - breath * 0.022, 0.58, greetW);
    const rArmFwdY = THREE.MathUtils.lerp(0.14 + stride * 0.24 * walkW, 0.52, greetW);
    const rForearmBendY = THREE.MathUtils.lerp(
      0.28 + Math.max(0, -stride) * 0.24 * walkW,
      1.05 + wavePulse * 0.35,
      greetW
    );
    applyNpc1BoneDelta(b.J_Bip_R_UpperArm, 0.06 - greetW * 0.12, rArmFwdY, rArmDropZ);
    applyNpc1BoneDelta(b.J_Bip_R_LowerArm, 0.0, rForearmBendY, 0.04 + wavePulse);
    applyNpc1BoneDelta(b.J_Bip_R_Hand, 0.05, 0.06, -0.08 + wavePulse * 0.9);

    // 5. Soft natural finger curl so hands never look stiff
    for (const prefix of ['L', 'R'] as const) {
      const s = prefix === 'L' ? -1 : 1;
      const openWave = prefix === 'R' ? 1 - greetW * 0.72 : 1;
      for (const finger of ['Index', 'Middle', 'Ring', 'Little'] as const) {
        applyNpc1BoneDelta(b[`J_Bip_${prefix}_${finger}1`], 0, 0, s * 0.22 * openWave);
        applyNpc1BoneDelta(b[`J_Bip_${prefix}_${finger}2`], 0, 0, s * 0.30 * openWave);
        applyNpc1BoneDelta(b[`J_Bip_${prefix}_${finger}3`], 0, 0, s * 0.18 * openWave);
      }
    }

    // 6. Gentle secondary hair & skirt bounce during movement
    const secBounce = strideCos * 0.055 * walkW + sway * 0.016;
    for (let i = 0; i < hairBonesRef.current.length; i++) {
      applyNpc1BoneDelta(hairBonesRef.current[i], secBounce * 0.75, 0, secBounce * 0.35);
    }
    for (let i = 0; i < skirtBonesRef.current.length; i++) {
      applyNpc1BoneDelta(skirtBonesRef.current[i], stride * 0.08 * walkW, 0, 0);
    }
  });

  if (!modelScene) return null;
  return <primitive object={modelScene} />;
}

/**
 * Rich illustrated Sport Shop Poster textures inspired directly by the user's 9 sports reference photos
 * (Home Fitness Equipment, Red-Flywheel Spin Bike, Gym Dumbbells, Jerseys/Sneakers/Rackets/Balls, Patin & Scooters).
 */
function createSportPosterTexture(
  title: string,
  subtitle: string,
  bgTop: string,
  bgBot: string,
  accent: string,
  motif: 'home_fitness' | 'apparel_rackets' | 'scooter_patin' | 'gym_strength'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 700;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 700);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 700);

  // Subtle dynamic diagonal athletic speed stripes
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-40 + i * 115, 700);
    ctx.lineTo(145 + i * 115, 0);
    ctx.lineTo(188 + i * 115, 0);
    ctx.lineTo(3 + i * 115, 700);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Header brand lockup
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '900 40px Inter, system-ui, sans-serif';
  ctx.fillText('SPORT - THỂ THAO', 256, 74);

  ctx.fillStyle = accent;
  ctx.fillRect(116, 92, 280, 6);

  // Clean showcase card backdrop in the middle
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.beginPath();
  ctx.roundRect(38, 126, 436, 392, 28);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  if (motif === 'home_fitness') {
    // Inspired by "DỤNG CỤ TẬP THỂ THAO TẠI NHÀ" + equipment collage:
    // White podiums, pink yoga ball, blue rolled mat, rainbow hoop, red/black punching bag, boxing gloves, dumbbells
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillRect(64, 412, 112, 82);
    ctx.fillRect(198, 376, 126, 118);
    ctx.fillRect(344, 404, 106, 90);

    // Rainbow hula hoop behind center podium
    const hoopGrad = ctx.createLinearGradient(170, 210, 290, 340);
    hoopGrad.addColorStop(0, '#ec4899');
    hoopGrad.addColorStop(0.35, '#eab308');
    hoopGrad.addColorStop(0.7, '#22c55e');
    hoopGrad.addColorStop(1, '#3b82f6');
    ctx.strokeStyle = hoopGrad;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(224, 296, 62, 0, Math.PI * 2);
    ctx.stroke();

    // Glossy pink yoga ball
    const ballGrad = ctx.createRadialGradient(272, 282, 10, 286, 304, 62);
    ballGrad.addColorStop(0, '#fbcfe8');
    ballGrad.addColorStop(0.45, '#ec4899');
    ballGrad.addColorStop(1, '#831843');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(286, 306, 56, 0, Math.PI * 2);
    ctx.fill();

    // Rolled blue yoga mat
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.roundRect(184, 346, 108, 30, 14);
    ctx.fill();
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.arc(198, 361, 14, 0, Math.PI * 2);
    ctx.fill();

    // Hanging black/red punching bag on right
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(398, 154);
    ctx.lineTo(376, 204);
    ctx.moveTo(398, 154);
    ctx.lineTo(420, 204);
    ctx.stroke();
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.roundRect(368, 200, 60, 168, 18);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(368, 224, 60, 32);

    // Blue inline skate on left podium
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.roundRect(80, 308, 82, 68, 14);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    for (const wx of [88, 112, 136, 158]) {
      ctx.beginPath();
      ctx.arc(wx, 392, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    // Colorful hex dumbbells on foreground
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(210, 444, 72, 18);
    ctx.fillRect(198, 430, 22, 46);
    ctx.fillRect(272, 430, 22, 46);
  } else if (motif === 'apparel_rackets') {
    // Inspired by Jerseys, Air Sneakers, Pickleball/Tennis Rackets & Balls
    // Blue sleeveless sport jersey
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(92, 168);
    ctx.lineTo(176, 168);
    ctx.lineTo(190, 294);
    ctx.lineTo(78, 294);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(114, 168, 40, 24);
    ctx.fillRect(88, 198, 14, 96);
    ctx.fillRect(166, 198, 14, 96);

    // Red sport jersey
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(212, 168);
    ctx.lineTo(296, 168);
    ctx.lineTo(310, 294);
    ctx.lineTo(198, 294);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(210, 232, 88, 22);

    // Pickleball Paddle (Carbon Cyan)
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.roundRect(334, 174, 98, 126, 26);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(344, 184, 78, 106, 20);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(354, 212);
    ctx.lineTo(412, 260);
    ctx.moveTo(354, 246);
    ctx.lineTo(412, 212);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(372, 298, 22, 64);

    // White/Blue Air Running Sneaker
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(86, 454);
    ctx.lineTo(256, 454);
    ctx.quadraticCurveTo(264, 412, 206, 398);
    ctx.lineTo(154, 362);
    ctx.lineTo(94, 392);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(90, 446, 166, 16);
    ctx.beginPath();
    ctx.moveTo(116, 424);
    ctx.lineTo(216, 408);
    ctx.lineTo(206, 426);
    ctx.closePath();
    ctx.fill();

    // Basketball & Soccer ball
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(326, 434, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(414, 436, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(414, 436, 13, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'scooter_patin') {
    // Youth Kick Scooter + Neon Patin Skate
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(106, 430);
    ctx.lineTo(266, 430);
    ctx.lineTo(240, 210);
    ctx.moveTo(204, 210);
    ctx.lineTo(286, 210);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(106, 444, 26, 0, Math.PI * 2);
    ctx.arc(272, 444, 26, 0, Math.PI * 2);
    ctx.fill();

    // Pink inline skate
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.moveTo(312, 232);
    ctx.lineTo(368, 232);
    ctx.lineTo(378, 294);
    ctx.lineTo(446, 310);
    ctx.lineTo(448, 344);
    ctx.lineTo(310, 344);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    for (const wx of [324, 358, 392, 426]) {
      ctx.beginPath();
      ctx.arc(wx, 370, 15, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Gym Strength, Treadmill, Orange Olympic Barbell & Red-Flywheel Spin Bike
    // Olympic Barbell with Orange Plates
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(108, 224, 296, 18);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(78, 174, 36, 118);
    ctx.fillRect(118, 188, 22, 90);
    ctx.fillRect(398, 174, 36, 118);
    ctx.fillRect(372, 188, 22, 90);

    // Commercial Treadmill silhouette
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(76, 442, 188, 24);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(240, 442);
    ctx.lineTo(222, 336);
    ctx.lineTo(188, 336);
    ctx.stroke();

    // Red-flywheel Spin Bike
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(392, 424, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(312, 464);
    ctx.lineTo(436, 464);
    ctx.moveTo(338, 464);
    ctx.lineTo(364, 356);
    ctx.moveTo(392, 424);
    ctx.lineTo(396, 338);
    ctx.stroke();
  }

  // Footer headline & subtitle
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 36px Inter, system-ui, sans-serif';
  ctx.fillText(title, 256, 578);

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 22px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 622);

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(166, 642, 180, 36, 18);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 20px Inter, system-ui, sans-serif';
  ctx.fillText('TRẢI NGHIỆM NGAY', 256, 667);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSportBannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1d4ed8');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 192);

  // Athletic speed-stripe header accents
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 180, 1024, 12);

  // Mini barbell emblem left & pickleball emblem right
  ctx.fillStyle = '#f97316';
  ctx.fillRect(62, 66, 16, 60);
  ctx.fillRect(138, 66, 16, 60);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(78, 90, 60, 12);

  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.roundRect(884, 52, 54, 68, 14);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(905, 118, 12, 30);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '900 70px Inter, system-ui, sans-serif';
  ctx.fillText('SPORT - THỂ THAO', 512, 104);

  ctx.fillStyle = '#bae6fd';
  ctx.font = '700 25px Inter, system-ui, sans-serif';
  ctx.fillText('MÁY CHẠY BỘ · GIÀN TẠ · PICKLEBALL · PATIN · SCOOTER · THỬ ĐỒ', 512, 152);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCourtFloorTexture(): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 512);
  grad.addColorStop(0, '#f1f5f9');
  grad.addColorStop(0.55, '#e2e8f0');
  grad.addColorStop(0.84, '#cbd5e1');
  grad.addColorStop(1, '#0284c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(14, 165, 233, 0.45)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 455, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 340, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 175, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(2, 132, 199, 0.38)';
  for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, -430);
    ctx.lineTo(-26, -396);
    ctx.lineTo(26, -396);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createTreadmillBeltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#151c27';
  ctx.fillRect(0, 0, 256, 512);

  // Ultra-subtle fine matte rubber grain lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
  for (let x = 36; x <= 218; x += 18) {
    ctx.fillRect(x, 0, 2, 512);
  }

  // Very soft low-contrast weave bands
  ctx.fillStyle = 'rgba(148, 163, 184, 0.035)';
  for (let y = 0; y < 512; y += 128) {
    ctx.fillRect(30, y, 196, 6);
  }

  // Thin faint side lane hairline stripes
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(22, 512);
  ctx.moveTo(234, 0);
  ctx.lineTo(234, 512);
  ctx.stroke();

  // Thin muted splice seam + faint slim rearward-pointing chevrons
  ctx.fillStyle = 'rgba(226, 232, 240, 0.07)';
  ctx.fillRect(32, 344, 192, 4);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cy of [214, 270]) {
    ctx.beginPath();
    ctx.moveTo(92, cy + 20);
    ctx.lineTo(128, cy);
    ctx.lineTo(164, cy + 20);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = 4;
  return tex;
}

/** Creates a hollow C-shaped circular counter extrusion with smooth rounded bevels & open North (-Z) exit doorway! */
function createSportHollowCRing(
  innerR: number,
  outerR: number,
  height: number,
  gapHalfAngle: number,
  segments = 44
): THREE.ExtrudeGeometry {
  const startAng = Math.PI * 0.5 + gapHalfAngle;
  const endAng = Math.PI * 2.5 - gapHalfAngle;
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = startAng + (endAng - startAng) * (i / segments);
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const a = startAng + (endAng - startAng) * (i / segments);
    shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
  }
  shape.closePath();
  const bevel = Math.min(0.016, height * 0.28);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, height - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: Math.min(0.014, (outerR - innerR) * 0.12),
    bevelSegments: 4,
    curveSegments: 1
  });
  geo.translate(0, 0, bevel);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Compact Cosmic Orange iPhone 17 resting flat on a gym shelf or spin bike tray during workouts */
function ParkedOrangeIphone17({
  position,
  rotation = [0, 0, 0]
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <group position={position} rotation={rotation}>
      {/* Glossy Cosmic Orange titanium body */}
      <mesh castShadow>
        <boxGeometry args={[0.078, 0.011, 0.162]} />
        <meshPhysicalMaterial
          color="#f97316"
          metalness={0.62}
          roughness={0.22}
          clearcoat={0.85}
        />
      </mesh>
      {/* Front OLED glass face facing up */}
      <mesh position={[0, 0.0062, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.068, 0.148]} />
        <meshStandardMaterial color="#0f172a" emissive="#1e3a5f" emissiveIntensity={0.45} roughness={0.14} />
      </mesh>
      {/* Orange metallic side rim highlight & triple camera island underside edge */}
      <mesh position={[0, -0.0055, -0.045]}>
        <boxGeometry args={[0.044, 0.004, 0.044]} />
        <meshStandardMaterial color="#ea580c" metalness={0.7} roughness={0.22} />
      </mesh>
    </group>
  );
}

function createTreadmillConsoleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  // Deep non-flickering OLED fitness console backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, 192);
  bg.addColorStop(0, '#071526');
  bg.addColorStop(1, '#0c233c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);

  // Crisp inner border
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.52)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 496, 176);

  // Header strip
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('AERORUN X5 · PRO', 24, 34);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('ACTIVE RUN', 382, 34);

  // Stadium 400m track graphic in center
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(178, 56, 156, 86, 43);
  ctx.stroke();
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(178, 56, 156, 86, 43);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('400M', 225, 107);

  // Left metric: SPEED
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('SPEED (KM/H)', 24, 72);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 40px monospace';
  ctx.fillText('08.5', 24, 118);

  // Right metric: CAL / PULSE
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('KCAL / BPM', 366, 72);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('142', 366, 116);
  ctx.fillStyle = '#f43f5e';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('♥ 128', 432, 115);

  // Bottom progress bar
  ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.fillRect(24, 158, 464, 10);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(24, 158, 290, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const TREADMILL_SLAT_COUNT = 14;
const _treadmillDummy = new THREE.Object3D();

/**
 * Interactive 3D Commercial Treadmill ("Máy chạy bộ AeroRun X5") with physically synchronized
 * 3D front-to-rear moving rubber tread slats, rotating front/rear rollers, zero-flicker self-lit OLED screen,
 * handrails & Start click trigger.
 */
function InteractiveTreadmillStation() {
  const gl = useThree((s) => s.gl);
  const startTreadmill = useGameStore((s) => s.startTreadmill);
  const beltTex = useMemo(() => createTreadmillBeltTexture(), []);
  const consoleTex = useMemo(() => createTreadmillConsoleTexture(), []);
  const slatsRef = useRef<THREE.InstancedMesh>(null);
  const frontRollerRef = useRef<THREE.Mesh>(null);
  const rearRollerRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    const maxAniso = Math.min(16, gl.capabilities.getMaxAnisotropy() || 4);
    beltTex.anisotropy = maxAniso;
    consoleTex.anisotropy = maxAniso;
    beltTex.needsUpdate = true;
    consoleTex.needsUpdate = true;
    return () => {
      beltTex.dispose();
      consoleTex.dispose();
    };
  }, [beltTex, consoleTex, gl]);

  // Helper to position all 14 3D tread slats strictly from front hood (+0.57) -> rear roller (-0.77)
  const updateSlats = useMemo(
    () => (phase: number) => {
      const mesh = slatsRef.current;
      if (!mesh) return;
      const frontZ = 0.56;
      const spanZ = 1.32;
      for (let i = 0; i < TREADMILL_SLAT_COUNT; i++) {
        // Increasing phase moves EVERY slat monotonically toward -Z (rear) under the runner's shoes!
        const u = (i / TREADMILL_SLAT_COUNT + phase) % 1;
        const z = frontZ - u * spanZ;
        // Softly tuck slats down at the front/rear roller wrap edges so there's zero pop-in
        const edgeFade = Math.min(1, Math.min(u, 1 - u) * 18);
        _treadmillDummy.position.set(0, 0.1945, z);
        _treadmillDummy.scale.set(1, edgeFade, 1);
        _treadmillDummy.updateMatrix();
        mesh.setMatrixAt(i, _treadmillDummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    []
  );

  useEffect(() => {
    updateSlats(liveSportGymState.treadmillBeltOffset);
  }, [updateSlats]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const running = liveSportGymState.activity === 'treadmill' && liveSportGymState.isPlaying;
    if (running) {
      const mps = liveSportGymState.treadmillSpeedKmh / 3.6;
      const beltSpanM = 1.32;
      // Exact 1:1 physical belt travel: phase advances by (mps * dt / beltSpanM) so belt & slats move rearward at true speed!
      liveSportGymState.treadmillBeltOffset =
        (liveSportGymState.treadmillBeltOffset + (mps * dt) / beltSpanM) % 1;
      liveSportGymState.treadmillDistanceM += mps * dt;

      // Exact UV lockstep: plane rotated -90° around X has uv.y=0 at +Z (front) & uv.y=1 at -Z (rear),
      // so negative offset.y shifts every texture feature from +Z -> -Z in exact lockstep with the 3D slats!
      beltTex.offset.y = -liveSportGymState.treadmillBeltOffset;
      updateSlats(liveSportGymState.treadmillBeltOffset);

      // Spin front & rear steel belt rollers backward (top surface moving toward -Z)
      const rollerDeltaRad = (mps * dt) / 0.042;
      if (frontRollerRef.current) frontRollerRef.current.rotation.x -= rollerDeltaRad;
      if (rearRollerRef.current) rearRollerRef.current.rotation.x -= rollerDeltaRad;
    }
  });

  const lx = SPORT_TREADMILL_STATION.x - SPORT_PAVILION_CENTER.x;
  const lz = SPORT_TREADMILL_STATION.z - SPORT_PAVILION_CENTER.z;

  return (
    <group
      name="sport-treadmill-station"
      userData={{ occlusionExempt: true }}
      position={[lx, 0, lz]}
      rotation={[0, SPORT_TREADMILL_STATION.rotY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        if (useGameStore.getState().activeSportGymActivity === 'none') {
          startTreadmill();
        }
      }}
    >
      {/* Anti-vibration rubber gym floor mat (rounded edges) */}
      <mesh position={[0, 0.015, 0]} geometry={getSharedRoundedBoxGeo(1.08, 0.03, 1.98, 0.04, 0.008)} receiveShadow>
        <meshStandardMaterial color="#1e293b" roughness={0.9} />
      </mesh>
      {/* Main heavy-duty steel treadmill deck chassis */}
      <mesh position={[0, 0.11, -0.02]} geometry={getSharedRoundedBoxGeo(0.84, 0.14, 1.72, 0.032, 0.014)} castShadow receiveShadow>
        <meshStandardMaterial color="#334155" metalness={0.55} roughness={0.38} />
      </mesh>
      {/* Brushed aluminum left & right footrest side rails */}
      {([-0.37, 0.37] as const).map((rx, i) => (
        <mesh key={i} position={[rx, 0.185, -0.06]} geometry={getSharedRoundedBoxGeo(0.09, 0.024, 1.48, 0.012, 0.005)} castShadow>
          <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.28} />
        </mesh>
      ))}
      {/* Rotating Front & Rear Aluminum Belt Rollers */}
      <mesh ref={frontRollerRef} position={[0, 0.155, 0.58]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.042, 0.042, 0.64, 14]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.24} />
      </mesh>
      <mesh ref={rearRollerRef} position={[0, 0.155, -0.78]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.042, 0.042, 0.64, 14]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.24} />
      </mesh>
      {/* Front motor hood cover */}
      <mesh position={[0, 0.21, 0.72]} geometry={getSharedRoundedBoxGeo(0.82, 0.16, 0.32, 0.036, 0.018)} castShadow>
        <meshPhysicalMaterial color="#1e293b" roughness={0.32} clearcoat={0.4} />
      </mesh>
      {/* Animated scrolling textured running belt */}
      <mesh position={[0, 0.191, -0.10]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[0.62, 1.34]} />
        <meshStandardMaterial map={beltTex} roughness={0.84} />
      </mesh>
      {/* 14 Ultra-Slim Subtle Matte Rubber Tread Lines physically moving Front (+Z) -> Rear (-Z) */}
      <instancedMesh ref={slatsRef} args={[undefined, undefined, TREADMILL_SLAT_COUNT]}>
        <boxGeometry args={[0.50, 0.0022, 0.014]} />
        <meshStandardMaterial color="#273244" roughness={0.92} metalness={0.04} transparent opacity={0.30} />
      </instancedMesh>
      {/* Dual angled metallic silver upright columns */}
      {([-0.38, 0.38] as const).map((ux, ui) => (
        <group key={ui} position={[ux, 0.72, 0.62]}>
          <mesh rotation={[-0.14, 0, 0]} geometry={getSharedRoundedBoxGeo(0.064, 1.18, 0.082, 0.016, 0.008)} castShadow>
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.22} />
          </mesh>
          {/* Ergonomic side safety handrail bar */}
          <mesh position={[0, 0.28, -0.26]} rotation={[Math.PI / 2 + 0.12, 0, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.48, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.72} />
          </mesh>
        </group>
      ))}
      {/* Ultra-Slim Tablet-Style Console Dashboard Head — rounded corners + 100% flicker-free OLED */}
      <group position={[0, 1.28, 0.56]} rotation={[0.40, 0, 0]}>
        {/* Slim main console panel */}
        <mesh geometry={getSharedRoundedBoxGeo(0.80, 0.25, 0.068, 0.028, 0.012)}>
          <meshStandardMaterial color="#1e293b" roughness={0.34} metalness={0.36} />
        </mesh>
        {/* Slim anodized LCD bezel frame (-Z face at z = -0.042) */}
        <mesh position={[0, 0.036, -0.038]} geometry={getSharedRoundedBoxGeo(0.50, 0.158, 0.010, 0.014, 0.003)}>
          <meshStandardMaterial color="#0b1220" roughness={0.40} metalness={0.25} />
        </mesh>
        {/* 100% Flicker-Free Self-Lit OLED Telemetry Screen */}
        <mesh position={[0, 0.036, -0.048]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.46, 0.136]} />
          <meshBasicMaterial
            map={consoleTex}
            toneMapped={false}
            polygonOffset
            polygonOffsetFactor={-4}
            polygonOffsetUnits={-4}
          />
        </mesh>
        {/* Slim tactile control buttons */}
        <mesh position={[-0.18, -0.084, -0.039]} geometry={getSharedRoundedBoxGeo(0.095, 0.034, 0.012, 0.008, 0.003)}>
          <meshBasicMaterial color="#22c55e" toneMapped={false} />
        </mesh>
        <mesh position={[0.18, -0.084, -0.039]} geometry={getSharedRoundedBoxGeo(0.095, 0.034, 0.012, 0.008, 0.003)}>
          <meshBasicMaterial color="#ef4444" toneMapped={false} />
        </mesh>
        {/* Red magnetic safety clip */}
        <mesh position={[0, -0.086, -0.040]} geometry={getSharedRoundedBoxGeo(0.046, 0.030, 0.014, 0.006, 0.003)}>
          <meshStandardMaterial color="#ef4444" roughness={0.35} />
        </mesh>
      </group>
      {/* Subtle floor cue label behind belt */}
      <Text
        position={[0, 0.036, -1.16]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.11}
        color="#0284c7"
        anchorX="center"
        anchorY="middle"
      >
        MÁY CHẠY BỘ · START
      </Text>
    </group>
  );
}

/**
 * Interactive 3D Multi-Gym Weight Bench & Press / Cable Pull / Smith Squat Machine
 * ("Ghế băng & Máy kéo / đẩy / gánh tạ") with live animated Olympic Orange-Plate Barbell,
 * sliding bench rail for unobstructed Squat stance, and 1:1 hand-grip locked Overhead Lat-Pulldown Bar!
 */
function InteractiveMultiGymStation() {
  const enterSportGymBench = useGameStore((s) => s.enterSportGymBench);
  const activeSportGymActivity = useGameStore((s) => s.activeSportGymActivity);
  const showPhoneOnSideShelf =
    activeSportGymActivity === 'bench_press' ||
    activeSportGymActivity === 'cable_pull' ||
    activeSportGymActivity === 'squat_rack';
  const barbellGroupRef = useRef<THREE.Group>(null);
  const cableBarRef = useRef<THREE.Group>(null);
  const cableWireRef = useRef<THREE.Mesh>(null);
  const weightStackMovRef = useRef<THREE.Group>(null);
  const benchGroupRef = useRef<THREE.Group>(null);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const act = liveSportGymState.activity;
    const barLift = liveSportGymState.barbellOffsetY; // 0..1
    const pullAmt = liveSportGymState.cableBarOffsetY; // 0..1
    const hasLiveGrip = liveSportGymState.gripReady;

    // Slide the utility bench smoothly forward clear of the rack bay during standing barbell squats!
    if (benchGroupRef.current) {
      const targetBenchZ = act === 'squat_rack' ? 1.14 : 0.28;
      benchGroupRef.current.position.z = THREE.MathUtils.damp(
        benchGroupRef.current.position.z,
        targetBenchZ,
        10,
        dt
      );
    }

    if (barbellGroupRef.current) {
      if (act === 'bench_press') {
        const targetY = hasLiveGrip ? liveSportGymState.gripLocalY : 0.78 + barLift * 0.28;
        const targetZ = hasLiveGrip ? THREE.MathUtils.clamp(liveSportGymState.gripLocalZ, -0.08, 0.18) : 0.04;
        barbellGroupRef.current.position.set(
          0,
          THREE.MathUtils.damp(barbellGroupRef.current.position.y, targetY, 24, dt),
          THREE.MathUtils.damp(barbellGroupRef.current.position.z, targetZ, 24, dt)
        );
      } else if (act === 'squat_rack') {
        const targetY = hasLiveGrip ? liveSportGymState.gripLocalY : 1.28 - barLift * 0.26;
        const targetZ = hasLiveGrip ? THREE.MathUtils.clamp(liveSportGymState.gripLocalZ, -0.12, 0.14) : 0.01;
        barbellGroupRef.current.position.set(
          0,
          THREE.MathUtils.damp(barbellGroupRef.current.position.y, targetY, 24, dt),
          THREE.MathUtils.damp(barbellGroupRef.current.position.z, targetZ, 24, dt)
        );
      } else {
        // Safely racked on mid-catches
        barbellGroupRef.current.position.set(
          0,
          THREE.MathUtils.damp(barbellGroupRef.current.position.y, 1.18, 12, dt),
          THREE.MathUtils.damp(barbellGroupRef.current.position.z, -0.02, 12, dt)
        );
      }
    }

    if (cableBarRef.current) {
      const defaultPullZ = 0.20;
      const targetBarY =
        act === 'cable_pull'
          ? hasLiveGrip
            ? liveSportGymState.gripLocalY
            : 1.44 - pullAmt * 0.36
          : 1.94;
      const targetBarZ =
        act === 'cable_pull' && hasLiveGrip
          ? THREE.MathUtils.clamp(liveSportGymState.gripLocalZ, 0.06, 0.34)
          : defaultPullZ;
      const curY = THREE.MathUtils.damp(cableBarRef.current.position.y, targetBarY, 24, dt);
      const curZ = THREE.MathUtils.damp(cableBarRef.current.position.z, targetBarZ, 24, dt);
      cableBarRef.current.position.set(0, curY, curZ);
      if (cableWireRef.current) {
        const wireTopY = 2.18;
        const wireLen = Math.max(0.10, wireTopY - curY);
        cableWireRef.current.scale.set(1, wireLen, 1);
        cableWireRef.current.position.set(0, wireTopY - wireLen * 0.5, curZ);
      }
    }

    if (weightStackMovRef.current) {
      // Rear stacked weight plates rise smoothly whenever pulling the cable bar!
      const rise = act === 'cable_pull' ? pullAmt * 0.44 : 0;
      weightStackMovRef.current.position.set(0, 0.38 + rise, -0.58);
    }
  });

  const lx = SPORT_GYM_BENCH_STATION.x - SPORT_PAVILION_CENTER.x;
  const lz = SPORT_GYM_BENCH_STATION.z - SPORT_PAVILION_CENTER.z;

  return (
    <group
      name="sport-multi-gym-station"
      userData={{ occlusionExempt: true }}
      position={[lx, 0, lz]}
      rotation={[0, SPORT_GYM_BENCH_STATION.rotY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        if (useGameStore.getState().activeSportGymActivity === 'none') {
          enterSportGymBench('bench_sit');
        }
      }}
    >
      {/* Heavy-duty black rubber gym mat (rounded corners) */}
      <mesh position={[0, 0.015, 0.12]} geometry={getSharedRoundedBoxGeo(2.15, 0.03, 2.15, 0.05, 0.008)} receiveShadow>
        <meshStandardMaterial color="#1f2937" roughness={0.9} />
      </mesh>

      {/* Dual heavy graphite-steel Smith / Power Rack uprights + base feet (rounded tubing edges) */}
      {([-0.68, 0.68] as const).map((ux, i) => (
        <group key={i}>
          {/* Floor steel rail */}
          <mesh position={[ux, 0.06, -0.05]} geometry={getSharedRoundedBoxGeo(0.09, 0.08, 1.36, 0.016, 0.008)} castShadow>
            <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.3} />
          </mesh>
          {/* Front vertical column */}
          <mesh position={[ux, 1.14, 0.02]} geometry={getSharedRoundedBoxGeo(0.075, 2.2, 0.075, 0.016, 0.008)} castShadow>
            <meshStandardMaterial color="#475569" metalness={0.76} roughness={0.28} />
          </mesh>
          {/* Chrome guide rail beside column */}
          <mesh position={[ux * 0.88, 1.14, 0.02]}>
            <cylinderGeometry args={[0.014, 0.014, 2.14, 10]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.14} />
          </mesh>
          {/* Rear vertical frame post */}
          <mesh position={[ux * 0.72, 1.14, -0.62]} geometry={getSharedRoundedBoxGeo(0.065, 2.2, 0.065, 0.014, 0.007)} castShadow>
            <meshStandardMaterial color="#334155" metalness={0.74} roughness={0.3} />
          </mesh>
          {/* Side top tie beam */}
          <mesh position={[ux * 0.84, 2.2, -0.30]} geometry={getSharedRoundedBoxGeo(0.07, 0.07, 0.74, 0.014, 0.007)} castShadow>
            <meshStandardMaterial color="#475569" metalness={0.74} roughness={0.28} />
          </mesh>
        </group>
      ))}
      {/* Overhead Crossbar + Extended Lat-Pulldown Boom */}
      <mesh position={[0, 2.22, 0.02]} geometry={getSharedRoundedBoxGeo(1.46, 0.08, 0.09, 0.018, 0.008)} castShadow>
        <meshStandardMaterial color="#dc2626" metalness={0.55} roughness={0.32} />
      </mesh>
      <mesh position={[0, 2.22, -0.20]} geometry={getSharedRoundedBoxGeo(0.10, 0.08, 0.94, 0.018, 0.008)} castShadow>
        <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.28} />
      </mesh>
      {/* Front & Rear cable pulley wheels */}
      {([0.20, -0.58] as const).map((pz, idx) => (
        <mesh key={idx} position={[0, 2.18, pz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.028, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.45} />
        </mesh>
      ))}
      {/* Dynamic vertical cable wire from top pulley to Lat Bar */}
      <mesh ref={cableWireRef} position={[0, 2.06, 0.20]}>
        <cylinderGeometry args={[0.005, 0.005, 1.0, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
      </mesh>
      {/* Animated Wide-Grip Lat Pulldown Bar ("Thanh kéo tạ cáp") */}
      <group ref={cableBarRef} position={[0, 1.94, 0.20]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 0.88, 12]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.16} />
        </mesh>
        {([-0.34, 0.34] as const).map((gx, gi) => (
          <mesh key={gi} position={[gx, -0.012, 0]} rotation={[0, 0, Math.PI / 2 + (gi === 0 ? 0.16 : -0.16)]}>
            <cylinderGeometry args={[0.021, 0.021, 0.18, 10]} />
            <meshStandardMaterial color="#18181b" roughness={0.85} />
          </mesh>
        ))}
      </group>

      {/* Rear Cable Weight Stack Tower (moves up/down during cable pull!) */}
      <group position={[0, 0, 0]}>
        {([-0.14, 0.14] as const).map((rx, ri) => (
          <mesh key={ri} position={[rx, 1.1, -0.58]}>
            <cylinderGeometry args={[0.01, 0.01, 2.08, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
          </mesh>
        ))}
        {/* Base static weight blocks (beveled edges) */}
        {[0, 1, 2].map((b) => (
          <mesh key={b} position={[0, 0.10 + b * 0.075, -0.58]} geometry={getSharedRoundedBoxGeo(0.38, 0.062, 0.14, 0.014, 0.007)} castShadow>
            <meshStandardMaterial color="#18181b" roughness={0.62} />
          </mesh>
        ))}
        {/* Moving lifted weight stack */}
        <group ref={weightStackMovRef} position={[0, 0.38, -0.58]}>
          {[0, 1, 2, 3, 4].map((b) => (
            <mesh key={b} position={[0, b * 0.075, 0]} geometry={getSharedRoundedBoxGeo(0.38, 0.062, 0.14, 0.014, 0.007)} castShadow>
              <meshStandardMaterial color={b === 4 ? '#dc2626' : '#27272a'} roughness={0.55} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Animated Olympic Barbell with Bright Orange Bumper Plates */}
      <group ref={barbellGroupRef} position={[0, 1.18, -0.02]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.018, 0.018, 1.88, 16]} />
          <meshStandardMaterial color="#f1f5f9" metalness={0.92} roughness={0.14} />
        </mesh>
        {/* Knurled dark grip markings aligned with lifter's hands (±0.33m) */}
        {([-0.33, 0.33] as const).map((kx, ki) => (
          <mesh key={ki} position={[kx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.02, 0.02, 0.22, 12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.85} />
          </mesh>
        ))}
        {/* Stacked Orange Olympic Bumper Plates on both sides */}
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * 0.78, 0, 0]}>
            {([0, 0.055, 0.105] as const).map((offset, pi) => (
              <mesh
                key={pi}
                position={[side * offset, 0, 0]}
                rotation={[0, 0, Math.PI / 2]}
                castShadow
              >
                <cylinderGeometry
                  args={[0.21 - pi * 0.022, 0.21 - pi * 0.022, 0.042, 22]}
                />
                <meshStandardMaterial
                  color={pi === 1 ? '#ea580c' : '#f97316'}
                  roughness={0.42}
                  metalness={0.12}
                />
              </mesh>
            ))}
            {/* Chrome spin-lock collar */}
            <mesh position={[side * 0.15, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.036, 0.036, 0.035, 12]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Padded Weight Bench ("Ghế băng tập tạ") — rounded tubing + matte cushion-grain leatherette pads */}
      <group ref={benchGroupRef} position={[0, 0, 0.28]} name="sport-gym-bench">
        {/* Heavy steel bench spine, floor stabilizer T-feet & vertical riser posts */}
        <mesh position={[0, 0.24, 0.14]} geometry={getSharedRoundedBoxGeo(0.10, 0.08, 1.38, 0.016, 0.008)} castShadow>
          <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.32} />
        </mesh>
        {([-0.46, 0.70] as const).map((fz, fi) => (
          <group key={`bench-foot-${fi}`} position={[0, 0, fz]}>
            <mesh position={[0, 0.04, 0]} geometry={getSharedRoundedBoxGeo(0.46, 0.06, 0.10, 0.014, 0.007)} castShadow>
              <meshStandardMaterial color="#1e293b" metalness={0.68} roughness={0.34} />
            </mesh>
            <mesh position={[0, 0.23, 0]} geometry={getSharedRoundedBoxGeo(0.08, 0.36, 0.08, 0.014, 0.007)} castShadow>
              <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.32} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.33, 0.08]} geometry={getSharedRoundedBoxGeo(0.08, 0.18, 0.08, 0.014, 0.007)} castShadow>
          <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.32} />
        </mesh>
        {/* Main rounded cushioned matte-grain leatherette backrest pad */}
        <mesh
          geometry={getSharedRoundedBoxGeo(0.38, 0.085, 0.84, 0.034, 0.015)}
          position={[0, 0.44, -0.14]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color="#1c1c21"
            roughness={0.72}
            metalness={0.04}
            bumpMap={getSharedMatteCushionGrainMap()}
            bumpScale={0.008}
            roughnessMap={getSharedMatteCushionGrainMap()}
          />
        </mesh>
        <mesh
          geometry={getSharedRoundedBoxGeo(0.394, 0.026, 0.852, 0.012, 0.006)}
          position={[0, 0.40, -0.14]}
        >
          <meshStandardMaterial color="#dc2626" roughness={0.48} />
        </mesh>
        {/* Elongated front rounded matte-grain leatherette seat cushion pad */}
        <mesh
          geometry={getSharedRoundedBoxGeo(0.38, 0.085, 0.56, 0.034, 0.015)}
          position={[0, 0.44, 0.56]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color="#1c1c21"
            roughness={0.72}
            metalness={0.04}
            bumpMap={getSharedMatteCushionGrainMap()}
            bumpScale={0.008}
            roughnessMap={getSharedMatteCushionGrainMap()}
          />
        </mesh>
        <mesh
          geometry={getSharedRoundedBoxGeo(0.394, 0.026, 0.572, 0.012, 0.006)}
          position={[0, 0.40, 0.56]}
        >
          <meshStandardMaterial color="#dc2626" roughness={0.42} />
        </mesh>
        {/* Foam ankle roller tucked safely low & forward so seated calves clear cleanly with zero clipping */}
        <mesh position={[0, 0.21, 0.86]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.040, 0.040, 0.36, 14]} />
          <meshStandardMaterial color="#f97316" roughness={0.78} />
        </mesh>
      </group>

      {/* Sleek Side Phone & Bottle Stand right beside the multi-gym — holds player's orange iPhone 17 during lifting! */}
      <group position={[0.92, 0, 0.36]} name="gym-side-phone-shelf">
        <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.17, 0.19, 0.05, 18]} />
          <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.42, 0]} castShadow>
          <cylinderGeometry args={[0.024, 0.028, 0.78, 12]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.20} />
        </mesh>
        {/* Rounded matte-slate top shelf tray */}
        <mesh
          geometry={getSharedRoundedBoxGeo(0.30, 0.026, 0.24, 0.016, 0.008)}
          position={[0, 0.81, 0]}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color="#0f172a" roughness={0.35} clearcoat={0.35} />
        </mesh>
        {/* Soft rubber anti-slip pad on top */}
        <mesh position={[0, 0.825, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.25, 0.19]} />
          <meshStandardMaterial color="#334155" roughness={0.9} />
        </mesh>
        {/* Glossy Cosmic Orange iPhone 17 placed cleanly on the side shelf during bench press / cable pull / squat! */}
        {showPhoneOnSideShelf && (
          <ParkedOrangeIphone17 position={[0.0, 0.832, 0.0]} rotation={[0, 0.24, 0]} />
        )}
      </group>

      {/* Floor prompt cue */}
      <Text
        position={[0, 0.036, 1.44]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.105}
        color="#dc2626"
        anchorX="center"
        anchorY="middle"
      >
        GHẾ BĂNG &amp; MÁY ĐẨY TẠ · PLAY
      </Text>
    </group>
  );
}

/**
 * Full-Length Freestanding Sport Dressing Mirror ("Gương thay đồ thể thao")
 * Blush-white back, sparkling gold border trim, default silver-grey glass that turns into live reflection
 * within ~1.2m or during Sport Mirror Try-On Mode!
 */
function SportDressingMirror() {
  const { scene } = useThree();
  const env = scene.environment ?? undefined;
  const enterSportMirrorMode = useGameStore((s) => s.enterSportMirrorMode);
  const isSportMirrorMode = useGameStore((s) => s.isSportMirrorMode);

  const [isNearMirror, setIsNearMirror] = useState(false);
  const isNearRef = useRef(false);
  const lastCheckRef = useRef(0);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (t - lastCheckRef.current < 0.14) return;
    lastCheckRef.current = t;
    const dx = livePlayerTransform.x - SPORT_MIRROR_STATION.x;
    const dz = livePlayerTransform.z - SPORT_MIRROR_STATION.z;
    const distSq = dx * dx + dz * dz;
    const nextNear = isNearRef.current ? distSq <= 2.85 : distSq <= 1.85;
    if (nextNear !== isNearRef.current) {
      isNearRef.current = nextNear;
      setIsNearMirror(nextNear);
    }
  });

  const showLiveReflection = isSportMirrorMode || isNearMirror;
  const lx = SPORT_MIRROR_STATION.x - SPORT_PAVILION_CENTER.x;
  const lz = SPORT_MIRROR_STATION.z - SPORT_PAVILION_CENTER.z;

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        enterSportMirrorMode();
      }}
    >
      <KnockableShopFixture
        id="shop-mirror-sport-pavilion"
        kind="mirror"
        localPos={[lx, 0, lz]}
        rotationY={SPORT_MIRROR_STATION.rotY}
        worldOffsetX={SPORT_PAVILION_CENTER.x}
        worldOffsetZ={SPORT_PAVILION_CENTER.z}
        radius={0.82}
        bumpHeight={0.18}
        fallLift={0.20}
        mirrorCrackOverlay={{ position: [0, 1.32, 0.044], width: 1.42, height: 2.24 }}
      >
        {/* Blush-white & sparkling gold freestanding pedestal */}
      <mesh position={[0, 0.05, -0.05]} castShadow receiveShadow>
        <boxGeometry args={[1.66, 0.10, 0.54]} />
        <meshPhysicalMaterial color="#faf0f2" roughness={0.26} clearcoat={0.45} />
      </mesh>
      <mesh position={[0, 0.105, -0.05]}>
        <boxGeometry args={[1.68, 0.028, 0.56]} />
        <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} envMap={env} envMapIntensity={1.6} />
      </mesh>
      {/* Rose-white back panel behind the mirror */}
      <mesh position={[0, 1.32, -0.068]} castShadow receiveShadow>
        <boxGeometry args={[1.52, 2.34, 0.078]} />
        <meshPhysicalMaterial color="#fdf0f4" roughness={0.30} clearcoat={0.35} />
      </mesh>
      {/* Sparkling 4-sided gold metallic bezel */}
      <mesh position={[0, 2.49, 0.008]} castShadow>
        <boxGeometry args={[1.58, 0.068, 0.092]} />
        <meshStandardMaterial color="#f5dc82" metalness={0.96} roughness={0.12} envMap={env} envMapIntensity={1.75} />
      </mesh>
      <mesh position={[0, 0.15, 0.008]} castShadow>
        <boxGeometry args={[1.58, 0.068, 0.092]} />
        <meshStandardMaterial color="#f5dc82" metalness={0.96} roughness={0.12} envMap={env} envMapIntensity={1.75} />
      </mesh>
      {([-0.76, 0.76] as const).map((sx, idx) => (
        <mesh key={idx} position={[sx, 1.32, 0.008]} castShadow>
          <boxGeometry args={[0.068, 2.38, 0.092]} />
          <meshStandardMaterial color="#f5dc82" metalness={0.96} roughness={0.12} envMap={env} envMapIntensity={1.75} />
        </mesh>
      ))}
      {/* Subtle warm halo LED strip inside frame */}
      <mesh position={[0, 2.44, 0.032]}>
        <boxGeometry args={[1.42, 0.018, 0.018]} />
        <meshStandardMaterial color="#fffbeb" emissive="#fef3c7" emissiveIntensity={1.5} />
      </mesh>

      {/* Reflective Glass (silver-grey metallic default; live MeshReflectorMaterial within ~1.2m or Mirror Mode) */}
      <mesh position={[0, 1.32, 0.034]}>
        <planeGeometry args={[1.42, 2.24]} />
        {showLiveReflection ? (
          <MeshReflectorMaterial
            mirror={0.92}
            blur={[0, 0]}
            resolution={isSportMirrorMode ? 512 : 384}
            mixBlur={0}
            mixStrength={1.08}
            color="#f0f4f8"
            metalness={0.86}
            roughness={0.04}
          />
        ) : (
          <meshStandardMaterial
            color="#d8dde4"
            metalness={0.94}
            roughness={0.12}
            envMap={env}
            envMapIntensity={1.35}
          />
        )}
        </mesh>
      </KnockableShopFixture>

      {/* Standing floor ring directly in front of the mirror */}
      <group position={[lx, 0, lz]} rotation={[0, SPORT_MIRROR_STATION.rotY, 0]}>
        <group position={[0, 0.025, 1.48]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.50, 0.57, 32]} />
          <meshBasicMaterial color="#0ea5e9" />
        </mesh>
        <Text
          position={[0, 0.01, 0.34]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.095}
          color="#0369a1"
          anchorX="center"
          anchorY="middle"
        >
          GƯƠNG THỬ ĐỒ THỂ THAO
        </Text>
        </group>
      </group>
    </group>
  );
}

/** Interactive 3D Red-Flywheel Spin Bike ("Xe đạp tập thể lực") with live rotating spoked flywheel, pedals & phone tray! */
function InteractiveSpinBikeStation() {
  const startSpinBike = useGameStore((s) => s.startSpinBike);
  const activeSportGymActivity = useGameStore((s) => s.activeSportGymActivity);
  const isRidingBike = activeSportGymActivity === 'spin_bike';
  const flywheelRef = useRef<THREE.Group>(null);
  const crankRef = useRef<THREE.Group>(null);
  const pedalLRef = useRef<THREE.Group>(null);
  const pedalRRef = useRef<THREE.Group>(null);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (liveSportGymState.activity === 'spin_bike' && liveSportGymState.isPlaying) {
      const speedKmh = liveSportGymState.spinBikeSpeedKmh;
      const crankOmega = (speedKmh / 22) * 7.8; // rad/s (~75 RPM at 22 km/h)
      liveSportGymState.spinBikeCrankAngle += crankOmega * dt;
      liveSportGymState.spinBikeWheelAngle += crankOmega * 3.1 * dt;
      liveSportGymState.spinBikeDistanceM += (speedKmh / 3.6) * dt;
    } else {
      // Gentle residual flywheel coasting when idle
      liveSportGymState.spinBikeWheelAngle += 0;
    }
    if (flywheelRef.current) {
      flywheelRef.current.rotation.x = liveSportGymState.spinBikeWheelAngle;
    }
    if (crankRef.current) {
      crankRef.current.rotation.x = liveSportGymState.spinBikeCrankAngle;
    }
    // Keep both pedals horizontal in world space while orbiting the bottom bracket!
    if (pedalLRef.current) {
      pedalLRef.current.rotation.x = -liveSportGymState.spinBikeCrankAngle;
    }
    if (pedalRRef.current) {
      pedalRRef.current.rotation.x = -liveSportGymState.spinBikeCrankAngle;
    }
  });

  const lx = SPORT_SPIN_BIKE_STATION.x - SPORT_PAVILION_CENTER.x;
  const lz = SPORT_SPIN_BIKE_STATION.z - SPORT_PAVILION_CENTER.z;

  return (
    <group
      name="sport-spin-bike-station"
      userData={{ occlusionExempt: true }}
      position={[lx, 0, lz]}
      rotation={[0, SPORT_SPIN_BIKE_STATION.rotY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        if (useGameStore.getState().activeSportGymActivity === 'none') {
          startSpinBike();
        }
      }}
    >
      {/* Anti-slip rubber cardio mat (rounded corners) */}
      <mesh position={[0, 0.018, 0]} geometry={getSharedRoundedBoxGeo(0.92, 0.022, 1.42, 0.04, 0.006)} receiveShadow>
        <meshStandardMaterial color="#18181b" roughness={0.92} />
      </mesh>
      {/* White-silver H-base stabilizer bars + red front transport wheels */}
      <mesh position={[0, 0.048, -0.44]} geometry={getSharedRoundedBoxGeo(0.50, 0.055, 0.06, 0.014, 0.007)} castShadow>
        <meshStandardMaterial color="#f1f5f9" metalness={0.62} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.048, 0.44]} geometry={getSharedRoundedBoxGeo(0.50, 0.055, 0.06, 0.014, 0.007)} castShadow>
        <meshStandardMaterial color="#f1f5f9" metalness={0.62} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.062, 0]} geometry={getSharedRoundedBoxGeo(0.075, 0.06, 0.92, 0.014, 0.007)} castShadow>
        <meshStandardMaterial color="#e2e8f0" metalness={0.68} roughness={0.26} />
      </mesh>
      {([-0.19, 0.19] as const).map((wx, i) => (
        <mesh key={i} position={[wx, 0.048, 0.48]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.042, 0.042, 0.026, 14]} />
          <meshStandardMaterial color="#dc2626" roughness={0.45} />
        </mesh>
      ))}

      {/* Live Spinning Heavy Crimson-Red Flywheel + Visible Metallic Spokes & Studs */}
      <group ref={flywheelRef} position={[0, 0.39, 0.34]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.255, 0.255, 0.068, 28]} />
          <meshStandardMaterial color="#dc2626" metalness={0.62} roughness={0.22} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.205, 0.205, 0.073, 20]} />
          <meshStandardMaterial color="#18181b" roughness={0.45} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.085, 0.085, 0.078, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
        </mesh>
        {/* 6 high-contrast silver radial spokes + outer marker bolts so flywheel spin is unmistakably visible! */}
        {[0, 1, 2, 3, 4, 5].map((si) => {
          const ang = (si * Math.PI) / 3;
          return (
            <group key={`spoke-${si}`} rotation={[ang, 0, 0]}>
              <mesh position={[0, 0.135, 0]}>
                <boxGeometry args={[0.078, 0.16, 0.016]} />
                <meshStandardMaterial color="#f8fafc" metalness={0.88} roughness={0.18} />
              </mesh>
              <mesh position={[0, 0.228, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.012, 0.012, 0.076, 8]} />
                <meshStandardMaterial color={si % 2 === 0 ? '#facc15' : '#ffffff'} metalness={0.7} roughness={0.25} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Live Rotating Bottom-Bracket Crank Assembly & Counter-Rotating Level Pedals */}
      <group ref={crankRef} position={[0, 0.30, -0.02]}>
        {/* Center axle + sprocket */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.032, 0.032, 0.28, 14]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.2} />
        </mesh>
        {/* Left Crank Arm (+X, phase 0 -> +Y/+Z) & Level Pedal */}
        <mesh position={[0.145, 0.078, 0]}>
          <boxGeometry args={[0.022, 0.165, 0.032]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.22} />
        </mesh>
        <group ref={pedalLRef} position={[0.19, 0.155, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.095, 0.022, 0.115]} />
            <meshStandardMaterial color="#1e293b" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.014, 0.028]}>
            <boxGeometry args={[0.088, 0.012, 0.022]} />
            <meshStandardMaterial color="#dc2626" roughness={0.5} />
          </mesh>
        </group>
        {/* Right Crank Arm (-X, 180° opposite -> -Y) & Level Pedal */}
        <mesh position={[-0.145, -0.078, 0]}>
          <boxGeometry args={[0.022, 0.165, 0.032]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.22} />
        </mesh>
        <group ref={pedalRRef} position={[-0.19, -0.155, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.095, 0.022, 0.115]} />
            <meshStandardMaterial color="#1e293b" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.014, 0.028]}>
            <boxGeometry args={[0.088, 0.012, 0.022]} />
            <meshStandardMaterial color="#dc2626" roughness={0.5} />
          </mesh>
        </group>
      </group>

      {/* Belt guard cover (beveled aerodynamic fairing) */}
      <mesh position={[0.055, 0.34, 0.14]} rotation={[0.14, 0, 0]} geometry={getSharedRoundedBoxGeo(0.048, 0.16, 0.50, 0.024, 0.010)} castShadow>
        <meshStandardMaterial color="#18181b" roughness={0.42} />
      </mesh>
      {/* Angled white-silver A-frame tubes */}
      <mesh position={[0, 0.49, -0.15]} rotation={[-0.35, 0, 0]} geometry={getSharedRoundedBoxGeo(0.065, 0.74, 0.092, 0.016, 0.008)} castShadow>
        <meshStandardMaterial color="#f8fafc" metalness={0.58} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.56, 0.24]} rotation={[0.26, 0, 0]} geometry={getSharedRoundedBoxGeo(0.065, 0.80, 0.085, 0.016, 0.008)} castShadow>
        <meshStandardMaterial color="#f8fafc" metalness={0.58} roughness={0.28} />
      </mesh>
      {/* Contoured rounded racing saddle with matte cushion-grain texture (top Y = 0.90m) */}
      <mesh
        geometry={getSharedRoundedBoxGeo(0.18, 0.068, 0.28, 0.036, 0.016)}
        position={[0, 0.87, -0.28]}
        castShadow
      >
        <meshStandardMaterial
          color="#1e1e24"
          roughness={0.74}
          metalness={0.04}
          bumpMap={getSharedMatteCushionGrainMap()}
          bumpScale={0.009}
          roughnessMap={getSharedMatteCushionGrainMap()}
        />
      </mesh>
      {/* Bullhorn racing handlebars + live IK grip anchors + slim center console & phone tray */}
      <mesh position={[0, 0.98, 0.32]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.018, 0.018, 0.46, 12]} />
        <meshStandardMaterial color="#18181b" roughness={0.78} />
      </mesh>
      {([-0.21, 0.21] as const).map((hx, i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (i === 0) liveSportGymState.spinBikeRightGripObj = el;
            else liveSportGymState.spinBikeLeftGripObj = el;
          }}
          position={[hx, 1.03, 0.42]}
          rotation={[-0.65, 0, 0]}
        >
          <cylinderGeometry args={[0.019, 0.019, 0.22, 10]} />
          <meshStandardMaterial color="#111827" roughness={0.82} />
        </mesh>
      ))}
      {/* Slim front phone tray & cycling cadence console */}
      <group position={[0, 1.02, 0.36]} rotation={[-0.35, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.16, 0.016, 0.14]} />
          <meshStandardMaterial color="#0f172a" roughness={0.38} metalness={0.3} />
        </mesh>
        {isRidingBike && (
          <ParkedOrangeIphone17 position={[0, 0.014, 0]} rotation={[0, 0, 0]} />
        )}
      </group>
      {/* Subtle floor cue label */}
      <Text
        position={[0, 0.036, 0.92]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.10}
        color="#dc2626"
        anchorX="center"
        anchorY="middle"
      >
        XE ĐẠP TẬP · PLAY
      </Text>
    </group>
  );
}

/** Detailed 3D Multi-Roller Orange Ab-Crunch Bench with Front Pedals (inspired by Image 1!) */
function DetailedOrangeAbBench({
  position,
  rotY = 0
}: {
  position: [number, number, number];
  rotY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Silver-grey rounded tubular frame */}
      <mesh position={[0, 0.26, 0]} rotation={[0.08, 0, 0]} geometry={getSharedRoundedBoxGeo(0.08, 0.06, 1.05, 0.014, 0.007)} castShadow>
        <meshStandardMaterial color="#94a3b8" metalness={0.74} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.14, -0.44]} geometry={getSharedRoundedBoxGeo(0.42, 0.04, 0.04, 0.010, 0.005)}>
        <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.14, 0.44]} geometry={getSharedRoundedBoxGeo(0.42, 0.04, 0.04, 0.010, 0.005)}>
        <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.32} />
      </mesh>
      {/* Rounded matte cushion-grain orange seat pad */}
      <mesh position={[0, 0.34, 0.08]} geometry={getSharedRoundedBoxGeo(0.32, 0.065, 0.30, 0.032, 0.014)} castShadow>
        <meshStandardMaterial
          color="#f97316"
          roughness={0.72}
          metalness={0.03}
          bumpMap={getSharedMatteCushionGrainMap()}
          bumpScale={0.008}
          roughnessMap={getSharedMatteCushionGrainMap()}
        />
      </mesh>
      {/* Angled backrest spine with 3 pairs of bright orange foam massage rollers + black headrest rollers */}
      <group position={[0, 0.34, -0.10]} rotation={[-0.48, 0, 0]}>
        <mesh position={[0, 0.38, 0]} geometry={getSharedRoundedBoxGeo(0.055, 0.78, 0.045, 0.012, 0.006)} castShadow>
          <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.24} />
        </mesh>
        {([0.16, 0.34, 0.52] as const).map((ry, ri) => (
          <group key={ri} position={[0, ry, 0.03]}>
            <mesh position={[-0.10, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.046, 0.046, 0.14, 14]} />
              <meshStandardMaterial color="#f97316" roughness={0.72} />
            </mesh>
            <mesh position={[0.10, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.046, 0.046, 0.14, 14]} />
              <meshStandardMaterial color="#f97316" roughness={0.72} />
            </mesh>
          </group>
        ))}
        {/* Black headrest rollers */}
        <mesh position={[0, 0.72, 0.03]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.28, 14]} />
          <meshStandardMaterial color="#18181b" roughness={0.8} />
        </mesh>
      </group>
      {/* Front mini-cycle crank & pedals */}
      <mesh position={[0, 0.44, 0.52]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.075, 0.075, 0.08, 16]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.25} />
      </mesh>
    </group>
  );
}

/** Hanging Boxing Punching Bag Gantry + Red/White Boxing Gloves (Images 1 & 4) */
function BoxingBagStation({
  position,
  rotY = 0
}: {
  position: [number, number, number];
  rotY?: number;
}) {
  const bagRef = useRef<THREE.Group>(null);
  const impactRingRef = useRef<THREE.Mesh>(null);
  const impactFlashRef = useRef<THREE.Mesh>(null);
  const physRef = useRef({
    swingX: 0,
    swingZ: 0,
    velX: 0,
    velZ: 0,
    lastAppliedSeq: 0,
    impactT: 0,
    impactSide: 1
  });
  const metalWear = useMemo(() => getSharedBrushedMetalWearMap(), []);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const p = physRef.current;

    // Trigger physical recoil & impact shockwave right when Kjjm's fist contacts the bag (~0.11s after punch start)
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const punchAge = (nowMs - liveSportGymState.boxingPunchAtMs) * 0.001;
    if (
      liveSportGymState.boxingPunchSeq !== p.lastAppliedSeq &&
      punchAge >= 0.10
    ) {
      p.lastAppliedSeq = liveSportGymState.boxingPunchSeq;
      p.impactSide = liveSportGymState.boxingPunchHand === 'right' ? 1 : -1;
      // Strong backward (-Z -> negative rotX) + slight lateral whip from left/right hook
      p.velX -= 3.8 + Math.random() * 0.9;
      p.velZ += p.impactSide * (1.35 + Math.random() * 0.55);
      p.impactT = 1.0;
    }

    // Damped spring-pendulum heavy leather bag physics
    const k = 19.5;
    const damp = 3.2;
    p.velX += (-k * p.swingX - damp * p.velX) * dt;
    p.velZ += (-k * p.swingZ - damp * p.velZ) * dt;
    p.swingX += p.velX * dt;
    p.swingZ += p.velZ * dt;

    if (bagRef.current) {
      bagRef.current.rotation.x = p.swingX;
      bagRef.current.rotation.z = p.swingZ + Math.sin(clock.elapsedTime * 1.35) * 0.018;
      // Subtle leather compression squash on impact
      const sq = 1 + p.impactT * 0.06;
      bagRef.current.scale.set(sq, 1 - p.impactT * 0.03, 1 / sq);
    }

    if (p.impactT > 0) {
      p.impactT = Math.max(0, p.impactT - dt * 4.2);
    }
    if (impactRingRef.current) {
      impactRingRef.current.visible = p.impactT > 0.02;
      const sc = 0.65 + (1 - p.impactT) * 1.65;
      impactRingRef.current.scale.set(sc, sc, 1);
      (impactRingRef.current.material as THREE.MeshBasicMaterial).opacity = p.impactT * 0.92;
    }
    if (impactFlashRef.current) {
      impactFlashRef.current.visible = p.impactT > 0.05;
      const fsc = 0.5 + (1 - p.impactT) * 1.25;
      impactFlashRef.current.scale.setScalar(fsc);
      (impactFlashRef.current.material as THREE.MeshBasicMaterial).opacity = p.impactT * 0.85;
    }
  });

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Weighted base */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.46, 0.10, 24]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.5} bumpMap={metalWear} bumpScale={0.005} />
      </mesh>
      {/* Rear vertical beveled steel gantry post & overhang arm */}
      <mesh position={[0, 1.15, -0.34]} castShadow receiveShadow geometry={getSharedRoundedBoxGeo(0.075, 2.24, 0.075, 0.016, 0.008)}>
        <meshStandardMaterial color="#334155" metalness={0.76} roughness={0.28} bumpMap={metalWear} bumpScale={0.005} />
      </mesh>
      <mesh position={[0, 2.24, -0.14]} castShadow receiveShadow geometry={getSharedRoundedBoxGeo(0.075, 0.075, 0.48, 0.016, 0.008)}>
        <meshStandardMaterial color="#334155" metalness={0.76} roughness={0.28} bumpMap={metalWear} bumpScale={0.005} />
      </mesh>
      {/* Hanging heavy bag + steel chains */}
      <group ref={bagRef} position={[0, 2.20, 0.04]}>
        {([-0.10, 0.10] as const).map((cx, i) => (
          <mesh key={i} position={[cx * 0.65, -0.22, 0]} rotation={[0, 0, i === 0 ? -0.24 : 0.24]}>
            <cylinderGeometry args={[0.008, 0.008, 0.44, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
          </mesh>
        ))}
        {/* Black & Red Leather Punching Bag */}
        <mesh position={[0, -0.92, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.175, 0.175, 1.04, 24]} />
          <meshPhysicalMaterial color="#18181b" roughness={0.42} clearcoat={0.26} />
        </mesh>
        <mesh position={[0, -0.56, 0]}>
          <cylinderGeometry args={[0.179, 0.179, 0.22, 24]} />
          <meshStandardMaterial color="#dc2626" roughness={0.38} />
        </mesh>
        <mesh position={[0, -0.92, 0]}>
          <cylinderGeometry args={[0.178, 0.178, 0.12, 24]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.48} />
        </mesh>
        {/* Fist-to-Bag Impact Shockwave Ring & Spark Burst */}
        <mesh ref={impactRingRef} position={[0, -0.92, 0.195]} visible={false}>
          <ringGeometry args={[0.06, 0.13, 24]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh ref={impactFlashRef} position={[0, -0.92, 0.20]} visible={false}>
          <sphereGeometry args={[0.11, 14, 12]} />
          <meshBasicMaterial color="#ff5a1f" transparent opacity={0} toneMapped={false} />
        </mesh>
      </group>
      {/* Pair of glossy Red & White Boxing Gloves resting on base */}
      {([-0.14, 0.14] as const).map((gx, gi) => (
        <group key={gi} position={[gx, 0.16, 0.22]} rotation={[0.15, gi === 0 ? 0.3 : -0.3, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.088, 14, 12]} />
            <meshPhysicalMaterial color="#dc2626" roughness={0.28} clearcoat={0.55} />
          </mesh>
          <mesh position={[0, -0.05, -0.07]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.052, 0.056, 0.10, 12]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.48} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Detailed Yoga, Colorful Hex Dumbbells, Kettlebell, Rackets & Sports Balls Floor Display (Images 4, 5, 6, 7, 9) */
function SportsAccessoriesDisplayIsland({
  position,
  rotY = 0,
  onClick
}: {
  position: [number, number, number];
  rotY?: number;
  onClick: (e: { stopPropagation: () => void }) => void;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]} onClick={onClick}>
      {/* Two-tier clean white display plinth */}
      <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.88, 0.36, 0.92]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.42, -0.22]} castShadow receiveShadow>
        <boxGeometry args={[1.76, 0.18, 0.42]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.34} />
      </mesh>

      {/* Colorful Neoprene Hex Dumbbells (1kg, 1.5kg, 2kg, 3kg, 4kg — Image 7!) */}
      {([
        [-0.72, '#3b82f6', 0.054],
        [-0.54, '#ec4899', 0.048],
        [-0.36, '#6d28d9', 0.052],
        [-0.18, '#ef4444', 0.058],
        [0.0, '#2563eb', 0.062]
      ] as const).map(([dx, col, rad], di) => (
        <group key={di} position={[dx, 0.41, 0.22]} rotation={[0, 0.18, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.016, 0.18, 10]} />
            <meshStandardMaterial color={col} roughness={0.55} />
          </mesh>
          {([-0.085, 0.085] as const).map((dz, dzi) => (
            <mesh key={dzi} position={[0, 0, dz]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[rad, rad, 0.048, 6]} />
              <meshStandardMaterial color={col} roughness={0.55} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Neon Pink Kettlebell & Green Sport Water Bottle (Image 9!) */}
      <group position={[0.26, 0.44, 0.22]}>
        <mesh castShadow>
          <sphereGeometry args={[0.085, 16, 14]} />
          <meshPhysicalMaterial color="#ec4899" roughness={0.32} clearcoat={0.5} />
        </mesh>
        <mesh position={[0, 0.095, 0]}>
          <torusGeometry args={[0.055, 0.015, 8, 18, Math.PI]} />
          <meshStandardMaterial color="#334155" roughness={0.5} />
        </mesh>
      </group>
      <mesh position={[0.46, 0.47, 0.24]} castShadow>
        <cylinderGeometry args={[0.036, 0.036, 0.22, 14]} />
        <meshPhysicalMaterial color="#a3e635" roughness={0.22} clearcoat={0.6} />
      </mesh>

      {/* Rolled Blue Yoga Mat & Glossy Pink/Purple Yoga Balls (Images 1, 4, 9!) */}
      <mesh position={[-0.58, 0.57, -0.22]} rotation={[0, 0.12, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.068, 0.068, 0.56, 16]} />
        <meshStandardMaterial color="#0ea5e9" roughness={0.72} />
      </mesh>
      <mesh position={[0.02, 0.69, -0.22]} castShadow>
        <sphereGeometry args={[0.19, 20, 16]} />
        <meshPhysicalMaterial color="#ec4899" roughness={0.28} clearcoat={0.65} />
      </mesh>
      <mesh position={[0.42, 0.67, -0.24]} castShadow>
        <sphereGeometry args={[0.17, 20, 16]} />
        <meshPhysicalMaterial color="#7c3aed" roughness={0.28} clearcoat={0.65} />
      </mesh>

      {/* Basketball, Soccer Ball & Volleyball (Images 5 & 6!) */}
      <mesh position={[0.72, 0.48, 0.20]} castShadow>
        <sphereGeometry args={[0.115, 18, 14]} />
        <meshStandardMaterial color="#f97316" roughness={0.65} />
      </mesh>
      <mesh position={[0.74, 0.62, -0.22]} castShadow>
        <sphereGeometry args={[0.105, 18, 14]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.48} />
      </mesh>

      {/* Pickleball Paddles & Tennis Rackets Display Bracket */}
      {([
        [-0.22, '#06b6d4'],
        [0.0, '#f43f5e'],
        [0.22, '#84cc16']
      ] as const).map(([px, col], pi) => (
        <group key={pi} position={[px - 0.15, 0.88, -0.38]} rotation={[0.14, 0, (pi - 1) * 0.12]}>
          <mesh castShadow>
            <boxGeometry args={[0.16, 0.22, 0.018]} />
            <meshPhysicalMaterial color={col} roughness={0.34} clearcoat={0.45} />
          </mesh>
          <mesh position={[0, -0.17, 0]}>
            <cylinderGeometry args={[0.016, 0.018, 0.13, 10]} />
            <meshStandardMaterial color="#18181b" roughness={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const PATIN_PRO_GLB_URL = '/models/shops/sport/patin_skate_pro.glb?v=2';
const SCOOTER_PRO_GLB_URL = '/models/shops/sport/kick_scooter_pro.glb';

/** Detailed Blender-modeled & beveled 3D Kick Scooter with carbon-wear grip & shadows */
function DisplayKickScooter({
  colorId,
  position,
  rotY = 0
}: {
  colorId: KickScooterColorId;
  position: [number, number, number];
  rotY?: number;
}) {
  const pal = KICK_SCOOTER_PALETTES[colorId];
  const [model, setModel] = useState<THREE.Object3D | null>(null);
  const metalWear = useMemo(() => getSharedBrushedMetalWearMap(), []);
  const carbonWear = useMemo(() => getSharedCarbonWearMap(), []);

  useEffect(() => {
    let cancelled = false;
    getSharedCompressedGLTFLoader().load(
      SCOOTER_PRO_GLB_URL,
      (gltf) => {
        if (cancelled) return;
        const cloned = gltf.scene.clone(true);
        cloned.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const orig = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          if (!orig) return;
          const mat = orig.clone() as THREE.MeshStandardMaterial;
          const n = mat.name || '';
          if (n === 'Mat_ScooterDeck') {
            mat.color.set(pal.deckHex);
            mat.bumpMap = carbonWear;
            mat.bumpScale = 0.005;
          } else if (n === 'Mat_ScooterStem') {
            mat.color.set(pal.stemHex);
            mat.bumpMap = metalWear;
            mat.bumpScale = 0.004;
          } else if (n === 'Mat_ScooterAccent') {
            mat.color.set(pal.accentHex);
          } else if (n === 'Mat_ScooterGrip') {
            mat.bumpMap = carbonWear;
            mat.bumpScale = 0.009;
          } else if (n === 'Mat_ScooterChrome') {
            mat.bumpMap = metalWear;
            mat.bumpScale = 0.003;
          }
          mat.needsUpdate = true;
          mesh.material = mat;
        });
        setModel(cloned);
      },
      undefined,
      () => {}
    );
    return () => {
      cancelled = true;
    };
  }, [pal.deckHex, pal.stemHex, pal.accentHex, metalWear, carbonWear]);

  if (model) {
    return (
      <group position={position} rotation={[0, rotY, 0]}>
        <primitive object={model} />
      </group>
    );
  }

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.085, -0.34]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.082, 0.082, 0.036, 18]} />
        <meshStandardMaterial color="#1e293b" roughness={0.68} />
      </mesh>
      <mesh position={[0, 0.085, 0.36]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.082, 0.082, 0.036, 18]} />
        <meshStandardMaterial color="#1e293b" roughness={0.68} />
      </mesh>
      <mesh position={[0, 0.11, 0.0]} castShadow receiveShadow geometry={getSharedRoundedBoxGeo(0.16, 0.034, 0.56, 0.016, 0.008)}>
        <meshStandardMaterial color={pal.deckHex} roughness={0.32} metalness={0.35} bumpMap={carbonWear} bumpScale={0.005} />
      </mesh>
      <mesh position={[0, 0.54, 0.29]} rotation={[-0.18, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.019, 0.024, 0.84, 14]} />
        <meshStandardMaterial color={pal.stemHex} metalness={0.65} roughness={0.22} bumpMap={metalWear} bumpScale={0.004} />
      </mesh>
      <mesh position={[0, 0.94, 0.22]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.016, 0.016, 0.42, 14]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
      </mesh>
    </group>
  );
}

/** Detailed Blender-modeled & beveled 3D Pair of Inline Roller Skates (Patin) with CNC wear & shadows */
function DisplayPatinPair({
  colorId,
  position,
  rotY = 0
}: {
  colorId: PatinColorId;
  position: [number, number, number];
  rotY?: number;
}) {
  const pal = PATIN_PALETTES[colorId];
  const [pairModels, setPairModels] = useState<[THREE.Object3D, THREE.Object3D] | null>(null);
  const metalWear = useMemo(() => getSharedBrushedMetalWearMap(), []);
  const carbonWear = useMemo(() => getSharedCarbonWearMap(), []);

  useEffect(() => {
    let cancelled = false;
    getSharedCompressedGLTFLoader().load(
      PATIN_PRO_GLB_URL,
      (gltf) => {
        if (cancelled) return;
        const makeBoot = () => {
          const cloned = gltf.scene.clone(true);
          cloned.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const orig = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            if (!orig) return;
            const mat = orig.clone() as THREE.MeshStandardMaterial;
            const n = mat.name || '';
            if (n === 'Mat_PatinBoot') {
              mat.color.set(pal.bootHex);
              mat.bumpMap = carbonWear;
              mat.bumpScale = 0.004;
            } else if (n === 'Mat_PatinCuff') {
              mat.color.set(pal.cuffHex);
            } else if (n === 'Mat_PatinWheel') {
              mat.color.set(pal.wheelHex);
              mat.emissive.set(pal.bootHex);
              mat.emissiveIntensity = 0.22;
            } else if (n === 'Mat_PatinAccent') {
              mat.color.set(pal.laceHex);
            } else if (n === 'Mat_PatinFrame') {
              mat.bumpMap = metalWear;
              mat.bumpScale = 0.004;
            }
            mat.needsUpdate = true;
            mesh.material = mat;
          });
          return cloned;
        };
        setPairModels([makeBoot(), makeBoot()]);
      },
      undefined,
      () => {}
    );
    return () => {
      cancelled = true;
    };
  }, [pal.bootHex, pal.cuffHex, pal.wheelHex, pal.laceHex, metalWear, carbonWear]);

  if (pairModels) {
    return (
      <group position={position} rotation={[0, rotY, 0]}>
        <group position={[-0.11, 0, 0.02]} rotation={[0, 0.12, 0]}>
          <primitive object={pairModels[0]} />
        </group>
        <group position={[0.11, 0, -0.02]} rotation={[0, -0.14, 0]}>
          <primitive object={pairModels[1]} />
        </group>
      </group>
    );
  }

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {([-0.11, 0.11] as const).map((sx, si) => (
        <group key={si} position={[sx, 0, si === 0 ? 0.02 : -0.02]} rotation={[0, si === 0 ? 0.12 : -0.14, 0]}>
          <mesh position={[0, 0.055, 0]} castShadow receiveShadow geometry={getSharedRoundedBoxGeo(0.044, 0.028, 0.25, 0.008, 0.004)}>
            <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.22} bumpMap={metalWear} bumpScale={0.004} />
          </mesh>
          <mesh position={[0, 0.115, 0.01]} castShadow receiveShadow geometry={getSharedRoundedBoxGeo(0.092, 0.095, 0.25, 0.028, 0.014)}>
            <meshStandardMaterial color={pal.bootHex} roughness={0.32} metalness={0.14} bumpMap={carbonWear} bumpScale={0.004} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Athletic Blender-Sculpted Running Sport Mannequin (Photo 2!) on low illuminated round podium */
function SportMannequin({
  position,
  rotY,
  topHex,
  shortHex,
  shoeHex,
  isFemale = false
}: {
  position: [number, number, number];
  rotY: number;
  topHex: string;
  shortHex: string;
  shoeHex: string;
  isFemale?: boolean;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.42, 0.46, 0.16, 28]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.165, 0]}>
        <torusGeometry args={[0.41, 0.015, 10, 32]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.85} />
      </mesh>
      <BlenderMannequinModel
        variant={isFemale ? 'sport_runner_female' : 'sport_runner_male'}
        position={[0, 0.16, 0]}
        topColor={topHex}
        bottomColor={shortHex}
        shoeColor={shoeHex}
        hatColor="#f8fafc"
        showHat
      />
    </group>
  );
}

/**
 * Circular 15m x 15m "Sport - Thể thao" Pavilion centered at (0, -45.5) in the North Main Entrance Hall.
 * Features:
 * - Interactive Treadmill (Start/Stop + live speed HUD + running pose)
 * - Interactive Multi-Gym Bench & Weight Press/Pull/Squat Machine (Play/Stop + exercise modes)
 * - Full-Length Sport Dressing Mirror (6-slot patterned 3D Sport Try-On: Mũ, Áo, Quần, Găng tay, Giầy, Vợt Pickle Ball)
 * - Detailed Spin Bike, Orange Ab-Crunch Bench, Boxing Bag & Gloves, Colorful Hex Dumbbells, Yoga Balls/Mats, Pickleball & Balls
 */
export function SportPavilionShop() {
  const cx = SPORT_PAVILION_CENTER.x;
  const cz = SPORT_PAVILION_CENTER.z;
  const R = SPORT_PAVILION_CENTER.radius;

  const openSportShopModal = useGameStore((s) => s.openSportShopModal);

  const floorTex = useMemo(() => createCourtFloorTexture(), []);
  const bannerTex = useMemo(() => createSportBannerTexture(), []);
  const posterHomeFitness = useMemo(
    () =>
      createSportPosterTexture(
        'DỤNG CỤ TẬP TẠI NHÀ',
        'BÓNG YOGA · BAO CÁT · TẠ TAY · DÂY NHẢY',
        '#c2410c',
        '#1e1b4b',
        '#facc15',
        'home_fitness'
      ),
    []
  );
  const posterApparelRackets = useMemo(
    () =>
      createSportPosterTexture(
        'QUẦN ÁO · PICKLEBALL',
        'ÁO ĐẤU · GIẦY AIR · VỢT & BÓNG THỂ THAO',
        '#1d4ed8',
        '#0f172a',
        '#38bdf8',
        'apparel_rackets'
      ),
    []
  );
  const posterScooterPatin = useMemo(
    () =>
      createSportPosterTexture(
        'XE SCOOTER & PATIN',
        'NHIỀU MÀU TRẺ · LƯỚT CỰC NHANH',
        '#9d174d',
        '#0f172a',
        '#f472b6',
        'scooter_patin'
      ),
    []
  );
  const posterGymStrength = useMemo(
    () =>
      createSportPosterTexture(
        'MÁY CHẠY BỘ & TẠ GYM',
        'ĐẨY TẠ · KÉO CÁP · XE ĐẠP SPIN PRO',
        '#065f46',
        '#0f172a',
        '#34d399',
        'gym_strength'
      ),
    []
  );

  // Panoramic Sport Poster Wrap texture cleanly cropped to a power-of-two CanvasTexture (100% WebGL NPOT-safe!)
  const pedestalPosterWrapTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const bgGrad = ctx.createLinearGradient(0, 0, 1024, 256);
    bgGrad.addColorStop(0, '#0f172a');
    bgGrad.addColorStop(0.5, '#0369a1');
    bgGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const sy = Math.floor(img.naturalHeight * 0.31);
      const sh = Math.max(1, Math.floor(img.naturalHeight * 0.38));
      ctx.drawImage(img, 0, sy, img.naturalWidth, sh, 0, 0, 1024, 256);
      tex.needsUpdate = true;
    };
    img.src = PHOTO_ASSETS.sportPedestalPosterWrap;
    return tex;
  }, []);

  const goldenRingSparklesRef = useRef<THREE.Group>(null);
  const goldenBeamsRef = useRef<THREE.Group>(null);

  useEffect(() => {
    return () => {
      floorTex.dispose();
      bannerTex.dispose();
      posterHomeFitness.dispose();
      posterApparelRackets.dispose();
      posterScooterPatin.dispose();
      posterGymStrength.dispose();
      pedestalPosterWrapTex.dispose();
    };
  }, [
    floorTex,
    bannerTex,
    posterHomeFitness,
    posterApparelRackets,
    posterScooterPatin,
    posterGymStrength,
    pedestalPosterWrapTex
  ]);

  const staff1Ref = useRef<THREE.Group>(null);
  const staff1WalkWeightRef = useRef(0);
  const staff1WalkPhaseRef = useRef(0);
  const staff1GreetWeightRef = useRef(0);
  const staff1PosRef = useRef({
    x: -0.34,
    z: 0.14,
    rotY: 0,
    wpIdx: 0,
    pauseUntil: 0,
    lookTargetYaw: 0,
    nextLookShiftAt: 0,
    greetUntil: 0,
    greetCooldownUntil: 0
  });
  const staff2Ref = useRef<THREE.Group>(null);
  const staff2WalkWRef = useRef(0);
  const staff2WalkPRef = useRef(0);
  const staff2LocoRef = useRef<NpcLocomotionState & { wpIdx: number; pauseUntil: number }>({
    x: cx + 0.28,
    z: cz - 0.35,
    rotY: Math.PI,
    walkWeight: 0,
    walkPhase: 0,
    wpIdx: 0,
    pauseUntil: 0
  });

  const sportBeamAlphaTex = useMemo(() => createRetailLightConeAlphaTexture(true), []);
  useEffect(() => () => sportBeamAlphaTex.dispose(), [sportBeamAlphaTex]);

  // True hollow C-shaped circular central checkout counter (inner well radius = 1.00m, North exit doorway open!)
  const hollowHubGeos = useMemo(() => {
    const gap = 0.56;
    return {
      body: createSportHollowCRing(1.02, 1.48, 0.94, gap, 44),
      topDeck: createSportHollowCRing(0.98, 1.54, 0.055, gap, 44),
      baseRing: createSportHollowCRing(1.00, 1.52, 0.07, gap, 44)
    };
  }, []);

  useEffect(() => {
    return () => {
      hollowHubGeos.body.dispose();
      hollowHubGeos.topDeck.dispose();
      hollowHubGeos.baseRing.dispose();
    };
  }, [hollowHubGeos]);

  useEffect(() => {
    const entries: Array<[string, number, number, boolean]> = [
      ['sport_staff_1', cx - 0.36, cz + 0.12, true],
      ['sport_staff_2', cx + 0.28, cz - 0.35, true]
    ];
    for (const [id, x, z, isStaff] of entries) {
      LIVE_NPC_COLLIDERS.set(id, { x, z, radius: 0.34, isStaff });
    }
    return () => {
      for (const [id] of entries) {
        LIVE_NPC_COLLIDERS.delete(id);
      }
    };
  }, [cx, cz]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    // Staff 1 (Blender NPC1.vrm -> sport_sales_npc1.glb) actively patrols & turns around the Sport work zone:
    // inside central counter -> out North passage -> inspects display racks -> turns & looks around -> returns!
    if (staff1Ref.current) {
      const st = staff1PosRef.current;
      const waypoints: ReadonlyArray<[number, number, number]> = [
        [-0.36, 0.26, 0.15],    // Counter South-West facing customers
        [0.36, 0.22, -0.25],    // Counter South-East
        [0.06, -0.45, Math.PI], // North counter exit doorway
        [0.14, -1.78, -0.85],   // North work lane checking displays
        [-1.35, -1.55, 0.72],   // West display aisle inspecting gear
        [0.08, -1.68, 0.2],     // Return toward passage
        [0.06, -0.45, 0.0]      // Step back inside counter hub
      ];
      const dxP = livePlayerTransform.x - (cx + st.x);
      const dzP = livePlayerTransform.z - (cz + st.z);
      const distSqP = dxP * dxP + dzP * dzP;

      if (distSqP < 16.0 && t >= st.greetCooldownUntil) {
        st.greetUntil = t + 2.8;
        st.greetCooldownUntil = t + 9.5;
      }
      const isGreetingShopper = distSqP < 20.25 && t < st.greetUntil;

      let moving = false;
      let targetYaw = st.rotY;

      if (isGreetingShopper) {
        targetYaw = Math.atan2(dxP, dzP);
      } else if (t >= st.pauseUntil) {
        const [tx, tz, restYaw] = waypoints[st.wpIdx % waypoints.length];
        const dxW = tx - st.x;
        const dzW = tz - st.z;
        const distW = Math.hypot(dxW, dzW);
        if (distW < 0.07) {
          st.wpIdx = (st.wpIdx + 1) % waypoints.length;
          st.pauseUntil = t + 2.6 + (st.wpIdx % 3) * 0.9;
          st.lookTargetYaw = restYaw;
          st.nextLookShiftAt = t + 1.25;
          targetYaw = restYaw;
        } else {
          moving = true;
          const speed = 0.62;
          const stepDist = Math.min(distW, speed * 0.016);
          st.x += (dxW / distW) * stepDist;
          st.z += (dzW / distW) * stepDist;
          targetYaw = Math.atan2(dxW, dzW);
        }
      } else {
        // Periodically turn torso & change facing direction while paused at work station
        if (t >= st.nextLookShiftAt) {
          st.lookTargetYaw += ((st.wpIdx % 2 === 0 ? 1 : -1) * (0.75 + (Math.floor(t) % 3) * 0.45));
          st.nextLookShiftAt = t + 1.45;
        }
        targetYaw = st.lookTargetYaw;
      }

      const targetWalkW = moving ? 1 : 0;
      staff1WalkWeightRef.current += (targetWalkW - staff1WalkWeightRef.current) * 0.12;
      if (staff1WalkWeightRef.current > 0.02) {
        staff1WalkPhaseRef.current += 0.095 * staff1WalkWeightRef.current;
      }
      const targetGreetW = isGreetingShopper ? 1 : 0;
      staff1GreetWeightRef.current += (targetGreetW - staff1GreetWeightRef.current) * 0.11;

      let diff = targetYaw - st.rotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      st.rotY += diff * 0.085;

      staff1Ref.current.position.set(st.x, 0, st.z);
      staff1Ref.current.rotation.y = st.rotY;
      LIVE_NPC_COLLIDERS.set('sport_staff_1', { x: cx + st.x, z: cz + st.z, radius: 0.34, isStaff: true });
    }

    // Staff 2 (Blender NPC2.vrm -> npc2.glb) patrols via universal anti-clipping & anti-backward-walk rules!
    if (staff2Ref.current) {
      const s2 = staff2LocoRef.current;
      const s2Waypoints: ReadonlyArray<[number, number]> = [
        [cx + 0.28, cz - 0.35],
        [cx + 0.22, cz - 1.78],
        [cx + 1.35, cz - 1.95],
        [cx + 0.18, cz - 1.72]
      ];
      if (t >= s2.pauseUntil) {
        const [tx, tz] = s2Waypoints[s2.wpIdx % s2Waypoints.length];
        const { arrived, blocked } = stepNpcSafeLocomotion(s2, tx, tz, {
          npcId: 'sport_staff_2',
          gender: 'female',
          speed: 0.56,
          radius: 0.34,
          isStaff: true
        });
        if (arrived || blocked) {
          s2.wpIdx = (s2.wpIdx + 1) % s2Waypoints.length;
          s2.pauseUntil = t + 3.2 + (s2.wpIdx % 2) * 1.4;
        }
      } else {
        s2.walkWeight += (0 - s2.walkWeight) * 0.14;
      }
      staff2WalkWRef.current = s2.walkWeight;
      staff2WalkPRef.current = s2.walkPhase;
      staff2Ref.current.position.set(s2.x - cx, 0, s2.z - cz);
      staff2Ref.current.rotation.y = s2.rotY;
    }

    // Gentle sparkling golden shimmer animation for the Sport ceiling golden ring chandelier!
    if (goldenRingSparklesRef.current) {
      const children = goldenRingSparklesRef.current.children;
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        const pulse = 0.65 + 0.55 * Math.sin(t * 3.8 + i * 0.75);
        child.scale.setScalar(pulse);
      }
    }
    if (goldenBeamsRef.current) {
      goldenBeamsRef.current.rotation.y = t * 0.08;
    }
  });

  const handleOpenSportCategory = (category: SportCatalogCategory | 'all' = 'all') => (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    openSportShopModal(category);
  };
  const handleOpenSport = handleOpenSportCategory('all');

  return (
    <LayeredZoneGroup
      name="sport-the-thao-pavilion"
      centerX={cx}
      centerZ={cz}
      nearDist={26}
      midDist={62}
      isAtriumLandmark
      shell={
        <group position={[cx, 0, cz]}>
          {/* 15m Diameter Circular Athletic Court Floor */}
          <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[R, 64]} />
            <meshStandardMaterial map={floorTex} roughness={0.34} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[R - 0.14, R + 0.04, 64]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.28} metalness={0.78} />
          </mesh>

          {/* 4 Diagonal Corner Poster Pylons (N, S, E, W remain 100% OPEN!) */}
          {([
            { ang: Math.PI * 0.25, tex: posterScooterPatin, key: 'se', cat: 'scooter' as const },
            { ang: Math.PI * 0.75, tex: posterHomeFitness, key: 'sw', cat: 'patin' as const },
            { ang: -Math.PI * 0.75, tex: posterGymStrength, key: 'nw', cat: 'machines' as const },
            { ang: -Math.PI * 0.25, tex: posterApparelRackets, key: 'ne', cat: 'apparel' as const }
          ] as const).map((p) => {
            const px = Math.cos(p.ang) * (R - 0.55);
            const pz = Math.sin(p.ang) * (R - 0.55);
            const faceOutYaw = Math.atan2(px, pz);
            return (
              <group key={p.key} position={[px, 0, pz]} rotation={[0, faceOutYaw, 0]}>
                <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.68, 3.8, 0.24]} />
                  <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.74} />
                </mesh>
                {([-0.85, 0.85] as const).map((tx, ti) => (
                  <mesh key={ti} position={[tx, 1.9, 0]}>
                    <cylinderGeometry args={[0.045, 0.045, 3.84, 12]} />
                    <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.65} roughness={0.25} />
                  </mesh>
                ))}
                <mesh position={[0, 2.05, 0.13]} onClick={handleOpenSportCategory(p.cat)}>
                  <planeGeometry args={[1.48, 2.04]} />
                  <meshStandardMaterial map={p.tex} roughness={0.34} />
                </mesh>
                <mesh position={[0, 2.05, -0.13]} rotation={[0, Math.PI, 0]} onClick={handleOpenSportCategory(p.cat)}>
                  <planeGeometry args={[1.48, 2.04]} />
                  <meshStandardMaterial map={p.tex} roughness={0.34} />
                </mesh>
              </group>
            );
          })}

          {/* 360° Suspended Circular Halo Ring Canopy */}
          <mesh position={[0, 3.84, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[R - 0.52, 0.18, 12, 64]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.24} metalness={0.82} />
          </mesh>
          <mesh position={[0, 3.66, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[R - 0.56, 0.055, 8, 64]} />
            <meshStandardMaterial color="#e0f2fe" emissive="#38bdf8" emissiveIntensity={1.35} />
          </mesh>

          {/* SPARKLING GOLDEN CIRCULAR CEILING RING LIGHT SHINING DOWN ONTO PRODUCT SHELVES */}
          <group name="sport-ceiling-golden-sparkling-ring" position={[0, 4.38, 0]}>
            {/* Consolidated warm golden point light illuminating the product shelves below */}
            <pointLight position={[0, -0.45, 0]} color="#ffd86b" intensity={4.2} distance={17} decay={2} />
            {/* Main Outer 24K Brushed-Gold Ring + Bright Golden LED Halo */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[5.15, 0.11, 14, 72]} />
              <meshStandardMaterial color="#e6b647" metalness={0.92} roughness={0.16} />
            </mesh>
            <mesh position={[0, -0.09, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[5.15, 0.068, 12, 72]} />
              <meshStandardMaterial color="#fff8cc" emissive="#fbbf24" emissiveIntensity={2.9} toneMapped={false} />
            </mesh>
            {/* Inner Concentric Golden Ring above the Central Pedestal */}
            <mesh position={[0, -0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[2.35, 0.06, 12, 48]} />
              <meshStandardMaterial color="#fff5b8" emissive="#f59e0b" emissiveIntensity={2.6} toneMapped={false} />
            </mesh>
            {/* 4 Slim Golden Suspension Spokes */}
            {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((ang, si) => (
              <mesh
                key={si}
                position={[Math.cos(ang) * 3.75, 0.04, Math.sin(ang) * 3.75]}
                rotation={[0, -ang, Math.PI / 2]}
              >
                <cylinderGeometry args={[0.025, 0.025, 2.8, 8]} />
                <meshStandardMaterial color="#d4af37" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
            {/* Twinkling Crystal-Gold Sparkle Nodes & Descending Golden Glint Motes */}
            <group ref={goldenRingSparklesRef}>
              {Array.from({ length: 32 }).map((_, idx) => {
                const a = (idx / 32) * Math.PI * 2;
                const rad = idx % 2 === 0 ? 5.15 : 4.92;
                const dropY = -0.18 - (idx % 4) * 0.16;
                return (
                  <mesh key={`gspark-${idx}`} position={[Math.cos(a) * rad, dropY, Math.sin(a) * rad]}>
                    <octahedronGeometry args={[idx % 2 === 0 ? 0.075 : 0.055, 0]} />
                    <meshStandardMaterial
                      color="#fffbeb"
                      emissive="#fcd34d"
                      emissiveIntensity={3.4}
                      toneMapped={false}
                    />
                  </mesh>
                );
              })}
              {Array.from({ length: 16 }).map((_, idx) => {
                const a = (idx / 16) * Math.PI * 2;
                const dropY = -0.55 - (idx % 3) * 0.52;
                return (
                  <mesh key={`gdrop-${idx}`} position={[Math.cos(a) * 4.4, dropY, Math.sin(a) * 4.4]}>
                    <octahedronGeometry args={[0.042, 0]} />
                    <meshStandardMaterial
                      color="#fef08a"
                      emissive="#fbbf24"
                      emissiveIntensity={3.1}
                      toneMapped={false}
                    />
                  </mesh>
                );
              })}
            </group>
            {/* Volumetric Airy Translucent Downward Light Cones (feathered alphaMap -> natural soft glow) */}
            <group ref={goldenBeamsRef}>
              {Array.from({ length: 8 }).map((_, bi) => {
                const a = (bi / 8) * Math.PI * 2;
                return (
                  <mesh
                    key={`gbeam-${bi}`}
                    position={[Math.cos(a) * 4.65, -1.75, Math.sin(a) * 4.65]}
                  >
                    <coneGeometry args={[1.38, 3.25, 18, 1, true]} />
                    <meshBasicMaterial
                      color="#fff4d6"
                      alphaMap={sportBeamAlphaTex}
                      transparent
                      opacity={0.042}
                      side={THREE.DoubleSide}
                      depthWrite={false}
                      blending={THREE.AdditiveBlending}
                    />
                  </mesh>
                );
              })}
            </group>
          </group>

          {/* 4 Illuminated "SPORT - THỂ THAO" Header Signs facing N, S, E, W — Front Banner + Blended Illustrated Back */}
          {([
            { pos: [0, 4.18, -(R - 0.45)] as [number, number, number], rotY: Math.PI },
            { pos: [0, 4.18, R - 0.45] as [number, number, number], rotY: 0 },
            { pos: [R - 0.45, 4.18, 0] as [number, number, number], rotY: Math.PI / 2 },
            { pos: [-(R - 0.45), 4.18, 0] as [number, number, number], rotY: -Math.PI / 2 }
          ]).map((s, idx) => (
            <group key={`sign-${idx}`} position={s.pos} rotation={[0, s.rotY, 0]}>
              <mesh castShadow>
                <boxGeometry args={[4.4, 0.84, 0.16]} />
                <meshStandardMaterial color="#1e293b" roughness={0.32} metalness={0.62} />
              </mesh>
              <mesh position={[0, 0, 0.088]}>
                <planeGeometry args={[4.24, 0.76]} />
                <meshStandardMaterial map={bannerTex} roughness={0.28} emissive="#ffffff" emissiveMap={bannerTex} emissiveIntensity={0.24} />
              </mesh>
              <ShopSignboardBackPanel
                photoUrl={idx % 2 === 0 ? PHOTO_ASSETS.sportProductsMobilityGym : PHOTO_ASSETS.sportProductsGearApparel}
                shopName="SPORT - THỂ THAO"
                subtitle="PATIN · SCOOTER · GYM · PICKLEBALL"
                width={4.24}
                height={0.76}
                position={[0, 0, -0.088]}
                accentColor="#fbbf24"
                tintColor="#0f172a"
                onClick={handleOpenSport}
              />
            </group>
          ))}
        </group>
      }
      midDetail={
        <group position={[cx, 0, cz]}>
          {/* CENTRAL HOLLOW C-SHAPED CIRCULAR CHECKOUT & SERVICE HUB (Beveled Edges + Matte Dark-Black Interior & Underside!) */}
          <group position={[0, 0, 0]} onClick={handleOpenSport}>
            <mesh geometry={hollowHubGeos.baseRing} position={[0, 0.01, 0]} receiveShadow>
              <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.45} roughness={0.3} />
            </mesh>
            <mesh geometry={hollowHubGeos.body} position={[0, 0.05, 0]} castShadow receiveShadow>
              <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.14} />
            </mesh>
            {/* Matte Dark-Black Interior Lining Wall inside the hollow C-counter */}
            <mesh position={[0, 0.51, 0]}>
              <cylinderGeometry args={[1.012, 1.012, 0.90, 44, 1, true, -Math.PI + 0.58, Math.PI * 2 - 1.16]} />
              <meshStandardMaterial color="#07090e" roughness={0.92} metalness={0.05} side={THREE.BackSide} />
            </mesh>
            {/* Matte Dark-Black Countertop Underside Lining beneath the top overhang */}
            <mesh position={[0, 0.956, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.985, 1.535, 44, 1, -Math.PI * 0.5 + 0.58, Math.PI * 2 - 1.16]} />
              <meshStandardMaterial color="#07090e" roughness={0.92} metalness={0.05} side={THREE.DoubleSide} />
            </mesh>
            {/* Open-arc Photographic Sport Collage Poster Wrap around outer C-ring wall (leaves North exit passage completely open!) */}
            <mesh position={[0, 0.50, 0]}>
              <cylinderGeometry args={[1.498, 1.505, 0.80, 44, 1, true, -Math.PI + 0.58, Math.PI * 2 - 1.16]} />
              <meshStandardMaterial
                map={pedestalPosterWrapTex}
                emissive="#ffffff"
                emissiveMap={pedestalPosterWrapTex}
                emissiveIntensity={0.22}
                roughness={0.3}
              />
            </mesh>
            <mesh geometry={hollowHubGeos.topDeck} position={[0, 0.96, 0]} castShadow receiveShadow>
              <meshStandardMaterial color="#0284c7" roughness={0.24} metalness={0.45} />
            </mesh>
            <mesh
              position={[0, 1.16, 1.24]}
              rotation={[-0.22, 0, 0]}
              geometry={getSharedRoundedBoxGeo(0.38, 0.28, 0.04, 0.012, 0.006)}
            >
              <meshStandardMaterial color="#0f172a" emissive="#38bdf8" emissiveIntensity={0.7} />
            </mesh>
            <ShopZoneInfoPlaque
              position={[0, 1.02, 1.32]}
              title="SPORT - TẤT CẢ"
              subtitle="Bấm mở Menu Thể Thao"
              accentColor="#0284c7"
              onClick={() => openSportShopModal('all')}
            />
          </group>

          {/* ── NW ZONE: INTERACTIVE TREADMILL + INTERACTIVE MULTI-GYM BENCH/PRESS/PULL/SQUAT + INTERACTIVE SPIN BIKE + BOXING BAG ── */}
          <InteractiveTreadmillStation />
          <InteractiveMultiGymStation />
          <InteractiveSpinBikeStation />
          <DetailedOrangeAbBench position={[-4.95, 0, -4.55]} rotY={0.78} />
          <BoxingBagStation position={[-0.25, 0, -5.65]} rotY={0.0} />

          {/* Clickable Info Plaque for NW Gym Machines Zone */}
          <ShopZoneInfoPlaque
            position={[-3.35, 0.0, -3.55]}
            rotation={[0, 0.65, 0]}
            title="MÁY TẬP GYM"
            subtitle="Chạy bộ · Đẩy tạ · Spin"
            accentColor="#dc2626"
            onClick={() => openSportShopModal('machines')}
          />

          {/* ── NE ZONE: SPORTSWEAR RACK, SNEAKER BENCH, SPORTS ACCESSORIES & FULL-LENGTH DRESSING MIRROR ── */}
          <SportDressingMirror />

          <group position={[2.85, 0, -3.75]}>
            {/* Low Floor Garment Rack (Blue/Red patterned jerseys & shorts) */}
            <group position={[-0.15, 0, -0.55]} rotation={[0, -0.38, 0]} onClick={handleOpenSportCategory('apparel')}>
              <mesh position={[0, 0.04, 0]} receiveShadow>
                <boxGeometry args={[1.76, 0.08, 0.56]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.36} />
              </mesh>
              {([-0.78, 0.78] as const).map((px, i) => (
                <mesh key={i} position={[px, 0.72, 0]} castShadow>
                  <cylinderGeometry args={[0.024, 0.024, 1.36, 10]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.84} roughness={0.22} />
                </mesh>
              ))}
              <mesh position={[0, 1.38, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.022, 0.022, 1.60, 10]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.2} />
              </mesh>
              {(['#1d4ed8', '#dc2626', '#0ea5e9', '#7c3aed', '#22c55e', '#f97316'] as const).map((col, ji) => (
                <mesh key={ji} position={[-0.58 + ji * 0.23, 1.02, 0]} castShadow>
                  <boxGeometry args={[0.13, 0.54, 0.32]} />
                  <meshStandardMaterial color={col} roughness={0.55} />
                </mesh>
              ))}
              <ShopZoneInfoPlaque
                position={[0, 1.40, 0.14]}
                title="QUẦN ÁO THỂ THAO"
                subtitle="Áo đấu · Quần · Mũ"
                accentColor="#1d4ed8"
                onClick={() => openSportShopModal('apparel')}
              />
            </group>

            {/* Low Stepped Floor Sneaker Display Bench (Smooth Rounded Bevel Corners) */}
            <group position={[-0.35, 0, 0.65]} rotation={[0, -0.45, 0]} onClick={handleOpenSportCategory('sneakers')}>
              <mesh position={[0, 0.16, 0]} castShadow receiveShadow geometry={getSharedRoundedBoxGeo(1.64, 0.32, 0.64, 0.024, 0.012)}>
                <meshStandardMaterial color="#f1f5f9" roughness={0.32} />
              </mesh>
              <mesh position={[0, 0.42, -0.14]} castShadow receiveShadow geometry={getSharedRoundedBoxGeo(1.52, 0.22, 0.32, 0.020, 0.010)}>
                <meshStandardMaterial color="#e2e8f0" roughness={0.32} />
              </mesh>
              {([
                [-0.52, 0.36, 0.12, '#f8fafc', '#2563eb'],
                [0.0, 0.36, 0.12, '#dc2626', '#1e3a8a'],
                [0.52, 0.36, 0.12, '#18181b', '#a3e635'],
                [-0.48, 0.56, -0.14, '#0ea5e9', '#ffffff'],
                [0.0, 0.56, -0.14, '#f97316', '#1e293b'],
                [0.48, 0.56, -0.14, '#ec4899', '#ffffff']
              ] as const).map(([sx, sy, sz, scol, trim], si) => (
                <group key={si} position={[sx, sy, sz]} rotation={[0, 0.22, 0]}>
                  <mesh position={[0, 0.04, 0]} castShadow>
                    <boxGeometry args={[0.11, 0.075, 0.24]} />
                    <meshStandardMaterial color={scol} roughness={0.44} />
                  </mesh>
                  <mesh position={[0, 0.01, 0]}>
                    <boxGeometry args={[0.12, 0.025, 0.255]} />
                    <meshStandardMaterial color={trim} roughness={0.5} />
                  </mesh>
                </group>
              ))}
              <ShopZoneInfoPlaque
                position={[0, 0.54, 0.16]}
                title="GIẦY THỂ THAO"
                subtitle="Sneaker · Chạy bộ"
                accentColor="#0ea5e9"
                onClick={() => openSportShopModal('sneakers')}
              />
            </group>

            {/* 2 Athletic Running Mannequins (Male & Female charcoal-black satin runners matching Photo 2!) */}
            <SportMannequin position={[-1.45, 0, -0.65]} rotY={-0.35} topHex="#f8fafc" shortHex="#94a3b8" shoeHex="#18181b" isFemale={false} />
            <SportMannequin position={[0.92, 0, -1.65]} rotY={-0.85} topHex="#fb3a6b" shortHex="#f8fafc" shoeHex="#ec4899" isFemale />
          </group>

          {/* ── DETAILED SPORTS EQUIPMENT & PICKLEBALL / DUMBBELLS / YOGA DISPLAY ISLAND ── */}
          <SportsAccessoriesDisplayIsland
            position={[4.65, 0, 0.42]}
            rotY={-1.42}
            onClick={handleOpenSportCategory('accessories')}
          />
          <ShopZoneInfoPlaque
            position={[3.95, 0.92, 0.42]}
            rotation={[0, -Math.PI / 2, 0]}
            title="DỤNG CỤ & PICKLEBALL"
            subtitle="Vợt · Găng · Tạ tay · Yoga"
            accentColor="#06b6d4"
            onClick={() => openSportShopModal('accessories')}
          />

          {/* ── SE QUADRANT: COLORFUL YOUTH SCOOTERS FLOOR DISPLAY (WITH POSTER SKIRT & INFO PLAQUE) ── */}
          <group position={[3.25, 0, 3.15]} onClick={handleOpenSportCategory('scooter')}>
            <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[1.55, 1.62, 0.14, 36]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.30} />
            </mesh>
            <mesh position={[0, 0.07, 0]}>
              <cylinderGeometry args={[1.565, 1.632, 0.125, 40, 1, true]} />
              <meshStandardMaterial map={pedestalPosterWrapTex} roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.145, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[1.51, 0.024, 8, 36]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.85} />
            </mesh>
            {([
              { c: 'cyan' as KickScooterColorId, x: -0.88, z: -0.30, r: 0.45 },
              { c: 'red' as KickScooterColorId, x: -0.42, z: 0.54, r: 0.25 },
              { c: 'yellow' as KickScooterColorId, x: 0.10, z: -0.62, r: -0.18 },
              { c: 'purple' as KickScooterColorId, x: 0.62, z: 0.40, r: -0.52 },
              { c: 'pink' as KickScooterColorId, x: 0.88, z: -0.32, r: -0.88 }
            ]).map((sc) => (
              <DisplayKickScooter key={sc.c} colorId={sc.c} position={[sc.x, 0.14, sc.z]} rotY={sc.r} />
            ))}
            <ShopZoneInfoPlaque
              position={[-0.95, 0.14, 0.95]}
              rotation={[0, -0.55, 0]}
              title="XE SCOOTER"
              subtitle="5 màu trẻ · Lái thử"
              accentColor="#06b6d4"
              onClick={() => openSportShopModal('scooter')}
            />
          </group>

          {/* ── SW QUADRANT: ROLLER SKATES FLOOR DISPLAY (WITH POSTER SKIRT & INFO PLAQUE) ── */}
          <group position={[-3.25, 0, 3.15]} onClick={handleOpenSportCategory('patin')}>
            <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[1.48, 1.56, 0.28, 36]} />
              <meshStandardMaterial color="#fdf2f8" roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.14, 0]}>
              <cylinderGeometry args={[1.498, 1.576, 0.24, 40, 1, true]} />
              <meshStandardMaterial map={pedestalPosterWrapTex} roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.88, 0.94, 0.22, 28]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.285, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[1.45, 0.022, 8, 36]} />
              <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={0.85} />
            </mesh>
            <DisplayPatinPair colorId="pink" position={[-0.72, 0.28, 0.62]} rotY={0.55} />
            <DisplayPatinPair colorId="blue" position={[0.72, 0.28, 0.62]} rotY={-0.55} />
            <DisplayPatinPair colorId="red" position={[0.0, 0.28, -0.96]} rotY={Math.PI} />
            <DisplayPatinPair colorId="pink" position={[-0.34, 0.49, 0.10]} rotY={0.25} />
            <DisplayPatinPair colorId="blue" position={[0.36, 0.49, 0.06]} rotY={-0.35} />
            <DisplayPatinPair colorId="red" position={[0.0, 0.49, -0.40]} rotY={Math.PI * 0.85} />
            <ShopZoneInfoPlaque
              position={[0.92, 0.28, 0.88]}
              rotation={[0, 0.55, 0]}
              title="GIẦY TRƯỢT PATIN"
              subtitle="Hồng · Xanh · Đỏ"
              accentColor="#ec4899"
              onClick={() => openSportShopModal('patin')}
            />
          </group>
        </group>
      }
      nearDetail={
        <group position={[cx, 0, cz]}>
          {/* Sport Sales Staff NPCs: Blender-converted NPC1.vrm standing/walking at the central counter + patrolling assistant */}
          <group ref={staff1Ref} position={[-0.34, 0, 0.14]} onClick={handleOpenSport}>
            <SportSalesNpc1Model
              walkWeightRef={staff1WalkWeightRef}
              walkPhaseRef={staff1WalkPhaseRef}
              greetWeightRef={staff1GreetWeightRef}
            />
          </group>
          <group ref={staff2Ref} position={[0.28, 0, -0.35]} rotation={[0, Math.PI, 0]} onClick={handleOpenSport}>
            <BlenderVrmNpcModel
              url="/models/npcs/npc2.glb"
              mode="standing"
              seed={7502}
              heldProp="box"
              walkWeightRef={staff2WalkWRef}
              walkPhaseRef={staff2WalkPRef}
            />
          </group>
        </group>
      }
    />
  );
}
