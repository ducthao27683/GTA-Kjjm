import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiRigRefs
} from './ChibiAvatar';
import {
  RESTROOM_SINKS,
  RESTROOM_STALLS,
  liveRestroomState,
  type RestroomStallSpec
} from './restroomState';
import { livePlayerTransform } from './characterRefinement';
import { LIVE_NPC_COLLIDERS, SHOP_SHIFT } from './mallLayout';
import { getSharedHollowBowlGeo } from './roundedCushionGeo';
import { BlenderVrmNpcModel } from './BlenderVrmNpcModel';
import { stepNpcSafeLocomotion, type NpcLocomotionState } from './npcRules';
import {
  getMobileCappedAnisotropy,
  getSharedArchitecturalPanelSurfaceMap
} from './staticModelLocalCache';

function createRestroomTileTexture(
  variant:
    | 'white_floral_facade'
    | 'cream_vestibule'
    | 'terrazzo_floor'
    | 'slate_tile'
    | 'white_tile'
    | 'light_oak'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = variant === 'white_floral_facade' ? 1024 : 512;
  canvas.height = variant === 'white_floral_facade' ? 1024 : 512;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'white_floral_facade') {
    // Seamless luminous warm-white stone cladding with ultra-delicate faint floral/leaf embossing
    // ZERO dark gray or grey grid/grout lines anywhere on the exterior stone surface!
    const W = 1024;
    const grad = ctx.createLinearGradient(0, 0, W, W);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.5, '#fafbfd');
    grad.addColorStop(1, '#fcfdff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, W);

    // Subtle soft alabaster stone clouding (no grid borders or dark veins)
    for (let i = 0; i < 28; i++) {
      const cx = ((i * 197 + 83) % W);
      const cy = ((i * 313 + 127) % W);
      const rad = 110 + (i % 5) * 38;
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad);
      rg.addColorStop(0, i % 2 === 0 ? 'rgba(244, 240, 232, 0.24)' : 'rgba(238, 244, 250, 0.20)');
      rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, W);
    }

    // Repeating seamless delicate faint botanical flowers & leaves (pure white-pearl & soft champagne tint)
    const cell = 256;
    for (let ty = 0; ty < W; ty += cell) {
      for (let tx = 0; tx < W; tx += cell) {
        ctx.save();
        ctx.translate(tx + cell * 0.5, ty + cell * 0.5);
        if (((tx / cell) + (ty / cell)) % 2 === 1) {
          ctx.scale(-1, 1);
        }

        // Graceful whisper-faint stem curve
        ctx.strokeStyle = 'rgba(214, 206, 192, 0.26)';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-78, 86);
        ctx.bezierCurveTo(-48, 28, 38, -22, 72, -78);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-18, 22);
        ctx.quadraticCurveTo(28, 34, 62, 66);
        ctx.stroke();

        // Slender pale ivory-pearl leaves
        const drawLeaf = (lx: number, ly: number, ang: number, rx: number, ry: number) => {
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(ang);
          ctx.fillStyle = 'rgba(226, 222, 214, 0.22)';
          ctx.strokeStyle = 'rgba(210, 204, 192, 0.24)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-rx, 0);
          ctx.quadraticCurveTo(0, -ry, rx, 0);
          ctx.quadraticCurveTo(0, ry, -rx, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        };

        drawLeaf(-50, 44, -0.75, 28, 12);
        drawLeaf(-22, 54, 0.42, 26, 11);
        drawLeaf(10, -24, -1.05, 30, 12);
        drawLeaf(44, 48, 0.58, 24, 10);
        drawLeaf(36, -54, -0.28, 24, 10);

        // Soft embossed 5-petal alabaster blossoms
        const drawFlower = (fx: number, fy: number, r: number) => {
          ctx.save();
          ctx.translate(fx, fy);
          for (let p = 0; p < 5; p++) {
            ctx.save();
            ctx.rotate((p * Math.PI * 2) / 5);
            ctx.fillStyle = 'rgba(236, 232, 224, 0.28)';
            ctx.strokeStyle = 'rgba(214, 206, 192, 0.26)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.ellipse(0, -r * 0.62, r * 0.38, r * 0.62, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          ctx.fillStyle = 'rgba(226, 208, 174, 0.34)';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        drawFlower(58, -62, 28);
        drawFlower(-28, -26, 20);
        drawFlower(54, 64, 18);

        ctx.restore();
      }
    }
  } else if (variant === 'cream_vestibule') {
    // Seamless luminous pearl-white stone door surface (zero grey grid lines!)
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#fcfdfb');
    grad.addColorStop(0.5, '#f7f8f6');
    grad.addColorStop(1, '#fafbf9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  } else if (variant === 'terrazzo_floor') {
    // Bright anti-slip light-grey porcelain/terrazzo floor grid
    ctx.fillStyle = '#e2e6ea';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      const fx = (i * 73) % 512;
      const fy = (i * 137) % 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(130, 140, 150, 0.16)' : 'rgba(255, 255, 255, 0.38)';
      ctx.fillRect(fx, fy, 3, 3);
    }
    ctx.strokeStyle = 'rgba(154, 164, 176, 0.42)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  } else if (variant === 'slate_tile') {
    // Matte architectural slate-grey wall tiles behind stalls (unified for both Men's & Women's)
    ctx.fillStyle = '#5a6472';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(38, 44, 52, 0.48)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  } else if (variant === 'white_tile') {
    // Crisp bright off-white rectangular ceramic wall tiles (unified for both Men's & Women's)
    ctx.fillStyle = '#f2f4f7';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(186, 194, 204, 0.52)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= 512; y += 85) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    for (let x = 0; x <= 512; x += 170) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
  } else {
    // Rich luxury Smoked Walnut / Espresso satin vertical wood grain for upscale mall doors & partitions
    const bgGrad = ctx.createLinearGradient(0, 0, 512, 0);
    bgGrad.addColorStop(0, '#4d392e');
    bgGrad.addColorStop(0.5, '#594235');
    bgGrad.addColorStop(1, '#4a362b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 6) {
      const wave = Math.sin(x * 0.13) * 0.5 + 0.5;
      ctx.fillStyle =
        x % 12 === 0
          ? `rgba(34, 22, 16, ${(0.18 + wave * 0.10).toFixed(2)})`
          : `rgba(116, 86, 66, ${(0.10 + wave * 0.08).toFixed(2)})`;
      ctx.fillRect(x, 0, 4, 512);
    }
    // Fine luxury cathedral pore hairlines
    ctx.strokeStyle = 'rgba(28, 18, 12, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 10; x < 512; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 4, 170, x - 4, 340, x + 2, 512);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (variant === 'terrazzo_floor') tex.repeat.set(3, 7);
  else if (variant === 'white_floral_facade') tex.repeat.set(2, 2);
  else tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural seamless champagne-gold & ivory decorative botanical scroll border texture
 * used to ornament the Restroom main entrance portals ("đường hoa văn trang trí quanh cửa chính").
 */
function createEntranceOrnamentalTrimTexture(orientation: 'vertical' | 'horizontal'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = orientation === 'vertical' ? 256 : 1024;
  canvas.height = orientation === 'vertical' ? 1024 : 256;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // Sleek pearlescent bright silver-steel molding ground
  const bg = ctx.createLinearGradient(0, 0, orientation === 'vertical' ? W : 0, orientation === 'vertical' ? 0 : H);
  bg.addColorStop(0, '#cfd8e3');
  bg.addColorStop(0.18, '#e8eef5');
  bg.addColorStop(0.5, '#f8fafc');
  bg.addColorStop(0.82, '#e8eef5');
  bg.addColorStop(1, '#cfd8e3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const drawLuxuryMolding = (len: number, thick: number) => {
    // Clean double hairline bright brushed-steel bevel lines
    ctx.fillStyle = '#aeb9c7';
    ctx.fillRect(0, 14, len, 6);
    ctx.fillRect(0, thick - 20, len, 6);
    ctx.fillStyle = '#d5dde7';
    ctx.fillRect(0, 26, len, 3);
    ctx.fillRect(0, thick - 29, len, 3);

    // Subtle recessed architectural fluting & delicate minimal steel-diamond reliefs
    const mid = thick * 0.5;
    const step = 128;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(len, mid);
    ctx.stroke();

    for (let p = 0; p < len; p += step) {
      const cx = p + step * 0.5;
      ctx.save();
      ctx.translate(cx, mid);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.78)';
      ctx.fillStyle = 'rgba(241, 245, 249, 0.75)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.lineTo(0, -18);
      ctx.lineTo(28, 0);
      ctx.lineTo(0, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(0, -7);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 7);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
      ctx.beginPath();
      ctx.arc(-44, 0, 3.5, 0, Math.PI * 2);
      ctx.arc(44, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  if (orientation === 'horizontal') {
    drawLuxuryMolding(W, H);
  } else {
    ctx.save();
    ctx.translate(W, 0);
    ctx.rotate(Math.PI / 2);
    drawLuxuryMolding(H, W);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (orientation === 'horizontal') tex.repeat.set(4.0, 1);
  else tex.repeat.set(1, 2.0);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Luminous pearl-ivory satin door texture with faint champagne-gold royal baroque/damask motifs
 * ("cửa màu sáng và sang trọng hơn, có hoa văn họa tiết hoàng gia mờ nhạt").
 */
function createRoyalLightDoorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const W = 512;
  const H = 1024;

  // Luminous warm pearl-ivory satin lacquer gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#fdfbf7');
  bg.addColorStop(0.45, '#f7f1e6');
  bg.addColorStop(1, '#faf6ee');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Ultra-soft vertical pearl sheen bands
  for (let x = 0; x < W; x += 8) {
    const wave = Math.sin(x * 0.05) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.06 + wave * 0.08).toFixed(3)})`;
    ctx.fillRect(x, 0, 4, H);
  }

  // Outer & inner royal double-fillet molded frame (faint champagne gold)
  ctx.strokeStyle = 'rgba(196, 165, 108, 0.34)';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 36, W - 64, H - 72);
  ctx.strokeStyle = 'rgba(196, 165, 108, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(46, 50, W - 92, H - 100);

  // Subtle corner royal scroll flourishes (all 4 corners)
  const drawCornerScroll = (cx: number, cy: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.strokeStyle = 'rgba(192, 160, 102, 0.32)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.bezierCurveTo(6, 20, 20, 6, 56, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, 42);
    ctx.quadraticCurveTo(22, 22, 42, 12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(202, 172, 114, 0.30)';
    ctx.beginPath();
    ctx.arc(16, 16, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawCornerScroll(46, 50, 1, 1);
  drawCornerScroll(W - 46, 50, -1, 1);
  drawCornerScroll(46, H - 50, 1, -1);
  drawCornerScroll(W - 46, H - 50, -1, -1);

  // Faint royal damask medallion & crown scrollwork in upper and lower door panels
  const drawRoyalMedallion = (mx: number, my: number, scale: number) => {
    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(scale, scale);

    // Soft radial champagne aura behind crest
    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 118);
    glow.addColorStop(0, 'rgba(222, 198, 150, 0.16)');
    glow.addColorStop(1, 'rgba(222, 198, 150, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.fill();

    // Symmetrical baroque oval cartouche
    ctx.strokeStyle = 'rgba(190, 158, 100, 0.25)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 64, 92, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(190, 158, 100, 0.18)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 50, 74, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Symmetrical acanthus scrollwork in 4 quadrants
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        ctx.save();
        ctx.scale(sx, sy);
        ctx.strokeStyle = 'rgba(188, 156, 98, 0.24)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.bezierCurveTo(26, -24, 38, -56, 12, -68);
        ctx.bezierCurveTo(-4, -74, 8, -94, 34, -96);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(16, -8);
        ctx.bezierCurveTo(54, -18, 84, -46, 78, -82);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Center delicate 4-petal royal fleur motif
    ctx.fillStyle = 'rgba(196, 166, 108, 0.22)';
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 2);
      ctx.beginPath();
      ctx.ellipse(0, -24, 8, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();

    // Tiny subtle royal crown finial above medallion
    ctx.strokeStyle = 'rgba(190, 158, 100, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, -104);
    ctx.lineTo(-16, -122);
    ctx.lineTo(-6, -110);
    ctx.lineTo(0, -128);
    ctx.lineTo(6, -110);
    ctx.lineTo(16, -122);
    ctx.lineTo(22, -104);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  };

  drawRoyalMedallion(W * 0.5, H * 0.30, 1.05);
  drawRoyalMedallion(W * 0.5, H * 0.72, 0.96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Luxury glowing projecting Restroom blade sign:
 * - Male: Deep Royal Blue (#14387d) with smooth rounded white pill-style silhouette
 * - Female: Elegant Rose Pink (#e14b88) with smooth rounded white pill-style silhouette
 */
function createGenderBladeSignTexture(gender: 'male' | 'female'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 512);
  if (gender === 'female') {
    grad.addColorStop(0, '#f472b6');
    grad.addColorStop(0.55, '#e14b88');
    grad.addColorStop(1, '#be185d');
  } else {
    grad.addColorStop(0, '#1e40af');
    grad.addColorStop(0.55, '#14387d');
    grad.addColorStop(1, '#0c2352');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle champagne-gold luxury inner border
  ctx.strokeStyle = 'rgba(254, 232, 182, 0.58)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(14, 14, 228, 484, 24);
  ctx.stroke();

  // Smooth rounded white pictogram
  ctx.fillStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';

  // Perfectly round head
  ctx.beginPath();
  ctx.arc(128, 120, 32, 0, Math.PI * 2);
  ctx.fill();

  if (gender === 'female') {
    // Graceful rounded A-line dress
    ctx.beginPath();
    ctx.moveTo(104, 168);
    ctx.quadraticCurveTo(128, 162, 152, 168);
    ctx.quadraticCurveTo(166, 174, 172, 198);
    ctx.quadraticCurveTo(186, 256, 196, 304);
    ctx.quadraticCurveTo(198, 320, 182, 322);
    ctx.lineTo(74, 322);
    ctx.quadraticCurveTo(58, 320, 60, 304);
    ctx.quadraticCurveTo(70, 256, 84, 198);
    ctx.quadraticCurveTo(90, 174, 104, 168);
    ctx.closePath();
    ctx.fill();

    // Smooth capsule arms
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(92, 186);
    ctx.lineTo(58, 266);
    ctx.moveTo(164, 186);
    ctx.lineTo(198, 266);
    ctx.stroke();

    // Smooth capsule legs
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(108, 320);
    ctx.lineTo(108, 418);
    ctx.moveTo(148, 320);
    ctx.lineTo(148, 418);
    ctx.stroke();
  } else {
    // Smooth rounded athletic torso
    ctx.beginPath();
    ctx.roundRect(84, 166, 88, 146, [28, 28, 18, 18]);
    ctx.fill();

    // Smooth capsule arms
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(76, 186);
    ctx.lineTo(64, 286);
    ctx.moveTo(180, 186);
    ctx.lineTo(192, 286);
    ctx.stroke();

    // Smooth capsule legs
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(106, 304);
    ctx.lineTo(106, 418);
    ctx.moveTo(150, 304);
    ctx.lineTo(150, 418);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Shared smoothly beveled 3D extruded torso/dress & pill-plaque geometries for luxury rounded pictograms.
 */
function createRoundedPictogramGeos() {
  // Luxury vertical pill backplate shape
  const plaqueShape = new THREE.Shape();
  const pw = 0.25;
  const ph = 0.48;
  const pr = 0.16;
  plaqueShape.moveTo(-pw + pr, -ph);
  plaqueShape.lineTo(pw - pr, -ph);
  plaqueShape.quadraticCurveTo(pw, -ph, pw, -ph + pr);
  plaqueShape.lineTo(pw, ph - pr);
  plaqueShape.quadraticCurveTo(pw, ph, pw - pr, ph);
  plaqueShape.lineTo(-pw + pr, ph);
  plaqueShape.quadraticCurveTo(-pw, ph, -pw, ph - pr);
  plaqueShape.lineTo(-pw, -ph + pr);
  plaqueShape.quadraticCurveTo(-pw, -ph, -pw + pr, -ph);

  const plaqueGeo = new THREE.ExtrudeGeometry(plaqueShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 4
  });
  plaqueGeo.center();

  // Male smoothly rounded broad-shoulder torso
  const maleTorso = new THREE.Shape();
  maleTorso.moveTo(-0.072, -0.11);
  maleTorso.lineTo(0.072, -0.11);
  maleTorso.quadraticCurveTo(0.095, -0.11, 0.098, -0.08);
  maleTorso.lineTo(0.106, 0.095);
  maleTorso.quadraticCurveTo(0.106, 0.145, 0.056, 0.148);
  maleTorso.lineTo(-0.056, 0.148);
  maleTorso.quadraticCurveTo(-0.106, 0.145, -0.106, 0.095);
  maleTorso.lineTo(-0.098, -0.08);
  maleTorso.quadraticCurveTo(-0.095, -0.11, -0.072, -0.11);

  const maleTorsoGeo = new THREE.ExtrudeGeometry(maleTorso, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.010,
    bevelSegments: 4
  });
  maleTorsoGeo.center();

  // Female graceful curved hourglass A-line dress
  const femaleDress = new THREE.Shape();
  femaleDress.moveTo(-0.132, -0.135);
  femaleDress.quadraticCurveTo(0, -0.152, 0.132, -0.135);
  femaleDress.quadraticCurveTo(0.152, -0.130, 0.144, -0.104);
  femaleDress.bezierCurveTo(0.118, -0.02, 0.082, 0.045, 0.084, 0.108);
  femaleDress.quadraticCurveTo(0.084, 0.146, 0.044, 0.150);
  femaleDress.lineTo(-0.044, 0.150);
  femaleDress.quadraticCurveTo(-0.084, 0.146, -0.084, 0.108);
  femaleDress.bezierCurveTo(-0.082, 0.045, -0.118, -0.02, -0.144, -0.104);
  femaleDress.quadraticCurveTo(-0.152, -0.130, -0.132, -0.135);

  const femaleDressGeo = new THREE.ExtrudeGeometry(femaleDress, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.010,
    bevelSegments: 4
  });
  femaleDressGeo.center();

  return { plaqueGeo, maleTorsoGeo, femaleDressGeo };
}

/**
 * Luxury Sculpted 3D Wall-Mounted Pictogram:
 * - Male: Deep Royal Blue (#14387d) with smooth rounded sphere head & capsule/beveled shapes
 * - Female: Elegant Rose Pink (#e14b88) with smooth rounded sphere head & curved A-line dress
 * - Mounted on an ivory-pearl & brushed champagne-gold rounded pill medallion!
 */
function SculptedPictogram3D({
  position,
  rotationY = 0,
  gender
}: {
  position: [number, number, number];
  rotationY?: number;
  gender: 'male' | 'female';
}) {
  const { plaqueGeo, maleTorsoGeo, femaleDressGeo } = useMemo(() => createRoundedPictogramGeos(), []);
  useEffect(() => {
    return () => {
      plaqueGeo.dispose();
      maleTorsoGeo.dispose();
      femaleDressGeo.dispose();
    };
  }, [plaqueGeo, maleTorsoGeo, femaleDressGeo]);

  const col = gender === 'female' ? '#e14b88' : '#14387d';
  const emissiveCol = gender === 'female' ? '#f472b6' : '#1d4ed8';

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Outer Bright Brushed-Steel Pill Halo Frame */}
      <mesh position={[0, 0.04, -0.022]} scale={[1.055, 1.032, 0.85]}>
        <primitive object={plaqueGeo} attach="geometry" />
        <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
      </mesh>
      {/* Luminous Satin Pearl-Ivory Rounded Pill Backplate */}
      <mesh position={[0, 0.04, -0.014]} receiveShadow>
        <primitive object={plaqueGeo} attach="geometry" />
        <meshStandardMaterial color="#fcfaf5" roughness={0.22} metalness={0.05} />
      </mesh>

      {/* Smooth Domed Spherical Head (bo tròn đầu mềm mại, sang trọng) */}
      <mesh position={[0, 0.34, 0.020]} scale={[1, 1, 0.56]} castShadow>
        <sphereGeometry args={[0.072, 24, 18]} />
        <meshStandardMaterial
          color={col}
          emissive={emissiveCol}
          emissiveIntensity={0.08}
          roughness={0.20}
          metalness={0.26}
        />
      </mesh>

      {gender === 'female' ? (
        <group position={[0, 0, 0.018]}>
          {/* Smoothly Beveled Curved A-Line Dress */}
          <mesh position={[0, 0.095, 0]} castShadow>
            <primitive object={femaleDressGeo} attach="geometry" />
            <meshStandardMaterial
              color={col}
              emissive={emissiveCol}
              emissiveIntensity={0.08}
              roughness={0.20}
              metalness={0.26}
            />
          </mesh>
          {/* Smooth Capsule Arms */}
          <mesh position={[-0.128, 0.135, 0]} rotation={[0, 0, -0.34]} castShadow>
            <capsuleGeometry args={[0.023, 0.17, 10, 16]} />
            <meshStandardMaterial color={col} roughness={0.20} metalness={0.26} />
          </mesh>
          <mesh position={[0.128, 0.135, 0]} rotation={[0, 0, 0.34]} castShadow>
            <capsuleGeometry args={[0.023, 0.17, 10, 16]} />
            <meshStandardMaterial color={col} roughness={0.20} metalness={0.26} />
          </mesh>
          {/* Smooth Capsule Legs */}
          <mesh position={[-0.046, -0.175, 0]} castShadow>
            <capsuleGeometry args={[0.026, 0.19, 10, 16]} />
            <meshStandardMaterial color={col} roughness={0.20} metalness={0.26} />
          </mesh>
          <mesh position={[0.046, -0.175, 0]} castShadow>
            <capsuleGeometry args={[0.026, 0.19, 10, 16]} />
            <meshStandardMaterial color={col} roughness={0.20} metalness={0.26} />
          </mesh>
        </group>
      ) : (
        <group position={[0, 0, 0.018]}>
          {/* Smoothly Beveled Rounded-Shoulder Male Torso */}
          <mesh position={[0, 0.105, 0]} castShadow>
            <primitive object={maleTorsoGeo} attach="geometry" />
            <meshStandardMaterial
              color={col}
              emissive={emissiveCol}
              emissiveIntensity={0.08}
              roughness={0.20}
              metalness={0.30}
            />
          </mesh>
          {/* Smooth Capsule Arms */}
          <mesh position={[-0.142, 0.11, 0]} rotation={[0, 0, -0.08]} castShadow>
            <capsuleGeometry args={[0.024, 0.19, 10, 16]} />
            <meshStandardMaterial color={col} roughness={0.20} metalness={0.30} />
          </mesh>
          <mesh position={[0.142, 0.11, 0]} rotation={[0, 0, 0.08]} castShadow>
            <capsuleGeometry args={[0.024, 0.19, 10, 16]} />
            <meshStandardMaterial color={col} roughness={0.20} metalness={0.30} />
          </mesh>
          {/* Smooth Capsule Legs */}
          <mesh position={[-0.052, -0.165, 0]} castShadow>
            <capsuleGeometry args={[0.031, 0.21, 10, 16]} />
            <meshStandardMaterial color={col} roughness={0.20} metalness={0.30} />
          </mesh>
          <mesh position={[0.052, -0.165, 0]} castShadow>
            <capsuleGeometry args={[0.031, 0.21, 10, 16]} />
            <meshStandardMaterial color={col} roughness={0.20} metalness={0.30} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Blender-sculpted White Porcelain Wall-Hung Toilet + Chrome Flushometer + TP Holder + Bin
 */
function SculptedPorcelainToilet({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.34, -0.28]} castShadow>
        <boxGeometry args={[0.36, 0.32, 0.12]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.14} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.34, 0.02]} scale={[0.92, 0.85, 1.24]} castShadow>
        <sphereGeometry args={[0.20, 18, 14, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58]} />
        <meshStandardMaterial color="#ffffff" roughness={0.10} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.42, 0.03]} rotation={[Math.PI / 2, 0, 0]} scale={[0.92, 1.22, 1]}>
        <torusGeometry args={[0.165, 0.032, 10, 22]} />
        <meshStandardMaterial color="#ffffff" roughness={0.14} />
      </mesh>
      <mesh position={[0, 0.68, -0.22]}>
        <cylinderGeometry args={[0.018, 0.018, 0.44, 10]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.12} />
      </mesh>
      <mesh position={[0, 0.90, -0.22]}>
        <cylinderGeometry args={[0.038, 0.038, 0.08, 12]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0.08, 0.88, -0.22]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.01, 0.01, 0.12, 8]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0, 1.05, -0.32]}>
        <boxGeometry args={[0.22, 0.14, 0.015]} />
        <meshStandardMaterial color="#d4dce6" metalness={0.85} roughness={0.2} />
      </mesh>
      <mesh position={[0.38, 0.68, 0.05]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.09, 0.09, 0.11, 14]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.86} roughness={0.22} />
      </mesh>
      <mesh position={[-0.36, 0.15, -0.05]}>
        <cylinderGeometry args={[0.10, 0.09, 0.30, 14]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.25} />
      </mesh>
    </group>
  );
}

/**
 * Shared concave lathe geometry for wall-mounted Men's ceramic urinals:
 * Thick rolled outer ceramic rim curving smoothly INWARD into a deep hollow rounded basin cavity.
 */
function createConcaveUrinalShellGeo(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),    // Back wall center
    new THREE.Vector2(0.175, 0.0),    // Wall mounting flange
    new THREE.Vector2(0.205, 0.06),   // Outer ceramic shell swelling smoothly
    new THREE.Vector2(0.218, 0.145),  // Widest outer rounded ceramic body
    new THREE.Vector2(0.206, 0.215),  // Tapering into front lip
    new THREE.Vector2(0.192, 0.250),  // Outer edge of rolled porcelain rim
    new THREE.Vector2(0.174, 0.264),  // Peak of rolled glossy front rim
    new THREE.Vector2(0.155, 0.248),  // Inner edge of rolled rim
    new THREE.Vector2(0.146, 0.196),  // Inner wall sloping deeply inward
    new THREE.Vector2(0.128, 0.122),  // Deep concave ceramic basin
    new THREE.Vector2(0.088, 0.068),  // Recessed inner bowl curve
    new THREE.Vector2(0.038, 0.048),  // Deep back center
    new THREE.Vector2(0.001, 0.044)   // Closed center
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Deep recessed inner ceramic bowl liner (curved inward) so the concave interior reads clearly under lighting.
 */
function createConcaveUrinalInnerCavityGeo(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.050),
    new THREE.Vector2(0.055, 0.056),
    new THREE.Vector2(0.105, 0.086),
    new THREE.Vector2(0.135, 0.142),
    new THREE.Vector2(0.148, 0.208)
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Blender-sculpted Concave Wall-Hung Men's Ceramic Urinal (recessed inward into rounded wall bowl!)
 * + Chrome Top Water Spreader + Drain Strainer + Infrared Flush Sensor + Privacy Fin
 */
function SculptedMensUrinal({
  position,
  shellGeo,
  cavityGeo,
  showDividerRight = true
}: {
  position: [number, number, number];
  shellGeo: THREE.LatheGeometry;
  cavityGeo: THREE.LatheGeometry;
  showDividerRight?: boolean;
}) {
  return (
    <group position={position}>
      {/* Sculpted glossy white rounded porcelain outer shell + deeply recessed inward basin */}
      <mesh
        geometry={shellGeo}
        position={[0, 0.03, 0.01]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[0.96, 1.0, 1.34]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#ffffff" roughness={0.10} metalness={0.05} />
      </mesh>
      {/* Recessed inner bowl glazed shading liner so inward concavity reads cleanly from every angle */}
      <mesh
        geometry={cavityGeo}
        position={[0, 0.03, 0.016]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[0.93, 1.0, 1.30]}
      >
        <meshStandardMaterial color="#dde6ef" roughness={0.14} metalness={0.04} side={THREE.DoubleSide} />
      </mesh>
      {/* Recessed bottom catch-shelf & brushed-chrome circular drain strainer inside bowl */}
      <mesh position={[0, -0.175, 0.125]} rotation={[0.28, 0, 0]}>
        <cylinderGeometry args={[0.046, 0.036, 0.018, 16]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, -0.168, 0.127]} rotation={[0.28, 0, 0]}>
        <cylinderGeometry args={[0.028, 0.028, 0.008, 12]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.28} />
      </mesh>
      {/* Recessed upper ceramic water-spreader nozzle inside top of bowl */}
      <mesh position={[0, 0.215, 0.115]} rotation={[Math.PI * 0.35, 0, 0]}>
        <cylinderGeometry args={[0.022, 0.016, 0.042, 12]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
      </mesh>
      {/* Top chrome flush spud pipe & wall infrared sensor box */}
      <mesh position={[0, 0.43, 0.08]}>
        <cylinderGeometry args={[0.016, 0.016, 0.24, 10]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0, 0.57, 0.02]}>
        <boxGeometry args={[0.12, 0.12, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
      </mesh>
      <mesh position={[0, 0.57, 0.034]}>
        <boxGeometry args={[0.045, 0.045, 0.008]} />
        <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.72} />
      </mesh>
      {/* Frosted privacy divider fin between adjacent urinals (never occluded!) */}
      {showDividerRight && (
        <mesh
          name="wc-stall-privacy-urinal-fin"
          userData={{ occlusionExempt: true }}
          frustumCulled={false}
          position={[0.42, 0.08, 0.22]}
          castShadow
        >
          <boxGeometry args={[0.03, 0.96, 0.44]} />
          <meshStandardMaterial color="#b0bac6" roughness={0.30} metalness={0.55} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Recessed Brushed-Stainless Automatic Hand Dryer + Paper Towel / Waste Bin Wall Cabinet
 */
function RecessedHandDryerCabinet({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 1.02, 0]}>
        <boxGeometry args={[0.46, 1.56, 0.06]} />
        <meshStandardMaterial color="#b9c2cc" metalness={0.86} roughness={0.24} />
      </mesh>
      <mesh position={[0, 1.38, 0.025]}>
        <boxGeometry args={[0.36, 0.52, 0.04]} />
        <meshStandardMaterial color="#6e7885" roughness={0.38} metalness={0.45} />
      </mesh>
      <mesh position={[0, 1.44, 0.10]} castShadow>
        <boxGeometry args={[0.24, 0.26, 0.14]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.16} />
      </mesh>
      <mesh position={[0, 1.33, 0.14]}>
        <boxGeometry args={[0.14, 0.02, 0.04]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.2} />
      </mesh>
      <mesh position={[0, 0.62, 0.032]}>
        <boxGeometry args={[0.34, 0.46, 0.02]} />
        <meshStandardMaterial color="#9aa3ad" metalness={0.82} roughness={0.28} />
      </mesh>
    </group>
  );
}

/**
 * Seated Male/Female NPC occupying a closed restroom stall.
 * - When the player kicks the stall door down: panics, waves both arms & shakes head (NO overhead text box!).
 * - When the player leaves and the door stands back up & closes: lifts arms during recovery, then settles back calmly.
 */
function OccupiedStallPanicNpc({ stall }: { stall: RestroomStallSpec }) {
  const rigRefs = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    leftArm: null,
    rightArm: null,
    leftForearm: null,
    rightForearm: null,
    leftLeg: null,
    rightLeg: null,
    leftCalf: null,
    rightCalf: null,
    faceMat: null
  });
  const appliedExprRef = useRef<'neutral' | 'surprised'>('neutral');

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: stall.npcSeed,
        role: 'customer',
        gender: stall.gender,
        hairStyle: stall.gender === 'male' ? 'short_neat' : 'long_straight',
        propKind: 'none'
      }),
    [stall.npcSeed, stall.gender]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const rt = liveRestroomState.stalls[stall.id];
    const rig = rigRefs.current;
    if (!rt) return;

    const isPanicking = rt.npcPanicking || rt.doorState === 'kicked';
    const isRecovering = rt.doorState === 'recovering';

    const desiredExpr: 'neutral' | 'surprised' = isPanicking ? 'surprised' : 'neutral';
    if (desiredExpr !== appliedExprRef.current && rig.faceMat) {
      appliedExprRef.current = desiredExpr;
      rig.faceMat.map = exprTextures[desiredExpr];
      rig.faceMat.needsUpdate = true;
    }

    if (isPanicking) {
      // Frantic seated panic: torso recoils back, head shakes violently, arms wave wildly covering face/chest!
      const wave = Math.sin(t * 17.5 + stall.index);
      const wave2 = Math.cos(t * 15.0 + stall.index);
      if (rig.torso) {
        rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, -0.22 + Math.sin(t * 12) * 0.06, dt * 14);
        rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, wave * 0.09, dt * 14);
      }
      if (rig.head) {
        rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, wave * 0.34, dt * 16);
        rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, -0.14 + Math.abs(wave2) * 0.14, dt * 14);
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -2.15 + wave * 0.45, dt * 16);
        rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.45 + wave2 * 0.25, dt * 16);
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -2.15 - wave * 0.45, dt * 16);
        rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.45 - wave2 * 0.25, dt * 16);
      }
      if (rig.leftForearm) {
        rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, -1.15 + wave2 * 0.35, dt * 16);
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -1.15 - wave2 * 0.35, dt * 16);
      }
    } else if (isRecovering) {
      // NPC leans forward reaching both arms out to stand the knocked-down door back up and pull it shut!
      if (rig.torso) {
        rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.34, dt * 8);
        rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, dt * 8);
      }
      if (rig.head) {
        rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, dt * 10);
        rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.12, dt * 10);
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -1.35, dt * 9);
        rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.08, dt * 9);
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -1.35, dt * 9);
        rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.08, dt * 9);
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, -0.35, dt * 9);
      if (rig.rightForearm) rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -0.35, dt * 9);
    } else {
      // Quietly seated on toilet scrolling/resting
      if (rig.torso) {
        rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.10, dt * 6);
        rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, dt * 6);
      }
      if (rig.head) {
        rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, dt * 6);
        rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.24, dt * 6);
      }
      const driftL = Math.sin(t * 0.42 + stall.npcSeed) * 0.045;
      const driftR = Math.cos(t * 0.37 + stall.npcSeed) * 0.045;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.56 + driftL, dt * 6);
        rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.09, dt * 6);
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.60 + driftR, dt * 6);
        rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.09, dt * 6);
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, -0.96 + driftR * 0.5, dt * 6);
      if (rig.rightForearm) rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -1.04 + driftL * 0.5, dt * 6);
    }
  });

  // Positioned cleanly on top of SculptedPorcelainToilet inside stall local coordinates (-0.41, 0, 0) via exact seatHeight
  return (
    <group position={[-0.41, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
      <ChibiAvatar
        palette={palette}
        initialTexture={exprTextures.neutral}
        rigRefs={rigRefs}
        pose="seated"
        seatHeight={stall.seatHeight}
      />
    </group>
  );
}

interface DebrisChunkSpec {
  id: number;
  sx: number;
  sy: number;
  sz: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  startY: number;
  startZ: number;
}

const DOOR_DEBRIS_CHUNKS: DebrisChunkSpec[] = Array.from({ length: 12 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 1.3);
  const s2 = Math.cos(i * 78.233 + 2.1);
  return {
    id: i,
    sx: 0.045,
    sy: 0.14 + (i % 4) * 0.08,
    sz: 0.12 + ((i * 3) % 4) * 0.09,
    vx: -1.6 - Math.abs(s1) * 1.4,
    vy: 1.4 + Math.abs(s2) * 2.2,
    vz: s1 * 1.35,
    rx: 4.5 + s2 * 5.0,
    ry: 3.5 + s1 * 4.5,
    rz: 5.0 + s1 * 4.0,
    startY: 0.55 + (i % 5) * 0.30,
    startZ: -0.52 + (i / 11) * 1.04
  };
});

/**
 * Unified Warm Light-Oak Restroom Stall (identical sleek Men's style used in BOTH Men's & Women's WC):
 * - Permanent, zero-flicker privacy partition walls (occlusionExempt + frustumCulled={false} + exact stall spacing)
 * - Smooth animated swinging door when open or during player enter/exit
 * - Dramatic kick-down shattering door flight + 12 tumbling wood splinters when kicked
 * - Automatic door stand-up & close by the stall NPC once the player leaves the restroom!
 */
function InteractiveRestroomStall({
  stall,
  lightOakTex
}: {
  stall: RestroomStallSpec;
  lightOakTex: THREE.CanvasTexture;
}) {
  const doorHingeRef = useRef<THREE.Group>(null);
  const doorPanelRef = useRef<THREE.Group>(null);
  const latchMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const debrisRefs = useRef<Array<THREE.Mesh | null>>([]);

  // Exact per-gender half-bay width so Men's (1.50m pitch) and Women's (1.70m pitch) partitions join seamlessly!
  const halfBay = stall.gender === 'female' ? 0.85 : 0.75;
  const doorHalfW = halfBay - 0.04;
  const doorWidth = doorHalfW * 2;
  const dividerZ = halfBay;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const rt = liveRestroomState.stalls[stall.id];
    if (!rt) return;

    // Update red/green occupancy indicator dot
    if (latchMatRef.current) {
      const occupied =
        rt.doorState === 'closed' ||
        rt.doorState === 'recovering' ||
        (liveRestroomState.toiletSession.active && liveRestroomState.toiletSession.stallId === stall.id);
      latchMatRef.current.color.set(occupied ? '#ef4444' : '#22c55e');
      latchMatRef.current.emissive.set(occupied ? '#dc2626' : '#16a34a');
    }

    // Auto-recover kicked stall door once the player walks outside the restroom wing!
    if (rt.doorState === 'kicked') {
      const nowMs = performance.now();
      const kickedAgeSec = (nowMs - rt.kickedAtMs) / 1000;
      if (kickedAgeSec > 1.35) {
        const px = livePlayerTransform.x;
        const pz = livePlayerTransform.z;
        const dividerWorldZ = -41.0 + SHOP_SHIFT.northRowDz;
        const playerOutsideRestroom =
          px > -13.15 ||
          px < -19.2 ||
          pz < -48.7 + SHOP_SHIFT.northRowDz ||
          pz > -33.3 + SHOP_SHIFT.northRowDz;
        const playerSwitchedWing =
          (stall.gender === 'male' && pz > dividerWorldZ + 0.25) ||
          (stall.gender === 'female' && pz < dividerWorldZ - 0.25);
        const distFromDoor = Math.hypot(px - stall.doorWorldX, pz - stall.doorWorldZ);

        if (playerOutsideRestroom || playerSwitchedWing || distFromDoor > 5.8) {
          rt.doorState = 'recovering';
          rt.recoveryStartedAtMs = nowMs;
          rt.npcPanicking = false;
        }
      }
    }

    if (rt.doorState === 'recovering') {
      // Smooth 1.35s recovery: NPC stands the fallen door back upright onto its hinges (0..0.85s) & swings it shut (0.85..1.35s)
      const recElapsed = Math.max(0, (performance.now() - rt.recoveryStartedAtMs) / 1000);
      const liftT = Math.min(1, recElapsed / 0.85);
      const liftEase = 1 - Math.pow(1 - liftT, 2.5);
      const closeT = recElapsed > 0.85 ? Math.min(1, (recElapsed - 0.85) / 0.50) : 0;
      const closeEase = closeT * closeT * (3 - 2 * closeT);

      if (doorHingeRef.current) {
        doorHingeRef.current.position.set(
          THREE.MathUtils.lerp(0.76 - 0.78, 0.76, liftEase),
          THREE.MathUtils.lerp(0.06, 1.19, liftEase),
          THREE.MathUtils.lerp(-doorHalfW + 0.16, -doorHalfW, liftEase)
        );
        const uprightYaw = THREE.MathUtils.lerp(0.32, -0.52, liftEase);
        const finalYaw = THREE.MathUtils.lerp(uprightYaw, 0, closeEase);
        doorHingeRef.current.rotation.set(
          THREE.MathUtils.lerp(0.12, 0, liftEase),
          finalYaw,
          THREE.MathUtils.lerp(Math.PI * 0.5, 0, liftEase)
        );
      }
      if (doorPanelRef.current) {
        doorPanelRef.current.position.set(0, 0, doorHalfW);
        doorPanelRef.current.rotation.set(0, 0, 0);
      }
      // Hide splinter debris once door starts lifting back up
      for (let i = 0; i < DOOR_DEBRIS_CHUNKS.length; i++) {
        const m = debrisRefs.current[i];
        if (m) m.visible = false;
      }

      if (recElapsed >= 1.36) {
        rt.doorState = 'closed';
        rt.doorOpenProgress = 0;
        rt.targetOpenProgress = 0;
        rt.npcPanicking = false;
      }
    } else if (rt.doorState !== 'kicked') {
      // Smooth hinge swing (0 = closed flush, 1 = swung open cleanly)
      rt.doorOpenProgress = THREE.MathUtils.lerp(
        rt.doorOpenProgress,
        rt.targetOpenProgress,
        Math.min(1, dt * 8.5)
      );
      if (doorHingeRef.current) {
        doorHingeRef.current.position.set(0.76, 1.19, -doorHalfW);
        doorHingeRef.current.rotation.set(0, -rt.doorOpenProgress * 1.18, 0);
      }
      if (doorPanelRef.current) {
        doorPanelRef.current.position.set(0, 0, doorHalfW);
        doorPanelRef.current.rotation.set(0, 0, 0);
      }
      for (let i = 0; i < DOOR_DEBRIS_CHUNKS.length; i++) {
        const m = debrisRefs.current[i];
        if (m) m.visible = false;
      }
    } else {
      // KICKED DOWN: Door violently flies inward (-X) and slams flat onto the stall floor with bounce!
      const elapsed = Math.max(0, (performance.now() - rt.kickedAtMs) / 1000);
      const flightT = Math.min(1, elapsed / 0.42);
      const easeOut = 1 - Math.pow(1 - flightT, 2.4);
      const bounce =
        elapsed > 0.42 && elapsed < 0.72
          ? Math.abs(Math.sin(((elapsed - 0.42) / 0.30) * Math.PI)) * 0.09 * (1 - (elapsed - 0.42) / 0.30)
          : 0;

      if (doorHingeRef.current) {
        // Flies ~0.78m inward (-X) and drops flat to Y = 0.06m above tiles
        doorHingeRef.current.position.set(
          0.76 - easeOut * 0.78,
          THREE.MathUtils.lerp(1.19, 0.06, easeOut) + Math.sin(flightT * Math.PI) * 0.22 + bounce,
          -doorHalfW + easeOut * 0.16
        );
        doorHingeRef.current.rotation.set(
          easeOut * 0.12,
          easeOut * 0.32,
          easeOut * (Math.PI * 0.5)
        );
      }
      if (doorPanelRef.current) {
        doorPanelRef.current.position.set(0, 0, doorHalfW);
        doorPanelRef.current.rotation.set(0, 0, 0);
      }

      // 12 splintering wood chunks burst inward & bounce onto the floor
      for (let i = 0; i < DOOR_DEBRIS_CHUNKS.length; i++) {
        const m = debrisRefs.current[i];
        if (!m) continue;
        const ch = DOOR_DEBRIS_CHUNKS[i];
        m.visible = true;
        const tSim = Math.min(elapsed, 0.85);
        const px = 0.76 + ch.vx * Math.min(tSim, 0.48);
        const pyRaw = ch.startY + ch.vy * tSim - 0.5 * 9.8 * tSim * tSim;
        const py = Math.max(0.035, pyRaw);
        const pz = ch.startZ + ch.vz * Math.min(tSim, 0.48);
        m.position.set(Math.max(-0.62, px), py, THREE.MathUtils.clamp(pz, -halfBay + 0.12, halfBay - 0.12));
        const spinT = py > 0.04 ? tSim : 0.45;
        m.rotation.set(ch.rx * spinT, ch.ry * spinT, ch.rz * spinT);
      }
    }
  });

  return (
    <group position={[-17.85, 0, stall.localZ]} name={`wc-stall-${stall.id}`}>
      {/* Permanent, Always-Visible Smoked Walnut Privacy Side Divider Panel (NEVER occlusion-hidden or culled!) */}
      <mesh
        name={`wc-stall-privacy-div-s-${stall.id}`}
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[0.02, 1.19, dividerZ]}
        castShadow
      >
        <boxGeometry args={[1.52, 2.14, 0.05]} />
        <meshStandardMaterial map={lightOakTex} color="#7c6152" roughness={0.34} metalness={0.08} />
      </mesh>
      {/* Top North-end privacy divider panel for stall 0 so outer edge matches cleanly */}
      {stall.index === 0 && (
        <mesh
          name={`wc-stall-privacy-div-n-${stall.id}`}
          userData={{ occlusionExempt: true }}
          frustumCulled={false}
          position={[0.02, 1.19, -dividerZ]}
          castShadow
        >
          <boxGeometry args={[1.52, 2.14, 0.05]} />
          <meshStandardMaterial map={lightOakTex} color="#7c6152" roughness={0.34} metalness={0.08} />
        </mesh>
      )}

      {/* Hinged / Kickable / Auto-Recovering Smoked-Walnut Cubicle Door (also occlusionExempt so closed stalls stay private!) */}
      <group
        ref={doorHingeRef}
        name={`wc-stall-privacy-door-${stall.id}`}
        userData={{ occlusionExempt: true }}
        position={[0.76, 1.19, -doorHalfW]}
      >
        <group ref={doorPanelRef} position={[0, 0, doorHalfW]}>
          <mesh frustumCulled={false} castShadow>
            <boxGeometry args={[0.045, 2.14, doorWidth]} />
            <meshStandardMaterial map={lightOakTex} color="#826656" roughness={0.34} metalness={0.08} />
          </mesh>
          {/* Brushed champagne-gold latch, handle & occupancy dot */}
          <mesh position={[0.038, -0.10, doorHalfW - 0.16]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.026, 0.026, 0.036, 12]} />
            <meshStandardMaterial color="#d8c08a" metalness={0.86} roughness={0.20} />
          </mesh>
          <mesh position={[0.058, -0.02, doorHalfW - 0.16]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.014, 0.014, 0.01, 10]} />
            <meshStandardMaterial
              ref={latchMatRef}
              color={stall.initiallyOccupied ? '#ef4444' : '#22c55e'}
              emissive={stall.initiallyOccupied ? '#dc2626' : '#16a34a'}
              emissiveIntensity={0.9}
            />
          </mesh>
        </group>
      </group>

      {/* Flying Splintering Walnut Wood Debris when Door is Kicked Down */}
      {DOOR_DEBRIS_CHUNKS.map((ch, i) => (
        <mesh
          key={ch.id}
          ref={(el) => {
            debrisRefs.current[i] = el;
          }}
          visible={false}
          castShadow
        >
          <boxGeometry args={[ch.sx, ch.sy, ch.sz]} />
          <meshStandardMaterial map={lightOakTex} color="#7c6152" roughness={0.42} />
        </mesh>
      ))}

      {/* Brushed champagne-gold floor leg pedestals & continuous top headrail */}
      <mesh
        name={`wc-stall-privacy-leg-${stall.id}`}
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[0.76, 0.06, dividerZ]}
      >
        <cylinderGeometry args={[0.022, 0.026, 0.12, 10]} />
        <meshStandardMaterial color="#cfb482" metalness={0.86} roughness={0.22} />
      </mesh>
      <mesh
        name={`wc-stall-privacy-rail-${stall.id}`}
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[0.76, 2.29, 0]}
      >
        <boxGeometry args={[0.055, 0.055, halfBay * 2 + 0.06]} />
        <meshStandardMaterial color="#cfb482" metalness={0.86} roughness={0.22} />
      </mesh>

      {/* Blender-sculpted wall-hung white porcelain toilet inside stall */}
      <SculptedPorcelainToilet position={[-0.45, 0, 0]} rotationY={Math.PI / 2} />

      {/* Matching-gender seated NPC inside closed stalls (panics when kicked; stands door back up after player leaves!) */}
      {stall.initiallyOccupied && <OccupiedStallPanicNpc stall={stall} />}
    </group>
  );
}

/**
 * Animated running tap water jet & foamy splash ring when player washes hands at a specific sink.
 */
function AnimatedFaucetWater({
  sinkId,
  faucetOffsetZ
}: {
  sinkId: string;
  faucetOffsetZ: number;
}) {
  const jetRef = useRef<THREE.Mesh>(null);
  const splashRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const hw = liveRestroomState.handWash;
    const active = hw.active && hw.sinkId === sinkId;
    const t = state.clock.elapsedTime;
    if (jetRef.current) {
      jetRef.current.visible = active;
      if (active) {
        const pulse = 0.88 + Math.sin(t * 28) * 0.16;
        jetRef.current.scale.set(pulse, 1, pulse);
      }
    }
    if (splashRef.current) {
      splashRef.current.visible = active;
      if (active) {
        const r = 0.78 + Math.sin(t * 18) * 0.25;
        splashRef.current.scale.set(r, r, 1);
      }
    }
  });

  return (
    <group>
      <mesh ref={jetRef} position={[0, -0.025, faucetOffsetZ * 0.40]} visible={false}>
        <cylinderGeometry args={[0.008, 0.014, 0.24, 8]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          emissive="#7dd3fc"
          emissiveIntensity={0.55}
          transparent
          opacity={0.78}
          roughness={0.08}
        />
      </mesh>
      <mesh
        ref={splashRef}
        position={[0, -0.140, faucetOffsetZ * 0.24]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.025, 0.082, 16]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.76} />
      </mesh>
    </group>
  );
}

/**
 * Proximity-activated Real-Time Reflective Restroom Vanity Mirror:
 * Shows crisp live mirror reflections of the player & interior whenever stepping near/inside that WC wing,
 * and falls back to zero-cost gloss mirror glass when far away for silky 60fps across the mall.
 */
function RestroomVanityLiveMirror({
  gender,
  wallDir
}: {
  gender: 'male' | 'female';
  wallDir: number;
}) {
  const isMale = gender === 'male';
  const glassRef = useRef<THREE.Mesh>(null);
  const worldPosRef = useRef(new THREE.Vector3());
  const [isNear, setIsNear] = useState(false);
  const lastCheckRef = useRef(0);
  const isNearRef = useRef(false);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - lastCheckRef.current < 0.14 || !glassRef.current) return;
    lastCheckRef.current = t;

    glassRef.current.getWorldPosition(worldPosRef.current);
    const mx = worldPosRef.current.x;
    const mz = worldPosRef.current.z;
    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;

    // Closest point along the 3.52m wide mirror strip (only activates within ~1m on the front sink side!)
    const clampedX = Math.max(mx - 1.76, Math.min(px, mx + 1.76));
    const dx = px - clampedX;
    const dz = pz - mz;
    const onFrontSide = isMale ? dz < -0.05 : dz > 0.05;
    const distSq = dx * dx + dz * dz;

    // 1.32m enter (≈1m from vanity glass past sink basin) / 1.60m exit hysteresis
    const shouldActivate = isNearRef.current
      ? onFrontSide && distSq <= 2.56
      : onFrontSide && distSq <= 1.74;

    if (shouldActivate !== isNearRef.current) {
      isNearRef.current = shouldActivate;
      setIsNear(shouldActivate);
    }
  });

  return (
    <group>
      {/* Blush-white rear backing panel */}
      <mesh position={[0, 1.82, 0.336 * wallDir]}>
        <boxGeometry args={[3.56, 1.26, 0.016]} />
        <meshStandardMaterial color="#faf0f2" roughness={0.30} />
      </mesh>
      {/* Sparkling gold-plated perimeter frame */}
      <mesh
        name={`mirror-wc-frame-${gender}`}
        userData={{ occlusionExempt: true }}
        position={[0, 1.82, 0.318 * wallDir]}
      >
        <boxGeometry args={[3.62, 1.32, 0.026]} />
        <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} />
      </mesh>
      {/* Front mirror glass plane: sparkling silver-grey default, live reflection within ~1m */}
      <mesh
        ref={glassRef}
        name={`mirror-wc-glass-${gender}`}
        userData={{ occlusionExempt: true }}
        position={[0, 1.82, 0.300 * wallDir]}
        rotation={[0, isMale ? Math.PI : 0, 0]}
      >
        <planeGeometry args={[3.52, 1.22]} />
        {isNear ? (
          <MeshReflectorMaterial
            mirror={0.96}
            resolution={384}
            mixBlur={0}
            mixStrength={1.0}
            roughness={0.02}
            metalness={0.04}
            color="#f6faff"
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
    </group>
  );
}

/**
 * Unified Floating White Quartz Vanity Counter + Angled Brushed-Slate Apron + 3 Basins + Sensor Faucets
 * + Wall Soap Dispensers + Wide Panoramic Live-Reflective Mirror + Warm LED Top Halo.
 */
function UnifiedVanitySinkRow({
  gender
}: {
  gender: 'male' | 'female';
}) {
  const isMale = gender === 'male';
  const zPos = isMale ? -41.48 : -40.52;
  // Wall side along local +Z for Men (divider at -41.0), local -Z for Women (divider at -41.0)
  const wallDir = isMale ? 1 : -1;
  const sinks = RESTROOM_SINKS.filter((s) => s.gender === gender);

  return (
    <group position={[-16.45, 0, zPos]}>
      {/* Segmented floating thick white quartz countertop framing 3 genuine open sink cutouts (0.48m × 0.36m each)! */}
      {/* Rear faucet deck rail (wall side) */}
      <mesh position={[0, 0.84, 0.235 * wallDir]} castShadow receiveShadow>
        <boxGeometry args={[3.55, 0.14, 0.15]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.05} />
      </mesh>
      {/* Front user counter lip (corridor side) */}
      <mesh position={[0, 0.84, -0.255 * wallDir]} castShadow receiveShadow>
        <boxGeometry args={[3.55, 0.14, 0.11]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.05} />
      </mesh>
      {/* Left & Right end quartz segments */}
      {([-1.5825, 1.5825] as const).map((ex, ei) => (
        <mesh key={`q-end-${ei}`} position={[ex, 0.84, -0.02 * wallDir]} castShadow receiveShadow>
          <boxGeometry args={[0.385, 0.14, 0.36]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.05} />
        </mesh>
      ))}
      {/* 2 Inter-sink bridge quartz segments */}
      {([-0.575, 0.575] as const).map((bx, bi) => (
        <mesh key={`q-br-${bi}`} position={[bx, 0.84, -0.02 * wallDir]} castShadow receiveShadow>
          <boxGeometry args={[0.67, 0.14, 0.36]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.05} />
        </mesh>
      ))}
      {/* Angled brushed-slate under-counter modesty apron */}
      <mesh position={[0, 0.54, 0.19 * wallDir]} rotation={[0.24 * wallDir, 0, 0]}>
        <boxGeometry args={[3.50, 0.44, 0.04]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.55} roughness={0.32} />
      </mesh>
      {/* 3 Genuine Recessed Concave Hollow Porcelain Washbasins (`lõm lòng trong`), Chrome Sensor Faucets, Animated Water & Soap Dispensers */}
      {sinks.map((sink, si) => {
        const sx = [-1.15, 0, 1.15][si];
        return (
          <group key={sink.id} position={[sx, 0.915, 0]}>
            {/* Deep concave hollow white porcelain undermount sink bowl descending 14.5cm below countertop (Y = 0.77..0.915) */}
            <mesh
              geometry={getSharedHollowBowlGeo(0.25, 0.185, 0.165, 0.02, 0.012, 28)}
              position={[0, -0.165, -0.02 * wallDir]}
              scale={[1.02, 1, 0.76]}
              receiveShadow
            >
              <meshPhysicalMaterial
                color="#ffffff"
                roughness={0.10}
                metalness={0.04}
                clearcoat={0.85}
                clearcoatRoughness={0.08}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Recessed chrome pop-up drain & dark drain aperture at bottom of hollow sink bowl */}
            <mesh position={[0, -0.142, -0.02 * wallDir]}>
              <cylinderGeometry args={[0.032, 0.032, 0.008, 16]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.16} />
            </mesh>
            <mesh position={[0, -0.137, -0.02 * wallDir]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.020, 14]} />
              <meshStandardMaterial color="#1e293b" roughness={0.4} />
            </mesh>
            {/* Chrome sensor faucet angled toward hollow basin center */}
            <mesh position={[0, 0.08, 0.22 * wallDir]} rotation={[-0.45 * wallDir, 0, 0]}>
              <cylinderGeometry args={[0.015, 0.018, 0.16, 10]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.12} />
            </mesh>
            <AnimatedFaucetWater sinkId={sink.id} faucetOffsetZ={0.22 * wallDir} />
            {/* Wall-mounted white automatic soap dispenser */}
            <mesh position={[0.26, 0.24, 0.28 * wallDir]}>
              <boxGeometry args={[0.08, 0.16, 0.07]} />
              <meshStandardMaterial color="#ffffff" roughness={0.22} />
            </mesh>
          </group>
        );
      })}
      {/* Wide Panoramic Live-Reflective Mirror spanning vanity counter + warm LED halo */}
      <RestroomVanityLiveMirror gender={gender} wallDir={wallDir} />
      <mesh position={[0, 2.48, 0.28 * wallDir]}>
        <boxGeometry args={[3.58, 0.03, 0.05]} />
        <meshStandardMaterial color="#fff9eb" emissive="#ffe5a3" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

/**
 * Sleek Recessed Ivory-Stone & Hairline Champagne-Gold Architectural Portal Frame
 * surrounding the Restroom Main Entrance without clunky corner blocks.
 */
function RestroomEntranceOrnamentalBorder({
  horizTrimTex,
  vertTrimTex
}: {
  horizTrimTex: THREE.CanvasTexture;
  vertTrimTex: THREE.CanvasTexture;
}) {
  return (
    <group name="wc-entrance-ornamental-border">
      {/* ── Sleek Mitered Top Portal Frieze (Z ∈ [-45.78, -36.22] at Y = 3.41) ── */}
      <mesh position={[-12.885, 3.41, -41.0]}>
        <boxGeometry args={[0.046, 0.16, 9.56]} />
        <meshStandardMaterial map={horizTrimTex} roughness={0.18} metalness={0.78} />
      </mesh>
      {/* Crisp hairline bright brushed-steel upper & lower lintel beads */}
      <mesh position={[-12.868, 3.495, -41.0]}>
        <boxGeometry args={[0.036, 0.018, 9.59]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.90} roughness={0.16} />
      </mesh>
      <mesh position={[-12.868, 3.325, -41.0]}>
        <boxGeometry args={[0.036, 0.018, 9.26]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.90} roughness={0.16} />
      </mesh>
      {/* Clean steel soffit return & subtle recessed warm cove glow under the entrance lintel */}
      <mesh position={[-13.06, 3.33, -41.0]}>
        <boxGeometry args={[0.33, 0.022, 9.24]} />
        <meshStandardMaterial color="#d8e0ea" metalness={0.82} roughness={0.22} />
      </mesh>
      <mesh position={[-12.96, 3.318, -41.0]}>
        <boxGeometry args={[0.04, 0.012, 9.10]} />
        <meshStandardMaterial color="#ffffff" emissive="#f1f5f9" emissiveIntensity={1.25} />
      </mesh>

      {/* ── Sleek Full-Height Left & Right Portal Jambs (both outer piers & center vestibule piers!) ── */}
      {(
        [
          { pz: -45.69, innerSign: 1 },
          { pz: -42.535, innerSign: -1 },
          { pz: -39.465, innerSign: 1 },
          { pz: -36.31, innerSign: -1 }
        ] as const
      ).map(({ pz, innerSign }, idx) => (
        <group key={`portal-pilaster-${idx}`} position={[-12.885, 0, pz]}>
          {/* Flush bright brushed-steel portal trim band */}
          <mesh position={[0, 1.745, 0]}>
            <boxGeometry args={[0.046, 3.17, 0.16]} />
            <meshStandardMaterial map={vertTrimTex} roughness={0.18} metalness={0.78} />
          </mesh>
          {/* Twin hairline bright brushed-steel edge beads */}
          <mesh position={[0.017, 1.745, -0.088]}>
            <boxGeometry args={[0.036, 3.17, 0.016]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.90} roughness={0.16} />
          </mesh>
          <mesh position={[0.017, 1.745, 0.088]}>
            <boxGeometry args={[0.036, 3.17, 0.016]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.90} roughness={0.16} />
          </mesh>
          {/* Clean bright steel corner wrap lining the inner doorway reveal */}
          <mesh position={[-0.175, 1.745, innerSign * 0.095]}>
            <boxGeometry args={[0.33, 3.17, 0.018]} />
            <meshStandardMaterial color="#d8e0ea" metalness={0.84} roughness={0.20} />
          </mesh>
        </group>
      ))}

      {/* ── Refined Inner Vestibule Center Wall Trim (bright brushed-steel border inside alcove) ── */}
      {([-42.36, -39.64] as const).map((vz, idx) => (
        <group key={`vestibule-trim-${idx}`} position={[-13.80, 0, vz]}>
          <mesh position={[0, 1.745, 0]}>
            <boxGeometry args={[0.032, 3.17, 0.09]} />
            <meshStandardMaterial map={vertTrimTex} roughness={0.18} metalness={0.78} />
          </mesh>
          <mesh position={[0.012, 1.745, 0.05]}>
            <boxGeometry args={[0.022, 3.17, 0.012]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.90} roughness={0.16} />
          </mesh>
          <mesh position={[0.012, 1.745, -0.05]}>
            <boxGeometry args={[0.022, 3.17, 0.012]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.90} roughness={0.16} />
          </mesh>
        </group>
      ))}
      {/* Matching hairline top steel trim bar on inner vestibule wall */}
      <mesh position={[-13.79, 3.33, -41.0]}>
        <boxGeometry args={[0.032, 0.016, 2.86]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.90} roughness={0.16} />
      </mesh>
    </group>
  );
}

/**
 * Luxury Fitted Restroom Portal Half-Doors ("Cửa lửng sang trọng khu vệ sinh Nam & Nữ"):
 * - Full-height & exact-width brushed champagne-gold architectural subframe fitted flush into the
 *   2.965m × 3.33m wall portal opening (no floating edges, upper fluted bronze-tinted frosted transom)
 * - Tall 2.12m smoked-walnut privacy leaves (Y ∈ [0.14, 2.26]) + satin champagne-gold hardware & fluted glass
 * - Travel-direction latched spring swing:
 *   • Entering from mall (+X -> -X): swings INWARD (-X) cleanly away from the player
 *   • Exiting from restroom (-X -> +X): swings OUTWARD (+X) cleanly away from the player
 */
function RestroomHalfSwingDoors({
  gender,
  centerZ,
  royalDoorTex
}: {
  gender: 'male' | 'female';
  centerZ: number;
  royalDoorTex: THREE.CanvasTexture;
}) {
  const leftLeafRef = useRef<THREE.Group>(null);
  const rightLeafRef = useRef<THREE.Group>(null);
  const swingAngleRef = useRef(0);
  const latchedDirRef = useRef<number>(0);

  // Centered directly inside the 32cm portal frame wall (X ∈ [-13.22, -12.90], Z span = 2.965m, H = 3.33m)
  const doorX = -13.06;
  const openingHalfW = 1.4825;
  const jambW = 0.045;
  const innerHalfW = openingHalfW - jambW; // 1.4375m inside jambs
  const hingeZ = 0.962;
  const screenW = innerHalfW - hingeZ - 0.025; // 0.45m fixed side screen filling cleanly to jamb & stanchion
  const screenCenterZ = (hingeZ + 0.025 + innerHalfW) * 0.5; // 1.2125m
  const leafWidth = hingeZ - 0.027; // 0.935m per leaf -> 1.87m clear opening
  const leafHeight = 2.12;
  const leafCenterY = 1.20; // spans Y ∈ [0.14, 2.26] (tall luxury proportion, clear below 2.40m transom beam)

  // Signature luxury satin enamel accent badge (Deep Royal Blue for Men, Elegant Rose Pink for Women)
  const badgeHex = gender === 'male' ? '#14387d' : '#e14b88';
  const badgeGlow = gender === 'male' ? '#1d4ed8' : '#f472b6';

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;
    const worldCenterZ = centerZ + SHOP_SHIFT.northRowDz;
    const dx = px - doorX;
    const dz = pz - worldCenterZ;

    const inTrigger = Math.abs(dx) < 1.55 && Math.abs(dz) < 1.48;
    let targetAngle = 0;
    if (inTrigger) {
      // Latch approach direction once upon entering trigger zone so door never snaps backward mid-crossing:
      // +1 = approaching from East mall (+X -> -X) => open INWARD (-X)
      // -1 = approaching from West interior (-X -> +X) => open OUTWARD (+X)
      if (latchedDirRef.current === 0) {
        latchedDirRef.current = dx >= 0 ? 1 : -1;
      }
      targetAngle = latchedDirRef.current * 1.38; // ~79° clear passage
    } else {
      latchedDirRef.current = 0;
    }

    swingAngleRef.current = THREE.MathUtils.damp(swingAngleRef.current, targetAngle, 9.5, dt);
    const ang = swingAngleRef.current;
    // In Three.js right-handed space, rotating (0, y, +z) by theta gives x' = +z * sin(theta).
    // Thus ang > 0 (inward -X): North leaf (z > 0) uses rotation.y = -ang (< 0 -> -X);
    // South leaf (z < 0) uses rotation.y = +ang (> 0 -> -X).
    // And ang < 0 (outward +X) pushes both leaves toward +X!
    if (leftLeafRef.current) {
      leftLeafRef.current.rotation.y = -ang;
    }
    if (rightLeafRef.current) {
      rightLeafRef.current.rotation.y = ang;
    }
  });

  const renderDoorLeaf = (side: 'north' | 'south') => {
    const dir = side === 'north' ? 1 : -1;
    const zMid = dir * (leafWidth * 0.5 + 0.025);
    return (
      <group position={[0, leafCenterY, zMid]}>
        {/* Outer bright brushed-steel aluminum perimeter frame */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.046, leafHeight, leafWidth]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
        {/* Luminous Pearl-Ivory Luxury Door Body with Faint Royal Baroque Ornamentation */}
        <mesh position={[0, -0.17, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.052, leafHeight - 0.44, leafWidth - 0.08]} />
          <meshStandardMaterial map={royalDoorTex} color="#ffffff" roughness={0.24} metalness={0.06} />
        </mesh>
        {/* Hairline recessed bright brushed-steel decorative framing strips */}
        {([-0.92, 0.58] as const).map((sy, idx) => (
          <mesh key={`slat-${idx}`} position={[0, sy, 0]}>
            <boxGeometry args={[0.056, 0.014, leafWidth - 0.12]} />
            <meshStandardMaterial color="#dce3ec" roughness={0.18} metalness={0.88} />
          </mesh>
        ))}
        {/* Upper fluted frosted acoustic glass transom band (Y_rel ∈ [0.68, 1.00]) */}
        <mesh position={[0, 0.84, 0]}>
          <boxGeometry args={[0.032, 0.32, leafWidth - 0.09]} />
          <meshPhysicalMaterial
            color="#f4f7fb"
            roughness={0.18}
            metalness={0.06}
            transparent
            opacity={0.74}
          />
        </mesh>
        {/* Subtle vertical bright steel glass muntin ribs */}
        {([-0.28, 0, 0.28] as const).map((mz, idx) => (
          <mesh key={`muntin-${idx}`} position={[0, 0.84, mz]}>
            <boxGeometry args={[0.042, 0.32, 0.014]} />
            <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
          </mesh>
        ))}
        {/* Understated luxury enamel nameplate plaque framed by bright brushed steel */}
        <mesh position={[0, 0.12, dir * (leafWidth * 0.26)]}>
          <boxGeometry args={[0.057, 0.28, 0.09]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.90} roughness={0.16} />
        </mesh>
        <mesh position={[0, 0.12, dir * (leafWidth * 0.26)]}>
          <boxGeometry args={[0.060, 0.24, 0.068]} />
          <meshStandardMaterial
            color={badgeHex}
            emissive={badgeGlow}
            emissiveIntensity={0.18}
            roughness={0.24}
            metalness={0.38}
          />
        </mesh>
        {/* Tall architectural bright stainless-steel push/pull bar rails (front & back) */}
        <mesh position={[0.044, -0.02, dir * (leafWidth * 0.39)]}>
          <cylinderGeometry args={[0.012, 0.012, 0.62, 12]} />
          <meshStandardMaterial color="#e8eef5" metalness={0.92} roughness={0.14} />
        </mesh>
        <mesh position={[-0.044, -0.02, dir * (leafWidth * 0.39)]}>
          <cylinderGeometry args={[0.012, 0.012, 0.62, 12]} />
          <meshStandardMaterial color="#e8eef5" metalness={0.92} roughness={0.14} />
        </mesh>
        {/* Inner meeting-edge light silver-pearl acoustic seal */}
        <mesh position={[0, 0, dir * (leafWidth * 0.5)]}>
          <boxGeometry args={[0.028, leafHeight - 0.04, 0.012]} />
          <meshStandardMaterial color="#dde3ec" roughness={0.50} />
        </mesh>
      </group>
    );
  };

  return (
    <group name={`wc-half-doors-${gender}`} position={[doorX, 0, centerZ]}>
      {/* ══ Full-Height Fitted Bright Brushed-Steel Portal Subframe (2.965m W × 3.33m H) ══ */}
      {/* Left & Right full-height vertical jamb stiles seated flush against the wall portal reveals */}
      {([-openingHalfW + jambW * 0.5, openingHalfW - jambW * 0.5] as const).map((jz, idx) => (
        <mesh key={`subframe-jamb-${idx}`} position={[0, 1.665, jz]} castShadow receiveShadow>
          <boxGeometry args={[0.11, 3.33, jambW]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
      ))}
      {/* Top horizontal subframe head rail flush under wall soffit at Y = 3.33 */}
      <mesh position={[0, 3.3075, 0]}>
        <boxGeometry args={[0.11, 0.045, openingHalfW * 2]} />
        <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
      </mesh>
      {/* Doorway transom header beam at Y = 2.40m anchoring hinge stanchions & upper glass */}
      <mesh position={[0, 2.40, 0]} castShadow>
        <boxGeometry args={[0.115, 0.065, openingHalfW * 2]} />
        <meshStandardMaterial color="#d2dbe6" metalness={0.88} roughness={0.18} />
      </mesh>
      {/* Upper architectural fluted frosted acoustic transom panel (Y ∈ [2.432, 3.285]) */}
      <mesh position={[0, 2.858, 0]}>
        <boxGeometry args={[0.036, 0.855, innerHalfW * 2]} />
        <meshPhysicalMaterial
          color="#f4f7fb"
          roughness={0.20}
          metalness={0.05}
          transparent
          opacity={0.72}
        />
      </mesh>
      {/* Vertical bright brushed-steel architectural transom louvers */}
      {([-1.14, -0.76, -0.38, 0, 0.38, 0.76, 1.14] as const).map((lz, idx) => (
        <mesh key={`transom-fin-${idx}`} position={[0, 2.858, lz]}>
          <boxGeometry args={[0.072, 0.855, 0.022]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
      ))}

      {/* ══ Twin Fixed Outer Privacy Screens fitting snugly between wall jamb & pivot stanchion ══ */}
      {([-1, 1] as const).map((sideSign, idx) => (
        <group key={`fixed-screen-${idx}`} position={[0, 0, sideSign * screenCenterZ]}>
          <mesh position={[0, leafCenterY, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.048, leafHeight, screenW]} />
            <meshStandardMaterial map={royalDoorTex} color="#ffffff" roughness={0.24} metalness={0.06} />
          </mesh>
          {/* Upper fluted frosted transom inlay matching door leaves */}
          <mesh position={[0, 2.04, 0]}>
            <boxGeometry args={[0.032, 0.32, screenW - 0.04]} />
            <meshPhysicalMaterial
              color="#f4f7fb"
              roughness={0.18}
              metalness={0.06}
              transparent
              opacity={0.74}
            />
          </mesh>
          {/* Bright brushed-steel top & bottom rails */}
          <mesh position={[0, 2.26, 0]}>
            <boxGeometry args={[0.058, 0.038, screenW + 0.02]} />
            <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <boxGeometry args={[0.056, 0.036, screenW + 0.02]} />
            <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
          </mesh>
          {/* Bright brushed-steel floor leg pedestal */}
          <mesh position={[0, 0.065, 0]}>
            <cylinderGeometry args={[0.022, 0.028, 0.13, 12]} />
            <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* ══ Twin Full-Height Bright Brushed-Steel Pivot Hinge Stanchions (Floor to 2.40m Transom) ══ */}
      {([-hingeZ, hingeZ] as const).map((hz, idx) => (
        <group key={`hinge-post-${idx}`} position={[0, 0, hz]}>
          {/* Floor anchor rosette */}
          <mesh position={[0, 0.018, 0]}>
            <cylinderGeometry args={[0.056, 0.064, 0.036, 16]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.90} roughness={0.18} />
          </mesh>
          {/* Continuous architectural stanchion post anchored up into transom beam */}
          <mesh position={[0, 1.20, 0]} castShadow>
            <cylinderGeometry args={[0.032, 0.034, 2.40, 16]} />
            <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
          </mesh>
          {/* Subtle enamel signature collar ring at handle height */}
          <mesh position={[0, 1.28, 0]}>
            <cylinderGeometry args={[0.038, 0.038, 0.055, 16]} />
            <meshStandardMaterial color={badgeHex} roughness={0.26} metalness={0.42} />
          </mesh>
        </group>
      ))}

      {/* Left (North) Hinged Half-Door Leaf */}
      <group ref={leftLeafRef} position={[0, 0, -hingeZ]}>
        {renderDoorLeaf('north')}
      </group>

      {/* Right (South) Hinged Half-Door Leaf */}
      <group ref={rightLeafRef} position={[0, 0, hingeZ]}>
        {renderDoorLeaf('south')}
      </group>
    </group>
  );
}

/**
 * 3 Relocated Blender VRM-GLB NPCs (moved from Sport Shop to the Restroom & Corridor Zone)
 * strictly enforcing gender separation:
 * - NPC3 (Male)   -> inside Men's WC hand-wash vanity (WC NAM, Z = -42.16) washing hands & checking mirror
 * - NPC4 (Female) -> inside Women's WC hand-wash vanity (WC NỮ, Z = -39.84) washing hands & checking mirror
 * - NPC5 (Female) -> outside Restroom vestibule corridor (Women's side), walking with anti-clipping
 *                    & anti-backward-walk rules, holding & inspecting phone, NEVER entering Men's WC!
 */
function RestroomZoneVrmNpcs() {
  const npc5Ref = useRef<THREE.Group>(null);
  const npc5WalkWRef = useRef(0);
  const npc5WalkPRef = useRef(0);
  const dz = SHOP_SHIFT.northRowDz;
  const npc5LocoRef = useRef<NpcLocomotionState & { wpIdx: number; pauseUntil: number }>({
    x: -11.45,
    z: -38.5 + dz,
    rotY: 0,
    walkWeight: 0,
    walkPhase: 0,
    wpIdx: 0,
    pauseUntil: 0
  });

  useEffect(() => {
    LIVE_NPC_COLLIDERS.set('restroom_npc_3', { x: -16.45, z: -42.16 + dz, radius: 0.34, isStaff: false });
    LIVE_NPC_COLLIDERS.set('restroom_npc_4', { x: -16.45, z: -39.84 + dz, radius: 0.34, isStaff: false });
    LIVE_NPC_COLLIDERS.set('restroom_npc_5', { x: -11.45, z: -38.5 + dz, radius: 0.34, isStaff: false });
    return () => {
      LIVE_NPC_COLLIDERS.delete('restroom_npc_3');
      LIVE_NPC_COLLIDERS.delete('restroom_npc_4');
      LIVE_NPC_COLLIDERS.delete('restroom_npc_5');
    };
  }, [dz]);

  useFrame(({ clock }) => {
    if (!npc5Ref.current) return;
    const t = clock.getElapsedTime();
    const st = npc5LocoRef.current;
    const waypoints: ReadonlyArray<[number, number]> = [
      [-11.45, -38.4 + dz],
      [-11.15, -36.2 + dz],
      [-11.55, -39.6 + dz],
      [-10.95, -37.8 + dz]
    ];
    if (t >= st.pauseUntil) {
      const [tx, tz] = waypoints[st.wpIdx % waypoints.length];
      const { arrived, blocked } = stepNpcSafeLocomotion(st, tx, tz, {
        npcId: 'restroom_npc_5',
        gender: 'female',
        speed: 0.54,
        radius: 0.34,
        isStaff: false
      });
      if (arrived || blocked) {
        st.wpIdx = (st.wpIdx + 1) % waypoints.length;
        st.pauseUntil = t + 3.8 + (st.wpIdx % 2) * 1.6;
      }
    } else {
      st.walkWeight += (0 - st.walkWeight) * 0.14;
    }
    npc5WalkWRef.current = st.walkWeight;
    npc5WalkPRef.current = st.walkPhase;
    npc5Ref.current.position.set(st.x, 0, st.z - dz);
    npc5Ref.current.rotation.y = st.rotY;
  });

  return (
    <group name="restroom-zone-vrm-npcs">
      {/* Male NPC3 washing hands at Men's WC Sink #1 (strictly inside WC NAM) */}
      <group position={[-16.45, 0, -42.16]} rotation={[0, 0, 0]}>
        <BlenderVrmNpcModel url="/models/npcs/npc3.glb" mode="wash_hands" seed={8103} heldProp="none" />
      </group>
      {/* Female NPC4 washing hands at Women's WC Sink #1 (strictly inside WC NỮ) */}
      <group position={[-16.45, 0, -39.84]} rotation={[0, Math.PI, 0]}>
        <BlenderVrmNpcModel url="/models/npcs/npc4.glb" mode="wash_hands" seed={8104} heldProp="none" />
      </group>
      {/* Female NPC5 strolling outside Restroom corridor (Women's side), checking phone & turning naturally */}
      <group ref={npc5Ref} position={[-11.45, 0, -38.5]} rotation={[0, 0, 0]}>
        <BlenderVrmNpcModel
          url="/models/npcs/npc5.glb"
          mode="standing"
          seed={8105}
          heldProp="phone"
          walkWeightRef={npc5WalkWRef}
          walkPhaseRef={npc5WalkPRef}
        />
      </group>
    </group>
  );
}

export function MallRestroomInterior() {
  const whiteFloralFacadeTex = useMemo(() => createRestroomTileTexture('white_floral_facade'), []);
  const creamVestibuleTex = useMemo(() => createRestroomTileTexture('cream_vestibule'), []);
  const terrazzoFloorTex = useMemo(() => createRestroomTileTexture('terrazzo_floor'), []);
  const slateTileTex = useMemo(() => createRestroomTileTexture('slate_tile'), []);
  const whiteTileTex = useMemo(() => createRestroomTileTexture('white_tile'), []);
  const lightOakTex = useMemo(() => createRestroomTileTexture('light_oak'), []);
  const royalDoorTex = useMemo(() => createRoyalLightDoorTexture(), []);
  const maleSignTex = useMemo(() => createGenderBladeSignTexture('male'), []);
  const femaleSignTex = useMemo(() => createGenderBladeSignTexture('female'), []);
  const horizTrimTex = useMemo(() => createEntranceOrnamentalTrimTexture('horizontal'), []);
  const vertTrimTex = useMemo(() => createEntranceOrnamentalTrimTexture('vertical'), []);
  const urinalShellGeo = useMemo(() => createConcaveUrinalShellGeo(), []);
  const urinalCavityGeo = useMemo(() => createConcaveUrinalInnerCavityGeo(), []);
  const [poster1Tex, setPoster1Tex] = useState<THREE.Texture | null>(null);
  const [poster2Tex, setPoster2Tex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();
    let p1: THREE.Texture | null = null;
    let p2: THREE.Texture | null = null;
    loader.load('/textures/wc_poster_1.jpg', (tex) => {
      if (!active) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = getMobileCappedAnisotropy();
      p1 = tex;
      setPoster1Tex(tex);
    });
    loader.load('/textures/wc_poster_2.jpg', (tex) => {
      if (!active) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = getMobileCappedAnisotropy();
      p2 = tex;
      setPoster2Tex(tex);
    });
    return () => {
      active = false;
      if (p1) p1.dispose();
      if (p2) p2.dispose();
    };
  }, []);

  useEffect(() => {
    return () => {
      whiteFloralFacadeTex.dispose();
      creamVestibuleTex.dispose();
      terrazzoFloorTex.dispose();
      slateTileTex.dispose();
      whiteTileTex.dispose();
      lightOakTex.dispose();
      royalDoorTex.dispose();
      maleSignTex.dispose();
      femaleSignTex.dispose();
      horizTrimTex.dispose();
      vertTrimTex.dispose();
      urinalShellGeo.dispose();
      urinalCavityGeo.dispose();
    };
  }, [
    whiteFloralFacadeTex,
    creamVestibuleTex,
    terrazzoFloorTex,
    slateTileTex,
    whiteTileTex,
    lightOakTex,
    royalDoorTex,
    maleSignTex,
    femaleSignTex,
    horizTrimTex,
    vertTrimTex,
    urinalShellGeo,
    urinalCavityGeo
  ]);

  const menStalls = useMemo(() => RESTROOM_STALLS.filter((s) => s.gender === 'male'), []);
  const womenStalls = useMemo(() => RESTROOM_STALLS.filter((s) => s.gender === 'female'), []);

  return (
    <group name="mall-wc-restroom-blender-detailed">
      {/* ══ 1. FLOORS & CEILING LIGHT PANELS ══ */}
      <mesh position={[-15.9, 0.017, -41.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.8, 15.0]} />
        <meshStandardMaterial map={terrazzoFloorTex} roughness={0.34} metalness={0.08} />
      </mesh>
      {([-46.4, -43.4, -38.6, -35.6] as const).map((lz, i) => (
        <group key={`wc-ceil-light-${i}`} position={[-15.8, 4.66, lz]}>
          <mesh>
            <boxGeometry args={[1.35, 0.04, 0.36]} />
            <meshStandardMaterial color="#ffffff" emissive="#f8fafc" emissiveIntensity={1.65} />
          </mesh>
        </group>
      ))}

      {/* ══ 2. UNIFIED PERIMETER STRUCTURAL WALLS (BOTH MEN'S & WOMEN'S MATCH MEN'S CLEAN STYLE) ══ */}
      {/* North Wall (Men's Urinal Wall, Z = -48.42) */}
      <mesh position={[-15.9, 2.37, -48.42]} receiveShadow>
        <boxGeometry args={[5.8, 4.74, 0.22]} />
        <meshStandardMaterial map={whiteTileTex} roughness={0.38} />
      </mesh>
      {/* South Wall (Women's End Wall — unified bright white rectangular ceramic tiles matching Men's!) */}
      <mesh position={[-15.9, 2.37, -33.58]} receiveShadow>
        <boxGeometry args={[5.8, 4.74, 0.22]} />
        <meshStandardMaterial map={whiteTileTex} roughness={0.38} />
      </mesh>
      {/* West Wall behind ALL 6 stalls: unified architectural slate-grey tiles matching Men's! */}
      <mesh
        name="wc-divider-wall-west"
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[-18.74, 2.37, -41.0]}
        receiveShadow
      >
        <boxGeometry args={[0.22, 4.74, 14.8]} />
        <meshStandardMaterial map={slateTileTex} roughness={0.44} />
      </mesh>
      {/* Central Divider Wall separating Men's & Women's Vanities (Z = -41.0, X ∈ [-18.7, -14.0]) — ALWAYS visible! */}
      <mesh
        name="wc-divider-wall-center"
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[-16.35, 2.37, -41.0]}
        receiveShadow
      >
        <boxGeometry args={[4.75, 4.74, 0.24]} />
        <meshStandardMaterial map={whiteTileTex} roughness={0.38} />
      </mesh>

      {/* ══ 2B. FULL-SIZE WALL POSTERS ON EXTERIOR PERPENDICULAR WALLS & FRONT FACADE FLANKING WALLS ══ */}
      {/* South Exterior Wall Poster — FULL WALL SIZE (5.80m × 4.56m above pink baseboard, facing Main Concourse +Z) */}
      <group name="wc-south-exterior-poster" position={[-15.9, 2.45, -33.46]}>
        {poster1Tex && (
          <mesh position={[0, 0, 0.012]}>
            <planeGeometry args={[5.76, 4.56]} />
            <meshStandardMaterial
              map={poster1Tex}
              roughnessMap={getSharedArchitecturalPanelSurfaceMap()}
              bumpMap={getSharedArchitecturalPanelSurfaceMap()}
              bumpScale={0.0045}
              emissive="#ffffff"
              emissiveMap={poster1Tex}
              emissiveIntensity={0.14}
              roughness={0.38}
              metalness={0.04}
              envMapIntensity={0.75}
            />
          </mesh>
        )}
        {/* Hairline bright brushed-steel perimeter trim framing full wall poster */}
        <mesh position={[0, 2.28, 0.016]}>
          <boxGeometry args={[5.80, 0.036, 0.024]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
        <mesh position={[-2.89, 0, 0.016]}>
          <boxGeometry args={[0.036, 4.58, 0.024]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
        <mesh position={[2.89, 0, 0.016]}>
          <boxGeometry args={[0.036, 4.58, 0.024]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
      </group>
      {/* Matching soft pastel pink skirting baseboard + bright steel cap along South Exterior Wall */}
      <group position={[-15.9, 0, -33.445]}>
        <mesh position={[0, 0.075, 0]} receiveShadow>
          <boxGeometry args={[5.82, 0.15, 0.045]} />
          <meshStandardMaterial color="#f9c6d7" roughness={0.26} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.156, 0.004]}>
          <boxGeometry args={[5.83, 0.016, 0.050]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.18} />
        </mesh>
      </group>

      {/* North Exterior Wall Poster — FULL WALL SIZE (5.80m × 4.56m above pink baseboard, facing North Walkway -Z) */}
      <group name="wc-north-exterior-poster" position={[-15.9, 2.45, -48.54]} rotation={[0, Math.PI, 0]}>
        {poster2Tex && (
          <mesh position={[0, 0, 0.012]}>
            <planeGeometry args={[5.76, 4.56]} />
            <meshStandardMaterial
              map={poster2Tex}
              roughnessMap={getSharedArchitecturalPanelSurfaceMap()}
              bumpMap={getSharedArchitecturalPanelSurfaceMap()}
              bumpScale={0.0045}
              emissive="#ffffff"
              emissiveMap={poster2Tex}
              emissiveIntensity={0.14}
              roughness={0.38}
              metalness={0.04}
              envMapIntensity={0.75}
            />
          </mesh>
        )}
        {/* Hairline bright brushed-steel perimeter trim */}
        <mesh position={[0, 2.28, 0.016]}>
          <boxGeometry args={[5.80, 0.036, 0.024]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
        <mesh position={[-2.89, 0, 0.016]}>
          <boxGeometry args={[0.036, 4.58, 0.024]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
        <mesh position={[2.89, 0, 0.016]}>
          <boxGeometry args={[0.036, 4.58, 0.024]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
      </group>
      {/* Matching soft pastel pink skirting baseboard + bright steel cap along North Exterior Wall */}
      <group position={[-15.9, 0, -48.555]}>
        <mesh position={[0, 0.075, 0]} receiveShadow>
          <boxGeometry args={[5.82, 0.15, 0.045]} />
          <meshStandardMaterial color="#f9c6d7" roughness={0.26} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.156, -0.004]}>
          <boxGeometry args={[5.83, 0.016, 0.050]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.18} />
        </mesh>
      </group>

      {/* Front East Facade Flanking Wall Posters (2nd uploaded poster stretched full-size beside BOTH doors!) */}
      {([-47.05, -34.95] as const).map((fz, idx) => (
        <group
          key={`wc-front-flank-poster-${idx}`}
          name={`wc-front-flank-poster-${idx}`}
          position={[-12.885, 2.45, fz]}
          rotation={[0, Math.PI / 2, 0]}
        >
          {poster2Tex && (
            <mesh position={[0, 0, 0.004]}>
              <planeGeometry args={[2.84, 4.56]} />
              <meshStandardMaterial
                map={poster2Tex}
                roughnessMap={getSharedArchitecturalPanelSurfaceMap()}
                bumpMap={getSharedArchitecturalPanelSurfaceMap()}
                bumpScale={0.0045}
                emissive="#ffffff"
                emissiveMap={poster2Tex}
                emissiveIntensity={0.14}
                roughness={0.38}
                metalness={0.04}
                envMapIntensity={0.75}
              />
            </mesh>
          )}
          {/* Hairline bright brushed-steel perimeter trim */}
          <mesh position={[0, 2.28, 0.008]}>
            <boxGeometry args={[2.88, 0.032, 0.020]} />
            <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
          </mesh>
          <mesh position={[-1.43, 0, 0.008]}>
            <boxGeometry args={[0.032, 4.58, 0.020]} />
            <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
          </mesh>
          <mesh position={[1.43, 0, 0.008]}>
            <boxGeometry args={[0.032, 4.58, 0.020]} />
            <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* ══ 3. SEAMLESS WHITE STONE MAIN ENTRANCE FACADE (ZERO DARK GRAY GROUT LINES!) + ORNATE PORTAL BORDER ══ */}
      {/* Outer Bright Seamless White Stone Columns flanking entrance portal (X = -13.06, facing +X) */}
      <mesh position={[-13.06, 2.37, -47.05]} receiveShadow>
        <boxGeometry args={[0.32, 4.74, 2.9]} />
        <meshStandardMaterial map={whiteFloralFacadeTex} roughness={0.20} metalness={0.04} />
      </mesh>
      <mesh position={[-13.06, 2.37, -34.95]} receiveShadow>
        <boxGeometry args={[0.32, 4.74, 2.9]} />
        <meshStandardMaterial map={whiteFloralFacadeTex} roughness={0.20} metalness={0.04} />
      </mesh>
      {/* Top Seamless White Stone Header Lintel spanning entire entrance portal */}
      <mesh position={[-13.06, 4.04, -41.0]}>
        <boxGeometry args={[0.32, 1.40, 9.25]} />
        <meshStandardMaterial map={whiteFloralFacadeTex} roughness={0.20} metalness={0.04} />
      </mesh>
      {/* Center Vestibule Back Wall facing East (+X) + Side Return Piers framing BOTH doorways cleanly! */}
      <mesh position={[-13.92, 2.37, -41.0]} receiveShadow>
        <boxGeometry args={[0.22, 4.74, 3.25]} />
        <meshStandardMaterial map={whiteFloralFacadeTex} roughness={0.22} metalness={0.04} />
      </mesh>
      {([-42.525, -39.475] as const).map((rz, i) => (
        <group key={`vestibule-return-pier-${i}`}>
          <mesh position={[-13.465, 2.37, rz]} receiveShadow>
            <boxGeometry args={[1.13, 4.74, 0.20]} />
            <meshStandardMaterial map={whiteFloralFacadeTex} roughness={0.20} metalness={0.04} />
          </mesh>
          {/* Return pier soft pastel pink skirting baseboard + bright steel cap */}
          <mesh position={[-13.57, 0.075, i === 0 ? -42.635 : -39.365]} receiveShadow>
            <boxGeometry args={[0.90, 0.15, 0.036]} />
            <meshStandardMaterial color="#f9c6d7" roughness={0.26} metalness={0.05} />
          </mesh>
          <mesh position={[-13.57, 0.156, i === 0 ? -42.635 : -39.365]}>
            <boxGeometry args={[0.91, 0.016, 0.040]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.18} />
          </mesh>
        </group>
      ))}
      {/* Carved Champagne-Gold & Ivory Botanical Ornamental Border around Restroom Main Entrance */}
      <RestroomEntranceOrnamentalBorder horizTrimTex={horizTrimTex} vertTrimTex={vertTrimTex} />

      {/* Subtle warm-white hidden cove LED strip along top of vestibule wall */}
      <mesh position={[-13.78, 3.36, -41.0]}>
        <boxGeometry args={[0.04, 0.05, 3.15]} />
        <meshStandardMaterial color="#ffffff" emissive="#fff4dc" emissiveIntensity={1.85} />
      </mesh>
      {/* Sleek Flush Soft Pastel Pink Skirting Baseboards & Bright Steel Cap ("chân tường hồng nhạt") */}
      {([-47.05, -34.95] as const).map((rz, i) => (
        <group key={`facade-baseboard-${i}`} position={[-12.885, 0, rz]}>
          {/* Soft pastel blush-pink skirting plinth flush to floor */}
          <mesh position={[0, 0.075, 0]} receiveShadow>
            <boxGeometry args={[0.048, 0.15, 2.92]} />
            <meshStandardMaterial color="#f9c6d7" roughness={0.26} metalness={0.05} />
          </mesh>
          {/* Hairline bright brushed-steel top cap trim */}
          <mesh position={[0.008, 0.156, 0]}>
            <boxGeometry args={[0.052, 0.016, 2.93]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.18} />
          </mesh>
          {/* Return wrap around the doorway opening edge */}
          <mesh position={[-0.175, 0.075, i === 0 ? 1.46 : -1.46]} receiveShadow>
            <boxGeometry args={[0.35, 0.15, 0.036]} />
            <meshStandardMaterial color="#f9c6d7" roughness={0.26} metalness={0.05} />
          </mesh>
          <mesh position={[-0.175, 0.156, i === 0 ? 1.46 : -1.46]}>
            <boxGeometry args={[0.36, 0.016, 0.040]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.18} />
          </mesh>
        </group>
      ))}
      {/* Matching soft pastel pink skirting & bright steel cap along the center vestibule back wall */}
      <group position={[-13.80, 0, -41.0]}>
        <mesh position={[0, 0.075, 0]} receiveShadow>
          <boxGeometry args={[0.042, 0.15, 3.26]} />
          <meshStandardMaterial color="#f9c6d7" roughness={0.26} metalness={0.05} />
        </mesh>
        <mesh position={[0.006, 0.156, 0]}>
          <boxGeometry args={[0.046, 0.016, 3.27]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.18} />
        </mesh>
      </group>
      {/* Central Tall Service Door with Luminous Royal Patterned Finish, Bright Steel Kickplate & Lever Handle */}
      <group position={[-13.80, 0, -41.0]}>
        <mesh position={[0, 1.56, 0]}>
          <boxGeometry args={[0.04, 3.12, 0.82]} />
          <meshStandardMaterial map={royalDoorTex} color="#ffffff" roughness={0.24} metalness={0.05} />
        </mesh>
        <mesh position={[0.025, 0.16, 0]}>
          <boxGeometry args={[0.01, 0.32, 0.78]} />
          <meshStandardMaterial color="#dce3ec" metalness={0.88} roughness={0.18} />
        </mesh>
        <mesh position={[0.045, 1.04, 0.28]}>
          <boxGeometry args={[0.05, 0.04, 0.14]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.14} />
        </mesh>
      </group>

      {/* ONLY 2 Eye-Level Wall-Mounted Sculpted 3D Pictograms flanking the center wall (NO duplicate upper/blade signs!) */}
      {/* North Side (Z = -41.95, beside North WC NAM doorway Z = -44.1125): Deep Royal Blue Male */}
      <SculptedPictogram3D position={[-13.76, 1.98, -41.95]} rotationY={Math.PI / 2} gender="male" />
      {/* South Side (Z = -40.05, beside South WC NỮ doorway Z = -37.8875): Elegant Rose Pink Female */}
      <SculptedPictogram3D position={[-13.76, 1.98, -40.05]} rotationY={Math.PI / 2} gender="female" />

      {/* Architectural Luxury Luminous Royal Half-Doors fitted cleanly to Men's & Women's wall frames */}
      <RestroomHalfSwingDoors gender="male" centerZ={-44.1125} royalDoorTex={royalDoorTex} />
      <RestroomHalfSwingDoors gender="female" centerZ={-37.8875} royalDoorTex={royalDoorTex} />

      {/* ══ 4. MEN'S RESTROOM INTERIOR (WC NAM: Z ∈ [-48.3, -41.1]) ══ */}
      {menStalls.map((stall) => (
        <InteractiveRestroomStall key={stall.id} stall={stall} lightOakTex={lightOakTex} />
      ))}
      {([-16.45, -15.55, -14.65] as const).map((ux, ui) => (
        <SculptedMensUrinal
          key={`men-urinal-${ui}`}
          position={[ux, 0.86, -48.31]}
          shellGeo={urinalShellGeo}
          cavityGeo={urinalCavityGeo}
          showDividerRight={ui < 2}
        />
      ))}
      <UnifiedVanitySinkRow gender="male" />
      <RecessedHandDryerCabinet position={[-13.24, 0, -46.8]} rotationY={-Math.PI / 2} />

      {/* ══ 5. WOMEN'S RESTROOM INTERIOR (WC NỮ: Z ∈ [-40.9, -33.7]) — UNIFIED TO MATCH MEN'S! ══ */}
      {womenStalls.map((stall) => (
        <InteractiveRestroomStall key={stall.id} stall={stall} lightOakTex={lightOakTex} />
      ))}
      <UnifiedVanitySinkRow gender="female" />
      <RecessedHandDryerCabinet position={[-13.24, 0, -35.2]} rotationY={-Math.PI / 2} />

      {/* ══ 6. 3 RELOCATED BLENDER VRM-GLB NPCs (STRICT GENDER SEPARATION) ══ */}
      <RestroomZoneVrmNpcs />
    </group>
  );
}
