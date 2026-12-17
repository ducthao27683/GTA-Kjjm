import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { upgradeCanvasTextureFromUrl } from './safeTextureLoader';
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

const HYUNDAI_LOGO_URL = '/assets/aistudio/y-nghia-logo-hyundai_c74ba701.jpg';
const TUCSON_BADGE_URL = '/assets/aistudio/IMG_5bc6776f-b1e9-4688-9330-cd3e93cb72aa_1cadf443.jpg';
const TUCSON_REAR_POSTER_URL = '/assets/aistudio/hyundai_Tay_Ninh__1__24f2dad9.jpg';
const TUCSON_FRONT_POSTER_URL = '/assets/aistudio/IMG_47f9d8ad-cc28-46e0-807f-8eaf8df81f97_24f2dad9.jpg';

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
 * Procedural 19" 5-spoke split-Y twisted turbine diamond-cut two-tone alloy wheel face
 * faithfully matching the 2024/2025 white Hyundai Tucson orthographic blueprint.
 */
function createTucsonAlloyWheelTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Bright silver-white alloy rim base
  ctx.fillStyle = '#dde4ee';
  ctx.fillRect(0, 0, size, size);

  // Crisp bright silver-white machined outer alloy rim lip
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.stroke();

  const innerGrad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 228);
  innerGrad.addColorStop(0, '#cfd8e4');
  innerGrad.addColorStop(0.55, '#aeb8c6');
  innerGrad.addColorStop(1, '#d8e0eb');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 228, 0, Math.PI * 2);
  ctx.fill();

  // 5-Spoke Split-Y Twisted Turbine Bright Silver-White Alloy Blades
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);

    // Satin silver-grey sculpted backing arm
    ctx.fillStyle = '#bcc6d4';
    ctx.beginPath();
    ctx.moveTo(-22, -44);
    ctx.lineTo(28, -44);
    ctx.lineTo(74, -228);
    ctx.lineTo(-10, -228);
    ctx.closePath();
    ctx.fill();

    // Primary twisted turbine bright silver-white machined blade
    const spokeGrad = ctx.createLinearGradient(-30, -48, 66, -226);
    spokeGrad.addColorStop(0, '#f0f4fa');
    spokeGrad.addColorStop(0.45, '#ffffff');
    spokeGrad.addColorStop(1, '#e6edf6');
    ctx.fillStyle = spokeGrad;
    ctx.beginPath();
    ctx.moveTo(-6, -46);
    ctx.lineTo(14, -48);
    ctx.lineTo(44, -142);
    ctx.lineTo(84, -162);
    ctx.lineTo(66, -226);
    ctx.lineTo(46, -226);
    ctx.lineTo(54, -172);
    ctx.lineTo(22, -152);
    ctx.lineTo(-2, -198);
    ctx.lineTo(-42, -224);
    ctx.lineTo(-56, -212);
    ctx.lineTo(-16, -182);
    ctx.lineTo(6, -124);
    ctx.closePath();
    ctx.fill();

    // Subtle metallic silver-grey inner recess cutout for 3D spoke depth
    ctx.fillStyle = '#9aa4b2';
    ctx.beginPath();
    ctx.moveTo(14, -158);
    ctx.lineTo(40, -172);
    ctx.lineTo(28, -214);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // Central bright silver-white sculpted hub cap + 5 chrome lug nuts
  ctx.fillStyle = '#dde5f0';
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.32;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9aa6b5';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Centered metallic silver Hyundai oval 'H' badge
  ctx.strokeStyle = '#6f7b8b';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 16, 10, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy + 6);
  ctx.lineTo(cx - 2, cy - 6);
  ctx.moveTo(cx + 7, cy - 6);
  ctx.lineTo(cx + 2, cy + 6);
  ctx.moveTo(cx - 5, cy);
  ctx.lineTo(cx + 5, cy);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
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

/**
 * Procedural dual curved panoramic cockpit display screen texture.
 */
function createTucsonDashboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#09101c';
  ctx.fillRect(0, 0, 512, 128);

  for (const cx of [78, 186]) {
    ctx.strokeStyle = '#3cc8ff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, 66, 36, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
  }
  ctx.fillStyle = '#e8f4ff';
  ctx.font = '700 26px "Inter", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('0', 78, 72);
  ctx.fillStyle = '#62d4ff';
  ctx.font = '600 13px "Inter", Arial, sans-serif';
  ctx.fillText('km/h', 78, 92);
  ctx.fillText('D / R', 186, 72);

  ctx.fillStyle = '#11223a';
  ctx.fillRect(258, 16, 236, 96);
  ctx.strokeStyle = '#2d72b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(258, 16, 236, 96);
  ctx.fillStyle = '#d6e9ff';
  ctx.font = '700 18px "Inter", Arial, sans-serif';
  ctx.fillText('HYUNDAI TUCSON', 376, 56);
  ctx.fillStyle = '#4ad2ff';
  ctx.font = '600 14px "Inter", Arial, sans-serif';
  ctx.fillText('SMARTDRIVE READY', 376, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared mathematical automotive body-surface sculpting deformation (Blender-grade continuous curvature):
 * Applies unified plan-view nose/tail rounding, convex door belly, shoulder tumblehome, and hood/roof crown
 * so every body panel, fender, and the hinged driver door meet with flush automotive curves.
 */
function sculptTucsonSurface(
  geo: THREE.BufferGeometry,
  xOffset = 0,
  zOffset = 0,
  options?: {
    applyCrown?: boolean;
    crownStrength?: number;
    crownMinY?: number;
    applyTumblehome?: boolean;
    tumblehomeScale?: number;
    hoodCreases?: boolean;
    sideCrease?: boolean;
  }
) {
  const pos = geo.attributes.position;
  const applyCrown = options?.applyCrown ?? false;
  const crownStrength = options?.crownStrength ?? 0.042;
  const crownMinY = options?.crownMinY ?? 0.88;
  const applyTumblehome = options?.applyTumblehome ?? true;
  const tumblehomeScale = options?.tumblehomeScale ?? 1.0;
  const hoodCreases = options?.hoodCreases ?? false;
  const sideCrease = options?.sideCrease ?? false;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const wx = vx + xOffset;
    const wz = vz + zOffset;
    const absX = Math.abs(wx);
    const signX = wx === 0 ? 0 : Math.sign(wx);
    const xWeight = Math.min(absX / 0.86, 1.0);

    // 1. Silky continuous plan-view aerodynamic nose & rear corner wraparound curvature
    const noseT = THREE.MathUtils.clamp((wz - 1.15) / 1.15, 0, 1);
    const tailT = THREE.MathUtils.clamp((-1.22 - wz) / 1.04, 0, 1);
    const planTaper = -(0.165 * noseT * noseT * (1.15 - 0.15 * noseT) + 0.135 * tailT * tailT);

    // 2. Smooth continuous stamped-steel body belly curvature (zero bumpy lumps or sharp ridges!)
    const bellyH = THREE.MathUtils.clamp((vy - 0.30) / 0.80, 0, 1);
    const doorBelly = 0.044 * Math.sin(bellyH * Math.PI);
    const subtleHaunch =
      sideCrease && absX > 0.65 && vy > 0.42 && vy < 1.06
        ? 0.008 * Math.sin(bellyH * Math.PI) * Math.cos(THREE.MathUtils.clamp(wz / 2.2, -1, 1) * Math.PI * 0.5)
        : 0;

    // 3. Fluid continuous SUV greenhouse tumblehome curving smoothly from mid-door up to roof
    let tumble = 0;
    if (applyTumblehome && vy > 0.76) {
      const th = THREE.MathUtils.clamp((vy - 0.76) / 0.92, 0, 1);
      tumble = -0.175 * (th * th * (1.25 - 0.25 * th)) * tumblehomeScale;
    }

    const deltaX = signX * xWeight * (planTaper + doorBelly + subtleHaunch + tumble);

    // 4. Smooth continuous cross-sectional sheet-metal crown across hood & roof (zero blocky ridges)
    let deltaY = 0;
    if (applyCrown && vy > crownMinY) {
      const xNorm = THREE.MathUtils.clamp(absX / 0.90, 0, 1);
      const yFade = THREE.MathUtils.clamp((vy - crownMinY) / 0.24, 0, 1);
      const smoothDome = Math.cos(xNorm * Math.PI * 0.5);
      deltaY = crownStrength * smoothDome * smoothDome * yFade;

      if (hoodCreases && wz > 1.02 && wz < 2.14) {
        const zFade = Math.sin(THREE.MathUtils.clamp((wz - 1.02) / 1.12, 0, 1) * Math.PI);
        deltaY += 0.008 * smoothDome * zFade * yFade;
      }
    }

    // 5. Graceful curved wraparound bow on front bumper, hood nose & rear tailgate
    let deltaZ = 0;
    if (wz > 1.75) {
      const xNorm = THREE.MathUtils.clamp(absX / 0.90, 0, 1);
      const frontFade = THREE.MathUtils.clamp((wz - 1.75) / 0.50, 0, 1);
      deltaZ = -0.095 * xNorm * xNorm * frontFade;
    } else if (wz < -1.75) {
      const xNorm = THREE.MathUtils.clamp(absX / 0.90, 0, 1);
      const rearFade = THREE.MathUtils.clamp((-1.75 - wz) / 0.48, 0, 1);
      deltaZ = 0.088 * xNorm * xNorm * rearFade;
    }

    pos.setXYZ(i, vx + deltaX, vy + deltaY, vz + deltaZ);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sleek, thin stamped-sheet-metal 3D geometries for the Pure-White 2024/2025 Hyundai Tucson SUV
 * with smooth curved continuous body contours (no thick stacked boxy blocks!).
 */
function buildTucsonGeometries() {
  // 1. Sleek curved unibody lower chassis & nose/tail inner skin (rounded continuous flow)
  const hoodAndChassisShape = new THREE.Shape();
  hoodAndChassisShape.moveTo(-1.98, 0.30);
  hoodAndChassisShape.lineTo(1.92, 0.30);
  hoodAndChassisShape.bezierCurveTo(2.09, 0.36, 2.13, 0.64, 2.09, 0.89);
  hoodAndChassisShape.bezierCurveTo(1.94, 1.00, 1.48, 1.045, 0.88, 1.062);
  hoodAndChassisShape.lineTo(0.82, 0.44);
  hoodAndChassisShape.lineTo(-1.32, 0.44);
  hoodAndChassisShape.lineTo(-1.46, 1.11);
  hoodAndChassisShape.bezierCurveTo(-1.78, 1.14, -1.98, 1.09, -2.06, 1.01);
  hoodAndChassisShape.bezierCurveTo(-2.13, 0.89, -2.13, 0.56, -2.05, 0.35);
  hoodAndChassisShape.closePath();

  const lowerBodyGeo = new THREE.ExtrudeGeometry(hoodAndChassisShape, {
    steps: 12,
    depth: 1.50,
    bevelEnabled: true,
    bevelThickness: 0.145,
    bevelSize: 0.082,
    bevelSegments: 10,
    curveSegments: 36
  });
  lowerBodyGeo.translate(0, 0, -0.75);
  lowerBodyGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(lowerBodyGeo, 0, 0, { applyCrown: true, crownStrength: 0.052, crownMinY: 0.82 });

  // 2. Razor-thin smoothly curved sheet-metal Hood Skin (flush continuous automotive sheet metal)
  const hoodClamshellShape = new THREE.Shape();
  hoodClamshellShape.moveTo(0.90, 1.062);
  hoodClamshellShape.bezierCurveTo(1.50, 1.048, 1.98, 0.998, 2.14, 0.908);
  hoodClamshellShape.lineTo(2.125, 0.894);
  hoodClamshellShape.bezierCurveTo(1.96, 0.984, 1.49, 1.032, 0.90, 1.046);
  hoodClamshellShape.closePath();

  const hoodDomeGeo = new THREE.ExtrudeGeometry(hoodClamshellShape, {
    steps: 12,
    depth: 1.48,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.014,
    bevelSegments: 8,
    curveSegments: 32
  });
  hoodDomeGeo.translate(0, 0, -0.74);
  hoodDomeGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(hoodDomeGeo, 0, 0, {
    applyCrown: true,
    crownStrength: 0.044,
    crownMinY: 0.84,
    hoodCreases: true
  });

  // 3. Thin Stamped-Steel Continuous Right-Side Body Skin (passenger side -X) — smooth curved sheet metal
  const rightSideBodyShape = new THREE.Shape();
  rightSideBodyShape.moveTo(-2.02, 0.34);
  rightSideBodyShape.lineTo(1.98, 0.34);
  rightSideBodyShape.bezierCurveTo(2.09, 0.48, 2.10, 0.72, 2.06, 0.895);
  rightSideBodyShape.bezierCurveTo(1.72, 1.025, 1.16, 1.058, 0.68, 1.072);
  rightSideBodyShape.bezierCurveTo(-0.20, 1.102, -1.20, 1.142, -1.78, 1.238);
  rightSideBodyShape.bezierCurveTo(-1.94, 1.192, -2.05, 1.08, -2.09, 0.96);
  rightSideBodyShape.bezierCurveTo(-2.11, 0.71, -2.08, 0.46, -2.02, 0.34);
  rightSideBodyShape.closePath();

  const rightSideGeo = new THREE.ExtrudeGeometry(rightSideBodyShape, {
    steps: 4,
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.018,
    bevelSegments: 8,
    curveSegments: 32
  });
  rightSideGeo.translate(0, 0, -0.014);
  rightSideGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(rightSideGeo, -0.865, 0, { sideCrease: true });

  // 4. Thin Stamped-Steel Left-Front Fender (driver side +X, z = +0.62..+2.09)
  const leftFrontFenderShape = new THREE.Shape();
  leftFrontFenderShape.moveTo(0.62, 0.34);
  leftFrontFenderShape.lineTo(1.98, 0.34);
  leftFrontFenderShape.bezierCurveTo(2.09, 0.48, 2.10, 0.72, 2.06, 0.895);
  leftFrontFenderShape.bezierCurveTo(1.72, 1.025, 1.16, 1.058, 0.62, 1.074);
  leftFrontFenderShape.closePath();

  const leftFrontFenderGeo = new THREE.ExtrudeGeometry(leftFrontFenderShape, {
    steps: 4,
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.018,
    bevelSegments: 8,
    curveSegments: 30
  });
  leftFrontFenderGeo.translate(0, 0, -0.014);
  leftFrontFenderGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(leftFrontFenderGeo, 0.865, 0, { sideCrease: true });

  // 5. Thin Stamped-Steel Left-Rear Door & Quarter Skin (driver side +X, z = -2.09..-0.40)
  const leftRearSideShape = new THREE.Shape();
  leftRearSideShape.moveTo(-2.02, 0.34);
  leftRearSideShape.lineTo(-0.40, 0.34);
  leftRearSideShape.lineTo(-0.40, 1.102);
  leftRearSideShape.bezierCurveTo(-1.05, 1.132, -1.48, 1.18, -1.78, 1.238);
  leftRearSideShape.bezierCurveTo(-1.94, 1.192, -2.05, 1.08, -2.09, 0.96);
  leftRearSideShape.bezierCurveTo(-2.11, 0.71, -2.08, 0.46, -2.02, 0.34);
  leftRearSideShape.closePath();

  const leftRearSideGeo = new THREE.ExtrudeGeometry(leftRearSideShape, {
    steps: 4,
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.018,
    bevelSegments: 8,
    curveSegments: 30
  });
  leftRearSideGeo.translate(0, 0, -0.014);
  leftRearSideGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(leftRearSideGeo, 0.865, 0, { sideCrease: true });

  // 6. Thin Curved Articulated Driver Door Skin (flush with fender & rear quarter!)
  const driverDoorShape = new THREE.Shape();
  driverDoorShape.moveTo(-1.01, 0.34);
  driverDoorShape.lineTo(0.0, 0.34);
  driverDoorShape.lineTo(0.0, 1.074);
  driverDoorShape.lineTo(-1.01, 1.102);
  driverDoorShape.closePath();

  const driverDoorGeo = new THREE.ExtrudeGeometry(driverDoorShape, {
    steps: 4,
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.020,
    bevelSize: 0.014,
    bevelSegments: 8,
    curveSegments: 24
  });
  driverDoorGeo.translate(0, 0, -0.013);
  driverDoorGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(driverDoorGeo, 0.865, 0.62, { sideCrease: true });

  // 7. Sleek Curved Pearl-White SUV Roof Canopy WITH 4-Rounded-Corner Panoramic Sunroof Aperture
  const roofUpperCurve = new THREE.CubicBezierCurve(
    new THREE.Vector2(-1.80, 1.535),
    new THREE.Vector2(-1.32, 1.652),
    new THREE.Vector2(-0.22, 1.678),
    new THREE.Vector2(0.28, 1.594)
  );
  const evalRoofArchY = (zVal: number): number => {
    const zClamped = THREE.MathUtils.clamp(zVal, -1.80, 0.28);
    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 14; iter++) {
      const mid = (lo + hi) * 0.5;
      const pt = roofUpperCurve.getPoint(mid);
      if (pt.x < zClamped) lo = mid;
      else hi = mid;
    }
    return roofUpperCurve.getPoint((lo + hi) * 0.5).y;
  };
  const evalRoofCrownY = (xVal: number): number => {
    const xNorm = THREE.MathUtils.clamp(Math.abs(xVal) / 0.90, 0, 1);
    const smoothDome = Math.cos(xNorm * Math.PI * 0.5);
    return 0.042 * smoothDome * smoothDome;
  };
  const buildRoundedRectContour = (
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    radius: number,
    segStraight = 14,
    segCorner = 10
  ): THREE.Vector2[] => {
    const r = Math.min(radius, (maxX - minX) * 0.45, (maxY - minY) * 0.45);
    const pts: THREE.Vector2[] = [];
    const pushLine = (x0: number, y0: number, x1: number, y1: number, steps: number) => {
      for (let i = 1; i <= steps; i++) {
        const u = i / steps;
        pts.push(new THREE.Vector2(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u));
      }
    };
    const pushArc = (cx: number, cy: number, a0: number, a1: number, steps: number) => {
      for (let i = 1; i <= steps; i++) {
        const a = a0 + ((a1 - a0) * i) / steps;
        pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
      }
    };
    // Start CCW from bottom-left tangent
    pts.push(new THREE.Vector2(minX + r, minY));
    pushLine(minX + r, minY, maxX - r, minY, Math.max(6, Math.round(segStraight * 0.7)));
    pushArc(maxX - r, minY + r, -Math.PI / 2, 0, segCorner);
    pushLine(maxX, minY + r, maxX, maxY - r, segStraight);
    pushArc(maxX - r, maxY - r, 0, Math.PI / 2, segCorner);
    pushLine(maxX - r, maxY, minX + r, maxY, Math.max(6, Math.round(segStraight * 0.7)));
    pushArc(minX + r, maxY - r, Math.PI / 2, Math.PI, segCorner);
    pushLine(minX, maxY - r, minX, minY + r, segStraight);
    pushArc(minX + r, minY + r, Math.PI, Math.PI * 1.5, segCorner);
    return pts;
  };
  const bendPlanGeoToTucsonRoof = (geo: THREE.BufferGeometry, yOffset = 0) => {
    // Rotate XY extrusion (+Z depth) into XZ plan (+Y thickness) where shapeY = -z maps to +vz
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const roofY = evalRoofArchY(vz) + evalRoofCrownY(vx);
      pos.setXYZ(i, vx, roofY + vy + yOffset, vz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  };

  // 7a. Pearl-white outer roof sheet metal frame with 4-rounded-corner panoramic sunroof cutout
  // Note: shapeY = -z, so z ∈ [-1.79, +0.28] => shapeY ∈ [-0.28, +1.79]
  const roofPlanOuter = new THREE.Shape(buildRoundedRectContour(-0.635, 0.635, -0.28, 1.79, 0.06, 16, 8));
  const sunroofCutoutPts = buildRoundedRectContour(-0.526, 0.526, -0.215, 1.18, 0.148, 14, 12).reverse();
  roofPlanOuter.holes.push(new THREE.Path(sunroofCutoutPts));
  const roofGeo = new THREE.ExtrudeGeometry(roofPlanOuter, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 12
  });
  roofGeo.translate(0, 0, -0.011);
  bendPlanGeoToTucsonRoof(roofGeo, -0.002);

  // 7b. Gloss-black 4-rounded-corner panoramic sunroof outer & inner bezel trim
  const sunroofFrameShape = new THREE.Shape(
    buildRoundedRectContour(-0.540, 0.540, -0.228, 1.194, 0.156, 14, 12)
  );
  const sunroofInnerHolePts = buildRoundedRectContour(-0.492, 0.492, -0.184, 1.148, 0.124, 14, 12).reverse();
  sunroofFrameShape.holes.push(new THREE.Path(sunroofInnerHolePts));
  const sunroofFrameGeo = new THREE.ExtrudeGeometry(sunroofFrameShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 12
  });
  sunroofFrameGeo.translate(0, 0, -0.018);
  bendPlanGeoToTucsonRoof(sunroofFrameGeo, -0.008);

  // 7c. Slim curved gloss-black panoramic sunroof crossbar separating front & rear glass behind driver
  const sunroofMullionGeo = new THREE.BoxGeometry(1.00, 0.018, 0.038, 16, 1, 2);
  {
    const mp = sunroofMullionGeo.attributes.position;
    for (let i = 0; i < mp.count; i++) {
      const mx = mp.getX(i);
      const my = mp.getY(i);
      const mz = mp.getZ(i) - 0.56;
      const ry = evalRoofArchY(mz) + evalRoofCrownY(mx) - 0.006;
      mp.setXYZ(i, mx, ry + my, mz);
    }
    mp.needsUpdate = true;
    sunroofMullionGeo.computeVertexNormals();
  }

  // 7d. Charcoal-grey interior headliner WITH matching 4-rounded-corner sunroof opening (never blocks view!)
  const headlinerOuter = new THREE.Shape(buildRoundedRectContour(-0.620, 0.620, -0.265, 1.73, 0.06, 14, 8));
  const headlinerHolePts = buildRoundedRectContour(-0.498, 0.498, -0.190, 1.154, 0.128, 14, 12).reverse();
  headlinerOuter.holes.push(new THREE.Path(headlinerHolePts));
  const roofHeadlinerGeo = new THREE.ExtrudeGeometry(headlinerOuter, {
    depth: 0.022,
    bevelEnabled: false,
    curveSegments: 10
  });
  roofHeadlinerGeo.translate(0, 0, -0.011);
  bendPlanGeoToTucsonRoof(roofHeadlinerGeo, -0.028);

  // 7e. Smoothly curved 4-rounded-corner panoramic sunroof glass panel (exact circular-corner grid!)
  const sunroofGlassGeo = new THREE.PlaneGeometry(1, 1, 22, 28);
  {
    const gp = sunroofGlassGeo.attributes.position;
    const halfW = 0.504;
    const halfL = 0.676; // spans z ∈ [-1.158, +0.194] centered at -0.482
    const centerZ = -0.482;
    const cornerR = 0.130;
    const innerX = halfW - cornerR;
    const innerZ = halfL - cornerR;
    for (let i = 0; i < gp.count; i++) {
      const u = gp.getX(i) * 2; // [-1, 1]
      const v = gp.getY(i) * 2; // [-1, 1]
      let gx = u * halfW;
      let gzLocal = v * halfL;
      const ax = Math.abs(gx);
      const az = Math.abs(gzLocal);
      if (ax > innerX && az > innerZ) {
        let dx = ax - innerX;
        let dz = az - innerZ;
        const m = Math.max(dx, dz);
        const d = Math.hypot(dx, dz);
        if (d > 1e-5) {
          dx *= m / d;
          dz *= m / d;
        }
        gx = Math.sign(gx) * (innerX + dx);
        gzLocal = Math.sign(gzLocal) * (innerZ + dz);
      }
      const gz = centerZ + gzLocal;
      const gy = evalRoofArchY(gz) + evalRoofCrownY(gx) + 0.002;
      gp.setXYZ(i, gx, gy, gz);
    }
    gp.needsUpdate = true;
    sunroofGlassGeo.computeVertexNormals();
  }

  // 8. Slim Flowing Curved Pearl-White Window Arch & Pillars (seamless curved frame!)
  const whiteDloArchShape = new THREE.Shape();
  whiteDloArchShape.moveTo(0.84, 1.062);
  whiteDloArchShape.bezierCurveTo(0.66, 1.312, 0.47, 1.522, 0.28, 1.590);
  whiteDloArchShape.bezierCurveTo(-0.22, 1.662, -1.14, 1.648, -1.75, 1.520);
  whiteDloArchShape.bezierCurveTo(-1.89, 1.430, -1.99, 1.295, -2.025, 1.168);
  whiteDloArchShape.lineTo(-1.80, 1.236);
  whiteDloArchShape.bezierCurveTo(-1.68, 1.328, -1.56, 1.428, -1.46, 1.478);
  whiteDloArchShape.bezierCurveTo(-1.04, 1.585, -0.24, 1.608, 0.25, 1.538);
  whiteDloArchShape.bezierCurveTo(0.44, 1.468, 0.615, 1.265, 0.775, 1.062);
  whiteDloArchShape.closePath();

  const whiteDloArchLeftGeo = new THREE.ExtrudeGeometry(whiteDloArchShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.007,
    bevelSegments: 6,
    curveSegments: 30
  });
  whiteDloArchLeftGeo.translate(0, 0, -0.011);
  whiteDloArchLeftGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(whiteDloArchLeftGeo, 0.818, 0, { tumblehomeScale: 0.94 });

  const whiteDloArchRightGeo = new THREE.ExtrudeGeometry(whiteDloArchShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.007,
    bevelSegments: 6,
    curveSegments: 30
  });
  whiteDloArchRightGeo.translate(0, 0, -0.011);
  whiteDloArchRightGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(whiteDloArchRightGeo, -0.818, 0, { tumblehomeScale: 0.94 });

  // 9. Slim Brushed Metallic Silver Rear D-Pillar Garnish
  const chromeTrimShape = new THREE.Shape();
  chromeTrimShape.moveTo(-1.08, 1.632);
  chromeTrimShape.bezierCurveTo(-1.34, 1.612, -1.56, 1.568, -1.73, 1.518);
  chromeTrimShape.lineTo(-1.975, 1.255);
  chromeTrimShape.lineTo(-1.77, 1.236);
  chromeTrimShape.lineTo(-1.54, 1.460);
  chromeTrimShape.bezierCurveTo(-1.38, 1.520, -1.22, 1.562, -1.08, 1.590);
  chromeTrimShape.closePath();

  const chromeDloLeftGeo = new THREE.ExtrudeGeometry(chromeTrimShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 4,
    curveSegments: 24
  });
  chromeDloLeftGeo.translate(0, 0, -0.006);
  chromeDloLeftGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(chromeDloLeftGeo, 0.835, 0, { tumblehomeScale: 0.94 });

  const chromeDloRightGeo = new THREE.ExtrudeGeometry(chromeTrimShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 4,
    curveSegments: 24
  });
  chromeDloRightGeo.translate(0, 0, -0.006);
  chromeDloRightGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(chromeDloRightGeo, -0.835, 0, { tumblehomeScale: 0.94 });

  // 10. Slim Flush Curved Roof Rails
  const roofRailShape = new THREE.Shape();
  roofRailShape.moveTo(-1.60, 1.584);
  roofRailShape.bezierCurveTo(-1.12, 1.678, -0.20, 1.702, 0.27, 1.624);
  roofRailShape.lineTo(0.23, 1.604);
  roofRailShape.bezierCurveTo(-0.20, 1.676, -1.10, 1.654, -1.56, 1.562);
  roofRailShape.closePath();

  const roofRailGeo = new THREE.ExtrudeGeometry(roofRailShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 4,
    curveSegments: 24
  });
  roofRailGeo.translate(0, 0, -0.012);
  roofRailGeo.rotateY(-Math.PI / 2);

  // 11. Sleek Aerodynamic Thin Curved Rear Spoiler
  const spoilerShape = new THREE.Shape();
  spoilerShape.moveTo(-1.90, 1.520);
  spoilerShape.bezierCurveTo(-1.83, 1.542, -1.75, 1.552, -1.67, 1.550);
  spoilerShape.lineTo(-1.69, 1.526);
  spoilerShape.bezierCurveTo(-1.77, 1.524, -1.84, 1.516, -1.90, 1.508);
  spoilerShape.closePath();

  const spoilerGeo = new THREE.ExtrudeGeometry(spoilerShape, {
    steps: 6,
    depth: 1.28,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.008,
    bevelSegments: 4,
    curveSegments: 22
  });
  spoilerGeo.translate(0, 0, -0.64);
  spoilerGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(spoilerGeo, 0, 0, {
    applyCrown: true,
    crownStrength: 0.036,
    crownMinY: 1.44,
    applyTumblehome: false
  });

  // 12. Smooth Rounded Curved Wheel-Arch Trim (softly contoured, zero blocky corners!)
  const archOuter = new THREE.Shape();
  archOuter.moveTo(-0.46, 0.0);
  archOuter.bezierCurveTo(-0.46, 0.30, -0.26, 0.455, 0.0, 0.455);
  archOuter.bezierCurveTo(0.26, 0.455, 0.46, 0.30, 0.46, 0.0);
  archOuter.lineTo(0.39, 0.0);
  archOuter.bezierCurveTo(0.39, 0.25, 0.22, 0.388, 0.0, 0.388);
  archOuter.bezierCurveTo(-0.22, 0.388, -0.39, 0.25, -0.39, 0.0);
  archOuter.closePath();

  const wheelArchGeo = new THREE.ExtrudeGeometry(archOuter, {
    depth: 0.072,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 3
  });
  wheelArchGeo.translate(0, 0, -0.036);
  wheelArchGeo.rotateY(-Math.PI / 2);

  // 13. EXACT CONTOURED SIDE GLASS PANES + CURVED B-PILLARS + CURVED WINDSHIELD & REAR GLASS
  //     Every glass pane is derived strictly INSIDE whiteDloArchShape and transformed with the
  //     exact same sculptTucsonSurface() tumblehome so NOTHING ever pokes outside the window frames!
  const makeFrontSideGlassShape = (zShift: number) => {
    const s = new THREE.Shape();
    s.moveTo(0.765 - zShift, 1.075);
    s.bezierCurveTo(0.61 - zShift, 1.26, 0.44 - zShift, 1.46, 0.255 - zShift, 1.535);
    s.bezierCurveTo(0.04 - zShift, 1.575, -0.18 - zShift, 1.592, -0.385 - zShift, 1.592);
    s.lineTo(-0.385 - zShift, 1.075);
    s.closePath();
    return s;
  };

  const frontSideGlassRightGeo = new THREE.ExtrudeGeometry(makeFrontSideGlassShape(0), {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 22
  });
  frontSideGlassRightGeo.translate(0, 0, -0.006);
  frontSideGlassRightGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(frontSideGlassRightGeo, -0.80, 0, { tumblehomeScale: 0.92 });

  const driverDoorGlassGeo = new THREE.ExtrudeGeometry(makeFrontSideGlassShape(0.62), {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 22
  });
  driverDoorGlassGeo.translate(0, 0, -0.006);
  driverDoorGlassGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(driverDoorGlassGeo, 0.80, 0.62, { tumblehomeScale: 0.92 });

  // Slim curved inner driver-door window frame matching the exact A-pillar & roof arch curve
  const driverDoorFrameShape = new THREE.Shape();
  driverDoorFrameShape.moveTo(0.79 - 0.62, 1.075);
  driverDoorFrameShape.bezierCurveTo(0.63 - 0.62, 1.27, 0.46 - 0.62, 1.47, 0.265 - 0.62, 1.55);
  driverDoorFrameShape.bezierCurveTo(0.05 - 0.62, 1.595, -0.18 - 0.62, 1.61, -0.37 - 0.62, 1.61);
  driverDoorFrameShape.lineTo(-0.37 - 0.62, 1.575);
  driverDoorFrameShape.bezierCurveTo(-0.18 - 0.62, 1.575, 0.04 - 0.62, 1.56, 0.245 - 0.62, 1.52);
  driverDoorFrameShape.bezierCurveTo(0.43 - 0.62, 1.445, 0.60 - 0.62, 1.25, 0.75 - 0.62, 1.075);
  driverDoorFrameShape.closePath();

  const driverDoorUpperFrameGeo = new THREE.ExtrudeGeometry(driverDoorFrameShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 22
  });
  driverDoorUpperFrameGeo.translate(0, 0, -0.012);
  driverDoorUpperFrameGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(driverDoorUpperFrameGeo, 0.80, 0.62, { tumblehomeScale: 0.92 });

  const rearSideGlassShape = new THREE.Shape();
  rearSideGlassShape.moveTo(-0.415, 1.095);
  rearSideGlassShape.lineTo(-0.415, 1.592);
  rearSideGlassShape.bezierCurveTo(-0.78, 1.592, -1.16, 1.555, -1.495, 1.480);
  rearSideGlassShape.bezierCurveTo(-1.60, 1.425, -1.72, 1.325, -1.795, 1.238);
  rearSideGlassShape.bezierCurveTo(-1.44, 1.175, -1.00, 1.125, -0.415, 1.095);
  rearSideGlassShape.closePath();

  const rearSideGlassLeftGeo = new THREE.ExtrudeGeometry(rearSideGlassShape, {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 22
  });
  rearSideGlassLeftGeo.translate(0, 0, -0.006);
  rearSideGlassLeftGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(rearSideGlassLeftGeo, 0.80, 0, { tumblehomeScale: 0.92 });

  const rearSideGlassRightGeo = new THREE.ExtrudeGeometry(rearSideGlassShape, {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 22
  });
  rearSideGlassRightGeo.translate(0, 0, -0.006);
  rearSideGlassRightGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(rearSideGlassRightGeo, -0.80, 0, { tumblehomeScale: 0.92 });

  // Slim Thin Pearl-White Vertical B-Pillar Divider conforming cleanly to the window tumblehome
  const bPillarShape = new THREE.Shape();
  bPillarShape.moveTo(-0.428, 1.080);
  bPillarShape.lineTo(-0.428, 1.594);
  bPillarShape.lineTo(-0.372, 1.594);
  bPillarShape.lineTo(-0.372, 1.080);
  bPillarShape.closePath();

  const bPillarLeftGeo = new THREE.ExtrudeGeometry(bPillarShape, {
    depth: 0.020,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2
  });
  bPillarLeftGeo.translate(0, 0, -0.010);
  bPillarLeftGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(bPillarLeftGeo, 0.804, 0, { tumblehomeScale: 0.92 });

  const bPillarRightGeo = new THREE.ExtrudeGeometry(bPillarShape, {
    depth: 0.020,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2
  });
  bPillarRightGeo.translate(0, 0, -0.010);
  bPillarRightGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(bPillarRightGeo, -0.804, 0, { tumblehomeScale: 0.92 });

  // Slim Curved Brushed-Silver C-Pillar Divider separating rear door glass & rear quarter window!
  const cPillarShape = new THREE.Shape();
  cPillarShape.moveTo(-1.320, 1.158);
  cPillarShape.lineTo(-1.174, 1.545);
  cPillarShape.lineTo(-1.136, 1.552);
  cPillarShape.lineTo(-1.284, 1.148);
  cPillarShape.closePath();

  const cPillarLeftGeo = new THREE.ExtrudeGeometry(cPillarShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2
  });
  cPillarLeftGeo.translate(0, 0, -0.009);
  cPillarLeftGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(cPillarLeftGeo, 0.804, 0, { tumblehomeScale: 0.92 });

  const cPillarRightGeo = new THREE.ExtrudeGeometry(cPillarShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2
  });
  cPillarRightGeo.translate(0, 0, -0.009);
  cPillarRightGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(cPillarRightGeo, -0.804, 0, { tumblehomeScale: 0.92 });

  // Curved Tapered Raked Front Windshield (fits flush between both curved white A-pillars & roof header!)
  const windshieldGlassGeo = new THREE.PlaneGeometry(1, 1, 20, 12);
  {
    const p = windshieldGlassGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2; // -1..+1 across width
      const v = p.getY(i) + 0.5; // 0 (bottom cowl) -> 1 (top roof header)
      const halfW = THREE.MathUtils.lerp(0.755, 0.630, v);
      const x = u * halfW;
      const bowZ = THREE.MathUtils.lerp(0.062, 0.044, v) * (1 - u * u);
      const crownY = THREE.MathUtils.lerp(0.012, 0.036, v) * (1 - u * u);
      const y = THREE.MathUtils.lerp(1.068, 1.565, v) + crownY;
      const z = THREE.MathUtils.lerp(0.855, 0.305, v) + bowZ;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
    windshieldGlassGeo.computeVertexNormals();
  }

  // Curved Tapered Rear Tailgate Glass (fits flush inside curved white D-pillars & spoiler)
  const rearGlassGeo = new THREE.PlaneGeometry(1, 1, 18, 10);
  {
    const p = rearGlassGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2;
      const v = p.getY(i) + 0.5;
      const halfW = THREE.MathUtils.lerp(0.685, 0.610, v);
      const x = u * halfW;
      const bowZ = -THREE.MathUtils.lerp(0.050, 0.038, v) * (1 - u * u);
      const crownY = THREE.MathUtils.lerp(0.010, 0.028, v) * (1 - u * u);
      const y = THREE.MathUtils.lerp(1.075, 1.505, v) + crownY;
      const z = THREE.MathUtils.lerp(-2.135, -1.845, v) + bowZ;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
    rearGlassGeo.computeVertexNormals();
  }

  // 14. Extruded Horizontal Diamond / Rhombus ("hình quả trám ngang") Front Grille Lattice Cell
  const diamondOuter = new THREE.Shape();
  diamondOuter.moveTo(0, 0.033);
  diamondOuter.lineTo(0.074, 0);
  diamondOuter.lineTo(0, -0.033);
  diamondOuter.lineTo(-0.074, 0);
  diamondOuter.closePath();

  const diamondHole = new THREE.Path();
  diamondHole.moveTo(0, 0.020);
  diamondHole.lineTo(0.048, 0);
  diamondHole.lineTo(0, -0.020);
  diamondHole.lineTo(-0.048, 0);
  diamondHole.closePath();
  diamondOuter.holes.push(diamondHole);

  const frontDiamondCellGeo = new THREE.ExtrudeGeometry(diamondOuter, {
    depth: 0.013,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 2
  });
  frontDiamondCellGeo.translate(0, 0, -0.0065);

  // 14b. Smooth Rounded Contour-Hugging Curved Bars (front bumper slats, intake, grille, rear bumper & taillights!)
  const buildRoundedCurvedBarGeo = (
    w: number,
    h: number,
    d: number,
    zArcCoeff: number,
    bevelR = 0.008,
    segsX = 32
  ) => {
    const r = Math.min(bevelR, h * 0.42, d * 0.42);
    const hy = Math.max(0.002, h * 0.5 - r);
    const hz = Math.max(0.002, d * 0.5 - r);
    const cross = new THREE.Shape();
    cross.moveTo(-hz + r, -hy);
    cross.lineTo(hz - r, -hy);
    cross.quadraticCurveTo(hz, -hy, hz, -hy + r);
    cross.lineTo(hz, hy - r);
    cross.quadraticCurveTo(hz, hy, hz - r, hy);
    cross.lineTo(-hz + r, hy);
    cross.quadraticCurveTo(-hz, hy, -hz, hy - r);
    cross.lineTo(-hz, -hy + r);
    cross.quadraticCurveTo(-hz, -hy, -hz + r, -hy);
    cross.closePath();

    const g = new THREE.ExtrudeGeometry(cross, {
      steps: segsX,
      depth: w,
      bevelEnabled: true,
      bevelThickness: Math.min(r * 1.15, w * 0.06),
      bevelSize: Math.min(r * 0.65, h * 0.32),
      bevelSegments: 3,
      curveSegments: 8
    });
    // Extrude runs along +Z (0..w), cross section is in X (=original Z) and Y (=original Y).
    // Center along Z then rotateY(+PI/2) so length maps to X (-w/2..+w/2) and depth maps to Z!
    g.translate(0, 0, -w * 0.5);
    g.rotateY(Math.PI / 2);

    const p = g.attributes.position;
    const halfW = Math.max(0.05, w * 0.5);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const u = Math.min(1, Math.abs(x) / halfW);
      // Smoothly hug nose/tail parabolic contour + gently tuck outer tips inward so nothing sticks out square
      const arcZ = zArcCoeff * x * x + (zArcCoeff < 0 ? -0.028 : 0.028) * Math.pow(u, 4);
      const endSoftY = y * (1 - 0.08 * Math.pow(u, 4));
      p.setXYZ(i, x, endSoftY, z + arcZ);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  };

  const frontGrilleBackingGeo = buildRoundedCurvedBarGeo(1.48, 0.35, 0.068, -0.092, 0.018, 32);
  const frontGrilleTrimGeo = buildRoundedCurvedBarGeo(1.50, 0.022, 0.034, -0.092, 0.008, 32);
  const frontLowerIntakeGeo = buildRoundedCurvedBarGeo(1.44, 0.20, 0.096, -0.102, 0.022, 32);
  const frontBumperSlatGeo = buildRoundedCurvedBarGeo(1.22, 0.018, 0.020, -0.104, 0.007, 32);

  // 14c. Single Continuous Curved Rounded Full-Width Rear Taillight Bar hugging rear tailgate curve
  const rearLightBarHousingGeo = buildRoundedCurvedBarGeo(1.66, 0.050, 0.056, 0.092, 0.014, 34);
  const rearLightBarLensGeo = buildRoundedCurvedBarGeo(1.62, 0.026, 0.022, 0.092, 0.008, 34);

  // 14d. Curved Rounded Rear Bumper, Rear Diffuser & Reverse Lamp Housings hugging rear contour
  const rearBumperGeo = buildRoundedCurvedBarGeo(1.66, 0.27, 0.115, 0.096, 0.028, 34);
  const rearDiffuserGeo = buildRoundedCurvedBarGeo(1.42, 0.132, 0.068, 0.098, 0.020, 32);
  const rearDiffuserWingGeo = buildRoundedCurvedBarGeo(0.20, 0.102, 0.058, 0.085, 0.018, 12);
  const rearReflectorGeo = buildRoundedCurvedBarGeo(0.21, 0.028, 0.018, 0.085, 0.007, 12);
  const rearReverseLampGeo = buildRoundedCurvedBarGeo(0.19, 0.032, 0.018, 0.085, 0.007, 12);

  // 15. Sculpted Rounded Rear Taillight Twin Symmetrically Inward-Leaning Fang Claws (hugging tailgate curve!)
  const outerFangShape = new THREE.Shape();
  outerFangShape.moveTo(-0.048, 0.084);
  outerFangShape.quadraticCurveTo(0.036, 0.090, 0.110, 0.080);
  outerFangShape.bezierCurveTo(0.092, -0.012, 0.044, -0.080, -0.042, -0.116);
  outerFangShape.bezierCurveTo(-0.070, -0.082, -0.066, 0.008, -0.048, 0.084);
  outerFangShape.closePath();

  const outerRearFangGeo = new THREE.ExtrudeGeometry(outerFangShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.008,
    bevelSegments: 4,
    curveSegments: 18
  });
  outerRearFangGeo.translate(0, 0, -0.016);

  const innerFangShape = new THREE.Shape();
  innerFangShape.moveTo(-0.032, 0.084);
  innerFangShape.quadraticCurveTo(0.028, 0.088, 0.082, 0.080);
  innerFangShape.bezierCurveTo(0.055, 0.010, 0.010, -0.068, -0.036, -0.110);
  innerFangShape.quadraticCurveTo(-0.066, -0.086, -0.060, -0.030);
  innerFangShape.quadraticCurveTo(-0.052, 0.035, -0.032, 0.084);
  innerFangShape.closePath();

  const innerRearFangGeo = new THREE.ExtrudeGeometry(innerFangShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.008,
    bevelSegments: 4,
    curveSegments: 16
  });
  innerRearFangGeo.translate(0, 0, -0.016);

  // 16. Sculpted Curved Luxury Pavilion Overhead Cantilever Arch Geometry (replaces bare steel beams!)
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

  // 17. Sculpted Curved Satin-Silver Front Skid Plate with upturned outer wings (exact blueprint match!)
  const frontSkidShape = new THREE.Shape();
  frontSkidShape.moveTo(-0.78, -0.036);
  frontSkidShape.lineTo(0.78, -0.036);
  frontSkidShape.lineTo(0.81, 0.064);
  frontSkidShape.lineTo(0.68, 0.072);
  frontSkidShape.lineTo(0.58, 0.032);
  frontSkidShape.lineTo(-0.58, 0.032);
  frontSkidShape.lineTo(-0.68, 0.072);
  frontSkidShape.lineTo(-0.81, 0.064);
  frontSkidShape.closePath();
  const frontSkidGeo = new THREE.ExtrudeGeometry(frontSkidShape, {
    steps: 4,
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 3
  });
  frontSkidGeo.translate(0, 0, -0.06);
  {
    const p = frontSkidGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      p.setZ(i, z - 0.15 * (x / 0.80) * (x / 0.80));
    }
    p.needsUpdate = true;
    frontSkidGeo.computeVertexNormals();
  }

  // 18. Smoothly Rounded & Beveled Cabin Seat Cushion / Backrest / Bolster / Headrest Geometries
  const makeRoundedSeatBlock = (w: number, h: number, d: number, r: number) => {
    const hw = Math.max(0.01, w * 0.5 - r);
    const hh = Math.max(0.01, h * 0.5 - r);
    const bevelT = Math.min(r * 0.65, d * 0.34);
    const bevelS = Math.min(r * 0.58, Math.min(w, h) * 0.24);
    const coreD = Math.max(0.012, d - bevelT * 2);
    const cr = Math.max(0.008, r - bevelS);

    const shape = new THREE.Shape();
    shape.moveTo(-hw + cr, -hh);
    shape.lineTo(hw - cr, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
    shape.lineTo(hw, hh - cr);
    shape.quadraticCurveTo(hw, hh, hw - cr, hh);
    shape.lineTo(-hw + cr, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
    shape.lineTo(-hw, -hh + cr);
    shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
    shape.closePath();

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: coreD,
      bevelEnabled: true,
      bevelThickness: bevelT,
      bevelSize: bevelS,
      bevelSegments: 4,
      curveSegments: 10
    });
    g.translate(0, 0, -coreD * 0.5);
    g.computeVertexNormals();
    return g;
  };

  const frontSeatBaseGeo = makeRoundedSeatBlock(0.45, 0.11, 0.49, 0.044);
  const frontThighBolsterGeo = makeRoundedSeatBlock(0.082, 0.095, 0.45, 0.032);
  const frontSeatBackGeo = makeRoundedSeatBlock(0.43, 0.57, 0.11, 0.048);
  const frontSeatBolsterGeo = makeRoundedSeatBlock(0.082, 0.47, 0.115, 0.034);
  const seatHeadrestGeo = makeRoundedSeatBlock(0.24, 0.175, 0.105, 0.044);
  const rearBenchBaseGeo = makeRoundedSeatBlock(1.38, 0.14, 0.48, 0.052);
  const rearBenchBackGeo = makeRoundedSeatBlock(1.36, 0.56, 0.12, 0.052);
  const rearHeadrestGeo = makeRoundedSeatBlock(0.24, 0.16, 0.095, 0.040);

  return {
    lowerBodyGeo,
    hoodDomeGeo,
    rightSideGeo,
    leftFrontFenderGeo,
    leftRearSideGeo,
    driverDoorGeo,
    roofGeo,
    sunroofFrameGeo,
    sunroofMullionGeo,
    roofHeadlinerGeo,
    sunroofGlassGeo,
    whiteDloArchLeftGeo,
    whiteDloArchRightGeo,
    chromeDloLeftGeo,
    chromeDloRightGeo,
    roofRailGeo,
    spoilerGeo,
    wheelArchGeo,
    frontSideGlassRightGeo,
    driverDoorGlassGeo,
    driverDoorUpperFrameGeo,
    rearSideGlassLeftGeo,
    rearSideGlassRightGeo,
    bPillarLeftGeo,
    bPillarRightGeo,
    cPillarLeftGeo,
    cPillarRightGeo,
    windshieldGlassGeo,
    rearGlassGeo,
    frontDiamondCellGeo,
    frontGrilleBackingGeo,
    frontGrilleTrimGeo,
    frontLowerIntakeGeo,
    frontBumperSlatGeo,
    rearLightBarHousingGeo,
    rearLightBarLensGeo,
    rearBumperGeo,
    rearDiffuserGeo,
    rearDiffuserWingGeo,
    rearReflectorGeo,
    rearReverseLampGeo,
    outerRearFangGeo,
    innerRearFangGeo,
    canopyArchGeo,
    frontSkidGeo,
    frontSeatBaseGeo,
    frontThighBolsterGeo,
    frontSeatBackGeo,
    frontSeatBolsterGeo,
    seatHeadrestGeo,
    rearBenchBaseGeo,
    rearBenchBackGeo,
    rearHeadrestGeo
  };
}

let cachedPetalRimGeo: THREE.ExtrudeGeometry | null = null;
function getPetalRimGeometry(): THREE.ExtrudeGeometry {
  if (cachedPetalRimGeo) return cachedPetalRimGeo;
  const rimOuter = new THREE.Shape();
  rimOuter.absarc(0, 0, 0.252, 0, Math.PI * 2, false);

  // 5 sculpted flower-petal cutouts punched cleanly through the alloy wheel face!
  const petalCount = 5;
  for (let i = 0; i < petalCount; i++) {
    const baseAngle = (i / petalCount) * Math.PI * 2;
    const hole = new THREE.Path();
    const rInner = 0.078;
    const rMid = 0.168;
    const rOuter = 0.224;
    const halfSpread = 0.34;
    const tipSpread = 0.24;

    const p0x = Math.cos(baseAngle) * rInner;
    const p0y = Math.sin(baseAngle) * rInner;
    const p1x = Math.cos(baseAngle - halfSpread) * rMid;
    const p1y = Math.sin(baseAngle - halfSpread) * rMid;
    const p2x = Math.cos(baseAngle - tipSpread) * rOuter;
    const p2y = Math.sin(baseAngle - tipSpread) * rOuter;
    const p3x = Math.cos(baseAngle) * (rOuter + 0.008);
    const p3y = Math.sin(baseAngle) * (rOuter + 0.008);
    const p4x = Math.cos(baseAngle + tipSpread) * rOuter;
    const p4y = Math.sin(baseAngle + tipSpread) * rOuter;
    const p5x = Math.cos(baseAngle + halfSpread) * rMid;
    const p5y = Math.sin(baseAngle + halfSpread) * rMid;

    hole.moveTo(p0x, p0y);
    hole.bezierCurveTo(p1x, p1y, p2x, p2y, p3x, p3y);
    hole.bezierCurveTo(p4x, p4y, p5x, p5y, p0x, p0y);
    hole.closePath();
    rimOuter.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(rimOuter, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 20
  });
  geo.translate(0, 0, -0.011);
  geo.computeVertexNormals();
  cachedPetalRimGeo = geo;
  return geo;
}

/**
 * Reusable 3D 5-petal pierced diamond-cut Hyundai Tucson alloy wheel with dim inner view
 * of the recessed dark barrel, ventilated brake rotor disc & brake caliper through the petal holes!
 */
function TucsonWheelMesh({
  alloyTex: _alloyTex,
  isLeftSide
}: {
  alloyTex: THREE.CanvasTexture;
  isLeftSide: boolean;
}) {
  const petalRimGeo = useMemo(getPetalRimGeometry, []);
  const s = isLeftSide ? 1 : -1;

  return (
    <group>
      {/* Tire carcass */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.36, 0.258, 32]} />
        <meshStandardMaterial color="#181a1f" roughness={0.86} metalness={0.05} />
      </mesh>
      {/* Rounded outer tire sidewall */}
      <mesh position={[s * 0.112, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.295, 0.066, 12, 28]} />
        <meshStandardMaterial color="#1d2026" roughness={0.82} metalness={0.06} />
      </mesh>
      {/* Recessed dark inner wheel barrel (creates deep dim interior behind petal openings) */}
      <mesh position={[s * 0.045, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.244, 0.244, 0.165, 28, 1, true]} />
        <meshStandardMaterial color="#11141a" roughness={0.78} metalness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[s * -0.035, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.238, 0.238, 0.014, 24]} />
        <meshStandardMaterial color="#0d1015" roughness={0.88} metalness={0.22} />
      </mesh>
      {/* Dimly visible ventilated brake rotor disc & center hat behind petal cutouts */}
      <mesh position={[s * 0.042, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.184, 0.184, 0.022, 24]} />
        <meshStandardMaterial color="#4a515d" roughness={0.56} metalness={0.62} />
      </mesh>
      <mesh position={[s * 0.060, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.088, 0.095, 0.026, 18]} />
        <meshStandardMaterial color="#2c313b" roughness={0.62} metalness={0.55} />
      </mesh>
      {/* Dim recessed metallic brake caliper visible through the upper-rear petal openings */}
      <mesh position={[s * 0.066, 0.065, -0.125]} rotation={[0.45, 0, 0]}>
        <boxGeometry args={[0.046, 0.115, 0.072]} />
        <meshStandardMaterial color="#343b47" roughness={0.48} metalness={0.68} />
      </mesh>
      {/* Bright diamond-cut outer alloy rim lip */}
      <mesh position={[s * 0.132, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.252, 0.013, 12, 32]} />
        <meshStandardMaterial color="#eef3fa" roughness={0.18} metalness={0.76} />
      </mesh>
      {/* 3D Pierced 5-Petal Alloy Wheel Face (true open petal holes showing dim interior!) */}
      <mesh
        geometry={petalRimGeo}
        position={[s * 0.122, 0, 0]}
        rotation={[0, isLeftSide ? Math.PI / 2 : -Math.PI / 2, 0]}
      >
        <meshStandardMaterial color="#dce3ee" roughness={0.20} metalness={0.78} />
      </mesh>
      {/* Sculpted dark-gunmetal secondary accent ring + center hub cap + 5 chrome lug nuts */}
      <mesh position={[s * 0.135, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.046, 0.052, 0.016, 20]} />
        <meshStandardMaterial color="#181c24" roughness={0.28} metalness={0.78} />
      </mesh>
      <mesh position={[s * 0.144, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.038, 0.004, 8, 20]} />
        <meshStandardMaterial color="#eef3fa" roughness={0.18} metalness={0.86} />
      </mesh>
      {[0, 1, 2, 3, 4].map((li) => {
        const a = (li / 5) * Math.PI * 2 + Math.PI / 5;
        return (
          <mesh
            key={`lug-${li}`}
            position={[s * 0.134, Math.sin(a) * 0.062, Math.cos(a) * 0.062]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.0085, 0.0085, 0.014, 8]} />
            <meshStandardMaterial color="#b9c3d1" roughness={0.24} metalness={0.85} />
          </mesh>
        );
      })}
    </group>
  );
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

  const alloyTex = useMemo(createTucsonAlloyWheelTexture, []);
  const plateTex = useMemo(createTucsonPlateTexture, []);
  const dentTex = useMemo(createCarDentTexture, []);
  const dashTex = useMemo(createTucsonDashboardTexture, []);
  const headlightFunnelTex = useMemo(createHeadlightFunnelTexture, []);
  const headlightWallSpotTex = useMemo(createHeadlightWallSpotTexture, []);
  const bannerTex = useMemo(
    () => createShowroomTaglineTexture('THE NEW HYUNDAI TUCSON', '1.6 TURBO HTRAC  ·  SENSUOUS SPORTINESS', true),
    []
  );
  const apronTex = useMemo(
    () => createShowroomTaglineTexture('HYUNDAI FLAGSHIP PAVILION', 'ALL-NEW TUCSON PRESTIGE EDITION', false),
    []
  );
  const leftSpecTex = useMemo(() => createTucsonSpecCardTexture('left'), []);
  const rightSpecTex = useMemo(() => createTucsonSpecCardTexture('right'), []);
  const geos = useMemo(buildTucsonGeometries, []);

  // Shared emissive lamp materials for blazing white headlights/DRLs & vivid ruby-red fang taillights
  const lampMats = useMemo(() => {
    const drl = new THREE.MeshStandardMaterial({
      color: '#f7fbff',
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.18,
      roughness: 0.12,
      toneMapped: false
    });
    const headlight = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: new THREE.Color('#f4faff'),
      emissiveIntensity: 0.10,
      roughness: 0.08,
      toneMapped: false
    });
    const taillight = new THREE.MeshStandardMaterial({
      color: '#ff1a24',
      emissive: new THREE.Color('#ff111d'),
      emissiveIntensity: 0.20,
      roughness: 0.12,
      toneMapped: false
    });
    const reverse = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: new THREE.Color('#fff6e0'),
      emissiveIntensity: 0.06,
      roughness: 0.16,
      toneMapped: false
    });
    return { drl, headlight, taillight, reverse };
  }, []);

  useEffect(() => {
    return () => {
      logoTex.dispose();
      badgeTex.dispose();
      rearPosterTex.dispose();
      frontPosterTex.dispose();
      alloyTex.dispose();
      plateTex.dispose();
      dentTex.dispose();
      dashTex.dispose();
      headlightFunnelTex.dispose();
      headlightWallSpotTex.dispose();
      bannerTex.dispose();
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
    alloyTex,
    plateTex,
    dentTex,
    dashTex,
    headlightFunnelTex,
    headlightWallSpotTex,
    bannerTex,
    apronTex,
    leftSpecTex,
    rightSpecTex,
    geos,
    lampMats
  ]);

  const vehicleRootRef = useRef<THREE.Group | null>(null);
  const chassisRef = useRef<THREE.Group | null>(null);
  const driverDoorRef = useRef<THREE.Group | null>(null);
  const steeringWheelRef = useRef<THREE.Group | null>(null);
  const gasPedalRef = useRef<THREE.Mesh | null>(null);

  const steerFLRef = useRef<THREE.Group | null>(null);
  const steerFRRef = useRef<THREE.Group | null>(null);
  const spinFLRef = useRef<THREE.Group | null>(null);
  const spinFRRef = useRef<THREE.Group | null>(null);
  const spinRLRef = useRef<THREE.Group | null>(null);
  const spinRRRef = useRef<THREE.Group | null>(null);

  const dashMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const headBeamGroupRef = useRef<THREE.Group | null>(null);
  const leftBeamMeshRef = useRef<THREE.Mesh | null>(null);
  const rightBeamMeshRef = useRef<THREE.Mesh | null>(null);
  const wallSpotLeftRef = useRef<THREE.Mesh | null>(null);
  const wallSpotRightRef = useRef<THREE.Mesh | null>(null);
  const wallSpotLeftMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const wallSpotRightMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const frontPointLightRef = useRef<THREE.PointLight | null>(null);
  const rearPointLightRef = useRef<THREE.PointLight | null>(null);

  const frontBumperRef = useRef<THREE.Group | null>(null);
  const rearBumperRef = useRef<THREE.Group | null>(null);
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
    if (chassisRef.current) {
      const idleVibe = engineOn ? Math.sin(t * 48) * 0.0012 : 0;
      const shakeX = liveCarState.impactShake > 0 ? Math.sin(t * 92) * liveCarState.impactShake * 0.25 : 0;
      chassisRef.current.position.set(shakeX, liveCarState.chassisLift + idleVibe, 0);
      chassisRef.current.rotation.set(liveCarState.chassisPitch, 0, liveCarState.chassisRoll);
    }

    if (driverDoorRef.current) {
      driverDoorRef.current.rotation.y = -liveCarState.doorOpenProgress * 1.16;
    }
    if (steeringWheelRef.current) {
      steeringWheelRef.current.rotation.z = liveCarState.steeringWheelAngle;
    }
    if (gasPedalRef.current) {
      gasPedalRef.current.rotation.x = -0.34 - liveCarState.gasPedal * 0.32;
    }

    if (steerFLRef.current) steerFLRef.current.rotation.y = liveCarState.steerAngle;
    if (steerFRRef.current) steerFRRef.current.rotation.y = liveCarState.steerAngle;
    if (spinFLRef.current) spinFLRef.current.rotation.x = liveCarState.wheelSpin;
    if (spinFRRef.current) spinFRRef.current.rotation.x = liveCarState.wheelSpin;
    if (spinRLRef.current) spinRLRef.current.rotation.x = liveCarState.wheelSpin;
    if (spinRRRef.current) spinRRRef.current.rotation.x = liveCarState.wheelSpin;

    // Front headlights & DRL wings are ALWAYS brightly lit whenever the engine is started!
    lampMats.drl.emissiveIntensity = engineOn ? 4.8 : 0.18;
    lampMats.headlight.emissiveIntensity = engineOn ? 6.2 : 0.10;
    const brakingFlare = liveCarState.brakePedal > 0.3 ? 1.5 : 0;
    lampMats.taillight.emissiveIntensity = engineOn ? 3.8 + brakingFlare : 0.20;
    lampMats.reverse.emissiveIntensity = engineOn && revPressed ? 3.2 : 0.06;
    if (dashMatRef.current) {
      dashMatRef.current.emissiveIntensity = engineOn ? 1.15 : 0.04;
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
    const fMax = Math.max(d.frontLeft, d.frontCenter, d.frontRight);
    const rMax = Math.max(d.rearLeft, d.rearCenter, d.rearRight);
    // Keep front/rear grille & light assemblies proudly outside the white body shell even after bumps
    // (never scale Z around origin, which previously sank z=±2.20 lights deep inside the nose/tail!)
    if (frontBumperRef.current) {
      frontBumperRef.current.position.z = -fMax * 0.008;
      frontBumperRef.current.rotation.y = (d.frontRight - d.frontLeft) * 0.012;
      frontBumperRef.current.rotation.x = 0;
      frontBumperRef.current.scale.set(1, 1, 1);
    }
    if (rearBumperRef.current) {
      rearBumperRef.current.position.z = rMax * 0.008;
      rearBumperRef.current.rotation.y = (d.rearLeft - d.rearRight) * 0.012;
      rearBumperRef.current.rotation.x = 0;
      rearBumperRef.current.scale.set(1, 1, 1);
    }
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

  // Pure Pearl-White Automotive Metallic Clearcoat Paint (matching attached white Hyundai Tucson photos!)
  const pearlWhiteProps = {
    color: '#f8f9fc',
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMap: env,
    envMapIntensity: 1.15
  };
  const claddingBlackProps = {
    color: '#181b21',
    roughness: 0.66,
    metalness: 0.10,
    envMap: env,
    envMapIntensity: 0.30
  };
  const glossBlackTrimProps = {
    color: '#0d1015',
    roughness: 0.12,
    metalness: 0.26,
    clearcoat: 0.96,
    clearcoatRoughness: 0.06,
    envMap: env,
    envMapIntensity: 1.05
  };
  const darkChromeProps = {
    color: '#252b35',
    roughness: 0.18,
    metalness: 0.90,
    envMap: env,
    envMapIntensity: 1.25
  };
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
  const cabinLeatherProps = {
    color: '#171a20',
    roughness: 0.78,
    metalness: 0.03,
    envMap: env,
    envMapIntensity: 0.22
  };
  // Matte Charcoal-Grey Leather & Soft-Touch Headliner trim for cabin walls, ceiling & pillars
  const interiorMetalGreyProps = {
    color: '#3f4550',
    roughness: 0.84,
    metalness: 0.03,
    envMap: env,
    envMapIntensity: 0.24
  };
  // Matte Black Automotive Rubber weatherstripping & inner window/pillar seal
  const interiorRubberBlackProps = {
    color: '#14171d',
    roughness: 0.88,
    metalness: 0.02,
    envMap: env,
    envMapIntensity: 0.18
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
          2. BLENDER-SCULPTED DRIVABLE PURE-WHITE 2024/2025 HYUNDAI TUCSON SUV
          ===================================================================== */}
      <group
        ref={vehicleRootRef}
        name="hyundaiTucsonVehicle"
        position={[TUCSON_DIMS.homeX, TUCSON_DIMS.homeY, TUCSON_DIMS.homeZ]}
        rotation={[0, TUCSON_DIMS.homeYaw, 0]}
      >
        {/* Suspended & Tilting Sculpted Body Shell Group */}
        <group ref={chassisRef}>
          {/* --- A. SCULPTED CURVED PURE-WHITE BODY SHELL, DOMED HOOD, WHITE ROOF & CURVED WINDOW ARCHES --- */}
          <mesh geometry={geos.lowerBodyGeo} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>

          {/* Contoured Clamshell Domed Hood (twin power-dome ridges baked cleanly into hoodDomeGeo, zero sticks!) */}
          <mesh geometry={geos.hoodDomeGeo} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          <mesh position={[0, 1.078, 0.96]}>
            <boxGeometry args={[1.42, 0.028, 0.12]} />
            <meshStandardMaterial {...claddingBlackProps} />
          </mesh>

          {/* Dark Inner Wheel-Well Liners (prevents see-through gaps behind wheels at all camera angles!) */}
          {[
            [0.74, 0.46, 1.36],
            [-0.74, 0.46, 1.36],
            [0.74, 0.46, -1.36],
            [-0.74, 0.46, -1.36]
          ].map(([wx, wy, wz], idx) => (
            <mesh key={`well-${idx}`} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.42, 0.42, 0.24, 20, 1, false, 0, Math.PI]} />
              <meshStandardMaterial color="#101216" roughness={0.92} side={THREE.DoubleSide} />
            </mesh>
          ))}

          {/* Right side continuous curved body panel (passenger side -X, smooth sculpted Z-crease baked in!) */}
          <mesh geometry={geos.rightSideGeo} position={[-0.84, 0, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          {/* Left side split curved body panels (front fender + rear quarter leaving Driver Door opening clear!) */}
          <mesh geometry={geos.leftFrontFenderGeo} position={[0.84, 0, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          <mesh geometry={geos.leftRearSideGeo} position={[0.84, 0, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>

          {/* Flush square fuel filler cap recess on left rear quarter */}
          <mesh position={[0.910, 0.94, -1.38]}>
            <boxGeometry args={[0.008, 0.162, 0.198]} />
            <meshStandardMaterial color="#c4ccd6" roughness={0.38} />
          </mesh>
          <mesh position={[0.913, 0.94, -1.38]}>
            <boxGeometry args={[0.006, 0.152, 0.188]} />
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>

          {/* SLEEK THIN PURE-WHITE SUV ROOF CANOPY + 4-ROUNDED-CORNER PANORAMIC SUNROOF + Roof Rails */}
          <mesh geometry={geos.roofGeo} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          {/* Gloss-black 4-rounded-corner panoramic sunroof perimeter bezel & slim center mullion */}
          <mesh geometry={geos.sunroofFrameGeo} castShadow receiveShadow>
            <meshPhysicalMaterial {...glossBlackTrimProps} />
          </mesh>
          <mesh geometry={geos.sunroofMullionGeo}>
            <meshPhysicalMaterial {...glossBlackTrimProps} />
          </mesh>
          {/* Ultra-clear lightly tinted curved 4-rounded-corner panoramic sunroof glass (driver clearly visible from above!) */}
          <mesh geometry={geos.sunroofGlassGeo} renderOrder={4}>
            <meshPhysicalMaterial
              color="#c8e4f6"
              transparent
              opacity={0.17}
              roughness={0.07}
              metalness={0.12}
              clearcoat={1.0}
              clearcoatRoughness={0.04}
              depthWrite={false}
              side={THREE.DoubleSide}
              envMap={env}
              envMapIntensity={0.85}
            />
          </mesh>
          {([-0.56, 0.56] as const).map((rx) => (
            <mesh key={`roof-rail-${rx}`} geometry={geos.roofRailGeo} position={[rx, 0, 0]} castShadow>
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
          ))}
          <mesh position={[0, 1.705, -1.36]} rotation={[0.34, 0, 0]}>
            <coneGeometry args={[0.036, 0.12, 6]} />
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          <mesh geometry={geos.spoilerGeo} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          <mesh position={[0, 1.513, -1.922]} material={lampMats.taillight}>
            <boxGeometry args={[0.38, 0.016, 0.014]} />
          </mesh>

          {/* THIN CRISP PEARL-WHITE DOOR WINDOW FRAME ARCHES + METALLIC SILVER REAR QUARTER D-PILLAR TRIM (NO BLACK!) */}
          <mesh geometry={geos.whiteDloArchLeftGeo} position={[0.80, 0, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          <mesh geometry={geos.whiteDloArchRightGeo} position={[-0.80, 0, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          <mesh geometry={geos.chromeDloLeftGeo} position={[0.832, 0, 0]}>
            <meshStandardMaterial {...satinSilverProps} />
          </mesh>
          <mesh geometry={geos.chromeDloRightGeo} position={[-0.832, 0, 0]}>
            <meshStandardMaterial {...satinSilverProps} />
          </mesh>

          {/* Thin Pearl-White B-Pillar & Metallic-Silver Rear C-Pillar Glass Dividers */}
          <mesh geometry={geos.bPillarLeftGeo} position={[0.804, 0, 0]}>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          <mesh geometry={geos.bPillarRightGeo} position={[-0.804, 0, 0]}>
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          <mesh geometry={geos.cPillarLeftGeo} position={[0.804, 0, 0]}>
            <meshStandardMaterial {...satinSilverProps} />
          </mesh>
          <mesh geometry={geos.cPillarRightGeo} position={[-0.804, 0, 0]}>
            <meshStandardMaterial {...satinSilverProps} />
          </mesh>
          {/* Sleek silver stepped accent ridge on the metallic-silver rear D-pillar fin */}
          {([-1, 1] as const).map((side) => (
            <group key={`dpillar-step-${side}`}>
              <mesh position={[side * 0.785, 1.40, -1.73]} rotation={[0.72, side * -0.14, 0]}>
                <boxGeometry args={[0.014, 0.24, 0.014]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
            </group>
          ))}

          {/* Subtle Center ADAS Camera Sensor tucked flush inside top of windshield (ZERO roof overhang!) */}
          <mesh position={[0, 1.532, 0.375]} rotation={[-0.78, 0, 0]}>
            <boxGeometry args={[0.14, 0.085, 0.014]} />
            <meshStandardMaterial {...glossBlackTrimProps} />
          </mesh>

          {/* CURVED TAPERED LIGHTLY FROSTED FRONT WINDSHIELD (flush inside curved A-pillars, driver visible inside!) */}
          <mesh geometry={geos.windshieldGlassGeo}>
            <meshPhysicalMaterial
              color="#a9c5d8"
              transparent
              opacity={0.30}
              roughness={0.22}
              metalness={0.10}
              clearcoat={0.96}
              clearcoatRoughness={0.14}
              depthWrite={false}
              envMap={env}
              envMapIntensity={0.85}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Twin Detailed Grey Windshield Wipers at Windshield Cowl Base */}
          <group name="tucsonWindshieldWipers">
            {/* Driver-side grey wiper (pivot + arm + curved rubber blade) */}
            <group position={[0.04, 1.078, 0.902]}>
              <mesh rotation={[0.72, 0, 0]}>
                <cylinderGeometry args={[0.016, 0.020, 0.026, 12]} />
                <meshStandardMaterial color="#585f6b" roughness={0.48} metalness={0.35} />
              </mesh>
              <mesh position={[0.155, 0.022, -0.012]} rotation={[0.08, -0.08, 0.09]}>
                <boxGeometry args={[0.31, 0.013, 0.014]} />
                <meshStandardMaterial color="#737b88" roughness={0.40} metalness={0.45} />
              </mesh>
              <mesh position={[0.34, 0.036, -0.024]} rotation={[0.12, -0.14, 0.04]}>
                <boxGeometry args={[0.48, 0.016, 0.018]} />
                <meshStandardMaterial color="#676f7c" roughness={0.56} metalness={0.22} />
              </mesh>
            </group>
            {/* Passenger-side grey wiper (pivot + arm + curved rubber blade) */}
            <group position={[-0.50, 1.074, 0.878]}>
              <mesh rotation={[0.72, 0, 0]}>
                <cylinderGeometry args={[0.016, 0.020, 0.026, 12]} />
                <meshStandardMaterial color="#585f6b" roughness={0.48} metalness={0.35} />
              </mesh>
              <mesh position={[0.145, 0.020, 0.012]} rotation={[0.08, 0.09, 0.08]}>
                <boxGeometry args={[0.29, 0.013, 0.014]} />
                <meshStandardMaterial color="#737b88" roughness={0.40} metalness={0.45} />
              </mesh>
              <mesh position={[0.28, 0.030, 0.022]} rotation={[0.10, 0.07, 0.03]}>
                <boxGeometry args={[0.44, 0.016, 0.018]} />
                <meshStandardMaterial color="#676f7c" roughness={0.56} metalness={0.22} />
              </mesh>
            </group>
          </group>

          {/* EXACT FLUSH CONTOURED LIGHTLY FROSTED SIDE GLASS PANES (100% flush inside curved white arches!) */}
          <mesh geometry={geos.frontSideGlassRightGeo} position={[-0.80, 0, 0]}>
            <meshPhysicalMaterial
              color="#a4c0d4"
              transparent
              opacity={0.32}
              roughness={0.22}
              metalness={0.10}
              clearcoat={0.95}
              clearcoatRoughness={0.14}
              depthWrite={false}
              envMap={env}
              envMapIntensity={0.85}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={geos.rearSideGlassRightGeo} position={[-0.80, 0, 0]}>
            <meshPhysicalMaterial
              color="#6f8799"
              transparent
              opacity={0.38}
              roughness={0.24}
              metalness={0.12}
              clearcoat={0.95}
              clearcoatRoughness={0.14}
              depthWrite={false}
              envMap={env}
              envMapIntensity={0.88}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={geos.rearSideGlassLeftGeo} position={[0.80, 0, 0]}>
            <meshPhysicalMaterial
              color="#6f8799"
              transparent
              opacity={0.38}
              roughness={0.24}
              metalness={0.12}
              clearcoat={0.95}
              clearcoatRoughness={0.14}
              depthWrite={false}
              envMap={env}
              envMapIntensity={0.88}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Aerodynamic Curved Right Passenger Wing Mirror (Pearl-White Curved Cap + Black Stalk + LED Signal) */}
          <group position={[-0.95, 1.13, 0.54]}>
            <mesh position={[0.045, -0.042, 0]} rotation={[0, 0, 0.34]}>
              <boxGeometry args={[0.09, 0.042, 0.058]} />
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh position={[0, 0.012, 0]} scale={[1.15, 0.56, 1.25]} castShadow>
              <sphereGeometry args={[0.078, 16, 14]} />
              <meshPhysicalMaterial {...pearlWhiteProps} />
            </mesh>
            <mesh position={[0, -0.022, 0]} scale={[1.08, 0.30, 1.18]}>
              <sphereGeometry args={[0.076, 14, 10]} />
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh position={[-0.01, -0.008, 0.090]} rotation={[0, -0.22, 0]}>
              <boxGeometry args={[0.13, 0.014, 0.012]} />
              <meshStandardMaterial color="#ffffff" emissive="#fff2d6" emissiveIntensity={0.65} />
            </mesh>
          </group>

          {/* Angular-Octagonal Matte-Black Wheel-Arch Cladding + Blueprint Vent Notches */}
          {[
            [0.90, 0.34, 1.36],
            [-0.90, 0.34, 1.36],
            [0.90, 0.34, -1.36],
            [-0.90, 0.34, -1.36]
          ].map(([ax, ay, az], idx) => (
            <group key={`arch-${idx}`} position={[ax, ay, az]}>
              <mesh geometry={geos.wheelArchGeo} castShadow>
                <meshStandardMaterial {...claddingBlackProps} />
              </mesh>
              {/* Subtle blueprint accent notch rib on upper rear bevel of wheel-arch cladding */}
              <mesh position={[ax > 0 ? 0.036 : -0.036, 0.31, az > 0 ? -0.35 : -0.35]} rotation={[0.78, 0, 0]}>
                <boxGeometry args={[0.012, 0.14, 0.018]} />
                <meshStandardMaterial color="#0b0d11" roughness={0.42} />
              </mesh>
            </group>
          ))}
          {([-0.905, 0.905] as const).map((rx) => (
            <group key={`rocker-${rx}`}>
              <mesh position={[rx, 0.30, 0]} castShadow>
                <boxGeometry args={[0.078, 0.135, 1.88]} />
                <meshStandardMaterial {...claddingBlackProps} />
              </mesh>
              <mesh position={[rx + (rx > 0 ? 0.041 : -0.041), 0.295, 0]}>
                <boxGeometry args={[0.012, 0.032, 1.72]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
            </group>
          ))}

          {/* Sculpted Curved Pearl-White Ergonomic Door Handles with Chrome Strip */}
          {[
            [-0.932, 0.94, 0.06],
            [-0.932, 0.95, -0.82],
            [0.932, 0.95, -0.82]
          ].map(([hx, hy, hz], idx) => (
            <group key={`handle-${idx}`} position={[hx, hy, hz]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <capsuleGeometry args={[0.018, 0.14, 6, 10]} />
                <meshPhysicalMaterial {...pearlWhiteProps} />
              </mesh>
              <mesh position={[hx > 0 ? 0.017 : -0.017, 0.008, 0]}>
                <boxGeometry args={[0.008, 0.009, 0.13]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
            </group>
          ))}

          {/* --- B. ARTICULATED HINGED CURVED DRIVER DOOR (Left-Front Door, +X, Swings Outward on "Mở"!) --- */}
          <group ref={driverDoorRef} position={[0.84, 0, 0.62]} name="tucsonDriverDoor">
            {/* Curved pure-white outer driver door skin (flush with curved fender & rear door, zero extra sticks!) */}
            <mesh geometry={geos.driverDoorGeo} castShadow receiveShadow>
              <meshPhysicalMaterial {...pearlWhiteProps} />
            </mesh>
            {/* Full Dark Rubber & Grey Leather Inner Driver Door Cladding positioned cleanly inboard of outer white bevel */}
            <mesh position={[-0.088, 0.76, -0.51]}>
              <boxGeometry args={[0.048, 0.76, 1.05]} />
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            {/* Soft-Touch Grey Leather Upper Door Bolster + Black Leather Lower Card */}
            <mesh position={[-0.106, 0.94, -0.51]}>
              <boxGeometry args={[0.026, 0.30, 0.98]} />
              <meshStandardMaterial {...interiorMetalGreyProps} />
            </mesh>
            <mesh position={[-0.108, 0.62, -0.51]}>
              <boxGeometry args={[0.028, 0.44, 0.96]} />
              <meshStandardMaterial {...cabinLeatherProps} />
            </mesh>
            <mesh position={[-0.123, 0.91, -0.50]}>
              <boxGeometry args={[0.012, 0.024, 0.88]} />
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            <mesh position={[-0.132, 0.69, -0.48]}>
              <boxGeometry args={[0.062, 0.064, 0.62]} />
              <meshStandardMaterial color="#252932" roughness={0.74} />
            </mesh>
            <mesh position={[-0.122, 0.52, -0.22]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.075, 0.075, 0.014, 16]} />
              <meshStandardMaterial color="#101218" roughness={0.55} metalness={0.42} />
            </mesh>
            {/* Sculpted Curved Driver Door Handle */}
            <mesh position={[0.092, 0.94, -0.78]} rotation={[Math.PI / 2, 0, 0]}>
              <capsuleGeometry args={[0.018, 0.14, 6, 10]} />
              <meshPhysicalMaterial {...pearlWhiteProps} />
            </mesh>
            <mesh position={[0.109, 0.948, -0.78]}>
              <boxGeometry args={[0.008, 0.009, 0.13]} />
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            {/* Aerodynamic Curved Pearl-White Driver Wing Mirror */}
            <group position={[0.11, 1.13, -0.08]}>
              <mesh position={[-0.045, -0.042, 0]} rotation={[0, 0, -0.34]}>
                <boxGeometry args={[0.09, 0.042, 0.058]} />
                <meshStandardMaterial {...glossBlackTrimProps} />
              </mesh>
              <mesh position={[0, 0.012, 0]} scale={[1.15, 0.56, 1.25]} castShadow>
                <sphereGeometry args={[0.078, 16, 14]} />
                <meshPhysicalMaterial {...pearlWhiteProps} />
              </mesh>
              <mesh position={[0, -0.022, 0]} scale={[1.08, 0.30, 1.18]}>
                <sphereGeometry args={[0.076, 14, 10]} />
                <meshStandardMaterial {...glossBlackTrimProps} />
              </mesh>
              <mesh position={[0.01, -0.008, 0.090]} rotation={[0, 0.22, 0]}>
                <boxGeometry args={[0.13, 0.014, 0.012]} />
                <meshStandardMaterial color="#ffffff" emissive="#fff2d6" emissiveIntensity={0.65} />
              </mesh>
            </group>
            {/* EXACT FLUSH CONTOURED LIGHTLY FROSTED DRIVER DOOR GLASS + CURVED UPPER WINDOW FRAME */}
            <mesh geometry={geos.driverDoorGlassGeo} position={[-0.04, 0, 0]}>
              <meshPhysicalMaterial
                color="#a4c0d4"
                transparent
                opacity={0.30}
                roughness={0.22}
                metalness={0.10}
                clearcoat={0.95}
                clearcoatRoughness={0.14}
                depthWrite={false}
                envMap={env}
                envMapIntensity={0.85}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh geometry={geos.driverDoorUpperFrameGeo} position={[-0.04, 0, 0]}>
              <meshPhysicalMaterial {...pearlWhiteProps} />
            </mesh>
            {/* Matte Black Rubber & Dark Grey Leather Inner Driver Window Arch Seal (completely hides outer white frame from inside) */}
            <mesh
              geometry={geos.driverDoorUpperFrameGeo}
              position={[-0.078, -0.006, 0]}
              scale={[1.15, 0.994, 0.994]}
            >
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
          </group>

          {/* --- C. CURVED PROUD WRAP-AROUND FRONT FASCIA (Contoured Black Diamond Grille, Parametric Wing DRLs & Dual Bi-LED Pods) --- */}
          <group ref={frontBumperRef} name="tucsonFrontAssembly">
            {/* Curved Proud Gloss-Black Front Grille Core Backing standing cleanly outside the white nose */}
            <mesh geometry={geos.frontGrilleBackingGeo} position={[0, 0.785, 2.196]} castShadow frustumCulled={false}>
              <meshStandardMaterial color="#0b0d11" roughness={0.44} metalness={0.42} />
            </mesh>

            {/* Continuous Curved Top & Bottom Gloss-Black Grille Surround Moldings */}
            <mesh geometry={geos.frontGrilleTrimGeo} position={[0, 0.962, 2.222]} frustumCulled={false}>
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh geometry={geos.frontGrilleTrimGeo} position={[0, 0.608, 2.222]} frustumCulled={false}>
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>

            {/* CURVED PROUD HORIZONTAL DIAMOND / RHOMBUS ("HÌNH QUẢ TRÁM NGANG") BLACK FRONT GRILLE */}
            {[
              { y: 0.895, cols: [-0.465, -0.332, -0.199, -0.066, 0.066, 0.199, 0.332, 0.465] },
              { y: 0.828, cols: [-0.40, -0.266, -0.133, 0, 0.133, 0.266, 0.40] },
              { y: 0.761, cols: [-0.43, -0.286, -0.143, 0, 0.143, 0.286, 0.43] },
              { y: 0.694, cols: [-0.365, -0.220, -0.074, 0.074, 0.220, 0.365] }
            ].map((row, rowIdx) =>
              row.cols.map((gx, colIdx) => {
                const arcZ = 2.236 - gx * gx * 0.085;
                const yaw = -gx * 0.22;
                return (
                  <mesh
                    key={`diam-u-${rowIdx}-${colIdx}`}
                    geometry={geos.frontDiamondCellGeo}
                    position={[gx, row.y, arcZ]}
                    rotation={[0.04, yaw, 0]}
                    frustumCulled={false}
                  >
                    <meshStandardMaterial
                      color={rowIdx % 2 === 0 ? '#151922' : '#202530'}
                      roughness={0.22}
                      metalness={0.78}
                      envMap={env}
                      envMapIntensity={1.05}
                    />
                  </mesh>
                );
              })
            )}

            {/* Central Sculpted 3D Dark-Satin Slanted Hyundai Oval 'H' Front Grille Emblem */}
            <group position={[0, 0.802, 2.252]}>
              <mesh position={[0, 0, -0.008]} scale={[1.38, 0.82, 0.22]}>
                <cylinderGeometry args={[0.082, 0.082, 0.018, 24]} />
                <meshStandardMaterial color="#0c0f14" roughness={0.30} metalness={0.55} />
              </mesh>
              <mesh scale={[1.38, 0.82, 0.32]}>
                <torusGeometry args={[0.084, 0.015, 12, 28]} />
                <meshStandardMaterial color="#8a95a6" roughness={0.18} metalness={0.92} envMap={env} />
              </mesh>
              <mesh position={[-0.034, 0, 0.002]} rotation={[0, 0, -0.32]}>
                <boxGeometry args={[0.021, 0.114, 0.016]} />
                <meshStandardMaterial color="#8a95a6" roughness={0.18} metalness={0.92} />
              </mesh>
              <mesh position={[0.034, 0, 0.002]} rotation={[0, 0, -0.32]}>
                <boxGeometry args={[0.021, 0.114, 0.016]} />
                <meshStandardMaterial color="#8a95a6" roughness={0.18} metalness={0.92} />
              </mesh>
              <mesh position={[0, 0.004, 0.002]} rotation={[0, 0, 0.28]}>
                <boxGeometry args={[0.080, 0.021, 0.016]} />
                <meshStandardMaterial color="#8a95a6" roughness={0.18} metalness={0.92} />
              </mesh>
            </group>

            {/* ACCURATE PROUD 2024/2025 FACELIFT HYUNDAI TUCSON PARAMETRIC WING DRLs + DUAL BI-LED PROJECTORS */}
            {([-1, 1] as const).map((side) => (
              <group key={`front-lights-${side}`}>
                {/* 1. Sleek Top Swept Eyebrow Parametric Jewel Wing protruding cleanly outside the nose */}
                {[
                  { x: 0.52, y: 0.896, w: 0.128, h: 0.044 },
                  { x: 0.645, y: 0.908, w: 0.122, h: 0.040 },
                  { x: 0.755, y: 0.920, w: 0.106, h: 0.034 }
                ].map((c, ci) => {
                  const cx = side * c.x;
                  const cz = 2.226 - cx * cx * 0.095;
                  const cellYaw = -cx * 0.28;
                  return (
                    <group key={`top-wing-${ci}`} position={[cx, c.y, cz]} rotation={[0.04, cellYaw, side * 0.07]}>
                      <mesh frustumCulled={false}>
                        <boxGeometry args={[c.w + 0.018, c.h + 0.014, 0.046]} />
                        <meshStandardMaterial {...glossBlackTrimProps} />
                      </mesh>
                      <mesh position={[0, 0, 0.024]} material={lampMats.drl} frustumCulled={false}>
                        <boxGeometry args={[c.w, c.h * 0.76, 0.014]} />
                      </mesh>
                    </group>
                  );
                })}

                {/* 2. Three Cascading Tapered Parametric Wing LED Jewels seamlessly protruding with the grille */}
                {[
                  { x: 0.59, y: 0.828, w: 0.170, h: 0.046 },
                  { x: 0.56, y: 0.761, w: 0.154, h: 0.044 },
                  { x: 0.525, y: 0.695, w: 0.132, h: 0.040 }
                ].map((tier, ti) => {
                  const sx = side * tier.x;
                  const sz = 2.228 - sx * sx * 0.092;
                  const yaw = -sx * 0.26;
                  return (
                    <group key={`wing-tier-${ti}`} position={[sx, tier.y, sz]} rotation={[0.04, yaw, side * 0.04]}>
                      <mesh frustumCulled={false}>
                        <boxGeometry args={[tier.w + 0.018, tier.h + 0.014, 0.046]} />
                        <meshStandardMaterial {...glossBlackTrimProps} />
                      </mesh>
                      <mesh position={[0, 0, 0.024]} material={lampMats.drl} frustumCulled={false}>
                        <boxGeometry args={[tier.w, tier.h * 0.76, 0.014]} />
                      </mesh>
                      <mesh position={[0, 0, 0.032]} frustumCulled={false}>
                        <boxGeometry args={[0.012, tier.h, 0.006]} />
                        <meshStandardMaterial {...darkChromeProps} />
                      </mesh>
                    </group>
                  );
                })}

                {/* 3. Sculpted Proud Gunmetal Air-Curtain Cheek Garnish & Stacked Dual Bi-LED Projectors */}
                <group position={[side * 0.655, 0.545, 2.178]} rotation={[0, side * -0.22, 0]}>
                  <mesh castShadow frustumCulled={false}>
                    <boxGeometry args={[0.236, 0.260, 0.106]} />
                    <meshStandardMaterial {...glossBlackTrimProps} />
                  </mesh>
                  <mesh position={[side * 0.06, -0.112, 0.048]} rotation={[0, 0, side * 0.48]}>
                    <boxGeometry args={[0.27, 0.058, 0.032]} />
                    <meshStandardMaterial color="#3c424d" roughness={0.28} metalness={0.78} envMap={env} />
                  </mesh>
                  <mesh position={[side * 0.120, 0.015, 0.044]} rotation={[0, 0, side * -0.18]}>
                    <boxGeometry args={[0.040, 0.23, 0.028]} />
                    <meshStandardMaterial color="#3c424d" roughness={0.28} metalness={0.78} envMap={env} />
                  </mesh>
                  {([0.052, -0.044] as const).map((py, pIdx) => (
                    <group key={`proj-${pIdx}`} position={[0, py, 0.056]}>
                      <mesh frustumCulled={false}>
                        <boxGeometry args={[0.146, 0.072, 0.016]} />
                        <meshStandardMaterial {...satinSilverProps} />
                      </mesh>
                      <mesh position={[0, 0, 0.009]} material={lampMats.headlight} frustumCulled={false}>
                        <boxGeometry args={[0.126, 0.054, 0.014]} />
                      </mesh>
                      <mesh position={[0, 0, 0.016]} rotation={[Math.PI / 2, 0, 0]} material={lampMats.headlight} frustumCulled={false}>
                        <cylinderGeometry args={[0.025, 0.027, 0.016, 16]} />
                      </mesh>
                    </group>
                  ))}
                  <mesh position={[0, 0.004, 0.075]}>
                    <planeGeometry args={[0.186, 0.210]} />
                    <meshPhysicalMaterial
                      color="#eef6ff"
                      transparent
                      opacity={0.16}
                      roughness={0.05}
                      clearcoat={1.0}
                      depthWrite={false}
                    />
                  </mesh>
                </group>
              </group>
            ))}

            {/* Dynamic Front Headlight Illumination Light (always bright whenever engine is running) */}
            <pointLight
              ref={frontPointLightRef}
              position={[0, 0.78, 3.00]}
              color="#eef6ff"
              intensity={0}
              distance={9.5}
              decay={1.6}
            />

            {/* 2 Long, Soft, Airily Translucent Funnel Headlight Cones:
                rotation.x = -PI/2 + 0.025 puts narrow bright radiusTop (0.095) AT THE HEADLIGHT LENS (z=2.24)
                and expands wide soft radiusBottom (1.42) FORWARD along +Z! */}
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

            {/* Curved Rounded Lower Black Air Intake + 3 Contour-Hugging Horizontal Slats + ADAS Radar + Silver Skid Plate */}
            <mesh geometry={geos.frontLowerIntakeGeo} position={[0, 0.415, 2.182]} castShadow>
              <meshStandardMaterial color="#0e1014" roughness={0.62} metalness={0.22} />
            </mesh>
            {([0.464, 0.415, 0.366] as const).map((sy, si) => (
              <mesh key={`low-slat-${si}`} geometry={geos.frontBumperSlatGeo} position={[0, sy, 2.226]}>
                <meshStandardMaterial color="#202530" roughness={0.34} metalness={0.62} />
              </mesh>
            ))}
            <mesh position={[0.29, 0.415, 2.225]} rotation={[0, -0.09, 0]}>
              <boxGeometry args={[0.15, 0.10, 0.014]} />
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh geometry={geos.frontSkidGeo} position={[0, 0.30, 2.202]} castShadow>
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            <mesh position={[0, 0.545, 2.238]}>
              <planeGeometry args={[0.42, 0.12]} />
              <meshStandardMaterial map={plateTex} roughness={0.32} />
            </mesh>

            {/* Localized Front Crumple/Dent Decals */}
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
          </group>

          {/* --- D. CURVED PROUD WRAP-AROUND REAR FASCIA (Full-Width Ruby LED Bar + Accurate Twin Separated Sculpted Fangs) --- */}
          <group ref={rearBumperRef} name="tucsonRearAssembly">
            {/* Curved Tapered Lightly Smoked Rear Tailgate Glass (fits flush inside curved white D-pillars!) */}
            <mesh geometry={geos.rearGlassGeo}>
              <meshPhysicalMaterial
                color="#4d6070"
                transparent
                opacity={0.44}
                roughness={0.22}
                metalness={0.14}
                clearcoat={0.96}
                clearcoatRoughness={0.12}
                depthWrite={false}
                envMap={env}
                envMapIntensity={0.90}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Silver 3D Hyundai Oval H Emblem embedded cleanly in lower rear glass */}
            <group position={[0, 1.155, -2.126]} rotation={[0.42, Math.PI, 0]}>
              <mesh scale={[1.38, 0.82, 0.35]}>
                <torusGeometry args={[0.070, 0.013, 12, 24]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
              <mesh position={[-0.028, 0, 0]} rotation={[0, 0, -0.32]}>
                <boxGeometry args={[0.017, 0.092, 0.014]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
              <mesh position={[0.028, 0, 0]} rotation={[0, 0, -0.32]}>
                <boxGeometry args={[0.017, 0.092, 0.014]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
              <mesh position={[0, 0, 0]} rotation={[0, 0, 0.28]}>
                <boxGeometry args={[0.068, 0.016, 0.014]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
            </group>

            {/* ONE SEAMLESS CONTINUOUS CURVED ROUNDED FULL-WIDTH RUBY-RED LED LIGHT BAR hugging rear curve */}
            <mesh geometry={geos.rearLightBarHousingGeo} position={[0, 1.044, -2.186]} frustumCulled={false}>
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh
              geometry={geos.rearLightBarLensGeo}
              position={[0, 1.044, -2.214]}
              material={lampMats.taillight}
              frustumCulled={false}
            />

            {/* CONTOUR-HUGGING HYUNDAI TUCSON TWIN ROUNDED FANG CLUSTERS SEAMLESSLY WRAPPING REAR TAILGATE */}
            {([-1, 1] as const).map((side) => (
              <group key={`rear-fangs-${side}`}>
                {/* Wraparound smoked side red LED marker blade hugging curved rear haunch */}
                <mesh
                  position={[side * 0.858, 1.032, -2.01]}
                  rotation={[0, side * Math.PI / 2 - side * 0.18, 0]}
                  material={lampMats.taillight}
                  frustumCulled={false}
                >
                  <boxGeometry args={[0.22, 0.026, 0.014]} />
                </mesh>

                {/* 1. OUTER SWEPT ROUNDED FANG WING tucked cleanly along rear curvature */}
                <group
                  position={[side * 0.725, 0.942, -2.148]}
                  rotation={[0, side * 0.24, 0]}
                  scale={[side, 1, 1]}
                >
                  <mesh geometry={geos.outerRearFangGeo} frustumCulled={false}>
                    <meshPhysicalMaterial {...glossBlackTrimProps} />
                  </mesh>
                  {[
                    [0.050, 0.135, 0.024],
                    [0.008, 0.114, 0.005],
                    [-0.032, 0.086, -0.014],
                    [-0.068, 0.054, -0.034]
                  ].map(([ly, lw, lx], li) => (
                    <mesh
                      key={`ofang-led-${li}`}
                      position={[lx, ly, -0.022]}
                      material={lampMats.taillight}
                      frustumCulled={false}
                    >
                      <boxGeometry args={[lw, 0.016, 0.010]} />
                    </mesh>
                  ))}
                  <mesh
                    position={[0.020, -0.012, -0.023]}
                    rotation={[0, 0, -0.52]}
                    material={lampMats.taillight}
                    frustumCulled={false}
                  >
                    <boxGeometry args={[0.018, 0.205, 0.010]} />
                  </mesh>
                </group>

                {/* 2. INNER ROUNDED FANG CLAW hugging tailgate curve */}
                <group
                  position={[side * 0.495, 0.944, -2.176]}
                  rotation={[0, side * 0.14, 0]}
                  scale={[side, 1, 1]}
                >
                  <mesh geometry={geos.innerRearFangGeo} frustumCulled={false}>
                    <meshPhysicalMaterial {...glossBlackTrimProps} />
                  </mesh>
                  <mesh
                    position={[0.014, -0.010, -0.022]}
                    rotation={[0, 0, -0.50]}
                    material={lampMats.taillight}
                    frustumCulled={false}
                  >
                    <boxGeometry args={[0.019, 0.195, 0.010]} />
                  </mesh>
                  {[
                    [0.046, 0.082, 0.013],
                    [0.004, 0.068, -0.006],
                    [-0.036, 0.050, -0.024]
                  ].map(([ly, lw, lx], li) => (
                    <mesh
                      key={`ifang-led-${li}`}
                      position={[lx, ly, -0.021]}
                      material={lampMats.taillight}
                      frustumCulled={false}
                    >
                      <boxGeometry args={[lw, 0.014, 0.010]} />
                    </mesh>
                  ))}
                </group>
              </group>
            ))}

            <pointLight
              ref={rearPointLightRef}
              position={[0, 0.95, -2.85]}
              color="#ff2030"
              intensity={0}
              distance={6.5}
              decay={1.8}
            />

            {/* Proud License Plate Bay, TUCSON Plate & Left Chrome 'Tucson' Badge */}
            <mesh position={[0, 0.85, -2.186]}>
              <boxGeometry args={[0.56, 0.18, 0.020]} />
              <meshStandardMaterial color="#e4e8ef" roughness={0.34} />
            </mesh>
            <mesh position={[0, 0.84, -2.200]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.42, 0.12]} />
              <meshStandardMaterial map={plateTex} roughness={0.32} />
            </mesh>
            <mesh position={[0.52, 0.725, -2.174]} rotation={[0, Math.PI + 0.12, 0]}>
              <planeGeometry args={[0.28, 0.072]} />
              <meshStandardMaterial map={badgeTex ?? undefined} color="#ffffff" roughness={0.26} metalness={0.25} />
            </mesh>

            {/* Smooth Curved Contour-Hugging Matte-Black Rear Bumper + Parking Sensors + Curved Satin-Silver Diffuser */}
            <mesh geometry={geos.rearBumperGeo} position={[0, 0.45, -2.164]} castShadow>
              <meshStandardMaterial {...claddingBlackProps} />
            </mesh>
            {([-0.50, -0.18, 0.18, 0.50] as const).map((px) => (
              <mesh
                key={`rsensor-${px}`}
                position={[px, 0.52, -2.222 + px * px * 0.096]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <cylinderGeometry args={[0.011, 0.011, 0.010, 10]} />
                <meshStandardMaterial color="#0d1015" roughness={0.4} />
              </mesh>
            ))}
            <mesh geometry={geos.rearDiffuserGeo} position={[0, 0.355, -2.202]}>
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh
                key={`rdiff-wing-${side}`}
                geometry={geos.rearDiffuserWingGeo}
                position={[side * 0.67, 0.382, -2.154]}
                rotation={[0, side * 0.24, side * -0.38]}
              >
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
            ))}
            {([-0.64, 0.64] as const).map((rx) => (
              <group
                key={`rev-lamp-${rx}`}
                position={[rx, 0.445, -2.182]}
                rotation={[0, rx > 0 ? 0.22 : -0.22, 0]}
              >
                <mesh geometry={geos.rearReflectorGeo} position={[0, 0.022, 0]} frustumCulled={false}>
                  <meshStandardMaterial color="#d41a24" emissive="#a81018" emissiveIntensity={0.62} roughness={0.20} />
                </mesh>
                <mesh geometry={geos.rearReverseLampGeo} position={[0, -0.014, 0]} material={lampMats.reverse} frustumCulled={false} />
              </group>
            ))}

            {/* Localized Rear Crumple/Dent Decals */}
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

          {/* --- E. ULTRA-DETAILED DARK GREY & BLACK LEATHER/RUBBER INTERIOR CABIN (ZERO WHITE PLASTIC VISIBLE!) --- */}
          <group name="tucsonInteriorCabin">
            {/* Full-width matte black rubber/carpet floor + dark leather door sill plates sealing lowerBodyGeo */}
            <mesh position={[0, 0.425, -0.52]} receiveShadow>
              <boxGeometry args={[1.50, 0.06, 2.98]} />
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            {([-0.728, 0.728] as const).map((sx) => (
              <mesh key={`inner-sill-${sx}`} position={[sx, 0.455, -0.45]}>
                <boxGeometry args={[0.065, 0.048, 2.86]} />
                <meshStandardMaterial {...interiorRubberBlackProps} />
              </mesh>
            ))}

            {/* Contoured Curved Charcoal-Grey Leather Headliner WITH Matching 4-Rounded-Corner Sunroof Opening */}
            <mesh geometry={geos.roofHeadlinerGeo}>
              <meshStandardMaterial {...interiorMetalGreyProps} />
            </mesh>
            {/* Front windshield header & rear hatch upper header trim in dark grey leather & black rubber */}
            <mesh position={[0, 1.535, 0.36]} rotation={[-0.24, 0, 0]}>
              <boxGeometry args={[1.32, 0.062, 0.16]} />
              <meshStandardMaterial {...interiorMetalGreyProps} />
            </mesh>
            <mesh position={[0, 1.495, -1.68]} rotation={[0.20, 0, 0]}>
              <boxGeometry args={[1.30, 0.072, 0.28]} />
              <meshStandardMaterial {...interiorMetalGreyProps} />
            </mesh>

            {/* Full Inboard Two-Tone Dark Grey Leather & Black Rubber Side Cabin Walls (cleanly inboard of outer white bevels at ±0.747!) */}
            {/* Right passenger full continuous side wall + lower black rubber kick panel + upper window sill */}
            <mesh position={[-0.720, 0.77, -0.54]}>
              <boxGeometry args={[0.048, 0.76, 2.96]} />
              <meshStandardMaterial {...interiorMetalGreyProps} />
            </mesh>
            <mesh position={[-0.704, 0.60, -0.54]}>
              <boxGeometry args={[0.024, 0.40, 2.92]} />
              <meshStandardMaterial {...cabinLeatherProps} />
            </mesh>
            <mesh position={[-0.715, 1.135, -0.54]}>
              <boxGeometry args={[0.068, 0.052, 2.94]} />
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>

            {/* Left side rear door & cargo quarter wall (behind driver door opening z <= -0.40) + front kick panel (z >= 0.60) */}
            <mesh position={[0.720, 0.77, -1.21]}>
              <boxGeometry args={[0.048, 0.76, 1.62]} />
              <meshStandardMaterial {...interiorMetalGreyProps} />
            </mesh>
            <mesh position={[0.704, 0.60, -1.21]}>
              <boxGeometry args={[0.024, 0.40, 1.58]} />
              <meshStandardMaterial {...cabinLeatherProps} />
            </mesh>
            <mesh position={[0.715, 1.135, -1.21]}>
              <boxGeometry args={[0.068, 0.052, 1.62]} />
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            {/* Left front footwell kick wall in front of driver door hinge */}
            <mesh position={[0.720, 0.76, 0.78]}>
              <boxGeometry args={[0.052, 0.74, 0.38]} />
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            {/* Right passenger inner dark leather armrest trim */}
            <mesh position={[-0.684, 0.69, 0.08]}>
              <boxGeometry args={[0.054, 0.064, 0.68]} />
              <meshStandardMaterial {...cabinLeatherProps} />
            </mesh>
            {/* Rear side wheel-arch bolsters & cargo bay side trim in matte black rubber/leather */}
            {([-1, 1] as const).map((side) => (
              <mesh key={`rear-arch-trim-${side}`} position={[side * 0.655, 0.62, -1.52]}>
                <boxGeometry args={[0.14, 0.34, 0.78]} />
                <meshStandardMaterial {...interiorRubberBlackProps} />
              </mesh>
            ))}

            {/* Full Matte Black Rubber & Dark Grey Leather Inner Firewall Bulkhead + Rear Tailgate Wall & Cargo Deck */}
            <mesh position={[0, 0.78, 0.84]}>
              <boxGeometry args={[1.50, 0.78, 0.075]} />
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            <mesh position={[0, 1.07, 0.84]}>
              <boxGeometry args={[1.48, 0.14, 0.14]} />
              <meshStandardMaterial {...cabinLeatherProps} />
            </mesh>
            <mesh position={[0, 0.78, -1.94]}>
              <boxGeometry args={[1.48, 0.74, 0.075]} />
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            <mesh position={[0, 0.99, -1.915]}>
              <boxGeometry args={[1.44, 0.24, 0.032]} />
              <meshStandardMaterial {...interiorMetalGreyProps} />
            </mesh>
            <mesh position={[0, 0.465, -1.56]}>
              <boxGeometry args={[1.46, 0.065, 0.86]} />
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>

            {/* Inboard Matte Black Rubber Window Arch Linings & Pillar Weatherstrips (100% hides white DLO/B-pillars from inside!) */}
            <mesh
              geometry={geos.whiteDloArchLeftGeo}
              position={[0.742, -0.008, 0]}
              scale={[1.08, 0.992, 0.994]}
            >
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            <mesh
              geometry={geos.whiteDloArchRightGeo}
              position={[-0.742, -0.008, 0]}
              scale={[1.08, 0.992, 0.994]}
            >
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            <mesh geometry={geos.bPillarLeftGeo} position={[0.748, 0, 0]} scale={[1.2, 1.0, 1.08]}>
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            <mesh geometry={geos.bPillarRightGeo} position={[-0.748, 0, 0]} scale={[1.2, 1.0, 1.08]}>
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            <mesh geometry={geos.cPillarLeftGeo} position={[0.748, 0, 0]} scale={[1.2, 1.0, 1.08]}>
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>
            <mesh geometry={geos.cPillarRightGeo} position={[-0.748, 0, 0]} scale={[1.2, 1.0, 1.08]}>
              <meshStandardMaterial {...interiorRubberBlackProps} />
            </mesh>

            {/* Thick Sculpted Charcoal-Grey Leather Inner A/B/C/D Pillar Trim Sleeves & Upper Cant Rails */}
            {([-1, 1] as const).map((side) => (
              <group key={`inner-pillars-${side}`}>
                {/* Inner A-pillar */}
                <mesh position={[side * 0.675, 1.32, 0.56]} rotation={[-0.84, 0, side * 0.16]}>
                  <boxGeometry args={[0.068, 0.78, 0.082]} />
                  <meshStandardMaterial {...interiorMetalGreyProps} />
                </mesh>
                {/* Inner B-pillar */}
                <mesh position={[side * 0.720, 1.32, -0.40]} rotation={[0, 0, side * 0.14]}>
                  <boxGeometry args={[0.062, 0.58, 0.092]} />
                  <meshStandardMaterial {...interiorMetalGreyProps} />
                </mesh>
                {/* Inner C-pillar */}
                <mesh position={[side * 0.712, 1.33, -1.24]} rotation={[0.38, 0, side * 0.15]}>
                  <boxGeometry args={[0.064, 0.50, 0.088]} />
                  <meshStandardMaterial {...interiorMetalGreyProps} />
                </mesh>
                {/* Inner D-pillar */}
                <mesh position={[side * 0.668, 1.32, -1.78]} rotation={[0.66, 0, side * 0.18]}>
                  <boxGeometry args={[0.078, 0.56, 0.16]} />
                  <meshStandardMaterial {...interiorMetalGreyProps} />
                </mesh>
                {/* Inner upper roof side cant rail */}
                <mesh position={[side * 0.642, 1.540, -0.68]}>
                  <boxGeometry args={[0.082, 0.062, 2.08]} />
                  <meshStandardMaterial {...interiorMetalGreyProps} />
                </mesh>
              </group>
            ))}

            <mesh position={[0, 1.46, 0.48]}>
              <boxGeometry args={[0.20, 0.056, 0.032]} />
              <meshStandardMaterial color="#1a1d24" roughness={0.42} />
            </mesh>
            {([-0.36, 0.36] as const).map((vx) => (
              <mesh key={`visor-${vx}`} position={[vx, 1.52, 0.42]} rotation={[-0.25, 0, 0]}>
                <boxGeometry args={[0.32, 0.022, 0.14]} />
                <meshStandardMaterial {...interiorMetalGreyProps} />
              </mesh>
            ))}

            {/* Sculpted Multi-Tier Wraparound Dark Leather Dashboard */}
            <mesh position={[0, 0.90, 0.74]} castShadow>
              <boxGeometry args={[1.50, 0.30, 0.48]} />
              <meshStandardMaterial {...cabinLeatherProps} />
            </mesh>
            <mesh position={[0, 1.05, 0.76]}>
              <boxGeometry args={[1.48, 0.045, 0.40]} />
              <meshStandardMaterial color="#272b34" roughness={0.68} />
            </mesh>
            <mesh position={[0, 0.94, 0.502]}>
              <boxGeometry args={[1.48, 0.028, 0.024]} />
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            <mesh position={[0, 0.915, 0.504]}>
              <boxGeometry args={[1.44, 0.014, 0.018]} />
              <meshStandardMaterial color="#0e1015" roughness={0.45} />
            </mesh>

            {/* Curved Dual 12.3" Panoramic Digital Instrument Cluster & Infotainment Screen */}
            <mesh position={[0.08, 1.06, 0.545]}>
              <boxGeometry args={[0.98, 0.21, 0.045]} />
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh position={[0.08, 1.06, 0.520]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.93, 0.172]} />
              <meshStandardMaterial
                ref={dashMatRef}
                map={dashTex}
                emissiveMap={dashTex}
                emissive="#ffffff"
                emissiveIntensity={0.04}
                roughness={0.16}
              />
            </mesh>

            {/* Floating Sculpted Center Console Waterfall, P-R-N-D Shift-by-Wire, Cupholders & Armrest */}
            <mesh position={[0, 0.64, 0.08]}>
              <boxGeometry args={[0.28, 0.36, 1.24]} />
              <meshStandardMaterial {...cabinLeatherProps} />
            </mesh>
            <mesh position={[0, 0.84, 0.44]} rotation={[0.42, 0, 0]}>
              <boxGeometry args={[0.25, 0.24, 0.04]} />
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh position={[0, 0.825, 0.24]}>
              <boxGeometry args={[0.19, 0.028, 0.22]} />
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            {([0.30, 0.25, 0.20, 0.15] as const).map((bz, bi) => (
              <mesh key={`sbw-${bi}`} position={[0.04, 0.842, bz]}>
                <boxGeometry args={[0.055, 0.012, 0.032]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
            ))}
            {([0.04, -0.07] as const).map((cz, ci) => (
              <group key={`cup-${ci}`} position={[0, 0.822, cz]}>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.042, 0.006, 8, 18]} />
                  <meshStandardMaterial {...satinSilverProps} />
                </mesh>
                <mesh position={[0, -0.014, 0]}>
                  <cylinderGeometry args={[0.038, 0.036, 0.025, 14]} />
                  <meshStandardMaterial color="#0f1116" roughness={0.8} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0.86, -0.30]}>
              <boxGeometry args={[0.26, 0.085, 0.38]} />
              <meshStandardMaterial color="#272b34" roughness={0.68} />
            </mesh>

            {/* Steering Column & Sculpted 3-Spoke Hyundai Tucson Leather Steering Wheel */}
            <group position={[0.41, 0.94, 0.44]} rotation={[-0.36, 0, 0]}>
              <mesh position={[0, 0, 0.10]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.038, 0.046, 0.24, 14]} />
                <meshStandardMaterial color="#1c1f26" roughness={0.62} />
              </mesh>
              <group ref={steeringWheelRef} position={[0, 0, -0.05]} name="tucsonSteeringWheel">
                <mesh>
                  <torusGeometry args={[0.175, 0.021, 14, 32]} />
                  <meshStandardMaterial color="#15181f" roughness={0.54} metalness={0.14} />
                </mesh>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.060, 0.064, 0.038, 18]} />
                  <meshStandardMaterial color="#1e222b" roughness={0.50} />
                </mesh>
                <mesh position={[0, 0, -0.021]} scale={[1.35, 0.80, 0.4]}>
                  <torusGeometry args={[0.020, 0.004, 8, 18]} />
                  <meshStandardMaterial {...satinSilverProps} />
                </mesh>
                {([-1, 1] as const).map((s) => (
                  <group key={`sw-spoke-${s}`}>
                    <mesh position={[s * 0.095, 0.005, 0]}>
                      <boxGeometry args={[0.145, 0.032, 0.020]} />
                      <meshStandardMaterial {...satinSilverProps} />
                    </mesh>
                    <mesh position={[s * 0.105, 0.006, -0.011]}>
                      <boxGeometry args={[0.056, 0.034, 0.012]} />
                      <meshStandardMaterial {...glossBlackTrimProps} />
                    </mesh>
                    <mesh position={[s * 0.105, 0.028, 0.026]}>
                      <boxGeometry args={[0.036, 0.058, 0.010]} />
                      <meshStandardMaterial {...darkChromeProps} />
                    </mesh>
                  </group>
                ))}
                <mesh position={[-0.022, -0.095, 0]} rotation={[0, 0, 0.16]}>
                  <boxGeometry args={[0.022, 0.15, 0.018]} />
                  <meshStandardMaterial {...satinSilverProps} />
                </mesh>
                <mesh position={[0.022, -0.095, 0]} rotation={[0, 0, -0.16]}>
                  <boxGeometry args={[0.022, 0.15, 0.018]} />
                  <meshStandardMaterial {...satinSilverProps} />
                </mesh>
              </group>
            </group>

            {/* Driver Footwell Metal Accelerator (Gas) Pedal & Wide Brake Pedal */}
            <mesh
              ref={gasPedalRef}
              position={[0.29, 0.48, 0.72]}
              rotation={[-0.34, 0, 0]}
              name="tucsonGasPedal"
            >
              <boxGeometry args={[0.055, 0.145, 0.018]} />
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            <mesh position={[0.42, 0.50, 0.71]} rotation={[-0.28, 0, 0]}>
              <boxGeometry args={[0.088, 0.072, 0.018]} />
              <meshStandardMaterial color="#2b303a" roughness={0.52} metalness={0.62} />
            </mesh>

            {/* Smoothly Rounded & Beveled Sculpted Leather Front Bucket Seats (zero boxy corners!) */}
            {([0.41, -0.41] as const).map((sx) => (
              <group key={`seat-${sx}`} position={[sx, 0.48, -0.08]}>
                <mesh geometry={geos.frontSeatBaseGeo} position={[0, 0.06, 0.05]} castShadow>
                  <meshStandardMaterial {...cabinLeatherProps} />
                </mesh>
                {([-0.205, 0.205] as const).map((bx) => (
                  <mesh key={`tb-${bx}`} geometry={geos.frontThighBolsterGeo} position={[bx, 0.095, 0.055]}>
                    <meshStandardMaterial color="#262a33" roughness={0.76} />
                  </mesh>
                ))}
                <mesh geometry={geos.frontSeatBackGeo} position={[0, 0.38, -0.20]} rotation={[-0.18, 0, 0]} castShadow>
                  <meshStandardMaterial {...cabinLeatherProps} />
                </mesh>
                {([-0.205, 0.205] as const).map((bx) => (
                  <mesh key={`sb-${bx}`} geometry={geos.frontSeatBolsterGeo} position={[bx, 0.36, -0.16]} rotation={[-0.18, 0, 0]}>
                    <meshStandardMaterial color="#262a33" roughness={0.76} />
                  </mesh>
                ))}
                {([-0.06, 0.06] as const).map((rx) => (
                  <mesh key={`hrpost-${rx}`} position={[rx, 0.67, -0.24]} rotation={[-0.14, 0, 0]}>
                    <cylinderGeometry args={[0.008, 0.008, 0.11, 8]} />
                    <meshStandardMaterial {...satinSilverProps} />
                  </mesh>
                ))}
                <mesh geometry={geos.seatHeadrestGeo} position={[0, 0.76, -0.255]} rotation={[-0.10, 0, 0]}>
                  <meshStandardMaterial {...cabinLeatherProps} />
                </mesh>
              </group>
            ))}

            {/* Smoothly Rounded & Beveled 60/40 Rear Leather Bench Seat */}
            <group position={[0, 0.48, -0.96]}>
              <mesh geometry={geos.rearBenchBaseGeo} position={[0, 0.07, 0.06]}>
                <meshStandardMaterial {...cabinLeatherProps} />
              </mesh>
              <mesh geometry={geos.rearBenchBackGeo} position={[0, 0.38, -0.18]} rotation={[-0.16, 0, 0]}>
                <meshStandardMaterial {...cabinLeatherProps} />
              </mesh>
              {([-0.44, 0, 0.44] as const).map((hx) => (
                <mesh key={`rhr-${hx}`} geometry={geos.rearHeadrestGeo} position={[hx, 0.72, -0.22]} rotation={[-0.12, 0, 0]}>
                  <meshStandardMaterial {...cabinLeatherProps} />
                </mesh>
              ))}
            </group>
          </group>
        </group>

        {/* --- F. FOUR INDEPENDENT 5-SPOKE TWISTED DIAMOND-CUT ALLOY WHEELS --- */}
        <group ref={steerFLRef} position={[TUCSON_DIMS.trackHalf, 0.36, 1.36]}>
          <group ref={spinFLRef}>
            <TucsonWheelMesh alloyTex={alloyTex} isLeftSide />
          </group>
        </group>
        <group ref={steerFRRef} position={[-TUCSON_DIMS.trackHalf, 0.36, 1.36]}>
          <group ref={spinFRRef}>
            <TucsonWheelMesh alloyTex={alloyTex} isLeftSide={false} />
          </group>
        </group>
        <group position={[TUCSON_DIMS.trackHalf, 0.36, -1.36]}>
          <group ref={spinRLRef}>
            <TucsonWheelMesh alloyTex={alloyTex} isLeftSide />
          </group>
        </group>
        <group position={[-TUCSON_DIMS.trackHalf, 0.36, -1.36]}>
          <group ref={spinRRRef}>
            <TucsonWheelMesh alloyTex={alloyTex} isLeftSide={false} />
          </group>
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
