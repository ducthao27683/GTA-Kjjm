import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HouseId, Interactable } from './types';
import { AnimatedElement } from './architecture';
import { VillaAudio } from './audio';
import { HoldableItem } from './holdables';
import {
  createBlendedTeaPorcelainMaterial,
  MaterialLibrary,
  setActiveTvMusicOverlay,
} from './textures';

function rBox(w: number, h: number, d: number, r = 0.015, segs = 2): RoundedBoxGeometry {
  const safeR = Math.min(r, Math.min(w, h, d) * 0.45);
  return new RoundedBoxGeometry(w, h, d, segs, safeR);
}

/**
 * Shared invisible raycast hit-proxy material for door, cabinet, drawer, wardrobe & fridge handles.
 * Keeps `mesh.visible = true` so THREE.Raycaster intersects it while writing zero color/depth pixels.
 */
export const SHARED_HANDLE_HIT_MAT = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: 0,
  depthWrite: false,
  colorWrite: false,
});

export function isInteractiveSharedMaterial(mat: THREE.Material): boolean {
  return mat === SHARED_HANDLE_HIT_MAT;
}

/**
 * Attaches an invisible close-range raycast bounding box around a door/cabinet/fridge handle
 * so interaction prompts ONLY appear when the player aims near the handle (`trỏ gần tay nắm mở`).
 */
export function addHandleHitProxy(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  sx = 0.2,
  sy = 0.28,
  sz = 0.18,
): THREE.Mesh {
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), SHARED_HANDLE_HIT_MAT);
  proxy.position.set(x, y, z);
  proxy.userData.isHandleProxy = true;
  proxy.userData.noShadow = true;
  parent.add(proxy);
  return proxy;
}

/** Controller exposed by `createDoubleKitchenSink` so dirty bowls/plates can be washed, foamed & rinsed */
export interface SinkDishWashController {
  placeDirtyDish: (kind: 'bowl' | 'plate') => boolean;
  applyDishSoap: () => boolean;
  rinseClean: () => boolean;
  isWaterOn: () => boolean;
  hasDirtyDish: () => boolean;
  isSoapy: () => boolean;
  hasCleanDish: () => boolean;
  takeCleanDish: () => 'bowl' | 'plate' | null;
}

export interface InteractiveSystemCallbacks {
  onToast: (msg: string) => void;
  getHeldItem: () => HoldableItem | null;
  onConsumeHeldItem: () => void;
  onGiveItemToHand: (item: HoldableItem) => void;
  onDropHeldItem?: () => void;
  onRegisterHoldable?: (item: HoldableItem) => void;
}

/** Builds a hollow concave LatheGeometry vessel (bowl, plate, frying pan, soup pot, teacup) */
function createConcaveVesselGeo(
  bottomR: number,
  topR: number,
  height: number,
  wallThick: number,
  floorThick: number,
  segs = 26,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0001, 0),
    new THREE.Vector2(bottomR, 0),
    new THREE.Vector2(topR, height),
    new THREE.Vector2(Math.max(0.004, topR - wallThick), height),
    new THREE.Vector2(Math.max(0.003, bottomR - wallThick * 0.85), floorThick),
    new THREE.Vector2(0.0001, floorThick),
  ];
  const geo = new THREE.LatheGeometry(pts, segs);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 1. MÁY GIẶT TƯƠNG TÁC (Bảng điều khiển trên nóc + Mở nắp + Cho quần áo + Giặt)
// ============================================================================
export function createInteractiveWasher(opts: {
  idPrefix: string;
  parent: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  rotY: number;
  basketOffset?: [number, number, number];
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  animated: AnimatedElement[];
  callbacks: InteractiveSystemCallbacks;
}): THREE.Group {
  const {
    idPrefix,
    parent,
    x,
    y,
    z,
    rotY,
    basketOffset = [0.48, 0, 0.04],
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  } = opts;

  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.rotation.y = rotY;
  parent.add(root);

  // Main appliance cabinet (hollow drum alcove carved visually with dark recessed cavity)
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf3f5f8,
    roughness: 0.26,
    metalness: 0.12,
  });
  const mainBody = new THREE.Mesh(rBox(0.6, 0.84, 0.56, 0.022, 3), bodyMat);
  mainBody.position.set(0, 0.42, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  root.add(mainBody);

  // Leveling feet
  [
    [-0.25, -0.23],
    [0.25, -0.23],
    [-0.25, 0.23],
    [0.25, 0.23],
  ].forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.025, 10), mats.matteBlackMetal);
    foot.position.set(fx, 0.012, fz);
    root.add(foot);
  });

  // Top-mounted slanted control console ("bảng điều khiển trên nóc")
  const topDeck = new THREE.Mesh(rBox(0.58, 0.035, 0.54, 0.01, 2), mats.stainlessSteel);
  topDeck.position.set(0, 0.85, 0);
  root.add(topDeck);

  const topConsole = new THREE.Group();
  topConsole.position.set(0, 0.895, -0.14);
  topConsole.rotation.x = 0.26;
  root.add(topConsole);

  const consoleHousing = new THREE.Mesh(rBox(0.56, 0.085, 0.16, 0.014, 2), mats.matteBlackMetal);
  consoleHousing.castShadow = true;
  topConsole.add(consoleHousing);

  // Rotary wash program dial on top panel
  const programDial = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.024, 18), mats.chrome);
  programDial.position.set(-0.17, 0.048, 0.01);
  const dialTick = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.012, 0.02), mats.brushedBrass);
  dialTick.position.set(-0.17, 0.058, 0.016);
  topConsole.add(programDial, dialTick);

  // Glowing LED cycle status screen on top panel
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x162836,
    emissive: 0x28b8ff,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const ledScreen = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.058), ledMat);
  ledScreen.position.set(0.0, 0.045, 0.01);
  topConsole.add(ledScreen);

  // Tactile Wash Start/Stop button + mode buttons on top panel
  const startBtnMat = new THREE.MeshStandardMaterial({
    color: 0x2fb67c,
    emissive: 0x1d8a5b,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  const startBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 16), startBtnMat);
  startBtn.position.set(0.18, 0.048, 0.012);
  topConsole.add(startBtn);

  [-0.08, 0.09, 0.13].forEach((bx) => {
    const miniBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.014, 12), mats.brushedBrass);
    miniBtn.position.set(bx, 0.046, 0.032);
    topConsole.add(miniBtn);
  });

  const panelProxy = addHandleHitProxy(topConsole, 0, 0.05, 0.01, 0.56, 0.14, 0.22);

  // Recessed inner drum cavity & spinning stainless steel drum
  const drumCavity = new THREE.Mesh(
    new THREE.CylinderGeometry(0.205, 0.205, 0.08, 26),
    new THREE.MeshStandardMaterial({ color: 0x14181e, roughness: 0.7, metalness: 0.35 }),
  );
  drumCavity.rotation.x = Math.PI / 2;
  drumCavity.position.set(0, 0.42, 0.252);
  root.add(drumCavity);

  const drumSpinner = new THREE.Group();
  drumSpinner.position.set(0, 0.42, 0.255);
  root.add(drumSpinner);

  const innerDrumRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.175, 0.016, 10, 26),
    mats.stainlessSteel,
  );
  drumSpinner.add(innerDrumRing);

  for (let p = 0; p < 3; p++) {
    const a = (p / 3) * Math.PI * 2;
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, 0.05), mats.chrome);
    paddle.position.set(Math.cos(a) * 0.145, Math.sin(a) * 0.145, -0.01);
    paddle.rotation.z = a;
    drumSpinner.add(paddle);
  }

  // Clothes inside drum (visible once loaded)
  const drumClothes = new THREE.Group();
  drumClothes.visible = false;
  const clothMats = [mats.velvetEmerald, mats.velvetCrimson, mats.linenCream, mats.velvetGold];
  clothMats.forEach((cm, idx) => {
    const a = idx * 1.55;
    const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 1), cm);
    lump.scale.set(1.15, 0.78, 0.65);
    lump.position.set(Math.cos(a) * 0.065, Math.sin(a) * 0.055 - 0.02, 0.006);
    drumClothes.add(lump);
  });
  drumSpinner.add(drumClothes);

  // Translucent soapy water vortex inside drum during wash
  const soapyWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0xbfeaff,
    roughness: 0.12,
    transparent: true,
    opacity: 0.58,
    clearcoat: 0.9,
  });
  const soapyWater = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.016, 22), soapyWaterMat);
  soapyWater.rotation.x = Math.PI / 2;
  soapyWater.position.set(0, 0.39, 0.272);
  soapyWater.visible = false;
  root.add(soapyWater);

  // Hinged front glass door/lid ("mở nắp") pivoted on left bezel edge
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.21, 0.42, 0.285);
  root.add(doorPivot);

  const doorGroup = new THREE.Group();
  doorGroup.position.set(0.21, 0, 0);
  doorPivot.add(doorGroup);

  const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.026, 12, 28), mats.chrome);
  const glassDome = new THREE.Mesh(
    new THREE.CircleGeometry(0.185, 26),
    mats.frostedGlass,
  );
  glassDome.position.z = 0.008;
  const doorHandle = new THREE.Mesh(rBox(0.032, 0.12, 0.035, 0.008, 2), mats.matteBlackMetal);
  doorHandle.position.set(0.195, 0, 0.024);
  doorGroup.add(outerBezel, glassDome, doorHandle);

  const doorHandleProxy = addHandleHitProxy(doorGroup, 0.195, 0, 0.03, 0.16, 0.24, 0.16);

  // Wicker laundry basket beside washer with pickable clothes bundle
  const basketGroup = new THREE.Group();
  basketGroup.position.set(basketOffset[0], basketOffset[1], basketOffset[2]);
  root.add(basketGroup);

  const basketBody = new THREE.Mesh(
    createConcaveVesselGeo(0.14, 0.185, 0.28, 0.018, 0.018, 20),
    mats.potWood,
  );
  basketBody.castShadow = true;
  basketBody.receiveShadow = true;
  basketGroup.add(basketBody);

  // Pickable Laundry Clothes Bundle (`HoldableItem`)
  const laundryMesh = new THREE.Group();
  [
    { y: 0.025, mat: mats.velvetCrimson, rot: 0.1 },
    { y: 0.062, mat: mats.linenCream, rot: -0.18 },
    { y: 0.098, mat: mats.velvetEmerald, rot: 0.08 },
  ].forEach((layer) => {
    const folded = new THREE.Mesh(rBox(0.21, 0.038, 0.16, 0.014, 2), layer.mat);
    folded.position.y = layer.y;
    folded.rotation.y = layer.rot;
    folded.castShadow = true;
    laundryMesh.add(folded);
  });

  let lidOpen = false;
  let hasClothes = false;
  let isWashing = false;
  let washDone = false;
  let washTimer = 0;

  const laundryItem: HoldableItem = {
    id: `${idPrefix}_laundry_bundle`,
    name: 'Quần áo cần giặt',
    mesh: laundryMesh,
    homeParent: basketGroup,
    homePos: new THREE.Vector3(0, 0.16, 0),
    homeRot: new THREE.Euler(0, 0, 0),
    handOffset: new THREE.Vector3(0.02, 0.02, -0.05),
    handRot: new THREE.Euler(0.1, 0.2, 0),
    keepUpright: true,
    returnPlaceLabel: 'vào lại giỏ đồ giặt',
    getActions: () => {
      if (lidOpen && !hasClothes && !isWashing) {
        return [{ id: 'load_washer', label: 'Cho quần áo vào máy giặt' }];
      }
      return [];
    },
    executeAction: (actionId) => {
      if (actionId === 'load_washer') {
        loadClothesIntoDrum();
      }
    },
  };

  laundryMesh.position.copy(laundryItem.homePos);
  basketGroup.add(laundryMesh);
  callbacks.onRegisterHoldable?.(laundryItem);

  const loadClothesIntoDrum = () => {
    if (!lidOpen) {
      callbacks.onToast('Hãy mở nắp máy giặt trước khi cho quần áo vào');
      return;
    }
    if (isWashing) return;
    if (callbacks.getHeldItem()?.id === laundryItem.id) {
      callbacks.onConsumeHeldItem();
    }
    laundryItem.mountedInAppliance = true;
    laundryMesh.visible = false;
    hasClothes = true;
    washDone = false;
    drumClothes.visible = true;
    audio.playClothRustle();
    callbacks.onToast('Đã cho quần áo vào lồng máy giặt — đóng nắp và bấm Giặt trên nóc máy');
  };

  // Pick up clothes bundle from basket
  interactables.push({
    id: `${idPrefix}_pickup_laundry`,
    name: 'Quần áo trong giỏ',
    category: 'pickup',
    hitMeshes: [laundryMesh, basketBody],
    maxDistance: 1.6,
    getVerb: () => (hasClothes ? 'Dùng' : 'Cầm'),
    getPrompt: () =>
      hasClothes
        ? 'Quần áo đang ở trong máy giặt'
        : 'Cầm quần áo cho vào máy giặt',
    interact: () => {
      if (hasClothes) {
        callbacks.onToast('Quần áo đã được cho vào trong máy giặt');
        return;
      }
      callbacks.onGiveItemToHand(laundryItem);
      audio.playClothRustle();
    },
  });

  // Washer lid handle interaction (only near handle!)
  interactables.push({
    id: `${idPrefix}_washer_lid`,
    name: 'Nắp máy giặt',
    category: 'door',
    hitMeshes: [doorHandle, doorHandleProxy],
    maxDistance: 1.55,
    getVerb: () => (lidOpen ? 'Đóng' : 'Mở'),
    getPrompt: () => (lidOpen ? 'Đóng nắp máy giặt' : 'Mở nắp máy giặt'),
    interact: () => {
      if (isWashing) {
        callbacks.onToast('Máy giặt đang quay lồng giặt — vui lòng chờ giặt xong');
        return;
      }
      lidOpen = !lidOpen;
      audio.playCabinet(lidOpen);
      if (lidOpen && washDone) {
        callbacks.onToast('Quần áo đã giặt thơm tho — trỏ vào lồng giặt để lấy đồ sạch ra');
      }
    },
  });

  // Inner drum cavity interaction (put clothes in when open, or take clean clothes out)
  interactables.push({
    id: `${idPrefix}_washer_drum`,
    name: 'Lồng máy giặt',
    category: 'appliance',
    hitMeshes: [drumCavity, innerDrumRing, drumClothes],
    maxDistance: 1.55,
    getVerb: () => (washDone ? 'Cầm' : 'Đặt'),
    getPrompt: () => {
      if (!lidOpen) return 'Mở nắp máy giặt ở tay nắm trước';
      if (washDone) return 'Lấy quần áo sạch thơm ra giỏ';
      if (hasClothes) return 'Quần áo đã sẵn sàng — hãy đóng nắp và bấm Giặt';
      return 'Cho quần áo vào lồng máy giặt';
    },
    interact: () => {
      if (!lidOpen) {
        callbacks.onToast('Hãy bấm tay nắm mở nắp máy giặt trước');
        return;
      }
      if (washDone) {
        hasClothes = false;
        washDone = false;
        drumClothes.visible = false;
        laundryItem.mountedInAppliance = false;
        laundryMesh.visible = true;
        laundryMesh.position.copy(laundryItem.homePos);
        basketGroup.add(laundryMesh);
        audio.playClothRustle();
        callbacks.onToast('Đã lấy quần áo sạch tinh tươm ra giỏ');
        return;
      }
      if (!hasClothes) {
        loadClothesIntoDrum();
      } else {
        callbacks.onToast('Hãy đóng nắp máy giặt rồi bấm nút Giặt trên bảng điều khiển nóc máy');
      }
    },
  });

  // Top Control Panel Wash Button ("bảng điều khiển trên nóc ... bấm giặt được")
  interactables.push({
    id: `${idPrefix}_washer_top_panel`,
    name: 'Bảng điều khiển máy giặt',
    category: 'appliance',
    hitMeshes: [consoleHousing, startBtn, programDial, ledScreen, panelProxy],
    maxDistance: 1.6,
    getVerb: () => (isWashing ? 'Tắt' : 'Giặt'),
    getPrompt: () =>
      isWashing
        ? 'Tạm dừng chu trình giặt'
        : 'Bấm Giặt quần áo (Bảng điều khiển trên nóc)',
    interact: () => {
      if (isWashing) {
        isWashing = false;
        soapyWater.visible = false;
        audio.setWasherCycle(false);
        audio.playSwitch(false);
        callbacks.onToast('Đã tạm dừng máy giặt');
        return;
      }
      if (lidOpen) {
        audio.playSwitch(false);
        callbacks.onToast('Vui lòng đóng kín nắp máy giặt trước khi bấm Giặt');
        return;
      }
      if (!hasClothes) {
        audio.playSwitch(false);
        callbacks.onToast('Hãy mở nắp cho quần áo ở giỏ bên cạnh vào máy trước khi bấm Giặt');
        return;
      }
      isWashing = true;
      washDone = false;
      washTimer = 7.5;
      soapyWater.visible = true;
      audio.playApplianceChime(true);
      audio.setWasherCycle(true);
      callbacks.onToast('Máy giặt bắt đầu xả nước xà phòng và quay lồng giặt...');
    },
  });

  animated.push({
    update: (dt, elapsed) => {
      const targetDoorRot = lidOpen ? -Math.PI * 0.62 : 0;
      doorPivot.rotation.y = THREE.MathUtils.damp(doorPivot.rotation.y, targetDoorRot, 7.5, dt);

      if (isWashing) {
        washTimer -= dt;
        const spinDir = Math.sin(elapsed * 1.8) >= 0 ? 1 : -1;
        drumSpinner.rotation.z += dt * 7.5 * spinDir;
        programDial.rotation.y = elapsed * 1.4;
        soapyWater.position.y = 0.39 + Math.sin(elapsed * 9) * 0.012;
        ledMat.emissiveIntensity = 0.7 + Math.sin(elapsed * 8) * 0.35;
        startBtnMat.emissiveIntensity = 0.9 + Math.sin(elapsed * 6) * 0.3;

        if (washTimer <= 0) {
          isWashing = false;
          washDone = true;
          soapyWater.visible = false;
          ledMat.emissiveIntensity = 0.45;
          startBtnMat.emissiveIntensity = 0.4;
          audio.setWasherCycle(false);
          audio.playCookingDoneDing();
          callbacks.onToast('Máy giặt đã giặt và vắt khô hoàn tất! Mở nắp để lấy quần áo sạch');
        }
      }
    },
  });

  return root;
}

// ============================================================================
// 2. MÁY PHA CÀ PHÊ XAY HẠT & CỐC MANG ĐI ĐẶT BÀN THƯỞNG THỨC
// ============================================================================
export function createCoffeeStation(opts: {
  idPrefix: string;
  parent: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  rotY: number;
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  animated: AnimatedElement[];
  callbacks: InteractiveSystemCallbacks;
}): THREE.Group {
  const { idPrefix, parent, x, y, z, rotY, mats, audio, interactables, animated, callbacks } = opts;

  const station = new THREE.Group();
  station.position.set(x, y, z);
  station.rotation.y = rotY;
  parent.add(station);

  // Espresso & Grinder Machine Body
  const machine = new THREE.Group();
  station.add(machine);

  const baseTray = new THREE.Mesh(rBox(0.24, 0.028, 0.27, 0.008, 2), mats.stainlessSteel);
  baseTray.position.set(0, 0.014, 0.02);
  const dripGrate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.006, 0.12), mats.chrome);
  dripGrate.position.set(0, 0.029, 0.075);
  const rearTower = new THREE.Mesh(rBox(0.23, 0.3, 0.16, 0.018, 3), mats.matteBlackMetal);
  rearTower.position.set(0, 0.16, -0.035);
  rearTower.castShadow = true;
  const upperHead = new THREE.Mesh(rBox(0.23, 0.085, 0.25, 0.015, 2), mats.stainlessSteel);
  upperHead.position.set(0, 0.275, 0.01);
  upperHead.castShadow = true;
  const groupHead = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.042, 16), mats.brushedBrass);
  groupHead.position.set(0, 0.215, 0.075);
  const portafilterHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.11, 10), mats.walnutDark);
  portafilterHandle.rotation.x = Math.PI / 2;
  portafilterHandle.position.set(0, 0.205, 0.145);
  machine.add(baseTray, dripGrate, rearTower, upperHead, groupHead, portafilterHandle);

  // Dual espresso pouring spouts
  [-0.014, 0.014].forEach((sx) => {
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.024, 8), mats.chrome);
    spout.position.set(sx, 0.185, 0.075);
    machine.add(spout);
  });

  // Top Transparent Conical Bean Hopper + 3D Coffee Beans inside + Ground Coffee Dome
  const hopperGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.042, 0.095, 20),
    mats.architecturalGlass,
  );
  hopperGlass.position.set(0, 0.365, -0.01);
  const hopperLid = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.071, 0.012, 20), mats.matteBlackMetal);
  hopperLid.position.set(0, 0.415, -0.01);
  machine.add(hopperGlass, hopperLid);

  const roastedBeanMat = new THREE.MeshStandardMaterial({ color: 0x3a2010, roughness: 0.42 });
  const hopperBeans = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.036, 0.058, 16), roastedBeanMat);
  hopperBeans.position.set(0, 0.352, -0.01);
  hopperBeans.visible = false;
  machine.add(hopperBeans);

  // Freshly ground roasted coffee indicator window ("ra cà phê chín")
  const groundCoffeeMat = new THREE.MeshStandardMaterial({
    color: 0x4b2814,
    roughness: 0.78,
  });
  const groundPuck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 14), groundCoffeeMat);
  groundPuck.position.set(0, 0.222, 0.075);
  groundPuck.visible = false;
  machine.add(groundPuck);

  // Grind Button (left/top) & Pour Button (right/front)
  const grindBtnMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    emissive: 0x996515,
    emissiveIntensity: 0.35,
    roughness: 0.28,
  });
  const grindBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.016, 14), grindBtnMat);
  grindBtn.rotation.x = Math.PI / 2;
  grindBtn.position.set(-0.062, 0.278, 0.138);
  machine.add(grindBtn);
  const grindProxy = addHandleHitProxy(machine, -0.062, 0.34, 0.05, 0.13, 0.18, 0.22);

  const pourBtnMat = new THREE.MeshStandardMaterial({
    color: 0x2fb67c,
    emissive: 0x1a7a50,
    emissiveIntensity: 0.35,
    roughness: 0.28,
  });
  const pourBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.016, 14), pourBtnMat);
  pourBtn.rotation.x = Math.PI / 2;
  pourBtn.position.set(0.062, 0.278, 0.138);
  machine.add(pourBtn);
  const pourProxy = addHandleHitProxy(machine, 0.062, 0.278, 0.14, 0.11, 0.11, 0.1);

  // Animated dual espresso liquid streams
  const streamMat = new THREE.MeshStandardMaterial({
    color: 0x4d2611,
    emissive: 0x241005,
    roughness: 0.15,
  });
  const streamGroup = new THREE.Group();
  [-0.014, 0.014].forEach((sx) => {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0025, 0.11, 8), streamMat);
    s.position.set(sx, 0.125, 0.075);
    streamGroup.add(s);
  });
  streamGroup.visible = false;
  machine.add(streamGroup);

  // Bag of Roasted Coffee Beans beside the machine ("túi hạt cà phê ở bên cạnh")
  const beanBag = new THREE.Group();
  beanBag.position.set(-0.21, 0, 0.03);
  beanBag.rotation.y = 0.18;
  station.add(beanBag);

  const kraftBagMat = new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.78 });
  const bagBody = new THREE.Mesh(rBox(0.115, 0.175, 0.082, 0.018, 2), kraftBagMat);
  bagBody.position.y = 0.088;
  bagBody.castShadow = true;
  const bagLabel = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.068, 0.085), mats.walnutDark);
  bagLabel.position.y = 0.092;
  const bagGoldSeal = new THREE.Mesh(rBox(0.105, 0.022, 0.045, 0.006, 2), mats.brushedBrass);
  bagGoldSeal.position.y = 0.182;
  beanBag.add(bagBody, bagLabel, bagGoldSeal);
  for (let b = 0; b < 7; b++) {
    const bean = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), roastedBeanMat);
    bean.scale.set(1.3, 0.75, 0.9);
    bean.position.set((b - 3) * 0.012, 0.176 + (b % 2) * 0.005, (b % 3 - 1) * 0.01);
    beanBag.add(bean);
  }

  // Concave Porcelain Coffee Cup (`HoldableItem` that can be placed under spout, filled, carried & placed on any table!)
  const coasterPos = new THREE.Vector3(0.21, 0, 0.05);
  const spoutSlotPos = new THREE.Vector3(0, 0.032, 0.075);

  const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.068, 0.008, 18), mats.walnutDark);
  coaster.position.copy(coasterPos);
  coaster.position.y = 0.004;
  station.add(coaster);

  const cupMesh = new THREE.Group();
  const cupShell = new THREE.Mesh(
    createConcaveVesselGeo(0.032, 0.044, 0.086, 0.006, 0.008, 22),
    mats.ceramicOrnamental,
  );
  cupShell.castShadow = true;
  const cupRim = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.0026, 8, 20), mats.brushedBrass);
  cupRim.rotation.x = Math.PI / 2;
  cupRim.position.y = 0.086;
  const cupHandle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0055, 8, 14, Math.PI), mats.ceramicWhite);
  cupHandle.rotation.z = -Math.PI / 2;
  cupHandle.position.set(0.043, 0.046, 0);

  const liquidMat = new THREE.MeshStandardMaterial({
    color: 0x5c2e14,
    roughness: 0.14,
    metalness: 0.05,
  });
  const cupLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.008, 18), liquidMat);
  cupLiquid.position.y = 0.015;
  cupLiquid.visible = false;

  const cupSteam = new THREE.Mesh(
    new THREE.ConeGeometry(0.026, 0.09, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  cupSteam.position.y = 0.125;
  cupSteam.userData.noShadow = true;

  cupMesh.add(cupShell, cupRim, cupHandle, cupLiquid, cupSteam);

  let hasBeansInHopper = false;
  let isGrinding = false;
  let grindTimer = 0;
  let hasGroundCoffee = false;
  let cupUnderSpout = false;
  let isPouring = false;
  let pourProgress = 0; // 0..1
  let sipsRemaining = 0;
  let placedOnCustomTable = false;

  const updateLiquidVisual = () => {
    if (sipsRemaining <= 0 && !isPouring) {
      cupLiquid.visible = false;
      (cupSteam.material as THREE.MeshBasicMaterial).opacity = 0;
      return;
    }
    cupLiquid.visible = true;
    const fillFrac = isPouring ? pourProgress : sipsRemaining / 3;
    cupLiquid.position.y = 0.016 + fillFrac * 0.058;
    const s = 0.84 + fillFrac * 0.16;
    cupLiquid.scale.set(s, 1, s);
  };

  const drinkSip = () => {
    if (sipsRemaining <= 0) {
      callbacks.onToast('Cốc cà phê đã uống cạn — hãy đưa cốc vào máy pha thêm');
      return;
    }
    sipsRemaining--;
    audio.playLiquidPour(0.35);
    updateLiquidVisual();
    if (sipsRemaining > 0) {
      callbacks.onToast(`Thưởng thức hương cà phê mới xay thơm nồng... (còn ${sipsRemaining} ngụm)`);
    } else {
      callbacks.onToast('Đã thưởng thức trọn vẹn tách cà phê Espresso thơm ngon!');
    }
  };

  const coffeeCupItem: HoldableItem = {
    id: `${idPrefix}_brew_cup`,
    name: 'Cốc cà phê',
    mesh: cupMesh,
    homeParent: station,
    homePos: new THREE.Vector3(coasterPos.x, 0.008, coasterPos.z),
    homeRot: new THREE.Euler(0, 0, 0),
    handOffset: new THREE.Vector3(0.01, 0.02, -0.04),
    handRot: new THREE.Euler(0, -0.3, 0),
    keepUpright: true,
    returnPlaceLabel: 'xuống khay máy pha cà phê',
    onPlacedOnSurface: (onCustomSurface) => {
      placedOnCustomTable = onCustomSurface;
      cupUnderSpout = false;
      coffeeCupItem.mountedInAppliance = false;
    },
    getActions: () => {
      const acts = [];
      if (sipsRemaining > 0) {
        acts.push({ id: 'sip_coffee', label: `Thưởng thức cà phê (${sipsRemaining}/3)` });
      }
      if (!cupUnderSpout) {
        acts.push({ id: 'place_under_spout', label: 'Đưa cốc vào vòi máy pha' });
      }
      return acts;
    },
    executeAction: (actionId) => {
      if (actionId === 'sip_coffee') {
        drinkSip();
      } else if (actionId === 'place_under_spout') {
        placeCupUnderSpout();
      }
    },
  };

  const placeCupUnderSpout = () => {
    if (callbacks.getHeldItem()?.id === coffeeCupItem.id) {
      callbacks.onConsumeHeldItem();
    }
    placedOnCustomTable = false;
    cupUnderSpout = true;
    coffeeCupItem.mountedInAppliance = false;
    station.add(cupMesh);
    cupMesh.position.copy(spoutSlotPos);
    cupMesh.rotation.set(0, 0, 0);
    audio.playDishClink();
    callbacks.onToast(
      hasGroundCoffee
        ? 'Đã đặt cốc dưới vòi — hãy bấm nút Rót cà phê!'
        : 'Đã đưa cốc vào vòi máy pha cà phê',
    );
  };

  cupMesh.position.copy(coffeeCupItem.homePos);
  station.add(cupMesh);
  callbacks.onRegisterHoldable?.(coffeeCupItem);

  // 1. Bean Bag interaction: pour beans into top hopper
  interactables.push({
    id: `${idPrefix}_bean_bag`,
    name: 'Túi hạt cà phê rang mộc',
    category: 'appliance',
    hitMeshes: [bagBody, bagLabel, bagGoldSeal],
    maxDistance: 1.55,
    getVerb: () => 'Đặt',
    getPrompt: () =>
      hasBeansInHopper
        ? 'Phễu đã đầy hạt cà phê — bấm nút Xay trên máy'
        : 'Bỏ hạt cà phê từ túi vào máy xay',
    interact: () => {
      if (hasBeansInHopper) {
        callbacks.onToast('Hạt cà phê đã có trong phễu — hãy bấm nút Xay cà phê');
        return;
      }
      hasBeansInHopper = true;
      hopperBeans.visible = true;
      hopperBeans.scale.set(1, 1, 1);
      audio.playBeanPour();
      callbacks.onToast('Đã đổ hạt cà phê Arabica vào phễu — bấm nút Xay để ra cà phê chín');
    },
  });

  // 2. Grind button / hopper interaction
  interactables.push({
    id: `${idPrefix}_coffee_grind_btn`,
    name: 'Cối xay hạt cà phê',
    category: 'appliance',
    hitMeshes: [hopperGlass, hopperLid, grindBtn, grindProxy],
    maxDistance: 1.55,
    getVerb: () => 'Xay',
    getPrompt: () => {
      if (isGrinding) return 'Đang xay hạt cà phê...';
      if (hasGroundCoffee) return 'Cà phê đã xay chín thơm — đưa cốc vào và bấm Rót';
      return 'Bấm Xay hạt cà phê';
    },
    interact: () => {
      if (isGrinding) return;
      if (!hasBeansInHopper) {
        audio.playSwitch(false);
        callbacks.onToast('Hãy bỏ hạt cà phê ở túi bên cạnh vào phễu trước khi bấm Xay');
        return;
      }
      isGrinding = true;
      grindTimer = 1.55;
      audio.playCoffeeGrind();
      callbacks.onToast('Đang xay mịn hạt cà phê rang mộc...');
    },
  });

  // 3. Drip tray under spout: place cup into spout slot
  const trayProxy = addHandleHitProxy(machine, 0, 0.08, 0.08, 0.16, 0.12, 0.14);
  interactables.push({
    id: `${idPrefix}_coffee_spout_slot`,
    name: 'Khay vòi rót cà phê',
    category: 'appliance',
    hitMeshes: [dripGrate, trayProxy],
    maxDistance: 1.55,
    getVerb: () => (cupUnderSpout ? 'Rót' : 'Đặt'),
    getPrompt: () =>
      cupUnderSpout
        ? 'Cốc đã ở dưới vòi — bấm nút Rót cà phê'
        : 'Đưa cốc vào dưới vòi máy pha cà phê',
    interact: () => {
      if (!cupUnderSpout) {
        placeCupUnderSpout();
      } else if (hasGroundCoffee && !isPouring && sipsRemaining < 3) {
        startPouringCoffee();
      } else {
        callbacks.onToast('Cốc đang ở dưới vòi — hãy xay hạt cà phê rồi bấm nút Rót');
      }
    },
  });

  // 4. Pour button interaction
  const startPouringCoffee = () => {
    if (isPouring) return;
    if (!hasGroundCoffee) {
      audio.playSwitch(false);
      callbacks.onToast(
        hasBeansInHopper
          ? 'Hãy bấm Xay hạt cà phê cho ra cà phê chín trước khi Rót'
          : 'Hãy bỏ hạt cà phê từ túi bên cạnh vào và bấm Xay trước',
      );
      return;
    }
    if (!cupUnderSpout) {
      audio.playSwitch(false);
      callbacks.onToast('Hãy đưa cốc vào dưới vòi máy pha trước khi bấm Rót');
      return;
    }
    isPouring = true;
    pourProgress = 0.05;
    coffeeCupItem.mountedInAppliance = true;
    streamGroup.visible = true;
    updateLiquidVisual();
    audio.playLiquidPour(1.35);
    callbacks.onToast('Đang chiết xuất và rót cà phê chín nóng hổi đầy cốc...');
  };

  interactables.push({
    id: `${idPrefix}_coffee_pour_btn`,
    name: 'Nút rót cà phê',
    category: 'appliance',
    hitMeshes: [pourBtn, groupHead, portafilterHandle, pourProxy],
    maxDistance: 1.55,
    getVerb: () => 'Rót',
    getPrompt: () => (isPouring ? 'Đang rót cà phê...' : 'Bấm Rót cà phê vào cốc'),
    interact: startPouringCoffee,
  });

  // 5. Coffee Cup direct interaction:
  // - If sitting on coaster empty -> place directly under spout OR pick up
  // - If filled under spout -> pick up to carry to a table!
  // - If placed down on any custom table with coffee inside -> enjoy/sip directly on the table (handle picks up)!
  const cupHandleProxy = addHandleHitProxy(cupMesh, 0.055, 0.046, 0, 0.055, 0.08, 0.06);
  interactables.push({
    id: `${idPrefix}_cup_handle_pickup`,
    name: 'Quai cốc cà phê',
    category: 'pickup',
    hitMeshes: [cupHandle, cupHandleProxy],
    maxDistance: 1.6,
    getVerb: () => 'Cầm',
    getPrompt: () =>
      sipsRemaining > 0 ? 'Cầm cốc cà phê nóng đem ra bàn' : 'Cầm cốc cà phê',
    interact: () => {
      if (isPouring) return;
      cupUnderSpout = false;
      placedOnCustomTable = false;
      coffeeCupItem.mountedInAppliance = false;
      callbacks.onGiveItemToHand(coffeeCupItem);
    },
  });

  interactables.push({
    id: `${idPrefix}_cup_body`,
    name: 'Cốc cà phê Espresso',
    category: 'pickup',
    hitMeshes: [cupShell, cupRim, cupLiquid],
    maxDistance: 1.6,
    getVerb: () => {
      if (placedOnCustomTable && sipsRemaining > 0) return 'Uống';
      if (!cupUnderSpout && sipsRemaining === 0 && !placedOnCustomTable) return 'Đặt';
      return 'Cầm';
    },
    getPrompt: () => {
      if (isPouring) return 'Đang rót cà phê đầy cốc...';
      if (placedOnCustomTable && sipsRemaining > 0) {
        return `Thưởng thức cà phê nóng trên bàn (${sipsRemaining}/3)`;
      }
      if (!cupUnderSpout && sipsRemaining === 0 && !placedOnCustomTable) {
        return 'Đưa cốc vào vòi máy pha cà phê';
      }
      if (sipsRemaining > 0) {
        return 'Cầm cốc cà phê đầy đem đặt xuống bàn thưởng thức';
      }
      return 'Cầm cốc cà phê';
    },
    interact: () => {
      if (isPouring) return;
      if (placedOnCustomTable && sipsRemaining > 0) {
        drinkSip();
        return;
      }
      if (!cupUnderSpout && sipsRemaining === 0 && !placedOnCustomTable) {
        placeCupUnderSpout();
        return;
      }
      cupUnderSpout = false;
      placedOnCustomTable = false;
      coffeeCupItem.mountedInAppliance = false;
      callbacks.onGiveItemToHand(coffeeCupItem);
    },
  });

  animated.push({
    update: (dt, elapsed) => {
      if (isGrinding) {
        grindTimer -= dt;
        hopperGlass.position.x = Math.sin(elapsed * 55) * 0.0025;
        hopperBeans.scale.y = Math.max(0.2, grindTimer / 1.55);
        grindBtnMat.emissiveIntensity = 0.95;
        if (grindTimer <= 0) {
          isGrinding = false;
          hasBeansInHopper = false;
          hopperBeans.visible = false;
          hopperGlass.position.x = 0;
          hasGroundCoffee = true;
          groundPuck.visible = true;
          grindBtnMat.emissiveIntensity = 0.35;
          callbacks.onToast('Đã xay xong cà phê chín thơm lừng — đưa cốc vào vòi và bấm Rót!');
        }
      }

      if (isPouring) {
        pourProgress = Math.min(1, pourProgress + dt / 1.35);
        pourBtnMat.emissiveIntensity = 0.95;
        updateLiquidVisual();
        if (pourProgress >= 1) {
          isPouring = false;
          hasGroundCoffee = false;
          groundPuck.visible = false;
          streamGroup.visible = false;
          sipsRemaining = 3;
          coffeeCupItem.mountedInAppliance = false;
          pourBtnMat.emissiveIntensity = 0.35;
          updateLiquidVisual();
          callbacks.onToast('Cà phê đã rót đầy cốc! Bấm cầm lên đem ra bàn đặt xuống và thưởng thức');
        }
      }

      const steamMat = cupSteam.material as THREE.MeshBasicMaterial;
      if (sipsRemaining > 0) {
        steamMat.opacity = 0.14 + Math.sin(elapsed * 3.4) * 0.05;
        cupSteam.rotation.y = elapsed * 0.8;
      } else {
        steamMat.opacity = 0;
      }
    },
  });

  return station;
}

// ============================================================================
// 3. ẤM SIÊU TỐC CẦM ĐI ĐƯỢC & BỘ ẤM CHÉN PHA TRÀ HOA VĂN BLEND NGẪU NHIÊN
// ============================================================================
export function createPortableKettleAndTeaService(opts: {
  idPrefix: string;
  kitchenParent: THREE.Object3D;
  kettlePos: [number, number, number];
  kettleRotY: number;
  teaParent: THREE.Object3D;
  teaPos: [number, number, number];
  teaRotY: number;
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  animated: AnimatedElement[];
  callbacks: InteractiveSystemCallbacks;
}): void {
  const {
    idPrefix,
    kitchenParent,
    kettlePos,
    kettleRotY,
    teaParent,
    teaPos,
    teaRotY,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  } = opts;

  // --- A. KITCHEN ELECTRIC KETTLE POWER DOCK + DETACHABLE HOT PITCHER ---
  const dockGroup = new THREE.Group();
  dockGroup.position.set(kettlePos[0], kettlePos[1], kettlePos[2]);
  dockGroup.rotation.y = kettleRotY;
  kitchenParent.add(dockGroup);

  const powerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.022, 22), mats.matteBlackMetal);
  powerBase.position.y = 0.011;
  const centerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.028, 12), mats.brushedBrass);
  centerPin.position.y = 0.022;
  const dockRingMat = new THREE.MeshStandardMaterial({
    color: 0x26323e,
    emissive: 0xff5a1f,
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  const dockLedRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.004, 8, 24), dockRingMat);
  dockLedRing.rotation.x = Math.PI / 2;
  dockLedRing.position.y = 0.02;
  const boilSwitch = new THREE.Mesh(rBox(0.036, 0.018, 0.028, 0.005, 2), mats.brushedBrass);
  boilSwitch.position.set(0.096, 0.016, 0);
  dockGroup.add(powerBase, centerPin, dockLedRing, boilSwitch);
  const boilSwitchProxy = addHandleHitProxy(dockGroup, 0.096, 0.03, 0, 0.1, 0.09, 0.1);

  // Detachable Kettle Pitcher (`HoldableItem`)
  const kettlePitcher = new THREE.Group();
  const pitcherBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.084, 0.195, 22),
    mats.stainlessSteel,
  );
  pitcherBody.position.y = 0.098;
  pitcherBody.castShadow = true;
  const waterGauge = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.12, 0.088), mats.architecturalGlass);
  waterGauge.position.set(0, 0.102, 0.042);
  const pitcherLid = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.016, 20), mats.matteBlackMetal);
  pitcherLid.position.y = 0.202;
  const lidKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.016, 12), mats.brushedBrass);
  lidKnob.position.y = 0.216;
  const gooseneckSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.019, 0.085, 12), mats.stainlessSteel);
  gooseneckSpout.position.set(-0.072, 0.155, 0);
  gooseneckSpout.rotation.z = 0.52;
  const pitcherHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.056, 0.011, 8, 16, Math.PI),
    mats.matteBlackMetal,
  );
  pitcherHandle.rotation.z = -Math.PI / 2;
  pitcherHandle.position.set(0.072, 0.11, 0);

  const kettleSteamMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const kettleSteam = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 10, 1, true), kettleSteamMat);
  kettleSteam.position.set(-0.092, 0.25, 0);
  kettleSteam.userData.noShadow = true;

  kettlePitcher.add(
    pitcherBody,
    waterGauge,
    pitcherLid,
    lidKnob,
    gooseneckSpout,
    pitcherHandle,
    kettleSteam,
  );

  let kettleOnDock = true;
  let isBoiling = false;
  let boilTimer = 0;
  let waterHot = false;

  // Forward reference so kettle held action can steep teapot when standing near coffee table
  let steepTeapotFromHotKettle: (() => void) | null = null;
  let canSteepTeapotNow: (() => boolean) | null = null;

  const kettleItem: HoldableItem = {
    id: `${idPrefix}_hot_kettle`,
    name: 'Bình ấm siêu tốc',
    mesh: kettlePitcher,
    homeParent: dockGroup,
    homePos: new THREE.Vector3(0, 0.022, 0),
    homeRot: new THREE.Euler(0, 0, 0),
    handOffset: new THREE.Vector3(0.01, -0.02, -0.05),
    handRot: new THREE.Euler(0, 0.25, 0),
    keepUpright: true,
    returnPlaceLabel: 'về đế ấm siêu tốc',
    onPlacedOnSurface: (onCustomSurface) => {
      kettleOnDock = !onCustomSurface;
    },
    getActions: () => {
      const acts = [];
      if (waterHot && canSteepTeapotNow?.()) {
        acts.push({ id: 'pour_into_teapot', label: 'Châm nước sôi pha ấm trà' });
      }
      if (!kettleOnDock) {
        acts.push({ id: 'return_dock', label: 'Đặt bình về đế bếp' });
      }
      return acts;
    },
    executeAction: (actionId) => {
      if (actionId === 'pour_into_teapot') {
        steepTeapotFromHotKettle?.();
      } else if (actionId === 'return_dock') {
        callbacks.onConsumeHeldItem();
        kettleOnDock = true;
        dockGroup.add(kettlePitcher);
        kettlePitcher.position.copy(kettleItem.homePos);
        kettlePitcher.rotation.set(0, 0, 0);
        audio.playPlaceOnTable();
        callbacks.onToast('Đã đặt bình ấm siêu tốc về đế điện');
      }
    },
  };

  kettlePitcher.position.copy(kettleItem.homePos);
  dockGroup.add(kettlePitcher);
  callbacks.onRegisterHoldable?.(kettleItem);

  // Boil switch on base dock
  interactables.push({
    id: `${idPrefix}_kettle_boil_btn`,
    name: 'Đế đun ấm siêu tốc',
    category: 'appliance',
    hitMeshes: [powerBase, boilSwitch, boilSwitchProxy],
    maxDistance: 1.55,
    getVerb: () => (isBoiling ? 'Tắt' : kettleOnDock ? 'Bật' : 'Đặt'),
    getPrompt: () => {
      if (!kettleOnDock) return 'Đặt bình ấm siêu tốc về đế điện';
      if (isBoiling) return 'Tắt ấm siêu tốc';
      if (waterHot) return 'Nước đã sôi nóng — cầm bình đem ra bàn phòng khách pha trà';
      return 'Bật ấm siêu tốc đun nước nóng';
    },
    interact: () => {
      if (!kettleOnDock) {
        if (callbacks.getHeldItem()?.id === kettleItem.id) {
          callbacks.onConsumeHeldItem();
        }
        kettleOnDock = true;
        dockGroup.add(kettlePitcher);
        kettlePitcher.position.copy(kettleItem.homePos);
        kettlePitcher.rotation.set(0, 0, 0);
        audio.playPlaceOnTable();
        callbacks.onToast('Đã đặt bình ấm siêu tốc lên đế điện');
        return;
      }
      if (isBoiling) {
        isBoiling = false;
        audio.setKettleBoiling(false);
        audio.playSwitch(false);
        dockRingMat.emissiveIntensity = 0;
        return;
      }
      isBoiling = true;
      boilTimer = 3.2;
      dockRingMat.emissiveIntensity = 2.2;
      audio.playSwitch(true);
      audio.setKettleBoiling(true);
      callbacks.onToast('Đang đun nước sôi trong ấm siêu tốc...');
    },
  });

  // Pick up kettle pitcher (or start boiling if cold & clicked? No: clear prompt: if cold & on dock, can boil OR pick up via handle; let's make pitcher pickable anytime when not actively mid-boil, and if cold tell user or allow pickup!)
  interactables.push({
    id: `${idPrefix}_kettle_pitcher`,
    name: 'Bình nước ấm siêu tốc',
    category: 'pickup',
    hitMeshes: [pitcherBody, pitcherHandle, pitcherLid, waterGauge],
    maxDistance: 1.6,
    getVerb: () => (kettleOnDock && !waterHot && !isBoiling ? 'Bật' : 'Cầm'),
    getPrompt: () => {
      if (isBoiling) return 'Đang đun nước sôi 100°C...';
      if (kettleOnDock && !waterHot) return 'Bật đun sôi ấm siêu tốc (hoặc bấm đế ấm)';
      return waterHot
        ? 'Cầm bình nước nóng ra bàn phòng khách pha trà'
        : 'Cầm bình ấm siêu tốc';
    },
    interact: () => {
      if (isBoiling) {
        callbacks.onToast('Nước đang sôi — chờ vài giây để ấm tự ngắt rồi cầm đi pha trà');
        return;
      }
      if (kettleOnDock && !waterHot) {
        isBoiling = true;
        boilTimer = 3.2;
        dockRingMat.emissiveIntensity = 2.2;
        audio.playSwitch(true);
        audio.setKettleBoiling(true);
        callbacks.onToast('Đang đun nước sôi trong ấm siêu tốc...');
        return;
      }
      kettleOnDock = false;
      callbacks.onGiveItemToHand(kettleItem);
      if (waterHot) {
        callbacks.onToast('Đang cầm bình nước sôi — đem ra bàn trà phòng khách để pha ấm trà');
      }
    },
  });

  // --- B. LIVING ROOM COFFEE TABLE BLENDED-PATTERN PORCELAIN TEA SERVICE & TEA BOX ---
  const teaSet = new THREE.Group();
  teaSet.position.set(teaPos[0], teaPos[1], teaPos[2]);
  teaSet.rotation.y = teaRotY;
  teaParent.add(teaSet);

  // Generate random, delicate blended porcelain floral/bamboo/filigree material unique to this load!
  const porcelain = createBlendedTeaPorcelainMaterial(8);

  // Sculpted walnut & brass tea tray
  const trayBase = new THREE.Mesh(rBox(0.46, 0.018, 0.3, 0.008, 2), mats.walnutDark);
  trayBase.position.y = 0.009;
  trayBase.castShadow = true;
  trayBase.receiveShadow = true;
  const trayBrassFrame = new THREE.Mesh(rBox(0.44, 0.022, 0.28, 0.008, 2), mats.brushedBrass);
  trayBrassFrame.position.y = 0.01;
  const traySlats = new THREE.Mesh(rBox(0.42, 0.024, 0.26, 0.006, 2), mats.walnutWood);
  traySlats.position.y = 0.011;
  teaSet.add(trayBase, trayBrassFrame, traySlats);

  // Tea Caddy Box on the table ("hộp trà trên bàn")
  const teaBox = new THREE.Group();
  teaBox.position.set(-0.145, 0.022, -0.045);
  teaSet.add(teaBox);

  const boxBody = new THREE.Mesh(rBox(0.092, 0.096, 0.092, 0.012, 2), porcelain.mat);
  boxBody.position.y = 0.048;
  boxBody.castShadow = true;
  const boxGoldBand = new THREE.Mesh(rBox(0.095, 0.014, 0.095, 0.006, 2), mats.brushedBrass);
  boxGoldBand.position.y = 0.082;
  const boxLidPivot = new THREE.Group();
  boxLidPivot.position.set(0, 0.096, -0.044);
  const boxLid = new THREE.Mesh(rBox(0.096, 0.018, 0.096, 0.008, 2), mats.walnutDark);
  boxLid.position.set(0, 0.009, 0.044);
  const boxFinial = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 8), mats.polishedGold);
  boxFinial.position.set(0, 0.022, 0.044);
  boxLidPivot.add(boxLid, boxFinial);
  teaBox.add(boxBody, boxGoldBand, boxLidPivot);

  // Sculpted Blended-Pattern Porcelain Teapot ("ấm pha trà")
  const teapot = new THREE.Group();
  teapot.position.set(0.01, 0.022, -0.035);
  teaSet.add(teapot);

  const potPts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.044, 0),
    new THREE.Vector2(0.068, 0.042),
    new THREE.Vector2(0.064, 0.082),
    new THREE.Vector2(0.042, 0.106),
    new THREE.Vector2(0.036, 0.106),
    new THREE.Vector2(0.034, 0.012),
    new THREE.Vector2(0.001, 0.012),
  ];
  const potGeo = new THREE.LatheGeometry(potPts, 28);
  potGeo.computeVertexNormals();
  const potBelly = new THREE.Mesh(potGeo, porcelain.mat);
  potBelly.castShadow = true;

  const potGoldCollar = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.0028, 8, 22), mats.polishedGold);
  potGoldCollar.rotation.x = Math.PI / 2;
  potGoldCollar.position.y = 0.106;

  const potLid = new THREE.Mesh(new THREE.SphereGeometry(0.038, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), porcelain.mat);
  potLid.position.y = 0.102;
  const potPearl = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), mats.polishedGold);
  potPearl.position.y = 0.144;

  const potSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.016, 0.078, 12), porcelain.mat);
  potSpout.position.set(0.068, 0.068, 0);
  potSpout.rotation.z = -0.68;

  const potHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.036, 0.0065, 8, 16, Math.PI * 1.15),
    porcelain.mat,
  );
  potHandle.rotation.z = Math.PI / 2;
  potHandle.position.set(-0.062, 0.064, 0);

  // Dried tea leaves visible inside teapot before water / during steeping
  const teaLeavesMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.028, 0.012, 12),
    new THREE.MeshStandardMaterial({ color: 0x2e4d23, roughness: 0.85 }),
  );
  teaLeavesMesh.position.y = 0.02;
  teaLeavesMesh.visible = false;

  const potSteamMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const potSteam = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.1, 10, 1, true), potSteamMat);
  potSteam.position.set(0.095, 0.14, 0);
  potSteam.userData.noShadow = true;

  teapot.add(potBelly, potGoldCollar, potLid, potPearl, potSpout, potHandle, teaLeavesMesh, potSteam);

  let hasTeaLeaves = false;
  let teaSteeped = false;
  let boxOpenAnim = 0;
  let potPourTilt = 0;

  // 3 Delicate Blended-Pattern Porcelain Teacups (`HoldableItem`s)
  interface TeacupRecord {
    item: HoldableItem;
    liquid: THREE.Mesh;
    sips: number;
    onCustomTable: boolean;
  }
  const teacups: TeacupRecord[] = [];
  const cupOffsets: [number, number][] = [
    [-0.08, 0.075],
    [0.035, 0.075],
    [0.15, 0.075],
  ];

  const teaLiquidMat = new THREE.MeshStandardMaterial({
    color: 0xb8892d,
    roughness: 0.1,
    transparent: true,
    opacity: 0.88,
  });

  cupOffsets.forEach(([cx, cz], idx) => {
    const tcGroup = new THREE.Group();
    const tcShell = new THREE.Mesh(
      createConcaveVesselGeo(0.019, 0.029, 0.044, 0.0035, 0.005, 22),
      porcelain.mat,
    );
    tcShell.castShadow = true;
    const tcGoldRim = new THREE.Mesh(new THREE.TorusGeometry(0.0285, 0.0018, 6, 20), mats.polishedGold);
    tcGoldRim.rotation.x = Math.PI / 2;
    tcGoldRim.position.y = 0.044;

    const tcSaucer = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.006, 18), porcelain.mat);
    tcSaucer.position.set(cx, 0.025, cz);
    teaSet.add(tcSaucer);

    const tcLiq = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.006, 16), teaLiquidMat);
    tcLiq.position.y = 0.032;
    tcLiq.visible = false;

    tcGroup.add(tcShell, tcGoldRim, tcLiq);

    const rec: TeacupRecord = {
      item: null as unknown as HoldableItem,
      liquid: tcLiq,
      sips: 0,
      onCustomTable: false,
    };

    const sipTeacup = () => {
      if (rec.sips <= 0) {
        callbacks.onToast('Chén trà đã cạn — hãy rót thêm trà từ ấm sứ');
        return;
      }
      rec.sips--;
      audio.playLiquidPour(0.32);
      if (rec.sips <= 0) {
        rec.liquid.visible = false;
        callbacks.onToast(`Đã thưởng thức trọn vẹn chén trà thơm tinh tế (${porcelain.styleName})!`);
      } else {
        rec.liquid.position.y = 0.016 + (rec.sips / 2) * 0.016;
        callbacks.onToast('Thưởng thức ngụm trà nóng thanh tao, hậu vị ngọt dịu...');
      }
    };

    const tcItem: HoldableItem = {
      id: `${idPrefix}_teacup_${idx}`,
      name: `Chén trà ${porcelain.styleName}`,
      mesh: tcGroup,
      homeParent: teaSet,
      homePos: new THREE.Vector3(cx, 0.028, cz),
      homeRot: new THREE.Euler(0, 0, 0),
      handOffset: new THREE.Vector3(0.01, 0.02, -0.04),
      handRot: new THREE.Euler(0, 0, 0),
      keepUpright: true,
      returnPlaceLabel: 'về khay trà phòng khách',
      onPlacedOnSurface: (custom) => {
        rec.onCustomTable = custom;
      },
      getActions: () =>
        rec.sips > 0 ? [{ id: 'sip_tea', label: `Thưởng thức chén trà (${rec.sips}/2)` }] : [],
      executeAction: (actionId) => {
        if (actionId === 'sip_tea') sipTeacup();
      },
    };
    rec.item = tcItem;
    tcGroup.position.copy(tcItem.homePos);
    teaSet.add(tcGroup);
    teacups.push(rec);
    callbacks.onRegisterHoldable?.(tcItem);

    interactables.push({
      id: `${idPrefix}_teacup_hit_${idx}`,
      name: `Chén trà sứ (${porcelain.styleName})`,
      category: 'pickup',
      hitMeshes: [tcShell, tcGoldRim, tcLiq],
      maxDistance: 1.55,
      getVerb: () => (rec.onCustomTable && rec.sips > 0 ? 'Uống' : 'Cầm'),
      getPrompt: () => {
        if (rec.onCustomTable && rec.sips > 0) {
          return `Thưởng thức chén trà nóng trên bàn (${rec.sips}/2)`;
        }
        return rec.sips > 0
          ? 'Cầm chén trà nóng lên thưởng thức'
          : `Cầm chén trà hoa văn ${porcelain.styleName}`;
      },
      interact: () => {
        if (rec.onCustomTable && rec.sips > 0) {
          sipTeacup();
          return;
        }
        rec.onCustomTable = false;
        callbacks.onGiveItemToHand(tcItem);
      },
    });
  });

  canSteepTeapotNow = () => hasTeaLeaves && !teaSteeped;
  steepTeapotFromHotKettle = () => {
    if (!hasTeaLeaves) {
      callbacks.onToast('Hãy mở hộp trà trên bàn cho trà vào ấm trước');
      return;
    }
    if (!waterHot) {
      callbacks.onToast('Nước trong bình chưa đun sôi — hãy đun nóng ấm siêu tốc ở bếp trước');
      return;
    }
    teaSteeped = true;
    audio.playLiquidPour(1.25);
    callbacks.onToast(`Đã châm nước sôi pha ấm trà (${porcelain.styleName}) — bấm vào ấm để rót trà ra chén!`);
  };

  // Tea Box Interaction ("cho trà từ hộp trà trên bàn")
  interactables.push({
    id: `${idPrefix}_tea_box`,
    name: 'Hộp trà thượng hạng',
    category: 'appliance',
    hitMeshes: [boxBody, boxLid, boxGoldBand],
    maxDistance: 1.55,
    getVerb: () => 'Pha',
    getPrompt: () =>
      hasTeaLeaves
        ? 'Ấm đã có trà — cầm bình nước nóng châm vào ấm trà'
        : 'Lấy trà từ hộp trà cho vào ấm sứ',
    interact: () => {
      boxOpenAnim = 1.4;
      if (hasTeaLeaves && !teaSteeped) {
        callbacks.onToast('Trà đã có trong ấm — hãy cầm bình nước nóng từ bếp ra châm vào ấm');
        return;
      }
      hasTeaLeaves = true;
      teaSteeped = false;
      teaLeavesMesh.visible = true;
      audio.playBeanPour();
      callbacks.onToast('Đã cho trà Ô Long thượng hạng vào ấm sứ — hãy châm nước nóng từ bình siêu tốc');
    },
  });

  // Teapot Interaction: steep with hot kettle OR pour steeped tea into teacups
  interactables.push({
    id: `${idPrefix}_teapot`,
    name: `Ấm trà sứ ${porcelain.styleName}`,
    category: 'appliance',
    hitMeshes: [potBelly, potLid, potSpout, potHandle],
    maxDistance: 1.55,
    getVerb: () => (teaSteeped ? 'Rót' : 'Pha'),
    getPrompt: () => {
      if (!hasTeaLeaves) return 'Hãy cho trà từ hộp trà trên bàn vào ấm trước';
      if (!teaSteeped) {
        return callbacks.getHeldItem()?.id === kettleItem.id && waterHot
          ? 'Châm nước nóng từ bình siêu tốc pha ấm trà'
          : 'Cần cầm bình nước nóng đun sôi ở bếp châm vào ấm trà';
      }
      return 'Rót trà thơm nóng ra các chén sứ';
    },
    interact: () => {
      if (!hasTeaLeaves) {
        callbacks.onToast('Hãy bấm vào hộp trà trên bàn để cho trà vào ấm trước');
        return;
      }
      if (!teaSteeped) {
        const held = callbacks.getHeldItem();
        if ((held?.id === kettleItem.id || !kettleOnDock) && waterHot) {
          steepTeapotFromHotKettle?.();
        } else {
          callbacks.onToast('Hãy đun ấm siêu tốc ở bếp rồi cầm bình nước nóng ra châm vào ấm trà');
        }
        return;
      }

      // Pour steeped tea into all teacups currently resting on the tea tray!
      let pouredCount = 0;
      teacups.forEach((tc) => {
        if (tc.item.mesh.parent === teaSet) {
          tc.sips = 2;
          tc.liquid.visible = true;
          tc.liquid.position.y = 0.032;
          pouredCount++;
        }
      });
      if (pouredCount === 0) {
        callbacks.onToast('Hãy đặt chén trà lên khay để rót trà');
        return;
      }
      potPourTilt = 1.1;
      audio.playLiquidPour(1.05);
      callbacks.onToast(`Đã rót trà nóng vào ${pouredCount} chén hoa văn ${porcelain.styleName} — cầm chén lên thưởng thức!`);
    },
  });

  animated.push({
    update: (dt, elapsed) => {
      if (isBoiling) {
        boilTimer -= dt;
        dockRingMat.emissiveIntensity = 1.6 + Math.sin(elapsed * 10) * 0.6;
        kettleSteamMat.opacity = Math.min(0.28, (3.2 - boilTimer) * 0.1);
        if (boilTimer <= 0) {
          isBoiling = false;
          waterHot = true;
          dockRingMat.emissiveIntensity = 0;
          audio.setKettleBoiling(false);
          audio.playCookingDoneDing();
          callbacks.onToast('Nước ấm siêu tốc đã sôi 100°C! Bấm cầm bình nước nóng đem ra bàn phòng khách pha trà');
        }
      } else {
        kettleSteamMat.opacity = waterHot ? 0.14 + Math.sin(elapsed * 3.5) * 0.04 : 0;
      }
      kettleSteam.rotation.y = elapsed * 0.9;

      if (boxOpenAnim > 0) {
        boxOpenAnim = Math.max(0, boxOpenAnim - dt);
      }
      boxLidPivot.rotation.x = THREE.MathUtils.damp(
        boxLidPivot.rotation.x,
        boxOpenAnim > 0 ? -Math.PI * 0.48 : 0,
        8,
        dt,
      );

      if (potPourTilt > 0) {
        potPourTilt = Math.max(0, potPourTilt - dt);
      }
      teapot.rotation.z = THREE.MathUtils.damp(
        teapot.rotation.z,
        potPourTilt > 0 ? -0.36 : 0,
        7,
        dt,
      );
      teapot.position.y = THREE.MathUtils.damp(
        teapot.position.y,
        potPourTilt > 0 ? 0.068 : 0.022,
        7,
        dt,
      );

      potSteamMat.opacity = teaSteeped ? 0.15 + Math.sin(elapsed * 3.2) * 0.05 : 0;
      potSteam.rotation.y = -elapsed * 0.7;
    },
  });
}

// ============================================================================
// 4. ĐẦU ĐĨA CHẠY NHẠC ĐÈN NHÁY + 2 LOA ĐỨNG NGẪU NHIÊN + SÓNG NHẠC/ĐĨA QUAY TV
// ============================================================================
export function createTvMusicSystem(opts: {
  idPrefix: string;
  houseId: HouseId;
  parent: THREE.Object3D;
  playerPos: [number, number, number];
  speakerLeftPos: [number, number, number];
  speakerRightPos: [number, number, number];
  rotY: number;
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  animated: AnimatedElement[];
  callbacks: InteractiveSystemCallbacks;
}): void {
  const {
    idPrefix,
    houseId,
    parent,
    playerPos,
    speakerLeftPos,
    speakerRightPos,
    rotY,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  } = opts;

  // --- A. HI-FI DISC PLAYER WITH BLINKING RHYTHM LEDS ---
  const playerGroup = new THREE.Group();
  playerGroup.position.set(playerPos[0], playerPos[1], playerPos[2]);
  playerGroup.rotation.y = rotY;
  parent.add(playerGroup);

  const chassis = new THREE.Mesh(rBox(0.38, 0.078, 0.27, 0.012, 2), mats.matteBlackMetal);
  chassis.position.y = 0.042;
  chassis.castShadow = true;
  const brushedFace = new THREE.Mesh(rBox(0.365, 0.062, 0.012, 0.006, 2), mats.stainlessSteel);
  brushedFace.position.set(0, 0.042, 0.134);
  playerGroup.add(chassis, brushedFace);

  // Top translucent disc window + spinning optical/vinyl disc inside
  const topWindow = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.006, 24), mats.architecturalGlass);
  topWindow.position.set(-0.04, 0.082, 0);
  const discSpinner = new THREE.Group();
  discSpinner.position.set(-0.04, 0.079, 0);
  const discPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.076, 0.076, 0.003, 24),
    mats.polishedGold,
  );
  const discLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.004, 16),
    mats.velvetCrimson,
  );
  discSpinner.add(discPlate, discLabel);
  playerGroup.add(topWindow, discSpinner);

  // Front rotary volume knob & power/next buttons
  const volKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16), mats.brushedBrass);
  volKnob.rotation.x = Math.PI / 2;
  volKnob.position.set(0.135, 0.042, 0.145);
  const playBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.016, 14), mats.chrome);
  playBtn.rotation.x = Math.PI / 2;
  playBtn.position.set(-0.14, 0.042, 0.144);
  const nextBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 14), mats.brushedBrass);
  nextBtn.rotation.x = Math.PI / 2;
  nextBtn.position.set(0.088, 0.042, 0.144);
  playerGroup.add(volKnob, playBtn, nextBtn);

  // 10 Multi-color Blinking LED Equalizer Bars across the front bezel ("khi bấm mở có hiệu ứng đèn nháy")
  const ledPalette = [0x34e89e, 0x2fd3ff, 0xf6c945, 0xff5e7e, 0xa56eff];
  const ledMats: THREE.MeshStandardMaterial[] = [];
  const ledMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const col = ledPalette[i % ledPalette.length];
    const lm = new THREE.MeshStandardMaterial({
      color: 0x161a22,
      emissive: col,
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, 0.008), lm);
    led.position.set(-0.095 + i * 0.018, 0.043, 0.141);
    playerGroup.add(led);
    ledMats.push(lm);
    ledMeshes.push(led);
  }

  // --- B. TWO UPRIGHT RECTANGULAR SPEAKERS (Random Color & Size per House!) ---
  const housePalettes = [
    { cab: 0x4b1d24, baffle: 0x19161a, ring: mats.polishedGold }, // Royal Burgundy & Gold
    { cab: 0x1c3148, baffle: 0x121820, ring: mats.chrome }, // Midnight Sapphire & Chrome
    { cab: 0x233b32, baffle: 0x141b18, ring: mats.brushedBrass }, // Emerald Slate & Brass
    { cab: 0x5c3a21, baffle: 0x1b1512, ring: mats.polishedGold }, // Warm Cognac Walnut & Gold
    { cab: 0x2c2836, baffle: 0x15131a, ring: mats.chrome }, // Obsidian Plum & Silver
    { cab: 0x70583e, baffle: 0x1e1914, ring: mats.brushedBrass }, // Champagne Teak & Brass
  ];
  const houseOffset =
    houseId === 'house_01' ? 0 : houseId === 'house_02' ? 1 : houseId === 'house_03' ? 2 : 3;
  const chosenPalette =
    housePalettes[(houseOffset + Math.floor(Math.random() * housePalettes.length)) % housePalettes.length];

  // Randomized upright rectangular proportions per house load
  const spkW = 0.165 + Math.random() * 0.065; // 0.165..0.23m
  const spkH = 0.42 + Math.random() * 0.22; // 0.42..0.64m (always upright rectangular: H > 2*W!)
  const spkD = 0.175 + Math.random() * 0.055;

  const spkCabinetMat = new THREE.MeshPhysicalMaterial({
    color: chosenPalette.cab,
    roughness: 0.24,
    metalness: 0.12,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });
  const spkBaffleMat = new THREE.MeshStandardMaterial({
    color: chosenPalette.baffle,
    roughness: 0.65,
  });
  const spkConeMat = new THREE.MeshStandardMaterial({
    color: 0x252a32,
    roughness: 0.35,
    metalness: 0.45,
  });

  const wooferCones: THREE.Mesh[] = [];
  const buildUprightSpeaker = (pos: [number, number, number]) => {
    const spk = new THREE.Group();
    spk.position.set(pos[0], pos[1], pos[2]);
    spk.rotation.y = rotY;
    parent.add(spk);

    const plinth = new THREE.Mesh(rBox(spkW + 0.02, 0.022, spkD + 0.02, 0.006, 2), mats.matteBlackMetal);
    plinth.position.y = 0.011;
    const box = new THREE.Mesh(rBox(spkW, spkH, spkD, 0.014, 2), spkCabinetMat);
    box.position.y = 0.022 + spkH / 2;
    box.castShadow = true;
    box.receiveShadow = true;

    const baffle = new THREE.Mesh(
      rBox(spkW * 0.86, spkH * 0.9, 0.012, 0.008, 2),
      spkBaffleMat,
    );
    baffle.position.set(0, 0.022 + spkH / 2, spkD / 2 + 0.003);
    spk.add(plinth, box, baffle);

    // Tweeter (top) + Mid/Woofer (middle & lower)
    const wooferR = Math.min(spkW * 0.33, 0.068);
    const midR = wooferR * 0.82;
    const tweetR = wooferR * 0.46;

    const drivers = [
      { y: 0.022 + spkH * 0.79, r: tweetR },
      { y: 0.022 + spkH * 0.52, r: midR },
      { y: 0.022 + spkH * 0.24, r: wooferR },
    ];
    drivers.forEach((d, di) => {
      const trimRing = new THREE.Mesh(
        new THREE.TorusGeometry(d.r, 0.0045, 8, 22),
        chosenPalette.ring,
      );
      trimRing.position.set(0, d.y, spkD / 2 + 0.01);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(d.r * 0.92, d.r * 0.35, 0.018, 18), spkConeMat);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(0, d.y, spkD / 2 + 0.005);
      const dustCap = new THREE.Mesh(new THREE.SphereGeometry(d.r * 0.32, 12, 8), chosenPalette.ring);
      dustCap.scale.z = 0.45;
      dustCap.position.set(0, d.y, spkD / 2 + 0.011);
      spk.add(trimRing, cone, dustCap);
      if (di > 0) wooferCones.push(cone);
    });
  };

  buildUprightSpeaker(speakerLeftPos);
  buildUprightSpeaker(speakerRightPos);

  let isPlaying = false;
  let currentVisualMode: 'waves' | 'disc' = Math.random() < 0.5 ? 'waves' : 'disc';

  const startMusicPlayback = (switchTrack: boolean) => {
    const title = audio.startRandomMusicTrack(switchTrack);
    currentVisualMode = Math.random() < 0.5 ? 'waves' : 'disc';
    isPlaying = true;
    setActiveTvMusicOverlay({
      mode: currentVisualMode,
      title,
      subtitle: audio.getCurrentTrackSubtitle(),
    });
    const modeLabel = currentVisualMode === 'waves' ? 'Sóng nhạc Hi-Fi' : 'Đĩa nhạc quay';
    callbacks.onToast(`Đang phát bản nhạc "${title}" · TV hiển thị ${modeLabel}`);
  };

  const nextBtnProxy = addHandleHitProxy(playerGroup, 0.11, 0.05, 0.145, 0.11, 0.09, 0.08);
  interactables.push({
    id: `${idPrefix}_disc_player_next`,
    name: 'Nút đổi bài nhạc & hiệu ứng TV',
    category: 'appliance',
    hitMeshes: [nextBtn, volKnob, nextBtnProxy],
    maxDistance: 1.65,
    getVerb: () => 'Dùng',
    getPrompt: () =>
      isPlaying
        ? 'Đổi bản nhạc ngẫu nhiên / Đổi sóng nhạc - đĩa quay trên TV'
        : 'Mở đầu đĩa phát bản nhạc ngẫu nhiên',
    interact: () => {
      audio.playSwitch(true);
      startMusicPlayback(true);
    },
  });

  interactables.push({
    id: `${idPrefix}_disc_player_power`,
    name: 'Đầu đĩa chạy nhạc Hi-Fi',
    category: 'appliance',
    hitMeshes: [chassis, brushedFace, topWindow, playBtn],
    maxDistance: 1.65,
    getVerb: () => (isPlaying ? 'Tắt' : 'Bật'),
    getPrompt: () =>
      isPlaying
        ? `Tắt đầu đĩa nhạc (Đang phát: ${audio.getCurrentTrackTitle()})`
        : 'Mở đầu đĩa chạy nhạc (Đèn nháy & Sóng nhạc TV)',
    interact: () => {
      if (isPlaying) {
        isPlaying = false;
        audio.stopMusic();
        setActiveTvMusicOverlay(null);
        audio.playSwitch(false);
        ledMats.forEach((m) => {
          m.emissiveIntensity = 0;
        });
        callbacks.onToast('Đã tắt đầu đĩa chạy nhạc');
      } else {
        audio.playSwitch(true);
        startMusicPlayback(false);
      }
    },
  });

  animated.push({
    update: (_dt, elapsed) => {
      if (!isPlaying) return;
      discSpinner.rotation.y = elapsed * 1.45;
      for (let i = 0; i < ledMats.length; i++) {
        const beat = Math.abs(Math.sin(elapsed * (5.2 + i * 0.65) + i * 0.9));
        ledMats[i].emissiveIntensity = beat > 0.32 ? 0.85 + beat * 1.7 : 0.08;
        ledMeshes[i].scale.y = 0.45 + beat * 0.85;
      }
      const bassPulse = 1 + Math.abs(Math.sin(elapsed * 6.5)) * 0.06;
      for (let w = 0; w < wooferCones.length; w++) {
        wooferCones[w].scale.set(bassPulse, 1, bassPulse);
      }
    },
  });
}

// ============================================================================
// 5. BẾP TỪ ÂM 2 VÒNG + NỒI CHẢO LÕM + DAO THỚT GIA VỊ + BÁT ĐĨA ĐŨA THÌA + RỬA BÁT
// ============================================================================
export function createCulinaryAndDishStation(opts: {
  idPrefix: string;
  cooktopParent: THREE.Object3D;
  cooktopPos: [number, number, number];
  cooktopRotY: number;
  prepParent: THREE.Object3D;
  prepPos: [number, number, number];
  prepRotY: number;
  dishWashParent: THREE.Object3D;
  dishWashPos: [number, number, number];
  dishWashRotY: number;
  trashParent: THREE.Object3D;
  trashPos: [number, number, number];
  sinkController?: SinkDishWashController;
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  animated: AnimatedElement[];
  callbacks: InteractiveSystemCallbacks;
}): void {
  const {
    idPrefix,
    cooktopParent,
    cooktopPos,
    cooktopRotY,
    prepParent,
    prepPos,
    prepRotY,
    dishWashParent,
    dishWashPos,
    dishWashRotY,
    trashParent,
    trashPos,
    sinkController,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  } = opts;

  // -------------------------------------------------------------------------
  // A. FLUSH RECESSED 2-CIRCLE INDUCTION COOKTOP ("chỉ có 2 vòng tròn to và chìm dưới mặt bếp, không nổi lên")
  // -------------------------------------------------------------------------
  const cooktop = new THREE.Group();
  cooktop.position.set(cooktopPos[0], cooktopPos[1], cooktopPos[2]);
  cooktop.rotation.y = cooktopRotY;
  cooktopParent.add(cooktop);

  const flushGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1014,
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const glassPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.44), flushGlassMat);
  glassPlane.rotation.x = -Math.PI / 2;
  glassPlane.position.y = 0.0012; // Flush with countertop surface (not raised!)
  glassPlane.receiveShadow = true;
  cooktop.add(glassPlane);

  const silkLineMat = new THREE.MeshBasicMaterial({
    color: 0xc8d0dc,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const buildFlushRing = (cx: number, cz: number) => {
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.118, 0.124, 32), silkLineMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(cx, 0.0016, cz);
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.056, 0.06, 24), silkLineMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(cx, 0.0016, cz);

    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xff3b14,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const glowRing = new THREE.Mesh(new THREE.RingGeometry(0.048, 0.122, 32), glowMat);
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.set(cx, 0.0018, cz);
    cooktop.add(outerRing, innerRing, glowRing);
    return glowMat;
  };

  const leftGlowMat = buildFlushRing(-0.185, -0.025);
  const rightGlowMat = buildFlushRing(0.185, -0.025);

  // Separate Flush Touch Sensor Pads for Left Burner & Right Burner ("nút Bật bếp trái, Bếp phải riêng")
  const leftBtnMat = new THREE.MeshBasicMaterial({
    color: 0x6e7b8b,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const leftTouchPad = new THREE.Mesh(new THREE.CircleGeometry(0.022, 18), leftBtnMat);
  leftTouchPad.rotation.x = -Math.PI / 2;
  leftTouchPad.position.set(-0.185, 0.0019, 0.165);
  cooktop.add(leftTouchPad);
  const leftBtnProxy = addHandleHitProxy(cooktop, -0.185, 0.025, 0.165, 0.14, 0.07, 0.1);

  const rightBtnMat = new THREE.MeshBasicMaterial({
    color: 0x6e7b8b,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const rightTouchPad = new THREE.Mesh(new THREE.CircleGeometry(0.022, 18), rightBtnMat);
  rightTouchPad.rotation.x = -Math.PI / 2;
  rightTouchPad.position.set(0.185, 0.0019, 0.165);
  cooktop.add(rightTouchPad);
  const rightBtnProxy = addHandleHitProxy(cooktop, 0.185, 0.025, 0.165, 0.14, 0.07, 0.1);

  // -------------------------------------------------------------------------
  // B. HOLLOW CONCAVE FRYING PAN (Left) & HOLLOW SOUP/BRAISE POT (Right)
  // -------------------------------------------------------------------------
  interface VesselFoodState {
    hasOil: boolean;
    hasSpice: boolean;
    foodLabel: string | null;
    rawColor: THREE.Color;
    cookedColor: THREE.Color;
    cookProgress: number; // 0..1
    oilMesh: THREE.Mesh;
    foodGroup: THREE.Group;
    morselMat: THREE.MeshStandardMaterial;
    steamMesh: THREE.Mesh;
    sizzlingAudioActive: boolean;
  }

  const createFoodVisualInside = (radius: number, floorY: number): VesselFoodState => {
    const oilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.9, radius * 0.9, 0.004, 20),
      new THREE.MeshPhysicalMaterial({
        color: 0xf4c44e,
        roughness: 0.08,
        transparent: true,
        opacity: 0.72,
      }),
    );
    oilMesh.position.y = floorY + 0.003;
    oilMesh.visible = false;

    const morselMat = new THREE.MeshStandardMaterial({ color: 0xd98b7c, roughness: 0.42 });
    const foodGroup = new THREE.Group();
    foodGroup.position.y = floorY + 0.014;
    foodGroup.visible = false;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const r = i === 0 ? 0 : radius * 0.48;
      const piece = new THREE.Mesh(rBox(0.036, 0.022, 0.028, 0.007, 2), morselMat);
      piece.position.set(Math.cos(a) * r, (i % 2) * 0.004, Math.sin(a) * r);
      piece.rotation.y = a * 1.3;
      foodGroup.add(piece);
    }
    // Garnish herb flecks
    for (let h = 0; h < 5; h++) {
      const herb = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, 0.008), mats.foliageBright);
      herb.position.set((h - 2) * 0.02, 0.013, ((h % 3) - 1) * 0.018);
      foodGroup.add(herb);
    }

    const steamMesh = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 0.75, 0.16, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    steamMesh.position.y = floorY + 0.12;
    steamMesh.userData.noShadow = true;

    return {
      hasOil: false,
      hasSpice: false,
      foodLabel: null,
      rawColor: new THREE.Color(0xd98b7c),
      cookedColor: new THREE.Color(0xb86828),
      cookProgress: 0,
      oilMesh,
      foodGroup,
      morselMat,
      steamMesh,
      sizzlingAudioActive: false,
    };
  };

  // Left Hollow Frying Pan (`Chảo sâu lòng`)
  const panGroup = new THREE.Group();
  panGroup.position.set(-0.185, 0.002, -0.025);
  cooktop.add(panGroup);

  const panShell = new THREE.Mesh(
    createConcaveVesselGeo(0.098, 0.128, 0.048, 0.006, 0.006, 28),
    mats.matteBlackMetal,
  );
  panShell.castShadow = true;
  const panRim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.003, 8, 28), mats.stainlessSteel);
  panRim.rotation.x = Math.PI / 2;
  panRim.position.y = 0.048;
  const panHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.013, 0.16, 10), mats.walnutDark);
  panHandle.rotation.x = Math.PI / 2 - 0.15;
  panHandle.position.set(-0.04, 0.052, 0.185);
  panHandle.rotation.z = 0.24;
  const panState = createFoodVisualInside(0.092, 0.007);
  panGroup.add(panShell, panRim, panHandle, panState.oilMesh, panState.foodGroup, panState.steamMesh);

  // Right Hollow Cooking Pot (`Nồi inox sâu lòng`)
  const potGroup = new THREE.Group();
  potGroup.position.set(0.185, 0.002, -0.025);
  cooktop.add(potGroup);

  const potShell = new THREE.Mesh(
    createConcaveVesselGeo(0.102, 0.112, 0.098, 0.006, 0.007, 28),
    mats.stainlessSteel,
  );
  potShell.castShadow = true;
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.109, 0.0035, 8, 28), mats.chrome);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.098;
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 8, 14, Math.PI), mats.chrome);
    ear.rotation.y = Math.PI / 2;
    ear.rotation.x = side * 0.3;
    ear.position.set(side * 0.11, 0.078, 0);
    potGroup.add(ear);
  });
  const potState = createFoodVisualInside(0.095, 0.008);
  potGroup.add(potShell, potRim, potState.oilMesh, potState.foodGroup, potState.steamMesh);

  let leftBurnerOn = false;
  let rightBurnerOn = false;

  const syncSizzleAudio = () => {
    const panShouldSizzle = leftBurnerOn && (panState.hasOil || panState.foodLabel !== null);
    if (panShouldSizzle !== panState.sizzlingAudioActive) {
      panState.sizzlingAudioActive = panShouldSizzle;
      audio.setPanSizzle(panShouldSizzle ? 1 : -1);
    }
    const potShouldSizzle = rightBurnerOn && (potState.hasOil || potState.foodLabel !== null);
    if (potShouldSizzle !== potState.sizzlingAudioActive) {
      potState.sizzlingAudioActive = potShouldSizzle;
      audio.setPanSizzle(potShouldSizzle ? 1 : -1);
    }
  };

  // Separate Left & Right Burner Touch Controls
  interactables.push({
    id: `${idPrefix}_induction_left_btn`,
    name: 'Nút bếp từ bên trái',
    category: 'appliance',
    hitMeshes: [leftTouchPad, leftBtnProxy],
    maxDistance: 1.55,
    getVerb: () => (leftBurnerOn ? 'Tắt' : 'Bật'),
    getPrompt: () => (leftBurnerOn ? 'Tắt bếp trái' : 'Bật bếp trái'),
    interact: () => {
      leftBurnerOn = !leftBurnerOn;
      leftBtnMat.color.setHex(leftBurnerOn ? 0xff4520 : 0x6e7b8b);
      audio.playSwitch(leftBurnerOn);
      syncSizzleAudio();
      callbacks.onToast(leftBurnerOn ? 'Đã bật vòng bếp từ bên trái' : 'Đã tắt vòng bếp từ bên trái');
    },
  });

  interactables.push({
    id: `${idPrefix}_induction_right_btn`,
    name: 'Nút bếp từ bên phải',
    category: 'appliance',
    hitMeshes: [rightTouchPad, rightBtnProxy],
    maxDistance: 1.55,
    getVerb: () => (rightBurnerOn ? 'Tắt' : 'Bật'),
    getPrompt: () => (rightBurnerOn ? 'Tắt bếp phải' : 'Bật bếp phải'),
    interact: () => {
      rightBurnerOn = !rightBurnerOn;
      rightBtnMat.color.setHex(rightBurnerOn ? 0xff4520 : 0x6e7b8b);
      audio.playSwitch(rightBurnerOn);
      syncSizzleAudio();
      callbacks.onToast(rightBurnerOn ? 'Đã bật vòng bếp từ bên phải' : 'Đã tắt vòng bếp từ bên phải');
    },
  });

  // -------------------------------------------------------------------------
  // C. PREP & TABLEWARE STATION (Thớt + Khay dao kéo + Khay gia vị/dầu + Chồng bát đĩa + Giỏ đũa thìa muôi)
  // -------------------------------------------------------------------------
  const prepGroup = new THREE.Group();
  prepGroup.position.set(prepPos[0], prepPos[1], prepPos[2]);
  prepGroup.rotation.y = prepRotY;
  prepParent.add(prepGroup);

  // 1. Hardwood Cutting Board (`Thớt dùng để thái`)
  const boardGroup = new THREE.Group();
  boardGroup.position.set(-0.18, 0, 0.04);
  prepGroup.add(boardGroup);

  const cuttingBoard = new THREE.Mesh(rBox(0.28, 0.022, 0.2, 0.01, 2), mats.oakParquet);
  cuttingBoard.position.y = 0.011;
  cuttingBoard.castShadow = true;
  cuttingBoard.receiveShadow = true;
  const boardGroove = new THREE.Mesh(rBox(0.25, 0.023, 0.17, 0.008, 2), mats.walnutWood);
  boardGroove.position.y = 0.0112;
  boardGroup.add(cuttingBoard, boardGroove);

  // Food on cutting board (whole slab before slicing -> diced cubes after slicing)
  const boardFoodMat = new THREE.MeshStandardMaterial({ color: 0xd96b52, roughness: 0.4 });
  const wholeSlabOnBoard = new THREE.Mesh(rBox(0.13, 0.036, 0.08, 0.012, 2), boardFoodMat);
  wholeSlabOnBoard.position.y = 0.038;
  wholeSlabOnBoard.visible = false;
  boardGroup.add(wholeSlabOnBoard);

  const slicedGroupOnBoard = new THREE.Group();
  slicedGroupOnBoard.position.y = 0.032;
  slicedGroupOnBoard.visible = false;
  for (let s = 0; s < 5; s++) {
    const slice = new THREE.Mesh(rBox(0.024, 0.028, 0.075, 0.006, 2), boardFoodMat);
    slice.position.set((s - 2) * 0.03, 0, (s % 2) * 0.004);
    slicedGroupOnBoard.add(slice);
  }
  boardGroup.add(slicedGroupOnBoard);

  let boardFoodMeta: { label: string; rawColor: number; cookedColor: number } | null = null;
  let boardIsSliced = false;

  // Pickable Sliced Ingredient Portion (`HoldableItem` created on board so it can be carried to pan/pot)
  const slicedPortionMesh = new THREE.Group();
  const slicedPortionMat = new THREE.MeshStandardMaterial({ color: 0xd96b52, roughness: 0.4 });
  for (let p = 0; p < 4; p++) {
    const cube = new THREE.Mesh(rBox(0.028, 0.024, 0.05, 0.006, 2), slicedPortionMat);
    cube.position.set((p - 1.5) * 0.03, 0.012, 0);
    slicedPortionMesh.add(cube);
  }
  slicedPortionMesh.visible = false;

  const slicedFoodHoldable: HoldableItem = {
    id: `${idPrefix}_sliced_food`,
    name: 'Thực phẩm đã thái',
    mesh: slicedPortionMesh,
    homeParent: boardGroup,
    homePos: new THREE.Vector3(0, 0.022, 0),
    homeRot: new THREE.Euler(0, 0, 0),
    handOffset: new THREE.Vector3(0.01, 0.02, -0.04),
    handRot: new THREE.Euler(0, 0, 0),
    keepUpright: true,
    rawFoodMeta: { label: 'Thực phẩm tươi đã thái', rawColor: 0xd96b52, cookedColor: 0xb86424 },
    getActions: () => [],
    executeAction: () => {},
  };
  boardGroup.add(slicedPortionMesh);

  // 2. Knife & Scissors Tray (`Khay dao kéo có thể lấy`)
  const knifeTray = new THREE.Group();
  knifeTray.position.set(-0.22, 0, -0.14);
  prepGroup.add(knifeTray);

  const knifeBlock = new THREE.Mesh(rBox(0.16, 0.045, 0.11, 0.008, 2), mats.walnutDark);
  knifeBlock.position.y = 0.0225;
  knifeBlock.castShadow = true;
  knifeTray.add(knifeBlock);

  // Pickable Chef Knife (`Dao đầu bếp`)
  const knifeMesh = new THREE.Group();
  const knifeHandle = new THREE.Mesh(rBox(0.022, 0.02, 0.095, 0.006, 2), mats.ebonyBlackWood);
  knifeHandle.position.set(0, 0.012, 0.055);
  const knifeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.032, 0.145), mats.chrome);
  knifeBlade.position.set(0, 0.016, -0.062);
  knifeBlade.castShadow = true;
  knifeMesh.add(knifeHandle, knifeBlade);

  const sliceOnBoardNow = () => {
    if (!boardFoodMeta) {
      callbacks.onToast('Hãy lấy thực phẩm sống từ tủ lạnh đặt lên thớt trước khi thái');
      return;
    }
    if (boardIsSliced) {
      callbacks.onToast('Thực phẩm trên thớt đã được thái nhỏ — hãy cho vào nồi hoặc chảo');
      return;
    }
    boardIsSliced = true;
    wholeSlabOnBoard.visible = false;
    slicedGroupOnBoard.visible = true;
    audio.playKnifeChop();
    callbacks.onToast(`Đã thái lát ${boardFoodMeta.label} đều đẹp — bấm vào thớt để lấy cho vào nồi/chảo!`);
  };

  const chefKnifeItem: HoldableItem = {
    id: `${idPrefix}_chef_knife`,
    name: 'Dao đầu bếp',
    mesh: knifeMesh,
    homeParent: knifeTray,
    homePos: new THREE.Vector3(-0.035, 0.042, 0),
    homeRot: new THREE.Euler(0, 0, 0),
    handOffset: new THREE.Vector3(0.01, 0.01, -0.06),
    handRot: new THREE.Euler(0.15, 0, 0),
    returnPlaceLabel: 'về khay dao kéo',
    getActions: () =>
      boardFoodMeta && !boardIsSliced
        ? [{ id: 'chop_food', label: `Thái ${boardFoodMeta.label} trên thớt` }]
        : [],
    executeAction: (actionId) => {
      if (actionId === 'chop_food') sliceOnBoardNow();
    },
  };
  knifeMesh.position.copy(chefKnifeItem.homePos);
  knifeTray.add(knifeMesh);
  callbacks.onRegisterHoldable?.(chefKnifeItem);

  // Pickable Kitchen Scissors (`Kéo nhà bếp`)
  const scissorsMesh = new THREE.Group();
  [-0.012, 0.012].forEach((sx, idx) => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.004, 6, 14), mats.velvetCrimson);
    loop.rotation.x = Math.PI / 2;
    loop.position.set(sx, 0.01, 0.055);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.004, 0.095), mats.stainlessSteel);
    blade.position.set(sx * 0.3, 0.01 + idx * 0.003, -0.01);
    blade.rotation.y = (idx === 0 ? 1 : -1) * 0.08;
    scissorsMesh.add(loop, blade);
  });

  const scissorsItem: HoldableItem = {
    id: `${idPrefix}_kitchen_scissors`,
    name: 'Kéo nhà bếp',
    mesh: scissorsMesh,
    homeParent: knifeTray,
    homePos: new THREE.Vector3(0.038, 0.042, 0),
    homeRot: new THREE.Euler(0, 0, 0),
    handOffset: new THREE.Vector3(0.01, 0.01, -0.05),
    handRot: new THREE.Euler(0.1, 0, 0),
    returnPlaceLabel: 'về khay dao kéo',
    getActions: () =>
      boardFoodMeta && !boardIsSliced
        ? [{ id: 'snip_food', label: `Cắt nhỏ ${boardFoodMeta.label}` }]
        : [],
    executeAction: (actionId) => {
      if (actionId === 'snip_food') sliceOnBoardNow();
    },
  };
  scissorsMesh.position.copy(scissorsItem.homePos);
  knifeTray.add(scissorsMesh);
  callbacks.onRegisterHoldable?.(scissorsItem);

  interactables.push({
    id: `${idPrefix}_pickup_knife`,
    name: 'Dao đầu bếp',
    category: 'pickup',
    hitMeshes: [knifeHandle, knifeBlade],
    maxDistance: 1.55,
    getVerb: () => 'Cầm',
    getPrompt: () => 'Cầm dao đầu bếp để thái thức ăn trên thớt',
    interact: () => callbacks.onGiveItemToHand(chefKnifeItem),
  });

  interactables.push({
    id: `${idPrefix}_pickup_scissors`,
    name: 'Kéo nhà bếp',
    category: 'pickup',
    hitMeshes: [scissorsMesh],
    maxDistance: 1.55,
    getVerb: () => 'Cầm',
    getPrompt: () => 'Cầm kéo nhà bếp từ khay dao kéo',
    interact: () => callbacks.onGiveItemToHand(scissorsItem),
  });

  // Cutting Board Interaction: place raw fridge food -> slice with knife -> pick up sliced food
  interactables.push({
    id: `${idPrefix}_cutting_board`,
    name: 'Thớt gỗ thái thức ăn',
    category: 'appliance',
    hitMeshes: [cuttingBoard, boardGroove, wholeSlabOnBoard, slicedGroupOnBoard],
    maxDistance: 1.55,
    getVerb: () => {
      const held = callbacks.getHeldItem();
      if (!boardFoodMeta && held?.rawFoodMeta) return 'Đặt';
      if (boardFoodMeta && !boardIsSliced) return 'Thái';
      if (boardFoodMeta && boardIsSliced) return 'Cầm';
      return 'Dùng';
    },
    getPrompt: () => {
      const held = callbacks.getHeldItem();
      if (!boardFoodMeta) {
        return held?.rawFoodMeta
          ? `Đặt ${held.rawFoodMeta.label} lên thớt để thái`
          : 'Thớt gỗ (Lấy đồ ăn sống từ tủ lạnh đặt lên để thái)';
      }
      if (!boardIsSliced) {
        return held?.id === chefKnifeItem.id || held?.id === scissorsItem.id
          ? `Thái ${boardFoodMeta.label} trên thớt`
          : `Cầm dao trên khay bên cạnh để thái ${boardFoodMeta.label}`;
      }
      return `Lấy ${boardFoodMeta.label} đã thái cho vào nồi/chảo`;
    },
    interact: () => {
      const held = callbacks.getHeldItem();
      if (!boardFoodMeta) {
        if (held?.rawFoodMeta) {
          boardFoodMeta = { ...held.rawFoodMeta };
          boardIsSliced = false;
          boardFoodMat.color.setHex(boardFoodMeta.rawColor);
          wholeSlabOnBoard.visible = true;
          slicedGroupOnBoard.visible = false;
          callbacks.onConsumeHeldItem();
          // Return fridge source prop cleanly to fridge home so fridge stays stocked
          held.homeParent.add(held.mesh);
          held.mesh.position.copy(held.homePos);
          held.mesh.rotation.copy(held.homeRot);
          audio.playPlaceOnTable();
          callbacks.onToast(`Đã đặt ${boardFoodMeta.label} lên thớt — hãy cầm dao ở khay bên cạnh để thái!`);
        } else {
          callbacks.onToast('Hãy mở tủ lạnh lấy thịt, cá, gà hoặc rau xanh đem đặt lên thớt');
        }
        return;
      }

      if (!boardIsSliced) {
        if (held?.id === chefKnifeItem.id || held?.id === scissorsItem.id) {
          sliceOnBoardNow();
        } else {
          callbacks.onToast('Hãy cầm dao đầu bếp hoặc kéo ở khay bên cạnh để thái thực phẩm');
        }
        return;
      }

      // If player is holding knife/scissors when picking up sliced food, return knife to tray automatically
      if (held?.id === chefKnifeItem.id || held?.id === scissorsItem.id) {
        callbacks.onConsumeHeldItem();
        held.homeParent.add(held.mesh);
        held.mesh.position.copy(held.homePos);
        held.mesh.rotation.copy(held.homeRot);
      }

      slicedFoodHoldable.name = `${boardFoodMeta.label} đã thái`;
      slicedFoodHoldable.rawFoodMeta = { ...boardFoodMeta, label: `${boardFoodMeta.label} đã thái` };
      slicedPortionMat.color.setHex(boardFoodMeta.rawColor);
      slicedPortionMesh.visible = true;
      slicedGroupOnBoard.visible = false;
      boardFoodMeta = null;
      boardIsSliced = false;
      callbacks.onGiveItemToHand(slicedFoodHoldable);
      callbacks.onToast('Đang cầm thực phẩm đã thái — trỏ vào nồi hoặc chảo trên bếp từ để cho vào nấu!');
    },
  });

  // 3. Spice & Cooking Oil Tray (`Khay để đồ gia vị và dầu chiên`)
  const spiceTray = new THREE.Group();
  spiceTray.position.set(0.04, 0, -0.13);
  prepGroup.add(spiceTray);

  const caddyTray = new THREE.Mesh(rBox(0.22, 0.024, 0.12, 0.008, 2), mats.walnutWood);
  caddyTray.position.y = 0.012;
  spiceTray.add(caddyTray);

  // Golden Cooking Oil Bottle
  const oilBottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.028, 0.145, 14),
    new THREE.MeshPhysicalMaterial({
      color: 0xf0be3d,
      roughness: 0.1,
      transparent: true,
      opacity: 0.85,
      clearcoat: 0.9,
    }),
  );
  oilBottle.position.set(-0.068, 0.092, 0);
  const oilSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.01, 0.036, 10), mats.chrome);
  oilSpout.position.set(-0.068, 0.178, 0);
  spiceTray.add(oilBottle, oilSpout);

  // Salt, Pepper & Fish Sauce / Soy Jars
  const spiceJars: THREE.Mesh[] = [];
  [
    { x: -0.01, col: 0xf3efe6, h: 0.095 },
    { x: 0.038, col: 0x5c3c24, h: 0.11 },
    { x: 0.082, col: 0xb83722, h: 0.09 },
  ].forEach((sp) => {
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.021, sp.h, 12),
      new THREE.MeshStandardMaterial({ color: sp.col, roughness: 0.32 }),
    );
    jar.position.set(sp.x, 0.02 + sp.h / 2, 0);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 12), mats.brushedBrass);
    cap.position.set(sp.x, 0.02 + sp.h + 0.007, 0);
    spiceTray.add(jar, cap);
    spiceJars.push(jar);
  });

  interactables.push({
    id: `${idPrefix}_oil_spice_tray`,
    name: 'Khay gia vị và dầu chiên',
    category: 'appliance',
    hitMeshes: [caddyTray, oilBottle, oilSpout, ...spiceJars],
    maxDistance: 1.6,
    getVerb: () => 'Dùng',
    getPrompt: () => 'Cho dầu chiên và nêm gia vị vào nồi & chảo',
    interact: () => {
      panState.hasOil = true;
      panState.hasSpice = true;
      panState.oilMesh.visible = true;
      potState.hasOil = true;
      potState.hasSpice = true;
      potState.oilMesh.visible = true;
      audio.playLiquidPour(0.55);
      syncSizzleAudio();
      callbacks.onToast('Đã rưới dầu chiên vàng óng và nêm gia vị thơm lừng vào nồi & chảo!');
    },
  });

  // 4. Concave Bowl & Plate Stacks (`Các chồng bát, đĩa có thể đựng đồ ăn`) + Utensil Basket (`Giỏ đựng đũa, thìa, muôi`)
  // Helper to build a concave dish (`'bowl' | 'plate'`) that tracks `empty -> full -> dirty`!
  interface DishRecord {
    kind: 'bowl' | 'plate';
    item: HoldableItem;
    state: 'clean' | 'cooked_food' | 'dirty';
    foodLabel: string;
    foodMesh: THREE.Group;
    foodMat: THREE.MeshStandardMaterial;
    stainMesh: THREE.Mesh;
    onCustomTable: boolean;
  }

  const buildInteractiveDish = (
    kind: 'bowl' | 'plate',
    homePos: THREE.Vector3,
    idx: number,
  ): DishRecord => {
    const g = new THREE.Group();
    const shellGeo =
      kind === 'bowl'
        ? createConcaveVesselGeo(0.036, 0.068, 0.052, 0.005, 0.007, 24)
        : createConcaveVesselGeo(0.072, 0.112, 0.022, 0.005, 0.006, 26);
    const shell = new THREE.Mesh(shellGeo, mats.ceramicOrnamental);
    shell.castShadow = true;
    const goldRim = new THREE.Mesh(
      new THREE.TorusGeometry(kind === 'bowl' ? 0.067 : 0.111, 0.0022, 6, 24),
      mats.brushedBrass,
    );
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = kind === 'bowl' ? 0.052 : 0.022;
    g.add(shell, goldRim);

    const foodMat = new THREE.MeshStandardMaterial({ color: 0xb86828, roughness: 0.36 });
    const foodMesh = new THREE.Group();
    foodMesh.position.y = kind === 'bowl' ? 0.024 : 0.012;
    foodMesh.visible = false;
    for (let m = 0; m < 5; m++) {
      const a = (m / 5) * Math.PI * 2;
      const r = m === 0 ? 0 : kind === 'bowl' ? 0.024 : 0.036;
      const chunk = new THREE.Mesh(rBox(0.032, 0.02, 0.026, 0.007, 2), foodMat);
      chunk.position.set(Math.cos(a) * r, (m % 2) * 0.005, Math.sin(a) * r);
      chunk.rotation.y = a;
      foodMesh.add(chunk);
    }
    const garnish = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.005, 0.012), mats.foliageBright);
    garnish.position.y = 0.015;
    foodMesh.add(garnish);
    g.add(foodMesh);

    const stainMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(
        kind === 'bowl' ? 0.038 : 0.068,
        kind === 'bowl' ? 0.032 : 0.065,
        0.003,
        16,
      ),
      new THREE.MeshStandardMaterial({ color: 0x8a4b1c, roughness: 0.25, transparent: true, opacity: 0.72 }),
    );
    stainMesh.position.y = kind === 'bowl' ? 0.009 : 0.008;
    stainMesh.visible = false;
    g.add(stainMesh);

    const labelVi = kind === 'bowl' ? 'Bát sứ' : 'Đĩa sứ';
    const rec: DishRecord = {
      kind,
      item: null as unknown as HoldableItem,
      state: 'clean',
      foodLabel: 'Món ngon',
      foodMesh,
      foodMat,
      stainMesh,
      onCustomTable: false,
    };

    const eatFromDish = () => {
      if (rec.state !== 'cooked_food') return;
      rec.state = 'dirty';
      rec.foodMesh.visible = false;
      rec.stainMesh.visible = true;
      audio.playEatUtensil();
      callbacks.onToast(
        `Đã dùng đũa thìa thưởng thức hết ${rec.foodLabel}! Hãy đem ${labelVi.toLowerCase()} bẩn ra chậu rửa bát`,
      );
    };

    const dishItem: HoldableItem = {
      id: `${idPrefix}_${kind}_${idx}`,
      name: labelVi,
      mesh: g,
      homeParent: prepGroup,
      homePos,
      homeRot: new THREE.Euler(0, 0, 0),
      handOffset: new THREE.Vector3(0.01, 0.015, -0.05),
      handRot: new THREE.Euler(0, 0, 0),
      keepUpright: true,
      returnPlaceLabel: `về chồng ${labelVi.toLowerCase()}`,
      onPlacedOnSurface: (custom) => {
        rec.onCustomTable = custom;
      },
      getActions: () => {
        if (rec.state === 'cooked_food') {
          return [{ id: 'eat_meal', label: `Dùng đũa thìa ăn ${rec.foodLabel}` }];
        }
        return [];
      },
      executeAction: (actionId) => {
        if (actionId === 'eat_meal') eatFromDish();
      },
    };
    rec.item = dishItem;
    g.position.copy(homePos);
    prepGroup.add(g);
    callbacks.onRegisterHoldable?.(dishItem);

    interactables.push({
      id: `${idPrefix}_dish_hit_${kind}_${idx}`,
      name: labelVi,
      category: 'pickup',
      hitMeshes: [shell, goldRim, foodMesh, stainMesh],
      maxDistance: 1.6,
      getVerb: () => {
        const held = callbacks.getHeldItem();
        if (rec.state === 'cooked_food' && (held?.id === utensilsItem.id || rec.onCustomTable)) {
          return 'Ăn';
        }
        return 'Cầm';
      },
      getPrompt: () => {
        const held = callbacks.getHeldItem();
        if (rec.state === 'cooked_food') {
          if (held?.id === utensilsItem.id) {
            return `Cầm đũa thìa ăn ${rec.foodLabel} trong ${labelVi.toLowerCase()}`;
          }
          if (rec.onCustomTable) {
            return `Thưởng thức ${rec.foodLabel} (Hoặc cầm đũa thìa ăn)`;
          }
          return `Cầm ${labelVi.toLowerCase()} đựng ${rec.foodLabel}`;
        }
        if (rec.state === 'dirty') {
          return `Cầm ${labelVi.toLowerCase()} bẩn đem vào chậu rửa bát`;
        }
        return `Cầm ${labelVi.toLowerCase()} (Đựng & xới đồ ăn chín)`;
      },
      interact: () => {
        const held = callbacks.getHeldItem();
        if (rec.state === 'cooked_food' && (held?.id === utensilsItem.id || rec.onCustomTable)) {
          eatFromDish();
          return;
        }
        rec.onCustomTable = false;
        callbacks.onGiveItemToHand(dishItem);
        audio.playDishClink();
      },
    });

    return rec;
  };

  // Visual base stacks of bowls & plates + active pickable top bowls & plates
  for (let b = 0; b < 2; b++) {
    const baseBowl = new THREE.Mesh(
      createConcaveVesselGeo(0.036, 0.068, 0.052, 0.005, 0.007, 20),
      mats.ceramicOrnamental,
    );
    baseBowl.position.set(0.09, b * 0.018, 0.055);
    prepGroup.add(baseBowl);

    const basePlate = new THREE.Mesh(
      createConcaveVesselGeo(0.072, 0.112, 0.022, 0.005, 0.006, 22),
      mats.ceramicOrnamental,
    );
    basePlate.position.set(0.27, b * 0.012, 0.055);
    prepGroup.add(basePlate);
  }

  const bowlRecord = buildInteractiveDish('bowl', new THREE.Vector3(0.09, 0.038, 0.055), 0);
  const plateRecord = buildInteractiveDish('plate', new THREE.Vector3(0.27, 0.026, 0.055), 0);
  const allDishes = [bowlRecord, plateRecord];

  // 5. Utensil Basket (`Giỏ đựng đũa, thìa, muôi`)
  const utensilCaddy = new THREE.Group();
  utensilCaddy.position.set(0.24, 0, -0.13);
  prepGroup.add(utensilCaddy);

  const caddyCup = new THREE.Mesh(
    createConcaveVesselGeo(0.042, 0.052, 0.125, 0.006, 0.008, 18),
    mats.potCeramic,
  );
  caddyCup.castShadow = true;
  const caddyRim = new THREE.Mesh(new THREE.TorusGeometry(0.051, 0.003, 6, 18), mats.brushedBrass);
  caddyRim.rotation.x = Math.PI / 2;
  caddyRim.position.y = 0.125;
  // Soup ladle (`muôi`) permanently decorating the caddy alongside pickable chopsticks & spoon
  const ladleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.19, 8), mats.chrome);
  ladleStem.position.set(-0.018, 0.11, -0.01);
  ladleStem.rotation.z = 0.18;
  const ladleCup = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mats.chrome,
  );
  ladleCup.rotation.x = Math.PI;
  ladleCup.position.set(-0.032, 0.195, -0.01);
  utensilCaddy.add(caddyCup, caddyRim, ladleStem, ladleCup);

  // Pickable Chopsticks & Spoon (`Đũa và thìa`)
  const utensilsMesh = new THREE.Group();
  [-0.008, 0.004].forEach((cx) => {
    const chopstick = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.004, 0.21, 8), mats.walnutDark);
    chopstick.position.set(cx, 0.095, 0.008);
    chopstick.rotation.z = -0.1;
    utensilsMesh.add(chopstick);
  });
  const spoonStem = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.0035, 0.17, 8), mats.stainlessSteel);
  spoonStem.position.set(0.018, 0.088, -0.006);
  spoonStem.rotation.z = -0.14;
  const spoonHead = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), mats.stainlessSteel);
  spoonHead.scale.set(0.75, 1.35, 0.35);
  spoonHead.position.set(0.028, 0.17, -0.006);
  utensilsMesh.add(spoonStem, spoonHead);

  const utensilsItem: HoldableItem = {
    id: `${idPrefix}_chopsticks_spoon`,
    name: 'Đũa và thìa',
    mesh: utensilsMesh,
    homeParent: utensilCaddy,
    homePos: new THREE.Vector3(0.006, 0.02, 0),
    homeRot: new THREE.Euler(0, 0, 0),
    handOffset: new THREE.Vector3(0.01, 0.01, -0.05),
    handRot: new THREE.Euler(0.4, 0, 0),
    returnPlaceLabel: 'về giỏ đựng đũa thìa',
    getActions: () => [],
    executeAction: () => {},
  };
  utensilsMesh.position.copy(utensilsItem.homePos);
  utensilCaddy.add(utensilsMesh);
  callbacks.onRegisterHoldable?.(utensilsItem);

  interactables.push({
    id: `${idPrefix}_utensil_basket`,
    name: 'Giỏ đựng đũa, thìa, muôi',
    category: 'pickup',
    hitMeshes: [caddyCup, caddyRim, ladleStem, utensilsMesh],
    maxDistance: 1.6,
    getVerb: () => {
      const held = callbacks.getHeldItem();
      const heldDish = allDishes.find((d) => d.item.id === held?.id);
      return heldDish && heldDish.state === 'cooked_food' ? 'Ăn' : 'Cầm';
    },
    getPrompt: () => {
      const held = callbacks.getHeldItem();
      const heldDish = allDishes.find((d) => d.item.id === held?.id);
      if (heldDish && heldDish.state === 'cooked_food') {
        return `Lấy đũa thìa ăn ${heldDish.foodLabel} ngay`;
      }
      return 'Cầm đũa và thìa để thưởng thức món ăn';
    },
    interact: () => {
      const held = callbacks.getHeldItem();
      const heldDish = allDishes.find((d) => d.item.id === held?.id);
      if (heldDish && heldDish.state === 'cooked_food') {
        heldDish.item.executeAction('eat_meal');
        return;
      }
      callbacks.onGiveItemToHand(utensilsItem);
      audio.playDishClink();
    },
  });

  // -------------------------------------------------------------------------
  // D. PAN & POT INTERACTIONS (Load Raw/Sliced Food -> Cook -> Scoop into Bowl/Plate)
  // -------------------------------------------------------------------------
  const registerVesselInteractable = (
    vesselId: string,
    vesselName: string,
    hitMeshes: THREE.Object3D[],
    st: VesselFoodState,
    isLeftBurner: () => boolean,
  ) => {
    interactables.push({
      id: vesselId,
      name: vesselName,
      category: 'appliance',
      hitMeshes,
      maxDistance: 1.6,
      getVerb: () => {
        const held = callbacks.getHeldItem();
        const heldDish = allDishes.find((d) => d.item.id === held?.id);
        if (st.foodLabel && st.cookProgress >= 1 && heldDish && heldDish.state === 'clean') {
          return 'Đặt';
        }
        if (!st.foodLabel && held?.rawFoodMeta) return 'Đặt';
        return 'Dùng';
      },
      getPrompt: () => {
        const held = callbacks.getHeldItem();
        const heldDish = allDishes.find((d) => d.item.id === held?.id);
        if (!st.foodLabel) {
          if (held?.rawFoodMeta) {
            return `Cho ${held.rawFoodMeta.label} vào ${vesselName.toLowerCase()}`;
          }
          return `${vesselName} lõm sâu (Lấy đồ ăn từ tủ lạnh hoặc thớt cho vào nấu)`;
        }
        if (st.cookProgress < 1) {
          const pct = Math.round(st.cookProgress * 100);
          return isLeftBurner()
            ? `Đang nấu chín ${st.foodLabel} (${pct}%)...`
            : `${st.foodLabel} trong ${vesselName.toLowerCase()} — bấm nút Bật bếp để nấu chín`;
        }
        if (heldDish && heldDish.state === 'clean') {
          return `Xới ${st.foodLabel} chín thơm ra ${heldDish.item.name.toLowerCase()}`;
        }
        if (heldDish && heldDish.state === 'dirty') {
          return `${heldDish.item.name} đang bẩn — hãy đem rửa sạch trước khi xới thức ăn mới`;
        }
        return `${st.foodLabel} đã chín vàng thơm! Hãy cầm bát hoặc đĩa bên cạnh để xới ra`;
      },
      interact: () => {
        const held = callbacks.getHeldItem();
        const heldDish = allDishes.find((d) => d.item.id === held?.id);

        // 1. Put raw or sliced food into hollow pan/pot
        if (!st.foodLabel && held?.rawFoodMeta) {
          st.foodLabel = held.rawFoodMeta.label;
          st.rawColor.setHex(held.rawFoodMeta.rawColor);
          st.cookedColor.setHex(held.rawFoodMeta.cookedColor);
          st.cookProgress = 0;
          st.morselMat.color.copy(st.rawColor);
          st.foodGroup.visible = true;
          callbacks.onConsumeHeldItem();

          if (held.id === slicedFoodHoldable.id) {
            slicedPortionMesh.visible = false;
            boardGroup.add(slicedPortionMesh);
          } else {
            held.homeParent.add(held.mesh);
            held.mesh.position.copy(held.homePos);
            held.mesh.rotation.copy(held.homeRot);
          }

          audio.playPlaceOnTable();
          syncSizzleAudio();
          callbacks.onToast(
            isLeftBurner()
              ? `Đã cho ${st.foodLabel} vào ${vesselName.toLowerCase()} nóng xèo xèo!`
              : `Đã cho ${st.foodLabel} vào ${vesselName.toLowerCase()} — bấm nút Bật bếp để nấu chín`,
          );
          return;
        }

        // 2. Scoop cooked food onto clean bowl or plate
        if (st.foodLabel && st.cookProgress >= 1) {
          if (heldDish && heldDish.state === 'clean') {
            heldDish.state = 'cooked_food';
            heldDish.foodLabel = st.foodLabel;
            heldDish.foodMat.color.copy(st.cookedColor);
            heldDish.foodMesh.visible = true;
            heldDish.stainMesh.visible = false;

            const cookedName = st.foodLabel;
            st.foodLabel = null;
            st.cookProgress = 0;
            st.foodGroup.visible = false;
            st.oilMesh.visible = false;
            st.hasOil = false;
            syncSizzleAudio();
            audio.playDishClink();
            callbacks.onToast(
              `Đã xới ${cookedName} chín nóng hổi ra ${heldDish.item.name.toLowerCase()} — lấy đũa thìa để ăn!`,
            );
          } else {
            callbacks.onToast('Hãy cầm bát sứ hoặc đĩa sứ sạch ở chồng bát đĩa bên cạnh để xới đồ ăn chín');
          }
          return;
        }

        if (st.foodLabel && st.cookProgress < 1 && !isLeftBurner()) {
          callbacks.onToast('Hãy bấm nút Bật bếp trái / Bếp phải trên mặt bếp từ để đun chín thức ăn');
        } else if (!st.foodLabel) {
          callbacks.onToast('Hãy mở tủ lạnh lấy gà, cá, trứng, thịt bò, thịt lợn hoặc rau xanh cho vào nấu');
        }
      },
    });
  };

  registerVesselInteractable(
    `${idPrefix}_frying_pan`,
    'Chảo chiên bếp trái',
    [panShell, panRim, panHandle, panState.foodGroup],
    panState,
    () => leftBurnerOn,
  );
  registerVesselInteractable(
    `${idPrefix}_cooking_pot`,
    'Nồi nấu bếp phải',
    [potShell, potRim, potState.foodGroup],
    potState,
    () => rightBurnerOn,
  );

  // -------------------------------------------------------------------------
  // E. DISH SOAP BOTTLE & STAINLESS DISH DRYING RACK (Beside 2-Basin Kitchen Sink!)
  // -------------------------------------------------------------------------
  const dishWashGroup = new THREE.Group();
  dishWashGroup.position.set(dishWashPos[0], dishWashPos[1], dishWashPos[2]);
  dishWashGroup.rotation.y = dishWashRotY;
  dishWashParent.add(dishWashGroup);

  // Dish Soap Bottle (`Chai nước rửa bát`)
  const soapBottleGroup = new THREE.Group();
  soapBottleGroup.position.set(-0.21, 0, 0.05);
  dishWashGroup.add(soapBottleGroup);

  const soapBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.032, 0.135, 16),
    new THREE.MeshPhysicalMaterial({
      color: 0x35c978,
      roughness: 0.15,
      transparent: true,
      opacity: 0.88,
      clearcoat: 0.85,
    }),
  );
  soapBody.position.y = 0.068;
  soapBody.castShadow = true;
  const soapPumpNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.026, 12), mats.ceramicWhite);
  soapPumpNeck.position.y = 0.146;
  const soapNozzle = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.008, 0.012), mats.ceramicWhite);
  soapNozzle.position.set(0.014, 0.158, 0);
  soapBottleGroup.add(soapBody, soapPumpNeck, soapNozzle);

  interactables.push({
    id: `${idPrefix}_dish_soap`,
    name: 'Chai nước rửa bát tạo bọt',
    category: 'water',
    hitMeshes: [soapBody, soapPumpNeck, soapNozzle],
    maxDistance: 1.6,
    getVerb: () => 'Rửa',
    getPrompt: () => 'Xịt nước rửa bát vào chậu rửa làm sủi bọt trắng',
    interact: () => {
      if (!sinkController) return;
      if (!sinkController.hasDirtyDish()) {
        callbacks.onToast('Hãy đặt bát hoặc đĩa đã ăn xong vào chậu rửa bát trước khi xịt nước rửa bát');
        return;
      }
      if (sinkController.applyDishSoap()) {
        audio.playSoapFoam();
        callbacks.onToast('Bọt xà phòng rửa bát đang sủi trắng xóa! Hãy xả nước sạch ở vòi để tráng bát');
      }
    },
  });

  // Stainless Steel Dish Drying Rack (`Giá phơi bát đĩa`)
  const rackGroup = new THREE.Group();
  rackGroup.position.set(0.06, 0, 0);
  dishWashGroup.add(rackGroup);

  const dripTray = new THREE.Mesh(rBox(0.34, 0.014, 0.24, 0.006, 2), mats.matteBlackMetal);
  dripTray.position.y = 0.007;
  rackGroup.add(dripTray);

  // Wire frame rails & vertical plate/bowl drying ribs
  [-0.1, 0.1].forEach((rz) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.32, 8), mats.chrome);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, 0.055, rz);
    rackGroup.add(rail);
  });
  for (let slot = 0; slot < 7; slot++) {
    const sx = -0.12 + slot * 0.04;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.003, 6, 14, Math.PI), mats.chrome);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(sx, 0.015, 0);
    rackGroup.add(arch);
  }

  // Visual dried clean dishes placed on drying rack slots
  const rackCleanBowl = new THREE.Mesh(
    createConcaveVesselGeo(0.036, 0.068, 0.052, 0.005, 0.007, 20),
    mats.ceramicOrnamental,
  );
  rackCleanBowl.position.set(-0.06, 0.072, 0);
  rackCleanBowl.rotation.z = 1.22;
  rackCleanBowl.visible = false;

  const rackCleanPlate = new THREE.Mesh(
    createConcaveVesselGeo(0.072, 0.112, 0.022, 0.005, 0.006, 22),
    mats.ceramicOrnamental,
  );
  rackCleanPlate.position.set(0.04, 0.095, 0);
  rackCleanPlate.rotation.z = 1.38;
  rackCleanPlate.visible = false;
  rackGroup.add(rackCleanBowl, rackCleanPlate);

  const rackProxy = addHandleHitProxy(rackGroup, 0, 0.06, 0, 0.34, 0.14, 0.24);
  interactables.push({
    id: `${idPrefix}_drying_rack`,
    name: 'Giá phơi bát đĩa sạch',
    category: 'appliance',
    hitMeshes: [dripTray, rackProxy, rackCleanBowl, rackCleanPlate],
    maxDistance: 1.6,
    getVerb: () => 'Đặt',
    getPrompt: () => {
      const held = callbacks.getHeldItem();
      const heldDish = allDishes.find((d) => d.item.id === held?.id);
      if (sinkController?.hasCleanDish()) {
        return 'Lấy bát/đĩa đã tráng nước sạch đặt lên giá phơi';
      }
      if (heldDish && heldDish.state === 'clean') {
        return `Úp ${heldDish.item.name.toLowerCase()} sạch lên giá phơi ráo nước`;
      }
      return 'Giá phơi bát đĩa (Rửa sạch bát đĩa ở chậu bên cạnh rồi cho lên phơi)';
    },
    interact: () => {
      // Case 1: Clean rinsed dish waiting inside the 2-basin sink -> move right onto drying rack & restore dish stack!
      if (sinkController?.hasCleanDish()) {
        const cleanKind = sinkController.takeCleanDish();
        if (cleanKind === 'bowl') {
          rackCleanBowl.visible = true;
          bowlRecord.state = 'clean';
          bowlRecord.stainMesh.visible = false;
          bowlRecord.foodMesh.visible = false;
          bowlRecord.item.mountedInAppliance = false;
          bowlRecord.item.mesh.visible = true;
          prepGroup.add(bowlRecord.item.mesh);
          bowlRecord.item.mesh.position.copy(bowlRecord.item.homePos);
        } else if (cleanKind === 'plate') {
          rackCleanPlate.visible = true;
          plateRecord.state = 'clean';
          plateRecord.stainMesh.visible = false;
          plateRecord.foodMesh.visible = false;
          plateRecord.item.mountedInAppliance = false;
          plateRecord.item.mesh.visible = true;
          prepGroup.add(plateRecord.item.mesh);
          plateRecord.item.mesh.position.copy(plateRecord.item.homePos);
        }
        audio.playPlaceOnTable();
        callbacks.onToast('Đã xếp bát đĩa sạch tinh tươm lên giá phơi ráo nước!');
        return;
      }

      // Case 2: Player is holding a clean dish in hand -> place onto drying rack
      const held = callbacks.getHeldItem();
      const heldDish = allDishes.find((d) => d.item.id === held?.id);
      if (heldDish) {
        if (heldDish.state !== 'clean') {
          callbacks.onToast('Bát đĩa chưa sạch — hãy cho vào chậu rửa xịt xà phòng sủi bọt và xả nước sạch trước');
          return;
        }
        callbacks.onConsumeHeldItem();
        if (heldDish.kind === 'bowl') rackCleanBowl.visible = true;
        else rackCleanPlate.visible = true;
        prepGroup.add(heldDish.item.mesh);
        heldDish.item.mesh.position.copy(heldDish.item.homePos);
        heldDish.item.mesh.rotation.set(0, 0, 0);
        audio.playPlaceOnTable();
        callbacks.onToast(`Đã úp ${heldDish.item.name.toLowerCase()} sạch lên giá phơi!`);
        return;
      }

      callbacks.onToast('Hãy rửa bát đĩa bẩn trong chậu rửa, xịt nước rửa bát sủi bọt và xả sạch rồi cho lên giá phơi');
    },
  });

  // Connect dirty dish -> 2-Basin Kitchen Sink placement!
  // We attach a helper onto `sinkController` via a thin proximity interactable or directly when user clicks the sink basin while holding a dirty dish!
  if (sinkController) {
    (sinkController as SinkDishWashController & {
      tryHandleHeldDish?: () => boolean;
      onCleanDishTakenToHand?: (kind: 'bowl' | 'plate') => void;
    }).tryHandleHeldDish = () => {
      const held = callbacks.getHeldItem();
      const heldDish = allDishes.find((d) => d.item.id === held?.id);
      if (heldDish && (heldDish.state === 'dirty' || heldDish.state === 'cooked_food')) {
        if (sinkController.placeDirtyDish(heldDish.kind)) {
          callbacks.onConsumeHeldItem();
          heldDish.state = 'dirty';
          heldDish.foodMesh.visible = false;
          heldDish.stainMesh.visible = false;
          heldDish.item.mountedInAppliance = true;
          heldDish.item.mesh.visible = false;
          audio.playDishClink();
          callbacks.onToast(
            `Đã đặt ${heldDish.item.name.toLowerCase()} bẩn vào chậu rửa — hãy mở vòi xả nước và xịt nước rửa bát làm sủi bọt!`,
          );
          return true;
        }
      }
      return false;
    };

    (sinkController as SinkDishWashController & {
      onCleanDishTakenToHand?: (kind: 'bowl' | 'plate') => void;
    }).onCleanDishTakenToHand = (kind) => {
      const target = kind === 'bowl' ? bowlRecord : plateRecord;
      target.state = 'clean';
      target.foodMesh.visible = false;
      target.stainMesh.visible = false;
      target.item.mountedInAppliance = false;
      target.item.mesh.visible = true;
      callbacks.onGiveItemToHand(target.item);
      audio.playDishClink();
      callbacks.onToast(`Đã cầm ${target.item.name.toLowerCase()} sạch bóng — hãy đặt lên giá phơi bên cạnh!`);
    };
  }

  // -------------------------------------------------------------------------
  // F. SMALL KITCHEN TRASH BIN (`Thùng rác nhỏ`)
  // -------------------------------------------------------------------------
  const trashBin = new THREE.Group();
  trashBin.position.set(trashPos[0], trashPos[1], trashPos[2]);
  trashParent.add(trashBin);

  const binBody = new THREE.Mesh(
    createConcaveVesselGeo(0.105, 0.132, 0.33, 0.008, 0.012, 22),
    mats.stainlessSteel,
  );
  binBody.castShadow = true;
  binBody.receiveShadow = true;
  const binBaseRing = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.008, 8, 22), mats.matteBlackMetal);
  binBaseRing.rotation.x = Math.PI / 2;
  binBaseRing.position.y = 0.008;
  const binPedal = new THREE.Mesh(rBox(0.055, 0.014, 0.04, 0.004, 2), mats.matteBlackMetal);
  binPedal.position.set(0, 0.02, 0.125);

  const binLidPivot = new THREE.Group();
  binLidPivot.position.set(0, 0.332, -0.125);
  const binLid = new THREE.Mesh(new THREE.CylinderGeometry(0.134, 0.136, 0.018, 22), mats.chrome);
  binLid.position.set(0, 0.009, 0.125);
  const binLidHandle = new THREE.Mesh(rBox(0.045, 0.014, 0.016, 0.004, 2), mats.matteBlackMetal);
  binLidHandle.position.set(0, 0.022, 0.125);
  binLidPivot.add(binLid, binLidHandle);
  trashBin.add(binBody, binBaseRing, binPedal, binLidPivot);

  let trashOpen = false;
  interactables.push({
    id: `${idPrefix}_small_trash_bin`,
    name: 'Thùng rác nhỏ nhà bếp',
    category: 'appliance',
    hitMeshes: [binBody, binLid, binPedal],
    maxDistance: 1.55,
    getVerb: () => {
      const held = callbacks.getHeldItem();
      const heldDish = allDishes.find((d) => d.item.id === held?.id);
      if (held?.id === slicedFoodHoldable.id || (heldDish && heldDish.state === 'cooked_food')) {
        return 'Đặt';
      }
      return trashOpen ? 'Đóng' : 'Mở';
    },
    getPrompt: () => {
      const held = callbacks.getHeldItem();
      const heldDish = allDishes.find((d) => d.item.id === held?.id);
      if (held?.id === slicedFoodHoldable.id) {
        return 'Bỏ đồ ăn thừa vào thùng rác nhỏ';
      }
      if (heldDish && heldDish.state === 'cooked_food') {
        return `Đổ thức ăn thừa trong ${heldDish.item.name.toLowerCase()} vào thùng rác`;
      }
      return trashOpen ? 'Đóng nắp thùng rác nhỏ' : 'Mở nắp thùng rác nhỏ';
    },
    interact: () => {
      const held = callbacks.getHeldItem();
      const heldDish = allDishes.find((d) => d.item.id === held?.id);
      if (held?.id === slicedFoodHoldable.id) {
        callbacks.onConsumeHeldItem();
        slicedPortionMesh.visible = false;
        boardGroup.add(slicedPortionMesh);
        trashOpen = true;
        audio.playTrashLid(true);
        callbacks.onToast('Đã bỏ thức ăn thừa gọn gàng vào thùng rác nhỏ');
        return;
      }
      if (heldDish && heldDish.state === 'cooked_food') {
        heldDish.state = 'dirty';
        heldDish.foodMesh.visible = false;
        heldDish.stainMesh.visible = true;
        trashOpen = true;
        audio.playTrashLid(true);
        callbacks.onToast(`Đã gạt thức ăn thừa vào thùng rác — đem ${heldDish.item.name.toLowerCase()} ra chậu rửa`);
        return;
      }
      trashOpen = !trashOpen;
      audio.playTrashLid(trashOpen);
    },
  });

  // -------------------------------------------------------------------------
  // G. ANIMATION LOOP FOR INDUCTION BURNERS, PROGRESSIVE COOKING & TRASH LID
  // -------------------------------------------------------------------------
  animated.push({
    update: (dt, elapsed) => {
      // Induction red glow pulse
      const leftTargetGlow = leftBurnerOn ? 0.72 + Math.sin(elapsed * 5.5) * 0.14 : 0;
      leftGlowMat.opacity = THREE.MathUtils.damp(leftGlowMat.opacity, leftTargetGlow, 7, dt);

      const rightTargetGlow = rightBurnerOn ? 0.72 + Math.cos(elapsed * 5.5) * 0.14 : 0;
      rightGlowMat.opacity = THREE.MathUtils.damp(rightGlowMat.opacity, rightTargetGlow, 7, dt);

      const updateCookingVessel = (st: VesselFoodState, burnerOn: boolean, vesselLabel: string) => {
        const steamMat = st.steamMesh.material as THREE.MeshBasicMaterial;
        if (burnerOn && st.foodLabel) {
          if (st.cookProgress < 1) {
            const prev = st.cookProgress;
            st.cookProgress = Math.min(1, st.cookProgress + dt / 5.2);
            st.morselMat.color.lerpColors(st.rawColor, st.cookedColor, st.cookProgress);
            st.foodGroup.position.x = Math.sin(elapsed * 28) * 0.0012;
            if (prev < 1 && st.cookProgress >= 1) {
              st.foodGroup.position.x = 0;
              audio.playCookingDoneDing();
              callbacks.onToast(
                `${st.foodLabel} trên ${vesselLabel} đã chín vàng thơm phức! Cầm bát hoặc đĩa bên cạnh để xới ra ăn`,
              );
            }
          }
          steamMat.opacity = 0.22 + Math.sin(elapsed * 4.2) * 0.06;
          st.steamMesh.rotation.y = elapsed * 1.1;
        } else {
          const warmSteam = st.foodLabel && st.cookProgress >= 1 ? 0.12 : 0;
          steamMat.opacity = THREE.MathUtils.damp(steamMat.opacity, warmSteam, 5, dt);
        }
      };

      updateCookingVessel(panState, leftBurnerOn, 'chảo bếp trái');
      updateCookingVessel(potState, rightBurnerOn, 'nồi bếp phải');

      binLidPivot.rotation.x = THREE.MathUtils.damp(
        binLidPivot.rotation.x,
        trashOpen ? -Math.PI * 0.44 : 0,
        8.5,
        dt,
      );
    },
  });
}
