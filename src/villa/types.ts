import * as THREE from 'three';

export type GamePhase = 'title' | 'playing' | 'paused';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type ViewMode = 'first_person' | 'dollhouse';

export type RoomId =
  | 'front_deck'
  | 'living'
  | 'dining'
  | 'kitchen'
  | 'laundry'
  | 'hallway'
  | 'master_bedroom'
  | 'master_bath'
  | 'bedroom_2'
  | 'bedroom_3'
  | 'bedroom_4'
  | 'closet'
  | 'courtyard'
  | 'bath_3';

export type PostureKind = 'standing' | 'sitting' | 'lying';

export interface PostureState {
  kind: PostureKind;
  label: string;
  targetPos: THREE.Vector3;
  lookTarget: THREE.Vector3;
  returnPos: THREE.Vector3;
  returnYaw: number;
}

export type InteractionCategory =
  | 'door'
  | 'cabinet'
  | 'drawer'
  | 'light'
  | 'appliance'
  | 'seat'
  | 'bed'
  | 'water'
  | 'pickup';

export type ActionVerb =
  | 'Cầm'
  | 'Mở'
  | 'Đóng'
  | 'Ngồi'
  | 'Nằm'
  | 'Bật'
  | 'Tắt'
  | 'Dùng'
  | 'Đặt'
  | 'Rót'
  | 'Pha'
  | 'Xay'
  | 'Thái'
  | 'Ăn'
  | 'Uống'
  | 'Rửa'
  | 'Giặt';

export interface Interactable {
  id: string;
  name: string;
  category: InteractionCategory;
  hitMeshes: THREE.Object3D[];
  getPrompt: () => string;
  /** Optional explicit short action verb for the right-side action button */
  getVerb?: () => ActionVerb;
  interact: () => void;
  maxDistance?: number;
}

export interface HeldActionDescriptor {
  id: string;
  label: string;
}

export interface HeldItemHud {
  id: string;
  name: string;
  actions: HeldActionDescriptor[];
}

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  active: boolean;
}

export interface RoomTeleportTarget {
  id: RoomId;
  shortName: string;
  name: string;
  dimensions: string;
  pos: [number, number, number];
  yaw: number;
  pitch?: number;
}

export type HouseId = 'house_01' | 'house_02' | 'house_03' | 'house_04';

export interface HousePresetInfo {
  id: HouseId;
  code: string;
  name: string;
  subtitle: string;
  floorplanImage: string;
  highlights: string[];
  accentHex: string;
  spawnPos: [number, number, number];
  spawnYaw: number;
}

export interface VillaHudState {
  phase: GamePhase;
  activeHouseId: HouseId;
  currentRoom: RoomId;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  posture: PostureKind;
  postureLabel: string;
  hoveredPrompt: string | null;
  hoveredVerb: ActionVerb | null;
  hoveredCategory: InteractionCategory | null;
  heldItem: HeldItemHud | null;
  handClenched: boolean;
  pointerLocked: boolean;
  toastMessage: string | null;
  loadingProgress: number | null;
  loadingLabel: string;
  loadingTargetCode: string;
}
