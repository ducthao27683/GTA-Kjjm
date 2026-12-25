import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { upgradeCanvasTextureFromUrl, useSafeGLTF } from './safeTextureLoader';
import {
  castHeadlightRayToWall,
  isSolidHeavyFixtureId,
  liveCarState,
  recordHardImpact,
  registerDynamicProp,
  testCarHardObstacles,
  TUCSON_DIMS,
  type WallImpactMark
} from './carState';
import { useGameStore } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import { TucsonShowroomNpcs } from './TucsonShowroomNpcs';

const HYUNDAI_LOGO_URL = '/assets/Tang1/aistudio/y-nghia-logo-hyundai_c74ba701.jpg';
const TUCSON_BADGE_URL = '/assets/Tang1/aistudio/IMG_5bc6776f-b1e9-4688-9330-cd3e93cb72aa_1cadf443.jpg';
const TUCSON_REAR_POSTER_URL = '/assets/Tang1/aistudio/hyundai_Tay_Ninh__1__24f2dad9.jpg';
const TUCSON_FRONT_POSTER_URL = '/assets/Tang1/aistudio/IMG_47f9d8ad-cc28-46e0-807f-8eaf8df81f97_24f2dad9.jpg';

const _backdropLedObj = new THREE.Object3D();
const _backdropLedCol = new THREE.Color();

/**
 * Animated Chasing & Sparkling LED Array framing all 4 sides of the front Tucson centerpiece poster.
 */
function BackdropChasingLedRing({
  width = 3.62,
  height = 2.74,
  z = 0.205
}: {
  width?: number;
  height?: number;
  z?: number;
}) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);

  const bulbs = useMemo(() => {
    const hw = width * 0.5;
    const hh = height * 0.5;
    const nx = 18;
    const ny = 13;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < nx; i++) pts.push([-hw + (i / nx) * width, hh]);
    for (let i = 0; i < ny; i++) pts.push([hw, hh - (i / ny) * height]);
    for (let i = 0; i < nx; i++) pts.push([hw - (i / nx) * width, -hh]);
    for (let i = 0; i < ny; i++) pts.push([-hw, -hh + (i / ny) * height]);
    return pts;
  }, [width, height]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = state.clock.elapsedTime;
    const n = bulbs.length;
    for (let i = 0; i < n; i++) {
      const [bx, by] = bulbs[i];
      // 3 clockwise chasing luminous waves + crisp sparkle twinkle
      const phase = ((i / n) * 3.0 - t * 1.15) % 1.0;
      const wrapped = phase < 0 ? phase + 1.0 : phase;
      const chase = Math.pow(1.0 - wrapped, 2.4);
      const twinkle = 0.5 + 0.5 * Math.sin(t * 10.5 + i * 1.9);
      const glow = Math.min(1.0, 0.20 + 0.70 * chase + 0.25 * twinkle * chase);
      const r = 0.022 + 0.015 * glow;

      _backdropLedObj.position.set(bx, by, z);
      _backdropLedObj.scale.setScalar(r);
      _backdropLedObj.updateMatrix();
      mesh.setMatrixAt(i, _backdropLedObj.matrix);

      // Alternating crisp ice-cyan, pure white, and warm champagne-gold chasing LEDs
      const mode = i % 3;
      if (mode === 0) {
        _backdropLedCol.setRGB(0.38 + 0.62 * glow, 0.78 + 0.22 * glow, 1.0);
      } else if (mode === 1) {
        _backdropLedCol.setRGB(1.0, 0.88 + 0.12 * glow, 0.58 + 0.42 * glow);
      } else {
        _backdropLedCol.setRGB(0.65 + 0.35 * glow, 0.85 + 0.15 * glow, 1.0);
      }
      mesh.setColorAt(i, _backdropLedCol);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, bulbs.length]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </instancedMesh>
  );
}

/**
 * Soft vertical-gradient alpha texture for long, airy translucent funnel headlight beams
 * (brightest right at the lens, smoothly dissolving to 0 along the funnel length).
 */
function createHeadlightFunnelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.14, 'rgba(244, 250, 255, 0.62)');
  grad.addColorStop(0.45, 'rgba(232, 245, 255, 0.26)');
  grad.addColorStop(0.78, 'rgba(220, 240, 255, 0.08)');
  grad.addColorStop(1.0, 'rgba(220, 240, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial circular headlight spotlight projection texture for walls when the car shines nearby.
 */
function createHeadlightWallSpotTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  grad.addColorStop(0.0, 'rgba(255, 254, 248, 0.92)');
  grad.addColorStop(0.32, 'rgba(242, 249, 255, 0.62)');
  grad.addColorStop(0.64, 'rgba(226, 242, 255, 0.24)');
  grad.addColorStop(1.0, 'rgba(220, 240, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp white TUCSON showroom license plate texture.
 */
function createTucsonPlateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8f9fb';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = '#1d222b';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 128);
  ctx.fillStyle = '#141923';
  ctx.font = '800 66px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TUCSON', 256, 76);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Luxury Hyundai Tucson Showroom Subtitle / Spec Banner Texture for Flagship Backdrop & Stage Apron.
 */
function createShowroomTaglineTexture(
  title: string,
  subtitle: string,
  darkBg = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  if (darkBg) {
    const grad = ctx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, '#071731');
    grad.addColorStop(0.5, '#0c2752');
    grad.addColorStop(1, '#071731');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = '#f3f7fc';
  }
  ctx.fillRect(0, 0, 1024, 192);

  ctx.strokeStyle = darkBg ? 'rgba(130, 206, 255, 0.55)' : 'rgba(12, 42, 92, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 1004, 172);

  ctx.fillStyle = darkBg ? '#f4f9ff' : '#0a224a';
  ctx.font = '800 54px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 512, 74);

  ctx.fillStyle = darkBg ? '#7ed2ff' : '#2d5b9e';
  ctx.font = '600 28px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(subtitle, 512, 136);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Luxury Vertical Auto-Show Specification Panel Texture (flanking backdrop monolith & kiosks).
 */
function createTucsonSpecCardTexture(side: 'left' | 'right'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 640);
  bg.addColorStop(0, '#081b3b');
  bg.addColorStop(0.5, '#0d2957');
  bg.addColorStop(1, '#06132b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 384, 640);

  ctx.strokeStyle = 'rgba(132, 210, 255, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 356, 612);

  ctx.fillStyle = '#7cd0ff';
  ctx.font = '700 22px "Inter", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(side === 'left' ? 'HYUNDAI MOTOR' : 'THE NEW TUCSON', 36, 66);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px "Inter", Arial, sans-serif';
  ctx.fillText(side === 'left' ? '1.6 TURBO' : 'SENSUOUS', 36, 114);
  ctx.fillText(side === 'left' ? 'HTRAC AWD' : 'SPORTINESS', 36, 154);

  ctx.fillStyle = '#56c2ff';
  ctx.fillRect(36, 178, 120, 4);

  const specs =
    side === 'left'
      ? [
          ['CÔNG SUẤT', '180 PS / 5.500 rpm'],
          ['MÔ-MEN XOẮN', '265 Nm / 1.500 rpm'],
          ['HỘP SỐ', '7 Cấp Ly Hợp Kép DCT'],
          ['DẪN ĐỘNG', 'HTRAC Toàn Thời Gian']
        ]
      : [
          ['MÀN HÌNH', 'Cong Kép 12.3" Panoramic'],
          ['ĐÈN TRƯỚC', 'Parametric Hidden LED'],
          ['AN TOÀN', 'Hyundai SmartSense'],
          ['ÂM THANH', '8 Loa BOSE Cao Cấp']
        ];

  specs.forEach(([label, value], i) => {
    const y = 232 + i * 94;
    ctx.fillStyle = '#8cc7f0';
    ctx.font = '600 18px "Inter", Arial, sans-serif';
    ctx.fillText(label, 36, y);

    ctx.fillStyle = '#f5f9ff';
    ctx.font = '700 24px "Inter", Arial, sans-serif';
    ctx.fillText(value, 36, y + 34);

    ctx.fillStyle = 'rgba(140, 199, 240, 0.22)';
    ctx.fillRect(36, y + 54, 312, 2);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural cracked plaster / fractured wall impact decal texture.
 */
function createWallCrackTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  const crater = ctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
  crater.addColorStop(0, 'rgba(18,16,16,0.92)');
  crater.addColorStop(0.45, 'rgba(42,38,36,0.72)');
  crater.addColorStop(0.75, 'rgba(72,66,60,0.28)');
  crater.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = crater;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fill();

  const rays = 11;
  for (let i = 0; i < rays; i++) {
    const baseAng = (i / rays) * Math.PI * 2 + (i % 2) * 0.22;
    const len = 58 + ((i * 29) % 58);
    ctx.strokeStyle = 'rgba(18,16,15,0.88)';
    ctx.lineWidth = 2.6 - (i % 3) * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const midX = cx + Math.cos(baseAng + 0.08) * (len * 0.52);
    const midY = cy + Math.sin(baseAng + 0.08) * (len * 0.52);
    const endX = cx + Math.cos(baseAng - 0.05) * len;
    const endY = cy + Math.sin(baseAng - 0.05) * len;
    ctx.lineTo(midX, midY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(midX + Math.cos(baseAng + 0.55) * 26, midY + Math.sin(baseAng + 0.55) * 26);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural metallic crumple & scraped-paint dent texture for car collision zones.
 */
function createCarDentTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 108);
  grad.addColorStop(0, 'rgba(26,28,34,0.92)');
  grad.addColorStop(0.52, 'rgba(56,60,68,0.68)');
  grad.addColorStop(0.82, 'rgba(105,110,120,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 16; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(14,16,20,0.85)' : 'rgba(215,222,232,0.58)';
    ctx.lineWidth = 1.8 + (i % 3);
    ctx.beginPath();
    const y = 52 + i * 9.5;
    ctx.moveTo(32 + (i % 4) * 12, y);
    ctx.quadraticCurveTo(128, y + ((i % 2) * 14 - 7), 220 - (i % 3) * 15, y + 6);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const TUCSON_GLB_URL = '/models/shops/showroom/hyundai_tucson_2025.glb';

interface BlenderTucsonRig {
  root: THREE.Group;
  chassis: THREE.Object3D | null;
  driverDoor: THREE.Object3D | null;
  steeringWheel: THREE.Object3D | null;
  gasPedal: THREE.Object3D | null;
  steerFL: THREE.Object3D | null;
  steerFR: THREE.Object3D | null;
  spinFL: THREE.Object3D | null;
  spinFR: THREE.Object3D | null;
  spinRL: THREE.Object3D | null;
  spinRR: THREE.Object3D | null;
  panoramicScreens: THREE.MeshStandardMaterial[];
  clonedMaterials: THREE.Material[];
}

function buildPavilionGeometries() {
  const canopyArchShape = new THREE.Shape();
  canopyArchShape.moveTo(-3.26, -0.22);
  canopyArchShape.bezierCurveTo(-2.50, 0.10, -1.25, 0.14, -0.34, 0.08);
  canopyArchShape.lineTo(-0.34, -0.06);
  canopyArchShape.bezierCurveTo(-1.30, -0.01, -2.42, -0.08, -3.12, -0.44);
  canopyArchShape.closePath();

  const canopyArchGeo = new THREE.ExtrudeGeometry(canopyArchShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 24
  });
  canopyArchGeo.translate(0, 0, -0.08);
  canopyArchGeo.rotateY(-Math.PI / 2);

  return { canopyArchGeo };
}

function instantiateBlenderTucsonRig(
  sourceScene: THREE.Group,
  env: THREE.Texture,
  lampMats: {
    drl: THREE.MeshStandardMaterial;
    headlight: THREE.MeshStandardMaterial;
    taillight: THREE.MeshStandardMaterial;
    reverse: THREE.MeshStandardMaterial;
  }
): BlenderTucsonRig {
  const root = sourceScene.clone(true);
  const panoramicScreens: THREE.MeshStandardMaterial[] = [];
  const clonedMaterials: THREE.Material[] = [];
  const materialCloneMap = new Map<THREE.Material, THREE.Material>();

  const GLASS_MAT_NAMES = new Set([
    'Mat_WindshieldGlass',
    'Mat_SideGlass',
    'Mat_RearGlass',
    'Mat_SunroofGlass',
    'Mat_HeadlampLens'
  ]);

  const REFLECTIVE_MAT_INTENSITY: Record<string, number> = {
    Mat_BodyPearlWhite: 1.38,
    Mat_PianoBlack: 1.28,
    Mat_DarkChrome: 1.48,
    Mat_BumperGunmetal: 1.18,
    Mat_SatinSilver: 1.32,
    Mat_WheelGunmetal: 1.26,
    Mat_BrakeSteel: 1.12,
    Mat_CabinLeather: 0.34,
    Mat_SeatPerforatedLeather: 0.34,
    Mat_DashSoftTouch: 0.32
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;

    const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const matName = origMat?.name ?? '';

    if (matName === 'Mat_DRL') {
      mesh.material = lampMats.drl;
      mesh.frustumCulled = false;
      return;
    }
    if (matName === 'Mat_Headlight') {
      mesh.material = lampMats.headlight;
      mesh.frustumCulled = false;
      return;
    }
    if (matName === 'Mat_Taillight') {
      mesh.material = lampMats.taillight;
      mesh.frustumCulled = false;
      return;
    }
    if (matName === 'Mat_ReverseLight') {
      mesh.material = lampMats.reverse;
      mesh.frustumCulled = false;
      return;
    }

    let cloned = materialCloneMap.get(origMat);
    if (!cloned) {
      cloned = origMat.clone();
      materialCloneMap.set(origMat, cloned);
      clonedMaterials.push(cloned);

      if (cloned instanceof THREE.MeshStandardMaterial) {
        if (GLASS_MAT_NAMES.has(matName)) {
          cloned.transparent = true;
          cloned.depthWrite = false;
          cloned.side = THREE.DoubleSide;
          cloned.envMap = env;
          cloned.envMapIntensity = 0.92;
        } else if (matName === 'Mat_PanoramicScreen') {
          cloned.emissive = new THREE.Color('#ffffff');
          if (cloned.map && !cloned.emissiveMap) {
            cloned.emissiveMap = cloned.map;
          }
          cloned.emissiveIntensity = 0.28;
          panoramicScreens.push(cloned);
        } else {
          cloned.envMap = env;
          cloned.envMapIntensity = REFLECTIVE_MAT_INTENSITY[matName] ?? 0.35;
        }
        cloned.needsUpdate = true;
      }
    }

    mesh.material = cloned;
    if (GLASS_MAT_NAMES.has(matName)) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.renderOrder = matName === 'Mat_SunroofGlass' ? 4 : 3;
    } else {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  return {
    root,
    chassis: root.getObjectByName('TucsonChassis') ?? null,
    driverDoor: root.getObjectByName('TucsonDriverDoor') ?? null,
    steeringWheel: root.getObjectByName('TucsonSteeringWheel') ?? null,
    gasPedal: root.getObjectByName('TucsonGasPedal') ?? null,
    steerFL: root.getObjectByName('TucsonSteerFL') ?? null,
    steerFR: root.getObjectByName('TucsonSteerFR') ?? null,
    spinFL: root.getObjectByName('TucsonSpinFL') ?? null,
    spinFR: root.getObjectByName('TucsonSpinFR') ?? null,
    spinRL: root.getObjectByName('TucsonSpinRL') ?? null,
    spinRR: root.getObjectByName('TucsonSpinRR') ?? null,
    panoramicScreens,
    clonedMaterials
  };
}

/**
 * Luxury Knockable Illuminated Hyundai Auto-Show Specification Kiosk Totem
 */
function KnockableLuxuryTotem({
  id,
  position,
  rotationY,
  specTex,
  logoTex
}: {
  id: string;
  position: [number, number, number];
  rotationY: number;
  specTex: THREE.CanvasTexture;
  logoTex: THREE.Texture | null;
}) {
  const grpRef = useRef<THREE.Group | null>(null);
  const propState = useMemo(
    () => registerDynamicProp(id, 'stand', position[0], position[2], 0.34, 0.14),
    [id, position]
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const grp = grpRef.current;
    if (!grp) return;

    if (propState.knocked) {
      propState.x += propState.vx * dt;
      propState.z += propState.vz * dt;
      const damp = Math.exp(-4.2 * dt);
      propState.vx *= damp;
      propState.vz *= damp;
      propState.tiltAngle = THREE.MathUtils.damp(propState.tiltAngle, Math.PI * 0.48, 7.5, dt);
    }

    grp.position.set(propState.x, position[1] + (propState.knocked ? 0.06 : 0), propState.z);
    if (propState.knocked) {
      grp.rotation.order = 'YXZ';
      grp.rotation.y = propState.tiltYaw;
      grp.rotation.x = propState.tiltAngle;
    } else {
      grp.rotation.set(0, rotationY, 0);
    }
  });

  return (
    <group ref={grpRef} position={position} rotation={[0, rotationY, 0]} name={`tucsonTotem_${id}`}>
      {/* Weighted obsidian-navy & brushed chrome plinth */}
      <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.28, 0.31, 0.06, 24]} />
        <meshStandardMaterial color="#0b1d3a" roughness={0.28} metalness={0.68} />
      </mesh>
      <mesh position={[0, 0.064, 0]}>
        <cylinderGeometry args={[0.24, 0.25, 0.012, 24]} />
        <meshStandardMaterial color="#67cbff" emissive="#4bbfff" emissiveIntensity={1.1} />
      </mesh>
      {/* Brushed titanium architectural upright */}
      <mesh position={[0, 0.62, 0]} castShadow>
        <boxGeometry args={[0.09, 1.12, 0.06]} />
        <meshStandardMaterial color="#d5dde8" roughness={0.20} metalness={0.88} />
      </mesh>
      {/* Angled Luxury Illuminated Spec Display Tablet */}
      <group position={[0, 1.18, 0.04]} rotation={[-0.38, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.58, 0.44, 0.032]} />
          <meshStandardMaterial color="#091b38" roughness={0.24} metalness={0.65} />
        </mesh>
        {/* Brushed chrome bezel */}
        <mesh position={[0, 0, -0.002]}>
          <boxGeometry args={[0.61, 0.47, 0.022]} />
          <meshStandardMaterial color="#d9e1ec" roughness={0.22} metalness={0.90} />
        </mesh>
        <mesh position={[0, 0.135, 0.018]}>
          <planeGeometry args={[0.48, 0.12]} />
          <meshStandardMaterial map={logoTex ?? undefined} color="#ffffff" roughness={0.26} />
        </mesh>
        <mesh position={[0, -0.065, 0.018]}>
          <planeGeometry args={[0.50, 0.24]} />
          <meshStandardMaterial
            map={specTex}
            emissiveMap={specTex}
            emissive="#ffffff"
            emissiveIntensity={0.42}
            roughness={0.18}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Knockable Brushed-Titanium Luxury Auto-Show Perimeter Stanchion Bollard (matching VF8 VIP lounge styling).
 */
function KnockableVipBollard({
  id,
  position
}: {
  id: string;
  position: [number, number, number];
}) {
  const grpRef = useRef<THREE.Group | null>(null);
  const propState = useMemo(
    () => registerDynamicProp(id, 'stand', position[0], position[2], 0.20, 0.09),
    [id, position]
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const grp = grpRef.current;
    if (!grp) return;

    if (propState.knocked) {
      propState.x += propState.vx * dt;
      propState.z += propState.vz * dt;
      const damp = Math.exp(-4.4 * dt);
      propState.vx *= damp;
      propState.vz *= damp;
      propState.tiltAngle = THREE.MathUtils.damp(propState.tiltAngle, Math.PI * 0.49, 8.2, dt);
    }

    grp.position.set(propState.x, position[1] + (propState.knocked ? 0.045 : 0), propState.z);
    if (propState.knocked) {
      grp.rotation.order = 'YXZ';
      grp.rotation.y = propState.tiltYaw;
      grp.rotation.x = propState.tiltAngle;
    } else {
      grp.rotation.set(0, 0, 0);
    }
  });

  return (
    <group ref={grpRef} position={position} name={`tucsonBollard_${id}`}>
      <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.14, 0.16, 0.044, 20]} />
        <meshStandardMaterial color="#12213b" roughness={0.28} metalness={0.78} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.028, 0.84, 16]} />
        <meshStandardMaterial color="#dce3ee" roughness={0.18} metalness={0.92} />
      </mesh>
      {/* Glowing ice-blue top luxury beacon ring */}
      <mesh position={[0, 0.86, 0]}>
        <cylinderGeometry args={[0.032, 0.032, 0.028, 16]} />
        <meshStandardMaterial color="#80d4ff" emissive="#4ebeff" emissiveIntensity={1.35} />
      </mesh>
      <mesh position={[0, 0.89, 0]}>
        <sphereGeometry args={[0.032, 16, 12]} />
        <meshStandardMaterial color="#0b2248" roughness={0.22} metalness={0.82} />
      </mesh>
    </group>
  );
}

/**
 * Physics-animated shattered rubble chunks that burst outward from a hard car impact
 * against a wall, column, or marble fountain, bounce off the mall floor, and settle.
 */
function ImpactRubbleBurst({ mark }: { mark: WallImpactMark }) {
  const s = 0.55 + mark.severity * 0.58;
  const chunkRefs = useRef<Array<THREE.Mesh | null>>([]);
  const chunks = useMemo(() => {
    const list: Array<{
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
      sz: number;
      color: string;
      settled: boolean;
    }> = [];
    const palette =
      mark.kind === 'fountain'
        ? ['#e8e3da', '#d4cdc2', '#a8b5c2', '#f2efe9']
        : ['#cfc7bc', '#66625e', '#b8afa2', '#4a4745'];
    for (let i = 0; i < 8; i++) {
      const seed = mark.id * 31 + i * 17;
      const randA = ((seed * 9301 + 49297) % 233280) / 233280;
      const randB = (((seed + 7) * 9301 + 49297) % 233280) / 233280;
      const randC = (((seed + 13) * 9301 + 49297) % 233280) / 233280;
      const spreadX = (randA - 0.5) * 3.4 * (0.7 + mark.severity * 0.6);
      const outZ = (1.4 + randB * 2.8) * (0.7 + mark.severity * 0.65);
      const upY = (1.6 + randC * 2.5) * (0.75 + mark.severity * 0.55);
      list.push({
        x: (randA - 0.5) * 0.24 * s,
        y: (randB - 0.5) * 0.24 * s,
        z: 0.06,
        vx: spreadX,
        vy: upY,
        vz: outZ,
        rx: randA * Math.PI,
        ry: randB * Math.PI,
        rz: randC * Math.PI,
        vrx: (randA - 0.5) * 14,
        vry: (randB - 0.5) * 14,
        vrz: (randC - 0.5) * 12,
        sz: (0.036 + randC * 0.042) * (0.85 + mark.severity * 0.45),
        color: palette[i % palette.length],
        settled: false
      });
    }
    return list;
  }, [mark.id, mark.kind, mark.severity, s]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.045);
    const floorLocalY = -mark.y + 0.032;
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const mesh = chunkRefs.current[i];
      if (!mesh || c.settled) continue;

      c.vy -= 14.5 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      c.rx += c.vrx * dt;
      c.ry += c.vry * dt;
      c.rz += c.vrz * dt;

      if (c.y <= floorLocalY) {
        c.y = floorLocalY;
        if (Math.abs(c.vy) > 0.75) {
          c.vy = -c.vy * 0.32;
          c.vx *= 0.58;
          c.vz *= 0.58;
          c.vrx *= 0.5;
          c.vry *= 0.5;
          c.vrz *= 0.5;
        } else {
          c.vy = 0;
          c.vx *= 0.72;
          c.vz *= 0.72;
          c.vrx *= 0.65;
          c.vry *= 0.65;
          c.vrz *= 0.65;
          if (Math.hypot(c.vx, c.vz) < 0.06) {
            c.settled = true;
          }
        }
      }

      mesh.position.set(c.x, c.y, c.z);
      mesh.rotation.set(c.rx, c.ry, c.rz);
    }
  });

  return (
    <>
      {chunks.map((c, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            chunkRefs.current[idx] = el;
          }}
          position={[c.x, c.y, c.z]}
          rotation={[c.rx, c.ry, c.rz]}
          castShadow
        >
          <dodecahedronGeometry args={[c.sz, 0]} />
          <meshStandardMaterial color={c.color} roughness={0.90} />
        </mesh>
      ))}
    </>
  );
}

/**
 * Persistent Wall / Column / Fountain / Chair Crack Decals & Flying Rubble Bursts spawned at hard crash points.
 */
function WallImpactDecals() {
  const crackTex = useMemo(createWallCrackTexture, []);
  const [marks, setMarks] = useState<WallImpactMark[]>([]);
  const lastSeqRef = useRef(0);

  useEffect(() => () => crackTex.dispose(), [crackTex]);

  useFrame(() => {
    if (liveCarState.wallImpactSeq !== lastSeqRef.current) {
      lastSeqRef.current = liveCarState.wallImpactSeq;
      setMarks([...liveCarState.wallImpacts]);
    }
  });

  if (marks.length === 0) return null;

  return (
    <group name="carWallImpactDecals">
      {marks.map((m) => {
        const yaw = Math.atan2(m.nx, m.nz);
        const s = 0.60 + m.severity * 0.64;
        return (
          <group key={m.id} position={[m.x, m.y, m.z]} rotation={[0, yaw, 0]}>
            <mesh position={[0, 0, 0.014]}>
              <planeGeometry args={[s, s]} />
              <meshStandardMaterial
                map={crackTex}
                transparent
                alphaTest={0.04}
                roughness={0.94}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-2}
              />
            </mesh>
            <mesh position={[0, 0, 0.005]} scale={[s * 0.26, s * 0.22, 0.022]}>
              <dodecahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color="#242120" roughness={0.95} />
            </mesh>
            <ImpactRubbleBurst mark={m} />
          </group>
        );
      })}
    </group>
  );
}

/**
 * Full-Scale Drivable 2024/2025 Pure Pearl-White Hyundai Tucson SUV + Luxury Flagship Exhibition Pavilion.
 */
export function HyundaiTucsonShowroomAndVehicle({
  env,
  isActiveZone = true
}: {
  env: THREE.Texture;
  isActiveZone?: boolean;
}) {
  const logoTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#6c7788';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(256, 98, 108, 52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0e2d6e';
    ctx.font = '800 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HYUNDAI', 256, 206);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const badgeTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f2f5f9';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = '#182438';
    ctx.font = 'italic 800 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TUCSON', 256, 98);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const rearPosterTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 600);
    grad.addColorStop(0, '#465260');
    grad.addColorStop(0.55, '#9d8c78');
    grad.addColorStop(1, '#7a5c3c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 800, 600);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 66px sans-serif';
    ctx.fillText('New TUCSON', 56, 118);
    ctx.font = '500 32px sans-serif';
    ctx.fillText('Khai mở giới hạn.', 60, 170);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const frontPosterTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 600);
    grad.addColorStop(0, '#3e4a58');
    grad.addColorStop(0.55, '#9d8c78');
    grad.addColorStop(1, '#7a5c3c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 800, 600);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 68px sans-serif';
    ctx.fillText('New TUCSON', 56, 118);
    ctx.font = '500 32px sans-serif';
    ctx.fillText('Khai mở giới hạn.', 60, 170);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    const cancelLogo = upgradeCanvasTextureFromUrl(logoTex, HYUNDAI_LOGO_URL);
    const cancelBadge = upgradeCanvasTextureFromUrl(badgeTex, TUCSON_BADGE_URL);
    const cancelPoster = upgradeCanvasTextureFromUrl(rearPosterTex, TUCSON_REAR_POSTER_URL);
    const cancelFrontPoster = upgradeCanvasTextureFromUrl(frontPosterTex, TUCSON_FRONT_POSTER_URL);
    return () => {
      cancelLogo();
      cancelBadge();
      cancelPoster();
      cancelFrontPoster();
    };
  }, [logoTex, badgeTex, rearPosterTex, frontPosterTex]);

  const tucsonGltf = useSafeGLTF(TUCSON_GLB_URL);
  const plateTex = useMemo(createTucsonPlateTexture, []);
  const dentTex = useMemo(createCarDentTexture, []);
  const headlightFunnelTex = useMemo(createHeadlightFunnelTexture, []);
  const headlightWallSpotTex = useMemo(createHeadlightWallSpotTexture, []);
  const apronTex = useMemo(
    () => createShowroomTaglineTexture('HYUNDAI FLAGSHIP PAVILION', 'ALL-NEW TUCSON PRESTIGE EDITION', false),
    []
  );
  const leftSpecTex = useMemo(() => createTucsonSpecCardTexture('left'), []);
  const rightSpecTex = useMemo(() => createTucsonSpecCardTexture('right'), []);
  const geos = useMemo(buildPavilionGeometries, []);

  // Shared emissive lamp materials for blazing white headlights/DRLs & vivid ruby-red fang taillights
  const lampMats = useMemo(() => {
    const drl = new THREE.MeshStandardMaterial({
      color: '#f4f9ff',
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.28,
      roughness: 0.10,
      toneMapped: false
    });
    const headlight = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: new THREE.Color('#f4faff'),
      emissiveIntensity: 0.14,
      roughness: 0.06,
      toneMapped: false
    });
    const taillight = new THREE.MeshStandardMaterial({
      color: '#e81422',
      emissive: new THREE.Color('#ff1220'),
      emissiveIntensity: 0.30,
      roughness: 0.11,
      toneMapped: false
    });
    const reverse = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: new THREE.Color('#fff6e0'),
      emissiveIntensity: 0.08,
      roughness: 0.15,
      toneMapped: false
    });
    return { drl, headlight, taillight, reverse };
  }, []);

  const tucsonRig = useMemo(() => {
    if (!tucsonGltf?.scene) return null;
    return instantiateBlenderTucsonRig(tucsonGltf.scene, env, lampMats);
  }, [tucsonGltf, env, lampMats]);

  useEffect(() => {
    return () => {
      tucsonRig?.clonedMaterials.forEach((m) => m.dispose());
    };
  }, [tucsonRig]);

  useEffect(() => {
    return () => {
      logoTex.dispose();
      badgeTex.dispose();
      rearPosterTex.dispose();
      frontPosterTex.dispose();
      plateTex.dispose();
      dentTex.dispose();
      headlightFunnelTex.dispose();
      headlightWallSpotTex.dispose();
      apronTex.dispose();
      leftSpecTex.dispose();
      rightSpecTex.dispose();
      Object.values(geos).forEach((g) => g.dispose());
      lampMats.drl.dispose();
      lampMats.headlight.dispose();
      lampMats.taillight.dispose();
      lampMats.reverse.dispose();
    };
  }, [
    logoTex,
    badgeTex,
    rearPosterTex,
    frontPosterTex,
    plateTex,
    dentTex,
    headlightFunnelTex,
    headlightWallSpotTex,
    apronTex,
    leftSpecTex,
    rightSpecTex,
    geos,
    lampMats
  ]);

  const vehicleRootRef = useRef<THREE.Group | null>(null);
  const chassisRef = useRef<THREE.Group | null>(null);
  const headBeamGroupRef = useRef<THREE.Group | null>(null);
  const leftBeamMeshRef = useRef<THREE.Mesh | null>(null);
  const rightBeamMeshRef = useRef<THREE.Mesh | null>(null);
  const wallSpotLeftRef = useRef<THREE.Mesh | null>(null);
  const wallSpotRightRef = useRef<THREE.Mesh | null>(null);
  const wallSpotLeftMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const wallSpotRightMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const frontPointLightRef = useRef<THREE.PointLight | null>(null);
  const rearPointLightRef = useRef<THREE.PointLight | null>(null);

  const dentFLRef = useRef<THREE.Mesh | null>(null);
  const dentFCRef = useRef<THREE.Mesh | null>(null);
  const dentFRRef = useRef<THREE.Mesh | null>(null);
  const dentRLRef = useRef<THREE.Mesh | null>(null);
  const dentRCRef = useRef<THREE.Mesh | null>(null);
  const dentRRRef = useRef<THREE.Mesh | null>(null);

  const prevEngineOnRef = useRef(false);
  const lastStoppedSyncRef = useRef(true);
  const lastCrashSfxAtRef = useRef(-10);

  // Keyboard driving support while seated inside the Hyundai Tucson
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (liveCarState.boardingState !== 'seated') return;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') liveCarState.throttleForward = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') liveCarState.throttleReverse = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') liveCarState.steerInput = -1;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') liveCarState.steerInput = 1;
      if (e.code === 'KeyH') {
        if (!liveCarState.hornActive) {
          liveCarState.hornActive = true;
          liveCarState.hornUntilMs = performance.now() + 450;
          soundManager.setCarHornActive(true);
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') liveCarState.throttleForward = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') liveCarState.throttleReverse = false;
      if ((e.code === 'KeyA' || e.code === 'ArrowLeft') && liveCarState.steerInput < 0) {
        liveCarState.steerInput = 0;
      }
      if ((e.code === 'KeyD' || e.code === 'ArrowRight') && liveCarState.steerInput > 0) {
        liveCarState.steerInput = 0;
      }
      if (e.code === 'KeyH') {
        liveCarState.hornActive = false;
        soundManager.setCarHornActive(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      soundManager.setCarEngineState(false, 0, false);
      soundManager.setCarHornActive(false);
    };
  }, []);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const store = useGameStore.getState();

    const engineOn = store.isCarEngineOn;
    liveCarState.engineOn = engineOn;
    if (engineOn !== prevEngineOnRef.current) {
      prevEngineOnRef.current = engineOn;
      if (engineOn) {
        soundManager.playCarEngineStart();
      } else {
        liveCarState.throttleForward = false;
        liveCarState.throttleReverse = false;
      }
    }

    // Unified walking joystick (store.moveInput) + WASD/Arrow keys:
    // Up = forward, Left/Right = steer, Down = reverse ("lùi xe", driver never turns around!)
    const joyX = engineOn && store.carBoardingState === 'seated' ? store.moveInput.x : 0;
    const joyY = engineOn && store.carBoardingState === 'seated' ? store.moveInput.y : 0;
    const combinedSteer = THREE.MathUtils.clamp(
      Math.abs(joyX) > 0.05 ? joyX : liveCarState.steerInput,
      -1,
      1
    );
    const targetSteerRad = engineOn ? -combinedSteer * TUCSON_DIMS.maxSteerRad : 0;
    liveCarState.steerAngle = THREE.MathUtils.damp(liveCarState.steerAngle, targetSteerRad, 8.5, dt);
    liveCarState.steeringWheelAngle = liveCarState.steerAngle * 8.2;

    const joyFwd = joyY > 0.10;
    const joyRev = joyY < -0.10;
    // If pushing joystick purely sideways while steering, gently creep forward so the car turns smoothly
    const joySideCreep = !joyFwd && !joyRev && Math.abs(joyX) > 0.24;

    const fwdPressed = engineOn && (liveCarState.throttleForward || joyFwd || joySideCreep);
    const revPressed = engineOn && !fwdPressed && (liveCarState.throttleReverse || joyRev);
    const fwdIntensity = liveCarState.throttleForward
      ? 1.0
      : joyFwd
        ? Math.min(1, Math.max(0.45, Math.hypot(joyX, joyY)))
        : joySideCreep
          ? 0.55
          : 0;
    const revIntensity = liveCarState.throttleReverse
      ? 1.0
      : joyRev
        ? Math.min(1, Math.max(0.45, Math.abs(joyY)))
        : 0;

    liveCarState.gasPedal = THREE.MathUtils.damp(liveCarState.gasPedal, fwdPressed ? fwdIntensity : 0, 14, dt);
    liveCarState.brakePedal = THREE.MathUtils.damp(
      liveCarState.brakePedal,
      (revPressed && liveCarState.speed > 0.15) || (!engineOn && Math.abs(liveCarState.speed) > 0.05) ? 1 : 0,
      12,
      dt
    );

    let accel = 0;
    if (fwdPressed) {
      accel = liveCarState.speed < 0 ? 7.2 : 2.35 * fwdIntensity;
    } else if (revPressed) {
      accel = liveCarState.speed > 0 ? -7.2 : -1.85 * revIntensity;
    } else {
      const drag = engineOn ? 2.6 : 4.8;
      if (Math.abs(liveCarState.speed) < 0.04) {
        liveCarState.speed = 0;
      } else {
        accel = -Math.sign(liveCarState.speed) * drag;
      }
    }

    const prevSpeed = liveCarState.speed;
    const maxFwdTarget = joySideCreep ? TUCSON_DIMS.maxForwardSpeed * 0.45 : TUCSON_DIMS.maxForwardSpeed;
    liveCarState.speed = THREE.MathUtils.clamp(
      liveCarState.speed + accel * dt,
      -TUCSON_DIMS.maxReverseSpeed,
      maxFwdTarget
    );

    soundManager.setCarEngineState(engineOn, Math.abs(liveCarState.speed), fwdPressed || revPressed);

    const isNowStopped = Math.abs(liveCarState.speed) < 0.06;
    if (isNowStopped !== lastStoppedSyncRef.current) {
      lastStoppedSyncRef.current = isNowStopped;
      store.setIsCarStopped(isNowStopped);
    }

    const speed = liveCarState.speed;
    let nextYaw = liveCarState.yaw;
    let nextX = liveCarState.x;
    let nextZ = liveCarState.z;

    if (Math.abs(speed) > 0.002) {
      const angularVel = (speed / TUCSON_DIMS.wheelbase) * Math.tan(liveCarState.steerAngle);
      nextYaw = liveCarState.yaw + angularVel * dt;
      nextX = liveCarState.x + Math.sin(nextYaw) * speed * dt;
      nextZ = liveCarState.z + Math.cos(nextYaw) * speed * dt;
      liveCarState.wheelSpin += (speed * dt) / 0.36;
    }

    // Hard Obstacle Collisions with swept substepping so the car NEVER tunnels through supermarket shelves/cabinets
    const prevX = liveCarState.x;
    const prevZ = liveCarState.z;
    const prevYaw = liveCarState.yaw;
    const moveDist = Math.hypot(nextX - prevX, nextZ - prevZ);
    const subSteps = Math.max(1, Math.min(6, Math.ceil(moveDist / 0.16)));
    let curX = prevX;
    let curZ = prevZ;
    let curYaw = prevYaw;
    let hardHit: ReturnType<typeof testCarHardObstacles> = null;

    let isGlancingSlide = false;
    for (let s = 1; s <= subSteps; s++) {
      const u = s / subSteps;
      const candX = THREE.MathUtils.lerp(prevX, nextX, u);
      const candZ = THREE.MathUtils.lerp(prevZ, nextZ, u);
      const candYaw = THREE.MathUtils.lerp(prevYaw, nextYaw, u);
      const hit = testCarHardObstacles(candX, candZ, candYaw);
      if (hit) {
        // Compute motion vector for smooth tangent wall-sliding on glancing hits
        const stepDx = candX - curX;
        const stepDz = candZ - curZ;
        const stepLen = Math.hypot(stepDx, stepDz);
        const intoWallDot =
          stepLen > 1e-5 ? -(stepDx * hit.normalX + stepDz * hit.normalZ) / stepLen : 1;

        // First try pushing cleanly out along the surface normal + sliding along tangent
        const pushedX = candX + hit.pushX * 1.06;
        const pushedZ = candZ + hit.pushZ * 1.06;
        if (!testCarHardObstacles(pushedX, pushedZ, candYaw)) {
          curX = pushedX;
          curZ = pushedZ;
          curYaw = candYaw;
          if (intoWallDot < 0.62) {
            isGlancingSlide = true;
            continue;
          }
        } else if (!testCarHardObstacles(pushedX, pushedZ, curYaw)) {
          curX = pushedX;
          curZ = pushedZ;
          if (intoWallDot < 0.62) {
            isGlancingSlide = true;
            continue;
          }
        } else {
          // Try pure tangent glide along the wall without rotating into it
          const tx = -hit.normalZ;
          const tz = hit.normalX;
          const tProj = stepDx * tx + stepDz * tz;
          const slideX = curX + tx * tProj + hit.normalX * 0.03;
          const slideZ = curZ + tz * tProj + hit.normalZ * 0.03;
          if (!testCarHardObstacles(slideX, slideZ, curYaw)) {
            curX = slideX;
            curZ = slideZ;
            if (intoWallDot < 0.65) {
              isGlancingSlide = true;
              continue;
            }
          } else {
            // If already touching/stuck, gently nudge out along normal so car can NEVER trap itself
            const freeX = curX + hit.normalX * Math.min(0.18, Math.hypot(hit.pushX, hit.pushZ) + 0.04);
            const freeZ = curZ + hit.normalZ * Math.min(0.18, Math.hypot(hit.pushX, hit.pushZ) + 0.04);
            if (!testCarHardObstacles(freeX, freeZ, curYaw)) {
              curX = freeX;
              curZ = freeZ;
            }
          }
        }
        hardHit = hit;
        break;
      }
      curX = candX;
      curZ = candZ;
      curYaw = candYaw;
    }

    if (hardHit) {
      const impactSpeed = Math.abs(speed);
      liveCarState.x = curX;
      liveCarState.z = curZ;
      liveCarState.yaw = curYaw;
      liveCarState.speed = impactSpeed > 0.45 ? -Math.sign(speed) * Math.min(0.45, impactSpeed * 0.14) : 0;

      if (impactSpeed > 0.24 && t - lastCrashSfxAtRef.current > 0.36) {
        lastCrashSfxAtRef.current = t;
        const wasGlassIntact = !liveCarState.entranceGlassShattered;
        recordHardImpact(hardHit, impactSpeed, t);
        if (hardHit.kind === 'glass_door') {
          liveCarState.lastCrowdPanicAt = t;
          if (wasGlassIntact) {
            soundManager.playGlassShatter();
            soundManager.playCarCrash(0.78);
            if (store.carBoardingState === 'seated') {
              store.setToast('XOẢNG!! Xe đâm vỡ tan cửa kính chính AEON MALL!');
            }
          } else {
            soundManager.playCarCrash(THREE.MathUtils.clamp(impactSpeed / 3.2, 0.56, 1.0));
            if (store.carBoardingState === 'seated') {
              store.setToast('RẦM! Xe đâm vào khung cửa kính chính đã vỡ!');
            }
          }
        } else {
          liveCarState.lastCrowdPanicAt = t;
          soundManager.playCarCrash(THREE.MathUtils.clamp(impactSpeed / 3.0, 0.64, 1.0));
          soundManager.playPropSmash();
          if (store.carBoardingState === 'seated') {
            const hitLabel =
              hardHit.kind === 'fountain'
                ? 'đài phun nước'
                : hardHit.kind === 'chair'
                  ? 'ghế mát xa'
                  : hardHit.kind === 'column'
                    ? 'cột sảnh'
                    : hardHit.kind === 'bar'
                      ? 'quầy bar'
                      : hardHit.kind === 'counter'
                        ? 'quầy thu ngân'
                        : hardHit.kind === 'cabinet'
                          ? 'tủ kệ'
                          : 'tường';
            store.setToast(`RẦM! Xe đâm vào ${hitLabel}!`);
          }
        }
      }
    } else {
      liveCarState.x = curX;
      liveCarState.z = curZ;
      liveCarState.yaw = curYaw;
      if (isGlancingSlide) {
        liveCarState.speed *= 0.94;
      }
    }

    // Dynamic Knockable Props (Plants, Showroom Totems/Bollards & Light Movable Racks/Tables)
    let bumpFL = liveCarState.npcWheelBumpFL;
    let bumpFR = liveCarState.npcWheelBumpFR;
    let bumpRL = liveCarState.npcWheelBumpRL;
    let bumpRR = liveCarState.npcWheelBumpRR;
    liveCarState.npcWheelBumpFL *= Math.exp(-8 * dt);
    liveCarState.npcWheelBumpFR *= Math.exp(-8 * dt);
    liveCarState.npcWheelBumpRL *= Math.exp(-8 * dt);
    liveCarState.npcWheelBumpRR *= Math.exp(-8 * dt);

    const cosY = Math.cos(liveCarState.yaw);
    const sinY = Math.sin(liveCarState.yaw);

    for (const prop of liveCarState.dynamicProps.values()) {
      // Skip props belonging to currently unmounted LOD zones so car NEVER hits invisible objects!
      if (prop.mounted === false) continue;
      // Heavy cabinets, checkout counters, and bars are solid hard obstacles that stop the car!
      if (isSolidHeavyFixtureId(prop.id)) continue;
      const dx = prop.x - liveCarState.x;
      const dz = prop.z - liveCarState.z;
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;

      const hitPadX = TUCSON_DIMS.halfWidth + prop.radius * 0.72;
      const hitPadZ = TUCSON_DIMS.halfLength + prop.radius * 0.72;

      if (Math.abs(lx) < hitPadX && Math.abs(lz) < hitPadZ) {
        if (!prop.knocked && Math.abs(speed) > 0.14) {
          prop.knocked = true;
          const dirX = Math.sin(liveCarState.yaw) * Math.sign(speed || 1);
          const dirZ = Math.cos(liveCarState.yaw) * Math.sign(speed || 1);
          const sidePush = lx >= 0 ? 0.56 : -0.56;
          const pushX = dirX + cosY * sidePush;
          const pushZ = dirZ - sinY * sidePush;
          const pLen = Math.hypot(pushX, pushZ) || 1;
          const kickMag = THREE.MathUtils.clamp(Math.abs(speed) * 1.25 + 1.55, 1.8, 5.8);
          prop.vx = (pushX / pLen) * kickMag;
          prop.vz = (pushZ / pLen) * kickMag;
          prop.tiltYaw = Math.atan2(prop.vx, prop.vz);
          if (prop.kind === 'mirror') {
            liveCarState.lastCrowdPanicAt = t;
            liveCarState.impactShake = Math.max(liveCarState.impactShake, 0.14);
            liveCarState.speed *= 0.88;
            soundManager.playGlassShatter();
            soundManager.playShopFixtureCrash();
            const screamSeed = Math.floor(t * 17) + prop.id.length;
            window.setTimeout(() => {
              soundManager.playStaffSmallScream(screamSeed);
            }, 110);
          } else if (prop.kind === 'fixture') {
            liveCarState.lastCrowdPanicAt = t;
            liveCarState.impactShake = Math.max(liveCarState.impactShake, 0.12);
            liveCarState.speed *= 0.90;
            soundManager.playShopFixtureCrash();
            const screamSeed = Math.floor(t * 17) + prop.id.length;
            window.setTimeout(() => {
              soundManager.playStaffSmallScream(screamSeed);
            }, 110);
          } else {
            soundManager.playPropSmash();
          }
        }

        if (prop.knocked) {
          const h = prop.bumpHeight;
          if (lz > 0.25 && lx >= 0) bumpFL = Math.max(bumpFL, h);
          else if (lz > 0.25 && lx < 0) bumpFR = Math.max(bumpFR, h);
          else if (lz <= 0.25 && lx >= 0) bumpRL = Math.max(bumpRL, h);
          else bumpRR = Math.max(bumpRR, h);
        }
      }
    }

    // Smooth elevation across the grand 3.45m luxury showcase stage onto marble atrium floor
    const distFromPodium = Math.hypot(
      liveCarState.x - TUCSON_DIMS.homeX,
      liveCarState.z - TUCSON_DIMS.homeZ
    );
    const floorBaseY = distFromPodium < 3.45 ? TUCSON_DIMS.homeY : 0;
    liveCarState.y = THREE.MathUtils.damp(liveCarState.y, floorBaseY, 10, dt);

    const accelDelta = (liveCarState.speed - prevSpeed) / Math.max(dt, 0.008);
    const dynamicPitch = THREE.MathUtils.clamp(-accelDelta * 0.006, -0.032, 0.032);
    const dynamicRoll = THREE.MathUtils.clamp(
      -liveCarState.speed * liveCarState.steerAngle * 0.014,
      -0.055,
      0.055
    );
    const obstacleLift = (bumpFL + bumpFR + bumpRL + bumpRR) * 0.34;
    const obstaclePitch = ((bumpRL + bumpRR) - (bumpFL + bumpFR)) * 0.28;
    const obstacleRoll = ((bumpFR + bumpRR) - (bumpFL + bumpRL)) * 0.36;

    liveCarState.chassisLift = THREE.MathUtils.damp(liveCarState.chassisLift, obstacleLift, 11, dt);
    liveCarState.chassisPitch = THREE.MathUtils.damp(
      liveCarState.chassisPitch,
      dynamicPitch + obstaclePitch,
      10,
      dt
    );
    liveCarState.chassisRoll = THREE.MathUtils.damp(
      liveCarState.chassisRoll,
      dynamicRoll + obstacleRoll,
      10,
      dt
    );
    liveCarState.impactShake = Math.max(0, liveCarState.impactShake - dt * 0.72);

    if (vehicleRootRef.current) {
      vehicleRootRef.current.position.set(liveCarState.x, liveCarState.y, liveCarState.z);
      vehicleRootRef.current.rotation.set(0, liveCarState.yaw, 0);
    }
    const idleVibe = engineOn ? Math.sin(t * 48) * 0.0012 : 0;
    const shakeX = liveCarState.impactShake > 0 ? Math.sin(t * 92) * liveCarState.impactShake * 0.25 : 0;
    if (chassisRef.current) {
      chassisRef.current.position.set(shakeX, liveCarState.chassisLift + idleVibe, 0);
      chassisRef.current.rotation.set(liveCarState.chassisPitch, 0, liveCarState.chassisRoll);
    }
    if (tucsonRig?.chassis) {
      tucsonRig.chassis.position.set(shakeX, liveCarState.chassisLift + idleVibe, 0);
      tucsonRig.chassis.rotation.set(liveCarState.chassisPitch, 0, liveCarState.chassisRoll);
    }

    if (tucsonRig?.driverDoor) {
      tucsonRig.driverDoor.rotation.y = -liveCarState.doorOpenProgress * 1.16;
    }
    if (tucsonRig?.steeringWheel) {
      tucsonRig.steeringWheel.rotation.z = liveCarState.steeringWheelAngle;
    }
    if (tucsonRig?.gasPedal) {
      tucsonRig.gasPedal.rotation.x = -0.34 - liveCarState.gasPedal * 0.32;
    }

    if (tucsonRig?.steerFL) tucsonRig.steerFL.rotation.y = liveCarState.steerAngle;
    if (tucsonRig?.steerFR) tucsonRig.steerFR.rotation.y = liveCarState.steerAngle;
    if (tucsonRig?.spinFL) tucsonRig.spinFL.rotation.x = liveCarState.wheelSpin;
    if (tucsonRig?.spinFR) tucsonRig.spinFR.rotation.x = liveCarState.wheelSpin;
    if (tucsonRig?.spinRL) tucsonRig.spinRL.rotation.x = liveCarState.wheelSpin;
    if (tucsonRig?.spinRR) tucsonRig.spinRR.rotation.x = liveCarState.wheelSpin;

    // Front headlights & DRL wings are ALWAYS brightly lit whenever the engine is started!
    lampMats.drl.emissiveIntensity = engineOn ? 4.8 : 0.28;
    lampMats.headlight.emissiveIntensity = engineOn ? 6.2 : 0.14;
    const brakingFlare = liveCarState.brakePedal > 0.3 ? 1.5 : 0;
    lampMats.taillight.emissiveIntensity = engineOn ? 3.8 + brakingFlare : 0.30;
    lampMats.reverse.emissiveIntensity = engineOn && revPressed ? 3.2 : 0.08;
    if (tucsonRig) {
      const screenIntensity = engineOn ? 1.15 : 0.28;
      for (const sm of tucsonRig.panoramicScreens) {
        sm.emissiveIntensity = screenIntensity;
      }
    }
    if (headBeamGroupRef.current) {
      headBeamGroupRef.current.visible = engineOn;
    }
    if (frontPointLightRef.current) {
      frontPointLightRef.current.intensity = engineOn ? 4.2 : 0;
    }

    // Long translucent funnel cones + wall-proximity circular headlight pools (ONLY when shining near a wall!)
    const maxBeamLen = 8.8;
    const maxWallPoolDist = 10.5;
    const updateHeadlightBeam = (
      sideX: number,
      beamMesh: THREE.Mesh | null,
      spotMesh: THREE.Mesh | null,
      spotMat: THREE.MeshBasicMaterial | null
    ) => {
      if (!engineOn) {
        if (spotMesh) spotMesh.visible = false;
        return;
      }
      // World origin of this front headlight lens
      const originX = liveCarState.x + sideX * cosY + 2.24 * sinY;
      const originZ = liveCarState.z - sideX * sinY + 2.24 * cosY;
      const hit = castHeadlightRayToWall(originX, originZ, sinY, cosY, maxWallPoolDist);
      const beamLen = hit ? Math.max(0.45, Math.min(maxBeamLen, hit.dist + 0.08)) : maxBeamLen;

      if (beamMesh) {
        // Funnel cylinder runs from narrow bright lens tip (z=2.24) expanding forward along +Z by beamLen
        beamMesh.position.set(sideX, 0.54 - beamLen * 0.025, 2.24 + beamLen * 0.5);
        beamMesh.scale.set(1, beamLen, 1);
      }

      if (spotMesh && spotMat) {
        if (hit && hit.dist < maxWallPoolDist) {
          spotMesh.visible = true;
          const spotRadius = 0.44 + hit.dist * 0.17;
          const proximity = THREE.MathUtils.clamp((maxWallPoolDist - hit.dist) / 8.5, 0, 1);
          spotMesh.position.set(
            hit.hitX + hit.nx * 0.036,
            Math.max(0.42, liveCarState.y + 0.56 - hit.dist * 0.015),
            hit.hitZ + hit.nz * 0.036
          );
          spotMesh.rotation.set(0, Math.atan2(hit.nx, hit.nz), 0);
          spotMesh.scale.set(spotRadius * 2.1, spotRadius * 1.9, 1);
          spotMat.opacity = 0.14 + proximity * 0.62;
        } else {
          spotMesh.visible = false;
        }
      }
    };
    updateHeadlightBeam(0.655, leftBeamMeshRef.current, wallSpotLeftRef.current, wallSpotLeftMatRef.current);
    updateHeadlightBeam(-0.655, rightBeamMeshRef.current, wallSpotRightRef.current, wallSpotRightMatRef.current);

    if (rearPointLightRef.current) {
      rearPointLightRef.current.intensity = engineOn ? 2.4 : 0;
    }

    const d = liveCarState.damage;
    const syncDent = (ref: THREE.Mesh | null, val: number) => {
      if (!ref) return;
      ref.visible = val > 0.08;
      const sc = 0.65 + val * 0.65;
      ref.scale.set(sc, sc, 1);
    };
    syncDent(dentFLRef.current, d.frontLeft);
    syncDent(dentFCRef.current, d.frontCenter);
    syncDent(dentFRRef.current, d.frontRight);
    syncDent(dentRLRef.current, d.rearLeft);
    syncDent(dentRCRef.current, d.rearCenter);
    syncDent(dentRRRef.current, d.rearRight);
  });

  const satinSilverProps = {
    color: '#d4dce6',
    roughness: 0.24,
    metalness: 0.88,
    envMap: env,
    envMapIntensity: 1.10
  };
  const champagneGoldProps = {
    color: '#d8c39e',
    roughness: 0.24,
    metalness: 0.88,
    envMap: env,
    envMapIntensity: 1.05
  };

  return (
    <group name="hyundaiTucsonShowcaseWorld">
      {/* =====================================================================
          1. LUXURY FLAGSHIP HYUNDAI TUCSON SHOWROOM PAVILION (VF8-Grade Auto-Show Prestige!)
          ===================================================================== */}
      <group
        name="hyundaiTucsonPavilion"
        position={[TUCSON_DIMS.homeX, 0, TUCSON_DIMS.homeZ]}
        rotation={[0, -Math.PI * 0.5, 0]}
      >
        {/* A. GRAND MULTI-TIERED LUXURY MARBLE & OBSIDIAN-NAVY TURNTABLE STAGE (Low 2.2cm drivable lip!) */}
        {/* Outer beveled midnight-navy polished granite base apron */}
        <mesh position={[0, 0.008, 0]} receiveShadow>
          <cylinderGeometry args={[3.48, 3.64, 0.016, 64]} />
          <meshStandardMaterial
            color="#0b1d3a"
            roughness={0.22}
            metalness={0.48}
            envMap={env}
            envMapIntensity={0.85}
          />
        </mesh>
        {/* Elevated pearl-white showroom marble center turntable deck */}
        <mesh position={[0, 0.014, 0]} receiveShadow>
          <cylinderGeometry args={[3.14, 3.22, 0.016, 64]} />
          <meshPhysicalMaterial
            color="#f2f6fb"
            roughness={0.14}
            metalness={0.10}
            clearcoat={0.85}
            clearcoatRoughness={0.10}
            envMap={env}
            envMapIntensity={0.85}
          />
        </mesh>
        {/* Brushed titanium-chrome outer turntable bezel ring */}
        <mesh position={[0, 0.0235, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.12, 3.23, 64]} />
          <meshStandardMaterial {...satinSilverProps} />
        </mesh>
        {/* Glowing ice-cyan & sapphire architectural LED halo perimeter cove ring */}
        <mesh position={[0, 0.0245, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.04, 3.11, 64]} />
          <meshStandardMaterial
            color="#9ce0ff"
            emissive="#4ebeff"
            emissiveIntensity={1.55}
            roughness={0.20}
            toneMapped={false}
          />
        </mesh>
        {/* Subtle inner champagne-silver radial accent ring framing the Tucson wheels */}
        <mesh position={[0, 0.023, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.94, 1.98, 64]} />
          <meshStandardMaterial {...champagneGoldProps} />
        </mesh>
        {/* 8 subtle brushed-titanium radial floor compass inlay spokes */}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
          const ang = (idx / 8) * Math.PI * 2;
          return (
            <mesh
              key={`stage-spoke-${idx}`}
              position={[Math.sin(ang) * 2.50, 0.023, Math.cos(ang) * 2.50]}
              rotation={[-Math.PI / 2, 0, -ang]}
            >
              <planeGeometry args={[0.026, 1.02]} />
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
          );
        })}
        {/* Illuminated front threshold showroom floor plaque (flush & drivable!) */}
        <mesh position={[0, 0.0235, 3.30]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.10, 0.36]} />
          <meshStandardMaterial map={apronTex} roughness={0.24} metalness={0.18} />
        </mesh>

        {/* B. SCULPTED WINGED ARCHITECTURAL HYUNDAI FLAGSHIP BACKDROP MONOLITH (Z = -3.30 local -> -3.88 world) */}
        <group position={[0, 0, -3.30]} name="tucsonLuxuryBackdrop">
          {/* Marble & obsidian-navy base plinth */}
          <mesh position={[0, 0.08, 0.06]} castShadow receiveShadow>
            <boxGeometry args={[6.72, 0.16, 0.56]} />
            <meshStandardMaterial color="#091832" roughness={0.26} metalness={0.52} envMap={env} />
          </mesh>
          {/* Glowing floor wash LED strip along backdrop base */}
          <mesh position={[0, 0.165, 0.33]}>
            <boxGeometry args={[6.45, 0.022, 0.022]} />
            <meshStandardMaterial
              color="#a4e3ff"
              emissive="#52c2ff"
              emissiveIntensity={1.6}
              toneMapped={false}
            />
          </mesh>

          {/* Main deep Hyundai midnight-navy sculpted center monolith */}
          <mesh position={[0, 1.72, -0.02]} castShadow receiveShadow>
            <boxGeometry args={[4.42, 3.24, 0.34]} />
            <meshPhysicalMaterial
              color="#071a38"
              roughness={0.26}
              metalness={0.34}
              clearcoat={0.68}
              clearcoatRoughness={0.16}
              envMap={env}
              envMapIntensity={0.75}
            />
          </mesh>

          {/* Brushed champagne-titanium stepped arch molding around center monolith */}
          <mesh position={[0, 3.36, 0.04]} castShadow>
            <boxGeometry args={[4.62, 0.09, 0.44]} />
            <meshStandardMaterial {...satinSilverProps} />
          </mesh>
          {([-2.26, 2.26] as const).map((px) => (
            <group key={`monolith-trim-${px}`} position={[px, 1.72, 0.04]}>
              <mesh castShadow>
                <boxGeometry args={[0.10, 3.26, 0.42]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
              {/* Recessed vertical glowing ice-cyan architectural LED light blade */}
              <mesh position={[px > 0 ? -0.056 : 0.056, 0, 0.19]}>
                <boxGeometry args={[0.024, 3.08, 0.024]} />
                <meshStandardMaterial
                  color="#b0e8ff"
                  emissive="#5cc6ff"
                  emissiveIntensity={1.85}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}

          {/* Elevated Front Centerpiece Poster ("New TUCSON · Khai mở giới hạn.") + Chasing Blinking LED Array */}
          <group position={[0, 1.76, 0]} name="tucsonFrontPosterCenterpiece">
            {/* Deep obsidian gallery backing */}
            <mesh position={[0, 0, 0.158]}>
              <boxGeometry args={[3.78, 2.88, 0.036]} />
              <meshStandardMaterial color="#08162e" roughness={0.28} metalness={0.45} />
            </mesh>
            {/* Brushed champagne-gold outer luxury frame bezel */}
            <mesh position={[0, 0, 0.172]}>
              <boxGeometry args={[3.68, 2.78, 0.028]} />
              <meshStandardMaterial {...champagneGoldProps} />
            </mesh>
            {/* Illuminated Front Attached Poster (4:3 Aspect Ratio) */}
            <mesh position={[0, 0, 0.194]}>
              <planeGeometry args={[3.44, 2.58]} />
              <meshStandardMaterial
                map={frontPosterTex}
                emissiveMap={frontPosterTex}
                emissive="#ffffff"
                emissiveIntensity={0.34}
                roughness={0.20}
                metalness={0.04}
              />
            </mesh>
            {/* Animated Chasing & Sparkling LED Array Surrounding All 4 Sides of the Center Poster */}
            <BackdropChasingLedRing width={3.62} height={2.74} z={0.206} />
          </group>

          {/* FLANKING ANGLED ARCHITECTURAL LUXURY WINGS (Fluted Champagne Louvers + Illuminated Spec Displays + Greenery Troughs) */}
          {([-1, 1] as const).map((side) => (
            <group
              key={`pavilion-wing-${side}`}
              position={[side * 2.86, 0, 0.12]}
              rotation={[0, side * -0.18, 0]}
            >
              {/* Wing structural midnight-navy slab */}
              <mesh position={[0, 1.54, 0]} castShadow receiveShadow>
                <boxGeometry args={[1.18, 2.88, 0.22]} />
                <meshStandardMaterial color="#091f44" roughness={0.30} metalness={0.40} envMap={env} />
              </mesh>
              {/* Brushed titanium top & outer wing trim */}
              <mesh position={[0, 3.00, 0.02]}>
                <boxGeometry args={[1.24, 0.07, 0.28]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
              <mesh position={[side * 0.60, 1.54, 0.02]}>
                <boxGeometry args={[0.06, 2.92, 0.26]} />
                <meshStandardMaterial {...champagneGoldProps} />
              </mesh>
              {/* Vertical fluted champagne-silver luxury architectural slats on outer edge */}
              {[0, 1, 2, 3].map((slatIdx) => (
                <mesh
                  key={`slat-${side}-${slatIdx}`}
                  position={[side * (0.28 + slatIdx * 0.075), 1.54, 0.12]}
                >
                  <boxGeometry args={[0.024, 2.68, 0.036]} />
                  <meshStandardMaterial {...champagneGoldProps} />
                </mesh>
              ))}
              {/* Illuminated vertical Tucson Spec Feature Panel */}
              <mesh position={[side * -0.16, 1.72, 0.118]}>
                <planeGeometry args={[0.72, 1.24]} />
                <meshStandardMaterial
                  map={side < 0 ? leftSpecTex : rightSpecTex}
                  emissiveMap={side < 0 ? leftSpecTex : rightSpecTex}
                  emissive="#ffffff"
                  emissiveIntensity={0.48}
                  roughness={0.20}
                />
              </mesh>
              {/* Integrated Architectural Luxury Planter Trough at Wing Base */}
              <group position={[0, 0.24, 0.24]}>
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[1.04, 0.34, 0.30]} />
                  <meshStandardMaterial color="#f2f5fa" roughness={0.28} metalness={0.14} />
                </mesh>
                <mesh position={[0, 0.16, 0]}>
                  <boxGeometry args={[0.96, 0.04, 0.24]} />
                  <meshStandardMaterial color="#2a221c" roughness={0.94} />
                </mesh>
                {([-0.32, -0.10, 0.12, 0.32] as const).map((gx, gi) => (
                  <mesh key={`shrub-${side}-${gi}`} position={[gx, 0.28 + (gi % 2) * 0.05, 0]} castShadow>
                    <dodecahedronGeometry args={[0.14 + (gi % 2) * 0.025, 1]} />
                    <meshStandardMaterial
                      color={gi % 2 === 0 ? '#245232' : '#316a3e'}
                      roughness={0.74}
                      metalness={0.04}
                    />
                  </mesh>
                ))}
              </group>
            </group>
          ))}

          {/* Top Studio Wash Light Bar along the Monolith Cornice */}
          <mesh position={[0, 3.30, 0.26]}>
            <boxGeometry args={[4.28, 0.045, 0.07]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#dcf2ff"
              emissiveIntensity={1.9}
              toneMapped={false}
            />
          </mesh>

          {/* BACK FACE ILLUMINATED LUXURY POSTER LIGHTBOX ("New TUCSON - Khai mở giới hạn." attached photo!) */}
          <group position={[0, 1.72, -0.205]} rotation={[0, Math.PI, 0]} name="tucsonRearPosterLightbox">
            {/* Beveled brushed-titanium outer gallery frame */}
            <mesh position={[0, 0, -0.012]} castShadow>
              <boxGeometry args={[4.16, 3.16, 0.042]} />
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            {/* Champagne-gold recessed luxury inner picture bezel */}
            <mesh position={[0, 0, 0.008]}>
              <boxGeometry args={[4.02, 3.02, 0.022]} />
              <meshStandardMaterial {...champagneGoldProps} />
            </mesh>
            {/* Printed Attached New TUCSON Desert Poster (True 4:3 Aspect Ratio!) */}
            <mesh position={[0, 0, 0.024]}>
              <planeGeometry args={[3.90, 2.925]} />
              <meshStandardMaterial
                map={rearPosterTex}
                emissiveMap={rearPosterTex}
                emissive="#ffffff"
                emissiveIntensity={0.28}
                roughness={0.24}
                metalness={0.04}
              />
            </mesh>
            {/* Architectural top warm-white gallery LED wash bar illuminating the back poster */}
            <mesh position={[0, 1.54, 0.095]}>
              <boxGeometry args={[3.86, 0.042, 0.065]} />
              <meshStandardMaterial
                color="#fffbf0"
                emissive="#fff2d6"
                emissiveIntensity={1.8}
                toneMapped={false}
              />
            </mesh>
            {/* Sleek glowing ice-cyan floor accent strip behind the wall */}
            <mesh position={[0, -1.55, 0.14]}>
              <boxGeometry args={[4.24, 0.022, 0.022]} />
              <meshStandardMaterial
                color="#a4e3ff"
                emissive="#52c2ff"
                emissiveIntensity={1.5}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>

        {/* C. LUXURY SCULPTED CANTILEVER ARCHES + FLOATING AUTO-SHOW HALO LIGHT CANOPY (Y = 3.42m) */}
        <group position={[0, 3.42, 0]} name="tucsonOverheadHaloCanopy">
          {/* Twin Sculpted Pearl-White & Champagne-Gold Architectural Cantilever Arches (replaces bare steel beams!) */}
          {([-1.42, 1.42] as const).map((bx) => (
            <group key={`canopy-arch-${bx}`} position={[bx, 0, 0]}>
              {/* Sculpted pearl-white lacquer architectural cantilever rib */}
              <mesh geometry={geos.canopyArchGeo} castShadow>
                <meshPhysicalMaterial
                  color="#f7fafe"
                  roughness={0.16}
                  metalness={0.14}
                  clearcoat={0.92}
                  clearcoatRoughness={0.08}
                  envMap={env}
                />
              </mesh>
              {/* Champagne-gold brushed luxury side inlay fascia moldings */}
              {([-0.108, 0.108] as const).map((sx) => (
                <mesh key={`arch-gold-${sx}`} position={[sx, 0.04, -1.82]} rotation={[0.06, 0, 0]}>
                  <boxGeometry args={[0.022, 0.065, 2.74]} />
                  <meshStandardMaterial {...champagneGoldProps} />
                </mesh>
              ))}
              {/* Brushed-titanium upper crown spline */}
              <mesh position={[0, 0.135, -1.78]} rotation={[0.05, 0, 0]}>
                <boxGeometry args={[0.12, 0.026, 2.72]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
              {/* Continuous recessed glowing ice-cyan architectural LED cove lighting underside of each arch */}
              <mesh position={[0, -0.055, -1.78]} rotation={[0.08, 0, 0]}>
                <boxGeometry args={[0.064, 0.022, 2.66]} />
                <meshStandardMaterial
                  color="#d2f3ff"
                  emissive="#64ccff"
                  emissiveIntensity={2.0}
                  toneMapped={false}
                />
              </mesh>
              {/* Champagne-gold mounting collar capital where each arch anchors into the backdrop monolith */}
              <mesh position={[0, -0.22, -3.16]} castShadow>
                <boxGeometry args={[0.30, 0.28, 0.24]} />
                <meshStandardMaterial {...champagneGoldProps} />
              </mesh>
            </group>
          ))}

          {/* Sculpted Central Luxury Luminous Bridge & Decorative Fluted Champagne Light Fins joining both arches */}
          <group position={[0, 0.05, -2.06]}>
            <mesh castShadow>
              <boxGeometry args={[2.86, 0.11, 0.34]} />
              <meshPhysicalMaterial color="#f5f8fc" roughness={0.18} metalness={0.16} clearcoat={0.88} envMap={env} />
            </mesh>
            <mesh position={[0, 0.06, 0]}>
              <boxGeometry args={[2.92, 0.024, 0.38]} />
              <meshStandardMaterial {...champagneGoldProps} />
            </mesh>
            <mesh position={[0, -0.064, 0]}>
              <boxGeometry args={[2.64, 0.024, 0.14]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive="#e2f5ff"
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
            {/* 7 sculpted champagne-gold ornamental ceiling louver fins spanning between the twin arches */}
            {([-0.96, -0.64, -0.32, 0, 0.32, 0.64, 0.96] as const).map((fx, fi) => (
              <mesh key={`canopy-fin-${fi}`} position={[fx, 0.02, 0.44]}>
                <boxGeometry args={[0.028, 0.085, 0.72]} />
                <meshStandardMaterial {...champagneGoldProps} />
              </mesh>
            ))}
          </group>

          {/* Sculpted pearl-white outer halo architectural canopy ring */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[2.75, 0.13, 16, 64]} />
            <meshPhysicalMaterial
              color="#f5f8fc"
              roughness={0.18}
              metalness={0.18}
              clearcoat={0.85}
              envMap={env}
            />
          </mesh>
          {/* Brushed champagne-gold outer & inner fascia rings around canopy halo */}
          <mesh position={[0, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.89, 0.035, 12, 64]} />
            <meshStandardMaterial {...champagneGoldProps} />
          </mesh>
          <mesh position={[0, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.60, 0.028, 12, 64]} />
            <meshStandardMaterial {...champagneGoldProps} />
          </mesh>
          {/* Continuous glowing ice-white underside LED studio light ring bathing the Tucson in crisp highlights */}
          <mesh position={[0, -0.09, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.68, 0.042, 12, 64]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#e6f6ff"
              emissiveIntensity={2.1}
              toneMapped={false}
            />
          </mesh>
          {/* 8 recessed studio downlight spotlight fixtures around the floating canopy ring */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
            return (
              <mesh
                key={`canopy-spot-${i}`}
                position={[Math.sin(ang) * 2.75, -0.11, Math.cos(ang) * 2.75]}
              >
                <cylinderGeometry args={[0.075, 0.075, 0.03, 14]} />
                <meshStandardMaterial
                  color="#ffffff"
                  emissive="#fff8ea"
                  emissiveIntensity={2.2}
                  toneMapped={false}
                />
              </mesh>
            );
          })}
          {/* Dedicated Luxury Auto-Show Studio Key Light illuminating the Pearl-White Tucson */}
          <pointLight position={[0, -0.35, 0.45]} color="#f8fbff" intensity={5.2} distance={10.5} decay={1.6} />
        </group>
      </group>

      {/* Luxury Knockable Auto-Show Specification Totems & VIP Perimeter Bollards
          (Positioned in world space cleanly around the Tucson stage perimeter so the driver door & forward lane stay 100% open!) */}
      {isActiveZone && (
        <>
          <KnockableLuxuryTotem
            id="tucson-stand-1"
            position={[TUCSON_DIMS.homeX - 1.38, 0, TUCSON_DIMS.homeZ - 3.08]}
            rotationY={0.48 - Math.PI * 0.5}
            specTex={leftSpecTex}
            logoTex={logoTex}
          />
          <KnockableLuxuryTotem
            id="tucson-stand-2"
            position={[TUCSON_DIMS.homeX + 2.05, 0, TUCSON_DIMS.homeZ + 3.08]}
            rotationY={-0.46 - Math.PI * 0.5}
            specTex={rightSpecTex}
            logoTex={logoTex}
          />
          <KnockableVipBollard
            id="tucson-bollard-fl"
            position={[TUCSON_DIMS.homeX - 2.38, 0, TUCSON_DIMS.homeZ - 2.95]}
          />
          <KnockableVipBollard
            id="tucson-bollard-rl"
            position={[TUCSON_DIMS.homeX + 0.58, 0, TUCSON_DIMS.homeZ - 3.45]}
          />
          <KnockableVipBollard
            id="tucson-bollard-fr"
            position={[TUCSON_DIMS.homeX - 2.38, 0, TUCSON_DIMS.homeZ + 3.05]}
          />
          <KnockableVipBollard
            id="tucson-bollard-rr"
            position={[TUCSON_DIMS.homeX + 0.58, 0, TUCSON_DIMS.homeZ + 3.45]}
          />
        </>
      )}

      {/* =====================================================================
          2. BLENDER 5.3 SUBDIVISION-SURFACED 2024/2025 HYUNDAI TUCSON .GLB SUV
          ===================================================================== */}
      <group
        ref={vehicleRootRef}
        name="hyundaiTucsonVehicle"
        position={[TUCSON_DIMS.homeX, TUCSON_DIMS.homeY, TUCSON_DIMS.homeZ]}
        rotation={[0, TUCSON_DIMS.homeYaw, 0]}
      >
        {tucsonRig && <primitive object={tucsonRig.root} />}

        {/* Dynamic Chassis Overlay: License Plates, Rear Badge, Headlight Beams, PointLights & Crash Decals */}
        <group ref={chassisRef}>
          {/* Crisp TUCSON Showroom License Plates & Tailgate Badge */}
          <mesh position={[0, 0.535, 2.304]}>
            <planeGeometry args={[0.40, 0.104]} />
            <meshStandardMaterial map={plateTex} roughness={0.30} />
          </mesh>
          <mesh position={[0, 0.835, -2.210]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.40, 0.104]} />
            <meshStandardMaterial map={plateTex} roughness={0.30} />
          </mesh>
          <mesh position={[0.48, 0.725, -2.185]} rotation={[0, Math.PI + 0.14, 0]}>
            <planeGeometry args={[0.24, 0.062]} />
            <meshStandardMaterial map={badgeTex ?? undefined} color="#ffffff" roughness={0.26} metalness={0.25} />
          </mesh>

          {/* Dynamic Front & Rear Illumination Point Lights */}
          <pointLight
            ref={frontPointLightRef}
            position={[0, 0.78, 3.00]}
            color="#eef6ff"
            intensity={0}
            distance={9.5}
            decay={1.6}
          />
          <pointLight
            ref={rearPointLightRef}
            position={[0, 0.95, -2.85]}
            color="#ff2030"
            intensity={0}
            distance={6.5}
            decay={1.8}
          />

          {/* Dual Translucent Funnel Headlight Cones */}
          <group ref={headBeamGroupRef} visible={false}>
            <mesh
              ref={leftBeamMeshRef}
              position={[0.655, 0.42, 6.64]}
              rotation={[-Math.PI / 2 + 0.025, 0, 0]}
            >
              <cylinderGeometry args={[0.095, 1.44, 1, 24, 1, true]} />
              <meshBasicMaterial
                color="#f0f7ff"
                map={headlightFunnelTex}
                alphaMap={headlightFunnelTex}
                transparent
                opacity={0.20}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh
              ref={rightBeamMeshRef}
              position={[-0.655, 0.42, 6.64]}
              rotation={[-Math.PI / 2 + 0.025, 0, 0]}
            >
              <cylinderGeometry args={[0.095, 1.44, 1, 24, 1, true]} />
              <meshBasicMaterial
                color="#f0f7ff"
                map={headlightFunnelTex}
                alphaMap={headlightFunnelTex}
                transparent
                opacity={0.20}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>

          {/* Localized Front & Rear Crumple/Dent Decals */}
          <mesh ref={dentFLRef} visible={false} position={[0.64, 0.72, 2.30]} rotation={[0, 0.32, 0]}>
            <planeGeometry args={[0.48, 0.42]} />
            <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
          </mesh>
          <mesh ref={dentFCRef} visible={false} position={[0, 0.74, 2.36]}>
            <planeGeometry args={[0.62, 0.40]} />
            <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
          </mesh>
          <mesh ref={dentFRRef} visible={false} position={[-0.64, 0.72, 2.30]} rotation={[0, -0.32, 0]}>
            <planeGeometry args={[0.48, 0.42]} />
            <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
          </mesh>
          <mesh ref={dentRLRef} visible={false} position={[0.64, 0.72, -2.28]} rotation={[0, Math.PI - 0.28, 0]}>
            <planeGeometry args={[0.48, 0.42]} />
            <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
          </mesh>
          <mesh ref={dentRCRef} visible={false} position={[0, 0.74, -2.33]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.62, 0.40]} />
            <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
          </mesh>
          <mesh ref={dentRRRef} visible={false} position={[-0.64, 0.72, -2.28]} rotation={[0, Math.PI + 0.28, 0]}>
            <planeGeometry args={[0.48, 0.42]} />
            <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
          </mesh>
        </group>
      </group>

      {/* =====================================================================
          2B. WORLD-SPACE WALL-PROXIMITY CIRCULAR HEADLIGHT POOLS (Visible ONLY when shining near a wall!)
          ===================================================================== */}
      <mesh ref={wallSpotLeftRef} visible={false} name="tucsonWallSpotLeft">
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          ref={wallSpotLeftMatRef}
          color="#fffef6"
          map={headlightWallSpotTex}
          transparent
          opacity={0.0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      <mesh ref={wallSpotRightRef} visible={false} name="tucsonWallSpotRight">
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          ref={wallSpotRightMatRef}
          color="#fffef6"
          map={headlightWallSpotTex}
          transparent
          opacity={0.0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* =====================================================================
          3. HYUNDAI SHOWROOM PG GIRL, BLACK-SUIT CONSULTANT & DROPPED CAR KEY
          ===================================================================== */}
      <TucsonShowroomNpcs env={env} />

      {/* =====================================================================
          4. PERSISTENT WALL / COLUMN / MASSAGE CHAIR CRACK & DEBRIS DECALS
          ===================================================================== */}
      <WallImpactDecals />
    </group>
  );
}
