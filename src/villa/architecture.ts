import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ColliderBox, HouseId, Interactable } from './types';
import { VillaAudio } from './audio';
import { createNightGardenAndCityBackdrop } from './nightBackdrop';
import { addHandleHitProxy } from './interactiveSystems';
import { MaterialLibrary } from './textures';

function rBox(w: number, h: number, d: number, r = 0.02, segs = 3): RoundedBoxGeometry {
  const safeR = Math.min(r, Math.min(w, h, d) * 0.45);
  return new RoundedBoxGeometry(w, h, d, segs, safeR);
}

/** Creates a 3D sculpted pleated curtain panel whose vertices form organic soft sinusoidal drapery folds */
function createPleatedCurtainGeo(width: number, height: number, pleats = 7, depth = 0.055): THREE.PlaneGeometry {
  const segX = Math.max(18, pleats * 5);
  const segY = 12;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x + width / 2) / width; // 0..1
    const v = 1 - (y + height / 2) / height; // 0 at top rod -> 1 at bottom hem
    const wave = Math.sin(u * Math.PI * 2 * pleats);
    const subWave = Math.sin(u * Math.PI * 2 * pleats * 0.5 + 0.8) * 0.25;
    // Slightly fuller drapery flare near bottom hem, gathered tighter near top rings
    const fullness = 0.55 + 0.55 * v;
    const z = (wave + subWave) * depth * 0.5 * fullness;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface AnimatedElement {
  update: (dt: number, elapsed: number) => void;
}

export interface ArchitectureBuildResult {
  group: THREE.Group;
  ceilingGroup: THREE.Group;
  colliders: ColliderBox[];
  interactables: Interactable[];
  animated: AnimatedElement[];
  deckLights: THREE.PointLight[];
  deckStripMat: THREE.MeshStandardMaterial;
  setDeckLights: (on: boolean) => void;
  isDeckLightsOn: () => boolean;
  setAllCurtains: (drawn: boolean) => void;
  areCurtainsDrawn: () => boolean;
}

export const WALL_H = 3.2;

let activeBaseboardMat: THREE.Material | null = null;
let activeWallDefaultMat: THREE.Material | null = null;
let activeWallOverrideMat: THREE.Material | null = null;

export function setActiveBaseboardAndWall(
  baseboard: THREE.Material | null,
  defaultWall: THREE.Material | null = null,
  overrideWall: THREE.Material | null = null,
): void {
  activeBaseboardMat = baseboard;
  activeWallDefaultMat = defaultWall;
  activeWallOverrideMat = overrideWall;
}

export function addWall(
  parent: THREE.Group,
  colliders: ColliderBox[],
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  thickness: number,
  yBottom: number,
  yTop: number,
  material: THREE.Material,
  registerCollider = true,
  castShadow = true,
): THREE.Mesh {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  const height = yTop - yBottom;
  const resolvedMat =
    activeWallOverrideMat && activeWallDefaultMat && material === activeWallDefaultMat
      ? activeWallOverrideMat
      : material;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, height, thickness), resolvedMat);
  mesh.position.set((x1 + x2) / 2, yBottom + height / 2, (z1 + z2) / 2);
  mesh.rotation.y = Math.atan2(-dz, dx);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);

  // Automatic reddish-brown mahogany wood baseboard skirting along floor-level plaster walls!
  if (activeBaseboardMat && yBottom <= 0.01 && height >= 0.5 && length >= 0.25) {
    const skirtH = 0.13;
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(length + 0.01, skirtH, thickness + 0.032),
      activeBaseboardMat,
    );
    skirt.position.set((x1 + x2) / 2, skirtH / 2, (z1 + z2) / 2);
    skirt.rotation.y = mesh.rotation.y;
    skirt.receiveShadow = true;
    parent.add(skirt);
  }

  if (registerCollider && yBottom < 1.4 && yTop > 0.35) {
    const isHorizontal = Math.abs(dx) >= Math.abs(dz);
    const halfT = thickness / 2;
    const minX = isHorizontal ? Math.min(x1, x2) : Math.min(x1, x2) - halfT;
    const maxX = isHorizontal ? Math.max(x1, x2) : Math.max(x1, x2) + halfT;
    const minZ = isHorizontal ? Math.min(z1, z2) - halfT : Math.min(z1, z2);
    const maxZ = isHorizontal ? Math.max(z1, z2) + halfT : Math.max(z1, z2);
    colliders.push({
      id: `wall_${colliders.length}`,
      minX,
      maxX,
      minZ,
      maxZ,
      active: true,
    });
  }
  return mesh;
}

export interface CurtainRegistryEntry {
  setDrawn: (drawn: boolean) => void;
  isDrawn: () => boolean;
}

export function addWindow(
  parent: THREE.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  yBottom: number,
  yTop: number,
  mats: MaterialLibrary,
  mullions = 2,
  curtainOpts?: {
    id: string;
    label: string;
    interiorSide: 1 | -1;
    fullFloorDrop?: boolean;
    initialDrawn?: boolean;
    interactables: Interactable[];
    animated: AnimatedElement[];
    audio: VillaAudio;
    registry: CurtainRegistryEntry[];
  },
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const width = Math.hypot(dx, dz);
  const height = yTop - yBottom;
  const group = new THREE.Group();
  group.position.set((x1 + x2) / 2, yBottom + height / 2, (z1 + z2) / 2);
  group.rotation.y = Math.atan2(-dz, dx);

  const depth = 0.14;
  const thick = 0.055;
  const top = new THREE.Mesh(rBox(width, thick, depth, 0.012, 2), mats.matteBlackMetal);
  top.position.y = height / 2 - thick / 2;
  const bot = top.clone();
  bot.position.y = -height / 2 + thick / 2;
  const sideGeo = rBox(thick, height, depth, 0.012, 2);
  const left = new THREE.Mesh(sideGeo, mats.matteBlackMetal);
  left.position.x = -width / 2 + thick / 2;
  const right = new THREE.Mesh(sideGeo, mats.matteBlackMetal);
  right.position.x = width / 2 - thick / 2;
  group.add(top, bot, left, right);

  for (let i = 1; i < mullions; i++) {
    const m = new THREE.Mesh(
      rBox(0.04, height - thick * 2, 0.09, 0.008, 2),
      mats.matteBlackMetal,
    );
    m.position.x = -width / 2 + (width * i) / mullions;
    group.add(m);
  }

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.08, height - 0.08, 0.025),
    mats.architecturalGlass,
  );
  glass.renderOrder = 2;
  group.add(glass);

  // Interactive Double-Layer Pleated Curtains on the interior face to warm up the glass!
  if (curtainOpts) {
    const {
      id,
      label,
      interiorSide,
      fullFloorDrop = true,
      initialDrawn = true,
      interactables,
      animated,
      audio,
      registry,
    } = curtainOpts;

    // Warm beveled wood interior windowsill
    const sill = new THREE.Mesh(rBox(width + 0.14, 0.04, 0.16, 0.014, 2), mats.walnutWood);
    sill.position.set(0, -height / 2 - 0.01, interiorSide * 0.07);
    sill.receiveShadow = true;
    group.add(sill);

    const rodWidth = width + 0.42;
    const rodY = height / 2 + 0.18;
    const rodZ = interiorSide * 0.19;

    // Brushed Brass Curtain Rod + Sculpted End Finials + Wall Brackets
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, rodWidth, 12), mats.brushedBrass);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, rodY, rodZ);
    group.add(rod);

    [-1, 1].forEach((end) => {
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), mats.brushedBrass);
      finial.position.set(end * (rodWidth / 2 + 0.015), rodY, rodZ);
      const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.12, 8), mats.brushedBrass);
      bracket.rotation.x = Math.PI / 2;
      bracket.position.set(end * (width / 2 + 0.12), rodY, interiorSide * 0.13);
      group.add(finial, bracket);
    });

    // Drop height: full floor-to-rod luxury drape for living/dining/bedrooms, sill-length for kitchen sink
    const topWorldY = yTop + 0.16;
    const bottomWorldY = fullFloorDrop ? 0.05 : Math.max(0.05, yBottom - 0.06);
    const drapeHeight = topWorldY - bottomWorldY;
    const drapeCenterLocalY = (topWorldY + bottomWorldY) / 2 - (yBottom + height / 2);

    // 1. Warm Translucent Sheer Voile Layer (softens glass reflection & lets golden daylight glow through)
    const sheerGeo = createPleatedCurtainGeo(width + 0.12, drapeHeight - 0.04, Math.max(8, Math.round(width * 5)), 0.028);
    const sheerMesh = new THREE.Mesh(sheerGeo, mats.curtainSheer);
    sheerMesh.position.set(0, drapeCenterLocalY, interiorSide * 0.14);
    sheerMesh.renderOrder = 3;
    group.add(sheerMesh);

    // 2. Twin Heavy Pleated Champagne-Linen Outer Drapes (Left & Right panels anchored at outer rod edges!)
    const panelFullWidth = (rodWidth - 0.04) * 0.51;
    const pleatsPerPanel = Math.max(5, Math.round(panelFullWidth * 4.5));

    const leftAnchor = new THREE.Group();
    leftAnchor.position.set(-rodWidth / 2 + 0.02, drapeCenterLocalY, rodZ);
    const leftPanelGeo = createPleatedCurtainGeo(panelFullWidth, drapeHeight, pleatsPerPanel, 0.065);
    leftPanelGeo.translate(panelFullWidth / 2, 0, 0); // anchor on outer left edge so scale.x gathers smoothly!
    const leftPanel = new THREE.Mesh(leftPanelGeo, mats.curtainDrape);
    leftPanel.castShadow = true;
    leftPanel.receiveShadow = true;
    leftAnchor.add(leftPanel);

    const rightAnchor = new THREE.Group();
    rightAnchor.position.set(rodWidth / 2 - 0.02, drapeCenterLocalY, rodZ);
    const rightPanelGeo = createPleatedCurtainGeo(panelFullWidth, drapeHeight, pleatsPerPanel, 0.065);
    rightPanelGeo.translate(-panelFullWidth / 2, 0, 0); // anchor on outer right edge
    const rightPanel = new THREE.Mesh(rightPanelGeo, mats.curtainDrape);
    rightPanel.castShadow = true;
    rightPanel.receiveShadow = true;
    rightAnchor.add(rightPanel);

    // Brass Curtain Rings gliding along the rod
    const ringGeo = new THREE.TorusGeometry(0.022, 0.004, 6, 12);
    for (let r = 0; r < 5; r++) {
      const frac = 0.08 + (r / 4) * 0.84;
      const ringL = new THREE.Mesh(ringGeo, mats.brushedBrass);
      ringL.rotation.y = Math.PI / 2;
      ringL.position.set(panelFullWidth * frac, drapeHeight / 2 + 0.015, 0);
      leftAnchor.add(ringL);

      const ringR = new THREE.Mesh(ringGeo, mats.brushedBrass);
      ringR.rotation.y = Math.PI / 2;
      ringR.position.set(-panelFullWidth * frac, drapeHeight / 2 + 0.015, 0);
      rightAnchor.add(ringR);
    }

    group.add(leftAnchor, rightAnchor);

    // Drawn state (true = pulled comfortably across ~86% of glass with warm sheer glow at center seam; false = gathered neatly to sides at 28%)
    let drawn = initialDrawn;
    let curScaleX = drawn ? 0.92 : 0.28;
    leftAnchor.scale.x = curScaleX;
    rightAnchor.scale.x = curScaleX;

    const setDrawn = (next: boolean) => {
      drawn = next;
    };
    registry.push({ setDrawn, isDrawn: () => drawn });

    const phaseOffset = x1 * 0.7 + z1 * 0.9;
    animated.push({
      update: (dt, elapsed) => {
        const targetScale = drawn ? 0.92 : 0.28;
        curScaleX = THREE.MathUtils.damp(curScaleX, targetScale, 5.5, dt);
        leftAnchor.scale.x = curScaleX;
        rightAnchor.scale.x = curScaleX;
        // Subtle cozy breeze sway on sheer inner voile
        sheerMesh.position.z = interiorSide * 0.14 + Math.sin(elapsed * 1.15 + phaseOffset) * 0.008;
      },
    });

    interactables.push({
      id,
      name: label,
      category: 'door',
      hitMeshes: [leftPanel, rightPanel, sheerMesh],
      maxDistance: 1.75,
      getVerb: () => (drawn ? 'Mở' : 'Đóng'),
      getPrompt: () => (drawn ? `Mở ${label}` : `Kéo ${label} cho ấm phòng`),
      interact: () => {
        drawn = !drawn;
        audio.playCurtain(drawn);
      },
    });
  }

  parent.add(group);
}

export function createHingedDoor(opts: {
  id: string;
  label: string;
  parent: THREE.Group;
  colliders: ColliderBox[];
  interactables: Interactable[];
  animated: AnimatedElement[];
  audio: VillaAudio;
  mats: MaterialLibrary;
  hingePos: THREE.Vector3;
  width: number;
  height: number;
  baseRotY: number;
  openAngleDelta: number;
  colliderBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  isMainDoor?: boolean;
}): void {
  const {
    id,
    label,
    parent,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos,
    width,
    height,
    baseRotY,
    openAngleDelta,
    colliderBounds,
    isMainDoor,
  } = opts;

  const pivot = new THREE.Group();
  pivot.position.copy(hingePos);
  pivot.rotation.y = baseRotY;
  parent.add(pivot);

  const thickness = isMainDoor ? 0.075 : 0.055;
  // Faux-wood cathedral-grain door leaf (họa tiết vân gỗ giả + pano phào chỉ nổi!)
  const leaf = new THREE.Mesh(
    rBox(width, height, thickness, 0.014, 2),
    mats.doorFauxWood,
  );
  leaf.position.set(width / 2, height / 2, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  pivot.add(leaf);

  // Two recessed/beveled architectural raised panels (upper & lower pano) with dark faux-wood molding trim
  const upperBorder = new THREE.Mesh(
    rBox(width * 0.72, height * 0.42, thickness + 0.012, 0.01, 2),
    mats.walnutDark,
  );
  upperBorder.position.set(width / 2, height * 0.71, 0);
  const upperPanel = new THREE.Mesh(
    rBox(width * 0.62, height * 0.35, thickness + 0.02, 0.01, 2),
    mats.doorFauxWood,
  );
  upperPanel.position.set(width / 2, height * 0.71, 0);

  const lowerBorder = new THREE.Mesh(
    rBox(width * 0.72, height * 0.3, thickness + 0.012, 0.01, 2),
    mats.walnutDark,
  );
  lowerBorder.position.set(width / 2, height * 0.27, 0);
  const lowerPanel = new THREE.Mesh(
    rBox(width * 0.62, height * 0.23, thickness + 0.02, 0.01, 2),
    mats.doorFauxWood,
  );
  lowerPanel.position.set(width / 2, height * 0.27, 0);

  pivot.add(upperBorder, upperPanel, lowerBorder, lowerPanel);

  // Brass lever handle or vertical main-door bar pull on both sides
  [-1, 1].forEach((side) => {
    if (isMainDoor) {
      const pull = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.92, 10),
        mats.brushedBrass,
      );
      pull.position.set(width - 0.14, 1.18, side * 0.075);
      pivot.add(pull);
    } else {
      const esc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.016, 10),
        mats.brushedBrass,
      );
      esc.rotation.x = Math.PI / 2;
      esc.position.set(width - 0.12, 1.0, side * (thickness / 2 + 0.01));
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), mats.brushedBrass);
      lever.position.set(width - 0.17, 1.0, side * (thickness / 2 + 0.045));
      pivot.add(esc, lever);
    }
  });

  const handleHitProxy = addHandleHitProxy(
    pivot,
    width - 0.15,
    isMainDoor ? 1.18 : 1.0,
    0,
    0.24,
    isMainDoor ? 0.96 : 0.3,
    0.22,
  );

  const collider: ColliderBox = {
    id: `col_${id}`,
    ...colliderBounds,
    active: true,
  };
  colliders.push(collider);

  let isOpen = false;
  let curRot = baseRotY;
  animated.push({
    update: (dt) => {
      const target = baseRotY + (isOpen ? openAngleDelta : 0);
      curRot = THREE.MathUtils.damp(curRot, target, 6.5, dt);
      pivot.rotation.y = curRot;
    },
  });

  interactables.push({
    id,
    name: label,
    category: 'door',
    hitMeshes: [handleHitProxy],
    maxDistance: 1.6,
    getPrompt: () => (isOpen ? `Đóng ${label}` : `Mở ${label}`),
    interact: () => {
      isOpen = !isOpen;
      collider.active = !isOpen;
      audio.playDoor(isOpen);
    },
  });
}

export function createCypressTree(mats: MaterialLibrary, height: number): THREE.Group {
  const tree = new THREE.Group();
  // Terracotta planter base for Italian plaza cypress
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.32, 0.48, 12),
    mats.italianTerracottaWall,
  );
  pot.position.y = 0.24;
  pot.castShadow = true;
  pot.receiveShadow = true;
  tree.add(pot);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.13, height * 0.45, 8),
    mats.barkWood,
  );
  trunk.position.y = 0.45 + height * 0.2;
  trunk.castShadow = true;
  tree.add(trunk);

  // Sculpted tall Mediterranean Tuscan cypress spire
  for (let i = 0; i < 4; i++) {
    const r = (0.58 - i * 0.11) * (height / 4.8);
    const h = (1.35 - i * 0.12) * (height / 4.8);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(0.18, r), h, 9),
      i % 2 === 0 ? mats.foliageDeep : mats.foliageBright,
    );
    cone.position.y = 1.15 + i * (height * 0.19);
    cone.castShadow = true;
    tree.add(cone);
  }
  return tree;
}

export function createCsItalyMarketStall(opts: {
  x: number;
  z: number;
  rotY: number;
  awningMat: THREE.Material;
  mats: MaterialLibrary;
  colliders: ColliderBox[];
}): THREE.Group {
  const { x, z, rotY, awningMat, mats, colliders } = opts;
  const stall = new THREE.Group();
  stall.position.set(x, -0.24, z);
  stall.rotation.y = rotY;

  // Heavy rustic timber frame posts
  const postGeo = rBox(0.11, 2.55, 0.11, 0.015, 2);
  [
    [-1.45, -0.72],
    [1.45, -0.72],
    [-1.45, 0.72],
    [1.45, 0.72],
  ].forEach(([px, pz]) => {
    const hScale = pz > 0 ? 0.88 : 1.0;
    const post = new THREE.Mesh(postGeo, mats.walnutDark);
    post.scale.y = hScale;
    post.position.set(px, (2.55 * hScale) / 2, pz);
    post.castShadow = true;
    stall.add(post);
  });

  // Slanted CS_Italy striped canvas market awning
  const awning = new THREE.Mesh(rBox(3.35, 0.08, 1.95, 0.02, 2), awningMat);
  awning.position.set(0, 2.42, 0.06);
  awning.rotation.x = 0.22;
  awning.castShadow = true;
  awning.receiveShadow = true;
  stall.add(awning);

  // Scalloped front valance flap
  const valance = new THREE.Mesh(rBox(3.35, 0.28, 0.05, 0.012, 2), awningMat);
  valance.position.set(0, 2.12, 0.99);
  stall.add(valance);

  // Wooden display counter table
  const counter = new THREE.Mesh(rBox(2.92, 0.86, 1.15, 0.02, 2), mats.walnutWood);
  counter.position.set(0, 0.43, 0.0);
  counter.castShadow = true;
  counter.receiveShadow = true;
  stall.add(counter);

  // 3 Produce crates filled with Mediterranean oranges, apples, & melons!
  const fruitMats = [
    new THREE.MeshStandardMaterial({ color: '#e87a1e', roughness: 0.45 }), // Italian oranges
    new THREE.MeshStandardMaterial({ color: '#b82a22', roughness: 0.38 }), // Crimson apples
    new THREE.MeshStandardMaterial({ color: '#4d7c2e', roughness: 0.55 }), // Green melons
  ];
  [-0.92, 0, 0.92].forEach((cx, ci) => {
    const crate = new THREE.Mesh(rBox(0.76, 0.26, 0.72, 0.016, 2), mats.teakDeck);
    crate.position.set(cx, 0.99, 0.06);
    crate.rotation.x = 0.14;
    crate.castShadow = true;
    stall.add(crate);

    const fruitGeo = new THREE.SphereGeometry(ci === 2 ? 0.11 : 0.075, 10, 8);
    const count = ci === 2 ? 4 : 8;
    for (let f = 0; f < count; f++) {
      const fx = cx + ((f % 4) - (ci === 2 ? 1.5 : 1.5)) * (ci === 2 ? 0.17 : 0.16);
      const fz = -0.06 + Math.floor(f / 4) * 0.22;
      const fruit = new THREE.Mesh(fruitGeo, fruitMats[ci]);
      fruit.position.set(fx, 1.14 + (f % 2) * 0.03, fz);
      stall.add(fruit);
    }
  });

  // Rustic wooden wine barrel beside the stall
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.82, 14), mats.walnutDark);
  barrel.position.set(1.85, 0.41, 0.2);
  barrel.castShadow = true;
  barrel.receiveShadow = true;
  stall.add(barrel);
  [-0.24, 0.24].forEach((by) => {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.016, 6, 16), mats.matteBlackMetal);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(1.85, 0.41 + by, 0.2);
    stall.add(hoop);
  });

  // Register bounding box collider for the stall footprint
  const cosR = Math.abs(Math.cos(rotY));
  const sinR = Math.abs(Math.sin(rotY));
  const halfX = 1.65 * cosR + 0.85 * sinR;
  const halfZ = 1.65 * sinR + 0.85 * cosR;
  colliders.push({
    id: `cs_stall_${colliders.length}`,
    minX: x - halfX,
    maxX: x + halfX,
    minZ: z - halfZ,
    maxZ: z + halfZ,
    active: true,
  });

  return stall;
}

export function createItalianVillageBuilding(opts: {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotY: number;
  upperMat: THREE.Material;
  mats: MaterialLibrary;
  colliders: ColliderBox[];
  hasArchway?: boolean;
}): THREE.Group {
  const { x, z, width, depth, height, rotY, upperMat, mats, colliders, hasArchway } = opts;
  const bldg = new THREE.Group();
  bldg.position.set(x, -0.24, z);
  bldg.rotation.y = rotY;

  const groundH = 2.8;
  const upperH = Math.max(2.6, height - groundH);

  // Stone ground story
  if (hasArchway) {
    // Left and right stone piers leaving an open vaulted cs_italy alleyway archway in center!
    const pierW = (width - 3.4) / 2;
    [-1, 1].forEach((side) => {
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(pierW, groundH, depth),
        mats.italianStoneWall,
      );
      pier.position.set(side * (width / 2 - pierW / 2), groundH / 2, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      bldg.add(pier);
    });
    // Stone arch keystone header across the tunnel opening
    const archHeader = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.52, depth + 0.12),
      mats.italianStoneWall,
    );
    archHeader.position.set(0, groundH - 0.26, 0);
    bldg.add(archHeader);
  } else {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(width, groundH, depth),
      mats.italianStoneWall,
    );
    base.position.y = groundH / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    bldg.add(base);
  }

  // Sun-baked ochre / terracotta upper Italian apartment story
  const upper = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.06, upperH, depth + 0.06),
    upperMat,
  );
  upper.position.y = groundH + upperH / 2;
  upper.castShadow = true;
  upper.receiveShadow = true;
  bldg.add(upper);

  // Stone cornice belt course between floors
  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.26, 0.2, depth + 0.26),
    mats.italianStoneWall,
  );
  cornice.position.y = groundH;
  bldg.add(cornice);

  // Sloped Terracotta Barrel Tile Gable / Hip Roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(width, depth) * 0.76, 1.85, 4),
    mats.terracottaRoof,
  );
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(width / Math.max(width, depth) + 0.14, 1, depth / Math.max(width, depth) + 0.14);
  roof.position.y = groundH + upperH + 0.92;
  roof.castShadow = true;
  bldg.add(roof);

  // Upper floor shuttered Tuscan windows & wrought-iron Juliet balconies on front face (+Z)
  const winCount = Math.max(2, Math.floor(width / 3.2));
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#3b5742', roughness: 0.72 });
  for (let i = 0; i < winCount; i++) {
    const wx = -width / 2 + ((i + 0.5) * width) / winCount;
    const wy = groundH + upperH * 0.52;
    const wz = depth / 2 + 0.06;

    // Dark recessed window glass
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.42, 0.08),
      mats.matteBlackMetal,
    );
    pane.position.set(wx, wy, wz);
    bldg.add(pane);

    // Classic Mediterranean green wooden shutters flanking each window
    [-0.66, 0.66].forEach((sx) => {
      const shutter = new THREE.Mesh(rBox(0.36, 1.42, 0.06, 0.01, 2), shutterMat);
      shutter.position.set(wx + sx, wy, wz + 0.02);
      bldg.add(shutter);
    });

    // Wrought-iron Juliet balcony rail + terracotta flowerbox
    const rail = new THREE.Mesh(rBox(1.26, 0.05, 0.34, 0.01, 2), mats.matteBlackMetal);
    rail.position.set(wx, wy - 0.68, wz + 0.16);
    const bar = new THREE.Mesh(rBox(1.26, 0.04, 0.04, 0.008, 2), mats.matteBlackMetal);
    bar.position.set(wx, wy - 0.22, wz + 0.31);
    const flowerbox = new THREE.Mesh(rBox(0.84, 0.18, 0.2, 0.015, 2), mats.italianTerracottaWall);
    flowerbox.position.set(wx, wy - 0.56, wz + 0.22);
    const bloom = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.18, 0),
      i % 2 === 0 ? mats.foliageBright : mats.velvetTerracotta,
    );
    bloom.scale.set(2.1, 0.75, 0.9);
    bloom.position.set(wx, wy - 0.42, wz + 0.22);
    bldg.add(rail, bar, flowerbox, bloom);
  }

  // Register collider (split into 2 piers if building has a walkable archway)
  const cosR = Math.abs(Math.cos(rotY));
  const sinR = Math.abs(Math.sin(rotY));
  if (!hasArchway) {
    const hx = (width / 2) * cosR + (depth / 2) * sinR;
    const hz = (width / 2) * sinR + (depth / 2) * cosR;
    colliders.push({
      id: `cs_bldg_${colliders.length}`,
      minX: x - hx,
      maxX: x + hx,
      minZ: z - hz,
      maxZ: z + hz,
      active: true,
    });
  } else {
    const pierW = (width - 3.4) / 2;
    const offset = width / 2 - pierW / 2;
    [-1, 1].forEach((side) => {
      const px = x + side * offset * Math.cos(rotY);
      const pz = z - side * offset * Math.sin(rotY);
      const hx = (pierW / 2) * cosR + (depth / 2) * sinR;
      const hz = (pierW / 2) * sinR + (depth / 2) * cosR;
      colliders.push({
        id: `cs_arch_pier_${colliders.length}`,
        minX: px - hx,
        maxX: px + hx,
        minZ: pz - hz,
        maxZ: pz + hz,
        active: true,
      });
    });
  }

  return bldg;
}

export function buildVillaArchitecture(
  mats: MaterialLibrary,
  audio: VillaAudio,
  houseId: HouseId = 'house_01',
): ArchitectureBuildResult {
  const isHouse02 = houseId === 'house_02';
  const mainMarbleMat = isHouse02 ? mats.calacattaMarbleFloor : mats.marbleFloor;
  const wallSurfaceMat = isHouse02 ? mats.champagnePlasterWall : mats.plasterWall;
  activeWallDefaultMat = mats.plasterWall;
  activeWallOverrideMat = isHouse02 ? mats.champagnePlasterWall : null;

  const group = new THREE.Group();
  const ceilingGroup = new THREE.Group();
  group.add(ceilingGroup);

  const colliders: ColliderBox[] = [];
  const interactables: Interactable[] = [];
  const animated: AnimatedElement[] = [];
  const curtainRegistry: CurtainRegistryEntry[] = [];

  // =========================================================================
  // 1. 4TH-FLOOR LUXURY APARTMENT ENTRY THRESHOLD & CORRIDOR BOUNDS (Zero Outdoor Yard/Bushes!)
  // =========================================================================
  // Invisible boundary colliders framing the main apartment entrance alcove leading to Floor 4 Corridor
  colliders.push(
    { id: 'h1_bound_south', minX: -9.0, maxX: 8.8, minZ: 10.6, maxZ: 11.2, active: true },
    { id: 'h1_bound_west_front', minX: -8.9, maxX: 3.25, minZ: 8.45, maxZ: 10.8, active: true },
    { id: 'h1_bound_east_front', minX: 5.65, maxX: 8.8, minZ: 8.45, maxZ: 10.8, active: true },
  );

  const deckStripMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff1cc'),
    emissive: new THREE.Color('#ffb84d'),
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const deckLights: THREE.PointLight[] = [];
  let deckLightsOn = true;
  const setDeckLights = (on: boolean) => {
    deckLightsOn = on;
    deckStripMat.emissiveIntensity = on ? 1.8 : 0.05;
  };

  // =========================================================================
  // 2. FLOOR SLABS (Unified Indoor Apartment Footprint X: -8.4..+8.2, Z: -8.2..+8.4)
  // =========================================================================
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.22, 16.8), mats.stonePaver);
  foundation.position.set(-0.1, -0.15, 0.1);
  foundation.receiveShadow = true;
  group.add(foundation);

  // Calacatta / Obsidian Marble: Strictly non-overlapping floor zones (ZERO coplanar Z-fighting!)
  const addFloorZone = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    mat: THREE.Material,
  ) => {
    const w = x2 - x1;
    const d = z2 - z1;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
    mesh.position.set((x1 + x2) / 2, -0.02, (z1 + z2) / 2);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // Main Marble Floor extending continuously across Living Room all the way to the South Main Entrance Door (Z = +8.4)!
  addFloorZone(0.6, -8.2, 8.2, 8.4, mainMarbleMat); // Full Living Room + Entry Foyer + Dining + East Kitchen
  addFloorZone(-1.4, -8.2, 0.6, 2.4, mainMarbleMat); // Central Hallway + Main Kitchen
  addFloorZone(-1.6, -8.2, -1.4, -2.1, mainMarbleMat); // Kitchen West Strip North of Bed 2
  addFloorZone(-3.6, -4.0, -1.6, -2.1, mainMarbleMat); // Vestibule between Bed 3 / Bath 3 / Bed 2

  // Master Bedroom — Dark Espresso Hardwood Plank Floor (X: -4.8..0.6, Z: 2.4..8.4)
  addFloorZone(-4.8, 2.4, 0.6, 8.4, mats.darkBedroomWood);

  // Bedroom 2 — Dark Espresso Hardwood Plank Floor (X: -8.2..-1.4, Z: -2.1..2.4)
  addFloorZone(-8.2, -2.1, -1.4, 2.4, mats.darkBedroomWood);

  // Bedroom 3 — Dark Espresso Hardwood Plank Floor (X: -8.2..-1.6, Z: -8.2..-4.0)
  addFloorZone(-8.2, -8.2, -1.6, -4.0, mats.darkBedroomWood);

  // Master Attached Bath — Warm Travertine Sand Floor (X: -8.4..-4.8, Z: 2.4..8.4)
  addFloorZone(-8.4, 2.4, -4.8, 8.4, mats.travertineTile);

  // Attached Bath 3 — Warm Travertine Sand Floor (X: -8.2..-3.6, Z: -4.0..-2.1)
  addFloorZone(-8.2, -4.0, -3.6, -2.1, mats.travertineTile);

  // =========================================================================
  // 3. EXTERIOR & INTERIOR ARCHITECTURAL WALLS (High-Shading Plaster + Wood Baseboard)
  // =========================================================================
  const T_EXT = 0.24;
  const T_INT = 0.18;
  activeBaseboardMat = isHouse02 ? mats.walnutDark : mats.reddishWoodBaseboard;

  // --- LIVING ROOM SOUTH CORRIDOR WALL & GRAND DOUBLE MAHOGANY-GOLD MAIN ENTRANCE DOOR (Z = +8.4, X: 0.6..8.2) ---
  addWall(group, colliders, 0.6, 8.4, 3.48, 8.4, T_EXT, 0, WALL_H, mats.plasterWall);
  // Main Double Entrance Door Opening (X: 3.48..5.42, width = 1.94m, centered at X = 4.45, Z = +8.4!)
  addWall(group, colliders, 3.48, 8.4, 5.42, 8.4, T_EXT, 2.42, WALL_H, mats.plasterWall, false);
  addWall(group, colliders, 5.42, 8.4, 6.0, 8.4, T_EXT, 0, WALL_H, mats.plasterWall);
  // Living South-East Curtained Window (X: 6.0..7.55, Z = +8.4)
  addWall(group, colliders, 6.0, 8.4, 7.55, 8.4, T_EXT, 0, 0.65, mats.plasterWall);
  addWall(group, colliders, 6.0, 8.4, 7.55, 8.4, T_EXT, 2.65, WALL_H, mats.plasterWall, false);
  addWindow(group, 6.0, 8.4, 7.55, 8.4, 0.65, 2.65, mats, 2, {
    id: 'curtain_living_south_foyer',
    label: 'rèm cửa phòng khách (Nam)',
    interiorSide: 1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, 7.55, 8.4, 8.2, 8.4, T_EXT, 0, WALL_H, mats.plasterWall);
  // Enclose East Living Wall all the way to Z = +8.4
  addWall(group, colliders, 8.2, 5.2, 8.2, 8.4, T_EXT, 0, WALL_H, mats.plasterWall);

  // Interactive Double-Leaf Dark Mahogany & 24K Gold Main Apartment Entrance Door (opens outward into Floor 4 Corridor!)
  const h1FrameTop = new THREE.Mesh(rBox(2.08, 0.12, 0.3, 0.014, 2), mats.polishedGold);
  h1FrameTop.position.set(4.45, 2.42, 8.4);
  const h1JambL = new THREE.Mesh(rBox(0.09, 2.44, 0.3, 0.012, 2), mats.polishedGold);
  h1JambL.position.set(3.48, 1.21, 8.4);
  const h1JambR = h1JambL.clone();
  h1JambR.position.x = 5.42;
  group.add(h1FrameTop, h1JambL, h1JambR);

  const h1LeafW = 0.94;
  const h1LeafH = 2.36;
  const h1PivotL = new THREE.Group();
  h1PivotL.position.set(3.51, 0, 8.4);
  const h1PivotR = new THREE.Group();
  h1PivotR.position.set(5.39, 0, 8.4);
  group.add(h1PivotL, h1PivotR);

  const buildH1MainLeaf = (pivot: THREE.Group, dir: number): THREE.Object3D[] => {
    const cx = dir * (h1LeafW * 0.5);
    const leaf = new THREE.Mesh(rBox(h1LeafW - 0.01, h1LeafH, 0.068, 0.014, 2), mats.mahoganyOrnateDoor);
    leaf.position.set(cx, h1LeafH * 0.5, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    const goldInlay = new THREE.Mesh(
      new THREE.BoxGeometry(h1LeafW - 0.18, h1LeafH - 0.28, 0.074),
      mats.polishedGold,
    );
    goldInlay.position.set(cx, h1LeafH * 0.5, 0);
    const innerPanel = new THREE.Mesh(
      new THREE.BoxGeometry(h1LeafW - 0.22, h1LeafH - 0.32, 0.078),
      mats.mahoganyOrnateDoor,
    );
    innerPanel.position.set(cx, h1LeafH * 0.5, 0);
    const handleIn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.48, 10), mats.polishedGold);
    handleIn.position.set(dir * (h1LeafW - 0.12), 1.08, -0.058);
    const handleOut = handleIn.clone();
    handleOut.position.z = 0.058;
    const hProxy = addHandleHitProxy(pivot, dir * (h1LeafW - 0.12), 1.08, 0, 0.24, 0.68, 0.24);
    pivot.add(leaf, goldInlay, innerPanel, handleIn, handleOut);
    return [handleIn, handleOut, hProxy];
  };
  // Main entrance door leaves are hidden once inside the apartment ("Khi đã vào phòng cần ẩn cửa chính đi")
  h1PivotL.visible = false;
  h1PivotR.visible = false;
  const h1MainDoorCol: ColliderBox = {
    id: 'h1_main_door_col',
    minX: 3.48,
    maxX: 5.42,
    minZ: 8.26,
    maxZ: 8.54,
    active: false,
  };
  colliders.push(h1MainDoorCol);

  // --- MASTER BEDROOM & MASTER BATH SOUTH EXTERIOR WALL (Z = +8.4) ---
  addWall(group, colliders, -8.4, 8.4, -3.3, 8.4, T_EXT, 0, WALL_H, mats.plasterWall);
  // Master Bedroom South Window centered behind bed headboard (X: -3.3..-1.1, Y: 0.75..2.65)
  addWall(group, colliders, -3.3, 8.4, -1.1, 8.4, T_EXT, 0, 0.75, mats.plasterWall);
  addWall(group, colliders, -3.3, 8.4, -1.1, 8.4, T_EXT, 2.65, WALL_H, mats.plasterWall, false);
  addWindow(group, -3.3, 8.4, -1.1, 8.4, 0.75, 2.65, mats, 2, {
    id: 'curtain_master_south',
    label: 'rèm cửa phòng Master',
    interiorSide: -1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, -1.1, 8.4, 0.6, 8.4, T_EXT, 0, WALL_H, mats.plasterWall);
  // Master Bedroom East wall separating Master Bedroom from Front Deck (X = +0.6, Z: +5.2..+8.4)
  addWall(group, colliders, 0.6, 5.2, 0.6, 8.4, T_EXT, 0, WALL_H, mats.plasterWall);

  // --- EAST EXTERIOR WALL (Living + Dining, X = +8.2, Z: -8.2..+5.2) ---
  addWall(group, colliders, 8.2, 4.4, 8.2, 5.2, T_EXT, 0, WALL_H, mats.plasterWall);
  // Living South-East Window (Z: +2.8..+4.4)
  addWall(group, colliders, 8.2, 2.8, 8.2, 4.4, T_EXT, 0, 0.55, mats.plasterWall);
  addWall(group, colliders, 8.2, 2.8, 8.2, 4.4, T_EXT, 2.7, WALL_H, mats.plasterWall, false);
  addWindow(group, 8.2, 2.8, 8.2, 4.4, 0.55, 2.7, mats, 2, {
    id: 'curtain_living_se',
    label: 'rèm cửa phòng khách (Đông Nam)',
    interiorSide: 1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  // Solid TV Wall section (Z: +0.0..+2.8)
  addWall(group, colliders, 8.2, 0.0, 8.2, 2.8, T_EXT, 0, WALL_H, mats.plasterWall);
  // Living North-East Window (Z: -1.6..0.0)
  addWall(group, colliders, 8.2, -1.6, 8.2, 0.0, T_EXT, 0, 0.55, mats.plasterWall);
  addWall(group, colliders, 8.2, -1.6, 8.2, 0.0, T_EXT, 2.7, WALL_H, mats.plasterWall, false);
  addWindow(group, 8.2, -1.6, 8.2, 0.0, 0.55, 2.7, mats, 2, {
    id: 'curtain_living_ne',
    label: 'rèm cửa phòng khách (Đông Bắc)',
    interiorSide: 1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, 8.2, -2.8, 8.2, -1.6, T_EXT, 0, WALL_H, mats.plasterWall);
  // Dining South Window (Z: -4.4..-2.8)
  addWall(group, colliders, 8.2, -4.4, 8.2, -2.8, T_EXT, 0, 0.55, mats.plasterWall);
  addWall(group, colliders, 8.2, -4.4, 8.2, -2.8, T_EXT, 2.7, WALL_H, mats.plasterWall, false);
  addWindow(group, 8.2, -4.4, 8.2, -2.8, 0.55, 2.7, mats, 2, {
    id: 'curtain_dining_s',
    label: 'rèm cửa phòng ăn (Nam)',
    interiorSide: 1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, 8.2, -5.2, 8.2, -4.4, T_EXT, 0, WALL_H, mats.plasterWall);
  // Dining North Window (Z: -7.0..-5.2)
  addWall(group, colliders, 8.2, -7.0, 8.2, -5.2, T_EXT, 0, 0.55, mats.plasterWall);
  addWall(group, colliders, 8.2, -7.0, 8.2, -5.2, T_EXT, 2.7, WALL_H, mats.plasterWall, false);
  addWindow(group, 8.2, -7.0, 8.2, -5.2, 0.55, 2.7, mats, 2, {
    id: 'curtain_dining_n',
    label: 'rèm cửa phòng ăn (Bắc)',
    interiorSide: 1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, 8.2, -8.2, 8.2, -7.0, T_EXT, 0, WALL_H, mats.plasterWall);

  // --- NORTH EXTERIOR WALL (Bedroom 3 + Kitchen + Dining, Z = -8.2) ---
  addWall(group, colliders, -8.2, -8.2, -6.4, -8.2, T_EXT, 0, WALL_H, mats.plasterWall);
  // Bedroom 3 North Window (X: -6.4..-4.2)
  addWall(group, colliders, -6.4, -8.2, -4.2, -8.2, T_EXT, 0, 0.8, mats.plasterWall);
  addWall(group, colliders, -6.4, -8.2, -4.2, -8.2, T_EXT, 2.65, WALL_H, mats.plasterWall, false);
  addWindow(group, -6.4, -8.2, -4.2, -8.2, 0.8, 2.65, mats, 2, {
    id: 'curtain_bed3_n',
    label: 'rèm cửa phòng ngủ 3 (Bắc)',
    interiorSide: 1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, -4.2, -8.2, -0.3, -8.2, T_EXT, 0, WALL_H, mats.plasterWall);
  // Kitchen Sink North Window (X: -0.3..+1.5) — sill-length cozy cafe curtain!
  addWall(group, colliders, -0.3, -8.2, 1.5, -8.2, T_EXT, 0, 1.05, mats.plasterWall);
  addWall(group, colliders, -0.3, -8.2, 1.5, -8.2, T_EXT, 2.55, WALL_H, mats.plasterWall, false);
  addWindow(group, -0.3, -8.2, 1.5, -8.2, 1.05, 2.55, mats, 2, {
    id: 'curtain_kitchen_n',
    label: 'rèm cửa sổ bếp',
    interiorSide: 1,
    fullFloorDrop: false,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, 1.5, -8.2, 8.2, -8.2, T_EXT, 0, WALL_H, mats.plasterWall);

  // --- WEST EXTERIOR WALL (X = -8.2 & Master Bath X = -8.4) ---
  // Master Bath West Wall (X = -8.4, Z: +2.4..+8.4)
  addWall(group, colliders, -8.4, 2.4, -8.4, 8.4, T_EXT, 0, WALL_H, mats.plasterWall);
  addWall(group, colliders, -8.4, 2.4, -8.2, 2.4, T_EXT, 0, WALL_H, mats.plasterWall);
  // Bedroom 2 West Wall with 2 windows (X = -8.2, Z: -2.1..+2.4)
  addWall(group, colliders, -8.2, 1.8, -8.2, 2.4, T_EXT, 0, WALL_H, mats.plasterWall);
  addWall(group, colliders, -8.2, 0.5, -8.2, 1.8, T_EXT, 0, 0.75, mats.plasterWall);
  addWall(group, colliders, -8.2, 0.5, -8.2, 1.8, T_EXT, 2.65, WALL_H, mats.plasterWall, false);
  addWindow(group, -8.2, 0.5, -8.2, 1.8, 0.75, 2.65, mats, 1, {
    id: 'curtain_bed2_w1',
    label: 'rèm cửa phòng ngủ 2',
    interiorSide: -1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, -8.2, -0.1, -8.2, 0.5, T_EXT, 0, WALL_H, mats.plasterWall);
  addWall(group, colliders, -8.2, -1.4, -8.2, -0.1, T_EXT, 0, 0.75, mats.plasterWall);
  addWall(group, colliders, -8.2, -1.4, -8.2, -0.1, T_EXT, 2.65, WALL_H, mats.plasterWall, false);
  addWindow(group, -8.2, -1.4, -8.2, -0.1, 0.75, 2.65, mats, 1, {
    id: 'curtain_bed2_w2',
    label: 'rèm cửa phòng ngủ 2',
    interiorSide: -1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, -8.2, -2.1, -8.2, -1.4, T_EXT, 0, WALL_H, mats.plasterWall);
  // Att. Bath 3 West Wall (Z: -4.0..-2.1)
  addWall(group, colliders, -8.2, -4.0, -8.2, -2.1, T_EXT, 0, WALL_H, mats.plasterWall);
  // Bedroom 3 West Wall with window (Z: -8.2..-4.0)
  addWall(group, colliders, -8.2, -5.0, -8.2, -4.0, T_EXT, 0, WALL_H, mats.plasterWall);
  addWall(group, colliders, -8.2, -7.0, -8.2, -5.0, T_EXT, 0, 0.75, mats.plasterWall);
  addWall(group, colliders, -8.2, -7.0, -8.2, -5.0, T_EXT, 2.65, WALL_H, mats.plasterWall, false);
  addWindow(group, -8.2, -7.0, -8.2, -5.0, 0.75, 2.65, mats, 2, {
    id: 'curtain_bed3_w',
    label: 'rèm cửa phòng ngủ 3 (Tây)',
    interiorSide: -1,
    fullFloorDrop: true,
    initialDrawn: true,
    interactables,
    animated,
    audio,
    registry: curtainRegistry,
  });
  addWall(group, colliders, -8.2, -8.2, -8.2, -7.0, T_EXT, 0, WALL_H, mats.plasterWall);

  // =========================================================================
  // 4. INTERIOR PARTITION WALLS (Exact Match to Attached Floorplan!)
  // =========================================================================
  // Master Suite North Wall (Z = +2.4, X: -8.4..+0.6)
  // Widened Door into Master Bedroom from Central Hallway: X = -1.32 to -0.10 (1.22m wide!)
  addWall(group, colliders, -8.4, 2.4, -1.32, 2.4, T_INT, 0, WALL_H, mats.plasterWall);
  addWall(group, colliders, -1.32, 2.4, -0.1, 2.4, T_INT, 2.35, WALL_H, mats.plasterWall, false);
  addWall(group, colliders, -0.1, 2.4, 0.6, 2.4, T_INT, 0, WALL_H, mats.plasterWall);

  // Partition between Master Bath & Master Bedroom (X = -4.8, Z: +2.4..+8.4)
  // Door at Z = +3.30 to +4.32 (hinged at South jamb swinging East away from North vanity!)
  addWall(group, colliders, -4.8, 2.4, -4.8, 3.3, T_INT, 0, WALL_H, mats.plasterWall);
  addWall(group, colliders, -4.8, 3.3, -4.8, 4.32, T_INT, 2.35, WALL_H, mats.plasterWall, false);
  addWall(group, colliders, -4.8, 4.32, -4.8, 8.4, T_INT, 0, WALL_H, mats.plasterWall);

  // Master Bedroom East Wall along Central Hallway (X = +0.6, Z: +2.4..+5.2)
  addWall(group, colliders, 0.6, 2.4, 0.6, 5.2, T_INT, 0, WALL_H, mats.plasterWall);

  // Bedroom 2 East Wall separating from Central Hallway (X = -1.4, Z: -2.1..+2.4)
  addWall(group, colliders, -1.4, -2.1, -1.4, 2.4, T_INT, 0, WALL_H, mats.plasterWall);

  // Bedroom 2 North Wall (Z = -2.1, X: -8.2..-1.4) with Widened Door at X = -3.22..-2.02 (1.20m wide, clear of wardrobe!)
  addWall(group, colliders, -8.2, -2.1, -3.22, -2.1, T_INT, 0, WALL_H, mats.plasterWall);
  addWall(group, colliders, -3.22, -2.1, -2.02, -2.1, T_INT, 2.35, WALL_H, mats.plasterWall, false);
  addWall(group, colliders, -2.02, -2.1, -1.4, -2.1, T_INT, 0, WALL_H, mats.plasterWall);

  // Att. Bath 3 East Wall (X = -3.6, Z: -4.0..-2.1) with Door at Z = -3.60..-2.58 (swings East away from North vanity!)
  addWall(group, colliders, -3.6, -4.0, -3.6, -3.6, T_INT, 0, WALL_H, mats.plasterWall);
  addWall(group, colliders, -3.6, -3.6, -3.6, -2.58, T_INT, 2.35, WALL_H, mats.plasterWall, false);
  addWall(group, colliders, -3.6, -2.58, -3.6, -2.1, T_INT, 0, WALL_H, mats.plasterWall);

  // Bedroom 3 South Wall (Z = -4.0, X: -8.2..-1.6) with Widened Door at X = -3.42..-2.22 (1.20m wide, clear of wardrobe!)
  addWall(group, colliders, -8.2, -4.0, -3.42, -4.0, T_INT, 0, WALL_H, mats.plasterWall);
  addWall(group, colliders, -3.42, -4.0, -2.22, -4.0, T_INT, 2.35, WALL_H, mats.plasterWall, false);
  addWall(group, colliders, -2.22, -4.0, -1.6, -4.0, T_INT, 0, WALL_H, mats.plasterWall);

  // Bedroom 3 East Wall separating from Kitchen (X = -1.6, Z: -8.2..-4.0)
  addWall(group, colliders, -1.6, -8.2, -1.6, -4.0, T_INT, 0, WALL_H, mats.plasterWall);

  // Kitchen East Structural Column / Wall separating Kitchen from Dining (X = +2.6, Z: -8.2..-4.6)
  // South kitchen nib & hallway/living divider walls REMOVED for full open-concept flow per new floorplan!
  addWall(group, colliders, 2.6, -8.2, 2.6, -4.6, 0.36, 0, WALL_H, mats.plasterWall);

  activeBaseboardMat = null;

  // =========================================================================
  // 5. WARM FLUTED WOOD ARCHITECTURAL FEATURE WALLS (Signature Detail!)
  // =========================================================================
  // Living Room East TV Fluted Oak Wall (X = +8.05, Z: -0.1..+2.9)
  for (let i = 0; i < 20; i++) {
    const flute = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.95, 0.08), mats.walnutWood);
    flute.position.set(8.05, 1.5, 0.0 + i * 0.145);
    group.add(flute);
  }
  // Dining Room North TV Alcove Fluted Wood Feature Wall (Z = -8.04, X: +3.8..+6.8)
  for (let i = 0; i < 20; i++) {
    const flute = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.95, 0.05), mats.walnutWood);
    flute.position.set(3.9 + i * 0.145, 1.5, -8.04);
    group.add(flute);
  }
  // Master Bath North Vanity Fluted Accent Wall (Z = +2.54, X: -7.2..-5.8)
  for (let i = 0; i < 10; i++) {
    const flute = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.05), mats.walnutWood);
    flute.position.set(-7.1 + i * 0.14, 1.45, 2.54);
    group.add(flute);
  }

  // =========================================================================
  // 6. INTERACTIVE HINGED INTERIOR DOORS (5 Private Room Doors — Living Entry is Open!)
  // =========================================================================

  // 2. Master Bedroom Door (Hallway -> Master Bedroom, widened to 1.22m!)
  createHingedDoor({
    id: 'master_bedroom_door',
    label: 'cửa phòng ngủ Master',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-0.1, 0, 2.4),
    width: 1.22,
    height: 2.34,
    baseRotY: Math.PI,
    openAngleDelta: Math.PI * 0.48,
    colliderBounds: { minX: -1.32, maxX: -0.1, minZ: 2.28, maxZ: 2.52 },
  });

  // 3. Master Attached Bathroom Door (Master Bedroom -> Master Bath: swings EAST into Master Bedroom, 100% away from North vanity!)
  createHingedDoor({
    id: 'master_bath_door',
    label: 'cửa phòng tắm Master',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-4.8, 0, 4.32),
    width: 1.02,
    height: 2.34,
    baseRotY: Math.PI / 2,
    openAngleDelta: -Math.PI * 0.48,
    colliderBounds: { minX: -4.92, maxX: -4.68, minZ: 3.3, maxZ: 4.32 },
  });

  // 4. Bedroom 2 Door (Vestibule -> Bedroom 2, widened to 1.20m & clear of wardrobe!)
  createHingedDoor({
    id: 'bedroom_2_door',
    label: 'cửa phòng ngủ 2',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-2.02, 0, -2.1),
    width: 1.2,
    height: 2.34,
    baseRotY: Math.PI,
    openAngleDelta: Math.PI * 0.48,
    colliderBounds: { minX: -3.22, maxX: -2.02, minZ: -2.22, maxZ: -1.98 },
  });

  // 5. Bedroom 3 Door (Vestibule -> Bedroom 3, widened to 1.20m & clear of wardrobe!)
  createHingedDoor({
    id: 'bedroom_3_door',
    label: 'cửa phòng ngủ 3',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-3.42, 0, -4.0),
    width: 1.2,
    height: 2.34,
    baseRotY: 0,
    openAngleDelta: Math.PI * 0.48,
    colliderBounds: { minX: -3.42, maxX: -2.22, minZ: -4.12, maxZ: -3.88 },
  });

  // 6. Attached Bath 3 Door (Vestibule -> Bath 3: swings EAST into Vestibule, 100% away from North vanity!)
  createHingedDoor({
    id: 'bath_3_door',
    label: 'cửa phòng tắm 3',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-3.6, 0, -2.58),
    width: 1.02,
    height: 2.34,
    baseRotY: Math.PI / 2,
    openAngleDelta: -Math.PI * 0.48,
    colliderBounds: { minX: -3.72, maxX: -3.48, minZ: -3.6, maxZ: -2.58 },
  });

  // =========================================================================
  // 7. COFFERED GYPSUM CEILING + HIDDEN COVE LED STRIPS + WHITE-BEZEL EYE DOWNLIGHTS
  // =========================================================================
  const mainCeiling = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.14, 16.8), mats.ceilingWhite);
  mainCeiling.position.set(0, WALL_H + 0.07, 0.1);
  mainCeiling.receiveShadow = true;
  ceilingGroup.add(mainCeiling);

  // Recessed Indirect Warm-White Cove LED Strip Material (đèn dải LED chìm ngầm trần thạch cao)
  const coveLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffd78a,
    emissiveIntensity: 2.5,
    roughness: 0.2,
  });

  // Soft indirect warm-golden ceiling light wash spilling out from the hidden LED cove troughs
  const coveWashMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9e,
    transparent: true,
    opacity: 0.042,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  // Helper to build a dropped gypsum ceiling perimeter soffit with recessed hidden LED cove strips!
  const addGypsumCoffer = (x1: number, z1: number, x2: number, z2: number, border = 0.55) => {
    const w = x2 - x1;
    const d = z2 - z1;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const dropH = 0.16;
    const soffitY = WALL_H - dropH / 2;

    // 4 gypsum perimeter soffit beams dropping down 16cm to create the recessed ceiling coffer
    const northBeam = new THREE.Mesh(new THREE.BoxGeometry(w, dropH, border), mats.ceilingWhite);
    northBeam.position.set(cx, soffitY, z1 + border / 2);
    const southBeam = new THREE.Mesh(new THREE.BoxGeometry(w, dropH, border), mats.ceilingWhite);
    southBeam.position.set(cx, soffitY, z2 - border / 2);
    const westBeam = new THREE.Mesh(new THREE.BoxGeometry(border, dropH, Math.max(0.2, d - border * 2)), mats.ceilingWhite);
    westBeam.position.set(x1 + border / 2, soffitY, cz);
    const eastBeam = new THREE.Mesh(new THREE.BoxGeometry(border, dropH, Math.max(0.2, d - border * 2)), mats.ceilingWhite);
    eastBeam.position.set(x2 - border / 2, soffitY, cz);
    ceilingGroup.add(northBeam, southBeam, westBeam, eastBeam);

    // Hidden LED cove light strips tucked along the recessed inner trough edge!
    const innerW = Math.max(0.3, w - border * 2 + 0.08);
    const innerD = Math.max(0.3, d - border * 2 + 0.08);
    const ledY = WALL_H - dropH + 0.045;
    const ledN = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.025, 0.03), coveLedMat);
    ledN.position.set(cx, ledY, z1 + border + 0.01);
    const ledS = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.025, 0.03), coveLedMat);
    ledS.position.set(cx, ledY, z2 - border - 0.01);
    const ledW = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, innerD), coveLedMat);
    ledW.position.set(x1 + border + 0.01, ledY, cz);
    const ledE = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, innerD), coveLedMat);
    ledE.position.set(x2 - border - 0.01, ledY, cz);
    ceilingGroup.add(ledN, ledS, ledW, ledE);

    // Faint diffused warm ceiling glow band feathering inward from each hidden LED trough
    const washY = WALL_H - 0.015;
    const washSpread = 0.34;
    const washN = new THREE.Mesh(new THREE.PlaneGeometry(innerW, washSpread), coveWashMat);
    washN.rotation.x = Math.PI / 2;
    washN.position.set(cx, washY, z1 + border + washSpread * 0.45);
    const washS = new THREE.Mesh(new THREE.PlaneGeometry(innerW, washSpread), coveWashMat);
    washS.rotation.x = Math.PI / 2;
    washS.position.set(cx, washY, z2 - border - washSpread * 0.45);
    const washW = new THREE.Mesh(new THREE.PlaneGeometry(washSpread, innerD), coveWashMat);
    washW.rotation.x = Math.PI / 2;
    washW.position.set(x1 + border + washSpread * 0.45, washY, cz);
    const washE = new THREE.Mesh(new THREE.PlaneGeometry(washSpread, innerD), coveWashMat);
    washE.rotation.x = Math.PI / 2;
    washE.position.set(x2 - border - washSpread * 0.45, washY, cz);
    [washN, washS, washW, washE].forEach((m) => {
      m.userData.noShadow = true;
      ceilingGroup.add(m);
    });
  };

  // Recessed Gypsum Coffers with hidden LED coves in every primary zone!
  addGypsumCoffer(0.8, -1.8, 8.0, 8.2, 0.62); // Unified Grand Living Room + Entry Foyer Coffer
  addGypsumCoffer(2.8, -8.0, 8.0, -2.0, 0.52); // Dining Room Coffer
  addGypsumCoffer(-1.5, -8.0, 2.4, -4.2, 0.45); // Kitchen Coffer
  addGypsumCoffer(-4.7, 2.5, 0.5, 8.2, 0.52); // Master Bedroom Coffer
  addGypsumCoffer(-8.0, -2.0, -1.5, 2.3, 0.48); // Bedroom 2 Coffer
  addGypsumCoffer(-8.0, -8.0, -1.7, -4.1, 0.48); // Bedroom 3 Coffer

  // Neat Symmetrical Rows of White-Bezel Recessed Eye Downlights (hàng đèn mắt trâu viền trắng!)
  const whiteBezelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.35,
    metalness: 0.05,
  });
  const downlightLensMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e8,
    emissive: 0xffe2a8,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const eyeDownlightPositions: [number, number, number][] = [
    // Living Room Perimeter Soffit Rows (left & right rows flanking the central crystal chandelier)
    [0.72, -0.8, WALL_H - 0.165],
    [0.72, 1.4, WALL_H - 0.165],
    [0.72, 3.6, WALL_H - 0.165],
    [7.68, -0.8, WALL_H - 0.165],
    [7.68, 1.4, WALL_H - 0.165],
    [7.68, 3.6, WALL_H - 0.165],
    [2.8, 4.68, WALL_H - 0.165],
    [4.6, 4.68, WALL_H - 0.165],
    [6.4, 4.68, WALL_H - 0.165],
    // Dining Room Twin Symmetrical Rows
    [3.12, -3.2, WALL_H - 0.165],
    [3.12, -5.0, WALL_H - 0.165],
    [3.12, -6.8, WALL_H - 0.165],
    [7.68, -3.2, WALL_H - 0.165],
    [7.68, -5.0, WALL_H - 0.165],
    [7.68, -6.8, WALL_H - 0.165],
    // Kitchen Linear Task Row
    [-0.5, -7.72, WALL_H - 0.165],
    [0.5, -7.72, WALL_H - 0.165],
    [1.5, -7.72, WALL_H - 0.165],
    [0.45, -5.8, WALL_H - 0.01],
    // Central Hallway Linear Row
    [-0.4, -2.5, WALL_H - 0.01],
    [-0.4, -0.5, WALL_H - 0.01],
    [-0.4, 1.5, WALL_H - 0.01],
    // Master Bedroom Soffit Row
    [-4.4, 4.0, WALL_H - 0.165],
    [-4.4, 6.5, WALL_H - 0.165],
    [0.2, 4.0, WALL_H - 0.165],
    [0.2, 6.5, WALL_H - 0.165],
    // Bedroom 2 & Bedroom 3 Rows
    [-6.2, -1.75, WALL_H - 0.165],
    [-3.6, -1.75, WALL_H - 0.165],
    [-6.2, 2.0, WALL_H - 0.165],
    [-3.6, 2.0, WALL_H - 0.165],
    [-6.2, -7.75, WALL_H - 0.165],
    [-3.6, -7.75, WALL_H - 0.165],
    [-6.2, -4.35, WALL_H - 0.165],
    [-3.6, -4.35, WALL_H - 0.165],
  ];
  const bezelGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.018, 16);
  const chromeRingGeo = new THREE.TorusGeometry(0.064, 0.008, 6, 16);
  const lensGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.022, 14);
  // Subtle Fresnel-feathered downward volumetric light shafts (kept safely above eye height!) & soft ceiling halos
  const beamH = 1.12;
  const downlightBeamGeo = new THREE.CylinderGeometry(0.058, 0.44, beamH, 16, 1, true);
  const downlightBeamMat = mats.createVolumetricBeamMat(0xffe6b2, 0.032);
  const downlightHaloGeo = new THREE.PlaneGeometry(0.42, 0.42);
  const downlightHaloMat = new THREE.MeshBasicMaterial({
    map: mats.lightHaloTex,
    color: 0xffe4ad,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });

  eyeDownlightPositions.forEach(([lx, lz, ly]) => {
    const bezel = new THREE.Mesh(bezelGeo, whiteBezelMat);
    bezel.position.set(lx, ly, lz);
    const chromeInner = new THREE.Mesh(chromeRingGeo, mats.chrome);
    chromeInner.rotation.x = Math.PI / 2;
    chromeInner.position.set(lx, ly - 0.008, lz);
    const lens = new THREE.Mesh(lensGeo, downlightLensMat);
    lens.position.set(lx, ly - 0.004, lz);

    const halo = new THREE.Mesh(downlightHaloGeo, downlightHaloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(lx, ly - 0.018, lz);
    halo.userData.noShadow = true;

    const beam = new THREE.Mesh(downlightBeamGeo, downlightBeamMat);
    beam.position.set(lx, ly - 0.015 - beamH / 2, lz);
    beam.userData.noShadow = true;

    ceilingGroup.add(bezel, chromeInner, lens, halo, beam);
  });

  // Prevent ceiling fixtures, bezels, and slab from casting dark halo artifacts onto walls/floors
  ceilingGroup.traverse((o) => {
    o.userData.noCastShadow = true;
    o.castShadow = false;
  });

  // Floor 4 Corridor outside Main Entrance Door + Dark Misty Void outside all Curtained Windows!
  group.add(
    createNightGardenAndCityBackdrop(mats, {
      minX: -8.4,
      maxX: 8.2,
      minZ: -8.2,
      maxZ: 8.4,
      frontEntryMinX: 3.38,
      frontEntryMaxX: 5.52,
    }),
  );

  const setAllCurtains = (drawn: boolean) => {
    curtainRegistry.forEach((c) => c.setDrawn(drawn));
  };
  const areCurtainsDrawn = () => curtainRegistry.some((c) => c.isDrawn());

  return {
    group,
    ceilingGroup,
    colliders,
    interactables,
    animated,
    deckLights,
    deckStripMat,
    setDeckLights,
    isDeckLightsOn: () => deckLightsOn,
    setAllCurtains,
    areCurtainsDrawn,
  };
}
