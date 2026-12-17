import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LayeredZoneGroup } from './MallLodEngine';
import { createCanvasSignTexture, getSharedPhotoTexture, PHOTO_ASSETS } from './mallTextures';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { LIVE_NPC_COLLIDERS } from './mallLayout';
import { liveCombatBus } from './combatState';
import { useGameStore } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import {
  BBQ_SEATS,
  BBQ_SHIFT_Z,
  BBQ_TABLES,
  bbqNpcIdForSeat,
  getBbqSeatById,
  getBbqTableById,
  liveBbqState,
  type BbqSeatSpec,
  type BbqTableSpec
} from './bbqState';
import { ShopSignboardBackPanel } from './ShopSignboardBackPanel';

/* ── Procedural Canvas Textures for Blender-detailed BBQ surfaces ── */

/**
 * Creates a gently beveled rounded-corner box geometry centered at origin so
 * chair backrests, sofa cushions, and armrests read softly sculpted instead of sharp-edged.
 */
function createRoundedBoxGeo(
  width: number,
  height: number,
  depth: number,
  radius = 0.025,
  bevel = 0.012
): THREE.ExtrudeGeometry {
  const r = Math.min(radius, width * 0.25, height * 0.25);
  const w = Math.max(0.01, width - bevel * 2);
  const h = Math.max(0.01, height - bevel * 2);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.008, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6
  });
  geo.center();
  return geo;
}

/**
 * Seamless 1024x1024 Warm Japanese/Korean Architectural French Chevron Wood Parquet
 * (mathematically exact tiling mitered chevrons with rich oak-walnut grain & micro-bevels).
 */
function createHerringboneWoodTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(0, 0, size, size);

    const cols = 8; // Even column count -> seamless horizontal chevron tiling
    const rows = 16; // Exact vertical wrap
    const colW = size / cols; // 128px
    const rowH = size / rows; // 64px
    const slant = rowH; // 1:2 architectural chevron angle (~26.6°)

    const basePalette = [
      ['#9f6d43', '#8a5b35'],
      ['#8f5f38', '#794e2c'],
      ['#a9764a', '#93633c'],
      ['#835531', '#6e4525'],
      ['#99683f', '#835430'],
      ['#ad7b4f', '#98673f']
    ] as const;

    for (let col = 0; col < cols; col++) {
      const x0 = col * colW;
      const up = col % 2 === 0;
      const dy = up ? -slant : slant;

      for (let row = -2; row <= rows + 2; row++) {
        const y0 = row * rowH;
        const wrapRow = ((row % rows) + rows) % rows;
        const hash = Math.abs(col * 31 + wrapRow * 17 + (col * wrapRow * 7));
        const [cLight, cDark] = basePalette[hash % basePalette.length];

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + colW, y0 + dy);
        ctx.lineTo(x0 + colW, y0 + dy + rowH);
        ctx.lineTo(x0, y0 + rowH);
        ctx.closePath();
        ctx.clip();

        // Warm natural wood plank gradient along length
        const grad = ctx.createLinearGradient(x0, y0, x0 + colW, y0 + dy + rowH);
        grad.addColorStop(0, cLight);
        grad.addColorStop(0.55, cDark);
        grad.addColorStop(1, cLight);
        ctx.fillStyle = grad;
        ctx.fillRect(x0 - 2, y0 - slant - 2, colW + 4, rowH + slant * 2 + 4);

        // Fine directional wood grain fibers aligned precisely to the chevron slant
        const grainCount = 7;
        for (let g = 0; g < grainCount; g++) {
          const frac = (g + 0.5) / grainCount;
          const gy = y0 + frac * rowH;
          const wave = Math.sin((hash + g) * 2.1) * 3.2;
          ctx.strokeStyle =
            g % 2 === 0 ? 'rgba(54, 30, 14, 0.16)' : 'rgba(235, 198, 152, 0.12)';
          ctx.lineWidth = g % 3 === 0 ? 1.8 : 1.0;
          ctx.beginPath();
          ctx.moveTo(x0 - 4, gy);
          ctx.quadraticCurveTo(x0 + colW * 0.5, gy + dy * 0.5 + wave, x0 + colW + 4, gy + dy);
          ctx.stroke();
        }

        // Subtle satin edge highlight along top chamfer
        ctx.strokeStyle = 'rgba(250, 224, 188, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x0, y0 + 1.5);
        ctx.lineTo(x0 + colW, y0 + dy + 1.5);
        ctx.stroke();

        // Crisp micro-bevel seam around plank perimeter
        ctx.strokeStyle = 'rgba(42, 23, 11, 0.42)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + colW, y0 + dy);
        ctx.lineTo(x0 + colW, y0 + dy + rowH);
        ctx.lineTo(x0, y0 + rowH);
        ctx.closePath();
        ctx.stroke();

        ctx.restore();
      }
    }

    // Crisp mitered column spine shadow lines between alternating chevrons
    ctx.strokeStyle = 'rgba(38, 20, 9, 0.28)';
    ctx.lineWidth = 2;
    for (let col = 0; col <= cols; col++) {
      const sx = col * colW;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, size);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9.5, 3.8);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Seamless 512x512 Warm Architectural Basalt-Limestone Terrazzo Floor Tile for the BBQ Buffet Bar Zone.
 */
function createBbqStoneTileTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#cfc7bc';
    ctx.fillRect(0, 0, size, size);
    const tile = size / 2;
    const shades = ['#dbd4c9', '#d5cdc1', '#d8d0c4', '#dfd8ce'];
    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) {
        ctx.fillStyle = shades[ty * 2 + tx];
        ctx.fillRect(tx * tile + 3, ty * tile + 3, tile - 6, tile - 6);
        // Subtle organic stone mineral flecks
        for (let k = 0; k < 75; k++) {
          const seed = (ty * 2 + tx + 1) * 997 + k * 53;
          const fx = tx * tile + 8 + ((seed * 37) % (tile - 16));
          const fy = ty * tile + 8 + ((seed * 71) % (tile - 16));
          ctx.fillStyle = k % 3 === 0 ? 'rgba(92,82,72,0.14)' : 'rgba(255,252,246,0.22)';
          ctx.fillRect(fx, fy, 2 + (k % 3), 2 + ((k + 1) % 3));
        }
      }
    }
    // Crisp recessed grout lines
    ctx.strokeStyle = 'rgba(95, 86, 76, 0.36)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, tile - 3, tile - 3);
    ctx.strokeRect(tile + 1.5, 1.5, tile - 3, tile - 3);
    ctx.strokeRect(1.5, tile + 1.5, tile - 3, tile - 3);
    ctx.strokeRect(tile + 1.5, tile + 1.5, tile - 3, tile - 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 2);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createKoreanThanksWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Textured warm limestone concrete plaster
    ctx.fillStyle = '#ddd6cc';
    ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 4200; i++) {
      const gx = (i * 197) % 1024;
      const gy = (i * 113) % 512;
      const alpha = (i % 5) * 0.018 + 0.02;
      ctx.fillStyle = i % 2 === 0 ? `rgba(110,98,86,${alpha})` : `rgba(255,250,242,${alpha})`;
      ctx.fillRect(gx, gy, 3 + (i % 6), 2 + (i % 4));
    }
    // Subtle architectural stone block seams
    ctx.strokeStyle = 'rgba(130,120,108,0.18)';
    ctx.lineWidth = 2;
    for (let y = 128; y < 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }
    // Bold Korean "감사합니다" (Thank You) sculptural typography matching photo 1
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 84px "Noto Sans KR", "Malgun Gothic", sans-serif';
    // Subtle drop shadow
    ctx.fillStyle = 'rgba(40,32,26,0.22)';
    ctx.fillText('감 사 합 니 다', 515, 252);
    // Warm brushed bronze-charcoal letters with crimson accent on "합"
    ctx.fillStyle = '#5c4b40';
    ctx.fillText('감 사      니 다', 512, 248);
    ctx.fillStyle = '#b91c1c';
    ctx.fillText('합', 512, 248);

    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillStyle = '#7c6a5d';
    ctx.fillText('GOLDEN GATE · KOREAN & JAPANESE BBQ HOUSE', 512, 326);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoGiMenuBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich dark charcoal Korean BBQ menu board
    ctx.fillStyle = '#181412';
    ctx.fillRect(0, 0, 768, 1024);

    // Warm cream & crimson top header banner
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(24, 24, 720, 126);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, 704, 110);

    ctx.fillStyle = '#fef3c7';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GOLDEN GATE BBQ MENU', 384, 86);
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('BUFFET XÈO XÈO HÀN - NHẬT · 369K / 449K', 384, 124);

    const sections = [
      { title: 'THỊT BÒ MỸ & WAGYU', y: 185, items: ['Ba chỉ bò Mỹ cuộn', 'Dẻ sườn bò sốt Galbi', 'Thăn ngoại Wagyu', 'Gầu bò Mỹ nướng'] },
      { title: 'THỊT HEO & HẢI SẢN', y: 420, items: ['Ba chỉ heo sốt Gochujang', 'Nạc vai heo nướng mật ong', 'Tôm sú nướng muối ớt', 'Bạch tuộc baby sốt cay'] },
      { title: 'LẨU KIMCHI & MÓN HÀN', y: 655, items: ['Lẩu Kimchi hải sản', 'Cơm trộn Bibimbap', 'Tokbokki phô mai', 'Rượu Soju & Coca tươi'] }
    ];

    sections.forEach((sec) => {
      ctx.fillStyle = '#b45309';
      ctx.fillRect(36, sec.y, 696, 40);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 23px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(sec.title, 54, sec.y + 28);

      sec.items.forEach((item, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const bx = 40 + col * 352;
        const by = sec.y + 52 + row * 82;
        // Dish photo card mock with warm food illustration
        ctx.fillStyle = '#29221e';
        ctx.fillRect(bx, by, 336, 70);
        ctx.strokeStyle = '#574337';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, by, 336, 70);

        // Mini circular plated dish icon
        ctx.fillStyle = '#111111';
        ctx.beginPath();
        ctx.arc(bx + 36, by + 35, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = sec.y < 400 ? '#b83232' : sec.y < 600 ? '#d95324' : '#dc2626';
        ctx.beginPath();
        ctx.arc(bx + 36, by + 35, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(bx + 26, by + 30, 18, 4);
        ctx.fillRect(bx + 30, by + 38, 14, 3);

        ctx.fillStyle = '#f8f5f0';
        ctx.font = '700 18px system-ui, sans-serif';
        ctx.fillText(item, bx + 72, by + 41);
      });
    });

    // Bottom footer highlight
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(36, 916, 696, 72);
    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('FREE QUẦY BANCHAN · KEM TƯƠI · TRÁNG MIỆNG', 384, 960);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIceCreamFreezerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#dc2626');
    grad.addColorStop(1, '#991b1b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    // White splash swirl
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(360, 130, 95, 0, Math.PI * 2);
    ctx.fill();
    // Stylized waffle cone & colorful scoops
    ctx.fillStyle = '#d99a4e';
    ctx.beginPath();
    ctx.moveTo(335, 135);
    ctx.lineTo(385, 135);
    ctx.lineTo(360, 228);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#86efac';
    ctx.beginPath();
    ctx.arc(348, 118, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(374, 118, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(360, 92, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText('KEM TƯƠI', 38, 112);
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('BUFFET TRÁNG MIỆNG', 38, 152);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNorenFabricTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 256);
    // Traditional Japanese floral/wave crest circles
    ctx.strokeStyle = '#e2d7c5';
    ctx.lineWidth = 3;
    for (let y = 32; y < 256; y += 64) {
      for (let x = 32; x < 256; x += 64) {
        ctx.beginPath();
        ctx.arc(x, y, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = (x + y) % 128 === 0 ? '#c2410c' : '#cbd5e1';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBbqGrillGrateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1a1210';
    ctx.fillRect(0, 0, 256, 256);
    // Outer brushed steel rim
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.stroke();
    // Slotted metallic grill grate
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(128, 128, 98, 0, Math.PI * 2);
    ctx.fill();
    // Dark charcoal ember slits
    ctx.fillStyle = '#291510';
    for (let x = 44; x <= 212; x += 14) {
      const dx = x - 128;
      const halfH = Math.sqrt(Math.max(0, 88 * 88 - dx * dx));
      if (halfH > 12) {
        ctx.fillRect(x - 3, 128 - halfH + 8, 6, halfH * 2 - 16);
      }
    }
    ctx.fillStyle = '#b0bec5';
    ctx.fillRect(36, 122, 184, 12);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ── Live Sizzling Sunken Charcoal Grill + Smoke Puffs + Seared Meat Slices ── */

function LiveSunkenCharcoalGrill({
  tableId,
  y,
  grateTex
}: {
  tableId: string;
  y: number;
  grateTex: THREE.Texture;
}) {
  const emberMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const meatMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const smokeRefs = useRef<Array<THREE.Mesh | null>>([]);

  const rawMeatColor = useMemo(() => new THREE.Color('#b92b2b'), []);
  const searedMeatColor = useMemo(() => new THREE.Color('#6b3117'), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const isActive = Boolean(liveBbqState.grillActiveByTable[tableId]);

    if (isActive) {
      const cur = liveBbqState.grillProgressByTable[tableId] ?? 0;
      liveBbqState.grillProgressByTable[tableId] = Math.min(1, cur + dt * 0.09);
    }
    const progress = liveBbqState.grillProgressByTable[tableId] ?? 0;

    if (emberMatRef.current) {
      const pulse = isActive ? 1.55 + Math.sin(t * 7.5 + tableId.length) * 0.45 : 0.42;
      emberMatRef.current.emissiveIntensity = pulse;
    }

    // Smoothly transition meat slices on the grate from raw ruby-red -> caramelized seared brown
    tmpColor.copy(rawMeatColor).lerp(searedMeatColor, progress);
    for (let i = 0; i < meatMatRefs.current.length; i++) {
      const mat = meatMatRefs.current[i];
      if (mat) {
        mat.color.copy(tmpColor);
        mat.roughness = THREE.MathUtils.lerp(0.32, 0.54, progress);
      }
    }

    // Animated billowing grill smoke/steam puffs rising from active grill
    for (let i = 0; i < smokeRefs.current.length; i++) {
      const puff = smokeRefs.current[i];
      if (!puff) continue;
      if (!isActive) {
        puff.visible = false;
        continue;
      }
      puff.visible = true;
      const cycle = (t * 0.55 + i * 0.21) % 1;
      puff.position.set(
        Math.sin(t * 1.8 + i * 1.9) * (0.06 + cycle * 0.12),
        0.06 + cycle * 0.68,
        Math.cos(t * 1.4 + i * 2.3) * (0.06 + cycle * 0.11)
      );
      const s = 0.045 + cycle * 0.12;
      puff.scale.setScalar(s);
      const smat = puff.material as THREE.MeshStandardMaterial;
      smat.opacity = Math.sin(cycle * Math.PI) * 0.28;
    }
  });

  const meatSlices: Array<[number, number, number]> = [
    [-0.08, -0.06, 0.25],
    [0.07, -0.05, -0.35],
    [-0.06, 0.06, 0.72],
    [0.08, 0.07, -0.18],
    [0.0, 0.0, 0.45]
  ];

  return (
    <group position={[0, y, 0]}>
      {/* Outer beveled stainless steel collar */}
      <mesh position={[0, 0.008, 0]}>
        <cylinderGeometry args={[0.255, 0.268, 0.022, 24]} />
        <meshStandardMaterial color="#d4dce5" metalness={0.88} roughness={0.22} />
      </mesh>
      {/* Glowing charcoal ember bed beneath the grate */}
      <mesh position={[0, 0.004, 0]}>
        <cylinderGeometry args={[0.20, 0.20, 0.012, 18]} />
        <meshStandardMaterial
          ref={emberMatRef}
          color="#ea580c"
          emissive="#ff4d00"
          emissiveIntensity={1.4}
          roughness={0.8}
        />
      </mesh>
      {/* Slotted stainless grill grate disc */}
      <mesh position={[0, 0.021, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.225, 24]} />
        <meshStandardMaterial map={grateTex} metalness={0.75} roughness={0.32} />
      </mesh>
      {/* Sizzling Wagyu & Pork Belly slices actively grilling right on the grate */}
      {meatSlices.map(([mx, mz, ry], idx) => (
        <mesh
          key={`grill-meat-${idx}`}
          position={[mx, 0.029, mz]}
          rotation={[0, ry, 0]}
          castShadow
        >
          <boxGeometry args={[0.095, 0.014, 0.052]} />
          <meshStandardMaterial
            ref={(el) => {
              meatMatRefs.current[idx] = el;
            }}
            color="#b92b2b"
            roughness={0.35}
          />
        </mesh>
      ))}
      {/* Rising translucent grill smoke puffs */}
      {[0, 1, 2, 3, 4].map((si) => (
        <mesh
          key={`smoke-${si}`}
          ref={(el) => {
            smokeRefs.current[si] = el;
          }}
          visible={false}
        >
          <sphereGeometry args={[1, 8, 6]} />
          <meshStandardMaterial
            color="#f1f5f9"
            transparent
            opacity={0.2}
            roughness={1}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ── Blender-Detailed Food Spread on Every BBQ Table (matching food photos) ── */

function BbqTableFoodSpread({
  table,
  stolenCount,
  extraCount
}: {
  table: BbqTableSpec;
  stolenCount: number;
  extraCount: number;
}) {
  const y = table.tabletopY + 0.008;
  const visibleMainPlates = Math.max(1, 6 - stolenCount + Math.min(3, extraCount));

  return (
    <group position={[0, y, 0]}>
      {/* Plate 1: Marbled Wagyu Beef Slices on Matte-Black Rectangular Plate */}
      {visibleMainPlates >= 1 && (
        <group position={[-0.64, 0, -0.22]}>
          <mesh castShadow>
            <boxGeometry args={[0.32, 0.016, 0.22]} />
            <meshStandardMaterial color="#18181b" roughness={0.28} metalness={0.1} />
          </mesh>
          {[-0.08, 0, 0.08].map((sx, i) => (
            <group key={i} position={[sx, 0.015, 0]}>
              <mesh>
                <boxGeometry args={[0.068, 0.012, 0.14]} />
                <meshStandardMaterial color="#b4232c" roughness={0.34} />
              </mesh>
              {/* White marbling stripes */}
              <mesh position={[0, 0.007, 0]}>
                <boxGeometry args={[0.056, 0.002, 0.022]} />
                <meshStandardMaterial color="#fce7e7" roughness={0.4} />
              </mesh>
            </group>
          ))}
          {/* Fresh parsley garnish */}
          <mesh position={[0.11, 0.022, -0.07]}>
            <dodecahedronGeometry args={[0.024, 0]} />
            <meshStandardMaterial color="#2f855a" roughness={0.72} />
          </mesh>
        </group>
      )}

      {/* Plate 2: Rolled Beef Belly Pyramid (Ba chỉ bò cuộn) */}
      {visibleMainPlates >= 2 && (
        <group position={[-0.64, 0, 0.22]}>
          <mesh castShadow>
            <boxGeometry args={[0.30, 0.016, 0.22]} />
            <meshStandardMaterial color="#18181b" roughness={0.28} />
          </mesh>
          {[
            [-0.06, 0.022, 0.03],
            [0.0, 0.022, 0.03],
            [0.06, 0.022, 0.03],
            [-0.03, 0.048, 0.03],
            [0.03, 0.048, 0.03],
            [0.0, 0.072, 0.03]
          ].map(([rx, ry, rz], idx) => (
            <mesh key={idx} position={[rx, ry, rz]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.024, 0.024, 0.11, 10]} />
              <meshStandardMaterial color={idx % 2 === 0 ? '#be2d34' : '#f3d5d1'} roughness={0.38} />
            </mesh>
          ))}
        </group>
      )}

      {/* Plate 3: Marinated Orange Gochujang Pork Belly Strips */}
      {visibleMainPlates >= 3 && (
        <group position={[0.64, 0, -0.22]}>
          <mesh castShadow>
            <boxGeometry args={[0.32, 0.016, 0.22]} />
            <meshStandardMaterial color="#18181b" roughness={0.28} />
          </mesh>
          {[-0.07, 0.0, 0.07].map((px, idx) => (
            <mesh key={idx} position={[px, 0.015, 0]} rotation={[0, 0.12, 0]}>
              <boxGeometry args={[0.058, 0.013, 0.15]} />
              <meshStandardMaterial color="#e06526" roughness={0.36} />
            </mesh>
          ))}
          <mesh position={[-0.11, 0.024, 0.06]}>
            <sphereGeometry args={[0.022, 8, 6]} />
            <meshStandardMaterial color="#f97316" roughness={0.45} />
          </mesh>
        </group>
      )}

      {/* Plate 4: Tiger Shrimp & Baby Octopus Seafood Platter */}
      {visibleMainPlates >= 4 && (
        <group position={[0.64, 0, 0.22]}>
          <mesh castShadow>
            <boxGeometry args={[0.30, 0.016, 0.22]} />
            <meshStandardMaterial color="#18181b" roughness={0.28} />
          </mesh>
          {[-0.06, 0.01, 0.08].map((sx, idx) => (
            <mesh key={idx} position={[sx, 0.018, -0.02]} rotation={[Math.PI / 2, 0, 0.35]}>
              <torusGeometry args={[0.036, 0.013, 8, 12, Math.PI * 1.2]} />
              <meshStandardMaterial color={idx === 1 ? '#e88b76' : '#d89b82'} roughness={0.32} />
            </mesh>
          ))}
          {/* Baby octopus */}
          <mesh position={[-0.04, 0.028, 0.05]}>
            <sphereGeometry args={[0.028, 10, 8]} />
            <meshStandardMaterial color="#efe3da" roughness={0.42} />
          </mesh>
        </group>
      )}

      {/* Plate 5: Woven Green Lettuce & Perilla Leaf Basket (Rổ rau cuốn tươi) */}
      {visibleMainPlates >= 5 && (
        <group position={[0.92, 0, -0.26]}>
          <mesh position={[0, 0.035, 0]} castShadow>
            <cylinderGeometry args={[0.115, 0.085, 0.065, 14]} />
            <meshStandardMaterial color="#c89b5a" roughness={0.78} />
          </mesh>
          {[
            [0, 0.085, 0, 0.068, '#4d9e38'],
            [-0.045, 0.078, 0.03, 0.056, '#65b846'],
            [0.048, 0.082, -0.02, 0.058, '#3f8a2e'],
            [0.01, 0.11, -0.03, 0.052, '#78c850']
          ].map(([lx, ly, lz, r, col], idx) => (
            <mesh key={idx} position={[lx as number, ly as number, lz as number]}>
              <dodecahedronGeometry args={[r as number, 1]} />
              <meshStandardMaterial color={col as string} roughness={0.68} />
            </mesh>
          ))}
        </group>
      )}

      {/* Plate 6: Kimchi, Enoki Mushrooms & Dipping Sauces (Banchan) */}
      {visibleMainPlates >= 6 && (
        <group position={[-0.92, 0, 0.0]}>
          {/* Red Kimchi bowl */}
          <mesh position={[0, 0.022, -0.18]}>
            <cylinderGeometry args={[0.075, 0.055, 0.04, 12]} />
            <meshStandardMaterial color="#1f2937" roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.042, -0.18]}>
            <sphereGeometry args={[0.052, 10, 6]} />
            <meshStandardMaterial color="#d9381e" roughness={0.5} />
          </mesh>
          {/* White Enoki Mushroom Plate */}
          <mesh position={[0, 0.012, 0.04]}>
            <cylinderGeometry args={[0.085, 0.07, 0.018, 12]} />
            <meshStandardMaterial color="#f5f0e6" roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.034, 0.04]}>
            <boxGeometry args={[0.09, 0.032, 0.07]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.62} />
          </mesh>
          {/* Green & Ssamjang Dipping Sauces */}
          <mesh position={[0, 0.016, 0.24]}>
            <cylinderGeometry args={[0.045, 0.035, 0.026, 10]} />
            <meshStandardMaterial color="#ffffff" roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.028, 0.24]}>
            <cylinderGeometry args={[0.036, 0.036, 0.006, 10]} />
            <meshStandardMaterial color="#4d7c0f" roughness={0.3} />
          </mesh>
        </group>
      )}

      {/* Bubbling Red Kimchi Hotpot (Nồi lẩu Kimchi) on hotpot-equipped tables */}
      {table.hasHotpot && (
        <group position={[0.38, 0.01, -0.34]}>
          <mesh position={[0, 0.042, 0]} castShadow>
            <cylinderGeometry args={[0.135, 0.115, 0.085, 18]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.078, 0]}>
            <cylinderGeometry args={[0.122, 0.122, 0.012, 16]} />
            <meshStandardMaterial color="#dc2626" emissive="#991b1b" emissiveIntensity={0.45} roughness={0.22} />
          </mesh>
        </group>
      )}

      {/* Tall Emerald-Green Soju Bottle + Iced Cola Glasses + Stainless Tongs & Chopsticks */}
      <group position={[0.92, 0, 0.24]}>
        {/* Green Soju Bottle */}
        <mesh position={[0, 0.075, 0]} castShadow>
          <cylinderGeometry args={[0.028, 0.030, 0.15, 12]} />
          <meshPhysicalMaterial color="#15803d" roughness={0.12} transmission={0.35} transparent opacity={0.9} />
        </mesh>
        <mesh position={[0, 0.175, 0]}>
          <cylinderGeometry args={[0.011, 0.022, 0.06, 10]} />
          <meshStandardMaterial color="#16a34a" roughness={0.15} />
        </mesh>
        <mesh position={[0, 0.208, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.016, 10]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} />
        </mesh>
        {/* White Soju label wrap */}
        <mesh position={[0, 0.072, 0]}>
          <cylinderGeometry args={[0.0305, 0.0305, 0.056, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.45} />
        </mesh>
        {/* Iced Cola Glass with Straw */}
        <mesh position={[-0.08, 0.056, 0.04]}>
          <cylinderGeometry args={[0.032, 0.026, 0.11, 12]} />
          <meshPhysicalMaterial color="#3b1d0f" roughness={0.1} transparent opacity={0.84} />
        </mesh>
        <mesh position={[-0.072, 0.125, 0.04]} rotation={[0, 0, -0.22]}>
          <cylinderGeometry args={[0.004, 0.004, 0.08, 6]} />
          <meshStandardMaterial color="#ef4444" roughness={0.4} />
        </mesh>
      </group>

      {/* Stainless BBQ Tongs & Chopsticks */}
      <group position={[-0.32, 0.012, 0.34]} rotation={[0, 0.35, 0]}>
        <mesh position={[0, 0, -0.01]}>
          <boxGeometry args={[0.20, 0.006, 0.008]} />
          <meshStandardMaterial color="#d4dce5" metalness={0.92} roughness={0.16} />
        </mesh>
        <mesh position={[0, 0, 0.01]} rotation={[0, 0.14, 0]}>
          <boxGeometry args={[0.20, 0.006, 0.008]} />
          <meshStandardMaterial color="#d4dce5" metalness={0.92} roughness={0.16} />
        </mesh>
      </group>
      {/* Tabletop Red QR & Menu Tent Card */}
      <group position={[-0.95, 0.075, -0.34]} rotation={[0, 0.25, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.095, 0.14, 0.028]} />
          <meshStandardMaterial color="#b91c1c" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.01, 0.015]}>
          <planeGeometry args={[0.072, 0.105]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/* ── Seated Dining Customer NPC (reacts in shock when robbed, flees when fought!) ── */

function BbqDiningCustomerNpc({
  seat,
  table
}: {
  seat: BbqSeatSpec;
  table: BbqTableSpec;
}) {
  const cfg = seat.npcConfig;
  const npcId = useMemo(() => bbqNpcIdForSeat(seat.id), [seat.id]);
  const rootRef = useRef<THREE.Group>(null);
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

  const [poseMode, setPoseMode] = useState<'seated' | 'standing'>('seated');

  const simRef = useRef({
    panicked: false,
    worldX: seat.worldX,
    worldZ: seat.worldZ,
    rotY: seat.facingYaw,
    vx: 0,
    vz: 0,
    runCycle: 0,
    fleeUntil: 0,
    lastHitProcessed: 0,
    appliedExpr: 'smile' as ChibiExpression
  });

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: cfg?.seed ?? 8100,
        role: 'customer',
        gender: cfg?.gender ?? 'female',
        hairStyle: cfg?.hairStyle ?? 'long_straight',
        propKind: 'none'
      }),
    [cfg]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useEffect(() => {
    return () => {
      liveBbqState.vacatedSeatIds.delete(seat.id);
    };
  }, [seat.id]);

  useFrame((state, rawDelta) => {
    if (!cfg) return;
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const nowMs = performance.now();
    const sim = simRef.current;
    const rig = rigRefs.current;
    const root = rootRef.current;
    if (!root) return;

    const store = useGameStore.getState();
    const isTargeted =
      store.activeAngryNpcId === npcId || store.nearbyFightableNpcId === npcId;

    // 1. Check fight / chase-away strike from player ("Đánh đuổi khách để ngồi ăn bàn của họ")
    if (
      !sim.panicked &&
      isTargeted &&
      liveCombatBus.attackSeq > sim.lastHitProcessed &&
      liveCombatBus.attackMove !== null
    ) {
      const elapsedAttack = nowMs - liveCombatBus.attackStartedAtMs;
      if (elapsedAttack >= 100 && elapsedAttack <= liveCombatBus.attackDurationMs) {
        sim.lastHitProcessed = liveCombatBus.attackSeq;
        sim.panicked = true;
        liveBbqState.vacatedSeatIds.add(seat.id);
        liveBbqState.version += 1;
        setPoseMode('standing');
        soundManager.playPunchHit();
        soundManager.playCrowdPanicScream(cfg.gender === 'male', cfg.seed % 3);

        store.exitCombatMode();
        if (store.nearbyFightableNpcId === npcId) {
          store.setNearbyFightableNpcId(null);
        }
        store.setToast(`Khách bàn ${table.label} đã bỏ chạy! Bạn có thể ngồi xuống ăn ngay.`);

        // Jump into open aisle and sprint south out of BBQ restaurant
        sim.worldX = seat.exitWorldX;
        sim.worldZ = seat.exitWorldZ;
        const fleeAngle = cfg.seed % 2 === 0 ? 0.25 : -0.25;
        sim.vx = Math.sin(fleeAngle) * 3.3;
        sim.vz = Math.cos(fleeAngle) * 3.3;
        sim.fleeUntil = t + 5.6;
      }
    }

    if (sim.panicked) {
      const stillRunning = t < sim.fleeUntil;
      if (stillRunning) {
        sim.worldX = THREE.MathUtils.clamp(sim.worldX + sim.vx * dt, -45.5, -20.0);
        sim.worldZ = THREE.MathUtils.clamp(sim.worldZ + sim.vz * dt, -44.0, -29.2);
        sim.runCycle += dt * 14.0;
        const targetYaw = Math.atan2(sim.vx, sim.vz);
        let diff = targetYaw - sim.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        sim.rotY += diff * Math.min(1, dt * 10);
      }
      root.position.set(
        sim.worldX,
        stillRunning ? Math.abs(Math.sin(sim.runCycle)) * 0.045 : 0,
        sim.worldZ
      );
      root.rotation.set(0, sim.rotY, 0);

      if (rig.faceMat && sim.appliedExpr !== 'surprised') {
        sim.appliedExpr = 'surprised';
        rig.faceMat.map = exprTextures.surprised;
        rig.faceMat.needsUpdate = true;
      }

      if (rig.torso && rig.head) {
        if (stillRunning) {
          const swing = Math.sin(sim.runCycle);
          rig.torso.rotation.set(0.24, 0, swing * 0.07);
          rig.head.rotation.set(-0.08, Math.sin(t * 7.5 + cfg.seed) * 0.26, 0);
          if (rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
            rig.leftLeg.rotation.set(swing * 0.72, 0, 0);
            rig.rightLeg.rotation.set(-swing * 0.72, 0, 0);
            rig.leftCalf.rotation.set(Math.max(0, -swing) * 0.9 + 0.12, 0, 0);
            rig.rightCalf.rotation.set(Math.max(0, swing) * 0.9 + 0.12, 0, 0);
          }
          if (rig.leftArm && rig.rightArm && rig.leftForearm && rig.rightForearm) {
            rig.leftArm.rotation.set(-2.2 + swing * 0.3, 0, -0.45);
            rig.rightArm.rotation.set(-2.2 - swing * 0.3, 0, 0.45);
            rig.leftForearm.rotation.set(-0.5, 0, 0);
            rig.rightForearm.rotation.set(-0.5, 0, 0);
          }
        } else {
          rig.torso.rotation.set(0.05, 0, 0);
          rig.head.rotation.set(0, Math.sin(t * 1.8) * 0.25, 0);
          if (rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
            rig.leftLeg.rotation.set(0, 0, 0);
            rig.rightLeg.rotation.set(0, 0, 0);
            rig.leftCalf.rotation.set(0, 0, 0);
            rig.rightCalf.rotation.set(0, 0, 0);
          }
          if (rig.leftArm && rig.rightArm) {
            rig.leftArm.rotation.set(0.1, 0, -0.15);
            rig.rightArm.rotation.set(0.1, 0, 0.15);
          }
        }
      }
      return;
    }

    // 2. Seated dining animation (grilling & eating with chopsticks, or shocked if player just stole food!)
    const isShocked = (liveBbqState.shockedUntilByTable[table.id] ?? 0) > nowMs;
    root.position.set(seat.worldX, 0, seat.worldZ);
    root.rotation.set(0, seat.facingYaw, 0);

    const wantedExpr: ChibiExpression = isShocked ? 'surprised' : 'smile';
    if (rig.faceMat && sim.appliedExpr !== wantedExpr) {
      sim.appliedExpr = wantedExpr;
      rig.faceMat.map = exprTextures[wantedExpr];
      rig.faceMat.needsUpdate = true;
    }

    if (rig.torso && rig.head && rig.leftArm && rig.rightArm && rig.leftForearm && rig.rightForearm) {
      if (isShocked) {
        // Shocked arm waving after player snatches food off their table!
        rig.torso.rotation.set(-0.12, Math.sin(t * 10) * 0.12, 0);
        rig.head.rotation.set(-0.15, Math.sin(t * 12) * 0.28, 0);
        rig.leftArm.rotation.set(-1.95 + Math.sin(t * 14) * 0.28, 0, -0.45);
        rig.rightArm.rotation.set(-1.95 - Math.sin(t * 14) * 0.28, 0, 0.45);
        rig.leftForearm.rotation.set(-0.4, 0, 0);
        rig.rightForearm.rotation.set(-0.4, 0, 0);
      } else {
        const ct = t + (cfg.seed % 13) * 1.19;
        const slowL = Math.sin(ct * 0.41 + 0.9) * 0.045 + Math.sin(ct * 0.24 + 2.1) * 0.028;
        const slowR = Math.sin(ct * 0.36 + 2.3) * 0.045 + Math.cos(ct * 0.21 + 0.7) * 0.028;
        const eatPhase = Math.sin(t * 1.05 + cfg.seed);
        const lift = Math.max(0, eatPhase);
        rig.torso.rotation.set(0.05 + lift * 0.04, 0, 0);
        rig.head.rotation.set(0.10 - lift * 0.08, Math.sin(t * 0.65 + cfg.seed) * 0.15, 0);
        // Right hand gently lifts chopsticks/tongs strictly ABOVE the y=0.75 BBQ tabletop & toward mouth
        rig.rightArm.rotation.set(-0.82 - lift * 0.32 + slowR * 0.6, -0.18, -0.12);
        rig.rightForearm.rotation.set(-0.98 - lift * 0.38 + slowL * 0.5, 0, 0);
        // Left hand gently drifts above tabletop near ceramic bowl (never under the tabletop!)
        rig.leftArm.rotation.set(-0.80 + slowL, 0.18 + slowR * 0.35, 0.12);
        rig.leftForearm.rotation.set(-0.98 + slowR * 0.6, 0, 0);
      }
    }
  });

  if (!cfg) return null;

  return (
    <group ref={rootRef} position={[seat.worldX, 0, seat.worldZ]} rotation={[0, seat.facingYaw, 0]}>
      <ChibiAvatar
        palette={palette}
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
        pose={poseMode}
        seatHeight={seat.seatHeight}
        seatedAtTable
      />
    </group>
  );
}

/* ── Animated BBQ Waiter/Server & Buffet Bar Chef NPCs ── */

function BbqWaiterAndBarNpcs() {
  const waiter1Ref = useRef<THREE.Group>(null);
  const waiter2Ref = useRef<THREE.Group>(null);
  const chefRef = useRef<THREE.Group>(null);

  const chefRig = useRef<ChibiRigRefs>({
    torso: null, head: null, leftArm: null, rightArm: null,
    leftForearm: null, rightForearm: null, leftLeg: null, rightLeg: null,
    leftCalf: null, rightCalf: null, faceMat: null
  });
  const waiter1Rig = useRef<ChibiRigRefs>({
    torso: null, head: null, leftArm: null, rightArm: null,
    leftForearm: null, rightForearm: null, leftLeg: null, rightLeg: null,
    leftCalf: null, rightCalf: null, faceMat: null
  });
  const waiter2Rig = useRef<ChibiRigRefs>({
    torso: null, head: null, leftArm: null, rightArm: null,
    leftForearm: null, rightForearm: null, leftLeg: null, rightLeg: null,
    leftCalf: null, rightCalf: null, faceMat: null
  });

  const bartenderRef = useRef<THREE.Group | null>(null);
  const bartenderRig = useRef<ChibiRigRefs>({
    torso: null, head: null, leftArm: null, rightArm: null,
    leftForearm: null, rightForearm: null, leftLeg: null, rightLeg: null,
    leftCalf: null, rightCalf: null, faceMat: null
  });
  const buffetCust1Ref = useRef<THREE.Group | null>(null);
  const buffetCust1Rig = useRef<ChibiRigRefs>({
    torso: null, head: null, leftArm: null, rightArm: null,
    leftForearm: null, rightForearm: null, leftLeg: null, rightLeg: null,
    leftCalf: null, rightCalf: null, faceMat: null
  });
  const buffetCust2Ref = useRef<THREE.Group | null>(null);
  const buffetCust2Rig = useRef<ChibiRigRefs>({
    torso: null, head: null, leftArm: null, rightArm: null,
    leftForearm: null, rightForearm: null, leftLeg: null, rightLeg: null,
    leftCalf: null, rightCalf: null, faceMat: null
  });
  const buffetCust3Ref = useRef<THREE.Group | null>(null);
  const buffetCust3Rig = useRef<ChibiRigRefs>({
    torso: null, head: null, leftArm: null, rightArm: null,
    leftForearm: null, rightForearm: null, leftLeg: null, rightLeg: null,
    leftCalf: null, rightCalf: null, faceMat: null
  });

  const chefPalette = useMemo(
    () => resolveChibiPalette({ seed: 8901, role: 'staff', gender: 'male', hairStyle: 'short_male', propKind: 'none' }),
    []
  );
  const bartenderPalette = useMemo(
    () => resolveChibiPalette({ seed: 8904, role: 'staff', gender: 'female', hairStyle: 'ponytail_neat', propKind: 'none' }),
    []
  );
  const waiter1Palette = useMemo(
    () => resolveChibiPalette({ seed: 8902, role: 'staff', gender: 'female', hairStyle: 'low_bun', propKind: 'none' }),
    []
  );
  const waiter2Palette = useMemo(
    () => resolveChibiPalette({ seed: 8903, role: 'staff', gender: 'male', hairStyle: 'short_male', propKind: 'none' }),
    []
  );
  const buffetCust1Palette = useMemo(
    () => resolveChibiPalette({ seed: 8911, role: 'customer', gender: 'female', hairStyle: 'long_straight', propKind: 'none' }),
    []
  );
  const buffetCust2Palette = useMemo(
    () => resolveChibiPalette({ seed: 8912, role: 'customer', gender: 'male', hairStyle: 'short_male', propKind: 'none' }),
    []
  );
  const buffetCust3Palette = useMemo(
    () => resolveChibiPalette({ seed: 8913, role: 'customer', gender: 'female', hairStyle: 'side_lob', propKind: 'none' }),
    []
  );

  const chefExpr = useChibiExpressionTextures(chefPalette);
  const bartenderExpr = useChibiExpressionTextures(bartenderPalette);
  const waiter1Expr = useChibiExpressionTextures(waiter1Palette);
  const waiter2Expr = useChibiExpressionTextures(waiter2Palette);
  const buffetCust1Expr = useChibiExpressionTextures(buffetCust1Palette);
  const buffetCust2Expr = useChibiExpressionTextures(buffetCust2Palette);
  const buffetCust3Expr = useChibiExpressionTextures(buffetCust3Palette);

  useEffect(() => {
    LIVE_NPC_COLLIDERS.set('bbq_bar_chef', { x: -32.2, z: -47.55 + BBQ_SHIFT_Z, radius: 0.42, isStaff: true });
    LIVE_NPC_COLLIDERS.set('bbq_bartender', { x: -22.2, z: -47.55 + BBQ_SHIFT_Z, radius: 0.42, isStaff: true });
    LIVE_NPC_COLLIDERS.set('bbq_buffet_cust_1', { x: -38.6, z: -45.18 + BBQ_SHIFT_Z, radius: 0.40, isStaff: false });
    LIVE_NPC_COLLIDERS.set('bbq_buffet_cust_2', { x: -31.8, z: -45.18 + BBQ_SHIFT_Z, radius: 0.40, isStaff: false });
    LIVE_NPC_COLLIDERS.set('bbq_buffet_cust_3', { x: -25.2, z: -45.18 + BBQ_SHIFT_Z, radius: 0.40, isStaff: false });
    return () => {
      LIVE_NPC_COLLIDERS.delete('bbq_bar_chef');
      LIVE_NPC_COLLIDERS.delete('bbq_bartender');
      LIVE_NPC_COLLIDERS.delete('bbq_waiter_1');
      LIVE_NPC_COLLIDERS.delete('bbq_waiter_2');
      LIVE_NPC_COLLIDERS.delete('bbq_buffet_cust_1');
      LIVE_NPC_COLLIDERS.delete('bbq_buffet_cust_2');
      LIVE_NPC_COLLIDERS.delete('bbq_buffet_cust_3');
    };
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;

    // 1. Buffet Bar Chef preparing sizzling beef & panchan trays behind the red-canopy buffet bar
    if (chefRef.current && chefRig.current.torso) {
      const cx = -32.2 + Math.sin(t * 0.44) * 3.6;
      chefRef.current.position.set(cx, 0, -47.55);
      chefRef.current.rotation.set(0, Math.sin(t * 0.44) > 0 ? 0.14 : -0.14, 0);
      LIVE_NPC_COLLIDERS.set('bbq_bar_chef', { x: cx, z: -47.55 + BBQ_SHIFT_Z, radius: 0.42, isStaff: true });
      const r = chefRig.current;
      if (r.rightArm && r.leftArm && r.rightForearm && r.leftForearm) {
        r.rightArm.rotation.set(-0.75 + Math.sin(t * 4.5) * 0.18, 0, 0.12);
        r.rightForearm.rotation.set(-0.65, 0, 0);
        r.leftArm.rotation.set(-0.72 - Math.sin(t * 4.5) * 0.12, 0, -0.12);
        r.leftForearm.rotation.set(-0.62, 0, 0);
      }
    }

    // 2. Bartender / Cashier pouring cold draft beer & operating POS at East drink bar wing
    if (bartenderRef.current && bartenderRig.current.torso) {
      const bx = -22.2 + Math.sin(t * 0.36 + 0.8) * 1.1;
      bartenderRef.current.position.set(bx, 0, -47.55);
      bartenderRef.current.rotation.set(0, Math.sin(t * 0.36) * 0.18, 0);
      LIVE_NPC_COLLIDERS.set('bbq_bartender', { x: bx, z: -47.55 + BBQ_SHIFT_Z, radius: 0.42, isStaff: true });
      const r = bartenderRig.current;
      if (r.rightArm && r.leftArm && r.rightForearm && r.leftForearm) {
        r.rightArm.rotation.set(-0.82 + Math.sin(t * 3.1) * 0.16, 0, 0.1);
        r.rightForearm.rotation.set(-0.72, 0, 0);
        r.leftArm.rotation.set(-0.55, 0, -0.12);
        r.leftForearm.rotation.set(-0.52, 0, 0);
      }
    }

    // 3. Waiter 1 patrolling main horizontal aisle between Row A Shoji Booths & Row B Oak Tables (Z = -40.62)
    if (waiter1Ref.current) {
      const phase = t * 0.26;
      const wx = -32.8 + Math.sin(phase) * 9.0;
      const dir = Math.cos(phase) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      const walkSwing = Math.sin(t * 6.5);
      waiter1Ref.current.position.set(wx, Math.abs(walkSwing) * 0.018, -40.62);
      waiter1Ref.current.rotation.set(0, dir, 0);
      LIVE_NPC_COLLIDERS.set('bbq_waiter_1', { x: wx, z: -40.62 + BBQ_SHIFT_Z, radius: 0.42, isStaff: true });
      const r = waiter1Rig.current;
      if (r.leftLeg && r.rightLeg && r.leftArm && r.rightArm && r.leftForearm && r.rightForearm) {
        r.leftLeg.rotation.set(walkSwing * 0.36, 0, 0);
        r.rightLeg.rotation.set(-walkSwing * 0.36, 0, 0);
        r.leftArm.rotation.set(-0.72, 0.15, -0.15);
        r.rightArm.rotation.set(-0.72, -0.15, 0.15);
        r.leftForearm.rotation.set(-0.75, 0, 0);
        r.rightForearm.rotation.set(-0.75, 0, 0);
      }
    }

    // 4. Waiter 2 patrolling East dining hall aisle (X = -20.85, completely clear of all 12 tables!)
    if (waiter2Ref.current) {
      const phase = t * 0.32 + 1.2;
      const wz = -39.6 + Math.sin(phase) * 4.2;
      const dir = Math.cos(phase) >= 0 ? 0 : Math.PI;
      const walkSwing = Math.sin(t * 6.0 + 1.1);
      waiter2Ref.current.position.set(-20.85, Math.abs(walkSwing) * 0.018, wz);
      waiter2Ref.current.rotation.set(0, dir, 0);
      LIVE_NPC_COLLIDERS.set('bbq_waiter_2', { x: -20.85, z: wz + BBQ_SHIFT_Z, radius: 0.42, isStaff: true });
      const r = waiter2Rig.current;
      if (r.leftLeg && r.rightLeg && r.leftArm && r.rightArm && r.leftForearm && r.rightForearm) {
        r.leftLeg.rotation.set(walkSwing * 0.34, 0, 0);
        r.rightLeg.rotation.set(-walkSwing * 0.34, 0, 0);
        r.leftArm.rotation.set(-0.68, 0.14, -0.14);
        r.rightArm.rotation.set(-0.68, -0.14, 0.14);
        r.leftForearm.rotation.set(-0.72, 0, 0);
        r.rightForearm.rotation.set(-0.72, 0, 0);
      }
    }

    // 5. Three Buffet Customers picking fresh beef, sushi, salad & beer along the buffet counter!
    const custEntries: Array<{
      ref: React.MutableRefObject<THREE.Group | null>;
      rig: React.MutableRefObject<ChibiRigRefs>;
      id: string;
      baseX: number;
      phaseOff: number;
    }> = [
      { ref: buffetCust1Ref, rig: buffetCust1Rig, id: 'bbq_buffet_cust_1', baseX: -38.4, phaseOff: 0.2 },
      { ref: buffetCust2Ref, rig: buffetCust2Rig, id: 'bbq_buffet_cust_2', baseX: -31.6, phaseOff: 2.1 },
      { ref: buffetCust3Ref, rig: buffetCust3Rig, id: 'bbq_buffet_cust_3', baseX: -25.0, phaseOff: 4.0 }
    ];
    for (const c of custEntries) {
      if (c.ref.current && c.rig.current.torso) {
        const sx = c.baseX + Math.sin(t * 0.32 + c.phaseOff) * 0.85;
        c.ref.current.position.set(sx, 0, -45.18);
        c.ref.current.rotation.set(0, Math.PI + Math.sin(t * 0.6 + c.phaseOff) * 0.16, 0);
        LIVE_NPC_COLLIDERS.set(c.id, { x: sx, z: -45.18 + BBQ_SHIFT_Z, radius: 0.38, isStaff: false });
        const cr = c.rig.current;
        if (cr.rightArm && cr.rightForearm && cr.leftArm && cr.leftForearm) {
          cr.rightArm.rotation.set(-0.78 + Math.sin(t * 2.4 + c.phaseOff) * 0.22, 0, 0.1);
          cr.rightForearm.rotation.set(-0.55, 0, 0);
          cr.leftArm.rotation.set(-0.62, 0.12, -0.14);
          cr.leftForearm.rotation.set(-0.72, 0, 0);
        }
      }
    }
  });

  return (
    <group name="bbq-staff-npcs" position={[0, 0, BBQ_SHIFT_Z]}>
      {/* Buffet / Bar Chef NPC */}
      <group ref={chefRef} position={[-32.2, 0, -47.55]}>
        <ChibiAvatar palette={chefPalette} initialTexture={chefExpr.smile} rigRefs={chefRig} isStaff />
        <mesh position={[0, 1.72, 0]}>
          <cylinderGeometry args={[0.14, 0.11, 0.22, 12]} />
          <meshStandardMaterial color="#ffffff" roughness={0.6} />
        </mesh>
      </group>

      {/* Drink Bar & Cashier Bartender NPC */}
      <group ref={bartenderRef} position={[-22.2, 0, -47.55]}>
        <ChibiAvatar palette={bartenderPalette} initialTexture={bartenderExpr.smile} rigRefs={bartenderRig} isStaff />
      </group>

      {/* Waiter 1 carrying a sizzling marbled-beef platter */}
      <group ref={waiter1Ref} position={[-32.8, 0, -40.62]}>
        <ChibiAvatar palette={waiter1Palette} initialTexture={waiter1Expr.smile} rigRefs={waiter1Rig} isStaff />
        <group position={[0, 1.04, 0.34]}>
          <mesh castShadow>
            <boxGeometry args={[0.38, 0.022, 0.26]} />
            <meshStandardMaterial color="#18181b" roughness={0.32} />
          </mesh>
          <mesh position={[-0.08, 0.024, 0]}>
            <boxGeometry args={[0.14, 0.02, 0.16]} />
            <meshStandardMaterial color="#b4232c" roughness={0.35} />
          </mesh>
          <mesh position={[0.09, 0.024, 0]}>
            <cylinderGeometry args={[0.055, 0.045, 0.03, 10]} />
            <meshStandardMaterial color="#f97316" roughness={0.4} />
          </mesh>
        </group>
      </group>

      {/* Waiter 2 patrolling East dining hall with Soju & banchan tray */}
      <group ref={waiter2Ref} position={[-20.85, 0, -39.6]}>
        <ChibiAvatar palette={waiter2Palette} initialTexture={waiter2Expr.smile} rigRefs={waiter2Rig} isStaff />
        <group position={[0, 1.04, 0.34]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.17, 0.16, 0.02, 14]} />
            <meshStandardMaterial color="#27272a" roughness={0.35} />
          </mesh>
          <mesh position={[-0.05, 0.08, 0]}>
            <cylinderGeometry args={[0.025, 0.026, 0.14, 10]} />
            <meshStandardMaterial color="#16a34a" roughness={0.18} />
          </mesh>
          <mesh position={[0.06, 0.03, 0.02]}>
            <cylinderGeometry args={[0.048, 0.038, 0.036, 10]} />
            <meshStandardMaterial color="#dc2626" roughness={0.4} />
          </mesh>
        </group>
      </group>

      {/* 3 Standing Buffet Customers picking up meat & panchan trays */}
      <group ref={buffetCust1Ref} position={[-38.4, 0, -45.18]} rotation={[0, Math.PI, 0]}>
        <ChibiAvatar palette={buffetCust1Palette} initialTexture={buffetCust1Expr.smile} rigRefs={buffetCust1Rig} />
        <mesh position={[-0.16, 1.02, 0.28]}>
          <cylinderGeometry args={[0.11, 0.09, 0.02, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.25} />
        </mesh>
      </group>
      <group ref={buffetCust2Ref} position={[-31.6, 0, -45.18]} rotation={[0, Math.PI, 0]}>
        <ChibiAvatar palette={buffetCust2Palette} initialTexture={buffetCust2Expr.smile} rigRefs={buffetCust2Rig} />
        <mesh position={[-0.16, 1.02, 0.28]}>
          <cylinderGeometry args={[0.11, 0.09, 0.02, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.25} />
        </mesh>
      </group>
      <group ref={buffetCust3Ref} position={[-25.0, 0, -45.18]} rotation={[0, Math.PI, 0]}>
        <ChibiAvatar palette={buffetCust3Palette} initialTexture={buffetCust3Expr.smile} rigRefs={buffetCust3Rig} />
        <mesh position={[-0.16, 1.02, 0.28]}>
          <cylinderGeometry args={[0.11, 0.09, 0.02, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.25} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Telescoping Korean BBQ Smoke Exhaust Hood descending from ceiling (Y = 4.44m)
 * directly down close to the sunken charcoal grill / hotpot at the center of EVERY table (Y = 1.48m),
 * with brushed-copper & matte-black telescoping shaft, brass collar rings, adjustment handle,
 * and integrated warm downward LED illumination ring inside the suction bell!
 */
function BbqCeilingExhaustHood({ isBooth = false }: { isBooth?: boolean }) {
  const shaftColor = isBooth ? '#949eab' : '#8f99a6';
  const accentMetal = isBooth ? '#c9884c' : '#d49a5a';

  return (
    <group name="bbq-ceiling-exhaust-hood">
      {/* Ceiling Duct Mounting Flange (Y = 4.42m) */}
      <mesh position={[0, 4.42, 0]}>
        <cylinderGeometry args={[0.17, 0.15, 0.14, 14]} />
        <meshStandardMaterial color="#949eab" metalness={0.78} roughness={0.26} />
      </mesh>
      {/* Upper Flexible Corrugated Exhaust Collar (Y = 3.85..4.35m) */}
      <mesh position={[0, 4.08, 0]}>
        <cylinderGeometry args={[0.115, 0.115, 0.56, 14]} />
        <meshStandardMaterial color="#9aa4b2" metalness={0.76} roughness={0.28} />
      </mesh>
      {[4.26, 4.14, 4.02, 3.90].map((ry, ri) => (
        <mesh key={`rib-${ri}`} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.122, 0.012, 6, 14]} />
          <meshStandardMaterial color="#aeb8c4" metalness={0.8} roughness={0.26} />
        </mesh>
      ))}
      {/* Upper Outer Telescoping Cylinder (Y = 2.68..3.82m) */}
      <mesh position={[0, 3.25, 0]} castShadow>
        <cylinderGeometry args={[0.105, 0.105, 1.14, 16]} />
        <meshStandardMaterial color={shaftColor} metalness={0.76} roughness={0.26} />
      </mesh>
      {/* Brushed Copper/Brass Telescoping Joint Ring */}
      <mesh position={[0, 2.68, 0]}>
        <cylinderGeometry args={[0.118, 0.118, 0.08, 16]} />
        <meshStandardMaterial color={accentMetal} metalness={0.85} roughness={0.22} />
      </mesh>
      {/* Lower Sliding Inner Exhaust Pipe (Y = 1.80..2.66m) */}
      <mesh position={[0, 2.23, 0]} castShadow>
        <cylinderGeometry args={[0.088, 0.088, 0.86, 16]} />
        <meshStandardMaterial color={accentMetal} metalness={0.82} roughness={0.24} />
      </mesh>
      {/* Flared Conical Suction Bell Hood right above center grill/hotpot (Y = 1.48..1.82m) */}
      <mesh position={[0, 1.65, 0]} castShadow>
        <cylinderGeometry args={[0.095, 0.245, 0.34, 18]} />
        <meshStandardMaterial color={shaftColor} metalness={0.76} roughness={0.26} />
      </mesh>
      {/* Decorative Brushed Brass Suction Rim + Pull-Down Handle Loop */}
      <mesh position={[0, 1.485, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.246, 0.016, 8, 22]} />
        <meshStandardMaterial color="#e0a958" metalness={0.88} roughness={0.18} />
      </mesh>
      <mesh position={[0.22, 1.64, 0]} rotation={[0, 0, 0.28]}>
        <torusGeometry args={[0.048, 0.008, 6, 12, Math.PI]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.2} />
      </mesh>
      {/* Integrated Warm Downward LED Light Ring inside Suction Bell illuminating the Grill & Food */}
      <mesh position={[0, 1.51, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.11, 0.215, 18]} />
        <meshStandardMaterial
          color="#fffbeb"
          emissive="#ffd275"
          emissiveIntensity={2.35}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Subtle Warm Downward Light Wash Cone onto the Sizzling Grill */}
      <mesh position={[0, 1.15, 0]}>
        <cylinderGeometry args={[0.20, 0.52, 0.68, 16, 1, true]} />
        <meshBasicMaterial
          color="#ffe3a8"
          transparent
          opacity={0.075}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

/**
 * Dedicated Warm Overhead Dining Table Pendant Lamps flanking the center exhaust hood
 * so every single dining table & food spread is richly illuminated!
 */
function BbqTablePendantLights({ isBooth = false }: { isBooth?: boolean }) {
  const offsets = isBooth ? ([-0.72, 0.72] as const) : ([-0.74, 0.74] as const);
  const lampY = isBooth ? 2.18 : 2.26;
  const cordLen = 4.42 - lampY;

  return (
    <group name="bbq-table-pendant-lights">
      {offsets.map((lx, idx) => (
        <group key={idx} position={[lx, lampY, 0]}>
          {/* Slim suspension cable up to ceiling track */}
          <mesh position={[0, cordLen * 0.5, 0]}>
            <cylinderGeometry args={[0.009, 0.009, cordLen, 6]} />
            <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.78} />
          </mesh>
          {isBooth ? (
            /* Warm Japanese Slatted Amber Paper Lantern for Shoji Booths */
            <group>
              <mesh>
                <boxGeometry args={[0.20, 0.30, 0.20]} />
                <meshStandardMaterial
                  color="#fff8e1"
                  emissive="#f59e0b"
                  emissiveIntensity={1.95}
                  toneMapped={false}
                  roughness={0.45}
                />
              </mesh>
              <mesh position={[0, 0.16, 0]}>
                <boxGeometry args={[0.23, 0.025, 0.23]} />
                <meshStandardMaterial color="#3c2314" roughness={0.5} />
              </mesh>
              <mesh position={[0, -0.16, 0]}>
                <boxGeometry args={[0.23, 0.025, 0.23]} />
                <meshStandardMaterial color="#3c2314" roughness={0.5} />
              </mesh>
            </group>
          ) : (
            /* Industrial Metallic-Grey & Brushed-Copper Dome Pendant for GoGi Open Tables */
            <group>
              <mesh position={[0, 0.08, 0]}>
                <cylinderGeometry args={[0.045, 0.185, 0.17, 16]} />
                <meshStandardMaterial color="#8f99a6" metalness={0.76} roughness={0.26} />
              </mesh>
              <mesh position={[0, 0.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.185, 0.011, 6, 18]} />
                <meshStandardMaterial color="#d89f54" metalness={0.86} roughness={0.2} />
              </mesh>
              <mesh position={[0, 0.01, 0]}>
                <sphereGeometry args={[0.072, 12, 10]} />
                <meshStandardMaterial
                  color="#fffdf4"
                  emissive="#ffd278"
                  emissiveIntensity={2.6}
                  toneMapped={false}
                />
              </mesh>
            </group>
          )}
          {/* Soft Warm Downward Pool Cone illuminating tabletop dishes */}
          <mesh position={[0, -0.68, 0]}>
            <cylinderGeometry args={[0.14, 0.56, 1.28, 14, 1, true]} />
            <meshBasicMaterial
              color="#ffe5ad"
              transparent
              opacity={0.055}
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function BbqTabletopDrinkGlass({ offsetX }: { offsetX: number }) {
  const glassRef = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!glassRef.current) return;
    const isPlayerDrinking =
      liveBbqState.playerAction === 'drink' &&
      liveBbqState.playerActionUntilMs > performance.now();
    glassRef.current.visible = !isPlayerDrinking;
  });
  return (
    <group ref={glassRef} position={[offsetX, -0.0055, 0.03]}>
      <mesh position={[0, 0.044, 0]} castShadow>
        <cylinderGeometry args={[0.030, 0.025, 0.088, 16]} />
        <meshPhysicalMaterial color="#e0f7ea" roughness={0.08} transparent opacity={0.82} />
      </mesh>
      <mesh position={[0, 0.036, 0]}>
        <cylinderGeometry args={[0.026, 0.022, 0.062, 14]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.18} transparent opacity={0.86} />
      </mesh>
    </group>
  );
}

/**
 * Glossy Cosmic Orange iPhone 17 Pro resting face-up on the BBQ table ONLY while player
 * is actively eating, drinking, or grilling (disappears automatically when she picks the
 * phone back up into her hand after setting her bowl/utensils down!).
 */
function BbqTabletopPhoneMeshes() {
  const phoneRef = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!phoneRef.current) return;
    const isActivelyDining =
      (liveBbqState.playerAction === 'eat' ||
        liveBbqState.playerAction === 'drink' ||
        liveBbqState.playerAction === 'grill') &&
      liveBbqState.playerActionUntilMs > performance.now();
    phoneRef.current.visible = isActivelyDining;
  });
  return (
    <group ref={phoneRef}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.078, 0.009, 0.162]} />
        <meshPhysicalMaterial color="#ea6c2c" metalness={0.65} roughness={0.22} clearcoat={0.9} />
      </mesh>
      <mesh position={[0, 0.0049, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.072, 0.154]} />
        <meshStandardMaterial
          color="#111827"
          emissive="#1e293b"
          emissiveIntensity={0.42}
          roughness={0.08}
          metalness={0.18}
        />
      </mesh>
      <mesh position={[0, 0.0053, -0.062]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.022, 0.006]} />
        <meshBasicMaterial color="#020617" />
      </mesh>
      <mesh position={[0, 0.0053, -0.028]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.036, 0.012]} />
        <meshBasicMaterial color="#e2e8f0" />
      </mesh>
    </group>
  );
}

/* ── Main Blender-Detailed BBQ Restaurant Component (Ô 1 + Ô 2) ── */

export function BbqRestaurantInterior() {
  const woodFloorTex = useMemo(() => createHerringboneWoodTexture(), []);
  const stoneFloorTex = useMemo(() => createBbqStoneTileTexture(), []);
  const thanksWallTex = useMemo(() => createKoreanThanksWallTexture(), []);
  const menuBoardTex = useMemo(() => createGoGiMenuBoardTexture(), []);
  const freezerTex = useMemo(() => createIceCreamFreezerTexture(), []);
  const norenTex = useMemo(() => createNorenFabricTexture(), []);
  const grateTex = useMemo(() => createBbqGrillGrateTexture(), []);
  const fasciaTex = useMemo(
    () =>
      createCanvasSignTexture({
        title: 'GOLDEN GATE BBQ · GOGI & SUMO',
        subtitle: 'BUFFET NƯỚNG THAN HOA HÀN - NHẬT · Ô 1 + Ô 2',
        bg: '#7f1d1d',
        fg: '#fef3c7',
        accent: '#f59e0b'
      }),
    []
  );

  // Softly rounded chair & booth sofa geometries (cached once)
  const roundedGeos = useMemo(
    () => ({
      sofaSeat: createRoundedBoxGeo(2.18, 0.11, 0.56, 0.035, 0.014),
      sofaBack: createRoundedBoxGeo(2.18, 0.66, 0.13, 0.055, 0.018),
      chairSeat: createRoundedBoxGeo(0.48, 0.075, 0.46, 0.03, 0.012),
      chairBack: createRoundedBoxGeo(0.48, 0.42, 0.08, 0.048, 0.015)
    }),
    []
  );

  // Subscribe to store trigger counter & active player seat so tabletop iPhone 18 & dishes update immediately
  const bbqTableVersion = useGameStore((s) => s.bbqTableVersion);
  const seatedBbqSeatId = useGameStore((s) => s.seatedBbqSeatId);
  const activePlayerSeat = useMemo(() => getBbqSeatById(seatedBbqSeatId), [seatedBbqSeatId]);
  const activePlayerTable = useMemo(
    () => (activePlayerSeat ? getBbqTableById(activePlayerSeat.tableId) : null),
    [activePlayerSeat]
  );

  useEffect(() => {
    return () => {
      woodFloorTex.dispose();
      stoneFloorTex.dispose();
      thanksWallTex.dispose();
      menuBoardTex.dispose();
      freezerTex.dispose();
      norenTex.dispose();
      grateTex.dispose();
      fasciaTex.dispose();
      roundedGeos.sofaSeat.dispose();
      roundedGeos.sofaBack.dispose();
      roundedGeos.chairSeat.dispose();
      roundedGeos.chairBack.dispose();
    };
  }, [
    woodFloorTex,
    stoneFloorTex,
    thanksWallTex,
    menuBoardTex,
    freezerTex,
    norenTex,
    grateTex,
    fasciaTex,
    roundedGeos
  ]);

  const shojiBooths = useMemo(() => BBQ_TABLES.filter((t) => t.style === 'shoji_booth'), []);
  const openOakTables = useMemo(() => BBQ_TABLES.filter((t) => t.style === 'open_oak'), []);

  return (
    <LayeredZoneGroup
      name="shop-o1-2-golden-gate-bbq"
      centerX={-32.65}
      centerZ={-41.0 + BBQ_SHIFT_Z}
      nearDist={34}
      midDist={66}
      shell={
        <group position={[0, 0, BBQ_SHIFT_Z]}>
          {/* ── FLOORING: Seamless Architectural Chevron Wood Parquet (Dining Hall) + Limestone Terrazzo Tile (Buffet Zone) ── */}
          <mesh position={[-32.65, 0.015, -39.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[27.7, 11.0]} />
            <meshStandardMaterial map={woodFloorTex} roughness={0.44} metalness={0.05} />
          </mesh>
          <mesh position={[-32.65, 0.016, -46.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[27.7, 4.0]} />
            <meshStandardMaterial map={stoneFloorTex} roughness={0.38} metalness={0.06} />
          </mesh>

          {/* ── INDUSTRIAL METALLIC-GREY CEILING, EXHAUST DUCTS & WOOD SLAT BAFFLES (Y = 4.66m) ── */}
          <mesh position={[-32.65, 4.66, -41.0]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[27.6, 14.9]} />
            <meshStandardMaterial color="#8f98a6" roughness={0.52} metalness={0.32} />
          </mesh>
          {/* Exposed metallic & crimson ventilation ducts aligned over Row A, Row B & Row C exhaust hoods */}
          {[-42.75, -38.75, -35.2].map((dz, i) => (
            <mesh key={`duct-${i}`} position={[-32.65, 4.46, dz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.16, 0.16, 26.8, 12]} />
              <meshStandardMaterial
                color={i === 1 ? '#991b1b' : '#9aa4b2'}
                metalness={0.78}
                roughness={0.28}
              />
            </mesh>
          ))}
          {/* Metallic-grey lighting track rails with warm spotlight cans spanning all 3 rows */}
          {[-42.75, -38.75, -35.2].map((tz, ti) => (
            <group key={`track-${ti}`} position={[-32.65, 4.28, tz]}>
              <mesh>
                <boxGeometry args={[24.8, 0.055, 0.065]} />
                <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.78} />
              </mesh>
              {[-10.5, -7, -3.5, 0, 3.5, 7, 10.5].map((lx, li) => (
                <group key={li} position={[lx, -0.09, 0]}>
                  <mesh>
                    <cylinderGeometry args={[0.055, 0.068, 0.14, 10]} />
                    <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.78} />
                  </mesh>
                  <mesh position={[0, -0.072, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[0.052, 10]} />
                    <meshStandardMaterial color="#fffbeb" emissive="#fbbf24" emissiveIntensity={2.3} toneMapped={false} />
                  </mesh>
                </group>
              ))}
            </group>
          ))}
          {/* Warm wooden slat baffles over open dining hall */}
          {Array.from({ length: 12 }, (_, i) => (
            <mesh key={`baffle-${i}`} position={[-44.0 + i * 2.05, 4.34, -36.8]}>
              <boxGeometry args={[0.09, 0.24, 5.2]} />
              <meshStandardMaterial color="#8c5a32" roughness={0.58} />
            </mesh>
          ))}

          {/* ── EXACT-FIT CABINET BACKINGS (NO CONTINUOUS OUTER WALLS!) + REAL REAR PHOTO POSTERS ── */}
          {/* Exact-fit North backing strictly behind Buffet & Drink Station (X ∈ [-44.2, -20.0], height 4.1m) */}
          <mesh position={[-32.1, 2.05, -48.42]} receiveShadow>
            <boxGeometry args={[24.2, 4.10, 0.22]} />
            <meshStandardMaterial color="#8f98a6" roughness={0.42} metalness={0.32} />
          </mesh>
          <mesh position={[-38.1, 2.05, -48.545]} rotation={[0, Math.PI, 0]} receiveShadow>
            <planeGeometry args={[12.0, 3.98]} />
            <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.bbqHotpot)} color="#fffdf9" roughness={0.44} metalness={0.04} />
          </mesh>
          <mesh position={[-26.1, 2.05, -48.545]} rotation={[0, Math.PI, 0]} receiveShadow>
            <planeGeometry args={[12.0, 3.98]} />
            <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.pizzaPasta)} color="#fffdf9" roughness={0.44} metalness={0.04} />
          </mesh>

          {/* Exact-fit West backing strictly behind Thanks mural & Ice-Cream Freezer (Z ∈ [-46.4, -37.8], height 3.7m — SW corner open!) */}
          <mesh position={[-46.42, 1.85, -42.1]} receiveShadow>
            <boxGeometry args={[0.22, 3.70, 8.6]} />
            <meshStandardMaterial color="#d8d1c7" roughness={0.72} />
          </mesh>
          <mesh position={[-46.545, 1.85, -42.1]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
            <planeGeometry args={[8.48, 3.58]} />
            <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.bbqHotpot)} color="#fffdf9" roughness={0.44} metalness={0.04} />
          </mesh>
          <mesh position={[-46.28, 2.15, -42.1]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[8.2, 3.2]} />
            <meshStandardMaterial map={thanksWallTex} roughness={0.65} />
          </mesh>
          {/* East structural divider enclosing the Mall Restrooms (required for WC privacy!) + Real BBQ Photo Poster */}
          <mesh position={[-18.88, 2.37, -41.0]} receiveShadow>
            <boxGeometry args={[0.24, 4.74, 15.0]} />
            <meshStandardMaterial color="#6e5a4b" roughness={0.6} />
          </mesh>
          <mesh position={[-19.015, 2.32, -43.5]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
            <planeGeometry args={[8.8, 3.85]} />
            <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.bbqHotpot)} color="#fffdf9" roughness={0.42} metalness={0.04} />
          </mesh>
          {/* Large GoGi Korean BBQ Menu Wall Board mounted on East WC divider */}
          <group position={[-19.04, 2.18, -37.0]} rotation={[0, -Math.PI / 2, 0]}>
            <mesh castShadow>
              <boxGeometry args={[2.35, 3.05, 0.07]} />
              <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.76} />
            </mesh>
            <mesh position={[0, 0, 0.042]}>
              <planeGeometry args={[2.18, 2.88]} />
              <meshStandardMaterial map={menuBoardTex} roughness={0.34} />
            </mesh>
          </group>

          {/* ── SOUTH CONCOURSE FRONTAGE HEADER & SIGNBOARD (EXTRA FRONTAGE COLUMNS REMOVED!) ── */}
          <mesh position={[-32.65, 4.18, -33.58]}>
            <boxGeometry args={[27.7, 0.96, 0.28]} />
            <meshStandardMaterial color="#8f98a6" roughness={0.34} metalness={0.68} />
          </mesh>
          {/* Back face of BBQ ceiling signboard (facing North -Z into dining hall) */}
          <ShopSignboardBackPanel
            photoUrl={PHOTO_ASSETS.bbqHotpot}
            shopName="GOLDEN GATE BBQ · NƯỚNG HÀN QUỐC"
            subtitle="BUFFET THỊT NƯỚNG THAN HOA · LẨU · BIA TƯƠI"
            width={24.0}
            height={0.86}
            position={[-32.65, 4.18, -33.73]}
            rotation={[0, Math.PI, 0]}
            accentColor="#fbbf24"
            tintColor="#271005"
          />
          <group position={[-32.65, 4.18, -33.41]}>
            <mesh castShadow>
              <boxGeometry args={[12.4, 0.88, 0.14]} />
              <meshStandardMaterial color="#451a03" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0.08]}>
              <planeGeometry args={[12.1, 0.78]} />
              <meshStandardMaterial
                map={fasciaTex}
                emissive="#ffffff"
                emissiveMap={fasciaTex}
                emissiveIntensity={0.28}
                roughness={0.32}
              />
            </mesh>
          </group>
        </group>
      }
      midDetail={
        <group>
          <group position={[0, 0, BBQ_SHIFT_Z]}>
          {/* Consolidated Warm Dining Hall Key Light illuminating all 12 tables & buffet bar */}
          <pointLight position={[-32.6, 3.65, -40.2]} color="#ffdfa6" intensity={3.8} distance={26.0} decay={2} />

          {/* ── ULTRA-DETAILED NORTH RED-CANOPY KOREAN BUFFET, DRAFT BEER & CASHIER BAR ── */}
          <group position={[-30.5, 0, -46.65]}>
            {/* Supporting oak timber pillars with brass collar bases */}
            {[-10.2, 0.8, 10.2].map((px, pi) => (
              <group key={pi} position={[px, 0, 0.72]}>
                <mesh position={[0, 1.95, 0]} castShadow>
                  <boxGeometry args={[0.24, 3.9, 0.24]} />
                  <meshStandardMaterial color="#b99365" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.10, 0]}>
                  <boxGeometry args={[0.28, 0.20, 0.28]} />
                  <meshStandardMaterial color="#8f99a6" metalness={0.78} roughness={0.28} />
                </mesh>
              </group>
            ))}
            {/* Korean tiled metallic-grey sloping eave roof */}
            <mesh position={[0, 3.82, 0.86]} rotation={[0.22, 0, 0]} castShadow>
              <boxGeometry args={[21.0, 0.18, 0.76]} />
              <meshStandardMaterial color="#8d97a4" metalness={0.62} roughness={0.36} />
            </mesh>
            {/* Crimson vertical-slat canopy frieze */}
            <mesh position={[0, 3.46, 0.72]}>
              <boxGeometry args={[20.6, 0.56, 0.16]} />
              <meshStandardMaterial color="#991b1b" roughness={0.44} />
            </mesh>
            {Array.from({ length: 40 }, (_, i) => (
              <mesh key={`slat-${i}`} position={[-9.8 + i * 0.50, 3.46, 0.82]}>
                <boxGeometry args={[0.035, 0.54, 0.03]} />
                <meshStandardMaterial color="#d4a359" roughness={0.42} />
              </mesh>
            ))}
            {/* Layered glowing red-amber Korean transom boxes underneath canopy */}
            {[-7.8, -3.9, 0, 3.9, 7.8].map((bx, bi) => (
              <group key={`transom-${bi}`} position={[bx, 2.86, 0.42]}>
                <mesh>
                  <boxGeometry args={[3.1, 0.50, 0.14]} />
                  <meshStandardMaterial color="#8f98a6" metalness={0.72} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0, 0.08]}>
                  <planeGeometry args={[2.9, 0.36]} />
                  <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.2} />
                </mesh>
              </group>
            ))}
            {/* 6 Warm Wooden Hanging Korean Paper Lanterns over the full buffet & drink bar */}
            {[-8.5, -5.1, -1.7, 1.7, 5.1, 8.5].map((lx, li) => (
              <group key={`bar-lan-${li}`} position={[lx, 2.38, 0.62]}>
                <mesh position={[0, 0.42, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.82, 6]} />
                  <meshStandardMaterial color="#949eab" metalness={0.78} roughness={0.28} />
                </mesh>
                <mesh>
                  <boxGeometry args={[0.26, 0.42, 0.26]} />
                  <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={1.65} toneMapped={false} roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.22, 0]}>
                  <boxGeometry args={[0.30, 0.03, 0.30]} />
                  <meshStandardMaterial color="#5c3a21" roughness={0.6} />
                </mesh>
                <mesh position={[0, -0.22, 0]}>
                  <boxGeometry args={[0.30, 0.03, 0.30]} />
                  <meshStandardMaterial color="#5c3a21" roughness={0.6} />
                </mesh>
              </group>
            ))}

            {/* ── ARCHITECTURAL BUFFET & DRINK BAR COUNTER BASE (Vertical Oak Slats + Metallic-Grey Kickplate + LED Strip!) ── */}
            {/* Recessed Metallic-Grey Plinth + Continuous Warm LED Floor Underglow */}
            <mesh position={[0, 0.07, 0.16]}>
              <boxGeometry args={[20.2, 0.14, 1.18]} />
              <meshStandardMaterial color="#8f99a6" metalness={0.74} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.135, 0.77]}>
              <boxGeometry args={[20.0, 0.028, 0.04]} />
              <meshStandardMaterial color="#fff2cc" emissive="#f59e0b" emissiveIntensity={2.2} toneMapped={false} />
            </mesh>
            {/* Main Light-Oak Counter Body */}
            <mesh position={[0, 0.56, 0.20]} castShadow receiveShadow>
              <boxGeometry args={[20.2, 0.84, 1.32]} />
              <meshStandardMaterial color="#c9ac8a" roughness={0.48} />
            </mesh>
            {/* Vertical Architectural Oak Slats ("lam gỗ dọc") across entire bar front */}
            {Array.from({ length: 64 }, (_, si) => (
              <mesh key={`bar-vslat-${si}`} position={[-9.85 + si * 0.31, 0.56, 0.875]}>
                <boxGeometry args={[0.055, 0.80, 0.04]} />
                <meshStandardMaterial color={si % 2 === 0 ? '#a97b4c' : '#8d6238'} roughness={0.52} />
              </mesh>
            ))}
            {/* Dark Charcoal & Brushed Stainless Steel Countertop Deck */}
            <mesh position={[0, 1.01, 0.20]} receiveShadow>
              <boxGeometry args={[20.4, 0.07, 1.46]} />
              <meshStandardMaterial color="#d8e0e8" metalness={0.72} roughness={0.22} />
            </mesh>
            {/* Raised Oak Serving Ledge on Front Edge */}
            <mesh position={[0, 1.05, 0.84]}>
              <boxGeometry args={[20.4, 0.04, 0.18]} />
              <meshStandardMaterial color="#7b4e27" roughness={0.42} />
            </mesh>

            {/* ── CURVED GLASS SNEEZE-GUARD CANOPY + CHROME STANCHIONS + WARM FOOD-WARMER LED BAR (Buffet Zone X = -9.6..+4.2) ── */}
            <mesh position={[-2.7, 1.38, 0.56]} rotation={[-0.22, 0, 0]}>
              <boxGeometry args={[13.8, 0.54, 0.032]} />
              <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.30} roughness={0.08} />
            </mesh>
            <mesh position={[-2.7, 1.62, 0.24]}>
              <boxGeometry args={[13.8, 0.03, 0.68]} />
              <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.26} roughness={0.08} />
            </mesh>
            {/* Integrated Glowing Warm Food-Warmer LED Bar under Sneeze-Guard */}
            <mesh position={[-2.7, 1.59, 0.26]}>
              <boxGeometry args={[13.4, 0.025, 0.05]} />
              <meshStandardMaterial color="#fffbeb" emissive="#fbbf24" emissiveIntensity={2.3} toneMapped={false} />
            </mesh>
            {[-9.4, -6.0, -2.6, 0.8, 4.1].map((sx, si) => (
              <mesh key={`stanchion-${si}`} position={[sx, 1.32, 0.58]}>
                <cylinderGeometry args={[0.022, 0.022, 0.60, 10]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.18} />
              </mesh>
            ))}

            {/* ── DETAILED 3D BUFFET FOOD STATIONS (Chilled Meat/Seafood, Salad/Kimchi, Hot Chafing Dishes, Stacked Plates) ── */}
            {/* Chilled Marble/Ice Bed for Marbled Beef, Pork Belly, Shrimp & Octopus (X = -9.1..-3.6) */}
            <mesh position={[-6.35, 1.06, 0.22]}>
              <boxGeometry args={[5.4, 0.05, 0.72]} />
              <meshStandardMaterial color="#e0f2fe" roughness={0.22} metalness={0.1} />
            </mesh>
            {Array.from({ length: 5 }, (_, mi) => {
              const mx = -8.5 + mi * 1.08;
              const meatColors = ['#991b1b', '#dc2626', '#ea580c', '#f97316', '#e11d48'];
              return (
                <group key={`meat-pan-${mi}`} position={[mx, 1.09, 0.22]}>
                  <mesh>
                    <boxGeometry args={[0.92, 0.055, 0.60]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
                  </mesh>
                  {/* 3D Rolled Wagyu Beef / Pork Belly / Shrimp Rows */}
                  {[-0.26, 0, 0.26].map((rx, ri) => (
                    <mesh key={ri} position={[rx, 0.055, 0]} rotation={[Math.PI / 2, 0, 0]}>
                      <cylinderGeometry args={[0.08, 0.08, 0.44, 10]} />
                      <meshStandardMaterial color={meatColors[mi]} roughness={0.42} />
                    </mesh>
                  ))}
                  {/* Silver serving tongs resting on tray edge */}
                  <mesh position={[0.32, 0.07, 0.22]} rotation={[0.15, 0.4, 0]}>
                    <boxGeometry args={[0.24, 0.015, 0.025]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.15} />
                  </mesh>
                </group>
              );
            })}

            {/* Salad, Lettuce, Kimchi & Dipping Sauce Station (X = -3.1..+0.4) */}
            {Array.from({ length: 4 }, (_, si) => {
              const sx = -2.85 + si * 0.94;
              const vegColors = ['#4d9e38', '#dc2626', '#84cc16', '#f59e0b'];
              return (
                <group key={`veg-bowl-${si}`} position={[sx, 1.09, 0.22]}>
                  <mesh>
                    <cylinderGeometry args={[0.34, 0.26, 0.12, 14]} />
                    <meshStandardMaterial color="#f8fafc" roughness={0.22} />
                  </mesh>
                  <mesh position={[0, 0.045, 0]}>
                    <sphereGeometry args={[0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                    <meshStandardMaterial color={vegColors[si]} roughness={0.55} />
                  </mesh>
                </group>
              );
            })}

            {/* 3 Brushed Stainless Heated Chafing Dishes / Tokbokki & Kimchi Soup Pots (X = +1.0..+3.8) */}
            {[1.25, 2.30, 3.35].map((cx, ci) => (
              <group key={`chafing-${ci}`} position={[cx, 1.09, 0.22]}>
                <mesh position={[0, 0.07, 0]}>
                  <cylinderGeometry args={[0.34, 0.30, 0.16, 16]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.18} />
                </mesh>
                {/* Bubbling hot broth/sauce inside */}
                <mesh position={[0, 0.145, 0]}>
                  <cylinderGeometry args={[0.30, 0.30, 0.02, 16]} />
                  <meshStandardMaterial
                    color={ci === 0 ? '#dc2626' : ci === 1 ? '#d97706' : '#b45309'}
                    emissive={ci === 0 ? '#991b1b' : '#78350f'}
                    emissiveIntensity={0.45}
                  />
                </mesh>
                {/* Open stainless hinged dome lid tilted back */}
                <mesh position={[0, 0.26, -0.24]} rotation={[-0.75, 0, 0]}>
                  <sphereGeometry args={[0.30, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45]} />
                  <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.16} />
                </mesh>
                {/* Soup ladle handle */}
                <mesh position={[0.12, 0.24, 0.08]} rotation={[0.35, 0, -0.25]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.28, 8]} />
                  <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.16} />
                </mesh>
              </group>
            ))}

            {/* Neat Stacked White Ceramic Plates & Chopstick Box beside Buffet (X = +4.65) */}
            <group position={[4.75, 1.05, 0.32]}>
              {[-0.22, 0.22].map((px, pi) => (
                <group key={`plates-${pi}`} position={[px, 0, 0]}>
                  {Array.from({ length: 7 }, (_, li) => (
                    <mesh key={li} position={[0, 0.02 + li * 0.026, 0]}>
                      <cylinderGeometry args={[0.145, 0.12, 0.018, 16]} />
                      <meshStandardMaterial color="#f8fafc" roughness={0.2} />
                    </mesh>
                  ))}
                </group>
              ))}
            </group>

            {/* ── EAST DRINK, 3-TAP DRAFT BEER TOWER & CASHIER POS WING (X = +5.6..+9.8) ── */}
            {/* Brushed Brass 3-Tap Draft Beer Tower + Drip Tray + Frosted Beer Mugs */}
            <group position={[6.55, 1.05, 0.26]}>
              {/* Stainless drip tray */}
              <mesh position={[0, 0.015, 0.18]}>
                <boxGeometry args={[0.74, 0.03, 0.28]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.22} />
              </mesh>
              {/* Twin brass vertical arch columns + crossbar */}
              {[-0.24, 0.24].map((tx, ti) => (
                <mesh key={ti} position={[tx, 0.26, 0]}>
                  <cylinderGeometry args={[0.045, 0.055, 0.50, 14]} />
                  <meshStandardMaterial color="#d4a359" metalness={0.9} roughness={0.18} />
                </mesh>
              ))}
              <mesh position={[0, 0.50, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.048, 0.048, 0.62, 14]} />
                <meshStandardMaterial color="#d4a359" metalness={0.9} roughness={0.18} />
              </mesh>
              {/* 3 Beer Tap Handles */}
              {[-0.18, 0, 0.18].map((hx, hi) => (
                <group key={`tap-${hi}`} position={[hx, 0.50, 0.08]}>
                  <mesh position={[0, 0.07, 0.02]} rotation={[0.25, 0, 0]}>
                    <cylinderGeometry args={[0.018, 0.012, 0.16, 10]} />
                    <meshStandardMaterial color={hi === 1 ? '#dc2626' : '#18181b'} roughness={0.32} />
                  </mesh>
                  <mesh position={[0, -0.04, 0.04]}>
                    <cylinderGeometry args={[0.012, 0.010, 0.07, 8]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.15} />
                  </mesh>
                </group>
              ))}
              {/* 3 Frosted Draft Beer Mugs with White Foam */}
              {[-0.18, 0, 0.18].map((mx, mi) => (
                <group key={`mug-${mi}`} position={[mx, 0.10, 0.18]}>
                  <mesh>
                    <cylinderGeometry args={[0.042, 0.038, 0.14, 12]} />
                    <meshStandardMaterial color="#f59e0b" roughness={0.2} />
                  </mesh>
                  <mesh position={[0, 0.075, 0]}>
                    <cylinderGeometry args={[0.044, 0.042, 0.032, 12]} />
                    <meshStandardMaterial color="#fffbeb" roughness={0.65} />
                  </mesh>
                </group>
              ))}
            </group>

            {/* Cashier POS Touchscreen Monitor, Card Terminal & Menu Stand (X = +8.6) */}
            <group position={[8.65, 1.05, 0.25]}>
              <mesh position={[0, 0.04, 0]}>
                <boxGeometry args={[0.38, 0.08, 0.34]} />
                <meshStandardMaterial color="#18181b" roughness={0.35} />
              </mesh>
              <mesh position={[0, 0.24, -0.04]} rotation={[-0.24, 0, 0]}>
                <boxGeometry args={[0.42, 0.28, 0.035]} />
                <meshStandardMaterial color="#1f2937" roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.24, -0.018]} rotation={[-0.24, 0, 0]}>
                <planeGeometry args={[0.36, 0.22]} />
                <meshStandardMaterial color="#dbeafe" emissive="#60a5fa" emissiveIntensity={0.75} />
              </mesh>
              {/* Receipt printer + wooden menu holder */}
              <mesh position={[0.42, 0.08, 0.08]}>
                <boxGeometry args={[0.16, 0.15, 0.20]} />
                <meshStandardMaterial color="#18181b" roughness={0.4} />
              </mesh>
              <mesh position={[-0.44, 0.16, 0.12]} rotation={[-0.18, 0.2, 0]}>
                <boxGeometry args={[0.24, 0.32, 0.025]} />
                <meshStandardMaterial color="#b91c1c" roughness={0.38} />
              </mesh>
            </group>

            {/* ── BACK-BAR KITCHEN WALL: ILLUMINATED SOJU/SAKE DISPLAY SHELVES + GLASS BEVERAGE FRIDGE (Z = -1.55) ── */}
            <group position={[0, 0, -1.52]}>
              {/* Stainless Kitchen Exhaust Range Hood behind Chef */}
              <mesh position={[-2.4, 2.75, 0.32]}>
                <boxGeometry args={[8.6, 0.65, 0.92]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.24} />
              </mesh>
              {/* Warm Illuminated Liquor / Soju / Sake Display Shelves behind Drink Bar (X = +3.5..+7.6) */}
              {[1.55, 2.15, 2.75].map((sy, si) => (
                <group key={`back-sh-${si}`} position={[5.6, sy, 0.16]}>
                  <mesh>
                    <boxGeometry args={[4.2, 0.05, 0.34]} />
                    <meshStandardMaterial color="#4a2c18" roughness={0.46} />
                  </mesh>
                  <mesh position={[0, -0.032, 0]}>
                    <boxGeometry args={[4.05, 0.018, 0.05]} />
                    <meshStandardMaterial color="#fffbeb" emissive="#fbbf24" emissiveIntensity={2.0} toneMapped={false} />
                  </mesh>
                  {/* Rows of emerald Soju bottles, brown Makgeolli jars & amber whiskey bottles */}
                  {Array.from({ length: 12 }, (_, bi) => (
                    <mesh key={bi} position={[-1.82 + bi * 0.33, 0.14, 0]}>
                      <cylinderGeometry args={[0.036, 0.042, 0.24, 10]} />
                      <meshStandardMaterial
                        color={
                          (bi + si) % 3 === 0
                            ? '#16a34a'
                            : (bi + si) % 3 === 1
                              ? '#b45309'
                              : '#e2e8f0'
                        }
                        roughness={0.18}
                        metalness={0.12}
                      />
                    </mesh>
                  ))}
                </group>
              ))}

              {/* Tall Illuminated Glass-Door Beverage Cooler stocked with Soju, Beer & Soda (X = +9.1) */}
              <group position={[9.05, 0, 0.34]}>
                <mesh position={[0, 1.18, 0]} castShadow>
                  <boxGeometry args={[1.45, 2.36, 0.68]} />
                  <meshStandardMaterial color="#8f99a6" roughness={0.30} metalness={0.72} />
                </mesh>
                {/* Lit interior back panel */}
                <mesh position={[0, 1.18, 0.28]}>
                  <planeGeometry args={[1.28, 1.98]} />
                  <meshStandardMaterial color="#ecfeff" emissive="#bae6fd" emissiveIntensity={0.85} />
                </mesh>
                {[0.55, 0.96, 1.37, 1.78].map((fy, fi) => (
                  <group key={`fr-row-${fi}`} position={[0, fy, 0.22]}>
                    <mesh position={[0, -0.02, 0]}>
                      <boxGeometry args={[1.26, 0.025, 0.36]} />
                      <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.3} />
                    </mesh>
                    {Array.from({ length: 8 }, (_, ci) => (
                      <mesh key={ci} position={[-0.50 + ci * 0.142, 0.09, 0.02]}>
                        <cylinderGeometry args={[0.032, 0.032, 0.18, 8]} />
                        <meshStandardMaterial
                          color={fi === 0 ? '#dc2626' : fi === 1 ? '#16a34a' : fi === 2 ? '#f59e0b' : '#2563eb'}
                          roughness={0.22}
                        />
                      </mesh>
                    ))}
                  </group>
                ))}
                {/* Glass cooler door */}
                <mesh position={[0, 1.18, 0.35]}>
                  <boxGeometry args={[1.34, 2.04, 0.025]} />
                  <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.25} roughness={0.06} />
                </mesh>
              </group>
            </group>
          </group>

          {/* ── WEST ICE CREAM FREEZER CHEST + DRINK DISPENSER STATION (matching Photo 1) ── */}
          <group position={[-45.65, 0, -45.7]} rotation={[0, Math.PI / 2, 0]}>
            <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.15, 0.88, 0.86]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.42, 0.44]}>
              <planeGeometry args={[2.06, 0.78]} />
              <meshStandardMaterial map={freezerTex} roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.90, 0.02]} rotation={[0.08, 0, 0]}>
              <boxGeometry args={[2.08, 0.05, 0.82]} />
              <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.44} roughness={0.08} />
            </mesh>
            {[-0.65, -0.22, 0.22, 0.65].map((ix, ii) => (
              <mesh key={`ice-${ii}`} position={[ix, 0.82, 0]}>
                <boxGeometry args={[0.34, 0.12, 0.56]} />
                <meshStandardMaterial color={['#fef3c7', '#f9a8d4', '#86efac', '#93c5fd'][ii]} roughness={0.5} />
              </mesh>
            ))}
          </group>

          {/* Drink & Slushy Dispenser Counter beside Ice Cream Freezer */}
          <group position={[-42.7, 0, -47.25]}>
            <mesh position={[0, 0.49, 0]} castShadow>
              <boxGeometry args={[3.4, 0.98, 1.05]} />
              <meshStandardMaterial color="#ccb395" roughness={0.5} />
            </mesh>
            <mesh position={[0, 1.0, 0]}>
              <boxGeometry args={[3.48, 0.06, 1.12]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.24} />
            </mesh>
            {[-0.9, -0.45].map((dx, di) => (
              <group key={`disp-${di}`} position={[dx, 1.28, 0]}>
                <mesh position={[0, -0.18, 0]}>
                  <boxGeometry args={[0.34, 0.16, 0.36]} />
                  <meshStandardMaterial color="#1d4ed8" roughness={0.32} />
                </mesh>
                <mesh position={[0, 0.12, 0]}>
                  <boxGeometry args={[0.30, 0.44, 0.30]} />
                  <meshPhysicalMaterial color={di === 0 ? '#fb923c' : '#facc15'} transparent opacity={0.82} roughness={0.14} />
                </mesh>
                <mesh position={[0, 0.36, 0]}>
                  <boxGeometry args={[0.34, 0.05, 0.34]} />
                  <meshStandardMaterial color="#1e40af" roughness={0.35} />
                </mesh>
              </group>
            ))}
            <mesh position={[0.75, 1.30, 0]} castShadow>
              <boxGeometry args={[1.15, 0.56, 0.46]} />
              <meshStandardMaterial color="#18181b" roughness={0.42} />
            </mesh>
          </group>
          </group>

          {/* ── 4 SUMO-YAKINIKU SEMI-PRIVATE SHOJI BOOTHS (Row A, Z = -42.75) ── */}
          {shojiBooths.map((table) => (
            <group key={table.id} position={[table.worldX, 0, table.worldZ]}>
              {/* Telescoping Ceiling Exhaust Hood dropping right over center grill/hotpot + Warm Booth Lamps */}
              <BbqCeilingExhaustHood isBooth />
              <BbqTablePendantLights isBooth />

              {/* North solid wainscoting + warm shoji wall panels behind booth (widened East for 1.24m walk-in aisle!) */}
              <mesh position={[0.45, 0.62, -1.48]} castShadow>
                <boxGeometry args={[3.86, 1.24, 0.12]} />
                <meshStandardMaterial color="#524a44" roughness={0.78} />
              </mesh>
              <mesh position={[0.45, 1.85, -1.48]}>
                <boxGeometry args={[3.78, 1.24, 0.09]} />
                <meshStandardMaterial color="#f2e6cf" emissive="#fef3c7" emissiveIntensity={0.32} roughness={0.62} />
              </mesh>
              {/* Glowing White Shoji-Grid Upper Transom Window */}
              <mesh position={[0.45, 2.95, -1.46]}>
                <boxGeometry args={[3.84, 0.80, 0.08]} />
                <meshStandardMaterial color="#fffbeb" emissive="#fef9c3" emissiveIntensity={0.95} roughness={0.4} />
              </mesh>
              <mesh position={[0.45, 2.95, 1.50]}>
                <boxGeometry args={[3.84, 0.72, 0.08]} />
                <meshStandardMaterial color="#fffbeb" emissive="#fef9c3" emissiveIntensity={0.9} roughness={0.4} />
              </mesh>
              {/* Dark Walnut Perimeter Posts & Side Dividers (West = -1.48, East = +2.38 -> 1.24m clear interior walk-in aisle!) */}
              {([-1.48, 2.38] as const).map((px, pi) => (
                <group key={pi}>
                  <mesh position={[px, 1.72, -1.46]} castShadow>
                    <boxGeometry args={[0.11, 3.44, 0.12]} />
                    <meshStandardMaterial color="#3c2314" roughness={0.48} />
                  </mesh>
                  <mesh position={[px, 1.72, 1.50]} castShadow>
                    <boxGeometry args={[0.11, 3.44, 0.12]} />
                    <meshStandardMaterial color="#3c2314" roughness={0.48} />
                  </mesh>
                  <mesh position={[px, 1.45, 0.02]}>
                    <boxGeometry args={[0.07, 2.9, 2.94]} />
                    <meshStandardMaterial color="#4a2b18" roughness={0.54} />
                  </mesh>
                </group>
              ))}
              {/* Horizontal walnut header & mid-transom beams on booth front */}
              <mesh position={[0.45, 3.35, 1.50]}>
                <boxGeometry args={[3.96, 0.12, 0.13]} />
                <meshStandardMaterial color="#3c2314" roughness={0.48} />
              </mesh>
              <mesh position={[0.45, 2.58, 1.50]}>
                <boxGeometry args={[3.96, 0.10, 0.13]} />
                <meshStandardMaterial color="#3c2314" roughness={0.48} />
              </mesh>
              {/* Vertical Wooden Slatted Sliding Screen Door on Left side of front (leaving wide 2.48m open entrance on Right!) */}
              <group position={[-0.82, 1.28, 1.50]}>
                <mesh position={[0, 1.22, 0]}>
                  <boxGeometry args={[1.24, 0.07, 0.07]} />
                  <meshStandardMaterial color="#3c2314" roughness={0.46} />
                </mesh>
                <mesh position={[0, -1.22, 0]}>
                  <boxGeometry args={[1.24, 0.07, 0.07]} />
                  <meshStandardMaterial color="#3c2314" roughness={0.46} />
                </mesh>
                {Array.from({ length: 8 }, (_, si) => (
                  <mesh key={si} position={[-0.54 + si * 0.155, 0, 0]}>
                    <boxGeometry args={[0.032, 2.42, 0.045]} />
                    <meshStandardMaterial color="#4a2a16" roughness={0.48} />
                  </mesh>
                ))}
              </group>
              {/* Patterned Japanese Noren Curtain hanging high over wide open right entrance */}
              <group position={[1.12, 2.26, 1.50]}>
                {([-0.72, -0.24, 0.24, 0.72] as const).map((nx, ni) => (
                  <mesh key={ni} position={[nx, 0, 0]}>
                    <boxGeometry args={[0.42, 0.54, 0.022]} />
                    <meshStandardMaterial map={norenTex} roughness={0.82} />
                  </mesh>
                ))}
              </group>

              {/* Dark Espresso Table + Heavy Metallic-Grey Exhaust Pedestal */}
              <mesh position={[0, table.tabletopY - 0.035, 0]} castShadow receiveShadow>
                <boxGeometry args={[table.tableWidth, 0.07, table.tableDepth]} />
                <meshStandardMaterial color="#3a2419" roughness={0.34} metalness={0.08} />
              </mesh>
              <mesh position={[0, 0.36, 0]} castShadow>
                <boxGeometry args={[1.38, 0.72, 0.58]} />
                <meshStandardMaterial color="#8f99a6" roughness={0.32} metalness={0.74} />
              </mesh>

              {/* Twin Terracotta-Orange Tufted Leather Booth Sofas with softly rounded cushions & backrests */}
              {([-0.88, 0.88] as const).map((sz, si) => (
                <group
                  key={`sofa-${si}`}
                  name={`bbq-sofa-${si}`}
                  userData={{ occlusionExempt: true }}
                  position={[0, 0, sz]}
                >
                  <mesh position={[0, 0.17, 0]} castShadow>
                    <boxGeometry args={[2.16, 0.34, 0.52]} />
                    <meshStandardMaterial color="#4a2b18" roughness={0.52} />
                  </mesh>
                  <mesh position={[0, 0.04, sz > 0 ? -0.265 : 0.265]}>
                    <boxGeometry args={[2.14, 0.08, 0.02]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.24} />
                  </mesh>
                  <mesh geometry={roundedGeos.sofaSeat} position={[0, 0.395, 0]} castShadow receiveShadow>
                    <meshStandardMaterial color="#e05226" roughness={0.44} />
                  </mesh>
                  <mesh geometry={roundedGeos.sofaBack} position={[0, 0.78, sz > 0 ? 0.23 : -0.23]} castShadow>
                    <meshStandardMaterial color="#d8491e" roughness={0.46} />
                  </mesh>
                </group>
              ))}
            </group>
          ))}

          {/* ── 8 GOGI OPEN OAK DINING HALL TABLES (Rows B & C, Z = -38.75 & Z = -35.20) ── */}
          {openOakTables.map((table) => (
            <group key={table.id} position={[table.worldX, 0, table.worldZ]}>
              {/* Telescoping Ceiling Exhaust Hood descending right down over the center grill/hotpot + Warm Pendant Lamps */}
              <BbqCeilingExhaustHood isBooth={false} />
              <BbqTablePendantLights isBooth={false} />

              {/* Light Warm Oak Wood Laminate Tabletop */}
              <mesh position={[0, table.tabletopY - 0.035, 0]} castShadow receiveShadow>
                <boxGeometry args={[table.tableWidth, 0.07, table.tableDepth]} />
                <meshStandardMaterial color="#c9a57b" roughness={0.42} />
              </mesh>
              {/* Metallic-Gray Industrial Smoke-Exhaust Pedestal Base */}
              <mesh position={[0, 0.36, 0]} castShadow>
                <boxGeometry args={[1.50, 0.72, 0.56]} />
                <meshStandardMaterial color="#8f99a6" roughness={0.32} metalness={0.74} />
              </mesh>
              <mesh position={[0, 0.03, 0]}>
                <boxGeometry args={[1.64, 0.06, 0.68]} />
                <meshStandardMaterial color="#7e8896" roughness={0.34} metalness={0.78} />
              </mesh>
              <mesh position={[0.76, 0.56, 0]}>
                <boxGeometry args={[0.02, 0.08, 0.28]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
              </mesh>

              {/* 4 Cognac-Brown Ribbed Leather Chairs with softly rounded seat & backrest corners */}
              {([-0.84, 0.84] as const).map((cz, ci) =>
                ([-0.52, 0.52] as const).map((cx, cxi) => (
                  <group
                    key={`chair-${ci}-${cxi}`}
                    name={`bbq-chair-${ci}-${cxi}`}
                    userData={{ occlusionExempt: true }}
                    position={[cx, 0, cz]}
                    rotation={[0, cz > 0 ? Math.PI : 0, 0]}
                  >
                    {([-0.19, 0.19] as const).map((lx, lxi) =>
                      ([-0.18, 0.18] as const).map((lz, lzi) => (
                        <mesh key={`${lxi}-${lzi}`} position={[lx, 0.21, lz]}>
                          <cylinderGeometry args={[0.016, 0.014, 0.42, 8]} />
                          <meshStandardMaterial color="#949eab" metalness={0.78} roughness={0.28} />
                        </mesh>
                      ))
                    )}
                    <mesh geometry={roundedGeos.chairSeat} position={[0, 0.412, 0]} castShadow receiveShadow>
                      <meshStandardMaterial color="#8f5129" roughness={0.40} metalness={0.04} />
                    </mesh>
                    {([-0.17, 0.17] as const).map((sx, sxi) => (
                      <mesh key={`st-${sxi}`} position={[sx, 0.54, -0.195]}>
                        <cylinderGeometry args={[0.014, 0.015, 0.28, 8]} />
                        <meshStandardMaterial color="#949eab" metalness={0.78} roughness={0.28} />
                      </mesh>
                    ))}
                    <mesh geometry={roundedGeos.chairBack} position={[0, 0.67, -0.21]} castShadow>
                      <meshStandardMaterial color="#844923" roughness={0.42} metalness={0.04} />
                    </mesh>
                  </group>
                ))
              )}
            </group>
          ))}
        </group>
      }
      nearDetail={
        <group>
          {/* Live Sizzling Grills + Blender-Detailed Food Spreads on ALL 12 Tables */}
          {BBQ_TABLES.map((table) => (
            <group key={`spread-${table.id}-${bbqTableVersion}`} position={[table.worldX, 0, table.worldZ]}>
              <LiveSunkenCharcoalGrill
                tableId={table.id}
                y={table.tabletopY}
                grateTex={grateTex}
              />
              <BbqTableFoodSpread
                table={table}
                stolenCount={liveBbqState.stolenCountByTable[table.id] ?? 0}
                extraCount={liveBbqState.extraDishesByTable[table.id] ?? 0}
              />
            </group>
          ))}

          {/* Player's Cosmic Orange iPhone 17 Pro placed flat face-up on the BBQ table ONLY while actively eating/drinking/grilling! */}
          {activePlayerSeat && activePlayerTable && (
            <group
              name="bbq-tabletop-iphone18"
              position={[
                activePlayerSeat.worldX + (activePlayerSeat.side === 'north' ? -0.25 : 0.25),
                activePlayerTable.tabletopY + 0.0055,
                activePlayerTable.worldZ + (activePlayerSeat.side === 'north' ? -0.35 : 0.35)
              ]}
              rotation={[0, activePlayerSeat.facingYaw + 0.14, 0]}
            >
              <BbqTabletopPhoneMeshes />
              {/* Chilled BBQ Drink Glass resting on table (hides smoothly when player lifts it in right hand!) */}
              <BbqTabletopDrinkGlass offsetX={0.13} />
            </group>
          )}

          {/* 15 Seated Dining Customer NPCs (can be robbed of food OR fought & chased away!) */}
          {BBQ_SEATS.filter((s) => s.initiallyOccupiedByNpc).map((seat) => {
            const table = BBQ_TABLES.find((t) => t.id === seat.tableId);
            if (!table) return null;
            return <BbqDiningCustomerNpc key={seat.id} seat={seat} table={table} />;
          })}

          {/* Bar/Buffet Chef, Bartender, 2 Patrolling Waiters & 3 Buffet Customers */}
          <BbqWaiterAndBarNpcs />
        </group>
      }
    />
  );
}
