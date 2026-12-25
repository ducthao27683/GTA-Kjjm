import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  buildVillaArchitecture,
  type AnimatedElement,
  type ArchitectureBuildResult
} from '../villa/architecture';
import { VillaAudio } from '../villa/audio';
import { getHouseInfo } from '../villa/buildingRules';
import { buildVillaFurniture, type FurnitureBuildResult } from '../villa/furniture';
import { buildHoldableItems, type HoldableItem, type HoldablesBuildResult } from '../villa/holdables';
import {
  clearApartmentMirrors,
  updateApartmentMirrorsForPlayer
} from '../villa/apartmentMirrors';
import { buildHouse02Architecture, buildHouse02Furniture } from '../villa/house02';
import { buildHouse03Architecture, buildHouse03Furniture } from '../villa/house03';
import { buildHouse04Architecture, buildHouse04Furniture } from '../villa/house04';
import { isInteractiveSharedMaterial } from '../villa/interactiveSystems';
import {
  createMaterialLibrary,
  setActiveTvMusicOverlay,
  type MaterialLibrary
} from '../villa/textures';
import type { HouseId, Interactable, PostureState, RoomId } from '../villa/types';
import { livePlayerTransform } from './characterRefinement';
import {
  exitApartmentToFloor4Corridor,
  getApartmentSpecByCode,
  getVillaUIVersion,
  inferVillaActionVerb,
  liveVillaState,
  notifyVillaUI,
  openAndEnterFloor4Apartment,
  showVillaToast,
  subscribeVillaUI,
  triggerKjjmHandReach,
  VILLA_STAGE_ORIGIN
} from './villaApartmentState';

const _box3 = new THREE.Box3();
const _size3 = new THREE.Vector3();
const _meshCenter = new THREE.Vector3();
const _downOrigin = new THREE.Vector3();
const _downDir = new THREE.Vector3(0, -1, 0);
const _worldNorm = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();

export type RoomStreamBucketStage = 1 | 2 | 3 | 4;

interface VirtualLampSource {
  light: THREE.PointLight;
  localPos: THREE.Vector3;
  color: THREE.Color;
}

interface StagedChildEntry {
  obj: THREE.Object3D;
  stage: RoomStreamBucketStage;
  cx: number;
  cz: number;
  textures: THREE.Texture[];
}

export function detectVillaRoom(houseId: HouseId, x: number, z: number): RoomId {
  if (houseId === 'house_04') {
    if (z > 9.35) return 'front_deck';
    // Entire front zone (Z > 3.0, X <= 0.25) is the open-plan Living Room & Main Entrance Door!
    if (z > 3.0 && x <= 0.25) return 'living';
    if (x < -1.75) {
      if (z > -1.6) return 'bedroom_2';
      if (z > -4.2) return 'master_bath';
      return 'master_bedroom';
    }
    if (x <= 0.25) {
      if (z < -4.2) return 'master_bedroom';
      return 'hallway';
    }
    if (z < 1.8) {
      if (x > 2.8 && z < -5.2) return 'laundry';
      return 'courtyard';
    }
    if (x < 2.65) return 'dining';
    return 'kitchen';
  }
  if (houseId === 'house_03') {
    if (z > 8.95) return 'front_deck';
    // Open-plan Living Room & Main Entrance Door span X >= -1.35, Z >= 3.5!
    if (x >= -1.35 && z >= 3.5) return 'living';
    if (x < -1.4) {
      if (z > 3.2) return 'master_bedroom';
      if (z > 0.4) return 'master_bath';
      if (z > -4.2) return 'bedroom_2';
      return 'bedroom_3';
    }
    if (x <= 0.9) {
      if (z < -5.4) return 'closet';
      return 'hallway';
    }
    if (z < -4.2) return 'bedroom_4';
    if (z < 0.4) return 'kitchen';
    if (z < 3.5) return 'dining';
    return 'living';
  }
  if (houseId === 'house_02') {
    if (z > 8.75) return 'front_deck';
    if (x < -0.9) {
      if (z > 3.2) return 'master_bedroom';
      if (z > 0.8) return 'master_bath';
      if (z > -3.2) return 'bedroom_2';
      return 'bedroom_3';
    }
    if (x <= 0.5) {
      if (z < -3.2) return 'bedroom_3';
      if (z > 3.2) return 'living';
      return 'hallway';
    }
    if (z < -5.2 && x < 3.0) return 'bath_3';
    if (z < -4.6 && x >= 3.0) return 'laundry';
    if (z < -0.6) return 'kitchen';
    if (z < 3.0) return 'dining';
    return 'living';
  }
  // House 01: Unified indoor Living Room extends all the way to the South Main Door (Z = +8.4)!
  if (z > 8.55) return 'front_deck';
  if (z > 2.4 && x <= 0.6 && x > -4.8) return 'master_bedroom';
  if (z > 2.4 && x <= -4.8) return 'master_bath';
  if (x <= -1.4 && z >= -2.1 && z <= 2.4) return 'bedroom_2';
  if (x <= -3.6 && z >= -4.0 && z < -2.1) return 'bath_3';
  if (x <= -1.6 && z < -4.0) return 'bedroom_3';
  if (x > -1.6 && x <= 2.6 && z <= -4.2) return 'kitchen';
  if (x > 2.6 && z <= -2.4) return 'dining';
  return 'living';
}

/**
 * Progressive 4-Stage Room-by-Room Streaming Order:
 * 1: Phòng khách & Cửa ra vào (loaded first before 100% entry!)
 * 2: Phòng bếp & Phòng ăn
 * 3: Hệ thống Phòng ngủ & Tủ đồ
 * 4: Phòng vệ sinh / Phòng tắm & Khu giặt
 */
function classifyRoomToStreamStage(room: RoomId): RoomStreamBucketStage {
  switch (room) {
    case 'living':
    case 'hallway':
    case 'front_deck':
      return 1;
    case 'kitchen':
    case 'dining':
      return 2;
    case 'master_bedroom':
    case 'bedroom_2':
    case 'bedroom_3':
    case 'bedroom_4':
    case 'closet':
      return 3;
    case 'master_bath':
    case 'bath_3':
    case 'laundry':
    case 'courtyard':
      return 4;
    default:
      return 1;
  }
}

const STREAM_STAGE_LABELS: Record<RoomStreamBucketStage, string> = {
  1: 'Phòng khách (1/4)',
  2: 'Phòng bếp & Phòng ăn (2/4)',
  3: 'Các Phòng ngủ (3/4)',
  4: 'Phòng vệ sinh & Khu phụ (4/4)'
};

function isDescendantOf(obj: THREE.Object3D | null, ancestor: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

function nextAnimationFrameSlice(delayMs = 0): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }
    window.requestAnimationFrame(() => {
      if (delayMs > 0) {
        window.setTimeout(resolve, delayMs);
      } else {
        resolve();
      }
    });
  });
}

function collectObjectTextures(root: THREE.Object3D): THREE.Texture[] {
  const texSet = new Set<THREE.Texture>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m) continue;
      const rec = m as unknown as Record<string, unknown>;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'alphaMap']) {
        const v = rec[k];
        if (v instanceof THREE.Texture) texSet.add(v);
      }
    }
  });
  return Array.from(texSet);
}

/**
 * Optimizes GPU draw calls, shadow passes & shader stability across an apartment subtree:
 * 1. Extracts individual per-room PointLights into `virtualLamps` and removes them from the WebGL
 *    scene graph so `NUM_POINT_LIGHTS` stays fixed at 3 (ZERO shader recompilation when streaming rooms!).
 *    Because JS closures in furniture builders mutate `light.intensity`, our 3 pooled GPU lights
 *    continue responding 1:1 to every individual lamp switch & master light switch!
 * 2. Disables `castShadow` on small sub-24cm micro-props (plates, cups, handles, rings, petals, trims)
 *    while preserving rich shadows on all primary furniture (sofas, tables, beds, cabinets, doors).
 */
function optimizeSubtreeGpuAndExtractVirtualLamps(
  root: THREE.Object3D,
  virtualLamps: VirtualLampSource[],
  keepCorridorLight = false
): void {
  root.updateMatrixWorld(true);
  const lightsToDetach: THREE.PointLight[] = [];

  root.traverse((obj) => {
    if (obj instanceof THREE.PointLight) {
      if (keepCorridorLight && obj.parent?.name === 'villa-attached-floor4-corridor') {
        // Detach corridor PointLight too into virtual pool so total PointLights stays strictly constant!
      }
      const pos = new THREE.Vector3();
      obj.getWorldPosition(pos);
      virtualLamps.push({
        light: obj,
        localPos: pos.clone(),
        color: obj.color.clone()
      });
      lightsToDetach.push(obj);
      return;
    }

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;

    if (mesh.castShadow) {
      if (!mesh.geometry.boundingBox) {
        mesh.geometry.computeBoundingBox();
      }
      const bb = mesh.geometry.boundingBox;
      if (bb) {
        bb.getSize(_size3);
        const maxDim = Math.max(
          _size3.x * Math.abs(mesh.scale.x),
          _size3.y * Math.abs(mesh.scale.y),
          _size3.z * Math.abs(mesh.scale.z)
        );
        if (maxDim < 0.24) {
          mesh.castShadow = false;
        }
      }
    }
  });

  for (const l of lightsToDetach) {
    l.removeFromParent();
  }
}

/**
 * Mounts and drives the 4th-Floor Luxury Villa Apartments (`401..406` -> `House 01..04`)
 * at `VILLA_STAGE_ORIGIN` (`Y = 36.0m`) with:
 * - Detailed 0%–100% Percentage Loading Panel
 * - Living-Room-first spawn right inside the Main Entrance Door (Floor 4 Corridor outside front door,
 *   dark misty void outside all curtained perimeter windows)
 * - Progressive 4-Stage Room-by-Room Streaming (`Phòng khách` -> `Phòng bếp` -> `Phòng ngủ` -> `Phòng vệ sinh`)
 * - Constant 3-Light Virtualized GPU Pool (zero shader recompilation & silky 60 FPS movement)
 * - Complete `MaterialLibrary` VRAM disposal upon leaving Floor 4!
 */
export function VillaApartmentStage3D({ isSoftwareGl = false }: { isSoftwareGl?: boolean }) {
  const { gl, camera } = useThree();
  useSyncExternalStore(subscribeVillaUI, getVillaUIVersion, getVillaUIVersion);

  const activeCode = liveVillaState.activeApartmentCode;
  const activeHouseId = liveVillaState.activeHouseId;

  const worldGroupRef = useRef<THREE.Group>(null);
  const heldSocketWorldRef = useRef<THREE.Group>(null);
  const roomLightRef = useRef<THREE.PointLight>(null);
  const ceilingFillLightRef = useRef<THREE.PointLight>(null);
  const accentLightARef = useRef<THREE.PointLight>(null);
  const accentLightBRef = useRef<THREE.PointLight>(null);
  const accentLightCRef = useRef<THREE.PointLight>(null);
  const mirrorFaceFillLightRef = useRef<THREE.PointLight>(null);

  const matsRef = useRef<MaterialLibrary | null>(null);
  const audioRef = useRef<VillaAudio | null>(null);
  const archRef = useRef<ArchitectureBuildResult | null>(null);
  const furnRef = useRef<FurnitureBuildResult | null>(null);
  const holdablesRef = useRef<HoldablesBuildResult | null>(null);
  const dynamicHoldablesRef = useRef<HoldableItem[]>([]);
  const interactablesRef = useRef<Interactable[]>([]);
  const hitMeshToInteractableRef = useRef<Map<THREE.Object3D, Interactable>>(new Map());
  const hitMeshListRef = useRef<THREE.Object3D[]>([]);
  const animatedRef = useRef<AnimatedElement[]>([]);
  const virtualLampsRef = useRef<VirtualLampSource[]>([]);
  const stagedChildrenRef = useRef<StagedChildEntry[]>([]);
  const revealedStageRef = useRef<0 | RoomStreamBucketStage>(0);
  const raycasterRef = useRef(new THREE.Raycaster());
  const lastMinimapSyncRef = useRef(0);

  const disposeTree = (root: THREE.Object3D, mats: MaterialLibrary | null) => {
    root.traverse((obj) => {
      const meshLike = obj as THREE.Mesh;
      if (meshLike.geometry && typeof meshLike.geometry.dispose === 'function') {
        meshLike.geometry.dispose();
      }
      const disposeMat = (mat: THREE.Material) => {
        if ((mats && mats.isSharedMaterial(mat)) || isInteractiveSharedMaterial(mat)) return;
        const rec = mat as unknown as Record<string, unknown>;
        for (const k of [
          'map',
          'normalMap',
          'roughnessMap',
          'metalnessMap',
          'bumpMap',
          'emissiveMap',
          'alphaMap',
          'aoMap'
        ]) {
          const v = rec[k];
          if (v instanceof THREE.Texture && !(mats && mats.isSharedTexture(v))) {
            v.dispose();
          }
        }
        mat.dispose();
      };
      if (meshLike.material) {
        if (Array.isArray(meshLike.material)) {
          meshLike.material.forEach(disposeMat);
        } else {
          disposeMat(meshLike.material);
        }
      }
    });
  };

  // Reveal all staged room children up to `targetStage` & pre-upload their textures to GPU
  const revealRoomStageUpTo = (targetStage: RoomStreamBucketStage) => {
    if (targetStage <= revealedStageRef.current) return;
    const entries = stagedChildrenRef.current;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.stage > revealedStageRef.current && entry.stage <= targetStage) {
        for (let t = 0; t < entry.textures.length; t++) {
          gl.initTexture(entry.textures[t]);
        }
        entry.obj.visible = true;
      }
    }
    revealedStageRef.current = targetStage;
    liveVillaState.roomStreamStage = targetStage;
    liveVillaState.roomStreamLabel = targetStage < 4 ? STREAM_STAGE_LABELS[(targetStage + 1) as RoomStreamBucketStage] : '';
    notifyVillaUI();
  };

  useEffect(() => {
    const worldGroup = worldGroupRef.current;
    if (!worldGroup) return;

    let cancelled = false;
    const streamTimers: number[] = [];

    const clearStreamTimers = () => {
      while (streamTimers.length > 0) {
        const id = streamTimers.pop()!;
        window.clearTimeout(id);
      }
    };

    const cleanupHouse = () => {
      clearStreamTimers();
      clearApartmentMirrors();
      audioRef.current?.stopAllLoops();
      setActiveTvMusicOverlay(null);
      if (liveVillaState.heldItem) {
        disposeTree(liveVillaState.heldItem.mesh, matsRef.current);
        liveVillaState.heldItem.mesh.removeFromParent();
        liveVillaState.heldItem = null;
        liveVillaState.heldItemHud = null;
      }
      liveVillaState.posture = null;
      liveVillaState.hovered = null;
      liveVillaState.hoveredPrompt = null;
      liveVillaState.hoveredVerb = null;
      liveVillaState.hoveredCategory = null;
      liveVillaState.colliders = [];

      hitMeshToInteractableRef.current.clear();
      hitMeshListRef.current = [];
      interactablesRef.current = [];
      dynamicHoldablesRef.current = [];
      animatedRef.current = [];
      virtualLampsRef.current = [];
      stagedChildrenRef.current = [];
      revealedStageRef.current = 0;

      if (holdablesRef.current) {
        holdablesRef.current.dispose();
        holdablesRef.current = null;
      }
      while (worldGroup.children.length > 0) {
        const ch = worldGroup.children[0];
        disposeTree(ch, matsRef.current);
        worldGroup.remove(ch);
      }
      archRef.current = null;
      furnRef.current = null;
      gl.renderLists.dispose();
    };

    if (!activeCode) {
      cleanupHouse();
      liveVillaState.triggerInteractFn = null;
      liveVillaState.executeHeldActionFn = null;
      liveVillaState.standUpFn = null;
      liveVillaState.switchHouseFn = null;
      return;
    }

    const aptSpec = getApartmentSpecByCode(activeCode);
    const houseInfo = getHouseInfo(activeHouseId);
    const houseTitle = aptSpec ? `${aptSpec.houseCodeLabel} · Căn ${aptSpec.code}` : houseInfo.code;

    const setLoadProgress = (pct: number, text: string) => {
      if (cancelled) return;
      liveVillaState.isLoadingApartment = true;
      liveVillaState.loadingApartmentCode = activeCode;
      liveVillaState.loadingHouseId = activeHouseId;
      liveVillaState.loadingPercent = pct;
      liveVillaState.loadingStageText = text;
      notifyVillaUI();
    };

    const runAsyncTimeSlicedApartmentLoad = async () => {
      setLoadProgress(24, `Đang dọn VRAM & chuẩn bị thư viện vật liệu PBR cho ${houseTitle}...`);
      await nextAnimationFrameSlice(18);
      if (cancelled) return;

      cleanupHouse();

      if (!matsRef.current) {
        matsRef.current = createMaterialLibrary(gl, isSoftwareGl);
      }
      if (!audioRef.current) {
        audioRef.current = new VillaAudio();
      }
      const mats = matsRef.current;
      const audio = audioRef.current;
      audio.unlock();

      setLoadProgress(44, `Đang dựng kiến trúc tường, rèm cửa & Hành lang Tầng 4 (${houseTitle})...`);
      await nextAnimationFrameSlice(18);
      if (cancelled) return;

      const syncHeldHud = () => {
        const hi = liveVillaState.heldItem;
        if (!hi) {
          liveVillaState.heldItemHud = null;
        } else {
          const raw = hi.getActions();
          const actions = raw.some((a) => a.id === 'drop')
            ? raw
            : [...raw, { id: 'drop', label: 'Đặt xuống bàn' }];
          liveVillaState.heldItemHud = {
            id: hi.id,
            name: hi.name,
            actions
          };
        }
        notifyVillaUI();
      };

      const pickUpItem = (item: HoldableItem) => {
        if (liveVillaState.heldItem === item) return;
        if (liveVillaState.heldItem) {
          dropHeldItem(true);
        }
        liveVillaState.heldItem = item;
        if (heldSocketWorldRef.current) {
          heldSocketWorldRef.current.add(item.mesh);
          item.mesh.position.set(0, 0, 0);
          item.mesh.rotation.set(0, 0, 0);
        }
        triggerKjjmHandReach();
        audio.playCabinet(true);
        showVillaToast(`Kjjm đang cầm ${item.name}`);
        syncHeldHud();
      };

      const detachHeldItem = () => {
        liveVillaState.heldItem = null;
        syncHeldHud();
      };

      const dropHeldItem = (silent = false) => {
        const item = liveVillaState.heldItem;
        if (!item) return;
        liveVillaState.heldItem = null;

        if (!silent && !item.isCooked?.()) {
          const lx = livePlayerTransform.x - VILLA_STAGE_ORIGIN.x;
          const lz = livePlayerTransform.z - VILLA_STAGE_ORIGIN.z;
          const yaw = liveVillaState.localYaw;
          const fwdX = -Math.sin(yaw);
          const fwdZ = -Math.cos(yaw);

          for (const distAhead of [0.58, 0.82, 0.36]) {
            _downOrigin.set(
              VILLA_STAGE_ORIGIN.x + lx + fwdX * distAhead,
              VILLA_STAGE_ORIGIN.y + 1.48,
              VILLA_STAGE_ORIGIN.z + lz + fwdZ * distAhead
            );
            raycasterRef.current.set(_downOrigin, _downDir);
            raycasterRef.current.far = 1.25;
            const hits = raycasterRef.current.intersectObjects(worldGroup.children, true);
            for (const h of hits) {
              if (isDescendantOf(h.object, item.mesh)) continue;
              if (h.object.userData.isHandleProxy || h.object.userData.noShadow) continue;
              if (!h.face) continue;
              _worldNorm.copy(h.face.normal).transformDirection(h.object.matrixWorld);
              const localHitY = h.point.y - VILLA_STAGE_ORIGIN.y;
              if (_worldNorm.y > 0.78 && localHitY > 0.26 && localHitY < 1.35) {
                worldGroup.add(item.mesh);
                item.mesh.position.set(
                  h.point.x - VILLA_STAGE_ORIGIN.x,
                  localHitY + 0.004,
                  h.point.z - VILLA_STAGE_ORIGIN.z
                );
                item.mesh.rotation.set(0, yaw, 0);
                item.onPlacedOnSurface?.(true);
                triggerKjjmHandReach(h.point);
                audio.playPlaceOnTable();
                showVillaToast(`Đã đặt ${item.name} xuống mặt bàn`);
                syncHeldHud();
                return;
              }
            }
          }
        }

        item.homeParent.add(item.mesh);
        item.mesh.visible = true;
        item.onPlacedOnSurface?.(false);
        if (item.isCooked?.()) {
          const counterPos =
            activeHouseId === 'house_04'
              ? item.id === 'fridge_whole_chicken'
                ? new THREE.Vector3(3.58, 0.922, 6.22)
                : new THREE.Vector3(3.58, 0.922, 5.15)
              : activeHouseId === 'house_03'
                ? item.id === 'fridge_whole_chicken'
                  ? new THREE.Vector3(3.15, 0.905, -1.08)
                  : new THREE.Vector3(3.65, 0.905, -1.08)
                : activeHouseId === 'house_02'
                  ? item.id === 'fridge_whole_chicken'
                    ? new THREE.Vector3(4.05, 0.895, -0.85)
                    : new THREE.Vector3(4.55, 0.895, -0.85)
                  : item.id === 'fridge_whole_chicken'
                    ? new THREE.Vector3(0.05, 0.885, -7.45)
                    : new THREE.Vector3(-0.92, 0.885, -5.32);
          item.mesh.position.copy(counterPos);
          item.mesh.rotation.set(0, 0.25, 0);
        } else {
          item.mesh.position.copy(item.homePos);
          item.mesh.rotation.copy(item.homeRot);
        }
        if (!silent) {
          triggerKjjmHandReach();
          audio.playPlaceOnTable();
          showVillaToast(`Đã đặt ${item.name} ${item.returnPlaceLabel ?? 'về vị trí cũ'}`);
        }
        syncHeldHud();
      };

      const enterPosture = (p: PostureState) => {
        liveVillaState.posture = p;
        audio.playSeat(true);
        notifyVillaUI();
      };

      const standUp = () => {
        const p = liveVillaState.posture;
        if (!p) return;
        liveVillaState.posture = null;
        liveVillaState.pendingTeleport = {
          worldX: VILLA_STAGE_ORIGIN.x + p.returnPos.x,
          worldY: VILLA_STAGE_ORIGIN.y,
          worldZ: VILLA_STAGE_ORIGIN.z + p.returnPos.z,
          yaw: p.returnYaw
        };
        audio.playSeat(false);
        notifyVillaUI();
      };

      const furnCallbacks = {
        onEnterPosture: enterPosture,
        onToast: showVillaToast,
        getHeldItem: () => liveVillaState.heldItem,
        onConsumeHeldItem: detachHeldItem,
        onGiveItemToHand: pickUpItem,
        onRegisterHoldable: (item: HoldableItem) => {
          dynamicHoldablesRef.current.push(item);
        }
      };

      // Build Architecture shell (walls, floors, ceilings, curtains, doors, attached Floor 4 corridor, dark window void)
      const arch =
        activeHouseId === 'house_04'
          ? buildHouse04Architecture(mats, audio)
          : activeHouseId === 'house_03'
            ? buildHouse03Architecture(mats, audio)
            : activeHouseId === 'house_02'
              ? buildHouse02Architecture(mats, audio)
              : buildVillaArchitecture(mats, audio, 'house_01');

      arch.ceilingGroup.visible = true;
      arch.ceilingGroup.name = 'mall-ceiling-villa';

      const virtualLamps: VirtualLampSource[] = [];
      optimizeSubtreeGpuAndExtractVirtualLamps(arch.group, virtualLamps, true);

      setLoadProgress(64, `Đang phân vùng nội thất theo phòng: Phòng khách → Bếp → Ngủ → Vệ sinh...`);
      await nextAnimationFrameSlice(18);
      if (cancelled) {
        disposeTree(arch.group, mats);
        return;
      }

      const furn =
        activeHouseId === 'house_04'
          ? buildHouse04Furniture(mats, audio, furnCallbacks, isSoftwareGl)
          : activeHouseId === 'house_03'
            ? buildHouse03Furniture(mats, audio, furnCallbacks, isSoftwareGl)
            : activeHouseId === 'house_02'
              ? buildHouse02Furniture(mats, audio, furnCallbacks, isSoftwareGl)
              : buildVillaFurniture(mats, audio, furnCallbacks, isSoftwareGl, 'house_01');

      optimizeSubtreeGpuAndExtractVirtualLamps(furn.group, virtualLamps, false);

      setLoadProgress(78, `Đang khởi tạo vật dụng tương tác & thiết bị thông minh...`);
      await nextAnimationFrameSlice(16);
      if (cancelled) {
        disposeTree(arch.group, mats);
        disposeTree(furn.group, mats);
        return;
      }

      const holdables = buildHoldableItems(
        mats,
        audio,
        {
          onPickUp: pickUpItem,
          onDrop: () => dropHeldItem(false),
          onUseAnimation: (style) => {
            liveVillaState.useItemStyle = style;
            liveVillaState.useItemTimer = style === 'sip' ? 1.05 : 0.72;
          },
          onToast: showVillaToast,
          toggleLivingTv: () => furn.toggleLivingTv(),
          toggleAllLights: () => {
            const next = !furn.areInteriorLightsOn();
            furn.setAllInteriorLights(next);
            audio.playSwitch(next);
            showVillaToast(next ? 'Đã bật đèn toàn bộ căn hộ' : 'Đã tắt đèn nội thất');
          },
          toggleAllCurtains: () => {
            const next = !arch.areCurtainsDrawn();
            arch.setAllCurtains(next);
            audio.playCurtain(next);
            showVillaToast(next ? 'Đã kéo rèm tất cả cửa sổ' : 'Đã mở toàn bộ rèm cửa sổ');
          },
          toggleChandelier: () => furn.toggleChandelier(),
          onPutInMicrowave: (item) => {
            revealRoomStageUpTo(2);
            const mwX =
              activeHouseId === 'house_04'
                ? 5.36
                : activeHouseId === 'house_03'
                  ? 2.48
                  : activeHouseId === 'house_02'
                    ? 5.6
                    : -0.36;
            const mwZ =
              activeHouseId === 'house_04'
                ? 6.95
                : activeHouseId === 'house_03'
                  ? -3.54
                  : activeHouseId === 'house_02'
                    ? -3.65
                    : -7.62;
            const lx = livePlayerTransform.x - VILLA_STAGE_ORIGIN.x;
            const lz = livePlayerTransform.z - VILLA_STAGE_ORIGIN.z;
            if (Math.hypot(lx - mwX, lz - mwZ) > 4.8) {
              showVillaToast('Hãy bước lại gần lò quay (lò vi sóng) trong bếp để cho gà vào!');
              return;
            }
            triggerKjjmHandReach(
              new THREE.Vector3(VILLA_STAGE_ORIGIN.x + mwX, VILLA_STAGE_ORIGIN.y + 1.15, VILLA_STAGE_ORIGIN.z + mwZ)
            );
            furn.loadIntoMicrowave(item);
            syncHeldHud();
          },
          onPutInOven: (item) => {
            revealRoomStageUpTo(2);
            const ovX =
              activeHouseId === 'house_04'
                ? 5.32
                : activeHouseId === 'house_03'
                  ? 2.48
                  : activeHouseId === 'house_02'
                    ? 5.6
                    : 1.44;
            const ovZ =
              activeHouseId === 'house_04'
                ? 5.75
                : activeHouseId === 'house_03'
                  ? -3.54
                  : activeHouseId === 'house_02'
                    ? -1.52
                    : -7.6;
            const lx = livePlayerTransform.x - VILLA_STAGE_ORIGIN.x;
            const lz = livePlayerTransform.z - VILLA_STAGE_ORIGIN.z;
            if (Math.hypot(lx - ovX, lz - ovZ) > 4.8) {
              showVillaToast('Hãy bước lại gần lò nướng (nồi chiên không dầu) trong bếp để cho đùi gà vào!');
              return;
            }
            triggerKjjmHandReach(
              new THREE.Vector3(VILLA_STAGE_ORIGIN.x + ovX, VILLA_STAGE_ORIGIN.y + 1.1, VILLA_STAGE_ORIGIN.z + ovZ)
            );
            furn.loadIntoOven(item);
            syncHeldHud();
          }
        },
        activeHouseId
      );

      optimizeSubtreeGpuAndExtractVirtualLamps(holdables.group, virtualLamps, false);
      virtualLampsRef.current = virtualLamps;

      // Partition every top-level furniture & holdable object into 4 Progressive Room Stages:
      // Stage 1: Living Room (visible & GPU-warmed immediately!)
      // Stage 2: Kitchen & Dining
      // Stage 3: Bedrooms & Walk-in Closet
      // Stage 4: Bathrooms, Laundry & Courtyard
      const stagedEntries: StagedChildEntry[] = [];
      const partitionChildren = (parentGroup: THREE.Group) => {
        parentGroup.updateMatrixWorld(true);
        for (let i = 0; i < parentGroup.children.length; i++) {
          const ch = parentGroup.children[i];
          _box3.setFromObject(ch);
          let cx = ch.position.x;
          let cz = ch.position.z;
          if (!_box3.isEmpty()) {
            _box3.getCenter(_meshCenter);
            cx = _meshCenter.x;
            cz = _meshCenter.z;
          }
          const room = detectVillaRoom(activeHouseId, cx, cz);
          const stage = classifyRoomToStreamStage(room);
          // Hide Stages 2, 3, 4 initially so Stage 1 (Living Room) loads & renders with zero stall!
          ch.visible = stage === 1;
          stagedEntries.push({
            obj: ch,
            stage,
            cx,
            cz,
            textures: collectObjectTextures(ch)
          });
        }
      };
      partitionChildren(furn.group);
      partitionChildren(holdables.group);
      stagedChildrenRef.current = stagedEntries;

      worldGroup.add(arch.group, furn.group, holdables.group);
      archRef.current = arch;
      furnRef.current = furn;
      holdablesRef.current = holdables;

      liveVillaState.colliders = [...arch.colliders, ...furn.colliders];
      const allInteractables = [
        ...holdables.interactables,
        ...arch.interactables,
        ...furn.interactables
      ];
      interactablesRef.current = allInteractables;
      animatedRef.current = [...arch.animated, ...furn.animated];

      allInteractables.forEach((it) => {
        it.hitMeshes.forEach((m) => {
          hitMeshToInteractableRef.current.set(m, it);
          hitMeshListRef.current.push(m);
        });
      });

      // Ensure Kjjm spawns directly inside the Living Room at the Main Entrance Door!
      if (aptSpec) {
        liveVillaState.currentRoom = 'living';
        liveVillaState.localX = aptSpec.interiorEntryLocalX;
        liveVillaState.localZ = aptSpec.interiorEntryLocalZ;
        liveVillaState.localYaw = aptSpec.interiorEntryYaw;
        liveVillaState.pendingTeleport = {
          worldX: VILLA_STAGE_ORIGIN.x + aptSpec.interiorEntryLocalX,
          worldY: VILLA_STAGE_ORIGIN.y,
          worldZ: VILLA_STAGE_ORIGIN.z + aptSpec.interiorEntryLocalZ,
          yaw: aptSpec.interiorEntryYaw
        };
      }

      setLoadProgress(92, `Đang nạp Phòng khách (1/4) & biên dịch Shader GPU...`);
      await nextAnimationFrameSlice(16);
      if (cancelled) return;

      // Pre-upload Stage 1 (Living Room) textures & compile GPU shaders before dismissing loading bar!
      revealedStageRef.current = 1;
      liveVillaState.roomStreamStage = 1;
      liveVillaState.roomStreamLabel = STREAM_STAGE_LABELS[2];
      for (let i = 0; i < stagedEntries.length; i++) {
        if (stagedEntries[i].stage === 1) {
          for (const tex of stagedEntries[i].textures) {
            gl.initTexture(tex);
          }
        }
      }
      if (!isSoftwareGl) {
        gl.compile(worldGroup, camera);
      }

      liveVillaState.triggerInteractFn = () => {
        const target = liveVillaState.hovered;
        if (!target) return;
        if (target.hitMeshes.length > 0) {
          _box3.setFromObject(target.hitMeshes[0]);
          if (!_box3.isEmpty()) {
            _box3.getCenter(_meshCenter);
            triggerKjjmHandReach(_meshCenter);
          } else {
            target.hitMeshes[0].getWorldPosition(_meshCenter);
            triggerKjjmHandReach(_meshCenter);
          }
        } else {
          triggerKjjmHandReach();
        }
        target.interact();
        syncHeldHud();
      };

      liveVillaState.executeHeldActionFn = (actionId: string) => {
        if (!liveVillaState.heldItem) return;
        if (actionId === 'drop') {
          dropHeldItem(false);
          return;
        }
        liveVillaState.heldItem.executeAction(actionId);
        syncHeldHud();
      };

      liveVillaState.standUpFn = standUp;
      liveVillaState.switchHouseFn = (nextHouseId: HouseId) => {
        const matchingApt =
          nextHouseId === 'house_01'
            ? '401'
            : nextHouseId === 'house_02'
              ? '402'
              : nextHouseId === 'house_03'
                ? '403'
                : '404';
        openAndEnterFloor4Apartment(matchingApt);
      };

      setLoadProgress(100, `Hoàn tất 100%! Bước vào Phòng khách ${houseTitle}`);
      audio.playApplianceChime(true);
      await nextAnimationFrameSlice(140);
      if (cancelled) return;

      liveVillaState.isLoadingApartment = false;
      liveVillaState.loadingApartmentCode = null;
      showVillaToast(`Đã vào Phòng khách · ${aptSpec?.title ?? houseTitle}`);
      notifyVillaUI();

      // Progressive Time-Sliced Background Streaming for Stages 2 -> 3 -> 4:
      // Stage 2: Phòng bếp & Phòng ăn -> Stage 3: Phòng ngủ -> Stage 4: Phòng vệ sinh
      const scheduleStage = (stage: RoomStreamBucketStage, delayMs: number) => {
        const tid = window.setTimeout(() => {
          if (cancelled) return;
          window.requestAnimationFrame(() => {
            if (cancelled) return;
            revealRoomStageUpTo(stage);
          });
        }, delayMs);
        streamTimers.push(tid);
      };
      scheduleStage(2, 220); // Phòng bếp & Phòng ăn
      scheduleStage(3, 480); // Các Phòng ngủ
      scheduleStage(4, 740); // Phòng vệ sinh & Khu phụ
    };

    void runAsyncTimeSlicedApartmentLoad();

    return () => {
      cancelled = true;
      cleanupHouse();
    };
  }, [activeCode, activeHouseId, camera, gl, isSoftwareGl]);

  // Dispose entire MaterialLibrary (all normal maps, marble/wood/fabric CanvasTextures & PBR materials)
  // when VillaApartmentStage3D unmounts upon leaving Floor 4 back to Floor 1 or Floor 2!
  useEffect(() => {
    return () => {
      audioRef.current?.stopAllLoops();
      if (matsRef.current) {
        matsRef.current.dispose();
        matsRef.current = null;
      }
      gl.renderLists.dispose();
    };
  }, [gl]);

  // Direct click/tap on 3D interactive switches/handles/items + keyboard [E]/[Q]/[G] inside Villa!
  useEffect(() => {
    if (!activeCode) return;

    const isBlocked = (item: Interactable): boolean => {
      const held = liveVillaState.heldItem;
      if (held && item.hitMeshes.some((hm) => isDescendantOf(hm, held.mesh))) return true;
      for (const dyn of dynamicHoldablesRef.current) {
        if (item.hitMeshes.some((hm) => isDescendantOf(hm, dyn.mesh))) {
          if (held === dyn || dyn.mountedInAppliance) return true;
        }
      }
      if (item.category !== 'pickup') return false;
      const hi = holdablesRef.current?.items.find((x) => `pickup_${x.id}` === item.id);
      if (!hi) return false;
      if (held === hi || hi.mountedInAppliance) return true;
      if (item.id.startsWith('pickup_fridge_') && furnRef.current && !furnRef.current.isFridgeOpen()) {
        if (hi.mesh.parent === hi.homeParent) return true;
      }
      return false;
    };

    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.target !== gl.domElement || liveVillaState.isLoadingApartment) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) return;
      const rect = gl.domElement.getBoundingClientRect();
      _pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycasterRef.current.setFromCamera(_pointerNdc, camera);
      raycasterRef.current.far = 4.6;
      const hits = raycasterRef.current.intersectObjects(hitMeshListRef.current, false);
      for (const h of hits) {
        if (!h.object.visible) continue;
        const it = hitMeshToInteractableRef.current.get(h.object);
        if (!it || isBlocked(it)) continue;
        const distToPlayer = Math.hypot(
          h.point.x - livePlayerTransform.x,
          h.point.z - livePlayerTransform.z
        );
        if (distToPlayer <= 2.65) {
          triggerKjjmHandReach(h.point);
          it.interact();
          notifyVillaUI();
          return;
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!liveVillaState.activeApartmentCode || liveVillaState.isLoadingApartment) return;
      if (e.code === 'KeyE') {
        liveVillaState.triggerInteractFn?.();
      } else if (e.code === 'KeyQ' && liveVillaState.heldItem) {
        liveVillaState.executeHeldActionFn?.('drop');
      } else if ((e.code === 'Space' || e.code === 'KeyF') && liveVillaState.posture) {
        e.preventDefault();
        liveVillaState.standUpFn?.();
      }
    };

    gl.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      gl.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeCode, camera, gl.domElement]);

  useFrame(({ clock }, rawDelta) => {
    if (!liveVillaState.activeApartmentCode || liveVillaState.isLoadingApartment) return;
    const dt = Math.min(rawDelta, 0.05);
    const elapsed = clock.getElapsedTime();

    // 1. Track Kjjm's Villa-local position & current room
    const lx = livePlayerTransform.x - VILLA_STAGE_ORIGIN.x;
    const lz = livePlayerTransform.z - VILLA_STAGE_ORIGIN.z;
    liveVillaState.localX = lx;
    liveVillaState.localZ = lz;

    // Seamless walk-out exit if Kjjm opens the main front door and steps out into the Floor 4 Corridor!
    const aptSpec = getApartmentSpecByCode(liveVillaState.activeApartmentCode);
    const walkOutZ = aptSpec ? aptSpec.corridorWalkOutZ : 9.45;
    if (!liveVillaState.pendingTeleport && lz > walkOutZ) {
      exitApartmentToFloor4Corridor();
      return;
    }

    const room = detectVillaRoom(liveVillaState.activeHouseId, lx, lz);
    const roomChanged = room !== liveVillaState.currentRoom;
    liveVillaState.currentRoom = room;

    // Demand-driven preemption: if Kjjm walks into or near an unrevealed room stage early, mount it immediately!
    if (revealedStageRef.current > 0 && revealedStageRef.current < 4) {
      const neededStage = classifyRoomToStreamStage(room);
      if (neededStage > revealedStageRef.current) {
        revealRoomStageUpTo(neededStage);
      } else {
        const entries = stagedChildrenRef.current;
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (e.stage > revealedStageRef.current) {
            const d2 = (e.cx - lx) * (e.cx - lx) + (e.cz - lz) * (e.cz - lz);
            if (d2 < 22.0) {
              revealRoomStageUpTo(e.stage);
              break;
            }
          }
        }
      }
    }

    // 2. Step Villa animated elements
    const anims = animatedRef.current;
    for (let i = 0; i < anims.length; i++) {
      anims[i].update(dt, elapsed);
    }

    // 3. Step Kjjm hand reach & held-item use animation timers
    if (liveVillaState.reachTimer > 0) {
      liveVillaState.reachTimer = Math.max(0, liveVillaState.reachTimer - dt);
    }
    if (liveVillaState.useItemTimer > 0) {
      liveVillaState.useItemTimer = Math.max(0, liveVillaState.useItemTimer - dt);
    }

    // 4. Smart Constant 5-Light Virtualized GPU Pool (2 Bright Room Ceiling Lights + 3 Nearest Active Virtual Task/LED Lamps!)
    const lightsOn = furnRef.current ? furnRef.current.areInteriorLightsOn() : true;
    if (roomLightRef.current) {
      roomLightRef.current.position.x = THREE.MathUtils.damp(roomLightRef.current.position.x, lx, 6.5, dt);
      roomLightRef.current.position.y = 2.76;
      roomLightRef.current.position.z = THREE.MathUtils.damp(roomLightRef.current.position.z, lz, 6.5, dt);
      roomLightRef.current.intensity = THREE.MathUtils.damp(
        roomLightRef.current.intensity,
        lightsOn ? 4.35 : 0.45,
        6.5,
        dt
      );
    }
    if (ceilingFillLightRef.current) {
      ceilingFillLightRef.current.position.x = THREE.MathUtils.damp(
        ceilingFillLightRef.current.position.x,
        lx * 0.48,
        5.5,
        dt
      );
      ceilingFillLightRef.current.position.y = 2.82;
      ceilingFillLightRef.current.position.z = THREE.MathUtils.damp(
        ceilingFillLightRef.current.position.z,
        lz * 0.48,
        5.5,
        dt
      );
      ceilingFillLightRef.current.intensity = THREE.MathUtils.damp(
        ceilingFillLightRef.current.intensity,
        lightsOn ? 2.65 : 0.28,
        6.0,
        dt
      );
    }

    const vLamps = virtualLampsRef.current;
    let bestA: VirtualLampSource | null = null;
    let bestAD2 = Infinity;
    let bestB: VirtualLampSource | null = null;
    let bestBD2 = Infinity;
    let bestC: VirtualLampSource | null = null;
    let bestCD2 = Infinity;

    for (let i = 0; i < vLamps.length; i++) {
      const vl = vLamps[i];
      if (vl.light.intensity <= 0.04) continue;
      const dx = vl.localPos.x - lx;
      const dz = vl.localPos.z - lz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestAD2) {
        bestC = bestB;
        bestCD2 = bestBD2;
        bestB = bestA;
        bestBD2 = bestAD2;
        bestA = vl;
        bestAD2 = d2;
      } else if (d2 < bestBD2) {
        bestC = bestB;
        bestCD2 = bestBD2;
        bestB = vl;
        bestBD2 = d2;
      } else if (d2 < bestCD2) {
        bestC = vl;
        bestCD2 = d2;
      }
    }

    if (accentLightARef.current) {
      if (bestA) {
        accentLightARef.current.position.lerp(bestA.localPos, Math.min(1, dt * 8));
        accentLightARef.current.color.lerp(bestA.color, Math.min(1, dt * 8));
        accentLightARef.current.intensity = THREE.MathUtils.damp(
          accentLightARef.current.intensity,
          Math.min(3.2, bestA.light.intensity * 1.25),
          7,
          dt
        );
      } else {
        accentLightARef.current.intensity = THREE.MathUtils.damp(accentLightARef.current.intensity, 0, 7, dt);
      }
    }

    if (accentLightBRef.current) {
      if (bestB) {
        accentLightBRef.current.position.lerp(bestB.localPos, Math.min(1, dt * 8));
        accentLightBRef.current.color.lerp(bestB.color, Math.min(1, dt * 8));
        accentLightBRef.current.intensity = THREE.MathUtils.damp(
          accentLightBRef.current.intensity,
          Math.min(2.8, bestB.light.intensity * 1.2),
          7,
          dt
        );
      } else {
        accentLightBRef.current.intensity = THREE.MathUtils.damp(accentLightBRef.current.intensity, 0, 7, dt);
      }
    }

    if (accentLightCRef.current) {
      if (bestC) {
        accentLightCRef.current.position.lerp(bestC.localPos, Math.min(1, dt * 8));
        accentLightCRef.current.color.lerp(bestC.color, Math.min(1, dt * 8));
        accentLightCRef.current.intensity = THREE.MathUtils.damp(
          accentLightCRef.current.intensity,
          Math.min(2.5, bestC.light.intensity * 1.15),
          7,
          dt
        );
      } else {
        accentLightCRef.current.intensity = THREE.MathUtils.damp(accentLightCRef.current.intensity, 0, 7, dt);
      }
    }

    // 4B. Proximity-activate live planar optical Reflector mirrors & frontal beauty fill light on Kjjm!
    const mirrorFill = updateApartmentMirrorsForPlayer(
      livePlayerTransform.x,
      livePlayerTransform.y,
      livePlayerTransform.z
    );
    if (mirrorFaceFillLightRef.current) {
      if (mirrorFill.activeFillPos && mirrorFill.fillIntensity > 0.05) {
        mirrorFaceFillLightRef.current.position.set(
          mirrorFill.activeFillPos.x - VILLA_STAGE_ORIGIN.x,
          mirrorFill.activeFillPos.y - VILLA_STAGE_ORIGIN.y,
          mirrorFill.activeFillPos.z - VILLA_STAGE_ORIGIN.z
        );
        mirrorFaceFillLightRef.current.intensity = THREE.MathUtils.damp(
          mirrorFaceFillLightRef.current.intensity,
          mirrorFill.fillIntensity,
          9,
          dt
        );
      } else {
        mirrorFaceFillLightRef.current.intensity = THREE.MathUtils.damp(
          mirrorFaceFillLightRef.current.intensity,
          0,
          9,
          dt
        );
      }
    }

    // 5. Smart 3rd-person proximity + facing cone interactable detection around Kjjm
    const playerWorldX = livePlayerTransform.x;
    const playerWorldY = livePlayerTransform.y + 1.05;
    const playerWorldZ = livePlayerTransform.z;
    const fwdX = -Math.sin(liveVillaState.localYaw);
    const fwdZ = -Math.cos(liveVillaState.localYaw);

    let bestItem: Interactable | null = null;
    let bestScore = Infinity;

    const held = liveVillaState.heldItem;
    const list = interactablesRef.current;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it.hitMeshes.length) continue;
      if (held && it.hitMeshes.some((hm) => isDescendantOf(hm, held.mesh))) continue;
      if (it.category === 'pickup') {
        const hi = holdablesRef.current?.items.find((x) => `pickup_${x.id}` === it.id);
        if (hi) {
          if (held === hi || hi.mountedInAppliance) continue;
          if (
            it.id.startsWith('pickup_fridge_') &&
            furnRef.current &&
            !furnRef.current.isFridgeOpen() &&
            hi.mesh.parent === hi.homeParent
          ) {
            continue;
          }
        }
      }

      const maxD = Math.max(1.85, it.maxDistance ?? 1.85);
      for (let mIdx = 0; mIdx < it.hitMeshes.length; mIdx++) {
        const hm = it.hitMeshes[mIdx];
        if (!hm.visible) continue;
        hm.getWorldPosition(_meshCenter);
        const dx = _meshCenter.x - playerWorldX;
        const dy = (_meshCenter.y - playerWorldY) * 0.55;
        const dz = _meshCenter.z - playerWorldZ;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > maxD) continue;

        const horizLen = Math.hypot(dx, dz) || 1;
        const align = (dx / horizLen) * fwdX + (dz / horizLen) * fwdZ;
        if (align < -0.25 && dist > 1.05) continue;
        const score = dist * (1.35 - align * 0.45);
        if (score < bestScore) {
          bestScore = score;
          bestItem = it;
        }
      }
    }

    const nextPrompt = bestItem ? bestItem.getPrompt() : null;
    const nextVerb = bestItem ? inferVillaActionVerb(bestItem) : null;
    const nextCat = bestItem ? bestItem.category : null;
    const hoverChanged =
      bestItem?.id !== liveVillaState.hovered?.id || nextPrompt !== liveVillaState.hoveredPrompt;

    if (hoverChanged) {
      liveVillaState.hovered = bestItem;
      liveVillaState.hoveredPrompt = nextPrompt;
      liveVillaState.hoveredVerb = nextVerb;
      liveVillaState.hoveredCategory = nextCat;
    }

    // 6. Keep held 3D item cleanly positioned in front of Kjjm's right hand
    if (heldSocketWorldRef.current && liveVillaState.heldItem) {
      if (!heldSocketWorldRef.current.userData.syncedByPlayerRig) {
        heldSocketWorldRef.current.position.set(
          playerWorldX + fwdX * 0.34 + fwdZ * -0.18,
          livePlayerTransform.y + 1.02,
          playerWorldZ + fwdZ * 0.34 + fwdX * 0.18
        );
      }
      heldSocketWorldRef.current.userData.syncedByPlayerRig = false;
    }

    if (hoverChanged || roomChanged || elapsed - lastMinimapSyncRef.current > 0.08) {
      lastMinimapSyncRef.current = elapsed;
      notifyVillaUI();
    }
  });

  useEffect(() => {
    (liveVillaState as unknown as { heldSocketGroup: THREE.Group | null }).heldSocketGroup =
      heldSocketWorldRef.current;
    return () => {
      (liveVillaState as unknown as { heldSocketGroup: THREE.Group | null }).heldSocketGroup = null;
    };
  }, []);

  return (
    <>
      <group
        ref={worldGroupRef}
        position={[VILLA_STAGE_ORIGIN.x, VILLA_STAGE_ORIGIN.y, VILLA_STAGE_ORIGIN.z]}
        name="villa-apartment-3d-stage"
      />
      {activeCode && (
        <group
          position={[VILLA_STAGE_ORIGIN.x, VILLA_STAGE_ORIGIN.y, VILLA_STAGE_ORIGIN.z]}
          name="villa-apartment-lights"
        >
          <hemisphereLight args={[0xfff7e8, 0x5c4b3c, 1.08]} />
          <pointLight
            ref={roomLightRef}
            position={[0, 2.76, 6.5]}
            color="#ffeed0"
            intensity={4.35}
            distance={19.5}
            decay={1.35}
          />
          <pointLight
            ref={ceilingFillLightRef}
            position={[0, 2.82, 0]}
            color="#fff5e0"
            intensity={2.65}
            distance={22.0}
            decay={1.35}
          />
          <pointLight
            ref={accentLightARef}
            position={[2.5, 1.8, 5.5]}
            color="#ffe4ad"
            intensity={2.2}
            distance={11.5}
            decay={1.65}
          />
          <pointLight
            ref={accentLightBRef}
            position={[-2.5, 1.8, 5.5]}
            color="#ffe9bf"
            intensity={2.0}
            distance={11.5}
            decay={1.65}
          />
          <pointLight
            ref={accentLightCRef}
            position={[0, 1.8, -5.5]}
            color="#fff0cf"
            intensity={1.8}
            distance={11.5}
            decay={1.65}
          />
          <pointLight
            ref={mirrorFaceFillLightRef}
            position={[0, 1.56, 0]}
            color="#fff8ee"
            intensity={0}
            distance={4.8}
            decay={1.45}
          />
        </group>
      )}
      {/* World-space held-item socket driven 1:1 by Kjjm's right hand (`hand_r`) in PlayerCharacter.tsx! */}
      <group ref={heldSocketWorldRef} name="kjjm-villa-held-item-socket" />
    </>
  );
}
