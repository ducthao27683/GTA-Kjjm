import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { livePlayerTransform } from './characterRefinement';
import {
  liveMassageState,
  MASSAGE_CRADLE,
  type MassageChairFinish,
  type MassageChairId
} from './massageState';
import { useGameStore } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import { liveCarState } from './carState';

interface LeatherTextureSet {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * High-resolution procedural pure-matte pebbled leather texture generator with
 * clearly visible bright orange & reddish-brown quilted geometric patterns
 * ("Màu ghế mát xa cho sáng lên, nhìn rõ các họa tiết màu cam, nâu đỏ và chất liệu nhám da không phản chiếu sáng").
 */
function createMassageLeatherMaps(
  baseHex: string,
  quilted: boolean,
  repeatX = 2.4,
  repeatY = 2.4,
  accentOrangeHex = '#f28735',
  accentRedBrownHex = '#9e3b24'
): LeatherTextureSet {
  const size = 512;
  const baseColor = new THREE.Color(baseHex);
  const r0 = Math.round(baseColor.r * 255);
  const g0 = Math.round(baseColor.g * 255);
  const b0 = Math.round(baseColor.b * 255);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);
  // Pure matte non-reflective leather baseline (~0.94-0.98 roughness across entire texture)
  rCtx.fillStyle = '#f2f2f2';
  rCtx.fillRect(0, 0, size, size);

  // Deterministic pebbled grain noise (tactile matte leather cells)
  let seed = quilted ? 19381 : 74219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  // Warm soft tonal leather mottling
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 10 + rand() * 28;
    const delta = (rand() - 0.5) * 14;
    const cr = THREE.MathUtils.clamp(Math.round(r0 + delta), 0, 255);
    const cg = THREE.MathUtils.clamp(Math.round(g0 + delta * 0.85), 0, 255);
    const cb = THREE.MathUtils.clamp(Math.round(b0 + delta * 0.78), 0, 255);
    cCtx.fillStyle = `rgba(${cr},${cg},${cb},0.16)`;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Prominent matte pebbled leather grain across albedo, bump, and high-roughness map
  for (let i = 0; i < 7200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 1.2 + rand() * 2.4;
    const bright = rand() > 0.46;
    const delta = bright ? 12 + rand() * 8 : -(12 + rand() * 9);
    const cr = THREE.MathUtils.clamp(Math.round(r0 + delta), 0, 255);
    const cg = THREE.MathUtils.clamp(Math.round(g0 + delta * 0.9), 0, 255);
    const cb = THREE.MathUtils.clamp(Math.round(b0 + delta * 0.85), 0, 255);
    cCtx.fillStyle = `rgba(${cr},${cg},${cb},0.34)`;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();

    const bv = bright ? Math.round(156 + rand() * 52) : Math.round(70 + rand() * 36);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.52)`;
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();

    const rv = Math.round(234 + rand() * 20);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.45)`;
    rCtx.beginPath();
    rCtx.arc(x, y, rad * 1.15, 0, Math.PI * 2);
    rCtx.fill();
  }

  if (quilted) {
    // Rich bright orange & reddish-brown diamond-quilted upholstery pattern with clear geometric medallions
    const cell = 64;
    let rowIdx = 0;
    for (let gy = -cell; gy <= size + cell; gy += cell) {
      let colIdx = 0;
      for (let gx = -cell; gx <= size + cell; gx += cell) {
        const cx = gx + cell * 0.5;
        const cy = gy + cell * 0.5;
        const isWarmOrangeCell = (rowIdx + colIdx) % 2 === 0;

        // Puffed diamond pillow height in bump map
        const gradB = bCtx.createRadialGradient(cx, cy, 2, cx, cy, cell * 0.52);
        gradB.addColorStop(0, 'rgba(245,245,245,0.48)');
        gradB.addColorStop(0.68, 'rgba(175,175,175,0.22)');
        gradB.addColorStop(1, 'rgba(30,30,30,0.52)');
        bCtx.fillStyle = gradB;
        bCtx.beginPath();
        bCtx.moveTo(cx, cy - cell * 0.5);
        bCtx.lineTo(cx + cell * 0.5, cy);
        bCtx.lineTo(cx, cy + cell * 0.5);
        bCtx.lineTo(cx - cell * 0.5, cy);
        bCtx.closePath();
        bCtx.fill();

        // Alternating bright orange & warm reddish-brown subtle diamond quilt infill
        cCtx.save();
        cCtx.globalAlpha = isWarmOrangeCell ? 0.34 : 0.28;
        cCtx.fillStyle = isWarmOrangeCell ? accentOrangeHex : accentRedBrownHex;
        cCtx.beginPath();
        cCtx.moveTo(cx, cy - cell * 0.44);
        cCtx.lineTo(cx + cell * 0.44, cy);
        cCtx.lineTo(cx, cy + cell * 0.44);
        cCtx.lineTo(cx - cell * 0.44, cy);
        cCtx.closePath();
        cCtx.fill();

        // Inner contrasting diamond motif outline (reddish-brown inside orange cell, orange inside reddish-brown cell)
        cCtx.globalAlpha = 0.72;
        cCtx.strokeStyle = isWarmOrangeCell ? accentRedBrownHex : accentOrangeHex;
        cCtx.lineWidth = 2.4;
        cCtx.beginPath();
        cCtx.moveTo(cx, cy - cell * 0.27);
        cCtx.lineTo(cx + cell * 0.27, cy);
        cCtx.lineTo(cx, cy + cell * 0.27);
        cCtx.lineTo(cx - cell * 0.27, cy);
        cCtx.closePath();
        cCtx.stroke();

        // Central embroidered leather medallion dot
        cCtx.globalAlpha = 0.85;
        cCtx.fillStyle = isWarmOrangeCell ? accentRedBrownHex : accentOrangeHex;
        cCtx.beginPath();
        cCtx.arc(cx, cy, 4.2, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.restore();

        colIdx++;
      }
      rowIdx++;
    }

    // Crisp recessed reddish-brown diagonal seam valleys
    cCtx.strokeStyle = accentRedBrownHex;
    cCtx.lineWidth = 3.6;
    bCtx.strokeStyle = 'rgba(18,18,18,0.88)';
    bCtx.lineWidth = 4.4;
    rCtx.strokeStyle = 'rgba(252,252,252,0.85)';
    rCtx.lineWidth = 3.8;

    for (let offset = -size; offset <= size * 2; offset += cell) {
      for (const ctx of [cCtx, bCtx, rCtx]) {
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + size, size);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(offset, size);
        ctx.lineTo(offset + size, 0);
        ctx.stroke();
      }
    }

    // Prominent bright orange contrast stitch dashes right along the valleys
    cCtx.save();
    cCtx.setLineDash([6, 5]);
    cCtx.strokeStyle = '#ffad5c';
    cCtx.lineWidth = 1.6;
    for (let offset = -size; offset <= size * 2; offset += cell) {
      cCtx.beginPath();
      cCtx.moveTo(offset, 0);
      cCtx.lineTo(offset + size, size);
      cCtx.stroke();
      cCtx.beginPath();
      cCtx.moveTo(offset, size);
      cCtx.lineTo(offset + size, 0);
      cCtx.stroke();
    }
    cCtx.restore();
  } else {
    // Subtle matte decorative warm-orange & reddish-brown accent stitch tracks on smooth leather bolsters
    cCtx.save();
    cCtx.strokeStyle = accentRedBrownHex;
    cCtx.globalAlpha = 0.42;
    cCtx.lineWidth = 2.6;
    for (let y = 64; y < size; y += 128) {
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(size, y);
      cCtx.stroke();
    }
    cCtx.setLineDash([8, 6]);
    cCtx.strokeStyle = accentOrangeHex;
    cCtx.globalAlpha = 0.65;
    cCtx.lineWidth = 1.8;
    for (let y = 70; y < size; y += 128) {
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(size, y);
      cCtx.stroke();
    }
    cCtx.restore();
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  return {
    colorMap: configure(colorCanvas, true),
    bumpMap: configure(bumpCanvas, false),
    roughnessMap: configure(roughCanvas, false)
  };
}

/**
 * Crisp side-brand sash texture matching TOSHIKO (pearl-silver bar + gold mark + crimson logo)
 * and KINGSPORT (gloss piano-black flank + crisp white silver logo).
 */
function createSideBrandTexture(finish: MassageChairFinish): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (finish === 'toshiko-obsidian') {
    const grad = ctx.createLinearGradient(0, 0, 512, 128);
    grad.addColorStop(0, '#eef0f3');
    grad.addColorStop(0.5, '#f9fafc');
    grad.addColorStop(1, '#d8dde4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);

    // Subtle metallic top & bottom hairline trim
    ctx.fillStyle = 'rgba(130,138,150,0.42)';
    ctx.fillRect(0, 0, 512, 4);
    ctx.fillRect(0, 124, 512, 4);

    // Gold diamond lotus emblem
    ctx.save();
    ctx.translate(152, 64);
    ctx.fillStyle = '#e6a817';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(13, -5);
    ctx.lineTo(0, 8);
    ctx.lineTo(-13, -5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(10, 16);
    ctx.lineTo(0, 24);
    ctx.lineTo(-10, 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crisp crimson TOSHIKO wordmark
    ctx.fillStyle = '#b91c2b';
    ctx.font = '800 38px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('TOSHIKO', 180, 66);
  } else {
    ctx.fillStyle = '#0f1116';
    ctx.fillRect(0, 0, 512, 128);

    ctx.fillStyle = '#f2f4f8';
    ctx.font = '700 34px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KINGSPORT', 256, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-detail illuminated touchscreen remote controller UI texture matching Image 1.
 */
function createTouchscreenUiTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;

  // Dark brushed slate tablet bezel interior
  const bg = ctx.createLinearGradient(0, 0, 0, 360);
  bg.addColorStop(0, '#131926');
  bg.addColorStop(1, '#0c111b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 360);

  // Inner blue LCD glass display
  const lcd = ctx.createRadialGradient(256, 150, 14, 256, 150, 165);
  lcd.addColorStop(0, '#1f4f85');
  lcd.addColorStop(0.65, '#132d52');
  lcd.addColorStop(1, '#0b1b33');
  ctx.fillStyle = lcd;
  ctx.fillRect(108, 22, 296, 228);

  ctx.strokeStyle = '#3d8ad4';
  ctx.lineWidth = 2;
  ctx.strokeRect(108, 22, 296, 228);

  // Subtle reclining chair + body-scan glowing silhouette inside LCD
  ctx.strokeStyle = '#62d0ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(180, 74);
  ctx.quadraticCurveTo(202, 142, 245, 164);
  ctx.quadraticCurveTo(286, 166, 314, 198);
  ctx.stroke();

  // Glowing body-scan pressure nodes
  const nodes: Array<[number, number, string]> = [
    [186, 84, '#38e8ff'],
    [204, 118, '#ff9838'],
    [232, 150, '#ff9838'],
    [275, 166, '#38e8ff'],
    [308, 194, '#5cf2b4']
  ];
  for (const [nx, ny, col] of nodes) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Status readout header inside LCD
  ctx.fillStyle = '#bfe8ff';
  ctx.font = '700 20px "Inter", Arial, sans-serif';
  ctx.fillText('ZERO-G 4D', 124, 52);
  ctx.fillStyle = '#ffb347';
  ctx.font = '700 18px "Inter", Arial, sans-serif';
  ctx.fillText('15:00', 332, 52);

  // Progress bar at bottom of LCD
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(126, 224, 260, 10);
  ctx.fillStyle = '#38d9ff';
  ctx.fillRect(126, 224, 165, 10);

  // Left & Right side button columns (matching Image 1's TOSHIKO tablet!)
  const drawSideColumn = (x: number) => {
    for (let i = 0; i < 5; i++) {
      const y = 26 + i * 44;
      ctx.fillStyle = '#1d2738';
      ctx.fillRect(x, y, 74, 34);
      ctx.strokeStyle = 'rgba(140,185,235,0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 74, 34);

      ctx.fillStyle = i === 0 ? '#5ce1ff' : '#c6d8ee';
      ctx.fillRect(x + 14, y + 14, 46, 5);
    }
  };
  drawSideColumn(20);
  drawSideColumn(418);

  // Bottom quick-control row + glowing orange-red power button
  for (let i = 0; i < 6; i++) {
    const bx = 56 + i * 68;
    const isPower = i === 0;
    ctx.fillStyle = isPower ? '#c9382b' : '#1d2738';
    ctx.fillRect(bx, 276, 54, 48);
    ctx.strokeStyle = isPower ? '#ff8577' : 'rgba(140,185,235,0.42)';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(bx, 276, 54, 48);

    ctx.fillStyle = isPower ? '#ffffff' : '#94b8dc';
    ctx.beginPath();
    ctx.arc(bx + 27, 300, isPower ? 10 : 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared Blender-grade sculpted 3D geometries for all massage chairs.
 * Created once per chair instance and disposed cleanly on unmount.
 */
function buildSculptedChairGeometries() {
  // 1. Sloped aerodynamic pedestal base sled (profile in Z-Y, extruded along X)
  const baseShape = new THREE.Shape();
  baseShape.moveTo(-0.48, 0.0);
  baseShape.lineTo(0.28, 0.0);
  baseShape.quadraticCurveTo(0.35, 0.01, 0.34, 0.075);
  baseShape.lineTo(0.26, 0.13);
  baseShape.quadraticCurveTo(0.06, 0.18, -0.24, 0.21);
  baseShape.quadraticCurveTo(-0.46, 0.20, -0.51, 0.10);
  baseShape.quadraticCurveTo(-0.52, 0.02, -0.48, 0.0);
  const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.024,
    bevelSegments: 4,
    curveSegments: 20
  });
  // Rotate so shape X -> local Z, shape Y -> local Y, extrude depth -> local X (centered)
  baseGeo.translate(0, 0, -0.28);
  baseGeo.rotateY(-Math.PI / 2);

  // 2. Sweeping C-shaped luxury cocoon side shell (continuous organic profile from headrest -> armrest -> base)
  const sideShape = new THREE.Shape();
  // Start bottom-front corner near base
  sideShape.moveTo(0.22, -0.33);
  // Sweep steeply up front flank to rounded front armrest nose
  sideShape.bezierCurveTo(0.28, -0.14, 0.34, 0.02, 0.33, 0.12);
  // Plush rounded front armrest top rolling smoothly back under forearm
  sideShape.bezierCurveTo(0.32, 0.175, 0.24, 0.19, 0.12, 0.195);
  sideShape.bezierCurveTo(-0.02, 0.20, -0.11, 0.215, -0.17, 0.25);
  // Sweep smoothly up past shoulders into enclosing upper headrest hood
  sideShape.bezierCurveTo(-0.24, 0.36, -0.32, 0.54, -0.40, 0.68);
  sideShape.bezierCurveTo(-0.45, 0.76, -0.53, 0.78, -0.60, 0.72);
  // Lush sweeping outer back arc wrapping all the way down to rear pedestal
  sideShape.bezierCurveTo(-0.69, 0.56, -0.70, 0.26, -0.58, -0.02);
  sideShape.bezierCurveTo(-0.48, -0.22, -0.32, -0.33, -0.14, -0.35);
  sideShape.lineTo(0.22, -0.33);

  const sideShellGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: 0.105,
    bevelEnabled: true,
    bevelThickness: 0.038,
    bevelSize: 0.034,
    bevelSegments: 5,
    curveSegments: 28
  });
  sideShellGeo.translate(0, 0, -0.0525);
  sideShellGeo.rotateY(-Math.PI / 2);

  // 3. Sculpted Piano-Black outer flank armor plate (for KINGSPORT chair-2, Image 2)
  const flankShape = new THREE.Shape();
  flankShape.moveTo(0.22, -0.25);
  flankShape.bezierCurveTo(0.27, -0.08, 0.30, 0.06, 0.26, 0.13);
  flankShape.bezierCurveTo(0.10, 0.17, -0.12, 0.22, -0.36, 0.44);
  flankShape.bezierCurveTo(-0.47, 0.54, -0.53, 0.50, -0.52, 0.34);
  flankShape.bezierCurveTo(-0.50, 0.06, -0.36, -0.18, -0.12, -0.27);
  flankShape.lineTo(0.22, -0.25);

  const flankFairingGeo = new THREE.ExtrudeGeometry(flankShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 4,
    curveSegments: 22
  });
  flankFairingGeo.translate(0, 0, -0.009);
  flankFairingGeo.rotateY(-Math.PI / 2);

  // 4. Sculpted curved contoured seat cushion (profile in Z-Y, extruded across interior width)
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-0.22, -0.12);
  seatShape.lineTo(0.32, -0.12);
  seatShape.quadraticCurveTo(0.37, -0.06, 0.35, 0.02);
  seatShape.quadraticCurveTo(0.28, 0.055, 0.16, 0.035);
  seatShape.quadraticCurveTo(0.0, 0.005, -0.16, 0.025);
  seatShape.quadraticCurveTo(-0.24, 0.01, -0.22, -0.12);

  const seatCushionGeo = new THREE.ExtrudeGeometry(seatShape, {
    depth: 0.45,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.022,
    bevelSegments: 4,
    curveSegments: 18
  });
  seatCushionGeo.translate(0, 0, -0.225);
  seatCushionGeo.rotateY(-Math.PI / 2);

  // 5. Plush sculpted vertical calf bolster (3 of these form 2 deep recessed calf channels!)
  const calfBolsterShape = new THREE.Shape();
  calfBolsterShape.moveTo(-0.06, 0.02);
  calfBolsterShape.quadraticCurveTo(0.06, 0.05, 0.11, -0.02);
  calfBolsterShape.bezierCurveTo(0.135, -0.12, 0.13, -0.24, 0.095, -0.32);
  calfBolsterShape.quadraticCurveTo(0.02, -0.355, -0.065, -0.32);
  calfBolsterShape.lineTo(-0.075, -0.03);
  calfBolsterShape.closePath();

  const calfBolsterGeo = new THREE.ExtrudeGeometry(calfBolsterShape, {
    depth: 0.052,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 4,
    curveSegments: 18
  });
  calfBolsterGeo.translate(0, 0, -0.026);
  calfBolsterGeo.rotateY(-Math.PI / 2);

  // 6. Sculpted curved lower footwell pod shell (diamond-quilted on chair-1, piano-black + chrome rim on chair-2)
  const footPodShape = new THREE.Shape();
  footPodShape.moveTo(-0.06, -0.29);
  footPodShape.lineTo(0.24, -0.31);
  footPodShape.bezierCurveTo(0.31, -0.33, 0.32, -0.43, 0.25, -0.47);
  footPodShape.lineTo(-0.04, -0.465);
  footPodShape.quadraticCurveTo(-0.10, -0.44, -0.09, -0.34);
  footPodShape.closePath();

  const footPodGeo = new THREE.ExtrudeGeometry(footPodShape, {
    depth: 0.45,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.028,
    bevelSegments: 5,
    curveSegments: 20
  });
  footPodGeo.translate(0, 0, -0.225);
  footPodGeo.rotateY(-Math.PI / 2);

  // 7. Chrome U-rim collar around the top of the footwell pod (Image 2 signature detail!)
  const rimOuter = new THREE.Shape();
  rimOuter.absarc(-0.155, 0.0, 0.098, Math.PI * 0.5, Math.PI * 1.5, false);
  rimOuter.lineTo(0.155, -0.098);
  rimOuter.absarc(0.155, 0.0, 0.098, -Math.PI * 0.5, Math.PI * 0.5, false);
  rimOuter.closePath();

  const rimHole = new THREE.Path();
  rimHole.absarc(-0.152, 0.0, 0.078, Math.PI * 0.5, Math.PI * 1.5, false);
  rimHole.lineTo(0.152, -0.078);
  rimHole.absarc(0.152, 0.0, 0.078, -Math.PI * 0.5, Math.PI * 0.5, false);
  rimHole.closePath();
  rimOuter.holes.push(rimHole);

  const footChromeRimGeo = new THREE.ExtrudeGeometry(rimOuter, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 3,
    curveSegments: 20
  });
  footChromeRimGeo.rotateX(Math.PI / 2);

  // 8. Ergonomic U-shaped / Horseshoe headrest pillow (Image 1 & 2)
  const headUShape = new THREE.Shape();
  headUShape.moveTo(-0.22, -0.08);
  headUShape.bezierCurveTo(-0.24, 0.08, -0.18, 0.18, 0.0, 0.19);
  headUShape.bezierCurveTo(0.18, 0.18, 0.24, 0.08, 0.22, -0.08);
  headUShape.quadraticCurveTo(0.16, -0.12, 0.12, -0.05);
  headUShape.bezierCurveTo(0.12, 0.05, 0.08, 0.09, 0.0, 0.09);
  headUShape.bezierCurveTo(-0.08, 0.09, -0.12, 0.05, -0.12, -0.05);
  headUShape.quadraticCurveTo(-0.16, -0.12, -0.22, -0.08);

  const headrestHorseShoeGeo = new THREE.ExtrudeGeometry(headUShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.022,
    bevelSegments: 4,
    curveSegments: 20
  });
  headrestHorseShoeGeo.translate(0, 0, -0.0275);

  // 9. Articulated tablet gooseneck tube & hanging coiled cord (Image 1 & 2)
  const stalkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.012, 0.09, 0.01),
    new THREE.Vector3(-0.032, 0.20, 0.032),
    new THREE.Vector3(-0.012, 0.285, 0.055)
  ]);
  const stalkTubeGeo = new THREE.TubeGeometry(stalkCurve, 22, 0.0085, 10, false);

  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.012, 0.26, 0.05),
    new THREE.Vector3(0.012, 0.17, 0.042),
    new THREE.Vector3(0.032, 0.07, 0.02),
    new THREE.Vector3(0.048, -0.015, -0.01)
  ]);
  const cordTubeGeo = new THREE.TubeGeometry(cordCurve, 18, 0.0032, 8, false);

  // 10. Diagonal chrome light-catch accent rib along outer shell (KINGSPORT)
  const ribCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.18, 0.06),
    new THREE.Vector3(0, -0.06, -0.12),
    new THREE.Vector3(0, 0.14, -0.34),
    new THREE.Vector3(0, 0.34, -0.47)
  ]);
  const chromeRibGeo = new THREE.TubeGeometry(ribCurve, 20, 0.0065, 8, false);

  return {
    baseGeo,
    sideShellGeo,
    flankFairingGeo,
    seatCushionGeo,
    calfBolsterGeo,
    footPodGeo,
    footChromeRimGeo,
    headrestHorseShoeGeo,
    stalkTubeGeo,
    cordTubeGeo,
    chromeRibGeo
  };
}

/**
 * Soft peaceful closed-eye face texture for NPC guests relaxing in Zero-G massage chairs.
 */
function createRelaxedNpcFaceTexture(gender: 'male' | 'female'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const skinGrad = ctx.createRadialGradient(128, 128, 18, 128, 128, 128);
  skinGrad.addColorStop(0, gender === 'female' ? '#fde3d2' : '#f1c9ae');
  skinGrad.addColorStop(1, gender === 'female' ? '#efc2a7' : '#dca988');
  ctx.fillStyle = skinGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft warm rosy cheek blush
  for (const cx of [86, 170]) {
    const blush = ctx.createRadialGradient(cx, 146, 4, cx, 146, 28);
    blush.addColorStop(0, gender === 'female' ? 'rgba(235, 130, 142, 0.34)' : 'rgba(205, 118, 108, 0.16)');
    blush.addColorStop(1, 'rgba(235, 130, 142, 0)');
    ctx.fillStyle = blush;
    ctx.fillRect(cx - 32, 114, 64, 64);
  }

  // Soft natural eyebrows
  ctx.strokeStyle = gender === 'female' ? '#583b2c' : '#2d231d';
  ctx.lineWidth = gender === 'female' ? 4.2 : 6.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(74, 102);
  ctx.quadraticCurveTo(96, 94, 114, 101);
  ctx.moveTo(142, 101);
  ctx.quadraticCurveTo(160, 94, 182, 102);
  ctx.stroke();

  // Peaceful closed smiling eyes (curved serene eyelids)
  ctx.strokeStyle = '#2d1e18';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(78, 124);
  ctx.quadraticCurveTo(96, 136, 114, 124);
  ctx.moveTo(142, 124);
  ctx.quadraticCurveTo(160, 136, 178, 124);
  ctx.stroke();

  if (gender === 'female') {
    // Delicate outer eyelashes
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(79, 125);
    ctx.lineTo(72, 120);
    ctx.moveTo(177, 125);
    ctx.lineTo(184, 120);
    ctx.stroke();
  }

  // Subtle nose bridge shadow
  ctx.strokeStyle = 'rgba(165, 110, 86, 0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(128, 124);
  ctx.quadraticCurveTo(125, 146, 128, 154);
  ctx.stroke();

  // Serene relaxed smile
  ctx.strokeStyle = gender === 'female' ? '#c95c68' : '#a85f56';
  ctx.lineWidth = gender === 'female' ? 5.2 : 4.2;
  ctx.beginPath();
  ctx.moveTo(106, 176);
  ctx.quadraticCurveTo(128, 189, 150, 176);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function SculptedMassageChair({
  chairId,
  finish,
  position,
  rotationY,
  env,
  occupiedByNpc = false,
  npcGender = 'female'
}: {
  chairId: MassageChairId;
  finish: MassageChairFinish;
  position: [number, number, number];
  rotationY: number;
  env: THREE.Texture;
  occupiedByNpc?: boolean;
  npcSeed?: number;
  npcGender?: 'male' | 'female';
}) {
  const isToshiko = finish === 'toshiko-obsidian';
  const isEjected = useGameStore((s) => s.ejectedMassageChairIds.includes(chairId));
  const isStillOccupied = occupiedByNpc && !isEjected;

  const chairRootRef = useRef<THREE.Group | null>(null);
  const cradleRef = useRef<THREE.Group | null>(null);
  const backrestRef = useRef<THREE.Group | null>(null);
  const footrestRef = useRef<THREE.Group | null>(null);
  const screenMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const ledMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const npcHeadRef = useRef<THREE.Group | null>(null);
  const yankedNpcRef = useRef<THREE.Group | null>(null);
  const yankedBodyRef = useRef<THREE.Group | null>(null);
  const yankedArmLRef = useRef<THREE.Group | null>(null);
  const yankedArmRRef = useRef<THREE.Group | null>(null);
  const yankedLegLRef = useRef<THREE.Group | null>(null);
  const yankedLegRRef = useRef<THREE.Group | null>(null);
  const yankedCalfLRef = useRef<THREE.Group | null>(null);
  const yankedCalfRRef = useRef<THREE.Group | null>(null);
  const yankFallPlayedRef = useRef(false);
  const reclineRef = useRef(isStillOccupied ? 0.88 : 0);
  const wasRunningRef = useRef(false);

  const geos = useMemo(buildSculptedChairGeometries, []);
  const npcFaceTex = useMemo(
    () => (occupiedByNpc ? createRelaxedNpcFaceTexture(npcGender) : null),
    [occupiedByNpc, npcGender]
  );

  // Bright, warm matte pebbled & diamond-quilted leather maps with clearly visible orange & reddish-brown motifs
  const textures = useMemo(() => {
    const smoothLeather = createMassageLeatherMaps(
      isToshiko ? '#e0a978' : '#d6895e',
      false,
      2.4,
      2.4,
      '#f48836',
      '#9e3a22'
    );
    const quiltedLeather = createMassageLeatherMaps(
      isToshiko ? '#e59a5c' : '#cf6944',
      true,
      2.8,
      2.8,
      '#f6923c',
      '#8f2f1c'
    );
    const shellMatte = createMassageLeatherMaps(
      isToshiko ? '#d4b89e' : '#b85a3a',
      false,
      2.0,
      2.0,
      '#f08332',
      '#8b311e'
    );
    const brandTex = createSideBrandTexture(finish);
    const tabletUiTex = createTouchscreenUiTexture();
    return { smoothLeather, quiltedLeather, shellMatte, brandTex, tabletUiTex };
  }, [finish, isToshiko]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      textures.smoothLeather.colorMap.dispose();
      textures.smoothLeather.bumpMap.dispose();
      textures.smoothLeather.roughnessMap.dispose();
      textures.quiltedLeather.colorMap.dispose();
      textures.quiltedLeather.bumpMap.dispose();
      textures.quiltedLeather.roughnessMap.dispose();
      textures.shellMatte.colorMap.dispose();
      textures.shellMatte.bumpMap.dispose();
      textures.shellMatte.roughnessMap.dispose();
      textures.brandTex.dispose();
      textures.tabletUiTex.dispose();
      npcFaceTex?.dispose();
    };
  }, [geos, textures, npcFaceTex]);

  useEffect(() => {
    return () => {
      if (wasRunningRef.current) {
        soundManager.setMassageHumActive(false);
        wasRunningRef.current = false;
      }
      if (liveMassageState.seatedChairId === chairId) {
        liveMassageState.seatedChairId = null;
        liveMassageState.reclineProgress = 0;
        liveMassageState.vibeX = 0;
        liveMassageState.vibeY = 0;
        liveMassageState.vibeZ = 0;
        liveMassageState.isRunning = false;
      }
    };
  }, [chairId]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const store = useGameStore.getState();
    const ejectedNow = store.ejectedMassageChairIds.includes(chairId) || liveMassageState.ejectedChairIds.has(chairId);
    const activeOcc = occupiedByNpc && !ejectedNow;
    const isThisSeated = !activeOcc && store.seatedMassageChairId === chairId;
    const nowMs = Date.now();
    const isPlayerRunning = isThisSeated && store.massageActiveUntil > nowMs;
    const isRunning = activeOcc || isPlayerRunning;

    if (!activeOcc && isPlayerRunning !== wasRunningRef.current) {
      wasRunningRef.current = isPlayerRunning;
      if (isPlayerRunning) {
        soundManager.setMassageHumActive(true);
      } else {
        soundManager.setMassageHumActive(false);
        if (isThisSeated && store.massageActiveUntil > 0 && store.massageActiveUntil <= nowMs) {
          store.setToast('Hết thời gian mát xa! Bạn có thể bấm "Đút tiền" tiếp hoặc "Đứng dậy".');
        }
      }
    }

    const targetRecline = activeOcc ? 0.88 : isPlayerRunning ? 1 : 0;
    reclineRef.current = THREE.MathUtils.damp(reclineRef.current, targetRecline, 2.35, dt);
    const rec = reclineRef.current;

    const vibeAmp = isPlayerRunning ? 0.0052 : activeOcc ? 0.0036 : 0;
    const vibeX = vibeAmp * Math.sin(t * 28.0) * Math.sin(t * 2.2);
    const vibeY = vibeAmp * 0.72 * Math.sin(t * 36.0 + 1.1);
    const vibeZ = vibeAmp * 0.55 * Math.cos(t * 22.0);

    if (isThisSeated) {
      liveMassageState.seatedChairId = chairId;
      liveMassageState.reclineProgress = rec;
      liveMassageState.vibeX = vibeX;
      liveMassageState.vibeY = vibeY;
      liveMassageState.vibeZ = vibeZ;
      liveMassageState.isRunning = isPlayerRunning;
    } else if (liveMassageState.seatedChairId === chairId) {
      liveMassageState.seatedChairId = null;
      liveMassageState.reclineProgress = 0;
      liveMassageState.vibeX = 0;
      liveMassageState.vibeY = 0;
      liveMassageState.vibeZ = 0;
      liveMassageState.isRunning = false;
    }

    if (cradleRef.current) {
      cradleRef.current.position.set(
        vibeX,
        MASSAGE_CRADLE.pivotY + vibeY,
        MASSAGE_CRADLE.pivotZ + vibeZ
      );
      cradleRef.current.rotation.x = THREE.MathUtils.lerp(
        MASSAGE_CRADLE.cradlePitchIdle,
        MASSAGE_CRADLE.cradlePitchActive,
        rec
      );
      cradleRef.current.rotation.z = isRunning ? Math.sin(t * 14.0) * 0.004 : 0;
    }
    if (backrestRef.current) {
      backrestRef.current.rotation.x = THREE.MathUtils.lerp(
        MASSAGE_CRADLE.backrestPitchIdle,
        MASSAGE_CRADLE.backrestPitchActive,
        rec
      );
    }
    if (footrestRef.current) {
      footrestRef.current.rotation.x = THREE.MathUtils.lerp(
        MASSAGE_CRADLE.footrestPitchIdle,
        MASSAGE_CRADLE.footrestPitchActive,
        rec
      );
    }
    if (npcHeadRef.current && activeOcc) {
      npcHeadRef.current.rotation.z = Math.sin(t * 0.85 + position[0]) * 0.08;
      npcHeadRef.current.rotation.x = 0.08 + Math.sin(t * 1.4 + position[0]) * 0.03;
    }

    // Animate yanked NPC being pulled forward onto their feet on the floor, stumbling back, and falling cleanly onto the ground!
    if (yankedNpcRef.current && occupiedByNpc) {
      const yank = liveMassageState.activeYank;
      if (yank && yank.chairId === chairId) {
        const el = (performance.now() - yank.startedAtMs) / 1000;
        if (el < 12.0) {
          yankedNpcRef.current.visible = true;
          const thighLen = 0.40;
          const calfLen = 0.40;
          let gx = 0;
          let gz = 0.52;
          let gyaw = 0;
          let bodyPitch = 0;
          let bodyRoll = 0;
          let legLPitch = 0;
          let legRPitch = 0;
          let calfLPitch = 0;
          let calfRPitch = 0;
          let armLPitch = -0.6;
          let armRPitch = -0.6;
          let armLRoll = 0.45;
          let armRRoll = -0.45;
          let hipY = 0.78;

          if (el < 0.46) {
            // Stage 1: Pulled forward off the chair cushion with BOTH feet planting firmly on the floor (y = 0)
            const u = el / 0.46;
            const ease = u * u * (3 - 2 * u);
            gz = THREE.MathUtils.lerp(0.46, 0.92, ease);
            gx = THREE.MathUtils.lerp(0, 0.08, ease);
            legLPitch = THREE.MathUtils.lerp(-0.92, -0.32, ease);
            legRPitch = THREE.MathUtils.lerp(-0.84, -0.22, ease);
            calfLPitch = THREE.MathUtils.lerp(1.36, 0.48, ease);
            calfRPitch = THREE.MathUtils.lerp(1.24, 0.36, ease);
            // Compute exact hip height so lowest foot sole stays grounded at y = 0.02
            const stanceDropL = thighLen * Math.cos(legLPitch) + calfLen * Math.cos(legLPitch + calfLPitch);
            const stanceDropR = thighLen * Math.cos(legRPitch) + calfLen * Math.cos(legRPitch + calfRPitch);
            hipY = Math.max(stanceDropL, stanceDropR) + 0.035;
            bodyPitch = THREE.MathUtils.lerp(0.32, -0.10, ease);
            bodyRoll = Math.sin(u * Math.PI) * 0.14;
            armLPitch = THREE.MathUtils.lerp(-0.85, -1.35, ease);
            armRPitch = THREE.MathUtils.lerp(-0.85, -1.25, ease);
            armLRoll = 0.48;
            armRRoll = -0.48;
          } else if (el < 0.98) {
            // Stage 2: Stumbles backward with feet stepping/sliding on the floor before losing balance!
            const u = (el - 0.46) / 0.52;
            const stepWave = Math.sin(u * Math.PI * 2.5);
            gz = THREE.MathUtils.lerp(0.92, 1.56, u);
            gx = THREE.MathUtils.lerp(0.08, 0.28, u);
            gyaw = THREE.MathUtils.lerp(0, 0.28, u);
            legLPitch = -0.24 + stepWave * 0.36;
            legRPitch = -0.24 - stepWave * 0.36;
            calfLPitch = 0.36 + Math.max(0, -stepWave) * 0.28;
            calfRPitch = 0.36 + Math.max(0, stepWave) * 0.28;
            const stanceDropL = thighLen * Math.cos(legLPitch) + calfLen * Math.cos(legLPitch + calfLPitch);
            const stanceDropR = thighLen * Math.cos(legRPitch) + calfLen * Math.cos(legRPitch + calfRPitch);
            hipY = Math.max(stanceDropL, stanceDropR) + 0.03;
            bodyPitch = THREE.MathUtils.lerp(-0.10, -0.44, u);
            bodyRoll = Math.sin(u * Math.PI * 3) * 0.24;
            armLPitch = -1.45 - Math.sin(u * 12) * 0.24;
            armRPitch = -1.45 + Math.sin(u * 12) * 0.24;
            armLRoll = 0.72;
            armRRoll = -0.72;
          } else if (el < 1.38) {
            // Stage 3: Topples onto back on the floor with heels still grounded
            const u = (el - 0.98) / 0.40;
            const ease = u * u * (3 - 2 * u);
            gz = THREE.MathUtils.lerp(1.56, 1.84, ease);
            gx = THREE.MathUtils.lerp(0.28, 0.36, ease);
            gyaw = THREE.MathUtils.lerp(0.28, 0.40, ease);
            hipY = THREE.MathUtils.lerp(0.74, 0.14, ease);
            bodyPitch = THREE.MathUtils.lerp(-0.44, -Math.PI / 2 + 0.08, ease);
            bodyRoll = THREE.MathUtils.lerp(0.14, 0.10, ease);
            legLPitch = THREE.MathUtils.lerp(-0.22, -0.18, ease);
            legRPitch = THREE.MathUtils.lerp(-0.14, -0.10, ease);
            calfLPitch = THREE.MathUtils.lerp(0.38, 0.26, ease);
            calfRPitch = THREE.MathUtils.lerp(0.30, 0.18, ease);
            armLPitch = THREE.MathUtils.lerp(-1.4, -0.22, ease);
            armRPitch = THREE.MathUtils.lerp(-1.4, -0.22, ease);
            armLRoll = 0.85;
            armRRoll = -0.85;
          } else {
            if (!yankFallPlayedRef.current) {
              yankFallPlayedRef.current = true;
              soundManager.playFloorFall();
            }
            gz = 1.84;
            gx = 0.36;
            gyaw = 0.40;
            hipY = 0.14;
            bodyPitch = -Math.PI / 2 + 0.08;
            bodyRoll = 0.10;
            legLPitch = -0.18;
            legRPitch = -0.10;
            calfLPitch = 0.26;
            calfRPitch = 0.18;
            armLPitch = -0.22;
            armRPitch = -0.22;
            armLRoll = 0.85;
            armRRoll = -0.85;
          }

          yankedNpcRef.current.position.set(gx, 0, gz);
          yankedNpcRef.current.rotation.set(0, gyaw, 0);
          if (yankedBodyRef.current) {
            yankedBodyRef.current.position.set(0, hipY, 0);
            yankedBodyRef.current.rotation.set(bodyPitch, 0, bodyRoll);
          }
          if (yankedLegLRef.current) yankedLegLRef.current.rotation.set(legLPitch, 0, 0.06);
          if (yankedLegRRef.current) yankedLegRRef.current.rotation.set(legRPitch, 0, -0.06);
          if (yankedCalfLRef.current) yankedCalfLRef.current.rotation.set(calfLPitch, 0, 0);
          if (yankedCalfRRef.current) yankedCalfRRef.current.rotation.set(calfRPitch, 0, 0);
          if (yankedArmLRef.current) yankedArmLRef.current.rotation.set(armLPitch, 0, armLRoll);
          if (yankedArmRRef.current) yankedArmRRef.current.rotation.set(armRPitch, 0, armRRoll);
        } else {
          yankedNpcRef.current.visible = false;
        }
      } else {
        yankedNpcRef.current.visible = false;
        yankFallPlayedRef.current = false;
      }
    }

    if (screenMatRef.current) {
      screenMatRef.current.emissiveIntensity = isRunning
        ? 0.95 + Math.sin(t * 3.8) * 0.14
        : 0.52;
    }
    if (ledMatRef.current) {
      ledMatRef.current.emissiveIntensity = isRunning
        ? 1.15 + Math.sin(t * 5.0) * 0.25
        : 0.35;
    }

    const dmg = liveCarState.chairDamage[chairId];
    if (chairRootRef.current && dmg) {
      chairRootRef.current.position.x = THREE.MathUtils.damp(
        chairRootRef.current.position.x,
        position[0] + dmg.offsetX,
        9,
        dt
      );
      chairRootRef.current.position.z = THREE.MathUtils.damp(
        chairRootRef.current.position.z,
        position[2] + dmg.offsetZ,
        9,
        dt
      );
      chairRootRef.current.rotation.y = THREE.MathUtils.damp(
        chairRootRef.current.rotation.y,
        rotationY + dmg.yawOffset,
        9,
        dt
      );
    }
  });

  const handleChairClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const store = useGameStore.getState();
    const stillOcc = occupiedByNpc && !store.ejectedMassageChairIds.includes(chairId);
    if (stillOcc) return;
    if (store.seatedMassageChairId || store.isMirrorMode || store.isCharacterView) return;
    const d = Math.hypot(livePlayerTransform.x - position[0], livePlayerTransform.z - position[2]);
    if (d <= 2.9) {
      store.sitOnMassageChair(chairId);
    }
  };

  // Shared PBR material props — PURE MATTE non-reflective pebbled leather (roughness ~0.95, metalness 0, zero glare!)
  const interiorSmoothProps = {
    color: '#ffffff',
    map: textures.smoothLeather.colorMap,
    bumpMap: textures.smoothLeather.bumpMap,
    bumpScale: 0.011,
    roughnessMap: textures.smoothLeather.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    envMap: env,
    envMapIntensity: 0.03
  };

  const interiorQuiltedProps = {
    color: '#ffffff',
    map: textures.quiltedLeather.colorMap,
    bumpMap: textures.quiltedLeather.bumpMap,
    bumpScale: 0.022,
    roughnessMap: textures.quiltedLeather.roughnessMap,
    roughness: 0.97,
    metalness: 0.0,
    envMap: env,
    envMapIntensity: 0.02
  };

  const outerShellProps = {
    color: '#ffffff',
    map: textures.shellMatte.colorMap,
    bumpMap: textures.shellMatte.bumpMap,
    bumpScale: 0.009,
    roughnessMap: textures.shellMatte.roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
    envMap: env,
    envMapIntensity: 0.04
  };

  const chromeProps = {
    color: '#d2c8be',
    roughness: 0.44,
    metalness: 0.52,
    envMap: env,
    envMapIntensity: 0.30
  };

  const matteRedBrownSideProps = {
    color: '#a9482e',
    map: textures.shellMatte.colorMap,
    bumpMap: textures.shellMatte.bumpMap,
    bumpScale: 0.009,
    roughnessMap: textures.shellMatte.roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
    envMap: env,
    envMapIntensity: 0.03
  };

  const orangeAccent = '#f07c2b';

  return (
    <group
      ref={chairRootRef}
      name={`sculptedMassageChair_${chairId}`}
      position={position}
      rotation={[0, rotationY, 0]}
      onClick={handleChairClick}
    >
      {/* =====================================================================
          1. SCULPTED SLOPED PEDESTAL BASE + MATTE TRIM + REAR CASTER WHEELS
          ===================================================================== */}
      <mesh geometry={geos.baseGeo} position={[0, 0.024, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#755543" roughness={0.92} metalness={0.0} envMap={env} envMapIntensity={0.04} />
      </mesh>
      <mesh position={[0, 0.052, -0.09]} castShadow>
        <boxGeometry args={[0.635, 0.016, 0.76]} />
        <meshStandardMaterial color="#b9673c" roughness={0.88} metalness={0.04} envMap={env} envMapIntensity={0.06} />
      </mesh>
      {/* Heavy black-iron hydraulic zero-gravity support rails under cradle */}
      {([-0.20, 0.20] as const).map((rx) => (
        <mesh key={`rail-${rx}`} position={[rx, 0.23, -0.06]} rotation={[0.14, 0, 0]} castShadow>
          <boxGeometry args={[0.045, 0.18, 0.44]} />
          <meshStandardMaterial color="#181a20" roughness={0.44} metalness={0.68} />
        </mesh>
      ))}
      {/* Rear transport caster wheels (exact match to Image 1!) */}
      {([-0.24, 0.24] as const).map((wx) => (
        <mesh key={`wheel-${wx}`} position={[wx, 0.036, -0.50]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.036, 0.036, 0.028, 16]} />
          <meshStandardMaterial color="#16181d" roughness={0.82} metalness={0.18} />
        </mesh>
      ))}

      {/* =====================================================================
          2. ZERO-GRAVITY RECLINING COCOON CRADLE (Moves smoothly as one unit)
          ===================================================================== */}
      <group
        ref={cradleRef}
        position={[0, MASSAGE_CRADLE.pivotY, MASSAGE_CRADLE.pivotZ]}
        rotation={[MASSAGE_CRADLE.cradlePitchIdle, 0, 0]}
      >
        {/* --- A. LEFT & RIGHT SWEEPING C-SHAPED COCOON SIDE SHELLS --- */}
        {([-1, 1] as const).map((side) => (
          <group key={`side-cocoon-${side}`}>
            {/* Primary continuous curved matte-leather / shell cocoon flank */}
            <mesh
              geometry={geos.sideShellGeo}
              position={[side * 0.325, 0, 0]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial {...(isToshiko ? outerShellProps : outerShellProps)} />
            </mesh>

            {/* Plush padded matte-leather upper armrest ridge where character's forearms rest */}
            <mesh
              position={[side * 0.305, 0.205, 0.06]}
              rotation={[0.08, 0, 0]}
              castShadow
              receiveShadow
            >
              <capsuleGeometry args={[0.062, 0.34, 10, 18]} />
              <meshStandardMaterial {...interiorSmoothProps} />
            </mesh>
            {/* Rounded front armrest nose wrap transitioning smoothly to calf sides */}
            <mesh position={[side * 0.305, 0.145, 0.265]} rotation={[0.52, 0, 0]} castShadow>
              <capsuleGeometry args={[0.056, 0.14, 8, 14]} />
              <meshStandardMaterial {...interiorSmoothProps} />
            </mesh>

            {/* Recessed slanted inner forearm air-compression flaps (Image 2 detail!) */}
            <mesh
              position={[side * 0.238, 0.125, 0.09]}
              rotation={[0.14, 0, side * 0.34]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.048, 0.075, 0.29]} />
              <meshStandardMaterial {...interiorSmoothProps} />
            </mesh>
            <mesh
              position={[side * 0.242, 0.045, 0.095]}
              rotation={[0.10, 0, side * 0.18]}
              receiveShadow
            >
              <boxGeometry args={[0.046, 0.068, 0.27]} />
              <meshStandardMaterial {...interiorSmoothProps} />
            </mesh>

            {/* Outer Brand Fairing & Trim: Warm Matte Leather Flanks with Orange & Reddish-Brown Accents */}
            {isToshiko ? (
              <group position={[side * 0.422, 0, 0]}>
                <mesh
                  position={[0, 0.055, -0.03]}
                  rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, side > 0 ? 0.42 : -0.42]}
                >
                  <boxGeometry args={[0.48, 0.088, 0.014]} />
                  <meshStandardMaterial
                    map={textures.brandTex}
                    roughness={0.86}
                    metalness={0.02}
                    envMap={env}
                    envMapIntensity={0.08}
                  />
                </mesh>
                <mesh position={[0.002 * side, -0.02, -0.29]} rotation={[0.16, 0, 0]}>
                  <boxGeometry args={[0.015, 0.36, 0.038]} />
                  <meshStandardMaterial color="#a4422a" roughness={0.92} metalness={0.0} />
                </mesh>
                <mesh position={[0.005 * side, -0.02, -0.312]} rotation={[0.16, 0, 0]}>
                  <boxGeometry args={[0.014, 0.30, 0.014]} />
                  <meshStandardMaterial color={orangeAccent} roughness={0.90} metalness={0.0} />
                </mesh>
              </group>
            ) : (
              <group position={[side * 0.402, 0, 0]}>
                {/* Matte textured reddish-brown leather side flank panel (non-reflective!) */}
                <mesh geometry={geos.flankFairingGeo} castShadow>
                  <meshStandardMaterial {...matteRedBrownSideProps} />
                </mesh>
                {/* Warm bright orange matte piping accent rib along flank bevel */}
                <mesh geometry={geos.chromeRibGeo} position={[side * 0.022, 0.02, 0.02]}>
                  <meshStandardMaterial color={orangeAccent} roughness={0.92} metalness={0.0} />
                </mesh>
                <mesh
                  position={[side * 0.026, 0.30, -0.33]}
                  rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, side > 0 ? 0.48 : -0.48]}
                >
                  <planeGeometry args={[0.20, 0.048]} />
                  <meshStandardMaterial map={textures.brandTex} roughness={0.86} metalness={0.02} />
                </mesh>
              </group>
            )}
          </group>
        ))}

        {/* --- B. ARMREST QUICK-CONTROL METALLIC STRIP & CHROME ROTARY DIAL (Image 2!) --- */}
        <group position={[0.295, 0.242, 0.06]} rotation={[0.08, 0, 0]}>
          <mesh>
            <boxGeometry args={[0.046, 0.012, 0.21]} />
            <meshStandardMaterial {...chromeProps} roughness={0.26} />
          </mesh>
          <mesh position={[0, 0.012, 0.055]}>
            <cylinderGeometry args={[0.018, 0.020, 0.016, 18]} />
            <meshStandardMaterial {...chromeProps} />
          </mesh>
          {/* Glowing mode indicator ring */}
          <mesh position={[0, 0.021, 0.055]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.013, 0.017, 18]} />
            <meshStandardMaterial
              ref={ledMatRef}
              color={orangeAccent}
              emissive={orangeAccent}
              emissiveIntensity={0.45}
              roughness={0.3}
            />
          </mesh>
        </group>

        {/* --- C. SCULPTED CONTOURED SEAT CUSHION & UNDER-CRADLE SHELL --- */}
        <mesh geometry={geos.seatCushionGeo} position={[0, -0.02, 0.0]} castShadow receiveShadow>
          <meshStandardMaterial {...interiorQuiltedProps} />
        </mesh>
        {/* Solid dark contoured under-belly enclosure */}
        <mesh position={[0, -0.17, -0.03]} castShadow>
          <boxGeometry args={[0.58, 0.14, 0.62]} />
          <meshStandardMaterial {...outerShellProps} />
        </mesh>

        {/* --- RECLINING NPC PELVIS & THIGHS (hidden once yanked out by player!) --- */}
        {isStillOccupied && (
          <group name={`massageNpcLower_${chairId}`}>
            {/* Hips / pelvis resting naturally into sculpted seat cushion */}
            <mesh position={[0, 0.085, 0.01]} scale={[1.15, 0.72, 1.05]} castShadow>
              <sphereGeometry args={[0.145, 16, 12]} />
              <meshStandardMaterial
                color={npcGender === 'female' ? '#d9b8a2' : '#2e3a4d'}
                roughness={0.78}
              />
            </mesh>
            {/* Left & Right Thighs resting across seat into calf channel entrance */}
            {([-0.105, 0.105] as const).map((tx) => (
              <mesh
                key={`npc-thigh-${tx}`}
                position={[tx, 0.085, 0.18]}
                rotation={[Math.PI / 2 - 0.14, 0, 0]}
                castShadow
              >
                <capsuleGeometry args={[0.064, 0.24, 8, 14]} />
                <meshStandardMaterial
                  color={npcGender === 'female' ? '#f5d2be' : '#2e3a4d'}
                  roughness={0.74}
                />
              </mesh>
            ))}
            {/* Female skirt drape over lap */}
            {npcGender === 'female' && (
              <mesh position={[0, 0.11, 0.09]} rotation={[Math.PI / 2 - 0.12, 0, 0]} castShadow>
                <cylinderGeometry args={[0.145, 0.195, 0.22, 18]} />
                <meshStandardMaterial color="#e8a7b8" roughness={0.68} />
              </mesh>
            )}
          </group>
        )}

        {/* --- D. ARTICULATED RECLINING BACKREST, SHOULDER PODS & HORSESHOE HEADREST --- */}
        <group
          ref={backrestRef}
          position={[0, 0.01, -0.14]}
          rotation={[MASSAGE_CRADLE.backrestPitchIdle, 0, 0]}
        >
          {/* Curved sculpted outer dark capsule rear shell */}
          <mesh position={[0, 0.36, -0.13]} castShadow receiveShadow>
            <boxGeometry args={[0.56, 0.78, 0.12]} />
            <meshStandardMaterial {...outerShellProps} />
          </mesh>
          {/* Rounded top rear cap sealing the capsule hood */}
          <mesh position={[0, 0.75, -0.06]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.095, 0.095, 0.56, 18]} />
            <meshStandardMaterial {...outerShellProps} />
          </mesh>

          {/* Plush multi-panel diamond-quilted inner backrest & lumbar cushion */}
          <mesh position={[0, 0.30, -0.02]} castShadow receiveShadow>
            <boxGeometry args={[0.46, 0.56, 0.105]} />
            <meshStandardMaterial {...interiorQuiltedProps} />
          </mesh>
          {/* Contoured lumbar roller pillow */}
          <mesh position={[0, 0.11, 0.032]} rotation={[0, 0, Math.PI / 2]} receiveShadow>
            <capsuleGeometry args={[0.052, 0.32, 8, 16]} />
            <meshStandardMaterial {...interiorSmoothProps} />
          </mesh>

          {/* Ergonomic U-shaped / Horseshoe Head & Neck Pillow (Image 1 & 2!) */}
          <group position={[0, 0.64, 0.028]} rotation={[0.14, 0, 0]}>
            <mesh geometry={geos.headrestHorseShoeGeo} castShadow receiveShadow>
              <meshStandardMaterial {...interiorSmoothProps} />
            </mesh>
            {/* Central horizontal-ribbed neck support cushion inside the U-cradle */}
            <mesh position={[0, -0.01, 0.008]} receiveShadow>
              <boxGeometry args={[0.25, 0.19, 0.068]} />
              <meshStandardMaterial {...interiorSmoothProps} />
            </mesh>
            {/* Crisp horizontal stitch pleats across the headrest pillow (Image 2 detail!) */}
            {([-0.045, 0.0, 0.045] as const).map((ry) => (
              <mesh key={`head-rib-${ry}`} position={[0, ry - 0.01, 0.044]}>
                <boxGeometry args={[0.23, 0.006, 0.006]} />
                <meshStandardMaterial color="#141114" roughness={0.92} />
              </mesh>
            ))}
          </group>

          {/* Dual-Fold Sculpted Shoulder Air-Compression Pods + Satin Chrome Speaker Grilles */}
          {([-1, 1] as const).map((side) => (
            <group key={`shoulder-pod-${side}`}>
              {/* Outer folded shoulder pillow */}
              <mesh
                position={[side * 0.228, 0.44, 0.065]}
                rotation={[0.06, side * -0.28, side * 0.12]}
                castShadow
                receiveShadow
              >
                <capsuleGeometry args={[0.056, 0.15, 8, 14]} />
                <meshStandardMaterial {...interiorSmoothProps} />
              </mesh>
              {/* Inner curved shoulder airbag fold */}
              <mesh
                position={[side * 0.195, 0.42, 0.048]}
                rotation={[0.08, side * -0.18, side * 0.06]}
                receiveShadow
              >
                <capsuleGeometry args={[0.042, 0.12, 8, 12]} />
                <meshStandardMaterial {...interiorSmoothProps} />
              </mesh>
              {/* Satin-chrome elliptical Bluetooth audio speaker grille above shoulder (Image 2!) */}
              <mesh
                position={[side * 0.22, 0.62, 0.055]}
                rotation={[0.12, side * -0.42, side * 0.22]}
              >
                <boxGeometry args={[0.022, 0.085, 0.055]} />
                <meshStandardMaterial {...chromeProps} roughness={0.28} />
              </mesh>
              <mesh
                position={[side * 0.214, 0.62, 0.058]}
                rotation={[0.12, side * -0.42, side * 0.22]}
              >
                <boxGeometry args={[0.016, 0.065, 0.038]} />
                <meshStandardMaterial color="#1a1d24" roughness={0.68} metalness={0.45} />
              </mesh>
            </group>
          ))}

          {/* --- RECLINING NPC UPPER BODY, ARMS & PEACEFUL HEAD ON HEADREST PILLOW --- */}
          {isStillOccupied && npcFaceTex && (
            <group name={`massageNpcUpper_${chairId}`} position={[0, 0.05, 0.075]}>
              {/* Torso leaning gently into quilted backrest */}
              <mesh position={[0, 0.25, 0.025]} scale={[1.05, 1.0, 0.72]} castShadow>
                <capsuleGeometry args={[0.132, 0.25, 10, 18]} />
                <meshStandardMaterial
                  color={npcGender === 'female' ? '#f4dce4' : '#dce6f2'}
                  roughness={0.72}
                />
              </mesh>
              {/* Shoulder collar / neckline */}
              <mesh position={[0, 0.435, 0.02]} castShadow>
                <cylinderGeometry args={[0.046, 0.056, 0.09, 14]} />
                <meshStandardMaterial
                  color={npcGender === 'female' ? '#f6d5c0' : '#ebc2a6'}
                  roughness={0.56}
                />
              </mesh>

              {/* Relaxed Arms resting along the plush padded armrests */}
              {([-1, 1] as const).map((side) => (
                <group key={`npc-arm-${side}`} position={[side * 0.175, 0.37, 0.03]}>
                  {/* Upper arm descending to elbow on side flank */}
                  <mesh position={[side * 0.055, -0.10, 0.055]} rotation={[0.52, 0, side * -0.34]} castShadow>
                    <capsuleGeometry args={[0.040, 0.17, 8, 12]} />
                    <meshStandardMaterial
                      color={npcGender === 'female' ? '#f4dce4' : '#dce6f2'}
                      roughness={0.72}
                    />
                  </mesh>
                  {/* Forearm resting calmly forward on armrest */}
                  <mesh position={[side * 0.095, -0.17, 0.205]} rotation={[1.25, 0, side * -0.06]} castShadow>
                    <capsuleGeometry args={[0.034, 0.17, 8, 12]} />
                    <meshStandardMaterial
                      color={npcGender === 'female' ? '#f6d5c0' : '#ebc2a6'}
                      roughness={0.58}
                    />
                  </mesh>
                  {/* Relaxed hand */}
                  <mesh position={[side * 0.098, -0.19, 0.315]}>
                    <sphereGeometry args={[0.034, 12, 10]} />
                    <meshStandardMaterial
                      color={npcGender === 'female' ? '#f6d5c0' : '#ebc2a6'}
                      roughness={0.58}
                    />
                  </mesh>
                </group>
              ))}

              {/* Peaceful Head resting comfortably inside the U-shaped headrest pillow */}
              <group ref={npcHeadRef} position={[0, 0.575, 0.045]}>
                {/* Sculpted skin head base */}
                <mesh castShadow>
                  <sphereGeometry args={[0.108, 20, 18]} />
                  <meshStandardMaterial
                    color={npcGender === 'female' ? '#f6d5c0' : '#ebc2a6'}
                    roughness={0.52}
                  />
                </mesh>
                {/* Serene closed-eye face plane wrapped cleanly across front of head */}
                <mesh position={[0, -0.005, 0.088]} scale={[0.92, 0.94, 0.55]}>
                  <sphereGeometry args={[0.064, 18, 14, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.18, Math.PI * 0.64]} />
                  <meshStandardMaterial map={npcFaceTex} roughness={0.48} />
                </mesh>
                {/* Styled Hair Cap */}
                {npcGender === 'female' ? (
                  <group>
                    <mesh position={[0, 0.028, -0.018]} scale={[1.08, 1.06, 1.06]}>
                      <sphereGeometry args={[0.112, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                      <meshStandardMaterial color="#3c261c" roughness={0.56} />
                    </mesh>
                    {/* Soft shoulder-length hair locks tucked over pillow */}
                    {([-1, 1] as const).map((hs) => (
                      <mesh key={`fhair-${hs}`} position={[hs * 0.092, -0.045, -0.025]} rotation={[0.15, 0, hs * 0.18]}>
                        <capsuleGeometry args={[0.036, 0.13, 8, 12]} />
                        <meshStandardMaterial color="#3c261c" roughness={0.56} />
                      </mesh>
                    ))}
                  </group>
                ) : (
                  <mesh position={[0, 0.032, -0.015]} scale={[1.05, 1.02, 1.04]}>
                    <sphereGeometry args={[0.11, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                    <meshStandardMaterial color="#1f1c1a" roughness={0.62} />
                  </mesh>
                )}
              </group>
            </group>
          )}
        </group>

        {/* --- E. ARTICULATED 3-BOLSTER CALF CRADLE & RECESSED FOOTWELL POD --- */}
        <group
          ref={footrestRef}
          position={[0, -0.02, 0.34]}
          rotation={[MASSAGE_CRADLE.footrestPitchIdle, 0, 0]}
        >
          {/* Rear backing plate tying the 3 vertical calf bolsters together */}
          <mesh position={[0, -0.15, -0.055]} castShadow receiveShadow>
            <boxGeometry args={[0.50, 0.33, 0.055]} />
            <meshStandardMaterial {...outerShellProps} />
          </mesh>

          {/* 3 Sculpted Vertical Calf Bolsters widened cleanly so seated player legs stay clearly visible */}
          {([-0.246, 0, 0.246] as const).map((bx) => {
            const isCenter = bx === 0;
            return (
              <group
                key={`calf-bolster-${bx}`}
                position={[bx, isCenter ? -0.02 : 0, isCenter ? -0.028 : -0.014]}
                scale={isCenter ? [0.52, 0.82, 0.62] : [0.84, 0.90, 0.78]}
              >
                <mesh geometry={geos.calfBolsterGeo} castShadow receiveShadow>
                  <meshStandardMaterial {...interiorSmoothProps} />
                </mesh>
                {/* Vertical leather pleat seams on bolster face */}
                <mesh position={[0, -0.15, 0.128]}>
                  <boxGeometry args={[0.005, 0.24, 0.006]} />
                  <meshStandardMaterial color="#121014" roughness={0.94} />
                </mesh>
              </group>
            );
          })}

          {/* Recessed dark calf-channel linings at x = ±0.113 where character's calves sit cleanly */}
          {([-0.113, 0.113] as const).map((cx) => (
            <mesh key={`calf-well-${cx}`} position={[cx, -0.15, -0.015]} receiveShadow>
              <boxGeometry args={[0.132, 0.31, 0.045]} />
              <meshStandardMaterial color="#141419" roughness={0.92} metalness={0.04} />
            </mesh>
          ))}

          {/* Matte sculpted outer calf armor caps on KINGSPORT */}
          {!isToshiko &&
            ([-1, 1] as const).map((side) => (
              <mesh
                key={`calf-cap-${side}`}
                position={[side * 0.278, -0.155, 0.025]}
                rotation={[0.06, 0, 0]}
                castShadow
              >
                <boxGeometry args={[0.024, 0.27, 0.145]} />
                <meshStandardMaterial {...matteRedBrownSideProps} />
              </mesh>
            ))}

          {/* Separate Lower Sculpted Footwell Pod (Diamond-Quilted Matte Leather) */}
          <group position={[0, 0, 0]}>
            <mesh geometry={geos.footPodGeo} castShadow receiveShadow>
              {isToshiko ? (
                <meshStandardMaterial {...interiorQuiltedProps} />
              ) : (
                <meshStandardMaterial {...matteRedBrownSideProps} />
              )}
            </mesh>

            {/* Gleaming brushed-chrome U-rim collar framing footwell top (Image 2 signature!) */}
            {!isToshiko && (
              <mesh geometry={geos.footChromeRimGeo} position={[0, -0.274, 0.105]}>
                <meshStandardMaterial {...chromeProps} />
              </mesh>
            )}

            {/* 2 Deep Recessed Circular Foot Cavities at x = ±0.113 (where feet tuck cleanly inside!) */}
            {([-0.113, 0.113] as const).map((fx) => (
              <group key={`foot-cavity-${fx}`} position={[fx, -0.285, 0.11]}>
                {/* Soft padded circular leather collar lip */}
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.068, 0.016, 12, 24]} />
                  <meshStandardMaterial {...interiorSmoothProps} />
                </mesh>
                {/* Dark recessed foot well opening */}
                <mesh position={[0, -0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.066, 22]} />
                  <meshStandardMaterial color="#0b0c10" roughness={0.95} metalness={0.05} />
                </mesh>
                {/* Inner soft sole-roller ridges visible inside the foot cavity */}
                <mesh position={[0, -0.026, 0.01]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.016, 0.016, 0.085, 10]} />
                  <meshStandardMaterial
                    color={isToshiko ? '#1b1d24' : '#4a1d2a'}
                    roughness={0.86}
                  />
                </mesh>
              </group>
            ))}
          </group>

          {/* --- RECLINING NPC CALVES & FEET TUCKED CLEANLY INTO CALF CHANNELS & FOOTWELLS --- */}
          {isStillOccupied && (
            <group name={`massageNpcCalves_${chairId}`}>
              {([-0.113, 0.113] as const).map((cx) => (
                <group key={`npc-calf-${cx}`} position={[cx, -0.12, 0.065]}>
                  <mesh rotation={[0.18, 0, 0]} castShadow>
                    <capsuleGeometry args={[0.046, 0.22, 8, 14]} />
                    <meshStandardMaterial
                      color={npcGender === 'female' ? '#f5d2be' : '#2e3a4d'}
                      roughness={0.72}
                    />
                  </mesh>
                  {/* Cozy socked feet tucked inside the circular massage footwells */}
                  <mesh position={[0, -0.155, 0.042]}>
                    <sphereGeometry args={[0.048, 12, 10]} />
                    <meshStandardMaterial color="#eef1f5" roughness={0.85} />
                  </mesh>
                </group>
              ))}
            </group>
          )}
        </group>

        {/* --- F. ARTICULATED GOOSENECK STALK + GLOWING TOUCHSCREEN TABLET (Right Armrest, Image 1 & 2!) --- */}
        <group position={[-0.315, 0.215, 0.16]}>
          {/* Chrome swivel mount socket on right armrest */}
          <mesh position={[0, 0.012, 0]}>
            <cylinderGeometry args={[0.024, 0.028, 0.024, 16]} />
            <meshStandardMaterial {...chromeProps} />
          </mesh>
          {/* Curved metallic gooseneck stalk */}
          <mesh geometry={geos.stalkTubeGeo} castShadow>
            <meshStandardMaterial color="#20242c" roughness={0.32} metalness={0.82} envMap={env} envMapIntensity={0.8} />
          </mesh>
          {/* Articulated elbow joint knuckle */}
          <mesh position={[-0.026, 0.165, 0.024]}>
            <sphereGeometry args={[0.014, 12, 10]} />
            <meshStandardMaterial {...chromeProps} />
          </mesh>
          {/* Thin curved power cable looping down into armrest (Image 2 detail!) */}
          <mesh geometry={geos.cordTubeGeo}>
            <meshStandardMaterial color="#14161a" roughness={0.78} metalness={0.12} />
          </mesh>

          {/* Tilted Touchscreen Remote Tablet facing user & showroom */}
          <group position={[-0.012, 0.305, 0.065]} rotation={[-0.24, 0.44, 0.06]}>
            {/* Matte dark slim tablet housing with brushed steel outer rim */}
            <mesh castShadow>
              <boxGeometry args={[0.172, 0.126, 0.015]} />
              <meshStandardMaterial color="#2a2422" roughness={0.82} metalness={0.08} />
            </mesh>
            <mesh position={[0, 0, -0.002]}>
              <boxGeometry args={[0.178, 0.132, 0.008]} />
              <meshStandardMaterial {...chromeProps} roughness={0.28} />
            </mesh>
            {/* Illuminated LCD + Button Array CanvasTexture */}
            <mesh position={[0, 0, 0.0085]}>
              <planeGeometry args={[0.160, 0.114]} />
              <meshStandardMaterial
                ref={screenMatRef}
                map={textures.tabletUiTex}
                emissiveMap={textures.tabletUiTex}
                emissive="#ffffff"
                emissiveIntensity={0.55}
                roughness={0.16}
                metalness={0.1}
              />
            </mesh>
            {/* Subtle glowing orange bill/payment slot under tablet bezel */}
            <mesh position={[0, -0.072, 0.002]}>
              <boxGeometry args={[0.092, 0.016, 0.014]} />
              <meshStandardMaterial
                color={orangeAccent}
                emissive={orangeAccent}
                emissiveIntensity={0.45}
                roughness={0.35}
                metalness={0.4}
              />
            </mesh>
          </group>
        </group>
        {/* End of cradleRef */}
      </group>

      {/* --- GROUND-LEVEL ARTICULATED YANKED NPC (feet remain planted on floor during pull & stumble!) --- */}
      {occupiedByNpc && npcFaceTex && (
        <group ref={yankedNpcRef} visible={false} name={`massageYankedNpc_${chairId}`}>
          <group ref={yankedBodyRef} position={[0, 0.78, 0]}>
            {/* Pelvis */}
            <mesh position={[0, 0.02, 0]} scale={[1.08, 0.78, 0.92]} castShadow>
              <sphereGeometry args={[0.132, 16, 12]} />
              <meshStandardMaterial color={npcGender === 'female' ? '#e8a7b8' : '#2e3a4d'} roughness={0.76} />
            </mesh>
            {/* Torso */}
            <mesh position={[0, 0.27, 0]} scale={[1.04, 1.0, 0.76]} castShadow>
              <capsuleGeometry args={[0.128, 0.26, 8, 16]} />
              <meshStandardMaterial color={npcGender === 'female' ? '#f4dce4' : '#dce6f2'} roughness={0.74} />
            </mesh>
            {/* Neck & Head */}
            <mesh position={[0, 0.45, 0]} castShadow>
              <cylinderGeometry args={[0.042, 0.050, 0.08, 12]} />
              <meshStandardMaterial color={npcGender === 'female' ? '#f6d5c0' : '#ebc2a6'} roughness={0.58} />
            </mesh>
            <group position={[0, 0.58, 0.01]}>
              <mesh castShadow>
                <sphereGeometry args={[0.104, 18, 16]} />
                <meshStandardMaterial color={npcGender === 'female' ? '#f6d5c0' : '#ebc2a6'} roughness={0.55} />
              </mesh>
              <mesh position={[0, -0.004, 0.084]} scale={[0.92, 0.94, 0.55]}>
                <sphereGeometry args={[0.062, 16, 12, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.18, Math.PI * 0.64]} />
                <meshStandardMaterial map={npcFaceTex} roughness={0.50} />
              </mesh>
              <mesh position={[0, 0.028, -0.016]} scale={[1.06, 1.04, 1.04]}>
                <sphereGeometry args={[0.106, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
                <meshStandardMaterial color={npcGender === 'female' ? '#3c261c' : '#1f1c1a'} roughness={0.60} />
              </mesh>
            </group>
            {/* Articulated Flailing Arms */}
            {([-1, 1] as const).map((s) => (
              <group
                key={`ya-${s}`}
                ref={s === 1 ? yankedArmLRef : yankedArmRRef}
                position={[s * 0.17, 0.39, 0]}
              >
                <mesh position={[0, -0.18, 0]} castShadow>
                  <capsuleGeometry args={[0.038, 0.28, 8, 12]} />
                  <meshStandardMaterial color={npcGender === 'female' ? '#f6d5c0' : '#dce6f2'} roughness={0.68} />
                </mesh>
                <mesh position={[0, -0.36, 0]}>
                  <sphereGeometry args={[0.032, 10, 8]} />
                  <meshStandardMaterial color={npcGender === 'female' ? '#f6d5c0' : '#ebc2a6'} roughness={0.62} />
                </mesh>
              </group>
            ))}
            {/* Articulated Thighs + Calves + Shoes keeping soles on the ground */}
            {([-1, 1] as const).map((s) => (
              <group
                key={`yl-${s}`}
                ref={s === 1 ? yankedLegLRef : yankedLegRRef}
                position={[s * 0.088, -0.02, 0]}
              >
                <mesh position={[0, -0.20, 0]} castShadow>
                  <capsuleGeometry args={[0.056, 0.28, 8, 12]} />
                  <meshStandardMaterial color={npcGender === 'female' ? '#f5d2be' : '#2e3a4d'} roughness={0.75} />
                </mesh>
                <group
                  ref={s === 1 ? yankedCalfLRef : yankedCalfRRef}
                  position={[0, -0.40, 0]}
                >
                  <mesh position={[0, -0.19, 0]} castShadow>
                    <capsuleGeometry args={[0.044, 0.28, 8, 12]} />
                    <meshStandardMaterial color={npcGender === 'female' ? '#f5d2be' : '#2e3a4d'} roughness={0.75} />
                  </mesh>
                  {/* Shoe resting at y = -0.38 below knee -> total leg 0.78m from hip to sole */}
                  <mesh position={[0, -0.37, 0.035]} castShadow>
                    <boxGeometry args={[0.075, 0.045, 0.15]} />
                    <meshStandardMaterial color="#1f232c" roughness={0.62} />
                  </mesh>
                </group>
              </group>
            ))}
          </group>
        </group>
      )}
    </group>
  );
}
