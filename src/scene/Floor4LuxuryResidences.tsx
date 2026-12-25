import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { NormalizedGlbProp } from './NormalizedGlbProp';
import {
  FLOOR4_DECK_Y,
  FLOOR4_CENTER_PLANTER_XS,
  liveElevatorState
} from './verticalTransportState';
import {
  FLOOR4_APARTMENTS,
  liveVillaState,
  type LuxuryApartmentDoorSpec
} from './villaApartmentState';
import {
  buildBlackPedestalPlanterInstance,
  createClassicalGoldBorderCarpetTexture,
  createCorridorPlanterSharedAssets,
  createLargeRoomPlaqueTexture
} from '../villa/corridorDecorShared';

/**
 * Generates high-resolution dark mahogany wood textures WITH subtle sunken/embossed
 * classical damask & geometric medallion patterns ("cánh cửa bằng gỗ gụ nâu đậm sang trọng,
 * có hoa văn chìm mờ") — both Color Map and Bump Map!
 */
function createLuxuryMahoganyDoorTextures(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 1024;
  const cCol = document.createElement('canvas');
  cCol.width = w;
  cCol.height = h;
  const ctx = cCol.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const btx = cBump.getContext('2d')!;

  // 1. Rich deep dark mahogany wood base gradient & organic vertical grain
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#36160e');
  bg.addColorStop(0.35, '#481d13');
  bg.addColorStop(0.65, '#3b170f');
  bg.addColorStop(1, '#2a0f09');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, w, h);

  // Fine mahogany cathedral wood fibers
  for (let i = 0; i < 420; i++) {
    const x = (i / 420) * w;
    const wave = Math.sin(i * 0.17) * 6;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(20, 6, 3, 0.24)' : 'rgba(96, 42, 26, 0.16)';
    ctx.lineWidth = 1 + (i % 2);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + wave, h * 0.33, x - wave, h * 0.66, x, h);
    ctx.stroke();

    btx.strokeStyle = i % 2 === 0 ? 'rgba(116,116,116,0.35)' : 'rgba(140,140,140,0.35)';
    btx.lineWidth = 1;
    btx.beginPath();
    btx.moveTo(x, 0);
    btx.lineTo(x, h);
    btx.stroke();
  }

  // 2. Recessed Classical Coffered Panels + Subtle Sunken Damask / Guilloché Relief ("hoa văn chìm mờ")
  const drawRecessedPanel = (px: number, py: number, pw: number, ph: number) => {
    // Sunken bevel shadow & highlight in both diffuse & bump
    ctx.strokeStyle = 'rgba(15, 4, 2, 0.62)';
    ctx.lineWidth = 10;
    ctx.strokeRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(115, 55, 34, 0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 7, py + 7, pw - 14, ph - 14);

    btx.strokeStyle = '#484848';
    btx.lineWidth = 12;
    btx.strokeRect(px, py, pw, ph);
    btx.strokeStyle = '#a8a8a8';
    btx.lineWidth = 4;
    btx.strokeRect(px + 8, py + 8, pw - 16, ph - 16);

    // Subtle sunken classical damask / rosette lattice clipped inside panel
    ctx.save();
    btx.save();
    ctx.beginPath();
    ctx.rect(px + 16, py + 16, pw - 32, ph - 32);
    ctx.clip();
    btx.beginPath();
    btx.rect(px + 16, py + 16, pw - 32, ph - 32);
    btx.clip();

    const step = 64;
    for (let gx = px + 24; gx < px + pw; gx += step) {
      for (let gy = py + 24; gy < py + ph; gy += step) {
        // Soft sunken diamond & 4-petal botanical rosette
        ctx.strokeStyle = 'rgba(22, 7, 4, 0.30)';
        ctx.lineWidth = 2.2;
        btx.strokeStyle = '#5c5c5c';
        btx.lineWidth = 3.2;

        for (const targetCtx of [ctx, btx]) {
          targetCtx.beginPath();
          targetCtx.moveTo(gx, gy - 22);
          targetCtx.quadraticCurveTo(gx + 14, gy - 14, gx + 22, gy);
          targetCtx.quadraticCurveTo(gx + 14, gy + 14, gx, gy + 22);
          targetCtx.quadraticCurveTo(gx - 14, gy + 14, gx - 22, gy);
          targetCtx.quadraticCurveTo(gx - 14, gy - 14, gx, gy - 22);
          targetCtx.stroke();

          targetCtx.beginPath();
          targetCtx.arc(gx, gy, 8, 0, Math.PI * 2);
          targetCtx.stroke();
        }
      }
    }

    // Center royal medallion crest inside upper panel
    const cx = px + pw / 2;
    const cy = py + ph / 2;
    const rad = Math.min(pw, ph) * 0.27;
    for (const [tCtx, col, lw] of [
      [ctx, 'rgba(18, 5, 2, 0.38)', 3.5],
      [btx, '#505050', 5.0]
    ] as const) {
      tCtx.strokeStyle = col;
      tCtx.lineWidth = lw;
      tCtx.beginPath();
      tCtx.arc(cx, cy, rad, 0, Math.PI * 2);
      tCtx.stroke();
      tCtx.beginPath();
      tCtx.arc(cx, cy, rad * 0.72, 0, Math.PI * 2);
      tCtx.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        tCtx.beginPath();
        tCtx.ellipse(
          cx + Math.cos(a) * rad * 0.42,
          cy + Math.sin(a) * rad * 0.42,
          rad * 0.24,
          rad * 0.11,
          a,
          0,
          Math.PI * 2
        );
        tCtx.stroke();
      }
    }

    ctx.restore();
    btx.restore();
  };

  // Upper grand panel & lower wainscot panel
  drawRecessedPanel(56, 68, w - 112, 540);
  drawRecessedPanel(56, 658, w - 112, 290);

  const colorMap = new THREE.CanvasTexture(cCol);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(cBump);
  return { colorMap, bumpMap };
}

function createLuxuryDoorPlaqueTexture(code: string, title: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Brushed obsidian-black plate with double 24K gold border
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#141210');
  grad.addColorStop(0.5, '#231e18');
  grad.addColorStop(1, '#100e0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#f5d07a';
  ctx.lineWidth = 12;
  ctx.strokeRect(12, 12, 488, 232);
  ctx.strokeStyle = '#c89b3c';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 456, 200);

  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'center';
  ctx.font = '700 22px "Georgia", serif';
  ctx.fillText('✦ ROYAL RESIDENCE · FLOOR 4 ✦', 256, 64);

  ctx.fillStyle = '#fffbeb';
  ctx.font = '900 104px "Georgia", serif';
  ctx.fillText(code, 256, 168);

  const shortSub = title.split('·')[1]?.trim() ?? 'LUXURY SUITE';
  ctx.fillStyle = '#e4c47f';
  ctx.font = '700 22px "Segoe UI", sans-serif';
  ctx.fillText(shortSub.toUpperCase(), 256, 212);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-resolution detailed Overhead Elevator Marquee Signboard texture
 * ("Từ hành lang quay lại thang máy thì bảng hiệu trên thang máy cần làm chi tiết")
 */
function createDetailedElevatorMarqueeTexture(): THREE.CanvasTexture {
  const w = 1280;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Rich obsidian-ebony & warm bronze radial luxury background
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0f0c0a');
  bg.addColorStop(0.35, '#211913');
  bg.addColorStop(0.65, '#261d15');
  bg.addColorStop(1, '#0e0b09');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle classical diagonal guilloché background lattice
  ctx.strokeStyle = 'rgba(245, 208, 122, 0.06)';
  ctx.lineWidth = 1.5;
  for (let gx = -h; gx < w + h; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx + h, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx + h, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }

  // Stepped 24K gold double filigree frame + classical corner flourishes
  ctx.strokeStyle = '#f6d365';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = '#c89b3c';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  const corners = [
    [34, 34, 1, 1],
    [w - 34, 34, -1, 1],
    [34, h - 34, 1, -1],
    [w - 34, h - 34, -1, -1]
  ] as const;
  ctx.strokeStyle = '#fde68a';
  ctx.fillStyle = '#fde68a';
  for (const [cx, cy, sx, sy] of corners) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * 28);
    ctx.quadraticCurveTo(cx, cy, cx + sx * 28, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + sx * 10, cy + sy * 10, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Left & Right Engraved Elevator Cab Emblem Medallions
  for (const ex of [96, w - 96] as const) {
    const ey = 86;
    ctx.strokeStyle = '#f5d07a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(ex, ey, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(245, 208, 122, 0.14)';
    ctx.fill();

    // Mini elevator cab & up/down arrows inside emblem
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 3;
    ctx.strokeRect(ex - 18, ey - 16, 36, 38);
    ctx.beginPath();
    ctx.moveTo(ex, ey - 16);
    ctx.lineTo(ex, ey + 22);
    ctx.stroke();
    // Up & down chevrons above cab
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(ex - 9, ey - 28);
    ctx.lineTo(ex - 3, ey - 21);
    ctx.lineTo(ex - 15, ey - 21);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ex + 9, ey - 21);
    ctx.lineTo(ex + 3, ey - 28);
    ctx.lineTo(ex + 15, ey - 28);
    ctx.closePath();
    ctx.fill();
  }

  // Main Embossed Gold Headline
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(253, 224, 71, 0.55)';
  ctx.shadowBlur = 16;
  const titleGrad = ctx.createLinearGradient(0, 42, 0, 110);
  titleGrad.addColorStop(0, '#ffffff');
  titleGrad.addColorStop(0.45, '#fef08a');
  titleGrad.addColorStop(1, '#d9a438');
  ctx.fillStyle = titleGrad;
  ctx.font = '900 44px "Georgia", serif';
  ctx.fillText('✦ THANG MÁY TRUNG TÂM · GRAND ELEVATOR ✦', w * 0.5, 84);
  ctx.restore();

  // Gold filigree divider line
  ctx.strokeStyle = 'rgba(245, 208, 122, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(165, 118);
  ctx.lineTo(w - 165, 118);
  ctx.stroke();

  // 3 Detailed Architectural Floor Destination Badges
  const badges = [
    { cx: 248, code: 'T1', title: 'SẢNH MALL & SIÊU THỊ', accent: '#38bdf8', active: false },
    { cx: 640, code: 'T2', title: 'MUA SẮM & GAME CENTER', accent: '#34d399', active: false },
    { cx: 1032, code: 'T4', title: 'CĂN HỘ VILLA (401–406)', accent: '#fde047', active: true }
  ];
  for (const b of badges) {
    const bw = 356;
    const bh = 74;
    const bx = b.cx - bw * 0.5;
    const by = 140;

    ctx.fillStyle = b.active ? 'rgba(180, 130, 34, 0.24)' : 'rgba(15, 20, 30, 0.78)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = b.accent;
    ctx.lineWidth = b.active ? 3.5 : 2.5;
    ctx.strokeRect(bx, by, bw, bh);

    // Floor pill box on left of badge
    ctx.fillStyle = b.accent;
    ctx.fillRect(bx + 10, by + 11, 66, bh - 22);
    ctx.fillStyle = '#0c0f17';
    ctx.textAlign = 'center';
    ctx.font = '900 28px "Segoe UI", sans-serif';
    ctx.fillText(b.code, bx + 43, by + 48);

    // Floor destination description
    ctx.fillStyle = b.active ? '#fffbeb' : '#e2e8f0';
    ctx.textAlign = 'left';
    ctx.font = '800 21px "Segoe UI", sans-serif';
    ctx.fillText(b.title, bx + 90, by + 46);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Wall-mounted Floor 4 Lobby Suite Directory Plaque texture (mounted beside the elevator on the South pier)
 */
function createLobbyDirectoryTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 768, 512);
  grad.addColorStop(0, '#14100e');
  grad.addColorStop(0.5, '#261e17');
  grad.addColorStop(1, '#120e0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 512);

  ctx.strokeStyle = '#f5d07a';
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, 740, 484);
  ctx.strokeStyle = '#b88938';
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, 708, 452);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = '900 34px "Georgia", serif';
  ctx.fillText('✦ VILLA LUMIÈRE · TẦNG 4 ✦', 384, 88);

  ctx.fillStyle = '#e5c67b';
  ctx.font = '700 22px "Segoe UI", sans-serif';
  ctx.fillText('SƠ ĐỒ DÃY CĂN HỘ CAO CẤP PHÍA ĐÔNG', 384, 134);

  const rows = [
    ['401 · House 01 (Bắc)', '402 · House 02 (Nam)'],
    ['403 · House 03 (Bắc)', '404 · House 04 (Nam)'],
    ['405 · House 01 (Bắc)', '406 · House 02 (Nam)']
  ];
  rows.forEach(([left, right], idx) => {
    const ry = 186 + idx * 84;
    ctx.fillStyle = 'rgba(245, 208, 122, 0.10)';
    ctx.fillRect(58, ry, 312, 62);
    ctx.fillRect(398, ry, 312, 62);
    ctx.strokeStyle = 'rgba(245, 208, 122, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(58, ry, 312, 62);
    ctx.strokeRect(398, ry, 312, 62);

    ctx.fillStyle = '#fffbeb';
    ctx.font = '800 24px "Georgia", serif';
    ctx.fillText(left, 214, ry + 39);
    ctx.fillText(right, 554, ry + 39);
  });

  ctx.fillStyle = '#fde047';
  ctx.font = '800 23px "Segoe UI", sans-serif';
  ctx.fillText('⬇ THANG MÁY XUỐNG TẦNG 2 & TẦNG 1 SẢNH MALL', 384, 462);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Brushed Architectural Stainless-Steel Door Texture + Bump Map
 * ("1 lớp cửa thép mở đóng theo cửa kính")
 */
function createBrushedSteelDoorTextures(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const cCol = document.createElement('canvas');
  cCol.width = w;
  cCol.height = h;
  const ctx = cCol.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const btx = cBump.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#9aa5b4');
  grad.addColorStop(0.28, '#d4dde8');
  grad.addColorStop(0.52, '#eef3f8');
  grad.addColorStop(0.78, '#c5d0de');
  grad.addColorStop(1, '#94a0b0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, w, h);

  // Fine vertical brushed-metal hairline grain
  for (let i = 0; i < 240; i++) {
    const x = (i / 240) * w;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(55,68,84,0.08)';
    ctx.fillRect(x, 0, 1.2, h);
    btx.fillStyle = i % 2 === 0 ? '#8c8c8c' : '#747474';
    btx.fillRect(x, 0, 1.2, h);
  }

  // Subtle recessed architectural steel panel groove & champagne pinstripe
  ctx.strokeStyle = 'rgba(48, 60, 76, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 22, w - 40, h - 44);
  ctx.strokeStyle = 'rgba(245, 208, 122, 0.52)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 30, w - 56, h - 60);

  btx.strokeStyle = '#4a4a4a';
  btx.lineWidth = 6;
  btx.strokeRect(20, 22, w - 40, h - 44);

  const colorMap = new THREE.CanvasTexture(cCol);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(cBump);
  return { colorMap, bumpMap };
}

/**
 * Draws the live digital LED elevator transom display above the steel elevator doors
 */
function drawLiveElevatorTransomCanvas(
  ctx: CanvasRenderingContext2D,
  floor: number,
  phase: string,
  targetFloor: number
): void {
  const w = 768;
  const h = 128;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#f5d07a';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // Digital LED matrix window on left
  ctx.fillStyle = '#03060a';
  ctx.fillRect(22, 18, 220, h - 36);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 18, 220, h - 36);

  const arrow =
    phase === 'moving'
      ? targetFloor > floor
        ? '▲'
        : '▼'
      : phase === 'doors_open' || phase === 'doors_opening'
        ? '◄►'
        : '●';
  const arrowCol =
    phase === 'doors_open' || phase === 'doors_opening'
      ? '#34d399'
      : phase === 'moving'
        ? '#38bdf8'
        : '#fde047';

  ctx.textAlign = 'center';
  ctx.fillStyle = arrowCol;
  ctx.font = '900 44px "Segoe UI", sans-serif';
  ctx.fillText(arrow, 74, 80);

  ctx.fillStyle = '#fde047';
  ctx.font = '900 56px "Consolas", "Segoe UI", monospace';
  ctx.fillText(`T${floor}`, 168, 84);

  // Center Title
  ctx.fillStyle = '#fffbeb';
  ctx.font = '900 30px "Georgia", serif';
  ctx.fillText('THANG MÁY · ELEVATOR', 432, 56);

  const statusLabel =
    phase === 'doors_open' || phase === 'doors_opening'
      ? floor === 4
        ? 'ĐANG MỞ CỬA · TẦNG 4'
        : `ĐANG MỞ CỬA · TẦNG ${floor}`
      : phase === 'moving'
        ? `ĐANG ĐI TỚI TẦNG ${targetFloor}...`
        : `ĐANG ĐỖ TẠI TẦNG ${floor}`;
  ctx.fillStyle = arrowCol;
  ctx.font = '800 22px "Segoe UI", sans-serif';
  ctx.fillText(statusLabel, 432, 96);

  // Right floor indicator lamps (T1, T2, T4)
  ([1, 2, 4] as const).forEach((f, idx) => {
    const lx = 640 + idx * 40;
    const active = f === floor;
    ctx.fillStyle = active ? '#fde047' : '#1e293b';
    ctx.beginPath();
    ctx.arc(lx, 64, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = active ? '#090d14' : '#64748b';
    ctx.font = '900 15px "Segoe UI", sans-serif';
    ctx.fillText(`T${f}`, lx, 70);
  });
}

function createMarbleFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5efe6';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle warm gold-grey Calacatta veining
  for (let i = 0; i < 22; i++) {
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(196, 158, 92, 0.22)' : 'rgba(148, 140, 130, 0.18)';
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    ctx.moveTo((i * 47) % 512, 0);
    ctx.bezierCurveTo(
      ((i * 97) % 512) - 40,
      170,
      ((i * 131) % 512) + 40,
      340,
      (i * 73) % 512,
      512
    );
    ctx.stroke();
  }

  // Large tile grout lines + gold corner accent
  ctx.strokeStyle = 'rgba(180, 165, 145, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 512, 512);
  ctx.strokeRect(256, 0, 256, 256);
  ctx.strokeRect(0, 256, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Single Luxury Mahogany & 24K Gold-Trimmed Apartment Door (401..406)
 * with animated opening pivot, embossed damask wood grain, sparkling gold architrave,
 * and backlit luxury apartment number plaque!
 */
function LuxuryApartmentDoorAssembly({
  spec,
  mahoganyTex,
  goldMat
}: {
  spec: LuxuryApartmentDoorSpec;
  mahoganyTex: { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  goldMat: THREE.MeshPhysicalMaterial;
}) {
  const pivotRef = useRef<THREE.Group>(null);
  const currentAngleRef = useRef(0);
  const plaqueTex = useMemo(
    () => createLargeRoomPlaqueTexture(spec.code),
    [spec.code]
  );

  useEffect(() => {
    return () => {
      plaqueTex.dispose();
    };
  }, [plaqueTex]);

  // North wall doors face South (+Z into corridor, rotY = 0); South wall doors face North (-Z into corridor, rotY = PI)
  const rotY = spec.side === 'north' ? 0 : Math.PI;
  const doorW = 1.24;
  const doorH = 2.48;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const target = liveVillaState.corridorDoorOpen[spec.code] > 0.5 ? -Math.PI * 0.58 : 0;
    currentAngleRef.current = THREE.MathUtils.damp(currentAngleRef.current, target, 7.5, dt);
    if (pivotRef.current) {
      pivotRef.current.rotation.y = currentAngleRef.current;
    }
  });

  return (
    <group position={[spec.doorX, 0, spec.doorZ]} rotation={[0, rotY, 0]}>
      {/* Dark recessed doorway vestibule behind the swinging door so opening looks deep & realistic */}
      <mesh position={[0, doorH / 2, -0.18]}>
        <boxGeometry args={[doorW + 0.04, doorH + 0.04, 0.28]} />
        <meshStandardMaterial color="#120d0a" roughness={0.9} />
      </mesh>

      {/* ===================================================================
          SPARKLING 24K GOLD-WRAPPED DOOR FRAME ("viền cửa bọc vàng lấp lánh")
         =================================================================== */}
      {/* Left & Right stepped 24K Gold Pillars */}
      {([-1, 1] as const).map((sx) => (
        <group key={`gold-jamb-${sx}`} position={[sx * (doorW / 2 + 0.075), doorH / 2, 0.04]}>
          <mesh material={goldMat} castShadow>
            <boxGeometry args={[0.15, doorH + 0.16, 0.14]} />
          </mesh>
          {/* Inner sparkling gold bevel trim */}
          <mesh material={goldMat} position={[-sx * 0.065, 0, 0.055]}>
            <boxGeometry args={[0.036, doorH + 0.06, 0.05]} />
          </mesh>
        </group>
      ))}
      {/* Top 24K Gold Crown Architrave & Cornice */}
      <mesh material={goldMat} position={[0, doorH + 0.09, 0.045]} castShadow>
        <boxGeometry args={[doorW + 0.34, 0.18, 0.16]} />
      </mesh>
      <mesh material={goldMat} position={[0, doorH + 0.20, 0.065]} castShadow>
        <boxGeometry args={[doorW + 0.44, 0.06, 0.20]} />
      </mesh>
      {/* Polished Gold Threshold Sill */}
      <mesh material={goldMat} position={[0, 0.012, 0.04]}>
        <boxGeometry args={[doorW + 0.30, 0.024, 0.16]} />
      </mesh>

      {/* ===================================================================
          HINGED DARK MAHOGANY DOOR LEAF WITH SUNKEN DAMASK RELIEF
         =================================================================== */}
      <group ref={pivotRef} position={[-doorW / 2 + 0.02, 0, 0.03]}>
        <mesh position={[doorW / 2 - 0.02, doorH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[doorW - 0.02, doorH - 0.02, 0.068]} />
          <meshPhysicalMaterial
            map={mahoganyTex.colorMap}
            bumpMap={mahoganyTex.bumpMap}
            bumpScale={0.018}
            roughness={0.34}
            metalness={0.06}
            clearcoat={0.68}
            clearcoatRoughness={0.24}
          />
        </mesh>

        {/* Fine inlaid 24K gold perimeter pinstripe on the mahogany door face */}
        <mesh material={goldMat} position={[doorW / 2 - 0.02, 1.54, 0.037]}>
          <boxGeometry args={[doorW - 0.24, 0.016, 0.008]} />
        </mesh>
        <mesh material={goldMat} position={[doorW / 2 - 0.02, 2.26, 0.037]}>
          <boxGeometry args={[doorW - 0.24, 0.016, 0.008]} />
        </mesh>
        <mesh material={goldMat} position={[doorW / 2 - 0.02, 0.86, 0.037]}>
          <boxGeometry args={[doorW - 0.24, 0.016, 0.008]} />
        </mesh>
        <mesh material={goldMat} position={[doorW / 2 - 0.02, 0.22, 0.037]}>
          <boxGeometry args={[doorW - 0.24, 0.016, 0.008]} />
        </mesh>

        {/* Sculpted 24K Gold Smart-Lock Escutcheon & Luxury Lever Handle */}
        <group position={[doorW - 0.16, 1.06, 0.045]}>
          <mesh material={goldMat} castShadow>
            <boxGeometry args={[0.068, 0.28, 0.022]} />
          </mesh>
          {/* Smart keypad glass inset */}
          <mesh position={[0, 0.065, 0.013]}>
            <planeGeometry args={[0.048, 0.085]} />
            <meshStandardMaterial color="#090d16" emissive="#fde68a" emissiveIntensity={0.25} roughness={0.1} />
          </mesh>
          {/* Gold lever handle */}
          <mesh material={goldMat} position={[-0.055, -0.03, 0.036]} castShadow>
            <boxGeometry args={[0.14, 0.024, 0.024]} />
          </mesh>
          <mesh material={goldMat} position={[0, -0.03, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.014, 0.014, 0.036, 14]} />
          </mesh>
        </group>

        {/* Gold Peephole & Crest */}
        <mesh material={goldMat} position={[doorW / 2 - 0.02, 1.54, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.022, 0.022, 0.016, 16]} />
        </mesh>
      </group>

      {/* ===================================================================
          LARGE, HIGH-VISIBILITY LUXURY BACKLIT APARTMENT NUMBER PLAQUES (401..406)
          ("Bảng hiệu số phòng cần làm to, rõ nhìn hơn")
         =================================================================== */}
      {/* 1. Prominent Eye-Level Large Suite Plaque beside door */}
      <group position={[doorW / 2 + 0.52, 1.62, 0.062]}>
        {/* Warm golden wall halo behind plaque */}
        <mesh position={[0, 0, -0.018]}>
          <planeGeometry args={[0.82, 0.52]} />
          <meshBasicMaterial color="#fde68a" transparent opacity={0.46} />
        </mesh>
        {/* Stepped 24K Gold plaque bezel */}
        <mesh material={goldMat} castShadow>
          <boxGeometry args={[0.72, 0.44, 0.036]} />
        </mesh>
        {/* Crystal-clear large backlit room number face */}
        <mesh position={[0, 0, 0.02]}>
          <planeGeometry args={[0.66, 0.39]} />
          <meshStandardMaterial
            map={plaqueTex}
            emissiveMap={plaqueTex}
            emissive="#fffbeb"
            emissiveIntensity={0.92}
            roughness={0.18}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* 2. Overhead Crown Suite Number Sign centered above the gold door lintel */}
      <group position={[0, doorH + 0.39, 0.088]}>
        <mesh material={goldMat} castShadow>
          <boxGeometry args={[0.56, 0.32, 0.034]} />
        </mesh>
        <mesh position={[0, 0, 0.019]}>
          <planeGeometry args={[0.51, 0.275]} />
          <meshStandardMaterial
            map={plaqueTex}
            emissiveMap={plaqueTex}
            emissive="#fffbeb"
            emissiveIntensity={0.88}
            roughness={0.18}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Warm grazing spotlight Sconce above the door making the 24K gold frame sparkle */}
      <mesh position={[0, doorH + 0.60, 0.16]}>
        <cylinderGeometry args={[0.05, 0.07, 0.04, 16]} />
        <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * Floor 4 (Tầng 4 — Y = 18.20m) Luxury Elevator Foyer & Grand Penthouse Apartment Corridor (401..406).
 */
export function Floor4LuxuryResidences() {
  const mahoganyTex = useMemo(createLuxuryMahoganyDoorTextures, []);
  const marbleFloorTex = useMemo(createMarbleFloorTexture, []);
  const directoryTex = useMemo(createLobbyDirectoryTexture, []);
  const elevatorMarqueeTex = useMemo(createDetailedElevatorMarqueeTexture, []);
  const brushedSteelTex = useMemo(createBrushedSteelDoorTextures, []);
  const classicalCarpetTex = useMemo(() => createClassicalGoldBorderCarpetTexture(13), []);
  const planterAssets = useMemo(() => createCorridorPlanterSharedAssets(), []);

  // Live digital LED transom display above the Floor 4 steel elevator doors
  const transomDisplay = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    drawLiveElevatorTransomCanvas(ctx, 4, 'doors_open', 4);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { canvas, ctx, tex };
  }, []);
  const lastTransomSigRef = useRef('');

  // Outer sliding brushed-steel landing doors on Floor 4 synchronized 1:1 with Cabin A's East glass doors!
  const steelDoorNorthRef = useRef<THREE.Group>(null);
  const steelDoorSouthRef = useRef<THREE.Group>(null);

  const centerPlanterGroups = useMemo(
    () =>
      FLOOR4_CENTER_PLANTER_XS.map((px, idx) => {
        const inst = buildBlackPedestalPlanterInstance(planterAssets, idx + 1);
        inst.position.set(px, 0.01, 0);
        return inst;
      }),
    [planterAssets]
  );

  // Shared Sparkling 24K Brushed/Polished Gold Material ("viền cửa bọc vàng lấp lánh")
  const goldMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#f6d365'),
        emissive: new THREE.Color('#6b4c0b'),
        emissiveIntensity: 0.22,
        metalness: 0.96,
        roughness: 0.13,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
        reflectivity: 1.0
      }),
    []
  );

  const brushedSteelFrameMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#cbd5e1'),
        metalness: 0.88,
        roughness: 0.20
      }),
    []
  );

  useFrame(() => {
    // 1. Synchronize Floor 4 outer steel doors 1:1 with Cabin A's East glass doors when at Floor 4!
    const atFloor4 = Math.abs(liveElevatorState.cabinY - FLOOR4_DECK_Y) < 0.16;
    const f4DoorOpen = atFloor4 ? liveElevatorState.doorOpen : 0;
    const steelSlide = f4DoorOpen * 0.73;
    if (steelDoorNorthRef.current) {
      steelDoorNorthRef.current.position.z = -1.26 - 0.365 - steelSlide;
    }
    if (steelDoorSouthRef.current) {
      steelDoorSouthRef.current.position.z = -1.26 + 0.365 + steelSlide;
    }

    // 2. Refresh live digital LED transom indicator whenever floor or door phase changes
    const sig = `${liveElevatorState.currentFloor}_${liveElevatorState.phase}_${liveElevatorState.targetFloor}`;
    if (sig !== lastTransomSigRef.current) {
      lastTransomSigRef.current = sig;
      drawLiveElevatorTransomCanvas(
        transomDisplay.ctx,
        liveElevatorState.currentFloor,
        liveElevatorState.phase,
        liveElevatorState.targetFloor
      );
      transomDisplay.tex.needsUpdate = true;
    }
  });

  useEffect(() => {
    return () => {
      mahoganyTex.colorMap.dispose();
      mahoganyTex.bumpMap.dispose();
      marbleFloorTex.dispose();
      directoryTex.dispose();
      elevatorMarqueeTex.dispose();
      brushedSteelTex.colorMap.dispose();
      brushedSteelTex.bumpMap.dispose();
      transomDisplay.tex.dispose();
      classicalCarpetTex.dispose();
      planterAssets.dispose();
      goldMat.dispose();
      brushedSteelFrameMat.dispose();
    };
  }, [
    mahoganyTex,
    marbleFloorTex,
    directoryTex,
    elevatorMarqueeTex,
    brushedSteelTex,
    transomDisplay,
    classicalCarpetTex,
    planterAssets,
    goldMat,
    brushedSteelFrameMat
  ]);

  const wallHeight = 3.45;

  return (
    <group position={[0, FLOOR4_DECK_Y, 0]} name="floor4-luxury-residences">
      {/* ===================================================================
          1. WALLED ELEVATOR SHAFT ENCLOSURE ON FLOOR 4
             ("Khu vực thang máy tại tầng 4 cần làm tường bao và 1 lớp cửa thép
              mở đóng theo cửa kính và chỉ mở 1 cửa đi thẳng ra hành lang")
             Encloses Shaft X ∈ [-21.08, -15.92], Z ∈ [-3.12, +3.12]
         =================================================================== */}
      {/* Back (West) solid elevator shaft enclosure wall sealing the West side completely */}
      <mesh position={[-21.04, 1.62, 0]} receiveShadow>
        <boxGeometry args={[0.20, 3.88, 6.42]} />
        <meshStandardMaterial color="#ece3d3" roughness={0.78} />
      </mesh>
      {/* Inner dark architectural slate liner right behind Cabin A's closed West glass door */}
      <mesh position={[-20.88, 1.62, -1.26]}>
        <boxGeometry args={[0.08, 3.65, 2.76]} />
        <meshStandardMaterial color="#1e242d" roughness={0.48} metalness={0.28} />
      </mesh>
      {/* Inner North & Central hoistway liner walls cleanly casing Cabin A inside the Floor 4 shaft */}
      <mesh position={[-18.46, 1.62, -2.68]}>
        <boxGeometry args={[4.96, 3.65, 0.08]} />
        <meshStandardMaterial color="#232a34" roughness={0.48} metalness={0.25} />
      </mesh>
      <mesh position={[-18.46, 1.62, 0.04]}>
        <boxGeometry args={[4.96, 3.65, 0.08]} />
        <meshStandardMaterial color="#232a34" roughness={0.48} metalness={0.25} />
      </mesh>
      {/* Solid under-slab apron sealing the shaft perimeter around Floor 4 deck */}
      <mesh position={[-18.5, -0.18, 2.86]}>
        <boxGeometry args={[5.12, 0.36, 0.56]} />
        <meshStandardMaterial color="#dcd3c4" roughness={0.8} />
      </mesh>
      <mesh position={[-18.5, -0.18, -2.86]}>
        <boxGeometry args={[5.12, 0.36, 0.56]} />
        <meshStandardMaterial color="#dcd3c4" roughness={0.8} />
      </mesh>

      {/* ===================================================================
          EAST ELEVATOR FRONT FAÇADE WALL (X = -15.92, Z ∈ [-3.12, +3.12])
          With ONLY ONE Elevator Doorway at Z ∈ [-1.98, -0.54] (Cabin A, Z = -1.26)
          leading straight East (+X) out into the Floor 4 Corridor!
         =================================================================== */}
      {/* North Wall Pier beside steel doorway (Z ∈ [-3.12, -1.98], width = 1.14m) */}
      <mesh position={[-15.92, wallHeight / 2, -2.55]} receiveShadow>
        <boxGeometry args={[0.20, wallHeight, 1.14]} />
        <meshStandardMaterial color="#f5efe4" roughness={0.74} />
      </mesh>
      <mesh position={[-15.80, 0.11, -2.55]}>
        <boxGeometry args={[0.04, 0.22, 1.14]} />
        <meshStandardMaterial color="#34140c" roughness={0.42} />
      </mesh>

      {/* South Wall Pier enclosing Bay B completely (Z ∈ [-0.54, +3.12], width = 3.66m) */}
      <mesh position={[-15.92, wallHeight / 2, 1.29]} receiveShadow>
        <boxGeometry args={[0.20, wallHeight, 3.66]} />
        <meshStandardMaterial color="#f5efe4" roughness={0.74} />
      </mesh>
      <mesh position={[-15.80, 0.11, 1.29]}>
        <boxGeometry args={[0.04, 0.22, 3.66]} />
        <meshStandardMaterial color="#34140c" roughness={0.42} />
      </mesh>

      {/* Upper Wall Transom Header above the single steel doorway (Z ∈ [-1.98, -0.54], Y ∈ [2.48, 3.45]) */}
      <mesh position={[-15.92, 2.965, -1.26]} receiveShadow>
        <boxGeometry args={[0.20, 0.97, 1.44]} />
        <meshStandardMaterial color="#f5efe4" roughness={0.74} />
      </mesh>
      {/* Full-width 24K Gold Crown Molding across the Elevator Front Wall */}
      <mesh material={goldMat} position={[-15.80, wallHeight - 0.10, 0]}>
        <boxGeometry args={[0.05, 0.08, 6.24]} />
      </mesh>

      {/* Grooved Brushed Stainless-Steel Landing Threshold Sill Plate bridging Cabin A (-16.30) to Corridor (-15.78) */}
      <mesh material={brushedSteelFrameMat} position={[-16.05, 0.005, -1.26]} receiveShadow>
        <boxGeometry args={[0.52, 0.016, 1.62]} />
      </mesh>

      {/* Deep Brushed-Steel & 24K Gold Elevator Portal Architrave & Jambs (framing Z ∈ [-1.98, -0.54], Y ∈ [0, 2.48]) */}
      {/* Inner steel throat jambs bridging from steel doors (X = -16.03) back to Cabin A glass doors (X = -16.30) */}
      {([-2.02, -0.50] as const).map((jz) => (
        <group key={`f4-elev-jamb-${jz}`}>
          <mesh material={brushedSteelFrameMat} position={[-16.04, 1.25, jz]} castShadow>
            <boxGeometry args={[0.46, 2.52, 0.09]} />
          </mesh>
          {/* Outer sparkling 24K Gold Pilaster Trim facing the corridor */}
          <mesh material={goldMat} position={[-15.80, 1.27, jz]} castShadow>
            <boxGeometry args={[0.06, 2.56, 0.13]} />
          </mesh>
        </group>
      ))}
      {/* Portal Top Steel Soffit & 24K Gold Lintel Bar */}
      <mesh material={brushedSteelFrameMat} position={[-16.04, 2.51, -1.26]} castShadow>
        <boxGeometry args={[0.46, 0.07, 1.62]} />
      </mesh>
      <mesh material={goldMat} position={[-15.80, 2.53, -1.26]} castShadow>
        <boxGeometry args={[0.07, 0.08, 1.66]} />
      </mesh>

      {/* ===================================================================
          SYNCHRONIZED OUTER BRUSHED-STEEL SLIDING ELEVATOR DOORS
          ("1 lớp cửa thép mở đóng theo cửa kính")
          Slides open/closed inside the wall pocket in 1:1 lockstep with Cabin A!
         =================================================================== */}
      <group name="sliding-door-floor4-elevator">
        {/* Wall pocket inner backing walls so sliding steel leaves never show behind the plaster wall */}
        <mesh position={[-16.12, 1.25, -2.45]}>
          <boxGeometry args={[0.06, 2.52, 0.96]} />
          <meshStandardMaterial color="#1e242d" roughness={0.6} />
        </mesh>
        <mesh position={[-16.12, 1.25, 0.05]}>
          <boxGeometry args={[0.06, 2.52, 1.18]} />
          <meshStandardMaterial color="#1e242d" roughness={0.6} />
        </mesh>

        {/* North Steel Door Leaf (slides North -Z when opening) */}
        <group ref={steelDoorNorthRef} position={[-16.03, 1.24, -1.26 - 0.365]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.046, 2.47, 0.73]} />
            <meshStandardMaterial
              map={brushedSteelTex.colorMap}
              bumpMap={brushedSteelTex.bumpMap}
              bumpScale={0.008}
              metalness={0.86}
              roughness={0.22}
            />
          </mesh>
          {/* Dark safety meeting-edge astragal at center seam */}
          <mesh position={[0, 0, 0.362]}>
            <boxGeometry args={[0.048, 2.47, 0.012]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.4} />
          </mesh>
        </group>

        {/* South Steel Door Leaf (slides South +Z when opening) */}
        <group ref={steelDoorSouthRef} position={[-16.03, 1.24, -1.26 + 0.365]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.046, 2.47, 0.73]} />
            <meshStandardMaterial
              map={brushedSteelTex.colorMap}
              bumpMap={brushedSteelTex.bumpMap}
              bumpScale={0.008}
              metalness={0.86}
              roughness={0.22}
            />
          </mesh>
          {/* Dark safety meeting-edge astragal at center seam */}
          <mesh position={[0, 0, -0.362]}>
            <boxGeometry args={[0.048, 2.47, 0.012]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.4} />
          </mesh>
        </group>
      </group>

      {/* Wall-Mounted Brushed-Gold & Illuminated Digital Hall Call Panel right beside the Steel Door */}
      <group position={[-15.81, 1.24, -0.24]} rotation={[0, Math.PI / 2, 0]}>
        <mesh material={goldMat} castShadow>
          <boxGeometry args={[0.18, 0.44, 0.028]} />
        </mesh>
        <mesh position={[0, 0.10, 0.016]}>
          <planeGeometry args={[0.12, 0.13]} />
          <meshStandardMaterial color="#06090f" emissive="#fde047" emissiveIntensity={0.85} />
        </mesh>
        {/* Glowing Call Button Ring & Tactile Steel Center */}
        <mesh position={[0, -0.08, 0.017]}>
          <ringGeometry args={[0.028, 0.038, 20]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
        <mesh material={brushedSteelFrameMat} position={[0, -0.08, 0.018]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.024, 0.024, 0.012, 18]} />
        </mesh>
      </group>

      {/* ===================================================================
          DETAILED 3D OVERHEAD ELEVATOR SIGNBOARDS (FACING STRAIGHT DOWN CORRIDOR!)
          ("Từ hành lang quay lại thang máy thì bảng hiệu trên thang máy cần làm chi tiết")
         =================================================================== */}
      {/* A. Live Digital LED Floor & Status Transom Box directly above the Brushed-Steel Elevator Door */}
      <group position={[-15.79, 2.71, -1.26]} rotation={[0, Math.PI / 2, 0]}>
        {/* Warm golden wall halo */}
        <mesh position={[0, 0, -0.018]}>
          <planeGeometry args={[1.82, 0.36]} />
          <meshBasicMaterial color="#fde68a" transparent opacity={0.38} />
        </mesh>
        {/* Stepped 24K Gold & Brushed-Steel Bezel */}
        <mesh material={goldMat} castShadow>
          <boxGeometry args={[1.72, 0.30, 0.056]} />
        </mesh>
        <mesh material={brushedSteelFrameMat} position={[0, 0, 0.016]}>
          <boxGeometry args={[1.64, 0.24, 0.036]} />
        </mesh>
        {/* Live Digital LED Indicator Screen */}
        <mesh position={[0, 0, 0.036]}>
          <planeGeometry args={[1.58, 0.21]} />
          <meshStandardMaterial
            map={transomDisplay.tex}
            emissiveMap={transomDisplay.tex}
            emissive="#ffffff"
            emissiveIntensity={0.92}
            roughness={0.16}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* B. Grand Architectural 3D Elevator Marquee Signboard crowning the Elevator Wall (centered on Z = 0 corridor axis!) */}
      <group position={[-15.77, 3.12, 0]} rotation={[0, Math.PI / 2, 0]}>
        {/* Warm LED cove backlight halo */}
        <mesh position={[0, 0, -0.024]}>
          <planeGeometry args={[4.26, 0.74]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.42} />
        </mesh>
        {/* Outer Dark Mahogany Architectural Backboard */}
        <mesh castShadow>
          <boxGeometry args={[4.08, 0.62, 0.055]} />
          <meshPhysicalMaterial
            map={mahoganyTex.colorMap}
            bumpMap={mahoganyTex.bumpMap}
            bumpScale={0.014}
            roughness={0.32}
            clearcoat={0.65}
          />
        </mesh>
        {/* Stepped 24K Gold Outer & Inner Moldings */}
        <mesh material={goldMat} position={[0, 0.295, 0.018]} castShadow>
          <boxGeometry args={[4.16, 0.042, 0.075]} />
        </mesh>
        <mesh material={goldMat} position={[0, -0.295, 0.018]} castShadow>
          <boxGeometry args={[4.16, 0.042, 0.075]} />
        </mesh>
        {([-2.05, 2.05] as const).map((sx) => (
          <group key={`marquee-pilaster-${sx}`} position={[sx, 0, 0.018]}>
            <mesh material={goldMat} castShadow>
              <boxGeometry args={[0.06, 0.63, 0.075]} />
            </mesh>
            {/* Corner 24K Gold Rosette Bosses */}
            {([-0.26, 0.26] as const).map((sy) => (
              <mesh
                key={`rosette-${sy}`}
                material={goldMat}
                position={[0, sy, 0.028]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <cylinderGeometry args={[0.036, 0.042, 0.024, 16]} />
              </mesh>
            ))}
          </group>
        ))}
        {/* Top Royal Crest Medallion crowning the Elevator Marquee */}
        <mesh material={goldMat} position={[0, 0.34, 0.025]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.075, 0.088, 0.032, 20]} />
        </mesh>
        {/* High-Resolution Detailed Elevator Marquee Graphic Plaque */}
        <mesh position={[0, 0, 0.031]}>
          <planeGeometry args={[3.94, 0.53]} />
          <meshStandardMaterial
            map={elevatorMarqueeTex}
            emissiveMap={elevatorMarqueeTex}
            emissive="#fffbeb"
            emissiveIntensity={0.78}
            roughness={0.2}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* C. Recessed Mahogany & 24K Gold Architectural Feature Panel + Suite Directory on South Pier (Z = +1.42) */}
      <group position={[-15.80, 1.56, 1.42]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0, -0.01]}>
          <boxGeometry args={[2.16, 1.62, 0.032]} />
          <meshPhysicalMaterial
            map={mahoganyTex.colorMap}
            bumpMap={mahoganyTex.bumpMap}
            bumpScale={0.015}
            roughness={0.34}
            clearcoat={0.6}
          />
        </mesh>
        <mesh material={goldMat}>
          <boxGeometry args={[1.82, 1.24, 0.046]} />
        </mesh>
        <mesh position={[0, 0, 0.026]}>
          <planeGeometry args={[1.72, 1.14]} />
          <meshStandardMaterial
            map={directoryTex}
            emissiveMap={directoryTex}
            emissive="#fffbeb"
            emissiveIntensity={0.62}
            roughness={0.22}
          />
        </mesh>
      </group>

      {/* ===================================================================
          2. GRAND PENTHOUSE CORRIDOR (X ∈ [-15.92, +18.6], Z ∈ [-3.12, +3.12])
             Leading straight East from the single Elevator Door!
         =================================================================== */}
      {/* Continuous Calacatta Marble Corridor & Elevator Lobby Floor */}
      <mesh position={[1.34, -0.14, 0]} receiveShadow>
        <boxGeometry args={[34.6, 0.28, 6.32]} />
        <meshStandardMaterial map={marbleFloorTex} roughness={0.2} metalness={0.08} />
      </mesh>

      {/* Royal Burgundy Runner Carpet with Ornate Classical Golden Stylized Borders (extending cleanly to elevator lobby!) */}
      <mesh position={[0.95, 0.007, 0]} receiveShadow>
        <boxGeometry args={[32.4, 0.014, 2.36]} />
        <meshStandardMaterial
          map={classicalCarpetTex}
          roughness={0.82}
          metalness={0.08}
        />
      </mesh>
      {([-1.19, 1.19] as const).map((rz) => (
        <mesh key={`carpet-gold-${rz}`} position={[0.95, 0.009, rz]}>
          <boxGeometry args={[32.4, 0.016, 0.045]} />
          <meshStandardMaterial color="#f5d07a" metalness={0.82} roughness={0.22} />
        </mesh>
      ))}

      {/* Center Row of Sculpted Black-Pedestal Planters with Detailed Blended 3D Tropical Leaves */}
      {centerPlanterGroups.map((grp) => (
        <primitive key={grp.name} object={grp} />
      ))}

      {/* Continuous North & South Corridor + Shaft Enclosure Walls (X ∈ [-21.08, +18.6]) */}
      {([-3.12, 3.12] as const).map((wz) => (
        <group key={`corr-wall-${wz}`}>
          <mesh position={[-1.24, wallHeight / 2, wz]} receiveShadow>
            <boxGeometry args={[39.75, wallHeight, 0.18]} />
            <meshStandardMaterial color="#f6f0e4" roughness={0.76} />
          </mesh>
          {/* Rich dark mahogany baseboard skirting */}
          <mesh position={[1.34, 0.11, wz > 0 ? wz - 0.10 : wz + 0.10]}>
            <boxGeometry args={[34.5, 0.22, 0.03]} />
            <meshStandardMaterial color="#34140c" roughness={0.42} />
          </mesh>
          {/* Sparkling gold crown molding strip along top of corridor wall */}
          <mesh material={goldMat} position={[1.34, wallHeight - 0.10, wz > 0 ? wz - 0.11 : wz + 0.11]}>
            <boxGeometry args={[34.5, 0.08, 0.04]} />
          </mesh>
        </group>
      ))}

      {/* East End Panoramic Penthouse Skylight Window & Lounge Console (X = +18.6) */}
      <group position={[18.58, 0, 0]}>
        <mesh position={[0.08, wallHeight / 2, 0]}>
          <boxGeometry args={[0.16, wallHeight, 6.32]} />
          <meshStandardMaterial color="#1e1b2e" roughness={0.4} />
        </mesh>
        {/* Glowing evening city skyline vista window */}
        <mesh position={[-0.01, 1.72, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[4.6, 2.35]} />
          <meshStandardMaterial
            color="#1e293b"
            emissive="#38bdf8"
            emissiveIntensity={0.35}
            roughness={0.12}
          />
        </mesh>
        <mesh material={goldMat} position={[-0.02, 1.72, 0]}>
          <boxGeometry args={[0.05, 2.44, 0.06]} />
        </mesh>
      </group>

      {/* Coffered Gypsum Ceiling + Shaft Roof Cap + Warm Hidden Cove LED Strips (occlusion-friendly name!) */}
      <group name="mall-ceiling-floor4">
        <mesh position={[-1.22, wallHeight + 0.1, 0]}>
          <boxGeometry args={[39.85, 0.22, 6.44]} />
          <meshStandardMaterial color="#fbf8f1" roughness={0.82} />
        </mesh>
        {/* Continuous Warm Gold LED Cove Strips along the corridor & elevator lobby ceiling */}
        {([-2.72, 2.72] as const).map((cz) => (
          <mesh key={`cove-led-${cz}`} position={[1.34, wallHeight - 0.02, cz]}>
            <boxGeometry args={[33.8, 0.04, 0.08]} />
            <meshStandardMaterial
              color="#fef3c7"
              emissive="#fbbf24"
              emissiveIntensity={2.0}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* Warm Luxury Corridor Chandeliers & Even Fill Lights */}
      {([-14.4, -8.2, 0.8, 9.8, 16.5] as const).map((lx, idx) => (
        <group key={`f4-light-${lx}`} position={[lx, wallHeight - 0.08, 0]}>
          <mesh material={goldMat}>
            <cylinderGeometry args={[0.36, 0.42, 0.08, 24]} />
          </mesh>
          <mesh position={[0, -0.07, 0]}>
            <cylinderGeometry args={[0.28, 0.22, 0.09, 24]} />
            <meshStandardMaterial
              color="#fffbeb"
              emissive="#fde68a"
              emissiveIntensity={2.4}
              toneMapped={false}
            />
          </mesh>
          {idx % 2 === 1 && (
            <pointLight
              position={[0, -0.10, 0]}
              intensity={1.55}
              distance={18}
              decay={1.4}
              color="#fff1d6"
            />
          )}
        </group>
      ))}

      {/* Subtle Side Accent Planters flanking the Elevator Façade & East Skylight */}
      {([-15.34, 17.72] as const).map((px, sIdx) =>
        ([-2.64, 2.64] as const).map((pz, zIdx) => {
          const sideInst = buildBlackPedestalPlanterInstance(planterAssets, 20 + sIdx * 2 + zIdx);
          sideInst.scale.setScalar(0.84);
          return (
            <group key={`side-planter-${px}-${pz}`} position={[px, 0, pz]}>
              <primitive object={sideInst} />
            </group>
          );
        })
      )}

      {/* Festive Luxury Christmas Tree (HOT_CayThong2.glb) in Floor 4 Apartment Corridor */}
      <NormalizedGlbProp
        url="/models/shops/khuvuc/HOT_CayThong2.glb"
        name="floor4-corridor-christmas-tree"
        position={[15.6, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      />

      {/* ===================================================================
          3. ALL 6 LUXURY APARTMENT DOORS (401, 402, 403, 404, 405, 406)
         =================================================================== */}
      {FLOOR4_APARTMENTS.map((spec) => (
        <LuxuryApartmentDoorAssembly
          key={spec.code}
          spec={spec}
          mahoganyTex={mahoganyTex}
          goldMat={goldMat}
        />
      ))}
    </group>
  );
}
