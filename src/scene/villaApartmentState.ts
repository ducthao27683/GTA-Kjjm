import * as THREE from 'three';
import type {
  ActionVerb,
  ColliderBox,
  HeldItemHud,
  HouseId,
  Interactable,
  InteractionCategory,
  PostureState,
  RoomId
} from '../villa/types';
import type { HoldableItem } from '../villa/holdables';
import { FLOOR4_DECK_Y } from './verticalTransportState';
import { requestAsyncShaderCompile } from './gpuStreamingScheduler';

/**
 * Isolated world-space origin where the active 3D Villa Apartment is mounted inside the main R3F scene.
 * Positioned at (0, 36.0, 0):
 * - Centered within [-62, +62] camera bounds
 * - Cleanly above Floor 4 Corridor (Y = 18.2m) and Mall Skylight Roof (Y = 16.22m)
 */
export const VILLA_STAGE_ORIGIN = {
  x: 0,
  y: 36.0,
  z: 0
} as const;

export interface LuxuryApartmentDoorSpec {
  code: '401' | '402' | '403' | '404' | '405' | '406';
  title: string;
  subtitle: string;
  houseId: HouseId;
  /** Display label for the mapped Villa House (e.g. 'House 01') */
  houseCodeLabel: string;
  /** Corridor wall side */
  side: 'north' | 'south';
  /** World X/Z of the door leaf on Floor 4 (Y = FLOOR4_DECK_Y) */
  doorX: number;
  doorZ: number;
  /** World X/Z & yaw where Kjjm stands in the Floor 4 corridor when exiting this apartment */
  corridorStandX: number;
  corridorStandZ: number;
  corridorExitYaw: number;
  /** Villa-local X/Z & Yaw right inside the Living Room at the Main Entrance Door! */
  interiorEntryLocalX: number;
  interiorEntryLocalZ: number;
  interiorEntryYaw: number;
  /** Villa-local Z threshold where stepping out through the open main entrance door returns to Floor 4 Corridor */
  corridorWalkOutZ: number;
}

export const FLOOR4_APARTMENTS: readonly LuxuryApartmentDoorSpec[] = [
  {
    code: '401',
    title: 'Căn hộ 401 · House 01 (Obsidian Emerald)',
    subtitle: 'Đá hoa cương đen vân khói · Sofa nhung xanh · 3 Phòng ngủ',
    houseId: 'house_01',
    houseCodeLabel: 'House 01',
    side: 'north',
    doorX: -8.2,
    doorZ: -3.05,
    corridorStandX: -8.2,
    corridorStandZ: -1.85,
    corridorExitYaw: Math.PI, // face South into corridor on exit
    interiorEntryLocalX: 4.45,
    interiorEntryLocalZ: 7.35,
    interiorEntryYaw: 0,
    corridorWalkOutZ: 9.05
  },
  {
    code: '402',
    title: 'Căn hộ 402 · House 02 (Crimson Marble)',
    subtitle: 'Đá kem vân mây · Sofa nhung đỏ son · 3 Phòng ngủ & Phòng giặt',
    houseId: 'house_02',
    houseCodeLabel: 'House 02',
    side: 'south',
    doorX: -8.2,
    doorZ: 3.05,
    corridorStandX: -8.2,
    corridorStandZ: 1.85,
    corridorExitYaw: 0, // face North into corridor on exit
    interiorEntryLocalX: 2.5,
    interiorEntryLocalZ: 7.78,
    interiorEntryYaw: -0.18,
    corridorWalkOutZ: 9.25
  },
  {
    code: '403',
    title: 'Căn hộ 403 · House 03 (Terracotta Courtyard)',
    subtitle: 'Sàn gỗ nghệ thuật · Đảo bếp Carrara · 4 Phòng ngủ & Phòng thay đồ',
    houseId: 'house_03',
    houseCodeLabel: 'House 03',
    side: 'north',
    doorX: 0.8,
    doorZ: -3.05,
    corridorStandX: 0.8,
    corridorStandZ: -1.85,
    corridorExitYaw: Math.PI,
    interiorEntryLocalX: 0.55,
    interiorEntryLocalZ: 7.85,
    interiorEntryYaw: -0.32,
    corridorWalkOutZ: 9.45
  },
  {
    code: '404',
    title: 'Căn hộ 404 · House 04 (Champagne Courtyard)',
    subtitle: 'Đá Calacatta vân vàng · Giếng trời cây xanh · Bếp mở đảo đá trắng',
    houseId: 'house_04',
    houseCodeLabel: 'House 04',
    side: 'south',
    doorX: 0.8,
    doorZ: 3.05,
    corridorStandX: 0.8,
    corridorStandZ: 1.85,
    corridorExitYaw: 0,
    interiorEntryLocalX: -1.05,
    interiorEntryLocalZ: 8.15,
    interiorEntryYaw: 0.36,
    corridorWalkOutZ: 9.85
  },
  {
    code: '405',
    title: 'Căn hộ 405 · House 02 (Royal Crimson Suite)',
    subtitle: 'Phiên bản Penthouse Đỏ Son · Bếp đảo đá đen · 3 Phòng ngủ gỗ tối',
    houseId: 'house_02',
    houseCodeLabel: 'House 02',
    side: 'north',
    doorX: 9.8,
    doorZ: -3.05,
    corridorStandX: 9.8,
    corridorStandZ: -1.85,
    corridorExitYaw: Math.PI,
    interiorEntryLocalX: 2.5,
    interiorEntryLocalZ: 7.78,
    interiorEntryYaw: -0.18,
    corridorWalkOutZ: 9.25
  },
  {
    code: '406',
    title: 'Căn hộ 406 · House 04 (Imperial Champagne)',
    subtitle: 'Phiên bản Penthouse Vàng Champagne · Vườn trong nhà & Phòng tắm kính',
    houseId: 'house_04',
    houseCodeLabel: 'House 04',
    side: 'south',
    doorX: 9.8,
    doorZ: 3.05,
    corridorStandX: 9.8,
    corridorStandZ: 1.85,
    corridorExitYaw: 0,
    interiorEntryLocalX: -1.05,
    interiorEntryLocalZ: 8.15,
    interiorEntryYaw: 0.36,
    corridorWalkOutZ: 9.85
  }
];

export function getApartmentSpecByCode(code: string | null): LuxuryApartmentDoorSpec | null {
  if (!code) return null;
  return FLOOR4_APARTMENTS.find((a) => a.code === code) ?? null;
}

export function findNearestCorridorApartmentDoor(
  worldX: number,
  worldY: number,
  worldZ: number,
  maxDist = 2.05
): LuxuryApartmentDoorSpec | null {
  if (Math.abs(worldY - FLOOR4_DECK_Y) > 1.8) return null;
  let best: LuxuryApartmentDoorSpec | null = null;
  let bestD2 = maxDist * maxDist;
  for (const apt of FLOOR4_APARTMENTS) {
    const dx = worldX - apt.doorX;
    const dz = worldZ - apt.doorZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = apt;
    }
  }
  return best;
}

export function inferVillaActionVerb(item: Interactable): ActionVerb {
  if (item.getVerb) return item.getVerb();
  if (item.category === 'pickup') return 'Cầm';
  if (item.category === 'seat') return 'Ngồi';
  if (item.category === 'bed') return 'Nằm';
  const prompt = item.getPrompt().toLowerCase();
  if (prompt.startsWith('ngồi')) return 'Ngồi';
  if (prompt.startsWith('nằm')) return 'Nằm';
  if (prompt.startsWith('đặt')) return 'Đặt';
  if (prompt.startsWith('rót')) return 'Rót';
  if (prompt.startsWith('pha')) return 'Pha';
  if (prompt.startsWith('xay')) return 'Xay';
  if (prompt.startsWith('thái')) return 'Thái';
  if (prompt.startsWith('ăn')) return 'Ăn';
  if (prompt.startsWith('uống') || prompt.startsWith('thưởng thức')) return 'Uống';
  if (prompt.startsWith('rửa') || prompt.startsWith('xả')) return 'Rửa';
  if (prompt.startsWith('giặt')) return 'Giặt';
  if (prompt.startsWith('đóng') || prompt.startsWith('đẩy') || prompt.startsWith('khóa')) return 'Đóng';
  if (prompt.startsWith('mở') || prompt.startsWith('kéo') || prompt.startsWith('trượt')) return 'Mở';
  if (prompt.startsWith('tắt')) return 'Tắt';
  if (prompt.startsWith('bật')) return 'Bật';
  return 'Dùng';
}

/**
 * High-frequency live runtime bus connecting:
 * - Floor4LuxuryResidences (corridor door opening animation)
 * - VillaApartmentStage3D (active Villa 3D rooms, colliders, interactables, holdables, appliances)
 * - PlayerCharacter.tsx (Kjjm 3rd-person walking, Villa collisions, hand-reach IK, item holding, sit/lie postures)
 * - VillaApartmentHUD.tsx (top-right live floorplan minimap, context action verbs, held-item buttons)
 */
export const liveVillaState = {
  /** Currently entered apartment ('401'..'406'), or null when outside in Mall / Floor 4 corridor */
  activeApartmentCode: null as LuxuryApartmentDoorSpec['code'] | null,
  activeHouseId: 'house_01' as HouseId,
  /** Door opening animation progress [0..1] for each corridor door */
  corridorDoorOpen: {
    '401': 0,
    '402': 0,
    '403': 0,
    '404': 0,
    '405': 0,
    '406': 0
  } as Record<LuxuryApartmentDoorSpec['code'], number>,
  /** Pending teleport request consumed by PlayerCharacter.tsx on next frame */
  pendingTeleport: null as null | {
    worldX: number;
    worldY: number;
    worldZ: number;
    yaw: number;
  },
  /** Nearest corridor apartment door when Kjjm walks along Floor 4 */
  nearbyCorridorDoorCode: null as LuxuryApartmentDoorSpec['code'] | null,

  /** Active Villa local colliders (in Villa local coordinates relative to VILLA_STAGE_ORIGIN) */
  colliders: [] as ColliderBox[],
  /** Current detected room inside the Villa */
  currentRoom: 'living' as RoomId,
  /** Kjjm's Villa-local coordinates & yaw for the live Floorplan Minimap */
  localX: 0,
  localZ: 0,
  localYaw: 0,

  /** Active hovered/targeted Villa interactable */
  hovered: null as Interactable | null,
  hoveredPrompt: null as string | null,
  hoveredVerb: null as ActionVerb | null,
  hoveredCategory: null as InteractionCategory | null,

  /** Active held 3D item attached to Kjjm's right hand */
  heldItem: null as HoldableItem | null,
  heldItemHud: null as HeldItemHud | null,

  /** Sitting or lying posture on Villa sofas, dining chairs, armchairs, or beds */
  posture: null as PostureState | null,

  /** Kjjm 3D skeletal right-hand reach / button-press / item-use animation timers */
  reachTimer: 0,
  reachDuration: 0.52,
  reachTargetWorld: new THREE.Vector3(),
  hasReachTarget: false,
  useItemTimer: 0,
  useItemStyle: 'point' as 'raise' | 'sip' | 'point',
  handClenched: false,

  /** Ephemeral toast inside Villa */
  toastMessage: null as string | null,

  /** Detailed 0%..100% Apartment Loading Panel & Progressive 4-Stage Room Streaming State */
  isLoadingApartment: false,
  loadingApartmentCode: null as LuxuryApartmentDoorSpec['code'] | null,
  loadingHouseId: 'house_01' as HouseId,
  loadingPercent: 0,
  loadingStageText: '',
  /** 0 = idle, 1 = Living ready, 2 = +Kitchen/Dining, 3 = +Bedrooms, 4 = +Bathrooms (100% rooms warm) */
  roomStreamStage: 0 as 0 | 1 | 2 | 3 | 4,
  roomStreamLabel: '',
  loadRequestId: 0,

  /** Imperative callbacks registered by VillaApartmentStage3D */
  triggerInteractFn: null as (() => void) | null,
  executeHeldActionFn: null as ((actionId: string) => void) | null,
  standUpFn: null as (() => void) | null,
  switchHouseFn: null as ((houseId: HouseId) => void) | null
};

type Listener = () => void;
const uiListeners = new Set<Listener>();
let uiVersion = 0;

export function notifyVillaUI(): void {
  uiVersion += 1;
  uiListeners.forEach((cb) => cb());
}

export function subscribeVillaUI(cb: Listener): () => void {
  uiListeners.add(cb);
  return () => {
    uiListeners.delete(cb);
  };
}

export function getVillaUIVersion(): number {
  return uiVersion;
}

let toastTimerId: number | null = null;
export function showVillaToast(msg: string): void {
  liveVillaState.toastMessage = msg;
  if (toastTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(toastTimerId);
  }
  if (typeof window !== 'undefined') {
    toastTimerId = window.setTimeout(() => {
      liveVillaState.toastMessage = null;
      notifyVillaUI();
    }, 2800);
  }
  notifyVillaUI();
}

export function triggerKjjmHandReach(targetWorld?: THREE.Vector3): void {
  liveVillaState.reachDuration = 0.55;
  liveVillaState.reachTimer = 0.55;
  if (targetWorld) {
    liveVillaState.reachTargetWorld.copy(targetWorld);
    liveVillaState.hasReachTarget = true;
  } else {
    liveVillaState.hasReachTarget = false;
  }
}

export function toggleKjjmVillaHandClench(): void {
  liveVillaState.handClenched = !liveVillaState.handClenched;
  notifyVillaUI();
}

/**
 * Opens a numbered luxury apartment door (401..406) on Floor 4:
 * 1. Swings open the dark-mahogany & 24K-gold corridor door
 * 2. Displays the detailed 0%–100% Apartment Loading Panel (House 01..04)
 * 3. Loads Living Room first & places Kjjm directly inside the Living Room right at the main entrance door!
 */
let enteringTimerId: number | null = null;
export function openAndEnterFloor4Apartment(code: LuxuryApartmentDoorSpec['code']): void {
  const spec = getApartmentSpecByCode(code);
  if (!spec) return;

  liveVillaState.loadRequestId += 1;
  const reqId = liveVillaState.loadRequestId;

  // Swing open the corridor door (0.45s airlock buffer) & trigger async shader pre-warm before revealing room!
  liveVillaState.corridorDoorOpen[code] = 1;
  requestAsyncShaderCompile();
  liveVillaState.isLoadingApartment = true;
  liveVillaState.loadingApartmentCode = spec.code;
  liveVillaState.loadingHouseId = spec.houseId;
  liveVillaState.loadingPercent = 8;
  liveVillaState.loadingStageText = `Đang mở cửa Căn hộ ${spec.code} (${spec.houseCodeLabel}) & giải phóng VRAM tầng khác...`;
  liveVillaState.roomStreamStage = 0;
  liveVillaState.roomStreamLabel = '';
  notifyVillaUI();

  if (enteringTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(enteringTimerId);
  }

  const mountApartmentStage = () => {
    if (liveVillaState.loadRequestId !== reqId) return;
    liveVillaState.loadingPercent = 22;
    liveVillaState.loadingStageText = `Đang khởi tạo dữ liệu chi tiết ${spec.houseCodeLabel}...`;
    liveVillaState.activeApartmentCode = spec.code;
    liveVillaState.activeHouseId = spec.houseId;
    liveVillaState.posture = null;
    liveVillaState.currentRoom = 'living';
    liveVillaState.localX = spec.interiorEntryLocalX;
    liveVillaState.localZ = spec.interiorEntryLocalZ;
    liveVillaState.localYaw = spec.interiorEntryYaw;
    liveVillaState.pendingTeleport = {
      worldX: VILLA_STAGE_ORIGIN.x + spec.interiorEntryLocalX,
      worldY: VILLA_STAGE_ORIGIN.y,
      worldZ: VILLA_STAGE_ORIGIN.z + spec.interiorEntryLocalZ,
      yaw: spec.interiorEntryYaw
    };
    notifyVillaUI();
  };

  if (typeof window !== 'undefined') {
    enteringTimerId = window.setTimeout(mountApartmentStage, 180);
  } else {
    mountApartmentStage();
  }
}

/**
 * Exits the current 3D Villa Apartment back out to the Floor 4 Luxury Corridor right outside its numbered door!
 */
export function exitApartmentToFloor4Corridor(): void {
  const spec = getApartmentSpecByCode(liveVillaState.activeApartmentCode);
  liveVillaState.loadRequestId += 1;
  if (enteringTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(enteringTimerId);
    enteringTimerId = null;
  }
  liveVillaState.isLoadingApartment = false;
  liveVillaState.loadingApartmentCode = null;
  liveVillaState.loadingPercent = 0;
  liveVillaState.loadingStageText = '';
  liveVillaState.roomStreamStage = 0;
  liveVillaState.roomStreamLabel = '';
  liveVillaState.activeApartmentCode = null;
  liveVillaState.posture = null;
  liveVillaState.hovered = null;
  liveVillaState.hoveredPrompt = null;
  liveVillaState.hoveredVerb = null;
  liveVillaState.hoveredCategory = null;
  liveVillaState.colliders = [];

  if (spec) {
    liveVillaState.corridorDoorOpen[spec.code] = 0;
    liveVillaState.pendingTeleport = {
      worldX: spec.corridorStandX,
      worldY: FLOOR4_DECK_Y,
      worldZ: spec.corridorStandZ,
      yaw: spec.corridorExitYaw
    };
  } else {
    liveVillaState.pendingTeleport = {
      worldX: -14.5,
      worldY: FLOOR4_DECK_Y,
      worldZ: -0.6,
      yaw: -Math.PI / 2
    };
  }
  notifyVillaUI();
}

/**
 * Resolves Kjjm's world-space (nextX, nextZ) movement against the active Villa Apartment's ColliderBoxes!
 */
export function resolveVillaWorldCollision(
  nextWorldX: number,
  nextWorldZ: number,
  radius = 0.33
): [number, number] {
  let lx = THREE.MathUtils.clamp(nextWorldX - VILLA_STAGE_ORIGIN.x, -12.5, 12.5);
  let lz = THREE.MathUtils.clamp(nextWorldZ - VILLA_STAGE_ORIGIN.z, -12.5, 12.2);
  const cols = liveVillaState.colliders;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.active) continue;
      const closestX = THREE.MathUtils.clamp(lx, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(lz, c.minZ, c.maxZ);
      const dx = lx - closestX;
      const dz = lz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          lx += (dx / dist) * push;
          lz += (dz / dist) * push;
        } else {
          const penL = Math.abs(lx - c.minX);
          const penR = Math.abs(c.maxX - lx);
          const penT = Math.abs(lz - c.minZ);
          const penB = Math.abs(c.maxZ - lz);
          const minPen = Math.min(penL, penR, penT, penB);
          if (minPen === penL) lx = c.minX - radius;
          else if (minPen === penR) lx = c.maxX + radius;
          else if (minPen === penT) lz = c.minZ - radius;
          else lz = c.maxZ + radius;
        }
      }
    }
  }

  return [VILLA_STAGE_ORIGIN.x + lx, VILLA_STAGE_ORIGIN.z + lz];
}
