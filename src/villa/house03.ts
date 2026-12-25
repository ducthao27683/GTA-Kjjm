import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ColliderBox, Interactable } from './types';
import {
  addWall,
  addWindow,
  AnimatedElement,
  ArchitectureBuildResult,
  createHingedDoor,
  CurtainRegistryEntry,
  setActiveBaseboardAndWall,
  WALL_H,
} from './architecture';
import { VillaAudio } from './audio';
import {
  createBarrelArmchair,
  createBathroomVanity,
  createBlueprintBed,
  createContactShadow,
  createDoubleKitchenSink,
  createFramedArt,
  createHollowKitchenCabinet,
  createNightstandWithLamp,
  createOrnamentalVase,
  createPottedPlant,
  createShowerBooth,
  createToilet,
  createWalkInWardrobe,
  FurnitureBuildResult,
  FurnitureCallbacks,
  mountUnderCabinetKitchenLedBar,
} from './furniture';
import { HoldableItem } from './holdables';
import {
  addHandleHitProxy,
  createCoffeeStation,
  createCulinaryAndDishStation,
  createInteractiveWasher,
  createPortableKettleAndTeaService,
  createTvMusicSystem,
  SinkDishWashController,
} from './interactiveSystems';
import { createNightGardenAndCityBackdrop } from './nightBackdrop';
import {
  createLuxuryLedMakeupVanity,
  createOrnateDarkWoodStandingMirror,
} from './apartmentMirrors';
import { drawTvFrame, getActiveTvMusicOverlay, MaterialLibrary } from './textures';

function rBox(w: number, h: number, d: number, r = 0.022, segs = 3): RoundedBoxGeometry {
  const safeR = Math.min(r, Math.min(w, h, d) * 0.45);
  return new RoundedBoxGeometry(w, h, d, segs, safeR);
}

/** Lush flowering exterior garden shrub lining House 03's perimeter lawn */
function createGardenShrub(
  x: number,
  z: number,
  scale: number,
  flowerColor: number | null,
  mats: MaterialLibrary,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.24, z);
  const foliageOffsets: [number, number, number, number][] = [
    [0, 0.34, 0, 0.38],
    [-0.22, 0.28, 0.16, 0.28],
    [0.24, 0.26, -0.14, 0.29],
    [0.14, 0.44, 0.12, 0.24],
    [-0.16, 0.42, -0.15, 0.25],
  ];
  foliageOffsets.forEach(([ox, oy, oz, rad], idx) => {
    const mat = idx % 2 === 0 ? mats.foliageDeep : mats.foliageBright;
    const lobe = new THREE.Mesh(new THREE.DodecahedronGeometry(rad * scale, 1), mat);
    lobe.position.set(ox * scale, oy * scale, oz * scale);
    lobe.scale.set(1.08, 0.86, 1.05);
    lobe.castShadow = true;
    lobe.receiveShadow = true;
    g.add(lobe);
  });
  if (flowerColor !== null) {
    const flMat = new THREE.MeshStandardMaterial({ color: flowerColor, roughness: 0.65 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dist = (0.24 + (i % 2) * 0.12) * scale;
      const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 7, 6), flMat);
      blossom.position.set(Math.cos(a) * dist, (0.36 + (i % 3) * 0.08) * scale, Math.sin(a) * dist);
      g.add(blossom);
    }
  }
  return g;
}

/** Architectural matte-black exterior up/down wall sconce */
function createExteriorSconce(
  x: number,
  y: number,
  z: number,
  rotY: number,
  mats: MaterialLibrary,
  glowMat: THREE.Material,
): THREE.Group {
  const s = new THREE.Group();
  s.position.set(x, y, z);
  s.rotation.y = rotY;
  const body = new THREE.Mesh(rBox(0.09, 0.24, 0.08, 0.012, 2), mats.matteBlackMetal);
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.014, 0.062), glowMat);
  topCap.position.y = 0.122;
  const botCap = topCap.clone();
  botCap.position.y = -0.122;
  s.add(body, topCap, botCap);
  return s;
}

/** Helper to place a detailed 3D potted plant cleanly at world (x, 0, z) */
function placePlant(
  parent: THREE.Object3D,
  mats: MaterialLibrary,
  x: number,
  z: number,
  scale: number,
  potStyle: 'ceramic' | 'terracotta' | 'wood',
  species: 'monstera' | 'palm' | 'ficus' | 'snake' | 'dracaena',
): void {
  const p = createPottedPlant(mats, scale, potStyle, species);
  p.position.set(x, 0, z);
  parent.add(p);
}

/**
 * HOUSE 03 — TERRACOTTA MODERN GARDEN VILLA
 * 1:1 Architectural & Interior Implementation of the user's House 03 floorplan:
 * - Footprint: X -6.8..+6.8 (13.6m), Z -8.8..+8.8 (17.6m)
 * - Surrounded by lush green lawn, East & South garden stepping stone pavers,
 *   flowering shrubs, cypress trees, and warm exterior facade sconces.
 * - Warm terracotta tiled corridor, foyer, walk-in closet, kitchen, dining & living.
 * - 4 dark-wood bedrooms with striped charcoal-cream rugs, charcoal bedding,
 *   glossy black & 24K gold wardrobes, and monochrome architectural artwork.
 * - Full West bathroom with wall-to-wall rain shower, cistern toilet & recessed sink.
 * - Modern matte-charcoal & white Carrara kitchen with tucked-in double-door fridge,
 *   5s spinning microwave roaster, 5s oven drumsticks baker, boiling kettle,
 *   recessed stainless sink under East window, and white marble island + 3 bar stools.
 */
export function buildHouse03Architecture(
  mats: MaterialLibrary,
  audio: VillaAudio,
): ArchitectureBuildResult {
  const group = new THREE.Group();
  const ceilingGroup = new THREE.Group();
  group.add(ceilingGroup);

  const colliders: ColliderBox[] = [];
  const interactables: Interactable[] = [];
  const animated: AnimatedElement[] = [];
  const curtainRegistry: CurtainRegistryEntry[] = [];

  const wallMat = mats.plasterWall;
  setActiveBaseboardAndWall(mats.walnutDark, mats.plasterWall, wallMat);

  // =========================================================================
  // 1. 4TH-FLOOR APARTMENT PLINTH & CORRIDOR THRESHOLD BOUNDS (Zero Outdoor Bushes/Steps!)
  // =========================================================================
  const plinth = new THREE.Mesh(rBox(13.9, 0.24, 17.9, 0.02, 2), mats.stonePaver);
  plinth.position.set(0, -0.13, 0);
  plinth.receiveShadow = true;
  group.add(plinth);

  const deckStripMat = new THREE.MeshStandardMaterial({
    color: '#fff4dc',
    emissive: '#ffcf7d',
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const deckLights: THREE.PointLight[] = [];
  let deckLightsOn = true;

  // Invisible boundary colliders framing the main apartment entrance alcove leading to Floor 4 Corridor
  colliders.push(
    { id: 'h3_bound_south', minX: -7.5, maxX: 7.5, minZ: 10.9, maxZ: 11.5, active: true },
    { id: 'h3_bound_west_front', minX: -7.35, maxX: -0.68, minZ: 8.85, maxZ: 11.1, active: true },
    { id: 'h3_bound_east_front', minX: 1.18, maxX: 7.35, minZ: 8.85, maxZ: 11.1, active: true },
  );

  // =========================================================================
  // 2. NON-OVERLAPPING FLOOR ZONES (Terracotta Common + Dark Wood Bedrooms + Marble Bath)
  // =========================================================================
  const addFloor = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    mat: THREE.Material,
    y = 0.002,
  ) => {
    const w = x2 - x1;
    const d = z2 - z1;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    mesh.receiveShadow = true;
    mesh.userData.noCastShadow = true;
    group.add(mesh);
  };

  // Matte patterned wood parquet floor across Central Corridor, North Closet, Kitchen, Dining & Living (zero glare!)
  addFloor(-1.4, -8.8, 0.9, 8.8, mats.patternedWoodFloor);
  addFloor(0.9, -4.2, 6.8, 8.8, mats.patternedWoodFloor);

  // All 4 Bedrooms: Dark Espresso-Walnut Hardwood Flooring
  addFloor(-6.8, 3.2, -1.4, 8.8, mats.darkBedroomWood); // Bedroom 1 (SW)
  addFloor(-6.8, -4.2, -1.4, 0.4, mats.darkBedroomWood); // Bedroom 2 (Mid-West)
  addFloor(-6.8, -8.8, -1.4, -4.2, mats.darkBedroomWood); // Bedroom 3 (NW)
  addFloor(0.9, -8.8, 6.8, -4.2, mats.darkBedroomWood); // Bedroom 4 (NE)

  // Bathroom (Mid-West): Light Grey Stone / Travertine Tile
  addFloor(-6.8, 0.4, -1.4, 3.2, mats.travertineTile);

  // =========================================================================
  // 3. EXTERIOR & INTERIOR WALLS WITH WINDOWS, CURTAINS & WIDE DOORWAYS
  // =========================================================================
  const W_EXT = 0.24;
  const W_INT = 0.16;

  const addSeg = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    thickness: number,
    yBot = 0,
    yTop = WALL_H,
    regCol = true,
  ) => {
    addWall(group, colliders, x1, z1, x2, z2, thickness, yBot, yTop, wallMat, regCol);
  };

  const addWallWithWindow = (opts: {
    x1: number;
    z1: number;
    x2: number;
    z2: number;
    thickness: number;
    sillY?: number;
    headY?: number;
    mullions?: number;
    curtain?: {
      id: string;
      label: string;
      interiorSide: 1 | -1;
      fullFloorDrop?: boolean;
    };
  }) => {
    const sillY = opts.sillY ?? 0.78;
    const headY = opts.headY ?? 2.55;
    addSeg(opts.x1, opts.z1, opts.x2, opts.z2, opts.thickness, 0, sillY, true);
    addSeg(opts.x1, opts.z1, opts.x2, opts.z2, opts.thickness, headY, WALL_H, false);
    addWindow(
      group,
      opts.x1,
      opts.z1,
      opts.x2,
      opts.z2,
      sillY,
      headY,
      mats,
      opts.mullions ?? 2,
      opts.curtain
        ? {
            id: opts.curtain.id,
            label: opts.curtain.label,
            interiorSide: opts.curtain.interiorSide,
            fullFloorDrop: opts.curtain.fullFloorDrop,
            interactables,
            animated,
            audio,
            registry: curtainRegistry,
          }
        : undefined,
    );
  };

  // --- SOUTH EXTERIOR WALL (Z = +8.8) ---
  addSeg(-6.8, 8.8, -5.2, 8.8, W_EXT);
  addWallWithWindow({
    x1: -5.2,
    z1: 8.8,
    x2: -3.1,
    z2: 8.8,
    thickness: W_EXT,
    sillY: 0.72,
    headY: 2.55,
    mullions: 2,
    curtain: { id: 'h3_win_bed1_s', label: 'rèm phòng ngủ 1', interiorSide: 1, fullFloorDrop: true },
  });
  addSeg(-3.1, 8.8, -1.45, 8.8, W_EXT);

  // Decorative Vertical Dark-Wood Slatted Foyer Feature Wall beside Main Door (backed cleanly by solid wall!)
  addSeg(-1.45, 8.8, -0.45, 8.8, W_EXT, 0, WALL_H, true);
  const slatCount = 9;
  for (let i = 0; i < slatCount; i++) {
    const sx = -1.4 + (i / (slatCount - 1)) * 0.9;
    const slat = new THREE.Mesh(rBox(0.042, 2.64, 0.05, 0.008, 2), mats.walnutDark);
    slat.position.set(sx, 1.32, 8.66);
    slat.castShadow = true;
    slat.receiveShadow = true;
    group.add(slat);
  }

  // Wide Double-Leaf Luxury Main Entrance Door (X: -0.45..+0.95, width = 1.40m!)
  addSeg(-0.45, 8.8, 0.95, 8.8, W_EXT, 2.38, WALL_H, false);
  const mainFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.38, W_EXT + 0.04), mats.walnutDark);
  mainFrameL.position.set(-0.45, 1.19, 8.8);
  const mainFrameR = mainFrameL.clone();
  mainFrameR.position.x = 0.95;
  const mainFrameT = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, W_EXT + 0.04), mats.walnutDark);
  mainFrameT.position.set(0.25, 2.38, 8.8);
  group.add(mainFrameL, mainFrameR, mainFrameT);

  const mainLeafW = 0.67;
  const mainPivotL = new THREE.Group();
  mainPivotL.position.set(-0.42, 0, 8.8);
  const mainPivotR = new THREE.Group();
  mainPivotR.position.set(0.92, 0, 8.8);
  group.add(mainPivotL, mainPivotR);

  const buildMainLeaf = (pivot: THREE.Group, dir: number): THREE.Mesh[] => {
    const cx = dir * (mainLeafW / 2);
    const leaf = new THREE.Mesh(rBox(mainLeafW - 0.015, 2.34, 0.06, 0.01, 2), mats.walnutDark);
    leaf.position.set(cx, 1.17, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    const goldInlay = new THREE.Mesh(new THREE.BoxGeometry(mainLeafW - 0.14, 1.98, 0.068), mats.polishedGold);
    goldInlay.position.set(cx, 1.17, 0);
    const innerPanel = new THREE.Mesh(new THREE.BoxGeometry(mainLeafW - 0.18, 1.94, 0.072), mats.walnutDark);
    innerPanel.position.set(cx, 1.17, 0);
    const handleOut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 10), mats.polishedGold);
    handleOut.position.set(dir * (mainLeafW - 0.1), 1.12, 0.055);
    const handleIn = handleOut.clone();
    handleIn.position.z = -0.055;
    const handleProxy = addHandleHitProxy(pivot, dir * (mainLeafW - 0.1), 1.12, 0, 0.24, 0.72, 0.22);
    pivot.add(leaf, goldInlay, innerPanel, handleOut, handleIn);
    return [handleOut, handleIn, handleProxy];
  };
  buildMainLeaf(mainPivotL, 1);
  buildMainLeaf(mainPivotR, -1);
  // Hide main entrance door leaves once inside the apartment ("Khi đã vào phòng cần ẩn cửa chính đi")
  mainPivotL.visible = false;
  mainPivotR.visible = false;
  const mainDoorCol: ColliderBox = {
    id: 'h3_main_door_col',
    minX: -0.45,
    maxX: 0.95,
    minZ: 8.66,
    maxZ: 8.94,
    active: false,
  };
  colliders.push(mainDoorCol);

  // Living Room South wall & South Window (X: +2.6..+4.9)
  addSeg(0.95, 8.8, 2.6, 8.8, W_EXT);
  addWallWithWindow({
    x1: 2.6,
    z1: 8.8,
    x2: 4.9,
    z2: 8.8,
    thickness: W_EXT,
    sillY: 0.72,
    headY: 2.55,
    mullions: 2,
    curtain: { id: 'h3_win_living_s', label: 'rèm phòng khách', interiorSide: 1, fullFloorDrop: true },
  });
  addSeg(4.9, 8.8, 6.8, 8.8, W_EXT);

  // --- WEST EXTERIOR WALL (X = -6.8) ---
  addSeg(-6.8, -8.8, -6.8, -2.9, W_EXT);
  addWallWithWindow({
    x1: -6.8,
    z1: -2.9,
    x2: -6.8,
    z2: -1.0,
    thickness: W_EXT,
    sillY: 0.78,
    headY: 2.55,
    mullions: 2,
    curtain: { id: 'h3_win_bed2_w', label: 'rèm phòng ngủ 2', interiorSide: -1, fullFloorDrop: true },
  });
  addSeg(-6.8, -1.0, -6.8, 1.15, W_EXT);
  addWallWithWindow({
    x1: -6.8,
    z1: 1.15,
    x2: -6.8,
    z2: 2.45,
    thickness: W_EXT,
    sillY: 1.48,
    headY: 2.48,
    mullions: 2,
  });
  addSeg(-6.8, 2.45, -6.8, 8.8, W_EXT);

  // --- NORTH EXTERIOR WALL (Z = -8.8) ---
  addSeg(-6.8, -8.8, -4.85, -8.8, W_EXT);
  addWallWithWindow({
    x1: -4.85,
    z1: -8.8,
    x2: -2.55,
    z2: -8.8,
    thickness: W_EXT,
    sillY: 0.72,
    headY: 2.65,
    mullions: 2,
    curtain: { id: 'h3_win_bed3_n', label: 'rèm phòng ngủ 3', interiorSide: -1, fullFloorDrop: true },
  });
  addSeg(-2.55, -8.8, -0.75, -8.8, W_EXT);
  addWallWithWindow({
    x1: -0.75,
    z1: -8.8,
    x2: 0.15,
    z2: -8.8,
    thickness: W_EXT,
    sillY: 1.65,
    headY: 2.38,
    mullions: 1,
  });
  addSeg(0.15, -8.8, 2.25, -8.8, W_EXT);
  addWallWithWindow({
    x1: 2.25,
    z1: -8.8,
    x2: 4.75,
    z2: -8.8,
    thickness: W_EXT,
    sillY: 0.72,
    headY: 2.65,
    mullions: 2,
    curtain: { id: 'h3_win_bed4_n', label: 'rèm phòng ngủ 4', interiorSide: -1, fullFloorDrop: true },
  });
  addSeg(4.75, -8.8, 6.8, -8.8, W_EXT);

  // --- EAST EXTERIOR WALL (X = +6.8) ---
  addSeg(6.8, -8.8, 6.8, -3.05, W_EXT);
  addWallWithWindow({
    x1: 6.8,
    z1: -3.05,
    x2: 6.8,
    z2: -1.25,
    thickness: W_EXT,
    sillY: 1.05,
    headY: 2.48,
    mullions: 2,
  });
  addSeg(6.8, -1.25, 6.8, 8.8, W_EXT);

  // --- INTERIOR CORRIDOR WEST WALL (X = -1.4) + WIDE ROOM DOORS ---
  // Bed 3 section: solid -8.8..-5.45, Door -5.45..-4.35
  addSeg(-1.4, -8.8, -1.4, -5.45, W_INT);
  addSeg(-1.4, -5.45, -1.4, -4.35, W_INT, 2.24, WALL_H, false);
  createHingedDoor({
    id: 'h3_door_bed3',
    label: 'cửa phòng ngủ 3',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-1.4, 0, -5.43),
    width: 1.08,
    height: 2.22,
    baseRotY: -Math.PI / 2,
    openAngleDelta: -Math.PI * 0.54,
    colliderBounds: { minX: -1.5, maxX: -1.3, minZ: -5.45, maxZ: -4.35 },
  });

  // Bed 2 section: solid -4.35..-0.85, Door -0.85..+0.25
  addSeg(-1.4, -4.35, -1.4, -0.85, W_INT);
  addSeg(-1.4, -0.85, -1.4, 0.25, W_INT, 2.24, WALL_H, false);
  createHingedDoor({
    id: 'h3_door_bed2',
    label: 'cửa phòng ngủ 2',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-1.4, 0, 0.23),
    width: 1.08,
    height: 2.22,
    baseRotY: Math.PI / 2,
    openAngleDelta: Math.PI * 0.54,
    colliderBounds: { minX: -1.5, maxX: -1.3, minZ: -0.85, maxZ: 0.25 },
  });

  // Bathroom section: solid +0.25..+1.35, OUTWARD-swinging Door +1.35..+2.35 (zero interference with vanity!)
  addSeg(-1.4, 0.25, -1.4, 1.35, W_INT);
  addSeg(-1.4, 1.35, -1.4, 2.35, W_INT, 2.24, WALL_H, false);
  createHingedDoor({
    id: 'h3_door_bath',
    label: 'cửa phòng tắm',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-1.4, 0, 2.33),
    width: 0.98,
    height: 2.22,
    baseRotY: Math.PI / 2,
    openAngleDelta: -Math.PI * 0.56,
    colliderBounds: { minX: -1.5, maxX: -1.3, minZ: 1.35, maxZ: 2.35 },
  });

  // Bed 1 section: solid +2.35..+3.45, Door +3.45..+4.55, solid +4.55..+8.8
  addSeg(-1.4, 2.35, -1.4, 3.45, W_INT);
  addSeg(-1.4, 3.45, -1.4, 4.55, W_INT, 2.24, WALL_H, false);
  createHingedDoor({
    id: 'h3_door_bed1',
    label: 'cửa phòng ngủ 1',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-1.4, 0, 3.47),
    width: 1.08,
    height: 2.22,
    baseRotY: -Math.PI / 2,
    openAngleDelta: -Math.PI * 0.54,
    colliderBounds: { minX: -1.5, maxX: -1.3, minZ: 3.45, maxZ: 4.55 },
  });
  addSeg(-1.4, 4.55, -1.4, 8.8, W_INT);

  // --- INTERIOR CORRIDOR EAST WALL (X = +0.9) ---
  addSeg(0.9, -8.8, 0.9, -5.45, W_INT);
  addSeg(0.9, -5.45, 0.9, -4.35, W_INT, 2.24, WALL_H, false);
  createHingedDoor({
    id: 'h3_door_bed4',
    label: 'cửa phòng ngủ 4',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(0.9, 0, -5.43),
    width: 1.08,
    height: 2.22,
    baseRotY: -Math.PI / 2,
    openAngleDelta: Math.PI * 0.54,
    colliderBounds: { minX: 0.8, maxX: 1.0, minZ: -5.45, maxZ: -4.35 },
  });
  addSeg(0.9, -4.35, 0.9, -2.85, W_INT);

  // --- HORIZONTAL ROOM DIVIDERS ---
  addSeg(-6.8, -4.2, -1.4, -4.2, W_INT); // Bed 3 / Bed 2
  addSeg(-6.8, 0.4, -1.4, 0.4, W_INT); // Bed 2 / Bath
  addSeg(-6.8, 3.2, -1.4, 3.2, W_INT); // Bath / Bed 1
  addSeg(0.9, -4.2, 6.8, -4.2, W_INT); // Bed 4 / Kitchen

  // Walk-In Closet South Partition with Exact-Fit Hinged Door (25cm clear of Bed 3 wall & TV, zero gap!)
  addSeg(-1.4, -5.4, -1.15, -5.4, W_INT);
  addSeg(-1.15, -5.4, -0.05, -5.4, W_INT, 2.24, WALL_H, false);
  addSeg(-0.05, -5.4, 0.9, -5.4, W_INT);
  createHingedDoor({
    id: 'h3_door_closet',
    label: 'cửa phòng thay đồ',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-1.15, 0, -5.4),
    width: 1.1,
    height: 2.22,
    baseRotY: 0,
    openAngleDelta: Math.PI * 0.48,
    colliderBounds: { minX: -1.15, maxX: -0.05, minZ: -5.5, maxZ: -5.3 },
  });
  group.add(createExteriorSconce(0.42, 1.78, -5.3, 0, mats, deckStripMat));

  // Crisp flat white architectural parapet coping framing exterior walls
  const addCoping = (cx: number, cz: number, w: number, d: number) => {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), mats.ceilingWhite);
    cap.position.set(cx, WALL_H + 0.04, cz);
    group.add(cap);
  };
  addCoping(0, -8.8, 13.92, 0.3);
  addCoping(0, 8.8, 13.92, 0.3);
  addCoping(-6.8, 0, 0.3, 17.84);
  addCoping(6.8, 0, 0.3, 17.84);

  // =========================================================================
  // 4. RECESSED GYPSUM CEILING & LED COFFER CHANNELS
  // =========================================================================
  const mainCeiling = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 17.6), mats.ceilingWhite);
  mainCeiling.rotation.x = Math.PI / 2;
  mainCeiling.position.set(0, WALL_H, 0);
  ceilingGroup.add(mainCeiling);

  const ledCoveMat = new THREE.MeshStandardMaterial({
    color: '#fff6e4',
    emissive: '#ffd796',
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });
  const addCove = (cx: number, cz: number, w: number, d: number) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), mats.ceilingWhite);
    frame.position.set(cx, WALL_H - 0.045, cz);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.025, d + 0.06), ledCoveMat);
    strip.position.set(cx, WALL_H - 0.075, cz);
    ceilingGroup.add(frame, strip);
  };
  addCove(3.85, 6.2, 3.6, 3.2);
  addCove(3.85, 1.85, 3.2, 2.0);
  addCove(3.85, -1.6, 3.2, 2.2);
  addCove(-0.25, 1.8, 1.25, 8.4);
  addCove(-4.1, 6.0, 3.0, 3.0);
  addCove(-4.1, -1.9, 3.0, 2.6);
  addCove(-4.1, -6.5, 3.0, 2.6);
  addCove(3.85, -6.5, 3.0, 2.6);

  // Completely eliminate dark ceiling shadow rings by flagging all ceiling meshes noCastShadow & receiveShadow=false
  ceilingGroup.traverse((o) => {
    o.userData.noCastShadow = true;
    o.castShadow = false;
    o.receiveShadow = false;
  });

  // Floor 4 Corridor outside Main Entrance Door + Dark Misty Void outside all Curtained Windows!
  group.add(
    createNightGardenAndCityBackdrop(mats, {
      minX: -6.8,
      maxX: 6.8,
      minZ: -8.8,
      maxZ: 8.8,
      frontEntryMinX: -0.56,
      frontEntryMaxX: 1.06,
    }),
  );

  setActiveBaseboardAndWall(null, null, null);

  return {
    group,
    ceilingGroup,
    colliders,
    interactables,
    animated,
    deckLights,
    deckStripMat,
    setDeckLights: (on) => {
      deckLightsOn = on;
      deckLights.forEach((l) => {
        l.intensity = on ? 1.4 : 0;
      });
      deckStripMat.emissiveIntensity = on ? 1.8 : 0.05;
    },
    isDeckLightsOn: () => deckLightsOn,
    setAllCurtains: (drawn) => {
      curtainRegistry.forEach((c) => c.setDrawn(drawn));
    },
    areCurtainsDrawn: () => curtainRegistry.some((c) => c.isDrawn()),
  };
}

export function buildHouse03Furniture(
  mats: MaterialLibrary,
  audio: VillaAudio,
  callbacks: FurnitureCallbacks,
  isSoftwareGl: boolean,
): FurnitureBuildResult {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const interactables: Interactable[] = [];
  const animated: AnimatedElement[] = [];
  const interiorLights: THREE.PointLight[] = [];
  const lightRegistry: { set: (on: boolean) => void; isOn: () => boolean }[] = [];

  // Shared House 03 Smart TV Texture (Nordic Architecture / Rainy Loft / Metropolis Night)
  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 512;
  tvCanvas.height = 288;
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.colorSpace = THREE.SRGBColorSpace;
  let livingTvOn = true;
  let tvChannel = 0;
  drawTvFrame(tvCanvas, tvTex, true, 0, 0, 'house_03');
  const tvScreenMat = new THREE.MeshStandardMaterial({
    map: tvTex,
    emissiveMap: tvTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.9,
    roughness: 0.14,
  });
  let lastTvDraw = -1;
  animated.push({
    update: (_dt, elapsed) => {
      const musicActive = getActiveTvMusicOverlay() !== null;
      tvScreenMat.emissiveIntensity = livingTvOn || musicActive ? 0.9 : 0.04;
      if (!livingTvOn && !musicActive) return;
      if (elapsed - lastTvDraw > (musicActive ? 0.08 : 0.25)) {
        lastTvDraw = elapsed;
        drawTvFrame(tvCanvas, tvTex, livingTvOn, tvChannel, elapsed, 'house_03');
      }
    },
  });
  const toggleLivingTv = () => {
    if (!livingTvOn) {
      livingTvOn = true;
      tvScreenMat.emissiveIntensity = 0.9;
      audio.playApplianceChime(true);
      callbacks.onToast('Đã bật Smart TV (Kênh Kiến trúc Bắc Âu)');
    } else if (tvChannel < 2) {
      tvChannel++;
      audio.playSwitch(true);
      const names = ['Kiến trúc Bắc Âu', 'Mưa đêm Loft', 'Thành phố đêm'];
      callbacks.onToast(`Smart TV: Chuyển sang kênh ${names[tvChannel]}`);
    } else {
      livingTvOn = false;
      tvChannel = 0;
      tvScreenMat.emissiveIntensity = getActiveTvMusicOverlay() !== null ? 0.9 : 0.04;
      audio.playApplianceChime(false);
      callbacks.onToast('Đã tắt Smart TV');
    }
    drawTvFrame(tvCanvas, tvTex, livingTvOn, tvChannel, performance.now() / 1000, 'house_03');
  };

  // =========================================================================
  // 1. LIVING ROOM (SE: X +0.9..+6.8, Z +3.5..+8.8)
  // =========================================================================
  const livingRug = new THREE.Mesh(rBox(4.35, 0.016, 4.15, 0.008, 2), mats.rugCharcoalStriped);
  livingRug.position.set(3.85, 0.009, 6.25);
  livingRug.receiveShadow = true;
  livingRug.userData.noCastShadow = true;
  group.add(livingRug);

  // Charcoal Velvet L-Sectional Sofa — oriented so backrest is on West/North
  // and seated viewers face EAST directly toward the White Marble Coffee Table & 75" East-Wall TV!
  const sofa = new THREE.Group();
  const sPlinthMain = new THREE.Mesh(rBox(0.96, 0.15, 3.15, 0.02, 2), mats.matteBlackMetal);
  sPlinthMain.position.set(2.35, 0.1, 6.08);
  const sPlinthChaise = new THREE.Mesh(rBox(1.95, 0.15, 0.96, 0.02, 2), mats.matteBlackMetal);
  sPlinthChaise.position.set(3.72, 0.1, 4.62);
  const sBackWest = new THREE.Mesh(rBox(0.26, 0.68, 3.15, 0.06, 3), mats.velvetCharcoal);
  sBackWest.position.set(2.0, 0.56, 6.08);
  const sBackNorth = new THREE.Mesh(rBox(2.25, 0.68, 0.26, 0.06, 3), mats.velvetCharcoal);
  sBackNorth.position.set(3.58, 0.56, 4.26);
  const sArmSouth = new THREE.Mesh(rBox(0.96, 0.44, 0.2, 0.05, 3), mats.velvetCharcoal);
  sArmSouth.position.set(2.35, 0.44, 7.56);
  const sSeatMain = new THREE.Mesh(rBox(0.74, 0.24, 2.86, 0.055, 3), mats.velvetCharcoal);
  sSeatMain.position.set(2.46, 0.29, 6.08);
  const sSeatChaise = new THREE.Mesh(rBox(1.85, 0.24, 0.76, 0.055, 3), mats.velvetCharcoal);
  sSeatChaise.position.set(3.75, 0.29, 4.74);

  const pillowSpecs: [number, number, number, number, THREE.Material][] = [
    [2.24, 0.56, 5.15, 0.2, mats.linenCream],
    [2.24, 0.56, 6.15, -0.15, mats.glossyBlackWood],
    [2.24, 0.56, 7.05, 0.18, mats.linenCream],
    [3.65, 0.56, 4.5, 0.1, mats.linenCream],
    [4.28, 0.56, 4.5, -0.22, mats.glossyBlackWood],
  ];
  pillowSpecs.forEach(([px, py, pz, ry, pMat]) => {
    const pil = new THREE.Mesh(rBox(0.16, 0.34, 0.38, 0.048, 3), pMat);
    pil.position.set(px, py, pz);
    pil.rotation.y = ry;
    pil.castShadow = true;
    sofa.add(pil);
  });
  sofa.add(
    sPlinthMain,
    sPlinthChaise,
    sBackWest,
    sBackNorth,
    sArmSouth,
    sSeatMain,
    sSeatChaise,
    createContactShadow(mats, 3.05, 3.45, 0.022, 0.45),
  );
  group.add(sofa);
  colliders.push(
    { id: 'h3_sofa_main', minX: 1.84, maxX: 2.86, minZ: 4.46, maxZ: 7.7, active: true },
    { id: 'h3_sofa_chaise', minX: 2.75, maxX: 4.72, minZ: 4.12, maxZ: 5.15, active: true },
  );
  interactables.push({
    id: 'h3_living_sofa',
    name: 'Ghế sofa chữ L phòng khách',
    category: 'seat',
    hitMeshes: [sSeatMain, sSeatChaise, sBackWest, sBackNorth],
    maxDistance: 1.85,
    getVerb: () => 'Ngồi',
    getPrompt: () => 'Ngồi xuống sofa xem TV',
    interact: () => {
      callbacks.onEnterPosture({
        kind: 'sitting',
        label: 'Đang ngồi sofa phòng khách',
        targetPos: new THREE.Vector3(2.55, 1.05, 6.15),
        lookTarget: new THREE.Vector3(6.55, 1.28, 6.15),
        returnPos: new THREE.Vector3(3.25, 1.62, 6.15),
        returnYaw: -Math.PI / 2,
      });
    },
  });

  // White Carrara Marble & Matte-Black Steel Frame Coffee Table (4.35, 0, 6.15)
  const coffeeTable = new THREE.Group();
  coffeeTable.position.set(4.35, 0, 6.15);
  const ctTop = new THREE.Mesh(rBox(0.88, 0.045, 1.22, 0.012, 2), mats.carraraWhiteStone);
  ctTop.position.y = 0.43;
  const ctShelf = new THREE.Mesh(rBox(0.82, 0.025, 1.14, 0.008, 2), mats.matteBlackMetal);
  ctShelf.position.y = 0.14;
  [
    [-0.41, -0.57],
    [0.41, -0.57],
    [-0.41, 0.57],
    [0.41, 0.57],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.42, 0.028), mats.matteBlackMetal);
    leg.position.set(lx, 0.21, lz);
    coffeeTable.add(leg);
  });
  const ctVase = createOrnamentalVase(mats, 0.9);
  ctVase.position.set(-0.24, 0.452, -0.46);
  coffeeTable.add(ctTop, ctShelf, ctVase, createContactShadow(mats, 1.08, 1.42, 0.022, 0.42));
  group.add(coffeeTable);
  colliders.push({ id: 'h3_coffee_table', minX: 3.88, maxX: 4.82, minZ: 5.5, maxZ: 6.8, active: true });

  // Matching Modern Block Accent Armchair at South-West of Living Rug (3.15, 0, 7.82)
  group.add(
    createBarrelArmchair({
      id: 'h3_living_chair',
      label: 'ghế bành phòng khách',
      pos: new THREE.Vector3(3.15, 0, 7.82),
      rotY: Math.PI * 0.72,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.linenSand,
      style: 'modern_block',
    }),
  );

  // East-Wall Slatted Dark Wood Feature Backdrop + Floating Matte-Black TV Console + 75" Smart TV
  const tvWallBackdrop = new THREE.Group();
  tvWallBackdrop.position.set(6.62, 0, 6.15);
  for (let i = 0; i < 18; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.75, 0.075), mats.walnutDark);
    slat.position.set(0.02, 1.42, -1.32 + i * 0.155);
    tvWallBackdrop.add(slat);
  }
  const tvConsole = new THREE.Mesh(rBox(0.42, 0.36, 2.35, 0.015, 2), mats.glossyBlackWood);
  tvConsole.position.set(-0.22, 0.34, 0);
  const tvConsoleTrim = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.018, 2.36), mats.polishedGold);
  tvConsoleTrim.position.set(-0.22, 0.525, 0);
  const tvBezel = new THREE.Mesh(rBox(0.048, 1.02, 1.78, 0.012, 2), mats.matteBlackMetal);
  tvBezel.position.set(-0.04, 1.42, 0);
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.94), tvScreenMat);
  tvScreen.rotation.y = -Math.PI / 2;
  tvScreen.position.set(-0.068, 1.42, 0);
  tvWallBackdrop.add(tvConsole, tvConsoleTrim, tvBezel, tvScreen);
  group.add(tvWallBackdrop);
  colliders.push({ id: 'h3_tv_console', minX: 6.18, maxX: 6.72, minZ: 4.92, maxZ: 7.38, active: true });

  // Hi-Fi Disc Player with Blinking Rhythm LEDs + 2 Random Upright Rectangular Speakers on TV Console
  createTvMusicSystem({
    idPrefix: 'h3_tv_music',
    houseId: 'house_03',
    parent: tvWallBackdrop,
    playerPos: [-0.22, 0.534, 0],
    speakerLeftPos: [-0.22, 0.534, -0.9],
    speakerRightPos: [-0.22, 0.534, 0.9],
    rotY: -Math.PI / 2,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  interactables.push({
    id: 'h3_living_tv',
    name: 'Smart TV 75 inch',
    category: 'appliance',
    hitMeshes: [tvBezel, tvScreen],
    maxDistance: 1.9,
    getVerb: () => (livingTvOn ? 'Dùng' : 'Bật'),
    getPrompt: () => (livingTvOn ? 'Đổi kênh / Tắt Smart TV' : 'Bật Smart TV phòng khách'),
    interact: toggleLivingTv,
  });

  // Standing Matte-Black & Brass Floor Lamp between Dining & Living (6.12, 0, 4.18)
  const floorLamp = new THREE.Group();
  floorLamp.position.set(6.12, 0, 4.18);
  const flBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.035, 18), mats.matteBlackMetal);
  flBase.position.y = 0.018;
  const flPole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 1.56, 10), mats.matteBlackMetal);
  flPole.position.y = 0.8;
  const flShade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.24, 18, 1, true), mats.matteBlackMetal);
  flShade.position.y = 1.56;
  const flBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff4d8',
    emissive: '#ffcf7d',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const flBulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), flBulbMat);
  flBulb.position.y = 1.52;
  const flLight = new THREE.PointLight(0xffdca0, 1.55, 6.2, 2);
  flLight.position.y = 1.48;
  floorLamp.add(flBase, flPole, flShade, flBulb, flLight, createContactShadow(mats, 0.45, 0.45, 0.01, 0.4));
  group.add(floorLamp);
  interiorLights.push(flLight);
  let flOn = true;
  const setFlOn = (on: boolean) => {
    flOn = on;
    flLight.intensity = on ? 1.55 : 0;
    flBulbMat.emissiveIntensity = on ? 2.2 : 0.05;
  };
  lightRegistry.push({ set: setFlOn, isOn: () => flOn });
  interactables.push({
    id: 'h3_floor_lamp',
    name: 'Đèn cây phòng khách',
    category: 'light',
    hitMeshes: [flShade, flPole, flBulb],
    maxDistance: 1.7,
    getVerb: () => (flOn ? 'Tắt' : 'Bật'),
    getPrompt: () => (flOn ? 'Tắt đèn cây phòng khách' : 'Bật đèn cây phòng khách'),
    interact: () => {
      setFlOn(!flOn);
      audio.playSwitch(flOn);
    },
  });

  // Living Room & Foyer Diverse 3D Potted Plants (safely clear of all walls)
  placePlant(group, mats, 6.02, 8.02, 0.95, 'ceramic', 'monstera');
  placePlant(group, mats, 1.62, 8.05, 0.88, 'terracotta', 'dracaena');
  const foyerConsole = new THREE.Mesh(rBox(0.32, 0.72, 1.65, 0.014, 2), mats.glossyBlackWood);
  foyerConsole.position.set(-1.14, 0.36, 6.45);
  const foyerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.016, 1.66), mats.polishedGold);
  foyerTrim.position.set(-1.14, 0.725, 6.45);
  group.add(foyerConsole, foyerTrim);
  colliders.push({ id: 'h3_foyer_console', minX: -1.34, maxX: -0.94, minZ: 5.58, maxZ: 7.32, active: true });
  placePlant(group, mats, -0.90, 5.25, 0.72, 'ceramic', 'ficus');
  placePlant(group, mats, -0.90, 7.65, 0.72, 'wood', 'snake');

  // =========================================================================
  // 2. DINING ZONE (Mid-East: X +0.9..+6.8, Z +0.4..+3.5)
  // =========================================================================
  const diningTable = new THREE.Group();
  diningTable.position.set(3.95, 0, 1.85);
  const dtTop = new THREE.Mesh(rBox(2.05, 0.055, 1.05, 0.016, 2), mats.carraraWhiteStone);
  dtTop.position.y = 0.77;
  const dtRunner = new THREE.Mesh(rBox(1.82, 0.008, 0.28, 0.004, 2), mats.velvetCharcoal);
  dtRunner.position.y = 0.802;
  [
    [-0.86, -0.4],
    [0.86, -0.4],
    [-0.86, 0.4],
    [0.86, 0.4],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.75, 10), mats.matteBlackMetal);
    leg.position.set(lx, 0.375, lz);
    diningTable.add(leg);
  });

  [
    [-0.55, -0.32],
    [0.55, -0.32],
    [-0.55, 0.32],
    [0.55, 0.32],
    [-0.84, 0],
    [0.84, 0],
  ].forEach(([px, pz]) => {
    const charger = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.125, 0.008, 18), mats.matteBlackMetal);
    charger.position.set(px, 0.802, pz);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.012, 18), mats.ceramicWhite);
    plate.position.set(px, 0.812, pz);
    diningTable.add(charger, plate);
  });
  const diningVase = createOrnamentalVase(mats, 1.15);
  diningVase.position.set(0, 0.805, 0);
  diningTable.add(dtTop, dtRunner, diningVase, createContactShadow(mats, 2.3, 1.35, 0.014, 0.44));
  group.add(diningTable);
  colliders.push({ id: 'h3_dining_table', minX: 2.86, maxX: 5.04, minZ: 1.28, maxZ: 2.42, active: true });

  const chairSpots: [number, number, number, string][] = [
    [3.42, 1.02, 0, 'ghế ăn Bắc 1'],
    [4.48, 1.02, 0, 'ghế ăn Bắc 2'],
    [3.42, 2.68, Math.PI, 'ghế ăn Nam 1'],
    [4.48, 2.68, Math.PI, 'ghế ăn Nam 2'],
    [2.62, 1.85, Math.PI / 2, 'ghế ăn Tây'],
    [5.28, 1.85, -Math.PI / 2, 'ghế ăn Đông'],
  ];
  chairSpots.forEach(([cx, cz, ry, label], idx) => {
    const ch = new THREE.Group();
    ch.position.set(cx, 0, cz);
    ch.rotation.y = ry;
    const seat = new THREE.Mesh(rBox(0.46, 0.075, 0.46, 0.025, 3), mats.velvetCharcoal);
    seat.position.y = 0.46;
    const back = new THREE.Mesh(rBox(0.46, 0.42, 0.07, 0.025, 3), mats.velvetCharcoal);
    back.position.set(0, 0.69, -0.2);
    [
      [-0.19, -0.19],
      [0.19, -0.19],
      [-0.19, 0.19],
      [0.19, 0.19],
    ].forEach(([lx, lz]) => {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.45, 8), mats.matteBlackMetal);
      l.position.set(lx, 0.225, lz);
      ch.add(l);
    });
    ch.add(seat, back, createContactShadow(mats, 0.58, 0.58, 0.008, 0.34));
    group.add(ch);
    interactables.push({
      id: `h3_dining_chair_${idx}`,
      name: label,
      category: 'seat',
      hitMeshes: [seat, back],
      maxDistance: 1.7,
      getVerb: () => 'Ngồi',
      getPrompt: () => `Ngồi vào ${label}`,
      interact: () => {
        callbacks.onEnterPosture({
          kind: 'sitting',
          label: `Đang ngồi ${label}`,
          targetPos: new THREE.Vector3(cx, 1.15, cz),
          lookTarget: new THREE.Vector3(3.95, 0.92, 1.85),
          returnPos: new THREE.Vector3(
            cx - Math.sin(ry) * 0.55,
            1.62,
            cz - Math.cos(ry) * 0.55,
          ),
          returnYaw: ry + Math.PI,
        });
      },
    });
  });

  // Twin Monochrome Framed Artworks on East Dining Wall
  [1.25, 2.45].forEach((az, i) => {
    const art = createFramedArt(mats, i, 0.84, 1.02, false, 'house_03');
    art.rotation.y = -Math.PI / 2;
    art.position.set(6.65, 1.72, az);
    group.add(art);
  });
  placePlant(group, mats, 6.02, 0.12, 0.92, 'ceramic', 'palm');

  // =========================================================================
  // 3. MODERN KITCHEN & WHITE-MARBLE ISLAND (NE-Mid: X +0.9..+6.8, Z -4.2..+0.4)
  // =========================================================================
  // --- A. BUILT-IN DOUBLE-DOOR STAINLESS REFRIGERATOR tucked flush against North Wall (1.62, 0, -3.65, facing South +Z!) ---
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(1.62, 0, -3.65);

  const fridgeTopCab = new THREE.Mesh(rBox(1.12, 0.65, 0.72, 0.012, 2), mats.matteBlackMetal);
  fridgeTopCab.position.set(0, 2.38, -0.02);
  const fridgeSideL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.7, 0.72), mats.matteBlackMetal);
  fridgeSideL.position.set(-0.54, 1.35, -0.02);
  fridgeGroup.add(fridgeTopCab, fridgeSideL);

  const fW = 0.96;
  const fH = 2.02;
  const fD = 0.64;
  const fBack = new THREE.Mesh(new THREE.BoxGeometry(fW, fH, 0.05), mats.stainlessSteel);
  fBack.position.set(0, fH / 2, -fD / 2 + 0.025);
  const fLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, fH, fD), mats.stainlessSteel);
  fLeft.position.set(-fW / 2 + 0.025, fH / 2, 0);
  const fRight = fLeft.clone();
  fRight.position.x = fW / 2 - 0.025;
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(fW, 0.05, fD), mats.stainlessSteel);
  fTop.position.set(0, fH - 0.025, 0);
  const fBot = fTop.clone();
  fBot.position.y = 0.025;
  const fInnerBack = new THREE.Mesh(new THREE.BoxGeometry(fW - 0.1, fH - 0.1, 0.015), mats.ceramicWhite);
  fInnerBack.position.set(0, fH / 2, -fD / 2 + 0.058);
  fridgeGroup.add(fBack, fLeft, fRight, fTop, fBot, fInnerBack);

  [1.54, 1.12, 0.68].forEach((sy) => {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(fW - 0.12, 0.018, fD - 0.14), mats.frostedGlass);
    sh.position.set(0, sy, -0.02);
    fridgeGroup.add(sh);
  });
  const fridgeLed = new THREE.PointLight(0xd9f2ff, 0, 2.4, 2);
  fridgeLed.position.set(0, 1.86, 0.12);
  fridgeGroup.add(fridgeLed);

  const fDoorW = (fW - 0.04) / 2;
  const fPivotL = new THREE.Group();
  fPivotL.position.set(-fW / 2 + 0.02, 0, fD / 2);
  const fPivotR = new THREE.Group();
  fPivotR.position.set(fW / 2 - 0.02, 0, fD / 2);
  fridgeGroup.add(fPivotL, fPivotR);

  const buildFridgeLeaf = (pivot: THREE.Group, dir: number, withDispenser: boolean): THREE.Object3D[] => {
    const cx = dir * (fDoorW / 2);
    const door = new THREE.Mesh(rBox(fDoorW - 0.014, fH - 0.04, 0.055, 0.01, 2), mats.stainlessSteel);
    door.position.set(cx, fH / 2, 0.025);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.74, 10), mats.chrome);
    handle.position.set(dir * (fDoorW - 0.065), 1.24, 0.072);
    const handleProxy = addHandleHitProxy(pivot, dir * (fDoorW - 0.065), 1.24, 0.072, 0.16, 0.8, 0.16);
    pivot.add(door, handle);
    if (withDispenser) {
      const disp = new THREE.Mesh(rBox(0.18, 0.3, 0.02, 0.008, 2), mats.matteBlackMetal);
      disp.position.set(cx, 1.22, 0.052);
      pivot.add(disp);
    }
    return [handle, handleProxy];
  };
  const fdHitsL = buildFridgeLeaf(fPivotL, 1, true);
  const fdHitsR = buildFridgeLeaf(fPivotR, -1, false);
  group.add(fridgeGroup);
  colliders.push({ id: 'h3_fridge_col', minX: 1.06, maxX: 2.18, minZ: -4.08, maxZ: -3.26, active: true });

  let fridgeOpen = false;
  let fridgeAngle = 0;
  animated.push({
    update: (dt) => {
      const target = fridgeOpen ? Math.PI * 0.56 : 0;
      fridgeAngle = THREE.MathUtils.damp(fridgeAngle, target, 7.5, dt);
      fPivotL.rotation.y = -fridgeAngle;
      fPivotR.rotation.y = fridgeAngle;
      fridgeLed.intensity = fridgeOpen ? 1.55 : 0;
    },
  });
  interactables.push({
    id: 'h3_fridge',
    name: 'Tủ lạnh Side-by-Side',
    category: 'appliance',
    hitMeshes: [...fdHitsL, ...fdHitsR],
    maxDistance: 1.6,
    getVerb: () => (fridgeOpen ? 'Đóng' : 'Mở'),
    getPrompt: () => (fridgeOpen ? 'Đóng cửa tủ lạnh' : 'Mở tủ lạnh lấy thực phẩm'),
    interact: () => {
      fridgeOpen = !fridgeOpen;
      audio.playCabinet(fridgeOpen);
    },
  });

  // --- B. BUILT-IN MATTE-CHARCOAL APPLIANCE TOWER (2.48, 0, -3.72) HOUSING 5s MICROWAVE & 5s OVEN ---
  const towerCab = new THREE.Mesh(rBox(0.72, 2.7, 0.68, 0.012, 2), mats.matteBlackMetal);
  towerCab.position.set(2.48, 1.35, -3.76);
  group.add(towerCab);
  colliders.push({ id: 'h3_appliance_tower', minX: 2.12, maxX: 2.86, minZ: -4.12, maxZ: -3.38, active: true });

  const mwDoorGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#20262b',
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.36,
  });

  // 1) Built-in Hollow Spinning 5s Microwave Roaster (2.48, 1.15, -3.54, facing South +Z)
  const mwGroup = new THREE.Group();
  mwGroup.position.set(2.48, 1.15, -3.54);
  const mwTop = new THREE.Mesh(rBox(0.56, 0.036, 0.38, 0.008, 2), mats.matteBlackMetal);
  mwTop.position.set(0, 0.32, 0);
  const mwBot = new THREE.Mesh(rBox(0.56, 0.032, 0.38, 0.008, 2), mats.matteBlackMetal);
  mwBot.position.set(0, 0.016, 0);
  const mwBack = new THREE.Mesh(rBox(0.56, 0.34, 0.032, 0.008, 2), mats.matteBlackMetal);
  mwBack.position.set(0, 0.17, -0.175);
  const mwLeft = new THREE.Mesh(rBox(0.032, 0.34, 0.38, 0.008, 2), mats.matteBlackMetal);
  mwLeft.position.set(-0.265, 0.17, 0);
  const mwCtrl = new THREE.Mesh(rBox(0.11, 0.34, 0.38, 0.008, 2), mats.matteBlackMetal);
  mwCtrl.position.set(0.225, 0.17, 0);
  const mwInnerWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.27, 0.01), mats.stainlessSteel);
  mwInnerWall.position.set(-0.04, 0.17, -0.15);
  const mwTurntable = new THREE.Group();
  mwTurntable.position.set(-0.04, 0.042, 0.0);
  const mwGlassTray = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.012, 22), mats.frostedGlass);
  mwTurntable.add(mwGlassTray);
  const mwDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.25, 0.014), mwDoorGlassMat);
  mwDoorGlass.position.set(-0.04, 0.17, 0.185);
  const mwDoorHandle = new THREE.Mesh(rBox(0.018, 0.22, 0.024, 0.005, 2), mats.chrome);
  mwDoorHandle.position.set(0.13, 0.17, 0.202);
  const mwLight = new THREE.PointLight(0xffcb66, 0, 1.8, 2);
  mwLight.position.set(-0.04, 0.26, 0.02);
  mwGroup.add(mwTop, mwBot, mwBack, mwLeft, mwCtrl, mwInnerWall, mwTurntable, mwDoorGlass, mwDoorHandle, mwLight);
  group.add(mwGroup);

  let mwRunning = false;
  let mwTimer = 0;
  let mwItem: HoldableItem | null = null;
  const loadIntoMicrowave = (item: HoldableItem): boolean => {
    if (mwItem) {
      callbacks.onToast('Bên trong lò quay đang có đồ ăn rồi!');
      return false;
    }
    callbacks.onConsumeHeldItem();
    mwItem = item;
    mwTurntable.add(item.mesh);
    item.mesh.position.set(0, 0.01, 0);
    item.mesh.rotation.set(0, 0, 0);
    audio.playCabinet(false);
    callbacks.onToast(`Đã cho ${item.name} vào lò quay — bấm bật để quay chín trong 5 giây!`);
    return true;
  };
  animated.push({
    update: (dt) => {
      if (!mwRunning) return;
      mwTurntable.rotation.y += dt * 1.9;
      mwTimer += dt;
      if (mwItem && mwItem.setCookProgress) {
        mwItem.setCookProgress(Math.min(1, mwTimer / 5.0));
      }
      if (mwTimer >= 5.0) {
        mwRunning = false;
        mwLight.intensity = 0;
        audio.setCookingHum(-1);
        audio.playCookingDoneDing();
        callbacks.onToast(
          mwItem ? 'Ting! Gà đã quay chín vàng thơm lừng — bấm lò để lấy ra!' : 'Ting! Lò vi sóng đã quay xong!',
        );
      }
    },
  });
  interactables.push({
    id: 'h3_microwave',
    name: 'Lò vi sóng / Lò quay âm tủ',
    category: 'appliance',
    hitMeshes: [mwDoorGlass, mwCtrl, mwTop, mwDoorHandle],
    maxDistance: 1.65,
    getVerb: () => (mwRunning ? 'Tắt' : mwItem && mwItem.isCooked?.() ? 'Cầm' : 'Bật'),
    getPrompt: () => {
      const held = callbacks.getHeldItem();
      if (!mwItem && held?.id === 'fridge_whole_chicken') return 'Cho gà sống vào lò quay';
      if (mwItem && !mwRunning && mwItem.isCooked?.()) return 'Lấy gà quay chín vàng ra';
      if (mwRunning) return 'Tắt lò quay (đang quay...)';
      return mwItem ? 'Bật lò quay gà (5 giây)' : 'Bật lò vi sóng';
    },
    interact: () => {
      const held = callbacks.getHeldItem();
      if (!mwItem && held?.id === 'fridge_whole_chicken') {
        loadIntoMicrowave(held);
        return;
      }
      if (mwItem && !mwRunning && mwItem.isCooked?.()) {
        const doneItem = mwItem;
        mwItem = null;
        callbacks.onGiveItemToHand(doneItem);
        return;
      }
      mwRunning = !mwRunning;
      if (mwRunning) mwTimer = 0;
      mwLight.intensity = mwRunning ? 2.2 : 0;
      audio.setCookingHum(mwRunning ? 1 : -1);
      audio.playSwitch(mwRunning);
      callbacks.onToast(mwRunning ? 'Đã bật lò quay — đèn sáng & mâm đang xoay (5 giây)...' : 'Đã tắt lò quay');
    },
  });

  // 2) Built-in Glass-Window 5s Oven / Drumsticks Baker (2.48, 0.72, -3.54, facing South +Z)
  const ovenGroup = new THREE.Group();
  ovenGroup.position.set(2.48, 0.72, -3.54);
  const ovTop = new THREE.Mesh(rBox(0.56, 0.035, 0.38, 0.01, 2), mats.matteBlackMetal);
  ovTop.position.set(0, 0.34, 0);
  const ovBot = new THREE.Mesh(rBox(0.56, 0.032, 0.38, 0.01, 2), mats.matteBlackMetal);
  ovBot.position.set(0, 0.016, 0);
  const ovBack = new THREE.Mesh(rBox(0.56, 0.34, 0.03, 0.008, 2), mats.matteBlackMetal);
  ovBack.position.set(0, 0.17, -0.175);
  const ovL = new THREE.Mesh(rBox(0.032, 0.34, 0.38, 0.008, 2), mats.matteBlackMetal);
  ovL.position.set(-0.265, 0.17, 0);
  const ovR = new THREE.Mesh(rBox(0.032, 0.34, 0.38, 0.008, 2), mats.matteBlackMetal);
  ovR.position.set(0.265, 0.17, 0);
  const ovRack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.012, 0.28), mats.chrome);
  ovRack.position.set(0, 0.08, 0);
  const ovGlass = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.014), mwDoorGlassMat);
  ovGlass.position.set(0, 0.17, 0.185);
  const ovHandle = new THREE.Mesh(rBox(0.32, 0.018, 0.024, 0.006, 2), mats.polishedGold);
  ovHandle.position.set(0, 0.295, 0.205);
  const ovLight = new THREE.PointLight(0xff8e2b, 0, 1.8, 2);
  ovLight.position.set(0, 0.26, 0.02);
  ovenGroup.add(ovTop, ovBot, ovBack, ovL, ovR, ovRack, ovGlass, ovHandle, ovLight);
  group.add(ovenGroup);

  let ovRunning = false;
  let ovTimer = 0;
  let ovItem: HoldableItem | null = null;
  const loadIntoOven = (item: HoldableItem): boolean => {
    if (ovItem) {
      callbacks.onToast('Bên trong lò nướng đang có món rồi!');
      return false;
    }
    callbacks.onConsumeHeldItem();
    ovItem = item;
    ovenGroup.add(item.mesh);
    item.mesh.position.set(0, 0.09, 0);
    item.mesh.rotation.set(0, 0, 0);
    audio.playCabinet(false);
    callbacks.onToast(`Đã cho ${item.name} vào lò nướng — bấm bật để nướng chín trong 5 giây!`);
    return true;
  };
  animated.push({
    update: (dt) => {
      if (!ovRunning) return;
      ovTimer += dt;
      if (ovItem && ovItem.setCookProgress) {
        ovItem.setCookProgress(Math.min(1, ovTimer / 5.0));
      }
      if (ovTimer >= 5.0) {
        ovRunning = false;
        ovLight.intensity = 0;
        audio.setCookingHum(-1);
        audio.playCookingDoneDing();
        callbacks.onToast(
          ovItem ? 'Ting! Đùi gà nướng đã chín giòn vàng — bấm lò để lấy ra!' : 'Ting! Lò nướng đã hoàn tất!',
        );
      }
    },
  });
  interactables.push({
    id: 'h3_oven',
    name: 'Lò nướng âm tủ',
    category: 'appliance',
    hitMeshes: [ovGlass, ovHandle, ovTop],
    maxDistance: 1.65,
    getVerb: () => (ovRunning ? 'Tắt' : ovItem && ovItem.isCooked?.() ? 'Cầm' : 'Bật'),
    getPrompt: () => {
      const held = callbacks.getHeldItem();
      if (!ovItem && held?.id === 'fridge_chicken_drumsticks') return 'Cho đùi gà vào lò nướng';
      if (ovItem && !ovRunning && ovItem.isCooked?.()) return 'Lấy đùi gà nướng giòn vàng ra';
      if (ovRunning) return 'Tắt lò nướng (đang nướng...)';
      return ovItem ? 'Bật lò nướng đùi gà (5 giây)' : 'Bật lò nướng';
    },
    interact: () => {
      const held = callbacks.getHeldItem();
      if (!ovItem && held?.id === 'fridge_chicken_drumsticks') {
        loadIntoOven(held);
        return;
      }
      if (ovItem && !ovRunning && ovItem.isCooked?.()) {
        const done = ovItem;
        ovItem = null;
        callbacks.onGiveItemToHand(done);
        return;
      }
      ovRunning = !ovRunning;
      if (ovRunning) ovTimer = 0;
      ovLight.intensity = ovRunning ? 2.4 : 0;
      audio.setCookingHum(ovRunning ? 1 : -1);
      audio.playSwitch(ovRunning);
      callbacks.onToast(ovRunning ? 'Đã bật lò nướng — đèn nướng sáng rực (5 giây)...' : 'Đã tắt lò nướng');
    },
  });

  // --- C. L-SHAPED HOLLOW SHELVED KITCHEN CABINETS, CUTOUT CARRARA COUNTERTOP, COOKTOP, HOOD, KETTLE & 2-BASIN SINK ---
  // North Hollow Base Cabinets (X: 2.86..6.68, Z = -3.76)
  group.add(
    createHollowKitchenCabinet({
      id: 'h3_k_cab_n1',
      label: 'tủ bếp dưới bên trái',
      pos: new THREE.Vector3(3.48, 0, -3.76),
      rotY: 0,
      width: 1.18,
      height: 0.85,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.matteBlackMetal,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
    createHollowKitchenCabinet({
      id: 'h3_k_cab_n2',
      label: 'tủ bếp dưới vùng bếp từ',
      pos: new THREE.Vector3(4.72, 0, -3.76),
      rotY: 0,
      width: 1.24,
      height: 0.85,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.matteBlackMetal,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'pantry',
    }),
    createHollowKitchenCabinet({
      id: 'h3_k_cab_n3',
      label: 'tủ bếp dưới góc phải',
      pos: new THREE.Vector3(5.82, 0, -3.76),
      rotY: 0,
      width: 0.92,
      height: 0.85,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.matteBlackMetal,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
    // East Hollow Base Cabinets under & beside the 2-Basin Deep Recessed Sink (X = 6.35, Z: -3.40..-0.58)
    createHollowKitchenCabinet({
      id: 'h3_k_cab_e_n',
      label: 'tủ bếp dưới phía Đông (Bắc)',
      pos: new THREE.Vector3(6.35, 0, -2.98),
      rotY: -Math.PI / 2,
      width: 0.82,
      height: 0.85,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.matteBlackMetal,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'pantry',
    }),
    createHollowKitchenCabinet({
      id: 'h3_k_cab_e_sink',
      label: 'tủ dưới chậu rửa 2 ngăn bếp',
      pos: new THREE.Vector3(6.35, 0, -2.08),
      rotY: -Math.PI / 2,
      width: 0.96,
      height: 0.85,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.matteBlackMetal,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'under_sink',
    }),
    createHollowKitchenCabinet({
      id: 'h3_k_cab_e_s',
      label: 'tủ chén bếp dưới phía Đông',
      pos: new THREE.Vector3(6.35, 0, -1.1),
      rotY: -Math.PI / 2,
      width: 0.98,
      height: 0.85,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.matteBlackMetal,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
  );

  // Carrara White Countertop Slabs — East countertop cut cleanly AROUND the 2-basin sink (X: 6.12..6.58, Z: -2.51..-1.65)!
  const northTop = new THREE.Mesh(rBox(3.88, 0.048, 0.7, 0.01, 2), mats.carraraWhiteStone);
  northTop.position.set(4.76, 0.875, -3.76);
  const eTopY = 0.875;
  const eTopH = 0.048;
  const eTopNorth = new THREE.Mesh(new THREE.BoxGeometry(0.7, eTopH, 0.94), mats.carraraWhiteStone);
  eTopNorth.position.set(6.35, eTopY, -2.98);
  const eTopSouth = new THREE.Mesh(new THREE.BoxGeometry(0.7, eTopH, 1.1), mats.carraraWhiteStone);
  eTopSouth.position.set(6.35, eTopY, -1.1);
  const eTopWestStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, eTopH, 0.86), mats.carraraWhiteStone);
  eTopWestStrip.position.set(6.06, eTopY, -2.08);
  const eTopEastStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, eTopH, 0.86), mats.carraraWhiteStone);
  eTopEastStrip.position.set(6.64, eTopY, -2.08);
  const backsplashN = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.78, 0.03), mats.carraraWhiteStone);
  backsplashN.position.set(4.76, 1.29, -4.08);
  [northTop, eTopNorth, eTopSouth, eTopWestStrip, eTopEastStrip, backsplashN].forEach((m) => {
    m.receiveShadow = true;
    group.add(m);
  });
  colliders.push(
    { id: 'h3_k_north', minX: 2.84, maxX: 6.72, minZ: -4.12, maxZ: -3.38, active: true },
    { id: 'h3_k_east', minX: 5.98, maxX: 6.72, minZ: -3.45, maxZ: -0.52, active: true },
  );

  // Dove-Grey Matte Upper Wall Cabinets flanking Black Chimney Range Hood + East Wall Upper Cabinets over 2-Basin Sink & Dish Station
  const upperL = new THREE.Mesh(rBox(0.72, 0.82, 0.38, 0.01, 2), mats.doveGreyCabinet);
  upperL.position.set(3.22, 2.18, -3.9);
  const upperR = new THREE.Mesh(rBox(1.88, 0.82, 0.38, 0.01, 2), mats.doveGreyCabinet);
  upperR.position.set(5.74, 2.18, -3.9);
  const hoodFlue = new THREE.Mesh(rBox(0.32, 1.05, 0.3, 0.008, 2), mats.matteBlackMetal);
  hoodFlue.position.set(4.18, 2.52, -3.88);
  const hoodCanopy = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.5, 0.38, 4), mats.matteBlackMetal);
  hoodCanopy.rotation.y = Math.PI / 4;
  hoodCanopy.position.set(4.18, 1.88, -3.76);

  // Matching East Wall Upper Hanging Cabinets & Window-Header Valance over 2-Basin Sink & Dish Drying Rack
  const upperEastSouth = new THREE.Mesh(rBox(0.38, 0.82, 0.72, 0.01, 2), mats.doveGreyCabinet);
  upperEastSouth.position.set(6.58, 2.18, -0.88);
  const upperEastSinkHeader = new THREE.Mesh(rBox(0.38, 0.24, 1.84, 0.01, 2), mats.doveGreyCabinet);
  upperEastSinkHeader.position.set(6.58, 2.62, -2.15);

  // Suspended Upper Kitchen Shelf Cabinet over Island Cutting Board ("bàn thái")
  const islandPrepShelf = new THREE.Mesh(rBox(1.56, 0.28, 0.36, 0.012, 2), mats.doveGreyCabinet);
  islandPrepShelf.position.set(3.58, 2.22, -1.24);
  [-0.58, 0.58].forEach((rx) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 10), mats.matteBlackMetal);
    rod.position.set(3.58 + rx, 2.66, -1.24);
    group.add(rod);
  });

  group.add(upperL, upperR, hoodFlue, hoodCanopy, upperEastSouth, upperEastSinkHeader, islandPrepShelf);

  // Bright Under-Cabinet Kitchen LED Bars illuminating North Stove/Counter, East 2-Basin Sink/Dish Rack & Island Cutting Board!
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [3.22, 1.758, -3.76],
    length: 0.64,
    axis: 'x',
    mats,
    lightOffsets: [],
    lightRegistry,
  });
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [4.18, 1.682, -3.72],
    length: 0.58,
    axis: 'x',
    mats,
    lightOffsets: [0],
    lightIntensity: 2.7,
    lightRegistry,
  });
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [5.74, 1.758, -3.76],
    length: 1.78,
    axis: 'x',
    mats,
    lightOffsets: [-0.35],
    lightIntensity: 2.65,
    lightRegistry,
  });
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [6.44, 1.758, -0.88],
    length: 0.64,
    axis: 'z',
    mats,
    lightOffsets: [],
    lightRegistry,
  });
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [6.44, 2.488, -2.15],
    length: 1.74,
    axis: 'z',
    mats,
    lightOffsets: [0.06],
    lightIntensity: 2.85,
    lightRegistry,
  });
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [3.58, 2.068, -1.24],
    length: 1.46,
    axis: 'x',
    mats,
    lightOffsets: [0],
    lightIntensity: 2.65,
    lightRegistry,
  });

  // 2-Basin Deep Recessed Stainless Kitchen Sink under East Window (6.35, 0.899, -2.08) — plunges deep into hollow cabinet!
  const h3KitchenSink = createDoubleKitchenSink({
    id: 'h3_kitchen_faucet',
    label: 'vòi nước bồn rửa 2 ngăn bếp',
    pos: new THREE.Vector3(6.35, 0.899, -2.08),
    rotY: -Math.PI / 2,
    totalWidth: 0.86,
    depth: 0.46,
    basinDepth: 0.21,
    mats,
    audio,
    interactables,
    animated,
  });
  group.add(h3KitchenSink);

  let stoveOn = false;
  const toggleStove = () => {
    stoveOn = !stoveOn;
  };

  // Flush 2-Circle Induction Cooktop + Hollow Pot/Pan + Prep/Knives/Spices/Dishes on Island + Soap & Drying Rack + Trash Bin
  createCulinaryAndDishStation({
    idPrefix: 'h3_culinary',
    cooktopParent: group,
    cooktopPos: [4.18, 0.9, -3.72],
    cooktopRotY: 0,
    prepParent: group,
    prepPos: [3.58, 0.903, -1.24],
    prepRotY: Math.PI,
    dishWashParent: group,
    dishWashPos: [6.35, 0.9, -1.16],
    dishWashRotY: -Math.PI / 2,
    trashParent: group,
    trashPos: [6.22, 0, -0.36],
    sinkController: h3KitchenSink.userData.sinkController as SinkDishWashController,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // Detachable Boiling Electric Kettle + Living Room Blended-Pattern Porcelain Tea Service
  createPortableKettleAndTeaService({
    idPrefix: 'h3_tea_service',
    kitchenParent: group,
    kettlePos: [5.05, 0.9, -3.72],
    kettleRotY: 0,
    teaParent: coffeeTable,
    teaPos: [0.2, 0.453, -0.06],
    teaRotY: -Math.PI / 2,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // Interactive Coffee Grinder & Espresso Brewer + Portable Cup
  createCoffeeStation({
    idPrefix: 'h3_coffee',
    parent: group,
    x: 5.76,
    y: 0.9,
    z: -3.72,
    rotY: 0,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // --- D. WHITE CARRARA MARBLE KITCHEN ISLAND (3.15, 0, -1.05) WITH HOLLOW SHELVED BASE CABINETS + 3 BAR STOOLS ---
  const island = new THREE.Group();
  island.position.set(3.15, 0, -1.05);
  group.add(
    createHollowKitchenCabinet({
      id: 'h3_island_cab_w',
      label: 'tủ đảo bếp (Trái)',
      pos: new THREE.Vector3(2.64, 0, -1.13),
      rotY: Math.PI,
      width: 1.0,
      height: 0.85,
      depth: 0.6,
      carcassMat: mats.walnutDark,
      doorMat: mats.matteBlackMetal,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
    createHollowKitchenCabinet({
      id: 'h3_island_cab_e',
      label: 'tủ đảo bếp (Phải)',
      pos: new THREE.Vector3(3.66, 0, -1.13),
      rotY: Math.PI,
      width: 1.0,
      height: 0.85,
      depth: 0.6,
      carcassMat: mats.walnutDark,
      doorMat: mats.matteBlackMetal,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'pantry',
    }),
  );
  const isTop = new THREE.Mesh(rBox(2.26, 0.055, 0.88, 0.014, 2), mats.carraraWhiteStone);
  isTop.position.set(0, 0.875, 0);
  const isSideL = new THREE.Mesh(rBox(0.055, 0.88, 0.88, 0.01, 2), mats.carraraWhiteStone);
  isSideL.position.set(-1.1, 0.44, 0);
  const isSideR = isSideL.clone();
  isSideR.position.x = 1.1;
  [-0.68, 0, 0.68].forEach((px) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.01, 16), mats.ceramicWhite);
    p.position.set(px, 0.908, 0.16);
    island.add(p);
  });
  const isVase = createOrnamentalVase(mats, 0.82);
  isVase.position.set(-0.88, 0.905, -0.2);
  island.add(isTop, isSideL, isSideR, isVase, createContactShadow(mats, 2.48, 1.12, 0.012, 0.44));
  group.add(island);
  colliders.push({ id: 'h3_kitchen_island', minX: 1.98, maxX: 4.32, minZ: -1.52, maxZ: -0.58, active: true });

  [2.45, 3.15, 3.85].forEach((sx, idx) => {
    const stool = new THREE.Group();
    stool.position.set(sx, 0, -0.35);
    const sSeat = new THREE.Mesh(rBox(0.4, 0.075, 0.38, 0.024, 3), mats.velvetCharcoal);
    sSeat.position.y = 0.64;
    const sBack = new THREE.Mesh(rBox(0.4, 0.24, 0.06, 0.022, 3), mats.velvetCharcoal);
    sBack.position.set(0, 0.78, 0.16);
    [
      [-0.16, -0.15],
      [0.16, -0.15],
      [-0.16, 0.15],
      [0.16, 0.15],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.63, 8), mats.matteBlackMetal);
      leg.position.set(lx, 0.315, lz);
      stool.add(leg);
    });
    stool.add(sSeat, sBack, createContactShadow(mats, 0.5, 0.5, 0.008, 0.32));
    group.add(stool);
    interactables.push({
      id: `h3_island_stool_${idx}`,
      name: `Ghế quầy đảo ${idx + 1}`,
      category: 'seat',
      hitMeshes: [sSeat, sBack],
      maxDistance: 1.65,
      getVerb: () => 'Ngồi',
      getPrompt: () => `Ngồi lên ghế đảo bếp ${idx + 1}`,
      interact: () => {
        callbacks.onEnterPosture({
          kind: 'sitting',
          label: `Đang ngồi ghế đảo bếp ${idx + 1}`,
          targetPos: new THREE.Vector3(sx, 1.32, -0.35),
          lookTarget: new THREE.Vector3(sx, 1.05, -1.25),
          returnPos: new THREE.Vector3(sx, 1.62, 0.22),
          returnYaw: 0,
        });
      },
    });
  });

  // =========================================================================
  // 4. FULL BATHROOM (Mid-West: X -6.8..-1.4, Z +0.4..+3.2) — ZERO PLANTS!
  // =========================================================================
  group.add(
    createShowerBooth({
      id: 'h3_bath_shower',
      label: 'vòi sen phòng tắm',
      pos: new THREE.Vector3(-5.72, 0, 1.8),
      widthX: 1.92,
      depthZ: 2.56,
      glassSide: 'east',
      mats,
      audio,
      colliders,
      interactables,
      animated,
    }),
  );

  group.add(
    createToilet({
      id: 'h3_bath_toilet',
      label: 'bồn cầu phòng tắm',
      pos: new THREE.Vector3(-4.22, 0, 0.88),
      rotY: 0,
      mats,
      audio,
      interactables,
      animated,
      callbacks,
    }),
  );

  group.add(
    createBathroomVanity({
      id: 'h3_bath_vanity',
      label: 'chậu rửa phòng tắm',
      pos: new THREE.Vector3(-2.75, 0, 0.82),
      rotY: 0,
      width: 1.15,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      lightRegistry,
    }),
  );

  // Top-Panel Interactive Washing Machine (Open Lid + Load Laundry from Basket + Wash!) on South Bathroom Wall
  createInteractiveWasher({
    idPrefix: 'h3_laundry',
    parent: group,
    x: -2.85,
    y: 0,
    z: 2.74,
    rotY: Math.PI,
    basketOffset: [-0.48, 0, 0.02],
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });
  colliders.push({ id: 'h3_bath_washer', minX: -3.25, maxX: -2.45, minZ: 2.38, maxZ: 3.12, active: true });

  // =========================================================================
  // 5. NORTH CENTRAL WALK-IN DRESSING CLOSET (X -1.4..+0.9, Z -8.8..-5.4)
  // =========================================================================
  group.add(
    createWalkInWardrobe({
      id: 'h3_closet_wardrobe',
      label: 'tủ quần áo phòng thay đồ',
      pos: new THREE.Vector3(0.52, 0, -7.12),
      rotY: -Math.PI / 2,
      width: 2.85,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_03',
      ovalDoorMirror: true,
    }),
  );
  placePlant(group, mats, -0.82, -8.08, 0.82, 'ceramic', 'ficus');

  // =========================================================================
  // 6. BEDROOM 1 (SW: X -6.8..-1.4, Z +3.2..+8.8)
  // =========================================================================
  const rug1 = new THREE.Mesh(rBox(3.15, 0.015, 3.25, 0.008, 2), mats.rugCharcoalStriped);
  rug1.position.set(-4.85, 0.009, 6.12);
  rug1.receiveShadow = true;
  rug1.userData.noCastShadow = true;
  group.add(rug1);

  group.add(
    createBlueprintBed({
      id: 'h3_bed_1',
      label: 'giường phòng ngủ 1',
      pos: new THREE.Vector3(-5.25, 0, 6.12),
      rotY: Math.PI / 2,
      width: 2.02,
      length: 2.22,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.velvetCharcoal,
      headboardStyle: 'modern_charcoal',
    }),
  );
  group.add(
    createNightstandWithLamp({
      id: 'h3_ns_b1_n',
      lampLabel: 'đèn đầu giường ngủ 1 (Bắc)',
      pos: new THREE.Vector3(-6.12, 0, 4.74),
      rotY: Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: true,
    }),
  );
  group.add(
    createNightstandWithLamp({
      id: 'h3_ns_b1_s',
      lampLabel: 'đèn đầu giường ngủ 1 (Nam)',
      pos: new THREE.Vector3(-6.12, 0, 7.52),
      rotY: Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: false,
    }),
  );
  group.add(
    createWalkInWardrobe({
      id: 'h3_wardrobe_b1',
      label: 'tủ quần áo phòng ngủ 1',
      pos: new THREE.Vector3(-1.82, 0, 7.05),
      rotY: -Math.PI / 2,
      width: 2.2,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_03',
    }),
  );
  // Master Bedroom (Bedroom 1 — largest bedroom in House 03):
  // Stylized LED Makeup Vanity with Large Rounded Mirror & LED Button + Ornate Dark-Wood Standing Mirror!
  group.add(
    createLuxuryLedMakeupVanity({
      id: 'h3_master_makeup_vanity',
      pos: new THREE.Vector3(-3.85, 0, 3.54),
      rotY: 0,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      callbacks,
      lightRegistry,
      stoolAccentMat: mats.velvetCharcoal,
    }),
    createOrnateDarkWoodStandingMirror({
      id: 'h3_master_standing_mirror',
      pos: new THREE.Vector3(-2.38, 0, 8.24),
      rotY: -Math.PI * 0.8,
      mats,
      colliders,
      interactables,
      callbacks,
    }),
  );

  // =========================================================================
  // 7. BEDROOM 2 (Mid-West: X -6.8..-1.4, Z -4.2..+0.4)
  // =========================================================================
  const rug2 = new THREE.Mesh(rBox(3.15, 0.015, 3.05, 0.008, 2), mats.rugCharcoalStriped);
  rug2.position.set(-4.85, 0.009, -1.92);
  rug2.receiveShadow = true;
  rug2.userData.noCastShadow = true;
  group.add(rug2);

  group.add(
    createBlueprintBed({
      id: 'h3_bed_2',
      label: 'giường phòng ngủ 2',
      pos: new THREE.Vector3(-5.25, 0, -1.92),
      rotY: Math.PI / 2,
      width: 1.98,
      length: 2.2,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.velvetCharcoal,
      headboardStyle: 'modern_charcoal',
    }),
  );
  group.add(
    createNightstandWithLamp({
      id: 'h3_ns_b2_n',
      lampLabel: 'đèn đầu giường ngủ 2 (Bắc)',
      pos: new THREE.Vector3(-6.12, 0, -3.28),
      rotY: Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: true,
    }),
  );
  group.add(
    createNightstandWithLamp({
      id: 'h3_ns_b2_s',
      lampLabel: 'đèn đầu giường ngủ 2 (Nam)',
      pos: new THREE.Vector3(-6.12, 0, -0.56),
      rotY: Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: false,
    }),
  );
  group.add(
    createWalkInWardrobe({
      id: 'h3_wardrobe_b2',
      label: 'tủ quần áo phòng ngủ 2',
      pos: new THREE.Vector3(-1.82, 0, -2.52),
      rotY: -Math.PI / 2,
      width: 2.15,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_03',
      ovalDoorMirror: true,
    }),
  );
  [-4.68, -3.52].forEach((ax, idx) => {
    const art = createFramedArt(mats, 4 + idx, 0.78, 0.78, false, 'house_03');
    art.position.set(ax, 1.78, -4.06);
    group.add(art);
  });
  placePlant(group, mats, -2.55, -3.55, 0.84, 'ceramic', 'monstera');

  // =========================================================================
  // 8. BEDROOM 3 (NW: X -6.8..-1.4, Z -8.8..-4.2)
  // =========================================================================
  const rug3 = new THREE.Mesh(rBox(3.15, 0.015, 3.05, 0.008, 2), mats.rugCharcoalStriped);
  rug3.position.set(-4.85, 0.009, -6.55);
  rug3.receiveShadow = true;
  rug3.userData.noCastShadow = true;
  group.add(rug3);

  group.add(
    createBlueprintBed({
      id: 'h3_bed_3',
      label: 'giường phòng ngủ 3',
      pos: new THREE.Vector3(-5.25, 0, -6.55),
      rotY: Math.PI / 2,
      width: 2.0,
      length: 2.2,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.velvetCharcoal,
      headboardStyle: 'modern_charcoal',
    }),
  );
  group.add(
    createNightstandWithLamp({
      id: 'h3_ns_b3_n',
      lampLabel: 'đèn đầu giường ngủ 3 (Bắc)',
      pos: new THREE.Vector3(-6.12, 0, -7.9),
      rotY: Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: true,
    }),
  );
  group.add(
    createNightstandWithLamp({
      id: 'h3_ns_b3_s',
      lampLabel: 'đèn đầu giường ngủ 3 (Nam)',
      pos: new THREE.Vector3(-6.12, 0, -5.2),
      rotY: Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: false,
    }),
  );
  const b3Console = new THREE.Mesh(rBox(0.34, 0.42, 1.52, 0.012, 2), mats.glossyBlackWood);
  b3Console.position.set(-1.68, 0.21, -6.82);
  const b3TvBezel = new THREE.Mesh(rBox(0.04, 0.72, 1.24, 0.01, 2), mats.matteBlackMetal);
  b3TvBezel.position.set(-1.54, 1.26, -6.82);
  const b3TvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.66), tvScreenMat);
  b3TvScreen.rotation.y = -Math.PI / 2;
  b3TvScreen.position.set(-1.564, 1.26, -6.82);
  group.add(b3Console, b3TvBezel, b3TvScreen);
  colliders.push({ id: 'h3_b3_console', minX: -1.88, maxX: -1.48, minZ: -7.62, maxZ: -6.02, active: true });
  interactables.push({
    id: 'h3_bed3_tv',
    name: 'Smart TV phòng ngủ 3',
    category: 'appliance',
    hitMeshes: [b3TvBezel, b3TvScreen],
    maxDistance: 3.6,
    getVerb: () => (livingTvOn ? 'Dùng' : 'Bật'),
    getPrompt: () => (livingTvOn ? 'Đổi kênh / Tắt TV phòng ngủ 3' : 'Bật TV phòng ngủ 3'),
    interact: toggleLivingTv,
  });
  placePlant(group, mats, -2.28, -8.05, 0.86, 'ceramic', 'dracaena');
  // Secondary Bedroom 3 Wardrobe with Vertical Oval Door Mirror
  group.add(
    createWalkInWardrobe({
      id: 'h3_wardrobe_b3',
      label: 'tủ quần áo phòng ngủ 3',
      pos: new THREE.Vector3(-3.42, 0, -4.52),
      rotY: Math.PI,
      width: 1.72,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_03',
      ovalDoorMirror: true,
    }),
  );

  // =========================================================================
  // 9. BEDROOM 4 (NE: X +0.9..+6.8, Z -8.8..-4.2)
  // =========================================================================
  const b4AccentL = new THREE.Mesh(new THREE.BoxGeometry(1.18, WALL_H - 0.12, 0.04), mats.matteBlackMetal);
  b4AccentL.position.set(1.58, WALL_H / 2, -8.65);
  const b4AccentR = new THREE.Mesh(new THREE.BoxGeometry(1.85, WALL_H - 0.12, 0.04), mats.matteBlackMetal);
  b4AccentR.position.set(5.76, WALL_H / 2, -8.65);
  group.add(b4AccentL, b4AccentR);

  const rug4 = new THREE.Mesh(rBox(3.15, 0.015, 3.05, 0.008, 2), mats.rugCharcoalStriped);
  rug4.position.set(4.85, 0.009, -6.55);
  rug4.receiveShadow = true;
  rug4.userData.noCastShadow = true;
  group.add(rug4);

  group.add(
    createBlueprintBed({
      id: 'h3_bed_4',
      label: 'giường phòng ngủ 4',
      pos: new THREE.Vector3(5.25, 0, -6.55),
      rotY: -Math.PI / 2,
      width: 2.0,
      length: 2.2,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.velvetCharcoal,
      headboardStyle: 'modern_charcoal',
    }),
  );
  group.add(
    createNightstandWithLamp({
      id: 'h3_ns_b4_n',
      lampLabel: 'đèn đầu giường ngủ 4 (Bắc)',
      pos: new THREE.Vector3(6.12, 0, -7.9),
      rotY: -Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: true,
    }),
  );
  group.add(
    createNightstandWithLamp({
      id: 'h3_ns_b4_s',
      lampLabel: 'đèn đầu giường ngủ 4 (Nam)',
      pos: new THREE.Vector3(6.12, 0, -5.2),
      rotY: -Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: false,
    }),
  );
  const b4Console = new THREE.Mesh(rBox(0.34, 0.42, 1.52, 0.012, 2), mats.glossyBlackWood);
  b4Console.position.set(1.18, 0.21, -6.82);
  const b4TvBezel = new THREE.Mesh(rBox(0.04, 0.72, 1.24, 0.01, 2), mats.matteBlackMetal);
  b4TvBezel.position.set(1.04, 1.26, -6.82);
  const b4TvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.66), tvScreenMat);
  b4TvScreen.rotation.y = Math.PI / 2;
  b4TvScreen.position.set(1.064, 1.26, -6.82);
  group.add(b4Console, b4TvBezel, b4TvScreen);
  colliders.push({ id: 'h3_b4_console', minX: 0.98, maxX: 1.38, minZ: -7.62, maxZ: -6.02, active: true });
  interactables.push({
    id: 'h3_bed4_tv',
    name: 'Smart TV phòng ngủ 4',
    category: 'appliance',
    hitMeshes: [b4TvBezel, b4TvScreen],
    maxDistance: 3.6,
    getVerb: () => (livingTvOn ? 'Dùng' : 'Bật'),
    getPrompt: () => (livingTvOn ? 'Đổi kênh / Tắt TV phòng ngủ 4' : 'Bật TV phòng ngủ 4'),
    interact: toggleLivingTv,
  });
  placePlant(group, mats, 1.82, -8.05, 0.88, 'ceramic', 'palm');
  // Secondary Bedroom 4 Wardrobe with Vertical Oval Door Mirror
  group.add(
    createWalkInWardrobe({
      id: 'h3_wardrobe_b4',
      label: 'tủ quần áo phòng ngủ 4',
      pos: new THREE.Vector3(3.42, 0, -4.52),
      rotY: Math.PI,
      width: 1.72,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_03',
      ovalDoorMirror: true,
    }),
  );

  // =========================================================================
  // 10. TWIN BLACK DOME DINING PENDANTS, LIVING CHANDELIER & RECESSED DOWNLIGHTS
  // =========================================================================
  const chBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff6e0',
    emissive: '#ffd584',
    emissiveIntensity: 2.25,
    roughness: 0.2,
  });

  const chandelier = new THREE.Group();
  chandelier.position.set(3.85, 2.74, 6.15);
  const chRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.46, 10), mats.matteBlackMetal);
  chRod.position.y = 0.23;
  const chRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.022, 10, 28), mats.matteBlackMetal);
  chRing.rotation.x = Math.PI / 2;
  const chGoldInner = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.01, 8, 28), mats.polishedGold);
  chGoldInner.rotation.x = Math.PI / 2;
  chandelier.add(chRod, chRing, chGoldInner);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), chBulbMat);
    bulb.position.set(Math.cos(a) * 0.48, -0.04, Math.sin(a) * 0.48);
    chandelier.add(bulb);
  }
  const chLight = new THREE.PointLight(0xffe1a6, 2.35, 12.0, 2);
  chLight.position.set(0, -0.26, 0);
  if (!isSoftwareGl) {
    chLight.castShadow = true;
    chLight.shadow.mapSize.set(1024, 1024);
    chLight.shadow.bias = -0.0014;
    chLight.shadow.normalBias = 0.038;
    chLight.shadow.radius = 2.4;
  }
  chandelier.add(chLight);
  chandelier.traverse((o) => {
    o.userData.noCastShadow = true;
    o.castShadow = false;
    o.receiveShadow = false;
  });
  interiorLights.push(chLight);
  group.add(chandelier);

  const diningPendant = new THREE.Group();
  diningPendant.position.set(3.95, 2.38, 1.85);
  [-0.52, 0.52].forEach((ox) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.82, 6), mats.matteBlackMetal);
    cord.position.set(ox, 0.41, 0);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      mats.matteBlackMetal,
    );
    dome.position.set(ox, 0, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), chBulbMat);
    bulb.position.set(ox, -0.03, 0);
    diningPendant.add(cord, dome, bulb);
  });
  const dpLight = new THREE.PointLight(0xffe4b0, 2.1, 10.5, 2);
  dpLight.position.set(0, -0.26, 0);
  if (!isSoftwareGl) {
    dpLight.castShadow = true;
    dpLight.shadow.mapSize.set(1024, 1024);
    dpLight.shadow.bias = -0.0014;
    dpLight.shadow.normalBias = 0.038;
  }
  diningPendant.add(dpLight);
  diningPendant.traverse((o) => {
    o.userData.noCastShadow = true;
    o.castShadow = false;
    o.receiveShadow = false;
  });
  interiorLights.push(dpLight);
  group.add(diningPendant);

  let chandelierOn = true;
  const setChandelierOn = (on: boolean) => {
    chandelierOn = on;
    chLight.intensity = on ? 2.35 : 0;
    dpLight.intensity = on ? 2.1 : 0;
    chBulbMat.emissiveIntensity = on ? 2.25 : 0.05;
  };
  lightRegistry.push({ set: setChandelierOn, isOn: () => chandelierOn });

  const downlightLensMat = new THREE.MeshStandardMaterial({
    color: '#fff9ea',
    emissive: '#ffdf9e',
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#ffe5b0',
    transparent: true,
    opacity: 0.034,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamMeshes: THREE.Mesh[] = [];

  const downlightSpots: [number, number, boolean][] = [
    [2.2, 4.6, false],
    [5.4, 4.6, false],
    [2.2, 7.6, false],
    [5.4, 7.6, false],
    [2.2, 0.8, false],
    [5.4, 0.8, false],
    [3.6, -2.2, true],
    [5.4, -2.2, false],
    [-0.25, 6.2, false],
    [-0.25, 1.8, false],
    [-0.25, -2.2, false],
    [-0.25, -7.1, true],
    [-4.1, 6.0, true],
    [-4.1, -1.9, true],
    [-4.1, -6.5, true],
    [3.85, -6.5, true],
    [-3.8, 1.8, true],
  ];

  downlightSpots.forEach(([dx, dz, addLight]) => {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.018, 16), mats.ceilingWhite);
    bezel.position.set(dx, WALL_H - 0.01, dz);
    bezel.userData.noCastShadow = true;
    bezel.castShadow = false;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.022, 14), downlightLensMat);
    lens.position.set(dx, WALL_H - 0.015, dz);
    lens.userData.noCastShadow = true;
    lens.castShadow = false;
    group.add(bezel, lens);

    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.35, 14, 1, true), beamMat);
    beam.position.set(dx, WALL_H - 1.2, dz);
    beam.userData.noShadow = true;
    group.add(beam);
    beamMeshes.push(beam);

    if (addLight) {
      const pt = new THREE.PointLight(0xffe7bd, 1.45, 7.8, 2);
      pt.position.set(dx, WALL_H - 0.22, dz);
      group.add(pt);
      interiorLights.push(pt);
      let lOn = true;
      lightRegistry.push({
        set: (on) => {
          lOn = on;
          pt.intensity = on ? 1.45 : 0;
        },
        isOn: () => lOn,
      });
    }
  });

  const setAllInteriorLights = (on: boolean) => {
    lightRegistry.forEach((l) => l.set(on));
    downlightLensMat.emissiveIntensity = on ? 2.4 : 0.05;
    beamMeshes.forEach((b) => {
      b.visible = on;
    });
  };
  const areInteriorLightsOn = () => lightRegistry.some((l) => l.isOn());

  return {
    group,
    colliders,
    interactables,
    animated,
    interiorLights,
    setAllInteriorLights,
    areInteriorLightsOn,
    toggleLivingTv,
    isLivingTvOn: () => livingTvOn,
    toggleDiningTv: toggleLivingTv,
    isDiningTvOn: () => livingTvOn,
    toggleStove,
    isStoveOn: () => stoveOn,
    isFridgeOpen: () => fridgeOpen,
    toggleChandelier: () => {
      setChandelierOn(!chandelierOn);
      audio.playSwitch(chandelierOn);
      callbacks.onToast(chandelierOn ? 'Đã bật đèn chùm' : 'Đã tắt đèn chùm');
    },
    loadIntoMicrowave,
    loadIntoOven,
  };
}
