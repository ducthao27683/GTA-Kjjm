import * as THREE from 'three';

/**
 * Shared live ATM world coordinates, damage progression, dispensed cash on the ATM ledge,
 * and scattered 500,000 VND polymer banknotes on the floor.
 *
 * AtmCashCorner group in AtriumArchitecture.tsx sits at:
 *   position = [-62.2, 0, 15.0], rotationY = +Math.PI / 2
 * Transform local (lx, ly, lz) -> world:
 *   worldX = -62.2 + lz
 *   worldY = ly
 *   worldZ = 15.0 - lx
 */

export const ATM_CORNER_WORLD_X = -62.2;
export const ATM_CORNER_WORLD_Z = 15.0;

export type AtmDamageLevel = 0 | 1 | 2 | 3 | 4;
// 0 = intact
// 1 = cracked ("Nứt")
// 2 = smoking ("Bốc khói")
// 3 = broken safe box ("Vỡ hộp")
// 4 = cash spilled on floor ("Rơi tiền ra")

export interface AtmBaySpec {
  bayIndex: number;
  bank: 'vietinbank' | 'vietcombank' | 'techcombank';
  bankLabel: string;
  localX: number;
  /** Dispenser ledge center in local coords */
  ledgeLocalZ: number;
  ledgeY: number;
  /** Exact world position of ATM front face */
  worldX: number;
  worldZ: number;
  /** Ideal world spot for player standing in front of this ATM bay */
  standWorldX: number;
  standWorldZ: number;
}

export const ATM_BAY_SPECS: readonly AtmBaySpec[] = ([
  { bayIndex: 0, bank: 'vietinbank', bankLabel: 'VietinBank #1', localX: -4.14 },
  { bayIndex: 1, bank: 'vietinbank', bankLabel: 'VietinBank #2', localX: -2.76 },
  { bayIndex: 2, bank: 'vietcombank', bankLabel: 'Vietcombank #1', localX: -1.38 },
  { bayIndex: 3, bank: 'vietcombank', bankLabel: 'Vietcombank #2', localX: 0.0 },
  { bayIndex: 4, bank: 'techcombank', bankLabel: 'Techcombank #1', localX: 1.38 }
] as const).map((b) => ({
  ...b,
  ledgeLocalZ: 0.72,
  ledgeY: 0.94,
  worldX: ATM_CORNER_WORLD_X + 0.72, // -61.48
  worldZ: ATM_CORNER_WORLD_Z - b.localX,
  standWorldX: ATM_CORNER_WORLD_X + 1.56, // -60.64
  standWorldZ: ATM_CORNER_WORLD_Z - b.localX
}));

export interface AtmFloorCashNote {
  id: string;
  bayIndex: number;
  localX: number;
  localZ: number;
  worldX: number;
  worldZ: number;
  rotY: number;
  tiltZ: number;
  valueVnd: number;
  /** Spawn animation timer (seconds since burst) */
  spawnTime: number;
}

export interface AtmBayRuntimeState {
  damageLevel: AtmDamageLevel;
  lastKickTime: number;
  dispensedVnd: number;
  dispensedBillCount: number;
  dispensedAt: number;
}

export interface LiveAtmSystem {
  bays: AtmBayRuntimeState[];
  floorBills: AtmFloorCashNote[];
  version: number;
}

const createInitialBays = (): AtmBayRuntimeState[] =>
  ATM_BAY_SPECS.map(() => ({
    damageLevel: 0,
    lastKickTime: 0,
    dispensedVnd: 0,
    dispensedBillCount: 0,
    dispensedAt: 0
  }));

export const liveAtmSystem: LiveAtmSystem = {
  bays: createInitialBays(),
  floorBills: [],
  version: 0
};

type AtmListener = () => void;
const atmListeners = new Set<AtmListener>();

export function subscribeAtmSystem(fn: AtmListener): () => void {
  atmListeners.add(fn);
  return () => atmListeners.delete(fn);
}

function notifyAtmSystem(): void {
  liveAtmSystem.version += 1;
  atmListeners.forEach((fn) => fn());
}

export function getAtmBayState(bayIndex: number): AtmBayRuntimeState | null {
  if (bayIndex < 0 || bayIndex >= liveAtmSystem.bays.length) return null;
  return liveAtmSystem.bays[bayIndex];
}

export function dispenseCashOnAtmBay(bayIndex: number, amountVnd: number): number {
  const bay = getAtmBayState(bayIndex);
  if (!bay || amountVnd <= 0) return 0;
  const exactBills = Math.max(1, Math.round(amountVnd / 500_000));
  bay.dispensedVnd += amountVnd;
  bay.dispensedBillCount = Math.min(24, bay.dispensedBillCount + exactBills);
  bay.dispensedAt = performance.now() * 0.001;
  notifyAtmSystem();
  return bay.dispensedVnd;
}

export function collectCashFromAtmBay(bayIndex: number): number {
  const bay = getAtmBayState(bayIndex);
  if (!bay || bay.dispensedVnd <= 0) return 0;
  const collected = bay.dispensedVnd;
  bay.dispensedVnd = 0;
  bay.dispensedBillCount = 0;
  notifyAtmSystem();
  return collected;
}

let billIdCounter = 1;

function spawnFloorBillsForBay(bayIndex: number, count: number): void {
  const spec = ATM_BAY_SPECS[bayIndex];
  if (!spec) return;
  const nowSec = performance.now() * 0.001;
  for (let i = 0; i < count; i++) {
    // Scatter naturally in front of the smashed ATM bay on the mall walkway floor
    const spreadX = (Math.random() - 0.5) * 1.48;
    const spreadZ = 0.86 + Math.random() * 1.38;
    const localX = spec.localX + spreadX;
    const localZ = spreadZ;
    liveAtmSystem.floorBills.push({
      id: `vnd500k_${bayIndex}_${billIdCounter++}`,
      bayIndex,
      localX,
      localZ,
      worldX: ATM_CORNER_WORLD_X + localZ,
      worldZ: ATM_CORNER_WORLD_Z - localX,
      rotY: Math.random() * Math.PI * 2,
      tiltZ: (Math.random() - 0.5) * 0.12,
      valueVnd: 500_000,
      spawnTime: nowSec
    });
  }
}

export interface AtmKickResult {
  newDamageLevel: AtmDamageLevel;
  spawnedBillsCount: number;
  baySpec: AtmBaySpec;
}

/**
 * Escalates ATM bay damage by 1 tier per kick:
 *   0 -> 1 (Nứt)
 *   1 -> 2 (Bốc khói)
 *   2 -> 3 (Vỡ hộp)
 *   3 -> 4 (Rơi tiền ra: bursts 10–14 realistic 500k VND notes onto the floor!)
 *   4 -> 4 (Additional kicks shake loose 2–3 extra bills while under cap of 24 on floor)
 */
export function kickAtmBayDamage(bayIndex: number): AtmKickResult | null {
  const bay = getAtmBayState(bayIndex);
  const spec = ATM_BAY_SPECS[bayIndex];
  if (!bay || !spec) return null;

  bay.lastKickTime = performance.now() * 0.001;
  let spawnedBillsCount = 0;

  if (bay.damageLevel < 4) {
    bay.damageLevel = (bay.damageLevel + 1) as AtmDamageLevel;
    if (bay.damageLevel === 4) {
      spawnedBillsCount = 10 + Math.floor(Math.random() * 5); // 10..14 bills (5M..7M VND)
      spawnFloorBillsForBay(bayIndex, spawnedBillsCount);
    }
  } else {
    // Already broken open — kicking again shakes loose 2-3 more bills up to cap 26
    const existingForBay = liveAtmSystem.floorBills.filter((b) => b.bayIndex === bayIndex).length;
    if (existingForBay < 22) {
      spawnedBillsCount = 2 + Math.floor(Math.random() * 2);
      spawnFloorBillsForBay(bayIndex, spawnedBillsCount);
    }
  }

  notifyAtmSystem();
  return {
    newDamageLevel: bay.damageLevel,
    spawnedBillsCount,
    baySpec: spec
  };
}

/**
 * Picks up a random handful (1 to 3 bills) of the nearest 500,000 VND notes on the floor
 * around the target bill / player position.
 */
export function pickupRandomFloorBillsNear(
  playerX: number,
  playerZ: number,
  maxReach = 2.6
): { pickedBills: number; totalVnd: number; grabX: number; grabZ: number } | null {
  const inRange = liveAtmSystem.floorBills
    .map((bill) => ({
      bill,
      dist: Math.hypot(bill.worldX - playerX, bill.worldZ - playerZ)
    }))
    .filter((entry) => entry.dist <= maxReach)
    .sort((a, b) => a.dist - b.dist);

  if (inRange.length === 0) return null;

  // Pick a random 1..3 bills (500,000đ to 1,500,000đ per crouch pickup)
  const takeCount = Math.min(inRange.length, 1 + Math.floor(Math.random() * 3));
  const pickedSet = new Set(inRange.slice(0, takeCount).map((e) => e.bill.id));
  const primary = inRange[0].bill;

  let totalVnd = 0;
  liveAtmSystem.floorBills = liveAtmSystem.floorBills.filter((b) => {
    if (pickedSet.has(b.id)) {
      totalVnd += b.valueVnd;
      return false;
    }
    return true;
  });

  notifyAtmSystem();
  return {
    pickedBills: takeCount,
    totalVnd,
    grabX: primary.worldX,
    grabZ: primary.worldZ
  };
}

export function findNearestFloorBill(
  playerX: number,
  playerZ: number,
  maxReach = 2.4
): AtmFloorCashNote | null {
  let best: AtmFloorCashNote | null = null;
  let bestDist = maxReach;
  for (const bill of liveAtmSystem.floorBills) {
    const d = Math.hypot(bill.worldX - playerX, bill.worldZ - playerZ);
    if (d < bestDist) {
      bestDist = d;
      best = bill;
    }
  }
  return best;
}

export function resetDamagedAtms(): void {
  for (const bay of liveAtmSystem.bays) {
    bay.damageLevel = 0;
  }
  notifyAtmSystem();
}

// ============================================================================
// High-Resolution 500,000 VND Polymer Banknote Texture (Instant Canvas + SVG)
// ============================================================================

let sharedVnd500kTexture: THREE.Texture | null = null;

export function getVnd500kTexture(): THREE.Texture {
  if (sharedVnd500kTexture) return sharedVnd500kTexture;

  // Synchronous crisp CanvasTexture so Frame 1 is never blank or cyan-flat
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 512, 220);
    bg.addColorStop(0, '#78d2e8');
    bg.addColorStop(0.35, '#ccf2fa');
    bg.addColorStop(0.7, '#79cde4');
    bg.addColorStop(1, '#319bc0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 220);

    // Subtle guilloche waves
    ctx.strokeStyle = 'rgba(18, 118, 156, 0.22)';
    ctx.lineWidth = 1;
    for (let row = 0; row < 10; row++) {
      ctx.beginPath();
      for (let x = 10; x < 502; x += 6) {
        const y = 26 + row * 19 + Math.sin(x * 0.045 + row * 0.7) * 7;
        if (x === 10) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Double outer border
    ctx.strokeStyle = '#0e6488';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 502, 210);
    ctx.strokeStyle = '#2597be';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(12, 12, 488, 196);

    // Polymer translucent window (right)
    ctx.fillStyle = 'rgba(220, 249, 255, 0.85)';
    ctx.strokeStyle = '#127095';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(416, 84, 68, 102, 14);
    ctx.fill();
    ctx.stroke();

    // Gold security thread
    ctx.fillStyle = 'rgba(224, 190, 88, 0.88)';
    ctx.fillRect(316, 12, 7, 196);

    // National emblem (red circle + gold star)
    ctx.fillStyle = '#cf2a34';
    ctx.strokeStyle = '#ecc24d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(58, 90, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fae054';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 17 : 7;
      const sx = 58 + Math.cos(ang) * r;
      const sy = 90 + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();

    // Portrait oval medallion
    ctx.fillStyle = '#16759c';
    ctx.strokeStyle = '#0c4f6e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(246, 112, 50, 64, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#bdecf6';
    ctx.beginPath();
    ctx.ellipse(246, 90, 17, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d4e6d';
    ctx.beginPath();
    ctx.arc(246, 158, 30, Math.PI, 0);
    ctx.fill();

    // Typography
    ctx.fillStyle = '#0c5273';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 22, 32);

    ctx.fillStyle = '#094a6c';
    ctx.font = '900 36px Arial Black, Arial, sans-serif';
    ctx.fillText('500.000', 20, 176);

    ctx.fillStyle = '#126285';
    ctx.font = 'bold 11.5px Arial, sans-serif';
    ctx.fillText('NĂM TRĂM NGHÌN ĐỒNG', 22, 196);

    ctx.fillStyle = '#094a6c';
    ctx.font = '900 22px Arial Black, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('500.000', 492, 44);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#c4242b';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('VN 50088992', 332, 198);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sharedVnd500kTexture = tex;

  // Also upgrade crisply from the bundled SVG asset when browser decodes it
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        tex.needsUpdate = true;
      }
    };
    img.src = '/assets/Tang1/images/textures/vnd_500k.svg';
  }

  return tex;
}
