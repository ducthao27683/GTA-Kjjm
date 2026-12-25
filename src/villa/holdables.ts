import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HeldActionDescriptor, HouseId, Interactable } from './types';
import { VillaAudio } from './audio';
import { MaterialLibrary } from './textures';

export interface HoldableItem {
  id: string;
  name: string;
  mesh: THREE.Group;
  homeParent: THREE.Object3D;
  homePos: THREE.Vector3;
  homeRot: THREE.Euler;
  /** Local offset & rotation when attached to the player's right hand mount */
  handOffset: THREE.Vector3;
  handRot: THREE.Euler;
  /** Keeps cups, bowls, plates & bottles mathematically level/upright so contents never tilt or spill */
  keepUpright?: boolean;
  /** Custom Vietnamese return phrase when placed back (e.g. 'vào lại tủ lạnh') */
  returnPlaceLabel?: string;
  /** Optional progressive cooking state (0 = raw, 1 = fully roasted/baked golden-brown) */
  setCookProgress?: (progress: number) => void;
  isCooked?: () => boolean;
  /** True while item is mounted inside an appliance (microwave, oven, coffee spout, sink) so direct pickup is gated */
  mountedInAppliance?: boolean;
  /** Metadata tag for raw fridge ingredients so they can be sliced on the cutting board and cooked in pots/pans */
  rawFoodMeta?: { label: string; rawColor: number; cookedColor: number };
  /** Notified when VillaEngine drops/places this item onto a tabletop or back to its home spot */
  onPlacedOnSurface?: (placedOnCustomSurface: boolean) => void;
  getActions: () => HeldActionDescriptor[];
  executeAction: (actionId: string) => void;
}

export interface HoldablesBuildResult {
  group: THREE.Group;
  items: HoldableItem[];
  interactables: Interactable[];
  dispose: () => void;
}

export interface HoldablesCallbacks {
  onPickUp: (item: HoldableItem) => void;
  onDrop: () => void;
  onUseAnimation: (style: 'raise' | 'sip' | 'point') => void;
  onToast: (msg: string) => void;
  toggleLivingTv: () => void;
  toggleAllLights: () => void;
  toggleAllCurtains: () => void;
  toggleChandelier: () => void;
  onPutInMicrowave: (item: HoldableItem) => void;
  onPutInOven: (item: HoldableItem) => void;
}

export function buildHoldableItems(
  mats: MaterialLibrary,
  audio: VillaAudio,
  callbacks: HoldablesCallbacks,
  houseId: HouseId = 'house_01',
): HoldablesBuildResult {
  const isHouse02 = houseId === 'house_02';
  const isHouse03 = houseId === 'house_03';
  const isHouse04 = houseId === 'house_04';
  const group = new THREE.Group();
  const items: HoldableItem[] = [];
  const interactables: Interactable[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const customMats: THREE.Material[] = [];

  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    customMats.push(m);
    return m;
  };

  const registerItem = (item: HoldableItem, hitMeshes: THREE.Object3D[]) => {
    item.mesh.position.copy(item.homePos);
    item.mesh.rotation.copy(item.homeRot);
    item.homeParent.add(item.mesh);
    items.push(item);

    interactables.push({
      id: `pickup_${item.id}`,
      name: item.name,
      category: 'pickup',
      hitMeshes,
      maxDistance: 1.65,
      getVerb: () => 'Cầm',
      getPrompt: () => `Cầm ${item.name}`,
      interact: () => {
        callbacks.onPickUp(item);
      },
    });
  };

  // =========================================================================
  // 1. TÁCH CÀ PHÊ ESPRESSO (Kitchen West Counter — Upright non-spill hold!)
  // =========================================================================
  const cupGroup = new THREE.Group();
  const cupBody = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.044, 0.032, 0.085, 18)), mats.ceramicOrnamental);
  cupBody.position.y = 0.043;
  cupBody.castShadow = true;
  const cupGoldRim = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.043, 0.0028, 6, 18)), mats.brushedBrass);
  cupGoldRim.rotation.x = Math.PI / 2;
  cupGoldRim.position.y = 0.085;
  const cupCoffee = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.038, 0.038, 0.01, 14)),
    trackM(new THREE.MeshStandardMaterial({ color: 0x3b1f0f, roughness: 0.16 })),
  );
  cupCoffee.position.y = 0.078;
  const cupHandle = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.022, 0.006, 8, 14, Math.PI)), mats.ceramicWhite);
  cupHandle.rotation.z = -Math.PI / 2;
  cupHandle.position.set(0.042, 0.046, 0);
  const saucer = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.068, 0.055, 0.01, 18)), mats.ceramicOrnamental);
  saucer.position.y = 0.005;
  cupGroup.add(cupBody, cupGoldRim, cupCoffee, cupHandle, saucer);

  let coffeeSips = 3;
  registerItem(
    {
      id: 'espresso_cup',
      name: 'tách cà phê Espresso',
      mesh: cupGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(3.58, 0.922, 5.88)
        : isHouse03
          ? new THREE.Vector3(2.65, 0.903, -1.15)
          : isHouse02
            ? new THREE.Vector3(4.32, 0.892, -0.85)
            : new THREE.Vector3(-0.92, 0.885, -4.55),
      homeRot: new THREE.Euler(0, 0.4, 0),
      keepUpright: true,
      handOffset: new THREE.Vector3(-0.015, -0.02, -0.015),
      handRot: new THREE.Euler(0, -0.4, 0),
      getActions: () => [
        { id: 'sip', label: coffeeSips > 0 ? 'Uống cà phê' : 'Rót thêm cà phê' },
        { id: 'drop', label: 'Đặt xuống' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          callbacks.onDrop();
          return;
        }
        if (coffeeSips > 0) {
          coffeeSips--;
          callbacks.onUseAnimation('sip');
          audio.playApplianceChime(true);
          cupCoffee.position.y = 0.03 + (coffeeSips / 3) * 0.048;
          callbacks.onToast(
            coffeeSips > 0 ? 'Nhấp một ngụm Espresso ấm nóng...' : 'Bạn đã uống hết tách cà phê!',
          );
        } else {
          coffeeSips = 3;
          cupCoffee.position.y = 0.078;
          audio.playCoffeeBrew();
          callbacks.onToast('Đã rót đầy tách cà phê Espresso mới');
        }
      },
    },
    [cupBody, saucer],
  );

  // =========================================================================
  // 2. ĐIỀU KHIỂN SMART TV (Living Room Coffee Table)
  // =========================================================================
  const remoteGroup = new THREE.Group();
  const remBody = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.044, 0.016, 0.165, 3, 0.006)), mats.matteBlackMetal);
  remBody.position.y = 0.008;
  const remPower = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 10)),
    trackM(new THREE.MeshStandardMaterial({ color: 0xd94436, emissive: 0x6b1a14 })),
  );
  remPower.position.set(-0.011, 0.017, -0.062);
  const remPad = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.014, 0.014, 0.005, 14)), mats.brushedBrass);
  remPad.position.set(0, 0.017, -0.02);
  remoteGroup.add(remBody, remPower, remPad);

  registerItem(
    {
      id: 'tv_remote',
      name: 'điều khiển TV',
      mesh: remoteGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(-4.15, 0.362, 6.26)
        : isHouse03
          ? new THREE.Vector3(4.46, 0.453, 6.45)
          : isHouse02
            ? new THREE.Vector3(3.72, 0.452, 5.95)
            : new THREE.Vector3(4.95, 0.375, 1.82),
      homeRot: new THREE.Euler(0, -0.45, 0),
      handOffset: new THREE.Vector3(0.0, 0.01, -0.06),
      handRot: new THREE.Euler(0.15, 0, 0),
      getActions: () => [
        { id: 'tv_action', label: 'Bật / Đổi kênh TV' },
        { id: 'drop', label: 'Đặt xuống' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          callbacks.onDrop();
          return;
        }
        callbacks.onUseAnimation('point');
        callbacks.toggleLivingTv();
      },
    },
    [remBody, remPad],
  );

  // =========================================================================
  // 3. SÁCH KIẾN TRÚC (Living Room Center Coffee Table)
  // =========================================================================
  const bookGroup = new THREE.Group();
  const coverMat = trackM(new THREE.MeshStandardMaterial({ color: 0x264b34, roughness: 0.72 }));
  const pageMat = trackM(new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.9 }));
  const bookBase = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.21, 0.028, 0.27, 3, 0.008)), coverMat);
  bookBase.position.y = 0.014;
  const pages = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.198, 0.02, 0.258, 2, 0.004)), pageMat);
  pages.position.set(0.005, 0.014, 0);
  const goldTitle = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.12, 0.0035, 0.032, 2, 0.001)), mats.brushedBrass);
  goldTitle.position.set(0, 0.0285, -0.045);
  const goldFrame = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.165, 0.0025, 0.215, 2, 0.001)), mats.brushedBrass);
  goldFrame.position.set(0, 0.0278, 0);
  bookGroup.add(bookBase, pages, goldTitle, goldFrame);

  let bookReading = false;
  registerItem(
    {
      id: 'arch_book',
      name: 'sách kiến trúc Villa',
      mesh: bookGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(-4.35, 0.362, 6.1)
        : isHouse03
          ? new THREE.Vector3(4.24, 0.453, 5.98)
          : isHouse02
            ? new THREE.Vector3(3.52, 0.452, 5.92)
            : new THREE.Vector3(4.38, 0.445, 1.32),
      homeRot: new THREE.Euler(0, 0.35, 0),
      handOffset: new THREE.Vector3(-0.04, 0.02, -0.09),
      handRot: new THREE.Euler(0.55, 0.2, -0.1),
      getActions: () => [
        { id: 'read', label: bookReading ? 'Gấp sách' : 'Mở đọc sách' },
        { id: 'drop', label: 'Đặt xuống' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          bookReading = false;
          callbacks.onDrop();
          return;
        }
        bookReading = !bookReading;
        callbacks.onUseAnimation('raise');
        audio.playCabinet(bookReading);
        callbacks.onToast(
          bookReading ? 'Đang xem bản vẽ nội thất Villa Lumière' : 'Đã gấp cuốn sách kiến trúc',
        );
      },
    },
    [bookBase, goldTitle],
  );

  // =========================================================================
  // 4. CHAI NƯỚC THỦY TINH (Dining Table — Upright non-spill hold!)
  // =========================================================================
  const bottleGroup = new THREE.Group();
  const bottleGlassMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xdcf4ff,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.78,
    }),
  );
  const bBody = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.036, 0.036, 0.18, 16)), bottleGlassMat);
  bBody.position.y = 0.09;
  const bWater = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.031, 0.031, 0.13, 14)), mats.waterPool);
  bWater.position.y = 0.07;
  const bNeck = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.015, 0.034, 0.05, 14)), bottleGlassMat);
  bNeck.position.y = 0.205;
  const bCap = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.017, 0.017, 0.022, 12)), mats.chrome);
  bCap.position.y = 0.24;
  bottleGroup.add(bBody, bWater, bNeck, bCap);

  registerItem(
    {
      id: 'water_bottle',
      name: 'chai nước khoáng',
      mesh: bottleGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(1.75, 0.8, 5.05)
        : isHouse03
          ? new THREE.Vector3(4.38, 0.798, 1.85)
          : isHouse02
            ? new THREE.Vector3(3.68, 0.798, 1.38)
            : new THREE.Vector3(5.2, 0.798, -4.52),
      homeRot: new THREE.Euler(0, 0, 0),
      keepUpright: true,
      handOffset: new THREE.Vector3(-0.01, -0.075, -0.01),
      handRot: new THREE.Euler(0, 0, 0),
      getActions: () => [
        { id: 'drink', label: 'Uống nước' },
        { id: 'drop', label: 'Đặt xuống' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          callbacks.onDrop();
          return;
        }
        callbacks.onUseAnimation('sip');
        audio.playSwitch(true);
        callbacks.onToast('Uống một ngụm nước mát thật sảng khoái!');
      },
    },
    [bBody, bCap],
  );

  // =========================================================================
  // 5. ĐIỆN THOẠI THÔNG MINH (Master Bedroom Nightstand — Flashlight & Smart Home!)
  // =========================================================================
  const phoneGroup = new THREE.Group();
  const phoneBody = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.072, 0.011, 0.146, 3, 0.0045)), mats.matteBlackMetal);
  phoneBody.position.y = 0.0055;
  const phoneScreenMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x1b2b38,
      emissive: 0x3b769c,
      emissiveIntensity: 0.75,
      roughness: 0.1,
    }),
  );
  const phoneScreen = new THREE.Mesh(trackG(new THREE.PlaneGeometry(0.064, 0.132)), phoneScreenMat);
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.position.y = 0.0115;
  const flashlight = new THREE.PointLight(0xfff6e0, 0, 12, 2);
  flashlight.position.set(0, 0.02, -0.09);
  phoneGroup.add(phoneBody, phoneScreen, flashlight);

  let torchOn = false;
  registerItem(
    {
      id: 'smartphone',
      name: 'điện thoại thông minh',
      mesh: phoneGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(-5.36, 0.505, -5.35)
        : isHouse03
          ? new THREE.Vector3(-6.12, 0.505, 7.52)
          : isHouse02
            ? new THREE.Vector3(-5.55, 0.505, 7.45)
            : new THREE.Vector3(-3.68, 0.505, 7.66),
      homeRot: new THREE.Euler(0, 0.25, 0),
      handOffset: new THREE.Vector3(-0.01, 0.015, -0.06),
      handRot: new THREE.Euler(0.65, 0.1, 0),
      getActions: () => [
        { id: 'torch', label: torchOn ? 'Tắt đèn pin' : 'Bật đèn pin' },
        { id: 'smart_curtains', label: 'Kéo / Mở hết rèm' },
        { id: 'smart_lights', label: 'Bật / Tắt đèn nhà' },
        { id: 'drop', label: 'Đặt xuống' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          torchOn = false;
          flashlight.intensity = 0;
          callbacks.onDrop();
          return;
        }
        if (actionId === 'torch') {
          torchOn = !torchOn;
          flashlight.intensity = torchOn ? 3.2 : 0;
          callbacks.onUseAnimation('point');
          audio.playSwitch(torchOn);
          callbacks.onToast(torchOn ? 'Đã bật đèn pin điện thoại' : 'Đã tắt đèn pin');
        } else if (actionId === 'smart_curtains') {
          callbacks.onUseAnimation('raise');
          callbacks.toggleAllCurtains();
        } else if (actionId === 'smart_lights') {
          callbacks.onUseAnimation('raise');
          callbacks.toggleAllLights();
        }
      },
    },
    [phoneBody, phoneScreen],
  );

  // =========================================================================
  // 6. CHÌA KHÓA ĐỒNG BIỆT THỰ (Resting on Living Room Coffee Table)
  // =========================================================================
  const keyGroup = new THREE.Group();
  const keyRing = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.022, 0.004, 8, 16)), mats.brushedBrass);
  keyRing.rotation.x = Math.PI / 2;
  keyRing.position.set(0, 0.008, 0.03);
  const keyShaft = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.0045, 0.0045, 0.075, 8)), mats.brushedBrass);
  keyShaft.rotation.x = Math.PI / 2;
  keyShaft.position.set(0, 0.008, -0.025);
  const keyTeeth = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.018, 0.005, 0.022)), mats.brushedBrass);
  keyTeeth.position.set(0.009, 0.008, -0.048);
  keyGroup.add(keyRing, keyShaft, keyTeeth);

  registerItem(
    {
      id: 'villa_key',
      name: 'chìa khóa biệt thự',
      mesh: keyGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(-4.26, 0.362, 6.22)
        : isHouse03
          ? new THREE.Vector3(4.54, 0.453, 5.88)
          : isHouse02
            ? new THREE.Vector3(3.75, 0.452, 5.45)
            : new THREE.Vector3(4.82, 0.443, 1.38),
      homeRot: new THREE.Euler(0, 0.5, 0),
      handOffset: new THREE.Vector3(0, 0.005, -0.05),
      handRot: new THREE.Euler(0.15, 0, 0),
      getActions: () => [
        { id: 'chandelier_remote', label: 'Bật / Tắt đèn chùm' },
        { id: 'drop', label: 'Đặt xuống' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          callbacks.onDrop();
          return;
        }
        callbacks.onUseAnimation('point');
        callbacks.toggleChandelier();
      },
    },
    [keyRing, keyShaft, keyTeeth],
  );

  // =========================================================================
  // 7–10. ĐỒ ĂN & NƯỚC UỐNG BÊN TRONG TỦ LẠNH (Có thể nhấc ra, dùng & đặt lại vào tủ!)
  // Fridge center at world (2.02, 0, -5.75), shelf tops at Y = 1.552, 1.132, 0.692
  // =========================================================================

  // 7. BÁT SALAD TRÁI CÂY (Top Fridge Shelf, Y = 1.552)
  const fruitBowlGroup = new THREE.Group();
  const bowlPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.088, 0.032),
    new THREE.Vector2(0.095, 0.068),
    new THREE.Vector2(0.086, 0.068),
    new THREE.Vector2(0.076, 0.032),
    new THREE.Vector2(0.048, 0.012),
    new THREE.Vector2(0.0, 0.012),
  ];
  const bowlMesh = new THREE.Mesh(trackG(new THREE.LatheGeometry(bowlPts, 22)), mats.ceramicOrnamental);
  bowlMesh.castShadow = true;
  const bowlRim = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.091, 0.0032, 8, 22)), mats.brushedBrass);
  bowlRim.rotation.x = Math.PI / 2;
  bowlRim.position.y = 0.068;
  fruitBowlGroup.add(bowlMesh, bowlRim);

  const berryRedMat = trackM(new THREE.MeshStandardMaterial({ color: 0xc9262e, roughness: 0.35 }));
  const kiwiGreenMat = trackM(new THREE.MeshStandardMaterial({ color: 0x6ea63a, roughness: 0.42 }));
  const melonGoldMat = trackM(new THREE.MeshStandardMaterial({ color: 0xf2b544, roughness: 0.38 }));
  const fruitPieces: THREE.Mesh[] = [];
  const fruitSpecs: [number, number, number, number, THREE.Material][] = [
    [-0.032, 0.054, -0.02, 0.022, berryRedMat],
    [0.028, 0.056, -0.022, 0.024, kiwiGreenMat],
    [0.0, 0.062, 0.022, 0.023, melonGoldMat],
    [-0.026, 0.052, 0.026, 0.019, berryRedMat],
    [0.034, 0.05, 0.024, 0.021, berryRedMat],
    [0.002, 0.068, -0.004, 0.021, kiwiGreenMat],
  ];
  fruitSpecs.forEach(([fx, fy, fz, fr, fm]) => {
    const f = new THREE.Mesh(trackG(new THREE.SphereGeometry(fr, 10, 8)), fm);
    f.position.set(fx, fy, fz);
    fruitBowlGroup.add(f);
    fruitPieces.push(f);
  });

  let fruitServings = 3;
  registerItem(
    {
      id: 'fridge_fruit_bowl',
      name: 'bát salad trái cây',
      mesh: fruitBowlGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(5.16, 1.552, 8.12)
        : isHouse03
          ? new THREE.Vector3(1.44, 1.552, -3.54)
          : isHouse02
            ? new THREE.Vector3(1.06, 1.552, -2.54)
            : new THREE.Vector3(1.94, 1.552, -5.92),
      homeRot: new THREE.Euler(0, 0.3, 0),
      keepUpright: true,
      returnPlaceLabel: 'vào lại tủ lạnh',
      handOffset: new THREE.Vector3(-0.025, -0.015, -0.025),
      handRot: new THREE.Euler(0, 0, 0),
      getActions: () => [
        { id: 'eat_fruit', label: fruitServings > 0 ? 'Ăn trái cây mát' : 'Lấy thêm trái cây' },
        { id: 'drop', label: 'Đặt vào tủ lạnh' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          callbacks.onDrop();
          return;
        }
        if (fruitServings > 0) {
          fruitServings--;
          callbacks.onUseAnimation('sip');
          audio.playSwitch(true);
          fruitPieces.forEach((p, idx) => {
            p.visible = idx < fruitServings * 2;
          });
          callbacks.onToast(
            fruitServings > 0 ? 'Thưởng thức trái cây tươi mát từ tủ lạnh!' : 'Bạn đã ăn hết bát trái cây!',
          );
        } else {
          fruitServings = 3;
          fruitPieces.forEach((p) => {
            p.visible = true;
          });
          audio.playCabinet(true);
          callbacks.onToast('Đã thêm đầy trái cây tươi vào bát');
        }
      },
    },
    [bowlMesh, ...fruitPieces],
  );

  // 8. HỘP SỮA TƯƠI (Middle Fridge Shelf, Y = 1.132)
  const milkGroup = new THREE.Group();
  const milkWhiteMat = trackM(new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.32 }));
  const milkBlueMat = trackM(new THREE.MeshStandardMaterial({ color: 0x2d74b8, roughness: 0.34 }));
  const milkBase = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.074, 0.165, 0.074, 2, 0.006)), milkWhiteMat);
  milkBase.position.y = 0.0825;
  milkBase.castShadow = true;
  const milkBand = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.076, 0.056, 0.076)), milkBlueMat);
  milkBand.position.y = 0.095;
  const milkRoof = new THREE.Mesh(trackG(new THREE.ConeGeometry(0.052, 0.048, 4)), milkWhiteMat);
  milkRoof.rotation.y = Math.PI / 4;
  milkRoof.position.y = 0.188;
  const milkCap = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 12)), milkBlueMat);
  milkCap.position.set(0.018, 0.188, 0.014);
  milkCap.rotation.z = -0.35;
  milkGroup.add(milkBase, milkBand, milkRoof, milkCap);

  registerItem(
    {
      id: 'fridge_milk_carton',
      name: 'hộp sữa tươi lạnh',
      mesh: milkGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(5.16, 1.132, 8.54)
        : isHouse03
          ? new THREE.Vector3(1.8, 1.132, -3.54)
          : isHouse02
            ? new THREE.Vector3(1.06, 1.132, -2.16)
            : new THREE.Vector3(1.94, 1.132, -5.54),
      homeRot: new THREE.Euler(0, -0.35, 0),
      keepUpright: true,
      returnPlaceLabel: 'vào lại tủ lạnh',
      handOffset: new THREE.Vector3(-0.015, -0.055, -0.015),
      handRot: new THREE.Euler(0, 0.35, 0),
      getActions: () => [
        { id: 'drink_milk', label: 'Uống sữa tươi' },
        { id: 'drop', label: 'Đặt vào tủ lạnh' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          callbacks.onDrop();
          return;
        }
        callbacks.onUseAnimation('sip');
        audio.playSwitch(true);
        callbacks.onToast('Uống một ngụm sữa tươi mát lạnh!');
      },
    },
    [milkBase, milkBand, milkRoof],
  );

  // 9. BÌNH NƯỚC CAM TƯƠI (Middle Fridge Shelf, Y = 1.132)
  const juiceGroup = new THREE.Group();
  const orangeLiquidMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xf58a1f,
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 0.5,
    }),
  );
  const jCarafe = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.036, 0.046, 0.17, 16)), bottleGlassMat);
  jCarafe.position.y = 0.085;
  const jLiquid = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.033, 0.041, 0.125, 14)), orangeLiquidMat);
  jLiquid.position.y = 0.068;
  const jNeck = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.025, 0.034, 0.04, 14)), bottleGlassMat);
  jNeck.position.y = 0.19;
  const jLid = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.027, 0.026, 0.02, 14)), mats.brushedBrass);
  jLid.position.y = 0.218;
  juiceGroup.add(jCarafe, jLiquid, jNeck, jLid);

  let juiceLevel = 3;
  registerItem(
    {
      id: 'fridge_orange_juice',
      name: 'bình nước cam tươi',
      mesh: juiceGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(5.16, 1.132, 8.12)
        : isHouse03
          ? new THREE.Vector3(1.44, 1.132, -3.54)
          : isHouse02
            ? new THREE.Vector3(1.06, 1.132, -2.54)
            : new THREE.Vector3(1.94, 1.132, -5.96),
      homeRot: new THREE.Euler(0, 0.2, 0),
      keepUpright: true,
      returnPlaceLabel: 'vào lại tủ lạnh',
      handOffset: new THREE.Vector3(-0.012, -0.065, -0.015),
      handRot: new THREE.Euler(0, 0, 0),
      getActions: () => [
        { id: 'drink_juice', label: juiceLevel > 0 ? 'Uống nước cam' : 'Rót đầy nước cam' },
        { id: 'drop', label: 'Đặt vào tủ lạnh' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          callbacks.onDrop();
          return;
        }
        if (juiceLevel > 0) {
          juiceLevel--;
          callbacks.onUseAnimation('sip');
          audio.playApplianceChime(true);
          const ratio = Math.max(0.18, juiceLevel / 3);
          jLiquid.scale.y = ratio;
          jLiquid.position.y = 0.015 + 0.053 * ratio;
          callbacks.onToast(
            juiceLevel > 0 ? 'Uống ngụm nước cam ép tươi mát...' : 'Đã uống hết bình nước cam!',
          );
        } else {
          juiceLevel = 3;
          jLiquid.scale.y = 1;
          jLiquid.position.y = 0.068;
          audio.playSwitch(true);
          callbacks.onToast('Đã rót đầy bình nước cam tươi mới');
        }
      },
    },
    [jCarafe, jLid],
  );

  // 10. ĐĨA BÁNH TIRAMISU (Lower Fridge Shelf, Y = 0.692)
  const cakeGroup = new THREE.Group();
  const cakePlate = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.095, 0.075, 0.012, 20)), mats.ceramicWhite);
  cakePlate.position.y = 0.006;
  const cakePlateRim = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.092, 0.0028, 6, 20)), mats.brushedBrass);
  cakePlateRim.rotation.x = Math.PI / 2;
  cakePlateRim.position.y = 0.012;
  const spongeMat = trackM(new THREE.MeshStandardMaterial({ color: 0xc9935b, roughness: 0.78 }));
  const creamMat = trackM(new THREE.MeshStandardMaterial({ color: 0xfff7e6, roughness: 0.52 }));
  const cocoaMat = trackM(new THREE.MeshStandardMaterial({ color: 0x4b2a19, roughness: 0.85 }));
  const cakeLayer1 = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.095, 0.022, 0.075, 2, 0.004)), spongeMat);
  cakeLayer1.position.y = 0.023;
  const cakeLayer2 = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.093, 0.02, 0.073, 2, 0.004)), creamMat);
  cakeLayer2.position.y = 0.044;
  const cakeTop = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.094, 0.008, 0.074, 2, 0.002)), cocoaMat);
  cakeTop.position.y = 0.058;
  const cakeBerry = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.014, 10, 8)), berryRedMat);
  cakeBerry.position.set(0.012, 0.072, 0);
  cakeGroup.add(cakePlate, cakePlateRim, cakeLayer1, cakeLayer2, cakeTop, cakeBerry);

  let cakeLeft = true;
  registerItem(
    {
      id: 'fridge_cake_plate',
      name: 'đĩa bánh Tiramisu',
      mesh: cakeGroup,
      homeParent: group,
      homePos: isHouse04
        ? new THREE.Vector3(5.16, 0.692, 8.12)
        : isHouse03
          ? new THREE.Vector3(1.44, 0.692, -3.54)
          : isHouse02
            ? new THREE.Vector3(1.06, 0.692, -2.54)
            : new THREE.Vector3(1.94, 0.692, -5.96),
      homeRot: new THREE.Euler(0, 0.15, 0),
      keepUpright: true,
      returnPlaceLabel: 'vào lại tủ lạnh',
      handOffset: new THREE.Vector3(-0.025, -0.012, -0.025),
      handRot: new THREE.Euler(0, 0, 0),
      getActions: () => [
        { id: 'eat_cake', label: cakeLeft ? 'Thưởng thức bánh' : 'Lấy lát bánh mới' },
        { id: 'drop', label: 'Đặt vào tủ lạnh' },
      ],
      executeAction: (actionId) => {
        if (actionId === 'drop') {
          callbacks.onDrop();
          return;
        }
        cakeLeft = !cakeLeft;
        cakeLayer1.visible = cakeLeft;
        cakeLayer2.visible = cakeLeft;
        cakeTop.visible = cakeLeft;
        cakeBerry.visible = cakeLeft;
        callbacks.onUseAnimation('sip');
        audio.playApplianceChime(cakeLeft);
        callbacks.onToast(
          !cakeLeft ? 'Bánh Tiramisu mềm mịn, thơm vị cà phê!' : 'Đã đặt lát bánh Tiramisu mới lên đĩa',
        );
      },
    },
    [cakePlate, cakeLayer1, cakeTop],
  );

  // =========================================================================
  // 11. CON GÀ SỐNG ĐÃ MỔ (Top Fridge Shelf, Y = 1.552 -> Cho vào lò quay 5 giây!)
  // =========================================================================
  const wholeChickenGroup = new THREE.Group();
  const cDish = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.115, 0.095, 0.016, 20)), mats.ceramicWhite);
  cDish.scale.set(1.18, 1, 0.92);
  cDish.position.y = 0.008;
  cDish.castShadow = true;

  const rawSkinColor = new THREE.Color('#f2c8b6');
  const cookedSkinColor = new THREE.Color('#9c4712');
  const rawWingColor = new THREE.Color('#ebb8a4');
  const cookedWingColor = new THREE.Color('#7a320b');

  const chickenSkinMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: rawSkinColor.clone(),
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.35,
    }),
  );
  const chickenWingMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: rawWingColor.clone(),
      roughness: 0.46,
      metalness: 0.0,
      clearcoat: 0.15,
    }),
  );
  const boneMat = trackM(new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.55 }));
  const cavityMat = trackM(new THREE.MeshStandardMaterial({ color: 0x8f3a32, roughness: 0.65 }));

  // Sculpted plump dressed whole chicken body (no head/feathers, plucked & trussed!)
  const cTorso = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.068, 18, 14)), chickenSkinMat);
  cTorso.scale.set(1.38, 0.86, 0.96);
  cTorso.position.set(0, 0.062, 0);
  cTorso.castShadow = true;

  // Breast ridge & rear cavity opening
  const cBreast = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.052, 14, 12)), chickenSkinMat);
  cBreast.scale.set(1.2, 0.72, 0.82);
  cBreast.position.set(-0.01, 0.088, 0);
  const cCavity = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.024, 0.028, 0.018, 12)), cavityMat);
  cCavity.rotation.z = Math.PI / 2;
  cCavity.position.set(0.085, 0.056, 0);

  // Two tucked folded wings
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.032, 12, 10)), chickenWingMat);
    wing.scale.set(1.45, 0.62, 0.55);
    wing.position.set(-0.02, 0.06, side * 0.062);
    wing.rotation.y = side * 0.18;
    wholeChickenGroup.add(wing);

    // Plump drumstick leg + exposed ivory leg bone tip
    const thigh = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.036, 12, 10)), chickenSkinMat);
    thigh.scale.set(1.35, 0.78, 0.78);
    thigh.position.set(0.042, 0.058, side * 0.055);
    thigh.rotation.y = -side * 0.35;
    const legShaft = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.014, 0.022, 0.062, 10)), chickenWingMat);
    legShaft.rotation.z = Math.PI / 2 - 0.25;
    legShaft.rotation.y = -side * 0.42;
    legShaft.position.set(0.082, 0.072, side * 0.045);
    const boneTip = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.006, 0.007, 0.024, 8)), boneMat);
    boneTip.rotation.z = Math.PI / 2 - 0.25;
    boneTip.rotation.y = -side * 0.42;
    boneTip.position.set(0.114, 0.082, side * 0.032);
    const boneKnuckle = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.009, 8, 8)), boneMat);
    boneKnuckle.position.set(0.125, 0.086, side * 0.028);
    wholeChickenGroup.add(thigh, legShaft, boneTip, boneKnuckle);
  });

  wholeChickenGroup.add(cDish, cTorso, cBreast, cCavity);

  let wholeChickenCookProgress = 0;
  const wholeChickenItem: HoldableItem = {
    id: 'fridge_whole_chicken',
    name: 'con gà sống (đã mổ)',
    mesh: wholeChickenGroup,
    homeParent: group,
    homePos: isHouse04
      ? new THREE.Vector3(5.16, 1.552, 8.54)
      : isHouse03
        ? new THREE.Vector3(1.8, 1.552, -3.54)
        : isHouse02
          ? new THREE.Vector3(1.06, 1.552, -2.16)
          : new THREE.Vector3(1.94, 1.552, -5.58),
    homeRot: new THREE.Euler(0, 0.2, 0),
    keepUpright: true,
    returnPlaceLabel: 'vào lại tủ lạnh',
    rawFoodMeta: { label: 'thịt gà tươi', rawColor: 0xf0c2ae, cookedColor: 0xa64b14 },
    handOffset: new THREE.Vector3(-0.025, -0.015, -0.025),
    handRot: new THREE.Euler(0, 0, 0),
    setCookProgress: (p: number) => {
      wholeChickenCookProgress = THREE.MathUtils.clamp(p, 0, 1);
      chickenSkinMat.color.copy(rawSkinColor).lerp(cookedSkinColor, wholeChickenCookProgress);
      chickenSkinMat.roughness = THREE.MathUtils.lerp(0.44, 0.22, wholeChickenCookProgress);
      chickenSkinMat.clearcoat = THREE.MathUtils.lerp(0.18, 0.72, wholeChickenCookProgress);
      chickenWingMat.color.copy(rawWingColor).lerp(cookedWingColor, wholeChickenCookProgress);
      chickenWingMat.clearcoat = THREE.MathUtils.lerp(0.15, 0.65, wholeChickenCookProgress);
      cavityMat.color.setHex(wholeChickenCookProgress > 0.6 ? 0x4d220a : 0x8f3a32);
      if (wholeChickenCookProgress >= 0.99) {
        wholeChickenItem.name = 'gà quay chín vàng thơm lừng';
        wholeChickenItem.returnPlaceLabel = 'lên bàn bếp';
      } else {
        wholeChickenItem.name = 'con gà sống (đã mổ)';
        wholeChickenItem.returnPlaceLabel = 'vào lại tủ lạnh';
      }
    },
    isCooked: () => wholeChickenCookProgress >= 0.99,
    getActions: () =>
      wholeChickenCookProgress >= 0.99
        ? [
            { id: 'eat_roast', label: 'Thưởng thức gà quay' },
            { id: 'drop', label: 'Đặt xuống bàn' },
          ]
        : [
            { id: 'put_microwave', label: 'Cho vào lò quay' },
            { id: 'drop', label: 'Đặt vào tủ lạnh' },
          ],
    executeAction: (actionId) => {
      if (actionId === 'drop') {
        callbacks.onDrop();
        return;
      }
      if (actionId === 'put_microwave') {
        callbacks.onPutInMicrowave(wholeChickenItem);
        return;
      }
      if (actionId === 'eat_roast') {
        callbacks.onUseAnimation('sip');
        audio.playApplianceChime(true);
        callbacks.onToast('Gà quay da giòn vàng ruộm, thơm ngào ngạt!');
      }
    },
  };
  registerItem(wholeChickenItem, [cDish, cTorso, cBreast]);

  // =========================================================================
  // 12. ĐĨA ĐÙI GÀ SỐNG (Lower Fridge Shelf, Y = 0.692 -> Cho vào lò nướng 5 giây!)
  // =========================================================================
  const drumsticksGroup = new THREE.Group();
  const dPlate = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.105, 0.084, 0.014, 20)), mats.ceramicWhite);
  dPlate.position.y = 0.007;
  dPlate.castShadow = true;
  const dPlateRim = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.102, 0.0028, 6, 20)), mats.brushedBrass);
  dPlateRim.rotation.x = Math.PI / 2;
  dPlateRim.position.y = 0.014;
  drumsticksGroup.add(dPlate, dPlateRim);

  const drumRawColor = new THREE.Color('#f0c2ae');
  const drumCookedColor = new THREE.Color('#a84810');
  const drumSkinMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: drumRawColor.clone(),
      roughness: 0.45,
      metalness: 0.0,
      clearcoat: 0.16,
      clearcoatRoughness: 0.35,
    }),
  );

  const drumHitMeshes: THREE.Object3D[] = [dPlate];
  // 3 plump raw chicken drumsticks arranged radially on the plate
  [
    { x: -0.025, z: -0.025, ry: 0.35 },
    { x: 0.028, z: 0.005, ry: -0.45 },
    { x: -0.012, z: 0.036, ry: 1.25 },
  ].forEach((spec) => {
    const leg = new THREE.Group();
    leg.position.set(spec.x, 0.034, spec.z);
    leg.rotation.y = spec.ry;

    const meatBulb = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.028, 12, 10)), drumSkinMat);
    meatBulb.scale.set(1.45, 0.85, 0.85);
    meatBulb.position.x = -0.016;
    meatBulb.castShadow = true;
    const taper = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.01, 0.022, 0.048, 10)), drumSkinMat);
    taper.rotation.z = -Math.PI / 2;
    taper.position.x = 0.022;
    const bone = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.0055, 0.0065, 0.028, 8)), boneMat);
    bone.rotation.z = -Math.PI / 2;
    bone.position.x = 0.052;
    const knob = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.009, 8, 8)), boneMat);
    knob.position.x = 0.066;

    leg.add(meatBulb, taper, bone, knob);
    drumsticksGroup.add(leg);
    drumHitMeshes.push(meatBulb);
  });

  let drumCookProgress = 0;
  const drumsticksItem: HoldableItem = {
    id: 'fridge_chicken_drumsticks',
    name: 'đĩa đùi gà sống',
    mesh: drumsticksGroup,
    homeParent: group,
    homePos: isHouse04
      ? new THREE.Vector3(5.16, 0.692, 8.54)
      : isHouse03
        ? new THREE.Vector3(1.8, 0.692, -3.54)
        : isHouse02
          ? new THREE.Vector3(1.06, 0.692, -2.16)
          : new THREE.Vector3(1.94, 0.692, -5.52),
    homeRot: new THREE.Euler(0, -0.25, 0),
    keepUpright: true,
    returnPlaceLabel: 'vào lại tủ lạnh',
    rawFoodMeta: { label: 'đùi gà tươi', rawColor: 0xf0c2ae, cookedColor: 0xa84810 },
    handOffset: new THREE.Vector3(-0.025, -0.012, -0.025),
    handRot: new THREE.Euler(0, 0, 0),
    setCookProgress: (p: number) => {
      drumCookProgress = THREE.MathUtils.clamp(p, 0, 1);
      drumSkinMat.color.copy(drumRawColor).lerp(drumCookedColor, drumCookProgress);
      drumSkinMat.roughness = THREE.MathUtils.lerp(0.45, 0.26, drumCookProgress);
      drumSkinMat.clearcoat = THREE.MathUtils.lerp(0.16, 0.58, drumCookProgress);
      if (drumCookProgress >= 0.99) {
        drumsticksItem.name = 'đĩa đùi gà nướng giòn vàng';
        drumsticksItem.returnPlaceLabel = 'lên bàn bếp';
      } else {
        drumsticksItem.name = 'đĩa đùi gà sống';
        drumsticksItem.returnPlaceLabel = 'vào lại tủ lạnh';
      }
    },
    isCooked: () => drumCookProgress >= 0.99,
    getActions: () =>
      drumCookProgress >= 0.99
        ? [
            { id: 'eat_drum', label: 'Ăn đùi gà nướng' },
            { id: 'drop', label: 'Đặt xuống bàn' },
          ]
        : [
            { id: 'put_oven', label: 'Cho vào lò nướng' },
            { id: 'drop', label: 'Đặt vào tủ lạnh' },
          ],
    executeAction: (actionId) => {
      if (actionId === 'drop') {
        callbacks.onDrop();
        return;
      }
      if (actionId === 'put_oven') {
        callbacks.onPutInOven(drumsticksItem);
        return;
      }
      if (actionId === 'eat_drum') {
        callbacks.onUseAnimation('sip');
        audio.playApplianceChime(true);
        callbacks.onToast('Đùi gà nướng nóng hổi, giòn rụm đậm đà!');
      }
    },
  };
  registerItem(drumsticksItem, drumHitMeshes);

  // =========================================================================
  // 13. NGẪU NHIÊN THỰC PHẨM BỔ SUNG TRONG TỦ LẠNH (cá, trứng, thịt lợn, thịt bò, bia, sữa chua, rau xanh!)
  // =========================================================================
  const extraSlots: THREE.Vector3[] = isHouse04
    ? [
        new THREE.Vector3(5.42, 1.552, 8.12),
        new THREE.Vector3(5.4, 1.552, 8.34),
        new THREE.Vector3(5.42, 1.552, 8.56),
        new THREE.Vector3(5.42, 1.132, 8.12),
        new THREE.Vector3(5.38, 1.132, 8.34),
        new THREE.Vector3(5.42, 1.132, 8.56),
        new THREE.Vector3(5.4, 0.692, 8.34),
      ]
    : isHouse03
      ? [
          new THREE.Vector3(1.42, 1.552, -3.76),
          new THREE.Vector3(1.62, 1.552, -3.74),
          new THREE.Vector3(1.82, 1.552, -3.76),
          new THREE.Vector3(1.42, 1.132, -3.76),
          new THREE.Vector3(1.62, 1.132, -3.58),
          new THREE.Vector3(1.82, 1.132, -3.76),
          new THREE.Vector3(1.62, 0.692, -3.74),
        ]
      : (() => {
          const fridgeBaseX = isHouse02 ? 0.9 : 1.76;
          const fridgeBaseZ = isHouse02 ? -2.35 : -5.75;
          return [
            new THREE.Vector3(fridgeBaseX, 1.552, fridgeBaseZ),
            new THREE.Vector3(fridgeBaseX, 1.132, fridgeBaseZ),
            new THREE.Vector3(fridgeBaseX, 0.692, fridgeBaseZ),
            new THREE.Vector3(fridgeBaseX + 0.16, 1.552, fridgeBaseZ - 0.16),
            new THREE.Vector3(fridgeBaseX + 0.16, 1.132, fridgeBaseZ + 0.14),
            new THREE.Vector3(fridgeBaseX + 0.16, 0.692, fridgeBaseZ - 0.16),
            new THREE.Vector3(fridgeBaseX + 0.02, 1.132, fridgeBaseZ + 0.2),
          ];
        })();
  // Shuffle shelf slots randomly each time a house loads
  for (let i = extraSlots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [extraSlots[i], extraSlots[j]] = [extraSlots[j], extraSlots[i]];
  }

  const trayFoamMat = trackM(new THREE.MeshStandardMaterial({ color: 0xeef3f6, roughness: 0.6 }));
  const fishSilverMat = trackM(new THREE.MeshPhysicalMaterial({ color: 0x8ea4b5, roughness: 0.22, metalness: 0.35, clearcoat: 0.6 }));
  const eggShellMat = trackM(new THREE.MeshStandardMaterial({ color: 0xf4e3cf, roughness: 0.45 }));
  const porkPinkMat = trackM(new THREE.MeshStandardMaterial({ color: 0xd98080, roughness: 0.42 }));
  const porkFatMat = trackM(new THREE.MeshStandardMaterial({ color: 0xf5e5e0, roughness: 0.48 }));
  const beefRedMat = trackM(new THREE.MeshStandardMaterial({ color: 0x8f2424, roughness: 0.4 }));
  const beerCanMat = trackM(new THREE.MeshPhysicalMaterial({ color: 0x1e6b3a, roughness: 0.26, metalness: 0.72 }));
  const yogurtMat = trackM(new THREE.MeshStandardMaterial({ color: 0xfbf4ec, roughness: 0.3 }));
  const yogurtLidMat = trackM(new THREE.MeshStandardMaterial({ color: 0xe67e7e, roughness: 0.35 }));
  const greensMat = trackM(new THREE.MeshStandardMaterial({ color: 0x3b8c3b, roughness: 0.68 }));

  const extraBuilders: { id: string; name: string; action: string; toast: string; build: () => { g: THREE.Group; hits: THREE.Object3D[] } }[] = [
    {
      id: 'fridge_fish',
      name: 'khay cá tươi',
      action: 'Xem cá tươi',
      toast: 'Cá tươi ướp đá mát lạnh, sẵn sàng chế biến!',
      build: () => {
        const g = new THREE.Group();
        const tray = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.14, 0.014, 0.22, 2, 0.004)), trayFoamMat);
        tray.position.y = 0.007;
        const fish = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.036, 12, 10)), fishSilverMat);
        fish.scale.set(0.95, 0.45, 2.35);
        fish.position.set(0, 0.025, 0);
        const tail = new THREE.Mesh(trackG(new THREE.ConeGeometry(0.028, 0.045, 4)), fishSilverMat);
        tail.rotation.x = Math.PI / 2;
        tail.position.set(0, 0.026, -0.09);
        g.add(tray, fish, tail);
        return { g, hits: [tray, fish] };
      },
    },
    {
      id: 'fridge_eggs',
      name: 'vỉ trứng gà',
      action: 'Kiểm tra trứng',
      toast: '6 quả trứng gà tươi sạch!',
      build: () => {
        const g = new THREE.Group();
        const carton = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.13, 0.024, 0.19, 2, 0.004)), mats.linenSand);
        carton.position.y = 0.012;
        g.add(carton);
        const hits: THREE.Object3D[] = [carton];
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 2; c++) {
            const egg = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.02, 10, 8)), eggShellMat);
            egg.scale.set(0.9, 1.25, 0.9);
            egg.position.set((c - 0.5) * 0.052, 0.036, (r - 1) * 0.054);
            g.add(egg);
            hits.push(egg);
          }
        }
        return { g, hits };
      },
    },
    {
      id: 'fridge_pork',
      name: 'khay thịt lợn ba chỉ',
      action: 'Xem thịt lợn',
      toast: 'Thịt lợn ba chỉ tươi ngon, vân mỡ đều!',
      build: () => {
        const g = new THREE.Group();
        const tray = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.15, 0.014, 0.19, 2, 0.004)), trayFoamMat);
        tray.position.y = 0.007;
        const meat = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.115, 0.034, 0.145, 2, 0.008)), porkPinkMat);
        meat.position.y = 0.03;
        const fatStripe = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.117, 0.01, 0.147)), porkFatMat);
        fatStripe.position.y = 0.032;
        g.add(tray, meat, fatStripe);
        return { g, hits: [tray, meat] };
      },
    },
    {
      id: 'fridge_beef',
      name: 'khay thịt bò vân mỡ',
      action: 'Xem thịt bò',
      toast: 'Thịt bò thượng hạng tươi đỏ!',
      build: () => {
        const g = new THREE.Group();
        const tray = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.15, 0.014, 0.18, 2, 0.004)), mats.matteBlackMetal);
        tray.position.y = 0.007;
        const steak = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.115, 0.032, 0.13, 2, 0.01)), beefRedMat);
        steak.position.y = 0.028;
        g.add(tray, steak);
        return { g, hits: [tray, steak] };
      },
    },
    {
      id: 'fridge_beer',
      name: 'lốc bia lạnh',
      action: 'Uống bia mát',
      toast: 'Một ngụm bia mát lạnh thật sảng khoái!',
      build: () => {
        const g = new THREE.Group();
        const hits: THREE.Object3D[] = [];
        [
          [-0.036, 0],
          [0.036, 0],
          [0, 0.056],
        ].forEach(([bx, bz]) => {
          const can = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.028, 0.028, 0.115, 14)), beerCanMat);
          can.position.set(bx, 0.058, bz - 0.02);
          const top = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 12)), mats.chrome);
          top.position.set(bx, 0.116, bz - 0.02);
          g.add(can, top);
          hits.push(can);
        });
        return { g, hits };
      },
    },
    {
      id: 'fridge_yogurt',
      name: 'hũ sữa chua',
      action: 'Ăn sữa chua',
      toast: 'Sữa chua mát mịn, ngọt dịu!',
      build: () => {
        const g = new THREE.Group();
        const hits: THREE.Object3D[] = [];
        [-0.038, 0.038].forEach((ux) => {
          const cup = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.032, 0.026, 0.068, 14)), yogurtMat);
          cup.position.set(ux, 0.034, 0);
          const lid = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.034, 0.034, 0.006, 14)), yogurtLidMat);
          lid.position.set(ux, 0.07, 0);
          g.add(cup, lid);
          hits.push(cup, lid);
        });
        return { g, hits };
      },
    },
    {
      id: 'fridge_veggies',
      name: 'bó rau xanh tươi',
      action: 'Xem rau xanh',
      toast: 'Rau xanh hữu cơ tươi mướt!',
      build: () => {
        const g = new THREE.Group();
        const bowl = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.16, 0.035, 0.16, 2, 0.008)), mats.ceramicWhite);
        bowl.position.y = 0.018;
        g.add(bowl);
        const hits: THREE.Object3D[] = [bowl];
        for (let l = 0; l < 6; l++) {
          const a = (l / 6) * Math.PI * 2;
          const head = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.034, 8, 8)), greensMat);
          head.position.set(Math.cos(a) * 0.038, 0.052 + (l % 2) * 0.015, Math.sin(a) * 0.038);
          g.add(head);
          hits.push(head);
        }
        return { g, hits };
      },
    },
  ];

  const rawMetaByExtraId: Record<string, { label: string; rawColor: number; cookedColor: number }> = {
    fridge_fish: { label: 'phi lê cá tươi', rawColor: 0xd9a9a0, cookedColor: 0xb86b28 },
    fridge_eggs: { label: 'trứng gà tươi', rawColor: 0xffc838, cookedColor: 0xf5b82e },
    fridge_pork: { label: 'thịt lợn ba chỉ', rawColor: 0xd98080, cookedColor: 0x94461d },
    fridge_beef: { label: 'thịt bò vân mỡ', rawColor: 0x9c2828, cookedColor: 0x5c2b16 },
    fridge_veggies: { label: 'rau xanh hữu cơ', rawColor: 0x429e42, cookedColor: 0x266e2c },
  };

  // Randomly pick 5 to 7 extra items per house load so each fridge feels freshly stocked and unique!
  const shuffledExtras = [...extraBuilders].sort(() => Math.random() - 0.5);
  const pickCount = 5 + Math.floor(Math.random() * 3); // 5, 6, or 7
  for (let idx = 0; idx < pickCount && idx < extraSlots.length; idx++) {
    const spec = shuffledExtras[idx];
    const { g, hits } = spec.build();
    registerItem(
      {
        id: spec.id,
        name: spec.name,
        mesh: g,
        homeParent: group,
        homePos: extraSlots[idx],
        homeRot: new THREE.Euler(0, (Math.random() - 0.5) * 0.6, 0),
        keepUpright: true,
        returnPlaceLabel: 'vào lại tủ lạnh',
        rawFoodMeta: rawMetaByExtraId[spec.id],
        handOffset: new THREE.Vector3(-0.02, -0.02, -0.02),
        handRot: new THREE.Euler(0, 0, 0),
        getActions: () => [
          { id: 'use_extra', label: spec.action },
          { id: 'drop', label: 'Đặt xuống' },
        ],
        executeAction: (actionId) => {
          if (actionId === 'drop') {
            callbacks.onDrop();
            return;
          }
          callbacks.onUseAnimation('sip');
          audio.playSwitch(true);
          callbacks.onToast(spec.toast);
        },
      },
      hits,
    );
  }

  return {
    group,
    items,
    interactables,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      customMats.forEach((m) => m.dispose());
    },
  };
}
