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
  createGlowingDomeLamp,
  createHollowKitchenCabinet,
  createNightstandWithLamp,
  createOrnamentalVase,
  createPottedPlant,
  createRealisticWaterStream,
  createRecessedSink,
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

/**
 * HOUSE 02 — CRIMSON MARBLE RESIDENCE
 * 1:1 Architectural & Interior Implementation of the user's House 02 floorplan,
 * strictly enforcing all Villa Lumière shared building standards:
 * - Footprint: X -6.2..+6.2 (12.4m), Z -8.6..+8.6 (17.2m)
 * - Main Front Entrance at South-East-Center (X: 1.80..3.16, Z = +8.6) with 2 white marble steps
 * - High-shading interior walls + crimson parapet roof trim + warm wood baseboards
 * - Cream Calacatta marble common floors, dark espresso wood bedroom floors, travertine bathrooms
 * - Glossy black engineered-wood wardrobes with 24K gold trim & gilded handles
 * - Detailed 3D veined botanical potted plants, wall-to-wall glass showers (no bath plants),
 *   toilet flush cisterns, transparent foaming water streams, interactive laundry machine,
 *   boiling kettle, 5s spinning microwave chicken roaster & 5s oven drumsticks baker.
 */
export function buildHouse02Architecture(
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

  const wallMat = mats.champagnePlasterWall;
  setActiveBaseboardAndWall(mats.reddishWoodBaseboard, mats.plasterWall, wallMat);

  // =========================================================================
  // 1. 4TH-FLOOR APARTMENT CORRIDOR THRESHOLD BOUNDS (Zero Outdoor Steps/Yard!)
  // =========================================================================
  colliders.push(
    { id: 'h2_bound_south', minX: -6.8, maxX: 6.8, minZ: 10.8, maxZ: 11.4, active: true },
    { id: 'h2_bound_west_front', minX: -6.8, maxX: 1.25, minZ: 8.65, maxZ: 11.0, active: true },
    { id: 'h2_bound_east_front', minX: 3.75, maxX: 6.8, minZ: 8.65, maxZ: 11.0, active: true },
  );

  // =========================================================================
  // 2. NON-OVERLAPPING STRUCTURAL PLINTH & FLOOR ZONES (Zero Z-Fighting!)
  // =========================================================================
  // Foundation slab underneath apartment footprint (-6.2..+6.2, -8.6..+8.6)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.24, 17.4), mats.stonePaver);
  plinth.position.set(0, -0.125, 0);
  plinth.receiveShadow = true;
  group.add(plinth);

  const addFloorZone = (
    x1: number,
    x2: number,
    z1: number,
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

  // Cream Calacatta Marble Common Areas (Living, Dining, Kitchen, Central Corridor)
  // East Wing Living + Dining + Kitchen: X +0.5..+6.2, Z -4.6..+8.6
  addFloorZone(0.5, 6.2, -4.6, 8.6, mats.calacattaMarbleFloor);
  // Central Corridor: X -0.9..+0.5, Z -3.2..+8.6
  addFloorZone(-0.9, 0.5, -3.2, 8.6, mats.calacattaMarbleFloor);
  // North Corridor Pocket south of North Bath: X -0.9..+3.0, Z -5.2..-3.2 (actually Bed 3 goes to X = +0.5, Z = -3.2, corridor runs Z -5.2..-3.2 at X +0.5..+3.0? Wait: Bed 3 is X -6.2..+0.5, Z -8.6..-3.2; North Bath is X +0.5..+3.0, Z -8.6..-5.2; corridor pocket X +0.5..+3.0, Z -5.2..-4.6)
  addFloorZone(0.5, 3.0, -5.2, -4.6, mats.calacattaMarbleFloor);

  // Dark Espresso-Walnut Hardwood Bedroom Floors (ALL 3 Bedrooms per user rule!)
  // Bedroom 3 (NW): X -6.2..+0.5, Z -8.6..-3.2
  addFloorZone(-6.2, 0.5, -8.6, -3.2, mats.darkBedroomWood);
  // Bedroom 2 (Mid-West): X -6.2..-0.9, Z -3.2..+0.8
  addFloorZone(-6.2, -0.9, -3.2, 0.8, mats.darkBedroomWood);
  // Bedroom 1 / Master (SW): X -6.2..-0.9, Z +3.2..+8.6
  addFloorZone(-6.2, -0.9, 3.2, 8.6, mats.darkBedroomWood);

  // Travertine Stone Bathroom & Utility/Laundry Floors
  // Left Wing Bathroom: X -6.2..-0.9, Z +0.8..+3.2
  addFloorZone(-6.2, -0.9, 0.8, 3.2, mats.travertineTile);
  // North-Center Bathroom: X +0.5..+3.0, Z -8.6..-5.2
  addFloorZone(0.5, 3.0, -8.6, -5.2, mats.travertineTile);
  // NE Utility / Laundry Room: X +3.0..+6.2, Z -8.6..-4.6
  addFloorZone(3.0, 6.2, -8.6, -4.6, mats.travertineTile);

  // =========================================================================
  // 3. APARTMENT CORRIDOR LIGHTING STRIP (Flush Floor-4 Entry — No Outdoor Steps/Canopy!)
  // =========================================================================
  const deckStripMat = new THREE.MeshStandardMaterial({
    color: '#ffe5b0',
    emissive: '#ffbd55',
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const deckLights: THREE.PointLight[] = [];
  let deckLightsOn = true;

  // =========================================================================
  // 4. PERIMETER & INTERIOR WALLS WITH CRIMSON ARCHITECTURAL PARAPET CAPS
  // =========================================================================
  const T_EXT = 0.28;
  const T_INT = 0.2;

  /** Adds a full-height wall AND crowns its top edge with a signature House 02 crimson parapet cap */
  const addCappedWall = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    thickness: number,
    yBottom = 0,
    yTop = WALL_H,
    registerCollider = true,
  ) => {
    const mesh = addWall(group, colliders, x1, z1, x2, z2, thickness, yBottom, yTop, wallMat, registerCollider);
    if (yTop >= WALL_H - 0.05) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz) + 0.04;
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.12, thickness + 0.03),
        mats.crimsonRoofTrim,
      );
      cap.position.set((x1 + x2) / 2, WALL_H + 0.06, (z1 + z2) / 2);
      cap.rotation.y = Math.atan2(-dz, dx);
      cap.castShadow = true;
      group.add(cap);
    }
    return mesh;
  };

  /** Helper: wall segment containing a framed window with optional curtains */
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
      initialDrawn?: boolean;
    };
  }) => {
    const sillY = opts.sillY ?? 0.9;
    const headY = opts.headY ?? 2.52;
    addWall(group, colliders, opts.x1, opts.z1, opts.x2, opts.z2, opts.thickness, 0, sillY, wallMat, true);
    addCappedWall(opts.x1, opts.z1, opts.x2, opts.z2, opts.thickness, headY, WALL_H, false);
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
            initialDrawn: opts.curtain.initialDrawn,
            interactables,
            animated,
            audio,
            registry: curtainRegistry,
          }
        : undefined,
    );
  };

  // --- NORTH EXTERIOR WALL (Z = -8.6, X: -6.2..+6.2) ---
  addCappedWall(-6.2, -8.6, -4.1, -8.6, T_EXT);
  addWallWithWindow({
    x1: -4.1,
    z1: -8.6,
    x2: -1.7,
    z2: -8.6,
    thickness: T_EXT,
    mullions: 3,
    curtain: {
      id: 'h2_curtain_bed3',
      label: 'rèm phòng ngủ 3',
      interiorSide: -1,
      fullFloorDrop: true,
    },
  });
  addCappedWall(-1.7, -8.6, 1.05, -8.6, T_EXT);
  // North Bathroom high frosted window
  addWallWithWindow({
    x1: 1.05,
    z1: -8.6,
    x2: 2.35,
    z2: -8.6,
    thickness: T_EXT,
    sillY: 1.45,
    headY: 2.55,
    mullions: 2,
  });
  addCappedWall(2.35, -8.6, 4.0, -8.6, T_EXT);
  // Laundry room north vent window
  addWallWithWindow({
    x1: 4.0,
    z1: -8.6,
    x2: 5.2,
    z2: -8.6,
    thickness: T_EXT,
    sillY: 1.4,
    headY: 2.55,
    mullions: 2,
  });
  addCappedWall(5.2, -8.6, 6.2, -8.6, T_EXT);

  // --- WEST EXTERIOR WALL (X = -6.2, Z: -8.6..+8.6) ---
  addCappedWall(-6.2, -8.6, -6.2, -2.05, T_EXT);
  // Bedroom 2 West Window
  addWallWithWindow({
    x1: -6.2,
    z1: -2.05,
    x2: -6.2,
    z2: -0.35,
    thickness: T_EXT,
    mullions: 2,
    curtain: {
      id: 'h2_curtain_bed2',
      label: 'rèm phòng ngủ 2',
      interiorSide: -1,
      fullFloorDrop: true,
    },
  });
  addCappedWall(-6.2, -0.35, -6.2, 1.35, T_EXT);
  // Left Bathroom West Window
  addWallWithWindow({
    x1: -6.2,
    z1: 1.35,
    x2: -6.2,
    z2: 2.55,
    thickness: T_EXT,
    sillY: 1.38,
    headY: 2.52,
    mullions: 2,
  });
  addCappedWall(-6.2, 2.55, -6.2, 8.6, T_EXT);

  // --- EAST EXTERIOR WALL (X = +6.2, Z: -8.6..+8.6) ---
  addCappedWall(6.2, -8.6, 6.2, 8.6, T_EXT);

  // --- SOUTH EXTERIOR WALL (Z = +8.6, X: -6.2..+6.2) ---
  // Bedroom 1 (SW) South Window
  addCappedWall(-6.2, 8.6, -4.55, 8.6, T_EXT);
  addWallWithWindow({
    x1: -4.55,
    z1: 8.6,
    x2: -2.15,
    z2: 8.6,
    thickness: T_EXT,
    mullions: 3,
    curtain: {
      id: 'h2_curtain_bed1',
      label: 'rèm phòng ngủ 1',
      interiorSide: 1,
      fullFloorDrop: true,
    },
  });
  addCappedWall(-2.15, 8.6, 1.48, 8.6, T_EXT);
  // WIDE GRAND DOUBLE MAIN FRONT DOOR HEADER (X: 1.48..3.52, 2.04m wide, Z = +8.6)
  addCappedWall(1.48, 8.6, 3.52, 8.6, T_EXT, 2.38, WALL_H, false);
  addCappedWall(3.52, 8.6, 3.85, 8.6, T_EXT);
  // Living SE South Window
  addWallWithWindow({
    x1: 3.85,
    z1: 8.6,
    x2: 5.45,
    z2: 8.6,
    thickness: T_EXT,
    mullions: 2,
    curtain: {
      id: 'h2_curtain_living',
      label: 'rèm phòng khách',
      interiorSide: 1,
      fullFloorDrop: true,
    },
  });
  addCappedWall(5.45, 8.6, 6.2, 8.6, T_EXT);

  // Exterior Crimson Architectural Cladding Band (gives House 02 distinctive crimson villa curb appeal!)
  const addExteriorBand = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) + 0.08;
    const band = new THREE.Mesh(new THREE.BoxGeometry(len, 0.24, 0.34), mats.crimsonRoofTrim);
    band.position.set((x1 + x2) / 2, 3.18, (z1 + z2) / 2);
    band.rotation.y = Math.atan2(-dz, dx);
    group.add(band);
  };
  addExteriorBand(-6.2, -8.6, 6.2, -8.6);
  addExteriorBand(-6.2, 8.6, 6.2, 8.6);
  addExteriorBand(-6.2, -8.6, -6.2, 8.6);
  addExteriorBand(6.2, -8.6, 6.2, 8.6);

  // --- INTERIOR PARTITION WALLS ---
  // 1. Bed 3 South Wall (Z = -3.2): solid from -6.2 to -0.9, then Bed 3 doorway (-0.85..+0.35), stub +0.35..+0.5
  addCappedWall(-6.2, -3.2, -0.85, -3.2, T_INT);
  addCappedWall(-0.85, -3.2, 0.35, -3.2, T_INT, 2.24, WALL_H, false);
  addCappedWall(0.35, -3.2, 0.5, -3.2, T_INT);

  // 2. Bed 2 South Wall / Left Bath North Wall (Z = +0.8, X: -6.2..-0.9)
  addCappedWall(-6.2, 0.8, -0.9, 0.8, T_INT);

  // 3. Left Bath South Wall / Bed 1 North Wall (Z = +3.2, X: -6.2..-0.9)
  addCappedWall(-6.2, 3.2, -0.9, 3.2, T_INT);

  // 4. Corridor West Wall (X = -0.9, Z: -3.2..+8.6) with 3 generous doorways:
  //    - Bed 2 Door: Z -2.75..-1.55 (1.20m)
  //    - Left Bath Door: Z +1.75..+2.77 (1.02m)
  //    - Bed 1 (Master) Door: Z +3.45..+4.65 (1.20m)
  addCappedWall(-0.9, -3.2, -0.9, -2.75, T_INT);
  addCappedWall(-0.9, -2.75, -0.9, -1.55, T_INT, 2.24, WALL_H, false);
  addCappedWall(-0.9, -1.55, -0.9, 1.75, T_INT);
  addCappedWall(-0.9, 1.75, -0.9, 2.77, T_INT, 2.24, WALL_H, false);
  addCappedWall(-0.9, 2.77, -0.9, 3.45, T_INT);
  addCappedWall(-0.9, 3.45, -0.9, 4.65, T_INT, 2.24, WALL_H, false);
  addCappedWall(-0.9, 4.65, -0.9, 8.6, T_INT);

  // 5. Corridor East Wall (X = +0.5, Z: -8.6..+8.6)
  //    - North Bath West Wall: Z -8.6..-6.52, North Bath Door: Z -6.52..-5.50 (1.02m), stub -5.50..-4.6
  //    - Open North Corridor-to-Kitchen passage: Z -4.6..-3.45 (1.15m open!)
  //    - Fridge Backing Wall: Z -3.45..-1.25
  //    - Wide Living/Dining Open Archway: Z -1.25..+3.1 (4.35m wide!)
  // Open foyer: wall immediately LEFT upon entering the main front door (X = +0.5, Z +3.1..+8.6) is intentionally REMOVED!
  addCappedWall(0.5, -8.6, 0.5, -6.52, T_INT);
  addCappedWall(0.5, -6.52, 0.5, -5.5, T_INT, 2.24, WALL_H, false);
  addCappedWall(0.5, -5.5, 0.5, -4.6, T_INT);
  addCappedWall(0.5, -4.6, 0.5, -3.45, T_INT, 2.42, WALL_H, false);
  addCappedWall(0.5, -3.45, 0.5, -1.25, T_INT);
  addCappedWall(0.5, -1.25, 0.5, 3.1, T_INT, 2.65, WALL_H, false);

  // 6. North-Center Bathroom South & East Walls
  addCappedWall(0.5, -5.2, 3.0, -5.2, T_INT);
  addCappedWall(3.0, -8.6, 3.0, -5.2, T_INT);

  // 7. NE Utility / Laundry Room South Wall (Z = -4.6) with Laundry Door (X: 3.18..4.20)
  addCappedWall(3.0, -5.2, 3.0, -4.6, T_INT);
  addCappedWall(3.0, -4.6, 3.18, -4.6, T_INT);
  addCappedWall(3.18, -4.6, 4.2, -4.6, T_INT, 2.24, WALL_H, false);
  addCappedWall(4.2, -4.6, 6.2, -4.6, T_INT);

  // =========================================================================
  // 5. ALL FAUX-WOOD INTERACTIVE HINGED DOORS (Wide & Clear of Obstacles!)
  // =========================================================================
  // GRAND DOUBLE-LEAF ORNATE CARVED DARK REDDISH-BROWN MAHOGANY FRONT DOOR (X: 1.48..3.52, 2.04m wide!)
  const doubleDoorFrameTop = new THREE.Mesh(rBox(2.14, 0.1, 0.3, 0.015, 2), mats.mahoganyOrnateDoor);
  doubleDoorFrameTop.position.set(2.5, 2.34, 8.6);
  const doubleDoorJambL = new THREE.Mesh(rBox(0.08, 2.38, 0.3, 0.012, 2), mats.mahoganyOrnateDoor);
  doubleDoorJambL.position.set(1.48, 1.19, 8.6);
  const doubleDoorJambR = doubleDoorJambL.clone();
  doubleDoorJambR.position.x = 3.52;
  group.add(doubleDoorFrameTop, doubleDoorJambL, doubleDoorJambR);

  const leafW = 0.99;
  const leafH = 2.32;
  const mainPivotL = new THREE.Group();
  mainPivotL.position.set(1.51, 0, 8.6);
  const mainPivotR = new THREE.Group();
  mainPivotR.position.set(3.49, 0, 8.6);
  group.add(mainPivotL, mainPivotR);

  const buildOrnateLeaf = (pivot: THREE.Group, dir: number): THREE.Mesh[] => {
    const cx = dir * (leafW / 2);
    const leaf = new THREE.Mesh(rBox(leafW - 0.01, leafH, 0.068, 0.014, 2), mats.mahoganyOrnateDoor);
    leaf.position.set(cx, leafH / 2, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    // Raised beveled carved panels, 24K gold perimeter borders & ornate floral rosette medallions on both exterior & interior faces!
    [-1, 1].forEach((side) => {
      const fz = side * 0.036;
      const borderW = leafW - 0.18;
      const borderH = leafH - 0.22;
      const gTop = new THREE.Mesh(new THREE.BoxGeometry(borderW, 0.022, 0.012), mats.polishedGold);
      gTop.position.set(cx, leafH / 2 + borderH / 2, fz);
      const gBot = gTop.clone();
      gBot.position.y = leafH / 2 - borderH / 2;
      const gL = new THREE.Mesh(new THREE.BoxGeometry(0.022, borderH, 0.012), mats.polishedGold);
      gL.position.set(cx - borderW / 2, leafH / 2, fz);
      const gR = gL.clone();
      gR.position.x = cx + borderW / 2;

      // Upper & lower recessed molded mahogany panels framed in shimmering gold
      [1.62, 0.68].forEach((py) => {
        const panelBox = new THREE.Mesh(rBox(borderW - 0.14, 0.64, 0.018, 0.012, 2), mats.mahoganyOrnateDoor);
        panelBox.position.set(cx, py, fz + side * 0.004);
        const panelGold = new THREE.Mesh(new THREE.BoxGeometry(borderW - 0.1, 0.68, 0.008), mats.polishedGold);
        panelGold.position.set(cx, py, fz + side * 0.002);
        const diamond = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.016), mats.polishedGold);
        diamond.rotation.z = Math.PI / 4;
        diamond.position.set(cx, py, fz + side * 0.012);
        const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.018, 12), mats.mahoganyOrnateDoor);
        rosette.rotation.x = Math.PI / 2;
        rosette.position.set(cx, py, fz + side * 0.016);
        pivot.add(panelGold, panelBox, diamond, rosette);
      });

      // Ornate curved brass pull handle near center seam
      const hx = dir * (leafW - 0.12);
      const pullBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 12), mats.polishedGold);
      pullBar.position.set(hx, 1.08, side * 0.072);
      const pullPlate = new THREE.Mesh(rBox(0.052, 0.52, 0.01, 0.006, 2), mats.polishedGold);
      pullPlate.position.set(hx, 1.08, side * 0.042);
      [-0.16, 0.16].forEach((oy) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.04, 8), mats.polishedGold);
        post.rotation.x = Math.PI / 2;
        post.position.set(hx, 1.08 + oy, side * 0.056);
        pivot.add(post);
      });
      pivot.add(gTop, gBot, gL, gR, pullPlate, pullBar);
    });
    const hProxy = addHandleHitProxy(pivot, dir * (leafW - 0.12), 1.08, 0, 0.24, 0.72, 0.24);
    return [hProxy];
  };

  buildOrnateLeaf(mainPivotL, 1);
  buildOrnateLeaf(mainPivotR, -1);
  // Hide main entrance door leaves once inside the apartment ("Khi đã vào phòng cần ẩn cửa chính đi")
  mainPivotL.visible = false;
  mainPivotR.visible = false;
  const mainDoorCol: ColliderBox = {
    id: 'h2_door_main_entry_col',
    minX: 1.48,
    maxX: 3.52,
    minZ: 8.46,
    maxZ: 8.74,
    active: false,
  };
  colliders.push(mainDoorCol);

  // Bedroom 1 (SW Master) Door (X = -0.9, Z: 3.45..4.65)
  createHingedDoor({
    id: 'h2_door_bed1',
    label: 'cửa phòng ngủ 1',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-0.9, 0, 3.47),
    width: 1.16,
    height: 2.22,
    baseRotY: -Math.PI / 2,
    openAngleDelta: -Math.PI * 0.54,
    colliderBounds: { minX: -1.02, maxX: -0.78, minZ: 3.45, maxZ: 4.65 },
  });

  // Left Wing Bathroom Door (X = -0.9, Z: 1.75..2.77) — swings outward clear of vanity sink!
  createHingedDoor({
    id: 'h2_door_left_bath',
    label: 'cửa phòng tắm 1',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-0.9, 0, 2.75),
    width: 0.98,
    height: 2.22,
    baseRotY: Math.PI / 2,
    openAngleDelta: -Math.PI * 0.54,
    colliderBounds: { minX: -1.02, maxX: -0.78, minZ: 1.75, maxZ: 2.77 },
  });

  // Bedroom 2 (Mid-West) Door (X = -0.9, Z: -2.75..-1.55)
  createHingedDoor({
    id: 'h2_door_bed2',
    label: 'cửa phòng ngủ 2',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-0.9, 0, -2.73),
    width: 1.16,
    height: 2.22,
    baseRotY: -Math.PI / 2,
    openAngleDelta: -Math.PI * 0.54,
    colliderBounds: { minX: -1.02, maxX: -0.78, minZ: -2.75, maxZ: -1.55 },
  });

  // Bedroom 3 (NW) Door (Z = -3.2, X: -0.85..+0.35)
  createHingedDoor({
    id: 'h2_door_bed3',
    label: 'cửa phòng ngủ 3',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-0.83, 0, -3.2),
    width: 1.16,
    height: 2.22,
    baseRotY: 0,
    openAngleDelta: Math.PI * 0.54,
    colliderBounds: { minX: -0.85, maxX: 0.35, minZ: -3.32, maxZ: -3.08 },
  });

  // North-Center Bathroom Door (X = +0.5, Z: -6.52..-5.50) — swings outward clear of shower & vanity
  createHingedDoor({
    id: 'h2_door_north_bath',
    label: 'cửa phòng tắm 2',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(0.5, 0, -6.5),
    width: 0.98,
    height: 2.22,
    baseRotY: -Math.PI / 2,
    openAngleDelta: -Math.PI * 0.54,
    colliderBounds: { minX: 0.38, maxX: 0.62, minZ: -6.52, maxZ: -5.5 },
  });

  // NE Utility / Laundry Room Door (Z = -4.6, X: 3.18..4.20)
  createHingedDoor({
    id: 'h2_door_laundry',
    label: 'cửa phòng giặt',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(3.2, 0, -4.6),
    width: 0.98,
    height: 2.22,
    baseRotY: 0,
    openAngleDelta: Math.PI * 0.54,
    colliderBounds: { minX: 3.18, maxX: 4.2, minZ: -4.72, maxZ: -4.48 },
  });

  // =========================================================================
  // 6. RECESSED GYPSUM LED COFFER CEILINGS & MEDITERRANEAN TERRACOTTA ROOF
  // =========================================================================
  const ceilingSlab = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.14, 17.4), mats.ceilingWhite);
  ceilingSlab.position.set(0, WALL_H + 0.08, 0);
  ceilingSlab.receiveShadow = true;
  ceilingGroup.add(ceilingSlab);

  const coveLedMat = new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: '#ffd285',
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  const addRecessedCeilingCoffer = (cx: number, cz: number, w: number, d: number, margin = 0.42) => {
    const dropH = 0.15;
    const dropY = WALL_H - dropH / 2;
    const innerW = Math.max(0.6, w - margin * 2);
    const innerD = Math.max(0.6, d - margin * 2);

    const nB = new THREE.Mesh(new THREE.BoxGeometry(w, dropH, margin), mats.ceilingWhite);
    nB.position.set(cx, dropY, cz - d / 2 + margin / 2);
    const sB = new THREE.Mesh(new THREE.BoxGeometry(w, dropH, margin), mats.ceilingWhite);
    sB.position.set(cx, dropY, cz + d / 2 - margin / 2);
    const wB = new THREE.Mesh(new THREE.BoxGeometry(margin, dropH, innerD), mats.ceilingWhite);
    wB.position.set(cx - w / 2 + margin / 2, dropY, cz);
    const eB = new THREE.Mesh(new THREE.BoxGeometry(margin, dropH, innerD), mats.ceilingWhite);
    eB.position.set(cx + w / 2 - margin / 2, dropY, cz);
    ceilingGroup.add(nB, sB, wB, eB);

    const stripY = WALL_H - 0.06;
    const nStrip = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.025, 0.022), coveLedMat);
    nStrip.position.set(cx, stripY, cz - innerD / 2 + 0.01);
    const sStrip = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.025, 0.022), coveLedMat);
    sStrip.position.set(cx, stripY, cz + innerD / 2 - 0.01);
    const wStrip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.025, innerD), coveLedMat);
    wStrip.position.set(cx - innerW / 2 + 0.01, stripY, cz);
    const eStrip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.025, innerD), coveLedMat);
    eStrip.position.set(cx + innerW / 2 - 0.01, stripY, cz);
    ceilingGroup.add(nStrip, sStrip, wStrip, eStrip);
  };

  // Recessed LED gypsum ceiling coffers across major rooms
  addRecessedCeilingCoffer(3.35, 5.8, 5.4, 5.2, 0.45); // Living
  addRecessedCeilingCoffer(3.35, 1.2, 5.4, 3.4, 0.4); // Dining
  addRecessedCeilingCoffer(3.35, -2.6, 5.4, 3.6, 0.4); // Kitchen
  addRecessedCeilingCoffer(-3.55, 5.9, 5.0, 5.0, 0.42); // Bedroom 1
  addRecessedCeilingCoffer(-3.55, -1.2, 5.0, 3.6, 0.4); // Bedroom 2
  addRecessedCeilingCoffer(-2.85, -5.9, 6.2, 5.0, 0.42); // Bedroom 3

  // Prevent ceiling fixtures & soffits from casting dark shadow halos
  ceilingGroup.traverse((o) => {
    o.userData.noCastShadow = true;
    o.castShadow = false;
  });

  // Floor 4 Corridor outside Main Entrance Door + Dark Misty Void outside all Curtained Windows!
  group.add(
    createNightGardenAndCityBackdrop(mats, {
      minX: -6.2,
      maxX: 6.2,
      minZ: -8.6,
      maxZ: 8.6,
      frontEntryMinX: 1.4,
      frontEntryMaxX: 3.6,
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
      deckStripMat.emissiveIntensity = on ? 1.5 : 0.05;
    },
    isDeckLightsOn: () => deckLightsOn,
    setAllCurtains: (drawn) => {
      curtainRegistry.forEach((c) => c.setDrawn(drawn));
    },
    areCurtainsDrawn: () => curtainRegistry.some((c) => c.isDrawn()),
  };
}

export function buildHouse02Furniture(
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

  // =========================================================================
  // 1. LIVING ROOM (SE: X +0.5..+6.2, Z +3.0..+8.6)
  // =========================================================================
  // Ornate Crimson-Cream-Gold Medallion Living Area Rug unique to House 02
  const livingRug = new THREE.Mesh(rBox(3.75, 0.018, 4.15, 0.008, 2), mats.rugOrnateCrimson);
  livingRug.position.set(3.45, 0.01, 5.75);
  livingRug.receiveShadow = true;
  livingRug.userData.noCastShadow = true;
  group.add(livingRug);

  // CRIMSON VELVET L-SECTIONAL SOFA on West side (X = 1.65, Z = 5.65), facing EAST toward coffee table & TV!
  const sofaGroup = new THREE.Group();
  sofaGroup.position.set(1.65, 0, 5.65);

  // Dark walnut low plinth base & brass feet
  const sofaPlinthMain = new THREE.Mesh(rBox(0.92, 0.14, 3.15, 0.02, 2), mats.walnutDark);
  sofaPlinthMain.position.set(0, 0.11, 0);
  const sofaPlinthChaise = new THREE.Mesh(rBox(0.75, 0.14, 1.05, 0.02, 2), mats.walnutDark);
  sofaPlinthChaise.position.set(0.74, 0.11, 1.05);
  sofaGroup.add(sofaPlinthMain, sofaPlinthChaise);

  // Plush crimson velvet seat cushions (3 main seats + L-chaise extension at South end)
  [-1.0, 0, 1.0].forEach((cz) => {
    const cushion = new THREE.Mesh(rBox(0.88, 0.25, 0.98, 0.055, 3), mats.velvetCrimson);
    cushion.position.set(0.05, 0.3, cz);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    sofaGroup.add(cushion);
  });
  const chaiseCushion = new THREE.Mesh(rBox(0.78, 0.25, 1.0, 0.055, 3), mats.velvetCrimson);
  chaiseCushion.position.set(0.76, 0.3, 1.02);
  chaiseCushion.castShadow = true;
  chaiseCushion.receiveShadow = true;
  sofaGroup.add(chaiseCushion);

  // Sculpted West backrest along -X so the seated user faces EAST (+X) directly at table & Smart TV!
  const sofaBack = new THREE.Mesh(rBox(0.28, 0.66, 3.22, 0.06, 3), mats.velvetCrimson);
  sofaBack.position.set(-0.34, 0.56, 0);
  sofaBack.castShadow = true;
  const sofaArmN = new THREE.Mesh(rBox(0.96, 0.44, 0.22, 0.05, 3), mats.velvetCrimson);
  sofaArmN.position.set(0.02, 0.46, -1.52);
  sofaArmN.castShadow = true;
  const sofaArmS = new THREE.Mesh(rBox(1.56, 0.44, 0.22, 0.05, 3), mats.velvetCrimson);
  sofaArmS.position.set(0.32, 0.46, 1.52);
  sofaArmS.castShadow = true;
  sofaGroup.add(sofaBack, sofaArmN, sofaArmS);

  // 4 Cream & Sand Linen Accent Throw Pillows tucked neatly against West backrest
  [
    { z: -0.95, ry: 0.2, mat: mats.linenCream },
    { z: -0.45, ry: -0.15, mat: mats.linenSand },
    { z: 0.55, ry: 0.18, mat: mats.linenCream },
    { z: 1.05, ry: -0.22, mat: mats.linenSand },
  ].forEach((p) => {
    const pillow = new THREE.Mesh(rBox(0.16, 0.34, 0.36, 0.05, 3), p.mat);
    pillow.position.set(-0.14, 0.57, p.z);
    pillow.rotation.set(0, p.ry, -0.22);
    pillow.castShadow = true;
    sofaGroup.add(pillow);
  });
  sofaGroup.add(createContactShadow(mats, 1.9, 3.45, 0.024, 0.52));
  group.add(sofaGroup);

  colliders.push({ id: 'h2_sofa_main', minX: 1.15, maxX: 2.25, minZ: 4.02, maxZ: 7.28, active: true });
  colliders.push({ id: 'h2_sofa_chaise', minX: 2.15, maxX: 2.86, minZ: 6.1, maxZ: 7.28, active: true });

  interactables.push({
    id: 'h2_living_sofa',
    name: 'Sofa chữ L nhung đỏ',
    category: 'seat',
    hitMeshes: [sofaBack, chaiseCushion],
    maxDistance: 1.85,
    getPrompt: () => 'Ngồi lên sofa phòng khách',
    interact: () => {
      callbacks.onEnterPosture({
        kind: 'sitting',
        label: 'Đang ngồi trên sofa phòng khách',
        targetPos: new THREE.Vector3(1.82, 1.1, 5.55),
        lookTarget: new THREE.Vector3(5.8, 1.25, 5.55),
        returnPos: new THREE.Vector3(2.65, 1.65, 5.15),
        returnYaw: -Math.PI / 2,
      });
    },
  });

  // RECTANGULAR WALNUT COFFEE TABLE (Center of Living Rug: 3.62, 0, 5.65)
  const coffeeGroup = new THREE.Group();
  coffeeGroup.position.set(3.62, 0, 5.65);
  const ctTop = new THREE.Mesh(rBox(0.86, 0.06, 1.48, 0.02, 3), mats.walnutWood);
  ctTop.position.y = 0.42;
  ctTop.castShadow = true;
  ctTop.receiveShadow = true;
  const ctShelf = new THREE.Mesh(rBox(0.76, 0.035, 1.34, 0.012, 2), mats.walnutDark);
  ctShelf.position.y = 0.16;
  coffeeGroup.add(ctTop, ctShelf);
  [
    [-0.36, -0.64],
    [0.36, -0.64],
    [-0.36, 0.64],
    [0.36, 0.64],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(rBox(0.055, 0.4, 0.055, 0.012, 2), mats.walnutDark);
    leg.position.set(lx, 0.2, lz);
    coffeeGroup.add(leg);
  });
  // Sleek low walnut + gold console table tucked right behind the crimson L-sofa backrest for the open foyer entrance!
  const foyerConsole = new THREE.Group();
  foyerConsole.position.set(1.0, 0, 5.65);
  const fcTop = new THREE.Mesh(rBox(0.32, 0.045, 2.75, 0.012, 2), mats.walnutDark);
  fcTop.position.y = 0.72;
  fcTop.castShadow = true;
  const fcGold = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.014, 2.7), mats.polishedGold);
  fcGold.position.y = 0.695;
  [-1.18, 0, 1.18].forEach((cz) => {
    const leg = new THREE.Mesh(rBox(0.24, 0.69, 0.04, 0.008, 2), mats.walnutDark);
    leg.position.set(0, 0.345, cz);
    foyerConsole.add(leg);
  });
  const fcVase = createOrnamentalVase(mats, 0.78);
  fcVase.position.set(0, 0.742, -0.78);
  foyerConsole.add(fcTop, fcGold, fcVase);
  group.add(foyerConsole);
  colliders.push({ id: 'h2_foyer_console', minX: 0.8, maxX: 1.18, minZ: 4.25, maxZ: 7.05, active: true });

  // Decorative tabletop mini botanical plant bowl shifted North to leave centerpiece space for porcelain tea set
  const tablePlant = createPottedPlant(mats, 0.34, 'ceramic', 'monstera');
  tablePlant.position.set(0, 0.45, -0.54);
  coffeeGroup.add(tablePlant, createContactShadow(mats, 1.06, 1.68, 0.024, 0.48));
  group.add(coffeeGroup);
  colliders.push({ id: 'h2_coffee_table', minX: 3.16, maxX: 4.08, minZ: 4.88, maxZ: 6.42, active: true });

  // MATCHING MODERN BLOCK CRIMSON VELVET ARMCHAIR at SE (4.48, 0, 7.55, facing NW toward coffee table & sofa!)
  group.add(
    createBarrelArmchair({
      id: 'h2_living_armchair',
      label: 'ghế đơn nhung đỏ',
      pos: new THREE.Vector3(4.48, 0, 7.55),
      rotY: -Math.PI * 0.78, // seat opens NW toward coffee table & TV
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.velvetCrimson,
      style: 'modern_block',
    }),
  );

  // STANDING FLOOR LAMP at Living NW Corner (1.02, 0, 3.48)
  const floorLamp = new THREE.Group();
  floorLamp.position.set(1.02, 0, 3.48);
  const flBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.045, 18), mats.brushedBrass);
  flBase.position.y = 0.022;
  const flPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.48, 12), mats.brushedBrass);
  flPole.position.y = 0.76;
  const flShadeMat = new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: '#ffcf7d',
    emissiveIntensity: 2.1,
    roughness: 0.35,
  });
  const flShade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.34, 22), flShadeMat);
  flShade.position.y = 1.56;
  flShade.castShadow = true;
  const flLight = new THREE.PointLight(0xffd78c, 1.45, 5.5, 2);
  flLight.position.set(0, 1.54, 0);
  interiorLights.push(flLight);
  floorLamp.add(flBase, flPole, flShade, flLight, createContactShadow(mats, 0.5, 0.5, 0.015, 0.42));
  group.add(floorLamp);

  let flOn = true;
  const setFlOn = (on: boolean) => {
    flOn = on;
    flLight.intensity = on ? 1.45 : 0;
    flShadeMat.emissiveIntensity = on ? 2.1 : 0.05;
  };
  lightRegistry.push({ set: setFlOn, isOn: () => flOn });
  interactables.push({
    id: 'h2_floor_lamp',
    name: 'Đèn đứng phòng khách',
    category: 'light',
    hitMeshes: [flShade, flPole],
    maxDistance: 1.7,
    getVerb: () => (flOn ? 'Tắt' : 'Bật'),
    getPrompt: () => (flOn ? 'Tắt đèn đứng phòng khách' : 'Bật đèn đứng phòng khách'),
    interact: () => {
      setFlOn(!flOn);
      audio.playSwitch(flOn);
    },
  });

  // EAST WALL FLUTED WOOD TV CONSOLE & INTERACTIVE 75" SMART TV (X = 5.95, Z = 5.65)
  const tvWall = new THREE.Group();
  tvWall.position.set(5.98, 0, 5.65);
  tvWall.rotation.y = -Math.PI / 2;

  const flutedBack = new THREE.Mesh(rBox(3.4, 2.55, 0.06, 0.012, 2), mats.walnutWood);
  flutedBack.position.set(0, 1.42, -0.02);
  flutedBack.receiveShadow = true;
  const mediaConsole = new THREE.Mesh(rBox(3.15, 0.44, 0.46, 0.02, 3), mats.walnutWood);
  mediaConsole.position.set(0, 0.28, 0.22);
  mediaConsole.castShadow = true;
  mediaConsole.receiveShadow = true;
  // Gold inlay horizontal strip on media console
  const consoleGoldLine = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.018, 0.47), mats.polishedGold);
  consoleGoldLine.position.set(0, 0.44, 0.22);

  const tvFrame = new THREE.Mesh(rBox(1.88, 1.08, 0.055, 0.012, 2), mats.matteBlackMetal);
  tvFrame.position.set(0, 1.46, 0.05);
  tvFrame.castShadow = true;
  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 512;
  tvCanvas.height = 288;
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.colorSpace = THREE.SRGBColorSpace;
  drawTvFrame(tvCanvas, tvTex, true, 0, 0, 'house_02');
  const tvScreenMat = new THREE.MeshStandardMaterial({
    map: tvTex,
    emissive: '#ffffff',
    emissiveMap: tvTex,
    emissiveIntensity: 0.75,
    roughness: 0.18,
  });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.98), tvScreenMat);
  tvScreen.position.set(0, 1.46, 0.08);
  const tvGlowLight = new THREE.PointLight(0xffb580, 0.65, 4.6, 2);
  tvGlowLight.position.set(0, 1.46, 0.55);

  tvWall.add(flutedBack, mediaConsole, consoleGoldLine, tvFrame, tvScreen, tvGlowLight);
  group.add(tvWall);
  colliders.push({ id: 'h2_tv_console', minX: 5.42, maxX: 6.18, minZ: 4.02, maxZ: 7.28, active: true });

  // Hi-Fi Disc Player with Blinking Rhythm LEDs + 2 Random Upright Rectangular Speakers on TV Console
  createTvMusicSystem({
    idPrefix: 'h2_tv_music',
    houseId: 'house_02',
    parent: tvWall,
    playerPos: [0, 0.502, 0.24],
    speakerLeftPos: [-1.06, 0.502, 0.22],
    speakerRightPos: [1.06, 0.502, 0.22],
    rotY: 0,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  let livingTvOn = true;
  let livingTvChannel = 0;
  let tvFrameAccum = 0;
  const toggleLivingTv = () => {
    if (!livingTvOn) {
      livingTvOn = true;
      livingTvChannel = 0;
    } else if (livingTvChannel < 2) {
      livingTvChannel++;
    } else {
      livingTvOn = false;
    }
    const musicActive = getActiveTvMusicOverlay() !== null;
    tvScreenMat.emissiveIntensity = livingTvOn || musicActive ? 0.78 : 0.02;
    tvGlowLight.intensity = livingTvOn || musicActive ? 0.65 : 0;
    drawTvFrame(tvCanvas, tvTex, livingTvOn, livingTvChannel, performance.now() * 0.001, 'house_02');
    audio.playSwitch(livingTvOn);
    callbacks.onToast(livingTvOn ? `Smart TV: Kênh ${livingTvChannel + 1}` : 'Đã tắt Smart TV phòng khách');
  };
  animated.push({
    update: (dt, elapsed) => {
      const musicActive = getActiveTvMusicOverlay() !== null;
      tvScreenMat.emissiveIntensity = livingTvOn || musicActive ? 0.78 : 0.02;
      tvGlowLight.intensity = livingTvOn || musicActive ? 0.65 : 0;
      if (!livingTvOn && !musicActive) return;
      tvFrameAccum += dt;
      if (tvFrameAccum > (musicActive ? 0.08 : 0.25)) {
        tvFrameAccum = 0;
        drawTvFrame(tvCanvas, tvTex, livingTvOn, livingTvChannel, elapsed, 'house_02');
      }
    },
  });
  interactables.push({
    id: 'h2_living_tv',
    name: 'Smart TV 75" phòng khách',
    category: 'appliance',
    hitMeshes: [tvScreen, tvFrame],
    maxDistance: 1.9,
    getVerb: () => (livingTvOn ? 'Dùng' : 'Bật'),
    getPrompt: () => (livingTvOn ? 'Đổi kênh / Tắt Smart TV' : 'Bật Smart TV phòng khách'),
    interact: toggleLivingTv,
  });

  // Diverse Botanical Potted Plants in Living Room (safely clear of walls!)
  const livPlantN = createPottedPlant(mats, 0.96, 'wood', 'palm');
  livPlantN.position.set(5.5, 0, 3.68);
  const livPlantS = createPottedPlant(mats, 0.92, 'ceramic', 'ficus');
  livPlantS.position.set(5.48, 0, 7.62);
  const livPlantSW = createPottedPlant(mats, 0.82, 'terracotta', 'snake');
  livPlantSW.position.set(4.92, 0, 7.96);
  group.add(livPlantN, livPlantS, livPlantSW);

  // Relocated Wall-lit Gallery Artwork mounted cleanly on Corridor West Wall facing the open foyer entrance! (zero floating!)
  const livingArt = createFramedArt(mats, 0, 1.25, 0.88, !isSoftwareGl, 'house_02');
  livingArt.position.set(-0.74, 1.72, 6.6);
  livingArt.rotation.y = Math.PI / 2;
  group.add(livingArt);

  // =========================================================================
  // 2. DINING ROOM (East-Center: X +0.5..+6.2, Z -0.6..+3.0)
  // =========================================================================
  const diningGroup = new THREE.Group();
  diningGroup.position.set(3.22, 0, 1.38);

  const dTop = new THREE.Mesh(rBox(2.08, 0.065, 1.06, 0.022, 3), mats.walnutWood);
  dTop.position.y = 0.765;
  dTop.castShadow = true;
  dTop.receiveShadow = true;
  diningGroup.add(dTop);

  // Sculpted warm oak tapered legs & horizontal stretchers
  [
    [-0.86, -0.4],
    [0.86, -0.4],
    [-0.86, 0.4],
    [0.86, 0.4],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.74, 10), mats.walnutDark);
    leg.position.set(lx, 0.37, lz);
    leg.castShadow = true;
    diningGroup.add(leg);
  });

  // Floral Centerpiece Vase on Dining Table
  const dVase = createOrnamentalVase(mats, 0.9);
  dVase.position.set(0, 0.798, 0);
  const flowerLeaves = createPottedPlant(mats, 0.22, 'ceramic');
  flowerLeaves.position.set(0, 0.94, 0);
  diningGroup.add(dVase, flowerLeaves, createContactShadow(mats, 2.35, 1.3, 0.008, 0.5));
  group.add(diningGroup);
  colliders.push({ id: 'h2_dining_table', minX: 2.12, maxX: 4.32, minZ: 0.82, maxZ: 1.94, active: true });

  // 6 Crimson Velvet Dining Chairs (2 North, 2 South, 1 West, 1 East — all sit-interactive!)
  const chairSpecs: { x: number; z: number; ry: number; idx: number }[] = [
    { x: 2.72, z: 0.62, ry: 0, idx: 1 },
    { x: 3.72, z: 0.62, ry: 0, idx: 2 },
    { x: 2.72, z: 2.14, ry: Math.PI, idx: 3 },
    { x: 3.72, z: 2.14, ry: Math.PI, idx: 4 },
    { x: 1.92, z: 1.38, ry: Math.PI / 2, idx: 5 },
    { x: 4.52, z: 1.38, ry: -Math.PI / 2, idx: 6 },
  ];
  chairSpecs.forEach((cs) => {
    const ch = new THREE.Group();
    ch.position.set(cs.x, 0, cs.z);
    ch.rotation.y = cs.ry;
    [
      [-0.19, -0.18],
      [0.19, -0.18],
      [-0.19, 0.18],
      [0.19, 0.18],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.013, 0.44, 8), mats.walnutDark);
      leg.position.set(lx, 0.22, lz);
      ch.add(leg);
    });
    const seat = new THREE.Mesh(rBox(0.46, 0.08, 0.45, 0.025, 3), mats.velvetCrimson);
    seat.position.y = 0.47;
    seat.castShadow = true;
    const back = new THREE.Mesh(rBox(0.45, 0.42, 0.075, 0.025, 3), mats.velvetCrimson);
    back.position.set(0, 0.72, -0.2);
    back.castShadow = true;
    ch.add(seat, back, createContactShadow(mats, 0.56, 0.56, 0.006, 0.36));
    group.add(ch);

    const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), cs.ry);
    interactables.push({
      id: `h2_dining_chair_${cs.idx}`,
      name: `Ghế ăn ${cs.idx}`,
      category: 'seat',
      hitMeshes: [seat, back],
      maxDistance: 1.7,
      getPrompt: () => `Ngồi lên ghế bàn ăn`,
      interact: () => {
        callbacks.onEnterPosture({
          kind: 'sitting',
          label: 'Đang ngồi tại bàn ăn',
          targetPos: new THREE.Vector3(cs.x, 1.14, cs.z),
          lookTarget: new THREE.Vector3(3.22, 1.02, 1.38),
          returnPos: new THREE.Vector3(cs.x - fwd.x * 0.7, 1.65, cs.z - fwd.z * 0.7),
          returnYaw: cs.ry,
        });
      },
    });
  });

  // Framed Artwork on East Dining Wall (X = 6.02, Z = 1.38) — House 02 distinct warm crimson gallery collection
  const diningArt = createFramedArt(mats, 1, 1.45, 0.9, false, 'house_02');
  diningArt.position.set(6.02, 1.72, 1.38);
  diningArt.rotation.y = -Math.PI / 2;
  group.add(diningArt);

  // =========================================================================
  // 3. KITCHEN & BREAKFAST BAR (X +0.5..+6.2, Z -4.6..-0.6)
  // =========================================================================
  // --- A. BUILT-IN DOUBLE-DOOR STAINLESS REFRIGERATOR FLUSH AGAINST WEST KITCHEN WALL (X = 0.99, back = 0.62, wall face = 0.60!) ---
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(0.99, 0, -2.35);
  fridgeGroup.rotation.y = Math.PI / 2; // local +Z faces East (+X) into Kitchen!

  const fBack = new THREE.Mesh(rBox(0.92, 2.04, 0.08, 0.015, 2), mats.stainlessSteel);
  fBack.position.set(0, 1.02, -0.34);
  const fLeft = new THREE.Mesh(rBox(0.06, 2.04, 0.74, 0.012, 2), mats.stainlessSteel);
  fLeft.position.set(-0.43, 1.02, 0);
  const fRight = new THREE.Mesh(rBox(0.06, 2.04, 0.74, 0.012, 2), mats.stainlessSteel);
  fRight.position.set(0.43, 1.02, 0);
  const fTop = new THREE.Mesh(rBox(0.92, 0.08, 0.74, 0.015, 2), mats.stainlessSteel);
  fTop.position.set(0, 2.0, 0);
  const fBottom = new THREE.Mesh(rBox(0.92, 0.2, 0.74, 0.015, 2), mats.stainlessSteel);
  fBottom.position.set(0, 0.1, 0);
  // Crisp white chilled interior liner + 3 glass shelves at exact world Y = 1.54, 1.12, 0.68
  const fInnerBack = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.76, 0.02), mats.ceramicWhite);
  fInnerBack.position.set(0, 1.08, -0.29);
  fridgeGroup.add(fBack, fLeft, fRight, fTop, fBottom, fInnerBack);

  [0.68, 1.12, 1.54].forEach((sy) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.024, 0.56), mats.frostedGlass);
    shelf.position.set(0, sy, -0.02);
    fridgeGroup.add(shelf);
  });

  const fridgeLight = new THREE.PointLight(0xe6f7ff, 0, 2.8, 2);
  fridgeLight.position.set(0, 1.86, 0.08);
  fridgeGroup.add(fridgeLight);

  // Left & Right hinged stainless fridge doors + ice dispenser + brushed handles
  const fDoorLPivot = new THREE.Group();
  fDoorLPivot.position.set(-0.45, 0, 0.37);
  const fDoorL = new THREE.Mesh(rBox(0.44, 1.96, 0.06, 0.014, 2), mats.stainlessSteel);
  fDoorL.position.set(0.22, 1.02, 0);
  fDoorL.castShadow = true;
  const fHandleL = new THREE.Mesh(rBox(0.026, 0.62, 0.04, 0.008, 2), mats.chrome);
  fHandleL.position.set(0.39, 1.18, 0.045);
  const icePanel = new THREE.Mesh(rBox(0.18, 0.34, 0.02, 0.01, 2), mats.matteBlackMetal);
  icePanel.position.set(0.22, 1.24, 0.032);
  fDoorLPivot.add(fDoorL, fHandleL, icePanel);

  const fDoorRPivot = new THREE.Group();
  fDoorRPivot.position.set(0.45, 0, 0.37);
  const fDoorR = new THREE.Mesh(rBox(0.44, 1.96, 0.06, 0.014, 2), mats.stainlessSteel);
  fDoorR.position.set(-0.22, 1.02, 0);
  fDoorR.castShadow = true;
  const fHandleR = new THREE.Mesh(rBox(0.026, 0.62, 0.04, 0.008, 2), mats.chrome);
  fHandleR.position.set(-0.39, 1.18, 0.045);
  fDoorRPivot.add(fDoorR, fHandleR);

  const fHandleLProxy = addHandleHitProxy(fDoorLPivot, 0.39, 1.18, 0.045, 0.16, 0.72, 0.16);
  const fHandleRProxy = addHandleHitProxy(fDoorRPivot, -0.39, 1.18, 0.045, 0.16, 0.72, 0.16);

  fridgeGroup.add(fDoorLPivot, fDoorRPivot, createContactShadow(mats, 1.15, 0.95, 0.006, 0.5));
  group.add(fridgeGroup);

  // Sleek built-in glossy-black & gold alcove frame wrapping the fridge flush against the West Kitchen wall (X = 0.60)
  const alcoveSideN = new THREE.Mesh(rBox(0.78, 2.72, 0.045, 0.008, 2), mats.glossyBlackWood);
  alcoveSideN.position.set(0.99, 1.36, -2.84);
  alcoveSideN.castShadow = true;
  const alcoveSideS = alcoveSideN.clone();
  alcoveSideS.position.z = -1.86;
  const alcoveTopBridge = new THREE.Mesh(rBox(0.78, 0.64, 1.02, 0.012, 2), mats.glossyBlackWood);
  alcoveTopBridge.position.set(0.99, 2.4, -2.35);
  const alcoveGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 1.02), mats.polishedGold);
  alcoveGoldTrim.position.set(1.38, 2.09, -2.35);
  group.add(alcoveSideN, alcoveSideS, alcoveTopBridge, alcoveGoldTrim);

  colliders.push({ id: 'h2_fridge', minX: 0.6, maxX: 1.44, minZ: -2.86, maxZ: -1.84, active: true });

  let fridgeOpen = false;
  animated.push({
    update: (dt) => {
      fDoorLPivot.rotation.y = THREE.MathUtils.damp(fDoorLPivot.rotation.y, fridgeOpen ? -Math.PI * 0.58 : 0, 7, dt);
      fDoorRPivot.rotation.y = THREE.MathUtils.damp(fDoorRPivot.rotation.y, fridgeOpen ? Math.PI * 0.58 : 0, 7, dt);
      fridgeLight.intensity = THREE.MathUtils.damp(fridgeLight.intensity, fridgeOpen ? 1.55 : 0, 8, dt);
    },
  });
  interactables.push({
    id: 'h2_fridge_doors',
    name: 'Tủ lạnh 2 cánh',
    category: 'cabinet',
    hitMeshes: [fHandleL, fHandleLProxy, fHandleR, fHandleRProxy],
    maxDistance: 1.6,
    getVerb: () => (fridgeOpen ? 'Đóng' : 'Mở'),
    getPrompt: () => (fridgeOpen ? 'Đóng tủ lạnh' : 'Mở tủ lạnh lấy thực phẩm'),
    interact: () => {
      fridgeOpen = !fridgeOpen;
      audio.playCabinet(fridgeOpen);
      callbacks.onToast(
        fridgeOpen
          ? 'Đã mở tủ lạnh — có gà sống, đùi gà, trái cây & đồ uống bên trong'
          : 'Đã đóng cửa tủ lạnh',
      );
    },
  });

  // --- B. HOLLOW SHELVED BASE CABINETS, CUTOUT GRANITE L-COUNTER & BREAKFAST BAR PENINSULA ---
  // East Kitchen Hollow Base Cabinets (X = 5.62, Z: -3.84..-0.55) with interior shelves & openable glossy-black gold doors!
  group.add(
    createHollowKitchenCabinet({
      id: 'h2_kitchen_cab_sink',
      label: 'tủ dưới chậu rửa bếp',
      pos: new THREE.Vector3(5.62, 0, -3.28),
      rotY: -Math.PI / 2,
      width: 1.08,
      height: 0.84,
      depth: 0.82,
      carcassMat: mats.walnutDark,
      doorMat: mats.glossyBlackWood,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'under_sink',
    }),
    createHollowKitchenCabinet({
      id: 'h2_kitchen_cab_mid',
      label: 'tủ chén bếp dưới',
      pos: new THREE.Vector3(5.62, 0, -2.22),
      rotY: -Math.PI / 2,
      width: 1.02,
      height: 0.84,
      depth: 0.82,
      carcassMat: mats.walnutDark,
      doorMat: mats.glossyBlackWood,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
    createHollowKitchenCabinet({
      id: 'h2_kitchen_cab_south',
      label: 'tủ đồ khô bếp dưới',
      pos: new THREE.Vector3(5.62, 0, -1.16),
      rotY: -Math.PI / 2,
      width: 1.06,
      height: 0.84,
      depth: 0.82,
      carcassMat: mats.walnutDark,
      doorMat: mats.glossyBlackWood,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'pantry',
    }),
    // Hollow Breakfast Bar Peninsula Base Cabinets (opening toward Kitchen North side!)
    createHollowKitchenCabinet({
      id: 'h2_bar_cab_w',
      label: 'tủ quầy bar (Trái)',
      pos: new THREE.Vector3(3.66, 0, -0.85),
      rotY: Math.PI,
      width: 1.02,
      height: 0.84,
      depth: 0.62,
      carcassMat: mats.walnutDark,
      doorMat: mats.glossyBlackWood,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
    createHollowKitchenCabinet({
      id: 'h2_bar_cab_e',
      label: 'tủ quầy bar (Phải)',
      pos: new THREE.Vector3(4.68, 0, -0.85),
      rotY: Math.PI,
      width: 1.0,
      height: 0.84,
      depth: 0.62,
      carcassMat: mats.walnutDark,
      doorMat: mats.glossyBlackWood,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'pantry',
    }),
  );

  // East Countertop Marble Slab built cleanly AROUND the 2-basin sink cutout (X: 5.39..5.85, Z: -3.70..-2.86)!
  const h2TopY = 0.865;
  const h2TopH = 0.052;
  const h2TopNorth = new THREE.Mesh(new THREE.BoxGeometry(0.88, h2TopH, 0.77), mats.marbleFloor);
  h2TopNorth.position.set(5.62, h2TopY, -4.085);
  const h2TopSouth = new THREE.Mesh(new THREE.BoxGeometry(0.88, h2TopH, 2.29), mats.marbleFloor);
  h2TopSouth.position.set(5.62, h2TopY, -1.715);
  const h2TopWestStrip = new THREE.Mesh(new THREE.BoxGeometry(0.21, h2TopH, 0.84), mats.marbleFloor);
  h2TopWestStrip.position.set(5.285, h2TopY, -3.28);
  const h2TopEastStrip = new THREE.Mesh(new THREE.BoxGeometry(0.21, h2TopH, 0.84), mats.marbleFloor);
  h2TopEastStrip.position.set(5.955, h2TopY, -3.28);
  const barTop = new THREE.Mesh(rBox(2.14, 0.055, 0.72, 0.014, 2), mats.marbleFloor);
  barTop.position.set(4.18, 0.865, -0.85);
  [h2TopNorth, h2TopSouth, h2TopWestStrip, h2TopEastStrip, barTop].forEach((m) => {
    m.receiveShadow = true;
    group.add(m);
  });

  // Matching Upper Hanging Kitchen Cabinets (same glossy black & gold styling + bright Under-Cabinet LEDs over Sink, Dish Rack, Stove & Cutting Board!)
  const upperCab = new THREE.Mesh(rBox(0.46, 0.92, 3.15, 0.016, 2), mats.matteBlackMetal);
  upperCab.position.set(5.82, 2.38, -2.75);
  upperCab.castShadow = true;
  group.add(upperCab);
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [5.63, 1.908, -2.75],
    length: 3.06,
    axis: 'z',
    mats,
    lightOffsets: [-0.62, 0.76],
    lightIntensity: 2.8,
    lightRegistry,
  });

  // Wall-anchored & Ceiling-Suspended Upper Kitchen Shelf Cabinet over Breakfast Bar Cutting Board ("bàn thái")
  const prepUpperShelf = new THREE.Mesh(rBox(1.96, 0.34, 0.38, 0.014, 2), mats.glossyBlackWood);
  prepUpperShelf.position.set(4.18, 2.26, -0.85);
  const prepUpperGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.02, 0.39), mats.polishedGold);
  prepUpperGoldTrim.position.set(4.18, 2.1, -0.85);
  [-0.78, 0.78].forEach((rx) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 10), mats.polishedGold);
    rod.position.set(4.18 + rx, 2.68, -0.85);
    group.add(rod);
  });
  group.add(prepUpperShelf, prepUpperGoldTrim);
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [4.18, 2.082, -0.85],
    length: 1.86,
    axis: 'x',
    mats,
    lightOffsets: [-0.36],
    lightIntensity: 2.65,
    lightRegistry,
  });

  for (let i = 0; i < 4; i++) {
    const cz = -3.92 + i * 0.78;
    const uPivot = new THREE.Group();
    uPivot.position.set(5.58, 2.38, cz - 0.36);
    const uDoor = new THREE.Mesh(rBox(0.035, 0.86, 0.73, 0.01, 2), mats.glossyBlackWood);
    uDoor.position.set(0, 0, 0.365);
    const uGoldTrim = new THREE.Mesh(rBox(0.04, 0.022, 0.68, 0.004, 2), mats.polishedGold);
    uGoldTrim.position.set(-0.005, -0.38, 0.365);
    const uPull = new THREE.Mesh(rBox(0.03, 0.22, 0.02, 0.006, 2), mats.polishedGold);
    uPull.position.set(-0.025, -0.18, 0.62);
    const uPullProxy = addHandleHitProxy(uPivot, -0.025, -0.18, 0.62, 0.14, 0.28, 0.16);
    uPivot.add(uDoor, uGoldTrim, uPull);
    group.add(uPivot);

    let uOpen = false;
    animated.push({
      update: (dt) => {
        uPivot.rotation.y = THREE.MathUtils.damp(uPivot.rotation.y, uOpen ? Math.PI * 0.52 : 0, 8, dt);
      },
    });
    interactables.push({
      id: `h2_upper_cab_${i}`,
      name: `Tủ bếp treo ${i + 1}`,
      category: 'cabinet',
      hitMeshes: [uPull, uPullProxy],
      maxDistance: 1.65,
      getVerb: () => (uOpen ? 'Đóng' : 'Mở'),
      getPrompt: () => (uOpen ? 'Đóng tủ bếp treo' : 'Mở tủ bếp treo'),
      interact: () => {
        uOpen = !uOpen;
        audio.playCabinet(uOpen);
      },
    });
  }

  // Tall NE Pantry Cabinet (5.65, 0, -4.18)
  const tallPantry = new THREE.Mesh(rBox(0.74, 2.28, 0.62, 0.018, 2), mats.glossyBlackWood);
  tallPantry.position.set(5.68, 1.14, -4.15);
  tallPantry.castShadow = true;
  const pantryGoldHandle = new THREE.Mesh(rBox(0.03, 0.56, 0.024, 0.006, 2), mats.polishedGold);
  pantryGoldHandle.position.set(5.29, 1.24, -4.02);
  group.add(tallPantry, pantryGoldHandle);

  colliders.push({ id: 'h2_east_counter', minX: 5.14, maxX: 6.18, minZ: -4.52, maxZ: -0.5, active: true });
  colliders.push({ id: 'h2_bar_peninsula', minX: 3.08, maxX: 5.2, minZ: -1.24, maxZ: -0.46, active: true });

  // Green Apples Ceramic Bowl on West Tip of Breakfast Bar Peninsula (3.24, 0.893, -0.85)
  const appleBowl = new THREE.Group();
  appleBowl.position.set(3.24, 0.893, -0.85);
  const aBowlMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.075, 20), mats.matteBlackMetal);
  aBowlMesh.position.y = 0.038;
  const greenAppleMat = new THREE.MeshStandardMaterial({ color: '#78bf36', roughness: 0.28, metalness: 0.02 });
  [
    [-0.055, 0.068, -0.04],
    [0.055, 0.068, -0.035],
    [0.0, 0.072, 0.05],
    [-0.06, 0.065, 0.045],
    [0.058, 0.065, 0.048],
    [0.0, 0.11, -0.005],
  ].forEach(([ax, ay, az]) => {
    const apple = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), greenAppleMat);
    apple.position.set(ax, ay, az);
    apple.castShadow = true;
    appleBowl.add(apple);
  });
  appleBowl.add(aBowlMesh);
  group.add(appleBowl);

  // 2 Crimson Velvet Bar Stools on South Side of Breakfast Bar
  [3.65, 4.52].forEach((bx, idx) => {
    const stool = new THREE.Group();
    stool.position.set(bx, 0, -0.18);
    stool.rotation.y = Math.PI; // face North toward breakfast bar!
    const sPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.62, 12), mats.matteBlackMetal);
    sPedestal.position.y = 0.31;
    const sFootBase = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.025, 18), mats.matteBlackMetal);
    sFootBase.position.y = 0.012;
    const sFootRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.01, 8, 18), mats.polishedGold);
    sFootRing.rotation.x = Math.PI / 2;
    sFootRing.position.y = 0.24;
    const sSeat = new THREE.Mesh(rBox(0.4, 0.09, 0.38, 0.03, 3), mats.velvetCrimson);
    sSeat.position.y = 0.64;
    sSeat.castShadow = true;
    const sBack = new THREE.Mesh(rBox(0.39, 0.22, 0.07, 0.024, 3), mats.velvetCrimson);
    sBack.position.set(0, 0.78, -0.17);
    stool.add(sPedestal, sFootBase, sFootRing, sSeat, sBack, createContactShadow(mats, 0.48, 0.48, 0.006, 0.36));
    group.add(stool);

    interactables.push({
      id: `h2_bar_stool_${idx}`,
      name: `Ghế quầy bar ${idx + 1}`,
      category: 'seat',
      hitMeshes: [sSeat, sBack],
      maxDistance: 1.65,
      getPrompt: () => 'Ngồi lên ghế quầy bar bếp',
      interact: () => {
        callbacks.onEnterPosture({
          kind: 'sitting',
          label: 'Đang ngồi tại quầy bar bếp',
          targetPos: new THREE.Vector3(bx, 1.32, -0.18),
          lookTarget: new THREE.Vector3(bx, 1.02, -1.2),
          returnPos: new THREE.Vector3(bx, 1.65, 0.42),
          returnYaw: 0,
        });
      },
    });
  });

  // --- C. 2-BASIN DEEP RECESSED STAINLESS KITCHEN SINK PLUNGING INTO HOLLOW CABINET ---
  const h2KitchenSink = createDoubleKitchenSink({
    id: 'h2_kitchen_faucet',
    label: 'vòi nước bồn rửa 2 ngăn bếp',
    pos: new THREE.Vector3(5.62, 0.892, -3.28),
    rotY: -Math.PI / 2,
    totalWidth: 0.84,
    depth: 0.46,
    basinDepth: 0.21,
    mats,
    audio,
    interactables,
    animated,
  });
  group.add(h2KitchenSink);

  let stoveOn = false;
  const toggleStove = () => {
    stoveOn = !stoveOn;
  };

  // --- D. FLUSH 2-CIRCLE INDUCTION COOKTOP + HOLLOW POT/PAN + CUTTING BOARD/KNIVES/SPICES/DISHES + SOAP & DRYING RACK ---
  createCulinaryAndDishStation({
    idPrefix: 'h2_culinary',
    cooktopParent: group,
    cooktopPos: [5.58, 0.892, -1.96],
    cooktopRotY: -Math.PI / 2,
    prepParent: group,
    prepPos: [3.76, 0.893, -0.85],
    prepRotY: Math.PI,
    dishWashParent: group,
    dishWashPos: [5.58, 0.892, -2.62],
    dishWashRotY: -Math.PI / 2,
    trashParent: group,
    trashPos: [5.05, 0, -1.36],
    sinkController: h2KitchenSink.userData.sinkController as SinkDishWashController,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // --- E. DETACHABLE BOILING ELECTRIC KETTLE + LIVING ROOM BLENDED-PATTERN PORCELAIN TEA SERVICE ---
  createPortableKettleAndTeaService({
    idPrefix: 'h2_tea_service',
    kitchenParent: group,
    kettlePos: [5.08, 0.893, -0.85],
    kettleRotY: Math.PI,
    teaParent: coffeeGroup,
    teaPos: [0, 0.451, -0.1],
    teaRotY: -Math.PI / 2,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // --- E2. INTERACTIVE COFFEE GRINDER & ESPRESSO BREWER + PORTABLE CUP ---
  createCoffeeStation({
    idPrefix: 'h2_coffee',
    parent: group,
    x: 4.66,
    y: 0.893,
    z: -0.85,
    rotY: Math.PI,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // --- F. HOLLOW SPINNING LIGHTED MICROWAVE (5s Whole Chicken Roaster!) cleanly South of Oven at (5.6, 0.892, -0.74) ---
  const mwGroup = new THREE.Group();
  mwGroup.position.set(5.6, 0.892, -0.74);
  mwGroup.rotation.y = -Math.PI / 2; // faces West (-X) into Kitchen!

  const mwTop = new THREE.Mesh(rBox(0.54, 0.036, 0.38, 0.008, 2), mats.matteBlackMetal);
  mwTop.position.set(0, 0.32, 0);
  const mwBot = new THREE.Mesh(rBox(0.54, 0.032, 0.38, 0.008, 2), mats.matteBlackMetal);
  mwBot.position.set(0, 0.016, 0);
  const mwBack = new THREE.Mesh(rBox(0.54, 0.34, 0.032, 0.008, 2), mats.matteBlackMetal);
  mwBack.position.set(0, 0.17, -0.175);
  const mwLeft = new THREE.Mesh(rBox(0.032, 0.34, 0.38, 0.008, 2), mats.matteBlackMetal);
  mwLeft.position.set(-0.255, 0.17, 0);
  const mwCtrl = new THREE.Mesh(rBox(0.11, 0.34, 0.38, 0.008, 2), mats.matteBlackMetal);
  mwCtrl.position.set(0.215, 0.17, 0);
  const mwInnerWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.27, 0.01), mats.stainlessSteel);
  mwInnerWall.position.set(-0.04, 0.17, -0.15);

  const mwTurntable = new THREE.Group();
  mwTurntable.position.set(-0.04, 0.042, 0.0);
  const mwGlassTray = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.012, 22), mats.frostedGlass);
  mwTurntable.add(mwGlassTray);

  const mwDoorGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#20262b',
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.36,
  });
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
    id: 'h2_microwave',
    name: 'Lò vi sóng / Lò quay',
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

  // --- G. GLASS-WINDOW AIR-FRYER / OVEN (5s Drumsticks Baker!) at (5.6, 0.892, -1.24) ---
  const ovenGroup = new THREE.Group();
  ovenGroup.position.set(5.6, 0.892, -1.24);
  ovenGroup.rotation.y = -Math.PI / 2;

  const ovTop = new THREE.Mesh(rBox(0.46, 0.035, 0.36, 0.01, 2), mats.matteBlackMetal);
  ovTop.position.set(0, 0.31, 0);
  const ovBot = new THREE.Mesh(rBox(0.46, 0.032, 0.36, 0.01, 2), mats.matteBlackMetal);
  ovBot.position.set(0, 0.016, 0);
  const ovBack = new THREE.Mesh(rBox(0.46, 0.32, 0.03, 0.008, 2), mats.matteBlackMetal);
  ovBack.position.set(0, 0.16, -0.165);
  const ovL = new THREE.Mesh(rBox(0.03, 0.32, 0.36, 0.008, 2), mats.matteBlackMetal);
  ovL.position.set(-0.215, 0.16, 0);
  const ovR = new THREE.Mesh(rBox(0.03, 0.32, 0.36, 0.008, 2), mats.matteBlackMetal);
  ovR.position.set(0.215, 0.16, 0);
  const ovRack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.012, 0.28), mats.chrome);
  ovRack.position.set(0, 0.08, 0);
  const ovGlass = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.014), mwDoorGlassMat);
  ovGlass.position.set(0, 0.16, 0.175);
  const ovHandle = new THREE.Mesh(rBox(0.26, 0.018, 0.024, 0.006, 2), mats.polishedGold);
  ovHandle.position.set(0, 0.275, 0.195);
  const ovHeaterMat = new THREE.MeshStandardMaterial({
    color: '#522214',
    emissive: '#ff6611',
    emissiveIntensity: 0,
  });
  const ovHeater = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.014, 0.04), ovHeaterMat);
  ovHeater.position.set(0, 0.282, 0);
  const ovLight = new THREE.PointLight(0xff8833, 0, 1.8, 2);
  ovLight.position.set(0, 0.24, 0.02);
  ovenGroup.add(ovTop, ovBot, ovBack, ovL, ovR, ovRack, ovGlass, ovHandle, ovHeater, ovLight);
  group.add(ovenGroup);

  let ovRunning = false;
  let ovTimer = 0;
  let ovItem: HoldableItem | null = null;
  const loadIntoOven = (item: HoldableItem): boolean => {
    if (ovItem) {
      callbacks.onToast('Bên trong lò nướng đang có món ăn rồi!');
      return false;
    }
    callbacks.onConsumeHeldItem();
    ovItem = item;
    ovenGroup.add(item.mesh);
    item.mesh.position.set(0, 0.09, 0);
    item.mesh.rotation.set(0, 0, 0);
    audio.playCabinet(false);
    callbacks.onToast(`Đã đặt ${item.name} vào lò nướng — bấm bật để nướng chín trong 5 giây!`);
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
        ovHeaterMat.emissiveIntensity = 0;
        audio.setCookingHum(-1);
        audio.playCookingDoneDing();
        callbacks.onToast(
          ovItem ? 'Ting! Đùi gà đã nướng chín giòn rụm — bấm lò để lấy ra!' : 'Ting! Lò nướng đã hoàn tất!',
        );
      }
    },
  });
  interactables.push({
    id: 'h2_oven',
    name: 'Lò nướng / Nồi chiên không dầu',
    category: 'appliance',
    hitMeshes: [ovGlass, ovTop, ovHandle],
    maxDistance: 1.65,
    getVerb: () => (ovRunning ? 'Tắt' : ovItem && ovItem.isCooked?.() ? 'Cầm' : 'Bật'),
    getPrompt: () => {
      const held = callbacks.getHeldItem();
      if (!ovItem && held?.id === 'fridge_chicken_drumsticks') return 'Cho đĩa đùi gà vào lò nướng';
      if (ovItem && !ovRunning && ovItem.isCooked?.()) return 'Lấy đĩa đùi gà nướng ra';
      if (ovRunning) return 'Tắt lò nướng (đang nướng...)';
      return ovItem ? 'Bật lò nướng đùi gà (5 giây)' : 'Bật lò nướng không dầu';
    },
    interact: () => {
      const held = callbacks.getHeldItem();
      if (!ovItem && held?.id === 'fridge_chicken_drumsticks') {
        loadIntoOven(held);
        return;
      }
      if (ovItem && !ovRunning && ovItem.isCooked?.()) {
        const doneItem = ovItem;
        ovItem = null;
        callbacks.onGiveItemToHand(doneItem);
        return;
      }
      ovRunning = !ovRunning;
      if (ovRunning) ovTimer = 0;
      ovLight.intensity = ovRunning ? 2.1 : 0;
      ovHeaterMat.emissiveIntensity = ovRunning ? 3.2 : 0;
      audio.setCookingHum(ovRunning ? 1 : -1);
      audio.playSwitch(ovRunning);
      callbacks.onToast(ovRunning ? 'Đã bật lò nướng không dầu (5 giây)...' : 'Đã tắt lò nướng');
    },
  });

  // =========================================================================
  // 4. NE UTILITY / LAUNDRY ROOM (X +3.0..+6.2, Z -8.6..-4.6)
  // =========================================================================
  // Top-Panel Interactive Washing Machine (Open Lid + Load Laundry from Basket + Wash!) at (5.52, 0, -5.82)
  createInteractiveWasher({
    idPrefix: 'h2_laundry',
    parent: group,
    x: 5.52,
    y: 0,
    z: -5.82,
    rotY: -Math.PI / 2,
    basketOffset: [-0.48, 0, 0.02],
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });
  colliders.push({ id: 'h2_washer', minX: 5.12, maxX: 6.08, minZ: -6.2, maxZ: -5.42, active: true });

  // Recessed Utility Wash Basin that fills gently without overflowing + Foaming Faucet at (5.58, 0, -7.65)
  const utilStand = new THREE.Mesh(rBox(0.58, 0.68, 0.68, 0.02, 2), mats.ceramicWhite);
  utilStand.position.set(5.58, 0.34, -7.65);
  utilStand.castShadow = true;
  const utilRecessed = createRecessedSink({
    width: 0.56,
    depth: 0.66,
    height: 0.18,
    wallThick: 0.028,
    sinkMat: mats.ceramicWhite,
    drainMat: mats.chrome,
  });
  utilRecessed.group.position.set(5.58, 0.68, -7.65);
  const uFaucetStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 10), mats.chrome);
  uFaucetStem.position.set(5.84, 0.96, -7.65);
  const uFaucetSpout = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 8, 14, Math.PI), mats.chrome);
  uFaucetSpout.position.set(5.75, 1.08, -7.65);
  group.add(utilStand, utilRecessed.group, uFaucetStem, uFaucetSpout);
  colliders.push({ id: 'h2_util_basin', minX: 5.22, maxX: 6.08, minZ: -8.05, maxZ: -7.25, active: true });

  const uWaterStream = createRealisticWaterStream({
    nozzleX: 5.66,
    nozzleY: 1.07,
    nozzleZ: -7.65,
    impactY: 0.72,
    topRadius: 0.007,
    botRadius: 0.011,
    foamRadius: 0.048,
    dropletCount: 7,
  });
  group.add(uWaterStream.group);
  let uWaterOn = false;
  animated.push({
    update: (dt, elapsed) => {
      utilRecessed.updateWater(dt, uWaterOn);
      if (uWaterOn) uWaterStream.update(elapsed);
    },
  });
  interactables.push({
    id: 'h2_util_faucet',
    name: 'Chậu rửa phòng giặt',
    category: 'water',
    hitMeshes: [uFaucetStem, uFaucetSpout, ...utilRecessed.hitMeshes],
    maxDistance: 1.65,
    getVerb: () => (uWaterOn ? 'Tắt' : 'Mở'),
    getPrompt: () => (uWaterOn ? 'Khóa vòi chậu giặt' : 'Mở vòi chậu giặt'),
    interact: () => {
      uWaterOn = !uWaterOn;
      uWaterStream.group.visible = uWaterOn;
      audio.setWaterFlow(uWaterOn ? 1 : -1);
      audio.playSwitch(uWaterOn);
    },
  });

  // Diverse Botanical Plant between Washing Machine & Wash Basin (wall-safe)
  const laundryPlant = createPottedPlant(mats, 0.64, 'terracotta', 'dracaena');
  laundryPlant.position.set(5.54, 0, -6.78);
  group.add(laundryPlant);

  // =========================================================================
  // 5. BATHROOMS (Wall-to-Wall Sliding Glass Showers, Lid-First Toilets, Hollow Vanities!)
  // =========================================================================
  // --- A. NORTH-CENTER BATHROOM (X +0.5..+3.0, Z -8.6..-5.2) ---
  group.add(
    createShowerBooth({
      id: 'h2_north_shower',
      label: 'vòi sen phòng tắm 2',
      pos: new THREE.Vector3(1.75, 0, -7.75),
      rotY: Math.PI, // glass partition & sliding door face South (+Z) into bathroom, colliders auto-rotated!
      widthX: 2.26,
      depthZ: 1.38,
      glassSide: 'north',
      mats,
      audio,
      colliders,
      interactables,
      animated,
    }),
  );

  // Toilet with hinged lid & hollow recessed bowl on East wall (2.48, 0, -6.22, facing West)
  group.add(
    createToilet({
      id: 'h2_north_toilet',
      label: 'bồn cầu phòng tắm 2',
      pos: new THREE.Vector3(2.48, 0, -6.22),
      rotY: -Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      callbacks,
    }),
  );

  // Compact Vanity Sink & Mirror on South wall of North Bath (1.72, 0, -5.58, facing North)
  group.add(
    createBathroomVanity({
      id: 'h2_north_vanity',
      label: 'chậu rửa phòng tắm 2',
      pos: new THREE.Vector3(1.72, 0, -5.58),
      rotY: Math.PI,
      width: 0.92,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      lightRegistry,
    }),
  );

  // --- B. LEFT WING BATHROOM (X -6.2..-0.9, Z +0.8..+3.2) ---
  group.add(
    createShowerBooth({
      id: 'h2_left_shower',
      label: 'vòi sen phòng tắm 1',
      pos: new THREE.Vector3(-5.24, 0, 2.0),
      widthX: 1.58,
      depthZ: 2.16,
      glassSide: 'east',
      mats,
      audio,
      colliders,
      interactables,
      animated,
    }),
  );

  // Toilet with hinged lid & hollow recessed bowl right beside shower glass against North wall
  group.add(
    createToilet({
      id: 'h2_left_toilet',
      label: 'bồn cầu phòng tắm 1',
      pos: new THREE.Vector3(-3.92, 0, 1.32),
      rotY: 0,
      mats,
      audio,
      interactables,
      animated,
      callbacks,
    }),
  );

  // Vanity Sink & Backlit Mirror along North wall clear of East door (-2.38, 0, 1.24, facing South)
  group.add(
    createBathroomVanity({
      id: 'h2_left_vanity',
      label: 'chậu rửa phòng tắm 1',
      pos: new THREE.Vector3(-2.38, 0, 1.24),
      rotY: 0,
      width: 1.35,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      lightRegistry,
    }),
  );

  // =========================================================================
  // 6. BEDROOM 1 / MASTER (SW: X -6.2..-0.9, Z +3.2..+8.6)
  // =========================================================================
  const rug1 = new THREE.Mesh(rBox(2.95, 0.015, 3.15, 0.008, 2), mats.rugOrnateCrimson);
  rug1.position.set(-4.15, 0.009, 6.05);
  rug1.receiveShadow = true;
  rug1.userData.noCastShadow = true;
  group.add(rug1);

  group.add(
    createBlueprintBed({
      id: 'h2_bed_1',
      label: 'giường phòng ngủ 1',
      pos: new THREE.Vector3(-4.52, 0, 6.05),
      rotY: Math.PI / 2, // headboard against West wall, facing East TV!
      width: 2.05,
      length: 2.25,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.velvetCrimson,
      headboardStyle: 'channeled_crimson',
    }),
  );

  group.add(
    createNightstandWithLamp({
      id: 'h2_ns_bed1',
      lampLabel: 'đèn đầu giường ngủ 1',
      pos: new THREE.Vector3(-5.55, 0, 7.62),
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

  // Glossy Black & Shimmering Gold Wardrobe along North wall (-4.1, 0, 3.62, facing South, clear of door!)
  group.add(
    createWalkInWardrobe({
      id: 'h2_wardrobe_1',
      label: 'tủ quần áo phòng ngủ 1',
      pos: new THREE.Vector3(-4.1, 0, 3.62),
      rotY: 0,
      width: 2.55,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_02',
    }),
  );

  // Wall-mounted Bedroom 1 TV & Walnut Console on East partition (-1.22, 0, 6.15, facing West)
  const b1Tv = new THREE.Group();
  b1Tv.position.set(-1.22, 0, 6.15);
  b1Tv.rotation.y = -Math.PI / 2;
  const b1Console = new THREE.Mesh(rBox(1.85, 0.44, 0.36, 0.018, 2), mats.walnutWood);
  b1Console.position.set(0, 0.28, 0.16);
  const b1Frame = new THREE.Mesh(rBox(1.25, 0.74, 0.045, 0.01, 2), mats.matteBlackMetal);
  b1Frame.position.set(0, 1.38, 0.04);
  const b1Screen = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.68), tvScreenMat);
  b1Screen.position.set(0, 1.38, 0.065);
  b1Tv.add(b1Console, b1Frame, b1Screen);
  group.add(b1Tv);
  colliders.push({ id: 'h2_b1_console', minX: -1.48, maxX: -1.0, minZ: 5.18, maxZ: 7.12, active: true });

  const b1Art = createFramedArt(mats, 2, 1.15, 0.82, false, 'house_02');
  b1Art.position.set(-5.98, 1.75, 6.05);
  b1Art.rotation.y = Math.PI / 2;
  group.add(b1Art);

  // Master Bedroom 1 Ornate Dark-Wood Rounded Standing Mirror + Stylized LED Makeup Vanity
  group.add(
    createOrnateDarkWoodStandingMirror({
      id: 'h2_bed1_standing_mirror',
      pos: new THREE.Vector3(-2.12, 0, 3.74),
      rotY: -0.24,
      mats,
      colliders,
      interactables,
      callbacks,
    }),
    createLuxuryLedMakeupVanity({
      id: 'h2_bed1_makeup_vanity',
      pos: new THREE.Vector3(-1.26, 0, 7.82),
      rotY: -Math.PI / 2,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      callbacks,
      lightRegistry,
      stoolAccentMat: mats.velvetCrimson,
    }),
  );

  // =========================================================================
  // 7. BEDROOM 2 (Mid-West: X -6.2..-0.9, Z -3.2..+0.8)
  // =========================================================================
  const rug2 = new THREE.Mesh(rBox(2.65, 0.015, 2.75, 0.008, 2), mats.rugOrnateCrimson);
  rug2.position.set(-3.45, 0.009, -1.35);
  rug2.receiveShadow = true;
  rug2.userData.noCastShadow = true;
  group.add(rug2);

  group.add(
    createBlueprintBed({
      id: 'h2_bed_2',
      label: 'giường phòng ngủ 2',
      pos: new THREE.Vector3(-3.45, 0, -1.78),
      rotY: 0, // headboard against North wall!
      width: 1.85,
      length: 2.1,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.velvetCrimson,
      headboardStyle: 'channeled_crimson',
    }),
  );

  group.add(
    createNightstandWithLamp({
      id: 'h2_ns_bed2',
      lampLabel: 'đèn đầu giường ngủ 2',
      pos: new THREE.Vector3(-5.05, 0, -2.58),
      rotY: 0,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: true,
    }),
  );

  // Glossy Black & Shimmering Gold Wardrobe on South-West wall (-5.68, 0, -0.05, facing East)
  group.add(
    createWalkInWardrobe({
      id: 'h2_wardrobe_2',
      label: 'tủ quần áo phòng ngủ 2',
      pos: new THREE.Vector3(-5.68, 0, -0.05),
      rotY: Math.PI / 2,
      width: 1.45,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_02',
      ovalDoorMirror: true,
    }),
  );

  // Cream Linen Reading Armchair matching House 02's modern block style
  group.add(
    createBarrelArmchair({
      id: 'h2_bed2_chair',
      label: 'ghế đọc sách phòng ngủ 2',
      pos: new THREE.Vector3(-1.62, 0, 0.12),
      rotY: -Math.PI * 0.72,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.linenCream,
      style: 'modern_block',
    }),
  );

  const b2Art = createFramedArt(mats, 3, 1.1, 0.78, false, 'house_02');
  b2Art.position.set(-3.45, 1.78, -3.02);
  group.add(b2Art);

  // =========================================================================
  // 8. BEDROOM 3 (NW: X -6.2..+0.5, Z -8.6..-3.2)
  // =========================================================================
  // Fluted Warm Oak Headboard Accent Wall along West side with LED glow strip
  const b3AccentWall = new THREE.Mesh(rBox(0.08, 2.75, 3.9, 0.015, 2), mats.walnutWood);
  b3AccentWall.position.set(-6.0, 1.48, -5.85);
  b3AccentWall.receiveShadow = true;
  group.add(b3AccentWall);

  const rug3 = new THREE.Mesh(rBox(3.15, 0.015, 3.2, 0.008, 2), mats.rugOrnateCrimson);
  rug3.position.set(-4.05, 0.009, -5.85);
  rug3.receiveShadow = true;
  rug3.userData.noCastShadow = true;
  group.add(rug3);

  group.add(
    createBlueprintBed({
      id: 'h2_bed_3',
      label: 'giường phòng ngủ 3',
      pos: new THREE.Vector3(-4.48, 0, -5.85),
      rotY: Math.PI / 2,
      width: 2.08,
      length: 2.25,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.velvetCrimson,
      headboardStyle: 'channeled_crimson',
    }),
  );

  group.add(
    createNightstandWithLamp({
      id: 'h2_ns_bed3_n',
      lampLabel: 'đèn đầu giường ngủ 3 (Bắc)',
      pos: new THREE.Vector3(-5.52, 0, -7.42),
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
      id: 'h2_ns_bed3_s',
      lampLabel: 'đèn đầu giường ngủ 3 (Nam)',
      pos: new THREE.Vector3(-5.52, 0, -4.28),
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

  // Glossy Black & Shimmering Gold Wardrobe along East wall of Bed 3 (0.04, 0, -5.85, facing West, clear of South door!)
  group.add(
    createWalkInWardrobe({
      id: 'h2_wardrobe_3',
      label: 'tủ quần áo phòng ngủ 3',
      pos: new THREE.Vector3(0.04, 0, -5.85),
      rotY: -Math.PI / 2,
      width: 2.5,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_02',
      ovalDoorMirror: true,
    }),
  );

  // Largest NW Suite (6.7m x 5.4m) Stylized LED Makeup Vanity + Ornate Dark-Wood Standing Mirror
  group.add(
    createLuxuryLedMakeupVanity({
      id: 'h2_bed3_makeup_vanity',
      pos: new THREE.Vector3(-2.48, 0, -3.54),
      rotY: Math.PI,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      callbacks,
      lightRegistry,
      stoolAccentMat: mats.velvetCrimson,
    }),
    createOrnateDarkWoodStandingMirror({
      id: 'h2_bed3_standing_mirror',
      pos: new THREE.Vector3(-4.22, 0, -3.65),
      rotY: Math.PI * 0.88,
      mats,
      colliders,
      interactables,
      callbacks,
    }),
  );

  // Cream Accent Chair matching House 02's modern block style
  group.add(
    createBarrelArmchair({
      id: 'h2_bed3_chair',
      label: 'ghế thư giãn phòng ngủ 3',
      pos: new THREE.Vector3(-1.15, 0, -7.62),
      rotY: Math.PI * 0.25,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.linenCream,
      style: 'modern_block',
    }),
  );

  // =========================================================================
  // 9. LIVING CHANDELIER, DINING PENDANT & RECESSED WHITE-BEZEL EYE DOWNLIGHTS
  // =========================================================================
  // Living Room Brass & Crystal Chandelier (3.45, 2.75, 5.65)
  const chandelier = new THREE.Group();
  chandelier.position.set(3.45, 2.74, 5.65);
  const chRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.46, 10), mats.polishedGold);
  chRod.position.y = 0.23;
  const chRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 10, 28), mats.polishedGold);
  chRing.rotation.x = Math.PI / 2;
  const chBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff6e0',
    emissive: '#ffd584',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  chandelier.add(chRod, chRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), chBulbMat);
    bulb.position.set(Math.cos(a) * 0.46, -0.04, Math.sin(a) * 0.46);
    chandelier.add(bulb);
  }
  const chLight = new THREE.PointLight(0xffe1a6, 2.4, 12.0, 2);
  chLight.position.set(0, -0.24, 0);
  if (!isSoftwareGl) {
    chLight.castShadow = true;
    chLight.shadow.mapSize.set(1024, 1024);
    chLight.shadow.bias = -0.0008;
    chLight.shadow.normalBias = 0.025;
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

  // Dining Room Linear Brass & Glass Pendant Chandelier (3.22, 2.58, 1.38)
  const diningPendant = new THREE.Group();
  diningPendant.position.set(3.22, 2.58, 1.38);
  const dpBar = new THREE.Mesh(rBox(1.45, 0.04, 0.055, 0.012, 2), mats.polishedGold);
  [-0.52, 0.52].forEach((rx) => {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.62, 6), mats.polishedGold);
    wire.position.set(rx, 0.31, 0);
    diningPendant.add(wire);
  });
  [-0.55, 0, 0.55].forEach((gx) => {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), chBulbMat);
    orb.position.set(gx, -0.08, 0);
    diningPendant.add(orb);
  });
  const dpLight = new THREE.PointLight(0xffe4b0, 2.15, 10.5, 2);
  dpLight.position.set(0, -0.24, 0);
  if (!isSoftwareGl) {
    dpLight.castShadow = true;
    dpLight.shadow.mapSize.set(1024, 1024);
    dpLight.shadow.bias = -0.0008;
    dpLight.shadow.normalBias = 0.025;
  }
  diningPendant.add(dpBar, dpLight);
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
    chLight.intensity = on ? 2.4 : 0;
    dpLight.intensity = on ? 2.15 : 0;
    chBulbMat.emissiveIntensity = on ? 2.2 : 0.05;
  };
  lightRegistry.push({ set: setChandelierOn, isOn: () => chandelierOn });

  // White-Bezel Recessed Eye Downlights + Soft Blended Volumetric Light Cones
  const downlightLensMat = new THREE.MeshStandardMaterial({
    color: '#fff9ea',
    emissive: '#ffdf9e',
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#ffe5b0',
    transparent: true,
    opacity: 0.036,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamMeshes: THREE.Mesh[] = [];

  const downlightSpots: [number, number, boolean][] = [
    [1.8, 4.2, false],
    [5.0, 4.2, false],
    [1.8, 7.2, false],
    [5.0, 7.2, false],
    [2.0, 0.2, false],
    [4.6, 0.2, false],
    [2.0, -2.8, true], // Kitchen real light
    [4.6, -2.6, false],
    [-0.2, 5.5, false], // Corridor
    [-0.2, 1.5, false],
    [-0.2, -1.8, false],
    [-3.5, 5.9, true], // Bed 1 real light
    [-3.5, -1.2, true], // Bed 2 real light
    [-3.2, -5.9, true], // Bed 3 real light
    [-3.4, 2.0, true], // Left Bath real light
    [1.75, -6.6, true], // North Bath real light
    [4.6, -6.6, true], // Laundry real light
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

  // Glowing dome table lamp on Dining sideboard / entrance accent
  const entryLamp = createGlowingDomeLamp({
    id: 'h2_entry_lamp',
    label: 'đèn bàn trang trí phòng khách',
    mats,
    audio,
    interactables,
    lightRegistry,
    pointLightList: interiorLights,
    addRealLight: false,
    scale: 0.9,
  });
  entryLamp.position.set(5.76, 0.5, 4.24);
  group.add(entryLamp);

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
