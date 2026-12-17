import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import {
  ATM_BAY_SPECS,
  findNearestFloorBill,
  getVnd500kTexture,
  liveAtmSystem,
  subscribeAtmSystem,
  type AtmBayRuntimeState,
  type AtmFloorCashNote
} from './atmState';
import { livePlayerTransform } from './characterRefinement';
import { useGameStore } from '../store/useGameStore';

type AtmBankKind = 'vietinbank' | 'vietcombank' | 'techcombank';

function createScreenCrackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Impact spiderweb cracks
  const cx = 136;
  const cy = 122;
  ctx.strokeStyle = 'rgba(18, 22, 28, 0.92)';
  ctx.lineWidth = 3.2;
  const rays = [
    [-110, -82], [-72, -108], [26, -116], [105, -74],
    [116, 18], [88, 108], [-16, 118], [-108, 72], [-118, -8]
  ];
  rays.forEach(([dx, dy], i) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const mx = cx + dx * 0.48 + (i % 2 === 0 ? 12 : -10);
    const my = cy + dy * 0.48 + (i % 2 === 0 ? -9 : 11);
    ctx.lineTo(mx, my);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
  });

  // Concentric glass fracture rings + specular edge highlight
  ctx.strokeStyle = 'rgba(235, 245, 255, 0.78)';
  ctx.lineWidth = 1.6;
  [24, 52, 84].forEach((r) => {
    ctx.beginPath();
    for (let a = 0; a <= 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const rr = r + ((a * 17) % 9) - 4;
      const x = cx + Math.cos(ang) * rr;
      const y = cy + Math.sin(ang) * rr;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });

  // Dark shattered impact center
  ctx.fillStyle = 'rgba(10, 14, 20, 0.85)';
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function AtmDispensedCashStack({
  billCount,
  dispensedAt,
  noteTex
}: {
  billCount: number;
  dispensedAt: number;
  noteTex: THREE.Texture;
}) {
  const stackRef = useRef<THREE.Group>(null);
  const visibleBills = Math.max(1, Math.min(16, billCount));

  useFrame(() => {
    const g = stackRef.current;
    if (!g) return;
    const elapsed = Math.max(0, performance.now() * 0.001 - dispensedAt);
    const t = Math.min(1, elapsed / 0.42);
    const ease = 1 - Math.pow(1 - t, 3);
    // Slides cleanly out of the dispenser slot onto the front ATM ledge
    g.position.z = 0.25 + ease * 0.14;
  });

  return (
    <group ref={stackRef} position={[0, 0.935, 0.39]}>
      {Array.from({ length: visibleBills }).map((_, i) => (
        <mesh
          key={`dispensed-bill-${i}`}
          position={[
            (i % 2 === 0 ? 1 : -1) * 0.0018 * (i % 3),
            i * 0.0022,
            (i % 3) * 0.0025
          ]}
          rotation={[0.04, (i - visibleBills * 0.5) * 0.012, 0]}
          castShadow
        >
          <boxGeometry args={[0.162, 0.0016, 0.072]} />
          <meshStandardMaterial
            map={noteTex}
            color="#eefbff"
            roughness={0.3}
            metalness={0.08}
          />
        </mesh>
      ))}
    </group>
  );
}

function AtmDamageSmokeAndSparks({ bayState }: { bayState: AtmBayRuntimeState }) {
  const smokeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const sparkRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (bayState.damageLevel >= 2) {
      for (let i = 0; i < 6; i++) {
        const m = smokeRefs.current[i];
        if (!m) continue;
        const phase = (t * 0.65 + i * 0.17) % 1;
        m.position.set(
          Math.sin(t * 2.1 + i * 1.4) * 0.16 * phase,
          1.08 + phase * 1.32,
          0.26 + phase * 0.22
        );
        const sc = 0.45 + phase * 1.15;
        m.scale.setScalar(sc);
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.opacity = Math.sin(phase * Math.PI) * (bayState.damageLevel >= 3 ? 0.64 : 0.48);
      }
    }

    const sinceKick = performance.now() * 0.001 - bayState.lastKickTime;
    const sparksActive = sinceKick >= 0 && sinceKick < 0.75;
    for (let i = 0; i < 8; i++) {
      const s = sparkRefs.current[i];
      if (!s) continue;
      s.visible = sparksActive;
      if (sparksActive) {
        const p = sinceKick / 0.75;
        const ang = (i / 8) * Math.PI * 2 + bayState.lastKickTime;
        s.position.set(
          Math.cos(ang) * (0.08 + p * 0.48),
          1.05 + Math.sin(ang) * 0.24 * p - p * p * 0.65,
          0.32 + p * 0.55
        );
        s.scale.setScalar(Math.max(0.01, 1 - p));
      }
    }
  });

  return (
    <group>
      {bayState.damageLevel >= 2 &&
        Array.from({ length: 6 }).map((_, i) => (
          <mesh
            key={`atm-smoke-${i}`}
            ref={(el) => {
              smokeRefs.current[i] = el;
            }}
            position={[0, 1.15, 0.3]}
          >
            <dodecahedronGeometry args={[0.14, 0]} />
            <meshStandardMaterial
              color={i % 2 === 0 ? '#2b3038' : '#4a525e'}
              transparent
              opacity={0.45}
              roughness={0.95}
              depthWrite={false}
            />
          </mesh>
        ))}
      {Array.from({ length: 8 }).map((_, i) => (
        <mesh
          key={`atm-spark-${i}`}
          ref={(el) => {
            sparkRefs.current[i] = el;
          }}
          visible={false}
        >
          <octahedronGeometry args={[0.022, 0]} />
          <meshStandardMaterial
            color="#ffdd66"
            emissive="#ff8800"
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function AtmFloorCashBillMesh({
  bill,
  noteTex
}: {
  bill: AtmFloorCashNote;
  noteTex: THREE.Texture;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const elapsed = Math.max(0, performance.now() * 0.001 - bill.spawnTime);
    if (elapsed < 0.65) {
      const p = elapsed / 0.65;
      const arcY = 0.016 + (1 - p) * (1 - p) * 0.62 + Math.sin(p * Math.PI) * 0.24;
      const startX = ATM_BAY_SPECS[bill.bayIndex]?.localX ?? bill.localX;
      m.position.set(
        THREE.MathUtils.lerp(startX, bill.localX, p),
        arcY,
        THREE.MathUtils.lerp(0.66, bill.localZ, p)
      );
      m.rotation.set(
        (1 - p) * 0.7,
        bill.rotY + (1 - p) * 2.2,
        bill.tiltZ
      );
    } else {
      m.position.set(bill.localX, 0.015, bill.localZ);
      m.rotation.set(0, bill.rotY, bill.tiltZ);
    }
  });

  return (
    <mesh
      ref={ref}
      position={[bill.localX, 0.015, bill.localZ]}
      rotation={[0, bill.rotY, bill.tiltZ]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[0.19, 0.0028, 0.084]} />
      <meshStandardMaterial
        map={noteTex}
        color="#f2fdff"
        roughness={0.28}
        metalness={0.08}
      />
    </mesh>
  );
}

function AtmAlarmBeacon({ active }: { active: boolean }) {
  const redRef = useRef<THREE.MeshStandardMaterial>(null);
  const blueRef = useRef<THREE.MeshStandardMaterial>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame(({ clock }) => {
    if (!active) return;
    const pulse = Math.sin(clock.getElapsedTime() * 14);
    const isRed = pulse >= 0;
    if (redRef.current) redRef.current.emissiveIntensity = isRed ? 3.2 : 0.2;
    if (blueRef.current) blueRef.current.emissiveIntensity = !isRed ? 3.2 : 0.2;
    if (lightRef.current) {
      lightRef.current.color.set(isRed ? '#ff2030' : '#2488ff');
      lightRef.current.intensity = 3.2;
    }
  });

  return (
    <group position={[-1.38, 2.98, 0.96]}>
      <mesh position={[0, 0, -0.04]}>
        <boxGeometry args={[0.56, 0.11, 0.1]} />
        <meshStandardMaterial color="#181c24" roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh position={[-0.14, 0, 0.02]}>
        <cylinderGeometry args={[0.052, 0.058, 0.1, 14]} />
        <meshStandardMaterial
          ref={redRef}
          color="#ff2b3a"
          emissive="#ff1424"
          emissiveIntensity={active ? 2.4 : 0.08}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0.14, 0, 0.02]}>
        <cylinderGeometry args={[0.052, 0.058, 0.1, 14]} />
        <meshStandardMaterial
          ref={blueRef}
          color="#2488ff"
          emissive="#1a75ff"
          emissiveIntensity={active ? 2.4 : 0.08}
          toneMapped={false}
        />
      </mesh>
      {active && (
        <pointLight
          ref={lightRef}
          position={[0, -0.1, 0.45]}
          color="#ff2030"
          intensity={3.0}
          distance={12}
          decay={2}
        />
      )}
    </group>
  );
}

function createBankHeaderTexture(kind: AtmBankKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'vietinbank') {
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#00569b');
    grad.addColorStop(0.62, '#006bb8');
    grad.addColorStop(1, '#c81c36');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);

    // Subtle red swoop divider
    ctx.fillStyle = '#d31f3c';
    ctx.beginPath();
    ctx.moveTo(355, 0);
    ctx.lineTo(512, 0);
    ctx.lineTo(512, 128);
    ctx.lineTo(318, 128);
    ctx.closePath();
    ctx.fill();

    // VietinBank emblem coin icon
    ctx.fillStyle = '#e62c47';
    ctx.beginPath();
    ctx.arc(236, 48, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#00569b';
    ctx.fillRect(230, 42, 12, 12);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('VietinBank', 22, 74);

    ctx.font = '900 46px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATM', 432, 72);
  } else if (kind === 'vietcombank') {
    const grad = ctx.createLinearGradient(0, 0, 512, 128);
    grad.addColorStop(0, '#00563b');
    grad.addColorStop(0.65, '#006a48');
    grad.addColorStop(1, '#004932');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);

    // Vietcombank signature white heart-leaf emblem on right
    ctx.fillStyle = '#7cd162';
    ctx.beginPath();
    ctx.moveTo(432, 86);
    ctx.bezierCurveTo(395, 58, 405, 22, 434, 42);
    ctx.bezierCurveTo(462, 22, 474, 58, 432, 86);
    ctx.fill();
    ctx.fillStyle = '#00563b';
    ctx.beginPath();
    ctx.arc(432, 54, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('Vietcombank', 28, 70);
  } else {
    ctx.fillStyle = '#f8f9fb';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#d4d9e2';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 124);

    ctx.fillStyle = '#14171c';
    ctx.font = '900 44px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('TECHCOMBANK', 20, 68);

    // Twin interlocking crimson Techcombank diamonds
    const drawDiamond = (cx: number, cy: number, r: number) => {
      ctx.fillStyle = '#dc1921';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8f9fb';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.44);
      ctx.lineTo(cx + r * 0.44, cy);
      ctx.lineTo(cx, cy + r * 0.44);
      ctx.lineTo(cx - r * 0.44, cy);
      ctx.closePath();
      ctx.fill();
    };
    drawDiamond(416, 66, 26);
    drawDiamond(462, 66, 26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createAtmScreenTexture(kind: AtmBankKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'techcombank') {
    const bg = ctx.createLinearGradient(0, 0, 256, 192);
    bg.addColorStop(0, '#c4161c');
    bg.addColorStop(1, '#7a0a10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TECHCOMBANK', 128, 48);
    ctx.fillStyle = '#ffe5c2';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('RÚT / NỘP TIỀN 24/7', 128, 92);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(38, 122, 180, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('CHẠM ĐỂ GIAO DỊCH', 128, 148);
  } else {
    const bg = ctx.createLinearGradient(0, 0, 256, 192);
    bg.addColorStop(0, kind === 'vietinbank' ? '#073c7a' : '#064730');
    bg.addColorStop(1, '#091829');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(kind === 'vietinbank' ? 'VietinBank ATM' : 'Vietcombank ATM', 128, 52);
    ctx.fillStyle = '#a8dcff';
    ctx.font = '600 16px sans-serif';
    ctx.fillText('XIN MỜI ĐƯA THẺ VÀO', 128, 102);
    ctx.strokeStyle = '#6ad4ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 128, 192, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px sans-serif';
    ctx.fillText('NAPAS · VISA · MASTER', 128, 150);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAeonRewardsPosterTexture(variant: 1 | 2): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 896;
  const ctx = canvas.getContext('2d')!;

  if (variant === 1) {
    // Magenta-pink AEONMALL Rewards "Khách Hàng Thân Thiết" poster matching reference photo!
    const bg = ctx.createLinearGradient(0, 0, 0, 896);
    bg.addColorStop(0, '#e33b98');
    bg.addColorStop(0.55, '#c81c7d');
    bg.addColorStop(1, '#84126a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 896);

    // Top AEON MALL badge pill
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(160, 26, 192, 40);
    ctx.fillStyle = '#a21872';
    ctx.font = '800 22px "Inter", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AEON MALL', 256, 46);

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px "Inter", Arial, sans-serif';
    ctx.fillText('Khách Hàng Thân Thiết', 256, 118);
    ctx.fillStyle = '#ffe568';
    ctx.font = '900 32px "Inter", Arial, sans-serif';
    ctx.fillText('AEONMALL VIỆT NAM', 256, 162);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(92, 192, 328, 36);
    ctx.fillStyle = '#c11775';
    ctx.font = '800 18px "Inter", Arial, sans-serif';
    ctx.fillText('AEONMALL VIETNAM REWARDS', 256, 210);

    // 4 Reward Tier Cards matching the reference poster layout
    const tiers = [
      { x: 34, y: 266, n: '3', t: 'VOUCHER 50K' },
      { x: 264, y: 266, n: '8', t: 'VOUCHER 100K' },
      { x: 34, y: 406, n: '12', t: 'VÉ PHIM CGV' },
      { x: 264, y: 406, n: '18', t: 'QUÀ VIP AEON' }
    ];
    for (const c of tiers) {
      ctx.fillStyle = '#fff5fb';
      ctx.fillRect(c.x, c.y, 214, 116);
      ctx.strokeStyle = '#ff98cf';
      ctx.lineWidth = 4;
      ctx.strokeRect(c.x, c.y, 214, 116);
      ctx.fillStyle = '#d1177d';
      ctx.font = '900 44px "Inter", Arial, sans-serif';
      ctx.fillText(c.n, c.x + 54, c.y + 56);
      ctx.fillStyle = '#4f1244';
      ctx.font = '700 16px "Inter", Arial, sans-serif';
      ctx.fillText(c.t, c.x + 138, c.y + 58);
      ctx.fillStyle = '#8b246a';
      ctx.font = '600 13px "Inter", Arial, sans-serif';
      ctx.fillText('Lượt tích xu / tháng', c.x + 107, c.y + 96);
    }

    // Lower Birthday / CGV Voucher white card
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(36, 562, 440, 212);
    ctx.fillStyle = '#c81c7d';
    ctx.font = '800 22px "Inter", Arial, sans-serif';
    ctx.fillText('TÍCH ĐIỂM TƯNG BỪNG - ĂN MỪNG SINH NHẬT', 256, 600);
    ctx.fillStyle = '#f28b1d';
    ctx.font = '900 44px "Inter", Arial, sans-serif';
    ctx.fillText('NGÀY 5 hoặc 20', 256, 658);
    ctx.fillStyle = '#991566';
    ctx.font = '800 24px "Inter", Arial, sans-serif';
    ctx.fillText('NHẬN NGAY 1 VÉ XEM PHIM CGV', 256, 718);

    // QR Code Footer
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(102, 796, 62, 62);
    ctx.fillRect(348, 796, 62, 62);
    ctx.fillStyle = '#1b1422';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(110 + i * 12, 804 + (i % 2) * 18, 10, 10);
      ctx.fillRect(356 + i * 12, 804 + ((i + 1) % 2) * 18, 10, 10);
    }
    ctx.fillStyle = '#ffdff2';
    ctx.font = '700 17px "Inter", Arial, sans-serif';
    ctx.fillText('TẢI APP AEONMALL VIETNAM', 256, 828);
  } else {
    // Vibrant Magenta-Red "MUA SẮM TÍCH XU · BỘI THU QUÀ TẶNG" Poster matching reference photo right bay!
    const bg = ctx.createRadialGradient(256, 360, 40, 256, 448, 520);
    bg.addColorStop(0, '#ff3392');
    bg.addColorStop(0.55, '#d6146f');
    bg.addColorStop(1, '#8c0d4d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 896);

    // Top AEON MALL header badge
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(142, 32, 228, 48);
    ctx.fillStyle = '#a21872';
    ctx.font = '900 26px "Inter", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AEON MALL', 256, 56);

    // Bold yellow-white headline
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px "Inter", Arial, sans-serif';
    ctx.fillText('MUA SẮM', 142, 138);
    ctx.fillStyle = '#ffe55c';
    ctx.fillText('TÍCH XU', 368, 138);

    ctx.fillStyle = '#ffe55c';
    ctx.font = '900 44px "Inter", Arial, sans-serif';
    ctx.fillText('BỘI THU', 140, 194);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('QUÀ TẶNG', 368, 194);

    // App download banner + QR box
    ctx.fillStyle = '#ffe5f4';
    ctx.font = '700 18px "Inter", Arial, sans-serif';
    ctx.fillText('Quét ngay QR CODE để tải app AEON MALL', 256, 254);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(326, 276, 78, 78);
    ctx.fillStyle = '#18141f';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if ((r + c) % 2 === 0) ctx.fillRect(334 + c * 16, 284 + r * 16, 12, 12);
      }
    }
    ctx.fillStyle = '#161820';
    ctx.fillRect(92, 288, 210, 26);
    ctx.fillRect(92, 322, 210, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px "Inter", Arial, sans-serif';
    ctx.fillText('Google Play  ·  App Store', 197, 302);
    ctx.fillText('TÍCH XU ĐỔI VOUCHER', 197, 336);

    // Smartphone mockup card in center
    ctx.fillStyle = '#1e212a';
    ctx.fillRect(156, 388, 200, 356);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(168, 404, 176, 324);
    ctx.fillStyle = '#d41a77';
    ctx.fillRect(182, 422, 148, 54);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px "Inter", Arial, sans-serif';
    ctx.fillText('AEON REWARDS', 256, 450);

    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ffe5f2' : '#fff4d6';
      ctx.fillRect(182, 492 + i * 54, 148, 42);
      ctx.fillStyle = '#99145a';
      ctx.font = '700 14px "Inter", Arial, sans-serif';
      ctx.fillText(['ĐỔI QUÀ HOT', 'VOUCHER 100K', 'XU SINH NHẬT', 'ƯU ĐÃI VIP'][i], 256, 514 + i * 54);
    }

    // Floating gold coins around smartphone
    const coins = [
      [78, 490, 24],
      [428, 454, 28],
      [96, 676, 22],
      [422, 628, 26],
      [444, 780, 20]
    ];
    for (const [cx, cy, r] of coins) {
      ctx.fillStyle = '#ffcf48';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff0a8';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px "Inter", Arial, sans-serif';
    ctx.fillText('ĐỔI QUÀ KHÔNG GIỚI HẠN!', 256, 818);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Curved pale-oak base + frosted curved glass privacy divider fin matching the AEON MALL ATM Cash Corner photo.
 */
function buildAtmDividerGeometries() {
  // Lower curved pale-oak wooden privacy fin
  const woodShape = new THREE.Shape();
  woodShape.moveTo(0, 0);
  woodShape.lineTo(0.84, 0);
  woodShape.quadraticCurveTo(0.96, 0.44, 0.90, 0.96);
  woodShape.lineTo(0, 0.88);
  woodShape.closePath();

  const woodGeo = new THREE.ExtrudeGeometry(woodShape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 16
  });
  woodGeo.translate(0, 0, -0.024);
  woodGeo.rotateY(-Math.PI / 2);

  // Upper sweeping frosted glass privacy wing rising gracefully from the wood base
  const glassShape = new THREE.Shape();
  glassShape.moveTo(0, 0.86);
  glassShape.lineTo(0.88, 0.94);
  glassShape.quadraticCurveTo(0.82, 1.62, 0.50, 2.08);
  glassShape.quadraticCurveTo(0.22, 2.22, 0, 2.18);
  glassShape.closePath();

  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: 0.016,
    bevelEnabled: false,
    curveSegments: 18
  });
  glassGeo.translate(0, 0, -0.008);
  glassGeo.rotateY(-Math.PI / 2);

  return { woodGeo, glassGeo };
}

/**
 * Authentic AEON MALL "ATM CASH CORNER" installation positioned on the Right side of the Main Entrance:
 * - Upper fluted pale-oak slat bulkhead with brushed-silver 3D "ATM CASH CORNER" lettering
 * - Charcoal architectural portal frame
 * - 5 Bank ATM bays: 2× VietinBank (Blue), 2× Vietcombank (Emerald Green), 1× Techcombank (Signature Red)
 * - 2 AEON MALL Rewards promotional poster bays on the right
 * - Curved wood + frosted glass privacy dividers & ceiling dome security cameras
 */
export function AtmCashCorner({
  env,
  position = [11.4, 0, -20.12]
}: {
  env: THREE.Texture;
  position?: [number, number, number];
}) {
  const atmAlarmActive = useGameStore((s) => s.atmAlarmActive);
  const [, setAtmVersion] = useState(0);

  useEffect(() => {
    return subscribeAtmSystem(() => {
      setAtmVersion(liveAtmSystem.version);
    });
  }, []);

  const textures = useMemo(() => {
    return {
      vietinHeader: createBankHeaderTexture('vietinbank'),
      vcbHeader: createBankHeaderTexture('vietcombank'),
      tcbHeader: createBankHeaderTexture('techcombank'),
      vietinScreen: createAtmScreenTexture('vietinbank'),
      vcbScreen: createAtmScreenTexture('vietcombank'),
      tcbScreen: createAtmScreenTexture('techcombank'),
      poster1: createAeonRewardsPosterTexture(1),
      poster2: createAeonRewardsPosterTexture(2),
      crackOverlay: createScreenCrackTexture()
    };
  }, []);

  const vnd500kTex = useMemo(() => getVnd500kTexture(), []);
  const dividerGeos = useMemo(buildAtmDividerGeometries, []);

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((t) => t.dispose());
      dividerGeos.woodGeo.dispose();
      dividerGeos.glassGeo.dispose();
    };
  }, [textures, dividerGeos]);

  // Throttled proximity check (~10 Hz) for ATM bays & scattered floor 500k VND bills
  const proxAccumRef = useRef(0);
  useFrame((_, delta) => {
    proxAccumRef.current += delta;
    if (proxAccumRef.current < 0.1) return;
    proxAccumRef.current = 0;

    // Only check on Ground Floor (floor 1)
    if (livePlayerTransform.y > 2.2) {
      useGameStore.getState().setAtmProximity(null, 0, 0, null);
      return;
    }

    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;

    let nearestBay: number | null = null;
    let bestBayDist = 1.95;
    for (const spec of ATM_BAY_SPECS) {
      const d = Math.hypot(px - spec.worldX, pz - spec.worldZ);
      if (d < bestBayDist) {
        bestBayDist = d;
        nearestBay = spec.bayIndex;
      }
    }

    const bayState = nearestBay !== null ? liveAtmSystem.bays[nearestBay] : null;
    const nearestFloorBill = findNearestFloorBill(px, pz, 2.45);

    useGameStore.getState().setAtmProximity(
      nearestBay,
      bayState ? bayState.damageLevel : 0,
      bayState ? bayState.dispensedVnd : 0,
      nearestFloorBill ? nearestFloorBill.id : null
    );
  });

  // 7 bays across 10.2m width (each bay ~1.36m wide; left to right = -X to +X when facing +Z into the atrium!)
  // Wait: when player stands inside atrium (Z > -20) looking toward the entrance (-Z):
  // Viewer's LEFT is -X, viewer's RIGHT is +X!
  // So left-to-right order matching the photo is increasing X:
  //   Bay 0 (-4.14): VietinBank
  //   Bay 1 (-2.76): VietinBank
  //   Bay 2 (-1.38): Vietcombank
  //   Bay 3 ( 0.00): Vietcombank
  //   Bay 4 (+1.38): Techcombank (bright red)
  //   Bay 5 (+2.76): AEON Rewards Poster 1
  //   Bay 6 (+4.14): AEON Rewards Poster 2
  const atmBays: Array<{ x: number; kind: AtmBankKind }> = [
    { x: -4.14, kind: 'vietinbank' },
    { x: -2.76, kind: 'vietinbank' },
    { x: -1.38, kind: 'vietcombank' },
    { x: 0.0, kind: 'vietcombank' },
    { x: 1.38, kind: 'techcombank' }
  ];

  // Vertical privacy divider fin positions between bays
  const dividerXs = [-3.45, -2.07, -0.69, 0.69, 2.07, 3.45];

  return (
    <group name="aeonAtmCashCorner" position={position}>
      {/* =====================================================================
          1. UPPER FLUTED PALE-OAK TIMBER BULKHEAD + 3D "ATM CASH CORNER" SIGNAGE
         ===================================================================== */}
      <mesh position={[0, 3.68, 0.28]} castShadow receiveShadow>
        <boxGeometry args={[10.48, 1.54, 0.62]} />
        <meshStandardMaterial color="#e8d6c0" roughness={0.62} />
      </mesh>
      {/* Crisp vertical pale-oak fluted architectural slats across bulkhead face */}
      {Array.from({ length: 48 }).map((_, idx) => {
        const sx = -5.12 + idx * 0.218;
        return (
          <mesh key={`atm-slat-${idx}`} position={[sx, 3.68, 0.605]}>
            <boxGeometry args={[0.078, 1.52, 0.036]} />
            <meshStandardMaterial color={idx % 2 === 0 ? '#eddcc8' : '#dfc9af'} roughness={0.58} />
          </mesh>
        );
      })}

      {/* Brushed Satin-Silver 3D Dimensional Lettering: "ATM CASH CORNER" */}
      <Text
        position={[1.72, 3.38, 0.66]}
        fontSize={0.52}
        fontWeight={800}
        letterSpacing={0.06}
        color="#d7dce4"
        anchorX="center"
        anchorY="middle"
      >
        ATM CASH CORNER
        <meshStandardMaterial
          color="#d8dee8"
          roughness={0.22}
          metalness={0.86}
          envMap={env}
          envMapIntensity={1.15}
        />
      </Text>
      {/* Subtle darker shadow extrusion layer behind lettering for authentic 3D depth */}
      <Text
        position={[1.73, 3.37, 0.635]}
        fontSize={0.52}
        fontWeight={800}
        letterSpacing={0.06}
        color="#555c66"
        anchorX="center"
        anchorY="middle"
      >
        ATM CASH CORNER
      </Text>

      {/* =====================================================================
          2. BOLD CHARCOAL-GRAPHITE ARCHITECTURAL PORTAL FRAME & BACK WALL
         ===================================================================== */}
      {/* Top charcoal overhang beam */}
      <mesh position={[0, 2.84, 0.44]} castShadow receiveShadow>
        <boxGeometry args={[10.52, 0.28, 0.96]} />
        <meshStandardMaterial color="#272a30" roughness={0.44} metalness={0.22} envMap={env} />
      </mesh>
      {/* Left & Right outer charcoal pillars */}
      <mesh position={[-5.06, 1.38, 0.44]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 2.76, 0.96]} />
        <meshStandardMaterial color="#272a30" roughness={0.44} metalness={0.22} />
      </mesh>
      <mesh position={[5.06, 1.38, 0.44]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 2.76, 0.96]} />
        <meshStandardMaterial color="#272a30" roughness={0.44} metalness={0.22} />
      </mesh>
      {/* Recessed clean white backing slab */}
      <mesh position={[0, 1.38, 0.04]} receiveShadow>
        <boxGeometry args={[9.78, 2.76, 0.08]} />
        <meshStandardMaterial color="#f1f3f6" roughness={0.54} />
      </mesh>

      {/* =====================================================================
          3. FIVE BANK ATM BAYS (2× VietinBank, 2× Vietcombank, 1× Red Techcombank)
         ===================================================================== */}
      {atmBays.map(({ x, kind }, idx) => {
        const isVietin = kind === 'vietinbank';
        const isVcb = kind === 'vietcombank';
        const isTcb = kind === 'techcombank';
        const headerTex = isVietin
          ? textures.vietinHeader
          : isVcb
            ? textures.vcbHeader
            : textures.tcbHeader;
        const screenTex = isVietin
          ? textures.vietinScreen
          : isVcb
            ? textures.vcbScreen
            : textures.tcbScreen;

        const backdropColor = isVietin ? '#0666b3' : isVcb ? '#8894a2' : '#f4f6f8';
        const bodyMainColor = isTcb ? '#d61922' : isVcb ? '#464d57' : '#535b66';
        const lowerPanelColor = isVietin ? '#0068b7' : isTcb ? '#b9121a' : '#2d333b';
        const bayState = liveAtmSystem.bays[idx] ?? {
          damageLevel: 0,
          lastKickTime: 0,
          dispensedVnd: 0,
          dispensedBillCount: 0,
          dispensedAt: 0
        };
        const isCracked = bayState.damageLevel >= 1;
        const isSmoking = bayState.damageLevel >= 2;
        const isBoxBroken = bayState.damageLevel >= 3;

        return (
          <group key={`atm-bay-${idx}`} position={[x, 0, 0.08]}>
            {/* Colored Bank Alcove Backboard */}
            <mesh position={[0, 1.24, 0.02]} receiveShadow>
              <boxGeometry args={[1.32, 2.46, 0.04]} />
              <meshStandardMaterial color={backdropColor} roughness={0.48} />
            </mesh>

            {/* Illuminated Bank Header Lightbox Sign */}
            <mesh position={[0, 2.54, 0.09]}>
              <boxGeometry args={[1.32, 0.34, 0.08]} />
              <meshStandardMaterial color="#181c24" roughness={0.35} />
            </mesh>
            <mesh position={[0, 2.54, 0.135]}>
              <planeGeometry args={[1.28, 0.31]} />
              <meshStandardMaterial
                map={headerTex}
                emissiveMap={headerTex}
                emissive="#ffffff"
                emissiveIntensity={0.42}
                roughness={0.22}
              />
            </mesh>

            {/* Ceiling Security Dome Camera inside Alcove */}
            <mesh position={[0, 2.66, 0.44]}>
              <sphereGeometry args={[0.048, 12, 10]} />
              <meshStandardMaterial color="#eef1f6" roughness={0.28} />
            </mesh>

            {/* Full-Scale Detailed 3D ATM Machine Kiosk */}
            <group position={[0, 0, 0.36]}>
              {/* Lower armored cash-safe cabinet (hollowed vault interior when broken open!) */}
              {isBoxBroken ? (
                <group>
                  {/* Dark exposed interior safe cavity */}
                  <mesh position={[0, 0.44, -0.05]} castShadow receiveShadow>
                    <boxGeometry args={[0.62, 0.86, 0.46]} />
                    <meshStandardMaterial color="#101319" roughness={0.85} metalness={0.45} />
                  </mesh>
                  {/* Exposed internal steel cash cassette bay inside broken safe */}
                  <mesh position={[0, 0.34, 0.06]}>
                    <boxGeometry args={[0.44, 0.34, 0.28]} />
                    <meshStandardMaterial color="#1f6d8c" roughness={0.38} metalness={0.55} />
                  </mesh>
                  {/* Smashed armored front door hanging crooked off its lower-left hinge */}
                  <group position={[-0.31, 0.42, 0.28]} rotation={[0.26, -0.78, -0.18]}>
                    <mesh position={[0.31, 0, 0]} castShadow>
                      <boxGeometry args={[0.62, 0.82, 0.05]} />
                      <meshStandardMaterial color={lowerPanelColor} roughness={0.5} metalness={0.32} />
                    </mesh>
                  </group>
                </group>
              ) : (
                <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
                  <boxGeometry args={[0.64, 0.88, 0.56]} />
                  <meshStandardMaterial color={lowerPanelColor} roughness={0.42} metalness={0.26} />
                </mesh>
              )}

              {/* Vietcombank brushed-gold lower trim / cash bay accent */}
              {isVcb && !isBoxBroken && (
                <mesh position={[0, 0.82, 0.285]}>
                  <boxGeometry args={[0.56, 0.14, 0.03]} />
                  <meshStandardMaterial color="#a89872" roughness={0.32} metalness={0.78} />
                </mesh>
              )}

              {/* Upper ATM terminal console housing (tilts slightly when damaged) */}
              <group rotation={isBoxBroken ? [0.04, 0, -0.045] : isCracked ? [0.015, 0, -0.015] : [0, 0, 0]}>
                <mesh position={[0, 1.30, -0.02]} castShadow receiveShadow>
                  <boxGeometry args={[0.66, 0.86, 0.54]} />
                  <meshStandardMaterial color={bodyMainColor} roughness={0.34} metalness={0.35} envMap={env} />
                </mesh>
                {/* Recessed hooded screen surround */}
                <mesh position={[0, 1.38, 0.255]}>
                  <boxGeometry args={[0.54, 0.44, 0.04]} />
                  <meshStandardMaterial color="#161920" roughness={0.36} />
                </mesh>
                {/* Glowing ATM Interactive Display Screen (turns warning red when smoking/broken) */}
                <mesh position={[0, 1.38, 0.278]}>
                  <planeGeometry args={[0.42, 0.32]} />
                  <meshStandardMaterial
                    map={isSmoking ? undefined : screenTex}
                    emissiveMap={isSmoking ? undefined : screenTex}
                    color={isSmoking ? '#ff2a38' : '#ffffff'}
                    emissive={isSmoking ? '#ff1826' : '#ffffff'}
                    emissiveIntensity={isBoxBroken ? 0.32 : isSmoking ? 1.15 : 0.62}
                    roughness={0.18}
                  />
                </mesh>
                {/* Shattered glass spiderweb crack decal on screen (Damage Level >= 1) */}
                {isCracked && (
                  <mesh position={[0, 1.38, 0.281]}>
                    <planeGeometry args={[0.42, 0.32]} />
                    <meshStandardMaterial
                      map={textures.crackOverlay}
                      transparent
                      opacity={0.96}
                      depthWrite={false}
                      roughness={0.22}
                    />
                  </mesh>
                )}
                {/* Sloped stainless-steel PIN keypad shelf */}
                <mesh position={[0, 1.04, 0.29]} rotation={[0.38, 0, 0]}>
                  <boxGeometry args={[0.58, 0.06, 0.22]} />
                  <meshStandardMaterial color="#cfd5de" roughness={0.26} metalness={0.78} />
                </mesh>
                {/* Stainless PIN numeric pad + green/red/yellow action keys */}
                <mesh position={[-0.08, 1.078, 0.30]} rotation={[-1.18, 0, 0]}>
                  <boxGeometry args={[0.16, 0.12, 0.012]} />
                  <meshStandardMaterial color="#dfe4ec" roughness={0.22} metalness={0.85} />
                </mesh>
                {/* Glowing card reader slot (turns red when damaged) */}
                <mesh position={[0.18, 1.24, 0.275]}>
                  <boxGeometry args={[0.09, 0.026, 0.024]} />
                  <meshStandardMaterial
                    color={isCracked ? '#ff3a44' : '#48ff92'}
                    emissive={isCracked ? '#ff1424' : '#18d868'}
                    emissiveIntensity={1.2}
                    toneMapped={false}
                  />
                </mesh>
                {/* Cash dispenser shutter slot + prominent front ledge lip for dispensed 500k VND bills */}
                <mesh position={[0, 0.92, 0.275]}>
                  <boxGeometry args={[0.34, 0.045, 0.024]} />
                  <meshStandardMaterial color="#12141a" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.905, 0.335]} receiveShadow>
                  <boxGeometry args={[0.38, 0.026, 0.14]} />
                  <meshStandardMaterial color="#2a2f39" roughness={0.32} metalness={0.65} />
                </mesh>

                {/* Dispensed 500,000 VND Polymer Banknote Stack resting on ATM ledge */}
                {bayState.dispensedVnd > 0 && (
                  <AtmDispensedCashStack
                    billCount={bayState.dispensedBillCount}
                    dispensedAt={bayState.dispensedAt}
                    noteTex={vnd500kTex}
                  />
                )}
              </group>

              {/* Dynamic kick sparks & rising smoke plumes */}
              <AtmDamageSmokeAndSparks bayState={bayState} />
            </group>
          </group>
        );
      })}

      {/* Overhead Flashing Red/Blue Security Alarm Strobe */}
      <AtmAlarmBeacon active={atmAlarmActive} />

      {/* Scattered 500,000 VND Banknotes spilled onto the floor when ATM vault breaks open */}
      {liveAtmSystem.floorBills.map((bill) => (
        <AtmFloorCashBillMesh key={bill.id} bill={bill} noteTex={vnd500kTex} />
      ))}

      {/* =====================================================================
          4. TWO VIBRANT AEON MALL REWARDS POSTER BAYS ON RIGHT SIDE
         ===================================================================== */}
      {[
        { x: 2.76, tex: textures.poster1 },
        { x: 4.14, tex: textures.poster2 }
      ].map(({ x, tex }, pi) => (
        <group key={`atm-poster-${pi}`} position={[x, 0, 0.16]}>
          {/* Brushed stainless showcase frame */}
          <mesh position={[0, 1.35, 0]}>
            <boxGeometry args={[1.30, 2.66, 0.06]} />
            <meshStandardMaterial color="#d2d8e0" roughness={0.24} metalness={0.82} envMap={env} />
          </mesh>
          {/* Illuminated AEON MALL Rewards Poster */}
          <mesh position={[0, 1.18, 0.036]}>
            <planeGeometry args={[1.22, 2.16]} />
            <meshStandardMaterial
              map={tex}
              emissiveMap={tex}
              emissive="#ffffff"
              emissiveIntensity={0.26}
              roughness={0.24}
            />
          </mesh>
          {/* Upper translucent glass transom header matching photo */}
          <mesh position={[0, 2.46, 0.036]}>
            <planeGeometry args={[1.22, 0.34]} />
            <meshStandardMaterial color="#cfd7e0" roughness={0.18} metalness={0.35} />
          </mesh>
        </group>
      ))}

      {/* =====================================================================
          5. CURVED PALE-OAK & FROSTED GLASS PRIVACY FIN DIVIDERS BETWEEN BAYS
         ===================================================================== */}
      {dividerXs.map((dx, di) => (
        <group key={`atm-div-${di}`} position={[dx, 0.01, 0.08]}>
          <mesh geometry={dividerGeos.woodGeo} castShadow receiveShadow>
            <meshStandardMaterial color="#e4cfb6" roughness={0.56} />
          </mesh>
          <mesh geometry={dividerGeos.glassGeo}>
            <meshPhysicalMaterial
              color="#d8e9f2"
              transparent
              opacity={0.44}
              roughness={0.22}
              metalness={0.08}
              clearcoat={0.9}
              depthWrite={false}
              envMap={env}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
