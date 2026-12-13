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

  ctx.fillStyle = '#0e1116';
  ctx.fillRect(0, 0, size, size);

  // Crisp machined outer alloy rim lip
  ctx.strokeStyle = '#e4eaf2';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.stroke();

  const innerGrad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 228);
  innerGrad.addColorStop(0, '#1e222b');
  innerGrad.addColorStop(0.55, '#0b0d12');
  innerGrad.addColorStop(1, '#171b23');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 228, 0, Math.PI * 2);
  ctx.fill();

  // 5-Spoke Split-Y Twisted Turbine Diamond-Cut Blades
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);

    // Gloss-black sculpted backing arm
    ctx.fillStyle = '#1b1f28';
    ctx.beginPath();
    ctx.moveTo(-22, -44);
    ctx.lineTo(28, -44);
    ctx.lineTo(74, -228);
    ctx.lineTo(-10, -228);
    ctx.closePath();
    ctx.fill();

    // Primary twisted turbine machined-silver blade (sweeping right then kicking back at rim)
    const spokeGrad = ctx.createLinearGradient(-30, -48, 66, -226);
    spokeGrad.addColorStop(0, '#cfd6e0');
    spokeGrad.addColorStop(0.45, '#ffffff');
    spokeGrad.addColorStop(1, '#b8c2cf');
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

    // Crisp inner triangular cutout accent
    ctx.fillStyle = '#0c0e13';
    ctx.beginPath();
    ctx.moveTo(14, -158);
    ctx.lineTo(40, -172);
    ctx.lineTo(28, -214);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // Central sculpted dark-gunmetal hub cap + 5 recessed lug nuts
  ctx.fillStyle = '#141820';
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d9e1eb';
  ctx.lineWidth = 4;
  ctx.stroke();

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.32;
    ctx.fillStyle = '#e5ebf4';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Centered silver Hyundai oval 'H' badge
  ctx.strokeStyle = '#f2f6fb';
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

    // 1. Plan-view curved nose & rear corner wraparound taper
    const noseT = THREE.MathUtils.clamp((wz - 1.24) / 1.06, 0, 1);
    const tailT = THREE.MathUtils.clamp((-1.32 - wz) / 0.96, 0, 1);
    const planTaper = -(0.135 * noseT * noseT + 0.105 * tailT * tailT);

    // 2. Sculpted convex door belly + subtle flared wheel-arch haunch fullness
    const bellyH = THREE.MathUtils.clamp((vy - 0.34) / 0.74, 0, 1);
    const doorBelly = 0.036 * Math.sin(bellyH * Math.PI);
    const rearHaunch =
      THREE.MathUtils.clamp(1 - Math.abs(wz + 1.36) / 0.58, 0, 1) *
      THREE.MathUtils.clamp((vy - 0.50) / 0.52, 0, 1) *
      0.024;
    const frontHaunch =
      THREE.MathUtils.clamp(1 - Math.abs(wz - 1.36) / 0.56, 0, 1) *
      THREE.MathUtils.clamp((vy - 0.50) / 0.52, 0, 1) *
      0.018;

    // 2b. Subtle integrated Parametric Z-Crease facet baked smoothly into door surface (zero detached bars!)
    let zFacet = 0;
    if (sideCrease && absX > 0.74 && vy > 0.44 && vy < 1.04 && wz > -1.25 && wz < 0.85) {
      const diag1 = (vy - 0.72) - (wz + 0.18) * 0.28;
      const diag2 = (vy - 0.74) + (wz + 0.32) * 0.24;
      const ridge1 = Math.exp(-Math.pow(diag1 / 0.11, 2));
      const ridge2 = Math.exp(-Math.pow(diag2 / 0.12, 2));
      const envZ = THREE.MathUtils.clamp(1 - Math.abs(wz + 0.16) / 1.08, 0, 1);
      zFacet = (ridge1 * 0.011 - ridge2 * 0.008) * envZ;
    }

    // 3. Sleek SUV greenhouse tumblehome above mid-shoulder
    let tumble = 0;
    if (applyTumblehome && vy > 0.82) {
      const th = THREE.MathUtils.clamp((vy - 0.82) / 0.86, 0, 1);
      tumble = -0.145 * th * th * tumblehomeScale;
    }

    const deltaX = signX * xWeight * (planTaper + doorBelly + rearHaunch + frontHaunch + zFacet + tumble);

    // 4. Cross-sectional dome crown on hood & roof surfaces + smooth twin hood power-dome character lines
    let deltaY = 0;
    if (applyCrown && vy > crownMinY) {
      const xNorm = THREE.MathUtils.clamp(absX / 0.88, 0, 1);
      const yFade = THREE.MathUtils.clamp((vy - crownMinY) / 0.22, 0, 1);
      deltaY = crownStrength * (1 - xNorm * xNorm) * yFade;

      if (hoodCreases && wz > 1.02 && wz < 2.16) {
        const zFade = Math.sin(THREE.MathUtils.clamp((wz - 1.02) / 1.14, 0, 1) * Math.PI);
        const ridgePos = 0.43 - (wz - 1.02) * 0.075;
        const hoodLine = Math.exp(-Math.pow((absX - ridgePos) / 0.085, 2));
        deltaY += 0.013 * hoodLine * zFade * yFade;
      }
    }

    // 5. Subtle forward/rearward bow on front & back faces for organic curved bumpers
    let deltaZ = 0;
    if (wz > 1.85) {
      const xNorm = THREE.MathUtils.clamp(absX / 0.90, 0, 1);
      const frontFade = THREE.MathUtils.clamp((wz - 1.85) / 0.42, 0, 1);
      deltaZ = -0.075 * xNorm * xNorm * frontFade;
    } else if (wz < -1.85) {
      const xNorm = THREE.MathUtils.clamp(absX / 0.90, 0, 1);
      const rearFade = THREE.MathUtils.clamp((-1.85 - wz) / 0.40, 0, 1);
      deltaZ = 0.068 * xNorm * xNorm * rearFade;
    }

    pos.setXYZ(i, vx + deltaX, vy + deltaY, vz + deltaZ);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds Blender-grade sculpted 3D geometries for the Pure-White 2024/2025 Hyundai Tucson SUV.
 */
function buildTucsonGeometries() {
  // 1. Sculpted front nose + sleeker lower-sloping hood + lower chassis + curved tailgate
  //    Front & rear white plastic surfaces are recessed slightly inward so the front diamond grille,
  //    Parametric DRL wings, Bi-LED projector pods, rear LED bar & twin smoked fangs stand out proudly!
  const hoodAndChassisShape = new THREE.Shape();
  hoodAndChassisShape.moveTo(-2.00, 0.29);
  hoodAndChassisShape.lineTo(1.94, 0.29);
  // Recessed curved front white nose backing (sits cleanly behind the 3D grille & headlight layers)
  hoodAndChassisShape.bezierCurveTo(2.10, 0.34, 2.13, 0.62, 2.10, 0.895);
  // Sleeker downward-sloping Hyundai Tucson hood rising cleanly to windshield cowl (blueprint side profile)
  hoodAndChassisShape.bezierCurveTo(1.98, 1.005, 1.50, 1.055, 0.90, 1.070);
  // Cabin firewall drop
  hoodAndChassisShape.lineTo(0.84, 0.44);
  hoodAndChassisShape.lineTo(-1.32, 0.44);
  // Rear cargo lip & recessed curved tailgate backing (so rear LED bar, twin fangs & diffuser pop out!)
  hoodAndChassisShape.lineTo(-1.44, 1.12);
  hoodAndChassisShape.bezierCurveTo(-1.80, 1.15, -2.00, 1.11, -2.07, 1.03);
  hoodAndChassisShape.bezierCurveTo(-2.14, 0.92, -2.14, 0.58, -2.07, 0.35);
  hoodAndChassisShape.closePath();

  const lowerBodyGeo = new THREE.ExtrudeGeometry(hoodAndChassisShape, {
    steps: 8,
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.092,
    bevelSize: 0.044,
    bevelSegments: 5,
    curveSegments: 26
  });
  lowerBodyGeo.translate(0, 0, -0.83);
  lowerBodyGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(lowerBodyGeo, 0, 0, { applyCrown: true, crownStrength: 0.044, crownMinY: 0.88 });

  // 2. Sculpted Sleek Thin Pearl-White Hood Skin Overlay (clean clamshell shutline sitting neatly above DRLs)
  const hoodClamshellShape = new THREE.Shape();
  hoodClamshellShape.moveTo(0.92, 1.064);
  hoodClamshellShape.bezierCurveTo(1.52, 1.050, 2.00, 1.002, 2.15, 0.916);
  hoodClamshellShape.lineTo(2.13, 0.896);
  hoodClamshellShape.bezierCurveTo(1.96, 0.980, 1.49, 1.028, 0.92, 1.042);
  hoodClamshellShape.closePath();

  const hoodDomeGeo = new THREE.ExtrudeGeometry(hoodClamshellShape, {
    steps: 10,
    depth: 1.38,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.013,
    bevelSegments: 4,
    curveSegments: 24
  });
  hoodDomeGeo.translate(0, 0, -0.69);
  hoodDomeGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(hoodDomeGeo, 0, 0, {
    applyCrown: true,
    crownStrength: 0.038,
    crownMinY: 0.86,
    hoodCreases: true
  });

  // 3. Sculpted Continuous Right-Side Body Panel (passenger side -X) with recessed front/rear bumper tips
  const rightSideBodyShape = new THREE.Shape();
  rightSideBodyShape.moveTo(-2.04, 0.34);
  rightSideBodyShape.lineTo(2.00, 0.34);
  rightSideBodyShape.bezierCurveTo(2.10, 0.48, 2.11, 0.72, 2.07, 0.895);
  rightSideBodyShape.bezierCurveTo(1.72, 1.03, 1.16, 1.06, 0.68, 1.075);
  rightSideBodyShape.bezierCurveTo(-0.20, 1.105, -1.20, 1.145, -1.78, 1.245);
  rightSideBodyShape.bezierCurveTo(-1.95, 1.20, -2.06, 1.09, -2.10, 0.97);
  rightSideBodyShape.bezierCurveTo(-2.12, 0.72, -2.10, 0.46, -2.04, 0.34);
  rightSideBodyShape.closePath();

  const rightSideGeo = new THREE.ExtrudeGeometry(rightSideBodyShape, {
    steps: 2,
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.026,
    bevelSegments: 4,
    curveSegments: 22
  });
  rightSideGeo.translate(0, 0, -0.0425);
  rightSideGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(rightSideGeo, -0.84, 0, { sideCrease: true });

  // 4. Left-front fender (driver side +X, z = +0.62..+2.10)
  const leftFrontFenderShape = new THREE.Shape();
  leftFrontFenderShape.moveTo(0.62, 0.34);
  leftFrontFenderShape.lineTo(2.00, 0.34);
  leftFrontFenderShape.bezierCurveTo(2.10, 0.48, 2.11, 0.72, 2.07, 0.895);
  leftFrontFenderShape.bezierCurveTo(1.72, 1.03, 1.16, 1.06, 0.62, 1.078);
  leftFrontFenderShape.closePath();

  const leftFrontFenderGeo = new THREE.ExtrudeGeometry(leftFrontFenderShape, {
    steps: 2,
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.026,
    bevelSegments: 4,
    curveSegments: 20
  });
  leftFrontFenderGeo.translate(0, 0, -0.0425);
  leftFrontFenderGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(leftFrontFenderGeo, 0.84, 0, { sideCrease: true });

  // 5. Left-rear door & rising rear quarter haunch (driver side +X, z = -2.10..-0.40)
  const leftRearSideShape = new THREE.Shape();
  leftRearSideShape.moveTo(-2.04, 0.34);
  leftRearSideShape.lineTo(-0.40, 0.34);
  leftRearSideShape.lineTo(-0.40, 1.105);
  leftRearSideShape.bezierCurveTo(-1.05, 1.135, -1.48, 1.185, -1.78, 1.245);
  leftRearSideShape.bezierCurveTo(-1.95, 1.20, -2.06, 1.09, -2.10, 0.97);
  leftRearSideShape.bezierCurveTo(-2.12, 0.72, -2.10, 0.46, -2.04, 0.34);
  leftRearSideShape.closePath();

  const leftRearSideGeo = new THREE.ExtrudeGeometry(leftRearSideShape, {
    steps: 2,
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.028,
    bevelSegments: 4,
    curveSegments: 20
  });
  leftRearSideGeo.translate(0, 0, -0.0425);
  leftRearSideGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(leftRearSideGeo, 0.84, 0, { sideCrease: true });

  // 6. Articulated Sculpted Driver Door Panel (conforms identically to rising beltline!)
  const driverDoorShape = new THREE.Shape();
  driverDoorShape.moveTo(-1.01, 0.34);
  driverDoorShape.lineTo(0.0, 0.34);
  driverDoorShape.lineTo(0.0, 1.078);
  driverDoorShape.lineTo(-1.01, 1.105);
  driverDoorShape.closePath();

  const driverDoorGeo = new THREE.ExtrudeGeometry(driverDoorShape, {
    steps: 2,
    depth: 0.078,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.024,
    bevelSegments: 4,
    curveSegments: 16
  });
  driverDoorGeo.translate(0, 0, -0.039);
  driverDoorGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(driverDoorGeo, 0.84, 0.62, { sideCrease: true });

  // 7. Sleek Thin Pearl-White SUV Roof Canopy ("Nắp xe cho mỏng hơn chút nữa")
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.84, 1.545);
  roofShape.bezierCurveTo(-1.36, 1.662, -0.18, 1.692, 0.38, 1.608);
  roofShape.bezierCurveTo(0.41, 1.598, 0.36, 1.572, 0.25, 1.570);
  roofShape.bezierCurveTo(-0.20, 1.646, -1.32, 1.618, -1.75, 1.512);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    steps: 6,
    depth: 1.24,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.016,
    bevelSegments: 4,
    curveSegments: 26
  });
  roofGeo.translate(0, 0, -0.62);
  roofGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(roofGeo, 0, 0, {
    applyCrown: true,
    crownStrength: 0.026,
    crownMinY: 1.48,
    applyTumblehome: false
  });

  // 8. Thin Crisp Pearl-White Upper Window Frame Cant-Rail + A-Pillar + Swept Rear Surround (NO black border!)
  const whiteDloArchShape = new THREE.Shape();
  whiteDloArchShape.moveTo(0.845, 1.065);
  whiteDloArchShape.bezierCurveTo(0.665, 1.315, 0.475, 1.525, 0.285, 1.592);
  whiteDloArchShape.bezierCurveTo(-0.22, 1.665, -1.14, 1.652, -1.75, 1.522);
  whiteDloArchShape.bezierCurveTo(-1.89, 1.432, -1.99, 1.298, -2.03, 1.168);
  whiteDloArchShape.lineTo(-1.80, 1.24);
  whiteDloArchShape.bezierCurveTo(-1.68, 1.33, -1.56, 1.43, -1.46, 1.48);
  whiteDloArchShape.bezierCurveTo(-1.04, 1.585, -0.24, 1.605, 0.25, 1.535);
  whiteDloArchShape.bezierCurveTo(0.44, 1.465, 0.615, 1.265, 0.775, 1.065);
  whiteDloArchShape.closePath();

  const whiteDloArchLeftGeo = new THREE.ExtrudeGeometry(whiteDloArchShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 24
  });
  whiteDloArchLeftGeo.translate(0, 0, -0.022);
  whiteDloArchLeftGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(whiteDloArchLeftGeo, 0.80, 0, { tumblehomeScale: 0.92 });

  const whiteDloArchRightGeo = new THREE.ExtrudeGeometry(whiteDloArchShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 24
  });
  whiteDloArchRightGeo.translate(0, 0, -0.022);
  whiteDloArchRightGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(whiteDloArchRightGeo, -0.80, 0, { tumblehomeScale: 0.92 });

  // 9. Brushed Metallic Silver Rear-End D-Pillar & Rear Quarter Window Garnish ("phía cuối xe là màu bạc")
  const chromeTrimShape = new THREE.Shape();
  chromeTrimShape.moveTo(-1.08, 1.636);
  chromeTrimShape.bezierCurveTo(-1.34, 1.615, -1.56, 1.572, -1.73, 1.522);
  chromeTrimShape.lineTo(-1.98, 1.258);
  chromeTrimShape.lineTo(-1.77, 1.238);
  chromeTrimShape.lineTo(-1.54, 1.462);
  chromeTrimShape.bezierCurveTo(-1.38, 1.522, -1.22, 1.565, -1.08, 1.592);
  chromeTrimShape.closePath();

  const chromeDloLeftGeo = new THREE.ExtrudeGeometry(chromeTrimShape, {
    depth: 0.020,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 20
  });
  chromeDloLeftGeo.translate(0, 0, -0.010);
  chromeDloLeftGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(chromeDloLeftGeo, 0.832, 0, { tumblehomeScale: 0.92 });

  const chromeDloRightGeo = new THREE.ExtrudeGeometry(chromeTrimShape, {
    depth: 0.020,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 20
  });
  chromeDloRightGeo.translate(0, 0, -0.010);
  chromeDloRightGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(chromeDloRightGeo, -0.832, 0, { tumblehomeScale: 0.92 });

  // 10. Low-Profile Flush Roof Rails aligned cleanly with thinner roof canopy
  const roofRailShape = new THREE.Shape();
  roofRailShape.moveTo(-1.62, 1.585);
  roofRailShape.bezierCurveTo(-1.12, 1.682, -0.20, 1.708, 0.28, 1.630);
  roofRailShape.lineTo(0.24, 1.602);
  roofRailShape.bezierCurveTo(-0.20, 1.674, -1.10, 1.652, -1.58, 1.556);
  roofRailShape.closePath();

  const roofRailGeo = new THREE.ExtrudeGeometry(roofRailShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 20
  });
  roofRailGeo.translate(0, 0, -0.016);
  roofRailGeo.rotateY(-Math.PI / 2);

  // 11. Curved Aerodynamic Pearl-White Rear Roof Spoiler
  const spoilerShape = new THREE.Shape();
  spoilerShape.moveTo(-2.06, 1.50);
  spoilerShape.bezierCurveTo(-1.94, 1.58, -1.78, 1.60, -1.66, 1.57);
  spoilerShape.lineTo(-1.68, 1.49);
  spoilerShape.bezierCurveTo(-1.82, 1.50, -1.96, 1.48, -2.06, 1.46);
  spoilerShape.closePath();

  const spoilerGeo = new THREE.ExtrudeGeometry(spoilerShape, {
    steps: 4,
    depth: 1.38,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.024,
    bevelSegments: 3,
    curveSegments: 16
  });
  spoilerGeo.translate(0, 0, -0.69);
  spoilerGeo.rotateY(-Math.PI / 2);
  sculptTucsonSurface(spoilerGeo, 0, 0, {
    applyCrown: true,
    crownStrength: 0.034,
    crownMinY: 1.42,
    applyTumblehome: false
  });

  // 12. Sculpted Angular-Octagonal Tucson Matte-Black Wheel-Arch Cladding
  const archOuter = new THREE.Shape();
  archOuter.moveTo(-0.48, 0.0);
  archOuter.lineTo(-0.46, 0.24);
  archOuter.lineTo(-0.26, 0.455);
  archOuter.lineTo(0.26, 0.455);
  archOuter.lineTo(0.46, 0.24);
  archOuter.lineTo(0.48, 0.0);
  archOuter.lineTo(0.385, 0.0);
  archOuter.lineTo(0.365, 0.205);
  archOuter.lineTo(0.205, 0.372);
  archOuter.lineTo(-0.205, 0.372);
  archOuter.lineTo(-0.365, 0.205);
  archOuter.lineTo(-0.385, 0.0);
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

  // 14b. Curved Flush Black Front Grille Backing & Top/Bottom Moldings hugging the nose contour
  const buildCurvedBarGeo = (
    w: number,
    h: number,
    d: number,
    zArcCoeff: number,
    segsX = 28
  ) => {
    const g = new THREE.BoxGeometry(w, h, d, segsX, 2, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      p.setZ(i, z + zArcCoeff * x * x);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  };

  const frontGrilleBackingGeo = buildCurvedBarGeo(1.42, 0.34, 0.028, -0.175, 28);
  const frontGrilleTrimGeo = buildCurvedBarGeo(1.44, 0.018, 0.018, -0.175, 28);

  // 14c. Single Continuous Curved Full-Width Rear Taillight Bar (flush with curved tailgate shell!)
  const rearLightBarHousingGeo = buildCurvedBarGeo(1.68, 0.044, 0.018, 0.115, 32);
  const rearLightBarLensGeo = buildCurvedBarGeo(1.66, 0.022, 0.010, 0.115, 32);

  // 15. Sculpted Slim Flush Rear Taillight Twin Symmetrically Inward-Leaning Triangular Fang Claws!
  const outerFangShape = new THREE.Shape();
  outerFangShape.moveTo(-0.052, 0.088);
  outerFangShape.lineTo(0.118, 0.088);
  outerFangShape.bezierCurveTo(0.095, -0.015, 0.045, -0.082, -0.046, -0.122);
  outerFangShape.bezierCurveTo(-0.074, -0.085, -0.070, 0.005, -0.052, 0.088);
  outerFangShape.closePath();

  const outerRearFangGeo = new THREE.ExtrudeGeometry(outerFangShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 14
  });
  outerRearFangGeo.translate(0, 0, -0.007);

  const innerFangShape = new THREE.Shape();
  innerFangShape.moveTo(-0.035, 0.088);
  innerFangShape.lineTo(0.088, 0.088);
  innerFangShape.lineTo(-0.038, -0.116);
  innerFangShape.lineTo(-0.072, -0.076);
  innerFangShape.closePath();

  const innerRearFangGeo = new THREE.ExtrudeGeometry(innerFangShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.003,
    bevelSegments: 2
  });
  innerRearFangGeo.translate(0, 0, -0.007);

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
    rearLightBarHousingGeo,
    rearLightBarLensGeo,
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

/**
 * Reusable 5-spoke diamond-cut Hyundai Tucson wheel & sculpted tire assembly.
 */
function TucsonWheelMesh({
  alloyTex,
  isLeftSide
}: {
  alloyTex: THREE.CanvasTexture;
  isLeftSide: boolean;
}) {
  return (
    <group>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.36, 0.258, 30]} />
        <meshStandardMaterial color="#181a1f" roughness={0.86} metalness={0.05} />
      </mesh>
      <mesh position={[isLeftSide ? 0.112 : -0.112, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.295, 0.066, 12, 28]} />
        <meshStandardMaterial color="#1d2026" roughness={0.82} metalness={0.06} />
      </mesh>
      <mesh
        position={[isLeftSide ? 0.135 : -0.135, 0, 0]}
        rotation={[0, isLeftSide ? Math.PI / 2 : -Math.PI / 2, 0]}
      >
        <circleGeometry args={[0.258, 30]} />
        <meshStandardMaterial map={alloyTex} roughness={0.22} metalness={0.82} />
      </mesh>
      <mesh position={[isLeftSide ? -0.04 : 0.04, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.175, 0.175, 0.032, 18]} />
        <meshStandardMaterial color="#6e7682" roughness={0.38} metalness={0.85} />
      </mesh>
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
 * Persistent Wall / Column / Chair Crack Decals & Shattered Rubble Chunks spawned at hard crash points.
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
        const s = 0.55 + m.severity * 0.58;
        return (
          <group key={m.id} position={[m.x, m.y, m.z]} rotation={[0, yaw, 0]}>
            <mesh position={[0, 0, 0.012]}>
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
            <mesh position={[0, 0, 0.004]} scale={[s * 0.24, s * 0.20, 0.02]}>
              <dodecahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color="#2a2726" roughness={0.95} />
            </mesh>
            {[
              [-0.18, 0.03, 0.18, 0.055],
              [0.14, 0.024, 0.24, 0.045],
              [0.02, 0.022, 0.34, 0.038],
              [-0.08, 0.026, 0.28, 0.042]
            ].map(([dx, dy, dz, sz], idx) => (
              <mesh
                key={idx}
                position={[dx * s, -m.y + dy, dz * s]}
                rotation={[idx * 0.8, idx * 1.1, idx * 0.6]}
                castShadow
              >
                <dodecahedronGeometry args={[sz * (0.8 + m.severity * 0.5), 0]} />
                <meshStandardMaterial color={idx % 2 === 0 ? '#cfc7bc' : '#4a4745'} roughness={0.92} />
              </mesh>
            ))}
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

    const targetSteerRad = engineOn ? -liveCarState.steerInput * TUCSON_DIMS.maxSteerRad : 0;
    liveCarState.steerAngle = THREE.MathUtils.damp(liveCarState.steerAngle, targetSteerRad, 8.5, dt);
    liveCarState.steeringWheelAngle = liveCarState.steerAngle * 8.2;

    const fwdPressed = engineOn && liveCarState.throttleForward;
    const revPressed = engineOn && liveCarState.throttleReverse;

    liveCarState.gasPedal = THREE.MathUtils.damp(liveCarState.gasPedal, fwdPressed ? 1 : 0, 14, dt);
    liveCarState.brakePedal = THREE.MathUtils.damp(
      liveCarState.brakePedal,
      (revPressed && liveCarState.speed > 0.15) || (!engineOn && Math.abs(liveCarState.speed) > 0.05) ? 1 : 0,
      12,
      dt
    );

    let accel = 0;
    if (fwdPressed) {
      accel = liveCarState.speed < 0 ? 7.2 : 2.35;
    } else if (revPressed) {
      accel = liveCarState.speed > 0 ? -7.2 : -1.85;
    } else {
      const drag = engineOn ? 2.6 : 4.8;
      if (Math.abs(liveCarState.speed) < 0.04) {
        liveCarState.speed = 0;
      } else {
        accel = -Math.sign(liveCarState.speed) * drag;
      }
    }

    const prevSpeed = liveCarState.speed;
    liveCarState.speed = THREE.MathUtils.clamp(
      liveCarState.speed + accel * dt,
      -TUCSON_DIMS.maxReverseSpeed,
      TUCSON_DIMS.maxForwardSpeed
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

    // Hard Obstacle Collisions (Walls, Columns, Glass Entrance Doors, Massage Chairs)
    const hardHit = testCarHardObstacles(nextX, nextZ, nextYaw);
    if (hardHit) {
      const impactSpeed = Math.abs(speed);
      liveCarState.x = nextX + hardHit.pushX * 1.06;
      liveCarState.z = nextZ + hardHit.pushZ * 1.06;
      liveCarState.speed = impactSpeed > 0.45 ? -Math.sign(speed) * Math.min(0.45, impactSpeed * 0.14) : 0;

      if (impactSpeed > 0.36 && t - lastCrashSfxAtRef.current > 0.45) {
        lastCrashSfxAtRef.current = t;
        const wasGlassIntact = !liveCarState.entranceGlassShattered;
        recordHardImpact(hardHit, impactSpeed, t);
        if (hardHit.kind === 'glass_door') {
          liveCarState.lastCrowdPanicAt = t;
          if (wasGlassIntact) {
            soundManager.playGlassShatter();
            soundManager.playCarCrash(0.55);
            if (store.carBoardingState === 'seated') {
              store.setToast('XOẢNG!! Xe đâm vỡ tan cửa kính chính AEON MALL!');
            }
          } else {
            soundManager.playCarCrash(THREE.MathUtils.clamp(impactSpeed / 4.2, 0.35, 0.85));
            if (store.carBoardingState === 'seated') {
              store.setToast('RẦM! Xe đâm vào khung cửa kính chính đã vỡ!');
            }
          }
        } else {
          soundManager.playCarCrash(THREE.MathUtils.clamp(impactSpeed / 4.2, 0.35, 1.0));
          if (store.carBoardingState === 'seated') {
            const hitLabel =
              hardHit.kind === 'chair'
                ? 'ghế mát xa'
                : hardHit.kind === 'column'
                  ? 'cột sảnh'
                  : hardHit.kind === 'bar'
                    ? 'quầy bar'
                    : hardHit.kind === 'counter'
                      ? 'quầy thu ngân'
                      : hardHit.kind === 'cabinet'
                        ? 'tủ đồ to'
                        : 'tường';
            store.setToast(`RẦM! Xe đâm vào ${hitLabel} và dừng lại!`);
          }
        }
      }
    } else {
      liveCarState.x = nextX;
      liveCarState.z = nextZ;
      liveCarState.yaw = nextYaw;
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
          if (prop.kind === 'fixture') {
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
    const distFromPodium = Math.hypot(liveCarState.x, liveCarState.z + 0.58);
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
      const originX = liveCarState.x + sideX * cosY + 2.16 * sinY;
      const originZ = liveCarState.z - sideX * sinY + 2.16 * cosY;
      const hit = castHeadlightRayToWall(originX, originZ, sinY, cosY, maxWallPoolDist);
      const beamLen = hit ? Math.max(0.45, Math.min(maxBeamLen, hit.dist + 0.08)) : maxBeamLen;

      if (beamMesh) {
        // Funnel cylinder runs from narrow bright lens tip (z=2.16) expanding forward along +Z by beamLen
        beamMesh.position.set(sideX, 0.54 - beamLen * 0.025, 2.16 + beamLen * 0.5);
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
    updateHeadlightBeam(0.64, leftBeamMeshRef.current, wallSpotLeftRef.current, wallSpotLeftMatRef.current);
    updateHeadlightBeam(-0.64, rightBeamMeshRef.current, wallSpotRightRef.current, wallSpotRightMatRef.current);

    if (rearPointLightRef.current) {
      rearPointLightRef.current.intensity = engineOn ? 2.4 : 0;
    }

    const d = liveCarState.damage;
    const fMax = Math.max(d.frontLeft, d.frontCenter, d.frontRight);
    const rMax = Math.max(d.rearLeft, d.rearCenter, d.rearRight);
    if (frontBumperRef.current) {
      frontBumperRef.current.position.z = -fMax * 0.13;
      frontBumperRef.current.rotation.y = (d.frontRight - d.frontLeft) * 0.14;
      frontBumperRef.current.rotation.x = fMax * 0.08;
      frontBumperRef.current.scale.set(1 - fMax * 0.04, 1 - fMax * 0.06, 1 - fMax * 0.18);
    }
    if (rearBumperRef.current) {
      rearBumperRef.current.position.z = rMax * 0.13;
      rearBumperRef.current.rotation.y = (d.rearLeft - d.rearRight) * 0.14;
      rearBumperRef.current.rotation.x = -rMax * 0.07;
      rearBumperRef.current.scale.set(1 - rMax * 0.04, 1 - rMax * 0.06, 1 - rMax * 0.18);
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
    color: '#1f2229',
    roughness: 0.74,
    metalness: 0.06
  };

  return (
    <group name="hyundaiTucsonShowcaseWorld">
      {/* =====================================================================
          1. LUXURY FLAGSHIP HYUNDAI TUCSON SHOWROOM PAVILION (VF8-Grade Auto-Show Prestige!)
          ===================================================================== */}
      <group name="hyundaiTucsonPavilion" position={[0, 0, -0.58]}>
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
          (Positioned cleanly around the stage perimeter so the driver door & forward lane stay 100% open!) */}
      {isActiveZone && (
        <>
          <KnockableLuxuryTotem
            id="tucson-stand-1"
            position={[-3.08, 0, 1.38]}
            rotationY={0.48}
            specTex={leftSpecTex}
            logoTex={logoTex}
          />
          <KnockableLuxuryTotem
            id="tucson-stand-2"
            position={[3.08, 0, -2.05]}
            rotationY={-0.46}
            specTex={rightSpecTex}
            logoTex={logoTex}
          />
          <KnockableVipBollard id="tucson-bollard-fl" position={[-2.95, 0, 2.38]} />
          <KnockableVipBollard id="tucson-bollard-rl" position={[-3.45, 0, -0.58]} />
          <KnockableVipBollard id="tucson-bollard-fr" position={[3.05, 0, 2.38]} />
          <KnockableVipBollard id="tucson-bollard-rr" position={[3.45, 0, -0.58]} />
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

          {/* SLEEK THIN PURE-WHITE SUV ROOF CANOPY + Low-Profile Roof Rails + White Shark-Fin + Curved White Spoiler */}
          <mesh geometry={geos.roofGeo} castShadow receiveShadow>
            <meshPhysicalMaterial {...pearlWhiteProps} />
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
          <mesh position={[0, 1.505, -2.065]} material={lampMats.taillight}>
            <boxGeometry args={[0.42, 0.020, 0.018]} />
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

          {/* Curved Pearl-White Upper Windshield Header Arch + Subtle Center ADAS Camera Notch */}
          <mesh position={[0, 1.59, 0.31]} rotation={[-0.22, 0, 0]}>
            <boxGeometry args={[1.28, 0.062, 0.11]} />
            <meshPhysicalMaterial {...pearlWhiteProps} />
          </mesh>
          <mesh position={[0, 1.535, 0.395]} rotation={[-0.78, 0, 0]}>
            <boxGeometry args={[0.16, 0.095, 0.018]} />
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
          {/* Twin Sleek Windshield Wipers resting at cowl */}
          <mesh position={[0.25, 1.092, 0.90]} rotation={[0, 0.08, 0.05]}>
            <boxGeometry args={[0.52, 0.015, 0.018]} />
            <meshStandardMaterial color="#121418" roughness={0.62} />
          </mesh>
          <mesh position={[-0.28, 1.092, 0.90]} rotation={[0, -0.06, -0.04]}>
            <boxGeometry args={[0.48, 0.015, 0.018]} />
            <meshStandardMaterial color="#121418" roughness={0.62} />
          </mesh>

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
            {/* Dark Leather Interior Door Card + Brushed Silver Ribbon + Speaker Grille + Armrest */}
            <mesh position={[-0.035, 0.72, -0.50]}>
              <boxGeometry args={[0.032, 0.62, 0.94]} />
              <meshStandardMaterial {...cabinLeatherProps} />
            </mesh>
            <mesh position={[-0.056, 0.92, -0.50]}>
              <boxGeometry args={[0.014, 0.026, 0.88]} />
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            <mesh position={[-0.065, 0.68, -0.48]}>
              <boxGeometry args={[0.064, 0.065, 0.62]} />
              <meshStandardMaterial color="#2a2e38" roughness={0.68} />
            </mesh>
            <mesh position={[-0.054, 0.52, -0.22]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.075, 0.075, 0.012, 16]} />
              <meshStandardMaterial color="#12141a" roughness={0.45} metalness={0.55} />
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
          </group>

          {/* --- C. CURVED FLUSH WRAP-AROUND FRONT FASCIA (Contoured Black Diamond Grille, Parametric Wing DRLs & Dual Bi-LED Pods) --- */}
          <group ref={frontBumperRef} name="tucsonFrontAssembly">
            {/* Curved Flush Gloss-Black Front Grille Core Backing hugging the nose contour */}
            <mesh geometry={geos.frontGrilleBackingGeo} position={[0, 0.785, 2.168]} castShadow>
              <meshStandardMaterial color="#0b0d11" roughness={0.48} metalness={0.42} />
            </mesh>

            {/* Continuous Curved Top & Bottom Dark-Gunmetal Grille Surround Moldings */}
            <mesh geometry={geos.frontGrilleTrimGeo} position={[0, 0.958, 2.176]}>
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh geometry={geos.frontGrilleTrimGeo} position={[0, 0.612, 2.176]}>
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>

            {/* CURVED FLUSH HORIZONTAL DIAMOND / RHOMBUS ("HÌNH QUẢ TRÁM NGANG") BLACK FRONT GRILLE
                Hugging the organic nose curvature closely without protruding off the body shell */}
            {[
              { y: 0.895, cols: [-0.465, -0.332, -0.199, -0.066, 0.066, 0.199, 0.332, 0.465] },
              { y: 0.828, cols: [-0.40, -0.266, -0.133, 0, 0.133, 0.266, 0.40] },
              { y: 0.761, cols: [-0.43, -0.286, -0.143, 0, 0.143, 0.286, 0.43] },
              { y: 0.694, cols: [-0.365, -0.220, -0.074, 0.074, 0.220, 0.365] }
            ].map((row, rowIdx) =>
              row.cols.map((gx, colIdx) => {
                const arcZ = 2.184 - gx * gx * 0.185;
                const yaw = -gx * 0.46;
                return (
                  <mesh
                    key={`diam-u-${rowIdx}-${colIdx}`}
                    geometry={geos.frontDiamondCellGeo}
                    position={[gx, row.y, arcZ]}
                    rotation={[0.05, yaw, 0]}
                  >
                    <meshStandardMaterial
                      color={rowIdx % 2 === 0 ? '#14171e' : '#1e222b'}
                      roughness={0.22}
                      metalness={0.78}
                      envMap={env}
                      envMapIntensity={1.05}
                    />
                  </mesh>
                );
              })
            )}

            {/* Central Sculpted 3D Dark-Satin Slanted Hyundai Oval 'H' Front Grille Emblem (flush on grille) */}
            <group position={[0, 0.802, 2.198]}>
              <mesh position={[0, 0, -0.008]} scale={[1.38, 0.82, 0.22]}>
                <cylinderGeometry args={[0.082, 0.082, 0.018, 24]} />
                <meshStandardMaterial color="#0c0f14" roughness={0.30} metalness={0.55} />
              </mesh>
              <mesh scale={[1.38, 0.82, 0.32]}>
                <torusGeometry args={[0.084, 0.015, 12, 28]} />
                <meshStandardMaterial color="#6e7888" roughness={0.18} metalness={0.94} envMap={env} />
              </mesh>
              <mesh position={[-0.034, 0, 0.002]} rotation={[0, 0, -0.32]}>
                <boxGeometry args={[0.021, 0.114, 0.016]} />
                <meshStandardMaterial color="#6e7888" roughness={0.18} metalness={0.94} />
              </mesh>
              <mesh position={[0.034, 0, 0.002]} rotation={[0, 0, -0.32]}>
                <boxGeometry args={[0.021, 0.114, 0.016]} />
                <meshStandardMaterial color="#6e7888" roughness={0.18} metalness={0.94} />
              </mesh>
              <mesh position={[0, 0.004, 0.002]} rotation={[0, 0, 0.28]}>
                <boxGeometry args={[0.080, 0.021, 0.016]} />
                <meshStandardMaterial color="#6e7888" roughness={0.18} metalness={0.94} />
              </mesh>
            </group>

            {/* ACCURATE 2024/2025 FACELIFT HYUNDAI TUCSON PARAMETRIC WING DRLs + RECESSED DUAL BI-LED PROJECTORS */}
            {([-1, 1] as const).map((side) => (
              <group key={`front-lights-${side}`}>
                {/* 1. Sleek Top Swept Eyebrow Parametric Jewel Wing hugging the curved fender corner */}
                {[
                  { x: 0.52, y: 0.896, w: 0.125, h: 0.042 },
                  { x: 0.645, y: 0.908, w: 0.118, h: 0.038 },
                  { x: 0.755, y: 0.920, w: 0.102, h: 0.032 }
                ].map((c, ci) => {
                  const cx = side * c.x;
                  const cz = 2.182 - cx * cx * 0.215;
                  const cellYaw = -cx * 0.58;
                  return (
                    <group key={`top-wing-${ci}`} position={[cx, c.y, cz]} rotation={[0.04, cellYaw, side * 0.07]}>
                      <mesh>
                        <boxGeometry args={[c.w + 0.014, c.h + 0.012, 0.018]} />
                        <meshStandardMaterial {...glossBlackTrimProps} />
                      </mesh>
                      <mesh position={[0, 0, 0.009]} material={lampMats.drl}>
                        <boxGeometry args={[c.w, c.h * 0.72, 0.010]} />
                      </mesh>
                    </group>
                  );
                })}

                {/* 2. Three Cascading Tapered Parametric Wing LED Jewels seamlessly curving with the grille */}
                {[
                  { x: 0.59, y: 0.828, w: 0.168, h: 0.044 },
                  { x: 0.56, y: 0.761, w: 0.152, h: 0.042 },
                  { x: 0.525, y: 0.695, w: 0.128, h: 0.038 }
                ].map((tier, ti) => {
                  const sx = side * tier.x;
                  const sz = 2.182 - sx * sx * 0.205;
                  const yaw = -sx * 0.52;
                  return (
                    <group key={`wing-tier-${ti}`} position={[sx, tier.y, sz]} rotation={[0.04, yaw, side * 0.04]}>
                      <mesh>
                        <boxGeometry args={[tier.w + 0.016, tier.h + 0.012, 0.018]} />
                        <meshStandardMaterial {...glossBlackTrimProps} />
                      </mesh>
                      <mesh position={[0, 0, 0.008]} material={lampMats.drl}>
                        <boxGeometry args={[tier.w, tier.h * 0.72, 0.010]} />
                      </mesh>
                      <mesh position={[0, 0, 0.014]}>
                        <boxGeometry args={[0.011, tier.h, 0.006]} />
                        <meshStandardMaterial {...darkChromeProps} />
                      </mesh>
                    </group>
                  );
                })}

                {/* 3. Sculpted Flush Gunmetal Air-Curtain Cheek Garnish & Stacked Dual Bi-LED Projectors */}
                <group position={[side * 0.645, 0.545, 2.125]} rotation={[0, side * -0.34, 0]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.23, 0.255, 0.068]} />
                    <meshStandardMaterial {...glossBlackTrimProps} />
                  </mesh>
                  <mesh position={[side * 0.06, -0.112, 0.034]} rotation={[0, 0, side * 0.48]}>
                    <boxGeometry args={[0.27, 0.058, 0.028]} />
                    <meshStandardMaterial color="#3c424d" roughness={0.28} metalness={0.78} envMap={env} />
                  </mesh>
                  <mesh position={[side * 0.120, 0.015, 0.030]} rotation={[0, 0, side * -0.18]}>
                    <boxGeometry args={[0.040, 0.23, 0.024]} />
                    <meshStandardMaterial color="#3c424d" roughness={0.28} metalness={0.78} envMap={env} />
                  </mesh>
                  {([0.052, -0.044] as const).map((py, pIdx) => (
                    <group key={`proj-${pIdx}`} position={[0, py, 0.040]}>
                      <mesh>
                        <boxGeometry args={[0.142, 0.070, 0.014]} />
                        <meshStandardMaterial {...satinSilverProps} />
                      </mesh>
                      <mesh position={[0, 0, 0.008]} material={lampMats.headlight}>
                        <boxGeometry args={[0.122, 0.052, 0.012]} />
                      </mesh>
                      <mesh position={[0, 0, 0.014]} rotation={[Math.PI / 2, 0, 0]} material={lampMats.headlight}>
                        <cylinderGeometry args={[0.024, 0.026, 0.014, 16]} />
                      </mesh>
                    </group>
                  ))}
                  <mesh position={[0, 0.004, 0.056]}>
                    <planeGeometry args={[0.182, 0.205]} />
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
              position={[0, 0.78, 2.95]}
              color="#eef6ff"
              intensity={0}
              distance={9.5}
              decay={1.6}
            />

            {/* 2 Long, Soft, Airily Translucent Funnel Headlight Cones:
                rotation.x = -PI/2 + 0.025 puts narrow bright radiusTop (0.095) AT THE HEADLIGHT LENS (z=2.16)
                and expands wide soft radiusBottom (1.42) FORWARD along +Z! */}
            <group ref={headBeamGroupRef} visible={false}>
              <mesh
                ref={leftBeamMeshRef}
                position={[0.64, 0.42, 6.56]}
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
                position={[-0.64, 0.42, 6.56]}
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

            {/* Flush Lower Trapezoidal Black Air Intake + Horizontal Slats + ADAS Radar + Upturned Silver Skid Plate */}
            <mesh position={[0, 0.415, 2.135]} castShadow>
              <boxGeometry args={[1.42, 0.21, 0.085]} />
              <meshStandardMaterial color="#0e1014" roughness={0.62} metalness={0.22} />
            </mesh>
            {([0.465, 0.415, 0.365] as const).map((sy, si) => (
              <mesh key={`low-slat-${si}`} position={[0, sy, 2.182]}>
                <boxGeometry args={[1.16, 0.014, 0.016]} />
                <meshStandardMaterial color="#1d212a" roughness={0.34} metalness={0.62} />
              </mesh>
            ))}
            <mesh position={[0.31, 0.41, 2.192]}>
              <boxGeometry args={[0.16, 0.11, 0.014]} />
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh geometry={geos.frontSkidGeo} position={[0, 0.30, 2.172]} castShadow>
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            <mesh position={[0, 0.545, 2.205]}>
              <planeGeometry args={[0.42, 0.12]} />
              <meshStandardMaterial map={plateTex} roughness={0.32} />
            </mesh>

            {/* Localized Front Crumple/Dent Decals */}
            <mesh ref={dentFLRef} visible={false} position={[0.64, 0.72, 2.26]} rotation={[0, 0.36, 0]}>
              <planeGeometry args={[0.48, 0.42]} />
              <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
            </mesh>
            <mesh ref={dentFCRef} visible={false} position={[0, 0.74, 2.34]}>
              <planeGeometry args={[0.62, 0.40]} />
              <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
            </mesh>
            <mesh ref={dentFRRef} visible={false} position={[-0.64, 0.72, 2.26]} rotation={[0, -0.36, 0]}>
              <planeGeometry args={[0.48, 0.42]} />
              <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
            </mesh>
          </group>

          {/* --- D. CURVED WRAP-AROUND REAR FASCIA (Full-Width Ruby LED Bar + Accurate Twin Separated Sculpted Fangs) --- */}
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
            <group position={[0, 1.155, -2.118]} rotation={[0.42, Math.PI, 0]}>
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

            {/* ONE SEAMLESS CONTINUOUS CURVED FULL-WIDTH HORIZONTAL RUBY-RED LED LIGHT BAR (flush with tailgate!) */}
            <mesh geometry={geos.rearLightBarHousingGeo} position={[0, 1.044, -2.154]}>
              <meshStandardMaterial {...glossBlackTrimProps} />
            </mesh>
            <mesh geometry={geos.rearLightBarLensGeo} position={[0, 1.044, -2.163]} material={lampMats.taillight} />

            {/* FLUSH HYUNDAI TUCSON TWIN SEPARATED TRIANGULAR FANG CLUSTERS SEAMLESSLY CONNECTED TO THE LIGHT BAR */}
            {([-1, 1] as const).map((side) => (
              <group key={`rear-fangs-${side}`}>
                {/* Wraparound smoked side red LED marker blade onto curved rear haunch */}
                <mesh
                  position={[side * 0.858, 1.032, -2.01]}
                  rotation={[0, side * Math.PI / 2 - side * 0.14, 0]}
                  material={lampMats.taillight}
                >
                  <boxGeometry args={[0.23, 0.026, 0.012]} />
                </mesh>

                {/* 1. OUTER SWEPT TRIANGULAR FANG WING (flush with curved tailgate shell) */}
                <group
                  position={[side * 0.745, 0.940, -2.104]}
                  rotation={[0, side * 0.24, 0]}
                  scale={[side, 1, 1]}
                >
                  <mesh geometry={geos.outerRearFangGeo}>
                    <meshPhysicalMaterial {...glossBlackTrimProps} />
                  </mesh>
                  {[
                    [0.052, 0.145, 0.025],
                    [0.008, 0.122, 0.005],
                    [-0.034, 0.092, -0.016],
                    [-0.072, 0.058, -0.036]
                  ].map(([ly, lw, lx], li) => (
                    <mesh key={`ofang-led-${li}`} position={[lx, ly, -0.009]} material={lampMats.taillight}>
                      <boxGeometry args={[lw, 0.016, 0.008]} />
                    </mesh>
                  ))}
                  <mesh position={[0.022, -0.014, -0.010]} rotation={[0, 0, -0.52]} material={lampMats.taillight}>
                    <boxGeometry args={[0.018, 0.215, 0.008]} />
                  </mesh>
                </group>

                {/* 2. INNER SHARP TRIANGULAR FANG CLAW (flush with tailgate shell) */}
                <group
                  position={[side * 0.510, 0.942, -2.138]}
                  rotation={[0, side * 0.14, 0]}
                  scale={[side, 1, 1]}
                >
                  <mesh geometry={geos.innerRearFangGeo}>
                    <meshPhysicalMaterial {...glossBlackTrimProps} />
                  </mesh>
                  <mesh position={[0.016, -0.010, -0.009]} rotation={[0, 0, -0.50]} material={lampMats.taillight}>
                    <boxGeometry args={[0.020, 0.205, 0.008]} />
                  </mesh>
                  {[
                    [0.048, 0.088, 0.014],
                    [0.004, 0.072, -0.006],
                    [-0.038, 0.054, -0.026]
                  ].map(([ly, lw, lx], li) => (
                    <mesh key={`ifang-led-${li}`} position={[lx, ly, -0.008]} material={lampMats.taillight}>
                      <boxGeometry args={[lw, 0.014, 0.008]} />
                    </mesh>
                  ))}
                </group>
              </group>
            ))}

            <pointLight
              ref={rearPointLightRef}
              position={[0, 0.95, -2.80]}
              color="#ff2030"
              intensity={0}
              distance={6.5}
              decay={1.8}
            />

            {/* Flush License Plate Bay, TUCSON Plate & Left Chrome 'Tucson' Badge */}
            <mesh position={[0, 0.85, -2.164]}>
              <boxGeometry args={[0.56, 0.18, 0.018]} />
              <meshStandardMaterial color="#e4e8ef" roughness={0.34} />
            </mesh>
            <mesh position={[0, 0.84, -2.178]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.42, 0.12]} />
              <meshStandardMaterial map={plateTex} roughness={0.32} />
            </mesh>
            <mesh position={[0.54, 0.725, -2.164]} rotation={[0, Math.PI + 0.14, 0]}>
              <planeGeometry args={[0.28, 0.072]} />
              <meshStandardMaterial map={badgeTex ?? undefined} color="#ffffff" roughness={0.26} metalness={0.25} />
            </mesh>

            {/* Flush Matte-Black Rear Bumper + Parking Sensors + Wide Arched Satin-Silver Rear Diffuser */}
            <mesh position={[0, 0.45, -2.145]} castShadow>
              <boxGeometry args={[1.58, 0.28, 0.11]} />
              <meshStandardMaterial {...claddingBlackProps} />
            </mesh>
            {([-0.50, -0.18, 0.18, 0.50] as const).map((px) => (
              <mesh key={`rsensor-${px}`} position={[px, 0.52, -2.202]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.011, 0.011, 0.008, 10]} />
                <meshStandardMaterial color="#0d1015" roughness={0.4} />
              </mesh>
            ))}
            <mesh position={[0, 0.355, -2.186]}>
              <boxGeometry args={[1.38, 0.135, 0.070]} />
              <meshStandardMaterial {...satinSilverProps} />
            </mesh>
            {([-1, 1] as const).map((side) => (
              <mesh
                key={`rdiff-wing-${side}`}
                position={[side * 0.71, 0.385, -2.172]}
                rotation={[0, side * 0.22, side * -0.45]}
              >
                <boxGeometry args={[0.16, 0.11, 0.062]} />
                <meshStandardMaterial {...satinSilverProps} />
              </mesh>
            ))}
            {([-0.68, 0.68] as const).map((rx) => (
              <group key={`rev-lamp-${rx}`} position={[rx, 0.445, -2.198]} rotation={[0, rx > 0 ? 0.18 : -0.18, 0]}>
                <mesh position={[0, 0.022, 0]}>
                  <boxGeometry args={[0.20, 0.026, 0.014]} />
                  <meshStandardMaterial color="#c41822" emissive="#900c14" emissiveIntensity={0.48} roughness={0.20} />
                </mesh>
                <mesh position={[0, -0.012, 0]} material={lampMats.reverse}>
                  <boxGeometry args={[0.18, 0.032, 0.014]} />
                </mesh>
              </group>
            ))}

            {/* Localized Rear Crumple/Dent Decals */}
            <mesh ref={dentRLRef} visible={false} position={[0.64, 0.72, -2.24]} rotation={[0, Math.PI - 0.32, 0]}>
              <planeGeometry args={[0.48, 0.42]} />
              <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
            </mesh>
            <mesh ref={dentRCRef} visible={false} position={[0, 0.74, -2.29]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.62, 0.40]} />
              <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
            </mesh>
            <mesh ref={dentRRRef} visible={false} position={[-0.64, 0.72, -2.24]} rotation={[0, Math.PI + 0.32, 0]}>
              <planeGeometry args={[0.48, 0.42]} />
              <meshStandardMaterial map={dentTex} transparent depthWrite={false} roughness={0.85} />
            </mesh>
          </group>

          {/* --- E. ULTRA-DETAILED INTERIOR CABIN --- */}
          <group name="tucsonInteriorCabin">
            <mesh position={[0, 0.41, -0.18]} receiveShadow>
              <boxGeometry args={[1.54, 0.05, 2.05]} />
              <meshStandardMaterial color="#15171c" roughness={0.92} />
            </mesh>
            <mesh position={[0, 1.56, -0.58]}>
              <boxGeometry args={[1.30, 0.025, 1.82]} />
              <meshStandardMaterial color="#d8dde4" roughness={0.86} />
            </mesh>
            <mesh position={[0, 1.46, 0.48]}>
              <boxGeometry args={[0.20, 0.056, 0.032]} />
              <meshStandardMaterial color="#1a1d24" roughness={0.42} />
            </mesh>
            {([-0.36, 0.36] as const).map((vx) => (
              <mesh key={`visor-${vx}`} position={[vx, 1.52, 0.42]} rotation={[-0.25, 0, 0]}>
                <boxGeometry args={[0.32, 0.022, 0.14]} />
                <meshStandardMaterial color="#cfd5de" roughness={0.82} />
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
